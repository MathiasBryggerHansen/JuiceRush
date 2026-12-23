import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'
const { module: { createGame, spin } } = await runnerImport('./src/engine/game.ts')
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ reducedMotion: 'reduce' })
page.setDefaultTimeout(20000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
const banner = page.locator('#active-powers')
const phoenixVisible = () => page.locator('#spin').evaluate(button =>
  getComputedStyle(button, '::before').backgroundImage.includes('phoenix'))
async function load(g) {
  await page.evaluate(game => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), g)
  await page.reload()
  await page.waitForSelector('#spin:enabled')
  await banner.waitFor()
}
try {
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#spin:enabled')
  assert.equal(await phoenixVisible(), false)
  const g = createGame(12)
  g.juice[0] = 270
  g.boosts = [0,1,2,3,4,5]
  g.boostTurns = [2,2,2,2,3,1]
  g.lines = [0, 1, 2]
  g.tasks.forEach(t => {
    t.special = true
  })
  g.wheels[0].cooldown = true
  await load(g)
  assert.equal(await phoenixVisible(), true)
  const glow = () => page.locator('#spin').evaluate(button => getComputedStyle(button, '::after').animationName)
  assert.equal(await glow(), 'none')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  assert.equal(await glow(), 'phoenix-fire')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await page.locator('.hold').first().isEnabled(), true)
  assert.match(await banner.innerText(), /last spin/i)
  assert.equal(await page.locator('.wild-aura').count(), 4)
  for (const [width, height] of [[1280,800],[390,844],[320,568],[844,390]]) {
    await page.setViewportSize({width,height})
    await page.waitForTimeout(200)
    await page.screenshot({path: '.artifacts/powers-active-' + width + '.png'})
    assert.equal(await banner.locator(':scope > span').evaluateAll(nodes =>
      nodes.filter(node => node.querySelector('.fruit').offsetWidth || node.querySelector('b').offsetWidth).length), 6)
    const box = await banner.boundingBox()
    const warning = await page.locator('#risk').boundingBox()
    assert(box.x + box.width <= warning.x + 1)
    assert(box.y + box.height <= (await page.locator('#console').boundingBox()).y + 1)
    assert(await banner.evaluate(b => b.scrollWidth <= b.clientWidth + 2))
  }
  assert.equal(await page.locator('.line[data-required], [data-use-line]').count(), 0)
  const cherryPreview = page.locator('.legendary-task .next').first()
  assert.equal(await cherryPreview.textContent(), 'Next +12')
  await page.click('[data-line="3"]')
  assert.equal(await cherryPreview.textContent(), 'Next +15')
  await page.reload()
  await page.waitForSelector('#spin:enabled')
  assert.equal(await page.locator('[data-line="3"]').getAttribute('aria-pressed'), 'true')
  assert.equal(await cherryPreview.textContent(), 'Next +15')
  await banner.click()
  assert.match(await page.innerText('#modal'), /No lock cooldown/)
  await page.click('#close')
  // An old save can finish its Legendary task without selecting the former line.
  const legacy = createGame(12)
  Object.assign(legacy.tasks[0], { special: true, line: 4, goal: 4 })
  legacy.boosts = [1]
  await load(legacy)
  assert.equal(await cherryPreview.textContent(), 'Next +4')
  await page.click('#spin')
  await page.click('#skip')
  await page.waitForSelector('#spin:enabled')
  const result = await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')))
  assert.deepEqual(result.lines, [0, 1, 2])
  assert.equal(result.last.completed[0].fruit, 3)
  assert.deepEqual(result.boosts, [3])
  assert.equal(await phoenixVisible(), true)
  const paused = createGame(52)
  assert(spin(paused).offer)
  paused.boosts = [1,5]
  paused.boostTurns = [0,2,0,0,0,1]
  await load(paused)
  assert.match(await banner.innerText(), /paused/i)
  assert.equal(await phoenixVisible(), false)
  await page.click('#decline')
  assert.match(await banner.innerText(), /active/i)
  assert.equal(await phoenixVisible(), true)
  await page.click('#spin')
  await page.click('#skip')
  await page.waitForSelector('#spin:enabled')
  assert.equal(await banner.locator(':scope > span').count(), 1)
  assert.match(await banner.innerText(), /last spin/i)
  assert.deepEqual(errors, [])
  console.log('Timed powers, pause, countdown and stacked layouts passed.')
} finally {
  await browser.close()
  await server.close()
}
