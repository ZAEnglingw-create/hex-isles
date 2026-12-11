import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { botAcceptsTrade, botChooseGold, botDiscard, botMove, newMemory, type BotMemory } from '../src/ai/bot';
import { syncFog } from '../src/engine/rules';
import type { Action, Board, GameState } from '../src/engine/types';
import { PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '../src/net/protocol';
import type { RoomView } from '../server/room';
import { startServer } from '../server/index';

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'hexisles-'));
  dirs.push(d);
  return d;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A scripted player that talks to the server exactly like the browser will. */
class Client {
  ws!: WebSocket;
  token: string | undefined;
  view: RoomView | null = null;
  board: Board | null = null;
  rooms: unknown[] = [];
  private rid = 0;
  private waiting = new Map<number, (m: ServerMessage) => void>();
  mem: BotMemory;
  busy = false;
  constructor(public port: number, public name: string, seed: number) {
    this.mem = newMemory(seed);
  }
  async connect(password?: string) {
    this.ws = new WebSocket(`ws://127.0.0.1:${this.port}/ws`);
    await new Promise((ok, fail) => {
      this.ws.once('open', ok);
      this.ws.once('error', fail);
    });
    this.ws.on('close', () => {
      for (const f of [...this.waiting.values()]) f({ t: 'error', error: 'closed' });
    });
    this.ws.on('message', (raw) => {
      const m = JSON.parse(String(raw)) as ServerMessage;
      if (m.t === 'reply') this.waiting.get(m.rid)?.(m);
      if (m.t === 'room') {
        const v = m.view as RoomView;
        if (v.board) this.board = v.board;
        this.view = v;
        if (this.board && v.state) syncFog(this.board, v.state);
      }
      if (m.t === 'rooms') this.rooms = m.rooms;
    });
    const r = (await this.req({ t: 'hello', token: this.token, name: this.name, protocol: PROTOCOL_VERSION, password })) as { token: string };
    this.token = r.token;
  }
  req(m: ClientMessage): Promise<unknown> {
    const rid = ++this.rid;
    return new Promise((ok, fail) => {
      // never wait forever: a closed socket or a lost reply fails the request
      const timer = setTimeout(() => this.waiting.get(rid)?.({ t: 'error', error: 'timeout' }), 5000);
      this.waiting.set(rid, (reply) => {
        clearTimeout(timer);
        this.waiting.delete(rid);
        if (reply.t === 'reply' && reply.ok) ok(reply.data);
        else fail(new Error(reply.t === 'reply' && !reply.ok ? reply.error : reply.t === 'error' ? reply.error : 'no reply'));
      });
      if (this.ws.readyState !== WebSocket.OPEN) return this.waiting.get(rid)!({ t: 'error', error: 'not connected' });
      this.ws.send(JSON.stringify({ ...m, rid }));
    });
  }
  close() {
    this.ws.close();
  }

  /** One move if this player has something to do; returns true if it sent something. */
  async step(code: string): Promise<boolean> {
    const v = this.view;
    if (!v || !v.state || v.status !== 'playing' || v.you === null || !this.board || this.busy) return false;
    const st = v.state as GameState;
    const me = v.you;
    const b = this.board;
    const send = async (m: ClientMessage) => {
      this.busy = true;
      try {
        await this.req(m);
      } catch {
        /* refused: the next view will tell */
      } finally {
        this.busy = false;
      }
      return true;
    };
    const offer = v.offers.find((o) => o.to.includes(me) && o.answers[me] === undefined);
    if (offer) {
      const ok = botAcceptsTrade(b, st, me, offer.from, offer.get, offer.give, this.mem) && Object.entries(offer.get).every(([r, n]) => st.players[me].resources[r as 'ore'] >= (n ?? 0));
      return send({ t: 'answer', code, offerId: offer.id, answer: ok ? 'accept' : 'decline' });
    }
    if (st.phase === 'discard') return st.pendingDiscards[me] !== undefined ? send({ t: 'act', code, action: { type: 'discard', player: me, cards: botDiscard(b, st, me, this.mem) } }) : false;
    if (st.phase === 'gold') return st.pendingGold?.[me] !== undefined ? send({ t: 'act', code, action: { type: 'chooseGold', player: me, cards: botChooseGold(b, st, me, this.mem) } }) : false;
    if (st.current !== me) return false;
    const mv = botMove(b, st, me, this.mem);
    let action: Action = mv.kind === 'action' ? mv.action : { type: 'endTurn' };
    if (mv.kind === 'offer') {
      this.busy = true;
      try {
        await this.req({ t: 'offer', code, give: mv.give, get: mv.get, to: mv.to });
        // nobody took it at once: cancel any leftover offer of ours so the turn can go on
        for (const o of this.view?.offers ?? []) if (o.from === me) await this.req({ t: 'cancelOffer', code, offerId: o.id }).catch(() => {});
        return true;
      } catch {
        action = { type: 'endTurn' };
      } finally {
        this.busy = false;
      }
    }
    try {
      this.busy = true;
      await this.req({ t: 'act', code, action });
    } catch {
      const fallback: Action | null = st.phase === 'main' ? { type: 'endTurn' } : st.phase === 'roadBuilding' ? { type: 'endRoadBuilding' } : null;
      if (fallback) await this.req({ t: 'act', code, action: fallback }).catch(() => {});
    } finally {
      this.busy = false;
    }
    return true;
  }
}

