# Digital Catan-style Game: Rules Research and AI Opponent Design

*Scope: base game + Seafarers expansion, 1 human vs. up to 2 computer players, played on a PC.*

> **About the name:** Game rules and mechanics can be reused freely, but "Catan", its artwork and its branding are trademarks. The build plan below uses the same mechanics under an original working title (**"Hex Isles"**) with our own artwork. For personal play that is the safe route. If you only want to play, the official *Catan Universe* app already exists.

---

## Part 1: How the base game works

### 1.1 Components
| Item | Detail |
|---|---|
| Land hexes (19) | 4 Forest (Lumber), 4 Pasture (Wool), 4 Fields (Grain), 3 Hills (Brick), 3 Mountains (Ore), 1 Desert |
| Number tokens (18) | 2, 3,3, 4,4, 5,5, 6,6, 8,8, 9,9, 10,10, 11,11, 12. There is no 7, and the desert gets no token. 6s and 8s must not be adjacent. |
| Harbors (9) | 4 generic (3:1) + 5 specific (2:1, one per resource) |
| Resource cards | 19 of each of the 5 resources (the bank can run out) |
| Development cards (25) | 14 Knight, 5 Victory Point, 2 Road Building, 2 Year of Plenty, 2 Monopoly |
| Per player | 5 settlements, 4 cities, 15 roads |
| Special cards | Longest Road (2 VP), Largest Army (2 VP) |

### 1.2 Building costs
| Build | Cost | Notes |
|---|---|---|
| Road | Brick + Lumber | Must connect to your own road, settlement or city |
| Settlement | Brick + Lumber + Grain + Wool | 1 VP. Distance rule: no settlement on any adjacent intersection. Must touch your road (after setup). |
| City | 2 Grain + 3 Ore | Upgrades a settlement. 2 VP, double production. |
| Development card | Ore + Grain + Wool | Drawn blind from the deck |

### 1.3 Setup ("snake draft")
Players go in order 1→N, each placing a settlement and an attached road, then go N→1 placing a second settlement and road. The second settlement immediately produces one card from each adjacent hex. **This is the single most important decision for the AI.**

### 1.4 Turn structure
1. **Roll** 2d6. (A Knight may be played before rolling.)
2. **Production:** every hex with that number pays 1 card per adjacent settlement and 2 per city, unless the robber sits on it. If the bank can't pay everyone in a resource, nobody gets that resource (unless only one player is owed it).
3. **On a 7:** anyone holding more than 7 cards discards half (rounded down). The roller moves the robber to a new land hex and steals 1 random card from a player with a building next to it.
4. **Trade:** with other players (any ratio, only the active player trades) and with the bank at 4:1, 3:1 at a generic harbor, or 2:1 at a specific harbor.
5. **Build** in any order. Trading and building can be mixed freely.
6. **Development cards:** at most one per turn, and not one bought this turn. Victory Point cards are the exception: they stay hidden and count immediately.

### 1.5 Development cards
- **Knight:** move the robber and steal. Counts toward Largest Army (3+ knights, and must beat the current holder).
- **Road Building:** place 2 free roads.
- **Year of Plenty:** take any 2 resources from the bank.
- **Monopoly:** name a resource. Every opponent gives you all of theirs.
- **Victory Point:** a hidden 1 VP.

### 1.6 Winning
The first player to reach **10 VP on their own turn** wins. Longest Road needs an unbroken chain of 5+ roads, and an opponent's settlement can break the chain.

### 1.7 Probability reference (used heavily by the AI)
| Number | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Ways /36 ("pips") | 1 | 2 | 3 | 4 | 5 | 6 | 5 | 4 | 3 | 2 | 1 |

An intersection's expected cards per roll = Σ(pips of adjacent hexes) / 36.

---

## Part 2: What Seafarers adds

