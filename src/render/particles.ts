import drops from '../assets/falls-drops.webp'
import type { LightWave } from '../fx/marquee'

const sheets = import.meta.glob('../assets/particles-*.webp', { eager: true, import: 'default' })
const sheet = new Image()
let gold = 0

export function loadParticles(world: number) {
  sheet.src = world === 2 ? drops : String(sheets['../assets/particles-' + world + '.webp'])
  gold = 0
}

// Keep the distribution independent of the run's randomness. Concentrate
// some paths near the edges where the cabinet won't obscure the scenery.
const paths = Array.from({ length: 78 }, (_, i) => {
  const u = (i * 0.75488 + 0.37) % 1
  const edge = 0.009 + 0.073 * u
  return {
    x: i % 3 ? u : i % 2 ? edge : 1 - edge,
    start: (i * 0.413 + 0.12) % 1,
    depth: (i * 0.618) % 1,
    variant: i % 4,
  }
})

export function drawParticles(
  ctx: CanvasRenderingContext2D,
  world: number,
  w: number,
  h: number,
  time: number,
  surge: number,
  elapsed: number,
  light?: LightWave,
) {
  if (!sheet.complete || !sheet.naturalWidth) return
  // Both rows have matching silhouettes. Follow victory beats immediately
  // and let the golden highlights decay after the lamps settle.
  gold = Math.max(Math.min(1, surge * 1.65), gold * Math.exp(-elapsed * 6))
  if (gold < 0.01) gold = 0
  const scale = Math.min(1, 0.6 + w / 2800)
  const count = world === 2 ? paths.length : world === 1 ? 36 : 52
  for (let i = 0; i < count; i++) {
    const { x, start, depth, variant } = paths[i]
    const wave = time * (0.8 + depth) + start * 51
    const sign = start < 0.5 ? 1 : -1
    let size = (5 + 8 * depth * depth) * scale
    let speed = 0.03 + depth * 0.05
    let angle = 0
    let dx = 0
    let opacity = 0.4 + 0.43 * depth + 0.12 * Math.sin(wave * 2)
    switch (world) {
      case 1: // Petals tumble and rock as they descend.
        angle = wave * sign * 0.55
        dx = 13 * Math.sin(wave * 0.65)
        break
      case 2: // Keep the smaller drops on strictly vertical paths.
        size = (4 + 8 * depth * depth) * scale
        speed = 0.09 + depth * 0.17 + (variant === 2 ? 0.1 : 0)
        break
      case 3: // Small hot cinders rise rapidly.
        speed *= variant === 2 ? 3 : 1.8
        dx = 4 * Math.sin(wave * 2)
        angle = 0.21 * Math.sin(wave)
        size *= 0.8
        break
      case 4: // Fireflies and spores meander and brighten independently.
        dx = 16 * Math.sin(wave) + 4 * Math.sin(wave * 2.7)
        angle = 0.32 * Math.cos(wave)
        opacity *= 0.74 + 0.26 * Math.sin(wave * 3)
        break
      case 5: // Slow buoyant clouds and feathers.
        speed *= 0.65
        dx = 14 * Math.sin(wave * 0.45)
        angle = (variant === 1 ? 0.06 : 0.52) * Math.sin(wave)
        break
      case 6: // Tumbling jade blocks.
        angle = sign * wave * 0.75
        break
      case 7: // Short bursts of electricity.
        speed *= 1.5
        opacity *= 0.35 + 0.65 * Math.sin(wave * 2) ** 4
        break
      case 8: // Light catches the facets as the prisms spin.
        angle = sign * wave
        opacity *= 0.78 + 0.22 * Math.cos(angle * 4)
        break
      case 9: // Plasma curls around the eclipse.
        angle = sign * wave * 0.5
        dx = 20 * Math.sin(angle)
        break
    }

    const phase = (start + time * speed) % 1
    const falling = world === 1 || world === 2 || world === 6
    const progress = world === 2 ? phase * (0.78 + 0.22 * phase) : falling ? phase : 1 - phase
    const cx = x * w + dx
    const cy = progress * (h + size) - size / 2
    const flash = light?.at(cx, cy) ?? 0
    size *= 1 + flash * (world === 2 ? 0.35 : 0.85)
    opacity += flash * 0.4
    const left = cx - size / 2
    const top = cy - size / 2
    if (angle) {
      ctx.save()
      ctx.translate(left + size / 2, top + size / 2)
      ctx.rotate(angle)
    }
    const px = angle ? -size / 2 : left
    const py = angle ? -size / 2 : top
    if (gold < 1) {
      ctx.globalAlpha = opacity * (1 - gold)
      ctx.drawImage(sheet, variant * 64, 0, 64, 64, px, py, size, size)
    }
    if (gold) {
      ctx.globalAlpha = Math.min(1, (opacity + 0.25) * gold)
      ctx.drawImage(sheet, variant * 64, 64, 64, 64, px, py, size, size)
    }
    if (angle) ctx.restore()
  }
}
