// Heuristic computer player. Works only from information a human in the same seat could see:
// its own hand, the public board, and public card-count estimates (state.estimates) for opponents.
import {
  canAfford,
  handSize,
  legalCities,
  legalRoads,
  legalRobberHexes,
  legalSettlements,
  legalSetupRoads,
  legalSetupSettlements,
  legalSetupShips,
  legalShips,
  legalPirateHexes,
  longestRoadLength,
  shipOwnersOnHex,
  vertexIsland,
  playableDevCards,
  publicVP,
  totalVP,
  tradeRatios,
} from '../engine/rules';
import { Rng } from '../engine/rng';
import {
  COSTS,
  PIPS,
  RESOURCES,
  TERRAIN_RESOURCE,
  emptyCounts,
  totalCards,
  type Action,
  type AILevel,
  type Board,
  type GameState,
  type Personality,
  type BotSkills,
  type SkillTier,
  type Resource,
  type ResourceCounts,
} from '../engine/types';

export type BotMove =
  | { kind: 'action'; action: Action }
  | { kind: 'offer'; give: Partial<ResourceCounts>; get: Partial<ResourceCounts>; to: number[] };

export interface BotMemory {
  turn: number;
  offers: number;
  rejected: string[];
  rng: Rng;
}

export function newMemory(seed: number): BotMemory {
  return { turn: -1, offers: 0, rejected: [], rng: new Rng(seed) };
}

interface Profile {
  noise: number; // random jitter on scores
  cardCounting: boolean;
  leaderAware: number; // how much it targets / refuses the leader
  tradeMargin: number; // value it needs to gain to accept a trade
  maxOffers: number;
  blocking: boolean; // values spots opponents want
  /** Random jitter per part of the game: Basic skills play that part sloppily, Aggressive precisely. */
  noiseBy?: { expansion: number; building: number };
  lookAhead?: boolean; // setup foresight for the first settlement
}

const PROFILES: Record<AILevel, Profile> = {
  easy: { noise: 0.45, cardCounting: false, leaderAware: 0, tradeMargin: -0.25, maxOffers: 1, blocking: false },
  medium: { noise: 0.08, cardCounting: true, leaderAware: 0.6, tradeMargin: 0.05, maxOffers: 2, blocking: false },
  hard: { noise: 0, cardCounting: true, leaderAware: 1, tradeMargin: 0.15, maxOffers: 3, blocking: true },
};


interface Style {
  res: ResourceCounts; // resource preference
  city: number;
  settlement: number;
  dev: number;
  road: number;
  harbor: number;
}


/** The three skill settings of each personality (older saves and the simulator use these). */
export const PERSONALITY_SKILLS: Record<Personality, BotSkills> = {
  balanced: { expansion: 'medium', trading: 'medium', building: 'medium' },
  builder: { expansion: 'basic', trading: 'medium', building: 'aggressive' },
  explorer: { expansion: 'aggressive', trading: 'medium', building: 'basic' },
  merchant: { expansion: 'medium', trading: 'aggressive', building: 'medium' },
};

export function skillsOf(p: { skills?: BotSkills; personality?: Personality }): BotSkills {
  return p.skills ?? PERSONALITY_SKILLS[p.personality ?? 'balanced'];
}

const T3 = (t: SkillTier, basic: number, medium: number, aggressive: number) => (t === 'basic' ? basic : t === 'aggressive' ? aggressive : medium);

/** Level (Easy/Medium/Hard: overall cleverness) plus the three skills give the bot's weights. */
function profileAndStyle(level: AILevel, sk: BotSkills): { prof: Profile; style: Style } {
  const base = PROFILES[level];
  const prof: Profile = {
    ...base,
    // Aggressive expansion races opponents for the spots they want
    blocking: base.blocking || sk.expansion === 'aggressive',
    // Trading: how many offers per turn and how good a deal it insists on
    maxOffers: Math.max(0, base.maxOffers + T3(sk.trading, -2, 0, 2)),
    tradeMargin: base.tradeMargin + T3(sk.trading, -0.2, 0, 0.03),
    noiseBy: {
      expansion: T3(sk.expansion, base.noise + 0.3, base.noise, base.noise * 0.4),
      building: T3(sk.building, base.noise + 0.3, base.noise, base.noise * 0.4),
    },
    lookAhead: sk.expansion === 'aggressive' || (sk.expansion === 'medium' && level !== 'easy'),
  };
  const ex = T3(sk.expansion, 0.9, 1, 1.15);
  const bu = T3(sk.building, 0.9, 1, 1.15);
  const style: Style = {
    res: { brick: ex, lumber: ex, wool: 0.9, grain: 1.05 * bu, ore: bu },
    settlement: T3(sk.expansion, 0.8, 1, 1.08),
    road: T3(sk.expansion, 0.75, 1, 1),
    city: T3(sk.building, 0.8, 1, 1.3),
    dev: T3(sk.building, 0.8, 1, 1.3),
    harbor: T3(sk.trading, 0.7, 1, 1.8),
  };
  return { prof, style };
}

interface Ctx {
  board: Board;
  state: GameState;
  pid: number;
  prof: Profile;
  style: Style;
  rng: Rng;
  income: ResourceCounts; // expected cards per roll
  boardPips: ResourceCounts; // total pips on the board per resource (scarcity)
  progress: number; // 0..1 how close the game is to ending
  oppPaths?: Map<number, PathInfo>;
}

function makeCtx(board: Board, state: GameState, pid: number, rng: Rng): Ctx {
  const p = state.players[pid];
  const { prof, style } = profileAndStyle(p.level ?? 'medium', skillsOf(p));
  const boardPips = emptyCounts();
  for (const h of board.hexes) {
    const r = TERRAIN_RESOURCE[h.terrain];
    if (r && h.number) boardPips[r] += PIPS[h.number];
  }
  const maxVP = Math.max(...state.players.map((pl) => publicVP(state, pl.id)));
  return { board, state, pid, prof, style, rng, income: incomeOf(board, state, pid), boardPips, progress: Math.min(1, maxVP / state.vpToWin) };
}

export function incomeOf(board: Board, state: GameState, pid: number): ResourceCounts {
  const inc = emptyCounts();
  for (const [v, b] of Object.entries(state.buildings)) {
    if (b.owner !== pid) continue;
    for (const h of board.vertices[Number(v)].hexes) {
      const hex = board.hexes[h];
      if (!hex.number || h === state.robberHex) continue;
      const amount = (PIPS[hex.number] / 36) * (b.type === 'city' ? 2 : 1);
      if (hex.terrain === 'gold') {
        for (const r of RESOURCES) inc[r] += amount / 5; // resource of choice
        continue;
      }
      const r = TERRAIN_RESOURCE[hex.terrain];
      if (!r) continue;
      inc[r] += amount;
    }
  }
  return inc;
}

