# Juice Rush

A seven-wheel roguelike slot game. The six juices are the only currencies. The game bundles [ImageGen artwork](src/assets/ARTWORK.md) and [music](src/assets/jackpot/) locally and generates the visual effects and mechanical sounds at runtime.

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

Every new run starts with **three spins on the house**. Keep the winnings and spend no juice on tickets. Pump still spends juice. These spins count toward the first level, but tasks, challenges and Overflow start with spin four. Reloading resumes the countdown. Existing runs continue where they left off.

**Guide on/off** in the footer toggles contextual hints without changing the rules. Hints start enabled for first-time players. The browser remembers the setting and lessons separately from the run. Use **How to play → Restart in-game guide** to replay the hints without losing progress.

Open **How to play** in the footer for an interactive spin and nine linked topics. Select **Active tasks** above the task cards to try the Kiwi example. Change how many lines pass through one Kiwi to compare the cost with the progress earned. Examples use your current level prices and leave your run untouched. To link directly to the task explanation, append `#rules/tasks` to the game URL.

- Hover over a line to trace it, or tap to select and preview. Three lines must be active to spin. A fourth replaces the oldest selection. At Level 1 each live fruit costs 1 juice per selected line. Three lines cost 21 juice when all fruit are live. A dry crossing is free.
- **Reel map** in the footer shows all 105 fruit in strip order. The gold frame marks the three visible rows. Filter by Upgrades or Drained and tap a symbol for its tier and position. The strips wrap around. Each unlocked wheel chooses a random stop.
- Press **Lock** to hold a wheel for one spin. **Unlock** releases it. Spin with as many available wheels held as you like for the regular ticket price. Locking a wheel never previews or buys upgrades.
- Choose **Pump** or **Drain** at the bottom left to compare all seven wheels. The Lock buttons become action buttons. Press one to confirm, or cancel for free with the glowing button’s × or Escape. Neither action changes your locks. You can use each action once per turn, in either order. Reloading closes the preview and preserves spent actions until the next spin.
- Pump arrows show the destination tier (↑ ×5 means Tier 5). Orange numbers in parentheses show how much juice the Orange saves on each upgrade. The wheel preview includes that discount in the total savings and shows the Orange’s share separately. A shortfall shows how much more juice that fruit needs. Drain shows each fruit’s juice gain. Artwork changes only on confirmation. Hover or focus a wheel button to preview that wheel’s tank changes, ticket and task progress.
- **Pump** under a wheel buys the highest whole tier each tank can afford. You can upgrade with zero to three lines selected, even if another tank is short. Each tank reserves its own share of the selected lines, including revived crossings, or the chosen stake. One copy per colour upgrades per pour. Priority goes to the first dry copy from the top, then the topmost live copy. The remainder stays in the tank.
- Pay only for the destination tier. Jumping from Tier 1 to 4 costs 675 instead of 975 over three purchases. The preview and final reveal show the 300 saved. Unlocking keeps the upgrade. A wheel held through a spin must move on the following spin.
- Choose **Drain** and confirm under the wheel to empty every visible live fruit including duplicates, even if the current spin is unaffordable. You can pump the fruit back up and drain it again on a later turn. The game saves the returned juice and dried positions immediately without spending a spin.
- A gold number shows the fruit’s permanent tier. Tiers 1 through 5 have distinct artwork, with stronger lighting at higher tiers. Tap a fruit to inspect its price and powers. Each physical symbol retains its own tier even offscreen.
- Use **Spin** or **Space**. Use **Skip** or press **Space** again to finish an animation. **Last Win** opens the latest payout breakdown. **Paytable → Payouts** marks the most recent paid combinations.
- Each selected line counts a live fruit once. Overlapping lines show ×2 or ×3 on collection targets. **Collect** shows the total banked and the amount the next ticket adds. **Use** shows the last regular spin for that task and the next ticket separately. Stripes preview payment. Both tasks pay out before the reels move. **Match** tracks the best landed streak and pays after the reels stop. Each completed task is replaced immediately, even on its last eligible spin. Collect and Use refresh when the ticket counts toward the goal. Match refreshes when the reels settle. New tasks start counting on the next regular spin.
- Each run starts with **three Juice Press lives**. Tap the strawberries above **Active Tasks** to open **Paytable → Lives**. Each refill dries up one strawberry. Reloading preserves the count, including presses used in older saves.
- **Swap lines** finds an affordable selection for review. If all ten selections are unaffordable, **Juice Press** spends one life to refill low tanks without spending a spin. After a spin with a juiced wheel, the Press runs automatically if no ticket is affordable even with available Kiwi locks and no Legendary offer is pending. **Last Win** lists automatic refills separately.
- With no lives left, you can still spend your remaining juice and drain fruit. When no ticket is affordable even with available Kiwi locks and a Drain, **GAME OVER!** appears over the dimmed reels. **New run** pulses pink and asks for confirmation before resetting your progress and restoring all three lives. Reduced motion keeps the glow steady.

