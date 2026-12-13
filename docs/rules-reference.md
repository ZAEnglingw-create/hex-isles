# Rules Reference (verified against the official rulebooks)

Sources: Catan base game 5th-edition rulebook & almanac (catan.com, 2020 print), and the
Seafarers 6th-edition rulebook (catan.com, 2025, v6.250401). Seafarers tables were checked
against the rendered rulebook pages.

## Base game — board is identical for 3 and 4 players
| Item | Count |
|---|---|
| Terrain hexes | 19: 4 forest, 4 pasture, 4 fields, 3 hills, 3 mountains, 1 desert |
| Number tokens | 18: 2, 3,3, 4,4, 5,5, 6,6, 8,8, 9,9, 10,10, 11,11, 12 |
| Harbors | 9: 4 × 3:1 generic, 5 × 2:1 (one per resource) |
| Resource cards | 19 of each resource (95) |
| Development cards | 25: 14 knight, 5 VP, 2 road building, 2 year of plenty, 2 monopoly |
| Per player | 5 settlements, 4 cities, 15 roads |
| 3 players | Same board; one colour unused. |

Official token placement: lay tokens A→R in a spiral from a corner, counter-clockwise toward the
centre, skipping the desert (sequence 5,2,6,3,8,10,9,12,11,4,8,10,9,4,5,6,3,11). Fully random
placement is allowed, but red numbers (6, 8) must not be adjacent.

### Rules points the engine implements exactly
- **Setup:** snake order. The 2nd settlement pays 1 card per adjacent hex. The 2nd road must touch the 2nd settlement. The **starting player** places first in round 1, last in round 2, then takes the first turn.
- **Production:** 1 card per settlement, 2 per city. The robber blocks its hex. **Bank shortage:** if the bank can't pay everyone owed a resource, nobody gets it, unless only one player is owed it; that player gets whatever is left.
- **7:** every player with **8 or more** cards discards half (rounded down). The robber must move to a different hex (the desert is allowed). Steal 1 random card from an adjacent player with buildings; the roller chooses the victim.
- **Development cards:** at most 1 per turn, playable any time in your turn, including before rolling, but not one bought this turn. VP cards are exempt and count immediately. You can't buy from an empty deck.
- **Trade:** only after rolling and only on your own turn. Domestic trades must involve the active player. You can't give cards away or trade like for like. Maritime rates are 4:1 always, 3:1 at a generic harbor and 2:1 for that resource at a specific harbor. A harbor works the same turn you build on it (combined trade/build phase).
- **Distance rule:** no building on an intersection adjacent to any other building.
- **Longest Road:** 5+ segments, counting only the longest single branch. An opponent's settlement breaks a road. If your road is broken but you're still tied for longest, you keep the card. If someone else ties for longest, the card is set aside until one player has the sole longest road of 5+.
- **Largest Army:** the first to 3 knights gets it. You must have strictly more knights than the holder to take it.
- **Winning:** 10+ VP during your own turn.

## Seafarers (6th ed., 2025) — general rules
- **Ship:** costs lumber + wool, 15 per player. Ships go on edges of sea hexes, and a coastal edge can hold a road or a ship, not both. A new ship must connect to your ship or building, never directly to a road. Ships can't pass an opponent's building and can't be placed on an edge of the pirate's hex.
- **Moving a ship:** 1 per turn. You can't move a ship built this turn. Only a ship with an open end can move. You can't move a ship that's part of a closed line between two of your buildings, even if an opponent has built on that line. Ships can't be moved to or from an edge of the pirate's hex.
- **Gold field:** a resource of your choice, 1 per settlement and 2 per city.
- **Pirate:** on a 7 or a Knight you choose the robber or the pirate. The pirate moves to a sea hex (or the frame), and you steal 1 card from a player with a ship on that hex.
- **Road Building** can place 2 roads, 2 ships, or 1 of each.
- **Longest Route:** roads and ships count together, but only where they meet at your own building.
- **Setup:** a coastal starting settlement may take a ship instead of a road.

## Seafarers scenarios: tiles per player count
Format: Sea / Gold / Hills / Forest / Pasture / Fields / Mountains / Desert = total hexes.
Number discs are listed as counts for 2,3,4,5,6,8,9,10,11,12.

