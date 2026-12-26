import { victoryBeat } from '../audio/timing'
import { heartbeat } from '../fx/marquee'

type Brush = CanvasRenderingContext2D
export type Lens = { draw: (alpha: number, paint: (g: Brush, w: number, h: number) => void) => void }
const { PI, sin, cos } = Math
const tau = 2 * PI
const clip = (x: number) => Math.max(0, Math.min(1, x))
const frac = (x: number) => x - Math.floor(x)
const rand = (i: number) => frac(7243 * sin(i * 9.73 + 5))
const smooth = (x: number) => clip(x) ** 2 * (3 - 2 * clip(x))

// Release the glass and the payout together before the two-bar overlay clears.
export const legendaryFade = (beats: number) => smooth((8 - beats) / 1.5)

// The generated top strip has a black background for screen blending.
// The bottom strip is the full-width phoenix or crown.
function strip(g: Brush, img: HTMLImageElement, logo: boolean, x: number, y: number, w: number, h: number) {
  if (!img.naturalWidth) return
  g.drawImage(img, 0, (logo ? 0 : img.height / 2) + 2, img.width, img.height / 2 - 4, x, y, w, h)
}

function glow(g: Brush, x: number, y: number, r: number, color: string, power: number) {
  const fill = g.createRadialGradient(x, y, 0, x, y, r)
  fill.addColorStop(0, color)
  fill.addColorStop(1, color + '00')
  g.save()
  g.globalAlpha *= clip(power)
  g.fillStyle = fill
  g.fillRect(x - r, y - r, 2 * r, 2 * r)
  g.restore()
}

// Separate particles have individual launch velocities, spin and depth.
// Coins turn edge-on; facets and feathers tumble as they fall back down.
export function treasure(
  g: Brush,
  img: HTMLImageElement,
  royal: boolean,
  index: number,
  x: number,
  y: number,
  size: number,
  turn: number,
  alpha: number,
) {
  if (!img.naturalWidth || alpha <= 0) return
  const cell = img.width / 4,
    row = img.height / 2
  const coin = !royal && index < 2
  const tilt = coin ? Math.abs(cos(turn * 1.9)) : 1
  const column = coin ? (tilt > 0.72 ? 0 : 1) : index
  g.save()
  g.globalCompositeOperation = 'screen'
  g.globalAlpha *= clip(alpha)
  g.translate(x, y)
  g.rotate(turn)
  g.scale(Math.max(0.12, coin && column === 1 ? tilt * 1.38 : tilt), 1)
  g.drawImage(
    img,
    column * cell + 2,
    (royal ? row : 0) + 2,
    cell - 4,
    row - 4,
    -size / 2,
    -size / 2,
    size,
    size,
  )
  g.restore()
}

export function fountain(
  g: Brush,
  img: HTMLImageElement,
  w: number,
  h: number,
  royal: boolean,
  beats: number,
  side: boolean,
) {
  const size = Math.min(w, h)
  for (let i = 0; i < (side ? 42 : 58); i++) {
    const age = beats - 2 * (i % 4) - 0.35 * rand(i + 9)
    if (age < 0 || age > 3.4) continue
    const dir = Math.floor(i / 4) % 2 ? 1 : -1
    const speed = 0.12 + 0.26 * rand(i + 71)
    const x = w * (0.5 + dir * (side ? (0.07 + rand(i + 52) * 0.36) * sin(age * 1.95 + i) : speed * age))
    const rise = (side ? 1.52 : 0.76) + rand(i) * 0.83
    const y = h * ((side ? 1.14 : 0.58) - age * rise + age * age * (0.57 + rand(i + 2) * 0.39))
    const d = size * (0.1 + 0.17 * rand(i + 57)) * (0.78 + age * 0.3)
    if (y < -d || y > h + d || x < -d || x > w + d) continue
    const spin = dir * (i + age * (1.9 + rand(i + 43) * 3.2))
    treasure(g, img, royal, (i + Math.floor(i / 4)) % 3, x, y, d, spin, clip(age * 8) * clip(3.4 - age))
  }
}