## Wheel tiers and task boosts

Drain installs the effects of every live fruit it dries. Repeated ingredients stack. The combined fruit tiers sacrificed **in that Drain** set the minimum wheel tier. Sacrifice 0, 2, 4, 7 or 10 tiers to reach wheel tiers 1 through 5. A wheel always keeps its highest tier, even when a later Drain replaces its effects with fresh fruit. Tap the badge above Lock to compare the current wheel to the next Drain. During Drain preview the gold badges show the proposed replacement. Pump and Lock leave wheel effects intact.

The first Cherry task and about one in four replacement tasks carry a gold bolt. Tap the bolt to inspect all six boosts. A completed special task grants its usual juice and a boost for the **following regular turn**, including preparation. Earn several together to combine them. Challenge rolls pause boosts. Decline a pending offer to use the Pump discount. The active task heading and Last Win show boosts.

| Fruit | Wheel bonus per copy per wheel tier | One-turn task boost |
| --- | --- | --- |
| Lemon | +10% to zigzag wins through this wheel | Triple zigzag wins |
| Orange | 5% off Pump here, including Oranges | 50% off Pump |
| Grape | +10% Collect progress here, including baskets | Double Collect progress |
| Cherry | +1 Wild tier to Cherries here, up to 5 | All live Cherries can copy every other fruit |
| Kiwi | Lock to earn 1 juice per live fruit here, in its own tank | Every lock earns 1 juice per live fruit |
| Blueberry | +5% to wins through this wheel | Double match wins |

Wheel win bonuses add across the streak, then task multipliers apply. Physical fruit tiers still determine challenge stakes and powers. Combined Pump discounts cap at 75%. Drain refunds use actual prices paid. Each spin rounds Collect progress for each fruit to the nearest whole number after wheel bonuses and Double Collect apply. Use and challenge targets count whole crossings.

## Levels

Level 1 starts under the palms with the original rules. Every **20 regular spins**, the base price rises by one juice per live crossing and you pick one of three random cards. Each card shows a permanent benefit, a permanent penalty and the cost of the next ticket on the selected lines. Fruit surcharges stack with the base increase. Opposite modifiers to the same power are excluded for the rest of the run.

Select the **Level** button to inspect current prices, spin progress and all active cards. At a level change you can inspect the machine, adjust lines or locks and return to the same three options. Reloading preserves the choice. Legendary, Royal and Overflow spins pause the count. Resolve any offer from the twentieth spin before choosing. Saves from before levels keep their existing run and begin a fresh Level 1 counter.

