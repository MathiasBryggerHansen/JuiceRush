import {
  affordable,
  canPreviewJuice,
  canWithdraw,
  coinCost,
  FRUITS,
  livesLeft,
  lockPreview,
  stranded,

  withdrawPreview,
  type Game,
  type JuiceMode,
} from '../engine/game'
import { boosts } from '../engine/effects'
import { el, icon } from './layout'

const key = 'juice-rush.guide'
let enabled = true
let learned = new Set<string>()
let current = ''
let activeTurn = ''
try {
  const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
  if (saved) {
    enabled = saved.enabled !== false
    learned = new Set(saved.learned)
  } else {
    enabled = !localStorage.getItem('juice-rush.v1')
    save()
  }
} catch {
  /* The guide also works without storage. */
}

function save() {
  try {
    localStorage.setItem(key, JSON.stringify({ enabled, learned: [...learned] }))
  } catch {
    /* Session only */
  }
}

export function changeGuide(action: 'toggle' | 'reset' | 'dismiss') {
  if (action === 'toggle') enabled = !enabled
  if (action === 'reset') {
    enabled = true
    learned.clear()
  }
  if (action === 'dismiss' && el('#coach').dataset.tip) learned.add(el('#coach').dataset.tip!)
  current = ''
  save()
}

type Lesson = [string, string, string]
const zigzagLesson: Lesson = [
  'lines',
  '.line[data-line="3"], .line[data-line="4"]',
  'Try a zigzag. Pick any 3 lines to change where matches can land.',
]

function lesson(g: Game, mode: JuiceMode): Lesson | undefined {
  const tips: Lesson[] = []
  if (g.last?.offer) {
    if (!g.last.offer.overflow)
      tips.push(['offer', '#legendary', 'Decline to keep your winnings. A failed challenge loses the stake.'])
  } else if (mode === 'withdraw') {
    tips.push([
      'draining',
      '.hold.can-drain:enabled',
      'Choose a coin amount to sell the live fruit on that wheel.',
    ])
  } else if (mode === 'invest') {
    tips.push([
      'pumping',
      '#holds',
      'Choose a wheel to buy the upgrades shown. Tap Pump again to cancel for free.',
    ])
  } else if (g.lines.length < 3) {
    tips.push(['pick', '#lines', 'Select three paths. A fourth replaces the oldest selection.'])
  } else if (g.freeSpins) {
    if (g.freeSpins === 3)
      tips.push(['welcome', '#spin', 'Press Free spin. Match 3 or more fruit in a row on a selected line.'])
    if (g.freeSpins === 2) tips.push(zigzagLesson)
    if (g.freeSpins === 1)
      tips.push([
        'lock',
        '#holds',
        'Lock a wheel to keep its three fruit for one spin. It must move next time.',
      ])
  } else if (!affordable(g)) {
    const index = canWithdraw(g)
      ? g.wheels.findIndex((_, i) => {
          const plan = withdrawPreview(g, i)
          const wheels = [...g.wheels]
          wheels[i] = plan.wheel
          return plan.ready && affordable({ ...g, wheels, coins:plan.coins })
        })
      : -1
    if (index >= 0)
      tips.push([
        'rescue',
        '#withdraw',
        'Draining wheel ' + (index + 1) + ' covers this ticket. Check the sale price first.',
      ])
    if (!stranded(g))
      tips.push(['swap', '#spin', 'Swap lines finds an affordable ticket. Review it before spinning.'])
    else if (livesLeft(g))
      tips.push([
        'press',
        '#lives',
        'Juice Press adds coins for one life. Check Drain first.',
      ])
  } else {
    if (g.pours.length) {
      const t = g.pours[0]
      const power = [
        'boosts zigzag matches',
        'discounts future upgrades',
        'collects extra fruit',
        'can act as a Wild',
        'pays neighbors when locked',
        'boosts neighboring wins',
      ][t.fruit]
      tips.push([
        'upgrade',
        '#board',
        'Your upgraded ' + FRUITS[t.fruit] + ' ' + power + '. Tap it to inspect.',
      ])
    }
    if (g.withdrawn)
      tips.push([
        'tiers',
        '#perks',
        'Pump dry fruit to bring it back. Installed reel upgrades survive Drain.',
      ])
    tips.push([
      'cost',
      '#cost',
      'This spin costs ' + coinCost(g) + ' coins. Lines collect juice. Matches pay coins.',
    ])
    if (g.boosts?.length)
      tips.push(['boost', '#task-help', 'This turn only · ' + g.boosts.map((f) => boosts[f]).join(' + ')])
    if (g.tasks.some((t) => t.kind === 'collect'))
      tips.push([
        'collect',
        '#tasks',
        'Collect adds the fruit on your lines before they move. Stripes show your next gain.',
      ])
    if (canWithdraw(g) && !g.wheels.some((w) => w.module))
      tips.push([
        'drain',
        '#withdraw',
        'Preview Drain. Trade all live fruit on one wheel for coins.',
      ])
    if (canPreviewJuice(g)) {
      const i = g.wheels.findIndex((_, i) => lockPreview(g, i).transfers.length)
      if (i !== -1) {
        const t = lockPreview(g, i).transfers[0]
        tips.push([
          'pump',
          '#juice',
          'Try Pump. Wheel ' + (i + 1) + ' can upgrade ' + FRUITS[t.fruit] + '. Previewing is free.',
        ])
      }
    }
    if (g.tasks.some((t) => t.kind === 'include'))
      tips.push(['use', '#tasks', 'Use needs the whole target on one ticket. Try overlapping lines.'])
    tips.push(zigzagLesson)
    tips.push(['lock', '#holds', 'Lock a wheel for one spin. It must move next time.'])
    tips.push(['match', '#tasks', 'Match checks the landed streak. Separate pairs can’t add up to a win.'])
    if (g.tasks.some((t) => t.special))
      tips.push([
        'special',
        '#tasks',
        'Tap a gold bolt to see the boost you can earn for the following turn.',
      ])
    if (g.wheels.some((w) => w.module))
      tips.push([
        'tiers',
        '#perks',
        'Tap a jewel under a reel to review its permanent upgrade.',
      ])
    tips.push([
      'level',
      '#run-level',
      'Tap Level for your upgrade target. After 20 spins, stake coins or play for free.',
    ])
  }
  return tips.find(([id]) => !learned.has(id))
}

