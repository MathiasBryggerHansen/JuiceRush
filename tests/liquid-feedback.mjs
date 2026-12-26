// Hardware WebGL 2 check. Isolate the simulation from the game clock and the optical passes.
import { chromium } from 'playwright'
import { createServer } from 'vite'
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ args: process.platform === 'win32' ? ['--use-angle=d3d11'] : [] })
try {
  const page = await browser.newPage()
  await page.route('**/feedback.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<body></body>' }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'feedback.html')
  for (const pump of [false, true]) {
    const result = await page.evaluate(async (pump) => {
      const { gpuLiquid } = await import('/src/render/gpuLiquid.ts')
      const shader = await import('/src/render/' + (pump ? 'pumpBubble' : 'spinFilm') + '.frag?raw')
      const gl = document.createElement('canvas').getContext('webgl2')
      const sim = gpuLiquid(gl, pump, shader.default)
      if (!sim) throw Error('Requires float render targets')
      const n = pump ? 28 : 144,
        init = new Float32Array(8 * n)
      for (let i = 0; i < n; i++) {
        const j = i % (n / 2)
        init.set(
          [(i < n / 2 ? 0 : pump ? 1393 : 420) + 80 + 42 * (j % 7), 180 + 30 * Math.floor(j / 7), 0, -20],
          4 * i,
        )
        init.set([13, 0.5, 0.75, 1], (n + i) * 4)
      }
      const fb = gl.createFramebuffer()
      const read = (unit, w, h) => {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0,
          gl.TEXTURE_2D,
          gl.getParameter(gl.TEXTURE_BINDING_2D),
          0,
        )
        const a = new Float32Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, a)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        if (!a.every(Number.isFinite) || gl.getError()) throw Error('Invalid simulation output')
        return a
      }
      // No optical draws are requested here. The only instanced draw adds bubble wakes.
      const wake = gl.drawArraysInstanced.bind(gl)
      function run(mode, enabled) {
        gl.drawArraysInstanced = enabled ? wake : () => {}
        sim.reset(init)
        for (let i = 0; i < 32; i++) sim.advance(mode, i / 60, 0.5, 0.6)
        const grid = mode === 'light' ? null : read(4, ...(pump ? [224, 102] : [168, 90]))
        return { bodies: read(6, n, 2), grid }
      }
      const changed = (a, b) => a.some((x, i) => Math.abs(x - b[i]) > 0.0001)
      for (const mode of ['ultra', 'high', 'light']) {
        const yes = run(mode, true),
          no = run(mode, false)
        if (!changed(yes.bodies, init)) throw Error('Frozen ' + mode)
        if (mode === 'light') {
          if (changed(yes.bodies, no.bodies)) throw Error('Unexpected Light feedback')
        } else if (!changed(yes.grid, no.grid) || !changed(yes.bodies, no.bodies))
          throw Error('Broken two-way feedback ' + mode)
      }
      if (pump) {
        // Hold the rest of the scene fixed. Only the moving stream boundary
        // changes, and no display shader runs during these measurements.
        gl.drawArraysInstanced = wake
        function pulseRun(mode, strength, w, h) {
          sim.reset(init)
          const jets = {
            cue: 4,
            finish: 8,
            pressureAt(t) {
              const phase = (t - 4.2) / 0.45
              return { t, progress: 0.9, phase, pulse: phase > 0 && phase < 1 ? strength : 0 }
            },
          }
          const snapshots = []
          for (let frame = 0; frame <= 41; frame++) {
            sim.advance(mode, frame / 60, 0.5, 0, undefined, jets)
            if ([20, 25, 41].includes(frame)) {
              snapshots.push({
                beads: read(6, 84, 2).slice(28 * 4, 84 * 4),
                grid: mode === 'light' ? null : read(4, w, h),
              })
            }
          }
          return snapshots
        }
        for (const mode of ['ultra', 'high', 'light']) {
          const [w, h] = mode === 'ultra' ? [448, 204] : [224, 102]
          const on = pulseRun(mode, 1, w, h)
          const off = pulseRun(mode, 0, w, h)
          let lift = 0
          for (let i = 1; i < on[1].beads.length; i += 4) {
            lift = Math.max(lift, Math.abs(on[1].beads[i] - 715) - Math.abs(off[1].beads[i] - 715))
          }
          if (lift < 3) throw Error('Stream did not lift beads in ' + mode)
          if (mode === 'light') continue
          const delta = (k, channel, x, y) => {
            const i = 4 * (Math.floor(y * h / 846) * w + Math.floor(x * w / 1862)) + channel
            return on[k].grid[i] - off[k].grid[i]
          }
          // Sample the same column as the pulse enters and leaves it.
          const spread = (k) => delta(k, 1, 1385, 747) - delta(k, 1, 1385, 683)
          if (spread(0) < 10 || spread(1) > -10) throw Error('Missing stream displacement or return flow')
          if (delta(2, 2, 1385, 747) < 0.01) throw Error('Wake vanished with the pulse')
        }
      }
      return pump ? 'PUMP' : 'SPIN'
    }, pump)
    console.log(result, 'passed all three profiles')
  }
} finally {
  await browser.close()
  await server.close()
}
