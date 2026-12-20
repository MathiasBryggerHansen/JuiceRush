import assert from 'node:assert/strict'

// Observe the exact board used for scoring, before growth, task replacement
// or the next spin changes the evidence. No reads of the RNG.
export function track(off = []) {
  const data = { totals: {}, levels: [], features: {}, modules: {}, hits: [], largest: null, example: null }
  const { totals, levels, features, modules } = data
  let level
  function add(key, n = 1) {
    totals[key] = (totals[key] ?? 0) + n
    level[key] = (level[key] ?? 0) + n
  }
  function before(g, bet) {
    level = levels[g.cards.length] ??= {}
    if (bet) return
    add('regular')
    add('locks', g.locks.length)
    if (g.locks.length >= 2) add('multiLock')
    add('zigzags', g.lines.filter((i) => i >= 3).length)
    const active = g.wheels.flatMap((w) => (w.module ? [w.module] : []))
    for (const id of active) modules[id] = (modules[id] ?? 0) + 1
    let highKiwi = false,
      wild = false
    for (const i of g.locks) {
      const w = g.wheels[i]
      for (let j = 0; j < 3; j++) {
        const k = (w.stop + j) % w.strip.length
        if (w.dry?.[k]) continue
        if (w.strip[k] === 4 && w.tiers[k] >= 4) highKiwi = true
        if (w.strip[k] === 3 && w.tiers[k]) wild = true
      }
    }
    if (highKiwi) add('highKiwiLock')
    if (wild) add('cherryLock')
    if (g.levelSpins === 0) {
      const byFruit = [0, 0, 0, 0, 0, 0]
      for (const w of g.wheels)
        w.strip.forEach((f, j) => {
          if (w.tiers[j] === 5) byFruit[f]++
        })
      level.maxed = byFruit
    }
  }
  function matches(g, res, bet, multiple, { matchPowers, rulesFor, LINES, slot, activeSymbol, fruitTier }) {
    const r = rulesFor(g)
    const powers = g.boosts ?? []
    const inLock = (i) => g.locks.includes(i)
    const phase = bet ? 'challenge' : 'regular'
    if (res.combo > 1) add(phase + 'Combo')
    if (res.hits.some((h) => h.paid)) add(phase + 'Win')
    if (!bet && res.absorbed.some(Boolean)) add('pump')
    const boards = g.wheels.map((w) => w.module ?? '')
    for (const h of res.hits) {
      if (!h.paid) continue
      const value = h.paid
      data.hits.push(value)
      const path = Array.from({ length: h.length }, (_, j) => h.start + j)
      const locked = path.filter(inLock)
      const mods = path.map((i) => boards[i])
      const { lemon, zest, berries, royal } = matchPowers(g, h)
      const wild = h.wilds ?? [],
        both = zest > 1 && royal > 1
      const key = (name, yes = true) => {
        if (!yes) return
        const f = (features[name] ??= { hits: 0, coins: 0 })
        f.hits++
        f.coins += value
      }
      add('direct', value)
      add(phase + 'Direct', value)
      key('all')
      key('fruit' + h.fruit)
      key('length' + h.length)
      key('combo' + res.combo)
      key('zigzag', h.line >= 3)
      key('wild', wild.length)
      key('multiWild', wild.length > 1)
      key('lock', locked.length)
      key('held', h.held)
      key('lockedWild', wild.some(inLock))
      key('lockedLemon', (lemon && inLock(lemon.wheel)) || false)
      key(
        'lockedBerry',
        berries.some((b) => inLock(b.wheel)),
      )
      key('multiBerry', berries.length >= 2)
      key('zest', zest > 1)
      key('royal', royal > 1)
      key('both', both)
      key('bothWild', both && wild.length)
      key('bothWildLong', both && wild.length && h.length >= 5)
      key('bothWildLock', both && wild.some(inLock))
      key('bothLong', both && h.length >= 5)
      key('bothNoDirectReel', both && !mods.some((m) => ['golden', 'jackpot', 'amplify'].includes(m)))
      key('bothMultiBerry', both && berries.length >= 2)
      key('bothCombo', both && res.combo > 1)
      key('bothChallenge', both && bet !== null)
      key('wildBoost', powers.includes(3) && wild.length)
      key('zestBoost', powers.includes(0) && h.line >= 3)
      key('doubleBoost', powers.includes(5))
      key('bothBoost', both && (powers.includes(5) || (powers.includes(0) && h.line >= 3)))
      for (const m of ['golden', 'jackpot', 'amplify', 'echo']) {
        key(m, mods.includes(m))
        key('both_' + m, both && mods.includes(m))
      }
      key('stackedPayReels', mods.filter((m) => ['golden', 'jackpot', 'amplify'].includes(m)).length > 1)
      key('jackpotAmplifier', mods.includes('jackpot') && mods.includes('amplify'))
      key('jackpotEcho', mods.includes('jackpot') && mods.includes('echo'))
      key('amplifierEcho', mods.includes('amplify') && mods.includes('echo'))
      key('bothJackpotAmplifier', both && mods.includes('jackpot') && mods.includes('amplify'))
      key('bothLockedWildLong', both && wild.some(inLock) && h.length >= 5)
      key(
        'bothLockedKiwi',
        both &&
          g.locks.some((i) =>
            [0, 1, 2].some(
              (j) => activeSymbol(g.wheels[i], j) === 4 && fruitTier(g.wheels[i], slot(g.wheels[i], j)) >= 4,
            ),
          ),
      )
      key(
        'royalReel',
        berries.some((b) => boards[b.wheel] === 'royal'),
      )
      key(
        'supercharger',
        berries.some((b) => boards[b.wheel] === 'boost') || (!!lemon && boards[lemon.wheel] === 'boost'),
      )
      key('lemonade', zest > 1 && h.line < 3)
      const streak = r.streak[h.length],
        base = r.base[h.fruit]
      const boosted = off.includes('product')
        ? base * streak * (zest + royal - 1) * (h.multiplier ?? 1) * res.combo
        : base * streak * zest * royal * (h.multiplier ?? 1) * res.combo
      const gross = Math.round(boosted)
      assert.equal(value, Math.round((gross - (h.held ? Math.ceil(gross * r.fee) : 0)) * multiple))
      // Reprice the same paid line without Royal Fortune. No reroll and no
      // changing the selected match, other bonuses or activation of the combo.
      if (royal > 1 && !off.includes('royal') && !off.includes('product')) {
        const boosts = berries.map(({ wheel, row }) => {
          const w = g.wheels[wheel]
          const tier = fruitTier(w, slot(w, row))
          return { tier, extra: (r.royal[tier] - 1) * (w.module === 'boost' ? 2 : 1) }
        })
        const strongest = Math.max(...boosts.map((b) => b.extra))
        assert.equal(
          royal,
          1 + (off.includes('berryStack') ? strongest : boosts.reduce((sum, b) => sum + b.extra, 0)),
        )
        const raw = Math.round(base * streak * zest * (h.multiplier ?? 1) * res.combo)
        const extra = value - Math.round((raw - (h.held ? Math.ceil(raw * r.fee) : 0)) * multiple)
        add('berryExtra', extra)
        if (res.coinCost > 0) {
          const units = extra / res.coinCost
          add('berryLines')
          if (units >= 20) add('berryBig')
          if (boosts.some((b) => b.tier === 5 && b.extra === strongest)) {
            add('berryTop')
            if (units >= 20) add('berryTopBig')
            totals.berryPeak = Math.max(totals.berryPeak ?? 0, units)
          }
        }
      }
      const simple =
        both &&
        wild.some(inLock) &&
        h.line >= 3 &&
        locked.length &&
        h.length >= 5 &&
        !bet &&
        !h.held &&
        !powers.includes(0) &&
        !powers.includes(5) &&
        !powers.includes(3) &&
        zest === 65 &&
        royal === 20 &&
        boards.indexOf('amplify') < 0 &&
        (h.multiplier === 5 || h.multiplier === 2)
      const biggest = value > (data.largest?.value ?? 0)
      if (!biggest && (!simple || value <= (data.example?.value ?? 0))) continue
      const row = LINES[h.line]
      const cell = (i, j) => {
        const w = g.wheels[i]
        return [i + 1, j + 1, activeSymbol(w, j), fruitTier(w, slot(w, j))]
      }
      const ex = {
        value,
        base,
        streak,
        zest,
        royal,
        mult: h.multiplier ?? 1,
        combo: res.combo,
        multiple,
        phase,
        level: levels.length,
        turn: g.levelSpins + 1,
        line: h.line,
        held: h.held,
        cells: path.map((i) => cell(i, row[i])),
        berries: berries.map((b) => cell(b.wheel, b.row)),
        locks: g.locks.map((i) => i + 1),
        wild: wild.map((i) => i + 1),
        boards,
        powers,
        cards: g.cards.map((pair) => pair[0]),
        lines: g.lines,
        board: [0, 1, 2].map((j) => boards.map((_, i) => cell(i, j).slice(2))),
      }
      if (biggest) data.largest = ex
      if (simple) data.example = ex
    }
  }
  function after(g, res) {
    if (
      data.largest &&
      data.largest.echoPaid === undefined &&
      !res.gamble &&
      !res.hits.some((h) => h.paid === data.largest.value)
    ) {
      data.largest.echoPaid = res.echoCoins ?? 0
    }
    add('gross', res.coinWin)
    add('echo', res.echoCoins ?? 0)
    add('flavor', res.flavor?.reduce((a, b) => a + b, 0) ?? 0)
    add('juice', res.total)
    add('tasks', res.completed.length)
    add(
      'taskJuice',
      res.completed.reduce((a, t) => a + t.reward, 0),
    )
    add('paidTickets', res.coinCost)
    if (res.gamble) {
      add('challenge')
      if (res.gamble.won) add('challengeWon')
      if (res.gamble.overflow) add('overflow')
      if (res.gamble.royal) add('royalChallenge')
    }
  }
  return { data, hooks: { before, matches, after } }
}
