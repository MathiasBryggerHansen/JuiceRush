import type { Game, Wheel } from './game'

export const thresholds = [0, 2, 4, 7, 10]
export type Passive = { tier: number; fruits: number[] }
export const boosts = [
  'Triple zigzag wins',
  'Half-price Pump',
  'Double Collect',
  'All Cherries wild',
  'Juice from every lock',
  'Double match wins',
]
export const passiveRate = [10, 5, 10, 1, 1, 5]

export function strength(w: Wheel, fruit: number) {
  const p = w.passive
  return p ? p.tier * p.fruits.filter((f) => f === fruit).length * passiveRate[fruit] : 0
}

export function boost(g: Game, fruit: number) {
  return !!g.boosts?.includes(fruit)
}

// Draw separately from reel stops, level cards and challenge odds.
export function specialTask(g: Game, index: number) {
  let n = g.rng ^ Math.imul(g.stats.spins + 1, 0x9e3779b9) ^ index
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  return n >>> 0 < 0x40000000
}
