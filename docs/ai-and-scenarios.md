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
> **Correction (Ver3):** earlier versions of this report showed "wins by seat order" figures that
> were wrong. A simulator bug read the wrong player as the one who went first. The table below uses
> the fixed statistic. Win rates, game lengths and AI strength figures were not affected.

| Scenario | Players | Avg game length | Wins by turn order (1st → last) | Verdict |
|---|---|---|---|---|
| Classic Isle | 3 | 61 turns (20 rounds) | 39 / 33 / 28 % | first player has a small edge (known in the original game too) |
| Beginner Isle | 3 | 59 turns (20 rounds) | 37 / 34 / 29 % | same pattern |
| Classic Isle | 2 | 60 turns (30 rounds) | 51 / 49 % | fair |
| Grand Isle | 4 | 62 turns (15 rounds) | 24 / 25 / 25 / 26 % | fair |
| Large Isle (12 VP) | 4 | 64 turns (16 rounds) | 29 / 27 / 19 / 26 % | roughly fair (±3% noise) |
| Duel Isle (9 VP) | 2 | 51 turns (25 rounds) | 51 / 49 % | fair, so the target is back to 9 |

## 3. Longer games: how high can the winning target go?
Classic Isle, 3 Medium bots, 200 games per row. "Finished" means someone won within 400 turns.

| Target | Standard pieces (5 settlements, 4 cities, 15 roads) | Extended pieces (7 / 6 / 20) |
|---|---|---|
| 10 | 20.4 rounds, 100% finished | — |
| 11 | 22.5 rounds, 100% | — |
| 12 | 24.5 rounds, 100% | — |
| 13 | 26.6 rounds, 100% | — |
| 14 | 28.2 rounds, 100% | 27.8 rounds, 100% |
| 15 | 30.4 rounds, 99% | — |
| 16 | 32.3 rounds, **85%** (games stall) | 30.7 rounds, 100% |
| 18 | 34.2 rounds, **33%** | 34.7 rounds, 95% |
| 20 | — | 36.5 rounds, **55%** |

**Why games stall:** with standard pieces, buildings can earn at most 13 points (4 cities + 5
settlements). Anything higher depends on Longest Road, Largest Army and the 5 VP cards, which may
already be taken or drawn.

**Results by player count:** 2 players at 12 VP: 36 rounds; at 14 VP: 40 rounds, both fair (50/50).
4 players on Grand Isle at 13 VP: 18 rounds; at 15 VP: 21 rounds, 92% finished.

**Does skill matter more in longer games?** Hard vs Medium vs Easy:

| Target | Hard | Medium | Easy |
|---|---|---|---|
| 10 | 49% | 40% | 11% |
| 12 | 50% | 38% | 12% |
| 14 | 54% | 36% | 9% |
| 18 (extended pieces) | 49% | 39% | 9% |

Longer games reward the stronger player slightly more, up to about 14 points.

**What the game allows (Ver3):** the *Points to win* slider goes up to **15** with standard
pieces, or **18** with *Extended pieces*. Each extra point adds roughly 2 rounds for 3 players.
Recommended long game: **13–14 points** (about 27–28 rounds instead of 20).

### How the original scenarios were designed
- **Balanced Isle:** an optimiser scores layouts on adjacent 6/8 (forbidden), touching equal
  numbers, clumps of the same terrain, uneven pips per resource, spots above 12 pips, and the
  spread of the 8 best spots. It takes the best of 300 random layouts, then runs 3,000 swap
  steps of hill-climbing.
- **Grand Isle:** a 24-hex island (rows 4-5-6-5-4) with 23 number tokens. The average stays
  near the official ~3.2 pips per tile, with only four red numbers. 11 VP keeps a 4-player
  game to about 15 rounds.
- **Duel Isle:** 16 hexes with 3 of each resource (less trading in 2-player games). With the
  corrected statistic, 9 VP is fair (51/49).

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
