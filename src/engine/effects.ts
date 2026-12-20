import type { Game } from './game'

export const boosts = [
  'Triple zigzag wins',
  'Half-price Pump',
  'Double Collect',
  'All Cherries wild',
  'Juice from every lock',
  'Double match wins',
]
export function boost(g: Game, fruit: number) {
  return !!g.boosts?.includes(fruit)
}

// Draw separately from reel stops, level cards and challenge odds.
export function specialTask(g: Game, index: number) {
  let n = g.rng ^ Math.imul(g.stats.spins + 1, 0x9e3779b9) ^ index
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  return n >>> 0 < 0x40000000
}
