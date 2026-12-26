// Real WebGL 2, isolated touch sessions. Pass a deployed URL to smoke-test a release.
import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright'
import { preview, runnerImport } from 'vite'

const { module: { createGame, juiceWheel } } = await runnerImport('./src/engine/game.ts')
const server = process.argv[2] ? null : await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ channel: 'chromium', args: process.platform === 'win32' ? ['--use-angle=d3d11'] : [] })
try {
  for (const [width, height, mode] of [[390, 844, 'auto'], [320, 568, 'light']]) {
    const game = createGame(52)
    game.sound = false
    game.juice = [130, 112, 123, 128, 124, 115]
    const expected = structuredClone(game)
    juiceWheel(expected, 2)
    const p = await browser.newPage({
      ...devices['Pixel 7'], viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: 'reduce',
    })
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', m => {
      if (/GL_INVALID|GL_OUT_OF|Using Canvas Pump|shader error/i.test(m.text())) errors.push(m.text())
    })
    await p.addInitScript(game => {
      localStorage.setItem('juice-rush.v1', JSON.stringify(game))
      localStorage.setItem('juice-rush.guide', JSON.stringify({ enabled: false, learned: [] }))
      const fill = CanvasRenderingContext2D.prototype.fillText
      CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
        if (this.canvas.matches('.screen-cue')) {
          if (/^[4-7]\d%$/.test(text)) window.pressure = true
          if (text === 'POWER UP!') window.powered = true
          if (text === 'TIER 2') window.tier = true
        }
        return fill.call(this, text, ...args)
      }
    }, game)
    const url = new URL(process.argv[2] || server.resolvedUrls.local[0])
    if (mode !== 'auto') url.searchParams.set('liquid', mode)
    await p.goto(url.href)
    await p.waitForSelector('#spin:enabled')
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    await p.tap('#juice')
    const reel = p.locator('.hold[data-i="2"]')
    await reel.tap()
    await reel.tap()
    await p.waitForSelector('main[data-pump-quality]', { timeout: 8000 })
    await p.waitForFunction(() => window.pressure, null, { timeout: 12000 })
    const quality = await p.locator('main').getAttribute('data-pump-quality')
    if (mode === 'light') assert.equal(quality, mode)
    assert.equal(await p.locator('#gauges').isVisible(), false)
    const coverage = await p.locator('.screen-cue:visible').evaluateAll(nodes => nodes.map(canvas => {
      const g = canvas.getContext('2d')
      return [0.08, 0.5, 0.92].map(x => g.getImageData(canvas.width * x, canvas.height / 2, 1, 1).data[3])
    }))
    assert.equal(coverage.length, 5)
    assert(coverage.flat().every(alpha => alpha > 245), JSON.stringify(coverage))
    const shot = part => p.screenshot({ path: '.artifacts/pump-' + width + '-' + part + '.png', scale: 'css' })
    await shot('rise')
    await p.waitForFunction(() => window.powered && window.tier, null, { timeout: 15000 })
    await shot('finish')
    if (mode === 'light') {
      await p.setViewportSize({ width: height, height: width })
      await p.waitForTimeout(300)
      await p.waitForSelector('main[data-pump-quality]')
      await p.tap('#skip')
    }
    await p.waitForSelector('#spin:enabled')
    assert.equal(await p.locator('[data-pump-quality]').count(), 0)
    assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1'))), expected)
    assert.deepEqual(errors, [])
    console.log(width, quality, 'five panes, pressure, tier, completion and save passed')
    await p.close()
  }
} finally {
  await browser.close()
  await server?.close()
}
