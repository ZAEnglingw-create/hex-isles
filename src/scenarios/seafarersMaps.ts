// Seafarers scenario maps, transcribed from the official 2025 Seafarers rulebook (v6.250401).
// Coordinates are axial (q, r) for pointy-top hexes, r = row (-3 top .. 3 bottom).
// Work in progress for Ver8: the rules engine for ships, gold and the pirate comes next.
import type { HarborType, Terrain } from '../engine/types';

export interface SeaHexDef {
  at: [number, number];
  terrain: Terrain;
  number: number | null;
  island: 'main' | string; // 'main' or a small-island label
}

export interface SeafarersMap {
  id: string;
  name: string;
  players: 3 | 4;
  vpToWin: number;
  islandBonusVP: number; // VP for your first settlement on each other island
  setupIslands: 'main' | 'any'; // where starting settlements may go
  land: SeaHexDef[];
  frame: [number, number][]; // all hex positions inside the frame (sea = frame minus land)
  harbors: { sea: [number, number]; land: [number, number]; type: HarborType }[];
  robber: [number, number];
  pirate: [number, number];
  /** The Fog Islands: unexplored spaces and the face-down hexes / number discs that fill them. */
  fog?: { at: [number, number][]; hexes: Terrain[]; numbers: number[] };
  /** Greater Catan: face-down number discs for new land (new land starts without numbers) */
  numberSupply?: number[];
  /** cities per player, when the scenario gives more than 4 */
  cities?: number;
  notes: string;
}

/** Row/column (as read off the rulebook page) to axial: odd rows k -> q offsets. */
const ROW_OFFSET: Record<number, number> = { [-4]: 3, [-3]: 2, [-2]: 2, [-1]: 1, 0: 1, 1: 0, 2: 0, 3: -1, 4: -1 };
export const ax = (row: number, k: number): [number, number] => [k + ROW_OFFSET[row], row];

const L = (row: number, k: number, terrain: Terrain, number: number | null, island = 'main'): SeaHexDef => ({ at: ax(row, k), terrain, number, island });

/** Heading for New Shores, 4 players (rulebook p. 5). */
export const NEW_SHORES_4: SeafarersMap = {
  id: 'new-shores-4',
  name: 'Heading for New Shores',
  players: 4,
  vpToWin: 14,
  islandBonusVP: 2,
  setupIslands: 'main',
  land: [
    // small island: north-west
    L(-3, 1, 'mountains', 8, 'nw'),
    L(-3, 2, 'pasture', 11, 'nw'),
    // small island: east (two gold fields)
    L(-3, 4, 'gold', 4, 'east'),
    L(-2, 4, 'hills', 5, 'east'),
    L(-2, 5, 'mountains', 2, 'east'),
    L(-1, 5, 'forest', 9, 'east'),
    L(0, 5, 'gold', 10, 'east'),
    // small island: south-east
    L(2, 5, 'hills', 3, 'se'),
    L(3, 5, 'fields', 6, 'se'),
    // main island
    L(-1, 1, 'pasture', 5),
    L(-1, 2, 'forest', 6),
    L(-1, 3, 'mountains', 4),
    L(0, 0, 'fields', 12),
    L(0, 1, 'hills', 11),
    L(0, 2, 'fields', 3),
    L(0, 3, 'pasture', 9),
    L(1, 0, 'hills', 6),
    L(1, 1, 'forest', 10),
    L(1, 2, 'desert', null),
    L(1, 3, 'fields', 11),
    L(1, 4, 'forest', 5),
    L(2, 0, 'mountains', 3),
    L(2, 1, 'pasture', 4),
    L(2, 2, 'hills', 9),
    L(2, 3, 'pasture', 8),
    L(3, 1, 'fields', 8),
    L(3, 2, 'forest', 2),
    L(3, 3, 'mountains', 10),
  ],
  frame: [
    ...[1, 2, 3, 4, 5].map((k) => ax(-3, k)),
    ...[0, 1, 2, 3, 4, 5].map((k) => ax(-2, k)),
    ...[0, 1, 2, 3, 4, 5, 6].map((k) => ax(-1, k)),
    ...[-1, 0, 1, 2, 3, 4, 5, 6].map((k) => ax(0, k)),
    ...[0, 1, 2, 3, 4, 5, 6].map((k) => ax(1, k)),
    ...[-1, 0, 1, 2, 3, 4, 5].map((k) => ax(2, k)),
    ...[0, 1, 2, 3, 4, 5].map((k) => ax(3, k)),
    ax(4, 1),
  ],
  harbors: [
    { sea: ax(-1, 0), land: ax(-1, 1), type: 'any' },
    { sea: ax(-2, 2), land: ax(-1, 3), type: 'ore' },
    { sea: ax(0, -1), land: ax(1, 0), type: 'wool' },
    { sea: ax(2, -1), land: ax(1, 0), type: 'brick' },
    { sea: ax(3, 0), land: ax(3, 1), type: 'any' },
    { sea: ax(4, 1), land: ax(3, 2), type: 'lumber' },
    { sea: ax(-1, 4), land: ax(0, 3), type: 'any' },
    { sea: ax(2, 4), land: ax(1, 4), type: 'grain' },
    { sea: ax(3, 4), land: ax(3, 3), type: 'any' },
  ],
  robber: ax(1, 2),
  pirate: ax(0, 6),
  notes:
    'Land tiles, numbers, harbors, robber and pirate as printed (component counts verified against the rulebook table). ' +
    'The exact rim of the sea frame is approximate (a few extra sea hexes at the edges).',
};

