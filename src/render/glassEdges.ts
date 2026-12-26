import { CabinetLights, deckLights } from './cabinetLights'
import { GlassWater } from './glassWater'
import { requestedLiquid, type LiquidMode } from './liquidQuality'
import { art, clamp, random, TAU, type Brush } from './panelArt'
import { lens } from './lightGlass'

const { sin, cos, min, max } = Math
const glass = ['#21cfff', '#9b6aff', '#ff4dab'].map(lens)

// A crest carries a few large bubbles. Fine droplets lift from it and drift
// inward. Distances use the glass height so a wide screen never flattens them.
export function foam(
  g: Brush,
  w: number,
  h: number,
  time: number,
  pulse: number,
  head: boolean,
  strength: number,
) {
  const count = Math.min(132, Math.round(32 + (8 * w) / h))
  const depth = min(h, w * 0.21)
  g.save()
  const t = time * 0.55
  for (let i = 0; i < count; i++) {
    const a = random(i * 7 + 1),
      b = random(i * 7 + 2),
      c = random(i * 7 + 3),
      d = random(i * 7 + 4)
    const age = (a + t * (0.39 + 0.55 * c)) % 1
    const sign = i % 8 < 4 ? 1 : -1
    const flow = sign * (t * (0.07 + 0.035 * d) + 0.013 * sin(t * 4 + i))
    const x = head
      ? 0.5 + sign * (0.49 - b * 0.31 + 0.04 * sin(t * 2 + i) - 0.055 * age)
      : (((b + flow) % 1) + 1) % 1
    const crest = 0.51 + 0.19 * sin(12 * x + t * 3.6 + sign) + 0.085 * cos(20 * x - 4 * t)
    const y = head
      ? 1.15 - age * 1.36 + 0.08 * sin(x * 22 + 3 * t)
      : 1.08 - (0.27 + 0.73 * strength) * (1 - crest + age * (i % 4 ? 0.66 : 0.31))
    const big = i % 4 === 0
    const r =
      depth *
      (big ? 0.068 + 0.125 * d * d : 0.008 + 0.039 * d ** 4) *
      (0.61 + strength * 0.59) *
      (1 + pulse * 0.08)
    const visible = head ? clamp((Math.abs(x - 0.5) - 0.125) * 7) : 1
    g.globalAlpha = clamp(visible * (0.54 + strength * 0.43) * sin(age * Math.PI) ** 0.56)
    if (g.globalAlpha < 0.02) continue
    const k = 1 + 0.045 * sin(i + time * 4.8)
    const px = x * w,
      py = y * h
    if (r < 1.6) {
      g.fillStyle = '#edfeff'
      g.beginPath()
      g.arc(px, py, r, 0, TAU)
      g.fill()
    } else {
      g.drawImage(glass[x < 0.37 ? 0 : x < 0.62 ? 1 : 2], px - r * k, py - r / k, 2 * r * k, (2 * r) / k)
    }
  }
  g.restore()
}

// Low-cost caustic folds for idle and Canvas mode. Set the crest height
// independently from the width so it stays below the controls at rest.
export function breakers(
  g: Brush,
  w: number,
  h: number,
  time: number,
  pulse: number,
  swell: number,
  opacity = 1,
) {
  const t = time * 1.22
  const gradient = g.createLinearGradient(0, 0, w, 0)
  for (const [x, c] of [
    [0, '#1afaff'],
    [0.24, '#0f8bff'],
    [0.5, '#9141ff'],
    [0.74, '#ff0acd'],
    [1, '#ff2255'],
  ] as const)
    gradient.addColorStop(x, c)
  g.save()
  g.globalCompositeOperation = 'lighter'
  for (let j = 0; j < 3; j++) {
    const path = new Path2D()
    const phase = t * (j === 1 ? -1 : 1) + j * 1.89
    for (let i = 0; i <= 168; i++) {
      const x = i / 168
      const a = x * 16 + phase
      const d = sin(a * 0.9 + 0.71 * cos(a * 1.53)) + 0.35 * sin(a * 2.35 - t)
      const curl = cos(a + 0.45 * sin(a * 2 + phase))
      const dx = 0.024 * swell * curl * (1 + sin(a * 1.91 + t))
      const y = 0.94 - swell * (0.52 - j * 0.09 + (0.13 + 0.045 * pulse) * d + 0.042 * sin(3.41 * a + phase))
      path.lineTo((x + dx) * w, h * y)
    }
    for (const [thick, alpha] of [
      [0.38, 0.12],
      [0.18, 0.21],
      [0.07, 0.37],
      [0.027, 0.93],
      [0.007, 0.86],
    ]) {
      g.strokeStyle = thick < 0.01 ? '#ffffff' : gradient
      g.globalAlpha = alpha * (0.72 + 0.26 * pulse) * opacity
      g.lineWidth = max(0.7, h * thick * swell)
      g.stroke(path)
    }
    path.lineTo(w, h)
    path.lineTo(0, h)
    g.fillStyle = gradient
    g.globalAlpha = 0.14 * opacity
    g.fill(path)
  }
  g.restore()
}

