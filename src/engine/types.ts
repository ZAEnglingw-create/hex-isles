// Core data types for the Hex Isles rules engine.
// The engine is pure: (board, state, action) -> new state. Board is static per game.

export const RESOURCES = ['brick', 'lumber', 'wool', 'grain', 'ore'] as const;
export type Resource = (typeof RESOURCES)[number];
export type ResourceCounts = Record<Resource, number>;

export type Terrain =
  | 'hills' // brick
  | 'forest' // lumber
  | 'pasture' // wool
  | 'fields' // grain
  | 'mountains' // ore
  | 'desert'
  | 'gold' // Seafarers: resource of choice
  | 'sea'
  | 'fog'; // Seafarers (The Fog Islands): unexplored, turned over when a road or ship reaches it

export const TERRAIN_RESOURCE: Partial<Record<Terrain, Resource>> = {
  hills: 'brick',
  forest: 'lumber',
  pasture: 'wool',
  fields: 'grain',
  mountains: 'ore',
};

export type HarborType = Resource | 'any'; // 'any' = 3:1 generic

export interface Hex {
  id: number;
  q: number; // axial coords (pointy-top)
  r: number;
  x: number; // pixel centre (unit size)
  y: number;
  terrain: Terrain;
  number: number | null;
  vertices: number[]; // 6 corner vertex ids, clockwise from top
  edges: number[]; // 6 edge ids
  neighbors: number[]; // adjacent hex ids (existing on map)
  island: number; // island id for land hexes (-1 for sea)
}

export interface Vertex {
  id: number;
  x: number;
  y: number;
  hexes: number[]; // adjacent hex ids (1..3)
  edges: number[]; // adjacent edge ids
  neighbors: number[]; // adjacent vertex ids
  harbor: HarborType | null;
  land: boolean; // touches at least one land hex => buildable
  coastal: boolean; // touches land and sea
}

export interface Edge {
  id: number;
  v: [number, number];
  hexes: number[]; // 1..2 adjacent hexes
  x: number; // midpoint
  y: number;
  angle: number; // degrees, for drawing
  land: boolean; // roads allowed (touches a land hex)
  sea: boolean; // ships allowed (touches a sea hex) — Seafarers
}

export interface HarborDef {
  hex: number; // sea hex the harbor sits on
  edge: number; // land-facing edge
  type: HarborType;
}

/** Seafarers settings for a board. Absent on base-game boards (all Seafarers rules off). */
export interface SeafarersRules {
  islandBonusVP: number; // VP for your first settlement on each island that is not one of your home islands
  setupIslands: number[] | null; // island ids where starting settlements may go (null = anywhere)
  pirateStart: number; // sea hex id
}

export interface Board {
  hexes: Hex[];
  vertices: Vertex[];
  edges: Edge[];
  harbors: HarborDef[];
  robberStart: number;
  scenarioId: string;
  scenarioName: string;
  /** The Fog Islands: face-down hexes and number discs that fill the fog spaces as they are explored. */
  fogStack?: { hexes: Terrain[]; numbers: number[] };
  /** Greater Catan: number discs for land reached later (face down); new land starts without numbers. */
  numberSupply?: number[];
  /** Greater Catan: the island(s) whose numbers may migrate once the supply is used up. */
  homeIslands?: number[];
  /** pieces per player when the scenario differs from the standard 15 / 5 / 4 */
  pieces?: { roads?: number; settlements?: number; cities?: number };
  vpToWin: number;
  seafarers?: SeafarersRules;
}

export type DevCardType = 'knight' | 'victoryPoint' | 'roadBuilding' | 'yearOfPlenty' | 'monopoly';

export interface DevCard {
  type: DevCardType;
  boughtTurn: number;
}

