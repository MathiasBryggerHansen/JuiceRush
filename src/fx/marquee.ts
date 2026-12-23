import { challengeDuration, victoryBeat } from '../audio/timing'

// Five pulses at the original cadence, plus the time to reach the last reel.
const pulseDuration = 5 / 1.175
export const introDuration = 5.2
export const titleLead = 0.6

// Onset, emphasis and tail of each word in juicerush.wav, in seconds.
const words = [
  [0.05, 0.34, 0.95],
  [1.18, 1.36, 2.1],
]

export function titleSweep(seconds: number, word: number) {
  const [start, peak, end] = words[word]
  if (seconds <= start || seconds >= end) return 0
  // Reach the centre of each word on its strongest vowel.
  return seconds < peak
    ? 0.5 * (seconds - start) / (peak - start)
    : 0.5 + 0.5 * (seconds - peak) / (end - peak)
}
export const wrap = (t: number) => t - Math.floor(t)

export const beatPeriod = 2 * victoryBeat

function beatPulse(time: number) {
  const delta = time - Math.round(time / victoryBeat) * victoryBeat
  return Math.max(0, 1 - (delta / (delta < 0 ? 0.075 : 0.22)) ** 2) ** 2
}

// The drum track opens with a pickup. Count back from the final downbeat
// so the pulse phase is identical with or without the additional bar.
export function drumPulse(elapsed: number) {
  return beatPulse(elapsed - challengeDuration)
}

type Frame = { x: number; y: number; width: number; height: number }
export function lightWave(frame: Frame, time: number, strength: number, wide: boolean) {
  const phase = wrap(time / victoryBeat)
  const reach = Math.max(frame.width * 0.42, frame.y * 1.25) * (wide ? 1.32 : 1)
  const radius = phase * reach
  const intensity = strength * (1 - phase ** 3)
  // Sample the same moving band at the location of each star and particle.
  const at = (x: number, y: number) => {
    const dx = Math.max(0, frame.x - x, x - frame.x - frame.width)
    const dy = Math.max(0, frame.y - y, y - frame.y - frame.height)
    const gap = (Math.sqrt(dx * dx + dy * dy) - radius) / (reach * 0.19)
    return intensity * Math.max(0, 1 - gap * gap) ** 2
  }
  return { frame, radius, intensity, at }
}

export type LightWave = ReturnType<typeof lightWave>

// Victory starts on the downbeat. Accent every other beat.
export function heartbeat(seconds: number) {
  return beatPulse(seconds) * (Math.round(seconds / victoryBeat) % 2 ? 0.78 : 1)
}

// Smoothly reverse at the ends of the diffuser. A full cycle visits both ends.
export function railSweep(cycles: number, lower: boolean) {
  return 0.5 + (lower ? 0.5 : -0.5) * Math.cos(cycles * Math.PI * 2)
}

// Both channels are centered, but the glass extends past their end caps.
export function railFocus(wheel: number, boardWidth: number, railWidth: number) {
  const x = 0.5 + (wheel - 3) * boardWidth / (7 * railWidth)
  return Math.max(0, Math.min(1, x))
}

export function wave(time: number, column: number, row: number) {
  const t = time - 0.114 * column - 0.105 * row
  if (t <= 0 || t >= pulseDuration) return 0
  return Math.sin(t * Math.PI * 2.35) * Math.min(1, (pulseDuration - t) / 0.8, t * 7)
}
