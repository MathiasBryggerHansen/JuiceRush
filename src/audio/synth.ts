import { reelBuffer, roll } from './reel'
import { Music } from './music'
import type { Power } from '../fx/powerScene'
import type { ReplyPowers } from '../fx/chain'
import type { ReelMotion } from '../fx/reel'
import starToken from '../assets/coins/star-token.wav'
import starburst from '../assets/coins/starburst.wav'
import rain from '../assets/coins/coin-shower.wav'
import clink from '../assets/coins/gold-clink.wav'
import rush from '../assets/coins/gold-rush.wav'
import cash from '../assets/coins/cash-register.wav'
import spin from '../assets/controls/spin.wav'
import pump from '../assets/controls/pump.wav'
import latch from '../assets/controls/latch.wav'
import release from '../assets/controls/release.wav'
import line from '../assets/controls/line.wav'
import menu from '../assets/controls/menu.wav'
import rebound from '../assets/controls/return.wav'
import pressure from '../assets/controls/pressure.wav'

import fxignition from '../assets/pump/ignition.mp3'
import fxsurge from '../assets/pump/surge.mp3'
import fxeffervescence from '../assets/pump/effervescence.mp3'
import fxpop from '../assets/pump/pop.mp3'
import fxrelease from '../assets/pump/release.mp3'
const coinEffects = { rain, clink, rush, cash, unlock: starToken, burst: starburst }
export type CoinEffect = keyof typeof coinEffects
const pumpEffects = {
  ignition: fxignition,
  surge: fxsurge,
  effervescence: fxeffervescence,
  pop: fxpop,
  release: fxrelease,
}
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
      for (const url of [...Object.values(coinEffects), ...Object.values(controls), ...Object.values(pumpEffects)]) {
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
  pumpSounds() {
    return this.effects(pumpEffects)
  }
  coinSounds() {
    return this.effects(coinEffects)
  }
  private effects<K extends string>(effects: Record<K, string>) {
    const sources = new Set<AudioBufferSourceNode>()
    const play = (name: K, volume: number, rate = 1, pan = 0) => {
      const ctx = this.ctx,
        sample = this.samples.get(effects[name])
      if (!this.enabled || !ctx || !sample) return
      const src = ctx.createBufferSource(),
        gain = ctx.createGain(),
        stereo = ctx.createStereoPanner()
      src.buffer = sample
      src.playbackRate.value = rate
      src.loop = name === 'effervescence'
      stereo.pan.value = pan
      gain.gain.value = volume
      src.connect(gain).connect(stereo).connect(this.master!)
      src.onended = () => sources.delete(src)
      sources.add(src)
      src.start()
    }
    const stop = () => {
      for (const s of sources) s.stop()
      sources.clear()
    }
    return { play, stop }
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
  // Short attacks are called by the same timeline as the corresponding motion.
  fortune(tier: number, phase: number) {
    const weight = tier / 5
    if (phase === 0) {
      this.tone(106, 428, .47, .12)
      this.bubble(.35)
    } else if (phase === 1) {
      this.tone(158, 46, .22 + .24 * weight, .17 + .24 * weight)
      this.tick(.12 + .1 * weight, 3200)
      for (let j = 0; j < tier; j++)
        this.tone(900 + j*167, 1270 + j*191, .22, .052, 'sine', j*.034, Math.sin(j*2.7))
    } else if (phase === .75 && tier >= 5) {
      this.tone(122, 49, .24, .24)
    } else {
      this.tone(132, 82, .17, .16)
      this.tone(992 + phase*610, 1370 + phase*610, .28, .085, 'sine', 0, Math.sin(phase*9))
      this.bubble(phase)
    }
  }

  power(kind: Power, phase: number) {
    if (kind === 'basket') {
      if (!phase) return this.tone(196, 615, 0.44, 0.13)
      this.tone(710, 68, 0.19, 0.42)
      this.tick(0.32, 2350)
      for (let i=0;i<6;i++) this.tone(360+i*105, 870+i*146, 0.1, 0.13, 'sine', i*.037, Math.sin(i*2))
    } else if (kind === 'flavor') {
      if (!phase) return this.tone(142, 286, 0.32, 0.19)
      this.tone(300 + 147*phase, 740 + 228*phase, 0.16, 0.16, 'sine', 0, phase%2 ? -.53 : .53)
    } else if (kind === 'wild') {
      for (const side of [-1,1]) this.tone(phase ? 442 : 460+side*240, phase ? 143 : 442,
        phase ? 0.21 : 0.36, 0.14, 'triangle', 0, side*.8)
      if (phase) this.tone(199,55,.31,.36)
    } else if (kind === 'concentrate') {
      if (!phase) return this.tone(87, 510, 0.39, 0.23, 'triangle')
      this.tone(188, 39, 0.34, 0.51)
      for(let i=0;i<5;i++) this.tick(.19-i*.024,3400-i*610,i*.028)
    } else if (!phase) this.tone(72, 196, 0.25, 0.15)
  }
  discharge() {
    // Follow the three electric returns with a short, falling pressure tone.
    for (const [delay, level] of [[0, 1], [0.275, 0.74], [0.53, 0.45]]) {
      this.tick(0.39 * level, 3940, delay)
      this.tick(0.22 * level, 1860, delay + 0.022)
      this.tone(910, 95, 0.106, 0.09 * level, 'sawtooth', delay)
      this.tone(171, 49, 0.23, 0.35 * level, 'sine', delay + 0.024)
      for (let j = 0; j < 6; j++) {
        const hz = 370 + Math.random() * 810
        this.tone(hz, hz * 1.79, 0.046, 0.055 * level, 'sine', delay + 0.06 + j * 0.031, Math.random() - 0.5)
      }
    }
  }
  // A short pitch drop gives the sub a front edge on small speakers too.
  strike(count: number, payout = false) {
    if (!this.enabled || !this.ctx) return
    const weight = payout ? 1 : 0.47 + 0.115 * (count - 3)
    const ctx = this.ctx,
      now = ctx.currentTime
    const osc = ctx.createOscillator(),
      env = ctx.createGain()
    osc.frequency.setValueAtTime(131, now)
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.043)
    osc.frequency.exponentialRampToValueAtTime(43, now + 0.32)
    env.gain.setValueAtTime(0, now)
    env.gain.linearRampToValueAtTime(0.9 * weight, now + 0.008)
    env.gain.exponentialRampToValueAtTime(0.42 * weight, now + 0.102)
    env.gain.exponentialRampToValueAtTime(0.0001, now + (payout ? 0.64 : 0.39))
    osc.connect(env).connect(this.bus!)
    osc.start(now)
    osc.stop(now + 0.65)
    this.tone(192, 87, 0.31, 0.35 * weight, 'triangle')
  }

  // A short low-end answer and a crisp attack, without the main win's chord.
  reply(length: number, powers: ReplyPowers) {
    const weight = Math.min(1, 0.78 + (length - 3) * 0.07)
    this.tone(155, 61, 0.19, 0.53 * weight)
    this.tone(282, 120, 0.14, 0.23 * weight, 'triangle')
    this.tick(0.17, 2900)
    this.note(length - 3, 1)
    // Keep these shorter than a beat, including when several powers stack.
    if (powers.jets.length) this.tone(165, 490, 0.16, 0.14, 'triangle')
    const delay = powers.jets.length ? 0.16 : 0
    if (powers.lemon) {
      this.tick(0.23, 4100, delay)
      this.tone(850, 150, 0.095, 0.06, 'sawtooth', delay)
    }
    if (powers.berry) {
      this.tone(1318, 1318, 0.26, 0.085, 'sine', delay)
      this.tone(1977, 1977, 0.18, 0.05, 'sine', delay + 0.055)
    }
    if (powers.wilds.length) {
      this.tone(615, 280, 0.145, 0.12, 'sine', 0, -0.5)
      this.tone(280, 615, 0.145, 0.12, 'sine', 0.065, 0.5)
    }
    if (powers.juice) this.bubble(0.54)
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
