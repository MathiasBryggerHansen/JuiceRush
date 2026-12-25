import { expect, it } from 'vitest'
import { arrangements } from '../audio/timing'
import { createRun, spin, toggleLine, juiceWheel, LINES } from '../engine/game'
import { planWins, visibleChain, spinLanding, replyLabel, replyPowers } from './chain'

it('shows only settled power sources and routes Concentrate to its actual targets', () => {
  const g = createRun(1293)
  for (let i = 0; i < 3; i++) spin(g)
  toggleLine(g, 3)
  toggleLine(g, 4)
  for (const w of g.wheels) w.tiers = w.strip.map(f => [0, 1, 5].includes(f) ? 1 : 0)
  const { matches } = planWins(spin(g)!)
  const hit = matches.find(h => h.line === 3)!
  const before = structuredClone(g)
  const early = replyPowers(g, hit, false, new Set([0, 1, 2, 3]))
  expect(early.lemon).toBeUndefined()
  expect(early.berry).toBeUndefined()
  expect(early.jets).toHaveLength(0)
  const powers = replyPowers(g, hit, false)
  expect(powers.lemon).toMatchObject({ wheel: 4, row: 0 })
  expect(powers.berry).toMatchObject({ wheel: 4, row: 1 })
  expect(powers.jets.map(j => j.to)).toEqual([powers.lemon, powers.berry])
  expect(replyPowers(g, hit, false, new Set([4])).jets).toHaveLength(0)
  expect(g).toEqual(before)
})

it('keeps a Wild copy off an unrevealed reel and distinguishes juice from ordinary wins', () => {
  const game = createRun(1588)
  for (let i = 0; i < 3; i++) spin(game)
  for (const w of game.wheels) w.tiers = w.strip.map(f => f === 3 ? 3 : 0)
  const { matches } = planWins(spin(game)!)
  const hit = matches[1]
  expect(hit.wilds?.length).toBeGreaterThan(0)
  expect(replyPowers(game, hit, false, new Set()).wilds).toEqual([])
  expect(replyPowers(game, hit, false)).toMatchObject({ wilds: hit.wilds, juice: false })
  expect(replyPowers(game, hit, true).juice).toBe(true)
})

it('keeps the secondary amount clear of the winning fruit for every line and run', () => {
  LINES.forEach((rows, line) => {
    for (let length = 3; length <= 7; length++) {
      for (let start = 0; start + length <= 7; start++) {
        const { wheel, row } = replyLabel({ line, start, length })
        expect(row).toBeGreaterThan(0)
        for (let i = start; i < start + length; i++) {
          if (Math.abs(wheel - i) <= 1) expect(rows[i]).not.toBe(row)
        }
      }
    }
  })
})

it.each([
  [1025, 3, 1, 504], // Six oranges in the recorded spin
  [48741, 8, 2, 864], // Six grapes including two wild cherries
])('lights only the settled prefix and preserves the receipt for seed %i', (seed, turns, fruit, paid) => {
  const game = createRun(seed)
  for (let i = 0; i < turns; i++) spin(game)
  const result = spin(game)!
  expect(result.hits[0]).toMatchObject({ length: 6, line: 1, fruit, paid })
  const copy = structuredClone(result)
  const landed = new Set<number>()
  for (let i = 0; i < 7; i++) {
    landed.add(i)
    const chain = visibleChain(result.hits[0], landed, i)
    expect(chain?.count).toBe(i < 2 || i === 6 ? undefined : i + 1)
  }
  expect(visibleChain(result.hits[0], new Set([0, 1, 3, 4]), 4)).toBeUndefined()
  expect(visibleChain({ ...result.hits[0], blocked: true }, landed, 2)).toBeUndefined()
  expect(result).toEqual(copy)
})

it('uses the highest net payout from the first visible match through settlement', () => {
  const game = createRun(1281)
  for (let i = 0; i < 3; i++) spin(game)
  toggleLine(game, 3)
  toggleLine(game, 4)
  juiceWheel(game, 2)
  const result = spin(game)!
  const receipt = structuredClone(result)
  const { lead, matches } = planWins(result)
  expect(result.hits.map(h => h.paid)).toEqual([25, 113, 192])
  expect(matches.map(h => h.paid)).toEqual([192, 113, 25])
  expect(matches[1].zest).toBe(1.5)
  expect(lead).toBe(result.hits[2])
  // A lower-paying Zest match has three visible lemons one reel earlier.
  const early = new Set([0, 1, 2])
  expect(visibleChain(matches[1], early, 2)).toEqual({ hit: matches[1], count: 3 })
  expect(visibleChain(lead, early, 2)).toBeUndefined()
  const landed = new Set([0, 1, 2, 3])
  expect(visibleChain(lead, landed, 3)).toEqual({ hit: lead, count: 3 })
  expect(visibleChain(lead, landed, 0)).toBeUndefined()
  expect(visibleChain({ ...lead, wilds: [1, 2, 3] }, landed, 3)).toBeUndefined()
  expect(result).toEqual(receipt)
})

it('breaks ties in receipt order, skips blocked lines and ranks juice separately', () => {
  const game = createRun(1025)
  for (let i = 0; i < 3; i++) spin(game)
  const hit = spin(game)!.hits[0]
  const short = { ...hit, length: 3, paid: 40 }
  const long = { ...hit, length: 6, gross: 60, paid: 39 }
  const tied = { ...short, line: 2 }
  const blocked = { ...hit, blocked: true }
  const juice = { ...hit, line: 4, paid: 100 }
  const hits = [blocked, long, short, tied]
  const { lead, matches } = planWins({ hits, juiceHits: [juice] })
  expect(lead).toBe(short)
  expect(matches).toEqual([short, tied, long, juice, blocked])
  expect(planWins({ hits: [blocked], juiceHits: [juice] }).lead).toBe(juice)
  expect(planWins({ hits: [blocked, { ...hit, paid: 0 }] }).lead).toBeUndefined()
  expect(planWins({ hits: [] }).matches).toEqual([])
})

it('puts normal match landings on the track beat with or without holds', () => {
  for (const { beat } of arrangements)
    for (let n = 1; n <= 7; n++) {
      let last = 0
      for (let i = 0; i < n; i++) {
        const t = spinLanding(i, n, beat)
        expect(t).toBeGreaterThan(last)
        if (i >= 2) expect((3.6 - t) / beat).toBeCloseTo(n - 1 - i)
        last = t
      }
      expect(last).toBeCloseTo(3.6)
    }
})
