import {
  bets,
  drawModules,
  fruitTier,
  levelFruit,
  saleRates,
  startingCoins,
  stakePrice,
  stakesFor,
  stopsFor,
  syncOrchard,
  thresholdsFor,
  type LevelRoll,
  type Module,
} from './modules'
import { newTask, taskEnabled } from './tasks'
import { advanceBoosts, boost, specialTask } from './effects'
import { FRUITS, RULES, levelLength, modifier, pending, rulesFor, taskReward, taskWindow } from './levels'
export { FRUITS, RULES } from './levels'
import { bonusAmounts, challenge, makeOffer, collectionChance, type Offer, type Gamble } from './legendary'
import { LINES, combinations } from './lines'
import { collectionFruits, taskSupply } from './collection'
export { LINES, NAMES, combinations } from './lines'

export const UPGRADES = [
  'Zest Rush',
  'Orange Concentrate',
  'Fruit Basket',
  'Wild Cherry',
  'Kiwi Flavor',
  'Royal Fortune',
]
export const WILD_ORDER = [0, 1, 2, 4, 5]
export const MAX_TIER = 5
export interface Wheel {
  module?: Module
  focus?: number
  original?: number[]
  aura?: number[]
  retained?: number[]
  sold?: boolean[]
  strip: number[]
  stop: number
  // Tiers follow physical strip positions, including hidden fruit.
  tiers: number[]
  // A fresh, unupgraded copy still pays. Only withdrawn copies are dry.
  dry?: boolean[]
  // Only discounted purchases need a receipt for a later drain.
  prices?: number[]
  cooldown: boolean
}
export interface Task {
  special?: true
  line?: number
  objective?: 'cherries' | 'blueberries'
  kind: 'collect' | 'include' | 'match'
  fruit: number
  goal: number
  progress: number
  left: number
  reward: number
}
export interface Hit {
  line: number
  fruit: number
  start: number
  length: number
  tier: number
  held: boolean
  blocked: boolean
  gross: number
  echo: number
  fee: number
  paid: number
  bonus: number[]
  rescue?: { fruit: number; amount: number }
  wilds?: number[]
  royal?: number
  zest?: number
  tierBonus?: number
  multiplier?: number
}
export interface Result {
  coinCost?: number
  coinWin?: number
  echoCoins?: number
  collected?: number[]
  free?: true
  boosts?: number[]
  // The previous spin's receipt stays in the units used when it was played.
  legacyJuice?: true
  hits: Hit[]
  landed?: { fruit: number; tier: number; wild?: number }[][]
  combo: number
  cost: number[]
  flavor?: number[]
  absorbed: number[]
  withdrawn?: number[]
  refill?: number[]
  rewards: number[]
  completed: (Task & { bonus?: number[] })[]
  expired: Task[]
  total: number
  offer?: Offer
  gamble?: Gamble
}
export interface Game {
  coins: number
  bet: number
  levelRoll?: LevelRoll
  credit?: number
  echoCoins?: number
  freeSpins?: number
  boosts?: number[]
  boostTurns?: number[]
  supply?: ReturnType<typeof taskSupply>
  version: 4
  levelSpins: number
  cards: string[][]
  seed: number
  rng: number
  wheels: Wheel[]
  locks: number[]
  pours: Transfer[]
  withdrawn?: number[]
  wager?: { percent: number; bank: number }
  juice: number[]
  lines: number[]
  tasks: Task[]
  taskHistory: number[]
  stats: { spins: number; earned: number; best: number; presses: number; completed: number }
  last: Result | null
  recent: Hit[]
  sound: boolean
}
export const empty = () => FRUITS.map(() => 0)
export const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0)
const cap = (amount: number) => Math.min(Number.MAX_SAFE_INTEGER, Math.round(amount))

// Mulberry32. Game randomness is separate from all rendering and audio.
function draw(g: Game, n: number) {
  let t = (g.rng = (g.rng + 0x6d2b79f5) >>> 0)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n)
}

function openingTask(kind: Task['kind'], fruit: number, goal: number, left: number): Task {
  return { kind, fruit, goal, progress: 0, left, reward: taskReward({ kind, fruit, goal }) }
}

export function createGame(seed: number): Game {
  const g: Game = {
    version: 4,
    coins: startingCoins,
    bet: 1,
    levelSpins: 0,
    cards: [],
    seed: seed >>> 0,
    rng: seed >>> 0,
    wheels: [],
    locks: [],
    pours: [],
    juice: [...RULES.start],
    lines: [0, 1, 2],
    tasks: [openingTask('collect', 3, 10, 4), openingTask('include', 0, 6, 5), openingTask('match', 2, 3, 10)],
    taskHistory: [],
    stats: { spins: 0, earned: 0, best: 0, presses: 0, completed: 0 },
    last: null,
    recent: [],
    sound: true,
  }
  // Familiar opening layout, with an independent shuffled strip behind each window.
  for (const front of [
    [3, 1, 4],
    [0, 5, 2],
    [2, 4, 3],
    [1, 3, 0],
    [4, 0, 5],
    [5, 2, 1],
    [3, 1, 0],
  ]) {
    const rest = RULES.strip.flatMap((count, f) => Array<number>(count - Number(front.includes(f))).fill(f))
    for (let i = rest.length - 1; i > 0; i--) {
      const j = draw(g, i + 1)
      ;[rest[i], rest[j]] = [rest[j], rest[i]]
    }
    const strip = front.concat(rest)
    g.wheels.push({
      strip,
      stop: 0,
      tiers: strip.map(() => 0),
      cooldown: false,
    })
  }
  g.supply = taskSupply(g)
  return g
}

