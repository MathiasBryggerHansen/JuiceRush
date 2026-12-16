import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { writeFileSync, mkdirSync } from 'node:fs'

const experiments = { opening: 240, pressure: 240, pairs: 240, validation: 400 }
if (isMainThread) {
  const [mode = 'all', n] = process.argv.slice(2)
  if (
    (mode !== 'all' && !Object.hasOwn(experiments, mode)) ||
    (n !== undefined && (!Number.isSafeInteger(+n) || +n < 1))
  ) {
    throw Error('Usage: node tests/simulate-levels.mjs [all|opening|pressure|pairs|validation] [seeds]')
  }
  mkdirSync('.artifacts', { recursive: true })
  for (const name of mode === 'all' ? Object.keys(experiments) : [mode]) {
    const runs = Number(n ?? experiments[name])
    const count = Math.min(12, availableParallelism(), runs)
    console.log(name, runs, 'seeds per player')
    const results = await Promise.all(
      Array.from(
        { length: count },
        (_, i) =>
          new Promise((resolve, reject) => {
            const worker = new Worker(new URL(import.meta.url), { workerData: { i, count, runs, name } })
            worker.on('message', resolve).on('error', reject)
          }),
      ),
    )
    const rows = results.flat()
    writeFileSync('.artifacts/' + name + '.json', JSON.stringify(rows))
    for (const smart of [true, false]) {
      const group = rows.filter((r) => r.smart === smart)
      console.log(smart ? 'smart' : 'careful')
      console.table(
        [...new Set(group.map((row) => row.id))].map((id) => {
          const s = group.filter((r) => r.id === id)
          const pct = (fn) => ((100 * s.filter(fn).length) / runs).toFixed(1) + '%'
          if (name === 'validation') {
            return {
              id,
              ...Object.fromEntries(
                Array.from({ length: 8 }, (_, i) => [
                  (i + 1) * 20,
                  pct((r) => r.level === i + 1 && r.spins === 20),
                ]),
              ),
            }
          }
          return {
            id,
            cleared: pct((r) => r.spins === (name === 'opening' ? 20 : 40)),
            rescued: pct((r) => r.danger > 0),
          }
        }),
      )
    }
  }
  if (mode === 'all') await import('./levels-report.mjs')
} else {
  const { runnerImport } = await import('vite')
  const {
    module: { trial, effects, ladder, schedules, exampleCards },
  } = await runnerImport('./tests/levels.ts')
  const { i, count, runs, name } = workerData
  const costs = ['double', 'triple', 'quad', 'five', 'six']
  const scenarios =
    name === 'pairs'
      ? exampleCards.map((card) => ['quad', ...card])
      : name === 'pressure'
        ? [
            ['standard'],
            ['double'],
            ['triple'],
            ['five'],
            ['six'],
            ...Object.keys(effects)
              .filter((id) => !id.startsWith('boost'))
              .filter((id) => !costs.includes(id))
              .map((id) => ['quad', id]),
          ]
        : Object.keys(effects)
            .filter((id) => !id.startsWith('boost'))
            .map((id) => [id])
  const rows = []
  for (let seed = i + 1; seed <= runs; seed += count) {
    for (const smart of [true, false]) {
      if (name === 'validation') {
        for (const pace of Object.keys(schedules))
          for (const ranked of [false, true]) rows.push(...ladder(seed + 1000, smart, pace, ranked, 8))
      } else rows.push(...trial(seed, smart, scenarios, name === 'opening' ? 20 : 40))
    }
  }
  parentPort.postMessage(rows)
}
