import type { LiquidPaint } from './liquidCue'
import { type PowerScene, powers } from '../fx/powerScene'
import { art, caption, clamp, flare, random, TAU, type Brush } from './panelArt'
import { lens } from './lightGlass'
import { foam } from './glassEdges'
import { colors } from './fruit'
import { liquid, pumpFruit, splash } from './upgradeFlow'
import atlas from '../assets/fruit-cutouts.webp'

const { sin, cos, PI, exp, min, max } = Math
const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t))
const peak = (t: number, x: number, width: number) => exp(-(((t - x) / width) ** 2))
const names = [
  'ZEST RUSH',
  'ORANGE CONCENTRATE',
  'FRUIT BASKET',
  'WILD CHERRY',
  'KIWI FLAVOR',
  'ROYAL FORTUNE',
]
const lenses = new Map<string, HTMLCanvasElement>()
type XY = { x: number; y: number }
type Frame = {
  g: Brush
  w: number
  h: number
  t: number
  u: number
  ink: string
  power: PowerScene
  n: number
  side: number
  force: number
}

export function preparePowerArt() {
  art(atlas)
  art('fortune-crown')
  art('fortune-jet')
}

function bubble(g: Brush, ink: string, x: number, y: number, r: number, stretch = 1, alpha = 1) {
  if (r < 0.6 || alpha <= 0) return
  let image = lenses.get(ink)
  if (!image) {
    image = lens(ink)
    lenses.set(ink, image)
  }
  g.save()
  g.globalAlpha *= clamp(alpha)
  g.drawImage(image, x - r * stretch, y - r / stretch, 2 * r * stretch, (2 * r) / stretch)
  g.restore()
}

// A tapered liquid strand with independently moving specular edges.
function strand(g: Brush, path: (s: number) => XY, radius: number, ink: string, alpha = 1, steps = 32) {
  if (alpha <= 0 || radius < 0.25) return
  const p = Array.from({ length: steps + 1 }, (_, i) => path(i / steps))
  const normal = p.map((_, i) => {
    const a = p[max(0, i - 1)],
      b = p[min(steps, i + 1)]
    const k = (radius * (0.03 + sin((PI * i) / steps) ** 0.7)) / (Math.hypot(b.x - a.x, b.y - a.y) || 1)
    return { x: (a.y - b.y) * k, y: (b.x - a.x) * k }
  })
  g.save()
  g.globalAlpha *= clamp(alpha)
  const edge = (i: number, d: number) => g.lineTo(p[i].x + normal[i].x * d, p[i].y + normal[i].y * d)
  for (const [a, b, color] of [
    [-1.6, 1.6, ink + '26'],
    [-1, 1, ink + 'b9'],
    [-0.93, -0.65, '#ffffff8c'],
    [0.35, 0.54, '#ffffffd9'],
  ] as const) {
    g.beginPath()
    for (let i = 0; i <= steps; i++) edge(i, a)
    for (let i = steps; i >= 0; i--) edge(i, b)
    g.closePath()
    g.fillStyle = color
    g.fill()
  }
  g.restore()
}

function glimmer(g: Brush, x: number, y: number, r: number, ink: string) {
  if (r < 1) return
  flare(g, x, y, r * 1.6, ink, 0.86)
  g.fillStyle = '#fffee6'
  g.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (TAU * i) / 8,
      d = r * (i % 2 ? 0.11 : i % 4 ? 0.87 : 1)
    g.lineTo(x + cos(a) * d, y + sin(a) * d)
  }
  g.fill()
}

// Branches keep their geometry until the next return stroke.
function bolt(g: Brush, start: XY, end: XY, u: number, seed: number, glow: number, branch = true) {
  if (glow < 0.025) return
  const path = new Path2D()
  path.moveTo(start.x, start.y)
  for (let i = 1; i <= 27; i++) {
    const v = i / 27
    const x = start.x + (end.x - start.x) * v + (random(seed + i) - 0.5) * u * 0.2 * sin(v * PI)
    const y = start.y + (end.y - start.y) * v + (random(seed + 89 + i) - 0.5) * u * 0.17 * sin(v * PI)
    path.lineTo(x, y)
    if (branch && i % 8 === 0)
      bolt(
        g,
        { x, y },
        { x: x + (random(seed + i * 6) - 0.5) * u * 0.7, y: y + 0.15 * u },
        u * 0.32,
        seed + i,
        glow * 0.84,
        false,
      )
  }
  g.save()
  g.lineJoin = 'round'
  g.globalCompositeOperation = 'lighter'
  for (const [thick, opacity, color] of [
    [0.13, 0.14, '#ffb100'],
    [0.047, 0.72, '#ffda12'],
    [0.012, 1, '#ffffea'],
  ] as const) {
    g.lineWidth = max(0.7, thick * u)
    g.globalAlpha = opacity * glow
    g.strokeStyle = color
    g.stroke(path)
  }
  g.restore()
}

function zest({ g, w, h, t, u, ink, side, n, force }: Frame) {
  const x = w * (0.5 + 0.19 * sin(7 * t + side)),
    y = h * (0.68 - 0.24 * sin(t * PI))
  // Corkscrew: the upper rim widens as pressure rises, the foot stays fixed.
  for (let i = 0; i < 6; i++) {
    strand(
      g,
      (s) => {
        const v = s + 0.018 * sin(19 * s - 12 * t + i),
          a = side * (11 * v - 21 * t + i * 1.04)
        return {
          x: x + u * (0.07 + 0.42 * v) * cos(a) * (0.6 + 0.42 * force) + u * 0.14 * sin(6 * v + 7 * t),
          y: h * (1.09 - v * 1.27) + sin(a) * u * 0.077,
        }
      },
      u * (i % 2 ? 0.018 : 0.049),
      i % 2 ? '#fff67a' : '#ffa012',
      0.72,
      54,
    )
  }
  for (let i = 0; i < n * 2; i++) {
    const v = (random(i) + t * (0.9 + random(i + 18) * 1.5)) % 1
    const a = side * (v * 7 - t * 18 + random(i + 76) * TAU)
    bubble(
      g,
      ink,
      x + u * (0.14 + 0.43 * v) * sin(a),
      h * (1.05 - v * 1.12),
      u * (0.01 + 0.059 * random(i + 62) ** 3),
      1 + 0.12 * cos(a),
      0.9,
    )
  }
  const seed = Math.floor(t * 14)
  for (const [i, hit] of [0.29, 0.51, 0.73].entries()) {
    const glow = peak(t, hit, 0.066)
    bolt(g, { x: i % 2 ? w : 0, y: 0 }, { x, y }, u, seed * 33, glow)
    bolt(g, { x, y }, { x: w * (0.5 + 0.38 * cos(i * 3)), y: h }, u, seed * 81, glow)
    flare(g, x, y, u * 0.9, ink, glow * 0.88)
    splash(g, ink, x, y, u * 0.84, (t - hit) * 4, i * 7)
  }
}

