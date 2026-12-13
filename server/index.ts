// The Hex Isles game server: serves the browser client over HTTP and runs online games over a
// WebSocket at /ws. Start with `npm start` (after `npm run build:server` and `npm run build:web`).
//
// Environment:
//   PORT             port to listen on (default 8080)
//   DATA_DIR         folder for saved games (default ./data)
//   STATIC_DIR       folder with the built browser client (default ./dist, from npm run build:web)
//   FAMILY_PASSWORD  if set, needed to play (keeps strangers out of a public server)
//   BOT_DELAY_MS     pause before each computer move (default 900)
//   ROOM_EXPIRE_DAYS games untouched this long are deleted (default 60)
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import { CHARACTERS } from '../src/ui/avatars';
import { getScenario } from '../src/scenarios/scenarios';
import { PROTOCOL_VERSION, type ClientMessage, type RoomSummary, type SeatSpec, type ServerMessage } from '../src/net/protocol';
import { Room, type Seat } from './room';
import { RoomStore } from './store';

export const SERVER_VERSION = '22.0.0';

export interface ServerOptions {
  port?: number;
  dataDir?: string | null;
  staticDir?: string | null;
  password?: string;
  botDelayMs?: number;
  expireDays?: number;
  /** messages per second each connection may send (bursts up to twice that); default 20 */
  rateLimit?: number;
  log?: (msg: string) => void;
}

