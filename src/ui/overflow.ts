import { reservoirLevel } from '../fx/pour'
import './overflow.css'
import { levelLength, modifier } from '../engine/levels'
import { triggerRates } from '../engine/legendary'
import { overflowPercent, betQuote, challengeBonus, FRUITS, OVERFLOW, overflowRisks, type Game } from '../engine/game'
import { colors } from '../render/fruit'
import { amount, treasure, bonusDrops, el, icon, many, pic } from './layout'

const exact = (n: number) => n.toLocaleString('en-US')
export function odds(n: number) {
  if (n > 0 && n < 0.00005) return '<0.01%'
  if (n >= 0.99995 && n < 1 - 1e-12) return '>99.99%'
  return Number((100 * n).toFixed(2)) + '%'
}
const [crackAt, criticalRate] = OVERFLOW[3]

export function renderBalance(tank: HTMLElement, balance: number, g: Game, after?: number) {
  const label = tank.querySelector('strong')!
  const scale = modifier(g, 'overflow')
  const level = reservoirLevel(balance / scale)
  label.textContent = amount(balance)
  label.title = exact(balance)
  tank.style.setProperty('--level', level * 100 + '%')
  if (after !== undefined) {
    label.dataset.after = amount(after)
    tank.title += ' · ' + exact(after) + ' juice after Pump'
    tank.setAttribute('aria-label', tank.title)
  } else delete label.dataset.after
  const digits = label.textContent.length + (label.dataset.after ? label.dataset.after.length + 1 : 0)
  label.style.setProperty('--digits', String(digits))
  if (after !== undefined && balance >= Math.round(OVERFLOW[0][0] * scale))
    tank.style.setProperty('--after-level', reservoirLevel(after / scale) * 100 + '%')
  else tank.style.removeProperty('--after-level')
}

// Reserve 100% for a guaranteed overflow, even with multiple nearly full tanks.
function warningPercent(chance: number) {
  const percent = Math.round(chance * 100)
  return percent === 100 && chance < 1 ? '>99' : String(percent)
}

export function renderRisk(g: Game, betting: boolean, busy: boolean) {
  const panel = el<HTMLButtonElement>('#risk')
  const forced = g.last?.offer?.overflow
  const { risks, chance } = overflowRisks(g)
  const regular = !betting && !g.last?.offer && !g.freeSpins && g.levelSpins < levelLength
  const watching = regular && !!risks.length
  panel.hidden = !forced && !watching
  panel.disabled = busy
  panel.classList.remove('pouring')
  panel.classList.toggle('forced', !!forced)
  many('.tank').forEach((tank, f) => {
    const risk = watching && risks.find((r) => r.fruit === f)
    tank.classList.toggle('hot', !!risk)
    tank.classList.toggle('critical', !!risk && risk.rate >= criticalRate)
    tank.style.setProperty('--pressure', String(risk ? risk.rate / 100 : 0))
    const star = tank.querySelector<HTMLElement>('.tank-odds')!
    const rate = triggerRates(f, risks).rates[0]
    star.hidden = !regular
    star.textContent = chance === 1 ? '★ —' : '★ ' + rate + '%'
    const match = chance === 1 ? 'Legendary blocked' : `${rate}% Legendary on a paid match of 3 if no tank overflows`
    tank.title = `${FRUITS[f]} · ${exact(g.juice[f])} juice · ` +
      (regular ? `${odds(risk ? risk.chance : 0)} Overflow · ${match} · ` : '') + 'See odds by juice level'
    tank.setAttribute('aria-label', tank.title)
    tank.disabled = busy
  })
  if (panel.hidden) return
  // The mandatory challenge already owns the header. Keep its details in the strip.
  const parent = el(forced ? '.risk-slot' : 'header')
  if (panel.parentElement !== parent) parent.append(panel)
  if (forced) {
    const f = g.last!.offer!.fruit
    panel.style.setProperty('--fruit', colors[f])
    panel.innerHTML = `<strong>${treasure(1)} Overflow · Required</strong>
        <span>${pic(f)} ${FRUITS[f]} · ${amount(forced)} staked</span>
        <span>${amount(g.juice[f])} safe · ${busy ? 'Rolling…' : 'Next spin required'}</span>
        <b>Details ${icon('info')}</b>`
    panel.title = 'Review your mandatory challenge'
    panel.removeAttribute('aria-label')
    return
  }
  const value = warningPercent(chance)
  panel.innerHTML = `<strong class="${value.length > 2 ? 'wide' : ''}">${value}<small>%</small></strong>
    <b>Overflow</b><em>Risk</em>`
  panel.title = 'See overflow risk and stakes for all tanks'
  panel.setAttribute('aria-label', `${value}% overflow risk across all tanks. View details`)
}

