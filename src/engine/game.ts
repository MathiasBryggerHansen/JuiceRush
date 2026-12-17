import { boost, specialTask, strength, thresholds, type Passive } from './effects'
import { FRUITS, RULES, levelLength, modifier, pending, rulesFor } from './levels'
export { FRUITS, RULES } from './levels'
import { challenge, makeOffer, collectionChance, type Offer, type Gamble } from './legendary'
import { LINES, combinations } from './lines'
import { collectionFruits } from './collection'
export { LINES, NAMES, combinations } from './lines'

export const UPGRADES = [
  'Zest Rush',
  'Vitamin Boost',
  'Fruit Basket',
  'Wild Cherry',
  'Kiwi Flavor',
  'Royal Fortune',
]
export const WILD_ORDER = [0, 1, 2, 4, 5]
export interface Wheel {
  passive?: Passive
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
  multiplier?: number
}
export interface Result {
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
  freeSpins?: number
  boosts?: number[]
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

function task(kind: Task['kind'], fruit: number): Task {
  // Prize size follows fruit rarity independently of the flat ticket price.
  const scale = fruit + 1
  if (kind === 'match') return { kind, fruit, goal: 3, progress: 0, left: 10, reward: 40 + scale * 10 }
  if (kind === 'include')
    return { kind, fruit, goal: fruit < 3 ? 6 : 4, progress: 0, left: 5, reward: 20 + scale * 4 }
  return { kind, fruit, goal: [18, 14, 12, 10, 8, 6][fruit], progress: 0, left: 4, reward: 16 + scale * 3 }
}

export function createGame(seed: number): Game {
  const g: Game = {
    version: 4,
    levelSpins: 0,
    cards: [],
    seed: seed >>> 0,
    rng: seed >>> 0,
    wheels: [],
    locks: [],
    pours: [],
    juice: [...RULES.start],
    lines: [0, 1, 2],
    tasks: [task('collect', 3), task('include', 0), task('match', 2)],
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
  return g
}

// Keep the regular board constructor available for balance studies and fixtures.
export function createRun(seed: number) {
  const g = createGame(seed)
  g.freeSpins = 3
  g.tasks[0].special = true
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
      for (const f of collectionFruits(activeSymbol(w, row), tierAt(w, row))) out[f].push({ wheel: i, row })
    })
  return out
}
export function collectionCounts(g: Game) {
  return collectionSources(g).map((cells) => cells.length)
}
// Only Collect takes fractional credits. Stakes and Use always count real crossings.
export function collectCredit(g: Game, sources: Cell[]) {
  const tenths = sum(sources.map(({ wheel }) => 10 + strength(g.wheels[wheel], 2) / 10))
  return tenths * (boost(g, 2) ? 2 : 1) / 10
}

export function cost(g: Game, lines = g.lines) {
  if (g.freeSpins) return empty()
  return counts(g, lines).map((count, f) => count * rulesFor(g).cost[f])
}
export function affordable(g: Game, lines = g.lines) {
  const bank = spinBalances(g)
  return lines.length === 3 && cost(g, lines).every((n, f) => n <= bank[f])
}
export const stranded = (g: Game) => !combinations.some((c) => affordable(g, c))
// Older runs may have used more than three presses before the limit existed.
export const livesLeft = (g: Game) => Math.max(0, rulesFor(g).pressLives - g.stats.presses)
const availableLocks = (g: Game) => g.wheels.flatMap((w, i) => (w.cooldown ? [] : [i]))

export function gameOver(g: Game) {
  if (livesLeft(g) || g.last?.offer || g.levelSpins === levelLength) return false
  // Locking every available Kiwi gives the most income for any ticket.
  const locks = availableLocks(g)
  if (!stranded({ ...g, locks })) return false
  // A Drain can both refill a tank and remove crossings from the bill.
  if (!canWithdraw(g)) return true
  return g.wheels.every((_, i) => {
    const { ready, wheel, juice } = withdrawPreview(g, i)
    if (!ready) return true
    const wheels = [...g.wheels]
    wheels[i] = wheel
    return stranded({ ...g, wheels, juice, locks })
  })
}

// Reserve the most this board can charge for each fruit, including crossings.
export function spinReserve(g: Game) {
  const costs = combinations.map((lines) => cost(g, lines))
  return empty().map((_, f) => Math.max(...costs.map((c) => c[f])))
}