/** Heading for New Shores, 3 players (rulebook p. 4). */
export const NEW_SHORES_3: SeafarersMap = {
  id: 'new-shores-3',
  name: 'Heading for New Shores',
  players: 3,
  vpToWin: 14,
  islandBonusVP: 2,
  setupIslands: 'main',
  land: [
    L(-3, 1, 'hills', 12, 'nw'),
    L(-3, 2, 'gold', 5, 'nw'),
    L(-2, 3, 'pasture', 4, 'east'),
    L(-2, 4, 'mountains', 9, 'east'),
    L(-1, 4, 'fields', 3, 'east'),
    L(0, 4, 'gold', 4, 'east'),
    L(2, 4, 'mountains', 8, 'se'),
    L(3, 4, 'hills', 10, 'se'),
    L(-1, 1, 'fields', 4),
    L(-1, 2, 'pasture', 6),
    L(0, 0, 'pasture', 2),
    L(0, 1, 'mountains', 5),
    L(0, 2, 'forest', 10),
    L(1, 0, 'hills', 8),
    L(1, 1, 'pasture', 10),
    L(1, 2, 'pasture', 9),
    L(1, 3, 'forest', 8),
    L(2, 0, 'fields', 11),
    L(2, 1, 'mountains', 3),
    L(2, 2, 'hills', 11),
    L(3, 1, 'fields', 6),
    L(3, 2, 'forest', 5),
  ],
  frame: [
    ...[1, 2, 3, 4].map((k) => ax(-3, k)),
    ...[0, 1, 2, 3, 4].map((k) => ax(-2, k)),
    ...[0, 1, 2, 3, 4, 5].map((k) => ax(-1, k)),
    ...[-1, 0, 1, 2, 3, 4, 5].map((k) => ax(0, k)),
    ...[0, 1, 2, 3, 4, 5].map((k) => ax(1, k)),
    ...[-1, 0, 1, 2, 3, 4, 5].map((k) => ax(2, k)),
    ...[0, 1, 2, 3, 4, 5].map((k) => ax(3, k)),
    ax(4, 1),
  ],
  harbors: [
    { sea: ax(-1, 0), land: ax(-1, 1), type: 'grain' },
    { sea: ax(-1, 3), land: ax(-1, 2), type: 'any' },
    { sea: ax(0, -1), land: ax(1, 0), type: 'ore' },
    { sea: ax(2, -1), land: ax(1, 0), type: 'any' },
    { sea: ax(0, 3), land: ax(1, 3), type: 'wool' },
    { sea: ax(3, 0), land: ax(3, 1), type: 'brick' },
    { sea: ax(4, 1), land: ax(3, 2), type: 'lumber' },
    { sea: ax(3, 3), land: ax(3, 2), type: 'any' },
  ],
  robber: ax(-3, 1),
  pirate: ax(0, 5),
  notes: 'Land, numbers, harbors, robber (on the 12) and pirate as printed; the sea rim is approximate.',
};

