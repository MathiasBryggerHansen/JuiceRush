# Juice Rush ticket prices with level payout targets

> Historical comparison using the previous upgrade prices. The released game uses the steeper curve and proportional upgrade stakes. See [Balance](README.md#balance) for updated results.

**Keep the current +6 price increase for the first playtest.** The steeper curve changed the outcome of only 42 of 2,048 paired Normal runs. Nineteen cleared only under current prices and 23 only under higher prices. All strategic losses on both curves came from missing the payout target. No strategic run used Press.

## Results for strategic play at ×1

| Metric | Current +6 | Proposed ~×1.5 |
|---|---:|---:|
| Normal clears | 1,360 / 2,048 (66.4%) | 1,364 / 2,048 (66.6%) |
| Hard clears | 929 / 2,048 (45.4%) | 938 / 2,048 (45.8%) |
| Normal runs needing a rescue sale | 13 | 27 |
| Highest stake bought after Level 2 | 82.6% | 79.6% |
| Highest stake bought after Levels 6–9 | 100% | 100% |
| Median Level 10 ticket spending | 1,974 | 14,474 |
| Median ending coins | 3,295,378 | 3,271,964 |
| Median ending wallet in base tickets | 43,938 | 4,674 |

Financial results and stake shares use Normal runs clearing the relevant level. The approximate 95% paired intervals for the change in clear rate are −0.43 to +0.82 percentage points on Normal and −0.13 to +1.01 on Hard. These measure variation across seeds for this strategy. Human play may differ.

The proposed curve charges an extra 32,220 base coins across a full run before discounts and surcharges. Across the 1,341 seeds clearing both Normal runs, the median decrease in ending coins was 32,220. By Level 10 the proposed base ticket costs 700 coins, so 20 spins cost 14,000 before modifiers. Just meeting the Normal target pays 128,000 coins. The gap helps explain why the added cost rarely affects a successful build.

## Cumulative clear rates

Each percentage uses all 2,048 strategic starts. A miss ends the run immediately after the level. Levels 1 and 2 have no score requirement.

| Level | Current price | Proposed price | Normal target | Current Normal | Proposed Normal | Current Hard | Proposed Hard |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | 21 | 21 | — | 100% | 100% | 100% | 100% |
| 2 | 27 | 30 | — | 100% | 100% | 100% | 100% |
| 3 | 33 | 45 | 1,000 | 98.9% | 99.0% | 95.9% | 96.0% |
| 4 | 39 | 65 | 2,000 | 97.2% | 97.4% | 90.8% | 91.0% |
| 5 | 45 | 95 | 4,000 | 94.1% | 94.1% | 83.8% | 83.9% |
| 6 | 51 | 140 | 8,000 | 90.4% | 90.4% | 75.5% | 75.8% |
| 7 | 57 | 210 | 16,000 | 84.2% | 84.5% | 65.7% | 66.1% |
| 8 | 63 | 315 | 32,000 | 78.4% | 78.7% | 57.7% | 58.2% |
| 9 | 69 | 470 | 64,000 | 72.8% | 72.9% | 51.6% | 52.0% |
| 10 | 75 | 700 | 128,000 | 66.4% | 66.6% | 45.4% | 45.8% |

## Other playstyles

These controls use the same first 512 seeds per curve. The strategic player cleared Normal 354 times on each curve on this subset, reproducing the earlier 69.1% estimate.

| Player | Current Normal | Proposed Normal | Current Hard | Proposed Hard |
|---|---:|---:|---:|---:|
| Plans tickets, takes first upgrade and card | 108 | 110 | 54 | 53 |
| Strategic without locks on regular spins | 68 | 68 | 31 | 29 |
| Strategic without routine Pump | 0 | 0 | 0 | 0 |
| Random decisions | 0 | 0 | 0 | 0 |

Random play needed Press in 49 vs 129 Normal runs. Financial failures rose from 3 to 21. The payout target eliminated the rest. The control illustrates the risk of adding pressure to weaker play, though it cannot predict beginner outcomes.

## Rules and reproduction

The [simulation](tests/run-balance.ts) uses 20 regular spins per level, including the three opening free spins, with every bet fixed at ×1. Only direct match coins from paid spins count toward score. Score resets each level. Free and challenge spins, task coins, Echo credits, refunds and sales can fund play. They do not contribute to score. Upgrade prices stayed fixed across curves. Each player takes the highest stake that leaves five next-level base tickets in reserve, or plays free. Press refills and reel effects tied to base prices scale with the tested curve.

The [strategic player](balance-study.md) plans lines, locks, Pump purchases and challenges, then ranks modules and cards. Decisions use the same heuristics regardless of distance to the target. Normal starts at 1,000 and Hard at 1,500 in Level 3. Both double each level. Because the goal does not change decisions, Hard is evaluated at the first missed Hard threshold on the same path. I checked this against 20 direct Hard simulations.

The current simulation includes proportional stakes and a separate Hard run. The earlier comparison held upgrade prices fixed and therefore describes a different economy.
