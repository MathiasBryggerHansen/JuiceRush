import { rulesFor, modifier } from '../engine/levels'
import { boosts } from '../engine/effects'
import { perkLabel } from './perks'
import { triggerRates, type Gamble } from '../engine/legendary'
import {
  FRUITS,
  NAMES,
  RULES,
  UPGRADES,
  livesLeft,
  lockPreview,
  overflowRisks,
  slot,
  upgradeCost,
  withdrawalValue,
  type JuiceMode,
  type Game,
  type Hit,
  type Task,
} from '../engine/game'
import { effect, powers, powerGuide } from './powers'
import { colors } from '../render/fruit'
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
  return t.kind === 'collect'
    ? `Collect ${t.goal} ${name}`
    : t.kind === 'include'
      ? `Use ${t.goal} ${name} in one spin`
      : `Match ${t.goal} ${name} in a row`
}
export function tankAmounts(xs: number[]) {
  return (
    xs
      .map((n, f) =>
        n
          ? `<span class="currency" title="${FRUITS[f]} ${n}" style="--juice:${colors[f]}">${drop(f)} ${amount(n)}</span>`
          : '',
      )
      .filter(Boolean)
      .join(' ') || '0'
  )
}

const hitName = (h: Hit) =>
  `${NAMES[h.line]} · Wheels ${h.start + 1}–${h.start + h.length} · ${h.length} ${plural[h.fruit]}`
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
  <div data-pane="payouts" hidden>${payouts(g.recent, r)}</div>
  <div data-pane="legendary" hidden><p>Overflow goes first. If no tank overflows, each fruit gets one chance based on its longest paid match. The odds below include that tank’s pre-spin Overflow rate in percentage points.</p>
    ${chance === 1 ? '<p><b>Overflow is guaranteed at these balances. Optional challenges are unavailable.</b></p>' : ''}
    <p>Each tier in the match adds ${0.25 * modifier(g, 'payout')}× to the stake multiplier. A substitute Cherry adds no tiers.</p>
    <p>Land both targets in one spin. Locked fruit already counts. An orange glow marks each fruit that counts on your selected lines.</p>
    <p>Winning adds ${r.legendaryBonus} juice to each tank marked by the bonus drops. The staked fruit determines how many tanks receive juice, including in Royal and Overflow challenges.</p>
    <p><b>Royal Challenge</b> · An upgraded Blueberry match can offer harder targets with a ${5 * modifier(g, 'payout')}× base return. You can decline it for free.</p>
    ${FRUITS.map((name, f) => `<div class="odds-row" style="--juice:${colors[f]}">${pic(f)}<div><b style="color:var(--juice)">${name}</b>${stakeTip(triggerRates(f, risks))}</div></div>`).join('')}
  </div>
  <div data-pane="lives" hidden>
    <div class="notice press-status">${strawberries(lives, r.pressLives)}<b>Juice Press · ${lifeCount(lives)}</b></div>
    <p>You start each run with <b>three fresh strawberries</b>. Each Juice Press refill dries up one strawberry, even if it fills several tanks. Each low tank gets its highest current ticket cost plus ${r.press} juice. Refills don’t use a spin.</p>
    <h3>When to use a life</h3>
    <p>Use <b>Swap lines</b> to find an affordable ticket for free. If none of the ten combinations is affordable, choose <b>Juice Press</b> to refill low tanks.</p>
    <h3>Automatic refills</h3>
    <p>After a spin with a juiced wheel, the Press spends one life if you can’t afford any combination and have no Legendary offer. If you drained the last copy of a fruit, the Press also covers any shortfall for one revival and up to three crossings after the spin. Both refills together cost just one life.</p>
    <h3>After the last strawberry</h3>
    <p>Keep playing with your remaining juice. The Press can’t refill any more tanks. If you can’t afford a spin, try <b>Drain</b> if available or start a <b>New run</b> with three fresh lives.</p>
  </div>
  <button class="breakdown-link" data-open="last">${icon('book')} Spin breakdown →</button>`
}
function payouts(hits: Hit[], r: typeof RULES) {
  return `${hits.length ? `<div class="notice"><b>Most recent matches</b>${hits.map((h) => `<div>${hitName(h)} · +${amount(h.paid)}</div>`).join('')}</div>` : ''}
    <p>Match three or more in a row anywhere on a selected line. These are base payouts before powers or fees. Each extra winning line adds ${r.extraLine}× to the combo.</p>
    <div class="paygrid"><table><thead><tr><th>Fruit</th><th>Cost</th>${r.streak
      .slice(3)
      .map((x, i) => `<th>${i + 3}<span> in row</span><small>×${x}</small></th>`)
      .join('')}</tr></thead>
    <tbody>${FRUITS.map(
      (
        name,
        f,
      ) => `<tr><th aria-label="${name}" style="color:${colors[f]}"><button data-guide="${f}" aria-label="Explore ${name} powers">${pic(f)}<span>${name}</span></button></th><td>${r.cost[f]}</td>
      ${r.streak
        .slice(3)
        .map(
          (x, i) =>
            `<td class="${hits.some((h) => h.fruit === f && h.length === i + 3) ? 'hit' : ''}">${amount(Math.round(r.base[f] * x))}</td>`,
        )
        .join('')}</tr>`,
    ).join('')}</tbody></table></div>
    <p>Cost is juice per crossing. Choose a fruit above to see its powers.</p>`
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
  const payment = r.free ? 'On the house · Free spin' : b ? `Staked ${exact(b.stake)} ${FRUITS[b.fruit]} juice` : `Paid ${tankAmounts(r.cost)}`
  return `<div class="notice"><b>Spin ${g.stats.spins} · ${r.combo}× combo</b><div>${payment}</div>${r.boosts ? '<div>Boosts · ' + r.boosts.map(f => boosts[f]).join(' + ') + '</div>' : ''}${r.legacyJuice ? '<small>This spin was played before juice amounts were halved.</small>' : ''}${r.absorbed.some(Boolean) ? `<div>Absorbed ${tankAmounts(r.absorbed)}</div>` : ''}${r.withdrawn ? `<div>Drained ${tankAmounts(r.withdrawn)}</div>` : ''}<div>Won ${tankAmounts(r.rewards)}</div>${r.flavor ? `<div>Includes Kiwi Flavor before payment · ${tankAmounts(r.flavor)}</div>` : ''}${r.refill ? `<div>Juice Press ${tankAmounts(r.refill)}</div>` : ''}</div>
  ${
    b
      ? `<div class="notice"><b>${gambleSummary(b)}</b>
    <div>${b.lines.map((l) => NAMES[l]).join(' · ')}</div>
    <div>${[b.fruit, b.other].map((f, i) => `${FRUITS[f]} ${b.collected[f]}/${i ? b.otherGoal : b.goal}`).join(' · ')}</div>
    <div>Stake ${exact(b.stake)} ${FRUITS[b.fruit]} × ${b.multiplier} · Returned ${exact(b.payout)}</div></div>`
      : ''
  }
  ${
    r.hits
      .map(
        (
          h,
        ) => `<article><b style="color:${colors[h.fruit]}">${hitName(h)}</b> ${h.tier ? `· ${h.tier} upgrade tier${h.tier === 1 ? '' : 's'}` : ''}
    ${h.wilds?.length ? `<p>Wild Cherry → ${FRUITS[h.fruit]} on wheel${h.wilds.length > 1 ? 's' : ''} ${h.wilds.map((i) => i + 1).join(', ')}</p>` : ''}
    ${h.zest ? `<p>Zest ×${h.zest} on this zigzag</p>` : ''}
    ${h.multiplier ? `<p>Wheel and task effects ×${h.multiplier} included</p>` : ''}
    ${h.royal ? `<p>Royal Fortune ×${h.royal} included</p>` : ''}
    ${h.echo ? `<p>${amount(h.gross - h.echo)} base + ${amount(h.echo)} from grape retriggers</p>` : ''}
    <p>${h.blocked ? 'HELD — MUST IMPROVE' : `${amount(h.gross)} gross ${h.fee ? `− ${amount(h.fee)} all-held fee` : ''} = ${drop(h.fruit)} ${amount(h.paid)}`}</p>
    ${h.bonus.some(Boolean) ? `<p>${h.fruit === 1 ? 'Refund' : 'Juice Splash'} ${tankAmounts(h.bonus)}</p>` : ''}
    ${h.rescue ? `<p>Includes ${amount(h.rescue.amount)} extra ${FRUITS[h.rescue.fruit]} juice for the lowest tank.</p>` : ''}</article>`,
      )
      .join('') || '<p>No matching streaks.</p>'
  }
  ${r.offer?.overflow ? `<p>Overflow · ${exact(r.offer.overflow)} ${FRUITS[r.offer.fruit]} reserved for the next challenge.</p>` : ''}
  ${r.completed.map((t) => `<p>Completed · ${taskName(t)}${t.special ? ' · Earned ' + boosts[t.fruit] : ''} +${drop(t.fruit)}${t.reward}${t.bonus ? ' · Bonus ' + tankAmounts(t.bonus) : ''}</p>`).join('')}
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
  const tier = w.tiers[k],
    discount = f === 1 ? plan.baseDiscount : plan.discount,
    next = upgradeCost(tier, discount, r)
  const destination = plan.transfers.find((t) => t.fruit === f)
  const dry = w.dry?.[k]
  const spent = g.pours.find((t) => t.wheel === i && t.row === row)
  const names = ['Top', 'Middle', 'Bottom']
  function hint() {
    if (g.last?.offer?.overflow) return 'Pump and Drain return after Overflow.'
    if (choosing === 'withdraw' && !dry) return 'Press Drain below this wheel to drain all its live fruit.'
    if (choosing === 'invest') {
      if (!plan.ready) return 'Upgrades are unavailable for this wheel.'
      if (!destination) return 'No affordable tier after reserving the spin cost or stake.'
      if (destination.row !== row)
        return `The ${names[destination.row].toLowerCase()} ${FRUITS[f]} gets the juice first.`
      return `Pump for ${exact(destination.amount)} → Tier ${tier + destination.gained}. ${exact(plan.juice[f])} left in the tank.${destination.saved ? ` Save ${exact(destination.saved)} juice.` : ''}`
    }
    if (dry)
      return 'No cost, matches, tasks or collections. Pay the next tier’s price to revive this copy. Reserve its spin cost too.'
    if (spent) return `Absorbed ${exact(spent.amount)} juice. This copy keeps the upgrade when it moves.`
    return 'You can Pump once and Drain once per turn. Both actions are independent of locks.'
  }
  return `<div class="identify ${dry ? 'dry' : ''}" style="--juice:${colors[f]}">${pic(f, tier, dry)}
    <div><h3>${FRUITS[f]}</h3><b>Wheel ${i + 1} · ${names[row]}</b>
    <p>${drop(f)} ${dry ? 'Inactive · costs 0' : r.cost[f] + ' juice per line'}</p></div></div>
    <div class="growth" style="--juice:${colors[f]}">
      <div><b>${dry ? 'Shrivelled · Tier 0' : tier ? UPGRADES[f] + ' · Tier ' + tier : 'Fresh'}</b><span>Next · ${amount(next)} ${drop(f)}</span></div>
      ${discount ? `<small class="saving">${plan.baseDiscount ? 'Total' : 'Orange'} · ${discount}% off Pump</small>` : ''}
      ${dry ? '' : `<small>Drain <b>+${exact(withdrawalValue(f, tier, w.prices?.[k], r))} ${FRUITS[f]}</b> from this fruit.</small>`}
      <small>${hint()}</small>
      ${w.passive ? `<small>Wheel · ${perkLabel(w)}</small>` : ''}
    </div>
    ${dry ? '' : `<p><b>${UPGRADES[f]}</b> · ${powers[f]}</p><p>${tier ? '' : 'At Tier 1 · '}${effect(f, tier || 1, r)}</p>`}
    <button class="guide-link" data-guide="${f}" data-tier="${tier || 1}">See ${FRUITS[f]} examples →</button>
    <p>${w.strip.filter((n) => n === f).length} of ${w.strip.length} symbols on this wheel. This copy keeps its own tier.</p>
    <button class="primary" data-wheel="${i}" ${choosing ? 'hidden' : ''} ${w.cooldown ? 'disabled' : ''}>${w.cooldown ? 'Cooling down' : locked ? 'Unlock' : 'Lock'} wheel ${i + 1}</button>`
}
export const modal = () => el<HTMLDialogElement>('#modal')
export function openDialog(title: string, html: string, kind: string, anchor?: HTMLElement) {
  const dlg = modal()
  // Keep the example, expanded questions and scroll position when following a rules link.
  let back = dlg.open ? dlg.querySelector<HTMLButtonElement>('.rules-return') : null
  if (dlg.open && dlg.classList.contains('rulebook') && kind !== 'rulebook') {
    const contents = [...dlg.childNodes]
    const scroll = dlg.scrollTop
    const focus = document.activeElement
    back = document.createElement('button')
    back.className = 'rules-return'
    back.textContent = '‹ Rules'
    back.onclick = () => {
      dlg.className = 'rulebook'
      dlg.setAttribute('aria-label', 'How to play')
      dlg.replaceChildren(...contents)
      dlg.scrollTop = scroll
      if (focus instanceof HTMLElement) focus.focus({ preventScroll: true })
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
  dlg.scrollTop = 0
  if (anchor && innerWidth > 730) {
    const b = anchor.getBoundingClientRect()
    const { width, height } = dlg.getBoundingClientRect()
    const x = b.right + width + 18 > innerWidth ? b.left - width - 12 : b.right + 12
    dlg.style.left = Math.max(10, x) + 'px'
    dlg.style.top = Math.max(10, Math.min(innerHeight - height - 10, b.top - 15)) + 'px'
  }
}
