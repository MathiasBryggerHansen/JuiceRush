import { collectionSources, type Game, type Transfer } from '../engine/game'
import { levelFruit, modules, moduleIds, rarities, thresholdsFor } from '../engine/modules'
import type { pourSequence } from '../fx/pour'
import { art, caption, clamp, flare, frac, random, sprite, TAU, type Brush } from './panelArt'
import { colors } from './fruit'
import fruits from '../assets/fruit-cutouts.webp'
import gems from '../assets/treasures.png'

const { sin, cos, PI } = Math
const icons = import.meta.glob('../assets/reel-prizes-*.png', { eager: true, import: 'default' }) as Record<
  string,
  string
>
const ranks = ['#47ff9d', '#42caff', '#d264ff', '#ffbf23']
const sheets = new Map<string, HTMLCanvasElement>()
// A black screen-blend asset would leave a dark square on the transparent
// reel canvas. Convert luminance to coverage once and retain white glints.
function sheet(ink: string) {
  const cached = sheets.get(ink)
  if (cached) return cached
  const src = art('upgrade-liquid')
  if (!src.naturalWidth) return
  const canvas = document.createElement('canvas')
  const n = (canvas.width = canvas.height = 640)
  const g = canvas.getContext('2d')!
  g.drawImage(src, 0, 0, n, n)
  const image = g.getImageData(0, 0, n, n),
    d = image.data
  const rgb = ink
    .slice(1)
    .match(/../g)!
    .map((x) => parseInt(x, 16))
  for (let i = 0; i < d.length; i += 4) {
    const v = d[i] / 255
    const white = v * v * v * v * v
    for (let k = 0; k < 3; k++) d[i + k] = rgb[k] * (0.53 + 0.47 * v) + (255 - rgb[k]) * white
    d[i + 3] = 255 * Math.min(1, v * 1.85)
  }
  g.putImageData(image, 0, 0)
  sheets.set(ink, canvas)
  return canvas
}

export function liquid(
  g: Brush,
  ink: string,
  cell: number,
  x: number,
  y: number,
  size: number,
  angle: number,
  opacity: number,
) {
  if (opacity <= 0 || size <= 0) return
  const img = sheet(ink)
  if (!img) return
  const half = img.width / 2
  g.save()
  g.translate(x, y)
  g.rotate(angle)
  g.globalAlpha *= clamp(opacity)
  g.drawImage(
    img,
    (cell % 2) * half + 2,
    Math.floor(cell / 2) * half + 2,
    half - 4,
    half - 4,
    -size / 2,
    -size / 2,
    size,
    size,
  )
  g.restore()
}

// The rim expands quickly and breaks up into independent ballistic drops.
export function splash(g: Brush, ink: string, x: number, y: number, size: number, t: number, seed = 0) {
  if (t < 0 || t >= 1) return
  const radius = size * (0.35 + 0.93 * (1 - (1 - t) ** 3))
  liquid(g, ink, 1, x, y, radius, seed + t * 0.38, (1 - t) ** 1.5)
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * TAU + seed,
      speed = 0.45 + 0.58 * random(i + 4)
    const dx = cos(a) * speed,
      dy = sin(a) * speed
    const p = size * (0.13 + t)
    liquid(
      g,
      ink,
      2,
      x + dx * p,
      y + dy * p + size * 0.54 * t * t,
      size * (0.055 + 0.075 * random(i)) * Math.sqrt(1 - t),
      Math.atan2(dy + 1.08 * t, dx) - PI / 2,
      1 - t * t,
    )
  }
}

