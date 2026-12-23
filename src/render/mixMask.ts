import type { Transition } from '../fx/mix'

type Brush = CanvasRenderingContext2D
const W = 864,
  H = 264
const { sin, cos, PI } = Math,
  tau = 2 * PI
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const frac = (x: number) => x - Math.floor(x)
const rand = (x: number) => frac(Math.sin(351.17 + x * 22.538) * 9061.77)
function buffer(width = W, height = H) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')!
}
// Compute the rotating opacity field at half resolution, once for all linked panes.
// The source images are still sampled at each display's full backing resolution.
function spiralField(twin: boolean) {
  const w = W / 2,
    h = H / 2
  const sx = new Float32Array(w * h),
    sy = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const x = ((i % w) + 0.5) / w - 0.5,
      y = (Math.floor(i / w) + 0.5) / h - 0.5
    const dx = twin ? (Math.abs(x) - 0.228) * 2.32 : x * 1.76
    const radius = Math.hypot(dx, y)
    const twist = Math.atan2(y, dx) + tau * (1.46 * radius + 0.62 * (1 - Math.exp(-5 * radius)))
    const core = Math.min(1, radius * 14)
    sx[i] = sin(twist) * core
    sy[i] = cos(twist) * core
  }
  return { sx, sy }
}

export class MixMask {
  private mask = buffer()
  private spiral = buffer(W / 2, H / 2)
  private pixels = this.spiral.createImageData(W / 2, H / 2)
  private fields = new Map<boolean, ReturnType<typeof spiralField>>()
  readonly foam = buffer()
  draw(kind: Transition, progress: number, intensity: number, world: number, partial: boolean, wide: boolean) {
    const mask = this.mask
    if (kind === 'swirl' || kind === 'twin') {
      const twin = kind === 'twin'
      if (!this.fields.has(twin)) this.fields.set(twin, spiralField(twin))
      const { sx, sy } = this.fields.get(twin)!
      const t = PI * progress
      const phase = (2 + intensity) * t - 0.44 * sin(2 * t)
      const u = cos(phase),
        v = -sin(phase)
      const edge = 0.55 - 0.22 * intensity
      const bias = partial ? 0 : (1.05 + edge) * cos(t) ** 3
      for (let i = 0, j = 3; i < sx.length; i++, j += 4) {
        this.pixels.data[j] = 255 * smooth(0.5 + (0.5 * (sx[i] * u + sy[i] * v + bias)) / edge)
      }
      this.spiral.putImageData(this.pixels, 0, 0)
      return this.spiral.canvas
    }
    mask.clearRect(0, 0, W, H)
    mask.fillStyle = 'white'
    if (kind === 'surf' || kind === 'wave') {
      this.foam.clearRect(0, 0, W, H)
      if (kind === 'surf') breaker(mask, this.foam, progress, world - 1, 0.88 + intensity * 0.28, wide)
      else crest(mask, this.foam, PI * (progress - 0.5), palette[world - 1])
    } else glitch(mask, kind, partial ? 0.25 + 0.5 * progress : progress, intensity)
    return mask.canvas
  }
}

