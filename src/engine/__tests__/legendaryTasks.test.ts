import { describe, expect, it } from 'vitest'
import { advanceBoosts, durations, turnsLeft } from '../effects'
import {
  collectionCounts, createGame, decline, empty, hold, LINES, regularCollection, scoreBoard, spin,
  spinLevel, type Task,
} from '../game'
import { newTask } from '../tasks'
import { taskSupply } from '../collection'
import { restore, serialize } from '../save'
import { spinOdds } from '../spinOdds'

describe('Intrinsic fruit values', () => {
  it('counts all real tiers on the winning streak and only the strongest Zest', () => {
    const g = createGame(87)
    g.lines = [3]
    g.wheels.forEach((w, i) => {
      w.strip.fill(i < 3 ? 0 : i % 2 + 1)
      w.tiers[LINES[3][i]] = [5, 2, 1][i] ?? 0
    })
    expect(regularCollection(g)[0]).toBe(11)
    expect(collectionCounts(g)[0]).toBe(3)
    expect(scoreBoard(g).hits[0]).toMatchObject({ tier: 8, zest: 8, paid: 134 })
    g.wheels[1].strip[1] = 3
    expect(scoreBoard(g).hits[0]).toMatchObject({ tier: 6, wilds: [1], paid: 125 })
  })

  it('uses the physical tier for basket value and the effective tier for contents', () => {
    const g = createGame(19)
    g.lines = [1, 3, 4]
    for (const w of g.wheels) w.strip.fill(0)
    const w = g.wheels[1]
    w.strip[1] = 2
    w.tiers[1] = 2
    w.module = 'overclock'
    expect(regularCollection(g)).toEqual([21, 3, 9, 3, 0, 0])
    expect(collectionCounts(g)).toEqual([21, 3, 3, 3, 0, 0])
    w.module = 'harvest'
    g.boosts = [2]
    expect(regularCollection(g)).toEqual([72, 18, 54, 0, 0, 0])
    expect(collectionCounts(g)[2]).toBe(3)
  })
})