export function press(g: Game) {
  if (g.levelSpins === levelLength || !livesLeft(g) || g.last?.offer?.overflow || !stranded(g)) return false
  decline(g)
  g.juice = spinReserve(g).map((peak, f) => (g.juice[f] >= peak ? g.juice[f] : peak + rulesFor(g).press))
  g.stats.presses++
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
export function hold(g: Game, index: number) {
  const w = g.wheels[index]
  if (!Number.isInteger(index) || !w || w.cooldown) return false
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

export function orangeDiscount(tier: number) {
  return tierDiscount(tier, RULES)
}
export function tierDiscount(tier: number, r: typeof RULES) {
  return Math.min(RULES.discountLimit, tier * r.discount)
}

export function wheelDiscount(w: Wheel, r = RULES) {
  return tierDiscount(
    Math.max(...visibleRows.map((row) => (activeSymbol(w, row) === 1 ? tierAt(w, row) : 0))),
    r,
  )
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
  if (w.dry) wheel.dry = [...w.dry]
  if (w.prices) wheel.prices = [...w.prices]
  return wheel
}

export function withdrawPreview(g: Game, index: number) {
  const wheel = copyWheel(g.wheels[index])
  const juice = [...g.juice]
  const transfers: Transfer[] = []
  const ready = canWithdraw(g) && visibleRows.some((row) => activeSymbol(wheel, row) >= 0)
  if (ready) {
    wheel.dry ??= wheel.strip.map(() => false)
    for (const row of visibleRows) {
      const k = slot(wheel, row)
      if (wheel.dry[k]) continue
      const fruit = wheel.strip[k],
        tier = wheel.tiers[k]
      const amount = Math.min(
        withdrawalValue(fruit, tier, wheel.prices?.[k], rulesFor(g)),
        Number.MAX_SAFE_INTEGER - juice[fruit],
      )
      if (wheel.prices) wheel.prices[k] = 0
      juice[fruit] += amount
      wheel.tiers[k] = 0
      wheel.dry[k] = true
      transfers.push({ wheel: index, row, fruit, amount, gained: -tier, saved: 0 })
    }
  }
  if (transfers.length) {
    const tiers = -sum(transfers.map(t => t.gained))
    wheel.passive = {
      tier: Math.max(wheel.passive?.tier ?? 0, thresholds.filter(n => n <= tiers).length),
      fruits: transfers.map(t => t.fruit),
    }
  }
  return { wheel, juice, transfers, ready }
}

export function withdrawWheel(g: Game, index: number, percent = 0): Transfer[] {
  if (!Number.isInteger(index) || !g.wheels[index]) return []
  if (percent && !stakeSize(g, percent)) return []
  const { wheel, juice, transfers } = withdrawPreview(g, index)
  if (!transfers.length) return []
  const offer = g.last?.offer
  if (offer && percent && !g.wager) g.wager = { percent, bank: g.juice[offer.fruit] }
  g.withdrawn = empty()
  for (const t of transfers) g.withdrawn[t.fruit] = cap(g.withdrawn[t.fruit] + t.amount)
  g.juice = juice
  g.wheels[index] = wheel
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
  const orangeSavings = [0, 0, 0]
  // Freeze the discount before pouring so row order never changes a price.
  const r = rulesFor(g)
  const baseDiscount = Math.min(r.discountLimit, strength(w, 1) + (!g.last?.offer && boost(g, 1) ? 50 : 0))
  const discount = Math.min(r.discountLimit, baseDiscount + wheelDiscount(w, r))
  // Only spinning needs three playable lines. Reserve the selected crossings
  // per colour so a shortage in one tank can't block a different fruit.
  const ready = canPreviewJuice(g) && (!percent || !!stakeSize(g, percent))
  if (ready) {
    const seen = new Set<number>()
    // Restore the top dry copy first, even if a live duplicate is above it.
    const dry = (row: number) => !!w.dry?.[slot(w, row)]
    for (const row of [...visibleRows].sort((a, b) => Number(dry(b)) - Number(dry(a)))) {
      const k = slot(w, row),
        fruit = w.strip[k]
      // Even if a lower copy is cheaper, only the first copy is eligible.
      if (seen.has(fruit)) continue
      seen.add(fruit)
      const extra =
        dry(row) && !percent && !g.freeSpins ? r.cost[fruit] * g.lines.filter((l) => LINES[l][index] === row).length : 0
      const budget = juice[fruit] - ticket[fruit] - extra
      const rate = fruit === 1 ? baseDiscount : discount
      let amount = 0,
        saved = 0
      while (upgradeCost(wheel.tiers[k], rate, r) <= budget) {
        saved = cap(saved + tierCost(wheel.tiers[k], r))
        amount = upgradeCost(wheel.tiers[k], rate, r)
        wheel.tiers[k]++
        if (amount === Number.MAX_SAFE_INTEGER) break
      }
      if (!amount) {
        shortfalls[row] = upgradeCost(w.tiers[k], rate, r) - budget
        continue
      }
      if (wheel.dry) wheel.dry[k] = false
      saved -= amount
      // Only the destination tier is purchased. Skipped tiers are a separate saving.
      if (rate > baseDiscount) orangeSavings[row] = upgradeCost(wheel.tiers[k] - 1, baseDiscount, r) - amount
      if (rate || r.firstTier !== RULES.firstTier) wheel.prices ??= wheel.strip.map(() => 0)
      if (wheel.prices) wheel.prices[k] = rate || r.firstTier !== RULES.firstTier ? amount : 0
      ticket[fruit] += extra
      juice[fruit] -= amount
      transfers.push({ wheel: index, row, fruit, amount, gained: wheel.tiers[k] - w.tiers[k], saved, ...(baseDiscount ? { discount: rate } : {}) })
    }
  }
  return { wheel, juice, transfers, ticket, ready, shortfalls, discount, baseDiscount, orangeSavings }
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
  g.pours = transfers
  return transfers
}

export function powerAt(power: 'zest' | 'royal' | 'flavor', tier: number, r = RULES) {
  return r[power][Math.min(5, tier)]
}

export type Cell = { wheel: number; row: number }
export function neighbors(g: Game, wheel: number, row: number) {
  const cells: (Cell & { fruit: number })[] = []
  for (let i = Math.max(0, wheel - 1); i <= Math.min(g.wheels.length - 1, wheel + 1); i++) {
    for (const r of visibleRows) {
      if (Math.abs(r - row) > 1 || (i === wheel && r === row)) continue
      const fruit = activeSymbol(g.wheels[i], r)
      if (fruit >= 0) cells.push({ wheel: i, row: r, fruit })
    }
  }
  return cells
}

// Read the previous window. Previewing a lock never credits a tank.
export function kiwiFlavor(g: Game, locks = g.locks) {
  const income = empty()
  const sources = locks.flatMap((wheel) =>
    visibleRows.flatMap((row) => {
      const w = g.wheels[wheel]
      if (activeSymbol(w, row) !== 4) return []
      const amount = powerAt('flavor', tierAt(w, row), rulesFor(g))
      if (!amount) return []
      const cells = neighbors(g, wheel, row)
      for (const { fruit } of cells) income[fruit] += amount
      return cells.length ? [{ wheel, row, cells, amount }] : []
    }),
  )
  // A Kiwi wheel pays each live position once, independently of paylines.
  for (const wheel of locks) {
    const w = g.wheels[wheel]
    const amount = strength(w, 4) + Number(boost(g, 4))
    if (!amount) continue
    const cells = visibleRows.map(row => ({ wheel, row, fruit: activeSymbol(w, row) })).filter(c => c.fruit >= 0)
    for (const cell of cells) income[cell.fruit] += amount
    if (cells.length) sources.push({ wheel, row: 1, amount, cells })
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
  let zest = 1,
    royal = 1
  const berries: Cell[] = []
  for (let wheel = h.start; wheel < h.start + h.length; wheel++) {
    const row = LINES[h.line][wheel]
    const w = g.wheels[wheel]
    if (h.fruit === 0 && h.line >= 3 && activeSymbol(w, row) === 0) {
      const rate = powerAt('zest', tierAt(w, row), rulesFor(g))
      if (rate > zest) {
        zest = rate
        lemon = { wheel, row }
      }
    }
    if (h.fruit === 5) continue
    for (const cell of neighbors(g, wheel, row)) {
      if (cell.fruit !== 5 || berries.some((b) => b.wheel === cell.wheel && b.row === cell.row)) continue
      const tier = tierAt(g.wheels[cell.wheel], cell.row)
      if (!tier) continue
      royal += powerAt('royal', tier, rulesFor(g)) - 1
      berries.push(cell)
    }
  }
  return { lemon, zest, berries, royal }
}

function winValue(h: Hit, r: typeof RULES) {
  return r.base[h.fruit] * r.streak[h.length] * (h.zest ?? 1) * (h.royal ?? 1) * (h.multiplier ?? 1)
}

export function canMimic(tier: number, fruit: number) {
  const rank = WILD_ORDER.indexOf(fruit)
  return rank >= 0 && rank < tier
}

// A line can be selected after the reels stop. Remember every visible cell,
// including its tier before any upgrades for the next spin.
export function landedBoard(wheels: Wheel[], allWild = false) {
  return wheels.map(w => visibleRows.map(row => {
    const fruit = activeSymbol(w, row)
    const tier = tierAt(w, row)
    const wild = allWild ? 5 : Math.min(5, tier + strength(w, 3))
    return fruit === 3 && wild > tier ? { fruit, tier, wild } : { fruit, tier }
  }))
}

// Pick the highest-paying non-overlapping set on each line. Only the ends
// adjoining a wild can be shortened, so a held run can't be split for a replay.
function lineHits(g: Game, line: number) {
  const rows = LINES[line]
  const path = g.wheels.map((w, i) => activeSymbol(w, rows[i]))
  const tiers = g.wheels.map((w, i) => tierAt(w, rows[i]))
  const wild = g.wheels.map((w, i) => boost(g, 3) ? 5 : tiers[i] + strength(w, 3))
  const rates = g.wheels.map(w => strength(w, 5) + (line >= 3 ? strength(w, 0) : 0))
  const factor = (boost(g, 5) ? 2 : 1) * (line >= 3 && boost(g, 0) ? 3 : 1)
  const best = Array.from({ length: path.length + 1 }, () => ({ value: 0, hits: [] as Hit[] }))
  for (let start = path.length - 3; start >= 0; start--) {
    best[start] = best[start + 1]
    const first = path[start]
    if (first < 0) continue
    const choices = first === 3 ? [3, ...WILD_ORDER.slice(0, wild[start])] : [first]
    for (const fruit of choices) {
      if (fruit !== 3 && path[start - 1] === fruit && first === fruit) continue
      const wilds: number[] = []
      let bonus = 0
      let tier = 0,
        held = true,
        previousTier = 0,
        existed = true
      for (let i = start; i < path.length; i++) {
        if (path[i] === fruit) tier = cap(tier + tiers[i])
        else if (path[i] === 3 && canMimic(wild[i], fruit)) wilds.push(i)
        else break
        bonus += rates[i]
        held &&= g.locks.includes(i)
        const previous = g.last?.landed?.[i][rows[i]]
        if (previous?.fruit === fruit) previousTier = cap(previousTier + previous.tier)
        else if (previous?.fruit !== 3 || !canMimic(previous.wild ?? previous.tier, fruit)) existed = false
        const length = i - start + 1
        if (
          length < 3 ||
          wilds.length === length ||
          (fruit !== 3 && path[i] === fruit && path[i + 1] === fruit)
        )
          continue
        const blocked = held && existed && previousTier >= tier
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
        if (wilds.length) h.wilds = [...wilds]
        if (bonus || factor !== 1) h.multiplier = (100 + bonus) * factor / 100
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
export function completionBonus(juice: number[], fruit: number, legendary = false, r = RULES) {
  const bonus = empty()
  const lowest = juice
    .map((_, f) => f)
    .filter((f) => f !== fruit)
    .sort((a, b) => juice[a] - juice[b] || a - b)
    .slice(0, RULES.bonusTypes[fruit])
  for (const f of lowest) bonus[f] = legendary ? RULES.legendaryBonus : r.taskBonus[f]
  return bonus
}

function payCompletion(res: Result, fruit: number, payout: number, bonus: number[]) {
  bonus.forEach((amount, f) => {
    res.rewards[f] = cap(res.rewards[f] + (f === fruit ? payout : amount))
  })
}

function advance(g: Game, res: Result, visible: number[], collected: number[]) {
  g.tasks.forEach((t, index) => {
    const f = t.fruit
    if (t.kind === 'collect') t.progress = Math.round((t.progress + collected[f]) * 10) / 10
    if (t.kind === 'include') t.progress = visible[f]
    if (t.kind === 'match')
      t.progress = Math.max(
        t.progress,
        0,
        ...res.hits.filter((h) => !h.blocked && h.fruit === f).map((h) => h.length),
      )
    t.left--
    if (t.progress >= t.goal) {
      const bonus = completionBonus(g.juice, f, false, rulesFor(g))
      res.completed.push({ ...t, bonus })
      payCompletion(res, f, t.reward, bonus)
      g.stats.completed++
    } else if (!t.left) res.expired.push(t)
    else return
    const available = empty()
      .map((_, i) => i)
      .filter((i) => !g.tasks.some((old) => old.fruit === i))
    const kind = t.kind === 'match' ? 'match' : draw(g, 2) ? 'collect' : 'include'
    const fresh = task(kind, available[draw(g, available.length)])
    if (kind === 'match' && fresh.fruit < 3 && !draw(g, 3)) {
      fresh.goal = 4
      fresh.reward *= 3
    }
    fresh.reward = Math.round(fresh.reward * modifier(g, 'reward'))
    fresh.left += modifier(g, 'time')
    if (specialTask(g, index)) fresh.special = true
    g.tasks[index] = fresh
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
  const ticket = cost(g)
  let safe = 1
  const tanks = g.juice
    .map((balance, fruit) => ({
      fruit,
      balance,
      rate: scaledRate(balance, modifier(g, 'overflow')),
      ticket: ticket[fruit],
      stake: balance - ticket[fruit] - RULES.start[fruit],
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
  if (!offer || !stake) return cost(g)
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
  const visible = counts(g)
  const free = g.freeSpins ?? 0
  const ticketCollection = collectionSources(g).map(cells => collectCredit(g, cells))
  // Challenge spins keep the earned effects for the next regular turn.
  const playing = bet && g.boosts ? { ...g, boosts: undefined } : g
  const ticket = spinTicket(g, percent)
  const absorbed = empty()
  for (const t of g.pours) absorbed[t.fruit] = cap(absorbed[t.fruit] + t.amount)
  const res: Result = {
    absorbed,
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
  g.wheels.forEach((w, i) => {
    w.cooldown = g.locks.includes(i)
    if (!w.cooldown) w.stop = draw(g, w.strip.length)
  })
  Object.assign(res, scoreBoard(playing, res.cost))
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
      const bonus = completionBonus(g.juice, fruit, true)
      res.gamble.bonus = bonus
      payCompletion(res, fruit, payout, bonus)
    }
  } else if (free) {
    res.free = true
    if (g.freeSpins === 1) delete g.freeSpins
    else g.freeSpins = free - 1
  } else {
    if (g.boosts) res.boosts = g.boosts
    advance(g, res, visible, ticketCollection)
    const earned = res.completed.filter(t => t.special).map(t => t.fruit)
    if (earned.length) g.boosts = earned
    else delete g.boosts
  }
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
      const next = challenge(g, fruit, 0, (n) => draw(g, n))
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
  if (res.offer) res.offer.multiplier *= modifier(g, 'payout')
  g.last = res
  // An empty tank after a lock would otherwise require a second click on
  // most turns. Never press away an offer or bypass a playable line choice.
  if (!free && !res.offer && res.absorbed.some(Boolean) && stranded(g)) {
    const bank = g.juice
    // Give the player the chance to lock a Kiwi before spending a life.
    if (stranded({ ...g, locks: availableLocks(g) }) && press(g))
      res.refill = g.juice.map((n, f) => n - bank[f])
  }
  // With the final copy drained there is no way to earn this colour through
  // play. Fund one revival and up to three crossings, without reviving it.
  if (!free && res.withdrawn) {
    for (const [f, returned] of res.withdrawn.entries()) {
      if (!returned) continue
      const shortfall = rulesFor(g).firstTier + 3 * rulesFor(g).cost[f] - g.juice[f]
      if (shortfall <= 0 || g.wheels.some((w) => w.strip.some((n, k) => n === f && !w.dry?.[k]))) continue
      if (!res.refill) {
        // All top-ups on this spin share one life, including the last one.
        if (!livesLeft(g)) break
        res.refill = empty()
        g.stats.presses++
      }
      res.refill[f] += shortfall
      g.juice[f] += shortfall
    }
  }
  if (!bet) g.levelSpins++
  return res
}
