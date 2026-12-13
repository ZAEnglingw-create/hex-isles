// A game room on the server: seats (people and computer players), the authoritative game state,
// computer-player turns, trade offers between players, per-player views and saving.
// Pure logic, no networking: the network layer (server/index.ts) calls these methods and sends
// the views to each connection.
import { botAcceptsTrade, botChooseGold, botCounterOffer, botDiscard, botMove, newMemory, type BotMemory } from '../src/ai/bot';
import { applyAction, createGame, syncFog } from '../src/engine/rules';
import { mixedRoll } from '../src/engine/dice';
import { UndoHistory } from '../src/engine/undo';
import { totalCards, type Action, type AILevel, type BotSkills, type Board, type GameState, type PlayerConfig, type ResourceCounts } from '../src/engine/types';
import { generateMap, type DesertMode, type HarborMode, type NumberMode } from '../src/scenarios/generator';
import { getScenario } from '../src/scenarios/scenarios';

export const EXTENDED_PIECES = { roads: 20, settlements: 7, cities: 6 };

export interface RoomSettings {
  scenarioId: string;
  seed: number;
  mode?: NumberMode;
  harbors?: HarborMode;
  desert?: DesertMode;
  vpTarget?: number | null; // null = scenario standard
  extended?: boolean;
  botDelayMs?: number; // pause before each computer move (for people to follow)
}

export interface Seat {
  kind: 'human' | 'bot';
  name: string;
  color: string;
  avatar?: string;
  level?: AILevel;
  skills?: BotSkills;
  /** the token of the person who holds this seat (human seats); undefined = open */
  token?: string;
  /** a person who is away can let the computer play for them */
  autoplay?: boolean;
}

export type Partial5 = Partial<ResourceCounts>;

/** A trade offer: `from` gives `give` and receives `get`. */
export interface Offer {
  id: number;
  from: number;
  to: number[];
  give: Partial5;
  get: Partial5;
  /** answers so far: seat -> 'accept' | 'decline' | counter-offer (from the answering seat's side) */
  answers: Record<number, 'accept' | 'decline' | { give: Partial5; get: Partial5 }>;
  turn: number;
}

export interface ChatLine {
  at: number;
  seat: number | null;
  text: string;
}

export interface RoomData {
  code: string;
  createdAt: number;
  updatedAt: number;
  hostToken: string;
  settings: RoomSettings;
  seats: Seat[];
  status: 'lobby' | 'playing' | 'finished';
  state: GameState | null;
  offers: Offer[];
  nextOfferId: number;
  chat: ChatLine[];
}

/** What one player may see of a room. */
export interface RoomView {
  code: string;
  status: RoomData['status'];
  settings: RoomSettings;
  seats: (Omit<Seat, 'token'> & { taken: boolean; you: boolean; host: boolean })[];
  you: number | null; // your seat, or null for a spectator
  /** you can take back your last building move this turn */
  canUndo: boolean;
  /** the board (sent once per connection; the fog stack is removed) */
  board?: Board;
  state: GameState | null; // filtered: see viewState
  offers: Offer[]; // the offers you made or received
  chat: ChatLine[];
}

const sanitizeCount = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
const cleanCards = (c: Partial5 | undefined): Partial5 => {
  const out: Partial5 = {};
  for (const r of ['brick', 'lumber', 'wool', 'grain', 'ore'] as const) {
    const n = sanitizeCount(Number(c?.[r] ?? 0));
    if (n) out[r] = n;
  }
  return out;
};

/**
 * The state as one seat may see it: other players' cards become counts, dev cards are hidden,
 * and the dev deck, fog stack and random-number state are never sent. Finished games are shown
 * in full.
 */
