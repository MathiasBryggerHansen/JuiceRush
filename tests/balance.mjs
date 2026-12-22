// Repeatable playtest. No future rolls or searches over the game RNG.
import { runnerImport } from 'vite'
const {
  module: {
    createGame,
    spin,
    juiceWheel,
    lockPreview,
    coinCost,
    symbol,
    combinations,
    LINES,
    betQuote,
    press,
    affordable,
    decline,
    FRUITS,
    RULES,
  },
} = await runnerImport('./src/engine/game.ts')
const {
  module: { prepareTicket, planChallenge },
} = await runnerImport('./tests/player.ts')

const args = process.argv.slice(2)
const modes = ['--random', '--hoard', '--careful', '--compare'].filter((flag) => args.includes(flag))
const runs = Number(args.find((a) => !a.startsWith('--')) ?? 100)
const limit = Number(args.find((a) => a.startsWith('--spins='))?.slice(8) ?? 100)
if (
  args.filter((a) => a.startsWith('--spins=')).length > 1 ||
  modes.length > 1 ||
  args.filter((a) => !a.startsWith('--')).length > 1 ||
  args.some((a) => a.startsWith('--') && !modes.includes(a) && !a.startsWith('--spins=')) ||
  ![runs, limit].every((n) => Number.isSafeInteger(n) && n > 0)
) {
  throw Error('Usage: npm run balance -- [runs] [--compare|--hoard|--random|--careful] [--spins=100]')
}

// Retain the old strategies as controls. Their random choices are
// independent of game RNG and restart for each seed.
function baselineTicket(g, random, hoard) {
  press(g)
  const options = combinations.filter((lines) => affordable(g, lines))
  if (!options.length) return false
  g.lines = [...options[random(options.length)]]
  g.wheels.forEach((w, i) => {
    if (!w.cooldown && random(6) === 0) g.locks.push(i)
  })
  if (!hoard && g.locks.length === 1 && g.coins >= coinCost(g) + lockPreview(g, g.locks[0]).coinFee)
    juiceWheel(g, g.locks[0])
  return true
}

// Try each line set, holding a wheel if it adds a still-needed fruit.
// Compare the visible odds with rerolling everything.
function baselinePlan(g) {
  const { fruit, other, goal, otherGoal } = g.last.offer
  let best = { chance: 0 }
  const percent = g.last.offer.overflow ? 0 : g.last.offer.royal ? 50 : RULES.stakePercent
  const fresh = betQuote(g, percent).chance
  let same = fresh
  const original = g.lines
  for (const lines of combinations) {
    g.lines = lines
    let a = 0,
      b = 0
    for (const lock of [false, true]) {
      g.locks = []
      g.wheels.forEach((w, i) => {
        const fruits = lines.map((l) => symbol(w, LINES[l][i]))
        const x = fruits.filter((f) => f === fruit).length
        const y = fruits.filter((f) => f === other).length
        if (lock && !w.cooldown && ((a < goal && x > 0) || (b < otherGoal && y > 0))) {
          g.locks.push(i)
          a += x
          b += y
        }
      })
      const { chance } = betQuote(g, percent)
      if (lines.every((l) => original.includes(l))) same = Math.max(same, chance)
      if (chance === 1) throw Error('Guaranteed gamble')
      if (chance > best.chance) best = { chance, lines, locks: g.locks }
    }
  }
  return { ...best, fresh, same, percent }
}

function simulate(strategy) {
  const planner = strategy === 'smart' || strategy === 'careful'
  const hoard = strategy === 'hoard'
  let normal = 0,
    tasks = 0,
    pumps = 0,
    presses = 0,
    declined = 0
  let bets = 0,
    legendary = 0,
    forced = 0,
    wins = 0,
    favorable = 0,
    favorableWins = 0
  let fresh = 0,
    same = 0,
    planned = 0
  const lengths = []
  const samples = []
  for (let seed = 1; seed <= runs; seed++) {
    const g = createGame(seed)
    let state = 314159 + seed
    function random(n) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return Math.floor((state / 2 ** 32) * n)
    }
    const before = normal
    for (let turn = 1; turn <= limit; turn++) {
      g.levelSpins = 0 // Control runs stay at the opening difficulty.
      if (!(planner ? prepareTicket(g, strategy === 'smart') : baselineTicket(g, random, hoard))) break
      if (g.pours.length) pumps++
      const { offer } = spin(g)
      normal++
      if (!offer) continue
      if (!offer.overflow && !offer.royal) legendary++
      const plan = planner ? planChallenge(g, offer) : baselinePlan(g)
      if (!offer.overflow && !plan.percent) {
        decline(g)
        declined++
        continue
      }
      g.lines = [...plan.lines]
      g.locks = plan.locks
      if (!planner && !hoard && !offer.overflow && g.locks.length === 1) {
        if (juiceWheel(g, g.locks[0], plan.percent).length) pumps++
        // A newly upgraded basket can change the odds after the preview.
        plan.chance = betQuote(g, plan.percent).chance
        if (plan.chance >= 1) {
          decline(g)
          declined++
          continue
        }
      }
      const { gamble } = spin(g, plan.percent || undefined)
      bets++
      if (offer.overflow) forced++
      if (gamble.won) wins++
      if (plan.chance >= 0.75) {
        favorable++
        if (gamble.won) favorableWins++
      }
      fresh += plan.fresh
      same += plan.same
      planned += plan.chance
      if (samples.length < 8)
        samples.push({
          seed,
          turn,
          goals: offer.goal + ' ' + FRUITS[offer.fruit] + ' + ' + offer.otherGoal + ' ' + FRUITS[offer.other],
          stake: offer.overflow ? 'forced' : plan.percent + '%',
          unheld: Math.round(plan.fresh * 100),
          planned: Math.round(plan.chance * 100),
          won: gamble.won,
        })
    }
    lengths.push(normal - before)
    tasks += g.stats.completed
    presses += g.stats.presses
  }
  lengths.sort((a, b) => a - b)
  const median = (lengths[Math.floor((runs - 1) / 2)] + lengths[Math.floor(runs / 2)]) / 2
  const percent = (n, d) => (d ? ((100 * n) / d).toFixed(1) + '%' : '—')
  const survival = { strategy, normal, mean: +(normal / runs).toFixed(1), median }
  for (let n = 20; n < Math.min(limit, 120); n += 20) {
    survival[n + '+'] = percent(lengths.filter((x) => x >= n).length, runs)
  }
  survival[limit + '+'] = percent(lengths.filter((x) => x >= limit).length, runs)
  return {
    survival,
    actions: {
      strategy,
      tasks,
      tasksPer100: +((100 * tasks) / normal).toFixed(1),
      presses,
      pumps,
      legendaryPer100: +((100 * legendary) / normal).toFixed(2),
      overflows: forced,
      declined,
    },
    challenges: {
      strategy,
      bets,
      wins,
      unheld: percent(fresh, bets),
      sameLines: percent(same, bets),
      planned: percent(planned, bets),
      actual: percent(wins, bets),
      favorable,
      favorableWins,
    },
    samples,
  }
}

const strategies =
  modes[0] === '--compare' ? ['random', 'hoard', 'careful', 'smart'] : [modes[0]?.slice(2) ?? 'smart']
const results = strategies.map(simulate)
console.log(runs, 'seeds per strategy. Regular spins capped at', limit, 'per run.')
console.table(results.map((r) => r.survival))
console.table(results.map((r) => r.actions))
console.log('Played challenges only. Favorable = at least 75% planned chance.')
console.table(results.map((r) => r.challenges))
if (results.length === 1 && results[0].samples.length) console.table(results[0].samples)
