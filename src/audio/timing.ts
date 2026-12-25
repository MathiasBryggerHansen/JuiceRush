import cues from './cues.json'

type CueTiming = { bpm: number; beats?: number; firstBeat?: number; handoff?: number; accents?: number[][] }
const sheet: Record<string, CueTiming & { beat: number }> = Object.fromEntries(
  Object.entries(cues).map(([name, data]) => [name, { ...data, beat: 60 / data.bpm }]),
)
export function cueTiming(track: number, name: string) {
  return sheet[(track > 1 ? track + '/' : '') + name + '.mp3']
}

// Measured four-bar phrases. Repeat one bar between hits near the end of
// each fill. The loop offsets pick up the matching chord in waiting.mp3.
export const arrangements = [
  { beat: cueTiming(1, 'victory').beat, repeatAt: 3.887, joinBeat: 12, loopOffset: 14.383 * 5 / 8 },
  { beat: cueTiming(2, 'victory').beat, repeatAt: 3.8652, joinBeat: 16, loopOffset: 3.649 },
  { beat: cueTiming(3, 'victory').beat, repeatAt: 4.1155, joinBeat: 16, loopOffset: 3.651 },
  { beat: cueTiming(4, 'victory').beat, repeatAt: 4.0663, joinBeat: 16, loopOffset: 3.671 },
  { beat: cueTiming(5, 'victory').beat, repeatAt: 3.8241, joinBeat: 16, loopOffset: 3.517 },
]

// The light animations are authored at the opening track's tempo.
export const victoryBeat = arrangements[0].beat
export const challengeDuration = 4.6
export const bonusBeats = 10

// All offsets refer to the unmodified audio, in seconds.
export function bonusTiming(track: number) {
  const cue = cueTiming(track, 'bonus')
  return {
    beat: cue.beat,
    firstBeat: cue.firstBeat ?? 0,
    accents: cue.accents,
    handoff: cue.handoff ?? bonusBeats,
    backingBeat: cueTiming(track, 'waiting').beat,
  }
}
