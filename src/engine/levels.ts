import { taskSupply } from './collection'
import type { Game, Task } from './game'
export const FRUITS = ['Lemon', 'Orange', 'Grape', 'Cherry', 'Kiwi', 'Blueberry']
const strip = [4, 3, 3, 2, 2, 1]
export const RULES = {
  cost: [1, 1, 1, 1, 1, 1],
  start: [45, 43, 38, 40, 33, 28],
  strip,
  base: [12, 21, 36, 50, 70, 500],
  streak: [0, 0, 0, 1, 3, 8, 24, 80],
  extraLine: 0.5,
  fee: 0.25,
  firstTier: 25,
  tierGrowth: 3,
  press: 18,
  pressLives: 3,
  bonusTypes: [1, 1, 1, 2, 2, 3],
  taskGrowth: 0.125,
  taskPercent: 10,
  matchPercent: 30,
  taskBonus: strip.map((copies) => 5 * copies),
  stakePercent: 80,
  zest: [1, 1.5, 2, 3, 5, 8],
  concentrate: 10,
  flavor: [0, 1, 2, 4, 8, 16],
  royal: [1, 1.25, 1.5, 2, 3, 6],
}
export const levelLength = 20
export const scores = [150, 200, 325, 500, 800, 1250, 1900, 2800, 4200, 6500]
export const levelAllowance = (level: number, hard = false) => (hard ? 260 : 400) + 100 * (level - 1)
// Hard keeps its original curve. Old Normal rolls also use these base scores.
export const previousScores = [300, 619, 1170, 2275, 4225, 7150, 11700, 20800, 36400, 65000]
const hardTasks = [4, 5, 5, 5, 5, 6, 6, 6, 6, 6]
export const lastLevel = scores.length
// Ticket units are half-coins. Keep challenge prices in their original units.
export function ticketUnits(level: number) {
  return Math.round(21 * 1.25 ** (Math.min(level, lastLevel) - 1))
}
export const ticketFor = (level: number) => Math.ceil(ticketUnits(level) / 2)
export const investmentSteps = [500, 1500, 5000, 15000, 30000]
export function levelWallet(level: number, balance: number, hard = false) {
  const allowance = levelAllowance(level, hard)
  const limit = (hard ? 10 : 6) * ticketFor(level)
  const carry = Math.min(limit, Math.ceil(balance / (hard ? 5 : 10)))
  return { allowance, limit, carry, invested: balance - carry, total: allowance + carry }
}
export function investment(g: Game) {
  const wallet = levelWallet(levelOf(g) + 1, g.coins, g.hard)
  const boosts = g.legacyLevel ? 0 : investmentSteps.filter(v => wallet.invested >= v).length
  return { ...wallet, boosts }
}
export const crossingFee = (price: number, level: number) => (price - level) / 2
export function payoutTarget(level: number, hard = false) {
  const i = Math.min(level, lastLevel) - 1
  return hard ? Math.round(previousScores[i] * 1.5) : scores[i]
}
export function tasksFor(level: number, hard = false) {
  return hard ? hardTasks[Math.min(level, lastLevel) - 1] : 3
}
export const levelTarget = (g: Game) => g.legacyLevel ? 0 : payoutTarget(levelOf(g), g.hard)
export function challengeScore(level: number, hard: boolean | undefined, profit: number) {
  return hard ? profit : Math.min(profit, Math.floor(payoutTarget(level) / 4))
}
export const taskTarget = (g: Game) => g.legacyLevel ? 0 : tasksFor(levelOf(g), g.hard)
export const goalsMet = (g: Game) => g.levelScore >= levelTarget(g) && g.levelTasks >= taskTarget(g)
export const targetMissed = (g: Game) => g.levelSpins === levelLength && !goalsMet(g)
const cleared = (g: Game) => g.levelSpins === levelLength && !g.last?.offer && goalsMet(g)
export const wonRun = (g: Game) => levelOf(g) >= lastLevel && cleared(g)
export const milestones = [2, 4, 8, 16]
export const upgradeSteps = (g: Game) => levelTarget(g) ? milestones.filter(n => g.levelScore >= n * levelTarget(g)).length : 0
export const nextMilestone = (g: Game) => levelOf(g) >= lastLevel ? 0 : (milestones[upgradeSteps(g)] ?? 0) * levelTarget(g)
export type Rules = typeof RULES
type Effect = {
  label: string
  apply?: (rules: Rules) => void
  reward?: number
  time?: number
  payout?: number
  overflow?: number
}

