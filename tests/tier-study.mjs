// Run from the project root: node tests/tier-study.mjs [seeds] [regular turns] [budget]
// Compare real Pumps and equal-price prebuilt reels without changing game files.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'

const [seeds = 300, turns = 100, budget = 4050] = process.argv
  .slice(2)
  .filter((a) => !a.startsWith('--'))
  .map(Number)
assert([seeds, turns, budget].every((n) => Number.isSafeInteger(n) && n > 0))
const dir = resolve('.artifacts/tier-study/' + [seeds, turns, budget].join('-'))
const singles = process.argv.includes('--singles')
const targeted = process.argv.includes('--targeted')
assert(!(singles && targeted))
const singleFruit = { kiwi: 4, lemon: 0, grape: 2, cherry: 3, blue: 5 }
const threads = Math.min(12, seeds)
const rules = {
  current: {},
  proposed: { zest: [1, 1.5, 2, 4, 10, 30], flavor: [0, 1, 2, 5, 15, 50], royal: [1, 1.25, 1.5, 2.5, 5, 12] },
}
rules.extended = {
  ...rules.proposed,
  discountCurve: [0, 15, 30, 50, 70, 90],
  basketCopies: [1, 1, 1, 2, 3, 5],
  wildCurve: [1, 1, 1.25, 1.5, 2, 4],
}

// Compile isolated, instrumented copies. Fail loudly if a hook no longer matches.
async function build() {
  const { default: ts } = await import('typescript')
  mkdirSync(dir, { recursive: true })
  const read = (path) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
  const patch = (s, a, b) => {
    assert.equal(s.split(a).length, 2, 'expected exactly one ' + a)
    return s.replace(a, b)
  }
  function compile(name, source) {
    const code = ts.transpileModule(source, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
      },
    }).outputText
    writeFileSync(
      dir + '/' + name + '.mjs',
      code.replace(/from '([^']+)'/g, (_, path) => "from './" + path.split('/').pop() + ".mjs'"),
    )
  }
  for (const name of ['lines', 'legendary', 'collection','levels']) compile(name, read('src/engine/' + name + '.ts'))
  let game = read('src/engine/game.ts')
  game = patch(
    game,
    'return Math.min(RULES.discountLimit',
    `if (RULES.discountCurve) return RULES.discountCurve[Math.min(5,tier)]
  return Math.min(RULES.discountLimit`,
  )
  game = patch(
    game,
    'const ticketCollection = collectionCounts(g)',
    'const ticketCollection = taskCollection(g)',
  )
  // Extra basket copies apply only to regular tasks. Legendary odds stay exact.
  game += `
export function taskCollection(g:Game) {
  const out = collectionCounts(g)
  if (RULES.basketCopies) for (const l of g.lines) g.wheels.forEach((w,i)=>{
    const row=LINES[l][i], tier=tierAt(w,row)
    if (activeSymbol(w,row)===2 && tier>=3) {
      for (const f of collectionFruits(2,tier)) if(f!==2) out[f]+=RULES.basketCopies[Math.min(tier,5)]-1
    }
  })
  return out
}`
  game = patch(game, '* (h.royal ?? 1)', '* (h.royal ?? 1) * (h.wildPower ?? 1)')
  game = patch(
    game,
    'if (wilds.length) h.wilds = [...wilds]',
    `if (wilds.length) {
    h.wilds = [...wilds]
    if(RULES.wildCurve) h.wildPower=RULES.wildCurve[Math.min(5,Math.max(...wilds.map(i=>tiers[i])))]
  }`,
  )
  compile('game', game)
  let player = read('tests/player.ts').replaceAll('collectionCounts', 'taskCollection')
  player = patch(
    player,
    'prepareTicket(g: Game, seekMatches = true)',
    'prepareTicket(g: Game, seekMatches = true, buy = choosePump)',
  )
  player = patch(player, 'const pump = choosePump(g)', 'const pump = buy(g)')
  // Value multipliers that are visible and can actually be held within the window.
  player = patch(
    player,
    'return LINES.map((rows) => {',
    `return LINES.map((rows,line) => {
    const berries = g.wheels.flatMap((w,i)=>[0,1,2].flatMap(row=>
      activeSymbol(w,row)===5 && tierAt(w,row) ? [{i,row,bonus:RULES.royal[Math.min(5,tierAt(w,row))]-1}] : []))`,
  )
  player = patch(
    player,
    'local[bits] = odds * reward',
    `if(!odds) continue
    let zest=1, wild=1
    for(let j=0;j<size;j++) if(bits & (1<<j)) {
      const i=start+j, tier=Math.min(5,tiers[i])
      if (f===0 && fruit[i]===0 && line>=3) zest=Math.max(zest,RULES.zest[tier])
      if (f!==3 && fruit[i]===3 && RULES.wildCurve) wild=Math.max(wild,RULES.wildCurve[tier])
    }
    local[bits] = odds * (reward+value*(zest*wild-1))`,
  )
  player = patch(
    player,
    'for (const mask of masks) scores[mask] += local[(mask >> start) & all]',
    `
    const near=f===5?[]:berries.filter(b=>rows.slice(start,start+size).some((r,j)=>
      Math.abs(start+j-b.i)<=1 && Math.abs(r-b.row)<=1 && (start+j!==b.i || r!==b.row)))
    for(const mask of masks){
      const base=local[(mask >> start)&all]
      if(!base) continue
      let royal=1
      for(const b of near) if(mask & (1<<b.i)) royal+=b.bonus
      scores[mask]+=base*royal
    }`,
  )
  compile('player', player)
}

