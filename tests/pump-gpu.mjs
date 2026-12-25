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
    if (mode === 'light') await page.click('#skip')
    await page.waitForSelector('#spin:enabled')
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1'))), expected)
    assert.deepEqual(errors, [])
    console.log(mode, 'PUMP deck coverage and final game state verified')
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
