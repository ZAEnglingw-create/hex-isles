// Builds the static hex / vertex / edge graph from a map specification.
import type { Board, Edge, HarborDef, HarborType, Hex, Terrain, Vertex } from './types';

export interface HexSpec {
  q: number;
  r: number;
  terrain: Terrain;
  number: number | null;
}

export interface HarborSpec {
  sea: [number, number]; // sea hex axial coords
  land: [number, number]; // land hex it faces
  type: HarborType;
}

export interface MapSpec {
  scenarioId: string;
  scenarioName: string;
  vpToWin: number;
  hexes: HexSpec[];
  harbors: HarborSpec[];
  robberStart?: [number, number]; // defaults to first desert
}

const SQRT3 = Math.sqrt(3);
export const AXIAL_DIRS: [number, number][] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

export function hexToPixel(q: number, r: number): [number, number] {
  return [SQRT3 * (q + r / 2), 1.5 * r];
}

export function hexCorner(cx: number, cy: number, i: number): [number, number] {
  const a = ((60 * i - 90) * Math.PI) / 180;
  return [cx + Math.cos(a), cy + Math.sin(a)];
}

const key = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
export const axialKey = (q: number, r: number) => `${q},${r}`;

export function buildBoard(spec: MapSpec): Board {
  const hexes: Hex[] = [];
  const vertices: Vertex[] = [];
  const edges: Edge[] = [];
  const vIndex = new Map<string, number>();
  const eIndex = new Map<string, number>();
  const hIndex = new Map<string, number>();

  spec.hexes.forEach((h, id) => {
    const [x, y] = hexToPixel(h.q, h.r);
    hexes.push({ id, q: h.q, r: h.r, x, y, terrain: h.terrain, number: h.number, vertices: [], edges: [], neighbors: [], island: -1 });
    hIndex.set(axialKey(h.q, h.r), id);
  });

  const getVertex = (x: number, y: number): number => {
    const k = key(x, y);
    let id = vIndex.get(k);
    if (id === undefined) {
      id = vertices.length;
      vertices.push({ id, x, y, hexes: [], edges: [], neighbors: [], harbor: null, land: false, coastal: false });
      vIndex.set(k, id);
    }
    return id;
  };

  for (const hex of hexes) {
    const corners: number[] = [];
    for (let i = 0; i < 6; i++) {
      const [cx, cy] = hexCorner(hex.x, hex.y, i);
      const vid = getVertex(cx, cy);
      corners.push(vid);
      if (!vertices[vid].hexes.includes(hex.id)) vertices[vid].hexes.push(hex.id);
    }
    hex.vertices = corners;
    for (let i = 0; i < 6; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % 6];
      const ek = a < b ? `${a}-${b}` : `${b}-${a}`;
      let eid = eIndex.get(ek);
      if (eid === undefined) {
        eid = edges.length;
        const va = vertices[a];
        const vb = vertices[b];
        const angle = (Math.atan2(vb.y - va.y, vb.x - va.x) * 180) / Math.PI;
        edges.push({ id: eid, v: [a, b], hexes: [], x: (va.x + vb.x) / 2, y: (va.y + vb.y) / 2, angle, land: false, sea: false });
        eIndex.set(ek, eid);
        vertices[a].edges.push(eid);
        vertices[b].edges.push(eid);
        vertices[a].neighbors.push(b);
        vertices[b].neighbors.push(a);
      }
      edges[eid].hexes.push(hex.id);
      hex.edges.push(eid);
    }
    for (const [dq, dr] of AXIAL_DIRS) {
      const n = hIndex.get(axialKey(hex.q + dq, hex.r + dr));
      if (n !== undefined) hex.neighbors.push(n);
    }
  }

  refreshTerrainFlags(hexes, vertices, edges);
  assignIslands(hexes);

  const harbors: HarborDef[] = [];
  for (const hs of spec.harbors) {
    const seaId = hIndex.get(axialKey(...hs.sea));
    const landId = hIndex.get(axialKey(...hs.land));
    if (seaId === undefined || landId === undefined) throw new Error(`Bad harbor spec ${JSON.stringify(hs)}`);
    const edge = hexes[seaId].edges.find((e) => hexes[landId].edges.includes(e));
    if (edge === undefined) throw new Error(`Harbor hexes not adjacent ${JSON.stringify(hs)}`);
    harbors.push({ hex: seaId, edge, type: hs.type });
    for (const v of edges[edge].v) vertices[v].harbor = hs.type;
  }

  let robberStart = hexes.findIndex((h) => h.terrain === 'desert');
  if (spec.robberStart) {
    const id = hIndex.get(axialKey(...spec.robberStart));
    if (id !== undefined) robberStart = id;
  }
  if (robberStart < 0) robberStart = hexes.findIndex((h) => isLandHex(h) && h.number === 12);
  if (robberStart < 0) robberStart = hexes.findIndex((h) => isLandHex(h));

  return {
    hexes,
    vertices,
    edges,
    harbors,
    robberStart,
    scenarioId: spec.scenarioId,
    scenarioName: spec.scenarioName,
    vpToWin: spec.vpToWin,
  };
}

