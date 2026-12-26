import './guide.css'
import { FRUITS, LINES, NAMES, OVERFLOW, UPGRADES, livesLeft, baseTicket, pressValue, taskCoins, sum, tierCost, pumpCoinFee, MAX_TIER, type Game } from '../engine/game'
import { crossingFee, levelLength, levelOf, modifier, rulesFor, taskScale, taskWindow, typicalWin } from '../engine/levels'
import { amount, icon, lifeCount, pic, strawberries } from './layout'
import { modal, openDialog } from './panels'

const topics = {
  lines: ['Paylines & cost', 'What will I spend?', icon('lines')],
  tasks: ['Active tasks', 'Collect or Match?', icon('tasks')],
  wins: ['Winning streaks', 'What pays out?', icon('trophy')],
  wheels: ['Wheel controls', 'Lock & Pump', icon('up')],
  powers: ['Fruit powers', 'Try all six upgrades', pic(2, 2)],
  lives: ['Low on coins?', 'Swaps, refills & lives', strawberries(1, 1)],
  levels: ['Levels & cards', 'Prices and perks', icon('map')],
  challenges: ['Challenges', 'Legendary & Royal', pic(5, 3)],
  overflow: ['Overflow', 'When a tank is at risk', icon('drop')],
}
type Topic = keyof typeof topics
const link = (id: Topic, text = topics[id][0]) => `<a href="#rules/${id}">${text}</a>`
const open = (id: string, label: string) => `<button data-open="${id}">${label} →</button>`
const question = (title: string, answer: string) =>
  `<details><summary>${title}</summary><div>${answer}</div></details>`
const fruitValues = (values: number[], prefix = '') => `<div class="rule-values">${FRUITS.map((name, f) =>
  `<div>${pic(f)}${name}<b>${prefix}${values[f]}</b></div>`).join('')}</div>`

// One Kiwi on the fourth wheel. Every example still selects exactly three lines.
const paths = [[0, 1, 2], [0, 1, 3], [1, 3, 4]]
const before = [[3, 0, 2, 1, 3, 5, 0], [1, 2, 0, 4, 5, 1, 3], [0, 3, 1, 0, 2, 0, 5]]
const after = [[0, 1, 5, 0, 1, 3, 4], [3, 0, 2, 2, 2, 4, 1], [1, 4, 3, 5, 0, 2, 0]]
function board(phase: number, crossings = 2) {
  const won = phase === 2
  const lines = paths[crossings - 1]
  const rows = won ? after : before
  const marks = lines.map((id, i) => {
    const points = LINES[id].map((row, col) => `${col * 10 + 5},${row * 10 + 5}`).join(' ')
    return `<polyline points="${points}" stroke="${['#49eeff', '#ffcc43', '#54ff89'][i]}" />`
  })
  const cells = rows.map((row, y) => row.map((f, x) => {
    const focus = phase === 1 ? f === 4 : won && y === 1 && f === 2
    const lit = phase === 0 && lines.some((id) => LINES[id][x] === y)
    const badge = focus && !won ? `<b style="background-position:${(crossings - 1) * 50}% 0">×${crossings}</b>` : ''
    return `<span class="${focus ? 'focus-fruit' : lit ? 'on-path' : ''}">${pic(f)}${badge}</span>`
  }).join('')).join('')
  return `<div class="rule-board" aria-hidden="true">${cells}
    <svg viewBox="0 0 70 30" fill="none" stroke-width=".58" stroke-linecap="round" stroke-linejoin="round">
      ${won ? '<path stroke="#ffdc49" d="M25 15H45"/>' : marks.join('')}
    </svg></div>`
}
const steps = [
  ['Pick 3 lines', 'Choose three of five paths. Each crosses one fruit on every wheel.'],
  ['Pay & collect', 'Press Spin. Pay coins. All lines count for Collect tasks. Green also fills tanks.'],
  ['Match & win', 'When the wheels stop, look for three or more of the same fruit in a row on a chosen line.'],
]
function spinExample(g: Game, step: number) {
  const r = rulesFor(g)
  const captions = [
    'Top and Middle pay coins. The green Zigzag pays juice.',
    `Two crossings give +2 task progress and 1 Kiwi juice.`,
    `Three Grapes on the middle line win ${Math.round(r.base[2] * r.streak[3])} coins.`,
  ]
  return `<p class="rule-mobile">${steps[step][1]}</p>${board(step)}<div class="rule-caption">${captions[step]}</div>`
}

