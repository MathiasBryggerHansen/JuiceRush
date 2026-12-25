import { Container, Rectangle, Sprite, Texture } from 'pixi.js'
import gsap from 'gsap'
import './powers.css'
import bursts from '../assets/power-bursts.webp'
import lettering from '../assets/fruit-powers.webp'
import { colors, fruitStyle, royalCrown } from '../render/fruit'
import { amount, bonusDrops, icon } from '../ui/layout'
import { FRUITS, type Result } from '../engine/game'
import { aberration, shader } from './shaders'

export type Point = { x: number; y: number }
function particleTexture(kind: 'flare' | 'spark' | 'drop') {
  const img = document.createElement('canvas')
  img.width = img.height = 80
  const c = img.getContext('2d')!
  const g = c.createRadialGradient(40, 40, 0, 40, 40, 40)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.24, '#ffffff8e')
  g.addColorStop(0.63, '#ffffff25')
  g.addColorStop(1, '#ffffff00')
  c.fillStyle = g
  c.fillRect(0, 0, 80, 80)
  c.fillStyle = 'white'
  if (kind === 'spark') c.fill(new Path2D('M40 1Q42 36 67 40Q42 42 40 79Q37 43 13 40Q37 37 40 1'))
  if (kind === 'drop') c.fill(new Path2D('M40 12Q58 35 58 47A18 18 0 0 1 22 47Q22 35 40 12'))
  return Texture.from(img)
}
export class Effects {
  readonly layer = new Container()
  private free: Sprite[] = []
  readonly textures = {
    flare: particleTexture('flare'),
    drop: particleTexture('drop'),
    spark: particleTexture('spark'),
  }
  private powers: Texture[] = []
  private flash = shader('prism-impact', aberration)
  private sequence?: gsap.core.Tween
  private freeze?: gsap.core.Tween
  private drops = new Set<{ v: number }>()
  private popups = new Set<HTMLElement>()
  constructor(
    private camera: Container,
    private host: HTMLElement,
  ) {}

  async load() {
    const sheet = new Image()
    sheet.src = lettering
    const atlas = new Image()
    atlas.src = bursts
    await Promise.all([sheet.decode(), atlas.decode()])
    // Convert the light pass to premultiplied color once. Pure black must also
    // be transparent where a splash reaches past the canvas onto the cabinet.
    const canvas = document.createElement('canvas')
    canvas.width = atlas.width
    canvas.height = atlas.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(atlas, 0, 0)
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const d = pixels.data
    for (let i = 0; i < d.length; i += 4) {
      const a = Math.max(d[i], d[i + 1], d[i + 2])
      d[i + 3] = a < 12 ? 0 : a
      if (a >= 12) for (let c = i; c < i + 3; c++) d[c] = d[c] * 255 / a
    }
    ctx.putImageData(pixels, 0, 0)
    const { source } = Texture.from(canvas)
    source.autoGenerateMipmaps = true
    source.mipmapFilter = 'linear'
    this.powers = Array.from({ length: 8 }, (_, f) => new Texture({
      source, frame: new Rectangle(f % 4 * 256, Math.floor(f / 4) * 256, 256, 256),
    }))
  }

  private overlay(className: string, p: Point, style: string) {
    const el = document.createElement('div')
    el.className = className
    el.style.cssText = `left:${p.x}px;top:${p.y}px;${style}`
    this.host.append(el)
    this.popups.add(el)
    return el
  }
  private animate(el: HTMLElement, frames: Keyframe[], duration: number) {
    const anim = el.animate(frames, { duration, fill: 'both' })
    anim.onfinish = () => {
      this.popups.delete(el)
      el.remove()
    }
  }

