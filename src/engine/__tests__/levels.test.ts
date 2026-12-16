import { describe, expect, it } from 'vitest'
import {
  cost,
  counts,
  createGame,
  decline,
  hold,
  juiceWheel,
  lockPreview,
  press,
  spin,
  withdrawPreview,
  withdrawWheel,
  type Game,
} from '../game'
import { chooseCard, draft, levelOf, offeredCards, pending, rulesFor, levelLength } from '../levels'
import { restore, serialize } from '../save'
import { bestCollectionPlan } from '../legendary'

function onLastSpin(seed = 1) {
  const g = createGame(seed)
  g.stats.spins = g.levelSpins = levelLength - 1
  return g
}
function gamble(g: Game) {
  const offer = g.last!.offer!
  const { lines, locks } = bestCollectionPlan(g, offer)
  g.lines = lines
  g.locks = locks
  return spin(g, offer.overflow ? undefined : 80)!
}
describe('persistent level progression', () => {
  it('offers three distinct tradeoffs without reversing a power already chosen', () => {
    const power = (id: string) => id.replace(/Up$|Down$/, '')
    const conflicts: Record<string, string> = {
      kiwiUp: 'Kiwi', zestUp: 'Lemon', orangeUp: 'Orange', royalUp: 'Blueberry',
    }
    for (let seed = 0; seed < 100; seed++) {
      const active: string[] = []
      for (let level = 2; level <= 16; level++) {
        const cards = draft(seed, level, active)
        expect(new Set(cards.map(([good]) => good)).size).toBe(3)
        expect(new Set(cards.map(([, bad]) => bad)).size).toBe(3)
        const used = new Set(active.map(power))
        for (const [good, bad] of cards) {
          expect(power(good)).not.toBe(power(bad))
          expect(conflicts[good]).not.toBe(bad)
          expect(good).not.toBe('boost' + bad)
          for (const id of [good, bad]) {
            if (/Up$|Down$/.test(id)) expect(used.has(power(id))).toBe(false)
          }
        }
        active.push(...cards[(seed + level) % 3])
      }
    }
  })
  it('counts completed paid turns only and restores a pending draft without consuming the next roll', () => {
    const g = onLastSpin()
    const payment = cost(g)
    expect(spin(g)!.cost).toEqual(payment)
    expect(pending(g)).toBe(true)
    const copy = restore(serialize(g))!
    const cards = offeredCards(g)
    expect(cards.length).toBe(3)
    expect(offeredCards(copy)).toEqual(cards)
    expect(chooseCard(g, 3)).toBe(false)
    expect(spin(g)).toBeNull()
    expect(press(g)).toBe(false)
    expect(juiceWheel(g, 1)).toEqual([])
    expect(withdrawWheel(g, 1)).toEqual([])
    expect(g).toEqual(copy)
    expect(chooseCard(g, 1)).toBe(true)
    expect(chooseCard(g, 2)).toBe(false)
    expect(g.rng).toBe(copy.rng)
    expect(levelOf(g)).toBe(2)
    expect(g.levelSpins).toBe(0)
    expect(g.cards).toEqual([cards[1]])
    expect(rulesFor(g).cost.slice().sort()).toEqual([2, 2, 2, 2, 2, 3])
    expect(cost(g)).toEqual(counts(g).map((count, f) => count * rulesFor(g).cost[f]))
    expect(rulesFor(copy).cost).toEqual([1, 1, 1, 1, 1, 1])
    expect(restore(serialize(g))).toEqual(g)
    g.cards[0][0] = 'nonsense'
    expect(restore(serialize(g))).toBeNull()
  })
  it('settles an offer from spin 20 before drafting on either resolution path', () => {
    const g = onLastSpin(21)
    expect(spin(g)!.offer).toBeDefined()
    expect(offeredCards(g)).toEqual([])
    expect(spin(g)).toBeNull()
    const skipped = structuredClone(g)
    expect(decline(skipped)).toBe(true)
    expect(gamble(g).gamble).toBeDefined()
    expect(g.stats.spins).toBe(21)
    expect(g.levelSpins).toBe(20)
    expect(offeredCards(skipped)).toEqual(offeredCards(g))
    expect(chooseCard(g, 0)).toBe(true)
    expect(restore(serialize(g))).toEqual(g)
  })
  it('keeps pressure, powers and stake multipliers valid across repeated late drafts', () => {
    let g = createGame(52)
    for (let i = 1; i <= 26; i++) {
      g.stats.spins += 19
      g.levelSpins = 19
      g.juice.fill(10000)
      const result = spin(g)!
      if (result.offer) {
        expect(restore(serialize(g))).toEqual(g)
        expect(gamble(g).gamble).toBeDefined()
      }
      const cards = offeredCards(g)
      expect(cards).toHaveLength(3)
      const which = cards.findIndex((c) => c.includes('legendaryUp'))
      expect(chooseCard(g, which >= 0 ? which : i % 3)).toBe(true)
      const loaded = restore(serialize(g))
      expect(loaded).toEqual(g)
      g = loaded!
      expect(rulesFor(g).cost.every((c) => c >= levelOf(g))).toBe(true)
    }
  })
  it('does not reprice past Pump purchases and uses the reduced price for new receipts', () => {
    const g = createGame(1)
    g.juice.fill(35)
    juiceWheel(g, 1)
    expect(withdrawPreview(g, 1).transfers[0].amount).toBe(10)
    g.pours = []
    g.cards = [['pumpUp', 'Blueberry']]
    expect(withdrawPreview(g, 1).transfers[0].amount).toBe(10)
    g.juice.fill(35)
    const plan = lockPreview(g, 3)
    expect(plan.transfers.every((t) => t.amount === 20)).toBe(true)
    expect(juiceWheel(g, 3)).toEqual(plan.transfers)
    expect(withdrawPreview(g, 3).transfers.find((t) => t.fruit === 0)?.amount).toBe(8)
  })
  it('adopts pre-level saves without charging for past challenges', () => {
    const g = createGame(5)
    hold(g, 0)
    g.stats.spins = 113
    const old = JSON.parse(serialize(g))
    delete old.levelSpins
    delete old.cards
    expect(restore(JSON.stringify(old))).toEqual(g)
  })
})
