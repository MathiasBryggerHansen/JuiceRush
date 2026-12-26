import { describe, expect, it } from 'vitest'
import {
  concentrate,
  createGame,
  createRun,
  spin,
  cost,
  sum,
  hold,
  decline,
  juiceWheel,
  lockPreview,
  scoreBoard,
  kiwiFlavor,
  collectionCounts,
  landedBoard,
} from '../game'
import { serialize, restore } from '../save'
import { activeModules as moduleIds, install, levelOdds, needsFruit, modules } from '../modules'
import { spinLevel } from '../game'
import { chooseCard } from '../levels'

describe('on the house', () => {
  it('keeps prizes but defers tickets, clocks, challenges and Overflow through reloads', () => {
    let g = createRun(52)
    g.juice.fill(5000)
    const tasks = structuredClone(g.tasks)
    for (let i = 0; i < 3; i++) {
      const bank = sum(g.juice)
      const r = spin(g)!
      expect(r.free).toBe(true)
      expect(r.offer).toBeUndefined()
      expect(sum(r.cost)).toBe(0)
      expect(sum(g.juice)).toBe(bank + r.total)
      expect(g.tasks).toEqual(tasks)
      g = restore(serialize(g))!
    }
    expect(g.levelSpins).toBe(3)
    expect(cost(g).reduce((a, b) => a + b)).toBe(21)
    expect(spin(g)!.offer?.overflow).toBeGreaterThan(0)
    expect(g.tasks).not.toEqual(tasks)
    expect(restore(serialize(createGame(11)))?.freeSpins).toBeUndefined()
  })
  it('requires three paths and locks Pump until all three free spins finish', () => {
    const g = createRun(1)
    g.lines = []
    expect(spin(g)).toBeNull()
    g.lines = [0, 1, 2]
    g.juice.fill(25)
    for (let i = 0; i < 3; i++) {
      const before = structuredClone(g)
      expect(lockPreview(g, 0)).toMatchObject({ ready: false, transfers: [] })
      expect(juiceWheel(g, 0)).toEqual([])
      expect(g).toEqual(before)
      expect(spin(g)!.free).toBe(true)
    }
    expect(juiceWheel(g, 0).length).toBeGreaterThan(0)
  })
})

