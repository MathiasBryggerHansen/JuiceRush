// node tests/pump-study.mjs [seeds] [scenario ...]
// Append Ranked to a scenario to use the upgrade preferences from run-balance.ts.
// Set OFFSET to use new seeds. Each scenario gets the same starts and player.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'

const proposed = [5, 21, 84, 336, 1344]
const round = [5, 20, 80, 320, 1280]
const scenarios = {
  deployed: { fees: [25, 75, 225, 675, 2025] },
  local: {},
  proposed: { fees: proposed },
  round: { fees: round },
  steep: { fees: [5, 125, 300, 1200, 4800] },
  choice: { fees: round, choice: true },
  bank: { fees: round, bank: true },
  selective: { fees: round, bank: true, selective: true },
  freeChoice: { fees: round, selective: true, choice: true },
  flexible: { fees: round, bank: true, selective: true, choice: true },
  score75: { fees: round, bank: true, selective: true, choice: true, lateScore: 0.75 },
  score50: { fees: round, bank: true, selective: true, choice: true, lateScore: 0.5 },
  save: { fees: round, selective: true },
  earlyBank: { fees: round, bank: true, selective: true, choice: true, through: 3 },
  cautious: { fees: round, reserve: 3 },
  delayed: { fees: round, wait: 10 },
  delayedBank: { fees: round, wait: 10, bank: true, selective: true, choice: true },
  delayedChoice: { fees: round, wait: 10, choice: true },
  delayedLive: { fees: [25, 75, 225, 675, 2025], wait: 10 },
}

// Override prices, optional tier ceilings and late score goals only in Vite. Preview,
// settlement and the planner's valuation of tiers at risk use the same fee.
const study = {
  name: 'pump-pricing-study', enforce: 'pre',
  transform(code, id) {
    const path = id.replaceAll('\\', '/')
    if (path.endsWith('/src/engine/levels.ts')) {
      const from = 'g.legacyLevel ? 0 : payoutTarget(levelOf(g), g.hard)'
      assert.equal(code.split(from).length, 2, 'Check study hook: ' + from)
      return code.replace(from, 'g.legacyLevel ? 0 : Math.round(payoutTarget(levelOf(g), g.hard) * (levelOf(g) > 3 ? (g.lateScore ?? 1) : 1))')
    }
    if (!path.endsWith('/src/engine/game.ts')) return
    for (const [from, to] of [
      ['return Math.round(baseTicket(g) * pumpTickets[destinationTier])',
        'return g.studyFees?.[destinationTier - 1] ?? Math.round(baseTicket(g) * pumpTickets[destinationTier])'],
      ['w.tiers[k] >= MAX_TIER || seen.has(fruit)', 'w.tiers[k] >= (g.ceiling ?? MAX_TIER) || seen.has(fruit)'],
      ['wheel.tiers[k] < MAX_TIER &&', 'wheel.tiers[k] < (g.ceiling ?? MAX_TIER) &&'],
    ]) {
      assert.equal(code.split(from).length, 2, 'Check study hook: ' + from)
      code = code.replace(from, to)
    }
    return code
  },
}

