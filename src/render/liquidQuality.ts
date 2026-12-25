export type LiquidMode = 'rich' | 'light'

// Sample only frames that actually painted liquid. Long pauses and scene
// changes must not count as slow frames. Retry at the next spin boundary
// only after several seconds of continuous headroom on the lighter path.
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
    this.mode = capable && forced !== 'light' ? 'rich' : 'light'
  }
  begin() {
    this.frames = this.elapsed = this.slow = 0
    if (this.capable && !this.forced && this.mode === 'light' && this.fast >= 8 && this.retries === 0) {
      this.mode = 'rich'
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
    if (this.mode === 'rich') {
      this.slow = fps < 48 ? this.slow + 1 : 0
      if (this.slow >= 2 || fps < 32) this.mode = 'light'
    } else {
      this.fast = fps >= 56 ? this.fast + 1 : 0
    }
  }
  fallback() {
    this.mode = 'light'
    this.capable = false
  }
}
