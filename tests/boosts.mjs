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
const poweredVisible = () => page.locator('.deck-water.powered').isVisible()
async function load(g) {
  await page.evaluate(game => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), g)
  await page.reload()
  await page.waitForSelector('#spin:enabled')
  await banner.waitFor()
}
try {
  // Sample the water before the bubble pass and HTML label are drawn.
  await page.addInitScript(() => {
    const draw = WebGL2RenderingContext.prototype.drawArrays
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      draw.apply(this, args)
      if (!this.canvas.classList?.contains('powered')) return
      if (this.getParameter(this.DRAW_FRAMEBUFFER_BINDING)) {
        const n = window.waveWidth = this.getParameter(this.VIEWPORT)[2]
        window.waveSteps = (window.waveSteps ?? 0) + 1
        // The wall rises first. The same crest must travel 60 units
        // inward across both halves, with no gaps in the water column.
        if (window.probeCrests && !window.propagated) {
          const row = new Float32Array(2 * n * 4)
          this.readPixels(0, 0, n, 2, this.RGBA, this.FLOAT, row)
          if ([0, n].every(i => row[4*i] > 45 && row[4*i+n] < 5)) window.rising = true
          if (window.rising && [0, n].every(i => {
            for (let x = 0; x <= n/4; x++) if (!(row[4*(i+x)] > 45)) return false
            return true
          })) window.propagated = true
        }
        return
      }
      const w = this.drawingBufferWidth, h = this.drawingBufferHeight
      if (this.canvas.classList.contains('whirling') && !window.goldVortex) {
        const row = new Uint8Array(w * 4)
        this.readPixels(0, Math.floor(h / 2), w, 1, this.RGBA, this.UNSIGNED_BYTE, row)
        // The middle of the roll should carry gold to the far left too.
        window.goldVortex = [.08, .5, .92].every(f => {
          let gold = 0
          for (let x = Math.floor(w * (f - .04)); x < w * (f + .04); x++) {
            const i = x * 4
            if (row[i] > row[i + 2] + 45 && row[i + 1] > row[i + 2] + 20) gold++
          }
          return gold > .015 * w
        })
      }
      // Check for liquid above the resting pool, inward from both edges.
      if (window.probeCrests) {
        const program = this.getParameter(this.CURRENT_PROGRAM)
        window.strength = this.getUniform(program, this.getUniformLocation(program, 'splashPower'))
        window.phase = this.getUniform(program, this.getUniformLocation(program, 'crestPhase'))
        const [, age, drive] = this.getUniform(program, this.getUniformLocation(program, 'clock'))
        window.drive = drive
        if (window.handoff) window.handoff.push({ height: window.strength, age, drive })
        const span = w * .264 / 480
        const width = Math.floor(28 * span), height = Math.floor(h * .24)
        const pixels = new Uint8Array(width * height * 4)
        window.crests = [w * .736 + 21 * span, w - 49 * span].map(x => {
          this.readPixels(Math.floor(x), Math.floor(h * .51), width, height, this.RGBA, this.UNSIGNED_BYTE, pixels)
          return pixels.some((red, i) => i % 4 === 0 && red > 230 && pixels[i + 1] > 170)
        })
        // Before the pull, the inner face should slope down into the pool.
        // A folded-over lip would leave a second bright rim above that slope.
        if (window.phase >= .43 && window.strength === 1 && !window.upright) {
          const column = new Uint8Array(4 * h)
          window.upright = [w * .736 + 54 * span, w - 62 * span].every(x => {
            this.readPixels(Math.floor(x), 0, 1, h, this.RGBA, this.UNSIGNED_BYTE, column)
            for (let y = h - 1; y > .26 * h; y--) {
              const bright = column[y * 4] > 220 && column[y * 4 + 1] > 145
              if (bright) return y < .48 * h
            }
            return false
          })
        }
      }
      if (window.splashes) return
      const width = Math.floor(w * .264 * .075)
      const pixels = new Uint8Array(width * 4)
      window.splashes = [Math.round(w * .736), w - width].map(x => {
        this.readPixels(x, Math.floor(h * .53), width, 1, this.RGBA, this.UNSIGNED_BYTE, pixels)
        return pixels.some((red, i) => i % 4 === 0 && red > 210 && pixels[i + 1] > 74)
      })
    }
  })
  await page.goto(server.resolvedUrls.local[0] + '?liquid=ultra')
  await page.waitForSelector('#spin:enabled')
  assert.equal(await poweredVisible(), false)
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
  await page.waitForSelector('.deck-water.powered')
  assert.deepEqual(await page.evaluate(() => window.splashes), [false, false], 'Calm pool with reduced motion')
  assert.equal(await page.locator('#spin').evaluate(button => getComputedStyle(button, '::before').display), 'none')
  const glow = () => page.locator('#spin > span').evaluate(label => getComputedStyle(label).animationName)
  assert.equal(await glow(), 'none')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  assert.equal(await glow(), 'spin-polish')
  await page.evaluate(() => { window.probeCrests = true })
  await page.waitForFunction(() => window.strength === 0)
  assert.equal(await page.evaluate(() => window.waveWidth), undefined)
  await page.hover('#spin')
  await page.waitForFunction(() => window.propagated && window.upright && window.crests.every(Boolean))
  assert.equal(await page.evaluate(() => window.waveWidth), 96)
  await page.mouse.move(0, 0)
  await page.waitForFunction(() => window.strength === 0)
  await page.evaluate(() => { window.probeCrests = false })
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
    const header = await page.locator('header').boundingBox()
    assert(box.x >= warning.x + warning.width, 'Active powers must clear the overflow warning')
    assert(box.y >= header.y && box.y + box.height <= header.y + header.height)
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
  assert(await page.locator('header #active-powers').isVisible())
  const single = await banner.boundingBox()
  const top = await page.locator('header').boundingBox()
  assert(single.y >= top.y && single.y + single.height <= top.y + top.height)
  await banner.click()
  await page.waitForSelector('#modal[open]')
  await page.click('#close')
  assert.equal(await cherryPreview.textContent(), 'Next +4')
  await page.click('#spin')
  await page.click('#skip')
  await page.waitForSelector('#spin:enabled')
  const result = await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1')))
  assert.deepEqual(result.lines, [0, 1, 2])
  assert.equal(result.last.completed[0].fruit, 3)
  assert.deepEqual(result.boosts, [3])
  await page.waitForSelector('.deck-water.powered')
  const paused = createGame(52)
  assert(spin(paused).offer)
  paused.boosts = [1,5]
  paused.boostTurns = [0,2,0,0,0,1]
  await load(paused)
  assert.match(await banner.innerText(), /paused/i)
  assert.equal(await poweredVisible(), false)
  await page.click('#decline')
  assert.match(await banner.innerText(), /active/i)
  await page.waitForSelector('.deck-water.powered')
  await page.click('#spin')
  await page.waitForSelector('#spin.busy')
  assert.equal(await page.locator('#spin').evaluate(button => getComputedStyle(button, '::before').display), 'none')
  await page.click('#skip')
  await page.waitForSelector('#spin:enabled')
  assert.equal(await banner.locator(':scope > span').count(), 1)
  assert.match(await banner.innerText(), /last spin/i)
  // The outcome spends the last turn immediately, but the liquid stays gold
  // until the animation finishes. The rotor stays in its normal position.
  const last = createGame(12)
  last.boosts = [5]
  last.boostTurns = [0, 0, 0, 0, 0, 1]
  await page.setViewportSize({width: 1280, height: 720})
  await load(last)
  await page.waitForSelector('.deck-water.powered.rotor')
  const label = () => page.locator('#spin > span').evaluate(el => el.getBoundingClientRect().x)
  const x = await label()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.click('#spin')
  await page.waitForFunction(() => window.goldVortex)
  await page.waitForSelector('#spin:enabled')
  await page.waitForSelector('.deck-water.rotor:not(.powered)')
  assert(Math.abs(await label() - x) < 1)
  await page.evaluate(game => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), g)
  await page.goto(server.resolvedUrls.local[0] + '?liquid=high')
  await page.waitForSelector('.deck-water.powered')
  await page.evaluate(() => { window.probeCrests = true })
  await page.hover('#spin')
  await page.waitForFunction(() => window.propagated && window.upright && window.crests.every(Boolean))
  assert.equal(await page.evaluate(() => window.waveWidth), 48)
  await page.waitForFunction(() => window.phase >= .43)
  const steps = await page.evaluate(() => window.waveSteps)
  await page.waitForTimeout(1000)
  assert.equal(await page.evaluate(() => window.waveSteps), steps, 'Hover must hold the first crest')
  assert.equal(await page.evaluate(() => window.strength), 1)
  await page.evaluate(() => { window.handoff = [] })
  await page.mouse.down()
  await page.waitForFunction(() => window.drive > .6)
  assert.equal(await page.evaluate(() => window.strength), 1, 'Press must keep the crests raised')
  await page.mouse.up()
  await page.waitForSelector('#spin.busy')
  await page.mouse.move(0, 0)
  await page.waitForFunction(() => window.handoff.some(f => f.age < 3.52 && !f.height))
  const handoff = await page.evaluate(() => window.handoff)
  assert(handoff.filter(f => f.age === 10).every(f => f.height === 1), 'Hold throughout pre-spin effects')
  assert(handoff.some(f => f.age < .64 && f.height && f.drive), 'Carry crests into the vortex')
  assert.equal(await page.evaluate(() => window.waveSteps), steps, 'Keep the original wave field')
  assert.deepEqual(errors, [])
  console.log('Timed powers, pause, countdown and stacked layouts passed.')
} finally {
  await browser.close()
  await server.close()
}
