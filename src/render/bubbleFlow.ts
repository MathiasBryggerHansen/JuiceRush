import { random, TAU } from './panelArt'
const { abs, min, max, cos, sin, exp } = Math
export type Orb = (x: number, y: number, r: number, hue: number, alpha: number, squash: number) => void

// Large side-screen bubbles respond to the current and to each other.
// Cap the catch-up steps after a stall. A long pause cannot delay a reel.
export function bubbleFlow(pattern: number) {
  const dt = 1 / 90
  const pool = Array.from({ length: 28 }, (_, i) => {
    const [a, b, c, d, e] = Array.from({ length: 5 }, (_, j) => random(i * 47 + j + 4))
    return {
      x: (a - 0.5) * 420,
      y: (b - 0.5) * 480,
      vx: 0,
      vy: 0,
      r: 23 + 59 * c * c,
      side: i % 2,
      hue: d,
      phase: e * TAU,
      squash: 1,
      ds: 0,
    }
  })
  let last = -1
  return (time: number, power: number, pulse: number, draw: Orb, heat: number, shock: number) => {
    const speed = 0.83 + 0.36 * power + (0.23 + 0.41 * power) * pulse
    last = max(time - 0.055, last)
    for (; last < time; last += dt) {
      const t = last
      for (const p of pool) {
        const { x, y, r, phase, side } = p,
          sign = side ? -1 : 1
        const drift = sin(2.9 * t + phase + y * 0.012)
        let vx = 97 * drift + 59 * cos(y * 0.026 + t * 3),
          vy = -105 - 2.65 * r
        if (pattern === 1) {
          const d = Math.hypot(x, y) || 1,
            pull = (d - 117 - 25 * sin(2 * t + phase)) * 3.45
          vx = -sign * y * 1.83 - (x / d) * pull + 38 * drift
          vy = sign * x * 1.83 - (y / d) * pull - 24
        } else if (pattern === 2) {
          vy = 372 - 1.6 * r + 247 * cos(4.6 * t + 0.6 * sign) + 47 * drift
          vx = 66 * sin(4 * t + phase) - 0.26 * x
        } else if (pattern === 3) {
          vx = -316 - 150 * cos(4.15 * t + sign) - r
          vy = 124 * cos(x * 0.021 + 3.1 * t) + 49 * drift - 0.52 * y
        }
        // The discharge introduces a rotating updraft in the same column as the dye.
        const eddy = heat * exp(-(x * x + y * y) / 51000)
        vx = vx * 0.59 - sign * y * eddy * 4 + x * shock * 1.85
        vy = vy * 0.59 + sign * x * eddy * 4 - heat * 210
        const response = dt * (8.8 - r * 0.049)
        p.vx += (speed * vx - p.vx) * response
        p.vy += (speed * vy - p.vy) * response
        p.x += dt * p.vx
        p.y += dt * p.vy
        if (pattern !== 1) {
          if (pattern === 3) {
            if (p.x < -296) {
              p.x += 592
              p.y = 200 * sin(6 * t + phase)
            }
          } else {
            if (p.y < -318 || p.y > 318) {
              p.y += p.y < 0 ? 636 : -636
              p.x = 178 * cos(t * 5 + phase)
            }
            if (abs(p.x) > 188) p.vx -= Math.sign(p.x) * (abs(p.x) - 188) * dt * 69
          }
        }
        // Damped capillary rebound after contact or a change in flow.
        const target = 1 + 0.025 * sin(phase + 5 * t) + 0.00000032 * (p.vy * p.vy - p.vx * p.vx)
        p.ds += dt * (264 * (target - p.squash) - 9 * p.ds)
        p.squash = min(1.15, max(0.86, p.squash + p.ds * dt))
      }
      for (let i = 0; i < pool.length; i++)
        for (let j = i + 2; j < pool.length; j += 2) {
          const a = pool[i],
            b = pool[j],
            dx = b.x - a.x,
            dy = b.y - a.y
          const reach = (a.r + b.r) * 0.966,
            d2 = dx * dx + dy * dy
          if (d2 >= reach * reach) continue
          const d = Math.sqrt(d2) || 0.001,
            nx = dx / d,
            ny = dy / d
          const closing = max(0, (a.vx - b.vx) * nx + (a.vy - b.vy) * ny)
          const impulse = (reach - d) * 2.8 + closing * 0.76
          const ratio = (b.r * b.r) / (a.r * a.r + b.r * b.r)
          const stretch = (ny * ny - nx * nx) * min(0.97, closing * 0.005)
          a.vx -= nx * impulse * ratio
          a.vy -= ny * impulse * ratio
          b.vx += nx * impulse * (1 - ratio)
          b.vy += ny * impulse * (1 - ratio)
          a.ds += stretch * ratio
          b.ds += stretch * (1 - ratio)
        }
    }
    for (const p of pool) {
      const edge = max(abs(p.x), abs(p.y))
      draw(
        (p.side ? 1624 : 231) + p.x,
        382 + p.y,
        p.r * (0.82 + 0.19 * power + 0.09 * pulse),
        p.hue,
        0.96 * min(1, max(0, (283 - edge) / 70)),
        p.squash,
      )
    }
  }
}
