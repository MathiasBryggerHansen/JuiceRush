import { Container, Sprite, Texture } from 'pixi.js'
import bulbArt from '../assets/cabinet/bulbs.webp'
import rimArt from '../assets/marquee-rim.webp'
import type { Effects } from '../fx/effects'
import { beatPeriod, drumPulse, lampBeat, lampRow, lightWave, titleSweep, wrap } from '../fx/marquee'
import { challengeDuration, victoryBeat } from '../audio/timing'
import { Sunset } from './sunset'

type Cue = 'idle' | 'intro' | 'spin' | 'challenge' | 'pour' | 'win'
type Box = { x: number; y: number; width: number; height: number }
const gold = 0xffae38
const ice = 0x37deff

// Bright bevels on J, I, E and R, S, H in normalized marquee coordinates.
const reflections = [
  [[0.08, 0.71], [0.266, 0.346], [0.451, 0.348]],
  [[0.561, 0.347], [0.731, 0.68], [0.904, 0.71]],
]

function sprite(layer: Container, texture: Texture, size: number) {
  const s = layer.addChild(new Sprite(texture))
  s.anchor.set(0.5)
  s.width = s.height = size
  return s
}

// The generated light pass is on black. Unpremultiply it once so the
// painted bloom can extend into the sky without a dark rectangular backing.
function rimTexture(image: HTMLImageElement) {
  const rim = document.createElement('canvas')
  rim.width = image.naturalWidth / 2
  rim.height = image.naturalHeight / 2
  const ctx = rim.getContext('2d')!
  ctx.drawImage(image, 0, 0, rim.width, rim.height)
  const pixels = ctx.getImageData(0, 0, rim.width, rim.height)
  const { data } = pixels
  for (let i = 0; i < data.length; i += 4) {
    const peak = Math.max(data[i], data[i + 1], data[i + 2])
    data[i + 3] = peak > 6 ? peak : 0
    if (!data[i + 3]) continue
    for (let j = i; j < i + 3; j++) data[j] *= 255 / peak
  }
  ctx.putImageData(pixels, 0, 0)
  return rim
}

// Keep the glass, light spill and moving highlights in separate batches.
function row(frame: Box, inner: boolean, bulb: Texture, fx: Effects['textures'], glass: Container, glow: Container) {
  const { path, count, size, inset } = lampRow(frame.width, frame.height, inner)
  const lamps = Array.from({ length: count }, (_, i) => {
    const turn = (i + (inner ? 0.5 : 0)) / count
    const p = path.point(turn)
    const lens = sprite(glass, bulb, size * .82)
    const halo = sprite(glow, fx.flare, size * 2.8)
    // Leave the palm-shaped corners and the two glass pipes uncovered.
    const dx = Math.min(p.x, frame.width - p.x)
    const dy = Math.min(p.y, frame.height - p.y)
    lens.visible = halo.visible = dx > frame.width * .102 ||
      (dy > frame.width * .092 && (inner || Math.abs(p.y - frame.height / 2) > frame.height * .18))
    lens.position.set(frame.x + p.x, frame.y + p.y)
    halo.position.copyFrom(lens.position)
    return { turn, lens, halo }
  })
  const trail = Array.from({ length: 28 }, () => sprite(glow, fx.flare, size))
  const star = sprite(glow, fx.spark, size * 2.45)
  const top = lamps.filter(({ halo }) => halo.visible && halo.y <= frame.y + inset + 0.5)
  // Reflect the top bank into the curved lip of the glass. Both the board
  // inset and the lamp pitch scale with the width of the machine.
  const glints = top.map(({ halo }) => {
    const image = sprite(glow, fx.flare, size * 1.55)
    const x = (halo.x - frame.x) / frame.width - .5
    image.height = size * .72
    image.position.set(halo.x, frame.y + frame.width * .04 + size * ((inner ? .55 : 1.05) - 1.5 * x * x))
    return { halo, image }
  })
  const beam = { x: 0, y: 0, color: gold, power: 0 }
  return { inner, lamps, top, glints, path, frame, trail, star, size, beam, stillTint: -1 }
}

