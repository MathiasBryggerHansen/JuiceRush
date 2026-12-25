import { type SpinPlan } from '../fx/spin'
import { art } from './panelArt'
import fragment from './glassWater.frag?raw'
const dx = 2,
  N = 913,
  dt = 1 / 150
export function waterline() {
  const u = new Float32Array(N),
    v = new Float32Array(N),
    h = new Float32Array(N),
    rim = new Float32Array(N),
    base = new Float32Array(N)
  const data = new Float32Array(4 * N)
  let seed = 552984,
    t = 0,
    lastAge = 12
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const { sin, cos, exp, min, max, floor } = Math
  const bubble = Array.from({ length: 48 }, (_, i) => {
    const r = 1.65 + 6.6 * rand() ** 2
    return {
      x: 38 + (i + rand()) * 36,
      y: 44 + rand() * 55,
      r,
      vy: 0,
      vx: 0,
      cap: -1,
      linger: 0.068 + 0.079 * rand(),
      phase: rand() * 6.28,
      shine: 0.45 + 0.54 * rand(),
    }
  })
  const sample = (a: Float32Array, x: number) => {
    const i = min(N - 2, max(0, floor(x / dx))),
      f = x / dx - i
    return a[i] * (1 - f) + a[i + 1] * f
  }
  function local(x: number, w: number, fn: (i: number, k: number) => void) {
    const end = min(N - 1, floor((x + 3 * w) / dx))
    for (let i = max(0, floor((x - 3 * w) / dx)); i <= end; i++) {
      const z = (i * dx - x) / w
      fn(i, exp(-z * z))
    }
  }
  function advance(age: number, origin: number) {
    t += dt
    if (age < 0.3) {
      const down = (age - 0.048) / 0.034,
        up = (age - 0.129) / 0.045
      local(origin, 24, (i, k) => (v[i] += dt * k * (2780 * exp(-down * down) - 4580 * exp(-up * up))))
    }
    for (let i = 1; i < N - 1; i++) {
      const lap = u[i - 1] + u[i + 1] - 2 * u[i]
      v[i] += dt * ((226 / dx) ** 2 * lap - 94 * u[i] - v[i] * (3.95 + max(0, 20 - min(i, N - i)) * 0.64))
    }
    for (let i = 0; i < N; i++) {
      const x = i * dx
      u[i] += dt * v[i] + 0.13 * (u[max(0, i - 1)] + u[min(N - 1, i + 1)] - 2 * u[i])
      base[i] =
        39 +
        5.7 * sin(x * 0.016 + t * 2.7 + 0.38 * cos(x * 0.011 - t)) +
        3.9 * sin(x * 0.026 - t * 2.17) +
        1.4 * cos(x * 0.044 + t * 2.61) +
        6 * exp(-(((x - 1550) / 102) ** 2)) +
        u[i]
      h[i] = base[i]
      rim[i] *= 0.946
    }
    for (const b of bubble) {
      const slope = (sample(base, b.x + 2) - sample(base, b.x - 2)) * 0.25
      b.vx += dt * 4 * (11 * sin(t * 2.1 + b.x * 0.017) + 4 * cos(2 * t + b.phase) - 27 * slope - b.vx)
      b.x += b.vx * dt
      if (b.x < 14 || b.x > 1810) b.x = b.x < 14 ? 1809 : 15
      const top = sample(base, b.x)
      if (b.cap < 0) {
        b.vy += dt * (140 - (140 * b.vy * Math.abs(b.vy)) / (350 + 122 * b.r))
        b.y -= b.vy * dt
        if (b.y <= top + b.r) b.cap = 0
      }
      if (b.cap >= 0) {
        b.cap += dt
        const f = min(1, b.cap / b.linger)
        const bulge = b.r * 0.36 * sin(1.96 * f)
        b.y = top + b.r - bulge * 0.91
        local(b.x, b.r * 1.54 + 1.8, (i, k) => {
          h[i] -= k * bulge
          rim[i] = max(rim[i], k * f * 0.63)
        })
        if (f >= 1) {
          local(b.x, b.r * 1.54 + 1.8, (i, k) => {
            u[i] -= k * bulge
            v[i] += k * bulge * 9
          })
          b.cap = -1
          b.x = 32 + 1760 * rand()
          b.y = 80 + 34 * rand()
          b.vy = 2
          b.r = 1.65 + 6.6 * rand() ** 2
        }
      }
    }
  }
  const drops = new Float32Array(48 * 4)
  return (time: number, age: number, origin: number) => {
    if (!t) t = time - 1
    else if (time - t > 0.2) t = time - 0.1
    if (age < lastAge) t = Math.max(t, time - 0.032)
    lastAge = age
    while (t + dt <= time + 0.00001) advance(Math.max(0, age - time + t + dt), origin)
    for (let i = 0; i < N; i++) {
      data[i * 4] = h[i]
      data[i * 4 + 1] = (h[min(N - 1, i + 1)] - h[max(0, i - 1)]) / (2 * dx)
      data[i * 4 + 2] = rim[i]
      data[i * 4 + 3] = v[i]
    }
    let n = 0
    for (const b of bubble) {
      if (b.y > 77 + b.r) continue
      const i = n++ * 4
      drops[i] = b.x
      drops[i + 1] = b.y
      drops[i + 2] = b.r
      drops[i + 3] = b.shine * (1 - 0.88 * max(0, b.cap / b.linger) ** 2.8)
    }
    return { data, drops, n }
  }
}

