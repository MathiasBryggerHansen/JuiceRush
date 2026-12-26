// node tests/normal-study.mjs [starts] [firstSeed] [scenario ...]
// STYLES is a comma-separated subset. Add First to use the first upgrade and card.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { relative } from 'node:path'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'

// Use STUDY_ENGINE=worktree or a commit hash with Normal and Hard to play
// the unmodified engine, including its own starting wallet and clear rewards.
const revision = process.env.STUDY_ENGINE ?? 'dbd0f55df0faaaec9960cf0945881a7433f8709e'
const fees = [5, 20, 80, 320, 1280]
const opening = { start: 357, fees, scores: [150], tasks: [3] }
const goals = { ...opening, scores: [150,200,325,500,800,1250,1900,2800,4200,6500], tasks: Array(10).fill(3) }
const cash = { ...goals, reward: 400 }
const easier = { ...cash, collect: 0.8, include: 1 }
const normal = { ...easier, scale: 1, maxPct: 50 }
const scenarios = process.env.STUDY_ENGINE ? { Normal: { hard:false }, Hard: { hard:true } } : {
  live: { start: 260 },
  opening, goals, cash, easier, normal,
  noBonus: { ...normal, reward: 0 },
  fourTasks: { ...normal, tasks: [3,4,4,4,4,4,4,4,4,4] },
  noTaskChange: { ...normal, collect: 1, include: 0 },
  fullStake: { ...normal, maxPct: undefined },
  earlyBonus: { ...normal, rewardThrough: 3 },
}
const styles = {
  defaultLines: {},
  green: { green: true },
  pairs: { green: true, pairs: true },
  pressure: { green: true, pressure: true },
  combined: { green: true, pressure: true, pairs: true },
  late: { green: true, late: true },
  latePairs: { green: true, late: true, pairs: true },
}

// Keep the deployed reels, tasks, prizes and level progression. Patch only the
// study inputs in memory. Apply goals before play so milestones affect upgrade odds.
function snapshot() {
  if (revision === 'worktree') return {}
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })
  const paths = git('ls-tree','-r','--name-only',revision,'src/engine').split('\n')
    .filter(p => /^src\/engine\/\w+\.ts$/.test(p))
  paths.push('tests/player.ts', 'tests/run-balance.ts', 'tests/payout-study.ts')
  const sources = Object.fromEntries(paths.map(p => [p,git('show',revision+':'+p)]))
  if (process.env.STUDY_ENGINE) return sources
  function patch(file, from, to) {
    const path = 'src/engine/' + file + '.ts'
    assert.equal(sources[path].split(from).length, 2, from)
    sources[path] = sources[path].replace(from,to)
  }
  patch('levels','g.legacyLevel ? 0 : payoutTarget(levelOf(g), g.hard)',
    'g.legacyLevel ? 0 : g.study?.scores?.[g.cards.length] ?? payoutTarget(levelOf(g), g.hard)')
  patch('levels','g.legacyLevel ? 0 : taskTargets[','g.legacyLevel ? 0 : g.study?.tasks?.[g.cards.length] ?? taskTargets[')
  const fee = 'tierCost(wheel.tiers[slot(wheel, t.row)] - 1)'
  patch('game',fee,'(g.study?.fees?.[wheel.tiers[slot(wheel, t.row)] - 1] ?? '+fee+')')
  patch('game', "modifier(g, 'overflow')) /", "modifier(g, 'overflow') * (1 + (g.study?.scale ?? 0) * g.cards.length)) /")
  patch('game', "modifier(g, 'overflow')),", "modifier(g, 'overflow') * (1 + (g.study?.scale ?? 0) * g.cards.length)),")
  patch('tasks', 'goal = Math.max(1, goal)', `
    if (g.cards.length && g.study?.collect) {
      if (kind === 'collect') goal = Math.round(goal * g.study.collect)
      if (kind === 'include') goal -= g.study.include
    }
    goal = Math.max(1, goal)`)
  return sources
}