export function viewState(state: GameState, seat: number | null): GameState {
  if (state.phase === 'gameOver') return { ...state, rng: 0 };
  const s: GameState = JSON.parse(JSON.stringify(state));
  s.rng = 0;
  s.devDeck = s.devDeck.map(() => 'knight'); // only the number of cards left is public
  if (s.fog) s.fog = { hexes: s.fog.hexes.map(() => 'sea'), numbers: s.fog.numbers.map(() => 0), revealed: s.fog.revealed };
  if (s.migration) s.migration = { supply: s.migration.supply.map(() => 0), numbers: s.migration.numbers }; // the supply is face down
  for (const p of s.players) {
    if (p.id === seat) continue;
    const count = totalCards(p.resources);
    p.resources = { brick: 0, lumber: 0, wool: 0, grain: 0, ore: 0 };
    (p as typeof p & { cardCount?: number }).cardCount = count;
    p.devCards = p.devCards.map((c) => ({ type: 'knight', boughtTurn: c.boughtTurn, hidden: true }) as unknown as (typeof p.devCards)[number]);
  }
  // events: what was stolen is known only to the thief and the victim
  s.events = s.events.map((e) => (e.type === 'steal' && seat !== e.thief && seat !== e.victim ? { ...e, resource: null } : e));
  return s;
}

export class Room {
  data: RoomData;
  board: Board | null = null;
  private mems: BotMemory[] = [];
  /** called after every change (the network layer sends fresh views) */
  onChange: (room: Room) => void = () => {};
  /** schedules a computer move; tests replace it to run without waiting */
  schedule: (fn: () => void, ms: number) => unknown = (fn, ms) => setTimeout(fn, ms);
  private botPending = false;
  /** building moves of the current turn that can still be taken back (not saved: a restart locks them in) */
  private history = new UndoHistory();
  private botTurn = -1;
  private botMovesThisTurn = 0;

  constructor(data: RoomData) {
    this.data = data;
    if (data.state) this.prepareBoard();
  }

  static create(code: string, hostToken: string, settings: RoomSettings, seats: Seat[]): Room {
    const now = Date.now();
    return new Room({ code, createdAt: now, updatedAt: now, hostToken, settings, seats, status: 'lobby', state: null, offers: [], nextOfferId: 1, chat: [] });
  }

  // ------------------------------------------------------------------ seats & lobby
  seatOf(token: string): number | null {
    const i = this.data.seats.findIndex((s) => s.kind === 'human' && s.token === token);
    return i < 0 ? null : i;
  }

  isHost(token: string): boolean {
    return this.data.hostToken === token;
  }

  /**
   * Take an open human seat (or return the seat already held). `avatar` is taken only if no
   * other seat has that character (colours must differ); `color` goes with it.
   */
  join(token: string, name: string, avatar?: string, color?: string): number {
    const held = this.seatOf(token);
    if (held !== null) return held;
    const i = this.data.seats.findIndex((s) => s.kind === 'human' && !s.token);
    if (i < 0) throw new Error('This game has no free seat');
    const seat = this.data.seats[i];
    seat.token = token;
    seat.name = name || seat.name;
    if (avatar && color && !this.data.seats.some((s, j) => j !== i && s.avatar === avatar)) {
      seat.avatar = avatar;
      seat.color = color;
    }
    if (this.data.state) this.data.state.players[i].name = seat.name;
    this.touch();
    return i;
  }

  leaveSeat(token: string) {
    const i = this.seatOf(token);
    if (i === null) return;
    if (this.data.status !== 'lobby') throw new Error('You cannot leave a game that has started; ask the computer to play for you instead');
    delete this.data.seats[i].token;
    this.touch();
  }

  /** Host only, before the start: change the table. */
  setSeats(token: string, seats: Seat[]) {
    if (!this.isHost(token)) throw new Error('Only the host can change the seats');
    if (this.data.status !== 'lobby') throw new Error('The game has already started');
    const sc = getScenario(this.data.settings.scenarioId);
    if (seats.length < sc.minPlayers || seats.length > sc.maxPlayers) throw new Error(`${sc.name} needs ${sc.minPlayers}–${sc.maxPlayers} players`);
    // keep people in their seats where the seat is still a human seat
    this.data.seats = seats.map((s, i) => ({ ...s, token: s.kind === 'human' ? (this.data.seats[i]?.kind === 'human' ? this.data.seats[i].token : undefined) : undefined }));
    this.touch();
  }

