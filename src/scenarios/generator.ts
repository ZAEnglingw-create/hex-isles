// Map generation: places terrain, numbers and harbors for a scenario definition,
// including a "balanced" mode that optimises the layout by calculation.
import { AXIAL_DIRS, axialKey, buildBoard, hexToPixel, hexCorner, type HarborSpec, type HexSpec, type MapSpec } from '../engine/board';
import { Rng } from '../engine/rng';
import { PIPS, type Board, type HarborType, type Terrain } from '../engine/types';
import { newWorldMap } from './newWorld';
import { buildSeafarersBoard } from './seafarersBoard';
import type { SeafarersMap } from './seafarersMaps';

export type NumberMode = 'spiral' | 'random' | 'balanced';

export interface ScenarioDef {
  id: string;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  vpToWin: number;
  /** Highest points-to-win offered (measured with sim/vp-test.ts); default 15, or 18 with extended pieces. */
  maxVP?: { standard: number; extended: number };
  land: [number, number][]; // land hex coordinates
  terrainPool: Terrain[];
  numberPool: number[];
  harborPool: HarborType[];
  defaultMode: NumberMode;
  designNotes?: string;
  /** Fixed tile + number layout (official beginner map). Overrides the pools. */
  fixedLayout?: { at: [number, number]; terrain: Terrain; number: number | null }[];
  /** Official harbor positions (sea hex, land hex it faces). */
  harborSlots?: { sea: [number, number]; land: [number, number] }[];
  /** Harbor types for the slots when the layout is fixed. */
  fixedHarborTypes?: HarborType[];
  source?: string; // where the layout comes from
  /** Seafarers scenario: an official map per player count, or a random New World map. */
  seafarers?: { maps?: Partial<Record<number, SeafarersMap>>; random?: boolean; generate?: (seed: number, players: 3 | 4) => SeafarersMap };
}

export type HarborMode = 'official' | 'coast';
export type DesertMode = 'random' | 'center';
export interface MapOptions {
  harbors?: HarborMode; // official positions with shuffled types, or anywhere on the coast
  desert?: DesertMode;
  players?: number; // Seafarers maps differ for 3 and 4 players
}

const RED = (n: number | null) => n === 6 || n === 8;

interface Layout {
  terrain: Terrain[]; // index aligned with def.land
  numbers: (number | null)[];
}

function neighborsIndex(land: [number, number][]): number[][] {
  const idx = new Map(land.map(([q, r], i) => [axialKey(q, r), i]));
  return land.map(([q, r]) =>
    AXIAL_DIRS.map(([dq, dr]) => idx.get(axialKey(q + dq, r + dr))).filter((x): x is number => x !== undefined),
  );
}

/** Vertices of the land area as lists of land-hex indices (for spot-strength calculations). */
function landVertexGroups(land: [number, number][]): number[][] {
  const groups = new Map<string, number[]>();
  land.forEach(([q, r], i) => {
    const [x, y] = hexToPixel(q, r);
    for (let c = 0; c < 6; c++) {
      const [vx, vy] = hexCorner(x, y, c);
      const k = `${Math.round(vx * 1000)},${Math.round(vy * 1000)}`;
      const g = groups.get(k) ?? [];
      g.push(i);
      groups.set(k, g);
    }
  });
  return [...groups.values()];
}

/** Order hexes in the official style: peel outer layer in angular order, then inward. */
function spiralOrder(land: [number, number][], rng: Rng): number[] {
  const remaining = new Set(land.map((_, i) => i));
  const order: number[] = [];
  const cx = land.reduce((s, [q, r]) => s + hexToPixel(q, r)[0], 0) / land.length;
  const cy = land.reduce((s, [q, r]) => s + hexToPixel(q, r)[1], 0) / land.length;
  const startAngle = rng.int(6) * (Math.PI / 3);
  while (remaining.size) {
    const set = [...remaining];
    const idx = new Map(set.map((i) => [axialKey(...land[i]), i]));
    const outer = set.filter((i) => {
      const [q, r] = land[i];
      return AXIAL_DIRS.some(([dq, dr]) => !idx.has(axialKey(q + dq, r + dr)));
    });
    const layer = outer.length ? outer : set;
    layer.sort((a, b) => {
      const ang = (i: number) => {
        const [x, y] = hexToPixel(...land[i]);
        // counter-clockwise on screen = decreasing screen angle
        let t = -Math.atan2(y - cy, x - cx) - startAngle;
        while (t < 0) t += Math.PI * 2;
        return t;
      };
      return ang(a) - ang(b);
    });
    for (const i of layer) {
      order.push(i);
      remaining.delete(i);
    }
  }
  return order;
}