/** The Four Islands, 3 players (rulebook p. 6). Home islands = where you start. */
export const FOUR_ISLANDS_3: SeafarersMap = {
  id: 'four-islands-3',
  name: 'The Four Islands',
  players: 3,
  vpToWin: 13,
  islandBonusVP: 2,
  setupIslands: 'any',
  land: [
    L(-3, 3, 'fields', 4, 'ne'),
    L(-3, 4, 'pasture', 3, 'ne'),
    L(-2, 0, 'mountains', 4, 'nw'),
    L(-2, 1, 'forest', 9, 'nw'),
    L(-2, 3, 'fields', 9, 'ne'),
    L(-2, 4, 'hills', 5, 'ne'),
    L(-1, 0, 'pasture', 6, 'nw'),
    L(-1, 1, 'mountains', 10, 'nw'),
    L(-1, 3, 'forest', 8, 'ne'),
    L(-1, 4, 'hills', 11, 'ne'),
    L(1, 0, 'fields', 11, 'sw'),
    L(1, 1, 'mountains', 8, 'sw'),
    L(1, 2, 'forest', 3, 'sw'),
    L(1, 4, 'hills', 10, 'se'),
    L(1, 5, 'hills', 6, 'se'),
    L(2, 0, 'forest', 5, 'sw'),
    L(2, 1, 'pasture', 9, 'sw'),
    L(2, 3, 'mountains', 2, 'se'),
    L(2, 4, 'fields', 5, 'se'),
    L(3, 1, 'pasture', 12, 'sw'),
  ],
  frame: [
    ...[1, 2, 3, 4, 5].map((k) => ax(-3, k)),
    ...[-1, 0, 1, 2, 3, 4, 5].map((k) => ax(-2, k)),
    ...[0, 1, 2, 3, 4, 5].map((k) => ax(-1, k)),
    ...[-1, 0, 1, 2, 3, 4, 5].map((k) => ax(0, k)),
    ...[0, 1, 2, 3, 4, 5].map((k) => ax(1, k)),
    ...[-1, 0, 1, 2, 3, 4, 5].map((k) => ax(2, k)),
    ...[0, 1, 2, 3, 4].map((k) => ax(3, k)),
    ax(4, 2),
  ],
  harbors: [
    { sea: ax(-2, -1), land: ax(-1, 0), type: 'any' },
    { sea: ax(-1, 2), land: ax(-2, 1), type: 'ore' },
    { sea: ax(-3, 5), land: ax(-2, 4), type: 'any' },
    { sea: ax(0, 3), land: ax(-1, 4), type: 'brick' },
    { sea: ax(0, 0), land: ax(1, 0), type: 'lumber' },
    { sea: ax(2, -1), land: ax(1, 0), type: 'any' },
    { sea: ax(1, 3), land: ax(2, 3), type: 'any' },
    { sea: ax(2, 5), land: ax(1, 5), type: 'grain' },
    { sea: ax(3, 2), land: ax(2, 1), type: 'wool' },
  ],
  robber: ax(3, 1),
  pirate: ax(4, 2),
  notes: 'Land, numbers, harbors, robber (on the 12) and pirate as printed; the sea rim is approximate.',
};