function overview(g: Game) {
  const s = g.stats
  return `<p class="rule-lead">Start with three free spins. Then spend coins to spin. Choose three lines. The green Juice Line pays juice. The others pay coins.</p>
    <div class="rule-tour">
      <div class="rule-steps" role="group" aria-label="Example spin">${steps.map(([title, text], i) =>
        `<button data-step="${i}" aria-pressed="${i === 0}"><b>${i + 1}</b><span><strong>${title}</strong><span>${text}</span></span></button>`
      ).join('')}</div>
      <div class="rule-scene" aria-live="polite">${spinExample(g, 0)}</div>
    </div>
    <div class="rule-links"><button id="reset-guide">Restart in-game guide</button></div>
    <h3>Explore the rules</h3>
    <div class="rule-index">${Object.entries(topics).map(([id, [title, subtitle, art]]) =>
      `<a href="#rules/${id}"><span class="rule-art">${art}</span><span><strong>${title}</strong><small>${subtitle}</small></span></a>`
    ).join('')}</div>
    <div class="rule-stats"><b>Level ${levelOf(g)}</b> · ${s.spins} spins · ${s.completed} tasks · ${s.presses} presses<br>
      ${amount(s.earned)} total juice won · ${amount(s.best)} best win</div>`
}

function kiwiExample(g: Game, n: number) {
  const price = crossingFee(rulesFor(g).cost[4], levelOf(g))
  return `${board(1, n)}
    <div class="rule-caption">${paths[n - 1].map((id) => NAMES[id]).join(' · ')}</div>
    <div class="rule-count"><span>Kiwi surcharge <b>${n} × ${price} = ${n * price}</b></span>
    <span>Kiwis collected <b>+${n} → ${5 + n}/8${n === 3 ? ' ✓' : ''}</b></span></div>
    <div class="rule-progress" aria-hidden="true"><i></i><i style="width:${n * 12.5}%"></i></div>`
}
function taskRules(g: Game) {
  const r = rulesFor(g)
  return `${g.freeSpins ? '<p><b>On the house</b> · Three free spins count toward Level 1. Tickets cost zero and you keep all winnings. Pump still costs coins and juice. Tasks and challenges start on spin four.</p>' : ''}
    <p class="rule-lead"><b>Collect</b> tasks count fruit on your selected lines when you press Spin, before the wheels move. <b>Match</b> checks only coin lines when they stop.</p>
    <div class="rule-split">
      <div class="rule-example">
        <h4>${pic(4)} Collect 8 Kiwis</h4>
        <p>Start at 5/8. Change how many of your three lines cross the same Kiwi.</p>
        <div class="rule-choices" role="group" aria-label="Lines through the Kiwi">${[1, 2, 3].map(n =>
          `<button data-cross="${n}" aria-pressed="${n === 2}">${n} line${n > 1 ? 's' : ''}</button>`).join('')}</div>
        <div class="rule-result" aria-live="polite">${kiwiExample(g, 2)}</div>
      </div>
      <div class="rule-list">
        <h4>Collect · across spins</h4><p>Each crossing adds one point plus the fruit’s own tier. Two lines through a fresh Kiwi give +2, or +6 at Tier 2. Extra basket fruit gives one each. You keep that progress even without a match.</p>
        <h4>Collect · in one spin</h4><p>Five Lemons plus one Lemon from a Grape basket make six. Count each crossing once, before bonuses. <b>Last</b> shows the previous count. It doesn’t carry over.</p>
        <h4>Match · after the spin</h4><p>Land a winning streak on a coin line. <b>Best</b> shows your longest streak for this task. Separate pairs can’t add up to four. Cherry tasks count each real Cherry in paid wins once per spin, including wilds. Blueberry tasks count separate spins with a Blueberry win or a paid match beside a live Blueberry, even a fresh one.</p>
      </div>
    </div>
    ${g.hard ? '' : '<p>On Normal, new tasks get easier if you fall behind. Catch up and new goals return to normal. Goals already on the board stay the same.</p>'}
    <h4>How new prizes work</h4><p>Each task also pays ${taskCoins(g)} coins.</p>
    <p>${g.taskHistory.length < taskWindow
      ? `<b>${g.taskHistory.length}/${taskWindow} paid spins</b> recorded. New tasks use the level minimum until you have ${taskWindow}.`
      : `<b>Typical win · ${typicalWin(g.taskHistory).toLocaleString('en-US')}</b> across your last ${taskWindow} paid spins.`}
    We take the median of match winnings and Kiwi income, including zeroes. Task prizes, bonus drops and challenge spins stay out of the calculation.</p>
    <p>New goals scale with your reels at level entry. Pump now to get ahead of the current goal. Both types of Collect task pay <b>${r.taskPercent}%</b> of that median. Match pays <b>${r.matchPercent}%</b>. You get the higher of that amount and the level minimum (×${taskScale(g)} the starting prize), up to 1.5× that minimum. Prize cards then apply. The main prize stays fixed once shown. Bonus drops follow the current level and cards.</p>
    <p>Legendary tasks have a gold bolt. Choose any three lines and change them between spins. Beat a higher target or a shorter deadline to earn a power for 1–3 regular spins. Different powers stack. Earning the same one adds time. Challenge and level spins pause them. ${open('boosts','See all six boosts')}</p>
    ${question('What do Next, the stripes and the clock mean?', `<p><b>Next</b> and the stripes preview progress for the lines you’ve selected. A <b>×2</b> or <b>×3</b> marker shows where two or three lines share a fruit. Changing lines is free.</p><p>The clock shows how many regular spins you have left. You can finish on the last one. ${link('challenges')} pause all three timers.</p><p>Collect tasks pay before the wheels move. Match pays after they stop. Completed and expired tasks are replaced immediately. Expired tasks pay nothing. New tasks start counting on the next regular spin.</p>`)}
    ${question('Do baskets and wilds count?', `<p>For both Collect goals, each line through a basket adds one of each fruit inside. Only the Grape counts for Match. A Wild Cherry can fill a Match, but always counts as a Cherry for Collect.</p><button data-guide="2">Try a Fruit Basket →</button>`)}
    ${question('Which tanks get bonus juice?', `<p>Completing a task pays the main prize plus the drops shown. Lemon, Orange and Grape tasks help one other tank, Cherry and Kiwi help two, and Blueberry helps three.</p><p>The lowest other balances after payment get the bonus, before winnings. Ties follow tank order. Several tasks can help the same tank.</p><p>Rarer fruit gets less bonus juice. For example, a Grape task can give +${r.taskBonus[3]} Cherry or +${r.taskBonus[5]} Blueberry, depending on which tank is lowest.</p><h4>Bonus by receiving tank · Level ${levelOf(g)}</h4>${fruitValues(r.taskBonus, '+')}`)}
    <div class="rule-links">${link('lines')} ${link('wins')} ${open('last', 'Spin breakdown')}</div>`
}

