import './levels.css'
import { upgradeArt } from './perks'
import {
  effects,
  FRUITS,
  levelLength,
  levelOf,
  levelTarget,
  payoutTarget,
  targetMissed, taskTarget, taskTargets, upgradeSteps, nextMilestone, wonRun, lastLevel,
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
import { amount, el, icon, pic, treasure } from './layout'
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
  const scoreText = !met && amount(g.levelScore) === amount(target)
    ? amount(target - g.levelScore) + ' short'
    : (met ? '✓ ' : '') + amount(g.levelScore) + ' / ' + amount(target)
  const button = el<HTMLButtonElement>('#run-level')
  button.disabled = disabled
  const progress = el<HTMLButtonElement>('#level-progress')
  progress.disabled = disabled
  const next = nextMilestone(g)
  const tasks = taskTarget(g)
  const done = g.levelTasks >= tasks
  const hint = level >= lastLevel ? 'Final level' : next ? '↑ ' + amount(next) : target ? 'Max odds' : 'Saved level'
  progress.innerHTML = '<b class="' + (done ? 'done' : '') + '">Tasks</b><b>' + (tasks ? g.levelTasks + ' / ' + tasks : '—') + '</b><span>' + hint + '</span>'
  progress.title = g.levelTasks + ' tasks completed · ' + (next ? 'Next upgrade odds at ' + next.toLocaleString('en-US') + ' points' : hint)
  const label = wonRun(g) ? 'Victory' : targetMissed(g) ? 'Missed' : pending(g)
    ? g.levelRoll
      ? 'Choose'
      : 'Upgrade spin'
    : g.levelSpins === levelLength
      ? 'After bet'
      : target ? (levelLength - g.levelSpins) + ' left' : g.levelSpins + ' / ' + levelLength
  button.title = (g.hard ? 'Hard · ' : '') + 'Level ' + level + ' · ' + scene(level).name + ' · Upgrade target ' + FRUITS[levelFruit(g)] +
    (target ? ' · Score ' + g.levelScore.toLocaleString('en-US') + ' of ' + target.toLocaleString('en-US') : '')
  button.setAttribute('aria-label', button.title + ' · ' + label)
  button.classList.toggle('earned', pending(g))
  button.classList.toggle('scoring', !!target)
  button.classList.toggle('met', met && done)
  button.style.setProperty('--progress', 100 * (target ? Math.min(1, g.levelScore / target) : g.levelSpins / levelLength) + '%')
  button.innerHTML =
    '<b>' + (g.hard ? 'Hard ' : target ? 'Lv ' : 'Level ') +
    level +
    '</b><span>' +
    (target ? scoreText : scene(level).name + ' ' + pic(levelFruit(g))) +
    '</span><strong>' +
    label +
    '</strong>' +
    icon('info')
  setWorld(level)
}
function history(g: Game) {
  const r = rulesFor(g)
  return `<div class="level-prices">${FRUITS.map((f, i) => `<span title="${f}">${pic(i)}+${r.cost[i] - levelOf(g)}</span>`).join('')}</div>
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
export function levelPanel(g: Game) {
  const choosing = pending(g)
  if (choosing && g.levelRoll?.installed === undefined) return upgradePanel(g)
  const level = levelOf(g) + Number(choosing)
  const target = choosing ? payoutTarget(level, g.hard) : levelTarget(g)
  const score = choosing ? 0 : g.levelScore
  const left = choosing ? levelLength : levelLength - g.levelSpins
  const remaining = Math.max(0, target - score)
  const tasks = choosing ? taskTargets[level - 1] : taskTarget(g)
  const completed = choosing ? 0 : g.levelTasks
  const status = !target ? 'Saved level · goals start next level' :
    !remaining ? 'Score reached' : !left ? 'Score missed' :
    Math.ceil(remaining / Math.max(1, left - (g.freeSpins ?? 0))).toLocaleString('en-US') + ' per paid spin needed'
  const next = choosing ? target * 2 : nextMilestone(g)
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
      <b>Level ${level}</b><strong>${world.name}</strong>
      <span>${choosing ? 'Base ticket rises to ' + ticketFor(level) + ' coins' : g.levelSpins + ' of ' + levelLength + ' regular spins'}</span>
    </div>
    <div class="level-goal"><b>${g.hard ? 'Hard' : 'Normal'}${target ? ' · Score ' + score.toLocaleString('en-US') + ' / ' + target.toLocaleString('en-US') : ''}</b> · ${status}
      <br><b>Tasks · ${completed} / ${tasks}</b> · ${Math.max(0, tasks - completed)} left
      ${level < lastLevel && target ? '<br>Upgrade odds · ' + (choosing ? 0 : upgradeSteps(g)) + '/4 boosts' +
        (next ? ' · ' + (next - score).toLocaleString('en-US') + ' more points for the next boost' : ' · Maximum') : ''}</div>
    ${
      choosing
        ? `<p class="instruction">New task minimums rise to ×${taskScale(g) + rulesFor(g).taskGrowth}. Choose one permanent card.</p>
      <div class="perks">${cards}</div>
      <details class="previous"><summary>Current prices &amp; active cards</summary>${history(g)}</details>
      <button id="review-board">Inspect the machine first</button>`
        : (wonRun(g) ? '<p>All ten levels cleared!</p>' : targetMissed(g) ? '<p>This run has ended. Select New run to play again.</p>' : g.levelSpins === levelLength
            ? `<p>${g.last?.offer?.overflow ? 'Finish the Overflow' : 'Play or decline the challenge'} to finish this level.</p>`
            : '<p>Meet both targets by spin 20. Paid match coins and net profits from voluntary challenges score points. Both counters reset each level.</p>') + history(g)
    }
    `,
    'world-panel' + (choosing ? ' draft' : ''),
  )
  modal().setAttribute('aria-label', choosing ? 'Choose a level card' : 'Level rules')
}

