# Juice Rush challenge stakes and Pump fees

**Playtest 25% ticket growth with linked Pump and module prices. Give coins half the profit multiplier of juice.** With these rules, the strategic player cleared Level 10 in 293 of 512 Normal runs (57.2%) and 206 of 512 Hard runs (40.2%). The deployed rules gave 356 Normal clears (69.5%) and 244 Hard clears (47.7%).

On Normal, 217 runs missed a level target and two ran out of coins before finishing a level. The median wallet among winners fell from 3,177,685 to 83,978 coins. The biggest remaining risk is how often players must gamble. Among the 329 runs reaching Level 10, the median was **19 mandatory Overflows in 20 regular spins**, the same frequency as the deployed rules. At a 95% stake, another Overflow followed 1,549 of 1,849 losses with a turn left in Level 10 (83.8%). Watch for fatigue during playtesting.

## What cheaper tickets change

All rows below use automatic stakes, Pump fees, the Drain refund and half the juice profit. The ticket-only experiment keeps the old pricing scale for Pump and module purchases. Press and other ticket-based effects follow the spin price. All other rows link every price to the same curve.

| Normal pricing | Level 10 ticket | Clear | Emergency Drain | Press | Pump blocked after loss | Top module stake after L9 |
|---|---:|---:|---:|---:|---:|---:|
| Current prices | 700 | 50.6% | 46.1% | 6.6% | 19.4% | 78.8% |
| 25% growth on tickets only | 156 | 52.7% | 24.2% | 2.3% | 17.2% | 80.9% |
| 35% growth on all prices | 313 | 56.1% | 26.0% | 3.7% | 8.4% | 84.7% |
| 25% growth on all prices | 156 | 57.2% | 18.4% | 2.3% | 3.9% | 94.2% |

With 25% growth across all prices, 100 seeds cleared only on the cheaper curve and 66 only at current prices. The estimated gain was 6.6 percentage points (approximate paired 95% interval +1.7 to +11.5). The 1.2 point gap between 25% and 35% growth is inconclusive (±4.5 points). Choose 25% for easier recovery or 35% to make the highest module stake less routine.

Drain and Press count runs using each at least once. The top module stake share uses Level 9 clears. Pump blockage counts the next regular turn in the same level after losing a mandatory Overflow. A useful Pump must pass the player's juice and value checks. It is blocked when none of those purchases fits alongside the selected ticket, even after dropping the voluntary reserve. Turns ending before planning a Pump stay in the denominator. The two linked curves at current and 25% pricing recorded 1,381/7,113 and 291/7,550 blocked turns respectively. These are event frequencies, so longer runs contribute more observations.

## How much to pay on a win

Each cell gives the Normal clear rate followed by the share of optional challenges accepted. Returns include the stake. For example, a 3× juice return pays 2× coins under the half-profit rule.

| Coin return | Current prices | 25% growth |
|---|---:|---:|
| Fixed 1.5× | 46.1% / 18.9% | 50.4% / 18.7% |
| Half the juice profit | 50.6% / 42.3% | 57.2% / 42.9% |
| Full juice multiplier | 56.6% / 53.6% | 62.9% / 54.3% |
| Inverse of best win probability | 40.4% / 0.0% | — |

The risk-averse player declined all optional offers at mathematically fair odds. A flat return also discouraged most offers. Half profit kept more offers attractive while retaining a meaningful drop in clears from the deployed rules.

## Additional checks

- At current prices, adding Pump fees and refunds alone gave 60.0% Normal clears. Adding only automatic coin stakes at 1.5× gave 54.9%. Together they gave 46.1%.
- With a flat 1.5× return, 35% growth gave 50.2% Normal clears, ticket-only 25% gave 49.2%, and a linear increase of six coins gave 48.2%.
- At 25% linked growth and 1.5×, halving Pump fees gave 53.1%, removing the refund gave 50.2%, and always declining optional challenges gave 44.7%. Hard with the standard fees and 1.5× gave 27.9%.

## Rules and method

