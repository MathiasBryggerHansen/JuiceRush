import { type Orb } from './bubbleFlow'
import { makeCurrent, pane, depth, type Current } from './current'
import { lightGlass } from './lightGlass'
import { LiquidQuality } from './liquidQuality'
import liquid from './surge.frag?raw'
import film from './film.frag?raw'
import breakers from './breakers.frag?raw'

const triangle = `#version 300 es
void main(){
 vec2 p=vec2((gl_VertexID << 1)&2,gl_VertexID&2);
 gl_Position=vec4(p*2.-1.,0.,1.);
}`
const bubble = `#version 300 es
layout(location=0) in vec4 data;
layout(location=1) in vec2 shape;
flat out vec4 info;
flat out float opacity;
out vec2 uv;
void main(){
 info=data;opacity=shape.x;
 uv=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*1.14;
 vec2 p=vec2(data.x,452.-data.y)+uv*data.z*vec2(shape.y,1./shape.y);
 gl_Position=vec4(2.*p/vec2(840.,452.)-1.,0.,1.);
}`

// One offscreen atlas for both side glasses. Work at a fixed
// maximum resolution, independent of the desktop's device pixel ratio.
function richGlass() {
  const canvas = document.createElement('canvas')
  const w = (canvas.width = 2 * pane),
    h = (canvas.height = depth)
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    failIfMajorPerformanceCaveat: true,
  })
  if (!gl) return
  // Software rasterizers cannot run the refraction passes at reel speed.
  // The shared Canvas current remains available there.
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  if (info && /swiftshader|llvmpipe|software renderer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return
  }
  function program(g: WebGL2RenderingContext, vert: string, frag: string) {
    const prog = g.createProgram()!
    for (const [kind, source] of [
      [g.VERTEX_SHADER, vert],
      [g.FRAGMENT_SHADER, frag],
    ] as const) {
      const shader = g.createShader(kind)!
      g.shaderSource(shader, source)
      g.compileShader(shader)
      if (!g.getShaderParameter(shader, g.COMPILE_STATUS))
        throw Error(g.getShaderInfoLog(shader) ?? 'Shader compile error')
      g.attachShader(prog, shader)
      g.deleteShader(shader)
    }
    g.linkProgram(prog)
    if (!g.getProgramParameter(prog, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(prog) ?? 'Shader link error')
    g.useProgram(prog)
    const u = (name: string) => g.getUniformLocation(prog, name)
    if (frag === liquid) g.uniform1i(u('currents'), 1)
    return {
      prog,
      time: u('t'),
      power: u('power'),
      beat: u('beatGlow'),
      dye: u('dye'),
      shock: u('shock'),
      heat: u('heat'),
    }
  }
  const water = program(gl, triangle, liquid),
    drops = program(gl, bubble, film),
    surf = program(gl, triangle, breakers)
  const span = gl.getUniformLocation(surf.prog, 'span')
  const size = gl.getUniformLocation(surf.prog, 'size')
  const fbo = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, i ? 2 : 4, gl.FLOAT, false, 24, i * 16)
    gl.vertexAttribDivisor(i, 1)
  }
  gl.bindVertexArray(null)
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  return (field: HTMLCanvasElement, data: Float32Array, count: number, f: Current) => {
    if (gl.isContextLost()) return
    const dye = [1, 3, 5].map((i) => parseInt(f.dye.slice(i, i + 2), 16) / 255)
    gl.activeTexture(gl.TEXTURE1)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, field)
    for (const layer of [water, drops]) {
      gl.useProgram(layer.prog)
      gl.uniform1f(layer.time, f.time)
      gl.uniform1f(layer.power, f.win)
      gl.uniform1f(layer.heat, f.heat)
      gl.uniform1f(layer.shock, f.shock)
      gl.uniform3fv(layer.dye, dye)
      if (layer === water) {
        gl.uniform1f(layer.beat, f.pulse)
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
      } else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.enable(gl.BLEND)
        gl.bindVertexArray(vao)
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
        gl.bindVertexArray(null)
        gl.disable(gl.BLEND)
      }
    }
    // The panel draws consume the atlas synchronously. Then reuse its
    // framebuffer for a shallow band of breakers, with no second GL context.
    const height = f.horizontal ? 136 : 90
    return {
      canvas,
      breakers() {
        gl.viewport(0, 0, w, height)
        gl.useProgram(surf.prog)
        gl.uniform1f(surf.time, f.time * 0.87)
        gl.uniform1f(surf.beat, f.pulse)
        gl.uniform1f(span, f.horizontal ? 6.2 : 11.25)
        gl.uniform2f(size, w, height)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.viewport(0, 0, w, h)
        return height
      },
    }
  }
}

export function createSurge() {
  const requested = new URLSearchParams(location.search).get('liquid')
  const forced = requested === 'rich' || requested === 'light' ? requested : undefined
  let rich: ReturnType<typeof richGlass>
  if (forced !== 'light') {
    try {
      rich = richGlass()
    } catch (e) {
      console.warn('Using light glass', e)
    }
  }
  const quality = new LiquidQuality(!!rich, forced)
  const current = makeCurrent(),
    light = lightGlass()
  const data = new Float32Array(512 * 6)
  let count = 0,
    last = 0,
    previous = -1
  const orb: Orb = (x, y, r, hue, a, s) => {
    if (a < 0.005 || r < 0.5 || x < -r || x > 2 * pane + r) return
    const i = count++ * 6
    data[i] = x
    data[i + 1] = y
    data[i + 2] = r
    data[i + 3] = hue
    data[i + 4] = a
    data[i + 5] = s
  }
  return (f: Current) => {
    const now = performance.now()
    if (f.time < previous || now - last > 500) quality.begin()
    else if (previous >= 0 && !document.hidden) quality.sample(now - last)
    last = now
    previous = f.time
    count = 0
    const field = current(f, orb, quality.mode === 'light')
    if (quality.mode === 'rich') {
      const atlas = rich?.(field, data, count, f)
      if (atlas) return { ...atlas, mode: quality.mode }
      quality.fallback()
    }
    return { canvas: light(field, data, count, f), mode: quality.mode, breakers: undefined }
  }
}
