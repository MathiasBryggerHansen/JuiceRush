import type { Game, Wheel } from './game'
import { collectionFruits } from './collection'
import { LINES } from './lines'
import { investment, levelOf, levelAllowance, pending, RULES, ticketUnits, upgradeSteps } from './levels'

export const rarities = ['Uncommon', 'Rare', 'Epic', 'Legendary']
export function stakesFor(g: Game) {
  // Keep the original stake schedule for legacy paid upgrade rolls.
  const first = Math.round(ticketUnits(levelOf(g)) * 30 / 21)
  return [0, first, 3 * first, 9 * first, 27 * first]
}
export const startingCoins = (hard = false) => levelAllowance(1, hard)
export const modules = {
  golden: [0, 'Golden Reel', 'Double coin wins through this reel.'],
  ride: [0, 'Free Ride', 'Save one seventh of the base ticket and all surcharges here.'],
  juicer: [0, 'Juicer', 'Drain converts the full paid price of upgrades here into coins.'],
  harvest: [0, 'Double Harvest', 'Double regular juice and Collect progress here, baskets included.'],
  watch: [0, 'Pocket Watch', 'Lock here to pause the countdown on all tasks.'],
  citrus: [0, 'Cross Pollination', 'Oranges here reach every row on this reel and both adjacent reels.'],
  lemonade: [0, 'Lemonade', 'Zest here works on straight lines too.'],
  rain: [0, 'Rain Check', 'If no win passes here recover half the base ticket on paid spins.'],
  kiwi: [0, 'Fresh Squeeze', 'Lock here to add 4 juice to the tank of each live fruit here.'],
  preserve: [1, 'Preservation', 'Dry fruit keeps its tier. Pump restores it for a Tier 1 price.'],
  overclock: [1, 'Overclock', 'Each power here gains one tier, up to Tier 5. Stacks with The Orchard.'],
  symbiosis: [1, 'Symbiosis', 'Each Pump here grows a matching fruit elsewhere by one tier.'],
  piggy: [1, 'Piggy Bank', 'Bank 10% of wins here as credit toward your next level stake.'],
  roots: [1, 'Root Network', 'Kiwi Flavor here reaches all three rows on adjacent reels.'],
  court: [1, 'Royal Court', 'Blueberries here enhance all nearby rows, including diagonals two rows away.'],
  master: [1, 'Taskmaster', 'Tasks for live fruit showing here before a spin always give a boost.'],
  phoenix: [1, 'Phoenix', 'Each win through here revives a dry fruit on this strip at Tier 1.'],
  cherry: [1, 'Wild Orchard', 'Every live Cherry on this reel can copy all other fruit.'],
  anchor: [2, 'Anchor', 'Lock this reel on consecutive spins without a cooldown.'],
  mutation: [2, 'Mutation', 'Turn every Lemon here into your chosen fruit while installed.'],
  amplify: [2, 'Amplifier', 'Matches through here pay as one fruit longer, up to seven.'],
  growth: [2, 'Compound Interest', 'Every third regular spin grows one live fruit here by a tier.'],
  echo: [2, 'Echo', 'Repeat coin wins through here on the next regular spin.'],
  wild: [2, 'Firebird', 'Dry positions here act as fully wild Cherries for matches only.'],
  boost: [2, 'Supercharger', 'Double Kiwi income, Zest and Royal Fortune bonuses originating here.'],
  press: [2, 'Black Market', 'Sell fruit here at triple the normal Drain price.'],
  magnet: [2, 'Magnet', 'When possible, every roll here shows your chosen live fruit.'],
  wholesale: [3, 'Wholesale', 'Pump raises all live copies on this strip to at least the purchased tier.'],
  midas: [3, 'Midas Touch', 'Each paid match through here grows a real fruit in that match by one tier.'],
  orchard: [
    3,
    'The Orchard',
    'All fruit of your chosen type use at least the strongest live power tier of that type on this strip.',
  ],
  fountain: [3, 'Fountain', 'Collect every live fruit on this entire strip once more per regular spin.'],
  jackpot: [3, 'Jackpot', 'Five times the coins for wins through this reel.'],
  immortality: [3, 'Immortality', 'Sell upgrades here once per purchase without drying the fruit.'],
  valve: [
    3,
    'Pressure Valve',
    'Fruit showing here halve their Overflow risk and keep the full Legendary bonus.',
  ],
  fusion: [3, 'Fusion', 'Every live fruit here also contributes a full basket on regular collections.'],
  royal: [3, 'Crown Jewels', 'Live Blueberries here use maximum Royal Fortune, even when fresh.'],
} as const
export type Module = keyof typeof modules
export const moduleIds = Object.keys(modules) as Module[]
// Retain the old IDs for receipts and save migration only.
const retired: Module[] = ['juicer', 'preserve', 'piggy', 'phoenix', 'wild', 'press', 'immortality']
export const activeModules = moduleIds.filter(id => !retired.includes(id))
export const needsFruit = (m: Module) => ['orchard', 'magnet', 'mutation'].includes(m)
export interface LevelRoll {
  coinBoosts?: number
  stake: number
  credit: number
  count: number
  rank: number
  options: Module[]
  installed?: number
}

