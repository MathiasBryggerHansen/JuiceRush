import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const {
  module: { createGame, spin },
} = await runnerImport('./src/engine/game.ts')
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  for (const f of [2, 5, 0, 1, 3, 4]) {
    const game = createGame(f === 5 ? 2 : 1)
    game.juice[f] = 6554
    game.coins = 1080
    game.sound = false
    assert(spin(game).offer.overflow)
    const final = structuredClone(game)
    const bet = spin(final).gamble
    assert(!bet.won && bet.fruit === f)
    const phone = f === 5 || f === 4
    const page = await browser.newPage({
      viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 660 },
      deviceScaleFactor: phone ? 2 : 1,
      reducedMotion: 'reduce',
    })
    page.on('pageerror', (e) => {
      errors.push(String(e))
      console.log(e)
    })
    page.on('console', (m) => {
      if (m.type() === 'error' || /INVALID|static Overflow|GLSL/.test(m.text())) {
        errors.push(m.text())
        console.log(m.text().slice(0, 350))
      }
    })
    await page.addInitScript((game) => {
      localStorage.setItem('juice-rush.v1', JSON.stringify(game))
      localStorage.setItem('juice-rush.guide', JSON.stringify({ enabled: false, learned: [] }))
    }, game)
    const base = Date.now()
    await page.clock.install({ time: base })
    await page.goto(server.resolvedUrls.local[0] + '?liquid=light')
    await page.waitForSelector('main.overflow-mode #spin:enabled')
    await page.evaluate(() => document.fonts.ready)
    await page.clock.pauseAt(new Date(base + 120000))
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const shot = async (n) =>
      page.screenshot({ path: '.artifacts/drain-' + f + '-' + n + '.jpg', type: 'jpeg', quality: 94 })
    await page.evaluate(() => document.querySelector('#spin').click())
    for (let i = 0; i < 100; i++) {
      await page.clock.fastForward(160)
      if (await page.locator('main[data-show="drain"]').count()) break
    }
    assert.equal(await page.locator('main[data-show="drain"]').count(), 1)
    assert.deepEqual(errors, [])
    assert.equal(await page.locator('.overflow-drain:visible').count(), 2)
    const advance = async (n) => {
      while (n > 0) {
        await page.clock.fastForward(Math.min(180, n))
        n -= 180
      }
    }
    await advance(650)
    // Sample the rendered frame rather than the shader uniforms. Saturated
    // pixels in the middle of the reel pane should follow the actual stake.
    const pixels = async (selector, y0, y1) => {
      const jpg = await shot(selector === '#machine' ? 'color' : 'flow')
      return page.evaluate(
        async ({ data, selector, y0, y1 }) => {
          const image = new Image()
          image.src = 'data:image/jpeg;base64,' + data
          await image.decode()
          const box = document.querySelector(selector).getBoundingClientRect()
          const c = document.createElement('canvas')
          const ctx = c.getContext('2d')
          const scale = image.width / innerWidth
          ctx.drawImage(
            image,
            (box.left + box.width * 0.15) * scale,
            (box.top + box.height * y0) * scale,
            box.width * 0.7 * scale,
            box.height * (y1 - y0) * scale,
            0,
            0,
            100,
            60,
          )
          const raw = ctx.getImageData(0, 0, 100, 60).data
          let r = 0,
            g = 0,
            b = 0
          for (let i = 0; i < raw.length; i += 4) {
            r += raw[i]
            g += raw[i + 1]
            b += raw[i + 2]
          }
          const peak = Math.max(r, g, b)
          return [r / peak, g / peak, b / peak]
        },
        { selector, y0, y1, data: jpg.toString('base64') },
      )
    }
    const [r, g, b] = await pixels('#machine', 0.38, 0.8)
    const hues = [
      r > 0.81 && g > 0.76 && b < 0.48,
      r === 1 && g < 0.67 && b < 0.45,
      b === 1 && r > g,
      r === 1 && b > g,
      g === 1 && r < 0.69,
      b === 1 && g > r,
    ]
    assert(hues[f], 'Incorrect juice color for ' + f + ' ' + [r, g, b])
    await advance(1070)
    const [red, green, blue] = await pixels('#controls', 0.22, 0.84)
    assert(red === 1 && green > 0.49 && blue < 0.56, 'Expected gold pool for ' + f + ' ' + [red, green, blue])
    if (f === 2 || f === 5) {
      await advance(2300)
      await shot('tally')
      await advance(3400)
    } else {
      await page.evaluate(() => document.querySelector('#skip').click())
      await advance(500)
    }
    assert.equal(await page.locator('.overflow-drain:visible,main[data-show="drain"],#spin.busy').count(), 0)
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1'))), final)
    assert.deepEqual(errors, [])
    console.log('Passed fruit', f)
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
