import { random as rand, TAU as tau } from '../panelArt'

type Point = [number, number]
export type Pane = { x: number; y: number; w: number; h: number; j: number }
type Shard = {
  P: Point[]
  x: number
  y: number
  p: Pane
  fx: number
  fy: number
  seed: number
  dx: number
  dy: number
}
export const impacts = [0.91, 1.06, 0.89, 1.1, 1.19]
const { sin, cos, hypot, abs, min, max } = Math
const mix = (a: number, b: number, t: number) => a + (b - a) * t

function mesh(p: Pane) {
  const { w, h, j, x, y } = p
  const fx = x + w * [0.58, 0.81, 0.479, 0.14, 0.67][j],
    fy = y + h * [0.72, 0.38, 0.55, 0.68, 0.38][j]
  const list: Shard[] = [],
    rng = () => rand(++serial + 3011 * j)
  let serial = 1
  const cross = ([X, Y]: Point, u: number, v: number) => X * u + Y * v
  // Both halves share the same break. Branches terminate at older cracks.
  function cut(P: Point[], u: number, v: number, b: number) {
    const A: Point[] = [],
      B: Point[] = []
    for (let i = 0; i < P.length; i++) {
      const a = P[i],
        c = P[(i + 1) % P.length],
        d = cross(a, u, v) - b,
        e = cross(c, u, v) - b
      if (d >= -1e-6) A.push(a)
      if (d <= 1e-6) B.push(a)
      if (d * e < 0 && abs(d) > 1e-6 && abs(e) > 1e-6) {
        const q: Point = [mix(a[0], c[0], d / (d - e)), mix(a[1], c[1], d / (d - e))]
        A.push(q)
        B.push(q)
      }
    }
    return [A, B]
  }
  function branch(P: Point[], depth: number) {
    if (P.length < 3) return
    const x0 = P.reduce((sum, a) => sum + a[0], 0) / P.length,
      y0 = P.reduce((sum, a) => sum + a[1], 0) / P.length
    let area = 0,
      L = 0,
      r = 0,
      s = 0
    for (const [i, a] of P.entries()) {
      const b = P[(i + 1) % P.length]
      area += a[0] * b[1] - a[1] * b[0]
      for (const z of P) {
        const l = hypot(a[0] - z[0], a[1] - z[1])
        if (l > L) {
          L = l
          r = (a[0] - z[0]) / l
          s = (a[1] - z[1]) / l
        }
      }
    }
    area = abs(area) * 0.5
    if (area < 2) return
    const d = hypot(x0 - fx, y0 - fy),
      close = min(1, d / 155)
    const size = (428 + close * close * 8990) * (0.23 + rng() * 1.8)
    if (depth < 11 && (area > size || L > 152 + close * 121)) {
      const a = (rng() - 0.5) * 1.97,
        u = r * cos(a) - s * sin(a),
        v = s * cos(a) + r * sin(a)
      const dots = P.map((z) => cross(z, u, v))
      const b = mix(min(...dots), max(...dots), 0.2 + 0.6 * rng())
      for (const part of cut(P, u, v, b)) branch(part, depth + 1)
      return
    }
    list.push({
      P,
      x: x0,
      y: y0,
      p,
      fx,
      fy,
      seed: list.length + j * 700 + 37,
      dx: (x0 - fx) / w,
      dy: (y0 - fy) / h,
    })
  }
  const box: Point[] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ]
  const rays = j === 2 ? 13 : 6
  const angles = Array.from({ length: rays }, (_, i) => (tau * (i + rng() * 0.82)) / rays)
  for (let i = 0; i < rays; i++) {
    const a = angles[i],
      b = angles[(i + 1) % rays]
    let P = box
    for (const [u, v] of [
      [-sin(a), cos(a)],
      [sin(b), -cos(b)],
    ])
      P = cut(P, u, v, u * fx + v * fy)[0]
    branch(P, 0)
  }
  return list
}
function breakTime(f: Shard) {
  const { p, seed, x, y, fx, fy } = f
  return impacts[p.j] + min(0.34, hypot(x - fx, y - fy) * 0.00057) + 0.101 * rand(seed)
}
export function shardVertices(panes: Pane[]) {
  const data: number[] = []
  // Displace shared edges in pane coordinates so adjacent fragments fit before impact.
  function warp([x, y]: Point): Point {
    const f = (t: number, u: number) =>
      sin(t * 0.19 + sin(u * 0.09)) * 0.98 +
      0.47 * sin(0.74 * u + 0.33 * t) +
      0.26 * cos(0.81 * t - 1.6 * u) +
      1.55 * sin(0.05 * t + 0.027 * u)
    return [x + f(y, x), y + f(x, y)]
  }
  for (const f of panes.flatMap(mesh)) {
    const { P, x, y, p, dx, dy, fx, fy, seed } = f
    const release = breakTime(f)
    const add = (a: number, b: number, d: number) =>
      data.push(a - x, b - y, x, y, seed, release, dx, dy, d, fx, fy, p.j)
    for (let i = 0; i < P.length; i++) {
      const a = P[i],
        b = P[(i + 1) % P.length]
      const count = Math.ceil(hypot(a[0] - b[0], a[1] - b[1]) / 4)
      const at = (u: number) => warp([mix(a[0], b[0], u), mix(a[1], b[1], u)])
      let prev = at(0)
      for (let j = 1; j <= count; j++) {
        const q = at(j / count)
        const h =
          abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) /
          max(0.01, hypot(a[0] - b[0], a[1] - b[1]))
        add(x, y, h)
        add(...prev, 0)
        add(...q, 0)
        add(...prev, -1)
        add(...prev, -2)
        add(...q, -1)
        add(...q, -1)
        add(...prev, -2)
        add(...q, -2)
        prev = q
      }
    }
  }
  return new Float32Array(data)
}
