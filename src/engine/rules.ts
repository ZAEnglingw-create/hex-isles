// The rules engine. Pure functions over (board, state). `applyAction` clones state, mutates the
// clone and returns it, throwing an Error for any illegal action.
import { nextRandom, Rng } from './rng';
import { assignIslands, refreshTerrainFlags } from './board';
import {
  COSTS,
  PIPS,
  RESOURCES,
  TERRAIN_RESOURCE,
  emptyCounts,
  totalCards,
  type Action,
  type Board,
  type DevCardType,
  type GameState,
  type GameStats,
  type Hex,
  type Player,
  type PlayerConfig,
  type Resource,
  type ResourceCounts,
} from './types';

export interface GameOptions {
  seed: number;
  firstPlayer?: number; // default random
  vpToWin?: number; // overrides the scenario's target
  pieces?: { roads: number; settlements: number; cities: number }; // default 15 / 5 / 4
}

export const STANDARD_PIECES = { roads: 15, settlements: 5, cities: 4 };

export function createGame(board: Board, configs: PlayerConfig[], opts: GameOptions): GameState {
  const rng = new Rng(opts.seed);
  const deck: DevCardType[] = [
    ...Array<DevCardType>(14).fill('knight'),
    ...Array<DevCardType>(5).fill('victoryPoint'),
    ...Array<DevCardType>(2).fill('roadBuilding'),
    ...Array<DevCardType>(2).fill('yearOfPlenty'),
    ...Array<DevCardType>(2).fill('monopoly'),
  ];
  rng.shuffle(deck);
  const fog = board.fogStack ? { hexes: [...board.fogStack.hexes], numbers: [...board.fogStack.numbers], revealed: {} } : undefined;
  const migration = board.numberSupply ? { supply: rng.shuffle([...board.numberSupply]), numbers: {} } : undefined;
  if (fog) {
    rng.shuffle(fog.hexes);
    rng.shuffle(fog.numbers);
  }
  const n = configs.length;
  const first = opts.firstPlayer ?? rng.int(n);
  const order = Array.from({ length: n }, (_, i) => (first + i) % n);
  const players: Player[] = configs.map((c, id) => ({
    ...c,
    id,
    resources: emptyCounts(),
    devCards: [],
    knightsPlayed: 0,
    roadsLeft: (opts.pieces ?? STANDARD_PIECES).roads,
    settlementsLeft: (opts.pieces ?? STANDARD_PIECES).settlements,
    citiesLeft: Math.max((opts.pieces ?? STANDARD_PIECES).cities, board.pieces?.cities ?? 0),
    playedDevThisTurn: false,
    longestRoad: 0,
    ...(board.seafarers ? { shipsLeft: 15 } : {}),
  }));
  return {
    players,
    buildings: {},
    roads: {},
    robberHex: board.robberStart,
    bank: { brick: 19, lumber: 19, wool: 19, grain: 19, ore: 19 },
    devDeck: deck,
    current: first,
    phase: 'setupSettlement',
    setupOrder: [...order, ...[...order].reverse()],
    setupLastSettlement: null,
    dice: null,
    hasRolled: false,
    turn: 0,
    longestRoadOwner: null,
    largestArmyOwner: null,
    pendingDiscards: {},
    roadBuildingLeft: 0,
    phaseAfterRobber: 'main',
    stealCandidates: [],
    winner: null,
    rng: rng.state,
    log: [{ turn: 0, player: null, text: `New game on ${board.scenarioName}, first to ${opts.vpToWin ?? board.vpToWin} VP. ${players[first].name} places first.`, kind: 'system' }],
    events: [],
    estimates: players.map(() => emptyCounts()),
    vpToWin: opts.vpToWin ?? board.vpToWin,
    tradesThisTurn: 0,
    stats: emptyStats(players.length),
    ...(fog ? { fog } : {}),
    ...(migration ? { migration } : {}),
    ...(board.seafarers
      ? {
          ships: {},
          pirateHex: board.seafarers.pirateStart,
          pendingGold: {},
          shipMovedThisTurn: false,
          shipsBuiltThisTurn: [],
          homeIslands: players.map(() => []),
          bonusIslands: players.map(() => []),
          specialVP: players.map(() => 0),
        }
      : {}),
  };
}

// ---------------------------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------------------------

export function canAfford(p: Player, cost: Partial<ResourceCounts>): boolean {
  return RESOURCES.every((r) => p.resources[r] >= (cost[r] ?? 0));
}

function distanceRuleOk(board: Board, state: GameState, v: number): boolean {
  if (state.buildings[v]) return false;
  return board.vertices[v].neighbors.every((n) => !state.buildings[n]);
}

export function isSetupPhase(state: GameState): boolean {
  return state.phase === 'setupSettlement' || state.phase === 'setupRoad';
}

/** Island id of a building spot (-1 if it touches no land). */
export function vertexIsland(board: Board, v: number): number {
  // a spot between the desert and other land belongs to that land's region
  let desert = -1;
  for (const h of board.vertices[v].hexes) {
    const t = board.hexes[h].terrain;
    if (t === 'sea' || t === 'fog') continue;
    if (t !== 'desert') return board.hexes[h].island;
    desert = board.hexes[h].island;
  }
  return desert;
}

function edgeFree(state: GameState, e: number): boolean {
  return state.roads[e] === undefined && state.ships?.[e] === undefined;
}

/** Edges of the hex the pirate is on: ships cannot be built, moved to or moved from there. */
function pirateEdges(board: Board, state: GameState): Set<number> {
  return state.pirateHex === null || state.pirateHex === undefined ? new Set() : new Set(board.hexes[state.pirateHex].edges);
}

export function legalSetupSettlements(board: Board, state: GameState): number[] {
  const islands = board.seafarers?.setupIslands;
  return board.vertices
    .filter((v) => v.land && distanceRuleOk(board, state, v.id) && (!islands || islands.includes(vertexIsland(board, v.id))))
    .map((v) => v.id);
}

export function legalSetupRoads(board: Board, state: GameState): number[] {
  const v = state.setupLastSettlement;
  if (v === null) return [];
  return board.vertices[v].edges.filter((e) => board.edges[e].land && edgeFree(state, e));
}

