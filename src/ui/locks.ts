import './locks.css'
import { perkLabel, upgradeArt } from './perks'
import {
  canPreviewJuice,
  canWithdraw,
  FRUITS,
  lockPreview,
  kiwiFlavor,
  withdrawPreview,
  slot,
  sum,
  type Game,
  type JuiceMode,
  type Transfer,
} from '../engine/game'
import { collectionFruits } from '../engine/collection'
import { loadLevel } from '../fx/pour'
import { previewRisk, renderBalance } from './overflow'
import { colors, displayTier } from '../render/fruit'
import { amount, coin, el, icon, many } from './layout'

const orangeSaving = (label: string, compact = false) =>
  `<em class="orange-saving" style="color:${colors[1]}">${compact ? label : '(' + label + ')'}</em>`

function modeButton(
  button: HTMLButtonElement,
  active: boolean,
  enabled: boolean,
  used: boolean,
  overflow: boolean,
) {
  const name = button.querySelector('strong')!.textContent
  const hint = active
    ? 'Cancel preview [Esc]'
    : used
      ? 'Used this turn'
      : overflow
        ? 'After Overflow'
        : enabled
          ? 'Preview all wheels'
          : 'No live fruit'
  button.disabled = !enabled
  button.classList.toggle('used', used)
  button.setAttribute('aria-pressed', String(active))
  button.title = `${name} · ${hint}`
  button.setAttribute('aria-label', button.title)
}

