import { Application, BlurFilter, Container, Graphics, Sprite, Texture } from 'pixi.js'
import gsap from 'gsap'
import {
  collectionSources,
  regularTicket, juiceLine,
  completionBonus,
  isBigWin,
  kiwiFlavor,
  matchPowers,
  concentrate,
  activeSymbol,
  type Cell,
  type Hit,
  RULES,
  FRUITS,
  scaledRate,
  LINES,
  slot,
  sum,
  symbol,
  type Transfer,
  type Game,
  type Wheel,
} from '../engine/game'
import { type Synth } from '../audio/synth'
import { glint, juiceArc, lightning } from '../fx/powerPaths'
import { Effects, type Point } from '../fx/effects'
import { beatPeriod, heartbeat, introDuration, titleLead, wave } from '../fx/marquee'
import { Lights } from './lights'
import { AdaptiveResolution, stageResolution } from './resolution'
import {rulesFor,modifier} from '../engine/levels'
import { loadLevel, pourSequence } from '../fx/pour'
import { kick, reelMotion, settle } from '../fx/reel'
import { challengeStops } from '../fx/challenge'
import { juiceBall } from '../fx/stream'
import { Displays } from './displays'
import { Upgrade } from './upgradeFlow'
import { infusion, liquid, motionBlur, plasma, shader } from '../fx/shaders'
import { artTier, colors, displayTier, loadFruitTextures, shadowSize } from './fruit'
import { Upgrades } from './upgrades'
import { taskCard } from '../ui/hud'
import { heldMessage } from '../ui/panels'
import juiceEmblem from '../assets/cabinet/juice-emblem.webp'

type Box = { x: number; y: number; width: number; height: number }
type BasketFlight = Cell & { f: number; to: Point }
const center = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 })
const indices = (n: number) => Array.from({ length: n }, (_, i) => i)
const idleSpeed = [3.1, 2.5, 2, 1.8, 2.2, 1.6]

export class Stage {
  private app = new Application()
  private idleQuality = new AdaptiveResolution(30)
  private activeQuality = new AdaptiveResolution(60)
  private quality = this.activeQuality
  private maxResolution = 1
  private textures!: Awaited<ReturnType<typeof loadFruitTextures>>
  private camera = new Container()
  private window = new Container()
  private shadows = this.window.addChild(new Container<Sprite>())
  private upgrades = new Upgrades(this.window)
  private streams = new Graphics()
  private infusions = colors.map((color) => shader('fruit-infusion', infusion, color))
  private beam = new Graphics()
  private juiceDrops = indices(7).map(() => new Sprite())
  private halo = new Graphics()
  private glow = new BlurFilter({ quality: 3, kernelSize: 9, resolution: 1 })
  private ambient = shader('liquid-sky', plasma, '#ffffff', 0, 0.28)
  private sky = new Sprite(Texture.WHITE)
  private reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
  private idleTime = 0
  private reels = indices(7).map(() => {
    const group = this.window.addChild(new Container<Sprite>())
    const sprites = indices(5).map(() => {
      const s = group.addChild(new Sprite())
      s.anchor.set(0.5)
      return s
    })
    return {
      group,
      sprites,
      blur: shader('reel-stretch', motionBlur),
      d: 0,
    }
  })
  private tanks = colors.map((color) => {
    const sprite = new Sprite(Texture.WHITE)
    const fluid = shader('glass-ripple', liquid, color)
    sprite.filters = [fluid.filter]
    return { sprite, fluid, box: { x: 0, y: 0, width: 0, height: 0 } }
  })
  private mask = new Graphics()
  private fx: Effects
  private lights: Lights
  private displays = new Displays()
  private opening?: { elapsed: number; complete: () => void }
  private beamTint = 0xffbe1b
  private line = -1
  private start = 0
  private end = 7
  private elapsed = 0
  private power = 0
  private x = 0
  private y = 0
  private width = 0
  private height = 0
  private size = 0
  private active?: gsap.core.Timeline
  private finish?: () => void
  private game: Game
  private scene: HTMLElement
  private tankEls: HTMLElement[]
  private board: HTMLElement
  constructor(
    private audio: Synth,
    game: Game,
    private onBalance: (fruit: number, n: number) => void,
  ) {
    this.game = game
    this.scene = document.querySelector('#stage')!
    this.board = document.querySelector('#board')!
    this.tankEls = Array.from(document.querySelectorAll('.glass'))
    this.fx = new Effects(this.camera, document.querySelector('#popups')!)
    this.lights = new Lights(this.fx.textures)
  }