export function renderCoach(g: Game, ready: boolean, busy: boolean, mode: JuiceMode) {
  const button = el('#tips')
  button.textContent = enabled ? 'Guide on' : 'Guide off'
  button.setAttribute('aria-pressed', String(enabled))
  const turn = g.seed + '/' + g.stats.spins
  if (turn !== activeTurn) {
    if (current) {
      learned.add(current)
      save()
    }
    activeTurn = turn
    current = ''
  }
  document.querySelectorAll('.coached').forEach((target) => target.classList.remove('coached'))
  const box = el('#coach')
  const tip =
    enabled &&
    ready &&
    !busy &&
    el('#risk').hidden &&
    !el('#game').classList.contains('game-over') &&
    lesson(g, mode)
  box.hidden = !tip
  if (!tip) return
  const [id, selector, text] = tip
  if (!mode) current = id
  box.dataset.tip = id
  document.querySelectorAll(selector).forEach((target) => target.classList.add('coached'))
  const copy = document.querySelector('.house > .mobile-tip')
  if (copy) copy.textContent = text
  box.innerHTML =
    '<span>' + text + '</span><button id="dismiss" aria-label="Dismiss tip">' + icon('x') + '</button>'
}

export function house(spins: number) {
  return `<div class="house"><strong>On the house</strong>
    <div aria-hidden="true">${[0, 1, 2].map((n) => '<i class="' + (n < spins ? 'full' : '') + '"></i>').join('')}</div>
    <b>${spins} free spin${spins === 1 ? '' : 's'} left</b>
    <span>Lines collect juice. Matches pay coins. Tasks start on spin four.</span><span class="mobile-tip"></span></div>`
}
