import { pumpGlass } from './pumpGlass'
import { winStreams } from './winStreams'
import type { PumpPlan } from '../fx/pumpPlan'
import type { LegendaryPlan } from '../fx/challenge'
import type { Texture } from 'pixi.js'
import { sheen } from './logoShine'
import { headerFoam } from './glassEdges'
import { spinPlan, type Pane, type SpinPlan } from '../fx/spin'
import { paintMotion, accent } from './spinMotion'
import { type Game, type Hit, LINES, juiceLine, activeSymbol } from '../engine/game'
import { currentFrame, pane, depth } from './current'
import { pigment } from './pigment'
import { levelOf } from '../engine/levels'
import { colors } from './fruit'
import { scene } from './world'
import { ScreenMix } from './screenMix'
import { lightPanels, cues, type LiquidCue } from './liquidCue'
import { powers } from '../fx/powerScene'
import { createSurge } from './surge'
import { breakers, foam, RestingGlass } from './glassEdges'
import type { Chain } from '../fx/chain'
import { heartbeat, introDuration } from '../fx/marquee'
import { victoryBeat } from '../audio/timing'
import { paintPower, preparePowerArt } from './powerGlass'
import type { PowerScene } from '../fx/powerScene'
import { legendaryFade, paintVictory } from './victory'
import { paintRecovery, prepareRecovery } from './recovery'
import { OverflowDrain } from './overflow/drain'
import type { Gamble } from '../engine/legendary'

import { art, caption, clamp, flare, frac, random, sprite, TAU, type Brush } from './panelArt'
import {
  type Upgrade,
  type Flow,
  pumpBoard,
  tankStreams,
  pumpFruit,
  liquid,
  splash,
  streams,
} from './upgradeFlow'

const { sin, cos } = Math
type Show = 'intro' | 'spin' | 'legendary' | 'royal' | 'recovery' | 'drain' | 'jackpot' | 'pump' | 'upgrade'
const themes: Record<number, number> = { 1: 0, 4: 1, 7: 2, 9: 3 }
const sides = ['paradise-spin', 'midnight-bloom-spin', 'static-storm-spin', 'eclipse-spin']
// Supply the same clock to each pane, with a different phase along the route.
function spray(g: Brush, w: number, h: number, phase: number, ink: string, down: boolean, burst = false) {
  g.save()
  g.globalCompositeOperation = 'lighter'
  const unit = Math.min(w, h)
  for (let n = 0; n < 65; n++) {
    const d = frac(phase * (0.8 + random(n + 81) * 0.7) + random(n))
    const a = TAU * random(n + 22)
    const x = burst ? w * (0.5 + 0.66 * cos(a) * d) : w * frac(random(n + 13) + 0.03 * sin(5 * d + a))
    const y = burst ? h * (0.5 + 0.69 * sin(a) * d) : h * (down ? d : 1 - d)
    const r = unit * (0.003 + 0.013 * random(n + 33))
    g.globalAlpha = 0.88 * sin(Math.PI * d)
    g.fillStyle = n % 4 ? ink : '#fff'
    g.beginPath()
    g.ellipse(x, y, r * 0.58, r * (down ? 2.45 : 1.12), burst ? a + 1.57 : 0, 0, TAU)
    g.fill()
    if (n % 7 === 0) flare(g, x, y, r * 6, ink, 0.68)
  }
  g.restore()
}

// The art is cropped inside each atlas cell before motion is applied. Pan across
// wide scenes on phones; on desktop the side displays see opposite edges.
function backdrop(
  g: Brush,
  w: number,
  h: number,
  pane: Exclude<Pane, 'board'>,
  plan: SpinPlan,
  level: number,
  theme: number,
  t: number,
) {
  const { motion, offset, reverse } = plan
  const world = scene(level),
    index = world.n - 1
  const side = pane === 'left' || pane === 'right'
  const far = pane === 'right'
  const wide = w / h > 1.3
  const dx = (reverse ? -1 : 1) * (t - 0.5)
  const drift = sin(4 * t + offset * TAU)
  const portal = () => {
    const width = wide ? (side ? 0.59 : 0.96) : 0.44
    const height = wide ? Math.max(0.21, Math.min(0.94, (width * 1.52 * h) / w)) : 0.95
    const x = (1 - width) * (side ? (far ? 0.87 : 0.13) + dx * 0.22 : 0.5)
    const y = (1 - height) * ((side ? (far ? 0.74 : 0.31) : 0.53) + 0.17 * drift)
    sprite(
      g,
      'portals',
      ((index % 3) + x + 0.008) / 3,
      (Math.floor(index / 3) + y + 0.012) / 3,
      (width - 0.016) / 3,
      (height - 0.024) / 3,
      0,
      0,
      w,
      h,
    )
  }
  const horizon = () => {
    const rows = index < 5 ? 5 : 4
    const width = Math.min(0.99, Math.max(0.14, w / h / (1.5 * rows))) * (0.92 + 0.07 * drift)
    const focus = side ? (far ? 0.82 : 0.18) + dx * 0.29 : 0.5 + dx * 0.17
    sprite(
      g,
      index < 5 ? 'horizons' : 'rifts',
      focus * (1 - width),
      ((index % 5) + 0.026) / rows,
      width,
      0.948 / rows,
      0,
      0,
      w,
      h,
    )
  }
  const view = () => {
    const zoom = (wide && side ? 0.61 : 0.98) - 0.19 * t
    const width = zoom * Math.min(1, (w / h) * 0.61)
    const height = zoom * Math.min(1, (1.65 * h) / w)
    const x = side ? (far ? 0.84 : 0.16) + dx * 0.24 : 0.5 + 0.45 * dx
    sprite(g, world.url, x * (1 - width), (0.42 + 0.24 * drift) * (1 - height), width, height, 0, 0, w, h)
  }
  const strip = (name: string, row: number) => {
    const zoom = 0.99 - 0.11 * t
    const width = Math.min(1, (w / h) * 0.094) * zoom
    const height = Math.min(1, (10 * h) / w) * zoom
    sprite(
      g,
      name,
      (1 - width) * (0.5 + dx * 0.18),
      0.2 * row + 0.006 + 0.093 * (1 - height),
      width,
      0.187 * height,
      0,
      0,
      w,
      h,
    )
  }
  const hasTrack = themes[world.n] !== undefined
  const waves = () => {
    const height = wide ? 0.1 : 0.48
    const y = 0.245 + (0.49 - height) * (0.5 + 0.43 * drift)
    sprite(g, sides[theme], far ? 0.789 : 0.031, y, 0.18, height, 0, 0, w, h)
  }
  g.fillStyle = '#080326'
  g.fillRect(0, 0, w, h)
  if (pane === 'top') {
    if (motion === 'warp' && hasTrack) strip('tracks', theme)
    else if (motion === 'drive' && hasTrack) strip('panoramas', theme)
    else if (motion === 'tide' || motion === 'warp') portal()
    else if (motion === 'comets') view()
    else horizon()
  } else if (pane === 'deck') {
    switch (motion) {
      case 'drive':
        if (hasTrack) strip('tracks', theme)
        else view()
        break
      case 'orbit':
        strip('energy', 1)
        break
      case 'tide':
        strip('energy', 0)
        break
      case 'storm':
        strip('energy', 2)
        break
      case 'comets':
        portal()
        break
      case 'warp':
        horizon()
        break
    }
  } else {
    switch (motion) {
      case 'drive':
        if (hasTrack) waves()
        else portal()
        break
      case 'tide':
        horizon()
        break
      case 'orbit':
        wide && !far ? view() : portal()
        break
      case 'comets':
        horizon()
        break
      case 'storm':
        if (wide && far) hasTrack ? waves() : view()
        else portal()
        break
      case 'warp':
        wide && far ? portal() : view()
        break
    }
  }
  if (motion === 'storm' || motion === 'warp' || motion === 'comets') {
    g.fillStyle = motion === 'storm' ? '#10002c82' : '#09042652'
    g.fillRect(0, 0, w, h)
  }
}

