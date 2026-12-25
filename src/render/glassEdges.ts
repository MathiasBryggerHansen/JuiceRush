import type { SpinPlan } from '../fx/spin'
import { art, clamp, flare, random, TAU, type Brush } from './panelArt'
import { lens } from './lightGlass'

const { sin, cos, min, max } = Math
const glass = ['#21cfff', '#9b6aff', '#ff4dab'].map(lens)

// A crest carries a few large bubbles. Fine droplets lift from it and drift
// inward. Distances use the glass height so a wide screen never flattens them.
export function foam(g: Brush, w: number, h: number, time: number, pulse: number, head: boolean, strength: number) {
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
      depth * (big ? 0.068 + 0.125 * d * d : 0.008 + 0.039 * d ** 4) * (0.61 + strength * 0.59) * (1 + pulse * 0.08)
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
export function breakers(g: Brush, w: number, h: number, time: number, pulse: number, swell: number, opacity = 1) {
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

// Deflect the concept's waterline in narrow adjacent strips. Preserve the
// reflection at the foot of the glass, and skip the price printed on the art.
function conceptWater(
  g: Brush,
  w: number,
  h: number,
  t: number,
  press: number,
  origin: number,
  plan?: SpinPlan,
  amount = 1,
) {
  const img = art('spin-concept')
  if (!img.naturalWidth) return
  const impulse = clamp(1 - press / 1.15)
  const travel = origin - press * 1.14
  const phase = t * 4.4
  const u = (plan?.reverse ? -1 : 1) * (plan?.speed ?? 1) * press
  const front = 0.5 + 0.48 * cos(u * 4.6)
  g.save()
  g.globalCompositeOperation = 'screen'
  const strips = min(320, Math.ceil(w / 3))
  for (let i = 0; i < strips; i++) {
    const s = i / strips
    const x = Math.floor(w * s)
    const dx = Math.floor((w * (i + 1)) / strips) - x
    const source = 18 + s * 1825
    const inset = max(
      7 * clamp((488 - source) / 38),
      13 * clamp((source - 1320) / 60) * clamp((1670 - source) / 40),
      24 * clamp((source - 1440) / 40) * clamp((1670 - source) / 40),
    )
    const edge = clamp(min(s, 1 - s) * 32)
    const low = sin(21 * s + phase)
    let current = 0
    switch (plan?.motion) {
      case 'drive':
        current = sin(16 * s + u * 7.8)
        break
      case 'tide':
        current = 1.5 * sin(9 * s + u * 3.4)
        break
      case 'orbit':
        current = 1.9 * Math.exp(-(((s - front) / 0.13) ** 2)) - 0.5
        break
      case 'storm':
        current = sin(27 * s + u * 7) * cos(14 * s - u * 4) * 1.6
        break
      case 'comets':
        current = 1.6 * max(0, sin(17 * s - u * 6)) ** 5
        break
      case 'warp':
        current = sin(Math.abs(s - 0.5) * 18 - u * 5)
        break
    }
    const lift =
      edge *
      (0.017 * low +
        0.014 * cos(43 * s - 3.85 * t) +
        current * 0.031 * amount +
        impulse * 0.11 * Math.exp(-(((s - travel) / 0.11) ** 2)))
    const y = h * (0.601 + inset / 167 - lift)
    g.drawImage(img, source, 730 + inset, 1825 / strips, 68 - inset, x, y, dx, h - y)
  }
  g.lineWidth = max(0.7, h * 0.008)
  g.shadowColor = '#ff10b3'
  g.shadowBlur = 6
  for (let i = 0; i < 3; i++) {
    const a = impulse > 0 ? 1 - Math.exp(-max(0, press - i * 0.086) * 2.65) : (t * 0.76 + i / 3) % 1
    g.strokeStyle = '#ff97ef'
    g.globalAlpha = (1 - a) * 0.82
    g.beginPath()
    g.ellipse(
      (impulse > 0 ? origin : 0.954) * w,
      0.696 * h,
      (0.066 + impulse * 0.15) * w * a,
      (0.11 + 0.69 * impulse) * h * a,
      0,
      0,
      TAU,
    )
    g.stroke()
  }
  g.restore()
  if (impulse > 0) {
    flare(g, w * travel, h * 0.8, w * 0.14, '#ff278d', impulse)
    flare(g, w * (travel + 0.04), h * 0.95, w * 0.075, '#30dcff', impulse * 0.75)
    flare(g, w * origin, h * 0.7, h * 0.76, '#ff78ea', impulse ** 3)
  }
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
  private last = -1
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
  }
  private touch = 0
  water(plan?: SpinPlan, amount = 1) {
    const t = performance.now() / 1000
    const { width, height } = this.deck.canvas
    conceptWater(this.deck, width, height, t, t - this.press, this.origin, plan, amount)
  }
  resize(head: DOMRect, deck: DOMRect) {
    for (const [i, box] of [head, deck].entries()) {
      const scale = min(1440 / max(1, box.width), devicePixelRatio, 2)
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
    if (this.last >= 0 && (reduce || t - this.last < 1 / 25)) return
    this.last = t
    for (const [i, g] of this.layers.entries()) {
      const { width: w, height: h } = g.canvas
      g.clearRect(0, 0, w, h)
      g.save()
      const height = i === 1 && phone ? h * 0.47 : h
      if (i === 1 && phone) g.setTransform(1, 0, 0, 1, 0, h * 0.53)
      if (i) {
        if (phone) breakers(g, w, height, t * 0.72, 0.35, 0.21, 0.91)
        else this.water()
      }
      g.globalAlpha = 1
      foam(g, w, height, t * 0.63, 0, i === 0, i ? 0.28 : 0.08)
      g.restore()
    }
  }
}
