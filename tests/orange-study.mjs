import { historical } from './historical.mjs'
import { runnerImport } from 'vite'
const { module: { simulate, RULES } } = await runnerImport('./tests/payout-study.ts', { plugins: [historical] })
const n = Number(process.argv[2] ?? 100)
const trials = process.argv.slice(3).map(Number)
if (!Number.isSafeInteger(n) || n < 1 || trials.some(rate => !Number.isFinite(rate) || rate < 0))
  throw Error('Usage: node tests/orange-study.mjs [seeds] [rates...]')
for (const strategy of ['random', 'planner']) {
  for (const rate of trials) {
    RULES.concentrate = rate
    const runs = Array.from({length: n}, (_, i) => simulate(i + 1, strategy, 'current', 4))
    const clears = [1, 2, 3, 5, 10].map(level => runs.filter(rows => rows[level - 1]?.clear).length)
    console.log({strategy, rate, n, clears, meanSpins: runs.flat().reduce((s, row) => s + row.spins, 0) / n})
  }
}

// Re-score identical stops so changes in later purchases and luck cannot mask a strong combo.
// Score unlocked reels, then lock them all to measure potential Kiwi income.
const { module: engine } = await runnerImport('./src/engine/game.ts', { plugins: [historical] })
const rates = [0, 10, 15, 20]
for (const tier of [1, 3, 5]) {
  const sums = rates.map(rate => ({tier, rate, coins: 0, flavor: 0}))
  for (let seed = 1; seed <= n; seed++) {
    const g = engine.createGame(seed)
    g.lines = [1, 3, 4]
    const reels = g.wheels.map((_, i) => i)
    for (const w of g.wheels) w.tiers.fill(tier)
    let state = seed
    for (let turn = 0; turn < 100; turn++) {
      for (const w of g.wheels) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        w.stop = Math.floor(state / 2 ** 32 * w.strip.length)
      }
      for (const row of sums) {
        engine.RULES.concentrate = row.rate
        row.coins += engine.sum(engine.scoreBoard(g).rewards)
        row.flavor += engine.sum(engine.kiwiFlavor(g, reels).income)
      }
    }
  }
  const lift = (total, base) => (100 * (total / base - 1)).toFixed(1) + '%'
  console.table(sums.map(({tier, rate, coins, flavor}) => ({
    tier, rate, coins: lift(coins, sums[0].coins), flavor: lift(flavor, sums[0].flavor),
  })))
}
