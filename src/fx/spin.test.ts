import { expect, it } from 'vitest'
import { motions, spinPlan } from './spin'

it('plays all six sequences before reshuffling and separates repeats across the seam', () => {
  for (const seed of [0, 1, 52, 55555, 0xffffffff]) {
    for (let level = 1; level <= 12; level++) {
      const shows = Array.from({ length: 24 }, (_, turn) => spinPlan(seed, level, turn).motion)
      for (let i = 0; i < shows.length; i += motions.length)
        expect(new Set(shows.slice(i, i + motions.length))).toEqual(new Set(motions))
      for (let i = 2; i < shows.length; i++) expect(shows.slice(i - 2, i)).not.toContain(shows[i])
    }
  }
})

it('preserves the visual order across reloads while varying runs, levels and return visits', () => {
  const opening = (seed: number, level: number) => motions.map((_, i) => spinPlan(seed, level, i))
  expect(opening(12, 1)).toEqual(opening(12, 1))
  expect(opening(12, 1)).not.toEqual(opening(12, 2))
  expect(opening(12, 1)).not.toEqual(opening(13, 1))
  const visits = Array.from({ length: 12 }, (_, i) => spinPlan(12, 1, i))
  expect(new Set(visits.map((v) => v.offset)).size).toBe(12)
})
