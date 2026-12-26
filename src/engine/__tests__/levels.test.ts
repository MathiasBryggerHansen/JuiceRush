import { describe, expect, it } from 'vitest'
import {
  cost, spinLevel, coinCost, pumpCoinFee, coinPercent, overflowRisks,
  counts,
  createGame,
  createRun,
  decline,
  hold,
  juiceWheel,
  lockPreview,
  press,
  spin,
  sum,
  type Game,
} from '../game'
import { chooseCard, draft, levelOf, levelWallet, offeredCards, pending, rulesFor, levelLength, levelTarget, taskTarget, taskReward, typicalWin } from '../levels'
import { newTask } from '../tasks'
import { restore, serialize } from '../save'
import {install} from '../modules'
function finishLevel(g: Game,index: number) {
  g.levelScore = 100000
  g.levelTasks = g.stats.completed = 6
  if (!spinLevel(g,0)) return false
  const i = Math.max(0,g.wheels.findIndex(w=>!w.module))
  return install(g,i,g.levelRoll!.options[0],5) && chooseCard(g,index)
}
import { bestCollectionPlan } from '../legendary'

it.each([false, true])('keeps the economy and level rewards specific to the difficulty, Hard=%s', hard => {
  const g = createRun(12, hard)
  expect(g.coins).toBe(hard ? 260 : 400)
  delete g.freeSpins
  for (let level = 1; level <= 10; level++) {
    expect([1, 2, 3, 4, 5].map(t => pumpCoinFee(g, t))).toEqual(
      hard ? [25, 75, 225, 675, 2025] : [5, 20, 80, 320, 1280])
    expect(taskTarget(g)).toBe(hard ? (level === 1 ? 4 : level <= 5 ? 5 : 6) : 3)
    if (level === 3) expect(levelTarget(g)).toBe(hard ? 1755 : 325)
    const before = g.coins
    g.stats.spins += levelLength
    g.levelSpins = levelLength
    expect(finishLevel(g, 0)).toBe(level < 10)
    expect(chooseCard(g, 0)).toBe(false)
    expect(g.coins).toBe(level === 10 ? before :
      (hard ? 260 : 400) + level * 100 + Math.ceil(before / (hard ? 5 : 10)))
    expect(restore(serialize(g))?.coins).toBe(g.coins)
  }
})

it('rounds up Normal carryover and caps it at six incoming base tickets', () => {
  expect(levelWallet(2, 0).total).toBe(500)
  expect(levelWallet(2, 401).total).toBe(541)
  expect(levelWallet(6, 12700)).toEqual({ allowance: 900, limit: 192, carry: 192, invested: 12508, total: 1092 })
  expect(levelWallet(10, Number.MAX_SAFE_INTEGER).total).toBe(1768)
})

it('gives Hard 20% carryover capped at ten incoming base tickets', () => {
  expect(levelWallet(2, 0, true).total).toBe(360)
  expect(levelWallet(2, 401, true).total).toBe(441)
  expect(levelWallet(6, 30012, true)).toEqual({ allowance: 760, limit: 320, carry: 320, invested: 29692, total: 1080 })
  expect(levelWallet(10, Number.MAX_SAFE_INTEGER, true).total).toBe(1940)
})

it('settles only once when a valid card is chosen after installation', () => {
  const g = createGame(12)
  g.coins = 12700
  g.levelSpins = g.stats.spins = levelLength
  g.levelTasks = g.stats.completed = 3
  g.levelScore = 800
  expect(spinLevel(g)).toBe(true)
  expect(install(g, 0, g.levelRoll!.options[0], 5)).toBe(true)
  const saved = restore(serialize(g))!
  expect(chooseCard(saved, 3)).toBe(false)
  expect(saved.coins).toBe(12700)
  expect(chooseCard(saved, 1)).toBe(true)
  expect(chooseCard(saved, 1)).toBe(false)
  expect(restore(serialize(saved))?.coins).toBe(578)
})

