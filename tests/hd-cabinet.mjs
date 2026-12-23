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
async function checkControls() {
  const aligned = await page.evaluate(() => {
    const box = (q) => document.querySelector(q).getBoundingClientRect()
    const a = box('#juice'),
      b = box('#spin'),
      deck = box('#deck')
    const portrait = matchMedia('(orientation:portrait)').matches
    const meets = (x, y) => Math.abs(x - y) < 0.1
    return (
      meets(a.width, b.width) &&
      meets(a.top, b.top) &&
      meets(a.bottom, b.bottom) &&
      meets(a.bottom, box('#controls').bottom) &&
      b.bottom <= innerHeight + 1 &&
      getComputedStyle(document.querySelector('#deck')).boxShadow === 'none' &&
      (portrait
        ? meets(a.right, b.left) && meets(deck.bottom, a.top)
        : meets(a.right, deck.left) && meets(b.left, deck.right))
    )
  })
  assert(aligned, 'Button edges and payline panel must meet without overlap')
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
      const logo = box('.logo')
      if (logo.width && Math.abs(logo.x + logo.width / 2 - innerWidth / 2) > 1) return false
      return Array.from(document.querySelectorAll('.screen-cue')).every((c) => {
        const b = c.getBoundingClientRect()
        return b.x >= 0 && b.y >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1
      })
    })
    assert(fit)
    await checkControls()
    if (width === 1280) await shot(mode + '-desktop')
  }
}
try {
  await mkdir('.artifacts', { recursive: true })
  await page.goto(process.argv[2] || server.resolvedUrls.local[0])
  await ready()
  await checkControls()
  await page.evaluate(() =>
    localStorage.setItem('juice-rush.guide', JSON.stringify({ enabled: false, learned: [] })),
  )
  // A three-line objective and three bonus drops compete for the same card height.
  const tasks = createGame(1)
  tasks.juice = [8, 10, 30, 12, 24, 6]
  tasks.tasks[0] = { kind: 'include', fruit: 5, goal: 3, progress: 2, left: 2, reward: 44 }
  await load(tasks)
  await page.evaluate(() => document.fonts.ready)
  const blueberry = page.locator('.task').first()
  assert.match(await blueberry.locator('h4').textContent(), /Blueberries in one spin/)
  assert.equal(await blueberry.locator('.bonus-drops .droplet').count(), 3)
  for (const [width, height] of [
    [320, 505],
    [384, 657],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    const fits = await blueberry.evaluate((card) => {
      const title = document.createRange()
      title.selectNodeContents(card.querySelector('h4'))
      const counter = card.querySelector('.counter').getBoundingClientRect()
      const rewards = card.querySelector('.task-rewards').getBoundingClientRect()
      return (
        title.getBoundingClientRect().bottom < counter.top &&
        rewards.bottom <= card.closest('#tasks').getBoundingClientRect().bottom
      )
    })
    assert(fits, 'Task title, progress and prizes must fit at ' + width + '×' + height)
  }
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
    await checkControls()
    await shot(mode + '-stake')
    await tap('#spin')
    const result = spin(g, wager)
    assert(result.gamble)
    await check(mode)
    await page.waitForFunction(() => document.querySelector('#odds').textContent !== 'Rolling…')
    assert.equal(result.gamble.won, !!roll)
    await page.waitForTimeout(260)
    const payout = page.locator('#win-payout')
    assert.equal(await page.locator('main').getAttribute('data-victory'), roll ? mode : null)
    assert.equal(await payout.isVisible(), !!roll)
    if (roll) {
      assert.equal(await page.locator('.screen-cue:visible').count(), 5)
      assert((await payout.innerText()).includes('+' + result.gamble.payout))
      const files = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name))
      for (const asset of [mode + '-victory', 'victory-treasures'])
        assert(
          files.some((url) => url.includes(asset)),
          asset + ' should load for a win',
        )
    }
    await shot(mode + (roll ? '-win' : '-miss'))
    if (roll) {
      await page.waitForFunction(
        () => Number(document.querySelector('#win-payout').style.getPropertyValue('--hit')) > 0.5,
      )
      await page.waitForFunction(
        () => document.querySelector('#win-payout').style.getPropertyValue('--hit') === '0',
      )
    }
    await skip()
    assert.equal(await page.locator('main[data-victory]').count(), 0)
    assert(await payout.isHidden())
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1'))), g)
    console.log(mode, 'passed', result.gamble.won ? 'win' : 'miss')
  }
  const g = createGame(52)
  await load(g)
  for (const q of ['#juice', '#spin']) {
    await page.hover(q)
    await page.mouse.down()
    await page.waitForTimeout(80)
    await checkControls()
    await page.mouse.move(0, 0)
    await page.mouse.up()
  }
  await tap('#juice')
  await checkControls()
  await tap('.hold')
  await checkControls()
  await tap('.hold')
  await check('pump')
  await skip()
  await load(g)
  await tap('#spin')
  await check('spin')
  await skip()
  for (const panel of ['#tanks', '#tasks']) {
    const background = await page.locator(panel).evaluate(el => getComputedStyle(el).backgroundImage)
    assert.match(background, /^linear-gradient\(/)
    assert.doesNotMatch(background, /url\(/, panel + ' should have no scenery when idle')
  }
  assert.deepEqual(errors, [])
  console.log('Pump, spin, rotation, touch, cleanup and save checks passed.')
} finally {
  await browser.close()
  await server.close()
}
