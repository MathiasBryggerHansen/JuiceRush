import { clamp, random, type Brush } from './panelArt'
import { bubbleFlow, type Orb } from './bubbleFlow'
import { colors } from './fruit'
import type { Chain } from '../fx/chain'

const { cos, sin, exp } = Math
const peak = (t: number) => exp(-t * t)
export const pane = 420,
  depth = 452
export function surface(w: number, h: number) {
  const node = document.createElement('canvas')
  node.width = w
  node.height = h
  return node.getContext('2d')!
}

export function currentFrame(
  time: number,
  pattern: number,
  pulse: number,
  chain: Chain | undefined,
  zestAge: number,
  horizontal = false,
) {
  const win = chain ? 0.28 + 0.145 * (chain.count - 3) : 0
  const dye = chain ? colors[chain.hit.fruit] : '#69caff'
  const z = zestAge
  // A short leader, a returning stroke and a diminishing aftershock.
  const shock = peak((z - 0.09) / 0.082) + 0.79 * peak((z - 0.36) / 0.086) + 0.46 * peak((z - 0.62) / 0.12)
  const heat = z < 0 ? 0 : clamp(z * 7) * exp(-Math.max(0, z - 0.48) * 2.55)
  return { time, pattern, pulse, win, dye, z, shock, heat, horizontal }
}
export type Current = ReturnType<typeof currentFrame>

// Local planar current, also used to bend pigment and displace the boil.
function channel(y: number, t: number, side: number, pattern: number) {
  const drift = pattern === 2 ? -t : t
  return (
    210 +
    side *
      (76 * sin(y * 0.01 + drift * 1.72) + 32 * sin(y * 0.017 + drift * 1.12) + 34 * cos(t * 1.04 + side))
  )
}

// Draw the actual discharge and retain positions on its leader for the
// subsequent trails. The forks stay attached even as the stream rises.
function discharge(g: Brush, f: Current, side: number, salt: number, draw: Orb) {
  const { time: t, shock, heat, z, pattern } = f
  if (heat < 0.005 && shock < 0.01) return
  const seed = Math.floor(Math.max(0, z) * 3.65) + salt * 145
  const xAt = (y: number) =>
    channel(y, t, side, pattern) +
    22 * sin(0.065 * y + t * 5) +
    14 * sin(0.108 * y + seed * 3) +
    8 * sin(0.27 * y + t * 6)
  if (shock > 0.01) {
    const leader = new Path2D(),
      forks = new Path2D()

    for (let i = 0; i < 116; i++) {
      const y = depth - i * 4,
        x = xAt(y) + (random(seed * 372 + i) - 0.5) * 15
      if (!i) leader.moveTo(x, y)
      else leader.lineTo(x, y)
      if (i % 11 === 5) {
        const dx = (random(i + seed) > 0.5 ? 1 : -1) * side
        forks.moveTo(x, y)
        let a = x,
          b = y
        for (let n = 0; n < 16; n++) {
          a += dx * (2 + 8 * random(seed + n + i))
          b -= 2 + 10 * random(n * 31 + i)
          forks.lineTo(a + 12 * sin(n * 3.1 + i), b)
          if (n === 6) {
            forks.lineTo(a - 19 * dx, b - 14)
            forks.lineTo(a - 12 * dx, b - 28)
            forks.moveTo(a, b)
          }
        }
      }
    }
    g.save()
    g.lineJoin = 'round'
    g.lineCap = 'round'
    g.globalCompositeOperation = 'lighter'
    for (const [w, a, c] of [
      [47, 0.062, '#ffb300'],
      [19, 0.17, '#ffbb16'],
      [6, 0.5, '#ffeb60'],
      [2.2, 1, '#ffffea'],
    ] as const) {
      g.strokeStyle = c
      g.lineWidth = w
      g.globalAlpha = a * shock
      g.stroke(leader)
      g.lineWidth = w * 0.48
      g.globalAlpha = a * 0.68 * shock
      g.stroke(forks)
    }
    g.restore()
  }
  // Column of fine beads. Each bead starts on a path, then accelerates
  // and follows the curvature at its new height, retaining some momentum.
  for (let i = 0; i < 125; i++) {
    const id = salt * 431 + i * 7
    const born = random(id + 33) * 0.65
    const age = z - born
    if (age < 0 || age > 1.17) continue
    const y0 = 444 - 365 * random(id + 21)
    const y = y0 - (52 + 138 * random(id + 9)) * age - 102 * age * age
    if (y < -10) continue
    const x =
      channel(y, t, side, pattern) + (random(id + 11) - 0.5) * (52 + 210 * age) + 17 * sin(7 * age + i)
    const r = (1.4 + 5.8 * random(id + 7) ** 3) * clamp(age * 16) * (1 + 0.5 * age)
    draw(x + salt * pane, y, r, 0.13, clamp((1.17 - age) * 2.4), 1 + 0.08 * sin(age * 12 + i))
  }
}

