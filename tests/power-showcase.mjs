import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'

const { module: { createGame, hold, spin } } = await runnerImport('./src/engine/game.ts')
// Orange feeds a locked Kiwi, then both Zest and Royal Fortune on a Wild diagonal.
const game = createGame(12)
game.lines = [3, 0, 2]
const front = [[3,1,4],[2,4,5],[2,5,0],[1,3,4],[0,4,5],[5,2,1],[3,1,0]]
game.wheels.forEach((w, i) => {
  w.strip.splice(0, 3, ...front[i])
  hold(game, i)
})
for (const [i, row, tier] of [[1,0,4],[2,1,5],[3,0,5],[3,1,2],[4,0,4],[4,1,4]])
  game.wheels[i].tiers[row] = tier

const url = process.env.SHOWCASE_URL
const server = url ? null : await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const mobile = !!process.env.MOBILE
const viewport = mobile ? { width: 390, height: 844 } : { width: 1120, height: 700 }
const context = await browser.newContext({ viewport, recordVideo: { dir: '.artifacts', size: viewport } })
const page = await context.newPage()
const errors = []
page.on('pageerror', e => errors.push(String(e)))
try {
  await page.addInitScript(saved => localStorage.setItem('juice-rush.v1', JSON.stringify(saved)), game)
  await page.goto(url || server.resolvedUrls.local[0])
  await page.waitForSelector('#spin:enabled')
  await page.evaluate(() => {
    window.powers = []
    window.activationNodes = []
    new MutationObserver(records => {
      for (const record of records) {
        for (const el of record.addedNodes) {
          if (el.matches('.signature')) window.powers.push([el.dataset.powerFx, el.ariaLabel, Math.round(performance.now())])
          // Small crowns also appear on idle Blueberries after play resumes.
          if (document.querySelector('#spin.busy')) window.activationNodes.push(el)
        }
      }
    }).observe(document.querySelector('#popups'), { childList: true })
  })
  console.log('Board', await page.locator('#board').boundingBox())
  await page.click('#spin')
  const result = spin(game)
  await page.waitForSelector('#spin:not(.busy)')
  const powers = await page.evaluate(() => window.powers)
  console.log(powers)
  assert.deepEqual(errors, [])
  assert.deepEqual(powers.map(([f]) => Number(f)), [1, 4, 2, 3, 1, 0, 5])
  assert.equal(powers.at(-1)[1], '×8.5 Royal')
  assert.equal(result.hits[0].paid, 642)
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1'))), game)
  assert.equal(await page.evaluate(() => window.activationNodes.some(el => el.isConnected)), false)
} finally {
  await context.close()
  await page.video().saveAs('.artifacts/six' + (mobile ? '-mobile' : '') + '.webm')
  await page.video().delete()
  await browser.close()
  await server?.close()
}
