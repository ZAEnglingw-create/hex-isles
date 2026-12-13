// Scenario catalogue. "Classic Isle" follows the official base-game component counts exactly.
// The others are original designs whose numbers were chosen by calculation and then checked
// in bot-vs-bot simulations (see sim/simulate.ts and design notes in the docs).
import { hexesInRadius } from '../engine/board';
import type { HarborType, Terrain } from '../engine/types';
import type { ScenarioDef } from './generator';
import { CLAUDE_ISLE } from './claudeIsle';
import { CLAUDE_ARCHIPELAGO_3, CLAUDE_ARCHIPELAGO_4 } from './claudeArchipelago';
import { greaterCatanMap } from './greaterCatan';
import { FOUR_ISLANDS_3, FOUR_ISLANDS_4, NEW_SHORES_3, NEW_SHORES_4, THROUGH_DESERT_3, THROUGH_DESERT_4, FOG_ISLANDS_3, FOG_ISLANDS_4 } from './seafarersMaps';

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

// Harbor positions from the official fixed map (2025 rulebook): sea hex -> land hex it faces.
const OFFICIAL_HARBOR_SLOTS: { sea: [number, number]; land: [number, number] }[] = [
  { sea: [0, -3], land: [0, -2] },
  { sea: [2, -3], land: [2, -2] },
  { sea: [3, -2], land: [2, -2] },
  { sea: [3, 0], land: [2, 0] },
  { sea: [1, 2], land: [0, 2] },
  { sea: [-1, 3], land: [0, 2] },
  { sea: [-3, 3], land: [-2, 2] },
  { sea: [-3, 1], land: [-2, 1] },
  { sea: [-2, -1], land: [-1, -1] },
];
const BEGINNER_HARBOR_TYPES: HarborType[] = ['any', 'wool', 'any', 'any', 'brick', 'lumber', 'any', 'grain', 'ore'];

// Official fixed beginner map (CATAN 2025 rulebook, "Fixed Setup"), row by row, top to bottom.
const BEGINNER_ROWS: [Terrain, number | null][][] = [
  [['desert', null], ['fields', 8], ['pasture', 11]],
  [['hills', 6], ['pasture', 3], ['forest', 4], ['mountains', 9]],
  [['forest', 10], ['fields', 5], ['hills', 12], ['forest', 11], ['pasture', 5]],
  [['fields', 2], ['hills', 9], ['mountains', 4], ['forest', 8]],
  [['mountains', 6], ['fields', 3], ['pasture', 10]],
];
const BEGINNER_LAYOUT = BEGINNER_ROWS.flatMap((row, i) => {
  const r = i - 2;
  const qStart = Math.max(-2, -r - 2);
  return row.map(([terrain, number], k) => ({ at: [qStart + k, r] as [number, number], terrain, number }));
});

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
    harborSlots: OFFICIAL_HARBOR_SLOTS,
    defaultMode: 'spiral',
    source: 'Official variable setup (5th/6th edition rulebook).',
  },
  {
    id: 'beginner',
    name: 'Beginner Isle',
    description: 'The official fixed starter map from the rulebook: every tile, number and harbor in its printed position. Same board every game.',
    minPlayers: 2,
    maxPlayers: 4,
    vpToWin: 10,
    land: hexesInRadius(2),
    terrainPool: BASE_TERRAIN,
    numberPool: BASE_NUMBERS,
    harborPool: BASE_HARBORS,
    harborSlots: OFFICIAL_HARBOR_SLOTS,
    fixedLayout: BEGINNER_LAYOUT,
    fixedHarborTypes: BEGINNER_HARBOR_TYPES,
    defaultMode: 'spiral',
    source: 'CATAN – The Game rulebook (2025), Fixed Setup, pages 4–5.',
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
    harborSlots: OFFICIAL_HARBOR_SLOTS,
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
    id: 'large',
    name: 'Large Isle',
    description: 'The bigger 30-hex board used by the official 5–6 player extension (rows 3-4-5-6-5-4-3), played here with up to 4 players for a roomier, longer game.',
    minPlayers: 3,
    maxPlayers: 4,
    vpToWin: 12,
    land: rows([3, 4, 5, 6, 5, 4, 3]),
    terrainPool: [
      ...rep<Terrain>('forest', 6),
      ...rep<Terrain>('pasture', 6),
      ...rep<Terrain>('fields', 6),
      ...rep<Terrain>('hills', 5),
      ...rep<Terrain>('mountains', 5),
      ...rep<Terrain>('desert', 2),
    ],
    numberPool: [...BASE_NUMBERS, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12],
    harborPool: ['any', 'any', 'any', 'any', 'any', 'brick', 'lumber', 'wool', 'wool', 'grain', 'ore'],
    defaultMode: 'spiral',
    source: 'Component counts of the 5–6 player extension (from memory, not yet checked against its rulebook).',
  },
  {
    id: 'claude',
    name: "Claude's Isle",
    description: 'An island designed and playtested by AI: picked from 300 generated maps after 5,000+ simulated games for fair turn order and equally strong strategies. Wood-rich, brick-scarce, 10 harbors.',
    minPlayers: 3,
    maxPlayers: 4,
    vpToWin: 10,
    land: CLAUDE_ISLE.land,
    terrainPool: CLAUDE_ISLE.layout.map((l) => l.terrain),
    numberPool: CLAUDE_ISLE.layout.filter((l) => l.number !== null).map((l) => l.number!),
    harborPool: CLAUDE_ISLE.harbors.map((h) => h.type),
    harborSlots: CLAUDE_ISLE.harbors.map((h) => ({ sea: h.sea, land: h.land })),
    fixedLayout: CLAUDE_ISLE.layout,
    fixedHarborTypes: CLAUDE_ISLE.harbors.map((h) => h.type),
    defaultMode: 'balanced',
    source: 'Generated by sim/design-map.ts (candidate 215); see docs/claudes-isle.md.',
  },
  {
    id: 'duel',
    name: 'Duel Isle',
    description: 'A compact 16-hex island for one-on-one games against a single computer player. 9 VP to win.',
    minPlayers: 2,
    maxPlayers: 2,
    vpToWin: 9,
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
    designNotes: 'Equal tile counts per resource (3 each) because there is less trading in a 2-player game. Simulation (400 games) shows 9 VP is fair: first player 51%, second 49%; games last about 25 rounds.',
  },
];

