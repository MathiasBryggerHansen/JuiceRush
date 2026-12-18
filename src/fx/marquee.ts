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

export function lampBeat(seconds: number, turn: number, inner: boolean) {
  // Split each side into opposing banks. Swap the lead row every heartbeat.
  const bank = Math.round(wrap(turn) * 32)
  const lead = (bank + Math.floor(seconds / beatPeriod)) % 2 === Number(inner)
  return heartbeat(seconds - (lead ? 0 : victoryBeat / 2))
}

// Match the spacing between rows to the pitch along each rounded edge.
export function lampRow(width: number, height: number, inner: boolean) {
  const size = width * 0.01375
  const pitch = size * 1.12
  const inset = size * 0.85 + (inner ? pitch : 0)
  const path = track(width, height, inset, width * 0.046 - inset)
  const count = Math.round(path.length / pitch)
  return { path, size, count, inset }
}

// Travel at constant speed around a rounded rectangle. Mirror the top-right
// quarter for the other three so neither the corners nor the seam need gaps.
export function track(width: number, height: number, inset: number, radius: number) {
  const x = width / 2 - inset
  const y = height / 2 - inset
  const straight = x - radius
  const arc = radius * Math.PI / 2
  const quarter = straight + arc + y - radius
  function point(turn: number) {
    const t = wrap(turn)
    const d = Math.min(t, Math.abs(t - 0.5), 1 - t) * 4 * quarter
    const a = Math.min(Math.PI / 2, Math.max(0, d - straight) / radius)
    const right = Math.min(straight, d) + radius * Math.sin(a)
    const up = y - radius * (1 - Math.cos(a)) - Math.max(0, d - straight - arc)
    return {
      x: width / 2 + (t < 0.5 ? right : -right),
      y: height / 2 + (t < 0.25 || t > 0.75 ? -up : up),
      angle: (t < 0.25 ? a : t < 0.5 ? Math.PI - a : t < 0.75 ? Math.PI + a : -a),
    }
  }
  return { length: 4 * quarter, point }
}

export function wave(time: number, column: number, row: number) {
  const t = time - 0.114 * column - 0.105 * row
  if (t <= 0 || t >= pulseDuration) return 0
  return Math.sin(t * Math.PI * 2.35) * Math.min(1, (pulseDuration - t) / 0.8, t * 7)
}
