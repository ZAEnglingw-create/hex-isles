import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createGame,
  legalRoads,
  legalSettlements,
  legalSetupSettlements,
  legalSetupShips,
  legalShips,
  longestRoadLength,
  movableShips,
  publicVP,
  shipMoveTargets,
  syncFog,
  vertexIsland,
} from '../src/engine/rules';
import { totalCards } from '../src/engine/types';
import { buildSeafarersBoard } from '../src/scenarios/seafarersBoard';
import { NEW_SHORES_4 } from '../src/scenarios/seafarersMaps';
import type { Board, GameState, PlayerConfig } from '../src/engine/types';

const P = (n: number): PlayerConfig[] => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, color: '#000', isAI: true }));
const board = buildSeafarersBoard(NEW_SHORES_4);
const mainIsland = board.seafarers!.setupIslands![0];

/** A game in the main phase for player 0 with nothing on the board. */
function freshMain(b: Board = board): GameState {
  const s = createGame(b, P(4), { seed: 5, firstPlayer: 0 });
  s.phase = 'main';
  s.turn = 3;
  s.setupOrder = [];
  s.hasRolled = true;
  for (const p of s.players) p.resources = { brick: 5, lumber: 5, wool: 5, grain: 5, ore: 5 };
  return s;
}

/** Shortest chain of sea edges from vertex `from` to any vertex accepted by `goal`. */
function seaPath(b: Board, from: number, goal: (v: number) => boolean): number[] {
  const prev = new Map<number, [number, number]>();
  const queue = [from];
  const seen = new Set([from]);
  while (queue.length) {
    const v = queue.shift()!;
    if (v !== from && goal(v)) {
      const path: number[] = [];
      let cur = v;
      while (cur !== from) {
        const [pv, e] = prev.get(cur)!;
        path.unshift(e);
        cur = pv;
      }
      return path;
    }
    for (const e of b.vertices[v].edges) {
      if (!b.edges[e].sea) continue;
      const o = b.edges[e].v[0] === v ? b.edges[e].v[1] : b.edges[e].v[0];
      if (seen.has(o)) continue;
      seen.add(o);
      prev.set(o, [v, e]);
      queue.push(o);
    }
  }
  throw new Error('no sea path');
}

const coastalMain = () => board.vertices.filter((v) => v.coastal && vertexIsland(board, v.id) === mainIsland);
const otherIsland = (v: number) => {
  const i = vertexIsland(board, v);
  return i >= 0 && i !== mainIsland;
};

describe('Seafarers board', () => {
  it('has islands, sea, gold fields, a pirate and only main-island setup spots', () => {
    expect(new Set(board.hexes.filter((h) => h.terrain !== 'sea').map((h) => h.island)).size).toBe(4);
    expect(board.hexes.filter((h) => h.terrain === 'gold')).toHaveLength(2);
    expect(board.hexes[board.seafarers!.pirateStart].terrain).toBe('sea');
    expect(board.hexes[board.robberStart].terrain).toBe('desert');
    const s = createGame(board, P(4), { seed: 1 });
    for (const v of legalSetupSettlements(board, s)) expect(vertexIsland(board, v)).toBe(mainIsland);
    expect(s.players[0].shipsLeft).toBe(15);
    expect(s.pirateHex).toBe(board.seafarers!.pirateStart);
  });
});

