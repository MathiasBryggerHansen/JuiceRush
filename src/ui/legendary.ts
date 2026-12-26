import {fruitTier} from '../engine/modules'
import { activeSymbol, betQuote, FRUITS, hold, LINES, livesLeft, juicePercent, coinPercent, stranded, slot, toggleLine, type Game } from '../engine/game'
import { collectionFruits } from '../engine/collection'
import { collectionChance, type Offer } from '../engine/legendary'
import { colors } from '../render/fruit'
import winArt from '../assets/legendary-win.webp'
import { amount, coin, drop, el, icon, many, pic } from './layout'

export function legendaryLayout() {
  el('.title-art').insertAdjacentHTML('beforeend', `<img id="win-art" src="${winArt}" alt="Legendary win"><strong id="special-win"></strong>`)
  el('main').insertAdjacentHTML('afterend', '<div id="win-payout"></div>')
  el('#tasks').insertAdjacentHTML(
    'afterend',
    `<section class="panel" id="legendary" hidden aria-labelledby="legend-name">
    <h2>${icon('bolt')} <span id="legend-name"></span> <strong id="factor"></strong></h2>
    <div class="challenge">
      <div class="requirements">
        <h4 id="objective"></h4>
        <div id="targets" aria-live="polite"></div>
        <div id="legend-bonus"></div>
      </div>
      <div class="bet-actions">
        <div id="odds" aria-live="polite"></div>
        <small id="bet-note"></small>
        <button id="accept"></button>
        <button id="decline">Decline</button>
      </div>
    </div>
  </section>`,
  )
  el('#cost').insertAdjacentHTML(
    'afterend',
    `<div id="wager" hidden>
    <h3></h3>
    <div id="fixed-stake"></div>
  </div>`,
  )
  // Pixi draws the badges. Keep their descriptions available to the fruit buttons.
  el('#board').insertAdjacentHTML('afterend', '<div id="markers" hidden></div>')
}

function targets(o: Offer) {
  return [
    [o.fruit, o.goal],
    [o.other, o.otherGoal],
  ]
    .map(
      ([f, goal]) =>
        `<div class="target" style="--juice:${colors[f]}" data-fruit="${f}" data-goal="${goal}">
      ${pic(f)}
      <div><div class="target-text"><b>${FRUITS[f]}</b><strong></strong></div>
      <div class="track"><i></i></div></div>
    </div>`,
    )
    .join('')
}

// Regular tasks preview the ticket. Legendary counts only locked or settled wheels.
export function showCrossings(g: Game, targets: number[], landed?: number[], rolling = false) {
  const values = FRUITS.map(() => 0)
  const markers: string[] = []
  many('.cell').forEach((cell) => {
    const i = Number(cell.dataset.i),
      row = Number(cell.dataset.r)
    const settled = landed?.includes(i) ?? false
    const f = activeSymbol(g.wheels[i], row)
    const collected = collectionFruits(f, fruitTier(g.wheels[i],slot(g.wheels[i],row))).filter((fruit) => targets.includes(fruit))
    const weight =
      (settled || !rolling) && collected.length
        ? g.lines.filter((line) => LINES[line][i] === row).length
        : 0
    cell.classList.toggle('wanted', !!landed && weight > 0)
    cell.classList.toggle('secured', weight > 0 && settled)
    if (settled && weight) for (const fruit of collected) values[fruit] += weight
    if (weight > 1) {
      const id = `crossing-${i}-${row}`
      cell.setAttribute('aria-describedby', id)
      markers.push(`<span id="${id}" data-i="${i}" data-r="${row}" data-weight="${weight}">Selected lines ×${weight}</span>`)
    } else cell.removeAttribute('aria-describedby')
  })
  el('#markers').innerHTML = markers.join('')
  return values
}

export function showProgress(g: Game, o: Offer, landed: number[], rolling: boolean) {
  const values = showCrossings(g, [o.fruit, o.other], landed, rolling)
  for (const item of document.querySelectorAll<HTMLElement>('.target')) {
    const n = values[Number(item.dataset.fruit)],
      goal = Number(item.dataset.goal)
    item.classList.toggle('complete', n >= goal)
    item.querySelector('strong')!.textContent = `${n}/${goal}`
    item.querySelector('i')!.style.width = Math.min(100, (n * 100) / goal) + '%'
  }
  const result = g.last?.gamble
  if (rolling && landed.length === g.wheels.length && result) {
    el('#objective').textContent = result.won ? 'Both targets landed!' : 'Final count'
    el('#odds').textContent = result.won ? result.overflow ? 'Recovered!' : result.royal ? 'Royal win!' : 'Legendary win!' : 'Challenge missed'
    if (!result.won) el('#legend-bonus').textContent = 'No bonus'
    el('#bet-note').textContent =
      `${result.won ? 'Won' : 'Lost'} ${amount(result.won ? result.payout : result.stake)} ${FRUITS[o.fruit]} juice`
    if (result.won)
      el('#win-payout').innerHTML = `${pic(o.fruit)} <strong>+${amount(result.payout)}</strong> ${FRUITS[o.fruit]} juice`
  }
}

const oddsLabel = (chance: number) =>
  chance > 0 && chance < 0.01 ? '&lt;1%' : Math.round(chance * 100) + '%'
function oddsText(chance: number, lines: number[]) {
  if (lines.length !== 3) return 'Pick 3 lines'
  if (chance === 0 || chance >= 1) return 'Change locks or lines'
  return `<b>${oddsLabel(chance)}</b> win chance`
}

