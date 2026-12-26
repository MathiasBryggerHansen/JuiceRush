# Juice Rush

A seven-wheel roguelike slot game. Pay coins to spin, collect juice to grow fruit, and push past each score goal for better reel upgrades. The game bundles [ImageGen artwork](src/assets/ARTWORK.md), [music](src/assets/jackpot/) and [control sounds](src/assets/controls/) locally. The reel motor and visual effects run in real time.

## Deploy to juicerush.fabulari.dk

Use the [JuiceRush repository](https://github.com/MathiasBryggerHansen/JuiceRush.git) as `origin`. The Windows deployment script needs Git, Node.js, npm, tar and OpenSSH. Run `npm ci` in a fresh checkout. To test and package locally without publishing, run `.\scripts\deploy-juicerush.ps1 -CheckOnly`.

For the first deployment, add a DNS **CNAME** named `juicerush` pointing to `fabulari.dk.` in the `fabulari.dk` zone. Use the same SSH account as Fabulari and verify the host key before deploying. Save the SSH destination once per checkout, replacing `user@host` with that account and server.

```powershell
git config --local juicerush.server user@host
.\scripts\deploy-juicerush.ps1 -Setup
```

`-Setup` needs permission to create `/var/www/juicerush` and update `/etc/caddy/Caddyfile`. It backs up the existing configuration, validates the additional site and reloads Caddy. Caddy handles HTTPS. If DNS is still pending on first install, check `https://juicerush.fabulari.dk/revision.txt` against `git rev-parse HEAD` after the record resolves.

For later updates, review and commit your changes on `main` and run the deployment script.

```powershell
.\scripts\deploy-juicerush.ps1
```

The script tests and builds locally, uploads the static game over SSH and pushes the commit to **public** GitHub `main`. The server verifies the archive, switches `current` to the new release and checks the public HTML and JavaScript. A failed check restores the previous release. The GitHub push remains in place. Routine deployments leave the Caddy configuration and Fabulari service alone.

## Play locally

Use Node.js 22.13+ or 24, npm and a browser with WebGL enabled.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. The browser stores one run per origin under `juice-rush.v1`. Returning to the same host and port restores the run. The circular arrow in the top right restarts after confirmation and preserves the sound preference.

Every new run starts with **three spins on the house**. Keep the winnings and spend no coins on tickets. These spins count toward the first level. Pump, tasks, challenges and Overflow unlock on spin four. Reloading resumes the countdown. Existing runs continue where they left off.

**Guide on/off** in the footer toggles contextual hints without changing the rules. Hints start enabled for first-time players. The browser remembers the setting and lessons separately from the run. Use **How to play → Restart in-game guide** to replay the hints without losing progress.

Open **How to play** in the footer for an interactive spin and nine linked topics. Select **Active tasks** above the task cards to try the Kiwi example. Change how many lines pass through one Kiwi to compare collection and task progress. Examples use your current level prices and leave your run untouched. To link directly to the task explanation, append `#rules/tasks` to the game URL.

## Coins and juice

- Start with **400 coins on Normal** or **260 on Hard**. Select three of five lines. A fourth replaces the oldest. Regular spins have a fixed bet. Base tickets cost **11, 13, 17, 21, 26, 32, 40, 50, 63 and 78** coins for Levels 1–10. Fruit cards add half a coin per live crossing. The game halves the original ticket including surcharges and Free Ride discounts, then rounds up once to whole coins.
- Before each regular or free spin, one of the five lines turns green at random. Choose any three. Include the **Juice Line** to harvest each visible fruit on it for 1 juice plus its tier and 1 per basket extra when you press **Spin** or **Space**. After rolling, its matches pay their full coin value in matching juice. Skip it to play three coin lines. Locks, Pump, challenges and reloading keep the same designation.
- Only coin lines build combos, trigger offers, advance Match tasks and pay coins. The combo also multiplies juice wins. A three-Blueberry match starts at 500 coins or 500 Blueberry juice. Each real matching fruit adds 5% per tier to the streak, before special powers. **Last Win** opens the receipt. Skip or Space finishes the animation.
- When Royal Fortune boosts the top win, its animation follows the contributing Blueberry’s effective tier. Ripple (1–2), Ascent (3–4) and Coronation (5) last two, four and eight beats respectively. If Zest Rush also triggers, Lemon leads for one beat before the two effects blend. Other payouts keep their shorter highlights.
- **Reel map** shows all 105 positions. **Lock** keeps a wheel in place for one spin. Normally it must move on the next spin. Tap a fruit to inspect its price and powers. Each physical symbol remembers its own tier offscreen.
- **Pump** buys the highest affordable tier per visible fruit type on one reel. Tap Pump under a reel to see the cost striped on each tank bar. Tap the same button again to confirm, choose another reel to compare, or cancel with ×, Escape or a tap away. Each fruit costs juice plus a fixed fee for its destination tier. On Normal, Tiers 1–5 cost **5, 20, 80, 320 or 1,280 coins** at every level. Hard charges **25, 75, 225, 675 or 2,025 coins**. Jumping straight to Tier 4 on Normal costs 320 coins and 675 juice before discounts. The Orange task boost discounts the juice only. Pump once per turn, including on consecutive turns. The game reserves the quoted coins and accepted juice stake.
- When a ticket costs too much, try **Swap lines**. If no selection works, each of three **Juice Press** lives buys three base tickets plus 18 coins before modifiers. With no lives left, running out of tickets ends the run with **Game Over**. Restart requires confirmation.

## Tasks and boosts

Both types of Collect task count all three selected lines, including fruit in Grape baskets before the reels move. A goal marked “in one spin” counts each selected crossing once, before boosts and other bonus juice. Other Collect goals include those bonuses and carry progress across regular spins. Match settles when the reels stop. Replacements start counting next turn. Each task also pays 5 coins plus 1 per completed level.

New task targets reflect the reel strips at level entry, including upgrades and basket contents. Cherry Match counts distinct Cherries in paid streaks each spin, including wilds. Blueberry Match counts winning spins with a Blueberry streak or a paid streak next to a live Blueberry.

On Normal, new tasks get easier if you fall behind. Level 1 checks for one, two and three completed tasks after spins 7, 11 and 15. Levels 2–10 use spins 10, 14 and 18. Each task behind pace reduces new juice targets by 20% or other targets by one. A winning streak still needs at least three fruit. Active tasks keep their goals. Once you catch up, new tasks use the usual targets again.

The opening Cherry task and around one in five replacements are **Legendary**. Look for the gold bolt. Choose any three paylines and change them between spins. Legendary tasks have a higher target or a shorter deadline and grant a power starting on the next regular spin. The banner shows each effect and its remaining spins. Different powers combine. Repeating one extends it. Challenge and upgrade spins pause the countdown.

| Fruit | Legendary power | Regular spins |
| --- | --- | ---: |
| Lemon | Triple zigzag wins | 2 |
| Orange | 50% off Pump | 2 |
| Grape | Triple regular collection | 2 |
| Cherry | All live Cherries can copy every other fruit | 2 |
| Kiwi | Lock the same reel on consecutive spins | 3 |
| Blueberry | Triple match wins | 1 |

## Levels

Each level lasts **20 regular spins**. Reach both goals by the last spin to advance. The first three free spins count toward the opening level. From Level 2, new Normal Collect tasks require 20% less juice (rounded) or one fewer fruit in a single spin (minimum one). Score and task counts reset between levels. An older save in the middle of a level can finish that level without the new goals.

Each new level adds 100 coins to the starting allowance. **Normal** starts at 400 and carries over 10% of your balance, capped at six base tickets for the next level. **Hard** starts at 260 and carries over 20%, capped at ten base tickets. Carryover rounds up to whole coins. Choosing a level card adds that carryover to the new allowance and invests the remaining coins in the reel upgrade. Hard rolls saved before the change keep their original balance through that transition.

The free upgrade spin includes the projected investment. Investing 500 coins guarantees at least Rare and 5,000 guarantees at least Epic. Investing 1,500, 15,000 and 30,000 each lowers the Legendary target by one fruit. These five boosts apply to this roll only. Skip the coin animation or enable reduced motion to go straight to the odds and coin breakdown.

For example, finishing Level 5 with 30,012 coins on Normal invests 29,820 and carries 192 into Level 6. With the allowance of 900 you start with 1,092 coins. On Hard you invest 29,692 and carry 320, starting with 760 + 320 = 1,080. Both earn four coin boosts.

| Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Normal score | 150 | 200 | 325 | 500 | 800 | 1,250 | 1,900 | 2,800 | 4,200 | 6,500 |
| Normal tasks | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 | 3 |
| Hard score | 450 | 929 | 1,755 | 3,413 | 6,338 | 10,725 | 17,550 | 31,200 | 54,600 | 97,500 |
| Hard tasks | 4 | 5 | 5 | 5 | 5 | 6 | 6 | 6 | 6 | 6 |

Each coin paid by a direct match on a paid regular spin earns one point. Winning an optional challenge also adds the profit on the coin stake. Normal caps this score bonus at 25% of the level target per win, rounded down. Hard credits all profit. Both modes pay the full prize. Spending coins leaves score intact. Free spins, Overflow, challenge matches, task coins and refunds give no score.

After clearing Levels 1–9, resolve any pending challenge and play a free upgrade spin. Scoring 2×, 4×, 8× and 16× the target lowers the collection thresholds by one per milestone, down to a minimum of one for Rare. Tap Level to see progress and the target fruit. The odds include the selected lines, locked fruit, baskets and Magnet. Choose one of three upgrades and install it on an empty reel, or replace any upgrade once all seven reels are full. Then choose a level card. Clearing Level 10 wins the run.

The [nine environments](src/assets/ARTWORK.md#level-environments) progress from palms, waterfalls and volcanic shores to floating islands and fractured skies. From Level 5, the scenery glitches on the beat. The distortion swells and recedes over four bars. Loud passages produce more slices and push them farther across the sky, even between beats. Only the music drives this response. Beyond Level 9 the last four scenes cycle with new colors and increasing distortion. The system reduced-motion setting disables drifting particles, animated glitches and sweeping light.

## Completion bonuses

Tasks pay juice for the requested fruit. Both **Collect** types use 10% of your typical win and **Match** uses 30%, subject to a minimum and a cap. The main prize stays fixed once the task appears, even on a level change or reload.

Your typical win is the median of the previous ten paid spins, including zeroes. Each spin contributes its coin winnings and Kiwi juice income before ticket costs. Task prizes, bonus drops, free spins and challenge spins are excluded. All replacements on a turn use the same history from before that spin, so early task reveals give nothing away.

Each task has a minimum based on its fruit, type and goal. The minimum grows by **12.5% of the original amount per level**. Until ten paid spins are recorded, including after loading an older save without history, new tasks pay that minimum. After that, the percentage payout stays between the minimum and 1.5 times that minimum. Four-in-a-row tasks have a 50% higher minimum than three-in-a-row tasks. Prize cards apply once to the result, rounded to whole juice. Bonus drops still follow the current level and drop cards.

At Level 1, each bonus tank gets 5 juice per copy of its fruit on a reel. For example, using six Grapes pays at least 32 Grape plus 10 Cherry if Cherry is lowest, or 5 Blueberry if Blueberry is lowest.

| Fruit | Other tanks helped by this task | Level 1 bonus when this tank receives juice |
| --- | ---: | ---: |
| Lemon | 1 | 20 |
| Orange or Grape | 1 | 15 |
| Cherry or Kiwi | 2 | 10 |
| Blueberry | 3 | 5 |

Legendary, Royal and Overflow wins use the same number of other tanks based on the staked fruit. Each marked tank gets a share of the stake plus a level-scaled amount described below.

The lowest other balances after payment get the bonus. Ties follow tank order. All tasks on the ticket use the same balances before prizes, so simultaneous bonuses can add up in the same tank. Changing lines or pumping can change the preview. Expired tasks, declined offers and missed challenges give no bonus. Last Win shows the credited juice.

## Fruit powers

Select **Paytable → Powers** to try five tiers and different examples, or open a fruit’s inspector and choose **See examples**. The demonstrations use a separate board and spend no juice. See **Payouts** for base wins and **Legendary** for challenge chances.

| Power | What it does |
| --- | --- |
| Lemon · Zest Rush | On either active zigzag, the strongest real Lemon in a winning streak multiplies that streak by 1.5×, 2×, 3×, 5× or 8×. Straight lines pay their ordinary value. |
| Orange · Orange Concentrate | The strongest live Orange in the eight surrounding spots increases Kiwi income and the bonus part of Zest and Royal Fortune by 10%, 20%, 30%, 40% or 50%. Oranges never stack. Cross Pollination extends their reach to all three rows on the same and adjacent reels. |
| Grape · Fruit Basket | The Juice Line through a basket collects 1 Grape juice plus 1 per tier and 1 of each extra fruit. Tiers 1–5 add Lemon, Orange, Cherry, Kiwi and Blueberry in order. All contents count toward both types of Collect task. Legendary, Royal and Overflow challenges count them on locked or landed wheels. Only the Grape counts for cost and matches. |
| Cherry · Wild Cherry | Tiers 1 through 5 unlock Lemon, Orange, Grape, Kiwi and Blueberry in order. At least one real fruit must anchor a win. The highest combined direct payout wins on each line with no overlapping streaks. A substitute contributes no tiers. Costs and collections count the real symbol. |
| Kiwi · Kiwi Flavor | On Spin, each upgraded Kiwi on a locked wheel generates 1, 2, 4, 8 or 16 juice per live neighbor in that neighbor’s own tank. Preview with Lock. No match or selected line is needed. |
| Blueberry · Royal Fortune | Each non-Blueberry streak uses the strongest neighboring Blueberry multiplier of 1.25×, 1.5×, 2×, 3× or 6×. A Blueberry can be off the selected lines and boost several streaks. |

Neighbors include horizontal, vertical and diagonal positions within the visible board. Each Kiwi pays independently, even when two Kiwis share a neighbor. Locking, unlocking and previewing spend nothing. Pump and stake quotes use the juice already banked. Flavor enters the totals once and stays safe from the current spin’s Overflow.

A Tier 5 Orange turns ×3 Zest into ×4 because it boosts the +2 bonus by half. A locked Tier 4 Kiwi beside it pays 12 juice per neighbor. Kiwi checks the board before the spin, rounds its total once and spreads whole juice across live neighbors in board order. The lock preview shows each share. Lemon and Blueberry check the landed board. Supercharger doubles the bonus, including Concentrate. The Orange level card raises the rate to 15% per tier.

Each streak uses the highest Royal Fortune multiplier after reel and card effects. Two ×6 Blueberries still give ×6. Multiply this by Zest and the line combo, round, then apply any all-held fee. For example, two fresh Lemons and one Tier 5 Lemon on a zigzag beside a Tier 5 Blueberry yield 12 × 1.25 × 8 × 6 = 720 coins before any combo or fee.

The six illustrated power labels appear at the contributing fruit. Basket and Flavor each show one total per spin. All contributing baskets launch their fruit together, and each Kiwi pours its own juice at the same time as the others. On challenges, the basket animation waits until every contributing basket is visible. The meters still update as each wheel lands. Wild Cherries briefly show the fruit they copy. Use Skip to settle the sequence immediately. Reduced motion suppresses these effects. See [the artwork notes](src/assets/ARTWORK.md#fruit-power-lettering) for the ImageGen prompt.

## Legendary Challenges

The gold **Legendary** percentage shows the next regular spin’s trigger chance. Find it under Juice Tanks in landscape or below Spin in portrait. Select it for details. Each tank’s star shows the rate for a paid three-fruit match if no tank overflows. Tap a tank to compare match lengths and juice levels. Pump previews how the projected board changes the odds.

The calculator counts the possible physical reel stops, advancing all three lines together. It uses the same scoring rules as a spin, including Wild Cherries, and held wins. It accounts for Overflow priority and the juice needed for a stake. A trigger still requires playable targets to become an offer and can upgrade to Royal. The calculation runs in a worker and leaves the saved game and random sequence untouched.

With starting balances and three straight lines, an ordinary spin offers a Legendary Challenge about once in 30 spins. The game checks each fruit’s longest paid match once, starting with the longest match. Seven in a row guarantees a check at 100%. See **Paytable → Legendary** for the odds at your current balances.

Upgraded Grape baskets can make the usual goals guaranteed with locks. If none of the five partner fruits gives a suitable challenge, the game considers up to 21 crossings per fruit and picks the playable pair with the best chance on your current lines before locks. The starting chance can be below 6%. Try other lines and locks to improve it. The best setup must still have a 20–96% win chance. This also applies to Overflow.

Overflow gets first priority. If no tank overflows, each matching fruit adds its own pre-spin Overflow rate to its base chance, up to 100%. For example, three Oranges have a 4% base chance. At 500 Orange juice in Level 1, the 12% Overflow rate raises that chance to 16% if Overflow misses. Level cards that change the thresholds affect both checks. The ticket and winnings from this spin do not change the rate. Only one challenge can appear per spin.

A paid match can light up the cabinet orange. The match is already paid. Accept or decline the offer. Legendary risks 80% of the matching juice and 50% of your coins at Level 1, rising by five percentage points per level to 95%. Royal risks 50% of both. The game rounds stakes down and quotes the coin amount when the offer appears. Press **Gamble** to commit.

A win returns the juice payout and coins equal to the coin stake multiplied by the average of 1 and the juice multiplier, rounded to the nearest coin. Legendary also awards one tier and Royal awards three, starting with the strongest matching fruit with room to grow. A miss costs the stakes and one tier on the strongest matching fruit, even offscreen, if any is upgraded. Overflow risks 50% of coins on Normal and the Legendary coin percentage on Hard. The same loss rule applies, with no tier or score prize.

Land both targets in one spin. Choose three paylines and any available locks before committing. Locked fruit already counts. An orange glow marks qualifying fruit as you lock each wheel and as the other wheels stop. Each payline through a fruit counts it once, so a ×3 crossing adds three. The fruit can be anywhere along those lines. The displayed odds update with the selection. Hover or focus a lock or a new line to preview its effect.

A win returns the displayed amount including the stake. A miss loses the stake. Normal matches still pay, regular tasks pause and this roll cannot unlock another gamble. The game prices the return using the best playable odds at the time of the offer. Changing lines and locks updates your chances while keeping that quote. After card effects the multiplier rounds up to one decimal place.

| Challenge | Base return before cards | Minimum | Bonus juice per marked tank |
| --- | --- | --- | --- |
| Overflow | ×1.2–3 | ×1.2 | 2% of stake + 3 × receiving fruit price |
| Legendary | ×2–6 plus ×0.5 per matching tier | ×2 | 25% of stake + 10 × price |
| Royal | ×8 plus ×1 per matching tier | ×8 | 50% of stake + 20 × price |

The receiving fruit price is the level number plus one per matching fruit card. Any paid Blueberry win can unlock Royal when the hardest available goal has a best chance below 45%.

## Legendary Overflow

On Normal, multiply the base thresholds below by your level before card effects. The first warning starts at 200 juice in Level 1, 400 in Level 2 and 600 in Level 3. Hard keeps the same base thresholds throughout.

The warning above the reels shows the chance of a forced challenge on your next ordinary spin. Tap it to see each tank’s effective chance, stake and Legendary boost. Choose **Pump** and hover or focus a wheel button to see whether upgrading would lower your risk.

| Pre-spin juice | Check per tank |
| --- | --- |
| Below 200 | 0% |
| 200–499 | 4% |
| 500–999 | 12% |
| 1,000–1,999 | 28% |
| 2,000–4,999 | 60% |
| 5,000 or more | 100% |

The game checks tanks from fullest to least full, resolving at most one Overflow. For example, 60% and 28% combine to 71.2%. The second tank has an 11.2% chance because the first must pass safely. Overflow takes priority over an optional offer.

The excess over the affected tank’s starting balance goes into the stake. With 2,400 Blueberry, 2,372 is staked and 28 stays safe. New winnings stay safe too. Pressure Valve halves the risk for visible fruit on its reel and preserves the full bonus. On the next spin, pick lines and locks to land both targets. No extra ticket, upgrades, stake changes or declines are available during this challenge. A miss forfeits the stake. A win returns the displayed amount including the stake. Both types of Legendary spins pause tasks and cannot trigger another challenge.

## Music

The mechanical controls use eight short mono effects created with the [ElevenLabs Sound Effects API](https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert). Web Audio plays the bundled clips through the same mute switch as the music, with slight variations in pitch and volume. The game needs no API key.

The 5.2-second opening plays five pulses with bubbles across the cabinet on first visit and restart. While **Get ready…** is showing, you can pick lines and locks. Spin unlocks when the last pulse settles. Pump stays locked until the three free spins are complete. Refreshing the page resumes the saved game as soon as the board is ready. Reduced motion also skips the opening animation and the wait.

Music starts automatically with the game. Refreshing the browser skips the opening melody and spoken title. The waiting or Legendary loop picks up where it left off if the tab saved its position. If your browser blocks autoplay, the speaker shows sound off until your first tap, click or keypress starts the music. If you muted the game on a previous visit, it stays muted until you turn sound back on with the speaker.

The largest net match leads the celebration, whether it pays coins or juice. Ties follow receipt order. The lead lights up as soon as three matching fruit are visible and grows with each new match. A Juice Line lead adds green bubbles, rising water sounds and a juice counter, then pours into the matching tank. A coin lead gets Star Token or, for a combo or four or more matching symbols, Starburst. Each smaller win gets about two beats. On bonus tracks the game looks for a strong nearby drum accent so the short bass hit, fruit glow and highlighted line land together. Without an accent it keeps the original beat. The rest of the board dims for each award.

On a regular spin, Kiwi Flavor starts at locked fruit before collection. Fruit Basket opens during collection. Both use three beats at the waiting tempo. Lead wins use the existing bonus phrase for Wild Cherry, Orange Concentrate, Zest Rush and Royal Fortune. Their animations share the five display masks, keep the reels visible and resolve before the next payout. Challenge spins keep their own victory sequence.

Every match previews its powers as the relevant reels settle, including a Blueberry or Orange landing after the streak. On smaller payouts, Zest sends one bolt, Royal Fortune links the blueberry to the matched fruit, Concentrate feeds the boosted fruit, and Wild Cherries briefly show their copies. Juice Line wins release green bubbles. These effects can combine within the same beat without another full celebration. Reduced motion keeps the payouts and suppresses these movements.

The regular bonus cue plays once and resolves into the waiting music. Remaining awards follow the new tempo. A challenge victory can repeat a bar to cover longer celebrations. Skip clears the celebration and fades the music back to the waiting loop.

The game reads a precomputed cue sheet in `src/audio/cues.json`. Before development or a build, npm checks the MP3 files in `src/assets/jackpot` against their saved content hashes. New or replaced recordings are measured offline with Python, NumPy and FFmpeg. Run `npm run audio:timing` to refresh it separately. Commit the updated cue sheet with the audio.

Each cue uses a steady BPM estimate. Check flagged estimates by ear, especially half-time rhythms and pickups. For bonus cues, `firstBeat` is the first downbeat in seconds and `handoff` counts beats from there to the return of the backing track. The bonus cue also stores `accents` as pairs of time in seconds and relative strength. For whole-bar loops, `beats` is the length of the loop. Corrections persist while the file is unchanged. For new edits, check the landing offsets in `src/audio/music.ts` and the challenge splice markers in `src/audio/timing.ts`.

The title highlights follow the spoken words in [juicerush.wav](src/assets/juicerush.wav) at the original playback speed. The music dips under the voice. The speaker button controls the voice, music and effects.

Levels 1–2 use the original *Jackpot 80s*. Levels 3–4, 5–6 and 7–8 use tracks 2, 3 and 4 respectively. Level 9 and all later levels use track 5, even when the scenery cycles. Choosing a card at a music change blends into the new loop. Reloading a run selects its current arrangement.

The game loads nine excerpts from the current recording. The opening percussion, challenge roll and victory music follow the level along with the other six cues. The second regular spin build leads directly into the eight-bar waiting loop. Both builds land on the final reel.

Times below are seconds into the original *Jackpot 80s.mp3* for levels 1–2.

| Clip | Source range | Trigger |
| --- | --- | --- |
| start | 0–16.205 | Opening or restart, through the brass melody and its resolution |
| rhythm | 78.474–82.480 | Percussion isolated from the track for spins during the opening |
| waiting | 128.946–143.329 | Quiet loop between actions, after a miss or when declining an offer |
| spin / rise | 19.877–23.907 / 125.335–129.335 | Alternating builds on regular spins after the opening |
| bonus | 232.899–239.880 | Regular multi-win or a paid match of at least four |
| legendary | 53.118–82.088 | Loop during a Legendary offer, challenge planning or Overflow |
| drums | 174.636–179.600 | Legendary or Overflow spin |
| victory | 179.243–186.407 | Successful challenge reveal |

Spin music starts with the wheels. Regular spins take 3.6 seconds from reel launch to final landing. Locks redistribute the stops across the moving wheels. With every wheel locked, the game goes straight to the reveal. Ticket collection and task payouts have their own timing.

Legendary, Royal and Overflow spins normally take 4.6 seconds. All wheels launch as quickly as on a regular spin. The wheels brake more gradually as the targets get closer. The cabinet lights, challenge border and sky glow pulse on the drum beat. Each beat sends a wave of light out from the cabinet, catching stars and particles as it passes. On Ember Coast it lights the volcano and its plume. The wave reaches farther during the extra bar and victory music. The scenery keeps moving at its usual pace.

If the last moving wheel can still decide the challenge and you need just one fruit or one of each target, the drum roll adds one bar, bringing the spin to 6.35–6.42 seconds depending on the recording. The motor winds down, the blur clears and three clicks mark the final fruit crossings. Only locked and already revealed fruit count toward this decision. A close miss and a close win get the same treatment. Reduced motion keeps the regular spin timing and steady lights.

Starting a spin or pumping juice fades the opening melody out over two seconds. A spin started during the opening uses a percussion track. Later spins use full-band builds. Each cue starts at the offset that puts its downbeat on the final landing. Skip fades the build and lets the opening fade finish.

In the full Pump animation, tier upgrades land on the beat of the rise cue. The final upgrade starts the bonus melody. The fruit pulse with its accents and return to the reel as the glass drains, finishing when the waiting loop takes over.

On a Legendary win, the drum roll and victory music overlap on the same recorded downbeat. The lights accent every other beat, with alternating bulbs answering on the offbeats. After two bars, the reels highlight any additional winning lines while the cabinet keeps pulsing. Track 1 blends into the waiting loop during the final bar. Tracks 2–5 play at least four full bars and overlap the next chord with the matching A minor chord in the waiting loop.

| Levels | Victory downbeat in source | Four bars | Extended spin |
| --- | ---: | ---: | ---: |
| 1–2 | 179.243 s | 7.164 s | 6.391 s |
| 3–4 | 191.550 s | 7.254 s | 6.414 s |
| 5–6 | 176.457 s | 7.255 s | 6.414 s |
| 7–8 | 176.056 s | 7.286 s | 6.422 s |
| 9+ | 184.550 s | 6.988 s | 6.347 s |

Edit the mix in `src/audio/music.ts`. To regenerate the three added cues per recording, run `python scripts/cut-jackpot.py "<source folder>"` with NumPy, SciPy, FFmpeg and the full recordings named `Jackpot 80s 2.mp3` through `Jackpot 80s 5.mp3`. The script isolates percussion for opening spins and preserves the original tempo and final fill.

## Source map

| Location | Responsibility |
| --- | --- |
| `src/engine/game.ts` | Seeded Mulberry32 stream, independent persistent strips, actions, economy, streaks and tasks |
| `src/engine/levels.ts` | Starting rules, 20-spin interval, seeded card choices and cumulative modifiers |
| `src/engine/modules.ts` | Reel upgrades, score thresholds and exact upgrade odds |
| `src/engine/legendary.ts` | Unlock chances by match length, two-fruit targets, joint probabilities and stake multipliers |
| `src/engine/save.ts` | JSON round trips and validation with no browser dependencies |
| `src/assets/` | Landscape and portrait scenes, transparent marquee, base and upgraded fruit sheets and prompts |
| `src/render/` | Sprite sheet loading, PixiJS v8 WebGL stage, GSAP reels and cascades |
| `src/fx/` | GLSL filters, animated upgrade highlights, pooled particles, juice arcs, camera shake, hit-stop and popups |
| `src/audio/` | Event-driven music, reel synthesis, effects, stereo reflections and compressor |
| `src/ui/` | HTML controls, responsive styling, HUD, inspector and dialogs |
| `src/main.ts` | Input, storage and coordination between the engine and presentation |

The engine accepts a numeric seed and never reads the clock, DOM or renderer. A new run opens on a fixed arrangement with a seeded shuffle behind each wheel. A spin saves its complete outcome before the animation starts, so refreshing or skipping never rerolls the result. Juicing also saves the new balances and upgrade before the animation starts. Both locks and spent juice survive a reload. Version 1 purchases migrate to all matching strip positions, and simultaneous legacy holds are ordered from left to right. Version 2 saves return unfinished fills to their tanks once, including hidden fruit. Version 4 halves balances, pending stakes, receipts, active task prizes and lifetime juice totals once, rounding up. The last spin breakdown keeps its original values. Pre-coin saves receive a starting wallet and ×1 bet. Retired Drain passives are cleared.

## Balance

Run `node tests/upgrade-economy.mjs 1024 3001` for a seeded comparison of progression, Juice Press use and coin exhaustion across both modes. In the Hard planner comparison, seeds 3001–4024 cleared all ten levels in 187 runs under the previous rules and 192 runs with coin boosts. Runs using Juice Press rose from 126 to 188. No run in either group ended from running out of coins. These results depend on the simulated strategy.

Run `node tests/run-balance.mjs 1024 live ranked` and `node tests/run-balance.mjs 1024 hard ranked` for ten-level strategic runs. At launch the player cleared 700/1,024 Normal runs and 492/1,024 Hard runs. Both simulations check the match ledger against the engine score and stop at the first missed target.

Run `node tests/orange-study.mjs 100` to compare fixed boards with no Concentrate and three bonus rates. Add rates after the seed count, for example `node tests/orange-study.mjs 180 0 10 15 20`, to also compare ten-level runs with random and planned decisions.

Edit `RULES` at the top of `src/engine/levels.ts`. Arrays follow Lemon, Orange, Grape, Cherry, Kiwi, Blueberry order.

| Setting | Default and meaning |
| --- | --- |
| `strip` | 4, 3, 3, 2, 2, 1 symbols per wheel. Keep at least one of each for the opening layout. |
| `start` / `cost` | 45, 43, 38, 40, 33, 28 starting balances. The price index begins at 1 per fruit. |
| `base` / `streak` | 12, 21, 36, 50, 70, 100 base awards. Lengths 3–7 multiply by 1, 3, 8, 24 and 80. |
| `extraLine` / `fee` | +0.5× per additional distinct paying line. Entirely held streaks pay a 25% fee rounded up. |
| `firstTier` / `tierGrowth` | Juice costs 25, then 75, 225 and so on. A jump costs only the final tier’s price. |
| `press` | 18 extra coins on top of three base tickets. |
| `pressLives` | 3 refills per run, activated manually. |
| `taskPercent` / `matchPercent` / `taskGrowth` | Collect uses 10% of the median and Match uses 30%, capped at 1.5 times the minimum. Minimum prizes and bonus drops gain 0.125 of their starting value each level. |
| `bonusTypes` / `taskBonus` | 1, 1, 1, 2, 2, 3 other tanks by primary fruit. Task bonuses start at 20, 15, 15, 10, 10, 5 by receiving fruit. |
| `zest`, `concentrate`, `flavor`, `royal` | Upgrade coefficients used by the engine and the in-game effect descriptions. |

Consecutive runs can start anywhere. A fully locked streak already visible on the previous board pays nothing, even on a newly selected line or a shorter section of the streak. The match needs a freshly rolled fruit to pay again, even after a tier upgrade or a new Wild Cherry ability. Currency amounts saturate at JavaScript's maximum safe integer. The opening tasks award 28 Cherry, 24 Lemon and 70 Grape. Tune level growth with `RULES.taskGrowth` in `src/engine/levels.ts`.

See the [half-price spin study](spin-cost-study.md) for a comparison of ticket spending, Juice Press use and level clears on Normal and Hard.

### Reel upgrade comparison

The original upgrade, payout, strategy, Orange, run and pressure experiments use the pre-balance engine from Git through [historical.mjs](tests/historical.mjs). Run these experiments in a checkout with the full Git history. The task completion study and `npm run balance` use the current game.

Run `node tests/upgrade-study.mjs 12` to play twelve openings, then replay each survivor’s second level with each upgrade and a control. The script always uses reel four, targets Blueberry where applicable, plays the top and two zigzag lines, pumps, occasionally locks and sells, declines optional challenges and plays forced ones. It reports level clears and median changes in coins, juice, tasks and tiers. Effects that require other decisions or high tank pressure may go unused.

### Task completion study

Run `node tests/task-balance.mjs 128 4000` to compare seeds 4001 through 4128 over up to ten levels. The control player ignores tasks when planning tickets and still receives prizes. The study counts completed and expired tasks. Unfinished tasks at the end of a run are excluded. The study uses the label shown before the spin, so a standard task that earns a Taskmaster power still counts as standard.

### Task balance study (pre-coin economy)

The numbers below describe the previous juice-only rules. Rerunning the study uses current game logic.

Run `node tests/task-study.mjs 300 10` to replay 6,600 runs across ten levels. The Smart and Careful players each play seeds 1–300 for nine percentage pairs and two controls. Both take the first random card offered and resolve challenges. A single number such as `0.125` reproduces the previous linear growth and repricing. A pair such as `20/60` freezes main prizes when issued, with `0/0` testing the level minimum alone.

For each completed task where the typical win was at least 1,000, the study divides its main prize by the typical win at the start of the completion turn. The table shows median ratios at Level 10. They can differ from the advertised percentages because prizes stay fixed while scores change, and prize cards can raise or lower the payout. Clear rates use all starting seeds. Each cell lists Smart then Careful.

| Prize rules | Collect (both types) | Match | Cleared Level 10 |
| --- | ---: | ---: | ---: |
| Previous linear | 1.3% / 1.8% | 4.0% / 4.4% | 68.7% / 43.0% |
| Frozen minimum | 1.4% / 2.0% | 3.9% / 5.5% | 70.0% / 38.3% |
| 15% and 50% | 15.0% / 17.3% | 48.0% / 53.8% | 68.3% / 39.0% |
| **20% and 60%** | **21.9% / 22.3%** | **60.0% / 60.0%** | **68.3% / 39.0%** |
| 25% and 75% | 24.9% / 28.8% | 72.6% / 73.1% | 69.3% / 36.7% |

The middle pair kept both players inside the desired 15–25% and 50–75% ranges. At Level 10, Overflow occurred on 85.0% and 75.4% of paid spins, compared with 86.0% and 73.6% under the previous rules. These are estimates for the automated strategies. Human play and card choices can change the results.

### Reproduce the difficulty check

Run `npm run balance -- 100 --compare` to play the same 100 starting seeds with four strategies under fixed Level 1 rules. Omit `--compare` for the smart player alone. Use `--spins=500` to raise the default cap of 100 regular spins. Challenge spins are resolved separately and never advance the regular spin counter.

| Strategy | Regular spins | Challenges |
| --- | --- | --- |
| Smart (default) | Scores every three-line ticket and legal lock combination for reserves, task progress, Kiwi income and likely matches. | Searches the displayed odds and accepts the quoted stake or declines. |
| `--careful` | Same budgeting and task planning, but only locks for guaranteed Kiwi income and skips match prediction. | Same as smart. |
| `--random` | Picks affordable lines and random holds. Pumps a single locked wheel when possible. | Tries greedy locks on each line set and risks the quoted stake on optional offers. |
| `--hoard` | Same random choices without upgrades. | Same greedy challenge plan without upgrades. |

The two planners in [tests/player.ts](tests/player.ts) keep about four typical tickets in reserve when pumping. They use the game's odds calculation to evaluate challenge lines and locks. They weigh the quoted juice and coin returns, the replacement cost of tiers at risk, and the remaining score gap. Ticket and Pump decisions also account for remaining tasks. Overflow always plays at its forced stake.

The match estimate uses visible fruit, wilds and base strip frequencies. It approximates overlapping streaks and does not predict the next stop. The controls reset their decision RNG per seed. Different choices can change subsequent game draws, so a shared starting seed does not guarantee identical boards throughout a run.

The survival table shows the share completing each milestone. Runs reaching the cap may continue much longer, so the mean and median are capped. Compare tasks per 100 regular spins and Press use when survival reaches the cap. The actions table counts Legendary offers per 100 regular spins, including declined offers and excluding Royal and Overflow. The challenge table includes only played offers. Selective players can improve their win rate by declining weaker offers.

## Rendering

The game targets 30 FPS at idle and 60 FPS during the intro, payline previews, spins, wins and juice transfers. The lamps, title reflection and sunset share the same elapsed time. The weather layer targets 30 FPS independently of the reels, including during Legendary events. Each environment has four [particle sprites](src/assets/ARTWORK.md#environment-particles) with matching gold variants. During Legendary offers the lighting targets 60 FPS, amber light sweeps along the cabinet and the particles turn gold. They pulse with the victory music and fade back to their usual colors.

In portrait, the cabinet fits the visible browser area and safe insets. The reel grid stays in place when an overflow warning replaces the logo or a challenge replaces the tasks. Short screens put balances beside the fruit. Taller screens give the logo its own row.

The WebGL stage starts at the display's pixel density, limiting extra pixels to a four-megapixel buffer on large displays. It measures idle and animation frame rates separately. A second below 80% of the target lowers resolution by up to 0.5×, with a floor of two-thirds of the starting resolution or 1× on standard displays. Six smooth seconds bring back one step of detail. Changing the backing buffer leaves the board and tap targets in place.

The shared WebGL 2 liquid renderer runs a fixed 60 Hz simulation for Spin, Pump, challenge rolls, reel upgrades and fruit powers. Ultra and High use different grid sizes and pressure iteration counts. Light follows the same motion profiles analytically on the GPU. Automatic quality responds to active frame times. Use `?liquid=ultra`, `?liquid=high` or `?liquid=light` to compare profiles. Machines without the required WebGL features keep the existing fallback artwork.

Hovering over SPIN raises the water once at both edges. Starting a spin keeps the crests raised through fruit collection and task payouts, then draws both tips into the vortex as the reels turn. Moving away without spinning lets the water fall. A GPU wave equation carries the crests inward for 0.4 seconds, tracking height and vertical velocity at 96 points per side at 120 Hz on Ultra, or 48 points per side at 60 Hz on High. The simulation then stops while the idle deck continues rendering at 30 FPS. Light, reduced motion and devices without floating-point render targets keep the idle waterline without a hover wave.

After building, run `npm run test:gpu` on a machine with hardware WebGL 2. The special effects test uses isolated browser saves, checks the GPU particle pass during each animation and compares the resulting save against the engine. Set `MOBILE=1` for the portrait viewport and `QUALITY=light` to force the Light profile. Run `node tests/liquid-benchmark.mjs` separately to measure Spin and Pump on an idle machine.

Upgraded fruit share one WebGL draw per visible upgrade sheet. Each fruit keeps its own motion, tint and strength. During a pour, the affected fruit temporarily uses its individual sprite filter.

## Verify

```sh
npx tsc --noEmit
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The Vitest suite in `src/engine/__tests__/` includes 500 deterministic spins. The browser command rebuilds and serves the production bundle on a temporary local port. It uses isolated Chromium storage, checks rendered pixels and interactions on desktop and phone layouts, and writes screenshots to the ignored `.artifacts/` folder. Runtime exceptions, failed requests and shader errors fail the check. No local browser profile or player save is needed.

The browser suite checks level changes, card persistence, prices and animated Overflow lighting in `tests/progression.mjs`. It checks the reel map, forecasts and six signature effects in `tests/powers.mjs`. It includes `tests/render.mjs`, which uses a simulated clock to check the idle frame cap, payline preview rate, return to idle and draw count with all 21 fruit upgraded. Run it separately after a build with `node tests/render.mjs`. Run `node tests/power-showcase.mjs` to record all six powers in one locked spin and check the payout. Set `MOBILE=1` for the portrait layout.
