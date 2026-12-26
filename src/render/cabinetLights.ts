import { art, clamp, TAU, type Brush } from './panelArt'

const cyan = '#0ab9ff',
  pink = '#ff077c',
  violet = '#890aff'
const { cos, sin, exp } = Math
const peak = (x: number) => exp(-x * x)

// The two falloffs in the concept are a bright core and broader spill.
// Cache them as small additive sprites rather than blurring the full cabinet.
const lights = new Map<string, HTMLCanvasElement>()
function light(g: Brush, x: number, y: number, rx: number, ry: number, ink: string, power: number) {
  if (power < 0.004) return
  let sprite = lights.get(ink)
  if (!sprite) {
    sprite = document.createElement('canvas')
    sprite.width = sprite.height = 128
    const c = sprite.getContext('2d')!
    const tint = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (let i = 0; i <= 32; i++) {
      const r = (i / 32) ** 2
      const a = i === 32 ? 0 : 0.36 * exp(-3.3 * r) + 0.64 * exp(-15 * r)
      tint.addColorStop(
        i / 32,
        ink +
          Math.round(255 * a)
            .toString(16)
            .padStart(2, '0'),
      )
    }
    c.fillStyle = tint
    c.fillRect(0, 0, 128, 128)
    lights.set(ink, sprite)
  }
  g.globalAlpha = clamp(power)
  g.drawImage(sprite, x - rx, y - ry, 2 * rx, 2 * ry)
}

export function deckLights(g: Brush, t: number, age: number, origin: number, pulse: number, phone: boolean) {
  const { width, height } = g.canvas
  const p = origin * 1824 + 19
  g.save()
  g.setTransform(width / 1824, 0, 0, (height * (phone ? 0.47 : 1)) / 167, 0, phone ? height * 0.53 : 0)
  g.translate(-19, -631)
  g.globalCompositeOperation = 'lighter'
  if (age < 0.48) {
    const x = p - age * 2110
    light(g, x + 20, 761, 320, 70, pink, 0.34 * clamp(age / 0.04) * clamp((0.48 - age) * 4))
    light(g, x + 80, 774, 194, 44, cyan, 0.24 * clamp((0.48 - age) * 4))
  }
  light(g, 1645, 697, 255, 98, pink, 0.12 + 0.4 * peak((age - 0.02) / 0.2) + 0.18 * pulse)
  light(g, 225, 704, 235, 96, '#0644ff', 0.12 + 0.08 * cos(t * 4.7))
  g.restore()
}

