# Hex Isles — version history
Each version is saved as `releases/HexIsles.VerN.html`. Double-click it to play offline.

## Ver22 — Greater Catan
- **New scenario: *Greater Catan*** (3 or 4 players, 18 VP), from the *Treasures, Dragons & Adventurers* rulebook (scenario 3), with the rulebook layouts:
  - A home island in the middle (14 tiles with 3 players, the 19-tile base island with 4), surrounded by new islands whose land and sea are shuffled every game.
  - The new islands start **without number discs**. When your road or ship reaches a corner of unnumbered land, it gets a disc from a small face-down supply (3, 5, 9, 11 with 3 players; 3, 4, 5, 9, 10 with 4).
  - When the supply is used up, discs **migrate from the home island**, under the rulebook's rules: no 6 next to an 8 on the new islands, the disc comes from next to your own settlement or city, and that building keeps at least one number. The rules are relaxed in order only if no disc fits. The rulebook lets the player choose the disc; here your least valuable allowed disc moves.
  - 8 cities per player. Robber and pirate. With 3 players there is no desert, so the robber waits at sea until the first 7.
- Measured (200 bot games each): 34.5 rounds with 3 players (wins by seat 35 / 32 / 34 %), 27 rounds with 4 (29 / 33 / 25 / 14 %). Hard / Medium / Easy: 59 / 29 / 12 %. No rule errors.
- Placing or moving a number reveals the hidden supply, so it locks in Undo like a dice roll.
- Releases kept: Ver18–Ver22.

## Ver21 — Undo
- **↶ Undo** (next to End turn, or Ctrl+Z) takes back your building moves this turn, one at a time: roads, settlements, cities, ships, moving a ship, bank trades, and your first setup settlement before its road.
- Moves that involve chance or other players cannot be undone, and they lock in everything before them: rolling, development cards, robber/pirate and steals, trades another player agreed to, turning over fog. Ending your turn locks the turn in.
- Works online too (the server keeps the history for the player whose turn it is).
- Releases kept: Ver17–Ver21.

## Ver20 — Pieces left, ships along the edges, Exit button
- The Road, Settlement, City and Ship buttons show how many of those pieces you can still build (a badge like on the resource cards; red when none are left).
- Ships are drawn from above and lie along the tile edges like roads, in the player's colour with white sails.
- **Exit** button on the top bar: back to the start screen (it turns gold when the game is over; during a game it asks first, and the game is saved for *Resume last game*).
- Releases kept: Ver16–Ver20.

## Ver19 — Darkened robber and pirate tiles
- The tile the robber stands on is darkened, number disc included, so you can see at a glance which tile produces nothing. The shade fades in and follows him.
- On sea maps the pirate's sea tile darkens the same way. Harbor markers there stay bright, because the pirate blocks ships, not harbors.
- Flat number discs: no shadow, raised edge or shading, to match the flat tiles.
- Only the five newest game files are kept in `releases/` (Ver15–Ver19). Older versions are still in the GitHub history and can be restored.

## Ver18 — Bigger number discs
- The number discs on the tiles are 15% larger, so they are easier to read.

## Ver17 — Campaign, fair dice, flat tiles
- **Campaign** (🏆 button on the start screen): 12 stages, from Beginner Isle against two easy settlers to Claude's Archipelago against three hard rivals. The maps grow and the computer players get stronger.
  - Every attempt draws new opponents at random: characters, Expansion/Trading/Building styles and seats.
  - Win a stage to unlock the next. Progress is saved with your statistics (browser and stats folder).
  - Measured with a standard Medium player standing in for you (120–200 games per stage): it wins 73% on stage 1, falls to about its fair share by stage 4, and stays near or a little below the fair share up to the finale (21%).
- **Two dice engines:** every roll, a true-random coin chooses between the game's seeded generator and true randomness from your computer's entropy source (the kind used for security keys). The statistics window shows how many rolls each engine made. Online, the server rolls the same way.
- **Computer players are blindfolded:** they never see the dice generator, the order of the development cards or the fog stack. They play exactly as before, which shows they never used them.
- **No ganging up (checked):** a seat marked as a person, played by the same logic as the others, was robbed, stolen from and traded with at the same rate as the computer seats over 1,500 games (`sim/fairness-audit.ts`). Each computer player plays only for itself; all of them go after whoever leads, you or a computer.
- **Flat tiles:** no side wall, shading, bevel or shadow under the island.

