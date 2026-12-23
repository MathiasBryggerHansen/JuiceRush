import { mixPlan } from './mix'

export const motions = ['drive', 'tide', 'orbit', 'storm', 'comets', 'warp'] as const
export type Motion = (typeof motions)[number]

// Each path hands the foreground to a different display. On phones the two
// side displays are stacked above and below the reels.
const paths = [
  ['top', 'left', 'board', 'right', 'deck'],
  ['right', 'board', 'left', 'deck', 'top'],
  ['deck', 'right', 'board', 'left', 'top'],
  ['left', 'top', 'board', 'deck', 'right'],
  ['board', 'deck', 'left', 'top', 'right'],
] as const
export type Pane = (typeof paths)[number][number]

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
  const speed = 0.85 + next() * 0.35
  const path: readonly Pane[] = paths[((seed >>> 0) + level + 2 * turn) % paths.length]
  // Pair the five light effects in a cycle so each has a different partner.
  // Drive has its own speed lines, so it can borrow any of the five.
  const partners = order.filter((m) => m !== 'drive')
  const partner =
    motion === 'drive'
      ? partners[Math.floor(offset * partners.length)]
      : partners[(partners.indexOf(motion) + 1) % partners.length]
  const curl = Math.floor(next() * 3)
  return { motion, offset, reverse: offset < 0.5, speed, path, partner, curl, mix: mixPlan(seed, level, turn) }
}

export type SpinPlan = ReturnType<typeof spinPlan>
