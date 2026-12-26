# Juice Rush · Half-price spins

Cheaper tickets made it much less common to run out of coins. Clear rates changed little. With pair locking on Hard, 226 fewer runs ended for lack of coins, yet only 17 more cleared Level 2. Most runs still missed the score or task target.

## What changed

Both modes now charge half the previous regular ticket, rounded up once after crossing fees and Free Ride discounts. Level 1 still includes three free spins. Its 17 paid spins cost **187 coins instead of 357**, saving 170 coins for players who finish the level.

Juice Press still grants three base tickets plus 18 coins before modifiers, so its Level 1 refill fell from 81 to 51 coins. Rain Check still refunds half a base ticket rounded up. Match payouts, challenge rules, Pump prices, starting coins and goals stayed the same.

## Results

Each cell compares the original price with the new price. Each row uses 2,048 starts per price. The balance is the median after Level 1 play, including early exits, before any clear bonus. Press use and coin failures cover the entire run. A coin failure means the player exhausted all lives and could no longer afford a spin.

| Mode | Pair locks | Level 1 balance | Used Juice Press | Coin failures | Cleared Level 1 | Cleared Level 2 | Cleared all 10 |
|---|---|---:|---:|---:|---:|---:|---:|
| Normal | Off | 224 → 393 | 19.5% → 2.0% | 40 → 1 | 76.8% → 76.8% | 63.9% → 64.1% | 15.0% → 15.2% |
| Normal | On | 410 → 578 | 6.0% → 0.7% | 4 → 0 | 94.0% → 94.1% | 90.8% → 91.0% | 47.4% → 48.2% |
| Hard | Off | 41 → 43 | 91.1% → 60.8% | 218 → 38 | 20.2% → 20.9% | 1.0% → 0.9% | 0% → 0% |
| Hard | On | 65 → 80 | 80.9% → 41.4% | 244 → 18 | 38.5% → 39.1% | 3.8% → 4.6% | 0% → 0% |

Both strategies select the green line, Pump every fourth turn when affordable, prioritize reducing Overflow risk, decline optional challenges and play forced ones. The second strategy also locks the first available adjacent matching pair on a coin line. Each uses the same upgrade and card preferences. The scripts react to the available balance, so the same seed can produce different purchases and later outcomes. These results describe scripted play.

## Reproduce the comparison

Run in PowerShell from the project root. The study uses seeds 3001–5048 and saves each run and level summary under `.artifacts/tickets-*.json`.

```powershell
$env:STYLES = 'pressure,combined'
$env:STUDY_ENGINE = 'f03d8fd'
node tests/normal-study.mjs 2048 3001
$env:STUDY_ENGINE = 'worktree'
node tests/normal-study.mjs 2048 3001
Remove-Item Env:STUDY_ENGINE, Env:STYLES
```