// Keep the regular board constructor available for balance studies and fixtures.
export function createRun(seed: number) {
  const g = createGame(seed)
  g.freeSpins = 3
  g.tasks[0].special = true
  g.tasks[0].goal = 13
  g.tasks[0].line = (seed >>> 0) % LINES.length
  return g
}

export function slot(w: Wheel, row: number) {
  return (((w.stop + row) % w.strip.length) + w.strip.length) % w.strip.length
}
export const symbol = (w: Wheel, row: number) => w.strip[slot(w, row)]
export const activeSymbol = (w: Wheel, row: number) => (w.dry?.[slot(w, row)] ? -1 : symbol(w, row))
export const tierAt = (w: Wheel, row: number) => w.tiers[slot(w, row)]
export const tierCost = (tier: number, r = RULES) =>
  Math.min(Number.MAX_SAFE_INTEGER, r.firstTier * r.tierGrowth ** tier)

export function counts(g: Game, lines = g.lines) {
  const out = empty()
  for (const l of lines)
    g.wheels.forEach((w, i) => {
      const f = activeSymbol(w, LINES[l][i])
      if (f >= 0) out[f]++
    })
  return out
}
// Each selected crossing supplies one ball per fruit, including basket contents.
export function collectionSources(g: Game) {
  const out = FRUITS.map(() => [] as { wheel: number; row: number }[])
  for (const l of g.lines)
    g.wheels.forEach((w, i) => {
      const row = LINES[l][i]
      for (const f of collectionFruits(activeSymbol(w, row), fruitTier(w, slot(w, row))))
        out[f].push({ wheel: i, row })
    })
  return out
}
export function collectionCounts(g: Game) {
  return collectionSources(g).map((cells) => cells.length)
}
// Only the physical fruit has intrinsic value. Basket extras still count once.
export function collectCredit(g: Game, sources: Cell[], fruit: number) {
  return sum(sources.map(({ wheel, row }) => {
    const w = g.wheels[wheel]
    const value = activeSymbol(w, row) === fruit ? 1 + tierAt(w, row) : 1
    return value * (w.module === 'harvest' ? 2 : 1)
  }))
}

// Per-fruit crossing values for historic balance comparisons and challenge bonuses.
// The coin ticket itself is quoted by coinCost.
export function cost(g: Game, lines = g.lines) {
  return counts(g, lines).map((count, f) => (g.freeSpins ? 0 : count * rulesFor(g).cost[f]))
}
export function baseTicket(g: Game) {
  return 21 + g.cards.length * 6
}
// Fixed base, plus the per-fruit surcharges on active level cards.
export function coinCost(g: Game, lines = g.lines, bet = g.bet) {
  if (g.freeSpins) return 0
  const r = rulesFor(g)
  let price = baseTicket(g)
  g.wheels.forEach((w, i) => {
    if (w.module === 'ride') price -= Math.ceil(baseTicket(g) / 7)
    else
      for (const l of lines) {
        const f = activeSymbol(w, LINES[l][i])
        if (f >= 0) price += r.cost[f] - g.cards.length - 1
      }
  })
  return price * bet
}
// One-spin goals count each crossing, baskets included. Only juice and
// cumulative goals get the additional credit from boosts and reel modules.
export function regularTicket(g: Game) {
  const sources = collectionSources(g)
  const out = sources.map((cells, f) => collectCredit(g, cells, f))
  for (const [i, w] of g.wheels.entries()) {
    if (w.module === 'fountain')
      w.strip.forEach((f, k) => {
        if (!w.dry?.[k]) out[f]++
      })
    if (w.module === 'fusion')
      for (const l of g.lines) {
        if (activeSymbol(w, LINES[l][i]) >= 0) out.forEach((_, f) => out[f]++)
      }
  }
  if (boost(g, 2)) out.forEach((value, f) => out[f] = cap(value * 3))
  return { sources, collected: out }
}
export function regularCollection(g: Game) {
  return regularTicket(g).collected
}
export function affordable(g: Game, lines = g.lines) {
  return lines.length === 3 && coinCost(g, lines) <= g.coins
}
export const stranded = (g: Game) => !combinations.some((lines) => coinCost(g, lines, 1) <= g.coins)
export const livesLeft = (g: Game) => Math.max(0, rulesFor(g).pressLives - g.stats.presses)

export function gameOver(g: Game) {
  return !livesLeft(g) && !g.last?.offer && g.levelSpins !== levelLength && stranded(g) && !recovery(g)
}

// Prefer a direct sale to spending juice when both can save the run.
export function recovery(g: Game) {
  if (g.withdrawn || pending(g) || g.last?.offer?.overflow) return
  // A last Pump followed by a sale can still fund a ticket.
  function canSell(board: Game, i: number) {
    const { wheel, coins } = withdrawPreview(board, i)
    const wheels = [...board.wheels]
    wheels[i] = wheel
    return !stranded({ ...board, wheels, coins })
  }
  for (const i of g.wheels.keys()) if (canSell(g, i)) return { i, mode: 'withdraw' as const }
  for (const i of g.wheels.keys()) {
    const plan = lockPreview(g, i)
    if (!plan.transfers.length) continue
    const wheels = [...g.wheels]
    wheels[i] = plan.wheel
    if (canSell({ ...g, wheels }, i)) return { i, mode: 'invest' as const }
  }
}
export const pressValue = (g: Game) => 3 * baseTicket(g) + rulesFor(g).press
export function press(g: Game) {
  if (g.levelSpins === levelLength || !livesLeft(g) || g.last?.offer?.overflow || !stranded(g)) return false
  decline(g)
  g.coins = cap(g.coins + pressValue(g))
  g.bet = 1
  g.stats.presses++
  return true
}
export function setBet(g: Game, bet: number) {
  if (!bets.includes(bet) || g.freeSpins || g.last?.offer || pending(g)) return false
  g.bet = bet
  return true
}
export function toggleLine(g: Game, l: number) {
  if (!LINES[l]) return false
  if (g.lines.includes(l)) g.lines.splice(g.lines.indexOf(l), 1)
  else {
    if (g.lines.length === 3) g.lines.shift()
    g.lines.push(l)
  }
  return true
}
export function cooling(g: Game, i: number) {
  return g.wheels[i].cooldown && !(boost(g, 4) && !g.last?.offer && g.levelSpins < levelLength)
}
export function hold(g: Game, index: number) {
  const w = g.wheels[index]
  if (!Number.isInteger(index) || !w || cooling(g, index)) return false
  const at = g.locks.indexOf(index)
  if (at < 0) g.locks.push(index)
  else g.locks.splice(at, 1)
  return true
}

