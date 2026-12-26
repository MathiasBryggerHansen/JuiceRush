import { crossingFee, rulesFor, levelOf } from '../engine/levels'
import { boosts } from '../engine/effects'
import { durationText, perkLabel } from './perks'
import { triggerRates, type Gamble } from '../engine/legendary'
import {
  cooling,
  concentrate,
  effectivePower,
  FRUITS,
  MAX_TIER,
  NAMES,
  RULES,
  UPGRADES,
  livesLeft,
  lockPreview,
  overflowRisks,
  slot,
  upgradeCost,
  pumpCoinFee, pressValue,
  type JuiceMode,
  type Game,
  type Hit,
  type Task,
} from '../engine/game'
import { effect, powers, powerGuide } from './powers'
import { watchDialog } from './dialog'
import { colors, displayTier } from '../render/fruit'
import { amount, bonusDrops, drop, el, icon, lifeCount, pic, strawberries } from './layout'

function stakeTip({ rates, boost }: ReturnType<typeof triggerRates>) {
  const odds = rates
    .slice(0, rates.indexOf(100) + 1)
    .map((rate, i) => `${i + 3}${rate === 100 && i < 4 ? '+' : ''} → ${rate}%`)
  return `<p class="stake-tip"><b>Chance by match length${boost ? ` · includes +${boost} points` : ''}</b><br>${odds.join(' · ')}</p>`
}
const exact = (n: number) => n.toLocaleString('en-US')
const plural = ['Lemons', 'Oranges', 'Grapes', 'Cherries', 'Kiwis', 'Blueberries']
export function taskName(t: Task) {
  const name = `<b style="color:${colors[t.fruit]}">${plural[t.fruit]}</b>`
  if (t.objective === 'cherries') return `Win with ${t.goal} ${name} total`
  if (t.objective === 'blueberries') return `Win near ${name} on ${t.goal} spins`
  return t.kind === 'collect'
    ? `Collect ${t.goal} ${name}`
    : t.kind === 'include'
      ? `Collect ${t.goal} ${name} in one spin`
      : `Match ${t.goal} ${name} in a row`
}
export function tankAmounts(xs: number[]) {
  return (
    xs
      .map((n, f) =>
        n
          ? `<span class="currency" aria-description="${FRUITS[f]} ${n}" style="--juice:${colors[f]}">${drop(f)} ${amount(n)}</span>`
          : '',
      )
      .filter(Boolean)
      .join(' ') || '0'
  )
}

const hitName = (h: Hit) =>
  `${NAMES[h.line]} · Wheels ${h.start + 1}–${h.start + h.length} · ${h.length} ${plural[h.fruit]}`