  async init() {
    const renderer = this.app.init({
      preference: 'webgl',
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: stageResolution(innerWidth, innerHeight, devicePixelRatio),
      width: innerWidth,
      height: innerHeight,
    })
    const drop = new Image()
    drop.src = juiceEmblem
    const [textures] = await Promise.all([loadFruitTextures(), renderer, this.lights.load(), this.fx.load(), drop.decode()])
    const emblem = Texture.from(drop)
    for (const sprite of this.juiceDrops) {
      sprite.texture = emblem
      sprite.anchor.set(.5)
      sprite.visible = false
    }
    this.textures = textures
    this.scene.append(this.app.canvas)
    this.sky.filters = [this.ambient.filter]
    this.app.stage.addChild(this.sky, this.camera)
    this.tanks.forEach((t) => this.app.stage.addChild(t.sprite))
    this.camera.addChild(this.window, this.mask, this.halo, this.beam, ...this.juiceDrops)
    this.window.mask = this.mask
    this.glow.blendMode = 'add'
    this.halo.filters = [this.glow]
    this.app.stage.addChild(this.lights.layer, this.streams, this.fx.layer)
    this.resize()
    this.sync(this.game)
    this.app.ticker.maxFPS = this.quality.fps
    this.app.ticker.add((ticker) => {
      const delta = ticker.deltaMS * 0.001
      this.elapsed += delta
      this.sky.visible = this.power > 0 && !this.reduceMotion.matches
      if (this.sky.visible) {
        this.ambient.uniforms.uTime += delta * (1 + this.power * 2.7)
        this.ambient.uniforms.uForce = this.power
      }
      this.tanks.forEach(({ fluid }, i) => {
        const pressure = this.tankEls[i].parentElement?.parentElement?.classList.contains('hot')
          ? scaledRate(this.game.juice[i],modifier(this.game,"overflow")) / 30
          : 0
        fluid.uniforms.uTime = this.elapsed * (this.reduceMotion.matches ? 0 : 1 + pressure * 2.7) + i * 3
        fluid.uniforms.uRisk = pressure
      })
      this.lights.update(delta, this.reduceMotion.matches, this.power)
      if (this.opening) this.animateIntro(delta)
      else if (!this.active && !this.reduceMotion.matches) this.animateUpgrades(delta)
      this.alignLegendaryRings()
      if (this.line !== -1) this.drawBeam()
      this.upgrades.update()
      this.updateShadows()
      // All three lighting layers keep the same clock when the render rate changes.
      const legendary = !!this.game.last?.offer && !this.reduceMotion.matches
      const busy = legendary || this.active || this.lights.active || this.line !== -1 || this.power > 0
      if (!document.hidden) this.quality.sample(ticker.elapsedMS, this.maxResolution)
      this.quality = busy ? this.activeQuality : this.idleQuality
      ticker.maxFPS = this.quality.fps
      const resolution = this.quality.resolution(this.maxResolution)
      const renderer = this.app.renderer
      if (resolution !== renderer.resolution) {
        // Change only the backing buffer. A layout resize would repaint moving reels.
        renderer.resize(this.scene.clientWidth, this.scene.clientHeight, resolution)
      }
    })
    const observer = new ResizeObserver(() => this.resize())
    observer.observe(this.scene)
    observer.observe(document.querySelector('main')!)
    observer.observe(this.board)
    window.addEventListener('resize', () => this.resize())
  }
  intro(mode: 'opening' | 'reload', complete: () => void) {
    if (this.audio.enabled) this.audio.unlock()
    const theme = this.game.last?.offer ? 'legendary' : mode === 'reload' ? 'waiting' : 'start'
    const announce = mode === 'opening' && this.audio.enabled
    void this.audio.music.intro(theme, titleLead, announce).then((clock) => {
      if (clock && !this.reduceMotion.matches) this.lights.startTitle(clock)
    })
    if (this.reduceMotion.matches) return complete()
    this.opening = { elapsed: 0, complete }
    this.lights.play('intro', introDuration)
  }
  private animateIntro(delta: number) {
    const opening = this.opening!
    opening.elapsed = this.reduceMotion.matches ? introDuration : opening.elapsed + delta
    this.reels.forEach((reel, i) => {
      for (let row = 0; row < 3; row++) {
        const sprite = reel.sprites[row + 1]
        const lift = wave(opening.elapsed, i, row)
        const berry = symbol(this.game.wheels[i], row) === 5
        sprite.y = this.pos(i, row).y - lift * this.size * (berry ? 0.145 : 0.112)
        sprite.scale.set(
          ((1 + lift * 0.075) * this.size) / Math.max(sprite.texture.width, sprite.texture.height),
        )
      }
    })
    if (opening.elapsed >= introDuration) {
      this.opening = undefined
      opening.complete()
    }
  }
  private animateUpgrades(delta: number) {
    this.idleTime += delta
    this.reels.forEach((reel, i) => {
      for (let row = 0; row < 3; row++) {
        const sprite = reel.sprites[row + 1]
        const effect = this.upgrades.get(sprite)
        if (!effect) continue
        const f = effect.fruit
        const time = this.idleTime + i * 0.83 + f * 0.37
        effect.time = time
        const phase = time * idleSpeed[f] + row
        const p = this.pos(i, row)
        // A short, pendulum-like arc for the cherries. Other fruit gently lift.
        const dx = f === 3 ? 0.032 * Math.sin(phase) : 0
        const dy = f === 3 ? 0.01 * Math.cos(2 * phase) : 0.024 * Math.sin(phase)
        sprite.position.set(p.x + dx * this.size, p.y + dy * this.size)
        if (f === 5 && Math.floor(time / 2.4) !== Math.floor((time - delta) / 2.4)) {
          this.fx.crown({ x: p.x + this.size * 0.27, y: p.y - this.size * 0.23 }, this.size * 0.18)
        }
      }
    })
  }
  private pos(i: number, row: number) {
    return { x: this.x + (i + 0.5) * this.width, y: this.y + (row + 0.5) * this.height }
  }
  private alignLegendaryRings() {
    for (const cell of this.board.getElementsByClassName('secured')) {
      if (!(cell instanceof HTMLElement)) continue
      const i = Number(cell.dataset.i)
      const row = Number(cell.dataset.r)
      const origin = this.pos(i, row)
      // Include camera shake as well as the fruit's own motion.
      const fruit = this.reels[i].sprites[row + 1].getGlobalPosition()
      cell.style.setProperty('--fruit-dx', `${fruit.x - origin.x}px`)
      cell.style.setProperty('--fruit-dy', `${fruit.y - origin.y}px`)
    }
  }
  private bounds(el: HTMLElement) {
    const { x, y, width, height } = el.getBoundingClientRect()
    const base = this.scene.getBoundingClientRect()
    return { x: x - base.x, y: y - base.y, width, height }
  }
  private resize() {
    const { clientWidth: w, clientHeight: h } = this.scene
    this.maxResolution = stageResolution(w, h, devicePixelRatio)
    this.app.renderer.resize(w, h, this.quality.resolution(this.maxResolution))
    this.displays.resize()
    this.sky.width = w
    this.sky.height = h
    const box = this.bounds(this.board)
    this.lights.resize(this.bounds(this.board.parentElement!), this.bounds(document.querySelector('.logo')!), box.width)
    document.querySelectorAll<HTMLElement>('#markers, #gauges, #reel-glass').forEach((layer) =>
      Object.assign(layer.style, {
        left: box.x + 'px',
        top: box.y + 'px',
        width: box.width + 'px',
        height: box.height + 'px',
      }),
    )
    this.width = box.width / 7
    this.height = box.height / 3
    this.x = box.x
    this.y = box.y
    // Leave the recessed rails between drums visible at rest.
    this.size = Math.min(this.width * 0.88, this.height * 0.96)
    this.glow.strength = this.size * 0.04
    this.glow.padding = Math.ceil(this.glow.strength * 5)
    this.mask.clear().roundRect(this.x, this.y, box.width, box.height, box.width * .022).fill(0xffffff)
    this.tanks.forEach((tank, i) => {
      const b = (tank.box = this.bounds(this.tankEls[i]))
      tank.sprite.position.set(b.x, b.y)
      tank.sprite.width = b.width
      tank.sprite.height = b.height
    })
    this.drawBoard()
  }

