import { describe, expect, it } from 'vitest';
import { applyAction, createGame, legalRoads, legalSettlements } from '../src/engine/rules';
import { UndoHistory, undoable } from '../src/engine/undo';
import { generateMap } from '../src/scenarios/generator';
import { getScenario } from '../src/scenarios/scenarios';
import type { Action, GameState, PlayerConfig } from '../src/engine/types';
import { Room, type Seat } from '../server/room';

const cfg = (n: number): PlayerConfig[] => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, color: 'x', isAI: i > 0 }));

/** A main-phase position where player 0 has plenty of cards and one settlement with a road. */
function mainGame() {
  const { board } = generateMap(getScenario('classic'), 4);
  let s = createGame(board, cfg(3), { seed: 6, firstPlayer: 0 });
  // play the setup with the first legal spots
  while (s.phase === 'setupSettlement' || s.phase === 'setupRoad') {
    if (s.phase === 'setupSettlement') s = applyAction(board, s, { type: 'placeSettlement', vertex: legalSetupVertex(board, s) });
    else s = applyAction(board, s, { type: 'placeRoad', edge: board.vertices[s.setupLastSettlement!].edges.find((e) => !s.roads[e])! });
  }
  s.current = 0;
  s.phase = 'main';
  s.hasRolled = true;
  for (const p of s.players) p.resources = { brick: 9, lumber: 9, wool: 9, grain: 9, ore: 9 };
  return { board, s };
}
function legalSetupVertex(board: ReturnType<typeof generateMap>['board'], s: GameState) {
  return board.vertices.find((v) => v.land && !s.buildings[v.id] && v.neighbors.every((n) => !s.buildings[n]))!.id;
}

describe('undo within a turn', () => {
  it('building can be taken back, step by step, to exactly the earlier position', () => {
    const { board, s } = mainGame();
    const h = new UndoHistory();
    let st = s;
    const play = (a: Action) => {
      const before = st;
      st = applyAction(board, st, a);
      h.record(a, before, st, before.current);
    };
    const start = JSON.stringify({ ...st, events: [] });
    play({ type: 'buildRoad', edge: legalRoads(board, st, 0)[0] });
    const afterOne = JSON.stringify({ ...st, events: [] });
    play({ type: 'buildRoad', edge: legalRoads(board, st, 0)[0] });
    play({ type: 'bankTrade', give: 'ore', get: 'brick' });
    expect(h.canUndo(st, 0)).toBe(true);
    expect(h.canUndo(st, 1)).toBe(false); // only the player whose turn it is
    st = h.undo(st, 0); // bank trade back
    st = h.undo(st, 0); // second road back
    expect(JSON.stringify({ ...st, events: [] })).toBe(afterOne);
    st = h.undo(st, 0);
    expect(JSON.stringify({ ...st, events: [] })).toBe(start);
    expect(h.canUndo(st, 0)).toBe(false);
    expect(() => h.undo(st, 0)).toThrow(/Nothing/);
  });

  it('dice, development cards and ending the turn lock everything in', () => {
    const { board, s } = mainGame();
    const h = new UndoHistory();
    let st = s;
    const play = (a: Action) => {
      const before = st;
      st = applyAction(board, st, a);
      h.record(a, before, st, before.current);
    };
    play({ type: 'buildRoad', edge: legalRoads(board, st, 0)[0] });
    expect(h.canUndo(st, 0)).toBe(true);
    play({ type: 'buyDev' }); // the card drawn must not be "peeked" and taken back
    expect(h.canUndo(st, 0)).toBe(false);
    play({ type: 'buildRoad', edge: legalRoads(board, st, 0)[0] });
    expect(h.canUndo(st, 0)).toBe(true);
    play({ type: 'endTurn' });
    expect(h.canUndo(st, 0)).toBe(false);
    // the rules themselves
    expect(undoable({ type: 'roll' }, s, s)).toBe(false);
    expect(undoable({ type: 'playerTrade', partner: 1, give: {}, get: {} }, s, s)).toBe(false);
    expect(undoable({ type: 'buildCity', vertex: 0 }, s, { ...s, phase: 'gameOver' })).toBe(false); // a winning move
    expect(undoable({ type: 'buildShip', edge: 0 }, s, { ...s, events: [{ type: 'discover', player: 0, hex: 1, terrain: 'sea', number: null }] })).toBe(false);
    expect(legalSettlements(board, st, 0)).toBeDefined();
  });

  it('online: the server takes a move back for the player whose turn it is, and only then', () => {
    const seats: Seat[] = [
      { kind: 'human', name: 'Ann', color: '#c33' },
      { kind: 'human', name: 'Ben', color: '#3c3' },
      { kind: 'bot', name: 'Cleo', color: '#33c', level: 'medium' },
    ];
    const room = Room.create('HX-UNDO', 'a', { scenarioId: 'classic', seed: 3, botDelayMs: 0 }, seats);
    const queue: (() => void)[] = [];
    room.schedule = (fn) => queue.push(fn);
    room.join('a', 'Ann');
    room.join('b', 'Ben');
    room.start('a');
    // run the setup quickly through the room (computer moves and both people)
    const tok = (p: number) => (p === 0 ? 'a' : 'b');
    for (let i = 0; i < 200 && room.data.state!.phase.startsWith('setup'); i++) {
      if (queue.length) {
        queue.shift()!();
        continue;
      }
      const st = room.data.state!;
      const b = room.board!;
      if (st.phase === 'setupSettlement') room.act(tok(st.current), { type: 'placeSettlement', vertex: legalSetupVertex(b, st) });
      else room.act(tok(st.current), { type: 'placeRoad', edge: b.vertices[st.setupLastSettlement!].edges.find((e) => !st.roads[e])! });
    }
    while (queue.length) queue.shift()!();
    // give the current person a main-phase turn with cards
    const st = room.data.state!;
    while (st.current === 2) queue.shift()?.();
    const me = room.data.state!.current;
    room.data.state!.phase = 'main';
    room.data.state!.hasRolled = true;
    room.data.state!.players[me].resources = { brick: 5, lumber: 5, wool: 5, grain: 5, ore: 5 };
    const before = JSON.stringify(room.data.state!.roads);
    room.act(tok(me), { type: 'buildRoad', edge: legalRoads(room.board!, room.data.state!, me)[0] });
    expect(room.view(tok(me)).canUndo).toBe(true);
    expect(room.view(tok(1 - me)).canUndo).toBe(false);
    expect(() => room.undo(tok(1 - me))).toThrow(/Nothing/);
    room.undo(tok(me));
    expect(JSON.stringify(room.data.state!.roads)).toBe(before);
    expect(room.data.state!.players[me].resources.brick).toBe(5);
    expect(room.view(tok(me)).canUndo).toBe(false);
  });
});
