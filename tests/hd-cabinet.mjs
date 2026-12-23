import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const {
  module: { createGame, spin },
} = await runnerImport('./src/engine/game.ts')
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({
  reducedMotion: 'reduce',
  isMobile: true,
  hasTouch: true,
  viewport: { width: 390, height: 844 },
})
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e)
})
page.setDefaultTimeout(10500)
const ready = () => page.waitForSelector('#spin:enabled')
const shot = async (n) => page.screenshot({ path: '.artifacts/hd-live-' + n + '.png' })
const load = async (g) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate((g) => localStorage.setItem('juice-rush.v1', JSON.stringify(g)), g)
  await page.reload()
  await ready()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
}
const tap = (q) => page.locator(q).first().tap()
const skip = async () => {
  if (await page.locator('#skip').isVisible()) await tap('#skip')
  await page.waitForSelector('main:not([data-show])')
  await page.waitForSelector('.screen-cue:visible', { state: 'hidden' })
}
async function check(mode) {
  await page.waitForSelector('main[data-show="' + mode + '"]')
  await page.waitForTimeout(mode === 'pump' ? 530 : 1380)
  assert.equal(await page.locator('.screen-cue:visible').count(), 5)
  await shot(mode)
  for (const [width, height] of [
    [1280, 800],
    [844, 390],
    [384, 658],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(140)
    const fit = await page.evaluate(() => {
      const box = (q) => document.querySelector(q).getBoundingClientRect()
      const frame = box('#machine')
      const top = box('.reel-rail.upper')
      const bottom = box('.reel-rail.lower')
      if (
        top.y < frame.y ||
        top.bottom > box('#board').y ||
        bottom.y < box('#holds').bottom ||
        bottom.bottom > frame.bottom ||
        top.height < 3 ||
        bottom.height < 3
      )
        return false
      const buttons = [box('#spin'), box('#juice')]
      const logo = box('.logo')
      if (logo.width && Math.abs(logo.x + logo.width / 2 - innerWidth / 2) > 1) return false
      return (
        buttons[0].bottom <= innerHeight + 1 &&
        Math.abs(buttons[0].width - buttons[1].width) < 1 &&
        Math.abs(buttons[0].height - buttons[1].height) < 1 &&
        Array.from(document.querySelectorAll('.screen-cue')).every((c) => {
          const b = c.getBoundingClientRect()
          return b.x >= 0 && b.y >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1
        })
      )
    })
    assert(fit)
    if (width === 1280) await shot(mode + '-desktop')
  }
}
try {
  await mkdir('.artifacts', { recursive: true })
  await page.goto(process.argv[2] || server.resolvedUrls.local[0])
  await ready()
  await page.evaluate(() =>
    localStorage.setItem('juice-rush.guide', JSON.stringify({ enabled: false, learned: [] })),
  )
  for (const [seed, n, mode, roll] of [
    [121, 7, 'royal', 94],
    [52, 1, 'legendary', 19],
    [121, 7, 'royal', 0],
  ]) {
    const g = createGame(seed)
    for (let j = 0; j < n; j++) spin(g)
    if (roll) g.rng = roll
    const wager = g.last.offer.royal ? 50 : 80
    await load(g)
    await shot(mode + '-offer')
    await tap('#accept')
    await shot(mode + '-stake')
    await tap('#spin')
    const result = spin(g, wager)
    assert(result.gamble)
    await check(mode)
    await page.waitForFunction(() => document.querySelector('#odds').textContent !== 'Rolling…')
    assert.equal(result.gamble.won, !!roll)
    await page.waitForTimeout(260)
    await shot(mode + (roll ? '-win' : '-miss'))
    await skip()
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1'))), g)
    console.log(mode, 'passed', result.gamble.won ? 'win' : 'miss')
  }
  const g = createGame(52)
  await load(g)
  await tap('#juice')
  await tap('.hold')
  await tap('.hold')
  await check('pump')
  await skip()
  await load(g)
  await tap('#spin')
  await check('spin')
  await skip()
  assert.deepEqual(errors, [])
  console.log('Pump, spin, rotation, touch, cleanup and save checks passed.')
} finally {
  await browser.close()
  await server.close()
}
