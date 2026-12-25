import type { Hit } from '../engine/game'
import { bonusBeats } from '../audio/timing'

type Powers = { wild: boolean; orange: boolean; zest: boolean; royal: boolean; royalTier?: number }
type Transition = { handoff: number; backingBeat: number; firstBeat?: number; accents?: number[][] }

export function royalBeats(tier = 1) {
  return tier >= 5 ? 8 : tier >= 3 ? 4 : 2
}

// Keep the first payout and the end of the phrase fixed. A reply may pick
// up a strong syncopation before its slot, but never crowd its neighbors.
function replyTime(target: number, beat: number, grid?: Transition) {
  if (!grid?.accents || target >= grid.handoff * beat) return target
  let best = target,
    score = 0.38
  for (const [time, strength] of grid.accents) {
    const at = time - (grid.firstBeat ?? 0)
    const delta = (at - target) / beat
    if (delta < -0.5 || delta > 0.08) continue
    const rank = strength - Math.abs(delta) * 0.6
    if (rank > score) {
      best = at
      score = rank
    }
  }
  return best
}

// Relative to the reveal. Work in beats until the final conversion so a slow
// frame or an impact effect never pushes the next award off its downbeat.
export function winTiming(
  matches: Hit[],
  lead: Hit | undefined,
  beat: number,
  powers: Powers,
  transition?: Transition,
) {
  const handoff = transition?.handoff ?? bonusBeats
  const seconds = (beats: number) =>
    Math.min(handoff, beats) * beat + Math.max(0, beats - handoff) * (transition?.backingBeat ?? beat)
  const { wild, orange, zest, royal } = powers
  // Each power has room to resolve. Royal can catch the final Zest stroke.
  const powerBeats =
    (wild ? 2 : 0) + (orange ? 2 : 0) + (zest ? (royal ? 1 : 2) : 0) + (royal ? royalBeats(powers.royalTier) : 0)
  const length = lead?.length ?? 0
  const replies = matches.filter((h) => h !== lead && h.paid > 0 && !h.blocked).length
  const simple = length === 3 && !powerBeats && !replies
  const minimum = (length > 4 ? 2 : 1) + powerBeats
  // Resolve on a strong beat, with a shorter answer for a single triple.
  const impactBeat = simple ? 1 : Math.ceil(minimum / 2) * 2
  const run = impactBeat - powerBeats
  const notes = Array.from({ length }, (_, i) => seconds(Math.round((i * run * 4) / length) / 4))
  const concentrateBeat = run + (wild ? 2 : 0)
  const surgeBeat = concentrateBeat + (orange ? 2 : 0)
  const powerStart = seconds(run)
  const concentrateAt = seconds(concentrateBeat)
  const surgeAt = seconds(surgeBeat)
  const royalDelay = zest && royal ? seconds(surgeBeat + 1) - surgeAt : 0

  // Keep the remaining awards legible. If the sting has room left, let the
  // main amount breathe. Longer sequences continue over the backing track.
  const hold = !replies ? (simple ? 2 : 3) : Math.min(3, Math.max(2, handoff - impactBeat - replies * 2))
  let cursor = 0
  const awards = matches.map((hit) => {
    const begin = cursor
    const impact = begin + (hit === lead ? impactBeat : 0)
    cursor = impact + (hit === lead ? hold : 2)
    return {
      hit,
      begin: seconds(begin),
      impact: seconds(impact),
      end: seconds(cursor),
      transfer: seconds(impact + 1),
    }
  })
  for (let i = 1; i < awards.length; i++) {
    const award = awards[i]
    if (award.hit.blocked || award.hit.paid <= 0) continue
    const accent = replyTime(award.impact, beat, transition)
    const shift = accent - award.impact
    award.impact = award.begin = awards[i - 1].end = accent
    award.transfer += shift
  }
  return {
    awards,
    notes,
    powerStart,
    concentrateAt,
    surgeAt,
    royalDelay,
    wildAt: seconds(run + 0.5),
    jetAt: seconds(concentrateBeat + 1),
  }
}

export type WinTiming = ReturnType<typeof winTiming>