function concentrate({ g, w, h, t, u, ink, n, side }: Frame) {
  const x = w * 0.5,
    y = h * 0.5
  const crush = smooth(t / 0.53),
    blast = smooth((t - 0.52) / 0.29)
  const core = u * (0.37 - 0.24 * crush + 0.16 * peak(t, 0.55, 0.038))
  if (t < 0.61) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 1.5 * crush
      strand(
        g,
        (s) => {
          const angle = a + side * s * s * (1 + crush)
          const r = u * (0.13 + (1 - s) * (0.91 - 0.78 * crush))
          const span = w > h ? 1 + ((0.48 * w) / h - 1) * (1 - crush) : 1
          return { x: x + span * r * cos(angle), y: y + r * sin(angle) * (w > h ? 0.73 : h / w) }
        },
        u * 0.036,
        i % 3 ? ink : '#ffdd58',
        1 - blast,
        22,
      )
    }
    for (let i = 0; i < n; i++) {
      const a = i * 2.39 + crush * 1.9
      const r = (0.18 + random(i)) * (1 - crush)
      bubble(g, ink, x + r * w * cos(a), y + r * h * sin(a), u * (0.015 + 0.05 * random(i + 25)))
    }
  }
  flare(g, x, y, core * 2.8, ink, 0.5 + crush * 0.48)
  if (t < 0.62) {
    pumpFruit(g, 1, x, y, core * 1.9, t * 8)
    bubble(g, '#ffdb6a', x, y, core * 1.15, 1 + 0.11 * sin(t * 37))
  }
  if (blast > 0) {
    for (let i = 0; i < 7; i++) {
      const spread = (i - 3) / 3
      strand(
        g,
        (s) => ({
          x: x + side * w * blast * (0.78 * s - 0.14),
          y: y + h * spread * blast * s * 0.61 + 0.03 * u * sin(s * 11 + t * 16),
        }),
        u * (i === 3 ? 0.135 : 0.038) * (1 - 0.9 * smooth((t - 0.78) / 0.22)),
        i === 3 ? '#fff8a5' : ink,
      )
    }
    flare(g, x, y, u * 0.93, '#fff0ab', peak(t, 0.58, 0.066))
    splash(g, ink, x, y, u * 1.47, (t - 0.52) / 0.47, 11)
    for (let i = 0; i < n; i++) {
      const v = clamp((t - 0.55 - random(i) * 0.12) * 3.2)
      const dx = side * u * v * (random(i + 46) * 1.25)
      liquid(g, ink, 2, x + dx, y + dx * (random(i + 72) - 0.5) * 2, u * 0.12, side * 1.57, v * (1 - v) * 4)
    }
  }
}

// Fruit tumble inside a rising membrane, then keep their tangential velocity
// as gravity takes over. The contents come from the scored basket.
function basket({ g, w, h, t, u, ink, power, side }: Frame) {
  const rise = smooth(t / 0.56),
    age = max(0, t - 0.56)
  const x = w * (0.5 + 0.07 * sin(8 * t * side)),
    y = h * (1.26 - 0.78 * rise)
  const r = u * (0.27 + 0.19 * rise + 0.05 * peak(t, 0.55, 0.045))
  const squash = 1 + 0.08 * sin(17 * t) + 0.18 * peak(t, 0.55, 0.048)
  const fruits = power.contents
  if (!age) flare(g, x, y, r * 1.35, '#c053ff', 0.53)
  for (let i = 0; i < fruits.length; i++) {
    const a = (i * TAU) / fruits.length + side * (min(t, 0.56) * 3.1)
    const d = fruits.length === 1 ? 0 : r * (0.48 + 0.07 * sin(9 * t + i))
    const dx = d * cos(a) * squash,
      dy = (d * sin(a)) / squash
    const px = x + dx + age * u * (cos(a) * 2.1 - 0.48 * side * sin(a))
    const py = y + dy + age * h * (1.4 * sin(a) - 1.38 + 5.4 * age)
    const f = fruits[i]
    if (age > 0) {
      flare(g, px, py, u * 0.28, colors[f], 0.68)
      for (let j = 1; j <= 4; j++)
        bubble(
          g,
          colors[f],
          px - u * age * cos(a) * j * 0.17,
          py - h * age * (sin(a) + age * 5 - 1.5) * 0.11 * j,
          u * (0.042 - 0.007 * j),
        )
    }
    pumpFruit(g, f, px, py, r * (fruits.length > 3 ? 0.65 : 0.85) * (1 + age), t * 4 + i)
  }
  if (!age) {
    bubble(g, ink, x, y, r, squash)
    glimmer(g, x - 0.49 * r, y - 0.7 * r, r * 0.23, ink)
  } else {
    splash(g, ink, x, y, u * 1.8, age / 0.43, 12)
    flare(g, x, y, u * 0.83, '#ffcdff', peak(age, 0, 0.052))
  }
}

