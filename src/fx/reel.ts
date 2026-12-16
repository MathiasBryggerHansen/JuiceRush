export const kick = 0.056
export const settle = 0.136
export const ramp = 0.22
export const slotsPerSecond = 21

// Double the full time to rest, keeping the spring return short and snappy.
export function reelMotion(i: number, offset: number, length: number, suspense: number) {
  const land = 2 * (0.69 + i * 0.156 + suspense + kick + settle)
  const duration = land - kick - settle
  // Cruise for most of the spin. Add whole turns so later wheels keep up.
  const turns = Math.round(((duration - ramp) * slotsPerSecond - offset) / length)
  const distance = turns * length + offset
  const edge = ramp / duration
  const ease = (t: number) => {
    const x = Math.min(t, 1 - t)
    const d = (x < edge ? (x * x) / (2 * edge) : x - edge / 2) / (1 - edge)
    return t < 0.5 ? d : 1 - d
  }
  return { land, duration, distance, ease }
}
