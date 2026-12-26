import './levels.css'
import type { Synth } from '../audio/synth'
import { upgradeArt } from './perks'
import {
  crossingFee, effects,
  FRUITS,
  levelLength,
  levelOf,
  levelTarget,
  milestones,
  payoutTarget,
  targetMissed, taskTarget, tasksFor, investment, upgradeSteps, nextMilestone, wonRun, lastLevel,
  ticketFor,
  offeredCards,
  pending,
  rulesFor,
  taskScale,
} from '../engine/levels'
import {
  levelFruit,
  levelOdds,
  modules,
  needsFruit,
  rarities,
  thresholdsFor,
  type Module,
} from '../engine/modules'
import { coinCost, baseTicket, slot, type Game } from '../engine/game'
import { displayTier } from '../render/fruit'
import { scene, setWorld } from '../render/world'
import { amount, coin, el, icon, pic, treasure } from './layout'
import { modal, openDialog } from './panels'
import { showReels } from './reels'

const themes: Record<string, [string, number]> = {
  zestUp: ['Zest Rush', 0],
  orangeUp: ['Orange Concentrate', 1],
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
  if (f >= 0) return id + ' adds 1 coin per crossing'
  return effects[id].label
}
export function renderLevel(g: Game, disabled: boolean) {
  const level = levelOf(g)
  const target = levelTarget(g)
  const met = target > 0 && g.levelScore >= target
  const points = exact(g.levelScore)
  const goal = exact(target)
  const score = g.levelScore < 1_000_000 ? points : amount(g.levelScore)
  const button = el<HTMLButtonElement>('#run-level')
  button.disabled = disabled
  const tasks = taskTarget(g)
  const done = g.levelTasks >= tasks
  const left = levelLength - g.levelSpins
  const countdown = target && left > 0
    ? 'spins-left' + (left <= 5 ? ' critical' : left <= 10 ? ' warning' : '')
    : ''
  const label = wonRun(g) ? 'Victory' : targetMissed(g) ? 'Missed' : pending(g)
    ? g.levelRoll
      ? 'Choose'
      : 'Upgrade spin'
    : g.levelSpins === levelLength
      ? 'After bet'
      : target ? `${left} spin${left === 1 ? '' : 's'} left` : g.levelSpins + ' / ' + levelLength
  const details = (g.hard ? 'Hard · ' : '') + 'Level ' + level + ' · ' + scene(level).name + ' · Upgrade target ' + FRUITS[levelFruit(g)] +
    (target ? ` · Level score ${points} of ${goal} · Tasks ${g.levelTasks} of ${tasks}` : '')
  button.setAttribute('aria-label', details + ' · ' + label)
  button.classList.toggle('earned', pending(g))
  button.classList.toggle('scoring', !!target)
  button.classList.toggle('long-score', score.length + goal.length > 11)
  button.classList.toggle('met', met)
  button.style.setProperty('--progress', 100 * (target ? Math.min(1, g.levelScore / target) : g.levelSpins / levelLength) + '%')
  const ratio = target ? g.levelScore / target : g.levelSpins / levelLength
  const previous = button.style.getPropertyValue('--filled')
  button.style.setProperty('--filled', Math.min(100,ratio * 68) + '%')
  button.style.setProperty('--before', button.dataset.level === String(level) ? previous : '0%')
  button.dataset.level = String(level)
  button.closest('main')!.style.setProperty('--world', 'url("' + scene(level).url + '")')
  button.innerHTML = `
    ${target ? `
      <em>${icon(met ? 'check' : 'trophy')} <i>Level </i>score</em>
      <span><strong id="level-score">${score}</strong> / ${goal}</span>
    ` : `<span>${scene(level).name} ${pic(levelFruit(g))}</span>`}
    <i class="level-meter"><i class="goal-star"></i></i>
    <b>${g.hard ? 'Hard' : 'Lv'} ${level} <i>${scene(level).name}</i></b>
    ${met && ratio>1 ? `<i class="surplus">+${amount(g.levelScore-target)} over</i>` : ''}
    ${tasks ? `<small class="${done ? 'done' : ''}">Tasks <b>${g.levelTasks}/${tasks}</b><i data-caption="${done ? met ? 'Goals met' : 'Complete' : (tasks-g.levelTasks)+' left'}"></i></small>
      <i class="task-meter ${done?'all':''}" style="--tasks:${100*Math.max(0,Math.min(1,(g.levelTasks-1)/(tasks-1)))}%">
        ${Array.from({length:tasks},(_,j)=>`<i class="${j<g.levelTasks?'lit':''}"></i>`).join('')}
      </i>` : ''}
    <strong class="${countdown}">${label}</strong>
    ${icon('info')}`
  setWorld(level)
}
function history(g: Game) {
  const r = rulesFor(g)
  return `<div class="level-prices">${FRUITS.map((f, i) => `<span aria-description="${f}">${pic(i)}+${crossingFee(r.cost[i], levelOf(g))}</span>`).join('')}</div>
    <p>Extra coins per crossing. Base ticket ${baseTicket(g)} coins. ${levelOf(g) < lastLevel ? 'Next level ' + ticketFor(levelOf(g) + 1) + ' coins.' : 'Final level.'}</p>
    ${levelOf(g) < lastLevel ? '<p>After 20 spins, collect <b>' + FRUITS[levelFruit(g)] + '</b> on a free upgrade spin. Each milestone at 2×, 4×, 8× and 16× the score target lowers the rarity requirements by one. Then choose a permanent card.</p>' : ''}
    <p>New task minimums and bonus drops are ×${taskScale(g)} before card effects. Recent wins can raise new prizes. Active tasks keep their main prize.</p>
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
const exact = (n: number) => n.toLocaleString('en-US')

export function coinPreview(g: Game) {
  const level = levelOf(g) + 1
  if (level > lastLevel || targetMissed(g)) return ''
  const previous = g.levelRoll && g.levelRoll.coinBoosts === undefined
  if (previous && g.hard) return '<div class="coin-preview">This saved upgrade keeps all your coins under the previous Hard rules.</div>'
  const { allowance, limit, carry, invested, total, boosts } = investment(g)
  return `<div class="coin-preview">
    <div><strong>${coin} Level ${level} starts with ${exact(total)} coins</strong>
      <span>${exact(allowance)} allowance + ${exact(carry)} carried over</span></div>
    <div>When you choose a card, <b>${exact(invested)}</b> of your ${exact(g.coins)} coins go into the reel upgrade.
      You keep ${g.hard ? 20 : 10}% rounded up, up to ${exact(limit)} coins (${g.hard ? 10 : 6} base spins).
      ${previous ? '' : `<b>${boosts}/5 coin boosts</b>`}</div>
  </div>`
}

export function scoreRule(g: Game) {
  const limit = g.hard ? '' : `, up to 25% of the target per win (${exact(Math.floor(payoutTarget(levelOf(g)) / 4))} points)`
  return `Each direct match coin on a paid spin earns 1 point. Optional challenges add your net coin profit${limit}. You keep the full payout.`
}

function goalRow(label: string, value: number, target: number) {
  const done = value >= target
  return `<div class="goal-row${done ? ' done' : ''}">
    <strong>${label}</strong>
    <progress aria-label="${label}" value="${Math.min(value, target)}" max="${target}"></progress>
    <b>${done ? '✓ ' : ''}${exact(value)} / ${exact(target)}</b>
  </div>`
}

function levelGoals(g: Game, paid: number) {
  const target = levelTarget(g)
  if (!target) return '<div class="level-goal">Finish this saved level. Goals start next level.</div>'
  const tasks = taskTarget(g)
  const remaining = target - g.levelScore
  const complete = remaining <= 0 && g.levelTasks >= tasks
  const heading = complete ? 'Both goals reached' : targetMissed(g) ? 'Level goals missed' : `Reach both goals by spin ${levelLength}`
  const next = nextMilestone(g)
  let pace = ''
  if (remaining > 0 && paid > 0) {
    pace = paid === 1 || remaining <= paid
      ? `Earn ${exact(remaining)} more ${remaining === 1 ? 'point' : 'points'}${paid === 1 ? ' on your last spin' : ''}.`
      : `Aim for an average of ${exact(Math.ceil(remaining / paid))} points per paid spin.`
  }
  return `<div class="level-goal">
    <strong>${heading}</strong>
    <div class="goal-meters">
      ${goalRow('Score', g.levelScore, target)}
      ${goalRow('Tasks', g.levelTasks, tasks)}
    </div>
    ${g.freeSpins ? '<span>Free spins use a turn but don’t advance either goal.</span>' : ''}
    ${pace ? `<span>${pace}</span>` : ''}
    ${levelOf(g) < lastLevel && !targetMissed(g) ? `<div class="goal-bonus">
      <strong>Optional upgrade bonus</strong>
      <b>${upgradeSteps(g)} / ${milestones.length} boosts</b>
      <span>${next ? `Reach <b>${exact(next)} total points</b> for better odds of a rarer reel upgrade.` : 'You’ve earned every boost for this level.'}</span>
    </div>` : ''}
  </div>`
}

const shown = new WeakMap<Game, number>()

// The film previews the settlement. Only choosing a card updates the wallet.
export function enterLevelPanel(g: Game, audio: Synth) {
  if (!pending(g) || g.levelRoll || g.legacyLevel || shown.get(g) === levelOf(g)) return levelPanel(g)
  shown.set(g, levelOf(g))
  const { invested, boosts, total } = investment(g)
  if (!invested || matchMedia('(prefers-reduced-motion: reduce)').matches) return levelPanel(g)

  openDialog('Reel upgrade', `<canvas width="1440" height="810" role="img"
    aria-label="${exact(invested)} coins earn ${boosts} coin boosts. Next level starts with ${exact(total)} coins."></canvas>
    <button id="skip-investment" autofocus>Skip animation ›</button>`, 'investment-show')
  const dlg = modal()
  const view = dlg.querySelector('canvas')!
  const skip = el<HTMLButtonElement>('#skip-investment')
  const listeners = new AbortController()
  let stop: (() => void) | undefined
  let frame = 0
  const timeout = window.setTimeout(done, 5000)
  function done() {
    if (listeners.signal.aborted) return
    listeners.abort()
    clearTimeout(timeout)
    cancelAnimationFrame(frame)
    stop?.()
    if (dlg.open && view.isConnected) levelPanel(g)
  }
  skip.focus()
  skip.onclick = view.onclick = done
  dlg.addEventListener('cancel', e => { e.preventDefault(); done() }, listeners)
  dlg.addEventListener('close', () => { if (!dlg.open) done() }, listeners)
  import('../render/coinScene').then(async ({ coinScene }) => {
    if (listeners.signal.aborted) return
    const scene = await coinScene(view, g, audio)
    if (listeners.signal.aborted) return scene.stop()
    clearTimeout(timeout)
    stop = scene.stop
    const start = performance.now()
    function tick(now: number) {
      const t = (now - start) / 1000
      if (!dlg.open || !view.isConnected || t >= scene.duration) return done()
      try {
        scene.paint(t)
        frame = requestAnimationFrame(tick)
      } catch {
        done()
      }
    }
    tick(start)
    view.classList.add('playing')
  }).catch(done)
}

export function levelPanel(g: Game) {
  const choosing = pending(g)
  if (choosing && g.levelRoll?.installed === undefined) return upgradePanel(g)
  const level = levelOf(g) + Number(choosing)
  const left = levelLength - g.levelSpins
  const paid = left - (g.freeSpins ?? 0)
  const spins = `${left} ${left === 1 ? 'spin' : 'spins'} left` + (g.freeSpins ? ` · ${g.freeSpins} free + ${paid} paid` : '')
  const world = scene(level)
  const cards = offeredCards(g)
    .map(([a, b], i) => {
      const [name, f] = themes[a] ?? [a.slice(5) + ' Rush', FRUITS.indexOf(a.slice(5))]
      const next = { ...g, cards: [...g.cards, [a, b]] }
      const price = g.lines.length === 3 ? `Next ticket · ${coinCost(next)} coins` : 'Choose card'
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
      <b>Level ${level} · ${g.hard ? 'Hard' : 'Normal'}</b><strong>${world.name}</strong>
      <span>${choosing ? 'Base ticket rises to ' + ticketFor(level) + ' coins' : spins}</span>
    </div>
    ${choosing ? `<div class="level-goal"><strong>Score ${exact(payoutTarget(level, g.hard))} points and complete ${tasksFor(level, g.hard)} tasks in ${levelLength} spins.</strong></div>` : levelGoals(g, paid)}
    ${
      choosing
        ? `${coinPreview(g)}<p class="instruction">New task minimums rise to ×${taskScale(g) + rulesFor(g).taskGrowth}. Choose one permanent card.</p>
      <div class="perks">${cards}</div>
      <details class="previous"><summary>Current prices &amp; active cards</summary>${history(g)}</details>
      <button id="review-board">Inspect the machine first</button>`
        : (wonRun(g) ? '<p>All ten levels cleared!</p>' : targetMissed(g) ? '<p>This run has ended. Select New run to play again.</p>' : g.levelSpins === levelLength
            ? `<p>${g.last?.offer?.overflow ? 'Finish the Overflow' : 'Play or decline the challenge'} to finish this level.</p>`
            : levelTarget(g) ? `<p>${scoreRule(g)} Both goals reset each level.</p>` : '') + history(g)
    }
    `,
    'world-panel' + (choosing ? ' draft' : ''),
  )
  modal().setAttribute('aria-label', choosing ? 'Choose a level card' : 'Level rules')
}

