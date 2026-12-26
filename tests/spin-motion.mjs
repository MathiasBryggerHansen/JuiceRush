import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'

const {
  module: { createRun, spin },
} = await runnerImport('./src/engine/game.ts')
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({
  viewport: { width: 384, height: 658 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce',
})
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url())
})
const ready = () => page.waitForSelector('#spin:enabled')
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')))
const shot = (name) => page.screenshot({ path: '.artifacts/spin-' + name + '.png' })
try {
  await mkdir('.artifacts', { recursive: true })
  await page.goto(process.argv[2] || server.resolvedUrls.local[0])
  await ready()
  const run = createRun(1)
  run.sound = false
  await page.evaluate((g) => localStorage.setItem('juice-rush.v1', JSON.stringify(g)), run)
  await page.reload()
  await ready()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const variants = new Set()
  for (let turn = 0; turn < 6; turn++) {
    await page.tap('#spin')
    const main = await page.waitForSelector('main[data-show="spin"][data-motion]')
    const name = await main.getAttribute('data-motion')
    assert(!variants.has(name), 'Repeated ' + name)
    variants.add(name)
    await page.waitForTimeout(720)
    assert.equal(await page.locator('.screen-cue:visible').count(), 5)
    await shot('phone-' + name)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.waitForTimeout(165)
    assert.equal(await main.getAttribute('data-motion'), name)
    await shot('pc-' + name)
    // A short spin can finish between checking visibility and sending the tap.
    if (await page.isVisible('#skip')) {
      try {
        await page.tap('#skip', { timeout: 1500 })
      } catch (error) {
        if (error.name !== 'TimeoutError' || !(await page.isEnabled('#spin'))) throw error
      }
    }
    await ready()
    assert(spin(run))
    assert.deepEqual(await save(), run)
    assert.equal(await main.getAttribute('data-motion'), null)
    console.log(turn + 1, name)
    await page.setViewportSize({ width: 384, height: 658 })
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.tap('#spin')
  await page.waitForTimeout(360)
  assert.equal(await page.locator('.screen-cue:visible').count(), 0)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
