import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

// A clean checkout can run and build with Node alone. Only changed audio
// needs the offline tools. Never ship this check to the browser.
const dir = 'src/assets/jackpot'
const file = 'src/audio/cues.json'
const sheet = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
const files = readdirSync(dir, { recursive: true }).filter((name) => name.endsWith('.mp3'))
const changed = files.some((name) => {
  const hash = createHash('sha256')
    .update(readFileSync(join(dir, name)))
    .digest('hex')
    .slice(0, 20)
  const cue = sheet[name.replaceAll('\\', '/')]
  return cue?.id !== hash || (name.endsWith('bonus.mp3') && !cue.accents)
})
if (changed || files.length !== Object.keys(sheet).length) {
  const python = process.platform === 'win32' ? 'python' : 'python3'
  execFileSync(python, ['scripts/measure-timing.py'], { stdio: 'inherit' })
} else {
  console.log(`Reused timing for ${files.length} audio files`)
}
