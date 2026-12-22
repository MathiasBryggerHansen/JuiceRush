import { fruitTier, stopsFor } from './modules'
import { modifier, rulesFor } from './levels'
import type { Game, Hit } from './game'
import { combinations, LINES } from './lines'
import { collectionFruits } from './collection'

// Base percentages by fruit and paid match length (3 through 7).
const TRIGGERS = [
  [2, 6, 12, 25, 100],
  [4, 8, 16, 32, 100],
  [10, 15, 25, 50, 100],
  [12, 32, 48, 64, 100],
  [15, 35, 55, 75, 100],
  [25, 45, 65, 85, 100],
]

type TankRisk = { fruit: number; rate: number; boost?: number }

// Only checked after every Overflow misses. Use the tank's own pre-spin
// percentage, before accounting for other tanks being checked first.
export function triggerRates(fruit: number, risks: TankRisk[]) {
  const risk = risks.find((r) => r.fruit === fruit)
  const boost = risk?.boost ?? risk?.rate ?? 0
  const rates = TRIGGERS[fruit].map((base) => Math.min(100, base + boost))
  return { boost, rates }
}

export interface Offer {
  fruit: number
  other: number
  goal: number
  otherGoal: number
  tier: number
  multiplier: number
  difficulty?: number
  royal?: boolean
  // Excess already removed from a tank for a mandatory challenge.
  overflow?: number
}

export interface Gamble extends Offer {
  stake: number
  payout: number
  bonus?: number[]
  collected: number[]
  lines: number[]
  won: boolean
}

// A pair of counts fits in a 22-by-22 table (seven wheels, three paths).
// Treat each possible stop as a unit, so crossed paths are correlated and
// a fruit shared by multiple paths contributes once per crossing.
export const MAX_COLLECTION = 7 * 3
const width = MAX_COLLECTION + 1
const index = (a: number, b: number) => a * width + b

// For planning, visit every useful legal hold combination. For the live
// preview, only evaluate the player's actual holds. Neither consumes RNG.
function probabilities(
  g: Game,
  lines: number[],
  a: number,
  b: number,
  planning: boolean,
  visit: (chances: Float64Array, lockMask: number) => void,
) {
  const wheels = g.wheels.map((w, i) => {
    const counts = new Map<number, number>()
    let fixed = 0
    const stops = stopsFor(w)
    for (const stop of new Set([...stops, w.stop])) {
      let pair = 0
      for (const l of lines) {
        const k = (stop + LINES[l][i]) % w.strip.length
        if (w.dry?.[k]) continue
        const fruits = collectionFruits(w.strip[k], fruitTier(w, k))
        if (fruits.includes(a)) pair += width
        if (fruits.includes(b)) pair++
      }
      if (stop === w.stop) fixed = pair
      if (stops.includes(stop)) counts.set(pair, (counts.get(pair) ?? 0) + 1)
    }
    return { fixed, stops: [...counts], w, size: stops.length }
  })
  const tables = Array.from({ length: 8 }, () => new Float64Array(width * width))
  tables[0][0] = 1
  function walk(i: number, total: number, lockMask: number) {
    const table = tables[i]
    if (i === wheels.length) {
      // Convert exact counts into probabilities of reaching at least each goal.
      for (let j = table.length - 1; j >= 0; j--) {
        table[j] /= total
        if (j % width < width - 1) table[j] += table[j + 1]
      }
      for (let j = table.length - width - 1; j >= 0; j--) table[j] += table[j + width]
      visit(table, lockMask)
      return
    }
    const { w, fixed, stops } = wheels[i]
    const next = tables[i + 1]
    // Every crossing can supply both targets from the same basket.
    const last = index(3 * i, 3 * i)
    if (planning || !g.locks.includes(i)) {
      next.fill(0)
      for (let j = 0; j <= last; j++) {
        if (!table[j]) continue
        for (const [offset, n] of stops) next[j + offset] += n * table[j]
      }
      walk(i + 1, total * wheels[i].size, lockMask)
    }
    // Holding a wheel with no target fruit can never improve a collection.
    if (planning ? !w.cooldown && fixed > 0 : g.locks.includes(i)) {
      next.fill(0)
      next.set(table.subarray(0, last + 1), fixed)
      walk(i + 1, total, lockMask | (1 << i))
    }
  }
  walk(0, 1, 0)
}

// Reuse the same search that sets the goals. Each candidate is a selection
// the player could check with the odds preview, including basket contents.
export function bestCollectionPlan(g: Game, offer: Offer) {
  const target = index(offer.goal, offer.otherGoal)
  let chance = 0,
    same = 0,
    mask = 0
  let best = g.lines
  for (const lines of combinations) {
    const original = lines.every((l) => g.lines.includes(l))
    probabilities(g, lines, offer.fruit, offer.other, true, (table, locks) => {
      const p = table[target]
      if (original) same = Math.max(same, p)
      if (p > chance && p < 1) {
        chance = p
        mask = locks
        best = lines
      }
    })
  }
  const locks = g.wheels.flatMap((_, i) => (mask & (1 << i) ? [i] : []))
  return { lines: [...best], locks, chance, same }
}