  signature(p: Point, f: number, figure: string, tier: number, size: number) {
    const force = Math.min(tier, 5)
    const font = Math.max(18, size * 0.29) * (1 + force * 0.025)
    const el = this.overlay('signature', p, `--glow:${colors[f]};font-size:${font}px`)
    el.dataset.powerFx = String(f)
    const label = ['Zest', 'Concentrate', 'Basket', 'Wild', 'Flavor', 'Royal'][f]
    el.setAttribute('aria-label', (figure + ' ' + label).trim())
    el.innerHTML = `${figure ? '<b>' + figure + '</b>' : ''}<i style="background-image:url(${lettering});background-position:${(f % 2) * 100}% ${Math.floor(f / 2) * 50}%"></i>`
    const margin = el.offsetWidth * 0.56
    const x = Math.max(margin, Math.min(this.host.clientWidth - margin, p.x))
    el.style.left = x + 'px'
    const lift = Math.max(35, size * 0.94)
    this.animate(
      el,
      [
        { transform: `translateX(${p.x - x}px) scale(.16) rotate(-12deg)`, opacity: 0 },
        { transform: `translateY(${-lift * 0.7}px) scale(1.11) rotate(3deg)`, opacity: 1, offset: 0.19 },
        { transform: `translateY(${-lift * 0.84}px) scale(.98)`, opacity: 1, offset: 0.34 },
        { transform: `translateY(${-lift}px) scale(1.02)`, opacity: 1, offset: 0.76 },
        { transform: `translateY(${-lift * 1.35}px) scale(.92)`, opacity: 0 },
      ],
      f === 1 ? 540 : 740,
    )
    this.burst(p, f, size * (0.5 + force * 0.065), 5 + force * 2)
  }

  // Fan out before heading to the task, challenge or juice tank.
  fruit(p: Point, f: number, size: number, target: Point, spread: number) {
    const el = this.overlay('power-fruit', p, `width:${size}px;--juice:${colors[f]};${fruitStyle(f, 0)}`)
    const dx = target.x - p.x,
      dy = target.y - p.y
    this.animate(
      el,
      [
        { transform: 'scale(.25)' },
        {
          transform: `translate(${spread * size * 1.65}px,${-size * (1.7 - Math.abs(spread) * .55)}px) scale(1.13) rotate(${spread * 42}deg)`,
          offset: 0.28,
        },
        {
          transform: `translate(${dx * 0.42 + spread * size}px,${dy * 0.42 - size * 1.6}px) scale(1) rotate(${spread * 75}deg)`,
          offset: 0.56,
        },
        { transform: `translate(${dx}px,${dy}px) scale(.35)`, opacity: 0 },
      ],
      510,
    )
  }