async function simulate({ count, offset, names, index, workers }) {
  const { runnerImport } = await import('vite')
  const load = async path => (await runnerImport(path, { plugins: [study] })).module
  const { createRun, spin, spinLevel, decline, pressValue, coinCost, baseTicket, lockPreview,
    juiceWheel, press, pumpCoinFee } = await load('./src/engine/game.ts')
  const { levelLength, chooseCard, pending, goalsMet, levelTarget, taskTarget } = await load('./src/engine/levels.ts')
  const { upgrade } = await load('./tests/run-balance.ts')
  const { install } = await load('./src/engine/modules.ts')
  const { planTicket, choosePump, planChallenge } = await load('./tests/player.ts')
  const gained = transfers => transfers.reduce((n, t) => n + t.gained, 0)
  const results = {}
  for (const name of names) {
    const ranked = name.endsWith('Ranked')
    const policy = scenarios[name.replace(/Ranked$/, '')]
    results[name] = []
    for (let seed = offset + index + 1; seed <= offset + count; seed += workers) {
      const g = createRun(seed)
      g.studyFees = policy.fees
      g.lateScore = policy.lateScore
      if (policy.lateScore) assert.equal(levelTarget({ ...g, cards: [[], [], []] }), Math.round(2275 * policy.lateScore))
      const rows = []
      // Begin with one use. Refill before turns 5, 9, 13, 17 and the next level. Unused charges carry over.
      let charges = 0
      for (let level = 1; level <= 10; level++) {
        const bank = policy.bank && level <= (policy.through ?? 10)
        const lives = g.stats.presses
        let pumps = 0, meaningful = 0, big = 0, available = 0, paid = 0, expensive = 0, tickets = 0
        let downshift = 0, largestGap = 0, gap = 0
        const base = baseTicket(g)
        while (g.levelSpins < levelLength) {
          if (bank && g.levelSpins % 4 === 0) charges++
          const before = g.coins, used = g.stats.presses
          const goals = { score: levelTarget(g), tasksLeft: Math.max(0, taskTarget(g) - g.levelTasks), setup: true }
          const plan = () => planTicket(g, true, goals)
          let ticket = plan()
          if (!ticket && press(g)) ticket = plan()
          if (!ticket) break
          const apply = p => { g.lines = [...p.lines]; g.locks = p.locks }
          apply(ticket)
          const cap = g.coins - coinCost(g) - (policy.reserve ?? 0) * base
          const eligible = (_, p) => p.coinFee <= cap && (!policy.selective || gained(p.transfers) >= 2)
          const allowed = (!bank || charges > 0) && (level > 1 || g.levelSpins >= (policy.wait ?? 0))
          // Count full-tier quotes separately from what the planner decides to buy.
          if (allowed && g.wheels.some((_, i) => {
            const p = lockPreview(g, i)
            return p.coinFee <= cap && gained(p.transfers) >= 2
          })) available++
          let wheel = -1
          if (allowed) {
            // Try a lower ceiling only if no full-price plan passes the player's checks.
            for (let tier = 5; tier >= (policy.choice ? 1 : 5); tier--) {
              g.ceiling = tier
              wheel = choosePump(g, eligible, goals, (_, p) => p.coinFee)
              if (wheel >= 0) break
            }
          }
          if (wheel >= 0) {
            const quote = lockPreview(g, wheel)
            const transfers = juiceWheel(g, wheel)
            assert(transfers.length && gained(transfers) === gained(quote.transfers))
            const fee = before + (g.stats.presses - used) * pressValue(g) - g.coins
            assert.equal(fee, quote.coinFee)
            assert.equal(fee, transfers.reduce((n,t) => {
              const w = g.wheels[wheel]
              const tier = w.tiers[(w.stop + t.row) % w.strip.length]
              return n + (policy.fees?.[tier - 1] ?? pumpCoinFee(g, tier))
            }, 0))
            paid += fee
            pumps++
            if (bank) charges--
            if (g.ceiling < 5) downshift++
            if (fee > 200) expensive++
            apply(plan())
          }
          delete g.ceiling
          const tiers = gained(g.pours)
          if (tiers >= 2) { meaningful++; gap = 0 }
          else largestGap = Math.max(largestGap, ++gap)
          if (tiers >= 3) big++
          const r = spin(g)
          assert(r)
          tickets += r.coinCost
          if (!r.offer) continue
          const { lines, locks, percent } = planChallenge(g, r.offer)
          if (!percent && !r.offer.overflow) decline(g)
          else {
            g.lines = lines
            g.locks = locks
            assert(spin(g, percent || undefined)?.gamble)
          }
        }
        rows.push({ missedScore: +(g.levelScore < levelTarget(g)), missedTasks: +(g.levelTasks < taskTarget(g)),
          turns: g.levelSpins, pumps, meaningful, big, available, paid, tickets, expensive, downshift, largestGap,
          balance: g.coins, usedPress: +(lives < g.stats.presses), broke: +(g.levelSpins < levelLength),
          clear: +(g.levelSpins === levelLength && goalsMet(g)) })
        if (!pending(g) || level === 10) break
        if (ranked) {
          upgrade(g, 0, true)
          continue
        }
        // Keep the first-choice upgrade and card policy used in task-balance.mjs.
        const reel = Math.max(0, g.wheels.findIndex(w => !w.module))
        assert(spinLevel(g, 0) && install(g, reel, g.levelRoll.options[0], 5) && chooseCard(g, 0))
      }
      results[name].push({ seed, rows })
    }
  }
  return results
}

function summarize(runs) {
  const levels = []
  for (let i = 0; i < 10; i++) {
    const rows = runs.map(run => run.rows[i]).filter(Boolean)
    if (!rows.length) break
    const sum = k => rows.reduce((n,r) => n + r[k], 0)
    const median = k => {
      const sorted = rows.map(r => r[k]).sort((a,b) => a - b)
      return (sorted[sorted.length >> 1] + sorted[(sorted.length - 1) >> 1]) / 2
    }
    const rate = k => +(20 * sum(k) / sum('turns')).toFixed(2)
    const pct = n => +(100 * n / rows.length).toFixed(1)
    levels.push({ level: i+1, entered: rows.length, meaningful: rate('meaningful'), all: rate('pumps'), available: rate('available'),
      threePlus: rate('big'), fourToSix: pct(rows.filter(r => r.meaningful >= 4 && r.meaningful <= 6).length),
      gap: median('largestGap'), over200: rate('expensive'), capped: rate('downshift'),
      press: pct(sum('usedPress')), bankrupt: sum('broke'), clears: sum('clear'),
      pumpSpend: median('paid'), tickets: median('tickets'), balance: median('balance') })
  }
  return levels
}

if (!isMainThread) parentPort.postMessage(await simulate(workerData))
else {
  const count = Number(process.argv[2] ?? 128), offset = Number(process.env.OFFSET ?? 0)
  const names = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(scenarios)
  assert(Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(offset) && offset >= 0)
  assert(names.every(name => Object.hasOwn(scenarios, name.replace(/Ranked$/, ''))))
  const workers = Math.min(availableParallelism(), count, 12)
  const parts = await Promise.all(Array.from({ length: workers }, (_, index) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { count, offset, names, index, workers } })
    worker.once('message', resolve)
    worker.once('error', reject)
  })))
  mkdirSync('.artifacts', { recursive: true })
  for (const name of names) {
    const runs = parts.flatMap(part => part[name]).sort((a,b) => a.seed - b.seed)
    const levels = summarize(runs)
    console.log(name)
    console.table(levels)
    writeFileSync('.artifacts/pump-' + name + '-' + offset + '-' + count + '.json', JSON.stringify({ levels, runs }))
  }
}
