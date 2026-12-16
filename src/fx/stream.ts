import type { Graphics } from 'pixi.js'
import type { Point } from './effects'
import { colors } from '../render/fruit'

export function juiceBall(g: Graphics, x: number, y: number, r: number, color: string) {
  g.circle(x, y, r * 1.56).fill({ color, alpha: 0.24 })
  g.circle(x, y, r).fill(color)
  g.circle(x - r * 0.21, y - r * 0.32, r * 0.38).fill(0xffffff)
}

// Each pulse of juice swells as it moves down the arc, shedding smaller drops.
export function stream(
  g: Graphics,
  from: Point,
  to: Point,
  f: number,
  size: number,
  age: number,
  duration: number,
  force: number,
) {
  const dx = to.x - from.x,
    dy = to.y - from.y
  const color = colors[f]
  const radius = Math.max(1.7, size * (0.034 + force * 0.066))
  const travel = 0.36
  const speed = age * (1 + force * 1.5)
  const lift = Math.min(size * 1.18, 0.16 * Math.hypot(dx, dy) + size * 0.28)
  const arc = (v: number, offset = 0) => {
    const wave = Math.sin(v * Math.PI)
    const ripple = wave * Math.sin(v * 9 + f - speed * 6) * size * 0.064
    return {
      x: from.x + dx * v + wave * Math.sin(2 * f + 1) * size * 0.49 + ripple,
      y: from.y + dy * v - lift * wave + ripple + offset,
    }
  }
  const head = Math.min(1, (age / travel) ** 1.55)
  const tail = Math.max(0, 1 + (age - duration) / travel)
  if (tail < head) {
    for (const [width, alpha, tint, offset] of [
      [7, 0.09, color, 0],
      [4.1, 0.2, color, 0],
      [2, 0.94, color, 0],
      [1.06, 0.35, 0xffffff, -0.22],
      [0.28, 0.94, 0xffffff, -0.5],
    ] as const) {
      for (let j = 0; j <= 22; j++) {
        const p = arc(tail + ((head - tail) * j) / 22, offset * radius)
        if (!j) g.moveTo(p.x, p.y)
        else g.lineTo(p.x, p.y)
      }
      g.stroke({ width: width * radius, color: tint, alpha, cap: 'round', join: 'round' })
    }
    // Break the straight highlight with brightly lit, rounded slugs of juice.
    for (let j = 0; j < 5; j++) {
      const v = (speed / 0.54 + j * 0.2) % 1
      if (v <= tail || v >= head) continue
      const p = arc(v),
        q = arc(Math.max(tail, v - 0.055))
      const r = radius * (1.5 + 0.3 * Math.cos(j * 3 + age * 10))
      g.moveTo(q.x, q.y)
        .lineTo(p.x, p.y)
        .stroke({ width: r * 2, color, cap: 'round' })
      g.moveTo(q.x, q.y - r * 0.34)
        .lineTo(p.x, p.y - r * 0.34)
        .stroke({ width: r, color: 0xffffff, alpha: 0.33, cap: 'round' })
      g.moveTo(q.x, q.y - r * 0.55)
        .lineTo(p.x, p.y - r * 0.55)
        .stroke({ width: r * 0.31, color: 0xffffff, alpha: 0.94, cap: 'round' })
    }
  }
  for (let j = 0; j < 10 + force * 17; j++) {
    const v = j ? (speed / 0.49 + j * 0.618) % 1 : head
    if (v <= tail || v > head || v >= 1) continue
    const spread = Math.sin(v * Math.PI) * radius * (j ? 5 : 0)
    const p = arc(v)
    const x = p.x + Math.cos(j * 2.4) * spread,
      y = p.y + Math.sin(j * 5.1) * spread
    const r = radius * (j ? 0.28 + 0.55 * Math.cos(j * 1.3) ** 2 : 1.85)
    juiceBall(g, x, y, r, color)
  }
  const pulse = (age - duration) / 0.48
  if (pulse > 0 && pulse < 1) {
    const r = size * (0.16 + (0.25 + force * 0.72) * (1 - (1 - pulse) ** 3))
    g.circle(to.x, to.y, r).stroke({ width: radius * 2, color, alpha: 0.45 * (1 - pulse) })
    g.circle(to.x, to.y, r).stroke({ width: radius * 0.6, color: 0xffffff, alpha: 1 - pulse })
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5 + pulse * 0.4 + f
      const x = Math.cos(a) * r,
        y = Math.sin(a) * r
      g.moveTo(to.x + x, to.y + y)
        .lineTo(to.x + 1.3 * x, to.y + 1.3 * y)
        .stroke({ width: radius * 0.74, color: j % 2 ? color : 0xffffff, alpha: 1 - pulse, cap: 'round' })
    }
  }
}
