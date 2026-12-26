import voiceUrl from '../assets/juicerush.wav'
import { musicLoudness } from './loudness'
import { arrangements, bonusTiming, cueTiming, challengeDuration } from './timing'

const clips = import.meta.glob<string>('../assets/jackpot/**/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
})

const levels = {
  start: 0.72,
  waiting: 0.27,
  rhythm: 0.64,
  spin: 0.87,
  rise: 0.78,
  legendary: 0.47,
  drums: 0.69,
  bonus: 0.47,
  victory: 0.64,
}
type Cue = keyof typeof levels
type Build = 'rhythm' | 'spin' | 'rise' | 'drums'
type Theme = Exclude<Cue, Build>
const loopKey = 'juice-rush.music'
type LoopPosition = { track: number; name: 'waiting' | 'legendary'; offset: number }
const trackCues = Object.keys(levels) as Cue[]

// Downbeats within each clip. Keep the recorded tail beyond the landing.
const downbeat = { rhythm: 3.614, spin: 3.665, rise: 3.611, drums: 203168 / 44100 }
const spliceFade = 0.022

// Repeat four beats between snare hits, after the penultimate reel lands.
// The original attack, final fill and transition to victory stay intact.
function extendDrums(ctx: OfflineAudioContext, drums: AudioBuffer, timing: typeof arrangements[number]) {
  const rate = drums.sampleRate
  const bar = Math.round(4 * timing.beat * rate)
  const start = Math.round(timing.repeatAt * rate)
  const fade = Math.round(spliceFade * rate)
  const extended = ctx.createBuffer(drums.numberOfChannels, drums.length + bar, rate)
  for (let channel = 0; channel < drums.numberOfChannels; channel++) {
    const src = drums.getChannelData(channel)
    const dst = extended.getChannelData(channel)
    dst.set(src.subarray(0, start))
    dst.set(src.subarray(start - bar), start)
    for (let i = 0; i < fade; i++) {
      const angle = i / fade * Math.PI / 2
      dst[start + i] = src[start + i] * Math.cos(angle) + dst[start + i] * Math.sin(angle)
    }
  }
  return extended
}

// Match the samples on both sides of the wrap, just before the downbeat.
// The source can then leave the loop and play its original ending.
function winLoop(buffer: AudioBuffer, beat: number, join: number) {
  const rate = buffer.sampleRate
  const end = Math.round((join - 0.08) * rate)
  const start = end - Math.round(4 * beat * rate)
  const fade = Math.round(spliceFade * rate)
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel)
    for (let i = -fade; i <= fade; i++) {
      const mix = (1 + Math.cos(Math.PI * i / fade)) / 4
      const delta = (data[end + i] - data[start + i]) * mix
      data[start + i] += delta
      data[end + i] -= delta
    }
  }
  return { start: start / rate, end: end / rate, join }
}

type Playback = {
  buffer?: AudioBuffer
  when?: number
  offset?: number
  attack?: number
  loop?: { start: number; end: number }
  ended?: () => void
}

export class Music {
  private theme?: Theme
  private alternate = false
  private output?: GainNode
  private backing?: GainNode
  private meter?: { node: AnalyserNode; samples: Float32Array<ArrayBuffer>; peak: number; time: number }
  private voiceClock?: () => number
  private introId = 0
  private readonly recording?: Promise<AudioBuffer | undefined>
  private readonly decoder?: OfflineAudioContext
  private track = 0
  private buffers = new Map<Cue, AudioBuffer>()
  private longDrums?: AudioBuffer
  private themeOrigin = 0
  private release?: (when?: number, fade?: number) => void
  private endWin?: () => void
  private victoryLoop?: ReturnType<typeof winLoop>
  private loopPosition?: () => LoopPosition | undefined
  private resume?: LoopPosition
  private rolling?: { name: Build; end: number; extended: boolean; release?: (when?: number, fade?: number) => void }

  constructor() {
    // Prepare the music alongside the artwork, before the first Spin gesture.
    if (!window.OfflineAudioContext) return
    const decoder = (this.decoder = new OfflineAudioContext(2, 1, 44100))
    this.recording = fetch(voiceUrl)
      .then((response) => response.arrayBuffer())
      .then((bytes) => decoder.decodeAudioData(bytes))
      .catch(() => {
        console.warn('Title voice unavailable')
        return undefined
      })
    window.addEventListener('pagehide', () => {
      try {
        const loop = this.loopPosition?.()
        if (loop) sessionStorage.setItem(loopKey, JSON.stringify(loop))
        else sessionStorage.removeItem(loopKey)
      } catch {
        // Audio still works when the browser blocks storage.
      }
    })
  }

