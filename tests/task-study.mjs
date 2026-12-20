// node tests/task-study.mjs [seeds] [levels] [linear growth or ordinary%/match% ...]
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import assert from 'node:assert/strict'

if (isMainThread) {
  const [n = '100', limit = '10', ...rates] = process.argv.slice(2)
  const seeds = Number(n), levels = Number(limit)
  if (!rates.length) {
    rates.push('0.125', '0/0')
    for (const regular of [15, 20, 25])
      for (const match of [50, 60, 75]) rates.push(regular + '/' + match)
  }
  assert([seeds, levels].every(n => Number.isSafeInteger(n) && n > 0))
  assert(rates.every(rate => /^\d+(?:\.\d+|\/\d+)?$/.test(rate)))
  const count = Math.min(10, availableParallelism(), seeds)
  const results = await Promise.all(Array.from({ length: count }, (_, i) =>
    new Promise((resolve, reject) => {
      const workerData = { seeds, levels, rates, count, i }
      new Worker(new URL(import.meta.url), { workerData }).on('message', resolve).on('error', reject)
    })))
  const rows = results.flat()
  const median = values => {
    if (!values.length) return '-'
    values.sort((a,b) => a-b)
    const mid = Math.floor(values.length / 2)
    return ((values[mid] + values[Math.floor((values.length-1)/2)]) / 2).toFixed(1)
  }
  console.log(seeds, 'seeds per strategy. Coverage = task prizes and drops / paid tickets. Clears are cumulative.')
  console.log('Use/Collect and Match show median main prize as % of typical win at completion when typical win >= 1000.')
  for (const smart of [true, false]) {
    console.log(smart ? 'Smart' : 'Careful')
    console.table(rates.flatMap(rate => {
      const group = rows.filter(r => r.smart === smart && r.rate === rate)
      return Array.from({ length: levels }, (_, i) => {
        const sample = group.filter(r => r.level === i + 1)
        const total = key => sample.reduce((n, r) => n + r[key], 0)
        const wins = sample.flatMap(r => r.wins)
        const regular = sample.flatMap(r => r.regular), matches = sample.flatMap(r => r.matches)
        return { rate, level: i + 1, entered: sample.length, tasks: total('tasks'),
          coverage: total('bill') ? (100 * total('rewards') / total('bill')).toFixed(1) : '-',
          cleared: (100 * total('cleared') / seeds).toFixed(1),
          overflow: wins.length ? (100 * total('overflows') / wins.length).toFixed(1) : '-',
          win: median(wins), 'Use/Collect': median(regular), n: regular.length, Match: median(matches), m: matches.length }
      })
    }))
  }
} else {
  const { runnerImport } = await import('vite')
  const { module: { study } } = await runnerImport('./tests/task-study.ts')
  const { seeds, levels, rates, count, i } = workerData
  const rows = []
  for (let seed = i + 1; seed <= seeds; seed += count)
    for (const smart of [true, false])
      for (const rate of rates)
        for (const row of study(seed, smart, rate, levels)) rows.push({ smart, rate, ...row })
  parentPort.postMessage(rows)
}