// Each parcel follows the tangent of an evolving curved path. The path
// tapers at the nozzle and converges exactly at the destination.
function ribbon(
  g: Brush,
  ink: string,
  x: number,
  y: number,
  ex: number,
  ey: number,
  width: number,
  age: number,
  travel: number,
  bend: number,
) {
  if (age < 0) return
  const a = Math.atan2(ey - y, ex - x)
  const point = (u: number) => {
    const d = bend * sin(PI * u) * (0.68 + 0.32 * sin(u * 6 - age * 10))
    return [x + (ex - x) * u - d * sin(a), y + (ey - y) * u + d * cos(a)]
  }
  const front = clamp(age / travel)
  g.save()
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.beginPath()
  for (let i = 0; i <= 24; i++) {
    const [px, py] = point((front * i) / 24)
    g.lineTo(px, py)
  }
  for (const [scale, color] of [
    [1.8, ink + '29'],
    [0.76, ink + 'bb'],
    [0.15, '#fff9'],
  ] as const) {
    g.lineWidth = width * scale
    g.strokeStyle = color
    g.stroke()
  }
  for (let i = 0; i < 12; i++) {
    const u = frac(age / travel - i / 12)
    if (u > front) continue
    const [px, py] = point(u),
      [nx, ny] = point(u + 0.012)
    const jitter = sin(PI * u) * width * sin(i * 8 + age * 9)
    liquid(
      g,
      ink,
      i % 3 === 0 ? 3 : 2,
      px - jitter * sin(a),
      py + jitter * cos(a),
      width * (i % 3 === 0 ? 4.7 : 1.04),
      Math.atan2(ny - py, nx - px) + (i % 3 === 0 ? 0 : PI / 2),
      0.9,
    )
  }
  g.restore()
}

export type Flow = Transfer & ReturnType<typeof pourSequence>

export function tankStreams(
  g: Brush,
  w: number,
  h: number,
  flows: Flow[],
  time: number,
  origins: { x: number; y: number }[],
  phone: boolean,
) {
  // Sink the tank labels into the glass while streams cross their positions.
  g.fillStyle = '#080326dc'
  g.fillRect(0, 0, w, h)
  for (const { fruit, wheel, row, delay, strength, end } of flows) {
    const from = origins[fruit]
    if (!from || time < delay || time > end) continue
    const ink = colors[fruit],
      x = from.x * w,
      y = from.y * h
    const size = phone ? w / 6 : h / 6
    const age = time - delay
    const tx = phone ? w * ((wheel + 0.5) / 7 + (row - 1) * 0.043) : w
    const ty = phone ? h : (h * (row + 0.5)) / 3
    g.save()
    g.globalAlpha = clamp((end - time) / 0.19)
    flare(g, x, y, size, ink, 0.45)
    ribbon(
      g,
      ink,
      x,
      y,
      tx,
      ty,
      size * (0.055 + 0.08 * strength),
      age,
      0.16,
      size * 0.32 * cos(fruit + age * 4),
    )
    liquid(g, ink, 0, x, y, size * 1.26, age * 4, 1)
    pumpFruit(g, fruit, x, y, size * (0.52 + 0.04 * sin(age * 8)), time)
    g.restore()
  }
}

export function pumpBoard(g: Brush, w: number, h: number, flows: Flow[], time: number) {
  const cell = Math.min(w / 7, h / 3)
  for (const flow of flows) {
    const { fruit, wheel, row, delay, arrival, strength, steps, end } = flow
    const ink = colors[fruit],
      x = (w * (wheel + 0.5)) / 7,
      y = (h * (row + 0.5)) / 3
    const side = row - 1
    const age = time - delay
    if (age < 0) continue
    const dr = side * w * 0.043
    const pulse = clamp((end - time) / 0.18)
    if (pulse) {
      g.save()
      g.globalAlpha = pulse
      const width = w * (0.009 + 0.009 * strength) * (0.9 + 0.19 * sin(16 * age))
      ribbon(g, ink, x + dr, 0, x, y, width, age - 0.16, arrival - delay - 0.16, side * cell * 0.52)
      g.restore()
    }
    const size = cell * (1.34 + 0.35 * strength)
    const power = clamp((time - arrival + 0.08) * 7) * pulse
    liquid(g, ink, 0, x, y, size, age * 4.4 + row * 2, 0.58 * power)
    for (const step of steps) {
      const p = (time - step.start) / (0.34 + 0.16 * strength)
      splash(g, ink, x, y, cell * (step === steps.at(-1) ? 1.92 : 1.4), p, row * 4 + step.tier)
    }
  }
}

export function pumpFruit(g: Brush, f: number, x: number, y: number, r: number, t: number) {
  emblem(g, fruits, f, x, y, r, 0.13 * sin(t * 4 + f))
}

