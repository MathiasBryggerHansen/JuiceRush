import cueLight from './cueLight.frag?raw'
import { cueVector, type LiquidCue } from './liquidCue'
import ribbons from './ribbons.frag?raw'
import { makeSpinCurrent, spinSeeds } from './spinCurrent'
import spinFilm from './spinFilm.frag?raw'
import { type Orb } from './bubbleFlow'
import { makeCurrent, pane, depth, type Current } from './current'
import { lightGlass } from './lightGlass'
import { gpuLiquid, compilePass, triangle } from './gpuLiquid'
import { LiquidQuality, requestedLiquid, type LiquidMode } from './liquidQuality'
import liquid from './surge.frag?raw'
import film from './film.frag?raw'
import breakers from './breakers.frag?raw'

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
    alpha: true,
    premultipliedAlpha: true,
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
    const { prog } = compilePass(g, vert, frag)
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
  let sim: ReturnType<typeof gpuLiquid>
  try {
    sim = gpuLiquid(gl, false, spinFilm)
  } catch (error) {
    console.warn('Using procedural currents', error)
  }
  gl.activeTexture(gl.TEXTURE0)
  const fieldPass = program(gl, triangle, ribbons)
  const effects = program(gl, triangle, cueLight)
  const cueLocation = gl.getUniformLocation(effects.prog, 'cue')
  const cueDetail = gl.getUniformLocation(effects.prog, 'light')
  const detail = gl.getUniformLocation(fieldPass.prog, 'light')
  const water = program(gl, triangle, liquid),
    special = program(gl, bubble, film),
    normal = program(gl, bubble, spinFilm),
    surf = program(gl, triangle, breakers)
  // Feather the seam after refraction, including bubble rims. The same
  // atlas is cropped into two wings around the central lettering.
  const feather = compilePass(
    gl,
    triangle,
    `#version 300 es
precision highp float;
out vec4 frag;
void main(){
 float a=smoothstep(0.,114.,abs(gl_FragCoord.x-420.));
 frag=vec4(a);
}`,
  )
  const horizontal = gl.getUniformLocation(water.prog, 'horizontal')
  const calm = gl.getUniformLocation(water.prog, 'calm')
  gl.useProgram(water.prog)
  gl.uniform1i(gl.getUniformLocation(water.prog, 'velocity'), 4)
  const flowing = gl.getUniformLocation(water.prog, 'flowing')
  const travelling = gl.getUniformLocation(surf.prog, 'travelling')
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
  const flowTexture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, flowTexture)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const flowBuffer = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, flowBuffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, flowTexture, 0)
  let fresh = true
  return {
    simulated: !!sim,
    render: (
      field: HTMLCanvasElement | undefined,
      data: Float32Array,
      count: number,
      f: Current,
      plain: boolean,
      mode: LiquidMode,
      reset: boolean,
      cue?: LiquidCue,
    ) => {
      if (gl.isContextLost()) return
      const light = mode === 'light'
      if (sim) {
        if (fresh || reset) sim.reset(spinSeeds(f.pattern))
        sim.advance(mode, f.time, f.win, f.pulse, cue)
      }
      fresh = false
      const dye = [1, 3, 5].map((i) => parseInt(f.dye.slice(i, i + 2), 16) / 255)
      gl.activeTexture(gl.TEXTURE1)
      if (plain) {
        const fieldShader = cue ? effects : fieldPass
        gl.useProgram(fieldShader.prog)
        if (cue) gl.uniform4fv(cueLocation, cueVector(cue))
        gl.uniform1i(cue ? cueDetail : detail, light ? 1 : 0)
        gl.uniform1f(fieldShader.time, f.time)
        gl.uniform1f(fieldShader.beat, f.pulse)
        gl.uniform1f(fieldShader.power, f.win)
        gl.uniform3fv(fieldShader.dye, dye)
        gl.bindFramebuffer(gl.FRAMEBUFFER, flowBuffer)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, field!)
      for (const layer of [water, plain ? normal : special]) {
        gl.useProgram(layer.prog)
        gl.uniform1f(layer.time, f.time)
        gl.uniform1f(layer.power, f.win)
        gl.uniform1f(layer.heat, f.heat)
        gl.uniform1f(layer.shock, f.shock)
        gl.uniform3fv(layer.dye, dye)
        if (layer === water) {
          gl.uniform1i(flowing, Number(!!sim && !light))
          gl.uniform1i(calm, plain ? 1 : 0)
          gl.uniform1i(horizontal, Number(!plain && f.horizontal))
          gl.uniform1f(layer.beat, f.pulse)
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
          gl.drawArrays(gl.TRIANGLES, 0, 3)
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
          gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
        } else {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null)
          gl.enable(gl.BLEND)
          // The liquid is opaque. Preserve its alpha when blending lens rims.
          gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
          if (sim) sim.draw(f.time, f.win, dye, undefined, !plain && f.horizontal)
          else {
            gl.bindVertexArray(vao)
            gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
            gl.bindVertexArray(null)
          }
          if (cue) {
            feather.use()
            gl.blendFunc(gl.ZERO, gl.SRC_COLOR)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
          }
          gl.disable(gl.BLEND)
        }
      }
      // The panel draws consume the atlas synchronously. Then reuse its
      // framebuffer for a shallow band of breakers, with no second GL context.
      const height = cue?.kind === 'upgrade' ? (light ? 114 : 218) : f.horizontal ? 136 : 90
      return {
        canvas,
        breakers() {
          gl.viewport(0, 0, w, height)
          gl.useProgram(surf.prog)
          gl.uniform1f(surf.time, f.time * 0.87)
          gl.uniform1f(surf.beat, f.pulse)
          gl.uniform1i(travelling, Number(cue?.kind === 'upgrade'))
          gl.uniform1f(span, cue?.kind === 'upgrade' ? 5.4 : f.horizontal ? 6.2 : 11.25)
          gl.uniform2f(size, w, height)
          gl.drawArrays(gl.TRIANGLES, 0, 3)
          gl.viewport(0, 0, w, h)
          return height
        },
      }
    },
  }
}