const jitter = (c: Ctx, part?: 'expansion' | 'building') => {
  const n = part ? c.prof.noiseBy?.[part] ?? c.prof.noise : c.prof.noise;
  return n ? 1 + (c.rng.next() * 2 - 1) * n : 1;
};
const GOAL_PART: Record<string, 'expansion' | 'building'> = { settlement: 'expansion', road: 'expansion', explore: 'expansion', city: 'building', dev: 'building' };

/** How much this bot wants one more card of each resource right now. */
function resourceValues(c: Ctx, need?: Partial<ResourceCounts>): ResourceCounts {
  const me = c.state.players[c.pid];
  const out = emptyCounts();
  const avgBoard = RESOURCES.reduce((s, r) => s + c.boardPips[r], 0) / 5;
  for (const r of RESOURCES) {
    const scarcity = 0.75 + 0.25 * (avgBoard / Math.max(4, c.boardPips[r]));
    const own = 0.55 / (0.35 + c.income[r] * 9); // rarer for me => more valuable
    let v = (0.6 + own) * scarcity * c.style.res[r];
    const n = need?.[r] ?? 0;
    if (n > me.resources[r]) v += 0.9; // directly completes the current goal
    else if (me.resources[r] > (n || 0) + 2) v *= 0.7; // already plenty
    out[r] = v;
  }
  return out;
}

/** Value of a building spot in "victory-point equivalents". */
/** Expected pips of a disc that unnumbered land will get (Greater Catan: 3, 4, 5, 9, 10, 11 average about 3). */
const UNNUMBERED_PIPS = Number(process.env.GC_PIPS ?? 3);

function spotValue(c: Ctx, v: number, pid = c.pid, forSetup = false): number {
  const { board } = c;
  const vert = board.vertices[v];
  const inc = pid === c.pid ? c.income : incomeOf(board, c.state, pid);
  let pipsVal = 0;
  const seen = new Set<Resource>();
  for (const h of vert.hexes) {
    const hex = board.hexes[h];
    if (hex.terrain === 'gold' && hex.number) {
      // gold pays any resource: worth a little more than the best single resource
      const robbedG = h === c.state.robberHex && !forSetup ? 0.4 : 1;
      pipsVal += PIPS[hex.number] * 1.35 * robbedG;
      continue;
    }
    const r = TERRAIN_RESOURCE[hex.terrain];
    // Greater Catan: land without a number yet gets one when a road or ship reaches it
    const pips = hex.number ? PIPS[hex.number] : c.state.migration && !forSetup ? UNNUMBERED_PIPS : 0;
    if (!r || !pips) continue;
    const robbed = h === c.state.robberHex && !forSetup ? 0.4 : 1;
    const need = 1 + 0.6 / (0.3 + inc[r] * 10); // new resource types are worth more
    const scarcity = 0.85 + (0.3 * 12) / Math.max(6, c.boardPips[r]);
    pipsVal += pips * c.style.res[r] * need * scarcity * robbed;
    seen.add(r);
  }
  let harbor = 0;
  if (vert.harbor) {
    if (vert.harbor === 'any') harbor = 0.35;
    else {
      const r = vert.harbor;
      let pipsOfR = inc[r] * 36;
      for (const h of vert.hexes) if (TERRAIN_RESOURCE[board.hexes[h].terrain] === r && board.hexes[h].number) pipsOfR += PIPS[board.hexes[h].number!];
      harbor = Math.min(0.9, pipsOfR * 0.06);
    }
    harbor *= c.style.harbor;
  }
  const lateFactor = 1 - 0.55 * c.progress;
  // a starting settlement never earns the island bonus (its island becomes a home island)
  return (pipsVal * 0.085 + seen.size * 0.08) * lateFactor + harbor * lateFactor + (forSetup ? 0 : islandBonus(c, v, pid));
}

/** Seafarers: VP a settlement at `v` would earn as the first one on a new island. */
function islandBonus(c: Ctx, v: number, pid = c.pid): number {
  const sf = c.board.seafarers;
  if (!sf || !sf.islandBonusVP) return 0;
  const isl = vertexIsland(c.board, v);
  const home = c.state.homeIslands?.[pid] ?? [];
  const done = c.state.bonusIslands?.[pid] ?? [];
  if (home.length === 0 || home.includes(isl) || done.includes(isl)) return 0;
  return sf.islandBonusVP;
}

// ------------------------------------------------------------------------------------------------
// Route search (0-1 BFS): fewest new roads/ships from my network to every vertex. In Seafarers a
// route can switch between roads and ships only at one of my buildings, and avoids the pirate.
// ------------------------------------------------------------------------------------------------
interface PathInfo {
  dist: Map<number, number>;
  firstEdge: Map<number, number>;
  firstShip: Map<number, boolean>; // is the first new piece a ship?
  ships: Map<number, number>; // new ships on the best route
}

function roadPaths(board: Board, state: GameState, pid: number, maxDist = 4): PathInfo {
  const sea = !!board.seafarers;
  const dist = new Map<number, number>();
  const firstEdge = new Map<number, number>();
  const firstShip = new Map<number, boolean>();
  const ships = new Map<number, number>();
  // search state = vertex * 2 + mode (0 road, 1 ship)
  const sd = new Map<number, number>();
  const sFirst = new Map<number, number>();
  const sFirstShip = new Map<number, boolean>();
  const sShips = new Map<number, number>();
  const deque: number[] = [];
  const oppAt = (v: number) => {
    const b = state.buildings[v];
    return !!b && b.owner !== pid;
  };
  const ownAt = (v: number) => state.buildings[v]?.owner === pid;
  const pirate = sea && state.pirateHex !== null && state.pirateHex !== undefined ? new Set(board.hexes[state.pirateHex].edges) : new Set<number>();
  const record = (v: number, key: number) => {
    const d = sd.get(key)!;
    if (d < (dist.get(v) ?? Infinity) || (d === dist.get(v) && (sShips.get(key) ?? 0) < (ships.get(v) ?? Infinity))) {
      dist.set(v, d);
      const fe = sFirst.get(key);
      if (fe !== undefined) {
        firstEdge.set(v, fe);
        firstShip.set(v, sFirstShip.get(key)!);
      }
      ships.set(v, sShips.get(key) ?? 0);
    }
  };
  for (const v of board.vertices) {
    const own = ownAt(v.id);
    const viaRoad = own || (!oppAt(v.id) && v.edges.some((e) => state.roads[e] === pid));
    const viaShip = sea && (own || (!oppAt(v.id) && v.edges.some((e) => state.ships?.[e] === pid)));
    if (viaRoad) {
      sd.set(v.id * 2, 0);
      deque.push(v.id * 2);
    }
    if (viaShip) {
      sd.set(v.id * 2 + 1, 0);
      deque.push(v.id * 2 + 1);
    }
  }
  while (deque.length) {
    const key = deque.shift()!;
    const u = key >> 1;
    const mode = key & 1;
    const du = sd.get(key)!;
    record(u, key);
    if (du >= maxDist) continue;
    if (oppAt(u) && du > 0) continue;
    for (const e of board.vertices[u].edges) {
      const edge = board.edges[e];
      let w: number;
      if (mode === 0) {
        if (!edge.land) continue;
        const owner = state.roads[e];
        if ((owner !== undefined && owner !== pid) || state.ships?.[e] !== undefined) continue;
        w = owner === pid ? 0 : 1;
      } else {
        if (!edge.sea) continue;
        const owner = state.ships?.[e];
        if ((owner !== undefined && owner !== pid) || state.roads[e] !== undefined) continue;
        if (owner === undefined && pirate.has(e)) continue;
        w = owner === pid ? 0 : 1;
      }
      const v = edge.v[0] === u ? edge.v[1] : edge.v[0];
      const nd = du + w;
      // at one of my buildings a route may continue in the other mode
      const modes = sea && ownAt(v) ? [mode, 1 - mode] : [mode];
      for (const m of modes) {
        const nk = v * 2 + m;
        if (nd < (sd.get(nk) ?? Infinity)) {
          sd.set(nk, nd);
          const fe = w === 1 && du === 0 ? e : sFirst.get(key);
          if (fe !== undefined) {
            sFirst.set(nk, fe);
            sFirstShip.set(nk, w === 1 && du === 0 ? mode === 1 : sFirstShip.get(key)!);
          }
          sShips.set(nk, (sShips.get(key) ?? 0) + (w === 1 && mode === 1 ? 1 : 0));
          if (w === 0) deque.unshift(nk);
          else deque.push(nk);
        }
      }
    }
  }
  return { dist, firstEdge, firstShip, ships };
}