// Independent backing buffers keep even bright additive effects inside the glass.
class Panel {
  readonly node = document.createElement('canvas')
  readonly g = this.node.getContext('2d')!
  w = 0
  h = 0
  constructor() {
    this.node.hidden = true
    this.node.className = 'screen-cue'
    this.node.setAttribute('aria-hidden', 'true')
    document.querySelector('#gauges')!.before(this.node)
  }
  fit(rect: DOMRect, origin: DOMRect, radius: number) {
    const { width: w, height: h } = rect
    const scale = Math.min(2, devicePixelRatio, 1800 / Math.max(1, w))
    this.w = Math.max(1, Math.round(w * scale))
    this.h = Math.max(1, Math.round(h * scale))
    if (this.node.width !== this.w) this.node.width = this.w
    if (this.node.height !== this.h) this.node.height = this.h
    Object.assign(this.node.style, {
      left: rect.x - origin.x + 'px',
      top: rect.y - origin.y + 'px',
      width: w + 'px',
      height: h + 'px',
      borderRadius: radius + 'px',
    })
  }
  draw(alpha: number, paint: (g: Brush, w: number, h: number) => void) {
    this.node.hidden = alpha <= 0
    if (this.node.hidden) return
    this.node.style.opacity = String(clamp(alpha))
    const g = this.g
    g.clearRect(0, 0, this.w, this.h)
    g.save()
    paint(g, this.w, this.h)
    g.restore()
  }
}

