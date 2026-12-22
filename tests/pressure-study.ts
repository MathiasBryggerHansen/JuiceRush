import assert from 'node:assert/strict'
import {
  affordable, baseTicket, coinCost, createGame, createRun, decline, juiceWheel, lockPreview,
  MAX_TIER, overflowRisks, press, slot, spin, stranded, tierCost, withdrawWheel, type Game,
} from '../src/engine/game'
import { levelLength, pending, RULES, rulesFor, ticketFor } from '../src/engine/levels'
import { challenge as makeChallenge } from '../src/engine/legendary'
import { levelOdds, modules, stakesFor, stakePrice, syncOrchard } from '../src/engine/modules'
import { choosePump, juiceGain, planChallenge, planTicket, type LevelGoals } from './player'
import { run, upgrade } from './run-balance.ts'

// All experimental accounting is local to this study. Track fees by physical
// strip position, including off-screen fruit. Free growth earns no new refund.
type Policy = {
  fee: number, refund: number, reserve: number,
  payout: 'none' | 'fixed' | 'juice' | 'half' | 'odds',
  declineAll?: boolean, hard?: boolean,
  measure?: boolean, interval?: number, capacity?: number, shared?: boolean, matchOnly?: boolean, target?: number,
  audit?: boolean, collateral?: 'one' | 'all', premium?: number, waitForValue?: boolean,
  reward?: 'none' | 'fixed' | 'scaled', tierWeight?: number, compareOffers?: boolean, compareRoyal?: boolean,
  freshRoyal?: boolean, royalStake?: number, royalProfit?: number, royalPrize?: number, compareStakes?: boolean,
  dual?: boolean, adapt?: boolean, fixedWeights?: boolean, setup?: boolean,
  scores?: number[], tasks?: number[], noDrain?: boolean,
  moduleReserve?: number, push?: 'behind' | 'always' | 'score' | 'tasks',
  profitScore?: boolean, carry?: number, carryCap?: number,
  reel?: 'coins' | 'score' | 'split',
  chaseUpgrade?: boolean,
  pumpPrice?: 'fixed' | 'wallet' | 'goal' | 'level' | 'curve',
  weighPrice?: boolean,
}
const scoreGoals = [100, 250, 550, 1100, 2200, 4400, 8800, 17600, 35200, 70400]
const taskGoals = [2, 3, 4, 4, 4, 5, 5, 5, 5, 5]
const reelBands = { coins: [], score: [2, 4, 8, 16], split: [2, 8] }
const totalJuice = (values: number[] = []) => values.reduce((a, b) => a + b, 0)
type StudyGame = Game & { heat?: number }
type Plan = ReturnType<typeof lockPreview>
const safe = Number.MAX_SAFE_INTEGER
const feeFor = (tier: number, base: number, scale: number) => Math.round(base * scale * 2 ** (tier - 2))
// Use the same price when quoting a purchase and valuing the tier at risk.
function pumpFee(g: Game, tier: number, policy: Policy) {
  const level = g.cards.length + 1
  if (policy.pumpPrice === 'fixed') return 25 * 3 ** (tier - 1)
  if (policy.pumpPrice === 'wallet') return Math.ceil(g.coins * tier * 3 / 100)
  if (policy.pumpPrice === 'goal') return feeFor(tier, (policy.scores ?? scoreGoals)[level - 1], 0.1)
  if (policy.pumpPrice === 'level') return 15 * level * 3 ** (tier - 1)
  if (policy.pumpPrice === 'curve') return 20 * 2 ** (level - 1) * tier
  return feeFor(tier, ticketFor(level), policy.fee)
}
const stakeFor = (coins: number, level: number) => Math.floor(coins * Math.min(95, 45 + 5 * level) / 100)
function quote(g: StudyGame, i: number, p: Plan, policy: Policy) {
  return p.transfers.map(t => {
    const k = slot(g.wheels[i], t.row)
    const basis = pumpFee(g, p.wheel.tiers[k], policy)
    return { k, basis, fee: Math.round(basis * (policy.premium ?? 1) ** (g.heat ?? 0)) }
  })
}
type Ledger = number[][]
// Snapshot physical copies before rolling so losses never target growth earned
// on the challenge itself. Ties use reel and strip order, consuming no RNG.
function pledged(g: Game, fruit: number, mode: Policy['collateral']) {
  if (!mode) return []
  const copies = g.wheels.flatMap((w, i) => w.strip.flatMap((f, k) =>
    f === fruit && w.tiers[k] > 0 && !w.dry?.[k] ? [{ i, k, tier: w.tiers[k] }] : []))
  return mode === 'one' ? copies.sort((a,b) => b.tier - a.tier).slice(0, 1) : copies
}
function forfeit(g: Game, ledger: Ledger, copies: ReturnType<typeof pledged>) {
  for (const { i, k } of copies) {
    const w = g.wheels[i]
    assert(w.tiers[k] > 0)
    w.tiers[k]--
    // Drop the corresponding fraction of the refundable fee balance.
    ledger[i][k] = Math.floor(ledger[i][k] * w.tiers[k] / (w.tiers[k] + 1))
    if (w.prices) w.prices[k] = 0
  }
  if (copies.length) syncOrchard(g)
}