  restoreLoop() {
    try {
      const saved = sessionStorage.getItem(loopKey)
      if (saved) this.resume = JSON.parse(saved)
    } catch {
      this.resume = undefined
    }
  }

  private get timing() {
    return arrangements[this.track - 1] ?? arrangements[0]
  }

  get beat() {
    return this.timing.beat
  }

  get bonus() {
    return bonusTiming(this.track)
  }

  get waitingBeat() {
    return cueTiming(this.track, 'waiting').beat
  }

  private buildName(legendary: boolean, opening: boolean): Build {
    if (legendary) return 'drums'
    return opening ? 'rhythm' : this.alternate ? 'rise' : 'spin'
  }

  buildBeat(legendary: boolean, opening: boolean) {
    return cueTiming(this.track, this.buildName(legendary, opening)).beat
  }

  // Tap only the music, before master volume and away from coins, reels and voice.
  get loudness() {
    const cue = this.rolling?.name ?? this.theme
    if (!cue || this.backing?.context.state !== 'running') return
    const ctx = this.backing.context
    if (!this.meter) {
      const node = ctx.createAnalyser()
      this.backing.connect(node)
      this.meter = { node, samples: new Float32Array(node.fftSize), peak: 0, time: ctx.currentTime }
    }
    const meter = this.meter
    meter.node.getFloatTimeDomainData(meter.samples)
    const now = ctx.currentTime
    // Catch attacks immediately and let them trail off over a few frames.
    const decay = Math.exp(-(now - meter.time) / 0.1)
    meter.time = now
    meter.peak = Math.max(musicLoudness(meter.samples, levels[cue]), meter.peak * decay)
    return meter.peak
  }

  // Fractional beats from the cue's downbeat. Count backwards to the
  // landing during a build, then follow the recorded loop at its own tempo.
  get beatPosition() {
    const ctx = this.output?.context
    if (ctx?.state !== 'running') return
    if (this.rolling) return (ctx.currentTime - this.rolling.end) / cueTiming(this.track, this.rolling.name).beat
    if (!this.release) return
    const loop = this.loopPosition?.()
    if (loop) {
      const beats = cueTiming(this.track, loop.name).beats!
      return loop.offset * beats / this.buffers.get(loop.name)!.duration
    }
    return (ctx.currentTime - this.themeOrigin) / (this.theme ? cueTiming(this.track, this.theme).beat : this.beat)
  }

  get victoryPosition() {
    return this.theme === 'victory' ? this.beatPosition : undefined
  }

  setLevel(level: number) {
    const track = Math.min(arrangements.length, Math.ceil(level / 2))
    if (track === this.track) return
    this.rolling?.release?.()
    this.rolling = undefined
    this.release?.()
    this.release = undefined
    this.endWin = undefined
    this.victoryLoop = undefined
    if (this.theme) this.theme = 'waiting'
    this.track = track
    this.alternate = false
    this.buffers.clear()
    this.longDrums = undefined
    for (const name of trackCues) void this.load(name, track)
  }

  private async load(name: Cue, track: number) {
    const decoder = this.decoder
    if (!decoder) return
    const folder = track > 1 ? track + '/' : ''
    let buffer: AudioBuffer
    try {
      const response = await fetch(clips[`../assets/jackpot/${folder}${name}.mp3`])
      if (!response.ok) throw Error(response.statusText)
      buffer = await decoder.decodeAudioData(await response.arrayBuffer())
    } catch {
      console.warn(`Music cue unavailable: ${track}/${name}`)
      return
    }
    if (track !== this.track || this.buffers.has(name)) return
    if (name === 'drums')
      this.longDrums = extendDrums(decoder, buffer, { ...this.timing, beat: cueTiming(track, name).beat })
    if (name === 'victory') this.victoryLoop = winLoop(buffer, this.beat, this.timing.joinBeat * this.beat)
    this.buffers.set(name, buffer)
    if (this.theme === name) {
      this.startTheme()
    }
    if (this.rolling?.name === name) this.startBuild()
  }

