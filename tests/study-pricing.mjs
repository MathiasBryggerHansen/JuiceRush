import assert from 'node:assert/strict'

// Inject prices before scoring, task history, Echo and Piggy Bank. Leave production files untouched.
export const pricing = {
  name: 'study-prices',
  enforce: 'pre',
  transform(code, id) {
    if (!id.replaceAll('\\', '/').endsWith('/src/engine/game.ts')) return
    for (const [from, to] of [
      ['return 21 + g.cards.length * 6', 'return g.studyBase ?? (21 + g.cards.length * 6)'],
      [
        'const multiple = bet || free ? 1 : g.bet',
        'const multiple = bet || free ? 1 : g.bet * (g.studyPayout ?? 1)',
      ],
      ['Math.min(675, (g.credit', 'Math.min(stakes.at(-1), (g.credit'],
    ]) {
      assert.equal(code.split(from).length, 2, 'Engine changed, check study hook: ' + from)
      code = code.replace(from, to)
    }
    return code
  },
}
