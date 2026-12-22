import assert from 'node:assert/strict'

// Inject prices before scoring, task history, Echo and Piggy Bank. Leave production files untouched.
export const pricing = {
  name: 'study-prices',
  enforce: 'pre',
  transform(code, id) {
    if (!id.replaceAll('\\', '/').endsWith('/src/engine/game.ts')) return
    for (const [from, to] of [
      ['return ticketFor(g.cards.length + 1)', 'return g.studyBase ?? ticketFor(g.cards.length + 1)'],
      ['  return price\n', '  return price * (g.studyBet ?? 1)\n'],
      [
        'let coins = sum(res.hits.map(h => h.paid))',
        `const multiple = bet || free ? 1 : (g.studyBet ?? 1) * (g.studyPayout ?? 1)
        for (const h of res.hits) {
          h.gross = cap(h.gross * multiple)
          h.fee = cap(h.fee * multiple)
          h.paid = cap(h.paid * multiple)
        }
        let coins = sum(res.hits.map(h => h.paid))`,
      ],
    ]) {
      assert.equal(code.split(from).length, 2, 'Engine changed, check study hook: ' + from)
      code = code.replace(from, to)
    }
    return code
  },
}
