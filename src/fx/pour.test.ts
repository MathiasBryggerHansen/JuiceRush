import { expect, it } from 'vitest'
import { createGame, hold, lockPreview } from '../engine/game'
import { loadLevel, pourSequence, reservoirLevel } from './pour'

it('lights one chamber tick per Overflow threshold independently of Pump prices', () => {
  expect([0, 200, 500, 1000, 2000, 5000, 5100].map(reservoirLevel)).toEqual([0, .2, .4, .6, .8, 1, 1])
  expect(reservoirLevel(50)).toBe(.1)
  expect(reservoirLevel(50)).not.toBe(loadLevel(50))
})

it('shows a visible drop for a partial Pump at every tier', () => {
  expect(loadLevel(0)).toBe(0)
  for (const balance of [45, 200, 500, 1350, 4000]) {
    const g = createGame(42)
    g.juice[0] = balance
    const remaining = lockPreview(g, 1).juice[0]
    expect(remaining).toBeGreaterThan(0)
    expect(loadLevel(balance) - loadLevel(remaining)).toBeGreaterThan(0.05)
  }
  expect(loadLevel(10000)).toBeGreaterThan(loadLevel(5000))
  expect(loadLevel(Number.MAX_SAFE_INTEGER)).toBeLessThanOrEqual(1)
})

function plan(amount: number) {
  const g = createGame(42)
  hold(g, 1)
  g.juice[0] = amount
  const { wheel, transfers } = lockPreview(g, 1)
  const sequence = pourSequence(g.wheels[1], transfers[0])
  const final = sequence.sample(sequence.end + 1)
  expect(final.tier).toEqual(wheel.tiers[0])
  expect(final.used).toEqual(transfers[0].amount)
  for (const step of sequence.steps)
    expect(sequence.sample(step.end).used).toBeLessThanOrEqual(transfers[0].amount)
  return sequence
}

it('fills slowly, accelerates across tiers and holds the last full bar before revealing', () => {
  const p = plan(5000)
  const first = p.steps[0]
  expect(p.sample((first.start + first.end) / 2).fill).toBeLessThan(0.35)
  const intervals = p.steps.slice(0, -1).map((s) => s.end - s.start)
  expect(intervals.every((t, i) => !i || t < intervals[i - 1])).toBe(true)
  expect(p.sample(p.reveal - 0.05).fill).toBe(1)
  expect(p.sample(p.reveal).tier).toBe(5)
  expect(p.strength).toBeGreaterThan(plan(300).strength)
  expect(plan(150).strength).toBeGreaterThan(plan(50).strength)
  expect(plan(3000000000000).end).toBeLessThan(4)
})

it('shows intermediate evolutions while counting up to the single final price', () => {
  const jump = plan(675)
  expect(jump.steps.map((s) => s.used)).toEqual([0, 25, 75, 225, 675])
  expect(plan(674).steps.at(-1)?.used).toBe(225)
})