function distanceOk(board: Board, state: GameState, v: number): boolean {
  if (state.buildings[v]) return false;
  return board.vertices[v].land && board.vertices[v].neighbors.every((n) => !state.buildings[n]);
}

// ------------------------------------------------------------------------------------------------
// Goals
// ------------------------------------------------------------------------------------------------
interface Goal {
  kind: 'city' | 'settlement' | 'road' | 'dev' | 'explore';
  target?: number; // vertex for city/settlement/explore (a corner touching fog); edge for road
  cost: Partial<ResourceCounts>;
  value: number;
  utility: number;
  label: string;
}

function addCost(a: Partial<ResourceCounts>, b: Partial<ResourceCounts>, times = 1): Partial<ResourceCounts> {
  const out: Partial<ResourceCounts> = { ...a };
  for (const r of RESOURCES) if (b[r]) out[r] = (out[r] ?? 0) + b[r]! * times;
  return out;
}

/** Estimated turns until the bot can pay `cost`, allowing bank trades of surplus. */
function turnsToAfford(c: Ctx, cost: Partial<ResourceCounts>): number {
  const me = c.state.players[c.pid];
  const ratios = tradeRatios(c.board, c.state, c.pid);
  let deficit = 0;
  let tradeable = 0;
  for (const r of RESOURCES) {
    const d = (cost[r] ?? 0) - me.resources[r];
    if (d > 0) deficit += d;
    else tradeable += Math.floor(-d / ratios[r]);
  }
  if (deficit <= tradeable) return 0;
  deficit -= tradeable;
  const rolls = c.state.players.length; // rolls per round
  let worst = 0;
  for (const r of RESOURCES) {
    const d = (cost[r] ?? 0) - me.resources[r];
    if (d > 0) worst = Math.max(worst, d / Math.max(0.04, c.income[r] * rolls));
  }
  const totalIncome = RESOURCES.reduce((s, r) => s + c.income[r], 0) * rolls;
  const viaTrade = (deficit * 3.5) / Math.max(0.2, totalIncome);
  return Math.min(worst, viaTrade, 12);
}

function opponentsWant(c: Ctx, v: number): number {
  if (!c.prof.blocking) return 0;
  let best = 0;
  for (const p of c.state.players) {
    if (p.id === c.pid) continue;
    c.oppPaths ??= new Map();
    let paths = c.oppPaths.get(p.id);
    if (!paths) {
      paths = roadPaths(c.board, c.state, p.id, 2);
      c.oppPaths.set(p.id, paths);
    }
    const d = paths.dist.get(v);
    if (d !== undefined && d <= 2) best = Math.max(best, spotValue(c, v, p.id) * (d <= 1 ? 0.35 : 0.15));
  }
  return best;
}

function buildGoals(c: Ctx): Goal[] {
  const { board, state, pid, style } = c;
  const me = state.players[pid];
  const goals: Goal[] = [];
  const vpLeft = state.vpToWin - totalVP(state, pid);
  const urgency = 1 + Math.max(0, 4 - vpLeft) * 0.15;

  for (const v of legalCities(state, pid)) {
    const value = (1 * urgency + spotValue(c, v) * 0.9) * style.city;
    goals.push({ kind: 'city', target: v, cost: COSTS.city, value, utility: 0, label: `city at ${v}` });
  }
  if (me.settlementsLeft > 0) {
    const reach = board.seafarers ? 6 : 4;
    const paths = roadPaths(board, state, pid, reach);
    for (const [v, d] of paths.dist) {
      if (!distanceOk(board, state, v)) continue;
      const nShips = paths.ships.get(v) ?? 0;
      const nRoads = d - nShips;
      if (nRoads > me.roadsLeft || nShips > (me.shipsLeft ?? 0) || d > (board.seafarers ? 6 : 3)) continue;
      const contested = d >= 2 ? (board.seafarers ? 0.88 : 0.8) : 1;
      const value = (1 * urgency + spotValue(c, v) + opponentsWant(c, v)) * style.settlement * contested - d * (board.seafarers ? 0.08 : 0.12);
      const cost = addCost(addCost(COSTS.settlement, COSTS.road, nRoads), COSTS.ship, nShips);
      goals.push({ kind: 'settlement', target: v, cost, value, utility: 0, label: `settlement at ${v} (+${d} roads)` });
    }
  }
  // The Fog Islands: sail or build to the fog; each new land pays a card and opens building spots
  const fog = state.fog;
  if (fog && fog.hexes.length && (me.shipsLeft ?? 0) + me.roadsLeft > 0) {
    const paths = roadPaths(board, state, pid, 6);
    const landLeft = fog.hexes.filter((t) => t !== 'sea').length / fog.hexes.length;
    let best: { v: number; d: number; ships: number } | null = null;
    for (const h of board.hexes) {
      if (h.terrain !== 'fog') continue;
      for (const v of h.vertices) {
        const d = paths.dist.get(v);
        if (d === undefined || d < 1) continue;
        if (!best || d < best.d) best = { v, d, ships: paths.ships.get(v) ?? 0 };
      }
    }
    if (best && best.d - best.ships <= me.roadsLeft && best.ships <= (me.shipsLeft ?? 0)) {
      const value = ((0.7 + 0.75 * landLeft) * style.road * (1 - c.progress * 0.5) - best.d * 0.07) * (board.seafarers ? 1 : 0);
      const cost = addCost(addCost({}, COSTS.road, best.d - best.ships), COSTS.ship, best.ships);
      if (value > 0) goals.push({ kind: 'explore', target: best.v, cost, value, utility: 0, label: `explore the fog (${best.d} pieces)` });
    }
  }
  if (state.devDeck.length > 0) {
    let value = 0.75 * style.dev;
    const la = state.largestArmyOwner;
    const myK = me.knightsPlayed + me.devCards.filter((x) => x.type === 'knight').length;
    const needK = la === null ? 3 : la === pid ? 99 : state.players[la].knightsPlayed + 1;
    if (needK - myK <= 2) value += 0.45;
    goals.push({ kind: 'dev', cost: COSTS.dev, value, utility: 0, label: 'development card' });
  }
  // Longest road race
  if (me.roadsLeft > 0 && state.longestRoadOwner !== pid) {
    const holderLen = state.longestRoadOwner !== null ? state.players[state.longestRoadOwner].longestRoad : 4;
    const gap = holderLen + 1 - me.longestRoad;
    if (gap <= 2 && me.longestRoad >= 3) {
      const edge = bestRoadExtension(c);
      if (edge !== null) {
        goals.push({ kind: 'road', target: edge, cost: addCost({}, COSTS.road, gap), value: (2 * urgency * style.road) / gap, utility: 0, label: 'longest road' });
      }
    }
  }
  for (const g of goals) {
    const t = turnsToAfford(c, g.cost);
    g.utility = (g.value / (1 + t * 0.8)) * jitter(c, GOAL_PART[g.kind]);
  }
  goals.sort((a, b) => b.utility - a.utility);
  return goals;
}

