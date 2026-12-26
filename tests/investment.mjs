import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { checkDialog } from './dialog.mjs'

const { module: { createGame } } = await runnerImport('./src/engine/game.ts')
const { module: { offeredCards } } = await runnerImport('./src/engine/levels.ts')
const { module: { levelFruit } } = await runnerImport('./src/engine/modules.ts')
function jackpot(hard) {
  let seed = 1
  while (levelFruit({ seed, cards: Array(4) }) !== 5) seed++
  const g = createGame(seed, hard)
  g.sound = false
  g.levelTasks = g.stats.completed = 6
  g.levelSpins = 20
  g.levelScore = hard ? 120000 : 19107
  g.stats.spins = 100
  g.coins = 30012
  for (let i = 1; i < 5; i++) g.cards = [...g.cards, offeredCards(g)[0]]
  return g
}

await mkdir('.artifacts', { recursive: true })
const server = process.argv[2] ? null : await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  for (const hard of [false, true]) {
    const name = hard ? 'hard' : 'normal'
    const viewport = hard ? { width: 375, height: 667 } : { width: 1280, height: 800 }
    const page = await browser.newPage({ viewport })
    const errors = []
    page.on('pageerror', e => errors.push(String(e)))
    page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
    page.setDefaultTimeout(15000)
    const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')))
    const shot = part => page.screenshot({path: '.artifacts/' + name + '-' + part + '.png'})
    await page.goto(process.argv[2] || server.resolvedUrls.local[0])
    await page.waitForSelector('main:not([inert])')
    await page.evaluate(g => localStorage.setItem('juice-rush.v1', JSON.stringify(g)), jackpot(hard))
    await page.reload()
    try {
      await page.waitForSelector('.investment-show canvas.playing')
      await checkDialog(page)
      await page.waitForTimeout(hard ? 3300 : 6600)
      await shot('pile')
      assert.equal((await save()).coins, 30012)
      if (hard) await page.click('#skip-investment')
      await page.waitForSelector('[data-roll]')
      await checkDialog(page)
      await shot('odds')
      assert.match(await page.innerText('.coin-preview'), hard ? /760 allowance \+ 320 carried over/ : /900 allowance \+ 192 carried over/)
      assert.match(await page.innerText('.coin-preview'), /4\/5 coin boosts/)
      assert.match(await page.innerText('#modal'), /Epic guaranteed.*Collect 3 or more for Legendary/)
      assert.match(await page.innerText('#modal'), /lowered the target from 5 to 3/)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.reload()
      await page.click('[data-roll]')
      await page.waitForSelector('[data-module]')
      const roll = (await save()).levelRoll
      assert.equal(roll.coinBoosts, 4)
      assert(roll.rank >= 2)
      await page.reload()
      await page.waitForSelector('[data-module]')
      assert.deepEqual((await save()).levelRoll, roll)
      await page.click('[data-module]')
      if (await page.locator('[data-focus]').count()) await page.click('[data-focus]')
      await page.click('[data-install]:enabled')
      await page.waitForSelector('[data-card]')
      assert.equal((await save()).coins, 30012)
      await page.click('[data-card]')
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('juice-rush.v1')).cards.length === 5)
      assert.equal((await save()).coins, hard ? 1080 : 1092)
      assert.deepEqual(errors, [])
      console.log(name, 'animation, odds, saved roll, installation and next wallet passed')
    } catch (e) {
      console.error(errors, (await page.innerText('#modal')).slice(0, 500))
      await shot('error')
      throw e
    } finally { await page.close() }
  }
} finally {
  await browser.close()
  await server?.close()
}
