// Reproduce the Level 1 comparison on the deployment tested, independent of local edits.
// node tests/opening-study.mjs [starts] [firstSeed] [policy ...]
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { relative } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { runnerImport } from 'vite'

const revision = 'dbd0f55df0faaaec9960cf0945881a7433f8709e'
const files = new Map()
const source = {
  name: 'deployed-opening', enforce: 'pre',
  load(id) {
    const file = relative(process.cwd(), id).replaceAll('\\', '/')
    if (!/^(src\/engine\/\w+|tests\/player)\.ts$/.test(file)) return
    if (!files.has(file)) {
      let code = execFileSync('git', ['show', revision + ':' + file], { encoding: 'utf8' })
      if (file === 'src/engine/game.ts') {
        const fee = 'tierCost(wheel.tiers[slot(wheel, t.row)] - 1)'
        assert.equal(code.split(fee).length, 2)
        code = code.replace(fee, '(g.trialFees?.[wheel.tiers[slot(wheel, t.row)] - 1] ?? ' + fee + ')')
      }
      files.set(file, code)
    }
    return files.get(file)
  },
}
const load = async path => (await runnerImport(path, { plugins: [source] })).module
const { createRun, spin, press, affordable, decline, juiceLine, overflowRisks, lockPreview,
  juiceWheel, coinCost, overflowRate, LINES, symbol, cooling } = await load('./src/engine/game.ts')
const { prepareTicket, planChallenge } = await load('./tests/player.ts')
const count = Number(process.argv[2] ?? 512), first = Number(process.argv[3] ?? 129)
assert(Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(first) && first > 0)
const round = [5, 20, 80, 320, 1280]
const green = { green: true }
const pairs = { green: true, pairs: true }
const policies = {
  planner: { planner: true },
  defaultLines: {},
  green,
  pairs,
  greenNoPump: { ...green, skip: true },
  greenBestRecovery: { ...green, best: true },
  greenNoCoinRisk: { ...green, noCoinRisk: true },
  greenLowerFees: { ...green, fees: round },
  greenBoth: { ...green, fees: round, noCoinRisk: true },
  pairsBoth: { ...pairs, fees: round, noCoinRisk: true },
  defaultBoth: { fees: round, noCoinRisk: true },
  funded: { ...green, fees: round, start: 357 },
  fundedPairs: { ...pairs, fees: round, start: 357 },
  pressureLive: { ...green, react: true },
  pressureStartOnly: { ...green, react: true, start: 357 },
  pressureRound: { ...green, react: true, fees: round },
  pressureFunded: { ...green, react: true, fees: round, start: 357 },
}
const gain = p => p.transfers.reduce((s,t) => s + t.gained, 0)
function lockPair(g, line) {
  for (const l of g.lines) {
    if (l === line) continue
    for (let i=0; i<6; i++) {
      if (!cooling(g,i) && !cooling(g,i+1) &&
          symbol(g.wheels[i], LINES[l][i]) === symbol(g.wheels[i+1], LINES[l][i+1])) {
        g.locks = [i, i+1]
        return
      }
    }
  }
}