async function simulate({ sources, names, players, index, workers, count, first }) {
  const { runnerImport } = await import('vite')
  const plugin = { name:'normal-study', enforce:'pre',
    load(id) { return sources[relative(process.cwd(), id).replaceAll('\\', '/')] } }
  const load = async path => (await runnerImport(path, {plugins:[plugin]})).module
  const { createRun, spin, press, affordable, decline, juiceLine, overflowRisks, lockPreview,
    juiceWheel, coinCost, LINES, symbol, cooling, combinations, spinLevel } = await load('./src/engine/game.ts')
  const { pending, levelTarget, taskTarget, goalsMet, chooseCard } = await load('./src/engine/levels.ts')
  const { install } = await load('./src/engine/modules.ts')
  const { upgrade } = await load('./tests/run-balance.ts')

  function play(g, player) {
    const level = g.cards.length
    const start = g.coins
    const lives = g.stats.presses
    let reliefTurns = 0, blockedWithTicket = 0
    let blocked = 0, forced = 0, losses = 0, pumps = 0, paid = 0, tickets = 0, lostCoins = 0
    if (g.study.scores?.[level]) assert.equal(levelTarget(g),g.study.scores[level])
    if (g.study.tasks?.[level]) assert.equal(taskTarget(g),g.study.tasks[level])
    while (g.levelSpins < 20) {
      const green = juiceLine(g)
      g.lines = player.green && green >= 3 ? [0,1,green] : [0,1,2]
      if (!affordable(g)) {
        const swap = combinations.find(lines => affordable(g,lines))
        if (swap) g.lines = [...swap]
        else if (!press(g)) break
      }
      const price = coinCost(g)
      const scheduled = player.late ? g.levelSpins >= 5 && g.levelSpins % 4 === 1 : g.levelSpins % 4 === 3
      const { risks } = overflowRisks(g)
      if (scheduled || risks.length) {
        let best = -1, tiers = 0, reduction = 0
        let relief = false, affordableRelief = false, canCoverBoth = false
        for (let i=0; i<7; i++) {
          const p = lockPreview(g,i)
          if (!p.transfers.length) continue
          // Preview actual rates, including later cards and valve effects.
          const rates = risks.length ? overflowRisks({...g,juice:p.juice}).risks : []
          const drop = risks.reduce((s,r) => s+r.rate-(rates.find(t=>t.fruit===r.fruit)?.rate ?? 0),0)
          if (drop > 0) {
            relief = true
            if (p.canPay) affordableRelief = true
            if (p.coinFee + price <= g.coins) canCoverBoth = true
          }
          if (p.coinFee + price > g.coins) continue
          const priority = player.pressure ? drop : 0
          if (!scheduled && !priority) continue
          const gain = p.transfers.reduce((s,t)=>s+t.gained,0)
          if (priority > reduction || (priority === reduction && gain > tiers)) {
            best = i
            tiers = gain
            reduction = priority
          }
        }
        if (relief) {
          reliefTurns++
          if (!affordableRelief) blocked++
          if (!canCoverBoth) blockedWithTicket++
        }
        if (best >= 0) {
          const before = g.coins
          const bought = juiceWheel(g,best)
          assert.equal(bought.reduce((s,t)=>s+t.gained,0),tiers)
          if (tiers >= 2) pumps++
          paid += before - g.coins
        }
      }
      if (player.pairs) {
        pair: for (const l of g.lines) {
          if (l === green) continue
          for (let i=0; i<6; i++) {
            if (!cooling(g,i) && !cooling(g,i+1) &&
                symbol(g.wheels[i],LINES[l][i])===symbol(g.wheels[i+1],LINES[l][i+1])) {
              g.locks = [i,i+1]
              break pair
            }
          }
        }
      }
      const result = spin(g)
      assert(result && result.coinCost === price)
      tickets += result.coinCost
      if (!result.offer) continue
      if (!result.offer.overflow) { decline(g); continue }
      forced++
      if (level && g.study.maxPct !== undefined)
        result.offer.coinStake = Math.min(result.offer.coinStake, Math.floor(g.coins * g.study.maxPct / 100))
      const recovery = spin(g)?.gamble
      assert(recovery)
      if (!recovery.won) { losses++; lostCoins += recovery.coinStake }
    }
    const fail = g.levelSpins < 20 ? 'coins' : goalsMet(g) ? 'clear'
      : g.levelScore >= levelTarget(g) ? 'tasks' : g.levelTasks >= taskTarget(g) ? 'score' : 'both'
    return { start, end:g.coins, turns:g.levelSpins, score:g.levelScore, tasks:g.levelTasks, fail,
      presses:g.stats.presses-lives, reliefTurns, blocked, blockedWithTicket, forced, losses, lostCoins, pumps, paid, tickets }
  }

  const out = {}
  for (const name of names) for (const style of players) {
    const player = styles[style.replace(/First$/,'')]
    const runs = out[name+'-'+style] = []
    for (let seed=first+index; seed<first+count; seed+=workers) {
      const g = createRun(seed, scenarios[name].hard)
      g.study = scenarios[name]
      g.coins = g.study.start ?? g.coins
      const rows = []
      for (let l=0; l<10; l++) {
        const row = play(g,player)
        rows.push(row)
        if (row.fail !== 'clear' || l === 9) break
        assert(pending(g))
        if (style.endsWith('First')) {
          const reel = Math.max(0,g.wheels.findIndex(w => !w.module))
          assert(spinLevel(g) && install(g,reel,g.levelRoll.options[0],5) && chooseCard(g,0))
        } else upgrade(g,0,true)
        assert.equal(g.cards.length,l+1)
        if (process.env.STUDY_ENGINE) continue
        const reward = l + 1 <= (g.study.rewardThrough ?? 9) ? g.study.reward ?? 0 : 0
        g.coins += reward
        assert.equal(g.coins, row.end + reward)
      }
      runs.push({seed,rows})
    }
  }
  return out
}

