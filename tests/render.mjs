import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'

const { module: { createGame, regularTicket, spin: roll } } = await runnerImport('./src/engine/game.ts')
const { module: { introDuration } } = await runnerImport('./src/fx/marquee.ts')
const game = { ...createGame(273), sound: false }
game.wheels.forEach((wheel, i) => wheel.tiers.fill(i % 5 + 1))
// Two baskets supply three Cherries and Lemons to tasks while the unselected Juice Line leaves the Orange tank alone.
game.lines = [0, 1, 3]
game.wheels[5].tiers[1] = 3
game.tasks[0].goal = 100 // Keep the high-tier flight below completion.
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript((g) => localStorage.setItem('juice-rush.v1', JSON.stringify(g)), game)
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T10:00:20Z'))
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('main:not([inert])')
  // The muted opening still owns the reels until the last wave has settled.
  const spin = page.locator('#spin')
  assert(await spin.isDisabled())
  assert(await page.locator('#juice').isDisabled())
  assert.equal(await page.locator('#withdraw').count(), 0)
  assert(await page.locator('.line').first().isEnabled())
  const panels = page.locator('.screen-cue:visible')
  const frames = () => panels.evaluateAll(nodes => nodes.map(node => node.toDataURL()))
  let first
  for (let i = 0; i < introDuration * 10 - 1; i++) {
    await page.clock.fastForward(100)
    if (i === 9) {
      assert.equal(await page.locator('main').getAttribute('data-show'), 'intro')
      first = await frames()
      assert.equal(first.length, 5)
    }
    if (i === 16) {
      const next = await frames()
      assert.equal(next.length, first.length)
      assert(next.every((frame, j) => frame !== first[j]), 'All five intro screens should animate')
    }
  }
  assert(await spin.isDisabled())
  await page.keyboard.press('Space')
  await spin.dispatchEvent('click')
  assert(await page.locator('#skip').isHidden())
  await page.clock.runFor(250)
  assert(await spin.isEnabled())
  assert.equal(await panels.count(), 0)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')).stats.spins), 0)

  // Count actual WebGL draws per simulated display refresh, independently of machine speed.
  await page.evaluate(() => {
    const canvas = document.querySelector('#stage canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    window.draws = 0
    const weather = document.querySelector('#weather').getContext('2d')
    const clear = weather.clearRect.bind(weather)
    window.weatherFrames = 0
    weather.clearRect = (...args) => {
      window.weatherFrames++
      clear(...args)
    }
    for (const method of ['drawElements', 'drawArrays']) {
      const draw = gl[method].bind(gl)
      gl[method] = (...args) => {
        window.draws++
        return draw(...args)
      }
    }
  })
  async function sample() {
    await page.clock.fastForward(50)
    await page.evaluate(() => (window.draws = window.weatherFrames = 0))
    const counts = []
    for (let i = 0; i < 60; i++) {
      await page.clock.fastForward(17)
      const n = await page.evaluate(() => {
        const draws = window.draws
        window.draws = 0
        return draws
      })
      if (n) counts.push(n)
    }
    const frames = await page.evaluate(() => window.weatherFrames)
    assert(frames >= 29 && frames <= 32, 'Expected 30 FPS weather, got ' + frames)
    return counts
  }
  const idle = await sample()
  assert(idle.length >= 29 && idle.length <= 32, 'Idle frames ' + idle.length)
  assert(Math.max(...idle) < 40, 'Expected batched fruit draws, got ' + Math.max(...idle))
  await page.locator('.line').first().dispatchEvent('pointerenter', { pointerType: 'mouse' })
  const previewFrames = await sample()
  assert(previewFrames.length >= 58, 'Payline preview frames ' + previewFrames.length)
  await page.locator('#lines > div').dispatchEvent('pointerleave', { pointerType: 'mouse' })
  const settled = await sample()
  assert(settled.length >= 29 && settled.length <= 32, 'Settled frames ' + settled.length)
  // During the juice flight, the board must stay clear of Legendary outlines.
  await page.locator('#spin').dispatchEvent('click')
  await page.clock.runFor(280)
  const counter = page.locator('.task .counter span').first()
  assert.equal(await counter.textContent(), 'Total 0/100')
  assert.equal(await page.locator('.cell.wanted, .cell.secured').count(), 0)
  // The basket releases its fruit on the music cue. Advance the paused
  // clock to that frame before measuring the flight and task counter.
  const launch = page.locator('[data-power-fx="2"]')
  for (let frame = 0; frame < 60 && !(await launch.count()); frame++) {
    await page.clock.runFor(50)
  }
  const baskets = await page.evaluate(() => ({
    labels: Array.from(document.querySelectorAll('[data-power-fx="2"]'), (el) => el.ariaLabel),
    origins: Array.from(document.querySelectorAll('.power-fruit'), (el) => el.style.left + ',' + el.style.top),
  }))
  assert.deepEqual(baskets.labels, ['+6 Basket'])
  assert.equal(baskets.origins.length, 6)
  assert.equal(new Set(baskets.origins).size, 2)
  await page.clock.runFor(230)
  assert.equal(await page.locator('.cell.wanted, .cell.secured').count(), 0)
  await page.clock.runFor(300)
  assert.equal(await counter.textContent(), 'Total ' + regularTicket(game).collected[3] + '/100')
  // With the clock still paused, reduced motion should need no intro frames.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await page.waitForSelector('main:not([inert])')
  assert(await spin.isEnabled())
  assert.deepEqual(errors, [])
  console.log('Passed idle, payline preview and idle recovery with 21 upgraded fruit.')

  // Simulate a slow animated preview on a 3x phone, then return to idle.
  const phone = await browser.newPage({
    viewport: { width: 360, height: 616 }, deviceScaleFactor: 3, isMobile: true, reducedMotion: 'reduce',
  })
  phone.on('pageerror', (error) => errors.push(error.message))
  await phone.clock.install({ time: new Date('2026-01-01T10:00:00Z') })
  await phone.clock.pauseAt(new Date('2026-01-01T10:00:20Z'))
  await phone.goto(server.resolvedUrls.local[0])
  await phone.waitForSelector('main:not([inert])')
  const width = () => phone.locator('#stage canvas').evaluate((c) => [c.width, c.clientWidth])
  await phone.clock.fastForward(50)
  assert.deepEqual(await width(), [1080, 360])
  await phone.locator('.line').first().dispatchEvent('pointerenter', { pointerType: 'mouse' })
  for (let i = 0; i < 23; i++) await phone.clock.fastForward(50)
  assert.deepEqual(await width(), [900, 360])
  await phone.locator('#lines > div').dispatchEvent('pointerleave', { pointerType: 'mouse' })
  await phone.clock.fastForward(50)
  assert.deepEqual(await width(), [1080, 360])
  assert.deepEqual(errors, [])
  console.log('Passed adaptive WebGL resolution on a 3x phone.')

  const checkCabinet = async () => {
    const layout = await phone.evaluate(() => {
      const rect = (selector) => document.querySelector(selector).getBoundingClientRect()
      const middle = document.querySelector('#tasks').hidden ? '#legendary' : '#tasks'
      const rows = ['header', '#tanks', '#machine', middle, '#deck', '#spin', 'footer'].map(rect)
      const board = rect('#board')
      return {
        fits: document.documentElement.scrollHeight === innerHeight &&
          document.documentElement.scrollWidth === innerWidth && rows.at(-1).bottom <= innerHeight + 0.1,
        separate: rows.every((row, i) => !i || row.top >= rows[i - 1].bottom - 0.1),
        // The glass spans the full cabinet less the two rim and socket insets.
        fullWidth: Math.abs(board.width - innerWidth * (0.962 - 2 * 0.0065)) < 1 &&
          Math.abs(board.x + board.width / 2 - innerWidth / 2) < 1,
        board: [board.x, board.y, board.width, board.height],
      }
    })
    assert(layout.fits && layout.separate && layout.fullWidth, JSON.stringify(layout))
    return layout.board
  }
  const board = await checkCabinet()
  const danger = createGame(13)
  danger.sound = false
  danger.juice[5] = 2400
  roll(danger)
  await phone.evaluate((g) => localStorage.setItem('juice-rush.v1', JSON.stringify(g)), danger)
  await phone.reload()
  await phone.waitForSelector('main:not([inert]) #legendary:not([hidden])')
  assert.deepEqual(await checkCabinet(), board)
  for (const [width, height] of [[375, 600], [412, 732], [390, 844]]) {
    await phone.setViewportSize({ width, height })
    await phone.clock.fastForward(50)
    await checkCabinet()
    assert(await phone.locator('#risk').evaluate((el) => el.scrollHeight <= el.clientHeight + 1))
  }
  assert.deepEqual(errors, [])
  console.log('Passed single-screen portrait layout and stable reels during overflow.')

  // Use real navigation timing here. Playwright's paused clock hides reload entries.
  const refresh = await browser.newPage({ reducedMotion: 'reduce' })
  refresh.on('pageerror', (error) => errors.push(error.message))
  await refresh.goto(server.resolvedUrls.local[0])
  await refresh.waitForSelector('#spin:enabled')
  const saved = await refresh.evaluate(() => localStorage.getItem('juice-rush.v1'))
  await refresh.emulateMedia({ reducedMotion: 'no-preference' })
  // Hold a future upgrade sheet in flight. The saved base fruit must still be playable.
  const upgrade = refresh.waitForEvent('request', r => r.url().includes('fruit-tier5-'))
  let release
  const held = new Promise(resolve => { release = resolve })
  await refresh.route('**/fruit-tier5-*.webp', async route => {
    await held
    await route.continue()
  })
  try {
    await refresh.reload({ waitUntil: 'domcontentloaded' })
    await upgrade
    await refresh.waitForSelector('main:not([inert])')
    assert(await refresh.locator('#spin').isEnabled())
    assert.equal(await refresh.locator('main').getAttribute('data-show'), null)
    assert.equal(await refresh.evaluate(() => localStorage.getItem('juice-rush.v1')), saved)
  } finally {
    release()
  }
  await refresh.waitForLoadState()
  assert.deepEqual(errors, [])
  console.log('Passed immediate reload with a delayed upgrade sheet.')
} finally {
  await browser.close()
  await server.close()
}
