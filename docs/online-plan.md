# Online play — build plan (Option 4: a real game server)

**Goal (from the user):** family members around the world play Hex Isles together over the
internet: humans and computer players at one table, games that survive disconnects and server
restarts. The user is arranging hosting; we deliver a server that runs anywhere (a Node.js
process or a Docker container) plus the browser client. The offline single-file game must keep
working exactly as before.

**Working mode:** autonomous. A scheduled check-in resumes this session; each run reads this
file, does the next unchecked step, runs the checks, commits and pushes, and ticks the box here.
Keep every commit green (`npx tsc -p .`, `npx vitest run`).

## Architecture
- **Authoritative server.** `server/` runs the existing pure engine (`src/engine`) and bots
  (`src/ai`). Clients never apply rules themselves online; they send actions and receive state.
  The engine already throws on illegal actions, so the server validates by applying.
- **Hidden information.** Each player receives a *view* of the state. Other players' cards
  become counts, dev cards are hidden (VP cards too), and the dev deck, fog stack and RNG state
  are never sent. The RNG matters: it would predict dice and cards.
- **Transport.** WebSocket (`ws` package) for play, plain HTTP for the client files and
  `/api/health`. JSON messages defined in `src/net/protocol.ts`, shared by client and server.
- **Identity.** No passwords at first: a random player token kept in the browser, plus a display
  name and avatar. Optional `FAMILY_PASSWORD` (server environment variable) is required to create or
  join rooms, so a public server is not open to strangers.
- **Rooms.** A host creates a room (scenario, points, seats: human / computer with level and
  skills) and gets a short code (e.g. `HX-4821`) to share. Others join with the code; the host
  starts. Seats are claimed by token, so a player can close the browser and come back.
- **Persistence.** Every room is saved as JSON in `DATA_DIR` after each action; on start the
  server loads all rooms, so games resume after a restart or deploy.
- **Bots on the server** take their turns with short delays. Trades between humans are offers
  the other human answers in their own browser; offers to bots use the existing bot logic.
- **Client.** The same app. The game screen talks to a *driver*: `LocalDriver` (today's
  behaviour, offline file) or `OnlineDriver` (WebSocket). The start screen gets an **Online**
  section: name, create room, join with code, my open games.

## Milestones
- [x] **M1 Server core (no network).** `server/room.ts`: Room with seats, start, apply action
  per seat with actor checks, bot driver (injectable clock for tests), discard/gold/steal for
  humans, trade offers between humans and bots, per-player view filter, JSON save/load.
  Unit tests: a full game with 2 scripted "humans" + 1 bot finishes; views never leak hands,
  dev cards, deck, fog stack or RNG; illegal actions are refused; save → load → continue.
- [x] **M2 Network.** `server/index.ts`: HTTP (static client + `/api/health`) and WebSocket.
  `src/net/protocol.ts` message types. Integration test with real sockets: create room, join,
  start, play to the end with scripted clients; reconnect mid-game with the same token.
- [x] **M3 Lobby & identity.** Tokens, names, avatars; create/join by code; list my rooms;
  host settings and seat changes before start; replace a missing player by a bot; chat;
  `FAMILY_PASSWORD`; input validation and message size/rate limits.
- [x] **M4 Client online mode.** Driver refactor of `src/ui/app.ts` (offline behaviour unchanged,
  checked by the existing browser playthrough); Online section on the start screen; lobby
  screen; game screen fed by server views; offers between humans; connection indicator and
  automatic reconnect; whose-turn display for remote players.
- [x] **M5 Hardening.** Server restart resumes rooms; idle/abandoned rooms expire (e.g. 30 days);
  turn reminder text ("waiting for Anna"); optional "computer plays for me when I am away";
  end-of-game stats per player; security review of the message handlers.
- [x] **M6 Hosting kit.** `npm run build:server`, `npm start`, `Dockerfile`, `docs/hosting.md`
  with step-by-step guides (Render, Fly.io, Railway, a small VPS), environment variables, HTTPS
  note, backups of `DATA_DIR`.