// The same calculation drives the warning, preview and actual spin.
export function previewRisk(g: Game, after: Game, pouring = false) {
  const panel = el<HTMLButtonElement>('#risk')
  if (g.last?.offer || g.wager) return
  const { chance, risks: before } = overflowRisks(g)
  const { chance: next, risks } = overflowRisks(after)
  if (!pouring && !g.freeSpins) {
    many('.tank').forEach((tank, f) => {
      const old = triggerRates(f, before).rates[0]
      const rate = triggerRates(f, risks).rates[0]
      if (chance === next && old === rate) return
      tank.querySelector('.tank-odds')!.textContent = next === 1 ? '★ —' :
        (rate < old ? '↓ ' : rate > old ? '↑ ' : '★ ') + rate + '%'
    })
  }
  if (panel.hidden) return
  if (next !== chance || pouring) {
    const label = panel.querySelector('em')!
    label.classList.toggle('reduced', next < chance)
    label.textContent = `→ ${warningPercent(next)}%`
    panel.title = `Overflow risk after pumping: ${odds(next)}`
    panel.setAttribute('aria-label', `${odds(chance)} overflow risk. ${panel.title}. View details`)
  }
  if (pouring) {
    panel.disabled = true
    panel.classList.add('pouring')
  }
}

export function riskDetails(g: Game) {
  const o = g.last?.offer
  if (o?.overflow) {
    const f = o.fruit
    const bet = betQuote(g)!
    return `<div class="eruption" style="--juice:${colors[f]}">${pic(f)}</div>
      <h3>${FRUITS[f]} Overflow · ${o.multiplier}×</h3>
      <p>One mandatory spin. Land <b>${FRUITS[f]} ×${o.goal}</b> and <b>${FRUITS[o.other]} ×${o.otherGoal}</b> across three paylines. Locked fruit already counts.</p>
      <div class="stakes"><div>Miss loses<b>−${exact(o.overflow)}</b></div><div>Win returns<b>${exact(bet.payout)}</b></div></div>
      <p>Risk <b>${exact(bet.coinStake)} coins</b> (${overflowPercent(g)}%)${bet.atRisk ? ' and one ' + FRUITS[f] + ' tier' : ''}. Win to get ${exact(bet.coinReturn)} coins back. Overflow adds no score.</p>
      <p>Win bonus ${bonusDrops(challengeBonus(g, o, bet.stake))} · Each gets 3× its level price plus 2% of the stake.</p>
      <p>Your stake of <b>${exact(o.overflow)} ${FRUITS[f]} juice</b> is already set aside. You keep <b>${exact(g.juice[f])}</b> either way. The return includes the stake. No extra spin cost.</p>
      <button class="primary" id="cancel">Choose locks &amp; lines</button>`
  }
  const { risks, chance } = overflowRisks(g)
  return `<p>${risks.length ? `<b>${odds(chance)} combined overflow risk</b> on your next ordinary spin. Each tank’s share is shown below.` : 'All tanks are safe.'} Upgrade before spinning to reduce your risk.</p>
    ${
      risks.length
        ? `<div class="risk-list"><div><b>Tank</b><b>Risk</b><b>At risk</b><b>★ Boost</b></div>${risks
            .map(
              (t) => `<div><b style="color:${colors[t.fruit]}">${FRUITS[t.fruit]}</b>
       <span>${odds(t.chance)}</span><strong>${exact(t.stake)}</strong><em>${chance === 1 ? '—' : '+' + t.boost + ' pts'}</em></div>`,
            )
            .join('')}</div>
    <p>Pressure also boosts each fruit’s Legendary roll by the points shown, only if no tank overflows and you land a paid match. A guaranteed Overflow blocks Legendary. New juice stays safe.</p>`
        : ''
    }
    <div class="notice"><b>If a tank overflows</b><br>You risk its excess juice, ${overflowPercent(g)}% of your coins and one tier of that fruit if available. Land both targets in one spin to recover your stake with a multiplier of at least 1.2×. Miss and you lose the stake. Choose your locks and lines to improve your chances.</div>
    <h3>Risk per tank</h3>
    <div class="thresholds">${OVERFLOW.map(([min, rate]) => `<span>${exact(Math.round(min * modifier(g, 'overflow')))}+<b>${rate}%</b></span>`).join('')}</div>
    <p>The round tanks show pressure. The glass starts to crack at ${exact(Math.round(crackAt * modifier(g, 'overflow')))} juice. Checks use the balance before payment, fullest tank first. The first Overflow stops the checks, so later tanks have a lower chance. Challenge spins skip all checks.</p>`
}

