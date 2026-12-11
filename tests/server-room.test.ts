import { describe, expect, it } from 'vitest';
import { botAcceptsTrade, botChooseGold, botDiscard, botMove, newMemory } from '../src/ai/bot';
import { totalCards, type GameState } from '../src/engine/types';
import { Room, viewState, type Seat } from '../server/room';

const human = (name: string): Seat => ({ kind: 'human', name, color: '#c33' });
const bot = (name: string): Seat => ({ kind: 'bot', name, color: '#33c', level: 'medium' });

/** A room whose computer moves run when we say so (no timers). */
function makeRoom(scenarioId: string, seats: Seat[], seed = 7) {
  const room = Room.create('HX-TEST', 'tok-0', { scenarioId, seed, botDelayMs: 0 }, seats);
  const queue: (() => void)[] = [];
  room.schedule = (fn) => queue.push(fn);
  const tokens = seats.map((s, i) => (s.kind === 'human' ? `tok-${i}` : null));
  seats.forEach((s, i) => s.kind === 'human' && room.join(tokens[i]!, s.name));
  return { room, queue, tokens };
}

/**
 * Play to the end: computers via the room's own driver, people by a script that uses the same
 * bot logic but goes through the public methods (act / offers) with their token.
 */
function playOut(room: Room, queue: (() => void)[], tokens: (string | null)[], maxSteps = 20000) {
  const mems = tokens.map((_, i) => newMemory(100 + i));
  let steps = 0;
  let humanOffers = 0;
  while (room.data.status === 'playing' && steps++ < maxSteps) {
    if (queue.length) {
      queue.shift()!();
      continue;
    }
    const st = room.data.state!;
    const b = room.board!;
    // answer offers made to people
    const open = room.data.offers.find((o) => o.to.some((p) => tokens[p] && o.answers[p] === undefined));
    if (open) {
      const p = open.to.find((x) => tokens[x] && open.answers[x] === undefined)!;
      const ok = botAcceptsTrade(b, st, p, open.from, open.get, open.give, mems[p]) && Object.entries(open.get).every(([r, n]) => st.players[p].resources[r as 'ore'] >= (n ?? 0));
      room.answerOffer(tokens[p]!, open.id, ok ? 'accept' : 'decline');
      continue;
    }
    // a person's own offer that everybody answered: take a counter-offer or cancel
    const mine = room.data.offers.find((o) => tokens[o.from] && o.to.every((p) => o.answers[p] !== undefined));
    if (mine) {
      const counter = mine.to.find((p) => typeof mine.answers[p] === 'object');
      try {
        if (counter !== undefined) room.takeCounter(tokens[mine.from]!, mine.id, counter);
        else room.cancelOffer(tokens[mine.from]!, mine.id);
      } catch {
        room.cancelOffer(tokens[mine.from]!, mine.id);
      }
      continue;
    }
    if (st.phase === 'discard') {
      const p = Object.keys(st.pendingDiscards).map(Number).find((x) => tokens[x])!;
      room.act(tokens[p]!, { type: 'discard', player: p, cards: botDiscard(b, st, p, mems[p]) });
      continue;
    }
    if (st.phase === 'gold') {
      const p = Object.keys(st.pendingGold ?? {}).map(Number).find((x) => tokens[x])!;
      room.act(tokens[p]!, { type: 'chooseGold', player: p, cards: botChooseGold(b, st, p, mems[p]) });
      continue;
    }
    const p = st.current;
    const tok = tokens[p];
    if (!tok) throw new Error(`stuck: computer seat ${p} has nothing queued in phase ${st.phase}`);
    const mv = botMove(b, st, p, mems[p]);
    if (mv.kind === 'offer') {
      humanOffers++;
      try {
        room.makeOffer(tok, mv.give, mv.get, mv.to);
      } catch {
        room.act(tok, { type: 'endTurn' });
      }
      continue;
    }
    try {
      room.act(tok, mv.action);
    } catch {
      if (st.phase === 'main') room.act(tok, { type: 'endTurn' });
      else if (st.phase === 'roadBuilding') room.act(tok, { type: 'endRoadBuilding' });
      else throw new Error(`stuck in ${st.phase}`);
    }
  }
  return { steps, humanOffers };
}

