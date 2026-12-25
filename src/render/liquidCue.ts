import type { Power } from '../fx/powerScene'
import type { Brush } from './panelArt'

// One uniform drives the force field, the optical shader and the Light path.
export const cues = [
  'base',
  'challenge',
  'legendary',
  'upgrade',
  'zest',
  'concentrate',
  'basket',
  'wild',
  'flavor',
  'royal',
  'press',
] as const
export type CueKind = Power | 'challenge' | 'legendary' | 'upgrade' | 'press'
export interface LiquidCue {
  kind: CueKind
  phase: number
  strength: number
  crown?: number
}
export function cueVector(c?: LiquidCue) {
  return c ? [cues.indexOf(c.kind), c.phase, c.strength, c.crown ?? 0] : [0, 0, 0, 0]
}
export const cueNames = cues.map((name, i) => '#define ' + name.toUpperCase() + ' ' + i).join('\n')
// Sample the same simulated tanks across the glass. Crop to preserve
// circular bubbles on shallow phone displays and keep the label area clear.
export function lightPanels(source: HTMLCanvasElement): LiquidPaint {
  return (g, w, h, panel, alpha = 0.72) => {
    const long = panel === 0 || panel === 4
    g.save()
    g.globalCompositeOperation = 'screen'
    g.globalAlpha *= alpha
    function crop(side: number, x: number, width: number, center: number) {
      const sw = Math.min(420, (452 * width) / h),
        sh = (sw * h) / width
      g.drawImage(
        source,
        long ? (side ? 420 : 420 - sw) : 420 * side + (420 - sw) / 2,
        (452 - sh) * center,
        sw,
        sh,
        x,
        0,
        width,
        h,
      )
    }
    if (long) {
      const span = w * 0.31
      for (const side of [0, 1]) {
        const x = side ? w - span : 0
        const center = panel === 0 ? 0.34 : 0.69
        crop(side, x, span, center)
      }
    } else if (panel === 2) {
      crop(0, 0, w / 2, 0.5)
      crop(1, w / 2, w / 2, 0.5)
    } else if (w > h) {
      const right = panel === 3
      g.translate(right ? 0 : w, right ? h : 0)
      g.rotate(right ? -Math.PI / 2 : Math.PI / 2)
      const sw = (452 * h) / w
      g.drawImage(source, (right ? 420 : 0) + (420 - sw) / 2, 0, sw, 452, 0, 0, h, w)
    } else crop(panel === 3 ? 1 : 0, 0, w, 0.5)
    g.restore()
  }
}

export type LiquidPaint = (g: Brush, w: number, h: number, panel: number, alpha?: number) => void