- Use the same seeds 1–512 per configuration through Level 10. Normal and Hard retain their deployed score targets. Only direct matches on paid regular spins score. Challenge matches still pay coins.
- Use base tickets of 21, 26, 33, 41, 51, 64, 80, 100, 125 and 156 for the 25% curve. Round each level independently from 21 × 1.25 raised to the number of completed levels.
- Stake 50% of the wallet at Level 1, rising five percentage points per level to 95% at Level 10. Round down after crediting the triggering spin. Apply to every mandatory Overflow and accepted Legendary or Royal challenge. Existing juice rules remain in force. Debit the coins before the challenge and credit the rounded return on a win.
- Add 0.5, 1, 2, 4 or 8 base tickets per fruit upgraded by Pump to tiers 1–5. Charge once per purchased fruit at its final tier, rounded to the nearest coin. Drain adds half the actual accumulated coin fees on each sold fruit, rounded down, to its ordinary sale value. Free growth earns no refund.
- The strategic player uses visible information for lines, locks, tasks, Pump and ranked upgrades. It tries to keep three tickets after Pump and five next-level tickets after buying a module. It uses Drain in emergencies. Optional offers must pass the existing juice test and improve expected log wallet value before incidental match wins. This is one policy, not an estimate of human success rates.

## Reproduce

Run from the repository root. The study changes prices in memory and writes per-seed records to the ignored `.artifacts` directory. The control matched the existing ranked simulation on every visited level for all 512 seeds by coins, score and clear status.

```sh
node tests/pressure-study.mjs 512 live control hardControl fees stakes fixed half juice odds
node tests/pressure-study.mjs 512 ticketsOnly fixed half
node tests/pressure-study.mjs 512 medium fixed half
node tests/pressure-study.mjs 512 gentle fixed half juice hard hardHalf cheap noRefund decline
node tests/pressure-study.mjs 512 linear fixed
```

## Follow-up on Pump cadence and capacity tasks

The goal is roughly five meaningful Pumps per 20 regular turns. I counted a purchase gaining at least two tiers across the chosen reel, including two separate +1 upgrades. I excluded secondary free growth, emergency purchases immediately sold and challenge spins. Counts include the three free opening turns. This measures the size of an upgrade, not the value of its particular power.

On the live rules, at least one reel could gain two tiers on **87,191 of 94,660 turns (92.1%)** while leaving enough coins for the planned ticket. The player chose that size of upgrade 49,606 times (52.4%). Even a stricter three-tier definition gave 7.78 purchases per 20 turns. The proposed economy gave 7.58 at that higher threshold. I verified that the additional measurements reproduced the previous simulation results for every seed in both baselines.

### Results with the original Normal targets

All rows after the live game use the proposed economy above. Pump counts are averages per 20 regular turns. Overflow counts are medians for runs entering Level 10, so each row can have a different mix of survivors.

| Rules | Pumps | Gained 2+ tiers | Level 10 Overflows | Clear |
|---|---:|---:|---:|---:|
| Live game | 13.11 | 10.48 | 19 | 69.5% |
| Proposed economy | 12.62 | 10.13 | 19 | 57.2% |
| Proposed with single-tank rewards | 12.64 | 10.18 | 11 | 56.8% |
| Four-turn recharge | 4.73 | 4.64 | 19 | 25.8% |
| Recharge and single-tank rewards | 4.78 | 4.71 | 14 | 27.9% |
| Recharge and shared rewards | 4.80 | 4.74 | 6 | 29.3% |

Pump starts ready, holds one use, and recharges after four regular spins across level boundaries. Pump on turn 1 and the next opportunity is turn 5. The player may hold the charge. With recharge and shared rewards, each purchase gained 6.4 tiers on average, up from 3.3 in the proposed economy.

Capacity shifts all five Overflow thresholds for a fruit. There is no hard storage cap. Each single-tank reward adds 25% of the original thresholds to the completed task's fruit. Shared rewards also increase the tanks that receive that task's bonus juice. These increases persist and add together. They also affect the existing Legendary chance boost linked to Overflow. The player kept its original Pump ranking heuristic in all cases and did not explicitly pursue capacity.

### Suggested playtest for a four-turn pace

