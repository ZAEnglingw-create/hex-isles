// "New World": a random archipelago following the rulebook's New World components
// (19 sea; 4 hills, 5 forest, 5 pasture, 5 fields, 4 mountains; numbers 1,3,3,3,2,2,3,3,2,1;
// 5x 2:1 + 5x 3:1 harbors at least one edge apart; 12 VP; +1 VP per unexplored island).
import { AXIAL_DIRS, axialKey } from '../engine/board';
import { Rng } from '../engine/rng';
import type { HarborType, Terrain } from '../engine/types';
import { ax, type SeaHexDef, type SeafarersMap } from './seafarersMaps';

const TERRAIN: Terrain[] = [
  ...Array<Terrain>(4).fill('hills'),
  ...Array<Terrain>(5).fill('forest'),
  ...Array<Terrain>(5).fill('pasture'),
  ...Array<Terrain>(5).fill('fields'),
  ...Array<Terrain>(4).fill('mountains'),
];
const NUMBERS = [2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 12];
const HARBORS: HarborType[] = ['brick', 'lumber', 'wool', 'grain', 'ore', 'any', 'any', 'any', 'any', 'any'];

const nbrs = ([q, r]: [number, number]) => AXIAL_DIRS.map(([dq, dr]) => [q + dq, r + dr] as [number, number]);

export function newWorldMap(seed: number, players: 3 | 4): SeafarersMap {
  const rng = new Rng(seed);
  // a 42-hex frame (rows of 5, 6, 7, 6, 7, 6, 5): 23 land + 19 sea, as in the rulebook
  const rows: [number, number[]][] = [
    [-3, [1, 2, 3, 4, 5]],
    [-2, [0, 1, 2, 3, 4, 5]],
    [-1, [0, 1, 2, 3, 4, 5, 6]],
    [0, [0, 1, 2, 3, 4, 5]],
    [1, [0, 1, 2, 3, 4, 5, 6]],
    [2, [0, 1, 2, 3, 4, 5]],
    [3, [1, 2, 3, 4, 5]],
  ];
  const frame = rows.flatMap(([r, ks]) => ks.map((k) => ax(r, k)));
  const inFrame = new Set(frame.map((c) => axialKey(...c)));
  // interior cells only (keep a sea border so every island is reachable by ship)
  const interior = frame.filter((c) => nbrs(c).every((n) => inFrame.has(axialKey(...n))));

  for (let attempt = 0; attempt < 400; attempt++) {
    const owner = new Map<string, number>(); // cell -> island index
    const islands = 4 + rng.int(2); // 4 or 5 islands
    const sizes: number[] = [];
    let left = TERRAIN.length;
    for (let i = 0; i < islands; i++) {
      const s = i === islands - 1 ? left : Math.max(3, Math.min(left - 3 * (islands - i - 1), 3 + rng.int(6)));
      sizes.push(s);
      left -= s;
    }
    const free = (c: [number, number], isl: number) =>
      inFrame.has(axialKey(...c)) &&
      !owner.has(axialKey(...c)) &&
      // islands may not touch each other
      nbrs(c).every((n) => {
        const o = owner.get(axialKey(...n));
        return o === undefined || o === isl;
      });
    let ok = true;
    for (let i = 0; i < islands && ok; i++) {
      const seeds = rng.shuffle(interior.filter((c) => free(c, i) && nbrs(c).every((n) => !owner.has(axialKey(...n)))));
      if (!seeds.length) {
        ok = false;
        break;
      }
      const cells: [number, number][] = [seeds[0]];
      owner.set(axialKey(...seeds[0]), i);
      while (cells.length < sizes[i]) {
        const options = cells.flatMap(nbrs).filter((c) => free(c, i));
        if (!options.length) {
          ok = false;
          break;
        }
        const c = rng.pick(options);
        owner.set(axialKey(...c), i);
        cells.push(c);
      }
    }
    if (!ok) continue;
    const cells = [...owner.entries()].map(([k, isl]) => ({ at: k.split(',').map(Number) as [number, number], isl }));
    const terrain = rng.shuffle([...TERRAIN]);
    // numbers: no two red numbers (6/8) side by side
    let numbers: number[] = [];
    let placed = false;
    for (let t = 0; t < 200 && !placed; t++) {
      numbers = rng.shuffle([...NUMBERS]);
      const at = new Map(cells.map((c, i) => [axialKey(...c.at), numbers[i]]));
      placed = cells.every((c, i) => !(numbers[i] === 6 || numbers[i] === 8) || nbrs(c.at).every((n) => ![6, 8].includes(at.get(axialKey(...n)) ?? 0)));
    }
    if (!placed) continue;
    const land: SeaHexDef[] = cells.map((c, i) => ({ at: c.at, terrain: terrain[i], number: numbers[i], island: `isle${c.isl}` }));
    // harbors: random coast edges, never sharing a corner (at least one edge apart)
    const landKeys = new Set(land.map((h) => axialKey(...h.at)));
    const coast = rng.shuffle(land.flatMap((h) => nbrs(h.at).filter((n) => inFrame.has(axialKey(...n)) && !landKeys.has(axialKey(...n))).map((sea) => ({ sea, land: h.at }))));
    const harborTypes = rng.shuffle([...HARBORS]);
    const harbors: SeafarersMap['harbors'] = [];
    const usedCorners = new Set<string>();
    const corners = (a: [number, number], b: [number, number]) => {
      // the two shared corners of hexes a and b, keyed by the third hex around each corner
      const common = nbrs(a).filter((n) => nbrs(b).some((m) => m[0] === n[0] && m[1] === n[1]));
      return common.map((c) => [a, b, c].map((x) => axialKey(...x)).sort().join('|'));
    };
    for (const spot of coast) {
      if (harbors.length === harborTypes.length) break;
      const cs = corners(spot.sea, spot.land);
      if (cs.some((c) => usedCorners.has(c))) continue;
      cs.forEach((c) => usedCorners.add(c));
      harbors.push({ ...spot, type: harborTypes[harbors.length] });
    }
    if (harbors.length < harborTypes.length) continue;
    // robber on the 2 or 12; pirate on an open sea hex away from land
    const robber = land.find((h) => h.number === 12 || h.number === 2)!.at;
    const pirateCells = frame.filter((c) => !landKeys.has(axialKey(...c)) && nbrs(c).every((n) => !landKeys.has(axialKey(...n))));
    const pirate = pirateCells.length ? rng.pick(pirateCells) : frame.find((c) => !landKeys.has(axialKey(...c)))!;
    return {
      id: `new-world-${seed}`,
      name: 'New World',
      players,
      vpToWin: 12,
      islandBonusVP: 1,
      setupIslands: 'any',
      land,
      frame,
      harbors,
      robber,
      pirate,
      notes: `Random archipelago (seed ${seed}).`,
    };
  }
  throw new Error('Could not generate a New World map');
}
