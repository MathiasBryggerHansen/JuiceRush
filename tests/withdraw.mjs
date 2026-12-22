import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'

const {
  module: { createGame, spin, withdrawWheel, juiceWheel, lockPreview, cost, combinations, affordable },
} = await runnerImport('./src/engine/game.ts')
const { module: { loadLevel } } = await runnerImport('./src/fx/pour.ts')
await mkdir('.artifacts', { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true })
page.setDefaultTimeout(7500)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')))
const shot = (name) => page.screenshot({ path: '.artifacts/drain-' + name + '.png' })
const click = (selector) => page.locator(selector).click()
const wheel = '.hold[data-i="4"]'
const done = () => page.waitForSelector('#console:not([inert])')
try {
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#spin:enabled')
  for (const phone of [false, true]) {
    if (phone) {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
    }
    const size = phone ? 'phone' : 'desktop'
    const g = createGame(123)
    g.juice = [65, 675, 116, 75, 253, 0]
    g.lines = [0, 2, 3]
    const board = [
      [4, 1, 2],
      [2, 3, 4],
      [3, 2, 4],
      [3, 0, 0],
      [0, 5, 1],
      [1, 4, 3],
      [0, 1, 1],
    ]
    const tiers = [
      [0, 0, 0],
      [2, 0, 1],
      [0, 0, 0],
      [2, 4, 0],
      [1, 0, 1],
      [0, 0, 0],
      [0, 0, 0],
    ]
    g.wheels.forEach((w, i) => {
      for (const [k, f] of board[i].entries()) {
        const j = w.strip.indexOf(f, k)
        if (j >= 0) [w.strip[k], w.strip[j]] = [f, w.strip[k]]
        w.tiers[k] = tiers[i][k]
      }
    })
    assert.deepEqual(cost(g), [5, 4, 2, 4, 6, 0])
    assert.equal(combinations.filter((l) => affordable(g, l)).length, 10)
    await page.evaluate((game) => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), g)
    await page.reload()
    await page.waitForSelector('#spin:enabled')
    await shot('choice-' + size)
    // Sample the fresh Grape away from the badges and animated rim.
    const cell = await page.locator('.cell[data-i="2"][data-r="1"]').boundingBox()
    const fruit = () => page.screenshot({ clip: {
      x: cell.x + cell.width * 0.25, y: cell.y + cell.height * 0.2,
      width: cell.width * 0.5, height: cell.height * 0.3,
    } })
    // Reduced motion keeps the opening bounce out of the pixel comparison.
    const original = phone && await fruit()
    await click('#withdraw')
    assert.equal(await page.locator('.hold.can-drain').count(), 7)
    assert.equal(await page.locator('.hold.can-drain .treasure').count(), 7)
    assert.match(await page.locator(wheel).getAttribute('aria-label'), /Drain wheel 5 for \d+ coins/)
    assert(await page.locator('#holds').evaluate((row) =>
      [...row.children].every((button) =>
        button.getBoundingClientRect().bottom <= row.getBoundingClientRect().bottom + 1 &&
        button.scrollWidth <= button.clientWidth && button.scrollHeight <= button.clientHeight,
      ),
    ), 'Drain amounts must fit inside the control row')
    assert.equal(await page.locator('.gauge.reclaim').count(), 21)
    assert.equal(await page.locator('.gauge.inactive').count(), 0)
    assert(await page.locator('#withdraw .x').isVisible())
    await shot('all-' + size)
    if (phone) assert(original.equals(await fruit()), 'Drain preview changed the fruit')
    await page.locator(wheel).hover()
    assert.equal(await page.locator('.tank:last-child .spend').textContent(), '')
    assert.match(await page.locator('#spin').innerText(), /coins/i)
    assert.deepEqual(await read(), g)
    assert.match(await page.locator('#cost h3').innerText(), /collect/i)
    assert.deepEqual(await page.locator('#cost span').allTextContents(), ['+8', '+4', '+4', '+6', '+7', '+0'])
    await shot('preview-' + size)
    await page.keyboard.press('Escape')
    assert.deepEqual(await read(), g)
    await click('#withdraw')
    await click('#withdraw .x')
    assert.equal(await page.locator('.can-drain').count(), 0)
    assert.deepEqual(await read(), g)
    await click('#juice')
    if (phone) assert(original.equals(await fruit()), 'Pump preview changed the fruit')
    await click('#withdraw')
    assert(await page.locator('#juice .x').isHidden())
    assert(await page.locator('#withdraw .x').isVisible())
    if (phone) await page.locator(wheel).tap()
    else await click(wheel)
    withdrawWheel(g, 4)
    assert.deepEqual(await read(), g)
    if (!phone) {
      await page.waitForTimeout(510)
      await shot('animation')
    }
    await done()
    await shot('dry-' + size)
    assert.equal(await page.locator('.gauge.inactive').count(), 3)
    assert.equal(await page.locator('.tank:last-child strong').textContent(), '0')
    assert.equal(combinations.filter((l) => affordable(g, l)).length, 10)
    assert(await page.locator('#withdraw').isDisabled())
    await page.reload()
    await page.waitForSelector('#spin:enabled')
    assert.deepEqual(await read(), g)
    await click('.cell[data-i="4"][data-r="1"]')
    assert.match(await page.locator('.inspector').innerText(), /Shrivelled/)
    const artwork = await page.locator('.identify.dry .fruit').evaluate((fruit) => {
      const style = getComputedStyle(fruit)
      return [style.backgroundImage, style.backgroundPosition, style.filter]
    })
    assert.match(artwork[0], /fruit-drained/)
    assert.equal(artwork[1], '100% 100%')
    assert.equal(artwork[2], 'none')
    await click('#close')
    await click('#juice')
    assert(await page.locator('#withdraw').isDisabled())
    assert.equal(await page.locator('.gauge.forecast[data-wheel-index="4"]').count(), 2)
    assert.deepEqual(await page.locator('.gauge[data-wheel-index="4"] .tier-source').allTextContents(), ['Dry', 'Dry'])
    const select = () => phone ? page.locator(wheel).tap() : click(wheel)
    await select()
    assert.deepEqual(await read(), g)
    assert(await page.locator('#cancel-pump').isVisible())
    const plan = lockPreview(g, 4)
    assert.deepEqual(await page.locator('.tank .spend').allTextContents(),
      g.juice.map((balance, f) => balance === plan.juice[f] ? '' : '−' + (balance - plan.juice[f])))
    assert(await page.locator('.tank.forecast .glass').evaluateAll((bars) =>
      bars.length === 2 && bars.every(bar => parseFloat(getComputedStyle(bar, '::after').width) > 0)))
    const stripes = await page.locator('.tank.forecast').evaluateAll((tanks) =>
      tanks.map(({ dataset, style }) => ({
        fruit: Number(dataset.tank),
        left: parseFloat(style.getPropertyValue('--filled')) - parseFloat(style.getPropertyValue('--spent')),
      })))
    for (const { fruit, left } of stripes)
      assert(Math.abs(left - 100 * loadLevel(plan.juice[fruit])) < 0.001, 'Stripes must end at the post-Pump level')
    await shot('pump-confirm-' + size)
    await page.locator('#cancel-pump').tap()
    assert.equal(await page.locator('.tank.forecast').count(), 0)
    assert.equal(await page.locator('.tank strong[data-after]').count(), 0)
    assert.deepEqual(await read(), g)
    await click('#juice')
    if (phone) {
      await select()
      await page.locator('#tanks').tap()
      assert.equal(await page.locator('.tank.forecast').count(), 0)
      assert.deepEqual(await read(), g)
      await click('#juice')
      await select()
      await select()
    } else {
      await page.locator(wheel).press('Enter')
      await page.keyboard.press('Escape')
      assert.equal(await page.locator('.tank.forecast').count(), 0)
      assert.deepEqual(await read(), g)
      await click('#juice')
      await page.locator(wheel).press('Space')
      assert(await page.locator('#cancel-pump').isVisible())
      await page.keyboard.press('Space')
    }
    juiceWheel(g, 4)
    if (!phone) await click('#skip')
    await done()
    assert.deepEqual(await read(), g)
    assert.deepEqual(await page.locator('.tank strong').allTextContents(), plan.juice.map(String))
    assert.equal(await page.locator('.gauge.inactive').count(), 1)
    assert(await page.locator('#withdraw').isDisabled())
    assert(await page.locator('#juice').isDisabled())
    assert.deepEqual(g.locks, [])
    await page.reload()
    await page.waitForSelector('#spin:enabled')
    assert(await page.locator('#withdraw').isDisabled())
    assert(await page.locator('#juice').isDisabled())
    assert.equal(g.juice[5], 0)
    await click('#spin')
    await click('#skip')
    await page.waitForSelector('#spin:not(.busy)')
    spin(g)
    assert.deepEqual(await read(), g)
    assert(await page.locator('#withdraw').isEnabled())
    assert(await page.locator('#juice').isEnabled())
  }
  // With the level discount a Tier 4 Cherry costs 540. The round tank spans
  // two different Overflow bands between 812 and 272.
  const high = createGame(1)
  high.cards = [['pumpUp', 'Grape']]
  high.stats.spins = 20
  high.wheels[0].tiers[0] = 3
  high.juice[3] = 812
  await page.evaluate(game => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), high)
  await page.reload()
  await page.waitForSelector('#spin:enabled')
  await click('#juice')
  await click('.hold[data-i="0"]')
  const cherry = page.locator('[data-tank="3"]')
  assert.equal(await cherry.locator('.spend').textContent(), '−540')
  assert.equal(await cherry.locator('strong').getAttribute('data-after'), '272')
  const projected = await cherry.evaluate(t => t.style.getPropertyValue('--after-level'))
  assert.equal(projected, '24.8%')
  assert(await cherry.locator('.liquid').evaluate(el => parseFloat(getComputedStyle(el, '::after').height) > 0))
  assert.equal((await read()).juice[3], 812)
  await click('.hold[data-i="0"]')
  await done()
  assert.equal((await read()).juice[3], 272)
  assert.equal(await cherry.evaluate(t => t.style.getPropertyValue('--level')), projected)
  assert.equal(await cherry.evaluate(t => t.style.getPropertyValue('--after-level')), '')
  assert.deepEqual(errors, [])
  console.log('Passed desktop and mobile withdrawal, cancellation, recovery, revival and per-turn limits.')
} finally {
  if (errors.length) console.error(errors.slice(0, 3))
  await browser.close()
  await server.close()
}