/** Seafarers: a coastal starting settlement may take a ship instead of a road. */
export function legalSetupShips(board: Board, state: GameState): number[] {
  const v = state.setupLastSettlement;
  if (v === null || !board.seafarers) return [];
  const pe = pirateEdges(board, state);
  return board.vertices[v].edges.filter((e) => board.edges[e].sea && edgeFree(state, e) && !pe.has(e));
}

function shipConnects(board: Board, state: GameState, pid: number, edge: number): boolean {
  for (const v of board.edges[edge].v) {
    const b = state.buildings[v];
    if (b && b.owner === pid) return true;
    if (b && b.owner !== pid) continue; // cannot sail past an opponent's building
    for (const e of board.vertices[v].edges) if (e !== edge && state.ships?.[e] === pid) return true;
  }
  return false;
}

/** Seafarers: edges where `pid` may build a ship now. */
export function legalShips(board: Board, state: GameState, pid: number, ignoreSupply = false): number[] {
  if (!board.seafarers || (!ignoreSupply && (state.players[pid].shipsLeft ?? 0) <= 0)) return [];
  const pe = pirateEdges(board, state);
  return board.edges.filter((e) => e.sea && edgeFree(state, e.id) && !pe.has(e.id) && shipConnects(board, state, pid, e.id)).map((e) => e.id);
}

/** A ship end is open when none of the owner's ships or buildings touch it there. */
function shipEndOpen(board: Board, state: GameState, pid: number, edge: number, v: number): boolean {
  if (state.buildings[v]?.owner === pid) return false;
  return !board.vertices[v].edges.some((e) => e !== edge && state.ships?.[e] === pid);
}

/** Seafarers: ships `pid` may move this turn (one move per turn, open end, not built this turn). */
export function movableShips(board: Board, state: GameState, pid: number): number[] {
  if (!board.seafarers || state.shipMovedThisTurn || state.phase !== 'main' || state.current !== pid) return [];
  const pe = pirateEdges(board, state);
  const built = new Set(state.shipsBuiltThisTurn ?? []);
  return Object.entries(state.ships ?? {})
    .filter(([e, o]) => o === pid && !built.has(Number(e)) && !pe.has(Number(e)))
    .map(([e]) => Number(e))
    .filter((e) => board.edges[e].v.some((v) => shipEndOpen(board, state, pid, e, v)));
}

/** Destinations for moving the ship on `from` (placement rules apply with the ship lifted). */
export function shipMoveTargets(board: Board, state: GameState, pid: number, from: number): number[] {
  const ships = { ...(state.ships ?? {}) };
  delete ships[from];
  return legalShips(board, { ...state, ships }, pid, true).filter((e) => e !== from);
}

export function legalPirateHexes(board: Board, state: GameState): number[] {
  if (!board.seafarers) return [];
  return board.hexes.filter((h) => h.terrain === 'sea' && h.id !== state.pirateHex).map((h) => h.id);
}

export function shipOwnersOnHex(board: Board, state: GameState, hex: number): number[] {
  const set = new Set<number>();
  for (const e of board.hexes[hex].edges) {
    const o = state.ships?.[e];
    if (o !== undefined) set.add(o);
  }
  return [...set];
}

function roadConnects(board: Board, state: GameState, pid: number, edge: number): boolean {
  for (const v of board.edges[edge].v) {
    const b = state.buildings[v];
    if (b && b.owner === pid) return true;
    if (b && b.owner !== pid) continue; // opponent building blocks continuation through it
    for (const e of board.vertices[v].edges) if (e !== edge && state.roads[e] === pid) return true;
  }
  return false;
}

export function legalRoads(board: Board, state: GameState, pid: number): number[] {
  if (state.players[pid].roadsLeft <= 0) return [];
  return board.edges.filter((e) => e.land && edgeFree(state, e.id) && roadConnects(board, state, pid, e.id)).map((e) => e.id);
}

export function legalSettlements(board: Board, state: GameState, pid: number): number[] {
  if (state.players[pid].settlementsLeft <= 0) return [];
  return board.vertices
    .filter((v) => v.land && distanceRuleOk(board, state, v.id) && v.edges.some((e) => state.roads[e] === pid || state.ships?.[e] === pid))
    .map((v) => v.id);
}

export function legalCities(state: GameState, pid: number): number[] {
  if (state.players[pid].citiesLeft <= 0) return [];
  return Object.entries(state.buildings)
    .filter(([, b]) => b.owner === pid && b.type === 'settlement')
    .map(([v]) => Number(v));
}

export function legalRobberHexes(board: Board, state: GameState): number[] {
  return board.hexes.filter((h) => h.terrain !== 'sea' && h.terrain !== 'fog' && h.id !== state.robberHex).map((h) => h.id);
}

export function playersOnHex(board: Board, state: GameState, hex: number): number[] {
  const set = new Set<number>();
  for (const v of board.hexes[hex].vertices) {
    const b = state.buildings[v];
    if (b) set.add(b.owner);
  }
  return [...set];
}

export function tradeRatios(board: Board, state: GameState, pid: number): ResourceCounts {
  const ratios: ResourceCounts = { brick: 4, lumber: 4, wool: 4, grain: 4, ore: 4 };
  for (const [v, b] of Object.entries(state.buildings)) {
    if (b.owner !== pid) continue;
    const h = board.vertices[Number(v)].harbor;
    if (!h) continue;
    if (h === 'any') for (const r of RESOURCES) ratios[r] = Math.min(ratios[r], 3);
    else ratios[h] = 2;
  }
  return ratios;
}

export function publicVP(state: GameState, pid: number): number {
  let vp = 0;
  for (const b of Object.values(state.buildings)) if (b.owner === pid) vp += b.type === 'city' ? 2 : 1;
  if (state.longestRoadOwner === pid) vp += 2;
  if (state.largestArmyOwner === pid) vp += 2;
  vp += state.specialVP?.[pid] ?? 0;
  return vp;
}

export function hiddenVP(state: GameState, pid: number): number {
  return state.players[pid].devCards.filter((c) => c.type === 'victoryPoint').length;
}

export function totalVP(state: GameState, pid: number): number {
  return publicVP(state, pid) + hiddenVP(state, pid);
}

