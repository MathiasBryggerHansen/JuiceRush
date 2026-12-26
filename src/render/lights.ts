import { Container, Sprite, Texture } from 'pixi.js'
import rimArt from '../assets/marquee-rim.webp'
import type { Effects } from '../fx/effects'
import { drumPulse, heartbeat, lightWave, railFocus, railSweep, titleSweep } from '../fx/marquee'
import { challengeDuration, victoryBeat } from '../audio/timing'
import { Sunset } from './sunset'
import type { Motion } from '../fx/spin'
import { accent } from './spinMotion'

type Cue = 'idle' | 'intro' | 'spin' | 'challenge' | 'pour' | 'win'
type Box = { x: number; y: number; width: number; height: number }
const gold = 0xffae38
const ice = 0x37deff

// Bright bevels on J, I, E and R, S, H in normalized marquee coordinates.
const reflections = [
  [
    [0.08, 0.71],
    [0.266, 0.346],
    [0.451, 0.348],
  ],
  [
    [0.561, 0.347],
    [0.731, 0.68],
    [0.904, 0.71],
  ],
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

// The same two lenses carry every cue, so there is no moving geometry on the metal.
const palette = [0x1bbafa, 0x00d9bc, 0xff7535, 0xc07cff, 0x57caff, 0xff4274, 0x50caff, 0xdc67ff, 0xff5436]
const hex = (color: number) => '#' + color.toString(16).padStart(6, '0')

export class Lights {
  readonly layer = new Container()
  victoryTime?: number
  private rails = Array.from(document.querySelectorAll<HTMLElement>('#machine .reel-rail'), (lens, i) => ({
    lens,
    lower: i === 1,
    sweep: lens.querySelector('i')!,
    flash: lens.querySelector('b')!,
    width: 0,
    color: -1,
  }))
  private level = document.querySelector<HTMLElement>('#run-level')!
  private frame!: Box
  private boardWidth = 0
  private focus = 3
  private landed = -Infinity
  private pourColor?: number
  private stillTint = -1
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
    this.glint = sprite(this.layer, fx.spark, 1)
    this.ray = sprite(this.layer, fx.flare, 1)
    this.glint.blendMode = this.ray.blendMode = 'add'
    this.glint.visible = this.ray.visible = false
  }

  async load() {
    const logo = document.querySelector<HTMLImageElement>('.logo')!
    const rim = new Image()
    rim.fetchPriority = 'high'
    rim.src = rimArt
    await Promise.all([logo.decode(), rim.decode()])
    this.rim = rimTexture(rim)
    this.reflection.canvas.width = this.rim.width
    this.reflection.canvas.height = this.rim.height
  }

  resize(frame: Box, logo: Box, boardWidth: number) {
    this.sunset.resize()
    this.frame = frame
    this.logo = logo
    this.boardWidth = boardWidth
    this.stillTint = -1
    for (const rail of this.rails) rail.width = rail.lens.getBoundingClientRect().width
  }

  land(wheel: number) {
    this.focus = wheel
    this.landed = this.clock
  }

  pour(duration: number, wheel: number, color: string) {
    this.play('pour', duration)
    this.focus = wheel
    this.pourColor = parseInt(color.slice(1), 16)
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
    this.pourColor = undefined
    this.landed = -Infinity
    this.drumClock = clock
    this.beat = beat
    this.cue = cue
    this.duration = duration
    this.age = 0
  }

  startTitle(clock: () => number) {
    this.titleClock = clock
  }

  private reflect(reduced: boolean, warmth: number, color: number, x: number, power: number) {
    if (!this.logo.width || (reduced && this.stillTint === color)) return
    this.stillTint = reduced ? color : -1
    const ctx = this.reflection
    const { width, height } = ctx.canvas
    ctx.clearRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = warmth * 0.5
    ctx.fillStyle = '#ffae38'
    ctx.fillRect(0, 0, width, height)
    const center = width * (0.08 + 0.84 * x)
    ctx.globalAlpha = 0.28 + 0.72 * power
    ctx.drawImage(this.highlight(color), center - width * 0.44, -height * 0.32, width * 0.88, height * 2.2)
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
        const tilt = (((v - 0.5) * height) / width) * Math.tan(Math.PI / 9)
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

  update(delta: number, reduced: boolean, effectPower: number, beatLight?: number) {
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
    const drumTime = ((this.age - challengeDuration) * victoryBeat) / this.beat
    const pulse = this.cue === 'challenge' ? drumPulse(challengeDuration + drumTime) * strength : 0
    const waveTime = this.victoryTime ?? (this.cue === 'challenge' ? drumTime : undefined)
    const winning = this.victoryTime !== undefined && !reduced
    const front =
      !reduced && waveTime !== undefined
        ? lightWave(this.frame, waveTime, winning ? 1 : strength, waveTime >= 0)
        : undefined
    if (this.cue === 'challenge') this.panel.style.setProperty('--drum-glow', String(0.35 + 0.65 * pulse))

    const royal = this.cabinet.classList.contains('royal') || this.cabinet.dataset.show === 'royal'
    const challenge = legendary || this.cue === 'challenge' || winning
    const world = Number(this.level.dataset.level) || 1
    const base = palette[world <= 9 ? world - 1 : 5 + ((world - 10) % 4)]
    const motion = this.cabinet.dataset.motion as Motion | undefined
    let color = base
    if (this.pourColor !== undefined) color = this.pourColor
    else if (overflow) color = 0xff4056
    else if (challenge) color = royal ? 0xab54ff : 0xff801a
    else if (this.cue === 'win' || this.cabinet.dataset.show === 'jackpot') color = gold
    else if (this.cabinet.dataset.show === 'upgrade') color = 0x58ffbc
    else if (motion && motion !== 'drive') color = parseInt(accent(motion).slice(1), 16)
    let cycles = this.clock * (challenge ? 0.39 : 0.092)
    let power = challenge ? 0.53 : 0
    if (winning) {
      cycles = this.victoryTime! / (victoryBeat * 2)
      power = 0.45 + 0.55 * heartbeat(this.victoryTime!)
    } else if (this.cue !== 'idle') {
      switch (this.cue) {
        case 'intro':
          cycles = progress * 2
          break
        case 'spin':
          const rate = motion === 'tide' ? .34 : motion === 'orbit' ? .46 : motion === 'warp' ? .88 : .68
          cycles = this.age * (rate + 0.27 * progress) + (motion === 'comets' ? .5 : 0)
          break
        case 'challenge':
          cycles = this.age * (0.86 - 0.34 * progress)
          break
        case 'pour':
          cycles = Math.min(1, progress / 0.27) * 0.25
          break
        case 'win':
          cycles = this.age * 0.76
          break
      }
      power = Math.min(1, 0.62 + 0.38 * progress + pulse) * fade
    }
    if (!reduced && beatLight !== undefined) {
      power = .32 + .68 * beatLight
      color = beatLight > .63 ? 0x85ffff : 0x924aff
    }
    const pouring = this.pourColor !== undefined
    const flash = reduced
      ? 0
      : pouring
        ? Math.min(1, progress * 5) * fade
        : Math.max(0, 1 - (this.clock - this.landed) / 0.32) ** 2
    for (const rail of this.rails) {
      const { lower, lens, sweep } = rail
      if (rail.width <= 0) continue
      const target = railFocus(this.focus, this.boardWidth, rail.width)
      const phase = reduced ? 0.25 : cycles
      const center =
        pouring && !reduced
          ? target + (Number(lower) - target) * (1 - Math.sin(phase * 2 * Math.PI))
          : railSweep(phase, lower)
      const tint = challenge && royal && lower && !overflow && !pouring ? 0x438bff : color
      if (rail.color !== tint) {
        lens.style.color = hex(tint)
        rail.color = tint
      }
      lens.style.setProperty('--intensity', String(reduced ? 0.58 : 0.56 + power * 0.34))
      sweep.style.transform = 'translateX(' + (center - 0.5) * 100 + '%)'
      sweep.style.opacity = String(reduced ? 0.28 : 0.42 + power * 0.58)
      rail.flash.style.opacity = String(flash)
      if (flash > 0) rail.flash.style.transform = 'translateX(' + (target - 0.5) * 100 + '%)'
      if (!reduced) this.sunset.reflect(lower, { x: center, y: lower ? 1 : 0, color: tint, power })
    }
    effectPower = Math.max(effectPower, power, this.cue === 'spin' || this.cue === 'challenge' ? 0.85 : 0)
    const warmth = this.sunset.update(
      delta,
      reduced,
      effectPower,
      legendary,
      this.victoryTime,
      this.cue === 'challenge' ? pulse : undefined,
      front,
    )
    if (!winning) this.reflect(reduced, warmth, color, railSweep(reduced ? 0.25 : cycles, false), power)
  }
}
