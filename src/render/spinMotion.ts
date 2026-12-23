import type { Motion, Pane, SpinPlan } from '../fx/spin'

type Brush = CanvasRenderingContext2D
const { cos, sin, PI } = Math
const tau = PI * 2
const fraction = (v: number) => v - Math.floor(v)
const random = (n: number) => fraction(9614 * sin(n * 42.72 + 137))
const accents: Record<Motion, string> = {
  drive: '#32eeff',
  tide: '#27f2cb',
  storm: '#b883ff',
  comets: '#ff9543',
  warp: '#fe48bd',
  orbit: '#59aeff',
}
export function accent(motion: Motion) {
  return accents[motion]
}

// Bloom and core follow the same path. Avoid a full-surface blur on each phone display.
function light(g: Brush, tint: string, width: number, intensity: number) {
  g.save()
  const alpha = g.globalAlpha * intensity
  g.strokeStyle = tint
  g.lineCap = 'round'
  for (const [size, power] of [
    [7, 0.12],
    [3, 0.22],
    [1, 0.76],
    [0.38, 0.88],
  ]) {
    g.lineWidth = Math.max(0.55, width * size)
    g.globalAlpha = alpha * power
    if (size < 1) g.strokeStyle = 'white'
    g.stroke()
  }
  g.restore()
}

function bolts(g: Brush, w: number, h: number, t: number, seed: number, tint: string) {
  const n = Math.floor(t * 4)
  const power = 0.12 + 0.8 * (1 - fraction(t * 4)) ** 2
  for (const dir of [-1, 1]) {
    let x = w * (0.5 + dir * (0.18 + 0.26 * random(n + dir * seed)))
    g.beginPath()
    g.moveTo(x, 0)
    for (let i = 1; i <= 16; i++) {
      const jitter = random(seed + n * 123 + i * dir) - 0.5
      const y = (h * i) / 16
      const step = Math.min(w, 2.1 * h)
      x += jitter * step * 0.108 - dir * step * 0.009
      g.lineTo(x + step * 0.024 * (random(n + i * 17) - 0.5), y - h * 0.036)
      g.lineTo(x, y)
      if (i % 4 === 0) {
        const branch = dir * step * (0.27 + random(seed + i) * 0.76)
        g.lineTo(x + branch * 0.06, y + h * 0.07)
        g.lineTo(x + branch * 0.04, y + h * 0.11)
        g.lineTo(x + branch * 0.13, y + h * 0.21)
        g.moveTo(x, y)
      }
    }
    light(g, tint, Math.min(w, h) * 0.014, power)
  }
}

function current(g: Brush, w: number, h: number, t: number, tint: string, deck: boolean) {
  for (let i = 0; i < 3; i++) {
    const a = t * tau + i * 0.23
    const front = 0.49 + 0.24 * cos(a)
    const y = (x: number) => h * (front + 0.13 * sin(6 * x - a) + 0.055 * cos(12 * x + a * 2) + i * 0.079)
    g.beginPath()
    for (let j = 0; j <= 60; j++) g.lineTo((j * w) / 60, y(j / 60))
    light(g, i === 1 ? '#058cff' : tint, Math.min(w, h) * (0.021 - 0.004 * i), 0.66)
    if (i === 0) {
      const water = g.createLinearGradient(0, 0, 0, h)
      water.addColorStop(0, tint + 'c4')
      water.addColorStop(1, '#05082f00')
      g.lineTo(w, h)
      g.lineTo(0, h)
      g.closePath()
      g.fillStyle = water
      g.fill()
      for (let j = 0; j < 52; j++) {
        const d = fraction(t * 2 + random(j))
        const x = fraction(random(j + 89) + 0.14 * d)
        const r = Math.min(w, h) * (0.003 + random(j + 61) * 0.012)
        g.fillStyle = j % 3 ? tint : 'white'
        g.beginPath()
        g.arc(x * w, y(x) - d * (1 - d) * h * (deck ? 1.54 : 0.95) * random(j + 3), r * (1 - d), 0, tau)
        g.fill()
      }
    }
  }
}