function fragments() {
  const tiles = [],
    rows = []
  let j = 0
  for (let y = 0; y < H; ) {
    const h = [12, 24, 36, 48][Math.floor(rand(j + 38) * 4)]
    for (let x = 0; x < W; ) {
      const w = 12 * (2 + Math.floor(rand(j + 74) * 7))
      const cut = rand(j + 87) < 0.38 && h >= 24 ? 2 : 1,
        d = rand(137 + j) - 0.5
      for (let v = 0; v < cut; v++)
        for (let r = 0; r < cut; r++) {
          const left = x + (r * w) / cut,
            top = y + (v * h) / cut
          const cx = (left + w / (cut * 2)) / W,
            cy = (top + h / (cut * 2)) / H
          tiles.push({
            x: left,
            y: top,
            w: w / cut,
            h: h / cut,
            cx,
            cy,
            delay: d + 0.32 * (rand(381 + j + v * 93 + r * 21) - 0.5),
            rate: rand(j + 11),
          })
        }
      x += w
      j++
    }
    y += h
  }
  for (let y = 0; y < H; ) {
    const h = [4, 6, 8, 14, 18, 24][Math.floor(rand(j) * 6)]
    const key = rand(8 + j) * 2 - 1
    for (let k = 0; k < h; k += 2) {
      const z = (y + k) / H
      rows.push({
        y: y + k,
        offset: key * 0.36 + sin(z * 15) * 0.29 + 0.48 * (rand(j * 148 + k) - 0.5),
        fine: rand(j + 39 + k * 7),
        side: sin(y * 0.092 + 0.7) > 0 ? 1 : -1,
      })
    }
    y += h
    j++
  }
  return { tiles, rows }
}
const { tiles, rows } = fragments()
function glitch(mask: Brush, mode: Transition, progress: number, k: number) {
  // Each glitch travels with the moving edge.
  if (progress >= 1) {
    mask.fillRect(0, 0, W, H)
    return
  }
  if (progress <= 0) return
  if (mode === 'blocks') {
    for (const tile of tiles) {
      const { x, y, w, h, cx, cy, delay, rate } = tile
      const threshold = 0.5 + (0.7 * cx + 0.3 * cy - 0.5) * (0.9 - 0.54 * k) + delay * (0.07 + 0.48 * k)
      const amount = smooth((progress - threshold) / (0.026 + 0.062 * rate) + 0.5)
      if (!amount) continue
      mask.globalAlpha = amount
      mask.fillRect(x, y, w, h)
    }
  } else if (mode === 'lines') {
    for (const { y, offset, fine, side } of rows) {
      const d = progress * (1.22 + k * 0.58) - (0.11 + k * 0.29)
      const phase = (d + offset * (0.09 + k * 0.31)) * W
      const n = Math.round(phase)
      const gate = smooth(progress * 7) * smooth((1 - progress) * 7)
      const gap = Math.floor(6 + fine * 73 * k),
        length = Math.round((0.23 + fine) * 84 * k * gate)
      const fill = (x: number, w: number) => mask.fillRect(side > 0 ? x : W - x - w, y, w, 2)
      if (n > 0) fill(0, n)
      if (fine > 0.58) fill(n + gap, length)
      if (fine < 0.21) mask.clearRect(side > 0 ? n - gap - length : W - n + gap, y, length, 2)
    }
  } else if (mode === 'split') {
    // The centre seam opens into thin opposing bands.
    const d = (progress - 0.5) * 1.32 + 0.5
    for (const { y, offset, fine, side } of rows) {
      const dist = Math.abs(y + 1 - H * 0.5) / (H * 0.5)
      const reach = (d - dist) * 3.2 + 0.49 + k * (offset * 0.7 + (fine - 0.5) * 0.51)
      const span = Math.round(W * clamp(reach))
      if (!span) continue
      const x = Math.round((W - span) * (0.5 + side * 0.31 * k))
      mask.fillRect(x, y, span, 2)
      if (span === W) continue
      const gate = smooth(span / 105) * smooth((W - span) / 165)
      const inset = Math.round(87 * k * fine * gate)
      mask.clearRect(x + Math.round(0.28 * span), y, Math.min(span * 0.17, inset), 2)
      mask.fillRect(x + span + inset, y, Math.round(k * 121 * (1 - fine) * gate), 2)
      mask.fillRect(x - inset * 2, y, inset, 2)
    }
  } else {
    // A packet of blocks expands from the centre. Fine lines trail the front.
    for (const { x, y, w, h, cx, cy, delay, rate } of tiles) {
      const radius = Math.max(Math.abs(cx - 0.5) * 2, Math.abs(cy - 0.5) * 1.32)
      const threshold = 0.5 + (radius - 0.5) * 0.81 + delay * (0.08 + 0.31 * k)
      const amount = smooth((progress - threshold) / (0.045 + 0.06 * rate) + 0.5)
      if (!amount) continue
      mask.globalAlpha = amount
      mask.fillRect(x, y, w, h)
    }
    mask.globalAlpha = 1
    for (const { y, offset, fine, side } of rows) {
      const d = (progress - 0.5) * 1.28 + 0.5
      const lag = Math.abs(y / H - 0.5) * 1.23
      const spread = (d - lag + 0.16) * 3
      if (spread <= 0 || d < 0 || d > 1) continue
      const radius = (d + offset * 0.13 * k) * W * 0.5
      const x = Math.round(W * 0.5 + side * radius)
      const length = Math.floor(k * (24 + 171 * fine) * Math.min(1, spread) * smooth(d * 6) * smooth((1 - d) * 6))
      if (fine < 0.48) mask.clearRect(x - Math.round(length * 0.5), y, length, 2)
      else mask.fillRect(x - Math.round(length * 0.5), y, length, 2)
    }
  }
  mask.globalAlpha = 1
}
const palette = [
  ['#052882', '#0062cd', '#05dcff', '#bafaff', '#ffffff'],
  ['#00455c', '#018793', '#22e1b4', '#b9ffeb', '#faffff'],
  ['#730f2d', '#da3311', '#ff8314', '#ffdc43', '#fff9bd'],
  ['#2d1165', '#8314c8', '#f359ff', '#ffbcec', '#fff'],
  ['#4c349b', '#9078fb', '#ffe1b3', '#fff6b8', '#fff'],
  ['#083f36', '#00a77b', '#6dffba', '#ffe367', '#fff'],
  ['#301467', '#a931cb', '#ed388b', '#79f3ff', '#fff'],
  ['#083189', '#2954f9', '#00ffff', '#ef78ff', '#fff'],
  ['#410d90', '#b1008f', '#fb902f', '#fc69fd', '#fff'],
]
// Draw the breaking surface as an overhanging contour, so a vertical column
// can pass through liquid, air and liquid again inside the barrel.
function breaker(mask: Brush, foam: Brush, wave: number, level: number, gain: number, wide: boolean) {
  const [shade, deep, base, light, white] = palette[level]
  const lava = level === 2
  const progress = wave + 0.042 * sin(2 * PI * wave)
  const x = -330 + progress * (W + 790)
  const y = 224 + 145 * (1 - smooth(wave / 0.25)) - 390 * smooth((wave - 0.68) / 0.31) + 10 * sin(wave * tau * 2)
  const breaking = smooth((wave - 0.46) / 0.16)
  const rise = 0.7 + 0.3 * smooth((wave - 0.06) / 0.25)
  const height = (0.95 - 0.38 * breaking - 0.27 * smooth((wave - 0.62) / 0.12)) * rise * gain
  // Keep the barrel round on a 10:1 marquee and extend the wake on both sides.
  const compression = wide ? 0.41 : 1
  const stretch = (level === 1 ? 0.92 : lava ? 1.17 : 1) * compression
  const time = wave * (lava ? 2.45 : 3.2)
  const tip = 89 + 65 * breaking + 7 * sin(time * 7)
  const drop = -117 + 112 * breaking + 5 * sin(8 * time)
  const p = new Path2D()
  p.moveTo(-4000, -850)
  p.lineTo(-1900, -610)
  p.bezierCurveTo(-820, -515, -695, -88, -470, -87)
  if (level === 1) {
    p.bezierCurveTo(-366, -90, -336, -167, -257, -126)
    p.bezierCurveTo(-231, -112, -221, -94, -217, -77)
    p.bezierCurveTo(-261, -124, -344, -52, -252, -47)
    p.bezierCurveTo(-178, -41, -151, -179, -20, -183)
  } else {
    p.bezierCurveTo(-292, -97, -308, -3, -199, -88)
    p.bezierCurveTo(-158, -119, -125, -180, -20, -183)
  }
  p.bezierCurveTo(37, -188, tip - 12, -165, tip, drop)
  p.bezierCurveTo(tip - 27, drop - 39, -42, -159, -39, -79)
  p.bezierCurveTo(-36, 17, 139, -2, 216, -8)
  p.bezierCurveTo(385, -30, 547, 166, 858, 158)
  p.lineTo(1900, 600)
  const cut = new Path2D(p)
  cut.lineTo(4000, 600)
  cut.lineTo(4000, 1800)
  cut.lineTo(-4000, 1800)
  cut.closePath()
  for (const ctx of [mask, foam]) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(stretch, height)
  }
  mask.fillStyle = 'white'
  mask.fill(cut)
  mask.restore()
  const q = foam
  q.lineCap = 'round'
  function stroke(path: Path2D, col: string, width: number, alpha: number) {
    q.globalAlpha = alpha
    q.lineWidth = width
    q.strokeStyle = col
    q.stroke(path)
  }
  q.save()
  q.clip(cut)
  // Deep face and a translucent band that lets the incoming scene show through.
  for (const [w, c, a] of [
    [152, shade, 0.17],
    [98, deep, 0.26],
    [56, base, 0.46],
    [28, light, 0.53],
  ] as const)
    stroke(p, c, w, a)
  const gradient = q.createRadialGradient(31, -75, 59, 31, -75, 217)
  ;(
    [
      [0, shade + 'ff'],
      [0.11, deep + 'fa'],
      [0.32, base + 'ef'],
      [0.52, deep + 'c0'],
      [0.77, base + '44'],
      [1, deep + '00'],
    ] as const
  ).forEach(([k, c]) => gradient.addColorStop(k, c))
  q.globalAlpha = 0.94
  q.fillStyle = gradient
  q.fillRect(-240, -238, 470, 330)
  for (let j = 0; j < 28; j++) {
    const v = rand(j) * 1.04,
      r = 6 + v * 86
    const line = new Path2D()
    line.moveTo(238, 4 + r * 0.34)
    line.bezierCurveTo(32, 11 + r * 0.21, -42 - r * 1.18, 13 + r * 0.12, -43 - r, -76)
    line.bezierCurveTo(-44 - r, -145 - r * 0.66, tip - 46, -169 - r * 0.16, tip + 12, drop + 24)
    q.setLineDash([12 + rand(j + 63) * 82, 25 + rand(j + 11) * 128])
    q.lineDashOffset = -rand(5 + j) * 250 - time * (166 + rand(j + 17) * 82)
    stroke(line, j % 3 ? light : white, 0.8 + rand(j + 55) * 3.2, 0.14 + rand(j * 4) * 0.43)
  }
  q.setLineDash([])
  for (let j = 0; j < 9; j++) {
    const v = frac(j / 9 + time * 0.37)
    q.save()
    q.translate(0, 6 + v * 65)
    q.setLineDash([18 + 4 * j, 37 + j * 4])
    q.lineDashOffset = -140 * time - 13 * j
    stroke(p, j % 2 ? light : base, 1.6 + rand(j) * 3, 0.45 * (1 - v))
    q.restore()
  }
  q.restore()
  stroke(p, base, 12, 0.54)
  stroke(p, light, 7, 0.98)
  stroke(p, white, 2.7, 0.98)
  function dropAt(px: number, py: number, r: number, c: string, alpha: number, ratio = 1, angle = 0) {
    q.globalAlpha = clamp(alpha)
    q.fillStyle = c
    q.beginPath()
    q.ellipse(px, py, r, r * ratio, angle, 0, tau)
    q.fill()
  }
  // Rolling foam and small breaking caps follow the actual edge.
  for (let j = 0; j < 101; j++) {
    const f = frac(rand(j) * 2 + time * 0.27),
      v = 1 - f
    const cx = v ** 3 * -20 + 3 * v * v * f * 37 + 3 * v * f * f * (tip - 12) + f ** 3 * tip
    const cy = v ** 3 * -183 - 3 * v * v * f * 188 - 3 * v * f * f * 165 + f ** 3 * drop
    const r = (0.8 + rand(j + 55) ** 2 * 7) * (lava ? 0.64 : 1)
    const dy = sin(j * 3.1 + time * 8) * r * 1.35
    dropAt(cx, cy + dy, r, j % 4 ? white : light, 0.83)
  }
  for (let j = 0; j < 58; j++) {
    const t = frac(time * (0.69 + 0.66 * rand(j + 9)) + rand(j + 39))
    const launch = rand(j + 91)
    const ox = tip - 80 + launch * 71,
      oy = -178 + launch ** 2 * (drop + 175)
    const px = ox + t * (19 + rand(j) * 119)
    const py = oy - t * (42 + rand(j + 44) * 104) + t * t * (172 + breaking * 52)
    const r = 1 + rand(100 + j) ** 3 * (lava ? 6 : 3.3)
    dropAt(px, py, r, j % 3 ? white : base, 1 - t * t, 1.6, -0.65 + t * 1.2)
  }
  for (let j = 0; j < 74; j++) {
    const t = frac(rand(71 + j) + time * (lava ? 0.56 : 1)),
      v = rand(j + 88)
    const px = 39 + v * 161 + t * (v - 0.5) * 122
    const py = -3 - 4 * t * (1 - t) * (10 + rand(j + 37) ** 3 * (33 + breaking * 88))
    dropAt(px, py, 1 + rand(j + 74) * 3.3, j % 3 ? light : white, (1 - t) * (0.56 + 0.44 * breaking))
  }
  q.restore()
  // Spray continues on its own arc as the face collapses.
  const crash = (wave - 0.565) / 0.18
  if (crash > 0 && crash < 1) {
    q.save()

    q.translate(777 + (stretch - 1) * 150, 218)
    q.scale(compression, 1)
    for (let j = 0; j < 89; j++) {
      const dt = (crash - 0.26 * rand(j + 1)) / 0.74
      if (dt < 0 || dt > 1) continue
      const vx = (rand(j + 64) - 0.54) * 308,
        vy = 145 + rand(j + 5) ** 2 * (lava ? 256 : 412)
      const px = vx * dt,
        py = -dt * vy + dt * dt * 510
      if (py > 15) continue
      dropAt(px, py, 1 + rand(j * 5) ** 2 * 4.4, j % 3 ? white : base, 1 - dt, 1.56, Math.atan2(vx, vy))
    }
    q.restore()
  }
}

