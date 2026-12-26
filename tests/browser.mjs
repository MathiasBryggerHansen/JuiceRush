import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'

const {
  module: { createGame, spin, hold, cost, regularCollection, regularTicket, juiceWheel,RULES },
} = await runnerImport('./src/engine/game.ts')
await mkdir('.artifacts', { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const base = server.resolvedUrls.local[0]
const errors = []
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
// Sample only the game's output in this isolated test page. This needs no
// microphone, audio files, or access to the computer's volume controls.
await page.addInitScript(() => {
  const connect = AudioNode.prototype.connect
  const start = AudioBufferSourceNode.prototype.start
  window.rolling = 0
  window.music = []
  window.coinCues = []
  window.switches = []
  window.announcements = []
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (Math.abs(this.buffer?.duration - 2.256) < 0.001) {
      window.announcements.push({ clock: this.context, start: args[0] })
    } else if (this.buffer?.numberOfChannels === 2 && this.buffer.duration < 1) {
      window.coinCues.push(Math.round(this.buffer.duration * 1000))
    } else if (this.buffer?.numberOfChannels === 2) {
      const [when, offset] = args
      window.music.push({ duration: this.buffer.duration, delay: when - this.context.currentTime, offset })
    }
    // The mono switch samples are distinct from the 50 ms noise envelope
    // and the looping reel motor. Record their lengths before pitch variation.
    if (this.buffer?.numberOfChannels === 1 && this.buffer.duration < .5 &&
      Math.round(this.buffer.duration * 1000) !== 50)
      window.switches.push(Math.round(this.buffer.duration * 1000))
    if (this.loop && this.buffer.duration === 1) {
      window.rolling++
      this.addEventListener('ended', () => window.rolling--)
    }
    return start.apply(this, args)
  }
  window.audioPeak = 0
  AudioNode.prototype.connect = function (target, ...args) {
    if (target instanceof AudioDestinationNode) {
      const meter = this.context.createAnalyser()
      connect.call(this, meter)
      const samples = new Float32Array(meter.fftSize)
      setInterval(() => {
        meter.getFloatTimeDomainData(samples)
        window.audioPeak = Math.max(window.audioPeak, ...samples)
      }, 30)
    }
    return connect.call(this, target, ...args)
  }
})
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (msg) => {
  if (msg.type() === 'error' || /PixiJS (Error|Warning)|INVALID_OPERATION|INVALID_VALUE/.test(msg.text()))
    errors.push(msg.text())
})
page.on('requestfailed', (req) => errors.push(req.url() + ' ' + req.failure()?.errorText))
page.setDefaultTimeout(15000)
const shot = (name) => page.screenshot({ path: '.artifacts/' + name + '.png' })
const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')))
const load = async (g, opening = false) => {
  await page.evaluate((game) => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), g)
  if (opening) await page.goto(base)
  else await page.reload()
  await page.waitForSelector('#stage canvas')
  await page.waitForSelector('main:not([inert])')
  if (!opening) await page.waitForSelector('#spin:enabled')
}
const click = (selector) => page.locator(selector).first().click()
const text = (selector) => page.locator(selector).first().innerText()
const done = () => page.waitForSelector('#spin:not(.busy)')
async function checkReplacement(index) {
  const task = (await read()).tasks[index]
  const card = page.locator('.task').nth(index)
  assert.equal(await card.getAttribute('data-fruit'), String(task.fruit))
  const label = task.objective ? 'Total' : { collect: 'Total', include: 'Last', match: 'Best' }[task.kind]
  assert.equal(await card.locator('.counter').innerText(), `${label} 0/${task.goal}`)
  assert.equal(await card.locator('[aria-label$="spins left"]').getAttribute('aria-label'), `${task.left} spins left`)
}
async function checkTitleReflection(moving) {
  const sample = () => page.locator('.reel-light').evaluate((canvas) => {
    const { width, height } = canvas
    const data = canvas.getContext('2d').getImageData(0, 0, width, height).data
    let upper = 0, lower = 0
    for (let i = 3; i < data.length; i += 4) {
      if (i < data.length / 2) upper += data[i]
      else lower += data[i]
    }
    return { upper, lower }
  })
  const first = await sample()
  assert(first.lower > first.upper, 'The underside of the title should catch the reel lights')
  await page.waitForTimeout(250)
  const second = await sample()
  if (moving) assert.notDeepEqual(first, second)
  else assert.deepEqual(first, second)
}

