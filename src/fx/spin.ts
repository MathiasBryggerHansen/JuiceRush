export const motions = ['drive', 'tide', 'orbit', 'storm', 'comets', 'warp'] as const
export type Motion = (typeof motions)[number]

// Shuffle only the artwork. Use the pre-spin counters so even a reload midway
// through a level preserves the order without reading a stop, payout or game RNG.
export function spinPlan(seed: number, level: number, turn: number) {
  let state = (seed ^ Math.imul(level, 0x9e3779b1)) >>> 0
  function next() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  let order: Motion[] = []
  for (let group = 0; group <= Math.floor(turn / motions.length); group++) {
    const recent = order.slice(-2)
    order = [...motions]
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    // Keep at least two other sequences between runs of the same motion.
    for (let i = 0; i < 2; i++) {
      if (!recent.includes(order[i])) continue
      const j = order.findIndex((motion, index) => index >= 2 && !recent.includes(motion))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
  }
  const motion = order[turn % motions.length]
  state = seed ^ Math.imul(turn + 1, 0x85ebca6b) ^ Math.imul(level, 0x9e3779b1)
  const offset = next()
  return { motion, offset, reverse: offset < 0.5, speed: 0.85 + next() * 0.35 }
}

export type SpinPlan = ReturnType<typeof spinPlan>
