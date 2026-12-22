import { historical } from './historical.mjs'
// node tests/run-balance.mjs 256 live [random planner ranked noLocks noPump]
// Set OFFSET=256 for the next 256 starting seeds.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { pricing } from './study-pricing.mjs'

const schedules = {
  live: undefined,
  hard: undefined,
  scoreLinear: [21, 27, 33, 39, 45, 51, 57, 63, 69, 75],
  scoreRising: [21, 30, 45, 65, 95, 140, 210, 315, 470, 700],
  steep: [21, 42, 63, 105, 168, 273, 441, 714, 1155, 1869],
  singleWild: undefined,
  smallerCombo: undefined,
  both: undefined,
  gate: undefined,
}
// Limit *substitutes*, not real Cherry matches. Change the scoring search itself
// so it can still select other, more valuable streaks.
const oneWild = {
  name: 'one-wild-per-streak',
  enforce: 'pre',
  transform(code, id) {
    if (!id.replaceAll('\\', '/').endsWith('/src/engine/game.ts')) return
    const from = '&& canMimic(wild[i], fruit)) wilds.push(i)'
    assert.equal(code.split(from).length, 2)
    return code.replace(from, '&& !wilds.length ' + from)
  },
}
const offset = Number(process.env.OFFSET ?? 0)
assert(Number.isSafeInteger(offset) && offset >= 0)
const modes = ['random', 'planner', 'ranked', 'noLocks', 'noPump']

function summary(group, i, schedule) {
  const clears = group.filter(r => r.rows[i]?.clear)
  const rows = clears.map(r => r.rows[i])
  const pct = test => rows.length ? +(100 * rows.filter(test).length / rows.length).toFixed(1) : null
  function median(fn) {
    const values = rows.map(fn).sort((a, b) => a - b)
    if (!values.length) return null
    const mid = Math.floor(values.length / 2)
    return +((values[mid] + values[(values.length - 1) - mid]) / 2).toFixed(2)
  }
  return {
    level: i + 1, clears: rows.length, target: i < 2 ? 0 : (schedule === 'hard' ? 1500 : 1000) * 2 ** (i - 2),
    bankrupt: group.filter(r => r.rows[i]?.spins < 20).length,
    missed: group.filter(r => r.rows[i]?.missed).length,
    coins: median(x => x.coins), baseTickets: median(x => x.wallet),
    topStakePct: i < 9 ? pct(x => x.choice === 4) : null,
    tasks: median(x => x.tasks), hitSpins: median(x => x.hitSpins),
  }
}

if (!isMainThread) {
  const { runnerImport } = await import('vite')
  const { i, workers, n, schedule, selected } = workerData
  const prices = schedules[schedule]
  const { module: { run, check, RULES } } = await runnerImport('./tests/run-balance.ts', {
    plugins: [historical, ...(prices ? [pricing] : ['singleWild', 'both'].includes(schedule) ? [oneWild] : [])],
  })
  if (['smallerCombo', 'both'].includes(schedule)) RULES.extraLine = 0.25
  if (!i) check()
  for (let seed = offset + i + 1; seed <= offset + n; seed += workers)
    parentPort.postMessage(selected.map(mode => ({
      mode, seed, rows: run(seed, mode, prices, schedule === 'gate', schedule === 'hard' ? 1500 : 1000),
    })))
} else {
  const [size = '4', schedule = 'live', ...selected] = process.argv.slice(2)
  const n = Number(size)
  if (!selected.length) selected.push(...modes)
  assert(Number.isSafeInteger(n) && n > 0 && Object.hasOwn(schedules, schedule))
  assert(selected.every(m => modes.includes(m)) && new Set(selected).size === selected.length)
  const workers = Math.min(12, availableParallelism(), n)
  const runs = []
  const start = Date.now()
  await Promise.all(Array.from({ length: workers }, (_, i) => new Promise((resolve, reject) => {
    new Worker(new URL(import.meta.url), { workerData: { i, workers, n, schedule, selected } })
      .on('message', batch => {
        runs.push(...batch)
        const done = runs.length / selected.length
        if (done % Math.ceil(n / 4) === 0) console.log(done, 'seeds in', Math.round((Date.now() - start) / 1000), 's')
      })
      .on('error', reject)
      .on('exit', code => code ? reject(Error('Worker exit ' + code)) : resolve())
  })))
  mkdirSync('.artifacts', { recursive: true })
  for (const mode of selected) {
    const group = runs.filter(r => r.mode === mode).sort((a, b) => a.seed - b.seed)
    assert.equal(group.length, n)
    assert(group.every((r, i) => r.seed === offset + i + 1))
    writeFileSync(`.artifacts/run-${schedule}-${mode}-${n}${offset ? '-' + offset : ''}.json`, JSON.stringify(group))
    console.log(schedule, mode, n, 'runs, used Press', group.filter(r => r.rows.at(-1).presses).length,
      'used Drain', group.filter(r => r.rows.some(x => x.drains)).length)
    console.table(Array.from({ length: 10 }, (_, i) => summary(group, i, schedule)))
  }
}
