import { expect, it } from 'vitest'
import { kick, reelMotion, settle } from './reel'

it('doubles the time to rest, including the final gamble delay', () => {
  for (const suspense of [0, 0.48]) {
    for (let i = 0; i < 7; i++) {
      const { duration, land } = reelMotion(i, 0, 15, suspense)
      expect(duration + kick + settle).toBeCloseTo(land)
      expect(land).toBeCloseTo(2 * (0.882 + 0.156 * i + suspense))
    }
  }
})

it('adds complete turns and brakes onto the chosen symbol from every offset', () => {
  for (let i = 0; i < 7; i++) {
    for (let offset = 0; offset < 15; offset++) {
      const { distance, ease } = reelMotion(i, offset, 15, 0)
      expect(distance).toBeGreaterThanOrEqual(15)
      expect(distance % 15).toBe(offset)
      expect(ease(0)).toBe(0)
      expect(ease(1)).toBe(1)
      expect(ease(0.01)).toBeLessThan(0.01)
      expect(ease(0.99)).toBeGreaterThan(0.99)
    }
  }
})
