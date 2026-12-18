export const kick = 0.056
export const settle = 0.136
const ramp = 0.22
export const slotsPerSecond = 21

// Only moving reels take a place in the sequence. Reserve the last second
// of the drum roll for a single reel, independent of the spin's outcome.
function landing(order: number, count: number, challenge: boolean) {
  if (order === count - 1) return challenge ? 4.6 : 3.6
  if (!challenge) return 1.76 + 1.84 * order / (count - 1)
  if (count === 2) return 2.8
  return 1.76 + 1.84 * (order / (count - 2)) ** 1.3
}

export function reelMotion(order: number, count: number, offset: number, length: number, challenge: boolean) {
  const land = landing(order, count, challenge)
  const duration = land - kick - settle
  const last = challenge && order === count - 1
  const acceleration = challenge ? Math.min(1.45, duration - 0.88) : ramp
  const brake = challenge ? Math.max(ramp, duration - 2.75) : ramp
  // Integrate the speed curve: linear launch, cruise, then a longer tail
  // for the last reel. Whole extra turns preserve the actual chosen stop.
  const power = last ? 2.5 : 2
  const travel = duration - acceleration / 2 - brake + brake / power
  const turns = Math.round((travel * slotsPerSecond - offset) / length)
  const distance = turns * length + offset
  const speed = (seconds: number) =>
    Math.min(1, Math.max(0, seconds) / acceleration, (Math.max(0, duration - seconds) / brake) ** (power - 1))
  const ease = (t: number) => {
    const time = t * duration
    if (time < acceleration) return time ** 2 / (2 * acceleration * travel)
    if (time < duration - brake) return (time - acceleration / 2) / travel
    return 1 - (brake / (power * travel)) * ((duration - time) / brake) ** power
  }
  // Invert the braking curve for the last three ratchet teeth.
  const ticks = last ? [3, 2, 1].map(left =>
    duration - brake * (left * power * travel / (distance * brake)) ** (1 / power)
  ) : []
  return { land, duration, distance, ease, speed, ticks, peakRate: distance / travel / slotsPerSecond }
}

export type ReelMotion = ReturnType<typeof reelMotion>
