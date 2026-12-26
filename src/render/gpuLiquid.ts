import field from './cueField.glsl?raw'
import { cueNames, cueVector, type LiquidCue } from './liquidCue'
import type { LiquidMode } from './liquidQuality'
import solver from './flowStep.frag?raw'
import integrate from './bubbleStep.frag?raw'
import pumpJet from './pumpJet.glsl?raw'

type GL = WebGL2RenderingContext
interface JetTimeline {
  cue: number
  finish: number
  deckWidth: number
  pressureAt: (t: number) => { t: number; progress: number; phase: number; pulse: number }
}

export function setJet(gl: GL, pass: ReturnType<typeof compilePass>, timeline: JetTimeline, t: number) {
  const now = timeline.pressureAt(t)
  const prev = timeline.pressureAt(t - 1 / 60)
  gl.uniform4f(pass.u('jet'), now.t, now.progress, now.phase, now.pulse)
  gl.uniform4f(pass.u('previousJet'), prev.t, prev.progress, prev.phase, prev.pulse)
  gl.uniform1f(pass.u('finishAt'), timeline.finish)
  gl.uniform1f(pass.u('deckWidth'), timeline.deckWidth)
}
export const triangle = `#version 300 es
void main(){
 vec2 p=vec2((gl_VertexID << 1)&2,gl_VertexID&2);
 gl_Position=vec4(p*2.-1.,0.,1.);
}`

export function compilePass(gl: GL, vertex: string, fragment: string) {
  const prog = gl.createProgram()!
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(
      shader,
      source.replace('#include <cueField>', cueNames + '\n' + field).replace('#include <pumpJet>', pumpJet),
    )
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader) ?? 'Liquid shader')
    gl.attachShader(prog, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog) ?? 'Liquid pass')
  const locations = new Map<string, WebGLUniformLocation | null>()
  return {
    prog,
    use: () => gl.useProgram(prog),
    u: (key: string) => {
      if (!locations.has(key)) locations.set(key, gl.getUniformLocation(prog, key))
      return locations.get(key) ?? null
    },
  }
}

// The same particle positions drive the wake pass and the optical pass.
// Coordinates in the simulation have their origin at the top left.
const particles = `#version 300 es
precision highp float;
uniform highp sampler2D bodies;
uniform bool pump, wake,horizontal;
uniform float magnify;
uniform float time,power;
uniform vec2 extent;
flat out vec4 info;
flat out float opacity;
flat out float row;
out vec2 uv;
void main(){
 int i=gl_InstanceID;
 float side=float(i>=(pump?14:textureSize(bodies,0).x/2));
 vec4 s=texelFetch(bodies,ivec2(i,0),0),shape=texelFetch(bodies,ivec2(i,1),0);
 float radius=shape.x*magnify;
 vec2 center=s.xy;
 row=-1.;
 if(pump && i>=28){
   opacity=shape.z;
 }else if(pump){
   vec2 d=abs(center-vec2(mix(231.,1624.,side),382.));
   opacity=.96*(1.-smoothstep(216.,290.,max(d.x,d.y)));
   radius*=.82+.24*power;
 }else{
   float x=center.x-side*420.;
   opacity=clamp(min(x-10.,410.-x)/44.,0.,1.)*(.12+.87*pow(shape.z,1.25))*(.89+.10*sin(time*1.55+shape.y*38.));
 }
 // Match the horizontal streams on portrait screens. Keep the wake in
 // simulation coordinates and transform only the visible lens.
 if(horizontal && !wake){
   float dx=center.x-(side+.5)*420.;
   float along=mix(452.-center.y,center.y,side)*420./452.;
   center=vec2(side*420.+along,226.+dx*.29);
   opacity*=smoothstep(0.,max(6.,radius*.5),min(along,420.-along));
   radius*=.51;
 }
 info=vec4(center,radius,shape.y);
 uv=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
 if(wake){
   center+=vec2(0.,radius*.65);
   radius=radius<6.?0.:radius*1.77;
 }else{
   if(!pump)center.y=extent.y-center.y;
   uv*=1.14;
 }
 vec2 p=center+uv*radius*vec2(shape.w,1./shape.w);
 gl_Position=vec4(2.*p/extent-1.,0.,1.);
}`
const wake = `#version 300 es
precision highp float;
in vec2 uv;
flat in vec4 info;
flat in float opacity;
uniform float dt;
uniform float seam;
out vec4 outflow;
void main(){
 if(seam>0. && (gl_FragCoord.x<seam)!=(info.x<420.))discard;
 float r=dot(uv,uv);
 float amount=dt*opacity*max(0.,1.-r)*min(1.,info.z/30.);
 outflow=vec4(vec2(510.*uv.x,-230.*(1.-2.*r))*amount,.27*amount,0.);
}`

