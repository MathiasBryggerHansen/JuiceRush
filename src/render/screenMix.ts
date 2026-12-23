import type { SpinPlan } from '../fx/spin'
import { linkScreens, type Screen } from '../fx/mix'
import { MixMask } from './mixMask'

type Brush = CanvasRenderingContext2D
type Picture = { img: HTMLImageElement; x: number; y: number; w: number; h: number; focus: number }
function picture(img: HTMLImageElement, cols = 1, rows = 1, i = 0, focus = 0.5): Picture {
  return { img, x: (i % cols) / cols, y: Math.floor(i / cols) / rows, w: 1 / cols, h: 1 / rows, focus }
}

// Keep the full resolution of the glass, also when a wide scene is shown in a side panel.
function cover(g: Brush, image: Picture, w: number, h: number, x = 0, y = 0) {
  const { img, focus } = image
  const width = image.w * img.naturalWidth,
    height = image.h * img.naturalHeight
  const sw = 0.976 * Math.min(width, (height * w) / h)
  const sh = (sw * h) / w
  g.drawImage(
    img,
    image.x * img.naturalWidth + (width - sw) * 0.5,
    image.y * img.naturalHeight + (height - sh) * focus,
    sw,
    sh,
    x,
    y,
    w,
    h,
  )
}

const clamp = (x: number) => Math.max(0, Math.min(1, x))

// Two windows into one moving strip of pictures. Draw only the portion inside
// each local canvas, leaving the divider untouched.
function diagonal(
  g: Brush,
  w: number,
  h: number,
  pictures: Picture[],
  second: boolean,
  horizontal: boolean,
  reverse: boolean,
  t: number,
) {
  const pitch = 1.16
  const shift = t * t * (3 - 2 * t)
  const offset = (second ? 1 : 0) * pitch
  const slope = (reverse ? -0.64 : 0.64) * (0.62 + 0.38 * Math.sin(t * Math.PI) ** 2)
  const size = pitch + Math.abs(slope)
  g.save()
  g.scale(w, h)
  for (let i = 0; i < 3; i++) {
    const center = 0.5 + pitch * (i - shift) - offset
    // Extend the two outer pictures to the edges even when the seam tilts.
    const start = center - pitch / 2 - (i === 0 ? 1 : 0),
      end = center + pitch / 2 + (i === 2 ? 1 : 0)
    const point = (x: number, y: number) => {
      const v = y + (x - 0.5) * slope
      if (horizontal) g.lineTo(v, x)
      else g.lineTo(x, v)
    }
    g.save()
    g.beginPath()
    point(0, start - 0.003)
    point(1, start - 0.003)
    point(1, end + 0.003)
    point(0, end + 0.003)
    g.closePath()
    g.clip()
    g.scale(1 / w, 1 / h)
    if (horizontal) cover(g, pictures[i], w * size, h, w * (center - size / 2))
    else cover(g, pictures[i], w, h * size, 0, h * (center - size / 2))
    g.restore()
    g.beginPath()
    point(0, end)
    point(1, end)
    g.strokeStyle = i === 0 ? '#62ffff' : '#ffc663'
    g.shadowColor = g.strokeStyle
    g.shadowBlur = 6
    g.lineWidth = 0.024
    g.stroke()
    g.lineWidth = 0.009
    g.strokeStyle = 'white'
    g.stroke()
    g.shadowBlur = 0
  }
  g.restore()
}

export class ScreenMix {
  private masks = new MixMask()
  private images: Picture[] = []
  private linked: Screen[] = []
  private world = 1
  private progress = 0
  private alternate?: Picture
  private matte?: HTMLCanvasElement
  private aspect = 0
  private horizontal = false
  private desktop = false
  private heights: Record<Screen, number> = { top: 1, left: 1, right: 1, deck: 1 }

  resize(heights: Record<Screen, number>) {
    this.heights = heights
  }

  prepare(world: number, background: string, portraitArt: string, art: (name: string) => HTMLImageElement) {
    this.world = world
    this.alternate = picture(
      art(portraitArt),
      1,
      1,
      0,
      [0.72, 0.35, 0.27, 0.25, 0.38, 0.19, 0.28, 0.31, 0.16][world - 1],
    )
    this.images = [
      world === 1 ? picture(art('panoramas'), 1, 5) : picture(art(background), 1, 1, 0, world === 9 ? 0.21 : 0.5),
      world <= 5 ? picture(art('horizons'), 1, 5, world - 1) : picture(art('rifts'), 1, 4, world - 6),
      picture(art('portals'), 3, 3, world - 1),
    ]
  }

