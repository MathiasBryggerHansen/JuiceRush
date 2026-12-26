import { expect, it } from 'vitest'
import { createGame, createRun, juiceLine, LINES, regularCollection, slot } from '../engine/game'
import { harvestFlows, payoutPath, taskFlows } from './collection'

it('sends the task and every paid bonus from the card through the top screen to separate tanks', () => {
  const task = { ...createGame(2).tasks[0], fruit: 5, reward: 70, bonus: [10, 10, 0, 5, 0, 0] }
  const flows = taskFlows(task)
  expect(flows.map((f) => [f.fruit, f.amount])).toEqual([
    [5, 70],
    [0, 10],
    [1, 10],
    [3, 5],
  ])
  const card = { x: 1120, y: 497 }
  const top = { y: 20, height: 110 }
  for (const [i, flow] of flows.entries()) {
    expect(flow.arrival).toBeGreaterThan(flows[i - 1]?.arrival ?? 0)
    expect(flow.arrival).toBeLessThan(1)
    const port = { x: 266, y: 262 + flow.fruit * 56 }
    const path = payoutPath(card, port, top, false, flow.lane)
    expect(path(0)).toEqual(card)
    expect(path(1).x).toBeCloseTo(port.x)
    expect(path(1).y).toBeCloseTo(port.y)
    for (let j = 0; j <= 100; j++) {
      const { x, y } = path(j / 100)
      if (x > 312 && x < 970) expect(y).toBeLessThan(top.y + top.height)
    }
  }
})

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