// Every downbeat launches a new expanding front. Royal uses nested hexagons,
// Legendary uses a circular shock wave with tapered rays.
export function shock(g: Brush, w: number, h: number, royal: boolean, beats: number, ink: string) {
  const unit = Math.min(w, h)
  const phase = frac(beats)
  g.save()
  g.translate(w / 2, h / 2)
  g.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 38; i++) {
    const a = (tau * i) / 38 + 0.14 * sin(i + beats * 0.78)
    const d = frac(phase + rand(i))
    const r = (0.24 + d * d * 0.93) * Math.max(w, h)
    const x = r * cos(a),
      y = r * sin(a)
    g.globalAlpha = sin(d * PI) ** 2 * 0.52
    g.beginPath()
    g.moveTo(x * 0.47, y * 0.47)
    g.lineTo(x - y * 0.009, y + x * 0.009)
    g.lineTo(x + y * 0.009, y - x * 0.009)
    g.fillStyle = i % 4 ? ink : '#ffffff'
    g.fill()
  }
  for (let i = 0; i < 2; i++) {
    const q = (phase + i) * 0.5
    const r = unit * (0.06 + 0.88 * q ** 0.74)
    g.beginPath()
    if (royal) {
      for (let j = 0; j < 6; j++) {
        const a = (j * PI) / 3 + beats * 0.29 + (i * PI) / 6
        g.lineTo(r * cos(a), r * sin(a))
      }
      g.closePath()
    } else g.arc(0, 0, r, 0, tau)
    g.strokeStyle = ink
    g.lineWidth = unit * 0.028
    g.globalAlpha = 0.25 * (1 - q)
    g.stroke()
    g.lineWidth = Math.max(0.9, unit * 0.006)
    g.globalAlpha = 0.95 * (1 - q)
    g.stroke()
  }
  g.restore()
}

export function victoryWings(
  g: Brush,
  hero: HTMLImageElement,
  w: number,
  h: number,
  peak: number,
  opening: number,
) {
  // Continue each wing into the extreme edges of a desktop marquee.
  const scale = 1 + 0.09 * peak + 0.24 * opening
  const width = Math.min(w * 1.1, 3.8 * h) * scale
  const height = h * scale
  const x = (w - width) / 2,
    y = (h - height) / 2
  strip(g, hero, false, x, y, width, height)
  if (x > 0 && hero.naturalWidth) {
    // Feather the two outer edges into a magnified crop of the same art.
    const mask = g.createLinearGradient(x, 0, x + width, 0)
    mask.addColorStop(0, 'transparent')
    mask.addColorStop(0.19, '#000')
    mask.addColorStop(0.81, '#000')
    mask.addColorStop(1, 'transparent')
    g.globalCompositeOperation = 'destination-in'
    g.fillStyle = mask
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'destination-over'
    for (const side of [0, 1]) {
      g.save()
      if (side) {
        g.translate(w, 0)
        g.scale(-1, 1)
      }
      g.drawImage(
        hero,
        0,
        hero.height * 0.504,
        hero.width * 0.28,
        hero.height * 0.49,
        0,
        y,
        w / 2 + 1,
        height,
      )
      g.restore()
    }
    g.globalCompositeOperation = 'source-over'
  }
  return { width, x }
}

