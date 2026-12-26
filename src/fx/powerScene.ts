import { concentrate, LINES, type Cell, type Game, type Hit, type matchPowers } from '../engine/game'
import type { WinTiming } from './winTiming'

export type Power = 'zest' | 'concentrate' | 'basket' | 'wild' | 'flavor' | 'royal'
export const powers: Power[] = ['zest', 'concentrate', 'basket', 'wild', 'flavor', 'royal']

// Fit both sprites in the same cell, even when a winning line runs directly above it.
export function royalPose(size: number, height: number, time: number) {
  const wave = time * Math.PI * 2
  const diameter = Math.min(size, height * 0.69) * (0.97 + 0.03 * Math.cos(wave))
  const y = diameter * (0.25 - 0.036 * Math.sin(wave))
  const gap = diameter * (0.056 + 0.018 * Math.sin(wave * 2))
  // The fresh berry's top is 38% of the sprite height above its centre.
  return { diameter, y, crownLift: 0.38 * diameter + gap, crownWidth: diameter * 0.72 }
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
