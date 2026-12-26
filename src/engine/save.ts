import {
  cooling,
  LINES,
  empty,
  landedBoard,
  MAX_TIER,
  slot,
  symbol,
  RULES,
  stakeAmount, juicePercent, coinPercent,
  sum,
  tierCost,
  type Game,
  type Hit,
  type Task,
  type Result,
} from './game'

import { challengeReturn, bonusAmounts, MAX_COLLECTION } from './legendary'
import { activeModules, modules, type Module, moduleIds, needsFruit, stakesFor, startingCoins, syncOrchard, thresholdsFor } from './modules'
import { challengeScore, draft, effects, investment, levelLength, milestones, previousScores, modifier, rulesFor, targetMissed, taskWindow } from './levels'
export const serialize = (g: Game) => JSON.stringify(g)
const uint = (x: number) => Number.isSafeInteger(x) && x >= 0
const flag = (x: boolean) => typeof x === 'boolean'
const fruit = (x: number) => uint(x) && x < 6
const oldStart = [90, 85, 75, 80, 65, 55]
function half(n: number) {
  if (!uint(n)) throw new Error('Invalid saved amount')
  return Math.ceil(n / 2)
}

// Convert outstanding amounts once. Preserve reel positions, progress, and
// the original breakdown so past wins and fees still add up exactly.
function migrateJuice(g: Game) {
  g.juice = g.juice.map(half)
  for (const w of g.wheels) if (w.prices) w.prices = w.prices.map(half)
  for (const t of g.tasks) t.reward = half(t.reward)
  for (const t of g.pours) {
    t.amount = half(t.amount)
    t.saved = half(t.saved)
  }
  if (g.withdrawn) g.withdrawn = g.withdrawn.map(half)
  if (g.wager) g.wager.bank = half(g.wager.bank)
  if (g.last) {
    g.last.legacyJuice = true
    if (g.last.offer?.overflow) g.last.offer.overflow = half(g.last.offer.overflow)
  }
  g.stats.best = half(g.stats.best)
  g.stats.earned = half(g.stats.earned)
  g.version = 4
}
const list = (xs: unknown, length: number, valid: (value: number, index: number) => boolean = uint) =>
  Array.isArray(xs) && xs.length === length && xs.every(valid)
// Receipts written before completion bonuses have no bonus field.
function validBonus(f: number, bonus: number[] | undefined, amount: number | number[]) {
  return (
    bonus === undefined ||
    (list(bonus, 6, (n, i) => n === 0 || n === (Array.isArray(amount) ? amount[i] : amount)) &&
      bonus[f] === 0 &&
      bonus.filter(Boolean).length === RULES.bonusTypes[f])
  )
}
const validBoosts = (xs?: number[]) =>
  xs === undefined ||
  (Array.isArray(xs) && xs.length <= 6 && xs.every(fruit) && new Set(xs).size === xs.length)
const task = (t: Task & { line?: number }) =>
  (t.objective === undefined || (t.kind === 'match' &&
    ((t.objective === 'cherries' && t.fruit === 3) || (t.objective === 'blueberries' && t.fruit === 5)))) &&
  (t.special === undefined || t.special === true) &&
  (t.line === undefined || (t.special && uint(t.line) && t.line < LINES.length)) &&
  ['collect', 'include', 'match'].includes(t.kind) &&
  fruit(t.fruit) &&
  [t.goal, t.left, t.reward].every(uint) &&
  (uint(t.progress) || (t.kind === 'collect' && typeof t.progress === 'number' && uint(t.progress * 10))) &&
  t.goal > 0
