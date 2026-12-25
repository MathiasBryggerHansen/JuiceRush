import type { Game, Task } from './game'
import { taskSupply } from './collection'
import { levelLength, modifier, RULES, taskReward, taskTarget } from './levels'

// Replacements start next turn. The spin issuing them hasn't been counted yet.
function catchUp(g: Game) {
  const turn = g.levelSpins + 1
  if (g.hard || turn >= levelLength) return 0
  // The opening three free spins pause tasks. Start at its first deadline
  // (turn 7), or halfway through later levels. Expect one more every four turns.
  const first = g.cards.length ? 10 : 7
  const pace = Math.min(taskTarget(g), 1 + Math.floor((turn - first) / 4))
  return Math.max(0, pace - g.levelTasks)
}

export function newTask(g: Game, kind: Task['kind'], f: number, special: boolean): Task {
  const supply = g.supply ??= taskSupply(g)
  const stage = Math.min(1, g.cards.length / 8)
  const w = supply.wild
  let goal: number, left: number
  let objective: Task['objective']
  if (kind === 'collect') {
    const factor = [4.95, 4.9, 5.35, 5.95, 5.85, 4.85][f] + stage * 1.72
    goal = !stage && f === 1 ? 18 : Math.round(supply.juice[f] / 5 * factor)
    left = 4
  } else if (kind === 'include') {
    const count = supply.fruit[f] / 5
    const extra = Math.max(0, count - RULES.strip[f] * 1.4)
    goal = Math.round(count + [3.8, 3.6, 3.8, 3, 3, 1.8][f] + extra * .12 + (f > 2 ? stage * .95 : 0))
    left = 4
    if (f === 5 && g.cards.length >= 3 && g.cards.length <= 6) left++
  } else {
    goal = [4, w < 1 ? 3 : 4, w < 1.6 ? 3 : 4, Math.min(14, 3 + Math.round(w * 4)), 3, 3 + Math.round(2 * stage)][f]
    left = [!stage ? 5 : w >= 1 ? 3 : 4, w < 1 ? 5 : w < 2 ? 7 : 5, w < 1.6 ? 3 : 9, 10, 9, 9][f]
    if (f === 3) objective = 'cherries'
    if (f === 5) objective = 'blueberries'
  }
  // Tighten the deadline instead of asking for a longer rare streak.
  if (special) {
    if (kind === 'collect') goal = Math.round(goal * 1.1)
    else if (objective) goal = Math.round(goal * 1.25)
    else left = Math.round(left * (kind === 'match' ? .7 : .8))
  }
  left = Math.max(1, left + modifier(g, 'time'))
  if (!g.hard && g.cards.length) {
    if (kind === 'collect') goal = Math.round(goal * 0.8)
    if (kind === 'include') goal--
  }
  const help = catchUp(g)
  if (help) {
    if (kind === 'collect') goal = Math.round(goal * (1 - 0.2 * help))
    else if (kind === 'include' || objective) goal -= help
    else goal = Math.max(3, goal - help)
  }
  goal = Math.max(1, goal)
  const t: Task = { kind, fruit: f, goal, left, progress: 0, reward: 0 }
  if (objective) t.objective = objective
  if (special) t.special = true
  t.reward = taskReward(t, g)
  return t
}
