import { boost } from './effects'
import {
  FRUITS, LINES, MAX_TIER, WILD_ORDER, activeSymbol, lineHits, overflowRisks, slot,
  completionBonus, counts, regularCollection, spinBalances, stakeAmount,
  type Game, type Wheel,
} from './game'
import { triggerRates } from './legendary'
import { levelLength, rulesFor } from './levels'
import { fruitTier, stopsFor } from './modules'

// A line can pay at most twice. Store its longest paid length per fruit in six
// three-bit fields, so repeated matches on crossing lines get just one roll.
function lineTable(g: Game, line: number, stops: number[][]) {
  const rows = LINES[line]
  const hasWild = boost(g, 3) || g.wheels.some(w => w.module === 'wild' ||
    w.strip.some((f, k) => f === 3 && fruitTier(w, k) > 0))
  const blank: Wheel = { strip: [-1], stop: 0, tiers: [0], cooldown: false }
  const columns = g.wheels.map((wheel, i) => {
    const symbols = [{ wheel: blank, mask: 0, berries: false }]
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
      const key = [mask, hasWild && fruit === 0 ? tier : 0, ...berries].join()
      if (!bySymbol.has(key)) {
        bySymbol.set(key, symbols.length)
        symbols.push({ wheel: w, mask, berries: berries.some(Boolean) })
      }
      return bySymbol.get(key)!
    })
    return { symbols, ids }
  })

  const board = { ...g, wheels: [...g.wheels] }
  const layers = columns.map(() => [] as number[][])
  const seen = Array.from({ length: 8 }, () => new Map<number, number>())
  const shared = columns.map(() => new Map<string, number>())
  function visit(path: number[]): number {
    const i = path.length
    // Discard cells that can no longer be part of any compatible triple.
    // Future reels are unknown, so retain every viable trailing run.
    let keep = 0
    for (let start = 0; start < Math.min(i, 5); start++) {
      let mask = 63
      for (let j = start; j < Math.min(start + 3, i); j++) mask &= columns[j].symbols[path[j]].mask
      if (mask) keep |= 7 << start
    }
    let key = 0
    for (let j = 0; j < i; j++) {
      const neighbor = ((keep << 1) | (keep >> 1)) & (1 << j)
      const canBoost = columns[j].symbols[path[j]].berries && (neighbor || (j === i - 1 && i < 7))
      if (!(keep & (1 << j)) && !canBoost) path[j] = 0
      key = key * 32 + path[j]
    }
    const cached = seen[i].get(key)
    if (cached !== undefined) return cached
    if (i === 7) {
      if (!keep) return 0
      for (let j = 0; j < i; j++) board.wheels[j] = columns[j].symbols[path[j]].wheel
      let code = 0
      for (const h of lineHits(board, line)) {
        const shift = h.fruit * 3
        const old = (code >> shift) & 7
        if (!h.blocked && h.length > old) code += (h.length - old) << shift
      }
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
  const collected = regularCollection(g)
  const visible = counts(g)
  const amounts = bank.map((n, f) => n + collected[f])
  const matches: { f: number; goal: number; bonus: number[] }[] = []
  for (const t of g.tasks) {
    const f = t.fruit
    const bonus = completionBonus(bank, f, rulesFor(g).taskBonus)
    bonus[f] = t.reward
    if (t.kind === 'match') matches.push({ f, goal: t.goal, bonus })
    else if ((t.kind === 'include' ? visible[f] : t.progress + collected[f]) >= t.goal)
      bonus.forEach((v, i) => amounts[i] += v)
  }
  const eligible = amounts.map(n => !!stakeAmount(n))
  if (eligible.every(Boolean)) return
  return (fruit: number, lengths: number[]) => eligible[fruit] ||
    matches.some(({ f, goal, bonus }) => lengths[f] >= goal && stakeAmount(amounts[fruit] + bonus[fruit]))
}

export function spinOdds(g: Game) {
  const { risks, chance } = overflowRisks(g)
  if (g.lines.length !== 3 || g.freeSpins || chance === 1 || g.levelSpins >= levelLength ||
    g.wager || g.last?.offer?.overflow) return 0
  const eligible = availableStakes(g)
  const lengths = FRUITS.map(() => 0)
  const rates = FRUITS.map((_, f) => triggerRates(f, risks).rates)
  const stops = g.wheels.map((w, i) => g.locks.includes(i) ? [w.stop] : stopsFor(w))
  const [a, b, c] = g.lines.map(l => lineTable(g, l, stops))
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
            const length = Math.max((x[j] >> shift) & 7, (y[j] >> shift) & 7, (z[j] >> shift) & 7)
            if (eligible) lengths[f] = length
            else if (length) miss *= 1 - rates[f][length - 3] / 100
          }
          if (!eligible) sum += count * (1 - miss)
          else {
            // makeOffer resolves ties by descending fruit id. A roll with no
            // stake still consumes the opportunity for later fruit.
            for (let len = 7; len >= 3; len--) {
              for (let f = 5; f >= 0; f--) {
                if (lengths[f] !== len) continue
                const p = rates[f][len - 3] / 100
                if (eligible(f, lengths)) sum += count * miss * p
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
