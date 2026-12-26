import vertex from './glassWater.vert?raw'
import { spinSplash } from './spinSplash'
import { LiquidQuality, requestedLiquid, type LiquidMode } from './liquidQuality'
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

type Hover = { x: number; y: number; power: number; button: HTMLButtonElement }
const rotor = { off: 0, spin: 1, recover: 2, gamble: 3 } as const
type Rotor = keyof typeof rotor

// The angle is constant across the deck. Computing it once per frame also
// avoids a lengthy shader optimization pass on Windows graphics drivers.
function flowRamp(time: number, width: number) {
  const u = Math.max(0, Math.min(1, time / width))
  return width * u * u * u * (1 - .5 * u)
}

function compile(gl: WebGL2RenderingContext, pump: Hover, spin: Hover) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  const program = gl.createProgram()!
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  // Reading LINK_STATUS immediately can stall the entire game on a cold driver cache.
  return () => {
    if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) return
    return configure(gl, program, pump, spin)
  }
}

function configure(gl: WebGL2RenderingContext, program: WebGLProgram, pump: Hover, spin: Hover) {
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program) ?? 'Water link failed')
  gl.useProgram(program)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, N, 1)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  const clock = gl.getUniformLocation(program, 'clock'),
    boosted = gl.getUniformLocation(program, 'boosted'),
    splash = gl.getUniformLocation(program, 'splashPower'),
    crest = gl.getUniformLocation(program, 'crestPhase'),
    density = gl.getUniformLocation(program, 'splashField'),
    pressureSource = gl.getUniformLocation(program, 'pump'),
    cursor = gl.getUniformLocation(program, 'cursor'),
    deck = gl.getUniformLocation(program, 'deck'),
    pass = gl.getUniformLocation(program, 'pass')
  // All four corners must read the same bubble, even on drivers that
  // emulate a missing per-vertex stream for instanced draws.
  const orbs = gl.getUniformLocation(program, 'orbs[0]')
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const sim = waterline()
  let gold = 0
  let fluid: ReturnType<typeof spinSplash> | undefined
  const requested = requestedLiquid()
  const budget = new LiquidQuality(!!gl.getExtension('EXT_color_buffer_float'), requested)
  let hovering = false
  let splashBlend = 0
  let x = pump.x, strength = 0, pressure = 0, last = 0
  let sx = spin.x, sy = spin.y, hover = 0, angle = 0, drive = 0
  const particles = (kind: number, count: number) => {
    gl.uniform1i(pass, kind)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
  }
  return (age: number, origin: number, portrait: boolean, roll: number, instrument: Rotor, powered: boolean, reduced: boolean, mode: LiquidMode) => {
    const blades = instrument !== 'off'
    const recover = instrument === 'recover'
    const now = performance.now() / 1000
    const dt = Math.min(.09, now - last)
    last = now
    // The HUD shows the pre-spin powers until the result is revealed.
    // Fade back to pink only after the final powered roll has finished.
    gold = powered ? 1 : reduced || !blades || roll >= 0 ? 0 : Math.max(0, gold - dt * 2)
    gl.uniform1f(boosted, gold)
    const track = 1 - Math.exp(-18 * dt)
    const ease = 1 - Math.exp(-11 * dt)
    x += (pump.x - x) * track
    sx += (spin.x - sx) * track
    sy += (spin.y - sy) * track
    const locked = pump.button.classList.contains('free-spin')
    const pumping = pump.button.matches(':enabled:active, [aria-pressed="true"]')
    const vibration = roll < 0 && !pump.button.disabled ? pump.power : 0
    strength += (vibration - strength) * ease
    pressure += ((pumping ? 1 : .53 * vibration) - pressure) * ease
    if (locked) strength = pressure = 0
    hover += ((roll < 0 && blades && !spin.button.disabled ? spin.power : 0) - hover) * ease
    // The idle deck targets 30 Hz, half the active liquid budget.
    const enabled = instrument === 'spin' && !reduced
    const pressed = blades && spin.button.matches(':enabled:active')
    const over = enabled && roll < 0 && spin.power === 1 && spin.button.matches(':enabled:hover')
    // The disabled button loses :hover during ticket collection and task payouts.
    const holding = over || (roll < 0 && splashBlend > 0 && spin.button.classList.contains('busy'))
    const phase = roll < 0 ? 10 : roll * 3.52
    if (over && !hovering) budget.begin()
    if (over && hovering && !document.hidden) budget.sample(dt * 500)
    hovering = over
    // Only auto inherits the full-screen effect's performance cap. An
    // explicit tier still respects this WebGL context's own fallback.
    if (requested || budget.mode === 'light' || mode === 'ultra') mode = budget.mode
    // Apply quality changes on the next hover so the held crest never resets.
    if (fluid && splashBlend) mode = fluid.mode
    if (fluid && fluid.mode !== mode) {
      fluid.dispose()
      fluid = undefined
      splashBlend = 0
    }
    // Only pointer exit drains the waves. Spin-up pulls the held texture into the rotor.
    if (mode !== 'light' && enabled && (holding || splashBlend > 0)) {
      try {
        fluid ??= spinSplash(gl, mode)
        const bias = Math.max(-1, Math.min(1, (sx - (portrait ? 1368 : 1583)) / (portrait ? 456 : 241)))
        const rise = fluid.advance(holding ? dt : 0, !splashBlend, bias)
        if (holding) splashBlend = Math.min(1, splashBlend + dt / .13)
        else if (roll < 0) splashBlend = Math.max(0, splashBlend - dt / .22)
        else splashBlend = Math.min(splashBlend, Math.max(0, (.64 - phase) / .29))
        gl.useProgram(program)
        gl.uniform1f(crest, rise * (roll < 0 ? .43 + .4 * (1 - splashBlend) : .43))
      } catch (e) {
        console.warn('Disabling hover splash', e)
        budget.fallback()
        splashBlend = 0
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.activeTexture(gl.TEXTURE0)
        gl.useProgram(program)
      }
    } else splashBlend = 0
    gl.uniform1i(density, splashBlend ? 1 : 0)
    gl.uniform1f(splash, splashBlend * splashBlend * (3 - 2 * splashBlend))
    const target = roll >= 0 ? Math.max(0, Math.min(1, (1 - roll) * 5)) : pressed ? .74 : 0
    drive += (target - drive) * (1 - Math.exp(-(target > drive ? 23 : 8) * dt))
    angle = (angle + (hover * (recover ? 4.8 : 1.28) + drive * 12) * dt) % (Math.PI * 2)
    // Keep the 76-unit simulation at the foot of the deck even when the
    // controls stack. Correct the icon's aspect separately from the waves.
    const height = portrait ? 360 : 168
    // Keep the eye under the wallet coin at 22% of the button width.
    const eye = instrument === 'gamble' ? 1824 * (1 - .78 * (portrait ? .5 : .264)) : portrait ? 1072 : 1465
    const aspect = Math.max(portrait ? .4 : .65, gl.drawingBufferWidth / gl.drawingBufferHeight * height / 1824)
    gl.uniform4f(deck, eye, aspect, 76 - height, rotor[instrument])
    gl.uniform4f(pressureSource, x, strength, pressure, locked || roll >= 0 ? 0 : pump.button.disabled ? .52 : 1)
    gl.uniform4f(cursor, 1465 + (sx - eye) * aspect, 76 - (1 - sy) * height, hover, angle)
    const { data, drops, n } = sim(now, age, origin * 1824)
    if (instrument === 'gamble') {
      // Bob with the same wave the shader draws, independent of screen size.
      const surface = data[Math.round(eye / dx) * 4]
      spin.button.style.setProperty('--bob', `${(surface - 39) * 100 / 168}cqh`)
    }
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, 1, gl.RGBA, gl.FLOAT, data)
    gl.uniform4fv(orbs, drops)
    // The animation follows reel progress, including variable-length rolls.
    const turn = Math.PI * 12 / 2.55 * (flowRamp(phase, .5) - flowRamp(phase - 2.32, .96))
    gl.uniform4f(clock, turn, phase, drive, now)
    gl.uniform1i(pass, 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.enable(gl.BLEND)
    particles(1, n)
    if (phase < 1.3) particles(2, 710)
    if (phase > .48 && phase < 3.46) particles(3, 620)
    if (recover && hover > .01) particles(4, 72)
    if (strength > .01) particles(5, 64)
    if (instrument === 'gamble') particles(7, 36)
    gl.disable(gl.BLEND)
  }
}

