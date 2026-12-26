import fruitSheet from '../assets/fruit-cutouts.webp'
import { FRUITS } from '../engine/levels'
import type { Gamble } from '../engine/legendary'
import { art, caption, clamp, flare, random, TAU, type Brush } from './panelArt'
import { shock, treasure, type Lens } from './victory'

const { cos, sin, min, max, exp } = Math
const gold = '#ffae18'
const peak = (x: number) => exp(-x * x)
const ease = (p: number) => clamp(p) ** 2 * (3 - 2 * clamp(p))
const count = new Intl.NumberFormat('en-US')

export function prepareRecovery() {
  art(fruitSheet)
  art('victory-treasures')
}

function fruit(g: Brush, index: number, x: number, y: number, size: number) {
  const img = art(fruitSheet)
  if (!img.naturalWidth) return
  const cell = img.naturalWidth / 3
  g.drawImage(img, (index % 3) * cell, Math.floor(index / 3) * cell, cell, cell,
    x - size / 2, y - size / 2, size, size)
}

// Grow the same fissures out from the impact, then weld them from the tips
// back to the drop. Precompute the branches so they never jump between frames.
const cracks = Array.from({ length: 19 }, (_, i) => {
  const a = i * TAU / 19
  let x = cos(a) * .095, y = sin(a) * .095
  return Array.from({ length: 13 }, (_, j) => {
    const dir = a + (random(41 * i + j) - .5) * 1.35
    const step = .052 + random(i * 83 + j) * .096
    const from = { x, y }
    x += cos(dir) * step
    y += sin(dir) * step
    return { from, x, y, dir }
  })
})

function fracture(g: Brush, w: number, h: number, beat: number, board: boolean) {
  const unit = min(w, h)
  const seal = ease((beat - 1.02) / .95)
  const shake = board ? .007 * peak((beat - .8) / .38) : 0
  g.save()
  g.translate(w * .5 + unit * shake * sin(beat * 54), h * .5)
  // Stretch the branches, not the stroke, on the wide marquee and deck.
  g.scale(unit, unit)
  const stretch = new DOMMatrix().scale(max(1, w * .57 / unit), 1)
  const red = new Path2D(), hot = new Path2D()
  for (const [i, branch] of cracks.entries()) {
    const reach = 13 * min(ease((beat - random(i) * .22) / .72), 1 - seal)
    for (let j = 0; j < reach; j++) {
      const { from, x, y, dir } = branch[j]
      const path = beat > 1 && j >= reach - 4 ? hot : red
      const t = min(1, reach - j)
      path.moveTo(from.x, from.y)
      path.lineTo(from.x + (x - from.x) * t, from.y + (y - from.y) * t)
      if (j % 3 === 1 && t === 1) {
        path.lineTo(x + cos(dir + .94) * .083, y + sin(dir + .94) * .083)
        path.lineTo(x + cos(dir + .68) * .157, y + sin(dir + .68) * .157)
      }
    }
  }
  g.lineJoin = 'round'
  for (const branch of [red, hot]) {
    const path = new Path2D()
    path.addPath(branch, stretch)
    const ink = branch === hot ? '#ffb715' : '#ff2546'
    g.strokeStyle = ink + '40'
    g.lineWidth = .014
    g.stroke(path)
    g.lineWidth = max(.004, 1.45 / unit)
    g.strokeStyle = ink
    g.stroke(path)
    g.lineWidth = max(.0016, .7 / unit)
    g.strokeStyle = branch === hot ? '#ffffce' : '#ffcdad'
    g.stroke(path)
  }
  g.restore()
}

function drop(g: Brush, x: number, y: number, radius: number) {
  if (radius < 1) return
  flare(g, x, y, radius * 2.7, '#ff7508', .97)
  g.save()
  g.translate(x, y)
  g.scale(radius, radius)
  const fill = g.createRadialGradient(-.36, -.22, .04, 0, .26, 1.08)
  ;['#ffffde', '#ffc314', '#ff7606', '#ee3004', '#ffc20a', '#fffda8'].forEach((c, i) => fill.addColorStop(i / 5, c))
  g.fillStyle = fill
  g.beginPath()
  g.moveTo(0, -1.42)
  g.bezierCurveTo(-.18, -.83, -1, -.32, -1, .32)
  g.arc(0, .32, 1, Math.PI, 0, true)
  g.bezierCurveTo(1, -.32, .18, -.83, 0, -1.42)
  g.fill()
  g.strokeStyle = '#fffbc0'
  g.lineWidth = .036
  g.stroke()
  g.beginPath()
  g.ellipse(-.48, .01, .13, .29, .45, 0, TAU)
  g.fillStyle = '#fffde2'
  g.fill()
  g.restore()
}

