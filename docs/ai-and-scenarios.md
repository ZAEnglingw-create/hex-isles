# AI Strength & Scenario Balance — Measured Results

All numbers come from bot-vs-bot games run with `sim/simulate.ts`. Seats rotate every game
to average out first-player advantage. The rules engine reported **zero errors** in every
batch, about 5,000 games in total.

## 1. Strength ladder (Classic Isle)
| Match-up | Games | Result | "Fair share" |
|---|---|---|---|
| Hard vs Medium vs Easy | 400 | Hard **49.0%**, Medium **40.5%**, Easy **10.5%** | 33.3% each |
| Hard vs Medium vs Medium | 300 | Hard **38.3%** | 33.3% |
| Medium vs Easy vs Easy | 300 | Medium **56.7%** | 33.3% |
| Hard vs Medium (2 players) | 300 | Hard **53.7%** | 50% |

**What this means for you:**
- **Easy** is a gentle opponent for learning. It plays reasonable openings but makes noisy choices and gives away trades.
- **Medium** plans builds, counts cards from public events and plays a solid, steady game.
- **Hard** is clearly better than Medium but not crushing: in a 3-player game it wins about
  38% against two Mediums instead of 33%. Against two Hard bots, expect a real fight.

### What makes each level different
| Feature | Easy | Medium | Hard |
|---|---|---|---|
| Random noise in decisions | ±45% | ±8% | none |
| Build-goal planning with turns-to-afford estimates | ✓ | ✓ | ✓ |
| Card counting for Monopoly / trade targeting | – | ✓ | ✓ |
| Targets the leader with the robber | – | partly | ✓ (also counts likely hidden VP) |
| Refuses trades with a near-winner | – | at target−2 VP | at target−3 VP |
| Blocks spots opponents are racing for | – | – | ✓ |

### Personalities (4 Medium bots, 300 games)
Builder 28.7%, Balanced 25.3%, Explorer 23.0%, Merchant 23.0% (fair share 25%). All
personalities are competitive, so the choice changes play *style* more than strength.

### Monte Carlo search experiment (not shipped)
I built a Monte Carlo look-ahead for Hard: it tries each top candidate move in many sampled
futures, re-sampling hidden cards, dice and deck order each time. Results over 120–200 games:
- Search for **starting placement only**: 40% (no clear gain over heuristic Hard).
- Search for **robber placement only**: 37.5% (no gain).
- Search for **every main-turn decision**: 33% after fixing a horizon-bias bug (9% before the fix).

The search is slower (about 10 s per game versus 0.1 s) and not stronger. The likely reason is
that rollouts use the Medium policy, so short simulations mostly measure Medium's own play. It
stays in `src/ai/montecarlo.ts` for future work (a learned evaluation function, or longer
rollouts in a worker). The game itself uses the heuristic Hard bot.

## 2. Scenario balance (Medium bots in every seat)
| Scenario | Players | Avg game length | Wins by seat order (1st → last) | Verdict |
|---|---|---|---|---|
| Classic Isle | 3 | 61 turns (20 rounds) | 33.7 / 37.0 / 29.3 % | fair |
| Classic Isle | 2 | 60 turns (30 rounds) | 51.0 / 49.0 % | fair |
| Balanced Isle | 3 | 59 turns (20 rounds) | 35.7 / 33.0 / 31.3 % | fair |
| Grand Isle | 4 | 62 turns (15 rounds) | 22.3 / 28.3 / 25.7 / 23.7 % | fair |
| Duel Isle (9 VP) | 2 | 51 turns (25 rounds) | 57.3 / 42.7 % | first player too strong |
| Duel Isle (10 VP) | 2 | 56 turns (28 rounds) | 53.8 / 46.3 % | acceptable (shipped) |

### How the original scenarios were designed
- **Balanced Isle:** an optimiser scores layouts on adjacent 6/8 (forbidden), touching equal
  numbers, clumps of the same terrain, uneven pips per resource, spots above 12 pips, and the
  spread of the 8 best spots. It takes the best of 300 random layouts, then runs 3,000 swap
  steps of hill-climbing.
- **Grand Isle:** a 24-hex island (rows 4-5-6-5-4) with 23 number tokens. The average stays
  near the official ~3.2 pips per tile, with only four red numbers. 11 VP keeps a 4-player
  game to about 15 rounds.
- **Duel Isle:** 16 hexes with 3 of each resource (less trading in 2-player games). Simulation
  showed 9 VP gave the first player 57% of wins, so the target was raised to 10.

### Running your own experiments
```bash
npx tsx sim/simulate.ts <scenario> <games> <seat list> [spiral|random|balanced]
# e.g. two Hard bots plus an Easy one on a balanced map:
npx tsx sim/simulate.ts classic 300 hard,hard,easy balanced
# personality tests:
npx tsx sim/simulate.ts grand 200 medium:builder,medium:explorer,medium:merchant,hard
```
New scenarios are a single entry in `src/scenarios/scenarios.ts` (land shape, tile pool,
number pool, harbors, VP target). The generator and simulator work on them automatically.
