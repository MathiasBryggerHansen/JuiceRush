import { rulesFor, levelLength, levelTarget, pending, targetMissed, wonRun } from '../engine/levels'
import { renderLevel } from './levels'
import { renderRisk } from './overflow'
import { renderSpinOdds } from './spinOdds'
import { renderLocks } from './locks'
import { previewCollection, renderLegendary, showCrossings } from './legendary'
import {
  affordable,
  regularTicket, regularCollection, juiceLine,
  challengeBonus,
  stakeAmount,
  completionBonus,
  coinCost,
  pressValue,
  counts,
  FRUITS,
  NAMES,
  sum,
  juicePercent,
  spinBalances,
  livesLeft,
  stranded,
  type Game,
  type JuiceMode,
  type Result,
  type Task,
} from '../engine/game'
import { colors } from '../render/fruit'
import { coin, amount, pic, strawberries, bonusDrops, drop, el, icon, lifeCount, many } from './layout'
import { house, renderCoach } from './coach'
import { boosts } from '../engine/effects'
import { durationText, renderBoosts } from './perks'
import { heldMessage, taskName } from './panels'

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

export function highlightLines() {
  if (reducedMotion.matches) return
  for (const node of many('.line[aria-pressed=true], #cost > div')) {
    node.animate([{ filter: 'brightness(1.7) drop-shadow(0 0 4px #42f9ff)' }, { filter: 'none' }], {
      duration: 480,
      easing: 'ease-out',
    })
  }
}

function showBoostNotice(completed: Result['completed']) {
  const earned = completed.filter((t) => t.special)
  if (!earned.length) return
  const notice = document.createElement('button')
  notice.id = 'boost-notice'
  notice.dataset.open = 'boosts'
  notice.setAttribute('aria-haspopup', 'dialog')
  notice.ariaDescription = 'View Legendary powers'
  const title = earned.length === 1
    ? FRUITS[earned[0].fruit] + ' task complete!'
    : earned.length + ' Legendary tasks complete!'
  notice.innerHTML = `<strong>${title}</strong>
    ${earned.map((t) => `<div>${icon('bolt')} ${boosts[t.fruit]}<i> · ${durationText(t.fruit)}</i></div>`).join('')}
    <span>Legendary power earned</span>`
  notice.onanimationend = () => notice.remove()
  el('header').append(notice)
}

export function showResult(r: Result, g: Game, previousScore: number) {
  showBoostNotice(r.completed)
  if (r.total && !reducedMotion.matches) {
    el('#won').animate(
      [
        { scale: '1' },
        { scale: '1.22', color: '#fff', textShadow: '0 0 .6em gold', offset: 0.3 },
        { scale: '1' },
      ],
      { duration: 540, easing: 'ease-out' },
    )
  }
  // Announce the same outcome to players who can't see the reel and task effects.
  const summary = [`${amount(r.coinWin ?? 0)} coins won · ${amount(r.total)} juice gained`]
  const target = levelTarget(g)
  if (target && g.levelScore > previousScore) {
    summary.push(`Level score ${g.levelScore.toLocaleString('en-US')} of ${target.toLocaleString('en-US')}`)
    if (!reducedMotion.matches) {
      el('#level-score').animate(
        [{ color: '#fff', textShadow: '0 0 .45em var(--cyan)' }, { color: 'var(--gold)', offset: .35 }, {}],
        { duration: 620, easing: 'ease-out' },
      )
    }
  }
  if (r.combo > 1) summary.push(`${r.combo}× combo`)
  for (const h of r.juiceHits ?? []) {
    if (h.paid) summary.push(`${NAMES[h.line]} Juice Line +${amount(h.paid)} ${FRUITS[h.fruit]} juice`)
  }
  for (const h of r.hits) {
    if (h.blocked) summary.push(`${NAMES[h.line]} ${heldMessage.toLowerCase()}`)
    if (h.fee) summary.push(`All-held fee ${h.fee} coins`)
  }
  for (const t of r.completed) {
    summary.push(`${FRUITS[t.fruit]} task complete, +${t.reward}`)
    if (t.special) summary.push('Legendary · ' + durationText(t.fruit) + ' · ' + boosts[t.fruit])
  }
  for (const t of r.expired) summary.push(`${FRUITS[t.fruit]} task expired`)
  if (r.refill) summary.push(`Juice Press refilled ${sum(r.refill)} juice`)
  if (r.gamble) {
    const b = r.gamble
    if (b.coinStake !== undefined)
      summary.push(`Gamble ${b.coinReturn! - b.coinStake} coins · +${b.scoreBonus} score · ${b.tierChange} tiers`)
    summary.push(`Challenge ${b.won ? 'won, +' + b.payout : 'missed, lost ' + b.stake} ${FRUITS[b.fruit]}`)
  }
  if (r.offer?.overflow) summary.push('Overflow · mandatory recovery spin')
  else if (r.offer)
    summary.push(`${r.offer.royal ? 'Royal' : 'Legendary'} challenge unlocked for ${FRUITS[r.offer.fruit]}`)
  el('#spin-result').textContent = summary.join('. ')
}