describe('ships', () => {
  it('a coastal starting settlement may take a ship instead of a road', () => {
    let s = createGame(board, P(4), { seed: 1, firstPlayer: 0 });
    const v = coastalMain().find((x) => legalSetupSettlements(board, s).includes(x.id))!.id;
    s = applyAction(board, s, { type: 'placeSettlement', vertex: v });
    const shipEdge = legalSetupShips(board, s)[0];
    expect(shipEdge).toBeDefined();
    s = applyAction(board, s, { type: 'placeRoad', edge: shipEdge, ship: true });
    expect(s.ships![shipEdge]).toBe(0);
    expect(s.players[0].shipsLeft).toBe(14);
  });

  it('ships connect to ships and buildings, never to roads; roads never connect to ships', () => {
    const s = freshMain();
    s.pirateHex = null; // keep the pirate out of this test
    const v = coastalMain()[0].id;
    // only a road at the coast: no ships can be built from it
    const path = seaPath(board, v, otherIsland);
    // a road on a land edge at v that is not on the ship path
    const roadEdge = board.vertices[v].edges.find((e) => board.edges[e].land && !path.includes(e))!;
    s.roads[roadEdge] = 0;
    expect(legalShips(board, s, 0)).toEqual([]); // a road alone never starts a ship route
    // a settlement on the coast allows ships
    s.buildings[v] = { owner: 0, type: 'settlement' };
    const ships = legalShips(board, s, 0);
    expect(ships.some((e) => board.edges[e].v.includes(v))).toBe(true);
    // build a ship, then a road may not continue from the ship's far end
    let t = applyAction(board, s, { type: 'buildShip', edge: path[0] });
    expect(t.ships![path[0]]).toBe(0);
    expect(t.players[0].resources.lumber).toBe(4);
    expect(t.players[0].resources.wool).toBe(4);
    const shipEnd = board.edges[path[0]].v.find((x) => x !== v)!;
    for (const e of legalRoads(board, t, 0)) expect(board.edges[e].v.includes(shipEnd) && !board.edges[e].v.includes(v)).toBe(false);
    // ships chain from the end of a ship
    const next = legalShips(board, t, 0).find((e) => board.edges[e].v.includes(shipEnd) && e !== path[0])!;
    expect(next).toBeDefined();
    t = applyAction(board, t, { type: 'buildShip', edge: next });
    expect(t.ships![next]).toBe(0);
  });

  it('a ship route reaches a small island: settlement allowed there, +2 VP once per island', () => {
    let s = freshMain();
    s.players[0].resources = { brick: 9, lumber: 19, wool: 19, grain: 9, ore: 0 };
    const v = coastalMain().find((x) => {
      try {
        seaPath(board, x.id, otherIsland);
        return true;
      } catch {
        return false;
      }
    })!.id;
    s.buildings[v] = { owner: 0, type: 'settlement' };
    const path = seaPath(board, v, (x) => otherIsland(x) && board.vertices[x].neighbors.every((n) => !s.buildings[n]) && !s.buildings[x]);
    for (const e of path) s = applyAction(board, s, { type: 'buildShip', edge: e });
    const end = path.length ? board.edges[path[path.length - 1]].v.find((x) => otherIsland(x))! : v;
    expect(legalSettlements(board, s, 0)).toContain(end);
    const vpBefore = publicVP(s, 0);
    s = applyAction(board, s, { type: 'buildSettlement', vertex: end });
    expect(publicVP(s, 0)).toBe(vpBefore + 1 + 2);
    expect(s.specialVP![0]).toBe(2);
    expect(s.events.some((e) => e.type === 'islandBonus')).toBe(true);
  });

  it('ships cannot sail past an opponent building', () => {
    const s = freshMain();
    const v = coastalMain()[0].id;
    s.buildings[v] = { owner: 0, type: 'settlement' };
    const path = seaPath(board, v, otherIsland);
    s.ships![path[0]] = 0;
    const mid = board.edges[path[0]].v.find((x) => x !== v)!;
    s.buildings[mid] = { owner: 1, type: 'settlement' };
    expect(legalShips(board, s, 0)).not.toContain(path[1]);
  });

  it('moving ships: open end only, once per turn, not built this turn, never a closed route', () => {
    let s = freshMain();
    const v = coastalMain()[0].id;
    s.buildings[v] = { owner: 0, type: 'settlement' };
    const path = seaPath(board, v, otherIsland);
    s = applyAction(board, s, { type: 'buildShip', edge: path[0] });
    expect(movableShips(board, s, 0)).toEqual([]); // built this turn
    s = applyAction(board, s, { type: 'endTurn' });
    for (let i = 0; i < 3; i++) {
      s.phase = 'main';
      s = applyAction(board, s, { type: 'endTurn' });
    }
    s.phase = 'main';
    expect(movableShips(board, s, 0)).toEqual([path[0]]);
    const to = shipMoveTargets(board, s, 0, path[0]).find((e) => e !== path[0])!;
    s = applyAction(board, s, { type: 'moveShip', from: path[0], to });
    expect(s.ships![to]).toBe(0);
    expect(s.ships![path[0]]).toBeUndefined();
    expect(movableShips(board, s, 0)).toEqual([]); // one move per turn
    // a ship between two of your buildings is a closed route
    const t = freshMain();
    const e = path[0];
    t.ships![e] = 0;
    for (const x of board.edges[e].v) t.buildings[x] = { owner: 0, type: 'settlement' };
    expect(movableShips(board, t, 0)).toEqual([]);
  });

  it('Road Building can place ships', () => {
    let s = freshMain();
    const v = coastalMain()[0].id;
    s.buildings[v] = { owner: 0, type: 'settlement' };
    s.players[0].devCards = [{ type: 'roadBuilding', boughtTurn: 0 }];
    s = applyAction(board, s, { type: 'playRoadBuilding' });
    expect(s.phase).toBe('roadBuilding');
    const e = legalShips(board, s, 0)[0];
    const lumber = s.players[0].resources.lumber;
    s = applyAction(board, s, { type: 'buildShip', edge: e });
    expect(s.players[0].resources.lumber).toBe(lumber); // free
    expect(s.ships![e]).toBe(0);
  });
});

