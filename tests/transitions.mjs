import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import ts from 'typescript'
import { preview, runnerImport } from 'vite'

const {
  module: { createGame, spin },
} = await runnerImport('./src/engine/game.ts')
const {
  module: { offeredCards },
} = await runnerImport('./src/engine/levels.ts')
const {
  module: { mixPlan },
} = await runnerImport('./src/fx/mix.ts')
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
await mkdir('.artifacts', { recursive: true })
const cases = [
  [1, 0],
  [1, 1],
  [1, 2],
  [1, 3],
  [1, 4],
  [2, 0],
  [3, 0],
  [4, 0],
  [5, 0],
  [6, 0],
  [7, 0],
  [8, 0],
  [9, 0],
  [10, 0],
]
function setup(level, turn) {
  const g = createGame(1)
  g.sound = false
  g.coins = 3000
  g.levelTasks = g.stats.completed = 6
  for (let i = 1; i < level; i++) {
    g.levelScore = 1000000
    g.levelSpins = 20
    g.stats.spins += 20
    g.cards = [...g.cards, offeredCards(g)[0]]
  }
  g.levelScore = g.levelTasks = 0
  g.levelSpins = turn
  g.stats.spins += turn
  return g
}
// Sample the cutout without the animated spray or the timing jitter of real spins.
async function checkCurl() {
  const page = await browser.newPage()
  const source = await readFile('./src/render/mixMask.ts', 'utf8')
  const code = ts.transpile(source, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext })
  const samples = await page.evaluate(async (url) => {
    const { MixMask } = await import(url)
    const masks = new MixMask()
    return [1.6, 3.5, 10].flatMap((aspect) =>
      [0.35, 0.5, 0.65].map((progress) => {
        const canvas = masks.draw('surf', progress, 0.18, 1, false, aspect)
        const { width, height } = canvas
        const { data } = canvas.getContext('2d').getImageData(0, 0, width, height)
        let columns = 0,
          depth = 0
        // Inside the curl, each column crosses water, then air, then water again.
        for (let x = 0; x < width; x++) {
          let wet = false,
            gap = 0
          for (let y = 0; y < height; y++) {
            const filled = data[4 * (y * width + x) + 3] > 127
            if (wet && !filled) gap++
            if (filled && gap) {
              columns++
              depth = Math.max(depth, gap)
              break
            }
            wet ||= filled
          }
        }
        return { span: (columns * aspect * height) / width, depth }
      }),
    )
  }, 'data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
  await page.close()
  for (const key of ['span', 'depth']) {
    const values = samples.map((s) => s[key])
    assert(Math.min(...values) > 0 && Math.max(...values) - Math.min(...values) < 5, `Curl ${key} changed: ${values}`)
  }
}
async function run(mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 384, height: 658 } : { width: 1280, height: 800 },
    reducedMotion: 'reduce',
    isMobile: mobile,
    hasTouch: mobile,
  })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  const name = mobile ? 'phone' : 'pc'
  const ready = () => page.waitForSelector('#spin:enabled')
  const tooltips = page.locator('body [title], svg title')
  await page.goto(process.argv[2] || server.resolvedUrls.local[0])
  await ready()
  await page.evaluate(() =>
    localStorage.setItem('juice-rush.guide', JSON.stringify({ enabled: false, learned: [] })),
  )
  for (const [level, turn] of cases) {
    const g = setup(level, turn)
    const { kind } = mixPlan(g.seed, level, turn)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.evaluate((g) => localStorage.setItem('juice-rush.v1', JSON.stringify(g)), g)
    await page.reload()
    await ready()
    assert.equal(await tooltips.count(), 0, 'No native tooltips between spins')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    assert(spin(g))
    if (mobile) await page.tap('#spin')
    else await page.click('#spin')
    const main = await page.waitForSelector('main[data-show="spin"]')
    assert.equal(await main.getAttribute('data-transition'), kind)
    await page.waitForTimeout(1060)
    assert.equal(await page.locator('.screen-cue:visible').count(), 5)
    assert.equal(await tooltips.count(), 0, 'No native tooltips during spins')
    await page.screenshot({ path: '.artifacts/mix-' + name + '-' + level + '-' + turn + '.png' })
    if (await page.isVisible('#skip')) await page.click('#skip')
    await ready()
    assert.equal(await main.getAttribute('data-transition'), null)
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')))
    assert.deepEqual(saved, g)
    console.log(name, level, turn, kind)
  }
  await page.close()
}
try {
  await checkCurl()
  await run(true)
  await run(false)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