export type AILevel = 'easy' | 'medium' | 'hard';
export type Personality = 'balanced' | 'builder' | 'explorer' | 'merchant';
/** How strongly a computer player pursues one part of the game. */
export type SkillTier = 'basic' | 'medium' | 'aggressive';
export interface BotSkills {
  expansion: SkillTier; // settlements, roads, ships, racing for spots
  trading: SkillTier; // offers, hard bargains, harbors
  building: SkillTier; // cities and development cards
}

export interface PlayerConfig {
  name: string;
  color: string;
  avatar?: string; // comic character id (UI only)
  isAI: boolean;
  level?: AILevel;
  personality?: Personality; // older saves; replaced by skills
  skills?: BotSkills;
}

export interface Player extends PlayerConfig {
  id: number;
  resources: ResourceCounts;
  devCards: DevCard[];
  knightsPlayed: number;
  roadsLeft: number;
  settlementsLeft: number;
  citiesLeft: number;
  shipsLeft?: number; // Seafarers
  playedDevThisTurn: boolean;
  longestRoad: number; // current computed length
}

export interface Building {
  owner: number;
  type: 'settlement' | 'city';
}

export type Phase =
  | 'setupSettlement'
  | 'setupRoad'
  | 'roll'
  | 'discard'
  | 'robber'
  | 'steal'
  | 'main'
  | 'roadBuilding'
  | 'gold' // Seafarers: players choose resources from gold fields
  | 'gameOver';

/** Public estimate of each player's hand, maintained from public events only (card counting). */
export type HandEstimate = Record<Resource, number>;

export interface LogEntry {
  turn: number;
  player: number | null;
  text: string;
  kind?: 'roll' | 'build' | 'trade' | 'dev' | 'robber' | 'system' | 'win';
}

/** Transient event list for UI animations (cleared at each action). */
export type GameEvent =
  | { type: 'produce'; player: number; resource: Resource; amount: number; hex: number }
  | { type: 'roll'; dice: [number, number] }
  | { type: 'build'; what: 'road' | 'settlement' | 'city' | 'ship'; player: number; at: number }
  | { type: 'shipMoved'; player: number; from: number; to: number }
  | { type: 'islandBonus'; player: number; vp: number }
  | { type: 'discover'; player: number; hex: number; terrain: Terrain; number: number | null }
  | { type: 'numberPlaced'; player: number; hex: number; number: number; from: number | null }
  | { type: 'robber'; hex: number }
  | { type: 'pirate'; hex: number }
  | { type: 'steal'; thief: number; victim: number; resource: Resource | null }
  | { type: 'devBought'; player: number }
  | { type: 'devPlayed'; player: number; card: DevCardType }
  | { type: 'trade'; a: number; b: number | 'bank' }
  | { type: 'award'; what: 'longestRoad' | 'largestArmy'; player: number | null }
  | { type: 'discard'; player: number; count: number }
  | { type: 'win'; player: number };

/** Per-game statistics (dice, robber, production). Saved with the game. */
export interface GameStats {
  rolls: number[]; // index = dice sum (2..12)
  rollsBy: number[][]; // [player][sum]
  produced: number[]; // cards received from production, per player
  blocked: number[]; // cards a player did not receive because the robber sat on the hex
  robberMoves: { by: number; hex: number; turn: number; knight: boolean }[];
  pirateMoves?: { by: number; hex: number; turn: number; knight: boolean }[];
  steals: number[][]; // [thief][victim]
  discarded: number[]; // cards lost to 7s
  /** which dice engine threw each roll (see src/engine/dice.ts) */
  diceEngines?: { seeded: number; true: number };
}

