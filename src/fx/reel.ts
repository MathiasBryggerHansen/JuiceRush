import { challengeDuration } from '../audio/timing'
import type { ChallengeStop } from './challenge'

export const kick = 0.056
export const settle = 0.136
const ramp = 0.22
export const slotsPerSecond = 21

export function reelMotion(order: number, count: number, offset: number, length: number, stop?: ChallengeStop) {
  const land = stop?.land ?? (order === count - 1 ? 3.6 : 1.76 + 1.84 * order / (count - 1))
  const duration = land - kick - settle
  const extended = land > challengeDuration
  const power = extended ? 2.5 : 2
  let brake = stop?.brake ?? ramp
  let travel = Math.min(land, challengeDuration) - kick - settle - (ramp + brake) / 2
  const turns = Math.max(1, Math.round((travel * slotsPerSecond - offset) / length))
  let distance = turns * length + offset
  // An extra bar adds one turn at the same cruise speed. Solve for braking
  // time so the last reel moves identically until the others have landed.
  if (extended) {
    travel += length * travel / distance
    distance += length
    brake = (duration - ramp / 2 - travel) / (1 - 1 / power)
  }
  const speed = (seconds: number) =>
    Math.min(1, Math.max(0, seconds) / ramp, (Math.max(0, duration - seconds) / brake) ** (power - 1))
  const ease = (t: number) => {
    const time = t * duration
    if (time < ramp) return time ** 2 / (2 * ramp * travel)
    if (time < duration - brake) return (time - ramp / 2) / travel
    return 1 - (brake / (power * travel)) * ((duration - time) / brake) ** power
  }
  // Invert the braking curve for the last three ratchet teeth.
  const ticks = extended ? [3, 2, 1].map(left =>
    duration - brake * (left * power * travel / (distance * brake)) ** (1 / power)
  ) : []
  return { land, duration, distance, ease, speed, ticks, peakRate: distance / travel / slotsPerSecond }
}

export type ReelMotion = ReturnType<typeof reelMotion>