export interface Transfer {
  discount?: number
  wheel: number
  row: number
  fruit: number
  amount: number
  gained: number
  saved: number
}

export type JuiceMode = 'invest' | 'withdraw' | null
const visibleRows = [0, 1, 2]
// Spin settles and clears both receipts. Only successful actions consume a use.
export const canPreviewJuice = (g: Game) => !pending(g) && !g.last?.offer?.overflow && !g.pours.length
export const canWithdraw = (g: Game) =>
  !pending(g) &&
  !g.last?.offer?.overflow &&
  !g.withdrawn &&
  g.wheels.some((w) => visibleRows.some((row) => activeSymbol(w, row) >= 0))

export function concentratePercent(tier: number, r = RULES) {
  return Math.min(tier, MAX_TIER) * r.concentrate
}

export function upgradeCost(tier: number, discount: number, r = RULES) {
  const cost = tierCost(tier, r)
  return cost === Number.MAX_SAFE_INTEGER ? cost : Math.round((cost * (100 - discount)) / 100)
}

export function withdrawalValue(fruit: number, tier: number, price?: number, r = RULES) {
  if (!tier) return r.cost[fruit]
  return Math.floor(((price || tierCost(tier - 1)) * (40 + 4 * fruit)) / 100)
}

function copyWheel(w: Wheel): Wheel {
  const wheel = { ...w, tiers: [...w.tiers] }
  if (w.retained) wheel.retained = [...w.retained]
  if (w.sold) wheel.sold = [...w.sold]
  if (w.dry) wheel.dry = [...w.dry]
  if (w.prices) wheel.prices = [...w.prices]
  return wheel
}

export function saleValue(w: Wheel, k: number, r = RULES) {
  const f = w.strip[k],
    tier = w.tiers[k]
  if (w.dry?.[k] || (w.module === 'immortality' && (!tier || w.sold?.[k]))) return 0
  const price = w.sold?.[k] || !tier ? 0 : w.prices?.[k] || tierCost(tier - 1)
  const value = !tier ? 1 : w.module === 'juicer' ? price : price ? withdrawalValue(f, tier, price, r) : 0
  return Math.max(1, Math.round(value * saleRates[f] * (w.module === 'press' ? 3 : 1)))
}
export function withdrawPreview(g: Game, index: number) {
  const wheel = copyWheel(g.wheels[index])
  const juice = [...g.juice]
  let coins = g.coins
  const transfers: Transfer[] = []
  if (canWithdraw(g)) {
    for (const row of visibleRows) {
      const k = slot(wheel, row)
      const amount = Math.min(saleValue(wheel, k, rulesFor(g)), Number.MAX_SAFE_INTEGER - coins)
      if (!amount) continue
      const fruit = wheel.strip[k],
        tier = wheel.tiers[k]
      coins += amount
      if (wheel.prices) wheel.prices[k] = 0
      if (wheel.module === 'immortality') {
        wheel.sold ??= wheel.strip.map(() => false)
        wheel.sold[k] = true
      } else {
        if (wheel.module === 'preserve') {
          wheel.retained ??= wheel.strip.map(() => 0)
          wheel.retained[k] = tier
        }
        wheel.dry ??= wheel.strip.map(() => false)
        wheel.tiers[k] = 0
        wheel.dry[k] = true
      }
      transfers.push({ wheel: index, row, fruit, amount, gained: -tier, saved: 0 })
    }
  }
  return { wheel, juice, coins, transfers, ready: !!transfers.length }
}

export function withdrawWheel(g: Game, index: number, percent = 0): Transfer[] {
  if (!Number.isInteger(index) || !g.wheels[index]) return []
  if (percent && !stakeSize(g, percent)) return []
  const { wheel, coins, transfers } = withdrawPreview(g, index)
  if (!transfers.length) return []
  const offer = g.last?.offer
  if (offer && percent && !g.wager) g.wager = { percent, bank: g.juice[offer.fruit] }
  g.withdrawn = empty()
  for (const t of transfers) g.withdrawn[t.fruit] = cap(g.withdrawn[t.fruit] + t.amount)
  g.coins = coins
  g.wheels[index] = wheel
  syncOrchard(g)
  return transfers
}