function rewardSize(mode: Policy['reward'], royal: boolean, chance: number) {
  if (!mode || mode === 'none') return 0
  const fixed = royal ? 2 : 1
  return mode === 'scaled' ? Math.max(fixed, Math.ceil((1 - chance) / chance - 1e-9)) : fixed
}

// Fill the strongest non-maxed copy first and carry any excess to the next.
// Preview before accepting. Recompute after the roll in case Midas grew a copy.
function rewards(g: Game, fruit: number, amount: number) {
  if (!amount) return []
  const copies = g.wheels.flatMap((w, i) => w.strip.flatMap((f, k) =>
    f === fruit && w.tiers[k] < MAX_TIER && !w.dry?.[k] ? [{ i, k, tier: w.tiers[k] }] : []))
  const result = []
  for (const copy of copies.sort((a, b) => b.tier - a.tier)) {
    const gained = Math.min(amount, MAX_TIER - copy.tier)
    result.push({ ...copy, gained })
    amount -= gained
    if (!amount) break
  }
  return result
}

function award(g: Game, fruit: number, amount: number) {
  let actual = 0
  for (const { i, k, tier, gained } of rewards(g, fruit, amount)) {
    const w = g.wheels[i]
    // Same sale basis as engine free growth. No new refundable investment.
    if (tier) {
      w.prices ??= w.strip.map(() => 0)
      w.prices[k] ||= tierCost(tier - 1)
    } else {
      w.sold ??= w.strip.map(() => false)
      w.sold[k] = true
    }
    w.tiers[k] += gained
    actual += gained
  }
  if (actual) syncOrchard(g)
  return actual
}

// Value a tier by the difference in replacement costs, relative to available
// resources. Use the same pre-roll reference balances for both outcomes.
function upgradeGain(g: Game, fruit: number, chance: number, policy: Policy,
  risk: ReturnType<typeof pledged>, prize: number) {
  const value = (tier: number) => !tier ? 0 :
    Math.log1p(tierCost(tier - 1, rulesFor(g)) / (1 + g.juice[fruit])) +
    Math.log1p(pumpFee(g, tier, policy) / (1 + g.coins))
  const loss = risk.reduce((s, t) => s + value(t.tier) - value(t.tier - 1), 0)
  const win = rewards(g, fruit, prize).reduce((s, t) => s + value(t.tier + t.gained) - value(t.tier), 0)
  return chance * win - (1 - chance) * loss
}
const offerStats = () => ({ seen: 0, accepted: 0, won: 0, lost: 0, gained: 0, exposed: 0,
  skippedForRisk: 0, takenForReward: 0, unpriced: 0, chanceSum: 0 })
