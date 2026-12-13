import { describe, expect, it } from 'vitest';
import { applyAction, createGame, syncFog } from '../src/engine/rules';
import { UndoHistory } from '../src/engine/undo';
import { AXIAL_DIRS, axialKey } from '../src/engine/board';
import { greaterCatanMap } from '../src/scenarios/greaterCatan';
import { buildSeafarersBoard } from '../src/scenarios/seafarersBoard';
import type { Board, GameState, PlayerConfig } from '../src/engine/types';

const tally = (ts: string[], kinds: string[]) => kinds.map((k) => ts.filter((t) => t === k).length);
const KINDS = ['forest', 'hills', 'mountains', 'fields', 'pasture', 'desert'];
const DISCS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];
const cfg = (n: number): PlayerConfig[] => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, color: 'x', isAI: true }));

describe('Greater Catan maps follow the rulebook tables', () => {
  for (const players of [3, 4] as const) {
    it(`${players} players`, () => {
      for (let seed = 1; seed <= 40; seed++) {
        const m = greaterCatanMap(seed, players);
        const home = m.land.filter((h) => h.island === 'main');
        const fresh = m.land.filter((h) => h.island !== 'main');
        // home island: terrain and numbers
        expect(tally(home.map((h) => h.terrain), KINDS)).toEqual(players === 3 ? [3, 2, 3, 3, 3, 0] : [4, 3, 3, 4, 4, 1]);
        expect(DISCS.map((n) => home.filter((h) => h.number === n).length)).toEqual(players === 3 ? [1, 1, 2, 1, 2, 2, 2, 2, 1, 0] : [1, 2, 2, 2, 2, 2, 2, 2, 2, 1]);
        // new islands: land of the listed kinds (the rest of the spaces are sea), no numbers yet
        expect(tally(fresh.map((h) => h.terrain), KINDS)).toEqual(players === 3 ? [3, 3, 3, 3, 2, 0] : [4, 3, 4, 3, 4, 1]);
        expect(fresh.every((h) => h.number === null)).toBe(true);
        expect([...m.numberSupply!].sort((a, b) => a - b)).toEqual(players === 3 ? [3, 5, 9, 11] : [3, 4, 5, 9, 10]);
        expect(m.vpToWin).toBe(18);
        expect(m.cities).toBe(8);
        // harbors: 5 special + 3 or 4 generic, never sharing a corner, always facing land
        expect(m.harbors.filter((h) => h.type !== 'any')).toHaveLength(5);
        expect(m.harbors.filter((h) => h.type === 'any')).toHaveLength(players - 0 === 3 ? 3 : 4);
        const b = buildSeafarersBoard(m);
        const corners = new Set<number>();
        for (const hb of b.harbors) {
          for (const v of b.edges[hb.edge].v) {
            expect(corners.has(v)).toBe(false);
            corners.add(v);
          }
          expect(b.edges[hb.edge].hexes.some((h) => b.hexes[h].terrain !== 'sea')).toBe(true);
        }
        // 6 and 8 never next to each other on the home island
        const at = new Map(home.map((h) => [axialKey(...h.at), h.number]));
        for (const h of home)
          if (h.number === 6 || h.number === 8)
            for (const [dq, dr] of AXIAL_DIRS) expect([6, 8]).not.toContain(at.get(axialKey(h.at[0] + dq, h.at[1] + dr)));
        // robber on the desert (4 players) or waiting at sea (3 players); pirate at sea
        expect(b.hexes[b.robberStart].terrain).toBe(players === 3 ? 'sea' : 'desert');
        expect(b.hexes[b.seafarers!.pirateStart].terrain).toBe('sea');
        expect(b.seafarers!.setupIslands).toHaveLength(1);
        expect(b.pieces).toEqual({ cities: 8 });
      }
    });
  }
});

