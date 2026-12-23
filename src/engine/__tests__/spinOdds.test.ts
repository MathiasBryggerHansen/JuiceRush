import { describe, expect, it } from 'vitest'
import { createGame, juiceLine, landedBoard, overflowRisks, scoreBoard, spin, type Game } from '../game'
import { stopsFor } from '../modules'
import { triggerRates } from '../legendary'
import { spinOdds } from '../spinOdds'

// Independent, uncompressed enumeration on small strips.
function exhaustive(game: Game) {
  const g = structuredClone(game)
  const { risks, chance } = overflowRisks(g)
  const stops = g.wheels.map((w, i) => g.locks.includes(i) ? [w.stop] : stopsFor(w))
  function roll(i: number): number {
    if (i < stops.length) {
      let sum = 0
      for (const stop of stops[i]) {
        g.wheels[i].stop = stop
        sum += roll(i + 1)
      }
      return sum / stops[i].length
    }
    const longest = new Map<number, number>()
    for (const h of scoreBoard(g).hits)
      if (h.paid && h.line !== juiceLine(g)) longest.set(h.fruit, Math.max(h.length, longest.get(h.fruit) ?? 0))
    let miss = 1
    for (const [fruit, len] of longest) miss *= 1 - triggerRates(fruit, risks).rates[len - 3] / 100
    return (1 - chance) * (1 - miss)
  }
  return roll(0)
}

describe('next spin Legendary trigger', () => {
  it.each([1, 21, 86, 93, 412, 719])('agrees with direct scoring for seed %i', seed => {
    const g = createGame(seed)
    spin(g)
    g.last = { ...g.last!, offer: undefined }
    g.lines = seed % 2 ? [1, 3, 4] : [2, 0, 3]
    g.locks = [1, 3]
    g.juice[1] = 500
    g.juice[2] = 2000
    g.wheels.forEach((w, i) => {
      w.strip = w.strip.slice(0, 5)
      w.stop = 0
      w.tiers = w.strip.map((_, j) => (j + i) % 6)
      w.dry = w.strip.map((_, j) => (j + i + seed) % 7 === 0)
    })
    g.wheels[0].module = 'valve'
    g.wheels[2].module = 'wild'
    g.wheels[4].module = 'magnet'
    g.wheels[4].focus = 1
    g.wheels[5].module = 'amplify'
    if (seed % 3 === 0) g.boosts = [3]
    const before = structuredClone(g)
    expect(spinOdds(g)).toBeCloseTo(exhaustive(g), 11)
    expect(g).toEqual(before)
  })

  it('keeps an off-line Orange two reels from a streak when it changes the winning Wild', () => {
    const g = createGame(1)
    g.locks = [1, 2, 3, 4, 5, 6]
    for (const [i, f] of [4, 0, 1, 1, 3, 2, 2].entries())
      g.wheels[i].strip.splice(0, 3, i % 2 ? 5 : 4, f, i % 2 ? 4 : 5)
    g.wheels[1].tiers[0] = 2
    g.wheels[4].tiers[1] = 3
    const w = g.wheels[0]
    w.strip = [1, 4, 0, 2, 4, 0]
    w.tiers = [5, 0, 0, 0, 0, 0]
    expect(scoreBoard(g).hits).toMatchObject([{ fruit: 1, royal: 1.75 }])
    w.stop = 3
    expect(scoreBoard(g).hits).toMatchObject([{ fruit: 2 }])
    expect(spinOdds(g)).toBeCloseTo(exhaustive(g), 12)
  })

  it('checks one longest paid match per fruit, with Overflow first and no replay for locked wins', () => {
    const g = createGame(6)
    spin(g)
    g.locks = g.wheels.map((w, i) => {
      w.stop = 0
      w.strip = [i < 3 ? 1 : i % 2 + 4, i < 4 ? 1 : i % 2 + 3, i < 3 ? 0 : i % 2 + 3]
      return i
    })
    delete g.last!.landed
    g.juice[1] = 500
    expect(spinOdds(g)).toBeCloseTo(.88 * (1 - .8 * .98), 12)
    g.last!.landed = landedBoard(g.wheels)
    expect(spinOdds(g)).toBe(0)
    g.wheels[0].tiers[1] = 1
    expect(spinOdds(g)).toBe(0)
  })

  it('includes a one-spin basket reward when checking whether a stake is possible', () => {
    const g = createGame(2)
    // One Blueberry and two wilds make a match. One juice alone cannot fund a stake.
    g.juice[5] = 0
    g.tasks[0].goal = 100 // The extra Cherry juice would also complete this task.
    const rows = [
      [5, 3, 3, 4, 0, 1, 2],
      [0, 2, 1, 0, 2, 1, 4],
      [1, 0, 2, 4, 1, 0, 2],
    ]
    g.locks = g.wheels.map((w, i) => {
      w.strip.splice(0, 3, ...rows.map(row => row[i]))
      if (i === 1 || i === 2) w.tiers[0] = 5
      return i
    })
    expect(spinOdds(g)).toBe(0)
    // A sixth Lemon completes the task and pays bonus juice to the empty Blueberry tank.
    g.wheels[6].tiers[0] = 1
    expect(spinOdds(g)).toBe(0.25)
    expect(spin(g)!.completed.find(t => t.fruit === 0)?.bonus?.[5]).toBeGreaterThan(0)
  })

  it('skips special spins and accounts for guaranteed Overflow', () => {
    const g = createGame(52)
    expect(spinOdds(g)).toBeCloseTo(.02283606806376, 11)
    expect(spinOdds({ ...g, freeSpins: 1 })).toBe(0)
    expect(spinOdds({ ...g, levelSpins: 20 })).toBe(0)
    expect(spinOdds({ ...g, lines: [1, 3] })).toBe(0)
    g.juice[0] = 5000
    expect(spinOdds(g)).toBe(0)
  })
})