// Each wheel is an alternative calculated against the same unspent balances.
export function lockPreview(g: Game, index: number, percent = 0) {
  const w = g.wheels[index]
  const wheel = copyWheel(w)
  const juice = [...g.juice]
  const transfers: Transfer[] = []
  const ticket = spinTicket(g, percent)
  const shortfalls = [0, 0, 0]
  const r = rulesFor(g)
  const discount = !g.last?.offer && boost(g, 1) ? 50 : 0
  // Only an accepted juice stake reduces the budget for Pump.
  const ready = canPreviewJuice(g) && (!percent || !!stakeSize(g, percent))
  if (ready) {
    const seen = new Set<number>()
    // Restore the top dry copy first, even if a live duplicate is above it.
    const dry = (row: number) => !!w.dry?.[slot(w, row)]
    for (const row of [...visibleRows].sort((a, b) => Number(dry(b)) - Number(dry(a)))) {
      const k = slot(w, row),
        fruit = w.strip[k]
      // Maxed copies pass priority to the next copy of this fruit.
      if (w.tiers[k] >= MAX_TIER || seen.has(fruit)) continue
      seen.add(fruit)
      const budget = juice[fruit] - ticket[fruit]
      let amount = 0,
        saved = 0
      while (
        !(wheel.retained?.[k] && amount) &&
        wheel.tiers[k] < MAX_TIER &&
        upgradeCost(wheel.tiers[k], discount, r) <= budget
      ) {
        saved = cap(saved + tierCost(wheel.tiers[k], r))
        amount = upgradeCost(wheel.tiers[k], discount, r)
        wheel.tiers[k]++
      }
      if (!amount) {
        shortfalls[row] = upgradeCost(w.tiers[k], discount, r) - budget
        continue
      }
      if (wheel.dry) wheel.dry[k] = false
      saved -= amount
      const customPrice = discount > 0 || r.firstTier !== RULES.firstTier
      if (customPrice) wheel.prices ??= wheel.strip.map(() => 0)
      if (wheel.prices) wheel.prices[k] = customPrice ? amount : 0
      if (wheel.sold) wheel.sold[k] = false
      if (wheel.retained?.[k]) {
        if (wheel.retained[k] > wheel.tiers[k]) {
          wheel.tiers[k] = wheel.retained[k]
          wheel.prices ??= wheel.strip.map(() => 0)
          wheel.prices[k] = amount
        }
        wheel.retained[k] = 0
      }
      if (wheel.module === 'wholesale')
        wheel.strip.forEach((f, j) => {
          if (f === fruit && !wheel.dry?.[j] && wheel.tiers[j] < wheel.tiers[k])
            grow(wheel, j, wheel.tiers[k])
        })
      juice[fruit] -= amount
      transfers.push({
        wheel: index,
        row,
        fruit,
        amount,
        gained: wheel.tiers[k] - w.tiers[k],
        saved,
        ...(discount ? { discount } : {}),
      })
    }
  }
  return { wheel, juice, transfers, ticket, ready, shortfalls, discount }
}

export function juiceWheel(g: Game, index: number, percent = 0): Transfer[] {
  if (!Number.isInteger(index) || !g.wheels[index]) return []
  const { wheel, juice, transfers } = lockPreview(g, index, percent)
  if (!transfers.length) return []
  const offer = g.last?.offer
  if (offer && percent) {
    // Juice added by Drain after accepting stays outside the quoted stake.
    g.wager ??= { percent, bank: g.juice[offer.fruit] }
  } else if (offer && !stakeAmount(juice[offer.fruit])) decline(g)
  g.juice = juice
  g.wheels[index] = wheel
  if (wheel.module === 'symbiosis')
    for (const t of transfers) {
      growOne(
        g,
        g.wheels.filter((v) => v !== wheel),
        t.fruit,
      )
    }
  syncOrchard(g)
  g.pours = transfers
  return transfers
}

// Free growth changes the power, never the paid basis for Drain.
function grow(w: Wheel, k: number, tier = w.tiers[k] + 1) {
  if (w.tiers[k] >= MAX_TIER) return
  if (w.tiers[k]) {
    w.prices ??= w.strip.map(() => 0)
    w.prices[k] ||= tierCost(w.tiers[k] - 1)
  } else {
    w.sold ??= w.strip.map(() => false)
    w.sold[k] = true
  }
  w.tiers[k] = tier
}
function growOne(g: Game, wheels: Wheel[], fruit?: number) {
  const candidates = wheels.flatMap((w) =>
    w.strip.flatMap((f, k) =>
      !w.dry?.[k] && w.tiers[k] < 5 && (fruit === undefined || fruit === f) ? [{ w, k }] : [],
    ),
  )
  if (candidates.length) {
    const { w, k } = candidates[draw(g, candidates.length)]
    grow(w, k)
  }
}

export function powerAt(power: 'zest' | 'royal' | 'flavor', tier: number, r = RULES) {
  return r[power][Math.min(MAX_TIER, tier)]
}

export type Cell = { wheel: number; row: number }
export function neighbors(g: Game, wheel: number, row: number) {
  const cells: (Cell & { fruit: number })[] = []
  for (let i = Math.max(0, wheel - 1); i <= Math.min(g.wheels.length - 1, wheel + 1); i++) {
    for (const r of visibleRows) {
      if (i === wheel && r === row) continue
      if (
        Math.abs(r - row) > 1 &&
        !(i !== wheel && g.wheels[wheel].module === 'roots' && activeSymbol(g.wheels[wheel], row) === 4) &&
        !(g.wheels[i].module === 'court' && activeSymbol(g.wheels[i], r) === 5)
      )
        continue
      const fruit = activeSymbol(g.wheels[i], r)
      if (fruit >= 0) cells.push({ wheel: i, row: r, fruit })
    }
  }
  return cells
}

// Each power checks the Orange's reach, independent of Royal Court and Root Network.
export function concentrate(g: Game, wheel: number, row: number) {
  const source = g.wheels[wheel]
  const target = activeSymbol(source, row)
  if (target !== 0 && target !== 4 && target !== 5) return
  const tier = fruitTier(source, slot(source, row))
  if (!tier || (target === 4 && !powerAt('flavor', tier, rulesFor(g)))) return
  let best: (Cell & { percent: number }) | undefined
  for (let i = Math.max(0, wheel - 1); i <= Math.min(g.wheels.length - 1, wheel + 1); i++) {
    const w = g.wheels[i]
    for (const r of visibleRows) {
      if (Math.abs(row - r) > 1 && w.module !== 'citrus') continue
      if (activeSymbol(w, r) !== 1) continue
      const percent = concentratePercent(fruitTier(w, slot(w, r)), rulesFor(g))
      if (percent > (best?.percent ?? 0)) best = { wheel: i, row: r, percent }
    }
  }
  return best
}

