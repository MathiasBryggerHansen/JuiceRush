import { expect, it } from 'vitest'
import { linkScreens, mixPlan } from './mix'

it('introduces each family on its world and escalates the mix without back-to-back repeats', () => {
  const first = ['surf', 'surf', 'surf', 'swirl', 'swirl', 'blocks', 'lines', 'burst', 'split', 'burst']
  let last = 0
  for (let level = 1; level <= 10; level++) {
    const plans = Array.from({ length: 20 }, (_, turn) => mixPlan(19, level, turn))
    expect(plans[0].kind).toBe(first[level - 1])
    expect(plans[0].intensity).toBeGreaterThan(last)
    last = plans[0].intensity
    const kinds = plans.map((p) => p.kind)
    for (let i = 1; i < kinds.length; i++) expect(kinds[i]).not.toBe(kinds[i - 1])
    if (level <= 5) expect(kinds.every((k) => ['surf', 'wave', 'cut', 'swirl', 'twin'].includes(k))).toBe(true)
    if (level === 10)
      expect(new Set(kinds)).toEqual(new Set(['burst', 'blocks', 'split', 'lines', 'cut', 'wave', 'twin']))
    expect(plans.some((p) => p.extra)).toBe(level >= 4)
    expect(plans.some((p) => p.mirrored)).toBe(true)
  }
})

it('changes partners and leaves the target panel and upgrade controls available', () => {
  for (const portrait of [true, false]) {
    for (const level of [1, 4, 7, 10]) {
      const pairs = new Set()
      for (let turn = 0; turn < 20; turn++) {
        const plan = mixPlan(312, level, turn)
        const normal = linkScreens(plan, portrait, false, false, false)
        expect(new Set(normal).size).toBe(plan.extra ? 4 : 2)
        pairs.add(normal.slice(0, 2).join('/'))
        expect(linkScreens(plan, portrait, true, false, false)).not.toContain('right')
        expect(linkScreens(plan, portrait, false, true, false)).not.toContain('deck')
        expect(linkScreens(plan, portrait, true, true, false)).toEqual(expect.arrayContaining(['top', 'left']))
        expect(linkScreens(plan, portrait, true, false, true)).toEqual(['left', 'deck'])
      }
      expect(pairs.size).toBeGreaterThanOrEqual(3)
    }
  }
})
