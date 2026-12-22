import { historical } from './historical.mjs'
// node tests/strategy-study.mjs 300 progressive --trace baseline casual
// node tests/strategy-study.mjs 300 progressive noLocks noWild noKiwi noBerry noLemon neither
// node tests/strategy-study.mjs 300 progressive mod_jackpot mod_amplify mod_echo
// node tests/strategy-study.mjs 300 progressive --trace --multipliers
// node tests/strategy-study.mjs 300 progressive --trace --blueberry
// Run baseline with --trace first for a given schedule and size before mod_ tests.
// Uses the payout experiment's private engine instance. No browser game rules change.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { pricing } from './study-pricing.mjs'

// Intervene at the source, so subsequent decisions, goals, tasks and purchases
// all see the changed rules. Assert every hook matches exactly once.
const patches = {
  'engine/game.ts': [
    // Keep every distinct candidate for tracing and reproduce historical additive controls.
    ['let berry: Cell | undefined', 'let berry: Cell | undefined; const berries: Cell[] = []'],
    [
      'if (rate > royal) {',
      `if (berries.some(b=>b.wheel===cell.wheel && b.row===cell.row)) continue
       berries.push(cell)
       if (!globalThis.trial.off.has('berryStack')) royal += rate - 1
       else if (rate > royal) {`,
    ],
    ['return { lemon, zest, berry, royal }', 'return { lemon, zest, berry, royal, berries }'],
    [
      '* (h.zest ?? 1) * (h.royal ?? 1) *',
      `* (globalThis.trial.off.has("product") ?
      (h.zest ?? 1) + (h.royal ?? 1) - 1 : (h.zest ?? 1) * (h.royal ?? 1)) *`,
    ],
    [
      '&& canMimic(wild[i], fruit)) wilds.push(i)',
      `&& canMimic(wild[i], fruit)
      && (!globalThis.trial.off.has('extraWild') || !wilds.length)) wilds.push(i)`,
    ],
    [
      'const risks = betting ? [] : overflowRisks(g).risks',
      'const risks = betting || globalThis.trial.off.has("pressure") ? [] : overflowRisks(g).risks',
    ],
    [
      'return r[power][Math.min(MAX_TIER, tier)]',
      'return globalThis.trial.off.has(power) ? r[power][0] : r[power][Math.min(MAX_TIER, tier)]',
    ],
    [
      'return rank >= 0 && rank < tier',
      'return !globalThis.trial.off.has("wild") && rank >= 0 && rank < tier',
    ],
    [
      'const income = cap(coins + sum(flavor))',
      'const income = cap((globalThis.trial.off.has("history") ? 0 : coins) + sum(flavor))',
    ],
    [
      'const combo = 1 + extra * r.extraLine',
      'const combo = globalThis.trial.off.has("combo") ? 1 : 1 + extra * r.extraLine',
    ],
    [
      'h.paid = cap(h.paid * multiple)',
      'h.paid = bet && globalThis.trial.off.has("challengeCoins") ? 0 : cap(h.paid * multiple)',
    ],
    [
      'const bank = spinBalances(playing)',
      'globalThis.trial.before?.(playing,bet); const bank = spinBalances(playing)',
    ],
    [
      'res.landed = landedBoard(g.wheels, boost(playing, 3))',
      'globalThis.trial.matches?.(playing,res,bet,multiple,{matchPowers,rulesFor,LINES,slot,activeSymbol,fruitTier}); res.landed = landedBoard(g.wheels, boost(playing, 3))',
    ],
    ['g.last = res', 'globalThis.trial.after?.(g,res); g.last = res'],
  ],
  'engine/effects.ts': [
    [
      'return !!g.boosts?.includes(fruit)',
      'return !globalThis.trial.off.has("boosts") && !!g.boosts?.includes(fruit)',
    ],
  ],
  'engine/levels.ts': [
    [
      'const dynamic = typicalWin(g.taskHistory) * percent / 100',
      'const dynamic = globalThis.trial.off.has("dynamic") ? 0 : typicalWin(g.taskHistory) * percent / 100',
    ],
  ],
  'engine/modules.ts': [
    // Keep an inert placeholder for the purchased module. Respect slot occupancy
    // and exclusion from later draws, even when every module is switched off.
    ['!g.wheels.some((w) => w.module === id)', '!g.wheels.some((w) => (w.disabledId ?? w.module) === id)'],
    [
      "if (id === 'mutation') {",
      `const disabled = globalThis.trial.off.has('modules') || globalThis.trial.off.has('mod:'+id)
      if (disabled) w.disabledId=id
      else delete w.disabledId
      if (!disabled && id === 'mutation') {`,
    ],
    ['w.module = id', "w.module = disabled ? 'inactive' : id"],
    ["if (id === 'anchor')", "if (!disabled && id === 'anchor')"],
  ],
  'tests/player.ts': [
    ['if (cooling(g, i)) return', 'if (cooling(g, i) || globalThis.trial.off.has("locks")) return'],
    [
      'masks.map((mask) => mask | (1 << i))',
      'masks.filter(mask=>!globalThis.trial.off.has("multi") || !mask).map((mask) => mask | (1 << i))',
    ],
    [
      'bonus: sum(income) - locks.length',
      'bonus: (globalThis.trial.off.has("kiwiPlan") ? 0 : sum(income)) - locks.length',
    ],
  ],
  'tests/payout-study.ts': [
    ['planTicket(g, true)!', 'planTicket(g, !globalThis.trial.off.has("matchPlan"))!'],
    [
      'const plan = planChallenge(g, o)',
      'if (globalThis.trial.off.has("challengePlan")) { if(o.overflow) assert(spin(g)?.gamble); else assert(decline(g)); return } const plan = planChallenge(g, o)',
    ],
    [
      'const i = planner ? choosePump(g)',
      'const i = globalThis.trial.off.has("pump") ? -1 : planner ? choosePump(g)',
    ],
  ],
}
const experiment = {
  name: 'strategy-controls',
  enforce: 'pre',
  transform(code, id) {
    const key = Object.keys(patches).find((k) => id.replaceAll('\\', '/').endsWith('/' + k))
    if (!key) return
    for (const [from, to] of patches[key]) {
      assert.equal(code.split(from).length, 2, 'Check study hook: ' + from)
      code = code.replace(from, to)
    }
    return code
  },
}
const variants = {
  baseline: [],
  casual: [],
  noLocks: ['locks'],
  oneLock: ['multi'],
  kiwiLocks: ['matchPlan'],
  noPump: ['pump'],
  noKiwi: ['flavor'],
  noWild: ['wild'],
  noLemon: ['zest'],
  noBerry: ['royal'],
  neither: ['royal', 'zest'],
  noModules: ['modules'],
  noCombo: ['combo'],
  noBoosts: ['boosts'],
  noCoinHistory: ['history'],
  basicChallenges: ['challengePlan'],
  noLocksOrWild: ['locks', 'wild'],
  noPayReels: ['mod:jackpot', 'mod:amplify', 'mod:golden', 'mod:echo'],
  noKiwiPriority: ['kiwiPlan'],
  noChallengeCoins: ['challengeCoins'],
  noZestOrModules: ['zest', 'modules'],
  noBerryOrModules: ['royal', 'modules'],
  noWildOrModules: ['wild', 'modules'],
  noKiwiOrHistory: ['flavor', 'history'],
  noWildOrKiwi: ['wild', 'flavor'],
  additive: ['product'],
  singleWild: ['extraWild'],
  bothLimits: ['product', 'extraWild'],
  noDynamic: ['dynamic'],
  noPressure: ['pressure'],
}

