import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'

const { module: { install } } = await runnerImport('./src/engine/modules.ts')
const { module: { createGame, spin, spinLevel } } = await runnerImport('./src/engine/game.ts')
const { module: { chooseCard } } = await runnerImport('./src/engine/levels.ts')
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ reducedMotion: 'reduce' })
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', e => errors.push(String(e)))
page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.url()) })

// Each eight-bar loop has a distinctive length, even for the two closest cuts.
const loops = [14.383, 14.540, 14.535, 14.615, 14.015]
await page.addInitScript(() => {
  const decode = OfflineAudioContext.prototype.decodeAudioData
  window.decoded = []
  OfflineAudioContext.prototype.decodeAudioData = async function (bytes) {
    const buffer = await decode.call(this, bytes)
    window.decoded.push(buffer.duration)
    return buffer
  }
  const start = AudioBufferSourceNode.prototype.start
  window.cues = []
  AudioBufferSourceNode.prototype.start = function (when, offset) {
    if (this.buffer?.numberOfChannels === 2 && this.buffer.duration > 3) {
      window.clock = this.context
      const cue = { duration: this.buffer.duration, when, offset, loop: this.loop }
      this.addEventListener('ended', () => { cue.ended = true })
      window.cues.push(cue)
    }
    return start.apply(this, arguments)
  }
})
async function decoded(duration) {
  await page.waitForFunction(seconds => window.decoded.some(d => Math.abs(d - seconds) < 0.001), duration)
}
async function playing(duration) {
  await page.waitForFunction(seconds => {
    const cue = window.cues.findLast(c => !c.ended && c.when <= window.clock.currentTime)
    return cue && Math.abs(cue.duration - seconds) < 0.001
  }, duration)
}

try {
  await page.goto(server.resolvedUrls.local[0])
  // Both regular spins must return directly to the waiting loop, without a bonus cue.
  const g = createGame(6)
  g.juice.fill(200)
  for (let level = 1; level <= 10; level++) {
    g.levelSpins = 20
    g.stats.spins += 20
    assert(spinLevel(g,0))
    assert(install(g,Math.max(0,g.wheels.findIndex(w=>!w.module)),g.levelRoll.options[0],5))
    g.juice.fill(80)
    if (level % 2 === 0 || level === 9) {
      await page.evaluate(game => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), g)
      await page.reload()
      await page.waitForSelector('.perk')
      await playing(16.205)
      await decoded(loops[Math.ceil(level / 2) - 1])
      await page.waitForLoadState('networkidle')
      const tracks = await page.evaluate(() => performance.getEntriesByType('resource')
        .filter(r => r.name.endsWith('.mp3')).length)
      assert.equal(tracks, 9)
      await page.click('[data-card="0"]')
      if (level < 9) {
        await playing(loops[level / 2])
        await page.click('#spin')
        await playing(4.03)
        await page.click('#skip')
        await playing(loops[level / 2])
        await page.click('#spin')
        await playing(4)
        await playing(loops[level / 2])
        const [rise, loop] = await page.evaluate(() => window.cues.slice(-2))
        assert(loop.loop)
        assert(Math.abs(loop.when - loop.offset - (rise.when - rise.offset) - 3.611) < 1 / 44100)
      } else {
        // The last arrangement carries on across level changes.
        await playing(16.205)
        assert.equal(await page.evaluate(() => window.cues.filter(c => !c.loop).length), 1)
      }
      console.log('Soundtrack passed for level', level, 'to', level + 1)
    }
    assert(chooseCard(g, 0))
  }
  await page.click('#restart')
  await page.click('#confirm')
  await decoded(loops[0])
  await page.waitForFunction(() => window.cues.filter(c => Math.abs(c.duration - 16.205) < 0.001).length === 2)
  g.juice[5] = 50000
  assert(spin(g).offer.overflow)
  await page.evaluate(game => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), g)
  await page.reload()
  await playing(28.26)
  await page.click('#spin')
  await playing(4.964)
  await page.click('#skip')
  await playing(loops[4])
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