/** The Four Islands, 4 players (rulebook p. 7). */
export const FOUR_ISLANDS_4: SeafarersMap = {
  id: 'four-islands-4',
  name: 'The Four Islands',
  players: 4,
  vpToWin: 13,
  islandBonusVP: 2,
  setupIslands: 'any',
  land: [
    L(-3, 1, 'pasture', 8, 'nw'),
    L(-2, 0, 'hills', 10, 'nw'),
    L(-1, 0, 'fields', 5, 'nw'),
    L(-1, 1, 'forest', 3, 'nw'),
    L(-3, 3, 'forest', 9, 'ne'),
    L(-3, 4, 'forest', 11, 'ne'),
    L(-2, 2, 'mountains', 3, 'ne'),
    L(-2, 3, 'fields', 12, 'ne'),
    L(-2, 4, 'pasture', 5, 'ne'),
    L(-1, 3, 'hills', 5, 'ne'),
    L(-1, 4, 'mountains', 10, 'ne'),
    L(0, 2, 'forest', 6, 'ne'),
    L(1, 0, 'hills', 4, 'sw'),
    L(1, 1, 'pasture', 9, 'sw'),
    L(2, 0, 'fields', 6, 'sw'),
    L(2, 1, 'mountains', 4, 'sw'),
    L(2, 2, 'hills', 2, 'sw'),
    L(3, 1, 'pasture', 10, 'sw'),
    L(3, 2, 'fields', 11, 'sw'),
    L(1, 4, 'forest', 9, 'se'),
    L(1, 5, 'pasture', 11, 'se'),
    L(2, 4, 'mountains', 8, 'se'),
    L(3, 4, 'fields', 4, 'se'),
  ],
  frame: [
    ...[1, 2, 3, 4, 5].map((k) => ax(-3, k)),
    ...[-1, 0, 1, 2, 3, 4, 5].map((k) => ax(-2, k)),
    ...[0, 1, 2, 3, 4, 5].map((k) => ax(-1, k)),
    ...[-1, 0, 1, 2, 3, 4, 5].map((k) => ax(0, k)),
    ...[0, 1, 2, 3, 4, 5].map((k) => ax(1, k)),
    ...[-1, 0, 1, 2, 3, 4, 5].map((k) => ax(2, k)),
    ...[0, 1, 2, 3, 4, 5].map((k) => ax(3, k)),
    ax(4, 2),
  ],
  harbors: [
    { sea: ax(-2, -1), land: ax(-2, 0), type: 'grain' },
    { sea: ax(0, 0), land: ax(-1, 0), type: 'any' },
    { sea: ax(-1, 2), land: ax(0, 2), type: 'any' },
    { sea: ax(1, 2), land: ax(2, 1), type: 'any' },
    { sea: ax(2, -1), land: ax(1, 0), type: 'brick' },
    { sea: ax(3, 0), land: ax(3, 1), type: 'wool' },
    { sea: ax(-1, 5), land: ax(-2, 4), type: 'lumber' },
    { sea: ax(0, 4), land: ax(1, 5), type: 'ore' },
    { sea: ax(2, 5), land: ax(1, 5), type: 'any' },
  ],
  robber: ax(-2, 3),
  pirate: ax(4, 2),
  notes: 'Land, numbers, harbors, robber (on the 12) and pirate as printed; the sea rim is approximate.',
};

const rowsOf = (spec: [number, number, number][]) => spec.flatMap(([r, from, to]) => Array.from({ length: to - from + 1 }, (_, i) => ax(r, from + i)));

/**
 * Through the Desert, 3 players (rulebook p. 10). Bonus regions follow the rulebook: the strip
 * beyond the desert and each small island count as unexplored regions. Deserts belong to the
 * main island.
 */
