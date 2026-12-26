import { Rectangle, Texture } from 'pixi.js'
import type { Wheel } from '../engine/game'
import { fruitTier } from '../engine/modules'
import atlas from '../assets/fruit-cutouts.webp'
import oranges from '../assets/fruit-oranges.webp'
import blueberries from '../assets/fruit-blueberries.webp'
import diadem from '../assets/hd/fortune-crown.webp'
import baskets from '../assets/fruit-baskets.webp'
import cherries from '../assets/fruit-cherries.webp'
import crossings from '../assets/crossings.svg'
import upgradedAtlas from '../assets/fruit-upgrades.webp'

import tier2 from '../assets/fruit-tier2.webp'
import tier3 from '../assets/fruit-tier3.webp'
import tier4 from '../assets/fruit-tier4.webp'

import tier5 from '../assets/fruit-tier5.webp'

export const colors = ['#ffed3c', '#ff9627', '#c374ff', '#ff3f69', '#70f64c', '#609eff']

const sheets = [atlas, upgradedAtlas, tier2, tier3, tier4, tier5]
// The last frame on each 3×2 sheet is a separate animation sprite.
const grids = new Map([[1, oranges], [5, blueberries]])
function gridStyle(url: string, index: number) {
  return `background-image:url('${url}');background-size:300% 200%;background-position:${(index % 3) * 50}% ${index < 3 ? 0 : 100}%`
}
export const royalCrown = gridStyle(blueberries, 5)

// Grape and Cherry each have a horizontal strip with one frame per power tier.
const strips = new Map([[2, baskets], [3, cherries]])
export const artTier = (tier: number) => Math.min(tier, sheets.length - 1)

// Show the active power. Pump prices and Drain values still use the stored tier.
export const displayTier = (w: Wheel, k: number) => fruitTier(w, k)

// Fresh sheets have 512px cells. Power sheets have 384px cells.
function frame(tier: number, f: number) {
  const size = tier ? 384 : 512
  return new Rectangle((f % 3) * size, Math.floor(f / 3) * size, size, size)
}

export function fruitStyle(f: number, tier: number) {
  const t = artTier(tier)
  const grid = grids.get(f)
  if (grid && t) return gridStyle(grid, t - 1)
  const strip = strips.get(f)
  if (strip && t)
    return `background-image:url('${strip}');background-size:500% 100%;background-position:${(t - 1) * 25}% 0`
  return gridStyle(sheets[t], f)
}

async function loadSource(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  const { source } = Texture.from(image)
  source.autoGenerateMipmaps = true
  source.mipmapFilter = 'linear'
  return source
}

async function loadSheet(url: string, tier: number) {
  const source = await loadSource(url)
  return colors.map((_, f) => new Texture({ source, frame: frame(tier, f) }))
}

// One padded atlas for all silhouettes. Only the shadow lands on the canvas,
// so the blur runs once at load time, never in the render loop.
export const shadowSize = 96
function bakeShadows(rows: Texture[][], bloom = false) {
  const pad = 12
  const cell = shadowSize + 2 * pad
  const canvas = document.createElement('canvas')
  canvas.width = cell * colors.length
  canvas.height = cell * rows.length
  const ctx = canvas.getContext('2d')!
  ctx.shadowColor = bloom ? '#ffffff' : '#040012'
  ctx.shadowBlur = bloom ? 10 : 5
  ctx.shadowOffsetX = canvas.width
  const shadows = new Map<Texture, Texture>()
  const { source } = Texture.from(canvas)
  rows.forEach((row, y) => {
    row.forEach((fruit, x) => {
      const frame = new Rectangle(x * cell, y * cell, cell, cell)
      const src = fruit.frame
      // Only trim offsets are local to the symbol. Frame coordinates belong to its sheet.
      const scale = shadowSize / fruit.orig.width
      const left = frame.x + pad + (fruit.trim?.x ?? 0) * scale
      const top = frame.y + pad + (fruit.trim?.y ?? 0) * scale
      ctx.drawImage(
        fruit.source.resource, src.x, src.y, src.width, src.height,
        left - canvas.width, top, src.width * scale, src.height * scale,
      )
      shadows.set(fruit, new Texture({ source, frame }))
    })
  })
  source.update()
  return shadows
}

export async function loadFruitTextures() {
  const [badges, sapphire, sources, ...tiers] = await Promise.all([
    loadSource(crossings),
    loadSource(diadem),
    Promise.all(Array.from([...strips, ...grids], async ([fruit, url]) => ({ fruit, source: await loadSource(url) }))),
    ...sheets.map(loadSheet),
  ])
  for (const { fruit, source } of sources) {
    for (let t = 1; t < tiers.length; t++)
      tiers[t][fruit] = new Texture({
        source,
        frame: grids.has(fruit) ? frame(t, t - 1) : new Rectangle((t - 1) * 384, 0, 384, 384),
      })
  }
  const markers = [0, 1, 2].map(i => new Texture({ source: badges, frame: new Rectangle(i * 256, 0, 256, 192) }))
  const winged = new Texture({ source: tiers[1][5].source, frame: frame(1, 5) })
  return {
    tiers, markers, winged, diadem: new Texture({ source: sapphire }),
    shadows: bakeShadows(tiers), bloom: bakeShadows(tiers, true),
  }
}
