# Juice Rush score and task targets

**I recommend raising both targets for the next Normal playtest.** With the proposed targets the adaptive player finished 253 of 1,024 fresh runs (24.7%). The first level remained accessible, and by the end of Level 5 about one run in five had failed. These are simulated strategies. Human clear rates are unknown.

## Harder targets

The same adaptive player played seeds 1–512 under each set of targets. The original row uses the first 512 runs from the larger study below. Every variant required both goals. The player made fresh decisions using that variant's targets. The economy and the 20-turn limit stayed fixed.

| Targets raised | Cleared Level 5 | Cleared Level 10 | Missed score only | Missed tasks only | Missed both |
|---|---:|---:|---:|---:|---:|
| Neither | 503 (98.2%) | 300 (58.6%) | 85 | 111 | 16 |
| Score | 408 (79.7%) | 170 (33.2%) | 246 | 81 | 15 |
| Tasks | 487 (95.1%) | 202 (39.5%) | 55 | 233 | 22 |
| Both | 402 (78.5%) | 118 (23.0%) | 190 | 168 | 36 |

### Recommended curve on fresh seeds

I checked the combined change on seeds 1,537–2,560. The level clear rate uses entrants to that level. The cumulative rate uses all 1,024 starts.

| Level | Score | Tasks | Entrants | Cleared | Level clear rate | Cumulative | Missed score only | Missed tasks only | Missed both |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 300 | 4 | 1,024 | 997 | 97.4% | 97.4% | 26 | 0 | 1 |
| 2 | 750 | 5 | 997 | 955 | 95.8% | 93.3% | 39 | 2 | 1 |
| 3 | 1,800 | 5 | 955 | 921 | 96.4% | 89.9% | 33 | 1 | 0 |
| 4 | 3,500 | 5 | 921 | 881 | 95.7% | 86.0% | 35 | 3 | 2 |
| 5 | 6,500 | 5 | 881 | 812 | 92.2% | 79.3% | 44 | 18 | 7 |
| 6 | 11,000 | 6 | 812 | 691 | 85.1% | 67.5% | 42 | 70 | 9 |
| 7 | 18,000 | 6 | 691 | 558 | 80.8% | 54.5% | 39 | 80 | 14 |
| 8 | 32,000 | 6 | 558 | 454 | 81.4% | 44.3% | 45 | 55 | 4 |
| 9 | 56,000 | 6 | 454 | 343 | 75.6% | 33.5% | 36 | 60 | 15 |
| 10 | 100,000 | 6 | 343 | 253 | 73.8% | 24.7% | 40 | 43 | 7 |

Score alone accounted for 177 of 212 losses in Levels 1–5. Tasks alone accounted for 308 of 559 losses in Levels 6–10. Across the run, 191 of the 332 task-only losses were one task short. No run ended for lack of coins. Pumps gaining at least two tiers averaged 9.59 per 20 turns, still well above the desired five.

The previous strategy finished 141 of the same 1,024 runs (13.8%). The adaptive player alone cleared 220 seeds and the previous player alone cleared 108. The difference was +10.9 percentage points (approximate paired 95% interval +7.5 to +14.3). This compares the full planning strategies described below, including holding fruit for upcoming tasks.

Reproduce the harder target study in PowerShell from the repository root.

```powershell
$env:OFFSET=0
node tests/pressure-study.mjs 512 lowerKiwi dualSetup raiseScores raiseTasks raiseBoth
$env:OFFSET=1536
node tests/pressure-study.mjs 1024 lowerKiwi raiseBoth raiseBothControl
Remove-Item Env:OFFSET
```

## Removing Drain and testing bolder play

I repeated the recommended curve on the same 1,024 seeds with Drain disabled. The player previously used Drain only when no ticket was affordable. I kept Press available and left the module pool intact to isolate that change. A release without Drain would also need to address modules based on selling or reviving dry fruit. These runs do not measure proactive selling by a human player.

