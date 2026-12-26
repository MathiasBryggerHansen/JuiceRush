import type { CoinEffect, Synth } from '../audio/synth'
import type { Game } from '../engine/game'
import { investment, investmentSteps as levels, levelOf, upgradeSteps } from '../engine/levels'
import { levelFruit, rarities, thresholdsFor } from '../engine/modules'
import { scene } from './world'
import bits from '../assets/hd/victory-treasures.webp'
import fruit from '../assets/fruit-cutouts.webp'
import gems from '../assets/treasures.png'
import solar from '../assets/upgrade/solar.webp'
import tide from '../assets/upgrade/tide.webp'
import orchid from '../assets/upgrade/orchid.webp'
import signUrl from '../assets/upgrade/sign.webp'

type Sprite = HTMLCanvasElement
type Paint = string | CanvasGradient
type Coin = {
  x: number
  y: number
  r: number
  z: number
  order: number
  tilt: number
  rot: number
  spin: number
  hit: number
  start: number
  sx: number
  sy: number
  arc: number
  turns: number
  boing: number
  f: number
}
type Kit = {
  main: number[]
  side: number[]
  front: number
  gem: number
  light: string
  beam: string
  port: number
  tray: Sprite
  launcher: Sprite
}
const PI = Math.PI,
  TAU = PI * 2,
  { sin, cos, min, max, abs, floor, round, sqrt } = Math
const fmt = (x: number) => round(x).toLocaleString('en-US'),
  lim = (n: number, a = 0, b = 1) => max(a, min(b, n)),
  mix = (a: number, b: number, t: number) => a + (b - a) * t,
  S = (x: number) => lim(x) ** 2 * (3 - 2 * lim(x)),
  ease = (x: number) => 1 - (1 - lim(x)) ** 3
async function load(url: string) {
  const img = new Image()
  img.src = url
  await img.decode()
  return img
}

