import { expect, it } from 'vitest'
import { beatPeriod, heartbeat, introDuration, lampRow, lampBeat, lightWave, titleSweep, wave } from './marquee'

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

it('flashes mirrored banks on all four sides and alternates the rows', () => {
  for (const turn of [0, 0.25, 0.5, 0.75]) {
    expect(lampBeat(0, turn, false)).toBeCloseTo(1)
    expect(lampBeat(0, turn, true)).toBeLessThan(0.25)
    expect(lampBeat(beatPeriod / 4, turn, true)).toBeCloseTo(1)
    expect(lampBeat(beatPeriod, turn, true)).toBeCloseTo(1)
    expect(lampBeat(0, turn + 1 / 32, false)).toBeLessThan(0.25)
    expect(lampBeat(0, turn - 1 / 32, true)).toBeCloseTo(1)
  }
})

it('keeps both lamp rows evenly spaced through corners and the closing seam', () => {
  for (const [width, height] of [[727, 412], [362, 221]]) {
    const outer = lampRow(width, height, false)
    const innerGap = lampRow(width, height, true).inset - outer.inset - outer.size
    expect(innerGap).toBeGreaterThan(0)
    expect(innerGap).toBeLessThan(outer.size * 0.15)
    for (const inner of [false, true]) {
      const { path: { point }, size, count, inset } = lampRow(width, height, inner)
      expect(size).toBeCloseTo(width * 0.01375)
      expect(inset + size / 2).toBeLessThan(width * 0.04)
      for (let i = 0; i < count; i++) {
        const a = point(i / count)
        const b = point((i + 1) / count)
        const spacing = Math.hypot(a.x - b.x, a.y - b.y)
        expect(spacing).toBeGreaterThan(size)
        expect(spacing).toBeLessThan(size * 1.15)
      }
      expect(point(0).y).toBeCloseTo(inset)
      expect(point(-0.25).x).toBeCloseTo(inset)
      expect(point(0.5).y).toBeCloseTo(height - inset)
      expect(point(0.75)).toEqual(point(-0.25))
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
