// Hardware WebGL 2, using real spins and isolated saves. Build dist first.
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const {
  module: { createGame, createRun, spin, spinLevel, hold, toggleLine, juiceLine, slot, LINES },
} = await runnerImport('./src/engine/game.ts')
const {
  module: { cues },
} = await runnerImport('./src/render/liquidCue.ts')
const names = ['zest', 'concentrate', 'basket', 'wild', 'flavor', 'royal']
function setup(kind) {
  if (kind === 'challenge' || kind === 'legendary') {
    const royal = kind === 'challenge'
    const g = createGame(royal ? 121 : 6513)
    for (let i = 0; i < (royal ? 7 : 1); i++) spin(g)
    g.rng = royal ? 94 : 8
    return g
  }
  if (kind === 'upgrade') {
    const g = createGame(1)
    g.levelTasks = g.stats.completed = 6
    g.levelScore = 1000000
    g.levelSpins = g.stats.spins = 19
    spin(g)
    return g
  }
  const f = names.indexOf(kind)
  const g = createRun([48, 48, 20, 427, 89, 48][f])
  for (let i = 0; i < 3; i++) spin(g)
  toggleLine(g, 3)
  toggleLine(g, 4)
  if (f === 2 || f === 4) {
    const row = f === 2 ? LINES[juiceLine(g)][3] : 1
    g.wheels[3].tiers[slot(g.wheels[3], row)] = f === 2 ? 5 : 3
    if (f === 4) hold(g, 3)
  } else
    for (const wheel of g.wheels)
      wheel.strip.forEach((v, i) => {
        if (v === f || (f === 1 && v === 0)) wheel.tiers[i] = f === 3 ? 4 : 3
      })
  if (kind === 'royal')
    for (const w of g.wheels) w.tiers = w.strip.map((v) => (v === 5 ? 5 : v === 0 ? 3 : 0))
  return g
}
const base = process.env.SHOWCASE_URL
const server = base ? null : await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: process.platform === 'win32' ? ['--use-angle=d3d11'] : [] })
const mobile = !!process.env.MOBILE
const mode = process.env.QUALITY || 'ultra'
const folder = '.artifacts/special-' + (base ? 'live-' : '') + mode + (mobile ? '-mobile' : '')
mkdirSync(folder, { recursive: true })
const failures = []
try {
  for (const kind of process.argv.length > 2
    ? process.argv.slice(2)
    : ['challenge', 'upgrade', 'legendary', ...names]) {
    const saved = setup(kind)
    const expected = structuredClone(saved)
    const challenge = kind === 'challenge' || kind === 'legendary'
    if (kind === 'upgrade') assert(spinLevel(expected))
    else assert(spin(expected, challenge ? (kind === 'challenge' ? 50 : 80) : undefined))
    const p = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1862, height: 846 },
      reducedMotion: 'reduce',
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(String(e)))
    p.on('console', (m) => {
      if (
        /GL_INVALID|GL_OUT_OF|Using procedural|Using light glass|shader error|Using Canvas Pump/i.test(
          m.text(),
        )
      )
        errors.push(m.text())
    })
    await p.addInitScript((saved) => {
      localStorage.setItem('juice-rush.v1', JSON.stringify(saved))
      localStorage.setItem('juice-rush.guide', JSON.stringify({ enabled: false, learned: [] }))
      window.liquidSteps = {}
      const gl = WebGL2RenderingContext.prototype,
        uniform = gl.uniform4fv,
        draw = gl.drawArrays
      gl.uniform4fv = function (loc, value, ...args) {
        if (loc && value.length === 4) this.cue = value[0]
        return uniform.call(this, loc, value, ...args)
      }
      const viewport = gl.viewport
      gl.viewport = function (x, y, w, h) {
        this.h = h
        return viewport.call(this, x, y, w, h)
      }
      gl.drawArrays = function (...args) {
        if (this.h === 2 && this.cue > 0) liquidSteps[this.cue] = (liquidSteps[this.cue] || 0) + 1
        return draw.apply(this, args)
      }
    }, saved)
    try {
      await p.goto((base || server.resolvedUrls.local[0]) + '?liquid=' + mode)
      const control = challenge ? '#accept:enabled' : kind === 'upgrade' ? '[data-roll]' : '#spin:enabled'
      await p.waitForSelector(control, { timeout: 8500 })
      await p.emulateMedia({ reducedMotion: 'no-preference' })
      if (challenge) await p.click('#accept')
      await p.click(kind === 'upgrade' ? '[data-roll]' : '#spin')
      const index = cues.indexOf(kind)
      await p.waitForFunction((i) => liquidSteps[i] >= 5, index, { timeout: 14500 })
      const selected = await p.evaluate(
        () =>
          document.querySelector('main').dataset.legendaryQuality ||
          document.querySelector('main').dataset.effectQuality,
      )
      if (mode !== 'auto') assert.equal(selected, mode)
      await p.waitForTimeout(kind === 'royal' ? 1150 : kind === 'upgrade' ? 305 : challenge ? 760 : 145)
      await p.screenshot({ path: folder + '/' + kind + '.png' })
      if (challenge) {
        await p.waitForSelector('main[data-victory]', { timeout: 10000 })
        await p.waitForTimeout(510)
        await p.screenshot({ path: folder + '/' + kind + '-win.png' })
      }
      if (kind === 'upgrade') await p.waitForSelector('[data-module]', { timeout: 13000 })
      else await p.waitForSelector('#spin:enabled', { timeout: 24000 })
      const data = await p.evaluate(() => ({
        frames: liquidSteps,
        saved: JSON.parse(localStorage.getItem('juice-rush.v1')),
        current: document.querySelector('main').dataset.effectCurrent,
      }))
      assert.equal(data.current, undefined)
      assert.deepEqual(errors, [])
      assert.deepEqual(data.saved, expected)
      console.log('verified', kind, data.frames)
    } catch (e) {
      failures.push(kind)
      console.error(
        kind,
        String(e).slice(0, 320),
        errors.slice(0, 2),
        await p.evaluate(() => [liquidSteps, { ...document.querySelector('main')?.dataset }]),
      )
      await p.screenshot({ path: folder + '/' + kind + '-failed.png' })
    } finally {
      await p.close()
    }
  }
  assert.deepEqual(failures, [])
} finally {
  await browser.close()
  await server?.close()
}
