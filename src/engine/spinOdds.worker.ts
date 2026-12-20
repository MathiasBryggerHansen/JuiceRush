import { spinOdds } from './spinOdds'
import { juiceWheel, withdrawWheel, type Game, type JuiceMode } from './game'

self.onmessage = ({ data }: MessageEvent<{ game: Game; mode: JuiceMode; wheel?: number }>) => {
  const { game, mode, wheel } = data
  // The worker receives a private copy. Apply the full preview, including
  // effects on other wheels, without spending juice or changing the run.
  if (mode && wheel !== undefined) {
    if (mode === 'invest') juiceWheel(game, wheel)
    else withdrawWheel(game, wheel)
  }
  self.postMessage(spinOdds(game))
}
