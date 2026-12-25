import {
  RULES,
  LINES,
  activeSymbol,
  affordable,
  betQuote,
  canMimic,
  regularTicket, regularCollection, juiceLine,
  combinations,
  coinCost,
  cooling,
  juiceWheel,
  kiwiFlavor,
  lockPreview,
  overflowRate,
  press,
  slot,
  sum,
  tierAt,
  tierCost,
  pumpCoinFee,
  juicePercent,
  type Game,
} from '../src/engine/game'
import { bestCollectionPlan, type Offer } from '../src/engine/legendary'
import { levelLength, taskTarget, levelTarget, rulesFor } from '../src/engine/levels'
import { fruitTier } from '../src/engine/modules'

// Only public frequencies for an unlocked wheel. Never look up its next
// stop or search the seed. A reserve is measured in typical tickets.
const frequency = RULES.strip.map((n) => n / sum(RULES.strip))
const typicalCost = (f: number) => frequency[f] * RULES.cost[f] * 21
const reserve = (f: number) => Math.ceil(4 * typicalCost(f))

export type LevelGoals = { score: number, tasksLeft: number, fixedWeights?: boolean, setup?: boolean }
// Compare the work still required with the fraction of scoring turns left.
// Once both gates are safe, return to collecting resources for the next level.
export function priorities(g: Game, goals?: LevelGoals) {
  if (!goals || g.freeSpins) return
  if (!goals.fixedWeights && goals.tasksLeft <= 0 && g.levelScore >= goals.score) return
  const turns = Math.max(1, levelLength - g.levelSpins)
  const scorePace = goals.fixedWeights ? 1 : (1 - g.levelScore / goals.score) * levelLength / turns
  const taskPace = goals.tasksLeft / (goals.fixedWeights ? levelLength : turns)
  return {
    turns,
    matches: scorePace <= 0 ? 0.6 : 1 + Math.min(7, scorePace * 1.4),
    tasks: taskPace <= 0 ? 0.25 : 1 + Math.min(8, taskPace * 7),
    finish: taskPace <= 0 ? 0 : 35 + 220 * Math.min(1, taskPace),
  }
}
type Priorities = ReturnType<typeof priorities>

// Estimate the value of making a streak in each 3-cell window. Overlaps
// are a heuristic, not independent payouts. A fully held old match won't pay.
// Cache by local lock bits so we only calculate each possibility once.
function matchScores(g: Game, masks: number[], focus?: Priorities) {
  const match = g.tasks.find((t) => t.kind === 'match' && !t.objective)
  const green = juiceLine(g)
  return LINES.map((rows, index) => {
    const juice = index === green
    const scores = new Float64Array(1 << rows.length)
    const fruit = g.wheels.map((w, i) => activeSymbol(w, rows[i]))
    const tiers = g.wheels.map((w, i) => focus ? fruitTier(w, slot(w, rows[i])) : tierAt(w, rows[i]))
    for (const [f, p] of frequency.entries()) {
      const fixed = fruit.map((v, i) => v === f || (v === 3 && canMimic(tiers[i], f)))
      const need = Math.min(1, reserve(f) / (1 + g.juice[f]))
      const value = Math.min(55, RULES.base[f]) * (0.25 + need)
      const task = !juice && match?.fruit === f ? match : undefined
      for (const size of task?.goal === 4 ? [3, 4] : [3]) {
        const taskBonus = task?.goal === size ? task.reward * (0.5 + 1 / task.left) : 0
        const all = (1 << size) - 1
        for (let start = 0; start <= rows.length - size; start++) {
          let reward = value + taskBonus
          if (focus) {
            let factor = 1
            for (let i = start; i < start + size; i++) {
              const m = g.wheels[i].module
              if (m === 'jackpot') factor *= 5
              else if (m === 'golden') factor *= 2
              else if (m === 'amplify') factor *= 3
            }
            reward = value * focus.matches * Math.sqrt(factor) +
              (taskBonus ? taskBonus * focus.tasks + focus.finish : 0)
          }
          // A Juice Line match can finance a Pump but cannot close a score gap.
          if (juice) {
            const tank = g.juice[f]
            reward = Math.min(55, RULES.base[f]) * (tank >= 200 ? 0.03 : 0.14 + 0.65 * need)
              * (focus && focus.matches > 2 ? 0.5 : 1) * (tank >= 500 ? -1 : 1)
          }
          const local = new Float64Array(all + 1)
          for (let bits = 0; bits < all; bits++) {
            let odds = 1
            for (let j = 0; j < size; j++) {
              odds *= bits & (1 << j) ? Number(fixed[start + j]) : p
            }
            local[bits] = odds * reward
          }
          for (const mask of masks) scores[mask] += local[(mask >> start) & all]
        }
      }
    }
    return scores
  })
}

