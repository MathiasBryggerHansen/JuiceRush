import { clamp, random } from './panelArt'
import type { Orb } from './bubbleFlow'
import { surface, type Current } from './current'
const { sin, cos, exp } = Math
function distribution(side: number, variant: number) {
  const bubbles = Array.from({ length: 72 }, (_, i) => {
    const key = i * 81 + side * 1231 + variant * 1777
    const rand = (n: number) => random(key + n)
    const z = rand(7),
      r =
        i < 5
          ? [46, 21, 32, 12, 16][i] * (0.82 + 0.31 * rand(6))
          : 1 + 10 * rand(2) ** 4 + (i === 5 ? 25 : i === 6 ? 13 : 0)
    const y =
      i === 5
        ? 554 + side * 111
        : i < 5
          ? [321, 403, 99, 480, 206][i] + side * (i % 2 ? 66 : -91)
          : 507 - 598 * rand(1)
    const x =
      i === 5 ? 188 : i < 5 ? [143, 252, 282, 179, 93][i] + side * (i % 2 ? 62 : -23) : 42 + 336 * rand(8)
    return { x, y, vx: 0, vy: -30 - r, z: i === 0 ? 0.89 : i === 5 ? 0.78 : z, r, seed: rand(3), w: 0, d: 0 }
  }).sort((a, b) => a.z - b.z)
  return bubbles
}

export function spinSeeds(variant: number) {
  const pool = [...distribution(0, variant), ...distribution(1, variant)]
  const data = new Float32Array(pool.length * 8)
  pool.forEach((b, i) => {
    data.set([b.x + (i >= 72 ? 420 : 0), b.y, b.vx, b.vy], i * 4)
    data.set([b.r, b.seed, b.z, 1], (pool.length + i) * 4)
  })
  return data
}
function school(side: number, variant: number) {
  const bubbles = distribution(side, variant)
  let tick = 0
  const dt = 1 / 120
  function step() {
    const u = ++tick * dt
    for (const b of bubbles) {
      const { x, y, z, seed, r } = b
      const phase = u * 1.35 + 0.47 * side
      const m =
        210 +
        (213 - y) * 0.74 +
        40 * sin(phase + y * 0.012) +
        23 * sin(u * 0.9 + y * 0.023 + side) -
        (side ? -10 : 10)
      const flow = exp(-(((x - m) / 88) ** 2))
      const stream = 20 + 38 * flow + 11 * sin(0.024 * x + u * 1.87 + seed * 3)
      const drift =
        4 + flow * (31 + 21 * cos(phase + y * 0.012)) + 15 * sin(y * 0.021 + u * 1.33 + side + z * 2)
      const slip = b.vy + stream,
        d = b.vx - drift
      // Upward buoyancy minus quadratic drag (effective inertia includes added water mass).
      const gravity = 249 * (0.65 + 0.54 * z),
        drag = gravity / (88 * r + 38)
      const lift = sin(u * (6.6 - r * 0.068) + seed * 31) * Math.min(1, r / 19) * 68
      b.vy += dt * (-gravity - drag * slip * Math.abs(slip))
      b.vx += dt * (lift - d * (2.45 + 5 / (1 + r)) + 0.4 * (m - x) * flow)
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.d += dt * (76 * ((0.015 + 0.00078 * r) * Math.min(1, r / 22) + lift * 0.00035 - b.w) - 4.5 * b.d)
      b.w += b.d * dt
      if (b.y < -65) {
        b.y = 524
        b.x = r > 16 ? 105 + 103 * random(tick + seed) : 52 + 310 * random(tick + seed)
        b.vy = -15
        b.vx = 0
      }
    }
    for (let i = 0; i < bubbles.length; i++) {
      const a = bubbles[i]
      for (let k = i + 1; k < bubbles.length; k++) {
        const b = bubbles[k],
          dx = b.x - a.x,
          dy = b.y - a.y,
          dz = (b.z - a.z) * 127
        const rr = a.r + b.r + 1
        if (dz > rr || Math.abs(dy) > rr || Math.abs(dx) > rr) continue
        const d = Math.hypot(dx, dy, dz)
        if (d >= rr) continue
        const q = Math.min(1, (rr - d) * 0.27) / Math.max(1, d)
        const f = (b.r * b.r) / (b.r * b.r + a.r * a.r)
        a.x -= dx * q * f
        a.y -= dy * q * f
        b.x += dx * q * (1 - f)
        b.y += dy * q * (1 - f)
      }
    }
  }
  return (t: number, draw: Orb) => {
    tick = Math.max(tick, Math.floor(t / dt) - 30)
    while (tick + 1 <= t / dt + 0.001) step()
    for (const b of bubbles) {
      const { r, x, y, z, seed } = b
      const h = clamp((x - 10) / 44) * clamp((410 - x) / 44)
      const alpha = h * (0.12 + 0.87 * z ** 1.25) * (0.89 + 0.1 * sin(t * 1.55 + seed * 38))
      if (alpha > 0.01) draw(side * 420 + x, y, r, seed, alpha, 1 + b.w)
    }
  }
}

