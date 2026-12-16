import { expect, it } from 'vitest'
import { AdaptiveResolution, stageResolution } from './resolution'

function frames(quality: AdaptiveResolution, count: number, ms: number, max = 3) {
  for (let i = 0; i < count; i++) quality.sample(ms, max)
  return quality.resolution(max)
}

it('uses native phone pixels and bounds extra pixels on large screens', () => {
  expect(stageResolution(420, 940, 3)).toBe(3)
  expect(stageResolution(2000, 1250, 2)).toBeCloseTo(Math.sqrt(1.6))
  expect(stageResolution(3840, 2160, 1)).toBe(1)
  expect(stageResolution(800, 600, 0.8)).toBe(0.8)
})

it('keeps idle sharp at 30 FPS and adapts separately to slow spins', () => {
  const idle = new AdaptiveResolution(30)
  const spin = new AdaptiveResolution(60)
  expect(frames(spin, 29, 34)).toBe(3)
  expect(frames(spin, 1, 34)).toBe(2.5)
  expect(frames(idle, 90, 34)).toBe(3)
  expect(frames(spin, 100, 20)).toBe(2.5)
  expect(frames(spin, 5 * 59, 17)).toBe(2.5)
  expect(frames(spin, 59, 17)).toBe(3)
})

it('ignores pauses and isolated hitches and limits blur under sustained load', () => {
  const quality = new AdaptiveResolution(60)
  quality.sample(2000, 3)
  quality.sample(100, 3)
  expect(frames(quality, 53, 17)).toBe(3)
  expect(frames(quality, 200, 50, 3)).toBe(2)
  expect(frames(quality, 200, 50, 1.25)).toBe(1)
  expect(frames(quality, 200, 50, 0.8)).toBe(0.8)
})
