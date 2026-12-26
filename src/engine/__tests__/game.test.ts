import { install } from '../modules'
import { chooseCard, levelLength, rulesFor, wonRun } from '../levels'
import { describe, expect, it } from 'vitest'
import {
  affordable,
  canPreviewJuice,
  combinations,
  completionBonus,
  cost,
  counts,
  createGame,
  decline,
  gameOver,
  hold,
  juiceWheel,
  livesLeft,
  press,
  pressValue, coinCost, spinLevel,
  lockPreview,
  RULES,
  spin,
  stranded,
  symbol,
  toggleLine,
  tierAt,
} from '../game'
import { restore, serialize } from '../save'

function fixed(rows = [0, 0, 0, 1, 2, 3, 4]) {
  const g = createGame(42)
  g.juice.fill(2000)
  g.wheels.forEach((w, i) => w.strip.fill(rows[i]))
  return g
}

describe('visible prices and actions', () => {
  it('counts one ticket unit per live crossing and keeps prizes independent of ticket prices', () => {
    const g = createGame(1)
    expect(g.juice).toEqual([45, 43, 38, 40, 33, 28])
    expect(g.tasks.map((t) => t.reward)).toEqual([28, 24, 70])
    expect(RULES.base).toEqual([12, 21, 36, 50, 70, 500])
    for (const lines of combinations) {
      expect(cost(g, lines)).toEqual(counts(g, lines))
      expect(cost(g, lines).reduce((a, b) => a + b)).toBe(21)
    }
    g.coins=0
    expect(press(g)).toBe(true)
    expect(g.coins).toBe(pressValue(g))
  })
  it('counts all paths for cost but harvests nothing when skipping the Juice Line', () => {
    const g = createGame(9)
    g.lines = [0, 3, 4]
    const before = [...g.juice]
    // Top 3021453, zigzag 3533420, inverted zigzag 4523523
    const bill = [2, 1, 4, 7, 3, 4]
    expect(cost(g)).toEqual(bill)
    const r = spin(g)!
    expect(r.collected).toEqual([0,0,0,0,0,0])
    expect(g.juice).toEqual(before.map((x, i) => x + r.rewards[i]))
    expect(cost(g)).not.toEqual(bill)
  })
  it('requires three paths and enough coins, rejects without mutation', () => {
    const g = createGame(42)
    toggleLine(g, 3)
    expect(g.lines).toEqual([1, 2, 3])
    toggleLine(g, 1)
    expect(spin(g)).toBeNull()
    toggleLine(g, 1)
    g.coins = coinCost(g) - 1
    const save = serialize(g)
    expect(spin(g)).toBeNull()
    expect(serialize(g)).toBe(save)
    expect(combinations).toHaveLength(10)
  })
  it('blocks recovery with one playable alternative and covers worst-case bills', () => {
    const g = createGame(7)
    g.juice = cost(g, [0, 3, 4])
    expect(press(g)).toBe(false)
    const mono = fixed(Array(7).fill(5))
    mono.coins=0
    expect(press(mono)).toBe(true)
    expect(affordable(mono)).toBe(true)
    expect(press(mono)).toBe(false)
  })
  it('checks remaining lives and level goals before game over', () => {
    const g=createGame(1)
    g.coins=0
    expect(gameOver(g)).toBe(false)
    g.stats.presses=3
    expect(gameOver(g)).toBe(true)
    g.levelSpins = levelLength
    expect(gameOver(g)).toBe(true)
    g.levelTasks = g.stats.completed = 4
    g.levelScore = 300
    expect(gameOver(g)).toBe(false)
  })
  it('keeps an unresolved challenge visible when regular spins run out', () => {
    const g = createGame(21)
    const offer = spin(g)!.offer!
    g.stats.presses = 3
    g.juice.fill(0)
    g.coins=0
    g.juice[offer.fruit] = 1
    expect(gameOver(g)).toBe(false)
    decline(g)
    expect(gameOver(g)).toBe(true)
  })
  it('saves three Press lives, allows play after the last refill and rejects a fourth', () => {
    let g = createGame(9)
    expect(livesLeft(g)).toBe(3)
    for (const remaining of [2, 1, 0]) {
      expect(press(g)).toBe(false)
      g.coins=0
      expect(press(g)).toBe(true)
      g = restore(serialize(g))!
      expect(livesLeft(g)).toBe(remaining)
      expect(affordable(g)).toBe(true)
    }
    expect(spin(g)).not.toBeNull()
    g.juice.fill(0)
    const saved = serialize(g)
    expect(press(g)).toBe(false)
    expect(serialize(g)).toBe(saved)
    g.stats.presses = 12
    expect(livesLeft(restore(serialize(g))!)).toBe(0)
  })
})

