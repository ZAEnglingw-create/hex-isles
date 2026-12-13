# Hex Isles

A single-player island trading and building game for the PC, played against 1–3 computer
opponents. It uses the base-game and Seafarers mechanics of the well-known hex-island trading
game, with original artwork and an original name.

## Campaign
Press **🏆 Campaign** on the start screen. Twelve stages lead from a small island against two easy
computer players to the sea maps against three hard ones. Every attempt draws new opponents at
random, and each win unlocks the next stage.

## Playing online with family
Hex Isles has a game server, so family members can play together from anywhere. See
**docs/hosting.md** to put it on the internet. Then everyone opens the server's address in a
browser. Under **Play online with family** on the start screen:
1. The host sets some opponents to **Person (online)** and presses **Create online game**.
2. Share the code (e.g. `HX-4821`) or the link shown in the lobby.
3. Family members press **Join** with the code; the host presses **Start game**.

Games are saved on the server. Close the browser any time and reopen the game later from **My
online games**. Computer players fill the empty seats, and **Menu → let the computer play for
me** covers someone who has to leave.

Run a server on your own PC to try it:
```bash
npm install
npm run build:web
npm run server:dev      # then open http://localhost:8080 in two browser windows
```

## Playing

**Easiest:** double-click the newest `releases/HexIsles.VerN.html`. It is a single
self-contained file that runs offline in any modern browser (Chrome, Edge, Firefox). The five
newest versions are kept in `releases/`; older ones can be restored from the git history. See `CHANGELOG.md`.

**From source** (needs Node.js 18+):

```bash
npm install
npm run dev      # play at http://localhost:5173 with hot reload
npm run build    # writes releases/HexIsles.VerN.html (N = gameVersion in package.json)
```

### Controls
| Action | How |
|---|---|
| Place / build | Click a build button, then click a glowing spot on the board |
| Roll dice | **Roll dice** button or `R` |
| Trade | **Trade** button or `T`: choose give/get cards, then *Ask players* or *Trade with bank*. Declining players may make a counter-offer. Pick only what you need and press **What do you want?** to hear each player's price |
| Answer a computer's offer | Accept, Decline, or **Counter-offer…** with your own terms |
| Game speed | Drag the **Slow ↔ Fast** bar in the top bar (also on the start screen and in the menu) |
| Pause the computer players | **Pause** button or `P` |
| Save | **Save** button or `Ctrl+S`: save to a `.hexsave` file or a browser slot |
| Load | **Load game…** on the start screen |
| Ships (Seafarers) | **Ship** button to build, **Move ship** to move one per turn; the **Road / Ship** switch picks which piece your starting road or Road Building places |
| Robber or pirate | On a 7 or Knight: yellow land hex = robber, blue sea hex = pirate |
| Zoom | Mouse wheel over the board; drag to move; **Reset view** |
| Statistics | **Stats** button: this game (dice, robber) and *My record* |
| Stats folder | **Link a stats folder…** on the start screen: your record is saved in `<folder>\.hexisles\stats.json` |
| Undo | **↶ Undo** or `Ctrl+Z`: take back building moves this turn (not dice, cards, robber or agreed trades) |
| End turn | **End turn** or `E` |
| Cancel build mode | `Esc` |

The panel on the right shows each player's victory points, knights played, number of resource
cards and development cards, and longest-road length. You see only the *number* of each opponent's cards, never which resources they are. Your own
hidden VP cards are shown as `+N` on your panel only.

The game autosaves after every action (**Resume last game** on the start screen). For saves you
want to keep, use **Save** to write a `.hexsave` file to your PC or a named browser slot, and
**Load game…** to open it again.

Pick your **character** on the start screen. Your pieces take its colour, and the computer
players get the other characters.