function meteors(g: Brush, w: number, h: number, t: number, seed: number, tint: string) {
  const size = Math.min(w, h)
  for (let j = 0; j < 22; j++) {
    const speed = 0.7 + 0.93 * random(j + seed)
    const d = fraction(t * speed + random(j * 8 + 9))
    const y = h * (1.55 * d - 0.18)
    const x = w * (random(47 + j) * 1.5 - 0.56) + d * size * 0.85
    const len = size * (0.1 + 0.19 * random(j + 7))
    const r = size * (0.004 + 0.014 * random(j + 9))
    const color = j % 3 ? tint : '#7be7ff'
    const tail = g.createLinearGradient(x, y, x - len, y - len)
    tail.addColorStop(0, 'white')
    tail.addColorStop(0.2, color)
    tail.addColorStop(1, color + '00')
    g.fillStyle = tail
    g.beginPath()
    g.moveTo(x + r, y - r)
    g.lineTo(x - len, y - len)
    g.lineTo(x - r, y + r)
    g.fill()
    g.beginPath()
    g.arc(x, y, r, 0, tau)
    g.fillStyle = 'white'
    g.fill()
    if (j % 3 === 0) {
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x - 0.51 * len, y - 0.51 * len)
      light(g, color, r * 2, 0.68)
    }
  }
}

function orbit(g: Brush, w: number, h: number, t: number, tint: string) {
  const size = Math.min(w, h)
  for (let j = 0; j < 3; j++) {
    const a = t * tau * (0.72 + j * 0.11) + j * 2.7
    const tilt = 0.22 * sin(3 * t + j * 0.32)
    const rx = w * (0.27 + j * 0.095),
      ry = h * (0.15 + j * 0.113)
    const x = w * 0.5,
      y = h * 0.53
    g.beginPath()
    g.ellipse(x, y, rx, ry, tilt, a - 2.34, a)
    light(g, j === 1 ? '#fd72ff' : tint, size * 0.012, 0.63)
    const u = rx * cos(a),
      v = ry * sin(a)
    const px = x + u * cos(tilt) - v * sin(tilt),
      py = y + u * sin(tilt) + v * cos(tilt)
    const r = size * 0.13
    const glow = g.createRadialGradient(px, py, 0, px, py, r)
    glow.addColorStop(0, 'white')
    glow.addColorStop(0.14, '#ffffffea')
    glow.addColorStop(0.36, tint + 'c0')
    glow.addColorStop(1, tint + '00')
    g.fillStyle = glow
    g.fillRect(px - r, py - r, r * 2, r * 2)
  }
}

// Rings leave the vanishing point at equal intervals and accelerate toward the viewer.
function tunnel(g: Brush, w: number, h: number, t: number, tint: string) {
  g.translate(w * (0.5 + 0.13 * sin(t * 4)), h * (0.5 + 0.1 * cos(t * 5)))
  for (let j = 0; j < 8; j++) {
    const q = fraction(j / 8 + t * 0.79) ** 2
    const a = j * 2.6 + t * 4
    g.beginPath()
    for (let k = 0; k < 3; k++) {
      const start = a + (k * tau) / 3
      g.moveTo(w * q * cos(start), h * q * sin(start))
      g.ellipse(0, 0, w * q, h * q, 0, start, start + 1.6)
    }
    light(g, j % 2 ? tint : '#5ae4ff', Math.min(w, h) * (0.006 + 0.028 * q), Math.min(1, q * 5) * 0.81)
  }
}

