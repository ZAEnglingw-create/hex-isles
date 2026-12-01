// Claude's Archipelago: a generator for symmetric Seafarers maps, used by the AI designer
// (sim/design-archipelago.ts). The chosen maps are frozen in claudeArchipelago.ts.
//
// Design ideas:
// - Rotational fairness: the map is made of identical slices (3 slices turned 120° apart for 3
//   players, 2 mirrored halves for 4 players). Every home island has the same shape, numbers and
//   harbor spots.
// - Each home island has its own character: resources are rotated from slice to slice
//   (brick -> lumber -> wool -> grain -> ore), so the islands produce the same amount but different
//   goods, which makes trading worthwhile.
// - A fogged lagoon: a desert crater in the centre (where the robber starts), ringed by fog that
//   hides gold fields and new land. Land discovered in the fog forms new islands that earn the
//   island bonus.
// - Treasure islets between the home islands, some with gold.
import { AXIAL_DIRS, axialKey } from '../engine/board';
import { Rng } from '../engine/rng';
import type { HarborType, Resource, Terrain } from '../engine/types';
import type { SeaHexDef, SeafarersMap } from './seafarersMaps';

type Cell = [number, number];
const key = (c: Cell) => axialKey(c[0], c[1]);
const nbrs = ([q, r]: Cell): Cell[] => AXIAL_DIRS.map(([dq, dr]) => [q + dq, r + dr] as Cell);
const dist = (a: Cell, b: Cell) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[0] + a[1] - b[0] - b[1])) / 2;

const RES: Resource[] = ['brick', 'lumber', 'wool', 'grain', 'ore'];
const RES_TERRAIN: Record<Resource, Terrain> = { brick: 'hills', lumber: 'forest', wool: 'pasture', grain: 'fields', ore: 'mountains' };
const TERRAIN_RES: Partial<Record<Terrain, Resource>> = { hills: 'brick', forest: 'lumber', pasture: 'wool', fields: 'grain', mountains: 'ore' };
const PIPS: Record<number, number> = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

/** Resource rotation applied k times for slice k (gold, desert and sea stay as they are). */
function rotTerrain(t: Terrain, k: number): Terrain {
  const r = TERRAIN_RES[t];
  if (!r) return t;
  return RES_TERRAIN[RES[(RES.indexOf(r) + k) % 5]];
}
function rotHarbor(h: HarborType, k: number): HarborType {
  return h === 'any' ? h : RES[(RES.indexOf(h) + k) % 5];
}

interface Layout {
  players: 3 | 4;
  frame: Cell[];
  /** symmetry: maps a cell of slice 0 to its image in slice k */
  image: (c: Cell, k: number) => Cell;
  slices: number;
  crater: Cell[];
}

function layoutFor(players: 3 | 4): Layout {
  if (players === 3) {
    const frame: Cell[] = [];
    for (let q = -5; q <= 5; q++) for (let r = -5; r <= 5; r++) if (dist([q, r], [0, 0]) <= 5) frame.push([q, r]);
    // 120° turns about the centre
    const rot = ([q, r]: Cell): Cell => [-q - r, q];
    return { players, frame, slices: 3, image: (c, k) => (k === 0 ? c : k === 1 ? rot(c) : rot(rot(c))), crater: [[0, 0]] };
  }
  const frame: Cell[] = [];
  for (let q = -5; q <= 6; q++) for (let r = -5; r <= 5; r++) if (dist([q, r], [0, 0]) <= 5 || dist([q, r], [1, 0]) <= 5) frame.push([q, r]);
  // half turn about the midpoint of the two crater hexes
  return { players, frame, slices: 2, image: (c, k) => (k === 0 ? c : [1 - c[0], -c[1]]), crater: [[0, 0], [1, 0]] };
}

export interface ArchipelagoParams {
  homeSize: number;
  islets: number[]; // sizes of the islets in slice 0
  fogRing: number; // fog arms per slice reaching out from the ring of fog around the crater
  goldIslet: boolean;
  vpToWin: number;
}