export interface GameState {
  players: Player[];
  buildings: Record<number, Building>; // vertex id -> building
  roads: Record<number, number>; // edge id -> owner
  robberHex: number;
  bank: ResourceCounts;
  devDeck: DevCardType[];
  current: number;
  phase: Phase;
  setupOrder: number[]; // queue of player ids still to place in setup
  setupLastSettlement: number | null; // vertex of the settlement just placed (for the road)
  dice: [number, number] | null;
  hasRolled: boolean;
  turn: number; // increments each player turn (setup = 0)
  longestRoadOwner: number | null;
  largestArmyOwner: number | null;
  pendingDiscards: Record<number, number>; // player -> count to discard
  roadBuildingLeft: number;
  phaseAfterRobber: Phase; // 'roll' if knight played before rolling, else 'main'
  stealCandidates: number[];
  winner: number | null;
  rng: number; // RNG state (mulberry32)
  log: LogEntry[];
  events: GameEvent[];
  estimates: HandEstimate[]; // public card-counting estimate per player
  vpToWin: number;
  tradesThisTurn: number;
  stats?: GameStats;
  // ---- Seafarers ----
  ships?: Record<number, number>; // edge id -> owner
  pirateHex?: number | null;
  pendingGold?: Record<number, number>; // player -> number of free resources to choose
  phaseAfterGold?: Phase;
  /** The Fog Islands: the shuffled face-down stacks and what has been turned over (hex id -> tile). */
  fog?: { hexes: Terrain[]; numbers: number[]; revealed: Record<number, { terrain: Terrain; number: number | null }> };
  /** Greater Catan: the face-down number supply and every hex whose number changed (hex id -> number) */
  migration?: { supply: number[]; numbers: Record<number, number | null> };
  shipMovedThisTurn?: boolean;
  shipsBuiltThisTurn?: number[]; // edges of ships built this turn (cannot move them)
  homeIslands?: number[][]; // per player: islands of their starting settlements
  bonusIslands?: number[][]; // per player: islands that already earned the bonus
  specialVP?: number[]; // per player: island bonus points
  gameId?: string; // unique id set by the app (used to record each finished game once)
  robberByKnight?: boolean;
}

export type Action =
  | { type: 'placeSettlement'; vertex: number }
  | { type: 'placeRoad'; edge: number; ship?: boolean }
  | { type: 'buildRoad'; edge: number }
  | { type: 'buildSettlement'; vertex: number }
  | { type: 'buildCity'; vertex: number }
  | { type: 'buyDev' }
  | { type: 'roll'; forced?: [number, number]; engine?: 'seeded' | 'true' }
  | { type: 'discard'; player: number; cards: Partial<ResourceCounts> }
  | { type: 'moveRobber'; hex: number }
  | { type: 'steal'; victim: number }
  | { type: 'playKnight' }
  | { type: 'playRoadBuilding' }
  | { type: 'playYearOfPlenty'; resources: [Resource, Resource] }
  | { type: 'playMonopoly'; resource: Resource }
  | { type: 'bankTrade'; give: Resource; get: Resource; count?: number }
  | { type: 'playerTrade'; partner: number; give: Partial<ResourceCounts>; get: Partial<ResourceCounts> }
  | { type: 'endRoadBuilding' }
  | { type: 'buildShip'; edge: number }
  | { type: 'moveShip'; from: number; to: number }
  | { type: 'movePirate'; hex: number }
  | { type: 'chooseGold'; player: number; cards: Partial<ResourceCounts> }
  | { type: 'endTurn' };

export const COSTS: Record<'road' | 'settlement' | 'city' | 'dev' | 'ship', Partial<ResourceCounts>> = {
  road: { brick: 1, lumber: 1 },
  ship: { lumber: 1, wool: 1 },
  settlement: { brick: 1, lumber: 1, wool: 1, grain: 1 },
  city: { grain: 2, ore: 3 },
  dev: { ore: 1, wool: 1, grain: 1 },
};

export const PIPS: Record<number, number> = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

export function emptyCounts(): ResourceCounts {
  return { brick: 0, lumber: 0, wool: 0, grain: 0, ore: 0 };
}

export function totalCards(c: Partial<ResourceCounts>): number {
  let t = 0;
  for (const r of RESOURCES) t += c[r] ?? 0;
  return t;
}