export function paintVictory(
  panels: Lens[],
  royal: boolean,
  beats: number,
  hero: HTMLImageElement,
  items: HTMLImageElement,
  water?: import('./liquidCue').LiquidPaint,
) {
  const [top, left, board, right, deck] = panels
  const hit = heartbeat(beats * victoryBeat)
  const ink = royal ? '#33eaff' : '#ffb317'
  const shade = royal ? '#090729' : '#2c020a'
  const fade = royal ? smooth((8 - beats) * 1.7) : legendaryFade(beats)
  const finale = smooth((beats - 3.5) * 2) * smooth((6 - beats) * 2)
  const peak = hit * (1 + 0.25 * finale)
  const opening = 1 - smooth(beats * 1.7)
  top.draw(fade, (g, w, h) => {
    const { width, x } = victoryWings(g, hero, w, h, peak, opening)
    water?.(g, w, h, 0, 0.49)
    for (const sign of [-1, 1]) {
      const px = w / 2 + sign * width * (royal ? 0.22 : 0.038)
      treasure(g, items, royal, 3, px, h * (royal ? 0.49 : 0.45), h * (0.27 + 0.54 * peak), beats * 0.7, 0.9)
      if (x > h) {
        const cx = w / 2 + sign * w * 0.35
        treasure(
          g,
          items,
          royal,
          royal ? 0 : 2,
          cx,
          h * 0.5,
          h * (0.88 + 0.4 * peak),
          sign * 0.34 * sin(beats * 2),
          1,
        )
      }
    }
    g.globalCompositeOperation = 'screen'
    glow(g, w / 2, h / 2, h, ink, 0.29 * peak)
  })
  for (const [i, lens] of [left, right].entries()) {
    // Return the completed target counts before the payout flies to the tanks.
    lens.draw(fade * (i ? smooth((5.65 - beats) * 1.6) : 1), (g, w, h) => {
      g.fillStyle = shade
      g.fillRect(0, 0, w, h)
      if (i) {
        g.translate(w, 0)
        g.scale(-1, 1)
      }
      if (hero.naturalWidth) {
        const wide = w > h,
          zoom = 1 + 0.14 * peak
        const crop = wide ? 0.41 : 0.175
        g.drawImage(
          hero,
          hero.width * (0.026 + 0.025 * sin(beats * 1.4)),
          hero.height * (wide ? 0.66 : 0.51),
          hero.width * crop,
          hero.height * (wide ? 0.23 : 0.48),
          (w * (1 - zoom)) / 2,
          (h * (1 - zoom)) / 2,
          w * zoom,
          h * zoom,
        )
      }
      g.fillStyle = shade + '63'
      g.fillRect(0, 0, w, h)
      water?.(g, w, h, i ? 3 : 1, 0.85)
      shock(g, w, h, royal, beats, ink)
      fountain(g, items, w, h, royal, beats, true)
      const size = Math.min(w, h) * (1 + 0.29 * peak)
      const angle = (royal ? 0.25 : 0.34) * sin(beats * 1.65)
      treasure(
        g,
        items,
        royal,
        royal ? Math.floor(beats / 2) % 2 : 0,
        w * 0.5,
        h * (0.5 + 0.08 * sin(beats * PI)),
        size,
        angle,
        1,
      )
      treasure(g, items, royal, 3, w * 0.5 - size * 0.22, h * 0.38, size * 0.56, beats, 0.52 + hit * 0.48)
    })
  }
  // Composite onto opaque artwork before fading the entire panel back to
  // the reels. Screen blending against a translucent canvas leaves black edges.
  const title = smooth((5.95 - beats) * 1.45)
  board.draw(title, (g, w, h) => {
    g.fillStyle = shade
    g.fillRect(0, 0, w, h)
    g.globalAlpha = 0.28 + 0.12 * peak
    const zoom = 1.35 + 0.13 * peak
    strip(g, hero, false, (w * (1 - zoom)) / 2, (h * (1 - zoom)) / 2, w * zoom, h * zoom)
    g.globalAlpha = 1
    shock(g, w, h, royal, beats, ink)
    fountain(g, items, w, h, royal, beats, false)
    // The first hit lands the title; beat five punches it forward a second time.
    const scale = 0.86 + 0.105 * peak + 0.044 * finale - 0.29 * opening
    const width = w * scale,
      height = width / 3
    glow(g, w / 2, h / 2, w * 0.61, '#09001b', 1)
    g.globalCompositeOperation = 'screen'
    if (hero.naturalWidth) strip(g, hero, true, (w - width) / 2, (h - height) / 2, width, height)
    else {
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = ink
      g.font = 'italic 900 ' + width * 0.14 + 'px Exo, sans-serif'
      g.fillText(royal ? 'ROYAL WIN' : 'LEGENDARY WIN', w / 2, h / 2, width)
    }
    const pos = frac(beats * 0.5)
    treasure(
      g,
      items,
      royal,
      3,
      w / 2 + width * (pos - 0.5) * 0.88,
      h / 2 - height * 0.18,
      h * (0.42 + 0.32 * peak),
      beats,
      Math.sin(pos * PI),
    )
  })
  deck.draw(fade, (g, w, h) => {
    g.fillStyle = shade
    g.fillRect(0, 0, w, h)
    water?.(g, w, h, 4)
    for (const sign of [-1, 1]) {
      g.save()
      g.translate(w * (0.5 + sign * 0.43), h / 2)
      g.rotate(beats * (royal ? 0.42 : -0.3) * sign)
      g.translate(-h, -h)
      shock(g, h * 2, h * 2, royal, beats, ink)
      const size = Math.min(w * 0.117, h * (0.9 + 0.38 * peak))
      treasure(g, items, royal, royal ? 2 : 0, h, h, size, beats * 0.76, 1)
      g.restore()
    }
    g.globalCompositeOperation = 'screen'
    const reach = 0.45 * frac(beats)
    for (const sign of [-1, 1]) glow(g, w * (0.5 + sign * reach), h / 2, h * 0.85, ink, 0.22 + 0.38 * hit)
  })
}
