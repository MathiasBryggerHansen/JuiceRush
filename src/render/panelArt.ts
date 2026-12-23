const sources = import.meta.glob('../assets/hd/*.webp', { eager: true, import: 'default' }) as Record<
  string,
  string
>
const pictures = new Map<string, HTMLImageElement>()
export function art(name: string) {
  const src = sources['../assets/hd/' + name + '.webp'] || name
  if (!pictures.has(src)) {
    const img = new Image()
    img.src = src
    pictures.set(src, img)
  }
  return pictures.get(src)!
}

export const clamp = (v: number) => Math.min(1, Math.max(0, v))
export const frac = (v: number) => v - Math.floor(v)
export const random = (n: number) => frac(19376 * Math.sin(n * 439 + 223))
export const TAU = Math.PI * 2
export type Brush = CanvasRenderingContext2D

export function sprite(
  g: Brush,
  name: string,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const img = art(name)
  if (img.naturalWidth)
    g.drawImage(img, sx * img.width, sy * img.height, sw * img.width, sh * img.height, x, y, w, h)
}

export function flare(g: Brush, x: number, y: number, r: number, c: string, p: number) {
  if (p <= 0) return
  const shade = g.createRadialGradient(x, y, 0, x, y, r)
  shade.addColorStop(0, c)
  shade.addColorStop(1, c + '00')
  g.save()
  g.globalCompositeOperation = 'lighter'
  g.globalAlpha *= clamp(p)
  g.fillStyle = shade
  g.fillRect(x - r, y - r, 2 * r, 2 * r)
  g.restore()
}

export function caption(g: Brush, text: string, x: number, y: number, size: number, width: number, ink: string) {
  g.save()
  g.font = 'italic 900 ' + size + 'px Exo, sans-serif'
  g.textAlign = 'center'
  g.lineJoin = 'round'
  g.shadowColor = ink
  g.shadowBlur = size * 0.22
  g.strokeStyle = '#100729'
  g.lineWidth = size * 0.135
  g.strokeText(text, x, y, width)
  const fill = g.createLinearGradient(0, y - size, 0, y)
  fill.addColorStop(0, '#fff')
  fill.addColorStop(0.55, '#ffffee')
  fill.addColorStop(1, ink)
  g.fillStyle = fill
  g.fillText(text, x, y, width)
  g.restore()
}
