import './powers.css'
import { rulesFor } from '../engine/levels'
import {
  FRUITS,
  RULES,
  type Game,
  UPGRADES,
  WILD_ORDER,
  createGame,
  LINES,
  kiwiFlavor,
  powerAt,
  scoreBoard,
  concentratePercent,
  effectivePower,
} from '../engine/game'
import { collectionFruits } from '../engine/collection'
import { colors } from '../render/fruit'
import { pic, amount, icon } from './layout'

const targets = (tier: number) =>
  WILD_ORDER.slice(0, tier)
    .map((f) => FRUITS[f])
    .join(', ')
export const powers = [
  'Multiply a winning Lemon streak on either zigzag. The strongest Zest applies. All real Lemons add their tier bonus.',
  'Boost nearby Lemon, Kiwi and Blueberry powers, including diagonals.',
  'All selected lines count the basket for tasks. The green line also fills tanks. Each tier adds a new fruit up to Tier 5.',
  'Fill gaps in a match. Each tier unlocks another fruit, up to Blueberry at Tier 5.',
  'Lock this wheel to give each live neighbor juice in its own tank before the spin.',
  'Boost other fruit wins that touch this Blueberry, including diagonals.',
]

export function effect(f: number, t: number, r = RULES, value?: number) {
  return [
    `×${value ?? powerAt('zest', t, r)} on either zigzag. Straight lines keep the intrinsic bonus.`,
    `+${concentratePercent(t, r)}% to Zest and Royal bonuses and Kiwi income. Only the strongest Orange counts.`,
    `One extra each · ${collectionFruits(2, t).slice(1)
      .map((id) => FRUITS[id])
      .join(', ')}. Collect one set per line.`,
    `Can stand in for ${targets(t)}.`,
    value !== undefined
      ? `+${value} per live neighbor. Round the total once per Kiwi. Lock to preview.`
      : `+${powerAt('flavor', t, r)} per neighbor, up to +${8 * powerAt('flavor', t, r)} from eight neighbors.`,
    `×${value ?? powerAt('royal', t, r)} on nearby wins by other fruit. Only the strongest Blueberry counts per streak.`,
  ][f]
}
const rules = [
  'Zest applies to a real Lemon in a winning zigzag. Cherry substitutes bring no Lemon tiers. Multiply by Royal and the line combo before rounding.',
  'Each upgraded fruit uses the strongest live Orange in the eight surrounding spots. Only the bonus above ×1 grows. Kiwi checks before the spin and rounds its total once. Lemon and Blueberry check after landing. Grape, Cherry and Orange stay unchanged.',
  'Every fruit in the basket counts toward Collect tasks, including one-spin goals. A locked or landed basket can help both challenge targets at once. Only the Grape counts for matches.',
  'One real fruit must anchor the match. Each wild fills one spot per line without lending its tiers. The game chooses the highest combined match payout. Costs and both types of Collect task still count Cherries.',
  'Flavor counts the eight surrounding positions, including diagonals, regardless of lines. Each locked Kiwi pays independently. Dry fruit earns nothing. Preview with Lock. The juice arrives on Spin.',
  'A Blueberry can be off the selected lines and boost several streaks. Each streak uses the highest nearby Royal multiplier, which multiplies with Zest. Blueberry coin matches can still offer Royal challenges.',
]
const modes = [
  ['3 in a row', '4 in a row', 'Straight'],
  ['Lemon', 'Kiwi', 'Blueberry'],
  ['1 line', '3 lines'],
  ['Newest match', 'Try Blueberry'],
  ['Center', 'Corner'],
  ['1 Blueberry', '2 Blueberries'],
]
function tile(f: number, t = 0) {
  return `<span class="demo-tile" style="--juice:${colors[f]}" role="img" aria-label="${FRUITS[f]}${t ? ' tier ' + t : ''}">${pic(f, t)}${t ? `<i>${t}</i>` : ''}</span>`
}
function example(game: Game, f: number, t: number, m: number) {
  // A separate board demonstrates just the relevant cells, never the player's run.
  const g = createGame(1)
  g.cards = game.cards
  const r = rulesFor(g)
  g.lines = [1]
  g.juice[5] = 0
  const w = g.wheels[1]
  const run = (fruit: number, n = 3) => {
    g.wheels.forEach((v, i) => {
      v.strip[1] = i < n ? fruit : (fruit + i - n + 1) % 6
    })
  }
  const score = () => scoreBoard(g).hits[0]
  const result = (visual: string, label: string, value: string, note: string) => `
    <div class="scene">${visual}</div><div class="demo-result"><span>${label}</span><strong>${value}</strong><div>${note}</div></div>`
  const line = (s: string) => `<div class="demo-line">${s}</div>`
  const repeat = (fruit: number, n: number) => tile(fruit).repeat(n)
  const center = tile(f, t)
  w.tiers[1] = t
  if (f === 0) {
    const n = m ? 4 : 3
    g.lines = [m === 2 ? 1 : 3]
    const path = LINES[g.lines[0]]
    g.wheels.forEach((v, i) => {
      v.strip[path[i]] = i < n ? 0 : 1 + (i % 2)
    })
    const hit = score()
    const base = r.base[0] * r.streak[n]
    return result(
      '<div class="demo-zig">' +
        path
          .slice(0, n)
          .map((row, i) => `<div style="grid-area:${row + 1}/${i + 1}">${i === 1 ? center : tile(0)}</div>`)
          .join('') +
        '</div>',
      m === 2 ? 'Straight line' : 'Zigzag · ×' + hit.zest,
      `${base} → ${amount(hit.paid)}`,
      m === 2 ? 'Zest needs a zigzag.' : `Tier ${t} adds <b>${amount(hit.paid - base)} coins</b>.`,
    )
  }
  if (f === 1) {
    const fruit = [0, 4, 5][m]
    const power = (['zest', 'flavor', 'royal'] as const)[m]
    const tier = m === 1 ? 4 : 3
    w.strip[1] = 1
    const target = g.wheels[2]
    target.strip[1] = fruit
    target.tiers[1] = tier
    const before = powerAt(power, tier, r)
    const after = effectivePower(g, 2, 1, power)
    const unit = m === 1 ? '+' : '×'
    return result(
      line(center + tile(fruit, tier)),
      ['Zigzag · Zest', 'Locked · per neighbor', 'Royal Fortune'][m],
      `${unit}${before} → ${unit}${after}`,
      `Tier ${t} Orange adds <b>${concentratePercent(t, r)}%</b> to the ${FRUITS[fruit]} ${m === 1 ? 'income' : 'bonus'}.`,
    )
  }
  if (f === 2) {
    const fruits = collectionFruits(f, t)
    const crossings = m ? 3 : 1
    return result(
      `<div class="basket-demo">${center}<div>${fruits.map((id) => pic(id)).join('')}</div></div>`,
      `Collect · ${crossings * fruits.length} fruit`,
      `+${1 + t} Grape juice on green`,
      `+1 juice each on green · ${fruits.slice(1).map((id) => FRUITS[id]).join(', ')}<br>Each fruit counts once per crossing for one-spin goals.`,
    )
  }
  if (f === 3) {
    const target = m ? 5 : WILD_ORDER[Math.min(t, 5) - 1]
    run(target)
    w.strip[1] = 3
    const hit = score()
    return result(
      line(tile(target) + center + tile(target)),
      FRUITS[target] + ' match',
      hit ? `+${hit.paid} coins` : 'No match',
      hit
        ? `Wild Cherry fills the middle spot. <b>Can copy</b> · ${targets(t)}.`
        : 'Blueberry needs <b>Tier 5</b>. Try raising the Cherry’s tier.',
    )
  }
  if (f === 4) {
    w.tiers[1] = 0
    const index = m ? 0 : 1
    const source = g.wheels[index]
    source.strip[index] = 4
    source.tiers[index] = t
    g.locks = [index]
    const { sources, income } = kiwiFlavor(g)
    const count = sources[0]?.cells.length ?? 0
    const grid = g.wheels.slice(0, m ? 2 : 3).map(
      (v) =>
        '<div class="demo-wheel">' +
        v.strip
          .slice(0, m ? 2 : 3)
          .map((id, i) => tile(id, v.tiers[i]))
          .join('') +
        '</div>',
    )
    return result(
      '<div class="demo-neighbors">' + grid.join('') + '</div>',
      `Locked · ${count} neighbors × ${sources[0]?.amount ?? 0}`,
      '+' + count * (sources[0]?.amount ?? 0) + ' juice',
      income.map((n, j) => (n ? `<span style="color:${colors[j]}">+${n} ${FRUITS[j]}</span>` : '')).join(' '),
    )
  }
  run(0)
  w.tiers[1] = 0
  w.strip[0] = 5
  w.tiers[0] = t
  if (m) {
    g.wheels[2].strip[0] = 5
    g.wheels[2].tiers[0] = t
  }
  const hit = score()
  return result(
    '<div class="demo-royal"><div>' + center + (m ? center : '') + '</div>' + line(repeat(0, 3)) + '</div>',
    `coins · ×${hit.royal}`,
    `${Math.round(r.base[0] * r.streak[3])} → ${hit.paid}`,
    m ? 'Both Blueberries are tied. Only one counts.' : 'One Blueberry touches three Lemons and counts once.',
  )
}

