import { execFileSync } from 'node:child_process'
import { relative } from 'node:path'

// Experiments with paid reel bets and fruit sales patch the prior engine.
// Pin the baseline so an experiment never applies the live changes twice.
export const historical = {
  name: 'pre-balance-engine',
  enforce: 'pre',
  load(id) {
    const file = relative(process.cwd(), id).replaceAll('\\', '/')
    if (/^(src\/engine\/\w+|tests\/(player|run-balance|payout-study))\.ts$/.test(file))
      return execFileSync('git', ['show', '2f6162a5cbba1a6f30fa8f5dd830154b8b650ac8:' + file], { encoding: 'utf8' })
  },
}
