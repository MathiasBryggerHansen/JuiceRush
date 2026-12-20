import assert from 'node:assert/strict'
import {
  affordable,
  baseTicket,
  coinCost,
  combinations,
  createRun,
  decline,
  gameOver,
  hold,
  juiceWheel,
  lockPreview,
  press,
  recovery,
  setBet,
  spin,
  spinLevel,
  stranded,
  withdrawWheel,
  type Game,
} from '../src/engine/game'
import { chooseCard, levelLength } from '../src/engine/levels'
import { install, stakePrice, stakes } from '../src/engine/modules'
import { choosePump, planChallenge, planTicket } from './player'
// Expose this isolated runner's rule table to numerical balance experiments.
export { RULES } from '../src/engine/levels'

// Keep the existing coin precision. One proposed unit is 21 current coins.
const initialStakes = [...stakes]
const order = [3, 2, 4, 1, 5, 0, 6]
export const minimums = {
  linear: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  progressive: [1, 2, 3, 5, 8, 13, 21, 34, 55, 89],
  aggressive: [1, 2, 4, 7, 12, 20, 35, 60, 100, 175],
}

function payout(curve: string, level: number, minimum: number) {
  if (curve === 'current') return 1
  if (curve === 'match') return minimum
  if (curve === 'sqrt') return Math.sqrt(level)
  if (curve === 'cap') return Math.min(2.5, 1 + 0.5 * (level - 1))
  return 1 + (Number(curve) / 100) * (level - 1)
}

function prepare(g: Game, planner: boolean, random: (n: number) => number) {
  if (stranded(g)) {
    const plan = recovery(g)
    if (plan) {
      if (plan.mode === 'invest') juiceWheel(g, plan.i)
      withdrawWheel(g, plan.i)
    } else if (!press(g)) {
      assert(gameOver(g))
      return false
    }
  }
  const planLines = () => {
    const plan = planTicket(g, true)!
    g.lines = [...plan.lines]
    g.locks = plan.locks
  }
  if (planner) {
    planLines()
  } else {
    const options = combinations.filter((lines) => affordable(g, lines))
    g.lines = [...options[random(options.length)]]
    for (let i = 0; i < 7; i++) if (random(6) === 0) hold(g, i)
  }
  const i = planner ? choosePump(g) : random(2) ? random(7) : -1
  if (i >= 0 && !g.pours.length) {
    // Reviving a dried fruit can add a surcharge to a previously affordable ticket.
    const wheels = [...g.wheels]
    wheels[i] = lockPreview(g, i).wheel
    if (affordable({ ...g, wheels })) {
      juiceWheel(g, i)
      if (planner) planLines()
    }
  }
  assert(affordable(g))
  return true
}

function playChallenge(g: Game, planner: boolean) {
  const o = g.last?.offer
  if (!o) return
  let percent = 0
  if (planner) {
    const plan = planChallenge(g, o)
    if (plan.percent || o.overflow) {
      g.lines = plan.lines
      g.locks = plan.locks
      percent = plan.percent
    }
  }
  if (percent || o.overflow) assert(spin(g, percent || undefined)?.gamble)
  else assert(decline(g))
}

export function simulate(
  seed: number,
  strategy: string,
  curve: string,
  reserve: number,
  schedule: keyof typeof minimums = 'linear',
) {
  const g = createRun(seed)
  const planner = strategy === 'planner'
  const current = curve === 'current'
  const prices = minimums[schedule]
  assert(prices && (!current || schedule === 'linear'))
  const rows = []
  let state = seed ^ 0x7f4a7c15
  const random = (n: number) =>
    Math.floor(((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32) * n)
  for (let level = 1; level <= 10; level++) {
    // Keep upgrade prices indexed to level, as in the original comparison.
    const factor = current ? 1 : level
    const multiple = payout(curve, level, prices[level - 1])
    // The test runner supplies these two inputs only in its private Vite module graph.
    const base = current ? 21 + 6 * (level - 1) : 21 * prices[level - 1]
    Object.assign(g, { studyBase: base, studyPayout: multiple })
    assert.equal(baseTicket(g), base)
    stakes.splice(0, stakes.length, ...initialStakes.map((s) => s * factor))
    while (g.levelSpins < levelLength && prepare(g, planner, random)) {
      if (strategy === 'double' && !g.freeSpins && coinCost(g, g.lines, 2) <= g.coins) assert(setBet(g, 2))
      const result = spin(g)
      assert(result)
      playChallenge(g, planner)
      if (g.bet !== 1 && g.levelSpins < levelLength) assert(setBet(g, 1))
    }
    const clear = g.levelSpins === levelLength
    const budget = g.coins
    const next = current ? base + 6 : 21 * (prices[level] ?? prices[level - 1])
    const highest = stakes.findLastIndex((s) => stakePrice(g, s) <= budget)
    const choice =
      strategy === 'free'
        ? 0
        : Math.max(
            0,
            stakes.findLastIndex((s) => stakePrice(g, s) + reserve * next <= budget),
          )
    rows.push({
      level,
      clear,
      spins: g.levelSpins,
      presses: g.stats.presses,
      wallet: budget / base,
      highest,
      choice,
    })
    if (!clear || level === 10) break
    const cost = stakePrice(g, stakes[choice])
    assert(spinLevel(g, stakes[choice]))
    assert.equal(g.coins, budget - cost)
    assert(install(g, order[(level - 1) % 7], g.levelRoll!.options[0], 5))
    assert(chooseCard(g, 0))
  }
  return rows
}

export function checkEconomy() {
  for (const [minimum, curve, level, rate] of [
    [1, '0', 1, 1],
    [5, '25', 5, 2],
    [89, '50', 10, 5.5],
    [175, '100', 10, 10],
    [175, 'match', 10, 175],
    [89, 'cap', 10, 2.5],
    [175, 'sqrt', 10, Math.sqrt(10)],
  ] as const) {
    const g = createRun(1)
    delete g.freeSpins
    g.coins = 5000
    Object.assign(g, { studyBase: 21 * minimum, studyPayout: payout(curve, level, minimum) })
    assert.equal(coinCost(g), 21 * minimum)
    g.wheels.forEach((w, i) => w.strip.fill([1, 1, 1, 3, 4, 0, 2][i]))
    const result = spin(g)!
    assert.equal(result.coinWin, 3 * Math.round(42 * rate))
    assert.equal(g.coins, 5000 - 21 * minimum + result.coinWin!)
    assert.equal(
      result.collected!.reduce((a, b) => a + b),
      21,
    )
  }
}
