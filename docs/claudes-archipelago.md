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

RESULTS