  private paint(i: number, w: Wheel, moving = false) {
    const reel = this.reels[i]
    const scroll = Math.floor(reel.d)
    reel.sprites.forEach((s, j) => {
      const row = j - 1
      const k = slot(w, row - scroll)
      const f = w.strip[k]
      const p = this.pos(i, row + reel.d - scroll)
      const tier = displayTier(w, k)
      s.texture = this.textures.tiers[artTier(tier)][f]
      s.position.set(p.x, p.y)
      const scale = this.size / Math.max(s.texture.width, s.texture.height)
      s.scale.set(scale, scale * (moving ? 1 + 0.14 * reel.blur.uniforms.uForce : 1))
      s.visible = moving || (j > 0 && j < 4)
      if (s.filters?.length) s.filters = []
      if (j > 0 && j < 4) this.upgrades.set(s, f, moving ? 0 : tier)
      s.alpha = 1
      s.tint = 0xffffff
    })
  }
  private drawBoard() {
    this.game.wheels.forEach((w, i) => this.paint(i, w, this.reels[i].blur.uniforms.uForce > 0))
  }
  private updateShadows() {
    // Keep shadows in a single batch behind the reels, including the temporary
    // fruit rendered by the upgrade meshes.
    const pool = this.shadows.children
    let used = 0
    for (const reel of this.reels) {
      const opacity = 0.55 * (1 - reel.blur.uniforms.uForce)
      for (const fruit of reel.group.children) {
        if (!fruit.visible || !fruit.alpha) continue
        let shadow = pool[used++]
        if (!shadow) {
          shadow = this.shadows.addChild(new Sprite())
          shadow.anchor.set(0.5)
        }
        shadow.visible = true
        shadow.texture = this.textures.shadows.get(fruit.texture)!
        shadow.position.set(fruit.x + fruit.width * 0.012, fruit.y + fruit.height * 0.052)
        shadow.scale.set(fruit.width / shadowSize, fruit.height / shadowSize)
        shadow.rotation = fruit.rotation
        shadow.alpha = fruit.alpha * opacity
      }
    }
    for (; used < pool.length; used++) pool[used].visible = false
  }
  private pulse(sprite: Sprite, factor: number) {
    const base = this.size / Math.max(sprite.texture.width, sprite.texture.height)
    gsap.fromTo(
      sprite.scale,
      { x: base, y: base },
      {
        x: base * factor,
        y: base * factor,
        duration: 0.12,
        yoyo: true,
        repeat: 1,
        ease: 'sine.out',
      },
    )
  }
  private fill(f: number, n: number, force: number) {
    this.onBalance(f, n)
    const u = this.tanks[f].fluid.uniforms
    gsap.killTweensOf(u)
    gsap.to(u, { uFill: loadLevel(n), duration: 0.52, ease: 'power2.inOut' })
    u.uForce = force
    gsap.to(u, { uForce: 0, duration: 0.87 })
    if (force > 0) this.fx.burst(center(this.tanks[f].box), f, this.size * 0.62, 10)
  }
  sync(g: Game, animate = false) {
    this.opening = undefined
    this.displays.prepare(g)
    if (animate && !this.reduceMotion.matches) this.lights.play('pour', 1.2)
    else this.lights.play('idle')
    this.game = g
    this.drawBoard()
    this.tanks.forEach(({ fluid }, f) => {
      if (animate && fluid.uniforms.uFill !== loadLevel(g.juice[f])) this.fill(f, g.juice[f], 1)
      else {
        gsap.killTweensOf(fluid.uniforms)
        fluid.uniforms.uFill = loadLevel(g.juice[f])
        fluid.uniforms.uForce = 0
      }
    })
  }

