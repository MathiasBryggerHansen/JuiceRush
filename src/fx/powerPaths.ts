import type { Graphics } from 'pixi.js'
import type { Cell } from '../engine/game'
import type { ReplyPowers } from './chain'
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
export function lightning(g: Graphics, path: Point[], source: number, size: number, time: number, tier: number, single = false) {
  // Three return strokes. Each holds its branching structure as it decays.
  const strike = single || time < 0.275 ? 0 : time < 0.53 ? 1 : 2
  const age = time - [0, 0.275, 0.53][strike]
  const weight = [1, 0.87, 0.61][strike]
  const unit = Math.max(1, size * (0.014 + tier * 0.0015))
  for (let i = 1; i < path.length; i++) {
    const left = i <= source
    const a = path[left ? i : i - 1], b = path[left ? i - 1 : i]
    const distance = Math.abs(i - (left ? source : source + 1))
    const local = age - distance * (strike ? 0.015 : 0.037)
    if (local <= 0) continue
    const amount = Math.min(1, local / (strike ? 0.029 : 0.052))
    const light = weight * Math.exp(-Math.max(0, local - 0.066) * 11)
    const dx = b.x - a.x, dy = b.y - a.y
    let seed = 1931 + i * 139 + strike * 1543
    const jitter = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 2147483648 - 1
    const offsets = new Float32Array(33)
    for (let step = 16; step; step >>= 1) {
      for (let j = step; j < 32; j += 2 * step)
        offsets[j] = (offsets[j-step]+offsets[j+step]) * 0.5 + jitter() * (step/16)**0.72 * 0.129
    }
    const leader: Point[] = [], forks: Point[][] = []
    for (let j = 0; j <= Math.ceil(amount * 32); j++) {
      const t = j / 32
      const d = offsets[j] + Math.sin(t * Math.PI) * local * 0.17 * Math.sin(9*t+i)
      let x = a.x + dx*t + dy*d, y = a.y + dy*t - dx*d
      leader.push({x,y})
      if (j < 4 || j > 26 || jitter() < 0.82) continue
      const branch = [{x,y}]
      const sign = Math.sign(jitter())
      const length = 4 + 3*jitter()
      for (let n=0; n<length; n++) {
        const along = 0.021+0.031*jitter(), across = sign*(0.022+0.024*jitter())
        x += dx*along + dy*across
        y += dy*along - dx*across
        branch.push({x,y})
      }
      forks.push(branch)
    }
    const trace = (points: Point[]) => {
      g.moveTo(points[0].x, points[0].y)
      for (let j=1; j<points.length; j++) g.lineTo(points[j].x, points[j].y)
    }
    for (const [color, width, alpha] of [[0xffcb08, 7, .14], [0xffed32, 2.9, .65], [0xffffef, 1, 1]]) {
      trace(leader)
      g.stroke({color, width:width*unit, alpha:light*alpha, join:'round', cap:'round'})
    }
    if (forks.length) {
      forks.forEach(trace)
      g.stroke({color:0xffffb3, width:unit*.71, alpha:light*.85, join:'round', cap:'round'})
    }
  }
}

// A moving point of light crosses the facets on each link.
function glint(g: Graphics, a: Point, b: Point, size: number, t: number, bend: number) {
  const x = a.x + (b.x - a.x) * t + bend * (1 - Math.abs(t * 2 - 1))
  const y = a.y + (b.y - a.y) * t
  const r = size * (0.07 + 0.09 * Math.sin(Math.PI * t))
  g.circle(x, y, r).fill({ color: 0x37baff, alpha: 0.36 })
  g.star(x, y, 4, r, r * 0.24).fill(0xffffff)
}

// One short gesture per contributing power. All paths stay on the reel glass.
export function drawReply(
  g: Graphics, p: ReplyPowers, nodes: Point[], start: number, size: number,
  t: number, pos: (cell: Cell) => Point,
) {
  if (t < 0 || t >= 1) return
  const end = start + nodes.length
  const wave = Math.sin(Math.PI * t)
  const source = (c: Cell, color: number) => {
    const { x, y } = pos(c)
    g.circle(x, y, size * (0.28 + 0.13 * wave)).fill({ color, alpha: 0.3 * wave })
    g.circle(x, y, size * (0.32 + 0.14 * wave)).stroke({ color, width: size * 0.025, alpha: wave })
  }

  // Concentrate squeezes a curved orange jet into its own target.
  for (const { from, to } of p.jets) {
    source(from, 0xff9519)
    juiceArc(g, pos(from), pos(to), 1, size, t / 0.65, 1.14)
  }
  const phase = p.jets.length ? (t - 0.32) / 0.68 : t
  if (p.lemon && p.lemon.wheel >= start && p.lemon.wheel < end && phase >= 0) {
    lightning(g, nodes, p.lemon.wheel - start, size, phase * 0.45, 1, true)
  }

  // A blue facet travels from the real berry, then fans out across the line.
  if (p.berry && phase >= 0) {
    const berry = pos(p.berry)
    const near = Math.max(0, Math.min(nodes.length - 1, p.berry.wheel - start))
    const up = nodes[near].y < berry.y
    const side = nodes[near].x < berry.x || p.berry.wheel === 6 ? -1 : 1
    const origin = { x: berry.x + (up ? side * size * 0.35 : 0), y: berry.y + size * 0.12 }
    source(p.berry, 0x4abaff)
    nodes.forEach((b, i) => {
      const a = i === near ? origin : nodes[i + Math.sign(near - i)]
      const local = (phase - Math.abs(i - near) * 0.095) / 0.42
      if (local <= 0 || local >= 1) return
      const light = Math.sin(local * Math.PI)
      const bend = i === near && up && b.x === berry.x ? side * size * 0.32 : 0
      for (const dir of [-1, 1]) {
        const h = 0.115 * dir * light
        g.moveTo(a.x, a.y).lineTo((a.x + b.x)/2 + bend + (b.y - a.y)*h, (a.y + b.y)/2 - (b.x - a.x)*h)
          .lineTo(b.x, b.y).stroke({ color: 0x60caff, width: size * 0.028, alpha: light })
      }
      glint(g, a, b, size * 1.35, local, bend)
    })
  }
  // Twin red trails cross over the cherry as it takes the matched fruit's shape.
  for (const wheel of p.wilds) {
    const c = nodes[wheel - start]
    if (!c) continue
    for (const side of [-1, 1]) {
      const radius = size * (0.44 - 0.26 * wave)
      const a = Math.PI * (side + 1) / 2 + t * 5.3
      const tail = a - 1.6 * wave
      g.moveTo(c.x + radius * Math.cos(tail), c.y + radius * Math.sin(tail))
        .arc(c.x, c.y, radius, tail, a)
        .stroke({ color: 0xff3f69, width: size * 0.045, alpha: wave, cap: 'round' })
      juiceBall(g, c.x + Math.cos(a)*radius, c.y + Math.sin(a)*radius, size * 0.085 * wave, colors[3])
    }
  }
  if (p.juice) drawJuiceBubbles(g, nodes, size, t)
}

export function drawJuiceBubbles(g: Graphics, nodes: Point[], size: number, t: number) {
  if (t < 0 || t >= 1) return
  nodes.forEach((c, i) => {
    for (let j = 0; j < 3; j++) {
      const u = (t - j * 0.1) / 0.8
      if (u <= 0 || u >= 1) continue
      const x = c.x + size * Math.sin(i + j*2.1 + u*4) * 0.28
      juiceBall(g, x, c.y + size * (0.37 - u*0.78), size * 0.083 * Math.sin(u*Math.PI), '#53ffab')
    }
  })
}
