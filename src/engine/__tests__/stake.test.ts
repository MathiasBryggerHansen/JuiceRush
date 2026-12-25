import { describe, expect, it } from 'vitest'
import {
  affordable,
  betQuote,
  combinations,
  challengeBonus,
  collectionCounts,
  counts,
  createGame,
  decline,
  empty,
  hold,
  juiceWheel,
  overflowRisks,
  overflowRate,
  press,
  LINES,
  lockPreview,
  spin,
  symbol,
  toggleLine,
  type Game,
} from '../game'
import {
  bestCollectionPlan,
  challenge,
  collectionChance,
  collectionGoals,
  makeOffer,
  triggerRates,
} from '../legendary'
import { syncOrchard } from '../modules'
import { restore, serialize } from '../save'

function offered(seed = 21) {
  const g = createGame(seed)
  const r = spin(g)!
  expect(r.offer).toBeDefined()
  return g
}

function fullBaskets(seed: number) {
  const g = createGame(seed)
  const tree = g.wheels[0]
  tree.module = 'orchard'
  tree.focus = 2
  tree.tiers[tree.strip.indexOf(2)] = 5
  syncOrchard(g)
  return g
}

describe('legendary collection', () => {
  it('unlocks on a paid, unupgraded match, at most once per fruit, with larger chances for longer runs', () => {
    const g = offered()
    const hit = g.last!.hits.find((h) => h.paid > 0)!
    expect(g.last!.offer!.tier).toBe(0)
    const orange = { ...hit, fruit: 1, length: 3 }
    let tries = 0
    expect(
      makeOffer(g, [orange, orange], [], () => {
        tries++
        return 4
      }),
    ).toBeUndefined()
    expect(tries).toBe(1)
    expect(makeOffer(g, [{ ...orange, paid: 0, blocked: true }], [], () => 0)).toBeUndefined()
    const roll = (n: number) => (n === 100 ? 4 : 1)
    const longer = { ...orange, length: 4 }
    const base = makeOffer(g, [orange, longer], [], roll)!
    expect(base.fruit).toBe(1)
    expect(makeOffer(g, [{ ...longer, tier: 3 }], [], roll)!.multiplier).toBe(base.multiplier + 1.5)
  })
  it('adds the matching tank’s full Overflow rate, respecting level thresholds and the 100% cap', () => {
    const g = createGame(1)
    g.juice[1] = 500
    g.juice[5] = 2000
    const { risks } = overflowRisks(g)
    expect(triggerRates(1, risks).rates).toEqual([16, 20, 28, 44, 100])
    expect(triggerRates(5, risks).rates).toEqual([85, 100, 100, 100, 100])
    expect(triggerRates(0, risks).boost).toBe(0)
    g.cards = [['calm', 'Lemon']]
    expect(triggerRates(1, overflowRisks(g).risks).boost).toBe(0)
    g.juice[1] = 560
    expect(triggerRates(1, overflowRisks(g).risks).boost).toBe(4)
  })
  it('uses the pre-spin tank for a paid match and gives forced Overflow priority', () => {
    // Same three Oranges and one at-risk tank on every spin.
    function play(fruit: number, balance: number) {
      const g = createGame(219)
      g.juice[fruit] = balance
      const result = spin(g)!
      expect(result.hits[0]).toMatchObject({ fruit: 1, length: 3 })
      return g
    }
    const below = play(1, 499)
    expect(below.juice[1]).toBeGreaterThan(500)
    expect(below.last!.offer).toBeUndefined()
    expect(play(2, 500).last!.offer).toBeUndefined()
    const boosted = play(1, 500)
    expect(boosted.last!.offer?.fruit).toBe(1)
    expect(boosted.last!.offer?.overflow).toBeUndefined()
    const forced = play(2, 5000)
    expect(forced.last!.offer).toMatchObject({ fruit: 2, overflow: 4962 })
    expect(spin(forced)!.offer).toBeUndefined()
  })
  it('preserves a banked win when declining or playing an ordinary spin', () => {
    const g = offered()
    const resumed = restore(serialize(g))!
    const balances = [...g.juice]
    const rng = g.rng
    expect(decline(g)).toBe(true)
    expect(decline(g)).toBe(false)
    expect(g.juice).toEqual(balances)
    expect(spin(g, 80)).toBeNull()
    expect(g.rng).toBe(rng)
    expect(spin(resumed)).toEqual(spin(g))
    expect(resumed).toEqual(g)
  })
  it.each([25, 50])('rejects a %i percent bet and reopens old partial offers without raising the stake', (percent) => {
    const g = offered()
    const start = serialize(g)
    expect(betQuote(g, percent)).toBeNull()
    expect(spin(g, percent)).toBeNull()
    expect(serialize(g)).toBe(start)
    const bank = g.juice[g.last!.offer!.fruit]
    expect(restore(serialize({ ...g, wager: { percent, bank } }))).toEqual(g)
  })
  it('reduces pending full-tank bets on reload without staking later deposits', () => {
    const g = offered()
    const fruit = g.last!.offer!.fruit
    g.wager = { percent: 100, bank: 75 }
    g.juice[fruit] = 90
    const saved = restore(serialize(g))!
    expect(saved.wager).toEqual({ percent: 80, bank: 75 })
    expect(betQuote(saved, 80)?.stake).toBe(60)
    expect(restore(serialize(saved))).toEqual(saved)
  })
  it('commits 80% of the winning tank rounded down on the next roll', () => {
    const g = offered()
    const o = g.last!.offer!
    const start = serialize(g)
    const quote = betQuote(g, 80)!
    expect(g.juice[o.fruit]).toBe(46)
    expect(quote).toMatchObject({ stake: 36, payout: 72 })
    expect(serialize(g)).toBe(start)
    const prior = [...g.juice]
    const tasks = structuredClone(g.tasks)
    const r = spin(g, 80)!
    expect(r.cost).toEqual(empty())
    expect(r.offer).toBeUndefined()
    expect(r.gamble).toMatchObject({ stake: quote.stake, won: false, payout: 0 })
    expect(r.gamble?.bonus).toBeUndefined()
    expect(g.juice).toEqual(prior.map((n, f) => n - (f === o.fruit ? quote.stake : 0) + r.rewards[f]))
    expect(g.tasks).toEqual(tasks)
    expect(g.stats.spins).toBe(2)
    expect(spin(g, 80)).toBeNull()
    expect(restore(serialize(g))).toEqual(g)
  })
  it('closes an unaccepted offer if Pump leaves too little for a whole juice stake', () => {
    const g = offered(52)
    const fruit = g.last!.offer!.fruit
    g.juice[fruit] = 26
    g.lines = []
    juiceWheel(g, 1)
    expect(g.juice[fruit]).toBe(1)
    expect(g.last!.offer).toBeUndefined()
    expect(restore(serialize(g))).toEqual(g)
  })
  it('reserves only the quoted 80% while pumping with no paylines selected', () => {
    const g = offered(52)
    const fruit = g.last!.offer!.fruit
    g.lines = []
    g.wheels[1].stop = g.wheels[1].strip.indexOf(fruit)
    hold(g, 1)
    g.juice[fruit]=140
    const bank = g.juice[fruit]
    const plan = lockPreview(g, 1, 80)
    expect(plan.ticket[fruit]).toBe(112)
    expect(plan.transfers.find((t) => t.fruit === fruit)?.amount).toBe(25)
    expect(juiceWheel(g, 1, 80)).toEqual(plan.transfers)
    expect(g.juice[fruit]).toBe(bank - 25)
    expect(g.wager).toEqual({ percent: 80, bank })
    expect(spin(g, 80)).toBeNull()
    expect(restore(serialize(g))).toEqual(g)
  })
  it('settles from landed fruit including locks, pays matches separately and saves the outcome', () => {
    const g = offered(21)
    hold(g, 1)
    const old = counts(g)
    const prior = structuredClone(g)
    const quote = betQuote(g, 80)!
    const preview = lockPreview(g, 1, 80)
    expect(juiceWheel(g, 1, 80)).toEqual(preview.transfers)
    const upgraded = betQuote(g, 80)!
    expect(upgraded).toMatchObject({ stake: quote.stake, payout: quote.payout })
    expect(upgraded.chance).toBeGreaterThan(quote.chance)
    const saved = restore(serialize(g))!
    const result = spin(g, 80)!
    const b = result.gamble!
    expect(b.collected).toEqual(collectionCounts(g))
    expect(b.collected).not.toEqual(old)
    expect(b.won).toBe(true)
    expect(result.total).toBeGreaterThan(b.payout)
    expect(b.payout).toBe(quote.payout)
    expect(b.bonus).toEqual(challengeBonus(g,b,b.stake,preview.juice))
    expect(b.bonus!.filter(Boolean)).toEqual([10+Math.round(b.stake/4)])
    expect(result.refill).toBeUndefined()
    expect(g.juice).toEqual(
      preview.juice.map((n, f) => n - (f === b.fruit ? quote.stake : 0) + result.rewards[f]),
    )
    expect(g.wheels[1].stop).toBe(prior.wheels[1].stop)
    expect(g.wheels[1].cooldown).toBe(true)
    expect(spin(saved, 80)).toEqual(result)
    toggleLine(g, 1)
    expect(b.lines).toEqual([0, 1, 2])
    expect(restore(serialize(g))).toEqual(g)
    b.payout++
    expect(restore(serialize(g))).toBeNull()
  })
  it('rejects invalid stakes, missing lines and impossible selections without consuming the offer', () => {
    const g = offered()
    for (const n of [0, -1, 10, 75, 100, NaN]) expect(spin(g, n)).toBeNull()
    toggleLine(g, 0)
    expect(spin(g, 80)).toBeNull()
    toggleLine(g, 0)
    g.wheels.forEach((_, i) => hold(g, i))
    expect(betQuote(g, 80)!.chance).toBe(0)
    const before = serialize(g)
    expect(spin(g, 80)).toBeNull()
    expect(serialize(g)).toBe(before)
    g.last!.offer!.goal = 45
    expect(restore(serialize(g))).toBeNull()
  })
  it('counts a locked crossing three times and agrees with enumeration of all remaining stops', () => {
    const g = createGame(22)
    g.lines = [1, 3, 4]
    g.locks = [1, 2, 3, 4, 5]
    expect(symbol(g.wheels[1], 1)).toBe(5)
    expect(LINES[1][1]).toBe(LINES[3][1])
    const offer = { fruit: 5, other: 0, goal: 3, otherGoal: 3, multiplier: 2, tier: 0 }
    const chance = collectionChance(g, offer)
    expect(chance).toBeGreaterThan(0)
    expect(chance).toBeLessThan(1)
    let wins = 0
    for (let i = 0; i < 15; i++)
      for (let j = 0; j < 15; j++) {
        g.wheels[0].stop = i
        g.wheels[6].stop = j
        const c = counts(g)
        expect(c[5]).toBeGreaterThanOrEqual(3)
        if (c[0] >= offer.otherGoal) wins++
      }
    expect(chance).toBeCloseTo(wins / 225, 10)
  })
  it('counts both targets in a basket, even beyond 21 total, and restores the receipt', () => {
    const g = offered()
    g.lines = [1, 3, 4]
    g.locks = [0, 1, 2, 3, 4, 5]
    for (const w of g.wheels) {
      w.stop = 0
      w.strip.fill(2)
      w.tiers.fill(0)
    }
    g.wheels[1].tiers[1] = 5
    g.wheels[6].tiers[0] = 5
    const offer = g.last!.offer!
    Object.assign(offer, { fruit: 0, other: 5, goal: 4, otherGoal: 4 })
    expect(collectionChance(g, offer)).toBeCloseTo(3 / 15)
    const gamble = spin(g, 80)!.gamble!
    const bonus = g.wheels[6].stop === 0 || g.wheels[6].stop >= 13 ? 4 : 3
    expect(gamble.collected).toEqual([bonus, bonus, 21, bonus, bonus, bonus])
    expect(gamble.won).toBe(bonus === 4)
    expect(restore(serialize(g))).toEqual(g)
  })
  it.each([448, 473])('keeps a seven-Grape trigger playable with full baskets (seed %i)', (seed) => {
    const g = fullBaskets(seed)
    g.boosts = [3]
    const result = spin(g)!
    expect(result.hits.some((h) => h.fruit === 2 && h.length === 7 && h.paid > 0)).toBe(true)
    expect(result.offer).toMatchObject({ fruit: 2 })
    const offer = result.offer!
    expect(offer.otherGoal).toBeGreaterThan(8)
    expect(collectionChance(g, offer)).toBeGreaterThan(0)
    const plan = bestCollectionPlan(g, offer)
    expect(plan.chance).toBe(offer.difficulty)
    expect(plan.chance).toBeGreaterThanOrEqual(0.2)
    expect(plan.chance).toBeLessThanOrEqual(0.96)
    expect(restore(serialize(g))).toEqual(g)
    g.lines = plan.lines
    g.locks = plan.locks
    expect(spin(g, 80)?.gamble).toBeDefined()
    expect(restore(serialize(g))).toEqual(g)
  })
  it('still skips a challenge if every target is guaranteed', () => {
    const g = createGame(8)
    for (const w of g.wheels) {
      w.strip.fill(2)
      w.tiers.fill(5)
    }
    expect(challenge(g, 2, 5, () => 0)).toBeUndefined()
  })
  it('filters guaranteed goals over all 10 paths and respects cooldowns', () => {
    const g = createGame(8)
    const guaranteed = (goal: number, otherGoal: number) =>
      combinations.some((lines) => {
        const c = empty()
        for (const line of lines)
          g.wheels.forEach((w, i) => {
            if (!w.cooldown) c[symbol(w, LINES[line][i])]++
          })
        return c[3] >= goal && c[5] >= otherGoal
      })
    // The opening board can lock in all the easy Cherry/Blueberry pairs.
    expect(collectionGoals(g, 3, 5).choices).toEqual([])
    g.wheels.slice(0, 3).forEach((w) => (w.cooldown = true))
    for (const state of [false, true]) {
      g.wheels[3].cooldown = state
      const { choices: goals } = collectionGoals(g, 3, 5)
      expect(goals.length).toBeGreaterThan(0)
      for (const { goal, otherGoal, chance } of goals) {
        expect(guaranteed(goal, otherGoal)).toBe(false)
        expect(chance).toBeGreaterThan(0)
        expect(chance).toBeLessThan(1)
      }
    }
  })
  it('rejects bets with a guaranteed outcome even if supplied by an old save', () => {
    const g: Game = offered()
    g.locks = [0, 1, 2, 3, 4, 5, 6]
    const c = counts(g)
    const [a, b] = c.map((_, f) => f).sort((a, b) => c[b] - c[a])
    Object.assign(g.last!.offer!, { fruit: a, other: b, goal: 2, otherGoal: 1 })
    expect(betQuote(g, 80)!.chance).toBe(1)
    expect(spin(g, 80)).toBeNull()
    expect(affordable(g)).toBe(true)
  })
})
describe('forced overflow', () => {
  it('keeps guaranteed Overflow playable when full baskets rule out the usual goals', () => {
    const g = fullBaskets(448)
    g.juice[2] = 5000
    const offer = spin(g)!.offer!
    expect(offer).toMatchObject({ fruit: 2, overflow: 4962 })
    expect(offer.otherGoal).toBeGreaterThan(8)
    const resumed = restore(serialize(g))!
    expect(spin(resumed)?.gamble?.stake).toBe(4962)
  })
  it('converts an outstanding legacy stake once and keeps the original win receipt', () => {
    const old = createGame(13)
    old.juice[5] = 2400
    const r = spin(old)!
    r.offer!.overflow = 2327
    delete r.offer!.difficulty
    r.offer!.multiplier=2
    old.juice[5] = 55 + r.rewards[5]
    const g = restore(JSON.stringify({ ...old, version: 3 }))!
    expect(g.juice[5]).toBe(Math.ceil(old.juice[5] / 2))
    expect(g.last!.rewards).toEqual(r.rewards)
    expect(betQuote(g)).toMatchObject({ stake: 1164, payout: 2328 })
    expect(restore(serialize(g))).toEqual(g)
    expect(spin(g)!.gamble!.stake).toBe(1164)
    expect(restore(serialize(g))).toEqual(g)
  })
  it('announces exact independent checks and protects the ticket and base', () => {
    expect([199, 200, 499, 500, 1000, 2000, 5000, 90000].map(overflowRate)).toEqual([
      0, 4, 4, 12, 28, 60, 100, 100,
    ])
    const g = createGame(13)
    g.juice[0] = 1000
    g.juice[5] = 2400
    const { risks, chance } = overflowRisks(g)
    expect(risks[0]).toMatchObject({ fruit: 5, rate: 60, stake: 2372, ticket: 0 })
    expect(risks[1].chance).toBeCloseTo(0.4 * 0.28)
    expect(chance).toBeCloseTo(1 - 0.4 * 0.72)

    g.juice[5] = 5000
    const full = overflowRisks(g)
    expect(full.chance).toBe(1)
    expect(full.risks.map((risk) => risk.chance)).toEqual([1, 0])
  })
  it('returns the advertised payout once on a win without retriggering', () => {
    const g = createGame(22)
    g.juice[5] = 2400
    expect(spin(g)?.offer?.overflow).toBe(2372)
    expect(betQuote(g)?.payout).toBe(4744)
    const bonus = challengeBonus(g,g.last!.offer!,2372)
    const result = spin(g)!
    expect(result.gamble).toMatchObject({ won: true, stake: 2372, payout: 4744 })
    expect(result.gamble?.bonus).toEqual(bonus)
    expect(bonus.filter(Boolean)).toEqual([50, 50, 50])
    expect(result.total).toBe(result.gamble!.payout + 150)
    expect(result.offer).toBeUndefined()
    expect(g.juice[5]).toBe(28 + result.gamble!.payout + 1)
    expect(restore(serialize(g))).toEqual(g)
  })
  it('escrows once, cannot be declined or resized, and survives reload', () => {
    const g = createGame(13)
    g.juice[5] = 2400
    const result = spin(g)!
    expect(result.offer).toMatchObject({ fruit: 5, overflow: 2372 })
    expect(g.juice[5]).toBe(28 + result.rewards[5])
    const quote = betQuote(g)!
    expect(quote).toMatchObject({ stake: 2372, payout: 3558 })
    const saved = serialize(g)
    expect(decline(g)).toBe(false)
    expect(press(g)).toBe(false)
    expect(spin(g, 25)).toBeNull()
    expect(serialize(g)).toBe(saved)
    hold(g, 1)
    expect(juiceWheel(g, 1)).toEqual([])
    const other = restore(saved)!
    const bank = [...other.juice],
      tasks = structuredClone(other.tasks)
    const b = spin(other)!
    expect(b.gamble).toMatchObject({ won: false, stake: 2372, overflow: 2372 })
    expect(b.cost).toEqual(empty())
    expect(other.juice).toEqual(bank.map((n, f) => n + b.rewards[f]))
    expect(other.tasks).toEqual(tasks)
    expect(restore(serialize(other))).toEqual(other)
    expect(b.offer).toBeUndefined()
  })
})