export function createSurge() {
  const forced = requestedLiquid()
  let rich: ReturnType<typeof richGlass>
  try {
    rich = richGlass()
  } catch (e) {
    console.warn('Using light glass', e)
  }
  const quality = new LiquidQuality(!!rich?.simulated, forced)
  const current = makeCurrent(),
    spin = makeSpinCurrent(),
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
  let previousCue: LiquidCue['kind'] | undefined
  return (f: Current, plain = false, cue?: LiquidCue) => {
    const now = performance.now()
    const reset = previous < 0 || f.time < previous || now - last > 500 || cue?.kind !== previousCue
    previousCue = cue?.kind
    if (reset) quality.begin()
    else if (previous >= 0.45 && !document.hidden) quality.sample(now - last)
    last = now
    previous = f.time
    count = 0
    const lite = quality.mode === 'light'
    if (cue && !rich?.simulated) return
    const simulated = !!rich?.simulated
    const field =
      plain && simulated
        ? undefined
        : plain
          ? spin(f, orb, lite, !!rich)
          : current(f, orb, lite, !!rich?.simulated)
    if (!lite || rich?.simulated || (plain && rich)) {
      const atlas = rich?.render(field, data, count, f, plain, quality.mode, reset, cue)
      if (atlas) return { ...atlas, mode: quality.mode }
      rich = undefined
      quality.fallback()
      if (cue) return
    }
    return {
      canvas: light(
        plain ? (field ?? spin(f, orb, true, false)) : simulated ? current(f, orb, true) : field!,
        data,
        count,
        f,
      ),
      mode: quality.mode,
      breakers: undefined,
    }
  }
}