| Feature | Rule summary |
|---|---|
| **Sea hexes & islands** | Boards have open sea and several islands. The layout is set by a *scenario*, and boards are usually bigger and irregular. |
| **Ships** | Cost Lumber + Wool. 15 per player. They sit on edges that border sea and act as "roads on water". A ship chain must start from your settlement or city on the coast. A road can't connect directly to a ship (or vice versa) except through a settlement or city. |
| **Moving ships** | Once per turn you may move one ship at the *open end* of a shipping route (not attached to a building at that end), provided it wasn't built this turn. |
| **Longest Trade Route** | Replaces Longest Road. Roads and ships both count, but they must be linked through a settlement or city to form one chain. |
| **Gold fields** | When a gold field's number is rolled, adjacent players take a resource *of their choice* (1 per settlement, 2 per city). There are no gold cards. |
| **The pirate** | A second robber that lives on sea hexes. On a 7 or a Knight, you choose to move either the robber (land) or the pirate (sea). With the pirate, you steal from a player who has a ship next to it. Ships can't be built or moved next to the pirate. |
| **Island bonus** | The first settlement on a new island (other than your home island) earns special victory point chits, usually 1 or 2 depending on the scenario. |
| **Fog / exploration** | Some scenarios start with hidden hexes that are revealed when a ship or road reaches them, often with a reward. |
| **Scenarios** | The rulebook includes scenarios such as *Heading for New Shores*, *The Four Islands*, *The Fog Islands*, *Through the Desert*, and a campaign with special rules (Forgotten Tribe, Cloth for Catan, Pirate Islands, Wonders, New World). The VP goal is usually 12–14, and some scenarios add their own pieces (cloth tokens, pirate fortresses, wonders). The exact list varies by edition. |

**Implementation consequence:** the map must be **data-driven**. Each scenario is a file (hex layout, tile pool, number pool, harbors, VP target, special rules flags). The rules engine applies scenario *hooks* rather than hard-coded rules.

---

## Part 3: Software architecture

```
┌──────────────────────────┐     actions      ┌──────────────────────────┐
│ UI (board render, input) │ ───────────────▶ │  Rules Engine (pure)     │
│  - human player          │ ◀─────────────── │  state + action → state  │
└──────────────────────────┘   new state /    │  legalActions(state, p)  │
            ▲                  events         └────────────┬─────────────┘
            │                                              │ PlayerView (hidden info removed)
            │                                 ┌────────────▼─────────────┐
            └──────── animations ──────────── │  AI players (1 or 2)     │
                                              │  run in a worker thread  │
                                              └──────────────────────────┘
```

### 3.1 Key design decisions
1. **Pure, deterministic rules engine.** `applyAction(state, action) → newState` with a seeded RNG stored *in the state*. That enables undo, replays, save/load, unit tests and, critically, **AI simulation** (the AI clones the state and plays forward).
2. **`legalActions(state, player)`** is the single source of truth. The UI highlights legal spots from it, and the AI chooses from it. The AI can never cheat or make an illegal move.
3. **Hex geometry:** axial/cube coordinates for hexes. Precompute a graph of hexes ↔ vertices (intersections) ↔ edges. Every rule (distance rule, adjacency, longest route) becomes a graph query. Edges carry `isLand / isSea / isCoast` flags so roads vs. ships are easy to check.
4. **Hidden information:** the AI gets a `PlayerView`: its own hand, public piece positions, every opponent's *card count*, dev-card counts, and the public event log. It does **not** see your cards. Like a good human, it can *card-count* from the log (production is public, trades are public, only steals are uncertain).
5. **Phase state machine:** `SETUP_1 → SETUP_2 → ROLL → (DISCARD → MOVE_ROBBER/PIRATE → STEAL) → MAIN → END_TURN → GAME_OVER`, plus sub-states for Road Building, Year of Plenty, gold-field choice and trade negotiation.

