import { afterEach, describe, expect, it } from 'vitest'
import { createGame, cost, RULES, overflowRate } from '../src/engine/game'
import { configure, draft, ladder, trial } from './levels'

afterEach(() => {
  configure([])
})
describe('level simulation', () => {
  it('applies costs and resets every shared rule between scenarios', () => {
    const initial = structuredClone(RULES)
    const g = createGame(4)
    const bill = cost(g)
    configure(['double', 'Kiwi', 'flood', 'tasksDown', 'dropsUp', 'life', 'kiwiDown'])
    expect(cost(g)).toEqual(bill.map((n, i) => n * (i === 4 ? 3 : 2)))
    expect(overflowRate(120)).toBe(4)
    configure([])
    expect(RULES).toEqual(initial)
    expect(overflowRate(120)).toBe(0)
  })
  it('replays the exact opening and counts only ordinary spins', () => {
    const [a, , b] = trial(1, true, [['standard'], ['quad', 'kiwiDown'], ['standard']], 20)
    expect(a).toEqual(b)
    expect(a.spins).toBe(20)
    const [first, second] = ladder(1, true, 'cards', true, 2)
    expect(first.choice).toEqual([])
    expect(first.spins).toBe(20)
    expect(second.choice).toHaveLength(2)
  })
  it('offers three distinct choices without cancelling earlier effects', () => {
    const family = (id: string) => id.replace(/Up$|Down$/, '')
    for (let seed = 1; seed <= 100; seed++) {
      const active: string[] = []
      for (let level = 2; level <= 8; level++) {
        const cards = draft(seed, level, active)
        expect(new Set(cards.map((c) => c[0])).size).toBe(3)
        expect(new Set(cards.map((c) => c[1])).size).toBe(3)
        for (const [a, b] of cards) {
          expect(family(a)).not.toBe(family(b))
          expect(active.map(family)).not.toContain(family(a))
          if (b.endsWith('Down')) expect(active.map(family)).not.toContain(family(b))
        }
        active.push(...cards[seed % 3])
      }
    }
  })
})