export function effectivePower(g: Game, wheel: number, row: number, power: 'zest' | 'royal' | 'flavor') {
  const w = g.wheels[wheel]
  const base = power === 'flavor' ? 0 : 1
  const bonus = powerAt(power, fruitTier(w, slot(w, row)), rulesFor(g)) - base
  if (!bonus) return base
  const percent = concentrate(g, wheel, row)?.percent ?? 0
  return base + (bonus * (w.module === 'boost' ? 2 : 1) * (100 + percent)) / 100
}

// Read the previous window. Previewing a lock never credits a tank.
export function kiwiFlavor(g: Game, locks = g.locks) {
  const income = empty()
  const sources = locks.flatMap((wheel) =>
    visibleRows.flatMap((row) => {
      const w = g.wheels[wheel]
      if (activeSymbol(w, row) !== 4) return []
      const amount = effectivePower(g, wheel, row, 'flavor')
      if (!amount) return []
      // Round the Kiwi total once. Spread whole units across neighbors in board order.
      const cells = neighbors(g, wheel, row).map((cell, i) => {
        const gain = Math.round((i + 1) * amount) - Math.round(i * amount)
        income[cell.fruit] += gain
        return { ...cell, gain }
      })
      return cells.length ? [{ wheel, row, cells, amount, fromKiwi: true }] : []
    }),
  )
  // A Kiwi wheel pays each live position once, independently of paylines.
  for (const wheel of locks) {
    const w = g.wheels[wheel]
    const amount = w.module === 'kiwi' ? 4 : 0
    if (!amount) continue
    const cells = visibleRows
      .map((row) => ({ wheel, row, fruit: activeSymbol(w, row) }))
      .filter((c) => c.fruit >= 0)
      .map((cell) => ({ ...cell, gain: amount }))
    for (const cell of cells) income[cell.fruit] += amount
    if (cells.length) sources.push({ wheel, row: 1, amount, cells, fromKiwi: false })
  }
  return { sources, income }
}

export function spinBalances(g: Game) {
  const { income } = kiwiFlavor(g)
  return g.juice.map((n, f) => cap(n + income[f]))
}

// Use the same physical sources for wild selection, payout and animation.
export function matchPowers(g: Game, h: Hit) {
  let lemon: Cell | undefined
  let berry: Cell | undefined
  let zest = 1,
    royal = 1
  for (let wheel = h.start; wheel < h.start + h.length; wheel++) {
    const row = LINES[h.line][wheel]
    const w = g.wheels[wheel]
    if (h.fruit === 0 && (h.line >= 3 || w.module === 'lemonade') && activeSymbol(w, row) === 0) {
      const rate = effectivePower(g, wheel, row, 'zest')
      if (rate > zest) {
        zest = rate
        lemon = { wheel, row }
      }
    }
    if (h.fruit === 5) continue
    for (const cell of neighbors(g, wheel, row)) {
      if (cell.fruit !== 5) continue
      const rate = effectivePower(g, cell.wheel, cell.row, 'royal')
      if (rate > royal) {
        royal = rate
        berry = cell
      }
    }
  }
  return { lemon, zest, berry, royal }
}

function winValue(h: Hit, r: typeof RULES) {
  return (1 + (h.tierBonus ?? 0) / 100) * r.base[h.fruit] * r.streak[h.length] * (h.zest ?? 1) * (h.royal ?? 1) * (h.multiplier ?? 1)
}

export function canMimic(tier: number, fruit: number) {
  const rank = WILD_ORDER.indexOf(fruit)
  return rank >= 0 && rank < tier
}

// A line can be selected after the reels stop. Remember every visible cell,
// including its tier before any upgrades for the next spin.
export function landedBoard(wheels: Wheel[], allWild = false) {
  return wheels.map((w) =>
    visibleRows.map((row) => {
      const fruit = w.module === 'wild' && activeSymbol(w, row) < 0 ? 3 : activeSymbol(w, row)
      const tier = tierAt(w, row)
      const wild =
        allWild || (w.module === 'wild' && activeSymbol(w, row) < 0) ? MAX_TIER : fruitTier(w, slot(w, row))
      return fruit === 3 && wild > tier ? { fruit, tier, wild } : { fruit, tier }
    }),
  )
}