function expectNoLeak(full: GameState, view: GameState, seat: number | null) {
  expect(view.rng).toBe(0);
  expect(view.devDeck).toHaveLength(full.devDeck.length);
  expect(view.devDeck.every((c) => c === 'knight')).toBe(true);
  for (const p of view.players) {
    if (p.id === seat) {
      expect(p.resources).toEqual(full.players[p.id].resources);
      continue;
    }
    expect(totalCards(p.resources)).toBe(0);
    expect((p as unknown as { cardCount: number }).cardCount).toBe(totalCards(full.players[p.id].resources));
    expect(p.devCards).toHaveLength(full.players[p.id].devCards.length);
    expect(p.devCards.every((c) => (c as unknown as { hidden: boolean }).hidden)).toBe(true);
  }
  if (full.fog) expect(view.fog!.hexes.every((t) => t === 'sea')).toBe(true);
}

describe('server room', () => {
  it('two people and a computer player play a full game through the room', () => {
    const { room, queue, tokens } = makeRoom('classic', [human('Ann'), human('Ben'), bot('Cleo')]);
    room.start('tok-0');
    const { humanOffers } = playOut(room, queue, tokens);
    expect(room.data.status).toBe('finished');
    expect(room.data.state!.winner).not.toBeNull();
    expect(humanOffers).toBeGreaterThan(0);
  });

  it('views never show other hands, dev cards, the deck order, the fog stack or the dice seed', () => {
    const { room, queue, tokens } = makeRoom('sf-fog', [human('Ann'), human('Ben'), bot('Cleo')]);
    room.start('tok-0');
    // play part of the game, checking views as it goes
    let checks = 0;
    const origSchedule = room.schedule;
    void origSchedule;
    for (let i = 0; i < 400 && room.data.status === 'playing'; i++) {
      playOut(room, queue, tokens, 25);
      const full = room.data.state!;
      if (full.phase === 'gameOver') break; // a finished game is shown in full on purpose
      for (const seat of [0, 1, null]) {
        expectNoLeak(full, room.view(seat === null ? null : tokens[seat]).state!, seat);
        checks++;
      }
    }
    expect(checks).toBeGreaterThan(30);
    // steals: only thief and victim learn the card
    const steal = { type: 'steal' as const, thief: 0, victim: 2, resource: 'ore' as const };
    const st = { ...room.data.state!, phase: 'main' as const, events: [steal] };
    expect(viewState(st, 1).events[0]).toMatchObject({ resource: null });
    expect(viewState(st, 0).events[0]).toMatchObject({ resource: 'ore' });
    expect(viewState(st, 2).events[0]).toMatchObject({ resource: 'ore' });
  });

  it('refuses actions out of turn, for other players, or bypassing the rules', () => {
    const { room } = makeRoom('classic', [human('Ann'), human('Ben'), bot('Cleo')], 3);
    expect(() => room.start('tok-1')).toThrow(/host/);
    room.start('tok-0');
    const st = room.data.state!;
    const notMe = st.current === 0 ? 'tok-1' : 'tok-0';
    expect(() => room.act(notMe, { type: 'roll' })).toThrow();
    expect(() => room.act('stranger', { type: 'roll' })).toThrow(/no seat/);
    expect(() => room.act('tok-0', { type: 'roll', forced: [6, 6] })).toThrow();
    expect(() => room.act('tok-0', { type: 'discard', player: 1, cards: {} })).toThrow(/not your/);
    expect(() => room.act('tok-0', { type: 'playerTrade', partner: 1, give: {}, get: {} })).toThrow(/offer/);
    expect(() => room.act('tok-0', 'nonsense' as never)).toThrow();
  });

  it('lobby: seats are claimed by token, the host starts when everyone is there', () => {
    const room = Room.create('HX-LOBBY', 'host', { scenarioId: 'classic', seed: 1 }, [human('Host'), human('Guest'), bot('Bot')]);
    room.join('host', 'Wolf');
    expect(() => room.start('host')).toThrow(/Waiting for 1 more player/);
    expect(room.join('guest', 'Son')).toBe(1);
    expect(room.join('guest', 'Son')).toBe(1); // rejoining keeps the seat
    expect(() => room.join('third', 'X')).toThrow(/no free seat/);
    const v = room.view('guest');
    expect(v.you).toBe(1);
    expect(v.seats[0]).toMatchObject({ name: 'Wolf', taken: true, host: true });
    expect(JSON.stringify(v)).not.toContain('host"'.replace('"', '",')); // tokens are never in a view
    expect(JSON.stringify(v)).not.toMatch(/"token"/);
  });

  it('save and reload in the middle of a fog game, then finish it', () => {
    const { room, queue, tokens } = makeRoom('sf-fog', [human('Ann'), bot('Ben'), bot('Cleo')], 11);
    room.start('tok-0');
    playOut(room, queue, tokens, 300);
    expect(room.data.status).toBe('playing');
    const saved = JSON.stringify(room.toJSON());
    const revealed = Object.keys(room.data.state!.fog!.revealed).length;
    const again = Room.fromJSON(JSON.parse(saved));
    const q2: (() => void)[] = [];
    again.schedule = (fn) => q2.push(fn);
    // the rebuilt board shows the explored fog
    const fogLeft = again.board!.hexes.filter((h) => h.terrain === 'fog').length;
    expect(fogLeft).toBe(12 - revealed);
    again.kick();
    playOut(again, q2, tokens);
    expect(again.data.status).toBe('finished');
  });

  it('a person who is away can let the computer play for them; the host can hand a seat to the computer', () => {
    const { room, queue, tokens } = makeRoom('classic', [human('Ann'), human('Ben'), bot('Cleo')], 5);
    room.start('tok-0');
    room.setAutoplay('tok-1', true);
    room.replaceWithBot('tok-0', 0, 'easy');
    expect(room.data.state!.players[0].isAI).toBe(true);
    // nobody needs to act any more: the computer finishes the game
    let n = 0;
    while (room.data.status === 'playing' && n++ < 20000) {
      expect(queue.length).toBeGreaterThan(0);
      queue.shift()!();
    }
    expect(room.data.status).toBe('finished');
  });
});

