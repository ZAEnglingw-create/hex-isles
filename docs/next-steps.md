# Where we left off (handover)

**Last released version:** Ver9 (`releases/HexIsles.Ver9.html`): Seafarers is playable.
All work is committed and pushed to `ZAEnglingw-create/hex-isles` (branch `main`).

## Seafarers status
| Step | Status |
|---|---|
| 1. Rules engine | Done (Ver8) |
| 2. Computer players that sail | Done |
| 3. Scenarios + UI (New Shores 3/4p, Four Islands 3/4p, New World) | **Done (Ver9)** |

## Measured (Medium bots, 150–450 games each)
| Scenario | Players | Rounds | Wins by turn order |
|---|---|---|---|
| Heading for New Shores | 3 | 26.7 | 35 / 30 / 35 % |
| Heading for New Shores | 4 | 20.4 | 21 / 21 / 32 / 25 % |
| The Four Islands | 3 | 21.2 | **41 / 18 / 41 %** (second seat weak; see below) |
| The Four Islands | 4 | 18.0 | 26 / 19 / 29 / 26 % |
| New World | 3 | 25.7 | 40 / 38 / 22 % (new map each game) |
| New World | 4 | 19.5 | 33 / 23 / 23 / 21 % |

Strength on New Shores (3p): Hard 52%, Medium 33%, Easy 15%.

## Open observations / ideas
- **The Four Islands, 3 players:** the second seat wins only ~18% over 450 bot games. Possible causes: the snake setup on a four-island map, the bots' setup choices, or a transcription slip in number placement. Worth re-checking the map against the rulebook image, then testing a fairer bot setup.
- The sea rim of the transcribed maps is approximate (a few extra sea hexes at the edge).
- Computer players never move ships (optional rule); they could use it to redirect routes.

## Next candidates
- Through the Desert and The Fog Islands (tables already in `docs/rules-reference.md`; maps on rulebook pages 8–11).
- A "Claude's Archipelago" Seafarers map designed and playtested by AI (like Claude's Isle).
- Later scenarios: Forgotten Tribe, Cloth for Catan, Pirate Islands, Wonders of Catan.
