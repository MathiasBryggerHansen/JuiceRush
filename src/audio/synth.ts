import { reelBuffer, roll } from './reel'
import { Music } from './music'
import type { ReelMotion } from '../fx/reel'
import starToken from '../assets/coins/star-token.wav'
import starburst from '../assets/coins/starburst.wav'
import spin from '../assets/controls/spin.wav'
import pump from '../assets/controls/pump.wav'
import latch from '../assets/controls/latch.wav'
import release from '../assets/controls/release.wav'
import line from '../assets/controls/line.wav'
import menu from '../assets/controls/menu.wav'
import rebound from '../assets/controls/return.wav'
import pressure from '../assets/controls/pressure.wav'

const controls = { spin, pump, latch, release, line, menu, rebound, pressure }

// Short enveloped voices, with a compressor so dense cascades stay comfortable.
export class Synth {
  readonly music = new Music()
  private ctx?: AudioContext
  private bus?: GainNode
  private master?: GainNode
  private noise?: AudioBuffer
  private mechanism?: AudioBuffer
  private samples = new Map<string, AudioBuffer>()
  private wheels = new Map<number, () => void>()
  constructor(public enabled: boolean, private onStateChange: () => void) {}

  get playing() {
    return this.enabled && this.ctx?.state === 'running'
  }