export class Displays {
  private legendary?: (seconds: number, won: boolean) => boolean
  beginLegendary(plan: LegendaryPlan, tiers: Texture[][]) {
    if (this.portrait.matches || this.reduce.matches) return
    this.preparePump()
    const draw = this.pumpRenderer?.(plan, tiers)
    if (!draw) return
    this.legendary = (seconds, won) => {
      if (this.portrait.matches || this.reduce.matches || !this.start('legendary')) return false
      const elapsed = won ? plan.finish + seconds : seconds
      const opacity = won ? legendaryFade(seconds / plan.victory) : clamp((plan.duration - elapsed) / 0.28)
      const mode = draw(elapsed, (j, paint) => this.panels[j].draw(opacity, paint))
      if (!mode) return false
      this.root.dataset.legendaryQuality = mode
      if (won && plan.tier > 0 && !this.prize.dataset.tier)
        this.prize.dataset.tier = '+' + plan.tier + (plan.tier === 1 ? ' TIER' : ' TIERS')
      return true
    }
  }
  legendaryFrame(time: number, won = false) {
    if (!this.legendary) return false
    if (this.legendary(time, won)) return true
    this.legendary = undefined
    delete this.root.dataset.legendaryQuality
    delete this.prize.dataset.tier
    return false
  }
  private pumpRenderer?: ReturnType<typeof pumpGlass>
  private triedPump = false
  preparePump() {
    if (this.triedPump || this.reduce.matches) return
    this.triedPump = true
    art('waves')
    art('upgrade-surge')
    art('upgrade-liquid')
    try {
      this.pumpRenderer = pumpGlass()
    } catch (error) {
      console.warn('Using Canvas Pump', error)
    }
  }
  beginPump(plan: PumpPlan, tiers: Texture[][]) {
    if (this.protectedTargets || this.reduce.matches) return
    this.preparePump()
    const draw = this.pumpRenderer?.(plan, tiers)
    if (!draw || !this.start('pump')) return
    this.root.dataset.pumpQuality = 'starting'
    this.resize()
    return (t: number) => {
      if (this.reduce.matches) return false
      const mode = draw(
        t,
        (j, paint) => this.panels[j].draw(1, paint),
        this.portrait.matches ? this.panels : undefined,
      )
      if (!mode) return false
      this.root.dataset.pumpQuality = mode
      return true
    }
  }
  private firstHit = -1
  private resting = new RestingGlass()
  private drain?: OverflowDrain
  private panels = Array.from({ length: 5 }, () => new Panel())
  private root = document.querySelector('main')!
  private portrait = matchMedia('(orientation:portrait)')
  private reduce = matchMedia('(prefers-reduced-motion:reduce)')
  private mode?: Show
  private level = 1
  private theme = 0
  private plan = spinPlan(0, 1, 0)
  private mix = new ScreenMix()
  private waves?: ReturnType<typeof createSurge>
  private triedWaves = false
  private harvest: { row: number; ink: string }[] = []
  private tankCenters: { x: number; y: number }[] = []
  private logoWidth = 0
  private rolling = new Set<number>()
  private protectedTargets = false
  private prize = document.querySelector<HTMLElement>('#win-payout')!
  constructor() {
    this.panels[2].node.classList.add('board-cue')
    document.querySelector('#gauges')!.before(this.prize)
    const observer = new ResizeObserver(() => this.resize())
    for (const el of document.querySelectorAll('#tanks,#tasks,#legendary,header,#controls,#board'))
      observer.observe(el)
  }
  prepare(game: Game) {
    if (game.last?.offer?.overflow) {
      if (!this.reduce.matches) prepareRecovery()
    } else if (game.last?.offer) {
      if (!game.last.offer.royal && !this.portrait.matches) this.preparePump()
      art('challenges')
      art(game.last.offer.royal ? 'royal-victory' : 'legendary-victory')
      art('victory-treasures')
    }
    this.level = levelOf(game)
    const line = juiceLine(game)
    this.harvest =
      !game.freeSpins && game.lines.includes(line)
        ? game.wheels.map((wheel, i) => {
            const row = LINES[line][i]
            return { row, ink: colors[activeSymbol(wheel, row)] ?? '#6999ff' }
          })
        : []
    const world = scene(this.level)
    this.theme = themes[world.n] ?? 0
    this.plan = spinPlan(game.seed, this.level, game.levelSpins)
    this.rolling = new Set(game.wheels.map((_, i) => i).filter((i) => !game.locks.includes(i)))
    // The WebGL surge draws its own backgrounds. Only prefetch the screen
    // mix for rolls using the alternate renderer.
    if (game.levelRoll || game.last?.offer) this.prepareBackdrops()
  }
  private prepareBackdrops() {
    const world = scene(this.level)
    art(world.url)
    this.mix.prepare(world.n, world.url, world.portraitUrl, art)
    art('energy')
    if (this.plan.motion === 'drive' || this.plan.motion === 'warp') art('tracks')
    if (themes[world.n] !== undefined && (this.plan.motion === 'drive' || this.plan.motion === 'storm'))
      art(sides[this.theme])
  }
  idle(time: number) {
    if (document.hidden) return
    if (!this.mode) this.resting.paint(time, this.portrait.matches, this.reduce.matches)
    else if (this.portrait.matches && !this.root.dataset.liquid && !this.reduce.matches)
      this.resting.rails.paint(performance.now() / 1000, Infinity, heartbeat(time), 0.65)
  }
  tap() {
    if (!this.reduce.matches) {
      preparePowerArt()
      art('upgrade-liquid')
      art('eclipse-combo')
      if (!this.triedWaves) this.prepareWaves()
    }
    return this.resting.tap()
  }
  land(wheel: number) {
    this.rolling.delete(wheel)
    this.resting.rails.land(wheel)
  }
  resize() {
    this.drain?.resize()
    const box = (q: string) => document.querySelector(q)!.getBoundingClientRect()
    const origin = box('#game'),
      phone = this.portrait.matches
    const head = box('header'),
      left = box('#tanks'),
      board = box('#board')
    this.protectedTargets = !document.querySelector<HTMLElement>('#legendary')!.hidden
    const right = box(this.protectedTargets ? '#legendary' : '#tasks')
    const deck = box('#controls')
    this.logoWidth = box('.logo').width / head.width
    this.resting.resize(head, deck)
    const cabinet = box('main')
    const cabinetWidth = cabinet.width
    this.resting.rails.resize(cabinet, phone ? [head, left, box('#machine'), right, deck] : undefined, board)
    const radius = (j: number) => cabinetWidth * (phone ? 0.031 : j === 0 ? 0.0163 : 0.0192)
    Object.assign(this.prize.style, {
      left: deck.left - origin.left + 'px',
      top: deck.top - origin.top + 'px',
      width: deck.width + 'px',
      height: deck.height + 'px',
    })
    this.mix.resize({ top: head.height, left: left.height, right: right.height, deck: deck.height })
    if (this.mode === 'pump') {
      this.tankCenters = Array.from(document.querySelectorAll('#tanks .tank .fruit'), (node) => {
        const r = node.getBoundingClientRect()
        return {
          x: (r.x + r.width / 2 - left.x) / left.width,
          y: (r.y + r.height / 2 - left.y) / left.height,
        }
      })
    }
    const pumped = this.root.dataset.pumpQuality
    const center = pumped
      ? new DOMRect(board.x, board.y, board.width, box('#holds').bottom - board.top)
      : board
    const panes = [head, left, center, right, deck]
    panes.forEach((rect, j) => this.panels[j].fit(rect, origin, j === 2 ? board.width * 0.022 : radius(j)))
    // Pixi also carries legacy ticket particles and win trails between displays.
    // Clip the central effects to the glass and lock area. Leave the light strips clear.
    const glass = new DOMRect(board.x, board.y, board.width, box('#holds').bottom - board.top)
    const path = [head, left, glass, right, deck]
      .map((p, j) => {
        const x = p.left - origin.left,
          y = p.top - origin.top,
          w = p.width,
          h = p.height
        const k = Math.min(j === 2 ? board.width * 0.018 : radius(j), h / 2, w / 2)
        return (
          'M' +
          (x + k) +
          ' ' +
          y +
          'H' +
          (x + w - k) +
          'q' +
          k +
          ' 0 ' +
          k +
          ' ' +
          k +
          'V' +
          (y + h - k) +
          'q0 ' +
          k +
          ' ' +
          -k +
          ' ' +
          k +
          'H' +
          (x + k) +
          'q' +
          -k +
          ' 0 ' +
          -k +
          ' ' +
          -k +
          'V' +
          (y + k) +
          'q0 ' +
          -k +
          ' ' +
          k +
          ' ' +
          -k +
          'Z'
        )
      })
      .join('')
    for (const layer of document.querySelectorAll<HTMLElement>('#stage,#popups'))
      layer.style.clipPath = 'path("' + path + '")'
  }
  clear() {
    this.drain?.clear()
    this.legendary = undefined
    delete this.root.dataset.legendaryQuality
    delete this.prize.dataset.tier
    this.panels.forEach((p) => (p.node.hidden = true))
    this.firstHit = -1
    this.root.style.removeProperty('--reading')
    this.mode = undefined
    this.boardCoins = false
    delete this.root.dataset.power
    delete this.root.dataset.effectQuality
    delete this.root.dataset.effectCurrent
    delete this.root.dataset.pumpQuality
    delete this.root.dataset.show
    delete this.root.dataset.liquid
    delete this.root.dataset.victory
    this.prize.style.removeProperty('--hit')
    this.prize.style.removeProperty('opacity')
    delete this.root.dataset.motion
    delete this.root.dataset.transition
  }
  boardCoins = false
  get wideLiquidDeck() {
    return !this.portrait.matches && !!this.root.dataset.liquid
  }
  private start(mode: Show) {
    if (this.reduce.matches) {
      this.clear()
      return false
    }
    if (this.mode !== mode) {
      if (mode !== 'spin' && mode !== 'jackpot') delete this.root.dataset.liquid
      this.mode = mode
      this.root.dataset.show = mode
      if (mode !== 'pump' && mode !== 'jackpot') {
        this.root.dataset.motion = this.plan.motion
        this.root.dataset.transition = this.plan.mix.kind
      } else {
        delete this.root.dataset.motion
        delete this.root.dataset.transition
      }
      this.resize()
    }
    return true
  }
  private effect(cue: LiquidCue, time: number, pulse: number, ink: string) {
    if (this.reduce.matches) return
    if (!this.triedWaves) this.prepareWaves()
    const frame = currentFrame(
      time,
      Math.floor(this.plan.offset * 37) + cues.indexOf(cue.kind),
      pulse,
      undefined,
      -10,
      this.portrait.matches,
    )
    frame.win = 0.34 + 0.52 * cue.strength
    frame.dye = ink
    const atlas = this.waves?.(frame, true, cue)
    if (!atlas) return
    const data = this.root.dataset
    if (data.effectQuality !== atlas.mode) data.effectQuality = atlas.mode
    if (data.effectCurrent !== cue.kind) data.effectCurrent = cue.kind
    return Object.assign(lightPanels(atlas.canvas), {
      crest: () => {
        const height = atlas.breakers?.()
        if (!height) return
        const { g, w, h } = this.panels[2]
        g.save()
        g.beginPath()
        for (const wheel of this.rolling) g.rect((wheel * w) / 7, 0, w / 7, h)
        g.clip()
        g.globalCompositeOperation = 'screen'
        const phase = cue.phase
        g.globalAlpha = 0.78 * clamp(phase * 7) * clamp((1 - phase) * 5)
        g.drawImage(
          atlas.canvas,
          0,
          depth - height,
          pane * 2,
          height,
          0,
          h * (0.97 - 1.6 * phase),
          w,
          h * 0.72,
        )
        g.restore()
      },
    })
  }
  power(scene: PowerScene, progress: number, duration: number) {
    if (!this.start('jackpot')) return
    if (this.root.dataset.power !== scene.kind) this.root.dataset.power = scene.kind
    const cue = scene.fortune
    const crown = cue?.zest ? clamp((progress - cue.entry + 0.025) / 0.1) : 1
    const strike = cue?.impact ?? 0.5
    const pulse =
      Math.exp(-(((progress - strike) / 0.086) ** 2)) + 0.56 * Math.exp(-(((progress - 0.25) / 0.08) ** 2))
    const water = this.effect(
      { kind: scene.kind, phase: progress, strength: clamp(scene.tier / 5), crown },
      progress * duration,
      pulse,
      colors[cue ? scene.target : powers.indexOf(scene.kind)],
    )
    paintPower(
      this.panels,
      scene,
      progress,
      water
        ? this.root.dataset.effectQuality === 'light'
        : !(this.root.dataset.liquid === 'ultra' || this.root.dataset.liquid === 'high'),
      this.protectedTargets,
      this.portrait.matches,
      water,
    )
  }
  prepareDrain() {
    this.drain ??= new OverflowDrain()
  }
  overflowLoss(bet: Gamble, safe: number, time: number, capture: () => HTMLCanvasElement) {
    if (this.start('drain')) this.drain?.draw(bet, safe, time, capture)
  }
  victory(challenge: Gamble, beats: number, hit: number, seconds: number) {
    const mode = challenge.overflow ? 'recovery' : challenge.royal ? 'royal' : 'legendary'
    if (!this.start(mode)) return
    this.root.dataset.victory = mode
    if (mode === 'recovery') {
      paintRecovery(this.panels, challenge, beats, hit)
      return
    }
    this.prize.style.setProperty('--hit', String(hit))
    if (mode === 'legendary') {
      this.prize.style.opacity = String(legendaryFade(beats))
      if (this.legendaryFrame(seconds, true)) return
    }
    const water = this.effect(
      { kind: mode === 'royal' ? 'challenge' : 'legendary', phase: clamp(beats / 8), strength: 1 },
      seconds,
      hit,
      mode === 'royal' ? '#43bdff' : '#ffb317',
    )
    paintVictory(
      this.panels,
      mode === 'royal',
      beats,
      art(mode + '-victory'),
      art('victory-treasures'),
      water,
    )
  }
  roll(
    mode: 'spin' | 'legendary' | 'royal' | 'upgrade',
    t: number,
    beat: number,
    upgrade: Upgrade | undefined,
    seconds: number,
  ) {
    if (this.mode !== mode) this.prepareBackdrops()
    if (!this.start(mode)) return
    const [top, left, board, right, deck] = this.panels
    const royal = mode === 'royal',
      special = royal || mode === 'legendary'
    const phone = this.portrait.matches
    const row = royal ? 2 : 0
    const plan = this.plan
    const ink = royal ? '#50cdff' : special ? '#ffb223' : accent(plan.motion)
    const ending = t > 1
    const fade = clamp(t * 9) * clamp(((special ? 1.46 : 1) - t) * 7)
    const pulse = 0.5 + 0.5 * cos(TAU * beat)
    const bright = clamp(t) * (0.36 + 0.45 * pulse)
    const water = upgrade
      ? this.effect(
          {
            kind: 'upgrade',
            phase: upgrade.install ? 1 : clamp(seconds / 1.05),
            strength: 0.73 + 0.27 * upgrade.surge,
          },
          seconds,
          Math.max(pulse * 0.56, upgrade.surge),
          upgrade.dye,
        )
      : special
        ? this.effect(
            { kind: royal ? 'challenge' : 'legendary', phase: clamp(t), strength: 0.52 + 0.48 * clamp(t) },
            seconds,
            pulse,
            ink,
          )
        : undefined
    this.mix.begin(plan, t, phone, this.protectedTargets, mode === 'upgrade', special)
    const phase = t * (special ? 3.5 : 1.15) * plan.speed + plan.offset
    const motion = (g: Brush, w: number, h: number, pane: Pane) => {
      paintMotion(g, w, h, plan, pane, t, ink, special)
    }
    const reveal = (pane: Pane) => {
      if (upgrade) return clamp(t * 10)
      if (special) return fade
      const delay = plan.path.indexOf(pane) * 0.033
      return clamp((t - delay) * 9) * clamp((1 - t - (0.132 - delay)) * 7)
    }
    top.draw(reveal('top'), (g, w, h) => {
      g.fillStyle = '#080326'
      g.fillRect(0, 0, w, h)
      if (special) {
        const scale = phone ? 0.49 : 1
        const rise = royal ? Math.pow(1 - clamp(t * 2.9), 2) : 0
        sprite(g, 'challenges', 0, (row + 1.018) / 4, 1, 0.237, 0, 0, w, h)
        g.save()
        g.globalAlpha = clamp(t * 6)
        sprite(g, 'challenges', 0.5 - scale / 2, (row + 0.015) / 4, scale, 0.23 + 0.014, 0, rise * h, w, h)
        g.restore()
        flare(g, w / 2, h * 0.67, h * 0.97, ink, bright * 0.34)
        motion(g, w, h, 'top')
        water?.(g, w, h, 0, 0.54)
        const title = ending ? 'MISSED' : royal ? 'ROYAL' : 'LEGENDARY'
        if (!phone) {
          caption(g, title, w * 0.17, h * 0.65, h * 0.43, w * 0.28, ink)
          caption(g, ending ? 'FINAL COUNT' : 'CHALLENGE', w * 0.83, h * 0.65, h * 0.4, w * 0.28, ink)
        } else caption(g, title, w / 2, h * 0.93, h * 0.22, w * 0.91, ink)
      } else {
        const linked = this.mix.draw(g, w, h, 'top', plan)
        if (!linked) {
          backdrop(g, w, h, 'top', plan, this.level, this.theme, t)
          motion(g, w, h, 'top')
        }
        if (upgrade) return upgrade.top(g, w, h, water)
        if (linked) return
        if (this.level >= 6) {
          const distortion = Math.max(0, sin(24 * phase)) ** 5
          for (let k = 0; k < distortion * 14; k++) {
            const y = random(k + Math.floor(t * 40)) * h
            g.drawImage(g.canvas, 0, y, w, h * 0.04, (random(k + 5) - 0.5) * w * 0.15, y, w, h * 0.04)
          }
        }
      }
      if (special || plan.motion === 'drive' || plan.motion === 'orbit') spray(g, w, h, phase, ink, royal)
    })
    for (const [j, panel] of [left, right].entries()) {
      const keep = j === 1 && this.protectedTargets
      panel.draw(reveal(j ? 'right' : 'left') * (keep ? 0.095 : 1), (g, w, h) => {
        g.fillStyle = '#090427'
        g.fillRect(0, 0, w, h)
        const linked = !keep && this.mix.draw(g, w, h, j ? 'right' : 'left', plan)
        if (special) {
          g.save()
          if (linked) g.globalAlpha = 0.54 + 0.46 * clamp((t - 0.75) * 5)
          const view = phone ? 0.58 : 0.145
          const center = royal ? 0.5 + (j ? 1 : -1) * 0.13 : j ? 0.84 : 0.16
          const offset = (royal ? 0.025 : 0.045) * sin(phase * 3)
          sprite(
            g,
            'challenges',
            Math.max(0, Math.min(1 - view, center - view / 2 + offset)),
            (row + 1.02) / 4,
            view,
            0.24,
            0,
            0,
            w,
            h,
          )
          g.restore()
        } else if (linked && !upgrade) return
        else if (!linked) backdrop(g, w, h, j ? 'right' : 'left', plan, this.level, this.theme, t)
        if (upgrade) return upgrade.side(g, w, h, j, water)
        if (!keep) {
          water?.(g, w, h, j ? 3 : 1, 0.89)
          motion(g, w, h, j ? 'right' : 'left')
        }
        const wave = frac(phase - j * 0.22)
        flare(g, w * 0.5, h * (royal ? wave : 1 - wave), Math.max(w, h) * 0.69, ink, bright * 0.66)
        if (special || plan.motion === 'drive' || plan.motion === 'tide')
          spray(g, w, h, phase + j * 0.37, ink, royal || !!j)
      })
    }
    board.draw(reveal('board'), (g, w, h) => {
      if (upgrade?.finish) return upgrade.board(g, w, h)
      // Artwork can pass through the moving strips, never a held or settled symbol.
      g.save()
      g.beginPath()
      for (const wheel of this.rolling) g.rect((wheel * w) / 7, 0, w / 7, h)
      g.clip()
      if (plan.mix.extra && !special) this.mix.echo(g, w, h, plan)
      motion(g, w, h, 'board')
      water?.(g, w, h, 2, upgrade ? 0.24 : 0.12)
      g.restore()
      if (upgrade) return upgrade.board(g, w, h)
      const n = royal ? 2 : 1
      for (let j = 0; j < n; j++) {
        const x = royal ? w * (0.5 + (j ? 1 : -1) * 0.55 * sin(t * 12)) : w * frac(phase)
        flare(g, x, h * 0.04, h * 0.56, ink, 0.58 * bright)
        flare(g, w - x, h, h * 0.49, ink, 0.54 * bright)
      }
      if (special) {
        g.globalAlpha = 0.34
        spray(g, w, h, phase, ink, royal)
      }
    })
    deck.draw(reveal('deck'), (g, w, h) => {
      if (upgrade) return upgrade.deck(g, w, h, water)
      const a = clamp(t)
      const linked = this.mix.draw(g, w, h, 'deck', plan)
      if (special) {
        g.save()
        if (linked) g.globalAlpha = 0.54 + 0.46 * clamp((t - 0.75) * 5)
        sprite(g, 'challenges', 0, (row + 1.02) / 4, 1, 0.24, 0, 0, w, h)
        g.restore()
        water?.(g, w, h, 4, 0.78)
        const radius = Math.min(w, h) * (0.42 + 0.16 * bright)
        for (const s of [-1, 1]) {
          const x = w * (0.5 + s * (0.44 - 0.42 * a))
          flare(g, x, h / 2, radius * 1.6, ink, 0.73)
          for (let j = 0; j < 4; j++) {
            g.beginPath()
            g.arc(
              x,
              h / 2,
              radius * (0.42 + 0.2 * j),
              phase * 5 * s + j * 1.4,
              phase * 5 * s + j * 1.4 + Math.PI * 1.4,
            )
            g.strokeStyle = j % 2 ? ink : '#fff'
            g.lineWidth = h * 0.018
            g.stroke()
          }
        }
        spray(g, w, h, phase, ink, royal)
        motion(g, w, h, 'deck')
      } else if (!linked) {
        backdrop(g, w, h, 'deck', plan, this.level, this.theme, t)
        motion(g, w, h, 'deck')
        if (plan.motion !== 'drive') return
        g.save()
        g.globalCompositeOperation = 'lighter'
        for (let j = 0; j < 96; j++) {
          const q = frac(random(j) + phase * 3) ** 2
          const dx = w * cos(j) * 0.81,
            dy = h * sin(j) * 1.13
          g.beginPath()
          g.moveTo(w / 2 + dx * q, h * 0.62 + dy * q)
          g.lineTo(w / 2 + dx * q * 0.73, h * 0.62 + dy * q * 0.73)
          g.lineWidth = 1 + q * h * 0.023
          g.strokeStyle = ink
          g.globalAlpha = 0.92 * q
          g.stroke()
        }
        g.restore()
      }
    })
    // The breaker reuses the atlas after all panels have consumed it.
    if (upgrade && !upgrade.finish && seconds < 1.05) water?.crest()
  }
  private prepareWaves() {
    this.triedWaves = true
    try {
      this.waves = createSurge()
    } catch (error) {
      console.warn('Using the standard spin artwork', error)
    }
  }