## Scenarios
| Scenario | Players | VP | Notes |
|---|---|---|---|
| Classic Isle | 2–4 | 10 | Official 19-hex variable setup and component counts; official spiral number order |
| Beginner Isle | 2–4 | 10 | The official fixed starter map, identical every game |
| Large Isle | 3–4 | 12 | 30-hex board of the 5–6 player extension |
| Balanced Isle | 2–4 | 10 | Same tiles, arranged by an optimiser for fairness |
| Grand Isle | 3–4 | 11 | Original 24-hex design for 4 players |
| Claude's Isle | 3–4 | 10 | Designed and playtested by AI (see docs/claudes-isle.md) |
| ⚓ Heading for New Shores | 3–4 | 14 | Seafarers: official maps; sail to small islands (+2 VP each) |
| ⚓ The Four Islands | 3–4 | 13 | Seafarers: official maps; four islands, +2 VP per new island |
| ⚓ Greater Catan | 3–4 | 18 | Seafarers (Treasures, Dragons & Adventurers): new islands without numbers; reaching them takes numbers from a supply, then from the home island |
| ⚓ Claude's Archipelago | 3–4 | 13 | Seafarers, designed and playtested by AI: symmetric home islands, a fogged lagoon, treasure islets (see docs/claudes-archipelago.md) |
| ⚓ The Fog Islands | 3–4 | 12 | Seafarers: official maps; explore the fog by road or ship, new land pays 1 card |
| ⚓ Through the Desert | 3–4 | 14 | Seafarers: official maps; cross the desert or sail to new regions (+2 VP each) |
| ⚓ New World | 3–4 | 12 | Seafarers: random archipelago every game |
| Duel Isle | 2 | 9 | Original 16-hex design for one-on-one games |

Every random map can use *Official spiral*, *Random* (no adjacent 6/8) or *Balanced (calculated)*
number placement, harbors in *official positions* or *anywhere on the coast*, and the desert
*random* or *in the centre*. The start screen shows a fairness report for the generated map.

**Points to win** can be changed on the start screen: up to 15 with standard pieces, or 18 with
*Extended pieces* (*Claude's Archipelago*: 20, or 24 with extended pieces). See `docs/ai-and-scenarios.md` for the simulations behind these limits.

## Computer players
* **Easy:** heuristic play with lots of randomness. Generous trader, doesn't target the leader.
* **Medium:** goal-planning heuristics (what to build next and how many turns until it can afford it),
  card counting from public events, smart robber placement, and refusal to trade with a player close to winning.
* **Hard:** no randomness, blocks spots opponents are racing for, targets the leader (including
  likely hidden VP cards) with the robber, and is a tougher trader.

Each computer player also has three **skill settings** on the start screen, each *Basic*,
*Medium* or *Aggressive*:

| Skill | What it changes |
|---|---|
| Expansion | How much it wants settlements, roads and ships. Aggressive also races you for the spots you want and plans its starting spots ahead; Basic picks spots carelessly |
| Trading | How many offers it makes, how good a deal it insists on, how much it values harbors. Basic hardly proposes trades and gives cards away cheaply |
| Building | How much it wants cities and development cards, and how carefully it chooses them |

The side panel shows them as `Exp▲ Trd● Bld▼` (▲ Aggressive, ● Medium, ▼ Basic); hover for the words.
Measured over 300 bot games per skill (Medium level, classic map): a bot with that one skill on
Basic wins 20–30% where a Medium one wins 35–43%. All-Basic wins 15%. Aggressive plays
that part of the game harder and more precisely, but is about as strong as Medium overall.

The bots only use information a human in their seat would have. Opponent hands are estimated
from public events (card counting); they never look at your hand.

## Project layout
```
src/engine/     rules engine (pure, deterministic, seeded RNG), board geometry, types
src/scenarios/  scenario catalogue + map generator / fairness optimiser
src/ai/         heuristic bot, headless runner, experimental Monte Carlo search (simulator only)
src/ui/         SVG board renderer, original artwork, app (panels, dialogs, animations, online client)
src/net/        messages between browser and game server
server/         online game server: rooms, private views, computer players, saving (docs/online-plan.md)
sim/            bot-vs-bot simulator for AI strength and scenario balance
tests/          rule tests (vitest)
```

## Development commands
```bash
npm test                                            # rule and server tests
npm run e2e:online                                  # two browsers play an online game through a local server
npm run typecheck
npx tsx sim/simulate.ts classic 300 hard,medium,easy # strength ladder
npx tsx sim/simulate.ts duel 300 medium,medium       # scenario balance (wins by seat)
python3 scripts/make-share-zip.py HexIsles.zip      # a zip to share: game + player guide + source
```
