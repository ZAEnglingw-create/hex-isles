# Claude's Isle — a map designed and playtested by AI

Claude's Isle follows the standard rules, but the map itself was chosen by a search over
generated islands, judged by thousands of simulated games instead of by hand. The designer is
`sim/design-map.ts`, and every step below can be re-run.

## How it was made
1. **Generate (300 islands).** Each island grows outward from a 7-hex core toward compact shapes,
   with 19–23 land hexes and, 40% of the time, an inland lake. Tiles follow the official resource
   proportions, sometimes with one tile moved between resources. Number tokens start from the
   official 18, with extras added for bigger islands. Harbors are 9 or 10, evenly spaced around
   the coast. Numbers and terrain are arranged by the same fairness optimiser as *Balanced Isle*:
   6 and 8 never touch, income per resource is even, and no spot is over-powered.
2. **Screen.** Candidates are ranked by that fairness score, and the best 40 go to playtesting.
3. **Playtest (40 × 90 games).** Three Medium bots play each fixed map, with Builder, Explorer
   and Merchant personalities and every seat order rotated. Each map is scored on:
   - turn-order fairness: the spread of win % between 1st, 2nd and 3rd seat
   - strategy diversity: the spread of win % between Builder, Explorer and Merchant
   - game length: closeness to 20 rounds (a normal game at 10 VP)
   - reliability: every game must finish, with no rule errors
4. **Confirm (top 5 × 600 games).** The winner is candidate #215.

## Results (600 games, 3 players)
| | Claude's Isle | Classic Isle (for comparison) |
|---|---|---|
| Wins by turn order | 33 / 31 / 36 % | 39 / 33 / 28 % |
| Builder / Explorer / Merchant wins | 198 / 201 / 201 | — |
| Average length | 20.5 rounds | 20.3 rounds |
| Games finished | 600 / 600 | — |

Other checks (300 games each):
- **4 players:** 15.7 rounds; wins by turn order 22 / 31 / 24 / 23 %.
- **Hard / Medium / Easy:** 51 / 35 / 14 %, so skill still matters.
- **2 players:** 45 / 55 %. That's too far from even, so the map is offered for **3–4 players**.

## Character of the island
- **Size and shape:** 23 land hexes, a compact body with a long south-western tail and the
  desert at its tip.
- **Wood-rich, brick-scarce:** 6 forests but only 3 hills, so brick is the contested resource
  and harbors are valuable.
- **Harbors:** 10 (5 generic 3:1, plus one 2:1 for each resource).

Out of 40 playtested candidates, the worst gave one seat 49% of the wins and another 18%. That
shows how much a map's layout matters, and why playtesting it this way is useful.

To make a new one: `npx tsx sim/design-map.ts generate 300 <seed>`, then `test` and `export`
(see the header of `sim/design-map.ts`).
