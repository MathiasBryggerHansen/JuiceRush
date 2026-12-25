# Juice Rush · Normal balance across ten levels

**Playtest 200 points and 3 tasks in Level 2, then 325 and 3 in Level 3. Give 400 coins on each level clear before the next level.** Players keep their savings. A player who waits until spin 6 to Pump can still progress, and locking pairs pays off.

The simulation used 1,024 starts per strategy and rule set, seeds 3001–4024, after separate pilot runs. The baseline uses the deployed engine revision `dbd0f55`. The results describe scripted choices. Human clear rates may differ.

## What goes wrong after the opening

With the deployed rules, 351 of 1,024 pressure-focused runs reached Level 2. Of those, 88% needed Juice Press, 64% ran out of coins before finishing and only 21 cleared. None of those 21 cleared Level 3. Even locking pairs, only 16 of 1,024 starts cleared Level 3.

Changing the opening alone gets far more people to Level 2, where the goals still jump to 619 points and 5 tasks, followed by 1,170 and 5. The table follows the pressure player. Level columns measure clears among entrants. The last column measures how many of the original 1,024 starts finished Level 3.

| Rules, adding one change per row | L2 clear | L2 used Press | L3 clear | Through L3 |
|---|---:|---:|---:|---:|
| Deployed | 6.0% | 88.3% | 0/21 | 0% |
| Revised opening and fixed lower Pump fees throughout | 10.0% | 60.7% | 14.7% | 1.1% |
| Lower score goals and require 3 tasks | 52.3% | 60.7% | 38.8% | 14.9% |
| Add 400 coins after each clear | 60.8% | 9.6% | 53.9% | 24.1% |
| Ease new Collect objectives from Level 2 | 80.3% | 9.4% | 85.8% | 50.7% |
| Scale Overflow thresholds and limit forced stakes | 81.1% | 9.0% | 85.4% | 51.0% |

The clear bonus directly addresses the shortage. Removing just that bonus from the final proposal pushed bankruptcy from 0.4% to 17.7% in Level 2 and from 0.3% to 34.6% in Level 3. Keeping the bonus but restoring the old individual task requirements cut progression through Level 3 to 24.5%. In the final proposal, missing score alone accounted for 16.3% of Level 2 entrants and 12.6% of Level 3 entrants. Missing tasks alone accounted for 1.2% and 1.5%.

## Rules to playtest

- Start with 357 coins, 3 free spins and 20 regular turns per level. Keep base tickets, starting at 21, 26 and 33 coins before modifiers.
- Keep automatic whole-reel Pump. Charge 5 / 20 / 80 / 320 / 1,280 coins per fruit by destination tier at every level. Keep base juice costs of 25 / 75 / 225 / 675 / 2,025. The player chooses only the reel.
- Award 400 coins after the upgrade on Levels 1–9. Keep the existing payouts and Press lives.
- Require 3 completed tasks per level. From Level 2, reduce newly generated cumulative juice goals by 20%, rounded to the nearest integer, and single-spin fruit counts by one, minimum one. Apply these adjustments after special modifiers. Leave Match tasks, deadlines and active tasks alone.
- Multiply the five base Overflow thresholds by the level. The first warning starts at 200, 400 and 600 juice before card effects. Keep the existing risk rates and cap forced coin stakes at 50% of the wallet. Voluntary wagers stay unchanged. Higher thresholds also delay the boost to Legendary offers.

## The ten-level curve

Clear rates are conditional on entering that level. Counts show clears / entrants. Press and forced Overflow count entrants who experienced each at least once. Pump counts are per 20 regular spins. The last three columns use the pressure strategy.

| Level | Score | Pressure clear | Pair clear | Pumps | Press | Forced Overflow |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 150 | 73.5% (753/1024) | 91.0% (932/1024) | 5.14 | 8.4% | 1.3% |
| 2 | 200 | 81.1% (611/753) | 96.4% (898/932) | 5.05 | 9.0% | 0.7% |
| 3 | 325 | 85.4% (522/611) | 94.7% (850/898) | 5.12 | 10.0% | 2.3% |
| 4 | 500 | 87.9% (459/522) | 96.0% (816/850) | 5.19 | 8.8% | 1.9% |
| 5 | 800 | 82.6% (379/459) | 93.3% (761/816) | 5.29 | 6.3% | 4.6% |
| 6 | 1,250 | 80.5% (305/379) | 91.3% (695/761) | 5.54 | 5.3% | 9.0% |
| 7 | 1,900 | 80.7% (246/305) | 89.6% (623/695) | 5.86 | 1.3% | 14.1% |
| 8 | 2,800 | 76.4% (188/246) | 84.8% (528/623) | 5.84 | 2.4% | 24.8% |
| 9 | 4,200 | 77.7% (146/188) | 81.4% (430/528) | 6.03 | 0.5% | 28.7% |
| 10 | 6,500 | 71.2% (104/146) | 76.3% (328/430) | 5.91 | 0.7% | 47.3% |