interface Conn {
  ws: WebSocket;
  token: string | null;
  name: string;
  avatar?: string;
  rooms: Set<string>; // rooms this connection receives updates for
  boards: Set<string>; // rooms whose board this connection already has
  bucket: number; // rate limit tokens
  last: number;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

const clip = (s: unknown, n: number) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

function samePassword(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Turn a requested seat list into seats, giving computer players free characters. */
function makeSeats(specs: SeatSpec[], host: Conn): Seat[] {
  if (!Array.isArray(specs) || specs.length < 1 || specs.length > 6) throw new Error('Bad seat list');
  const used = new Set<string>();
  const seats: Seat[] = specs.map((s, i) => {
    const kind = s.kind === 'bot' ? 'bot' : 'human';
    const avatar = i === 0 && kind === 'human' ? host.avatar : s.avatar;
    const ch = CHARACTERS.find((c) => c.id === avatar && !used.has(c.id));
    if (ch) used.add(ch.id);
    return {
      kind,
      name: clip(s.name, 24) || (ch?.name ?? ''),
      color: ch?.color ?? '',
      avatar: ch?.id,
      ...(kind === 'bot' ? { level: (['easy', 'medium', 'hard'] as const).includes(s.level as 'easy') ? s.level : 'medium', skills: s.skills } : {}),
    };
  });
  // fill in characters (and with them colours) for seats without one
  for (const s of seats) {
    if (s.avatar) continue;
    const ch = CHARACTERS.find((c) => !used.has(c.id))!;
    used.add(ch.id);
    s.avatar = ch.id;
    s.color = ch.color;
    if (!s.name) s.name = s.kind === 'human' ? 'Open seat' : ch.name;
  }
  return seats;
}

export function startServer(opts: ServerOptions = {}): Promise<{ server: Server; port: number; store: RoomStore; close: () => Promise<void> }> {
  const log = opts.log ?? ((m: string) => console.log(m));
  const store = new RoomStore(opts.dataDir === undefined ? resolve('data') : opts.dataDir);
  const staticDir = opts.staticDir === undefined ? resolve('dist') : opts.staticDir;
  const password = opts.password ?? '';
  const conns = new Set<Conn>();

  const send = (c: Conn, m: ServerMessage) => {
    if (c.ws.readyState === c.ws.OPEN) c.ws.send(JSON.stringify(m));
  };
  const summary = (room: Room, token: string | null): RoomSummary => {
    const seat = token ? room.seatOf(token) : null;
    return {
      code: room.data.code,
      scenario: getScenario(room.data.settings.scenarioId).name,
      status: room.data.status,
      players: room.data.seats.map((s) => ({ name: s.name, kind: s.kind, taken: s.kind === 'bot' || !!s.token })),
      yourSeat: seat,
      yourTurn: seat !== null && room.data.status === 'playing' && room.data.state?.current === seat,
      updatedAt: room.data.updatedAt,
    };
  };
  const sendView = (c: Conn, room: Room) => {
    const needBoard = !!room.board && !c.boards.has(room.data.code);
    if (needBoard) c.boards.add(room.data.code);
    send(c, { t: 'room', view: room.view(c.token, needBoard) });
  };
  const broadcast = (room: Room) => {
    store.saveSoon(room);
    for (const c of conns) if (c.rooms.has(room.data.code)) sendView(c, room);
  };
  const wire = (room: Room) => {
    room.onChange = broadcast;
    if (opts.botDelayMs !== undefined) room.data.settings.botDelayMs = opts.botDelayMs;
  };
  const { loaded, failed } = store.load(wire);
  // forget games nobody has touched for a long time (checked at start and twice a day)
  const expire = () => {
    const limit = Date.now() - (opts.expireDays ?? 60) * 86400000;
    for (const room of [...store.rooms.values()]) {
      if (room.data.updatedAt >= limit) continue;
      store.remove(room.data.code);
      log(`removed old game ${room.data.code}`);
    }
  };
  expire();
  const expiry = setInterval(expire, 12 * 3600000);
  expiry.unref();
  for (const room of store.rooms.values()) room.kick(); // computers carry on after a restart
  if (loaded) log(`loaded ${loaded} saved game(s)`);
  for (const f of failed) log(`could not load ${f}`);

  // ------------------------------------------------------------------ HTTP
  const http = createServer((req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname === '/api/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, version: SERVER_VERSION, protocol: PROTOCOL_VERSION, rooms: store.rooms.size, players: conns.size, passwordRequired: !!password }));
      return;
    }
    if (!staticDir) {
      res.writeHead(404).end('Not found');
      return;
    }
    // static files; anything unknown gets the app (so links like /join/HX-ABCD work)
    const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    let file = join(staticDir, rel);
    if (!file.startsWith(resolve(staticDir)) || !existsSync(file) || statSync(file).isDirectory()) file = join(staticDir, 'index.html');
    if (!existsSync(file)) {
      res.writeHead(404).end('The game client is not built: run npm run build:web');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': extname(file) === '.html' ? 'no-cache' : 'public, max-age=3600' });
    res.end(readFileSync(file));
  });

  // ------------------------------------------------------------------ WebSocket
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 64 * 1024 });
  wss.on('connection', (ws) => {
    const rate = opts.rateLimit ?? 20;
    const c: Conn = { ws, token: null, name: '', rooms: new Set(), boards: new Set(), bucket: rate * 2, last: Date.now() };
    conns.add(c);
    ws.on('close', () => conns.delete(c));
    ws.on('message', (raw) => {
      // rate limit: about `rate` messages a second, bursts up to twice that
      const now = Date.now();
      c.bucket = Math.min(rate * 2, c.bucket + ((now - c.last) / 1000) * rate);
      c.last = now;
      if (c.bucket < 1) {
        // still answer a request, so the browser is not left waiting
        let rid = 0;
        try {
          rid = Number(JSON.parse(String(raw)).rid) || 0;
        } catch {
          /* not even JSON */
        }
        if (rid) send(c, { t: 'reply', rid, ok: false, error: 'Too many messages, slow down' });
        else send(c, { t: 'error', error: 'Too many messages' });
        return;
      }
      c.bucket--;
      let m: ClientMessage;
      try {
        m = JSON.parse(String(raw));
        if (typeof m !== 'object' || m === null || typeof m.t !== 'string') throw new Error();
      } catch {
        return send(c, { t: 'error', error: 'Bad message' });
      }
      const rid = typeof m.rid === 'number' ? m.rid : 0;
      try {
        const data = handle(c, m);
        if (rid) send(c, { t: 'reply', rid, ok: true, data });
      } catch (e) {
        if (rid) send(c, { t: 'reply', rid, ok: false, error: (e as Error).message });
        else send(c, { t: 'error', error: (e as Error).message });
      }
    });
  });

