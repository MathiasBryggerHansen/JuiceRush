import './ui/treasures.css'
import { install, levelFruit, type Module } from './engine/modules'
import { coinPreview, enterLevelPanel, levelPanel, scoreRule, upgradePanel } from './ui/levels'
import { chooseCard, pending, levelLength, levelOf, levelTarget, taskTarget, targetMissed, wonRun } from './engine/levels'
import { showReels } from './ui/reels'
import './ui/cabinet.css'
import './ui/panels.css'
import './ui/legendary.css'
import { legendaryLayout, previewOdds, showProgress, showCrossings } from './ui/legendary'
import { Synth } from './audio/synth'
import {
  affordable,
  spinLevel,
  empty,
  pressValue,
  canPreviewJuice,
  type JuiceMode,
  decline,
  combinations,
  createRun,
  juicePercent,
  hold,
  isBigWin,
  juiceWheel,
  livesLeft,
  press,
  spin,
  stranded,
  toggleLine,
} from './engine/game'
import { restore, serialize } from './engine/save'
import { previewRisk, renderBalance, riskDetails, tankDetails, celebrateThresholds } from './ui/overflow'
import { spinDetails } from './ui/spinOdds'
import { beginPour, renderLocks, previewFlavor } from './ui/locks'
import { highlightLines, render, renderSound, showResult } from './ui/hud'
import { changeExample } from './ui/powers'
import { Stage } from './render/stage'
import { onChallengeOffered, setMusicClock } from './render/world'
import { el, layout, many, coin, pic } from './ui/layout'
import { breakdown, inspect, modal, openDialog, paytable } from './ui/panels'
import './ui/mobile.css'
import './ui/progression.css'
import './ui/boosts.css'
import './ui/artwork.css'
import './ui/hd.css'
import './ui/hd-phone.css'
import './ui/digital.css'
import './ui/concept.css'
import './ui/warning.css'
import { boosts } from './engine/effects'
import { changeGuide } from './ui/coach'
import { boostDetails, wheelDetails } from './ui/perks'

const KEY = 'juice-rush.v1'
const randomRun = (hard = false) => createRun(crypto.getRandomValues(new Uint32Array(1))[0], hard)
let game = randomRun()
let busy = false,
  ready = false
let percent = 0
let choosing: JuiceMode = null
let pumpWheel: number | undefined
let warned = false
function save() {
  try {
    localStorage.setItem(KEY, serialize(game))
  } catch {
    if (warned) return
    warned = true
    const warning = el('#save-warning')
    warning.hidden = false
    window.setTimeout(() => (warning.hidden = true), 6000)
  }
}
layout()
legendaryLayout()
try {
  game = restore(localStorage.getItem(KEY)) ?? game
  percent = game.wager?.percent ?? 0
} catch {
  warned = false
}
const audio = new Synth(game.sound, () => renderSound(audio.playing))
setMusicClock(audio.music)
const tanks = many('.tank')
const stage = new Stage(audio, game, (f, n) => renderBalance(tanks[f], n, game))
const spinButton = el<HTMLButtonElement>('#spin')
const soundButton = el('#sound')
const skipButton = el('#skip')
const cells = many('.cell')
const lines = many('.line')
const holds = many('.hold')

function renderIdle(wheel?: number) {
  render(game, ready, busy, percent, choosing, pumpWheel ?? wheel, pumpWheel !== undefined)
}

function act() {
  save()
  renderIdle()
}

function chooseJuice(mode: JuiceMode) {
  if (busy || !ready) return
  if (mode === 'invest' && !canPreviewJuice(game)) return
  if (mode === 'invest') stage.preparePump()
  pumpWheel = undefined
  choosing = mode === choosing ? null : mode
  stage.preview(-1)
  if (!choosing) audio.button('cancel')
  renderIdle()
}
el('#juice').onclick = () => chooseJuice('invest')

// A tap outside the wheel controls dismisses the quote without activating what is behind it.
document.addEventListener('click', (event) => {
  if (pumpWheel === undefined || (event.target as Element).closest('.hold.can-juice:enabled')) return
  event.preventDefault()
  event.stopPropagation()
  chooseJuice(null)
}, true)

