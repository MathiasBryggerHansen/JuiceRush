import { concentrate, LINES, type Cell, type Game, type Hit, type matchPowers } from '../engine/game'
import type { WinTiming } from './winTiming'

export type Power = 'zest' | 'concentrate' | 'basket' | 'wild' | 'flavor' | 'royal'
export const powers: Power[] = ['zest', 'concentrate', 'basket', 'wild', 'flavor', 'royal']

// Use the original reel symbol for the entire cue. Enter and leave at rest.
export function royalPose(time: number, duration: number) {
  const edge = Math.min(1, Math.max(0, Math.min(time, duration - time) / 0.16))
  const strength = edge * edge * (3 - 2 * edge)
  const wave = time * Math.PI * 2
  return {
    strength,
    y: -strength * (0.012 + 0.021 * Math.sin(wave)),
    scale: 1 + strength * (0.025 + 0.018 * Math.cos(wave)),
  }
}

// Fit the orb and its crown together, including the shallow phone displays.
export function royalDisplay(h: number, desiredY: number, size: number, focus: number, phase: number) {
  const gap = 0.045 + 0.014 * Math.sin(phase * 16)
  const crown = 1.2 * focus
  const diameter = Math.min(size, h * 0.92 / (1.34 + gap + crown * 2 / 3))
  const lift = diameter * (0.66 + gap)
  const width = diameter * crown
  const y = Math.max(0.04 * h + lift + width * 2 / 3, Math.min(h * 0.96 - diameter * 0.67, desiredY))
  return { y, diameter, width, rim: y - lift }
}

export interface PowerScene {
  kind: Power
  origin: Cell
  target: number
  figure: string
  contents: number[]
  cells: (Cell & { fruit: number })[]
  roots?: (Cell & { cells: (Cell & { fruit: number })[] })[]
  tier: number
  fortune?: { entry: number; impact: number; zest?: number }
}

export function winScenes(
  game: Game,
  hit: Hit,
  sources: ReturnType<typeof matchPowers>,
  timing: WinTiming,
  beat: number,
) {
  const { lemon, berry, zest, royal } = sources
  const { powerStart, concentrateAt, surgeAt, royalDelay } = timing
  const slots: { kind: Power; origin: Cell; figure: string; at: number; target: number }[] = []
  const cell = (wheel: number) => ({ wheel, row: LINES[hit.line][wheel] })
  const wild = hit.wilds?.[0]
  if (wild !== undefined)
    slots.push({ kind: 'wild', origin: cell(wild), at: powerStart, figure: '', target: hit.fruit })
  for (const to of [lemon, berry]) {
    const from = to && concentrate(game, to.wheel, to.row)
    if (!from) continue
    slots.push({
      kind: 'concentrate',
      origin: from,
      at: concentrateAt,
      figure: '+' + from.percent + '%',
      target: to === lemon ? 0 : 5,
    })
    break
  }
  if (lemon && !berry)
    slots.push({ kind: 'zest', origin: lemon, at: surgeAt, figure: '×' + zest, target: hit.fruit })
  if (berry) slots.push({ kind: 'royal', origin: berry, at: surgeAt, figure: '×' + royal, target: hit.fruit })
  // Borrow the pickup from the run and part of the final hold. Never move a payout.
  const cells = Array.from({ length: hit.length }, (_, i) => ({ ...cell(hit.start + i), fruit: hit.fruit }))
  const award = timing.awards[0]
  return slots.map(({ at, ...scene }, i) => {
    const start = i === 0 && scene.kind !== 'royal' ? Math.max(0, at - beat) : at
    const end = slots[i + 1]?.at ?? Math.min(award.end, award.impact + 0.85 * beat)
    const duration = end - start
    const fortune =
      scene.kind === 'royal'
        ? {
            entry: (surgeAt + royalDelay - start) / duration,
            impact: (award.impact - start) / duration,
            zest: lemon ? zest : undefined,
          }
        : undefined
    return { ...scene, cells, contents: [], start, duration, fortune }
  })
}