export function upgradePanel(g: Game, stake = 0, selected?: Module, focus?: number) {
  const roll = g.levelRoll
  const fruit = levelFruit(g)
  const world = scene(levelOf(g) + 1)
  const banner = (
    title: string,
    text: string,
  ) => `<div class="world-banner forge" style="background-image:linear-gradient(90deg,#0b052bf5,#0b052b38),url('${world.url}')">
    <b>Level ${levelOf(g) + 1} · ${world.name}</b><strong>${title}</strong><span>${text}</span></div>`
  let html: string
  if (!roll) {
    const goals = thresholdsFor(g, stake)
    const odds = levelOdds(g, stake)
    const minimum = goals.lastIndexOf(0)
    const beforeCoins = thresholdsFor(g, stake, undefined, 0)[3]
    const bonus = goals[3] < beforeCoins ? ` Coin boosts lowered the target from ${beforeCoins} to ${goals[3]}.` : ''
    const ready = g.lines.length === 3
    html =
      banner(
        pic(fruit, 3) +
          ' Collect ' +
          ['Lemons', 'Oranges', 'Grapes', 'Cherries', 'Kiwis', 'Blueberries'][fruit],
        exact(g.levelScore) + ' points · ' + upgradeSteps(g) + ' of 4 score boosts',
      ) +
      `<p class="instruction">Free upgrade spin. <b>${rarities[minimum]} guaranteed.</b> Collect ${goals[3]} or more for Legendary.${bonus}</p>
      <div class="odds-grid">${rarities
        .map(
          (label, i) => `<div data-rank="${i}">${treasure(i + 2)}<strong>${label}</strong>
      <span>${i < minimum ? 'Upgraded' : i === minimum ? 'Minimum' : goals[i] + '+'}</span><b>${ready ? (odds[i] > 0 && odds[i] < 0.001 ? '<0.1' : +(odds[i] * 100).toFixed(1)) + '%' : '—'}</b></div>`,
        )
        .join('')}</div>
      <p class="instruction">${ready ? 'Odds include your lines, Locks and baskets.' : 'Pick three lines on the machine first.'} ${g.locks.length} locked.</p>
      ${coinPreview(g)}
      <div class="decide"><button id="review-board" class="secondary">Adjust lines &amp; Locks</button>
      <button class="primary" data-roll="${stake}" ${!ready ? 'disabled' : ''}>Spin · Free</button></div>`
  } else if (!selected) {
    html =
      banner(
        treasure(roll.rank + 2) + ' ' + rarities[roll.rank],
        FRUITS[fruit] + ' ×' + roll.count + ' collected · ' + (roll.stake ? exact(roll.stake - roll.credit) + ' coins spent' : 'Free spin'),
      ) +
      `${coinPreview(g)}<p class="instruction">Choose a permanent reel upgrade.</p><div class="perks">${roll.options
        .map((id, i) => {
          const [rank, name, description] = modules[id]
          return `<button class="perk module" data-module="${id}" data-rank="${rank}" style="--delay:${i * 80}ms"><span class="perk-art">${upgradeArt(id)}</span><strong>${name}</strong><small>${rarities[rank]}</small><span>${description}</span><b>Choose →</b></button>`
        })
        .join('')}</div>`
  } else {
    const [, name, description] = modules[selected]
    const full = g.wheels.every((w) => w.module)
    const picking = needsFruit(selected) && focus === undefined
    html =
      banner(upgradeArt(selected) + ' ' + name, description) +
      (needsFruit(selected)
        ? `<p class="instruction">Choose a fruit</p><div class="stake-strip">${FRUITS.map((f, i) => (selected === 'mutation' && !i ? '' : `<button data-module="${selected}" data-focus="${i}" aria-label="${f}" aria-pressed="${focus === i}">${pic(i)}</button>`)).join('')}</div>`
        : '') +
      `<p class="instruction">${full ? 'Choose a reel to replace its upgrade.' : 'Install on an empty reel.'}</p>
      <div class="install-grid">${g.wheels
        .map(
          (
            w,
            i,
          ) => `<button data-install="${i}" data-id="${selected}" data-choice="${focus ?? ''}" ${picking || (!full && w.module) ? 'disabled' : ''}><b>R${i + 1}</b>
      ${[0, 1, 2].map((r) => slot(w, r)).map((k) => pic(w.strip[k], displayTier(w, k))).join('')}
      <small>${w.module ? modules[w.module][1] : 'Install'}</small></button>`,
        )
        .join('')}</div>
      <button id="back-upgrades" class="secondary">‹ Other upgrades</button>`
  }
  openDialog(roll ? 'Reel upgrade' : 'Upgrade spin', html, 'world-panel draft upgrade-panel')
  const map = document.createElement('button')
  map.id = 'upgrade-map'
  map.innerHTML = icon('map') + ' Reel map'
  el('#close').before(map)
  map.onclick = () => {
    showReels(g)
    const back = el('#close')
    back.setAttribute('aria-label', 'Back to upgrade')
    back.innerHTML = '<span>‹ Back to upgrade</span>' + icon('x')
    back.focus({ preventScroll: true })
    modal().addEventListener('close', () => {
      upgradePanel(g, stake, selected, focus)
      el('#upgrade-map').focus({ preventScroll: true })
    }, { once: true })
  }
}