function changeHold(i: number) {
  if (busy || !hold(game, i)) return
  choosing = null
  audio.button(game.locks.includes(i) ? 'lock' : 'unlock')
  act()
}
async function showGuide(page: string) {
  const guide = await import('./ui/guide')
  if (!modal().open) guide.showGuide(game, page)
}
function panel(name: string) {
  if (name === 'spin-odds') openDialog('Next spin', spinDetails(game), 'details')
  if (name === 'bank')
    openDialog(
      'Coin balance',
      `
    <div class="notice">${coin} <b>${game.coins.toLocaleString('en-US')} coins</b> · ${game.stats.spins} spins</div>
    <p>Select the green Juice Line to harvest fruit and win juice. Other lines pay coins. Pump also costs coins for each upgraded fruit.</p>
    ${coinPreview(game)}
    <h3>Level score · ${game.levelScore.toLocaleString('en-US')}</h3>
    <p>${scoreRule(game)} Spending coins keeps your score intact. Score resets each level.</p>
    <p>Meet both targets by spin 20. Surplus score improves your free reel upgrade odds.</p>`,
      'details',
    )
  if (name === 'level') enterLevelPanel(game, audio)
  if (name === 'boosts') openDialog('Legendary powers', boostDetails(game), 'details')
  if (['paytable', 'lives', 'payouts', 'legendary'].includes(name)) {
    el('#paytable').classList.remove('hot')
    openDialog('Paytable', paytable(game), 'prizes')
    if (name !== 'paytable') el(`[data-page="${name}"]`).click()
  }
  if (name === 'risk') {
    const forced = !!game.last?.offer?.overflow
    openDialog(
      forced ? 'Overflow · Required' : 'Pressure',
      riskDetails(game),
      forced ? 'overflow-alert' : 'risks',
    )
  }
  if (name === 'reels') showReels(game)
  if (name === 'help' || name === 'tasks') void showGuide(name)
  if (name === 'last') openDialog('Spin breakdown', breakdown(game), 'details')
  if (name === 'win' || name === 'restart' || name === 'empty' || name === 'miss')
    openDialog(
      name === 'win' ? 'Victory · All 10 levels cleared!' : name === 'miss' ? 'Level ' + levelOf(game) + ' · Target missed' : name === 'empty' ? 'No lives left' : 'Restart run?',
      `${name === 'empty' ? '<p>You can’t afford a spin. Restart with three fresh strawberries or cancel to review your options.</p>' : ''}
      ${name === 'win' ? '<p>You finished with <b>' + game.coins.toLocaleString('en-US') + ' coins</b> and completed <b>' + game.stats.completed + ' tasks</b> this run.</p>' : ''}
      ${name === 'miss' ? '<p>You scored <b>' + game.levelScore.toLocaleString('en-US') + '</b> of ' + levelTarget(game).toLocaleString('en-US') + ' points and completed ' + game.levelTasks + ' of ' + taskTarget(game) + ' tasks in 20 spins. Your run has ended.</p>' : ''}
      <p>Meet both goals in 20 spins per level. Normal starts with 400 coins. Hard starts with 260 and has higher goals and Pump fees.</p>
      <p>This erases your current run, including all juice, upgrades, tasks and stats. Sound preferences are kept.</p>
    <div class="decide"><button id="cancel" class="secondary">Cancel</button><button id="confirm" class="primary">Normal</button><button id="confirm-hard" class="secondary">Hard</button></div>`,
      'confirm',
    )
}
let epoch = 0
async function pour(i: number) {
  if (busy || !ready || !choosing) return
  if (choosing === 'invest' && pumpWheel !== i) {
    pumpWheel = i
    audio.button('line')
    renderIdle()
    return
  }
  pumpWheel = undefined
  const before = structuredClone(game)
  const transfers = juiceWheel(game, i, percent)
  if (!transfers.length) return
  audio.button('confirm')
  if (audio.music.fadeIntro() || (before.last?.offer && !game.last?.offer)) audio.music.play('waiting')
  const mode = choosing
  choosing = null
  const id = ++epoch
  save()
  busy = true
  const controls = el('#console')
  const gauges = el('#gauges')
  el<HTMLButtonElement>('#reels').disabled = true
  controls.inert = gauges.inert = true
  controls.classList.add('juicing')
  skipButton.hidden = false
  audio.unlock()
  try {
    // Keep only the committed wheel's gauges during the animation, including on touch.
    renderLocks(before, false, percent, mode, i, 'commit')
    if (!percent) previewRisk(before, game, true)
    await stage.pour(before, game, transfers, beginPour(transfers), () => {
      if (id === epoch) render(game, ready, busy, percent)
    })
  } finally {
    controls.inert = gauges.inert = false
    controls.classList.remove('juicing')
    if (id === epoch) {
      busy = false
      render(game, ready, busy, percent)
      if (pending(game)) panel('level')
    }
  }
}