async function checkArtwork(scene) {
  const background = await page.locator('#sunset').evaluate((el) => getComputedStyle(el).backgroundImage)
  assert(background.includes(scene), `Expected scene ${scene}`)
  const mask = await page.locator('#sunset .reflections').evaluate((el) => getComputedStyle(el).maskImage)
  assert(mask.includes(scene + '-light'), 'Lamp reflections should match the background orientation')
  await page.locator('.logo').evaluate((logo) => logo.decode())
  const symbols = await page
    .locator('.tank .fruit')
    .evaluateAll((icons) => icons.map((icon) => getComputedStyle(icon).backgroundPosition))
  assert.equal(new Set(symbols).size, 6, 'The six tank icons must use distinct atlas cells')
}
// Sample rendered pixels so a covered element can't pass a visibility check.
async function renderedColors(selector) {
  const png = await page.locator(selector).screenshot()
  return page.evaluate(async (data) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + data
    await image.decode()
    const c = document.createElement('canvas')
    c.width = image.width
    c.height = image.height
    const ctx = c.getContext('2d')
    ctx.drawImage(image, 0, 0)
    const rgba = ctx.getImageData(0, 0, c.width, c.height).data
    let cyan = 0,
      red = 0,
      lime = 0
    for (let i = 0; i < rgba.length; i += 4) {
      const r = rgba[i],
        g = rgba[i + 1],
        b = rgba[i + 2]
      if (r < 130 && g > 205 && b > 215) cyan++
      if (r > 200 && g < 100 && b < 120) red++
      if (r < 185 && g > 190 && b < 110) lime++
    }
    return { cyan, red, lime }
  }, png.toString('base64'))
}

// Six different fruits occupy the first six top cells of the seeded opening.
// Check the actual WebGL pixels, away from the lamps and surrounding UI.
async function checkUpgradeMotion() {
  const frames = []
  for (let i = 0; i < 3; i++) {
    if (i) await page.waitForTimeout(330)
    const png = await page.locator('#board').screenshot()
    frames.push(png.toString('base64'))
  }
  const changes = await page.evaluate(async (captures) => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const samples = []
    for (const data of captures) {
      const img = new Image()
      img.src = 'data:image/png;base64,' + data
      await img.decode()
      canvas.width = img.width
      canvas.height = Math.floor(img.height / 3)
      ctx.drawImage(img, 0, 0)
      samples.push(ctx.getImageData(0, 0, canvas.width, canvas.height).data)
    }
    const counts = Array(7).fill(0)
    for (let i = 0; i < samples[0].length; i += 4) {
      const cell = Math.floor((((i / 4) % canvas.width) * 7) / canvas.width)
      if (
        samples.some(
          (pixels) =>
            Math.abs(pixels[i] - samples[0][i]) +
              Math.abs(pixels[i + 1] - samples[0][i + 1]) +
              Math.abs(pixels[i + 2] - samples[0][i + 2]) >
            65,
        )
      )
        counts[cell]++
    }
    return counts
  }, frames)
  assert(
    changes.slice(0, 6).every((n) => n > 80),
    'Expected visible animation on each upgrade, got ' + changes,
  )
}

