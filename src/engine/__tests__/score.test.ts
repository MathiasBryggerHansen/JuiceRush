import { describe, expect, it } from 'vitest'
import { canPreviewJuice, createGame, createRun, decline, gameOver, press, spin, spinLevel } from '../game'
import { chooseCard, levelTarget, offeredCards, payoutTarget, pending, ticketFor } from '../levels'
import { install } from '../modules'
import { restore, serialize } from '../save'

function thirdLevel() {
  const g = createGame(5)
  for (let i = 0; i < 2; i++) {
    g.stats.spins += 20
    g.levelSpins = 20
    g.levelScore = 2000
    g.levelTasks = g.stats.completed = 5
    g.cards = [...g.cards, offeredCards(g)[0]]
  }
  g.levelSpins = 19
  g.stats.spins += 19
  return g
}

describe('level score', () => {
  it('uses separate ten-level curves for Normal and Hard', () => {
    const levels = Array.from({ length: 10 }, (_, i) => i + 1)
    expect(levels.map(ticketFor)).toEqual([11,13,17,21,26,32,40,50,63,78])
    expect(levels.map(l => payoutTarget(l))).toEqual([150,200,325,500,800,1250,1900,2800,4200,6500])
    expect(payoutTarget(10, true)).toBe(97500)
    expect(payoutTarget(2, true)).toBe(929)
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
    g.levelScore = 324
    g.wheels.forEach((w, i) => w.strip.fill(i % 6))
    expect(spin(g)?.offer).toBeUndefined()
    expect(gameOver(g)).toBe(true)
    expect(pending(g)).toBe(false)
    expect(offeredCards(g)).toEqual([])
    expect(spinLevel(g, 0)).toBe(false)
    expect(spin(g)).toBeNull()
    expect(press(g) || canPreviewJuice(g)).toBe(false)
    // Use real strips for save validation.
    const saved = thirdLevel()
    saved.levelSpins++
    saved.stats.spins++
    saved.levelScore = 324
    expect(gameOver(restore(serialize(saved))!)).toBe(true)
  })

  it('awards the final hit before testing the target and resets after the draft', () => {
    const g = thirdLevel()
    g.hard = true
    const last = spin(structuredClone(g))!
    const earned = last.hits.reduce((total, h) => total + h.paid, 0)
    expect(earned).toBeGreaterThan(0)
    g.levelScore = 1755 - earned
    spin(g)
    decline(g)
    expect(g.levelScore).toBe(levelTarget(g))
    expect(spinLevel(g, 0)).toBe(true)
    expect(install(g, 0, g.levelRoll!.options[0], 5)).toBe(true)
    expect(chooseCard(g, 0)).toBe(true)
    expect(g.levelScore).toBe(0)
    expect(levelTarget(restore(serialize(g))!)).toBe(3413)
  })

  it('preserves an upgrade roll earned before the Juice Line targets', () => {
    const g = createGame(1)
    g.stats.completed = g.levelTasks = 5
    g.levelScore = 1300
    g.levelSpins = g.stats.spins = 20
    g.cards = [offeredCards(g)[0]]
    g.stats.spins += 20
    // 1,300 reaches the new 2× milestone but missed the old 1,500 threshold.
    expect(spinLevel(g)).toBe(true)
    expect(g.levelRoll!.rank).toBe(1)
    delete g.levelRoll!.coinBoosts
    g.levelRoll!.rank = 0
    expect(restore(serialize(g))).toEqual(g)
    g.levelRoll!.rank = 2
    expect(restore(serialize(g))).toBeNull()
  })

  it('waives only a level already in progress', () => {
    const g = thirdLevel()
    g.levelSpins++
    g.stats.spins++
    const old = JSON.parse(serialize(g))
    old.bet = 10
    delete old.levelScore
    const saved = restore(JSON.stringify(old))!
    expect(levelTarget(saved)).toBe(0)
    expect(spinLevel(saved)).toBe(true)
    const paid = restore(serialize(saved))!
    expect(install(paid, 0, paid.levelRoll!.options[0], 5)).toBe(true)
    expect(chooseCard(paid, 0)).toBe(true)
    expect(levelTarget(paid)).toBe(500)
  })
})
