import { overflowRisks, type Game, type JuiceMode } from '../engine/game'
import { el } from './layout'
import { odds } from './overflow'

const cache = new Map<string, string>()
let pending = ''
let worker: Worker | undefined

export function renderSpinOdds(game: Game | null, mode: JuiceMode, wheel?: number) {
  const button = el<HTMLButtonElement>('#spin-odds')
  button.hidden = !game
  const key = game ? JSON.stringify([game, mode, wheel]) : ''
  if (pending && key !== pending) {
    worker?.terminate()
    worker = undefined
    pending = ''
  }
  if (!game || key === pending) return
  if (game.lines.length !== 3) {
    button.disabled = true
    button.ariaDescription = 'Choose three paylines to see the odds'
    el('#spin-odds strong').textContent = '—'
    return
  }
  const preview = mode && wheel !== undefined
  button.disabled = !!preview
  button.ariaDescription = preview ? 'Projected Legendary chance after this transfer' : 'Legendary chance on your next spin'
  const value = el('#spin-odds strong')
  const show = (label: string) => {
    value.textContent = label
    const details = document.querySelector('#next-chance')
    if (details) details.textContent = label
  }
  const cached = cache.get(key)
  if (cached) return show(cached)
  pending = key
  show('…')
  worker ??= new Worker(new URL('../engine/spinOdds.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }: MessageEvent<number>) => {
    if (pending !== key) return
    pending = ''
    const label = odds(data)
    if (cache.size >= 24) cache.delete(cache.keys().next().value!)
    cache.set(key, label)
    show(label)
  }
  worker.postMessage({ game, mode, wheel })
}

export function spinDetails(g: Game) {
  return `<div class="notice">★ Legendary trigger <b id="next-chance">${el('#spin-odds strong').textContent}</b><br>
    Forced Overflow <b>${odds(overflowRisks(g).chance)}</b></div>
    <p>The gold Legendary percentage counts all possible reel stops with your selected lines and locks. It includes the chance that Overflow goes first and blocks Legendary.</p>
    <p>Each fruit rolls once for its longest paid coin match. Juice Line wins can fund a stake but never trigger an offer. The gold stars on the tanks show the rate for a match of three if no tank overflows. Tap a tank to compare juice levels.</p>
    <p>A successful roll needs playable targets to become an offer. Any paid Blueberry match can turn it into a Royal Challenge.</p>
    <button class="breakdown-link" data-open="legendary">See all match odds →</button>`
}