  unlock() {
    if (!window.AudioContext) return
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext())
      for (const url of [starToken, starburst, ...Object.values(controls)]) {
        fetch(url)
          .then((response) => response.arrayBuffer())
          .then((bytes) => ctx.decodeAudioData(bytes))
          .then((buffer) => this.samples.set(url, buffer))
          .catch(() => console.warn('Game sound unavailable', url))
      }
      ctx.addEventListener('statechange', this.onStateChange)
      this.bus = ctx.createGain()
      this.master = ctx.createGain()
      this.master.gain.value = this.enabled ? 0.55 : 0
      this.music.connect(ctx, this.master)
      this.bus.connect(this.master)
      // Short, damped stereo reflections give the mechanism and bells a shared space.
      const room = ctx.createConvolver()
      const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 0.42), ctx.sampleRate)
      for (let side = 0; side < 2; side++) {
        const samples = impulse.getChannelData(side)
        let reflection = 0
        for (let i = Math.floor(ctx.sampleRate * 0.018); i < samples.length; i++) {
          reflection = reflection * 0.65 + (Math.random() * 2 - 1) * 0.35
          samples[i] = reflection * (1 - i / samples.length) ** 4
        }
      }
      room.buffer = impulse
      const wet = ctx.createGain()
      wet.gain.value = 0.42
      this.bus.connect(room).connect(wet).connect(this.master)
      const compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -17
      compressor.knee.value = 12
      compressor.ratio.value = 4
      compressor.release.value = 0.14
      this.master.connect(compressor).connect(ctx.destination)
      this.noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate)
      const pcm = this.noise.getChannelData(0)
      for (let i = 0; i < pcm.length; i++) pcm[i] = (Math.random() * 2 - 1) * (1 - i / pcm.length) ** 3
    }
    const ctx = this.ctx
    // A browser may reject this request until a trusted gesture. Leave the
    // intro queued on the same clock so a retry never layers a second copy.
    if (this.enabled && ctx.state !== 'running') void ctx.resume().catch(() => {})
    this.master!.gain.setTargetAtTime(this.enabled ? 0.55 : 0, ctx.currentTime, 0.009)
  }
  private tone(
    hz: number,
    end: number,
    duration: number,
    level: number,
    type: OscillatorType = 'sine',
    delay = 0,
    pan = 0,
  ) {
    if (!this.enabled || !this.ctx) return
    const ctx = this.ctx,
      start = ctx.currentTime + delay
    const osc = ctx.createOscillator(),
      gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(hz, start)
    osc.frequency.exponentialRampToValueAtTime(end, start + duration * 0.77)
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(level, start + 0.007)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(gain)
    if (pan) {
      const stereo = ctx.createStereoPanner()
      stereo.pan.value = pan
      gain.connect(stereo).connect(this.bus!)
    } else gain.connect(this.bus!)
    osc.start(start)
    osc.stop(start + duration + 0.01)
  }
  private tick(level: number, frequency = 2400, delay = 0) {
    if (!this.ctx || !this.enabled) return
    const src = this.ctx.createBufferSource(),
      gain = this.ctx.createGain()
    src.buffer = this.noise!
    gain.gain.value = level
    const bp = this.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = frequency * (0.95 + Math.random() * 0.1)
    src.connect(bp).connect(gain).connect(this.bus!)
    src.start(this.ctx.currentTime + delay)
    this.tone(650, 180, 0.055, level * 0.36, 'triangle', delay)
  }
  private control(name: keyof typeof controls, level: number, rate = 1, delay = 0) {
    if (!this.enabled || !this.ctx) return
    const sample = this.samples.get(controls[name])
    if (!sample) {
      // The first user gesture may arrive before the samples decode.
      if (!delay) this.tick(level * .45, 1700 * rate)
      return
    }
    const source = this.ctx.createBufferSource()
    const gain = this.ctx.createGain()
    source.buffer = sample
    source.playbackRate.value = rate * (.97 + Math.random() * .06)
    gain.gain.value = level * (.95 + Math.random() * .1)
    source.connect(gain).connect(this.bus!)
    source.start(this.ctx.currentTime + delay)
  }
  button(kind: 'spin' | 'pump' | 'cancel' | 'rebound' | 'lock' | 'unlock' | 'line' | 'unline' | 'menu' | 'disabled' | 'confirm') {
    switch (kind) {
      case 'spin': return this.control('spin', .67, .85)
      case 'pump':
        this.control('spin', .61, .68)
        return this.control('pump', .17, 1.14, .035)
      case 'cancel': return this.control('release', .41, .85)
      case 'rebound': return this.control('rebound', .31, .87)
      case 'lock': return this.control('latch', .49, .88)
      case 'unlock': return this.control('release', .53, 1.1)
      case 'line': return this.control('line', .45, 1.15)
      case 'unline': return this.control('line', .37, .82)
      case 'menu': return this.control('menu', .35)
      case 'disabled': return this.control('menu', .19, .62)
      case 'confirm':
        this.control('latch', .55, .72)
        return this.control('pressure', .37, .95, .035)
    }
  }
  lever() {
    this.tick(0.45, 1150)
    this.tone(154, 52, 0.23, 0.37)
    this.tick(0.32, 2850, 0.068)
    this.tone(318, 196, 0.13, 0.15, 'triangle', 0.068)
  }
  spinReel(i: number, motion: ReelMotion, count: number) {
    if (!this.ctx) return
    this.mechanism ??= reelBuffer(this.ctx)
    this.wheels.set(i, roll(this.ctx, this.bus!, this.mechanism, i, motion, count))
  }
  ratchet(i: number) {
    this.tick(0.34, 1850)
    this.tone(380, 165, 0.09, 0.14, 'triangle', 0, (i - 3) * 0.18)
  }
  stopReels() {
    this.wheels.forEach((release) => release())
    this.wheels.clear()
  }
  stop(i: number) {
    this.wheels.get(i)?.()
    this.wheels.delete(i)
    this.tick(0.61, 2100)
    this.tick(0.32, 3600, 0.042)
    this.tone(142, 64, 0.16, 0.29)
    const hz = 261.63 * 2 ** ([0, 2, 4, 7, 9, 12, 16][i] / 12)
    const pan = (i - 3) * 0.18
    this.tone(hz, hz, 0.33, 0.15, 'sine', 0.012, pan)
    this.tone(hz * 2.01, hz * 2, 0.56, 0.115, 'sine', 0.013, pan)
    this.tone(hz * 3.94, hz * 3.94, 0.18, 0.052, 'sine', 0.012, pan)
  }
  legendarySpin() {
    for (const [i, hz] of [523, 784, 1047].entries())
      this.tone(hz, hz * 1.01, 0.21, 0.095, 'sine', 0.045 * i)
  }
  glug(up = true) {
    for (let i = 0; i < 4; i++) {
      const f = 220 + i * 48
      this.tone(up ? f : f * 1.8, up ? f * 2 : f * 0.47, 0.145, 0.16, 'sine', 0.056 * i)
    }
  }
  overflow() {
    this.tone(173, 49, 0.65, 0.44)
    for (let i = 0; i < 3; i++) {
      this.tone(220, 440, 0.27, 0.24, 'triangle', i * 0.18)
      this.tone(330, 660, 0.27, 0.1, 'sine', i * 0.18)
    }
  }
  bubble(charge: number) {
    const hz = 145 * 2 ** (charge * 2.45)
    this.tone(hz, hz * 1.86, 0.121, 0.14 + charge * 0.05)
    this.tone(hz * 0.48, hz, 0.17, 0.093, 'triangle')
    this.tick(0.018 + charge * 0.06)
  }
  victory() {
    // Let the drum hit through, then answer the opening E minor phrase.
    const notes = [659.26, 783.99, 987.77, 1318.51]
    notes.forEach((hz, i) => {
      const delay = (i + 1) * this.music.beat / 4
      const pan = (i - 1.5) * 0.22
      this.tone(hz, hz, 0.85, 0.105, 'triangle', delay, pan)
      this.tone(hz * 2.004, hz * 2, 0.65, 0.035, 'sine', delay, -pan)
    })
  }
  payout(power: number, large: boolean) {
    if (!this.enabled || !this.ctx) return
    this.chord(power)
    const buffer = this.samples.get(large ? starburst : starToken)
    if (!buffer) return
    const source = this.ctx.createBufferSource()
    const gain = this.ctx.createGain()
    source.buffer = buffer
    gain.gain.value = large ? 0.78 : 0.6
    source.connect(gain).connect(this.bus!)
    // Star Token answers the chord. Starburst fills the entire payout beat.
    source.start(this.ctx.currentTime + (large ? 0 : 0.12))
  }
  chord(power = 1) {
    const notes = [0, 4, 7, 12, 16, 19, 24, 28]
    this.tone(130.81, 130.81, 0.86, 0.25)
    notes.slice(0, Math.min(8, 3 + power)).forEach((n, j) => {
      const hz = 261.63 * 2 ** (n / 12)
      const side = j % 2 ? 0.32 : -0.32
      this.tone(hz, hz, 0.72, 0.19, 'triangle', j * 0.047, side)
      this.tone(hz * 2.008, hz * 2, 0.84, 0.06, 'sine', j * 0.047, -side)
      this.tone(hz, hz, 0.57, 0.046, 'sine', j * 0.047 + 0.141, -side)
    })
  }
  note(i: number, combo: number) {
    const hz = 329.63 * 2 ** (([0, 4, 7, 12, 16, 19, 24][i] + Math.min(7, combo * 2 - 2)) / 12)
    this.tone(hz, hz, 0.43, 0.19, 'triangle')
    this.tone(hz * 2.004, hz * 2, 0.29, 0.072)
    this.tone(hz * 3, hz * 3, 0.13, 0.028)
  }
}