export const THROUGH_DESERT_3: SeafarersMap = {
  id: 'through-desert-3',
  name: 'Through the Desert',
  players: 3,
  vpToWin: 14,
  islandBonusVP: 2,
  setupIslands: 'main',
  land: [
    L(-3, 1, 'gold', 4, 'strip'),
    L(-2, 0, 'forest', 3, 'strip'),
    L(-1, 0, 'fields', 6, 'strip'),
    L(-3, 2, 'desert', null),
    L(-2, 1, 'desert', null),
    L(-1, 1, 'desert', null),
    L(-2, 2, 'forest', 4),
    L(-1, 2, 'hills', 5),
    L(-1, 3, 'pasture', 6),
    L(0, 1, 'mountains', 3),
    L(0, 2, 'forest', 10),
    L(1, 0, 'forest', 11),
    L(1, 1, 'hills', 6),
    L(1, 2, 'fields', 2),
    L(1, 3, 'hills', 9),
    L(2, 0, 'mountains', 10),
    L(2, 1, 'fields', 9),
    L(2, 2, 'forest', 8),
    L(3, 1, 'pasture', 8),
    L(3, 2, 'pasture', 4),
    L(-3, 4, 'mountains', 8, 'ne'),
    L(-2, 4, 'pasture', 12, 'ne'),
    L(0, 4, 'gold', 5, 'e'),
    L(2, 4, 'fields', 9, 'se'),
    L(3, 4, 'mountains', 5, 'se'),
  ],
  frame: rowsOf([
    [-4, 1, 1],
    [-3, 0, 5],
    [-2, 0, 5],
    [-1, 0, 5],
    [0, -1, 5],
    [1, 0, 5],
    [2, -1, 5],
    [3, 0, 5],
    [4, 1, 1],
  ]),
  harbors: [
    { sea: ax(-3, 3), land: ax(-2, 2), type: 'lumber' },
    { sea: ax(0, 0), land: ax(1, 1), type: 'grain' },
    { sea: ax(0, 3), land: ax(1, 3), type: 'any' },
    { sea: ax(2, 3), land: ax(1, 3), type: 'any' },
    { sea: ax(2, -1), land: ax(1, 0), type: 'wool' },
    { sea: ax(3, 0), land: ax(3, 1), type: 'ore' },
    { sea: ax(3, 3), land: ax(3, 2), type: 'any' },
    { sea: ax(4, 1), land: ax(3, 1), type: 'brick' },
  ],
  robber: ax(-2, 1),
  pirate: ax(-4, 1),
  notes: 'Land, numbers, harbors, robber (in the desert) and pirate as printed; the sea rim is approximate.',
};

/** Through the Desert, 4 players (rulebook p. 11). */
export const THROUGH_DESERT_4: SeafarersMap = {
  id: 'through-desert-4',
  name: 'Through the Desert',
  players: 4,
  vpToWin: 14,
  islandBonusVP: 2,
  setupIslands: 'main',
  land: [
    L(-3, 1, 'gold', 10, 'strip'),
    L(-2, 0, 'mountains', 11, 'strip'),
    L(-1, 0, 'fields', 8, 'strip'),
    L(-3, 2, 'desert', null),
    L(-2, 1, 'desert', null),
    L(-1, 1, 'desert', null),
    L(-3, 3, 'forest', 5),
    L(-2, 2, 'hills', 3),
    L(-2, 3, 'pasture', 6),
    L(-1, 2, 'mountains', 8),
    L(-1, 3, 'fields', 10),
    L(-1, 4, 'forest', 4),
    L(0, 1, 'forest', 10),
    L(0, 2, 'hills', 11),
    L(0, 3, 'pasture', 9),
    L(1, 0, 'hills', 12),
    L(1, 1, 'hills', 6),
    L(1, 2, 'fields', 5),
    L(1, 3, 'forest', 8),
    L(2, 0, 'pasture', 3),
    L(2, 1, 'pasture', 11),
    L(2, 2, 'mountains', 4),
    L(3, 2, 'forest', 9),
    L(-3, 5, 'mountains', 9, 'ne'),
    L(-2, 5, 'fields', 4, 'ne'),
    L(-1, 6, 'hills', 2, 'ne'),
    L(1, 5, 'gold', 5, 'e'),
    L(1, 6, 'pasture', 3, 'e'),
    L(3, 4, 'mountains', 6, 'se'),
    L(3, 5, 'fields', 12, 'se'),
  ],
  frame: rowsOf([
    [-4, 1, 1],
    [-3, 0, 6],
    [-2, -1, 6],
    [-1, 0, 6],
    [0, -1, 6],
    [1, 0, 6],
    [2, -1, 6],
    [3, 0, 6],
    [4, 1, 1],
  ]),
  harbors: [
    { sea: ax(-3, 4), land: ax(-3, 3), type: 'brick' },
    { sea: ax(-2, 4), land: ax(-1, 4), type: 'any' },
    { sea: ax(0, 4), land: ax(-1, 4), type: 'any' },
    { sea: ax(0, 0), land: ax(0, 1), type: 'wool' },
    { sea: ax(2, 3), land: ax(1, 3), type: 'any' },
    { sea: ax(2, -1), land: ax(2, 0), type: 'grain' },
    { sea: ax(3, 1), land: ax(2, 0), type: 'ore' },
    { sea: ax(3, 3), land: ax(3, 2), type: 'lumber' },
    { sea: ax(4, 1), land: ax(3, 2), type: 'any' },
  ],
  robber: ax(-2, 1),
  pirate: ax(-4, 1),
  notes: 'Land, numbers, harbors, robber (in the desert) and pirate as printed; the sea rim is approximate.',
};