function taskScore(g: Game, focus?: Priorities) {
  const { sources, collected } = regularTicket(g)
  let score = 0
  for (const t of g.tasks) {
    if (t.kind === 'match') continue
    const f = t.fruit
    const amount = t.kind === 'include' ? sources[f].length : collected[f] + t.progress
    const reward = t.reward * (g.juice[f] < reserve(f) ? 1.5 : 1)
    if (amount >= t.goal) score += reward * (focus?.tasks ?? 1) + (focus?.finish ?? 0)
    else if (t.kind === 'collect' && t.left > 1 && (!focus || focus.turns > 1))
      score += (reward * (focus?.tasks ?? 1) * collected[f]) / (t.goal - t.progress)
  }
  return score
}

// Include uses the pre-spin board. If no line choice reaches the goal today,
// consider which reels to keep for tomorrow. For each mask estimate the best
// ticket's crossings, valuing rerolls at the public average for that fruit.
function setupBonus(g: Game, masks: number[], focus: NonNullable<Priorities>) {
  const bonus = new Float64Array(1 << g.wheels.length)
  for (const t of g.tasks) {
    if (t.kind !== 'include' || t.left < 2) continue
    const best = new Float64Array(bonus.length)
    const expected = 3 * frequency[t.fruit]
    let ready = false
    for (const lines of combinations) {
      const cells = regularTicket({ ...g, lines }).sources[t.fruit]
      if (cells.length >= t.goal) {
        ready = true
        break
      }
      const advantage = g.wheels.map(() => -expected)
      for (const cell of cells) advantage[cell.wheel]++
      for (const mask of masks) {
        let extra = 0
        for (let bits = mask; bits; bits &= bits - 1) extra += advantage[31 - Math.clz32(bits & -bits)]
        best[mask] = Math.max(best[mask], extra)
      }
    }
    if (!ready) for (const mask of masks) bonus[mask] += focus.finish * best[mask] / t.goal
  }
  return bonus
}

// Evaluate all ten tickets and every legal lock subset together.
export function planTicket(g: Game, seekMatches = true, goals?: LevelGoals) {
  const focus = priorities(g, goals)
  const masks = [0]
  g.wheels.forEach((w, i) => {
    if (cooling(g, i)) return
    if (seekMatches) masks.push(...masks.map((mask) => mask | (1 << i)))
    // The simpler player only locks for visible, guaranteed income.
    else if (kiwiFlavor(g, [i]).sources.length) masks[0] |= 1 << i
  })
  const scores = seekMatches ? matchScores(g, masks, focus) : null
  const setup = goals?.setup && goals.tasksLeft && focus && focus.turns > 1 ? setupBonus(g, masks, focus) : undefined
  const choices = masks.map((mask) => {
    const locks = g.wheels.flatMap((_, i) => (mask & (1 << i) ? [i] : []))
    const { income } = kiwiFlavor(g, locks)
    return { mask, locks, bonus: sum(income) - locks.length * 0.6 + (setup?.[mask] ?? 0) }
  })
  const green = juiceLine(g)
  const harvest = green < 0 ? [] : regularCollection({ ...g, lines: [green] })
  const harvestValue = harvest.reduce((value, n, f) => {
    const bank = g.juice[f]
    const risk = overflowRate(bank + n) - overflowRate(bank)
    const tier = [25,75,225,675,2025].some(t => bank < t && bank + n >= t)
    return value + n * (0.1 + Math.min(1, reserve(f) / (1 + bank))) + (tier ? 2 : 0) - 0.6 * risk
  }, 0)
  const urgency = g.freeSpins ? 1.4 : focus && focus.matches > 2 ? 0.5 : 1
  let best: { lines: number[]; locks: number[]; score: number } | undefined
  for (const lines of combinations) {
    const price = coinCost(g,lines)
    if (price > g.coins) continue
    const tasks = taskScore({ ...g, lines }, focus)
    const [a, b, c] = lines
    for (const { mask, locks, bonus } of choices) {
      let score = tasks + bonus + (lines.includes(green) ? urgency * harvestValue : 0)
      if (scores) score += scores[a][mask] + scores[b][mask] + scores[c][mask]
      score -= price
      if (score > (best?.score ?? -Infinity)) best = { lines, locks, score }
    }
  }
  return best
}