function validNumbers(layout: Layout, nbrs: number[][]): boolean {
  for (let i = 0; i < layout.numbers.length; i++) {
    if (!RED(layout.numbers[i])) continue;
    for (const j of nbrs[i]) if (RED(layout.numbers[j])) return false;
  }
  return true;
}

export interface BalanceReport {
  score: number; // lower is better
  resourcePips: Record<string, number>;
  bestSpot: number;
  topSpotSpread: number;
  sameNumberAdjacent: number;
  sameTerrainAdjacent: number;
  redAdjacent: number;
}

/** Calculates how fair a layout is. Used by the balanced generator and the map info panel. */
export function evaluateLayout(def: ScenarioDef, layout: Layout, nbrs = neighborsIndex(def.land), vgroups = landVertexGroups(def.land)): BalanceReport {
  let redAdjacent = 0;
  let sameNumberAdjacent = 0;
  let sameTerrainAdjacent = 0;
  for (let i = 0; i < def.land.length; i++) {
    for (const j of nbrs[i]) {
      if (j <= i) continue;
      const a = layout.numbers[i];
      const b = layout.numbers[j];
      if (RED(a) && RED(b)) redAdjacent++;
      if (a !== null && a === b) sameNumberAdjacent++;
      if (layout.terrain[i] === layout.terrain[j] && layout.terrain[i] !== 'desert') sameTerrainAdjacent++;
    }
  }
  const pips: Record<string, number> = {};
  const counts: Record<string, number> = {};
  let totalPips = 0;
  let producing = 0;
  layout.terrain.forEach((t, i) => {
    const n = layout.numbers[i];
    if (n === null) return;
    pips[t] = (pips[t] ?? 0) + PIPS[n];
    counts[t] = (counts[t] ?? 0) + 1;
    totalPips += PIPS[n];
    producing++;
  });
  const avg = totalPips / Math.max(1, producing);
  let resourceDev = 0;
  for (const t of Object.keys(pips)) {
    const per = pips[t] / counts[t];
    resourceDev += (per - avg) ** 2 * counts[t];
  }
  const spots = vgroups
    .map((g) => g.reduce((s, i) => s + (layout.numbers[i] ? PIPS[layout.numbers[i]!] : 0), 0))
    .sort((a, b) => b - a);
  const bestSpot = spots[0];
  const topSpotSpread = spots[0] - spots[Math.min(7, spots.length - 1)];
  const score =
    redAdjacent * 100 +
    sameNumberAdjacent * 3 +
    sameTerrainAdjacent * 0.8 +
    resourceDev * 1.5 +
    Math.max(0, bestSpot - 12) * 4 +
    topSpotSpread * 0.6;
  return { score, resourcePips: pips, bestSpot, topSpotSpread, sameNumberAdjacent, sameTerrainAdjacent, redAdjacent };
}