  surge(
    time: number,
    position: number,
    chain: Chain | undefined,
    progress: number | 'intro',
    payout?: number,
    amount = 0,
    zestAge = -10,
  ) {
    if (this.root.dataset.power) delete this.root.dataset.power
    if (this.root.dataset.effectCurrent) {
      delete this.root.dataset.effectCurrent
      delete this.root.dataset.effectQuality
    }
    const intro = progress === 'intro'
    const roll = intro ? time / introDuration : progress
    if (this.reduce.matches || (this.protectedTargets && !intro)) return false
    const phone = this.portrait.matches
    if (!this.triedWaves) this.prepareWaves()
    const pulse = heartbeat(position * victoryBeat)
    const power = chain ? 0.4 + 0.15 * (chain.count - 3) : 0.15 * roll
    const pattern = { orbit: 1, drive: 3, storm: 2, comets: 3, tide: 0, warp: 1 }[this.plan.motion]
    const frame = currentFrame(time, pattern, pulse, chain, zestAge, phone)
    // Juice gets the full surf and the wide counter, even on a plain triple.
    const simple = !phone && (!chain || (!chain.juice && !chain.hit.tier && !chain.hit.royal && !chain.hit.zest))
    if (!chain) this.firstHit = -1
    else if (this.firstHit < 0) this.firstHit = time
    const age = this.firstHit < 0 ? -1 : time - this.firstHit
    const boost = age < 0 ? 0 : clamp(age / 0.29)
    if (simple) frame.win *= boost
    const atlas = this.waves?.(frame, simple)
    if (!atlas || !this.start(intro ? 'intro' : payout === undefined ? 'spin' : 'jackpot')) return false
    if (this.root.dataset.liquid !== atlas.mode) this.root.dataset.liquid = atlas.mode
    const [top, left, board, right, deck] = this.panels
    const ink = chain?.juice ? '#65ff97' : chain ? colors[chain.hit.fruit] : '#4edfff'
    const plain = simple && chain && chain.hit.line < 3
    this.boardCoins = !!plain
    const fade =
      clamp(time * 2.85) *
      (payout !== undefined ? clamp((1 - payout) * (phone ? 36 : 3.25)) : chain ? 1 : clamp((1 - roll) * 9))
    const rim = (g: Brush, w: number, h: number) => {
      const r = phone ? w * 0.032 : w > h * 2 ? w * 0.018 : w * 0.086
      const glow = g.createLinearGradient(0, 0, w, h)
      glow.addColorStop(0, '#1cf4ff')
      glow.addColorStop(0.5 + 0.18 * sin(time * 3), '#9865ff')
      glow.addColorStop(1, '#ff3aa9')
      g.save()
      g.globalCompositeOperation = 'lighter'
      g.globalAlpha = 0.2 + 0.26 * pulse
      g.strokeStyle = glow
      g.shadowColor = '#45dcff'
      g.shadowBlur = 10 + 12 * pulse
      g.lineWidth = 2 + 2 * pulse
      g.beginPath()
      g.roundRect(4, 4, w - 8, h - 8, Math.max(1, r - 4))
      g.stroke()
      g.restore()
    }
    for (const [j, panel] of [left, right].entries()) {
      panel.draw(j && this.protectedTargets ? fade * 0.095 : fade, (g, w, h) => {
        // Keep circles round on cabinet layouts with different aspect ratios.
        const sw = Math.min(pane, (depth * w) / h) * (1 - 0.05 * power * pulse),
          sh = (sw * h) / w
        g.drawImage(atlas.canvas, j * pane + (pane - sw) / 2, (depth - sh) / 2, sw, sh, 0, 0, w, h)
        flare(g, j ? 0 : w, h * 0.5, h * 0.78, ink, (0.048 + 0.14 * power * boost) * pulse)
        rim(g, w, h)
      })
    }
    board.draw(fade, (g, w, h) => {
      if (intro) {
        // Let the fruit bounce through the bubbles without showing a ticket collection.
        foam(g, w, h, time, pulse, true, 0.42)
        return
      }
      g.save()
      g.beginPath()
      for (const wheel of this.rolling) g.rect((wheel * w) / 7, 0, w / 7, h)
      g.clip()
      if (!chain) {
        if (simple) g.globalAlpha = 0.25
        else paintMotion(g, w, h, this.plan, 'board', roll, accent(this.plan.motion), false)
        pigment(g, w, h, frame, chain, this.harvest)
      }
      g.restore()
      if (chain) pigment(g, w, h, frame, chain, this.harvest)
      flare(g, w * 0.5, 0, w * 0.58, ink, 0.09 + 0.24 * pulse * power)
      flare(g, w * 0.5, h, w * 0.52, '#28bfff', 0.14 * pulse)
    })
    // Once both long panels have sampled the atlas, reuse it for the surf.
    const crest = chain && !simple ? atlas.breakers?.() : undefined
    const tide = (g: Brush, w: number, height: number, y: number, opacity: number) => {
      g.save()
      g.translate(0, y)
      g.beginPath()
      g.rect(0, 0, w, height)
      g.clip()
      if (crest) {
        g.globalCompositeOperation = 'screen'
        g.globalAlpha = opacity
        g.drawImage(atlas.canvas, 0, depth - crest, pane * 2, crest, 0, 0, w, height)
      } else breakers(g, w, height, time, pulse, 0.94, opacity)
      g.restore()
    }
    top.draw(fade, (g, w, h) => {
      if (simple || phone) sheen(g, w * this.logoWidth, h * (phone ? 0.29 : 0.5), time, age)
      // The glass is transparent so the live logo and score stay in view.
      flare(g, w / 2, h * 0.58, h * 1.44, ink, 0.075 + 0.18 * pulse)
      if (chain && !simple) tide(g, w, h * 0.28, h * 0.72, 0.17 * frame.win)
      if (phone) foam(g, w, h, time * this.plan.speed, pulse, true, 0.65 + 0.4 * power)
      else if (simple)
        headerFoam(
          g,
          w,
          h,
          time * this.plan.speed,
          pulse,
          clamp((time - 0.35) / 0.19) *
            clamp((0.12 - (payout ?? 0)) / 0.12) *
            (chain ? 1 : clamp((1 - roll - 0.112) * 14)),
        )
      rim(g, w, h)
    })
    this.root.style.setProperty(
      '--reading',
      String(!simple ? 1 : Math.max(1 - fade, clamp(((payout ?? 0) - 0.12) / 0.28))),
    )
    // Keep foam behind the controls. The payout covers the whole phone deck.
    const base = this.resting.deck
    base.clearRect(0, 0, base.canvas.width, base.canvas.height)
    const swell = payout === undefined ? fade : fade * clamp(1 - payout * 3)
    this.resting.flow(phone, pulse, !intro && payout === undefined ? roll : -1, swell * 0.48, atlas.mode)
    deck.draw(fade, (g, w, h) => {
      if (intro) {
        const height = phone ? h * 0.47 : h
        g.save()
        g.translate(0, h - height)
        foam(g, w, height, time, pulse, false, 0.37)
        g.restore()
      }
      if (plain && chain) {
        const transition = payout === undefined ? 0 : clamp(payout * 5)
        const label = transition < 0.5 ? chain.count + ' IN A ROW' : '+' + chain.hit.paid + ' COINS'
        const c = transition < 0.5 ? '#29edff' : '#ffb320'
        const k = clamp(boost * 1.6) * (1 + 0.045 * pulse + 0.12 * Math.exp(-(((age - 0.23) / 0.108) ** 2)))
        g.save()
        g.translate(w * 0.5, h * 0.825)
        g.scale(k, k)
        const shade = g.createLinearGradient(-w * 0.138, 0, w * 0.138, 0)
        shade.addColorStop(0, '#03031b00')
        shade.addColorStop(0.24, '#060422ed')
        shade.addColorStop(0.76, '#060422ed')
        shade.addColorStop(1, '#03031b00')
        g.fillStyle = shade
        g.fillRect(-w * 0.138, -h * 0.19, w * 0.276, h * 0.37)
        for (const sign of [-1, 1]) {
          g.save()
          g.scale(sign, 1)
          g.globalCompositeOperation = 'lighter'
          for (let n = 0; n < 4; n++) {
            g.beginPath()
            g.moveTo(w * 0.078, (n - 1.5) * h * 0.04)
            g.bezierCurveTo(
              w * 0.117,
              h * 0.02,
              w * 0.114,
              -h * 0.13,
              w * 0.16,
              h * (-0.14 + 0.055 * n + 0.046 * sin(time * 6 + n)),
            )
            g.lineWidth = h * 0.012
            g.strokeStyle = sign < 0 ? '#29bcff' : '#ff31ef'
            g.shadowBlur = 9
            g.shadowColor = g.strokeStyle
            g.globalAlpha = 0.75 - 0.12 * n
            g.stroke()
          }
          g.restore()
        }
        g.globalAlpha = 1 - 0.96 * Math.sin(transition * Math.PI)
        caption(g, label, 0, h * 0.089, h * 0.28 * (1 + 0.04 * pulse), w * 0.154, c)
        g.restore()
        return
      }

      if (chain) {
        const { count, hit } = chain
        const label =
          payout === undefined || (hit.zest && zestAge < 0 && amount < 1)
            ? count + ' IN A ROW'
            : hit.zest && amount < 1
              ? 'ZEST RUSH \u00d7' + hit.zest
              : '+' + Math.round(hit.paid * (1 - (1 - amount) ** 3)).toLocaleString('en-US') +
                (chain.juice ? ' JUICE' : ' COINS')
        const scale = 1 + 0.074 * pulse
        // Both phone buttons are on the second row. Give the win the whole
        // glass until the end of the phrase, including the final amount.
        if (phone) {
          g.fillStyle = '#090728'
          g.fillRect(0, 0, w, h)
          flare(g, w / 2, h, h * 1.8, ink, 0.18 + pulse * 0.19)
          winStreams(g, w, h, phone, position, count, colors[hit.fruit])
          caption(g, label, w / 2, h * 0.61, Math.min(h * 0.36, w * 0.086) * scale, w * 0.63, ink)
          tide(g, w, h * 0.34, h * 0.66, 0.96)
          rim(g, w, h)
          return
        }
        const shade = g.createLinearGradient(0, 0, w, 0)
        shade.addColorStop(0.235, '#09072800')
        shade.addColorStop(0.269, '#090728')
        shade.addColorStop(0.731, '#090728')
        shade.addColorStop(0.765, '#09072800')
        g.fillStyle = shade
        g.fillRect(0, 0, w, h)
        winStreams(g, w, h, phone, position, count, colors[hit.fruit])
        caption(g, label, w / 2, h * 0.62, h * 0.4 * scale, w * 0.31, ink)
      }
      if (phone) rim(g, w, h)
    })
    return true
  }

