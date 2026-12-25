import { expect, it } from 'vitest'
import { createGame, juiceWheel, slot } from '../engine/game'
import { pumpMotion } from '../render/pumpMotion'
import { planPump } from './pumpPlan'

const palette = ['#fa0', '#f60', '#a5f', '#f04', '#af0', '#08f']

function setup(balances: number[], beat = 0.48) {
  const game = createGame(52)
  game.juice = balances
  const before = game.wheels[2]
  const moves = juiceWheel(game, 2)
  const plan = planPump(before, moves, beat, palette, 123)
  return { plan, wheel: game.wheels[2], moves }
}

it('reveals exactly the tiers purchased and shows the actual juice savings', () => {
  const { plan, wheel, moves } = setup([130, 112, 123, 128, 124, 115])
  const { show } = pumpMotion(plan)
  expect(plan.saved).toBe(75)
  expect(plan.rows.map((r) => r.fruit)).toEqual([2, 4, 3])
  for (const [i, move] of moves.entries()) {
    expect(plan.hits[i]).toHaveLength(move.gained)
    for (const t of plan.hits[i]) {
      expect(show(t).levels[i]).toBe(show(t - 0.001).levels[i] + 1)
    }
    expect(show(plan.finish).levels[i]).toBe(wheel.tiers[slot(wheel, move.row)])
  }
  expect(show(plan.finish).progress).toBe(1)
  expect(plan.drain).toBeGreaterThan(plan.finish)
})

it('keeps the same fruit in both quality modes when only one row upgrades', () => {
  const { plan } = setup([0, 0, 124, 0, 0, 0])
  const { show, particles } = pumpMotion(plan)
  expect(plan.rows).toHaveLength(1)
  expect(plan.centers[0]).toBe(931)
  const state = show(2.52 + 0.42 * (plan.finish - 2.52))
  const rich = particles(state, false)
  const light = particles(state, true)
  const impact = show(plan.hits[0][0] + 0.12)
  expect(particles(impact, true).length).toBeLessThan(particles(impact, false).length)
  expect(light.slice(-7)).toEqual(rich.slice(-7))
  expect(light.at(-1)).toBe(0)
  expect(rich.every(Number.isFinite)).toBe(true)
})

it('lengthens the tier build for slower beats and higher upgrades', () => {
  const three = [130, 112, 123, 128, 124, 115]
  const { plan } = setup(three)
  expect(setup(three, 0.6).plan.finish).toBeGreaterThan(plan.finish)
  expect(setup(three.map(() => 30)).plan.finish).toBeLessThan(plan.finish)
})
