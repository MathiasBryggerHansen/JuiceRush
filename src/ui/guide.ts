import './guide.css'
import { FRUITS, LINES, NAMES, OVERFLOW, UPGRADES, livesLeft, sum, tierCost, type Game } from '../engine/game'
import { levelLength, levelOf, modifier, rulesFor } from '../engine/levels'
import { amount, icon, lifeCount, pic, strawberries } from './layout'
import { modal, openDialog } from './panels'

const topics = {
  lines: ['Paylines & cost', 'What will I spend?', icon('lines')],
  tasks: ['Active tasks', 'Collect, Use or Match?', icon('tasks')],
  wins: ['Winning streaks', 'What pays out?', icon('trophy')],
  wheels: ['Wheel controls', 'Lock, Pump & Drain', icon('up')],
  powers: ['Fruit powers', 'Try all six upgrades', pic(2, 2)],
  lives: ['Low on juice?', 'Swaps, refills & lives', strawberries(1, 1)],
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
    return `<polyline points="${points}" stroke="${['#49eeff', '#ffcc43', '#ff63d4'][i]}" />`
  })
  const cells = rows.map((row, y) => row.map((f, x) => {
    const focus = phase === 1 ? f === 4 : won && y === 1 && f === 2
    const lit = phase === 0 && lines.some((id) => LINES[id][x] === y)
    return `<span class="${focus ? 'focus-fruit' : lit ? 'on-path' : ''}">${pic(f)}${focus && !won ? '<b>×' + crossings + '</b>' : ''}</span>`
  }).join('')).join('')
  return `<div class="rule-board" aria-hidden="true">${cells}
    <svg viewBox="0 0 70 30" fill="none" stroke-width=".58" stroke-linecap="round" stroke-linejoin="round">
      ${won ? '<path stroke="#ffdc49" d="M25 15H45"/>' : marks.join('')}
    </svg></div>`
}
const steps = [
  ['Pick 3 lines', 'Choose three of five paths. Each crosses one fruit on every wheel.'],
  ['Pay & collect', 'Press Spin. Each live fruit on your lines costs juice from its tank and counts for Collect and Use.'],
  ['Match & win', 'When the wheels stop, look for three or more of the same fruit in a row on a chosen line.'],
]
function spinExample(g: Game, step: number) {
  const r = rulesFor(g)
  const captions = [
    'Top, Middle and Zigzag are selected.',
    `Two lines cross one Kiwi. Pay ${2 * r.cost[4]} Kiwi juice and collect 2 Kiwis.`,
    `Three Grapes on the middle line win ${Math.round(r.base[2] * r.streak[3])} Grape juice.`,
  ]
  return `<p class="rule-mobile">${steps[step][1]}</p>${board(step)}<div class="rule-caption">${captions[step]}</div>`
}

