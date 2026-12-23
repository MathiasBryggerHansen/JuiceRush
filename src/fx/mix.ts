import type { Pane } from './spin'

export type Screen = Exclude<Pane, 'board'>
export type Transition = 'cut' | 'surf' | 'wave' | 'swirl' | 'twin' | 'blocks' | 'lines' | 'burst' | 'split'

// Start each world with its signature, then revisit the earlier transitions.
// The schedules have different lengths from the six motion cues and pairings.
const schedules: Transition[][] = [
  ['surf', 'cut', 'swirl', 'wave', 'twin'],
  ['swirl', 'surf', 'wave', 'cut', 'twin', 'wave', 'swirl', 'cut', 'wave'],
  ['blocks', 'swirl', 'lines', 'cut', 'blocks', 'wave', 'twin'],
  ['lines', 'blocks', 'wave', 'lines', 'twin', 'cut', 'swirl', 'blocks', 'wave'],
  ['burst', 'lines', 'swirl', 'blocks', 'burst', 'twin', 'cut'],
  ['split', 'burst', 'lines', 'wave', 'split', 'blocks', 'twin', 'burst', 'cut'],
  ['burst', 'split', 'blocks', 'lines', 'twin', 'burst', 'lines', 'split', 'blocks', 'cut', 'wave'],
]
const pairs: [Screen, Screen][] = [
  ['top', 'left'],
  ['right', 'deck'],
  ['left', 'right'],
  ['top', 'deck'],
  ['left', 'deck'],
  ['top', 'right'],
]

export function mixPlan(seed: number, level: number, turn: number) {
  const schedule = schedules[level <= 3 ? 0 : level <= 5 ? 1 : Math.min(level - 4, 6)]
  // Keep the opening cue. Reverse the remaining order on alternate cycles.
  const step = turn % schedule.length
  const backwards = (seed ^ level ^ Math.floor(turn / schedule.length)) & 1
  const kind = schedule[backwards && step ? schedule.length - step : step]
  const slot = ((seed >>> 0) + level + turn) % pairs.length
  const intensity = Math.min(1, 0.18 + 0.09 * (level - 1))
  const extra = level >= 4 && kind !== 'cut' && (turn + level) % 4 < Math.min(3, Math.floor((level - 2) / 2))
  const mirrored = turn > 0 && kind !== 'cut' && (seed + turn + level) % 4 === 0
  return { kind, slot, intensity, extra, mirrored }
}
export type MixPlan = ReturnType<typeof mixPlan>

export function linkScreens(
  plan: MixPlan,
  portrait: boolean,
  protectedTargets: boolean,
  upgrade: boolean,
  special: boolean,
): Screen[] {
  if (special) return ['left', 'deck']
  const available = (s: Screen) => !(s === 'right' && protectedTargets) && !(s === 'deck' && upgrade)
  // A cut travels behind the divider between neighbouring phone displays.
  // On PC, use matching horizontal or vertical screens as a single viewport.
  let index = plan.slot
  if (plan.kind === 'cut') index = (portrait ? 0 : 2) + (plan.slot % 2)
  else if (!portrait && (plan.kind === 'surf' || plan.extra) && !upgrade && !protectedTargets)
    index = 2 + (plan.slot % 2)
  const primary = pairs[index]
  const all: Screen[] = ['top', 'left', 'right', 'deck']
  const screens = [...primary, ...all.filter((s) => !primary.includes(s))].filter(available)
  return screens.slice(0, plan.extra && screens.length === 4 ? 4 : 2)
}