| Recovery options | Used Drain | Used Press | Bankrupt | Cleared Level 10 |
|---|---:|---:|---:|---:|
| Drain then Press | 111 | 11 | 0 | 253 (24.7%) |
| Press only | 0 | 112 | 0 | 244 (23.8%) |

These are counts of runs. Ten runs used both options in the first test. Removing Drain left all 913 runs that never used it identical. Of the remaining 111 runs, 18 won only with Drain and 9 only without. The net change was −0.9 percentage points (approximate paired 95% interval −1.9 to +0.1). Without Drain, 86 runs used Press once, 22 twice and 4 three times.

### When does pushing help?

Each strategy played the same 1,024 starts without Drain, using the adaptive score and task planner. Mandatory Overflows stayed in every variant. The acceptance rate counts optional offers across all turns played. The other columns count runs.

| Spending | Optional gamble policy | Accepted | Used Press | Bankrupt | Cleared Level 10 |
|---|---|---:|---:|---:|---:|
| Standard | Decline all | 0% | 104 | 3 | 190 (18.6%) |
| Standard | Selective | 57.9% | 112 | 0 | 244 (23.8%) |
| Standard | Push when behind | 67.0% | 107 | 0 | 275 (26.9%) |
| Standard | Accept all | 100% | 123 | 0 | 264 (25.8%) |
| Aggressive | Selective | 58.3% | 334 | 59 | 249 (24.3%) |
| Aggressive | Push when behind | 67.5% | 343 | 60 | 263 (25.7%) |
| Aggressive | Accept all | 100% | 388 | 65 | 274 (26.8%) |

Standard spending reserves three base tickets after a paid Pump and aims to keep five next-level tickets when choosing a module stake. Aggressive spending covers the current spin with no extra coin reserve after Pump and aims to keep one ticket on a module purchase. Both retain the same juice checks. Selective play weighs coins, juice and upgrade risk. Pushing accepts every offer when either objective is behind the fraction of paid turns elapsed and otherwise follows the selective rule. The opening three free spins are excluded.

With standard reserves, accepting every offer beat declining every offer by 7.2 percentage points (approximate paired 95% interval +3.8 to +10.7). Pushing when behind beat selective play by 3.0 points (−0.1 to +6.1). The small differences among the bold strategies do not establish which is best. With aggressive spending and every offer accepted, 58 of 65 bankruptcies occurred in Levels 2–3. Earlier pricing pressure would hit players who already risk their cash early.

### Which target gives a stronger reason to gamble?

I kept both targets and standard spending, then changed which shortfall triggers extra risk. The score trigger accepted 62.8% of offers and won 261 runs (25.5%). The task trigger accepted 63.2% and won 262 (25.6%). The paired difference in win rates was −0.1 percentage points (approximate 95% interval −3.1 to +2.9).

Compared with declining all optional offers, pushing on either shortfall reduced runs ending below the score target from 486 to 412 and below the task target from 417 to 396. These counts include double misses in both totals. Different strategies reached different levels. The larger drop in score misses does not establish that score requires more gambling. Challenge spins themselves advance neither objective.

To reproduce the comparisons in PowerShell, run the following commands.

```powershell
$env:OFFSET=1536
node tests/pressure-study.mjs 1024 lowerKiwi raiseBoth noDrain skipBets pushBehind pushAlways spend spendAndPush spendAlways
node tests/pressure-study.mjs 1024 lowerKiwi pushScore pushTasks
Remove-Item Env:OFFSET
```

## Rewarding a high score

These follow-up simulations use the same 1,024 starts, the harder targets, no Drain, standard spending and extra risk when either goal is behind pace. They keep the automatic coin and juice stakes, the fruit tier risk and the Pump fees. Each winning voluntary Legendary or Royal challenge now adds its net coin profit to score immediately. A return of 10,000 on a 4,000 stake adds 6,000 points. Ordinary matches during challenges and mandatory Overflow gains are excluded. Losses still cost the stake and any pledged tier without subtracting score. Tasks reset each level.

### Carryover