// Two counter-rotating currents braid, meet, and carry the copied pigment away.
function wild({ g, w, h, t, u, power, side, n }: Frame) {
  const ink = colors[power.target],
    cross = smooth((t - 0.41) / 0.16),
    pull = smooth(t / 0.51)
  for (const sign of [-1, 1]) {
    const red = sign === 1 ? '#ff205d' : '#fa0f9f'
    const path = (v: number) => {
      const s = (v - 0.5) * 2
      const a = s * 5 + 10 * t + side * 1.3
      const radius = 0.07 + 0.3 * (1 - pull) + 0.32 * s * s
      if (w > h) return { x: w * v, y: h * (0.5 + sign * radius * 0.68 * cos(a)) }
      return { x: w * 0.5 + u * radius * cos(a) * sign, y: h * (0.5 + s * 0.65) + sign * u * 0.13 * sin(a) }
    }
    strand(g, path, u * (0.039 + 0.059 * pull), cross > 0.5 ? ink : red, 0.93, 55)
    for (let i = 0; i < n; i++) {
      const s = (random(i + 100) + t * sign * 1.33 + 2) % 1
      const p = path(s)
      bubble(
        g,
        cross > 0.5 ? ink : red,
        p.x + u * 0.14 * (random(i) - 0.5),
        p.y,
        u * (0.012 + random(i + 3) ** 4 * 0.057),
      )
    }
    const y = h * (0.5 + sign * (w > h ? 0.14 : 0.46) * (1 - pull))
    if (cross < 1)
      pumpFruit(
        g,
        3,
        w * 0.5 + sign * (w > h ? w * 0.38 : u * 0.18) * (1 - pull),
        y,
        u * 0.43 * (1 - cross),
        t * 3,
      )
  }
  splash(g, ink, w / 2, h / 2, u * 1.37, (t - 0.48) * 2.2, 3)
  flare(g, w / 2, h / 2, u * 0.9, ink, peak(t, 0.53, 0.085))
  if (cross > 0) {
    const d = u * (0.57 + 0.18 * peak(t, 0.61, 0.09)) * cross
    bubble(g, ink, w / 2, h / 2, d * 0.6, 1 + 0.05 * sin(25 * t))
    pumpFruit(g, power.target, w / 2, h / 2, d, t * 3)
  }
}
// A vein only forks after its growing tip reaches the branch point.
function vein(g: Brush, a: XY, b: XY, t: number, r: number, ink: string, seed: number) {
  const v = smooth(t)
  if (!v) return
  const dx = b.x - a.x,
    dy = b.y - a.y
  function branch(s: number) {
    const bend = sin(PI * s) * (0.12 * sin(seed + s * 5) + 0.07 * sin(s * 9 + seed))
    return { x: a.x + dx * s + dy * bend, y: a.y + dy * s - dx * bend }
  }
  strand(g, (s) => branch(s * v), r, ink, 0.96, 20)
  for (const k of [0.31, 0.59]) {
    if (v <= k) continue
    for (const dir of [-1, 1]) {
      const root = branch(k)
      strand(
        g,
        (s) => {
          const f = s * min(0.24, v - k)
          return { x: root.x + f * (dx * 0.7 + dy * dir), y: root.y + f * (dy * 0.7 - dx * dir) }
        },
        r * 0.52,
        ink,
        0.75,
        7,
      )
    }
  }
  const p = branch(v)
  bubble(g, ink, p.x, p.y, r * 3.1)
}

function flavor({ g, w, h, t, u, power, ink, side }: Frame) {
  const center = { x: w * 0.5, y: h * 0.5 }
  const fruits = power.cells
  const count = min(9, fruits.length)
  for (let i = 0; i < count; i++) {
    const a = ((TAU * i) / count) * side + 0.14 * side
    const f = fruits[i].fruit
    const p =
      w > h
        ? { x: w * (0.5 + 0.409 * cos(a)), y: h * (0.5 + 0.308 * sin(a)) }
        : { x: w * (0.5 + 0.365 * cos(a)), y: h * (0.5 + 0.378 * sin(a)) }
    const phase = t - 0.035 * (i % 4)
    vein(g, center, p, (phase - 0.08) * 2.65, u * 0.023, ink, i + side)
    if (phase > 0.45) {
      const size = 0.16 + 0.095 * peak(phase, 0.53, 0.085)
      flare(g, p.x, p.y, u * size, colors[f], 0.86)
      pumpFruit(g, f, p.x, p.y, u * size, t * 1.6)
      const v = smooth((phase - 0.48) / 0.4)
      strand(
        g,
        (s) => ({ x: p.x + u * s * v * (0.4 * cos(a) + 0.11 * sin(s * 4 + i)), y: p.y - v * h * s * 0.92 }),
        u * 0.035,
        colors[f],
        sin(v * PI),
      )
    }
  }
  const radius = u * (0.32 + 0.08 * cos(4 * PI * t)) * (0.36 + smooth(t * 4) * 0.64)
  flare(g, center.x, center.y, radius, ink, 0.82)
  pumpFruit(g, 4, center.x, center.y, radius * 1.28, t * 3)
  for (let i = 0; i < 3; i++) {
    const wave = clamp((t - 0.14 * i) * 1.6)
    bubble(g, ink, center.x, center.y, u * wave * 0.76, 1 + 0.07 * sin(8 * t + i), 0.63 * sin(PI * wave))
  }
}

// The blueberry is the source. Its neighbour keeps its own colour, shape and
// payline. Negative local time is the lemon pickup, 1 is the payout downbeat.
function fortuneClock({ power, t }: Frame) {
  const cue = power.fortune!
  const p = (t - cue.entry) / (cue.impact - cue.entry)
  const level = power.tier >= 5 ? 3 : power.tier >= 3 ? 2 : 1
  const charge = smooth(p / 0.35)
  const release = smooth((p - 0.89) / 0.13)
  const boltAge = (p + 0.05) * [0, 2, 4, 8][level]
  const electrical = cue.zest ? peak(boltAge, Math.round(boltAge), 0.14) : 0
  return {
    p,
    level,
    charge,
    release,
    electrical,
    fruit: colors[power.target],
    blue: '#3ecbff',
    gold: '#ffd369',
  }
}

function crown(g: Brush, x: number, y: number, width: number, fruit: string, phase: number) {
  const img = art('fortune-crown')
  if (!img.naturalWidth || width < 1) return
  const h = (width * img.height) / img.width
  g.save()
  g.translate(x, y)
  const rise = smooth((phase - 0.4) / 0.26)
  // The diadem emerges through a moving liquid surface, tip first.
  g.beginPath()
  g.moveTo(-width / 2, -h)
  for (let i = 0; i <= 44; i++) {
    const v = i / 44
    g.lineTo(width * (v - 0.5), h * (-0.59 + rise * 1.22 + 0.062 * sin(v * 13 + phase * 24)))
  }
  g.lineTo(width / 2, -h)
  g.clip()
  g.drawImage(img, -width / 2, -h / 2, width, h)
  const dy = h * 0.18
  // Colour the centre stone only, keeping its specular facets.
  g.save()
  g.beginPath()
  g.moveTo(0, dy - h * 0.109)
  g.lineTo(0.055 * width, dy)
  g.lineTo(0, dy + 0.109 * h)
  g.lineTo(-0.055 * width, dy)
  g.closePath()
  g.globalCompositeOperation = 'multiply'
  g.fillStyle = fruit
  g.fill()
  g.restore()
  flare(g, 0, dy, width * 0.12, fruit, 0.65)
  for (const [a, b, c] of [
    [-0.29, 0.13, 0.61],
    [-0.216, -0.17, 0.69],
    [0, -0.303, 0.76],
    [0.215, -0.17, 0.79],
    [0.29, 0.13, 0.86],
    [0, 0.18, 0.93],
  ]) {
    glimmer(g, a * width, b * h, width * 0.115 * peak(phase, c, 0.052), '#fff3ac')
  }
  g.restore()
}