// ---- Seafarers scenarios (fixed maps per player count; generator fields are unused) ----
const seaStub = (vp: number) => ({
  vpToWin: vp,
  land: [] as [number, number][],
  terrainPool: [] as Terrain[],
  numberPool: [] as number[],
  harborPool: [] as HarborType[],
  defaultMode: 'spiral' as const,
  minPlayers: 3,
  maxPlayers: 4,
});

export const SEAFARERS_SCENARIOS: ScenarioDef[] = [
  {
    ...seaStub(14),
    id: 'sf-new-shores',
    name: 'Heading for New Shores',
    description: 'Seafarers: start on the main island, then sail to the small islands (+2 VP for your first settlement on each). Two gold fields. 14 VP.',
    seafarers: { maps: { 3: NEW_SHORES_3, 4: NEW_SHORES_4 } },
    source: 'Seafarers rulebook (2025), pages 4–5.',
  },
  {
    ...seaStub(13),
    id: 'sf-four-islands',
    name: 'The Four Islands',
    description: 'Seafarers: four islands. Start on one or two of them; every other island gives +2 VP for your first settlement there. 13 VP.',
    seafarers: { maps: { 3: FOUR_ISLANDS_3, 4: FOUR_ISLANDS_4 } },
    source: 'Seafarers rulebook (2025), pages 6–7.',
  },
  {
    ...seaStub(18),
    id: 'sf-greater',
    name: 'Greater Catan',
    description: 'Seafarers, from the Treasures, Dragons & Adventurers set: the new islands around the home island have no numbers. Reach new land by road or ship to give it a number; when the supply runs out, numbers migrate from the home island. 8 cities each. 18 VP.',
    seafarers: { generate: greaterCatanMap },
    maxVP: { standard: 20, extended: 22 },
    source: 'Treasures, Dragons & Adventurers rulebook (2021), scenario 3, pages 8–10.',
  },
  {
    ...seaStub(13),
    id: 'sf-claude',
    name: "Claude's Archipelago",
    // every bot game finished up to 20 VP with standard pieces and 24 with extended pieces (sim/vp-test.ts)
    maxVP: { standard: 20, extended: 24 },
    description: 'Seafarers, designed and playtested by AI: identical home islands turned around a fogged lagoon, each rich in different goods. Explore the fog around the desert crater, settle treasure islets (+2 VP per new island). 13 VP.',
    seafarers: { maps: { 3: CLAUDE_ARCHIPELAGO_3, 4: CLAUDE_ARCHIPELAGO_4 } },
    source: "Original design (docs/claudes-archipelago.md): generated with rotational symmetry, chosen from 400 candidates by thousands of bot games.",
  },
  {
    ...seaStub(12),
    id: 'sf-fog',
    name: 'The Fog Islands',
    description: 'Seafarers: two known islands with fog between them. Sail or build next to a fog space to turn it over: land pays you 1 card of its kind. 12 VP.',
    seafarers: { maps: { 3: FOG_ISLANDS_3, 4: FOG_ISLANDS_4 } },
    source: 'Seafarers rulebook (2025), pages 8–9.',
  },
  {
    ...seaStub(14),
    id: 'sf-desert',
    name: 'Through the Desert',
    description: 'Seafarers: a desert splits the big island. Start on the main part; cross the desert by road or sail to the islands. +2 VP for your first settlement in each unexplored region. 14 VP.',
    seafarers: { maps: { 3: THROUGH_DESERT_3, 4: THROUGH_DESERT_4 } },
    source: 'Seafarers rulebook (2025), pages 10–11.',
  },
  {
    ...seaStub(12),
    id: 'sf-new-world',
    name: 'New World',
    description: 'Seafarers: a new random archipelago every game (4–5 islands). +1 VP for your first settlement on each island you did not start on. 12 VP.',
    seafarers: { random: true },
    source: 'Seafarers rulebook (2025), New World variant.',
  },
];

export function getScenario(id: string): ScenarioDef {
  const sf = SEAFARERS_SCENARIOS.find((x) => x.id === id);
  if (sf) return sf;
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown scenario ${id}`);
  return s;
}
