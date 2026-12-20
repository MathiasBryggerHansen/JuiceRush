import { expect, it } from 'vitest'
import { arrangements, challengeDuration, victoryBeat } from '../audio/timing'
import { createGame } from '../engine/game'
import { challengeStops } from './challenge'
import { drumPulse } from './marquee'
import { kick, reelMotion, settle } from './reel'

const offer = { fruit: 0, goal: 2, other: 1, otherGoal: 1, tier: 0, multiplier: 2 }
const close = { land: challengeDuration + 4 * victoryBeat, tension: 1, brake: 0.68 }

it('keeps the reveal on the same downbeat with one to seven moving reels', () => {
  for (const challenge of [false, true]) {
    for (let count = 1; count <= 7; count++) {
      const g = createGame(12)
      g.locks = g.wheels.slice(count).map((_, i) => i + count)
      const stops = challenge ? challengeStops(g, g.wheels, offer) : undefined
      let previous = 0
      for (let order = 0; order < count; order++) {
        const { duration, land, speed } = reelMotion(order, count, 0, 15, stops?.[order])
        expect(speed(0.11)).toBeCloseTo(0.5)
        expect(speed(0.22)).toBe(1)
        if (challenge) {
          expect(drumPulse(land)).toBeCloseTo(1)
          expect(drumPulse(land - victoryBeat / 2)).toBe(0)
        }
        expect(duration + kick + settle).toBeCloseTo(land)
        expect(land).toBeGreaterThan(previous)
        previous = land
      }
      expect(previous).toBeCloseTo(challenge ? 4.6 : 3.6)
    }
  }
})

it.each([false, true])('brakes onto every chosen symbol (challenge %s)', (challenge) => {
  const g = createGame(12)
  const stops = challenge ? challengeStops(g, g.wheels, offer) : undefined
  for (let i = 0; i < 7; i++) {
    for (let offset = 0; offset < 15; offset++) {
      const { distance, ease } = reelMotion(i, 7, offset, 15, stops?.[i])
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
    const { ticks, duration, distance, ease, speed, peakRate } = reelMotion(0, 1, offset, 15, close)
    const normal = reelMotion(0, 1, offset, 15, { ...close, land: 4.6 })
    expect(peakRate).toBeCloseTo(normal.peakRate)
    expect(distance % 15).toBe(offset)
    expect(distance * ease(3.71 / duration)).toBeCloseTo(normal.distance * normal.ease(3.71 / normal.duration))
    expect(ticks).toHaveLength(3)
    expect(ticks[0]).toBeGreaterThan(5)
    expect(ticks[2] - ticks[1]).toBeGreaterThan(ticks[1] - ticks[0])
    expect(duration - ticks[2]).toBeGreaterThan(ticks[2] - ticks[1])
    ticks.forEach((time, i) => {
      expect(distance * (1 - ease(time / duration))).toBeCloseTo(3 - i)
      expect(speed(time)).toBeLessThan(speed(time - 0.1))
    })
  }
  expect(reelMotion(0, 1, 0, 15).ticks).toEqual([])
})

it.each(arrangements)('adds one bar for either outcome at $beat seconds per beat', ({ beat }) => {
  const g = createGame(12)
  g.locks = [0, 1, 2, 3, 4]
  for (const w of g.wheels) w.strip.fill(3)
  g.wheels[0].strip[0] = 0
  g.wheels[1].strip[0] = 1
  g.wheels[5].strip[4] = g.wheels[6].strip[4] = 0
  const landed = structuredClone(g.wheels)
  const miss = challengeStops(g, landed, offer, beat)
  expect(miss[0].land).toBeCloseTo(challengeDuration - 4 * beat)
  expect(miss[1].land).toBeCloseTo(challengeDuration + 4 * beat)
  landed[6].stop = 4
  expect(challengeStops(g, landed, offer, beat)).toEqual(miss)
  landed[5].stop = 4
  const secured = challengeStops(g, landed, offer, beat)
  expect(secured[0]).toEqual(miss[0])
  expect(secured[1]).toEqual({ land: 4.6, tension: 0, brake: 0.22 })
})

it('checks joint reachability including dry copies, baskets and repeated crossings', () => {
  const g = createGame(12)
  g.locks = [0, 1, 2, 3, 4, 5]
  for (const w of g.wheels) w.strip.fill(3)
  g.wheels[0].strip[0] = 0
  const last = g.wheels[6]
  last.strip[0] = 0
  last.strip[7] = 1
  const plan = () => challengeStops(g, g.wheels, offer)[0]
  expect(plan().tension).toBe(0)
  last.strip[0] = 2
  last.tiers[0] = 2
  expect(plan().land).toBeCloseTo(6.391)
  last.dry = last.strip.map((_, i) => i === 0)
  expect(plan().tension).toBe(0)
  // Both of these lines cross the same locked Lemon, leaving only Orange.
  g.lines = [0, 1, 3]
  expect(plan().land).toBeCloseTo(6.391)
})