// A five-tipped crest is drawn from the waterline in the middle tier.
function crest(g: Brush, w: number, h: number, p: number, ink: string) {
  const lift = smooth((p - 0.37) / 0.26) * (1 - smooth((p - 0.74) / 0.19))
  if (!lift) return
  const edge = (s: number) => {
    const tip = (0.5 + 0.5 * cos(s * 8 * PI)) ** 3
    return { x: w * (0.11 + 0.78 * s), y: h * (0.68 - lift * (0.11 + 0.28 * tip + 0.11 * sin(s * PI))) }
  }
  const shade = g.createLinearGradient(0, 0.14 * h, 0, 0.72 * h)
  shade.addColorStop(0, '#86eaff')
  shade.addColorStop(0.59, '#2958ffe3')
  shade.addColorStop(1, '#18075400')
  g.beginPath()
  g.moveTo(0.11 * w, 0.8 * h)
  for (let i = 0; i <= 96; i++) {
    const a = edge(i / 96)
    g.lineTo(a.x, a.y)
  }
  g.lineTo(0.89 * w, 0.8 * h)
  g.fillStyle = shade
  g.fill()
  strand(g, edge, 0.018 * w, '#ffd582', lift, 96)
  for (let i = 0; i <= 4; i++) {
    const a = edge(i / 4)
    bubble(g, ink, a.x, a.y - 0.03 * h, lift * 0.048 * w)
    glimmer(g, a.x, a.y - 0.047 * h, 0.095 * w * lift * peak(p, 0.52 + i * 0.055, 0.08), ink)
  }
}

// On portrait phones the two screens run across the cabinet. A moving
// twist leads the bolt and carries the droplets into Royal's returning tide.
function crossCurrent(frame: Frame) {
  const { g, w, h, power, ink, t, side, n } = frame
  const cue = power.fortune
  const royal = cue && fortuneClock(frame)
  const p = royal?.p ?? -1
  const level = royal?.level ?? 0
  const charge = royal?.charge ?? 0
  const release = royal?.release ?? 0
  const z = cue ? t / (cue.entry + 0.16) : t
  const energized = !cue || cue.zest
  const focus = smooth((p - 0.38) / 0.32) * (1 - release)
  const tide = charge * (1 - release)
  const clock = t * (level + 1.4)
  const at = (s: number) => w * (side > 0 ? s : 1 - s)
  const front = 0.12 + 0.76 * smooth(z)
  const arc = (s: number, i: number) => {
    const spin = s * 12 - clock * 7 + i * 1.26
    const radius = 0.11 + 0.18 * peak(s, front, 0.22) + tide * 0.105
    return { x: at(s), y: h * (0.5 + radius * sin(spin) + 0.125 * cos(s * 7 - clock * 4)) }
  }
  for (let i = 0; i < 5; i++) {
    const color = i % 2 ? ink : tide > 0.12 ? (i === 2 ? '#ffdc6b' : '#368cff') : '#ff9e14'
    strand(g, (s) => arc(s, i), h * (i === 2 ? 0.068 : 0.024), color, 0.78 - focus * 0.34, 64)
  }
  for (let i = 0; i < n * 2; i++) {
    const s = (random(i) + clock * (0.31 + random(i + 51) * 0.35)) % 1
    const q = arc(s, i % 5)
    const r = h * (0.011 + 0.082 * random(i + 32) ** 4)
    const y = q.y + h * (random(i + 1) - 0.5) * 0.48 - r * s
    bubble(g, i % 3 && tide > 0.13 ? '#6cbfff' : ink, q.x, y, r, 1 + 0.04 * cos(13 * s), sin(PI * s))
  }
  if (energized) {
    const shock = peak(z, 0.24, 0.088) + peak(z, 0.52, 0.088) + peak(z, 0.78, 0.09)
    const flash = max(shock, (royal?.electrical ?? 0) * 0.63)
    const node = arc(p > 0 ? 0.5 : front, 0)
    const seed = Math.floor(clock * 10)
    bolt(g, { x: 0, y: h * 0.7 }, node, h, seed, flash)
    bolt(g, node, { x: w, y: h * 0.3 }, h, seed + 41, flash)
    flare(g, node.x, node.y, h * 0.65, ink, flash * 0.74)
  }
  if (!royal || p < 0) return
  const cx = w / 2,
    cy = h / 2
  if (level > 1) {
    const jet = art('fortune-jet')
    for (const dir of [-1, 1]) {
      const advance = smooth((p - (dir + 1) * 0.032) / 0.47)
      g.save()
      g.globalAlpha = (1 - release) * advance
      g.translate(cx + w * dir * (0.52 - 0.27 * advance + 0.02 * sin(11 * p)), cy)
      g.rotate(-dir * (1.2 - 0.55 * focus + 0.11 * sin(10 * p)))
      g.scale(-dir, 1)
      if (jet.naturalWidth) g.drawImage(jet, -h * 0.55, -h * 0.82, h * 1.1, h * 1.64)
      g.restore()
    }
  }
  if (level === 2 && side > 0) crest(g, w, h, p, ink)
  const crowned = level === 3 && side > 0
  const x = cx + side * w * (0.32 * (1 - charge) + 0.08 * sin(p * TAU) * (1 - focus))
  const y = cy + h * 0.08 * sin(p * TAU)
  for (let i = 0; i < 3; i++) {
    const a = clamp((p - 0.13 * i) * 1.36)
    bubble(g, i % 2 ? ink : royal.blue, x, y, h * (0.19 + a * 0.67), 1, sin(a * PI))
  }
  const cover = crowned ? smooth((p - 0.4) / 0.18) : 0
  if (cover < 1) {
    const r = h * (0.46 + 0.17 * charge + 0.08 * release) * (1 - cover)
    g.save()
    g.globalAlpha = smooth(p * 8)
    flare(g, x, y, r, ink, 0.56)
    pumpFruit(g, power.target, x, y, r, clock)
    bubble(g, release ? ink : royal.blue, x, y, r * 0.64)
    g.restore()
  }
  if (cover) {
    flare(g, cx, cy, h * 0.61, royal.gold, 0.52 * focus)
    g.save()
    g.globalAlpha = 1 - release
    crown(g, cx, cy + h * (0.17 * (1 - focus) + 0.032 * sin(10 * p)), h * (1.02 + 0.15 * focus), ink, p)
    g.restore()
  }
  if (release) splash(g, ink, cx, cy, h * 1.8, release, side + 3)
}

