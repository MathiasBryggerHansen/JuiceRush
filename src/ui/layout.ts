import { FRUITS, LINES, NAMES, RULES } from '../engine/game'
import { colors, fruitStyle } from '../render/fruit'
import marquee from '../assets/hd/logo.webp'
import gameOverArt from '../assets/game-over.webp'

const icons = {
  drop: 'M12 2C10 6 4 11 4 15a8 8 0 0 0 16 0c0-4-6-9-8-13ZM8 15q0 3 3 4',
  tasks: 'M21 12a9 9 0 1 1-9-9 M17 12a5 5 0 1 1-5-5 M12 12l8-8 M17 7V3l3-2v3h3l-2 3Z',
  book: 'M12 6Q8 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  sound: 'M3 9h4l5-4v14l-5-4H3Z M16 8q4 4 0 8 M19 5q7 7 0 14',
  muted: 'M3 9h4l5-4v14l-5-4H3Z M16 9l6 6m0-6-6 6',
  restart: 'M4 10A8.4 8.4 0 1 1 5 17 M4 4v6h6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
  spin: 'M3 10a9 9 0 0 1 16-4l2 3 M21 3v6h-6 M21 14a9 9 0 0 1-16 4l-2-3 M3 21v-6h6',
  up: 'M3 12l9-8 9 8 M3 20l9-8 9 8',
  advance: 'M2 12h20m-8-8 8 8-8 8',
  unlock: 'M6 11h12v10H6Z M9 11V7a4 4 0 0 1 8 0 M12 15v2',
  lock: 'M5 10h14v11H5Z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6 M12 7v.2',
  trophy: 'M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 8 5 7m11-7h4q0 8-5 7m-5 3v5m-5 1h10',
  x: 'M5 5l14 14m0-14L5 19',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7Z',
  mouse: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0ZM12 2v9m-7 0h14',
  check: 'M4 12l5 5L20 6',
  map: 'M3 3h18v18H3z M9 3v18 M15 3v18 M3 9h18 M3 15h18',
  lines: 'M2 5h20M2 12h20M2 19h20',
}
export function icon(name: keyof typeof icons) {
  return `<svg class="icon ${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`
}
export const pic = (f: number, tier = 0) =>
  `<span aria-hidden="true" class="fruit${tier ? ' enhanced' : ''}" data-fruit="${f}" data-tier="${tier}" style="${fruitStyle(f, tier)}"></span>`
export const drop = (f: number) => `<i class="droplet" style="--juice:${colors[f]}" aria-hidden="true"></i>`
export function bonusDrops(bonus: number[]) {
  const fruits = bonus.flatMap((n, f) => n ? [f] : [])
  if (!fruits.length) return ''
  const label = fruits.map((f) => `+${bonus[f]} ${FRUITS[f]}`).join(', ')
  const drops = fruits.map((f, i) =>
    (i && bonus[f] === bonus[fruits[i - 1]] ? '' : `+${bonus[f]} `) + drop(f)
  ).join('')
  return `<span class="bonus-drops" role="img" aria-label="Bonus ${label}" title="Bonus · ${label}">${drops}</span>`
}
export const amount = (n: number) =>
  n < 10000
    ? n.toLocaleString('en-US')
    : Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