// Pick the highest-paying non-overlapping set on each line. Only the ends
// adjoining a wild can be shortened, so a held run can't be split for a replay.
export function lineHits(g: Game, line: number) {
  const rows = LINES[line]
  const path = g.wheels.map((w, i) =>
    w.module === 'wild' && activeSymbol(w, rows[i]) < 0 ? 3 : activeSymbol(w, rows[i]),
  )
  const tiers = g.wheels.map((w, i) => tierAt(w, rows[i]))
  const wild = g.wheels.map((w, i) =>
    boost(g, 3) || (w.module === 'wild' && activeSymbol(w, rows[i]) < 0)
      ? MAX_TIER
      : fruitTier(w, slot(w, rows[i])),
  )
  const factor = (boost(g, 5) ? 3 : 1) * (line >= 3 && boost(g, 0) ? 3 : 1)
  const best = Array.from({ length: path.length + 1 }, () => ({ value: 0, hits: [] as Hit[] }))
  for (let start = path.length - 3; start >= 0; start--) {
    best[start] = best[start + 1]
    const first = path[start]
    if (first < 0) continue
    const choices = first === 3 ? [3, ...WILD_ORDER.slice(0, wild[start])] : [first]
    for (const fruit of choices) {
      if (fruit !== 3 && path[start - 1] === fruit && first === fruit) continue
      const wilds: number[] = []
      let bonus = 1,
        amplified = false
      let tier = 0,
        held = true,
        previousTier = 0,
        existed = true
      for (let i = start; i < path.length; i++) {
        if (path[i] === fruit) tier = cap(tier + tiers[i])
        else if (path[i] === 3 && canMimic(wild[i], fruit)) wilds.push(i)
        else break
        const m = g.wheels[i].module
        if (m === 'golden') bonus *= 2
        if (m === 'jackpot') bonus *= 5
        if (m === 'amplify') amplified = true
        held &&= g.locks.includes(i)
        const previous = g.last?.landed?.[i][rows[i]]
        if (previous?.fruit !== path[i]) existed = false
        else if (previous.fruit === fruit) previousTier += previous.tier
        const length = i - start + 1
        if (
          length < 3 ||
          wilds.length === length ||
          (fruit !== 3 && path[i] === fruit && path[i + 1] === fruit)
        )
          continue
        // A Cherry gaining tiers or a new Wild role isn't a new symbol.
        const blocked = held && existed && (fruit === 3 || wilds.length > 0 || previousTier >= tier)
        const h: Hit = {
          line,
          fruit,
          start,
          length,
          tier,
          held,
          blocked,
          gross: 0,
          echo: 0,
          fee: 0,
          paid: 0,
          bonus: empty(),
        }
        if (tier) h.tierBonus = tier * 5
        if (wilds.length) h.wilds = [...wilds]
        if (amplified || bonus !== 1 || factor !== 1) {
          const streak = rulesFor(g).streak
          h.multiplier = bonus * factor * (amplified ? streak[Math.min(7, length + 1)] / streak[length] : 1)
        }
        const { zest, royal } = matchPowers(g, h)
        if (zest > 1) h.zest = zest
        if (royal > 1) h.royal = royal
        const tail = best[i + 1]
        const value = tail.value + (blocked ? 0 : winValue(h, rulesFor(g)) * (held ? 1 - RULES.fee : 1))
        if (value > best[start].value || (value === best[start].value && (!value || !wilds.length))) {
          best[start] = { value, hits: [h, ...tail.hits] }
        }
      }
    }
  }
  return best[0].hits
}

export function isBigWin(result: Result) {
  return result.combo > 1 || result.hits.some((hit) => !hit.blocked && hit.length >= 4)
}

// Evaluate the visible board without advancing the run or consuming randomness.
export function scoreBoard(g: Game, _ticket?: number[]) {
  const hits = g.lines.flatMap((line) => lineHits(g, line))
  const rewards = empty()
  const live = hits.filter((h) => !h.blocked)
  const extra = Math.max(0, new Set(live.map((h) => h.line)).size - 1)
  const r = rulesFor(g)
  const combo = 1 + extra * r.extraLine
  for (const hit of live) {
    const f = hit.fruit
    hit.gross = cap(winValue(hit, r) * combo)
    hit.fee = hit.held ? Math.ceil(hit.gross * r.fee) : 0
    hit.paid = hit.gross - hit.fee
    rewards[f] = cap(rewards[f] + hit.paid)
  }
  return { hits, rewards, combo }
}

// Rank the other tanks after payment, before any winnings. All tasks on
// the same ticket use the same snapshot, so their previews can stack.
export function completionBonus(juice: number[], fruit: number, amounts = RULES.taskBonus) {
  const bonus = empty()
  const lowest = juice
    .map((_, f) => f)
    .filter((f) => f !== fruit)
    .sort((a, b) => juice[a] - juice[b] || a - b)
    .slice(0, RULES.bonusTypes[fruit])
  for (const f of lowest) bonus[f] = amounts[f]
  return bonus
}

function payCompletion(res: Result, fruit: number, payout: number, bonus: number[]) {
  bonus.forEach((amount, f) => {
    res.rewards[f] = cap(res.rewards[f] + (f === fruit ? payout : amount))
  })
}

// A 21-bit mask counts a physical Cherry once even on crossing paylines.
export function taskCells(g: Game, h: Hit, objective: Task['objective']) {
  if (!objective || h.blocked) return 0
  let cells = 0
  for (let i = h.start; i < h.start + h.length; i++) {
    const row = LINES[h.line][i]
    if (objective === 'blueberries') {
      if (h.fruit === 5 || neighbors(g, i, row).some(c => c.fruit === 5)) return 1
    } else if (activeSymbol(g.wheels[i], row) === 3) cells |= 1 << (i * 3 + row)
  }
  return cells
}

export function cellCount(bits: number) {
  let n = 0
  for (; bits; bits &= bits - 1) n++
  return n
}

function advance(g: Game, res: Result, ticket: ReturnType<typeof regularTicket>, special: number[]) {
  g.tasks.forEach((t, index) => {
    const f = t.fruit
    if (!taskEnabled(g, t)) {
      if (t.kind === 'include') t.progress = 0
    } else if (t.kind === 'collect') t.progress += ticket.collected[f]
    else if (t.kind === 'include') t.progress = ticket.sources[f].length
    else if (t.objective)
      t.progress += cellCount(res.hits.reduce((bits, h) => bits | taskCells(g, h, t.objective), 0))
    else if (t.kind === 'match')
      t.progress = Math.max(
        t.progress,
        0,
        ...res.hits.filter((h) => !h.blocked && h.fruit === f).map((h) => h.length),
      )
    if (!g.locks.some((i) => g.wheels[i].module === 'watch')) t.left--
    if (t.progress >= t.goal) {
      if (special.includes(f)) t.special = true
      const bonus = completionBonus(g.juice, f, rulesFor(g).taskBonus)
      res.completed.push({ ...t, bonus })
      payCompletion(res, f, t.reward, bonus)
      g.stats.completed++
    } else if (!t.left) res.expired.push(t)
    else return
    const available = empty()
      .map((_, i) => i)
      .filter((i) => !g.tasks.some((old) => old.fruit === i))
    const kind = t.kind === 'match' ? 'match' : draw(g, 2) ? 'collect' : 'include'
    g.tasks[index] = newTask(g, kind, available[draw(g, available.length)], specialTask(g, index))
  })
}