export class CabinetLights {
  private canvas = document.createElement('canvas')
  private g = this.canvas.getContext('2d')!
  private frame = document.createElement('canvas')
  private portrait?: { main: DOMRect; panels: DOMRect[]; board: DOMRect }
  private landings = Array(7).fill(-Infinity)
  constructor() {
    const main = document.querySelector('main')!
    this.frame.className = 'cabinet-frame'
    this.frame.setAttribute('aria-hidden', 'true')
    main.prepend(this.frame)
    art('spin-concept').addEventListener('load', () => this.drawFrame())
    const node = this.canvas
    node.width = 1240
    node.height = 563
    node.className = 'cabinet-lights'
    node.setAttribute('aria-hidden', 'true')
    main.append(node)
  }
  resize(main: DOMRect, panels: DOMRect[] | undefined, board: DOMRect) {
    const local = (r: DOMRect) => new DOMRect(r.x - main.x, r.y - main.y, r.width, r.height)
    this.portrait = panels && { main, panels: panels.map(local), board: local(board) }
    const scale = Math.min(devicePixelRatio, 2, 1440 / main.height)
    const w = panels ? Math.max(1, Math.round(main.width * scale)) : 1240
    const h = panels ? Math.max(1, Math.round(main.height * scale)) : 563
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    if (panels) {
      this.g.setTransform(w / main.width, 0, 0, h / main.height, 0, 0)
      this.drawFrame()
    }
  }
  // Stretch only the straight edges of the original marquee. The four corners
  // stay round even when the warning strip shortens the tank panel.
  private drawFrame() {
    const img = art('spin-concept')
    if (!this.portrait || !img.naturalWidth) return
    const g = this.frame.getContext('2d')!
    if (this.frame.width !== this.canvas.width) this.frame.width = this.canvas.width
    if (this.frame.height !== this.canvas.height) this.frame.height = this.canvas.height
    g.setTransform(this.g.getTransform())
    const { main, panels } = this.portrait
    g.clearRect(0, 0, main.width, main.height)
    const sx = panels[0].left / 19
    const sy = Math.min(sx, (panels[2].top - panels[1].bottom) / 30)
    const u = [0, 51, 1811, 1862]
    const v = [0, 51, 100, 151]
    for (const r of panels) {
      const x = [r.left - 19 * sx, r.left + 32 * sx, r.right - 32 * sx, r.right + 19 * sx]
      const y = [r.top - 14 * sy, r.top + 37 * sy, r.bottom - 37 * sy, r.bottom + 14 * sy]
      g.save()
      g.beginPath()
      g.roundRect(x[0], y[0], x[3] - x[0], y[3] - y[0], { x: 39 * sx, y: 39 * sy })
      g.clip()
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          if (i === 1 && j === 1) continue
          g.drawImage(
            img,
            u[i], v[j], u[i + 1] - u[i], v[j + 1] - v[j],
            x[i], y[j], x[i + 1] - x[i], y[j + 1] - y[j],
          )
        }
      }
      g.restore()
    }
  }
  land(i: number) {
    this.landings[i] = performance.now() / 1000
  }
  paint(t: number, age: number, pulse: number, energy: number) {
    const g = this.g
    if (this.portrait) {
      const { main, panels, board } = this.portrait
      const unit = board.width / 390
      g.clearRect(0, 0, main.width, main.height)
      g.globalCompositeOperation = 'lighter'
      for (const [i, r] of panels.entries()) {
        const phase = t * 1.8 + i * 1.7
        const x = r.x + r.width * (0.5 + 0.41 * sin(phase))
        const power = 0.34 + 0.16 * cos(phase) + energy * (0.42 + pulse * 0.42)
        light(g, x, r.y - 3 * unit, 92 * unit, 10 * unit, i % 2 ? cyan : pink, power)
        light(g, r.right - x + r.left, r.bottom + 3 * unit, 84 * unit, 9 * unit, cyan, power)
        for (const side of [-1, 1]) {
          const edge = (side < 0 ? r.left : r.right) + side * 3 * unit
          const y = r.y + r.height * (0.5 + side * 0.33 * cos(phase))
          light(g, edge, y, 9 * unit, r.height * 0.46, side < 0 ? cyan : pink, power)
        }
      }
      const reels = panels[2]
      for (let i = 0; i < 7; i++) {
        const x = board.x + (i + 0.5) * board.width / 7
        const hit = peak((t - this.landings[i]) / 0.117)
        const sweep = peak((age - 0.2 - i * 0.088) / 0.15)
        for (const y of [reels.y + 4 * unit, reels.bottom - 3 * unit])
          light(g, x, y, 65 * unit, 18 * unit, cyan, hit + sweep * 0.93 + energy * 0.3 * pulse)
        light(g, x, board.bottom, 44 * unit, 24 * unit, cyan, hit * 0.85)
      }
      return
    }
    g.setTransform(this.canvas.width / 1862, 0, 0, this.canvas.height / 845, 0, 0)
    g.clearRect(0, 0, 1862, 845)
    g.globalCompositeOperation = 'lighter'
    const sweep = (age - 0.15) / 0.896
    for (let i = 0; i < 7; i++) {
      const x = 546 + i * 128
      const amp = (0.45 + 0.45 * cos(TAU * (sweep - (i - 3) / 6))) ** 3
      const hit = peak((t - this.landings[i]) / 0.117)
      for (const y of [155, 620]) {
        light(
          g,
          x,
          y,
          207,
          36,
          i % 2 ? violet : cyan,
          0.13 + 0.14 * sin(i + t * 2) + energy * (0.28 * pulse + amp * 0.93),
        )
      }
      light(g, x, 197, 143, 39, cyan, 0.13 + energy * amp + hit * 0.95)
      light(g, x, 536, 130, 38, cyan, hit * 1.28 + energy * 0.36 * amp)
      light(g, x, 562, 110, 56, cyan, hit * 0.67)
    }
    for (const [i, x] of [16, 455, 1403, 1847].entries()) {
      light(g, x, 384 + 192 * sin(t * 2.7 + i * 2.5), 33, 240, i % 2 ? cyan : pink, 0.25 + 0.54 * energy)
      light(g, x, 613 - 420 * clamp(age / 0.43), 44, 157, pink, 1.18 * peak((age - 0.35) / 0.21))
    }
    light(g, 943, 79, 443, 112, pink, (0.12 + 0.17 * pulse) * energy)
    light(g, 420, 108, 66, 50, cyan, 0.17 + 0.14 * cos(t * 4))
  }
}

