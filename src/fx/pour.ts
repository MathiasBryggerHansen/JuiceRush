import { MAX_TIER, OVERFLOW, RULES, slot, tierCost, upgradeCost, type Transfer, type Wheel } from '../engine/game'

const clamp = (x: number) => Math.min(1, Math.max(0, x))

// Give each standard Pump tier equal space, with one more band above the top price.
const prices = Array.from({ length: MAX_TIER }, (_, i) => tierCost(i))
export function loadLevel(balance: number) {
  if (balance <= 0) return 0
  let low = 0
  for (const [i, high] of prices.entries()) {
    if (balance < high) {
      const progress = (balance - low) / (high - low)
      return (i + (i === 0 ? Math.sqrt(progress) : progress)) / (MAX_TIER + 1)
    }
    low = high
  }
  return 1 - low / balance / (MAX_TIER + 1)
}

// Give each overflow threshold an equal band of the round tank.
export function reservoirLevel(balance: number) {
  if (balance <= 0) return 0
  let low = 0
  for (const [i, [high]] of OVERFLOW.entries()) {
    if (balance < high) {
      const progress = (balance - low) / (high - low)
      // Keep small balances visible in the curved base.
      return (i + (i === 0 ? Math.sqrt(progress) : progress)) / OVERFLOW.length
    }
    low = high
  }
  return 1
}

// Schedule by tier rather than by individual drops. Even a jackpot gets
// a readable first evolution, with progressively shorter intervals after it.
export function pourSequence(w: Wheel, transfer: Transfer,r=RULES) {
  const { row, amount, gained } = transfer
  const k = slot(w, row)
  const initial = w.tiers[k]
  const discount = transfer.discount ?? 0
  const strength = clamp(Math.log10(1 + (2 * amount) / r.firstTier) * 0.26 + gained * 0.085)
  const delay = row * 0.084
  const arrival = delay + 0.36
  // Crossing a tier advances the tank counter to that tier's price.
  // Earlier prices are included in the final price, never charged again.
  let start = arrival
  const steps = Array.from({ length: gained + 1 }, (_, i) => {
    const tier = initial + i
    const used = i === 0 ? 0 : Math.min(amount,upgradeCost(tier - 1, discount,r))
    const count = i === gained ? 0 : Math.min(amount,upgradeCost(tier, discount,r)) - used
    const end = start + (count ? (0.46 + 0.29 * strength) * 0.74 ** i : 0)
    const step = { start, end, tier, used, count }
    start = end + (i + 1 === gained ? 0.06 + 0.13 * strength : 0)
    return step
  })
  const last = steps[gained]
  function sample(time: number) {
    let index = 0
    while (index < gained && time >= steps[index + 1].start) index++
    const step = steps[index]
    const t = step.end === step.start ? 1 : clamp((time - step.start) / (step.end - step.start))
    const fraction = Math.expm1(t * 2.2) / Math.expm1(2.2)
    const poured = fraction * step.count
    const charge = clamp((time - delay) / (last.end - delay))
    return {
      index,
      tier: step.tier,
      fill: fraction,
      used: step.used + Math.floor(poured),
      force: strength * (0.18 + 0.82 * charge ** 2),
      pulse: index ? Math.max(0, 1 - (time - step.start) / 0.29) : 0,
    }
  }
  return { delay, arrival, steps, end: last.end, reveal: last.start, strength, sample }
}