// All visual randomness is local. Skipping and replaying leave the game's RNG untouched.
export async function coinScene(view: HTMLCanvasElement, game: Game, audio: Synth) {
  const level = levelOf(game),
    world = scene(level + 1),
    score = game.levelScore,
    steps = upgradeSteps(game)
  const wallet = investment(game)
  const urls = { bits, fruit, gems, solar, tide, orchid, sign: signUrl, sky: world.url }
  const art: Record<string, HTMLImageElement> = {}
  await Promise.all(
    Object.entries(urls).map(async ([name, url]) => {
      art[name] = await load(url)
    }),
  )
  const g = view.getContext('2d')!
  let portrait = false
  const soundBank = audio.coinSounds()
  const compact = (n: number) => (n < 10000000 ? fmt(n) : n.toExponential(2))
  let seed = 17
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function rect(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: Paint,
    border?: Paint,
    line = 1,
  ) {
    g.beginPath()
    g.roundRect(x, y, w, h, r)
    g.fillStyle = fill
    g.fill()
    if (border) {
      g.strokeStyle = border
      g.lineWidth = line
      g.stroke()
    }
  }
  function grad(y: number, h: number, cols: string[]) {
    let c = g.createLinearGradient(0, y, 0, y + h)
    cols.forEach((v, i) => c.addColorStop(i / (cols.length - 1), v))
    return c
  }
  function orb(x: number, y: number, w: number, h: number, color: string, alpha = 1) {
    if (alpha <= 0) return
    g.save()
    g.globalAlpha *= lim(alpha)
    g.translate(x, y)
    g.scale(w, h)
    let c = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    c.addColorStop(0, color)
    c.addColorStop(1, color.slice(0, 7) + '00')
    g.fillStyle = c
    g.fillRect(-1, -1, 2, 2)
    g.restore()
  }
  function label(
    s: string,
    x: number,
    y: number,
    size: number,
    ink: Paint = '#fff',
    face = 'Arc',
    edge = 0,
    align: CanvasTextAlign = 'center',
  ) {
    g.save()
    g.textAlign = align
    g.textBaseline = 'middle'
    g.font = (face === 'Arc' ? 'italic 900 ' : '700 ') + size + 'px Exo,Arial'
    g.lineJoin = 'round'
    if (edge) {
      g.lineWidth = edge
      g.strokeStyle = '#220e2e'
      g.strokeText(s, x, y + 2)
    }
    g.fillStyle = ink
    g.fillText(s, x, y)
    g.restore()
  }
  function ring(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: Paint | null,
    stroke: string | null = null,
    weight = 1,
  ) {
    g.beginPath()
    g.ellipse(x, y, w, h, 0, 0, TAU)
    if (fill) {
      g.fillStyle = fill
      g.fill()
    }
    if (stroke) {
      g.strokeStyle = stroke
      g.lineWidth = weight
      g.stroke()
    }
  }
  function star(x: number, y: number, r: number, alpha: number, blue = false) {
    if (alpha <= 0 || r < 1) return
    g.save()
    g.globalCompositeOperation = 'lighter'
    g.globalAlpha *= lim(alpha)
    let a = art.bits,
      w = a.width / 4,
      h = a.height / 2
    g.drawImage(a, w * 3, blue ? h : 0, w, h, x - r, y - r, r * 2, r * 2)
    g.restore()
  }
  function draw(a: CanvasImageSource, x: number, y: number, w: number, h = w, angle = 0) {
    g.save()
    g.translate(x, y)
    if (angle) g.rotate(angle)
    g.drawImage(a, -w / 2, -h / 2, w, h)
    g.restore()
  }
  function tile(a: HTMLImageElement, k: number, n = 3, m = 2, side = 180, trim = 0.05) {
    const c = document.createElement('canvas'),
      w = a.width / n,
      h = a.height / m
    c.width = c.height = side
    c.getContext('2d')!.drawImage(
      a,
      ((k % n) + trim) * w,
      (floor(k / n) + trim) * h,
      w * (1 - trim * 2),
      h * (1 - trim * 2),
      0,
      0,
      side,
      side,
    )
    return c
  }
  const gold = '#ffe777',
    aqua = '#6ffff6',
    purple = '#e19bff',
    white = '#fff9e2'
  const goals = levels.map((_, i) => thresholdsFor(game, 0, undefined, i))
  goals.push(thresholdsFor(game, 0, undefined, levels.length))
  const targets = goals.map((row) => row[3])
  let icons: Sprite[], berry: Sprite, token: Sprite, sparks: number[][], base: Sprite
  let coins: Coin[] = [],
    marks: number[] = [],
    finish = 0,
    duration = 0
  const total = game.coins,
    carry = wallet.carry,
    invest = wallet.invested
  const events: { name: CoinEffect; t: number; v: number; rate: number }[] = []
  function prepare() {
    icons = Array.from({ length: 6 }, (_, i) => tile(art.gems, i))
    berry = tile(art.fruit, levelFruit(game))
    token = icons[0]
    base = document.createElement('canvas')
    base.width = 1440
    base.height = 810
    g.drawImage(art.sky, 0, 0, 1440, 810)
    g.fillStyle = grad(0, 810, ['#0d042f98', '#0f0b37a0', '#1b0746cc', '#0c0629', '#09041a'])
    g.fillRect(0, 0, 1440, 810)
    orb(720, 230, 630, 445, '#0d0736', 0.96)
    orb(700, 300, 550, 290, '#170534', 0.75)
    orb(0, 465, 410, 330, '#1569b9', 0.48)
    orb(1440, 470, 410, 310, '#7832ae', 0.6)
    base.getContext('2d')!.drawImage(view, 0, 0)
    sparks = Array.from({ length: 102 }, () => [rand() * 1440, rand() * 600, rand() * 2 + 1, rand() * 8])
  }
  function buildPile() {
    const thresholds = levels.filter((n) => n <= invest)
    const amountScale = Math.log2(1 + invest / 320)
    finish = 1.44 + min(5.52, amountScale * 0.68)
    if (!invest) finish = 1.05
    duration = finish + 1.86
    const timeFor = (n: number) => 0.96 + ((finish - 0.96) * Math.log1p(n / 1350)) / Math.log1p(invest / 1350)
    marks = thresholds.map(timeFor)
    seed = 32
    const flight = { hit: 0, start: 0, sx: 0, sy: 0, arc: 0, turns: 0, boing: 0, f: 0 }
    let strength = lim(amountScale / 7.6),
      width = 110 + 245 * sqrt(strength),
      height = 20 + 148 * strength
    // Each layer has its own footprint, support height and depth. Stacks near the centre fill last.
    for (let row = 0; row < 3; row++) {
      let step = 71 - row * 1.6,
        span = floor((width - row * 24) / step)
      for (let i = -span; i <= span; i++) {
        let x = 720 + i * step + (row === 1 ? 27 : -9) + rand() * 12,
          dx = (x - 720) / width
        let foot = 469 + row * 13 - dx * dx * 17,
          count = max(
            1,
            round((height * (1 - dx * dx * 0.87) * (0.8 + rand() * 0.35) * (1 - row * 0.29)) / 9.6),
          )
        for (let k = 0; k < count; k++) {
          let weight = (k / count) * 0.65 + row * 0.083 + rand() * 0.025 + abs(dx) * 0.16
          coins.push({
            ...flight,
            x: x + rand() * 6 - 3,
            y: foot - k * 9.5,
            r: 35 + row * 2 + rand() * 1.8,
            z: row * 100 + k,
            order: weight,
            tilt: 0.29 + row * 0.025,
            rot: rand() * 0.08 - 0.04,
            spin: rand() * 1.6 - 0.8,
          })
        }
      }
    }
    for (let i = 0; i < floor(5 + strength * 22); i++) {
      const dx = rand() * 2 - 1
      coins.push({
        ...flight,
        x: 720 + dx * width,
        y: 497 - rand() * 12 - 21 * dx * dx,
        r: 30 + rand() * 15,
        z: 350 + i,
        order: 0.58 + rand() * 0.44,
        tilt: 0.36 + rand() * 0.62,
        rot: rand() * 2 - 1,
        spin: rand() * 2 - 1,
      })
    }
    coins.sort((a, b) => a.order - b.order)
    if (!invest) coins = []
    else coins.length = min(coins.length, invest)
    coins.forEach((c, i) => {
      const p = i / max(1, coins.length - 1),
        left = rand() < 0.5
      c.hit = 0.96 + (finish - 0.96) * p
      c.start = c.hit - 0.51 - rand() * 0.23
      c.sx = left ? 98 + rand() * 78 : 1264 + rand() * 78
      c.sy = 436 + rand() * 19
      c.arc = 88 + rand() * min(115, (c.y - 240) * 0.51)
      c.turns = rand() * 2 + 1
      c.boing = 14 + rand() * 28
      c.f = rand() * TAU
    })
    coins.sort((a, b) => a.z - b.z)
    const sound = (name: CoinEffect, t: number, v = 1, rate = 1) => events.push({ name, t, v, rate })
    if (total) sound('clink', 0.07, 0.6)
    for (let t = 0.42; t < finish - 0.3 && invest; t += 0.44)
      sound(t < finish * 0.58 ? 'rain' : 'rush', t, 0.36, 0.91 + t * 0.037)
    for (let t = 0.93; t < finish && invest; t += 0.39) sound('clink', t, 0.3, 0.85 + rand() * 0.45)
    marks.forEach((t, i) => sound('unlock', t, 0.85, 0.92 + i * 0.08))
    sound('burst', finish + 0.42, 0.82)
    sound('cash', finish + 0.92, 0.5)
  }
  function goldCoin(x: number, y: number, r: number, tilt: number, angle: number, spin: number, shine = 0) {
    g.save()
    g.translate(x, y)
    g.rotate(angle)
    let a = abs(tilt),
      depth = r * 0.26 * sqrt(1 - a * a),
      h = max(0.052, a) * r
    g.beginPath()
    g.ellipse(0, depth, r, h, 0, 0, PI)
    g.lineTo(-r, 0)
    g.ellipse(0, 0, r, h, 0, PI, TAU)
    g.closePath()
    let metal = g.createLinearGradient(-r, 0, r, 0)
    ;['#84310c', '#ff9210', '#fff39d', '#f69a04', '#a53607', '#ffb628', '#fff2ab', '#ad3704'].forEach(
      (col, i) => metal.addColorStop(i / 7, col),
    )
    g.fillStyle = metal
    g.fill()
    g.strokeStyle = '#682007'
    g.lineWidth = 1.65
    g.stroke()
    if (depth > 3) {
      g.beginPath()
      for (let j = -9; j <= 9; j++) {
        let dx = sin(j * 0.158),
          dy = sqrt(1 - dx * dx) * h
        g.moveTo(r * dx, dy)
        g.lineTo(r * dx, dy + depth)
      }
      g.strokeStyle = '#7c240487'
      g.lineWidth = 1.15
      g.stroke()
    }
    g.save()
    g.scale(1, a)
    g.rotate(spin)
    g.drawImage(token, -r * 1.09, -r * 1.09, 2.18 * r, 2.18 * r)
    g.restore()
    ring(0, 0, r, h, null, '#ffec76', 1.25)
    if (shine > 0) ring(0, 0, r, h, 'rgba(255,255,190,' + shine + ')')
    g.restore()
  }
  function fly(c: Coin, p: number) {
    const v = lim(p),
      u = v * (1 - v)
    return [mix(c.sx, c.x, v), mix(c.sy, c.y, v) - 4 * c.arc * u]
  }
  function airborne(c: Coin, t: number) {
    const v = (t - c.start) / (c.hit - c.start),
      [x, y] = fly(c, v)
    const a = v * c.turns * TAU + c.f,
      tilt = mix(cos(a), c.tilt, S((v - 0.74) / 0.26)),
      r = c.r * (0.28 + v * 0.72 + 0.38 * sin(v * PI))
    g.save()
    g.globalAlpha *= S(v * 7)
    if (v > 0.08 && v < 0.92) {
      let [ax, ay] = fly(c, v - 0.11),
        st = g.createLinearGradient(ax, ay, x, y)
      st.addColorStop(0, '#ffae1300')
      st.addColorStop(1, '#ffdf6ee0')
      g.beginPath()
      g.moveTo(ax, ay)
      g.lineTo(x, y)
      g.lineWidth = 4
      g.strokeStyle = st
      g.stroke()
    }
    goldCoin(
      x,
      y,
      r,
      tilt,
      c.rot + sin(a * 0.5) * (1 - v) * 1.7,
      c.spin + (v - 1) * TAU * 1.6,
      max(0, sin(a * 2)) ** 8 * 0.54,
    )
    g.restore()
  }
  function pile(t: number) {
    for (const c of coins)
      if (t >= c.hit) {
        const q = t - c.hit,
          k = lim(q / 0.3),
          bounce = c.boing * abs(sin(k * PI * 2)) * (1 - k) ** 1.85,
          d = sin(k * PI * 3) * (1 - k)
        goldCoin(
          c.x + 5 * d,
          c.y - bounce,
          c.r,
          c.tilt + 0.12 * d,
          c.rot + 0.22 * d,
          c.spin + 0.19 * d,
          max(0, 1 - q * 7) * 0.4,
        )
      }
    for (const c of coins) if (t >= c.start && t < c.hit) airborne(c, t)
    for (const c of coins) {
      let d = t - c.hit
      if (d > 0 && d < 0.27 && c.f > 3.7) star(c.x, c.y - 9, 24 * (1 - d / 0.27), 1)
      if (d > 0.32 && c.z > 190 && sin(t * 3 + c.f * 13) > 0.992) star(c.x + c.r * 0.6, c.y - 9, 19, 0.78)
    }
  }
  function blast(x: number, y: number, t: number, k: number, colour: string) {
    if (t < 0 || t > 1.3) return
    for (let j = 0; j < k; j++) {
      let f = j * 43.1,
        s = 100 + abs(sin(j * 2.34)) * 320,
        xx = x + sin(f) * s * t,
        yy = y - cos(f) * s * t + 180 * t * t
      g.save()
      g.globalAlpha *= lim(1 - t / 0.96)
      g.translate(xx, yy)
      g.rotate(f + t * 9)
      rect(-2, -4, 4, 9, 1, j % 3 ? colour : white)
      g.restore()
      if (j % 7 === 0) star(xx, yy, 21 * (1 - t), 0.9)
    }
  }

  // Separate the tray and the launcher sprites. Coordinates are in the original ImageGen sheets.
  const kits: Record<string, Kit> = {
    solar: {
      tray: document.createElement('canvas'),
      launcher: document.createElement('canvas'),
      main: [4, 149, 1528, 271],
      side: [396, 626, 744, 322],
      front: 0.39,
      gem: 0.71,
      light: '#ff6028',
      beam: '#ffca5b',
      port: 0.16,
    },
    tide: {
      tray: document.createElement('canvas'),
      launcher: document.createElement('canvas'),
      main: [12, 151, 1512, 279],
      side: [394, 668, 750, 309],
      front: 0.5,
      gem: 0.75,
      light: '#00baff',
      beam: '#80fffe',
      port: 0.2,
    },
    orchid: {
      tray: document.createElement('canvas'),
      launcher: document.createElement('canvas'),
      main: [7, 120, 1522, 264],
      side: [459, 624, 618, 297],
      front: 0.44,
      gem: 0.7,
      light: '#dc32ef',
      beam: '#ff98fa',
      port: 0.19,
    },
  }
  const texture = (img: HTMLImageElement, box: number[], w: number, h: number) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, box[0], box[1], box[2], box[3], 0, 0, w, h)
    return c
  }
  let sign: Sprite,
    work = document.createElement('canvas')
  function assemble() {
    for (const [id, k] of Object.entries(kits)) {
      k.tray = texture(art[id], k.main, 942, 162)
      k.launcher = texture(art[id], k.side, 203, 95)
    }
    sign = texture(art.sign, [0, 164, 2172, 398], 600, 110)
    work.width = 1000
    work.height = 190
  }
  // Light only the material covered by the sprite. A wide reflection moves under a pair of sharp glints.
  function litSprite(
    img: Sprite,
    x: number,
    y: number,
    power: number,
    phase: number,
    colour: string,
    dir = 1,
  ) {
    const ctx = work.getContext('2d')!,
      w = img.width,
      h = img.height
    ctx.clearRect(0, 0, work.width, work.height)
    ctx.drawImage(img, 0, 0)
    ctx.save()
    ctx.globalCompositeOperation = 'source-atop'
    const sweep = (cx: number, r: number, a: number, ink: string) => {
      const m = ctx.createLinearGradient(cx - r, 0, cx + r, -0.63 * r)
      m.addColorStop(0, ink + '00')
      m.addColorStop(0.3, ink + '46')
      m.addColorStop(0.48, ink)
      m.addColorStop(0.59, ink + 'a0')
      m.addColorStop(1, ink + '00')
      ctx.fillStyle = m
      ctx.globalAlpha = a
      ctx.fillRect(0, 0, w, h)
    }
    let cx = ((phase % 1) * 1.6 - 0.42) * w
    if (dir < 0) cx = w - cx - h * 0.31
    sweep(cx, w * 0.175, 0.24 + 0.12 * power, colour)
    sweep(cx, w * 0.035, 0.4 + 0.16 * power, '#fffad9')
    sweep(cx - 0.079 * w, w * 0.014, 0.22, '#fff9df')
    if (power > 0) {
      ctx.globalAlpha = power * 0.175
      ctx.fillStyle = colour
      ctx.fillRect(0, 0, w, h)
    }
    ctx.restore()
    g.drawImage(work, 0, 0, w, h, x - w / 2, y - h / 2, w, h)
  }
  function mounts(t: number, n: number, active: number, shock: number) {
    const step = n >= 3 ? 2 : n >= 1 ? 1 : 0
    const sequence = ['solar', 'tide', 'orchid']
    const k = kits[sequence[step]]
    const prev = kits[sequence[max(0, step - 1)]]
    const change = step ? S((t - marks[step === 1 ? 0 : 2]) / 0.42) : 1
    const flare = sin(change * PI)
    const pulse = 0.5 + 0.5 * sin(t * 5)
    const energy = lim(0.12 + active * 0.35 + shock * 0.75)
    const ink = k.beam
    for (const side of [-1, 1]) {
      let x = 720 + side * 583
      let force = 0
      for (const c of coins)
        if ((c.sx - 720) * side > 0 && t > c.start && t < c.start + 0.12) force += 1 - (t - c.start) / 0.12
      force = lim(force * 0.28)
      let yy = 482 + sin(t * 3 + side) * 2 + force * 3
      orb(x, yy + 40, 148, 48, k.light, 0.32 + energy * 0.4)
      orb(x, yy - 7, 146, 96, k.light, 0.14 + pulse * 0.18 + shock * 0.42)
      if (change < 1) litSprite(prev.launcher, x, yy, 1, t * 0.64, prev.beam, side)
      g.save()
      g.globalAlpha = change
      litSprite(k.launcher, x, yy, energy, t * 0.64, ink, side)
      g.restore()
      const hy = yy - 47 + 95 * mix(prev.port, k.port, change)
      // Light rings rise directly out of the launch apertures.
      if (active)
        for (let j = 0; j < 2; j++) {
          const u = (t * 2.35 + j / 2) % 1
          g.save()
          g.globalCompositeOperation = 'lighter'
          g.globalAlpha = active * (1 - u) ** 1.4 * 0.8
          ring(x, hy - u * 49, 63 - u * 21, 8 + u * 5, null, ink, 1 + 2 * (1 - u))
          g.restore()
        }
      g.save()
      g.globalCompositeOperation = 'lighter'
      orb(x, hy, 105, 34, '#ffb412', 0.25 + force * 0.68)
      orb(x, hy - 19, 46 + 14 * pulse, 35 + 65 * force, ink, 0.23 + force * 0.29 + flare * 0.32)
      orb(x, yy + 12, 28, 30, ink, 0.22 + shock * 0.78)
      if (active)
        for (let j = 0; j < 20; j++) {
          let u = (t * 1.3 + j * 0.31) % 1,
            b = (j * 37) % 85
          let xx = x - side * (u * b * 3) + cos(j * 89) * 43,
            py = hy - 640 * u * (1 - u) - 50 * u * sin(j)
          star(xx, py, (5 + 7 * abs(sin(j))) * sin(PI * u), active * 0.8)
        }
      g.restore()
      const angle = t * 5.7 + side
      star(x + 73 * cos(angle), hy + 10 * sin(angle), 14 + 24 * force, 0.8)
      star(x - 9, yy + 4, 10 + 19 * pulse + 20 * shock, 0.65, step === 1)
    }
    orb(720, 568, 615, 85, k.light, 0.43 + 0.28 * energy)
    orb(720, 594, 505, 26, ink, 0.39 + 0.4 * flare)
    const trayY = 519
    if (change < 1) litSprite(prev.tray, 720, trayY, 1, t * 0.48, prev.beam)
    g.save()
    g.globalAlpha = change
    litSprite(k.tray, 720, trayY, energy, t * 0.48, ink)
    g.restore()
    const rim = 438 + 162 * mix(prev.front, k.front, change)
    const yAt = (dx: number) => rim - 36 * (1 - sqrt(max(0, 1 - (dx / 442) ** 2)))
    g.save()
    g.beginPath()
    g.ellipse(720, rim - 37, 430, 36, 0, 0, TAU)
    g.clip()
    orb(720, rim - 26, 428, 49, '#ff8e27', 0.15 + energy * 0.33)
    // Moving golden contact light on the enamel follows the actual coin landings.
    for (let c of coins) {
      const age = t - c.hit
      if (age >= 0 && age < 0.27) orb(c.x, yAt(c.x - 720) - 14, 68, 31, '#ffbf3b', 0.5 * (1 - age / 0.27))
    }
    g.restore()
    // The front lip hides the bottom edges of the pile, but never covers airborne coins.
    g.save()
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(1440, 0)
    g.lineTo(1440, rim - 35)
    for (let dx = 444; dx >= -444; dx -= 4) g.lineTo(720 + dx, yAt(dx) + 1)
    g.lineTo(0, rim - 35)
    g.closePath()
    g.clip()
    pile(t)
    g.restore()
    const jewelY = 438 + mix(prev.gem, k.gem, change) * 162
    g.save()
    g.globalCompositeOperation = 'lighter'
    orb(720, jewelY, 62, 54, ink, 0.1 + 0.23 * pulse + 0.47 * shock)
    orb(720, jewelY, 96, 10, ink, 0.18 + 0.44 * shock)
    for (const side of [-1, 1]) {
      let f = (t * 0.57 + 0.11) % 1,
        dx = side * (f * 411 + 18),
        py = yAt(dx) + 6
      orb(720 + dx, py, 95, 11, ink, 0.4 * sin(PI * f))
      star(720 + dx, py, 20 + 21 * sin(f * PI), sin(PI * f) ** 0.6)
      if (flare > 0.01) {
        let xx = side * 467 * change
        orb(720 + xx, 535, 114, 112, ink, flare * 0.66)
        star(720 + xx, yAt(xx), 97, flare, true)
      }
    }

    g.restore()
    star(710, jewelY - 17, 16 + 18 * pulse + shock * 37, 0.87)
    if (shock > 0.1) star(720, jewelY, 64 * shock, 0.65 * shock)
    return k
  }
  function cabinet(t: number, carried: number, paid: number, time: number, kit: Kit, shock: number) {
    const trim = grad(14, 121, ['#fff2a1', '#b75910', '#ffda7c', '#6d310b', '#f4be5c'])
    const beam = kit.beam
    // One connected dark rail holds the marquee and the two counters.
    orb(720, 61, 1030, 164, '#050119', 0.93)
    rect(28, 21, 1384, 110, 37, grad(20, 112, ['#250e44', '#0b0925', '#1e1042']), trim, 4)
    rect(36, 28, 1368, 96, 30, grad(28, 96, ['#30215b', '#0b0925', '#0d0820']), '#6b4c85', 1.5)
    for (let s of [-1, 1]) {
      let x = 720 + s * 515
      orb(x, 54, 246, 64, kit.light, 0.09 + 0.07 * shock)
      rect(720 + s * 312 - 3, 36, 6, 78, 3, trim)
      for (let j = 0; j < 3; j++) {
        let y = 56 + j * 20,
          c = 720 + s * 661
        ring(c, y, 5, 5, '#351c31', '#9d6841', 1)
        ring(c, y, 3, 3, beam)
        orb(c, y, 14, 14, beam, 0.33 + 0.32 * sin(t * 5 - j))
      }
    }
    orb(720, 70, 372, 90, kit.light, 0.29 + shock * 0.18)
    litSprite(sign, 720, 75, 0.09 + 0.38 * shock, 0.16 + t * 0.31, '#fff5b9')
    for (const s of [-1, 1]) {
      const f = 0.5 + 0.5 * cos(t * 4 + s)
      star(720 + s * 244, 76, 15 + f * 22, 0.6 + shock * 0.3, true)
      star(720 + s * 180, 37, 24, 0.25 + f * 0.42)
    }
    const settled = time > 0.26
    for (const [x, name, v, desc] of [
      [
        225,
        (game.hard ? 'HARD ' : 'LEVEL ') + level + '  •  CLEARED',
        settled ? invest : total - carried - paid,
        settled ? 'invested' : 'left',
      ],
      [
        1215,
        'LEVEL ' + (level + 1) + '  •  ' + world.name.toUpperCase(),
        wallet.allowance + carried,
        'to start',
      ],
    ] as const) {
      const txt = compact(v),
        sz = txt.length > 8 ? 34 : txt.length > 6 ? 40 : 45
      label(name, x, 51, name.length > 23 ? 16 : 19, aqua, 'Sport', 3)
      g.font = 'italic 900 ' + sz + 'px Exo'
      const w = g.measureText(txt).width
      g.font = '700 20px Exo'
      const d = g.measureText(desc).width
      const x0 = x - (w + d + 58) / 2
      draw(token, x0 + 20, 91, 43)
      label(txt, x0 + 48, 90, sz, grad(67, 45, ['#fffcd9', '#ffca45']), 'Arc', 4, 'left')
      label(desc, x0 + 58 + w, 96, 20, '#fff3c9', 'Sport', 2, 'left')
    }
    label(
      compact(score) + ' points   •   ' + steps + ' score boost' + (steps === 1 ? '' : 's'),
      225,
      161,
      20,
      white,
      'Sport',
      5,
    )
    label(
      fmt(wallet.allowance) + ' allowance   +   ' + fmt(carried) + ' saved',
      1215,
      161,
      20,
      white,
      'Sport',
      5,
    )
  }

  function stage(t: number) {
    portrait = matchMedia('(max-aspect-ratio: 4/5)').matches
    const width = portrait ? 780 : 1440
    if (view.width !== width) {
      view.width = width
      view.height = portrait ? 1000 : 810
    }
    g.drawImage(base, 0, 0, view.width, view.height)
    g.save()
    if (portrait) {
      g.translate(0, 320)
      g.scale(780 / 1440, 780 / 1440)
    }
    let fraction = lim((t - 0.96) / (finish - 0.96)),
      paid = fraction === 1 ? invest : floor(1350 * Math.expm1(fraction * Math.log1p(invest / 1350)))
    let n = levels.filter((v) => v <= paid).length,
      floorIcon = goals[n].lastIndexOf(0) + 2,
      r = rarities[floorIcon - 2],
      color = [aqua, '#6bcfff', '#6bcfff', purple, purple, purple][n],
      time = t - finish
    const carried = round(carry * S((t - 0.15) / 0.54)),
      hit = n ? t - marks[n - 1] : 9,
      shock = hit > 0 ? max(0, 1 - hit / 0.5) : 0,
      end = S((time - 0.18) / 0.5)
    const active = S((t - 0.16) / 0.44) * (1 - S(time / 0.32))
    orb(720, 460, 695, 350, '#ff912a', 0.26 * fraction + 0.28 * shock)
    for (let [x0, y0, j, f] of sparks) {
      let x = x0 + 13 * sin(t + f),
        y = (y0 + 1200 - t * (j * 16 + 15)) % 600
      let glow = (0.53 + 0.47 * sin(f * 38 + t * 4)) * min(1, y / 120)
      if (f > 6) star(x, y, j * 4, glow, true)
      else {
        g.globalAlpha = glow * 0.84
        ring(x, y, j * 0.72, j * 0.72, f < 4 ? '#ffe87f' : '#a3fff7')
        g.globalAlpha = 1
      }
    }
    const kit = mounts(t, n, invest ? active : 0, shock)
    g.restore()
    if (portrait) {
      litSprite(sign, 390, 67, 0.09 + 0.38 * shock, 0.16 + t * 0.31, '#fff5b9')
      rect(24, 128, 732, 136, 28, '#11092de8', '#f7bd61', 3)
      const left = time > 0.26
      for (const [x, caption, value, note] of [
        [
          207,
          (game.hard ? 'HARD ' : 'LEVEL ') + level + (left ? ' • INVESTED' : ' • LEFT'),
          left ? invest : total - carried - paid,
          compact(score) + ' pts • ' + steps + ' score boost' + (steps === 1 ? '' : 's'),
        ],
        [
          573,
          'LEVEL ' + (level + 1) + ' • START',
          wallet.allowance + carried,
          fmt(wallet.allowance) + ' + ' + fmt(carried) + ' saved',
        ],
      ] as const) {
        label(caption, x, 158, 24, aqua, 'Sport')
        label(compact(value), x, 198, 45, gold, 'Arc')
        label(note, x, 239, 21, white, 'Sport')
      }
    } else cabinet(t, carried, paid, time, kit, shock)
    g.save()
    if (portrait) g.translate(-330, 129)
    if (!portrait && t > 0.12 && t < 0.8 && carry) {
      let p = lim((t - 0.12) / 0.68)
      for (let i = 0; i < 6; i++) {
        let k = lim(p * 1.36 - i * 0.072),
          y = 80 + 210 * sin(k * PI)
        if (k > 0 && k < 1) goldCoin(340 + k * 760, y, 23, 0.64 + 0.34 * sin(k * 21), k * 8, k * 9)
      }
    }
    const popup = lim(1 - end),
      y = 185 - end * 10
    g.save()
    g.globalAlpha = popup
    orb(720, 213, 286, 118, '#220930', 0.97)
    label(
      compact(paid),
      720,
      y,
      75 + shock * 6,
      grad(y - 37, 85, ['#fffef3', '#ffe578', '#ff9327']),
      'Arc',
      10,
    )
    label('COINS INVESTED', 720, y + 52, 22, white, 'Sport', 5)
    g.restore()
    if (end > 0) {
      const scale = ease(end) + 0.18 * sin(end * PI)
      orb(720, 233, 324, 210, color, 0.35 * end)
      g.save()
      g.globalAlpha = end
      g.translate(720, 218 + 4 * sin(4 * t))
      g.scale(scale, scale)
      draw(icons[floorIcon], r === 'Uncommon' ? -192 : -165, 0, 124)
      label(r.toUpperCase(), 46, -21, r === 'Uncommon' ? 47 : 69, grad(-56, 70, ['#ffffff', color]), 'Arc', 8)
      label('GUARANTEED', 46, 35, 29, white, 'Sport', 6)
      star(-197, -44, 50, 0.92)
      g.restore()
      blast(720, 306, time - 0.36, 64, color)
    }
    g.restore()
    g.save()
    if (portrait) {
      g.translate(0, 347)
      g.scale(780 / 1440, 780 / 1440)
    }
    // Each threshold lights up as its coins land.
    let left = 218,
      dx = 251
    const stops = [0, ...levels],
      i = min(n, 4),
      p = min(1, (paid - stops[i]) / (stops[i + 1] - stops[i]))
    let across = n === 5 ? 5 : n + p
    rect(67, 636, 1155, 14, 7, '#090623', '#7567ad', 2)
    let wid = across < 1 ? across * (left - 67) : left - 67 + dx * (across - 1)
    if (wid > 0) rect(67, 637, wid, 12, 6, grad(637, 12, ['#fffec7', '#ffcf33', '#ee841e']))
    if (n < 5 && paid > 0 && across % 1 < 0.84) star(67 + wid, 643, 23, 1)
    for (let j = 0; j < 5; j++) {
      let lit = n > j,
        d = t - (marks[j] ?? 100),
        b = d < 0 ? 0 : max(0, 1 - d / 0.5),
        x = left + j * dx
      if (lit) orb(x, 644, 85, 62, '#fe8c0f', 0.55 + b)
      ring(x, 643, 30, 30, lit ? '#6c2f09' : '#130d30', lit ? '#fff7a4' : '#6c629e', 3)
      if (lit) {
        draw(icons[5], x, 643, 57 + sin(b * PI) * 16)
        star(x - 10, 629, 18 + sin(b * PI) * 25, 0.8)
        blast(x, 643, d, 22, gold)
        if (d < 0.58) {
          g.save()
          g.globalAlpha = lim(1.7 - d * 3)
          label('+1', x, 609 - 85 * d, 39, gold, 'Arc', 5)
          g.restore()
        }
      } else label('+' + (j + 1), x, 643, 25, '#afa6d4', 'Arc')
      label(fmt(levels[j]), x, 693, portrait ? 38 : 24, lit ? gold : '#a699c4', 'Sport')
    }
    g.restore()
    if (portrait) {
      rect(25, 755, 730, 215, 25, '#1d1036', color, 2)
      label(n + ' / 5 COIN BOOSTS', 390, 798, 33, gold, 'Arc')
      draw(icons[floorIcon], 136, 858, 60)
      label(r + ' guaranteed', 419, 858, 34, color, 'Arc')
      draw(berry, 136, 925, 60)
      label(targets[n] + '+ for Legendary', 397, 925, 35, gold, 'Arc')
      draw(icons[5], 642, 925, 60)
      return
    }
    rect(43, 724, 1354, 68, 22, grad(724, 68, ['#332058', '#170f37']), color, 2)
    label(n + ' / 5  COIN BOOSTS', 231, 758, 28, gold, 'Arc')
    rect(413, 740, 2, 36, 1, '#755c92')
    draw(icons[floorIcon], 483, 758, 52)
    label(r + ' guaranteed', 656, 758, n ? 28 : 23, color, 'Arc')
    rect(852, 740, 2, 36, 1, '#755c92')
    draw(berry, 916, 758, 58)
    label(targets[n] + '+ for Legendary', 1111, 758, 30, gold, 'Arc')
    draw(icons[5], 1325, 757, 56)
  }
  view.width = 1440
  view.height = 810
  prepare()
  assemble()
  buildPile()
  events.sort((a, b) => a.t - b.t)
  let nextSound = 0
  return {
    duration,
    paint(t: number) {
      while (nextSound < events.length && events[nextSound].t <= t) {
        const cue = events[nextSound++]
        if (t - cue.t < 0.15) soundBank.play(cue.name, cue.v * 0.82, cue.rate)
      }
      stage(t)
    },
    stop: soundBank.stop,
  }
}
