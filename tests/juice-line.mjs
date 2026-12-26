import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'

const { module: { createGame, regularCollection, spin } } = await runnerImport('./src/engine/game.ts')
const server = process.argv[2] ? null : await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  for (const [width, height] of [[1280, 800], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 500 })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    const g = createGame(20)
    g.sound = false
    await page.addInitScript(game => {
      if (!localStorage.getItem('juice-rush.v1')) localStorage.setItem('juice-rush.v1', JSON.stringify(game))
    }, g)
    await page.goto(process.argv[2] || server.resolvedUrls.local[0])
    await page.waitForSelector('#spin:enabled')
    const mark = page.locator('.line.juice-line')
    assert.equal(await mark.getAttribute('data-line'), '2')
    const toggle = button => width < 500 ? button.tap() : button.click()
    await toggle(mark)
    const zigzag = page.locator('.line').nth(3)
    await toggle(zigzag)
    assert.equal(await mark.getAttribute('aria-pressed'), 'false')
    assert.match(await page.innerText('#cost h3'), /if selected/i)
    await toggle(zigzag)
    await toggle(mark)
    await page.reload()
    await page.waitForSelector('#spin:enabled')
    assert.equal(await mark.getAttribute('data-line'), '2')
    assert.equal(await mark.getAttribute('aria-pressed'), 'true')
    assert.deepEqual(await page.locator('#cost>div span').allTextContents(), regularCollection(g).map(n => '+' + n))
    await toggle(page.locator('#spin'))
    const result = spin(g)
    assert.equal(result.juiceHits[0].paid, 12)
    await page.waitForSelector('#popups span:has-text("LEMON JUICE!")')
    await page.waitForSelector('#spin:enabled')
    assert.equal(await page.textContent('#level-score'), '12')
    assert.equal(await page.textContent('.tank strong'), String(g.juice[0]))
    assert.match(await page.textContent('#spin-result'), /Bottom Juice Line \+12 Lemon juice/)
    await toggle(page.locator('#last'))
    assert.match(await page.textContent('.details'), /12 gross\s+= 12 Lemon juice/)
    await page.reload()
    await page.waitForSelector('#spin:enabled')
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1'))), g)
    // Four Grapes on the Juice Line outrank three Lemons paying coins.
    const mixed = createGame(168)
    mixed.sound = false
    await page.evaluate(game => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), mixed)
    await page.reload()
    await page.waitForSelector('#spin:enabled')
    await page.evaluate(() => {
      const main = document.querySelector('main')
      const draw = CanvasRenderingContext2D.prototype.fillText
      window.captions = new Set()
      CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
        if (/IN A ROW|JUICE|COINS/.test(text)) window.captions.add(main.dataset.show + ' ' + text)
        return draw.call(this, text, ...args)
      }
    })
    await toggle(page.locator('#spin'))
    spin(mixed)
    await page.waitForSelector('#popups span:not(.quick-award):has-text("+108 GRAPE JUICE!")')
    await page.screenshot({path: '.artifacts/juice-lead-' + width + '.png'})
    await page.waitForSelector('#popups span.quick-award:has-text("+12 COINS!")')
    const captions = await page.evaluate(() => [...window.captions])
    assert(captions.includes('spin 3 IN A ROW'), captions)
    assert(captions.includes('spin 4 IN A ROW'), captions)
    assert(captions.includes('jackpot +108 JUICE'), captions)
    assert(!captions.some(c => c.endsWith('108 COINS')), captions)
    await page.waitForSelector('#spin:enabled')
    assert.equal(await page.textContent('#level-score'), '12')
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1'))), mixed)
    assert.deepEqual(errors, [])
    console.log('Juice Line selection, animation, score, tank, receipt and reload passed at', width)
    await page.close()
  }
} finally {
  await browser.close()
  await server?.close()
}
