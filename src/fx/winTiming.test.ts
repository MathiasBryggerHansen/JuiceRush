import { expect, it } from 'vitest'
import { arrangements, bonusBeats } from '../audio/timing'
import { createRun, juiceWheel, spin, toggleLine } from '../engine/game'
import { planWins } from './chain'
import { winTiming } from './winTiming'

const game = createRun(1281)
for (let i = 0; i < 3; i++) spin(game)
toggleLine(game, 3)
toggleLine(game, 4)
juiceWheel(game, 4)
const { lead, matches } = planWins(spin(game)!)
const basic = { wild: false, orange: false, zest: false, royal: false }

it('fits Zest and two replies into the regular bonus phrase at every tempo', () => {
  expect(matches.map((h) => h.paid)).toEqual([302, 72, 25])
  for (const { beat } of arrangements) {
    const score = winTiming(matches, lead, beat, { ...basic, zest: true })
    expect(score.surgeAt).toBeCloseTo(2 * beat)
    expect(score.awards[0].impact).toBeCloseTo(4 * beat)
    expect(score.awards[1].begin).toBeCloseTo(6 * beat)
    expect(score.awards[2].begin).toBeCloseTo(8 * beat)
    expect(score.awards[2].end).toBeCloseTo(bonusBeats * beat)
  }
})

it('catches a drum hit and a syncopated reply without moving the lead or the handoff', () => {
  const grid = {
    handoff: 10, backingBeat: 0.47, firstBeat: 0.2,
    accents: [[1.94, 1], [2.91, 1], [3.58, 1], [3.80, 0.4]],
  }
  const { awards } = winTiming(matches, lead, 0.45, { ...basic, zest: true }, grid)
  expect(awards[0].impact).toBeCloseTo(1.8)
  expect(awards[1].impact).toBeCloseTo(2.71)
  expect(awards[2].impact).toBeCloseTo(3.38)
  expect(awards[2].end).toBeCloseTo(4.5)
  awards.slice(1).forEach(({ begin, impact, transfer, end }, i) => {
    expect(begin).toBe(awards[i].end)
    expect(begin).toBe(impact)
    expect(transfer - begin).toBeCloseTo(0.45)
    expect(transfer).toBeLessThan(end)
  })
})

it.each([[1, 2], [2, 2], [3, 4], [4, 4], [5, 8]])('gives Royal tier %i its full phrase after Zest', (royalTier, beats) => {
  for (const { beat } of arrangements) {
    const score = winTiming(matches, lead, beat, { ...basic, zest: true, royal: true, royalTier })
    expect(score.royalDelay).toBeCloseTo(beat)
    expect(score.awards[0].impact - score.surgeAt - score.royalDelay).toBeCloseTo(beats * beat)
    expect(score.awards[1].begin).toBe(score.awards[0].end)
  }
})

it('lets a triple resolve quickly and never schedules a phantom payout', () => {
  const h = matches[2]
  const beat = arrangements[0].beat
  expect(winTiming([], undefined, beat, basic).awards).toEqual([])
  expect(winTiming([h], h, beat, basic).awards[0].impact).toBe(beat)
})

it('stacks powers in order and carries a long run past the handoff without rushing replies', () => {
  const beat = arrangements[4].beat
  const many = [...matches, ...matches.slice(1)]
  const score = winTiming(many, lead, beat, { wild: true, orange: true, zest: true, royal: true })
  expect(score.notes.at(-1)).toBeLessThan(score.powerStart)
  expect(score.concentrateAt - score.powerStart).toBeCloseTo(2 * beat)
  expect(score.surgeAt - score.concentrateAt).toBeCloseTo(2 * beat)
  expect(score.royalDelay).toBeCloseTo(beat)
  expect(score.awards[0].impact - score.surgeAt - score.royalDelay).toBeCloseTo(2 * beat)
  expect(score.awards.at(-1)!.end).toBeGreaterThan(bonusBeats * beat)
  score.awards.slice(1).forEach(({ begin, impact, end }, i) => {
    expect(begin).toBe(score.awards[i].end)
    expect(begin).toBe(impact)
    expect(end - begin).toBeCloseTo(2 * beat)
  })
})

it('switches tempo on the scheduled beat, including a payout spanning the transition', () => {
  const long = [...matches, ...matches.slice(1)]
  const grid = { handoff: 7, backingBeat: 60 / 150 }
  const score = winTiming(long, lead, 60 / 100, { ...basic, zest: true }, grid)
  const crossing = score.awards[1]
  expect(crossing.begin).toBeCloseTo(6 * 0.6)
  expect(crossing.end).toBeCloseTo(7 * 0.6 + 0.4)
  expect(score.awards[2].end - crossing.end).toBeCloseTo(2 * 0.4)
  expect(score.awards[2].begin).toBe(crossing.end)
})
