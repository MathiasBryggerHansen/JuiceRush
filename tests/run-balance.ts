import assert from 'node:assert/strict'
import { baseTicket, cooling, createRun, spin, spinLevel, type Game } from '../src/engine/game'
import { chooseCard, levelLength, offeredCards, pending, ticketFor } from '../src/engine/levels'
import { install, stakePrice, stakesFor } from '../src/engine/modules'
import { prepare, playChallenge, simulate } from './payout-study.ts'
export { RULES } from '../src/engine/levels'

// Heuristic preferences, independent of the seed and future stops.
const modules = ['jackpot', 'amplify', 'echo', 'golden', 'royal', 'cherry', 'master', 'orchard',
  'wholesale', 'boost', 'overclock', 'midas', 'lemonade', 'rain', 'growth', 'symbiosis', 'ride']
const value = (id: string) => modules.length - (modules.includes(id) ? modules.indexOf(id) : modules.length)
const cards: Record<string, number> = {
  fourUp: 9, threeUp: 8, royalUp: 6, zestUp: 5, tasksUp: 4, dropsUp: 3, pumpUp: 3, kiwiUp: 2,
  threeDown: -9, fourDown: -8, tasksDown: -4, dropsDown: -3, kiwiDown: -2,
}
const order = [3, 2, 4, 1, 5, 0, 6]
export function upgrade(g: Game, stake: number, ranked: boolean) {
  assert(spinLevel(g, stake))
  const { options, rank } = g.levelRoll!
  const id = ranked ? options.reduce((a, b) => value(a) >= value(b) ? a : b) : options[0]
  const empty = order.find(i => !g.wheels[i].module)
  const reel = empty ?? (ranked ? order.reduce((a, b) =>
    value(g.wheels[a].module!) < value(g.wheels[b].module!) ? a : b) : order[g.cards.length % 7])
  assert(install(g, reel, id, ranked && id === 'orchard' ? 3 : 5))
  const scores = offeredCards(g).map(pair => pair.reduce((s, key) => s + (cards[key] ?? 0), 0))
  assert(chooseCard(g, ranked ? scores.indexOf(Math.max(...scores)) : 0))
  return { rank, id }
}

// A point for each completed task and each paid spin with a direct match.
// The first two levels remain an introduction. Index i is zero-based.
export const goal = (i: number) => i < 2 ? 0 : 14 + 2 * (i - 2)

export function run(seed: number, mode: string, prices?: number[], gate = false, firstTarget = 1000) {
  const g = createRun(seed)
  if (firstTarget === 1500) g.hard = true
  const planner = mode !== 'random'
  const ranked = planner && mode !== 'planner'
  let state = seed ^ 0x7f4a7c15
  const random = (n: number) =>
    Math.floor(((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32) * n)
  const rows = []
  for (let i = 0; i < 10; i++) {
    if (prices) Object.assign(g, { studyBase: prices[i] })
    const base = baseTicket(g)
    assert.equal(base, prices?.[i] ?? ticketFor(i + 1))
    let cost = 0, paid = 0, matches = 0, free = 0, challenge = 0, forced = 0, rescueCoins = 0
    let tasks = 0, hitSpins = 0, wild = 0, combo = 0, peak = 0, drains = 0
    const start = g.coins, presses = g.stats.presses
    while (g.levelSpins < levelLength) {
      const before = g.coins
      if (!prepare(g, planner, random, mode)) break
      if (g.withdrawn) drains++
      rescueCoins += g.coins - before
      assert(g.locks.every(j => !cooling(g, j)))
      const result = spin(g)!
      assert(result)
      if (result.free) free += result.coinWin!
      else {
        cost += result.coinCost!
        paid += result.coinWin!
        tasks += result.completed.length
        let win = 0
        for (const h of result.hits) {
          win += h.paid
          if (h.wilds?.length) wild += h.paid
        }
        if (win) hitSpins++
        if (result.combo > 1) combo += win
        matches += win
        peak = Math.max(peak, win)
      }
      if (result.offer?.overflow) forced++
      const balance = g.coins
      playChallenge(g, planner)
      challenge += g.coins - balance
    }
    assert.equal(g.coins, start + rescueCoins + paid + free + challenge - cost)
    const target = i < 2 ? 0 : firstTarget * 2 ** (i - 2)
    const clear = g.levelSpins === levelLength && matches >= target
    assert.equal(g.levelScore, matches)
    assert.equal(pending(g), clear)
    const next = prices?.[i + 1] ?? ticketFor(i + 2)
    const stakes = stakesFor(g)
    const points = tasks + hitSpins
    const limit = gate && points < goal(i) ? 3 : 4
    const choice = Math.max(0, stakes.findLastIndex((s, j) => j <= limit && stakePrice(g, s) + 5 * next <= g.coins))
    rows.push({ clear, spins: g.levelSpins, coins: g.coins, wallet: g.coins / base, choice,
      presses: g.stats.presses, refills: g.stats.presses - presses, drains, rescueCoins, cost, paid, matches,
      tasks, hitSpins, peak, wild, combo, free, challenge, forced,
      target, missed: g.levelSpins === levelLength && matches < target })
    if (!clear || i === 9) break
    upgrade(g, stakes[choice], ranked)
  }
  return rows
}

export function check() {
  assert.deepEqual(Array.from({ length: 10 }, (_, i) => goal(i)), [0, 0, 14, 16, 18, 20, 22, 24, 26, 28])
  for (const mode of ['planner', 'random']) {
    const expected = simulate(1, mode, 'current', 5)
    const actual = run(1, mode)
    assert.equal(actual.length, expected.length)
    actual.forEach((row, i) => {
      for (const k of ['clear', 'wallet', 'presses', 'choice', 'spins'] as const)
        assert.equal(row[k], expected[i][k])
    })
  }
}
