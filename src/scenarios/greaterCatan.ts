// "Greater Catan" (Treasures, Dragons & Adventurers, scenario 3; first published 1997).
// A home island in the middle, new islands around it that start WITHOUT number discs. Reaching new
// land by road or ship gives it a disc from a small face-down supply; once that runs out, discs
// migrate from the home island (src/engine/rules.ts: numberNewLand). 8 cities each, 18 VP.
//
// The layouts below are read off the rulebook maps (pages 8 and 9) as rows of cells in "odd-r"
// offset coordinates (odd rows shifted half a hex right): H = home island, N = new-island space,
// ~ = sea. Terrain, and on the 4-player map the home numbers, are shuffled for every game.
import { AXIAL_DIRS, axialKey } from '../engine/board';
import { Rng } from '../engine/rng';
import type { HarborType, Terrain } from '../engine/types';
import type { SeaHexDef, SeafarersMap } from './seafarersMaps';

type Cell = [number, number]; // [row, col] as on the rulebook page

/** odd-r offset (row, col) -> axial [q, r] */
const axial = ([row, col]: Cell): [number, number] => [col - (row - (((row % 2) + 2) % 2)) / 2, row];

interface Layout {
  rows: [number, number, string][]; // row, first col, cells
  homeNumbers?: Record<string, number>; // fixed numbers by "row,col" (3 players)
  homeTerrain: Terrain[];
  newTerrain: Terrain[];
  supply: number[];
  harbors: { sea: Cell; land: Cell }[];
  mustBeLand?: Cell[]; // new-island spaces facing a harbor
  pirate: Cell;
  robber?: Cell; // where the robber waits when the home island has no desert
}

const many = (spec: [Terrain, number][]): Terrain[] => spec.flatMap(([t, n]) => Array<Terrain>(n).fill(t));

const LAYOUTS: Record<3 | 4, Layout> = {
  3: {
    rows: [
      [-4, -2, '~NNNNNN~'],
      [-3, -3, '~NN~~~NN~'],
      [-2, -2, 'NN~HH~NN~'],
      [-1, -3, '~~~HHH~~~'],
      [0, -3, '~N~HHHH~N~'],
      [1, -3, '~N~HHH~N~'],
      [2, -2, '~N~HH~N~'],
      [3, -2, '~~~~~~~'],
    ],
    homeNumbers: { '-2,1': 6, '-2,2': 9, '-1,0': 10, '-1,1': 2, '-1,2': 4, '0,0': 6, '0,1': 4, '0,2': 11, '0,3': 8, '1,0': 9, '1,1': 3, '1,2': 10, '2,1': 5, '2,2': 8 },
    homeTerrain: many([['forest', 3], ['hills', 2], ['mountains', 3], ['fields', 3], ['pasture', 3]]),
    newTerrain: many([['forest', 3], ['hills', 3], ['mountains', 3], ['fields', 3], ['pasture', 2], ['sea', 6]]),
    supply: [3, 5, 9, 11],
    harbors: [
      { sea: [-3, 1], land: [-2, 1] },
      { sea: [-2, 0], land: [-1, 0] },
      { sea: [-2, 3], land: [-1, 2] },
      { sea: [0, -1], land: [0, 0] },
      { sea: [0, 4], land: [0, 3] },
      { sea: [2, 0], land: [1, 0] },
      { sea: [2, 3], land: [1, 2] },
      { sea: [3, 1], land: [2, 1] },
    ],
    pirate: [0, -3],
    robber: [-4, -2], // no desert with 3 players: the robber waits at sea until the first 7
  },
  4: {
    rows: [
      [-4, -2, '~~~~~~~~~'],
      [-3, -3, '~NN~~~~NN~'],
      [-2, -3, '~NN~HHH~NN~'],
      [-1, -4, '~NN~HHHH~NN~'],
      [0, -3, '~N~HHHHH~N~'],
      [1, -4, '~NN~HHHH~NN~'],
      [2, -3, '~NN~HHH~NN~'],
      [3, -3, '~NN~~~~NN~'],
      [4, -2, '~~~~~~~~~'],
    ],
    homeTerrain: many([['forest', 4], ['hills', 3], ['mountains', 3], ['fields', 4], ['pasture', 4], ['desert', 1]]),
    newTerrain: many([['forest', 4], ['hills', 3], ['mountains', 4], ['fields', 3], ['pasture', 4], ['desert', 1], ['sea', 7]]),
    supply: [3, 4, 5, 9, 10],
    harbors: [
      { sea: [-3, 1], land: [-2, 1] },
      { sea: [-3, 3], land: [-2, 3] },
      { sea: [-3, 6], land: [-2, 6] },
      { sea: [-2, 0], land: [-1, 0] },
      { sea: [0, -1], land: [0, 0] },
      { sea: [1, 4], land: [1, 3] },
      { sea: [2, 0], land: [1, 0] },
      { sea: [3, 1], land: [2, 1] },
      { sea: [3, 3], land: [2, 3] },
    ],
    mustBeLand: [[-2, 6]],
    pirate: [0, -3],
  },
};