The [nine environments](src/assets/ARTWORK.md#level-environments) progress from palms, waterfalls and volcanic shores to floating islands and fractured skies. Beyond Level 9 the last four scenes cycle with new colors and increasing distortion. The system reduced-motion setting disables drifting particles, animated glitches and sweeping light.

## Completion bonuses

Every Collect, Use or Match task keeps its main reward. Each bonus tank gets 5 juice per copy of its fruit on a reel. For example, using six Grapes pays 32 Grape plus 10 Cherry if Cherry is lowest, or 5 Blueberry if Blueberry is lowest. Task drop cards modify each amount separately, rounded to the nearest whole juice.

| Fruit | Other tanks helped by this task | Bonus when this tank receives juice |
| --- | ---: | ---: |
| Lemon | 1 | 20 |
| Orange or Grape | 1 | 15 |
| Cherry or Kiwi | 2 | 10 |
| Blueberry | 3 | 5 |

Legendary, Royal and Overflow wins use the same number of other tanks based on the staked fruit. They pay 6 per marked tank in addition to the stake return.

The lowest other balances after payment get the bonus. Ties follow tank order. All tasks on the ticket use the same balances before prizes, so simultaneous bonuses can add up in the same tank. Changing lines, pumping or draining can change the preview. Expired tasks, declined offers and missed challenges give no bonus. Last Win shows the credited juice.

## Fruit powers

Select **Paytable → Powers** to try five tiers and different examples, or open a fruit’s inspector and choose **See examples**. The demonstrations use a separate board and spend no juice. See **Payouts** for base wins and **Legendary** for challenge chances.

| Power | What it does |
| --- | --- |
| Lemon · Zest Rush | On either active zigzag, the strongest real Lemon in a winning streak multiplies that streak by 1.5×, 2×, 3×, 18× or 65×. Straight lines pay their ordinary value. |
| Orange · Vitamin Boost | The strongest Orange visible before Pump discounts other fruit on that wheel by 15%, 30%, 45%, 60% or 75%. Round the final price to the nearest juice. |
| Grape · Fruit Basket | Each selected line through a basket collects one Grape plus one of each fruit inside. Tiers 1–5 add Lemon, Orange, Cherry, Kiwi and Blueberry in order. Collect tasks count the basket on payment. Legendary, Royal and Overflow challenges count it on locked or landed wheels. Only the Grape counts for cost, Use tasks and matches. |
| Cherry · Wild Cherry | Tiers 1 through 5 unlock Lemon, Orange, Grape, Kiwi and Blueberry in order. At least one real fruit must anchor a win. The highest combined direct payout wins on each line with no overlapping streaks. A substitute contributes no tiers. Costs and collections count the real symbol. |
| Kiwi · Kiwi Flavor | On Spin, each upgraded Kiwi on a locked wheel generates 1, 2, 4, 60 or 200 juice per live neighbor in that neighbor’s own tank. Preview with Lock. No match or selected line is needed. |
| Blueberry · Royal Fortune | After the reels stop, each upgraded Blueberry multiplies every neighboring non-Blueberry win by 1.25×, 1.5×, 2×, 6× or 20×. The Blueberry itself can be off the selected lines. |

Neighbors include horizontal, vertical and diagonal positions within the visible board. Each Kiwi pays independently, even when two Kiwis share a neighbor. Flavor can cover a shortfall on the current ticket. Locking, unlocking and previewing spend nothing. Pump and stake quotes use the juice already banked. Flavor enters the totals once and stays safe from the current spin’s Overflow.

A Blueberry counts once per streak. Two ×2 Blueberries give ×3 together. Multiply this by Zest and the line combo, round, then apply any all-held fee. For example, three Lemons on a zigzag with Tier 3 Zest and one adjacent Tier 3 Blueberry yield 12 × 3 × 2 = 72 juice before any combo or fee.

The six illustrated power labels appear at the contributing fruit. Basket and Flavor each show one total per spin. All contributing baskets launch their fruit together, and each Kiwi pours its own juice at the same time as the others. On challenges, the basket animation waits until every contributing basket is visible. The meters still update as each wheel lands. Wild Cherries briefly show the fruit they copy. Use Skip to settle the sequence immediately. Reduced motion suppresses these effects. See [the artwork notes](src/assets/ARTWORK.md#fruit-power-lettering) for the ImageGen prompt.

## Draining fruit

Fresh fruit pays one crossing. An upgraded fruit returns a percentage of the price paid for its current tier after Orange discounts, rounded down. The values below show full-price purchases per copy.

| Fruit | Fresh | Tier 1 | Tier 2 | Tier 3 | Tier 4 | Return on direct cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lemon | 1 | 10 | 30 | 90 | 270 | 40% |
| Orange | 1 | 11 | 33 | 99 | 297 | 44% |
| Grape | 1 | 12 | 36 | 108 | 324 | 48% |
| Cherry | 1 | 13 | 39 | 117 | 351 | 52% |
| Kiwi | 1 | 14 | 42 | 126 | 378 | 56% |
| Blueberry | 1 | 15 | 45 | 135 | 405 | 60% |

Dry copies sit at Tier 0 on their original strip positions. They cost nothing, break streaks, generate no Kiwi income and contribute nothing to tasks or Legendary collections. Pay the Tier 1 price to revive a copy, normally 25 juice. If draining leaves every copy of a colour dry across the entire game, the Juice Press spends an available life after the spin to cover any shortfall for one revival plus at most three crossings. All automatic refills on the same spin share one life. The player still chooses which copy to revive.

## Legendary Challenges

With starting balances and three straight lines, an ordinary spin offers a Legendary Challenge about once in 30 spins. The game checks each fruit’s longest paid match once, starting with the longest match. Seven in a row guarantees a check at 100%. See **Paytable → Legendary** for the odds at your current balances.

Overflow gets first priority. If no tank overflows, each matching fruit adds its own pre-spin Overflow rate to its base chance, up to 100%. For example, three Oranges have a 4% base chance. At 500 Orange juice under standard rules, the 12% Overflow rate raises that chance to 16% if Overflow misses. Level cards that change the thresholds affect both checks. The ticket and winnings from this spin do not change the rate. Only one challenge can appear per spin.

A paid match can light up the cabinet orange. The match is already paid. Choose **Stake 80%** to wager 80% of that fruit's tank, rounded down to whole juice, or **Decline** to keep playing. The stake replaces the next ticket. **Pump** preserves the quoted stake, and juice added by **Drain** after accepting stays safe. Press **Gamble** to place the bet.

Land both targets in one spin. Choose three paylines and any available locks before committing. Locked fruit already counts. An orange glow marks qualifying fruit as you lock each wheel and as the other wheels stop. Each payline through a fruit counts it once, so a ×3 crossing adds three. The fruit can be anywhere along those lines. The displayed odds update with the selection. Hover or focus a lock or a new line to preview its effect.

A win returns the displayed amount including the stake. A miss loses the stake. Normal matches still pay, regular tasks pause and this roll cannot unlock another gamble. The original winning match adds 0.25× per upgrade tier to the base return of 1.5×, 2× or 3×.

An upgraded Blueberry win can unlock a Royal challenge. When a target pair has a valid combination with a best chance below 45%, it offers the hardest such combination with a 5× base return plus 0.25× per matching tier. Declining is free. Forced Overflow uses the ordinary rules.

## Legendary Overflow

The warning above the reels shows the chance of a forced challenge on your next ordinary spin. Tap it to see each tank’s effective chance, stake and protected balance. Choose **Pump** and hover or focus a wheel button to see whether upgrading would lower your risk.

| Pre-spin juice | Check per tank |
| --- | --- |
| Below 200 | 0% |
| 200–499 | 4% |
| 500–999 | 12% |
| 1,000–1,999 | 28% |
| 2,000–4,999 | 60% |
| 5,000 or more | 100% |

The game checks tanks from fullest to least full, resolving at most one Overflow. For example, 60% and 28% combine to 71.2%. The second tank has an 11.2% chance because the first must pass safely. Overflow takes priority over an optional offer.

The ticket is paid first. The excess over the affected tank’s starting balance goes into the stake. With 2,400 Blueberry and a 3-juice Blueberry cost, 2,369 is staked and 28 stays safe. New winnings stay safe too. On the next spin, pick lines and locks to land both targets. No extra ticket, upgrades, stake changes or declines are available during this challenge. A miss forfeits the stake. A win returns the displayed amount including the stake. Both types of Legendary spins pause tasks and cannot trigger another challenge.

## Music

The 5.2-second opening plays five pulses on load and restart. While **Get ready…** is showing, you can pick lines and locks. Spin, Pump and Drain unlock when the last pulse settles, even if the melody is still playing. Reduced motion skips the opening animation and the wait.

Music starts automatically with the game. If your browser blocks autoplay, the speaker shows sound off until your first tap, click or keypress starts the music. If you muted the game on a previous visit, it stays muted until you turn sound back on with the speaker.

The title highlights follow the spoken words in [juicerush.wav](src/assets/juicerush.wav) at the original playback speed. The music dips under the voice. The speaker button controls the voice, music and effects.

Levels 1–2 use the original *Jackpot 80s*. Levels 3–4, 5–6 and 7–8 use tracks 2, 3 and 4 respectively. Level 9 and all later levels use track 5, even when the scenery cycles. Choosing a card at a music change blends into the new loop. Reloading a run selects its current arrangement.

The game loads only the current track's six excerpts plus the shared opening percussion, challenge drum roll and victory music. The cuts in `src/assets/jackpot/2/` through `5/` use each recording's own tempo. The second spin build leads directly into the eight-bar waiting loop. Both builds keep their landing in the same place relative to the final reel.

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

If the last moving wheel can still decide the challenge and you need just one fruit or one of each target, the drum roll adds one bar, bringing the spin to 6.391 seconds. The motor winds down, the blur clears and three clicks mark the final fruit crossings. Only locked and already revealed fruit count toward this decision. A close miss and a close win get the same treatment. Reduced motion keeps the regular spin timing and steady lights.

During the opening, an extra percussion track plays under the melody. Later spins use full-band builds. Each cue starts at the offset that puts its downbeat on the final landing. Skip fades the build.

On a Legendary win, the drum roll and victory music share one downbeat. For the first two bars the lights accent every other beat, with alternating bulbs answering on the offbeats. The waiting loop fades in during the final bar, or during the recorded decay of a regular bonus. Edit the mix in `src/audio/music.ts` and the shared victory tempo in `src/audio/timing.ts`.

## Source map

| Location | Responsibility |
| --- | --- |
| `src/engine/game.ts` | Seeded Mulberry32 stream, independent persistent strips, actions, economy, streaks and tasks |
| `src/engine/levels.ts` | Starting rules, 20-spin interval, seeded card choices and cumulative modifiers |
| `src/engine/legendary.ts` | Unlock chances by match length, two-fruit targets, joint probabilities and stake multipliers |
| `src/engine/save.ts` | JSON round trips and validation with no browser dependencies |
| `src/assets/` | Landscape and portrait scenes, transparent marquee, base and upgraded fruit sheets and prompts |
| `src/render/` | Sprite sheet loading, PixiJS v8 WebGL stage, GSAP reels and cascades |
| `src/fx/` | GLSL filters, animated upgrade highlights, pooled particles, juice arcs, camera shake, hit-stop and popups |
| `src/audio/` | Event-driven music, reel synthesis, effects, stereo reflections and compressor |
| `src/ui/` | HTML controls, responsive styling, HUD, inspector and dialogs |
| `src/main.ts` | Input, storage and coordination between the engine and presentation |

The engine accepts a numeric seed and never reads the clock, DOM or renderer. A new run opens on a fixed arrangement with a seeded shuffle behind each wheel. A spin saves its complete outcome before the animation starts, so refreshing or skipping never rerolls the result. Juicing also saves the new balances and upgrade before the animation starts. Both locks and spent juice survive a reload. Version 1 purchases migrate to all matching strip positions, and simultaneous legacy holds are ordered from left to right. Version 2 saves return unfinished fills to their tanks once, including hidden fruit. Version 4 halves balances, pending stakes, receipts, active task prizes and lifetime juice totals once, rounding up. The last spin breakdown keeps its original values.

## Balance

Edit `RULES` at the top of `src/engine/levels.ts`. Arrays follow Lemon, Orange, Grape, Cherry, Kiwi, Blueberry order.

| Setting | Default and meaning |
| --- | --- |
| `strip` | 4, 3, 3, 2, 2, 1 symbols per wheel. Keep at least one of each for the opening layout. |
| `start` / `cost` | 45, 43, 38, 40, 33, 28 starting balances. Each live crossing costs 1 juice. |
| `base` / `streak` | 12, 21, 36, 50, 70, 100 base awards. Lengths 3–7 multiply by 1, 3, 8, 24 and 80. |
| `extraLine` / `fee` | +0.5× per additional distinct paying line. Entirely held streaks pay a 25% fee rounded up. |
| `firstTier` / `tierGrowth` | The next tier costs 25, then 75, 225 and so on. A jump costs only the final tier’s price. |
| `press` | An underfunded tank gets its largest possible current ticket cost plus 18. |
| `pressLives` | 3 refills per run, shared by manual and automatic uses. |
| `bonusTypes` / `taskBonus` / `legendaryBonus` | 1, 1, 1, 2, 2, 3 other tanks by primary fruit. Task bonuses are 20, 15, 15, 10, 10, 5 by receiving fruit. Challenges pay 6 per tank. |
| `zest`, `discount`, `discountLimit`, `flavor`, `royal` | Upgrade coefficients used by the engine and the in-game effect descriptions. |

Consecutive runs can start anywhere. A fully locked streak already visible on the previous board pays nothing, even on a newly selected line or a shorter section of the streak. An upgrade that improves the match or a freshly rolled fruit in the streak can make it pay. Currency amounts saturate at JavaScript's maximum safe integer. Task prizes scale with fruit rank independently of crossing cost. The opening tasks award 28 Cherry, 24 Lemon and 70 Grape. The `task` and `advance` functions control targets, deadlines, rewards and replacement.

### Reproduce the difficulty check

Run `npm run balance -- 100 --compare` to play the same 100 starting seeds with four strategies under fixed Level 1 rules. Omit `--compare` for the smart player alone. Use `--spins=500` to raise the default cap of 100 regular spins. Challenge spins are resolved separately and never advance the regular spin counter.

| Strategy | Regular spins | Challenges |
| --- | --- | --- |
| Smart (default) | Scores every three-line ticket and legal lock combination for reserves, task progress, Kiwi income and likely matches. | Searches the displayed odds and stakes 80% or declines. |
| `--careful` | Same budgeting and task planning, but only locks for guaranteed Kiwi income and skips match prediction. | Same as smart. |
| `--random` | Picks affordable lines and random holds. Pumps a single locked wheel when possible. | Tries greedy locks on each line set and stakes 80% of the tank on optional offers. |
| `--hoard` | Same random choices without upgrades. | Same greedy challenge plan without upgrades. |

The two planners in [tests/player.ts](tests/player.ts) keep about four typical tickets in reserve when pumping. They compare Drain previews before spending a life and use the game's odds calculation to evaluate challenge lines and locks. They compare the value of keeping the tank with wagering 80% of its balance, penalizing outcomes that leave low reserves. Overflow always plays at its forced stake.

The match estimate uses visible fruit, wilds and base strip frequencies. It approximates overlapping streaks and does not predict the next stop. The controls reset their decision RNG per seed. Different choices can change subsequent game draws, so a shared starting seed does not guarantee identical boards throughout a run.

The survival table shows the share completing each milestone. Runs reaching the cap may continue much longer, so the mean and median are capped. Compare tasks per 100 regular spins and Press use when survival reaches the cap. The actions table counts Legendary offers per 100 regular spins, including declined offers and excluding Royal and Overflow. The challenge table includes only played offers. Selective players can improve their win rate by declining weaker offers.

## Rendering

The game targets 30 FPS at idle and 60 FPS during the intro, payline previews, spins, wins and juice transfers. The lamps, title reflection and sunset share the same elapsed time. The weather layer targets 30 FPS independently of the reels, including during Legendary events. Each environment has four [particle sprites](src/assets/ARTWORK.md#environment-particles) with matching gold variants. During Legendary offers the lighting targets 60 FPS, amber light sweeps along the cabinet and the particles turn gold. They pulse with the victory music and fade back to their usual colors.

In portrait, the cabinet fits the visible browser area and safe insets. The reel grid stays in place when an overflow warning replaces the logo or a challenge replaces the tasks. Short screens put balances beside the fruit. Taller screens give the logo its own row.

The WebGL stage starts at the display's pixel density, limiting extra pixels to a four-megapixel buffer on large displays. It measures idle and animation frame rates separately. A second below 80% of the target lowers resolution by up to 0.5×, with a floor of two-thirds of the starting resolution or 1× on standard displays. Six smooth seconds bring back one step of detail. Changing the backing buffer leaves the board and tap targets in place.

Upgraded fruit share one WebGL draw per visible upgrade sheet. Each fruit keeps its own motion, tint and strength. During a pour or drain, the affected fruit temporarily uses its individual sprite filter.

## Verify

```sh
npx tsc --noEmit
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The Vitest suite in `src/engine/__tests__/` includes 500 deterministic spins. The browser command rebuilds and serves the production bundle on a temporary local port. It uses isolated Chromium storage, checks rendered pixels and interactions on desktop and phone layouts, and writes screenshots to the ignored `.artifacts/` folder. Runtime exceptions, failed requests and shader errors fail the check. No local browser profile or player save is needed.

The browser suite checks level changes, card persistence, prices and animated Overflow lighting in `tests/progression.mjs`. It checks the reel map, forecasts and six signature effects in `tests/powers.mjs`. It includes `tests/render.mjs`, which uses a simulated clock to check the idle frame cap, payline preview rate, return to idle and draw count with all 21 fruit upgraded. Run it separately after a build with `node tests/render.mjs`.