Give capacity only for completing a **Match task**. Each affected tank gains one full set of its original thresholds, including the task fruit and its bonus recipients. Without modifiers, the first warning moves from 200 to 400, then 600, and so on. The reward adds storage safety and keeps the existing task prizes. In this experiment a tank reached roughly 12 times its original thresholds on average by the end of Level 10, so the late game should be checked for excessive accumulation.

Use the four-turn recharge. Start the Level 3 payout target at 550 Normal or 825 Hard and keep doubling. Fewer purchases slowed the growth of scoring power, so I tuned these targets on the same 512 seeds to approach the previous proposed economy's difficulty. They need validation with human players.

| Difficulty | Level 10 target | Clear | Meaningful Pumps per 20 | Median Level 10 Overflows |
|---|---:|---:|---:|---:|
| Normal | 70,400 | 291/512 (56.8%) | 4.73 | 8 |
| Hard | 105,600 | 187/512 (36.5%) | 4.72 | 8 |

On Normal this produced 21,499 meaningful Pumps in 90,873 turns. A purchase gained 6.53 tiers across the reel on average. At a lower first target of 500, Match rewards produced 60.9% clears and 25% shared rewards on every task produced 63.7%.

```sh
node tests/pressure-study.mjs 512 live current
node tests/pressure-study.mjs 512 gentle proposed tanks fourth fourthTanks fourthShared
node tests/pressure-study.mjs 512 gentle halfTarget matchTanks matchNormal matchHard
```

## Keeping Pump available and risking existing fruit tiers

### Why Overflow repeats

Each tank gets an independent check based on its balance after Pump and before the regular roll. By default, the risk is 4%, 12%, 28%, 60% or 100% starting at 200, 500, 1,000, 2,000 or 5,000 juice. Three tanks at 1,000 each give a 62.7% chance that at least one check succeeds. The game resolves at most one playable challenge, checking the fullest tank first. New juice earned that turn stays safe. A loss consumes the pre-spin excess over the starting balance. A win returns that stake multiplied and gives bonus juice to other tanks. Challenge spins can produce Kiwi income too.

On the live rules 384 of 512 strategic runs entered Level 10. Median Kiwi income there was **106,995 juice**, compared with **26,775 spent on Pump**, 3,070 from collections and 2,381 from task prizes. These are separate medians across a full level including its challenge spins. Kiwi income alone exceeded Pump spending in 74.2% of those runs. At least one tank had a 100% check on 4,297 of 7,680 turns. The player explicitly values Kiwi locks. A different locking strategy could produce less juice.

The jump in Kiwi yield from 4 per neighbor at tier 3 to 60 and 200 at tiers 4 and 5 explains much of the late surplus. Under the proposed coin rules, changing just those final values to 8 and 16 reduced median Level 10 Overflows from 19 to 6, but also reduced clears from 57.2% to 35.4%. This was a diagnostic experiment. During each replay, the study reconciled total juice against collections, tasks, Kiwi, challenges, bonuses and Pump expenses for each visited level.

### Fruit tiers as collateral

The next comparison uses the proposed coin economy, current score targets and no Pump cooldown. A challenge pledges live physical copies of its primary fruit, including off-screen copies. Existing tiers stay active during the challenge. A win keeps them. A loss takes one tier from each pledged copy, reduces its refundable coin fees proportionally and gives no sale proceeds. The strongest copy uses its actual tier before any module effects. A fruit with no upgraded copies risks no tiers. The player kept the previous optional challenge acceptance rule without assigning a separate utility cost to a lost tier.

| What a loss costs in addition to the existing stakes | Normal clears | Meaningful Pumps per 20 | Median tiers lost in Level 10 | Median Level 10 Overflows |
|---|---:|---:|---:|---:|
| No tier loss | 293/512 (57.2%) | 10.13 | 0 | 19 |
| One tier from the strongest copy | 269/512 (52.5%) | 10.20 | 5 | 18 |
| One tier from every upgraded copy of that fruit | 114/512 (22.3%) | 10.54 | 48 | 7 |

The first penalty's change in clears was −4.7 percentage points with a paired approximate 95% margin of 4.7 points. About 90% of these lost tiers came from forced challenges. Tier loss creates rebuilding opportunities and does little to space purchases out.

