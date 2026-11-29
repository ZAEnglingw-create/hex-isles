// Scenario catalogue. "Classic Isle" follows the official base-game component counts exactly.
// The others are original designs whose numbers were chosen by calculation and then checked
// in bot-vs-bot simulations (see sim/simulate.ts and design notes in the docs).
import { hexesInRadius } from '../engine/board';
import type { HarborType, Terrain } from '../engine/types';
import type { ScenarioDef } from './generator';

const rep = <T,>(v: T, n: number): T[] => Array(n).fill(v);

const BASE_TERRAIN: Terrain[] = [
  ...rep<Terrain>('forest', 4),
  ...rep<Terrain>('pasture', 4),
  ...rep<Terrain>('fields', 4),
  ...rep<Terrain>('hills', 3),
  ...rep<Terrain>('mountains', 3),
  'desert',
];
// Official A..R spiral order of number tokens.
const BASE_NUMBERS = [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11];
const BASE_HARBORS: HarborType[] = ['any', 'any', 'any', 'any', 'brick', 'lumber', 'wool', 'grain', 'ore'];

/** Rows of a hex-shaped area given row widths, centred (pointy-top axial). */
function rows(widths: number[]): [number, number][] {
  const out: [number, number][] = [];
  const mid = Math.floor(widths.length / 2);
  // Choose a common horizontal centre c so every row starts on an integer q.
  const start = (c: number, w: number, r: number) => c - (w - 1) / 2 - r / 2;
  const c = [0, -0.5].find((cc) => widths.every((w, i) => Number.isInteger(start(cc, w, i - mid))));
  if (c === undefined) throw new Error('Row widths cannot be centred');
  widths.forEach((w, i) => {
    const r = i - mid;
    const qStart = start(c, w, r);
    for (let k = 0; k < w; k++) out.push([qStart + k, r]);
  });
  return out;
}

export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'classic',
    name: 'Classic Isle',
    description: 'The standard 19-hex island with the official tile, token and harbor counts. Same board for 3 and 4 players.',
    minPlayers: 2,
    maxPlayers: 4,
    vpToWin: 10,
    land: hexesInRadius(2),
    terrainPool: BASE_TERRAIN,
    numberPool: BASE_NUMBERS,
    harborPool: BASE_HARBORS,
    defaultMode: 'spiral',
  },
  {
    id: 'balanced',
    name: 'Balanced Isle',
    description: 'Official components, but terrain and numbers are arranged by an optimiser that evens out resource income and removes over-powered spots.',
    minPlayers: 2,
    maxPlayers: 4,
    vpToWin: 10,
    land: hexesInRadius(2),
    terrainPool: BASE_TERRAIN,
    numberPool: BASE_NUMBERS,
    harborPool: BASE_HARBORS,
    defaultMode: 'balanced',
    designNotes: 'Score = adjacent-6/8 (forbidden) + same numbers touching + same terrain clumps + uneven pips per resource + spots above 12 pips + spread of the top 8 spots. 300 random layouts + 3000 hill-climbing swaps.',
  },
  {
    id: 'grand',
    name: 'Grand Isle',
    description: 'A wider 24-hex island (rows 4-5-6-5-4) with more room to expand. Designed for 4 players; 11 VP to win.',
    minPlayers: 3,
    maxPlayers: 4,
    vpToWin: 11,
    land: rows([4, 5, 6, 5, 4]),
    terrainPool: [
      ...rep<Terrain>('forest', 5),
      ...rep<Terrain>('pasture', 5),
      ...rep<Terrain>('fields', 5),
      ...rep<Terrain>('hills', 4),
      ...rep<Terrain>('mountains', 4),
      'desert',
    ],
    numberPool: [2, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 12, 3],
    harborPool: ['any', 'any', 'any', 'any', 'any', 'brick', 'lumber', 'wool', 'grain', 'ore'],
    defaultMode: 'balanced',
    designNotes: '23 number tokens keep the official average of ~3.2 pips per tile. Only four red numbers so the extra land does not inflate income; 11 VP compensates for the extra space.',
  },
  {
    id: 'duel',
    name: 'Duel Isle',
    description: 'A compact 16-hex island for one-on-one games against a single computer player. 10 VP to win.',
    minPlayers: 2,
    maxPlayers: 2,
    vpToWin: 10,
    land: hexesInRadius(2).filter(([q, r]) => !((q === 2 && r === 0) || (q === -2 && r === 2) || (q === 0 && r === -2))),
    terrainPool: [
      ...rep<Terrain>('forest', 3),
      ...rep<Terrain>('pasture', 3),
      ...rep<Terrain>('fields', 3),
      ...rep<Terrain>('hills', 3),
      ...rep<Terrain>('mountains', 3),
      'desert',
    ],
    numberPool: [2, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11],
    harborPool: ['any', 'any', 'any', 'brick', 'lumber', 'wool', 'grain', 'ore'],
    defaultMode: 'balanced',
    designNotes: 'Equal tile counts per resource (3 each) because there is less trading in a 2-player game. Simulated at 9 VP the first player won 57% of games; at 10 VP this drops to 54% (400 games).',
  },
];

export function getScenario(id: string): ScenarioDef {
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown scenario ${id}`);
  return s;
}