export function fruitTier(w: Wheel, k: number) {
  const f = w.strip[k]
  if ((w.module === 'cherry' && f === 3) || (w.module === 'royal' && f === 5)) return 5
  const tier = Math.max(w.tiers[k], w.aura?.[f] ?? 0)
  return Math.min(5, tier + Number(w.module === 'overclock'))
}

export function syncOrchard(g: Game) {
  const tree = g.wheels.find((w) => w.module === 'orchard')
  for (const w of g.wheels) delete w.aura
  if (!tree) return
  const f = tree.focus!
  const tier = Math.max(...tree.strip.map((id, k) => (id === f && !tree.dry?.[k] ? tree.tiers[k] : 0)))
  for (const w of g.wheels) w.aura = RULES.strip.map((_, i) => (i === f ? tier : 0))
}

// Both exact odds calculators and the physical spin sample the same stops.
export function stopsFor(w: Wheel) {
  const all = w.strip.map((_, i) => i)
  if (w.module !== 'magnet') return all
  const valid = all.filter((s) =>
    [0, 1, 2].some((r) => {
      const k = (s + r) % all.length
      return w.strip[k] === w.focus && !w.dry?.[k]
    }),
  )
  return valid.length ? valid : all
}

export const levelFruit = (g: Game) => (Math.imul(g.seed ^ (g.cards.length + 1), 2654435761) >>> 8) % 6
export function thresholdsFor(g: Game, stake = 0, prices?: number[], boosts = prices ? 0 : investment(g).boosts) {
  const base = [7, 6, 6, 5, 5, 4][levelFruit(g)]
  const reduction = prices ? prices.indexOf(stake) : upgradeSteps(g)
  // Zero thresholds promote the minimum roll and give lower rarities zero probability.
  const legendaryDiscount = Number(boosts >= 2) + Number(boosts >= 4) + Number(boosts >= 5)
  return [0, boosts >= 1 ? 0 : Math.max(1, base - reduction),
    boosts >= 3 ? 0 : base + 2 - reduction, base + 5 - reduction - legendaryDiscount]
}
export const stakePrice = (g: Game, stake: number) => Math.max(0, stake - (g.credit ?? 0))

export function levelOdds(g: Game, stake = 0) {
  const fruit = levelFruit(g)
  let dist = [1]
  g.wheels.forEach((w, i) => {
    const stops = g.locks.includes(i) ? [w.stop] : stopsFor(w)
    const next = Array<number>(dist.length + 3).fill(0)
    for (const stop of stops) {
      let count = 0
      for (const l of g.lines) {
        const k = (stop + LINES[l][i]) % w.strip.length
        if (!w.dry?.[k] && collectionFruits(w.strip[k], fruitTier(w, k)).includes(fruit)) count++
      }
      dist.forEach((p, n) => (next[n + count] += p / stops.length))
    }
    dist = next
  })
  const goals = thresholdsFor(g, stake)
  return goals.map((min, i) => dist.slice(min, goals[i + 1]).reduce((a, b) => a + b, 0))
}

export function drawModules(g: Game, rank: number, draw: (n: number) => number) {
  const pool = activeModules.filter((id) => !g.wheels.some((w) => w.module === id))
  return [rank, rank, Math.max(0, rank - 1)].map((r) => {
    let choices = pool.filter((id) => modules[id][0] === r)
    if (!choices.length) choices = pool.filter((id) => modules[id][0] === r + 1)
    if (!choices.length) choices = pool
    const id = choices[draw(choices.length)]
    pool.splice(pool.indexOf(id), 1)
    return id
  })
}
export function install(g: Game, index: number, id: Module, focus?: number) {
  const roll = g.levelRoll
  const w = g.wheels[index]
  if (!w || !pending(g) || !roll || roll.installed !== undefined || !roll.options.includes(id)) return false
  if (g.wheels.some((v) => !v.module) && w.module) return false
  if (needsFruit(id) && (!Number.isInteger(focus) || focus! < Number(id === 'mutation') || focus! > 5))
    return false
  if (w.original) {
    w.strip = w.original
    delete w.original
  }
  if (id === 'mutation') {
    w.original = w.strip
    w.strip = w.strip.map((f) => f || focus!)
  }
  delete w.focus
  if (needsFruit(id)) w.focus = focus
  w.module = id
  if (id === 'anchor') w.cooldown = false
  roll.installed = index
  syncOrchard(g)
  return true
}
