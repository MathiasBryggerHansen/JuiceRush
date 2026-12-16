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
  upgradeCost,
  wheelDiscount,
  tierDiscount,
  tierCost,
} from '../engine/game'
import { collectionFruits } from '../engine/collection'
import { colors } from '../render/fruit'
import { pic, amount, icon } from './layout'

const targets = (tier: number) =>
  WILD_ORDER.slice(0, tier)
    .map((f) => FRUITS[f])
    .join(', ')
export const powers = [
  'Multiply a winning Lemon streak on either zigzag. Only the strongest Lemon in that streak counts.',
  'Save juice when pumping other fruit on the same wheel.',
  'Each line through this basket collects one of every fruit inside. Each tier adds a new fruit up to Tier 5.',
  'Fill gaps in a match. Each tier unlocks another fruit, up to Blueberry at Tier 5.',
  'Lock this wheel to give each live neighbor juice in its own tank before the spin.',
  'Boost other fruit wins that touch this Blueberry, including diagonals.',
]

export function effect(f: number, t: number, r = RULES) {
  return [
    `×${powerAt('zest', t, r)} on either zigzag. Straight lines pay the ordinary amount.`,
    `${tierDiscount(t, r)}% off other fruit upgrades. The strongest Orange sets the discount.`,
    `Collect 1 each · ${collectionFruits(2, t)
      .map((id) => FRUITS[id])
      .join(', ')}. Costs ${r.cost[2]} Grape juice per line.`,
    `Can stand in for ${targets(t)}.`,
    `+${powerAt('flavor', t, r)} per neighbor, up to +${8 * powerAt('flavor', t, r)} from eight neighbors.`,
    `×${powerAt('royal', t, r)} per adjacent winning streak. Each Blueberry counts once per streak.`,
  ][f]
}
const rules = [
  'Zest applies to a real Lemon in a winning zigzag. Cherry substitutes bring no Lemon tiers. Multiply by Royal and the line combo before rounding.',
  'Only the strongest live Orange already visible before pumping counts. Discounts rise by 15% per tier up to 75%. Round the discounted price to the nearest juice.',
  'Collect tasks count baskets when you pay. Legendary challenges count them when locked or landed. A basket can help both targets at once. Only the Grape counts for spin cost, Use tasks and matches.',
  'One real fruit must anchor the match. Each wild fills one spot per line without lending its tiers. The game chooses the highest combined match payout. Costs, collections and “Use” tasks still count Cherries.',
  'Flavor counts the eight surrounding positions, including diagonals, regardless of lines. Each locked Kiwi pays independently. Dry fruit earns nothing. Preview with Lock. The juice arrives on Spin and can cover the ticket.',
  'A Blueberry can be off the selected lines. It boosts each neighboring non-Blueberry streak once. Add bonuses together, so two ×2 berries give ×3. Upgraded Blueberry matches can still offer Royal challenges.',
]
const modes = [
  ['3 in a row', '4 in a row', 'Straight'],
  ['Tier 3 price', 'Tier 4 price'],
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
  const wheel = (a: string, b: string, c: string) => `<div class="demo-wheel">${a + b + c}</div>`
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
      m === 2 ? 'Zest needs a zigzag.' : `Tier ${t} adds <b>${amount(hit.paid - base)} Lemon juice</b>.`,
    )
  }
  if (f === 1) {
    run(1)
    const discount = wheelDiscount(w, r)
    return result(
      wheel(tile(5, 2 + m), center, tile(4, 2 + m)),
      'Cost per Tier ' + (3 + m) + ' upgrade',
      `${tierCost(2 + m, r)} → ${upgradeCost(2 + m, discount, r)}`,
      `Blueberry and Kiwi each cost <b>${discount}% less</b>. The Orange pays full price.`,
    )
  }
  if (f === 2) {
    const fruits = collectionFruits(f, t)
    const crossings = m ? 3 : 1
    return result(
      `<div class="basket-demo">${center}<div>${fruits.map((id) => pic(id)).join('')}</div></div>`,
      `Collect · ${crossings * fruits.length} fruit`,
      `+${crossings} of each`,
      `${fruits.map((id) => FRUITS[id]).join(', ')}<br>Spin cost · <b>${crossings * r.cost[2]} Grape juice</b>`,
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
      hit ? `+${hit.paid} juice` : 'No match',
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
    `Lemon juice · ×${hit.royal}`,
    `${Math.round(r.base[0] * r.streak[3])} → ${hit.paid}`,
    m ? 'Both Blueberries add their bonuses.' : 'One Blueberry touches three Lemons and counts once.',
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
    <details><summary>${icon('info')} How it works</summary><p>${rules[f].replace('15%', rulesFor(g).discount + '%')}</p></details>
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
