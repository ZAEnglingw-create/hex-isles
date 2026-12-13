# Where we left off (handover)

**Last released version:** Ver22 (`releases/HexIsles.Ver22.html`): Greater Catan (src/scenarios/greaterCatan.ts; number migration in src/engine/rules.ts numberNewLand). Ver21: undo of building moves. Ver20: pieces-left badges, ships along edges, Exit button. Ver17: campaign, two dice engines. Ver16: online play (server/, docs/hosting.md). Only the five newest release files are kept in releases/.
All work is committed and pushed to `ZAEnglingw-create/hex-isles` (branch `main`).

## Seafarers status
| Step | Status |
|---|---|
| 1. Rules engine | Done (Ver8) |
| 2. Computer players that sail | Done |
| 3. Scenarios + UI (New Shores 3/4p, Four Islands 3/4p, New World) | Done (Ver9) |
| 4. Through the Desert 3/4p, smarter bot setup | Done (Ver10) |
| 5. The Fog Islands 3/4p (fog spaces explored by road or ship) | Done (Ver13) |
| 6. Claude's Archipelago 3/4p (AI-designed, see docs/claudes-archipelago.md) | **Done (Ver14)** |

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
| Claude's Archipelago | 3 | 22.9 | 31 / 32 / 36 % |
| Claude's Archipelago | 4 | 19.5 | 20 / 23 / 26 / 31 % (Aggressive Expansion strongest: 34 %) |
| New World | 3 | 25.7 | 40 / 38 / 22 % (new map each game) |
| New World | 4 | 19.5 | 33 / 23 / 23 / 21 % |

Strength on New Shores (3p): Hard 52%, Medium 33%, Easy 15%. On Through the Desert (3p): Hard 45%, Medium 41%, Easy 14%.

## Points-to-win findings (Ver15)
- **Points-to-win limits per map** (measured with `sim/vp-test.ts`, 100 Medium-bot games each):
  - Claude's Archipelago finishes every game even at 24 VP (3p 34 rounds, 4p 28 rounds); the slider stops at 18. Done in Ver15: limit 20 standard / 24 extended (22 standard: only 88/100 four-player games finished).
  - Claude's Isle, 4 players: 15 VP with standard pieces finishes only 93/100 games, and 18 VP with extended pieces 87/100 (the island fills up). Fine up to 14 standard / 17 extended. Offered, not done: cap it there. 3 players: fine up to 18.
- The share zip (game + `share/README.txt` guide + source) is built with `python3 scripts/make-share-zip.py <out.zip>`.
- Saving straight to the user's PC (Remote Control folders "claude docs", "Catan Game" on WolfgangPC) was not available to cloud sessions; the user downloads files from the chat instead.

## Online play (Ver16)
Built as a real game server (the user chose option 4: family around the world). The user is arranging hosting; docs/hosting.md has the steps. Not yet tried: an actual Docker build (no Docker daemon in the cloud sandbox) and a real hosting provider. Ideas next: reminders when it is your turn, accounts that work across devices, a rematch button.

## Open observations / ideas
- Greater Catan: the rulebook lets the player choose which home-island disc migrates; we pick the least valuable allowed one automatically. A choice window would be more faithful. 4 players: the 4th seat wins only ~14% (200 games).
- Campaign difficulty flattens after stage 5: three Hard bots are only moderately stronger than a Medium player (stand-in win rate ~fair share from stage 5 on). Making later stages harder would need stronger bot play, not hidden advantages (the user wants fair play).
- The Fog Islands: the first player wins ~46% (race to the fog). Ideas: let bots weigh how close rivals are to each fog space, or try the variable setup (random island tiles).
- Fog rule as implemented: a new road or ship reveals every unexplored space touching either end of it (rulebook: "adjacent to an intersection with an empty hex space").
- Bot skills: Basic is clearly weaker; Aggressive changes style but is about as strong as Medium (only Aggressive Building measured stronger). Making Aggressive genuinely stronger would need new bot smarts, not weights.
- Through the Desert, 3 players: the third seat wins ~21% (150 games). Worth a larger run and a look at the setup picks (`sim/debug-setup.ts`).
- Bonus regions come from the map labels (`island` in `seafarersMaps.ts`); a desert joins regions without merging them.
- The sea rim of the transcribed maps is approximate (a few extra sea hexes at the edge).
- Computer players never move ships (optional rule); they could use it to redirect routes.

## Next candidates
- Later scenarios: Forgotten Tribe, Cloth for Catan, Pirate Islands, Wonders of Catan.