const many = <T,>(spec: [T, number][]): T[] => spec.flatMap(([t, n]) => Array<T>(n).fill(t));
/** Face-down hexes of The Fog Islands (the same for 3 and 4 players). */
const FOG_HEXES: Terrain[] = many<Terrain>([['sea', 2], ['gold', 2], ['hills', 2], ['forest', 1], ['pasture', 1], ['fields', 2], ['mountains', 2]]);

/**
 * The Fog Islands, 3 players (rulebook p. 8). Two known islands; the fog between them is explored
 * by building roads or ships next to it. Start on one island or both.
 */
export const FOG_ISLANDS_3: SeafarersMap = {
  id: 'fog-islands-3',
  name: 'The Fog Islands',
  players: 3,
  vpToWin: 12,
  islandBonusVP: 0,
  setupIslands: 'any',
  land: [
    L(-3, 4, 'hills', 6, 'ne'),
    L(-3, 5, 'forest', 11, 'ne'),
    L(-2, 4, 'forest', 5, 'ne'),
    L(-2, 5, 'fields', 3, 'ne'),
    L(-1, 5, 'pasture', 8, 'ne'),
    L(-1, 6, 'pasture', 9, 'ne'),
    L(0, 5, 'mountains', 4, 'ne'),
    L(0, 0, 'forest', 6, 'sw'),
    L(0, 1, 'pasture', 5, 'sw'),
    L(1, 1, 'hills', 11, 'sw'),
    L(1, 2, 'forest', 9, 'sw'),
    L(2, 1, 'mountains', 8, 'sw'),
    L(2, 2, 'fields', 10, 'sw'),
    L(3, 2, 'pasture', 12, 'sw'),
  ],
  fog: {
    at: [ax(-3, 1), ax(-3, 2), ax(-2, 0), ax(-2, 1), ax(-2, 2), ax(-1, 3), ax(0, 3), ax(1, 4), ax(2, 4), ax(2, 5), ax(3, 4), ax(3, 5)],
    hexes: FOG_HEXES,
    numbers: many<number>([[3, 2], [4, 1], [5, 1], [6, 1], [8, 1], [9, 1], [10, 1], [11, 1], [12, 1]]),
  },
  frame: rowsOf([
    [-4, 4, 4],
    [-3, 0, 6],
    [-2, -1, 6],
    [-1, -1, 7],
    [0, -1, 6],
    [1, -1, 7],
    [2, -1, 6],
    [3, 0, 6],
  ]),
  harbors: [
    { sea: ax(-4, 4), land: ax(-3, 4), type: 'any' },
    { sea: ax(-3, 6), land: ax(-3, 5), type: 'wool' },
    { sea: ax(-2, 6), land: ax(-1, 6), type: 'grain' },
    { sea: ax(0, 6), land: ax(0, 5), type: 'any' },
    { sea: ax(1, 0), land: ax(0, 0), type: 'ore' },
    { sea: ax(2, 0), land: ax(1, 1), type: 'lumber' },
    { sea: ax(3, 1), land: ax(3, 2), type: 'any' },
    { sea: ax(3, 3), land: ax(2, 2), type: 'brick' },
  ],
  robber: ax(3, 2),
  pirate: ax(3, 6),
  notes: 'Known islands, fog spaces, harbors, robber (on the 12) and pirate as printed; the sea rim is approximate.',
};

