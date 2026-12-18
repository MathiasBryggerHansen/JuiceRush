import { describe, expect, it } from 'vitest'
import {
  createGame,
  createRun,
  spin,
  cost,
  sum,
  hold,
  decline,
  juiceWheel,
  lockPreview,
  withdrawPreview,
  withdrawWheel,
  scoreBoard,
  kiwiFlavor,
  collectionCounts,
  landedBoard,
} from '../game'
import { serialize, restore } from '../save'
import { strength } from '../effects'

describe('on the house', () => {
  it('keeps prizes but defers tickets, clocks, challenges and Overflow through reloads', () => {
    let g = createRun(52)
    g.juice.fill(5000)
    const tasks = structuredClone(g.tasks)
    for (let i = 0; i < 3; i++) {
      const bank = sum(g.juice)
      const r = spin(g)!
      expect(r.free).toBe(true)
      expect(r.offer).toBeUndefined()
      expect(sum(r.cost)).toBe(0)
      expect(sum(g.juice)).toBe(bank + r.total)
      expect(g.tasks).toEqual(tasks)
      g = restore(serialize(g))!
    }
    expect(g.levelSpins).toBe(3)
    expect(cost(g).reduce((a, b) => a + b)).toBe(21)
    expect(spin(g)!.offer?.overflow).toBeGreaterThan(0)
    expect(g.tasks).not.toEqual(tasks)
    expect(restore(serialize(createGame(11)))?.freeSpins).toBeUndefined()
  })
  it('keeps the free spin until three paths are chosen, even when reviving', () => {
    const g = createRun(1)
    g.lines = []
    expect(spin(g)).toBeNull()
    g.lines = [0, 1, 2]
    withdrawWheel(g, 0)
    g.juice.fill(25)
    expect(juiceWheel(g, 0)).toHaveLength(3)
    expect(spin(g)!.free).toBe(true)
  })
})

describe('wheel progression', () => {
  it.each([
    [0, 1],
    [1, 1],
    [2, 2],
    [4, 3],
    [7, 4],
    [10, 5],
    [14, 5],
  ])('awards tiers for %i sacrificed tiers', (total, tier) => {
    const g = createGame(1)
    g.wheels[0].tiers[1] = total
    const before = serialize(g)
    const plan = withdrawPreview(g, 0)
    expect(serialize(g)).toBe(before)
    expect(plan.wheel.passive).toEqual({ tier, fruits: [3, 1, 4] })
    withdrawWheel(g, 0)
    expect(restore(serialize(g))?.wheels[0]).toEqual(plan.wheel)
  })
  it('keeps the best tier, drops old effects and skips already dry positions', () => {
    const g = createGame(23)
    const w = g.wheels[0]
    w.passive = { tier: 4, fruits: [3, 1, 4] }
    w.strip[0] = w.strip[1] = 0
    w.dry = w.strip.map((_, k) => k === 2)
    withdrawWheel(g, 0)
    expect(g.wheels[0].passive).toEqual({ tier: 4, fruits: [0, 0] })
    expect(strength(g.wheels[0], 0)).toBe(80)
    expect(strength(g.wheels[0], 3)).toBe(0)
    g.wheels[0].passive!.tier = 6
    expect(restore(serialize(g))).toBeNull()
  })
  it('caps combined Pump discounts and refunds against the actual purchase', () => {
    const g = createGame(1)
    g.wheels[0].passive = { tier: 3, fruits: [1, 1, 1] }
    expect(lockPreview(g, 0).baseDiscount).toBe(45)
    g.boosts = [1]
    expect(lockPreview(g, 0).baseDiscount).toBe(75)
    g.juice.fill(14)
    expect(juiceWheel(g, 0).map((t) => t.amount)).toEqual([6, 6, 6])
    expect(withdrawWheel(g, 0).map((t) => t.amount)).toEqual([3, 2, 3])
  })
  it('credits only live fruit for wheel and task lock income', () => {
    const g = createGame(12)
    g.wheels[0].passive = { tier: 2, fruits: [4] }
    g.boosts = [4]
    g.wheels[0].dry = g.wheels[0].strip.map((_, k) => k === 2)
    hold(g, 0)
    expect(kiwiFlavor(g).income).toEqual([0, 3, 0, 3, 0, 0])
    expect(spin(g)!.flavor).toEqual([0, 3, 0, 3, 0, 0])
  })
  it('rounds Collect after Double Collect without changing Use, price or challenge counts', () => {
    const g = createGame(123)
    g.wheels[0].passive = { tier: 3, fruits: [2] }
    g.boosts = [2]
    expect(collectionCounts(g)[3]).toBe(4)
    expect(cost(g)[3]).toBe(4)
    spin(g)
    expect(g.tasks[0].progress).toBe(9)
    expect(g.tasks[1].progress).toBe(4)
    expect(restore(serialize(g))).toEqual(g)
  })
  it.each([[2, 4], [3, 5]])('combines wheel bonuses before rounding 4.%i plus 0.2', (tier, expected) => {
    const g = createGame(123)
    g.wheels[0].passive = { tier, fruits: [2] }
    g.wheels[2].passive = { tier: 2, fruits: [2] }
    spin(g)
    expect(g.tasks[0].progress).toBe(expected)
  })
  it('rounds legacy Collect progress when restoring a run', () => {
    const g = createGame(123)
    g.tasks[0].progress = 8.6
    expect(restore(serialize(g))?.tasks[0].progress).toBe(9)
  })
  it('applies local Wild tiers, line bonuses and task multipliers only where eligible', () => {
    const g = createGame(12)
    g.lines = [0, 3]
    g.wheels.forEach((w, i) => w.strip.fill([0, 3, 0, 1, 2, 4, 5][i]))
    g.wheels[1].passive = { tier: 1, fruits: [0, 3, 5] }
    g.boosts = [0, 5]
    const hits = scoreBoard(g).hits
    expect(hits.map((h) => h.multiplier)).toEqual([2.1, 6.9])
    expect(hits.map((h) => h.paid)).toEqual([38, 124])
    g.wheels[1].passive = undefined
    expect(scoreBoard(g).hits).toHaveLength(0)
    g.boosts = [3]
    expect(scoreBoard(g).hits).toHaveLength(2)
    expect(landedBoard(g.wheels, true)[1][0].wild).toBe(5)
  })
})

describe('special tasks', () => {
  it('rewards concurrent tasks together for the following regular turn only', () => {
    const g = createGame(15)
    g.tasks[0].goal = g.tasks[1].goal = 1
    g.tasks[0].special = g.tasks[1].special = true
    expect(spin(g)!.boosts).toBeUndefined()
    expect(restore(serialize(g))?.boosts).toEqual([3, 0])
    decline(g)
    expect(spin(g)!.boosts).toEqual([3, 0])
    expect(g.boosts ?? []).not.toContain(3)
  })
  it('does not consume or apply a banked boost during a challenge', () => {
    const g = createGame(52)
    expect(spin(g)!.offer).toBeDefined()
    g.boosts = [1, 4, 5]
    expect(lockPreview(g, 0, 80).baseDiscount).toBe(0)
    hold(g, 0)
    const r = spin(g, 80)!
    expect(r.gamble).toBeDefined()
    expect(r.flavor).toBeUndefined()
    expect(r.boosts).toBeUndefined()
    expect(restore(serialize(g))?.boosts).toEqual([1, 4, 5])
  })
})
