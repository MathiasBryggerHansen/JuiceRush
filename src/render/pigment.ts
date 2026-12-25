import type { Chain } from '../fx/chain'
import { LINES } from '../engine/game'
import { clamp, flare, random, TAU, type Brush } from './panelArt'
import type { Current } from './current'

// Curl across the glass in local coordinates. The panel clips every trace.
export function pigment(
  g: Brush,
  w: number,
  h: number,
  f: Current,
  chain: Chain | undefined,
  harvest: { row: number; ink: string }[],
) {
  const { time: t, shock, heat, win, dye } = f
  const k = chain ? win : clamp(t * 5) * clamp((1.6 - t) / 1.1) * 0.12
  if (!k || (!chain && !harvest.length)) return
  g.save()
  g.globalCompositeOperation = 'lighter'
  const u = w / 7
  for (let j = 0; j < (chain?.count ?? 7); j++) {
    const col = j + (chain?.hit.start ?? 0)
    const row = chain ? LINES[chain.hit.line][col] : harvest[j].row
    const x = (col + 0.5) * u,
      y = ((row + 0.5) * h) / 3
    const ink = chain ? dye : harvest[j].ink
    // A brief, staggered current pulls the Juice Line colors off the fruit.
    // The clipping mask drops each trail as its reel lands.
    if (!chain) {
      const age = (t - 0.12 - 0.047 * j) / 0.69
      if (age > 0 && age < 1) {
        const strength = clamp(age * 5) * clamp((1 - age) * 4)
        const drift = f.pattern === 2 ? -1 : 1
        g.save()
        g.translate(x, y)
        for (let n = 11; n >= 0; n--) {
          const a = Math.max(0, age - 0.008 * n)
          const dx = (f.pattern === 1 ? 1 : -1) * u * (j + 2.67) * a
          const dy = drift * h * (0.23 * a - (0.25 + 0.016 * j) * sin(Math.PI * a))
          flare(g, dx, dy, u * (0.12 - n * 0.004), ink, strength * (1 - n / 12) * 0.24)
          if (!n) {
            g.globalAlpha = strength
            g.fillStyle = '#fffaff'
            g.beginPath()
            g.arc(dx, dy, u * 0.013, 0, TAU)
            g.fill()
          }
        }
        g.restore()
      }
    }
    const angle = (j % 2 ? 1 : -1) * (0.58 + heat * 1.95)
    const sign = f.pattern === 2 ? 1 : -1
    g.save()
    g.translate(x, y)
    if (f.pattern === 3) g.rotate(-Math.PI / 2)
    const rise = t * 2.7 + j * 3
    const fade = g.createLinearGradient(0, 0, 0, sign * h * 0.66)
    fade.addColorStop(0, ink + '0a')
    fade.addColorStop(0.33, ink)
    fade.addColorStop(1, ink + '00')
    g.strokeStyle = fade
    for (let n = 0; n < 6; n++) {
      const path = new Path2D()
      for (let v = 0; v <= 30; v++) {
        const a = v / 30
        const px =
          u * (0.24 * sin(rise - a * 7 + n * 0.2) + 0.16 * cos(rise * 0.76 - a * 11) + 0.047 * n - 0.14)
        const py = h * (a - 0.41) * 0.68
        const twist = angle * Math.exp(-(px * px + py * py) / (u * u * 0.19))
        const dx = px * cos(twist) - py * sin(twist),
          dy = px * sin(twist) + py * cos(twist)
        path.lineTo(dx, sign * (dy + h * 0.28))
      }
      g.lineWidth = n === 1 ? u * 0.105 : n === 3 ? u * 0.044 : u * 0.011
      g.globalAlpha = k * (n === 1 ? 0.061 : n === 3 ? 0.092 : 0.19) * (0.66 + heat + 0.28 * f.pulse)
      g.stroke(path)
    }
    if (heat > 0.02) {
      for (let n = 0; n < 26; n++) {
        const id = n * 7 + j,
          life = (f.z - random(id + 2) * 0.61) * 1.3
        if (life <= 0 || life >= 1) continue
        const dx = u * ((random(id + 29) - 0.5) * 0.8 + 0.21 * sin(7 * life + id))
        const dy = -h * (0.02 + 0.27 * life + 0.42 * life * life)
        g.lineWidth = 1.2
        g.strokeStyle = ink
        g.globalAlpha = clamp(sin(life * Math.PI) * (0.6 + shock))
        g.beginPath()
        g.arc(dx, dy, u * (0.008 + 0.024 * random(id + 5)), 0, TAU)
        g.stroke()
      }
    }
    g.restore()
  }
  g.restore()
}
const { sin, cos } = Math