export function handSize(p: Player): number {
  // online, other players' cards arrive as a count only (see server/room.ts viewState)
  const count = (p as Player & { cardCount?: number }).cardCount;
  return count ?? totalCards(p.resources);
}

/** Dev cards playable now (one per turn, not bought this turn, VP cards are passive). */
export function playableDevCards(state: GameState, pid: number): DevCardType[] {
  const p = state.players[pid];
  if (pid !== state.current || p.playedDevThisTurn) return [];
  if (state.phase !== 'main' && state.phase !== 'roll') return [];
  const set = new Set<DevCardType>();
  for (const c of p.devCards) if (c.type !== 'victoryPoint' && c.boughtTurn < state.turn) set.add(c.type);
  return [...set];
}

/**
 * Longest single trail of `pid`'s roads (and, in Seafarers, ships). Opponent buildings break the
 * trail; a road and a ship only join where `pid` has a building between them.
 */
export function longestRoadLength(board: Board, state: GameState, pid: number): number {
  const kind = (e: number): 'road' | 'ship' | null => (state.roads[e] === pid ? 'road' : state.ships?.[e] === pid ? 'ship' : null);
  const myEdges = board.edges.filter((e) => kind(e.id) !== null);
  if (myEdges.length === 0) return 0;
  const visited = new Set<number>();
  const blocked = (v: number) => {
    const b = state.buildings[v];
    return !!b && b.owner !== pid;
  };
  const ownBuilding = (v: number) => state.buildings[v]?.owner === pid;
  const dfs = (v: number, last: 'road' | 'ship' | null): number => {
    let best = 0;
    for (const e of board.vertices[v].edges) {
      const k = kind(e);
      if (!k || visited.has(e)) continue;
      if (last && k !== last && !ownBuilding(v)) continue;
      const [a, b] = board.edges[e].v;
      const other = a === v ? b : a;
      visited.add(e);
      const len = 1 + (blocked(other) ? 0 : dfs(other, k));
      visited.delete(e);
      if (len > best) best = len;
    }
    return best;
  };
  let best = 0;
  const starts = new Set<number>();
  for (const e of myEdges) for (const v of e.v) starts.add(v);
  for (const v of starts) best = Math.max(best, dfs(v, null));
  return best;
}

// ---------------------------------------------------------------------------------------------
// Mutation helpers (operate on the cloned state)
// ---------------------------------------------------------------------------------------------

function normalizeEstimate(s: GameState, pid: number) {
  const est = s.estimates[pid];
  const actual = handSize(s.players[pid]);
  for (const r of RESOURCES) if (est[r] < 0) est[r] = 0;
  const sum = totalCards(est);
  if (actual === 0) {
    for (const r of RESOURCES) est[r] = 0;
  } else if (sum === 0) {
    for (const r of RESOURCES) est[r] = actual / 5;
  } else if (Math.abs(sum - actual) > 1e-9) {
    for (const r of RESOURCES) est[r] *= actual / sum;
  }
}

function gain(s: GameState, pid: number, r: Resource, n: number) {
  if (n <= 0) return;
  s.players[pid].resources[r] += n;
  s.estimates[pid][r] += n;
  s.bank[r] -= n;
}

/**
 * The Fog Islands: a road or ship whose end touches an unexplored space turns it over. Land gets
 * the next number disc and pays its builder 1 card (a gold field: 1 card of choice).
 * The board is updated in place (it is rebuilt from `state.fog.revealed` when a game is loaded).
 */
function explore(board: Board, s: GameState, pid: number, edge: number) {
  if (!s.fog) return;
  const found = new Set<number>();
  for (const v of board.edges[edge].v)
    for (const h of board.vertices[v].hexes) if (board.hexes[h].terrain === 'fog' && !s.fog.revealed[h]) found.add(h);
  for (const h of [...found].sort((a, b) => a - b)) {
    const terrain = s.fog.hexes.shift() ?? 'sea';
    const number = terrain === 'sea' ? null : s.fog.numbers.shift() ?? null;
    s.fog.revealed[h] = { terrain, number };
    s.events.push({ type: 'discover', player: pid, hex: h, terrain, number });
    const name = terrain === 'sea' ? 'open sea' : terrain === 'gold' ? 'a gold field' : `${terrain === 'hills' ? 'hills' : terrain === 'mountains' ? 'mountains' : terrain}`;
    const r = TERRAIN_RESOURCE[terrain];
    if (r && s.bank[r] > 0) {
      gain(s, pid, r, 1);
      log(s, `${s.players[pid].name} discovers ${name}${number ? ` (${number})` : ''} and takes 1 ${r}.`, 'build', pid);
    } else if (terrain === 'gold') {
      s.pendingGold ??= {};
      s.pendingGold[pid] = (s.pendingGold[pid] ?? 0) + 1;
      log(s, `${s.players[pid].name} discovers a gold field${number ? ` (${number})` : ''} and chooses 1 resource.`, 'build', pid);
    } else log(s, `${s.players[pid].name} discovers ${name}${number ? ` (${number})` : ''}.`, 'build', pid);
  }
  if (found.size) syncFog(board, s);
}

/** Apply the explored fog spaces of `state` to the board (after exploring, or when loading a game). */
export function syncFog(board: Board, state: GameState) {
  // Greater Catan: numbers placed on new land or moved off the home island
  for (const [id, n] of Object.entries(state.migration?.numbers ?? {})) board.hexes[Number(id)].number = n;
  if (!state.fog) return;
  const changed = new Set<number>();
  for (const [id, t] of Object.entries(state.fog.revealed)) {
    const h = board.hexes[Number(id)];
    if (h.terrain !== 'fog') continue;
    h.terrain = t.terrain;
    h.number = t.number;
    changed.add(h.id);
  }
  if (!changed.size) return;
  refreshTerrainFlags(board.hexes, board.vertices, board.edges, changed);
  assignIslands(board.hexes);
}

/**
 * Greater Catan (depletion rule): a road or ship reaching a corner of land without a number gives
 * that land the next disc from the face-down supply. When the supply is used up, a disc moves
 * from the home island instead (see pickHomeDisc). The board is updated in place and the change
 * is recorded in state.migration so a reloaded game shows the same numbers.
 */