function topicBody(g: Game, page: Topic) {
  const r = rulesFor(g)
  const lives = livesLeft(g)
  const threshold = Math.round(OVERFLOW[0][0] * modifier(g, 'overflow'))
  switch (page) {
    case 'tasks': return taskRules(g)
    case 'lines': return `<p class="rule-lead">Pick three paths. The base ticket costs ${baseTicket(g)} coins. We round up to whole coins after adding all fees and discounts.</p>
      <div class="rule-split"><div class="rule-example">${spinExample(g,0)}</div>
      <div class="rule-list"><h4>Trace your lines</h4><p>Tap or hover to trace a line. Choosing a fourth line replaces the oldest. One random path turns green before you lock. Skip it for three coin lines, or pick it to harvest the visible fruit before spinning. Each gives one juice plus its tier, with one more per extra basket fruit.</p><h4>Juice Line</h4><p>After the spin, green matches pay their full value in matching juice. They give no coins, score, Match progress or challenge offers. Challenges and upgrade spins have no green line.</p>
      <h4>Level score</h4><p>Each direct match coin on a paid spin earns one point. Optional challenge profits also score, up to 25% of the target per win on Normal. Free spins, Overflow, Echo, tasks and refunds add no points.</p></div></div>
      <h4>Extra coins per crossing · Level ${levelOf(g)}</h4>${fruitValues(r.cost.map(x => crossingFee(x, levelOf(g))),'+')}
      ${question('How do I spin or skip?', '<p>Press Spin or the space bar. Press Skip or Space during the animation to see the result immediately. Skipping has no effect on payouts.</p>')}
      <div class="rule-links">${link('tasks', 'Try counting Kiwis')}${link('levels')}${open('reels', 'Reel map')}</div>`
    case 'wins': return `<p class="rule-lead">Follow one selected line after the wheels stop. A streak can start anywhere, including in the middle of a zigzag.</p>
      <div class="rule-split"><div class="rule-example">${spinExample(g, 2)}</div>
      <div class="rule-list"><h4>Look for 3 to 7 in a row</h4>
      <p>Matching fruit pay coins or, on green, the same amount in juice. Longer streaks pay more. Dry fruit breaks the streak.</p>
      <h4>Win on more lines</h4>
      <p>Two winning coin lines multiply every match, including juice, by <b>${1 + r.extraLine}×</b>. Three pay <b>${1 + 2 * r.extraLine}×</b>. Two wins on a single line still count as one winning line.</p></div></div>
      ${question('How do upgrades change a win?', `<p>Add 5% per matching base tier to the whole streak. A Tier 5 and a Tier 2 together add 35%. Wild substitutes fill gaps without adding tiers. Lemons boost zigzag wins and nearby Blueberries boost other fruit. Each streak uses the strongest Zest and the strongest Royal Fortune. Multiply the base prize by both applicable powers and the line combo, then round to whole coins.</p>${link('powers', 'See each power in action')}`)}
      ${question('Why did a locked match pay less or nothing?', `<p>A streak you lock in place needs a freshly rolled fruit in the match to pay again. Switching lines, upgrading a fruit or unlocking a Wild Cherry power won’t make it pay again. A qualifying streak made entirely of locked wheels pays a ${Math.round(100 * r.fee)}% fee, rounded up.</p>`)}
      <div class="rule-links">${open('payouts', 'Payout table')}${open('last', 'Last spin breakdown')}${link('challenges')}</div>`
    case 'wheels': return `<p class="rule-lead">Lock keeps a wheel in place. Pump spends juice and coins on stronger fruit.</p>
      <div class="rule-actions">
        <div>${pic(1)}<h4>Lock</h4><p>Hold all three fruit on a wheel for one spin. You still pay for crossings. The wheel must move on the following spin.</p></div>
        <div>${pic(1, 2)}<h4>Pump</h4><p>Buy the highest affordable tier for each fruit type on a wheel. Upgrades stay with that copy, even offscreen.</p></div>
        <div>${icon('up')}<h4>Prices</h4><p>Tiers 1–5 cost ${Array.from({ length: MAX_TIER }, (_, i) => pumpCoinFee(g, i + 1)).join(', ')} coins per fruit, respectively. Juice starts at ${r.firstTier} and triples each tier.</p></div>
      </div>
      <p>Use Pump once per turn, including on consecutive turns. For Pump, tap the button under a wheel. The arrow shows how much juice will remain. Stripes mark the drop on the bar and, at higher balances, in the round tank. Tap the same button again to confirm, or tap away, use × or press Escape to cancel. Your locks stay in place.</p>
      <h4>Reel upgrades</h4><p>Earn a permanent upgrade between levels. Tap a reel badge for its effect.</p>
      <p>An orange ring means a nearby Orange boosts this power. A blue badge shows the power tier boosted by a reel upgrade. Tap the fruit to see its base tier, which sets Pump prices.</p>
      ${question('How does Pump choose what to buy?', `<p>Pump protects any selected challenge stake. Pump can still work with fewer than three lines selected. For duplicates, it tries the first copy below base Tier 5. Pump skips copies at base Tier 5, the maximum.</p>
        <p>Read the badge from left to right. 1 → 4 means Tier 1 becomes Tier 4. A blue number includes a boost. “Base” means only the base tier changes. A shortfall tells you how much more juice you need. An Orange task boost halves Pump juice prices for two regular turns.</p>`)}
      ${question('Why skip a tier?', `<p>You pay only for the destination tier. Before discounts, going from Tier 1 straight to Tier 4 costs ${amount(tierCost(3, r))} juice. You save ${amount(tierCost(1, r) + tierCost(2, r))} by skipping the two separate purchases.</p>`)}
      ${question('Where did my upgraded fruit go?', `<p>Each wheel has ${sum(r.strip)} positions in a fixed loop. Unlocked wheels stop at random. Tap a fruit on the board to inspect its tier, or open the reel map. Its gold frame marks the three visible rows.</p>`)}
      <div class="rule-links">${open('reels', 'Reel map')}${link('powers')}${link('wins', 'Locked wins')}</div>`
    case 'powers': return `<p class="rule-lead">Pump a fruit to unlock its power. Choose one below to try different tiers on an example board.</p>
      <div class="rule-powers">${[
        'Boost Lemon wins on a zigzag.',
        'Boost nearby Lemon, Kiwi and Blueberry powers.',
        'Add fruit to all Collect tasks and challenges.',
        'Fill gaps in a winning streak.',
        'Lock to refill neighboring fruit before payment.',
        'Boost nearby wins of other fruit, even diagonally.',
      ].map((text, f) => `<button data-guide="${f}" data-tier="1">${pic(f, 1)}<span><strong>${FRUITS[f]} · ${UPGRADES[f]}</strong>${text}</span></button>`).join('')}</div>
      <div class="rule-links">${link('wheels', 'How to Pump')}${link('tasks')}${open('payouts', 'Payout table')}</div>`
    case 'lives': return `<div class="rule-example press-status">${strawberries(lives, r.pressLives)}<b>${lifeCount(lives)}</b></div>
      <p>Swap lines to avoid surcharges.</p>
      <p>When no ticket is affordable, spend one life on Juice Press to get ${pressValue(g)} coins. If you have no lives, the run ends.</p>
      <div class="rule-links">${link('wheels', 'How to Pump')}<button data-guide="4">Try Kiwi Flavor →</button>${open('lives', 'Juice Press details')}</div>`
    case 'levels': return `<p class="rule-lead">Meet both goals in 20 spins on each of 10 levels. Score and tasks reset each level. Paid match coins and optional challenge profits earn one point per coin. On Normal, each challenge win adds at most 25% of the score target, rounded down. You keep the full payout.</p>
      <h4>Coins between levels</h4><p>Each level adds 100 to the starting allowance. Normal starts at 400 and carries over 10% of your balance, up to six base spins. Hard starts at 260 and carries over 20%, up to ten base spins. Carryover rounds up and uses the next level’s base price. Choosing a card invests the rest in your reel upgrade.</p>
      <h4>Coin boosts</h4><p>Invest 500 coins to guarantee Rare or 5,000 to guarantee Epic. At 1,500, 15,000 and 30,000 invested, the Legendary target drops by one fruit each time. These boosts apply to this upgrade only.</p>
      <div class="rule-example"><h4>Level ${levelOf(g)} · ${g.levelSpins}/${levelLength} regular spins</h4>
      <progress value="${g.levelSpins}" max="${levelLength}" aria-label="Regular spins this level"></progress>
      <p>Current price used for challenge bonuses</p>${fruitValues(r.cost)}</div>
      <h4>Upgrade spin</h4><p>Tap Level to see the target fruit. Adjust lines and Locks to collect it when the reels land. The spin is free. Reach 2×, 4×, 8× and 16× the score target to lower the rarity requirements by one at each milestone. Odds include baskets. This spin consumes no boosts and pays no matches.</p>
      <p>Pick from three upgrades. Two match your earned rarity and one can be a lower rarity. Fill all seven reels before replacing an upgrade. Tap a badge to inspect it.</p><h4>Choose one of three cards</h4><p>Read both effects. The perk and the penalty last for the rest of the run. Each fruit card adds 0.5 coin per live crossing and 1 to that fruit’s challenge price. Inspect the machine first to compare your next ticket before you choose.</p>
      ${question('When does my next level start?', '<p>Challenge spins pause the counter. If a challenge appears on the final spin, play it or decline an optional offer before choosing a card. You can reopen your choices from the Level button.</p>')}
      <div class="rule-links">${open('level', 'Level & cards')}${link('lines')}${link('challenges')}</div>`
    case 'challenges': return `<p class="rule-lead">A winning coin match can offer an optional Legendary Challenge. The original win is already yours. Decline for free or stake juice, coins and one tier of the matched fruit if available.</p>
      ${question('How does juice affect my odds?', `<p>Overflow gets the first chance. If no tank overflows, the game checks each fruit’s longest paid match once. A tank with a 12% Overflow rate before the spin adds 12 percentage points to that fruit’s chance. Only one challenge can appear.</p>`)}
      <div class="rule-example"><h4>Example · ${r.stakePercent}% stake on a tank holding 100</h4>
      <div class="rule-count"><span>Stake <b>${r.stakePercent} juice</b></span><span>Return at 2× <b>${2*r.stakePercent} juice</b></span></div></div>
      <h4>Before you commit</h4><p>Choose <b>Stake</b> to see the amount at risk, rounded down from the winning tank. Pump protects that amount. Adjust locks and lines to review the odds. Cancel the bet for free or press <b>Gamble</b> to play.</p>
      <h4>Land both targets in one spin</h4><p>Locked fruit already counts. Other fruit counts when its wheel stops, once per selected line. Look for the orange glow. Grape baskets can help both targets.</p>
      ${question('What do I win or lose?', `<p>The stake replaces the ticket. Legendary risks 80% of its tank and 50% of your coins, rising by 5 percentage points per level to 95%. Royal risks 50% of both. Coin returns include your stake plus half the juice profit multiplier. A 3× juice return pays 2× coins. Win up to one fruit tier on Legendary or three on Royal. A miss removes one tier from the strongest copy if available. A win returns the displayed amount including the stake, plus 25% of your stake and 10× each marked tank’s level price in that tank. Royal pays 50% plus 20× price. Overflow pays 2% plus 3× price. A miss loses the stake. Regular matches still pay either way. Tasks and levels pause, and challenges can’t trigger more challenges.</p>`)}
      ${question('What is a Royal Challenge?', `<p>A Blueberry coin match can offer tougher targets with an 8× minimum return. Like a Legendary offer, it’s optional.</p>`)}
      <div class="rule-links">${open('legendary', 'Challenge odds')}${link('overflow', 'Mandatory Overflow')}${link('wheels')}</div>`
    case 'overflow': return `<p class="rule-lead">At ${amount(threshold)} juice or more, a tank can trigger a mandatory challenge on a regular spin. The warning above the wheels shows your risk.</p>
      <div class="rule-example"><h4>Chance per tank before payment</h4>
      <div class="rule-rates">${OVERFLOW.map(([min, rate]) => `<span>${amount(Math.round(min * modifier(g, 'overflow')))}+<b>${rate}%</b></span>`).join('')}</div></div>
      <h4>Before the spin</h4><p>Spending juice on upgrades can lower your risk. The game checks the fullest tank first and stops at the first Overflow.</p>
      <h4>If a tank overflows</h4><p>After paying the ticket, the tank keeps its starting balance. Risk the excess juice, ${g.hard ? 'the same coin percentage as Legendary' : '50% of your coins'} and one tier if available. No score or extra tiers are awarded. Winnings from this spin stay safe.</p>
      <p>Play the challenge next. Choose locks and lines to land both targets. A win returns the displayed amount including the stake. A miss loses the stake. There’s no second charge.</p>
      <div class="rule-links">${open('risk', 'Your Overflow risk')}${link('challenges')}${link('wheels', 'How to Pump')}</div>`
  }
}

