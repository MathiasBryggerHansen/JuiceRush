import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'

const { module: { install } } = await runnerImport('./src/engine/modules.ts')
const { module: { createGame, hold, spin, spinLevel } } = await runnerImport('./src/engine/game.ts')
const { module: { chooseCard } } = await runnerImport('./src/engine/levels.ts')
const { module: { arrangements, bonusTiming, challengeDuration } } = await runnerImport('./src/audio/timing.ts')
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ reducedMotion: 'reduce' })
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', e => errors.push(String(e)))
page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.url()) })

// Each eight-bar loop has a distinctive length, even for the two closest cuts.
const loops = [14.383, 14.540, 14.535, 14.615, 14.015]
const musicFiles = (await readdir('src/assets/jackpot')).filter(file => file.endsWith('.mp3'))
const challenges = []
await page.addInitScript(() => {
  const decode = OfflineAudioContext.prototype.decodeAudioData
  window.decoded = []
  OfflineAudioContext.prototype.decodeAudioData = async function (bytes) {
    const buffer = await decode.call(this, bytes)
    window.decoded.push(buffer.duration)
    return buffer
  }
  const start = AudioBufferSourceNode.prototype.start
  const connect = AudioBufferSourceNode.prototype.connect
  AudioBufferSourceNode.prototype.connect = function (node, ...args) {
    if (node instanceof GainNode) this.volume = node.gain
    return connect.call(this, node, ...args)
  }
  window.cues = []
  AudioBufferSourceNode.prototype.start = function (when, offset) {
    if (this.buffer?.numberOfChannels === 2 && this.buffer.duration > 3) {
      window.clock = this.context
      const cue = { duration: this.buffer.duration, when, offset, loop: this.loop }
      if (this.loop && this.loopEnd > 0) window.victoryGain = this.volume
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
  // Six tied Royal payouts should play one power sequence and five quick awards.
  const combo = createGame(10)
  combo.lines = [0, 1, 2]
  combo.wheels.forEach((wheel, i) => {
    wheel.strip.fill(i === 3 ? 5 : 0)
    if (i === 3) wheel.tiers.fill(1)
    hold(combo, i)
  })
  assert.equal(spin(structuredClone(combo)).hits.length, 6)
  await page.waitForSelector('main:not([inert])')
  await page.evaluate(game => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), combo)
  await page.reload()
  await decoded(6.981)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(() => {
    window.awards = { royal: 0, quick: 0 }
    new MutationObserver(records => {
      for (const record of records) for (const el of record.addedNodes) {
        if (el.nodeType !== 1) continue
        if (el.matches('.signature[data-power-fx="5"]')) window.awards.royal++
        if (el.matches('.quick-award')) window.awards.quick++
      }
    }).observe(document.querySelector('#popups'), { childList: true })
  })
  await page.click('#spin')
  await playing(6.981)
  await page.waitForFunction(() => window.clock.currentTime - window.cues.at(-2).when > 5)
  assert.equal(await page.locator('#spin.busy').count(), 1)
  assert(await page.locator('.combo').isVisible(), 'Combo ended before the last match')
  // The backing track takes over while the quieter wins are still settling.
  await playing(loops[0])
  await page.waitForSelector('#spin:not(.busy)')
  assert.equal(await page.locator('.combo').count(), 0)
  assert.deepEqual(await page.evaluate(() => window.awards), { royal: 1, quick: 5 })
  await playing(loops[0])
  const [bonus, waiting] = await page.evaluate(() => window.cues.slice(-2))
  assert(!bonus.loop && waiting.loop)
  const grid = bonusTiming(1)
  assert(Math.abs(waiting.when - bonus.when - grid.firstBeat - grid.handoff * grid.beat) < 1 / 44100)
  await page.waitForFunction(() => window.cues.at(-2).ended)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  console.log('Long combo passed')
  // Both regular spins must return directly to the waiting loop, without a bonus cue.
  const g = createGame(6)
  // Keep the two-spin audio checks funded even at late-level ticket prices.
  g.coins = 10000
  g.juice.fill(200)
  for (let level = 1; level < 10; level++) {
    g.levelTasks = g.stats.completed = 6
    g.levelScore = 1_000_000
    g.levelSpins = 20
    g.stats.spins += 20
    assert(spinLevel(g,0))
    assert(install(g,Math.max(0,g.wheels.findIndex(w=>!w.module)),g.levelRoll.options[0],5))
    g.juice.fill(80)
    if (level % 2 === 0 || level === 9) {
      await page.evaluate(game => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), g)
      await page.reload()
      await page.waitForSelector('.perk')
      await playing(loops[Math.ceil(level / 2) - 1])
      await decoded(loops[Math.ceil(level / 2) - 1])
      await page.waitForLoadState('networkidle')
      const tracks = await page.evaluate(() => performance.getEntriesByType('resource')
        .filter(r => r.name.endsWith('.mp3')).map(r => r.name.split('/').pop()))
      // The control sound effects are also MP3s.
      const music = tracks.filter(file => musicFiles.includes(file.split('-')[0] + '.mp3'))
      assert.equal(music.length, musicFiles.length)
      const track = Math.ceil(level / 2)
      for (const file of music) {
        const cue = file.split('-')[0]
        const expected = await readFile(`src/assets/jackpot/${track === 1 ? '' : track + '/'}${cue}.mp3`)
        assert(expected.equals(await readFile('dist/assets/' + file)), `Wrong ${cue} for level ${level}`)
      }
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
        await playing(loops[4])
        assert.equal(await page.evaluate(() => window.cues.length), 1)
      }
      console.log('Soundtrack passed for level', level, 'to', level + 1)
    }
    assert(chooseCard(g, 0))
    if (level % 2 === 0 && level < 9) {
      // Seed a close win on the last reel for each subsequent arrangement.
      const challenge = structuredClone(g)
      challenge.juice[5] = 50000
      if (level === 8) challenge.rng = 2
      assert(spin(challenge).offer.overflow)
      challenge.rng = [5, 2, 4, 26][challenges.length]
      assert(spin(structuredClone(challenge)).gamble.won)
      challenges.push(challenge)
    }
  }
  await page.click('#restart')
  await page.click('#confirm')
  await decoded(loops[0])
  await playing(16.205)
  g.juice[5] = 50000
  g.rng = 2
  assert(spin(g).offer.overflow)
  await page.evaluate(game => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), g)
  await page.reload()
  await playing(28.26)
  await page.click('#spin')
  await playing(4.964)
  await page.click('#skip')
  await playing(loops[4])
  for (const [i, game] of challenges.entries()) {
    const { beat, joinBeat, loopOffset } = arrangements[i + 1]
    await page.evaluate(game => localStorage.setItem('juice-rush.v1', JSON.stringify(game)), game)
    await page.reload()
    await page.waitForSelector('main:not([inert])')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.click('#spin')
    await playing(4.964 + 4 * beat)
    await playing(16 * beat + 0.4)
    await page.waitForSelector('#spin:not(.busy)')
    const [drums, victory, loop] = await page.evaluate(() => window.cues.slice(-3))
    const reveal = victory.when - victory.offset
    assert(Math.abs(reveal - drums.when - challengeDuration - 4 * beat) < 1 / 44100)
    assert(Math.abs(loop.when - reveal - joinBeat * beat) < 1 / 44100)
    assert(loop.loop && Math.abs(loop.duration - loops[i + 1]) < 0.001)
    assert.equal(loop.offset, loopOffset)
    // The short recorded tail alone would leave the final bar at full gain.
    await page.waitForFunction(t => window.clock.currentTime >= t, loop.when - beat)
    const gain = await page.evaluate(() => window.victoryGain.value)
    assert(gain > 0.2 && gain < 0.45, 'Victory should soften before the matching chord')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    console.log('Extended challenge and victory passed for track', i + 2)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
