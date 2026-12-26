import { Buffer, BufferUsage, Container, Geometry, GlProgram, Mesh, Shader, type TextureSource } from 'pixi.js'
import { payoutPath, type Flow, type PayoutFlow } from '../fx/collection'
import fragment from './collection.frag?raw'
import { colors } from './fruit'

const vertex = `
in vec2 aPosition;
in vec2 aUV;
in vec4 aPhase;
in vec3 aInk;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 vUV;
out vec4 vPhase;
out vec3 vInk;
void main(){
  mat3 transform = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((transform * vec3(aPosition,1.)).xy,0.,1.);
  vUV = aUV;
  vPhase = aPhase;
  vInk = aInk;
}`

type Point = { x: number; y: number }
type Trail = Flow | PayoutFlow
const clamp = (p: number) => Math.min(1, Math.max(0, p))
const mix = (a: number, b: number, q: number) => a + (b - a) * q
const rgb = colors.map((color) =>
  color
    .slice(1)
    .match(/../g)!
    .map((s) => parseInt(s, 16) / 255),
)
const segments = 28
const floats = 11
const stride = floats * 4
// One strip, one source and one head per crossing, including a full basket on every reel.

export class Collection {
  private data: Float32Array
  private buffer: Buffer
  private mesh: Mesh<Geometry, Shader>
  private previous = 0
  private used = 0
  constructor(parent: Container, sheet: TextureSource, count = 7 * colors.length) {
    const capacity = count * (segments + 2)
    const indices = Array.from({ length: capacity }, (_, i) => [0, 1, 2, 0, 2, 3].map((n) => 4 * i + n)).flat()
    this.data = new Float32Array(capacity * 4 * floats)
    const buffer = (this.buffer = new Buffer({
      data: this.data,
      usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
    }))
    const geometry = new Geometry({
      attributes: {
        aPosition: { buffer, format: 'float32x2', stride, offset: 0 },
        aUV: { buffer, format: 'float32x2', stride, offset: 8 },
        aPhase: { buffer, format: 'float32x4', stride, offset: 16 },
        aInk: { buffer, format: 'float32x3', stride, offset: 32 },
      },
      indexBuffer: new Uint16Array(indices),
    })
    const shader = new Shader({
      glProgram: GlProgram.from({ name: 'juice-collection', vertex, fragment }),
      resources: { uFruit: sheet },
    })
    this.mesh = parent.addChild(new Mesh({ geometry, shader }))
    this.clear()
  }
  clear() {
    this.mesh.visible = false
  }
  private point(x: number, y: number, u: number, v: number, flow: Trail, p: number, kind: number) {
    const a = this.data,
      color = rgb[flow.fruit]
    let i = this.used
    a[i++] = x
    a[i++] = y
    a[i++] = u
    a[i++] = v
    a[i++] = p
    a[i++] = kind
    a[i++] = 'lane' in flow ? (flow.primary ? 2 : 3) : Number(flow.vortex)
    a[i++] = flow.fruit
    a[i++] = color[0]
    a[i++] = color[1]
    a[i++] = color[2]
    this.used = i
  }
  private quad(x: number, y: number, r: number, flow: Trail, p: number, kind: number) {
    this.point(x - r, y - r, -1, -1, flow, p, kind)
    this.point(x + r, y - r, 1, -1, flow, p, kind)
    this.point(x + r, y + r, 1, 1, flow, p, kind)
    this.point(x - r, y + r, -1, 1, flow, p, kind)
  }
  // Project each chamber onto the nearest reel edge. The phone manifold is
  // at the top, the wide cabinet turns around the lower lip toward the left.
  draw(
    flows: Flow[],
    time: number,
    board: { x: number; y: number; width: number; height: number },
    size: number,
    phone: boolean,
    ports: Point[],
  ) {
    this.used = 0
    const { x, y, width: w, height: h } = board
    for (const flow of flows) {
      const { fruit, vortex, start, arrival, wheel, row } = flow
      const p = (time - start) / (arrival - start)
      if (p < 0 || p >= 1.23) continue
      const sx = x + (w * (wheel + 0.5)) / 7
      const sy = y + (h * (row + 0.5)) / 3
      const tx = phone ? ports[fruit].x : x - size * 0.14
      const ty = phone ? y - size * 0.14 : Math.min(y + h - size * 0.12, ports[fruit].y)
      const launch = vortex ? 0.52 : 0.16
      if (flow.primary && p < launch + 0.15) this.quad(sx, sy, size * 0.78, flow, p, 1)
      if (p < launch) continue
      const q = (p - launch) / (1 - launch)
      const lip = y + (phone ? 0.1 : 0.89) * h + size * 0.055 * (fruit - 2.5)
      const path = (t: number) => {
        const wave = Math.sin(t * Math.PI) * size
        if (vortex)
          return {
            x: mix(sx, tx, t) + wave * 0.28 * Math.cos(8 * t),
            y: mix(sy, ty, t) + wave * 0.34 * Math.sin(8 * t),
          }
        const bend = phone ? 0.54 : 0.73
        // Smooth quadratic bends meet at a common tangent on the collection rail.
        const k = clamp(t / bend),
          j = clamp((t - bend) / (1 - bend))
        const v = 1 - k
        const mx = mix(sx, tx, 0.64)
        const ax = v * v * sx + 2 * v * k * sx + k * k * mx
        const ay = v * v * sy + (1 - v * v) * lip
        const bx = mix(mx, tx, 1 - (1 - j) ** 2)
        return {
          x: (t < bend ? ax : bx) + wave * 0.12 * Math.sin(10 * t + wheel),
          y: (t < bend ? ay : mix(lip, ty, j * j)) + wave * 0.15 * Math.sin(10 * t + fruit + 1),
        }
      }
      const half = size * (vortex ? 0.154 : 0.235) * (flow.primary ? 1 : 0.7)
      const head = size * (vortex ? 0.29 : 0.25) * (flow.primary ? 1 : 0.78)
      this.stream(flow, p, q, path, half, head, vortex ? 0.42 : 0.51)
    }
    this.flush()
  }

