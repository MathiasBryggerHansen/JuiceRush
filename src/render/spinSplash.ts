import { compilePass, triangle } from './gpuLiquid'
import type { LiquidMode } from './liquidQuality'
import solver from './splashStep.frag?raw'

// Two rows of a height field, one per side. The surface pass samples
// the result directly, so a wave always has water beneath its crest.
export function spinSplash(gl: WebGL2RenderingContext, mode: Exclude<LiquidMode, 'light'>) {
  const width = mode === 'ultra' ? 96 : 48
  const dt = 1 / (mode === 'ultra' ? 120 : 60)
  const step = compilePass(gl, triangle, solver)
  function target() {
    const tex = gl.createTexture()!, fbo = gl.createFramebuffer()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG16F, width, 2)
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR)
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Wave framebuffer unavailable')
    return { tex, fbo }
  }
  gl.activeTexture(gl.TEXTURE1)
  let current = target(), next = target()
  step.use()
  gl.uniform1i(step.u('state'), 1)
  gl.uniform1f(step.u('dt'), dt)
  const phase = step.u('phase')
  const angles = new Float32Array(2)
  let time = 0, pending = 0
  return {
    mode,
    dispose() {
      for (const t of [current, next]) {
        gl.deleteTexture(t.tex)
        gl.deleteFramebuffer(t.fbo)
      }
      gl.deleteProgram(step.prog)
    },
    advance(elapsed: number, start: boolean, held: boolean, now: number, bias: number) {
      gl.activeTexture(gl.TEXTURE1)
      step.use()
      if (start) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, current.fbo)
        gl.clear(gl.COLOR_BUFFER_BIT)
        pending = time = 0
        angles.fill(0)
        gl.uniform1f(step.u('seed'), now)
      }
      pending += Math.min(elapsed, .05)
      gl.uniform1f(step.u('bias'), bias * .08)
      gl.uniform1f(step.u('pressure'), Number(held))
      gl.viewport(0, 0, width, 2)
      while (pending >= dt - 1e-6) {
        time += dt
        pending -= dt
        gl.uniform1f(step.u('time'), time)
        // The lip and the pressure pulse must share the same fixed-step clock.
        angles[0] = time * 8.4
        angles[1] = time * 8.86
        gl.uniform2fv(phase, angles)
        gl.bindTexture(gl.TEXTURE_2D, current.tex)
        gl.bindFramebuffer(gl.FRAMEBUFFER, next.fbo)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        const tmp = next
        next = current
        current = tmp
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.bindTexture(gl.TEXTURE_2D, current.tex)
      gl.activeTexture(gl.TEXTURE0)
      return angles
    },
  }
}