function install(g, m, seed, type, tier) {
  // Independent setup RNG, with nested placements across tiers. First give
  // each wheel one copy before adding a second on any wheel.
  let state = (seed ^ 0x97e22cc1) >>> 0
  const draw = (n) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return Math.floor((state * n) / 4294967296)
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = draw(i + 1)
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  for (const w of g.wheels) w.stop = draw(w.strip.length)
  let cost = 0
  const fruits = type in singleFruit ? [singleFruit[type]] : type === 'mix' ? [4, 0, 3, 5, 2] : []
  for (const f of fruits) {
    const wheels = shuffle(g.wheels.slice()).map((w) =>
      shuffle(w.strip.flatMap((v, i) => (v === f ? [{ w, i }] : []))),
    )
    const slots = Array.from({ length: m.RULES.strip[f] }, (_, i) => wheels.map((a) => a[i])).flat()
    const tiers = f === 5 && tier === 3 ? [4, 3, 3, 3, 3, 3, 3] : Array(3 ** (5 - tier)).fill(tier)
    tiers.forEach((t, index) => {
      const { w, i } = slots[index]
      w.tiers[i] = t
      cost += m.tierCost(t - 1)
    })
  }
  assert.equal(cost, fruits.length * 2025)
  return cost
}

function buyWheel(m, g, mode, left) {
  let pick = -1,
    best = -Infinity
  if (left < 1) return -1
  for (const i of g.wheels.keys()) {
    const { wheel, transfers, juice, ticket } = m.lockPreview(g, i)
    if (
      !transfers.length ||
      transfers.some(({ fruit: f }) => juice[f] - ticket[f] < Math.ceil((4 * 21 * m.RULES.strip[f]) / 15))
    )
      continue
    const bill = m.sum(transfers.map((t) => t.amount))
    if (bill > left) continue
    const levels = transfers.map((t) => m.tierAt(wheel, t.row))
    const top = Math.max(...levels)
    if (top > 5) continue
    const kiwi = transfers.findIndex((t) => t.fruit === 4)
    const inner = i > 0 && i < g.wheels.length - 1
    const anchor = inner && kiwi >= 0 && levels[kiwi] >= 4
    if (mode === 'anchor' && !anchor) continue
    if (mode === 'select' && !anchor && top > 3) continue
    if (mode === 'kiwiSpread' && (!inner || kiwi < 0 || top > 3)) continue
    if (mode === 'spread' && top > 3) continue
    if (mode === 'focus' && top < 4) continue
    if (mode === 'max' && top < 5) continue
    if (mode === 'hybrid' && top < 4 && !(bill <= 150 && transfers.some((t) => [3, 4, 5].includes(t.fruit))))
      continue
    const fresh = transfers.filter((t) => !m.tierAt(g.wheels[i], t.row)).length
    const value =
      mode === 'spread' || mode === 'kiwiSpread' || (mode === 'select' && !anchor)
        ? fresh * 1000 - bill
        : top * 10000 + levels.filter((t) => t >= 4).length * 1000 - bill
    if (value > best) {
      best = value
      pick = i
    }
  }
  return pick
}