describe('server room under attack (fuzz)', () => {
  it('random and malformed actions never break the game state', () => {
    const { room, queue, tokens } = makeRoom('sf-new-shores', [human('Ann'), human('Ben'), bot('Cleo')], 21);
    room.start('tok-0');
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
    const junk = () => pick<unknown>([-1, 0, 1, 2.5, 1e9, NaN, 'x', null, undefined, {}, [], 'brick', true, -999]);
    const types = ['placeSettlement', 'placeRoad', 'buildRoad', 'buildSettlement', 'buildCity', 'buyDev', 'roll', 'discard', 'moveRobber', 'steal', 'playKnight', 'playRoadBuilding', 'playYearOfPlenty', 'playMonopoly', 'bankTrade', 'endRoadBuilding', 'buildShip', 'moveShip', 'movePirate', 'chooseGold', 'endTurn', 'hack', '__proto__'];
    const total = (st: GameState) => {
      let n = 0;
      for (const r of ['brick', 'lumber', 'wool', 'grain', 'ore'] as const) n += st.bank[r] + st.players.reduce((a, p) => a + p.resources[r], 0);
      return n;
    };
    const start = total(room.data.state!);
    let refused = 0;
    for (let i = 0; i < 3000 && room.data.status === 'playing'; i++) {
      const action = { type: pick(types), vertex: junk(), edge: junk(), hex: junk(), victim: junk(), player: pick([0, 1, 2, junk()]), cards: pick([{ brick: junk(), ore: junk() }, junk(), { wool: -5 }]), resources: pick([['ore', 'ore'], [junk(), junk()], junk()]), resource: junk(), give: junk(), get: junk(), count: junk(), from: junk(), to: junk(), ship: junk() };
      try {
        room.act(pick(['tok-0', 'tok-1', 'nobody']), action as never);
      } catch {
        refused++;
      }
      try {
        room.makeOffer(pick(['tok-0', 'tok-1']), { brick: junk() as number }, { ore: junk() as number }, [junk() as number, 2]);
      } catch {
        refused++;
      }
      while (queue.length && i % 3 === 0) queue.shift()!();
      const st = room.data.state!;
      for (const p of st.players) for (const r of ['brick', 'lumber', 'wool', 'grain', 'ore'] as const) expect(p.resources[r]).toBeGreaterThanOrEqual(0);
      for (const r of ['brick', 'lumber', 'wool', 'grain', 'ore'] as const) expect(st.bank[r]).toBeGreaterThanOrEqual(0);
      expect(total(st)).toBe(start);
      expect(JSON.stringify(room.toJSON())).toBeTruthy(); // still saveable
    }
    expect(refused).toBeGreaterThan(1000);
    // and the game can still be played to the end normally
    playOut(room, queue, tokens);
    expect(room.data.status).toBe('finished');
  });
});
