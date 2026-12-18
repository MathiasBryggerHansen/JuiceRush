import { weather } from './world'
import starlight from '../assets/starlight.webp'
import { heartbeat, type LightWave } from '../fx/marquee'

// Coordinates in the original paintings. Follow the painted stars and fill
// the pockets of open sky between the palms, title and controls.
const landscape = [
  [600, 17], [665, 25], [694, 64], [730, 76], [738, 21], [881, 34], [947, 40],
  [984, 12], [1025, 76], [1078, 37], [1158, 112], [1194, 87], [917, 123],
  [735, 137], [689, 193], [595, 173], [499, 149], [978, 276], [1222, 275],
  [545, 111], [1117, 147], [518, 190], [454, 126], [1149, 73], [1046, 167],
  [413, 282], [359, 224], [1283, 244], [1432, 298], [211, 340], [309, 376],
  [152, 301], [1492, 384], [1246, 318], [377, 341], [1349, 365], [237, 276],
  [825, 16], [908, 11], [771, 46], [550, 152], [480, 102], [593, 129],
  [1129, 108], [811, 211], [1047, 101], [640, 174], [1017, 207],
  [748, 170], [863, 157], [949, 194], [623, 225], [897, 226], [571, 204],
]
const portrait = [
  [356, 183], [505, 199], [470, 236], [268, 361], [343, 421], [571, 393],
  [277, 474], [77, 565], [580, 640], [433, 30], [453, 71], [426, 108],
  [452, 128], [393, 146], [343, 155], [287, 157], [531, 151], [588, 137],
  [83, 386], [58, 453], [796, 447], [768, 508], [706, 565], [40, 660],
  [795, 673], [94, 744], [799, 746], [546, 322], [210, 424], [633, 367],
  [480, 17], [390, 26], [474, 88], [414, 61], [444, 10], [529, 125],
  [205, 107], [680, 109], [101, 249], [739, 242],
]

// Make two spectral fringes from the same glint once, then vary their
// separation as each star brightens without filtering the whole sky.
function fringe(star: HTMLImageElement, color: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = star.naturalWidth
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(star, 0, 0)
  ctx.globalCompositeOperation = 'multiply'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return canvas
}

export class Sunset {
  private ctx = document.querySelector<HTMLCanvasElement>('#sunset canvas')!.getContext('2d')!
  private amber = document.querySelector<HTMLElement>('#sunset .amber')!
  private reflections = document.querySelector<HTMLElement>('#sunset .reflections')!
  private beams = this.reflections.querySelectorAll('i')
  private star = new Image()
  private warm!: HTMLCanvasElement
  private cool!: HTMLCanvasElement
  private still = false
  private stars = landscape
  private time = 0
  private energy = 0
  private warmth = 0

  constructor() {
    this.star.onload = () => {
      this.warm = fringe(this.star, '#ff3524')
      this.cool = fringe(this.star, '#00ffbd')
      this.still = false
    }
    this.star.src = starlight
  }

  resize() {
    const canvas = this.ctx.canvas
    const scale = Math.min(2, devicePixelRatio)
    canvas.width = Math.round(canvas.clientWidth * scale)
    canvas.height = Math.round(canvas.clientHeight * scale)
    this.stars = matchMedia('(orientation: portrait)').matches ? portrait : landscape
    this.ctx.globalCompositeOperation = 'lighter'
    this.still = false
  }

  // Project each moving lamp head from its rounded track onto the scenery.
  reflect(inner: boolean, { x, y, color, power }: { x: number; y: number; color: number; power: number }) {
    const beam = this.beams[Number(inner)]
    beam.style.opacity = String(power)
    if (!power) return
    beam.style.color = '#' + color.toString(16).padStart(6, '0')
    beam.style.transform = `translate(${(x - 0.5) * 90}%, ${(y - 0.5) * 84}%)`
  }

  update(delta: number, reduced: boolean, power: number, legendary: boolean, victory?: number, drum?: number, front?: LightWave) {
    const winning = victory !== undefined
    const target = winning ? 1 : Math.min(1, power)
    const step = 1 - Math.exp(-delta * (target > this.energy ? 12 : 4))
    this.energy = reduced ? 0 : this.energy + (target - this.energy) * step
    // Let the sky settle after a cue. Idle bulbs still light the title.
    if (!target && this.energy < 0.001) this.energy = 0
    this.time += delta * 2.15 * this.energy
    // Let the same beat drive the sky and gold particles without speeding up the weather.
    const glow = winning ? 0.29 + heartbeat(victory) * 0.71
      : drum !== undefined ? 0.36 + 0.28 * drum
      : legendary ? 0.45 + 0.12 * Math.sin(this.time * 1.6)
      : power * 0.16
    if (reduced) this.warmth = legendary ? 0.45 : 0
    else if (winning || drum !== undefined) this.warmth = glow
    else this.warmth += (glow - this.warmth) * (1 - Math.exp(-delta * 9))
    if (!reduced && Math.abs(glow - this.warmth) < 0.001) this.warmth = glow
    weather(reduced, legendary || winning ? this.warmth : 0, victory, front)
    this.amber.style.opacity = String(this.warmth)
    this.reflections.hidden = reduced || winning || !power
    if (this.energy || !this.still) this.twinkle(front)
    this.still = !this.energy
    return this.warmth
  }

  private twinkle(front?: LightWave) {
    if (!this.warm || this.ctx.canvas.style.visibility === 'hidden') return
    const { ctx, energy, time } = this
    const { width, height } = ctx.canvas
    const mobile = this.stars === portrait
    const sourceWidth = mobile ? 852 : 1672
    const ratio = Math.max(width / sourceWidth, height / (0.45 * (mobile ? 1846 : 941)))
    const offset = (width - sourceWidth * ratio) / 2
    const scale = ratio * (mobile ? 1.55 : 1)
    const resolution = Math.min(2, devicePixelRatio)
    ctx.clearRect(0, 0, width, height)
    this.stars.forEach(([x, y], i) => {
      const phase = i * 2.4 + time * (1.7 + (i % 7) * 0.33)
      const shimmer = (0.5 + 0.5 * Math.sin(phase)) ** 3
      const pulse = front?.at((offset + x * ratio) / resolution, y * ratio / resolution) ?? 0
      const flare = shimmer + (1 - shimmer) * pulse
      const size = scale * (0.65 + (i % 5) * 0.14) * (15 + 24 * flare + energy * (12 + 29 * flare) + 24 * pulse)
      const left = offset + x * ratio - size / 2
      const top = y * ratio - size / 2
      const split = size * (0.02 + 0.038 * energy) * Math.sin(phase * 0.61)
      ctx.globalAlpha = (0.18 + energy * 0.82) * flare
      ctx.drawImage(this.warm, left + split, top - split / 2, size, size)
      ctx.drawImage(this.cool, left - split, top + split / 2, size, size)
      ctx.globalAlpha = 0.22 + 0.51 * flare + 0.27 * energy
      ctx.drawImage(this.star, left, top, size, size)
    })
  }
}
