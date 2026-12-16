import { readFileSync, writeFileSync } from 'node:fs'
import { runnerImport } from 'vite'
const {
  module: { effects, schedules },
} = await runnerImport('./tests/levels.ts')
const data = {}
for (const file of ['pressure', 'opening', 'pairs', 'validation']) {
  const rows = JSON.parse(readFileSync('.artifacts/' + file + '.json', 'utf8'))
  data[file] = Object.groupBy(rows, (r) => r.id)
}
const { opening, pressure, pairs, validation } = data
const n = opening.standard.length / 2
const held = validation['steady-ranked'].filter((r) => r.level === 1).length / 2
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
const pct = (rows, fn) => (100 * rows.filter(fn).length) / rows.length
const round = (x) => Math.round(x * 100) / 100
const split = (rows, fn) => [true, false].map((flag) => round(fn(rows.filter((r) => r.smart === flag))))
const clear = (rows) => pct(rows, (r) => r.spins === 40)
const control = pressure['quad+standard']
// The two strategies on the same seed form one pair of observations.
// First average within a seed, then estimate sampling error across seeds.
function summarize(rows) {
  const flags = (rs) => new Map(rs.map((r) => [r.seed + '-' + r.smart, Number(r.spins === 40)]))
  const a = flags(rows),
    b = flags(control)
  if (a.size !== n * 2 || b.size !== n * 2) throw Error('Inconsistent trials')
  const diffs = Array.from({ length: n }, (_, i) =>
    [true, false].reduce((d, smart) => {
      const key = i + 1 + '-' + smart
      return d + 50 * (a.get(key) - b.get(key))
    }, 0),
  )
  const delta = mean(diffs)
  if (!Number.isFinite(delta)) throw Error('Mismatched seeds')
  const margin = 1.96 * Math.sqrt(mean(diffs.map((x) => (x - delta) ** 2)) / (n - 1))
  const labels = rows[0].id
    .split('+')
    .slice(1)
    .map((id) => effects[id].label)
  return { label: labels.join(' / '), clear: split(rows, clear), delta: round(delta), margin: round(margin) }
}
const summarizeAll = (groups) => groups.map(summarize).sort((a, b) => b.delta - a.delta)
const prices = ['standard', 'double', 'triple', 'quad', 'five', 'six'].map((id) => ({
  rescue: split(opening[id], (rs) => pct(rs, (r) => r.danger > 0)),
  one: split(opening[id], (rs) => pct(rs, (r) => r.spins === 20)),
  two: split(id === 'quad' ? control : pressure[id], clear),
}))
const levels = Array.from({ length: 8 }, (_, i) => i + 1)
const paths = Object.entries(validation).map(([id, rows]) => {
  const [pace, pick] = id.split('-')
  const costs = levels.map((l) => 1 + schedules[pace].filter((v) => v <= l).length)
  const rates = levels.map((l) =>
    split(rows, (rs) => (100 * rs.filter((r) => r.level === l && r.spins === 20).length) / held),
  )
  return { pace, pick, costs, rates }
})
const summary = {
  n,
  held,
  paths,
  prices,
  control: split(control, clear),
  singles: summarizeAll(
    Object.values(pressure).filter((rs) => rs[0].id.startsWith('quad+') && rs !== control),
  ),
  cards: summarizeAll(Object.values(pairs)),
}
const html = readFileSync('tests/levels-report.html', 'utf8').replace('/*DATA*/', JSON.stringify(summary))
writeFileSync('level-balance.html', html)
console.log('Wrote level-balance.html')
