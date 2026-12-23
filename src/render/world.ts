import palms from '../assets/tropic-dusk.webp'
import verticalPalms from '../assets/tropic-mobile.webp'
import type { Music } from '../audio/music'
import { glitchFrame } from '../fx/glitch'
import { beatPeriod, type LightWave } from '../fx/marquee'
import { drawParticles, loadParticles } from './particles'
const art = import.meta.glob('../assets/world-*.webp', { eager: true, import: 'default' }) as Record<
  string,
  string
>
const names = [
  'Paradise',
  'Hidden Falls',
  'Ember Coast',
  'Midnight Bloom',
  'Sky Islands',
  'Fracture',
  'Static Storm',
  'Prism Rift',
  'Eclipse',
]
export function scene(level: number) {
  const n = level > 9 ? 6 + ((level - 10) % 4) : level
  return {
    name: names[n - 1],
    url: n === 1 ? palms : art['../assets/world-' + n + '.webp'],
    portraitUrl: n === 1 ? verticalPalms : art['../assets/world-phone-' + n + '.webp'],
    n,
  }
}

const sky = document.querySelector<HTMLElement>('#sunset')!
const canvas = document.createElement('canvas')
canvas.id = 'weather'
canvas.setAttribute('aria-hidden', 'true')
sky.after(canvas)
const ctx = canvas.getContext('2d')!
const image = new Image()
const portrait = matchMedia('(orientation: portrait)')
let level = 0,
  world = 1,
  time = 0,
  lastFrame = 0

function updateBackdrop() {
  if (world === 1) {
    sky.style.removeProperty('--light-map')
    return
  }
  const url = portrait.matches ? art['../assets/world-phone-' + world + '.webp'] : scene(level).url
  image.src = url
  sky.style.setProperty('--light-map', 'url("' + url + '")')
}
portrait.addEventListener('change', updateBackdrop)

export function setWorld(next: number) {
  if (next === level) return
  level = next
  world = scene(next).n
  challengeStart = -Infinity
  loadParticles(world)
  paintLight()
  // Keep the star canvas sized for the next scene, even behind volcanic smoke.
  sky.querySelector('canvas')!.style.visibility = world === 3 ? 'hidden' : ''
  canvas.style.mixBlendMode = world === 3 ? 'screen' : ''
  sky.classList.toggle('painted', level > 1)
  updateBackdrop()
  sky.style.filter = level > 9 ? 'hue-rotate(' + (((level - 9) * 43) % 360) + 'deg)' : ''
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && level > 1) {
    sky.animate([{ opacity: 0.12 }, { opacity: 1 }], { duration: 850, easing: 'ease-out' })
  }
}

const wrap = (n: number) => n - Math.floor(n)
const frameMs = 1000 / 30
let nextFrame = 0
let frame: number | undefined
let surge = 0
let celebrationTime: number | undefined
let light: LightWave | undefined
let challengeStart = -Infinity
let music: Pick<Music, 'beat' | 'beatPosition' | 'loudness'>

export function setMusicClock(clock: typeof music) {
  music = clock
}

// Only a newly revealed offer gets a burst, even if the player reloads mid-challenge.
export function onChallengeOffered() {
  if (world === 3 && !canvas.hidden) challengeStart = time
}

// The cabinet supplies the light level. The weather has its own 30 Hz clock.
export function weather(reduced: boolean, warmth: number, victory?: number, front?: LightWave) {
  surge = warmth
  light = front
  celebrationTime = victory
  if (reduced || !warmth || victory !== undefined) challengeStart = -Infinity
  canvas.hidden = reduced
  if (reduced) {
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = undefined
    lastFrame = 0
    nextFrame = 0
  } else if (frame === undefined) frame = requestAnimationFrame(paint)
}

