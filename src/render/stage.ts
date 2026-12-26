import { planPump, type PumpPlan } from '../fx/pumpPlan'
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
  LINES,
  slot,
  sum,
  symbol,
  type Transfer,
  type Game,
  type Wheel,
} from '../engine/game'
import { type Synth } from '../audio/synth'
import { drawJuiceBubbles, drawReply, juiceArc, lightning } from '../fx/powerPaths'
import { Effects, type Point } from '../fx/effects'
import { beatPeriod, heartbeat, introDuration, titleLead, wave } from '../fx/marquee'
import { Lights } from './lights'
import { AdaptiveResolution, stageResolution } from './resolution'
import {rulesFor,modifier} from '../engine/levels'
import { loadLevel, pourSequence, reservoirLevel } from '../fx/pour'
import { planWins, landingCue, spinLanding, replyLabel, replyPowers, type Chain, type ReplyPowers } from '../fx/chain'
import { victoryBeat } from '../audio/timing'
import { royalPose, winScenes, type PowerScene } from '../fx/powerScene'
import { winTiming, type WinTiming } from '../fx/winTiming'
import { kick, reelMotion, settle } from '../fx/reel'
import { challengeStops, legendaryPlan } from '../fx/challenge'
import { juiceBall } from '../fx/stream'
import { Displays } from './displays'
import { drainDuration } from './overflow/drain'
import { Upgrade } from './upgradeFlow'
import { infusion, motionBlur, plasma, shader, tankShader } from '../fx/shaders'
import { artTier, colors, displayTier, loadFruitTextures, shadowSize } from './fruit'
import { Upgrades } from './upgrades'
import { Collection } from './collection'
import { harvestFlows, taskFlows, type Flow } from '../fx/collection'
import { taskCard } from '../ui/hud'
import { heldMessage } from '../ui/panels'
import juiceEmblem from '../assets/cabinet/juice-emblem.webp'

