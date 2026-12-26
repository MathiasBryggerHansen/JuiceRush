import {
  Buffer, BufferUsage, Container, Geometry, GlProgram, Mesh, Shader, type Sprite, type TextureSource,
} from 'pixi.js'
import { enchanted } from '../fx/shaders'
import { colors } from './fruit'

const vertex = `
in vec2 aPosition;
in vec4 aUV;
in vec3 aEffect;
in vec4 aTint;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec4 vUV;
out vec3 vEffect;
out vec4 vTint;
void main(){
  mat3 transform = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((transform * vec3(aPosition,1.)).xy,0.,1.);
  vUV = aUV;
  vEffect = aEffect;
  vTint = aTint;
}`

const cells = 7 * 3
const floatsPerVertex = 2 + 4 + 3 + 4 // position, local and sheet UV, effect, premultiplied tint
const stride = floatsPerVertex * Float32Array.BYTES_PER_ELEMENT
const indices = Array.from({ length: cells }, (_, i) => [0, 1, 2, 0, 2, 3].map((n) => 4 * i + n)).flat()
const fragment = enchanted(colors)

// Draw directly from the original mipmapped sheet. Each sheet needs just one
// draw, even when every cell uses a different material, phase or strength.
function batch(parent: Container, sheet: TextureSource) {
  const data = new Float32Array(cells * 4 * floatsPerVertex)
  const buffer = new Buffer({ data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST })
  const geometry = new Geometry({
    attributes: {
      aPosition: { buffer, format: 'float32x2', stride, offset: 0 },
      aUV: { buffer, format: 'float32x4', stride, offset: 8 },
      aEffect: { buffer, format: 'float32x3', stride, offset: 24 },
      aTint: { buffer, format: 'float32x4', stride, offset: 36 },
    },
    indexBuffer: new Uint16Array(indices),
  })
  const shader = new Shader({
    glProgram: GlProgram.from({ name: 'enchantment', vertex, fragment }),
    resources: { uSheet: sheet },
  })
  const mesh = parent.addChild(new Mesh({ geometry, shader }))
  return { mesh, data, buffer, used: 0, previous: 0 }
}

type Skin = { batch: ReturnType<typeof batch>; fruit: number; force: number; time: number }

export class Upgrades {
  private sheets = new Map<TextureSource, ReturnType<typeof batch>>()
  private skins = new Map<Sprite, Skin>()
  constructor(private parent: Container) {}

  get(sprite: Sprite) {
    return this.skins.get(sprite)
  }

  set(sprite: Sprite, fruit: number, tier: number) {
    if (!tier) {
      if (this.skins.delete(sprite)) sprite.renderable = true
      return
    }
    const sheet = sprite.texture.source
    let group = this.sheets.get(sheet)
    if (!group) {
      group = batch(this.parent, sheet)
      this.sheets.set(sheet, group)
    }
    const force = Math.min(1, Math.log2(tier + 1) / 4)
    this.skins.set(sprite, { batch: group, fruit, force, time: this.get(sprite)?.time ?? 0 })
  }

  update(delta: number) {
    for (const [s, skin] of this.skins) {
      // Start the hover when the reel settles and keep the clock through payouts.
      if (skin.fruit === 5) skin.time = delta ? skin.time + delta : 0
      // Pour filters temporarily need the original sprite.
      s.renderable = !!s.filters?.length
      if (s.renderable) continue
      const { batch, fruit, force, time } = skin
      const a = s.alpha
      const tint = s.tint
      const width = s.width
      const height = s.height
      const { data } = batch
      const { uvs } = s.texture
      let i = batch.used
      for (let corner = 0; corner < 4; corner++) {
        const u = corner === 1 || corner === 2 ? 1 : 0
        const v = corner >= 2 ? 1 : 0
        data[i++] = s.x + (u - 0.5) * width
        data[i++] = s.y + (v - 0.5) * height
        data[i++] = u
        data[i++] = v
        data[i++] = u ? uvs.x1 : uvs.x0
        data[i++] = v ? uvs.y2 : uvs.y0
        data[i++] = fruit
        data[i++] = force
        data[i++] = time
        data[i++] = ((tint >> 16) & 255) * a / 255
        data[i++] = ((tint >> 8) & 255) * a / 255
        data[i++] = (tint & 255) * a / 255
        data[i++] = a
      }
      batch.used = i
    }
    for (const group of this.sheets.values()) {
      group.mesh.visible = group.used > 0
      if (!group.used) continue
      // Collapse leftover quads when symbols start spinning or change tier.
      if (group.used < group.previous) group.data.fill(0, group.used, group.previous)
      group.buffer.update()
      group.previous = group.used
      group.used = 0
    }
  }
}