function royal(frame: Frame) {
  const { g, w, h, u, side, n, power, t } = frame
  const { p, level, charge, release, fruit, blue, electrical, gold } = fortuneClock(frame)
  const ascend = level >= 2,
    imperial = level === 3
  const spin = p * (imperial ? 2.5 : 1)
  const cx = w * 0.5,
    cy = h * 0.49
  // Let the yellow tornado wind down inside the rising blue current.
  if (power.fortune!.zest && p < 0.45) {
    g.save()
    g.globalAlpha = 1 - smooth(p / 0.45)
    zest({ ...frame, ink: fruit, t: t / (power.fortune!.entry + 0.29) })
    g.restore()
  }
  if (p < 0) return
  const tide = charge * (1 - release)
  const focus = imperial ? smooth((p - 0.42) / 0.24) * (1 - release) : 0
  const shade = g.createLinearGradient(0, 0, 0, h)
  shade.addColorStop(0, '#10055500')
  shade.addColorStop(0.57, '#102ac6a0')
  shade.addColorStop(1, '#040c42')
  g.save()
  g.globalAlpha = tide
  g.fillStyle = shade
  g.fillRect(0, 0, w, h)
  for (let j = 0; j < 6; j++) {
    const x = w * (0.5 + 0.61 * sin(j * 13 + spin * 1.7))
    const col = g.createLinearGradient(x, 0, x - w * 0.4, h)
    col.addColorStop(0, j % 2 ? '#71faff5c' : fruit + '52')
    col.addColorStop(1, '#2362ff00')
    g.fillStyle = col
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x + 0.038 * w, 0)
    g.lineTo(x - w * 0.32, h)
    g.lineTo(x - w * 0.59, h)
    g.fill()
  }
  g.restore()
  if (ascend) {
    const jet = art('fortune-jet')
    for (const dir of [-1, 1]) {
      const up = smooth((p - 0.045 * (dir + 1)) / 0.45)
      g.save()
      g.globalAlpha = clamp(up * 1.6) * (1 - release) * (0.93 - 0.4 * focus)
      g.translate(cx + u * dir * (0.21 + 0.068 * cos(6 * spin + dir)), h * (1.02 - up * 0.54))
      g.rotate(dir * (0.4 - 0.26 * up + 0.15 * sin(spin * 4)))
      g.scale(-dir, 1)
      if (jet.naturalWidth) g.drawImage(jet, -0.36 * h, -0.54 * h, 0.72 * h, 1.08 * h)
      g.restore()
      // Colour flows in a second strand, twisting around the sapphire.
      strand(
        g,
        (s) => {
          const a = s * 9 + side * spin * 5 + dir
          return { x: cx + dir * u * (0.25 + 0.17 * cos(a)), y: h * (1.1 - s * up * 1.2) + u * 0.08 * sin(a) }
        },
        u * 0.022,
        fruit,
        up * (1 - release) * (0.85 - 0.6 * focus),
        42,
      )
    }
  }
  // Buoyant drops decelerate as the crown appears. Each keeps its own speed.
  for (let i = 0; i < n; i++) {
    const v = (random(i) + min(spin, 1.56) * (0.31 + random(i + 24) * 0.67) + max(0, spin - 1.56) * 0.08) % 1
    const a = random(i + 78) * TAU + spin * 1.7 + v * 6
    const x = cx + u * (0.21 + 0.31 * random(i + 48)) * sin(a)
    const y = h * (1.08 - 1.17 * v)
    const r = u * (0.008 + 0.051 * random(i + 11) ** 3)
    const ink = i % 4 ? blue : fruit
    bubble(g, ink, x, y, r, 1 + 0.06 * sin(a), charge * (1 - 0.65 * focus))
    if (i % 5 === 0 && ascend) glimmer(g, x, y, r * (0.8 + 0.7 * sin(a * 3)), gold)
  }
  // Ripple carries the fruit itself. Ascent sketches a crown in the current.
  // Only Coronation draws the complete gold and sapphire diadem.
  if (level === 2) crest(g, w, h, p, fruit)
  const fruitSize = u * (0.46 + 0.085 * sin(PI * clamp(p)) + 0.17 * release)
  const fy = cy + h * (0.12 * cos(p * PI) + 0.27 * focus + 0.12 * (level === 2 ? tide : 0))
  const fx = cx + side * u * 0.055 * sin(spin * 4) * (1 - focus)
  flare(g, fx, fy, fruitSize, fruit, 0.43 + 0.28 * release)
  if (level === 1) {
    for (let i = 0; i < 3; i++) {
      const v = clamp((p - 0.13 * i) * 1.31)
      bubble(g, i === 1 ? fruit : blue, fx, fy, u * (0.19 + v * 0.5), 1 + 0.09 * sin(v * 7), sin(v * PI))
    }
  }
  pumpFruit(g, power.target, fx, fy, fruitSize, t * 2)
  bubble(g, release ? fruit : blue, fx, fy, fruitSize * 0.62, 1 + 0.045 * cos(19 * t), 0.94)
  if (imperial && p > 0.4 && p < 1.04) {
    const y = h * (0.46 - 0.21 * smooth((p - 0.41) / 0.31) + 0.03 * sin(p * 10))
    flare(g, cx, y, u * 0.58, gold, focus * 0.42)
    crown(g, cx, y, u * 0.88 * (1 - 0.5 * release), fruit, p)
  }
  if (electrical > 0.05) {
    const seed = Math.floor(spin * 29)
    bolt(g, { x: side < 0 ? w : 0, y: h * 0.97 }, { x: fx, y: fy }, u * 0.77, seed, electrical)
    bolt(g, { x: fx, y: fy }, { x: w * 0.88, y: 0.05 * h }, u * 0.47, seed + 20, electrical * 0.75)
  }
  for (const dir of [-1, 1]) {
    const age = (p - (ascend ? 0.78 : 0.76) - 0.042 * dir) * 3.3
    splash(
      g,
      dir === side ? fruit : ascend ? gold : blue,
      cx + dir * 0.28 * u,
      h * 0.64,
      u * 1.08,
      age,
      dir * 8,
    )
  }
  flare(g, fx, fy, u * 0.96, fruit, peak(p, 1, 0.047) * 0.74)
}