function bestRoadExtension(c: Ctx): number | null {
  const { board, state, pid } = c;
  let best: number | null = null;
  let bestLen = -1;
  for (const e of legalRoads(board, state, pid)) {
    const trial: GameState = { ...state, roads: { ...state.roads, [e]: pid } };
    const len = longestQuick(board, trial, pid);
    if (len > bestLen) {
      bestLen = len;
      best = e;
    }
  }
  return best;
}

function longestQuick(board: Board, state: GameState, pid: number): number {
  return longestRoadLength(board, state, pid);
}

// ------------------------------------------------------------------------------------------------
// Decisions
// ------------------------------------------------------------------------------------------------

function setupSettlement(c: Ctx): number {
  return rankSetupSettlements(c)[0];
}

function rankSetupSettlements(c: Ctx): number[] {
  const { board, state, pid } = c;
  const ranked: [number, number][] = [];
  const first = Object.values(state.buildings).filter((b) => b.owner === pid).length === 0;
  const myFirst = Object.entries(state.buildings).find(([, b]) => b.owner === pid);
  const haveRes = new Set<Resource>();
  if (myFirst) for (const h of board.vertices[Number(myFirst[0])].hexes) {
    const r = TERRAIN_RESOURCE[board.hexes[h].terrain];
    if (r) haveRes.add(r);
  }
  for (const v of legalSetupSettlements(board, state)) {
    let score = spotValue(c, v, pid, true);
    let brickLumber = 0;
    for (const h of board.vertices[v].hexes) {
      const r = TERRAIN_RESOURCE[board.hexes[h].terrain];
      if (!r) continue;
      if (!first && !haveRes.has(r)) score += 0.12; // complement the first settlement
      if (r === 'brick' || r === 'lumber') brickLumber += 1;
    }
    if (!first) score += brickLumber * 0.04; // starting cards
    // room to expand: free spots two steps away
    let room = 0;
    for (const n of board.vertices[v].neighbors) for (const m of board.vertices[n].neighbors) if (m !== v && distanceOk(board, state, m)) room++;
    score += Math.min(room, 4) * 0.03;
    score += seaSetupAdjust(c, v);
    score *= jitter(c, 'expansion');
    ranked.push([v, score]);
  }
  ranked.sort((a, b) => b[1] - a[1]);
  if (first && c.prof.lookAhead) return lookAheadFirstPick(c, ranked);
  return ranked.map((x) => x[0]);
}

/**
 * Setup foresight for the first settlement: for the best candidates, let the players who place
 * before my second settlement greedily take their best spots, then add the best spot I would still
 * get. Prefers a slightly weaker first spot when it keeps a good second one available.
 */
function lookAheadFirstPick(c: Ctx, ranked: [number, number][]): number[] {
  const { board, state, pid } = c;
  const order = state.setupOrder;
  const nextMine = order.indexOf(pid, 1);
  if (nextMine < 0) return ranked.map((x) => x[0]);
  const between = order.slice(1, nextMine);
  const top = ranked.slice(0, 8);
  const rescored: [number, number][] = top.map(([v, score]) => {
    const buildings = { ...state.buildings, [v]: { owner: pid, type: 'settlement' as const } };
    let sim: GameState = { ...state, buildings };
    for (const opp of between) {
      let best = -1;
      let bestVal = -Infinity;
      for (const u of legalSetupSettlements(board, sim)) {
        const val = spotValue(c, u, opp, true);
        if (val > bestVal) {
          bestVal = val;
          best = u;
        }
      }
      if (best >= 0) sim = { ...sim, buildings: { ...sim.buildings, [best]: { owner: opp, type: 'settlement' as const } } };
    }
    let second = 0;
    for (const u of legalSetupSettlements(board, sim)) second = Math.max(second, spotValue(c, u, pid, true));
    // the more players pick in between, the less certain the prediction
    return [v, score + second * Math.max(0.55, 0.95 - 0.08 * between.length)];
  });
  rescored.sort((a, b) => b[1] - a[1]);
  return [...rescored.map((x) => x[0]), ...ranked.slice(8).map((x) => x[0])];
}

/**
 * Seafarers, maps where you may start on any island: starting on a new island gives up the
 * bonus you could earn there later, and small or crowded islands leave little room to grow.
 */
function seaSetupAdjust(c: Ctx, v: number): number {
  const { board, state, pid } = c;
  const sf = board.seafarers;
  if (!sf || sf.setupIslands) return 0; // only where every island is open at setup
  const isl = vertexIsland(board, v);
  const home = state.homeIslands?.[pid] ?? [];
  let adj = 0;
  // a second home island forfeits that island's bonus (worth less than full VP: it costs ships to collect)
  if (sf.islandBonusVP > 0 && home.length > 0 && !home.includes(isl)) adj -= sf.islandBonusVP * 0.22;
  // room to grow: building spots left on this island once this one is taken
  let free = 0;
  for (const u of board.vertices) {
    if (u.id === v || !u.land || vertexIsland(board, u.id) !== isl || !distanceOk(board, state, u.id)) continue;
    if (board.vertices[v].neighbors.includes(u.id)) continue;
    free++;
  }
  adj += Math.min(free, 8) * 0.025;
  // crowding: opponents already settled on this island
  const rivals = new Set(
    Object.entries(state.buildings)
      .filter(([u, b]) => b.owner !== pid && vertexIsland(board, Number(u)) === isl)
      .map(([, b]) => b.owner),
  ).size;
  adj -= rivals * 0.08;
  return adj;
}