describe('pirate', () => {
  it('on a 7 the pirate can be moved instead of the robber; it steals from ship owners and blocks ships', () => {
    let s = freshMain();
    s.phase = 'robber';
    s.phaseAfterRobber = 'main';
    const v = coastalMain()[0].id;
    s.buildings[v] = { owner: 1, type: 'settlement' };
    const shipEdge = board.vertices[v].edges.find((e) => board.edges[e].sea && board.edges[e].hexes.some((h) => board.hexes[h].terrain === 'sea'))!;
    s.ships![shipEdge] = 1;
    const seaHex = board.edges[shipEdge].hexes.find((h) => board.hexes[h].terrain === 'sea' && h !== s.pirateHex)!;
    const before = s.players[1].resources.ore + s.players[1].resources.brick + s.players[1].resources.lumber + s.players[1].resources.wool + s.players[1].resources.grain;
    s = applyAction(board, s, { type: 'movePirate', hex: seaHex });
    if (s.phase === 'steal') s = applyAction(board, s, { type: 'steal', victim: 1 });
    expect(s.pirateHex).toBe(seaHex);
    const after = Object.values(s.players[1].resources).reduce((a, b) => a + b, 0);
    expect(after).toBe(before - 1);
    expect(s.robberHex).toBe(board.robberStart); // the robber did not move
    // ships cannot be built on the pirate's hex
    const t = freshMain();
    t.pirateHex = seaHex;
    t.buildings[v] = { owner: 0, type: 'settlement' };
    for (const e of legalShips(board, t, 0)) expect(board.hexes[seaHex].edges).not.toContain(e);
  });

  it('the robber stays on land and the pirate on the sea', () => {
    const s = freshMain();
    s.phase = 'robber';
    const sea = board.hexes.find((h) => h.terrain === 'sea' && h.id !== s.pirateHex)!.id;
    const land = board.hexes.find((h) => h.terrain === 'fields')!.id;
    expect(() => applyAction(board, s, { type: 'moveRobber', hex: sea })).toThrow();
    expect(() => applyAction(board, s, { type: 'movePirate', hex: land })).toThrow();
  });
});