describe('streaks and holds', () => {
  it.each([
    { line: 3, rows: [0, 1, 2, 1, 0, 1, 2] },
    { line: 4, rows: [2, 1, 0, 1, 2, 1, 0] },
  ])('pays a full streak along zigzag $line', ({ line, rows }) => {
    const g = fixed([1, 2, 1, 2, 1, 2, 1])
    g.lines = [0, 1, line]
    g.seed = 1 // Bottom is green
    rows.forEach((row, i) => {
      g.wheels[i].strip[row] = 0
      hold(g, i)
    })
    g.juice = cost(g)
    expect(spin(g)!.hits).toMatchObject([{ line, fruit: 0, length: 7, paid: 720 }])
  })
  it('keeps held stops and enforces a one-spin cooldown', () => {
    const g = createGame(20)
    expect(hold(g, 2)).toBe(true)
    spin(g)
    expect(g.wheels[2].stop).toBe(0)
    expect(hold(g, 2)).toBe(false)
    if (stranded(g)) press(g)
    g.lines = combinations.find((lines) => affordable(g, lines))!
    expect(spin(g)).not.toBeNull()
    expect(hold(g, 2)).toBe(true)
  })
  it('charges only entirely held combinations and shows fees', () => {
    const g = fixed()
    hold(g, 0)
    hold(g, 1)
    expect(spin(g)!.hits[0].fee).toBe(0)
    const all = fixed()
    for (let i = 0; i < 3; i++) hold(all, i)
    all.juice = cost(all)
    const h = spin(all)!.hits[0]
    expect(h.gross).toBe(24)
    expect(h.fee).toBe(6)
    expect(h.paid).toBe(18)
  })
  it('blocks repeat held wins even after upgrades, but allows a changed streak', () => {
    for (const change of ['same', 'tier', 'longer']) {
      const g = fixed()
      g.seed = 10 // Both turns keep the three straight lines on coins
      spin(g)
      if (change === 'longer') g.wheels[3].strip.fill(0)
      hold(g, 0)
      g.juice = cost(g)
      if (change === 'tier') {
        g.juice[0] += RULES.firstTier
        juiceWheel(g, 0)
      }
      for (let i = 1; i < 4; i++) hold(g, i)
      const r = spin(g)!
      expect(r.hits.map((h) => h.blocked)).toEqual(Array(3).fill(change !== 'longer'))
      expect(r.hits[0].paid).toBe(change === 'longer' ? 54 : 0)
    }
  })
  it.each([
    [1, 1, 1],
    [3, 3, 3],
    [0, 3, 0],
  ])('requires a new symbol after upgrading a locked %i-%i-%i streak', (a, b, c) => {
    const g = fixed([a, b, c, 2, 4, 5, 1])
    g.seed = 10
    g.juice.fill(40)
    spin(g)
    decline(g)
    g.juice = cost(g)
    g.juice[b] += RULES.firstTier
    for (const i of [0, 1, 2]) hold(g, i)
    expect(juiceWheel(g, 1)).toMatchObject([{ row: 0, fruit: b, gained: 1 }])
    const loaded = restore(serialize(g))!
    const score = loaded.levelScore
    const replay = spin(loaded)!
    expect(replay.hits[0]).toMatchObject({ line: 0, length: 3, held: true, blocked: true, paid: 0 })
    expect(loaded.levelScore).toBe(score)
    expect(replay.offer).toBeUndefined()
    g.wheels[3].strip.fill(a)
    g.juice = cost(g)
    const extended = spin(g)!.hits[0]
    expect(extended).toMatchObject({ line: 0, held: false, blocked: false, length: 4 })
    expect(extended.paid).toBeGreaterThan(0)
  })
  it('counts runs starting anywhere and multiple runs per line once for combo', () => {
    const g = fixed([2, 2, 2, 1, 4, 4, 4])
    const r = spin(g)!
    expect(r.hits).toHaveLength(6)
    expect(r.combo).toBe(2)
    expect(r.hits[1].start).toBe(4)
  })
  it('wraps reel stops correctly in both directions', () => {
    const w = createGame(7).wheels[0]
    w.stop = 14
    expect(symbol(w, 1)).toBe(w.strip[0])
    expect(symbol(w, -15)).toBe(w.strip[14])
  })
  it.each([
    { line: 0, seed: 11, start: 3 },
    { line: 1, seed: 114, start: 0 },
    { line: 2, seed: 152, start: 0 },
    { line: 3, seed: 236, start: 4 },
    { line: 4, seed: 215, start: 1 },
  ])('blocks three unchanged lemons when switching to line $line', ({ line, seed, start }) => {
    const g = createGame(seed)
    g.lines = [0, 1, 2, 3, 4].filter((l) => l !== line).slice(0, 3)
    expect(spin(g)!.hits).toEqual([])
    toggleLine(g, line)
    for (let i = start; i < start + 3; i++) hold(g, i)
    const r = spin(restore(serialize(g))!)!
    expect(r.hits).toMatchObject([
      { line, fruit: 0, start, length: 3, held: true, blocked: true, paid: 0, fee: 0 },
    ])
    expect(r.coinWin).toBe(0)
    expect(r.offer).toBeUndefined()
  })
  it('blocks held lemons after on-line or off-line upgrades in older saves', () => {
    // Seed 215 lands two Lemons on wheel 1. Inverted Zigzag uses the lower
    // one, while Pump Up upgrades the upper one. Wheel 2 upgrades on the line.
    for (const wheel of [1, 2]) {
      const g = createGame(215)
      spin(g)
      toggleLine(g, 4)
      g.juice = cost(g)
      g.juice[0] += RULES.firstTier
      hold(g, wheel)
      expect(juiceWheel(g, wheel)).toContainEqual(expect.objectContaining({ fruit: 0, row: 0 }))
      hold(g, wheel === 1 ? 2 : 1)
      hold(g, 3)
      const current = restore(serialize(g))!
      delete g.last!.landed
      const migrated = restore(serialize(g))!
      expect(migrated).toEqual(current)
      expect(spin(migrated)!.hits).toMatchObject([
        { line: 4, fruit: 0, held: true, blocked: true, paid: 0 },
      ])
    }
  })
  it('still pays when a fresh reel extends three held zigzag lemons', () => {
    const g = createGame(236)
    spin(g)
    toggleLine(g, 3)
    for (const i of [4, 5, 6]) hold(g, i)
    g.wheels[3].strip.fill(0)
    expect(spin(g)!.hits).toContainEqual(
      expect.objectContaining({ line: 3, fruit: 0, length: 4, held: false, paid: 36 }),
    )
  })
  it('blocks zigzags assembled from held cells on different straight lines', () => {
    const g = fixed([1, 2, 0, 0, 0, 3, 4])
    g.seed = 1
    spin(g)
    g.lines = [0, 3, 4]
    g.juice = cost(g)
    for (let i = 2; i <= 4; i++) hold(g, i)
    const r = spin(g)!
    expect(r.hits).toMatchObject([
      { line: 0, blocked: true, paid: 0, fee: 0 },
      { line: 3, blocked: true, paid: 0, fee: 0 },
      { line: 4, blocked: true, paid: 0, fee: 0 },
    ])
    expect(r.combo).toBe(1)
  })
  it('never counts a shorter held slice as a new win', () => {
    const g = fixed([0, 0, 0, 0, 1, 2, 3])
    spin(g)
    g.wheels[0].strip.fill(5)
    g.juice = cost(g)
    for (const i of [1, 2, 3]) hold(g, i)
    expect(spin(g)!.hits.every((h) => h.blocked)).toBe(true)
  })
  it.each([3, 4, 5, 6, 7])('pays the exact %i-symbol multiplier and three-line combo', (length) => {
    const g = fixed(Array.from({ length: 7 }, (_, i) => (i < length ? 4 : i - 1)))
    // Keep the first non-streak fruit distinct even for length five.
    if (length < 7) g.wheels[length].strip.fill(0)
    const r = spin(g)!
    expect(r.hits).toHaveLength(3)
    expect(r.coinWin).toEqual(3 * 2 * 70 * [1, 3, 8, 24, 80][length - 3])
  })
})

