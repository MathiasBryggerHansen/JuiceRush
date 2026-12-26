import { expect, it } from 'vitest'
import { betQuote, coinPercent, createGame, createRun, gameOver, hold, juiceWheel, lockPreview, spin, spinLevel } from '../game'
import { challengeScore, chooseCard, nextMilestone, offeredCards, pending, upgradeSteps, wonRun } from '../levels'
import { install } from '../modules'
import { restore, serialize } from '../save'

it.each([[false, false], [true, false], [false, true], [true, true]])('pays full profits with mode-specific score, Royal=%s Hard=%s', (royal, hard) => {
  const g = createGame(royal ? 70 : 407, hard)
  if (royal) for (let i = 0; i < 3; i++) {
    g.wheels[i].strip[1] = 5
    hold(g, i)
  }
  const o = spin(g)!.offer!
  const { coins, levelScore, levelSpins, levelTasks } = g
  const percent = royal ? 50 : 80
  expect(!!o.royal).toBe(royal)
  expect(betQuote(g, royal ? 80 : 50)).toBeNull()
  const quote = betQuote(g, percent)!
  expect(quote.stake).toBe(Math.floor(g.juice[o.fruit] * percent / 100))
  expect(quote.coinStake).toBe(Math.floor(coins / 2))
  expect(quote.atRisk).toBeUndefined()
  expect(restore(serialize(g))).toEqual(g)
  const roll = spin(g, percent)!
  const returned = Math.round(quote.coinStake * (1 + o.multiplier) / 2)
  const profit = returned - quote.coinStake
  const scoreBonus = hard ? profit : 37
  expect(quote.scoreBonus).toBe(scoreBonus)
  expect(roll.gamble).toMatchObject({ won: true, coinReturn: returned, scoreBonus, tierChange: royal ? 3 : 1 })
  expect(g.coins).toBe(coins + profit + roll.hits.reduce((n, h) => n + h.paid, 0))
  expect(g).toMatchObject({ levelSpins, levelTasks, levelScore: levelScore + scoreBonus })
  expect(restore(serialize(g))).toEqual(g)
})

it('keeps small profits and rounds the Normal score ceiling down per win', () => {
  expect(challengeScore(5, false, 35)).toBe(35)
  expect(challengeScore(5, false, 8900)).toBe(200)
  expect(challengeScore(6, false, 313)).toBe(312)
})

it('validates the last challenge against the previous target after a level change', () => {
  const g = createGame(407)
  spin(g)
  g.levelSpins = g.stats.spins = 20
  g.levelTasks = g.stats.completed = 3
  g.levelScore = 300
  const b = spin(g, 80)!.gamble!
  expect(b.scoreBonus).toBe(37)
  expect(spinLevel(g)).toBe(true)
  expect(install(g, 0, g.levelRoll!.options[0], 5)).toBe(true)
  expect(chooseCard(g, 0)).toBe(true)
  expect(restore(serialize(g))).toEqual(g)
  b.scoreBonus = 50
  expect(restore(serialize(g))).toBeNull()
  b.scoreBonus = b.coinReturn! - b.coinStake!
  expect(restore(serialize(g))).toEqual(g)
})

it.each([false, true])('a miss takes the quoted stakes and one strongest tier, Overflow=%s', forced => {
  const g = createGame(forced ? 2 : 21)
  if (forced) g.juice[5] = 50000
  const o = spin(g)!.offer!
  const w = g.wheels.find(w => w.strip.includes(o.fruit))!
  const k = w.strip.indexOf(o.fruit)
  w.tiers[k] = 4
  const { coins, levelScore } = g
  const before = g.juice[o.fruit]
  const r = spin(g, forced ? undefined : 80)!
  expect(r.gamble).toMatchObject({ won: false, tierChange: -1, coinReturn: 0, scoreBonus: 0 })
  expect(w.tiers[k]).toBe(3)
  expect(g.coins).toBe(coins - o.coinStake! + r.coinWin!)
  expect(g.juice[o.fruit]).toBe(before - (forced ? 0 : r.gamble!.stake) + r.rewards[o.fruit])
  expect(g.levelScore).toBe(levelScore)
  expect(restore(serialize(g))).toEqual(g)
})

