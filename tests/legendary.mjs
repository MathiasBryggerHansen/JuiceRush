import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'
const {
  module: { createGame, spin, betQuote, hold, juiceWheel },
} = await runnerImport('./src/engine/game.ts')
await mkdir('.artifacts', { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
// Inspect the decoded stereo cues actually started by Web Audio. Their
// lengths distinguish them from the mono mechanism and short sound effects.
await page.addInitScript(() => {
  const start = AudioBufferSourceNode.prototype.start
  window.music = []
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (this.buffer?.numberOfChannels === 2 && this.buffer.duration > 3) {
      const [when, offset] = args
      window.audioClock = this.context
      const cue = { duration: this.buffer.duration, loop: this.loop, when, offset, queuedAt: this.context.currentTime, ended: false }
      this.addEventListener('ended', () => { cue.ended = true })
      window.music.push(cue)
    }
    return start.apply(this, args)
  }
})
async function checkMusic(seconds, loop = false) {
  await page.waitForFunction(
    ([length, looping]) => {
      const current = window.music.findLast((cue) => !cue.ended && cue.when <= window.audioClock.currentTime)
      return current?.loop === looping && Math.abs(current.duration - length) < 0.06
    },
    [seconds, loop],
    { timeout: 2000 },
  )
}
const errors = []
page.on('pageerror', (e) => {
  errors.push(String(e))
  console.error(e)
})
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.setDefaultTimeout(10000)
const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')))
const click = (selector) => page.locator(selector).click()
const shot = (name) => page.screenshot({ path: '.artifacts/legend-' + name + '.png' })
const load = async (g) => {
  await page.evaluate((game) => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), g)
  await page.reload()
  await page.waitForSelector('#stage canvas')
  await page.waitForSelector('main:not([inert])')
}
const done = () => page.waitForSelector('#spin:not(.busy)')
const sky = () => page.locator('#sunset canvas').evaluate((canvas) => canvas.toDataURL())
const warmth = () => page.locator('#sunset .amber').evaluate((el) => Number(el.style.opacity))
// Measure the rendered Pixi lights away from the reels and the animated sky.
async function lampChanges() {
  const { x, y, width, height } = await page.locator('#machine').boundingBox()
  const board = await page.locator('#board').boundingBox()
  const locks = await page.locator('#holds').boundingBox()
  const top = await page.locator('.reel-rail.upper').boundingBox()
  const bottom = await page.locator('.reel-rail.lower').boundingBox()
  assert(top.y >= y && top.y + top.height <= board.y)
  assert(bottom.y >= locks.y + locks.height && bottom.y + bottom.height <= y + height)
  const clip = { x: x + width * 0.1, y: Math.floor(y), width: width * 0.8, height: Math.ceil(height) }
  const rows = [top, bottom].map((rail) => Math.floor(rail.y - clip.y + rail.height / 2))
  const capture = async () => (await page.screenshot({ clip })).toString('base64')
  const before = await capture()
  await page.waitForTimeout(430)
  return page.evaluate(async ({ images, rows }) => {
    const [a, b] = await Promise.all(images.map(async (data) => {
      const image = new Image()
      image.src = 'data:image/png;base64,' + data
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(image, 0, 0)
      return rows.map((row) => ctx.getImageData(0, row - 1, image.width, 3).data)
    }))
    return a.map((pixels, row) => {
      let change = 0
      for (let i = 0; i < pixels.length; i += 4)
        change += Math.max(...[0, 1, 2].map(channel => Math.abs(pixels[i+channel] - b[row][i+channel])))
      return change / (pixels.length / 4)
    })
  }, { images: [before, await capture()], rows })
}
try {
  await page.goto(server.resolvedUrls.local[0])
  // Wait for the startup save before installing the seeded run.
  await page.waitForSelector('main:not([inert])')
  const g = createGame(52)
  g.juice[2]+=29 // Leave enough unreserved juice for a basket after staking 80%.
  await load(g)
  await click('#spin')
  await click('#skip')
  await done()
  spin(g)
  assert.deepEqual(await read(), g)
  await page.waitForSelector('#legendary')
  assert.equal(await page.locator('#legend-name').textContent(), 'Legendary Challenge')
  assert.match(await page.locator('#objective').innerText(), /Optional.*match\s+Land both targets in one spin\./)
  assert.equal(await page.locator('.cell.secured').count(), 0)
  await checkMusic(28.97, true)
  // Sample after the spin and the initial burst of starlight have faded.
  await page.waitForTimeout(2200)
  const stars = await sky()
  const amber = await warmth()
  const beam = page.locator('#sunset .reflections i').first()
  const position = await beam.evaluate((el) => el.style.transform)
  const animated = await lampChanges()
  assert(stars !== (await sky()), 'Expected twinkling stars')
  assert(amber > 0.25 && amber !== (await warmth()), 'Expected pulsing amber light during the Legendary offer')
  assert(await beam.isVisible() && position !== await beam.evaluate((el) => el.style.transform), 'Expected moving reflections')
  assert(animated.every((difference) => difference > 5), 'Expected both light strips to animate, got ' + animated)
  assert.match(await page.locator('#legend-bonus').innerText(), /Win bonus\s*\+38/)
  assert.match(await page.locator('#accept').innerText(), /Stake 80%\s+110 Grape juice/i)
  assert.equal(await page.locator('#decline').innerText(), 'Decline')
  assert.match(await page.locator('#bet-note').innerText(), /\+37 score/i)
  await shot('offer')
  await click('#accept')
  await page.hover('#spin')
  assert.equal(await page.locator('body [title], svg title').count(), 0, 'No native tooltips on the Gamble screen')
  assert.match(await page.getAttribute('#spin', 'aria-description'), /Risk 110 Grape juice/)
  assert.equal(await page.locator('#wager button').count(), 0)
  const { coinStake, coinReturn } = betQuote(g, 80)
  assert.match(await page.locator('#spin').innerText(), /\+37 score/i)
  assert(await page.locator('#spin > .treasure').isVisible())
  assert.equal(await page.locator('#spin .icon.bolt').count(), 0)
  assert.equal((await page.locator('#fixed-stake').innerText()).replace(/\s+/g, ' '),
    `Miss −${coinStake} coins Win ${coinReturn} coins · 330 juice`)
  await page.locator('.line').nth(3).hover()
  assert.match(await page.locator('#odds').innerText(), /→/)
  await page.locator('.hold').nth(1).hover()
  assert.match(await page.locator('#odds').innerText(), /→/)
  assert.deepEqual(await read(), g)
  await page.locator('.hold').nth(1).click()
  hold(g, 1)
  const marks = page.locator('.cell.secured')
  assert.deepEqual(await marks.evaluateAll(cells => cells.map(c => [
    c.dataset.i, c.dataset.r, getComputedStyle(c, '::before').opacity,
  ])), [['1', '1', '0.3'], ['1', '2', '0.3']])
  assert(await marks.first().evaluate(cell => {
    const splash = getComputedStyle(cell, '::before')
    const glow = getComputedStyle(cell, '::after')
    return splash.backgroundImage.includes('legendary-splash') && glow.backgroundImage.includes('legendary-splash-glow')
      && splash.backgroundImage !== glow.backgroundImage
      && splash.width === glow.width && splash.transform === glow.transform
  }), 'The glowing exposure should pulse in place over the base splash')
  await page.locator('.hold').nth(1).click()
  assert.equal(await marks.count(), 0)
  await page.locator('.hold').nth(1).click()
  await page.mouse.move(0, 0)
  assert.deepEqual(await read(), g)
  assert((await page.locator('#odds').innerText()).includes(Math.round(betQuote(g, 80).chance * 100) + '%'))
  // Sample the rendered glow against the Web Audio clock, including resumed loops.
  const sampleGlow = () => marks.first().evaluate(async cell => {
    const board = document.querySelector('#board')
    const samples = []
    const observer = new MutationObserver(() => samples.push({
      time: window.audioClock.currentTime,
      opacity: Number(getComputedStyle(cell, '::after').opacity),
    }))
    observer.observe(board, { attributes: true, attributeFilter: ['style'] })
    await new Promise(resolve => setTimeout(resolve, 1100))
    observer.disconnect()
    return samples
  })
  const theme = await page.evaluate(() => window.music.at(-1))
  const planGlow = await sampleGlow()
  assert(planGlow.some(s => s.opacity <= .32))
  const bright = planGlow.filter(s => s.opacity > .6)
  assert(bright.length && bright.every(s => {
    const beats = (s.time - theme.when + theme.offset) * 64 / theme.duration
    return Math.abs(beats - Math.round(beats)) < .3
  }), 'Locked fruit should pulse on the Legendary loop')
  assert(await beam.isVisible(), 'Expected reflections to continue while choosing locks')
  await shot('plan')
  const stake = await page.locator('#wager h3').innerText()
  await click('#juice')
  // The unreserved juice now buys a Grape basket, adding a locked Lemon.
  assert.match(await page.locator('#odds').innerText(), /32%/)
  assert.deepEqual(await page.locator('.target strong').evaluateAll(nodes => nodes.map(n => parseInt(n.textContent))), [1, 2])
  await page.locator('.hold').nth(1).click()
  assert(await page.locator('.hold.confirm-pump[data-i="1"]').isVisible())
  assert.deepEqual(await read(), g)
  await page.locator('.hold').nth(1).click()
  juiceWheel(g, 1, 80)
  assert.deepEqual(await read(), g)
  await page.reload()
  await page.waitForSelector('main:not([inert])')
  assert.equal(await page.locator('#wager h3').innerText(), stake)
  assert.deepEqual(await read(), g)
  // The locked grape moves above and below its cell center during the opening wave.
  for (const direction of [-1, 1]) {
    await page.waitForFunction((sign) => {
      const cell = document.querySelector('.cell.secured[data-i="1"][data-r="1"]')
      const fruitY = parseFloat(cell.style.getPropertyValue('--fruit-dy'))
      return sign * fruitY > 1 && ['::before', '::after'].every(layer => {
        const y = parseFloat(getComputedStyle(cell, layer).translate.split(' ')[1])
        return Math.abs(y - fruitY) < 0.001
      })
    }, direction, { timeout: 3000 })
  }
  await page.evaluate(() => {
    window.steps = []
    window.flashes = []
    const panel = document.querySelector('#legendary')
    new MutationObserver(() => {
      const border = Number(panel.style.getPropertyValue('--drum-glow'))
      if (border > 0.9) window.flashes.push({
        time: window.audioClock.currentTime,
        sky: Number(document.querySelector('#sunset .amber').style.opacity),
        splash: Number(getComputedStyle(document.querySelector('.cell.secured'), '::after').opacity),
      })
    }).observe(panel, { attributes: true, attributeFilter: ['style'] })
    window.glowingWheels = new Set()
    const record = () => {
      for (const cell of document.querySelectorAll('.cell.secured')) {
        if (getComputedStyle(cell, '::before').opacity === '0.3') window.glowingWheels.add(cell.dataset.i)
      }
      window.steps.push(
        Array.from(document.querySelectorAll('.target strong'), (el) => parseInt(el.textContent)),
      )
    }
    record()
    new MutationObserver(record).observe(document.querySelector('#targets'), {
      childList: true,
      subtree: true,
    })
  })
  const winSetup = structuredClone(g)
  const result = spin(g, 80)
  await click('#spin')
  assert.deepEqual(await read(), g)
  assert(await page.locator('#decline').isDisabled())
  assert(await page.locator('#decline').isHidden())
  await page.waitForTimeout(990)
  await checkMusic(6.755)
  assert(await page.locator('#legendary.drums').isVisible())
  assert.equal(await page.evaluate(() => window.music.some((cue) => Math.abs(cue.duration - 7.164) < 0.06)), false)
  await shot('rolling')
  await page.waitForSelector('#win-art')
  assert(await page.locator('#win-art').evaluate((art) => {
    const arrival = art.getAnimations()[0]
    if (arrival) arrival.currentTime = 0
    return Number(getComputedStyle(art).opacity) > 0
  }), 'Win artwork should be visible from the first frame')
  await checkMusic(7.164, true)
  const [drums, victory] = await page.evaluate(() => window.music.slice(-2))
  const downbeat = drums.when + 4.607 + 1.791 - drums.offset
  assert(Math.abs(downbeat - drums.when - 6.391) < 0.01)
  const flashes = await page.evaluate(() => window.flashes)
  assert(flashes.some(f => f.time > drums.when + 4.6), 'The extra bar should pulse')
  assert(flashes.some(f => f.splash > .6), 'Secured fruit should flash with the drum roll')
  for (const { time, sky } of flashes) {
    assert(sky > 0.59, 'Sky and particle highlights should peak with the panel')
    const beats = (downbeat - time) / (7.164 / 16)
    assert(Math.abs(beats - Math.round(beats)) < 0.22, 'Glow should peak with the drums')
  }
  const reveal = victory.when - victory.offset
  assert(Math.abs(reveal - downbeat) < 1 / 44100, 'Victory should continue the same drum hit')
  assert.match(await page.locator('#win-payout').innerText(), /\+330\s+Grape juice/i)
  assert(await page.evaluate(() => window.glowingWheels.size > 1), 'Landed targets should glow alongside locked fruit')
  assert.equal(await marks.count(), 11)
  assert.equal(await marks.first().evaluate(cell => getComputedStyle(cell, '::before').opacity), '1')
  const winGlow = await sampleGlow()
  assert(winGlow.some(s => s.opacity > .84) && winGlow.some(s => s.opacity <= .52),
    'Victory should pulse brighter than the locked fruit')
  assert(winGlow.filter(s => s.opacity > .84).every(s => {
    const beat = (s.time - reveal) * 16 / victory.duration
    return Math.abs(beat - Math.round(beat)) < .3
  }), 'The victory glow should follow the current audio beat')
  await shot('result')
  const beats = await lampChanges()
  assert(beats.every((difference) => difference > 5), 'Expected both light strips to pulse, got ' + beats)
  const steps = await page.evaluate(() => window.steps)
  assert.deepEqual(steps[0], [1, 2])
  assert(new Set(steps.map((s) => s.join(','))).size >= 3, 'Counters should advance as wheels land')
  assert.match(await page.locator('#odds').innerText(), /Legendary win/i)
  for (const f of [result.gamble.fruit, result.gamble.other]) {
    const s = await page.locator(`.target[data-fruit="${f}"] strong`).textContent()
    assert.equal(parseInt(s), result.gamble.collected[f])
  }
  await page.waitForSelector('#popups span:has-text("COINS!")')
  assert(await page.locator('#win-art').isVisible(), 'Victory must continue through the extra payline')
  assert.equal(await marks.first().evaluate(cell => getComputedStyle(cell, '::before').opacity), '0.3')
  await done()
  const loop = await page.evaluate(() => window.music.at(-1))
  assert(loop.loop && Math.abs(loop.duration - 14.383) < 0.06)
  // A slow frame during a payout can push the handoff into another bar.
  const bar = victory.duration / 4
  const bars = Math.round((loop.when - reveal) / bar)
  assert(bars >= 3 && Math.abs(loop.when - reveal - bars * bar) < 0.001, 'Blend on a bar boundary')
  assert(loop.when >= loop.queuedAt && loop.when - loop.queuedAt < bar + 0.1, 'Resolve the current bar after payout')
  assert(Math.abs(loop.offset - loop.duration * 5 / 8) < 0.001, 'Join on the matching chord')
  await checkMusic(14.383, true)
  assert.equal(await marks.count(), 0)
  assert(await page.locator('#win-art').isHidden())
  await click('#last')
  assert.match(await page.locator('.details').innerText(), /Legendary win/i)
  assert.match(await page.locator('.details').innerText(), /Staked 110 Grape/)
  assert.match(await page.locator('.details').innerText(), /Bonus\s*\+38/)
  await shot('details')
  await click('#close')
  assert.deepEqual(await read(), g)
  // A previous lock is cooling down, but different paths and five other
  // locks make two Blueberries and seven Lemons very likely.
  const favorable = createGame(8762)
  favorable.lines = [2, 3, 4]
  hold(favorable, 1)
  spin(favorable)
  await load(favorable)
  assert.match(await page.locator('#odds').innerText(), /14%/)
  assert(await page.locator('.hold').nth(1).isDisabled())
  await click('#accept')
  for (const i of [0, 1, 2]) await page.locator('.line').nth(i).click()
  for (const i of [2, 3, 4, 5, 6]) await page.locator('.hold').nth(i).click()
  await page.mouse.move(0, 0)
  assert.match(await page.locator('#odds').innerText(), /87%/)
  assert.deepEqual((await read()).juice, favorable.juice)
  await page.waitForTimeout(900)
  await shot('favorable')
  // One Lemon short at the last reel. A miss gets the same extra bar as a win.
  await click('#spin')
  await checkMusic(6.755)
  const shortBoard = await page.evaluate(() => window.music.at(-1))
  assert.equal((await read()).last.gamble.won, false)
  assert(Math.abs(4.607 + 1.791 - shortBoard.offset - 6.391) < 0.01)
  await click('#skip')
  await done()
  assert.equal(await page.locator('#legendary.drums').count(), 0)
  await page.setViewportSize({ width: 390, height: 844 })
  await load(winSetup)
  await click('#spin')
  await page.waitForSelector('#win-art')
  await page.waitForTimeout(440)
  await shot('result-mobile')
  assert(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth))
  const activeWin = await page.evaluate(() => window.music.length - 1)
  await click('#skip')
  await done()
  await checkMusic(14.383, true)
  await page.waitForFunction((i) => window.music[i].ended, activeWin, { timeout: 2000 })
  assert.equal(await page.locator('.win-fruit, .legend-win').count(), 0)
  assert(await page.locator('#win-art').isHidden())
  assert.deepEqual(await read(), g)
  const m = createGame(21)
  spin(m)
  // Two Lemons short going into the final reel. Keep the standard 4.6 seconds.
  await load(m)
  await click('#accept')
  await click('#spin')
  await checkMusic(4.964)
  const standard = await page.evaluate(() => window.music.at(-1))
  assert(Math.abs(4.607 - standard.offset - 4.6) < 0.01)
  await click('#skip')
  await done()
  await load(m)
  await shot('mobile')
  await click('#decline')
  await checkMusic(14.383, true)
  assert.equal((await read()).last.offer, undefined)
  assert.deepEqual((await read()).juice, m.juice)
  await load(m)
  await click('#accept')
  assert.match(await page.locator('#fixed-stake').innerText(), /Miss −[\d,]+ coins\s+Win [\d,]+ coins · 72 juice/i)
  await shot('mobile-plan')
  await page.locator('.line').nth(3).click()
  await page.locator('.line').nth(4).click()
  await page.locator('.line').nth(1).click()
  await shot('mobile-crossings')
  assert.match(await page.locator('#markers').innerText(), /×3/)
  assert(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth))
  await click('#decline')
  assert.deepEqual((await read()).juice, m.juice)
  await load(m)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(180)
  const frozen = await sky()
  const glow = await warmth()
  const still = await lampChanges()
  assert(frozen === (await sky()), 'Reduced motion should freeze the stars')
  assert(await page.locator('#sunset .reflections').isHidden())
  assert(glow > 0 && glow === (await warmth()), 'Expected steady amber light')
  assert(still.every((difference) => difference < 2), 'Expected stationary lamps, got ' + still)
  await click('#accept')
  await click('#spin')
  await checkMusic(4.964)
  assert.equal(await page.locator('#legendary.drums').count(), 0)
  await click('#skip')
  await done()
  spin(m, 80)
  await checkMusic(14.383, true)
  assert.deepEqual(await read(), m)
  assert.equal(m.last.gamble.won, false)
  await page.reload()
  await page.waitForSelector('main:not([inert])')
  assert.deepEqual(await read(), m)
  // The paytable includes only the winning tank's own Overflow rate.
  const boosted = createGame(219)
  boosted.juice[1] = 500
  await load(boosted)
  await click('#paytable')
  await click('[data-page="legendary"]')
  const rows = page.locator('.odds-row')
  assert.match(await rows.nth(0).innerText(), /3 → 2%/)
  assert.match(await rows.nth(1).innerText(), /includes \+12 points\s+3 → 16%/)
  await click('#close')
  // Reduced motion still shows the levels and high-pressure warnings.
  const pressure = createGame(13)
  pressure.juice = [0, 200, 500, 1000, 2000, 5100]
  await load(pressure)
  const levels = await page.locator('.bulb').evaluateAll((bulbs) =>
    bulbs.map((bulb) => {
      const { bottom, height } = bulb.getBoundingClientRect()
      return Math.round(100 * (bottom - bulb.firstElementChild.getBoundingClientRect().top) / height)
    }),
  )
  assert.deepEqual(levels, [0, 20, 40, 60, 80, 100])
  assert.equal(await page.locator('.crack:visible').count(), 4)
  assert.equal(await page.locator('.tank:nth-last-child(-n+2) .bulb .crack:visible').count(), 4)
  assert.equal(await page.locator('#tanks').evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  assert.match(await page.locator('#risk').innerText(), /100%\s+Overflow/i)
  assert.doesNotMatch(await page.locator('#risk').innerText(), /more at risk/i)
  await click('#paytable')
  await click('[data-page="legendary"]')
  assert.match(await page.locator('[data-pane="legendary"]').innerText(), /Overflow is guaranteed/)
  await click('#close')
  // Forced stake is removed exactly once, with the risk announced up front.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const danger = createGame(13)
  danger.juice[5] = 2400
  await load(danger)
  const cracks = page.locator('.tank:last-child .bulb .crack')
  const stages = await cracks.evaluateAll((els) => els.map((el) => {
    const style = getComputedStyle(el)
    return { image: style.backgroundImage, animation: style.animationName, delay: parseFloat(style.animationDelay) }
  }))
  assert.deepEqual(stages.map((s) => s.animation), ['fracture', 'fracture'])
  assert(stages[0].delay < stages[1].delay, 'The two cracks should spread in sequence')
  assert.notEqual(stages[0].image, stages[1].image)
  await cracks.evaluateAll((els) => Promise.all(els.flatMap((el) => el.getAnimations().map((a) => a.finished))))
  assert.match(await page.locator('#risk').innerText(), /60%/i)
  assert.doesNotMatch(await page.locator('#risk').innerText(), /2,372/)
  await shot('risk-mobile')
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.waitForTimeout(300)
  await shot('risk')
  await click('#risk')
  assert.match(await page.locator('.risk-list').innerText(), /2,372/)
  assert.match(await page.locator('dialog[open]').innerText(), /glass starts to crack at 2,000 juice/)
  await shot('risk-detail')
  await click('#close')
  await click('#spin')
  const event = spin(danger)
  assert.equal(event.offer.overflow, 2372)
  assert.deepEqual(await read(), danger)
  await page.waitForSelector('dialog.overflow-alert[open]')
  assert.equal(await page.locator('.crack:visible').count(), 0)
  await checkMusic(28.97, true)
  await page.waitForTimeout(520)
  await shot('overflow')
  await click('#cancel')
  assert(await page.locator('#decline').isHidden())
  assert(await page.locator('#accept').isHidden())
  assert.equal(await page.locator('#wager button').count(), 0)
  assert(await page.locator('#wager').isHidden())
  await page.waitForSelector('.deck-water.rotor:visible')
  assert.match(await page.locator('#spin').innerText(), /Recover/i)
  assert.equal(await page.locator('#spin > .treasure').count(), 0)
  assert.equal(await page.locator('#legend-bonus .droplet').count(), 3)
  await shot('forced')
  await page.reload()
  await page.waitForSelector('main:not([inert])')
  assert.deepEqual(await read(), danger)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  await shot('forced-mobile')
  assert(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth))
  await click('header #risk')
  await page.waitForTimeout(550)
  await shot('overflow-mobile')
  await click('#close')
  await click('#spin')
  await click('#skip')
  await done()
  spin(danger)
  assert.deepEqual(await read(), danger)
  assert(await page.locator('#legendary').isHidden())
  // A winning recovery animates all five panels and can be skipped mid-seal.
  const recovery = createGame(2)
  recovery.sound = false
  recovery.juice[1] = 6554
  assert(spin(recovery).offer.overflow)
  await load(recovery)
  await click('#spin')
  assert(spin(recovery).gamble.won)
  await page.waitForSelector('main[data-victory="recovery"]')
  assert(await page.locator('#risk').isHidden())
  const frames = () => page.locator('.screen-cue:visible').evaluateAll(panels => panels.map(p => p.toDataURL()))
  const firstFrame = await frames()
  assert.equal(firstFrame.length, 5)
  await page.waitForTimeout(330)
  const sealed = await frames()
  assert.equal(sealed.length, 5)
  assert(sealed.every((image, i) => image !== firstFrame[i]), 'Each glass panel should animate')
  await click('#skip')
  await done()
  assert.equal(await page.locator('main[data-victory], .screen-cue:visible').count(), 0)
  assert.deepEqual(await read(), recovery)
  assert.deepEqual(errors, [])
  console.log(
    'Passed desktop and phone legendary offers, locks, odds, stakes, progress, decline, skip, outcomes and reload.',
  )
} catch (error) {
  await shot('failure')
  throw error
} finally {
  await browser.close()
  await server.close()
}