  setSettings(token: string, settings: Partial<RoomSettings>) {
    if (!this.isHost(token)) throw new Error('Only the host can change the settings');
    if (this.data.status !== 'lobby') throw new Error('The game has already started');
    this.data.settings = { ...this.data.settings, ...settings };
    getScenario(this.data.settings.scenarioId); // throws for an unknown scenario
    this.touch();
  }

  /** A seat whose person is away: the computer plays for them until they switch it off. */
  setAutoplay(token: string, on: boolean) {
    const i = this.seatOf(token);
    if (i === null) throw new Error('You have no seat in this game');
    this.data.seats[i].autoplay = on;
    this.touch();
    this.kick();
  }

  /** Host only: hand a human seat to the computer for the rest of the game (someone left). */
  replaceWithBot(token: string, seat: number, level: AILevel = 'medium') {
    if (!this.isHost(token)) throw new Error('Only the host can do that');
    const s = this.data.seats[seat];
    if (!s || s.kind !== 'human') throw new Error('That seat is not a person');
    s.kind = 'bot';
    s.level = level;
    delete s.token;
    if (this.data.state) {
      this.data.state.players[seat].isAI = true;
      this.data.state.players[seat].level = level;
    }
    this.touch();
    this.kick();
  }

  addChat(token: string, text: string) {
    const t = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!t) return;
    this.data.chat.push({ at: Date.now(), seat: this.seatOf(token), text: t });
    if (this.data.chat.length > 200) this.data.chat.splice(0, this.data.chat.length - 200);
    this.touch();
  }

  // ------------------------------------------------------------------ the game
  private prepareBoard() {
    const st = this.data.settings;
    const { board } = generateMap(getScenario(st.scenarioId), st.seed, st.mode, { harbors: st.harbors, desert: st.desert, players: this.data.seats.length });
    this.board = board;
    if (this.data.state) syncFog(board, this.data.state);
    this.mems = this.data.seats.map((_, i) => newMemory(st.seed * 31 + i));
  }

  start(token: string) {
    if (!this.isHost(token)) throw new Error('Only the host can start the game');
    if (this.data.status !== 'lobby') throw new Error('The game has already started');
    const open = this.data.seats.filter((s) => s.kind === 'human' && !s.token).length;
    if (open) throw new Error(`Waiting for ${open} more player${open > 1 ? 's' : ''} to join`);
    const sc = getScenario(this.data.settings.scenarioId);
    if (this.data.seats.length < sc.minPlayers || this.data.seats.length > sc.maxPlayers) throw new Error(`${sc.name} needs ${sc.minPlayers}–${sc.maxPlayers} players`);
    this.prepareBoard();
    const st = this.data.settings;
    const cap = st.extended ? sc.maxVP?.extended ?? 18 : sc.maxVP?.standard ?? 15;
    const configs: PlayerConfig[] = this.data.seats.map((s) => ({
      name: s.name,
      color: s.color,
      avatar: s.avatar,
      isAI: s.kind === 'bot',
      ...(s.kind === 'bot' ? { level: s.level ?? 'medium', skills: s.skills } : {}),
    }));
    this.data.state = createGame(this.board!, configs, {
      seed: st.seed ^ 0x5bd1e995,
      vpToWin: Math.min(cap, st.vpTarget ?? sc.vpToWin),
      pieces: st.extended ? EXTENDED_PIECES : undefined,
    });
    this.data.state.gameId = `${this.data.code}-${this.data.createdAt.toString(36)}`;
    this.data.status = 'playing';
    this.touch();
    this.kick();
  }

  /** Does this seat play by computer right now (a bot, or a person who switched on autoplay)? */
  private computerSeat(i: number): boolean {
    const s = this.data.seats[i];
    return s.kind === 'bot' || !!s.autoplay;
  }

  /** A person's action. `token` identifies the seat; the engine checks the rules. */
  act(token: string, action: Action) {
    const st = this.data.state;
    if (!st || this.data.status !== 'playing') throw new Error('The game is not running');
    const seat = this.seatOf(token);
    if (seat === null) throw new Error('You have no seat in this game');
    if (typeof action !== 'object' || action === null || typeof (action as { type?: unknown }).type !== 'string') throw new Error('Bad action');
    if ((action.type === 'discard' || action.type === 'chooseGold') && action.player !== seat) throw new Error('That is not your choice to make');
    if (action.type === 'roll' && 'forced' in action) throw new Error('Bad action');
    // trades between players go through offers, not straight to the engine
    if (action.type === 'playerTrade') throw new Error('Use a trade offer');
    this.apply(action, seat);
  }

  private apply(action: Action, actor: number) {
    // the server throws the dice: a true-random coin picks one of the two engines
    if (action.type === 'roll') action = mixedRoll();
    const before = this.data.state!;
    this.data.state = applyAction(this.board!, before, action, actor);
    this.history.record(action, before, this.data.state, actor);
    // open offers end when the turn ends or the game moves on
    if (this.data.state.turn !== before.turn || this.data.state.phase === 'gameOver') this.data.offers = [];
    if (this.data.state.phase === 'gameOver') this.data.status = 'finished';
    this.touch();
    this.kick();
  }

  /** Take back your last building move this turn (only moves that revealed nothing new). */
  undo(token: string) {
    const st = this.data.state;
    const seat = this.seatOf(token);
    if (!st || seat === null || this.data.status !== 'playing') throw new Error('Nothing to undo');
    this.data.state = this.history.undo(st, seat);
    this.data.offers = this.data.offers.filter((o) => o.from !== seat);
    this.touch();
  }

  // ------------------------------------------------------------------ trade offers
  /** The player whose turn it is offers a trade to some of the others. */
  makeOffer(token: string, give: Partial5, get: Partial5, to: number[]): Offer {
    const st = this.data.state;
    const seat = this.seatOf(token);
    if (!st || seat === null) throw new Error('You have no seat in this game');
    if (st.current !== seat || st.phase !== 'main') throw new Error('You can only offer trades on your turn, after rolling');
    return this.offerFrom(seat, cleanCards(give), cleanCards(get), to);
  }

  private offerFrom(seat: number, give: Partial5, get: Partial5, to: number[]): Offer {
    const st = this.data.state!;
    if (!totalCards(give) || !totalCards(get)) throw new Error('A trade needs cards on both sides');
    const me = st.players[seat];
    for (const [r, n] of Object.entries(give)) if (me.resources[r as keyof ResourceCounts] < (n ?? 0)) throw new Error('You do not have those cards');
    const targets = [...new Set(to.map(Number))].filter((p) => Number.isInteger(p) && p >= 0 && p < st.players.length && p !== seat);
    if (!targets.length) throw new Error('Choose who to offer the trade to');
    const offer: Offer = { id: this.data.nextOfferId++, from: seat, to: targets, give, get, answers: {}, turn: st.turn };
    this.data.offers.push(offer);
    // computer players answer at once (never knowing more than a person would)
    for (const p of targets) if (this.computerSeat(p)) this.botAnswer(offer, p);
    this.touch();
    this.settleOffer(offer);
    return offer;
  }

  private botAnswer(offer: Offer, p: number) {
    const st = this.data.state!;
    const mem = this.mems[p];
    if (botAcceptsTrade(this.board!, st, p, offer.from, offer.get, offer.give, mem)) offer.answers[p] = 'accept';
    else {
      // only counter-offers the offerer can actually pay
      const hand = st.players[offer.from].resources;
      const canPay = (_give: Partial5, get: Partial5) => Object.entries(get).every(([r, n]) => hand[r as keyof ResourceCounts] >= (n ?? 0));
      const counter = botCounterOffer(this.board!, st, p, offer.from, offer.get, offer.give, mem, canPay);
      offer.answers[p] = counter ? { give: counter.give, get: counter.get } : 'decline';
    }
  }

  /** A player answers an offer made to them. */
  answerOffer(token: string, offerId: number, answer: 'accept' | 'decline') {
    const seat = this.seatOf(token);
    const offer = this.data.offers.find((o) => o.id === offerId);
    if (seat === null || !offer || !offer.to.includes(seat)) throw new Error('That offer is not for you');
    if (offer.answers[seat] !== undefined) throw new Error('You already answered');
    if (answer === 'accept') {
      const me = this.data.state!.players[seat];
      for (const [r, n] of Object.entries(offer.get)) if (me.resources[r as keyof ResourceCounts] < (n ?? 0)) throw new Error('You do not have the cards for this trade');
    }
    offer.answers[seat] = answer === 'accept' ? 'accept' : 'decline';
    this.touch();
    this.settleOffer(offer);
  }

  /** A player answers with a counter-offer (from their own side: they give `give`, get `get`). */
  counterOffer(token: string, offerId: number, give: Partial5, get: Partial5) {
    const seat = this.seatOf(token);
    const offer = this.data.offers.find((o) => o.id === offerId);
    if (seat === null || !offer || !offer.to.includes(seat)) throw new Error('That offer is not for you');
    offer.answers[seat] = { give: cleanCards(give), get: cleanCards(get) };
    this.touch();
    this.settleOffer(offer);
  }

  /** The offerer takes one of the counter-offers (or cancels the offer). */
  takeCounter(token: string, offerId: number, from: number) {
    const seat = this.seatOf(token);
    const offer = this.data.offers.find((o) => o.id === offerId);
    if (seat === null || !offer || offer.from !== seat) throw new Error('That is not your offer');
    const c = offer.answers[from];
    if (!c || typeof c === 'string') throw new Error('There is no counter-offer from that player');
    this.closeOffer(offer);
    // the counter is from the other side: they give c.give, we give c.get
    this.apply({ type: 'playerTrade', partner: from, give: c.get, get: c.give }, seat);
  }

  cancelOffer(token: string, offerId: number) {
    const seat = this.seatOf(token);
    const offer = this.data.offers.find((o) => o.id === offerId);
    if (seat === null || !offer || offer.from !== seat) throw new Error('That is not your offer');
    this.closeOffer(offer);
    this.touch();
    this.kick();
  }

  private closeOffer(offer: Offer) {
    this.data.offers = this.data.offers.filter((o) => o.id !== offer.id);
  }

  /** The first player to accept gets the trade. A computer's own offer also ends when nobody accepts. */
  private settleOffer(offer: Offer) {
    const st = this.data.state!;
    const taker = offer.to.find((p) => offer.answers[p] === 'accept');
    if (taker !== undefined) {
      this.closeOffer(offer);
      try {
        this.apply({ type: 'playerTrade', partner: taker, give: offer.give, get: offer.get }, offer.from);
      } catch {
        this.touch(); // cards changed meanwhile: the trade simply does not happen
        this.kick();
      }
      return;
    }
    const all = offer.to.every((p) => offer.answers[p] !== undefined);
    if (all && this.computerSeat(offer.from)) {
      // a computer looks at the counter-offers it got and takes the first one it likes
      for (const p of offer.to) {
        const c = offer.answers[p];
        if (!c || typeof c === 'string') continue;
        // the counter is from p's side: p gives c.give and gets c.get
        if (botAcceptsTrade(this.board!, st, offer.from, p, c.get, c.give, this.mems[offer.from])) {
          this.closeOffer(offer);
          try {
            this.apply({ type: 'playerTrade', partner: p, give: c.get, get: c.give }, offer.from);
          } catch {
            this.touch();
            this.kick();
          }
          return;
        }
      }
      this.closeOffer(offer);
      this.touch();
      this.kick();
    }
    void st;
  }

  // ------------------------------------------------------------------ computer players
  /** Start the next computer move if one is due. */
  kick() {
    if (this.botPending || !this.data.state || this.data.status !== 'playing') return;
    if (!this.nextComputerStep(true)) return;
    this.botPending = true;
    this.schedule(() => {
      this.botPending = false;
      try {
        this.nextComputerStep(false);
      } catch (e) {
        // never let a computer stall the game
        this.recover(e as Error);
      }
    }, this.data.settings.botDelayMs ?? 700);
  }

  /** With `dryRun`, only says whether a computer has something to do. */
  private nextComputerStep(dryRun: boolean): boolean {
    const st = this.data.state!;
    if (st.phase === 'gameOver') return false;
    if (st.phase === 'gold') {
      const pid = Object.keys(st.pendingGold ?? {}).map(Number).find((p) => this.computerSeat(p));
      if (pid === undefined) return false;
      if (!dryRun) this.apply({ type: 'chooseGold', player: pid, cards: botChooseGold(this.board!, st, pid, this.mems[pid]) }, pid);
      return true;
    }
    if (st.phase === 'discard') {
      const pid = Object.keys(st.pendingDiscards).map(Number).find((p) => this.computerSeat(p));
      if (pid === undefined) return false;
      if (!dryRun) this.apply({ type: 'discard', player: pid, cards: botDiscard(this.board!, st, pid, this.mems[pid]) }, pid);
      return true;
    }
    const pid = st.current;
    if (!this.computerSeat(pid)) return false;
    // a computer waits while its own offer is open to people
    if (this.data.offers.some((o) => o.from === pid)) return false;
    if (dryRun) return true;
    // safety net: a computer that keeps acting in one turn is made to end it
    if (this.botTurn !== st.turn) {
      this.botTurn = st.turn;
      this.botMovesThisTurn = 0;
    }
    if (++this.botMovesThisTurn > 80 && (st.phase === 'main' || st.phase === 'roadBuilding')) {
      this.recover(new Error('too many moves in one turn'));
      return true;
    }
    const mv = botMove(this.board!, st, pid, this.mems[pid]);
    if (mv.kind === 'action') {
      try {
        this.apply(mv.action, pid);
      } catch (e) {
        this.recover(e as Error);
      }
      return true;
    }
    // a computer's trade offer: people only see offers they can pay
    const to = mv.to.filter((p) => {
      if (this.computerSeat(p)) return true;
      const hand = st.players[p].resources;
      return Object.entries(mv.get).every(([r, n]) => hand[r as keyof ResourceCounts] >= (n ?? 0));
    });
    if (!to.length) {
      this.kick();
      return true;
    }
    this.offerFrom(pid, mv.give, mv.get, to);
    this.kick();
    return true;
  }

  private recover(e: Error) {
    const st = this.data.state!;
    this.data.chat.push({ at: Date.now(), seat: null, text: `(computer move skipped: ${e.message})` });
    try {
      if (st.phase === 'main') this.apply({ type: 'endTurn' }, st.current);
      else if (st.phase === 'roadBuilding') this.apply({ type: 'endRoadBuilding' }, st.current);
    } catch {
      /* nothing more to do */
    }
  }

  // ------------------------------------------------------------------ views & saving
  /** The board without anything secret (the face-down fog stack). */
  publicBoard(): Board | undefined {
    if (!this.board) return undefined;
    const { fogStack: _hidden, ...rest } = this.board;
    void _hidden;
    return rest as Board;
  }

  view(token: string | null, withBoard = false): RoomView {
    const seat = token ? this.seatOf(token) : null;
    return {
      code: this.data.code,
      status: this.data.status,
      settings: { ...this.data.settings, seed: this.data.status === 'lobby' ? this.data.settings.seed : 0 },
      seats: this.data.seats.map((s, i) => {
        const { token: t, ...rest } = s;
        return { ...rest, taken: s.kind === 'bot' || !!t, you: i === seat, host: !!t && t === this.data.hostToken };
      }),
      you: seat,
      canUndo: seat !== null && !!this.data.state && this.data.status === 'playing' && this.history.canUndo(this.data.state, seat),
      ...(withBoard && this.board ? { board: this.publicBoard() } : {}),
      state: this.data.state ? viewState(this.data.state, seat) : null,
      offers: this.data.offers.filter((o) => seat !== null && (o.from === seat || o.to.includes(seat))),
      chat: this.data.chat.slice(-50),
    };
  }

  private touch() {
    this.data.updatedAt = Date.now();
    this.onChange(this);
  }

  toJSON(): RoomData {
    return { ...this.data, state: this.data.state ? { ...this.data.state, events: [] } : null };
  }

  static fromJSON(data: RoomData): Room {
    return new Room(data);
  }
}
