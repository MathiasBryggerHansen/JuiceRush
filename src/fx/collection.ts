import { boost } from '../engine/effects'
import { collectionSources, slot, symbol, type Cell, type Game } from '../engine/game'
import { fruitTier } from '../engine/modules'

export type Flow = Cell & { fruit: number; vortex: boolean; primary: boolean; start: number; arrival: number }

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