export const heldMessage = 'HELD — NEED NEW FRUIT'
export function paytable(g: Game, fruit = 4, tier = 2) {
  const r = rulesFor(g)
  const lives = livesLeft(g)
  const { risks, chance } = overflowRisks(g)
  return `<div role="group" class="pay-nav" aria-label="Paytable sections">
    <button data-page="powers" aria-pressed="true">${icon('bolt')} Powers</button>
    <button data-page="payouts" aria-pressed="false">${icon('lines')} Payouts</button>
    <button data-page="legendary" aria-pressed="false">${icon('trophy')} Legendary</button>
    <button data-page="lives" aria-pressed="false">${icon('drop')} Lives</button>
  </div>
  <div data-pane="powers">${powerGuide(g, fruit, Math.min(5, tier))}</div>
  <div data-pane="payouts" hidden>${payouts(g.recent, r, levelOf(g))}</div>
  <div data-pane="legendary" hidden><p>Overflow goes first. If no tank overflows, each fruit gets one chance based on its longest paid match. The odds below include that tank’s pre-spin Overflow rate in percentage points.</p>
    ${chance === 1 ? '<p><b>Overflow is guaranteed at these balances. Optional challenges are unavailable.</b></p>' : ''}
    <p>Legendary returns at least 2× and adds 0.5× per matching tier before card effects. Harder targets pay more. A substitute Cherry adds no tiers.</p>
    <p>Land both targets in one spin. Locked fruit already counts. An orange glow marks each fruit that counts on your selected lines.</p>
    <p>Each bonus tank gets a share of the stake plus a multiple of its own level price.</p><div class="notice">Overflow · 2% + 3× price<br>Legendary · 25% + 10× price<br>Royal · 50% + 20× price</div>
    <p><b>Royal Challenge</b> · A Blueberry coin match can offer harder targets with an 8× minimum and +1× per matching tier. You can decline it for free.</p>
    ${FRUITS.map((name, f) => `<div class="odds-row" style="--juice:${colors[f]}">${pic(f)}<div><b style="color:var(--juice)">${name}</b>${stakeTip(triggerRates(f, risks))}</div></div>`).join('')}
  </div>
  <div data-pane="lives" hidden>
    <div class="notice press-status">${strawberries(lives, r.pressLives)}<b>Juice Press · ${lifeCount(lives)}</b></div>
    <p>Each strawberry buys a refill of ${pressValue(g)} coins. Use the Press if no three lines are affordable at ×1.</p>
    <p>When no ticket is affordable and no lives remain, your run ends after any pending challenge.</p>
  </div>
  <button class="breakdown-link" data-open="last">${icon('book')} Spin breakdown →</button>`
}
function payouts(hits: Hit[], r: typeof RULES, level: number) {
  return `${hits.length ? `<div class="notice"><b>Most recent matches</b>${hits.map((h) => `<div>${hitName(h)} · +${amount(h.paid)}</div>`).join('')}</div>` : ''}
    <p>Match three or more in a row anywhere on a selected line. At ×1 these amounts pay coins, or matching juice on the green Juice Line. Each extra winning coin line adds ${r.extraLine}× to all payouts. Only coin lines count for Match tasks and challenge offers.</p>
    <div class="paygrid"><table><thead><tr><th>Fruit</th><th>Extra</th>${r.streak
      .slice(3)
      .map((x, i) => `<th>${i + 3}<span> in row</span><small>×${x}</small></th>`)
      .join('')}</tr></thead>
    <tbody>${FRUITS.map(
      (
        name,
        f,
      ) => `<tr><th aria-label="${name}" style="color:${colors[f]}"><button data-guide="${f}" aria-label="Explore ${name} powers">${pic(f)}<span>${name}</span></button></th><td>+${crossingFee(r.cost[f], level)}</td>
      ${r.streak
        .slice(3)
        .map(
          (x, i) =>
            `<td class="${hits.some((h) => h.fruit === f && h.length === i + 3) ? 'hit' : ''}">${amount(Math.round(r.base[f] * x))}</td>`,
        )
        .join('')}</tr>`,
    ).join('')}</tbody></table></div>
    <p>Each matching fruit adds 5% per base tier to the streak. Wild substitutes add no tiers. Extra is the coin surcharge per live crossing. Choose a fruit above to see its powers.</p>`
}
export function gambleSummary(b: Gamble) {
  const name = b.overflow ? 'Overflow' : b.royal ? 'Royal' : 'Legendary'
  return b.won
    ? `${name} win · ${amount(b.payout)} ${FRUITS[b.fruit]} juice${b.bonus ? ' · Bonus ' + bonusDrops(b.bonus) : ''}`
    : `${b.overflow ? 'Overflow' : 'Challenge'} missed · Lost ${amount(b.stake)} ${FRUITS[b.fruit]} juice`
}

