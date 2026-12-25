import { LINES, concentrate, matchPowers, type Cell, type Game, type Hit, type Result } from '../engine/game'

// The first two wheels are pickups. From the third onwards there is a
// full beat to see each new symbol before the next one settles.
export function spinLanding(rank: number, moving: number, beat: number) {
  const remaining = moving - 1 - rank
  // Half-time spacing on slower music leaves enough travel for the first reel.
  const interval = beat > 0.56 ? beat / 2 : beat
  return 3.6 - interval * (remaining > 4 ? 4 + (remaining - 4) / 2 : remaining)
}

export interface Chain {
  hit: Hit
  count: number
}

// Coin and juice payouts have different units. Rank actual net awards within
// each group, keeping receipt order on ties and leaving the saved game alone.
export function planWins({ hits, juiceHits = [] }: Pick<Result, 'hits' | 'juiceHits'>) {
  const paid = (h: Hit) => !h.blocked && h.paid > 0
  const byValue = (a: Hit, b: Hit) => b.paid - a.paid
  const coins = hits.filter(paid).sort(byValue)
  const juice = juiceHits.filter(paid).sort(byValue)
  const unpaid = [...hits, ...juiceHits].filter(h => !paid(h))
  return { lead: coins[0] ?? juice[0], matches: [...coins, ...juice, ...unpaid] }
}

// Read the actual scoring sources from the landed board, before any upgrades.
// A landing hint can only use sources the player has already seen.
export function replyPowers(game: Game, hit: Hit, juice: boolean, settled?: Set<number>) {
  const { lemon, berry } = matchPowers(game, hit)
  const visible = (c?: Cell) => c && (!settled || settled.has(c.wheel)) ? c : undefined
  const jets: { from: Cell; to: Cell }[] = []
  for (const to of [visible(lemon), visible(berry)]) {
    if (!to) continue
    const from = visible(concentrate(game, to.wheel, to.row))
    if (from) jets.push({ from, to })
  }
  const wilds = (hit.wilds ?? []).filter(i => !settled || settled.has(i))
  return { lemon: visible(lemon), berry: visible(berry), jets, wilds, juice }
}

export type ReplyPowers = ReturnType<typeof replyPowers>

// Keep a three-cell gap for the amount. The combo banner owns the top row.
export function replyLabel({ line, start, length }: Pick<Hit, 'line' | 'start' | 'length'>, powers?: ReplyPowers) {
  const centre = start + (length - 1) / 2
  const clear = (i: number, row: number) => i < start || i >= start + length || LINES[line][i] !== row
  const sources = powers ? [powers.berry, ...powers.jets.map(j => j.from)] : []
  let best = { wheel: centre, row: 1 }
  let distance = Infinity
  for (const row of [1, 2]) {
    for (let wheel = 1; wheel < 6; wheel++) {
      const obscures = sources.some(c => c?.row === row && Math.abs(c.wheel - wheel) <= 1)
      const d = Math.abs(centre - wheel) + (obscures ? 7 : 0)
      if (d < distance && [wheel - 1, wheel, wheel + 1].every(i => clear(i, row))) {
        best = { wheel, row }
        distance = d
      }
    }
  }
  return best
}

// Don't reveal a locked prefix until a reel in this match actually lands.
// A run of wilds also needs a visible fruit before its color can be revealed.
export function visibleChain(hit: Hit | undefined, landed: ReadonlySet<number>, wheel: number) {
  if (!hit || hit.blocked || hit.paid <= 0) return
  let count = 0
  while (count < hit.length && landed.has(hit.start + count)) count++
  if (count < 3 || wheel < hit.start || wheel >= hit.start + count) return
  if (hit.wilds?.filter(i => i < hit.start + count).length === count) return
  return { hit, count }
}