function numberNewLand(board: Board, s: GameState, pid: number, edge: number) {
  const mig = s.migration;
  if (!mig) return;
  for (const v of board.edges[edge].v)
    for (const h of board.vertices[v].hexes) {
      const hex = board.hexes[h];
      if (hex.number !== null || hex.terrain === 'sea' || hex.terrain === 'desert' || hex.terrain === 'fog') continue;
      let from: number | null = null;
      let n = mig.supply.shift();
      if (n === undefined) {
        from = pickHomeDisc(board, s, pid, h);
        if (from === null) continue;
        n = board.hexes[from].number!;
        board.hexes[from].number = null;
        mig.numbers[from] = null;
      }
      hex.number = n;
      mig.numbers[h] = n;
      s.events.push({ type: 'numberPlaced', player: pid, hex: h, number: n, from });
      log(s, from === null ? `${s.players[pid].name} reaches new land: it gets the number ${n}.` : `${s.players[pid].name} reaches new land: the ${n} moves there from the home island.`, 'build', pid);
    }
}

/**
 * Which home-island disc moves to `target` (Greater Catan). The rulebook's three rules, relaxed in
 * order only if no disc satisfies them all: (1) no 6 next to an 8 on the new islands, (2) the disc
 * comes from a hex next to one of your settlements or cities, (3) each of your buildings next to
 * that hex keeps at least one other numbered hex. Of the allowed discs the player's least valuable
 * one moves (the rulebook lets the player choose; here it is chosen for them).
 */
function pickHomeDisc(board: Board, s: GameState, pid: number, target: number): number | null {
  const home = new Set(board.homeIslands ?? []);
  const candidates = board.hexes.filter((h) => home.has(h.island) && h.number !== null && h.terrain !== 'desert');
  if (!candidates.length) return null;
  const hot = (n: number | null) => n === 6 || n === 8;
  const rule1 = (c: Hex) => !hot(c.number) || !board.hexes[target].neighbors.some((n) => !home.has(board.hexes[n].island) && n !== c.id && hot(board.hexes[n].number));
  const mine = (c: Hex) => c.vertices.filter((v) => s.buildings[v]?.owner === pid);
  const rule2 = (c: Hex) => mine(c).length > 0;
  const rule3 = (c: Hex) => mine(c).every((v) => board.vertices[v].hexes.some((h) => h !== c.id && board.hexes[h].number !== null && board.hexes[h].terrain !== 'sea'));
  const tiers = [(c: Hex) => rule1(c) && rule2(c) && rule3(c), (c: Hex) => rule2(c) && rule3(c), (c: Hex) => rule3(c), () => true];
  for (const ok of tiers) {
    const allowed = candidates.filter(ok);
    if (!allowed.length) continue;
    allowed.sort((a, b) => PIPS[a.number!] - PIPS[b.number!] || a.id - b.id);
    return allowed[0].id;
  }
  return null;
}

/** After exploring: a discovered gold field is chosen before play goes on. */
function goldAfterExplore(s: GameState) {
  if (s.phase !== 'gold' && s.pendingGold && Object.keys(s.pendingGold).length) {
    s.phaseAfterGold = s.phase;
    s.phase = 'gold';
  }
}

function pay(s: GameState, pid: number, cost: Partial<ResourceCounts>) {
  for (const r of RESOURCES) {
    const n = cost[r] ?? 0;
    if (!n) continue;
    s.players[pid].resources[r] -= n;
    s.estimates[pid][r] -= n;
    s.bank[r] += n;
  }
  normalizeEstimate(s, pid);
}

function transfer(s: GameState, from: number, to: number, r: Resource, n: number, publicKnown: boolean) {
  if (n <= 0) return;
  s.players[from].resources[r] -= n;
  s.players[to].resources[r] += n;
  if (publicKnown) {
    s.estimates[from][r] -= n;
    s.estimates[to][r] += n;
  } else {
    // Observers only know a card moved: shift expected composition.
    const est = s.estimates[from];
    const tot = totalCards(est) || 1;
    for (const x of RESOURCES) {
      const frac = (est[x] / tot) * n;
      est[x] -= frac;
      s.estimates[to][x] += frac;
    }
  }
  normalizeEstimate(s, from);
  normalizeEstimate(s, to);
}

function rand(s: GameState): number {
  const [v, ns] = nextRandom(s.rng);
  s.rng = ns;
  return v;
}

function log(s: GameState, text: string, kind?: GameState['log'][number]['kind'], player: number | null = s.current) {
  s.log.push({ turn: s.turn, player, text, kind });
  if (s.log.length > 400) s.log.splice(0, s.log.length - 400);
}

const fmt = (c: Partial<ResourceCounts>) =>
  RESOURCES.filter((r) => (c[r] ?? 0) > 0)
    .map((r) => `${c[r]} ${r}`)
    .join(', ');

function updateLongestRoad(board: Board, s: GameState) {
  const lengths = s.players.map((p) => longestRoadLength(board, s, p.id));
  s.players.forEach((p, i) => (p.longestRoad = lengths[i]));
  const before = s.longestRoadOwner;
  const max = Math.max(...lengths);
  let owner = before;
  if (before !== null && lengths[before] >= 5 && lengths[before] >= max) {
    owner = before; // holder keeps when still longest or tied
  } else {
    const leaders = lengths.map((l, i) => (l === max && max >= 5 ? i : -1)).filter((i) => i >= 0);
    owner = leaders.length === 1 ? leaders[0] : null;
  }
  if (owner !== before) {
    s.longestRoadOwner = owner;
    s.events.push({ type: 'award', what: 'longestRoad', player: owner });
    if (owner !== null) log(s, `${s.players[owner].name} takes the Longest Road (${lengths[owner]}).`, 'system', owner);
    else log(s, `The Longest Road card is set aside (tie or broken road).`, 'system', null);
  }
}

function updateLargestArmy(s: GameState, pid: number) {
  const k = s.players[pid].knightsPlayed;
  const owner = s.largestArmyOwner;
  if (k >= 3 && (owner === null || (owner !== pid && k > s.players[owner].knightsPlayed))) {
    s.largestArmyOwner = pid;
    s.events.push({ type: 'award', what: 'largestArmy', player: pid });
    log(s, `${s.players[pid].name} takes the Largest Army (${k} knights).`, 'system', pid);
  }
}

