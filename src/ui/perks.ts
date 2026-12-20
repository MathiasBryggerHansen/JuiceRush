import { FRUITS, withdrawPreview, sum, type Game, type Wheel } from '../engine/game'
import { boosts } from '../engine/effects'
import { modules, moduleIds, rarities, type Module } from '../engine/modules'
import { icon, pic, coin } from './layout'

export function upgradeArt(id: Module) {
  const pos = moduleIds.indexOf(id) % 9
  return `<i class="treasure prize sheet-${modules[id][0]}" aria-hidden="true" style="background-position:${50 * (pos % 3)}% ${50 * Math.floor(pos / 3)}%"></i>`
}
export function perkLabel(w: Wheel) {
  if (!w.module) return 'Empty upgrade slot'
  const [rank, name, description] = modules[w.module]
  return `${rarities[rank]} · ${name}${w.focus === undefined ? '' : ' · ' + FRUITS[w.focus]} · ${description}`
}
export function perkBadge(w: Wheel, index: number) {
  if (!w.module) return '<span>R' + (index + 1) + ' · ＋</span>'
  const [, name] = modules[w.module]
  return upgradeArt(w.module) + '<b>' + name.split(' ')[0] + '</b>'
}
export function wheelDetails(g: Game, index: number) {
  const w = g.wheels[index]
  const next = withdrawPreview(g, index)
  return `<div class="notice">${w.module ? upgradeArt(w.module) : ''} ${perkLabel(w)}</div>
  <p>Every 20 regular spins, play for a permanent reel upgrade. Once all seven slots are full you can replace one.</p>
  ${next.ready ? '<p>Drain here · ' + coin + ' +' + sum(next.transfers.map((t) => t.amount)) + ' coins. Installed upgrades stay in place.</p>' : ''}
  <button class="primary" data-open="level">View level</button>`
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

export const boostDuration = 'Next regular turn only'

export const boostTitle = (ids: number[]) =>
  icon('bolt') +
  (ids.length > 1
    ? ids.length + ' boosts'
    : ['3× Zigzags', '½ Pump', '2× Collect', 'Wild Cherries', 'Lock juice', '2× Wins'][ids[0]]) +
  icon('info')
