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
  notes: string;
}

/** Row/column (as read off the rulebook page) to axial: odd rows k -> q offsets. */
const ROW_OFFSET: Record<number, number> = { [-3]: 2, [-2]: 2, [-1]: 1, 0: 1, 1: 0, 2: 0, 3: -1, 4: -1 };
const ax = (row: number, k: number): [number, number] => [k + ROW_OFFSET[row], row];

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