// Lines travel together, peel away in the eddy, then rejoin downstream.
function ribbons(g: Brush, f: Current, side: number) {
  const { time: t, dye, win, heat, shock, pulse, pattern } = f
  const hue = side > 0 ? '#089bff' : '#ac40ff'
  const main = side > 0 ? '#47faff' : '#ff68dc'
  const force = win * 0.81 + heat * 0.18
  const base = 1 - 0.71 * win - 0.31 * heat
  const warm = heat > 0.01 ? '#ff9b06' : dye
  const point = (y: number, n: number, lane: number) => {
    const p = y * 0.013 + t * 1.36
    const x =
      channel(y, t, side, pattern) +
      lane * 58 +
      sin(p + n * 0.09) * 23 +
      n * (2.5 + 3 * sin(p * 0.62 + t + lane))
    const dx = x - 210 - 53 * sin(t * 1.1),
      dy = y - 212 - 59 * cos(t + lane * 0.22)
    const a =
      side * (0.42 + 0.41 * win + 2.55 * heat + (pattern === 1 ? 0.7 : 0)) * exp(-(dx * dx + dy * dy) / 14100)
    return [x + dx * (cos(a) - 1) - dy * sin(a), y + dx * sin(a) + dy * (cos(a) - 1)] as const
  }
  g.save()
  g.globalCompositeOperation = 'lighter'
  g.lineJoin = 'round'
  for (let lane = -1; lane <= 1; lane++) {
    const ink = lane === 0 ? main : hue
    const path = new Path2D()
    for (let n = -4; n <= 4; n++) {
      const line = new Path2D()
      for (let j = 0; j <= 48; j++) {
        const [x, y] = point(j * 12 - 60, n, lane)
        if (!j) line.moveTo(x, y)
        else line.lineTo(x, y)
      }
      const shade = g.createLinearGradient(0, 0, 0, depth)
      shade.addColorStop(0, ink + '16')
      shade.addColorStop(
        0.4 + 0.26 * sin(t * 1.55 + lane + n * 0.04),
        win && (lane === 0 || n % 2 === 0) ? dye : ink,
      )
      shade.addColorStop(1, ink + '28')
      g.strokeStyle = shade
      g.lineWidth = n === 0 ? 3.4 : 1.55
      g.globalAlpha = (n === 0 ? 0.49 : 0.158) * (0.55 + 0.27 * pulse) * (0.95 - 0.32 * heat)
      g.stroke(line)
      if (n === 0) path.addPath(line)
    }
    g.strokeStyle = ink
    for (const [width, opacity] of [
      [98, 0.037],
      [46, 0.05],
      [15, 0.078],
    ]) {
      g.lineWidth = width
      g.globalAlpha = opacity * base
      g.stroke(path)
    }
    if (win) {
      for (const [width, opacity] of [
        [96, 0.067],
        [42, 0.112],
        [14, 0.145],
        [2, 0.41],
      ]) {
        g.strokeStyle = width > 14 ? warm : dye
        g.lineWidth = width
        g.globalAlpha = clamp(opacity * force * (1 + 0.4 * pulse + 0.13 * shock))
        g.stroke(path)
      }
    }
  }
  g.restore()
}

