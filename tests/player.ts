import {
  RULES,
  LINES,
  activeSymbol,
  affordable,
  betQuote,
  canMimic,
  collectionCounts,
  combinations,
  cost,
  counts,
  juiceWheel,
  kiwiFlavor,
  lockPreview,
  overflowRate,
  press,
  sum,
  tierAt,
  withdrawPreview,
  withdrawWheel,
  type Game,
} from '../src/engine/game'
import { bestCollectionPlan, type Offer } from '../src/engine/legendary'

// Only public frequencies for an unlocked wheel. Never look up its next
// stop or search the seed. A reserve is measured in typical tickets.
const frequency = RULES.strip.map((n) => n / sum(RULES.strip))
const typicalCost = (f: number) => frequency[f] * RULES.cost[f] * 21
const reserve = (f: number) => Math.ceil(4 * typicalCost(f))

// Estimate the value of making a streak in each 3-cell window. Overlaps
// are a heuristic, not independent payouts. A fully held old match won't pay.
// Cache by local lock bits so we only calculate each possibility once.
function matchScores(g: Game, masks: number[]) {
  const match = g.tasks.find((t) => t.kind === 'match')
  return LINES.map((rows) => {
    const scores = new Float64Array(1 << rows.length)
    const fruit = g.wheels.map((w, i) => activeSymbol(w, rows[i]))
    const tiers = g.wheels.map((w, i) => tierAt(w, rows[i]))
    for (const [f, p] of frequency.entries()) {
      const fixed = fruit.map((v, i) => v === f || (v === 3 && canMimic(tiers[i], f)))
      const need = Math.min(1, reserve(f) / (1 + g.juice[f]))
      const value = Math.min(55, RULES.base[f]) * (0.25 + need)
      const task = match?.fruit === f ? match : undefined
      for (const size of task?.goal === 4 ? [3, 4] : [3]) {
        const reward = value + (task?.goal === size ? task.reward * (0.5 + 1 / task.left) : 0)
        const all = (1 << size) - 1
        for (let start = 0; start <= rows.length - size; start++) {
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

function taskScore(g: Game) {
  const used = counts(g)
  const collected = collectionCounts(g)
  let score = 0
  for (const t of g.tasks) {
    if (t.kind === 'match') continue
    const f = t.fruit
    const amount = t.kind === 'include' ? used[f] : collected[f] + t.progress
    const reward = t.reward * (g.juice[f] < reserve(f) ? 1.5 : 1)
    if (amount >= t.goal) score += reward
    else if (t.kind === 'collect' && t.left > 1) score += (reward * collected[f]) / (t.goal - t.progress)
  }
  return score
}

// Evaluate all ten tickets and every legal lock subset together: a Kiwi
// can make an otherwise unaffordable ticket playable before payment.
export function planTicket(g: Game, seekMatches = true) {
  const masks = [0]
  g.wheels.forEach((w, i) => {
    if (w.cooldown) return
    if (seekMatches) masks.push(...masks.map((mask) => mask | (1 << i)))
    // The simpler player only locks for visible, guaranteed income.
    else if (kiwiFlavor(g, [i]).sources.length) masks[0] |= 1 << i
  })
  const scores = seekMatches ? matchScores(g, masks) : null
  const choices = masks.map((mask) => {
    const locks = g.wheels.flatMap((_, i) => (mask & (1 << i) ? [i] : []))
    const { income } = kiwiFlavor(g, locks)
    const bank = g.juice.map((n, f) => n + income[f])
    return { mask, locks, bank, bonus: sum(income) - locks.length * 0.6 }
  })
  let best: { lines: number[]; locks: number[]; score: number } | undefined
  for (const lines of combinations) {
    const bill = cost(g, lines)
    const tasks = taskScore({ ...g, lines })
    const [a, b, c] = lines
    for (const { mask, locks, bank, bonus } of choices) {
      let score = tasks + bonus
      if (scores) score += scores[a][mask] + scores[b][mask] + scores[c][mask]
      for (let f = 0; f < bank.length; f++) {
        const left = bank[f] - bill[f]
        if (left < 0) {
          score = -Infinity
          break
        }
        // Increasing penalty for spending the last few crossings.
        score -= bill[f] + (15 * typicalCost(f)) / (left + 1)
      }
      if (score > (best?.score ?? -Infinity)) best = { lines, locks, score }
    }
  }
  return best
}

// Pump buys an entire wheel. Reject it if even one purchase leaves a
// thin reserve. Prefer useful early powers and crossing an Overflow threshold.
export function choosePump(g: Game) {
  let best = -1,
    score = 0
  for (const i of g.wheels.keys()) {
    const { transfers, ticket, juice } = lockPreview(g, i)
    if (transfers.some((t) => juice[t.fruit] - ticket[t.fruit] < reserve(t.fruit))) continue
    let value = 0
    for (const { fruit: f, gained, amount } of transfers) {
      const power = [1, 1, 2, 4, 6, 2][f]
      value += power * gained - (6 * amount) / g.juice[f]
      value += (overflowRate(g.juice[f]) - overflowRate(juice[f])) / 5
    }
    if (value > score) {
      best = i
      score = value
    }
  }
  return best
}

export function prepareTicket(g: Game, seekMatches = true) {
  let plan = planTicket(g, seekMatches)
  if (!plan) {
    // Try each Drain preview before giving up a life. Only sacrifice a
    // wheel if the returned juice and free crossings actually rescue us.
    let drain = -1
    for (const i of g.wheels.keys()) {
      const { ready, wheel, juice } = withdrawPreview(g, i)
      if (!ready) continue
      const wheels = [...g.wheels]
      wheels[i] = wheel
      const rescued = planTicket({ ...g, wheels, juice }, seekMatches)
      if (rescued && (!plan || rescued.score > plan.score)) {
        plan = rescued
        drain = i
      }
    }
    if (drain >= 0) withdrawWheel(g, drain)
    else if (press(g)) plan = planTicket(g, seekMatches)
    if (!plan) return false
  }
  g.lines = [...plan.lines]
  g.locks = plan.locks
  const pump = choosePump(g)
  if (pump >= 0) {
    juiceWheel(g, pump)
    // New baskets, wilds or Kiwi income may change the best ticket.
    const revised = planTicket(g, seekMatches)!
    g.lines = [...revised.lines]
    g.locks = revised.locks
  }
  if (!affordable(g)) throw Error('Planned ticket is unaffordable')
  return true
}

// Compare the offered stake with keeping the balance.
export function chooseStake(g: Game, offer: Offer, chance: number) {
  const quote = betQuote(g, RULES.stakePercent)
  if (!quote) return 0
  const bank = g.juice[offer.fruit]
  const left = bank - quote.stake
  const safety = reserve(offer.fruit)
  const utility = (n: number) => Math.log(1 + n) - Math.max(0, 1 - n / safety)
  const expected = chance * utility(left + quote.payout) + (1 - chance) * utility(left)
  return expected > utility(bank) ? RULES.stakePercent : 0
}

export function planChallenge(g: Game, offer: Offer) {
  const fresh = betQuote(g, offer.overflow ? 0 : RULES.stakePercent)!.chance
  const plan = bestCollectionPlan(g, offer)
  const percent = offer.overflow ? 0 : chooseStake({ ...g, ...plan }, offer, plan.chance)
  return { ...plan, fresh, percent }
}
