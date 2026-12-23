import { expect, it } from 'vitest'
import { beatPeriod, heartbeat, introDuration, railFocus, railSweep, lightWave, titleSweep, wave } from './marquee'

it('carries each beat from the cabinet to nearby stars, then the distant scenery', () => {
  const frame = { x: 200, y: 200, width: 600, height: 350 }
  const start = lightWave(frame, 0, 1, false)
  const near = lightWave(frame, beatPeriod / 8, 1, false)
  const far = lightWave(frame, beatPeriod / 4, 1, false)
  expect(start.at(500, 200)).toBe(1)
  expect(start.at(500, 137)).toBe(0)
  expect(near.at(500, 137)).toBeGreaterThan(0.9)
  expect(near.at(500, 74)).toBe(0)
  expect(far.at(500, 74)).toBeGreaterThan(0.8)
  expect(far.at(74, 300)).toBeCloseTo(far.at(500, 74))
  expect(lightWave(frame, beatPeriod / 4, 1, true).radius).toBeGreaterThan(far.radius)
  expect(lightWave(frame, beatPeriod / 2, 1, false).radius).toBe(0)
})

it('answers each strong Legendary beat with a softer beat, then rests', () => {
  expect(heartbeat(0)).toBeCloseTo(1)
  expect(heartbeat(beatPeriod / 4)).toBe(0)
  expect(heartbeat(beatPeriod / 2)).toBeCloseTo(0.78)
  expect(heartbeat(beatPeriod * 3 / 4)).toBe(0)
  expect(heartbeat(beatPeriod)).toBeCloseTo(1)
})

it('mirrors the light sweep without jumping at either end of the strips', () => {
  for (const lower of [false, true]) {
    expect(railSweep(0, lower)).toBe(Number(lower))
    expect(railSweep(0.5, lower)).toBe(Number(!lower))
    expect(railSweep(1, lower)).toBe(railSweep(0, lower))
    for (let i = 0; i <= 100; i++) {
      const t = i / 100
      expect(railSweep(t, lower) + railSweep(t, !lower)).toBeCloseTo(1)
      expect(Math.abs(railSweep(t, lower) - railSweep(t - 0.01, lower))).toBeLessThan(0.032)
    }
  }
})

it('aims a pump or reel-stop flash at the actual column center on both cabinet shapes', () => {
  for (const [board, rail] of [[650, 596], [370, 352]]) {
    for (let i = 0; i < 7; i++) {
      const x = railFocus(i, board, rail)
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(1)
      expect((board - rail) / 2 + rail * x).toBeCloseTo((i + 0.5) * board / 7)
    }
  }
})

it('keeps the original pulse cadence for five crests and settles every cell', () => {
  expect(wave(0.2, 0, 0)).toBeGreaterThan(0.9)
  expect(wave(0.2, 3, 0)).toBe(0)
  expect(wave(1.1, 0, 0)).toBeGreaterThan(0.5)
  expect(wave(1.1, 6, 2)).toBeGreaterThan(0.9)
  expect(wave(3.6, 0, 0)).toBeGreaterThan(0.75)
  expect(wave(4.5, 6, 2)).toBeGreaterThan(0.75)
  for (let i = 0; i < 7; i++)
    for (let row = 0; row < 3; row++) expect(wave(introDuration, i, row)).toBe(0)
})

it('lights JUICE then RUSH with a dark gap between the recorded words', () => {
  const sweep = (s: number) => [titleSweep(s, 0), titleSweep(s, 1)]
  expect(sweep(0)).toEqual([0, 0])
  expect(sweep(0.34)).toEqual([0.5, 0])
  expect(sweep(1.1)).toEqual([0, 0])
  expect(sweep(1.36)).toEqual([0, 0.5])
  expect(sweep(2.256)).toEqual([0, 0])
})
