# Claude's Archipelago — a Seafarers map designed and playtested by AI

*Claude's Isle* (base game) was picked from generated islands. *Claude's Archipelago* goes further:
the map is built around a design idea, and the details are then searched and playtested with
thousands of bot games. It uses only Seafarers rules that are already in the game: ships, the
pirate, gold fields, the island bonus and fog spaces. No new rules are needed.

## The design idea
- **Rotational fairness.** The board is made of identical slices: three slices turned 120°
  apart with 3 players, two halves turned 180° with 4 players. Every home island has the same
  shape, the same numbers in the same places and the same harbor positions.
- **Each home island has its own character.** Resources are rotated from slice to slice
  (brick → lumber → wool → grain → ore). One island is rich in wood where the next is rich in
  wool, so the islands produce the same amount of different goods. Trading matters, and the
  2:1 harbors rotate with them.
- **A fogged lagoon.** A desert crater sits in the centre (the robber starts there), ringed by
  fog. The fog hides two gold fields, some land and some open sea. Land discovered in the fog
  forms new islands, and the first settlement on each earns the island bonus.
- **Treasure islets** lie in open water between the home islands, often with a gold field: +2 VP
  for the first settlement on each.
- Everyone starts on the home islands (on one or two of them). Win at 13 VP.

## How it was made
The generator is `src/scenarios/archipelago.ts`; the designer is `sim/design-archipelago.ts`.

1. **Generate (400 maps per player count).** Each map grows one home island next to the lagoon
   and copies it into every slice. Islets are placed where no island touches another, and fog
   arms are added to the lagoon. Terrain covers every resource on each home island. Numbers never
   put a 6 next to an 8 anywhere, and a home island gets at most one 6 or 8. Harbors (9 with 3
   players, 10 with 4) never share a corner.
2. **Screen by calculation.** Rank by how evenly the five resources are supplied over the whole
   board, and by how strong the best building spot is.
3. **Playtest (40 maps × 60 games each player count).** Medium bots with different strategies
   play every map: Aggressive Expansion, Aggressive Trading and Aggressive Building, plus an
   all-Medium bot with 4 players. Seats and strategies are rotated. Each map is scored on:
   - fairness between seats
   - fairness between strategies (no single plan should dominate)
   - game length: about 23 rounds with 3 players, 19 with 4
   - the fog must actually get explored, and islands must get settled
   - every game must finish with no rule errors
4. **Confirm (the best 6 × 300 games each player count)** and freeze the winners in
   `src/scenarios/claudeArchipelago.ts`.

## Results
The winners: **seed 1152** for 3 players and **seed 356** for 4 players. The early leaders also won
the 300-game confirmation round.

| 300 games each | 3 players | 4 players |
|---|---|---|
| Wins by turn order (all Medium) | 31 / 32 / 36 % | 20 / 23 / 26 / 31 % |
| Wins by strategy (Expansion / Trading / Building / all-Medium) | 35 / 28 / 37 % | 34 / 26 / 20 / 20 % |
| Average length | 22.9 rounds | 19.5 rounds |
| Fog explored per game | 3.0 of 6 spaces | 5.9 of 12 spaces |
| Island bonuses per game | 2.7 | 3.2 |
| Games finished, rule errors | 300 / 300, 0 | 300 / 300, 0 |

- **Skill still matters:** with 3 players, Hard / Medium / Easy win 51 / 38 / 11 %.
- **Turn order:** with 3 players this is as fair as the fairest official maps measured here
  (*Heading for New Shores* 35 / 30 / 35 %; *The Fog Islands* 46 / 30 / 25 %).
- **Strategy:** with 4 players Aggressive Expansion does best (34 % against 20 % for Building). The
  bigger 4-player lagoon rewards whoever sails first.
- Even among the 6 finalists, one 3-player map (seed 114) gave the third seat 46 % of the wins
  over 300 games. Rotational symmetry evens out the starting spots, but not everything: where
  the islets and fog arms lie still decides the game.

## Character of the two maps
- **3 players (25 land hexes):** three 7-hex home islands around a desert crater ringed by
  6 fog spaces. The fog hides 2 gold fields, a hills and a forest, plus 2 open sea. One islet lies
  off each home island. 9 harbors: three 3:1, and two 2:1 per island, rotated with its resources.
- **4 players (30 land hexes):** two 10-hex home islands, each shared by two players, facing each
  other across a wide lagoon. The lagoon is a 2-hex crater in 12 fog spaces (2 gold, 7 land,
  3 sea). Each side has a 3-hex islet and a 1-hex islet. 10 harbors.

To make a new one:
```bash
npx tsx sim/design-archipelago.ts generate 3 400
npx tsx sim/design-archipelago.ts test 3 0 10 60 p0   # (and 10-20, 20-30, 30-40 in parallel)
npx tsx sim/design-archipelago.ts rank 3 p0 p1 p2 p3
npx tsx sim/design-archipelago.ts export <seed3> <seed4>
```