describe('gold fields', () => {
  it('a gold roll lets the owner choose resources (1 per settlement, 2 per city)', () => {
    let s = freshMain();
    s.phase = 'roll';
    s.hasRolled = false;
    const gold = board.hexes.find((h) => h.terrain === 'gold')!;
    s.buildings[gold.vertices[0]] = { owner: 2, type: 'city' };
    for (const p of s.players) p.resources = { brick: 0, lumber: 0, wool: 0, grain: 0, ore: 0 };
    const n = gold.number!;
    s = applyAction(board, s, { type: 'roll', forced: [Math.min(6, n - 1), n - Math.min(6, n - 1)] });
    expect(s.phase).toBe('gold');
    expect(s.pendingGold).toEqual({ 2: 2 });
    expect(() => applyAction(board, s, { type: 'chooseGold', player: 2, cards: { ore: 1 } }, 2)).toThrow();
    s = applyAction(board, s, { type: 'chooseGold', player: 2, cards: { ore: 1, grain: 1 } }, 2);
    expect(s.players[2].resources.ore).toBe(1);
    expect(s.players[2].resources.grain).toBe(1);
    expect(s.phase).toBe('main');
  });
});

describe('longest trade route', () => {
  it('roads and ships join only at your own building', () => {
    const s = freshMain();
    // a coast corner touching one land hex: two shore edges (road allowed) and one open-sea edge
    const v = coastalMain().find((x) => x.edges.some((e) => board.edges[e].sea && !board.edges[e].land))!;
    const road = v.edges.find((e) => board.edges[e].land)!;
    const ship = v.edges.find((e) => board.edges[e].sea && !board.edges[e].land)!;
    s.roads[road] = 0;
    s.ships![ship] = 0;
    expect(longestRoadLength(board, s, 0)).toBe(1); // not joined
    s.buildings[v.id] = { owner: 0, type: 'settlement' };
    expect(longestRoadLength(board, s, 0)).toBe(2); // joined through the settlement
  });
});

import { runBotGame } from '../src/ai/runner';

describe('computer players at sea', () => {
  it('finish Heading for New Shores games, build ships and settle new islands', () => {
    let ships = 0;
    let bonuses = 0;
    for (let g = 0; g < 4; g++) {
      const r = runBotGame(board, P(4).map((p) => ({ ...p, level: 'medium' as const })), 300 + g, 500, { firstPlayer: g });
      expect(r.errors).toEqual([]);
      expect(r.winner).not.toBeNull();
      ships += Object.keys(r.state.ships ?? {}).length;
      bonuses += (r.state.bonusIslands ?? []).reduce((a, b) => a + b.length, 0);
    }
    expect(ships).toBeGreaterThan(8);
    expect(bonuses).toBeGreaterThan(2);
  });
});

import { FOUR_ISLANDS_3, FOUR_ISLANDS_4, NEW_SHORES_3, THROUGH_DESERT_3, THROUGH_DESERT_4, FOG_ISLANDS_3, FOG_ISLANDS_4, type SeafarersMap } from '../src/scenarios/seafarersMaps';
import { newWorldMap } from '../src/scenarios/newWorld';
import { AXIAL_DIRS as DIRS, axialKey as AK } from '../src/engine/board';