export function lineMap(line: number) {
  const positions = LINES[line].map((r, i) => [4 + i * 9, 4 + r * 10])
  return `<svg class="line-map" viewBox="0 0 62 28" aria-hidden="true">
    ${[4, 14, 24].map((y) => positions.map(([x]) => `<circle cx="${x}" cy="${y}" r="2" fill="#615b89"/>`).join('')).join('')}
    <polyline points="${positions.join(' ')}" fill="none" stroke="currentColor" stroke-width="2.5"/>
    ${positions.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.3" fill="currentColor"/>`).join('')}
    </svg>`
}
export const el = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector<T>(q)!
export const many = (q: string) => Array.from(document.querySelectorAll<HTMLButtonElement>(q))
export const lifeCount = (n: number) => `${n} ${n === 1 ? 'life' : 'lives'} left`
export function strawberries(remaining: number,total=RULES.pressLives) {
  return `<span class="berries" aria-hidden="true">${Array.from(
    { length: total },
    (_, i) => `<span class="berry${i >= remaining ? ' spent' : ''}"></span>`,
  ).join('')}</span>`
}

export const treasure = (i: number) => `<i class="treasure" aria-hidden="true" style="background-position:${50*(i%3)}% ${i<3?0:100}%"></i>`
export const coin = treasure(0)
export function layout() {
  const columns = Array.from({ length: 7 }, (_, i) => i)
  el('#game').innerHTML = `
  <main>
    <header>
      <button id="run-level" aria-haspopup="dialog" data-open="level"></button>
      <button id="risk" hidden data-open="risk" aria-haspopup="dialog"></button>
      <section id="score">
        <button id="wallet" data-open="bank" title="Coin balance and score">${coin}<span>Coins</span><strong id="coins">0</strong></button>
        <button id="last" title="View spin breakdown" aria-haspopup="dialog">${icon('trophy')}<span>Last win</span><strong id="won">0</strong></button>
      </section>
      <div class="title-art">
        <img class="logo" src="${marquee}" alt="Juice Rush" draggable="false" fetchpriority="high">
        <canvas class="reel-light" aria-hidden="true"></canvas>
        <span class="shine juice"></span><span class="shine rush"></span>
      </div>
      <nav>
        <button id="paytable" title="Paytable" aria-label="Paytable">${coin}<span>Paytable</span></button>
        <button id="sound" aria-label="Sound"></button>
        <button id="restart" title="Restart run" aria-label="Restart run">${icon('restart')}</button>
      </nav>
    </header>
    <div class="risk-slot"><button id="active-powers" data-open="boosts" aria-haspopup="dialog" hidden></button><aside id="coach" hidden aria-live="polite"></aside></div>
    <div id="console">
      <section class="panel" id="tanks"><h2>${icon('drop')} Juice tanks
        <button id="spin-odds" hidden aria-haspopup="dialog" data-open="spin-odds">★ Legendary <strong aria-live="polite"></strong> ${icon('info')}</button>
      </h2>
      <div class="stack">${FRUITS.map(
        (name, f) => `
        <button class="tank" data-tank="${f}" aria-haspopup="dialog" style="--juice:${colors[f]}">
          <span class="tank-symbol"><span class="hazard"></span>${pic(f)}<span class="spend"></span></span>
          <div class="level">
            <div><b>${name}</b><strong>0</strong></div>
            <div class="glass"></div>
            <span class="reservoir" aria-hidden="true">
              <span class="bulb">
                <span class="liquid"></span>
                <span class="crack"></span><span class="crack"></span>
              </span>
            </span>
          </div>
          <span class="tank-odds"></span>
        </button>`,
      ).join('')}</div>
      </section>
      <section id="machine" aria-label="Slot machine">
        <button id="cancel-pump" hidden title="Cancel Pump preview" aria-label="Cancel Pump preview">${icon('x')}</button>
        <div id="game-over" role="status"><img src="${gameOverArt}" alt="GAME OVER!" draggable="false"></div>
        <div id="board">${columns.map((i) => `<div class="reel">${[0, 1, 2].map((r) => `<button data-i="${i}" data-r="${r}" class="cell"></button>`).join('')}</div>`).join('')}</div>
        <div id="perks">${columns.map(i => `<button data-perk="${i}" aria-haspopup="dialog"></button>`).join('')}</div>
        <div id="holds">${columns.map((i) => `<button class="hold" data-i="${i}"></button>`).join('')}</div>
        <div class="reel-rail upper" aria-hidden="true"><i></i><b></b></div>
        <div class="reel-rail lower" aria-hidden="true"><i></i><b></b></div>
        <div class="bezel" aria-hidden="true"></div>
      </section>
      <section class="panel" id="tasks">
        <button id="lives" data-open="lives" title="Juice Press rules" aria-haspopup="dialog">
          <span>Juice Press<strong aria-live="polite"></strong></span>
          ${strawberries(RULES.pressLives)}
        </button>
        <h2><button id="task-help" data-open="tasks" aria-haspopup="dialog" title="How Collect and Match tasks work">${icon('tasks')} Active tasks ${icon('info')}</button></h2>
        <div class="stack"></div>
      </section>
      <div id="controls">
        <div id="soak">
          <button class="action" id="juice" aria-pressed="false" aria-controls="holds gauges">
            <span>
              <svg class="pressure" aria-hidden="true" viewBox="0 0 100 100" fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
                ${Array.from({length:20},(_,i)=>`<path transform="rotate(${-140+i*280/19} 50 50)" stroke="${i<10?'#61faff':i<15?'#ffe059':'#ff5074'}" d="M50 5V16"/>`).join('')}
                <path d="M32 65L74 31M58 31H74V46" stroke="white"/>
              </svg>
              <strong>Pump</strong>
            </span>
            ${icon('x')}
          </button>
        </div>
        <section class="panel" id="deck">
          <div id="lines"><h3>Paylines <small id="selection"></small></h3>
            <div>${LINES.map((_, i) => `<button class="line" aria-label="${NAMES[i]} payline" title="${NAMES[i]}" data-line="${i}">${lineMap(i)}</button>`).join('')}</div>
          </div>
          <div id="cost"><h3>Spin cost</h3><div></div></div>
        </section>
        <div id="spin-area">
          <button class="action" id="spin"></button>
        </div>
      </div>
    </div>
    <footer><button id="tips"></button><button id="help">${icon('info')} How to play</button><button id="reels" aria-haspopup="dialog">${icon('map')} Reel map</button><em></em><span>${icon('mouse')} Inspect fruit</span><em></em><span><kbd>Space</kbd> Spin</span>
    </footer>
  </main>
  <div id="stage" aria-hidden="true"></div>
  <div id="reel-glass" aria-hidden="true"></div>
  <div id="gauges"></div>
  <div id="popups" aria-hidden="true"></div>
  <button id="skip" hidden>Skip</button>`

}