function play(m, p, seed, curve, mode) {
  const g = m.createGame(seed)
  const type = mode.slice(0, -1),
    tier = Number(mode.at(-1))
  const rig = mode === 'empty' || type === 'mix' || type in singleFruit
  const setup = rig ? install(g, m, seed, type, tier) : 0
  let kiwiHigh = 0,
    kiwiMax = 0,
    firstKiwi = 0,
    spend = 0,
    net = -setup,
    flavor = 0,
    procs = 0,
    forced = 0,
    regular = 0,
    firstHigh = 0,
    highSpend = 0
  const buy = rig || mode === 'none' ? () => -1 : (g) => buyWheel(m, g, mode, budget - spend)
  for (; regular < turns; regular++) {
    g.levelSpins=0
    if (!p.prepareTicket(g, true, buy)) break
    for (const t of g.pours) {
      if (m.tierAt(g.wheels[t.wheel], t.row) >= 4) {
        if (t.fruit === 4 && t.wheel > 0 && t.wheel < 6) {
          kiwiHigh++
          firstKiwi ||= regular + 1
          if (m.tierAt(g.wheels[t.wheel], t.row) === 5) kiwiMax++
        }
        firstHigh ||= regular + 1
        highSpend += t.amount
      }
    }
    const r = m.spin(g)
    assert(r)
    spend += m.sum(r.absorbed)
    assert(spend <= budget)
    net += r.total - m.sum(r.cost) - m.sum(r.absorbed) + m.sum(r.withdrawn ?? [])
    if (r.flavor) {
      flavor += m.sum(r.flavor)
      procs++
    }
    if (!r.offer) continue
    const plan = p.planChallenge(g, r.offer)
    if (!r.offer.overflow && !plan.percent) {
      m.decline(g)
      continue
    }
    if (r.offer.overflow) forced++
    g.lines = [...plan.lines]
    g.locks = plan.locks
    assert(m.spin(g, plan.percent || undefined))
  }
  const slots = g.wheels.flatMap((w) => w.tiers).filter(Boolean)
  return {
    seed,
    curve,
    mode,
    regular,
    setup,
    spend,
    highSpend,
    firstHigh,
    slots: slots.length,
    high: slots.filter((t) => t >= 4).length,
    maxed: slots.filter((t) => t === 5).length,
    net,
    flavor,
    procs,
    kiwiHigh,
    kiwiMax,
    firstKiwi,
    bank: m.sum(g.juice),
    tasks: g.stats.completed,
    forced,
    press: g.stats.presses,
  }
}