/** Shortest chain of sea edges from `from` to a corner accepted by `goal`. */
function seaPath(b: Board, from: number, goal: (v: number) => boolean): number[] | null {
  const prev = new Map<number, [number, number]>();
  const queue = [from];
  const seen = new Set([from]);
  while (queue.length) {
    const v = queue.shift()!;
    if (v !== from && goal(v)) {
      const path: number[] = [];
      let cur = v;
      while (cur !== from) {
        const [p, e] = prev.get(cur)!;
        path.unshift(e);
        cur = p;
      }
      return path;
    }
    for (const e of b.vertices[v].edges) {
      if (!b.edges[e].sea) continue;
      const w = b.edges[e].v[0] === v ? b.edges[e].v[1] : b.edges[e].v[0];
      if (seen.has(w)) continue;
      seen.add(w);
      prev.set(w, [v, e]);
      queue.push(w);
    }
  }
  return null;
}

describe('Greater Catan number migration', () => {
  it('reaching new land gives it a disc from the supply, then from the home island by the rules', () => {
    const m = greaterCatanMap(7, 4);
    const b = buildSeafarersBoard(m);
    let s = createGame(b, cfg(4), { seed: 3, firstPlayer: 0 });
    expect(s.players[0].citiesLeft).toBe(8);
    expect(s.migration!.supply).toHaveLength(5);
    // player 0: a settlement on the home coast, ships out towards new land
    const home = new Set(b.homeIslands);
    const coast = b.vertices.find((v) => v.coastal && v.hexes.every((h) => b.hexes[h].terrain === 'sea' || home.has(b.hexes[h].island)) && v.hexes.some((h) => b.hexes[h].number !== null))!;
    s.buildings[coast.id] = { owner: 0, type: 'settlement' };
    s.setupOrder = [];
    s.phase = 'main';
    s.turn = 5;
    s.hasRolled = true;
    s.players[0].resources = { brick: 0, lumber: 20, wool: 20, grain: 0, ore: 0 };
    const unnumbered = (v: number) => b.vertices[v].hexes.some((h) => b.hexes[h].number === null && !['sea', 'desert'].includes(b.hexes[h].terrain));
    const path = seaPath(b, coast.id, unnumbered)!;
    expect(path).not.toBeNull();
    for (const e of path.slice(0, -1)) s.ships![e] = 0;
    const undo = new UndoHistory();
    const before = s;
    s = applyAction(b, s, { type: 'buildShip', edge: path.at(-1)! });
    undo.record({ type: 'buildShip', edge: path.at(-1)! }, before, s, 0);
    const placed = s.events.filter((e) => e.type === 'numberPlaced');
    expect(placed.length).toBeGreaterThan(0);
    expect(placed.every((e) => e.type === 'numberPlaced' && e.from === null)).toBe(true);
    expect(s.migration!.supply.length).toBe(5 - placed.length);
    expect(undo.canUndo(s, 0)).toBe(false); // a number was revealed: locked in
    // a reloaded board shows the same numbers
    const again = buildSeafarersBoard(greaterCatanMap(7, 4));
    syncFog(again, s);
    for (const e of placed) if (e.type === 'numberPlaced') expect(again.hexes[e.hex].number).toBe(e.number);

    // supply used up: the next new land takes a disc from next to player 0's settlement
    s.migration!.supply = [];
    const homeHexesBefore = coast.hexes.filter((h) => b.hexes[h].number !== null).map((h) => [h, b.hexes[h].number]);
    const path2 = seaPath(b, path.length ? b.edges[path.at(-1)!].v.find((v) => !unnumbered(v) || true)! : coast.id, (v) => unnumbered(v) && !path.some((e) => b.edges[e].v.includes(v)));
    expect(path2).not.toBeNull();
    if (path2) {
      let st: GameState = s;
      for (const e of path2.slice(0, -1)) st.ships![e] = 0;
      st = applyAction(b, { ...st, events: [] }, { type: 'buildShip', edge: path2.at(-1)! });
      const moved = st.events.filter((e) => e.type === 'numberPlaced');
      expect(moved.length).toBeGreaterThan(0);
      for (const e of moved) {
        if (e.type !== 'numberPlaced') continue;
        expect(e.from).not.toBeNull();
        expect(home.has(b.hexes[e.from!].island)).toBe(true);
        expect(b.hexes[e.from!].number).toBeNull();
      }
      // rule 3: the settlement still has a numbered hex
      expect(coast.hexes.some((h) => b.hexes[h].number !== null)).toBe(true);
      void homeHexesBefore;
    }
  });
});
