import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'

const {
  module: { createGame, spin },
} = await runnerImport('./src/engine/game.ts')
const game = createGame(37539)
game.lines = [0, 1, 2]
game.sound = false
const expected = structuredClone(game)
const [win] = spin(expected).hits
assert.deepEqual([win.line, win.start, win.length, win.paid], [2, 2, 5, 168])
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 3830, height: 1718 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript((game) => {
    localStorage.setItem('juice-rush.v1', JSON.stringify(game))
    localStorage.setItem('juice-rush.guide', JSON.stringify({ enabled: false, learned: [] }))
    // Sample the frame before browser compositing discards its framebuffer.
    window.waterFrames = []
    // Sample the surface once, before the bubble and spray passes.
    const draw = WebGL2RenderingContext.prototype.drawArrays
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      draw.apply(this, args)
      if (!this.canvas.classList?.contains('deck-water')) return
      const w = this.drawingBufferWidth,
        h = this.drawingBufferHeight
      const data = new Uint8Array(w * 4)
      this.readPixels(0, Math.floor(0.12 * h), w, 1, this.RGBA, this.UNSIGNED_BYTE, data)
      const sample = (f) => {
        let r = 0,
          b = 0
        for (let x = Math.floor(w * f); x < w * (f + 0.15); x++) {
          r += data[x * 4]
          b += data[x * 4 + 2]
        }
        return Math.round((r - b) / (w * 0.15))
      }
      const left = sample(0.04), right = sample(0.79)
      this.readPixels(0, Math.floor(.56 * h), w, 1, this.RGBA, this.UNSIGNED_BYTE, data)
      let gold = 0
      for (let x = Math.floor(.77 * w); x < .84 * w; x++)
        if (data[x*4] > 220 && data[x*4+1] > 85 && data[x*4+2] < 95) gold++
      const filled = data[4 * Math.floor(.1 * w) + 3] > 240
      window.waterFrames.push({ w, h, left, right, gold, filled, error: this.getError() })
    }
  }, game)
  await page.goto(server.resolvedUrls.local[0] + '?liquid=light')
  await page.waitForSelector('#spin:enabled')
  await page.waitForFunction(() => waterFrames.some((f) => f.w > 3700))
  const idle = await page.evaluate(() => waterFrames.at(-1))
  assert(idle.left < 0 && idle.right > 0 && idle.gold > 4 && !idle.filled, JSON.stringify(idle))
  const deck = page.locator('#controls .deck-water')
  assert(await deck.isVisible())
  assert(await deck.evaluate((el) => el.getContext('webgl2') instanceof WebGL2RenderingContext))
  await page.waitForTimeout(300)
  const count = await page.evaluate(() => waterFrames.length)
  await page.waitForTimeout(280)
  assert.equal(await page.evaluate(() => waterFrames.length), count, 'Reduced motion must settle')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.click('#spin')
  await page.waitForSelector('main[data-liquid=light]')
  await page.waitForFunction(() => waterFrames.filter((f) => f.w === 1920).length >= 5)
  await page.waitForFunction(() => waterFrames.some(f => f.w === 1920 && f.filled && f.gold > 4))
  const frames = await page.evaluate(() => waterFrames.filter((f) => f.w === 1920))
  // Cyan can cross the right side as the two currents mix around SPIN.
  assert(frames.every((f) => f.error === 0 && f.gold > 4), JSON.stringify(frames))
  assert(new Set(frames.map((f) => f.left + ',' + f.right)).size >= 3, 'Static waterline')
  await page.click('#skip')
  await page.waitForSelector('#spin:enabled')
  await page.waitForFunction(() => !document.querySelector('.deck-water.whirling') && !waterFrames.at(-1).filled)
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1'))), expected)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => waterFrames.at(-1).w < 390)
  const fits = await deck.evaluate((canvas) => {
    const box = canvas.getBoundingClientRect()
    const parent = canvas.parentElement.getBoundingClientRect()
    return Math.abs(box.width - parent.width) < 1 && Math.abs(box.bottom - parent.bottom) < 1
  })
  assert(fits)
  await deck.evaluate((el) => {
    window.lose = el.getContext('webgl2').getExtension('WEBGL_lose_context')
    lose.loseContext()
  })
  await deck.waitFor({ state: 'hidden' })
  assert(await page.locator('#controls .resting-glass').isVisible())
  await page.waitForTimeout(250)
  await page.evaluate(() => {
    waterFrames.length = 0
    lose.restoreContext()
  })
  await page.waitForFunction(() => waterFrames.length >= 3)
  assert(await deck.isVisible())
  assert(await page.evaluate(() => waterFrames.every((f) => f.error === 0)))
  assert.deepEqual(errors, [])
  console.log('Passed WebGL 2 pixels, reduced motion, light mode, saved outcome, rotation and context restoration.')
} finally {
  await browser.close()
  await server.close()
}
