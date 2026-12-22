import { historical } from './historical.mjs'
// node tests/payout-study.mjs [seeds] [reserve in next-level spins] [--sensitivity] [curve ...]
// Normal mode plays casual and planner. Sensitivity repeats casual with x2 or free upgrades.
// node tests/payout-study.mjs 300 5 --minimum=progressive (or --minimum=aggressive) runs all four.
import assert from 'node:assert/strict'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { mkdirSync, writeFileSync } from 'node:fs'

import { pricing } from './study-pricing.mjs'

if (!isMainThread) {
  const { runnerImport } = await import('vite')
  const {
    module: { simulate, checkEconomy },
  } = await runnerImport('./tests/payout-study.ts', { plugins: [historical, pricing] })
  const { i, workers, n, reserve, curves, strategies, schedule } = workerData
  checkEconomy()
  for (let seed = i + 1; seed <= n; seed += workers) {
    const batch = []
    for (const strategy of strategies) {
      let first
      for (const curve of curves) {
        const rows = simulate(seed, strategy, curve, reserve, schedule)
        const { choice, ...start } = rows[0]
        if (first) assert.deepEqual(start, first)
        first = start
        batch.push({ seed, strategy, curve, rows })
      }
    }
    parentPort.postMessage(batch)
  }
} else {
  const [size = '10', buffer = '5', ...curves] = process.argv.slice(2)
  const n = Number(size),
    reserve = Number(buffer)
  const sensitivity = process.argv.includes('--sensitivity')
  if (sensitivity) curves.splice(curves.indexOf('--sensitivity'), 1)
  const flag = curves.find((c) => c.startsWith('--minimum='))
  if (flag) curves.splice(curves.indexOf(flag), 1)
  const schedule = flag ? flag.slice('--minimum='.length) : 'linear'
  assert(['linear', 'progressive', 'aggressive'].includes(schedule))
  const comparison = schedule !== 'linear'
  const subset = curves.length > 0
  if (!subset) curves.push(comparison ? 'match' : 'current', '0', '25', 'sqrt', 'cap', '50', '75', '100')
  const strategies = sensitivity
    ? ['double', 'free']
    : comparison
      ? ['casual', 'double', 'free', 'planner']
      : ['casual', 'planner']
  assert(Number.isInteger(n) && n > 0 && Number.isInteger(reserve) && reserve >= 0)
  assert(curves.every((c) => ['current', 'sqrt', 'cap', 'match'].includes(c) || /^\d+$/.test(c)))
  const workers = Math.min(16, availableParallelism(), n)
  const samples = []
  const start = Date.now()
  await Promise.all(
    Array.from(
      { length: workers },
      (_, i) =>
        new Promise((resolve, reject) => {
          new Worker(new URL(import.meta.url), {
            workerData: { i, workers, n, reserve, curves, strategies, schedule },
          })
            .on('message', (batch) => {
              samples.push(...batch)
              const done = samples.length / (curves.length * strategies.length)
              if (done % Math.ceil(n / 10) === 0)
                console.log(done + '/' + n + ' seeds · ' + Math.round((Date.now() - start) / 1000) + 's')
            })
            .on('error', reject)
            .on('exit', (code) => (code ? reject(Error('Worker exit ' + code)) : resolve()))
        }),
    ),
  )
  assert.equal(samples.length, strategies.length * curves.length * n)
  const median = (values) => {
    if (!values.length) return null
    values.sort((a, b) => a - b)
    return (values[Math.floor(values.length / 2)] + values[Math.floor((values.length - 1) / 2)]) / 2
  }
  const report = []
  for (const strategy of strategies)
    for (const curve of curves) {
      const runs = samples.filter((s) => s.strategy === strategy && s.curve === curve)
      for (let i = 0; i < 10; i++) {
        const alive = runs.map((s) => s.rows[i]).filter((r) => r?.clear)
        const last = runs.map((s) => s.rows[Math.min(i, s.rows.length - 1)])
        report.push({
          schedule,
          strategy,
          curve,
          level: i + 1,
          clears: alive.length,
          pressed: last.filter((r) => r.presses > 0).length,
          medianTickets: median(alive.map((r) => r.wallet)),
          affordTop: alive.filter((r) => r.highest === 4).length,
          buyTop: i === 9 ? null : alive.filter((r) => r.choice === 4).length,
          free: i === 9 ? null : alive.filter((r) => !r.choice).length,
        })
      }
    }
  mkdirSync('.artifacts', { recursive: true })
  const path =
    '.artifacts/payout-' +
    n +
    '-reserve-' +
    reserve +
    (comparison ? '-' + schedule : '') +
    (sensitivity ? '-sensitivity' : '') +
    (subset ? '-' + curves.join('-') : '')
  writeFileSync(
    path + '.json',
    JSON.stringify({
      n,
      reserve,
      curves,
      schedule,
      report,
      samples: samples.sort((a, b) => a.seed - b.seed),
    }),
  )
  const keys = Object.keys(report[0])
  writeFileSync(
    path + '.csv',
    [keys, ...report.map((r) => Object.values(r))].map((r) => r.join(',')).join('\n') + '\n',
  )
  console.table(report.filter((r) => r.level === 10))
}