export class GlassWater {
  readonly canvas = document.createElement('canvas')
  private pending?: ReturnType<typeof compile>
  private draw?: ReturnType<typeof configure>
  private gl?: WebGL2RenderingContext
  private failed = false
  private readonly reduce = matchMedia('(prefers-reduced-motion: reduce)')
  private readonly pump: Hover
  private readonly spin: Hover
  constructor(parent: HTMLElement, private invalidate: () => void) {
    this.canvas.className = 'deck-water'
    this.canvas.hidden = true
    this.canvas.setAttribute('aria-hidden', 'true')
    parent.prepend(this.canvas)
    this.pump = { button: parent.querySelector<HTMLButtonElement>('#juice')!, x: 220, y: .5, power: 0 }
    this.spin = { button: parent.querySelector<HTMLButtonElement>('#spin')!, x: 1600, y: .5, power: 0 }
    const reduce = this.reduce
    const release = () => {
      this.pump.power = this.spin.power = 0
    }
    const update = (hover: Hover, event: PointerEvent, deck: DOMRect) => {
      const { button } = hover
      const box = button.getBoundingClientRect()
      const x = Math.max(box.left, Math.min(box.right, event.clientX))
      const y = Math.max(box.top, Math.min(box.bottom, event.clientY))
      const gap = Math.hypot(event.clientX - x, event.clientY - y)
      const proximity = Math.max(0, 1 - gap / Math.max(1, box.height))
      hover.power = button.disabled ? 0 : proximity * proximity * (3 - 2 * proximity)
      if (!hover.power) return
      hover.x = (1824 * (x - deck.left)) / deck.width
      hover.y = (y - deck.top) / deck.height
    }
    window.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || reduce.matches) return release()
      // On phones the two controls touch. Keep Spin's proximity effect out of locked Pump.
      if (this.pump.button.matches('.free-spin:hover')) return release()
      const deck = parent.getBoundingClientRect()
      if (!deck.width || !deck.height) return release()
      update(this.pump, event, deck)
      update(this.spin, event, deck)
    })
    window.addEventListener('blur', release)
    document.documentElement.addEventListener('pointerleave', release)
    reduce.addEventListener('change', release)
    // Reduced motion still needs a repaint when an alternate label replaces SPIN.
    new MutationObserver(invalidate).observe(this.spin.button, { childList: true })
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      this.pending = undefined
      this.draw = undefined
      this.canvas.hidden = true
      invalidate()
    })
    this.canvas.addEventListener('webglcontextrestored', invalidate)
  }
  paint(width: number, height: number, age: number, origin: number, portrait: boolean, roll: number, mode: LiquidMode) {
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
        this.pending ??= compile(this.gl, this.pump, this.spin)
        this.draw = this.pending()
        if (!this.draw) {
          // Keep the Canvas deck visible while the shader links, even on a paused deck.
          if (this.reduce.matches) this.invalidate()
          return false
        }
        this.pending = undefined
      } catch (e) {
        console.warn('Using canvas water', e)
        this.failed = true
        return false
      }
    }
    if (this.canvas.width !== width) this.canvas.width = width
    if (this.canvas.height !== height) this.canvas.height = height
    this.canvas.hidden = false
    const { button } = this.spin
    const instrument = roll >= 0 || button.matches(':not(.alt, .pump-preview):has(.icon.spin)') ? 'spin'
      : button.matches('.overflow-mode #spin:has(.icon.bolt)') ? 'recover'
      : button.matches(':has(> .treasure)') ? 'gamble' : 'off'
    const powered = instrument === 'spin' && button.matches('#game[data-powers]:not([data-powers=""]) #spin')
    this.canvas.classList.toggle('powered', powered)
    this.canvas.classList.toggle('rotor', instrument !== 'off')
    this.canvas.classList.toggle('whirling', roll >= 0)
    this.draw(age, origin, portrait, roll, instrument, powered, this.reduce.matches, mode)
    return true
  }
}
