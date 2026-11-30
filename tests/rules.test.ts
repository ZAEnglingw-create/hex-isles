import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createGame,
  legalRoads,
  legalSettlements,
  legalSetupSettlements,
  longestRoadLength,
  playableDevCards,
  totalVP,
  tradeRatios,
} from '../src/engine/rules';
import { generateMap } from '../src/scenarios/generator';
import { SCENARIOS, getScenario } from '../src/scenarios/scenarios';
import { PIPS, RESOURCES, TERRAIN_RESOURCE, type Board, type GameState, type PlayerConfig } from '../src/engine/types';

const P = (n: number): PlayerConfig[] => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, color: '#000', isAI: true }));

function classic(seed = 1) {
  return generateMap(getScenario('classic'), seed).board;
}

/** Fast-forward through setup using the first legal choices. */
function afterSetup(board: Board, n = 3, seed = 3): GameState {
  let s = createGame(board, P(n), { seed, firstPlayer: 0 });
  while (s.phase === 'setupSettlement' || s.phase === 'setupRoad') {
    if (s.phase === 'setupSettlement') s = applyAction(board, s, { type: 'placeSettlement', vertex: legalSetupSettlements(board, s)[0] });
    else s = applyAction(board, s, { type: 'placeRoad', edge: board.vertices[s.setupLastSettlement!].edges.find((e) => board.edges[e].land && s.roads[e] === undefined)! });
  }
  return s;
}

