import { expect, it } from 'vitest'
import { kick, reelMotion, settle } from './reel'

it('keeps the reveal on the same downbeat with one to seven moving reels', () => {
  for (const challenge of [false, true]) {
    for (let count = 1; count <= 7; count++) {
      let previous = 0
      for (let order = 0; order < count; order++) {
        const { duration, land } = reelMotion(order, count, 0, 15, challenge)
        expect(duration + kick + settle).toBeCloseTo(land)
        expect(land).toBeGreaterThan(previous)
        previous = land
      }
      expect(previous).toBeCloseTo(challenge ? 4.6 : 3.6)
    }
  }
})

it.each([false, true])('brakes onto every chosen symbol (challenge %s)', (challenge) => {
  for (let i = 0; i < 7; i++) {
    for (let offset = 0; offset < 15; offset++) {
      const { distance, ease } = reelMotion(i, 7, offset, 15, challenge)
      expect(distance).toBeGreaterThanOrEqual(15)
      expect(distance % 15).toBe(offset)
      expect(ease(0)).toBe(0)
      expect(ease(1)).toBe(1)
      expect(ease(0.01)).toBeLessThan(0.01)
      expect(ease(0.99)).toBeGreaterThan(0.99)
    }
  }
})

it('spaces the last challenge clicks farther apart on exact fruit crossings', () => {
  for (let offset = 0; offset < 15; offset++) {
    const { ticks, duration, distance, ease, speed } = reelMotion(0, 1, offset, 15, true)
    expect(ticks).toHaveLength(3)
    expect(ticks[0]).toBeGreaterThan(3.4)
    expect(ticks[2] - ticks[1]).toBeGreaterThan(ticks[1] - ticks[0])
    expect(duration - ticks[2]).toBeGreaterThan(ticks[2] - ticks[1])
    ticks.forEach((time, i) => {
      expect(distance * (1 - ease(time / duration))).toBeCloseTo(3 - i)
      expect(speed(time)).toBeLessThan(speed(time - 0.1))
    })
  }
  expect(reelMotion(0, 2, 0, 15, true).ticks).toEqual([])
  expect(reelMotion(0, 1, 0, 15, false).ticks).toEqual([])
})