export const effects: Record<string, Effect> = {
  standard: { label: 'No modifier' },
  double: { label: 'All crossings +0.5', apply: (r) => (r.cost = r.cost.map((x) => x + 1)) },
  triple: { label: 'All crossings +1', apply: (r) => (r.cost = r.cost.map((x) => x + 2)) },
  quad: { label: 'All crossings +1.5', apply: (r) => (r.cost = r.cost.map((x) => x + 3)) },
  five: { label: 'All crossings +2', apply: (r) => (r.cost = r.cost.map((x) => x + 4)) },
  six: { label: 'All crossings +2.5', apply: (r) => (r.cost = r.cost.map((x) => x + 5)) },
  tasksDown: { label: 'New task prizes −35%', reward: 0.65 },
  tasksUp: { label: 'New task prizes +35%', reward: 1.35 },
  timeDown: { label: 'Tasks −1 spin', time: -1 },
  timeUp: { label: 'Tasks +1 spin', time: 1 },
  dropsDown: { label: 'Task drops −50%', apply: (r) => (r.taskBonus = r.taskBonus.map((n) => Math.round(n * 0.5))) },
  dropsUp: { label: 'Task drops +50%', apply: (r) => (r.taskBonus = r.taskBonus.map((n) => Math.round(n * 1.5))) },
  kiwiUp: { label: 'Kiwi Flavor ×2', apply: (r) => (r.flavor = r.flavor.map((x) => x * 2)) },
  kiwiDown: {
    label: 'Kiwi Flavor ×½, round down',
    apply: (r) => (r.flavor = r.flavor.map((x) => Math.floor(x / 2))),
  },
  zestUp: { label: 'Lemon Zest bonus ×2', apply: (r) => (r.zest = r.zest.map((x) => 1 + 2 * (x - 1))) },
  zestDown: { label: 'Lemon Zest bonus ×½', apply: (r) => (r.zest = r.zest.map((x) => 1 + 0.5 * (x - 1))) },
  royalUp: {
    label: 'Blueberry Royal bonus ×2',
    apply: (r) => (r.royal = r.royal.map((x) => 1 + 2 * (x - 1))),
  },
  royalDown: {
    label: 'Blueberry Royal bonus ×½',
    apply: (r) => (r.royal = r.royal.map((x) => 1 + 0.5 * (x - 1))),
  },
  orangeUp: { label: 'Orange Concentrate +50% strength', apply: (r) => (r.concentrate *= 1.5) },
  orangeDown: { label: 'Orange Concentrate half strength', apply: (r) => (r.concentrate /= 2) },
  pumpUp: { label: 'Pump juice cost −20%', apply: (r) => (r.firstTier = 20) },
  pumpDown: { label: 'Pump prices +20%', apply: (r) => (r.firstTier = 30) },
  life: { label: 'One extra Press life', apply: (r) => r.pressLives++ },
  loseLife: { label: 'One fewer Press life', apply: (r) => r.pressLives-- },
  pressUp: { label: 'Press refill +9 coins', apply: (r) => (r.press += 9) },
  pressDown: { label: 'Press refill −9 coins', apply: (r) => (r.press -= 9) },
  legendaryUp: { label: 'Challenge returns +25%', payout: 1.25 },
  legendaryDown: { label: 'Challenge returns −25%', payout: 0.75 },
  flood: { label: 'Overflow thresholds −40%', overflow: 0.6 },
  calm: { label: 'Overflow thresholds +40%', overflow: 1.4 },
  threeDown: { label: 'Three-fruit wins ×½', apply: (r) => (r.streak[3] = 0.5) },
  threeUp: { label: 'Three-fruit wins ×1.5', apply: (r) => (r.streak[3] = 1.5) },
  fourUp: { label: 'Four-fruit wins ×2', apply: (r) => (r.streak[4] *= 2) },
  fourDown: { label: 'Four-fruit wins ×½', apply: (r) => (r.streak[4] /= 2) },
}
for (const [f, name] of FRUITS.entries())
  effects[name] = { label: name + ' crossings +0.5 coin', apply: (r) => r.cost[f]++ }