describe('progression', () => {
  it('previews distinct bonus tanks in balance order, excluding the primary fruit', () => {
    const bank = [14, 7, 5, 1, 5, 0]
    for (const [fruit, count] of [1, 1, 1, 2, 2, 3].entries()) {
      const bonus = completionBonus(bank, fruit)
      expect(bonus[fruit]).toBe(0)
      expect(bonus.filter(Boolean)).toHaveLength(count)
      expect(completionBonus(bank, fruit, Array(6).fill(6))).toEqual(bonus.map((n) => n ? 6 : 0))
    }
    expect(completionBonus(bank, 5)).toEqual([0, 0, 15, 10, 10, 0])
    expect(completionBonus([1, 1, 1, 1, 1, 1], 0)).toEqual([0, 15, 0, 0, 0, 0])
  })
  it('scales bonus juice by the receiving fruit and applies level cards per tank', () => {
    const bank = [14, 7, 5, 1, 5, 0]
    expect(completionBonus(bank, 2)).toEqual([0, 0, 0, 0, 0, 5])
    expect(completionBonus(bank, 4)).toEqual([0, 0, 0, 10, 0, 5])
    expect(completionBonus([0, 1, 3, 2, 4, 5], 5)).toEqual([20, 15, 0, 10, 0, 0])
    const up = rulesFor({ cards: [['dropsUp', 'Lemon']] })
    const down = rulesFor({ cards: [['pressUp', 'dropsDown']] })
    expect(completionBonus(bank, 4, up.taskBonus)).toEqual([0, 0, 0, 17, 0, 8])
    expect(completionBonus(bank, 4, down.taskBonus)).toEqual([0, 0, 0, 6, 0, 3])
    expect(completionBonus(bank, 4, Array(6).fill(6))).toEqual([0, 0, 0, 6, 0, 6])
  })
  it.each([
    [3, 10],
    [5, 5],
  ])('keeps the six-Grape reward at 32 when tank %i gets a bonus of %i', (tank, amount) => {
    const g = fixed([2, 0, 2, 1, 3, 4, 5])
    g.juice[tank] = 10
    Object.assign(g.tasks[1], { fruit: 2, goal: 6, reward: 32 })
    const expected = [0, 0, 32, 0, 0, 0]
    expected[tank] = amount
    expect(spin(g)!.rewards).toEqual(expected)
  })
  it('stacks bonuses from the same paid ticket, excludes expired tasks and saves the receipt', () => {
    const g = createGame(1)
    g.locks = [0, 1, 2, 3, 4, 5, 6]
    Object.assign(g.tasks[0], { fruit: 5, goal: 3, reward: 34 })
    g.tasks[1].goal = 4
    g.tasks[2].left = 1
    const bank = [15, 8, 8, 8, 8, 12]
    g.juice = [...bank]
    const r = spin(g)!
    expect(r.hits).toHaveLength(0)
    expect(r.completed.map((t) => t.bonus)).toEqual([[0, 15, 15, 10, 0, 0], [0, 15, 0, 0, 0, 0]])
    expect(r.expired).toHaveLength(1)
    expect(r.rewards).toEqual([26, 31, 16, 11, 1, 35])
    expect(r.total).toBe(120)
    expect(g.stats.earned).toBe(120)
    expect(g.juice).toEqual(bank.map((n, i) => n + r.rewards[i]))
    expect(restore(serialize(g))).toEqual(g)
    r.completed[0].bonus![5] = 10
    expect(restore(serialize(g))).toBeNull()
  })
  it.each([2, 10])('preserves old receipts with a flat +%i task bonus', (amount) => {
    const g = createGame(1)
    const previous = RULES.taskBonus
    try {
      RULES.taskBonus = RULES.strip.map(() => amount)
      g.tasks[0].goal = 1
      spin(g)
    } finally {
      RULES.taskBonus = previous
    }
    expect(g.last!.completed[0].bonus).toContain(amount)
    expect(restore(serialize(g))).toEqual(g)
  })
  it('reserves the selected ticket, buys only whole tiers and leaves the rest in the tank', () => {
    const g = createGame(12)
    const start = serialize(g)
    hold(g, 1)
    const p = lockPreview(g, 1)
    expect(p.juice).toEqual([20, 43, 13, 40, 33, 3])
    expect(p.transfers.map((t) => [t.row, t.fruit, t.amount, t.gained])).toEqual([
      [0, 0, 25, 1],
      [1, 5, 25, 1],
      [2, 2, 25, 1],
    ])
    expect(p.wheel.tiers.slice(0, 3)).toEqual([1, 1, 1])
    expect(p.wheel.tiers.slice(3).every((n) => !n)).toBe(true)
    expect(press(g)).toBe(false)
    hold(g, 1)
    expect(serialize(g)).toBe(start)
  })
  it('can spin a locked wheel without feeding or refilling it', () => {
    const g = createGame(42)
    const w = structuredClone(g.wheels[1])
    hold(g, 1)
    const r = spin(g)!
    expect(g.wheels[1]).toEqual({ ...w, cooldown: true })
    expect(r.absorbed).toEqual([0, 0, 0, 0, 0, 0])
    expect(r.refill).toBeUndefined()
    expect(g.juice).toEqual(RULES.start.map((n, f) => n - r.cost[f] + r.rewards[f]))
  })
  it('previews every wheel independently of locks and spends one Pump per turn', () => {
    const g = createGame(42)
    g.juice[5] = 41
    const unlocked = lockPreview(g, 1)
    expect(canPreviewJuice(g)).toBe(true)
    hold(g, 4)
    hold(g, 0)
    expect(lockPreview(g, 1)).toEqual(unlocked)
    expect(lockPreview(g, 4).transfers.length).toBeGreaterThan(0)
    const blue = (i: number) => lockPreview(g, i).transfers.filter((t) => t.fruit === 5)
    expect(blue(1)).toMatchObject([{ wheel: 1, row: 1, amount: 25 }])
    const plan = lockPreview(g, 1)
    expect(juiceWheel(g, 1)).toEqual(plan.transfers)
    expect(g.juice).toEqual(plan.juice)
    expect(g.wheels[1]).toEqual(plan.wheel)
    expect(blue(4)).toEqual([])
    const saved = restore(serialize(g))!
    expect(juiceWheel(saved, 1)).toEqual([])
    expect(saved).toEqual(g)
    expect(g.locks).toEqual([4, 0])
    hold(g, 4)
    expect(g.juice).toEqual(plan.juice)
    expect(juiceWheel(g, 4)).toEqual([])
    expect(canPreviewJuice(g)).toBe(false)
  })
  it('recalculates previews on line edits and charges the ticket just once after a pour', () => {
    const g = createGame(42)
    hold(g, 1)
    g.juice[5] = 28
    const blue = () => lockPreview(g, 1).transfers.filter((t) => t.fruit === 5)
    expect(blue()).toMatchObject([{ wheel: 1, row: 1, amount: 25 }])
    toggleLine(g, 4)
    expect(blue()).toHaveLength(1)
    toggleLine(g, 4)
    const before = serialize(g)
    expect(spin(g)).toBeNull()
    expect(serialize(g)).toEqual(before)
    expect(blue()).toEqual([{ wheel: 1, row: 1, fruit: 5, amount: 25, gained: 1, saved: 0 }])
    expect(serialize(g)).toBe(before)
    toggleLine(g, 0)
    g.juice[5] = RULES.start[5]
    juiceWheel(g, 1)
    const r = spin(g)!
    expect(g.pours).toEqual([])
    expect(r.absorbed).toEqual([25, 0, 25, 0, 0, 25])
    expect(r.refill).toBeUndefined()
    expect(g.juice).toEqual(RULES.start.map((n, f) => n - r.cost[f] - r.absorbed[f] + r.rewards[f]))
    expect(g.stats.presses).toBe(0)
    expect(press(g)).toBe(false)
    expect(g.stats.earned).toBe(r.total)
    expect(g.locks).toEqual([])
  })
  it.each([[], [0], [0, 1], [0, 1, 2]].map((lines) => ({ lines })))(
    'lets each fruit fund upgrades independently with lines $lines',
    ({ lines }) => {
      const g = createGame(42)
      g.lines = lines
      g.coins=0
      g.juice = [71, 31, 192, 32, 16, 1]
      g.wheels[6].strip.splice(0, 3, 2, 0, 2)
      hold(g, 6)
      expect(affordable(g)).toBe(false)
      const before = serialize(g)
      const plan = lockPreview(g, 6)
      expect(serialize(g)).toBe(before)
      expect(plan.transfers).toMatchObject([
        { row: 0, fruit: 2, amount: 75, gained: 2 },
        { row: 1, fruit: 0, amount: 25, gained: 1 },
      ])
      expect(juiceWheel(g, 6)).toEqual([])
      expect(serialize(g)).toBe(before)
      g.coins = plan.coinFee
      expect(juiceWheel(g, 6)).toEqual(plan.transfers)
      expect(g.coins).toBe(0)
      expect(g.juice).toEqual([46, 31, 117, 32, 16, 1])
      expect(g.wheels[6].tiers.slice(0, 3)).toEqual([2, 1, 0])
      expect(spin(g)).toBeNull()
      expect(restore(serialize(g))).toEqual(g)
    },
  )
  it.each([2, 3])('does not automatically spend a life on Pump after %i presses', (used) => {
    const g = createGame(4)
    g.stats.presses = used
    g.juice = cost(g)
    g.juice[0] += 25
    hold(g, 1)
    juiceWheel(g, 1)
    const result = spin(g)!
    expect(result.refill).toBeUndefined()
    expect(stranded(g)).toBe(false)
    expect(g.stats.presses).toBe(used)
  })
  it('only auto-refills a stranded lock and never closes a Legendary offer', () => {
    const g = createGame(2)
    hold(g, 0)
    juiceWheel(g, 0)
    const r = spin(g)!
    expect(r.offer).toBeDefined()
    expect(r.refill).toBeUndefined()
    expect(g.stats.presses).toBe(0)
    const playable = fixed([0, 0, 0, 1, 2, 3, 4])
    hold(playable, 0)
    juiceWheel(playable, 0)
    expect(spin(playable)!.refill).toBeUndefined()
    expect(affordable(playable)).toBe(true)
  })
  it('keeps the purchased tier on a physical strip position across wraps and multiple tiers', () => {
    const g = fixed()
    const w = g.wheels[0]
    w.stop = 14
    g.juice[0] = cost(g)[0] + 625
    hold(g, 0)
    juiceWheel(g, 0)
    const r = spin(g)!
    expect(r.hits.map((h) => h.tier)).toEqual([3, 0, 0])
    const upgraded = g.wheels[0]
    expect(r.absorbed[0]).toBe(225)
    expect(upgraded.tiers[0]).toBe(0)
    upgraded.stop = 3
    expect(tierAt(upgraded, 0)).toBe(0)
    upgraded.stop = 13
    expect(tierAt(upgraded, 1)).toBe(3)
    expect(tierAt(upgraded, 2)).toBe(0)
  })
  it('assigns the first occurrence even when no selected line crosses it', () => {
    const g = fixed()
    g.lines = [1, 3, 4]
    hold(g, 1)
    const p = lockPreview(g, 1)
    expect(p.transfers).toMatchObject([{ wheel: 1, row: 0, fruit: 0 }])
    juiceWheel(g, 1)
    expect(spin(g)!.hits.every((h) => h.tier === 0)).toBe(true)
  })
  it('passes maxed copies and charges only for reaching tier five, even with a full tank', () => {
    const g = fixed()
    g.coins = 2025
    g.wheels[0].tiers.splice(0, 3, 5, 5, 2)
    g.juice[0] = Number.MAX_SAFE_INTEGER
    const plan = lockPreview(g, 0)
    expect(plan.shortfalls).toEqual([0, 0, 0])
    expect(plan.transfers).toMatchObject([{ row: 2, gained: 3, amount: 2025, saved: 900 }])
    expect(juiceWheel(g, 0)).toEqual(plan.transfers)
    expect(g.wheels[0].tiers.slice(0, 3)).toEqual([5, 5, 5])
    expect(g.juice[0]).toBe(Number.MAX_SAFE_INTEGER - 2025)
    g.pours = []
    expect(lockPreview(g, 0)).toMatchObject({ transfers: [], shortfalls: [0, 0, 0] })
  })
  it('caps visible and hidden legacy copies and keeps their Drain receipts reloadable', () => {
    const g = createGame(42)
    const w = g.wheels[0]
    w.tiers[0] = w.tiers[9] = 7
    w.prices = w.strip.map((_, i) => i === 9 ? 9000 : 0)
    const loaded = restore(serialize(g))!
    expect(loaded.wheels[0].tiers.filter(Boolean)).toEqual([5, 5])
    expect(loaded.wheels[0].prices![9]).toBe(2025)
    expect(restore(serialize(loaded))).toEqual(loaded)
  })
  it('does not spend an unaffordable ticket and previews refills only once', () => {
    const g = createGame(78)
    hold(g, 0)
    g.juice.fill(0)
    g.coins=0
    expect(lockPreview(g, 0).transfers).toEqual([])
    expect(spin(g)).toBeNull()
    expect(press(g)).toBe(true)
    expect(g.coins).toBe(pressValue(g))
    expect(press(g)).toBe(false)
    expect(juiceWheel(g, 0)).toEqual([])
    expect(spin(g)!.absorbed[3]).toBe(0)
  })
  it('credits intrinsic tiers on straight Lemon wins without Zest', () => {
    const g = fixed()
    g.wheels[0].tiers.fill(1)
    g.wheels[1].tiers.fill(1)
    expect(spin(g)!.hits.map((h) => h.paid)).toEqual([26, 26, 26])
  })
  it('tracks chosen fruit before movement, pays on deadline and refreshes expired tasks', () => {
    const g = createGame(14)
    g.lines = [0, 3, 4]
    const old = counts(g)
    Object.assign(g.tasks[1], { goal: old[0], left: 1 })
    Object.assign(g.tasks[2], { goal: 7, left: 1 })
    const r = spin(g)!
    expect(g.tasks[0].progress).toBe(old[3])
    expect(g.tasks[0].left).toBe(3)
    expect(r.completed[0].fruit).toBe(0)
    expect(r.rewards[0]).toBeGreaterThanOrEqual(r.completed[0].reward)
    expect(r.expired[0].fruit).toBe(2)
    expect(g.tasks.every((t) => t.left > 0)).toBe(true)
  })
  it('removes Orange refunds and caps extreme Royal tiers', () => {
    const oranges = fixed([1, 1, 1, 2, 3, 4, 5])
    oranges.wheels[1].tiers.fill(100)
    const r = spin(oranges)!
    const refunded = r.cost.map((_, f) => r.hits.reduce((total, h) => total + h.bonus[f], 0))
    expect(refunded).toEqual(r.cost.map(() => 0))
    const royal = fixed(Array(7).fill(5))
    royal.wheels.forEach((w, i) => {
      if (i < 4) w.strip.fill(0)
      w.tiers.fill(500)
    })
    const jackpot = spin(royal)!
    expect(jackpot.hits[0].royal).toBe(6)
    expect(Number.isSafeInteger(jackpot.total)).toBe(true)
    const loaded = restore(serialize(royal))!
    expect(loaded.wheels.every(w => w.tiers.every(t => t === 5))).toBe(true)
    expect(loaded.last!.landed!.flat().every(cell => cell.tier === 5)).toBe(true)
    expect(loaded.last!.hits).toEqual(jackpot.hits)
  })
  it('resumes identically after JSON round trip and discards malformed saves', () => {
    const g = fixed()
    hold(g, 1)
    spin(g)
    hold(g, 0)
    toggleLine(g, 4)
    const other = restore(serialize(g))!
    expect(other).toEqual(g)
    expect(spin(other)).toEqual(spin(g))
    expect(other).toEqual(g)
    expect(restore('{')).toBeNull()
    g.wheels[0].stop = 50
    expect(restore(serialize(g))).toBeNull()
  })
  it('migrates purchased tiers to every matching slot and validates progress and order', () => {
    const old = JSON.parse(serialize(createGame(8)))
    old.version = 1
    delete old.locks
    for (const [i, w] of old.wheels.entries()) {
      w.held = i === 1 || i === 5
      w.tiers = [3, 0, 0, 0, 0, 1]
      delete w.progress
    }
    const g = restore(JSON.stringify(old))!
    expect(g.locks).toEqual([1, 5])
    expect(g.wheels[1].tiers).toEqual(g.wheels[1].strip.map((f) => old.wheels[1].tiers[f]))
    expect(g.version).toBe(4)
    expect(restore(serialize({ ...g, locks: [1, 1] }))).toBeNull()
  })
  it('refunds partial fills on old visible and hidden fruit exactly once', () => {
    const old = JSON.parse(serialize(createGame(5)))
    old.version = 2
    delete old.pours
    for (const w of old.wheels) w.progress = w.strip.map(() => 0)
    old.wheels[0].progress[0] = 41
    old.wheels[0].progress[12] = 13
    const expected = [...old.juice]
    expected[3] += 41
    expected[old.wheels[0].strip[12]] += 13
    const g = restore(JSON.stringify(old))!
    expect(g.juice).toEqual(expected.map((n) => Math.ceil(n / 2)))
    expect(restore(serialize(g))).toEqual(g)
    old.wheels[0].progress[0] = 50
    expect(restore(JSON.stringify(old))).toBeNull()
  })
  it('converts an old run once, including discounted prices, pending pours and active tasks', () => {
    const old = createGame(17)
    old.juice = [90, 85, 75, 80, 65, 55]
    old.tasks[0].progress = 6
    for (const t of old.tasks) t.reward *= 2
    const w = old.wheels[0]
    w.tiers[0] = 1
    w.prices = w.strip.map((_, i) => i === 0 ? 45 : 0)
    old.pours.push({ wheel: 0, row: 0, fruit: 3, gained: 1, amount: 45, saved: 5 })
    old.withdrawn = [1, 2, 0, 0, 0, 6]
    const g = restore(JSON.stringify({ ...old, version: 3 }))!
    expect(g.juice).toEqual(RULES.start)
    expect(g.tasks.map((t) => t.reward)).toEqual([28, 24, 70])
    expect(g.tasks[0].progress).toBe(6)
    expect(g.wheels[0].prices![0]).toBe(23)
    expect(g.pours[0]).toMatchObject({ amount: 23, saved: 3, gained: 1 })
    expect(g.withdrawn).toEqual([1, 1, 0, 0, 0, 3])
    expect(restore(serialize(g))).toEqual(g)
  })
  it('charges only the highest price and will not feed a cheaper duplicate', () => {
    const g = createGame(1)
    g.wheels[1].tiers[0] = 1
    g.wheels[1].strip[1] = 0
    hold(g, 1)
    g.juice = cost(g)
    g.juice[0] = 74
    expect(juiceWheel(g, 1)).toEqual([])
    g.coins = 675
    g.juice[0] += 601
    expect(juiceWheel(g, 1)).toMatchObject([{ amount: 675, gained: 3, saved: 300 }])
    expect(g.wheels[1].tiers.slice(0, 2)).toEqual([4, 0])
    expect(g.juice[0]).toBe(0)
  })
  it('plays 500 deterministic spins across runs with varied holds, upgrades and recovery', () => {
    let g = createGame(240)
    let priorSpins = 0
    for (let i = 0; i < 500; i++) {
      if (g.last?.offer?.overflow) {
        expect(spin(g)?.gamble).toBeDefined()
        continue
      }
      if (g.levelSpins === levelLength) decline(g)
      if (g.levelSpins === levelLength && (gameOver(g) || wonRun(g))) {
        expect(spinLevel(g, 0)).toBe(false)
        priorSpins += g.stats.spins
        g = createGame(g.seed + 1)
      }
      if(g.levelSpins===levelLength){
        expect(spinLevel(g,0)).toBe(true)
        const i=g.wheels.findIndex(w=>!w.module)
        expect(install(g,Math.max(0,i),g.levelRoll!.options[0],5)).toBe(true)
        expect(chooseCard(g,0)).toBe(true)
      }
      hold(g, i % 7)
      if (i % 6 === 0) hold(g, (i / 6) % 6)
      if (stranded(g) && !press(g)) {
        expect(livesLeft(g)).toBe(0)
        priorSpins += g.stats.spins
        g = createGame(g.seed + 1)
      }
      const options = combinations.filter((lines) => affordable(g, lines))
      expect(options.length).toBeGreaterThan(0)
      g.lines = [...options[i % options.length]]
      if (i % 3) for (const wheel of g.locks) {
        if (g.coins >= coinCost(g) + lockPreview(g, wheel).coinFee) juiceWheel(g, wheel)
      }
      const r = spin(g)!
      expect(g.coins).toBeGreaterThanOrEqual(0)
      expect(r.coinCost).toBeLessThanOrEqual(coinCost(g)+21)
      expect(Number.isFinite(r.total)).toBe(true)
      expect(g.juice.every((x) => Number.isSafeInteger(x) && x >= 0)).toBe(true)
      expect(restore(serialize(g))).not.toBeNull()
    }
    expect(priorSpins + g.stats.spins).toBe(500)
    expect(g.stats.spins).toBeGreaterThan(0)
  })
})
