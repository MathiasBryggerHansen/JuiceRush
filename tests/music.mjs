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
        if (firstInput === 'keyboard') await page.emulateMedia({ reducedMotion: 'reduce' })
        page.setDefaultTimeout(12000)
        await page.addInitScript(() => {
          // Meter the melody and waiting loop separately from the voice and clicks.
          const start = AudioBufferSourceNode.prototype.start
          window.openings = 0
          window.voices = 0
          window.peak = 0
          window.loopPeak = 0
          AudioBufferSourceNode.prototype.start = function (...args) {
            if (Math.abs(this.buffer?.duration - 2.256) < 0.001) {
              window.voices++
              this.addEventListener('ended', () => { window.spoken = this.context.currentTime - args[0] })
            }
            const opening = Math.abs(this.buffer?.duration - 16.205) < 0.06
            if (opening) {
              window.openings++
              window.melody = this
              window.began = args[0]
              this.addEventListener('ended', () => { window.elapsed = this.context.currentTime - args[0] })
              console.log('Opening scheduled', this.context.state)
            }
            if (opening || (this.loop && Math.abs(this.buffer.duration - 14.383) < 0.001)) {
              const peak = opening ? 'peak' : 'loopPeak'
              if (!opening) window.loopOffset = args[1]
              const meter = this.context.createAnalyser()
              this.connect(meter)
              const samples = new Float32Array(meter.fftSize)
              const timer = setInterval(() => {
                meter.getFloatTimeDomainData(samples)
                window[peak] = Math.max(window[peak], ...samples)
                if (window[peak] > 0.01) {
                  if (opening) console.log('Opening playing')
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
        if (firstInput === 'keyboard') {
          // With reduced motion a restart is possible while the title is still speaking.
          await page.waitForFunction(() => window.voices === 1)
          await page.click('#restart')
          await page.click('#confirm')
          await page.waitForFunction(() => window.spoken !== undefined)
          assert(await page.evaluate(() => window.spoken >= 2.246))
          assert.deepEqual(await page.evaluate(() => [window.openings, window.voices]), [1, 1])
        }
        if (autoplay) {
          // A spin crossing the end of the melody must leave its handoff intact.
          await page.waitForFunction(() => window.melody.context.currentTime - window.began > 13, null, { timeout: 16000 })
          await page.click('#spin')
          await page.click('#skip')
          await page.waitForFunction(() => window.elapsed && window.loopPeak > 0.01)
          assert(await page.evaluate(() => window.elapsed >= window.melody.buffer.duration - 0.01))
        }
        if (firstInput === 'speaker' || firstInput === 'tap' || autoplay) {
          if (firstInput === 'speaker') await page.locator('#sound').tap()
          await page.reload()
          await page.waitForSelector('main:not([inert])')
          if (!autoplay) await page.touchscreen.tap(2, 2)
          if (firstInput === 'speaker') {
            assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false')
            assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')).sound), false)
            assert.equal(await page.evaluate(() => window.loopPeak), 0)
            await page.locator('#sound').tap()
          }
          await page.waitForFunction(() => window.loopPeak > 0.01)
          assert.deepEqual(await page.evaluate(() => [window.openings, window.voices]), [0, 0])
          const offset = await page.evaluate(() => window.loopOffset)
          // The loop fades in 0.92 seconds before the melody ends. Other
          // cases reload before that handoff and should start at zero.
          if (autoplay) assert(offset >= 0.9 && offset < 14.383)
          else assert.equal(offset, 0)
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