function buy(g: Game, i: number, ledger: Ledger, policy: Policy) {
  const items = quote(g, i, lockPreview(g, i), policy)
  const cost = items.reduce((s, t) => s + t.fee, 0)
  if (!items.length || cost > g.coins) return false
  assert.equal(juiceWheel(g, i).length, items.length)
  g.coins -= cost
  for (const { k, basis } of items) ledger[i][k] += basis
  return true
}
function sell(g: Game, i: number, ledger: Ledger, policy: Policy) {
  for (const transfer of withdrawWheel(g, i)) {
    const k = slot(g.wheels[i], transfer.row)
    g.coins = Math.min(safe, g.coins + Math.floor(ledger[i][k] * policy.refund))
    ledger[i][k] = 0
  }
}
function recover(g: Game, ledger: Ledger, policy: Policy, ready: boolean) {
  if (policy.noDrain) return press(g)
  // Mirror the original direct-sale, Pump-and-sell, then Press order. Test each
  // legal sale before spending a life, including the actual purchase fee.
  for (const invest of (ready ? [false, true] : [false])) for (const i of g.wheels.keys()) {
    const board = structuredClone(g), copy = structuredClone(ledger)
    if (invest && !buy(board, i, copy, policy)) continue
    sell(board, i, copy, policy)
    if (stranded(board)) continue
    if (invest) assert(buy(g, i, ledger, policy))
    sell(g, i, ledger, policy)
    return true
  }
  return press(g)
}
function plan(g: Game, goals?: LevelGoals) {
  const p = planTicket(g, true, goals)!
  g.lines = [...p.lines]
  g.locks = p.locks
}
function multiplier(kind: Policy['payout'], juice: number, bestChance: number) {
  if (kind === 'odds') return 1 / bestChance
  if (kind === 'juice') return juice
  if (kind === 'half') return 1 + (juice - 1) / 2
  return 1.5
}

