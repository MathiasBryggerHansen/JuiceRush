import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { checkDialog } from './dialog.mjs'
const {
  module: { createGame, createRun, spin, juiceLine, regularCollection },
} = await runnerImport('./src/engine/game.ts')
const {
  module: { offeredCards },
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
async function checkWalletAndRecovery() {
  const g = createGame(1)
  await load(g)
  await page.click('#wallet')
  assert.equal(await page.locator('[data-bet]').count(), 0)
  await page.click('#close')
  assert.match(await page.innerText('#spin'), /11 coins/i)
  await page.click('#spin')
  await page.click('#skip')
  await page.waitForSelector('#spin:enabled')
  spin(g)
  assert.deepEqual(await save(),g)
  const lost = createGame(1)
  lost.coins = 0
  lost.stats.presses = 3
  await load(lost)
  assert.equal(await page.locator('#withdraw').count(), 0)
  assert(await page.locator('#game-over img').isVisible())
  assert.match(await page.innerText('#spin'), /New run/i)
}
async function checkScore() {
  await load(createRun(1))
  const hud = page.locator('#run-level')
  const spinColor = () => hud.locator('> strong').evaluate(el => getComputedStyle(el).color)
  assert.match(await hud.innerText(), /level score\s+0 \/ 150/i)
  assert.match(await hud.innerText(), /Tasks 0\/3\s+20 spins left/i)
  assert.equal(await spinColor(), 'rgb(105, 255, 156)')
  await page.click('#run-level')
  const goals = page.locator('.level-goal')
  assert.match(await page.innerText('.world-banner'), /3 free \+ 17 paid/)
  assert.match(await goals.innerText(), /average of 9 points per paid spin/)
  assert.match(await goals.innerText(), /Optional upgrade bonus[\s\S]*300 total points/)
  for (const [width, height] of [[320,568], [568,320], [390,844], [1280,800]]) {
    await page.setViewportSize({ width, height })
    // Wait for the responsive dialog to repaginate after a rotation.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await checkDialog(page)
    assert.equal(await goals.locator('progress:visible').count(), 2)
  }
  await page.click('#close')
  const g = setup(1, 3, 19)
  g.levelScore = 324
  await load(g)
  assert.equal(await spinColor(), 'rgb(255, 98, 107)')
  assert.match(await page.innerText('#run-level'), /324 \/ 325/)
  await page.click('#run-level')
  assert.match(await goals.innerText(), /1 more point on your last spin/)
  assert.equal(await goals.locator('.done strong').innerText(), 'Tasks')
  await page.click('#close')
  await page.click('#spin')
  await page.click('#skip')
  await page.waitForSelector('#confirm-hard')
  assert.match(await page.innerText('#modal'), /Target missed/i)
  assert.equal((await save()).levelScore, 324)
  await page.reload()
  await page.waitForSelector('#confirm-hard')
  await page.click('#cancel')
  assert.match(await page.innerText('#spin'), /New run/i)
  await page.click('#spin')
  await page.click('#confirm-hard')
  assert.equal((await save()).hard, true)
  assert.equal((await save()).coins, 260)
  assert.equal((await save()).levelScore, 0)
  const late = setup(5, 10, 13)
  late.hard = true
  late.levelScore = 97499
  await load(late)
  assert.equal(await spinColor(), 'rgb(255, 228, 86)')
  for (const [width, height] of [[320,568], [390,844], [568,320], [844,390], [1280,800]]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(100)
    assert.match(await hud.getAttribute('aria-label'), /97,499 of 97,500/)
    assert.equal(await hud.locator('span').innerText(), '97,499 / 97,500')
    assert(await hud.evaluate(button => {
      const score = button.querySelector('span').getBoundingClientRect()
      const title = button.querySelector('em').getBoundingClientRect()
      // The decorative meter star extends beyond the HUD in landscape.
      const bounds = button.getBoundingClientRect()
      return !button.classList.contains('met') && title.bottom > score.top &&
        title.right <= score.left && button.clientWidth >= button.scrollWidth &&
        [title, score].every(box => box.top >= bounds.top && box.bottom <= bounds.bottom)
    }), String(width))
  }
  await page.click('#run-level')
  assert.match(await goals.innerText(), /97,499 \/ 97,500/)
  assert.equal(await goals.locator('.goal-bonus').count(), 0)
  await page.click('#close')
  late.levelScore = 97501
  late.levelTasks = 3
  await load(late)
  assert.equal(await hud.locator('.check').isVisible(), true)
  assert.equal(await hud.locator('span').innerText(), '97,501 / 97,500')
  assert.match(await hud.locator('small').innerText(), /^Tasks 3\/6$/i)
}
async function upgrade(animated = false) {
  assert.equal(await page.locator('[data-stake]').count(), 0)
  await page.waitForSelector('[data-roll="0"]')
  await checkDialog(page)
  await page.click('#upgrade-map')
  await page.keyboard.press('Escape')

  const before = await save()
  if (animated) await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.click('[data-roll]')
  if (animated) {
    await page.waitForSelector('main.level-rolling[data-show="upgrade"]')
    await page.waitForTimeout(450)
    assert.equal(await page.locator('.screen-cue:visible').count(), 5)
    await shot('upgrade-spin')
  }
  await page.waitForSelector('[data-module]')
  assert.equal(await page.locator('.screen-cue:visible').count(), 0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await checkDialog(page)
  const rolled=await save()
  assert.equal(rolled.coins,before.coins)
  assert.equal(rolled.levelRoll.options.length,3)
  await page.reload()
  await page.waitForSelector('[data-module]')
  assert.deepEqual((await save()).levelRoll,rolled.levelRoll)
  await page.click('[data-module]')
  if (await page.locator('[data-focus]').count()) await page.click('[data-focus]')
  await checkDialog(page)
  if (animated) await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.click('[data-install]:enabled')
  if (animated) {
    await page.waitForSelector('main[data-show="upgrade"]')
    assert.equal((await save()).levelRoll.installed, 0)
    await page.click('#skip')
    await page.emulateMedia({ reducedMotion: 'reduce' })
  }
  await page.waitForSelector('[data-card]')
  assert.equal(await page.locator('.screen-cue:visible').count(), 0)
  await checkDialog(page)
  assert.equal((await save()).wheels[0].module,rolled.levelRoll.options[0])
}
async function checkUpgradeMap() {
  const g = setup(1, 1, 20)
  g.levelScore = 300
  g.levelRoll = { stake: 0, credit: 0, count: 10, rank: 2, options: ['boost', 'magnet', 'roots'] }
  await load(g)
  await page.click('[data-module="magnet"]')
  await page.click('[data-focus="4"]')
  const before = await save()
  for (const [width, height] of [[320,568], [568,320], [1280,800]]) {
    await page.setViewportSize({ width, height })
    await checkDialog(page)
    await page.click('#upgrade-map')
    await checkDialog(page)
    assert.equal(await page.locator('#map .slot:visible').count(), 105)
    await page.click('#map .slot:not(.live)')
    assert.match(await page.innerText('.readout'), /above the window/)
    await page.click('#close')
    await page.waitForSelector('[data-focus="4"][aria-pressed="true"]')
    assert.equal(await page.locator('[data-install][data-id="magnet"][data-choice="4"]:enabled').count(), 7)
    assert.deepEqual(await save(), before)
  }
}
function setup(seed, level, turn) {
  const g = createGame(seed)
  g.sound = false
  g.levelTasks = g.stats.completed = 6
  for (let i = 1; i < level; i++) {
    g.levelScore = 1_000_000
    g.levelSpins = 20
    g.stats.spins += 20
    g.cards=[...g.cards,offeredCards(g)[0]]
  }
  g.levelScore = turn ? 1_000_000 : 0
  g.levelSpins = turn
  g.stats.spins += turn
  return g
}
try {
  await page.goto(server.resolvedUrls.local[0])
  await checkUpgradeMap()
  await checkWalletAndRecovery()
  await checkScore()
  const jackpot = setup(1, 5, 20)
  jackpot.coins = 12700
  await load(jackpot)
  await page.waitForSelector('[data-roll]')
  const preview = page.locator('.coin-preview')
  assert.match(await preview.innerText(), /Level 6 starts with 1,092 coins/)
  assert.match(await preview.innerText(), /900 allowance \+ 192 carried over/)
  assert.match(await preview.innerText(), /12,508 of your 12,700 coins/)
  await shot('wallet')
  await page.setViewportSize({ width: 375, height: 667 })
  await checkDialog(page)
  await shot('wallet-phone')
  await page.setViewportSize({ width: 1280, height: 800 })
  const hard = setup(1, 1, 20)
  hard.hard = true
  await load(hard)
  await page.waitForSelector('[data-roll]')
  assert.match(await preview.innerText(), /360 allowance \+ 80 carried over/)
  assert.match(await preview.innerText(), /20% rounded up, up to 130 coins/)
  const g = setup(1, 1, 19)
  await load(g)
  await page.click('#spin')
  await page.waitForSelector('[data-roll]')
  for (const [width, height] of [[1000,556], [320,568], [568,320], [390,844], [844,390], [1280,800]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.match(await page.innerText('[data-roll]'), /Free/i)
    await checkDialog(page)
    assert.equal(await page.locator('.upgrade-panel .decide button:visible').count(), 2)
    assert.equal(await page.locator('.odds-grid > div:visible').count(), 4)
  }
  await upgrade(true)
  assert.equal(await page.locator('.perk').count(), 3)
  await shot('cards')
  const labels = await page.locator('.perks').innerText()
  assert.equal((await save()).levelSpins, 20)
  await page.reload()
  await page.waitForSelector('.perk')
  assert.equal(await page.locator('.perks').innerText(), labels)
  await page.click('#review-board')
  await page.click('#spin')
  const carry = Math.min(78, Math.ceil((await save()).coins / 10))
  assert.match(await preview.innerText(), new RegExp('Level 2 starts with ' + (500 + carry) + ' coins'))
  assert.match(await page.innerText('.level-goal'), /200 points and complete 3 tasks/)
  await page.click('[data-card="1"]')
  const next = await save()
  assert.equal(next.coins, 500 + carry)
  assert.equal(next.cards.length, 1)
  assert.equal(next.levelSpins, 0)
  assert.deepEqual(next.tasks.map(t => t.reward), [28, 24, 70])
  const prizes = await page.locator('#tasks .task-rewards small:last-child').allTextContents()
  assert.deepEqual(prizes.map(text => parseInt(text, 10)), [28, 24, 70])
  assert.deepEqual(await page.locator('#cost>div span').allTextContents(), regularCollection({...next, lines:[juiceLine(next)]}).map(n=>'+'+n))
  await checkBackdrop('world-2')
  await shot('falls')
  await page.click('#run-level')
  assert.equal(await page.locator('.past-card').count(), 1)
  await page.click('#close')
  await page.setViewportSize({ width: 390, height: 844 })
  await checkBackdrop('world-phone-2')
  await shot('falls-phone')
  const high = setup(1, 1, 10)
  high.taskHistory = Array(10).fill(10000)
  high.tasks.forEach(t => { t.left = 1 })
  await load(high)
  await page.click('#spin')
  await page.waitForSelector('#spin:enabled')
  spin(high)
  const expected = high.tasks.map(t => t.reward)
  assert(expected.every(n => n < 1000))
  assert.deepEqual((await save()).tasks.map(t => t.reward), expected)
  // Older saves can still have outstanding uncapped prizes.
  high.tasks.forEach((t, i) => { t.reward = expected[i] = 1000 * (i + 1) })
  await load(high)
  await page.waitForSelector('#tasks .large-prize')
  const shown = await page.locator('#tasks .large-prize small:last-child').allTextContents()
  assert.deepEqual(shown.map(text => parseInt(text.replaceAll(',', ''), 10)), expected)
  assert(await page.locator('#tasks .large-prize').evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth)))
  await shot('prizes-phone')
  // Sample the weather canvas during an offer and after it fades out.
  const jungle = setup(37, 2, 1)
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
  await load(setup(407, 3, 0))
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
  const later = setup(19, 5, 20)
  later.coins = 3672
  await load(later)
  assert(await page.locator('#sunset canvas').isVisible())
  await upgrade()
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
  danger.juice[5] = 50000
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
  await upgrade()
  await page.click('.perk:first-child')
  assert.equal((await save()).cards.length, 7)
  await page.click('#restart')
  await page.click('#confirm')
  assert.deepEqual((await save()).cards, [])
  assert.equal((await save()).coins, 400)
  assert.equal(await page.locator('#sunset.painted').count(), 0)
  assert.deepEqual(errors, [])
  console.log('Passed level choices, reload, prices, phone, animated Overflow and restart.')
} finally {
  if (errors.length) console.log(errors)
  await browser.close()
  await server.close()
}