  begin(plan: SpinPlan, t: number, phone: boolean, protectedTargets: boolean, upgrade: boolean, special: boolean) {
    const { mix } = plan
    this.linked = linkScreens(mix, phone, protectedTargets, upgrade, special)
    this.desktop = !phone
    this.horizontal = !phone && this.linked[0] === 'left' && this.linked[1] === 'right'
    if (this.images.some((p) => !p.img.naturalWidth)) {
      this.linked = []
      return
    }
    // The transition peaks while the reels are moving. Later worlds move
    // faster and periodically carry the same wave to all four outer screens.
    const span = 0.85 - 0.23 * mix.intensity
    const center = 0.45 + (plan.offset - 0.5) * 0.11
    this.progress = clamp(0.5 + (t - center) / span)
    this.matte = undefined
  }

  // Matching panels can share a mask. Waves need the actual aspect after rotation
  // so their curls stay round even when a marquee is paired with a side panel.
  private maskFor(plan: SpinPlan, w: number, h: number) {
    const { kind, intensity } = plan.mix
    const aspect = kind === 'surf' || kind === 'wave' ? Math.max(w, h) / Math.min(w, h) : 1
    if (!this.matte || this.aspect !== aspect) {
      this.aspect = aspect
      this.matte = this.masks.draw(kind, this.progress, intensity, this.world, plan.curl === 2, aspect)
    }
    return this.matte
  }

  // The caller has already clipped this surface to reels still in motion.
  echo(g: Brush, w: number, h: number, plan: SpinPlan) {
    if (plan.mix.kind === 'cut' || !this.linked.length) return
    const power = Math.sin(Math.PI * this.progress)
    if (power < 0.01) return
    g.save()
    cover(g, this.images[2], w, h)
    g.globalCompositeOperation = 'destination-in'
    g.globalAlpha = power * 0.22 * plan.mix.intensity
    if (plan.reverse) {
      g.translate(w, 0)
      g.scale(-1, 1)
    }
    g.drawImage(this.maskFor(plan, w, h), 0, 0, w, h)
    g.restore()
  }

  draw(g: Brush, w: number, h: number, pane: Screen, plan: SpinPlan) {
    const slot = this.linked.indexOf(pane)
    if (slot < 0) return false
    const { mix, reverse } = plan
    const partner = slot % 2 === 1
    const inverse = (partner && !mix.mirrored) !== reverse
    if (mix.kind === 'cut') {
      // Match the projected image scale across windows of unequal height.
      const [a, b] = this.linked
      const scale = this.desktop ? 1 : Math.max(this.heights[a], this.heights[b]) / Math.max(1, this.heights[pane])
      g.save()
      g.translate(0, (h * (1 - scale)) / 2)
      diagonal(g, w, h * scale, this.images, slot === 1, this.horizontal, reverse, this.progress)
      g.restore()
      return true
    }
    const echo = slot > 1
    // A tall viewport would show only a tiny crop from the horizontal atlas.
    // Use the full-size vertical painting and the portal on the side pair.
    const vertical = h > w
    const alternate = this.alternate?.img.naturalWidth ? this.alternate : this.images[1]
    const side = (s: Screen) => s === 'left' || s === 'right'
    const mixed = this.desktop && side(this.linked[0]) !== side(this.linked[1])
    const tallPair = this.desktop ? vertical || mixed : echo
    const first = tallPair ? alternate : this.images[0]
    const second = tallPair ? this.images[2] : this.images[1]
    const rotate = h > w && mix.kind !== 'lines' && mix.kind !== 'split'
    const drawMask = (mask: HTMLCanvasElement) => {
      g.save()
      g.scale(w, h)
      const mirror = partner && mix.mirrored
      if ((reverse !== echo) !== mirror) {
        g.translate(1, 0)
        g.scale(-1, 1)
      }
      if (rotate) {
        g.translate(0, 1)
        g.rotate(-Math.PI / 2)
      }
      g.drawImage(mask, 0, 0, 1, 1)
      g.restore()
    }
    // Cut the foreground in place and fill the remaining alpha from behind.
    // Partners either exchange pictures or sweep into the same scene from opposite edges.
    g.save()
    g.globalCompositeOperation = 'copy'
    cover(g, inverse ? second : first, w, h)
    g.globalCompositeOperation = 'destination-in'
    drawMask(this.maskFor(plan, w, h))
    g.globalCompositeOperation = 'destination-over'
    cover(g, inverse ? first : second, w, h)
    g.globalCompositeOperation = 'source-over'
    if (mix.kind === 'wave' || mix.kind === 'surf') drawMask(this.masks.foam.canvas)
    g.restore()
    return true
  }
}