export class Lights {
  readonly layer = new Container()
  victoryTime?: number
  private glass = this.layer.addChild(new Container())
  private glow = this.layer.addChild(new Container())
  private rows: ReturnType<typeof row>[] = []
  private bulb = new Image()
  private lenses = new Map<number, Texture>()
  private highlights = new Map<number, HTMLCanvasElement>()
  private logo!: Box
  private reflection = document.querySelector<HTMLCanvasElement>('.reel-light')!.getContext('2d')!
  private rim!: HTMLCanvasElement
  private shine = Array.from(document.querySelectorAll<HTMLElement>('.shine'))
  private titleClock?: () => number
  private glint: Sprite
  private ray: Sprite
  private cue: Cue = 'idle'
  private duration = 0
  private age = 0
  private drumClock?: () => number | undefined
  private beat = victoryBeat
  private panel = document.querySelector<HTMLElement>('#legendary')!
  tension = 0
  private clock = 0
  private cabinet = document.querySelector('main')!
  private sunset = new Sunset()

  constructor(private fx: Effects['textures']) {
    this.glow.blendMode = 'add'
    this.glint = sprite(this.layer, fx.spark, 1)
    this.ray = sprite(this.layer, fx.flare, 1)
    this.glint.blendMode = this.ray.blendMode = 'add'
    this.glint.visible = this.ray.visible = false
  }

  async load() {
    this.bulb.src = bulbArt
    const logo = document.querySelector<HTMLImageElement>('.logo')!
    const rim = new Image()
    rim.src = rimArt
    await Promise.all([this.bulb.decode(), logo.decode(), rim.decode()])
    this.rim = rimTexture(rim)
    this.reflection.canvas.width = this.rim.width
    this.reflection.canvas.height = this.rim.height
  }

  // Keep the original brass socket and specular highlights. Recolor only
  // the glass, once per palette color, and share it across the entire row.
  private lens(color: number) {
    const cached = this.lenses.get(color)
    if (cached) return cached
    const canvas = document.createElement('canvas')
    const size = this.bulb.naturalWidth
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(this.bulb, 0, 0)
    if (color !== gold) {
      ctx.globalCompositeOperation = 'color'
      ctx.fillStyle = '#' + color.toString(16).padStart(6, '0')
      ctx.arc(size / 2, size / 2, size * 0.404, 0, 2 * Math.PI)
      ctx.fill()
    }
    const texture = Texture.from(canvas)
    texture.source.autoGenerateMipmaps = true
    texture.source.mipmapFilter = 'linear'
    this.lenses.set(color, texture)
    return texture
  }

  resize(frame: Box, logo: Box) {
    this.sunset.resize()
    this.logo = logo
    for (const layer of [this.glass, this.glow])
      for (const s of layer.removeChildren()) s.destroy()
    this.rows = [false, true].map((inner) => row(frame, inner, this.lens(gold), this.fx, this.glass, this.glow))
  }

  get active() {
    return this.cue !== 'idle' || !!this.titleClock || this.victoryTime !== undefined
  }

  play(cue: Cue, duration = 0, clock?: () => number | undefined, beat = victoryBeat) {
    if (this.cue === 'challenge') {
      this.panel.classList.remove('drums')
      this.panel.style.removeProperty('--drum-glow')
    }
    if (cue === 'challenge') this.panel.classList.add('drums')
    this.drumClock = clock
    this.beat = beat
    this.cue = cue
    this.duration = duration
    this.age = 0
  }

  startTitle(clock: () => number) {
    this.titleClock = clock
  }

