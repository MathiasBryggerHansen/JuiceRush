// node tests/pressure-study.mjs 512 live fixed juice odds half
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'

const curve = growth => Array.from({length: 10}, (_, i) => Math.round(21 * growth ** i))
const prices = {
  live: null, medium: curve(1.35), gentle: curve(1.25), ticketsOnly: curve(1.25),
  lowerKiwi: curve(1.25), liveLowerKiwi: null, moderateKiwi: curve(1.25),
  linear: Array.from({length: 10}, (_, i) => 21 + 6 * i),
}
const measured = { measure: true, payout: 'half' }
const kiwi = { lowerKiwi: [8, 16], liveLowerKiwi: [8, 16], moderateKiwi: [16, 48] }
const matchReward = { ...measured, interval: 4, capacity: 1, shared: true, matchOnly: true }
const flexible = { ...measured, audit: true, premium: 1.5, collateral: 'one', waitForValue: true }
const flexTanks = { ...flexible, target: 550, capacity: 1, shared: true, matchOnly: true }
const betStudy = { ...measured, audit: true, collateral: 'one', target: 550, reward: 'none' }
const royalStudy = { ...betStudy, tierWeight: 1, reward: 'fixed', royalPrize: 3 }
const freshRoyal = { ...royalStudy, freshRoyal: true }
const dualRules = { ...freshRoyal, royalStake: 50, dual: true }
const setupPlayer = { ...dualRules, adapt: true, setup: true }
const higherScores = [300, 750, 1800, 3500, 6500, 11000, 18000, 32000, 56000, 100000]
const higherTasks = [4, 5, 5, 5, 5, 6, 6, 6, 6, 6]
const noDrain = { ...setupPlayer, scores: higherScores, tasks: higherTasks, noDrain: true }
const spend = { ...noDrain, reserve: 0, moduleReserve: 1 }
const profitScore = { ...noDrain, push: 'behind', profitScore: true }
const reelScore = { ...profitScore, reel: 'score' }
const variants = {
  profitScore,
  carryHalf: { ...profitScore, carry: 0.5 },
  carryAll: { ...profitScore, carry: 1 },
  carryLimited: { ...profitScore, carry: 0.5, carryCap: 0.25 },
  reelCoins: { ...profitScore, reel: 'coins' },
  reelScore,
  pumpFixed: { ...reelScore, pumpPrice: 'fixed' },
  pumpWallet: { ...reelScore, pumpPrice: 'wallet' },
  pumpGoal: { ...reelScore, pumpPrice: 'goal' },
  pumpLevel: { ...reelScore, pumpPrice: 'level' },
  pumpCurve: { ...reelScore, pumpPrice: 'curve' },
  weighTicket: { ...reelScore, weighPrice: true },
  weighFixed: { ...reelScore, weighPrice: true, pumpPrice: 'fixed' },
  weighWallet: { ...reelScore, weighPrice: true, pumpPrice: 'wallet' },
  reelChase: { ...profitScore, reel: 'score', chaseUpgrade: true },
  reelSplit: { ...profitScore, reel: 'split' },
  dualControl: dualRules,
  dualStatic: { ...dualRules, fixedWeights: true },
  dualPlanner: { ...dualRules, adapt: true },
  dualSetup: setupPlayer,
  raiseScores: { ...setupPlayer, scores: higherScores },
  raiseTasks: { ...setupPlayer, tasks: higherTasks },
  raiseBoth: { ...setupPlayer, scores: higherScores, tasks: higherTasks },
  noDrain, spend,
  skipBets: { ...noDrain, declineAll: true },
  pushBehind: { ...noDrain, push: 'behind' },
  pushScore: { ...noDrain, push: 'score' },
  pushTasks: { ...noDrain, push: 'tasks' },
  pushAlways: { ...noDrain, push: 'always' },
  spendAndPush: { ...spend, push: 'behind' },
  spendAlways: { ...spend, push: 'always' },
  raiseBothControl: { ...dualRules, scores: higherScores, tasks: higherTasks },
  upgradedRoyal: royalStudy, freshRoyal,
  royal50: { ...freshRoyal, royalStake: 50 },
  royalCompare: { ...freshRoyal, royalStake: 50, compareStakes: true },
  royal50Triple: { ...freshRoyal, royalStake: 50, royalProfit: 3 },
  oldBets: betStudy, jointBets: { ...betStudy, tierWeight: 0 },
  downside: { ...betStudy, tierWeight: 1 },
  fixedTiers: { ...betStudy, tierWeight: 1, reward: 'fixed' },
  replayOffers: { ...betStudy, tierWeight: 1, reward: 'fixed', compareOffers: true },
  royalPrices: { ...betStudy, tierWeight: 1, reward: 'fixed', compareOffers: true, compareRoyal: true },
  scaledTiers: { ...betStudy, tierWeight: 1, reward: 'scaled' },
  lightTiers: { ...betStudy, tierWeight: 0.5, reward: 'fixed' },
  heavyTiers: { ...betStudy, tierWeight: 2, reward: 'fixed' },
  audit: { ...measured, payout: 'none', fee: 0, audit: true },
  auditProposed: { ...measured, audit: true },
  oneTier: { ...measured, audit: true, collateral: 'one' },
  liveTier: { ...measured, payout: 'none', fee: 0, audit: true, collateral: 'one' },
  tier550: { ...measured, audit: true, collateral: 'one', target: 550 },
  tierTanks: { ...measured, audit: true, collateral: 'one', target: 550, capacity: 1, shared: true, matchOnly: true },
  allCopies: { ...measured, audit: true, collateral: 'all' },
  flexTanks, flexEager: { ...flexTanks, waitForValue: false },
  current: { measure: true, payout: 'none', fee: 0 }, proposed: measured,
  fourth: { ...measured, interval: 4 },
  tanks: { ...measured, capacity: 0.25 },
  fourthTanks: { ...measured, interval: 4, capacity: 0.25 },
  fourthShared: { ...measured, interval: 4, capacity: 0.25, shared: true },
  halfTarget: { ...measured, interval: 4, capacity: 0.25, shared: true, target: 500 },
  matchTanks: { ...matchReward, target: 500 },
  matchNormal: { ...matchReward, target: 550 },
  matchHard: { ...matchReward, target: 825, hard: true },
  control: { payout: 'none', fee: 0 }, fees: { payout: 'none' },
  stakes: { fee: 0 }, fixed: {}, half: { payout: 'half' }, juice: { payout: 'juice' },
  odds: { payout: 'odds' }, noRefund: { refund: 0 }, cheap: { fee: 0.5 },
  decline: { declineAll: true }, hard: { hard: true },
  hardHalf: { hard: true, payout: 'half' }, hardControl: { hard: true, payout: 'none', fee: 0 },
}
if (!isMainThread) {
  const { runnerImport } = await import('vite')
  const { n, offset, schedule, names, i, workers } = workerData
  const tickets = prices[schedule]
  const capacity = names.some(name => variants[name].capacity)
  const targets = names.some(name => variants[name].target)
  const royalStudyEnabled = names.some(name => variants[name].freshRoyal)
  // Change the shared source of ticket, Press, reel and upgrade prices.
  const plugin = {
    name: 'study-tickets', enforce: 'pre',
    transform(code, id) {
      if (royalStudyEnabled && id.replaceAll('\\', '/').endsWith('/src/engine/legendary.ts')) {
        const from = 'if (fruit === 5 && tier > 0)'
        assert.equal(code.split(from).length, 2)
        return code.replace(from, 'if (fruit === 5 && !overflow && (tier > 0 || g.studyFreshRoyal))')
      }
      if (royalStudyEnabled && id.replaceAll('\\', '/').endsWith('/src/engine/game.ts')) {
        const from = 'stakeAmount(g.wager?.bank ?? g.juice[offer.fruit])'
        assert.equal(code.split(from).length, 2)
        code = code.replace(from, 'stakeAmount(g.wager?.bank ?? g.juice[offer.fruit], offer.royal ? g.studyRoyalStake : undefined)')
        if (!capacity && schedule !== 'ticketsOnly') return code
      }
      if (capacity && id.replaceAll('\\', '/').endsWith('/src/engine/game.ts')) {
        const from = "scaledRate(balance, modifier(g, 'overflow'))"
        assert.equal(code.split(from).length, 3)
        code = code.replaceAll(from, "scaledRate(balance, modifier(g, 'overflow') * (g.studyCapacity?.[fruit] ?? 1))")
        if (schedule !== 'ticketsOnly') return code
      }
      if (schedule === 'ticketsOnly') {
        if (!id.replaceAll('\\', '/').endsWith('/src/engine/game.ts')) return
        const from = 'return ticketFor(g.cards.length + 1)'
        assert.equal(code.split(from).length, 2)
        return code.replace(from, 'return ' + JSON.stringify(tickets) + '[g.cards.length] ?? ticketFor(g.cards.length + 1)')
      }
      if (!id.replaceAll('\\', '/').endsWith('/src/engine/levels.ts')) return
      if (kiwi[schedule]) {
        const from = 'flavor: [0, 1, 2, 4, 60, 200]'
        assert.equal(code.split(from).length, 2)
        code = code.replace(from, 'flavor: ' + JSON.stringify([0, 1, 2, 4, ...kiwi[schedule]]))
      }
      if (targets) {
        // Even a final-spin challenge must observe both requirements.
        if (names.some(name => variants[name].dual)) {
          const gate = 'g.levelScore < levelTarget(g)'
          assert.equal(code.split(gate).length, 2)
          code = code.replace(gate, '(g.levelScore < levelTarget(g) || (g.studyGoals && g.stats.completed < g.studyGoals.requiredTotal))')
        }
        const from = 'payoutTarget(levelOf(g), g.hard)'
        assert.equal(code.split(from).length, 2)
        code = code.replace(from, '(g.studyGoals?.score ?? (g.studyTarget && levelOf(g) >= 3 ? g.studyTarget * 2 ** (levelOf(g) - 3) : ' + from + '))')
      }
      if (!tickets) return code
      const from = 'const tickets = [21, 30, 45, 65, 95, 140, 210, 315, 470, 700]'
      assert.equal(code.split(from).length, 2)
      return code.replace(from, 'const tickets = ' + JSON.stringify(tickets))
    },
  }
  const { module: { simulate, check, checkRoyalStudy } } = await runnerImport('./tests/pressure-study.ts', {
    plugins: tickets || capacity || targets || kiwi[schedule] || royalStudyEnabled ? [plugin] : [],
  })
  if (!i && !tickets) check()
  if (!i && royalStudyEnabled) checkRoyalStudy()
  for (let seed = offset + i + 1; seed <= offset + n; seed += workers)
    parentPort.postMessage(names.map(name => ({
      name, seed, rows: simulate(seed, {
        fee: 1, reserve: 3, refund: 0.5, payout: 'fixed', ...variants[name],
      }),
    })))
} else {
  const [size = '4', schedule = 'live', ...names] = process.argv.slice(2)
  const n = Number(size), offset = Number(process.env.OFFSET ?? 0)
  if (!names.length) names.push('control', 'fixed')
  assert(Number.isSafeInteger(n) && n > 0 && Number.isSafeInteger(offset) && offset >= 0)
  assert(Object.hasOwn(prices, schedule) && names.every(k => Object.hasOwn(variants, k)))
  const workers = Math.min(12, n, availableParallelism())
  const runs = []
  await Promise.all(Array.from({length: workers}, (_, i) => new Promise((resolve, reject) => {
    new Worker(new URL(import.meta.url), {workerData: {n, offset, schedule, names, i, workers}})
      .on('message', batch => runs.push(...batch))
      .on('error', reject)
      .on('exit', code => code ? reject(Error('Worker exit ' + code)) : resolve())
  })))
  mkdirSync('.artifacts', { recursive: true })
  for (const name of names) {
    const group = runs.filter(r => r.name === name).sort((a,b) => a.seed - b.seed)
    assert.equal(group.length, n)
    assert(group.every((r,i) => r.seed === offset + i + 1))
    writeFileSync(`.artifacts/pressure-${schedule}-${name}-${n}-${offset}.json`, JSON.stringify(group))
    const count = test => group.filter(r => test(r.rows)).length
    const wins = count(rows => rows[9]?.clear)
    const broke = count(rows => rows.at(-1).spins < 20)
    if (variants[name].dual) {
      const failures = (score, task) => count(rs => {
        const r = rs.at(-1)
        return r.spins === 20 && !r.clear && (r.score < r.scoreGoal) === score && (r.tasks < r.taskGoal) === task
      })
      const scoreOnly = failures(true, false), tasksOnly = failures(false, true), both = failures(true, true)
      assert.equal(scoreOnly + tasksOnly + both + broke + wins, n)
      console.log(name, { scoreOnly, tasksOnly, both, broke })
    }
    const rows = group.flatMap(r => r.rows)
    const total = key => rows.reduce((s, row) => s + row[key], 0)
    const percent = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : 'n/a'
    console.log(schedule, name, { n, wins, clear: percent(wins, n), broke, missed: n - wins - broke,
      press: percent(count(rs => rs.some(x => x.presses)), n),
      drain: percent(count(rs => rs.some(x => x.drains)), n),
      accepted: percent(total('accepted'), total('offers')),
      pumpBlockedAfterLoss: percent(total('blockedAfter'), total('afterLoss')),
      repeatAfterLoss: percent(total('repeated'), total('afterLoss')) })
    if (variants[name].measure) {
      const perLevel = key => (20 * total(key) / total('spins')).toFixed(2)
      console.log('Per 20 turns', Object.fromEntries(
        ['available', 'canGainTwo', 'canGainThree', 'pumps', 'gainTwo', 'gainThree', 'tiers', 'forced', 'tasks']
          .map(k => [k, perLevel(k)])))
    }
    if (variants[name].reward) {
      if (variants[name].royalPrize) console.log('Tier-zero Royal', { seen: total('freshRoyalOffers'), taken: total('freshRoyalTaken') })
      if (rows[0].royalChoices) {
        const counts = Object.fromEntries(Object.keys(rows[0].royalChoices).map(key =>
          [key, rows.reduce((s, row) => s + row.royalChoices[key], 0)]))
        assert.equal(counts.half, rows.reduce((s, row) => s + row.decisions.royal.accepted, 0))
        console.log('Royal acceptance by stake', counts)
      }
      if (rows[0].royalPayouts) console.log('Royal +3 tiers, accepted by profit scale',
        Object.fromEntries(Object.keys(rows[0].royalPayouts).map(key =>
          [key, rows.reduce((s, row) => s + row.royalPayouts[key], 0)])))
      for (const kind of ['legendary', 'royal']) {
        const sum = key => rows.reduce((s, row) => s + row.decisions[kind][key], 0)
        const seen = sum('seen'), accepted = sum('accepted')
        const repriced = rows[0].sameOffers?.[kind].map((_, j) =>
          rows.reduce((s, row) => s + row.sameOffers[kind][j], 0))
        if (repriced) assert.equal(repriced[1], accepted)
        console.log(kind, { seen, accepted, takeRate: percent(accepted, seen),
          winRate: percent(sum('won'), accepted), gained: sum('gained'), lost: sum('lost'),
          skippedForRisk: sum('skippedForRisk'), takenForReward: sum('takenForReward'), repriced })
      }
    }
  }
}
