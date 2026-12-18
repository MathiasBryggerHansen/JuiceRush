import { type ReelMotion, slotsPerSecond } from '../fx/reel'

// One seamless second of a spinning mechanism. The motor, ratchet and
// cabinet vibration all follow the same slightly uneven rotation.
export function reelBuffer(ctx: AudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  const tau = 2 * Math.PI
  let low = 0
  let high = 0
  const smooth = 1 - Math.exp((-tau * 550) / ctx.sampleRate)
  const bright = 1 - Math.exp((-tau * 3400) / ctx.sampleRate)
  for (let i = 0; i < data.length; i++) {
    const t = i / data.length
    const cycle = tau * 3 * t
    const rotation = t + 0.0055 * Math.sin(cycle)
    const motor = tau * 165 * rotation
    const whir = 0.063 * Math.sin(motor) + 0.052 * Math.sin(2 * motor) + 0.03 * Math.sin(4 * motor)
    // Each tooth strikes, then the pawl springs back against the wheel.
    const age = ((rotation * slotsPerSecond) % 1) / slotsPerSecond
    const hit = Math.exp(-age * 185)
    const rebound = age > 0.012 ? Math.exp(-(age - 0.012) * 280) : 0
    const noise = Math.random() * 2 - 1
    low += smooth * (noise - low)
    high += bright * (noise - high)
    const rattle = (high - low) * (0.08 + 1.17 * hit + 0.55 * rebound)
    const body = Math.sin(tau * 385 * age) * 0.19 * Math.exp(-age * 120)
    const ring = Math.sin(tau * 1460 * age) * 0.095 * hit
    data[i] = (whir + rattle + body + ring) * (0.73 + 0.27 * Math.cos(cycle))
  }
  return buffer
}

export function roll(
  ctx: AudioContext,
  bus: GainNode,
  buffer: AudioBuffer,
  i: number,
  motion: ReelMotion,
  count: number,
) {
  const now = ctx.currentTime
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  const pan = ctx.createStereoPanner()
  pan.pan.value = (i - 3) * 0.18
  const volume = ctx.createGain()
  source.connect(volume).connect(pan).connect(bus)
  const { duration, speed, peakRate, ticks } = motion
  const rates = Float32Array.from({ length: 129 }, (_, j) =>
    Math.max(0.18, peakRate * speed(duration * j / 128)))
  source.playbackRate.setValueCurveAtTime(rates, now, duration)
  const level = 0.59 / Math.sqrt(count)
  volume.gain.setValueAtTime(0, now)
  volume.gain.linearRampToValueAtTime(level, now + 0.11)
  // Hand off to discrete, full-pitch clicks as the last fruits pass.
  if (ticks.length) {
    volume.gain.setValueAtTime(level, now + ticks[0] - 0.25)
    volume.gain.linearRampToValueAtTime(0, now + ticks[0])
  }
  source.start(now, i * 0.334)
  // Bound the loop even when a background tab suspends the animation clock.
  volume.gain.setTargetAtTime(0, now + duration, 0.012)
  source.stop(now + duration + 0.07)
  return () => {
    const end = ctx.currentTime
    volume.gain.cancelScheduledValues(end)
    volume.gain.setTargetAtTime(0, end, 0.006)
    source.stop(end + 0.035)
  }
}