// Transparent over the settled fruit, opaque over the other four displays.
function glass(g: Brush, w: number, h: number, beat: number, board = false) {
  const age = beat - 2
  const unit = min(w, h)
  const tension = ease(beat * 2) * (1 - ease((beat - 1.55) * 2.4))
  g.fillStyle = board ? '#090322b8' : '#0e0320'
  g.fillRect(0, 0, w, h)
  g.save()
  g.scale(w, h)
  flare(g, .5, .5, .74, '#ff1637', .48 * tension)
  if (age >= 0) flare(g, .5, .5, .7, '#ff6109', .34 + .13 * cos(age * TAU))
  g.restore()
  if (age < 0) {
    fracture(g, w, h, beat, board)
    flare(g, w / 2, h / 2, unit * .63, gold, peak((age + .12) / .31))
  } else {
    shock(g, w, h, false, age * .62, gold)
    // Broad, tapered rays behind the narrow rings, strongest on the seal.
    g.save()
    g.translate(w / 2, h / 2)
    g.globalCompositeOperation = 'lighter'
    const rays = g.createRadialGradient(0, 0, 0, 0, 0, w * .56)
    rays.addColorStop(0, '#fffac6')
    rays.addColorStop(.48, '#ffb330a0')
    rays.addColorStop(1, '#ff600000')
    g.fillStyle = rays
    g.globalAlpha = .14 + .3 * exp(-age * 1.6)
    g.beginPath()
    for (let i = 0; i < 56; i++) {
      const a = i * 2.4 + age * .08
      const width = .008 + random(83 + i) * .048
      g.moveTo(0, 0)
      g.lineTo(w * .56 * cos(a), w * .56 * sin(a))
      g.lineTo(w * .56 * cos(a + width), w * .56 * sin(a + width))
    }
    g.fill()
    g.restore()
    const radius = 1 - (1 - clamp(age / 1.6)) ** 3
    for (let i = 0; i < (board ? 62 : 24); i++) {
      const a = i * 2.4
      const d = radius * (.26 + .56 * random(i))
      const x = w * (.5 + cos(a) * d)
      const y = h * (.5 + sin(a) * d + age * age * .035)
      const size = unit * (.045 + .17 * random(i + 6))
      treasure(g, art('victory-treasures'), i % 3 === 0, i % 3 === 0 ? 2 : 3,
        x, y, size, a + age * 1.8, 1 - ease((age - .85) / 1.5))
    }
    const burst = peak((age - .1) / .23)
    flare(g, w / 2, h / 2, max(w, h) * .75, '#fff1aa', burst)
  }
}

function title(g: Brush, w: number, h: number, age: number) {
  const size = min(w * .137, h * .35)
  const scale = 1 + .145 * (1 - ease(age * 2.4)) + .05 * peak((age - .56) / .18)
  g.save()
  g.translate(w / 2, h * .39)
  g.rotate(-.042)
  g.scale(scale, scale)
  g.font = 'italic 900 ' + size + 'px Exo, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  const text = 'RECOVERED!'
  const width = w * .82
  const face = g.createLinearGradient(0, -size * .4, 0, size * .4)
  ;['#fffefa', '#fffacc', '#ffcb2e', '#fff480', '#ff8410', '#ffbe24', '#fffe95']
    .forEach((c, i) => face.addColorStop(i / 6, c))
  g.globalAlpha = ease(age * 6)
  g.lineWidth = size * .15
  g.strokeStyle = '#1c0725'
  g.strokeText(text, 0, size * .1, width)
  g.lineWidth = size * .085
  g.strokeStyle = '#a83104'
  g.strokeText(text, 0, size * .06, width)
  g.lineWidth = size * .034
  g.strokeStyle = '#fffbea'
  g.strokeText(text, 0, 0, width)
  g.fillStyle = face
  g.fillText(text, 0, 0, width)
  const x = width * (age * .6 - .71)
  if (x < width * .55) {
    const shine = g.createLinearGradient(x, -size * .5, x + size * .87, 0)
    shine.addColorStop(0, '#ffffff00')
    shine.addColorStop(.52, '#ffffffef')
    shine.addColorStop(1, '#ffffff00')
    g.fillStyle = shine
    g.fillText(text, 0, 0, width)
  }
  for (let i = 0; i < 6; i++)
    treasure(g, art('victory-treasures'), false, 3, (random(i + 57) - .5) * width, (i % 2 - .5) * .67 * size,
      size * (.19 + peak((age - .44 - i * .57) / .27)), age * .38, 1)
  g.restore()
}

function payout(g: Brush, w: number, h: number, bet: Gamble, age: number) {
  const progress = 1 - (1 - clamp((age - .39) / 1.98)) ** 3
  const scale = 1 + .08 * peak((age - 2.37) / .23)
  const size = min(h * .204, w * .102)
  const width = min(w * .78, size * 6.95)
  g.save()
  g.translate(w / 2, h * (.72 + .09 * (1 - ease((age - .29) * 2))))
  g.scale(scale, scale)
  g.globalAlpha = ease((age - .29) * 2.9)
  g.beginPath()
  g.roundRect(-width / 2, -size / 2, width, size, size / 2)
  g.fillStyle = '#200924'
  g.fill()
  g.strokeStyle = '#ffde5c'
  g.lineWidth = max(1, size * .022)
  g.stroke()
  fruit(g, bet.fruit, -width * .415, 0, size * .9)
  const value = '+' + count.format(Math.round(bet.payout * progress))
  caption(g, value, -width * .14, size * .25, size * .7, width * .37, '#ffaf11')
  caption(g, FRUITS[bet.fruit].toUpperCase() + ' JUICE', width * .23, size * .15, size * .41, width * .34, '#ffdb91')
  g.restore()
}

