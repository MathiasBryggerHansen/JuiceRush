import { expect, it } from 'vitest'
import { createRun, matchPowers, spin, toggleLine } from '../engine/game'
import { planWins } from './chain'
import { winTiming } from './winTiming'
import { royalDisplay, royalPose, winScenes } from './powerScene'

it.each([0.49, 0.89, 3.57])('returns the berry to rest without a jump after %is', duration => {
  for (const time of [0, duration]) {
    const pose = royalPose(time, duration)
    expect(pose.scale).toBe(1)
    expect(pose.y).toBeCloseTo(0)
    expect(pose.strength).toBe(0)
  }
  expect(royalPose(duration / 2, duration).strength).toBe(1)
})

it.each([72, 320])('keeps the crown just above the moving fruit in a %ipx display', h => {
  for (let frame = 0; frame <= 100; frame++) {
    const p = frame / 100
    const focus = Math.min(1, p * 3, (1 - p) * 8)
    const { diameter, y, width, rim } = royalDisplay(h, h * (0.5 + 0.22 * Math.sin(p * 8)), h * 0.62, focus, p)
    expect(diameter).toBeGreaterThan(h * 0.4)
    expect(rim - width * 2 / 3).toBeGreaterThan(0)
    expect(y + diameter * 0.67).toBeLessThan(h)
    expect((y - rim) / diameter).toBeGreaterThan(0.68)
    expect((y - rim) / diameter).toBeLessThan(0.73)
  }
})

function spinWith(seed: number, upgraded: number[]) {
  const g = createRun(seed)
  for (let i = 0; i < 3; i++) spin(g)
  toggleLine(g, 3)
  toggleLine(g, 4)
  for (const w of g.wheels) w.tiers = w.strip.map((f) => (upgraded.includes(f) ? (f === 3 ? 4 : 3) : 0))
  const { lead, matches } = planWins(spin(g)!)
  const h = lead!
  const sources = matchPowers(g, h)
  const beat = 60 / 134.5
  const timing = winTiming(matches, h, beat, {
    zest: !!sources.lemon,
    orange: upgraded.includes(1),
    royal: !!sources.berry,
    royalTier: sources.berry ? 3 : undefined,
    wild: !!h.wilds?.length,
  })
  const before = structuredClone(g)
  const scenes = winScenes(g, h, sources, timing, beat)
  expect(g).toEqual(before)
  for (const [i, s] of scenes.entries()) {
    expect(s.duration).toBeGreaterThan(0)
    expect(s.start).toBeGreaterThanOrEqual(0)
    expect(s.start + s.duration).toBeLessThanOrEqual(timing.awards[0].end)
    if (i) expect(s.start).toBeCloseTo(scenes[i - 1].start + scenes[i - 1].duration)
  }
  return scenes
}

it('keeps ordinary matches free of power scenes', () => {
  expect(spinWith(48, [])).toEqual([])
})

it('plays the booster before the upgraded lemon and resolves on the winning line', () => {
  const scenes = spinWith(48, [0, 1])
  expect(scenes.map((s) => s.kind)).toEqual(['concentrate', 'zest'])
  expect(scenes[0].figure).toBe('+30%')
  expect(scenes[1].figure).toBe('×3.6')
  expect(scenes[1].origin).toMatchObject({ wheel: 3, row: 1 })
  expect(scenes[1].cells).toHaveLength(4)
})

it('selects the right copy and a real neighboring Royal source', () => {
  expect(spinWith(427, [3])[0]).toMatchObject({ kind: 'wild', target: 1, origin: { wheel: 3 } })
  expect(spinWith(48, [5])[0]).toMatchObject({ kind: 'royal', figure: '×2', origin: { wheel: 5, row: 2 } })
  const combo = spinWith(48, [0, 5])
  expect(combo).toHaveLength(1)
  expect(combo[0]).toMatchObject({ kind: 'royal', figure: '×2', target: 0, fortune: { zest: 3 } })
  expect(combo[0].fortune!.entry).toBeGreaterThan(0)
})
