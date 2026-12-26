import { describe, expect, it } from 'vitest'
import {
  createGame,
  coinCost,
  spin,
  juiceWheel,
  sum,
  activeSymbol,
  collectionCounts,
  spinLevel,
  overflowRisks,
  scoreBoard,
  challengeBonus,
  type Game,
} from '../game'
import { install, levelFruit, levelOdds, modules, stakesFor, thresholdsFor, type Module } from '../modules'
import { challengeReturn, type Offer } from '../legendary'
import { restore, serialize } from '../save'
import { chooseCard, investment } from '../levels'

function installFixture(g: Game, id: Module, index = 3) {
  g.levelSpins = g.stats.spins = 20
  g.levelTasks = g.stats.completed = 4
  g.levelScore = 300
  spinLevel(g, 0)
  const options = g.levelRoll!.options
  if (!options.includes(id)) options[0] = id
  expect(install(g, index, id, 5)).toBe(true)
  expect(chooseCard(g, 0)).toBe(true)
}

describe('coin economy', () => {
  it('rounds once after crossing fees and Free Ride, and charges the quoted total', () => {
    const g = createGame(1)
    g.cards = [['tasksUp', 'Lemon']]
    g.wheels.forEach(w => w.strip.fill(0))
    expect(coinCost(g)).toBe(24) // (26 + 21) / 2
    g.wheels[0].module = 'ride'
    expect(coinCost(g)).toBe(20) // (26 - 4 + 18) / 2
    g.coins = 19
    expect(spin(g)).toBeNull()
    g.coins = 20
    expect(spin(g)?.coinCost).toBe(20)
  })

  it('uses a fixed price and scores direct matches', () => {
    const g = createGame(1)
    g.juice.fill(0)
    g.wheels.forEach((w, i) => w.strip.fill([1, 1, 1, 3, 4, 0, 2][i]))
    const before = g.coins
    const result = spin(g)!
    expect(result.coinCost).toBe(11)
    expect(result.coinWin).toBe(2 * Math.round(1.5 * 21))
    expect(g.coins).toBe(before - 11 + result.coinWin!)
    expect(g.levelScore).toBe(64)
    expect(sum(g.juice)).toBe(7 + 32)
    expect(g.juice[1]).toBe(3 + 32)
  })
  it('migrates a running game to coins without changing its juice, purchases, RNG or tasks', () => {
    const g = createGame(9)
    juiceWheel(g, 1)
    const old = JSON.parse(serialize(g))
    delete old.coins
    delete old.bet
    old.wheels[1].passive = { tier: 3, fruits: [4, 3] }
    expect(restore(JSON.stringify(old))).toEqual({ ...g, coins: 400 })
    expect(restore(serialize({ ...g, coins: -1 }))).toBeNull()
    expect(restore(JSON.stringify({ ...g, bet: 3 }))).toBeNull()
    expect(restore(JSON.stringify({ ...g, bet: 10 }))).toEqual(g)
  })
  it('applies the 2%, 25% and 50% bonuses using the receiving price', () => {
    const g = createGame(3)
    g.cards = [['tasksUp', 'Lemon']]
    g.juice[0] = 0
    const o: Offer = { fruit: 5, other: 0, goal: 3, otherGoal: 1, tier: 0, multiplier: 2 }
    expect(challengeBonus(g, { ...o, overflow: 400 }, 400)[0]).toBe(17)
    expect(challengeBonus(g, o, 400)[0]).toBe(130)
    expect(challengeBonus(g, { ...o, royal: true }, 400)[0]).toBe(260)
    expect(challengeReturn(0.8, 0, false, false, 0.75)).toBe(2)
    expect(challengeReturn(0.65, 1, false, false, 1.25)).toBe(3.8)
    expect(challengeReturn(0.35, 2, false, true, 1)).toBe(10)
    expect(challengeReturn(0.9, 0, true, false, 0.75)).toBe(1.2)
  })
  it('preserves the full pressure bonus when the valve cuts risk', () => {
    const g = createGame(22)
    g.wheels[0].module = 'valve'
    g.juice[4] = 600
    expect(overflowRisks(g).risks[0]).toMatchObject({ rate: 6, boost: 12, stake: 567 })
  })
})
describe('level spin', () => {
  it.each([false, true])('awards five boosts from the invested balance only, Hard=%s', hard => {
    const g = createGame(1, hard)
    g.levelScore = 100000
    g.levelTasks = g.stats.completed = 6
    g.levelSpins = g.stats.spins = 20
    while (levelFruit(g) !== 5) g.seed++
    const carry = hard ? 130 : 78
    for (const [step, cost] of [0,500,1500,5000,15000,30000].entries()) {
      g.coins = cost === 500 ? (hard ? 625 : 556) : cost + carry
      if (step) {
        expect(investment({...g, coins: g.coins - 1}).boosts).toBe(step - 1)
        expect(investment(g).invested).toBe(cost)
      }
      expect(investment(g).boosts).toBe(step)
      expect(thresholdsFor(g)).toEqual([0, step ? 0 : 1, step >= 3 ? 0 : 2, [5,5,4,4,3,2][step]])
      const odds = levelOdds(g)
      expect(sum(odds)).toBeCloseTo(1, 10)
      expect(sum(odds.slice(0, step >= 3 ? 2 : step ? 1 : 0))).toBe(0)
    }
    g.coins = 30012
    expect(investment(g).boosts).toBe(4)
    expect(spinLevel(g)).toBe(true)
    const roll = g.levelRoll!
    expect(roll.rank).toBe(roll.count >= 3 ? 3 : 2)
    expect(restore(serialize(g))).toEqual(g)
    roll.coinBoosts = 5
    expect(restore(serialize(g))).toBeNull()
    roll.coinBoosts = 4
    expect(install(g, 0, roll.options[0], 5)).toBe(true)
    expect(chooseCard(g, 0)).toBe(true)
    expect(g.coins).toBe(hard ? 490 : 578)
  })

  it('honors previously drawn Hard upgrades at their original price', () => {
    const g = createGame(1,true)
    g.levelScore = 1000
    g.levelTasks = g.stats.completed = 5
    g.levelSpins = g.stats.spins = 20
    expect(spinLevel(g)).toBe(true)
    delete g.levelRoll!.coinBoosts
    g.coins = 30012
    const old = restore(serialize(g))!
    expect(install(old, 0, old.levelRoll!.options[0], 5)).toBe(true)
    expect(chooseCard(old, 0)).toBe(true)
    expect(old.coins).toBe(30012)
  })
  it('reduces targets according to score milestones below the first investment step', () => {
    const g = createGame(2)
    const free = thresholdsFor(g)
    ;[1, 2, 4, 8, 16].forEach((multiple, i) => {
      g.levelScore = 150 * multiple
      expect(thresholdsFor(g)).toEqual([0, Math.max(1, free[1] - i), free[2] - i, free[3] - i])
    })
    g.levelSpins = g.stats.spins = 20
    g.levelTasks = g.stats.completed = 4
    g.coins = 0
    expect(spinLevel(g)).toBe(true)
    expect(restore(serialize(g))).toEqual(g)
  })
  it('preserves a paid legacy roll without offering the old price again', () => {
    const g = createGame(2)
    g.levelSpins = g.stats.spins = 20
    g.legacyLevel = true
    expect(spinLevel(g)).toBe(true)
    const roll = g.levelRoll!
    roll.stake = 75
    roll.rank = thresholdsFor(g, 75, [0,25,75,225,675]).filter(t => roll.count >= t).length - 1
    const copy = restore(serialize(g))!
    expect(copy).toEqual(g)
    expect(spinLevel(copy, 0)).toBe(false)
  })
  it('rejects invalid stakes and blocks repeat rolls after reload', () => {
    const g = createGame(2)
    g.levelTasks = g.stats.completed = 4
    g.levelScore = 300
    g.coins = 30
    g.levelSpins = g.stats.spins = 20
    const saved = serialize(g)
    for (const n of [-1, 25, 29, 90, 270, 810, NaN]) expect(spinLevel(g, n)).toBe(false)
    expect(serialize(g)).toBe(saved)
    expect(spinLevel(g, 30)).toBe(false)
    expect(spinLevel(g)).toBe(true)
    const copy = restore(serialize(g))!
    expect(copy.coins).toBe(30)
    expect(spinLevel(copy, 0)).toBe(false)
    expect(copy).toEqual(g)
    expect(chooseCard(copy, 1)).toBe(false)
  })
  it('quotes exact probabilities across overlapping lines, dry fruit, baskets and locks', () => {
    const g = createGame(8)
    g.lines = [1, 3, 4]
    g.locks = [0, 2, 4, 5, 6]
    g.wheels[1].tiers.fill(5)
    g.wheels[3].dry = g.wheels[3].strip.map((_, i) => i % 3 === 0)
    const original = serialize(g)
    for (const [i,stake] of stakesFor(g).entries()) {
      g.levelScore = 300 * 2 ** i
      const expected = [0, 0, 0, 0]
      const goals = thresholdsFor(g, stake)
      for (let a = 0; a < 15; a++)
        for (let b = 0; b < 15; b++) {
          const w = structuredClone(g)
          w.wheels[1].stop = a
          w.wheels[3].stop = b
          const hits = collectionCounts(w)[levelFruit(w)]
          expected[goals.filter((t) => hits >= t).length - 1]++
        }
      levelOdds(g, stake).forEach((p, i) => expect(p).toBeCloseTo(expected[i] / 225, 12))
    }
    g.levelScore = 0
    expect(serialize(g)).toBe(original)
  })
  it('keeps a magnet target visible even after restoring a game', () => {
    let g = createGame(6)
    installFixture(g, 'magnet')
    g = restore(serialize(g))!
    for (let i = 0; i < 5; i++) {
      expect(spin(g)).toBeTruthy()
      expect([0, 1, 2].some((r) => activeSymbol(g.wheels[3], r) === 5)).toBe(true)
    }
  })
  it('applies streak modifiers only on reels in a paid streak', () => {
    const g = createGame(1)
    g.wheels.forEach((w, i) => w.strip.fill([0, 0, 0, 1, 2, 3, 4][i]))
    const win = () => sum(scoreBoard(g).hits.map((h) => h.paid))
    const base = win()
    g.wheels[0].module = 'golden'
    g.wheels[4].module = 'jackpot'
    expect(win()).toBe(2 * base)
    g.wheels[1].module = 'amplify'
    expect(win()).toBe(6 * base)
    g.wheels[2].module = 'ride'
    expect(coinCost(g)).toBe(9)
    expect(Object.keys(modules)).toHaveLength(36)
  })
})
