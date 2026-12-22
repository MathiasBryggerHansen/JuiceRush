import { NAMES, FRUITS, withdrawPreview, sum, type Game, type Wheel } from '../engine/game'
import { levelLength, pending } from '../engine/levels'
import { boosts, durations, turnsLeft } from '../engine/effects'
import { modules, moduleIds, rarities, type Module } from '../engine/modules'
import { el, icon, pic, coin } from './layout'

export function upgradeArt(id: Module) {
  const pos = moduleIds.indexOf(id) % 9
  return `<i class="treasure prize sheet-${modules[id][0]}" aria-hidden="true" style="background-position:${50 * (pos % 3)}% ${50 * Math.floor(pos / 3)}%"></i>`
}
export function perkLabel(w: Wheel) {
  if (!w.module) return 'Empty upgrade slot'
  const [rank, name, description] = modules[w.module]
  return `${rarities[rank]} · ${name}${w.focus === undefined ? '' : ' · ' + FRUITS[w.focus]} · ${description}`
}
export function wheelDetails(g: Game, index: number) {
  const w = g.wheels[index]
  const next = withdrawPreview(g, index)
  return `<div class="notice">${w.module ? upgradeArt(w.module) : ''} ${perkLabel(w)}</div>
  <p>Every 20 regular spins, play for a permanent reel upgrade. Once all seven slots are full you can replace one.</p>
  ${next.ready ? '<p>Drain here · ' + coin + ' +' + sum(next.transfers.map((t) => t.amount)) + ' coins. Installed upgrades stay in place.</p>' : ''}
  <button class="primary" data-open="level">View level</button>`
}

export const durationText = (f: number) => durations[f] + ' regular spin' + (durations[f] === 1 ? '' : 's')

export function boostDetails(g: Game, reward?: number) {
  const line = g.tasks.find(t => t.fruit === reward)?.line
  const requirement = line === undefined ? '' : '<p>Select Line ' + (line + 1) + ' (' + NAMES[line] + ') to make progress. All three paylines count. Skipping it still uses a spin.</p>'
  const active = g.boosts?.map(f => {
    const n = turnsLeft(g, f)
    return '<p class="perk-row">' + pic(f) + boosts[f] + ' · ' + (n === 1 ? 'Last spin' : n + ' spins left') + '</p>'
  }).join('')
  const row = (f: number) => '<p class="perk-row">' + pic(f) + FRUITS[f] + ' · ' + boosts[f] + ' · ' + durationText(f) + '</p>'
  return (reward === undefined ? '' : '<div class="notice"><b>Complete this Legendary task to earn</b>' + row(reward) + requirement + '</div>') +
    (active ? '<div class="notice"><b>' + (g.last?.offer || pending(g) ? 'Paused' : 'Active') + '</b>' + active + '</div>' : '') +
    '<p>About one in five new tasks is Legendary. Finish the tougher goal before time runs out to earn juice and a power. Different powers stack. Earning the same power again adds time.</p>' +
    boosts.map((_, f) => row(f)).join('') +
    '<p>Only regular spins use a turn. Challenges and upgrade spins pause powers. Decline an offer to use the Pump or lock power. Triple collection includes baskets and reel collection bonuses. Kiwi Flavor and task prizes stay separate.</p>'
}

const shortNames = ['3× Zigzags', '½ Pump', '3× Collect', 'Wild Cherries', 'No cooldown', '3× Wins']

export function renderBoosts(g: Game) {
  const ids = g.boosts ?? []
  const paused = !!g.last?.offer || g.levelSpins === levelLength
  const banner = el('#active-powers')
  banner.hidden = !ids.length
  banner.classList.toggle('paused', paused)
  banner.dataset.count = String(ids.length)
  el('#game').dataset.powers = paused ? '' : ids.join(' ')
  if (!ids.length) return
  const state = paused ? 'Paused' : 'Active'
  banner.innerHTML = '<strong>' + icon('bolt') + 'Legendary <em>' + state + '</em></strong>' +
    ids.map(f => {
      const n = turnsLeft(g, f)
      return '<span>' + pic(f) + '<b>' + shortNames[f] + '</b><small class="' + (n === 1 ? 'last-turn' : '') + '">' +
        (n === 1 ? 'Last spin' : n + ' spins') + '</small></span>'
    }).join('')
  banner.title = 'Legendary · ' + state + ' · ' + ids.map(f => boosts[f] + ' × ' + turnsLeft(g, f)).join(' · ')
  banner.setAttribute('aria-label', banner.title)
}
