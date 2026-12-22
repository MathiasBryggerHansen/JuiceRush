import { victoryBeat } from '../audio/timing'
import { heartbeat } from './marquee'

// Keep the four-bar swell rolling across spins. A slower cycle varies
// the height of successive crests without moving the hits off the beat.
export function glitchFrame(level: number, elapsedBeats: number, beat = elapsedBeats, loudness?: number) {
  const tier = Math.min(9, level - 4)
  const height = 0.8 + 0.2 * Math.cos((elapsedBeats - 8) * Math.PI / 21)
  const swell = height * Math.sin(elapsedBeats * Math.PI / 16) ** 2
  const hit = heartbeat(beat * victoryBeat)
  const rhythm = 0.1 + 0.4 * swell + (0.15 + 0.85 * swell) * hit
  // Let loud offbeats break through. Keep the original rhythm without audio.
  const strength = loudness === undefined ? rhythm
    : rhythm * (0.3 + 0.5 * loudness) + loudness * (0.25 + 0.25 * swell)
  return {
    // Shuffle the slices even when the same short spin cue repeats.
    phase: Math.floor(beat * 4) + 11 * Math.floor(elapsedBeats / 2),
    slices: Math.round(tier * 3 * strength),
    shift: tier * 0.007 * (0.2 + strength),
    opacity: (0.18 + tier * 0.045) * strength,
  }
}
