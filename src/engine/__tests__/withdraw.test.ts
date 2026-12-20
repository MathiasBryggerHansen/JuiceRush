import { describe, expect, it } from 'vitest'
import {
  affordable,
  canPreviewJuice,
  canWithdraw,
  cost,
  counts,
  createGame,
  hold,
  juiceWheel,
  lockPreview,
  spin,
  sum,
  tierCost,
  withdrawalValue,
  withdrawPreview,
  withdrawWheel,
} from '../game'
import { collectionChance } from '../legendary'
import { restore, serialize } from '../save'

function drainedBlueberries() {
  const g = createGame(124)
  g.juice[5] = 8
  for (const [i, w] of g.wheels.entries()) {
    w.stop = w.strip.indexOf(5)
    // Set up the first six wheels as already drained on earlier turns.
    if (i < 6) w.dry = w.strip.map((_, k) => (k - w.stop + w.strip.length) % w.strip.length < 3)
    else withdrawWheel(g, i)
  }
  return g
}

describe('wheel withdrawals', () => {
  it.each([0,2,3])('never spends a Press on revival with %i lives spent', used => {
    const g = drainedBlueberries()
    g.stats.presses = used
    expect(g.juice[5]).toBe(8)
    expect(spin(g)!.refill).toBeUndefined()
    expect(g.stats.presses).toBe(used)
    expect(g.wheels.every(w=>w.dry?.[w.strip.indexOf(5)])).toBe(true)
    expect(restore(serialize(g))).toEqual(g)
  })
  it('revives one dry duplicate from the top per turn', () => {
    const g = createGame(33)
    const w = g.wheels[0]
    w.strip[1] = w.strip[0]
    g.juice[3] = 71
    hold(g, 0)
    withdrawWheel(g, 0)
    expect(juiceWheel(g, 0).find((t) => t.fruit === 3)?.row).toBe(0)
    expect(g.wheels[0].dry?.[1]).toBe(true)
    expect(juiceWheel(g, 0)).toEqual([])
    expect(restore(serialize(g))).toEqual(g)
  })

  it('protects the selected stake and excludes dry positions from a settled gamble after reload', () => {
    const g = createGame(52)
    spin(g)
    const offer = g.last!.offer!
    const bank = g.juice[offer.fruit]
    hold(g, 1)
    withdrawWheel(g, 1, 80)
    expect(g.juice[offer.fruit]).toBe(bank)
    const saved = restore(serialize(g))!
    expect(saved).toEqual(g)
    const r = spin(saved, 80)!
    expect(r.gamble!.stake).toBe(Math.floor(bank * 0.8))
    expect(sum(r.gamble!.collected)).toBe(18)
    expect(restore(serialize(saved))).toEqual(saved)
  })

  it('pays one line for fresh fruit and less than a direct jump for each purchased tier', () => {
    const values = (tier: number) => [0, 1, 2, 3, 4, 5].map((f) => withdrawalValue(f, tier))
    expect(values(0)).toEqual([1, 1, 1, 1, 1, 1])
    expect(values(1)).toEqual([10, 11, 12, 13, 14, 15])
    expect(values(4)).toEqual([270, 297, 324, 351, 378, 405])
    for (let tier = 1; tier <= 40; tier++)
      expect(values(tier).every((n) => Number.isSafeInteger(n) && n < tierCost(tier - 1))).toBe(true)
  })

  it('drains the whole column without a ticket, pays duplicate fruit and persists across wraps', () => {
    const g = createGame(12)
    const w = g.wheels[1]
    w.stop = 14
    w.strip[14] = 0
    w.tiers[0] = 4
    g.juice[5] = 2
    g.coins=0
    const unlocked = withdrawPreview(g, 1)
    hold(g, 1)
    hold(g, 2)
    expect(withdrawPreview(g, 1)).toEqual(unlocked)
    expect(affordable(g)).toBe(false)
    const original = serialize(g)
    const p = withdrawPreview(g, 1)
    expect(p.transfers.map((t) => t.amount)).toEqual([1, 135, 2])
    expect(serialize(g)).toBe(original)
    expect(withdrawWheel(g, 1)).toEqual(p.transfers)
    expect(g.juice).toEqual([45, 43, 38, 40, 33, 2])
    expect(g.coins).toBe(138)
    expect(g.wheels[1].tiers[0]).toBe(0)
    expect(sum(counts(g))).toBe(18)
    expect(withdrawWheel(g, 1)).toEqual([])
    expect(restore(serialize(g))).toEqual(g)
    g.wheels[1].stop = 0
    expect(sum(counts(g))).toBe(19)
    expect(cost(g)[5]).toBe(2)
  })

  it('charges only the revival price and keeps both uses spent through reload until a valid spin', () => {
    const g = createGame(12)
    withdrawWheel(g, 1)
    expect(canPreviewJuice(g)).toBe(true)
    expect(canWithdraw(g)).toBe(false)
    g.juice[5] = 24
    expect(lockPreview(g, 1).transfers.some((t) => t.fruit === 5)).toBe(false)
    g.juice[5]++
    expect(juiceWheel(g, 1).some((t) => t.fruit === 5)).toBe(true)
    expect(g.wheels[1].dry?.[1]).toBe(false)
    const saved = restore(serialize(g))!
    expect(juiceWheel(saved, 2)).toEqual([])
    expect(withdrawWheel(saved, 2)).toEqual([])
    expect(saved).toEqual(g)
    saved.lines = []
    expect(spin(saved)).toBeNull()
    expect(canPreviewJuice(saved)).toBe(false)
    expect(canWithdraw(saved)).toBe(false)
    saved.lines = g.lines
    const r = spin(saved)!
    expect(r.withdrawn?.[5]).toBe(2)
    expect(r.absorbed[5]).toBe(25)
    expect(canPreviewJuice(saved)).toBe(true)
    expect(canWithdraw(saved)).toBe(true)
    expect(restore(serialize(saved))).toEqual(saved)
  })

  it('allows Drain after Pump without reopening Pump when the upgraded fruit dries', () => {
    const g = createGame(12)
    expect(juiceWheel(g, 1)).toHaveLength(3)
    expect(withdrawWheel(g, 1).find((t) => t.fruit === 5)?.amount).toBe(30)
    expect(juiceWheel(g, 1)).toEqual([])
    expect(withdrawWheel(g, 0)).toEqual([])
    expect(g.locks).toEqual([])
  })

  it('breaks matches, costs, task progress and Legendary collections on every crossing', () => {
    const g = createGame(1)
    g.wheels.forEach((w) => w.strip.fill(0))
    g.lines = [1, 3, 4]
    hold(g, 3)
    withdrawWheel(g, 3)
    for (let i = 0; i < 7; i++) if (i !== 3) hold(g, i)
    expect(counts(g)[0]).toBe(18)
    expect(cost(g)[0]).toBe(18)
    g.tasks[0].fruit = 0
    g.tasks[0].goal = 22
    const r = spin(g)!
    expect(r.hits.map((h) => h.length)).toEqual([3, 3, 3, 3, 3, 3])
    expect(g.tasks[0].progress).toBe(18)
    const h = createGame(123)
    h.wheels.forEach((w) => w.strip.fill(0))
    h.wheels[1].strip.fill(5)
    hold(h, 1)
    const offer = { fruit: 5, goal: 2, other: 0, otherGoal: 2, tier: 0, multiplier: 2 }
    expect(collectionChance(h, offer)).toBe(1)
    withdrawWheel(h, 1)
    expect(collectionChance(h, offer)).toBe(0)
  })
})