function centerIndex(land: [number, number][]): number {
  const cx = land.reduce((s, [q, r]) => s + hexToPixel(q, r)[0], 0) / land.length;
  const cy = land.reduce((s, [q, r]) => s + hexToPixel(q, r)[1], 0) / land.length;
  let best = 0;
  let bd = Infinity;
  land.forEach(([q, r], i) => {
    const [x, y] = hexToPixel(q, r);
    const d = Math.hypot(x - cx, y - cy);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

function randomLayout(def: ScenarioDef, rng: Rng, mode: NumberMode, nbrs: number[][], desertAt: number | null = null): Layout {
  for (let attempt = 0; attempt < 500; attempt++) {
    const terrain = rng.shuffle([...def.terrainPool]);
    if (desertAt !== null) {
      const d = terrain.indexOf('desert');
      if (d >= 0) [terrain[d], terrain[desertAt]] = [terrain[desertAt], terrain[d]];
    }
    const numbers: (number | null)[] = terrain.map(() => null);
    // The official A..R spiral sequence is tuned for the 19-hex island; if it keeps producing
    // adjacent 6/8 (other shapes), fall back to a shuffled sequence along the spiral.
    const spiral = mode === 'spiral';
    const order = spiral ? spiralOrder(def.land, rng) : rng.shuffle(def.land.map((_, i) => i));
    const pool = spiral && attempt < 40 ? [...def.numberPool] : rng.shuffle([...def.numberPool]);
    let k = 0;
    for (const i of order) {
      if (terrain[i] === 'desert' || terrain[i] === 'sea') continue;
      numbers[i] = pool[k++];
    }
    const layout = { terrain, numbers };
    if (validNumbers(layout, nbrs)) return layout;
  }
  throw new Error('Could not place numbers without adjacent 6/8');
}

function balancedLayout(def: ScenarioDef, rng: Rng, nbrs: number[][], desertAt: number | null = null): Layout {
  const vgroups = landVertexGroups(def.land);
  let best = randomLayout(def, rng, 'random', nbrs, desertAt);
  let bestScore = evaluateLayout(def, best, nbrs, vgroups).score;
  for (let i = 0; i < 300; i++) {
    const cand = randomLayout(def, rng, 'random', nbrs, desertAt);
    const s = evaluateLayout(def, cand, nbrs, vgroups).score;
    if (s < bestScore) {
      best = cand;
      bestScore = s;
    }
  }
  // Hill-climb with swaps of numbers or terrains.
  for (let it = 0; it < 3000; it++) {
    const cand: Layout = { terrain: [...best.terrain], numbers: [...best.numbers] };
    const a = rng.int(def.land.length);
    const b = rng.int(def.land.length);
    if (a === b) continue;
    if (rng.next() < 0.5) {
      if (cand.numbers[a] === null || cand.numbers[b] === null) continue;
      [cand.numbers[a], cand.numbers[b]] = [cand.numbers[b], cand.numbers[a]];
    } else {
      // swap terrain + number together keeps desert numberless
      if (desertAt !== null && (a === desertAt || b === desertAt)) continue;
      [cand.terrain[a], cand.terrain[b]] = [cand.terrain[b], cand.terrain[a]];
      if (cand.terrain[a] === 'desert' || cand.terrain[b] === 'desert') {
        [cand.numbers[a], cand.numbers[b]] = [cand.numbers[b], cand.numbers[a]];
      }
    }
    const s = evaluateLayout(def, cand, nbrs, vgroups).score;
    if (s <= bestScore) {
      best = cand;
      bestScore = s;
    }
  }
  return best;
}

/** Choose harbor locations evenly spaced around the coastline. */
function placeHarbors(def: ScenarioDef, rng: Rng, mode: HarborMode = 'official'): HarborSpec[] {
  if (def.harborSlots && mode === 'official') {
    const types = def.fixedHarborTypes && def.fixedLayout ? [...def.fixedHarborTypes] : rng.shuffle([...def.harborPool]);
    return def.harborSlots.map((slot, i) => ({ sea: slot.sea, land: slot.land, type: types[i] }));
  }
  const landSet = new Set(def.land.map(([q, r]) => axialKey(q, r)));
  const cx = def.land.reduce((s, [q, r]) => s + hexToPixel(q, r)[0], 0) / def.land.length;
  const cy = def.land.reduce((s, [q, r]) => s + hexToPixel(q, r)[1], 0) / def.land.length;
  const coast: { sea: [number, number]; land: [number, number]; angle: number }[] = [];
  for (const [q, r] of def.land) {
    for (const [dq, dr] of AXIAL_DIRS) {
      const s: [number, number] = [q + dq, r + dr];
      if (landSet.has(axialKey(...s))) continue;
      const [lx, ly] = hexToPixel(q, r);
      const [sx, sy] = hexToPixel(...s);
      const mx = (lx + sx) / 2;
      const my = (ly + sy) / 2;
      coast.push({ sea: s, land: [q, r], angle: Math.atan2(my - cy, mx - cx) });
    }
  }
  coast.sort((a, b) => a.angle - b.angle);
  const n = def.harborPool.length;
  const types = rng.shuffle([...def.harborPool]);
  const offset = rng.next() * (coast.length / n);
  const out: HarborSpec[] = [];
  const usedSea = new Set<string>();
  for (let i = 0; i < n; i++) {
    let idx = Math.floor(offset + (i * coast.length) / n) % coast.length;
    // avoid two harbors on the same sea hex
    for (let tries = 0; tries < coast.length && usedSea.has(axialKey(...coast[idx].sea)); tries++) idx = (idx + 1) % coast.length;
    usedSea.add(axialKey(...coast[idx].sea));
    out.push({ sea: coast[idx].sea, land: coast[idx].land, type: types[i] });
  }
  return out;
}

export function seaRing(land: [number, number][]): [number, number][] {
  const landSet = new Set(land.map(([q, r]) => axialKey(q, r)));
  const sea = new Map<string, [number, number]>();
  for (const [q, r] of land) {
    for (const [dq, dr] of AXIAL_DIRS) {
      const k = axialKey(q + dq, r + dr);
      if (!landSet.has(k)) sea.set(k, [q + dq, r + dr]);
    }
  }
  return [...sea.values()];
}

export interface GeneratedMap {
  board: Board;
  report: BalanceReport;
}

/** Simple fairness figures for a finished board (used for Seafarers maps). */
function reportFromBoard(board: Board): BalanceReport {
  const pips: Record<string, number> = {};
  for (const h of board.hexes) if (h.number && h.terrain !== 'sea') pips[h.terrain] = (pips[h.terrain] ?? 0) + PIPS[h.number];
  const spots = board.vertices
    .map((v) => v.hexes.reduce((t, h) => t + (board.hexes[h].number ? PIPS[board.hexes[h].number!] : 0), 0))
    .sort((a, b) => b - a);
  return { score: 0, resourcePips: pips, bestSpot: spots[0], topSpotSpread: spots[0] - spots[7], sameNumberAdjacent: 0, sameTerrainAdjacent: 0, redAdjacent: 0 };
}

export function generateMap(def: ScenarioDef, seed: number, mode: NumberMode = def.defaultMode, opts: MapOptions = {}): GeneratedMap {
  if (def.seafarers) {
    const players = opts.players === 3 ? 3 : 4;
    const map = def.seafarers.generate
      ? def.seafarers.generate(seed, players)
      : def.seafarers.random
        ? newWorldMap(seed, players)
        : def.seafarers.maps?.[players] ?? Object.values(def.seafarers.maps ?? {})[0]!;
    const board = buildSeafarersBoard(map);
    return { board, report: reportFromBoard(board) };
  }
  const rng = new Rng(seed);
  const nbrs = neighborsIndex(def.land);
  let layout: Layout;
  if (def.fixedLayout) {
    const at = new Map(def.fixedLayout.map((f) => [axialKey(...f.at), f]));
    layout = {
      terrain: def.land.map(([q, r]) => at.get(axialKey(q, r))!.terrain),
      numbers: def.land.map(([q, r]) => at.get(axialKey(q, r))!.number),
    };
  } else {
    const desertAt = opts.desert === 'center' ? centerIndex(def.land) : null;
    layout = mode === 'balanced' ? balancedLayout(def, rng, nbrs, desertAt) : randomLayout(def, rng, mode, nbrs, desertAt);
  }
  const harbors = placeHarbors(def, rng, def.fixedLayout ? 'official' : opts.harbors ?? 'official');
  const hexes: HexSpec[] = def.land.map(([q, r], i) => ({ q, r, terrain: layout.terrain[i], number: layout.numbers[i] }));
  for (const [q, r] of seaRing(def.land)) hexes.push({ q, r, terrain: 'sea', number: null });
  const spec: MapSpec = { scenarioId: def.id, scenarioName: def.name, vpToWin: def.vpToWin, hexes, harbors };
  return { board: buildBoard(spec), report: evaluateLayout(def, layout, nbrs) };
}