### A flexible alternative to the recharge

I tested the single-copy stake with Match capacity rewards and a 550 starting target. Each Pump adds three price steps, each regular turn without Pump removes one step down to zero, and each step multiplies the coin fee by 1.5. The premium is nonrefundable. After a single purchase at base price the next four prices are 3.375×, 2.25×, 1.5× and 1× if the player waits. Repeated purchases stack the cost. No turn is locked.

The patient player demanded at least two extra tiers per price step above a two-tier minimum when a premium applied. It cleared 291/512 runs (56.8%), made 4.79 meaningful purchases per 20 turns and faced a median of five Overflows in Level 10. About 33% of purchases came fewer than four turns after the previous one. A two-tier purchase was affordable on 18 of 20 turns. The pacing depends heavily on strategy. With the original player's purchase rule, only 85/512 (16.6%) cleared. A gentler premium deserves testing before release.

```sh
node tests/pressure-study.mjs 512 live audit
node tests/pressure-study.mjs 512 gentle auditProposed oneTier allCopies
node tests/pressure-study.mjs 512 lowerKiwi auditProposed
node tests/pressure-study.mjs 512 gentle flexTanks flexEager
```

## Lower Kiwi production and one tier at risk, with no repeat fee

I replayed seeds 1–512 on Normal with unrestricted Pump timing. The player used its original purchase rule throughout. A meaningful Pump gains at least two tiers across a reel. The last two Kiwi values below are juice per neighbor at tiers 4 and 5. Tiers 1–3 stay at 1, 2 and 4. A lost Overflow or accepted Legendary or Royal challenge takes one tier from the strongest upgraded copy of its primary fruit, when available. A win leaves the tier intact.

| Rules | Kiwi 4 / 5 | Tier risk | Level 3 target | Clears | Meaningful Pumps per 20 | Level 10 entrants | Median Level 10 Overflows |
|---|---:|:---:|---:|---:|---:|---:|---:|
| Live | 60 / 200 | No | 1,000 | 356 (69.5%) | 10.48 | 384 | 19 |
| Live with just the two changes | 8 / 16 | Yes | 1,000 | 190 (37.1%) | 8.91 | 255 | 7 |
| Proposed coin economy | 60 / 200 | No | 1,000 | 293 (57.2%) | 10.13 | 329 | 19 |
| Proposed coin economy | 60 / 200 | Yes | 1,000 | 269 (52.5%) | 10.20 | 315 | 18 |
| Proposed coin economy | 16 / 48 | Yes | 1,000 | 173 (33.8%) | 9.03 | 240 | 8 |
| Proposed coin economy | 8 / 16 | No | 1,000 | 181 (35.4%) | 8.59 | 245 | 6 |
| Proposed coin economy | 8 / 16 | Yes | 1,000 | 166 (32.4%) | 8.65 | 242 | 6 |
| Proposed coin economy | 8 / 16 | Yes | 550 | 290 (56.6%) | 8.51 | 370 | 6 |
| Proposed coin economy plus Match capacity rewards | 8 / 16 | Yes | 550 | 327 (63.9%) | 8.49 | 392 | 0 |

With just the two changes to live rules, the player made 39,616 meaningful purchases in 88,880 turns, or one every 2.24 turns. All 322 failed runs missed a target. Median Level 10 Kiwi production fell from 106,995 to 3,475. The player lost a median of three tiers in Level 10.

In the proposed coin economy, lower Kiwi production accounted for most of the decline in Overflows. At 8 / 16 and the 1,000 target, the extra effect of tier loss on clears was −2.9 percentage points (paired approximate 95% margin ±5.1 points). Among the 184 seeds that reached Level 10 both before and after the two changes, 91.3% experienced fewer Overflows.

For a playtest close to the proposed economy's previous 57.2% clear rate, use 8 / 16 with the 550 target doubling each level and leave out capacity rewards. A meaningful Pump was affordable on 18.20 turns per 20 and chosen on 8.51. In Level 10 alone the player averaged 6.14 meaningful Pumps. Adding the previous Match capacity rewards eliminated Overflow entirely for 92.6% of Level 10 entrants. These are results for one strategy, which retains its original optional challenge rule even when a tier is at risk.