// Use separate transparent backings under the live controls. Stop painting
// while they are covered by a win, or when reduced motion is requested.
export class RestingGlass {
  private layers = ['header', '#controls'].map((selector) => {
    const canvas = document.createElement('canvas')
    canvas.className = 'resting-glass'
    canvas.setAttribute('aria-hidden', 'true')
    document.querySelector(selector)!.prepend(canvas)
    return canvas.getContext('2d')!
  })
  readonly deck = this.layers[1]
  readonly rails = new CabinetLights()
  private water = new GlassWater(this.deck.canvas.parentElement!, () => {
    this.last = -1
  })
  private last = -1
  private mode: LiquidMode = requestedLiquid() ?? 'ultra'
  private touch = 0
  private press = performance.now() / 1000 - 2
  private origin = 0.95
  constructor() {
    document.querySelector<HTMLButtonElement>('#spin')!.addEventListener('pointerdown', (e) => {
      this.touch = e.clientX
    })
    art('spin-concept').addEventListener('load', () => {
      this.last = -1
    })
  }
  tap() {
    const rect = this.deck.canvas.getBoundingClientRect()
    this.origin = this.touch && rect.width ? clamp((this.touch - rect.left) / rect.width) : 0.95
    this.touch = 0
    this.press = performance.now() / 1000
    return this.water.fallRemaining
  }
  flow(phone: boolean, pulse = 0, roll = -1, amount = 0, mode?: LiquidMode) {
    // Keep the last adaptive setting when the roll hands back to idle.
    if (mode) this.mode = mode
    const t = performance.now() / 1000
    const age = t - this.press
    const g = this.deck
    const { width, height } = g.canvas
    const h = Math.round((height * (phone ? 0.47 : 1) * 76) / 168)
    const scale = mode === 'light' ? min(1, 1920 / width) : 1
    if (
      !this.water.paint(
        Math.round(width * scale),
        max(1, Math.round(height * scale)),
        age,
        this.origin,
        phone,
        roll,
        this.mode,
      )
    ) {
      const img = art('spin-concept')
      if (img.naturalWidth) g.drawImage(img, 19, 754, 1824, 44, 0, height - h * 0.6, width, h * 0.6)
      g.save()
      if (phone) g.translate(0, height * 0.53)
      breakers(g, width, phone ? height * 0.47 : height, t, pulse, 0.24 + 0.12 * amount, 0.78)
      g.restore()
    }
    deckLights(g, t, age, this.origin, pulse, phone)
    this.rails.paint(t, age, pulse, Math.max(amount, clamp(1 - age * 1.6)))
  }
  resize(head: DOMRect, deck: DOMRect) {
    for (const [i, box] of [head, deck].entries()) {
      const scale = min((i === 1 ? 4096 : 2048) / max(1, box.width), devicePixelRatio, 2)
      const { canvas } = this.layers[i]
      const w = max(1, Math.round(box.width * scale)),
        h = max(1, Math.round(box.height * scale))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        this.last = -1
      }
    }
  }
  paint(t: number, phone: boolean, reduce: boolean) {
    if (this.last >= 0 && (reduce || t - this.last < 1 / 32)) return
    this.last = t
    for (const [i, g] of this.layers.entries()) {
      const { width: w, height: h } = g.canvas
      g.clearRect(0, 0, w, h)
      if (i) this.flow(phone)
      else if (phone) foam(g, w, h, t * 0.63, 0, true, 0.08)
    }
  }
}

// The concept fades in at 18.5% and out at 70.5%. Protect the full rim of
// each bubble. The numbers use these same dark areas outside the spin.
export function headerFoam(g: Brush, w: number, h: number, t: number, pulse: number, alpha: number) {
  if (alpha <= 0) return
  const windows = [
    [0.009, 0.177],
    [0.716, 0.991],
  ]
  const soft = (n: number) => {
    const a = clamp(n)
    return a * a * (3 - 2 * a)
  }
  g.save()
  for (let j = 0; j < 2; j++) {
    const [lo, hi] = windows[j],
      sw = w * (hi - lo)
    const count = Math.round(119 * (hi - lo))
    for (let i = 0; i < count; i++) {
      const n = (i + 1) * 11 + 807 * j
      const z = random(n + 2)
      const phase = random(n + 5) * TAU
      const age = (random(n + 1) + t * (0.184 + 0.142 * z + 0.066 * random(n + 3))) % 1
      const size = i % 4 === 0 ? 0.049 + 0.069 * random(n + 7) : 0.009 + 0.028 * random(n + 8) ** 2
      const r = ((min(h * 0.128, sw * 0.071) * size) / 0.128) * (1 + 0.042 * pulse)
      const k = 1 + 0.036 * sin(phase + t * 3.2)
      const lane = (0.39 + ((0.618033989 * i + 0.16 * j) % 1)) % 1
      const drift = 0.04 * sin(phase + t * 1.72 + age * 2.9) + (j ? -1 : 1) * 0.067 * (age - 0.5)
      const u = 0.085 + 0.83 * lane + drift
      const x = w * lo + sw * u
      const y = h * (1.12 - age * 1.29 + 0.045 * sin(t * 1.9 + lane * 11))
      const margin = min(x - lo * w, hi * w - x) - r * k
      const fade =
        soft(margin / (0.115 * sw)) * soft((y - r / k) / (0.106 * h)) * soft((h - y - r / k) / (0.106 * h))
      g.globalAlpha = clamp(alpha * fade * (0.39 + 0.29 * z))
      if (g.globalAlpha < 0.015) continue
      if (r < 1.6) {
        g.fillStyle = j ? '#ffd4f7' : '#bdedff'
        g.beginPath()
        g.arc(x, y, r, 0, TAU)
        g.fill()
      } else g.drawImage(glass[j * 2], x - r * k, y - r / k, 2 * r * k, (2 * r) / k)
    }
  }
  g.restore()
}