function validStake(g: Game, r: Result) {
  const { offer, gamble } = r
  const cards = !g.levelSpins && gamble ? g.cards.slice(0, -1) : g.cards
  const scale = modifier({ ...g, cards }, 'payout')
  if (offer === undefined && gamble === undefined) return true
  const o = offer ?? gamble
  if (
    !o ||
    !fruit(o.fruit) ||
    !fruit(o.other) ||
    o.fruit === o.other ||
    !uint(o.goal) ||
    o.goal < 2 ||
    o.goal > MAX_COLLECTION ||
    !uint(o.otherGoal) ||
    o.otherGoal < 1 ||
    o.otherGoal > MAX_COLLECTION ||
    !uint(o.tier) ||
    (o.royal !== undefined &&
      (o.royal !== true || o.fruit !== 5 || o.overflow !== undefined)) ||
    (o.difficulty === undefined
      ? !(o.royal ? [5] : [1.5, 2, 3]).includes(o.multiplier / scale - 0.25 * o.tier)
      : !(o.difficulty >= 0.2 && o.difficulty <= 0.96) ||
        o.multiplier !== challengeReturn(o.difficulty, o.tier, !!o.overflow, !!o.royal, scale))
  )
    return false
  if (o.coinStake !== undefined && (!uint(o.coinStake) || (offer && o.coinStake > g.coins))) return false
  if (gamble && gamble.coinStake !== undefined) {
    const returned = gamble.won ? Math.min(Number.MAX_SAFE_INTEGER, Math.round(gamble.coinStake * (1 + o.multiplier) / 2)) : 0
    const profit = gamble.won && !o.overflow ? returned - gamble.coinStake : 0
    // Older Normal receipts recorded the full profit before the score cap.
    if (r.coinCost !== gamble.coinStake || gamble.coinReturn !== returned ||
        (gamble.scoreBonus !== profit && gamble.scoreBonus !== challengeScore(cards.length + 1, g.hard, profit)) ||
        !Number.isInteger(gamble.tierChange) || gamble.tierChange! < (gamble.won ? 0 : -1) ||
        gamble.tierChange! > (!gamble.won || o.overflow ? 0 : o.royal ? 3 : 1)) return false
  }
  if (o.overflow !== undefined) {
    if (!uint(o.overflow) || !o.overflow || o.tier !== 0 || g.wager) return false
    if (offer) {
      const start = r.legacyJuice ? oldStart : RULES.start
      const safe = Math.min(Number.MAX_SAFE_INTEGER, start[o.fruit] + r.rewards[o.fruit])
      return !gamble && !g.pours.length && g.juice[o.fruit] === (r.legacyJuice ? half(safe) : safe)
    }
    if (gamble?.stake !== o.overflow) return false
  }
  if (offer)
    return (
      gamble === undefined &&
      g.juice[o.fruit] > 0 &&
      r.hits.some((h) => h.paid > 0 && h.fruit === o.fruit && h.tier === o.tier)
    )
  if (
    !gamble ||
    !uint(gamble.stake) ||
    !gamble.stake ||
    !uint(gamble.payout) ||
    !list(gamble.collected, 6) ||
    !list(gamble.lines, 3, (l) => uint(l) && l < 5) ||
    new Set(gamble.lines).size !== 3 ||
    // Each crossing supplies at most one of each fruit, and only Grapes
    // can supply additional types on the same crossing.
    gamble.collected.some((n) => n > MAX_COLLECTION) ||
    sum(gamble.collected) > MAX_COLLECTION + 5 * gamble.collected[2]
  )
    return false
  const won = gamble.collected[o.fruit] >= o.goal && gamble.collected[o.other] >= o.otherGoal
  return (
    gamble.won === won &&
    (won
      ? validBonus(
          o.fruit,
          gamble.bonus,
          r.coinWin === undefined
            ? 6 /* legacy bonus */
            : bonusAmounts({ cards: g.levelSpins ? g.cards : g.cards.slice(0, -1) }, o, gamble.stake),
        )
      : gamble.bonus === undefined) &&
    gamble.payout === (won ? Math.min(Number.MAX_SAFE_INTEGER, Math.round(o.multiplier * gamble.stake)) : 0)
  )
}
// Receipts keep historical Zest payouts, including the previous Tier 4 and 5 values.
const recordedZest = new Set([18, 65].flatMap((n) => [n, 2 * n - 1, 4 * n - 3, 1 + (n - 1) / 2]))
for (const n of RULES.zest)
  for (const scale of [0.5, 1, 2, 4])
    for (const rate of [RULES.concentrate / 2, RULES.concentrate, RULES.concentrate * 1.5])
      for (let tier = 0; tier <= MAX_TIER; tier++)
        recordedZest.add(1 + ((n - 1) * scale * (100 + tier * rate)) / 100)
