import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'
import { checkDialog, reveal } from './dialog.mjs'
const { module: { createGame, hold, toggleLine, juiceWheel } } = await runnerImport('./src/engine/game.ts')
const { module: { spinOdds } } = await runnerImport('./src/engine/spinOdds.ts')
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ hasTouch: true })
  const errors = []
  page.on('pageerror', e => { errors.push(e); console.error(e) })
  page.on('console', m => { if (m.type() === 'error') console.error(m.text()) })
  page.setDefaultTimeout(20000)
  const g = createGame(52)
  g.juice[1] = 500
  g.juice[5] = 200
  g.sound = false
  await page.addInitScript(game => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), g)
  await page.goto(process.env.ODDS_URL ?? server.resolvedUrls.local[0])
  const odds = async (board = g) => {
    await page.waitForSelector('#spin-odds:not([hidden])')
    await page.waitForFunction(() => document.querySelector('#spin-odds strong').textContent.includes('%'))
    assert.equal(await page.locator('#spin-odds strong').textContent(), Number((spinOdds(board) * 100).toFixed(2)) + '%')
  }
  await odds()
  for (const [width, height] of [[1280,800],[390,844],[375,600],[320,568],[844,390],[568,320],[412,732]]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(250)
    await page.screenshot({path: '.artifacts/odds-' + width + '.png'})
    const fits = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('#risk,#spin-area,#spin-odds,#tanks,.tank-odds,#juice,#spin,footer')]
      return boxes.filter(b => b.scrollWidth > b.clientWidth + 2 || b.scrollHeight > b.clientHeight + 2 ||
        b.getBoundingClientRect().bottom > innerHeight + 1).map(b => [b.id || b.className,b.scrollWidth,b.clientWidth,b.scrollHeight,b.clientHeight])
    })
    assert.deepEqual(fits, [], `Controls must fit at ${width} × ${height} · ${JSON.stringify(fits)}`)
    const pump = await page.locator('#juice').boundingBox()
    const spin = await page.locator('#spin').boundingBox()
    for (const key of ['width', 'height', 'y'])
      assert(Math.abs(pump[key] - spin[key]) < .1, `Pump and Spin must match in ${key} at ${width} × ${height}`)
    const tank = page.locator('[data-tank="1"]')
    assert.match(await tank.innerText(), /16%/)
    await tank.tap()
    await reveal(page, page.locator('.tank-table'))
    assert.match(await page.locator('.tank-table [aria-current]').innerText(),/500.*12%.*16%/s)
    await checkDialog(page)
    await page.screenshot({path: '.artifacts/odds-table-' + width + '.png'})
    await page.locator('#close').tap()
  }
  await page.locator('[data-tank="1"]').press('Space')
  await page.waitForSelector('dialog.tank-details[open]')
  await page.locator('#close').tap()
  await page.locator('#juice').tap()
  await page.locator('.hold').first().tap()
  const projected = structuredClone(g)
  juiceWheel(projected, 0)
  await odds(projected)
  assert.match(await page.locator('[data-tank="1"] .tank-odds').textContent(), /↓ 8%/)
  await page.screenshot({path: '.artifacts/odds-pump.png'})
  await page.locator('#cancel-pump').tap()
  await odds()
  await page.locator('#spin-odds').tap()
  assert.match(await page.locator('#next-chance').innerText(), /%/)
  await page.locator('#close').tap()
  await page.locator('.hold').first().tap()
  hold(g,0)
  await odds()
  await page.locator('.line').nth(3).tap()
  toggleLine(g,3)
  await odds()
  assert.deepEqual(errors, [])
  console.log('Passed desktop, portrait and landscape odds, tank thresholds, locks and lines.')
} finally {
  await browser.close()
  await server.close()
}
