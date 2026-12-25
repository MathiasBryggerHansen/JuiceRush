import { slot, type Transfer, type Wheel } from '../engine/game'

// Same timebase as the Pump Studio take. The engine already committed the
// transaction. This timeline never changes a wheel or charges the player.
export function planPump(wheel: Wheel, moves: Transfer[], beat: number, palette: string[], variant: number) {
  const rows = moves.map(({ row, fruit, gained }) => {
    const from = wheel.tiers[slot(wheel, row)]
    return { row, fruit, from, to: from + gained, color: palette[fruit] }
  })
  const peak = Math.max(...rows.map((r) => r.to))
  const cue = 1.85
  const hits = rows.map(({ from, to }, i) =>
    Array.from({ length: to - from }, (_, n) => {
      const order = n % 2 === 0 ? i : rows.length - 1 - i
      return 4.18 + 0.1 * (peak - 1) + n * 3 * beat + order * beat * 0.69
    }),
  )
  const finish = Math.max(...hits.flat())
  const drain = finish + 1.5 + 0.06 * peak
  const centers = [0, 1, 2].map((i) => 931 + 277 * (i - (rows.length - 1) / 2))
  const saved = moves.reduce((sum, m) => sum + m.saved, 0)
  return {
    saved,
    wheel: moves[0].wheel,
    rows,
    hits,
    peak,
    finish,
    drain,
    cue,
    beat,
    centers,
    variant,
    duration: drain + 1.08,
  }
}
export type PumpPlan = ReturnType<typeof planPump>