function paint(now: number) {
  frame = requestAnimationFrame(paint)
  // Carry fractional time forward so slightly early refreshes don't halve
  // the rate. Skip missed frames after a stall without a catch-up burst.
  if (now + 0.5 < nextFrame) return
  if (!nextFrame || now - nextFrame >= frameMs) nextFrame = now
  nextFrame += frameMs
  // Limit jumps on return from a suspended tab.
  const elapsed = lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 0
  lastFrame = now
  time += elapsed
  const w = sky.clientWidth, h = sky.clientHeight
  const scale = Math.min(devicePixelRatio, 2, 1920 / Math.max(w, h))
  const width = Math.round(w * scale), height = Math.round(h * scale)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  ctx.setTransform(width / w, 0, 0, height / h, 0, 0)
  ctx.clearRect(0, 0, w, h)
  if (world === 3 && image.complete && image.naturalWidth) drawEruption(w, h)
  if (level >= 5 && image.complete && image.naturalWidth) {
    // Match the top-centered cover crop used by the scenery and its lighting.
    const sourceScale = Math.min(image.naturalWidth / w, image.naturalHeight / h)
    const sw = w * sourceScale, sh = h * sourceScale
    const left = (image.naturalWidth - sw) / 2
    // Sample displaced horizontal slices of the actual landscape, kept
    // behind the entire machine. More fragments break loose each level.
    const { phase, slices, shift, opacity } = glitchFrame(level, time / music.beat, music.beatPosition, music.loudness)
    ctx.globalAlpha = Math.min(0.86, opacity + surge * 0.24)
    for (let i = 0; i < slices; i++) {
      const y = wrap(Math.sin(i * 37 + phase * 5.4) * 453.8)
      const band = Math.min(1 - y, (1 + ((i * 17) % 9) * shift * 40) / h)
      const dx = Math.cos(phase + i * 3.1) * w * shift
      ctx.drawImage(image, left, y * sh, sw, band * sh, dx, y * h, w, band * h)
      ctx.fillStyle = i % 2 ? '#ff007b' : '#39ffff'
      ctx.fillRect(dx, y * h, w, 1)
    }
  }
  if (light) drawWave(light)
  drawParticles(ctx, world, w, h, time, surge, elapsed, light)
  if (surge > 0) drawGlow(w, h, surge)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

// Reuse a single soft light for both sweeps.
const glow = document.createElement('canvas')
glow.width = glow.height = 256
const glowCtx = glow.getContext('2d')!
const gradient = glowCtx.createRadialGradient(128, 128, 0, 128, 128, 128)
gradient.addColorStop(0, '#ffb229')
gradient.addColorStop(0.48, '#ec49237a')
gradient.addColorStop(1, '#ff174400')
glowCtx.fillStyle = gradient
glowCtx.fillRect(0, 0, 256, 256)

// A gold core picks up the local sky colour as it spreads. Keep the wash
// behind the controls and reuse one texture for all four edges.
const spill = document.createElement('canvas')
spill.width = spill.height = 256
function paintLight() {
  const tint = ['#ff7728', '#42dfff', '#ff4614', '#ff68c7', '#ff98de', '#39ffbc', '#53baff', '#ce7aff', '#ff6045'][world - 1]
  const c = spill.getContext('2d')!
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128)
  g.addColorStop(0, '#ffdb72')
  g.addColorStop(0.35, tint + 'b0')
  g.addColorStop(1, tint + '00')
  c.clearRect(0, 0, 256, 256)
  c.fillStyle = g
  c.fillRect(0, 0, 256, 256)
}

function drawWave({ frame, radius, intensity }: LightWave) {
  const { x, y, width, height } = frame
  const depth = width * 0.065 + radius * 0.24
  const span = width * 0.37 + radius * 0.65
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = 0.42 * intensity
  for (const dir of [-1, 1]) {
    const edgeX = x + width / 2 + dir * (width / 2 + radius)
    const edgeY = y + height / 2 + dir * (height / 2 + radius)
    for (const side of [-1, 1]) {
      ctx.drawImage(spill, x + width * (0.5 + side * 0.23) - span, edgeY - depth, 2 * span, 2 * depth)
      ctx.drawImage(spill, edgeX - depth, y + height * (0.5 + side * 0.23) - span, 2 * depth, 2 * span)
    }
  }
  ctx.restore()
}