it('eases only new Normal Collect goals after the first level', () => {
  const g = createGame(1)
  const opening = structuredClone(g.tasks)
  g.levelSpins = g.stats.spins = levelLength
  expect(finishLevel(g, 0)).toBe(true)
  expect(g.tasks).toEqual(opening)
  const hard = { ...g, hard: true as const }
  for (const special of [true, false]) {
    const baseline = newTask(hard, 'collect', 0, special)
    expect(newTask(g, 'collect', 0, special).goal).toBe(Math.round(baseline.goal * 0.8))
    expect(newTask(g, 'include', 1, special).goal).toBe(newTask(hard, 'include', 1, special).goal - 1)
    expect(newTask(g, 'match', 2, special)).toEqual(newTask(hard, 'match', 2, special))
  }
})

it.each([false, true])('scales tank thresholds and quotes forced stakes independently, Hard=%s', hard => {
  const g = createGame(2, hard)
  g.levelSpins = g.stats.spins = levelLength
  expect(finishLevel(g, 0)).toBe(true)
  g.juice[5] = hard ? 199 : 399
  expect(overflowRisks(g).risks).toHaveLength(0)
  g.juice[5]++
  expect(overflowRisks(g).risks[0].rate).toBe(4)
  g.juice[5] = 50000
  const offer = spin(g)!.offer!
  expect(offer.overflow).toBeGreaterThan(0)
  expect(coinPercent(g)).toBe(55)
  expect(offer.coinStake).toBe(Math.floor(g.coins * (hard ? 55 : 50) / 100))
  const quoted = offer.coinStake
  offer.coinStake = Math.floor(g.coins * 55 / 100)
  expect(restore(serialize(g))?.last?.offer?.coinStake).toBe(quoted)
})

function onLastSpin(seed = 1) {
  const g = createGame(seed)
  g.stats.spins = g.levelSpins = levelLength - 1
  g.levelScore = 100000
  g.levelTasks = g.stats.completed = 6
  return g
}
function gamble(g: Game) {
  const offer = g.last!.offer!
  const { lines, locks } = bestCollectionPlan(g, offer)
  g.lines = lines
  g.locks = locks
  return spin(g, offer.overflow ? undefined : 80)!
}
describe('dynamic task prizes', () => {
  it('uses the middle two of ten previous spins, including misses, and ignores a single jackpot', () => {
    const g = createGame(1)
    g.taskHistory = [0, 0, 0, 0, 0, 0, 0, 0, 1000000]
    expect(typicalWin(g.taskHistory)).toBe(0)
    g.taskHistory.push(0)
    expect(taskReward(g.tasks[0], g)).toBe(28)
    g.taskHistory = [9000, 0, 3000, 2000, 0, 8000, 6000, 0, 1000, 1000000]
    expect(typicalWin(g.taskHistory)).toBe(2500)
    expect(g.tasks.map(t => taskReward(t, g))).toEqual([
      42, 36, 105, // Never exceed 150% of the level minimum before cards.
    ])
    expect(g.taskHistory[0]).toBe(9000)
    g.cards = [['tasksUp', 'Lemon']]
    expect(taskReward(g.tasks[0], g)).toBe(Math.round(28 * 1.125 * 1.5 * 1.35))
  })
  it('quotes simultaneous replacements from prior spins, then records only match and Kiwi income', () => {
    const g = createGame(1)
    g.taskHistory = [4000, 4000, 4000, 4000, 4000, 0, 0, 0, 0, 0]
    g.stats.spins = g.levelSpins = 10
    g.tasks[0].progress = 9
    g.tasks[1].goal = 1
    g.tasks[2].left = 1
    g.wheels[2].tiers[1] = 2
    hold(g, 2)
    const result = spin(g)!
    expect(result.completed.length).toBeGreaterThanOrEqual(2)
    expect(result.flavor).toBeDefined()
    const earned = sum(result.hits.map(h => h.paid)) + sum(result.flavor!)
    expect(result.total).toBeGreaterThan(earned)
    expect(g.taskHistory).toEqual([4000, 4000, 4000, 4000, 0, 0, 0, 0, 0, earned])
    expect(g.tasks.map(t => t.reward)).toEqual([
      ...g.tasks.map(t => Math.round(taskReward(t) * 1.5)),
    ])
    const loaded = restore(serialize(g))!
    expect(loaded).toEqual(g)
    decline(loaded)
    loaded.tasks[0].goal = 1
    loaded.juice.fill(100)
    const paid = spin(loaded)!.completed[0]
    expect(paid.reward).toBe(g.tasks[0].reward)
  })
  it('excludes free spins and challenges, counts zeroes and rejects invalid saved histories', () => {
    const g = createRun(52)
    for (let i = 0; i < 3; i++) expect(spin(g)!.free).toBe(true)
    expect(g.taskHistory).toEqual([])
    const plain = createGame(1)
    spin(plain)
    expect(plain.taskHistory).toEqual([0])
    const offered = onLastSpin(21)
    expect(spin(offered)!.offer).toBeDefined()
    const prior = [...offered.taskHistory]
    gamble(offered)
    expect(offered.taskHistory).toEqual(prior)
    for (const invalid of [[-1], [1.5], Array(11).fill(1), [Number.MAX_SAFE_INTEGER + 1]]) {
      expect(restore(serialize({ ...offered, taskHistory: invalid }))).toBeNull()
    }
  })
})

