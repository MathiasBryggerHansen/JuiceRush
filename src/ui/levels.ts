import './levels.css'
import { effects, FRUITS, levelLength, levelOf, offeredCards, pending, rulesFor } from '../engine/levels'
import { cost, sum, type Game } from '../engine/game'
import { scene, setWorld } from '../render/world'
import { el, icon, pic } from './layout'
import { modal, openDialog } from './panels'

const themes: Record<string, [string, number]> = {
  zestUp: ['Zest Rush', 0],
  orangeUp: ['Vitamin Boost', 1],
  royalUp: ['Royal Fortune', 5],
  pumpUp: ['Bargain Harvest', 2],
  life: ['Second Wind', 3],
  threeUp: ['Triple Treat', 3],
  fourUp: ['Four of a Kind', 0],
  tasksUp: ['Bounty Hunter', 2],
  dropsUp: ['Bonus Harvest', 5],
  pressUp: ['Deep Press', 1],
  kiwiUp: ['Kiwi Surge', 4],
  legendaryUp: ['High Stakes', 5],
  timeUp: ['Slow Season', 4],
  calm: ['Calm Waters', 2],
}
function describe(id: string) {
  const f = FRUITS.indexOf(id)
  if (f >= 0) return id + ' costs 1 more per crossing'
  return effects[id].label
}
export function renderLevel(g: Game, disabled: boolean) {
  const level = levelOf(g)
  const button = el<HTMLButtonElement>('#run-level')
  button.disabled = disabled
  const label = pending(g)
    ? 'Choose a card'
    : g.levelSpins === levelLength
      ? 'After bet'
      : g.levelSpins + ' / ' + levelLength
  button.title = 'Level ' + level + ' · ' + scene(level).name + ' · View rules and active cards'
  button.setAttribute('aria-label', button.title + ' · ' + label)
  button.classList.toggle('earned', pending(g))
  button.style.setProperty('--progress', (g.levelSpins / levelLength) * 100 + '%')
  button.innerHTML =
    '<b>Level ' +
    level +
    '</b><span>' +
    scene(level).name +
    '</span><strong>' +
    label +
    '</strong>' +
    icon('info')
  setWorld(level)
}
function history(g: Game) {
  const r = rulesFor(g)
  return `<div class="level-prices">${FRUITS.map((f, i) => `<span title="${f}">${pic(i)}${r.cost[i]}</span>`).join('')}</div>
    <p>Juice per live crossing now. Dry fruit is free. Every 20 regular spins the base price rises by 1 for all fruit. Pick one permanent card from three. Challenges pause the count.</p>
    ${
      g.cards.length
        ? `<h3>Active cards</h3>${g.cards
            .map(
              ([good, bad], i) =>
                `<div class="past-card"><b>Lv ${i + 2}</b><span>${describe(good)}</span><span>${describe(bad)}</span></div>`,
            )
            .reverse()
            .join('')}`
        : '<p>No active cards yet.</p>'
    }`
}
export function levelPanel(g: Game) {
  const choosing = pending(g)
  const level = levelOf(g) + Number(choosing)
  const world = scene(level)
  const cards = offeredCards(g)
    .map(([a, b], i) => {
      const [name, f] = themes[a] ?? [a.slice(5) + ' Rush', FRUITS.indexOf(a.slice(5))]
      const next = { ...g, cards: [...g.cards, [a, b]] }
      const price = g.lines.length === 3 ? `Next ticket · ${sum(cost(next))} juice` : 'Choose card'
      return `<button class="perk" data-card="${i}" style="--delay:${i * 85}ms">
      <span class="perk-art">${pic(f, 4)}</span>
      <strong>${name}</strong><span class="gain"><i aria-label="Benefit">↑</i>${describe(a)}</span><span class="loss"><i aria-label="Penalty">↓</i>${describe(b)}</span>
      <b>${price} →</b></button>`
    })
    .join('')
  openDialog(
    choosing ? 'Level up!' : 'Level rules',
    `
    <div class="world-banner" style="background-image:linear-gradient(90deg,#0b052bdd,transparent),url('${world.url}')">
      <b>Level ${level}</b><strong>${world.name}</strong>
      <span>${choosing ? 'Base cost rises to ' + level + ' juice per crossing' : g.levelSpins + ' of ' + levelLength + ' regular spins'}</span>
    </div>
    ${
      choosing
        ? `<p class="instruction">Choose one card. Both effects last for the rest of this run.</p>
      <div class="perks">${cards}</div>
      <details class="previous"><summary>Current prices &amp; active cards</summary>${history(g)}</details>
      <button id="review-board">Inspect the machine first</button>`
        : (g.levelSpins === levelLength
            ? `<p>${g.last?.offer?.overflow ? 'Finish the Overflow' : 'Play or decline the challenge'} to choose your next card.</p>`
            : '') + history(g)
    }
    `,
    'world-panel' + (choosing ? ' draft' : ''),
  )
  modal().setAttribute('aria-label', choosing ? 'Choose a level card' : 'Level rules')
}
