# Where we left off (handover)

**Last released version:** Ver13 (`releases/HexIsles.Ver13.html`): The Fog Islands (5 Seafarers scenarios in all). Ver12: flat board, dice that land on the corner tray. Ver11: computer-player skills, bigger tiles.
All work is committed and pushed to `ZAEnglingw-create/hex-isles` (branch `main`).

## Seafarers status
| Step | Status |
|---|---|
| 1. Rules engine | Done (Ver8) |
| 2. Computer players that sail | Done |
| 3. Scenarios + UI (New Shores 3/4p, Four Islands 3/4p, New World) | Done (Ver9) |
| 4. Through the Desert 3/4p, smarter bot setup | Done (Ver10) |
| 5. The Fog Islands 3/4p (fog spaces explored by road or ship) | **Done (Ver13)** |

## Measured (Medium bots, 150–450 games each)
| Scenario | Players | Rounds | Wins by turn order |
|---|---|---|---|
| Heading for New Shores | 3 | 26.7 | 35 / 30 / 35 % |
| Heading for New Shores | 4 | 20.4 | 21 / 21 / 32 / 25 % |
| The Four Islands | 3 | 21.2 | 30 / 32 / 39 % (after the Ver10 setup fix; was 41 / 18 / 41) |
| The Four Islands | 4 | 18.0 | 26 / 19 / 29 / 26 % |
| Through the Desert | 3 | 24.5 | 42 / 37 / 21 % (third seat a little weak) |
| Through the Desert | 4 | 17.8 | 30 / 22 / 29 / 19 % |
| The Fog Islands | 3 | 29.0 | 46 / 30 / 25 % (first to the fog wins more; 37 / 33 / 30 with exploring switched off) |
| The Fog Islands | 4 | 20.8 | 47 / 24 / 14 / 15 % (the 4-player map is tight: 30 / 38 / 19 / 13 without exploring) |
| New World | 3 | 25.7 | 40 / 38 / 22 % (new map each game) |
| New World | 4 | 19.5 | 33 / 23 / 23 / 21 % |

Strength on New Shores (3p): Hard 52%, Medium 33%, Easy 15%. On Through the Desert (3p): Hard 45%, Medium 41%, Easy 14%.

## Open observations / ideas
- The Fog Islands: the first player wins ~46% (race to the fog). Ideas: let bots weigh how close rivals are to each fog space, or try the variable setup (random island tiles).
- Fog rule as implemented: a new road or ship reveals every unexplored space touching either end of it (rulebook: "adjacent to an intersection with an empty hex space").
- Bot skills: Basic is clearly weaker; Aggressive changes style but is about as strong as Medium (only Aggressive Building measured stronger). Making Aggressive genuinely stronger would need new bot smarts, not weights.
- Through the Desert, 3 players: the third seat wins ~21% (150 games). Worth a larger run and a look at the setup picks (`sim/debug-setup.ts`).
- Bonus regions come from the map labels (`island` in `seafarersMaps.ts`); a desert joins regions without merging them.
- The sea rim of the transcribed maps is approximate (a few extra sea hexes at the edge).
- Computer players never move ships (optional rule); they could use it to redirect routes.

## Next candidates
- A "Claude's Archipelago" Seafarers map designed and playtested by AI (like Claude's Isle).
- Later scenarios: Forgotten Tribe, Cloth for Catan, Pirate Islands, Wonders of Catan.