```sh
node tests/pressure-study.mjs 512 liveLowerKiwi liveTier
node tests/pressure-study.mjs 512 moderateKiwi oneTier
node tests/pressure-study.mjs 512 lowerKiwi auditProposed oneTier tier550 tierTanks
```

## Optional bets with an upgrade at risk

The comparison uses the proposed coin stakes and half-profit returns, Kiwi 1/2/4/8/16, a 550 Normal target doubling from Level 3, ordinary Pump fees with no repeat surcharge, and no capacity rewards. Every loss costs one tier from the strongest upgraded copy of the primary fruit when one exists. Overflow is mandatory and grants no extra tier on a win. Optional wins grant the specified tiers to the strongest copy with room, then to the next eligible copy. Newly granted tiers create no extra Drain refund.

The original player required a separate improvement in both coin and juice utility. The new player searches all legal lines and locks for the highest success chance, then weighs the expected change in log wallet and log juice, the original low-juice penalty and the expected value of tiers gained or lost. It accepts if the sum is positive. Each tier is valued by its Pump replacement cost in each resource relative to the available balance, using log(1 + cost / (1 + balance)). A change from tier 4 to tier 5 uses the difference between their values. The player knows the visible tiers and the price of replacing them before accepting. It does not see future rolls. It ignores incidental matches, bonus drops and future synergies in this choice. The valuation is a heuristic.

### Results on the same 512 Normal seeds

| Player and reward | Legendary accepted | Royal accepted | All optional accepted | Level 10 clears |
|---|---:|---:|---:|---:|
| Old player, no reward | 41.0% | 1/67 | 40.8% | 290 (56.6%) |
| Combined coin and juice utility, ignores tiers | 50.2% | 1/67 | 49.8% | 318 (62.1%) |
| Values tier losses, no reward | 41.6% | 0/63 | 41.3% | 310 (60.5%) |
| Values losses and fixed +1 Legendary, +2 Royal | 57.3% | 10/91 | 56.9% | 339 (66.2%) |
| Values losses and difficulty-scaled rewards | 62.7% | 11/83 | 62.3% | 346 (67.6%) |

With the same 9,918 offers seen by the player who valued tier losses without a reward, the risk of losing a tier changed 798 accepts to declines. With fixed rewards, the risk changed 947 decisions to declines on 10,062 offers. On those same offers, removing the upside while keeping the risk would have eliminated 1,556 accepts.

For scaling, use the larger of the fixed prize and the rounded-up loss-to-win odds, so 25% success gives three tiers and 20% gives four. This balances tier counts before rounding or minimums. Tiers have different values. The scaled rule gained seven clears over fixed rewards, a difference of 1.4 percentage points with a paired approximate 95% margin of 3.8 points.

Under fixed payouts the player won 71.1% of accepted offers and gained 4,075 tiers from optional wins against 1,654 lost on optional bets. Overflow took another 5,344. Across all challenges this was a net loss of 5.7 tiers per start. Median Level 10 Overflows stayed at six. The player bought 8.62 meaningful Pumps per 20 regular turns. Halving and doubling the modeled tier value gave 54.2% and 61.4% acceptance, respectively.

### Comparing rewards on identical offers

I extended the fixed-reward run to 1,536 seeds and recalculated each choice under alternate rewards before playing the fixed version. The first 512 reproduced every recorded level of the original fixed-reward run. The additional 1,024 gave 65.3% clears and 57.1% optional acceptance.

| Reward | Legendary accepted out of 30,184 | Royal accepted out of 279 |
|---|---:|---:|
| No tier reward | 12,591 (41.7%) | 5 (1.8%) |
| +1 Legendary, +2 Royal | 17,338 (57.4%) | 30 (10.8%) |
| Scaled with difficulty | 18,855 (62.5%) | 32 (11.5%) |
| +3 Royal | — | 46 (16.5%) |
| +4 Royal | — | 61 (21.9%) |