  const roomFor = (c: Conn, code: string): Room => {
    const room = store.get(code);
    if (!room) throw new Error('No game with that code');
    return room;
  };
  const watch = (c: Conn, room: Room) => {
    c.rooms.add(room.data.code);
    c.boards.delete(room.data.code); // a (re)watch always gets the board again
    sendView(c, room);
  };

  function handle(c: Conn, m: ClientMessage): unknown {
    if (m.t === 'ping') return 'pong';
    if (m.t === 'hello') {
      if (m.protocol !== PROTOCOL_VERSION) throw new Error('Please reload the page: the game was updated');
      if (password && !samePassword(String(m.password ?? ''), password)) throw new Error('Wrong family password');
      c.token = typeof m.token === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(m.token) ? m.token : randomBytes(18).toString('base64url');
      c.name = clip(m.name, 24) || 'Player';
      c.avatar = clip(m.avatar, 16) || undefined;
      send(c, { t: 'welcome', token: c.token, name: c.name, protocol: PROTOCOL_VERSION, serverVersion: SERVER_VERSION });
      return { token: c.token };
    }
    if (!c.token) throw new Error('Say hello first');
    const token = c.token;
    switch (m.t) {
      case 'createRoom': {
        const mine = [...store.rooms.values()].filter((r) => r.isHost(token) && r.data.status !== 'finished').length;
        if (mine >= 20) throw new Error('You already host 20 unfinished games; finish or leave some first');
        const sc = getScenario(clip(m.settings?.scenarioId, 40));
        const settings = {
          scenarioId: sc.id,
          seed: (Math.random() * 2 ** 31) >>> 0,
          mode: m.settings.mode,
          harbors: m.settings.harbors,
          desert: m.settings.desert,
          vpTarget: typeof m.settings.vpTarget === 'number' ? Math.max(3, Math.min(30, Math.floor(m.settings.vpTarget))) : null,
          extended: !!m.settings.extended,
          botDelayMs: opts.botDelayMs ?? 900,
        };
        const seats = makeSeats(m.seats, c);
        if (seats[0].kind !== 'human') throw new Error('The first seat is yours');
        if (seats.length < sc.minPlayers || seats.length > sc.maxPlayers) throw new Error(`${sc.name} needs ${sc.minPlayers}–${sc.maxPlayers} players`);
        const room = Room.create(store.newCode(), token, settings, seats);
        wire(room);
        room.join(token, c.name);
        store.add(room);
        watch(c, room);
        log(`room ${room.data.code} created (${sc.name}, ${seats.length} seats)`);
        return { code: room.data.code };
      }
      case 'joinRoom': {
        const room = roomFor(c, m.code);
        const ch = CHARACTERS.find((x) => x.id === c.avatar);
        const seat = room.join(token, c.name, ch?.id, ch?.color);
        watch(c, room);
        return { seat };
      }
      case 'watchRoom': {
        const room = roomFor(c, m.code);
        watch(c, room);
        return { seat: room.seatOf(token) };
      }
      case 'leaveRoom': {
        const room = roomFor(c, m.code);
        room.leaveSeat(token);
        c.rooms.delete(room.data.code);
        return null;
      }
      case 'myRooms': {
        const rooms = [...store.rooms.values()].filter((r) => r.seatOf(token) !== null || r.isHost(token)).map((r) => summary(r, token));
        rooms.sort((a, b) => b.updatedAt - a.updatedAt);
        send(c, { t: 'rooms', rooms });
        return rooms;
      }
      case 'setSeats': {
        const room = roomFor(c, m.code);
        const old = room.data.seats;
        const seats = makeSeats(m.seats, c).map((s, i) => (s.kind === 'human' && old[i]?.kind === 'human' && old[i].token ? { ...s, name: old[i].name, avatar: old[i].avatar, color: old[i].color } : s));
        room.setSeats(token, seats);
        return null;
      }
      case 'setSettings':
        roomFor(c, m.code).setSettings(token, {
          ...(m.settings.scenarioId ? { scenarioId: clip(m.settings.scenarioId, 40) } : {}),
          ...(m.settings.vpTarget !== undefined ? { vpTarget: m.settings.vpTarget === null ? null : Math.max(3, Math.min(30, Math.floor(Number(m.settings.vpTarget)))) } : {}),
          ...(m.settings.extended !== undefined ? { extended: !!m.settings.extended } : {}),
          ...(m.settings.mode ? { mode: m.settings.mode } : {}),
        });
        return null;
      case 'start':
        roomFor(c, m.code).start(token);
        return null;
      case 'act':
        roomFor(c, m.code).act(token, m.action);
        return null;
      case 'undo':
        roomFor(c, m.code).undo(token);
        return null;
      case 'offer':
        return { offerId: roomFor(c, m.code).makeOffer(token, m.give, m.get, Array.isArray(m.to) ? m.to : []).id };
      case 'answer':
        roomFor(c, m.code).answerOffer(token, Number(m.offerId), m.answer === 'accept' ? 'accept' : 'decline');
        return null;
      case 'counter':
        roomFor(c, m.code).counterOffer(token, Number(m.offerId), m.give, m.get);
        return null;
      case 'takeCounter':
        roomFor(c, m.code).takeCounter(token, Number(m.offerId), Number(m.from));
        return null;
      case 'cancelOffer':
        roomFor(c, m.code).cancelOffer(token, Number(m.offerId));
        return null;
      case 'autoplay':
        roomFor(c, m.code).setAutoplay(token, !!m.on);
        return null;
      case 'replaceWithBot':
        roomFor(c, m.code).replaceWithBot(token, Number(m.seat), m.level);
        return null;
      case 'chat':
        roomFor(c, m.code).addChat(token, m.text);
        return null;
      default:
        throw new Error('Unknown message');
    }
  }