const choices = (key: string, labels: string[], active: number) =>
  labels
    .map((label, j) => `<button data-${key}="${j}" aria-pressed="${active === j}">${label}</button>`)
    .join('')
export function powerGuide(g: Game, f = 4, t = 2, m = 0) {
  return `<section class="power-guide" style="--accent:${colors[f]}" data-selected="${f}" data-level="${t}" data-mode="${m}">
    <div class="fruit-picker" role="group" aria-label="Choose fruit">${FRUITS.map((name, i) => `<button class="power" data-power="${i}" style="--juice:${colors[i]}" aria-pressed="${i === f}">${pic(i, i === f ? t : 1)}${name}</button>`).join('')}</div>
    <div class="power-intro"><h3>${UPGRADES[f]}</h3><p>${powers[f]}</p></div>
    <div class="example-controls"><div role="group" aria-label="Upgrade tier"><span>Tier</span>${choices('level-choice', ['1', '2', '3', '4', '5'], t - 1)}</div>
    <div role="group" aria-label="Example">${choices('scenario', modes[f], m)}</div></div>
    <div class="example-board" aria-live="polite">${example(g, f, t, m)}</div>
    <details><summary>${icon('info')} How it works</summary><p>${rules[f]}</p></details>
  </section>`
}

export function changeExample(button: HTMLElement, g: Game) {
  const guide = button.closest<HTMLElement>('.power-guide')
  if (!guide) return
  const d = guide.dataset,
    b = button.dataset
  const f = Number(b.power ?? d.selected)
  const t = b.levelChoice !== undefined ? Number(b.levelChoice) + 1 : Number(d.level)
  const m = b.power !== undefined ? 0 : Number(b.scenario ?? d.mode)
  const keep = guide.querySelector('details')!.open
  const selector =
    b.power !== undefined
      ? '[data-power]'
      : b.scenario !== undefined
        ? '[data-scenario]'
        : '[data-level-choice]'
  const parent = guide.parentElement!
  guide.outerHTML = powerGuide(g, f, t, m)
  parent.querySelector('details')!.open = keep
  parent.querySelector<HTMLElement>(selector + '[aria-pressed=true]')?.focus({ preventScroll: true })
}