  payout(hit: Hit, t: number, juice: boolean) {
    delete this.root.dataset.power
    if (!this.start('jackpot')) return
    const a = clamp(t * 9) * clamp((1 - t) * 6)
    const ink = colors[hit.fruit]
    this.panels.forEach((p, j) =>
      p.draw(a * (j === 3 && this.protectedTargets ? 0.18 : 1), (g, w, h) => {
        if (j === 2) {
          flare(g, w / 2, h / 2, h, '#ffb11b', 0.18)
          spray(g, w, h, t, '#ffc041', false, true)
          return
        }
        if (j === 0 || j === 4) {
          sprite(g, 'energy', 0, j === 0 ? 0.806 : 0.604, 1, 0.19, 0, 0, w, h)
          caption(
            g,
            j === 0
              ? '+' +
                  Math.round(hit.paid * (1 - (1 - clamp(t * 2)) ** 3)).toLocaleString('en-US') +
                  (juice ? ' JUICE' : ' COINS')
              : hit.length === 7
                ? 'JACKPOT'
                : hit.length + ' IN A ROW',
            w / 2,
            h * 0.69,
            h * 0.49,
            w * 0.88,
            ink,
          )
        } else sprite(g, 'eclipse-combo', j === 1 ? 0.028 : 0.79, 0.25, 0.18, 0.48, 0, 0, w, h)
        spray(g, w, h, t, '#ffda56', false, true)
      }),
    )
  }
  pump(moves: Flow[], time: number, duration: number, reveal: number, frames: ReturnType<Flow['sample']>[]) {
    if (!this.start('pump')) return
    const [top, left, board, right, deck] = this.panels
    const wheel = moves[0].wheel,
      inks = moves.map((m) => colors[m.fruit])
    const fade = clamp(time * 12) * clamp((duration - time) * 5)
    const pressure = clamp(time / reveal)
    const impact = Math.max(...frames.map((m) => m.pulse))
    const power = pressure * 0.65 + 0.35 * impact
    const gain = moves.reduce((n, m) => n + m.gained, 0)
    const water = this.effect(
      { kind: 'press', phase: clamp(pressure), strength: clamp(power) },
      time,
      impact,
      inks[0],
    )
    top.draw(fade, (g, w, h) => {
      const x = (w * (wheel + 0.5)) / 7
      g.fillStyle = '#080326'
      g.fillRect(0, 0, w, h)
      g.globalAlpha = 0.46
      sprite(g, 'upgrade-surge', 0, 0.502, 1, 0.496, 0, 0, w, h)
      g.globalAlpha = 1
      for (const s of [-1, 1]) {
        const m = moves[s < 0 ? 0 : moves.length - 1]
        const width = w * (0.56 + 0.17 * power)
        g.save()
        g.translate(w * 0.5 + s * w * (0.13 - 0.16 * clamp(time / 0.33)), h * 0.5)
        g.scale(-s, 1)
        const height = Math.max(width * 0.52, h) * (1 + 0.12 * impact)
        g.rotate(0.06 * sin(time * 6 + s))
        sprite(
          g,
          'waves',
          (m.fruit % 3) / 3,
          Math.floor(m.fruit / 3) / 2,
          1 / 3,
          0.5,
          -width,
          -height * 0.5,
          width,
          height,
        )
        g.restore()
      }
      for (const [i, ink] of inks.entries()) {
        const p = frac(time * 1.6 + i * 0.32)
        const to = x + w * 0.043 * (moves[i].row - 1)
        liquid(
          g,
          ink,
          3,
          w / 2 + (to - w / 2) * p,
          h * (0.42 + 0.7 * p * p),
          h * 0.88,
          Math.atan2(h * p, to - w / 2),
          1,
        )
        splash(g, ink, w / 2, h * 0.54, h * 1.25, 1 - impact, i)
      }
      water?.(g, w, h, 0)
      foam(g, w, h, time, impact, true, 1.24)
      if (time >= reveal) {
        g.fillStyle = '#0c05288f'
        g.fillRect(0, 0, w, h)
        caption(
          g,
          'REEL ' + (wheel + 1) + '   +' + gain + (gain === 1 ? ' TIER' : ' TIERS'),
          w / 2,
          h * 0.65,
          h * (0.38 + 0.09 * impact),
          w * 0.86,
          '#ffb634',
        )
      }
    })
    board.draw(fade, (g, w, h) => pumpBoard(g, w, h, moves, time))
    left.draw(fade * clamp((reveal + 0.25 - time) * 4), (g, w, h) => {
      water?.(g, w, h, 1, 0.43)
      tankStreams(g, w, h, moves, time, this.tankCenters, this.portrait.matches)
    })
    right.draw(fade * (this.protectedTargets ? 0.22 : 1), (g, w, h) => {
      const d = Math.min(w, h)
      const n = inks.length - 1
      const src = (moves[n].fruit % 3) / 3
      g.fillStyle = '#080326'
      g.fillRect(0, 0, w, h)
      const size = Math.max(w, h) * (1.14 + 0.15 * impact)
      g.save()
      g.translate(w * 0.5, h * 0.5)
      g.rotate(-0.12 * sin(time * 3))
      g.scale(-1, 1)
      sprite(
        g,
        'waves',
        src,
        Math.floor(moves[n].fruit / 3) / 2,
        1 / 3,
        0.5,
        -size * 0.5,
        -size * 0.5,
        size,
        size,
      )
      g.restore()
      g.fillStyle = '#09032497'
      g.fillRect(0, 0, w, h)
      water?.(g, w, h, 3)
      for (const [j, m] of moves.entries()) {
        const q = (j + 0.5) / moves.length
        const x = w * (w > h ? q : 0.5 + 0.1 * sin(time * 5 + j)),
          y = h * (w > h ? 0.5 + 0.07 * sin(time * 5 + j) : q)
        const r = Math.min(d, Math.max(w, h) / moves.length)
        const pulse = frames[j].pulse
        liquid(g, inks[j], 0, x, y, r * (0.94 + 0.28 * pulse), -(time * 3 + j), 1)
        splash(g, inks[j], x, y, r * 1.47, 1 - pulse, j)
        pumpFruit(g, m.fruit, x, y, r * (0.5 + 0.18 * pulse), time)
      }
    })
    deck.draw(fade, (g, w, h) => {
      g.fillStyle = '#0c0526'
      g.fillRect(0, 0, w, h)
      streams(g, w, h, inks, time, power)
      water?.(g, w, h, 4)
      foam(g, w, h, time, impact, false, 1.15)
      flare(g, w / 2, h / 2, h * 0.86, inks[0], 0.37 + 0.4 * impact)
      const completed = frames.reduce((n, f) => n + f.index, 0)
      for (const [j, ink] of inks.entries()) {
        splash(g, ink, w / 2, h / 2, h * 1.6, 1 - frames[j].pulse, j)
      }
      g.fillStyle = '#0a032370'
      g.fillRect(0, 0, w, h)
      caption(
        g,
        completed ? completed + ' / ' + gain + (gain === 1 ? ' TIER' : ' TIERS') : 'PUMP',
        w * 0.5,
        h * 0.66,
        h * (0.45 + 0.09 * impact),
        w * 0.49,
        '#ffb733',
      )
    })
  }
}