## Waiting to Pump

The late player takes the Juice Line, skips locks and waits until spins 6, 10, 14 and 18. This player cleared just 11 of 318 Level 2 attempts under deployed rules. With the proposal, they cleared 599 of 750 and then 495 of 599 in Level 3. They made 3.97 and 3.96 meaningful Pumps per 20 spins out of four planned attempts.

| Late player | L2 deployed | L2 proposed | L3 proposed |
|---|---:|---:|---:|
| Used Juice Press | 83.3% | 11.1% | 10.4% |
| Forced Overflow | 18.2% | 2.7% | 3.2% |
| Could lower risk but every helpful reel cost more than the wallet | 41.8% | 2.5% | 4.8% |
| Same test with the current ticket reserved | 41.8% | 2.9% | 5.0% |

Each row counts a run once, even if the problem recurs. The remaining risk is concentrated. Of the 112 proposed Level 3 late runs with any opportunity to lower risk, 30 (27%) still had at least one turn when they could not afford both relief and the ticket. This is worth checking in human playtests. These measures include turns when the player was waiting to Pump.

## How much strategy matters

The last two columns use all 1,024 starts per row. The first two use entrants only.

| Playing style | L2 clear | L3 clear | Through L3 | Won all 10 |
|---|---:|---:|---:|---:|
| Default lines | 87.3% | 89.8% | 63.5% | 9.2% |
| Juice Line | 82.4% | 85.2% | 51.1% | 7.1% |
| Juice Line, late Pump | 79.9% | 82.6% | 48.3% | 5.7% |
| Late Pump and pairs | 95.5% | 95.3% | 81.3% | 30.4% |
| React to pressure | 81.1% | 85.4% | 51.0% | 10.2% |
| Lock visible pairs | 96.4% | 94.7% | 83.0% | 32.0% |
| Pairs and pressure | 96.0% | 95.4% | 83.2% | 32.6% |
| Pressure, first offers | 74.9% | 67.6% | 37.2% | 0.6% |
| Pairs, first offers | 94.0% | 90.2% | 77.1% | 9.2% |
| Both, first offers | 93.8% | 90.0% | 76.7% | 9.9% |

**Teach pair locking and explain upgrade choices early.** The opening is forgiving for pair players. Requiring 4 tasks from Level 2 onward had a modest effect through Level 3 but cut full clears to 3.4% for pressure and 13.2% for pairs. I would keep 3 tasks while testing.

**Watch the late economy.** Median coins at the end of Level 10 reached 34,596 for pressure and 45,243 for pairs among entrants. Stopping bonuses after Level 3 still left medians of 33,392 and 44,029, so removing later bonuses does little to solve the surplus. Forced Overflow still reached nearly half the entrants. Removing the 50% cap raised Level 10 Press use from 0.7% to 6.3% for pressure players. The cap limits abrupt losses. Later levels need human testing for whether coins still feel useful.

## Method and reproduction

The [runner](tests/normal-study.mjs) loads the pinned source from Git and applies scenario changes in memory. It carries coins, juice, tasks, remaining lives, upgrades and cards through actual level transitions. Score goals affect upgrade milestones. Each scenario starts from the same seeds, but different players survive to later levels. Small late-level differences are noisy.

Except for late players, the scripts try to Pump on turns 4, 8, 12, 16 and 20. They cover the current spin and pick the affordable reel with the most tier gains. Pressure players prioritize reducing visible risk and can buy in between. A meaningful Pump gains at least two tiers summed across the reel. The schedule tests affordability. It cannot predict how frequently people will choose to Pump. In Levels 2 and 3, 718/753 and 591/611 pressure runs achieved at least five meaningful Pumps.

Pair players hold the first eligible adjacent match on a coin line. Players switch lines if needed to afford a spin, use Press when stranded, decline optional wagers and take forced recovery without new locks. They use fixed upgrade and card preferences without searching future spins. First-offer variants take the first module and card and use the first empty reel, then reel one.

Run in PowerShell from the project root. Detailed results and per-seed histories go to `.artifacts`.

```powershell
$env:STYLES='defaultLines,green,pairs,pressure,combined,pairsFirst,pressureFirst,combinedFirst,late,latePairs'
node tests/normal-study.mjs 1024 3001 normal opening live
$env:STYLES='pressure,pairs'
node tests/normal-study.mjs 1024 3001 goals cash easier noBonus noTaskChange fourTasks fullStake earlyBonus
Remove-Item Env:STYLES
```
