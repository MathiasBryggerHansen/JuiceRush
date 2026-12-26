import { expect, it } from 'vitest'
import {
  createGame, createRun, empty, hold, juiceLine, juiceWheel, regularCollection,
  regularTicket, spin, toggleLine,
} from '../game'
import { restore, serialize } from '../save'
import { spinOdds } from '../spinOdds'

it('marks a path before play and keeps it through edits, Pump, locks and reloads', () => {
  const g = createRun(20)
  const rng = g.rng
  expect(juiceLine(g)).toBe(2)
  expect(g.rng).toBe(rng)
  toggleLine(g, 2)
  expect(regularCollection(g)).toEqual(empty())
  toggleLine(g, 2)
  hold(g, 0)
  const paid = createGame(20)
  expect(juiceWheel(paid, 0).length).toBeGreaterThan(0)
  expect(juiceLine(paid)).toBe(2)
  expect(juiceWheel(g, 0)).toEqual([])
  expect(juiceLine(restore(serialize(g))!)).toBe(2)
  expect(spin(g)).toMatchObject({ free: true, juiceLine: 2 })
  expect(new Set(Array.from({ length: 20 }, (_, levelSpins) => juiceLine({ ...g, levelSpins }))).size).toBe(5)
  expect(juiceLine({ ...g, levelSpins: 20 })).toBe(-1)
})

it('separates the pre-spin harvest and landed juice from score, combo and task income', () => {
  const g = createGame(20)
  const harvest = regularTicket({ ...g, lines: [2] }).collected
  const tasks = regularTicket(g).collected
  const r = spin(g)!
  expect(r.collected).toEqual(harvest)
  expect(g.tasks[0].progress).toBe(tasks[3])
  expect(r.juiceHits).toMatchObject([{ line: 2, fruit: 0, paid: 12 }])
  expect(r.rewards[0]).toBe(harvest[0] + 12)
  expect(r.combo).toBe(1)
  expect(r.coinWin).toBe(12)
  expect(g.levelScore).toBe(12)
  expect(g.taskHistory).toEqual([12])
  expect(restore(serialize(g))).toEqual(g)
  r.juiceHits![0].line = 1
  expect(restore(serialize(g))).toBeNull()
})

it('converts the full net Blueberry match and excludes Echo, Match and Royal triggers', () => {
  const g = createGame(0)
  g.wheels.forEach((w, i) => {
    w.strip.splice(0, 3, i < 3 ? 5 : i % 2, i % 2, 1 - i % 2)
    hold(g, i)
  })
  g.tasks[1].goal = 100
  g.tasks[2].fruit = 5
  g.wheels[1].module = 'echo'
  const coins = structuredClone(g)
  coins.lines = [0, 1, 2]
  coins.seed = 10 // Both games hold the same board. Only the marked line differs.
  expect(spinOdds(coins)).toBe(0.25)
  expect(spin(coins)?.hits[0]).toMatchObject({ gross: 500, fee: 125, paid: 375 })
  expect(coins.levelScore).toBe(375)
  expect(spinOdds(g)).toBe(0)
  const r = spin(g)!
  expect(r.juiceHits).toMatchObject([{ gross: 500, fee: 125, paid: 375 }])
  expect(r.rewards[5]).toBe(3 + 375)
  expect(r.coinWin).toBe(0)
  expect(g.levelScore).toBe(0)
  expect(g.echoCoins).toBeUndefined()
  expect(g.tasks[2].progress).toBe(0)
  expect(r.offer).toBeUndefined()
})

it('can fund a coin-line Royal offer with a simultaneous Juice Line win', () => {
  const g = createGame(0)
  g.juice[5] = 0
  g.tasks[0].goal = g.tasks[1].goal = 100
  g.wheels.forEach((w, i) => {
    // Middle pays three Blueberries. Top harvests just one, too little to stake.
    w.strip.splice(0, 3, i === 0 ? 5 : i < 3 ? 3 : i % 2, i < 3 ? 5 : 1 - i % 2, i % 2)
    hold(g, i)
  })
  expect(spinOdds(g)).toBe(0)
  g.wheels[1].tiers[0] = g.wheels[2].tiers[0] = 5
  expect(regularCollection(g)[5]).toBe(1)
  expect(spinOdds(g)).toBe(0.25)
  expect(spin(g)?.rewards[5]).toBe(376)
})

it('keeps the next regular mark through an extra challenge spin', () => {
  const g = createGame(21)
  expect(spin(g)?.offer).toBeDefined()
  const next = juiceLine(g)
  expect(next).toBeGreaterThanOrEqual(0)
  const r = spin(g, 80)!
  expect(r.gamble).toBeDefined()
  expect(r.juiceLine).toBeUndefined()
  expect(r.collected).toBeUndefined()
  expect(juiceLine(g)).toBe(next)
})
