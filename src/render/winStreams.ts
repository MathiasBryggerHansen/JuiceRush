import { clamp, flare, frac, TAU, type Brush } from './panelArt'

// Draw a short mirrored pair directly on the payout canvas, including on
// phones and devices without WebGL. Position is the music clock in beats.
export function winStreams(
  g: Brush,
  w: number,
  h: number,
  phone: boolean,
  position: number,
  count: number,
  ink: string,
) {
  const phase = frac(position)
  const crest = 112 * phase / 0.76
  const strength = Math.sin(Math.PI * clamp(phase * 1.06)) ** 0.55
  const swell = (x: number) => strength * Math.exp(-(((x - crest) / 18) ** 2))
  const wave = (x: number) => 5 * Math.sin(x * 0.067 - phase * TAU) + 2 * Math.sin(x * 0.11 - phase * TAU)
  const body = new Path2D()
  const shine = new Path2D()
  const rim = new Path2D()
  const tip = 99
  const radius = (x: number) => {
    const bodyWidth = 5.4 + (count - 3) * 0.55 + 1.5 * Math.cos(x * 0.14 - phase * TAU)
    const cap = 3 * Math.exp(-(((x - tip) / 14) ** 2))
    return clamp(x / 23) * (bodyWidth + cap + 8.5 * swell(x))
  }
  for (let x = 0; x <= tip; x += 3) {
    const r = radius(x), y = wave(x)
    body.lineTo(x, y - r)
    shine.lineTo(x, y - 0.62 * r)
    rim.lineTo(x, y + 0.77 * r)
  }
  body.arc(tip, wave(tip), radius(tip), -Math.PI / 2, Math.PI / 2)
  for (let x = tip - 3; x >= 0; x -= 3) body.lineTo(x, wave(x) + radius(x))
  body.closePath()

  // Keep the 120-unit stream between the caption and the edge of the glass.
  const inner = w * (phone ? 0.333 : 0.166)
  const scale = (w * (phone ? 0.475 : 0.241) - inner) / 120
  for (const sign of [-1, 1]) {
    g.save()
    g.translate(w / 2 + sign * inner, h / 2)
    g.scale(sign * scale, Math.min(h / 66, scale * 1.24))
    g.lineJoin = g.lineCap = 'round'
    g.shadowColor = ink
    g.shadowBlur = 10 * scale
    g.fillStyle = ink
    g.fill(body)
    g.shadowBlur = 0
    g.save()
    g.clip(body)
    g.strokeStyle = '#34043963'
    g.lineWidth = 8
    g.stroke(rim)
    flare(g, crest, wave(crest), 24, '#ffffed', 0.43 * strength)
    g.restore()
    g.strokeStyle = '#fffaffb0'
    g.lineWidth = 1.8
    g.stroke(body)
    g.strokeStyle = '#ffffffdf'
    g.lineWidth = 2.3
    g.stroke(shine)
    g.fillStyle = '#fff'
    g.beginPath()
    g.ellipse(tip + 2, wave(tip) - 0.55 * radius(tip), 3.8, 1.45, 0.25, 0, TAU)
    g.fill()
    for (let i = 0; i < 6; i++) {
      const q = frac(phase + i / 6)
      const x = 108 * q
      const y = wave(x) + (i % 2 ? 1 : -1) * (15 + 8 * swell(x) + 3 * Math.sin(i * 5))
      const r = (2.3 + i % 3) * Math.sin(q * Math.PI)
      g.beginPath()
      g.arc(x, y, r, 0, TAU)
      g.fillStyle = ink
      g.fill()
      g.lineWidth = 0.9
      g.stroke()
    }
    g.restore()
  }
}