export function renderLocks(
  g: Game,
  busy: boolean,
  percent = 0,
  choosing: JuiceMode = null,
  focus = g.locks.length === 1 ? g.locks[0] : -1,
  phase: 'preview' | 'confirm' | 'commit' = 'preview',
) {
  const draining = choosing === 'withdraw'
  const pumping = choosing === 'invest'
  const committing = phase === 'commit'
  const confirming = phase === 'confirm'
  const overflow = !!g.last?.offer?.overflow
  modeButton(el('#juice'), pumping, !busy && canPreviewJuice(g), !!g.pours.length, overflow)
  modeButton(el('#withdraw'), draining, !busy && canWithdraw(g), !!g.withdrawn, overflow)

  // Badges compare all wheels. Tank, ticket and task projections describe just one.
  type Plan = ReturnType<typeof lockPreview> | ReturnType<typeof withdrawPreview>
  const plans = g.wheels.map((_, i): Plan | undefined => {
    if (!choosing || (committing && i !== focus)) return
    return draining ? withdrawPreview(g, i) : lockPreview(g, i, percent)
  })
  const playing = percent || overflow ? { ...g, boosts: undefined } : g
  many('#perks button').forEach((button, i) => {
    const w = g.wheels[i]
    button.disabled = busy
    button.innerHTML = w.module ? upgradeArt(w.module) : ''
    button.title = 'Wheel ' + (i + 1) + ' · ' + perkLabel(w)
    button.setAttribute('aria-label', button.title)
  })
  const plan = plans[focus]
  const spin = el('#spin')
  spin.classList.toggle('dry-warning', draining)
  spin.classList.toggle('pump-preview', pumping)
  let projected = g
  if (choosing) {
    const action = draining ? 'Drain' : 'Pump'
    let heading = `${action} preview`
    let hint = draining ? 'Choose a coin amount' : 'Pick a wheel to preview its cost'
    if (!plans.some((p) => p?.transfers.length)) hint = draining ? 'No fruit to sell' : 'No upgrades available'
    if (plan?.transfers.length) {
      const wheels = [...g.wheels]
      wheels[focus] = plan.wheel
      projected = { ...g, wheels, juice: plan.juice }
      if (!percent && !committing) previewRisk(g, projected, draining)
      const total = sum(plan.transfers.map((t) => t.amount))
      const saved = sum(plan.transfers.map((t) => t.saved))
      heading = `${action} wheel ${focus + 1}`
      if (confirming) heading = 'Tap again to confirm'
      hint = `${draining ? '+' : '−'}${amount(total)} ${draining?'coins':'juice'}`
      if (draining) hint += ' · '+(plan.wheel.module==='immortality'?'Keep fruit':'Sell fruit')
      if (saved) hint += ` · Save ${amount(saved)} juice`
      const orange = 'orangeSavings' in plan ? sum(plan.orangeSavings) : 0
      if (orange) hint += ' ' + orangeSaving(`${amount(orange)} from Orange`)
    }
    spin.innerHTML = `<span>${heading}</span><small>${hint}</small>`
    spin.title = spin.querySelector('small')!.textContent!
  }
  const gauges: string[] = []
  many('.cell').forEach((cell) => {
    const i = Number(cell.dataset.i),
      row = Number(cell.dataset.r)
    const w = g.wheels[i],
      k = slot(w, row),
      f = w.strip[k]
    const base = w.tiers[k],
      tier = displayTier(w, k),
      dry = w.dry?.[k]
    const candidate = plans[i]
    const pump = candidate && 'shortfalls' in candidate ? candidate : undefined
    const t = candidate?.transfers.find((t) => t.row === row)
    const short = pump?.shortfalls[row]
    const orange = pump?.orangeSavings[row]
    const text = `${FRUITS[f]} on wheel ${i + 1}, ${['top', 'middle', 'bottom'][row]}`
    const status = dry ? 'shrivelled, inactive until Tier 1' : tier ? 'tier ' + tier : 'fresh'
    let details = tier > base ? `power tier ${tier}, base tier ${base}` : status
    if (f === 2 && tier)
      details +=
        ', collects 1 of each per line · ' +
        collectionFruits(f, tier)
          .map((id) => FRUITS[id])
          .join(', ')
    const rate = f === 1 ? pump?.baseDiscount : pump?.discount
    if (rate) details += `, ${rate}% Pump discount`
    if (short) details += `, need ${short} more juice for ${tier > base ? 'base ' : ''}tier ${base + 1}`
    let forecast = ''
    if (t && pump) {
      const target = displayTier(pump.wheel, k)
      const purchased = pump.wheel.tiers[k]
      // When a reel already grants the destination power, only the base tier changes.
      const baseOnly = target === tier
      const from = dry ? 'Dry' : baseOnly ? base : tier
      const to = baseOnly ? purchased : target
      const boosted = !baseOnly && target > purchased
      const saving = orange ? orangeSaving('−' + amount(orange), baseOnly) : ''
      forecast = `<strong class="tier-change">
        ${baseOnly ? `<small>Base ${saving}</small>` : ''}
        <span class="tier-path"><span class="tier-source${dry ? ' revival' : ''}">${from}</span>${icon('advance')}<i class="destination${boosted ? ' boosted' : ''}">${to}</i></span>
        ${baseOnly ? '' : saving}
        <span class="meter"></span>
      </strong>`
      details += `, spend ${t.amount} to upgrade ${baseOnly ? 'base ' : ''}tier from ${from} to ${to}`
      if (baseOnly) details += ` (power stays at tier ${tier})`
      else if (target > purchased || tier > base) details += ` (base tier ${purchased})`
      if (t.saved) details += `, saving ${t.saved}`
    } else if (t) details += `, sell for ${t.amount} coins`
    if (orange) details += ` (${orange} from Orange)`
    cell.disabled = busy
    cell.setAttribute('aria-label', `Inspect ${text}, ${details}`)
    cell.title = tier || t || dry || short ? `${FRUITS[f]} · ${details}` : ''
    cell.style.setProperty('--juice', colors[f])
    if ((!tier && !t && !dry && !short) || (busy && !g.locks.includes(i))) return
    let state = dry ? 'inactive' : ''
    let badge = dry ? '<strong>Dry</strong>' : ''
    if (short) {
      state = 'shortfall'
      badge = `<strong>${amount(short)} short</strong>`
    } else if (t) {
      state = draining ? 'forecast reclaim' : 'forecast'
      badge = draining
        ? `<strong>+${amount(t.amount)}</strong>`
        : forecast
    }
    gauges.push(`<div aria-hidden="true" class="gauge ${state}" data-wheel-index="${i}" data-fruit="${f}" style="grid-area:${row + 1}/${i + 1};--juice:${colors[f]};--fill:0%">
      ${badge}
      <b class="${tier ? 'rank' : ''}${tier > base ? ' boosted' : ''}" ${!tier ? 'hidden' : ''}><i>${tier || ''}</i></b></div>`)
  })
  const reels = many('.reel')
  const cancel = el('#cancel-pump')
  cancel.hidden = !confirming
  if (confirming) reels[focus].prepend(cancel)
  many('.hold').forEach((b, i) => {
    const locked = g.locks.includes(i),
      wait = !choosing && g.wheels[i].cooldown
    const plan = plans[i]
    const target = !!plan
    reels[i].classList.toggle('held', locked)
    reels[i].dataset.upgrade = g.wheels[i].module ?? ''
    reels[i].classList.toggle('previewed', target && i === focus)
    const selected = confirming && i === focus
    b.classList.toggle('confirm-pump', selected)
    if (target) b.removeAttribute('aria-pressed')
    else b.setAttribute('aria-pressed', String(locked))
    b.classList.toggle('can-juice', target)
    b.classList.toggle('can-drain', target && draining)
    const sale = draining && plan ? sum(plan.transfers.map((t) => t.amount)) : undefined
    b.classList.toggle('large-sale', sale !== undefined && sale >= 1000)
    const action = target ? (draining ? 'Drain' : 'Pump') : locked ? 'Unlock' : 'Lock'
    let label = wait ? 'Cooling down for one spin' : `${action} wheel ${i + 1}`
    if (pumping && !committing) label = (selected ? 'Confirm ' : 'Preview ') + label
    if (sale !== undefined) label += ` for ${sale.toLocaleString('en-US')} coins`
    const hint = target
      ? plan.transfers.map((t) =>
          draining
            ? `${FRUITS[t.fruit]} +${amount(t.amount)} coins`
            : `${FRUITS[t.fruit]} −${amount(t.amount)} to gain ${t.gained} tier${t.gained === 1 ? '' : 's'}`,
        )
      : []
    const flavor = !target && !wait ? sum(kiwiFlavor(playing, [i]).income) : 0
    b.classList.toggle('has-flavor', !!flavor)
    if (flavor) hint.push('Kiwi Flavor +' + flavor + ' juice when locked')
    b.title = [label, ...hint].join(' · ')
    b.setAttribute('aria-label', b.title)
    b.disabled = busy || wait || (target && !plan.transfers.length)
    if (selected) b.innerHTML = icon('check') + ' Confirm'
    else if (sale !== undefined) b.innerHTML = coin + '+' + amount(sale)
    else if (wait) b.innerHTML = icon('clock') + ' Wait'
    else b.innerHTML = icon(target ? 'up' : locked ? 'lock' : 'unlock') + ' ' + action
  })
  el('#gauges').innerHTML = gauges.join('')
  many('.tank').forEach((tank, f) => {
    const delta = (plan?.juice[f] ?? g.juice[f]) - g.juice[f]
    tank.classList.remove('drained', 'flavored')
    tank.classList.toggle('forecast', !!delta)
    tank.classList.toggle('returning', !!delta && draining)
    if (delta < 0 && !committing) {
      // The glass saturates at high balances. Stripe the fraction of the visible juice being spent.
      const fill = loadLevel(g.juice[f]) * 100
      tank.style.setProperty('--filled', fill + '%')
      tank.style.setProperty('--spent', (-delta / g.juice[f]) * fill + '%')
    } else {
      tank.style.removeProperty('--filled')
      tank.style.removeProperty('--spent')
    }
    tank.querySelector('.spend')!.textContent = delta ? (delta > 0 ? '+' : '−') + amount(Math.abs(delta)) : ''
    renderBalance(tank, g.juice[f],g)
  })
  if (!busy && !choosing) previewFlavor(playing)
  return projected
}

