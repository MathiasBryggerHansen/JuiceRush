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
page.on('console', message => {
  if (message.type() === 'error' && /shader|ERROR: 0:/i.test(message.text())) errors.push(message.text())
})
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
async function checkTanks() {
  const { width, height } = page.viewportSize()
  const rows = await page.locator('#tanks .tank').evaluateAll(tanks => tanks.map(tank => {
    const box = q => tank.querySelector(q).getBoundingClientRect()
    const center = r => r.y + r.height / 2
    const bounds = tank.getBoundingClientRect()
    const glass = box('.glass'), gauge = box('.reservoir')
    // The warning triangle deliberately overlaps the fruit in its own column.
    const parts = ['.fruit', '.spend', 'b', 'strong', '.tank-odds', '.glass', '.reservoir']
      .map(box).filter(r => r.width)
    const fits = parts.every((r, i) =>
      r.left >= bounds.left - 0.1 && r.right <= bounds.right + 0.1 &&
      r.top >= bounds.top - 0.1 && r.bottom <= bounds.bottom + 0.1 &&
      parts.slice(i + 1).every(s =>
        r.right <= s.left || s.right <= r.left || r.bottom <= s.top || s.bottom <= r.top))
    const label = box('b'), odds = box('.tank-odds')
    const aligned = !label.width || (Math.abs(center(label) - center(box('strong'))) < 0.1 &&
      (!odds.width || Math.abs(center(label) - center(odds)) < 0.1))
    const gap = odds.width ? gauge.top - odds.bottom : 0
    return { fits, aligned, gap, y: center(glass), gaugeY: center(gauge), x: glass.x, width: glass.width }
  }))
  assert.equal(rows.length, 6)
  for (const [i, row] of rows.entries()) {
    const where = `tank ${i} at ${width}×${height}`
    assert(row.fits, 'Overlapping or clipped contents in ' + where)
    assert(row.aligned, 'Misaligned name, odds or balance in ' + where)
    if (width < height) assert(row.gap < width * .02, 'Too much space above the chamber in ' + where)
    assert(Math.abs(row.y - row.gaugeY) < 0.1, 'Round gauge off center in ' + where)
    const axis = width > height ? 'x' : 'y'
    assert(Math.abs(row[axis] - rows[0][axis]) < 0.1 && Math.abs(row.width - rows[0].width) < 0.1,
      'Uneven glass placement in ' + where)
  }
}
// Read the strip just above the reels, outside the liquid and reel canvases.
async function portraitLights() {
  return page.evaluate(() => {
    const canvas = document.querySelector('.cabinet-lights')
    if (!canvas.checkVisibility()) throw new Error('Portrait cabinet lights hidden')
    const box = canvas.getBoundingClientRect()
    const top = document.querySelector('#machine').getBoundingClientRect().top
    const y = Math.round((top - box.top - 3) * canvas.height / box.height)
    const row = canvas.getContext('2d').getImageData(0, y, canvas.width, 1).data
    return Array.from(row).filter((_, i) => i % 4 === 3)
  })
}
async function check(mode) {
  await page.waitForSelector('main[data-show="' + mode + '"]')
  if (mode === 'spin') {
    await page.waitForSelector('main[data-liquid]')
    assert.match(await page.locator('main').getAttribute('data-liquid'), /^(light|high|ultra)$/)
    const deck = page.locator('#controls .resting-glass')
    assert(await deck.isVisible())
    const geometry = await deck.evaluate(canvas => {
      const box = canvas.getBoundingClientRect()
      const host = canvas.parentElement.getBoundingClientRect()
      return Math.abs(box.width - host.width) + Math.abs(box.height - host.height)
    })
    assert(geometry < 1, 'The liquid layer must fill the portrait controls')
  }
  const lights = await portraitLights()
  await page.waitForTimeout(mode === 'pump' ? 530 : 1380)
  assert.equal(await page.locator('.screen-cue:visible').count(), 5)
  const next = await portraitLights()
  assert(next.some(alpha => alpha > 0), 'Dark portrait frame during ' + mode)
  assert.notDeepEqual(next, lights, 'Frozen portrait lights during ' + mode)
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
  assert(await page.locator('.cabinet-frame').isVisible())
  const still = await portraitLights()
  await page.waitForTimeout(140)
  assert.deepEqual(await portraitLights(), still, 'Reduced motion must keep the cabinet lights still')
  assert.equal(await page.locator('canvas.resting-glass').count(), 2)
  assert.equal(await page.locator('#juice strong').evaluate(el => getComputedStyle(el).backgroundClip), 'text')
  assert.equal(await page.locator('#spin > span').evaluate(el => getComputedStyle(el).backgroundClip), 'text')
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
    [844, 390],
    [1440, 900],
    [1915, 859],
    [2560, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    const originalLogo = await page.locator('header .logo').evaluate((img) =>
      img.naturalWidth >= 2172 && img.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
    )
    assert(originalLogo, 'Full-resolution header logo must be visible at ' + width + '×' + height)
    if (width > height) {
      await checkControls()
      const fills = await page.evaluate(() => {
        const cabinet = document.querySelector('main').getBoundingClientRect()
        const game = getComputedStyle(document.querySelector('#game'))
        const sprite = (id) => getComputedStyle(document.querySelector(id), '::after').content !== 'none'
        return Math.abs(cabinet.width - innerWidth) < 1 && Math.abs(cabinet.height - innerHeight) < 1 &&
          game.backgroundColor === 'rgb(7, 6, 25)' && !sprite('#soak') && !sprite('#spin-area') &&
          getComputedStyle(document.querySelector('#juice > span')).opacity === '1' &&
          getComputedStyle(document.querySelector('#juice .pressure')).display === 'none' &&
          document.querySelector('.deck-water.rotor:not([hidden])') !== null &&
          getComputedStyle(document.querySelector('#spin > span')).opacity === '1'
      })
      assert(fills, 'Cabinet and concept buttons must fill landscape at ' + width + '×' + height)
    }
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
  // The button rounds the combined chance. Its dialog retains the exact breakdown.
  const full = createGame(52)
  full.juice = [99, 1500, 98, 650, 40, 8]
  await load(full)
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [[1440, 900], [844, 390], [390, 844], [320, 505]]) {
    await page.setViewportSize({ width, height })
    await checkTanks()
    const warning = page.locator('header #risk')
    assert.match(await warning.innerText(), /^37%\s+Overflow\s+Risk$/i)
    const box = await warning.boundingBox()
    assert.equal(box.width, box.height)
    assert.deepEqual(await page.locator('.hazard:visible').allTextContents(), ['', ''])
    await warning.tap()
    assert.match(await page.innerText('dialog[open]'), /36\.64%/)
    assert.match(await page.innerText('.risk-list'), /Orange\s+28%.*Cherry\s+8\.64%/s)
    await tap('#close')
  }
  await page.hover('.tank')
  await page.mouse.down()
  await page.waitForTimeout(180)
  await checkTanks()
  await page.mouse.move(0, 0)
  await page.mouse.up()
  // Clearing the warning must leave the liquid and reels in place.
  const pressure = createGame(52)
  pressure.juice = [141, 200, 97, 151, 123, 150]
  await load(pressure)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 375, height: 600 })
  await page.waitForSelector('#risk:visible')
  const checkGlass = async () => {
    const png = await page.screenshot({ scale: 'css' })
    const lit = await page.evaluate(async data => {
      const img = new Image()
      img.src = 'data:image/png;base64,' + data
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0)
      return [...document.querySelectorAll('.tank .glass')].map(el => {
        const r = el.getBoundingClientRect()
        const pixel = ctx.getImageData(r.x + r.width * .12, r.y + r.height / 2, 1, 1).data
        return Math.max(pixel[0], pixel[1], pixel[2])
      })
    }, png.toString('base64'))
    assert(lit.every(value => value > 120), 'Canvas liquid off the glass centreline: ' + lit)
  }
  const board = () => page.locator('#board').boundingBox()
  const before = await board()
  await checkTanks()
  await checkGlass()
  await tap('#juice')
  await tap('.hold')
  await checkTanks()
  await tap('.hold')
  await page.waitForSelector('#risk', { state: 'hidden' })
  await checkTanks()
  await checkGlass()
  const after = await board()
  assert.deepEqual(after, before, 'Reels moved when the warning cleared')
  await page.setViewportSize({ width: 390, height: 844 })
  assert((await board()).height >= 245, 'Tall phones should give the extra height to the reels')
  await checkTanks()
  await checkGlass()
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
  assert.equal(await page.locator('#spin > span').evaluate(el => getComputedStyle(el).backgroundClip), 'text')
  for (const q of ['#juice', '#spin']) {
    await page.hover(q)
    await page.mouse.down()
    await page.waitForTimeout(80)
    await checkControls()
    await page.mouse.move(0, 0)
    await page.mouse.up()
  }
  await tap('#juice')
  const previewButton = page.locator('#spin.pump-preview')
  assert.match(await previewButton.innerText(), /pump preview/i)
  assert.doesNotMatch(await previewButton.evaluate(el => getComputedStyle(el).backgroundImage), /linear-gradient/)
  assert.equal(await previewButton.locator('span').evaluate(el => getComputedStyle(el).backgroundClip), 'text')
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