export function paintRecovery(panels: Lens[], bet: Gamble, beat: number, hit: number) {
  const [header, tanks, board, targets, deck] = panels
  const age = beat - 2
  const items = art('victory-treasures')
  const fade = ease(8 - beat)
  // Take the lettering off the glass before revealing the underlying HUD.
  const lettering = ease((7 - beat) * 2)
  // Clear the reels and tank glass just before the existing fruit payout at beat six.
  const reveal = ease((6 - beat) * 3.2)
  board.draw(reveal, (g, w, h) => {
    glass(g, w, h, beat, true)
    if (age < 0) {
      const r = min(w, h) * .128 * ease(beat * 2.5) * (1 - ease((beat - 1.49) * 2)) * (1 + .06 * sin(beat * 11))
      drop(g, w / 2, h / 2, r)
      treasure(g, items, false, 3, w / 2 - r * .42, h / 2 - r * .36, r * (1.3 + .6 * sin(beat * 7)), 0, 1)
    } else {
      title(g, w, h, age)
      payout(g, w, h, bet, age)
    }
  })
  header.draw(fade, (g, w, h) => {
    glass(g, w, h, beat)
    const size = min(w * .063, h * .72)
    const spread = w * (.13 + .254 * ease(age * 1.6))
    if (age < 0) {
      caption(g, 'OVERFLOW', w / 2, h / 2 + size * .28, size * .79, w * .64, '#ff5037')
      return
    }
    g.globalAlpha = ease(age * 3) * lettering
    const font = min(h * .58, w * .058) * (1 + .055 * hit)
    caption(g, 'BOTH TARGETS LANDED', w / 2, h * .5 + font * .36, font, w * .64, gold)
    for (const sign of [-1, 1]) {
      const x = w * .5 + sign * spread
      flare(g, x, h / 2, size, gold, .42 + .33 * hit)
      fruit(g, sign < 0 ? bet.fruit : bet.other, x, h / 2, size * (1 + .17 * hit))
    }
  })
  for (const [i, pane] of [tanks, targets].entries()) {
    pane.draw(reveal, (g, w, h) => {
      glass(g, w, h, beat)
      const side = i ? bet.other : bet.fruit
      const size = min(w * .71, h * .62)
      if (age < 0) {
        drop(g, w / 2, h / 2, size * .24 * ease(beat * 1.6) * (1 - ease((beat - 1.49) * 2)))
        return
      }
      const lift = ease(age * 1.85) * ease((5.72 - beat) * 2.1)
      const y = h * (.79 - .41 * lift + .024 * sin(age * 3))
      flare(g, w / 2, y, size * .7, gold, .63)
      fruit(g, side, w / 2, y, size * lift * (1 + hit * .14))
      treasure(g, items, false, 3, w * .5 - size * .22, y - size * .18, size * (.35 + hit * .48), age, lift)
      g.globalAlpha = lift * ease((age - .34) * 2.6)
      const goal = i ? bet.otherGoal : bet.goal
      const font = min(h * .2, w * .225)
      caption(g, bet.collected[side] + ' / ' + goal, w * .5, h * .85, font, w * .76, '#79ff92')
    })
  }
  deck.draw(fade, (g, w, h) => {
    glass(g, w, h, beat)
    if (age < 0) {
      treasure(g, items, false, 0, w / 2, h / 2, h * (1 - ease((beat - 1.49) * 2)), beat * 1.6, ease(beat * 3))
      return
    }
    for (let i = 0; i < 48; i++) {
      const t = age - (i % 5) * .85 - random(i + 82) * .72
      if (t <= 0 || t > 2.5) continue
      const x = w * (.5 + (i % 2 ? 1 : -1) * (.24 + random(i) * .235 + .036 * t))
      const y = h * (1.35 - t * (1.91 + random(i + 5) * .96) + t * t * 1.18)
      treasure(g, items, false, 0, x, y, min(w * .14, h * (.48 + .56 * random(i + 56))), i + t * 3, 1)
    }
    const coins = (bet.coinReturn ?? 0) - (bet.coinStake ?? 0)
    const size = min(w * .074, h * .58) * (1 + .07 * hit)
    g.globalAlpha = ease((age - .55) * 2.5) * lettering
    caption(g, '+' + count.format(coins) + (coins === 1 ? ' COIN' : ' COINS'), w / 2, h * .5 + size * .35, size, w * .44, gold)
  })
}
