import { art, clamp, type Brush } from './panelArt'
// Bake a specular response from the existing gold and blue lettering once.
let logoMap: HTMLCanvasElement | undefined
export function sheen(g: Brush, w: number, h: number, t: number, hit: number) {
  const W = 490,
    H = 96,
    left = 685,
    top = 13
  if (!logoMap) {
    const src = art('spin-concept')
    if (!src.naturalWidth) return
    logoMap = document.createElement('canvas')
    logoMap.width = W
    logoMap.height = H
    const c = logoMap.getContext('2d')!
    c.drawImage(src, left, top, W, H, 0, 0, W, H)
    const image = c.getImageData(0, 0, W, H),
      d = image.data
    const mask = new Float32Array(W * H)
    for (let i = 0; i < mask.length; i++) {
      const x = i % W
      mask[i] = clamp((d[4 * i + 1] - 65) / 154) * clamp(((x < 246 ? d[4 * i] : d[4 * i + 2]) - 105) / 135)
    }
    for (let i = 0; i < mask.length; i++) {
      const k = 4 * i,
        y = (i / W) | 0,
        x = i % W
      const edge = clamp(1.7 * mask[i] - (mask[i - W * 3] || 0) - 0.5 * (mask[i - 3] || 0))
      d[k] = x < 246 ? 255 : 174
      d[k + 1] = x < 246 ? 192 : 243
      d[k + 2] = x < 246 ? 84 : 255
      d[k + 3] = 255 * mask[i] * (0.18 + 0.63 * edge) * clamp((88 - y) / 12)
    }
    c.putImageData(image, 0, 0)
  }
  const scale = w / 1824
  g.save()
  g.translate(w * 0.5, h * 0.5)
  g.scale(scale, scale)
  g.translate(-931, -75)
  g.globalCompositeOperation = 'lighter'
  const peak = (age: number, span: number) => Math.exp(-((age / span) ** 2))
  const flash = (x: number, y: number, age: number, warm: boolean, amplitude: number, angle: number) => {
    if (age < -0.42 || age > 0.76) return
    const k = peak(age, age < 0 ? 0.105 : 0.185) * amplitude
    const bloom = peak(age - 0.02, age < 0 ? 0.18 : 0.29) * amplitude
    const hue = warm ? '#ff8b16' : '#12cfff'
    const lobe = 62 + 33 * bloom
    const x0 = Math.max(left, x - lobe),
      x1 = Math.min(left + W, x + lobe)
    for (let a = Math.floor(x0); a < x1; a += 2) {
      const glow = peak(a - x - 18 * age, 34) * clamp((warm ? 931 - a : a - 931) / 12)
      g.globalAlpha = clamp(bloom * glow * 1.25)
      g.drawImage(logoMap!, a - left, 0, 2, H, a, top, 2, H)
    }
    g.save()
    g.translate(x, y)
    g.rotate(angle + age * 0.64)
    const shine = (r: number, b: number, color: string, power: number) => {
      const fog = g.createRadialGradient(0, 0, 0, 0, 0, 1)
      fog.addColorStop(0, color)
      fog.addColorStop(0.24, color + '9c')
      fog.addColorStop(0.53, color + '37')
      fog.addColorStop(1, color + '00')
      g.save()
      g.scale(r, b)
      g.globalAlpha = clamp(power)
      g.fillStyle = fog
      g.fillRect(-1, -1, 2, 2)
      g.restore()
    }
    shine(39, 22, hue, 0.82 * bloom)
    shine(10 + 5 * k, 9 + 4 * k, '#fffae4', 0.89 * k)
    shine(10 + 32 * k, 1.95, '#fffaff', k)
    shine(1.8, 6 + 19 * k, '#fffaff', k)
    g.restore()
  }
  flash(776, 39, t - 0.52, true, 1.05, 0.14)
  flash(1079, 44, t - 1.22, false, 0.85, -0.27)
  if (hit >= 0) {
    flash(949, 48, hit - 0.14, false, 1, 0.05)
    flash(865, 83, hit - 0.36, true, 0.85, -0.26)
    flash(1126, 42, hit - 2.27, false, 0.86, 0.18)
  }
  g.restore()
}
