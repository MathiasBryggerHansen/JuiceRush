import particle from './pumpSpray.vert?raw'
import type { Texture } from 'pixi.js'
import { gpuLiquid, compilePass, setJet, triangle } from './gpuLiquid'
import { LiquidQuality, requestedLiquid } from './liquidQuality'
import { pumpMotion } from './pumpMotion'
import { legendaryMotion } from './legendaryMotion'
import type { LegendaryPlan } from '../fx/challenge'
import type { PumpPlan } from '../fx/pumpPlan'
import liquid from './pumpLiquid.frag?raw'
import bubbles from './pumpBubble.frag?raw'
import glass from './pumpGlass.frag?raw'
const shaders = [liquid, bubbles, glass]
const W = 1862,
  H = 846
const panes = [
  [22, 15, 1818, 120],
  [30, 170, 402, 434],
  [475, 199, 912, 396],
  [1423, 170, 402, 434],
  [21, 633, 1820, 164],
]
type Draw = (panel: number, fn: (g: CanvasRenderingContext2D, w: number, h: number) => void) => void
export function pumpGlass() {
  const renderer = document.createElement('canvas')
  const context = renderer.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    failIfMajorPerformanceCaveat: true,
  })
  if (!context) return
  const gl = context
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  if (ext && /software renderer|swiftshader|llvmpipe/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)))
    return
  let sim: ReturnType<typeof gpuLiquid>
  try {
    sim = gpuLiquid(gl, true, bubbles)
  } catch (error) {
    console.warn('Using procedural Pump', error)
  }
  const quality = new LiquidQuality(!!sim, requestedLiquid())
  let resolution = quality.mode === 'light' ? 0.5 : 1
  renderer.width = W * resolution
  renderer.height = H * resolution
  gl.viewport(0, 0, renderer.width, renderer.height)
  const fruits = document.createElement('canvas')
  fruits.width = 6 * 320
  fruits.height = 3 * 320
  const fluid = compilePass(gl, triangle, shaders[0]),
    ball = compilePass(gl, particle, shaders[1]),
    lens = compilePass(gl, triangle, shaders[2])
  fluid.use()
  gl.uniform1i(fluid.u('velocity'), 4)
  ball.use()
  gl.uniform1i(ball.u('velocity'), 4)
  function tex(n: number, img?: HTMLCanvasElement) {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + n)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    const target = gl.TEXTURE_2D
    for (const prop of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(target, prop, gl.LINEAR)
    for (const prop of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(target, prop, gl.CLAMP_TO_EDGE)
    if (img) gl.texImage2D(target, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    else
      gl.texImage2D(target, 0, gl.RGBA, renderer.width, renderer.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    return texture
  }
  function layer(index: number) {
    const target = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, target)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex(index), 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('Unsupported render target')
    return target
  }
  let water = layer(0),
    withBubbles = layer(1)
  tex(3, fruits)
  function upload(index: number, img: HTMLCanvasElement) {
    gl.activeTexture(gl.TEXTURE0 + index)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, img)
  }
  ball.use()
  gl.uniform1i(ball.u('field'), 0)
  gl.uniform1i(ball.u('atlas'), 3)
  lens.use()
  gl.uniform1i(lens.u('field'), 1)
  function attributes(buffer: WebGLBuffer, first = 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, i ? 3 : 4, gl.FLOAT, false, 28, first * 28 + i * 16)
      gl.vertexAttribDivisor(i, 1)
    }
    gl.bindVertexArray(null)
    return vao
  }
  const buffer = gl.createBuffer()!,
    seeds = gl.createBuffer()!
  const vao = attributes(buffer),
    drift = attributes(seeds),
    jet = attributes(seeds, 1250)
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

  function resize() {
    const target = quality.mode === 'light' ? 0.5 : 1
    if (target === resolution) return
    resolution = target
    renderer.width = W * target
    renderer.height = H * target
    gl.viewport(0, 0, renderer.width, renderer.height)
    for (const frame of [water, withBubbles]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.deleteTexture(
        gl.getFramebufferAttachmentParameter(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0,
          gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME,
        ),
      )
      gl.deleteFramebuffer(frame)
    }
    water = layer(0)
    withBubbles = layer(1)
  }
  return (seq: PumpPlan | LegendaryPlan, tiers: Texture[][]) => {
    if (gl.isContextLost()) return
    const legendary = 'targets' in seq
    const motion = legendary ? legendaryMotion(seq, tiers[0], !!sim) : pumpMotion(seq, !!sim)
    const jets = 'pressureAt' in motion
      ? { cue: seq.cue, finish: seq.finish, pressureAt: motion.pressureAt, deckWidth: panes[4][2] }
      : undefined
    sim?.reset(motion.initial)
    if (motion.spray) {
      gl.bindBuffer(gl.ARRAY_BUFFER, seeds)
      gl.bufferData(gl.ARRAY_BUFFER, motion.spray, gl.STATIC_DRAW)
    }
    quality.begin()
    const inks: number[] = legendary ? [1, 0.41, 0.01, 1, 0.74, 0.12, 1, 0.24, 0.02] : []
    if (!legendary) {
      const ctx = fruits.getContext('2d')!
      ctx.clearRect(0, 0, fruits.width, fruits.height)
      for (let i = 0; i < 3; i++) {
        const row = seq.rows[i % seq.rows.length]
        inks.push(...[1, 3, 5].map((k) => parseInt(row.color.slice(k, k + 2), 16) / 255))
        for (let j = 0; j <= 5; j++) {
          const tile = tiers[j][row.fruit],
            f = tile.frame
          ctx.drawImage(tile.source.resource, f.x, f.y, f.width, f.height, j * 320, i * 320, 320, 320)
        }
      }
      upload(3, fruits)
    }
    function drawGL(state: ReturnType<typeof motion.show>, boardScaleY: number) {
      const { t, power, stage, upcoming, hitAge } = state
      const beat = t < seq.finish ? seq.beat : legendary ? seq.victory : seq.bonus.beat

      if (sim) {
        const pulse = hitAge.reduce((sum, h) => sum + 0.24 * Math.exp(-(((h - 0.08) / 0.14) ** 2)), 0)
        const hold = Math.exp(-(((t - seq.finish + 0.38) / 0.235) ** 2))
        const push = Math.exp(-(((t - seq.finish - 0.11) / 0.17) ** 2))
        const surge = 'pulse' in state
          ? 0.65 * state.pulse * Math.exp(-(((state.phase - 0.74) / 0.13) ** 2))
          : 0.48 * (0.5 + 0.5 * Math.cos((Math.PI * 2 * (t - seq.finish)) / beat)) ** 4
        sim.advance(
          quality.mode,
          t - seq.cue,
          power,
          pulse - 0.73 * hold + 1.4 * push + surge,
          legendary ? { kind: 'legendary', phase: state.progress, strength: power } : undefined,
          jets,
        )
      }
      for (const prog of [fluid, ball, lens]) {
        prog.use()
        if (jets && 'pulseRow' in state) {
          setJet(gl, prog, jets, t)
          gl.uniform1i(prog.u('fruitCount'), state.levels.length)
          gl.uniform1i(prog.u('pulseRow'), state.pulseRow)
        }
        for (const [tag, n] of Object.entries({
          t,
          power,
          scale: resolution,
          boardScaleY,
          legendary: Number(legendary),
          flowing: Number(!!sim && quality.mode !== 'light'),
          beat,
          cue: seq.cue,
          finishAt: seq.finish,
          drainAt: seq.drain,
          reelX: legendary ? 931 : 547 + seq.wheel * 129,
        }))
          gl.uniform1f(prog.u(tag), n)
        for (const [tag, v] of Object.entries({
          stage,
          upcoming,
          hitAge,
          centers: legendary ? [654, 931, 1208] : seq.centers,
          'juice[0]': inks,
        }))
          gl.uniform3fv(prog.u(tag), v)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, water)
      fluid.use()
      if (jets && (!sim || quality.mode === 'light')) {
        const trail = jets.pressureAt(t - 0.1)
        gl.uniform4f(fluid.u('trailingJet'), trail.t, trail.progress, trail.phase, trail.pulse)
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, withBubbles)
      gl.blitFramebuffer(
        0,
        0,
        renderer.width,
        renderer.height,
        0,
        0,
        renderer.width,
        renderer.height,
        gl.COLOR_BUFFER_BIT,
        gl.NEAREST,
      )
      gl.bindFramebuffer(gl.FRAMEBUFFER, withBubbles)
      ball.use()
      gl.enable(gl.BLEND)
      if (sim) {
        sim.draw(t, power, inks, hitAge)
        ball.use()
      }
      if (!legendary) {
        const mode = quality.mode
        gl.bindVertexArray(drift)
        gl.uniform1i(ball.u('spray'), 1)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, mode === 'ultra' ? 980 : mode === 'high' ? 650 : 340)
        if (t - seq.cue < 2.1) {
          gl.bindVertexArray(jet)
          gl.uniform1i(ball.u('spray'), 2)
          gl.drawArraysInstanced(
            gl.TRIANGLE_STRIP,
            0,
            4,
            mode === 'ultra' ? 340 : mode === 'high' ? 240 : 160,
          )
        }
        gl.uniform1i(ball.u('spray'), 0)
      }
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      const instances = motion.particles(state, quality.mode === 'light')
      gl.bufferData(gl.ARRAY_BUFFER, instances, gl.DYNAMIC_DRAW)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, instances.length / 7)
      gl.bindVertexArray(null)
      gl.disable(gl.BLEND)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      lens.use()
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    let last = 0
    return (elapsed: number, draw: Draw, portrait?: { w: number; h: number }[]) => {
      if (gl.isContextLost()) return
      const now = performance.now()
      if (last && !document.hidden) quality.sample(now - last)
      last = now
      resize()
      const state = motion.show(elapsed + seq.cue)
      // Keep using the same liquid field on rotation. Frame the wide header
      // and deck around their centers and show horizontal slices of the two
      // bubble chambers. The whole reel window must stay visible.
      const aspect = ({ w, h }: { w: number; h: number }) => w / h
      const boardScaleY = portrait ? aspect(portrait[2]) * panes[2][3] / panes[2][2] : 1
      if (jets) jets.deckWidth = portrait ? Math.min(panes[4][2], aspect(portrait[4]) * panes[4][3]) : panes[4][2]
      drawGL(state, boardScaleY)
      panes.forEach(([x, y, w, h], j) =>
        draw(j, (g, width, height) => {
          if (portrait && j !== 2) {
            const fit = Math.min(w / width, h / height)
            x += (w - width * fit) / 2
            y += (h - height * fit) / 2
            w = width * fit
            h = height * fit
          }
          if (!legendary || j !== 2)
            g.drawImage(
              renderer,
              x * resolution,
              y * resolution,
              w * resolution,
              h * resolution,
              0,
              0,
              width,
              height,
            )
          if (!legendary && (j === 1 || j === 3)) return
          g.save()
          g.scale(width / w, height / h)
          if (!legendary || j !== 2) g.translate(-x, -y)
          if (portrait && j === 2) {
            g.translate(0, 515)
            g.scale(1, boardScaleY)
            g.translate(0, -535)
          }
          if (portrait && 'pressureAt' in motion) motion.score(g, j, state, w)
          else motion.score(g, j, state)
          g.restore()
        }),
      )
      return quality.mode
    }
  }
}
