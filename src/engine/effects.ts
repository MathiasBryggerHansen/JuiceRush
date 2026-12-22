import type { Game, Task } from './game'

export const boosts = [
  'Triple zigzag wins',
  'Half-price Pump',
  'Triple collection',
  'All Cherries wild',
  'No lock cooldown',
  'Triple match wins',
]
export const durations = [2, 2, 2, 2, 3, 1]

export function boost(g: Game, fruit: number) {
  return !!g.boosts?.includes(fruit)
}

// Before timed effects, saved boosts lasted one regular spin.
export const turnsLeft = (g: Game, f: number) => boost(g, f) ? g.boostTurns?.[f] ?? 1 : 0

export function advanceBoosts(g: Game, completed: Task[]) {
  const turns = durations.map((_, f) => Math.max(0, turnsLeft(g, f) - 1))
  const ids = (g.boosts ?? []).filter(f => turns[f])
  for (const { special, fruit } of completed) {
    if (!special) continue
    if (!turns[fruit]) ids.push(fruit)
    turns[fruit] += durations[fruit]
  }
  if (ids.length) {
    g.boosts = ids
    g.boostTurns = turns
  } else {
    delete g.boosts
    delete g.boostTurns
  }
}

// Draw separately from reel stops, level cards and challenge odds.
export function specialTask(g: Game, index: number) {
  let n = g.rng ^ Math.imul(g.stats.spins + 1, 0x9e3779b9) ^ index
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  return n >>> 0 < 0x33333333
}