/** Check a map against the rulebook component table and general sanity rules. */
function checkMap(m: SeafarersMap, hexes: number[], discs: number[], harbors: [number, number], regionsTouch = false) {
  const kinds = ['gold', 'hills', 'forest', 'pasture', 'fields', 'mountains', 'desert'];
  expect(kinds.map((k) => m.land.filter((h) => h.terrain === k).length)).toEqual(hexes);
  const nums = m.land.map((h) => h.number).filter((n): n is number => n !== null);
  expect([2, 3, 4, 5, 6, 8, 9, 10, 11, 12].map((n) => nums.filter((x) => x === n).length)).toEqual(discs);
  expect(m.harbors.filter((h) => h.type !== 'any')).toHaveLength(harbors[0]);
  expect(m.harbors.filter((h) => h.type === 'any')).toHaveLength(harbors[1]);
  const isl = new Map(m.land.map((h) => [AK(...h.at), h.island]));
  for (const h of m.land) for (const [dq, dr] of DIRS) {
    const n = isl.get(AK(h.at[0] + dq, h.at[1] + dr));
    if (n !== undefined && !(regionsTouch && (h.terrain === 'desert' || m.land.find((x) => AK(...x.at) === AK(h.at[0] + dq, h.at[1] + dr))!.terrain === 'desert')))
      expect(n).toBe(h.island); // labelled islands = connected land (a desert may join regions)
  }
  const frame = new Set(m.frame.map((c) => AK(...c)));
  for (const h of m.land) expect(frame.has(AK(...h.at))).toBe(true);
  for (const hb of m.harbors) {
    expect(isl.has(AK(...hb.sea))).toBe(false);
    expect(isl.has(AK(...hb.land))).toBe(true);
    expect(DIRS.some(([dq, dr]) => hb.sea[0] + dq === hb.land[0] && hb.sea[1] + dr === hb.land[1])).toBe(true);
  }
  expect(isl.has(AK(...m.robber))).toBe(true);
  expect(isl.has(AK(...m.pirate))).toBe(false);
  // the board builds, and harbors never share a corner
  const b = buildSeafarersBoard(m);
  const corners = new Set<number>();
  for (const hb of b.harbors) for (const v of b.edges[hb.edge].v) {
    expect(corners.has(v)).toBe(false);
    corners.add(v);
  }
  return b;
}