  async pour(
    before: Game,
    after: Game,
    moves: Transfer[],
    update: (fruit: number, progress: number, tier: number, boosted: boolean, arrived: boolean) => void,
  ) {
    this.preview(-1)
    if (this.reduceMotion.matches) return this.sync(after)
    // Only the presentation copy passes through intermediate tiers.
    this.sync(before)
    gsap.killTweensOf(this, 'power')
    const index = moves[0].wheel
    const wheel = before.wheels[index]
    const reel = this.reels[index]
    const cabinet = document.querySelector<HTMLElement>('#console')!
    const rules = rulesFor(before)
    const flows = moves.map((t) => ({ ...t, ...pourSequence(wheel, t, rules) }))
    const peak = Math.max(...flows.map((f) => f.strength))
    const saved = moves.reduce((n, t) => n + t.saved, 0)
    const end = Math.max(...flows.map((f) => f.end))
    const reveal = Math.max(...flows.map((f) => f.reveal))
    const duration = end + (saved ? 0.94 : 0.49)
    this.lights.pour(duration, index, colors[moves[0].fruit])
    const clock = { age: 0 }
    let nextBubble = 0,
      finale = false
    this.audio.glug()
    return new Promise<void>((resolve) => {
      const tl = (this.active = gsap.timeline())
      const done = () => {
        this.active = undefined
        this.finish = undefined
        this.streams.clear()
        this.displays.clear()
        cabinet.style.removeProperty('--charge')
        this.fx.stop()
        this.power = 0
        this.sync(after)
        resolve()
      }
      this.finish = done
      tl.to(clock, {
        age: duration,
        duration,
        ease: 'none',
        onUpdate: () => {
          const time = clock.age
          const ramp = Math.min(1, time / reveal)
          const fade = Math.min(1, Math.max(0, (end + 0.49 - time) / 0.49))
          this.power = peak * ramp ** 2 * fade
          cabinet.style.setProperty('--charge', String(this.power))
          if (time >= nextBubble && time < reveal - 0.09) {
            this.audio.bubble(ramp * (0.48 + 0.52 * peak))
            nextBubble = time + 0.22 * 0.26 ** ramp
          }
          this.streams.clear()
          const frames = flows.map((flow) => flow.sample(time))
          this.displays.pump(flows, time, duration, reveal, frames)
          let changed = false
          flows.forEach(({ fruit, row, gained }, i) => {
            const frame = frames[i],
              k = slot(wheel, row)
            if (wheel.tiers[k] === frame.tier) return
            wheel.tiers[k] = frame.tier
            changed = true
            const scale = 0.63 + 0.75 * frame.force
            const tint = frame.index === gained ? '#ffcf42' : undefined
            this.fx.burst(this.pos(index, row), fruit, this.size * scale, Math.round(10 + frame.force * 26), tint)
            this.audio.note(Math.min(6, frame.index + row - 1), 1 + frame.force * 2)
            if (frame.index === gained && fruit === 5) this.fx.crown(this.pos(index, row), this.size * 0.44)
          })
          if (changed) this.paint(index, wheel)
          this.reels.forEach((other, j) => {
            if (j !== index) for (const s of other.sprites) s.alpha = 1 - (0.14 + 0.35 * peak) * fade
          })
          flows.forEach(({ fruit: f, row, delay, arrival, end: stop }, i) => {
            if (time < delay) return
            const { tier, fill, used, force, pulse } = frames[i]
            const tank = this.tanks[f]
            const p = this.pos(index, row)
            const balance = before.juice[f] - used
            const u = tank.fluid.uniforms
            u.uFill = loadLevel(balance)
            u.uForce = time < stop ? -0.5 - force : 0
            this.onBalance(f, balance)
            if (time < arrival) return
            const power = displayTier(wheel, slot(wheel, row))
            update(f, fill, power, power > tier, time >= stop)
            const sprite = reel.sprites[row + 1]
            const effect = this.infusions[f]
            effect.uniforms.uTime = time * (1 + force)
            effect.uniforms.uFill = fill
            effect.uniforms.uForce = force
            if (time < stop) sprite.filters = [effect.filter]
            else if (sprite.filters?.[0] === effect.filter) {
              sprite.filters = []
              this.fx.burst(p, f, this.size * (0.39 + 0.4 * force), 7)
            }
            const base = this.size / Math.max(sprite.texture.width, sprite.texture.height)
            const swell = time < stop ? (0.06 + 0.12 * force) * fill : 0
            sprite.scale.set(base * (1 + swell + pulse ** 2 * (0.2 + 0.19 * force)))
          })
          if (!finale && time >= reveal) {
            finale = true
            this.audio.chord(Math.ceil(peak * 5))
            if (saved)
              this.fx.popup(this.pos(index, 1), saved.toLocaleString('en-US') + ' JUICE SAVED!', '#ffe578')
            if (peak > 0.35) this.fx.impact(peak ** 2 * 6, tl)
          }
        },
        onComplete: done,
      })
    })
  }
  preview(line: number, start = 0, end = 7, juice = false) {
    if (this.active && line === -1) return
    this.beamTint = juice ? 0x49ff83 : 0xffbe1b
    this.line = line
    this.start = start
    this.end = end
    this.halo.clear()
    this.beam.clear()
    this.juiceDrops.forEach((sprite, i) => {
      sprite.visible = juice && line >= 0 && i < end - start
    })
    this.reels.forEach((reel, i) =>
      reel.sprites.forEach((s, j) => {
        // Only dim the rest of the board for a win. Browsing paylines
        // moves the cyan beam without pulsing the brightness of every reel.
        const lit = !this.active || line < 0 || (i >= start && i < end && j - 1 === LINES[line][i])
        s.alpha = lit ? 1 : 0.36
        s.tint = lit ? 0xffffff : 0xc2abd7
      }),
    )
  }
  private drawBeam() {
    const g = this.beam.clear()
    const nodes = LINES[this.line].map((r, i) => this.pos(i, r)).slice(this.start, this.end)
    const w = this.size * 0.047
    const tint = this.beamTint === 0x49ff83 ? this.beamTint : this.line >= 3 && this.game.boosts?.includes(0) && !this.game.last?.offer ? 0xffea32 : this.active ? this.beamTint : 0x00eaff
    // Blur only the outer stroke so the core and pulsing markers stay sharp.
    const stroke = (layer: Graphics, color: number, width: number, alpha: number) => {
      layer.moveTo(nodes[0].x, nodes[0].y)
      for (let i = 1; i < nodes.length; i++) layer.lineTo(nodes[i].x, nodes[i].y)
      layer.stroke({ color, width: w * width, alpha, cap: 'round', join: 'round' })
    }
    stroke(this.halo.clear(), tint, 3, 0.85)
    stroke(g, tint, 1.5, 0.9)
    stroke(g, 0xffffff, 0.56, 1)
    nodes.forEach((p, i) => {
      const pulse = this.reduceMotion.matches ? .5 : 0.5 + 0.5 * Math.sin(i * 1.4 - this.elapsed * 6)
      const drop = this.juiceDrops[i]
      if (drop.visible) {
        drop.position.set(p.x, p.y)
        drop.width = drop.height = w * (5.8 + pulse)
        return
      }
      g.circle(p.x, p.y, w * (1.9 + pulse)).fill({ color: tint, alpha: 0.62 })
      g.circle(p.x, p.y, w * (0.72 + pulse * 0.54)).fill(0xffffff)
    })
  }
  async installUpgrade(game: Game) {
    this.sync(game, true)
    const wheel = game.levelRoll!.installed!
    if (this.reduceMotion.matches) return
    const effect = new Upgrade(game, [], 0, this.audio.music.beat)
    const clock = { age: 0 }
    this.lights.pour(effect.tail, wheel, '#ffc24c')
    return new Promise<void>((resolve) => {
      const tl = (this.active = gsap.timeline())
      this.finish = () => {
        this.active = undefined
        this.finish = undefined
        this.displays.clear()
        this.sync(game)
        resolve()
      }
      tl.to(clock, {
        age: effect.tail, duration: effect.tail, ease: 'none',
        onUpdate: () => {
          effect.update(clock.age)
          this.displays.roll('upgrade', 1, 0, effect)
        },
        onComplete: this.finish,
      })
    })
  }
  skip() {
    this.active?.kill()
    this.finish?.()
  }
  private celebrate(tl: gsap.core.Timeline, at: number, after: Game) {
    const cabinet = document.querySelector('main')!
    const panel = document.querySelector<HTMLElement>('#legendary')!
    const reduced = this.reduceMotion.matches
    const duration = reduced ? 1.65 : this.audio.music.beat * 8
    const clock = { time: 0 }
    const challenge = after.last?.gamble
    const winners: { fruit: Sprite; light: Sprite }[] = []
    const clearFruit = () => {
      this.board.classList.remove('win-fruit')
      this.displays.clear()
      for (const { light } of winners) light.destroy()
      winners.length = 0
      this.drawBoard()
    }
    // Keep the cabinet pulsing independently of the pauses on each coin hit.
    const pulse = gsap.to(
      clock,
      {
        paused: true,
        repeat: -1,
        time: beatPeriod * 4,
        duration,
        ease: 'none',
        onStart: () => {
          this.game = after
          this.drawBoard()
          this.audio.victory()
          cabinet.classList.add('legend-win')
          this.board.classList.add('win-fruit')
          const mode = after.last?.gamble
          const label = cabinet.querySelector<HTMLElement>('#special-win')!
          label.textContent = mode?.overflow ? 'Recovered!' : mode?.royal ? 'Royal win!' : ''
          // The settled collection already excludes off-line fruit.
          // Each cell gets one highlight even if several paylines cross it.
          for (const cell of cabinet.querySelectorAll<HTMLElement>('.cell')) {
            const fruit = this.reels[Number(cell.dataset.i)].sprites[Number(cell.dataset.r) + 1]
            if (!cell.classList.contains('secured')) {
              fruit.alpha = 0.32
              continue
            }
            const light = this.window.addChild(new Sprite(fruit.texture))
            light.anchor.set(0.5)
            light.blendMode = 'add'
            winners.push({ fruit, light })
            if (!reduced) this.fx.burst(fruit.position, 0, this.size * 0.78, 7)
          }
        },
        onUpdate: () => {
          const still = reduced || this.reduceMotion.matches
          // Lights, symbols and screens follow the same recorded downbeat.
          // With audio disabled the tween advances at the current track's tempo.
          const position = Math.max(0, this.audio.music.victoryPosition ?? clock.time * 2 / beatPeriod)
          const seconds = position * beatPeriod / 2
          const beat = still ? 0 : heartbeat(seconds)
          this.lights.victoryTime = still ? undefined : seconds
          if (!reduced && challenge && !challenge.overflow && this.board.classList.contains('win-fruit')) {
            this.displays.victory(challenge.royal ? 'royal' : 'legendary', position, beat)
          }
          panel.style.setProperty('--beat', String(beat))
          for (const { fruit, light } of winners) {
            fruit.scale.set(
              (this.size * (1 + 0.16 * beat)) / Math.max(fruit.texture.width, fruit.texture.height),
            )
            light.position.copyFrom(fruit.position)
            light.scale.copyFrom(fruit.scale)
            light.alpha = 0.11 + 0.38 * beat
          }
        },
      },
    )
    tl.call(() => { pulse.play() }, [], at)
    // Give the reels back to the payline highlights after the opening two bars.
    tl.call(clearFruit, [], at + duration)
    return {
      duration,
      end: () => {
        pulse.kill()
        cabinet.classList.remove('legend-win')
        panel.style.removeProperty('--beat')
        this.lights.victoryTime = undefined
        if (this.board.classList.contains('win-fruit')) clearFruit()
      },
    }
  }
  private tier(g: Game, { wheel, row }: Cell) {
    const w = g.wheels[wheel]
    return displayTier(w, slot(w, row))
  }

