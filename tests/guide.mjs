import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ reducedMotion: 'reduce' })
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.setDefaultTimeout(7500)
const dialog = page.locator('#modal')
const read = () => page.evaluate(() => localStorage.getItem('juice-rush.v1'))
const shot = name => dialog.screenshot({ path: '.artifacts/rules-' + name + '.png' })
const fits = async name => assert(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth), name)
try {
  await mkdir('.artifacts', { recursive: true })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#spin:enabled')
  const start = await read()
  for (const [width, height] of [[1366, 900], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height })
    await page.click('#help')
    await shot('home-' + width)
    await fits('overview ' + width)
    await page.click('[data-step="1"]')
    assert.match(await dialog.locator('.rule-caption').innerText(), /Collect 2 Kiwi juice/)
    await page.click('[data-step="2"]')
    assert.equal(await dialog.locator('.focus-fruit').count(), 3)
    const links = await dialog.locator('.rule-index a').evaluateAll(nodes => nodes.map(n => n.hash))
    assert.equal(links.length, 9)
    for (const href of links) {
      await page.click('.rule-index a[href="' + href + '"]')
      if (href === '#rules/tasks') {
        await shot('tasks-' + width)
        for (const n of [1, 2, 3]) {
          await page.click('[data-cross="' + n + '"]')
          assert.equal(await dialog.locator('.focus-fruit b').innerText(), '×' + n)
          assert((await dialog.locator('.rule-count').innerText()).includes((5 + n) + '/8'))
        }
      }
      for (const summary of await dialog.locator('summary').all()) await summary.click()
      await fits(href + ' ' + width)
      if (width === 390) {
        for (const button of await dialog.locator('[data-open], [data-guide]').all()) {
          await button.click()
          await page.waitForSelector('.rules-return')
          await fits('linked from ' + href)
          await page.click('.rules-return')
          assert(await dialog.locator('.rule-home').isVisible())
        }
        if (href === '#rules/tasks') {
          assert.equal(await dialog.locator('details[open]').count(), 3)
          assert.equal(await dialog.locator('.focus-fruit b').innerText(), '×3')
        }
      }
      await page.click('.rule-home')
    }
    await page.keyboard.press('Escape')
    await page.click('#task-help')
    await page.waitForSelector('#modal[open] .rule-result')
    assert.equal(await dialog.locator('h2').innerText().then(s => s.toLowerCase()), 'active tasks')
    await page.click('#close')
    assert.equal(await read(), start)
  }
  const { module: { createGame } } = await runnerImport('./src/engine/game.ts')
  const { module: { offeredCards, rulesFor } } = await runnerImport('./src/engine/levels.ts')
  const g = createGame(1)
  g.stats.spins = g.levelSpins = 20
  g.cards=[offeredCards(g)[0]]
  g.levelSpins=0
  await page.evaluate(game => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), g)
  await page.reload()
  await page.waitForSelector('#spin:enabled')
  await page.focus('#task-help')
  await page.keyboard.press('Space')
  await page.waitForSelector('#modal[open] .rule-result')
  assert.deepEqual(await dialog.locator('.rule-count b').allTextContents(),
    ['2 × ' + (rulesFor(g).cost[4]-2) + ' = ' + 2 * (rulesFor(g).cost[4]-2), '+2 → 7/8'])
  await page.click('.rule-links a[href="#rules/lines"]')
  assert.equal(await dialog.locator('.rule-values b').count(), 6)
  await page.goto(server.resolvedUrls.local[0] + '#rules/tasks')
  await page.reload()
  await page.waitForSelector('#modal[open] .rule-result')
  assert.deepEqual(JSON.parse(await read()), g)
  assert.deepEqual(errors, [])
  console.log('Rules, task example, level pricing and return navigation passed.')
} finally {
  await browser.close()
  await server.close()
}