/** The Fog Islands, 4 players (rulebook p. 9). */
export const FOG_ISLANDS_4: SeafarersMap = {
  id: 'fog-islands-4',
  name: 'The Fog Islands',
  players: 4,
  vpToWin: 12,
  islandBonusVP: 0,
  setupIslands: 'any',
  land: [
    L(-3, 3, 'hills', 4, 'ne'),
    L(-3, 4, 'fields', 10, 'ne'),
    L(-3, 5, 'mountains', 3, 'ne'),
    L(-2, 3, 'pasture', 9, 'ne'),
    L(-2, 4, 'forest', 6, 'ne'),
    L(-2, 5, 'hills', 12, 'ne'),
    L(-1, 5, 'pasture', 10, 'ne'),
    L(-1, 6, 'mountains', 8, 'ne'),
    L(0, 5, 'fields', 11, 'ne'),
    L(1, 6, 'forest', 5, 'ne'),
    L(0, 0, 'mountains', 3, 'sw'),
    L(1, 0, 'fields', 6, 'sw'),
    L(1, 1, 'forest', 4, 'sw'),
    L(2, 0, 'hills', 9, 'sw'),
    L(2, 1, 'pasture', 8, 'sw'),
    L(3, 1, 'pasture', 2, 'sw'),
    L(3, 2, 'forest', 5, 'sw'),
  ],
  fog: {
    at: [ax(-3, 1), ax(-2, 0), ax(-2, 1), ax(-1, 2), ax(0, 2), ax(0, 3), ax(1, 3), ax(1, 4), ax(2, 3), ax(2, 4), ax(3, 4), ax(3, 5)],
    hexes: FOG_HEXES,
    numbers: many<number>([[3, 1], [4, 1], [5, 1], [6, 1], [8, 1], [9, 1], [10, 1], [11, 2], [12, 1]]),
  },
  frame: rowsOf([
    [-4, 3, 4],
    [-3, 0, 6],
    [-2, -1, 6],
    [-1, -1, 7],
    [0, -1, 6],
    [1, -1, 7],
    [2, -1, 6],
    [3, 0, 6],
    [4, 1, 4],
  ]),
  harbors: [
    { sea: ax(-4, 3), land: ax(-3, 3), type: 'wool' },
    { sea: ax(-4, 4), land: ax(-3, 5), type: 'grain' },
    { sea: ax(-3, 6), land: ax(-3, 5), type: 'any' },
    { sea: ax(-2, 6), land: ax(-1, 6), type: 'brick' },
    { sea: ax(0, 6), land: ax(1, 6), type: 'any' },
    { sea: ax(0, -1), land: ax(0, 0), type: 'lumber' },
    { sea: ax(2, -1), land: ax(1, 0), type: 'ore' },
    { sea: ax(3, 0), land: ax(3, 1), type: 'any' },
    { sea: ax(4, 1), land: ax(3, 1), type: 'any' },
  ],
  robber: ax(-2, 5),
  pirate: ax(4, 4),
  notes: 'Known islands, fog spaces, harbors, robber (on the 12) and pirate as printed; the sea rim is approximate.',
};

export const SEAFARERS_MAPS = { NEW_SHORES_3, NEW_SHORES_4, FOUR_ISLANDS_3, FOUR_ISLANDS_4, THROUGH_DESERT_3, THROUGH_DESERT_4, FOG_ISLANDS_3, FOG_ISLANDS_4 };