function royalBoard(frame: Frame, point: (c: XYCell) => XY, u: number) {
  const { g, power } = frame
  const { p, level, blue, fruit, gold, electrical, release } = fortuneClock(frame)
  const source = point(power.origin)
  const path = power.cells.map(point)
  const near = max(0, min(path.length - 1, power.origin.wheel - power.cells[0].wheel))
  const reach = max(near, path.length - 1 - near)
  const root = path[near]
  // Both colours of an upward link wrap around the hovering crown.
  const side = root.x < source.x || source.x > frame.w - u ? -1 : 1
  const aroundCrown = (v: number) => root.y < source.y ? side * u * 0.43 * sin(PI * Math.sqrt(v)) : 0
  if (p >= 0) {
    const wave = smooth(p / 0.54)
    for (let i = 0; i < level; i++) {
      const v = clamp(1.7 * p - 0.19 * i)
      bubble(g, i === 1 ? fruit : blue, source.x, source.y, u * (0.37 + 1.22 * v), 1, 0.8 * sin(PI * v))
    }
    strand(
      g,
      (s) => {
        const v = wave * s
        return {
          x: source.x + (root.x - source.x) * v + (root.y < source.y ? aroundCrown(v) : u * 0.16 * sin(PI * v)),
          y: source.y + (root.y - source.y) * v,
        }
      },
      u * 0.056,
      blue,
      1 - release,
    )
  }
  for (const [i, dest] of path.entries()) {
    const distance = Math.abs(i - near) / reach
    const local = clamp((p - 0.13 - 0.29 * distance) * 3.15)
    const pop = 0.8 + 0.17 * distance
    if (i && electrical > 0.04) bolt(g, path[i - 1], dest, u, Math.floor(p * 57) + 91 * i, electrical)
    if (!local) continue
    const from = i === near ? source : path[i + Math.sign(near - i)]
    for (const dir of [-1, 1]) {
      strand(
        g,
        (s) => {
          const v = local * s,
            bend = dir * u * 0.15 * sin(PI * v) * sin(6 * v + 7 * p)
          return {
            x: from.x + (dest.x - from.x) * v + (i === near ? aroundCrown(v) : 0),
            y: from.y + (dest.y - from.y) * v + bend,
          }
        },
        u * 0.039,
        dir === 1 ? fruit : blue,
        1 - release,
        22,
      )
    }
    const age = p - pop
    if (age < 0) {
      const r = u * (0.1 + 0.44 * local) * (1 - 0.19 * smooth((age + 0.06) / 0.06))
      bubble(g, blue, dest.x, dest.y, r, 1 + 0.044 * cos(16 * p + i), local)
      const a = TAU * (p * 1.5 + distance * 0.5)
      glimmer(g, dest.x + r * 0.92 * cos(a), dest.y + r * 0.92 * sin(a), u * 0.14 * local, gold)
    } else {
      glimmer(g, dest.x, dest.y, u * 0.46 * peak(age, 0, 0.059), gold)
      splash(g, fruit, dest.x, dest.y, u * 1.27, age * 4.4, i)
    }
  }
}

function royalRail(frame: Frame, length: number, head: boolean) {
  const { g, h, power, t, n } = frame
  const { p, level, fruit, blue, gold, charge, release, electrical } = fortuneClock(frame)
  const phase = t * (level + 1)
  for (let j = 0; j < 4; j++) {
    const dye = j === 0 || j === 3 ? fruit : j === 1 ? blue : level > 1 ? gold : blue
    const route = (s: number) => {
      const v = head ? s : 1 - s
      return {
        x: length * v,
        y: h * (0.5 + 0.31 * sin(s * 7 + phase * 5 + j * 1.52) * (0.85 + 0.15 * cos(10 * s))),
      }
    }
    strand(
      g,
      route,
      h * (j === 0 ? 0.104 : j === 2 ? 0.028 : 0.051),
      dye,
      j === 0 ? 1 : charge * (1 - release * 0.6),
    )
    for (let i = 0; i < n / 7; i++) {
      const a = (random(42 * i + j) + phase * 0.72) % 1
      const pt = route(a)
      const r = h * (0.021 + 0.075 * random(i + 11 * j))
      if (j === 2 && level > 1) glimmer(g, pt.x, pt.y, r * charge, gold)
      else bubble(g, dye, pt.x, pt.y, r, 1, j === 0 ? 1 : charge)
    }
  }
  if (electrical > 0.04)
    bolt(g, { x: 0, y: h * 0.45 }, { x: length, y: h * 0.57 }, h * 1.7, Math.floor(61 * t), electrical)
  const centre = max(h * 0.45, length * (0.33 + 0.14 * cos(phase * 3)))
  if (!head) pumpFruit(g, power.target, centre, h * 0.5, h * 0.77, phase)
  if (p > 0.86) splash(g, fruit, length * 0.69, h * 0.5, h * 1.33, (p - 0.86) * 4, 6)
}

