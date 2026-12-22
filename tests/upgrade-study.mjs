import { historical } from './historical.mjs'
// Same seeded opening games and decisions for each upgrade. This is a fixed
// strategy comparison, not a prediction of returns under optimal play.
import assert from 'node:assert/strict'
import { runnerImport } from 'vite'
const {
  module: { createRun, spin, hold, juiceWheel, withdrawWheel, press, decline, affordable, spinLevel, sum },
} = await runnerImport('./src/engine/game.ts', { plugins: [historical] })
const {
  module: { moduleIds, install, modules, stakesFor },
} = await runnerImport('./src/engine/modules.ts', { plugins: [historical] })
const {
  module: { chooseCard },
} = await runnerImport('./src/engine/levels.ts', { plugins: [historical] })
const {
  module: { bestCollectionPlan },
} = await runnerImport('./src/engine/legendary.ts', { plugins: [historical] })
const n = Number(process.argv[2] ?? 100)
function play(g) {
  while (g.levelSpins < 20) {
    g.lines = [0, 3, 4]
    const turn = g.levelSpins
    if (turn % 3 === 0) hold(g, 3)
    juiceWheel(g, turn % 2 ? 3 : turn % 7)
    if (!affordable(g) || turn === 10) withdrawWheel(g, 3)
    if (!affordable(g) && !press(g)) return false
    const result = spin(g)
    assert(result)
    if (result.offer?.overflow) {
      const plan = bestCollectionPlan(g, result.offer)
      g.lines = plan.lines
      g.locks = plan.locks
      assert(spin(g))
    } else if (result.offer) decline(g)
  }
  return true
}
const games = []
for (let i = 1; i <= n; i++) {
  const g = createRun(i)
  if (play(g)) {
    assert(spinLevel(g, 0))
    games.push(g)
  }
}
assert(games.length)
function median(xs) {
  xs.sort((a, b) => a - b)
  const mid = Math.floor(xs.length / 2)
  return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2
}
console.log('Level 1 cleared', games.length, '/', n, '· median balance', median(games.map((g) => g.coins)))
for (const stake of stakesFor(games[0]).slice(1)) {
  console.log('Can afford', stake, 'coins', games.filter(g => g.coins >= stake).length, '/', games.length)
}
const rows = []
for (const id of [null, ...moduleIds]) {
  const coins = [],
    juice = [],
    tasks = [],
    tiers = []
  let cleared = 0
  for (const start of games) {
    const g = structuredClone(start)
    if (id) {
      g.levelRoll.options = [id]
      assert(install(g, 3, id, 5))
    } else g.levelRoll.installed = 3 // Control skips its upgrade.
    assert(chooseCard(g, 0))
    if (play(g)) cleared++
    coins.push(g.coins - start.coins)
    juice.push(sum(g.juice) - sum(start.juice))
    tasks.push(g.stats.completed - start.stats.completed)
    tiers.push(sum(g.wheels.flatMap((w) => w.tiers)) - sum(start.wheels.flatMap((w) => w.tiers)))
  }
  rows.push({
    upgrade: id ? modules[id][1] : 'Control',
    cleared,
    coins: median(coins),
    juice: median(juice),
    tasks: median(tasks),
    tiers: median(tiers),
  })
}
console.log('Level 2 clears and median changes, with the upgrade on reel four and Blueberry when applicable')
console.table(rows)