// [Zest 4, Zest 5, Royal 4, Royal 5]. Keep tiers 1–3 and all stacking intact.
const multipliers = {
  original: [18, 65, 6, 20],
  moderate: [9, 20, 4, 8],
  compact: [6, 10, 3, 5],
  smooth: [5, 8, 3, 4],
  low: [4, 6, 2.5, 3],
}
const numeric = Object.keys(multipliers).flatMap((id) => [id + '-planner', id + '-casual'])

// Keep the previous smooth Lemon curve and all lower tiers. Include an
// additive control and compare the strongest effective Blueberry per streak.
const berryTests = {
  stacked: [3, 4],
  b34: [3, 4],
  b35: [3, 5],
  b36: [3, 6],
  b46: [4, 6],
  b38: [3, 8],
  b48: [4, 8],
  b410: [4, 10],
  b512: [5, 12],
  b620: [6, 20],
}
const berryNames = Object.keys(berryTests).flatMap((id) => [id + '-planner', id + '-casual'])

if (!isMainThread) {
  const { runnerImport } = await import('vite')
  const {
    module: { simulate, RULES },
  } = await runnerImport('./tests/payout-study.ts', { plugins: [historical, pricing, experiment] })
  const { n, schedule, tests, i, workers, trace, installed } = workerData
  const tracker = trace ? await import('./strategy-trace.mjs') : null
  const original = [...RULES.zest.slice(4), ...RULES.royal.slice(4)]
  assert.deepEqual(original, [5, 8, 3, 6])
  for (let seed = i + 1; seed <= n; seed += workers) {
    const batch = []
    for (const name of tests) {
      // Prior to the first installation a single-module intervention is identical.
      if (installed && name.startsWith('mod_') && !installed[seed - 1].includes(name.slice(4))) continue
      const [id, player] = name.split('-')
      const values = berryTests[id] ? [5, 8, ...berryTests[id]] : (multipliers[id] ?? original)
      RULES.zest.splice(4, 2, ...values.slice(0, 2))
      RULES.royal.splice(4, 2, ...values.slice(2))
      const off = [...(variants[name] ?? (name.startsWith('mod_') ? ['mod:' + name.slice(4)] : []))]
      if (id !== 'stacked' && !multipliers[id]) off.push('berryStack')
      const stats = tracker?.track(off)
      globalThis.trial = { off: new Set(off), ...stats?.hooks }
      const rows = simulate(
        seed,
        name === 'casual' || player === 'casual' ? 'casual' : 'planner',
        'cap',
        5,
        schedule,
      )
      batch.push({ seed, name, rows, stats: stats?.data })
    }
    parentPort.postMessage(batch)
  }
} else {
  const [size = '2', schedule = 'progressive', ...tests] = process.argv.slice(2)
  const n = Number(size),
    workers = Math.min(n, availableParallelism(), 16)
  const trace = tests.includes('--trace')
  if (trace) tests.splice(tests.indexOf('--trace'), 1)
  if (tests.includes('--multipliers')) tests.splice(tests.indexOf('--multipliers'), 1, ...numeric)
  if (tests.includes('--blueberry')) tests.splice(tests.indexOf('--blueberry'), 1, ...berryNames)
  if (!tests.length) tests.push('baseline', 'casual')
  assert(
    tests.every(
      (name) =>
        Object.hasOwn(variants, name) ||
        numeric.includes(name) ||
        berryNames.includes(name) ||
        /^mod_[a-z]+$/.test(name),
    ),
  )
  assert(Number.isInteger(n) && n > 0 && ['progressive', 'aggressive', 'linear'].includes(schedule))
  const results = []
  const prefix = '.artifacts/strategy-' + schedule + '-' + n + '-'
  const installed = tests.some((t) => t.startsWith('mod_'))
    ? JSON.parse(readFileSync(prefix + 'baseline-trace.json', 'utf8')).map((b) =>
        Object.keys(b.stats.modules),
      )
    : null
  let seedsDone = 0
  const start = Date.now()
  await Promise.all(
    Array.from(
      { length: workers },
      (_, i) =>
        new Promise((resolve, reject) => {
          new Worker(new URL(import.meta.url), {
            workerData: { n, schedule, tests, i, workers, trace, installed },
          })
            .on('message', (batch) => {
              results.push(...batch)
              const done = ++seedsDone
              if (done % Math.ceil(n / 10) === 0)
                console.log(done + '/' + n + ' seeds · ' + Math.round((Date.now() - start) / 1000) + 's')
            })
            .on('error', reject)
            .on('exit', (code) => (code ? reject(Error('worker exit ' + code)) : resolve()))
        }),
    ),
  )
  assert.equal(seedsDone, n)
  mkdirSync('.artifacts', { recursive: true })
  for (const name of tests) {
    const group = results.filter((s) => s.name === name).sort((a, b) => a.seed - b.seed)
    assert.equal(
      group.length,
      name.startsWith('mod_') ? installed.filter((list) => list.includes(name.slice(4))).length : n,
    )
    writeFileSync(prefix + name + (trace ? '-trace' : '') + '.json', JSON.stringify(group))
    const alive = group.filter((s) => s.rows[9]?.clear)
    const wallets = alive.map((s) => s.rows[9].wallet).sort((a, b) => a - b)
    const mid = Math.floor(wallets.length / 2)
    console.log(
      name,
      alive.length,
      'clears, median base spins',
      wallets.length % 2 ? wallets[mid] : (wallets[mid - 1] + wallets[mid]) / 2,
    )
  }
}
