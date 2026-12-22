import type { Graphics } from 'pixi.js'
import type { Point } from './effects'
import { juiceBall } from './stream'
import { colors } from '../render/fruit'

// Keep a moving head and tail, so even the short vertical connections read in order.
export function juiceArc(g: Graphics, from: Point, to: Point, fruit: number, size: number, t: number, force = 1) {
  const dx = to.x - from.x, dy = to.y - from.y
  const distance = Math.hypot(dx, dy)
  if (!distance || t <= 0 || t >= 1) return
  const color = colors[fruit]
  const r = Math.max(1.6, size * 0.045) * force
  const head = Math.min(1, t * 1.55)
  const tail = Math.max(0, 1 - (1 - t) * 1.9)
  const point = (v: number) => {
    const bend = Math.sin(v * Math.PI) * Math.min(distance * 0.24, size * 0.42)
    return { x: from.x + dx * v + bend * dy / distance, y: from.y + dy * v - bend * dx / distance }
  }
  for (const [width, tint, alpha] of [[5, color, 0.18], [2, color, 0.95], [0.55, '#ffffff', 0.95]] as const) {
    for (let i = 0; i <= 9; i++) {
      const { x, y } = point(tail + (head - tail) * i / 9)
      if (i) g.lineTo(x, y)
      else g.moveTo(x, y)
    }
    g.stroke({ width: r * width, color: tint, alpha, cap: 'round', join: 'round' })
  }
  for (let i = 0; i < 4; i++) {
    const { x, y } = point(head - i * (head - tail) * 0.23)
    const drift = Math.sin(t * Math.PI) * r * i
    juiceBall(g, x + Math.sin(i * 5) * drift, y + Math.cos(i * 5) * drift, r * (i ? 0.62 : 1.65), color)
  }
}

// Forks grow away from the actual Zest source in both directions. The jitter
// is purely visual and independent of game randomness.
export function lightning(g: Graphics, path: Point[], source: number, size: number, time: number, tier: number) {
  const w = Math.max(1.1, size * (0.014 + tier * 0.002))
  const phase = Math.floor(time * 16)
  for (let i = 1; i < path.length; i++) {
    const left = i <= source
    const a = path[left ? i : i - 1], b = path[left ? i - 1 : i]
    const progress = (time - Math.abs(i - (left ? source : source + 1)) * 0.052) / 0.09
    if (progress <= 0) continue
    const dx = b.x - a.x, dy = b.y - a.y
    const steps = Math.ceil(Math.min(1, progress) * 13)
    for (const [color, width, alpha] of [[0xff8b03, 6, 0.24], [0xffe217, 2.4, 0.94], [0xffffee, 1, 1]]) {
      g.moveTo(a.x, a.y)
      for (let j = 1; j <= steps; j++) {
        const u = j / 13
        const noise = Math.sin(j * 23 + i * 18 + phase * 7) * Math.cos(j * 1.6 + phase)
        const offset = (noise * 0.19 + 0.06) * Math.sin(u * Math.PI)
        const x = a.x + dx * u + dy * offset, y = a.y + dy * u - dx * offset
        g.lineTo(x, y)
        if (j === 4 || j === 9) {
          const sign = j === 4 ? -1 : 1
          g.lineTo(x + dy * sign * 0.13, y - dx * sign * 0.13)
            .lineTo(x + dy * sign * 0.15 + dx * 0.1, y - dx * sign * 0.15 + dy * 0.1)
            .lineTo(x + dy * sign * 0.24 + dx * 0.14, y - dx * sign * 0.24 + dy * 0.14)
            .moveTo(x, y)
        }
      }
      g.stroke({ color, width: width * w, alpha, join: 'round', cap: 'round' })
    }
  }
}

// A moving point of light crosses the facets on each link.
export function glint(g: Graphics, a: Point, b: Point, size: number, t: number) {
  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t
  const r = size * (0.07 + 0.09 * Math.sin(Math.PI * t))
  g.circle(x, y, r).fill({ color: 0x37baff, alpha: 0.36 })
  g.star(x, y, 4, r, r * 0.24).fill(0xffffff)
}