async function showInstallation() {
  const id = ++epoch
  modal().close()
  save()
  busy = true
  renderIdle()
  audio.chord(4)
  try {
    await stage.installUpgrade(game)
  } finally {
    if (id === epoch) {
      busy = false
      renderIdle()
      levelPanel(game)
    }
  }
}

async function playUpgrade(stake: number) {
  const before = structuredClone(game)
  if (!spinLevel(game, stake)) return
  modal().close()
  save()
  const id = ++epoch
  busy = true
  render(before, ready, true)
  const target = levelFruit(game)
  const landed = [...before.locks]
  el('main').classList.add('level-rolling')
  el('#cost h3').textContent = 'Upgrade spin'
  function counter() {
    const count = showCrossings(game, [target], landed, true)[target]
    el('#cost>div').innerHTML = pic(target) + ' × ' + count
  }
  counter()
  // Reuse the reel animation without replaying the previous paid spin's receipt.
  const animation = {
    ...game,
    last: {
      free: true as const,
      hits: [],
      combo: 1,
      cost: empty(),
      absorbed: empty(),
      rewards: empty(),
      completed: [],
      expired: [],
      total: 0,
    },
  }
  try {
    await stage.play(
      before,
      animation,
      (i) => {
        landed.push(i)
        counter()
      },
      () => {
        audio.music.play('waiting')
        audio.chord(2 + game.levelRoll!.rank)
      },
    )
  } finally {
    el('main').classList.remove('level-rolling')
    if (id === epoch) {
      busy = false
      stage.sync(game)
      renderIdle()
      levelPanel(game)
    }
  }
}

async function commit() {
  if (!ready || busy || choosing) return
  if (wonRun(game)) return panel('win')
  if (targetMissed(game)) return panel('miss')
  stage.preview(-1)
  const forced = !!game.last?.offer?.overflow
  if (!forced && !percent && game.levelSpins === levelLength) {
    if (decline(game)) {
      audio.music.play('waiting')
      act()
    }
    if (wonRun(game)) return panel('win')
    enterLevelPanel(game, audio)
    return
  }
  if (!forced && !percent && press(game)) {
    audio.music.play('waiting')
    if (game.lines.length !== 3) game.lines = [0, 1, 2]
    audio.glug()
    stage.sync(game, true)
    act()
    el('#spin-result').textContent = 'Juice Press added ' + pressValue(game) + ' coins.'
    return
  }
  if (!forced && !percent && !livesLeft(game) && stranded(game)) {
    if (game.last?.offer) {
      decline(game)
      audio.music.play('waiting')
      act()
      return
    }
    return panel('empty')
  }
  if (game.lines.length !== 3) return
  if (!forced && !percent && !affordable(game)) {
    const choices = combinations.filter((lines) => affordable(game, lines))
    game.lines = [
      ...choices.sort(
        (a, b) =>
          b.filter((l) => game.lines.includes(l)).length - a.filter((l) => game.lines.includes(l)).length,
      )[0],
    ]
    act()
    highlightLines()
    el('#spin-result').textContent = 'Affordable paylines selected. Review the cost before spinning.'
    return
  }
  const before = structuredClone(game)
  const r = spin(game, percent || undefined)
  if (!r) return
  if (r.boosts?.length) audio.legendarySpin()
  const id = ++epoch
  save()
  // Commit a full deterministic outcome before any presentation work.
  busy = true
  el('#spin-result').textContent = ''
  el('#paytable').classList.remove('hot')
  render(before, ready, busy, percent)
  const landed = [...before.locks]
  const big = isBigWin(r)
  await stage.play(
    before,
    game,
    (i) => {
      if (!r.gamble) return
      landed.push(i)
      showProgress(game, r.gamble, landed, true)
    },
    () => {
      if (r.gamble) audio.music.play(r.gamble.won ? 'victory' : 'waiting')
      else audio.music.play(big ? 'bonus' : 'waiting')
    },
  )
  if (id !== epoch) return
  percent = 0
  busy = false
  render(game, ready, busy, percent)
  if (r.offer) {
    onChallengeOffered()
    audio.music.play('legendary')
  }
  if (big) el('#paytable').classList.add('hot')
  showResult(r, game, before.levelScore)
  if (r.completed.some(t => t.special)) audio.chord(3)
  const expired = r.boosts?.filter(f => !game.boosts?.includes(f))
  if (expired?.length) {
    if (!r.completed.some(t => t.special)) audio.glug(false)
    el('#spin-result').textContent += ' Expired: ' + expired.map(f => boosts[f]).join(', ') + '.'
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      el('#spin').animate([{ filter: 'brightness(1.7) drop-shadow(0 0 1em gold)' }, { filter: 'none' }], 620)
  }
  celebrateThresholds(before, game)
  if (wonRun(game)) return panel('win')
  if (targetMissed(game)) return panel('miss')
  if (pending(game)) {
    audio.chord(4)
    panel('level')
    return
  }
  if (r.offer?.overflow) {
    audio.chord(3)
    panel('risk')
  } else if (r.offer) audio.chord(4)
}

