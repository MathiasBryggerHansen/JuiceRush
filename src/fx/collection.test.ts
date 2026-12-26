import { expect, it } from 'vitest'
import { createGame, createRun, juiceLine, LINES, regularCollection, slot } from '../engine/game'
import { harvestFlows } from './collection'

it('routes only the marked line on regular and free spins', () => {
  for (const create of [createRun, createGame]) {
    const g = create(20)
    const line = juiceLine(g)
    const flows = harvestFlows(g, line)
    expect(flows).toHaveLength(7)
    expect(flows.every((c) => c.primary && !c.vortex && LINES[line][c.wheel] === c.row)).toBe(true)
    expect(regularCollection(g)).toEqual(g.juice.map((_, f) => flows.filter((c) => c.fruit === f).length))
    expect(harvestFlows(g)).toEqual([])
    g.lines = g.lines.filter((i) => i !== line)
    expect(harvestFlows(g, line)).toEqual([])
  }
})

it('uses Vortex only for boosted sources, with one spiral per physical basket', () => {
  const g = createGame(20)
  const line = juiceLine(g)
  const w = g.wheels[0]
  const k = slot(w, LINES[line][0])
  w.strip[k] = 2
  w.tiers[k] = 5
  g.wheels[1].module = 'harvest'
  const flows = harvestFlows(g, line)
  const basket = flows.filter((c) => !c.wheel)
  expect(basket.map((c) => c.fruit)).toEqual([0, 1, 2, 3, 4, 5])
  expect(basket.filter((c) => c.primary)).toHaveLength(1)
  expect(flows.every((c) => c.vortex === c.wheel < 2)).toBe(true)
  g.boosts = [2]
  expect(harvestFlows(g, line).every((c) => c.vortex && c.start < c.arrival && c.arrival < 1)).toBe(true)
})
