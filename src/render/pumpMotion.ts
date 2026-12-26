import type { Brush } from './panelArt'

import type { PumpPlan } from '../fx/pumpPlan'
import type { LegendaryPlan } from '../fx/challenge'
const { cos, sin, exp, PI, round, max, min, abs } = Math
const W = 1862,
  H = 846,
  TAU = 2 * PI
const clamp = (x: number) => max(0, min(1, x))
const ramp = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const bell = (x: number) => exp(-x * x)
const reelX = [547, 679, 810, 938, 1067, 1195, 1321]
// Simulate large bubbles at a fixed timestep so seeks and video frames agree.
// Coordinates are relative to each side screen. Down is positive.
export function bubblePath(seq: PumpPlan | LegendaryPlan, specs: number[][]) {
  const dt = 1 / 90,
    frames: number[][][] = []
  const pool = Array.from({ length: 28 }, (_, i) => {
    const [a, b, c, d, e] = specs[i + 42]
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
  const orbit = 'stops' in seq
  const hits = orbit ? seq.stops : seq.hits.flat()
  for (let n = -90; n <= Math.ceil((seq.duration - seq.cue + 0.1) / dt); n++) {
    const t = n * dt,
      now = t + seq.cue,
      progress = ramp(t / (seq.finish - seq.cue))
    const hold = bell((now - seq.finish + 0.38) / 0.235)
    const push = bell((now - seq.finish - 0.11) / 0.17)
    const pulse = hits.reduce((a, h) => a + 0.24 * bell((now - h - 0.08) / 0.14), 0)
    const speed = (0.8 + 0.28 * progress + pulse) * (1 - 0.83 * hold) + 1.4 * push
    for (const p of pool) {
      const { y, r, phase } = p
      const drift = sin(2.9 * t + phase + y * 0.012)
      let vx = 97 * drift + 59 * cos(y * 0.026 + t * 3),
        vy = -105 - 2.65 * r
      if (orbit) {
        const sign = p.side ? -1 : 1
        const d = Math.hypot(p.x, y) || 1
        const pull = ((d - 117 - 25 * sin(2 * t + phase)) * 3.45) / d
        vx = -sign * y * 1.83 - p.x * pull + 38 * drift
        vy = sign * p.x * 1.83 - y * pull - 24
      }
      const response = dt * (8.8 - r * 0.049)
      p.vx += (speed * vx - p.vx) * response
      p.vy += (speed * vy - p.vy) * response
      p.x += dt * p.vx
      p.y += dt * p.vy
      if (!orbit && p.y < -318) {
        p.y += 636
        p.x = 178 * cos(t * 5 + phase)
      }
      if (!orbit && abs(p.x) > 188) p.vx -= Math.sign(p.x) * (abs(p.x) - 188) * dt * 69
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
    if (n >= 0) frames.push(pool.map((p) => [p.x, p.y, p.squash]))
  }
  return function (time: number, drops: number[][], power: number) {
    const k = max(0, time / dt),
      idx = Math.floor(k),
      f = k - idx
    const p0 = frames[idx],
      p1 = frames[idx + 1]
    if (!p1) return
    pool.forEach((p, i) => {
      const [x, y, a] = p0[i],
        [xx, yy, b] = p1[i]
      if (abs(x - xx) > 400 || abs(y - yy) > 400) return
      const fade = 1 - ramp((max(abs(x), abs(y)) - 216) / 74)
      if (fade < 0.005) return
      drops.push([
        (p.side ? 1624 : 231) + x + (xx - x) * f,
        382 + y + (yy - y) * f,
        p.r * (0.82 + 0.24 * power),
        p.hue,
        0.96 * fade,
        a + (b - a) * f,
        -1,
      ])
    })
  }
}
function glow(ctx: Brush, x: number, y: number, r: number, color: string, strength: number) {
  if (strength < 0.001) return
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = clamp(strength)
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(0.52, color + '42')
  g.addColorStop(1, color + '00')
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
  ctx.restore()
}
function box(ctx: Brush, x: number, y: number, w: number, h: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}
function type(
  ctx: Brush,
  str: string,
  x: number,
  y: number,
  size: number,
  color: string | CanvasGradient = '#fff',
  stroke = 0,
) {
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'italic 900 ' + size + 'px Exo, sans-serif'
  ctx.lineJoin = 'round'
  if (stroke) {
    ctx.lineWidth = stroke
    ctx.strokeStyle = '#13082f'
    ctx.strokeText(str, x, y + 1)
  }
  ctx.fillStyle = color
  ctx.fillText(str, x, y)
  ctx.restore()
}
function title(
  context: Brush,
  str: string,
  x: number,
  y: number,
  size: number,
  gold: boolean,
  alpha: number,
) {
  const c = context
  c.save()
  c.globalAlpha = alpha
  c.shadowBlur = 22
  c.shadowColor = gold ? '#ff4a05' : '#0d81ff'
  const grad = c.createLinearGradient(0, y - size * 0.41, 0, y + size * 0.36)
  const stops = gold
    ? ['#ffffff', '#fffcc4', '#ffc92b', '#ff7806', '#ffed4e']
    : ['#ffffff', '#d7ffff', '#32fbff', '#118aff', '#78fffb']
  stops.forEach((v, i) => grad.addColorStop([0, 0.33, 0.51, 0.86, 1][i], v))
  type(c, str, x, y + 4, size, gold ? '#ae280a' : '#2737ae', 8)
  c.shadowBlur = 0
  type(c, str, x, y, size, grad, 3)
  c.restore()
}

export function pumpSeeds(specs: number[][], size = 1) {
  const initial = new Float32Array(28 * 8)
  for (let i = 0; i < 28; i++) {
    const [a, b, c, d] = specs[i + 42]
    const j = (i % 2) * 14 + Math.floor(i / 2)
    const r = (23 + 59 * c * c) * size
    initial.set([(i % 2 ? 1624 : 231) + (a - 0.5) * 420, 382 + (b - 0.5) * 480, 0, -105 - 2.65 * r], 4 * j)
    initial.set([r, d, 1, 1], 4 * (28 + j))
  }
  return initial
}
export function pumpMotion(seq: PumpPlan, gpu = false) {
  const reel = seq.wheel
  let seed = 9421 + seq.variant
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const specs = Array.from({ length: 2200 }, () => Array.from({ length: 7 }, random))
  const initial = pumpSeeds(specs)
  // The static seeds are uploaded once. Drift and the initial spray use
  // instance IDs on the GPU.
  const spray = new Float32Array(specs.slice(0, 1590).flat())
  const largeBubbles = gpu ? undefined : bubblePath(seq, specs)
  // Tier hits and the rise track share a beat grid ending at the bonus downbeat.
  const accents = new Map<number, number>()
  seq.hits.forEach((hits, row) => {
    for (const h of hits) accents.set(round((seq.finish - h) / seq.beat), row)
  })
  function pressureAt(t: number) {
    const progress = clamp((t - 2.52) / (seq.finish - 2.52))
    const beatsLeft = (seq.finish - t) / seq.beat
    const beat = max(0, Math.ceil(beatsLeft - 1e-6))
    const phase = clamp(beat - beatsLeft)
    const pulseRow = accents.get(beat) ?? -1
    const strength = beat === 0 ? 1.15 : pulseRow >= 0 ? 1 : 0.55
    const pulse = strength * ramp((t - 2.88) / 0.32) * ramp(phase / 0.09) * (1 - ramp((phase - 0.8) / 0.2))
    return { t, progress, phase, pulse, pulseRow }
  }
  function show(t: number) {
    const pressureBeat = pressureAt(t)
    const hitAge: number[] = [],
      stage: number[] = [],
      upcoming: number[] = [],
      levels: number[] = []
    seq.hits.forEach((hits, i) => {
      const step = hits.filter((h) => t >= h - 0.062).length
      const age = step ? t - hits[step - 1] : 20
      hitAge.push(age)
      stage.push(seq.rows[i].from + max(0, step - 1))
      upcoming.push(seq.rows[i].from + step)
      levels.push(seq.rows[i].from + hits.filter((h) => t >= h).length)
    })
    const pressure = seq.rows.map(
      (r, i) => r.from + seq.hits[i].reduce((v, h) => v + ramp((t - h + 0.08) / 0.37), 0),
    )
    const power = clamp(0.025 + 0.38 * pressureBeat.progress + (0.6 * max(...pressure)) / 5)
    while (hitAge.length < 3) {
      hitAge.push(20)
      stage.push(0)
      upcoming.push(0)
    }
    return { ...pressureBeat, power, levels, stage, upcoming, hitAge }
  }
  function particles(state: Pick<ReturnType<typeof show>, 't' | 'power' | 'hitAge'>, light: boolean) {
    const { t, power, hitAge } = state,
      u = t - seq.cue

    const tension = bell((t - seq.finish + 0.36) / 0.235)
    const drops: number[][] = []
    largeBubbles?.(u, drops, power)
    function orb(
      x: number,
      y: number,
      r: number,
      hue: number,
      alpha: number,
      squash = 1,
      row = -1,
      local = false,
    ) {
      if (row < 0 && !local) {
        r *= 1 - 0.28 * tension
        alpha *= 1 - 0.29 * tension
      }
      if (row < 0 && x > 466 && x < 1390)
        alpha *= 1 - 0.94 * ramp((y - 477) / 38) * (1 - ramp((y - 562) / 31))
      if (row < 0 && y - r < 154)
        alpha *=
          ramp((abs(x - 931) - 523 - r) / 138) *
          ramp((u - 0.83) / 0.22) *
          (1 - ramp((t - seq.drain + 0.19) / 0.17))
      if (alpha > 0.004 && r > 0.65 && x >= -r && x <= W + r && y >= -r && y <= H + r)
        drops.push([x, y, r, hue, alpha, squash, row])
    }
    for (let i = 0; i < 116; i++) {
      const [a, b, d, , , , z] = specs[1710 + i]
      const age = u - Math.floor(i / 2) * 0.87 - 0.46 * d - 0.37
      if (age <= 0 || age >= 1.38) continue
      const v = clamp(age)
      const x = 215 + 1392 * (i % 2) + 242 * (a - 0.5) + 56 * sin(v * 4 + t * 0.6 + i)
      const y = 713 - 467 * v + 121 * (b - 0.5)
      const radius = (37 + 54 * d) * (0.24 + 0.76 * v ** 2) * (0.73 + 0.44 * power)
      const hue = (i * 0.179 + 0.057 * t) % 1
      if (age < 1) orb(x, y, radius, hue, 0.96, 1 + 0.085 * sin(v * 8 + i))
      else {
        const p = (age - 1) / 0.38
        for (let n = 0; n < 24; n++) {
          const a = (n * TAU) / 24 + z,
            rr = radius * (1 + p * (0.69 + 0.22 * sin(n * 4)))
          orb(
            x + rr * cos(a),
            y + rr * sin(a) - 75 * p + 87 * p * p,
            2 + 6 * specs[n][2],
            hue + 0.051 * sin(n),
            1 - ramp(p),
          )
        }
        if (p < 0.21) orb(x, y, radius * (1 + p * 0.54), hue, 0.88 * (1 - ramp(p / 0.21)))
      }
    }
    drops.sort((a, b) => a[2] - b[2])
    // A larger final pressure release throws beads outwards in a single expanding front.
    const burst = (t - seq.finish) / 1.44
    if (burst > 0 && burst < 1) {
      for (let j = 0; j < (light ? 42 + seq.peak * 24 : 90 + seq.peak * 54); j++) {
        const [a, b, d, e, f] = specs[120 + j]
        const q = clamp((burst - 0.085 * f) / 0.86)
        if (q <= 0) continue
        const dist = 105 + q ** 0.71 * (570 + 480 * b)
        const theta = a * TAU
        const x = 931 + dist * cos(theta),
          y = 383 + 0.54 * dist * sin(theta) + 164 * q * q
        orb(x, y, 1 + 18 * d ** 3, 0.12 + e, 1 - ramp(q), 1 + 0.056 * sin(q * 9 + j))
      }
    }

    // Let the upgraded fruit answer the melody without replaying the tier impacts.
    let accent = 0
    if (t >= seq.finish && t < seq.drain) {
      for (const [at, strength] of seq.bonus.accents ?? [])
        accent = max(accent, strength * bell((t - seq.finish - at) / 0.085))
    }
    const carriers: number[][] = []
    for (let i = 0; i < seq.rows.length; i++) {
      const age = hitAge[i]
      const k = ramp((t - 2.12 - i * 0.014) / 0.95) * (1 - ramp((t - seq.drain + 0.32 - 0.048 * i) / 0.6))
      if (k <= 0) continue
      let x = reelX[reel] + (seq.centers[i] - reelX[reel]) * k + 8 * sin(PI * k) * (i - 1)
      let y =
        262 +
        110 * seq.rows[i].row +
        (381 + 8 * sin(3.2 * t + 1.8 * i) - 262 - 110 * seq.rows[i].row) * k -
        32 * sin(PI * k)
      const next = seq.hits[i].find((h) => h > t) ?? 99
      const r =
        56 +
        (48 + 16 * power - 14 * tension + 5 * accent) * k +
        k * (8 * bell((next - t - 0.11) / 0.12) + 2.36 * sin(4 * t + i) + 8 * bell((age - 0.08) / 0.094))
      if (age > 0 && age < 0.85) {
        const q = age / 0.85
        for (let n = 0; n < (light ? 14 + power * 30 : 30 + power * 64); n++) {
          const [a, b, d, e] = specs[1900 + n]
          const angle = TAU * a,
            rr = r + q ** 0.6 * (65 + 172 * b) * (0.7 + 0.5 * power)
          orb(
            x + rr * cos(angle),
            y + rr * sin(angle) + 134 * q * q - 61 * q,
            2 + d * 11,
            (i * 0.26 + 0.22 * e + power) % 1,
            1 - ramp(q),
            1,
            -1,
            true,
          )
        }
      }
      carriers.push([x, y, r, 0.17 + 0.29 * i, ramp(k / 0.075), 1 + 0.035 * sin(t * 6 + i) * k, i])
    }
    return new Float32Array(drops.concat(carriers).flat())
  }
  function score(
    context: Brush,
    panel: number,
    s: Pick<ReturnType<typeof show>, 't' | 'levels' | 'progress' | 'hitAge'>,
    portraitWidth?: number,
  ) {
    const { t, levels, progress, hitAge } = s
    const visible = ramp((t - 2.88) / 0.32) * (1 - ramp((t - seq.drain + 0.3) / 0.26))
    if (visible < 0.003) return
    const won = t >= seq.finish
    const c = context
    const crest = bell((t - seq.finish - 0.135) / 0.12)
    if (panel === 0) {
      const size = won ? 79 + 6 * crest : 80
      const fit = portraitWidth ? min(size, portraitWidth / (won ? 6.4 : 4.2)) : size
      title(c, won ? 'POWER UP!' : 'PUMP', 931, 80, fit, won, visible)
    }
    if (panel === 4) {
      const size = portraitWidth ? min(56, portraitWidth / (won ? 5 : 11)) : 60
      title(c, won ? 'REEL ' + (reel + 1) : min(99, round(progress * 100)) + '%', 931, 703, size, won, visible)
      c.save()
      c.globalAlpha = visible
      type(
        c,
        won ? (seq.saved ? 'UPGRADED · ' + seq.saved + ' JUICE SAVED' : 'UPGRADED') : 'PRESSURE',
        931,
        755,
        portraitWidth ? min(23, portraitWidth / (won ? 18 : 20)) : 23,
        'white',
        4,
      )
      c.restore()
    }
    if (panel !== 2) return
    for (let i = 0; i < seq.rows.length; i++) {
      const x = seq.centers[i]
      const k = ramp((t - 3.2) / 0.28) * (1 - ramp((t - seq.drain + 0.3) / 0.25))
      if (k < 0.005) continue
      const scale = bell((hitAge[i] - 0.1) / 0.12)
      const ink = seq.rows[i].color
      const level = levels[i]
      c.save()
      c.globalAlpha = k
      if (level === 5) glow(c, x, 532, 83, ink, 0.25 * k)
      type(
        c,
        level ? 'TIER ' + level : 'FRESH',
        x,
        529,
        (portraitWidth ? 36 : 27) + 7 * scale,
        level === 5 ? '#ffef87' : '#ffffff',
        4,
      )
      for (let n = 0; n < 5; n++) {
        c.shadowBlur = n < level ? 10 : 0
        c.shadowColor = ink
        box(c, x - 68 + 28 * n, 552, 24, 7, 3, n < level ? ink : '#ffffff36')
      }
      c.restore()
    }
  }
  return { show, particles, score, initial, spray, pressureAt }
}
