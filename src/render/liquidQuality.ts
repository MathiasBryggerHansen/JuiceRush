export type LiquidMode = 'ultra' | 'high' | 'light'
const levels: LiquidMode[] = ['light', 'high', 'ultra']

export function requestedLiquid(): LiquidMode | undefined {
  const name = new URLSearchParams(location.search).get('liquid')
  if (name === 'rich') return 'ultra'
  if (name === 'light' || name === 'high' || name === 'ultra') return name
}

// Sample only active frames. Reduce cost during sustained load, but only
// retry a higher level between sequences, after four seconds of headroom.
export class LiquidQuality {
  mode: LiquidMode
  private frames = 0
  private elapsed = 0
  private slow = 0
  private fast = 0
  private retries = 0

  constructor(
    private capable: boolean,
    private forced?: LiquidMode,
  ) {
    this.mode = capable ? (forced ?? 'ultra') : 'light'
  }
  begin() {
    this.frames = this.elapsed = this.slow = 0
    if (this.capable && !this.forced && this.mode !== 'ultra' && this.fast >= 8 && this.retries < 2) {
      this.mode = levels[levels.indexOf(this.mode) + 1]
      this.retries++
      this.fast = 0
    }
  }
  sample(ms: number) {
    if (!this.capable || this.forced || ms <= 0 || ms > 250) return
    this.frames++
    this.elapsed += ms
    if (this.elapsed < 500) return
    const fps = (this.frames * 1000) / this.elapsed
    this.frames = this.elapsed = 0
    this.slow = fps < 48 ? this.slow + 1 : 0
    this.fast = fps >= 56 ? this.fast + 1 : 0
    if (this.mode !== 'light' && (this.slow >= 2 || fps < 32)) {
      this.mode = this.mode === 'ultra' && fps >= 25 ? 'high' : 'light'
      this.slow = 0
    }
  }
  fallback() {
    this.mode = 'light'
    this.capable = false
  }
}