describe('all Seafarers maps match the rulebook', () => {
  it('Heading for New Shores, 3 players', () => {
    const b = checkMap(NEW_SHORES_3, [2, 4, 3, 5, 4, 4, 0], [1, 2, 3, 3, 2, 3, 2, 3, 2, 1], [5, 3]);
    expect(board.hexes.length).toBeGreaterThan(0);
    expect(b.hexes[b.robberStart].number).toBe(12); // 3 players: robber on the 12
  });
  it('The Four Islands, 3 players', () => {
    const b = checkMap(FOUR_ISLANDS_3, [0, 4, 4, 4, 4, 4, 0], [1, 2, 2, 3, 2, 2, 3, 2, 2, 1], [5, 4]);
    expect(b.hexes[b.robberStart].number).toBe(12);
    expect(new Set(FOUR_ISLANDS_3.land.map((h) => h.island)).size).toBe(4);
  });
  it('The Four Islands, 4 players', () => {
    const b = checkMap(FOUR_ISLANDS_4, [0, 4, 5, 5, 5, 4, 0], [1, 2, 3, 3, 2, 2, 3, 3, 3, 1], [5, 4]);
    expect(b.hexes[b.robberStart].number).toBe(12);
    expect(new Set(FOUR_ISLANDS_4.land.map((h) => h.island)).size).toBe(4);
  });
  it('Through the Desert, 3 players', () => {
    const b = checkMap(THROUGH_DESERT_3, [2, 3, 5, 4, 4, 4, 3], [1, 2, 3, 3, 3, 3, 3, 2, 1, 1], [5, 3], true);
    expect(b.hexes[b.robberStart].terrain).toBe('desert');
  });
  it('Through the Desert, 4 players', () => {
    const b = checkMap(THROUGH_DESERT_4, [2, 5, 5, 5, 5, 5, 3], [1, 3, 3, 3, 3, 3, 3, 3, 3, 2], [5, 4], true);
    expect(b.hexes[b.robberStart].terrain).toBe('desert');
  });
  it('Through the Desert: the strip beyond the desert is its own bonus region', () => {
    const b = buildSeafarersBoard(THROUGH_DESERT_3);
    const main = b.seafarers!.setupIslands!;
    expect(main).toHaveLength(1);
    const kind = (v: number) => b.vertices[v].hexes.map((h) => b.hexes[h].terrain);
    let strip = 0, desertOnly = 0;
    for (let v = 0; v < b.vertices.length; v++) {
      const land = b.vertices[v].hexes.filter((h) => b.hexes[h].terrain !== 'sea');
      if (!land.length) continue;
      const isl = vertexIsland(b, v);
      if (land.every((h) => b.hexes[h].terrain === 'desert')) { desertOnly++; expect(isl).toBe(main[0]); }
      if (land.some((h) => b.hexes[land[0]].island !== main[0] && b.hexes[h].terrain !== 'desert')) {
        if (kind(v).includes('desert')) { strip++; expect(isl).not.toBe(main[0]); }
      }
    }
    expect(desertOnly).toBeGreaterThan(0);
    expect(strip).toBeGreaterThan(0);
  });
  it('The Fog Islands, 3 and 4 players: face-up and face-down components', () => {
    const tally = (ts: string[]) => ['sea', 'gold', 'hills', 'forest', 'pasture', 'fields', 'mountains'].map((k) => ts.filter((t) => t === k).length);
    const discs = (ns: number[]) => [2, 3, 4, 5, 6, 8, 9, 10, 11, 12].map((n) => ns.filter((x) => x === n).length);
    const b3 = checkMap(FOG_ISLANDS_3, [0, 2, 4, 4, 2, 2, 0], [0, 1, 1, 2, 2, 2, 2, 1, 2, 1], [5, 3]);
    const b4 = checkMap(FOG_ISLANDS_4, [0, 3, 4, 4, 3, 3, 0], [1, 2, 2, 2, 2, 2, 2, 2, 1, 1], [5, 4]);
    for (const [m, b, d] of [[FOG_ISLANDS_3, b3, [0, 2, 1, 1, 1, 1, 1, 1, 1, 1]], [FOG_ISLANDS_4, b4, [0, 1, 1, 1, 1, 1, 1, 1, 2, 1]]] as const) {
      expect(m.fog!.at).toHaveLength(12);
      expect(tally(m.fog!.hexes)).toEqual([2, 2, 2, 1, 1, 2, 2]);
      expect(discs(m.fog!.numbers)).toEqual(d);
      expect(m.fog!.numbers).toHaveLength(m.fog!.hexes.filter((t) => t !== 'sea').length);
      expect(b.hexes.filter((h) => h.terrain === 'fog')).toHaveLength(12);
      expect(b.hexes[b.robberStart].number).toBe(12);
    }
  });
  it('The Fog Islands: a ship next to fog turns it over, pays a card, and the board follows', () => {
    const b = buildSeafarersBoard(FOG_ISLANDS_3);
    let s = createGame(b, P(3), { seed: 4, firstPlayer: 0 });
    // a ship on a sea edge touching a fog space, owned via a settlement on a coastal corner nearby
    const fogHex = b.hexes.find((h) => h.terrain === 'fog' && h.neighbors.some((n) => b.hexes[n].terrain === 'sea'))!;
    const seaEdge = fogHex.edges.find((e) => b.edges[e].sea && !b.edges[e].land)!;
    const before = s.fog!.hexes.length;
    const first = s.fog!.hexes[0];
    s.ships![seaEdge] = 0;
    s.phase = 'main';
    s.current = 0;
    s.turn = 3;
    s.setupOrder = [];
    s.hasRolled = true;
    // place a second ship continuing from the first one onto another edge of the same corner
    const v = b.edges[seaEdge].v[0];
    const next = b.vertices[v].edges.find((e) => e !== seaEdge && b.edges[e].sea && legalShips(b, s, 0).includes(e));
    s.players[0].resources = { brick: 0, lumber: 1, wool: 1, grain: 0, ore: 0 };
    expect(next).toBeDefined();
    s = applyAction(b, s, { type: 'buildShip', edge: next! });
    expect(s.events.some((e) => e.type === 'discover')).toBe(true);
    expect(s.fog!.hexes.length).toBeLessThan(before);
    const id = Number(Object.keys(s.fog!.revealed)[0]);
    expect(s.fog!.revealed[id].terrain).toBe(first);
    expect(b.hexes[id].terrain).toBe(first);
    if (first !== 'sea' && first !== 'gold') expect(totalCards(s.players[0].resources)).toBe(1);
    if (first === 'gold') expect(s.phase).toBe('gold');
    // a fresh board catches up from the saved state
    const fresh = buildSeafarersBoard(FOG_ISLANDS_3);
    syncFog(fresh, s);
    expect(fresh.hexes[id].terrain).toBe(first);
  });
  it('The Fog Islands: computer players explore and finish games without rule errors', () => {
    for (const players of [3, 4]) {
      const b = buildSeafarersBoard(players === 3 ? FOG_ISLANDS_3 : FOG_ISLANDS_4);
      const r = runBotGame(b, P(players), 11 + players, 500);
      expect(r.errors).toEqual([]);
      expect(r.winner).not.toBeNull();
      expect(Object.keys(r.state.fog!.revealed).length).toBeGreaterThan(0);
    }
  });
  it('New World: random archipelagos follow the New World rules', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const m = newWorldMap(seed, 4);
      checkMap(m, [0, 4, 5, 5, 5, 4, 0], [1, 3, 3, 3, 2, 2, 3, 3, 2, 1], [5, 5]);
      expect(m.frame.length - m.land.length).toBe(19); // 19 sea hexes
      const at = new Map(m.land.map((h) => [AK(...h.at), h.number]));
      for (const h of m.land) {
        if (h.number !== 6 && h.number !== 8) continue;
        for (const [dq, dr] of DIRS) expect([6, 8]).not.toContain(at.get(AK(h.at[0] + dq, h.at[1] + dr)));
      }
      expect(new Set(m.land.map((h) => h.island)).size).toBeGreaterThanOrEqual(4);
    }
  });
});