const BASE_NUMBERS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
const HARBOR_TYPES: HarborType[] = ['brick', 'lumber', 'wool', 'grain', 'ore'];

export function greaterCatanMap(seed: number, players: 3 | 4): SeafarersMap {
  const L = LAYOUTS[players];
  const rng = new Rng(seed);
  const cells: { cell: Cell; kind: string }[] = [];
  for (const [row, first, str] of L.rows) [...str].forEach((kind, i) => cells.push({ cell: [row, first + i], kind }));
  const key = (c: Cell) => `${c[0]},${c[1]}`;
  const home = cells.filter((c) => c.kind === 'H');
  const spaces = cells.filter((c) => c.kind === 'N');

  // home island: shuffled terrain; numbers fixed (3 players) or dealt with no 6 next to an 8 (4 players)
  const homeTerrain = rng.shuffle([...L.homeTerrain]);
  const terrainAt = new Map(home.map((c, i) => [key(c.cell), homeTerrain[i]]));
  let numberAt = new Map<string, number>();
  if (L.homeNumbers) numberAt = new Map(Object.entries(L.homeNumbers));
  else {
    const ax = new Map(home.map((c) => [axialKey(...axial(c.cell)), key(c.cell)]));
    for (let attempt = 0; attempt < 500; attempt++) {
      const nums = rng.shuffle([...BASE_NUMBERS]);
      const trial = new Map<string, number>();
      let k = 0;
      for (const c of home) if (terrainAt.get(key(c.cell)) !== 'desert') trial.set(key(c.cell), nums[k++]);
      const hot = (n?: number) => n === 6 || n === 8;
      const ok = home.every((c) => {
        if (!hot(trial.get(key(c.cell)))) return true;
        const [q, r] = axial(c.cell);
        return AXIAL_DIRS.every(([dq, dr]) => !hot(trial.get(ax.get(axialKey(q + dq, r + dr)) ?? '')));
      });
      numberAt = trial;
      if (ok) break;
    }
  }

  // new islands: shuffled land and sea; harbor-facing spaces must be land
  let newTerrain = rng.shuffle([...L.newTerrain]);
  for (let attempt = 0; attempt < 200 && (L.mustBeLand ?? []).some((m) => newTerrain[spaces.findIndex((s) => key(s.cell) === key(m))] === 'sea'); attempt++) newTerrain = rng.shuffle([...L.newTerrain]);
  const newAt = new Map(spaces.map((c, i) => [key(c.cell), newTerrain[i]]));

  const land: SeaHexDef[] = [];
  for (const c of home) land.push({ at: axial(c.cell), terrain: terrainAt.get(key(c.cell))!, number: numberAt.get(key(c.cell)) ?? null, island: 'main' });
  // label each new island by connectivity (they earn no bonus here, but keep islands distinct)
  const newLand = spaces.filter((c) => newAt.get(key(c.cell)) !== 'sea');
  const newKeys = new Set(newLand.map((c) => axialKey(...axial(c.cell))));
  const label = new Map<string, string>();
  let islands = 0;
  for (const c of newLand) {
    const k0 = axialKey(...axial(c.cell));
    if (label.has(k0)) continue;
    const name = `new-${islands++}`;
    const stack = [axial(c.cell)];
    label.set(k0, name);
    while (stack.length) {
      const [q, r] = stack.pop()!;
      for (const [dq, dr] of AXIAL_DIRS) {
        const k = axialKey(q + dq, r + dr);
        if (newKeys.has(k) && !label.has(k)) {
          label.set(k, name);
          stack.push([q + dq, r + dr]);
        }
      }
    }
  }
  for (const c of newLand) land.push({ at: axial(c.cell), terrain: newAt.get(key(c.cell))!, number: null, island: label.get(axialKey(...axial(c.cell)))! });

  const types = rng.shuffle([...HARBOR_TYPES, ...Array<HarborType>(L.harbors.length - 5).fill('any')]);
  const desert = home.find((c) => terrainAt.get(key(c.cell)) === 'desert');
  return {
    id: `greater-catan-${players}`,
    name: 'Greater Catan',
    players,
    vpToWin: 18,
    islandBonusVP: 0,
    setupIslands: 'main',
    land,
    frame: cells.map((c) => axial(c.cell)),
    harbors: L.harbors.map((h, i) => ({ sea: axial(h.sea), land: axial(h.land), type: types[i] })),
    robber: desert ? axial(desert.cell) : axial(L.robber!),
    pirate: axial(L.pirate),
    numberSupply: [...L.supply],
    cities: 8,
    notes: 'Rulebook layout (Treasures, Dragons & Adventurers p. 8-9); terrain shuffled every game.',
  };
}
