import { expect, it } from 'vitest'
import { createGame, spin } from '../engine/game'
import { legendaryPlan } from './challenge'

it.each([1, 8])('counts fruit on their actual reel stops, seed %i', (rng) => {
  const after = createGame(6513)
  spin(after)
  after.rng = rng
  const landed = structuredClone(after)
  const bet = spin(after, 80)!.gamble!
  landed.wheels.forEach((wheel, i) => (wheel.stop = after.wheels[i].stop))
  const lands = [1, 1.5, 2, 2.5, 3, 3.5, 4.5]
  const plan = legendaryPlan(landed, bet, lands, 0.5, 0.42)
  for (const target of plan.targets) {
    expect(target.hits).toHaveLength(bet.collected[target.fruit])
    for (const hit of target.hits) expect(hit.at).toBe(lands[hit.wheel])
  }
  expect(plan.won).toBe(rng === 8)
  if (plan.won) {
    const kiwi = plan.targets[1]
    expect(kiwi.hits.filter(h => h.at < plan.finish)).toHaveLength(kiwi.goal - 1)
    expect(plan.duration - plan.finish).toBeCloseTo(8 * plan.victory)
  }
})