// The long displays carry the motion across the machine. Keep the middle
// quiet for lettering and use the physical ends for the strongest impacts.
function rail(frame: Frame, head: boolean, ends?: number) {
  const { g, w, h, t, ink, power, n } = frame
  const k = power.kind
  for (const sign of [-1, 1]) {
    g.save()
    g.translate(sign < 0 ? 0 : w, 0)
    if (sign > 0) g.scale(-1, 1)
    const length = ends ?? w * (head ? 0.226 : power.figure.length > 4 ? 0.282 : 0.39)
    if (k === 'zest') {
      const v = head ? t : 1 - t
      for (let j = 0; j < 4; j++) {
        strand(
          g,
          (s) => ({
            x: length * s,
            y: h * (0.6 + 0.18 * sin(s * 9 - v * 14 + j * 0.5) + 0.1 * sin(s * 20 + v * 11)),
          }),
          h * (0.026 + 0.02 * j),
          j % 2 ? '#ff8b05' : ink,
          0.69,
          54,
        )
      }
      const hit = peak(t, 0.29, 0.07) + peak(t, 0.51, 0.07) + peak(t, 0.73, 0.07)
      bolt(g, { x: 0, y: 0.24 * h }, { x: length, y: 0.64 * h }, h * 1.5, Math.floor(t * 13) * 78, hit)
      for (let j = 0; j < n; j++) {
        const d = (random(j) + v * 1.5) % 1
        bubble(
          g,
          ink,
          d * length,
          h * (random(53 + j) + 0.11 * sin(d * 13)),
          h * (0.013 + 0.091 * random(j + 18) ** 3),
          1,
          1 - d * d,
        )
      }
    } else if (k === 'concentrate') {
      const v = smooth(t / 0.54)
      const release = smooth((t - 0.52) / 0.36)
      const x = length * (0.19 + 0.57 * v)
      for (let j = 0; j < 10; j++) {
        const dy = (j - 4.5) / 9
        strand(
          g,
          (s) => ({ x: x * s, y: h * (0.5 + dy * (1 - s * v) * (1 + 0.12 * sin(12 * s - v * 18))) }),
          h * (0.018 + 0.016 * cos(j * 2)),
          j % 3 ? ink : '#ffdd65',
          1 - release,
        )
      }
      if (t < 0.63) pumpFruit(g, 1, x, h * 0.5, h * (0.78 - 0.48 * v), t * 4)
      if (release) {
        for (let j = 0; j < 4; j++)
          strand(
            g,
            (s) => ({ x: x * (1 - s * release * 1.22), y: h * (0.5 + (j - 1.5) * s * release * 0.31) }),
            h * 0.09,
            j % 2 ? ink : '#fff583',
            0.93,
          )
        splash(g, ink, x, h * 0.5, h * 1.87, (t - 0.52) * 2.22, 7)
      }
      flare(g, x, h * 0.5, h * 0.84, '#ffb32f', peak(t, 0.54, 0.12))
    } else if (k === 'basket') {
      for (let i = 0; i < 8; i++) {
        const f = power.contents[(i + (sign < 0 ? 1 : 0)) % power.contents.length]
        const d = (i / 8 + t * 0.45 + (head ? 0.31 : 0)) % 1
        const age = max(0, t - 0.56)
        const x = length * (head ? d : 1 - d),
          y = h * (0.5 + 0.24 * cos(7 * d + t * 5) + age * (5 * age - 1.7))
        const size = h * (0.14 + 0.15 * sin(d * PI)) * (i % 2 ? 0.62 : 1)
        if (t < 0.56) bubble(g, colors[f], x, y, size * 1.24)
        else splash(g, colors[f], x, y, size * 2.7, age * 4, i)
        pumpFruit(g, f, x, y, size * 1.67, t + i)
      }
    } else if (k === 'wild') {
      const v = smooth(t / 0.52),
        after = smooth((t - 0.48) / 0.38)
      const dx = (ends ? length * 0.72 : w * 0.5) * (v - after * 0.88)
      for (const d of [-1, 1]) {
        const a = t > 0.5 ? colors[power.target] : d > 0 ? '#ff193f' : '#ff348e'
        strand(
          g,
          (s) => ({
            x: dx + length * s * 0.83 * (t < 0.5 ? -1 : 1),
            y: h * (0.5 + s * 0.43 * d * sin(t * 18 + s * 8)),
          }),
          h * 0.11,
          a,
          0.95 * smooth(Math.abs(t - 0.5) / 0.075),
          44,
        )
      }
      if (!head) {
        const x = dx + h * 0.08 * sign
        if (t < 0.5) pumpFruit(g, 3, x, h * 0.5, h * 0.78, t * 3)
        else pumpFruit(g, power.target, x, h * 0.5, h * 0.84, t * 3)
      }
      flare(g, w * 0.5, h * 0.5, h * 1.9, '#ff2471', peak(t, 0.5, 0.075))
    } else if (k === 'flavor') {
      const cells = power.cells
      for (let j = 0; j < min(5, cells.length); j++) {
        const f = cells[(j + (sign < 0 ? 0 : 4)) % cells.length].fruit
        const p = { x: length * (0.1 + 0.19 * j), y: h * (0.5 + 0.16 * sin(j * 3.4 + 1)) }
        const phase = t - 0.047 * (4 - j)
        vein(g, { x: length, y: h * 0.5 }, p, phase * 2.6, 0.026 * h, ink, j)
        if (phase > 0.35) {
          const d = smooth((phase - 0.35) * 7.5)
          bubble(g, colors[f], p.x, p.y, h * 0.28 * d)
          pumpFruit(g, f, p.x, p.y, h * 0.39 * d, t + j)
        }
      }
    } else {
      royalRail(frame, length, head)
    }
    g.restore()
  }
}

function basketWall(frame: Frame) {
  const { g, w, h, t, u, side, power } = frame
  for (let i = 0; i < 11; i++) {
    const f = power.contents[(i + (side > 0 ? 0 : 2)) % power.contents.length]
    const age = t - 0.56 - i * 0.012
    const a = side * 4 * t + i * 2.39
    const v = (random(i + 34) + 0.69 * min(t, 0.56)) % 1
    const r = u * (0.066 + 0.133 * random(i + 7))
    const x = w * (0.5 + 0.34 * cos(a) + max(0, age) * side * 0.37)
    const y = h * (1.03 - 1.1 * v + max(0, age) * (age * 5 - 0.66))
    if (age < 0) {
      bubble(g, colors[f], x, y, r, 1 + 0.068 * cos(7 * t + i))
    } else if (i % 2 === 0) splash(g, colors[f], x, y, r * 3.3, age * 3.8, i)
    pumpFruit(g, f, x, y, r * 1.43, t * 2 + i)
  }
}
const paint = { zest, concentrate, basket: basketWall, wild, flavor, royal }
function background(g: Brush, w: number, h: number, ink: string, t: number) {
  const bg = g.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#060720')
  bg.addColorStop(0.54, '#220a43')
  bg.addColorStop(1, '#071134')
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  flare(g, w * 0.5, h * (0.64 + 0.26 * cos(6 * t)), min(w, h) * 0.98, ink, 0.24)
  for (let i = 0; i < 24; i++) {
    const a = TAU * random(i + 91) + t * 0.38
    g.fillStyle = ink + '0b'
    g.beginPath()
    g.moveTo(w * 0.5, h * 0.45)
    g.lineTo(w * (0.5 + cos(a)), h * (0.45 + sin(a)))
    g.lineTo(w * (0.5 + cos(a + 0.065)), h * (0.45 + sin(a + 0.065)))
    g.fill()
  }
}
function rim(g: Brush, w: number, h: number, ink: string, phone: boolean) {
  const r = phone ? w * 0.032 : w > h * 2 ? w * 0.018 : w * 0.086
  g.lineWidth = 2.3
  g.beginPath()
  g.roundRect(4, 4, w - 8, h - 8, max(1, r - 4))
  g.strokeStyle = ink
  g.shadowColor = ink
  g.shadowBlur = 12
  g.stroke()
}

