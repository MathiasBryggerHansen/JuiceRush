import { surface, depth, pane, type Current } from './current'
import { TAU, clamp } from './panelArt'
import { colors } from './fruit'

// Bake the meniscus, softbox reflection, lower caustic and edge fringe
// once per tint. During play each bubble costs a single sprite draw.
export function lens(ink: string) {
  const g = surface(160, 160)
  g.translate(80, 80)
  const body = g.createRadialGradient(0, 0, 1, 0, 0, 79)
  for (const [x, c] of [
    [0, '#0000220c'],
    [0.56, '#06021e46'],
    [0.77, ink + '30'],
    [0.82, '#1c085991'],
    [0.9, ink + 'b9'],
    [0.93, '#fffadaec'],
    [0.95, ink + 'b9'],
    [1, ink + '00'],
  ] as const)
    body.addColorStop(x, c)
  g.fillStyle = body
  g.fillRect(-80, -80, 160, 160)
  for (const [from, to, r, w, c] of [
    [3.5, 4.7, 66, 2, '#b1fdff'],
    [0.57, 1.91, 67, 4, ink],
    [1.04, 1.68, 65, 3, '#fffcca'],
    [4.64, 6.17, 71, 2, '#ffbaff'],
    [0.2, 1.39, 59, 1.4, '#f8baff'],
  ] as const) {
    g.beginPath()
    g.arc(0, 0, r, from, to)
    g.strokeStyle = c
    g.lineWidth = w
    g.shadowColor = c
    g.shadowBlur = 6
    g.stroke()
  }
  g.fillStyle = 'white'
  g.shadowColor = '#ddfcff'
  g.shadowBlur = 9
  for (const [x, y, a, b] of [
    [-35, -42, 15, 4],
    [-14, -52, 3, 2],
    [43, 31, 5, 4],
    [-16, 58, 8, 2],
  ]) {
    g.beginPath()
    g.ellipse(x, y, a, b, x < 0 && y < 0 ? -0.62 : 0.3, 0, TAU)
    g.fill()
  }
  return g.canvas
}
// A reusable fan of caustics for the rotating plume. A pair of these can
// ride the current without sampling any pixels from the live scene.
function plume() {
  const g = surface(480, 480)
  g.translate(240, 240)
  const glow = g.createRadialGradient(0, 0, 2, 0, 0, 234)
  glow.addColorStop(0, '#ffb10000')
  glow.addColorStop(0.31, '#ffda67')
  glow.addColorStop(0.65, '#ff950c93')
  glow.addColorStop(1, '#ffdc6600')
  g.strokeStyle = glow
  for (let k = 0; k < 52; k++) {
    const path = new Path2D()
    for (let i = 0; i <= 130; i++) {
      const r = 12 + i * 1.72
      const a =
        3.48 * Math.exp((-r * r) / 23400) +
        k * 0.018 +
        0.17 * Math.sin(i * 0.074 + k * 0.048) +
        0.053 * Math.cos(i * 0.26 + k * 0.029) +
        0.013 * Math.sin(i * 0.97)
      path.lineTo(r * Math.cos(a), r * Math.sin(a))
    }
    g.lineWidth = k % 7 === 0 ? 1.5 : 5.7
    g.globalAlpha = k % 7 === 0 ? 0.68 : 0.051
    g.stroke(path)
  }
  return g.canvas
}
export function lightGlass() {
  const eddy = plume()
  const sprites = ['#3edfff', '#f66fff', ...colors].map(lens)
  const g = surface(pane * 2, depth)
  return (field: HTMLCanvasElement, data: Float32Array, count: number, f: Current) => {
    g.drawImage(field, 0, 0)
    if (f.heat > 0.01) {
      for (let j = 0; j < 2; j++) {
        g.save()
        g.beginPath()
        g.rect(j * pane, 0, pane, depth)
        g.clip()
        g.translate(j * pane + 210 + 53 * Math.sin(f.time * 1.1), 212 + 59 * Math.cos(f.time))
        g.scale(j ? -1 : 1, 1)
        g.rotate(-3.5 * f.z)
        g.globalCompositeOperation = 'lighter'
        for (let k = 0; k < 3; k++) {
          g.globalAlpha = f.heat * (0.79 - 0.14 * k)
          g.drawImage(eddy, -240, -240)
          g.rotate(TAU / 3)
        }
        g.restore()
      }
    }
    const dye = colors.indexOf(f.dye) + 2
    for (let i = 0; i < count * 6; i += 6) {
      const x = data[i],
        y = data[i + 1],
        r = data[i + 2],
        a = data[i + 4],
        s = data[i + 5]
      if (a < 0.025 || r < 0.6 || y < -r || y > depth + r) continue
      const j = x < pane ? 0 : 1
      const tint = f.win && data[i + 3] < f.win + 0.42 * f.heat ? dye : j
      g.globalAlpha = clamp(a * (0.88 + 0.12 * f.pulse))
      if (r < 3.6) {
        g.fillStyle = tint > 1 ? f.dye : '#d8f6ff'
        g.beginPath()
        g.arc(x, y, r * 0.68, 0, TAU)
        g.fill()
      } else {
        g.drawImage(sprites[tint], x - r * s, y - r / s, 2 * r * s, (2 * r) / s)
      }
    }
    g.globalAlpha = 1
    return g.canvas
  }
}