| Scenario | Players | Hexes | Number discs | Harbors | VP to win | Special VP |
|---|---|---|---|---|---|---|
| 1 Heading for New Shores | 3 | 13/2/4/3/5/4/4/0 = 35 | 1,2,3,3,2,3,2,3,2,1 = 22 | 5×2:1, 3×3:1 | 14 | +2 for your 1st settlement on each small island (18 tokens) |
| | 4 | 14/2/5/5/5/5/5/1 = 42 | 2,3,3,3,3,3,3,3,3,1 = 27 | 5×2:1, 4×3:1 | 14 | +2 per small island (24 tokens) |
| 2 The Four Islands | 3 | 15/0/4/4/4/4/4/0 = 35 | 1,2,2,3,2,2,3,2,2,1 = 20 | 5×2:1, 4×3:1 | 13 | +2 per unexplored island (18) |
| | 4 | 12/0/4/5/5/5/4/0 = 35 | 1,2,3,3,2,2,3,3,3,1 = 23 | 5×2:1, 4×3:1 | 13 | +2 per unexplored island (24) |
| 3 The Fog Islands | 3 | face up 16/0/2/4/4/2/2/0 = 30; face down 2/2/2/1/1/2/2/0 = 12 | face up 0,1,1,2,2,2,2,1,2,1 = 14; face down 0,2,1,1,1,1,1,1,1,1 = 10 | 5×2:1, 3×3:1 | 12 | Discovering a land hex pays 1 of its resource |
| | 4 | face up 13/0/3/4/4/3/3/0 = 30; face down 2/2/2/1/1/2/2/0 = 12 | face up 1,2,2,2,2,2,2,2,1,1 = 17; face down 0,1,1,1,1,1,1,1,2,1 = 10 | 5×2:1, 4×3:1 | 12 | same |
| 4 Through the Desert | 3 | 10/2/3/5/4/4/4/3 = 35 | 1,2,3,3,3,3,3,2,1,1 = 22 | 5×2:1, 3×3:1 | 14 | +2 per unexplored region (24) |
| | 4 | 12/2/5/5/5/5/5/3 = 42 | 1,3,3,3,3,3,3,3,3,2 = 27 | 5×2:1, 4×3:1 | 14 | +2 per unexplored region (32) |
| 5 The Forgotten Tribe | 3–4 | 19/2/5/5/5/5/5/3 = 49 | 1,2,2,2,2,2,2,2,2,1 = 18 | 5×2:1, 1×3:1 (won by ships) | 13 | 8 VP tokens and 4 dev cards on sea edges |
| 6 Cloth for Catan | 3–4 | 18/2/3/4/4/5/4/2 = 42 | 2,3,3,3,3,3,3,3,3,2 = 28 | 5×2:1, 4×3:1 | 14 (or 5 empty villages) | 2 cloth = 1 VP; 3 starting settlements; no Longest Route |
| 7 The Pirate Islands | 3–4 | 19/2/5/5/5/5/5/3 = 49 | 1,2,3,3,3,3,3,3,2,1 = 24 | 5×2:1, 3×3:1 | 10 + capture your fortress | Warships, moving pirate fleet, no robber / LR / LA |
| 8 The Wonders of Catan | 3–4 | 19/2/5/5/5/5/5/3 = 49 | 2,3,3,3,3,3,3,3,3,1 = 27 | 5×2:1, 4×3:1 | Finish a wonder, or 10 VP + highest wonder level | +1 per small island; no pirate |
| New World (random) | 3–4 | 19/0/4/5/5/5/4/0 = 42 | 1,3,3,3,2,2,3,3,2,1 = 23 | 5×2:1, 5×3:1 | 12 | +1 per unexplored island (16) |

Robber start: New Shores = the 12 disc (3p) or the desert (4p). Four Islands / Fog / New World =
the 12 disc. Deserts elsewhere.

Variable-setup constraints from the book: no adjacent 6/8 (except Fog Islands), no 6/8 on gold
fields (Through the Desert, New World). Four Islands: forests and pastures get no 2/3/11/12.
Forgotten Tribe: the 3 marked hexes get no 5/6/8/9. Wonders: no 6/8 next to the desert.

## Greater Catan (Treasures, Dragons & Adventurers, scenario 3)
Source: Treasures, Dragons & Adventurers rulebook (2021), pages 8–10 (catan.com).
- 3 players: home island 14 hexes (3 forest, 2 hills, 3 mountains, 3 fields, 3 pasture; fixed numbers 6 9 / 10 2 4 / 6 4 11 8 / 9 3 10 / 5 8), 15 sea; new islands 20 spaces (3 forest, 3 hills, 3 mountains, 3 fields, 2 pasture, 6 sea); supply 3, 5, 9, 11; 5 special + 3 generic harbors.
- 4 players: base-game home island (19 hexes, base numbers), 18 sea; new islands 26 spaces (4 forest, 3 hills, 4 mountains, 3 fields, 4 pasture, 1 desert, 7 sea); supply 3, 4, 5, 9, 10; 5 special + 4 generic harbors.
- Setup on the main island (a coastal settlement may take a ship instead of a road). Each player has 8 cities. Robber on the desert, pirate on the marked sea hex. 18 VP (20 with Cities & Knights).
- Depletion rule: a ship or road reaching an intersection at a terrain hex without a number token takes a token from the supply. When the supply is empty, a token is taken from the home island, observing (1) no adjacent 6/8 on the new islands, (2) the token comes from a hex next to your settlement or city, (3) at least one number token remains on that building's other neighbouring hexes. Only if impossible may the rules be broken, in order, starting with rule 1.