At each clear I subtracted the current target, applied the carry rate to the remaining points and rounded down. The next level starts with that balance. The player sees it when making decisions. This includes any unused carry from earlier levels.

| Scoring | Full clears | Later levels starting with score met | Missed score only | Missed tasks only | Missed both | Bankrupt |
|---|---:|---:|---:|---:|---:|---:|
| Match score only, reset | 275 (26.9%) | 0 / 6,803 | 353 | 337 | 59 | 0 |
| Add profit, reset | 393 (38.4%) | 0 / 7,253 | 209 | 395 | 26 | 1 |
| Add profit, carry 50% | 452 (44.1%) | 4,613 / 7,570 (60.9%) | 88 | 468 | 16 | 0 |
| Add profit, carry 100% | 485 (47.4%) | 6,465 / 7,749 (83.4%) | 46 | 485 | 3 | 5 |
| Add profit, carry 50% up to 25% of next target | 404 (39.5%) | 0 / 7,314 | 168 | 425 | 26 | 1 |

The capped version reached the cap on 86.5% of later level starts, so it usually behaves like a flat discount. The 1.1 percentage point clear rate increase over profit with a reset is inconclusive (approximate paired 95% interval −3.0 to +5.2).

### Using score to improve reel upgrades

I recommend testing score alone for reel upgrades, with the score reset each level. The player retains a reason to score after meeting both targets. Under coin pricing the player already bought the highest odds on 6,194 of 7,253 rolls. With score milestones the best odds required a standout level, occurring on 1,363 of 7,153 rolls.

The existing upgrade spin counts one designated fruit. The game has five settings that lower the number of fruit needed for higher rarities. The score version grants one step for each milestone reached at 2×, 4×, 8× and 16× the current level target. The spin is free. The split version grants one step at 2× and another at 8×, with up to two more steps from the two smallest existing coin stakes. The player paid for both on 7,175 of 7,310 rolls (98.2%).

| How better odds are earned | Upgrade rolls | Best setting | Epic or Legendary rolled | Legendary rolled | Epic or Legendary installed | Full clears |
|---|---:|---:|---:|---:|---:|---:|
| Coins | 7,253 | 85.4% | 66.0% | 29.2% | 58.2% | 393 (38.4%) |
| Score | 7,153 | 19.1% | 41.5% | 16.0% | 36.3% | 339 (33.1%) |
| Score and coins | 7,310 | 38.5% | 58.0% | 24.5% | 50.5% | 396 (38.7%) |
| Score with extra gambles near milestones | 7,132 | 21.4% | 42.4% | 16.7% | 37.4% | 343 (33.5%) |

Each strategy played the same 1,024 starts. Upgrade percentages cover spins after clears of Levels 1–9, with each spin using the player's existing lines. A roll can offer a lower rarity that the player prefers. The module pool and preferences were fixed, including modules that lose usefulness without Drain or coin stakes. The change to score alone reduced full clears by 5.3 percentage points versus coins (approximate paired 95% interval −9.3 to −1.2).

In the last row, the player also takes an optional offer with at least a 50% chance of winning if the net profit would cross the next upgrade milestone. Acceptance rose from 67.1% to 71.3%. The difference in clears was inconclusive at +0.4 points (−2.3 to +3.1). This tests one rule for pursuing upgrades, with no evidence yet of a reliable win rate advantage.

For an example using the engine's exact odds, the opening board for seed 47 has Orange as the designated fruit. With the default three lines and no locks, the chance of rolling Epic or Legendary is 1.6%, 6.8%, 19.6%, 41.4% and 66.9% across the five settings. The actual board and fruit change those percentages. A useful preview would show the points needed for the next milestone and both sets of odds using the current board.

Reproduce the two score studies from PowerShell.

```powershell
$env:OFFSET=1536
node tests/pressure-study.mjs 1024 lowerKiwi pushBehind profitScore carryHalf carryAll carryLimited
node tests/pressure-study.mjs 1024 lowerKiwi reelCoins reelScore reelSplit reelChase
Remove-Item Env:OFFSET
```

## Pump pricing