// Pump buys an entire wheel. Reject it if even one purchase leaves a
// thin reserve. Prefer useful early powers and crossing an Overflow threshold.
export function choosePump(g: Game, canBuy?: (i: number, plan: ReturnType<typeof lockPreview>) => boolean,
  goals?: LevelGoals, coinPrice?: (i: number, plan: ReturnType<typeof lockPreview>) => number) {
  const focus = priorities(g, goals)
  let best = -1,
    score = 0
  for (const i of g.wheels.keys()) {
    const plan = lockPreview(g, i)
    const { transfers, ticket, juice } = plan
    if (transfers.some((t) => juice[t.fruit] - ticket[t.fruit] < reserve(t.fruit))) continue
    let value = 0
    for (const { fruit: f, gained, amount } of transfers) {
      const power = [1, 1, 2, 4, 6, 2][f]
      value += power * gained - (6 * amount) / g.juice[f]
      if (focus) {
        if (focus.tasks > 1 && (f === 2 || g.tasks.some(t => t.kind === 'collect' && t.fruit === f)))
          value += focus.tasks * gained
        if (focus.matches > 1 && (f === 0 || f === 3 || f === 5)) value += 0.6 * focus.matches * gained
      }
      value += (overflowRate(g.juice[f]) - overflowRate(juice[f])) / 5
    }
    // Apply the same penalty per share of the wallet as for each juice tank.
    if (coinPrice && value > score) value -= 6 * coinPrice(i, plan) / Math.max(1, g.coins)
    if (value > score && (!canBuy || canBuy(i, plan))) {
      best = i
      score = value
    }
  }
  return best
}

export function prepareTicket(g: Game, seekMatches = true) {
  const score = levelTarget(g)
  const goals = score ? { score, tasksLeft: Math.max(0, taskTarget(g) - g.levelTasks), setup: true } : undefined
  let plan = planTicket(g, seekMatches, goals)
  if (!plan) {
    if (press(g)) plan = planTicket(g, seekMatches, goals)
    if (!plan) return false
  }
  g.lines = [...plan.lines]
  g.locks = plan.locks
  const pump = choosePump(g, (_, p) => p.canPay && g.coins - p.coinFee >= coinCost(g), goals, (_, p) => p.coinFee)
  if (pump >= 0) {
    juiceWheel(g, pump)
    // New baskets, wilds or Kiwi income may change the best ticket.
    const revised = planTicket(g, seekMatches, goals)!
    g.lines = [...revised.lines]
    g.locks = revised.locks
  }
  if (!affordable(g)) throw Error('Planned ticket is unaffordable')
  return true
}

// Compare the offered stake with keeping the balance.
export function juiceGain(g: Game, offer: Offer, chance: number) {
  const quote = betQuote(g, juicePercent(offer))
  if (!quote) return -Infinity
  const bank = g.juice[offer.fruit]
  const left = bank - quote.stake
  const safety = reserve(offer.fruit)
  const utility = (n: number) => Math.log(1 + n) - Math.max(0, 1 - n / safety)
  const expected = chance * utility(left + quote.payout) + (1 - chance) * utility(left)
  return expected - utility(bank)
}

export function chooseStake(g: Game, offer: Offer, chance: number) {
  const percent = juicePercent(offer)
  const q = betQuote(g, percent)
  if (!q || offer.overflow) return 0
  const left = g.coins - q.coinStake
  const coins = chance * Math.log1p(left + q.coinReturn) +
    (1 - chance) * Math.log1p(left) - Math.log1p(g.coins)
  // Compare the cost of replacing a lost tier with the cost saved on a win.
  const value = (tier: number) => !tier ? 0 :
    Math.log1p(tierCost(tier - 1, rulesFor(g)) / (1 + g.juice[offer.fruit])) +
    Math.log1p(pumpCoinFee(g, tier) / (1 + g.coins))
  const loss = q.atRisk ? value(q.atRisk.tier) - value(q.atRisk.tier - 1) : 0
  const gain = sum(q.awards.map(a => value(a.tier + a.gained) - value(a.tier)))
  const gap = Math.max(0, levelTarget(g) - g.levelScore)
  const points = Math.min(gap, q.coinReturn - q.coinStake)
  const urgency = points / Math.max(1, gap) * levelLength / Math.max(1, levelLength - g.levelSpins)
  const expected = coins + juiceGain(g, offer, chance) + chance * (gain + urgency) - (1 - chance) * loss
  return expected > 0 ? percent : 0
}

export function planChallenge(g: Game, offer: Offer) {
  const fresh = betQuote(g, offer.overflow ? 0 : juicePercent(offer))!.chance
  const plan = bestCollectionPlan(g, offer)
  const percent = offer.overflow ? 0 : chooseStake({ ...g, ...plan }, offer, plan.chance)
  return { ...plan, fresh, percent }
}
