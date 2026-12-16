import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
try {
  for (const autoplay of [false, true]) {
    // The headless shell permits audio even under the restrictive policy.
    const policy = autoplay ? 'no-user-gesture-required' : 'document-user-activation-required'
    const browser = await chromium.launch({
      channel: 'chromium',
      args: ['--enable-unsafe-swiftshader', '--autoplay-policy=' + policy],
    })
    try {
      for (const firstInput of autoplay ? ['none'] : ['tap', 'speaker', 'keyboard', 'mouse']) {
        const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } })
        page.setDefaultTimeout(12000)
        await page.addInitScript(() => {
          // Meter the opening track itself, excluding the title voice and UI clicks.
          const start = AudioBufferSourceNode.prototype.start
          window.openings = 0
          window.peak = 0
          AudioBufferSourceNode.prototype.start = function (...args) {
            if (Math.abs(this.buffer?.duration - 16.205) < 0.06) {
              window.openings++
              console.log('Opening scheduled', this.context.state)
              const meter = this.context.createAnalyser()
              this.connect(meter)
              const samples = new Float32Array(meter.fftSize)
              const timer = setInterval(() => {
                meter.getFloatTimeDomainData(samples)
                window.peak = Math.max(window.peak, ...samples)
                if (window.peak > 0.01) {
                  console.log('Opening playing')
                  clearInterval(timer)
                }
              }, 30)
            }
            return start.apply(this, args)
          }
        })
        // Evaluating JS before the first input can grant user activation in Chromium.
        const scheduled = page.waitForEvent('console', (m) => m.text().startsWith('Opening scheduled'))
        const playing = page.waitForEvent('console', (m) => m.text() === 'Opening playing')
        await page.goto(server.resolvedUrls.local[0])
        const status = (await scheduled).text()
        if (!autoplay) {
          assert.equal(status, 'Opening scheduled suspended')
          if (firstInput === 'tap') await page.touchscreen.tap(2, 2)
          if (firstInput === 'speaker') await page.locator('#sound').tap()
          if (firstInput === 'keyboard') await page.keyboard.press('a')
          if (firstInput === 'mouse') await page.mouse.click(2, 2)
        }
        await playing
        await page.waitForSelector('#sound[aria-pressed="true"]')
        assert.equal(await page.evaluate(() => window.openings), 1)
        if (firstInput === 'speaker') {
          await page.locator('#sound').tap()
          await page.reload()
          await page.waitForSelector('main:not([inert])')
          await page.touchscreen.tap(2, 2)
          assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false')
          assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')).sound), false)
          assert.equal(await page.evaluate(() => window.peak), 0)
          await page.locator('#sound').tap()
          await page.waitForFunction(() => window.peak > 0.01)
        }
        console.log('Opening music passed with first input:', firstInput)
        await page.close()
      }
    } finally {
      await browser.close()
    }
  }
} finally {
  await server.close()
}
