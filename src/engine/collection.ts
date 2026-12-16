// A basket still costs one Grape. Only collection goals see the extra fruit.
export const BASKET_ORDER = [0, 1, 3, 4, 5]
const baskets = [2, ...BASKET_ORDER].map((_, tier) => [2, ...BASKET_ORDER.slice(0, tier)])

export function collectionFruits(fruit: number, tier: number): readonly number[] {
  if (fruit < 0) return []
  return fruit === 2 ? baskets[Math.min(tier, BASKET_ORDER.length)] : [fruit]
}