function summarize(runs) {
  const levels = []
  for (let i=0; i<10; i++) {
    const rows = runs.map(r=>r.rows[i]).filter(Boolean)
    const entered = rows.length
    if (!entered) break
    const n = test => rows.filter(test).length
    const sum = k => rows.reduce((s,r)=>s+r[k],0)
    const pct = x => +(100*x/entered).toFixed(1)
    const median = k => rows.map(r=>r[k]).sort((a,b)=>a-b)[Math.floor(entered/2)]
    const clears = n(r=>r.fail==='clear')
    levels.push({lv:i+1, entered, clears, clear:pct(clears), total:+(100*clears/runs.length).toFixed(1),
      score:pct(n(r=>r.fail==='score')), tasks:pct(n(r=>r.fail==='tasks')), both:pct(n(r=>r.fail==='both')),
      broke:pct(n(r=>r.fail==='coins')), press:pct(n(r=>r.presses)), overflow:pct(n(r=>r.forced)),
      blocked:pct(n(r=>r.blocked)), pumps:+(20*sum('pumps')/sum('turns')).toFixed(2),
      points:median('score'), completed:median('tasks'), wallet:median('end')})
  }
  return levels
}

if (!isMainThread) parentPort.postMessage(await simulate(workerData))
else {
  const count = Number(process.argv[2] ?? 128), first = Number(process.argv[3] ?? 1)
  const names = process.argv.length > 4 ? process.argv.slice(4) : process.env.STUDY_ENGINE ? ['Normal','Hard'] : ['opening','normal']
  const players = process.env.STYLES?.split(',') ?? Object.keys(styles)
  assert([count,first].every(n=>Number.isSafeInteger(n)&&n>0))
  assert(players.every(s=>Object.hasOwn(styles,s.replace(/First$/,''))))
  assert(names.every(n=>Object.hasOwn(scenarios,n)))
  const workers = Math.min(availableParallelism(), count, 10)
  const sources = snapshot()
  const parts = await Promise.all(Array.from({length:workers},(_,index)=>new Promise((resolve,reject)=>{
    const worker = new Worker(new URL(import.meta.url),{workerData:{sources,names,players,count,first,workers,index}})
    worker.once('message',resolve)
    worker.once('error',reject)
  })))
  mkdirSync('.artifacts',{recursive:true})
  for (const key of Object.keys(parts[0])) {
    const runs = parts.flatMap(part=>part[key]).sort((a,b)=>a.seed-b.seed)
    const levels = summarize(runs)
    console.log(key)
    console.table(levels)
    const prefix = process.env.STUDY_ENGINE ? 'tickets-'+revision.slice(0,8) : 'normal'
    writeFileSync('.artifacts/'+prefix+'-'+key+'-'+first+'-'+count+'.json',JSON.stringify({revision,scenario:scenarios[key.split('-')[0]],levels,runs}))
  }
}