async function playUntil(clients: Client[], code: string, done: () => boolean, ms = 60000) {
  const end = Date.now() + ms;
  while (!done()) {
    if (Date.now() > end) throw new Error(`timed out; phase ${clients[0].view?.state?.phase}, current ${clients[0].view?.state?.current}`);
    let moved = false;
    for (const c of clients) moved = (await c.step(code)) || moved;
    if (!moved) await sleep(3);
  }
}

describe('game server over the network', () => {
  it('two people and a computer play a full game; a player reconnects; the server restarts and the game goes on', async () => {
    const dataDir = tmp();
    // scripted players act at machine speed, far faster than people: lift the rate limit here
    let srv = await startServer({ port: 0, dataDir, staticDir: null, botDelayMs: 0, rateLimit: 10000, log: () => {} });
    const dad = new Client(srv.port, 'Dad', 1);
    const son = new Client(srv.port, 'Son', 2);
    await dad.connect();
    await son.connect();
    const { code } = (await dad.req({ t: 'createRoom', settings: { scenarioId: 'classic' }, seats: [{ kind: 'human' }, { kind: 'human' }, { kind: 'bot', level: 'medium' }] })) as { code: string };
    expect(code).toMatch(/^HX-[A-Z2-9]{4}$/);
    await expect(son.req({ t: 'start', code })).rejects.toThrow(/host/);
    await expect(dad.req({ t: 'start', code })).rejects.toThrow(/Waiting for 1 more/);
    await son.req({ t: 'joinRoom', code });
    await dad.req({ t: 'start', code });
    await playUntil([dad, son], code, () => (dad.view?.state?.turn ?? 0) >= 12);
    // the views each player gets keep the other hand secret
    const sv = son.view!.state!;
    expect(sv.players[0].resources).toEqual({ brick: 0, lumber: 0, wool: 0, grain: 0, ore: 0 });
    expect(sv.rng).toBe(0);
    expect(son.view!.board).toBeUndefined(); // the board was sent only once
    // the son's browser drops out and comes back with the same token
    son.close();
    await sleep(20);
    son.board = null;
    await son.connect();
    await son.req({ t: 'watchRoom', code });
    await sleep(20);
    expect(son.view!.you).toBe(1);
    expect(son.board).not.toBeNull();
    await playUntil([dad, son], code, () => (dad.view?.state?.turn ?? 0) >= 24);
    // the server restarts (a new deploy): the game is loaded from disk and continues
    const turnBefore = dad.view!.state!.turn;
    dad.close();
    son.close();
    await srv.close();
    srv = await startServer({ port: 0, dataDir, staticDir: null, botDelayMs: 0, rateLimit: 10000, log: () => {} });
    for (const c of [dad, son]) {
      c.port = srv.port;
      c.board = null;
      await c.connect();
      await c.req({ t: 'watchRoom', code });
    }
    await sleep(30);
    expect(dad.view!.state!.turn).toBeGreaterThanOrEqual(turnBefore);
    await playUntil([dad, son], code, () => dad.view?.status === 'finished');
    expect(dad.view!.state!.winner).not.toBeNull();
    const list = (await son.req({ t: 'myRooms' })) as { code: string; status: string }[];
    expect(list.find((r) => r.code === code)?.status).toBe('finished');
    dad.close();
    son.close();
    await srv.close();
  }, 120000);

  it('a family password keeps strangers out; health check works', async () => {
    const srv = await startServer({ port: 0, dataDir: null, staticDir: null, password: 'otters', log: () => {} });
    const health = await (await fetch(`http://127.0.0.1:${srv.port}/api/health`)).json();
    expect(health).toMatchObject({ ok: true, passwordRequired: true });
    const stranger = new Client(srv.port, 'X', 3);
    await expect(stranger.connect('wrong')).rejects.toThrow(/password/);
    const family = new Client(srv.port, 'Mum', 4);
    await family.connect('otters');
    expect(family.token).toBeTruthy();
    // garbage is refused without hurting the server
    family.ws.send('not json');
    await expect(family.req({ t: 'act', code: 'HX-NONE', action: { type: 'roll' } })).rejects.toThrow(/No game/);
    await expect(family.req({ t: 'createRoom', settings: { scenarioId: 'classic' }, seats: [] })).rejects.toThrow(/seat/);
    family.close();
    stranger.close();
    await srv.close();
  });
});