try {
  await page.goto(base)
  await page.waitForSelector('main:not([inert])')
  const g = createGame(78)
  g.seed = 10 // Keep the Top Cherry win on a coin line with the same reel RNG.
  g.juice[5] = 24 // One short of a Tier 1 Blueberry.
  await load(g, true)
  await page.mouse.click(2, 2)
  for (const word of ['juice', 'rush']) {
    await page.waitForFunction((name) => {
      const active = document.querySelectorAll('.shine')
      const voice = window.announcements[0]
      if (!voice || voice.clock.state !== 'running') return false
      const time = voice.clock.currentTime - voice.start
      const peak = name === 'juice' ? 0.34 : 1.36
      return (
        Math.abs(time - peak) < 0.12 &&
        [...active].every((el) =>
          el.classList.contains(name) ? Number(el.style.opacity) > 0.5 : !Number(el.style.opacity),
        )
      )
    }, word)
  }
  assert.equal(await page.evaluate(() => window.announcements.length), 1)
  assert((await page.evaluate(() => window.music[0].duration)) > 16, 'Expected the full opening theme')
  assert(await page.locator('#spin').isDisabled())
  await page.waitForSelector('#spin:enabled')
  await checkArtwork('tropic-dusk')
  await checkTitleReflection(true)
  assert.equal(await page.locator('.cell').count(), 21)
  const normal = await renderedColors('#board')
  assert(normal.red > 3000 && normal.lime > 1600, JSON.stringify(normal))
  await shot('cabinet')
  const lock = (i) => page.locator('.hold').nth(i).click()
  const checkBalances = async () =>
    assert.deepEqual(await page.locator('.level strong').allTextContents(), g.juice.map(String))
  const upgrade = page.locator('#juice')
  const noPreview = async () => {
    assert.equal(await page.locator('.tank.forecast, .gauge.forecast, .hold.can-juice').count(), 0)
    assert.equal(await upgrade.getAttribute('aria-pressed'), 'false')
  }
  assert(await upgrade.isEnabled())
  await page.evaluate(() => { window.switches.length = 0 })
  await upgrade.click()
  assert.deepEqual(await page.evaluate(() => window.switches.splice(0)), [115, 355, 52], 'Pump press, hiss and rebound')
  assert.equal(await page.locator('.hold.can-juice').count(), 7)
  assert.equal(await page.locator('.gauge.forecast .tier-path .advance').count(), 18)
  assert(await page.locator('#juice .x').isVisible())
  assert(await page.locator('#skip').isHidden())
  await shot('pump-all')
  await click('#juice .x')
  assert.deepEqual(await page.evaluate(() => window.switches.splice(0)), [70], 'Cancel without a second press')
  await noPreview()
  assert.deepEqual(await read(), g)
  await page.locator('.hold').nth(4).hover()
  await noPreview()
  await lock(4)
  hold(g, 4)
  assert(await upgrade.isEnabled())
  await noPreview()
  assert.match(await text('.hold[data-i="4"]'), /Unlock/i)
  await shot('single-lock')
  await lock(1)
  hold(g, 1)
  assert(await upgrade.isEnabled())
  await noPreview()
  await shot('multiple-locks')
  await checkBalances()
  await lock(4)
  hold(g, 4)
  assert(await upgrade.isEnabled())
  await noPreview()
  await upgrade.click()
  assert.equal(await page.locator('.gauge.forecast[data-wheel-index="1"] .meter').count(), 2)
  assert.match(await text('.gauge.shortfall[data-wheel-index="1"]'), /1 short/i)
  assert.equal(await page.locator('.hold.can-juice').count(), 7)
  assert.match(await text('.hold[data-i="1"]'), /\d+/)
  assert.deepEqual(await read(), g)
  await click('.cell[data-i="1"][data-r="1"]')
  assert.match(await text('.inspector'), /Insufficient juice/)
  await click('#close')
  await page.keyboard.press('Escape')
  await noPreview()
  await upgrade.click()
  await upgrade.click()
  await noPreview()
  await checkBalances()
  await upgrade.click()
  await page.locator('.hold').nth(4).hover()
  assert.match(await text('#spin'), /Pump wheel 5/i)
  await click('#juice .x')
  await lock(4)
  hold(g, 4)
  await noPreview()
  assert(await upgrade.isEnabled())
  await lock(4)
  hold(g, 4)
  await lock(1)
  hold(g, 1)
  assert(await upgrade.isEnabled())
  await noPreview()
  assert.deepEqual(await read(), g)
  const zigzag = page.getByRole('button', { name: 'Zigzag payline', exact: true })
  // The full-width cabinet covers the old 30px sample, including the animated pump.
  // Keep the entire sky, palms and reflections visible for the pixel comparison.
  await page.waitForSelector('#sunset .reflections[hidden]', { state: 'attached' })
  const scenery = () => page.screenshot({ style: '#weather, #game { opacity: 0 !important }' })
  const idle = await scenery()
  await zigzag.hover()
  const lit = await renderedColors('#board')
  assert(lit.cyan > normal.cyan + 1000, JSON.stringify(lit))
  assert(lit.red > normal.red * 0.6, 'Previewing a line should keep the other reels bright')
  await shot('beam')
  await zigzag.click()
  assert.deepEqual((await read()).lines, [1, 2, 3])
  // Re-select the three straight lines in order.
  await page.locator('.line').nth(1).click()
  assert((await renderedColors('#board')).cyan > normal.cyan + 1000, 'Moving focus must not erase the next line')
  assert(idle.equals(await scenery()), 'Payline previews must leave idle scenery still')
  for (const i of [2, 3, 0, 1, 2]) await page.locator('.line').nth(i).click()
  assert.deepEqual((await read()).lines, [0, 1, 2])
  await click('.cell')
  assert.match(await text('.inspector'), /1 juice on the Juice Line/)
  await shot('inspector')
  await click('[data-wheel="0"]')
  hold(g, 0)
  assert.equal(await page.locator('#upgrade, [data-buy]').count(), 0)
  await noPreview()
  await upgrade.click()
  assert.equal(await page.locator('.gauge.forecast[data-wheel-index="0"]').count(), 3)
  assert.equal(await text('#spin small'), '15 coins · 75 juice')
  await page.waitForTimeout(1250)
  await shot('locks')
  await checkBalances()
  assert.deepEqual(await read(), g)
  await page.reload()
  await page.waitForSelector('#spin:enabled')
  await noPreview()
  await upgrade.click()
  assert.equal(await page.locator('.gauge.forecast[data-wheel-index="0"] strong').count(), 3)
  assert.equal(await page.locator('.gauge .rank').count(), 0)
  await lock(0)
  assert.deepEqual(await read(), g, 'preview must not spend juice')
  assert.equal(await page.locator('.tank.forecast').count(), 3)
  assert.match(await text('.hold.confirm-pump'), /confirm/i)
  await page.locator('.hold').nth(3).hover()
  assert.equal(await page.locator('.hold.confirm-pump').getAttribute('data-i'), '0')
  await shot('pump-confirm')
  await click('#cancel-pump')
  await noPreview()
  await checkBalances()
  await upgrade.click()
  await lock(0)
  await click('.cell')
  await noPreview()
  assert(await page.locator('#modal').isHidden())
  assert.deepEqual(await read(), g)
  await upgrade.click()
  await lock(2)
  await lock(0)
  assert.deepEqual(await read(), g, 'switching reels only changes the quote')
  await lock(0)
  juiceWheel(g, 0)
  assert.deepEqual(await read(), g, 'juice must be saved before any reveal')
  assert(await page.locator('#console').evaluate((b) => b.inert))
  await page.waitForTimeout(510)
  await shot('filling')
  await page.waitForSelector('#console:not([inert])')
  await checkBalances()
  await shot('juiced')
  await noPreview()
  assert(await upgrade.isDisabled())
  assert.equal(await page.locator('.gauge .rank').count(), 3)
  await page.reload()
  await page.waitForSelector('#spin:enabled')
  await click('.cell')
  assert.match(await text('.inspector'), /Wild Cherry · Tier 1/)
  assert(await page.locator('.inspector .fruit.enhanced').isVisible())
  await click('.inspector .guide-link')
  assert.match(await text('.power-guide h3'), /Wild Cherry/i)
  assert.equal(await page.locator('.power-guide').getAttribute('data-level'), '1')
  await click('#close')
  const collected = g.tasks[0].progress + regularTicket(g).collected[3]
  await click('#spin')
  assert.equal(await page.locator('#spin').isDisabled(), true)
  const result = spin(g)
  assert.deepEqual(result.flavor, [0, 1, 1, 0, 0, 1])
  assert.equal(result.coinWin, 158)
  assert.deepEqual(await read(), g, 'outcome must be committed even mid-spin')
  await page.waitForFunction(() => window.rolling > 0)
  assert.equal(await text('.task .counter span'), 'Total ' + collected + '/10')
  assert.equal(await page.locator('.cell.secured').count(), 0)
  assert.equal(await page.evaluate(() => window.rolling), 7 - g.wheels.filter((w) => w.cooldown).length)
  const music = await page.evaluate(() => window.music)
  assert(Math.abs(music[0].duration - 14.383) < 0.001, 'Reload should start the waiting loop')
  const build = music.at(-1)
  assert(build.duration < 4.1 && build.duration - build.offset >= 3.6, 'Music must cover the entire spin')
  assert(build.delay <= 0.01, 'The spin track should start immediately')
  await page.waitForTimeout(305)
  await shot('reels')
  await page.waitForSelector('#popups span')
  await shot('win')
  await done()
  assert.equal(await page.evaluate(() => window.rolling), 0)
  assert((await page.evaluate(() => window.audioPeak)) > 0.01, 'expected synthesized audio during play')
  assert.equal(await text('#won'), '158')
  assert.equal(await text('#level-score'), String(g.levelScore))
  assert.match(await page.textContent('#spin-result'), /Level score 158 of 150/)
  assert.equal(await page.locator('.hold').first().isDisabled(), true)
  await click('#paytable')
  assert.equal(await page.locator('.power .enhanced').count(), 6)
  assert.match(await text('.demo-result'), /\+16 juice/)
  await shot('desktop-powers')
  await click('[data-level-choice="4"]')
  assert.match(await text('.demo-result'), /\+128 juice/)
  await click('[data-scenario="1"]')
  await click('[data-level-choice="2"]')
  assert.match(await text('.demo-result'), /\+12 juice/)
  await click('[data-power="3"]')
  await click('[data-scenario="1"]')
  assert.match(await text('.demo-result'), /No match/)
  await click('[data-level-choice="4"]')
  assert.match(await text('.demo-result'), /\+500 coins/)
  await click('[data-power="2"]')
  assert.match(await text('.power-guide h3'), /Fruit Basket/i)
  assert.match(await text('.demo-result'), /Lemon, Orange, Cherry, Kiwi, Blueberry/)
  await click('[data-scenario="1"]')
  assert.match(await text('.demo-result'), /Collect · 18 fruit/)
  await shot('basket-guide')
  await click('[data-level-choice="1"]')
  assert.match(await text('.demo-result'), /Lemon, Orange/)
  assert.equal(await page.locator('.basket-demo > div .fruit').count(), 3)
  await click('[data-power="1"]')
  assert.match(await text('.demo-result'), /×3 → ×3.4/)
  await click('[data-scenario="1"]')
  assert.match(await text('.demo-result'), /\+8 → \+9\.6/)
  await click('[data-scenario="2"]')
  assert.match(await text('.demo-result'), /×2 → ×2.2/)
  await shot('orange-guide')
  await click('[data-power="5"]')
  await click('[data-scenario="1"]')
  assert.match(await text('.demo-result'), /12 → 18/)
  await click('[data-level-choice="4"]')
  assert.match(await text('.demo-result'), /12 → 72/)
  await click('[data-scenario="0"]')
  assert.match(await text('.demo-result'), /12 → 72/)
  await click('[data-power="0"]')
  assert.match(await text('.demo-result'), /12 → 120/)
  await click('[data-level-choice="0"]')
  await click('[data-scenario="1"]')
  assert.match(await text('.demo-result'), /36 → 57/)
  await click('.power-guide summary')
  assert(await page.locator('.power-guide details p').isVisible())
  await click('[data-page="legendary"]')
  assert.equal(await page.locator('.odds-row:visible').count(), 6)
  await click('[data-page="payouts"]')
  assert.equal(await text('td.hit'), '150')
  assert.match(await text('.prizes'), /Top · Wheels 1–4 · 4 Cherries/)
  await shot('prizes')
  await click('[data-open="last"]')
  assert.match(await text('.details'), /158 gross/)
  assert.match(await text('.details'), /Absorbed/)
  await click('#close')
  // Hold the opening voice until after reset. Only the new run should announce.
  let voiceRequest
  await page.route('**/*.wav', (route) => { voiceRequest = route }, { times: 1 })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#spin:enabled')
  await page.waitForFunction(() => window.music.length > 0)
  assert.deepEqual(await read(), g)
  await click('#restart')
  await click('#cancel')
  assert.deepEqual(await read(), g)
  const openings = () => page.evaluate(() => window.music.filter((cue) => Math.abs(cue.duration - 16.205) < 0.06))
  assert.equal((await openings()).length, 0, 'Cancelling should keep the Legendary theme')
  await click('#restart')
  await click('#confirm')
  assert(await page.locator('#spin').isDisabled())
  await page.keyboard.press('Space')
  assert(await page.locator('#skip').isHidden())
  await voiceRequest.continue()
  await page.waitForFunction(() => window.announcements.length > 0)
  assert.equal(await page.evaluate(() => window.announcements.length), 1)
  const themes = await openings()
  assert.equal(themes.length, 1)
  assert.equal(themes[0].offset, 0)
  assert(themes[0].delay <= 0.01)
  assert.equal((await read()).stats.spins, 0)
  assert((await read()).wheels.every((w) => w.tiers.every((t) => !t)))
  // Only wheel one moves. Its opening percussion should still reach the same downbeat.
  const solo = createGame(129)
  for (let i = 1; i < 7; i++) hold(solo, i)
  await load(solo, true)
  await page.waitForSelector('#spin:enabled')
  await click('#spin')
  await page.waitForFunction(() => window.rolling === 1)
  const rhythm = await page.evaluate(() => window.music.at(-1))
  assert(Math.abs(3.614 - rhythm.offset - 3.6) < 0.01)
  await click('#skip')
  await done()
  await page.waitForFunction(() => window.rolling === 0)
  // Start with a paying row that has no prior win. Repeat from an unheld
  // outcome to check the fee and the blocked path independently of cooldown.
  const kept = createGame(10)
  kept.juice.fill(2000)
  kept.wheels.forEach((w, i) => w.strip.fill([0, 0, 0, 1, 2, 3, 4][i]))
  const fee = structuredClone(kept)
  fee.juice = cost(fee)
  for (let i = 0; i < 3; i++) hold(fee, i)
  await load(fee)
  await page.keyboard.press('Space')
  await click('#skip')
  await done()
  await page.waitForFunction(() => window.rolling === 0, null, { timeout: 1000 })
  await click('#last')
  assert.match(await text('.details'), /6 all-held fee/)
  await click('#close')
  spin(kept)
  kept.juice = cost(kept)
  for (let i = 0; i < 3; i++) hold(kept, i)
  await load(kept)
  await click('#spin')
  await page.waitForSelector('#popups span')
  assert.match(await text('#popups'), /HELD — NEED NEW FRUIT/)
  await click('#skip')
  await done()
  assert((await read()).last.hits.every((h) => h.paid === 0))
  assert.deepEqual(await page.evaluate(() => window.coinCues), [])
  // A three-tier jump should remove the risk without touching the stake for a spin.
  const jump = createGame(112)
  jump.coins = 3000
  jump.juice[5] = 725
  jump.wheels[1].tiers[1] = 1
  await load(jump)
  await lock(1)
  hold(jump, 1)
  assert.deepEqual(await read(), jump)
  await noPreview()
  assert.doesNotMatch(await text('#risk'), /if juiced/)
  await upgrade.click()
  assert.match(await text('#risk'), /12% Overflow/i)
  assert.match(await text('#risk'), /0% risk/i)
  assert.equal(await text('#spin small'), '330 coins · 725 juice')
  const jumping = page.locator('.gauge[data-wheel-index="1"][data-fruit="5"]')
  assert.deepEqual(await jumping.locator('.tier-source, .destination').allTextContents(), ['1', '4'])
  await shot('jump-preview')
  await lock(1)
  await lock(1)
  juiceWheel(jump, 1)
  await page.waitForSelector('#popups span')
  assert.match(await text('#popups'), /300 JUICE SAVED/)
  assert.equal(await jumping.locator('.rank:visible').textContent(), '4')
  assert(await jumping.evaluate(node => node.classList.contains('arrived')))
  await page.waitForSelector('#console:not([inert])')
  assert.deepEqual(await read(), jump)
  assert.equal(await text('.tank:last-child strong'), '50')
  assert(await page.locator('#risk').isHidden())
  assert.equal(await text('.gauge[data-fruit="5"] .rank'), '4')
  await click('.cell[data-i="1"][data-r="1"]')
  assert.equal(await page.locator('.inspector .fruit').getAttribute('data-tier'), '4')
  await click('#close')
  const baskets = createGame(925)
  baskets.wheels.slice(1, 6).forEach((w, index) => {
    w.strip[1] = 2
    w.tiers[1] = index + 1
  })
  await load(baskets)
  await shot('basket-reels')
  assert.equal(await text('.task .next'), 'Next +' + (cost(baskets)[3] + 3))
  const lemonTask = page.locator('.task').nth(1)
  assert.equal(await lemonTask.locator('.next').innerText(), 'Next ' + (cost(baskets)[0] + 5) + '/6')
  assert.match(await lemonTask.getAttribute('title'), /Includes \+5 from baskets/)
  await click('.cell[data-i="5"][data-r="1"]')
  assert.match(await text('.inspector'), /Lemon, Orange, Cherry, Kiwi, Blueberry/)
  assert.match(await text('.inspector'), /Max tier/i)
  assert.doesNotMatch(await text('.inspector'), /Next ·/i)
  await click('#close')
  // The ticket completes Collect using the three Cherry baskets on the old board.
  baskets.tasks[0].progress = 10 - (cost(baskets)[3] + 3)
  await load(baskets)
  await click('#spin')
  await page.waitForSelector('.task-payout .check')
  assert.match(await text('.task-payout strong'), /\+28 CHERRY/)
  const taskBoxAtPayout = await page.locator('.task').first().boundingBox()
  const payoutBox = await page.locator('.task-payout').boundingBox()
  for (const key of ['x', 'y', 'width', 'height'])
    assert(Math.abs(payoutBox[key] - taskBoxAtPayout[key]) < 1)
  await checkReplacement(0)
  // The same baskets finish the one-spin Lemon goal before the reels move.
  await checkReplacement(1)
  await page.locator('.task-payout strong').filter({ hasText: /\+24 lemon/i }).waitFor()
  assert.equal(await page.evaluate(() => window.rolling), 0)
  await page.waitForFunction(() => window.rolling > 0)
  assert.equal(await page.locator('.task-payout').count(), 0)
  await click('#skip')
  await done()
  spin(baskets)
  assert.deepEqual(await read(), baskets)
  // This ticket uses six Lemons, then lands a three-Grape match.
  const timed = createGame(67)
  timed.seed = 1 // Keep the Grape task match on a coin line.
  spin(timed)
  timed.lines = [1, 3, 4]
  await load(timed)
  await click('#spin')
  await page.waitForSelector('.task-payout')
  assert.match(await text('.task-payout strong'), /\+24 LEMON/)
  assert.equal(await page.evaluate(() => window.rolling), 0)
  await checkReplacement(1)
  await page.waitForFunction(() => window.rolling > 0)
  assert.equal(await text('.tank strong'), String(timed.juice[0] + regularCollection(timed)[0] + 24))
  assert.equal(await text('.tank:last-child strong'), String(timed.juice[5] + regularCollection(timed)[5] + RULES.taskBonus[5]))
  assert.equal(await text('.task:nth-child(3) .counter span'), 'Best 0/3')
  await page.waitForSelector('#popups span')
  assert.equal(await page.evaluate(() => window.rolling), 0)
  await checkReplacement(2)
  await page.waitForSelector('#popups .task-payout')
  assert.match(await text('.task-payout strong'), /\+70 GRAPE/)
  await done()
  spin(timed)
  assert.deepEqual(await read(), timed)
  assert.deepEqual(await page.evaluate(() => window.coinCues), [680], 'Star Token on a three-symbol win')
  const deck = createGame(925)
  deck.wheels.forEach((w) => w.tiers.fill(2))
  deck.juice.fill(0)
  deck.coins=0
  await load(deck)
  // Spin is available once the wave gives way to idle upgrade motion.
  await page.waitForTimeout(580)
  await shot('shaders')
  await checkUpgradeMotion()
  assert.deepEqual(await read(), deck, 'idle motion must not change the run')
  assert.match(await text('#spin'), /JUICE PRESS/i)
  assert(await page.locator('#game-over img').isHidden())
  assert.equal(await page.locator('#lives .berry:not(.spent)').count(), 3)
  await click('#spin')
  assert.equal((await read()).stats.presses, 1)
  assert.equal(await page.locator('#lives .spent').count(), 1)
  await click('#lives')
  assert.match(await text('[data-pane="lives"]'), /2 lives left/)
  await click('#close')
  await click('#sound')
  assert.equal((await read()).sound, false)
  await page.evaluate(() => { window.switches.length = 0 })
  await click('#spin')
  await click('#skip')
  await done()
  assert.deepEqual(await page.evaluate(() => window.switches), [], 'Mute also silences the controls')
  assert.equal((await read()).stats.spins, 1)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(350)
  await checkArtwork('tropic-mobile')
  assert(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth))
  await shot('mobile')
  await click('.cell')
  assert(await page.locator('.inspector').isVisible())
  await click('#close')
  await click('#paytable')
  await shot('mobile-powers')
  await click('[data-power="2"]')
  await click('[data-level-choice="4"]')
  await shot('basket-mobile')
  assert(await page.locator('.power-guide').evaluate((el) => el.scrollWidth === el.clientWidth))
  await click('[data-page="payouts"]')
  await shot('mobile-paytable')
  assert(await page.locator('.paygrid').evaluate((el) => el.scrollWidth === el.clientWidth))
  await click('[data-page="lives"]')
  assert.match(await text('[data-pane="lives"]'), /strawberry buys/)
  await click('#close')
  const exhausted = createGame(42)
  exhausted.stats.presses = 3
  exhausted.juice.fill(0)
  exhausted.coins=0
  await load(exhausted)
  assert.equal(await page.locator('#lives .spent').count(), 3)
  const gameOverArt = page.getByRole('img', { name: 'GAME OVER!' })
  await gameOverArt.evaluate(img => img.decode())
  assert(await gameOverArt.isVisible())
  assert.match(await text('#spin'), /NEW RUN/i)
  assert.equal(await page.locator('#spin').evaluate(b => getComputedStyle(b).animationName), 'new-run-pulse')
  assert((await renderedColors('#game-over img')).red > 500, 'Game Over must appear above the reels and dimmer')
  assert((await renderedColors('#spin')).red > 500, 'New Run must stay bright above the dimmer')
  await shot('game-over-mobile')
  await page.keyboard.press('Space')
  await page.waitForSelector('dialog.confirm[open]')
  await click('#cancel')
  assert.deepEqual(await read(), exhausted)
  assert(await gameOverArt.isVisible())
  await click('#spin')
  assert.equal(await page.evaluate(() => window.announcements.length), 0)
  await click('#confirm')
  assert(await gameOverArt.isHidden())
  await page.waitForFunction(() => window.announcements.length === 1)
  assert.equal((await openings()).length, 1)
  assert.equal(await page.locator('#lives .spent').count(), 0)
  assert.equal((await read()).stats.presses, 0)
  // Rapid presses across a strip seam spend once, on the top copy.
  const duplicate = createGame(42)
  duplicate.juice[5] = 24
  duplicate.wheels[1].stop = 14
  duplicate.wheels[1].strip[14] = 0
  await load(duplicate)
  await page.evaluate(() => {
    const b = document.querySelectorAll('.hold')[1]
    b.click()
    document.querySelector('#juice').click()
    b.click()
    b.click()
  })
  hold(duplicate, 1)
  juiceWheel(duplicate, 1)
  assert.deepEqual(await read(), duplicate)
  assert.equal(await page.locator('.gauge.pouring').count(), 1)
  await click('#skip')
  await page.waitForSelector('#console:not([inert])')
  assert.deepEqual(await read(), duplicate)
  await click('#spin')
  await click('#skip')
  await done()
  spin(duplicate)
  assert.equal(duplicate.wheels[1].tiers[14], 1)
  assert.equal(duplicate.wheels[1].tiers[0], 0)
  assert.deepEqual(await read(), duplicate)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const reduced = createGame(42)
  reduced.juice[5] = 24
  await load(reduced)
  await checkTitleReflection(false)
  await lock(1)
  hold(reduced, 1)
  await noPreview()
  await upgrade.click()
  assert.equal(await page.locator('.gauge.forecast[data-wheel-index="1"]').count(), 2)
  assert.equal(await text('.tank:last-child strong'), '24')
  await shot('lock-mobile')
  await lock(1)
  await lock(1)
  juiceWheel(reduced, 1)
  assert.equal(await text('.tank:last-child strong'), '24')
  assert.equal(await page.locator('.gauge.pouring').count(), 0)
  await click('#spin')
  await click('#skip')
  await done()
  spin(reduced)
  assert.deepEqual(await read(), reduced)
  await click('#last')
  assert.match(await text('.details'), /Absorbed/)
  assert.doesNotMatch(await text('.details'), /Juice Press/)
  await click('#close')
  // An unrelated empty tank and an incomplete ticket must not block a pour.
  // Clearing the last Overflow risk must leave both the reels and controls in place.
  const cabinetBoxes = () =>
    page
      .locator('main, #board, #holds, #spin, #gauges')
      .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()))
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 1366, height: 768 },
  ]) {
    await page.setViewportSize(viewport)
    const partial = createGame(42)
    partial.coins = 3000
    partial.juice = [70, 31, 2100, 32, 16, 1]
    partial.wheels[6].strip.splice(0, 3, 2, 0, 2)
    hold(partial, 6)
    await load(partial)
    const boxes = await cabinetBoxes()
    assert(await page.locator('#risk').isVisible())
    assert.match(await text('#juice'), /Pump/i)
    assert.equal(await page.locator('#withdraw').count(), 0)
    await upgrade.click()
    assert.match(await text('#spin'), /Pump wheel 7/i)
    const changes = page.locator('.gauge.forecast[data-wheel-index="6"] .tier-path')
    assert.deepEqual(await changes.locator('.tier-source').allTextContents(), ['0', '0'])
    assert.deepEqual(await changes.locator('.destination').allTextContents(), ['5', '1'])
    assert(await page.locator('.hold.can-juice').nth(6).isEnabled())
    assert.deepEqual(await read(), partial)
    for (const i of [0, 1, 2]) await page.locator('.line').nth(i).click()
    partial.lines = []
    assert.deepEqual(await read(), partial)
    assert.deepEqual(await cabinetBoxes(), boxes)
    await shot('pump-' + viewport.width)
    await lock(6)
    await lock(6)
    juiceWheel(partial, 6)
    await page.waitForSelector('#console:not([inert])')
    assert.deepEqual(await read(), partial)
    assert(await page.locator('#risk').isHidden())
    assert.deepEqual(await cabinetBoxes(), boxes)

    // Both wheels now save only by skipping tiers.
    const oranges = createGame(42)
    oranges.wheels[4].strip.splice(0, 3, 1, 4, 3)
    oranges.wheels[4].tiers.splice(0, 3, 1, 1, 0)
    oranges.wheels[5].strip.splice(0, 3, 0, 2, 4)
    oranges.coins = 4000
    oranges.juice[4] = 300
    await load(oranges)
    await upgrade.click()
    await page.locator('.hold').nth(4).hover()
    assert.match(await text('#spin'), /coins · .*juice/)
    assert(await page.locator('.tier-change').evaluateAll(nodes => nodes.every(node =>
      node.scrollWidth <= node.clientWidth && node.offsetHeight <= node.closest('#gauges').clientHeight / 3)))
    await page.locator('.hold').nth(5).hover()
    assert.match(await text('#spin'), /coins · .*juice/)
    await page.keyboard.press('Escape')
    await page.locator('.cell[data-i="4"][data-r="1"]').click()
    assert.match(await text('.inspector'), /Includes \+10% from Orange on wheel 5/)
    await page.click('#close')
  }
  // One Lemon on wheel four crosses Middle and both zigzags. The next
  // ticket has none. Line edits must never overwrite the recorded three.
  const crossing = createGame(3980)
  crossing.seed = 1 // The Middle Grape match must pay coins to earn the bonus.
  spin(crossing)
  crossing.lines = [1, 3, 4]
  await load(crossing)
  const use = page.locator('.task').nth(1)
  assert.equal(await use.locator('.next').innerText(), 'Next 3/6')
  assert.match(await text('#markers'), /×3/)
  // An opaque win screen must cover the entire badge when the crossing changes.
  const lemon = page.locator('.cell[data-i="3"][data-r="1"]')
  const triple = await lemon.screenshot()
  const cover = await page.addStyleTag({
    content: '#game .screen-cue[hidden] { display:block !important; background:#241541; opacity:1 !important }',
  })
  const covered = await lemon.screenshot()
  assert(!covered.equals(triple))
  await page.locator('.line').nth(1).click()
  assert.equal(await use.locator('.next').innerText(), 'Next 2/6')
  assert.match(await text('#markers'), /×2/)
  await page.mouse.move(0, 0)
  assert(covered.equals(await lemon.screenshot()), 'Crossing badge painted over win artwork')
  await cover.evaluate(style => style.remove())
  assert(!triple.equals(await lemon.screenshot()), 'Expected the fruit badge to change from ×3 to ×2')
  await page.locator('.line').nth(1).click()
  const bonusPreview = await page.locator('.task').nth(2).locator('.bonus-drops').getAttribute('title')
  await shot('task-crossing')
  await click('#spin')
  await click('#skip')
  await done()
  assert.equal(await use.locator('.counter span').first().innerText(), 'Last 3/6')
  assert.equal(await use.locator('.next').innerText(), 'Next 0/6')
  assert.equal(await text('.task .counter span'), 'Total 8/10')
  const paidBonus = (await read()).last.completed[0].bonus
  assert.deepEqual(paidBonus, [0, 0, 0, 0, 0, 5])
  assert.equal(bonusPreview, 'Bonus · +5 Blueberry')
  await page.locator('.line').nth(0).click()
  assert.equal(await use.locator('.counter span').first().innerText(), 'Last 3/6')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  await shot('task-mobile')
  assert(await page.locator('.counter').evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth)))
  const taskBox = await page.locator('#tasks').boundingBox()
  assert.equal(await page.locator('#toast').count(), 0)
  assert(await page.locator('#save-warning').isHidden())
  for (const reward of await page.locator('.task small + small').all()) {
    const box = await reward.boundingBox()
    assert(box.y + box.height < taskBox.y + taskBox.height)
  }
  // An expired task and the combo use their own parts of the cabinet, even on a phone.
  const combo = createGame(20)
  combo.seed = 10 // Both winning paths pay coins.
  combo.tasks[1].left = 1
  await load(combo)
  await click('#spin')
  await page.waitForSelector('.combo')
  assert.equal(await text('.combo'), '1.5× COMBO!')
  assert.match(await text('.task.expired'), /Expired/i)
  await done()
  assert.equal(await page.locator('.combo, .task.expired').count(), 0)
  assert.match(await page.textContent('#spin-result'), /1.5× combo.*Lemon task expired/)
  assert.deepEqual(await page.evaluate(() => window.coinCues), [680, 755], 'Starburst closes the combo')
  await click('#last')
  assert.match(await text('.details'), /Expired/)
  await click('#close')
  const blueberry = createGame(1)
  Object.assign(blueberry.tasks[2], { fruit: 5, reward: 100 })
  blueberry.juice = [8,10,30,12,24,6]
  await load(blueberry)
  const blueTask = page.locator('.task').nth(2)
  assert.equal(await blueTask.locator('.bonus-drops .droplet').count(), 3)
  assert.equal(await blueTask.locator('.bonus-drops').getAttribute('title'), 'Bonus · +20 Lemon, +15 Orange, +10 Cherry')
  assert.equal(await blueTask.locator('.bonus-drops').textContent().then(s => s.replace(/\s/g, '')), '+20+15+10')
  assert(await blueTask.locator('.task-rewards').evaluate(n => n.scrollWidth <= n.clientWidth))
  await shot('bonus-mobile')
  assert.deepEqual(errors, [])
  console.log(
    'Passed desktop and mobile interactions, canvas pixels, persistence, sound control, upgrades, cascade, paytable, recovery and restart. Zero runtime errors.',
  )
} finally {
  if (errors.length) console.error(errors.slice(0, 5))
  await browser.close()
  await server.close()
}
