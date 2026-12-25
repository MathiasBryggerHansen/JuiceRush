import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview, runnerImport } from 'vite'
import { mkdirSync } from 'node:fs'

const {
  module: { createGame, spin },
} = await runnerImport('./src/engine/game.ts')
const url = process.env.SHOWCASE_URL
const server = url ? null : await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
const browser = await chromium.launch()
const folder = '.artifacts/challenge-fit' + (url ? '-live' : '')
mkdirSync(folder, { recursive: true })
const failures = []
const sizes = [
  [3830, 1718],
  [3840, 1080],
  [2560, 1080],
  [3440, 1440],
  [5120, 1440],
  [1920, 1080],
  [1366, 768],
  [1024, 768],
  [844, 390],
  [568, 320],
  [390, 844],
  [768, 1024],
  [375, 600],
  [320, 568],
]
function inspect() {
  const panel = document.querySelector('#legendary')
  const box = panel.getBoundingClientRect()
  const errors = []
  const metrics = {}
  for (const s of [
    'h2',
    '#legend-name',
    '#objective',
    '.target:first-child',
    '.target:last-child',
    '#legend-bonus',
    '#odds',
    '#bet-note',
    '#accept',
    '#accept small',
    '#decline',
  ]) {
    const el = panel.querySelector(s),
      b = el.getBoundingClientRect()
    if (!b.width) continue
    metrics[s] = [Math.round(b.top - box.top), Math.round(b.bottom - box.top)]
    if (
      b.right > box.right + 0.6 ||
      b.left < box.left - 0.6 ||
      b.top < box.top - 0.6 ||
      b.bottom > box.bottom + 0.6
    )
      errors.push(s + ' outside glass by ' + Math.round(b.bottom - box.bottom) + 'px')
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth) errors.push(s + ' overflowing')
    if (
      el.tagName === 'BUTTON' &&
      !el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
    )
      errors.push(
        s +
          ' unreachable under ' +
          document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.outerHTML.slice(0, 100),
      )
  }
  if (panel.scrollHeight > panel.clientHeight + 1) errors.push('panel overflow')
  if (metrics['#legend-name'][1] > metrics['#objective'][0] + 1) errors.push('title overlaps objective')
  return { errors, metrics, height: Math.round(box.height) }
}
try {
  for (const [kind, seed, n] of [
    ['legendary', 242, 1],
    ['royal', 121, 7],
  ]) {
    const game = createGame(seed)
    for (let i = 0; i < n; i++) spin(game)
    const p = await browser.newPage({ reducedMotion: 'reduce' })
    await p.addInitScript((g) => {
      localStorage.setItem('juice-rush.v1', JSON.stringify(g))
      localStorage.setItem('juice-rush.guide', JSON.stringify({ enabled: false, learned: [] }))
    }, game)
    await p.goto(url || server.resolvedUrls.local[0])
    await p.waitForSelector('#accept:enabled')
    await p.waitForSelector('main:not([inert])')
    await p.evaluate(() => document.fonts.ready)
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await p.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      )
      const data = await p.evaluate(inspect)
      if (width === 3830) console.log(kind, JSON.stringify(data))
      if (data.errors.length) failures.push([kind, width, data.errors])
      if ([3830, 5120, 1366, 390].includes(width)) {
        const clip = await p.locator('#legendary').boundingBox()
        await p.screenshot({ path: folder + '/' + kind + '-' + width + '.png', clip })
      }
    }
    await p.setViewportSize({ width: 3830, height: 1718 })
    await p.click('#accept')
    await p.waitForSelector('main.betting')
    const active = await p.evaluate(inspect)
    if (active.errors.length) failures.push([kind, 'active', active.errors])
    await p.click('#decline')
    await p.waitForSelector('#legendary', { state: 'hidden' })
    await p.reload()
    await p.waitForSelector('main:not([inert]) #accept:enabled')
    await p.click('#decline')
    await p.waitForSelector('#legendary', { state: 'hidden' })
    await p.close()
  }
  console.log('Fit failures', JSON.stringify(failures))
  assert.equal(failures.length, 0)
} finally {
  await browser.close()
  await server?.close()
}