export function defaultParams(players: 3 | 4, rng: Rng): ArchipelagoParams {
  return players === 3
    ? { homeSize: 6 + rng.int(2), islets: rng.int(2) ? [2, 1] : [2], fogRing: rng.int(3), goldIslet: rng.int(3) > 0, vpToWin: 13 }
    : { homeSize: 9 + rng.int(3), islets: rng.int(2) ? [2, 2] : [3, 1], fogRing: 1 + rng.int(3), goldIslet: rng.int(3) > 0, vpToWin: 13 };
}

/** One symmetric archipelago, or null if this seed does not give a valid layout. */
export function archipelagoMap(seed: number, players: 3 | 4, params?: ArchipelagoParams): SeafarersMap | null {
  const rng = new Rng(seed);
  const why = (reason: string): null => {
    if (typeof process !== 'undefined' && process.env?.ARCH_DEBUG) console.log(`seed ${seed}: ${reason}`);
    return null;
  };
  const L = layoutFor(players);
  const P = params ?? defaultParams(players, rng);
  const inFrame = new Set(L.frame.map(key));
  const border = (c: Cell) => nbrs(c).some((n) => !inFrame.has(key(n)));
  const centre = L.crater;
  const dCentre = (c: Cell) => Math.min(...centre.map((x) => dist(c, x)));

  const role = new Map<string, 'crater' | 'fog' | 'home' | 'islet'>();
  for (const c of centre) role.set(key(c), 'crater');
  // fog lagoon around the crater
  for (const c of L.frame) if (!role.has(key(c)) && dCentre(c) === 1) role.set(key(c), 'fog');
  // fog arms reaching out from the lagoon (the same in every slice); fogRing = how many arm cells per slice
  const ring2 = L.frame.filter((c) => dCentre(c) === 2);
  rng.shuffle(ring2);
  let arms = 0;
  for (const c of ring2) {
    if (arms >= P.fogRing) break;
    const imgs = Array.from({ length: L.slices }, (_, k) => L.image(c, k));
    if (imgs.some((x) => role.has(key(x)))) continue;
    for (const x of imgs) role.set(key(x), 'fog');
    arms++;
  }

  const all = (c: Cell) => Array.from({ length: L.slices }, (_, k) => L.image(c, k));
  const free = (c: Cell, own: Set<string>) =>
    inFrame.has(key(c)) && !border(c) && !role.has(key(c)) && nbrs(c).every((n) => own.has(key(n)) || !role.has(key(n)));

  // grow the home island of slice 0; its images form the other home islands
  const homeKeys = new Set<string>();
  const home: Cell[] = [];
  const seeds = L.frame.filter((c) => dCentre(c) >= 3 && dCentre(c) <= 4 && !border(c) && nbrs(c).every((n) => role.get(key(n)) !== 'fog'));
  const tryAdd = (c: Cell): boolean => {
    const imgs = all(c);
    const ks = imgs.map(key);
    if (new Set(ks).size !== imgs.length) return false; // a cell fixed by the symmetry
    // every image must be free, and images must not touch each other's islands
    const ownAfter = new Set([...homeKeys, key(c)]);
    for (let k = 0; k < imgs.length; k++) {
      const im = imgs[k];
      if (!inFrame.has(key(im)) || border(im) || role.has(key(im))) return false;
      for (const n of nbrs(im)) {
        const r = role.get(key(n));
        if (r === 'fog' || r === 'crater' || r === 'islet') return false;
        if (r === 'home') {
          // only its own island (the k-th image of slice 0's island) may touch it
          const ownImg = new Set([...ownAfter].map((s) => key(L.image(s.split(',').map(Number) as Cell, k))));
          if (!ownImg.has(key(n))) return false;
        }
      }
    }
    homeKeys.add(key(c));
    home.push(c);
    for (const im of imgs) role.set(key(im), 'home');
    return true;
  };
  rng.shuffle(seeds);
  if (!seeds.length || !tryAdd(seeds[0])) return why(`no home seed (${seeds.length})`);
  for (let guard = 0; home.length < P.homeSize && guard < 200; guard++) {
    const frontier = home.flatMap(nbrs).filter((c) => !homeKeys.has(key(c)) && inFrame.has(key(c)));
    if (!frontier.length) break;
    // prefer compact growth, away from the crater
    const scored = frontier.map((c) => ({ c, w: nbrs(c).filter((n) => homeKeys.has(key(n))).length ** 2 + rng.next() * 1.5 + dCentre(c) * 0.3 }));
    scored.sort((a, b) => b.w - a.w);
    if (!scored.some(({ c }) => tryAdd(c))) break;
  }
  if (home.length < P.homeSize) return why(`home only ${home.length}/${P.homeSize}`);

  // islets: small islands in open water, not touching anything
  const islets: Cell[][] = [];
  for (const size of P.islets) {
    let placed = false;
    for (let attempt = 0; attempt < 60 && !placed; attempt++) {
      const pool = L.frame.filter((c) => !border(c) && !role.has(key(c)) && dCentre(c) >= 2);
      const start = pool[rng.int(pool.length)];
      if (!start) break;
      const cells: Cell[] = [start];
      while (cells.length < size) {
        const fr = cells.flatMap(nbrs).filter((c) => !cells.some((x) => key(x) === key(c)));
        cells.push(fr[rng.int(fr.length)]);
      }
      const imgs = cells.flatMap(all);
      const ks = new Set(imgs.map(key));
      if (ks.size !== imgs.length) continue;
      const ok = imgs.every((c) => inFrame.has(key(c)) && !border(c) && !role.has(key(c)) && nbrs(c).every((n) => ks.has(key(n)) || !role.has(key(n))));
      if (!ok) continue;
      // each islet image is a separate island: images must not touch each other
      let touching = false;
      for (let k = 0; k < L.slices && !touching; k++)
        for (let j = k + 1; j < L.slices && !touching; j++) {
          const A = cells.map((c) => L.image(c, k));
          const B = new Set(cells.map((c) => key(L.image(c, j))));
          if (A.some((a) => nbrs(a).some((n) => B.has(key(n))))) touching = true;
        }
      if (touching) continue;
      for (const c of imgs) role.set(key(c), 'islet');
      islets.push(cells);
      placed = true;
    }
    if (!placed) return why('islet');
  }
  void free;

  // terrain for slice 0: every resource on the home island, extras at random
  const homeTerrain: Terrain[] = RES.map((r) => RES_TERRAIN[r]);
  while (homeTerrain.length < home.length) homeTerrain.push(RES_TERRAIN[RES[rng.int(5)]]);
  rng.shuffle(homeTerrain);
  const isletCells = islets.flat();
  const isletTerrain: Terrain[] = isletCells.map(() => RES_TERRAIN[RES[rng.int(5)]]);
  if (P.goldIslet && isletTerrain.length) isletTerrain[0] = 'gold';

  // numbers for slice 0 (each number appears once per slice): no 6/8 next to each other anywhere
  const bag = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
  const cells0 = [...home, ...isletCells];
  const terr0 = [...homeTerrain, ...isletTerrain];
  let numbers: number[] | null = null;
  for (let attempt = 0; attempt < 300 && !numbers; attempt++) {
    const b = [...bag];
    rng.shuffle(b);
    const cand = cells0.map((_, i) => b[i % b.length]);
    const at = new Map<string, number>();
    for (let k = 0; k < L.slices; k++) cells0.forEach((c, i) => at.set(key(L.image(c, k)), cand[i]));
    const hot = (n?: number) => n === 6 || n === 8;
    let ok = true;
    for (const [k, n] of at) if (hot(n) && nbrs(k.split(',').map(Number) as Cell).some((x) => hot(at.get(key(x))))) ok = false;
    // a gold islet should not be a hot number
    if (P.goldIslet && isletCells.length && hot(cand[home.length])) ok = false;
    // home island: at most one hot number, at least 12 pips spread
    const homePips = home.map((_, i) => PIPS[cand[i]]);
    if (cand.slice(0, home.length).filter(hot).length > 1 || homePips.reduce((a, x) => a + x, 0) < 3.2 * home.length) ok = false;
    if (ok) numbers = cand;
  }
  if (!numbers) return why('numbers');

  const land: SeaHexDef[] = [];
  for (let k = 0; k < L.slices; k++) {
    home.forEach((c, i) => land.push({ at: L.image(c, k), terrain: rotTerrain(homeTerrain[i], k), number: numbers![i], island: 'main' }));
    let off = home.length;
    islets.forEach((cells, j) => {
      cells.forEach((c, i) => land.push({ at: L.image(c, k), terrain: rotTerrain(isletTerrain[off - home.length + i], k), number: numbers![off + i], island: `islet-${k}-${j}` }));
      off += cells.length;
    });
  }
  centre.forEach((c, i) => land.push({ at: c, terrain: 'desert', number: null, island: 'crater' + (i ? '' : '') }));

  // harbors on the home coast of slice 0: one 3:1 and two 2:1, never sharing a corner
  const coast: { sea: Cell; land: Cell }[] = [];
  for (const c of home) for (const n of nbrs(c)) if (!role.has(key(n)) && inFrame.has(key(n))) coast.push({ sea: n, land: c });
  rng.shuffle(coast);
  const harbors0: { sea: Cell; land: Cell; type: HarborType }[] = [];
  // 3 harbors per home island with 3 players (9 in all), 5 with 4 players (10 in all)
  const perHome = players === 3 ? 3 : 5;
  const specific = [...RES];
  rng.shuffle(specific);
  const types: HarborType[] = players === 3 ? ['any', specific[0], specific[1]] : ['any', 'any', specific[0], specific[1], specific[2]];
  const cornerKey = (a: Cell, b: Cell) => [key(a), key(b)].sort().join('|');
  const usedCorners = new Set<string>();
  const corners = (h: { sea: Cell; land: Cell }) => {
    // the two corners of the shared edge = the two cells adjacent to both
    const common = nbrs(h.sea).filter((x) => nbrs(h.land).some((y) => key(y) === key(x)));
    return common.map((x) => [key(h.sea), key(h.land), key(x)].sort().join('|'));
  };
  for (const h of coast) {
    if (harbors0.length >= perHome) break;
    const cs = corners(h);
    if (cs.some((c) => usedCorners.has(c))) continue;
    // a harbor's sea hex must not be fog or another harbor's sea hex facing the same corner
    cs.forEach((c) => usedCorners.add(c));
    harbors0.push({ ...h, type: types[harbors0.length] });
  }
  void cornerKey;
  if (harbors0.length < perHome) return why('harbors');
  const harbors = Array.from({ length: L.slices }, (_, k) => harbors0.map((h) => ({ sea: L.image(h.sea, k), land: L.image(h.land, k), type: rotHarbor(h.type, k) }))).flat();

  // the fog stack: a quarter sea, two gold fields, the rest one of each resource and extras
  const fog = L.frame.filter((c) => role.get(key(c)) === 'fog');
  const fogLand = fog.length - Math.round(fog.length / 4);
  const fogHexes: Terrain[] = ['gold', 'gold'];
  for (let i = 0; fogHexes.length < fogLand; i++) fogHexes.push(RES_TERRAIN[RES[i % 5]]);
  while (fogHexes.length < fog.length) fogHexes.push('sea');
  const fogBag = [3, 4, 5, 6, 8, 9, 10, 11, 2, 12, 4, 10, 5, 9];
  const fogNumbers = fogBag.slice(0, fogLand);

  // the pirate starts in open water of the lagoon, as close to the crater as possible
  const sea = L.frame.filter((c) => !role.has(key(c)));
  sea.sort((a, b) => dCentre(a) - dCentre(b) || a[0] - b[0] || a[1] - b[1]);
  const pirate = sea.find((c) => !harbors.some((h) => key(h.sea) === key(c)));
  if (!pirate) return why('pirate');

  return {
    id: `claude-archipelago-${players}`,
    name: "Claude's Archipelago",
    players,
    vpToWin: P.vpToWin,
    islandBonusVP: 2,
    setupIslands: 'main',
    land,
    fog: fog.length ? { at: fog, hexes: fogHexes, numbers: fogNumbers } : undefined,
    // trim open water far from everything: keep one ring of sea around land, fog and harbors
    frame: L.frame.filter((c) => role.has(key(c)) || nbrs(c).some((n) => role.has(key(n))) || key(c) === key(pirate)),
    harbors,
    robber: centre[0],
    pirate,
    notes: `Generated (seed ${seed}): ${L.slices} identical slices with rotated resources, a fogged lagoon around a desert crater, treasure islets.`,
  };
}
