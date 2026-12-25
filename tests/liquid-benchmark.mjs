// Run against dist on an otherwise idle machine. Optional arguments:
// node tests/liquid-benchmark.mjs 2 3830 1718 ultra,high,light,auto
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import assert from 'node:assert/strict'
const [runs = '2', width = '3830', height = '1718', levels = 'ultra,high,light,auto'] = process.argv.slice(2)
const {
  module: { createGame, juiceWheel, spin },
} = await runnerImport('./src/engine/game.ts')
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({
  args: [
    '--enable-webgl',
    '--autoplay-policy=no-user-gesture-required',
    ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
  ],
})
const gpu = spawn('nvidia-smi', [
  '--query-gpu=power.draw,utilization.gpu',
  '--format=csv,noheader,nounits',
  '-lms',
  '200',
])
gpu.on('error', () => console.warn('Power sampling unavailable'))
const samples = [],
  results = []
createInterface({ input: gpu.stdout }).on('line', (line) => {
  const [watts, busy] = line.split(',').map(Number)
  if (Number.isFinite(watts)) samples.push({ at: Date.now(), watts, busy })
})
const avg = (a) => a.reduce((x, v) => x + v, 0) / a.length
const pct = (a, q) => a.slice().sort((x, y) => x - y)[Math.floor(q * a.length)]
const round = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null)
const viewport = { width: Number(width), height: Number(height) }
let renderer
function instrument(saved) {
  localStorage.setItem('juice-rush.v1', JSON.stringify(saved))
  localStorage.setItem('juice-rush.guide', JSON.stringify({ enabled: false, learned: [] }))
  const data = (window.bench = { frames: [], gpu: [], passes: 0, errors: [] })
  const ctx = WebGL2RenderingContext.prototype
  const contexts = new WeakMap()
  const view = ctx.viewport
  ctx.viewport = function (x, y, w, h) {
    this.simWidth = w
    return view.call(this, x, y, w, h)
  }
  const bind = ctx.bindFramebuffer
  ctx.bindFramebuffer = function (type, fbo) {
    const info = contexts.get(this)
    if (info && type !== this.READ_FRAMEBUFFER) info.target = fbo
    return bind.call(this, type, fbo)
  }
  for (const name of ['drawArrays', 'drawArraysInstanced']) {
    const draw = ctx[name]
    ctx[name] = function (...args) {
      const gl = this,
        w = gl.drawingBufferWidth
      if (gl.canvas.isConnected || ![840, 931, 1862].includes(w)) return draw.call(gl, ...args)
      let info = contexts.get(gl)
      if (!info) {
        const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
        info = { ext, pending: [], target: gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) }
        contexts.set(gl, info)
      }
      const { ext, pending } = info
      if (!info.active) {
        if (ext) {
          if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
            for (const q of pending) gl.deleteQuery(q)
            pending.length = 0
          }
          while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
            const q = pending.shift()
            data.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
            gl.deleteQuery(q)
          }
          info.query = gl.createQuery()
          gl.beginQuery(ext.TIME_ELAPSED_EXT, info.query)
        }
        info.active = true
      }
      if (name === 'drawArraysInstanced' && info.target && [168, 336, 224, 448].includes(gl.simWidth))
        data.passes++
      const value = draw.call(gl, ...args)
      if (!info.target && (w === 840 ? name === 'drawArraysInstanced' : name === 'drawArrays')) {
        if (ext) {
          gl.endQuery(ext.TIME_ELAPSED_EXT)
          pending.push(info.query)
        }
        info.active = false
        data.context = gl
      }
      return value
    }
  }
  let last
  requestAnimationFrame(function tick(t) {
    const m = document.querySelector('main')?.dataset
    const mode = m?.pumpQuality || m?.liquid
    if (mode && mode !== 'starting') {
      if (last) data.frames.push([mode, t - last])
      last = t
    } else last = 0
    requestAnimationFrame(tick)
  })
}
try {
  for (let run = 0; run < Number(runs); run++) {
    const modes = levels.split(',')
    if (run % 2) modes.reverse()
    for (const mode of modes)
      for (const effect of ['spin', 'pump']) {
        const pump = effect === 'pump'
        const game = createGame(pump ? 52 : 874)
        if (pump) game.juice = [130, 112, 123, 128, 124, 115]
        const expected = structuredClone(game)
        if (pump) juiceWheel(expected, 2)
        else assert.equal(spin(expected).hits[0].paid, 21)
        const p = await browser.newPage({ viewport, reducedMotion: 'reduce' })
        const errors = []
        p.on('pageerror', (e) => errors.push(e.message))
        p.on('console', (e) => {
          if (/GL_INVALID|GL_OUT_OF|Using procedural|shader error/i.test(e.text())) errors.push(e.text())
        })
        await p.addInitScript(instrument, game)
        await p.goto(server.resolvedUrls.local[0] + '?liquid=' + mode)
        await p.waitForSelector('#spin:enabled')
        await p.emulateMedia({ reducedMotion: 'no-preference' })
        await p.waitForTimeout(500)
        if (pump) {
          await p.click('#juice')
          await p.waitForTimeout(350)
          const reel = p.locator('.hold[data-i="2"]')
          await reel.click()
          await p.waitForTimeout(270)
          await reel.click()
        } else await p.click('#spin')
        await p.waitForFunction(() => bench.frames.length > 2, null, { timeout: 8500 })
        const at = Date.now()
        await p.waitForFunction(
          () => !document.querySelector('main').dataset.show && document.querySelector('#skip').hidden,
          null,
          { timeout: 18000 },
        )
        const power = samples.filter((row) => row.at > at + 950)
        const d = await p.evaluate(() => {
          const { context: g, frames, gpu, passes } = bench
          const ext = g.getExtension('WEBGL_debug_renderer_info')
          return {
            frames,
            gpu,
            passes,
            renderer: ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'Unknown GPU',
            error: g.getError(),
          }
        })
        renderer = d.renderer
        assert.equal(d.error, 0)
        assert.deepEqual(errors, [])
        assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('juice-rush.v1'))), expected)
        const ft = d.frames.map((f) => f[1])
        const actual = [...new Set(d.frames.map((f) => f[0]))]
        if (mode !== 'auto') assert.deepEqual(actual, [mode])
        if (mode === 'ultra' || mode === 'high') assert(d.passes > 10, 'No simulation steps')
        if (mode === 'light') assert.equal(d.passes, 0)
        const stat = {
          run: run + 1,
          effect,
          mode,
          actual,
          frames: ft.length,
          fps: round(1000 / avg(ft)),
          p95ms: round(pct(ft, 0.95)),
          over25ms: ft.filter((v) => v > 25).length,
          passes: d.passes,
          timers: d.gpu.length,
          gpuMedian: round(pct(d.gpu, 0.5)),
          gpuP95: round(pct(d.gpu, 0.95)),
          watts: round(avg(power.map((r) => r.watts))),
        }
        console.log(JSON.stringify(stat))
        results.push({ stat, power, frameMs: ft, gpuMs: d.gpu })
        await p.close()
      }
  }
} finally {
  gpu.kill()
  mkdirSync('.artifacts', { recursive: true })
  writeFileSync(
    '.artifacts/liquid-bench-' + Date.now() + '.json',
    JSON.stringify({ viewport, renderer, results }),
  )
  await browser.close()
  await server.close()
}