export function renderSound(playing: boolean) {
  const soundButton = el('#sound')
  soundButton.innerHTML = icon(playing ? 'sound' : 'muted')
  soundButton.ariaDescription = playing ? 'Mute sound' : 'Enable sound'
  soundButton.setAttribute('aria-pressed', String(playing))
}

export function taskCard(t: Task, bonus: number[], ticket?: { count: number; extra: number; busy: boolean }) {
  const { count = 0, extra = 0, busy = false } = ticket ?? {}
  const banked = t.kind === 'include' ? 0 : t.progress
  const planned = t.kind === 'match' ? 0 : count + banked
  const label = t.objective ? 'Total' : { collect: 'Total', include: 'Last', match: 'Best' }[t.kind]
  const next = t.kind === 'include' ? `${count}/${t.goal}` : `+${count}`
  const preview = !ticket || t.kind === 'match' ? '' : `<span class="next">${busy ? 'Now' : 'Next'} ${next}</span>`
  const hint = t.objective === 'cherries'
    ? 'Use Cherries in paid wins. Wilds count. Each real Cherry counts once per spin.'
    : t.objective === 'blueberries'
    ? 'Win with a Blueberry or next to one on this many separate spins. Fresh Blueberries count.'
    : t.kind === 'match'
      ? 'Longest winning streak on a coin line'
      : t.kind === 'include'
        ? `Each crossing counts once, including fruit in Grape baskets. No carryover or multipliers.${extra ? ' Includes +' + extra + ' from baskets.' : ''}`
        : `All selected lines count before the reels move. Each crossing adds one plus the fruit’s own tier. Progress carries over.${extra ? ' Includes +' + extra + ' from tiers, baskets or boosts.' : ''}`
  return `
    <div class="task${t.special ? ' legendary-task' : ''}" data-fruit="${t.fruit}" role="group" aria-description="${hint}" style="--juice:${colors[t.fruit]}">
    <h4>${pic(t.fruit)}${t.special ? `<button class="task-boost" data-reward="${t.fruit}" aria-label="Legendary · ${boosts[t.fruit]} · ${durationText(t.fruit)}">${icon('bolt')}<span>Legendary</span></button>` : ''}${taskName(t)}</h4>
    <div class="counter"><span>${label} ${t.progress}/${t.goal}</span>${preview}</div>
    <div><div class="track"><div class="planned" style="width:${Math.min(100, (100 * planned) / t.goal)}%"></div><i style="width:${(100 * banked) / t.goal}%"></i></div></div>
    <div class="task-rewards${t.reward >= 1000 ? ' large-prize' : ''}">
      <small aria-label="${t.left} spins left">${icon('clock')}${t.left}<span>spin${t.left === 1 ? '' : 's'}</span></small>
      <small aria-description="Prize · +${t.reward.toLocaleString('en-US')} ${FRUITS[t.fruit]}">+${amount(t.reward)} ${drop(t.fruit)} ${bonusDrops(bonus)}</small>
    </div>
    </div>`
}

