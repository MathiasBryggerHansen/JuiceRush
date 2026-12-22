// Play the live engine twice per seed. The control makes ticket decisions
// without seeing its tasks but still receives their prizes and timed powers.
import { runnerImport } from 'vite'
import assert from 'node:assert/strict'
const { module: { createRun, spin, spinLevel, decline } } = await runnerImport('./src/engine/game.ts')
const { module: { chooseCard, pending } } = await runnerImport('./src/engine/levels.ts')
const { module: { install } } = await runnerImport('./src/engine/modules.ts')
const { module: { prepareTicket, planChallenge } } = await runnerImport('./tests/player.ts')

const runs = Number(process.argv[2] ?? 100)
const offset = Number(process.argv[3] ?? 0)
for (const strategic of [true, false]) {
  const groups = new Map()
  function record(key, ok) {
    const row = groups.get(key) ?? { count: 0, wins: 0 }
    row.count++
    if (ok) row.wins++
    groups.set(key, row)
  }
  for (let i = 1; i <= runs; i++) {
    const g = createRun(offset + i)
    for (let level = 1; level <= 10; level++) {
      while (g.levelSpins < 20) {
        const tasks = g.tasks
        if (!strategic) g.tasks = []
        const ready = prepareTicket(g)
        g.tasks = tasks
        if (!ready) break
        // Taskmaster can add a power at settlement to a standard task.
        // Compare the tasks as shown to the player before the spin.
        const legendary = new Set(g.tasks.filter(t => t.special).map(t => t.fruit))
        const r = spin(g)
        assert(r)
        for (const t of [...r.completed, ...r.expired]) {
          const win = r.completed.includes(t)
          for (const key of ['All', t.kind, 'Level ' + level, legendary.has(t.fruit) ? 'Legendary' : 'Standard',
            t.kind + ' ' + t.fruit]) record(key, win)
        }
        if (!r.offer) continue
        const { lines, locks, percent } = planChallenge(g, r.offer)
        if (!percent && !r.offer.overflow) decline(g)
        else {
          g.lines = lines
          g.locks = locks
          assert(spin(g, percent || undefined)?.gamble)
        }
      }
      if (!pending(g) || level === 10) break
      const reel = Math.max(0, g.wheels.findIndex(w => !w.module))
      assert(spinLevel(g, 0) && install(g, reel, g.levelRoll.options[0], 5) && chooseCard(g, 0))
    }
  }
  console.log(strategic ? 'Strategic' : 'Ignores tasks')
  for (const [key, {count, wins}] of [...groups].sort())
    console.log(key, count, (100 * wins / count).toFixed(1) + '%')
}