### 3.2 Recommended tech stack
| Option | Pros | Cons |
|---|---|---|
| **TypeScript + React + SVG/Canvas, run in a browser or packaged with Electron/Tauri** (recommended) | Hex boards render well in SVG, AI runs in a Web Worker without freezing the UI, easy to iterate, runs on any PC | Needs Node tooling |
| Python + Pygame | Simple, good for AI experiments | Weaker UI, slower MCTS |
| Godot (GDScript/C#) | A real game engine with animations and sound | More setup, steeper learning curve |

---

## Part 4: Designing the computer players

### 4.1 Why Catan is hard for an AI
- **Randomness** from dice, dev-card draws and steals.
- **Hidden information:** opponent hands and dev cards.
- **Multi-player:** there's no single opponent to minimize.
- **Huge action space,** especially trades (any bundle for any bundle).
- **Negotiation** with the human.

Research findings: plain reinforcement learning (Q-learning) does poorly, while **Monte-Carlo Tree Search (MCTS)** with domain knowledge beats heuristic bots (Szita, Chaslot & Spronck 2009; "Optimizing UCT for Settlers of Catan"). The open-source **JSettlers** heuristic bots are the standard benchmark. Its "Smart" bot (goal planning + evaluation) is the model for our medium tier.

### 4.2 Recommended approach: layered AI
Build in three layers. Each layer works on its own and makes the next one stronger.

#### Layer 1: Evaluation model (shared by all difficulty levels)
**Resource value model.** A resource is worth more if it's scarce for *this* player and needed for its current goal:
```
value[r] = base[r] × (1 + scarcity[r]) × goalNeed[r]
scarcity[r] = 1 / (1 + myExpectedIncome[r] × k) adjusted by harbor ratio
```
**Position score** (used to rank board states):
```
score = 1.0  × VP
      + 0.9  × expectedCardsPerTurn (pip-weighted, robber-adjusted)
      + 0.3  × resourceDiversity (number of resource types produced)
      + 0.25 × harborAccess (weighted by own production of that resource)
      + 0.2  × reachableGoodSpots (open intersections within 2 roads/ships)
      + 0.4  × devCardsInHand + Longest Route / Largest Army proximity
      − 0.15 × handSize above 7 (robber risk)
      − threat penalty for opponents close to winning
```
The weights are tunable. Personalities are just different weight sets (see 4.4).

#### Layer 2: Decision heuristics (Easy/Medium bots)

| Decision | Heuristic |
|---|---|
| **Initial settlements** | Score every legal intersection: pips + diversity bonus + bonus for scarce resources on this board (brick/ore usually) + harbor synergy + Seafarers bonuses (gold, coastal access to islands). The 2nd pick *complements* the 1st (fills missing resources) and considers its immediate starting cards. Look ahead at what opponents will grab next in the snake order. |
| **Initial road/ship** | Point toward the best reachable free intersection. |
| **Strategic goal** | Each turn pick a goal: *City*, *Settlement at X*, *Dev card*, *Road toward X*, *Ship toward island Y*. Rank by `(score gain) / (turns needed to afford)`, estimated from income. This is the JSettlers "build plan" idea. |
| **Spending** | Build the goal if affordable. Otherwise trade toward it (bank/harbor first, players second), then consider cheaper side-buys that don't delay the goal. |
| **Roads / ships** | Shortest path (BFS) on the edge graph to the target intersection, pricing in competition (who else can reach it first). Extend for Longest Route only when it decides 2 VP. |
| **Robber / pirate** | Target the leader's (or the human's) best producing hex. Never your own. Prefer hexes where the victim has a city and many cards. Pirate: block an opponent's shipping route toward a contested island. |
| **Steal from** | The player with the most cards, weighted by leader status. |
| **Discard on 7** | Keep cards that complete the current goal, discard the most plentiful/least needed. |
| **Knight** | Play when the robber is on your hex, when it secures or keeps Largest Army, or before rolling if you have 7+ cards. |
| **Monopoly** | Use card counting to pick the resource with the highest estimated total in opponents' hands, ideally one you can convert at a 2:1 harbor. |
| **Year of Plenty / Road Building** | Play when it completes a build this turn. |
| **Gold field** | Take whatever is missing for the current goal. |
| **Ship moving** | Move the open-end ship toward a better target if the old route is now blocked or pointless. |

#### Layer 3: Search (Hard bot)
**Determinized MCTS (Information-Set MCTS):**
1. For each iteration, *sample* a guess at hidden info (opponent hands consistent with card counting, the dev-deck order, future dice).
2. Run UCT search over *macro-actions*: "build settlement at X", "buy dev card", "trade toward goal", "end turn". Avoid raw micro-moves to keep the tree small.
3. Rollouts use the Layer 2 heuristic policy (not random play, which is far too weak in Catan), truncated after ~N turns and scored with the Layer 1 evaluation.
4. Budget: ~0.5–2 s per decision in a Web Worker. More time means a stronger bot, which also makes a natural difficulty slider.

The search is used for the decisions that matter most: setup placement, building/goal choice and robber placement. Trading stays heuristic.

### 4.3 Trading with you (the human)
This is what makes AI opponents feel alive.
- **Evaluating your offer:** accept if `Σ value(received) − Σ value(given) > threshold`. The threshold rises when the offer helps *you* more than it helps the bot (estimated by how much it advances your likely goal). The bot **refuses all trades with a player at 8+ VP** (a common human rule of thumb).
- **Making offers:** when a bot is one resource short of its goal, it proposes a 1-for-1 or 2-for-1 to whoever (per card counting) likely holds that resource.
- **Counter-offers:** generated by searching small bundles (≤2 cards each side) that pass the bot's threshold.
- **AI ↔ AI trading:** allowed, but each bot treats the other as an opponent (no collusion against you), with a difficulty option for "bots gang up on the leader".
- **Trade memory:** remember who refused what so the bot doesn't spam the same offer.