function checkWin(s: GameState) {
  if (s.winner !== null || isSetupPhase(s)) return;
  const vp = totalVP(s, s.current);
  if (vp >= s.vpToWin) {
    s.winner = s.current;
    s.phase = 'gameOver';
    s.events.push({ type: 'win', player: s.current });
    log(s, `${s.players[s.current].name} wins with ${vp} victory points!`, 'win');
  }
}

export function emptyStats(n: number): GameStats {
  return {
    rolls: Array(13).fill(0),
    rollsBy: Array.from({ length: n }, () => Array(13).fill(0)),
    produced: Array(n).fill(0),
    blocked: Array(n).fill(0),
    robberMoves: [],
    steals: Array.from({ length: n }, () => Array(n).fill(0)),
    discarded: Array(n).fill(0),
  };
}

/** Statistics for a game (older saves without statistics get an empty record). */
export function statsOf(s: GameState): GameStats {
  if (!s.stats) s.stats = emptyStats(s.players.length);
  return s.stats;
}

function produce(board: Board, s: GameState, roll: number) {
  const st = statsOf(s);
  // Seafarers gold fields: each building owes free resources of the owner's choice
  for (const h of board.hexes) {
    if (h.terrain !== 'gold' || h.number !== roll || h.id === s.robberHex) continue;
    for (const v of h.vertices) {
      const b = s.buildings[v];
      if (!b) continue;
      s.pendingGold ??= {};
      s.pendingGold[b.owner] = (s.pendingGold[b.owner] ?? 0) + (b.type === 'city' ? 2 : 1);
    }
  }
  // production blocked by the robber
  const rh = board.hexes[s.robberHex];
  if (rh && rh.number === roll && TERRAIN_RESOURCE[rh.terrain]) {
    for (const v of rh.vertices) {
      const b = s.buildings[v];
      if (b) st.blocked[b.owner] += b.type === 'city' ? 2 : 1;
    }
  }
  const owed: Record<Resource, Map<number, number>> = {
    brick: new Map(),
    lumber: new Map(),
    wool: new Map(),
    grain: new Map(),
    ore: new Map(),
  };
  const hexOf: Record<Resource, number[]> = { brick: [], lumber: [], wool: [], grain: [], ore: [] };
  for (const h of board.hexes) {
    if (h.number !== roll || h.id === s.robberHex) continue;
    const r = TERRAIN_RESOURCE[h.terrain];
    if (!r) continue;
    hexOf[r].push(h.id);
    for (const v of h.vertices) {
      const b = s.buildings[v];
      if (!b) continue;
      owed[r].set(b.owner, (owed[r].get(b.owner) ?? 0) + (b.type === 'city' ? 2 : 1));
    }
  }
  const parts: string[] = [];
  for (const r of RESOURCES) {
    const m = owed[r];
    if (m.size === 0) continue;
    const total = [...m.values()].reduce((a, b) => a + b, 0);
    if (total > s.bank[r]) {
      if (m.size === 1) {
        const [pid] = [...m.keys()];
        const amt = s.bank[r];
        gain(s, pid, r, amt);
        statsOf(s).produced[pid] += amt;
        if (amt > 0) s.events.push({ type: 'produce', player: pid, resource: r, amount: amt, hex: hexOf[r][0] });
        parts.push(`bank short of ${r}: ${s.players[pid].name} gets ${amt}`);
      } else {
        parts.push(`bank short of ${r}: nobody receives it`);
      }
      continue;
    }
    for (const [pid, amt] of m) {
      gain(s, pid, r, amt);
      statsOf(s).produced[pid] += amt;
      const hex = hexOf[r].find((h) => board.hexes[h].vertices.some((v) => s.buildings[v]?.owner === pid)) ?? hexOf[r][0];
      s.events.push({ type: 'produce', player: pid, resource: r, amount: amt, hex });
    }
  }
  if (parts.length) log(s, parts.join('; '), 'roll', null);
}

function beginRobber(board: Board, s: GameState, returnPhase: GameState['phase']) {
  s.phaseAfterRobber = returnPhase;
  s.phase = 'robber';
}

function finishRobberMove(board: Board, s: GameState, owners: number[] = playersOnHex(board, s, s.robberHex)) {
  const cands = owners.filter((p) => p !== s.current && handSize(s.players[p]) > 0);
  if (cands.length === 0) {
    s.phase = s.phaseAfterRobber;
  } else if (cands.length === 1) {
    doSteal(s, cands[0]);
    s.phase = s.phaseAfterRobber;
  } else {
    s.stealCandidates = cands;
    s.phase = 'steal';
  }
}

function doSteal(s: GameState, victim: number) {
  const p = s.players[victim];
  const total = handSize(p);
  if (total === 0) return;
  let k = Math.floor(rand(s) * total);
  let res: Resource = 'brick';
  for (const r of RESOURCES) {
    if (k < p.resources[r]) {
      res = r;
      break;
    }
    k -= p.resources[r];
  }
  transfer(s, victim, s.current, res, 1, false);
  statsOf(s).steals[s.current][victim]++;
  s.events.push({ type: 'steal', thief: s.current, victim, resource: res });
  log(s, `${s.players[s.current].name} steals a card from ${p.name}.`, 'robber');
}

// ---------------------------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------------------------

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

export function clone(state: GameState): GameState {
  return structuredClone(state);
}