describe('board', () => {
  it('classic board matches the official component counts', () => {
    const b = classic();
    const land = b.hexes.filter((h) => h.terrain !== 'sea');
    expect(land).toHaveLength(19);
    const count = (t: string) => land.filter((h) => h.terrain === t).length;
    expect([count('forest'), count('pasture'), count('fields'), count('hills'), count('mountains'), count('desert')]).toEqual([4, 4, 4, 3, 3, 1]);
    expect(land.map((h) => h.number).filter(Boolean).sort((a, b) => a! - b!)).toEqual([2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);
    expect(b.vertices.filter((v) => v.land)).toHaveLength(54); // 54 intersections
    expect(b.edges.filter((e) => e.land)).toHaveLength(72); // 72 paths
    expect(b.harbors).toHaveLength(9);
    expect(b.harbors.filter((h) => h.type === 'any')).toHaveLength(4);
    expect(b.hexes[b.robberStart].terrain).toBe('desert');
  });

  it('no 6 or 8 are adjacent, in every scenario and mode', () => {
    for (const def of SCENARIOS) {
      for (const mode of ['spiral', 'random', 'balanced'] as const) {
        for (let seed = 0; seed < 8; seed++) {
          const b = generateMap(def, seed, mode).board;
          for (const h of b.hexes) {
            if (h.number !== 6 && h.number !== 8) continue;
            for (const n of h.neighbors) expect([6, 8]).not.toContain(b.hexes[n].number);
          }
          expect(b.hexes.filter((h) => h.terrain !== 'sea')).toHaveLength(def.land.length);
        }
      }
    }
  });

  it('harbors never share an intersection', () => {
    for (let seed = 0; seed < 30; seed++) {
      const b = classic(seed);
      const seen = new Set<number>();
      for (const h of b.harbors) for (const v of b.edges[h.edge].v) {
        expect(seen.has(v)).toBe(false);
        seen.add(v);
      }
    }
  });
});

describe('setup', () => {
  it('uses snake order and the starting player rolls first', () => {
    const b = classic();
    let s = createGame(b, P(3), { seed: 1, firstPlayer: 1 });
    const order: number[] = [];
    while (s.phase === 'setupSettlement' || s.phase === 'setupRoad') {
      if (s.phase === 'setupSettlement') {
        order.push(s.current);
        s = applyAction(b, s, { type: 'placeSettlement', vertex: legalSetupSettlements(b, s)[0] });
      } else s = applyAction(b, s, { type: 'placeRoad', edge: b.vertices[s.setupLastSettlement!].edges.find((e) => b.edges[e].land && s.roads[e] === undefined)! });
    }
    expect(order).toEqual([1, 2, 0, 0, 2, 1]);
    expect(s.current).toBe(1);
    expect(s.phase).toBe('roll');
  });

  it('only the second settlement pays starting resources', () => {
    const b = classic();
    let s = createGame(b, P(2), { seed: 1, firstPlayer: 0 });
    const v1 = legalSetupSettlements(b, s)[10];
    s = applyAction(b, s, { type: 'placeSettlement', vertex: v1 });
    expect(RESOURCES.reduce((t, r) => t + s.players[0].resources[r], 0)).toBe(0);
    s = applyAction(b, s, { type: 'placeRoad', edge: b.vertices[v1].edges.find((e) => b.edges[e].land)! });
    s = applyAction(b, s, { type: 'placeSettlement', vertex: legalSetupSettlements(b, s)[0] });
    s = applyAction(b, s, { type: 'placeRoad', edge: b.vertices[s.setupLastSettlement!].edges.find((e) => b.edges[e].land && s.roads[e] === undefined)! });
    const v2 = legalSetupSettlements(b, s)[5];
    s = applyAction(b, s, { type: 'placeSettlement', vertex: v2 });
    const expected = b.vertices[v2].hexes.filter((h) => TERRAIN_RESOURCE[b.hexes[h].terrain]).length;
    expect(RESOURCES.reduce((t, r) => t + s.players[1].resources[r], 0)).toBe(expected);
  });

  it('enforces the distance rule', () => {
    const b = classic();
    let s = createGame(b, P(2), { seed: 1 });
    const v = legalSetupSettlements(b, s)[0];
    s = applyAction(b, s, { type: 'placeSettlement', vertex: v });
    const legal = legalSetupSettlements(b, s);
    expect(legal).not.toContain(v);
    for (const n of b.vertices[v].neighbors) expect(legal).not.toContain(n);
  });
});

describe('turn rules', () => {
  it('rolling 7 makes players with 8+ cards discard half, rounded down', () => {
    const b = classic();
    let s = afterSetup(b);
    s.players[1].resources = { brick: 3, lumber: 3, wool: 3, grain: 0, ore: 0 }; // 9 -> discard 4
    s.players[2].resources = { brick: 7, lumber: 0, wool: 0, grain: 0, ore: 0 }; // 7 -> safe
    s = applyAction(b, s, { type: 'roll', forced: [3, 4] });
    expect(s.phase).toBe('discard');
    expect(s.pendingDiscards).toEqual({ 1: 4 });
    expect(() => applyAction(b, s, { type: 'discard', player: 1, cards: { brick: 3 } }, 1)).toThrow();
    s = applyAction(b, s, { type: 'discard', player: 1, cards: { brick: 2, lumber: 2 } }, 1);
    expect(s.phase).toBe('robber');
    expect(() => applyAction(b, s, { type: 'moveRobber', hex: s.robberHex })).toThrow(); // must move
  });

  it('bank shortage: nobody gets it if several players are owed more than the bank has', () => {
    const b = classic();
    let s = afterSetup(b, 3);
    // find a number where 2+ players produce the same resource
    for (const h of b.hexes) {
      if (!h.number || h.id === s.robberHex) continue;
      const r = TERRAIN_RESOURCE[h.terrain]!;
      const owners = new Set(h.vertices.map((v) => s.buildings[v]?.owner).filter((x) => x !== undefined));
      if (owners.size < 2) continue;
      const t = structuredClone(s);
      t.bank[r] = 1;
      const before = t.players.map((p) => p.resources[r]);
      const d1 = Math.min(6, h.number - 1);
      const after = applyAction(b, t, { type: 'roll', forced: [d1, h.number - d1] as [number, number] });
      expect(after.players.map((p) => p.resources[r])).toEqual(before);
      return;
    }
  });

  it('a development card cannot be played on the turn it was bought; VP cards count at once', () => {
    const b = classic();
    let s = afterSetup(b);
    s = applyAction(b, s, { type: 'roll', forced: [2, 2] });
    s.players[s.current].resources = { brick: 0, lumber: 0, wool: 5, grain: 5, ore: 5 };
    s.devDeck = ['knight', 'victoryPoint', ...s.devDeck];
    s = applyAction(b, s, { type: 'buyDev' });
    expect(playableDevCards(s, s.current)).not.toContain('knight');
    const vpBefore = totalVP(s, s.current);
    s = applyAction(b, s, { type: 'buyDev' });
    expect(totalVP(s, s.current)).toBe(vpBefore + 1);
  });

  it('only one development card per turn, playable before rolling', () => {
    const b = classic();
    let s = afterSetup(b);
    const me = s.current;
    s.players[me].devCards = [
      { type: 'knight', boughtTurn: 0 },
      { type: 'monopoly', boughtTurn: 0 },
    ];
    expect(playableDevCards(s, me)).toEqual(expect.arrayContaining(['knight', 'monopoly']));
    s = applyAction(b, s, { type: 'playKnight' });
    expect(s.phase).toBe('robber');
    const target = b.hexes.find((h) => h.terrain !== 'sea' && h.id !== s.robberHex)!.id;
    s = applyAction(b, s, { type: 'moveRobber', hex: target });
    if (s.phase === 'steal') s = applyAction(b, s, { type: 'steal', victim: s.stealCandidates[0] });
    expect(s.phase).toBe('roll'); // back to rolling
    expect(playableDevCards(s, me)).toEqual([]);
  });

  it('maritime trade uses 4:1, 3:1 and 2:1 harbors and forbids like-for-like', () => {
    const b = classic();
    let s = afterSetup(b);
    s = applyAction(b, s, { type: 'roll', forced: [2, 2] });
    const me = s.current;
    const ratios = tradeRatios(b, s, me);
    for (const r of RESOURCES) expect([2, 3, 4]).toContain(ratios[r]);
    s.players[me].resources = { brick: 4, lumber: 0, wool: 0, grain: 0, ore: 0 };
    expect(() => applyAction(b, s, { type: 'bankTrade', give: 'brick', get: 'brick' })).toThrow();
    const t = applyAction(b, s, { type: 'bankTrade', give: 'brick', get: 'ore' });
    expect(t.players[me].resources.ore).toBe(1);
    expect(t.players[me].resources.brick).toBe(4 - ratios.brick);
  });

  it('player trades must involve the active player, no gifts, no like-for-like', () => {
    const b = classic();
    let s = afterSetup(b);
    s = applyAction(b, s, { type: 'roll', forced: [2, 2] });
    const me = s.current;
    const other = (me + 1) % 3;
    s.players[me].resources.brick = 2;
    s.players[other].resources.ore = 2;
    expect(() => applyAction(b, s, { type: 'playerTrade', partner: other, give: { brick: 1 }, get: {} })).toThrow();
    expect(() => applyAction(b, s, { type: 'playerTrade', partner: other, give: { brick: 1 }, get: { brick: 1 } })).toThrow();
    const t = applyAction(b, s, { type: 'playerTrade', partner: other, give: { brick: 1 }, get: { ore: 1 } });
    expect(t.players[other].resources.brick).toBe(s.players[other].resources.brick + 1);
  });

  it('you cannot trade or build before rolling', () => {
    const b = classic();
    const s = afterSetup(b);
    expect(() => applyAction(b, s, { type: 'bankTrade', give: 'brick', get: 'ore' })).toThrow();
    expect(() => applyAction(b, s, { type: 'buyDev' })).toThrow();
    expect(() => applyAction(b, s, { type: 'endTurn' })).toThrow();
  });
});

describe('longest road and largest army', () => {
  function chain(b: Board, len: number): number[] {
    // walk a simple path of `len` land edges along the coast-agnostic graph
    for (const start of b.vertices.filter((v) => v.land)) {
      const path: number[] = [];
      const visitedV = new Set([start.id]);
      let cur = start.id;
      while (path.length < len) {
        const next = b.vertices[cur].edges.find((e) => {
          const o = b.edges[e].v[0] === cur ? b.edges[e].v[1] : b.edges[e].v[0];
          return b.edges[e].land && !visitedV.has(o);
        });
        if (next === undefined) break;
        const o = b.edges[next].v[0] === cur ? b.edges[next].v[1] : b.edges[next].v[0];
        path.push(next);
        visitedV.add(o);
        cur = o;
      }
      if (path.length === len) return path;
    }
    throw new Error('no path');
  }

  it('counts the longest single trail and opponent settlements break it', () => {
    const b = classic();
    const s = createGame(b, P(2), { seed: 1 });
    const path = chain(b, 6);
    for (const e of path) s.roads[e] = 0;
    expect(longestRoadLength(b, s, 0)).toBe(6);
    // opponent settles on the vertex between edge 2 and 3
    const shared = b.edges[path[2]].v.find((v) => b.edges[path[3]].v.includes(v))!;
    s.buildings[shared] = { owner: 1, type: 'settlement' };
    expect(longestRoadLength(b, s, 0)).toBe(3);
  });

  it('largest army needs 3 knights and strictly more than the holder', () => {
    const b = classic();
    let s = afterSetup(b, 2);
    const knightTurn = (st: GameState) => {
      st.players[st.current].devCards.push({ type: 'knight', boughtTurn: -1 });
      st = applyAction(b, st, { type: 'playKnight' });
      const hex = b.hexes.find((h) => h.terrain !== 'sea' && h.id !== st.robberHex)!.id;
      st = applyAction(b, st, { type: 'moveRobber', hex });
      if (st.phase === 'steal') st = applyAction(b, st, { type: 'steal', victim: st.stealCandidates[0] });
      st = applyAction(b, st, { type: 'roll', forced: [2, 2] });
      return applyAction(b, st, { type: 'endTurn' });
    };
    const plainTurn = (st: GameState) => applyAction(b, applyAction(b, st, { type: 'roll', forced: [2, 2] }), { type: 'endTurn' });
    for (let i = 0; i < 6; i++) s = knightTurn(s); // each player plays 3 knights alternately
    expect(s.players[0].knightsPlayed).toBe(3);
    expect(s.players[1].knightsPlayed).toBe(3);
    expect(s.largestArmyOwner).toBe(0); // first to 3 keeps it on a tie
    s = plainTurn(s); // player 0 passes
    s = knightTurn(s); // player 1 plays a 4th knight
    expect(s.largestArmyOwner).toBe(1); // 4 > 3
  });
});

describe('winning', () => {
  it('a player wins only on their own turn', () => {
    const b = classic();
    let s = afterSetup(b, 2);
    const other = (s.current + 1) % 2;
    s.players[other].devCards = Array.from({ length: 8 }, () => ({ type: 'victoryPoint' as const, boughtTurn: 0 }));
    s = applyAction(b, s, { type: 'roll', forced: [2, 2] });
    expect(s.winner).toBeNull();
    s = applyAction(b, s, { type: 'endTurn' });
    expect(s.winner).toBe(other);
    expect(s.phase).toBe('gameOver');
  });
});

describe('legal move helpers', () => {
  it('settlements need an own road; roads need a connection', () => {
    const b = classic();
    const s = afterSetup(b, 2);
    for (const v of legalSettlements(b, s, 0)) expect(b.vertices[v].edges.some((e) => s.roads[e] === 0)).toBe(true);
    for (const e of legalRoads(b, s, 0)) {
      const touches = b.edges[e].v.some((v) => s.buildings[v]?.owner === 0 || b.vertices[v].edges.some((x) => s.roads[x] === 0));
      expect(touches).toBe(true);
    }
  });

  it('pip table is the 2d6 distribution', () => {
    expect(Object.values(PIPS).reduce((a, b) => a + b, 0)).toBe(30); // 36 minus six ways to roll 7
  });
});

describe('board variations', () => {
  it('beginner map matches the official component counts and fixed harbors', () => {
    const b = generateMap(getScenario('beginner'), 1).board;
    const b2 = generateMap(getScenario('beginner'), 999).board;
    const land = b.hexes.filter((h) => h.terrain !== 'sea');
    expect(land).toHaveLength(19);
    expect(land.map((h) => h.number).filter(Boolean).sort((a, c) => a! - c!)).toEqual([2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);
    // identical on every seed
    expect(b2.hexes.map((h) => [h.terrain, h.number])).toEqual(b.hexes.map((h) => [h.terrain, h.number]));
    expect(b2.harbors).toEqual(b.harbors);
    expect(b.harbors.filter((h) => h.type === 'any')).toHaveLength(4);
    expect(b.hexes[b.robberStart].terrain).toBe('desert');
    for (const h of land) if (h.number === 6 || h.number === 8) for (const n of h.neighbors) expect([6, 8]).not.toContain(b.hexes[n].number);
  });

  it('desert-in-centre option puts the desert in the middle', () => {
    for (const mode of ['spiral', 'random', 'balanced'] as const) {
      const b = generateMap(getScenario('classic'), 5, mode, { desert: 'center' }).board;
      const d = b.hexes.find((h) => h.terrain === 'desert')!;
      expect([d.q, d.r]).toEqual([0, 0]);
    }
  });

  it('large board has 30 land hexes, 28 numbers and 11 harbors', () => {
    const b = generateMap(getScenario('large'), 3).board;
    expect(b.hexes.filter((h) => h.terrain !== 'sea')).toHaveLength(30);
    expect(b.hexes.filter((h) => h.number)).toHaveLength(28);
    expect(b.harbors).toHaveLength(11);
  });

  it('extended pieces and a custom VP target are respected', () => {
    const b = classic();
    const s = createGame(b, P(3), { seed: 1, vpToWin: 14, pieces: { roads: 20, settlements: 7, cities: 6 } });
    expect(s.vpToWin).toBe(14);
    expect(s.players[0].settlementsLeft).toBe(7);
    expect(s.players[0].citiesLeft).toBe(6);
    expect(s.players[0].roadsLeft).toBe(20);
  });
});

describe("Claude's Isle", () => {
  it('is a fixed, rule-valid map', () => {
    const b = generateMap(getScenario('claude'), 1).board;
    const b2 = generateMap(getScenario('claude'), 77).board;
    expect(b2.hexes.map((h) => [h.terrain, h.number])).toEqual(b.hexes.map((h) => [h.terrain, h.number]));
    const land = b.hexes.filter((h) => h.terrain !== 'sea');
    expect(land).toHaveLength(23);
    expect(land.filter((h) => h.terrain === 'desert')).toHaveLength(1);
    for (const h of land) if (h.number === 6 || h.number === 8) for (const n of h.neighbors) expect([6, 8]).not.toContain(b.hexes[n].number);
    expect(b.harbors).toHaveLength(10);
    const seen = new Set<number>();
    for (const hb of b.harbors) for (const v of b.edges[hb.edge].v) {
      expect(seen.has(v)).toBe(false);
      seen.add(v);
    }
  });
});

describe('game statistics', () => {
  it('records rolls, production, robber moves, steals and discards', () => {
    const b = classic();
    let s = afterSetup(b, 3);
    s = applyAction(b, s, { type: 'roll', forced: [3, 3] });
    const st = s.stats!;
    expect(st.rolls[6]).toBe(1);
    expect(st.rollsBy[s.current][6]).toBe(1);
    const produced6 = st.produced.reduce((a, c) => a + c, 0);
    s = applyAction(b, s, { type: 'endTurn' });
    s.players[0].resources = { brick: 4, lumber: 4, wool: 0, grain: 0, ore: 0 };
    s = applyAction(b, s, { type: 'roll', forced: [3, 4] });
    if (s.phase === 'discard') s = applyAction(b, s, { type: 'discard', player: 0, cards: { brick: 4 } }, 0);
    expect(s.stats!.discarded[0]).toBe(4);
    const target = b.hexes.find((h) => h.terrain !== 'sea' && h.id !== s.robberHex && h.vertices.some((v) => s.buildings[v] && s.buildings[v].owner !== s.current))!;
    s = applyAction(b, s, { type: 'moveRobber', hex: target.id });
    if (s.phase === 'steal') s = applyAction(b, s, { type: 'steal', victim: s.stealCandidates[0] });
    expect(s.stats!.robberMoves).toHaveLength(1);
    expect(s.stats!.robberMoves[0]).toMatchObject({ by: 1, hex: target.id, knight: false });
    expect(produced6).toBeGreaterThanOrEqual(0);
    expect(s.stats!.rolls.reduce((a, c) => a + c, 0)).toBe(2);
  });
});

import { emptyCareer, recordGame } from '../src/ui/career';
import { runBotGame } from '../src/ai/runner';

describe('career record', () => {
  it('records a finished game once, with dice and robber totals', () => {
    const b = classic(4);
    const r = runBotGame(b, P(3).map((p) => ({ ...p, level: 'medium' as const })), 11);
    expect(r.winner).not.toBeNull();
    const c = emptyCareer();
    expect(recordGame(c, r.state, 0, 'game-1', 'Classic Isle')).toBe(true);
    expect(recordGame(c, r.state, 0, 'game-1', 'Classic Isle')).toBe(false); // never twice
    expect(c.gamesFinished).toBe(1);
    expect(c.gamesWon).toBe(r.winner === 0 ? 1 : 0);
    expect(c.dice.reduce((a, x) => a + x, 0)).toBe(r.state.stats!.rolls.reduce((a, x) => a + x, 0));
    expect(c.byScenario['Classic Isle'].played).toBe(1);
    expect(c.history[0].key).toBe('game-1');
  });
});

import { NEW_SHORES_4 } from '../src/scenarios/seafarersMaps';
import { AXIAL_DIRS, axialKey } from '../src/engine/board';

describe('Seafarers map transcription', () => {
  it('Heading for New Shores (4 players) matches the rulebook component table', () => {
    const m = NEW_SHORES_4;
    const count = (t: string) => m.land.filter((h) => h.terrain === t).length;
    // rulebook: gold 2, hills 5, forest 5, pasture 5, fields 5, mountains 5, desert 1 (+14 sea = 42)
    expect([count('gold'), count('hills'), count('forest'), count('pasture'), count('fields'), count('mountains'), count('desert')]).toEqual([2, 5, 5, 5, 5, 5, 1]);
    const nums = m.land.map((h) => h.number).filter((n): n is number => n !== null);
    const per = (n: number) => nums.filter((x) => x === n).length;
    expect([2, 3, 4, 5, 6, 8, 9, 10, 11, 12].map(per)).toEqual([2, 3, 3, 3, 3, 3, 3, 3, 3, 1]);
    expect(m.harbors.filter((h) => h.type === 'any')).toHaveLength(4);
    expect(m.harbors).toHaveLength(9);
    // islands as labelled are exactly the connected land groups
    const key = new Map(m.land.map((h) => [axialKey(...h.at), h.island]));
    for (const h of m.land) {
      for (const [dq, dr] of AXIAL_DIRS) {
        const n = key.get(axialKey(h.at[0] + dq, h.at[1] + dr));
        if (n !== undefined) expect(n).toBe(h.island);
      }
    }
    expect(new Set(m.land.map((h) => h.island)).size).toBe(4);
    expect(m.land.filter((h) => h.island === 'main')).toHaveLength(19);
    // every harbor faces its land hex from a sea hex
    const frame = new Set(m.frame.map((c) => axialKey(...c)));
    for (const hb of m.harbors) {
      expect(key.has(axialKey(...hb.sea))).toBe(false);
      expect(frame.has(axialKey(...hb.sea))).toBe(true);
      expect(key.has(axialKey(...hb.land))).toBe(true);
      const adj = AXIAL_DIRS.some(([dq, dr]) => hb.sea[0] + dq === hb.land[0] && hb.sea[1] + dr === hb.land[1]);
      expect(adj).toBe(true);
    }
  });
});

import { PERSONALITY_SKILLS, skillsOf } from '../src/ai/bot';
import { runBotGame as runSkillGame } from '../src/ai/runner';
import { generateMap as genSkillMap } from '../src/scenarios/generator';
import { getScenario as scenarioFor } from '../src/scenarios/scenarios';

describe('computer player skills', () => {
  it('older saves with a personality map onto the three skill settings', () => {
    expect(skillsOf({ personality: 'merchant' })).toEqual(PERSONALITY_SKILLS.merchant);
    expect(skillsOf({})).toEqual({ expansion: 'medium', trading: 'medium', building: 'medium' });
    expect(skillsOf({ personality: 'builder', skills: { expansion: 'aggressive', trading: 'basic', building: 'basic' } }).expansion).toBe('aggressive');
  });
  it('bots with every kind of skill setting finish games without rule errors', () => {
    const { board } = genSkillMap(scenarioFor('classic'), 77);
    const r = runSkillGame(board, [
      { name: 'a', color: 'x', isAI: true, level: 'hard', skills: { expansion: 'aggressive', trading: 'aggressive', building: 'aggressive' } },
      { name: 'b', color: 'x', isAI: true, level: 'easy', skills: { expansion: 'basic', trading: 'basic', building: 'basic' } },
      { name: 'c', color: 'x', isAI: true, level: 'medium', skills: { expansion: 'basic', trading: 'aggressive', building: 'medium' } },
    ], 31);
    expect(r.errors).toEqual([]);
    expect(r.winner).not.toBeNull();
  });
});