describe('persistent level progression', () => {
  it('offers three distinct tradeoffs without reversing a power already chosen', () => {
    const power = (id: string) => id.replace(/Up$|Down$/, '')
    const conflicts: Record<string, string> = {
      kiwiUp: 'Kiwi', zestUp: 'Lemon', orangeUp: 'Orange', royalUp: 'Blueberry',
    }
    for (let seed = 0; seed < 100; seed++) {
      const active: string[] = []
      for (let level = 2; level <= 16; level++) {
        const cards = draft(seed, level, active)
        expect(new Set(cards.map(([good]) => good)).size).toBe(3)
        expect(new Set(cards.map(([, bad]) => bad)).size).toBe(3)
        const used = new Set(active.map(power))
        for (const [good, bad] of cards) {
          expect(power(good)).not.toBe(power(bad))
          expect(conflicts[good]).not.toBe(bad)
          expect(good).not.toBe('boost' + bad)
          for (const id of [good, bad]) {
            if (/Up$|Down$/.test(id)) expect(used.has(power(id))).toBe(false)
          }
        }
        active.push(...cards[(seed + level) % 3])
      }
    }
  })
  it('counts completed paid turns only and restores a pending draft without consuming the next roll', () => {
    const g = onLastSpin()
    const payment = coinCost(g)
    expect(spin(g)!.coinCost).toEqual(payment)
    expect(pending(g)).toBe(true)
    const copy = restore(serialize(g))!
    const cards = offeredCards(g)
    expect(cards.length).toBe(3)
    expect(offeredCards(copy)).toEqual(cards)
    expect(chooseCard(g, 3)).toBe(false)
    expect(spin(g)).toBeNull()
    expect(press(g)).toBe(false)
    expect(juiceWheel(g, 1)).toEqual([])
    expect(g).toEqual(copy)
    expect(finishLevel(g, 1)).toBe(true)
    expect(chooseCard(g, 2)).toBe(false)
    expect(spinLevel(copy,0)).toBe(true)
    expect(g.rng).toBe(copy.rng)
    expect(levelOf(g)).toBe(2)
    expect(g.levelSpins).toBe(0)
    expect(g.cards).toEqual([cards[1]])
    expect(rulesFor(g).cost.slice().sort()).toEqual([2, 2, 2, 2, 2, 3])
    expect(cost(g)).toEqual(counts(g).map((count, f) => count * rulesFor(g).cost[f]))
    expect(rulesFor(copy).cost).toEqual([1, 1, 1, 1, 1, 1])
    expect(restore(serialize(g))).toEqual(g)
    g.cards[0][0] = 'nonsense'
    expect(restore(serialize(g))).toBeNull()
  })
  it('applies the new level minimum only to new tasks and preserves the previous receipt', () => {
    const g = createGame(1)
    g.stats.spins = g.levelSpins = levelLength
    g.tasks[0].progress = 9
    expect(finishLevel(g, 0)).toBe(true)
    expect(g.tasks.map(t => t.reward)).toEqual([28, 24, 70])
    expect(g.tasks[0]).toMatchObject({ progress: 9, left: 4, goal: 10 })
    expect(rulesFor(g).taskBonus).toEqual([23, 17, 17, 11, 11, 6])
    const old = structuredClone(g)
    Reflect.deleteProperty(old, 'taskHistory')
    expect(restore(serialize(old))).toEqual(g)

    g.levelSpins = levelLength - 1
    g.stats.spins += g.levelSpins
    g.juice.fill(0)
    g.tasks[0].progress=10
    const r = spin(g)!
    expect(r.completed[0]).toMatchObject({ reward: 28, bonus: [23, 17, 0, 0, 0, 0] })
    expect(r.rewards[3]).toBeGreaterThanOrEqual(28)
    const fresh = g.tasks[0]
    expect(fresh.reward).toBe(Math.round(taskReward(fresh) * 1.125))
    decline(g)
    expect(finishLevel(g, 0)).toBe(true)
    expect(fresh.reward).toBe(Math.round(taskReward(fresh) * 1.125))
    expect(taskReward(fresh, g)).toBe(Math.round(taskReward(fresh) * 1.25))
    expect(restore(serialize(g))).toEqual(g)
  })
  it('applies prize cards once to the scaled base including four-fruit matches', () => {
    const g = createGame(4)
    const match = g.tasks[2]
    match.goal = 4
    for (let i = 0; i < 3; i++) {
      g.stats.spins += levelLength
      g.levelSpins = levelLength
      g.levelScore = 1000
      expect(finishLevel(g, 0)).toBe(true)
    }
    expect(g.cards.flat()).toContain('tasksDown')
    expect(match.reward).toBe(70)
    expect(taskReward(match, g)).toBe(Math.round(70 * 1.5 * 1.375 * 0.65))
    expect(restore(serialize(g))).toEqual(g)
  })
  it('settles an offer from spin 20 before drafting on either resolution path', () => {
    const g = onLastSpin(21)
    expect(spin(g)!.offer).toBeDefined()
    expect(offeredCards(g)).toEqual([])
    expect(spin(g)).toBeNull()
    const skipped = structuredClone(g)
    expect(decline(skipped)).toBe(true)
    expect(gamble(g).gamble).toBeDefined()
    expect(g.stats.spins).toBe(21)
    expect(g.levelSpins).toBe(20)
    expect(offeredCards(skipped)).toEqual(offeredCards(g))
    expect(finishLevel(g, 0)).toBe(true)
    expect(restore(serialize(g))).toEqual(g)
  })
  it('keeps pressure, powers and stake multipliers valid across repeated late drafts', () => {
    let g = createGame(52)
    for (let i = 1; i <= 9; i++) {
      g.stats.spins += 19
      g.levelSpins = 19
      g.levelTasks = g.stats.completed = 6
      g.levelScore = Number.MAX_SAFE_INTEGER
      g.coins = 10000000
      g.juice.fill(10000)
      const result = spin(g)!
      if (result.offer) {
        expect(restore(serialize(g))).toEqual(g)
        expect(gamble(g).gamble).toBeDefined()
      }
      const cards = offeredCards(g)
      expect(cards).toHaveLength(3)
      const which = cards.findIndex((c) => c.includes('legendaryUp'))
      expect(finishLevel(g, which >= 0 ? which : i % 3)).toBe(true)
      const loaded = restore(serialize(g))
      expect(loaded).toEqual(g)
      g = loaded!
      expect(rulesFor(g).cost.every((c) => c >= levelOf(g))).toBe(true)
    }
  })
  it('keeps Pump coin fees fixed when a card lowers juice cost', () => {
    const g = createGame(1)
    g.juice.fill(35)
    juiceWheel(g, 1)
    g.pours = []
    g.cards = [['pumpUp', 'Blueberry']]
    g.juice.fill(35)
    const plan = lockPreview(g, 3)
    expect(plan.coinFee).toBe(3 * 5)
    expect(plan.transfers.every((t) => t.amount === 20)).toBe(true)
    expect(juiceWheel(g, 3)).toEqual(plan.transfers)
  })
  it('adopts pre-level saves without charging for past challenges', () => {
    const g = createGame(5)
    hold(g, 0)
    g.stats.spins = 113
    const old = JSON.parse(serialize(g))
    delete old.levelSpins
    delete old.cards
    expect(restore(JSON.stringify(old))).toEqual(g)
  })
})
