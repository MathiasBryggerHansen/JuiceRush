import { expect, it } from 'vitest'
import { glitchFrame } from './glitch'

it('swells beyond the old three slices per tier and settles between waves', () => {
  for (const level of [5, 7, 9, 13]) {
    const tier = level - 4
    const crest = glitchFrame(level, 8, 8)
    const trough = glitchFrame(level, 16, 16)
    expect(crest.slices).toBeGreaterThan(3 * tier)
    expect(crest.shift).toBeGreaterThan(0.007 * tier)
    expect(trough.slices).toBeLessThanOrEqual(tier)
    expect(trough.shift).toBeLessThan(crest.shift / 2)
    expect(trough.opacity).toBeLessThan(crest.opacity / 2)
  }
})

it('varies consecutive crests even if the same cue plays again', () => {
  const first = glitchFrame(9, 8, 0)
  const next = glitchFrame(9, 24, 0)
  expect(next.slices).toBeLessThan(first.slices)
  expect(next.phase).not.toBe(first.phase)
  expect(glitchFrame(9, 24)).toEqual(glitchFrame(9, 24, 24))
})

it('hits on the music clock even when a spin starts partway through a wave', () => {
  const at = (beat: number) => glitchFrame(9, 8, beat)
  expect(at(-2).slices).toBe(at(0).slices)
  expect(at(-1).slices).toBeLessThan(at(0).slices)
  expect(at(-1).slices).toBeGreaterThan(at(-0.5).slices)
  expect(at(0).shift).toBeGreaterThan(at(0.25).shift)
  expect(at(0).opacity).toBeGreaterThan(at(0.5).opacity)
  expect(glitchFrame(20, 8, 0)).toEqual(glitchFrame(13, 8, 0))
})
