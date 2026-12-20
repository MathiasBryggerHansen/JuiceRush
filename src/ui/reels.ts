import './reels.css'
import { FRUITS, slot, type Game } from '../engine/game'
import { displayTier, fruitStyle } from '../render/fruit'
import { openDialog, modal } from './panels'

export function showReels(g: Game) {
  let hasBoost = false,
    upgraded = 0,
    drained = 0
  const columns = g.wheels
    .map((wheel, i) => {
      // Centre the three live rows and wrap around each circular strip.
      const cells = wheel.strip
        .map((_, r) => {
          const row = r - 6,
            k = slot(wheel, row)
          const f = wheel.strip[k],
            tier = displayTier(wheel, k),
            boosted = tier > wheel.tiers[k],
            dry = wheel.dry?.[k]
          if (tier) upgraded++
          if (boosted) hasBoost = true
          if (dry) drained++
          const live = row >= 0 && row <= 2
          const position = live
            ? 'In view'
            : row < 0
              ? `${-row} above the window`
              : `${row - 2} below the window`
          const name = `${FRUITS[f]} · Wheel ${i + 1}`
          const detail = `${tier ? 'Tier ' + tier : dry ? 'Drained' : 'Fresh'}${boosted ? ' (base ' + wheel.tiers[k] + ')' : ''} · ${position}`
          return `<button class="slot ${live ? 'live' : ''} ${tier ? 'up' : dry ? 'dry' : ''}"
        data-name="${name}" data-detail="${detail}" aria-label="${name}, ${detail}" aria-pressed="false">
        <i class="art" style="${fruitStyle(f, tier, dry)}"></i>
        ${tier ? `<b class="badge${boosted ? ' boosted' : ''}">${tier}</b>` : dry ? '<i class="slash"></i>' : ''}</button>`
        })
        .join('')
      return `<div class="wheel"><div class="num">${i + 1}</div><div class="strip">${cells}</div></div>`
    })
    .join('')
  openDialog(
    'Reel map',
    `
    <div class="filters" role="group" aria-label="Highlight fruit">
      <button data-filter="all" aria-pressed="true">All fruit</button>
      <button data-filter="up" aria-pressed="false">Upgrades<small>${upgraded}</small></button>
      <button data-filter="dry" aria-pressed="false">Drained<small>${drained}</small></button>
    </div>
    <div id="map">${columns}</div>
    <aside><span><i class="frame"></i>In view</span><span><i class="badge">3</i>Tier</span>
      ${hasBoost ? '<span><i class="badge boosted">4</i>Boosted</span>' : ''}
      <span><i class="slash"></i>Drained</span></aside>
    <div class="readout" aria-live="polite">Tap a fruit to inspect it.</div>`,
    'reel-map',
  )
  const root = modal().querySelector<HTMLElement>('.body')!
  const info = root.querySelector<HTMLElement>('.readout')!
  root.onclick = (e) => {
    const button = (e.target as Element).closest('button')
    if (!button) return
    root.querySelector('.slot[aria-pressed=true]')?.setAttribute('aria-pressed', 'false')
    const { filter, name, detail } = button.dataset
    if (filter) {
      root
        .querySelectorAll('[data-filter]')
        .forEach((b) => b.setAttribute('aria-pressed', String(b === button)))
      root
        .querySelectorAll('.slot')
        .forEach((b) => b.classList.toggle('fade', filter !== 'all' && !b.classList.contains(filter)))
      info.textContent = 'Tap a fruit to inspect it.'
    } else {
      button.setAttribute('aria-pressed', 'true')
      info.innerHTML = `${button.querySelector('.art')!.outerHTML}<div><b>${name}</b>${detail}</div>`
    }
  }
}
