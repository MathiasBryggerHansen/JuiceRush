// Run after npm run build on a machine with hardware WebGL 2.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'

const {
  module: { createGame, spin },
} = await runnerImport('./src/engine/game.ts')
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({
  args: ['--enable-webgl', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])],
})
try {
  for (const [mode, seed] of [
    ['auto', 8],
    ['light', 1],
    ['ultra', 8],
  ]) {
    const game = createGame(6513)
    spin(game)
    game.rng = seed
    const expected = structuredClone(game)
    const bet = spin(expected, 80).gamble
    assert.equal(bet.won, seed === 8)
    const page = await browser.newPage({ viewport: { width: 1862, height: 846 }, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript((game) => {
      localStorage.setItem('juice-rush.v1', JSON.stringify(game))
      localStorage.setItem('juice-rush.guide', JSON.stringify({ enabled: false, learned: [] }))
      const fill = CanvasRenderingContext2D.prototype.fillText
      window.observed = { counts: [], frames: [], modes: [] }
      CanvasRenderingContext2D.prototype.fillText = function (text, ...params) {
        if (this.canvas.matches('.screen-cue') && /^\d+ \/ \d+$/.test(text)) {
          const count = text.replaceAll(' ', '')
          if (!observed.counts.includes(count)) observed.counts.push(count)
        }
        return fill.call(this, text, ...params)
      }
      requestAnimationFrame(function tick(t) {
        const mode = document.querySelector('main')?.dataset.legendaryQuality
        if (mode) {
          observed.frames.push(t)
          if (!observed.modes.includes(mode)) observed.modes.push(mode)
        }
        requestAnimationFrame(tick)
      })
    }, game)
    await page.goto(server.resolvedUrls.local[0] + '?liquid=' + mode)
    await page.waitForSelector('#accept:enabled')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.click('#accept')
    await page.click('#spin')
    await page.waitForSelector('main[data-legendary-quality]', { timeout: 5000 })
    assert.equal(await page.locator('#gauges').isVisible(), false)
    if (mode === 'ultra') await page.click('#skip')
    else if (bet.won) {
      await page.waitForFunction(() => observed.counts.includes('4/5'))
      assert.equal(await page.locator('#win-payout').isVisible(), false)
      await page.waitForSelector('main[data-victory=legendary]')
      await page.waitForSelector('#win-payout[data-tier]')
      assert.equal(await page.locator('#win-payout').getAttribute('data-tier'), '+1 TIER')
      assert.match(await page.locator('#win-payout').innerText(), /108/)
      await page.waitForFunction(() => {
        const payout = Number(document.querySelector('#win-payout').style.opacity)
        const glass = Number(document.querySelector('.screen-cue').style.opacity)
        return payout > 0.1 && payout < 0.9 && glass > 0 && glass < 1
      })
      await page.waitForFunction(() => {
        const title = Number(getComputedStyle(document.querySelector('#win-art')).opacity)
        return title > 0 && title < 1
      })
    }
    await page.waitForSelector('#spin:enabled', { timeout: 18000 })
    const { counts, frames, modes } = await page.evaluate(() => observed)
    assert(modes.length && (mode === 'auto' || modes.every((m) => m === mode)))
    if (mode !== 'ultra') {
      assert(counts.includes('3/3'))
      assert.equal(counts.includes('5/5'), bet.won)
      assert(counts.includes(bet.collected[bet.other] + '/5'))
    }
    assert.equal(await page.locator('main[data-legendary-quality], #win-payout[data-tier]').count(), 0)
    assert.equal(await page.locator('#win-payout').evaluate(el => el.style.opacity), '')
    assert.equal(await page.locator('.title-art').evaluate(el => el.style.getPropertyValue('--win-mix')), '')
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1'))), expected)
    assert.deepEqual(errors, [])
    console.log(
      mode,
      modes,
      counts,
      'fps',
      Math.round(((frames.length - 1) * 1000) / (frames.at(-1) - frames[0])),
    )
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