el('#accept').onclick = () => {
  if (busy || !game.last?.offer || game.last.offer.overflow) return
  percent = juicePercent(game.last.offer)
  act()
}
el('#decline').onclick = () => {
  if (busy || game.last?.offer?.overflow) return
  percent = 0
  decline(game)
  audio.music.play('waiting')
  act()
  if (ready && pending(game)) panel('level')
  if (ready && wonRun(game)) panel('win')
}
function resumeMusic(event: Event) {
  // The speaker handles its own click. Resuming on pointerdown there would
  // turn that very same click into a mute.
  if (!audio.enabled || audio.playing || event.composedPath().includes(soundButton)) return
  audio.unlock()
}
// The two large switches physically bottom out on press and spring back on
// release. A touch may have to wait for pointerup to unlock the audio clock.
let pressedPointer: number | undefined
function pressAction(button: HTMLButtonElement) {
  if (button === spinButton) audio.button('spin')
  else if (!choosing) audio.button('pump')
}
document.addEventListener(
  'pointerdown',
  (e) => {
    if (e.pointerType === 'mouse') resumeMusic(e)
    if (e.button !== 0 || !e.isPrimary || pumpWheel !== undefined) return
    const button = (e.target as Element).closest('button')
    if (!button) return
    if (button.disabled) return audio.button('disabled')
    if (button.matches('#spin, #juice') && !choosing && audio.playing) {
      pressedPointer = e.pointerId
      pressAction(button)
    }
  },
  true,
)
document.addEventListener('pointercancel', () => { pressedPointer = undefined }, true)
document.addEventListener('pointerup', (e) => {
  resumeMusic(e)
  if (pressedPointer === e.pointerId) {
    audio.button('rebound')
    pressedPointer = undefined
  } else if (e.button === 0 && e.isPrimary && pumpWheel === undefined) {
    const button = (e.target as Element).closest<HTMLButtonElement>('#spin:enabled, #juice:enabled')
    if (button) pressAction(button)
  }
}, true)
document.addEventListener('click', (e) => {
  resumeMusic(e)
  const button = (e.target as Element).closest('button')
  // Internal tab changes use .click() and must not echo the original press.
  if (!button || !e.isTrusted || button.matches('#sound, .hold, .line, #cancel-pump')) return
  if (button.matches('#spin, #juice')) {
    if (!e.detail) pressAction(button)
  } else audio.button('menu')
}, true)
document.addEventListener('keydown', (e) => {
  if (!e.repeat) resumeMusic(e)
  if (e.target === soundButton && (e.code === 'Enter' || e.code === 'Space')) return
  if (modal().open) return
  if (choosing && e.code === 'Escape') {
    chooseJuice(null)
    return
  }
  if (e.code === 'Space') {
    if (choosing && (e.target as Element).closest?.('.hold, #cancel-pump')) return
    if ((e.target as Element).closest?.('#tips, #dismiss, #perks, .task-boost, #active-powers, #boost-notice, #risk, #run-level, .tank, #spin-odds')) return
    if (
      e.target === el('#wallet') ||
      e.target === el('#lives') ||
      e.target === el('#reels') ||
      e.target === el('#help') ||
      e.target === el('#task-help')
    )
      return
    if (!busy && (choosing || e.target === el('#juice'))) return
    if ((percent || game.last?.offer?.overflow) && !busy) return
    e.preventDefault()
    if (e.repeat) return
    if (busy) stage.skip()
    else {
      audio.button(spinButton.disabled ? 'disabled' : 'spin')
      void commit()
    }
  }
})
cells.forEach(
  (b) =>
    (b.onclick = () => {
      const i = Number(b.dataset.i),
        r = Number(b.dataset.r)
      openDialog('Fruit inspector', inspect(game, i, r, percent, choosing), 'inspector', b)
    }),
)
let touchPreview = 0
function previewControl(action: 'lock' | 'line', i: number) {
  if (busy || pumpWheel !== undefined) return
  if (action === 'lock' && choosing) {
    renderIdle(i < 0 ? undefined : i)
    return
  }
  if (action === 'line') {
    clearTimeout(touchPreview)
    stage.preview(i, 0, 7, lines[i]?.classList.contains('juice-line'))
  }
  if (action === 'lock')
    previewFlavor(percent || game.last?.offer?.overflow ? { ...game, boosts: undefined } : game, i)
  if (!choosing) previewOdds(game, action, i)
}
holds.forEach((b, i) => {
  b.onclick = () => {
    if (choosing) void pour(i)
    else changeHold(i)
  }
  b.onpointerenter = (e) => {
    if (e.pointerType !== 'touch') previewControl('lock', i)
  }
  b.onfocus = () => {
    if (b.matches(':focus-visible')) previewControl('lock', i)
  }
  b.onpointerleave = b.onblur = () => {
    previewControl('lock', -1)
  }
})
// Moving between lines crosses a gap, then the previous button loses focus
// after the new one has already shown its preview. Clear only on group exit.
const lineButtons = el('#lines > div')
lineButtons.onpointerleave = (e) => {
  if (e.pointerType !== 'touch') previewControl('line', -1)
}
lineButtons.addEventListener('focusout', (e) => {
  if (!(e.relatedTarget instanceof Node && lineButtons.contains(e.relatedTarget))) previewControl('line', -1)
})
lines.forEach((b, i) => {
  b.onpointerenter = (e) => {
    if (e.pointerType !== 'touch') previewControl('line', i)
  }
  b.onfocus = () => {
    if (b.matches(':focus-visible')) previewControl('line', i)
  }
  b.onclick = (e) => {
    if (busy) return
    toggleLine(game, i)
    audio.button(game.lines.includes(i) ? 'line' : 'unline')
    if ((e as PointerEvent).pointerType === 'touch') {
      clearTimeout(touchPreview)
      stage.preview(i, 0, 7, lines[i]?.classList.contains('juice-line'))
      touchPreview = window.setTimeout(() => {
        if (!busy) stage.preview(-1)
      }, 950)
    }
    act()
    highlightLines()
  }
})
spinButton.onclick = () => void commit()
skipButton.onclick = () => stage.skip()
soundButton.onclick = () => {
  game.sound = audio.enabled = !audio.playing
  audio.unlock()
  audio.button('menu')
  save()
  renderSound(audio.playing)
}
for (const name of ['last', 'paytable', 'help', 'reels', 'restart'])
  el('#' + name).onclick = () => panel(name)
