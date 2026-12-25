import type { Texture } from 'pixi.js'
import type { LegendaryPlan } from '../fx/challenge'
import { bubblePath, pumpSeeds } from './pumpMotion'
import { art, caption, clamp, flare, random, sprite, TAU, type Brush } from './panelArt'
import { fountain, victoryWings } from './victory'

const gold = '#ffb524'
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const bell = (x: number) => Math.exp(-x * x)

export function legendaryMotion(plan: LegendaryPlan, fruit: Texture[], gpu = false) {
  const { finish, beat, stops, targets, won } = plan
  const seeds = Array.from({ length: 410 }, (_, i) =>
    Array.from({ length: 7 }, (_, j) => random(i * 7 + j + plan.variant)),
  )
  const orbit = gpu ? undefined : bubblePath(plan, seeds)
  function show(t: number) {
    const progress = clamp(t / finish)
    const hitAge = [20, 20, 20]
    stops.forEach((s, i) => {
      if (t >= s) hitAge[i % 3] = t - s
    })
    const power = clamp(0.24 + 0.67 * progress + 0.18 * bell((t - finish) / 0.16))
    return { t, progress, power, hitAge, stage: [0, 0, 0], upcoming: [0, 0, 0], levels: [] as number[] }
  }
  function particles({ t, power }: ReturnType<typeof show>, light: boolean) {
    const drops: number[][] = []
    orbit?.(t, drops, power)
    for (const drop of drops) {
      drop[2] *= 0.48
      drop[4] *= 0.58
    }
    for (let i = 0; i < (light ? 145 : 410); i++) {
      const [a, b, c, d, e, f] = seeds[i]
      const side = i % 2
      const theta = (side ? -1 : 1) * (TAU * a + (1.25 + 0.8 * d) * t)
      const radius = 87 + 167 * b + 13 * Math.sin(3 * t + a * TAU)
      const size = 1.2 + 14 * c ** 5
      if (i % 3)
        drops.push([
          (side ? 1624 : 231) + radius * Math.cos(theta),
          382 + radius * Math.sin(theta),
          size,
          e,
          0.86,
          1,
          -1,
        ])
      else {
        const u = (f + t * (0.21 + 0.19 * d)) % 1
        drops.push([
          931 + (side ? -1 : 1) * (235 + 735 * u),
          721 + 56 * Math.sin(8 * u + a * TAU),
          size,
          e,
          0.86 * Math.sin(Math.PI * u),
          1,
          -1,
        ])
      }
    }
    return new Float32Array(drops.sort((a, b) => a[2] - b[2]).flat())
  }
  function score(g: Brush, j: number, { t }: ReturnType<typeof show>) {
    const age = t - finish
    const victory = won && age >= 0
    const beats = age / (age >= 0 ? plan.victory : beat)
    const pulse = (0.5 + 0.5 * Math.cos(TAU * beats)) ** 4
    const intro = smooth((t - 0.52) / 0.36)
    if (j === 0) {
      const scale = 1 + 0.045 * (1 + Math.cos(2.7 * t)) + 0.025 * pulse
      const hero = art('legendary-victory')
      if (victory && hero.naturalWidth) {
        g.translate(22, 15)
        g.clearRect(-1, -1, 1820, 122)
        victoryWings(g, hero, 1818, 120, pulse, 1 - smooth(age / 0.32))
        flare(g, 909, 61, 310, '#ffb553', 0.6 * bell(age / 0.17))
      } else {
        g.globalAlpha = intro
        sprite(
          g,
          'challenges',
          0,
          4 / 1024,
          1,
          246 / 1024,
          931 - 925 * scale,
          74 - 84 * scale,
          1850 * scale,
          168 * scale,
        )
      }
      return
    }
    if (j === 2) {
      // The reels remain live under this transparent pane.
      for (const target of targets)
        for (const { at, wheel, row } of target.hits) {
          if (!at || t < at || t > at + 0.45) continue
          const q = (t - at) / 0.45
          const x = ((wheel + 0.5) * 912) / 7,
            y = ((row + 0.5) * 396) / 3
          flare(g, x, y, 93, gold, 0.52 * (1 - q))
        }
      if (!victory) return
      const q = smooth(age / 0.27) * smooth((7.7 - beats) / 1.2)
      // Blend the black-backed win strip into an opaque panel before
      // revealing the reels beneath the whole composition.
      g.fillStyle = '#060317'
      g.fillRect(0, 0, 912, 396)
      flare(g, 456, 198, 457, '#d64907', 0.22 + 0.16 * pulse)
      fountain(g, art('victory-treasures'), 912, 396, false, beats, false)
      const scale = 0.69 + 0.31 * q + 0.076 * bell((age - 0.28) / 0.13) + 0.03 * pulse
      g.globalCompositeOperation = 'screen'
      sprite(
        g,
        'legendary-victory',
        0,
        0,
        1,
        0.493,
        456 - 407 * scale,
        198 - 134 * scale,
        814 * scale,
        268 * scale,
      )
      g.globalCompositeOperation = 'destination-out'
      g.globalAlpha = 1 - 0.89 * q
      g.fillRect(0, 0, 912, 396)
      return
    }
    g.globalAlpha = intro
    if (j === 4) {
      if (victory) return // The live juice award occupies the deck.
      caption(g, age > 0 ? 'MISSED' : 'LEGENDARY', 931, 719, 59 + 3 * pulse, 760, gold)
      caption(g, age > 0 ? 'FINAL COUNT' : 'COLLECT BOTH TARGETS', 931, 763, 23, 620, '#fff')
      return
    }
    const target = targets[j === 1 ? 0 : 1]
    const collected = target.hits.filter((h) => t >= h.at)
    const latest = Math.max(-20, ...collected.map((h) => h.at))
    const impact = bell((t - latest - 0.085) / 0.124)
    const complete = collected.length >= target.goal
    const ink = complete ? '#89ffd4' : '#fff'
    const radius = 92 + 12 * impact + 4 * Math.sin(4 * t + j) + pulse * 3
    const tile = fruit[target.fruit],
      f = tile.frame
    g.translate(j === 1 ? 231 : 1624, 375)
    for (const hit of collected) {
      const u = (t - hit.at) / 0.24
      if (hit.at === 0 || u >= 1) continue
      const side = j === 1 ? 1 : -1
      const q = 1 - smooth(u)
      const x = side * 231 * q,
        y = (hit.row - 1) * 95 * q - 54 * Math.sin(u * Math.PI)
      const size = 29 + 7 * q
      flare(g, x, y, 55, gold, 0.5)
      g.drawImage(tile.source.resource, f.x, f.y, f.width, f.height, x - size, y - size, size * 2, size * 2)
    }
    g.shadowColor = gold
    g.shadowBlur = 14 + impact * 26
    g.beginPath()
    g.arc(0, 0, radius, 0, TAU)
    g.fillStyle = '#080720db'
    g.fill()
    g.strokeStyle = gold
    g.lineWidth = 2
    g.stroke()
    g.beginPath()
    const fill = collected.reduce((v, h) => v + (h.at ? smooth((t - h.at) / 0.18) : 1), 0)
    g.arc(0, 0, radius + 6, -TAU / 4, TAU * (clamp(fill / target.goal) - 0.25))
    g.lineWidth = 6
    g.strokeStyle = ink
    g.stroke()
    g.shadowBlur = 0
    const s = radius * 0.74
    g.drawImage(tile.source.resource, f.x, f.y, f.width, f.height, -s, -s, 2 * s, 2 * s)
    g.fillStyle = '#080720ed'
    g.beginPath()
    g.roundRect(-91, 116, 182, 64, 28)
    g.fill()
    caption(g, collected.length + ' / ' + target.goal, 0, 161, 39, 156, ink)
    if (complete) caption(g, 'COMPLETE', 0, -137, 29, 260, gold)
  }
  return { show, particles, score, initial: pumpSeeds(seeds, 0.53), spray: undefined }
}
