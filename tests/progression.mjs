import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const {
  module: { createGame, spin, cost },
} = await runnerImport('./src/engine/game.ts')
const {
  module: { chooseCard, offeredCards },
} = await runnerImport('./src/engine/levels.ts')
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(7500)
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url())
})
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')))
const shot = (name) => page.screenshot({ path: '.artifacts/level-' + name + '.png' })
async function checkBackdrop(name) {
  await page.waitForFunction((name) =>
    getComputedStyle(document.querySelector('#sunset')).backgroundImage.includes(name), name)
  const pixels = await page.locator('#sunset').evaluate(async (sky) => {
    const style = getComputedStyle(sky)
    const image = new Image()
    image.src = style.backgroundImage.match(/url\("([^"]+)"\)/)[1]
    await image.decode()
    const amber = getComputedStyle(sky.querySelector('.amber'))
    const reflections = getComputedStyle(sky.querySelector('.reflections'))
    return {
      width: image.naturalWidth, height: image.naturalHeight,
      aligned: style.backgroundSize.endsWith('cover') && amber.backgroundSize === 'cover'
        && reflections.maskSize === 'cover' && amber.backgroundImage === reflections.maskImage,
    }
  })
  assert(pixels.aligned)
  assert(pixels.width * pixels.height >= 1500000)
  assert.equal(pixels.width < pixels.height, name.includes('phone'))
}
async function load(g) {
  await page.evaluate((g) => localStorage.setItem('juice-rush.v1', JSON.stringify(g)), g)
  await page.reload()
  await page.waitForSelector('main:not([inert])')
}
function setup(seed, level, turn) {
  const g = createGame(seed)
  g.sound = false
  for (let i = 1; i < level; i++) {
    g.levelSpins = 20
    g.stats.spins += 20
    assert(chooseCard(g, 0))
  }
  g.levelSpins = turn
  g.stats.spins += turn
  return g
}
try {
  await page.goto(server.resolvedUrls.local[0])
  const g = setup(1, 1, 19)
  await load(g)
  await page.click('#spin')
  await page.waitForSelector('.perk')
  assert.equal(await page.locator('.perk').count(), 3)
  await shot('cards')
  const labels = await page.locator('.perks').innerText()
  assert.equal((await save()).levelSpins, 20)
  await page.reload()
  await page.waitForSelector('.perk')
  assert.equal(await page.locator('.perks').innerText(), labels)
  await page.click('#review-board')
  await page.click('#spin')
  await page.click('[data-card="1"]')
  const next = await save()
  assert.equal(next.cards.length, 1)
  assert.equal(next.levelSpins, 0)
  assert.deepEqual(await page.locator('#cost>div span').allTextContents(), cost(next).map(String))
  await checkBackdrop('world-2')
  await shot('falls')
  await page.click('#run-level')
  assert.equal(await page.locator('.past-card').count(), 1)
  await page.click('#close')
  await page.setViewportSize({ width: 390, height: 844 })
  await checkBackdrop('world-phone-2')
  await shot('falls-phone')
  // Sample the weather canvas during an offer and after it fades out.
  const jungle = setup(21, 2, 1)
  assert(spin(jungle).offer)
  await load(jungle)
  assert(await page.locator('#weather').isHidden())
  await page.locator('#weather').evaluate((canvas) => {
    const ctx = canvas.getContext('2d')
    const draw = ctx.drawImage.bind(ctx)
    const clear = ctx.clearRect.bind(ctx)
    window.rain = []
    ctx.clearRect = (...args) => {
      window.rain = []
      clear(...args)
    }
    ctx.drawImage = (image, ...args) => {
      if (image instanceof HTMLImageElement && image.src.includes('falls-drops')) {
        const [column, row, , , x, y, size] = args
        window.rain.push({ column, row, x, y, size })
      }
      draw(image, ...args)
    }
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForFunction(() => window.rain.some((d) => d.row === 64))
  await page.click('#decline')
  await page.waitForFunction(() => window.rain.length && window.rain.every((d) => d.row === 0))
  const before = await page.evaluate(() => window.rain)
  assert.equal(new Set(before.map((d) => d.column)).size, 4)
  assert(before.every((d) => d.size <= 12 * (0.6 + 390 / 2800)))
  await page.waitForFunction((y) => window.rain[0]?.y !== y, before[0].y)
  const after = await page.evaluate(() => window.rain)
  assert.deepEqual(after.map((d) => d.x), before.map((d) => d.x))
  assert(after.some((d, i) => d.y > before[i].y))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Count lava trails per frame, including the first frame after a reload.
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype
    const { stroke, clearRect } = proto
    window.trails = window.peakTrails = 0
    proto.clearRect = function (...args) {
      if (this.canvas.id === 'weather') window.trails = 0
      return clearRect.apply(this, args)
    }
    proto.stroke = function (...args) {
      if (this.canvas.id === 'weather') window.peakTrails = Math.max(window.peakTrails, ++window.trails)
      return stroke.apply(this, args)
    }
  })
  await load(setup(90, 3, 0))
  await checkBackdrop('world-phone-3')
  assert(await page.locator('#sunset canvas').isHidden())
  await page.waitForSelector('#weather', { state: 'hidden' })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  // Sample the ash plume above the crater in the portrait painting.
  await page.waitForFunction(() => {
    const ctx = document.querySelector('#weather').getContext('2d')
    return ctx.getImageData(284, 52, 1, 1).data[3] > 45
  })
  await page.waitForFunction(() =>
    document.querySelector('#weather').getContext('2d').getImageData(284, 52, 1, 1).data[3] < 15)
  assert.equal(await page.evaluate(() => window.peakTrails), 0)
  await page.click('#spin')
  await page.click('#skip')
  await page.waitForFunction(() => window.peakTrails > 0 && window.trails === 0)
  const openingPeak = await page.evaluate(() => window.peakTrails)
  await page.evaluate(() => { window.peakTrails = 0 })
  await page.click('#accept')
  await page.click('#spin')
  await page.waitForTimeout(500)
  assert.equal(await page.evaluate(() => window.peakTrails), 0)
  await page.waitForSelector('main.legend-win')
  await page.waitForFunction((opening) => window.peakTrails > opening, openingPeak)
  await page.click('#skip')
  await page.waitForSelector('main.legend-win', { state: 'detached' })
  await page.waitForFunction(() => window.trails === 0)
  await page.evaluate(() => { window.peakTrails = 0 })
  await page.waitForTimeout(250)
  assert.equal(await page.evaluate(() => window.peakTrails), 0)
  const flood = setup(88, 3, 0)
  flood.juice.fill(100)
  flood.juice[5] = 10000
  await load(flood)
  await page.click('#spin')
  await page.click('#skip')
  await page.waitForSelector('main.overflow-mode')
  await page.waitForFunction(() => window.peakTrails > 0)
  await page.reload()
  await page.waitForSelector('main.overflow-mode')
  await page.waitForTimeout(500)
  assert.equal(await page.evaluate(() => window.peakTrails), 0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await load(setup(19, 5, 20))
  assert(await page.locator('#sunset canvas').isVisible())
  await page.waitForSelector('.perk')
  await shot('phone')
  await page.click('.perk:first-child')
  await page.waitForTimeout(300)
  await shot('mobile')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.setViewportSize({ width: 1280, height: 800 })
  await checkBackdrop('world-6')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const danger = setup(88, 7, 19)
  danger.juice.fill(100)
  danger.juice[5] = 10000
  assert(spin(danger).offer.overflow)
  assert.equal(offeredCards(danger).length, 0)
  await load(danger)
  await page.waitForSelector('main.overflow-mode')
  await page.waitForTimeout(1100)
  await shot('storm')
  const frame = () => page.locator('#weather').evaluate((c) => c.toDataURL())
  const a = await frame()
  await page.waitForTimeout(180)
  assert.notEqual(a, await frame())
  assert(await page.locator('#sunset .amber').evaluate((e) => Number(e.style.opacity) > 0.25))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.click('#spin')
  await page.waitForSelector('.perk')
  await page.click('.perk:first-child')
  assert.equal((await save()).cards.length, 7)
  await page.click('#restart')
  await page.click('#confirm')
  assert.deepEqual((await save()).cards, [])
  assert.equal(await page.locator('#sunset.painted').count(), 0)
  assert.deepEqual(errors, [])
  console.log('Passed level choices, reload, prices, phone, animated Overflow and restart.')
} finally {
  if (errors.length) console.log(errors)
  await browser.close()
  await server.close()
}
