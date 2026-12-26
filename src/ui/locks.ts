import './locks.css'
import { perkLabel, upgradeArt } from './perks'
import {
  cooling,
  concentrate,
  canPreviewJuice,
  FRUITS,
  lockPreview,
  kiwiFlavor,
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

function modeButton(g: Game, active: boolean, busy: boolean) {
  const button = el<HTMLButtonElement>('#juice')
  const enabled = !busy && canPreviewJuice(g)
  const name = button.querySelector('strong')!.textContent
  const hint = g.freeSpins
    ? 'Unlocks after the free spins'
    : active
      ? 'Cancel preview [Esc]'
      : g.pours.length
        ? 'Used this turn'
        : g.last?.offer?.overflow
          ? 'After Overflow'
          : enabled
            ? 'Preview all wheels'
            : 'No live fruit'
  button.disabled = !enabled
  button.classList.toggle('free-spin', !!g.freeSpins)
  button.classList.toggle('used', !!g.pours.length)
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
  const pumping = choosing === 'invest'
  const committing = phase === 'commit'
  const confirming = phase === 'confirm'
  const overflow = !!g.last?.offer?.overflow
  modeButton(g, pumping, busy)

  // Badges compare all wheels. Tank, ticket and task projections describe just one.
  type Plan = ReturnType<typeof lockPreview>
  const plans = g.wheels.map((_, i): Plan | undefined => {
    if (!choosing || (committing && i !== focus)) return
    return lockPreview(g, i, percent)
  })
  const playing = percent || overflow ? { ...g, boosts: undefined } : g
  many('#perks button').forEach((button, i) => {
    const w = g.wheels[i]
    button.disabled = busy
    button.classList.toggle('latched', g.locks.includes(i))
    button.innerHTML = w.module ? upgradeArt(w.module) : ''
    button.title = 'Wheel ' + (i + 1) + ' · ' + perkLabel(w)
    button.setAttribute('aria-label', button.title)
  })
  const plan = plans[focus]
  const spin = el('#spin')
  spin.classList.toggle('pump-preview', pumping)
  let projected = g
  if (choosing) {
    const action = 'Pump'
    let heading = `${action} preview`
    let hint = 'Pick a wheel to preview its cost'
    if (!plans.some((p) => p?.transfers.length)) hint = 'No upgrades available'
    if (plan?.transfers.length) {
      const wheels = [...g.wheels]
      wheels[focus] = plan.wheel
      projected = { ...g, wheels, juice: plan.juice }
      if (!percent && !committing) previewRisk(g, projected)
      const total = sum(plan.transfers.map((t) => t.amount))
      heading = `${action} wheel ${focus + 1}`
      if (confirming) heading = 'Tap again to confirm'
      if (!plan.canPay) heading = 'Not enough free coins'
      hint = amount(plan.coinFee) + ' coins · ' + amount(total) + ' juice'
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
      tier = displayTier(w, k)
    cell.classList.toggle('wild-aura', f === 3 && (!busy || g.locks.includes(i)))
    const candidate = plans[i]
    const pump = candidate
    const t = candidate?.transfers.find((t) => t.row === row)
    const short = pump?.shortfalls[row]
    const text = `${FRUITS[f]} on wheel ${i + 1}, ${['top', 'middle', 'bottom'][row]}`
    const status = tier ? 'tier ' + tier : 'fresh'
    let details = tier > base ? `power tier ${tier}, base tier ${base}` : status
    details += ', ' + (base + 1) + ' juice on the Juice Line, +' + (base * 5) + '% when matched'
    if (f === 2 && tier)
      details +=
        ', basket extras · ' +
        collectionFruits(f, tier).slice(1)
          .map((id) => FRUITS[id])
          .join(', ')
    const orange = tier && concentrate(g, i, row)
    if (orange) details += `, +${orange.percent}% from Orange on wheel ${orange.wheel + 1}`
    const rate = pump?.discount
    if (rate) details += `, ${rate}% Pump discount`
    if (short) details += `, need ${short} more juice for ${tier > base ? 'base ' : ''}tier ${base + 1}`
    let forecast = ''
    if (t && pump) {
      const target = displayTier(pump.wheel, k)
      const purchased = pump.wheel.tiers[k]
      // When a reel already grants the destination power, only the base tier changes.
      const baseOnly = target === tier
      const from = baseOnly ? base : tier
      const to = baseOnly ? purchased : target
      const boosted = !baseOnly && target > purchased
      forecast = `<strong class="tier-change">
        ${baseOnly ? `<small>Base</small>` : ''}
        <span class="tier-path"><span class="tier-source">${from}</span>${icon('advance')}<i class="destination${boosted ? ' boosted' : ''}">${to}</i></span>
        <span class="meter"></span>
      </strong>`
      details += `, spend ${t.amount} to upgrade ${baseOnly ? 'base ' : ''}tier from ${from} to ${to}`
      if (baseOnly) details += ` (power stays at tier ${tier})`
      else if (target > purchased || tier > base) details += ` (base tier ${purchased})`
      if (t.saved) details += `, saving ${t.saved}`
    }
    cell.disabled = busy
    cell.setAttribute('aria-label', `Inspect ${text}, ${details}`)
    cell.title = tier || t || short ? `${FRUITS[f]} · ${details}` : ''
    cell.style.setProperty('--juice', colors[f])
    if ((!tier && !t && !short) || (busy && !g.locks.includes(i))) return
    let state = ''
    let badge = ''
    if (short) {
      state = 'shortfall'
      badge = `<strong>${amount(short)} short</strong>`
    } else if (t) {
      state = 'forecast'
      badge = forecast
    }
    gauges.push(`<div aria-hidden="true" class="gauge ${state}" data-wheel-index="${i}" data-fruit="${f}" style="grid-area:${row + 1}/${i + 1};--juice:${colors[f]};--fill:0%">
      ${badge}
      <b class="${tier ? 'rank' : ''}${tier > base ? ' boosted' : ''}${orange && !busy ? ' concentrated' : ''}" ${!tier ? 'hidden' : ''}><i>${tier || ''}</i></b></div>`)
  })
  const reels = many('.reel')
  const cancel = el('#cancel-pump')
  cancel.hidden = !confirming
  if (confirming) reels[focus].prepend(cancel)
  many('.hold').forEach((b, i) => {
    const locked = g.locks.includes(i),
      wait = !choosing && cooling(g, i)
    const plan = plans[i]
    const target = !!plan
    reels[i].classList.toggle('held', locked)
    reels[i].classList.toggle('previewed', target && i === focus)
    const selected = confirming && i === focus
    b.classList.toggle('confirm-pump', selected)
    if (target) b.removeAttribute('aria-pressed')
    else b.setAttribute('aria-pressed', String(locked))
    b.classList.toggle('can-juice', target)
    const action = target ? 'Pump' : locked ? 'Unlock' : 'Lock'
    let label = wait ? 'Cooling down for one spin' : `${action} wheel ${i + 1}`
    if (pumping && !committing) label = (selected ? 'Confirm ' : 'Preview ') + label
    if (plan) label += ' · ' + plan.coinFee + ' coins' + (plan.canPay ? '' : ' · insufficient free coins')
    const hint = plan ? plan.transfers.map(t => FRUITS[t.fruit] + ' −' + amount(t.amount) + ' juice · +' + t.gained + ' tiers') : []
    const flavor = !target && !wait ? sum(kiwiFlavor(playing, [i]).income) : 0
    b.classList.toggle('has-flavor', !!flavor)
    if (flavor) hint.push('Kiwi Flavor +' + flavor + ' juice when locked')
    b.title = [label, ...hint].join(' · ')
    b.setAttribute('aria-label', b.title)
    b.disabled = busy || wait || (target && (!plan.transfers.length || (selected && !plan.canPay)))
    if (selected) b.innerHTML = plan?.canPay ? icon('check') + ' Confirm' : 'Too costly'
    else if (plan?.transfers.length) b.innerHTML = coin + amount(plan.coinFee)
    else if (wait) b.innerHTML = icon('clock') + ' Wait'
    else b.innerHTML = icon(target ? 'up' : locked ? 'lock' : 'unlock') + ' ' + action
  })
  el('#gauges').innerHTML = gauges.join('')
  many('.tank').forEach((tank, f) => {
    const balance = g.juice[f]
    const after = plan?.juice[f] ?? balance
    const delta = after - balance
    const preview = delta < 0 && !committing
    tank.classList.remove('drained', 'flavored')
    tank.classList.toggle('forecast', !!delta)
    if (preview) {
      const fill = loadLevel(balance) * 100
      tank.style.setProperty('--filled', fill + '%')
      tank.style.setProperty('--spent', fill - loadLevel(after) * 100 + '%')
    } else {
      tank.style.removeProperty('--filled')
      tank.style.removeProperty('--spent')
    }
    tank.querySelector('.spend')!.textContent = delta ? (delta > 0 ? '+' : '−') + amount(Math.abs(delta)) : ''
    renderBalance(tank, balance, g, preview ? after : undefined)
  })
  if (!busy && !choosing) previewFlavor(playing)
  return projected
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
    hover >= 0 && !cooling(g, hover) && !g.locks.includes(hover) ? [...g.locks, hover] : g.locks
  const { income, sources } = kiwiFlavor(g, locks)
  const gauges = el('#gauges')
  gauges.querySelectorAll('.flavor-cell').forEach((node) => node.remove())
  const cells = new Map<string, number>()
  for (const { cells: neighbors } of sources) {
    for (const { wheel, row, gain } of neighbors) {
      const area = row + 1 + '/' + (wheel + 1)
      cells.set(area, (cells.get(area) ?? 0) + gain)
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
