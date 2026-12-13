HEX ISLES  -  an island trading and building game for one player against the computer
=====================================================================================

Hex Isles is a board game for your PC. You settle islands, collect resources, trade
and build, against 1 to 3 computer players. It works like the well-known hex-island
trading game, with its "seafarers" expansion, but with its own name and artwork.
It was written with the help of Claude (an AI). The maps, computer players and
artwork are all original.


1. STARTING THE GAME
--------------------
  * Double-click  HexIsles.html
  * It opens in your web browser (Chrome or Edge work best; Firefox is fine too).
  * There is nothing to install and no internet connection is needed.
  * If Windows asks which program to use, choose Chrome or Edge.

On the start screen:
  1. Pick a scenario (a map) on the left. "Classic Isle" is a good first game.
  2. Pick your character. Your pieces take its colour.
  3. Choose how many computer opponents you want (1-3) and how good they are.
  4. Press  Start game.


2. HOW TO WIN
-------------
Be the first to reach the target number of victory points (VP), usually 10.
You score points for:
  * a settlement ..................... 1 VP
  * a city ........................... 2 VP
  * Longest Road (5+ roads in a row, longer than anyone else's) ... 2 VP
  * Largest Army (3+ knights played, more than anyone else) ........ 2 VP
  * victory point development cards . 1 VP each (kept secret until you win)
  * on sea maps: your first settlement on a new island ............. often +2 VP


3. THE BASICS IN 1 MINUTE
-------------------------
The board is made of hexagon tiles. Each tile produces one resource:

    Hills -> brick    Forest -> lumber   Pasture -> wool
    Fields -> grain   Mountains -> ore   (Desert produces nothing)

Each tile has a number from 2 to 12. Settlements and cities sit on the corners
of tiles.

SETUP: everyone places 2 settlements, each with a road. Order: 1-2-3, then 3-2-1.
Your second settlement gives you your first cards.

YOUR TURN:
  1. ROLL the dice. Every tile with that number pays a card to each settlement
     touching it (a city gets 2).
     The dots under a number show how often it comes up: 6 and 8 are the most likely.
  2. TRADE with the bank (4 of a kind for 1), with a harbor (3:1 or 2:1),
     or ask the other players.
  3. BUILD:
        Road ........... brick + lumber
        Settlement ..... brick + lumber + wool + grain
        City ........... 2 grain + 3 ore   (replaces one of your settlements)
        Dev card ....... wool + grain + ore
        Ship (sea maps)  lumber + wool
  4. END your turn.

THE ROBBER (rolling a 7):
  * Anyone holding more than 7 cards gives back half.
  * The player who rolled moves the robber to a tile. That tile stops producing
    while the robber is on it, and that player steals 1 card from someone next to it.
  * A Knight development card also moves the robber.

New settlements must be on your road, and at least 2 corners away from any other
settlement.


4. SEA MAPS (the anchor-marked scenarios)
-----------------------------------------
  * SHIPS work like roads, but on water. They link your coast to other islands.
    A ship at the open end of a line may be moved once per turn.
  * THE PIRATE: on a 7 you may move the pirate (a sea tile) instead of the robber.
    It blocks ships next to it and steals from ship owners.
  * GOLD FIELDS pay any resource you choose.
  * NEW ISLANDS: your first settlement on another island is worth bonus points.
  * FOG (The Fog Islands, Claude's Archipelago): grey "?" tiles are unexplored.
    Build a road or ship next to one and it turns over. New land pays you 1 card.


5. THE MAPS
-----------
  Base game:
    Classic Isle ........ the standard island, new layout every game
    Beginner Isle ....... the official starter map (always the same)
    Balanced Isle ....... arranged by computer to be as fair as possible
    Grand Isle / Large Isle . bigger islands, longer games
    Claude's Isle ....... designed and playtested by AI
    Duel Isle ........... small map for you against 1 computer player
  Sea maps:
    Heading for New Shores, The Four Islands, The Fog Islands,
    Through the Desert .. the official expansion maps
    New World ........... a new random archipelago every game
    Claude's Archipelago  designed and playtested by AI: identical home
                          islands around a fogged lagoon with a desert crater

You can also change the number of points needed to win on the start screen
(more points = a longer game).


6. CONTROLS
-----------
  Build ............. click a build button, then click a glowing spot on the board
  Roll dice ......... R            End turn ......... E
  Trade ............. T            Pause computer ... P
  Cancel ............ Esc          Save ............. Ctrl+S
  Undo .............. Ctrl+Z (take back building moves this turn)
  Zoom .............. mouse wheel over the board; drag to move; "Reset view"
  Speed ............. the Slow <-> Fast bar at the top
  Statistics ........ "Stats" button (dice rolls, robber, your record)

Trading tips:
  * Choose what you give and what you want, then "Ask players" or "Trade with bank".
  * Not sure what to offer? Pick only what you need and press "What do you want?":
    each computer player tells you its price.
  * Computer players may come back with a counter-offer.


7. COMPUTER OPPONENTS
---------------------
Each opponent has a level:
  Easy ...... makes mistakes, trades generously
  Medium .... plans ahead and counts the cards everyone takes
  Hard ...... plays to win, blocks your best spots, targets the leader

...and three style settings, each Basic / Medium / Aggressive:
  Expansion (settling and roads), Trading, Building (cities and dev cards).
The computer players never look at your cards. They only know what any player
at the table could have seen.


8. PLAYING ONLINE WITH FAMILY
----------------------------
If the family has a Hex Isles game server, open its address in your browser (or type the
address under "Play online with family" on the start screen).
  * To host: set opponents to "Person (online)", press "Create online game" and share the
    code (like HX-4821) or the link. Press "Start game" when everyone has joined.
  * To join: type the code and press "Join".
  * Close the browser any time: "My online games" brings your games back.
  * Menu -> "Let the computer play for me" if you have to go.


8b. SAVING
-----------
  * The game saves itself after every move: "Resume last game" on the start screen.
  * "Save" writes a .hexsave file you can keep. Open it again with "Load game...".
  * "Link a stats folder..." (start screen) keeps your win record in a folder you choose.


8c. CAMPAIGN
------------
Press "Campaign" on the start screen: 12 stages from a small island against two easy
computer players to big sea maps against three hard ones. New random opponents every
attempt; win a stage to unlock the next.


9. TIPS FOR A FIRST GAME
------------------------
  * Start on numbers like 5, 6, 8 and 9: they come up most often.
  * Try to touch all five resources between your two starting settlements.
  * Brick and lumber build roads and settlements early; ore and grain build cities later.
  * Don't hold more than 7 cards when a 7 might be rolled: spend them!
  * Harbors are great if you produce a lot of one resource.


10. WHAT'S IN THIS ZIP
----------------------
  HexIsles.html ....... the game (this is all you need to play)
  README.txt .......... this file
  Source code\ ........ the full program, for anyone curious how it works.
                        It is written in TypeScript. To run it from source you need
                        Node.js (nodejs.org). Then, in that folder:
                            npm install
                            npm run dev        (play at http://localhost:5173)
                            npm test           (run the rule tests)
                        Source code\README.md and Source code\docs\ explain the design,
                        the computer players and how the AI-designed maps were made.

Have fun!