export function simulate(seed: number, policy: Policy) {
  const g: StudyGame = createRun(seed)
  if (policy.hard) g.hard = true
  const ledger = g.wheels.map(w => w.strip.map(() => 0))
  const rows = []
  const capacity = g.juice.map(() => 1)
  if (policy.capacity) Object.assign(g, { studyCapacity: capacity })
  if (policy.target) Object.assign(g, { studyTarget: policy.target })
  if (policy.freshRoyal) Object.assign(g, { studyFreshRoyal: true, studyRoyalStake: policy.royalStake })
  let nextPump = 0, lastPump = -10
  let surplus = 0
  for (let level = 1; level <= 10; level++) {
    const scoreGoal = (policy.scores ?? scoreGoals)[level - 1]
    const taskGoal = (policy.tasks ?? taskGoals)[level - 1]
    const carried = Math.min(Math.floor(surplus * (policy.carry ?? 0)),
      policy.carryCap === undefined ? safe : Math.floor(scoreGoal * policy.carryCap))
    let profitPoints = 0, matchPoints = 0
    if (policy.profitScore) {
      assert.equal(g.levelScore, 0)
      g.levelScore = carried
    }
    const startTasks = g.stats.completed
    if (policy.dual) Object.assign(g, { studyGoals: { score: scoreGoal, requiredTotal: startTasks + taskGoal } })
    const base = baseTicket(g)
    let pumps = 0, spent = 0, blocked = 0, forced = 0, lost = 0, offers = 0, accepted = 0
    let settled = 0
    let afterLoss = 0, strandedAfter = 0, blockedAfter = 0, repeated = 0, lossesInRow = 0
    let lastLoss = false, nearLoss = false, capped = false, drains = 0
    const initialPresses = g.stats.presses
    const flow = { initial: totalJuice(g.juice), flavor: 0, collected: 0, prizes: 0, spent: 0,
      overflowNet: 0, optionalNet: 0, bonuses: 0, certain: 0, several: 0, final: 0 }
    let available = 0, canGainTwo = 0, canGainThree = 0, gainTwo = 0, gainThree = 0, tiers = 0, tasks = 0
    let forfeited = 0, lostTiersOnOverflow = 0, fruitTiersAtRisk = 0, consecutive = 0, early = 0
    const decisions = { legendary: offerStats(), royal: offerStats() }
    let freshRoyalOffers = 0, freshRoyalTaken = 0
    const royalChoices = { standard: 0, protect: 0, cap70: 0, cap60: 0, half: 0, halfProtect: 0, halfTriple: 0 }
    const sameOffers = { legendary: [0, 0, 0], royal: [0, 0, 0, 0, 0] }
    const royalPayouts = { base: 0, coins2: 0, juice2: 0, both2: 0, both3: 0, both4: 0, coins4: 0 }
    while (g.levelSpins < levelLength) {
      const turn = (level - 1) * levelLength + g.levelSpins
      const ready = turn >= nextPump
      if (lastLoss) afterLoss++
      if (stranded(g)) {
        if (lastLoss) strandedAfter++
        if (!recover(g, ledger, policy, ready)) break
        if (g.withdrawn) drains++
        if (g.pours.length) nextPump = turn + (policy.interval ?? 1)
      }
      const goals = policy.fixedWeights ? { score: scoreGoal, tasksLeft: taskGoal, fixedWeights: true } :
        policy.adapt ? { score: scoreGoal, tasksLeft: Math.max(0, taskGoal - tasks), setup: policy.setup } : undefined
      plan(g, goals)
      if (ready && !g.pours.length) {
        let wanted = false, affordablePump = false
        const remainingCoins = (index: number, p: Plan) => {
          const cost = quote(g, index, p, policy).reduce((s, t) => s + t.fee, 0)
          const wheels = [...g.wheels]
          wheels[index] = p.wheel
          const remaining = g.coins - cost - coinCost({ ...g, wheels })
          return { cost, remaining }
        }
        if (policy.measure) {
          let best = 0
          for (const index of g.wheels.keys()) {
            const p = lockPreview(g, index)
            const gain = p.transfers.reduce((s, t) => s + t.gained, 0)
            if (gain > best && remainingCoins(index, p).remaining >= 0) best = gain
          }
          if (best) available++
          if (best >= 2) canGainTwo++
          if (best >= 3) canGainThree++
        }
        const i = choosePump(g, (index, p) => {
          wanted = true
          const { remaining, cost } = remainingCoins(index, p)
          if (remaining >= 0) affordablePump = true
          // A rushed purchase needs extra tiers to justify its premium.
          if (policy.waitForValue && g.heat && p.transfers.reduce((n, t) => n + t.gained, 0) < 2 + 2 * g.heat) return false
          return remaining >= (cost ? policy.reserve * base : 0)
        }, goals, policy.weighPrice ? (index, p) => remainingCoins(index, p).cost : undefined)
        if (i >= 0) {
          const wallet = g.coins
          assert(buy(g, i, ledger, policy))
          nextPump = turn + (policy.interval ?? 1)
          if (turn - lastPump === 1) consecutive++
          if (turn - lastPump < 4) early++
          lastPump = turn
          const gain = g.pours.reduce((s, t) => s + t.gained, 0)
          tiers += gain
          if (gain >= 2) gainTwo++
          if (gain >= 3) gainThree++
          pumps++
          spent += wallet - g.coins
          plan(g, goals)
        } else if (wanted && !affordablePump) {
          blocked++
          if (lastLoss) blockedAfter++
        }
      }
      assert(affordable(g))
      if (policy.premium) g.heat = Math.max(0, (g.heat ?? 0) + (g.pours.length ? 3 : -1))
      if (policy.audit) {
        const risks = overflowRisks(g).risks
        if (risks.some(t => t.rate === 100)) flow.certain++
        if (risks.length > 1) flow.several++
      }
      const result = spin(g)!
      if (policy.profitScore && !result.free) matchPoints += result.hits.reduce((n, hit) => n + hit.paid, 0)
      if (policy.audit) {
        flow.spent += totalJuice(result.absorbed)
        flow.collected += totalJuice(result.collected)
        flow.flavor += totalJuice(result.flavor)
        flow.prizes += result.total - totalJuice(result.flavor) - totalJuice(result.collected)
      }
      tasks += result.completed.length
      if (policy.capacity) for (const t of result.completed) {
        if (policy.matchOnly && t.kind !== 'match') continue
        capacity[t.fruit] += policy.capacity
        if (policy.shared) for (const [f, n] of (t.bonus ?? []).entries()) if (n) capacity[f] += policy.capacity
      }
      const o = result.offer
      if (lastLoss && o?.overflow) repeated++
      nearLoss = lastLoss
      lastLoss = false
      if (!o) continue
      if (o.royal) {
        assert(!o.overflow && o.fruit === 5 && (o.tier > 0 || policy.freshRoyal))
        if (!o.tier) freshRoyalOffers++
        // The half-profit coin rule automatically applies the same scaling.
        if (policy.royalProfit) o.multiplier = 1 + policy.royalProfit * (o.multiplier - 1)
      }
      const p = planChallenge(g, o)
      const stake = policy.payout === 'none' ? 0 : o.royal && policy.royalStake
        ? Math.floor(g.coins * policy.royalStake / 100) : stakeFor(g.coins, level)
      const rate = multiplier(policy.payout, o.multiplier, p.chance)
      const returned = Math.round(stake * rate)
      const collateral = pledged(g, o.fruit, policy.collateral)
      const stats = decisions[o.royal ? 'royal' : 'legendary']
      const prize = o.overflow ? 0 : o.royal && policy.royalPrize ? policy.royalPrize :
        rewardSize(policy.reward, !!o.royal, p.chance)
      if (o.overflow) forced++
      else {
        offers++
        // Historical baseline tests juice and wallet separately. The new
        // strategy can trade a decline in one resource for a gain in another.
        const left = g.coins - stake
        const gain = p.chance * Math.log1p(left + returned) +
          (1 - p.chance) * Math.log1p(left) - Math.log1p(g.coins)
        let take = !!p.percent && (!stake || gain > 0)
        if (policy.tierWeight !== undefined) {
          stats.seen++
          const resources = gain + juiceGain({ ...g, lines: p.lines, locks: p.locks }, o, p.chance)
          const weight = policy.tierWeight
          const downside = upgradeGain(g, o.fruit, p.chance, policy, collateral, 0)
          const both = prize ? upgradeGain(g, o.fruit, p.chance, policy, collateral, prize) : downside
          if (policy.compareStakes && o.royal) {
            // Same roll and same +3 tiers. A lower stake reduces the gross
            // return too. Keep the earlier coin percentage if already lower.
            const accept = (limit = 100, protect = false, profit = 1) => {
              const coins = Math.min(stakeFor(g.coins, level), Math.floor(g.coins * limit / 100))
              const offer = { ...o, multiplier: 1 + profit * (o.multiplier - 1) }
              const board = { ...g, lines: p.lines, locks: p.locks, last: { ...result, offer },
                studyRoyalStake: Math.min(RULES.stakePercent, limit) }
              const wallet = g.coins - coins
              const payout = Math.round(coins * multiplier(policy.payout, offer.multiplier, p.chance))
              const coinGain = p.chance * Math.log1p(wallet + payout) +
                (1 - p.chance) * Math.log1p(wallet) - Math.log1p(g.coins)
              const tierGain = protect ? both - downside : both
              return Number(coinGain + juiceGain(board, offer, p.chance) + weight * tierGain > 0)
            }
            royalChoices.standard += accept()
            royalChoices.protect += accept(100, true)
            royalChoices.cap70 += accept(70)
            royalChoices.cap60 += accept(60)
            royalChoices.half += accept(50)
            royalChoices.halfProtect += accept(50, true)
            royalChoices.halfTriple += accept(50, false, 3)
          }
          if (policy.compareOffers) {
            // Reprice the same visible offer, playing only the fixed reward.
            const counts = o.royal ? sameOffers.royal : sameOffers.legendary
            const amounts = [0, prize, rewardSize('scaled', !!o.royal, p.chance), 3, 4]
            counts.forEach((_, j) => {
              const v = upgradeGain(g, o.fruit, p.chance, policy, collateral, amounts[j])
              if (resources + weight * v > 0) counts[j]++
            })
            if (o.royal && policy.compareRoyal) {
              // Keep the recommended +3 tiers and the loss unchanged. Only
              // scale the profits above the two returned stakes on a win.
              const tiers = weight * upgradeGain(g, o.fruit, p.chance, policy, collateral, 3)
              const accept = (coins: number, juice: number) => {
                const payout = Math.round(stake * (1 + coins * (rate - 1)))
                const coinDelta = p.chance * (Math.log1p(left + payout) - Math.log1p(left + returned))
                const offer = { ...o, multiplier: 1 + juice * (o.multiplier - 1) }
                const board = { ...g, lines: p.lines, locks: p.locks, last: { ...result, offer } }
                return Number(gain + coinDelta + juiceGain(board, offer, p.chance) + tiers > 0)
              }
              royalPayouts.base += accept(1, 1)
              royalPayouts.coins2 += accept(2, 1)
              royalPayouts.juice2 += accept(1, 2)
              royalPayouts.both2 += accept(2, 2)
              royalPayouts.both3 += accept(3, 3)
              royalPayouts.both4 += accept(4, 4)
              royalPayouts.coins4 += accept(4, 1)
              assert.equal(royalPayouts.base, sameOffers.royal[3])
            }
          }
          if (resources > 0) stats.unpriced++
          take = resources + weight * both > 0
          if (resources + weight * (both - downside) > 0 && !take) stats.skippedForRisk++
          if (resources + weight * downside <= 0 && take) stats.takenForReward++
        } else stats.seen++
        if (policy.push === 'always') take = true
        else if (policy.push) {
          const free = level === 1 ? 3 : 0
          const elapsed = (g.levelSpins - free) / (levelLength - free)
          const behindScore = g.levelScore < scoreGoal * elapsed
          const behindTasks = tasks < taskGoal * elapsed
          if (policy.push !== 'tasks' && behindScore) take = true
          if (policy.push !== 'score' && behindTasks) take = true
        }
        if (policy.chaseUpgrade && policy.reel && level < 10 && p.chance >= 0.5) {
          const next = reelBands[policy.reel].find(x => x * scoreGoal > g.levelScore)
          if (next && g.levelScore + returned - stake >= next * scoreGoal) take = true
        }
        if (policy.declineAll || !take) {
          assert(decline(g))
          continue
        }
        stats.accepted++
        if (o.royal && !o.tier) freshRoyalTaken++
        stats.chanceSum += p.chance
        if (collateral.length) stats.exposed++
        accepted++
      }
      g.lines = p.lines
      g.locks = p.locks
      const score = g.levelScore
      const coinsBefore = g.coins
      g.coins -= stake
      const juiceBefore = g.juice[o.fruit]
      fruitTiersAtRisk += collateral.length
      const roll = spin(g, o.overflow ? undefined : RULES.stakePercent)!
      const challenge = roll.gamble!
      if (o.royal && policy.royalStake) {
        assert.equal(challenge.stake, Math.floor(juiceBefore * policy.royalStake / 100))
        assert.equal(stake, Math.floor(coinsBefore * policy.royalStake / 100))
      }
      if (!o.overflow) {
        if (challenge.won) {
          stats.won++
          stats.gained += award(g, o.fruit, prize)
        } else stats.lost += collateral.length
      }
      if (!challenge.won && collateral.length) {
        forfeit(g, ledger, collateral)
        forfeited += collateral.length
        if (o.overflow) lostTiersOnOverflow += collateral.length
      }
      if (policy.audit) {
        flow.flavor += totalJuice(roll.flavor)
        flow.bonuses += totalJuice(challenge.bonus)
        flow[o.overflow ? 'overflowNet' : 'optionalNet'] += challenge.payout - challenge.stake
      }
      assert.equal(score, g.levelScore)
      if (policy.profitScore && challenge.won && !o.overflow) {
        const profit = Math.max(0, returned - stake)
        profitPoints += profit
        g.levelScore = Math.min(safe, score + profit)
      }
      if (challenge.won) g.coins = Math.min(safe, g.coins + returned)
      else if (o.overflow) {
        lost++
        lastLoss = true
        if (nearLoss) lossesInRow++
      }
      assert(Number.isSafeInteger(g.coins) && g.coins >= 0)
      if (policy.dual) {
        // Check the whole wallet independently, including match coins on a losing gamble.
        const percent = o.royal ? 50 : 50 + 5 * (level - 1)
        const risk = Math.floor(coinsBefore * percent / 100)
        const credit = challenge.won ? Math.round(risk * (1 + o.multiplier) / 2) : 0
        assert.equal(stake, risk)
        if (policy.profitScore) assert.equal(g.levelScore, Math.min(safe, score + (o.overflow ? 0 : Math.max(0, credit - risk))))
        assert.equal(g.coins, Math.min(safe, coinsBefore - risk + roll.coinWin! + credit))
        settled++
      }
      if (g.coins === safe) capped = true
    }
    const clear = pending(g)
    if (policy.profitScore) {
      assert.equal(g.levelScore, Math.min(safe, carried + matchPoints + profitPoints))
      surplus = clear ? g.levelScore - scoreGoal : 0
    }
    if (policy.dual) {
      assert.equal(settled, forced + accepted)
      assert.equal(tasks, g.stats.completed - startTasks)
      assert.equal(clear, g.levelSpins === levelLength && g.levelScore >= scoreGoal && tasks >= taskGoal)
    }
    if (policy.audit) {
      flow.final = totalJuice(g.juice)
      assert.equal(flow.final, flow.initial + flow.flavor + flow.collected + flow.prizes +
        flow.overflowNet + flow.optionalNet + flow.bonuses - flow.spent)
    }
    const stakes = stakesFor(g)
    const next = baseTicket({ ...g, cards: [...g.cards, []] })
    const maxPaid = policy.reel === 'score' ? 0 : policy.reel === 'split' ? 2 : 4
    const choice = Math.max(0, stakes.findLastIndex((s,i) => i <= maxPaid && stakePrice(g, s) + (policy.moduleReserve ?? 5) * next <= g.coins))
    const reel = policy.reel && clear && level < 10
      ? { steps: 0, rank: -1, installed: -1, odds: [] as number[] } : undefined
    rows.push({ clear, coins: g.coins, score: g.levelScore, spins: g.levelSpins, choice, pumps, spent,
      ...(reel ? { reel } : {}),
      ...(policy.dual ? { scoreGoal, taskGoal } : {}),
      ...(policy.profitScore ? { carried, matchPoints, profitPoints } : {}),
      blocked, forced, lost, offers, accepted, afterLoss, strandedAfter, blockedAfter, repeated,
      lossesInRow, capped, drains, presses: g.stats.presses - initialPresses,
      ...(policy.audit ? { flow } : {}),
      ...(policy.reward ? { decisions } : {}),
      ...(policy.royalPrize ? { freshRoyalOffers, freshRoyalTaken } : {}),
      ...(policy.compareStakes ? { royalChoices } : {}),
      ...(policy.compareOffers ? { sameOffers } : {}),
      ...(policy.compareRoyal ? { royalPayouts } : {}),
      ...(policy.measure ? { consecutive, early } : {}),
      ...(policy.collateral ? { forfeited, lostTiersOnOverflow, fruitTiersAtRisk } : {}),
      ...(policy.measure ? { available, canGainTwo, canGainThree, gainTwo, gainThree, tiers, tasks, capacity: [...capacity] } : {}) })
    if (!clear || level === 10) break
    if (reel) {
      // Score earns free steps on the existing five-step odds table. The
      // temporary credit is consumed by spinLevel, just like Piggy Bank credit.
      const bands = reelBands[policy.reel!]
      reel.steps = choice + bands.filter(x => g.levelScore >= x * scoreGoal).length
      const effective = stakes[reel.steps]
      const cost = stakePrice(g, stakes[choice])
      const wallet = g.coins
      reel.odds = levelOdds(g, effective)
      g.credit = effective - cost
      const { rank, id } = upgrade(g, effective, true)
      assert.equal(g.coins, wallet - cost)
      assert(reel.odds[rank] > 0)
      reel.rank = rank
      reel.installed = modules[id][0]
    } else upgrade(g, stakes[choice], true)
  }
  return rows
}