// Tapered ribbons unfurl at the handoff. Keep the coils round on
// tall side screens, but let the tails stretch down the long axis.
function swirl(g: Brush, w: number, h: number, u: number, offset: number, ink: string, echo: string) {
  const size = Math.min(w, h)
  const x = w * (0.5 + 0.21 * sin(offset * tau + u * 3.2))
  const y = h * (0.5 + 0.17 * cos(offset * tau + u * 3.2))
  const tight = offset > 0.56
  const colors = tight ? [ink, echo, '#63eaff'] : [ink, echo]
  const reach = tight ? 0.91 - 0.61 * u : 0.36 + 0.55 * u
  const head = tau * (offset + u * (tight ? -0.75 : 1.2))
  g.save()
  g.translate(x, y)
  for (const [arm, color] of colors.entries()) {
    const a = head + (arm * tau) / colors.length
    const radius = (q: number) => size * reach * (0.065 + q * q)
    const point = (q: number, edge: number) => {
      const angle = a - q * (tight ? 4.8 : 6.9)
      const r = radius(q) + edge * size * 0.054 * sin(q * PI) ** 2
      const spread = q * q * 0.58
      g.lineTo((r + spread * (w - size)) * cos(angle), (r + spread * (h - size)) * sin(angle))
    }
    g.beginPath()
    for (let k = 0; k <= 48; k++) point(k / 48, 0)
    light(g, color, size * 0.016, 0.93)
    for (let k = 48; k >= 0; k--) point(k / 48, 1)
    g.fillStyle = color + '88'
    g.fill()
  }
  const r = size * 0.24
  const core = g.createRadialGradient(0, 0, 0, 0, 0, r)
  core.addColorStop(0, 'white')
  core.addColorStop(0.18, ink)
  core.addColorStop(1, echo + '00')
  g.fillStyle = core
  g.fillRect(-r, -r, 2 * r, 2 * r)
  g.restore()
}

function layer(
  g: Brush,
  w: number,
  h: number,
  motion: Motion,
  pane: Pane,
  t: number,
  seed: number,
  ink: string,
  alpha: number,
) {
  if (alpha < 0.025) return
  g.save()
  g.globalAlpha *= alpha
  if (pane === 'board') {
    // A soft edge glow follows the motion across the moving columns.
    const clip = g.createLinearGradient(0, 0, 0, h)
    clip.addColorStop(0, ink + '68')
    clip.addColorStop(0.17, ink + '00')
    clip.addColorStop(0.83, ink + '00')
    clip.addColorStop(1, ink + '68')
    g.fillStyle = clip
    g.globalAlpha *= 0.38 + 0.21 * sin(12 * t)
    g.fillRect(0, 0, w, h)
    g.globalAlpha *= 0.79
  }
  if (motion === 'storm') bolts(g, w, h, t, seed, ink)
  if (motion === 'tide') current(g, w, h, t, ink, pane === 'deck')
  if (motion === 'comets') meteors(g, w, h, t, seed, ink)
  if (motion === 'orbit') orbit(g, w, h, t, ink)
  if (motion === 'warp') {
    if (pane === 'deck' || pane === 'top') meteors(g, w, h, t, seed, ink)
    else tunnel(g, w, h, t, ink)
  }
  g.restore()
}

export function paintMotion(
  g: Brush,
  w: number,
  h: number,
  plan: SpinPlan,
  pane: Pane,
  progress: number,
  ink: string,
  special: boolean,
) {
  const { motion, partner, path, offset, speed } = plan
  const rank = path.indexOf(pane)
  const t = progress * speed * (special ? 2 : 1) + offset - rank * 0.11
  const seed = Math.floor(offset * 5000) + rank * 11
  // Neighbouring screens overlap, with one dominant foreground at a time.
  const u = (progress - 0.12 - 0.16 * rank) / 0.42 + 0.5
  const focus = u > 0 && u < 1 ? sin(PI * u) ** 2 : 0
  const echo = accent(partner)
  const curl = rank === plan.curl || (plan.curl === 1 && rank === 4)
  const blend = rank % 2 === 1 || motion === 'drive'
  g.save()
  g.globalCompositeOperation = 'lighter'
  if (plan.reverse !== (pane === 'right' && motion !== 'comets')) {
    g.translate(w, 0)
    g.scale(-1, 1)
  }
  if (special) g.globalAlpha *= 0.46
  layer(g, w, h, motion, pane, t, seed, ink, 0.22 + focus * (blend || curl ? 0.23 : 0.78))
  if (blend) layer(g, w, h, partner, pane, t + 0.38, seed + 79, echo, focus * (curl ? 0.36 : 0.94))
  if (curl && focus > 0.01) {
    g.globalAlpha *= focus * (pane === 'board' ? 0.68 : 1)
    swirl(g, w, h, u, rank === 4 ? 1 - offset : offset, ink, echo)
  }
  g.restore()
}