// Place the award in the open rows only. Keep the winning fruit and payline clear.
export function boardAward(
  g: Brush,
  w: number,
  h: number,
  line: number,
  paid: number,
  progress: number,
  pulse: number,
) {
  const k = clamp(progress * 11)
  const scale =
    Math.min(w / 904, h / 330) *
    (0.5 + 0.5 * k * (2 - k) + 0.09 * peak((progress - 0.115) / 0.046) + 0.024 * pulse)
  const y = h * (line === 0 ? 0.655 : line === 1 ? 0.122 : 0.32)
  g.save()
  g.translate(w * 0.5, y)
  g.scale(scale, scale)
  if (line === 1) g.scale(0.68, 0.68)
  g.globalCompositeOperation = 'lighter'
  light(g, 0, 0, 368, 148, violet, 0.68)
  light(g, 0, 0, 290, 94, '#ff8408', 0.39)
  for (let i = 0; i < 36; i++) {
    const age = (progress - 0.018 * (i % 9)) * 1.68
    if (age <= 0 || age >= 1) continue
    const x = sin(i * 71) * (98 + age * 195)
    const py = 55 - age * (285 + 98 * cos(i * 27)) + age * age * 238
    const a = sin(Math.PI * age)
    light(g, x, py, 23, 23, '#ff8408', a)
    g.globalAlpha = a
    g.fillStyle = '#fffd9a'
    g.fillRect(x - 2, py - 2, 4, 4)
    if (i % 4 === 0) {
      g.fillRect(x - 7, py - 1, 14, 2)
      g.fillRect(x - 1, py - 7, 2, 14)
    }
  }
  g.globalAlpha = k
  g.globalCompositeOperation = 'source-over'
  g.textAlign = 'center'
  g.lineJoin = 'round'
  for (const amount of [true, false]) {
    const label = amount ? '+' + paid.toLocaleString('en-US') : 'COINS'
    const size = amount ? 106 : 35
    const base = amount ? 36 : 78
    g.font = 'italic 900 ' + size + 'px Exo'
    const fill = g.createLinearGradient(0, base - size * 0.7, 0, base)
    fill.addColorStop(0, '#ffffff')
    fill.addColorStop(0.38, amount ? '#fffe5a' : '#aaffff')
    fill.addColorStop(0.72, amount ? '#ff9507' : '#0acbff')
    fill.addColorStop(1, amount ? '#fff38e' : '#64faff')
    g.lineWidth = 7
    g.strokeStyle = '#1c0533'
    g.strokeText(label, 0, base + 5, 446)
    g.strokeText(label, 0, base, 446)
    g.fillStyle = amount ? '#9e2a17' : '#062d98'
    g.fillText(label, 0, base + 5, 446)
    g.fillStyle = fill
    g.fillText(label, 0, base, 446)
    if (line === 1) break
  }
  g.restore()
}