  private reflectLamps(reduced: boolean, warmth: number) {
    if (!this.logo.width) return
    if (reduced && this.rows.every((row) => row.stillTint === row.beam.color)) return
    const ctx = this.reflection
    const { width, height } = ctx.canvas
    const scale = width / this.logo.width
    ctx.clearRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'lighter'
    // Share the scenery's amber fade, including its release after a win.
    ctx.globalAlpha = warmth * 0.5
    ctx.fillStyle = '#ffae38'
    ctx.fillRect(0, 0, width, height)
    for (const row of this.rows) {
      const { beam, frame } = row
      row.stillTint = reduced ? beam.color : -1
      const spot = this.highlight(beam.color)
      const radius = 4 * row.size * scale
      // Spread the current frame's light across adjacent letters without
      // delaying it. Reserve some brightness for the leading spark.
      for (const { halo } of row.top) {
        const x = (halo.x - this.logo.x) * scale
        if (x < -radius || x > width + radius) continue
        ctx.globalAlpha = Math.min(0.35, 3.8 * halo.alpha ** 2) * (1 - 0.64 * beam.power)
        ctx.drawImage(spot, x - radius, -0.32 * height, 2 * radius, 2.2 * height)
      }
      if (beam.power > 0) {
        const x = (frame.x + beam.x * frame.width - this.logo.x) * scale
        ctx.globalAlpha = beam.power * (1 - beam.y) ** 2
        ctx.drawImage(spot, x - width * 0.33, -0.32 * height, width * 0.66, 2.2 * height)
      }
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(this.rim, 0, 0)
    ctx.globalCompositeOperation = 'source-atop'
    ctx.globalAlpha = 0.88
    ctx.drawImage(this.rim, 0, 0)
    ctx.globalAlpha = 1
  }

  private highlight(tint: number) {
    const cached = this.highlights.get(tint)
    if (cached) return cached
    const spot = document.createElement('canvas')
    const flare = this.fx.flare.source.resource as HTMLCanvasElement
    spot.width = spot.height = flare.width
    const ctx = spot.getContext('2d')!
    ctx.drawImage(flare, 0, 0)
    ctx.globalCompositeOperation = 'source-in'
    ctx.fillStyle = '#' + tint.toString(16).padStart(6, '0')
    ctx.fillRect(0, 0, spot.width, spot.height)
    this.highlights.set(tint, spot)
    return spot
  }

  private title(seconds: number) {
    const { x, y, width, height } = this.logo
    this.glint.visible = this.ray.visible = false
    this.shine.forEach((s, i) => {
      const t = titleSweep(seconds, i)
      if (t <= 0 || t >= 1) {
        s.style.opacity = '0'
        return
      }
      const light = Math.sin(t * Math.PI)
      const center = 0.5 * i + t * 0.66 - 0.08
      s.style.opacity = String(light)
      s.style.backgroundPositionX = (100 * (1.1 - center)) / 1.2 + '%'
      // The light moves, but each glint stays on the edge that caught it.
      for (const [u, v] of reflections[i]) {
        const tilt = (v - 0.5) * height / width * Math.tan(Math.PI / 9)
        const distance = (center - u - tilt) / 0.065
        if (Math.abs(distance) >= 1) continue
        const flash = light * (1 - distance * distance) ** 2
        this.glint.visible = this.ray.visible = true
        this.ray.position.set(x + width * u, y + height * v)
        this.ray.tint = i ? ice : gold
        this.ray.width = width * 0.29
        this.ray.height = height * 0.046
        this.ray.alpha = flash * 0.8
        this.glint.position.copyFrom(this.ray.position)
        this.glint.width = this.glint.height = height * 0.26 * Math.sqrt(flash)
        this.glint.alpha = flash
        this.glint.rotation = distance * 0.45
        break
      }
    })
  }

  update(delta: number, reduced: boolean, effectPower: number) {
    this.clock += delta
    this.age = this.drumClock?.() ?? this.age + delta
    if (this.cue !== 'idle' && (reduced || this.age >= this.duration)) this.play('idle')
    if (this.titleClock) {
      const seconds = reduced ? Infinity : this.titleClock()
      this.title(seconds)
      if (seconds >= 2.26) this.titleClock = undefined
    }
    const legendary = this.cabinet.classList.contains('legend-mode')
    const overflow = this.cabinet.classList.contains('overflow-mode')
    const progress = this.duration ? this.age / this.duration : 0
    const fade = Math.max(0, Math.min(1, (this.duration - this.age) / 0.25))
    const strength = 0.25 + 0.75 * this.tension
    // Scale only the beat-driven effects, keeping the reel clock in real seconds.
    const drumTime = (this.age - challengeDuration) * victoryBeat / this.beat
    const pulse = this.cue === 'challenge' ? drumPulse(challengeDuration + drumTime) * strength : 0
    const waveTime = this.victoryTime ?? (this.cue === 'challenge' ? drumTime : undefined)
    const front = !reduced && waveTime !== undefined && this.rows.length
      ? lightWave(this.rows[0].frame, waveTime, this.victoryTime === undefined ? strength : 1, waveTime >= 0)
      : undefined
    if (this.cue === 'challenge') this.panel.style.setProperty('--drum-glow', String(0.35 + 0.65 * pulse))
    for (const row of this.rows) {
      const { inner, lamps, path, frame, trail, star, size } = row
      if (!inner) {
        const bloom = front ? front.intensity * Math.max(0, 1 - front.radius / (size * 15)) : 0
        const diameter = size * (2.8 + 2.4 * bloom)
        if (lamps[0].halo.width !== diameter)
          for (const { halo } of lamps) halo.width = halo.height = diameter
      }
      if (this.victoryTime !== undefined && !reduced) {
        const time = this.victoryTime
        const swap = Math.floor(time / beatPeriod) % 2 === Number(inner)
        const warm = swap ? 0xffdb55 : 0xff527e
        const cool = swap ? ice : 0xffdb55
        const a = this.lens(warm), b = this.lens(cool)
        star.visible = false
        for (const s of trail) s.visible = false
        for (const { turn, lens, halo } of lamps) {
          const pulse = lampBeat(time, turn, inner)
          const alternate = Math.round(turn * 32) % 2
          lens.texture = alternate ? a : b
          halo.tint = alternate ? warm : cool
          lens.alpha = Math.min(1, 0.33 + pulse * 1.05)
          halo.alpha = 0.04 + pulse * 0.96
        }
        continue
      }
      let direction = inner ? -1 : 1
      let color = inner ? (legendary ? 0xff7134 : ice) : overflow ? 0xff394a : gold
      let head = direction * this.clock * (inner ? 0.048 : 0.069)
      let power = 0
      let repeats = inner ? 4 : 3
      switch (this.cue) {
        case 'intro':
          head = direction * progress * (inner ? 1.5 : 2)
          power = Math.min(1, this.age * 3) * fade
          break
        case 'spin':
          head = direction * this.age * (inner ? 0.35 : 0.49) * (1 + progress * 0.6)
          power = (0.46 + 0.54 * progress) * fade
          break
        case 'challenge': {
          // Keep the chase identical until the extra bar actually starts.
          const t = Math.min(1, this.age / challengeDuration)
          head = direction * (inner ? 0.56 : 0.78) * (this.age - 0.44 * challengeDuration * t ** 2
            - 0.88 * Math.max(0, this.age - challengeDuration))
          power = (0.46 + 0.54 * t) * fade
          break
        }
        case 'pour':
          head = 0.75 + direction * progress ** 1.6 * (inner ? 1.5 : 2.5)
          color = inner ? 0x56ffae : ice
          power = (0.5 + 0.5 * progress) * fade
          break
        case 'win':
          color = inner ? 0xff7c28 : 0xffdf6c
          head = direction * this.age * (inner ? 0.5 : 0.75)
          power = fade
          repeats = inner ? 5 : 6
      }
      const texture = this.lens(color)
      const p = path.point(head)
      row.beam = { x: p.x / frame.width, y: p.y / frame.height, color, power }
      if (!reduced) {
        // Keep the scenery moving between Legendary cues without adding reel trails.
        const reflection = legendary && power < 0.54 ? { ...row.beam, power: 0.54 } : row.beam
        this.sunset.reflect(inner, reflection)
        effectPower = Math.max(effectPower, reflection.power, this.cue === 'spin' || this.cue === 'challenge' ? 0.85 : 0)
      }
      for (const { turn, lens, halo } of lamps) {
        const distance = (head - turn) * direction
        const wave = 0.5 + 0.5 * Math.cos(distance * repeats * Math.PI * 2)
        const tail = Math.max(0, 1 - wrap(distance + 0.008) * 7) ** 2
        const level = reduced ? 0.65 : 0.23 + 0.55 * wave + power * (0.25 * wave + tail) + 0.5 * pulse
        lens.texture = texture
        halo.tint = color
        lens.alpha = Math.min(1, 0.36 + level)
        halo.alpha = Math.min(0.62, level ** 2 * 0.48)
      }
      // Sample behind the moving head so the tapered streak hugs the bend.
      star.visible = power > 0
      trail.forEach((s, i) => {
        s.visible = power > 0
        if (!s.visible) return
        const remaining = 1 - i / trail.length
        const p = path.point(head - (direction * i * size * 0.42) / path.length)
        s.position.set(frame.x + p.x, frame.y + p.y)
        s.rotation = p.angle
        s.width = size * 2.1
        s.height = size * (0.32 + remaining * 0.53)
        s.tint = i < 6 ? 0xffffff : color
        s.alpha = power * remaining ** 1.5
      })
      star.position.copyFrom(trail[0].position)
      star.alpha = power
    }
    for (const { glints } of this.rows) {
      for (const { halo, image } of glints) {
        image.tint = halo.tint
        image.alpha = .045 + halo.alpha * .45
      }
    }
    const warmth = this.sunset.update(
      delta, reduced, effectPower, legendary, this.victoryTime, this.cue === 'challenge' ? pulse : undefined, front,
    )
    if (this.victoryTime === undefined) this.reflectLamps(reduced, warmth)
  }
}