## Ver16 — Online play with family
- **Play online:** a game server (`server/`) lets family members play together from anywhere, with computer players filling empty seats.
  - On the start screen, set opponents to **Person (online)** and press **Create online game**. You get a code like `HX-4821` (and a link) to share.
  - Family members press **Join** with the code. The host starts the game when everyone is in the lobby.
  - The server runs the rules and the computer players, and each person sees only their own cards. Games are saved on the server, so they survive closed browsers, lost connections and server restarts. **My online games** reopens them.
  - Trade offers between people, with live answers and counter-offers. Chat in the lobby and during the game.
  - Menu: *let the computer play for me while I am away*. The host can hand a missing player's seat to the computer.
  - Optional family password, so strangers cannot use the server.
- **Hosting kit:** `Dockerfile`, `npm run build:web`, `npm run build:server`, `npm start`, and a step-by-step guide in `docs/hosting.md` (Render, Fly.io, Railway, your own server).
- The offline game is unchanged. This file (`HexIsles.Ver16.html`) can also join an online game: type the server address under *Play online*.
- Checked with 61 automatic tests: rules, server rooms, real network games with reconnects and a server restart, and 3,000 malformed moves. Two browsers also played full online games (Classic Isle and Claude's Archipelago) against a computer player.

## Ver15 — Longer archipelago games
- *Claude's Archipelago* can now be played to **24 points** with *Extended pieces*, or to 20 with standard pieces (other maps: 15 / 18 as before).
- Tested with 100 bot games per target: every game finished. At 24 points games last about 34 rounds with 3 players and 28 with 4.
- The start screen's length estimate for this map now follows the measured games.

## Ver14 — Claude's Archipelago
- **New Seafarers scenario: *Claude's Archipelago*** (3 or 4 players, 13 VP), an original map designed and playtested by AI.
  - Identical home islands turned around a centre (three slices with 3 players, two halves with 4). Each home island is rich in different goods, because resources are rotated from slice to slice.
  - A desert crater in a fogged lagoon (the robber starts there). Exploring it can find gold and new islands.
  - Treasure islets between the home islands. +2 VP for the first settlement on each new island, including land discovered in the fog.
- Chosen from 400 generated maps per player count: 40 playtested with 60 games each, the best 6 with 300 each. Bots used different strategies.
- Results (300 games): wins by turn order 31 / 32 / 36 % (3 players) and 20 / 23 / 26 / 31 % (4 players). 23 and 19.5 rounds. No rule errors. See `docs/claudes-archipelago.md`.

## Ver13 — The Fog Islands
- **New Seafarers scenario: *The Fog Islands*** (3 or 4 players, 12 VP), the official maps: two known islands with 12 fog spaces between them.
  - Build a road or ship that touches a fog space and it is turned over from a shuffled face-down stack (2 sea, 2 gold, 2 hills, 1 forest, 1 pasture, 2 fields, 2 mountains).
  - Land gets the next face-down number disc, and you take 1 card of its resource (a gold field: 1 card of your choice).
  - Start on one island or both. The robber starts on the 12.
- Computer players plan voyages into the fog: about 7–8 of the 12 spaces are explored per game.
- Explored spaces are kept in saved games.
- Measured over 300 bot games each: 29 rounds with 3 players, 21 with 4; no rule errors. The first player has an edge here (46–47% of wins), because they are first to reach the fog.

## Ver12 — Flat board, reworked dice
- **Flat board:** the tilted 3D view is gone (and its button); the board is always seen straight from above.
- **Dice reworked:** the dice are thrown in from below, tumble, bounce once and settle flat on the dice tray in the bottom-left corner, which then shows the result. They no longer land half off the screen or beside a second pair of dice. The tray dice are a little larger, and the total pops up beside them.

## Ver11 — Bot skills, bigger tiles, calmer dice
- **Computer player skills:** each computer player now has three settings on the start screen, *Expansion*, *Trading* and *Building*, each Basic, Medium or Aggressive. They replace the four personalities; older saves convert automatically. Basic plays that part of the game weakly, Aggressive pushes it hard. The panel shows them as `Exp▲ Trd● Bld▼`.
- **Dice:** they land almost face-on with a small tilt, so only a thin edge of the top and one side shows; the edges are plain shading, not extra pips.
- **Tiles:** the tile pictures are faded 15% so the number discs stand out.
- **Bigger tiles:** the board starts zoomed in by up to 15%, cropping only open sea at the rim (all land and harbors stay in view). Scroll out to see the whole board.

## Ver10 — Through the Desert
- **New Seafarers scenario: *Through the Desert*** (3 or 4 players, 14 VP), the official maps:
  - A band of three deserts splits the big island. Everyone starts on the main part.
  - The strip of land beyond the desert and each small island are *unexplored regions*: your first settlement in each earns +2 VP. Reach the strip by road across the desert edge or by ship.
  - The robber starts in the desert.
  - Two gold fields; 8 harbors (3 players) or 9 harbors (4 players).
- Bonus regions now come from the map itself, so land joined by a desert can still count as a separate region. A spot touching both desert and the strip belongs to the strip.
- Measured over 150 bot games each: about 24 rounds with 3 players and 18 with 4. No rule errors.
- **Smarter starting placement for computer players:**
  - They no longer count island bonuses for starting settlements, which can never earn them.
  - They weigh room to grow on an island.
  - For their first settlement they look ahead to what will be left for their second.
- Result on *The Four Islands* (3 players): the second seat went from 18% of wins to about a fair third (Hard bots 33 / 35 / 32%, Medium 30 / 32 / 39%). The classic map also became a little fairer.

## Ver9 — Seafarers
- **Three Seafarers scenarios** on the start screen (3 or 4 players):
  - *Heading for New Shores* (14 VP): the official 3- and 4-player maps. Start on the main island; +2 VP for your first settlement on each small island; two gold fields.
  - *The Four Islands* (13 VP): the official 3- and 4-player maps. Start on one or two islands; +2 VP for each other island you settle.
  - *New World* (12 VP): a new random archipelago every game, built to the rulebook's New World component list; +1 VP per new island.
- **Ships:** build them with the **Ship** button (lumber + wool). **Move ship** moves one ship with an open end per turn. A **Road / Ship** switch appears for your starting road and for Road Building.
- **Pirate:** on a 7 or a Knight, click a yellow land hex for the robber or a blue sea hex for the pirate. The pirate steals from ship owners and blocks ships.
- **Gold fields:** a window lets you choose your free resources. Computer players choose automatically.
- **Computer players sail:** they plan land-and-sea routes, value island bonuses and gold, choose robber or pirate, and take starting ships.
- **New artwork:** player ships in your colour, a black pirate ship, and an **⚓ Islands +N** badge in the player panels. Pirate moves appear in the statistics.
- Fixes: a long status message no longer pushes the side panel off-screen, and the action buttons wrap instead of overflowing.
- **Tested:** 42 rule and map tests (every map is checked against its rulebook component table); about 1,350 bot games across all Seafarers scenarios with no rule errors; complete games played in the browser on all three scenarios.

## Ver8
- **Trade offers you can pay:** computer players' offers, counter-offers and "What do you want?" answers are only shown when you hold the cards they ask for. The computer players still never see your hand.
- **No shadows under the dice** (thrown and tray dice).
- **Seafarers rules engine (not playable yet):**
  - Ships: built for lumber + wool; they connect to ships and buildings but never to roads, can't sail past an opponent's building, and one can be moved per turn if it has an open end and wasn't built that turn.
  - Gold fields: choose your resource.
  - Pirate: moved instead of the robber on a 7 or Knight; steals from ship owners and blocks ships around it.
  - Longest Trade Route: roads and ships join only at your own building.
  - Island bonus VP, starting on the main island, a ship instead of a road at setup, and Road Building placing ships.
  - Covered by 11 new rule tests on the official *Heading for New Shores* map. Playable scenarios and computer players that sail come next.

## Ver7
- **Player pieces stand out:** settlements, cities and roads are larger and have a white-and-dark outline, so their colour shows clearly on every tile.
- **Zoom with the mouse wheel:** scroll over the board to zoom in toward the pointer, drag to move around while zoomed, and press **Reset view** to see the whole island again.
- **Dice roll beside the island:** the thrown dice now land in the open sea next to the land (left of the island, or below it on narrow windows), never on top of the tiles.

## Ver6
- **Thrown 3D dice:** every roll is now a real throw. Two dice fly across the board, tumble and bounce, land on the rolled faces, and the total pops up. Cards fly to players only after the dice land, and the computer players wait for the throw to finish.
- **Statistics** (**Stats** button):
  - *This game:* dice-roll chart against the expected odds, sevens per player, cards received from production, and robber statistics. The robber figures cover moves per player (including by Knight), cards stolen from each player, production blocked by the robber, the most-targeted hexes and a who-stole-from-whom table.
  - *My record:* games played, won and started; win rate; current and best streak; fastest win; average VP; results by map and by hardest opponent; all your dice rolls combined; your robber totals; and your recent games.
- **Statistics saved in a folder:** **Link a stats folder…** (start screen or the Stats window) saves your record to `.hexisles\stats.json` inside a folder you choose, read back every time you open the game. A copy is also kept in the browser. If Chrome asks again in a new session, click **Reconnect folder**, or choose "Allow on every visit".

## Ver5
- **Claude's Isle:** a new 23-hex map designed and playtested by AI. It was chosen from 300 generated islands after more than 5,000 simulated games for the fairest turn order and equally strong strategies. Wood-rich, brick-scarce, 10 harbors, 3–4 players. See docs/claudes-isle.md.
- **All tiles redrawn as scenes**, each with a signature object:
  - **Forest:** dense pines, autumn trees, a log pile with an axe.
  - **Mountains:** snow peaks, a mine entrance, an ore cart, crystals.
  - **Pasture:** rolling meadow, flock, fence, red barn.
  - **Fields:** golden furrows, wheat, sheaves, a windmill.
  - **Hills:** clay hills, a glowing brick kiln with smoke, brick pallets.
  - **Desert:** dunes, cacti, a palm oasis.
  - **Gold fields** (ready for Seafarers).
- Released versions are now protected: a build can never overwrite an older VerN file.

## Ver4
- **Start screen scrolls properly** in Chrome, and the **Start game** button always stays visible at the bottom.
- **Scales with the window:** panels, cards, buttons and text grow or shrink with the Chrome window size (tested from 900×600 to 2560×1440), and the board always gets most of the space.
- **Comic characters** replace the colour picker: choose your own character (Captain Ada, Bjorn the Bold, Cleo the Trader, Farmer Dorian, Esme the Miner, Professor Felix). The computer players get the others. Faces react: grinning when they build, trade or steal, grumbling when robbed.
- **Save game** (top bar, menu, or Ctrl+S): save to a `.hexsave` file on your PC or to named slots in the browser. **Load game…** on the start screen opens either. Autosave still runs after every move ("Resume last game").

## Ver3
- **Points to win** slider on the start screen, with an estimated game length. Up to 15 points with standard pieces, or 18 with **Extended pieces** (7 settlements, 6 cities, 20 roads).
- **New boards:** *Beginner Isle* (the official fixed starter map) and *Large Isle* (30-hex board of the 5–6 player extension, default 12 VP).
- **Map options:** harbors in *official positions* or *anywhere on the coast*; desert *random* or *in the centre*.
- Duel Isle back to 9 VP after a simulator statistics bug was found and fixed. See docs/ai-and-scenarios.md.
- Version number shown in the title bar. Design documents moved into `docs/`.

## Ver2
- Trading: counter-offers in both directions, plus the **What do you want?** price quotes.
- Speed drag bar (Slow ↔ Fast) and a Pause button (P).
- More realistic resource artwork; tiles with thickness, lighting and shadow; 3D pieces; tilted 3D view (toggle).

## Ver1
- Base game: full rules engine, 1–3 computer opponents (Easy/Medium/Hard, 4 personalities), Classic, Balanced, Grand and Duel Isle, autosave.