export function collectionChance(g: Game, offer: Offer) {
  if (g.lines.length !== 3) return 0
  let chance = 0
  probabilities(g, g.lines, offer.fruit, offer.other, false, (table) => {
    chance = table[index(offer.goal, offer.otherGoal)]
  })
  return chance
}

type Goal = { other: number; goal: number; otherGoal: number; chance: number; start: number }

export function collectionGoals(g: Game, fruit: number, other: number) {
  const best = new Float64Array(width * width)
  const fresh = new Float64Array(width * width)
  probabilities({ ...g, locks: [] }, g.lines, fruit, other, false, (table) => fresh.set(table))
  for (const lines of combinations) {
    probabilities(g, lines, fruit, other, true, (chances) => {
      for (let j = 0; j < best.length; j++) best[j] = Math.max(best[j], chances[j])
    })
  }
  const choices: Goal[] = []
  let fallback: Goal | undefined
  for (let goal = 2; goal <= MAX_COLLECTION; goal++) {
    for (let otherGoal = 1; otherGoal <= MAX_COLLECTION; otherGoal++) {
      const chance = best[index(goal, otherGoal)]
      const start = fresh[index(goal, otherGoal)]
      if (!start || chance < 0.2 || chance > 0.96) continue
      // Full baskets can make every ordinary goal a sure win with locks.
      // Keep the playable alternative with the best odds before any locks.
      if (goal <= 10 && otherGoal <= 8 && start >= 0.06) {
        choices.push({ other, goal, otherGoal, chance, start })
      } else if (!fallback || start > fallback.start) {
        fallback = { other, goal, otherGoal, chance, start }
      }
    }
  }
  return { choices, fallback }
}

export function makeOffer(
  g: Game,
  hits: Hit[],
  risks: TankRisk[],
  draw: (n: number) => number,
): Offer | undefined {
  const paid = hits.filter((h) => h.paid > 0).sort((a, b) => b.length - a.length || b.fruit - a.fruit)
  const seen = new Set<number>()
  for (const { fruit, length, tier } of paid) {
    if (seen.has(fruit)) continue
    seen.add(fruit)
    if (draw(100) >= triggerRates(fruit, risks).rates[length - 3]) continue
    const offer = challenge(g, fruit, tier, draw)
    if (offer) return offer
  }
}

export function challenge(
  g: Game,
  fruit: number,
  tier: number,
  draw: (n: number) => number,
  overflow = false,
): Offer | undefined {
  // Prefer a standard goal with any partner before using a fallback.
  const first = draw(5)
  let choices: Goal[] = []
  let fallback: Goal | undefined
  for (let i = 0; i < 5 && !choices.length; i++) {
    const other = (fruit + 1 + ((first + i) % 5)) % 6
    const pair = collectionGoals(g, fruit, other)
    choices = pair.choices
    if (pair.fallback && (!fallback || pair.fallback.start > fallback.start)) fallback = pair.fallback
  }
  if (!choices.length && fallback) choices.push(fallback)
  if (!choices.length) return
  // Only an upgraded Blueberry win can offer the harder optional challenge.
  // Overflow always enters with tier zero and keeps normal collection goals.
  if (fruit === 5 && tier > 0) {
    const hardest = choices.reduce((a, b) => (a.chance <= b.chance ? a : b))
    if (hardest.chance < 0.45) {
      return {
        fruit,
        other: hardest.other,
        goal: hardest.goal,
        otherGoal: hardest.otherGoal,
        tier,
        royal: true,
        difficulty: hardest.chance,
        multiplier: challengeReturn(hardest.chance, tier, false, true, modifier(g, 'payout')),
      }
    }
  }
  const target = [0.32, 0.44, 0.53, 0.61, 0.85][draw(5)]
  // Favor reachable starts, so simply keeping the current lines still gives
  // players a chance and useful locks can make a big difference.
  const distance = (c: Goal) => Math.abs(c.chance - target) + Math.max(0, 0.2 - c.start)
  const { other, goal, otherGoal, chance } = choices.sort((a, b) => distance(a) - distance(b))[0]
  return {
    fruit,
    other,
    goal,
    otherGoal,
    tier,
    difficulty: chance,
    multiplier: challengeReturn(chance, tier, overflow, false, modifier(g, 'payout')),
  }
}

// Price the offer once against the best playable setup. Changing lines can't inflate the prize.
export function challengeReturn(
  chance: number,
  tier: number,
  overflow: boolean,
  royal: boolean,
  scale: number,
) {
  const band = [0.75, 0.6, 0.45, 0.35, 0.25, 0].findIndex((x) => chance >= x)
  const base = overflow
    ? [1.2, 1.5, 1.8, 2, 2.5, 3][band]
    : royal
      ? 8 + tier
      : [2, 2.5, 3, 4, 5, 6][band] + tier / 2
  return Math.max(overflow ? 1.2 : royal ? 8 : 2, Math.ceil(base * scale * 10 - 1e-9) / 10)
}

export function bonusAmounts(g: Pick<Game, 'cards'>, o: Offer, stake: number) {
  const [crossings, percent] = o.overflow ? [3, 2] : o.royal ? [20, 50] : [10, 25]
  return rulesFor(g).cost.map((price) => crossings * price + Math.round((stake * percent) / 100))
}