  connect(ctx: AudioContext, master: GainNode) {
    const output = (this.output = ctx.createGain())
    this.backing = ctx.createGain()
    this.backing.connect(output)
    output.connect(master)
    const visibility = () => {
      output.gain.setTargetAtTime(document.hidden ? 0 : 1, ctx.currentTime, 0.04)
    }
    visibility()
    document.addEventListener('visibilitychange', visibility)
    this.startTheme()
  }

  // The audio clock pauses with browser autoplay restrictions. The two
  // highlights can then follow the voice even if the player spins immediately.
  async intro(theme: 'start' | 'waiting' | 'legendary', lead: number, announce: boolean) {
    const id = ++this.introId
    this.alternate = false
    // A quick restart can arrive while the title is queued or still speaking.
    if (this.voiceClock) {
      if (this.theme !== theme) this.play(theme)
      return this.voiceClock
    }
    this.play(theme)
    const buffer = announce && await this.recording
    // A restart can supersede an intro while the recording is decoding.
    if (id !== this.introId) return
    if (!buffer || !this.output || !this.backing) {
      const start = performance.now()
      return () => (performance.now() - start) / 1000 - lead
    }
    const ctx = this.output.context
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(this.output)
    const start = ctx.currentTime + lead
    const gain = this.backing.gain
    gain.setTargetAtTime(0.38, start - 0.1, 0.05)
    gain.setTargetAtTime(1, start + buffer.duration - 0.28, 0.2)
    this.voiceClock = () => ctx.currentTime - start
    source.onended = () => { this.voiceClock = undefined }
    source.start(start)
    return this.voiceClock
  }

  fadeIntro() {
    if (this.theme !== 'start') return false
    // Detach the melody and its queued loop so Skip and win cues can't cut the fade short.
    this.changeTheme(undefined)
    return true
  }

  get pumpBeat() {
    return cueTiming(this.track, 'rise').beat
  }
  pumpRise(seconds: number) {
    if (!this.output) return
    this.changeTheme(undefined)
    this.rolling = { name: 'rise', end: this.output.context.currentTime + seconds, extended: false }
    this.startBuild()
  }
  build(seconds: number, legendary: boolean, opening: boolean) {
    if (!this.output) return
    const ctx = this.output.context
    const now = ctx.currentTime
    const name = this.buildName(legendary, opening)
    if (!legendary && !opening) this.alternate = !this.alternate
    this.changeTheme(undefined)
    this.rolling = { name, end: now + seconds, extended: legendary && seconds > challengeDuration }
    this.startBuild()
    return () => ctx.state === 'running' ? ctx.currentTime - now : undefined
  }

  private startBuild() {
    if (!this.rolling || !this.output) return
    const { name, end, extended } = this.rolling
    const when = this.output.context.currentTime
    const left = end - when
    if (left <= 0) return
    const beat = downbeat[name] + (extended ? Math.round(4 * cueTiming(this.track, name).beat * 44100) / 44100 : 0)
    this.rolling.release = this.sound(name, {
      when, offset: Math.max(0, beat - left), buffer: extended ? this.longDrums : undefined,
    })?.stop
  }

  play(name: Theme) {
    let playback: Playback | undefined
    if (this.rolling) {
      const build = this.rolling
      // These pairs share the same recorded downbeat. Join at the same
      // sample even when the frame that reveals the win runs a little late.
      const shared =
        (build.name === 'drums' && name === 'victory') ||
        (build.name === 'rise' && name === 'waiting')
      const now = this.output!.context.currentTime
      if (shared && build.release && this.buffers.has(name) && Math.abs(now - build.end) < 0.2) {
        const when = Math.max(build.end, now + 0.012)
        playback = { when, offset: when - build.end, attack: spliceFade }
        build.release(when, spliceFade)
      } else build.release?.()
      this.rolling = undefined
    }
    this.changeTheme(name, playback)
  }

  private changeTheme(name: Theme | undefined, playback?: Playback) {
    if (this.theme === name && this.release && (name === 'waiting' || name === 'legendary')) return
    // Keep restarts short so two copies of the opening don't play together.
    const fade = this.theme === 'start' && name !== 'start' ? 2 : undefined
    this.release?.(undefined, fade)
    this.release = undefined
    this.endWin = undefined
    this.theme = name
    if (name) this.startTheme(playback)
  }

  finishWin() {
    // A delayed decode or audio unlock must not launch a loop after settlement.
    if (!this.release && (this.theme === 'bonus' || this.theme === 'victory')) this.changeTheme('waiting')
    this.endWin?.()
    this.endWin = undefined
  }