export function previewCollection(projected: Game, offer: Offer) {
  showProgress(projected, offer, projected.locks, false)
  el('#odds').innerHTML = oddsText(collectionChance(projected, offer), projected.lines)
}

// Show the effect of a possible move without changing the stake or the board.
export function previewOdds(g: Game, action: 'lock' | 'line', i: number) {
  const o = g.last?.offer
  if (!o) return
  const now = collectionChance(g, o)
  const box = el('#odds')
  box.innerHTML = oddsText(now, g.lines)
  if (i < 0) return
  const next = { ...g, locks: [...g.locks], lines: [...g.lines] }
  const changed = action === 'lock' ? hold(next, i) : toggleLine(next, i)
  if (!changed || next.lines.length !== 3) return
  const chance = collectionChance(next, o)
  const current = g.lines.length === 3 ? oddsLabel(now) + ' → ' : ''
  box.innerHTML = `${current}<b style="color:${chance < now ? '#ff9b83' : '#8bffbd'}">${oddsLabel(chance)}</b> win chance`
}

export function renderLegendary(g: Game, ready: boolean, busy: boolean, percent: number) {
  const forced = !!g.last?.offer?.overflow
  const o = busy && !percent && !forced ? undefined : g.last?.offer
  const active = !!o && (!!percent || forced)
  el('main').classList.toggle('royal', !!o?.royal)
  el('main').classList.toggle('overflow-mode', forced)
  el('#legend-name').textContent = forced ? 'Overflow' : o?.royal ? 'Royal Challenge' : 'Legendary Challenge'
  el('main').classList.toggle('legend-mode', !!o)
  el('main').classList.toggle('betting', active)
  el('#legendary').hidden = !o
  el('#tasks').hidden = !!o
  el('#wager').hidden = !active || forced
  el('#cost').hidden = active
  const spin = el<HTMLButtonElement>('#spin')
  if (!o) return
  const bet = betQuote(g, forced ? 0 : juicePercent(o))!
  const fruit = FRUITS[o.fruit]
  el('#factor').textContent = o.multiplier + '×'
  el('#factor').ariaDescription = forced
    ? 'Return includes your stake'
    : `${o.tier} matched upgrade tiers · Return includes stake`
  const match = g.last?.hits.find(h=>h.fruit===o.fruit && h.paid && h.tier===o.tier)
  el('#objective').innerHTML = forced ? 'Required · Recover your juice<small>Land both targets in one spin.</small>' :
    `Optional · ${match?.length ?? ''} ${fruit} match<small>Land both targets in one spin.</small>`
  el('#targets').innerHTML = targets(o)
  showProgress(g, o, g.locks, busy)
  el('#odds').innerHTML = busy ? 'Rolling…' : oddsText(bet.chance, g.lines)
  const accept = el<HTMLButtonElement>('#accept'),
    cancel = el<HTMLButtonElement>('#decline')
  const loss = bet.atRisk ? ' · −1 tier' : ''
  const gain = bet.reward ? ' · +' + bet.reward + (bet.reward === 1 ? ' tier' : ' tiers') : ''
  const score = '+' + amount(bet.scoreBonus) + ' score'
  el('#bet-note').innerHTML = active
    ? amount(bet.coinStake) + ' coins at risk<br>' + (forced ? 'Overflow' : score) + gain
    : 'Win ' + score + gain
  accept.hidden = active
  accept.innerHTML = `Stake ${juicePercent(o)}% <small>${amount(bet.stake)} ${fruit} juice<br>+ ${amount(bet.coinStake)} coins</small>`
  cancel.textContent = active ? 'Cancel bet' : 'Decline'
  cancel.disabled = busy || forced
  cancel.hidden = busy || forced
  if (!active) {
    if (stranded(g) && !livesLeft(g) && !busy) {
      spin.innerHTML = '<span>Skip challenge</span><small>Review options</small>'
      spin.ariaDescription = 'Decline this challenge and review your options'
      return
    }
    if (stranded(g) && livesLeft(g)) spin.querySelector('small')!.textContent = '1 life · Skip challenge'
    else if (!spin.classList.contains('alt'))
      spin.insertAdjacentHTML('beforeend', '<small>Skip challenge</small>')
    return
  }
  if (!forced) {
    el('#wager h3').innerHTML = `${drop(o.fruit)} ${amount(bet.stake)} juice · ${coinPercent(g,o)}% coins`
    el('#wager h3').ariaDescription = `Risk ${bet.stake} ${fruit} juice and ${bet.coinStake} coins${loss}`
    el('#fixed-stake').innerHTML =
      `<b>Miss −${amount(bet.coinStake)} coins${loss}</b><strong>Win ${amount(bet.coinReturn)} coins · ${amount(bet.payout)} juice</strong>`
  }
  if (busy) return
  spin.disabled = !ready || !bet.chance || bet.chance >= 1
  spin.classList.add('alt')
  spin.innerHTML = forced
    ? `<span>${icon('bolt')} Recover</span><small>+${amount(bet.coinReturn - bet.coinStake)} coins</small>`
    : `${coin}<span>Gamble</span><small>${score}</small>`
  spin.ariaDescription = `Risk ${bet.stake} ${fruit} juice and ${bet.coinStake} coins${loss}. Returns ${bet.payout} juice and ${bet.coinReturn} coins${gain}.`
}