/** Seafarers: is a starting ship better than a road? Returns the ship edge or null. */
function setupShip(c: Ctx, roadScore: number): number | null {
  const { board, state } = c;
  const ships = legalSetupShips(board, state);
  if (!ships.length) return null;
  let best: number | null = null;
  let bestScore = roadScore;
  for (const e of ships) {
    const [a, b] = board.edges[e].v;
    const start = state.buildings[a] ? b : a;
    // best spot reachable within 3 more sea edges (other islands count their bonus)
    const seen = new Set([start]);
    let frontier = [start];
    let score = 0;
    for (let d = 0; d < 4 && frontier.length; d++) {
      const next: number[] = [];
      for (const v of frontier) {
        if (distanceOk(board, state, v)) score = Math.max(score, (spotValue(c, v, c.pid, true) + islandBonus(c, v) * 0.5) * (1 - d * 0.18));
        for (const ed of board.vertices[v].edges) {
          if (!board.edges[ed].sea) continue;
          const o = board.edges[ed].v[0] === v ? board.edges[ed].v[1] : board.edges[ed].v[0];
          if (!seen.has(o)) {
            seen.add(o);
            next.push(o);
          }
        }
      }
      frontier = next;
    }
    score *= 0.85 * jitter(c, 'expansion'); // roads are cheaper early (brick is plentiful at the start)
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

function setupRoadScore(c: Ctx, e: number): number {
  const { board, state } = c;
  const [a, b] = board.edges[e].v;
  const far = state.buildings[a] ? b : a;
  let score = 0;
  for (const n of board.vertices[far].neighbors) {
    if (distanceOk(board, state, n)) score = Math.max(score, spotValue(c, n, c.pid, true));
  }
  if (distanceOk(board, state, far)) score = Math.max(score, spotValue(c, far, c.pid, true) * 0.6);
  return score;
}

function setupRoad(c: Ctx): number {
  const { board, state } = c;
  const options = legalSetupRoads(board, state);
  let best = options[0];
  let bestScore = -Infinity;
  for (const e of options) {
    let score = setupRoadScore(c, e);
    score *= jitter(c, 'expansion');
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

function chooseRobberHex(c: Ctx): number {
  return rankRobberHexes(c)[0];
}

function rankRobberHexes(c: Ctx): number[] {
  const { board, state, pid, prof } = c;
  const scored: [number, number][] = [];
  for (const h of legalRobberHexes(board, state)) {
    const hex = board.hexes[h];
    const pips = hex.number ? PIPS[hex.number] : 0;
    let score = 0;
    for (const v of hex.vertices) {
      const b = state.buildings[v];
      if (!b) continue;
      const mult = b.type === 'city' ? 2 : 1;
      if (b.owner === pid) {
        score -= pips * mult * 1.5 + 3;
        continue;
      }
      const vp = publicVP(state, b.owner) + state.players[b.owner].devCards.length * 0.25 * prof.leaderAware;
      const lead = 1 + prof.leaderAware * Math.max(0, vp - 3) * 0.2;
      score += pips * mult * lead;
      if (handSize(state.players[b.owner]) > 0) score += 1;
    }
    scored.push([h, score * jitter(c)]);
  }
  scored.sort((a, b) => b[1] - a[1]);
  return scored.map((x) => x[0]);
}

function robberHexScore(c: Ctx, h: number): number {
  const { board, state, pid, prof } = c;
  const hex = board.hexes[h];
  const pips = hex.number ? PIPS[hex.number] * (hex.terrain === 'gold' ? 1.3 : 1) : 0;
  let score = 0;
  for (const v of hex.vertices) {
    const b = state.buildings[v];
    if (!b) continue;
    const mult = b.type === 'city' ? 2 : 1;
    if (b.owner === pid) {
      score -= pips * mult * 1.5 + 3;
      continue;
    }
    const vp = publicVP(state, b.owner) + state.players[b.owner].devCards.length * 0.25 * prof.leaderAware;
    score += pips * mult * (1 + prof.leaderAware * Math.max(0, vp - 3) * 0.2);
    if (handSize(state.players[b.owner]) > 0) score += 1;
  }
  return score;
}

/** Seafarers: the best sea hex for the pirate (steal from ship owners, block their routes). */
function choosePirate(c: Ctx): { hex: number; score: number } | null {
  const { board, state, pid, prof } = c;
  let best: { hex: number; score: number } | null = null;
  for (const h of legalPirateHexes(board, state)) {
    let score = 0;
    for (const o of shipOwnersOnHex(board, state, h)) {
      if (o === pid) {
        score -= 4;
        continue;
      }
      const vp = publicVP(state, o);
      const lead = 1 + prof.leaderAware * Math.max(0, vp - 3) * 0.25;
      // a steal plus blocking that player's ships around this hex
      const theirShips = board.hexes[h].edges.filter((e) => state.ships?.[e] === o).length;
      score += (handSize(state.players[o]) > 0 ? 3 : 0) * lead + theirShips * 2.5 * lead;
    }
    score *= jitter(c);
    if (!best || score > best.score) best = { hex: h, score };
  }
  return best && best.score > 0 ? best : null;
}

/** Seafarers: resources to take from a gold field. */
/**
 * What a computer player is allowed to know. It never sees the random-number state (that would
 * let it predict dice and steals) or the order of face-down cards (development deck, fog stack);
 * only how many there are. Every entry point below works on this view.
 */
export function blindState(state: GameState): GameState {
  return {
    ...state,
    rng: 0,
    devDeck: state.devDeck.map(() => 'knight'),
    ...(state.fog ? { fog: { ...state.fog, hexes: [...state.fog.hexes].sort(), numbers: [...state.fog.numbers].sort((a, b) => a - b) } } : {}),
    ...(state.migration ? { migration: { ...state.migration, supply: [...state.migration.supply].sort((a, b) => a - b) } } : {}),
  };
}

export function botChooseGold(board: Board, state: GameState, pid: number, mem: BotMemory): Partial<ResourceCounts> {
  state = blindState(state);
  const c = makeCtx(board, state, pid, mem.rng);
  const n = Math.min(state.pendingGold?.[pid] ?? 0, totalCards(state.bank));
  const goal = buildGoals(c)[0];
  const need = goal?.cost ?? {};
  const hand = { ...state.players[pid].resources };
  const bank = { ...state.bank };
  const out: Partial<ResourceCounts> = {};
  for (let i = 0; i < n; i++) {
    const vals = resourceValues(c, need);
    let pick: Resource | null = null;
    for (const r of RESOURCES) {
      if (bank[r] <= 0) continue;
      const missing = hand[r] < (need[r] ?? 0) ? 2 : 0;
      if (!pick || vals[r] + missing > vals[pick] + (hand[pick] < (need[pick] ?? 0) ? 2 : 0)) pick = r;
    }
    if (!pick) break;
    out[pick] = (out[pick] ?? 0) + 1;
    hand[pick]++;
    bank[pick]--;
  }
  return out;
}

function chooseVictim(c: Ctx): number {
  const { state, prof } = c;
  let best = state.stealCandidates[0];
  let bestScore = -Infinity;
  for (const p of state.stealCandidates) {
    const score = handSize(state.players[p]) + publicVP(state, p) * prof.leaderAware;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

export function botDiscard(board: Board, state: GameState, pid: number, mem: BotMemory): Partial<ResourceCounts> {
  state = blindState(state);
  const c = makeCtx(board, state, pid, mem.rng);
  const goal = buildGoals(c)[0];
  const need = goal?.cost ?? {};
  const hand = { ...state.players[pid].resources };
  const out: Partial<ResourceCounts> = {};
  let n = state.pendingDiscards[pid] ?? 0;
  const vals = resourceValues(c, need);
  while (n > 0) {
    let worst: Resource | null = null;
    let worstVal = Infinity;
    for (const r of RESOURCES) {
      if (hand[r] <= 0) continue;
      const keepForGoal = hand[r] <= (need[r] ?? 0) ? 2.5 : 1;
      const v = vals[r] * keepForGoal * (1 - Math.min(0.5, hand[r] * 0.06));
      if (v < worstVal) {
        worstVal = v;
        worst = r;
      }
    }
    if (!worst) break;
    hand[worst]--;
    out[worst] = (out[worst] ?? 0) + 1;
    n--;
  }
  return out;
}

/** Should `pid` accept a trade where it gives `give` and receives `get`? */
export function botAcceptsTrade(
  board: Board,
  state: GameState,
  pid: number,
  proposer: number,
  give: Partial<ResourceCounts>,
  get: Partial<ResourceCounts>,
  mem: BotMemory,
): boolean {
  state = blindState(state);
  const me = state.players[pid];
  for (const r of RESOURCES) if ((give[r] ?? 0) > me.resources[r]) return false;
  const c = makeCtx(board, state, pid, mem.rng);
  const prof = c.prof;
  const proposerVP = publicVP(state, proposer);
  if (prof.leaderAware > 0 && proposerVP >= state.vpToWin - (prof.leaderAware >= 1 ? 3 : 2)) return false;
  const goal = buildGoals(c)[0];
  const need = goal?.cost ?? {};
  const vals = resourceValues(c, need);
  let gain = 0;
  for (const r of RESOURCES) gain += (get[r] ?? 0) * vals[r] - (give[r] ?? 0) * vals[r];
  // giving away something my goal needs hurts extra
  for (const r of RESOURCES) if ((give[r] ?? 0) > 0 && me.resources[r] - (give[r] ?? 0) < (need[r] ?? 0)) gain -= 0.5;
  // helping the proposer
  const helpPenalty = 0.1 * totalCards(get) * (1 + prof.leaderAware * Math.max(0, proposerVP - totalVP(state, pid)) * 0.15);
  return gain - helpPenalty > prof.tradeMargin;
}

function offerKey(give: Partial<ResourceCounts>, get: Partial<ResourceCounts>) {
  return JSON.stringify([give, get]);
}

/** Try to cover the goal's deficit with bank trades. Returns one trade action or null. */
function bankTradeTowards(c: Ctx, cost: Partial<ResourceCounts>, allowPartial: boolean): Action | null {
  const me = c.state.players[c.pid];
  const ratios = tradeRatios(c.board, c.state, c.pid);
  const deficits = RESOURCES.filter((r) => me.resources[r] < (cost[r] ?? 0) && c.state.bank[r] > 0);
  if (!deficits.length) return null;
  let deficit = 0;
  let tradeable = 0;
  for (const r of RESOURCES) {
    const d = (cost[r] ?? 0) - me.resources[r];
    if (d > 0) deficit += d;
    else tradeable += Math.floor(-d / ratios[r]);
  }
  if (!allowPartial && tradeable < deficit) return null;
  // give the resource with the most surplus relative to its ratio
  let giveR: Resource | null = null;
  let bestSurplus = 0;
  for (const r of RESOURCES) {
    const surplus = me.resources[r] - (cost[r] ?? 0);
    if (surplus >= ratios[r] && surplus / ratios[r] > bestSurplus) {
      bestSurplus = surplus / ratios[r];
      giveR = r;
    }
  }
  if (!giveR) return null;
  const want = deficits.sort((a, b) => c.income[a] - c.income[b])[0];
  return { type: 'bankTrade', give: giveR, get: want };
}

function goalAction(c: Ctx, g: Goal): Action | null {
  const { board, state, pid } = c;
  const me = state.players[pid];
  if (g.kind === 'city' && canAfford(me, COSTS.city)) return { type: 'buildCity', vertex: g.target! };
  if (g.kind === 'dev' && canAfford(me, COSTS.dev)) return { type: 'buyDev' };
  if (g.kind === 'settlement') {
    if (legalSettlements(board, state, pid).includes(g.target!)) {
      if (canAfford(me, COSTS.settlement)) return { type: 'buildSettlement', vertex: g.target! };
      return null;
    }
    // need roads/ships first: build the next piece on the route
    const paths = roadPaths(board, state, pid, board.seafarers ? 6 : 4);
    const e = paths.firstEdge.get(g.target!);
    if (e !== undefined) {
      if (paths.firstShip.get(g.target!)) {
        if (canAfford(me, COSTS.ship) && legalShips(board, state, pid).includes(e)) return { type: 'buildShip', edge: e };
      } else if (canAfford(me, COSTS.road) && legalRoads(board, state, pid).includes(e)) return { type: 'buildRoad', edge: e };
    }
  }
  if (g.kind === 'explore') {
    const paths = roadPaths(board, state, pid, 6);
    const e = paths.firstEdge.get(g.target!);
    if (e === undefined) return null;
    if (paths.firstShip.get(g.target!)) return canAfford(me, COSTS.ship) && legalShips(board, state, pid).includes(e) ? { type: 'buildShip', edge: e } : null;
    return canAfford(me, COSTS.road) && legalRoads(board, state, pid).includes(e) ? { type: 'buildRoad', edge: e } : null;
  }
  if (g.kind === 'road' && canAfford(me, COSTS.road)) {
    const e = bestRoadExtension(c);
    if (e !== null) return { type: 'buildRoad', edge: e };
  }
  return null;
}

function devCardPlay(c: Ctx, goal: Goal | undefined, beforeRoll: boolean): Action | null {
  const { board, state, pid, prof } = c;
  const playable = playableDevCards(state, pid);
  if (!playable.length) return null;
  const me = state.players[pid];
  const robberOnMe = board.hexes[state.robberHex].vertices.some((v) => state.buildings[v]?.owner === pid) && board.hexes[state.robberHex].number !== null;
  if (playable.includes('knight')) {
    const la = state.largestArmyOwner;
    const wouldTakeLA = me.knightsPlayed + 1 >= 3 && (la === null || (la !== pid && me.knightsPlayed + 1 > state.players[la].knightsPlayed));
    const winNow = wouldTakeLA && totalVP(state, pid) + 2 >= state.vpToWin;
    if (robberOnMe || winNow || (wouldTakeLA && !beforeRoll) || (!beforeRoll && c.rng.next() < 0.15)) return { type: 'playKnight' };
  }
  if (beforeRoll) return null;
  if (playable.includes('monopoly')) {
    let bestR: Resource = 'ore';
    let bestN = 0;
    for (const r of RESOURCES) {
      let n = 0;
      for (const p of state.players) {
        if (p.id === pid) continue;
        n += prof.cardCounting ? state.estimates[p.id][r] : incomeOf(board, state, p.id)[r] * 6;
      }
      const weighted = n * (goal && (goal.cost[r] ?? 0) > me.resources[r] ? 1.3 : 1);
      if (weighted > bestN) {
        bestN = weighted;
        bestR = r;
      }
    }
    if (bestN >= 3.5) return { type: 'playMonopoly', resource: bestR };
  }
  if (playable.includes('yearOfPlenty') && goal) {
    const missing: Resource[] = [];
    for (const r of RESOURCES) for (let i = me.resources[r]; i < (goal.cost[r] ?? 0); i++) missing.push(r);
    if (missing.length >= 1 && missing.length <= 2) {
      const a = missing[0];
      const b = missing[1] ?? missing[0];
      if (state.bank[a] > 0 && state.bank[b] > (a === b ? 1 : 0)) return { type: 'playYearOfPlenty', resources: [a, b] };
    }
  }
  if (playable.includes('roadBuilding') && me.roadsLeft + (me.shipsLeft ?? 0) > 0 && goal && (goal.kind === 'settlement' || goal.kind === 'road')) {
    if (legalRoads(board, state, pid).length > 0 || legalShips(board, state, pid).length > 0) return { type: 'playRoadBuilding' };
  }
  return null;
}

export function botMove(board: Board, state: GameState, pid: number, mem: BotMemory): BotMove {
  state = blindState(state);
  if (mem.turn !== state.turn) {
    mem.turn = state.turn;
    mem.offers = 0;
    mem.rejected = [];
  }
  const c = makeCtx(board, state, pid, mem.rng);
  const act = (action: Action): BotMove => ({ kind: 'action', action });
  const me = state.players[pid];

  switch (state.phase) {
    case 'setupSettlement':
      return act({ type: 'placeSettlement', vertex: setupSettlement(c) });
    case 'setupRoad': {
      const roads = legalSetupRoads(board, state);
      const road = roads.length ? setupRoad(c) : null;
      const roadScore = road === null ? -Infinity : setupRoadScore(c, road);
      const ship = board.seafarers ? setupShip(c, roadScore) : null;
      if (ship !== null || road === null) return act({ type: 'placeRoad', edge: ship ?? legalSetupShips(board, state)[0], ship: true });
      return act({ type: 'placeRoad', edge: road });
    }
    case 'gold':
      return act({ type: 'chooseGold', player: pid, cards: botChooseGold(board, state, pid, mem) });
    case 'roll': {
      const k = devCardPlay(c, undefined, true);
      return act(k ?? { type: 'roll' });
    }
    case 'robber': {
      const robberHex = chooseRobberHex(c);
      if (board.seafarers) {
        const pirate = choosePirate(c);
        const robberScore = robberHexScore(c, robberHex);
        if (pirate && pirate.score > robberScore) return act({ type: 'movePirate', hex: pirate.hex });
      }
      return act({ type: 'moveRobber', hex: robberHex });
    }
    case 'steal':
      return act({ type: 'steal', victim: chooseVictim(c) });
    case 'roadBuilding': {
      const goals = buildGoals(c);
      const g = goals.find((x) => x.kind === 'settlement' && !legalSettlements(board, state, pid).includes(x.target!));
      if (g) {
        const paths = roadPaths(board, state, pid, board.seafarers ? 6 : 4);
        const e = paths.firstEdge.get(g.target!);
        if (e !== undefined && paths.firstShip.get(g.target!) && legalShips(board, state, pid).includes(e)) return act({ type: 'buildShip', edge: e });
        if (e !== undefined && !paths.firstShip.get(g.target!) && legalRoads(board, state, pid).includes(e)) return act({ type: 'buildRoad', edge: e });
      }
      const ext = bestRoadExtension(c);
      if (ext !== null) return act({ type: 'buildRoad', edge: ext });
      const sh = legalShips(board, state, pid)[0];
      if (sh !== undefined) return act({ type: 'buildShip', edge: sh });
      return act({ type: 'endRoadBuilding' });
    }
    case 'main': {
      const goals = buildGoals(c);
      const goal = goals[0];
      const dev = devCardPlay(c, goal, false);
      if (dev) return act(dev);
      // 1. pursue the best goal
      for (const g of goals.slice(0, 3)) {
        const a = goalAction(c, g);
        if (a && (g === goal || g.utility > goal.utility * 0.75)) return act(a);
      }
      if (goal) {
        const t = bankTradeTowards(c, goal.cost, false);
        if (t) return act(t);
        // 2. domestic trade offer for a small deficit
        if (mem.offers < c.prof.maxOffers) {
          const offer = makeOffer(c, goal, mem);
          if (offer) {
            mem.offers++;
            mem.rejected.push(offerKey(offer.give, offer.get));
            return offer;
          }
        }
      }
      // 3. secondary purchases with spare cards
      for (const g of goals) {
        if (g === goal) continue;
        const a = goalAction(c, g);
        if (!a) continue;
        // only if it does not consume cards the main goal needs
        const after = { ...me.resources };
        for (const r of RESOURCES) after[r] -= g.kind === 'settlement' && a.type === 'buildRoad' ? COSTS.road[r] ?? 0 : g.cost[r] ?? 0;
        const hurts = goal && RESOURCES.some((r) => (goal.cost[r] ?? 0) > 0 && after[r] < Math.min(goal.cost[r] ?? 0, me.resources[r]));
        if (!hurts) return act(a);
      }
      // 4. too many cards: reduce robber exposure
      if (handSize(me) > 7) {
        if (canAfford(me, COSTS.dev) && state.devDeck.length) return act({ type: 'buyDev' });
        const t = goal ? bankTradeTowards(c, goal.cost, true) : null;
        if (t) return act(t);
        if (canAfford(me, COSTS.road)) {
          const e = bestRoadExtension(c);
          if (e !== null) return act({ type: 'buildRoad', edge: e });
        }
      }
      return act({ type: 'endTurn' });
    }
    default:
      return act({ type: 'endTurn' });
  }
}

function makeOffer(c: Ctx, goal: Goal, mem: BotMemory): Extract<BotMove, { kind: 'offer' }> | null {
  const { state, pid } = c;
  const me = state.players[pid];
  const missing: Resource[] = [];
  for (const r of RESOURCES) for (let i = me.resources[r]; i < (goal.cost[r] ?? 0); i++) missing.push(r);
  if (missing.length === 0 || missing.length > 2) return null;
  const want = missing[0];
  // surplus: cards not needed for the goal
  const spare = RESOURCES.filter((r) => me.resources[r] > (goal.cost[r] ?? 0) && r !== want).sort(
    (a, b) => me.resources[b] - (goal.cost[b] ?? 0) - (me.resources[a] - (goal.cost[a] ?? 0)),
  );
  if (!spare.length) return null;
  const giveR = spare[0];
  const extra = me.resources[giveR] - (goal.cost[giveR] ?? 0);
  const give: Partial<ResourceCounts> = { [giveR]: mem.offers > 0 && extra >= 2 ? 2 : 1 };
  const get: Partial<ResourceCounts> = { [want]: 1 };
  if (mem.rejected.includes(offerKey(give, get))) return null;
  const to = state.players.filter((p) => p.id !== pid && handSize(p) > 0).map((p) => p.id);
  if (!to.length) return null;
  return { kind: 'offer', give, get, to };
}

/** Short human-readable description of what the bot is aiming for (for the UI tooltip). */
export function botIntent(board: Board, state: GameState, pid: number): string {
  const c = makeCtx(board, state, pid, new Rng(1));
  const g = buildGoals(c)[0];
  return g ? g.label : 'waiting';
}

/** Candidate moves for look-ahead search (Hard bot). */
export function candidateMoves(board: Board, state: GameState, pid: number, mem: BotMemory): Action[] {
  const c = makeCtx(board, state, pid, mem.rng);
  if (state.phase === 'setupSettlement') return rankSetupSettlements(c).slice(0, 6).map((v) => ({ type: 'placeSettlement', vertex: v }));
  if (state.phase === 'robber') return rankRobberHexes(c).slice(0, 4).map((h) => ({ type: 'moveRobber', hex: h }));
  if (state.phase === 'main') {
    const out: Action[] = [];
    const key = (a: Action) => JSON.stringify(a);
    const seen = new Set<string>();
    const push = (a: Action | null) => {
      if (a && !seen.has(key(a))) {
        seen.add(key(a));
        out.push(a);
      }
    };
    const goals = buildGoals(c);
    for (const g of goals.slice(0, 5)) {
      push(goalAction(c, g));
      if (!goalAction(c, g)) push(bankTradeTowards(c, g.cost, false));
    }
    if (out.length) push({ type: 'endTurn' });
    return out;
  }
  return [];
}

/**
 * When a bot would decline a trade, propose an alternative it *would* accept.
 * All counts are from the bot's perspective: `give` = cards the bot hands over,
 * `get` = cards the bot receives. Returns null when no reasonable alternative exists.
 */
export function botCounterOffer(
  board: Board,
  state: GameState,
  pid: number,
  proposer: number,
  give: Partial<ResourceCounts>,
  get: Partial<ResourceCounts>,
  mem: BotMemory,
  /** Extra filter from the table (e.g. only offers the other player can actually pay). */
  acceptable?: (give: Partial<ResourceCounts>, get: Partial<ResourceCounts>) => boolean,
): { give: Partial<ResourceCounts>; get: Partial<ResourceCounts> } | null {
  state = blindState(state);
  const me = state.players[pid];
  const c = makeCtx(board, state, pid, mem.rng);
  const goal = buildGoals(c)[0];
  const vals = resourceValues(c, goal?.cost ?? {});
  const has = (g: Partial<ResourceCounts>) => RESOURCES.every((r) => (g[r] ?? 0) <= me.resources[r]);
  const proposerHand = handSize(state.players[proposer]);
  const likelyHas = (g: Partial<ResourceCounts>) => {
    const need = totalCards(g);
    if (need > proposerHand) return false;
    // public card-count estimate (what any player at the table could work out)
    return RESOURCES.every((r) => (g[r] ?? 0) <= Math.max(1, Math.round(state.estimates[proposer][r] + 0.4)));
  };
  const ok = (g: Partial<ResourceCounts>, w: Partial<ResourceCounts>) =>
    totalCards(g) > 0 &&
    totalCards(w) > 0 &&
    RESOURCES.every((r) => !((g[r] ?? 0) > 0 && (w[r] ?? 0) > 0)) &&
    has(g) &&
    likelyHas(w) &&
    (!acceptable || acceptable(g, w)) &&
    botAcceptsTrade(board, state, pid, proposer, g, w, mem);
  const candidates: { give: Partial<ResourceCounts>; get: Partial<ResourceCounts> }[] = [];
  // 1) ask for one extra card, most wanted first
  const wanted = RESOURCES.filter((r) => !(give[r] ?? 0)).sort((a, b) => vals[b] - vals[a]);
  for (const r of wanted) candidates.push({ give: { ...give }, get: { ...get, [r]: (get[r] ?? 0) + 1 } });
  // 2) give one card fewer
  for (const r of RESOURCES) {
    if ((give[r] ?? 0) > 0 && totalCards(give) > 1) candidates.push({ give: { ...give, [r]: give[r]! - 1 }, get: { ...get } });
  }
  // 3) swap what the bot gives for something it can spare more easily
  const spare = RESOURCES.filter((r) => me.resources[r] > (goal?.cost[r] ?? 0) && !(get[r] ?? 0)).sort((a, b) => vals[a] - vals[b]);
  const n = totalCards(give);
  for (const r of spare) candidates.push({ give: { [r]: n }, get: { ...get } });
  // 4) ask for two extra cards
  for (const r of wanted) for (const r2 of wanted) candidates.push({ give: { ...give }, get: { ...get, [r]: (get[r] ?? 0) + 1, [r2]: (get[r2] ?? 0) + 1 } });
  const key = (x: { give: Partial<ResourceCounts>; get: Partial<ResourceCounts> }) => JSON.stringify([x.give, x.get]);
  const original = key({ give, get });
  for (const cand of candidates) {
    for (const r of RESOURCES) {
      if (!cand.give[r]) delete cand.give[r];
      if (!cand.get[r]) delete cand.get[r];
    }
    if (key(cand) === original) continue;
    if (ok(cand.give, cand.get)) return cand;
  }
  return null;
}
