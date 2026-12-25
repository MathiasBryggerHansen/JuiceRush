# How often can players Pump?

I would playtest **5, 20, 80, 320 and 1,280 coins** per fruit, one saved Pump use every four spins and a choice of maximum tier. In the strategic runs this produced **4.96, 5.03 and 5.00** meaningful Pumps in Levels 1–3. The same prices on their own allowed nearly twice the intended pace by Level 3. The final section checks a way to keep the later levels beatable.

The target is **five meaningful Pumps in 20 regular spins**. One Pump counts once when the purchased fruit on the reel gain at least two tiers in total. Two Tier 1 purchases and one two-tier jump both qualify. Free growth, the three upgrade choices and challenge spins add nothing to this count. The three opening free spins do count toward the 20 turns.

## What changed in the simulations

The game still starts at 260 coins. A paid spin starts at 21. The main comparisons keep the same juice costs, payouts, score targets, tasks, challenges and lives. Prices below apply per fruit, once at its destination tier.

| Pricing | Tier 1 | Tier 2 | Tier 3 | Tier 4 | Tier 5 |
|---|---:|---:|---:|---:|---:|
| Deployed at revision dbd0f55 | 25 | 75 | 225 | 675 | 2,025 |
| Local draft in Level 1 | 5 | 11 | 21 | 32 | 42 |
| Proposed | 5 | 21 | 84 | 336 | 1,344 |
| Round | 5 | 20 | 80 | 320 | 1,280 |
| Steep | 5 | 125 | 300 | 1,200 | 4,800 |

The proposal multiplies ¼, 1, 4, 16 and 64 by 21 and rounds each fee to a whole coin. The round version starts at 5 and quadruples exactly. Only the local draft changes prices between levels. It charges ¼, ½, 1, 1½ or 2 current base tickets per fruit, rounded to the nearest coin. Steep is a stress test chosen from a pilot to bring early use near five using prices alone.

**Bank** uses the round fees and grants one Pump use at the start and one after every four regular spins. Unused uses carry over. Players can spend them on consecutive turns. Every purchase still costs coins and juice.

**Bank with tier choice** uses the same rules. This player saves uses for purchases gaining at least two tiers. If no full purchase qualifies, the player tries progressively lower maximum tiers for the reel. This changes both the player's selectivity and the available controls. The five-use supply limits the average by design. The experiment tests whether players can use those opportunities and still clear levels.

## How to read the results

Each scenario used the same 512 Normal starts, seeds 129–640, separate from the 128 pilot starts. The [player](tests/player.ts) chooses lines, locks, Pumps and challenges using visible information, preserves juice reserves and covers the selected ticket before buying. The strategic version also ranks upgrades, reels and cards using the existing [upgrade preferences](tests/run-balance.ts). The second version takes the first offer and first empty reel to check how much the result depends on these decisions.

L1–L3 and L4–10 are meaningful purchases per 20 regular spins played. Later levels include only runs that reached them. L4–10 pools turns, so earlier levels in that group have more weight. Each percentage uses all 512 starts. Press records spending at least one life. Broke means the player could no longer pay for a spin after exhausting lives. Missed goals are separate. These are player models, not estimates of human win rates.

## Strategic upgrades and cards

| Prices or rule | L1 | L2 | L3 | L4–10 | Press by L3 | Broke by L3 | Clear L3 | Win run |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Deployed | 4.76 | 6.78 | 8.53 | 9.90 | 52.3% | 9.2% | 77.0% | 27.9% |
| Local | 5.96 | 9.01 | 9.95 | 9.81 | 3.1% | 0.0% | 88.1% | 34.4% |
| Proposed | 5.88 | 8.97 | 9.90 | 9.86 | 6.1% | 0.0% | 88.9% | 32.4% |
| Round | 5.87 | 9.00 | 9.88 | 9.84 | 4.9% | 0.2% | 88.5% | 33.4% |
| Steep | 4.97 | 5.68 | 6.89 | 9.69 | 52.7% | 4.9% | 77.1% | 25.2% |
| Bank | 4.42 | 4.98 | 4.92 | 4.85 | 5.1% | 0.4% | 87.9% | 17.4% |
| Bank with tier choice | 4.96 | 5.03 | 5.00 | 5.00 | 4.1% | 0.0% | 88.1% | 16.8% |

## First upgrade and first card

