import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const {
  module: { createGame, spin },
} = await runnerImport('./src/engine/game.ts')
const server = process.argv[2]
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
await mkdir('.artifacts/collection', { recursive: true })
try {
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', (err) => {
      errors.push(err.message)
      console.log(err.message)
    })
    page.on('console', (msg) => {
      if (msg.type() === 'error' || /shader error|INVALID_OPERATION/i.test(msg.text())) {
        console.log(msg.text())
        errors.push(msg.text())
      }
    })
    await page.addInitScript(() => {
      const draw = WebGL2RenderingContext.prototype.drawElements
      const programs = new WeakMap()
      window.draws = 0
      window.samples = []
      WebGL2RenderingContext.prototype.drawElements = function (...args) {
        if (this.canvas.closest('#stage')) {
          const program = this.getParameter(this.CURRENT_PROGRAM)
          if (!programs.has(program))
            programs.set(
              program,
              this.getAttachedShaders(program).some(
                (s) => this.getShaderSource(s).includes('uFruit;') && this.getShaderSource(s).includes('vPhase'),
              ),
            )
          if (programs.get(program)) {
            window.draws++
            const task = !!document.querySelector('.task-payout')
            if ((task ? [2, 8, 15, 18] : [11, 16, 19]).includes(window.draws)) {
              // Sample only the collection draw so moving cabinet lights and
              // other layers cannot hide an escape through the reel mask.
              const w = this.drawingBufferWidth,
                h = this.drawingBufferHeight
              const canvas = this.canvas.getBoundingClientRect()
              const route = task
                ? ['#tasks', innerWidth > innerHeight ? 'header' : '#board', '#tanks']
                : ['#board']
              const panels = route.map((q) => document.querySelector(q).getBoundingClientRect())
              const touched = new Set()
              const pixels = () => {
                const rgba = new Uint8Array(w * h * 4)
                this.readPixels(0, 0, w, h, this.RGBA, this.UNSIGNED_BYTE, rgba)
                return new Uint32Array(rgba.buffer)
              }
              const a = pixels()
              draw.apply(this, args)
              const b = pixels()
              let changed = 0,
                escaped = 0
              for (let i = 0; i < a.length; i++) {
                if (a[i] === b[i]) continue
                changed++
                const x = canvas.x + (((i % w) + 0.5) * canvas.width) / w
                const y = canvas.bottom - ((Math.floor(i / w) + 0.5) * canvas.height) / h
                const panel = panels.findIndex(
                  (b) => x >= b.left - 1 && x <= b.right + 1 && y >= b.top - 1 && y <= b.bottom + 1,
                )
                if (panel < 0) escaped++
                else touched.add(route[panel])
              }
              window.samples.push({ changed, escaped, touched: [...touched] })
              return
            }
          }
        }
        return draw.apply(this, args)
      }
    })
    const url = process.argv[2] || server.resolvedUrls.local[0]
    await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') })
    await page.clock.pauseAt(new Date('2026-01-01T10:00:20Z'))
    await page.goto(url)
    await page.waitForSelector('#spin:enabled')
    for (const mode of ['task', 'tidal', 'vortex', 'basket', 'off', 'reduced']) {
      const g = createGame(2)
      g.sound = false
      g.lines = mode === 'off' || mode === 'task' ? [0, 1, 2] : [0, 1, 3]
      if (mode === 'task') g.tasks[0].progress = 9
      g.wheels[2].stop = 6
      if (mode === 'vortex') {
        g.boosts = [2]
        g.boostTurns = [0, 0, 2, 0, 0, 0]
      }
      if (mode === 'basket') g.wheels[5].tiers[1] = 3
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.evaluate((g) => localStorage.setItem('juice-rush.v1', JSON.stringify(g)), g)
      await page.reload()
      await page.waitForSelector('#spin:enabled')
      if (mode !== 'reduced') await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.clock.runFor(90)
      await page.locator('#spin').dispatchEvent('click')
      const initial = g.juice.slice()
      const result = spin(g)
      assert(result)
      const active = !['off', 'reduced'].includes(mode)
      for (const t of [220, 210, 165, 155, 190]) {
        for (let dt = 0; dt < t; dt += 40) await page.clock.fastForward(Math.min(40, t - dt))
        if (active && process.env.REVIEW)
          await page.screenshot({ path: '.artifacts/collection/' + width + '-' + mode + '-' + t + '.png' })
      }
      if (mode === 'basket') for (let j = 0; j < 40; j++) await page.clock.fastForward(50)
      if (mode === 'vortex') for (let j = 0; j < 5; j++) await page.clock.fastForward(40)
      if (mode === 'task') {
        assert.match(await page.innerText('.task-payout strong'), /\+28 CHERRY/)
        for (let j = 0; j < 15; j++) await page.clock.fastForward(40)
      }
      const { draws, samples } = await page.evaluate(() => ({ draws: window.draws, samples: window.samples }))
      console.log(width, mode, draws, samples)
      assert.equal(draws > 0, active)
      if (active) {
        assert(samples.some((s) => s.changed > 100))
        assert(samples.every((s) => s.escaped === 0))
        const balances = await page
          .locator('.tank strong')
          .evaluateAll((nodes) => nodes.map((n) => Number(n.textContent)))
        const expected = result.collected.map((n, f) => initial[f] + n)
        if (mode === 'task') {
          const task = result.completed[0]
          expected[task.fruit] += task.reward
          task.bonus.forEach((value, f) => (expected[f] += value))
          assert.deepEqual(
            new Set(samples.flatMap((s) => s.touched)),
            new Set(['#tasks', width > height ? 'header' : '#board', '#tanks']),
          )
        }
        assert.deepEqual(balances, expected)
      }
      await page.locator('#skip').dispatchEvent('click')
      await page.clock.runFor(80)
      await page.waitForSelector('#spin:enabled')
      assert.equal(await page.locator('.task-payout').count(), 0)
      assert.equal(await page.evaluate(() => window.draws), draws)
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1'))), g)
      assert.deepEqual(errors, [])
    }
    await page.close()
  }
} finally {
  await browser.close()
  await server?.close()
}