export function upgradePanel(g: Game, stake = 0, selected?: Module, focus?: number) {
  const exact = (n: number) => n.toLocaleString('en-US')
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
    const ready = g.lines.length === 3
    html =
      banner(
        pic(fruit, 3) +
          ' Collect ' +
          ['Lemons', 'Oranges', 'Grapes', 'Cherries', 'Kiwis', 'Blueberries'][fruit],
        exact(g.levelScore) + ' points · ' + upgradeSteps(g) + ' of 4 odds boosts',
      ) +
      `<p class="instruction">Free upgrade spin. Each score milestone lowers the targets by one. Keep the highest rarity you reach.</p>
      <div class="odds-grid">${rarities
        .map(
          (label, i) => `<div data-rank="${i}">${treasure(i + 2)}<strong>${label}</strong>
      <span>${i ? goals[i] + '+' : 'Minimum'}</span><b>${ready ? (odds[i] > 0 && odds[i] < 0.001 ? '<0.1' : +(odds[i] * 100).toFixed(1)) + '%' : '—'}</b></div>`,
        )
        .join('')}</div>
      <p class="instruction">${ready ? 'Odds include your lines, Locks and baskets.' : 'Pick three lines on the machine first.'} ${g.locks.length} locked · No coins spent.</p>
      <div class="decide"><button id="review-board" class="secondary">Adjust lines &amp; Locks</button>
      <button class="primary" data-roll="${stake}" ${!ready ? 'disabled' : ''}>Spin · Free</button></div>`
  } else if (!selected) {
    html =
      banner(
        treasure(roll.rank + 2) + ' ' + rarities[roll.rank],
        FRUITS[fruit] + ' ×' + roll.count + ' collected · ' + exact(roll.stake - roll.credit) + ' coins spent',
      ) +
      `<p class="instruction">Choose a permanent reel upgrade.</p><div class="perks">${roll.options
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
