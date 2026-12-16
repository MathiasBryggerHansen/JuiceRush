import { draft, effects, levelLength } from '../src/engine/levels'
export { draft, effects }
import {
  RULES,
  OVERFLOW,
  spin,
  decline,
  createGame,
  tierCost,
  type Game,
  type Task,
} from '../src/engine/game'
import { prepareTicket } from './player'
import { bestCollectionPlan } from '../src/engine/legendary'

const standard = structuredClone(RULES)
const thresholds = OVERFLOW.map(([threshold]) => threshold)
export function configure(ids: string[]) {
  Object.assign(RULES, structuredClone(standard))
  let reward = 1,
    time = 0,
    payout = 1,
    overflow = 1
  for (const id of ids) {
    const e = effects[id]
    if (!e) throw Error('Unknown effect ' + id)
    e.apply?.(RULES)
    reward *= e.reward ?? 1
    time += e.time ?? 0
    payout *= e.payout ?? 1
    overflow *= e.overflow ?? 1
  }
  OVERFLOW.forEach((row, i) => Object.assign(row, { 0: Math.round(thresholds[i] * overflow) }))
  return { reward, time, payout }
}

function play(g: Game, smart: boolean, ids: string[], limit: number, previous: string[] = []) {
  const old = configure(previous)
  // A later price change must not revalue earlier purchases when drained.
  if (ids.some((id) => id === 'pumpUp' || id === 'pumpDown')) {
    for (const w of g.wheels)
      w.prices = w.tiers.map((tier, i) => (tier ? w.prices?.[i] || tierCost(tier - 1) : 0))
  }

  const { reward, time, payout } = configure(ids)
  const existing = new Set(g.tasks)
  const adjusted = new Set<Task>()
  const start = { ...g.stats }
  let spins = 0,
    drains = 0,
    overflows = 0,
    danger = 0
  function adjustTasks() {
    for (const t of g.tasks)
      if (!adjusted.has(t)) {
        adjusted.add(t)
        t.reward = Math.round((t.reward * reward) / (existing.has(t) ? old.reward : 1))
        t.left = Math.max(1, t.left + time - (existing.has(t) ? old.time : 0))
      }
  }
  adjustTasks()
  for (; spins < limit; spins++) {
    g.levelSpins = 0 // The study supplies its own level boundaries.
    const before = g.stats.presses
    if (!prepareTicket(g, smart)) break
    if (g.withdrawn) drains++
    const { offer } = spin(g)!
    if (g.stats.presses > before || g.last?.withdrawn) danger++
    adjustTasks()
    if (!offer) continue
    offer.multiplier *= payout
    const plan = bestCollectionPlan(g, offer)
    if (offer.overflow) overflows++
    else if (plan.chance < 0.8 || plan.chance * offer.multiplier < 1.1) {
      decline(g)
      continue
    }
    g.lines = plan.lines
    g.locks = plan.locks
    if (!spin(g, offer.overflow ? undefined : RULES.stakePercent)?.gamble) throw Error('Unresolved challenge')
  }
  return {
    spins,
    drains,
    overflows,
    danger,
    presses: g.stats.presses - start.presses,
    tasks: g.stats.completed - start.completed,
  }
}

export function trial(seed: number, smart: boolean, scenarios: string[][], limit: number) {
  configure([])
  const g = createGame(seed)
  if (play(g, smart, [], levelLength).spins < levelLength) throw Error('Lost during opening ' + seed)
  return scenarios.map((ids) => {
    return { seed, smart, id: ids.join('+'), ...play(structuredClone(g), smart, ids, limit) }
  })
}

// Rounded pilot survival differences guide choices only. The actual engine
// decides outcomes. No simulation uses the score to award or remove juice.
const weight: Record<string, number> = {
  life: 10,
  kiwiUp: 14,
  tasksUp: 12,
  threeUp: 9,
  pressUp: 5,
  dropsUp: 15,
  legendaryUp: 0,
  fourUp: 1,
  Lemon: -15,
  Orange: -14,
  Grape: -9,
  Cherry: -9,
  Kiwi: -13,
  Blueberry: -4,

  tasksDown: -20,
  threeDown: -18,
  kiwiDown: -13,
  pressDown: -10,
  fourDown: -11,
  legendaryDown: -5,
  dropsDown: -20,
}
export const exampleCards = [
  ['kiwiUp', 'threeDown'],
  ['life', 'Lemon'],
  ['tasksUp', 'Orange'],
  ['dropsUp', 'kiwiDown'],
  ['threeUp', 'tasksDown'],
  ['pressUp', 'Grape'],
  ['royalUp', 'Kiwi'],
  ['fourUp', 'Cherry'],
  ['kiwiUp', 'Blueberry'],
  ['zestUp', 'dropsDown'],
]
export const schedules: Record<string, number[]> = {
  cards: [],
  early: [2, 2, 4, 5, 6, 7, 8],

  delayed: [3, 4, 5, 6, 7, 8],
  steady: [2, 3, 4, 5, 6, 7, 8],
}
export function ladder(seed: number, smart: boolean, pace: string, ranked: boolean, levels: number) {
  configure([])
  const g = createGame(seed)
  let ids: string[] = []
  const rows = []
  for (let level = 1; level <= levels; level++) {
    const previous = ids
    let choice: string[] = []
    if (level > 1) {
      const cards = draft(seed, level, ids)
      const score = (c: string[]) => c.reduce((n, id) => n + (weight[id] ?? 0), 0)
      choice = ranked ? cards.reduce((a, b) => (score(a) >= score(b) ? a : b)) : cards[0]
      const increases = schedules[pace].filter((n) => n === level).map(() => 'double')
      ids = [...ids, ...increases, ...choice]
    }
    const result = play(g, smart, ids, levelLength, previous)
    rows.push({ seed, smart, id: pace + (ranked ? '-ranked' : '-random'), level, choice, ...result })
    if (result.spins < levelLength) break
  }
  return rows
}