// Run only with the in-memory Royal study patch enabled.
export function checkRoyalStudy() {
  const g = createGame(12)
  assert(!makeChallenge(g, 5, 0, () => 0)?.royal)
  Object.assign(g, { studyFreshRoyal: true, studyRoyalStake: 50 })
  const offer = makeChallenge(g, 5, 0, () => 0)!
  assert(offer.royal && offer.multiplier === 8 && offer.difficulty! < 0.45)
  assert(!makeChallenge(g, 5, 0, () => 0, true)?.royal)
  assert(!makeChallenge(g, 4, 0, () => 0)?.royal)
}

export function check() {
  assert.deepEqual([1, 2, 3, 4, 5].map(t => feeFor(t, 21, 1)), [11, 21, 42, 84, 168])
  assert.deepEqual([1, 5, 10].map(l => stakeFor(1000, l)), [500, 700, 950])
  const g = createRun(1)
  const ledger = g.wheels.map(w => w.strip.map(() => 0))
  const policy: Policy = { fee: 1, refund: 0.5, reserve: 0, payout: 'none' }
  const tiers = [1, 2, 3, 4, 5]
  assert.deepEqual(tiers.map(t => pumpFee(g, t, { ...policy, pumpPrice: 'fixed' })), [25, 75, 225, 675, 2025])
  assert.deepEqual(tiers.map(t => pumpFee(g, t, { ...policy, pumpPrice: 'wallet' })), [8, 16, 24, 32, 39])
  assert.deepEqual(tiers.map(t => pumpFee(g, t, { ...policy, pumpPrice: 'goal', scores: [300] })), [15, 30, 60, 120, 240])
  assert(buy(g, 0, ledger, policy))
  assert.equal(g.coins, 260 - 33)
  const control = structuredClone(g)
  withdrawWheel(control, 0)
  sell(g, 0, ledger, policy)
  assert.equal(g.coins, control.coins + 15)
  assert.equal(ledger[0].reduce((a,b) => a+b), 0)
  const test = createRun(3)
  const costs = test.wheels.map(w => w.strip.map(() => 0))
  const first = test.wheels[0].strip.indexOf(0), second = test.wheels[1].strip.indexOf(0)
  test.wheels[0].tiers[first] = 4
  test.wheels[1].tiers[second] = 2
  costs[0][first] = 80
  assert.deepEqual(pledged(test, 0, 'one'), [{ i: 0, k: first, tier: 4 }])
  forfeit(test, costs, pledged(test, 0, 'one'))
  assert.equal(test.wheels[0].tiers[first], 3)
  assert.equal(test.wheels[1].tiers[second], 2)
  assert.equal(costs[0][first], 60)
  assert.equal(pledged(test, 1, 'all').length, 0)
  forfeit(test, costs, pledged(test, 0, 'all'))
  assert.equal(test.wheels[0].tiers[first], 2)
  assert.equal(test.wheels[1].tiers[second], 1)
  assert.equal(rewardSize('scaled', false, 0.25), 3)
  assert.equal(rewardSize('scaled', true, 0.4), 2)
  assert.equal(rewardSize('fixed', false, 0.25), 1)
  assert.equal(rewardSize('fixed', true, 0.25), 2)
  const risk = pledged(test, 0, 'one')
  assert(upgradeGain(test, 0, 0.5, policy, risk, 0) < 0)
  assert(upgradeGain(test, 0, 0.95, policy, risk, 1) > 0)
  assert.equal(award(test, 0, 4), 4)
  assert.equal(test.wheels[0].tiers[first], MAX_TIER)
  assert.equal(test.wheels[1].tiers[second], 2)
  assert.equal(costs[0][first], 40)
  for (const w of test.wheels) w.tiers.fill(MAX_TIER)
  assert.equal(award(test, 0, 2), 0)
  assert(upgradeGain(test, 0, 0.9, policy, pledged(test, 0, 'one'), 2) < 0)
  for (const seed of [1, 5]) {
    const actual = simulate(seed, { ...policy, fee: 0 })
    const expected = run(seed, 'ranked')
    assert.deepEqual(actual.map(r => [r.clear, r.coins, r.score]),
      expected.map(r => [r.clear, r.coins, r.matches]))
  }
}