export function render(
  g: Game,
  ready: boolean,
  busy: boolean,
  percent = 0,
  choosing: JuiceMode = null,
  wheel?: number,
  confirming = false,
) {
  if (busy || !ready || choosing) document.querySelector('#boost-notice')?.remove()
  const spinButton = el<HTMLButtonElement>('#spin')
  el<HTMLButtonElement>('#reels').disabled = busy
  const skipButton = el('#skip')
  const spins = amount(g.coins)
  const showJuice = !!g.last && (g.last.gamble?.won || g.last.coinWin === undefined)
  const won = amount(showJuice ? g.last!.total : (g.last?.coinWin ?? 0))
  el('#last span').textContent = showJuice ? 'Juice won' : 'Last win'
  el('#coins').textContent = spins
  el('#wallet').ariaDescription = g.coins.toLocaleString('en-US') + ' coins · ' + g.stats.spins + ' spins'
  el('#last').ariaDescription =
    'Last win · ' + amount(g.last?.coinWin ?? 0) + ' coins · ' + amount(g.last?.total ?? 0) + ' juice'
  el('#won').textContent = won
  el('#score').classList.toggle('compact', spins.length + won.length > 9)
  renderRisk(g, !!percent, busy)
  renderLevel(g, busy || !ready)
  const lives = livesLeft(g)
  const total = rulesFor(g).pressLives
  if (many('#lives .berry').length !== total) el('#lives .berries').outerHTML = strawberries(lives, total)
  const label = el('#lives strong')
  if (label.textContent !== lifeCount(lives)) {
    label.textContent = lifeCount(lives)
    many('#lives .berry').forEach((berry, i) => berry.classList.toggle('spent', i >= lives))
  }
  const need = !busy && stranded(g)
  const over = need && !lives && !g.last?.offer && g.levelSpins < levelLength
  el('#game').classList.toggle('game-over', ready && !choosing && (over || targetMissed(g)))
  const pick = !busy && !need && g.lines.length < 3
  const swap = !busy && !need && !pick && !affordable(g)
  spinButton.classList.toggle('alt', need || pick || swap)
  spinButton.classList.toggle('busy', busy)
  spinButton.disabled = !ready || pick || busy
  const spinText = g.freeSpins ? 'Free spin' : 'Spin'
  spinButton.ariaDescription = swap
    ? 'Select an affordable set of paylines'
    : need
      ? lives
        ? 'Spend one life for ' + pressValue(g) + ' coins'
          : 'No Juice Press lives left. Review restart options.'
      : pick
        ? 'Pick three paylines'
        : spinText + ' [Space]'
  const spinLabel = `<span>${icon('spin')} ${spinText}</span>`
  const price = g.freeSpins ? '' : `<small>${coinCost(g)} coins</small>`
  spinButton.innerHTML = busy
    ? percent || g.last?.offer?.overflow
      ? `<span>${icon('spin')}</span>`
      : spinLabel + (!g.last?.offer && !g.levelRoll ? price : '')
    : need
      ? lives
        ? `<span>${icon('drop')} Juice Press</span><small>+${pressValue(g)} coins · 1 life</small>`
          : `<span>${icon('restart')} New run</span><small>No lives left</small>`
      : pick
        ? `<span>Pick 3 lines</span>`
        : swap
          ? '<span>Swap lines</span><small>Find affordable set</small>'
          : spinLabel + price
  renderLegendary(g, ready, busy, percent)
  const projected = renderLocks(g, busy, percent, choosing, wheel, confirming ? 'confirm' : 'preview')
  renderSpinOdds(ready && !busy && !need && !swap && !g.freeSpins &&
    !g.last?.offer && g.levelSpins < levelLength ? g : null, choosing, projected === g ? undefined : wheel ?? g.locks[0])
  const visible = counts(projected)
  const { sources, collected } = regularTicket(projected)
  const ticket = coinCost(projected)
  const bank = spinBalances(
    percent || g.last?.offer?.overflow ? { ...projected, boosts: undefined } : projected,
  )
  const remaining = bank
  if (el('#legendary').hidden) {
    const targets = g.tasks.filter((t) => t.kind !== 'match').map((t) => t.fruit)
    showCrossings(projected, g.freeSpins ? [] : targets, undefined, busy)
  } else if (g.last?.offer) {
    if (projected !== g) previewCollection(projected, g.last.offer)
    // A stake only affects the primary tank, which never gets a bonus.
    const o = g.last.offer
    const stake = o.overflow ?? stakeAmount(g.wager?.bank ?? projected.juice[o.fruit], juicePercent(o))
    const bonus = challengeBonus(g, o, stake, bank)
    el('#legend-bonus').innerHTML = `Win bonus ${bonusDrops(bonus)}`
  }
  const heading = el('#task-help')
  renderBoosts(g)
  heading.innerHTML = icon('tasks') + (g.freeSpins ? ' Free spins ' : ' Active tasks ') + icon('info')
  heading.dataset.open = 'tasks'
  heading.classList.toggle('boosted', !!g.boosts?.length)
  el('#tasks .stack').innerHTML = g.freeSpins
    ? house(g.freeSpins)
    : g.tasks
        .map((t) => {
          const count = t.kind === 'include' ? sources[t.fruit].length : collected[t.fruit]
          return taskCard(t, completionBonus(remaining, t.fruit, rulesFor(g).taskBonus), {
            count,
            extra: count - visible[t.fruit],
            busy,
          })
        })
        .join('')
  el('#selection').textContent = g.lines.length + '/3'
  const juice = percent ? -1 : juiceLine(projected)
  const skipped = juice >= 0 && !g.lines.includes(juice)
  const harvest = juice < 0 ? FRUITS.map(() => 0) : regularCollection(skipped ? { ...projected, lines: [juice] } : projected)
  many('.line').forEach((b, i) => {
    b.classList.toggle('juice-line', i === juice)
    b.setAttribute('aria-label', NAMES[i] + (i === juice ? ' Juice Line' : ' payline'))
    b.ariaDescription = i === juice ? 'Collect visible fruit before spinning. Matches pay juice instead of coins and score.' : null
    b.disabled = busy
    b.setAttribute('aria-pressed', String(g.lines.includes(i)))
  })
  el('#cost h3').innerHTML =
    `${juice < 0 ? 'Ticket' : skipped ? 'If selected' : 'Juice Line'}${el('#game').dataset.powers?.includes('2') ? ' ×3' : ''} <strong id="ticket-price">${coin} ${amount(ticket)}</strong>`
  el('#cost').classList.toggle('preview-juice', skipped)
  el('#cost').ariaDescription = juice < 0 ? null : `${NAMES[juice]} Juice Line · ${skipped ? 'Select to collect' : 'Collect'} this juice before spinning. Matches add more juice.`
  el('#cost>div').innerHTML = harvest
    .map(
      (n, f) =>
        `<span style="--juice:${colors[f]}" aria-description="${skipped ? 'If selected, collect' : 'Collect'} ${n} ${FRUITS[f]} juice">${drop(f)}+${n}</span>`,
    )
    .join('')
  spinButton.classList.toggle('free-spin', !!g.freeSpins && !choosing)
  if (choosing) spinButton.disabled = true
  if (wonRun(g) && !busy) {
    spinButton.disabled = !ready
    spinButton.ariaDescription = 'Victory! Review your run'
    spinButton.innerHTML = '<span>Victory!</span><small>10 levels cleared</small>'
  } else if (targetMissed(g) && !busy) {
    spinButton.disabled = !ready
    spinButton.ariaDescription = 'Level target missed. Start a new run.'
    spinButton.innerHTML = '<span>New run</span><small>Target missed</small>'
  } else if (g.levelSpins === levelLength && !percent && !g.last?.offer?.overflow && !busy) {
    spinButton.disabled = !ready || !!choosing
    spinButton.ariaDescription = pending(g) ? 'Continue to next level' : 'Decline challenge and play for a reel upgrade'
    spinButton.innerHTML =
      '<span>Level up</span><small>' +
      (pending(g) ? (g.levelRoll ? 'Choose' : 'Upgrade spin') : 'Skip challenge') +
      '</small>'
  }
  if (!ready) {
    spinButton.classList.add('alt')
    spinButton.innerHTML = '<span>Get ready…</span>'
    spinButton.ariaDescription = 'Spin unlocks after the opening animation'
    el<HTMLButtonElement>('#juice').disabled = true
  }
  renderCoach(g, ready, busy, choosing)
  skipButton.hidden = !busy
}