  private get(kind: keyof Effects['textures'], p: Point, size: number, color: string) {
    const s = this.free.pop() ?? new Sprite()
    s.texture = this.textures[kind]
    s.anchor.set(0.5)
    s.position.copyFrom(p)
    s.width = s.height = size
    s.alpha = 1
    s.rotation = 0
    s.tint = color
    s.blendMode = kind === 'drop' ? 'normal' : 'add'
    this.layer.addChild(s)
    return s
  }
  private release(s: Sprite) {
    s.removeFromParent()
    this.free.push(s)
  }
  burst(p: Point, f: number, size: number, count: number, tint = colors[f]) {
    const flare = this.get('flare', p, size * 2, tint)
    gsap.to(flare, { alpha: 0, duration: 0.48, onComplete: () => this.release(flare) })
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.32,
        dist = size * (0.35 + Math.random() * 0.99)
      const s = this.get(
        i % 3 ? 'spark' : 'flare',
        p,
        (0.09 + Math.random() * 0.34) * size,
        i % 3 ? tint : '#ffffff',
      )
      gsap.to(s, {
        x: p.x + Math.cos(a) * dist,
        y: p.y + Math.sin(a) * dist,
        alpha: 0,
        rotation: a,
        duration: 0.32 + Math.random() * 0.59,
        ease: 'power2.out',
        onComplete: () => this.release(s),
      })
    }
  }
  // A short orange fan at the outlet, followed by a longer spray in the receiver's color.
  jet(from: Point, to: Point, fruit: number, size: number) {
    const dx = to.x - from.x, dy = to.y - from.y
    const distance = Math.hypot(dx, dy)
    for (const [frame, tint, length, delay] of [[1, '#ffffff', size * 0.88, 0], [6, colors[fruit], distance + size * 0.45, 0.045]] as const) {
      const s = this.get('flare', from, size, tint)
      s.texture = this.powers[frame]
      s.blendMode = 'normal'
      s.anchor.set(0, 0.5)
      s.rotation = Math.atan2(dy, dx)
      s.width = s.height = size * 0.17
      s.alpha = 0
      gsap.to(s, {
        delay,
        keyframes: [
          { width: length * 0.84, height: size * 0.88, alpha: 1, duration: 0.14, ease: 'power1.out' },
          { width: length, height: size * 1.14, alpha: 0.92, duration: 0.09 },
          { width: length * 1.1, height: size * 1.37, alpha: 0, duration: 0.2 },
        ],
        onComplete: () => this.release(s),
      })
    }
  }

  mesh(from: Point, to: Point, size: number, tier: number) {
    const dx = to.x - from.x, dy = to.y - from.y
    const distance = Math.hypot(dx, dy)
    const s = this.get('flare', from, size, '#ffffff')
    s.texture = this.powers[7]
    s.anchor.set(0.06, 0.5)
    s.rotation = Math.atan2(dy, dx)
    s.blendMode = 'normal'
    s.width = size * 0.1
    s.height = size * 0.4
    s.alpha = 0
    const height = size * (0.87 + tier * 0.09)
    gsap.to(s, {
      keyframes: [
        { width: distance * 1.13, height, alpha: 1, duration: 0.17, ease: 'power1.out' },
        { height: height * 0.81, alpha: 0.87, duration: 0.29 },
        { height: height * 0.35, alpha: 0, duration: 0.24 },
      ],
      onComplete: () => this.release(s),
    })
  }

  power(p: Point, f: number, size: number, tier: number, duration = 0.62, opacity = 1) {
    const s = this.get('flare', p, size, '#ffffff')
    s.texture = this.powers[f]
    const diameter = size * (1.2 + Math.min(tier, 5) * 0.09)
    const end = diameter * (f === 2 ? 1.32 : f === 5 ? 1.18 : 1)
    const turn = f === 5 ? 0.1 : f === 3 ? -0.5 : 0.58
    s.width = s.height = size * 0.42
    if (f === 5 || f === 3) s.blendMode = 'normal'
    s.alpha = 0
    s.rotation = -turn * 0.4
    gsap.to(s, {
      duration,
      keyframes: [
        { width: end * 0.88, height: end * 0.88, alpha: opacity, duration: duration * 0.25, ease: 'power2.out' },
        { width: end, height: end, alpha: opacity * 0.84, rotation: turn * 0.3, duration: duration * 0.35 },
        { width: end * 1.12, height: end * 1.12, alpha: 0, rotation: turn, duration: duration * 0.4 },
      ],
      onComplete: () => this.release(s),
    })
  }
  crown(p: Point, size: number) {
    const el = this.overlay('royal-crown', p, `width:${size}px;${royalCrown}`)
    this.animate(el, [
      { transform: 'scale(.35) rotate(-12deg)' },
      { transform: 'translateY(-45%) scale(1.2) rotate(5deg)', offset: 0.35 },
      { transform: 'translateY(-115%) scale(.94)', opacity: 0 },
    ], 900)
  }
  pour(p: Point, to: Point, f: number, scale: number, n = 7) {
    for (let i = 0; i < n; i++) {
      const t = { v: 0 }
      this.drops.add(t)
      const height = (0.65 + Math.random() * 1.8) * scale
      const wobble = (Math.random() - 0.5) * scale * 1.7
      const s = this.get('drop', p, (0.17 + Math.random() * 0.24) * scale, colors[f])
      gsap.to(t, {
        v: 1,
        duration: 0.47,
        delay: i * 0.026,
        ease: 'power1.in',
        onUpdate: () => {
          const a = t.v
          s.x = p.x + (to.x - p.x) * a + wobble * Math.sin(a * Math.PI)
          s.y = p.y + (to.y - p.y) * a - height * a * (1 - a) * 4
          s.rotation = Math.atan2(to.y - p.y - height * (4 - 8 * a), to.x - p.x) + Math.PI / 2
        },
        onComplete: () => {
          this.drops.delete(t)
          this.release(s)
        },
      })
    }
  }
  combo(p: Point, multiplier: number, size: number, reduced: boolean) {
    const label = this.overlay('combo', p, `font-size:${size * 0.39}px`)
    label.textContent = `${multiplier}× COMBO!`
    if (reduced) return
    // Enter once, then pulse until stop() clears the payout overlays.
    label.animate([{ scale: '0.65', opacity: 0 }, { scale: '1.12', offset: 0.58 }, { scale: '1' }], 270)
    label.animate([{ scale: '1' }, { scale: '1.06' }, { scale: '1' }], {
      delay: 270, duration: 900, easing: 'ease-in-out', iterations: Infinity,
    })
  }

  taskPayout(box: Point & { width: number; height: number }, task: Result['completed'][number], reduced: boolean) {
    const card = this.overlay('task-payout', box, `width:${box.width}px;height:${box.height}px`)
    card.innerHTML = `${icon('check')}<strong>+${amount(task.reward)} ${FRUITS[task.fruit]}</strong>${task.bonus ? bonusDrops(task.bonus) : ''}`
    this.animate(card, reduced ? [{ opacity: 1 }] : [
      { opacity: 0 },
      { opacity: 1, offset: 0.1 },
      { opacity: 1, offset: 0.72 },
      { opacity: 0 },
    ], 900)
  }

  popup(p: Point, text: string, color: string, award?: { quick: boolean; duration: number }) {
    const quick = award?.quick
    const fade = quick ? 0.19 : award ? Math.min(0.55, award.duration * 0.36) : 0.55
    const span = document.createElement('span')
    span.textContent = text
    if (quick) span.classList.add('quick-award')
    span.style.setProperty('--juice', color)
    this.host.append(span)
    this.popups.add(span)
    const m = span.offsetWidth * 0.53
    span.style.left = Math.min(this.host.clientWidth - m, Math.max(m, p.x)) + 'px'
    span.style.top = p.y + 'px'
    gsap.fromTo(span, { scale: quick ? 1.08 : 0.42, y: quick ? -16 : 12 }, {
      scale: quick ? 0.96 : 1, y: -22, duration: quick ? 0.18 : 0.25, ease: quick ? 'sine.out' : 'back.out(2.2)',
    })
    gsap.to(span, {
      y: quick ? -44 : -82,
      opacity: 0,
      duration: fade,
      delay: award ? Math.min(quick ? Infinity : 0.62, award.duration - fade - 0.03) : 0.62,
      ease: 'power1.in',
      onComplete: () => {
        span.remove()
        this.popups.delete(span)
      },
    })
  }
  impact(power: number, tl?: gsap.core.Timeline) {
    const strength = Math.min(power, 7)
    // Beat-scheduled awards keep their timeline running through the flash.
    if (tl && strength > 1) {
      tl.pause()
      this.freeze = gsap.delayedCall(0.028 + strength * 0.017, () => {
        tl.resume()
      })
    }
    this.sequence?.kill()
    this.camera.filters = [this.flash.filter]
    const intensity = { v: strength }
    this.sequence = gsap.to(intensity, {
      v: 0,
      duration: 0.19 + 0.056 * strength,
      ease: 'power2.out',
      onUpdate: () => {
        const t = intensity.v
        this.camera.position.set(Math.sin(t * 7) * t * 2.7, Math.cos(t * 10) * t * 1.6)
        this.flash.uniforms.uForce = t * 0.69
      },
      onComplete: () => this.reset(),
    })
  }
  reset() {
    this.camera.position.set(0, 0)
    this.camera.filters = []
  }
  stop() {
    this.freeze?.kill()
    this.sequence?.kill()
    this.reset()
    this.drops.forEach((drop) => gsap.killTweensOf(drop))
    this.drops.clear()
    for (const particle of [...this.layer.children]) {
      gsap.killTweensOf(particle)
      this.release(particle as Sprite)
    }
    this.popups.forEach((el) => {
      for (const animation of el.getAnimations()) animation.cancel()
      gsap.killTweensOf(el)
      el.remove()
    })
    this.popups.clear()
  }
}