function overview(g: Game) {
  const s = g.stats
  return `<p class="rule-lead">Start with three free spins. Then spend juice on tickets and refill your tanks with matches and tasks.</p>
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
  const price = rulesFor(g).cost[4]
  return `${board(1, n)}
    <div class="rule-caption">${paths[n - 1].map((id) => NAMES[id]).join(' · ')}</div>
    <div class="rule-count"><span>Kiwi juice spent <b>${n} × ${price} = ${n * price}</b></span>
    <span>Kiwis collected <b>+${n} → ${5 + n}/8${n === 3 ? ' ✓' : ''}</b></span></div>
    <div class="rule-progress" aria-hidden="true"><i></i><i style="width:${n * 12.5}%"></i></div>`
}
function taskRules(g: Game) {
  const r = rulesFor(g)
  return `${g.freeSpins ? '<p><b>On the house</b> · Three free spins count toward Level 1. Tickets cost zero and you keep all winnings. Pump still spends juice. Tasks and challenges start on spin four.</p>' : ''}
    <p class="rule-lead"><b>Collect</b> and <b>Use</b> count the fruit on your selected lines when you press Spin, before the wheels move. <b>Match</b> checks where they stop.</p>
    <div class="rule-split">
      <div class="rule-example">
        <h4>${pic(4)} Collect 8 Kiwis</h4>
        <p>Start at 5/8. Change how many of your three lines cross the same Kiwi.</p>
        <div class="rule-choices" role="group" aria-label="Lines through the Kiwi">${[1, 2, 3].map(n =>
          `<button data-cross="${n}" aria-pressed="${n === 2}">${n} line${n > 1 ? 's' : ''}</button>`).join('')}</div>
        <div class="rule-result" aria-live="polite">${kiwiExample(g, 2)}</div>
      </div>
      <div class="rule-list">
        <h4>Collect · across spins</h4><p>Each selected line through the target fruit adds 1 to your <b>Total</b>. Two lines through one Kiwi give +2. Each spin’s gain rounds to the nearest whole fruit after all bonuses. You keep that progress even without a match.</p>
        <h4>Use · one spin</h4><p>Reach the whole target in one go. For “Use 6 Grapes”, four now and two later won’t work. <b>Last</b> shows the previous count.</p>
        <h4>Match · after the spin</h4><p>Land a winning streak on one chosen line. <b>Best</b> shows your longest streak for this task. Separate pairs can’t add up to four.</p>
      </div>
    </div>
    <p>Gold lightning marks a special task. Its boost applies to your next regular turn, including preparation. Earn several together to combine them. Challenges pause boosts. Decline an offer to use a Pump boost. ${open('boosts','See all six boosts')}</p>
    ${question('What do Next, the stripes and the clock mean?', `<p><b>Next</b> and the stripes preview progress for the lines you’ve selected. A <b>×2</b> or <b>×3</b> marker shows where two or three lines share a fruit. Changing lines is free.</p><p>The clock shows how many regular spins you have left. You can finish on the last one. ${link('challenges')} pause all three timers.</p><p>Collect and Use pay before the wheels move. Match pays after they stop. Completed and expired tasks are replaced immediately. Expired tasks pay nothing. New tasks start counting on the next regular spin.</p>`)}
    ${question('Do baskets, wilds and dry fruit count?', `<p>Each line through a Grape basket adds one of every fruit inside to Collect. Use counts only the Grape. A Wild Cherry can fill a Match, but counts as Cherry for Collect and Use. Dry fruit never counts.</p><button data-guide="2">Try a Fruit Basket →</button>`)}
    ${question('Which tanks get bonus juice?', `<p>Completing a task pays the main prize plus the drops shown. Lemon, Orange and Grape tasks help one other tank, Cherry and Kiwi help two, and Blueberry helps three.</p><p>The lowest other balances after payment get the bonus, before winnings. Ties follow tank order. Several tasks can help the same tank.</p><p>Rarer fruit gets less bonus juice. For example, a Grape task can give +${r.taskBonus[3]} Cherry or +${r.taskBonus[5]} Blueberry, depending on which tank is lowest.</p><h4>Bonus by receiving tank · Level ${levelOf(g)}</h4>${fruitValues(r.taskBonus, '+')}`)}
    <div class="rule-links">${link('lines')} ${link('wins')} ${open('last', 'Spin breakdown')}</div>`
}

function topicBody(g: Game, page: Topic) {
  const r = rulesFor(g)
  const lives = livesLeft(g)
  const threshold = Math.round(OVERFLOW[0][0] * modifier(g, 'overflow'))
  switch (page) {
    case 'tasks': return taskRules(g)
    case 'lines': return `<p class="rule-lead">Pick three of the five paths. Your ticket is the cost of the fruit along those paths before the wheels move.</p>
      <div class="rule-split"><div class="rule-example">${spinExample(g, 0)}</div>
      <div class="rule-list"><h4>Trace your ticket</h4>
        <p>Hover over a line or tap it to see its path. Tap a selected line to remove it. Choosing a fourth line replaces the oldest one.</p>
        <h4>Check Spin cost</h4><p>Each time a line passes through a live fruit, its tank pays once. Two lines through a Kiwi cost <b>${2 * r.cost[4]} Kiwi juice</b>. Dry fruit costs zero.</p>
      </div></div>
      <h4>Juice per crossing · Level ${levelOf(g)}</h4>${fruitValues(r.cost)}
      ${question('Why does my total change?', `<p>Three lines cross 21 positions, including overlaps. At Level 1, each live crossing costs 1. Later, the level sets the base price and some cards charge extra for one fruit. Paying more still counts as one fruit per crossing.</p><p>Each tank must cover its own share. If a number is red, try different lines or ${link('lives', 'find more juice')}.</p>`)}
      ${question('How do I spin or skip?', '<p>Press Spin or the space bar. Press Skip or Space during the animation to see the result immediately. Skipping has no effect on payouts.</p>')}
      <div class="rule-links">${link('tasks', 'Try counting Kiwis')}${link('levels')}${open('reels', 'Reel map')}</div>`
    case 'wins': return `<p class="rule-lead">Follow one selected line after the wheels stop. A streak can start anywhere, including in the middle of a zigzag.</p>
      <div class="rule-split"><div class="rule-example">${spinExample(g, 2)}</div>
      <div class="rule-list"><h4>Look for 3 to 7 in a row</h4>
      <p>Consecutive matching fruit pay into their own tank. Longer streaks pay more. Dry fruit breaks the streak.</p>
      <h4>Win on more lines</h4>
      <p>Two winning lines multiply each match by <b>${1 + r.extraLine}×</b>. Three pay <b>${1 + 2 * r.extraLine}×</b>. Two wins on a single line still count as one winning line.</p></div></div>
      ${question('How do upgrades change a win?', `<p>Upgraded Cherries can fill gaps. Lemons boost zigzag wins and nearby Blueberries boost other fruit. Multiply the base prize by the applicable powers and the line combo, then round to whole juice.</p>${link('powers', 'See each power in action')}`)}
      ${question('Why did a locked match pay less or nothing?', `<p>Locking an unchanged streak won’t pay it again, even if you switch lines. Improve it with an upgrade or include a freshly rolled fruit. A qualifying streak made entirely of locked wheels pays a ${Math.round(100 * r.fee)}% fee, rounded up.</p>`)}
      <div class="rule-links">${open('payouts', 'Payout table')}${open('last', 'Last spin breakdown')}${link('challenges')}</div>`
    case 'wheels': return `<p class="rule-lead">Lock keeps a wheel in place. Pump spends juice on stronger fruit. Drain turns fruit back into juice.</p>
      <div class="rule-actions">
        <div>${pic(1)}<h4>Lock</h4><p>Hold all three fruit on a wheel for one spin. You still pay for crossings. The wheel must move on the following spin.</p></div>
        <div>${pic(1, 2)}<h4>Pump</h4><p>Buy the highest affordable tier for each fruit type on a wheel. Upgrades stay with that copy, even offscreen.</p></div>
        <div>${pic(1, 0, true)}<h4>Drain</h4><p>Take juice from every live fruit on one wheel, including duplicates. Each becomes dry until you Pump it.</p></div>
      </div>
      <p>Use Pump and Drain once each per turn, in either order. Preview the amounts, then confirm under one wheel. Cancel with × or Escape. Your locks stay in place.</p>
      <h4>Wheel tiers and effects</h4>
      <p>Drain installs one effect per live fruit. Duplicates stack. Tap a badge to compare your current effects with the next Drain. Only the effects change on a weaker Drain.</p>
      <p>Reach tiers 1–5 by sacrificing at least <b>0, 2, 4, 7 or 10</b> combined fruit tiers in one Drain. Your highest wheel tier stays. Multiply each bonus below by the wheel tier.</p>
      <p>Lemon adds 10% to zigzag wins through this wheel. Orange takes 5% off Pump here (75% cap across all discounts). Grape adds 10% to Collect credit here. Cherry adds one Wild tier here, up to 5. Kiwi pays 1 juice per live fruit here when locked. Blueberry adds 5% to wins through this wheel.</p>
      ${question('How does Pump choose what to buy?', `<p>Each tank sets aside its own spin cost or stake. Pump can still work with fewer than three lines selected. For duplicates, it tries the top dry copy first, otherwise the top live one. Reviving a copy also reserves its new crossings.</p>
        <p>The arrows show the destination tier. A shortfall tells you how much more juice you need. The strongest existing Orange discounts other fruit on that wheel.</p>`)}
      ${question('Why skip a tier?', `<p>You pay only for the destination tier. Before discounts, going from Tier 1 straight to Tier 4 costs ${amount(tierCost(3, r))} juice. You save ${amount(tierCost(1, r) + tierCost(2, r))} by skipping the two separate purchases.</p>`)}
      ${question('How much does Drain return?', '<p>Fresh fruit returns the price of one crossing. Upgraded fruit returns 40–60% of the price paid, with rarer fruit returning more. Dry fruit costs nothing and can’t help matches, tasks or challenges. Pump it back to Tier 1 to revive it.</p>')}
      ${question('Where did my upgraded fruit go?', `<p>Each wheel has ${sum(r.strip)} positions in a fixed loop. Unlocked wheels stop at random. Tap a fruit on the board to inspect its tier, or open the reel map. Its gold frame marks the three visible rows.</p>`)}
      <div class="rule-links">${open('reels', 'Reel map')}${link('powers')}${link('wins', 'Locked wins')}</div>`
    case 'powers': return `<p class="rule-lead">Pump a fruit to unlock its power. Choose one below to try different tiers on an example board.</p>
      <div class="rule-powers">${[
        'Boost Lemon wins on a zigzag.',
        'Discount other upgrades on this wheel.',
        'Add extra fruit to Collect and challenges.',
        'Fill gaps in a winning streak.',
        'Lock to refill neighboring fruit before payment.',
        'Boost nearby wins of other fruit, even diagonally.',
      ].map((text, f) => `<button data-guide="${f}" data-tier="1">${pic(f, 1)}<span><strong>${FRUITS[f]} · ${UPGRADES[f]}</strong>${text}</span></button>`).join('')}</div>
      <div class="rule-links">${link('wheels', 'How to Pump')}${link('tasks')}${open('payouts', 'Payout table')}</div>`
    case 'lives': return `<div class="rule-example press-status">${strawberries(lives, r.pressLives)}<b>${lifeCount(lives)}</b></div>
      <h4>First, try a free swap</h4><p>Change lines to spend less of the juice you’re missing. <b>Swap lines</b> finds an affordable set for you to review before you spin.</p>
      <h4>Look for a refill on the board</h4><p>Lock an upgraded Kiwi to feed neighboring tanks before payment, or Drain a wheel for immediate juice. Check the preview before you commit.</p>
      <h4>Spend one strawberry</h4><p>If no set of lines is affordable, <b>Juice Press</b> refills each low tank to its highest possible ticket cost on this board plus ${r.press}. One refill uses one life, even if several tanks need juice. It costs no spin.</p>
      ${question('Can a life be spent automatically?', '<p>After a spin with a Pump upgrade, the Press can step in if you’re stuck even with available Kiwi locks and have no challenge offer. If you drained the last copy of a fruit, it can also cover a revival and up to three crossings. Both refills together take one life.</p>')}
      ${question('What happens after my last life?', '<p>You can keep playing while you can afford a spin or recover juice. If you’re stuck, New run starts over with three lives. Restarting clears your current juice, upgrades, cards and stats.</p>')}
      <div class="rule-links">${link('wheels', 'How to Drain')}<button data-guide="4">Try Kiwi Flavor →</button>${open('lives', 'Juice Press details')}</div>`
    case 'levels': return `<p class="rule-lead">Every ${levelLength} regular spins you move up a level. Each live crossing costs 1 more juice, and you choose a permanent card.</p>
      <div class="rule-example"><h4>Level ${levelOf(g)} · ${g.levelSpins}/${levelLength} regular spins</h4>
      <progress value="${g.levelSpins}" max="${levelLength}" aria-label="Regular spins this level"></progress>
      <p>Current cost per live crossing</p>${fruitValues(r.cost)}</div>
      <h4>Choose one of three cards</h4><p>Read both effects. The perk and the penalty last for the rest of the run. A fruit surcharge adds to the level price. Inspect the machine first to compare your next ticket before you choose.</p>
      ${question('When does my next level start?', '<p>Challenge spins pause the counter. If a challenge appears on the final spin, play it or decline an optional offer before choosing a card. You can reopen your choices from the Level button.</p>')}
      <div class="rule-links">${open('level', 'Level & cards')}${link('lines')}${link('challenges')}</div>`
    case 'challenges': return `<p class="rule-lead">A winning match can offer an optional Legendary Challenge. The original win is already yours. Decline for free or stake juice on landing both targets.</p>
      ${question('How does juice affect my odds?', `<p>Overflow gets the first chance. If no tank overflows, the game checks each fruit’s longest paid match once. A tank with a 12% Overflow rate before the spin adds 12 percentage points to that fruit’s chance. Only one challenge can appear.</p>`)}
      <div class="rule-example"><h4>Example · ${r.stakePercent}% stake on a tank holding 100</h4>
      <div class="rule-count"><span>Stake <b>${r.stakePercent} juice</b></span><span>Return at ${2 * modifier(g, 'payout')}× <b>${Math.round(r.stakePercent * 2 * modifier(g, 'payout'))} juice</b></span></div></div>
      <h4>Before you commit</h4><p>Choose <b>Stake ${r.stakePercent}%</b> to see the amount at risk, rounded down from the winning tank. Pump protects that amount. Adjust locks and lines to review the odds. Cancel the bet for free or press <b>Gamble</b> to play.</p>
      <h4>Land both targets in one spin</h4><p>Locked fruit already counts. Other fruit counts when its wheel stops, once per selected line. Look for the orange glow. Grape baskets can help both targets.</p>
      ${question('What do I win or lose?', `<p>The stake replaces the ticket. A win returns the displayed amount including the stake, plus ${r.legendaryBonus} juice per marked bonus tank. A miss loses the stake. Regular matches still pay either way. Tasks and levels pause, and challenges can’t trigger more challenges.</p>`)}
      ${question('What is a Royal Challenge?', `<p>An upgraded Blueberry match can offer tougher targets with a ${5 * modifier(g, 'payout')}× base return. Like a Legendary offer, it’s optional.</p>`)}
      <div class="rule-links">${open('legendary', 'Challenge odds')}${link('overflow', 'Mandatory Overflow')}${link('wheels')}</div>`
    case 'overflow': return `<p class="rule-lead">At ${amount(threshold)} juice or more, a tank can trigger a mandatory challenge on a regular spin. The warning above the wheels shows your risk.</p>
      <div class="rule-example"><h4>Chance per tank before payment</h4>
      <div class="rule-rates">${OVERFLOW.map(([min, rate]) => `<span>${amount(Math.round(min * modifier(g, 'overflow')))}+<b>${rate}%</b></span>`).join('')}</div></div>
      <h4>Before the spin</h4><p>Spending juice on upgrades can lower your risk. The game checks the fullest tank first and stops at the first Overflow.</p>
      <h4>If a tank overflows</h4><p>After paying the ticket, the tank keeps its starting balance. The excess becomes your stake. Winnings from this spin stay safe.</p>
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
  let scroll = 0
  let from: HTMLElement | null = null
  function navigate(id: string) {
    if (!Object.hasOwn(topics, id)) return
    const page = id as Topic
    if (home.hidden) {
      scroll = dlg.scrollTop
      from = body.querySelector('a:focus')
    }
    home.hidden = false
    title.textContent = topics[page][0]
    body.innerHTML = topicBody(g, page)
    dlg.scrollTop = 0
    title.tabIndex = -1
    title.focus({ preventScroll: true })
  }
  home.onclick = () => {
    home.hidden = true
    title.textContent = 'How to play'
    body.replaceChildren(...overviewNodes)
    dlg.scrollTop = scroll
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
