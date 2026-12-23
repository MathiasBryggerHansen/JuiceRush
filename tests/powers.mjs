import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'

const {
  module: { createGame, hold, spin, cost, juiceWheel, slot, FRUITS },
} = await runnerImport('./src/engine/game.ts')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.setDefaultTimeout(12000)
const shot = (name) => page.screenshot({ path: '.artifacts/' + name + '.png' })
const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')))
async function load(g) {
  await page.evaluate((game) => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), g)
  await page.reload()
  await page.waitForSelector('#spin:enabled')
}
async function effect(f, label, name = 'fx-' + FRUITS[f]) {
  const selector = '[data-power-fx="' + f + '"]'
  const node = await page.waitForSelector(selector)
  assert.equal(await node.getAttribute('aria-label'), label)
  await page.waitForTimeout(75)
  await shot(name)
}
try {
  await mkdir('.artifacts', { recursive: true })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#spin:enabled')
  // Overclock changes the artwork and powers, while Pump still buys base tiers.
  const boosted = createGame(28)
  boosted.coins = 4000
  boosted.juice[3] = 225
  const reel = boosted.wheels[0]
  reel.module = 'overclock'
  reel.tiers.splice(0, 4, 2, 0, 4, 5)
  await load(boosted)
  const ranks = page.locator('.gauge[data-wheel-index="0"] .rank')
  assert.deepEqual(await ranks.allTextContents(), ['3', '1', '5'])
  assert.equal(await page.locator('.gauge .rank.boosted:visible').count(), 3)
  await shot('overclock')
  await page.tap('.cell[data-i="0"][data-r="0"]')
  assert.equal(await page.locator('.inspector .fruit').getAttribute('data-tier'), '3')
  assert.match(await page.innerText('.inspector'), /Base tier 2/)
  assert.match(await page.innerText('.inspector'), /Can stand in for Lemon, Orange, Grape/)
  assert.equal(await page.locator('.inspector .guide-link').getAttribute('data-tier'), '3')
  await shot('overclock-inspector')
  await page.tap('#close')
  await page.tap('#reels')
  const strip = page.locator('.wheel:first-child .slot')
  assert.deepEqual(await strip.locator('.badge').allTextContents(), reel.strip.flatMap((_, r) => {
    const k = slot(reel, r - 6)
    return [String(Math.min(5, reel.tiers[k] + 1))]
  }))
  assert.equal(await strip.locator('.slash').count(), 0)
  assert.equal(await strip.locator('.badge.boosted').count(), 14)
  await shot('overclock-map')
  await page.tap('#close')
  assert.deepEqual(await read(), boosted)
  await page.tap('#juice')
  const cherry = page.locator('.gauge[data-wheel-index="0"][data-fruit="3"]')
  assert.deepEqual(await cherry.locator('.tier-source, .destination.boosted').allTextContents(), ['3', '4'])
  await page.tap('.hold[data-i="0"]')
  await page.tap('.hold[data-i="0"]')
  assert.equal(await page.locator('[data-power-fx="1"]').count(), 0)
  await page.waitForSelector('#console:not([inert])')
  juiceWheel(boosted, 0)
  assert.deepEqual(await read(), boosted)
  assert.deepEqual(await ranks.allTextContents(), ['4', '2', '5'])

  const g = createGame(17)
  g.wheels[1].stop = 14
  for (const [i, r, t] of [
    [0, 1, 1],
    [0, 9, 2],
    [1, 4, 2],
    [1, 8, 4],
    [1, 13, 1],
    [2, 2, 2],
    [2, 7, 3],
    [2, 11, 1],
    [3, 3, 5],
    [3, 8, 2],
    [4, 0, 1],
    [4, 6, 2],
    [4, 12, 3],
    [5, 4, 1],
    [5, 10, 2],
    [6, 1, 3],
    [6, 7, 1],
    [6, 12, 2],
  ]) {
    g.wheels[i].tiers[slot(g.wheels[i], r - 6)] = t
  }
  for (const [i, r] of [
    [0, 5],
    [1, 11],
    [2, 0],
    [3, 13],
    [4, 4],
    [5, 8],
    [6, 9],
  ]) {
    const w = g.wheels[i]
  }
  await load(g)
  await page.tap('#reels')
  assert.equal(await page.locator('.slot').count(), 105)
  assert.equal(await page.locator('.slot.live').count(), 21)
  assert.equal(await page.locator('.slot.up').count(), 18)
  const names = await page.locator('.slot').evaluateAll((nodes) => nodes.map((n) => n.dataset.name))
  assert.deepEqual(
    names,
    g.wheels.flatMap((w, i) =>
      w.strip.map((_, r) => FRUITS[w.strip[slot(w, r - 6)]] + ' · Wheel ' + (i + 1)),
    ),
  )
  await shot('reel-map-mobile')
  await page.tap('[data-filter=up]')
  await page.tap('.wheel:nth-child(4) .slot:nth-child(4)')
  assert.match(await page.innerText('.readout'), /Blueberry · Wheel 4.*Tier 5 · 3 above/s)
  await shot('reel-map-upgrades')
  assert.equal(await page.locator('[data-filter=dry]').count(), 0)
  for (const [width, height] of [
    [320, 480],
    [320, 568],
    [320, 640],
    [360, 740],
    [390, 844],
    [568, 320],
    [844, 390],
    [780, 720],
    [1024, 500],
    [960, 540],
    [1000, 600],
    [1366, 768],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height })
    const fits = await page.evaluate(() => {
      const inside = (el) => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth
      return inside(document.documentElement) && inside(document.querySelector('.reel-map')) &&
        ['#spin', '#reels', '#run-level', '#close', '.readout'].every((selector) => {
          const box = document.querySelector(selector).getBoundingClientRect()
          return box.height > 0 && box.top >= 0 && box.bottom <= innerHeight
        })
    })
    assert(fits, `Game and reel map must fit at ${width}×${height}`)
    // The left and right displays share the landscape chassis with the reels.
    const landscape = width > height
    const cabinetWidth = Math.min(width, height * (landscape ? 1.68 : 0.63))
    const cabinetHeight = Math.min(height, width * (landscape ? 0.65 : 2.17))
    const board = await page.locator('#board').boundingBox()
    assert(board.width >= cabinetWidth * (landscape ? 0.50 : 0.94) &&
      board.height >= cabinetHeight * (landscape ? 0.345 : 0.225),
      `Reels shrank at ${width}×${height}`)
    if (landscape) {
      const left = await page.locator('#tanks').boundingBox()
      const right = await page.locator('#tasks').boundingBox()
      assert(left.x + left.width < board.x && board.x + board.width < right.x)
    }
  }
  await page.click('#close')
  assert.deepEqual(await read(), g)
  const tiers = createGame(17)
  for (let i = 1; i <= 5; i++) {
    tiers.wheels[i].strip.splice(0, 3, 1, 5, 4)
    tiers.wheels[i].tiers.splice(0, 3, i, i, 0)
  }
  await load(tiers)
  assert.equal(await page.locator('.rank.concentrated').count(), 5)
  await page.locator('#board').screenshot({ path: '.artifacts/concentrate-tiers.png' })
  const a = createGame(28)
  a.wheels[0].tiers[1] = 3
  a.wheels[0].tiers[2] = 4
  hold(a, 0)
  await load(a)
  await page.click('#spin')
  await effect(1, '+30% Concentrate')
  await effect(4, '+31 Flavor', 'orange-kiwi')
  await page.click('#skip')
  spin(a)
  assert.deepEqual(await read(), a)
  await page.setViewportSize({ width: 390, height: 844 })
  const b = createGame(12)
  b.lines = [3, 0, 2]
  const front = [
    [0, 1, 2],
    [2, 3, 5],
    [1, 2, 0],
    [3, 1, 4],
    [5, 4, 2],
    [1, 3, 5],
    [2, 0, 3],
  ]
  b.wheels.forEach((w, i) => {
    w.strip.splice(0, 3, ...front[i])
    if (i !== 4) hold(b, i)
  })
  b.wheels[0].tiers[0] = 3
  b.wheels[0].tiers[1] = 5
  b.wheels[1].tiers[1] = 1
  b.wheels[1].tiers[2] = 3
  b.wheels[4].tiers[1] = 3
  b.wheels[6].tiers[0] = 3
  b.juice[1] = cost(b)[1] - 1
  await load(b)
  await page.tap('.hold[data-i="4"]')
  hold(b, 4)
  assert.equal(await page.locator('.flavor-cell').count(), 8)
  assert.equal(await page.locator('#cost .short').count(), 0)
  assert.deepEqual(await read(), b)
  await shot('kiwi-locked')
  await page.tap('#spin')
  const result = spin(b)
  assert.deepEqual(await read(), b)
  assert.equal(result.hits[0].paid, 103)
  // Start all six checks together so saving one screenshot cannot hide the next effect.
  await Promise.all([
    [4, '+32 Flavor'],
    [2, '+3 Basket'],
    [3, 'Wild'],
    [1, '+50% Concentrate'],
    [0, '×4 Zest'],
    [5, '×2.5 Royal'],
  ].map(([f, label]) => effect(f, label)))
  await page.waitForSelector('#spin:not(.busy)')
  assert.deepEqual(await read(), b)
  assert.equal(await page.locator('.signature').count(), 0)
  await page.tap('#last')
  const text = await page.innerText('.details')
  for (const part of ['Zest ×4', 'Royal Fortune ×2.5', 'Kiwi Flavor', 'Wild Cherry'])
    assert(text.includes(part))
  await shot('powers-receipt')
  // Two locked Kiwis share neighbors. Four locked baskets and one landing
  // basket supply Lemons to the same challenge meter.
  const grouped = createGame(52)
  spin(grouped)
  for (const i of [1, 2, 3]) {
    hold(grouped, i)
    grouped.wheels[i].tiers.fill(1)
  }
  grouped.wheels[1].strip[slot(grouped.wheels[1], 0)] = 4
  grouped.wheels[2].strip[slot(grouped.wheels[2], 1)] = 4
  grouped.wheels[2].tiers[slot(grouped.wheels[2], 1)] = 2
  grouped.wheels[5].tiers[1] = 1
  await load(grouped)
  await page.click('#accept')
  // Capture the launch frame even when WebGL rendering takes longer than the flight.
  await page.evaluate(() => {
    window.batches = []
    new MutationObserver((records) => {
      const nodes = records.flatMap((record) => Array.from(record.addedNodes))
      const labels = nodes.filter((el) => el.matches('.signature')).map((el) => el.ariaLabel)
      const origins = nodes.filter((el) => el.matches('.power-fruit')).map((el) => el.style.left + ',' + el.style.top)
      if (labels.length || origins.length) window.batches.push({ labels, origins })
    }).observe(document.querySelector('#popups'), { childList: true })
  })
  await page.click('#spin')
  assert.deepEqual(spin(grouped, 80).flavor, [6, 0, 10, 2, 3, 0])
  await effect(4, '+21 Flavor', 'grouped-flavor')
  await effect(2, '+5 Basket', 'grouped-baskets')
  const batches = await page.evaluate(() => window.batches)
  assert.deepEqual(batches.map((batch) => batch.labels), [['+21 Flavor'], ['+5 Basket']])
  assert.equal(batches[1].origins.length, 5)
  assert.equal(new Set(batches[1].origins).size, 5)
  await page.click('#skip')
  await page.waitForSelector('#spin:not(.busy)')
  assert.equal(await page.locator('.signature, .power-fruit').count(), 0)
  assert.deepEqual(await read(), grouped)
  assert.deepEqual(errors, [])
  console.log('Reel map, lock forecasts, six power effects and receipt passed.')
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
  await server.close()
}
