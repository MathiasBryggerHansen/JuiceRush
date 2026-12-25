import { expect, it } from 'vitest'
import { createGame, createRun, spin } from '../game'
import { restore, serialize } from '../save'
import { newTask } from '../tasks'

it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])('eases replacements only behind pace in Normal level %i', level => {
  const g = createGame(12)
  g.cards = Array.from({ length: level - 1 }, () => [])
  const first = level === 1 ? 7 : 10
  const goal = (turn: number, done: number) => {
    g.levelSpins = turn - 1
    g.levelTasks = done
    return newTask(g, 'include', 0, false).goal
  }
  const usual = goal(1, 0)
  for (let i = 0; i < 3; i++) {
    const turn = first + i * 4
    expect(goal(turn - 1, i)).toBe(usual)
    expect(goal(turn, i)).toBe(usual - 1)
    expect(goal(turn, 0)).toBe(usual - i - 1)
    expect(goal(turn, i + 1)).toBe(usual)
  }
  expect(goal(19, 3)).toBe(usual)
  expect(goal(20, 0)).toBe(usual)
})

it('keeps real streaks playable and adjusts both Collect types and rare Match objectives', () => {
  const g = createGame(2)
  const base = newTask(g, 'collect', 0, true)
  g.levelSpins = 14
  const easier = newTask(g, 'collect', 0, true)
  expect(easier).toEqual({ ...base, goal: Math.round(base.goal * 0.4) })
  expect(newTask(g, 'include', 5, false).goal).toBe(1)
  expect(newTask(g, 'match', 0, false).goal).toBe(3)
  expect(newTask(g, 'match', 3, false)).toMatchObject({ goal: 1, objective: 'cherries' })
  expect(newTask(g, 'match', 5, false)).toMatchObject({ goal: 1, objective: 'blueberries' })
})

it('issues an easier task on the first opening expiry and saves it without changing other goals', () => {
  const g = createRun(5)
  delete g.freeSpins
  g.levelSpins = g.stats.spins = 6
  g.tasks[0].left = 1
  g.tasks.forEach(t => { t.goal = 100 })
  const onPace = structuredClone(g)
  onPace.levelTasks = onPace.stats.completed = 1
  expect(spin(g)?.expired).toHaveLength(1)
  spin(onPace)
  expect(g.rng).toBe(onPace.rng)
  expect(g.tasks[0].fruit).toBe(onPace.tasks[0].fruit)
  expect(g.tasks[0].goal).toBeLessThan(onPace.tasks[0].goal)
  expect(g.tasks.slice(1)).toEqual(onPace.tasks.slice(1))
  expect(restore(serialize(g))).toEqual(g)
})

it('counts the just-completed task before pricing its replacement', () => {
  const g = createGame(2)
  g.levelSpins = g.stats.spins = 14
  g.levelTasks = g.stats.completed = 2
  g.tasks[0].progress = g.tasks[0].goal - 1
  expect(spin(g)?.completed[0].fruit).toBe(3)
  const t = g.tasks[0]
  expect(t).toEqual(newTask(createGame(2), t.kind, t.fruit, !!t.special))
})

it('leaves Hard and waived legacy levels alone', () => {
  for (const g of [createGame(5, true), { ...createGame(5), legacyLevel: true as const }]) {
    const base = newTask(g, 'collect', 3, false)
    g.levelSpins = 18
    expect(newTask(g, 'collect', 3, false)).toEqual(base)
  }
})
