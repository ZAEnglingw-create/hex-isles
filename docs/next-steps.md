# Where we left off (handover)

**Last released version:** Ver8 (`releases/HexIsles.Ver8.html`). All work is committed and pushed to
`ZAEnglingw-create/hex-isles` (branch `main`).

## Seafarers progress
| Step | Status |
|---|---|
| 1. Rules engine: ships, ship moves, gold choice, pirate, Longest Trade Route, island bonus, setup ships | **Done** (Ver8), 11 rule tests in `tests/seafarers.test.ts` |
| 2. Computer players that sail: land-and-sea routes, island/gold valuation, robber-or-pirate, gold choice, setup ships | **Done** (committed after Ver8, not yet in a release). 430 bot games: all finished, no rule errors, ~10.5 ships and ~2.7 island bonuses per game, Hard 31% / Medium 27% / Easy 15% |
| 3. Playable scenarios in the game | **Next** (will be released as **Ver9**) |

## Step 3 to-do (Ver9)
1. **Scenarios on the start screen:**
   - Heading for New Shores: the 4-player map is already transcribed in `src/scenarios/seafarersMaps.ts`; transcribe the 3-player map from rulebook page 4.
   - The Four Islands (pages 6–7, 3 and 4 players).
   - A random "New World" islands map (19 sea, 4/5/5/5/4 land tiles, 5×2:1 + 5×3:1 harbors, 12 VP).
   - Hook these into `generateMap` / the start screen. Seafarers boards are built by `buildSeafarersBoard`, and the map depends on the player count.
2. **UI:**
   - Build Ship and Move Ship buttons and highlights (`legalShips`, `movableShips`, `shipMoveTargets`).
   - In the robber phase, let the player click a land hex (robber) or a sea hex (pirate).
   - A gold-choice window (phase `gold`, any player may have `pendingGold`; computer players use `botChooseGold`).
   - A starting ship option for coastal settlements (`legalSetupShips`, `placeRoad` with `ship: true`).
   - Show island bonus VP in the player panels; log and stats entries for the pirate (`stats.pirateMoves`).
3. **Art:** ship pieces in player colours, and a pirate ship. Gold-field tiles are already drawn (`goldScene`).
4. **App loop:** handle phase `gold` like `discard` in `src/ui/app.ts` (the headless runner already does).
5. **Testing:** a scenario test for each map's component counts (as in `tests/seafarers.test.ts`), a bot simulation per scenario, and a full browser playthrough before release.

## Later
- Through the Desert and The Fog Islands; then Forgotten Tribe, Cloth for Catan, Pirate Islands, Wonders.
- Optional: computer players moving ships; a "Claude's Archipelago" AI-designed Seafarers map (as with Claude's Isle).

## Open observations
- On New Shores (4p), seat 3 wins slightly more often in bot games (30–35% vs 25% fair). Recheck with the 3-player map and more games.
- The rim of the Seafarers sea frame is approximated (a few extra sea hexes at the edge).