// Percent per ordinary spin, using the balance displayed before paying.
export const OVERFLOW = [
  [200, 4],
  [500, 12],
  [1000, 28],
  [2000, 60],
  [5000, 100],
] as const
export function overflowRate(balance: number) {
  return scaledRate(balance, 1)
}
export function scaledRate(balance: number, scale: number) {
  let rate = 0
  for (const [threshold, percent] of OVERFLOW) if (balance >= Math.round(threshold * scale)) rate = percent
  return rate
}

export function overflowRisks(g: Game) {
  const shield = g.wheels.find((w) => w.module === 'valve')
  let safe = 1
  const tanks = g.juice
    .map((balance, fruit) => ({
      fruit,
      balance,
      boost: scaledRate(balance, modifier(g, 'overflow')),
      rate:
        scaledRate(balance, modifier(g, 'overflow')) /
        (shield && visibleRows.some((r) => activeSymbol(shield, r) === fruit) ? 2 : 1),
      ticket: 0,
      stake: balance - RULES.start[fruit],
    }))
    .filter((t) => !g.freeSpins && t.rate && t.stake > 0)
    .sort((a, b) => b.balance - a.balance)
  const risks = tanks.map((t) => {
    const chance = (safe * t.rate) / 100
    safe *= 1 - t.rate / 100
    return { ...t, chance }
  })
  return { risks, chance: 1 - safe }
}

// The preceding win is already banked. Declining never alters a tank.
export function decline(g: Game) {
  if (!g.last?.offer || g.last.offer.overflow) return false
  delete g.wager
  delete g.last.offer
  return true
}

export function stakeAmount(bank: number, percent = RULES.stakePercent) {
  return Math.floor(bank / (100 / percent))
}

function stakeSize(g: Game, percent: number) {
  const offer = g.last?.offer
  if (!offer || offer.overflow || percent !== RULES.stakePercent) return null
  const stake = stakeAmount(g.wager?.bank ?? g.juice[offer.fruit])
  return stake <= g.juice[offer.fruit] ? stake : null
}

function spinTicket(g: Game, percent = 0) {
  const offer = g.last?.offer,
    stake = stakeSize(g, percent)
  if (offer?.overflow) return empty()
  if (!offer || !stake) return empty()
  const ticket = empty()
  ticket[offer.fruit] = stake
  return ticket
}

export function betQuote(g: Game, percent = 0) {
  const offer = g.last?.offer
  if (offer?.overflow && percent) return null
  const stake = offer?.overflow ?? stakeSize(g, percent)
  if (!offer || !stake) return null
  const chance = collectionChance(g, offer)
  return { stake, chance, payout: cap(stake * offer.multiplier) }
}