function board(frame: Frame) {
  const { g, w, h, t, power, ink } = frame
  const u = min(w / 7, h / 3)
  const point = ({ wheel, row }: XYCell) => ({ x: (w * (wheel + 0.5)) / 7, y: (h * (row + 0.5)) / 3 })
  const src = point(power.origin)
  const { x, y } = src
  const k = power.kind
  if (k === 'basket') {
    // Keep the entire bubble in the window, even on an outside reel.
    const dark = smooth(t * 4) * (1 - smooth((t - 0.52) / 0.24))
    g.fillStyle = 'rgba(6,4,30,' + dark * 0.68 + ')'
    g.fillRect(0, 0, w, h)
    const bx = max(h * 0.49, min(w - h * 0.49, x))
    g.save()
    g.translate(bx - h / 2, 0)
    basket({ ...frame, w: h, u: h * 0.8 })
    g.restore()
  } else if (k === 'flavor') {
    for (const root of power.roots ?? []) {
      const src = point(root)
      const { x, y } = src
      for (const [i, p] of root.cells.entries()) {
        const dest = point(p)
        const d = Math.hypot(dest.x - x, dest.y - y) / u
        const a = t - 0.11 - 0.085 * d
        vein(g, src, dest, a / 0.29, u * 0.036, ink, i)
        if (a > 0.28) {
          const q = (a - 0.28) / 0.47
          flare(g, dest.x, dest.y, u * 0.68, colors[p.fruit], peak(q, 0.23, 0.22))
          bubble(g, colors[p.fruit], dest.x, dest.y, u * (0.31 + 0.35 * q), 1, sin(PI * clamp(q)))
        }
      }
      bubble(g, ink, x, y, u * (0.42 + 0.2 * sin(t * PI)), 1, 0.93)
    }
  } else if (k === 'wild') {
    const v = smooth(t / 0.5)
    for (const side of [-1, 1]) {
      strand(
        g,
        (s) => {
          const q = v * (0.21 + 0.79 * s)
          return {
            x: x + ((side === 1 ? w : 0) - x) * (1 - q),
            y: y + side * u * 0.78 * sin(q * TAU * 1.5) * (1 - q * 0.5),
          }
        },
        u * 0.12,
        '#ff1964',
        1 - smooth((t - 0.48) / 0.16),
        42,
      )
    }
    splash(g, colors[power.target], x, y, u * 2.35, (t - 0.48) * 2.3)
  } else if (k === 'concentrate') {
    for (let i = 0; i < 12; i++) {
      const angle = (i * TAU) / 12
      const d = u * (0.19 + 1.6 * (1 - smooth(t / 0.52)))
      liquid(
        g,
        ink,
        2,
        x + cos(angle) * d,
        y + sin(angle) * d,
        u * 0.31,
        angle - PI * 0.5,
        1 - smooth((t - 0.45) / 0.1),
      )
    }
    flare(g, x, y, u * 0.96, ink, peak(t, 0.52, 0.13))
    splash(g, ink, x, y, u * 1.58, (t - 0.52) * 2.38)
  } else if (k === 'royal') {
    royalBoard(frame, point, u)
  } else {
    for (const [i, cell] of power.cells.entries()) {
      const p = point(cell)
      for (let j = 0; j < 10; j++) {
        const v = (random(j) + t * 1.6) % 1,
          a = v * 6 + i + j
        bubble(
          g,
          ink,
          p.x + u * 0.44 * cos(a),
          p.y + u * (0.65 - v * 1.35),
          u * (0.024 + 0.06 * random(j + 37)),
          1,
          sin(PI * v),
        )
      }
    }
    for (const sign of [-1, 1])
      bolt(
        g,
        src,
        { x: x + sign * u * (0.68 + sin(t * 8) * 0.26), y: sign === 1 ? 0 : h },
        u,
        Math.floor(t * 13) * 22,
        peak(t, 0.52, 0.12),
      )
  }
}

type XYCell = { wheel: number; row: number }
type Panel = { draw(alpha: number, paint: (g: Brush, w: number, h: number) => void): void }
export function paintPower(
  panels: Panel[],
  power: PowerScene,
  t: number,
  light: boolean,
  protect: boolean,
  phone = false,
  water?: LiquidPaint,
) {
  const f = powers.indexOf(power.kind),
    ink = power.fortune ? colors[power.target] : colors[f]
  const force = clamp(power.tier / 5)
  const cue = power.fortune
  const bloom = cue ? smooth((t - cue.entry) / 0.14) * (1 - smooth((t - cue.impact + 0.065) / 0.12)) : 0
  const tint = bloom > 0.52 ? '#589bff' : ink
  const preRoll = power.kind === 'basket' || power.kind === 'flavor'
  const alpha = preRoll ? smooth(t * 8) * smooth((1 - t) * 6) : 1
  const pulse = peak(t, 0.5, 0.092) + 0.55 * peak(t, 0.75, 0.062)
  for (const [i, panel] of panels.entries()) {
    panel.draw(protect && i === 3 ? 0 : alpha, (g, w, h) => {
      const u = min(w, h)
      const frame = {
        g,
        w,
        h,
        u,
        ink,
        power,
        t,
        side: i === 3 ? -1 : 1,
        force,
        n: Math.round((light ? 23 : 46) * (1 + force * 0.48)),
      }
      if (i === 2) return board(frame)
      background(g, w, h, tint, t)
      water?.(g, w, h, i, i === 1 || i === 3 ? 0.79 : 0.46)
      if (i === 1 || i === 3) {
        liquid(g, ink, 0, w * 0.5, h * 0.53, u * 1.98, frame.side * t * 1.5, 0.36)
        if (phone && (cue || power.kind === 'zest')) crossCurrent(frame)
        else paint[power.kind](frame)
      } else {
        const head = i === 0
        foam(g, w, h, t * (cue ? 4 : 1.8), pulse, true, 0.66)
        if (phone) {
          // Shallow decorative streams flank a clear central title area.
          const bar = min(w * (head ? 0.109 : 0.147), h * 0.68)
          const gap = head ? 0.18 : 0.25
          g.save()
          g.translate(0, (h - bar) / 2)
          g.beginPath()
          g.rect(0, -h, gap * w, h * 3)
          g.rect((1 - gap) * w, -h, gap * w, h * 3)
          g.clip()
          rail({ ...frame, h: bar, u: bar }, head, w * (gap - 0.012))
          g.restore()
        } else rail(frame, head)
        const baseline = phone ? h * 0.5 + w * 0.029 : h * 0.67
        const size =
          min(h * 0.55, w * (phone ? 0.079 : 0.065)) * (1 + 0.076 * (cue ? peak(t, cue.impact, 0.04) : pulse))
        if (cue) {
          const mix = cue.zest ? smooth((t - cue.entry + 0.025) / 0.1) : 1
          const text = head ? names[f] : cue.zest ? '×' + cue.zest + '  ·  ' + power.figure : power.figure
          if (mix < 1) {
            g.save()
            g.globalAlpha = 1 - mix
            caption(g, head ? names[0] : '×' + cue.zest, w / 2, baseline, size, w * (phone ? 0.6 : 0.49), ink)
            g.restore()
          }
          if (mix > 0) {
            g.save()
            g.globalAlpha = mix
            caption(
              g,
              text,
              w / 2,
              baseline,
              size,
              phone ? w * (head ? 0.6 : 0.45) : head ? w * 0.49 : w * 0.31,
              t > 0.55 ? '#ffde72' : '#89dbff',
            )
            g.restore()
          }
        } else if (head) {
          caption(g, names[f], w / 2, baseline, size, w * (phone ? 0.6 : 0.5), ink)
        } else {
          if (power.figure)
            caption(
              g,
              power.figure,
              w / 2,
              phone ? baseline : h * 0.69,
              size * 1.06,
              w * (phone ? 0.45 : 0.37),
              ink,
            )
          else if (t > 0.48) glimmer(g, w / 2, h / 2, h * peak(t, 0.52, 0.085), ink)
        }
      }
      rim(g, w, h, tint, phone)
    })
  }
}