  private activate(g: Game, cell: Cell, f: number, figure: string, pulse = true) {
    const { wheel, row } = cell
    const tier = this.tier(g, cell)
    const sprite = this.reels[wheel].sprites[row + 1]
    sprite.alpha = 1
    sprite.tint = 0xffffff
    if (pulse) this.pulse(sprite, 1.24)
    this.fx.signature(this.pos(wheel, row), f, figure, tier, this.size)
    this.audio.note(Math.min(6, tier + 1), 1.5)
  }

  private activateGroup(g: Game, cells: Cell[], f: 2 | 4, total: number) {
    const unique = new Map(cells.map((cell) => [cell.wheel * 3 + cell.row, cell]))
    const first = cells[0]
    this.activate(g, first, f, '+' + total, f === 2)
    for (const cell of unique.values()) {
      const { wheel, row } = cell
      if (f === 2 && (wheel !== first.wheel || row !== first.row))
        this.pulse(this.reels[wheel].sprites[row + 1], 1.24)
      this.fx.power(this.pos(wheel, row), f, this.size, this.tier(g, cell))
    }
  }

  private drawPower(tl: gsap.core.Timeline, at: number, duration: number, draw: (time: number) => void) {
    const clock = { time: 0 }
    tl.to(clock, {
      time: duration, duration, ease: 'none',
      onUpdate: () => {
        this.streams.clear()
        draw(clock.time)
      },
      onComplete: () => this.streams.clear(),
    }, at)
  }

  private concentrate(g: Game, targets: (Cell & { cells?: Cell[] })[], tl: gsap.core.Timeline, at: number) {
    const point = (c: Cell) => this.pos(c.wheel, c.row)
    const routes = targets.map(target => {
      const orange = concentrate(g, target.wheel, target.row)
      const fruit = activeSymbol(g.wheels[target.wheel], target.row)
      return { orange, target, fruit, end: point(target), start: (target.cells ?? [target]).map(point) }
    })
    const boosted = routes.some(route => route.orange)
    if (!boosted && !routes.some(route => route.fruit === 4)) return at
    const duration = boosted ? 0.72 : 0.4
    this.drawPower(tl, at, duration, time => {
      for (const { orange, start, end, fruit } of routes) {
        if (orange) {
          const via = point(orange)
          for (const from of start) juiceArc(this.streams, from, via, fruit, this.size, time / 0.31, 0.82)
          juiceArc(this.streams, via, end, fruit, this.size, (time - 0.35) / 0.37, 1.5)
        } else if (fruit === 4) {
          for (const from of start) juiceArc(this.streams, from, end, fruit, this.size, (time - duration + 0.4) / 0.4)
        }
      }
    })
    if (boosted) {
      tl.call(() => {
        const seen = new Set<number>()
        for (const { orange } of routes) {
          if (!orange) continue
          const key = orange.wheel * 3 + orange.row
          if (!seen.has(key)) this.activate(g, orange, 1, '+' + orange.percent + '%')
          seen.add(key)
        }
      }, [], at + 0.24)
      tl.call(() => {
        for (const { orange, fruit, end, target } of routes) {
          if (!orange) continue
          const sprite = this.reels[target.wheel].sprites[target.row + 1]
          sprite.alpha = 1
          sprite.tint = 0xffffff
          this.fx.jet(point(orange), end, fruit, this.size)
        }
      }, [], at + 0.35)
    }
    return at + duration
  }

  private flavor(g: Game, tl: gsap.core.Timeline) {
    const { sources, income } = kiwiFlavor(g)
    if (!sources.length || this.reduceMotion.matches) return 0
    const kiwis = sources.filter(s => s.fromKiwi)
    const release = kiwis.length ? this.concentrate(g, kiwis, tl, 0) : 0.4
    for (const { wheel, row } of kiwis) {
      const sprite = this.reels[wheel].sprites[row + 1]
      const base = this.size / Math.max(sprite.texture.width, sprite.texture.height)
      tl.call(() => this.fx.burst(this.pos(wheel, row), 4, this.size, 6), [], release - 0.23)
      tl.to(sprite.scale, { x: base * 1.3, y: base * 1.3, ease: 'sine.inOut', duration: 0.28 }, release - 0.28)
      tl.to(sprite.scale, { x: base, y: base, ease: 'back.out(2)', duration: 0.3 }, release + 0.04)
    }
    tl.call(() => {
      this.activateGroup(g, kiwis.length ? kiwis : sources, 4, sum(income))
      for (const source of sources) {
        const origin = this.pos(source.wheel, source.row)
        for (const { fruit } of source.cells)
          this.fx.pour(origin, center(this.tanks[fruit].box), fruit, this.size, 2)
      }
    }, [], release)
    return release + 0.59
  }

  private matchEffects(g: Game, hit: Hit, tl: gsap.core.Timeline, cursor: number) {
    if (this.reduceMotion.matches) return cursor
    const { lemon, zest, berry, royal } = matchPowers(g, hit)
    const row = (i: number) => LINES[hit.line][i]
    const path = indices(hit.length).map((j) => this.pos(hit.start + j, row(hit.start + j)))
    const wilds = hit.wilds ?? []
    if (wilds.length) {
      tl.call(() => {
        this.activate(g, { wheel: wilds[0], row: row(wilds[0]) }, 3, '', false)
        for (const i of wilds)
          this.fx.power(this.pos(i, row(i)), 3, this.size, this.tier(g, { wheel: i, row: row(i) }))
      }, [], cursor)
      tl.call(() => {
        for (const i of wilds) {
          const sprite = this.reels[i].sprites[row(i) + 1]
          this.upgrades.set(sprite, hit.fruit, 0)
          sprite.texture = this.textures.tiers[0][hit.fruit]
          this.pulse(sprite, 1.33)
        }
      }, [], cursor + 0.16)
      cursor += 0.65
    }
    cursor = this.concentrate(g, [lemon, berry].filter((c): c is Cell => !!c), tl, cursor)
    const royalDelay = lemon ? 0.45 : 0
    const links: [Point, Point][] = []
    if (lemon) {
      tl.call(() => {
        this.beamTint = 0xffec23
        this.activate(g, lemon, 0, '×' + zest)
        this.fx.power(this.pos(lemon.wheel, lemon.row), 0, this.size, this.tier(g, lemon), 0.78)
      }, [], cursor)
      path.forEach((p, i) => {
        const delay = Math.abs(i + hit.start - lemon.wheel) * 0.055
        tl.call(() => this.fx.burst(p, 0, this.size * 0.7, 7), [], cursor + 0.08 + delay)
      })
    }
    if (berry) {
      const start = cursor + royalDelay
      const origin = this.pos(berry.wheel, berry.row)
      const tier = this.tier(g, berry)
      const near = Math.max(0, Math.min(path.length - 1, berry.wheel - hit.start))
      links.push([origin, path[near]])
      for (let i = 1; i < path.length; i++)
        links.push(i <= near ? [path[i], path[i - 1]] : [path[i - 1], path[i]])
      tl.call(() => {
        this.beamTint = 0x228dff
        this.activate(g, berry, 5, '×' + royal)
        this.fx.power(origin, 5, this.size * 1.14, tier, 0.88)
      }, [], start)
      links.forEach(([a, b], i) => {
        const delay = i * 0.035
        tl.call(() => this.fx.mesh(a, b, this.size, tier), [], start + delay)
        tl.call(() => this.fx.power(b, 5, this.size * 0.87, tier, 0.52, 0.49), [], start + delay + 0.13)
      })
    }
    if (lemon || berry) {
      const duration = berry ? royalDelay + 0.72 + (links.length - 1) * 0.035 : 0.75
      const tier = lemon ? this.tier(g, lemon) : 0
      this.drawPower(tl, cursor, duration, time => {
        if (lemon && time < 0.92) lightning(this.streams, path, lemon.wheel - hit.start, this.size, time, tier)
        links.forEach(([a, b], i) => {
          const t = (time - royalDelay - i * 0.035) / 0.49
          if (t > 0 && t < 1) glint(this.streams, a, b, this.size, t)
        })
      })
      cursor += duration
    }
    // Restore the physical Cherries before resolving another line.
    if (wilds.length)
      tl.call(
        () => {
          for (const i of wilds) this.paint(i, g.wheels[i])
        },
        [],
        cursor + 0.6,
      )
    return cursor
  }