I compared prices on seeds 1,537–2,048 under the score-only reel upgrade rules, with profit scoring, no carryover and no Drain. All other rules stayed fixed, including automatic stakes, the juice requirement, no cooldown, no repeat fee and the three-ticket reserve. Each upgraded fruit incurs a fee based on its final tier. A Pump gaining at least two tiers across the reel counts once. The rate is per 20 regular turns played, including opening free turns. Press and bankruptcy count runs.

| Coin pricing | Meaningful Pumps per 20 | Levels 1–3 | Levels 8–10 | Used Press | Bankrupt | Full clears |
|---|---:|---:|---:|---:|---:|---:|
| Ticket price × 0.5, 1, 2, 4 or 8 | 9.61 | 10.92 | 7.09 | 8.4% | 0 | 171 (33.4%) |
| Fixed 25, 75, 225, 675 or 2,025 coins | 8.76 | 7.87 | 7.39 | 34.4% | 6 | 165 (32.2%) |
| 3% of pre-Pump coins per final tier, rounded up | 9.74 | 11.10 | 7.11 | 3.9% | 0 | 157 (30.7%) |
| 5%, 10%, 20%, 40% or 80% of score target | 7.23 | 8.66 | 3.70 | 29.7% | 3 | 65 (12.7%) |
| 15 × level, tripling per tier above Tier 1 | 8.15 | 8.12 | 6.99 | 29.3% | 1 | 98 (19.1%) |
| 20 × tier, doubling each level | 7.46 | 8.44 | 3.96 | 37.9% | 4 | 73 (14.3%) |

The original player checks the price against available cash and the reserve, then ranks affordable Pumps by benefits and juice cost. It also values tier risk in gambles using the new fee. I repeated three schedules with a player that also subtracts six times the share of the wallet spent from each Pump's value, using the same weight as for juice. This is a sensitivity check on the heuristic.

| Price with cost-sensitive player | Meaningful Pumps per 20 | Cleared Level 5 | Used Press | Bankrupt | Full clears |
|---|---:|---:|---:|---:|---:|
| Ticket | 9.55 | 85.9% | 5.3% | 0 | 167 (32.6%) |
| Fixed | 8.44 | 65.0% | 31.1% | 3 | 132 (25.8%) |
| Wallet | 9.41 | 87.5% | 5.9% | 0 | 174 (34.0%) |

Fixed prices make early Pumps more consequential. They still allow 8–9 meaningful Pumps per 20 turns, well above the goal of five. With the original player the difference in clears versus ticket pricing was −1.2 percentage points (approximate paired 95% interval −6.6 to +4.2). With the cost-sensitive player it was −6.8 points (−12.2 to −1.4). Raising coin prices alone risks making the score target harder to reach while leaving frequent Pumps possible.

```powershell
$env:OFFSET=1536
node tests/pressure-study.mjs 512 lowerKiwi reelScore pumpFixed pumpWallet pumpGoal pumpLevel pumpCurve
node tests/pressure-study.mjs 512 lowerKiwi weighTicket weighFixed weighWallet
Remove-Item Env:OFFSET
```

## Original targets

The player planning for both objectives cleared Level 10 in 864 of 1,536 Normal runs (56.3%). The previous strategy cleared 652 (42.4%) under the same rules.

### What changed in play

Every player had 20 turns to reach both requirements in each level. Each direct match coin earned on a paid regular spin counted as one score point. Spending coins did not reduce score. Every completed task counted once, including multiple completions on a spin. Both counters reset at the level boundary. Tasks in progress followed the game's usual rules. The first three free spins of Level 1 counted toward the turn limit and advanced neither objective.

| Strategy | Clears | Clear rate | Missed score only | Missed tasks only | Missed both | Out of coins |
|---|---:|---:|---:|---:|---:|---:|
| Previous player | 652 | 42.4% | 340 | 484 | 60 | 0 |
| New player with priorities fixed at level entry | 759 | 49.4% | 261 | 477 | 37 | 2 |
| Updates priorities every turn | 800 | 52.1% | 252 | 444 | 39 | 1 |
| Also holds fruit for upcoming task attempts | 864 | 56.3% | 289 | 341 | 41 | 1 |