  payout(
    flows: PayoutFlow[],
    time: number,
    source: Point,
    header: { y: number; height: number },
    size: number,
    phone: boolean,
    ports: Point[],
  ) {
    this.used = 0
    // Draw the main fruit last so the bonus ribbons don't obscure it.
    for (let i = flows.length - 1; i >= 0; i--) {
      const flow = flows[i]
      const { fruit, primary, lane, start, arrival } = flow
      const p = (time - start) / (arrival - start)
      if (p < 0 || p >= 1.23) continue
      const path = payoutPath(source, ports[fruit], header, phone, lane)
      const q = (p - 0.12) / 0.88
      if (q < 0) continue
      const taper = 1 - 0.6 * clamp((q - 0.84) / 0.16)
      this.stream(
        flow,
        p,
        q,
        path,
        size * (primary ? 0.58 : 0.29),
        size * (primary ? 0.72 : 0.39) * taper,
        primary ? 0.54 : 0.42,
      )
    }
    this.flush()
  }

  private stream(
    flow: Trail,
    p: number,
    q: number,
    path: (t: number) => Point,
    half: number,
    head: number,
    tail: number,
  ) {
    let lx = 0,
      ly = 0,
      dx = 0,
      dy = 0
    for (let j = 0; j <= segments; j++) {
      const u = j / segments
      const t = clamp(q - (1 - u) * Math.min(q, tail))
      const a = path(t),
        b = path(t + 0.001)
      const vx = b.x - a.x,
        vy = b.y - a.y
      const scale = (half * Math.sqrt(u)) / Math.max(0.0001, Math.hypot(vx, vy))
      const nx = -vy * scale,
        ny = vx * scale
      if (j) {
        this.point(lx - dx, ly - dy, (j - 1) / segments, -1, flow, p, 0)
        this.point(lx + dx, ly + dy, (j - 1) / segments, 1, flow, p, 0)
        this.point(a.x + nx, a.y + ny, u, 1, flow, p, 0)
        this.point(a.x - nx, a.y - ny, u, -1, flow, p, 0)
      }
      lx = a.x
      ly = a.y
      dx = nx
      dy = ny
    }
    if (q < 1) this.quad(lx, ly, head, flow, p, 2)
  }

  private flush() {
    this.mesh.visible = this.used > 0
    if (!this.used) return
    if (this.used < this.previous) this.data.fill(0, this.used, this.previous)
    this.buffer.update()
    this.previous = this.used
  }
}