// Two fluid currents orbit the pressure point and feed it from opposite sides.
export function streams(g: Brush, w: number, h: number, inks: string[], time: number, power: number) {
  const r = Math.min(h, w * 0.31)
  for (const dir of [-1, 1]) {
    const ink = inks[dir < 0 ? 0 : inks.length - 1]
    const x = w * (0.5 + dir * (0.41 - 0.11 * power)),
      y = h * (0.5 + 0.13 * sin(time * 6 + dir))
    ribbon(g, ink, x, y, w / 2, h / 2, r * 0.082, time, 0.25, dir * r * 0.38)
    liquid(g, ink, 0, x, y, r * (0.86 + 0.25 * power), dir * (time * 3 + power * 4), 1)
  }
}

// Spin, rarity reveal and installation use the same timed artwork. The live
// count only includes settled crossings, including duplicate lines and baskets.
export class Upgrade {
  get dye() {
    return colors[this.target]
  }
  get surge() {
    return this.hit
  }
  get install() {
    return this.installed !== undefined
  }
  private readonly target: number
  private readonly goals: number[]
  private readonly sources: { wheel: number; row: number; at: number }[]
  private readonly installed?: number
  private readonly moduleName?: string
  private readonly icon?: number
  private readonly finalRank: number
  private readonly finalCount: number
  private time = 0
  private count = 0
  private rank = 0
  private hit = 0
  private get ink() {
    return ranks[this.rank]
  }
  get finish() {
    return this.time >= this.stop
  }
  readonly tail: number
  constructor(
    game: Game,
    lands: number[],
    private stop: number,
    beat: number,
  ) {
    const roll = game.levelRoll!
    art('upgrade-liquid')
    art('upgrade-surge')
    art(fruits)
    art(gems)
    this.target = levelFruit(game)
    this.goals = thresholdsFor(game)
    this.finalRank = roll.rank
    this.finalCount = roll.count
    this.installed = roll.installed
    this.sources =
      this.installed === undefined
        ? collectionSources(game)[this.target].map((c) => ({ ...c, at: lands[c.wheel] }))
        : []
    if (this.installed !== undefined) {
      const id = game.wheels[this.installed].module!
      this.icon = moduleIds.indexOf(id) % 9
      const [rank, name] = modules[id]
      art(icons['../assets/reel-prizes-' + rank + '.png'])
      this.finalRank = rank
      this.moduleName = name
    }
    this.tail = this.moduleName ? 1.12 : beat * (roll.rank >= 2 ? 3 : 2)
  }
  update(time: number) {
    this.time = time
    const landed = this.sources.filter((c) => c.at <= time)
    this.count = this.finish ? this.finalCount : landed.length
    this.rank = this.finish ? this.finalRank : this.goals.filter((n) => n <= this.count).length - 1
    const since = time - (this.finish ? this.stop : Math.max(0, ...landed.map((c) => c.at)))
    this.hit = clamp(1 - since / 0.44) ** 2
  }
  top(g: Brush, w: number, h: number, water?: import('./liquidCue').LiquidPaint) {
    const t = this.time
    const size =
      Math.min(w * 0.95, h * 2.9) * (1 - 0.18 * Math.exp(-t * 8) + 0.045 * sin(t * 4) + 0.065 * this.hit)
    const zoom = 1.09 + 0.06 * sin(t * 3) + 0.19 * this.hit
    g.globalAlpha = 0.76
    sprite(
      g,
      'upgrade-surge',
      0,
      0.502,
      1,
      0.496,
      (w * (1 - zoom)) / 2,
      (h * (1 - zoom)) / 2,
      w * zoom,
      h * zoom,
    )
    g.globalAlpha = 1
    water?.(g, w, h, 0)
    const shade = g.createRadialGradient(w / 2, h * 0.6, 0, w / 2, h * 0.6, size * 0.54)
    shade.addColorStop(0, '#080324f5')
    shade.addColorStop(0.65, '#100224ae')
    shade.addColorStop(1, '#0c001e00')
    g.fillStyle = shade
    g.fillRect(0, 0, w, h)
    for (const dir of [-1, 1]) {
      const u = frac(t * 0.92)
      liquid(
        g,
        this.ink,
        3,
        w * (0.5 + dir * (u - 0.5)),
        h * (0.5 + dir * 0.32 * sin(PI * u)),
        h * 0.64,
        dir > 0 ? 0 : PI,
        0.9,
      )
    }
    g.globalCompositeOperation = 'screen'
    if (art('upgrade-surge').naturalWidth)
      sprite(g, 'upgrade-surge', 0, 0, 1, 0.497, (w - size) / 2, h * 0.48 - size * 0.17, size, size / 3)
    else caption(g, 'UPGRADE', w * 0.5, h * 0.65, h * 0.45, w * 0.88, this.ink)
  }
  side(g: Brush, w: number, h: number, i: number, water?: import('./liquidCue').LiquidPaint) {
    const t = this.time,
      dir = i ? 1 : -1
    const d = Math.min(w, h)
    const x = w * (0.5 + dir * 0.065 * sin(t * 2.2)),
      y = h * (0.5 + 0.048 * sin(t * 3 + dir))
    const r = d * (0.71 + 0.035 * sin(t * 5) + 0.15 * this.hit)
    g.fillStyle = '#0703238a'
    g.fillRect(0, 0, w, h)
    const ink = i || this.moduleName ? this.ink : colors[this.target]
    flare(g, x, y, d * 0.77, ink, 0.68)
    liquid(g, ink, 0, x, y, d * (1.56 + 0.21 * this.hit), dir * t * 2.7, 0.95)
    for (let j = 0; j < 10; j++) {
      const u = frac(t * (0.36 + 0.3 * random(j)) + j * 0.1)
      liquid(
        g,
        ink,
        2,
        w * (0.5 + 0.45 * sin(j * 9 + u * 3)),
        h * (1.1 - u * 1.2),
        d * (0.06 + 0.1 * random(j + 28)),
        t + j,
        sin(u * PI),
      )
    }
    water?.(g, w, h, i ? 3 : 1, 0.95)
    if (!i && this.icon !== undefined) this.drawModule(g, x, y, r * 1.15)
    else emblem(g, i ? gems : fruits, i ? this.rank + 2 : this.target, x, y, r, 0.13 * sin(t * 4 + dir))
    if (this.finish) splash(g, ink, x, y, d * 1.9, (t - this.stop) / 0.74, i)
  }
  private drawModule(g: Brush, x: number, y: number, d: number) {
    const i = this.icon!
    const url = icons['../assets/reel-prizes-' + this.rank + '.png']
    if (!art(url).naturalWidth) return
    sprite(
      g,
      url,
      ((i % 3) + 0.018) / 3,
      (Math.floor(i / 3) + 0.018) / 3,
      0.964 / 3,
      0.964 / 3,
      x - d / 2,
      y - d / 2,
      d,
      d,
    )
  }
  board(g: Brush, w: number, h: number) {
    const t = this.time,
      cell = Math.min(w / 7, h / 3)
    if (this.installed !== undefined) {
      const x = (w * (this.installed + 0.5)) / 7
      const fade = clamp((this.tail - t) * 4)
      g.fillStyle = '#05032278'
      g.fillRect(0, 0, x - w / 14, h)
      g.fillRect(x + w / 14, 0, w - x - w / 14, h)
      for (let row = 0; row < 3; row++) {
        const age = t - row * 0.145,
          y = (h * (row + 0.5)) / 3
        if (age <= 0) continue
        liquid(g, this.ink, 0, x, y, cell * 1.7, age * 5 + row, fade * 0.58)
        splash(g, this.ink, x, y, cell * 1.9, (age - 0.1) / 0.65, row)
      }
      const u = clamp(t / 0.86)
      const y = h * (0.12 + 0.78 * u * u)
      liquid(g, this.ink, 3, x, y - cell * 0.45, cell * 1.85, PI / 2, fade)
      this.drawModule(g, x, y, cell * (0.85 + 0.22 * sin(u * PI)) * clamp((1 - u) * 5))
      return
    }
    const ink = colors[this.target]
    const used = new Set<number>()
    for (const { wheel, row, at } of this.sources) {
      // Multiple paylines can cross the same cell. Count all, draw the ring once.
      const id = wheel * 3 + row
      if (used.has(id)) continue
      used.add(id)
      const age = t - at
      if (age < 0) continue
      const x = ((wheel + 0.5) * w) / 7,
        y = ((row + 0.5) * h) / 3
      liquid(g, ink, 0, x, y, cell * (1.48 + 0.11 * cos(age * 6)), age * 3 + row, 0.47)
      splash(g, ink, x, y, cell * 1.32, age / 0.45, row)
      const u = age / 0.52
      if (u < 1)
        liquid(g, ink, 3, x + cell * 0.4 * sin(PI * u), y - (y + cell) * u * u, cell * 0.84, -PI / 2, 0.97)
    }
    if (!this.finish) return
    const age = t - this.stop
    const p = clamp(age / this.tail)
    const open = clamp((p - 0.12) * 4)
    const fade = clamp((1 - p) * 6)
    const r = h * (0.51 + 0.067 * this.rank)
    // The landed symbols throw their light into the earned gem, then the
    // gem sheds drops before the choice panel opens.
    g.fillStyle = '#080224'
    g.globalAlpha = fade * 0.67 * clamp(p * 6)
    g.fillRect(0, 0, w, h)
    g.globalAlpha = fade
    if (p < 0.44)
      for (const id of used) {
        const x = (w * (Math.floor(id / 3) + 0.5)) / 7,
          y = (h * ((id % 3) + 0.5)) / 3
        const u = clamp(p / 0.44) ** 1.5
        const dx = w / 2 - x,
          dy = h / 2 - y
        const turn = sin(PI * u) * 0.27
        liquid(
          g,
          ink,
          3,
          x + dx * u - dy * turn,
          y + dy * u + dx * turn,
          cell * 1.28,
          Math.atan2(dy, dx) + cos(PI * u) * 0.64,
          1 - u * u,
        )
      }
    if (!open) return
    const size = r * (1 - (1 - open) ** 3 + 0.22 * sin(PI * open))
    const cy = h * (0.51 + 0.045 * cos(9 * p))
    flare(g, w / 2, cy, r * 1.3, this.ink, open * 0.79)
    liquid(g, this.ink, 0, w / 2, cy, size * 1.8, p * 3, open)
    splash(g, this.ink, w / 2, cy, r * 2.35, (p - 0.23) / 0.77, this.rank)
    emblem(g, gems, this.rank + 2, w / 2, cy, size, 0.24 * sin(7 * p) * (1 - p))
  }
  deck(g: Brush, w: number, h: number, water?: import('./liquidCue').LiquidPaint) {
    const t = this.time
    g.fillStyle = '#090426'
    g.fillRect(0, 0, w, h)
    water?.(g, w, h, 4)
    const r = Math.min(w * 0.2, h)
    for (const s of [-1, 1]) {
      const x = w * (0.5 + s * 0.42)
      flare(g, x, h * 0.5, r * 1.5, this.ink, 0.5 + 0.28 * this.hit)
      liquid(g, this.ink, 0, x, h * 0.5, r * 1.45, t * s * 3, 0.85)
      if (this.finish) splash(g, this.ink, x, h * 0.5, r * 2, (t - this.stop) / 0.74)
    }
    const title = this.moduleName?.toUpperCase() ?? rarities[this.rank].toUpperCase()
    const line = this.moduleName
      ? 'INSTALLED ON REEL ' + (this.installed! + 1)
      : this.finish || this.rank === 3
        ? '×' + this.count + ' COLLECTED'
        : '×' +
          this.count +
          '   •   ' +
          this.goals[this.rank + 1] +
          ' FOR ' +
          rarities[this.rank + 1].toUpperCase()
    const size = Math.min(h * 0.45, w * 0.093)
    caption(g, title, w / 2, h * 0.52, size * (1 + this.hit * 0.14), w * 0.68, this.ink)
    caption(g, line, w / 2, h * 0.84, Math.min(h * 0.24, w * 0.047), w * 0.64, this.ink)
    if (this.moduleName) this.drawModule(g, w * 0.083, h * 0.5, r * 0.68)
    else emblem(g, fruits, this.target, w * 0.083, h * 0.5, r * 0.7, 0)
    emblem(g, gems, this.rank + 2, w * 0.917, h * 0.5, r * 0.7, 0)
  }
}

function emblem(g: Brush, src: string, index: number, x: number, y: number, d: number, angle: number) {
  g.save()
  g.translate(x, y)
  g.rotate(angle)
  sprite(g, src, (index % 3) / 3, Math.floor(index / 3) / 2, 1 / 3, 0.5, -d / 2, -d / 2, d, d)
  g.restore()
}
