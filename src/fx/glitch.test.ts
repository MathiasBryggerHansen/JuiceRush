import { expect, it } from 'vitest'
import { glitchFrame } from './glitch'
import { musicLoudness } from '../audio/loudness'

it('picks out loud hits in the waiting loop and gives louder mixes more weight', () => {
  const measure = (gain: number, amplitude: number) =>
    musicLoudness(new Float32Array([amplitude * gain, -amplitude * gain]), gain)
  expect(measure(0.27, 0.06)).toBe(0)
  expect(measure(0.27, 0.13)).toBeGreaterThan(0.75)
  expect(measure(0.87, 0.13)).toBeGreaterThan(measure(0.27, 0.13))
  expect(measure(0.87, 0.3)).toBe(1)
})

it('lets a loud offbeat outweigh a quiet downbeat without losing the beat accent', () => {
  const quiet = glitchFrame(9, 8, 0, 0)
  const offbeat = glitchFrame(9, 8, 0.5, 1)
  const loud = glitchFrame(9, 8, 0, 1)
  expect(offbeat.slices).toBeGreaterThan(quiet.slices)
  expect(loud.slices).toBeGreaterThan(offbeat.slices)
  expect(loud.shift).toBeGreaterThan(quiet.shift * 2)
  expect(loud.opacity).toBeGreaterThan(quiet.opacity * 2)
  expect(loud.slices).toBeGreaterThan(glitchFrame(9, 16, 0, 1).slices)
})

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
