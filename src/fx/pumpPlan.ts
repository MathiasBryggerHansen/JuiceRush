import { slot, type Transfer, type Wheel } from '../engine/game'
import type { bonusTiming } from '../audio/timing'

// Same timebase as the Pump Studio take. The engine already committed the
// transaction. This timeline never changes a wheel or charges the player.
export function planPump(
  wheel: Wheel,
  moves: Transfer[],
  beat: number,
  bonus: ReturnType<typeof bonusTiming>,
  palette: string[],
  variant: number,
) {
  const rows = moves.map(({ row, fruit, gained }) => {
    const from = wheel.tiers[slot(wheel, row)]
    return { row, fruit, from, to: from + gained, color: palette[fruit] }
  })
  const peak = Math.max(...rows.map((r) => r.to))
  const cue = 1.85
  const hits = rows.map(({ from, to }, i) =>
    Array.from({ length: to - from }, (_, n) => {
      const order = n % 2 === 0 ? i : rows.length - 1 - i
      return 4.18 + 0.1 * (peak - 1) + (n * 3 + order) * beat
    }),
  )
  const finish = Math.max(...hits.flat())
  // The final upgrade starts the bonus cue. Leave the last two and a half
  // beats for the fruit to return and the glass to empty before the loop.
  const duration = finish + bonus.firstBeat + bonus.handoff * bonus.beat
  const drain = duration - 2.5 * bonus.beat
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
    bonus,
    centers,
    variant,
    duration,
  }
}
export type PumpPlan = ReturnType<typeof planPump>