These are decisions on identical offers. Only the fixed rule determined later boards and run outcomes in this replay. Across 1,536 starts the fixed rule gave 1,008 clears (65.6%). The chance of accepting a Royal offer remained low even with larger tier prizes. The sample contains only 279 Royal offers, so treat small differences cautiously.

```sh
node tests/pressure-study.mjs 512 lowerKiwi oldBets jointBets downside fixedTiers scaledTiers lightTiers heavyTiers
node tests/pressure-study.mjs 1536 lowerKiwi replayOffers
```

### Royal coin and juice payouts

I kept the same 279 Royal offers across 1,536 runs and priced every win at +3 tiers. Only profit above the returned stake changes. For example, doubling the profit on a 10× gross return gives 19×. Losses, odds and incidental rewards stay fixed.

| Profit on a Royal win | Accepted | Levels 1–5 | Levels 6–10 |
|---|---:|---:|---:|
| Original | 46/279 (16.5%) | 24.5% | 11.6% |
| Double coins | 57/279 (20.4%) | 30.2% | 14.5% |
| Double juice | 60/279 (21.5%) | 33.0% | 14.5% |
| Double both | 76/279 (27.2%) | 42.5% | 17.9% |
| Triple both | 97/279 (34.8%) | 52.8% | 23.7% |
| Quadruple both | 112/279 (40.1%) | 61.3% | 27.2% |
| Quadruple coins only | 76/279 (27.2%) | 42.5% | 17.9% |

The original +2 Royal replay still determined all later game states. I verified that the underlying level records matched all 1,536 previous runs and the +3 baseline matched the previous 46 decisions to accept. These figures measure willingness to accept, without measuring changes to later wallets, Overflow or completion. Reproduce with `node tests/pressure-study.mjs 1536 lowerKiwi royalPrices`.

### Royal with fresh Blueberries and smaller stakes

**Playtest a fixed 50% of Blueberry juice and 50% of coins on Royal.** Keep the original multipliers, +3 tiers on a win and a one-tier loss from the strongest upgraded Blueberry if one exists. If all copies are fresh, there is no tier to lose. Fresh Blueberry wins can trigger Royal under the same below-45% difficulty rule, with an 8× minimum juice return. Overflow stays mandatory and cannot become Royal. Legendary and Overflow stakes are unchanged. The smaller wagers reduce both what the player can lose and the amount returned on a win.

The following comparisons play out all ten levels or until failure on the same 512 Normal seeds. The original proposed stakes are 80% of Blueberry juice and 50–95% of coins. All rows use the +3 Royal tier reward.

| Royal eligibility and stakes | Royal offers taken | Fresh offers | Level 10 clears |
|---|---:|---:|---:|
| Upgraded matches, original stakes | 14/89 (15.7%) | 0 | 340/512 (66.4%) |
| All matches, original stakes | 17/97 (17.5%) | 9 | 339/512 (66.2%) |
| All matches, 50% each | 57/96 (59.4%) | 9 | 340/512 (66.4%) |
| All matches, 50% each and triple profit | 79/92 (85.9%) | 9 | 343/512 (67.0%) |

Across 1,536 starts with 50% stakes and standard returns, the player saw 313 Royal offers, accepted 185 and won 67. Fresh matches contributed 45 offers, of which 36 were accepted. The player gained 201 tiers and forfeited 100 through Royal. The 1,024 additional starts reproduced 59.0% acceptance and 66.5% clears. The first 512 reproduced every level record from the smaller run.

| Alternative on those same 313 offers | Accepted |
|---|---:|
| Original stakes | 61 (19.5%) |
| Original stakes with no tier loss | 86 (27.5%) |
| Cap both stakes at 70% | 98 (31.3%) |
| Cap both stakes at 60% | 138 (44.1%) |
| 50% each | 185 (59.1%) |
| 50% each with no tier loss | 277 (88.5%) |
| 50% each and triple profit | 281 (89.8%) |

The caps never increase an earlier level's smaller coin stake. Only the 50% rule with standard returns determined later boards in this comparison. All changes are confined to the simulator.

```sh
node tests/pressure-study.mjs 512 lowerKiwi upgradedRoyal freshRoyal royal50 royal50Triple
node tests/pressure-study.mjs 1536 lowerKiwi royalCompare
```