/** `actor` is the player taking the action (needed for discards by non-current players). */
export function applyAction(board: Board, state: GameState, action: Action, actor: number = state.current): GameState {
  assert(state.phase !== 'gameOver', 'Game is over');
  const s = clone(state);
  s.events = [];
  const pid = s.current;
  const me = s.players[pid];
  if (action.type !== 'discard' && action.type !== 'chooseGold') assert(actor === pid, 'Not your turn');

  switch (action.type) {
    case 'placeSettlement': {
      assert(s.phase === 'setupSettlement', 'Not in setup');
      assert(legalSetupSettlements(board, s).includes(action.vertex), 'Illegal settlement location');
      s.buildings[action.vertex] = { owner: pid, type: 'settlement' };
      me.settlementsLeft--;
      s.setupLastSettlement = action.vertex;
      if (board.seafarers) {
        const isl = vertexIsland(board, action.vertex);
        if (!s.homeIslands![pid].includes(isl)) s.homeIslands![pid].push(isl);
      }
      s.events.push({ type: 'build', what: 'settlement', player: pid, at: action.vertex });
      const second = s.setupOrder.length <= s.players.length;
      if (second) {
        const got: Partial<ResourceCounts> = {};
        for (const h of board.vertices[action.vertex].hexes) {
          const r = TERRAIN_RESOURCE[board.hexes[h].terrain];
          if (r) {
            gain(s, pid, r, 1);
            got[r] = (got[r] ?? 0) + 1;
            s.events.push({ type: 'produce', player: pid, resource: r, amount: 1, hex: h });
          }
        }
        log(s, `${me.name} places a second settlement${Object.keys(got).length ? ` and receives ${fmt(got)}` : ''}.`, 'build');
        const gold = board.vertices[action.vertex].hexes.filter((h) => board.hexes[h].terrain === 'gold').length;
        if (gold) {
          s.pendingGold = { [pid]: gold };
          s.phaseAfterGold = 'setupRoad';
          s.phase = 'gold';
          break;
        }
      } else log(s, `${me.name} places a settlement.`, 'build');
      s.phase = 'setupRoad';
      break;
    }
    case 'placeRoad': {
      assert(s.phase === 'setupRoad', 'Not in setup');
      if (action.ship) {
        assert(legalSetupShips(board, s).includes(action.edge), 'Ship must touch the settlement just placed, on a sea edge');
        s.ships![action.edge] = pid;
        me.shipsLeft = (me.shipsLeft ?? 15) - 1;
        s.events.push({ type: 'build', what: 'ship', player: pid, at: action.edge });
        explore(board, s, pid, action.edge);
        numberNewLand(board, s, pid, action.edge);
      } else {
        assert(legalSetupRoads(board, s).includes(action.edge), 'Road must touch the settlement just placed');
        s.roads[action.edge] = pid;
        me.roadsLeft--;
        s.events.push({ type: 'build', what: 'road', player: pid, at: action.edge });
        explore(board, s, pid, action.edge);
        numberNewLand(board, s, pid, action.edge);
      }
      s.setupOrder.shift();
      s.setupLastSettlement = null;
      if (s.setupOrder.length) {
        s.current = s.setupOrder[0];
        s.phase = 'setupSettlement';
      } else {
        // Starting player (first in round one) begins.
        s.current = s.players.length ? state.setupOrder[0] : 0;
        s.phase = 'roll';
        s.turn = 1;
        updateLongestRoad(board, s);
        log(s, `Setup complete. ${s.players[s.current].name} rolls first.`, 'system', null);
      }
      break;
    }
    case 'roll': {
      assert(s.phase === 'roll', 'Cannot roll now');
      let d1: number, d2: number;
      if (action.forced) {
        [d1, d2] = action.forced;
        assert([d1, d2].every((d) => Number.isInteger(d) && d >= 1 && d <= 6), 'Bad dice');
      } else {
        d1 = 1 + Math.floor(rand(s) * 6);
        d2 = 1 + Math.floor(rand(s) * 6);
      }
      s.dice = [d1, d2];
      s.hasRolled = true;
      const sum = d1 + d2;
      statsOf(s).rolls[sum]++;
      statsOf(s).rollsBy[pid][sum]++;
      if (action.engine) {
        const e = (statsOf(s).diceEngines ??= { seeded: 0, true: 0 });
        e[action.engine === 'true' ? 'true' : 'seeded']++;
      }
      s.events.push({ type: 'roll', dice: [d1, d2] });
      log(s, `${me.name} rolls ${sum}.`, 'roll');
      if (sum === 7) {
        s.pendingDiscards = {};
        for (const p of s.players) {
          const n = handSize(p);
          if (n > 7) s.pendingDiscards[p.id] = Math.floor(n / 2);
        }
        if (Object.keys(s.pendingDiscards).length) s.phase = 'discard';
        else beginRobber(board, s, 'main');
        s.phaseAfterRobber = 'main';
      } else {
        produce(board, s, sum);
        s.phase = 'main';
        if (s.pendingGold && Object.keys(s.pendingGold).length) {
          s.phaseAfterGold = 'main';
          s.phase = 'gold';
          log(s, `Gold! ${Object.entries(s.pendingGold).map(([p, n]) => `${s.players[Number(p)].name} chooses ${n}`).join(', ')}.`, 'roll', null);
        }
      }
      break;
    }
    case 'discard': {
      assert(s.phase === 'discard', 'No discard pending');
      const need = s.pendingDiscards[action.player];
      assert(need !== undefined, 'This player does not need to discard');
      assert(totalCards(action.cards) === need, `Must discard exactly ${need}`);
      const p = s.players[action.player];
      for (const r of RESOURCES) assert((action.cards[r] ?? 0) <= p.resources[r] && (action.cards[r] ?? 0) >= 0, 'Not enough cards');
      pay(s, action.player, action.cards);
      statsOf(s).discarded[action.player] += need;
      delete s.pendingDiscards[action.player];
      s.events.push({ type: 'discard', player: action.player, count: need });
      log(s, `${p.name} discards ${fmt(action.cards)}.`, 'robber', action.player);
      if (Object.keys(s.pendingDiscards).length === 0) beginRobber(board, s, 'main');
      break;
    }
    case 'moveRobber': {
      assert(s.phase === 'robber', 'Cannot move the robber now');
      assert(legalRobberHexes(board, s).includes(action.hex), 'Illegal robber hex');
      s.robberHex = action.hex;
      statsOf(s).robberMoves.push({ by: pid, hex: action.hex, turn: s.turn, knight: !!s.robberByKnight });
      s.robberByKnight = false;
      s.events.push({ type: 'robber', hex: action.hex });
      log(s, `${me.name} moves the robber.`, 'robber');
      finishRobberMove(board, s);
      break;
    }
    case 'steal': {
      assert(s.phase === 'steal' && s.stealCandidates.includes(action.victim), 'Illegal steal');
      doSteal(s, action.victim);
      s.stealCandidates = [];
      s.phase = s.phaseAfterRobber;
      break;
    }
    case 'buildRoad': {
      const free = s.phase === 'roadBuilding';
      assert(s.phase === 'main' || free, 'Cannot build now');
      assert(legalRoads(board, s, pid).includes(action.edge), 'Illegal road');
      if (!free) {
        assert(canAfford(me, COSTS.road), 'Cannot afford a road');
        pay(s, pid, COSTS.road);
      }
      s.roads[action.edge] = pid;
      me.roadsLeft--;
      s.events.push({ type: 'build', what: 'road', player: pid, at: action.edge });
      log(s, `${me.name} builds a road${free ? ' (Road Building)' : ''}.`, 'build');
      explore(board, s, pid, action.edge);
        numberNewLand(board, s, pid, action.edge);
      updateLongestRoad(board, s);
      if (free) {
        s.roadBuildingLeft--;
        if (s.roadBuildingLeft <= 0 || (legalRoads(board, s, pid).length === 0 && legalShips(board, s, pid).length === 0)) {
          s.roadBuildingLeft = 0;
          s.phase = s.phaseAfterRobber;
        }
      }
      break;
    }
    case 'endRoadBuilding': {
      assert(s.phase === 'roadBuilding', 'Not building roads');
      s.roadBuildingLeft = 0;
      s.phase = s.phaseAfterRobber;
      break;
    }
    case 'buildSettlement': {
      assert(s.phase === 'main', 'Cannot build now');
      assert(legalSettlements(board, s, pid).includes(action.vertex), 'Illegal settlement location');
      assert(canAfford(me, COSTS.settlement), 'Cannot afford a settlement');
      pay(s, pid, COSTS.settlement);
      s.buildings[action.vertex] = { owner: pid, type: 'settlement' };
      me.settlementsLeft--;
      s.events.push({ type: 'build', what: 'settlement', player: pid, at: action.vertex });
      log(s, `${me.name} builds a settlement.`, 'build');
      if (board.seafarers && board.seafarers.islandBonusVP > 0) {
        const isl = vertexIsland(board, action.vertex);
        if (!s.homeIslands![pid].includes(isl) && !s.bonusIslands![pid].includes(isl)) {
          s.bonusIslands![pid].push(isl);
          s.specialVP![pid] += board.seafarers.islandBonusVP;
          s.events.push({ type: 'islandBonus', player: pid, vp: board.seafarers.islandBonusVP });
          log(s, `${me.name} settles a new island: +${board.seafarers.islandBonusVP} VP!`, 'build');
        }
      }
      updateLongestRoad(board, s);
      break;
    }
    case 'buildCity': {
      assert(s.phase === 'main', 'Cannot build now');
      assert(legalCities(s, pid).includes(action.vertex), 'Illegal city location');
      assert(canAfford(me, COSTS.city), 'Cannot afford a city');
      pay(s, pid, COSTS.city);
      s.buildings[action.vertex] = { owner: pid, type: 'city' };
      me.citiesLeft--;
      me.settlementsLeft++;
      s.events.push({ type: 'build', what: 'city', player: pid, at: action.vertex });
      log(s, `${me.name} upgrades to a city.`, 'build');
      break;
    }
    case 'buyDev': {
      assert(s.phase === 'main', 'Cannot buy now');
      assert(s.devDeck.length > 0, 'No development cards left');
      assert(canAfford(me, COSTS.dev), 'Cannot afford a development card');
      pay(s, pid, COSTS.dev);
      const card = s.devDeck.shift()!;
      me.devCards.push({ type: card, boughtTurn: s.turn });
      s.events.push({ type: 'devBought', player: pid });
      log(s, `${me.name} buys a development card.`, 'dev');
      break;
    }
    case 'playKnight':
    case 'playRoadBuilding':
    case 'playYearOfPlenty':
    case 'playMonopoly': {
      const type: DevCardType =
        action.type === 'playKnight' ? 'knight' : action.type === 'playRoadBuilding' ? 'roadBuilding' : action.type === 'playYearOfPlenty' ? 'yearOfPlenty' : 'monopoly';
      assert(playableDevCards(s, pid).includes(type), 'You cannot play that card now');
      const idx = me.devCards.findIndex((c) => c.type === type && c.boughtTurn < s.turn);
      me.devCards.splice(idx, 1);
      me.playedDevThisTurn = true;
      s.events.push({ type: 'devPlayed', player: pid, card: type });
      const returnPhase = s.phase; // 'roll' or 'main'
      if (action.type === 'playKnight') {
        me.knightsPlayed++;
        s.robberByKnight = true;
        log(s, `${me.name} plays a Knight.`, 'dev');
        updateLargestArmy(s, pid);
        beginRobber(board, s, returnPhase);
      } else if (action.type === 'playRoadBuilding') {
        log(s, `${me.name} plays Road Building.`, 'dev');
        s.roadBuildingLeft = Math.min(2, me.roadsLeft + (me.shipsLeft ?? 0));
        s.phaseAfterRobber = returnPhase;
        s.phase = s.roadBuildingLeft > 0 && (legalRoads(board, s, pid).length > 0 || legalShips(board, s, pid).length > 0) ? 'roadBuilding' : returnPhase;
      } else if (action.type === 'playYearOfPlenty') {
        const [a, b] = action.resources;
        const need: Partial<ResourceCounts> = {};
        need[a] = (need[a] ?? 0) + 1;
        need[b] = (need[b] ?? 0) + 1;
        for (const r of RESOURCES) assert(s.bank[r] >= (need[r] ?? 0), `The bank has no ${r} left`);
        gain(s, pid, a, 1);
        gain(s, pid, b, 1);
        log(s, `${me.name} plays Year of Plenty: ${fmt(need)}.`, 'dev');
      } else {
        const r = action.resource;
        let got = 0;
        for (const p of s.players) {
          if (p.id === pid) continue;
          const n = p.resources[r];
          if (n > 0) {
            transfer(s, p.id, pid, r, n, true);
            got += n;
          }
          s.estimates[p.id][r] = 0;
          normalizeEstimate(s, p.id);
        }
        log(s, `${me.name} plays Monopoly on ${r} and collects ${got}.`, 'dev');
      }
      break;
    }
    case 'bankTrade': {
      assert(s.phase === 'main', 'Trade only after rolling');
      const count = action.count ?? 1;
      assert(action.give !== action.get, 'Cannot trade like resources');
      const ratio = tradeRatios(board, s, pid)[action.give];
      const giveN = ratio * count;
      assert(me.resources[action.give] >= giveN, 'Not enough cards');
      assert(s.bank[action.get] >= count, 'The bank has run out of that resource');
      pay(s, pid, { [action.give]: giveN });
      gain(s, pid, action.get, count);
      s.events.push({ type: 'trade', a: pid, b: 'bank' });
      log(s, `${me.name} trades ${giveN} ${action.give} for ${count} ${action.get} (${ratio}:1).`, 'trade');
      break;
    }
    case 'playerTrade': {
      assert(s.phase === 'main', 'Trade only after rolling');
      const partner = s.players[action.partner];
      assert(partner && partner.id !== pid, 'Invalid trade partner');
      assert(totalCards(action.give) > 0 && totalCards(action.get) > 0, 'Gifts are not allowed');
      for (const r of RESOURCES) {
        assert(!((action.give[r] ?? 0) > 0 && (action.get[r] ?? 0) > 0), 'Cannot trade like resources');
        assert(me.resources[r] >= (action.give[r] ?? 0), `${me.name} lacks ${r}`);
        assert(partner.resources[r] >= (action.get[r] ?? 0), `${partner.name} lacks ${r}`);
      }
      for (const r of RESOURCES) {
        transfer(s, pid, partner.id, r, action.give[r] ?? 0, true);
        transfer(s, partner.id, pid, r, action.get[r] ?? 0, true);
      }
      s.tradesThisTurn++;
      s.events.push({ type: 'trade', a: pid, b: partner.id });
      log(s, `${me.name} trades ${fmt(action.give)} to ${partner.name} for ${fmt(action.get)}.`, 'trade');
      break;
    }
    case 'endTurn': {
      assert(s.phase === 'main', 'Finish your turn actions first');
      me.playedDevThisTurn = false;
      s.shipMovedThisTurn = false;
      s.shipsBuiltThisTurn = [];
      s.current = (pid + 1) % s.players.length;
      s.phase = 'roll';
      s.hasRolled = false;
      s.dice = null;
      s.turn++;
      s.tradesThisTurn = 0;
      break;
    }
    case 'buildShip': {
      const free = s.phase === 'roadBuilding';
      assert(board.seafarers, 'There are no ships in this scenario');
      assert(s.phase === 'main' || free, 'Cannot build now');
      assert(legalShips(board, s, pid).includes(action.edge), 'Illegal ship position');
      if (!free) {
        assert(canAfford(me, COSTS.ship), 'Cannot afford a ship');
        pay(s, pid, COSTS.ship);
      }
      s.ships![action.edge] = pid;
      me.shipsLeft = (me.shipsLeft ?? 15) - 1;
      (s.shipsBuiltThisTurn ??= []).push(action.edge);
      s.events.push({ type: 'build', what: 'ship', player: pid, at: action.edge });
      log(s, `${me.name} builds a ship${free ? ' (Road Building)' : ''}.`, 'build');
      explore(board, s, pid, action.edge);
        numberNewLand(board, s, pid, action.edge);
      updateLongestRoad(board, s);
      if (free) {
        s.roadBuildingLeft--;
        if (s.roadBuildingLeft <= 0 || (legalRoads(board, s, pid).length === 0 && legalShips(board, s, pid).length === 0)) {
          s.roadBuildingLeft = 0;
          s.phase = s.phaseAfterRobber;
        }
      }
      break;
    }
    case 'moveShip': {
      assert(s.phase === 'main', 'Cannot move ships now');
      assert(movableShips(board, s, pid).includes(action.from), 'That ship cannot move');
      assert(shipMoveTargets(board, s, pid, action.from).includes(action.to), 'Illegal ship destination');
      delete s.ships![action.from];
      s.ships![action.to] = pid;
      s.shipMovedThisTurn = true;
      s.events.push({ type: 'shipMoved', player: pid, from: action.from, to: action.to });
      log(s, `${me.name} moves a ship.`, 'build');
      explore(board, s, pid, action.to);
      numberNewLand(board, s, pid, action.to);
      updateLongestRoad(board, s);
      break;
    }
    case 'movePirate': {
      assert(s.phase === 'robber', 'Cannot move the pirate now');
      assert(legalPirateHexes(board, s).includes(action.hex), 'Illegal pirate hex');
      s.pirateHex = action.hex;
      (statsOf(s).pirateMoves ??= []).push({ by: pid, hex: action.hex, turn: s.turn, knight: !!s.robberByKnight });
      s.robberByKnight = false;
      s.events.push({ type: 'pirate', hex: action.hex });
      log(s, `${me.name} moves the pirate.`, 'robber');
      finishRobberMove(board, s, shipOwnersOnHex(board, s, action.hex));
      break;
    }
    case 'chooseGold': {
      assert(s.phase === 'gold', 'No gold to choose');
      const need = s.pendingGold?.[action.player];
      assert(need !== undefined, 'This player has no gold to choose');
      const canTake = Math.min(need, totalCards(s.bank)); // the bank may be running out
      assert(totalCards(action.cards) === canTake, `Choose exactly ${canTake}`);
      for (const r of RESOURCES) assert((action.cards[r] ?? 0) >= 0 && (action.cards[r] ?? 0) <= s.bank[r], `The bank has not enough ${r}`);
      for (const r of RESOURCES) gain(s, action.player, r, action.cards[r] ?? 0);
      statsOf(s).produced[action.player] += canTake;
      delete s.pendingGold![action.player];
      log(s, `${s.players[action.player].name} takes ${fmt(action.cards)} from a gold field.`, 'roll', action.player);
      if (Object.keys(s.pendingGold!).length === 0) s.phase = s.phaseAfterGold ?? 'main';
      break;
    }
    default:
      throw new Error(`Unknown action ${(action as Action).type}`);
  }
  goldAfterExplore(s);
  checkWin(s);
  return s;
}