it('returns coins on a forced win without adding score or tiers', () => {
  const g = createGame(1)
  g.juice[5] = 50000
  spin(g)
  const before = g.levelScore
  const r = spin(g)!
  expect(r.gamble).toMatchObject({ won: true, scoreBonus: 0, tierChange: 0 })
  expect(r.gamble!.coinReturn).toBeGreaterThan(r.gamble!.coinStake!)
  expect(g.levelScore).toBe(before)
})

it('prices a mixed Pump by destination even on a free spin and preserves juice costs', () => {
  const g = createRun(4)
  g.coins = 2000
  // First reel has Cherry, Orange and Kiwi. A full tier jump pays only once.
  g.juice[3] = 225
  g.juice[1] = 675
  g.juice[4] = 2025
  const plan = lockPreview(g, 0)
  expect(plan.transfers.map(t => t.amount)).toEqual([225, 675, 2025])
  expect(plan.coinFee).toBe(80 + 320 + 1280)
  const before = g.coins
  expect(juiceWheel(g, 0)).toEqual(plan.transfers)
  expect(g.coins).toBe(before - plan.coinFee)
  expect(g.wheels[0].tiers.slice(0, 3)).toEqual([3, 4, 5])
  expect(restore(serialize(g))).toEqual(g)
})

it('rejects an unaffordable Pump atomically and charges each destination once', () => {
  const g = createGame(4)
  g.juice.fill(225)
  const plan = lockPreview(g, 0)
  expect(plan.coinFee).toBe(80 * plan.transfers.length)
  g.coins = plan.coinFee - 1
  const before = structuredClone(g)
  expect(juiceWheel(g, 0)).toEqual([])
  expect(g).toEqual(before)
  g.coins++
  expect(juiceWheel(g, 0)).toEqual(plan.transfers)
  expect(g.coins).toBe(0)
})

it('requires tasks even when score is far ahead and ends the run at ten levels', () => {
  const g = createGame(9)
  g.levelTasks = g.stats.completed = 2
  g.levelScore = 100000
  g.levelSpins = g.stats.spins = 20
  expect(gameOver(g)).toBe(true)
  expect(spinLevel(g)).toBe(false)
  g.levelTasks = g.stats.completed = 6
  for (let i = 1; i < 10; i++) {
    expect(coinPercent(g)).toBe(45 + i * 5)
    expect(pending(g)).toBe(true)
    g.cards.push(offeredCards(g)[0])
    g.stats.spins += 20
  }
  expect(coinPercent(g)).toBe(95)
  expect(wonRun(g)).toBe(true)
  expect(pending(g)).toBe(false)
  expect(spinLevel(g)).toBe(false)
  expect(wonRun(restore(serialize(g))!)).toBe(true)
})

it('increases free upgrade odds only when a milestone is crossed', () => {
  const g = createGame(8)
  for (const [step, score] of [300, 600, 1200, 2400].entries()) {
    g.levelScore = score - 1
    expect(nextMilestone(g)).toBe(score)
    expect(upgradeSteps(g)).toBe(step)
    g.levelScore++
    expect(upgradeSteps(g)).toBe(step + 1)
  }
  expect(nextMilestone(g)).toBe(0)
})

it('reactivates legacy fruit and replaces retired upgrades once', () => {
  const old = createGame(12)
  spin(old)
  const w = old.wheels[0]
  w.module = 'preserve'
  w.dry = w.strip.map((_, i) => i === 0)
  w.retained = w.strip.map((_, i) => i === 0 ? 2 : 0)
  const g = restore(JSON.stringify({ ...old, levelTasks: undefined }))!
  expect(g.legacyLevel).toBe(true)
  expect(g.wheels[0].tiers[0]).toBe(2)
  expect(g.wheels[0].module).not.toBe('preserve')
  expect(g.wheels[0].dry).toBeUndefined()
  expect(restore(serialize(g))).toEqual(g)
})
