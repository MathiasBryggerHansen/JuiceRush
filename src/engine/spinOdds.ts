import { boost } from './effects'
import {
  FRUITS, LINES, MAX_TIER, WILD_ORDER, activeSymbol, lineHits, overflowRisks, slot,
  completionBonus, juiceLine, regularCollection, regularTicket, spinBalances, stakeAmount,
  cellCount, taskCells, type Task, type Game, type Wheel,
} from './game'
import { triggerRates } from './legendary'
import { levelLength, rulesFor } from './levels'
import { fruitTier, stopsFor } from './modules'

// A line can pay at most twice. Store its longest paid length per fruit in six
// three-bit fields, so repeated matches on crossing lines get just one roll.
const outcomeUnit = 2 ** 18
function lineTable(g: Game, line: number, stops: number[][], objective?: Task['objective']) {
  const rows = LINES[line]
  const hasWild = boost(g, 3) || g.wheels.some(w => w.module === 'wild' ||
    w.strip.some((f, k) => f === 3 && fruitTier(w, k) > 0))
  const blank: Wheel = { strip: [-1], stop: 0, tiers: [0], cooldown: false }
  const columns = g.wheels.map((wheel, i) => {
    const symbols = [{ wheel: blank, mask: 0, berries: false, oranges: false, zest: false }]
    const bySymbol = new Map<string, number>()
    const ids = stops[i].map((stop) => {
      const w = { ...wheel, stop }
      const row = rows[i]
      const dryWild = w.module === 'wild' && activeSymbol(w, row) < 0
      const fruit = dryWild ? 3 : activeSymbol(w, row)
      const tier = fruitTier(w, slot(w, row))
      const wild = dryWild || boost(g, 3) ? MAX_TIER : tier
      let mask = fruit < 0 ? 0 : 1 << fruit
      if (fruit === 3) for (const f of WILD_ORDER.slice(0, wild)) mask |= 1 << f
      // Adjacent upgraded Blueberries can affect which competing Wild pays.
      const berries = hasWild ? [0, 1, 2].map(r => activeSymbol(w, r) === 5 ? fruitTier(w, slot(w, r)) : 0) : []
      const oranges = hasWild ? [0, 1, 2].map(r => activeSymbol(w, r) === 1 ? fruitTier(w, slot(w, r)) : 0) : []
      const zest = hasWild && fruit === 0 && (line >= 3 || w.module === 'lemonade') ? tier : 0
      const adjacent = objective === 'blueberries' ? [0,1,2].map(r => Number(activeSymbol(w, r) === 5)) : []
      const key = [mask, hasWild ? w.tiers[slot(w, row)] : 0, Number(dryWild), ...adjacent, zest, ...berries, ...oranges].join()
      if (!bySymbol.has(key)) {
        bySymbol.set(key, symbols.length)
        symbols.push({ wheel: w, mask, berries: berries.some(Boolean), oranges: oranges.some(Boolean), zest: !!zest })
      }
      return bySymbol.get(key)!
    })
    return { symbols, ids }
  })

  const board = { ...g, wheels: [...g.wheels] }
  const layers = columns.map(() => [] as number[][])
  const seen = Array.from({ length: 8 }, () => new Map<number, number>())
  const shared = columns.map(() => new Map<string, number>())
  const near = (bits: number) => bits | (bits << 1) | (bits >> 1)
  function visit(path: number[]): number {
    const i = path.length
    // Only overlapping triples with different possible fruits can compete for a wild.
    // Unknown stops allow all fruits. A component can only shrink as stops are filled in.
    let keep = 0, contested = 0, group = 0, choices = 0
    for (let start = 0; start < 5; start++) {
      let mask = 63
      for (let j = start; j < Math.min(start + 3, i); j++) mask &= columns[j].symbols[path[j]].mask
      if (!mask) continue
      const triple = 7 << start
      keep |= triple
      if (!(group & triple)) {
        group = triple
        choices = mask
      } else {
        group |= triple
        choices |= mask
        if (choices & (choices - 1)) contested |= group
      }
    }
    if (i === 7 && !keep) return 0
    // An Orange can be two reels away via a Blueberry. Keep actual power sources
    // and their potential Oranges, merging other stops by their line symbol alone.
    const royalRange = near(contested) & 127
    let powers = (127 << i) & royalRange
    for (let j = 0; j < i; j++) {
      const s = columns[j].symbols[path[j]]
      if ((s.berries && (royalRange & (1 << j))) || (s.zest && (contested & (1 << j))))
        powers |= 1 << j
    }
    // Seven bits per reel fit in a safe integer. Bit 6 distinguishes a stop ID from a fruit mask.
    let key = 0
    for (let j = 0; j < i; j++) {
      const s = columns[j].symbols[path[j]]
      const taskRange = objective === 'blueberries' ? near(keep) : objective ? keep : 0
      const source = (taskRange | contested | powers | (s.oranges ? near(powers) : 0)) & (1 << j)
      key = key * 128 + (source ? 64 + path[j] : keep & (1 << j) ? s.mask : 0)
    }
    const cached = seen[i].get(key)
    if (cached !== undefined) return cached
    if (i === 7) {
      for (let j = 0; j < i; j++) board.wheels[j] = columns[j].symbols[path[j]].wheel
      let code = 0, cells = 0
      for (const h of lineHits(board, line)) {
        if (objective) cells |= taskCells(board, h, objective)
        const shift = h.fruit * 3
        const old = (code >> shift) & 7
        if (!h.blocked && h.length > old) code += (h.length - old) << shift
      }
      code += cells * outcomeUnit
      seen[i].set(key, code)
      return code
    }
    const next = columns[i].symbols.map((_, id) => id ? visit([...path, id]) : 0)
    // Merge prefixes with identical outcomes for every remaining stop.
    const signature = next.join()
    let state = shared[i].get(signature)
    if (state === undefined) {
      state = layers[i].length
      shared[i].set(signature, state)
      layers[i].push(columns[i].ids.map(id => next[id]))
    }
    seen[i].set(key, state)
    return state
  }
  visit([])
  return layers
}

