import { describe, expect, it } from 'vitest'
import {
  createGame,
  kiwiFlavor,
  stranded,
  powerAt,
  tierCost,
  concentratePercent,
  concentrate,
  sum,
  affordable,
  FRUITS,
  LINES,
  empty,
  scoreBoard,
  matchPowers,
  hold,
  lockPreview,
  juiceWheel,
  withdrawWheel,
  counts,
  collectionCounts,
  WILD_ORDER,
  spin,
  cost,
} from '../game'
import { restore, serialize } from '../save'
import { fruitTier, syncOrchard } from '../modules'
import { challenge } from '../legendary'
import { pourSequence } from '../../fx/pour'

function board(path: number[]) {
  const g = createGame(87)
  g.lines = [1]
  g.wheels.forEach((w, i) => {
    w.strip[1] = path[i] ?? (i % 2 ? 1 : 0)
  })
  return g
}
describe('Fruit powers', () => {
  it('uses the five agreed power levels and caps stronger legacy copies', () => {
    const tiers = [0, 1, 2, 3, 4, 5, 6]
    expect(tiers.map(t => concentratePercent(t))).toEqual([0, 10, 20, 30, 40, 50, 50])
    expect(tiers.map((t) => powerAt('zest', t))).toEqual([1, 1.5, 2, 3, 5, 8, 8])
    expect(tiers.map((t) => powerAt('flavor', t))).toEqual([0, 1, 2, 4, 60, 200, 200])
    expect(tiers.map((t) => powerAt('royal', t))).toEqual([1, 1.25, 1.5, 2, 3, 6, 6])
    expect([0, 1, 2, 3, 4].map((t) => tierCost(t))).toEqual([25, 75, 225, 675, 2025])
  })
  it.each(FRUITS)('applies Overclock to %s after the Orchard minimum, capped at Tier 5', (name) => {
    const g = createGame(87)
    const [tree, reel] = g.wheels
    const fruit = FRUITS.indexOf(name)
    const k = reel.strip.indexOf(fruit)
    tree.module = 'orchard'
    tree.focus = fruit
    tree.tiers[tree.strip.indexOf(fruit)] = 3
    reel.module = 'overclock'
    syncOrchard(g)
    expect(fruitTier(reel, k)).toBe(4)
    reel.tiers[k] = 4
    expect(fruitTier(reel, k)).toBe(5)
    reel.tiers[k] = 5
    expect(fruitTier(reel, k)).toBe(5)
  })
  it.each([true, false])(
    'previews and pays Overclocked Kiwi Flavor at Tier 4 (Orchard active: %s)',
    (orchard) => {
      const g = createGame(87)
      const reel = g.wheels[2]
      reel.module = 'overclock'
      if (orchard) {
        const tree = g.wheels[0]
        tree.module = 'orchard'
        tree.focus = 4
        tree.tiers[2] = 3
        syncOrchard(g)
      } else reel.tiers[1] = 3
      hold(g, 2)
      const preview = kiwiFlavor(g)
      expect(preview.sources[0].amount).toBe(60)
      expect(sum(preview.income)).toBe(480)
      expect(spin(g)!.flavor).toEqual(preview.income)
      expect(reel.tiers[1]).toBe(orchard ? 0 : 3)
    },
  )
  it('pays 1,600 Flavor for a locked Tier 5 Kiwi with eight live neighbors', () => {
    const g = createGame(87)
    g.wheels[2].tiers[1] = 5
    hold(g, 2)
    expect(spin(g)!.flavor).toEqual([400, 200, 400, 400, 0, 200])
    expect(restore(serialize(g))).toEqual(g)
  })
  it('restores previous Zest payouts without repricing them', () => {
    const g = board([0, 0, 0, 2])
    const hit = scoreBoard(g).hits[0]
    for (const zest of [5, 8, 9, 15, 18, 65, 129, 257]) {
      g.recent = [{ ...hit, zest, gross: 12 * zest, paid: 12 * zest }]
      expect(restore(serialize(g))).toEqual(g)
    }
  })
  it('keeps Flavor safe from the current Overflow and preserves the quoted stake on reload', () => {
    const g = createGame(13)
    g.juice[5] = 5000
    hold(g, 2)
    g.wheels[2].tiers[1] = 3
    const r = spin(g)!
    expect(r.offer?.overflow).toBe(4972)
    expect(r.flavor?.[5]).toBe(4)
    expect(g.juice[5]).toBe(28+r.rewards[5])
    expect(restore(serialize(g))).toEqual(g)
  })
  it('does not need juice reserves for the next ticket', () => {
    const g = createGame(17)
    g.juice = cost(g)
    g.juice[4] += 225
    juiceWheel(g, 2)
    expect(spin(g)!.refill).toBeUndefined()
    expect(g.stats.presses).toBe(0)
    expect(stranded(g)).toBe(false)
    hold(g, 2)
    expect(stranded(g)).toBe(false)
  })
  it('reserves the optional Royal challenge for an upgraded Blueberry and restores its quote', () => {
    const g = createGame(12)
    const offer = challenge(g, 5, 1, () => 0)!
    expect(offer).toMatchObject({ royal: true, multiplier: 9 })
    expect(challenge(g, 5, 0, () => 0)?.royal).toBeUndefined()
    for (let i = 0; i < 3; i++) {
      g.wheels[i].strip[1] = 5
      hold(g, i)
    }
    g.wheels[1].tiers[1] = 1
    const result = spin(g)!
    result.offer = offer
    expect(restore(serialize(g))).toEqual(g)
    result.offer.multiplier = 9.1
    expect(restore(serialize(g))).toBeNull()
  })
  it('concentrates only nearby Lemon, Kiwi and Blueberry powers, never baskets or wilds', () => {
    const g = createGame(87)
    g.wheels[3].strip[1] = 1
    g.wheels[3].tiers[1] = 5
    for (const i of [2, 3, 4]) for (const row of [0, 1, 2]) {
      if (i === 3 && row === 1) continue
      for (const f of [0, 4, 5, 1, 2, 3]) {
        g.wheels[i].strip[row] = f
        g.wheels[i].tiers[row] = 0
        expect(concentrate(g, i, row)).toBeUndefined()
        g.wheels[i].tiers[row] = 1
        expect(concentrate(g, i, row)?.percent).toBe(f === 0 || f >= 4 ? 50 : undefined)
      }
    }
  })
  it('applies the strongest live Orange to both bonus portions, including off-line sources', () => {
    const g = createGame(87)
    g.lines = [3]
    for (const [i, w] of g.wheels.entries()) w.strip[LINES[3][i]] = i < 3 ? 0 : i % 2 + 1
    g.wheels[1].tiers[1] = 3
    g.wheels[1].tiers[0] = 3
    g.wheels[1].strip[0] = 5
    g.wheels[0].tiers[1] = 2
    g.wheels[2].strip[0] = 1
    g.wheels[2].tiers[0] = 5
    const hit = () => scoreBoard(g).hits[0]
    expect(hit()).toMatchObject({ zest: 4, royal: 2.5, paid: 138 })
    g.wheels[2].dry = g.wheels[2].strip.map((_, k) => k === 0)
    expect(hit()).toMatchObject({ zest: 3.4, royal: 2.2, paid: 103 })
    g.wheels[1].module = 'boost'
    expect(hit()).toMatchObject({ zest: 5.8, royal: 3.4 })
    g.wheels[2].tiers[0] = 0
    g.recent = [hit()]
    g.lines = [1, 3, 4]
    expect(restore(serialize(g))).toEqual(g)
    g.cards = [['orangeUp', 'Cherry']]
    g.lines = [3]
    expect(hit()).toMatchObject({ zest: 6.2, royal: 3.6 })
  })
  it('rounds once per locked Kiwi and pays exactly the projected whole juice', () => {
    const g = createGame(87)
    g.wheels[2].tiers[1] = 1
    g.wheels[3].tiers[0] = 1
    hold(g, 2)
    const preview = kiwiFlavor(g)
    expect(sum(preview.income)).toBe(9)
    expect(preview.sources[0].cells.every(c => Number.isInteger(c.gain))).toBe(true)
    expect(spin(g)!.flavor).toEqual(preview.income)
    expect(restore(serialize(g))).toEqual(g)
  })
  it('assigns a Cherry at the boundary once and keeps the remaining natural streak', () => {
    const g = board([5, 5, 5, 3, 3, 3, 3])
    g.wheels[3].tiers[1] = 5
    expect(scoreBoard(g, empty()).hits).toMatchObject([
      { fruit: 5, wilds: [3], length: 4 },
      { fruit: 3, length: 3 },
    ])
  })
  it('pays each neighbor in its own juice before payment, only once, even off-line', () => {
    const g = createGame(87)
    g.lines = [0, 3, 4]
    g.wheels[2].tiers[1] = 3
    g.juice = cost(g)
    g.juice[0]--
    const before = [...g.juice]
    expect(affordable(g)).toBe(true)
    hold(g, 2)
    const income = [8, 4, 8, 8, 0, 4]
    expect(kiwiFlavor(g).income).toEqual(income)
    expect(affordable(g)).toBe(true)
    hold(g, 2)
    expect(g.juice).toEqual(before)
    expect(affordable(g)).toBe(true)
    hold(g, 2)
    const result = spin(g)!
    expect(result.flavor).toEqual(income)
    expect(g.juice).toEqual(before.map((n, i) => n - result.cost[i] + result.rewards[i]))
    expect(restore(serialize(g))).toEqual(g)
    expect(kiwiFlavor(g).income).toEqual(empty())
  })
  it('counts shared neighbors per Kiwi, skipping dry fruit and board edges', () => {
    const g = createGame(87)
    g.wheels[0].tiers[2] = 5
    g.wheels[2].tiers[1] = 1
    hold(g, 0)
    hold(g, 2)
    expect(kiwiFlavor(g).income[5]).toBe(201)
    g.wheels[1].dry = g.wheels[1].strip.map((_, i) => i === 1)
    expect(kiwiFlavor(g).income[5]).toBe(0)
    expect(kiwiFlavor(g).sources.map((s) => s.cells.length)).toEqual([2, 7])
  })
  it.each([3, 4])('combines only the strongest Zest on zigzag %i with adjacent Royal', (line) => {
    const g = createGame(1)
    g.lines = [line]
    g.wheels.forEach((w, i) => {
      const row = LINES[line][i]
      w.strip[row] = i < 3 ? 0 : (i % 2) + 1
      w.tiers[row] = i === 0 ? 1 : i === 1 ? 4 : 0
    })
    g.wheels[1].strip[0] = 5
    g.wheels[1].tiers[0] = 3
    expect(scoreBoard(g).hits).toMatchObject([{ zest: 5, royal: 2, paid: 150 }])
    g.wheels[1].tiers[LINES[line][1]] = 5
    g.wheels[1].tiers[0] = 5
    g.wheels[1].strip[2] = 5
    g.wheels[1].tiers[2] = 4
    expect(scoreBoard(g).hits).toMatchObject([{ zest: 8, royal: 6, paid: 749 }])
  })
  it('charges full Pump price beside an Orange and preserves the animation and Drain value', () => {
    const g = board([0])
    g.lines = [0, 1, 2]
    const w = g.wheels[0]
    w.strip.splice(0, 3, 1, 5, 1)
    w.tiers.splice(0, 3, 2, 0, 5)
    hold(g, 0)
    g.juice.fill(0)
    g.juice[1] += 224
    g.juice[5] += 75
    const before = serialize(g)
    const p = lockPreview(g, 0)
    expect(p.discount).toBe(0)
    expect(p.shortfalls[0]).toBe(1)
    expect(p.transfers).toMatchObject([{ fruit: 5, amount: 75, gained: 2, saved: 25 }])
    expect(serialize(g)).toBe(before)
    expect(juiceWheel(g, 0)).toEqual(p.transfers)
    expect(g.juice[5]).toBe(0)
    expect(pourSequence(w, p.transfers[0]).steps.map((s) => s.used)).toEqual([0, 25, 75])
    expect(withdrawWheel(restore(serialize(g))!, 0).find((t) => t.fruit === 5)?.amount).toBe(90)
  })
  it('preserves receipts from discounted purchases made before Concentrate', () => {
    const g = createGame(1)
    const w = g.wheels[1]
    w.tiers[1] = 2
    w.prices = w.strip.map((_, i) => i === 1 ? 19 : 0)
    g.pours = [{ wheel: 1, row: 1, fruit: 5, amount: 19, gained: 2, saved: 81, discount: 75 }]
    const loaded = restore(serialize(g))!
    expect(loaded).toEqual(g)
    expect(withdrawWheel(loaded, 1).find(t => t.fruit === 5)?.amount).toBe(22)
  })
  it('never refunds a ticket for Orange matches', () => {
    const g = board([1, 1, 1, 2])
    g.wheels[1].tiers[1] = 2
    expect(scoreBoard(g, [10, 20, 30, 40, 50, 60]).hits[0].bonus).toEqual(empty())
    expect(scoreBoard(g, empty()).hits[0].bonus).toEqual(empty())
  })
  it('collects each basket fruit per crossing, up to all six, only on live selected Grapes', () => {
    const g = board([0, 2, 0])
    const w = g.wheels[1]
    g.lines = [1, 3, 4]
    w.strip[0] = 2
    w.tiers[0] = 5
    const ticket = cost(g)
    const expected = [...ticket]
    expect(collectionCounts(g)).toEqual(ticket)
    for (const f of [0, 1, 3, 4, 5]) {
      w.tiers[1]++
      expected[f] += 3
      expect(collectionCounts(g)).toEqual(expected)
      expect(cost(g)).toEqual(ticket)
    }
    w.tiers[1]++
    expect(collectionCounts(g)).toEqual(expected)
    w.dry = w.strip.map((_, k) => k === 1)
    expect(collectionCounts(g)).toEqual(cost(g))
  })
  it('credits each basket crossing to both Collect goals without changing cost or matches', () => {
    const g = createGame(87)
    g.lines = [1, 3, 4]
    g.wheels[1].strip[1] = 2
    g.wheels[1].tiers[1] = 5
    g.tasks[1].progress = 3
    const ticket = cost(g)
    const result = spin(g)!
    expect(result.coinCost).toBe(21)
    expect(g.tasks[0].progress).toBe(ticket[3] + 3)
    expect(g.tasks[1].progress).toBe(ticket[0] + 3)
    const h = board([5, 3, 5])
    h.wheels[1].tiers[1] = 1
    h.wheels[1].strip[0] = 2
    h.wheels[1].tiers[0] = 5
    expect(scoreBoard(h, empty()).hits).toEqual([])
  })
  it('finishes a one-spin task with five Lemons and one basket even with Double Harvest', () => {
    const g = createGame(87)
    const w = g.wheels[0]
    w.strip.splice(0, 3, 0, 1, 2)
    w.tiers[2] = 1
    w.module = 'harvest'
    expect(counts(g)[0]).toBe(5)
    const result = spin(g)!
    expect(result.collected![0]).toBe(8)
    expect(result.completed).toContainEqual(expect.objectContaining({ kind: 'include', fruit: 0, progress: 6 }))
  })
  it.each(WILD_ORDER.map((f, i) => [f, i + 1]))(
    'lets a tier-gated Cherry match fruit %i at tier %i without passing on its power',
    (f, t) => {
      const g = board([f, 3, f, (f + 1) % 6, 2, 0, 1])
      const w = g.wheels[1]
      w.tiers[1] = t - 1
      expect(scoreBoard(g, empty()).hits).toEqual([])
      w.tiers[1] = t
      expect(scoreBoard(g, empty()).hits).toMatchObject([{ fruit: f, tier: 0, length: 3, wilds: [1] }])
      expect(counts(g)[3]).toBe(g.wheels.filter((x) => x.strip[1] === 3).length)
    },
  )
  it('chooses the best non-overlapping wins and never invents a fruit from pure Cherries', () => {
    const g = board([0, 0, 3, 5, 5, 1, 2])
    g.wheels[2].tiers[1] = 5
    expect(scoreBoard(g, empty()).hits).toMatchObject([{ start: 2, fruit: 5, paid: 100 }])
    g.wheels[0].strip[1] = 3
    g.wheels[1].strip[1] = 3
    g.wheels[0].tiers[1] = g.wheels[1].tiers[1] = 5
    g.wheels[3].strip[1] = 1
    g.wheels[4].strip[1] = 2
    expect(scoreBoard(g, empty()).hits).toMatchObject([{ fruit: 3, length: 3, paid: 88 }])
    g.wheels[3].dry = g.wheels[3].strip.map((_, k) => k === 1)
    expect(scoreBoard(g, empty()).hits).toMatchObject([{ fruit: 3, length: 3 }])
  })
  it('counts an intersecting Blueberry once and applies the multiplier only to other fruits', () => {
    const g = board([0, 0, 0, 2, 5, 5, 5])
    g.lines = [1, 3, 4]
    g.wheels.forEach((w, i) => {
      w.strip[0] = 1 - (i % 2)
      w.strip[2] = 1 - (i % 2)
    })
    g.wheels[5].tiers[1] = 2
    expect(scoreBoard(g).hits[0].paid).toBe(12)
    g.wheels[1].strip[0] = 5
    g.wheels[1].tiers[0] = 3
    expect(scoreBoard(g, empty()).hits).toMatchObject([
      { fruit: 0, royal: 2, paid: 24 },
      { fruit: 5, paid: 110 },
    ])
    g.wheels[2].strip[2] = 5
    g.wheels[2].tiers[2] = 3
    expect(scoreBoard(g).hits[0]).toMatchObject({ royal: 2, paid: 24 })
    g.lines = [0, 1, 2]
    g.wheels.forEach((_, i) => hold(g, i))
    spin(g)
    expect(restore(serialize(g))).toEqual(g)
  })
  it('picks the strongest effective Blueberry per streak for both payout and animation', () => {
    const g = board([0, 0, 0, 2, 1, 1, 1])
    for (const i of [0, 2, 5]) {
      g.wheels[i].strip[0] = 5
      g.wheels[i].tiers[0] = 4
    }
    g.wheels[2].module = 'boost'
    g.wheels[5].module = 'royal'
    const hits = scoreBoard(g).hits
    expect(hits).toMatchObject([{ royal: 5, paid: 60 }, { royal: 6, paid: 126 }])
    expect(matchPowers(g, hits[0]).berry).toMatchObject({ wheel: 2, row: 0 })
    expect(matchPowers(g, hits[1]).berry).toMatchObject({ wheel: 5, row: 0 })
  })
})
