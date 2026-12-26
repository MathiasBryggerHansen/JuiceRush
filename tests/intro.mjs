import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'
import { mkdir } from 'node:fs/promises'

const {
  module: { createGame, juiceLine },
} = await runnerImport('./src/engine/game.ts')
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1366, height: 768 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(12000)
const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')))
const shot = (name) => page.screenshot({ path: '.artifacts/intro-' + name + '.png' })
const ready = () => page.waitForSelector('#spin:enabled')
const reload = async () => {
  await page.reload()
  await ready()
}
const finish = async () => {
  if (await page.locator('#skip').isVisible()) await page.click('#skip')
  await ready()
}
try {
  await mkdir('.artifacts', { recursive: true })
  await page.goto(server.resolvedUrls.local[0])
  await ready()
  const g = await read()
  assert.equal(g.freeSpins, 3)
  const pump = page.locator('#juice')
  const lockedGauge = () => pump.evaluate(button => {
    const dial = getComputedStyle(button, '::before')
    return dial.display !== 'none' && dial.backgroundImage.includes('pump-locked')
  })
  assert(await lockedGauge())
  await page.waitForSelector('.deck-water.rotor:visible')
  await shot('opening')
  // Inspect the same shader inputs used by the live controls. Ambient water keeps moving.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const water = () => page.locator('.deck-water').evaluate(canvas => {
    const gl = canvas.getContext('webgl2')
    const program = gl.getParameter(gl.CURRENT_PROGRAM)
    const read = name => Array.from(gl.getUniform(program, gl.getUniformLocation(program, name)))
    return { pump: read('pump').slice(1), angle: read('cursor')[3], time: read('clock')[0] }
  })
  const before = await water()
  await pump.hover()
  await page.waitForTimeout(300)
  const locked = await water()
  assert(locked.time > before.time)
  assert.deepEqual(locked.pump, [0, 0, 0], 'No ripple, needle pressure or live dial during free spins')
  await page.hover('#spin')
  await page.waitForTimeout(300)
  assert.notEqual((await water()).angle, locked.angle, 'Free Spin rotor should turn on hover')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 844, height: 390 })
  const hint = await page.locator('#coach').boundingBox()
  const header = await page.locator('header').boundingBox()
  assert(hint.y >= header.y && hint.y + hint.height <= header.y + header.height)
  await shot('landscape')
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.click('#tips')
  await reload()
  assert.equal(await page.locator('#coach').isVisible(), false)
  await page.click('#tips')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('phone')
  for (let i = 0; i < 3; i++) {
    assert(await pump.isDisabled())
    assert(await lockedGauge())
    assert.match(await page.innerText('#spin'), /^Free spin$/i)
    assert.equal(await page.locator('#spin small').count(), 0)
    await page.click('#spin')
    await finish()
    const after = await read()
    assert.equal(after.freeSpins ?? 0, 2 - i)
    assert.deepEqual(after.tasks, g.tasks)
    assert.equal(after.last.free, true)
    assert(!after.last.offer)
    assert(after.last.cost.every((n) => n === 0))
    if (i === 0) {
      await reload()
      const targets = page.locator('.coached')
      // Either coached path can also be the randomly assigned Juice Line.
      const juice = juiceLine(after)
      const suffix = ' · Collect visible fruit before spinning. Matches pay juice instead of coins and score.'
      assert.deepEqual(await targets.evaluateAll((buttons) => buttons.map((b) => b.title)),
        ['Zigzag', 'Inverted Zigzag'].map((name, i) => name + (juice === i + 3 ? suffix : '')))
      const animations = () => targets.evaluateAll((buttons) => buttons.map((b) => getComputedStyle(b).animationName))
      assert.deepEqual(await animations(), ['none', 'none'])
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      assert.deepEqual(await animations(), ['guide-pulse', 'guide-pulse'])
      await shot('zigzags')
      await page.emulateMedia({ reducedMotion: 'reduce' })
    }
    if (i === 1) assert.equal(await page.locator('.line.coached').count(), 0)
  }
  assert(await pump.isEnabled())
  assert(!await lockedGauge())
  assert.match(await page.innerText('#spin small'), /coins/i)
  assert.equal(await page.locator('.task').count(), 3)
  await shot('paid')
  await page.click('.task-boost')
  await page.waitForSelector('#modal[open]')
  await page.click('#close')
  assert.equal(await page.locator('#withdraw').count(), 0)
  await reload()
  assert.equal(await page.locator('#perks button:empty').count(), 7)
  assert.equal(await page.locator('#perks button').first().getAttribute('aria-label'), 'Wheel 1 · Empty upgrade slot')
  await shot('wheel')
  const fixture = createGame(124)
  fixture.tasks[0].special = true
  fixture.tasks[0].progress = 9
  fixture.wheels.forEach((w, i) => {
    w.module = ['golden','boost','roots','watch','citrus','lemonade','anchor'][i]
  })
  await page.evaluate((game) => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), fixture)
  await reload()
  assert.equal(await page.locator('#perks button .prize:visible').count(), 7)
  assert.equal(await page.textContent('#perks'), '')
  await page.click('#perks button:first-child')
  assert.match(await page.innerText('#modal'), /Golden Reel/)
  await page.click('#close')
  await page.click('#tips')
  assert.equal(await page.locator('#tips').getAttribute('aria-pressed'), 'false')
  await page.click('#spin')
  await finish()
  assert.deepEqual((await read()).boosts, [3])
  const notice = page.locator('#boost-notice')
  assert(await notice.isVisible())
  assert.match(await notice.innerText(), /Cherry task complete/i)
  assert.match(await notice.innerText(), /All Cherries wild/)
  assert.match(await notice.innerText(), /2 regular spins/i)
  assert.match(await page.innerText('#spin-result'), /2 regular spins · All Cherries wild/)
  await shot('reward')
  await notice.click()
  assert.match(await page.innerText('#modal'), /Legendary powers/i)
  await page.click('#close')
  await page.click('#last')
  assert.match(await page.innerText('#modal'), /2 regular spins · All Cherries wild/)
  // The permanent banner takes over when the transient notice ends.
  await notice.evaluate(node => node.getAnimations().forEach(a => a.finish()))
  await page.waitForSelector('#active-powers:visible')
  assert.match(await page.innerText('#active-powers'), /Wild Cherries.*2 spins/is)
  await page.click('#close')
  await reload()
  assert(await notice.isHidden())
  await page.waitForSelector('#active-powers:visible')
  await shot('boost')
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(200)
    await shot('boost-' + width)
    assert(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector('footer').getBoundingClientRect().bottom <= innerHeight + 1,
      ),
    )
  }
  const stacked = createGame(15)
  stacked.juice[1] = 280
  stacked.tasks[0].goal = stacked.tasks[1].goal = 1
  stacked.tasks[0].special = stacked.tasks[1].special = true
  await page.evaluate((game) => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), stacked)
  await reload()
  await page.click('#spin')
  await finish()
  assert.match(await notice.innerText(), /All Cherries wild/)
  assert.match(await notice.innerText(), /Triple zigzag wins/)
  await shot('stacked')
  for (const [width, height] of [[320, 568], [844, 390]]) {
    await page.setViewportSize({ width, height })
    assert(await page.locator('#risk').isVisible())
    const box = await notice.boundingBox()
    const top = await page.locator('header').boundingBox()
    assert(box.y >= top.y && box.y + box.height <= top.y + top.height)
    const risk = await page.locator('#risk').boundingBox()
    assert(box.x >= risk.x + risk.width)
    await shot('stacked-' + width)
  }
  await page.click('#spin')
  await finish()
  assert(await notice.isHidden())
  await page.click('#help')
  await page.click('#reset-guide')
  assert.equal(await page.locator('#tips').getAttribute('aria-pressed'), 'true')
  assert.deepEqual(errors, [])
  console.log('Free spins, saved guide, wheel preview, special tasks and mobile layout passed.')
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
  await server.close()
}
