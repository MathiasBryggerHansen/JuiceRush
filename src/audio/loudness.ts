// The later recordings mostly sit around 0.07–0.13 RMS before mixing.
// Follow peaks within each cue, with extra weight for louder mixes.
export function musicLoudness(samples: Float32Array, gain: number) {
  let power = 0
  for (let i = 0; i < samples.length; i++) power += samples[i] ** 2
  const rms = Math.sqrt(power / samples.length)
  const relative = Math.min(1, Math.max(0, (rms / gain - 0.07) / 0.06))
  const absolute = Math.min(1, Math.max(0, (rms - 0.02) / 0.08))
  return 0.75 * relative + 0.25 * absolute
}
