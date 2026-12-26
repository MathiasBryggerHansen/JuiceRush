// Run from the project root with node tests/upgrade-economy.mjs [starts] [firstSeed]
import assert from 'node:assert/strict'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { runnerImport } from 'vite'

if (isMainThread) {
  const count = Number(process.argv[2] ?? 128), first = Number(process.argv[3] ?? 3001)
  const workers = Math.min(availableParallelism(), count, 8)
  const runs = (await Promise.all(Array.from({ length: workers }, (_, index) =>
    new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { index, count, first, workers } })
      worker.once('message', resolve)
      worker.once('error', reject)
    })))).flat()
  for (const hard of [true, false]) {
    const rows = runs.filter(r => r.hard === hard)
    const clears = Array.from({length: 10}, (_, i) => rows.filter(r => r.cleared > i).length)
    console.log(JSON.stringify({ hard, count, first, clears, broke: rows.filter(r => r.broke).length,
      press: rows.filter(r => r.press).length, ranks: [0,1,2,3].map(i => rows.flatMap(r => r.ranks).filter(rank => i === rank).length) }))
  }
} else {
  const load = async path => (await runnerImport(path)).module
  const { createRun, spin } = await load('./src/engine/game.ts')
  const { goalsMet, lastLevel, levelLength } = await load('./src/engine/levels.ts')
  const { prepareTicket } = await load('./tests/player.ts')
  const { playChallenge } = await load('./tests/payout-study.ts')
  const { upgrade } = await load('./tests/run-balance.ts')
  const { first, index, workers, count } = workerData
  const rows = []
  for (let seed = first + index; seed < first + count; seed += workers) {
    for (const hard of [true, false]) {
      const g = createRun(seed, hard)
      const ranks = []
      let cleared = 0
      while (cleared < lastLevel) {
        while (g.levelSpins < levelLength && prepareTicket(g)) {
          assert(spin(g))
          playChallenge(g, true)
        }
        if (g.levelSpins < levelLength || !goalsMet(g)) break
        if (++cleared < lastLevel) ranks.push(upgrade(g, 0, true).rank)
      }
      rows.push({hard, cleared, ranks, broke:g.levelSpins < levelLength, press:g.stats.presses > 0})
    }
  }
  parentPort.postMessage(rows)
}