document.addEventListener('click', (e) => {
  const node = (e.target as Element).closest<HTMLElement>('button')
  if (e.target === modal()) {
    const b = modal().getBoundingClientRect()
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      modal().close()
  }
  if (!node) return
  if (!busy && node.dataset.tank !== undefined) {
    const f = Number(node.dataset.tank)
    openDialog('Legendary odds', tankDetails(game, f), 'tank-details')
  }
  if (!busy && ready) {
    if (pending(game)) {
      if (node.dataset.roll) return void playUpgrade(Number(node.dataset.roll))
      if (node.id === 'back-upgrades') return upgradePanel(game)
      if (node.dataset.module)
        return upgradePanel(
          game,
          0,
          node.dataset.module as Module,
          node.dataset.focus ? Number(node.dataset.focus) : undefined,
        )
      if (
        node.dataset.install &&
        install(
          game,
          Number(node.dataset.install),
          node.dataset.id as Module,
          node.dataset.choice ? Number(node.dataset.choice) : undefined,
        )
      ) {
        return void showInstallation()
      }
    }
  }
  if (node.dataset.reward !== undefined)
    openDialog('Task reward', boostDetails(game, Number(node.dataset.reward)), 'details')
  if (node.dataset.perk !== undefined && !busy) {
    const i = Number(node.dataset.perk)
    openDialog('Wheel ' + (i + 1), wheelDetails(game, i), 'details')
  }
  if (['tips', 'dismiss', 'reset-guide'].includes(node.id)) {
    changeGuide(node.id === 'tips' ? 'toggle' : node.id === 'dismiss' ? 'dismiss' : 'reset')
    if (node.id === 'reset-guide') modal().close()
    if (!busy) renderIdle()
  }
  if (node.dataset.card !== undefined && !busy && ready && chooseCard(game, Number(node.dataset.card))) {
    modal().close()
    audio.music.setLevel(levelOf(game))
    choosing = null
    percent = 0
    save()
    stage.preview(-1)
    stage.sync(game, true)
    renderIdle()
    audio.chord(4)
    return
  }
  if (node.id === 'review-board') modal().close()
  if (node.dataset.guide !== undefined) {
    openDialog(
      'Paytable',
      paytable(game, Number(node.dataset.guide), Number(node.dataset.tier ?? 1)),
      'prizes',
    )
    modal().querySelector<HTMLButtonElement>('.power[aria-pressed=true]')?.focus({ preventScroll: true })
  }
  if (node.dataset.page) {
    many('.pay-nav button').forEach((b) => b.setAttribute('aria-pressed', String(b === node)))
    many('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== node.dataset.page))
  }
  if (node.closest('.power-guide')) changeExample(node, game)
  if (node.dataset.open) panel(node.dataset.open)
  if (node.id === 'close' || node.id === 'cancel') modal().close()
  if (node.dataset.wheel) {
    changeHold(Number(node.dataset.wheel))
    modal().close()
  }
  if (node.id === 'confirm' || node.id === 'confirm-hard') {
    choosing = null
    percent = 0
    epoch++
    stage.skip()
    busy = false
    game = randomRun(node.id === 'confirm-hard')
    game.sound = audio.enabled
    audio.music.setLevel(levelOf(game))
    modal().close()
    stage.preview(-1)
    stage.sync(game)
    el('#paytable').classList.remove('hot')
    startIntro('opening')
    el('#spin-result').textContent = ''
  }
})
function startIntro(mode: 'opening' | 'reload') {
  ready = false
  act()
  stage.intro(mode, () => {
    ready = true
    renderIdle()
    if (pending(game) && !modal().open) panel('level')
    if (wonRun(game) && !modal().open) panel('win')
    if (targetMissed(game) && !modal().open) panel('miss')
  })
}
async function start() {
  const cabinet = el('main')
  cabinet.inert = true
  render(game, ready, busy, percent)
  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  const reload = navigation?.type === 'reload'
  // Prepare the opening track alongside the board. On refresh the saved board goes first.
  if (!reload) audio.music.setLevel(levelOf(game))
  await stage.init()
  if (reload) {
    audio.music.restoreLoop()
    audio.music.setLevel(levelOf(game))
  }
  startIntro(reload ? 'reload' : 'opening')
  renderSound(audio.playing)
  cabinet.inert = false
  if (location.hash.startsWith('#rules/')) void showGuide(location.hash.slice(7))
}
void start().catch((error) => {
  console.error(error)
  openDialog(
    'Graphics unavailable',
    '<p>Enable WebGL and hardware acceleration in your browser, then reload to play.</p>',
    'confirm',
  )
})