// Units 0..3 belong to the cabinet's artwork and refraction passes.
// 4,5,6 hold velocity/dye, pressure and particle state respectively.
export function gpuLiquid(gl: GL, pump: boolean, film: string) {
  if (!gl.getExtension('EXT_color_buffer_float')) return
  const extent = pump ? [1862, 846] : [840, 452]
  const count = pump ? 28 : 144
  // Keep the side chamber seeds and contacts separate from the deck spray.
  const capacity = pump ? count + 56 : count
  let active = count
  const bind = (unit: number, tex: WebGLTexture | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, tex)
  }
  function target(w: number, h: number, full = false) {
    const tex = gl.createTexture()!,
      fbo = gl.createFramebuffer()!
    bind(4, tex)
    gl.texStorage2D(gl.TEXTURE_2D, 1, full ? gl.RGBA32F : gl.RGBA16F, w, h)
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, p, full ? gl.NEAREST : gl.LINEAR)
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('Liquid framebuffer unavailable')
    return { tex, fbo, w, h }
  }
  type Target = ReturnType<typeof target>
  const step = compilePass(gl, triangle, solver),
    move = compilePass(gl, triangle, integrate)
  const trails = compilePass(gl, particles, wake),
    bubbles = compilePass(gl, particles, film)
  for (const p of [step, move, trails, bubbles]) {
    p.use()
    gl.uniform1i(p.u('fluid'), 4)
    gl.uniform1i(p.u('pressure'), 5)
    gl.uniform1i(p.u('bodies'), 6)
    gl.uniform1i(p.u('pump'), Number(pump))
    gl.uniform1i(p.u('field'), 0)
    gl.uniform1i(p.u('atlas'), 3)
    gl.uniform2fv(p.u('extent'), extent)
  }
  trails.use()
  gl.uniform1i(trails.u('wake'), 1)
  let bodies = target(capacity, 2, true),
    next = target(capacity, 2, true)
  let grid: Target[] = []
  let last = -1,
    accumulated = 0
  function clear() {
    if (grid.length) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, grid[0].fbo)
      gl.clearBufferfv(gl.COLOR, 0, new Float32Array(4))
    }
  }
  function reset(initial: Float32Array) {
    active = count
    if (pump) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, bodies.fbo)
      gl.clearBufferfv(gl.COLOR, 0, new Float32Array(4))
    }
    bind(6, bodies.tex)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, count, 2, gl.RGBA, gl.FLOAT, initial)
    clear()
    last = -1
    accumulated = 0
  }
  function prepare(mode: LiquidMode) {
    const [w, h] =
      mode === 'light'
        ? [0, 0]
        : pump
          ? mode === 'ultra'
            ? [448, 204]
            : [224, 102]
          : mode === 'ultra'
            ? [336, 180]
            : [168, 90]
    if ((grid[0]?.w ?? 0) === w) return
    for (const old of grid) {
      gl.deleteTexture(old.tex)
      gl.deleteFramebuffer(old.fbo)
    }
    grid = w ? [target(w, h), target(w, h), target(w, h), target(w, h)] : []
    clear()
  }
  function paint(target: Target, pass: number) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo)
    gl.uniform1i(step.u('pass'), pass)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  function advance(
    mode: LiquidMode,
    time: number,
    power: number,
    impulse: number,
    cue?: LiquidCue,
    jets?: JetTimeline,
  ) {
    prepare(mode)
    active = jets ? capacity : count
    const params = cueVector(cue)
    const magnify = cue?.kind === 'challenge' ? 1.38 : cue?.kind === 'upgrade' ? 1.22 : 1
    for (const p of [trails, bubbles]) {
      p.use()
      gl.uniform1f(p.u('magnify'), magnify)
    }
    const dt = 1 / 60
    accumulated += last < 0 ? dt : Math.min(0.06667, Math.max(0, time - last))
    last = time
    const [velocity, advected, p0, p1] = grid
    bind(4, velocity?.tex ?? null)
    bind(6, bodies.tex)
    gl.bindVertexArray(null)
    while (accumulated >= dt - 0.00001) {
      accumulated -= dt
      for (const p of [move, step, trails]) {
        p.use()
        gl.uniform4fv(p.u('cue'), params)
        gl.uniform1f(p.u('dt'), dt)
        gl.uniform1f(p.u('time'), time - accumulated)
        gl.uniform1f(p.u('power'), power)
        gl.uniform1f(p.u('impulse'), impulse)
        if (jets && p !== trails) setJet(gl, p, jets, time - accumulated + jets.cue)
        else if (p === step && pump) gl.uniform4f(p.u('jet'), 0, 0, 0, 0)
      }
      move.use()
      gl.uniform1i(move.u('flowing'), Number(!!velocity))
      gl.viewport(0, 0, active, 2)
      gl.bindFramebuffer(gl.FRAMEBUFFER, next.fbo)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      const old = bodies
      bodies = next
      next = old
      bind(6, bodies.tex)
      if (!velocity) continue
      gl.viewport(0, 0, velocity.w, velocity.h)
      step.use()
      bind(5, p1.tex)
      paint(advected, 0)
      trails.use()
      gl.uniform1f(trails.u('seam'), pump ? 0 : velocity.w * 0.5)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, active)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      gl.disable(gl.BLEND)
      step.use()
      bind(4, advected.tex)
      paint(p0, 1)
      let read = p0,
        write = p1
      for (let i = 0; i < (mode === 'ultra' ? 10 : 4); i++) {
        bind(5, read.tex)
        paint(write, 2)
        const temp = write
        write = read
        read = temp
      }
      bind(5, read.tex)
      paint(velocity, 3)
      bind(4, velocity.tex)
    }
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }
  function draw(t: number, power: number, dye: number[], hitAge?: number[], horizontal = false) {
    bubbles.use()
    gl.uniform1i(bubbles.u('horizontal'), Number(horizontal))
    gl.uniform1f(bubbles.u('time'), t)
    gl.uniform1f(bubbles.u('t'), t)
    gl.uniform1f(bubbles.u('power'), power)
    gl.uniform3fv(bubbles.u(pump ? 'juice[0]' : 'dye'), dye)
    if (hitAge) gl.uniform3fv(bubbles.u('hitAge'), hitAge)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, active)
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.activeTexture(gl.TEXTURE0)
  return { reset, advance, draw }
}
