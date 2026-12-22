import type { Game } from './game'

// A basket still costs one Grape. Only collection goals see the extra fruit.
export const BASKET_ORDER = [0, 1, 3, 4, 5]
const baskets = [2, ...BASKET_ORDER].map((_, tier) => [2, ...BASKET_ORDER.slice(0, tier)])

export function collectionFruits(fruit: number, tier: number): readonly number[] {
  if (fruit < 0) return []
  return fruit === 2 ? baskets[Math.min(tier, BASKET_ORDER.length)] : [fruit]
}

// Freeze the physical supply at level entry. The 21 crossings on an ordinary
// ticket sample one fifth of the 105 strip positions, before player choices.
export function taskSupply(g: Game) {
  const fruit = Array<number>(6).fill(0)
  const juice = [...fruit]
  let cherries = 0, tiers = 0
  for (const w of g.wheels) w.strip.forEach((f, k) => {
    if (f === 3) cherries++
    if (w.dry?.[k]) return
    const tier = w.tiers[k]
    if (f === 3) tiers += tier
    for (const id of collectionFruits(f, tier)) {
      fruit[id]++
      juice[id] += id === f ? 1 + tier : 1
    }
  })
  return { fruit, juice, wild: tiers / Math.max(1, cherries) }
}
