// Limit the full-screen WebGL buffer on large high-density displays.
export function stageResolution(width: number, height: number, density: number) {
  return Math.min(density, Math.max(1, Math.sqrt(4_000_000 / (width * height))))
}

// Keep separate histories for idle and animation so an expensive spin
// doesn't reduce the detail of the stopped reels.
export class AdaptiveResolution {
  private elapsed = 0
  private frames = 0
  private healthy = 0
  private reduction = 0

  constructor(readonly fps: number) {}

  private maxReduction(max: number) {
    // A browser frame cap can persist regardless of GPU load. Limit upscaling
    // to 1.5x relative to the starting buffer (a 3x phone can fall to 2x).
    return Math.max(0, Math.min(max / 3, max - 1))
  }

  resolution(max: number) {
    return max - Math.min(this.reduction, this.maxReduction(max))
  }

  sample(ms: number, max: number) {
    // Discard pauses such as switching tabs. Count actual rendered frames,
    // not Pixi's clamped animation time.
    if (ms <= 0 || ms > 250) return
    this.elapsed += ms
    this.frames++
    if (this.elapsed < 1000) return

    const fps = (1000 * this.frames) / this.elapsed
    this.frames = this.elapsed = 0
    this.healthy = fps >= this.fps * 0.93 ? this.healthy + 1 : 0
    if (fps < this.fps * 0.8) {
      this.reduction = Math.min(this.reduction + 0.5, this.maxReduction(max))
    } else if (this.healthy >= 6) {
      this.reduction = Math.max(0, this.reduction - 0.5)
      this.healthy = 0
    }
  }
}