// One shared light field: direct compositing for Light, source texture
// for the higher resolution fluid and refractive glass in Rich.
export function makeCurrent() {
  const g = surface(pane * 2, depth)
  let flow = bubbleFlow(0),
    last = -1,
    previous = -1,
    horizontal = false,
    painted = -1,
    paintedPower = -1
  const bubbles = Array.from({ length: 220 }, (_, i) => [
    random(i * 17 + 2),
    random(i + 3),
    random(i * 5 + 19),
    random(i * 13 + 1),
  ])
  return (f: Current, output: Orb, light: boolean, gpu = false) => {
    // The phone samples a wide central strip of each pane. Route the streams
    // around the reels in opposite directions, keeping the lenses circular.
    const draw: Orb = f.horizontal
      ? (x, y, r, hue, alpha, squash) => {
          const lower = x >= pane
          const dx = x - (lower ? 1.5 : 0.5) * pane
          const along = ((lower ? y : depth - y) * pane) / depth
          const fade = clamp(Math.min(along, pane - along) / Math.max(6, r * 0.5))
          if (fade > 0)
            output((lower ? pane : 0) + along, depth / 2 + dx * 0.29, r * 0.51, hue, alpha * fade, 1 / squash)
        }
      : output
    const { time: t, pattern, heat, shock, pulse, win } = f
    if (t < last || pattern !== previous || f.horizontal !== horizontal) {
      horizontal = f.horizontal
      flow = bubbleFlow(pattern)
      painted = -1
    }
    previous = pattern
    last = t
    // Light reuses only the slow background between frames. Bubble physics,
    // reel glow and the entire electric burst keep the game's cadence.
    if (!light || t - painted >= 0.032 || win !== paintedPower || heat > 0.01 || shock > 0.01) {
      painted = t
      paintedPower = win
      for (let j = 0; j < 2; j++) {
        const side = j ? -1 : 1
        g.save()
        g.translate(j * pane, 0)
        g.beginPath()
        g.rect(0, 0, pane, depth)
        g.clip()
        const bg = g.createLinearGradient(0, 0, pane, depth)
        bg.addColorStop(0, j ? '#180932' : '#021331')
        bg.addColorStop(0.52, '#03051a')
        bg.addColorStop(1, j ? '#11042b' : '#080a2c')
        g.fillStyle = bg
        g.fillRect(0, 0, pane, depth)
        if (win) {
          const glow = g.createRadialGradient(210, 240, 10, 210, 220, 255)
          glow.addColorStop(0, heat > 0.01 ? '#ff8200' : f.dye)
          glow.addColorStop(1, f.dye + '00')
          g.globalAlpha = 0.16 * win + 0.09 * heat
          g.fillStyle = glow
          g.fillRect(0, 0, pane, depth)
          g.globalAlpha = 1
        }
        if (f.horizontal) {
          g.transform(0, 0.29, (-side * pane) / depth, 0, j ? 0 : pane, depth / 2 - pane * 0.145)
        }
        ribbons(g, f, side)
        discharge(g, f, side, j, draw)
        g.restore()
      }
    }
    // Keep the forked lightning texture, but let the shared solver own the bubbles.
    if (gpu) return g.canvas
    for (const [a, b, c, d] of bubbles) {
      const age = (b + (0.1 + 0.22 * c) * t) % 1
      const j = a < 0.5 ? 0 : 1,
        side = j ? -1 : 1
      const y = pattern === 2 ? age * 500 - 24 : 476 - age * 500
      const x = j * pane + channel(y, t, side, pattern) + (a * 2 - j - 0.5) * 410
      if (x < j * pane || x > (j + 1) * pane) continue
      draw(x, y, (1.05 + 9 * d ** 6) * (0.85 + 0.2 * pulse), 0.58 + 0.18 * j, 0.69 * sin(age * Math.PI), 1)
    }
    flow(
      t,
      win,
      pulse,
      (x, y, r, hue, alpha, squash) => {
        const j = x > 931 ? 1 : 0,
          dx = x - (j ? 1624 : 231)
        draw(
          j * pane + 210 + dx,
          226 + y - 382,
          r * (0.83 + 0.18 * win),
          hue,
          0.83 * alpha * clamp((220 - Math.abs(dx)) / 38),
          squash,
        )
      },
      heat,
      shock,
    )
    return g.canvas
  }
}
