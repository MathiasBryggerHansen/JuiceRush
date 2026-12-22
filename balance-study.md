# Juice Rush difficulty study

> Historical study of the game before payout targets, fixed regular bets and proportional stakes. For current simulations see [Balance](README.md#balance).

**Keep the opening and give skilled players a second condition for clearing a level.** In 512 starts the strategic player cleared Level 10 every time at ×1, spent zero Press lives and needed Drain on just two runs. From Level 5 through Level 9 it always bought the highest upgrade stake. Bigger bets gave it more coins without improving survival.

The study stops at the end of Level 10, after resolving any challenge and before buying another upgrade. The game continues beyond that point. All changes below were tested outside the playable game.

## What makes a run easy

| Player | Cleared Level 10 | Used Press at least once | Median wallet in base tickets at Level 10 |
|---|---:|---:|---:|
| Random decisions | 360/512 | 167 | 214 |
| Plans tickets and challenges, takes first upgrade and card | 512/512 | 0 | 9,503 |
| Strategic, also ranks upgrades and cards | 512/512 | 0 | 29,064 |
| Strategic without locks on regular spins | 511/512 | 1 | 6,079 |
| Strategic without routine Pump purchases | 512/512 | 2 | 114 |
| Strategic with larger bets on selected spins | 512/512 | 0 | 248,458 |

Wallet figures use only runs that clear the level. A base ticket is 75 coins at Level 10, before surcharges and reel discounts. The median strategic wallet was **2,179,799 coins**. Even the 10th percentile held about 7,449 base tickets. Pump makes an enormous difference to wealth, yet avoiding routine purchases hardly threatens survival.

| Level | Median direct match coins per coin spent | Runs still covering paid tickets after removing the best paid spin's match coins | Bought highest upgrade stake |
|---|---:|---:|---:|
| 1 | 2.74× | 83.8% | 59.4% |
| 3 | 7.53× | 98.6% | 97.1% |
| 5 | 17.00× | 100% | 100% |
| 7 | 45.07× | 100% | 100% |
| 9 | 131.72× | 100% | 100% |
| 10 | 206.74× | 100% | — |

These are per-level results for the strategic player at ×1. The return is the median of each run's direct paid-spin matches divided by actual ticket costs. It excludes free spins, tasks, Echo credits, refunds, challenge spins, sales and upgrade spending. Removing the best spin is an accounting check on the same play history. It keeps all ticket costs and subsequent decisions intact.

By Level 10 the median run had a paying match on 18 of 20 spins. About 92% of direct match coins came from streaks with a Wild Cherry and 92% came from spins with a multi-line combo, measured as separate median shares. Those groups overlap. A player can combine wilds, longer streaks, powers and reel bonuses while the base ticket rises just six coins per level. Overflow threatens juice, and the extra spins can pay more coins. The paid matches alone already cover the bills.

## What I would change

**Start with an optional challenge mode.** Keep Levels 1 and 2 as they are. Beginning at Level 3, give one point per completed task and one per paid spin with at least one paying match. A spin that completes two tasks and hits three lines earns three points. Free, challenge and upgrade spins earn none. Show the points and spins left beside the level indicator. Reset points each level and forgive one missed target per run. A second miss ends the challenge.

| Level | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Target | 14 | 16 | 18 | 20 | 22 | 24 | 26 | 28 |
| Strategic runs still alive out of 512 | 512 | 512 | 512 | 509 | 494 | 455 | 377 | 286 |

The target makes a visible difference late in a run. At Level 10, a player who hits on 18 spins needs ten tasks. More coins or a larger bet cannot buy those points. For a first playtest, hold the target at 28 after Level 10 and measure longer runs separately.

I compared several curves on seeds 1–256, then checked this curve on seeds 257–512. The table re-scores recorded runs with the proposed failure rule. Players kept their original decisions. A player explicitly pursuing points may do better.

| Player | First 256 clears | Fresh 256 clears |
|---|---:|---:|
| Strategic ×1 | 138 | 148 (57.8%) |
| Strategic with larger bets | 139 | 146 (57.0%) |
| Plans tickets, takes first upgrade and card | 141 | 139 (54.3%) |
| No regular locks | 18 | 14 (5.5%) |
| No routine Pump | 0 | 0 |
| Random decisions | 0 | 0 |

This makes both locks and Pump valuable to progression. It also makes the mode too demanding for random play. Keep it opt-in and watch whether players feel forced into one build. The fresh sample puts the strategic clear rate roughly between 52% and 64% at 95% confidence under simple binomial sampling. Human decision-making is a larger uncertainty.

**For standard play, try the same targets as a condition for buying the highest upgrade stake.** A miss leaves the other four prices available and costs no life. I simulated the changed purchases and their effects on later levels on seeds 1–256. The share of strategic runs buying the top stake after Level 9 fell from 100% to 55.5% (142/256). Strategic clears stayed at 256 and random clears went from 187 to 188. This restores a reason to keep planning when the wallet is full. It leaves the coin surplus largely intact.

## Why I would avoid across-the-board price increases

Each row below is a fresh simulation using seeds 1–256 with the change in effect from the start. Only the base ticket changes in the steep price schedule. Normal rules tied to that base, including Press refills, follow the new price.

| Rule | Strategic clears | Random clears | Median strategic wallet in base tickets among clears |
|---|---:|---:|---:|
| Live rules | 256 | 187 | 33,956 |
| One substitute Wild Cherry per streak | 256 | 174 | 11,361 |
| Extra paying line adds 25% instead of 50% | 256 | 164 | 24,328 |
| Both payout changes | 256 | 159 | 9,542 |
| Steep ticket schedule | 253 | 6 | 1,353 |

The steep prices were 21, 42, 63, 105, 168, 273, 441, 714, 1,155 and 1,869. Even then the player who raised bets cleared all 256 runs. The combined payout changes cut the median strategic wallet by 72% while leaving every strategic run alive. I would leave both mechanics alone for a difficulty pass. If smaller numbers become a separate design goal, the one-substitute limit had the larger effect of the two individual changes.

## Method and reproduction

The [runner](tests/run-balance.mjs) uses the [game engine](src/engine/game.ts), including the three free opening spins, cooldowns, real challenges, rescue sales, Press lives, upgrades and cards. Each player buys the highest stake that leaves five next-level base tickets in reserve, or plays free. All can use emergency Pump followed by Drain when stranded. The no-Pump control only skips routine investment. A trial uses the same starting seeds as its control. Different choices can consume randomness differently.

The [planner](tests/player.ts) evaluates ten line selections and legal lock combinations using visible fruit, task progress and strip frequencies. It considers Pump purchases, searches the challenge odds and declines low-value offers. It never reads future stops. The [strategic player](tests/run-balance.ts) also ranks upgrades and cards, favors central reels and replaces lower-ranked upgrades first. The larger-bet player raises with at least two locks when the ticket costs at most 10% of its wallet.

The random control chooses affordable lines at random, tries to lock each reel one time in six, tries a random Pump half the time, declines optional challenges and takes the first upgrade and card. Real beginners may play quite differently.

The original runs used the earlier engine and simulation policies. The current runner enforces the released payout requirements. Its results will differ from these historical figures.