import { archipelagoMap } from '../src/scenarios/archipelago';

describe("Claude's Archipelago generator", () => {
  const RES_T = ['hills', 'forest', 'pasture', 'fields', 'mountains'];
  const rot = (t: string, k: number) => (RES_T.includes(t) ? RES_T[(RES_T.indexOf(t) + k) % 5] : t);
  it('every slice is the same island turned around, with resources rotated', () => {
    let checked = 0;
    for (const players of [3, 4] as const) {
      for (let seed = 1; seed <= 40; seed++) {
        const m = archipelagoMap(seed, players);
        if (!m) continue;
        checked++;
        const at = new Map(m.land.map((h) => [AK(...h.at), h]));
        const image = (q: number, r: number): [number, number] => (players === 3 ? [-q - r, q] : [1 - q, -r]);
        for (const h of m.land) {
          if (h.terrain === 'desert') continue;
          const [q2, r2] = image(...h.at);
          const o = at.get(AK(q2, r2))!;
          expect(o).toBeDefined();
          expect(o.number).toBe(h.number);
          // slice k -> k+1 turns resources one step on; the last slice back to the first turns them back
          const steps = players === 3 ? [1, 3] : [1, 4];
          expect(steps.map((k) => rot(h.terrain, k))).toContain(o.terrain);
        }
        const b = buildSeafarersBoard(m);
        // harbors never share a corner; robber on the crater; pirate at sea
        const corners = new Set<number>();
        for (const hb of b.harbors) for (const v of b.edges[hb.edge].v) {
          expect(corners.has(v)).toBe(false);
          corners.add(v);
        }
        expect(b.hexes[b.robberStart].terrain).toBe('desert');
        expect(b.hexes[b.seafarers!.pirateStart].terrain).toBe('sea');
        expect(b.harbors).toHaveLength(players === 3 ? 9 : 10);
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});