function run(seed, policy) {
  const g = createRun(seed)
  if (policy.fees) g.trialFees = policy.fees
  if (policy.start) g.coins = policy.start
  let forced = 0, lost = 0, blocked = 0, short = 0, pressure = 0, absent = 0, pumps = 0
  let beforeFirstPress = false, firstPress = 0, coinsLost = 0, blockedBeforePress = false
  let charged = 0, reliefAttempts = 0
  while (g.levelSpins < 20) {
    const previous = g.stats.presses
    if (policy.planner) {
      if (!prepareTicket(g)) break
    } else {
      const line = juiceLine(g)
      g.lines = policy.green && line >= 3 ? [0,1,line] : [0,1,2]
      if (!affordable(g) && !press(g)) break
      const plans = g.wheels.map((_, i) => lockPreview(g, i))
      const { risks } = overflowRisks(g)
      if (risks.length) {
        pressure++
        const relief = plans.filter(p => risks.some(r => overflowRate(p.juice[r.fruit]) < r.rate))
        if (!relief.length) absent++
        else {
          if (!relief.some(p => p.canPay)) {
            blocked++
            if (!g.stats.presses) blockedBeforePress = true
          }
          if (!relief.some(p => p.coinFee + coinCost(g) <= g.coins)) short++
        }
      }
      // Pay for the most tiers on spins 4, 8, 12, 16 and 20. Cover the current spin.
      // Reactive players also try to reduce the sum of visible risk rates between purchases.
      if (!policy.skip && (g.levelSpins % 4 === 3 || (policy.react && risks.length))) {
        let best = -1, tiers = 0
        let reduction = 0
        for (const [i,p] of plans.entries()) {
          if (p.coinFee + coinCost(g) > g.coins) continue
          const relief = policy.react ? risks.reduce((n,r) => n + r.rate - overflowRate(p.juice[r.fruit]), 0) : 0
          if (!relief && g.levelSpins % 4 !== 3) continue
          if (relief > reduction || (relief === reduction && gain(p) > tiers)) {
            best = i
            tiers = gain(p)
            reduction = relief
          }
        }
        if (best >= 0) {
          if (reduction) reliefAttempts++
          charged += plans[best].coinFee
          assert.equal(juiceWheel(g, best).length, plans[best].transfers.length)
        }
      }
      if (policy.pairs) lockPair(g, line)
    }
    if (!previous && g.stats.presses) {
      firstPress = g.levelSpins + 1
      beforeFirstPress = forced > 0
    }
    if (gain({ transfers: g.pours }) >= 2) pumps++
    const r = spin(g)
    assert(r)
    if (!r.offer) continue
    const overflow = !!r.offer.overflow
    if (overflow) {
      forced++
      if (policy.noCoinRisk) r.offer.coinStake = 0
    }
    let percent
    if (policy.planner || (policy.best && overflow)) {
      const plan = planChallenge(g, r.offer)
      if (plan.percent || overflow) {
        g.lines = plan.lines
        g.locks = plan.locks
        percent = plan.percent
      }
    }
    if (!overflow && !percent) { decline(g); continue }
    const b = spin(g, percent || undefined)?.gamble
    assert(b)
    if (overflow && !b.won) { lost++; coinsLost += b.coinStake }
  }
  assert.equal(!!firstPress, !!g.stats.presses)
  assert(lost <= forced && blocked <= short && short <= pressure)
  return { seed, spins:g.levelSpins, score:g.levelScore, tasks:g.levelTasks, presses:g.stats.presses,
    firstPress, beforeFirstPress, forced, lost, coinsLost, pumps,
    ...(!policy.planner && { pressure, blocked, short, absent, charged, blockedBeforePress, reliefAttempts }) }
}

const results = {}
const summary = {}
const selected = process.argv.slice(4)
for (const name of selected.length ? selected : Object.keys(policies)) {
  assert(Object.hasOwn(policies, name))
  const policy = policies[name]
  const rows = Array.from({length:count}, (_,i) => run(i+first, policy))
  const n = test => rows.filter(test).length
  // Alternative goals are evaluated on the same completed boards. The simple
  // players never change their decisions based on the targets.
  const clear = (score,tasks) => n(r => r.spins===20 && r.score>=score && r.tasks>=tasks)
  results[name] = rows
  summary[name] = {
    press:n(r=>r.presses), pressBeforeOverflow:n(r=>r.presses&&!r.beforeFirstPress),
    forced:n(r=>r.forced), lost:n(r=>r.lost), pressure:policy.planner ? null : n(r=>r.pressure),
    blocked:policy.planner ? null : n(r=>r.blocked), short:policy.planner ? null : n(r=>r.short),
    broke:n(r=>r.spins<20), scoreOnly:n(r=>r.spins===20&&r.score<300&&r.tasks>=4),
    tasksOnly:n(r=>r.spins===20&&r.score>=300&&r.tasks<4), both:n(r=>r.spins===20&&r.score<300&&r.tasks<4),
    clear:clear(300,4), goal250:clear(250,3), goal200:clear(200,3), goal150:clear(150,3),
  }
  const s = summary[name]
  assert.equal(s.broke + s.scoreOnly + s.tasksOnly + s.both + s.clear, count)
}
console.table(summary)
mkdirSync('.artifacts',{recursive:true})
const suffix = selected.length ? '-subset' : ''
writeFileSync('.artifacts/opening-'+first+'-'+count+suffix+'.json', JSON.stringify({revision, count, first, summary, results}))
