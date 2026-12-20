import { describe, expect, it } from 'vitest'
import {
  createGame,
  coinCost,
  spin,
  hold,
  juiceWheel,
  withdrawWheel,
  withdrawPreview,
  sum,
  activeSymbol,
  regularCollection,
  spinLevel,
  setBet,
  overflowRisks,
  scoreBoard,
  challengeBonus,
  type Game,
} from '../game'
import { install, levelFruit, levelOdds, modules, stakesFor, thresholdsFor, type Module } from '../modules'
import { challengeReturn, type Offer } from '../legendary'
import { restore, serialize } from '../save'
import { chooseCard } from '../levels'

function installFixture(g: Game, id: Module, index = 3) {
  g.levelSpins = g.stats.spins = 20
  spinLevel(g, 0)
  const options = g.levelRoll!.options
  if (!options.includes(id)) options[0] = id
  expect(install(g, index, id, 5)).toBe(true)
  expect(chooseCard(g, 0)).toBe(true)
}

describe('coin economy', () => {
  it.each([1, 2, 5, 10])('multiplies match wins and tickets by %i without multiplying juice', (bet) => {
    const g = createGame(1)
    g.juice.fill(0)
    g.wheels.forEach((w, i) => w.strip.fill([1, 1, 1, 3, 4, 0, 2][i]))
    const before = g.coins
    expect(setBet(g, bet)).toBe(true)
    const result = spin(g)!
    expect(result.coinCost).toBe(21 * bet)
    expect(result.coinWin).toBe(3 * 2 * 21 * bet)
    expect(g.coins).toBe(before - 21 * bet + result.coinWin!)
    expect(sum(g.juice)).toBe(21)
    expect(g.juice[1]).toBe(9)
  })
  it('migrates a running game to coins without changing its juice, purchases, RNG or tasks', () => {
    const g = createGame(9)
    juiceWheel(g, 1)
    const old = JSON.parse(serialize(g))
    delete old.coins
    delete old.bet
    old.wheels[1].passive = { tier: 3, fruits: [4, 3] }
    expect(restore(JSON.stringify(old))).toEqual(g)
    expect(restore(serialize({ ...g, coins: -1 }))).toBeNull()
    expect(restore(serialize({ ...g, bet: 3 }))).toBeNull()
  })
  it('restores preserved tiers once and values the next sale using only the revival price', () => {
    const g = createGame(9)
    const w = g.wheels[0]
    w.module = 'preserve'
    w.tiers[0] = 5
    g.juice.fill(25)
    const before = g.coins
    const receipt = withdrawWheel(g, 0)
    expect(receipt[0].amount).toBe(1053)
    expect(g.coins - before).toBe(sum(receipt.map((t) => t.amount)))
    expect(activeSymbol(g.wheels[0], 0)).toBe(-1)
    juiceWheel(g, 0)
    expect(g.wheels[0].tiers[0]).toBe(5)
    expect(g.juice[3]).toBe(0)
    hold(g, 0)
    spin(g)
    expect(withdrawPreview(g, 0).transfers[0].amount).toBe(13)
    expect(restore(serialize(g))).toEqual(g)
  })
  it('never sells an immortal purchase twice', () => {
    const g = createGame(3)
    g.wheels[0].module = 'immortality'
    juiceWheel(g, 0)
    expect(withdrawWheel(g, 0)).toHaveLength(3)
    hold(g, 0)
    spin(g)
    expect(withdrawWheel(g, 0)).toEqual([])
    expect(g.wheels[0].tiers.slice(0, 3)).toEqual([1, 1, 1])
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
  it('raises prices each level while keeping the same target reduction per step', () => {
    const g = createGame(2)
    expect(stakesFor(g)).toEqual([0, 30, 90, 270, 810])
    installFixture(g, 'piggy')
    expect(stakesFor(g)).toEqual([0, 40, 120, 360, 1080])
    const free = thresholdsFor(g, 0)
    stakesFor(g).forEach((stake, i) => {
      expect(thresholdsFor(g, stake)).toEqual([0, Math.max(1, free[1] - i), free[2] - i, free[3] - i])
    })
    g.levelSpins = 20
    g.stats.spins = 40
    g.coins = 280
    g.credit = 800
    expect(restore(serialize(g))).toEqual(g)
    expect(restore(serialize({ ...g, credit: 1081 }))).toBeNull()
    expect(spinLevel(g, 810)).toBe(false)
    expect(spinLevel(g, 1080)).toBe(true)
    expect(g.coins).toBe(0)
    expect(g.credit).toBeUndefined()
    expect(g.levelRoll).toMatchObject({ stake: 1080, credit: 800 })
    expect(restore(serialize(g))).toEqual(g)
  })
  it('caps Piggy Bank earnings at the current maximum stake', () => {
    const g = createGame(2)
    installFixture(g, 'piggy')
    g.wheels.forEach((w) => w.strip.fill(5))
    expect(spin(g)!.coinWin).toBeGreaterThan(10800)
    expect(g.credit).toBe(1080)
  })
  it('preserves a paid legacy roll without offering the old price again', () => {
    const g = createGame(2)
    g.levelSpins = g.stats.spins = 20
    expect(spinLevel(g, 75)).toBe(false)
    expect(spinLevel(g, 90)).toBe(true)
    g.levelRoll!.stake = 75
    const copy = restore(serialize(g))!
    expect(copy).toEqual(g)
    expect(spinLevel(copy, 0)).toBe(false)
  })
  it('rejects invalid stakes and blocks repeat rolls after reload', () => {
    const g = createGame(2)
    g.coins = 30
    g.levelSpins = g.stats.spins = 20
    const saved = serialize(g)
    for (const n of [-1, 25, 29, 90, 270, 810, NaN]) expect(spinLevel(g, n)).toBe(false)
    expect(serialize(g)).toBe(saved)
    expect(spinLevel(g, 30)).toBe(true)
    const copy = restore(serialize(g))!
    expect(copy.coins).toBe(0)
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
    for (const stake of stakesFor(g)) {
      const expected = [0, 0, 0, 0]
      const goals = thresholdsFor(g, stake)
      for (let a = 0; a < 15; a++)
        for (let b = 0; b < 15; b++) {
          const w = structuredClone(g)
          w.wheels[1].stop = a
          w.wheels[3].stop = b
          const hits = regularCollection(w)[levelFruit(w)]
          expected[goals.filter((t) => hits >= t).length - 1]++
        }
      levelOdds(g, stake).forEach((p, i) => expect(p).toBeCloseTo(expected[i] / 225, 12))
    }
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
    expect(coinCost(g)).toBe(18)
    expect(Object.keys(modules)).toHaveLength(36)
  })
})
