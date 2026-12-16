import type { Game } from './game'
export const FRUITS = ['Lemon', 'Orange', 'Grape', 'Cherry', 'Kiwi', 'Blueberry']
const strip = [4, 3, 3, 2, 2, 1]
export const RULES = {
  cost: [1, 1, 1, 1, 1, 1],
  start: [45, 43, 38, 40, 33, 28],
  strip,
  base: [12, 21, 36, 50, 70, 100],
  streak: [0, 0, 0, 1, 3, 8, 24, 80],
  extraLine: 0.5,
  fee: 0.25,
  firstTier: 25,
  tierGrowth: 3,
  press: 18,
  pressLives: 3,
  bonusTypes: [1, 1, 1, 2, 2, 3],
  taskBonus: strip.map((copies) => 5 * copies),
  legendaryBonus: 6,
  stakePercent: 80,
  zest: [1, 1.5, 2, 3, 18, 65],
  discount: 15,
  discountLimit: 75,
  flavor: [0, 1, 2, 4, 60, 200],
  royal: [1, 1.25, 1.5, 2, 6, 20],
}
export const levelLength = 20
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
  double: { label: 'All crossings +1', apply: (r) => (r.cost = r.cost.map((x) => x + 1)) },
  triple: { label: 'All crossings +2', apply: (r) => (r.cost = r.cost.map((x) => x + 2)) },
  quad: { label: 'All crossings +3', apply: (r) => (r.cost = r.cost.map((x) => x + 3)) },
  five: { label: 'All crossings +4', apply: (r) => (r.cost = r.cost.map((x) => x + 4)) },
  six: { label: 'All crossings +5', apply: (r) => (r.cost = r.cost.map((x) => x + 5)) },
  tasksDown: { label: 'Task prizes −35%', reward: 0.65 },
  tasksUp: { label: 'Task prizes +35%', reward: 1.35 },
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
  orangeUp: { label: 'Orange discount 25% per tier', apply: (r) => (r.discount = 25) },
  orangeDown: { label: 'Orange discount 5% per tier', apply: (r) => (r.discount = 5) },
  pumpUp: { label: 'Pump prices −20%', apply: (r) => (r.firstTier = 20) },
  pumpDown: { label: 'Pump prices +20%', apply: (r) => (r.firstTier = 30) },
  life: { label: 'One extra Press life', apply: (r) => r.pressLives++ },
  loseLife: { label: 'One fewer Press life', apply: (r) => r.pressLives-- },
  pressUp: { label: 'Press refill +9 juice', apply: (r) => (r.press += 9) },
  pressDown: { label: 'Press refill −9 juice', apply: (r) => (r.press -= 9) },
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
  effects[name] = { label: name + ' crossings +1', apply: (r) => r.cost[f]++ }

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
    label: name + ' base wins +' + Math.ceil(RULES.base[f] / 2) + ' juice',
    apply: (r) => (r.base[f] += Math.ceil(RULES.base[f] / 2)),
  }
}
export const levelOf = (g: Game) => 1 + g.cards.length
export const pending = (g: Game) => g.levelSpins === levelLength && !g.last?.offer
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
  for (const id of g.cards.flat()) effects[id].apply?.(r)
  cache.set(g.cards, r)
  return r
}
export function modifier(g: Game, field: 'reward' | 'time' | 'payout' | 'overflow') {
  for (const pair of g.cards)
    for (const id of pair) {
      const value = effects[id][field]
      if (value !== undefined) return value
    }
  return field === 'time' ? 0 : 1
}
export function chooseCard(g: Game, index: number) {
  if (!Number.isInteger(index)) return false
  const pair = offeredCards(g)[index]
  if (!pair) return false
  for (const id of pair) {
    const { reward, time } = effects[id]
    for (const task of g.tasks) {
      if (reward) task.reward = Math.round(task.reward * reward)
      if (time) task.left = Math.max(1, task.left + time)
    }
  }
  g.cards = [...g.cards, pair]
  g.levelSpins = 0
  return true
}
