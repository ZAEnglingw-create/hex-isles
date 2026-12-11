// The browser side of online play: one WebSocket connection to the Hex Isles server, with
// requests and replies, automatic reconnection, and the player's token kept in localStorage.
import { PROTOCOL_VERSION, type ClientMessage, type RoomSummary, type ServerMessage } from '../net/protocol';

const TOKEN_KEY = 'hex-isles-online-token';
const SERVER_KEY = 'hex-isles-online-server';
const PASSWORD_KEY = 'hex-isles-online-password';

const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* private window: works for this visit only */
  }
};

/** The server this page came from (when served by the game server), else the last one used. */
export function defaultServer(): string {
  if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) return location.origin;
  return get(SERVER_KEY) ?? '';
}
export const savedPassword = () => get(PASSWORD_KEY) ?? '';

/** Turn what the person typed (example.com, https://example.com/) into a WebSocket address. */
export function socketUrl(server: string): string {
  let s = server.trim().replace(/\/+$/, '');
  if (!/^[a-z]+:\/\//i.test(s)) s = (/^(localhost|127\.|\d+\.\d+\.\d+\.\d+)/.test(s) ? 'http://' : 'https://') + s;
  const u = new URL(s);
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  u.pathname = '/ws';
  return u.toString();
}

export type ConnState = 'connecting' | 'online' | 'offline';

export class OnlineClient {
  token: string | null = get(TOKEN_KEY);
  state: ConnState = 'offline';
  onRoom: (view: unknown) => void = () => {};
  onRooms: (rooms: RoomSummary[]) => void = () => {};
  onState: (s: ConnState) => void = () => {};
  onError: (msg: string) => void = () => {};
  /** rooms to re-open after a reconnect */
  watching = new Set<string>();
  private ws: WebSocket | null = null;
  private rid = 0;
  private waiting = new Map<number, { ok: (d: unknown) => void; fail: (e: Error) => void; timer: number }>();
  private retry = 0;
  private closedByUs = false;
  private hello: { name: string; avatar?: string; password?: string };

  constructor(public server: string, hello: { name: string; avatar?: string; password?: string }) {
    this.hello = hello;
  }

  /** Connect and say hello; resolves when the server has welcomed us (or rejects with its reason). */
  connect(): Promise<void> {
    this.closedByUs = false;
    this.setState('connecting');
    return new Promise((ok, fail) => {
      let ws: WebSocket;
      try {
        ws = new WebSocket(socketUrl(this.server));
      } catch (e) {
        this.setState('offline');
        fail(new Error(`That server address does not work (${(e as Error).message})`));
        return;
      }
      this.ws = ws;
      let welcomed = false;
      ws.onmessage = (ev) => this.receive(JSON.parse(String(ev.data)) as ServerMessage);
      ws.onopen = () => {
        this.request({ t: 'hello', token: this.token ?? undefined, protocol: PROTOCOL_VERSION, ...this.hello })
          .then((d) => {
            const token = (d as { token: string }).token;
            this.token = token;
            set(TOKEN_KEY, token);
            set(SERVER_KEY, this.server);
            if (this.hello.password !== undefined) set(PASSWORD_KEY, this.hello.password);
            welcomed = true;
            this.retry = 0;
            this.setState('online');
            for (const code of this.watching) this.request({ t: 'watchRoom', code }).catch(() => this.watching.delete(code));
            ok();
          })
          .catch((e: Error) => {
            this.closedByUs = true; // a refused hello (password, version) should not loop
            ws.close();
            fail(e);
          });
      };
      ws.onerror = () => {
        if (!welcomed) fail(new Error('Cannot reach the game server. Check the address and your internet connection.'));
      };
      ws.onclose = () => {
        for (const [, w] of this.waiting) {
          clearTimeout(w.timer);
          w.fail(new Error('The connection was lost'));
        }
        this.waiting.clear();
        this.setState('offline');
        if (welcomed && !this.closedByUs) this.reconnectLater();
      };
    });
  }

  private reconnectLater() {
    const ms = Math.min(15000, 500 * 2 ** this.retry++);
    setTimeout(() => {
      if (this.closedByUs || this.state !== 'offline') return;
      this.connect().catch(() => this.reconnectLater());
    }, ms);
  }

  close() {
    this.closedByUs = true;
    this.ws?.close();
  }

  private setState(s: ConnState) {
    this.state = s;
    this.onState(s);
  }

  private receive(m: ServerMessage) {
    if (m.t === 'reply') {
      const w = this.waiting.get(m.rid);
      if (!w) return;
      clearTimeout(w.timer);
      this.waiting.delete(m.rid);
      if (m.ok) w.ok(m.data);
      else w.fail(new Error(m.error));
    } else if (m.t === 'room') this.onRoom(m.view);
    else if (m.t === 'rooms') this.onRooms(m.rooms);
    else if (m.t === 'error') this.onError(m.error);
  }

  /** Send a message and wait for the server's answer. */
  request(m: ClientMessage): Promise<unknown> {
    return new Promise((ok, fail) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return fail(new Error('Not connected to the game server'));
      const rid = ++this.rid;
      const timer = window.setTimeout(() => {
        this.waiting.delete(rid);
        fail(new Error('The server did not answer'));
      }, 15000);
      this.waiting.set(rid, { ok, fail, timer });
      this.ws.send(JSON.stringify({ ...m, rid }));
    });
  }
}