### 4.4 Two distinct opponents
Since you can face two bots at once, give them different **personalities** (weight presets) so games feel varied:

| Personality | Style | Weight changes |
|---|---|---|
| **The Builder** | Ore/grain cities, dev cards, Largest Army | ↑ city & ore/grain value, ↑ dev cards |
| **The Explorer** | Brick/lumber, expansion, Longest Route, ships and islands in Seafarers | ↑ road/ship, ↑ new-island bonus, ↑ harbor value |
| **The Merchant** (optional) | Trade-heavy, harbor-focused | ↓ trade threshold, ↑ harbor synergy |

### 4.5 Difficulty levels
| Level | Engine | Tweaks |
|---|---|---|
| Easy | Layer 2 heuristics | Random noise in scoring, no card counting, generous trades, doesn't target the leader |
| Medium | Layer 2 + card counting | Sensible robber targeting, refuses trades with the leader |
| Hard | Layer 3 MCTS | Full card counting, ~1–2 s thinking, coordinated "stop the leader" logic |

### 4.6 Seafarers-specific AI considerations
- **Exploration value:** unknown/fog hexes get an *expected* value (the average of the remaining tile pool) plus the discovery reward.
- **Island race:** island bonus VPs are worth a lot. The goal planner compares "ship path to island Y (cost in Lumber+Wool, turns)" against land options.
- **Gold fields:** value a gold hex at ~1.3–1.5× its pips because it is a wildcard.
- **Ship vs. road:** both feed the same route-length calculation. Linking them requires a coastal settlement, which the planner must recognize as a *bridge* node.
- **Pirate defense:** avoid long ship chains near the pirate's reachable hexes when carrying many cards.
- **Scenario hooks:** scenario-specific goals (cloth, pirate fortresses, wonders) plug in as extra goal types for the planner. Start with the simpler scenarios (New Shores, Four Islands, Fog Islands, Through the Desert).

---

## Part 5: Testing the AI
- **Headless simulator:** run thousands of bot-vs-bot games with fixed seeds, track win rate, average game length, illegal-action attempts (should be 0) and average VP.
- **Tuning:** adjust weights via self-play (simple hill-climbing or a genetic algorithm on the weight vector).
- **Rule tests:** unit tests for the distance rule, longest route (including broken chains and ship/road links), bank shortages, discard rounding, the dev-card timing rule and the ship-move rule.
- **Sanity targets:** Hard should beat Medium about 50% of the time in 3-player games (a fair share would be 33%). Medium should clearly beat Easy.

---

## Part 6: Build roadmap
| Phase | Deliverable |
|---|---|
| 1 | Hex geometry + board generation (base 3–4 player map) + rendering |
| 2 | Full base-game rules engine + hot-seat play (no AI) + save/load |
| 3 | Easy/Medium heuristic bots, 1 human + 2 bots, bot trading with the human |
| 4 | Headless simulator, weight tuning, personalities |
| 5 | Seafarers: sea hexes, ships, ship movement, pirate, gold, island bonuses, scenario file format |
| 6 | Seafarers scenarios one by one + bot extensions |
| 7 | Hard bot (determinized MCTS), polish (animations, sound, game log, stats) |

---

## Sources
- Seafarers overview: https://en.wikipedia.org/wiki/Catan:_Seafarers
- Seafarers rules summary: https://colonist.io/catan-rules/seafarers
- Seafarers rules: https://ultraboardgames.com/catan/seafarers-game-rules.php
- Official site: https://catan.com/seafarers
- Szita, Chaslot, Spronck – *Monte-Carlo Tree Search in Settlers of Catan* (2009): https://link.springer.com/doi/10.1007/978-3-642-12993-3_3
- *Optimizing UCT for Settlers of Catan*: https://meriva.pucrs.br/dspace/bitstream/10923/13365/2/Optimizing_UCT_for_Settlers_of_Catan.pdf
- *Playing Catan with Cross-dimensional Neural Network* (2020): https://arxiv.org/pdf/2008.07079
- Evolvers of Catan (JSettlers benchmark notes): https://cs.carleton.edu/cs_comps/2021/game-ai/Final-Results/Evolvers-of-Catan-Website/files/Evolvers-of-Catan-Technical-Documentation.pdf
