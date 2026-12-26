import { compilePass, triangle } from '../gpuLiquid'
import { random } from '../panelArt'
import { impacts, shardVertices, type Pane } from './fracture'
import common from './common.glsl?raw'
import liquid from './liquid.frag?raw'
import streamV from './stream.vert?raw'
import streamF from './stream.frag?raw'
import dropsV from './droplets.vert?raw'
import dropsF from './droplets.frag?raw'
import glassV from './shards.vert?raw'
import glassF from './shards.frag?raw'
import post from './finish.frag?raw'

// A single transparent layer lets the spill and fragments cross the brass rails.
// Keep the liquid in a separate texture so the moving facets can refract it.
export function drainRenderer(gl: WebGL2RenderingContext) {
  function pass(f: string, v?: string) {
    const shader = compilePass(gl, v ? common + v : triangle, common + f)
    shader.use()
    ;['game', 'grit', 'scene', 'finalScene'].forEach((name, i) => gl.uniform1i(shader.u(name), i))
    gl.uniform1fv(shader.u('impact[0]'), impacts)
    return shader
  }
  const water = pass(liquid),
    stream = pass(streamF, streamV),
    drops = pass(dropsF, dropsV)
  const shards = pass(glassF, glassV),
    finish = pass(post)
  const textures = Array.from({ length: 4 }, (_, i) => {
    const tex = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    const wrap = i === 1 ? gl.REPEAT : gl.CLAMP_TO_EDGE
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, i === 3 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    if (i === 1)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.R8,
        256,
        256,
        0,
        gl.RED,
        gl.UNSIGNED_BYTE,
        Uint8Array.from({ length: 65536 }, (_, j) => random(j) * 256),
      )
    return tex
  })
  const targets = [gl.createFramebuffer(), gl.createFramebuffer()]
  const vao = gl.createVertexArray()
  const buffer = gl.createBuffer()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, 16 * i)
  }
  gl.bindVertexArray(null)
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  return (panes: Pane[], ink: string, source: HTMLCanvasElement) => {
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    const layout = panes.flatMap((p) => [p.x, p.y, p.w, p.h])
    const rgb = [1, 3, 5].map((i) => Math.pow(parseInt(ink.slice(i, i + 2), 16) / 255, 1.72))
    for (const shader of [water, stream, drops, shards, finish]) {
      shader.use()
      gl.uniform2f(shader.u('res'), w, h)
      gl.uniform4fv(shader.u('panes[0]'), layout)
      gl.uniform3fv(shader.u('fruit'), rgb)
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, textures[0])
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    targets.forEach((fb, i) => {
      gl.activeTexture(gl.TEXTURE2 + i)
      gl.bindTexture(gl.TEXTURE_2D, textures[2 + i])
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textures[i + 2], 0)
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw Error('Incomplete drain surface')
    })
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, w, h)
    const vertices = shardVertices(panes)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
    const deck = panes[4],
      phone = h > w
    return (t: number) => {
      const u = Math.min(1, Math.max(0, (t - 0.88) / 0.75))
      const y = 0.5 + (phone ? 0.19 : -0.12) * (1 - u * u * (3 - 2 * u))
      function use(shader: typeof water) {
        shader.use()
        gl.uniform1f(shader.u('t'), t)
        gl.uniform2f(shader.u('eye'), deck.x + deck.w * (phone ? 0.588 : 0.804), deck.y + deck.h * y)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[0])
      use(water)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.enable(gl.BLEND)
      if (t > 0.92 && t < 2.82) {
        use(stream)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 11)
      }
      if (t > 0.89 && t < 3.6) {
        use(drops)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 365)
      }
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, targets[1])
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
      if (t > 0.4 && t < 2.8) {
        use(shards)
        gl.bindVertexArray(vao)
        gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 12)
        gl.bindVertexArray(null)
      }
      gl.disable(gl.BLEND)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.generateMipmap(gl.TEXTURE_2D)
      use(finish)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
  }
}
