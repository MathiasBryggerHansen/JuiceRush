import { describe, expect, it } from 'vitest'
import { affordable, betQuote, combinations, counts, createGame, spin, stranded } from '../src/engine/game'
import { choosePump, chooseStake, planChallenge, planTicket, prepareTicket } from './player'

describe('balance players', () => {
  it('uses the visible board, respects cooldowns and finishes an expiring Use task', () => {
    const g = createGame(1)
    g.tasks = [{ kind: 'include', fruit: 3, goal: 7, progress: 5, reward: 36, left: 1 }]
    g.wheels[2].cooldown = true
    const before = structuredClone(g)
    const plan = planTicket(g)!
    expect(g).toEqual(before)
    expect(counts(g, plan.lines)[3]).toBe(7)
    expect(plan.locks).not.toContain(2)
    const other = createGame(900)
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

  it.each([true, false])('uses locked Kiwi income before a Drain or Press (match search %s)', (seek) => {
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

  it('drains to save a life, presses when necessary and stops on exhaustion', () => {
    const g = createGame(1)
    g.juice.fill(10)
    g.juice[5] = 0
    g.coins=17
    expect(prepareTicket(g)).toBe(true)
    expect(g.withdrawn![5]).toBeGreaterThan(0)
    expect(g.stats.presses).toBe(0)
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
    expect(chooseStake(g, offer, 0.75)).toBe(0)
    expect(chooseStake(g, offer, 0.99)).toBe(80)
    offer.overflow = 200
    const plan = planChallenge(g, offer)
    expect(plan.percent).toBe(0)
    g.lines = plan.lines
    g.locks = plan.locks
    expect(spin(g)!.gamble!.stake).toBe(200)
  })
})