function drawEruption(w: number, h: number) {
  // Anchor the vent to each painting using the same top-centered crop as CSS.
  const mobile = image.naturalHeight > image.naturalWidth
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight)
  const ventX = (w - image.naturalWidth * scale) / 2 + (mobile ? 744 : 1438) * scale
  const ventY = (mobile ? 269 : 192) * scale
  ctx.save()
  ctx.translate(ventX, ventY)
  ctx.scale(scale, scale)
  ctx.globalCompositeOperation = 'lighter'

  // The vent flares first, then its light travels up and across the ash plume.
  const pulse = (delay: number) => (0.5 + 0.5 * Math.cos((time - delay) * 2.2)) ** 3
  const heat = (x: number, y: number, rx: number, ry: number, strength: number) => {
    const flash = light?.at(ventX + x * scale, ventY + y * scale) ?? 0
    ctx.globalAlpha = Math.min(1, strength * (1 + surge * 0.6) + flash * 0.32)
    ctx.drawImage(glow, x - rx, y - ry, rx * 2, ry * 2)
  }
  const flare = pulse(0)
  heat(0, -16, 185, 105, 0.08 + 0.54 * flare)
  heat(-18, -96, 230, 135, 0.46 * pulse(0.25))
  heat(-120, mobile ? -155 : -131, 182, 105, 0.38 * pulse(0.45))
  heat(-265, mobile ? -135 : -81, 265, 105, 0.32 * pulse(0.7))
  heat(mobile ? -325 : -456, mobile ? 65 : -43, 235, 110, 0.26 * pulse(0.93))

  // A single low spray on reveal. The two victory volleys follow the music.
  const opening = celebrationTime === undefined
  const duration = opening ? 1.15 : 2 * beatPeriod
  const flight = (celebrationTime ?? (time - challengeStart)) / duration
  if (opening && flight >= 1) {
    ctx.restore()
    return
  }
  const count = opening ? 16 : 44
  ctx.lineCap = 'round'
  for (let i = 0; i < count; i++) {
    const age = (wrap(flight) - 0.2 * wrap(i * 0.618)) / 0.8
    if (age <= 0 || age >= 1) continue
    const side = 2 * wrap(i * 0.75488 + 0.12) - 1
    const rimX = mobile ? 51 * side : 56 * side - 5
    const rimY = mobile ? -8 * side : 2 - 27 * Math.max(0, side)
    // Outer jets fan out. Change the launch angle only between flights.
    const scatter = 150 * (wrap(i * 0.337 + Math.floor(flight) * 0.618) - 0.5)
    const reach = (325 * side + scatter - 32) * (opening ? 0.6 : 1)
    const lift = (65 + 98 * wrap(i * 0.413) + 52 * pulse(age * 0.8 * duration)) * (opening ? 0.5 : 1)
    const tail = Math.max(0, age - 0.035)
    const x = rimX + reach * age
    const y = rimY - 4 * lift * age * (1 - age)
    const size = 1 + 1.8 * wrap(i * 0.317)
    const intensity = Math.min(1, (1 - age) * 2.6) * (0.65 + 0.3 * flare)
    heat(x, y, size * 4, size * 4, intensity * 0.6)
    ctx.globalAlpha = intensity
    ctx.strokeStyle = '#ffae30'
    ctx.lineWidth = size
    ctx.beginPath()
    ctx.moveTo(rimX + reach * tail, rimY - 4 * lift * tail * (1 - tail))
    ctx.lineTo(x, y)
    ctx.stroke()
  }
  ctx.restore()
}

function drawGlow(w: number, h: number, surge: number) {
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = surge * 0.88
  const radius = Math.max(w, h) * 0.42
  for (const dir of [-1, 1]) {
    const x = w * (0.5 + dir * (0.47 + 0.09 * Math.sin(time * 1.7)))
    const y = h * (0.34 + dir * 0.42 * Math.sin(time * 1.45))
    ctx.drawImage(glow, x - radius, y - radius, 2 * radius, 2 * radius)
  }
}