  private startTheme(playback: Playback = {}) {
    const name = this.theme
    if (!name || !this.output) return
    const buffer = this.buffers.get(name)
    if (!buffer) return
    const when = playback.when ?? this.output.context.currentTime
    const origin = when - (playback.offset ?? 0)
    const bonus = name === 'bonus' ? this.bonus : undefined
    this.themeOrigin = origin + (bonus?.firstBeat ?? 0)
    if (name === 'waiting' || name === 'legendary') {
      this.release = this.sound(name, playback)?.stop
      return
    }
    // Track one blends over its last bar. The other recordings resolve
    // into A minor with a short recorded tail overlapping the waiting loop.
    const { joinBeat, loopOffset } = this.timing
    const bar = name === 'victory' ? this.victoryLoop : undefined
    let loop: ReturnType<Music['sound']>
    const theme = this.sound(name, {
      ...playback,
      when,
      loop: bar,
      ended: () => {
        if (!loop) return this.changeTheme('waiting')
        this.theme = 'waiting'
        this.release = loop.stop
      },
    })
    if (!theme) return
    const queueWaiting = () => {
      // The backing enters under the recorded tail on the cue sheet marker.
      const handoff = bonus ? bonus.firstBeat + bonus.handoff * bonus.beat : buffer.duration - 0.92
      let join = origin + (bar?.join ?? handoff)
      if (bar) {
        // Let this bar resolve and shift the original handoff by whole repeats.
        theme.source.loop = false
        const elapsed = theme.source.context.currentTime - origin
        const length = bar.end - bar.start
        join += Math.max(0, Math.floor((elapsed - bar.start) / length)) * length
      }
      if (bar) {
        if (joinBeat === 12) theme.gain.setTargetAtTime(0, join, 0.78)
        else {
          // Tracks 2–5 have only 400 ms of recorded decay. Ease down over
          // the last bar, leaving the matching chord audible under waiting.
          const start = Math.max(theme.source.context.currentTime, join - 4 * this.beat)
          theme.gain.setTargetAtTime(levels.victory * 0.36, start, 2 * this.beat)
        }
      }
      loop = this.sound('waiting', {
        when: join,
        offset: name === 'victory' ? loopOffset : 0,
        attack: name === 'start' ? 0.06 : name === 'bonus' ? 0.22 : joinBeat === 16 ? 0.12 : 0.38,
      })
    }
    if (bar) this.endWin = queueWaiting
    else queueWaiting()
    this.release = (when, fade) => {
      theme.stop(when, fade)
      loop?.stop()
    }
  }

  private sound(name: Cue, { buffer = this.buffers.get(name), when, offset = 0, attack = 0.065, loop, ended }: Playback) {
    if (!this.output || !this.backing || !buffer) return
    const ctx = this.output.context
    when ??= ctx.currentTime
    const source = ctx.createBufferSource()
    source.buffer = buffer
    if (loop) {
      source.loopStart = loop.start
      source.loopEnd = loop.end
      source.loop = true
    }
    // Apply the saved position only if the first cue is the same loop.
    const saved = this.resume
    this.resume = undefined
    if (name === 'waiting' || name === 'legendary') {
      source.loop = true
      const track = this.track
      if (
        saved?.track === track && saved.name === name &&
        Number.isFinite(saved.offset) && saved.offset >= 0 && saved.offset < buffer.duration
      ) offset = saved.offset
      const start = when
      this.loopPosition = () => {
        const elapsed = ctx.currentTime - start
        if (elapsed < 0) return
        return { track, name, offset: (offset + elapsed) % buffer.duration }
      }
    }
    const volume = ctx.createGain()
    volume.gain.value = 0
    volume.gain.setTargetAtTime(levels[name], when, attack)
    source.connect(volume).connect(this.backing)
    source.onended = ended ?? null
    source.start(when, offset)
    const stop = (end = ctx.currentTime, fade = 0.09) => {
      if (source.loop) this.loopPosition = undefined
      source.onended = null
      volume.gain.cancelScheduledValues(end)
      if (name === 'start') {
        volume.gain.setValueAtTime(volume.gain.value, end)
        volume.gain.linearRampToValueAtTime(0, end + fade)
        source.stop(end + fade)
        return
      }
      volume.gain.setTargetAtTime(0, end, fade)
      source.stop(end + 6 * fade)
    }
    return { source, gain: volume.gain, stop }
  }
}