export function breakdown(g: Game) {
  const r = g.last
  if (!r) return '<p>Spin to see your payouts, fees, bonuses and task rewards here.</p>'
  const b = r.gamble
  const payment = r.free ? 'On the house · Free spin' : b ? `Staked ${exact(b.stake)} ${FRUITS[b.fruit]} juice` : r.coinCost === undefined ? `Paid ${tankAmounts(r.cost)}` : `Paid ${exact(r.coinCost)} coins`
  return `<div class="notice"><b>Spin ${g.stats.spins} · ${r.combo}× combo</b><div>${payment}</div>${r.juiceLine === undefined ? '' : `<div>${NAMES[r.juiceLine]} Juice Line · Harvested ${tankAmounts(r.collected!)}</div>`}${r.coinWin === undefined ? '' : '<div>Won '+exact(r.coinWin)+' coins · '+exact(r.coinWin-r.coinCost!)+' net</div>'}${r.echoCoins?'<div>Includes Echo · '+exact(r.echoCoins)+' coins</div>':''}${r.boosts ? '<div>Boosts · ' + r.boosts.map(f => boosts[f]).join(' + ') + '</div>' : ''}${r.legacyJuice ? '<small>This spin was played before juice amounts were halved.</small>' : ''}${r.absorbed.some(Boolean) ? `<div>Absorbed ${tankAmounts(r.absorbed)}</div>` : ''}<div>Won ${tankAmounts(r.rewards)}</div>${r.flavor ? `<div>Includes Kiwi Flavor before payment · ${tankAmounts(r.flavor)}</div>` : ''}${r.refill ? `<div>Juice Press ${tankAmounts(r.refill)}</div>` : ''}</div>
  ${
    b
      ? `<div class="notice"><b>${gambleSummary(b)}</b>
    <div>${b.lines.map((l) => NAMES[l]).join(' · ')}</div>
    <div>${[b.fruit, b.other].map((f, i) => `${FRUITS[f]} ${b.collected[f]}/${i ? b.otherGoal : b.goal}`).join(' · ')}</div>
    ${b.coinStake === undefined ? '' : `<div>Staked ${exact(b.coinStake)} coins · Returned ${exact(b.coinReturn!)} · +${exact(b.scoreBonus!)} score</div><div>${FRUITS[b.fruit]} tiers · ${b.tierChange! > 0 ? '+' : ''}${b.tierChange}</div>`}
    <div>Stake ${exact(b.stake)} ${FRUITS[b.fruit]} × ${b.multiplier} · Returned ${exact(b.payout)}</div></div>`
      : ''
  }
  ${
    [...r.hits, ...(r.juiceHits ?? [])]
      .map(
        (
          h,
        ) => `<article><b style="color:${colors[h.fruit]}">${hitName(h)}</b> ${h.tier ? `· ${h.tier} upgrade tier${h.tier === 1 ? '' : 's'}` : ''}
    ${h.wilds?.length ? `<p>Wild Cherry → ${FRUITS[h.fruit]} on wheel${h.wilds.length > 1 ? 's' : ''} ${h.wilds.map((i) => i + 1).join(', ')}</p>` : ''}
    ${h.zest ? `<p>Zest ×${h.zest} on this line</p>` : ''}
    ${h.tierBonus ? `<p>Matching fruit +${h.tierBonus}%</p>` : ''}
    ${h.multiplier ? `<p>Wheel and task effects ×${h.multiplier} included</p>` : ''}
    ${h.royal ? `<p>Royal Fortune ×${h.royal} included</p>` : ''}
    ${h.echo ? `<p>${amount(h.gross - h.echo)} base + ${amount(h.echo)} from grape retriggers</p>` : ''}
    <p>${h.blocked ? heldMessage : `${amount(h.gross)} gross ${h.fee ? `− ${amount(h.fee)} all-held fee` : ''} = ${amount(h.paid)} ${r.juiceLine === h.line ? FRUITS[h.fruit] + ' juice' : r.coinWin===undefined?FRUITS[h.fruit]:'coins'}`}</p>
    ${h.bonus.some(Boolean) ? `<p>${h.fruit === 1 ? 'Refund' : 'Juice Splash'} ${tankAmounts(h.bonus)}</p>` : ''}
    ${h.rescue ? `<p>Includes ${amount(h.rescue.amount)} extra ${FRUITS[h.rescue.fruit]} juice for the lowest tank.</p>` : ''}</article>`,
      )
      .join('') || '<p>No matching streaks.</p>'
  }
  ${r.offer?.overflow ? `<p>Overflow · ${exact(r.offer.overflow)} ${FRUITS[r.offer.fruit]} reserved for the next challenge.</p>` : ''}
  ${r.completed.map((t) => `<p>Completed · ${taskName(t)} +${drop(t.fruit)}${t.reward}${t.bonus ? ' · Bonus ' + tankAmounts(t.bonus) : ''}${t.special ? '<br><b>' + durationText(t.fruit) + ' · ' + boosts[t.fruit] + '</b>' : ''}</p>`).join('')}
  ${r.expired.map((t) => `<p>Expired · ${taskName(t)}</p>`).join('')}
  <button class="primary" data-open="paytable">Paytable</button>`
}
export function inspect(g: Game, i: number, row: number, percent = 0, choosing: JuiceMode = null) {
  const r = rulesFor(g)
  const locked = g.locks.includes(i)
  const plan = lockPreview(g, i, percent)
  const w = g.wheels[i],
    k = slot(w, row),
    f = w.strip[k]
  const base = w.tiers[k],
    tier = displayTier(w, k),
    discount = plan.discount,
    next = base >= MAX_TIER ? null : upgradeCost(base, discount, r)
  const destination = plan.transfers.find((t) => t.fruit === f)
  const orange = tier && concentrate(g, i, row)
  const power = f === 0 ? 'zest' : f === 4 ? 'flavor' : 'royal'
  const value = orange ? effectivePower(g, i, row, power) : undefined
  const spent = g.pours.find((t) => t.wheel === i && t.row === row)
  const names = ['Top', 'Middle', 'Bottom']
  function hint() {
    if (g.last?.offer?.overflow) return 'Pump returns after Overflow.'
    if (choosing === 'invest') {
      if (next === null) return 'Pump skips this copy and looks for another of the same fruit.'
      if (!plan.ready) return 'Upgrades are unavailable for this wheel.'
      if (!destination) return 'Insufficient juice after any reserved challenge stake.'
      if (destination.row !== row)
        return `The ${names[destination.row].toLowerCase()} ${FRUITS[f]} gets the juice first.`
      const target = displayTier(plan.wheel, k)
      const result = target === tier ? `Base tier ${plan.wheel.tiers[k]} (power stays at Tier ${tier})` : `Tier ${target}`
      return `Pump for ${exact(destination.amount)} juice and ${exact(pumpCoinFee(g, plan.wheel.tiers[k]))} coins → ${result}. ${exact(plan.juice[f])} left in the tank.${destination.saved ? ` Save ${exact(destination.saved)} juice.` : ''}`
    }
    if (spent) return `Absorbed ${exact(spent.amount)} juice. This copy keeps the upgrade when it moves.`
    return 'Pump once per turn on any reel. The coin fee depends on the destination tier.'
  }
  return `<div class="identify" style="--juice:${colors[f]}">${pic(f, tier)}
    <div><h3>${FRUITS[f]}</h3><b>Wheel ${i + 1} · ${names[row]}</b>
    <p>${drop(f)} ${'+' + (1 + base) + ' juice on the Juice Line · +' + (5 * base) + '% on matches'}</p></div></div>
    <div class="growth" style="--juice:${colors[f]}">
      <div><b>${tier ? UPGRADES[f] + ' · Tier ' + tier : 'Fresh'}</b><span>${next === null ? 'Max tier' : `Next · ${amount(next)} ${drop(f)}`}</span></div>
      ${tier > base ? `<small>Base tier ${base} · Pump uses this tier. The blue badge shows the boosted power.</small>` : ''}
      ${discount && next !== null ? `<small class="saving">Task boost · ${discount}% off Pump juice</small>` : ''}
      ${next === null ? '' : `<small>Next tier · ${exact(pumpCoinFee(g, base + 1))} coins plus juice</small>`}
      <small>${hint()}</small>
      ${w.module ? `<small>Wheel · ${perkLabel(w)}</small>` : ''}
    </div>
    <p><b>${UPGRADES[f]}</b> · ${powers[f]}</p><p>${tier ? '' : 'At Tier 1 · '}${effect(f, tier || 1, r, value)}</p>${orange ? `<p style="color:${colors[1]}">Includes +${orange.percent}% from Orange on wheel ${orange.wheel + 1} · ${names[orange.row]}</p>` : ''}
    <button class="guide-link" data-guide="${f}" data-tier="${tier || 1}">See ${FRUITS[f]} examples →</button>
    <p>${w.strip.filter((n) => n === f).length} of ${w.strip.length} symbols on this wheel. This copy keeps its own tier.</p>
    <button class="primary" data-wheel="${i}" ${choosing ? 'hidden' : ''} ${cooling(g, i) ? 'disabled' : ''}>${cooling(g, i) ? 'Cooling down' : locked ? 'Unlock' : 'Lock'} wheel ${i + 1}</button>`
}
export const modal = () => el<HTMLDialogElement>('#modal')
let stopWatching: (() => void) | undefined
export function openDialog(title: string, html: string, kind: string, anchor?: HTMLElement) {
  const dlg = modal()
  stopWatching?.()
  // Keep the example, expanded questions and current page when following a rules link.
  let back = dlg.open ? dlg.querySelector<HTMLButtonElement>('.rules-return') : null
  if (dlg.open && dlg.classList.contains('rulebook') && kind !== 'rulebook') {
    const contents = [...dlg.childNodes]
    const focus = document.activeElement
    back = document.createElement('button')
    back.className = 'rules-return'
    back.textContent = '‹ Rules'
    back.onclick = () => {
      stopWatching?.()
      dlg.className = 'rulebook'
      dlg.setAttribute('aria-label', 'How to play')
      dlg.replaceChildren(...contents)
      if (focus instanceof HTMLElement) focus.focus({ preventScroll: true })
      stopWatching = watchDialog(dlg)
    }
  }
  dlg.setAttribute('aria-label', title)
  dlg.className = kind
  dlg.style.removeProperty('left')
  dlg.style.removeProperty('top')
  dlg.innerHTML = `<div class="window-head"><h2>${title}</h2><button id="close" aria-label="Close">${icon('x')}</button></div><div class="body">${html}</div>`
  if (back && kind !== 'rulebook') {
    dlg.querySelector('.window-head')!.prepend(back)
    back.focus({ preventScroll: true })
  }
  if (!dlg.open) dlg.showModal()
  stopWatching = watchDialog(dlg, anchor)
}
