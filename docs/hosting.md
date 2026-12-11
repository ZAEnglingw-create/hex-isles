# Hosting the Hex Isles game server

The server is one small Node.js program. It serves the game page, runs the games (rules and
computer players) and saves every game to a folder. Family members only need a web browser and
the address.

## What any host needs
| Need | Why |
|---|---|
| **Node.js 20 or newer** (or Docker) | runs the server |
| **One open port** (the host usually gives you one; the server reads it from `PORT`) | web page and game connection on the same port |
| **HTTPS** | browsers connect with `wss://` on HTTPS pages; every host below gives you HTTPS for free |
| **A persistent disk folder** for `DATA_DIR` (a few MB) | saved games survive restarts and updates |
| **WebSockets allowed** | the live game connection (all hosts below support it) |

Memory: about 100 MB. CPU: tiny (a game move takes milliseconds).

## Settings (environment variables)
| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 8080 | port to listen on |
| `DATA_DIR` | `./data` | folder for saved games: **put this on the persistent disk** |
| `STATIC_DIR` | `./dist` | the built game page (made by `npm run build:web`) |
| `FAMILY_PASSWORD` | (none) | if set, everyone must type it to play: **recommended on a public server** |
| `BOT_DELAY_MS` | 900 | pause before each computer move, so people can follow |
| `ROOM_EXPIRE_DAYS` | 60 | games nobody has touched for this many days are deleted |

## Build and run (any machine)
```bash
npm ci
npm run build:web        # the game page -> dist/
npm run build:server     # the server -> server-dist/index.js
FAMILY_PASSWORD=choose-one DATA_DIR=/var/hexisles npm start
```
Check it: open `https://<your address>/api/health`. It should answer `{"ok":true,...}`.
Then open `https://<your address>` and use **Play online with family** on the start screen.

## Option A: Docker (works on most hosts and on your own PC)
```bash
docker build -t hexisles .
docker run -d --name hexisles -p 8080:8080 -e FAMILY_PASSWORD=choose-one -v hexisles-data:/data hexisles
```
The image keeps saved games in `/data` (a Docker volume, so they survive updates).

## Option B: Render (render.com)
1. New → **Web Service** → connect the GitHub repository.
2. Runtime **Docker** (it finds the `Dockerfile`).
3. Add a **Disk**: mount path `/data`, 1 GB.
4. Environment: `FAMILY_PASSWORD` = your choice.
5. Deploy. Render gives an `https://<name>.onrender.com` address.
Note: free Render services sleep when unused and have no disk. Use a paid instance with a
disk, or games are lost when it restarts.

## Option C: Fly.io
```bash
fly launch --no-deploy            # pick a name and region near most of the family
fly volumes create hexisles_data --size 1
```
In `fly.toml` add:
```toml
[mounts]
  source = "hexisles_data"
  destination = "/data"
[http_service]
  internal_port = 8080
  auto_stop_machines = "off"
  min_machines_running = 1
```
Then `fly secrets set FAMILY_PASSWORD=choose-one` and `fly deploy`.

## Option D: Railway
New project → Deploy from GitHub repo (uses the `Dockerfile`) → add a **Volume** mounted at `/data` → variable `FAMILY_PASSWORD` → generate a domain.

## Option E: a small virtual server (VPS) you rent
Any Linux VPS with Docker: run the Docker command above. For HTTPS, put **Caddy** in front
(it gets certificates automatically):
```
hexisles.example.com {
  reverse_proxy localhost:8080
}
```

## Updating to a new version
Pull the new code and rebuild/redeploy. Saved games in `DATA_DIR` stay; running games continue
after the restart (players' browsers reconnect by themselves).

## Backups
Copy the `DATA_DIR` folder (one `HX-XXXX.json` file per game). To restore, put the files back
and restart.

## Notes
- Each person's identity is a random key stored in their browser. Playing from another device
  or browser makes a new player. They can still join a game's open seat with its code.
- Without `FAMILY_PASSWORD`, anyone who finds the address can start games on your server.
- Games nobody has touched for 60 days are deleted automatically (`ROOM_EXPIRE_DAYS`).