// Each entry identifies a family that can't appear with its opposite.
// Draft randomness has its own stream, independent of ordinary spins.
const family = (id: string) => id.replace(/Up$|Down$/, '')
const light = ['orangeUp', 'royalUp', 'zestUp', 'pumpUp']
const medium = ['fourUp', 'legendaryUp', 'pressUp', 'dropsUp']
const strong = ['threeUp', 'kiwiUp', 'tasksUp', 'life']
const penalties = [
  'tasksDown',
  'threeDown',
  'kiwiDown',
  'pressDown',
  'fourDown',
  'legendaryDown',
  'dropsDown',
]
export function draft(seed: number, level: number, active: string[]) {
  let state = (seed * 2654435761 + level * 1597334677) >>> 0
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
  const used = new Set(active.map(family))
  const good =
    level === 2
      ? light
      : level === 3
        ? medium
        : [...medium, ...strong, ...light, ...(level >= 7 ? ['timeUp', 'calm'] : [])]
  const bad = level === 2 ? FRUITS : [...FRUITS, ...penalties]
  const sameFruit: Record<string, string> = {
    kiwiUp: 'Kiwi',
    royalUp: 'Blueberry',
    zestUp: 'Lemon',
    orangeUp: 'Orange',
  }
  const available = good.filter((id) => !used.has(family(id)))
  if (available.length < 3) available.push(...FRUITS.map((f) => 'boost' + f))
  const options = available.flatMap((a) =>
    bad
      .filter(
        (b) =>
          (!used.has(family(b)) || (level >= 7 && FRUITS.includes(b))) &&
          family(a) !== family(b) &&
          sameFruit[a] !== b &&
          a !== 'boost' + b,
      )
      .map((b) => [a, b]),
  )
  const cards: string[][] = []
  while (cards.length < 3 && options.length) {
    const [card] = options.splice(Math.floor(random() * options.length), 1)
    if (!cards.some((c) => c[0] === card[0] || c[1] === card[1])) cards.push(card)
  }
  if (cards.length < 3) throw Error('Not enough cards ' + active.join(','))
  return cards
}

for (const [f, name] of FRUITS.entries()) {
  effects['boost' + name] = {
    label: name + ' base wins +' + Math.ceil(RULES.base[f] / 2) + ' coins',
    apply: (r) => (r.base[f] += Math.ceil(RULES.base[f] / 2)),
  }
}
export const levelOf = (g: Game) => 1 + g.cards.length
export const pending = (g: Game) => levelOf(g) < lastLevel && cleared(g)
export function offeredCards(g: Game) {
  return pending(g) ? draft(g.seed, levelOf(g) + 1, g.cards.flat()) : []
}

// Cache only derived values. Replacing the list on selection also keeps
// previews, earlier snapshots and simultaneous runs independent.
const cache = new WeakMap<string[][], Rules>()
export function rulesFor(g: Pick<Game, 'cards'>): Rules {
  if (!g.cards.length) return RULES
  const cached = cache.get(g.cards)
  if (cached) return cached
  const r = structuredClone(RULES)
  r.cost = r.cost.map((n) => n + g.cards.length)
  const scale = taskScale(g)
  r.taskBonus = r.taskBonus.map((n) => n * scale)
  for (const id of g.cards.flat()) effects[id].apply?.(r)
  r.taskBonus = r.taskBonus.map(Math.round)
  cache.set(g.cards, r)
  return r
}
export function modifier(g: Game, field: 'reward' | 'time' | 'payout' | 'overflow') {
  const scale = field === 'overflow' && !g.hard ? levelOf(g) : 1
  for (const pair of g.cards)
    for (const id of pair) {
      const value = effects[id][field]
      if (value !== undefined) return value * scale
    }
  return field === 'time' ? 0 : scale
}
export const taskScale = (g: Pick<Game, 'cards'>) => 1 + RULES.taskGrowth * g.cards.length

export const taskWindow = 10
export function typicalWin(history: number[]) {
  if (history.length < taskWindow) return 0
  const sorted = [...history].sort((a, b) => a - b)
  const middle = sorted.length / 2
  return (sorted[middle - 1] + sorted[middle]) / 2
}

// Quote the main prize once. A task keeps this amount until completion or expiry.
export function taskReward(t: Pick<Task, 'fruit' | 'kind' | 'goal' | 'objective'>, g?: Game) {
  const rank = t.fruit + 1
  let base = 16 + rank * 3
  if (t.kind === 'include') base = 20 + rank * 4
  if (t.kind === 'match') base = (40 + rank * 10) * (!t.objective && t.goal === 4 ? 1.5 : 1)
  if (!g) return base
  const percent = t.kind === 'match' ? RULES.matchPercent : RULES.taskPercent
  const floor = base * taskScale(g)
  const dynamic = typicalWin(g.taskHistory) * percent / 100
  return Math.min(Number.MAX_SAFE_INTEGER, Math.round(Math.max(floor, Math.min(floor * 1.5, dynamic)) * modifier(g, 'reward')))
}

export function chooseCard(g: Game, index: number) {
  if (g.levelRoll?.installed === undefined || !Number.isInteger(index)) return false
  const pair = offeredCards(g)[index]
  if (!pair) return false
  // A Hard upgrade already rolled under the previous rules keeps its original wallet.
  if (!g.hard || g.levelRoll.coinBoosts !== undefined) g.coins = investment(g).total
  g.cards = [...g.cards, pair]
  for (const task of g.tasks) {
    for (const id of pair) task.left = Math.max(1, task.left + (effects[id].time ?? 0))
  }
  g.supply = taskSupply(g)
  delete g.levelRoll
  g.levelSpins = 0
  g.levelScore = 0
  g.levelTasks = 0
  delete g.legacyLevel
  return true
}