function crest(mask: Brush, foam: Brush, t: number, palette: string[]) {
  const colors = [palette[2], palette[3]]
  const phase = sin(t)
  const height = H * (0.5 + phase * 0.79 - 0.07 * sin(3 * t))
  const slope = 0.31 * cos(t) + 0.1 * sin(t * 2)
  const amplitude = 0.9 + 0.21 * cos(t * 2)
  function pt(x: number, trail = 0): [number, number] {
    const f = x / W
    const q = f * 7.7 - t * 3 + trail * 0.13
    const wave = sin(q) * 0.255 + 0.073 * sin(q * 2 + 0.72 * tau + sin(t)) + 0.025 * sin(4 * q + t * 2)
    return [
      x + amplitude * 23 * cos(2 * q + t),
      height + slope * (x - W / 2) + H * amplitude * wave + trail * (8 + 5 * sin(q * 2)),
    ]
  }
  function curve(k: number) {
    const p = new Path2D()
    for (let i = -110; i <= W + 110; i += 3) p.lineTo(...pt(i, k))
    return p
  }
  const spine = curve(0),
    matte = new Path2D(spine)
  matte.lineTo(W + 170, H * 5)
  matte.lineTo(-170, H * 5)
  matte.closePath()
  mask.fill(matte)
  // Feather the edge inside the glass without a full-canvas blur.
  mask.globalAlpha = 0.32
  mask.lineWidth = 12
  mask.strokeStyle = 'white'
  mask.stroke(spine)
  mask.globalAlpha = 1
  foam.save()
  foam.globalCompositeOperation = 'lighter'
  for (const k of [-1, 1]) {
    const tint = colors[k === 1 ? 0 : 1]
    foam.strokeStyle = tint
    foam.globalAlpha = 0.24
    foam.lineWidth = 15
    foam.stroke(curve(0.35 * k))
    foam.globalAlpha = 0.72
    foam.lineWidth = 5
    foam.stroke(curve(0.35 * k))
    foam.globalAlpha = 0.65
    foam.lineWidth = 1.6
    foam.stroke(curve(k))
    foam.globalAlpha = 0.31
    foam.lineWidth = 1.2
    foam.stroke(curve(2 * k))
  }
  foam.globalAlpha = 0.97
  foam.strokeStyle = '#fff'
  foam.lineWidth = 2.4
  foam.stroke(spine)
  for (let j = 0; j < 130; j++) {
    const p = frac((4 * t) / tau + rand(j + 47))
    const k = j % 2 ? 1 : -1
    const [x, y] = pt(rand(j + 29) * W + p * 26 - 13, k * p * 3.1)
    foam.fillStyle = j % 3 ? colors[j % 2] : 'white'
    foam.globalAlpha = sin(PI * p) ** 2
    foam.beginPath()
    foam.arc(x, y + p * p * k * 48, 0.5 + rand(j) * 2.1, 0, tau)
    foam.fill()
  }
  for (let j = 0; j < 3; j++) {
    const x = (frac((t * 2) / tau + j / 3) * 1.3 - 0.15) * W
    const [px, py] = pt(x)
    const glow = foam.createRadialGradient(px, py, 0, px, py, 33)
    glow.addColorStop(0, 'white')
    glow.addColorStop(0.28, colors[j % 2])
    glow.addColorStop(1, colors[j % 2] + '00')
    foam.globalAlpha = 0.85
    foam.fillStyle = glow
    foam.fillRect(px - 33, py - 33, 66, 66)
  }
  foam.restore()
}