- [x] **M7 Release Ver16.** Playwright end-to-end: two browsers (two humans) + a bot play a full
  online game against a locally started server. All usual release checks. Offline
  `releases/HexIsles.Ver16.html` still works. CHANGELOG, README, next-steps; push.

## Progress log
(Newest last. One line per run: date, what was done, what is next.)
- 2026-12-11: plan written; scheduled check-in every 6 hours created (Hex Isles online build: continue). Starting M1.
- 2026-12-11: M1 done: server/room.ts (seats, lobby, start, actions per seat, computer moves via an injectable scheduler, trade offers with answers / counter-offers, autoplay, hand a seat to the computer, chat, per-player views, save/load incl. fog). tests/server-room.test.ts: 6 tests (full game 2 people + 1 bot, no leaks, refusals, lobby, save/reload fog game, autoplay). Next: M2 network (ws).
- 2026-12-11: M2 done: server/index.ts (HTTP static + /api/health, WebSocket /ws, rate limit, 64 KB message cap, FAMILY_PASSWORD), server/store.ts (one JSON file per room, atomic writes, reload on start), src/net/protocol.ts. Board sent once per connection without the fog stack (the map seed is hidden: it would predict the dice). tests/server-net.test.ts: full game over real sockets with reconnect and server restart; password + bad input. Dev run: npm run server:dev. Note for M5: one full-suite run hung until the test client got request timeouts; check the server never drops a reply. Next: M3 lobby details, then M4 client.
- 2026-12-11: M3 done: tokens, names, characters (no colour clashes on join), create/join by code, my rooms, host-only seats/settings before start, chat, replace with computer, autoplay, password, limits. Lobby test over sockets. Client must HTML-escape chat and names (stored as typed). Next: M4 client online mode.
- 2026-12-11: M4 core working: src/ui/online.ts (connection, auto-reconnect, token), start-screen *Play online* panel (server address, family password, Create / Join / My online games, /join/HX-XXXX links), opponents can be *Person (online)*, lobby screen (code, link, seats, chat, host starts), game screen fed by server views (no local rules or bots online; Save/Pause hidden; Chat button; connection dot), online trade offers (my offer window with live answers and counter-offers; incoming offers Accept/Decline), online menu (computer plays for me, host hands a seat to the computer). Browser test: two browsers + a computer played a full game against `npm run server:dev` with no errors (scratchpad online-e2e.cjs); offline playthroughs unchanged. Still to do in M4: counter-offer button for people answering an offer; keep this e2e script in the repo (tests/e2e). Then M5.
- 2026-12-11: M6 mostly done early: docs/hosting.md (Render, Fly.io, Railway, VPS + Caddy, Docker), Dockerfile + .dockerignore, npm run build:web / build:server (esbuild bundle) / start. Checked: npm start serves the page, /join links and /api/health; production-only install runs. NOT checked: docker build (no Docker daemon in this sandbox). M4: counter-offers for people (and computers weigh counters); e2e moved to tests/e2e + npm run e2e:online.
- 2026-12-11: M4 done (e2e on Classic and Claude's Archipelago: two browsers + computer, full games, counter-offers, no errors; runner fixed to stop its server). M5 done: rate-limited requests still get a reply (the earlier hang), max 20 unfinished games hosted per player, games untouched for ROOM_EXPIRE_DAYS (60) are deleted, computer turn guard (80 moves), fuzz test with 3000 malformed actions (state stays sound, game still finishes). Security review of handlers: inputs clipped/validated, 64 KB cap, spectators see no hands. Next: M6 leftovers (docker build untested here), then M7 release Ver16.
- 2026-12-11: M6 + M7 done. Ver16 released: releases/HexIsles.Ver16.html (offline game + can join a server by address) and the server (npm run build:server / npm start / Dockerfile). Release checks: tsc, 61 tests (stable over 6 runs after making the rate limit configurable: scripted test players act faster than people), classic sim unchanged, offline playthroughs (Classic, Claude's Archipelago), online e2e (Classic, Archipelago, Fog Islands), joining from the released file over file:// and reopening via My online games. Fixed on the way: a join code typed without HX- was not accepted. Not verified here: docker build (no daemon) and a real hosting provider. Scheduled check-in disabled.