export function tankDetails(g: Game, f: number) {
  const scale = modifier(g, 'overflow')
  const thresholds = [0, ...OVERFLOW.map(([min]) => Math.round(min * scale))]
  const balance = g.juice[f]
  const normal = { ...g, freeSpins: 0 }
  const { risks, chance } = overflowRisks(normal)
  const current = risks.find(t => t.fruit === f)
  const match = triggerRates(f, risks).rates
  const rows = thresholds.map((low, i) => {
    const high = thresholds[i + 1] ?? Infinity
    const here = balance >= low && balance < high
    const juice = [...g.juice]
    juice[f] = low
    const check = overflowRisks({ ...normal, juice }).risks
    const risk = check.find(t => t.fruit === f)?.rate ?? 0
    const rates = triggerRates(f, check).rates
    return `<tr${here ? ' aria-current="true"' : ''}>
      <th scope="row">${exact(low)}+${here ? ' ◂' : ''}</th>
      <td>${risk}%</td>${risk === 100 ? '<td colspan="5">Blocked</td>' :
        rates.map(n => `<td>${n}%</td>`).join('')}</tr>`
  }).join('')
  return `<div class="tank-summary">${pic(f)}<div><b style="color:${colors[f]}">${FRUITS[f]} · ${exact(balance)} juice</b>
      <br>${chance === 1 ? 'Legendary blocked by Overflow' : '★ ' + match[0] + '% on a paid match of 3 if safe'}</div></div>
    <p>Each row starts at the juice shown. Gold gives the Legendary chance by paid match length, after all tanks pass their Overflow checks.</p>
    <table class="tank-table"><thead><tr><th>Juice</th><th>Risk</th><th colspan="5">★ Match length</th></tr>
      <tr><th></th><th></th>${match.map((_, i) => `<th>${i+3}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <p>Risk is this tank’s own Overflow check. Fullest tanks go first, so its actual chance is <b>${odds(current?.chance ?? 0)}</b>. All tanks together have a <b>${odds(chance)}</b> chance of forcing Overflow.</p>
    ${current && current.rate !== current.boost ? '<p>Pressure Valve halves this tank’s risk and keeps the full Legendary boost.</p>' : ''}
    <p>The gold Legendary percentage also accounts for landing a match. Free spins, challenges and upgrade spins skip both checks.</p>
    <button class="breakdown-link" data-open="legendary">Compare all fruit →</button>`
}

export function celebrateThresholds(before: Game, after: Game) {
  if (before.freeSpins || before.last?.offer?.overflow || after.last?.gamble || after.last?.offer ||
    after.levelSpins >= levelLength) return
  const old = overflowRisks(before)
  const now = overflowRisks(after)
  if (now.chance === 1) return
  const changes: string[] = []
  many('.tank-odds').forEach((star, f) => {
    const a = triggerRates(f, old.risks).rates[0]
    const b = triggerRates(f, now.risks).rates[0]
    if (b <= a) return
    const message = `${FRUITS[f]} Legendary on 3 increased from ${a}% to ${b}%.`
    changes.push(message)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      star.animate([{ color: 'white', textShadow: '0 0 .5em gold', scale: '1.22' }, { scale: '1' }],
        { duration: 650, iterations: 3 })
  })
  if (changes.length) el('#spin-result').textContent += ' ' + changes.join(' ')
}
