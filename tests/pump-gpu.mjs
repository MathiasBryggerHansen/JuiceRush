// Run after npm run build on a machine with hardware WebGL 2.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'

const {
  module: { createGame, juiceWheel },
} = await runnerImport('./src/engine/game.ts')
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({
  args: ['--enable-webgl', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])],
})
try {
  for (const mode of ['ultra', 'high', 'light']) {
    const game = createGame(52)
    game.juice = [130, 112, 123, 128, 124, 115]
    const expected = structuredClone(game)
    juiceWheel(expected, 2)
    const page = await browser.newPage({ viewport: { width: 1862, height: 846 }, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript((game) => {
      localStorage.setItem('juice-rush.v1', JSON.stringify(game))
      localStorage.setItem('juice-rush.guide', JSON.stringify({ enabled: false, learned: [] }))
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (when) {
        if (Math.abs(this.buffer.duration - 6.981) < 0.001) {
          window.bonus = this
          window.loops = []
          new MutationObserver(() => {
            if (!document.querySelector('main[data-pump-quality]')) window.cleared ??= this.context.currentTime
          }).observe(document.querySelector('main'), { attributes: true, attributeFilter: ['data-pump-quality'] })
        }
        if (window.bonus && this.loop) window.loops.push(when)
        return start.apply(this, arguments)
      }
      const fill = CanvasRenderingContext2D.prototype.fillText
      CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
        // A stale 300x150 WebGL viewport left the edges transparent under the pressure gauge.
        if (/^4\d%$/.test(text) && !window.coverage && this.canvas.matches('.screen-cue')) {
          const { width, height } = this.canvas
          window.coverage = [0.08, 0.5, 0.92].map((x) => {
            const rgba = this.getImageData(Math.floor(width * x), Math.floor(height / 2), 1, 1).data
            return [...rgba]
          })
        }
        return fill.call(this, text, ...args)
      }
    }, game)
    await page.goto(server.resolvedUrls.local[0] + '?liquid=' + mode)
    await page.waitForSelector('#spin:enabled')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.click('#juice')
    const reel = page.locator('.hold[data-i="2"]')
    await reel.click()
    await reel.click()
    await page.waitForSelector('main[data-pump-quality=' + mode + ']', { timeout: 5000 })
    await page.waitForFunction(() => window.coverage, null, { timeout: 6000 })
    const samples = await page.evaluate(() => window.coverage)
    assert(
      samples.every(([r, g, b, a]) => a > 250 && r + g + b > 5),
      JSON.stringify(samples),
    )
    assert.equal(await page.locator('#gauges').isVisible(), false)
    await page.waitForFunction(() => window.bonus)
    if (mode === 'light') await page.click('#skip')
    await page.waitForSelector('#spin:enabled')
    const { loops, cleared } = await page.evaluate(() => ({ loops: window.loops, cleared: window.cleared }))
    if (mode === 'light') {
      assert(cleared < loops[0] && loops.length === 2, 'Skip should replace the queued loop immediately')
    } else {
      assert.equal(loops.length, 1, 'Pump should keep the scheduled return to waiting music')
      assert(Math.abs(cleared - loops[0]) < 0.2, 'Pump should clear on the music handoff')
    }
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1'))), expected)
    assert.deepEqual(errors, [])
    console.log(mode, 'PUMP deck coverage and final game state verified')
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