function checkPowers(m, curve) {
  const g = m.createGame(14)
  g.lines = [0]
  const extended = curve === 'extended'
  const boosted = curve !== 'current'
  const w = g.wheels
  for (const [i, fruit] of [0, 3, 0, 1, 2, 4, 1].entries()) w[i].strip[0] = fruit
  w[1].tiers[0] = 5
  const payout = () => m.scoreBoard(g).hits[0].paid
  assert.equal(payout(), extended ? 48 : 12)
  w[2].strip[1] = 5
  w[2].tiers[1] = 5
  assert.equal(payout(), (extended ? 48 : 12) * (boosted ? 12 : 20))
  assert.equal(m.orangeDiscount(5), extended ? 90 : 75)
  w[4].tiers[0] = 5
  assert.equal(m.taskCollection(g)[5], extended ? 5 : 1)
  assert.equal(m.collectionCounts(g)[5], 1)
  w[5].tiers[0] = 5
  assert.equal(m.sum(m.kiwiFlavor(g, [5]).income), 5 * (boosted ? 50 : 200))
  w[2].tiers[1] = 0
  g.lines = [3]
  for (const i of [0, 1, 2]) w[i].strip[i] = 0
  w[0].tiers[0] = 5
  w[3].strip[1] = 1
  assert.equal(payout(), 12 * (boosted ? 30 : 65))
}

if (isMainThread) {
  await build()
  const data = (
    await Promise.all(
      Array.from(
        { length: threads },
        (_, id) =>
          new Promise((resolve, reject) => {
            const w = new Worker(new URL(import.meta.url), { workerData: id, argv: process.argv.slice(2) })
            w.on('error', reject)
            w.on('message', resolve)
            w.on('exit', (code) => {
              if (code) reject(Error('worker ' + id))
            })
          }),
      ),
    )
  )
    .flat()
    .sort((a, b) => a.seed - b.seed)
  const csv = [Object.keys(data[0]), ...data.map(Object.values)].map((r) => r.join(',')).join('\n')
  writeFileSync(dir + (targeted ? '/targeted.csv' : singles ? '/singles.csv' : '/runs.csv'), csv + '\n')
  console.log(data.length + ' runs saved to ' + dir)
  for (const [name, rows] of Object.entries(Object.groupBy(data, (r) => r.curve + ' ' + r.mode))) {
    const mean = (k) => Math.round((rows.reduce((n, r) => n + r[k], 0) / rows.length) * 10) / 10
    console.log(name, ...['regular', 'spend', 'slots', 'high', 'maxed', 'net', 'flavor'].map(mean))
  }
} else {
  const m = await import(pathToFileURL(dir + '/game.mjs'))
  const p = await import(pathToFileURL(dir + '/player.mjs'))
  const current = structuredClone(m.RULES)
  assert.deepEqual(current.zest, [1, 1.5, 2, 3, 18, 65])
  assert.deepEqual(current.royal, [1, 1.25, 1.5, 2, 6, 20])
  assert.deepEqual(current.flavor, [0, 1, 2, 4, 60, 200])
  const data = []
  for (const [curve, config] of Object.entries(rules)) {
    delete m.RULES.basketCopies
    delete m.RULES.discountCurve
    delete m.RULES.wildCurve
    Object.assign(m.RULES, current, config)
    checkPowers(m, curve)
    for (let seed = 5001 + workerData; seed <= 5000 + seeds; seed += threads) {
      const modes = ['spread', 'focus', 'max', 'hybrid', 'mix3', 'mix4', 'mix5']
      if (curve !== 'extended') modes.push('kiwi3', 'kiwi4', 'kiwi5')
      if (curve === 'current') modes.push('empty', 'none')
      // Same seeded setup as the main study. Skip curves that change nothing for that fruit.
      const isolated = (
        curve === 'extended'
          ? ['cherry', 'grape']
          : curve === 'proposed'
            ? ['lemon', 'blue']
            : ['lemon', 'blue', 'cherry', 'grape']
      ).flatMap((f) => [3, 4, 5].map((t) => f + t))
      for (const mode of targeted ? ['anchor', 'kiwiSpread', 'select'] : singles ? isolated : modes)
        data.push(play(m, p, seed, curve, mode))
    }
  }
  parentPort.postMessage(data)
}
