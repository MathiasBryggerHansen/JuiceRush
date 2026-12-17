import { FRUITS, withdrawPreview, type Game, type Wheel } from '../engine/game'
import { boosts, strength, thresholds } from '../engine/effects'
import { icon, pic } from './layout'

function effects(w: Wheel) {
  return [...new Set(w.passive?.fruits)].map((f) => {
    const n = strength(w, f)
    const label = [
      '+' + n + '% to zigzag wins through this wheel',
      n + '% off Pump on this wheel',
      '+' + n + '% Collect credit on this wheel',
      '+' + n + ' Wild tiers for Cherries here (max 5)',
      '+' + n + ' juice per live fruit here when locked',
      '+' + n + '% to wins through this wheel',
    ][f]
    return { f, label }
  })
}

export function perkLabel(w: Wheel) {
  return w.passive
    ? 'Tier ' +
        w.passive.tier +
        ' · ' +
        effects(w)
          .map((e) => e.label)
          .join(' · ')
    : 'No wheel effects'
}

export function perkBadge(w: Wheel, index: number) {
  const p = w.passive
  return p
    ? '<b>' + p.tier + '</b>' + p.fruits.map((f) => pic(f)).join('')
    : '<span>W' + (index + 1) + ' · · ·</span>'
}

function describe(w: Wheel, label: string) {
  const p = w.passive
  return (
    '<div class="notice"><b>' +
    label +
    (p ? ' · Wheel tier ' + p.tier : ' · No effects yet') +
    '</b>' +
    effects(w)
      .map((e) => '<p class="perk-row">' + pic(e.f) + e.label + '</p>')
      .join('') +
    '</div>'
  )
}

export function wheelDetails(g: Game, index: number) {
  const w = g.wheels[index]
  const next = withdrawPreview(g, index)
  const total = -next.transfers.reduce((n, t) => n + t.gained, 0)
  const goal = thresholds[w.passive?.tier ?? 0]
  return (
    describe(w, 'Current') +
    (next.ready
      ? describe(next.wheel, 'After Drain') +
        '<p>Drain sacrifices ' +
        total +
        ' fruit tiers here. It dries every live fruit, including duplicates.</p>'
      : '') +
    '<p>' +
    (goal === undefined
      ? 'Maximum wheel tier.'
      : goal
        ? 'Sacrifice ' + goal + ' fruit tiers in one Drain to reach wheel tier ' + (w.passive!.tier + 1) + '.'
        : 'Drain any live fruit to reach wheel tier 1.') +
    ' Drain replaces all effects, but the wheel keeps its highest tier.</p>'
  )
}

export function boostDetails(g: Game, reward?: number) {
  const active = g.boosts?.map((f) => '<p class="perk-row">' + pic(f) + boosts[f] + '</p>').join('')
  const next =
    reward === undefined
      ? ''
      : '<div class="notice"><b>Complete this task for</b><p class="perk-row">' +
        pic(reward) +
        boosts[reward] +
        '</p></div>'
  return (
    next +
    (active ? '<div class="notice"><b>Active for one regular turn</b>' + active + '</div>' : '') +
    '<p>Complete a gold lightning task to earn a boost for the next regular turn. Boosts stack, including during preparation. Challenges pause them.</p>' +
    boosts.map((name, f) => '<p class="perk-row">' + pic(f) + FRUITS[f] + ' · ' + name + '</p>').join('') +
    '<p>Decline any pending offer to use the Pump boost. All discounts together cap at 75%. Kiwi adds 1 juice for each live fruit on every locked wheel.</p>'
  )
}

export const boostTitle = (ids: number[]) =>
  icon('bolt') +
  (ids.length > 1
    ? ids.length + ' boosts'
    : ['3× Zigzags', '½ Pump', '2× Collect', 'Wild Cherries', 'Lock juice', '2× Wins'][ids[0]]) +
  icon('info')
