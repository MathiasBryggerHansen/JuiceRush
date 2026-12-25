import { challengeDuration, victoryBeat } from '../audio/timing'
import { collectionSources, type Game, type Wheel } from '../engine/game'
import { collectionChance, type Gamble, type Offer } from '../engine/legendary'

// Unknown reels contribute their entire strip to the odds, never their next stop.
function tension(board: Game, offer: Offer) {
  const chance = collectionChance(board, offer)
  if (chance <= 0 || chance >= 1 - 1e-10) return 0
  const sources = collectionSources(board)
  const missing = (fruit: number, goal: number) =>
    Math.max(0, goal - sources[fruit].filter((cell) => board.locks.includes(cell.wheel)).length)
  const a = missing(offer.fruit, offer.goal)
  const b = missing(offer.other, offer.otherGoal)
  if (a <= 1 && b <= 1) return 1
  if (!a || !b) return 0.7
  return a + b <= 4 ? 0.45 : 0.15
}

export type ChallengeStop = { land: number; tension: number; brake: number }

// Use the same payline crossings as the challenge HUD, including held reels,
// basket fruit and multiple lines through the same cell.
export function legendaryPlan(landed: Game, bet: Gamble, lands: number[], beat: number, victory: number) {
  // Upgrades awarded after scoring can change the contents of grape baskets.
  const sources = collectionSources(landed)
  const finish = Math.max(...lands)
  const targets = [bet.fruit, bet.other].map((fruit, i) => ({
    fruit,
    goal: i ? bet.otherGoal : bet.goal,
    hits: sources[fruit].map((cell) => ({ ...cell, at: lands[cell.wheel] })),
  }))
  const duration = finish + (bet.won ? 8 * victory : 0.92)
  return {
    targets,
    finish,
    beat,
    victory,
    duration,
    stops: lands.filter((t) => t > 0),
    won: bet.won,
    tier: bet.tierChange ?? 0,
    variant: landed.seed,
    cue: 0,
    drain: duration,
  }
}
export type LegendaryPlan = ReturnType<typeof legendaryPlan>

// Build the same sequence the player sees, one revealed wheel at a time.
export function challengeStops(before: Game, landed: Wheel[], offer: Offer, beat = victoryBeat) {
  const board = { ...before, locks: [...before.locks], wheels: [...before.wheels] }
  const moving = before.wheels.flatMap((_, i) => (before.locks.includes(i) ? [] : [i]))
  const stops: ChallengeStop[] = []
  for (const [order, i] of moving.entries()) {
    const level = tension(board, offer)
    const last = order === moving.length - 1
    // Distribute the other stops over beats seven to two before the downbeat.
    const beats = moving.length <= 2 ? 4 : Math.round(7 - (5 * order) / (moving.length - 2))
    const land = last ? challengeDuration + (level === 1 ? 4 * beat : 0) : challengeDuration - beats * beat
    // Two adjacent stops can be only one beat apart. When braking overlaps
    // the previous wheel, use just the information available two beats back.
    const previous = stops[order - 1]
    const visible = previous && land - previous.land < 1.5 * beat ? previous.tension : level
    const brake = last && level > 0 ? 0.68 : 0.22 + (0.46 * visible * (order + 1)) / moving.length
    stops.push({ land, tension: level, brake })
    board.wheels[i] = landed[i]
    board.locks.push(i)
  }
  return stops
}
