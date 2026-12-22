import { describe, expect, it } from 'vitest'
import { canPreviewJuice, canWithdraw, createGame, createRun, decline, gameOver, press, spin, spinLevel } from '../game'
import { chooseCard, levelTarget, offeredCards, payoutTarget, pending, ticketFor } from '../levels'
import { install, stakesFor } from '../modules'
import { restore, serialize } from '../save'

function thirdLevel() {
  const g = createGame(5)
  for (let i = 0; i < 2; i++) {
    g.stats.spins += 20
    g.levelSpins = 20
    g.cards = [...g.cards, offeredCards(g)[0]]
  }
  g.levelSpins = 19
  g.stats.spins += 19
  return g
}

describe('level score', () => {
  it('scales prices, stakes and both targets beyond level ten', () => {
    expect(Array.from({ length: 11 }, (_, i) => ticketFor(i + 1)))
      .toEqual([21, 30, 45, 65, 95, 140, 210, 315, 470, 700, 1050])
    expect([1, 2, 3, 4, 10, 11].map(l => payoutTarget(l))).toEqual([0, 0, 1000, 2000, 128000, 256000])
    expect(payoutTarget(10, true)).toBe(192000)
    const g = thirdLevel()
    g.cards.length = 9
    expect(stakesFor(g)).toEqual([0, 1000, 3000, 9000, 27000])
  })

  it('counts only direct paid matches and preserves progress across a reload', () => {
    const g = createRun(5)
    const free = spin(g)!
    expect(free.coinWin).toBeGreaterThan(0)
    expect(g.levelScore).toBe(0)
    delete g.freeSpins
    g.echoCoins = 500
    g.tasks[1].goal = 1
    const paid = spin(g)!
    expect(g.levelScore).toBe(paid.hits.reduce((n, hit) => n + hit.paid, 0))
    expect(paid.coinWin).toBeGreaterThan(g.levelScore + 500)
    expect(restore(serialize(g))).toEqual(g)
    const challenge = createGame(21)
    expect(spin(challenge)?.offer).toBeDefined()
    const score = challenge.levelScore
    expect(spin(challenge, 80)?.gamble).toBeDefined()
    expect(challenge.levelScore).toBe(score)
  })

  it('ends a missed level with lives and coins left, including after reload', () => {
    const g = thirdLevel()
    g.juice.fill(10000)
    g.levelScore = 999
    g.wheels.forEach((w, i) => w.strip.fill(i % 6))
    expect(spin(g)?.offer).toBeUndefined()
    expect(gameOver(g)).toBe(true)
    expect(pending(g)).toBe(false)
    expect(offeredCards(g)).toEqual([])
    expect(spinLevel(g, 0)).toBe(false)
    expect(spin(g)).toBeNull()
    expect(press(g) || canWithdraw(g) || canPreviewJuice(g)).toBe(false)
    // Use real strips for save validation.
    const saved = thirdLevel()
    saved.levelSpins++
    saved.stats.spins++
    saved.levelScore = 999
    expect(gameOver(restore(serialize(saved))!)).toBe(true)
  })

  it('awards the final hit before testing the target and resets after the draft', () => {
    const g = thirdLevel()
    g.hard = true
    const last = spin(structuredClone(g))!
    const earned = last.hits.reduce((total, h) => total + h.paid, 0)
    expect(earned).toBeGreaterThan(0)
    g.levelScore = 1500 - earned
    spin(g)
    decline(g)
    expect(g.levelScore).toBe(levelTarget(g))
    expect(spinLevel(g, 0)).toBe(true)
    expect(install(g, 0, g.levelRoll!.options[0], 5)).toBe(true)
    expect(chooseCard(g, 0)).toBe(true)
    expect(g.levelScore).toBe(0)
    expect(levelTarget(restore(serialize(g))!)).toBe(3000)
  })

  it('honors old rolls and waives only a level already in progress', () => {
    const g = thirdLevel()
    g.levelSpins++
    g.stats.spins++
    const old = JSON.parse(serialize(g))
    old.bet = 10
    delete old.levelScore
    const saved = restore(JSON.stringify(old))!
    expect(levelTarget(saved)).toBe(0)
    expect(spinLevel(saved, 64)).toBe(true)
    saved.levelRoll!.stake = 60
    const paid = restore(serialize(saved))!
    expect(install(paid, 0, paid.levelRoll!.options[0], 5)).toBe(true)
    expect(chooseCard(paid, 0)).toBe(true)
    expect(levelTarget(paid)).toBe(2000)
  })
})