The previous player already pursued paying matches and task prizes. The new planner also accounts for scoring modules and effective wild tiers. It evaluates all ten ticket combinations and legal lock selections, then revisits the choice after Pump. It uses public fruit frequencies and visible positions. It never searches the seed or peeks at future stops.

The adaptive versions weigh the remaining share of the score target and the number of tasks needed against turns left. They favor match opportunities and scoring upgrades if points are behind, and task completions, collection upgrades and baskets if tasks are behind. After both requirements are met they revert to the earlier resource strategy. The final player can also keep helpful reels when a one-spin Use task is impossible on the current board but still has time left. This uses expected crossings on the next turn. It does not simulate the future roll.

Adding that last behavior produced 103 fewer task-only failures, 37 more score-only failures and two more double misses across the same starts. These are aggregate changes. Different strategies can reach different levels and boards. Of the 341 task-only failures with the final strategy, 221 were one task short.

### Level progression with the final strategy and original targets

The level clear rate uses entrants to that level. The cumulative rate uses all 1,536 starts.

| Level | Score | Tasks | Entrants | Cleared | Level clear rate | Cumulative | Missed score only | Missed tasks only | Missed both |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 100 | 2 | 1,536 | 1,535 | 99.9% | 99.9% | 1 | 0 | 0 |
| 2 | 250 | 3 | 1,535 | 1,534 | 99.9% | 99.9% | 1 | 0 | 0 |
| 3 | 550 | 4 | 1,534 | 1,521 | 99.2% | 99.0% | 10 | 1 | 2 |
| 4 | 1,100 | 4 | 1,521 | 1,510 | 99.3% | 98.3% | 7 | 2 | 1 |
| 5 | 2,200 | 4 | 1,510 | 1,498 | 99.2% | 97.5% | 5 | 7 | 0 |
| 6 | 4,400 | 5 | 1,498 | 1,440 | 96.1% | 93.8% | 2 | 54 | 2 |
| 7 | 8,800 | 5 | 1,440 | 1,332 | 92.5% | 86.7% | 21 | 86 | 1 |
| 8 | 17,600 | 5 | 1,332 | 1,209 | 90.8% | 78.7% | 39 | 77 | 7 |
| 9 | 35,200 | 5 | 1,209 | 1,058 | 87.5% | 68.9% | 80 | 65 | 6 |
| 10 | 70,400 | 5 | 1,058 | 864 | 81.7% | 56.3% | 123 | 49 | 22 |

The one additional failure in Level 4 came from running out of coins. The final player averaged 9.06 Pumps gaining at least two tiers per 20 regular turns. This remains above the desired five. The median Level 10 run had six forced Overflows.

## Controls and reproduction

I kept the [proposed economy](challenge-economy-study.md) fixed, including 25% ticket growth, reduced Kiwi production, no Pump cooldown or repeat fee, and no capacity rewards. Royal allows fresh Blueberries, stakes 50% of coins and juice and awards three tiers on a win. Legendary awards one. The player kept the same risk-aware challenge decisions and between-level module preferences across strategies. Only regular ticket, lock and Pump planning changed.

Each strategy played the same seeds 1–1,536. I verified that the control matched every score, task count and turn count in the earlier recorded runs up through the first failed level. Of those seeds, 476 cleared only with the final player and 264 only with the previous player. The difference was +13.8 percentage points (approximate paired 95% interval +10.4 to +17.2). The comparison with the fixed-priority player was +6.8 points (+3.3 to +10.3). These intervals describe variation across seeds for these heuristics. The strategies were explored on the same seeds and the rates do not predict human performance.

Run from the repository root. The test driver applies both requirements in memory and writes each run's level records under `.artifacts`.

```sh
node tests/pressure-study.mjs 1536 lowerKiwi dualControl dualStatic dualPlanner dualSetup
```