export function makeSpinCurrent() {
  let pool: ReturnType<typeof school>[] = []
  let last = Infinity
  const g = surface(840, 452)
  return (f: Current, draw: Orb, light: boolean, gpu: boolean) => {
    const { time: t, pulse, win, dye } = f
    if (t < last) {
      pool = [school(0, f.pattern), school(1, f.pattern)]
    }
    last = t
    const boost = win / 0.28
    for (let j = 0; j < 2; j++) {
      pool[j](t, draw)
      if (gpu) continue
      g.save()
      g.translate(420 * j, 0)
      g.beginPath()
      g.rect(0, 0, 420, 452)
      g.clip()
      const s = j ? -1 : 1,
        phase = t * 1.35 + 0.47 * j
      const bg = g.createLinearGradient(0, 0, 420, 452)
      bg.addColorStop(0, j ? '#10011c' : '#021028')
      bg.addColorStop(0.56, '#020416')
      bg.addColorStop(1, j ? '#130723' : '#04102e')
      g.fillStyle = bg
      g.fillRect(0, 0, 420, 452)
      g.globalCompositeOperation = 'lighter'
      const hue = j ? '#cb1cff' : '#009dff',
        core = j ? '#ff7cec' : '#40eeff'
      const center = (y: number) =>
        210 + (213 - y) * 0.74 + 40 * sin(phase + y * 0.012) + 23 * sin(t * 0.9 + y * 0.023 + j) - s * 10
      for (let i = -11; i <= 11; i += light ? 3 : 1) {
        let path = new Path2D()
        for (let y = -60; y <= 516; y += light ? 9 : 4) {
          const u = y / 452
          const q = i * 0.14
          let x =
            center(y) +
            i * (3.7 + 2.55 * sin(phase * 1.1 + y * 0.018 + q)) +
            15 * sin(phase * 1.85 + u * 5 + q) +
            i * 0.8 * cos(u * 18 + phase)
          path.lineTo(x, y)
        }
        const p = 0.5 + 0.27 * sin(phase * 0.92 + i * 0.047)
        const gradient = g.createLinearGradient(0, 0, 0, 452)
        gradient.addColorStop(0, hue + '00')
        gradient.addColorStop(p * 0.65, hue + 'a2')
        gradient.addColorStop(p, i % 4 === 0 ? '#b9faff' : core)
        gradient.addColorStop(p + 0.19, hue + 'c8')
        gradient.addColorStop(1, hue + '03')
        g.strokeStyle = gradient
        for (const [w, a] of [
          [49, 0.023],
          [18, 0.047],
          [6, 0.077],
          [i % 5 === 0 ? 2.3 : 1.2, i % 5 === 0 ? 0.55 : 0.2],
        ]) {
          g.globalAlpha =
            a * (light ? 2.45 : 1) * (0.6 + 0.15 * pulse + 0.19 * boost) * (0.73 + 0.24 * cos(i * 2 + phase))
          g.lineWidth = w
          g.stroke(path)
        }
        if (boost > 0) {
          let pos = 1.38 - 1.76 * ((t * 0.53 + 0.21 * j) % 1)
          const grad = g.createLinearGradient(0, (pos - 0.35) * 452, 0, (pos + 0.35) * 452)
          grad.addColorStop(0, dye + '00')
          grad.addColorStop(0.5, dye)
          grad.addColorStop(1, dye + '00')
          g.strokeStyle = grad
          g.globalAlpha = boost * (0.071 + 0.04 * pulse)
          g.lineWidth = 7
          g.stroke(path)
        }
      }
      if (win) {
        const glow = g.createRadialGradient(j ? 10 : 410, 245, 0, j ? 10 : 410, 245, 320)
        glow.addColorStop(0, dye)
        glow.addColorStop(1, dye + '00')
        g.fillStyle = glow
        g.globalAlpha = (0.085 + 0.18 * pulse) * boost
        g.fillRect(0, 0, 420, 452)
      }
      g.restore()
    }
    return g.canvas
  }
}
