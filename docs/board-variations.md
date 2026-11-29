# Board Variations ("worlds") — Research and What Hex Isles Supports

## 1. Official base-game setups (verified against the rulebooks)
| Variation | What changes | Source | In Hex Isles |
|---|---|---|---|
| **Fixed beginner map** | Every tile, number disc and harbor is printed in a fixed position, the robber starts on the desert, and starting settlements are pre-placed | CATAN rulebook 2025, "Fixed Setup", pp. 4–5; 5th-edition almanac "Starting Set-up for Beginners" | **Beginner Isle** has the tiles, numbers and harbors exactly as printed. Starting settlements are still placed by the players, not pre-placed |
| **Variable setup** | Shuffle the frame pieces (harbors move with them), place hexes randomly, lay numbers A→R counter-clockwise from any corner, skipping the desert | 2025 rulebook p. 11; 5th-edition almanac "Set-up, Variable" | **Classic Isle**, number placement *Official spiral* |
| **Fully random numbers** | Numbers placed randomly, but 6 and 8 may not touch | 5th-edition almanac | Number placement *Random* |
| **Random harbor tokens** | 5th edition: shuffle harbor pieces onto the frame's harbor spots | 5th-edition almanac | Harbors *Official positions* (types shuffled) |

### The official fixed map (2025), as transcribed
```
row 1:            desert   fields 8   pasture 11
row 2:       hills 6   pasture 3   forest 4   mountains 9
row 3:  forest 10   fields 5   hills 12   forest 11   pasture 5
row 4:       fields 2   hills 9   mountains 4   forest 8
row 5:           mountains 6   fields 3   pasture 10
harbors (clockwise from top-left): 3:1, wool 2:1, 3:1, 3:1, brick 2:1, lumber 2:1, 3:1, grain 2:1, ore 2:1
```
Counts check: 4 forest, 4 pasture, 4 fields, 3 hills, 3 mountains, 1 desert, and the standard 18
numbers. No 6 or 8 touch. The exact edge each harbor sits on was read from the illustration, so
it is approximate to within one edge.

## 2. Larger official boards
| Board | Tiles | Status |
|---|---|---|
| 5–6 player extension | 30 hexes (6 forest, 6 pasture, 6 fields, 5 hills, 5 mountains, 2 deserts), 28 numbers, 11 harbors | **Large Isle**. Counts are from memory and not yet checked against the extension's rulebook |
| Seafarers scenarios | Islands and sea, with separate 3- and 4-player maps | Exact tile tables in `rules-reference.md`. To be built in the Seafarers phase |
| Traders & Barbarians, Treasures/Dragons/Adventurers, catan.com downloadable scenarios (Helpers, Frenemies, Oil Springs, etc.) | Extra rules, and most need Seafarers or Cities & Knights components | Not planned yet |

## 3. Community / house-rule variations
Fan sites (for example Catan Collector's "Lost Maps") publish many board shapes, such as world
maps, rings and archipelagos. Common house rules include *desert in the centre*, *balanced
number placement*, and *no equal numbers touching*. Hex Isles covers these with:
- **Desert:** *Random* / *In the centre*
- **Number placement:** *Balanced (calculated)*, an optimiser for fairness
- **Harbors:** *Anywhere on the coast*, evenly spaced around any island shape
- **Original shapes:** Grand Isle (24 hexes) and Duel Isle (16 hexes)

New shapes only need a land-coordinate list and tile/number/harbor pools in
`src/scenarios/scenarios.ts`.

## 4. Measured behaviour of each board (Medium bots, default points)
| Board | Players | Rounds | Wins by turn order (1st → last) |
|---|---|---|---|
| Beginner Isle | 3 | 19.8 | 37 / 34 / 29 % |
| Classic Isle | 3 | 20.3 | 39 / 33 / 28 % |
| Large Isle, 10 VP | 4 | 13.4 | 27 / 31 / 19 / 24 % |
| Large Isle, 12 VP (new default) | 4 | 15.9 | 29 / 27 / 19 / 26 % |
| Large Isle | 3 | 18.3 | 32 / 34 / 35 % |
| Grand Isle | 4 | 15.4 | 24 / 25 / 25 / 26 % |
| Duel Isle, 9 VP | 2 | 25.4 | 51 / 49 % |

Sources: [catan.com 2025 base rulebook](https://www.catan.com/sites/default/files/2025-03/CN3081%20CATAN%E2%80%93The%20Game%20Rulebook%20secure%20(1).pdf),
[catan.com 5th-edition rules & almanac](https://www.catan.com/sites/default/files/2021-06/catan_base_rules_2020_200707.pdf),
[catan.com expansions/scenarios](https://www.catan.com/expand_catan),
[Catan Collector map index (fan site)](https://catancollector.com/catan-maps),
[Wikipedia: Catan](https://en.wikipedia.org/wiki/Catan).