export function beginWithdrawal(transfers: Transfer[]) {
  el('#spin').innerHTML = '<span>Draining…</span>'
  many('.hold')[transfers[0].wheel].innerHTML = icon('drop') + ' Drain'
  many('.gauge.reclaim').forEach((gauge) => gauge.classList.add('emptying'))
}

// Only a confirmed pour activates the bars and tank effects.
export function beginPour(transfers: Transfer[]) {
  const index = transfers[0].wheel
  const gauges = many(`.gauge.forecast[data-wheel-index="${index}"]`)
  const tanks = many('.tank')
  many('.gauge.shortfall').forEach((badge) => badge.remove())
  tanks.forEach((tank) => tank.classList.remove('forecast'))
  for (const gauge of gauges) {
    gauge.classList.replace('forecast', 'pouring')
    tanks[Number(gauge.dataset.fruit)].classList.add('drained')
  }
  el('#spin').innerHTML = '<span>Pumping up…</span>'
  const button = many('.hold')[index]
  button.innerHTML = icon('drop') + ' Filling'
  return (fruit: number, progress: number, tier: number, boosted: boolean, arrived: boolean) => {
    const gauge = gauges.find((g) => Number(g.dataset.fruit) === fruit)!
    if (gauge.classList.contains('arrived')) return
    gauge.style.setProperty('--fill', progress * 100 + '%')
    if (!arrived) return
    const target = gauge.querySelector('.destination')!.getBoundingClientRect()
    gauge.classList.add('arrived')
    const badge = gauge.querySelector('b')!
    badge.hidden = false
    badge.classList.add('rank')
    badge.classList.toggle('boosted', boosted)
    badge.querySelector('i')!.textContent = String(tier)
    const end = badge.getBoundingClientRect()
    const dx = target.x + target.width / 2 - end.x - end.width / 2
    const dy = target.y + target.height / 2 - end.y - end.height / 2
    badge.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${target.width / end.width})` },
      { transform: 'scale(1.22)', offset: 0.68, filter: 'brightness(1.4)' },
      { transform: 'scale(1)' },
    ], { duration: 320, easing: 'ease-out' })
  }
}

// Overlay the existing tank forecasts without buying a lock or changing a ticket.
export function previewFlavor(g: Game, hover = -1) {
  const locks =
    hover >= 0 && !g.wheels[hover].cooldown && !g.locks.includes(hover) ? [...g.locks, hover] : g.locks
  const { income, sources } = kiwiFlavor(g, locks)
  const gauges = el('#gauges')
  gauges.querySelectorAll('.flavor-cell').forEach((node) => node.remove())
  const cells = new Map<string, number>()
  for (const { cells: neighbors, amount } of sources) {
    for (const { wheel, row } of neighbors) {
      const area = row + 1 + '/' + (wheel + 1)
      cells.set(area, (cells.get(area) ?? 0) + amount)
    }
  }
  cells.forEach((value, area) => {
    gauges.insertAdjacentHTML(
      'beforeend',
      `<div aria-hidden="true" class="flavor-cell" style="grid-area:${area}"><b>+${value}</b></div>`,
    )
  })
  many('.tank').forEach((tank, f) => {
    tank.classList.toggle('flavored', !!income[f])
    tank.classList.toggle('returning', !!income[f])
    tank.querySelector('.spend')!.textContent = income[f] ? '+' + income[f] : ''
  })
}