| Prices or rule | L1 | L2 | L3 | L4–10 | Press by L3 | Broke by L3 | Clear L3 | Win run |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Deployed | 4.76 | 6.01 | 6.95 | 8.92 | 68.6% | 16.0% | 58.6% | 7.4% |
| Local | 5.96 | 9.31 | 10.00 | 9.32 | 3.9% | 0.4% | 82.4% | 12.5% |
| Proposed | 5.88 | 9.14 | 9.76 | 9.31 | 9.8% | 0.8% | 81.3% | 10.2% |
| Round | 5.87 | 9.13 | 9.79 | 9.28 | 9.6% | 0.6% | 79.3% | 10.7% |
| Steep | 4.97 | 4.81 | 4.59 | 7.70 | 66.0% | 10.4% | 55.3% | 5.3% |
| Bank | 4.42 | 5.01 | 4.93 | 4.88 | 8.2% | 0.4% | 72.9% | 3.3% |
| Bank with tier choice | 4.96 | 5.03 | 5.00 | 5.00 | 10.0% | 0.4% | 71.7% | 2.7% |

## All ten levels with strategic upgrades

| Level | Deployed | Proposed | Round | Bank | Bank with tier choice | Entrants with tier choice |
|---|---:|---:|---:|---:|---:|---:|
| 1 | 4.76 | 5.88 | 5.87 | 4.42 | 4.96 | 512 |
| 2 | 6.78 | 8.97 | 9.00 | 4.98 | 5.03 | 504 |
| 3 | 8.53 | 9.90 | 9.88 | 4.92 | 5.00 | 482 |
| 4 | 10.29 | 10.52 | 10.49 | 4.90 | 5.00 | 451 |
| 5 | 10.78 | 10.63 | 10.62 | 4.85 | 5.00 | 414 |
| 6 | 10.50 | 10.20 | 10.21 | 4.88 | 5.00 | 368 |
| 7 | 10.22 | 9.65 | 9.66 | 4.85 | 5.00 | 312 |
| 8 | 9.22 | 9.59 | 9.51 | 4.85 | 5.00 | 256 |
| 9 | 8.62 | 8.91 | 8.79 | 4.79 | 5.00 | 185 |
| 10 | 8.42 | 8.11 | 8.26 | 4.76 | 5.00 | 136 |

## Waiting until spin 11

The player skipped Pump on the first ten turns, including the three free spins. The strategy and opening board were otherwise unchanged. The high-price column counts runs with at least one actual purchase over 200 coins, so unaffordable quotes do not enter that count.

| Level 1 result | Meaningful Pumps | Runs with a purchase over 200 | Median total Pump spend | Median final wallet |
|---|---:|---:|---:|---:|
| Deployed | 3.18 | 215 / 512 (42.0%) | 400 | 302 |
| Round | 4.31 | 16 / 512 (3.1%) | 150 | 618 |
| Bank with tier choice | 4.84 | 12 / 512 (2.3%) | 120 | 644 |

By spin 11, a player who waited has three uses saved. With tier choice, this player averaged 1.64 purchases at a lower ceiling in Level 1. Leftover uses helped lift Level 2 to 5.13 meaningful Pumps. No between-level choices affect the Level 1 comparison.

## What happens later

The proposed prices make a two-tier Pump affordable on 19.97, 19.92 and 19.92 turns per 20 in Levels 1–3, before the strategic player filters for value and juice reserves. Even when requiring three tiers to count, this player bought 6.37 such Pumps per 20 turns across the three levels. Price alone leaves considerable room to Pump more often than the target.

With saved uses and tier choice, 451 of 512 strategic runs cleared Level 3. Only 86 cleared Level 10. Of 365 later losses, 251 missed only score, 86 missed only tasks, and 28 missed both. No run exhausted its lives. Fewer purchases slowed the growth of the reels and reduced opportunities to spend coins. The median wallet after Level 3 was 2,872 coins against median Pump spending of 405 that level. Extra coin sinks remain a separate design question.

I repeated the same strategic runs with lower score goals only in Levels 4–10. All first-three-level results matched seed for seed. The new goals also affect score milestones and the player's planning.

| Late score goals | L4–10 meaningful Pumps per 20 turns | Full clears | Full clear rate |
|---|---:|---:|---:|
| Unchanged | 5.00 | 86 | 16.8% |
| 75% of present goals | 5.00 | 130 | 25.4% |
| 50% of present goals | 5.00 | 208 | 40.6% |

I would playtest 75% if keeping roughly the deployed full-clear rate of 27.9% is desirable. The 50% case is a sensitivity check. It puts the Level 4 goal below Level 3. These follow-ups reuse the comparison seeds, so the exact percentages should be checked on new starts before tuning further.

## Reproduce

Run the following PowerShell commands in this checkout. The [study runner](tests/pump-study.mjs) writes per-seed results and summary tables under `.artifacts`. The Vite overrides apply only to the study. No game save or live deployment changes.

```powershell
$env:OFFSET = 128
node tests/pump-study.mjs 512 deployedRanked localRanked proposedRanked roundRanked steepRanked bankRanked flexibleRanked
node tests/pump-study.mjs 512 deployed local proposed round steep bank flexible
node tests/pump-study.mjs 512 delayedLive delayed delayedBankRanked score75Ranked score50Ranked
```
