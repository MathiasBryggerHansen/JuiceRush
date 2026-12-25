import { expect, it } from 'vitest'
import { LiquidQuality } from './liquidQuality'
function run(q: LiquidQuality, ms: number, frames: number) {
  for (let i = 0; i < frames; i++) q.sample(ms)
}
it('backs off on sustained load and retries once between spins', () => {
  const q = new LiquidQuality(true)
  run(q, 25, 20)
  expect(q.mode).toBe('rich')
  run(q, 25, 20)
  expect(q.mode).toBe('light')
  run(q, 16, 260)
  expect(q.mode).toBe('light')
  q.begin()
  expect(q.mode).toBe('rich')
  run(q, 50, 10)
  run(q, 16, 300)
  q.begin()
  expect(q.mode).toBe('light')
})
it('avoids mode changes after tab pauses and respects missing hardware', () => {
  const q = new LiquidQuality(true)
  run(q, 16, 50)
  run(q, 1500, 3)
  expect(q.mode).toBe('rich')
  q.fallback()
  run(q, 16, 400)
  q.begin()
  expect(q.mode).toBe('light')
  expect(new LiquidQuality(false, 'rich').mode).toBe('light')
  expect(new LiquidQuality(true, 'light').mode).toBe('light')
})
