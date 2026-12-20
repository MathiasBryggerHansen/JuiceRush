import { install } from '../src/engine/modules'
import { createRun, decline, RULES, spin, spinLevel, sum } from '../src/engine/game'
import { chooseCard, levelLength, taskReward, typicalWin } from '../src/engine/levels'
import { planChallenge, prepareTicket } from './player'

// Each worker has its own rules. Replay identical seeds and card indices for every rate.
const growth = RULES.taskGrowth
export function study(seed: number, smart: boolean, rate: string, levels: number) {
  // A single growth rate reproduces the older linear rules, including repricing.
  const linear = !rate.includes('/')
  RULES.taskGrowth = linear ? Number(rate) : growth
  const [ordinary, match] = linear ? [0, 0] : rate.split('/').map(Number)
  RULES.taskPercent = ordinary
  RULES.matchPercent = match
  const g = createRun(seed)
  const rows = []
  for (let level = 1; level <= levels; level++) {
    let bill = 0, rewards = 0, tasks = 0, overflows = 0
    const wins: number[] = [], regular: number[] = [], matches: number[] = []
    while (g.levelSpins < levelLength && prepareTicket(g, smart)) {
      const typical = typicalWin(g.taskHistory)
      const result = spin(g)!
      if (!result.free) wins.push(g.taskHistory.at(-1)!)
      bill += result.coinCost!
      for (const t of result.completed) {
        tasks++
        rewards += t.reward + sum(t.bonus!)
        // Compare the frozen prize to the player's typical win when it is paid.
        if (typical >= 1000) (t.kind === 'match' ? matches : regular).push(100 * t.reward / typical)
      }
      if (!result.offer) continue
      if (result.offer.overflow) overflows++
      const { lines, locks, percent } = planChallenge(g, result.offer)
      if (!percent && !result.offer.overflow) decline(g)
      else {
        g.lines = lines
        g.locks = locks
        if (!spin(g, percent || undefined)?.gamble) throw Error('Unresolved challenge')
      }
    }
    const cleared = g.levelSpins === levelLength
    rows.push({ level, bill, rewards, tasks, cleared, wins, regular, matches, overflows })
    if (!cleared) break
    if (level < levels) {
      const reel = Math.max(0,g.wheels.findIndex(w=>!w.module))
      if (!spinLevel(g,0) || !install(g,reel,g.levelRoll!.options[0],5) || !chooseCard(g,0)) throw Error('Missing level card')
    }
    if (linear && level < levels) for (const t of g.tasks) t.reward = taskReward(t, g)
  }
  return rows
}