const hit = (h: Hit) =>
  fruit(h.fruit) &&
  (h.tierBonus === undefined || h.tierBonus === 5 * h.tier) &&
  (h.multiplier === undefined || (Number.isFinite(h.multiplier) && h.multiplier >= 1)) &&
  [h.start, h.length, h.tier, h.line, h.gross, h.echo, h.fee, h.paid].every(uint) &&
  h.line < 5 &&
  h.length >= 3 &&
  h.start + h.length <= 7 &&
  flag(h.held) &&
  flag(h.blocked) &&
  (h.wilds === undefined ||
    (Array.isArray(h.wilds) && h.wilds.every((i) => uint(i) && i >= h.start && i < h.start + h.length))) &&
  (h.zest === undefined || recordedZest.has(h.zest)) &&
  (h.royal === undefined || (Number.isFinite(h.royal) && h.royal >= 1)) &&
  (h.rescue === undefined || (fruit(h.rescue.fruit) && uint(h.rescue.amount))) &&
  list(h.bonus, 6)
export function restore(raw: string | null): Game | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw)
    if (data.version === 1) {
      // Old purchases applied to every matching symbol. Keep all those tiers.
      // Legacy saves recorded holds as flags, so break ties left to right.
      data.locks = []
      for (const [i, w] of data.wheels.entries()) {
        if (!list(w.tiers, 6) || !flag(w.held)) return null
        if (w.held) data.locks.push(i)
        delete w.held
        w.tiers = w.strip.map((f: number) => w.tiers[f])
      }
      if (data.last) {
        data.last.absorbed = empty()
        if (data.last.offer?.juice) delete data.last.offer
        if (data.last.gamble?.rolls) delete data.last.gamble
      }
      data.pours = []
      data.version = 3
    }
    if (data.version === 2) {
      // Return old partial fills to their tanks once, including hidden copies.
      if (!list(data.juice, 6)) return null
      if (data.pours === undefined) data.pours = []
      for (const t of data.pours) {
        const w = data.wheels[t.wheel]
        if (!uint(t.amount)) return null
        t.saved = 0
        t.amount = Math.max(0, t.amount - w.progress[slot(w, t.row)])
      }
      data.pours = data.pours.filter((t: { amount: number }) => t.amount > 0)
      for (const w of data.wheels) {
        if (!list(w.progress, w.strip.length)) return null
        for (const [k, n] of w.progress.entries()) {
          if (n >= Math.min(Number.MAX_SAFE_INTEGER, 50 * 3 ** w.tiers[k])) return null
          const f = w.strip[k]
          data.juice[f] = Math.min(Number.MAX_SAFE_INTEGER, data.juice[f] + n)
        }
        delete w.progress
      }
      data.version = 3
    }
    if (data.version === 3) migrateJuice(data)
    // Migrate old juice runs without replaying the previous spin or spending any tanks.
    if (data.version === 4 && data.coins === undefined) {
      data.coins = startingCoins(data.hard) + 60 * (data.cards?.length ?? 0)
      for (const w of data.wheels) delete w.passive
    }
    if (data.bet !== undefined && ![1, 2, 5, 10].includes(data.bet)) return null
    delete data.bet
    const g: Game = data
    if (g.taskHistory === undefined) g.taskHistory = []
    // Older runs counted challenges as spins. Start a fresh interval without
    // changing their balances, tasks, offers or lifetime spin counter.
    if (g.levelSpins === undefined && g.cards === undefined) {
      g.cards = []
      g.levelSpins = 0
    }
    if (
      !Array.isArray(g.cards) ||
      !uint(g.levelSpins) ||
      g.levelSpins > levelLength ||
      g.cards.length * levelLength + g.levelSpins > g.stats.spins
    )
      return null
    // Saves before dual goals have no level task count. Grandfather only this interval.
    const legacy = g.levelTasks === undefined
    if (legacy) {
      g.levelTasks = 0
      if (g.levelSpins) g.legacyLevel = true
      delete g.wager
      delete g.credit
    }
    if (!uint(g.levelTasks) || g.levelTasks > g.stats.completed) return null
    // Older runs have no match ledger. Let an in-progress level finish once.
    if (g.levelScore === undefined) {
      g.levelScore = 0
      if (g.cards.length >= 2 && g.levelSpins) g.legacyLevel = true
    }
    if (!uint(g.levelScore) || (g.hard !== undefined && g.hard !== true) ||
      (g.legacyLevel !== undefined && (g.legacyLevel !== true || !g.levelSpins)) ||
      (targetMissed(g) && (g.last?.offer || g.levelRoll))) return null
    const active: string[] = []
    for (const [i, pair] of g.cards.entries()) {
      if (
        !Array.isArray(pair) ||
        pair.length !== 2 ||
        !draft(g.seed, i + 2, active).some(([a, b]) => a === pair[0] && b === pair[1])
      )
        return null
      active.push(...pair)
    }
    const s = g.stats,
      r = g.last
    // At the start of a level the last receipt belongs to the previous level.
    const receiptCards = g.levelSpins ? g.cards : g.cards.slice(0, -1)
    const receiptDrops = rulesFor({ cards: receiptCards }).taskBonus
    const unscaled = { ...RULES }
    for (const id of ['dropsUp', 'dropsDown']) {
      if (active.includes(id)) effects[id].apply?.(unscaled)
    }
    if (
      g.version !== 4 ||
      !uint(g.coins) ||
      (g.credit !== undefined && (!uint(g.credit) || g.credit > stakesFor(g).at(-1)!)) ||
      (g.echoCoins !== undefined && !uint(g.echoCoins)) ||
      (r?.coinWin !== undefined && (!uint(r.coinWin) || !uint(r.coinCost!))) ||
      (r?.collected !== undefined && !list(r.collected, 6)) ||
      !Array.isArray(g.taskHistory) ||
      g.taskHistory.length > taskWindow ||
      !g.taskHistory.every(uint) ||
      (g.freeSpins !== undefined &&
        (!uint(g.freeSpins) ||
          !g.freeSpins ||
          g.freeSpins + s.spins !== 3 ||
          g.cards.length ||
          r?.offer ||
          g.boosts)) ||
      !validBoosts(g.boosts) ||
      (g.boostTurns !== undefined && !list(g.boostTurns, 6, (n, f) =>
        uint(n) && !!n === !!g.boosts?.includes(f))) ||
      (g.supply !== undefined && (!list(g.supply.fruit, 6) || !list(g.supply.juice, 6) ||
        !Number.isFinite(g.supply.wild) || g.supply.wild < 0 || g.supply.wild > 5)) ||
      !flag(g.sound) ||
      !list(g.juice, 6) ||
      (g.withdrawn !== undefined && !list(g.withdrawn, 6)) ||
      ![g.seed, g.rng, s.best, s.completed, s.earned, s.presses, s.spins].every(uint) ||
      !Array.isArray(g.wheels) ||
      g.wheels.length !== 7 ||
      !g.wheels.every(
        (w) =>
          list(w.strip, sum(RULES.strip), fruit) &&
          (w.module === undefined ||
            (moduleIds.includes(w.module) && (!needsFruit(w.module) || fruit(w.focus!)))) &&
          (w.original === undefined ||
            (w.module === 'mutation' && list(w.original, w.strip.length, fruit))) &&
          (w.retained === undefined || list(w.retained, w.strip.length, (n) => uint(n) && n <= 5)) &&
          (w.sold === undefined || list(w.sold, w.strip.length, (n) => typeof n === 'boolean')) &&
          uint(w.stop) &&
          w.stop < w.strip.length &&
          list(w.tiers, w.strip.length) &&
          (w.prices === undefined ||
            list(
              w.prices,
              w.strip.length,
              (price, k) => uint(price) && (!price || (w.tiers[k] > 0 && price <= tierCost(w.tiers[k] - 1))),
            )) &&
          (w.dry === undefined ||
            (Array.isArray(w.dry) &&
              w.dry.length === w.strip.length &&
              w.dry.every((dry, k) => flag(dry) && (!dry || w.tiers[k] === 0)))) &&
          flag(w.cooldown),
      ) ||
      !Array.isArray(g.locks) ||
      new Set(g.locks).size !== g.locks.length ||
      !g.locks.every((i) => uint(i) && i < g.wheels.length && !cooling(g, i)) ||
      !Array.isArray(g.pours) ||
      g.pours.length > 21 ||
      !g.pours.every(
        (t) =>
          uint(t.wheel) &&
          uint(t.row) &&
          t.row < 3 &&
          uint(t.amount) &&
          (t.discount === undefined || (uint(t.discount) && t.discount <= 75 /* legacy Pump limit */)) &&
          t.amount > 0 &&
          uint(t.saved) &&
          uint(t.gained) &&
          t.gained > 0 &&
          fruit(t.fruit) &&
          symbol(g.wheels[t.wheel], t.row) === t.fruit,
      ) ||
      (g.wager !== undefined &&
        (!r?.offer ||
          ![25, 50, RULES.stakePercent, 100].includes(g.wager.percent) ||
          !uint(g.wager.bank) ||
          !g.wager.bank ||
          stakeAmount(g.wager.bank, g.wager.percent) > g.juice[r.offer.fruit])) ||
      !Array.isArray(g.lines) ||
      g.lines.length > 3 ||
      new Set(g.lines).size !== g.lines.length ||
      !g.lines.every((i) => uint(i) && i < 5) ||
      g.tasks.length !== 3 ||
      !g.tasks.every((t) => task(t) && t.left > 0) ||
      !g.recent.every(hit) ||
      (r !== null &&
        !(
          (r.legacyJuice === undefined || r.legacyJuice === true) &&
          validBoosts(r.boosts) &&
          (r.free === undefined || r.free === true) &&
          r.hits.every(hit) &&
          (r.juiceLine === undefined ? r.juiceHits === undefined :
            !r.gamble && !!r.collected && uint(r.juiceLine) && r.juiceLine < 5 && Array.isArray(r.juiceHits) &&
            r.juiceHits.every(h => hit(h) && h.line === r.juiceLine) && r.hits.every(h => h.line !== r.juiceLine)) &&
          (r.landed === undefined ||
            (Array.isArray(r.landed) &&
              r.landed.length === g.wheels.length &&
              r.landed.every(
                (rows) =>
                  Array.isArray(rows) &&
                  rows.length === 3 &&
                  rows.every(
                    (cell) =>
                      (cell.fruit === -1 || fruit(cell.fruit)) &&
                      uint(cell.tier) &&
                      (cell.wild === undefined || uint(cell.wild)),
                  ),
              ))) &&
          list(r.cost, 6) &&
          (r.flavor === undefined || list(r.flavor, 6)) &&
          list(r.absorbed, 6) &&
          (r.withdrawn === undefined || list(r.withdrawn, 6)) &&
          (r.refill === undefined || list(r.refill, 6)) &&
          list(r.rewards, 6) &&
          uint(r.total) &&
          Number.isFinite(r.combo) &&
          // A receipt can predate the latest card or the switch from flat bonuses.
          r.completed.every(
            (t) =>
              task(t) &&
              (validBonus(t.fruit, t.bonus, receiptDrops) ||
                validBonus(t.fruit, t.bonus, unscaled.taskBonus) ||
                validBonus(t.fruit, t.bonus, RULES.taskBonus) ||
                validBonus(t.fruit, t.bonus, 10) ||
                (active.includes('dropsUp') && validBonus(t.fruit, t.bonus, 15)) ||
                (active.includes('dropsDown') && validBonus(t.fruit, t.bonus, 5)) ||
                validBonus(t.fruit, t.bonus, 2)),
          ) &&
          r.expired.every(task) &&
          validStake(g, r)
        ))
    )
      return null
    const installed = g.wheels.flatMap((w) => (w.module ? [w.module] : []))
    if (new Set(installed).size !== installed.length) return null
    if (g.levelRoll !== undefined) {
      const l = g.levelRoll
      // An already-drawn upgrade keeps its rarity across score and pricing changes.
      const oldTarget = [300,750,1800,3500,6500,11000,18000,32000,56000,100000][g.cards.length] * (g.hard ? 1.5 : 1)
      const oldSteps = milestones.filter(n => g.levelScore >= n * oldTarget).length
      const validGoals = [thresholdsFor(g, 0, undefined, 0), thresholdsFor(g, oldSteps, [0,1,2,3,4])]
      if (!g.hard) {
        const previousSteps = milestones.filter(n => g.levelScore >= n * previousScores[g.cards.length]).length
        validGoals.push(thresholdsFor(g, previousSteps, [0,1,2,3,4]))
      }
      const current = stakesFor(g)
      const old = 30 + 5 * g.cards.length * (g.cards.length + 1)
      const prior = Math.round(([21,30,45,65,95,140,210,315,470,700][g.cards.length] ?? 700) * 30 / 21)
      const prices = [current, [0, prior, 3 * prior, 9 * prior, 27 * prior], [0, old, old * 3, old * 9, old * 27], [0, 25, 75, 225, 675]]
      if (
        g.levelSpins !== levelLength ||
        r?.offer ||
        !(g.legacyLevel ? prices.some(p => p.includes(l.stake) &&
          l.rank === thresholdsFor(g, l.stake, p).filter(t => l.count >= t).length - 1)
          : l.stake === 0 && (l.coinBoosts === undefined
            ? validGoals.some(goals => l.rank === goals.filter(t => l.count >= t).length - 1)
            : l.coinBoosts === investment(g).boosts && l.rank === thresholdsFor(g).filter(t => l.count >= t).length - 1)) ||
        !uint(l.credit) ||
        l.credit > l.stake ||
        !uint(l.count) ||
        l.count > 21 ||
        !Array.isArray(l.options) ||
        l.options.length !== 3 ||
        new Set(l.options).size !== 3 ||
        !l.options.every((id) => moduleIds.includes(id)) ||
        (l.installed !== undefined &&
          (!uint(l.installed) || !l.options.includes(g.wheels[l.installed]?.module!)))
      )
        return null
    }
    // Replace retired upgrades on existing reels and already-drawn choices.
    const used = new Set([...installed, ...(g.levelRoll?.options ?? [])])
    const replacements = new Map<Module, Module>()
    function migrateModule(id: Module) {
      if (activeModules.includes(id)) return id
      const prior = replacements.get(id)
      if (prior) return prior
      const pool = activeModules.filter(m => !used.has(m) && !needsFruit(m))
      const next = pool.find(m => modules[m][0] === modules[id][0]) ?? pool[0]
      used.add(next)
      replacements.set(id, next)
      return next
    }
    for (const w of g.wheels) {
      if (w.module) w.module = migrateModule(w.module)
      if (legacy) {
        if (w.retained) w.retained.forEach((tier, i) => { if (w.dry?.[i]) w.tiers[i] = tier })
        delete w.dry
        delete w.retained
      }
    }
    if (g.levelRoll) g.levelRoll.options = g.levelRoll.options.map(migrateModule)
    syncOrchard(g)
    // Older tasks could require a specific line and store Collect progress in tenths.
    for (const t of [...g.tasks, ...(r?.completed ?? []), ...(r?.expired ?? [])]) {
      if ('line' in t) delete t.line
      if (t.kind === 'collect') t.progress = Math.round(t.progress)
    }
    if (r?.offer) {
      const o = r.offer
      const percent = juicePercent(o)
      if (g.wager?.percent === 100) g.wager.percent = percent
      if (g.wager && (g.wager.percent !== percent || !stakeAmount(g.wager.bank, percent))) delete g.wager
      if (!o.overflow && !g.wager && !stakeAmount(g.juice[o.fruit], percent)) delete r.offer
      else {
        const stake = Math.floor(g.coins * coinPercent(g, o) / 100)
        o.coinStake ??= stake
        if (o.overflow && !g.hard) o.coinStake = Math.min(o.coinStake, stake)
      }
    }
    // Older saves only recorded wins on selected lines. Reconstruct the
    // full landing as it was before any pending upgrades.
    if (r && !r.landed) {
      const wheels = g.wheels.map((w) => ({ ...w, tiers: [...w.tiers] }))
      for (const t of g.pours) {
        const w = wheels[t.wheel]
        const k = slot(w, t.row)
        w.tiers[k] = Math.max(0, w.tiers[k] - t.gained)
      }
      r.landed = landedBoard(wheels)
    }
    // Older Pumps could buy beyond the final tier, even on hidden positions.
    // Cap the active copy and its refundable price, leaving past winnings intact.
    for (const w of g.wheels) {
      for (const [k, tier] of w.tiers.entries()) {
        if (tier <= MAX_TIER) continue
        w.tiers[k] = MAX_TIER
        if (w.prices) w.prices[k] = Math.min(w.prices[k], tierCost(MAX_TIER - 1))
      }
    }
    for (const rows of r?.landed ?? []) {
      for (const cell of rows) {
        cell.tier = Math.min(cell.tier, MAX_TIER)
        if (cell.wild !== undefined) cell.wild = Math.min(cell.wild, MAX_TIER)
      }
    }
    return g
  } catch {
    return null
  }
}