export function showGuide(g: Game, initial = 'help') {
  openDialog('How to play', overview(g), 'rulebook')
  const dlg = modal()
  const body = dlg.querySelector<HTMLElement>('.body')!
  const title = dlg.querySelector('h2')!
  const home = document.createElement('button')
  home.className = 'rule-home'
  home.textContent = '‹ All topics'
  home.hidden = true
  title.before(home)
  const overviewNodes = [...body.childNodes]
  let from: HTMLElement | null = null
  function navigate(id: string) {
    if (!Object.hasOwn(topics, id)) return
    const page = id as Topic
    if (home.hidden) {
      from = body.querySelector('a:focus')
    }
    home.hidden = false
    title.textContent = topics[page][0]
    body.innerHTML = topicBody(g, page)
    title.tabIndex = -1
    title.focus({ preventScroll: true })
  }
  home.onclick = () => {
    home.hidden = true
    title.textContent = 'How to play'
    body.replaceChildren(...overviewNodes)
    const target = from ?? title
    target.focus({ preventScroll: true })
  }
  body.onclick = (event) => {
    const target = event.target as Element
    const anchor = target.closest('a')
    if (anchor && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault()
      navigate(anchor.hash.slice(7))
      return
    }
    const choice = target.closest<HTMLButtonElement>('[data-step], [data-cross]')
    if (!choice) return
    choice.parentElement!.querySelectorAll('button').forEach((b) =>
      b.setAttribute('aria-pressed', String(b === choice)))
    const { step, cross } = choice.dataset
    if (step) body.querySelector('.rule-scene')!.innerHTML = spinExample(g, Number(step))
    if (cross) body.querySelector('.rule-result')!.innerHTML = kiwiExample(g, Number(cross))
  }
  navigate(initial)
}
