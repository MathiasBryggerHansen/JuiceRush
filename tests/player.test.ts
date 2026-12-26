import { describe, expect, it } from 'vitest'
import { affordable, betQuote, combinations, counts, createGame, spin, stranded } from '../src/engine/game'
import { choosePump, chooseStake, planChallenge, planTicket, prepareTicket, priorities } from './player'

describe('balance players', () => {
  it('can prefer a cheaper Pump when two reels offer identical gains', () => {
    const g = createGame(1)
    g.juice.fill(220)
    g.wheels[1] = structuredClone(g.wheels[0])
    const eligible = (i: number) => i < 2
    expect(choosePump(g, eligible)).toBe(0)
    expect(choosePump(g, eligible, undefined, i => i === 0 ? 80 : 40)).toBe(1)
  })

  it('changes the selected ticket, locks and Pump when the remaining goal changes', () => {
    const g = createGame(1)
    g.levelSpins = 19
    g.juice.fill(220)
    g.tasks = [{ kind: 'include', fruit: 1, goal: 4, progress: 0, reward: 40, left: 1 }]
    const forPoints = { score: 100, tasksLeft: 0 }
    const forTasks = { score: 100, tasksLeft: 1 }
    const scoreTicket = planTicket(g, true, forPoints)!
    const scorePump = choosePump(g, undefined, forPoints)
    g.levelScore = 100
    const before = structuredClone(g)
    const taskTicket = planTicket(g, true, forTasks)!
    expect(counts(g, scoreTicket.lines)[1]).toBeLessThan(4)
    expect(counts(g, taskTicket.lines)[1]).toBeGreaterThanOrEqual(4)
    expect(taskTicket.locks).not.toEqual(scoreTicket.locks)
    expect(choosePump(g, undefined, forTasks)).not.toBe(scorePump)
    expect(g).toEqual(before)
    expect(planTicket(g, true, forPoints)).toEqual(planTicket(g))
  })

  it('reacts separately to each deficit and to the time remaining', () => {
    const g = createGame(1)
    const goals = { score: 100, tasksLeft: 2 }
    const start = priorities(g, goals)!
    g.levelSpins = 17
    const late = priorities(g, goals)!
    expect(late.matches).toBeGreaterThan(start.matches)
    expect(late.finish).toBeGreaterThan(start.finish)
    expect(priorities(g, { ...goals, tasksLeft: 0 })!.finish).toBe(0)
    g.levelScore = goals.score
    expect(priorities(g, goals)!.matches).toBeLessThan(late.matches)
    expect(priorities(g, goals)!.finish).toBe(late.finish)
    g.freeSpins = 1
    expect(priorities(g, goals)).toBeUndefined()
  })

  it('can hold fruit for a future Use task only while there is time to finish', () => {
    const g = createGame(1)
    g.levelSpins = 18
    g.levelScore = 100
    g.juice.fill(220)
    g.tasks = [{ kind: 'include', fruit: 0, goal: 5, progress: 0, reward: 40, left: 2 }]
    const goals = { score: 100, tasksLeft: 1 }
    const setup = { ...goals, setup: true }
    expect(combinations.every(lines => counts(g, lines)[0] < 5)).toBe(true)
    expect(planTicket(g, true, setup)!.locks).toEqual([1, 3, 6])
    g.levelSpins++
    expect(planTicket(g, true, setup)).toEqual(planTicket(g, true, goals))
  })
  it('uses the visible board, respects cooldowns and finishes an expiring Use task', () => {
    const g = createGame(1)
    g.tasks = [{ kind: 'include', fruit: 3, goal: 7, progress: 5, reward: 36, left: 1 }]
    g.wheels[2].cooldown = true
    const before = structuredClone(g)
    const plan = planTicket(g)!
    expect(g).toEqual(before)
    expect(counts(g, plan.lines)[3]).toBe(7)
    expect(plan.locks).not.toContain(2)
    const other = createGame(8) // Same visible Juice Line, different hidden stops.
    other.tasks = g.tasks
    other.wheels[2].cooldown = true
    expect(planTicket(other)).toEqual(plan)
  })

  it('preserves reserves but invests spare juice', () => {
    const g = createGame(1)
    expect(choosePump(g)).toBe(-1)
    g.juice.fill(220)
    expect(choosePump(g)).toBeGreaterThanOrEqual(0)
    expect(prepareTicket(g)).toBe(true)
    expect(g.pours.length).toBeGreaterThan(0)
    expect(affordable(g)).toBe(true)
  })

  it.each([true, false])('uses locked Kiwi income before a Press (match search %s)', (seek) => {
    const g = createGame(1)
    g.juice.fill(10)
    g.juice[5] = 0
    g.wheels[2].tiers[1] = 4
    expect(stranded(g)).toBe(false)
    expect(prepareTicket(g, seek)).toBe(true)
    expect(g.locks).toContain(2)
    expect(g.stats.presses).toBe(0)
    expect(g.withdrawn).toBeUndefined()
    expect(affordable(g)).toBe(true)
  })

  it('presses when necessary and stops on exhaustion', () => {
    const g = createGame(1)
    g.juice.fill(10)
    g.juice[5] = 0
    g.coins = 10
    expect(prepareTicket(g)).toBe(true)
    expect(g.withdrawn).toBeUndefined()
    expect(g.stats.presses).toBe(1)
    expect(affordable(g)).toBe(true)
    const empty = createGame(1)
    empty.coins=0
    expect(prepareTicket(empty)).toBe(true)
    expect(empty.stats.presses).toBe(1)
    expect(empty.withdrawn).toBeUndefined()
    const lost = createGame(1)
    lost.coins=0
    lost.stats.presses = 3
    expect(prepareTicket(lost)).toBe(false)
  })

  it('finds the best quoted challenge chance including baskets without changing the game', () => {
    const g = createGame(21)
    const offer = spin(g)!.offer!
    g.wheels.forEach((w, i) => {
      w.cooldown = i >= 4
      w.strip[w.stop] = 2
      w.tiers[w.stop] = 1
    })
    const before = structuredClone(g)
    const plan = planChallenge(g, offer)
    expect(g).toEqual(before)
    let best = 0
    for (const lines of combinations) {
      for (let mask = 0; mask < 16; mask++) {
        const locks = [0, 1, 2, 3].filter((i) => mask & (1 << i))
        const { chance } = betQuote({ ...g, lines, locks }, 80)!
        if (chance < 1) best = Math.max(best, chance)
      }
    }
    expect(plan.chance).toBeCloseTo(best, 12)
    expect(plan.locks.every((i) => !g.wheels[i].cooldown)).toBe(true)
    expect(betQuote({ ...g, ...plan }, 80)!.chance).toBeCloseTo(best, 12)
  })

  it('declines weak offers, stakes 80% on a promising bet and plays mandatory Overflow', () => {
    const g = createGame(21)
    const offer = spin(g)!.offer!
    expect(chooseStake(g, offer, 0.1)).toBe(0)
    expect(chooseStake(g, offer, 0.65)).toBe(80)
    // With every matching copy maxed the same odds risk an expensive tier
    // and offer no new growth. Near-certainty still justifies the gamble.
    for (const w of g.wheels) w.strip.forEach((f, k) => {
      if (f === offer.fruit) w.tiers[k] = 5
    })
    expect(chooseStake(g, offer, 0.65)).toBe(0)
    expect(chooseStake(g, offer, 0.99)).toBe(80)
    offer.overflow = 200
    const plan = planChallenge(g, offer)
    expect(plan.percent).toBe(0)
    g.lines = plan.lines
    g.locks = plan.locks
    expect(spin(g)!.gamble!.stake).toBe(200)
  })
})
