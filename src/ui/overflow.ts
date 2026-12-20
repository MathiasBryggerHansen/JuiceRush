import './overflow.css'
import { modifier } from '../engine/levels'
import { betQuote, challengeBonus, FRUITS, OVERFLOW, overflowRisks, RULES, type Game } from '../engine/game'
import { colors } from '../render/fruit'
import { amount, treasure, bonusDrops, el, icon, many, pic } from './layout'

const exact = (n: number) => n.toLocaleString('en-US')
const odds = (n: number) => Number((100 * n).toFixed(2)) + '%'
const [crackAt, criticalRate] = OVERFLOW[3]

// Give each overflow threshold an equal band of the round tank.
function reservoirLevel(balance: number) {
  let low = 0
  for (const [i, [high]] of OVERFLOW.entries()) {
    if (balance < high) {
      const progress = (balance - low) / (high - low)
      // Keep small balances visible in the curved base.
      return (i + (i === 0 ? Math.sqrt(progress) : progress)) / OVERFLOW.length
    }
    low = high
  }
  return 1
}

export function renderBalance(tank: HTMLElement, balance: number, g: Game) {
  const label = tank.querySelector('strong')!
  label.textContent = amount(balance)
  label.style.setProperty('--digits', String(label.textContent.length))
  label.title = exact(balance)
  tank.style.setProperty('--level', reservoirLevel(balance / modifier(g, 'overflow')) * 100 + '%')
}

export function renderRisk(g: Game, betting: boolean, busy: boolean) {
  const panel = el<HTMLButtonElement>('#risk')
  const forced = g.last?.offer?.overflow
  const { risks, chance } = overflowRisks(g)
  const watching = !forced && !betting && !g.last?.offer && g.levelSpins < 20 && !!risks.length
  panel.hidden = !forced && !watching
  panel.disabled = busy
  panel.classList.remove('pouring')
  panel.classList.toggle('forced', !!forced)
  many('.tank').forEach((tank, f) => {
    const risk = watching && risks.find((r) => r.fruit === f)
    tank.classList.toggle('hot', !!risk)
    tank.classList.toggle('critical', !!risk && risk.rate >= criticalRate)
    tank.style.setProperty('--pressure', String(risk ? risk.rate / 100 : 0))
    tank.querySelector('.hazard')!.textContent = risk ? odds(risk.chance) : ''
    tank.title = risk
      ? `${FRUITS[f]} · ${odds(risk.chance)} Overflow · +${risk.boost} points to Legendary if safe · ${exact(risk.stake)} at risk · ${RULES.start[f]} safe`
      : ''
  })
  if (panel.hidden) return
  const f = forced ? g.last!.offer!.fruit : risks[0].fruit
  const additionalRisks = risks.filter((risk) => risk.chance > 0).length - 1
  panel.style.setProperty('--fruit', colors[f])
  panel.innerHTML = forced
    ? `<strong>${treasure(1)} Overflow · Required</strong>
        <span>${pic(f)} ${FRUITS[f]} · ${amount(forced)} staked</span>
        <span>${amount(g.juice[f])} safe · ${busy ? 'Rolling…' : 'Next spin required'}</span>
        <b>Details ${icon('info')}</b>`
    : `<strong>${treasure(1)} ${odds(chance)} Overflow</strong>
        <span>${pic(f)} ${FRUITS[f]} · ${amount(risks[0].stake)} at risk</span>
        <span>${chance === 1 ? 'Legendary blocked' : '★ ' + FRUITS[f] + ' Legendary +' + risks[0].boost + ' pts'}</span>
        <b><em>${additionalRisks ? 'All tanks' : 'Pressure'}</em> ${icon('info')}</b>`
  panel.title = forced ? 'Review your mandatory challenge' : 'See stakes for the next ordinary spin'
}

// The same calculation drives the warning, preview and actual spin.
export function previewRisk(g: Game, after: Game, draining: boolean, pouring = false) {
  const panel = el<HTMLButtonElement>('#risk')
  if (g.last?.offer || g.wager) return
  const { chance, risks: before } = overflowRisks(g)
  const { chance: next, risks } = overflowRisks(after)
  if (panel.hidden && (!next || !draining)) return
  const label = panel.querySelector('em')
  if (!pouring && !draining) {
    if (label && next < chance) {
      label.classList.add('reduced')
      const boost = risks.find((r) => r.fruit === before[0]?.fruit)?.boost ?? 0
      label.textContent = `${odds(next)} risk · ★ +${boost} pts`
    }
    return
  }
  panel.hidden = false
  panel.disabled = true
  panel.classList.toggle('pouring', pouring)
  const first = risks[0]
  if (first) panel.style.setProperty('--fruit', colors[first.fruit])
  panel.innerHTML = `<strong>${icon('bolt')} Overflow risk</strong>
    <span>${odds(chance)} → ${odds(next)}</span>
    <span>${first ? pic(first.fruit) + ' ' + FRUITS[first.fruit] + ' · ' + amount(first.stake) + ' at risk' : 'All tanks safe'}</span>
    <b>${draining ? 'After draining' : 'After pumping'}</b>`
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
      <p>Win bonus ${bonusDrops(challengeBonus(g, o, bet.stake))} · Each gets 3× its level price plus 2% of the stake.</p>
      <p>Your stake of <b>${exact(o.overflow)} ${FRUITS[f]} juice</b> is already set aside. You keep <b>${exact(g.juice[f])}</b> either way. The return includes the stake. No extra spin cost.</p>
      <button class="primary" id="cancel">Choose locks &amp; lines</button>`
  }
  const { risks, chance } = overflowRisks(g)
  return `<p>${risks.length ? `<b>${odds(chance)} chance of a forced challenge</b> on your next ordinary spin.` : 'All tanks are safe.'} Upgrade before spinning to reduce your risk.</p>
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
    <div class="notice"><b>If a tank overflows</b><br>Its excess juice becomes a mandatory stake. Land both targets in one spin to recover your stake with a multiplier of at least 1.2×. Miss and you lose the stake. Choose your locks and lines to improve your chances.</div>
    <h3>Risk per tank</h3>
    <div class="thresholds">${OVERFLOW.map(([min, rate]) => `<span>${exact(Math.round(min * modifier(g, 'overflow')))}+<b>${rate}%</b></span>`).join('')}</div>
    <p>The round tanks show pressure. The glass starts to crack at ${exact(Math.round(crackAt * modifier(g, 'overflow')))} juice. Checks use the balance before payment, fullest tank first. The first Overflow stops the checks, so later tanks have a lower chance. Challenge spins skip all checks.</p>`
}