/** Axial coords of all hexes within `radius` of (0,0). */
export function hexesInRadius(radius: number): [number, number][] {
  const out: [number, number][] = [];
  for (let q = -radius; q <= radius; q++) {
    for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) out.push([q, r]);
  }
  return out;
}

/** Hexes on the ring at exactly `radius`, in walking order. */
export function ring(radius: number): [number, number][] {
  if (radius === 0) return [[0, 0]];
  const out: [number, number][] = [];
  let q = AXIAL_DIRS[4][0] * radius;
  let r = AXIAL_DIRS[4][1] * radius;
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < radius; j++) {
      out.push([q, r]);
      q += AXIAL_DIRS[i][0];
      r += AXIAL_DIRS[i][1];
    }
  }
  return out;
}

export function axialDistance(a: [number, number], b: [number, number]): number {
  const dq = a[0] - b[0];
  const dr = a[1] - b[1];
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

const isLandHex = (h: Hex) => h.terrain !== 'sea' && h.terrain !== 'fog';

/**
 * Land / sea / coastal flags of corners and edges. Fog (unexplored) counts as neither: an edge
 * between sea and fog takes a ship, an edge between two fog spaces takes nothing until one is explored.
 */
export function refreshTerrainFlags(hexes: Hex[], vertices: Vertex[], edges: Edge[], only?: Set<number>) {
  for (const v of vertices) {
    if (only && !v.hexes.some((h) => only.has(h))) continue;
    const land = v.hexes.some((h) => isLandHex(hexes[h]));
    const sea = v.hexes.some((h) => hexes[h].terrain === 'sea') || v.hexes.length < 3;
    v.land = land;
    v.coastal = land && sea;
  }
  for (const e of edges) {
    if (only && !e.hexes.some((h) => only.has(h))) continue;
    e.land = e.hexes.some((h) => isLandHex(hexes[h]));
    e.sea = e.hexes.some((h) => hexes[h].terrain === 'sea') || e.hexes.length < 2;
  }
}

/** Islands: flood fill connected land hexes (hexes that already have an island keep it). */
export function assignIslands(hexes: Hex[]) {
  let island = Math.max(-1, ...hexes.map((h) => h.island)) + 1;
  for (const h of hexes) {
    if (!isLandHex(h) || h.island >= 0) continue;
    // a newly explored hex joins a neighbouring island if there is one
    const joined = h.neighbors.map((n) => hexes[n]).find((n) => isLandHex(n) && n.island >= 0);
    if (joined) {
      h.island = joined.island;
      continue;
    }
    const stack = [h.id];
    h.island = island;
    while (stack.length) {
      const cur = hexes[stack.pop()!];
      for (const n of cur.neighbors) {
        if (isLandHex(hexes[n]) && hexes[n].island < 0) {
          hexes[n].island = island;
          stack.push(n);
        }
      }
    }
    island++;
  }
}
