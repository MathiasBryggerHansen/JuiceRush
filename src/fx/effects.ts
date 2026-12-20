import { Container, Sprite, Texture } from 'pixi.js'
import gsap from 'gsap'
import './powers.css'
import lettering from '../assets/fruit-powers.webp'
import { colors, fruitStyle } from '../render/fruit'
import { amount, bonusDrops, icon } from '../ui/layout'
import { FRUITS, type Result } from '../engine/game'
import { aberration, shader } from './shaders'

export type Point = { x: number; y: number }
function particleTexture(kind: 'flare' | 'spark' | 'drop' | 'crown') {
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
  if (kind === 'crown') c.fill(new Path2D('M14 54L7 20L27 35L40 10L53 35L73 20L66 54ZM14 59H66V65H14Z'))
  return Texture.from(img)
}
export class Effects {
  readonly layer = new Container()
  private free: Sprite[] = []
  readonly textures = {
    flare: particleTexture('flare'),
    drop: particleTexture('drop'),
    spark: particleTexture('spark'),
    crown: particleTexture('crown'),
  }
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
    await sheet.decode()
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
    const label = ['Zest', 'Boost', 'Basket', 'Wild', 'Flavor', 'Royal'][f]
    el.setAttribute('aria-label', (figure + ' ' + label).trim())
    el.innerHTML = `${figure ? '<b>' + figure + '</b>' : ''}<i style="background-image:url(${lettering});background-position:${(f % 2) * 100}% ${Math.floor(f / 2) * 50}%"></i>`
    const margin = el.offsetWidth * 0.56
    const x = Math.max(margin, Math.min(this.host.clientWidth - margin, p.x))
    el.style.left = x + 'px'
    const lift = Math.max(32, size * 0.75)
    this.animate(
      el,
      [
        { transform: `translateX(${p.x - x}px) scale(.16) rotate(-12deg)`, opacity: 0 },
        { transform: `translateY(${-lift * 0.7}px) scale(1.11) rotate(3deg)`, opacity: 1, offset: 0.19 },
        { transform: `translateY(${-lift * 0.84}px) scale(.98)`, opacity: 1, offset: 0.34 },
        { transform: `translateY(${-lift}px) scale(1.02)`, opacity: 1, offset: 0.76 },
        { transform: `translateY(${-lift * 1.35}px) scale(.92)`, opacity: 0 },
      ],
      740,
    )
    this.burst(p, f, size * (0.65 + force * 0.09), 10 + force * 3)
    if (f === 5) this.crown(p, size * 0.64)
  }

  // Fruit from a basket flies to its actual task.
  fruit(p: Point, f: number, size: number, target: Point) {
    const el = this.overlay('power-fruit', p, `width:${size}px;--juice:${colors[f]};${fruitStyle(f, 0)}`)
    const dx = target.x - p.x,
      dy = target.y - p.y
    this.animate(
      el,
      [
        { transform: 'scale(.32)' },
        {
          transform: `translate(${dx * 0.4}px,${dy * 0.4 - size * 2}px) scale(1.25) rotate(20deg)`,
          offset: 0.4,
        },
        { transform: `translate(${dx}px,${dy}px) scale(.35)`, opacity: 0 },
      ],
      440,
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
  crown(p: Point, size: number) {
    const s = this.get('crown', p, size, '#ffe039')
    gsap.to(s, {
      y: p.y - size * 1.1,
      x: p.x + size * 0.22,
      rotation: 0.2,
      alpha: 0,
      duration: 1.04,
      onComplete: () => this.release(s),
    })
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
    this.animate(label, reduced ? [{ opacity: 1 }] : [
      { scale: '0.65', opacity: 0 },
      { scale: '1.12', opacity: 1, offset: 0.15 },
      { scale: '1', offset: 0.26 },
      { opacity: 1, offset: 0.78 },
      { opacity: 0 },
    ], 1050)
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

  popup(p: Point, text: string, color: string) {
    const span = document.createElement('span')
    span.textContent = text
    span.style.setProperty('--juice', color)
    this.host.append(span)
    this.popups.add(span)
    const m = span.offsetWidth * 0.53
    span.style.left = Math.min(this.host.clientWidth - m, Math.max(m, p.x)) + 'px'
    span.style.top = p.y + 'px'
    gsap.fromTo(span, { scale: 0.42, y: 12 }, { scale: 1, y: -22, duration: 0.25, ease: 'back.out(2.2)' })
    gsap.to(span, {
      y: -82,
      opacity: 0,
      duration: 0.55,
      delay: 0.62,
      ease: 'power1.in',
      onComplete: () => {
        span.remove()
        this.popups.delete(span)
      },
    })
  }
  impact(power: number, tl: gsap.core.Timeline) {
    const strength = Math.min(power, 7)
    if (strength > 1) {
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