// A successful roll can only be staked after the spin's collection and task
// rewards have been credited. Only Match rewards depend on the landed board.
function availableStakes(g: Game) {
  const bank = spinBalances(g)
  const { sources, collected } = regularTicket(g)
  const harvest = regularCollection(g)
  const amounts = bank.map((n, f) => n + harvest[f])
  const matches: { f: number; goal: number; bonus: number[]; objective?: Task["objective"] }[] = []
  for (const t of g.tasks) {
    const f = t.fruit
    const bonus = completionBonus(bank, f, rulesFor(g).taskBonus)
    bonus[f] = t.reward
    if (t.kind === 'match') matches.push({ f, goal: t.goal - (t.objective ? t.progress : 0), bonus, objective: t.objective })
    else if ((t.kind === 'include' ? sources[f].length : t.progress + collected[f]) >= t.goal)
      bonus.forEach((v, i) => amounts[i] += v)
  }
  const eligible = amounts.map(n => !!stakeAmount(n))
  if (eligible.every(Boolean)) return
  return (fruit: number, lengths: number[], cells: number) => eligible[fruit] ||
    matches.some(({ f, goal, bonus, objective }) => (objective ? cellCount(cells) : lengths[f]) >= goal && stakeAmount(amounts[fruit] + bonus[fruit]))
}

export function spinOdds(g: Game) {
  const { risks, chance } = overflowRisks(g)
  if (g.lines.length !== 3 || g.freeSpins || chance === 1 || g.levelSpins >= levelLength ||
    g.wager || g.last?.offer?.overflow) return 0
  const eligible = availableStakes(g)
  const lengths = FRUITS.map(() => 0)
  const rates = FRUITS.map((_, f) => triggerRates(f, risks).rates)
  const stops = g.wheels.map((w, i) => g.locks.includes(i) ? [w.stop] : stopsFor(w))
  const objective = eligible ? g.tasks.find(t => t.objective)?.objective : undefined
  // Evaluate the Juice Line last. It can fund a stake but never trigger one.
  const juice = juiceLine(g)
  const plays = g.lines.includes(juice)
  const [a, b, c] = [...g.lines].sort((a, b) => Number(a === juice) - Number(b === juice))
    .map(l => lineTable(g, l, stops, l === juice ? undefined : objective))
  // Advance all three lines with the SAME physical stop. Independent line
  // probabilities would double count shared cells and correlated reel stops.
  let states = new Map([[0, 1]])
  let total = 1, sum = 0
  for (let i = 0; i < 7; i++) {
    const next = new Map<number, number>()
    const n = stops[i].length
    total *= n
    for (const [key, count] of states) {
      const x = a[i][Math.floor(key / (b[i].length * c[i].length))]
      const y = b[i][Math.floor(key / c[i].length) % b[i].length]
      const z = c[i][key % c[i].length]
      for (let j = 0; j < n; j++) {
        if (i < 6) {
          const k = (x[j] * b[i+1].length + y[j]) * c[i+1].length + z[j]
          next.set(k, (next.get(k) ?? 0) + count)
        } else {
          let miss = 1
          for (let f = 0; f < 6; f++) {
            const shift = 3 * f
            const length = Math.max((x[j] >> shift) & 7, (y[j] >> shift) & 7, plays ? 0 : (z[j] >> shift) & 7)
            if (eligible) lengths[f] = length
            else if (length) miss *= 1 - rates[f][length - 3] / 100
          }
          if (!eligible) sum += count * (1 - miss)
          else {
            const cells = Math.floor(x[j] / outcomeUnit) | Math.floor(y[j] / outcomeUnit) | Math.floor(z[j] / outcomeUnit)
            // makeOffer resolves ties by descending fruit id. A roll with no
            // stake still consumes the opportunity for later fruit.
            for (let len = 7; len >= 3; len--) {
              for (let f = 5; f >= 0; f--) {
                if (lengths[f] !== len) continue
                const p = rates[f][len - 3] / 100
                if (eligible(f, lengths, cells) || (plays && ((z[j] >> (3 * f)) & 7))) sum += count * miss * p
                miss *= 1 - p
              }
            }
          }
        }
      }
    }
    states = next
  }
  return (1 - chance) * sum / total
}