  private showBaskets(g: Game, flights: BasketFlight[]) {
    this.activateGroup(g, flights, 2, flights.length)
    const groups = new Map<number, BasketFlight[]>()
    for (const flight of flights) {
      const key = flight.wheel * 3 + flight.row
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(flight)
    }
    for (const group of groups.values()) {
      group.forEach(({ wheel, row, f, to }, i) => {
        const spread = group.length === 1 ? 0 : 2 * i / (group.length - 1) - 1
        this.fx.fruit(this.pos(wheel, row), f, this.size * 0.5, to, spread)
      })
    }
  }

  private challengeBaskets(g: Game, locks: number[]) {
    const bet = g.last?.gamble
    if (!bet || this.reduceMotion.matches) return
    const sources = collectionSources(g)
    const flights: BasketFlight[] = []
    // Launch together once all contributing reels are visible, or at spin start for locks alone.
    let last = -1
    for (const f of [bet.fruit, bet.other]) {
      if (f === 2) continue
      const target = document.querySelector<HTMLElement>(`.target[data-fruit="${f}"] .track`)!
      const to = center(this.bounds(target))
      for (const { wheel, row } of sources[f]) {
        if (activeSymbol(g.wheels[wheel], row) !== 2) continue
        flights.push({ wheel, row, f, to })
        if (!locks.includes(wheel)) last = Math.max(last, wheel)
      }
    }
    if (!flights.length) return
    return { last, show: () => this.showBaskets(g, flights) }
  }