describe('Legendary tasks', () => {
  it('freezes supply until the next level and raises difficulty on issue', () => {
    const g = createGame(1)
    const goal = () => newTask(g, 'collect', 0, false).goal
    const base = goal()
    g.wheels.forEach(w => w.tiers.fill(4))
    expect(goal()).toBe(base)
    g.supply = taskSupply(g)
    expect(goal()).toBeGreaterThan(base * 4)
    expect(newTask(g, 'collect', 0, true).goal).toBe(Math.round(goal() * 1.1))
    expect(newTask(g, 'include', 1, true).left).toBeLessThan(newTask(g, 'include', 1, false).left)
  })

  it('requires the marked line to progress, still spends a spin and preserves old saves', () => {
    const g = createGame(12)
    g.lines = [0, 1, 2]
    const t = newTask(g, 'collect', 0, true)
    t.line = 4
    t.progress = 1
    t.goal = 99
    g.tasks[0] = t
    g.wheels.forEach(w => w.strip.fill(0))
    const loaded = restore(serialize(g))!
    expect(loaded.tasks[0].line).toBe(4)
    spin(loaded)
    expect(loaded.tasks[0]).toMatchObject({ progress: 1, left: 3 })
    g.lines = [0, 1, 4]
    spin(g)
    expect(t.progress).toBe(22)
    const old = createGame(12)
    old.tasks[0].special = true
    expect(restore(serialize(old))).toEqual(old)
    old.tasks[0].line = 5
    expect(restore(serialize(old))).toBeNull()
  })

  it('clears the previous one-spin count when the required line is missing', () => {
    const g = createGame(12)
    g.lines = [0, 1, 2]
    const t = newTask(g, 'include', 0, true)
    Object.assign(t, { line: 4, progress: 2, goal: 3 })
    g.tasks = [t]
    g.wheels.forEach(w => w.strip.fill(0))
    const result = spin(g)!
    expect(result.collected![0]).toBe(21)
    expect(result.completed).toHaveLength(0)
    expect(t).toMatchObject({ progress: 0, left: 2 })
  })

  it('stacks distinct powers, extends repeats and resumes after reload', () => {
    const g = createGame(1)
    const awards = durations.map((_, fruit): Task => ({ ...g.tasks[0], fruit, special: true }))
    advanceBoosts(g, awards)
    expect(g.boostTurns).toEqual(durations)
    const loaded = restore(serialize(g))!
    expect(loaded).toEqual(g)
    advanceBoosts(loaded, [awards[0]])
    expect(loaded.boostTurns).toEqual([3, 1, 1, 1, 2, 0])
    expect(loaded.boosts).toEqual([0, 1, 2, 3, 4])
    for (let i = 0; i < 3; i++) advanceBoosts(loaded, [])
    expect(loaded.boosts).toBeUndefined()
    expect(loaded.boostTurns).toBeUndefined()
    g.boostTurns![0] = -1
    expect(restore(serialize(g))).toBeNull()
  })

  it('loads one-turn legacy boosts and allows consecutive locks for Kiwi', () => {
    const g = createGame(14)
    g.boosts = [4]
    g.wheels[2].cooldown = true
    expect(hold(g, 2)).toBe(true)
    const loaded = restore(serialize(g))!
    expect(turnsLeft(loaded, 4)).toBe(1)
    expect(spin(loaded)!.flavor).toBeUndefined()
    expect(loaded.wheels[2].cooldown).toBe(false)
    expect(turnsLeft(loaded, 4)).toBe(0)
    decline(loaded)
    expect(hold(loaded, 2)).toBe(true)
    spin(loaded)
    expect(loaded.wheels[2].cooldown).toBe(true)
  })

  it('pauses all six effects on challenge and upgrade spins, including the RNG sequence', () => {
    const g = createGame(52)
    expect(spin(g)!.offer).toBeDefined()
    const control = structuredClone(g)
    g.boosts = durations.map((_, f) => f)
    g.boostTurns = [...durations]
    hold(g, 0)
    hold(control, 0)
    expect(spin(g, 80)).toEqual(spin(control, 80))
    expect(g.rng).toBe(control.rng)
    expect(g.boostTurns).toEqual(durations)
    g.levelSpins = g.stats.spins = 20
    g.levelScore = 300
    g.levelTasks = g.stats.completed = 4
    g.wheels[1].cooldown = false
    hold(g, 1)
    expect(spinLevel(g, 0)).toBe(true)
    expect(g.wheels[1].cooldown).toBe(true)
    expect(g.boostTurns).toEqual(durations)
  })

  it.each([3, 5])('counts overlapping wins once for objective %i', f => {
    const g = createGame(4)
    g.lines = [1, 3, 4]
    g.wheels.forEach((w, i) => {
      w.strip.fill(i < 3 ? 1 : 2 + i % 2)
      if (i === 1) {
        w.strip[1] = 3
        w.tiers[1] = 2
        w.strip[0] = 5
      }
      hold(g, i)
    })
    const t = newTask(g, 'match', f, false)
    g.tasks = [t]
    g.juice = empty()
    const r = spin(structuredClone(g))!
    expect(r.hits.filter(h => h.fruit === 1)).toHaveLength(3)
    spin(g)
    expect(t.progress).toBe(1)
  })

  it.each([3, 5])('includes objective %i in stake eligibility only when completed', f => {
    const g = createGame(4)
    g.lines = [0, 1, 2]
    const rows = [
      [1, 3, 3, 4, 0, 2, 4],
      [5, 2, 4, 0, 2, 4, 0],
      [0, 4, 0, 2, 4, 0, 2],
    ]
    g.locks = g.wheels.map((w, i) => {
      w.strip.splice(0, 3, ...rows.map(row => row[i]))
      if (i === 1 || i === 2) w.tiers[0] = 2
      return i
    })
    // Only one Orange is collected. Two wilds complete its match beside a Blueberry.
    g.juice.fill(100)
    g.juice[1] = 0
    const t = newTask(g, 'match', f, false)
    g.tasks = [t]
    t.goal = f === 3 ? 3 : 2
    expect(spinOdds(g)).toBe(0)
    t.goal--
    t.special = true
    t.line = 3
    expect(spinOdds(g)).toBe(0)
    expect(spin(structuredClone(g))!.completed).toHaveLength(0)
    t.line = 0
    expect(spinOdds(g)).toBeCloseTo(.04, 12)
    expect(spin(g)!.completed[0].bonus?.[1]).toBeGreaterThan(0)
  })
})