describe('lobby over the network', () => {
  it('host changes the table and settings; players chat; characters never clash; rooms list', async () => {
    const srv = await startServer({ port: 0, dataDir: null, staticDir: null, botDelayMs: 0, log: () => {} });
    const host = new Client(srv.port, 'Grandpa', 1);
    const kid = new Client(srv.port, 'Mia', 2);
    await host.connect();
    await kid.connect();
    // both chose the same character on their start screens
    await host.req({ t: 'hello', token: host.token, name: 'Grandpa', avatar: 'ada', protocol: PROTOCOL_VERSION });
    await kid.req({ t: 'hello', token: kid.token, name: 'Mia', avatar: 'ada', protocol: PROTOCOL_VERSION });
    const { code } = (await host.req({ t: 'createRoom', settings: { scenarioId: 'classic', vpTarget: 12 }, seats: [{ kind: 'human' }, { kind: 'human' }] })) as { code: string };
    await kid.req({ t: 'joinRoom', code });
    await sleep(20);
    const seats = kid.view!.seats;
    expect(seats[0]).toMatchObject({ name: 'Grandpa', avatar: 'ada', host: true });
    expect(seats[1].name).toBe('Mia');
    expect(seats[1].avatar).not.toBe('ada');
    expect(seats[1].color).not.toBe(seats[0].color);
    // only the host changes things; a third seat (computer) is added, the map changed
    await expect(kid.req({ t: 'setSettings', code, settings: { vpTarget: 9 } })).rejects.toThrow(/host/);
    await host.req({ t: 'setSeats', code, seats: [{ kind: 'human' }, { kind: 'human' }, { kind: 'bot', level: 'hard' }] });
    await host.req({ t: 'setSettings', code, settings: { scenarioId: 'sf-claude' } });
    await sleep(20);
    expect(kid.view!.seats).toHaveLength(3);
    expect(kid.view!.seats[1]).toMatchObject({ name: 'Mia', you: true, taken: true }); // still seated
    expect(kid.view!.settings.scenarioId).toBe('sf-claude');
    await kid.req({ t: 'chat', code, text: '  hi   <b>Grandpa</b> ' });
    await sleep(20);
    expect(host.view!.chat.at(-1)).toMatchObject({ seat: 1, text: 'hi <b>Grandpa</b>' });
    const list = (await kid.req({ t: 'myRooms' })) as { code: string; yourSeat: number }[];
    expect(list).toEqual([expect.objectContaining({ code, yourSeat: 1 })]);
    await host.req({ t: 'start', code });
    await sleep(20);
    expect(kid.view!.status).toBe('playing');
    expect(kid.board!.scenarioName).toBe("Claude's Archipelago");
    expect((kid.board as unknown as { fogStack?: unknown }).fogStack).toBeUndefined();
    // a flood of messages is cut off, not crashing anything
    const errors: string[] = [];
    kid.ws.on('message', (raw) => {
      const m = JSON.parse(String(raw));
      if (m.t === 'error') errors.push(m.error);
    });
    for (let i = 0; i < 80; i++) kid.ws.send(JSON.stringify({ t: 'ping' }));
    await sleep(50);
    expect(errors).toContain('Too many messages');
    host.close();
    kid.close();
    await srv.close();
  });
});