const vertex = `#version 300 es
layout(location=0) in vec4 orb;
uniform bool bubbles;
out vec2 lens;
out vec2 point;
flat out vec4 bubbleData;
void main(){
  vec2 uv=vec2(gl_VertexID&1,gl_VertexID>>1);
  lens=2.*uv-1.;
  bubbleData=bubbles?orb:vec4(0.);
  point=bubbles?orb.xy+lens*orb.z:uv*vec2(1824.,76.);
  gl_Position=vec4(point/vec2(912.,-38.)+vec2(-1.,1.),0.,1.);
}`

function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()!
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader) ?? 'Water shader failed')
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program) ?? 'Water link failed')
  gl.useProgram(program)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, N, 1)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  const clock = gl.getUniformLocation(program, 'clock'),
    bubbles = gl.getUniformLocation(program, 'bubbles')
  const mesh = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0)
  gl.vertexAttribDivisor(0, 1)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const sim = waterline()
  return (t: number, age: number, origin: number, _pulse: number, _plan?: SpinPlan, amount = 0) => {
    const now = performance.now() / 1000
    const { data, drops, n } = sim(now, age, origin * 1824)
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, 1, gl.RGBA, gl.FLOAT, data)
    gl.bufferData(gl.ARRAY_BUFFER, drops, gl.DYNAMIC_DRAW)
    gl.uniform4f(clock, t, age, amount, now)
    gl.uniform1i(bubbles, 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.enable(gl.BLEND)
    gl.uniform1i(bubbles, 1)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)
    gl.disable(gl.BLEND)
  }
}

export class GlassWater {
  readonly canvas = document.createElement('canvas')
  private draw?: ReturnType<typeof compile>
  private gl?: WebGL2RenderingContext
  private failed = false
  constructor(parent: HTMLElement, invalidate: () => void) {
    this.canvas.className = 'deck-water'
    this.canvas.setAttribute('aria-hidden', 'true')
    parent.prepend(this.canvas)
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      this.draw = undefined
      this.canvas.hidden = true
      invalidate()
    })
    this.canvas.addEventListener('webglcontextrestored', invalidate)
  }
  paint(width: number, height: number, ...args: Parameters<ReturnType<typeof compile>>) {
    if (this.failed || !art('spin-concept').naturalWidth) return false
    if (!this.gl) {
      this.gl =
        this.canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false }) ??
        undefined
      if (!this.gl) {
        this.failed = true
        return false
      }
    }
    if (this.gl.isContextLost()) return false
    if (!this.draw) {
      try {
        this.draw = compile(this.gl)
      } catch (e) {
        console.warn('Using canvas water', e)
        this.failed = true
        return false
      }
    }
    if (this.canvas.width !== width) this.canvas.width = width
    if (this.canvas.height !== height) this.canvas.height = height
    this.canvas.hidden = false
    this.draw(...args)
    return true
  }
}
