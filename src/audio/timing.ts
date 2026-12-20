// Measured four-bar phrases. Repeat one bar between hits near the end of
// each fill. The loop offsets pick up the matching chord in waiting.mp3.
export const arrangements = [
  { beat: 7.164 / 16, repeatAt: 3.887, joinBeat: 12, loopOffset: 14.383 * 5 / 8 },
  { beat: 7.254 / 16, repeatAt: 3.8652, joinBeat: 16, loopOffset: 3.649 },
  { beat: 7.255 / 16, repeatAt: 4.1155, joinBeat: 16, loopOffset: 3.651 },
  { beat: 7.286 / 16, repeatAt: 4.0663, joinBeat: 16, loopOffset: 3.671 },
  { beat: 6.988 / 16, repeatAt: 3.8241, joinBeat: 16, loopOffset: 3.517 },
]

// The light animations are authored at the opening track's tempo.
export const victoryBeat = arrangements[0].beat
export const challengeDuration = 4.6