type Box = { x: number; y: number; width: number; height: number }
type BasketFlight = Cell & { f: number; to?: Point }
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
  private bloom = this.window.addChild(new Container<Sprite>())
  private gleam = new Container<Sprite>()
  private chain?: Chain
  private marks: (Chain & { time: number; powers: ReplyPowers })[] = []
  private traces = new Graphics()
  private strikeTime = -1
  private reply?: { start: number; duration: number; powers: ReplyPowers }
  private zestStart?: number
  private paying = false
  private pulseLight = 0
  private spinOrigin = 0
  private streams = new Graphics()
  private collection!: Collection
  private taskLayer = new Container()
  private taskShade = this.taskLayer.addChild(new Graphics())
  private taskMask = new Graphics()
  private taskStreams!: Collection
  private payout?: { card: HTMLElement; index: number; source: Point; header: Box }
  private ports: Point[] = []
  private portrait = matchMedia('(orientation: portrait)')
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
  // New upgrade meshes must stay below the gleam and Wild copy overlays.
  private upgrades = new Upgrades(this.window.addChild(new Container()))
  // Above the fruit and their upgrades, below gleams, paylines and every win effect.
  private badges = this.window.addChild(new Container<Sprite>())
  private markers = document.querySelector('#markers')!.getElementsByTagName('span')
  private tanks = colors.map((color, i) => {
    const sprite = new Sprite(Texture.WHITE)
    const fluid = tankShader(color)
    fluid.uniforms.uTime = i * 3
    sprite.filters = [fluid.filter]
    const row = document.querySelector<HTMLElement>(`.tank[data-tank="${i}"]`)!
    const glass = row.querySelector<HTMLElement>('.glass')!
    const chamber = row.querySelector<HTMLElement>('.reservoir')!
    return { row, glass, chamber, sprite, fluid, box: { x: 0, y: 0, width: 0, height: 0 } }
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
  private board: HTMLElement
  constructor(
    private audio: Synth,
    game: Game,
    private onBalance: (fruit: number, n: number) => void,
  ) {
    this.game = game
    this.scene = document.querySelector('#stage')!
    this.board = document.querySelector('#board')!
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
    drop.fetchPriority = 'high'
    drop.src = juiceEmblem
    const [textures] = await Promise.all([
      loadFruitTextures(this.game.wheels), renderer, this.lights.load(), this.fx.load(), drop.decode(),
    ])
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
    this.window.addChild(this.gleam, this.traces)
    this.collection = new Collection(this.window, textures.tiers[0][0].source)
    this.window.mask = this.mask
    this.glow.blendMode = 'add'
    this.halo.filters = [this.glow]
    this.app.stage.addChild(this.lights.layer, this.streams, this.fx.layer)
    this.app.stage.addChild(this.taskLayer, this.taskMask)
    this.taskLayer.mask = this.taskMask
    this.taskLayer.visible = false
    this.taskStreams = new Collection(this.taskLayer, textures.tiers[0][0].source, 4)
    this.resize()
    this.sync(this.game)
    void textures.warm().then(() => {
      if (!this.active && !this.opening) this.drawBoard()
    }).catch(error => console.warn('Extra fruit artwork unavailable', error))
    this.app.ticker.maxFPS = this.quality.fps
    const cabinet = document.querySelector<HTMLElement>('#game')!
    this.app.ticker.add((ticker) => {
      const delta = ticker.deltaMS * 0.001
      this.elapsed += delta
      this.displays.idle(this.elapsed)
      this.sky.visible = this.power > 0 && !this.reduceMotion.matches
      if (this.sky.visible) {
        this.ambient.uniforms.uTime += delta * (1 + this.power * 2.7)
        this.ambient.uniforms.uForce = this.power
      }
      const boosted = cabinet.dataset.powers?.includes('2')
      this.tanks.forEach(({ fluid, row }) => {
        const u = fluid.uniforms
        // Use the displayed risk, including Pressure Valve and protected spins.
        u.uRisk = Number(row.style.getPropertyValue('--pressure'))
        u.uAccent = row.classList.contains('forecast') || row.classList.contains('drained') ? 1 : boosted ? -1 : 0
        if (!this.reduceMotion.matches) u.uTime += delta * (1 + u.uRisk * 1.65)
      })
      if (this.chain) this.lightChain()
      if (this.marks.length) this.drawMarks()
      this.lights.update(delta, this.reduceMotion.matches, this.power, this.chain ? this.pulseLight : undefined)
      if (this.opening) this.animateIntro(delta)
      else if (!this.active && !this.reduceMotion.matches) this.animateUpgrades(delta)
      this.alignLegendaryRings()
      if (this.line !== -1) this.drawBeam()
      this.upgrades.update(this.reduceMotion.matches ? 0 : delta)
      this.updateBadges()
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
    // On tall phones the warning strip changes the tank panel independently.
    new ResizeObserver(() => this.resizeTanks()).observe(document.querySelector('#tanks')!)
    window.addEventListener('resize', () => this.resize())
  }
  intro(mode: 'opening' | 'reload', complete: () => void) {
    if (this.audio.enabled) this.audio.unlock()
    const theme = this.game.last?.offer ? 'legendary' : mode === 'reload' ? 'waiting' : 'start'
    // Refresh resumes the saved game without waiting for the opening reel animation.
    if (mode === 'reload') {
      this.audio.music.play(theme)
      return complete()
    }
    void this.audio.music.intro(theme, titleLead, this.audio.enabled).then((clock) => {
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
      this.displays.clear()
      opening.complete()
    } else {
      this.displays.surge(opening.elapsed, opening.elapsed / victoryBeat, undefined, 'intro')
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
        if (f !== 5) effect.time = time
        const phase = time * idleSpeed[f] + row
        const p = this.pos(i, row)
        // A short, pendulum-like arc for the cherries. Other fruit gently lift.
        const dx = f === 3 ? 0.032 * Math.sin(phase) : 0
        const dy = f === 3 ? 0.01 * Math.cos(2 * phase) : 0.024 * Math.sin(phase)
        sprite.position.set(p.x + dx * this.size, p.y + dy * this.size)
      }
    })
  }
  private pos(i: number, row: number) {
    return { x: this.x + (i + 0.5) * this.width, y: this.y + (row + 0.5) * this.height }
  }
  private alignLegendaryRings() {
    const secured = this.board.getElementsByClassName('secured')
    if (secured.length && !this.reduceMotion.matches) {
      // Sample audio at render time. The victory tween may still be on the previous frame.
      const position = this.audio.music.beatPosition
      const time = position !== undefined ? position * victoryBeat
        : this.lights.victoryTime ?? (this.elapsed - this.spinOrigin) * victoryBeat / this.audio.music.beat
      this.board.style.setProperty('--splash-beat', String(heartbeat(time)))
    } else {
      this.board.style.removeProperty('--splash-beat')
    }
    for (const cell of secured) {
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
    document.querySelectorAll<HTMLElement>('#gauges, #reel-glass').forEach((layer) =>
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
    // Let portrait fruit fill more of each narrow reel without crossing the rails.
    const widthLimit = this.portrait.matches ? .96 : .88
    this.size = Math.min(this.width * widthLimit, this.height * .96)
    this.glow.strength = this.size * 0.04
    this.glow.padding = Math.ceil(this.glow.strength * 5)
    this.mask.clear().roundRect(this.x, this.y, box.width, box.height, box.width * .022).fill(0xffffff)
    this.resizeTanks()
    this.drawBoard()
  }
  private resizeTanks() {
    if (this.payout) this.layoutPayout(this.payout.card, this.payout.index)
    this.tanks.forEach((tank, f) => {
      const b = (tank.box = this.bounds(tank.glass))
      const bulb = this.bounds(tank.chamber)
      this.ports[f] = center(bulb)
      const r = bulb.width / 2
      const pad = .16 * r
      const cx = bulb.x + r - b.x + pad
      tank.sprite.position.set(b.x - pad, bulb.y - pad)
      tank.sprite.width = cx + r + pad
      tank.sprite.height = 2 * (r + pad)
      tank.fluid.uniforms.uGlass.set([b.width, b.height / 2, cx, r])
    })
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
  private updateBadges() {
    const pool = this.badges.children
    const width = Math.min(this.width * 0.47, this.height * 0.56, Math.max(24, this.size * 0.45))
    // Keep the badge touching the fruit even on very wide or tall reels.
    const right = Math.min(this.width * 0.45, this.size * 0.55)
    const top = Math.min(this.height * 0.46, this.size * 0.55)
    let used = 0
    for (const marker of this.markers) {
      const { i, r, weight } = marker.dataset
      const fruit = this.reels[Number(i)].sprites[Number(r) + 1]
      if (!fruit.visible || !fruit.alpha) continue
      const badge = pool[used++] ?? this.badges.addChild(new Sprite())
      badge.visible = true
      badge.alpha = fruit.alpha
      badge.texture = this.textures.markers[Number(weight) - 1]
      badge.scale.set(width / badge.texture.width)
      badge.position.set(fruit.x + right - width, fruit.y - top)
    }
    for (; used < pool.length; used++) pool[used].visible = false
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
  private levels(n: number) {
    return { uFill: loadLevel(n), uLevel: reservoirLevel(n / modifier(this.game, 'overflow')) }
  }
  private fill(f: number, n: number, force: number, intake: boolean | 'prize' = false) {
    this.onBalance(f, n)
    const u = this.tanks[f].fluid.uniforms
    gsap.killTweensOf(u)
    u.uIntake = 0
    if (this.reduceMotion.matches) {
      Object.assign(u, this.levels(n), { uForce: 0 })
      return
    }
    const { uFill, uLevel } = this.levels(n)
    gsap.to(u, { uFill, duration: 0.52, ease: 'power2.inOut' })
    gsap.to(u, { uLevel, delay: force > 0 ? .24 : 0, duration: .39, ease: 'sine.inOut' })
    u.uForce = Math.sign(force)
    gsap.to(u, { uForce: 0, duration: .78, ease: 'none' })
    if (intake) {
      u.uIntake = intake === 'prize' ? -1 : 1
      gsap.to(u, { uIntake: 0, duration: intake === 'prize' ? .68 : .54, ease: 'none' })
    } else if (force > 0) this.fx.burst(center(this.tanks[f].box), f, this.size * 0.62, 10)
  }
  sync(g: Game, animate = false) {
    if (this.opening) this.displays.clear()
    this.opening = undefined
    this.displays.prepare(g)
    if (animate && !this.reduceMotion.matches) this.lights.play('pour', 1.2)
    else this.lights.play('idle')
    this.game = g
    this.drawBoard()
    this.tanks.forEach(({ fluid }, f) => {
      const levels = this.levels(g.juice[f])
      const change = levels.uFill - fluid.uniforms.uFill
      if (animate && change) this.fill(f, g.juice[f], change)
      else {
        gsap.killTweensOf(fluid.uniforms)
        Object.assign(fluid.uniforms, levels, { uForce: 0, uIntake: 0 })
      }
    })
  }

  preparePump() {
    this.displays.preparePump()
  }

  private playPump(plan: PumpPlan, draw: (time: number) => boolean, after: Game, reveal: () => void) {
    const sounds = this.audio.pumpSounds()
    const { cue, finish, drain } = plan
    const length = plan.duration - cue
    const clock = { time: 0 }
    return new Promise<void>((resolve) => {
      let shown = false,
        finished = false
      const show = () => {
        if (!shown) {
          shown = true
          this.sync(after, !finished)
          after.juice.forEach((balance, fruit) => this.onBalance(fruit, balance))
          reveal()
        }
      }
      const done = () => {
        if (finished) return
        finished = true
        this.active = undefined
        this.finish = undefined
        sounds.stop()
        this.audio.music.finishWin()
        this.displays.clear()
        show()
        resolve()
      }
      const cancel = () => {
        this.audio.music.play('waiting')
        done()
      }
      this.finish = cancel
      const tl = (this.active = gsap.timeline())
      sounds.play('ignition', 0.83, 1, -0.18)
      tl.to(
        clock,
        {
          time: length,
          duration: length,
          ease: 'none',
          onUpdate: () => {
            if (!draw(clock.time)) {
              tl.kill()
              cancel()
            }
          },
        },
        0,
      )
      tl.call(() => sounds.play('surge', 0.63), [], 0.11)
      tl.call(() => sounds.play('effervescence', 0.49), [], 0.37)
      const build = Math.max(0, finish - cue - 3.611)
      tl.call(() => this.audio.music.pumpRise(finish - cue - build), [], build)
      plan.hits.forEach((hits, index) =>
        hits.forEach((hit, j) => {
          const row = plan.rows[index].row
          tl.call(
            () =>
              sounds.play(
                'pop',
                0.78,
                0.82 + row * 0.16 + j * 0.05,
                (index - (plan.rows.length - 1) / 2) * 0.52,
              ),
            [],
            hit - cue,
          )
        }),
      )
      tl.call(
        () => {
          sounds.stop()
          sounds.play('release', 0.97)
          this.audio.music.play('bonus')
          show()
        },
        [],
        finish - cue,
      )
      tl.call(() => this.audio.button('rebound'), [], drain - cue + plan.bonus.beat)
      tl.eventCallback('onComplete', done)
    })
  }
  async pour(
    before: Game,
    after: Game,
    moves: Transfer[],
    update: (fruit: number, progress: number, tier: number, boosted: boolean, arrived: boolean) => void,
    revealHud: () => void,
  ) {
    this.preview(-1)
    if (this.reduceMotion.matches) return this.sync(after)
    // Only the presentation copy passes through intermediate tiers.
    this.sync(before)
    gsap.killTweensOf(this, 'power')
    const index = moves[0].wheel
    const wheel = before.wheels[index]
    const { pumpBeat, bonus } = this.audio.music
    const plan = planPump(wheel, moves, pumpBeat, bonus, colors, before.seed % 99991)
    const draw = this.displays.beginPump(plan, this.textures.tiers)
    if (draw) return this.playPump(plan, draw, after, revealHud)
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
            Object.assign(u, this.levels(balance))
            u.uForce = Math.min(0, (time - delay) / .78 - 1)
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
  private clearChain() {
    this.reply = undefined
    this.zestStart = undefined
    this.chain = undefined
    this.paying = false
    this.bloom.visible = this.gleam.visible = false
    this.pulseLight = 0
    this.camera.pivot.set(0)
  }

  private strike(count: number, payout = false) {
    this.strikeTime = this.elapsed
    this.audio.strike(count, payout)
  }

  // Reuse the actual reel textures, including upgraded symbols and wilds.
  // The halo sits behind the fruit and the additive copy lights its skin.
  private lightChain() {
    if (this.reduceMotion.matches) return this.clearChain()
    const { count, hit } = this.chain!
    const beat = this.audio.music.beatPosition ?? (this.elapsed - this.spinOrigin) / this.audio.music.beat
    const reply = this.reply !== undefined
    const age = this.elapsed - (this.reply?.start ?? this.strikeTime)
    const kick = Math.exp(-age * (reply ? 8 : 10))
    const power = 0.46 + 0.135 * (count - 3)
    const lift = (this.pulseLight = reply ? kick : Math.max(kick, heartbeat(beat * victoryBeat)))
    const shake = this.size * (reply ? 0.012 : 0.134 * power) * kick
    this.camera.pivot.set(shake * Math.sin(age * 92), shake * 0.75 * Math.cos(age * 118))
    this.gleam.visible = this.bloom.visible = true
    for (let j = 0; j < Math.max(this.bloom.children.length, count); j++) {
      let halo = this.bloom.children[j],
        light = this.gleam.children[j]
      if (!halo) {
        halo = this.bloom.addChild(new Sprite())
        light = this.gleam.addChild(new Sprite())
        for (const s of [halo, light]) {
          s.anchor.set(0.5)
          s.blendMode = 'add'
        }
      }
      halo.visible = light.visible = j < count
      if (j >= count) continue
      const wheel = hit.start + j
      const fruit = this.reels[wheel].sprites[LINES[hit.line][wheel] + 1]
      const burst = j === count - 1 ? kick : 0
      const swell = 1 + power * (0.035 + 0.102 * lift + 0.09 * burst)
      const base = this.size / Math.max(fruit.texture.width, fruit.texture.height)
      // Let the individual payout notes take over scaling after the roll.
      if (reply) fruit.scale.set(base * (1 + 0.18 * kick * Math.max(0, 1 - age / 0.4)))
      else if (!this.paying) fruit.scale.set(base * swell)
      light.position.copyFrom(fruit.position)
      // Use the overlay for a Wild copy so the underlying reel never needs restoring.
      const copy = this.reply && age < this.reply.duration && this.reply.powers.wilds.includes(wheel)
        ? Math.sin(Math.PI * age / this.reply.duration) : 0
      if (copy > 0) {
        light.blendMode = 'normal'
        light.texture = this.textures.tiers[0][hit.fruit]
        light.scale.set((this.size * (0.66 + 0.45 * copy)) / Math.max(light.texture.width, light.texture.height))
        light.alpha = Math.min(1, copy * 1.65)
      } else {
        light.blendMode = 'add'
        light.texture = fruit.texture
        light.scale.copyFrom(fruit.scale)
        light.alpha = reply ? 0.035 + 0.45 * lift : 0.12 + power * (0.39 * lift + 0.18 * burst)
      }
      halo.texture = this.textures.bloom.get(fruit.texture)!
      halo.position.copyFrom(fruit.position)
      halo.scale.set((fruit.width * (1.13 + (reply ? 0.36 : 0.15) * lift)) / shadowSize)
      halo.tint = parseInt(colors[hit.fruit].slice(1), 16)
      halo.alpha = reply ? 0.32 + 0.68 * lift : 0.66 + 0.33 * lift
    }
  }

  private cellPoint = (c: Cell) => this.pos(c.wheel, c.row)

  // Preview powers on every match. Only secondary matches need a separate line.
  private drawMarks() {
    const g = this.traces.clear()
    const duration = this.audio.music.beat
    this.marks = this.marks.filter(m => !this.reduceMotion.matches && this.elapsed - m.time < duration)
    for (const { hit, count, time, powers } of this.marks) {
      const t = (this.elapsed - time) / duration
      const alpha = (this.chain ? 0.5 : 1) * Math.min(1, (1 - t) * 2)
      const ink = powers.juice ? 0x49ff83 : parseInt(colors[hit.fruit].slice(1), 16)
      const points = indices(count).map(j => {
        const i = hit.start + j
        return this.pos(i, LINES[hit.line][i])
      })
      if (hit === this.chain?.hit) {
        drawReply(g, powers, points, hit.start, this.size, t, this.cellPoint)
        continue
      }
      for (const [color, width, opacity] of [[ink, 0.095, 0.24], [ink, 0.041, 1], [0xffffff, 0.015, 0.98]]) {
        g.moveTo(points[0].x, points[0].y)
        for (const p of points.slice(1)) g.lineTo(p.x, p.y)
        g.stroke({ color, width: this.size * width, alpha: alpha * opacity, join: 'round', cap: 'round' })
      }
      for (const p of points) {
        g.circle(p.x, p.y, this.size * 0.054).fill({ color: ink, alpha })
        g.circle(p.x, p.y, this.size * 0.03).fill({ color: 0xffffff, alpha })
      }
      drawReply(g, powers, points, hit.start, this.size * 0.64, t, this.cellPoint)
      const end = points[count - 1]
      g.circle(end.x, end.y, this.size * (0.13 + 0.4 * t)).stroke({
        color: ink, width: this.size * 0.023, alpha: alpha * (1 - t),
      })
    }
  }

  private drawBeam() {
    const g = this.beam.clear()
    const nodes = LINES[this.line].map((r, i) => this.pos(i, r)).slice(this.start, this.end)
    const w = this.size * (this.reply !== undefined
      ? 0.026 + 0.05 * this.pulseLight
      : this.chain ? 0.035 + 0.022 * this.pulseLight : 0.047)
    const tint =
      this.beamTint === 0x49ff83
        ? this.beamTint
        : this.line >= 3 && this.game.boosts?.includes(0) && !this.game.last?.offer
          ? 0xffea32
          : this.active
            ? this.beamTint
            : 0x00eaff
    // Blur only the outer stroke so the core and pulsing markers stay sharp.
    const stroke = (layer: Graphics, color: number, width: number, alpha: number) => {
      layer.moveTo(nodes[0].x, nodes[0].y)
      for (let i = 1; i < nodes.length; i++) layer.lineTo(nodes[i].x, nodes[i].y)
      layer.stroke({ color, width: w * width, alpha, cap: 'round', join: 'round' })
    }
    stroke(this.halo.clear(), tint, this.chain ? 4.7 : 3, 0.85)
    stroke(g, tint, 1.5, 0.9)
    stroke(g, 0xffffff, 0.56, 1)
    if (this.reply !== undefined) {
      const age = this.elapsed - this.reply.start
      drawReply(g, this.reply.powers, nodes, this.start, this.size, age / this.reply.duration, this.cellPoint)
      const t = age / 0.26
      if (t < 1) for (const p of nodes) {
        g.circle(p.x, p.y, this.size * (0.4 + 0.22 * t)).stroke({
          color: tint, width: this.size * 0.02, alpha: 0.64 * (1 - t) ** 2,
        })
      }
    }
    if (this.chain?.juice && this.paying && !this.reply) {
      drawJuiceBubbles(g, nodes, this.size * 1.4, (this.elapsed - this.strikeTime) / 0.6)
    }
    // A pressure ring leaves the newest fruit as the low hit decays.
    if (this.chain && !this.paying) {
      const t = (this.elapsed - this.strikeTime) / 0.32
      if (t >= 0 && t < 1) {
        const p = nodes[nodes.length - 1]
        g.circle(p.x, p.y, this.size * (0.38 + 0.47 * t)).stroke({
          color: 0xbfffff,
          width: w * 0.62,
          alpha: 0.84 * (1 - t) ** 2,
        })
      }
    }
    nodes.forEach((p, i) => {
      const pulse = this.chain
        ? this.pulseLight
        : this.reduceMotion.matches
          ? 0.5
          : 0.5 + 0.5 * Math.sin(i * 1.4 - this.elapsed * 6)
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
          this.displays.roll('upgrade', 1, 0, effect,clock.age)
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
    const title = cabinet.querySelector<HTMLElement>('.title-art')!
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
          if (!reduced && challenge && this.board.classList.contains('win-fruit')) {
            this.displays.victory(challenge, position, beat, pulse.totalTime())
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
      fadeTitle: (end: number) => {
        if (reduced || challenge?.royal || challenge?.overflow) return
        // Extra paylines can keep the smaller win title up after the glass clears.
        const fade = 1.5 * this.audio.music.beat
        tl.fromTo(title, { '--win-mix': 1 }, {
          '--win-mix': 0, duration: fade, ease: 'sine.inOut', immediateRender: false,
        }, end - fade)
      },
      end: () => {
        pulse.kill()
        cabinet.classList.remove('legend-win')
        title.style.removeProperty('--win-mix')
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
    // Keep the source label close to the fruit on stacked phone screens.
    if (f !== 0 || !this.displays.wideLiquidDeck)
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

  private soundPower(tl: gsap.core.Timeline, at: number, duration: number, { kind, tier, fortune }: PowerScene) {
    if (fortune) {
      const start = at + fortune.entry * duration
      const length = (fortune.impact - fortune.entry) * duration
      const accents = tier >= 5 ? [0, .25, .5, .625, .75, 1] : tier >= 3 ? [0, .5, .75, 1] : [0, 1]
      for (const phase of accents)
        tl.call(() => this.audio.fortune(tier, phase), [], start + phase * length)
      return
    }
    const phases = kind === 'flavor' ? [0,.4,.48,.56,.64]
      : kind === 'basket' ? [0,.56] : kind === 'zest' ? [0] : [0,.5]
    phases.forEach((v, i) => tl.call(() => this.audio.power(kind, i), [], at + v*duration))
  }

  private beforeRoll(tl: gsap.core.Timeline, at: number, duration: number, scene: PowerScene) {
    this.soundPower(tl, at, duration, scene)
    const clock = { t: 0 }
    tl.to(clock, {
      t: 1, duration, ease: 'none',
      onUpdate: () => this.displays.power(scene, clock.t,duration),
      onComplete: () => this.displays.clear(),
    }, at)
  }

  private flavor(g: Game, tl: gsap.core.Timeline) {
    const { sources, income } = kiwiFlavor(g)
    if (!sources.length || this.reduceMotion.matches) return 0
    const kiwis = sources.filter(s => s.fromKiwi)
    const beat = this.audio.music.waitingBeat
    const orange = kiwis.map(c => concentrate(g,c.wheel,c.row)).find(Boolean)
    const delay = orange ? 2 * beat : 0
    if (orange) {
      this.beforeRoll(tl, 0, delay, {
        kind: 'concentrate', origin: orange, figure: '+' + orange.percent + '%', target: 4,
        contents: [], cells: [], tier: this.tier(g,orange),
      })
      this.concentrate(g,kiwis,tl,Math.max(0,beat-.35))
    }
    const duration = 3 * beat
    const release = delay + duration * .54
    const first = kiwis[0] ?? sources[0]
    this.beforeRoll(tl,delay,duration,{
      kind: 'flavor', origin: first, target: 4, figure: '+' + sum(income) + ' JUICE',
      contents: [], cells: first.cells, roots: sources, tier: this.tier(g,first),
    })
    for (const { wheel, row } of kiwis) {
      const sprite = this.reels[wheel].sprites[row + 1]
      const base = this.size / Math.max(sprite.texture.width, sprite.texture.height)
      tl.call(() => this.fx.burst(this.pos(wheel, row), 4, this.size, 6), [], release - 0.23)
      tl.to(sprite.scale, { x: base * 1.3, y: base * 1.3, ease: 'sine.inOut', duration: 0.28 }, release - 0.28)
      tl.to(sprite.scale, { x: base, y: base, ease: 'back.out(2)', duration: 0.3 }, release + 0.04)
    }
    tl.call(() => {
      this.activateGroup(g, kiwis.length ? kiwis : sources, 4, sum(income))
    }, [], release)
    // Adjacent Kiwis can share a neighbor. Render one vortex per physical
    // source, while the engine still credits every contribution.
    const cells = sources.flatMap(s => s.cells).filter(c => c.gain > 0)
    const unique = new Map(cells.map(c => [c.wheel * 3 + c.row, c]))
    const flows = Array.from(unique.values(), c => ({
      ...c, primary: true, vortex: true, start: c.wheel * .015, arrival: .94,
    }))
    const end = Math.max(release + .59, delay + duration)
    if (flows.length) this.transfer(tl, flows, release, end - release - .12, false)
    return end
  }

  private floatRoyal(tl: gsap.core.Timeline, cell: Cell, start: number, duration: number) {
    const berry = this.reels[cell.wheel].sprites[cell.row + 1]
    const clock = { time: 0 }
    let alpha: number, tint: number
    tl.to(clock, {
      time: duration, duration, ease: 'none',
      onStart: () => {
        alpha = berry.alpha
        tint = berry.tint
      },
      onUpdate: () => {
        const p = this.cellPoint(cell)
        const pose = royalPose(clock.time, duration)
        berry.alpha = alpha + (1 - alpha) * pose.strength
        berry.tint = 0xffffff
        berry.position.set(p.x, p.y + this.size * pose.y)
        berry.scale.set((this.size * pose.scale) / berry.texture.width)
      },
      onComplete: () => { berry.tint = tint },
    }, start)
  }

  private matchEffects(
    g: Game, hit: Hit, tl: gsap.core.Timeline, begin: number,
    timing: WinTiming, powers: ReturnType<typeof matchPowers>, wildAt: number, hasFortuneScene: boolean,
  ) {
    const { lemon, zest, berry, royal } = powers
    const { powerStart, concentrateAt, surgeAt, royalDelay } = timing
    const cursor = begin + surgeAt
    const row = (i: number) => LINES[hit.line][i]
    const path = indices(hit.length).map((j) => this.pos(hit.start + j, row(hit.start + j)))
    const wilds = hit.wilds ?? []
    if (wilds.length) {
      tl.call(() => {
        this.activate(g, { wheel: wilds[0], row: row(wilds[0]) }, 3, '', false)
        for (const i of wilds)
          this.fx.power(this.pos(i, row(i)), 3, this.size, this.tier(g, { wheel: i, row: row(i) }))
      }, [], begin + powerStart)
      tl.call(() => {
        for (const i of wilds) {
          const sprite = this.reels[i].sprites[row(i) + 1]
          this.upgrades.set(sprite, hit.fruit, 0)
          sprite.texture = this.textures.tiers[0][hit.fruit]
          this.pulse(sprite, 1.33)
        }
      }, [], begin + wildAt)
    }
    if (surgeAt > concentrateAt) {
      // The jet is released 350 ms into the squeeze. Land it on the next beat.
      this.concentrate(g, [lemon, berry].filter((c): c is Cell => !!c), tl, begin + timing.jetAt - 0.35)
    }
    if (lemon) {
      tl.call(() => {
        if (this.chain?.hit === hit) {
          this.zestStart = this.elapsed
          this.audio.discharge()
        }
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
      tl.call(() => {
        this.beamTint = parseInt(colors[hit.fruit].slice(1), 16)
        this.activate(g, berry, 5, '×' + royal, false)
      }, [], start)
      this.floatRoyal(tl, berry, start, begin + timing.awards[0].impact - start)
      // Royal Fortune already draws the source and payline on the glass.
      // Other modes get the short link used by the follow-up wins.
      if (!hasFortuneScene) {
        this.drawPower(tl, start, 0.49, time =>
          drawReply(this.streams, { berry, jets: [], wilds: [], juice: false, lemon: undefined },
            path, hit.start, this.size, time / 0.49, this.cellPoint))
      }
    }
    if (lemon) {
      const tier = this.tier(g, lemon)
      this.drawPower(tl, cursor, 0.75, time => lightning(this.streams, path, lemon.wheel - hit.start, this.size, time, tier))
    }
    // Restore the physical Cherries before resolving another line.
    if (wilds.length)
      tl.call(
        () => {
          for (const i of wilds) this.paint(i, g.wheels[i])
        },
        [],
        begin + timing.awards[0].transfer,
      )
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
        if (!to) return // Tank-bound juice uses the masked collection mesh.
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

  private layoutPayout(card: HTMLElement, index: number) {
    const box = this.bounds(document.querySelectorAll<HTMLElement>('#tasks .task')[index])
    Object.assign(card.style, {
      left: box.x + 'px', top: box.y + 'px', width: box.width + 'px', height: box.height + 'px',
    })
    const panel = (selector: string) => this.bounds(document.querySelector<HTMLElement>(selector)!)
    const header = panel('header')
    const phone = this.portrait.matches
    const middle = phone ? this.bounds(this.board) : header
    const radius = panel('main').width * (phone ? .031 : .0192)
    this.taskShade.clear().rect(middle.x, middle.y, middle.width, middle.height).fill(0x04031c)
    this.taskMask.clear()
    for (const rect of [panel('#tasks'), middle, panel('#tanks')]) {
      this.taskMask.roundRect(rect.x, rect.y, rect.width, rect.height, radius).fill(0xffffff)
    }
    this.payout = { card, index, header, source: { x: box.x + box.width * .5, y: box.y + box.height * .25 } }
  }

  private endPayout() {
    if (!this.payout) return
    this.fx.finishPayout(this.payout.card)
    this.payout = undefined
    this.taskLayer.visible = false
    this.taskStreams.clear()
  }

  private transfer(tl: gsap.core.Timeline, flows: Flow[], at: number, duration: number, harvest: boolean) {
    const clock = { t: 0 }
    const origins = flows.filter(f => f.primary)
    tl.to(clock, {
      t: 1, duration, ease: 'none',
      onUpdate: () => {
        const t = clock.t
        if (harvest) {
          // A payout already owns its own highlights. Only compress the
          // pre-spin fruit, leaving locks and the underlying reel data intact.
          const focus = Math.min(1, t * 7, (1 - t) * 7)
          for (const reel of this.reels) {
            for (const sprite of reel.sprites) sprite.alpha = 1 - .57 * focus
          }
          for (const flow of origins) {
            const s = this.reels[flow.wheel].sprites[flow.row + 1]
            const p = Math.max(0, (t - flow.start) / (flow.arrival - flow.start))
            const push = Math.sin(Math.PI * Math.min(1, p / (flow.vortex ? .39 : .19)))
            const squeeze = Math.min(1, Math.max(0, (p - (flow.vortex ? .25 : .1)) * 4)) * focus
            const base = this.size / Math.max(s.texture.width, s.texture.height)
            s.alpha = 1 - squeeze * .77
            s.scale.set(base * (1 + push * .12 - squeeze * (flow.vortex ? .66 : .23)))
          }
        }
        this.collection.draw(flows, t, {
          x: this.x, y: this.y, width: this.width * 7, height: this.height * 3,
        }, this.size, this.portrait.matches, this.ports)
      },
      onComplete: () => this.collection.clear(),
    }, at)
  }

  private collectTicket(g: Game, tl: gsap.core.Timeline, offset: number, replaceTask: (i: number) => void, harvesting: boolean) {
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
          baskets.push({ wheel, row, f })
      }
    })
    if (!flights.length && !baskets.length) return offset
    let basketEnd = 0
    if (baskets.length) {
      const first = baskets.reduce((a,b) => this.tier(g,a) >= this.tier(g,b) ? a : b)
      const contents = [...new Set(baskets.filter(b => b.row === first.row && b.wheel === first.wheel).map(b => b.f))]
      const duration = this.audio.music.waitingBeat * 3
      this.beforeRoll(tl,offset,duration,{
        kind: 'basket', origin:first, target:2, contents, cells:[],
        figure: '+' + baskets.length + ' FRUIT', tier:this.tier(g,first),
      })
      basketEnd = offset + duration
      offset += duration * .56
      tl.call(() => this.showBaskets(g, baskets), [], offset)
    }
    // Share the ordinary task clock without sending loose task particles
    // across the streams. Let the basket open before its vortex starts.
    if (harvesting) return baskets.length ? Math.max(basketEnd - .12, offset + .56) : offset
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
            juiceBall(this.streams, x, y, this.size * 0.045, color)
          }
        },
        onComplete: () => this.streams.clear(),
      },
      offset,
    )
    return Math.max(basketEnd,offset + (baskets.length ? 0.68 : duration))
  }
  async play(before: Game, after: Game, onLand: (wheel: number) => void, onReveal: () => void) {
    const drainTime = this.displays.tap()
    const opening = this.audio.music.fadeIntro()
    this.preview(-1)
    const result = after.last!
    const { lead, matches } = planWins(result)
    const big = isBigWin(result)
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
        this.endPayout()
        this.collection.clear()
        this.clearChain()
        this.marks = []
        this.traces.clear()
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
            Object.assign(this.tanks[f].fluid.uniforms, this.levels(after.juice[f] - amount))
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
        const index = before.tasks.findIndex(task => task.fruit === t.fruit)
        const flows = taskFlows(t)
        const duration = t.kind === 'match' ? .9 : 1.14
        const clock = { p: 0 }
        tl.call(() => {
          if (t.kind !== 'match') this.lights.play('win', .91)
          this.audio.glug()
          this.layoutPayout(this.fx.taskPayout(t), index)
        }, [], at)
        tl.to(clock, {
          p: 1, duration, ease: 'none',
          onUpdate: () => {
            if (!this.payout) return
            const { card, source, header } = this.payout
            const p = clock.p
            this.taskLayer.visible = !this.reduceMotion.matches
            if (!this.taskLayer.visible) {
              card.style.opacity = '1'
              return
            }
            card.style.opacity = String(Math.min(1, p * 13, (1 - p) * 7))
            card.style.setProperty('--shine', (p * 345 - 110) + '%')
            this.taskShade.alpha = .56 * Math.max(0, Math.min(1, (p - .09) * 7, (.92 - p) * 5))
            const size = this.portrait.matches ? this.size : Math.min(this.size, header.height * .84)
            this.taskStreams.payout(flows, p, source, header, size, this.portrait.matches, this.ports)
          },
          onComplete: () => this.endPayout(),
        }, at)
        flows.forEach(({fruit, amount, arrival, primary}) => {
          tl.call(() => {
            pending[fruit] += amount
            this.fill(fruit, pending[fruit], 1, primary ? 'prize' : true)
          }, [], at + arrival * duration)
        })
      }
      const flavorEnd = this.flavor(bet ? { ...before, boosts: undefined } : before, tl)
      if (flavorEnd)
        tl.call(
          () => {
            result.flavor?.forEach((gain, f) => {
              if (gain) this.fill(f, before.juice[f] + gain, 1, true)
            })
          },
          [],
          flavorEnd - 0.12,
        )
      const ticketAt = flavorEnd ? flavorEnd + 0.14 : 0
      const flows = bet || after.levelRoll || this.reduceMotion.matches ? [] : harvestFlows(before, result.juiceLine)
      let spinAt = bet || result.free ? ticketAt : this.collectTicket(before, tl, ticketAt, replaceTask, !!flows.length)
      const span = flows.some(f => f.vortex) ? 1.22 : 1.04
      const start = spinAt
      if (flows.length) {
        this.transfer(tl, flows, start, span, true)
        spinAt = start + span
      }
      pending.forEach((n, f) => {
        const arrival = Math.max(0, ...flows.filter(flow => flow.fruit === f).map(flow => flow.arrival))
        const previous = before.juice[f] + (flavorEnd ? (result.flavor?.[f] ?? 0) : 0)
        if (!arrival && n === previous) return
        const pay = () => this.fill(f, n, arrival > 0 || n > previous ? 1 : -1, !!arrival)
        const at = arrival ? start + span * arrival : ticketAt
        if (at) tl.call(pay, [], at)
        else pay()
      })
      for (const t of result.completed) {
        if (t.kind === 'match') continue
        rewardTask(t, spinAt)
        spinAt += 1.2 // Let the reward popup and tank fills finish before the reels move.
      }
      // Let the hover wave drain during any existing pre-spin effects.
      spinAt = Math.max(spinAt, drainTime)
      const baskets = this.challengeBaskets(after, before.locks)
      if (baskets?.last === -1) tl.call(baskets.show, [], spinAt)
      const beat = this.audio.music.buildBeat(!!bet, opening)
      const stops = bet && !this.reduceMotion.matches ? challengeStops(before, after.wheels, bet, beat) : undefined
      const normal = !bet && !after.levelRoll && !this.reduceMotion.matches
      // Use the physical tiers at landing, before any upgrades triggered by the payout.
      const landed = { ...before, wheels: before.wheels.map((w, i) => ({ ...w, stop: after.wheels[i].stop })) }
      const settled = new Set(before.locks)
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
        const landing = normal ? { land: spinLanding(rank, moving, beat), brake: 0.22, tension: 0 } : stops?.[rank]
        const motion = reelMotion(rank, moving, offset, length, landing)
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
              reel.blur.uniforms.uForce = 0.59 * speed ** 1.5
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
              if (normal && !this.reduceMotion.matches) {
                settled.add(i)
                for (const hit of matches) {
                  const cue = landingCue(landed, hit, result.juiceLine, settled, i)
                  if (!cue) continue
                  const { count, juice, powers } = cue
                  this.marks.push({ hit, count, juice, powers, time: this.elapsed })
                  if (hit !== lead || !cue.growing) continue
                  this.chain = { hit, count, juice }
                  this.preview(hit.line, hit.start, hit.start + count, juice)
                  if (!juice) this.beamTint = 0x39eaff
                  this.strike(count)
                  if (juice) this.audio.bubble(0.35 + (count - 3) * 0.15)
                  const last = hit.start + count - 1
                  this.fx.burst(this.pos(last, LINES[hit.line][last]), hit.fruit, this.size * .74, 6 + count)
                }
              }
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
            this.spinOrigin = this.elapsed + stop
            const clock = this.audio.music.build(stop, !!bet, opening)
            if (stops) this.lights.tension = stops[0].tension
            this.lights.play(stops ? 'challenge' : 'spin', stop, stops ? clock : undefined, beat)
          },
          [],
          spinAt,
        )
      }
      const reveal = spinAt + stop
      tl.call(() => {
        if (normal) {
          this.game = landed
          if (!moving) this.spinOrigin = this.elapsed
        }
        onReveal()
      }, [], reveal)
      const upgrade = after.levelRoll && !this.reduceMotion.matches
        ? new Upgrade(after, lands, stop, beat) : undefined
      if (!this.reduceMotion.matches && (moving || upgrade)) {
        const mode = bet && !bet.overflow ? bet.royal ? 'royal' : 'legendary'
          : after.levelRoll ? 'upgrade' : 'spin'
        if (mode === 'legendary' && bet) {
          const plan = legendaryPlan(landed, bet, lands, beat, this.audio.music.beat)
          this.displays.beginLegendary(plan, this.textures.tiers)
        }
        const tail = upgrade?.tail ?? (bet && !bet.overflow && !bet.won ? .92 : 0)
        const elapsed = { time: 0 }
        tl.to(elapsed, {
          time: stop + tail, duration: stop + tail, ease: 'none',
          onUpdate: () => {
            const t = !tail || upgrade || elapsed.time <= stop
              ? Math.min(1, elapsed.time / stop)
              : 1 + .46 * (elapsed.time - stop) / tail
            upgrade?.update(elapsed.time)
            const position = (elapsed.time - stop) / beat
            if (mode === 'legendary' && this.displays.legendaryFrame(elapsed.time)) return
            if (normal && this.displays.surge(elapsed.time, this.audio.music.beatPosition ?? position, this.chain, t)) return
            this.displays.roll(mode, t, position, upgrade,elapsed.time)
          },
          // Keep the last frame until the win or upgrade handoff.
          onComplete: () => {
            if (!upgrade && (!bet?.won || bet.overflow) && !this.chain) this.displays.clear()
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
      let cursor = reveal + (upgrade?.tail ?? (normal || bet?.won ? 0 : 0.05))
      if (bet) {
        const mid = this.pos(3, 1)
        if (bet.won) {
          celebration = this.celebrate(tl, cursor, after)
          const payoutAt = cursor + celebration.duration - 2 * this.audio.music.beat
          credit(bet.fruit, bet.payout, mid, payoutAt)
          bet.bonus?.forEach((n, f) => credit(f, n, mid, payoutAt + 0.12))
          cursor += celebration.duration
        } else if (bet.overflow && !this.reduceMotion.matches) {
          this.displays.prepareDrain()
          const clock = { time: 0 }
          const capture = () => {
            this.app.render()
            return this.app.canvas
          }
          tl.call(() => this.audio.glug(false), [], cursor + .91)
          tl.to(clock, {
            time: drainDuration, duration: drainDuration, ease: 'none',
            onUpdate: () => this.displays.overflowLoss(bet, before.juice[bet.fruit], clock.time, capture),
            onComplete: () => this.displays.clear(),
          }, cursor)
          cursor += drainDuration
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
          // Leave room for both the top-row crown and the lead payout.
          const berries = matches.filter(h => h.royal).map(h => matchPowers(landed, h).berry)
          const clear = [3, 1, 5].filter(i => !berries.some(b => b?.row === 0 && Math.abs(b.wheel - i) <= 1))
          const mid = lead && lead.start + Math.floor(lead.length / 2)
          if (berries.length && lead && mid !== undefined && LINES[lead.line][mid] === 0)
            clear.sort((a, b) => Math.abs(b - mid) - Math.abs(a - mid))
          const column = clear[0] ?? 3
          const top = { x: this.pos(column, 0).x, y: this.y + this.size * 0.27 }
          this.fx.combo(top, result.combo, this.size, this.reduceMotion.matches)
        }, [], cursor)
      }
      const powers = lead && !this.reduceMotion.matches ? matchPowers(landed, lead) : undefined
      const bonus = !bet && big ? this.audio.music.bonus : undefined
      const payoutBeat = bonus?.beat ?? (bet?.won ? this.audio.music.beat : this.audio.music.waitingBeat)
      const timing = winTiming(matches, lead, payoutBeat, {
        wild: !!powers && !!lead.wilds?.length,
        orange: [powers?.lemon, powers?.berry].some(c => c && concentrate(landed, c.wheel, c.row)),
        zest: !!powers?.lemon,
        royal: !!powers?.berry,
        royalTier: powers?.berry && !bet && !upgrade ? this.tier(landed, powers.berry) : undefined,
      }, bonus)
      const anchor = cursor + (bonus?.firstBeat ?? 0)
      const scenes = lead && powers && !bet && !upgrade
        ? winScenes(landed,lead,powers,timing,payoutBeat).map(s => ({ ...s, tier: this.tier(landed,s.origin) }))
        : []
      for (const s of scenes) this.soundPower(tl, anchor+s.start,s.duration,s)
      const showPower = (time:number) => {
        const s = scenes.find(c => time >= c.start && time < c.start+c.duration)
        if (!s) return false
        this.displays.power(s,(time-s.start)/s.duration,s.duration)
        return true
      }
      for (const award of timing.awards) {
        const { hit } = award
        const begin = anchor + award.begin
        const impact = anchor + award.impact
        cursor = anchor + award.end
        const juice = hit.line === result.juiceLine
        const featured = hit === lead
        const reply = !featured && !hit.blocked && hit.paid > 0 ? replyPowers(landed, hit, juice) : undefined
        const { line, start, length, fruit: f, blocked } = hit
        const at = (j: number) => this.pos(j, LINES[line][j])
        const mid = at(start + Math.floor(length / 2))
        const strength = length - 2 + Math.min(3, (result.combo - 1) * 2)
        tl.call(
          () => {
            this.preview(line, start, start + length, juice)
            if (!featured) {
              if (!juice) this.beamTint = parseInt(colors[f].slice(1), 16)
              if (!celebration) this.lights.play('idle')
              this.power = 0
            } else if (normal) {
              this.zestStart = undefined
              this.paying = true
              this.chain = { hit, count: length, juice }
              if (!juice) this.beamTint = 0x39eaff
            }
            if (blocked) this.fx.popup(mid, heldMessage, '#ffd341')
            else if (featured) {
              if (!celebration) this.lights.play('win', Infinity)
              gsap.killTweensOf(this, 'power')
              this.power = Math.min(1, strength * 0.19)
            }
          },
          [],
          begin,
        )
        if (blocked) continue
        if (featured) {
          for (let j = start; j < start + length; j++) {
            const s = this.reels[j].sprites[LINES[line][j] + 1]
            tl.call(() => {
              this.audio.note(j - start, result.combo)
              this.pulse(s, 1.15)
              this.fx.burst(at(j), f, this.size * 0.64, 10)
            }, [], begin + timing.notes[j - start])
          }
          if (powers) {
            const wild = scenes.find(scene => scene.kind === 'wild')
            const collision = wild ? wild.start + wild.duration * 0.5 : timing.wildAt
            this.matchEffects(landed, hit, tl, begin, timing, powers, collision, scenes.some(s => s.fortune))
          }
        }
        const impactAt = impact - begin
        const replyDuration = Math.min(payoutBeat * 1.2, award.end - award.impact, 0.62)
        if (reply?.berry && !this.reduceMotion.matches) {
          this.floatRoyal(tl, reply.berry, impact, replyDuration)
        }
        tl.call(
          () => {
            if (featured) {
              if (normal && !this.reduceMotion.matches) this.strike(length, true)
              this.fx.impact(strength)
              if (juice) {
                this.beamTint = 0x49ff83
                this.audio.chord(strength)
                this.audio.glug()
              } else this.audio.payout(strength, big)
              this.fx.burst(mid, f, this.size * 1.3, 12 + strength * 6)
            } else if (reply) {
              // Peak on the attack. Only the lead gets a build-up and power effects.
              this.audio.reply(length, reply)
              if (!this.reduceMotion.matches) {
                this.reply = { start: this.elapsed, duration: replyDuration, powers: reply }
                this.paying = true
                this.chain = { hit, count: length, juice }
                this.lightChain()
              }
            }
            const gross = Math.round(rulesFor(after).base[f] * rulesFor(after).streak[length] * result.combo)
            const base = gross - (hit.held ? Math.ceil(gross * RULES.fee) : 0)
            const change = featured && (hit.zest || hit.royal) ? base.toLocaleString('en-US') + ' → ' : ''
            const label = featured && !juice ? undefined : replyLabel(hit, reply)
            if (!featured || !this.displays.boardCoins) this.fx.popup(
              label ? this.pos(label.wheel, label.row) : mid,
              `${change}+${hit.paid.toLocaleString('en-US')} ${juice ? FRUITS[f].toUpperCase() + ' JUICE' : 'COINS'}!`,
              juice ? '#65ff97' : colors[f],
              matches.length > 1 ? { quick: !featured, duration: award.end - award.impact } : undefined,
            )
          },
          [],
          impact,
        )
        if (juice && !this.reduceMotion.matches) {
          const flows = indices(length).map(j => ({
            wheel: start + j, row: LINES[line][start + j], fruit: f,
            primary: true, vortex: length >= 4 || !!hit.zest || !!hit.royal,
            start: j * .018, arrival: .95,
          }))
          this.transfer(tl, flows, impact, anchor + award.transfer - impact, false)
        } else if (!juice) tl.call(() => {
          const target = this.bounds(document.querySelector<HTMLElement>('#coins')!)
          this.fx.pour(mid, center(target), f, this.size, featured ? 7 : 3)
        }, [], impact)
        if (juice) tl.call(() => {
          pending[f] += hit.paid
          this.fill(f, pending[f], 1, true)
        }, [], anchor + award.transfer)
        if (!featured) {
          tl.call(() => this.clearChain(), [], cursor)
          continue
        }
        if (normal) {
          const duration = cursor - begin
          const progress = { t: 0 }
          tl.to(progress, {
            t: 1, duration, ease: 'none',
            onUpdate: () => {
              if (showPower(progress.t * duration)) return
              const time = this.elapsed - this.spinOrigin
              const show = this.displays.surge(
                stop + time, this.audio.music.beatPosition ?? time / payoutBeat, this.chain, 1,
                progress.t, Math.min(1, progress.t * duration / impactAt),
                this.zestStart === undefined ? undefined : this.elapsed - this.zestStart,
              )
              if (!show && big) this.displays.payout(hit, progress.t, juice)
            },
            onComplete: () => {
              this.displays.clear()
              this.clearChain()
            },
          }, begin)
        } else if ((big || scenes.length) && !bet && !this.reduceMotion.matches) {
          const progress = { t: 0 }
          tl.to(progress, {
            t: 1, duration: cursor - begin, ease: 'none',
            onUpdate: () => {
              if (!showPower(progress.t * (award.end-award.begin))) this.displays.payout(hit, progress.t, juice)
            },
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
      const end = Math.max(cursor + (result.total ? 0.35 : 0.02), expiryEnd)
      celebration?.fadeTitle(end)
      tl.call(done, [], end)
    })
  }
}
