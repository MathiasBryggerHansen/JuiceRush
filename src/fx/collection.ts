import { boost } from '../engine/effects'
import { collectionSources, slot, symbol, type Cell, type Game, type Result } from '../engine/game'
import { fruitTier } from '../engine/modules'

type Stream = { fruit: number; vortex: boolean; primary: boolean; start: number; arrival: number }
export type Flow = Cell & Stream
export type PayoutFlow = Stream & { lane: number; amount: number }

// Keep the receipt and animation on one clock, including equal-valued bonuses.
export function taskFlows(task: Result['completed'][number]): PayoutFlow[] {
  const flows: PayoutFlow[] = [
    { fruit: task.fruit, amount: task.reward, primary: true, vortex: true, lane: 0, start: 0, arrival: 0.69 },
  ]
  task.bonus?.forEach((amount, fruit) => {
    if (!amount) return
    const lane = flows.length
    flows.push({
      fruit,
      amount,
      primary: false,
      vortex: true,
      lane,
      start: 0.065 + lane * 0.066,
      arrival: 0.69 + lane * 0.066,
    })
  })
  return flows
}

// Only the marked line credits tanks. A basket has one mouth and up to six
// destinations. The clocks are fractions of the available pre-roll / award time.
export function harvestFlows(g: Game, line?: number): Flow[] {
  if (line === undefined || !g.lines.includes(line)) return []
  const sources = collectionSources({ ...g, lines: [line] })
  const flows: Flow[] = []
  for (const [fruit, cells] of sources.entries()) {
    for (const { wheel, row } of cells) {
      const reel = g.wheels[wheel]
      const physical = symbol(reel, row)
      const basket = physical === 2 && fruitTier(reel, slot(reel, row)) > 0
      const vortex = boost(g, 2) || reel.module === 'harvest' || basket
      const start = (6 - wheel) * (vortex ? 0.047 : 0.063) + (fruit === physical ? 0 : 0.014 * (fruit + 1))
      flows.push({
        wheel,
        row,
        fruit,
        vortex,
        primary: fruit === physical,
        start,
        arrival: start + (vortex ? 0.57 : 0.49) + wheel * 0.018,
      })
    }
  }
  return flows
}

type Point = { x: number; y: number }

// Run up the task panel, take the long bend through the header, then
// drop down the tank panel. The path continues behind the bezels.
export function payoutPath(
  from: Point,
  to: Point,
  header: { y: number; height: number },
  phone: boolean,
  lane: number,
) {
  const spread = [0, -0.22, 0.21, -0.11][lane] ?? 0
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  const h = header.height
  const top = header.y + h * (0.51 + spread)
  const span = from.x - to.x
  const bend = span * 0.11
  return (t: number) => {
    if (phone) {
      const sway = Math.sin(Math.PI * t) * h
      return { x: mix(from.x, to.x, t) + sway * (spread * 2 + 0.19 * Math.sin(t * 7)), y: mix(from.y, to.y, t) }
    }
    // Ease horizontally only as the stream rises into the upper glass.
    const up = 0.24,
      down = 0.68
    const dropX = to.x - span * 0.12
    if (t < up) {
      const u = t / up
      return {
        x: from.x - bend * u ** 4 + spread * h * Math.sin(u * Math.PI),
        y: mix(from.y, top, 1 - (1 - u) ** 2),
      }
    }
    if (t > down) {
      const v = (t - down) / (1 - down)
      // Descend to the left of the tank balances, then curl into the bulb.
      return {
        x: mix(dropX, to.x, v ** 3) + bend * (1 - v) ** 4 + spread * h * Math.sin(v * Math.PI),
        y: mix(top, to.y, v * v * (3 - 2 * v)),
      }
    }
    const u = (t - up) / (down - up)
    return {
      x: mix(from.x - bend, dropX + bend, u),
      y: top + h * 0.12 * Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * u),
    }
  }
}