export function spin(g: Game, percent?: number): Result | null {
  const offer = g.last?.offer
  const betting = !!offer?.overflow || percent !== undefined
  if (!betting && g.levelSpins >= levelLength) return null
  const bet = betting ? betQuote(g, percent) : null
  if (betting ? !bet || bet.chance <= 0 || bet.chance >= 1 : !affordable(g)) return null
  const risks = betting ? [] : overflowRisks(g).risks
  const free = g.freeSpins ?? 0
  const collection = regularTicket(g)
  const price = bet ? 0 : coinCost(g)
  const multiple = bet || free ? 1 : g.bet
  const master = g.wheels.find((w) => w.module === 'master')
  const special = master ? visibleRows.map((r) => activeSymbol(master, r)) : []
  g.coins -= price
  // Challenge spins keep the earned effects for the next regular turn.
  const playing = bet && g.boosts ? { ...g, boosts: undefined } : g
  const ticket = spinTicket(g, percent)
  const absorbed = empty()
  for (const t of g.pours) absorbed[t.fruit] = cap(absorbed[t.fruit] + t.amount)
  const res: Result = {
    absorbed,
    coinCost: price,
    hits: [],
    combo: 1,
    cost: bet ? empty() : ticket,
    rewards: empty(),
    completed: [],
    expired: [],
    total: 0,
  }
  const bank = spinBalances(playing)
  const flavor = bank.map((n, f) => n - g.juice[f])
  if (flavor.some(Boolean)) res.flavor = flavor
  g.juice = bank.map((x, f) => x - ticket[f])
  if (g.withdrawn) {
    res.withdrawn = g.withdrawn
    delete g.withdrawn
  }
  g.pours = []
  delete g.wager
  rollWheels(g, !bet && boost(g, 4))
  const scored = scoreBoard(playing, res.cost)
  res.combo = scored.combo
  res.hits = scored.hits
  let coins = 0
  for (const h of res.hits) {
    h.gross = cap(h.gross * multiple)
    h.fee = cap(h.fee * multiple)
    h.paid = cap(h.paid * multiple)
    coins += h.paid
  }
  if (!bet) {
    res.collected = collection.collected
    res.rewards = [...collection.collected]
    res.echoCoins = g.echoCoins ?? 0
    coins += res.echoCoins
    delete g.echoCoins
  }
  res.landed = landedBoard(g.wheels, boost(playing, 3))
  const live = res.hits.filter((h) => !h.blocked)
  if (live.length) g.recent = live
  if (bet && offer) {
    // The stake replaces the ticket. Normal matches still pay, but task
    // clocks pause and no other gamble can be triggered on this spin.
    const collected = collectionCounts(g)
    const { fruit, goal, other, otherGoal } = offer
    const won = collected[fruit] >= goal && collected[other] >= otherGoal
    const payout = won ? bet.payout : 0
    res.gamble = { ...offer, lines: [...g.lines], stake: bet.stake, collected, won, payout }
    if (won) {
      const bonus = challengeBonus(g, offer, bet.stake, g.juice)
      res.gamble.bonus = bonus
      payCompletion(res, fruit, payout, bonus)
    }
  } else if (free) {
    res.free = true
    if (g.freeSpins === 1) delete g.freeSpins
    else g.freeSpins = free - 1
  } else {
    if (g.boosts) res.boosts = g.boosts
    // Collect replacements appear before the reels stop. Quote all new tasks
    // from the same previous spins so the prizes can't reveal this roll early.
    const income = cap(coins + sum(flavor))
    advance(g, res, collection, special)
    g.taskHistory.push(income)
    if (g.taskHistory.length > taskWindow) g.taskHistory.shift()
    advanceBoosts(g, res.completed)
  }
  coins += res.completed.length * taskCoins(g)
  for (const [i, w] of g.wheels.entries()) {
    if (!w.module) continue
    const through = live.filter((h) => h.start <= i && h.start + h.length > i)
    const wins = sum(through.map((h) => h.paid))
    if (w.module === 'piggy') g.credit = Math.min(stakesFor(g).at(-1)!, (g.credit ?? 0) + Math.round(wins / 10))
    if (w.module === 'echo' && wins) g.echoCoins = cap((g.echoCoins ?? 0) + wins)
    if (w.module === 'rain' && !wins && price) coins += Math.ceil(baseTicket(g) / 2)
    if (w.module === 'growth' && !bet && (g.levelSpins + 1) % 3 === 0) growOne(g, [w])
    if (w.module === 'phoenix')
      for (const _ of through) {
        const k = w.dry?.indexOf(true) ?? -1
        if (k >= 0) {
          w.dry![k] = false
          grow(w, k)
        }
      }
    if (w.module === 'midas')
      for (const h of through) {
        const candidates = g.wheels.flatMap((v, j) => {
          const row = LINES[h.line][j]
          return j >= h.start &&
            j < h.start + h.length &&
            activeSymbol(v, row) === h.fruit &&
            tierAt(v, row) < 5
            ? [{ v, row }]
            : []
        })
        if (candidates.length) {
          const { v, row } = candidates[draw(g, candidates.length)]
          grow(v, slot(v, row))
        }
      }
  }
  syncOrchard(g)
  res.coinWin = cap(coins)
  g.coins = cap(g.coins + res.coinWin)
  g.juice = g.juice.map((x, f) => cap(x + res.rewards[f]))
  // Flavor is already banked. Include it once in the receipt and protect it
  // from Overflow just like other earnings on this spin.
  res.rewards = res.rewards.map((n, f) => cap(n + flavor[f]))
  res.total = cap(sum(res.rewards))
  g.stats.earned = cap(g.stats.earned + res.total)
  g.stats.best = Math.max(g.stats.best, res.total)
  g.stats.spins++
  g.locks = []
  if (!bet && !free) {
    // Resolve only one challenge. New winnings never enter the advertised stake.
    for (const { fruit, rate, stake } of risks) {
      if (draw(g, 100) >= rate) continue
      const next = challenge(g, fruit, 0, (n) => draw(g, n), true)
      if (!next) continue
      res.offer = { ...next, overflow: stake }
      g.juice[fruit] = cap(RULES.start[fruit] + res.rewards[fruit])
      break
    }
    if (!res.offer) {
      const next = makeOffer(g, res.hits, risks, (n) => draw(g, n))
      if (next && stakeAmount(g.juice[next.fruit])) res.offer = next
    }
  }
  g.last = res
  if (!bet) g.levelSpins++
  if (!affordable(g)) g.bet = 1
  return res
}

export const taskCoins = (g: Game) => 5 + g.cards.length
export function challengeBonus(
  g: Game,
  offer: Offer,
  stake: number,
  bank = spinBalances({ ...g, boosts: undefined }),
) {
  const values = bonusAmounts(g, offer, stake)
  return completionBonus(bank, offer.fruit, values)
}
function rollWheels(g: Game, noCooldown = false) {
  g.wheels.forEach((w, i) => {
    const held = g.locks.includes(i)
    w.cooldown = held && w.module !== 'anchor' && !noCooldown
    if (held) return
    const stops = stopsFor(w)
    w.stop = stops[draw(g, stops.length)]
  })
}

// The level spin consumes only its quoted stake. It never advances tasks, boosts or Pressure.
export function spinLevel(g: Game, stake: number) {
  const price = stakePrice(g, stake)
  if (!pending(g) || g.levelRoll || !stakesFor(g).includes(stake) || g.lines.length !== 3 || g.coins < price)
    return false
  g.coins -= price
  rollWheels(g)
  const count = collectionCounts(g)[levelFruit(g)]
  const rank = thresholdsFor(g, stake).filter((t) => count >= t).length - 1
  g.levelRoll = {
    stake,
    credit: stake - price,
    count,
    rank,
    options: drawModules(g, rank, (n) => draw(g, n)),
  }
  delete g.credit
  g.locks = []
  g.bet = 1
  // Keep the paid match history for the receipt, but compare future held lines with this landing.
  if (g.last) g.last.landed = landedBoard(g.wheels)
  return true
}
