import sheet from '../../assets/fruit-cutouts.webp'
import type { Gamble } from '../../engine/legendary'
import { FRUITS } from '../../engine/levels'
import { colors } from '../fruit'
import { art, caption, clamp, flare, sprite, type Brush } from '../panelArt'
import { drainRenderer } from './renderer'
import type { Pane } from './fracture'

const { min, max } = Math
const count = new Intl.NumberFormat('en-US')
const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n))
export const drainDuration = 5.2

function tally(g: Brush, panes: Pane[], bet: Gamble, safe: number, time: number, fallback: boolean) {
  g.clearRect(0, 0, g.canvas.width, g.canvas.height)
  const missed = bet.collected[bet.fruit] < bet.goal ? bet.fruit : bet.other
  const goal = missed === bet.fruit ? bet.goal : bet.otherGoal
  for (const { j, x, y, w, h } of panes) {
    const age = time - [2.92, 2.73, 2.56, 2.73, 3.5][j]
    const cx = x + w * 0.5,
      cy = y + h * 0.5
    g.save()
    g.beginPath()
    g.roundRect(x, y, w, h, min(w, h) * 0.08)
    g.clip()
    if (fallback) {
      g.fillStyle = '#160922'
      g.fillRect(x, y, w, h)
    }
    function label(value: string, offset: number, size: number, color = '#ff5649', width = 0.91) {
      caption(g, value, cx, cy + offset + size * 0.35, size, w * width, color)
    }
    if (j === 0 && time < 1.09) {
      g.globalAlpha = ease(time / 0.21) * ease((1.09 - time) / 0.24)
      label('OVERFLOW', 0, min(w * 0.106, h * 0.64), '#ffc485')
    }
    if (age >= 0) {
      g.globalAlpha = ease(age / 0.24)
      flare(g, cx, cy, w * 0.57, '#ac1033', 0.24)
      const n = (amount: number) => count.format(Math.round(amount * (1 - (1 - clamp(age / 0.66)) ** 3)))
      if (j === 0) {
        label('OVERFLOW FAILED', 0, min(w * 0.071, h * 0.57))
      } else if (j === 2) {
        const size = min(w * 0.156, h * 0.29) * (1 + 0.12 * Math.sin(clamp(age / 0.36) * Math.PI))
        label('SHATTERED!', -h * 0.067, size)
        label(
          '−' + n(bet.stake) + ' ' + FRUITS[bet.fruit].toUpperCase() + ' JUICE',
          h * 0.227,
          min(w * 0.068, h * 0.113),
          colors[bet.fruit],
          0.81,
        )
      } else if (j === 4) {
        const coins = bet.coinStake ?? 0
        const loss =
          '−' + n(coins) + (coins === 1 ? ' COIN' : ' COINS') + (bet.tierChange === -1 ? '   −1 TIER' : '')
        label(loss, 0, min(w * 0.09, h * 0.55))
      } else {
        const f = j === 1 ? bet.fruit : missed
        const size = min(w * 0.49, h * 0.46)
        const wide = w > h * 1.72
        const dx = wide ? w * 0.275 : 0,
          dy = wide ? 0 : h * 0.21
        flare(g, cx - dx, cy - dy, size * 0.86, colors[f], 0.46)
        sprite(
          g,
          sheet,
          (f % 3) / 3,
          Math.floor(f / 3) / 2,
          1 / 3,
          1 / 2,
          cx - dx - size / 2,
          cy - dy - size / 2,
          size,
          size,
        )
        g.translate(wide ? w * 0.106 : 0, wide ? -h * 0.18 : 0)
        const value = j === 1 ? count.format(safe) : bet.collected[f] + ' / ' + goal
        label(value, h * 0.079, min(w * 0.16, h * 0.207), j === 1 ? '#48ffdd' : '#ff5844', wide ? 0.48 : 0.88)
        label(
          j === 1 ? 'SAFE' : FRUITS[f].toUpperCase(),
          h * 0.314,
          min(w * 0.112, h * 0.133),
          '#ffc984',
          wide ? 0.52 : 0.94,
        )
      }
    }
    g.restore()
  }
}

export class OverflowDrain {
  private surface = document.createElement('canvas')
  private hud = document.createElement('canvas')
  private g = this.hud.getContext('2d')!
  private gl = this.surface.getContext('webgl2', { premultipliedAlpha: false, antialias: false })
  private renderer?: ReturnType<typeof drainRenderer>
  private frame?: (time: number) => void
  private panes: Pane[] = []
  private width = 0
  private height = 0
  constructor() {
    art(sheet)
    for (const canvas of [this.surface, this.hud]) {
      canvas.setAttribute('aria-hidden', 'true')
      canvas.className = 'overflow-drain'
      canvas.hidden = true
      document.querySelector('#skip')!.before(canvas)
    }
    if (this.gl) {
      try {
        this.renderer = drainRenderer(this.gl)
      } catch (error) {
        console.warn('Using static Overflow result', error)
      }
    }
  }
  clear() {
    this.hud.hidden = this.surface.hidden = true
    this.frame = undefined
    this.width = 0
  }
  resize() {
    this.width = 0
  }
  draw(bet: Gamble, safe: number, time: number, capture: () => HTMLCanvasElement) {
    const game = document.querySelector<HTMLElement>('#game')!
    if (this.width !== game.clientWidth || this.height !== game.clientHeight) {
      const origin = game.getBoundingClientRect()
      this.width = game.clientWidth
      this.height = game.clientHeight
      const scale = min(2, devicePixelRatio, 1688 / max(1, this.width, this.height))
      for (const canvas of [this.surface, this.hud]) {
        canvas.width = max(1, Math.round(this.width * scale))
        canvas.height = max(1, Math.round(this.height * scale))
      }
      this.panes = ['header', '#tanks', '#machine', '#legendary', '#controls'].map((selector, j) => {
        const box = document.querySelector(selector)!.getBoundingClientRect()
        return {
          j,
          x: (box.left - origin.left) * scale,
          y: (box.top - origin.top) * scale,
          w: box.width * scale,
          h: box.height * scale,
        }
      })
      try {
        this.frame = this.renderer?.(this.panes, colors[bet.fruit], capture())
      } catch (error) {
        this.frame = undefined
        console.warn('Using static Overflow result', error)
      }
    }
    const fallback = !this.frame || !!this.gl?.isContextLost()
    this.hud.hidden = false
    this.surface.hidden = fallback
    const alpha = String(ease((drainDuration - time) / 0.38))
    this.surface.style.opacity = this.hud.style.opacity = alpha
    if (!fallback) this.frame?.(time)
    tally(this.g, this.panes, bet, safe, fallback ? 4.3 : time, fallback)
  }
}