  private collectTicket(g: Game, tl: gsap.core.Timeline, offset: number, replaceTask: (i: number) => void) {
    const { sources, collected } = regularTicket(g)
    const cards = document.querySelectorAll<HTMLElement>('#tasks .task')
    const reduced = this.reduceMotion.matches
    const travel = 0.4
    const stagger = 0.12
    const duration = reduced ? 0 : travel + stagger
    const baskets: BasketFlight[] = []
    const flights: { from: Point; to: Point; color: string; delay: number }[] = []
    g.tasks.forEach((t, i) => {
      if (t.kind === 'match') return
      const oneSpin = t.kind === 'include'
      const cells = sources[t.fruit]
      const start = oneSpin ? 0 : t.progress
      const total = oneSpin ? cells.length : start + collected[t.fruit]
      const arrival = cells.length ? duration : 0
      const track = cards[i].querySelector<HTMLElement>('.track')!
      const bar = track.querySelector('i')!
      const fraction = Math.min(1, total / t.goal)
      bar.style.transition = 'none'
      if (cells.length)
        tl.to(
          bar,
          { width: fraction * 100 + '%', duration: reduced ? 0 : stagger },
          offset + (reduced ? 0 : travel),
        )
      tl.call(
        () => {
          if (total >= t.goal) return replaceTask(i)
          cards[i].querySelector('.counter span')!.textContent =
            `${oneSpin ? 'Last' : 'Total'} ${total}/${t.goal}`
          cards[i].querySelector('.next')!.textContent = ''
        },
        [],
        offset + arrival,
      )
      if (reduced || !cells.length) return
      const box = this.bounds(track)
      cells.forEach(({ wheel, row }, j) => {
        const delay = (stagger * j) / cells.length
        const to = {
          x: box.x + box.width * Math.min(1, (start + (total - start) * (j + 1) / cells.length) / t.goal),
          y: box.y + box.height / 2,
        }
        if (symbol(g.wheels[wheel], row) !== t.fruit) baskets.push({ wheel, row, f: t.fruit, to })
        flights.push({ from: this.pos(wheel, row), to, color: colors[t.fruit], delay })
      })
    })
    // Each basket also supplies juice for fruits that have no active collection task.
    const juice = juiceLine(g)
    if (!reduced && g.lines.includes(juice)) collectionSources({ ...g, lines: [juice] }).forEach((cells, f) => {
      if (f === 2 || g.tasks.some(t => t.kind !== 'match' && t.fruit === f)) return
      for (const { wheel, row } of cells) {
        if (symbol(g.wheels[wheel], row) === 2)
          baskets.push({ wheel, row, f, to: center(this.tanks[f].box) })
      }
    })
    if (!flights.length && !baskets.length) return offset
    if (baskets.length) tl.call(() => this.showBaskets(g, baskets), [], offset)
    const clock = { time: 0 }
    tl.to(
      clock,
      {
        time: duration,
        duration,
        ease: 'none',
        onUpdate: () => {
          this.streams.clear()
          for (const { from, to, color, delay } of flights) {
            const age = clock.time - delay
            if (age < 0 || age >= travel) continue
            const v = (age / travel) ** 1.5
            const x = from.x + (to.x - from.x) * v
            const y = from.y + (to.y - from.y) * v - Math.sin(v * Math.PI) * this.size
            juiceBall(this.streams, x, y, this.size * 0.12, color)
          }
        },
        onComplete: () => this.streams.clear(),
      },
      offset,
    )
    return offset + (baskets.length ? 0.68 : duration)
  }
  async play(before: Game, after: Game, onLand: (wheel: number) => void, onReveal: () => void) {
    const opening = this.audio.music.fadeIntro()
    this.preview(-1)
    const result = after.last!
    this.sync(before)
    const bet = result.gamble
    const pending = before.juice.map(
      (n, f) =>
        n + (result.collected?.[f] ?? 0) + (result.flavor?.[f] ?? 0) - result.cost[f] - (bet?.fruit === f && !bet.overflow ? bet.stake : 0),
    )

    const moving = before.wheels.length - before.locks.length
    return new Promise<void>((resolve) => {
      const tl = (this.active = gsap.timeline())
      let celebration: ReturnType<Stage['celebrate']> | undefined
      const done = () => {
        celebration?.end()
        this.displays.clear()
        this.audio.music.finishWin()
        this.active = undefined
        this.finish = undefined
        this.fx.stop()
        this.streams.clear()
        this.audio.stopReels()
        this.reels.forEach((reel) => {
          reel.d = 0
          reel.group.filters = []
          reel.blur.uniforms.uForce = 0
          reel.sprites.forEach((s) => gsap.killTweensOf(s.scale))
        })
        this.sync(after)
        if (!this.reduceMotion.matches)
          result.refill?.forEach((amount, f) => {
            if (!amount) return
            this.tanks[f].fluid.uniforms.uFill = loadLevel(after.juice[f] - amount)
            this.fill(f, after.juice[f], 0.6)
          })
        this.preview(-1)
        gsap.to(this, { power: 0, duration: 1.55 })
        resolve()
      }
      this.finish = () => {
        this.audio.music.play('waiting')
        done()
      }
      const credit = (f: number, n: number, source: Point, at: number) => {
        if (!n) return
        tl.call(
          () => {
            this.fx.pour(source, center(this.tanks[f].box), f, this.size)
          },
          [],
          at,
        )
        tl.call(
          () => {
            pending[f] += n
            this.fill(f, pending[f], 1)
          },
          [],
          at + 0.49,
        )
      }
      const cards = document.querySelectorAll<HTMLElement>('#tasks .task')
      const replaceTask = (i: number) => {
        const fresh = after.tasks[i]
        cards[i].outerHTML = taskCard(fresh, completionBonus(pending, fresh.fruit, rulesFor(after).taskBonus))
      }
      const rewardTask = (t: (typeof result.completed)[number], at: number) => {
        // Capture payout origins before the completed card leaves the DOM.
        const card = cards[before.tasks.findIndex((task) => task.fruit === t.fruit)]
        const box = this.bounds(card)
        const primary = center(this.bounds(card.querySelector<HTMLElement>('.task-rewards .droplet')!))
        const bonuses = card.querySelectorAll<HTMLElement>('.bonus-drops .droplet')
        tl.call(
          () => {
            if (t.kind !== 'match') this.lights.play('win', 0.91)
            this.fx.burst(primary, t.fruit, this.size * 0.55, 12)
            this.audio.glug()
            this.fx.taskPayout(box, t, this.reduceMotion.matches)
          },
          [],
          at,
        )
        credit(t.fruit, t.reward, primary, at)
        let index = 0
        t.bonus?.forEach((n, f) => {
          if (n) credit(f, n, center(this.bounds(bonuses[index++])), at + 0.1)
        })
      }
      const flavorEnd = this.flavor(bet ? { ...before, boosts: undefined } : before, tl)
      if (flavorEnd)
        tl.call(
          () => {
            result.flavor?.forEach((gain, f) => {
              if (gain) this.fill(f, before.juice[f] + gain, 1)
            })
          },
          [],
          flavorEnd - 0.12,
        )
      const pay = () =>
        pending.forEach((n, f) => {
          if (n !== before.juice[f] + (flavorEnd ? (result.flavor?.[f] ?? 0) : 0)) this.fill(f, n, n>before.juice[f]?1:-1)
        })
      const ticketAt = flavorEnd ? flavorEnd + 0.14 : 0
      if (ticketAt) tl.call(pay, [], ticketAt)
      else pay()
      let spinAt = bet || result.free ? ticketAt : this.collectTicket(before, tl, ticketAt, replaceTask)
      for (const t of result.completed) {
        if (t.kind === 'match') continue
        rewardTask(t, spinAt)
        spinAt += 1.2 // Let the reward popup and tank fills finish before the reels move.
      }
      const baskets = this.challengeBaskets(after, before.locks)
      if (baskets?.last === -1) tl.call(baskets.show, [], spinAt)
      const beat = this.audio.music.beat
      const stops = bet && !this.reduceMotion.matches ? challengeStops(before, after.wheels, bet, beat) : undefined
      let order = 0
      const lands = before.wheels.map(() => 0)
      let stop = 0.12
      if (moving) tl.call(() => this.audio.lever(), [], spinAt)
      this.reels.forEach((reel, i) => {
        const w = before.wheels[i]
        if (before.locks.includes(i)) return
        const destination = after.wheels[i]
        const length = w.strip.length
        const offset = (w.stop - destination.stop + length) % length
        const rank = order++
        const motion = reelMotion(rank, moving, offset, length, stops?.[rank])
        const { duration: t, distance, ease, land, ticks } = motion
        lands[i] = stop = land
        for (const time of ticks) tl.call(() => this.audio.ratchet(i), [], spinAt + time)
        tl.to(
          reel,
          {
            d: distance,
            duration: t,
            ease,
            onStart: () => {
              this.audio.spinReel(i, motion, moving)
              reel.group.filters = [reel.blur.filter]
            },
            onUpdate: () => {
              const speed = motion.speed(tl.time() - spinAt)
              reel.blur.uniforms.uForce = 0.85 * speed ** 1.5
              this.paint(i, w, true)
            },
          },
          spinAt,
        )
        tl.call(
          () => {
            reel.group.filters = []
            reel.blur.uniforms.uForce = 0
            // Clear the overlay before a sharp symbol begins its landing bounce.
            this.displays.land(i)
          },
          [],
          spinAt + t,
        )
        tl.to(
          reel,
          { d: distance + 0.12, duration: kick, onUpdate: () => this.paint(i, w, true) },
          spinAt + t,
        )
        tl.to(
          reel,
          {
            d: distance,
            duration: settle,
            ease: 'back.out(2)',
            onUpdate: () => this.paint(i, w, true),
            onComplete: () => {
              reel.d = 0
              this.paint(i, destination)
              this.audio.stop(i)
              this.lights.land(i)
              if (stops?.[rank + 1]) this.lights.tension = stops[rank + 1].tension
              onLand(i)
              if (baskets?.last === i) baskets.show()
            },
          },
          spinAt + t + kick,
        )
      })
      if (moving) {
        tl.call(
          () => {
            const clock = this.audio.music.build(stop, !!bet, opening)
            if (stops) this.lights.tension = stops[0].tension
            this.lights.play(stops ? 'challenge' : 'spin', stop, stops ? clock : undefined, beat)
          },
          [],
          spinAt,
        )
      }
      const reveal = spinAt + stop
      tl.call(onReveal, [], reveal)
      const upgrade = after.levelRoll && !this.reduceMotion.matches
        ? new Upgrade(after, lands, stop, beat) : undefined
      if (!this.reduceMotion.matches && (moving || upgrade)) {
        const mode = bet && !bet.overflow ? bet.royal ? 'royal' : 'legendary'
          : after.levelRoll ? 'upgrade' : 'spin'
        const tail = upgrade?.tail ?? (bet && !bet.overflow && !bet.won ? .92 : 0)
        const elapsed = { time: 0 }
        tl.to(elapsed, {
          time: stop + tail, duration: stop + tail, ease: 'none',
          onUpdate: () => {
            const t = !tail || upgrade || elapsed.time <= stop
              ? Math.min(1, elapsed.time / stop)
              : 1 + .46 * (elapsed.time - stop) / tail
            upgrade?.update(elapsed.time)
            this.displays.roll(mode, t, (elapsed.time - stop) / beat, upgrade)
          },
          // Keep the last frame until the win or upgrade handoff.
          onComplete: () => {
            if (!upgrade && (!bet?.won || bet.overflow)) this.displays.clear()
          },
        }, spinAt)
      }
      const expiryEnd = reveal + (result.expired.length ? 0.65 : 0)
      for (const t of result.expired) {
        const index = before.tasks.findIndex((task) => task.fruit === t.fruit)
        const card = cards[index]
        tl.call(() => {
          card.classList.add('expired')
          card.querySelector('.counter')!.textContent = 'Expired'
        }, [], reveal)
        if (!this.reduceMotion.matches)
          tl.to(card, { opacity: 0, duration: 0.18, ease: 'power1.in' }, expiryEnd - 0.18)
        tl.call(() => replaceTask(index), [], expiryEnd)
      }
      let cursor = reveal + (upgrade?.tail ?? (bet?.won ? 0 : 0.05))
      if (bet) {
        const mid = this.pos(3, 1)
        if (bet.won) {
          celebration = this.celebrate(tl, cursor, after)
          const payoutAt = cursor + celebration.duration - 2 * beat
          credit(bet.fruit, bet.payout, mid, payoutAt)
          bet.bonus?.forEach((n, f) => credit(f, n, mid, payoutAt + 0.12))
          cursor += celebration.duration
        } else {
          tl.call(
            () => {
              this.audio.glug(false)
              this.fx.popup(mid, 'CHALLENGE MISSED', '#ffb338')
            },
            [],
            cursor,
          )
          cursor += 1.15
        }
      }
      if (result.combo > 1) {
        tl.call(() => {
          const top = { x: this.x + 3.5 * this.width, y: this.y + this.size * 0.27 }
          this.fx.combo(top, result.combo, this.size, this.reduceMotion.matches)
        }, [], cursor)
      }
      // Reconstruct the scoring window before post-spin upgrades change the sources.
      const landed = { ...before, wheels: before.wheels.map((w, i) => ({ ...w, stop: after.wheels[i].stop })) }
      // Only sort the presentation copy. Never reorder the saved receipt.
      const matches = [...result.hits, ...(result.juiceHits ?? [])]
      if (isBigWin(result)) matches.sort((a,b) => (b.blocked ? 0 : b.paid) - (a.blocked ? 0 : a.paid))
      const lead = isBigWin(result) ? matches.find(h => !h.blocked && h.paid > 0) : undefined
      const finale = lead && matches.filter(h => !h.blocked && h.paid > 0 && h.line !== result.juiceLine).at(-1)
      let paidCount = 0
      const firstWin = matches.find(hit => !hit.blocked)
      for (const hit of matches) {
        const juice = hit.line === result.juiceLine
        const { line, start, length, fruit: f, blocked } = hit
        const at = (j: number) => this.pos(j, LINES[line][j])
        const mid = at(start + Math.floor(length / 2))
        const strength = length - 2 + Math.min(3, (result.combo - 1) * 2)
        tl.call(
          () => {
            this.preview(line, start, start + length, juice)
            if (blocked) this.fx.popup(mid, heldMessage, '#ffd341')
            else {
              // sync() returns the chase to idle when the last reward lands or Skip is pressed.
              if (hit === firstWin && !celebration) this.lights.play('win', Infinity)
              gsap.killTweensOf(this, 'power')
              this.power = Math.min(1, strength * 0.19)
            }
          },
          [],
          cursor,
        )
        if (blocked) {
          cursor += 0.83
          continue
        }
        const pace = paidCount++ === 0 ? 1 : Math.max(.31, .76 ** paidCount)
        const begin = cursor
        for (let j = start; j < start + length; j++) {
          const s = this.reels[j].sprites[LINES[line][j] + 1]
          tl.call(
            () => {
              this.audio.note(j - start, result.combo)
              this.pulse(s, 1.27)
              this.fx.burst(at(j), f, this.size * 0.64, 10)
            },
            [],
            cursor,
          )
          cursor += 0.103 * pace
        }
        cursor = this.matchEffects(landed, hit, tl, cursor)
        tl.call(
          () => {
            this.fx.impact(strength, tl)
            if (juice) this.audio.glug()
            else if (hit.paid > 0) this.audio.payout(strength, hit === finale)
            this.fx.burst(mid, f, this.size * 1.3, 12 + strength * 6)
            const gross = Math.round(rulesFor(after).base[f] * rulesFor(after).streak[length] * result.combo)
            const base = gross - (hit.held ? Math.ceil(gross * RULES.fee) : 0)
            const change = hit.zest || hit.royal ? base.toLocaleString('en-US') + ' → ' : ''
            this.fx.popup(
              mid,
              `${change}+${hit.paid.toLocaleString('en-US')} ${juice ? FRUITS[f].toUpperCase() + ' JUICE' : 'COINS'}!`,
              juice ? '#65ff97' : colors[f],
            )
          },
          [],
          cursor,
        )
        tl.call(() => {
          const target = juice ? this.tanks[f].box : this.bounds(document.querySelector<HTMLElement>('#coins')!)
          this.fx.pour(mid, center(target), f, this.size)
        }, [], cursor)
        if (juice) tl.call(() => {
          pending[f] += hit.paid
          this.fill(f, pending[f], 1)
        }, [], cursor + 0.4)
        cursor += hit === lead ? 1.14 : .76 * pace
        if (lead && !bet && !this.reduceMotion.matches && hit.paid > 0) {
          const progress = { t: 0 }
          tl.to(progress, {
            t: 1, duration: cursor - begin, ease: 'none',
            onUpdate: () => this.displays.payout(hit, progress.t, juice),
            onComplete: () => this.displays.clear(),
          }, begin)
        }
      }
      for (const t of result.completed) {
        if (t.kind !== 'match') continue
        const index = before.tasks.findIndex((task) => task.fruit === t.fruit)
        tl.call(() => replaceTask(index), [], reveal)
        rewardTask(t, cursor)
        cursor += 0.91
      }
      const warning = result.offer
      if (warning?.overflow && !this.reduceMotion.matches) {
        const f = warning.fruit
        tl.call(
          () => {
            this.fill(f, after.juice[f], -1)
            this.fx.burst(center(this.tanks[f].box), f, this.size * 1.16, 29)
            this.fx.impact(3.2, tl)
            this.fx.popup(this.pos(3, 1), FRUITS[f].toUpperCase() + ' OVERFLOW!', '#ff8151')
            this.audio.overflow()
          },
          [],
          cursor + 0.21,
        )
        cursor += 1.25
      }
      const end = cursor + (result.total ? 0.35 : 0.02)
      tl.call(done, [], Math.max(end, expiryEnd))
    })
  }
}
