# Normal Level 1 and Overflow

**The planner overstates how forgiving the opening is.** All 512 starts shared with the earlier study reproduced the same Press usage, meaningful Pump counts and clears. Changing the decisions while keeping the same game and seeds made a much bigger difference than rounding the prices.

## Same deployed rules, different choices

I ran 1,024 Normal starts per strategy on revision dbd0f55, seeds 129–1,152. Each percentage counts runs, including those that ended early. These are decision rules, not observations of human players.

| Strategy | Used Press | Forced Overflow | Cleared Level 1 |
|---|---:|---:|---:|
| Full planner | 12.5% | 5.5% | 95.8% |
| Default three lines | 69.3% | 2.8% | 45.5% |
| Always take the Juice Line | 81.5% | 8.5% | 34.5% |
| Juice Line and lock a visible pair | 64.7% | 6.0% | 59.1% |
| Juice Line and react to tank pressure | 82.5% | 6.9% | 34.9% |

The planner compares all ten line combinations, legal lock sets, tasks, Pump value and challenge odds. The simpler players buy the most tiers they can afford on turns 4, 8, 12, 16 and 20 while covering the current spin. They decline optional offers and use the same lines without locks for forced recovery. The pair player holds the first adjacent matching pair available on a coin line. The pressure player also tries to lower visible risk on any turn, favoring the greatest combined reduction in the tanks’ displayed rates. All purchases use automatic whole-reel upgrades.

## When the wallet prevents relief

The first pressure threshold is 200 juice. At 225, automatic upgrading can select Tier 3, which costs 225 coins for one fruit on the deployed version. A reel with two other Tier 1 purchases costs 275 coins. The opening wallet is 260.

In the pressure strategy, 254 runs had a tank at risk before a purchase. In 192 of those runs (75.6%), at least once there was a reel that would reduce a risk rate, yet every such reel cost more than the wallet held. That rises to 199 runs when reserving the current ticket. A blocked purchase is different from a forced challenge. The game forced Overflow in 71 runs and the player lost at least one recovery in 63.

Of 845 runs that needed a Press, 815 used their first one before any forced Overflow. In a separate Juice Line control, taking the coin stake and return out of forced recovery reduced Press use from 835 to 827 of 1,024 runs. The expensive upgrades create pressure even before a challenge fires.

## Separate prices, starting coins and goals

The same pressure strategy played all four combinations below. Lower fees are 5, 20, 80, 320 and 1,280 coins. The larger opening wallet covers 17 paid spins at 21 coins each. No charge limit, manual tier choice or change to Overflow stakes was applied.

| Starting coins | Fees | Used Press | Relief blocked at least once | Cleared 300 points and 4 tasks |
|---:|---|---:|---:|---:|
| 260 | Deployed | 82.5% | 18.8% | 34.9% |
| 357 | Deployed | 73.6% | 15.9% | 37.2% |
| 260 | Lower | 31.4% | 3.8% | 38.4% |
| 357 | Lower | 9.6% | 2.0% | 38.6% |

Under deployed rules, 374 runs missed only score, 80 missed only tasks, 204 missed both and 9 went broke before the last spin. The other 357 cleared. Cheaper Pumps and 357 starting coins gave 5.12 meaningful Pumps per start, counting a gain of at least two tiers across the reel. The score and task gates still blocked most runs.

With the larger wallet and cheaper Pumps, the pressure player would meet **200 points and 3 tasks in 61.1%** of starts, or **150 points and 3 tasks in 73.5%**. The pair player would clear 83.9% and 90.1% respectively. These goal comparisons re-score the same runs, since those two strategies do not consult the goals. They measure Level 1 only. More starting coins also increase percentage-based stakes, and reducing goals affects upgrade milestones.

## Reproduce

Run `node tests/opening-study.mjs 1024 129`. The [runner](tests/opening-study.mjs) loads the engine and planner directly from the tested Git revision. Results are saved under `.artifacts`. No live rules or saves are changed.