  return new Promise((ok) => {
    http.listen(opts.port ?? 8080, () => {
      const addr = http.address();
      const port = typeof addr === 'object' && addr ? addr.port : opts.port ?? 8080;
      log(`Hex Isles server ${SERVER_VERSION} on port ${port}${password ? ' (family password on)' : ''}`);
      ok({
        server: http,
        port,
        store,
        close: () =>
          new Promise<void>((done) => {
            clearInterval(expiry);
            store.flush();
            for (const c of conns) c.ws.terminate();
            wss.close();
            http.close(() => done());
          }),
      });
    });
  });
}

// run directly: node server-dist/index.js (or npx tsx server/index.ts)
const isMain = typeof process !== 'undefined' && process.argv[1] && /server[/\\]index\.(ts|js)$|server-dist[/\\]index\.js$/.test(process.argv[1]);
if (isMain) {
  const env = process.env;
  startServer({
    port: Number(env.PORT ?? 8080),
    dataDir: resolve(env.DATA_DIR ?? 'data'),
    staticDir: resolve(env.STATIC_DIR ?? 'dist'),
    password: env.FAMILY_PASSWORD ?? '',
    botDelayMs: env.BOT_DELAY_MS ? Number(env.BOT_DELAY_MS) : undefined,
    expireDays: env.ROOM_EXPIRE_DAYS ? Number(env.ROOM_EXPIRE_DAYS) : undefined,
  }).then(({ close }) => {
    const stop = () => close().then(() => process.exit(0));
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  });
}