describe('wheel progression', () => {
  it.each(moduleIds)('installs, persists and plays with %s', (id) => {
    const g = createGame(52)
    g.levelSpins = g.stats.spins = 20
    g.levelTasks = g.stats.completed = 4
    g.levelScore = 300
    expect(spinLevel(g, 0)).toBe(true)
    const roll = g.levelRoll!
    roll.options = [id, ...moduleIds.filter((k) => k !== id).slice(0, 2)]
    expect(install(g, 3, id, needsFruit(id) ? 5 : undefined)).toBe(true)
    expect(install(g, 2, id)).toBe(false)
    expect(restore(serialize(g))).toEqual(g)
    expect(chooseCard(g, 0)).toBe(true)
    expect(g.wheels[3].module).toBe(id)
    hold(g, 3)
    const twin = restore(serialize(g))!
    expect(spin(g)).toEqual(spin(twin))
    expect(restore(serialize(g))).toEqual(g)
  })
  it.each([1, 2, 4, 8, 16])('quotes the free upgrade at %i× target on a locked board', (factor) => {
    const stake = 0
    const g = createGame(12)
    g.coins = 810
    g.levelSpins = g.stats.spins = 20
    g.levelTasks = g.stats.completed = 4
    g.levelScore = 300
    g.levelScore *= factor
    g.locks = [0, 1, 2, 3, 4, 5, 6]
    const before = serialize(g)
    const odds = levelOdds(g, stake)
    expect(serialize(g)).toBe(before)
    expect(chooseCard(g, 0)).toBe(false)
    expect(spinLevel(g, stake)).toBe(true)
    expect(g.coins).toBe(810 - stake)
    expect(odds[g.levelRoll!.rank]).toBe(1)
    expect(modules[g.levelRoll!.options[0]][0]).toBe(g.levelRoll!.rank)
    expect(new Set(g.levelRoll!.options).size).toBe(3)
    expect(restore(serialize(g))).toEqual(g)
    expect(spinLevel(g, stake)).toBe(false)
  })
  it('extends Orange to every row on the same and adjacent reels with Cross Pollination', () => {
    const g = createGame(1)
    g.wheels[3].tiers[0] = 2
    for (const w of g.wheels) {
      w.strip[2] = 4
      w.tiers[2] = 1
    }
    expect(concentrate(g, 2, 2)).toBeUndefined()
    g.wheels[3].module = 'citrus'
    for (const i of [2, 3, 4])
      expect(concentrate(g, i, 2)).toEqual({ wheel: 3, row: 0, percent: 20 })
    expect(concentrate(g, 1, 2)).toBeUndefined()
    expect(concentrate(g, 5, 2)).toBeUndefined()
  })
  it('keeps the task discount without discounting the coin price', () => {
    const g = createGame(1)
    g.wheels[1].module = 'citrus'
    g.wheels[1].strip[0] = 1
    g.wheels[1].tiers[0] = 3
    expect(lockPreview(g, 0).discount).toBe(0)
    g.boosts = [1]
    expect(lockPreview(g, 0).discount).toBe(50)
    g.juice.fill(14)
    expect(juiceWheel(g, 0).map((t) => t.amount)).toEqual([13, 13, 13])
    expect(g.coins).toBe(400 - 15)
  })
  it('keeps Fresh Squeeze income separate from the Kiwi cooldown boost', () => {
    const g = createGame(12)
    g.wheels[0].module = 'kiwi'
    g.boosts = [4]
    g.wheels[0].dry = g.wheels[0].strip.map((_, k) => k === 2)
    hold(g, 0)
    expect(kiwiFlavor(g).income).toEqual([0, 4, 0, 4, 0, 0])
    expect(spin(g)!.flavor).toEqual([0, 4, 0, 4, 0, 0])
  })
  it('triples Collect without changing Use, price or challenge counts', () => {
    const g = createGame(123)
    g.wheels[0].module = 'harvest'
    g.tasks[0].goal = 16
    g.boosts = [2]
    expect(collectionCounts(g)[3]).toBe(4)
    expect(cost(g)[3]).toBe(4)
    spin(g)
    expect(g.tasks[0].progress).toBe(15)
    expect(g.tasks[1].progress).toBe(4)
    expect(restore(serialize(g))).toEqual(g)
  })
  it('rounds legacy Collect progress when restoring a run', () => {
    const g = createGame(123)
    g.tasks[0].progress = 8.6
    expect(restore(serialize(g))?.tasks[0].progress).toBe(9)
  })
  it('applies local Wild tiers, line bonuses and task multipliers only where eligible', () => {
    const g = createGame(12)
    g.lines = [0, 3]
    g.wheels.forEach((w, i) => w.strip.fill([0, 3, 0, 1, 2, 4, 5][i]))
    g.wheels[1].module = 'cherry'
    g.boosts = [0, 5]
    const hits = scoreBoard(g).hits
    expect(hits.map((h) => h.multiplier)).toEqual([3, 9])
    expect(hits.map((h) => h.paid)).toEqual([54, 162])
    delete g.wheels[1].module
    expect(scoreBoard(g).hits).toHaveLength(0)
    g.boosts = [3]
    expect(scoreBoard(g).hits).toHaveLength(2)
    expect(landedBoard(g.wheels, true)[1][0].wild).toBe(5)
  })
})

describe('special tasks', () => {
  it('rewards concurrent tasks together for the next two regular turns', () => {
    const g = createGame(15)
    g.tasks[0].goal = g.tasks[1].goal = 1
    g.tasks[0].special = g.tasks[1].special = true
    expect(spin(g)!.boosts).toBeUndefined()
    expect(restore(serialize(g))?.boosts).toEqual([3, 0])
    decline(g)
    expect(spin(g)!.boosts).toEqual([3, 0])
    expect(g.boostTurns).toEqual([1, 0, 0, 1, 0, 0])
    decline(g)
    expect(spin(g)!.boosts).toEqual([3, 0])
    expect(g.boosts ?? []).not.toContain(3)
  })
  it('does not consume or apply a banked boost during a challenge', () => {
    const g = createGame(52)
    expect(spin(g)!.offer).toBeDefined()
    g.boosts = [1, 4, 5]
    expect(lockPreview(g, 0, 80).discount).toBe(0)
    hold(g, 0)
    const r = spin(g, 80)!
    expect(r.gamble).toBeDefined()
    expect(r.flavor).toBeUndefined()
    expect(r.boosts).toBeUndefined()
    expect(restore(serialize(g))?.boosts).toEqual([1, 4, 5])
  })
})
