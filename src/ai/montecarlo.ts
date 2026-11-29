// EXPERIMENTAL Monte Carlo look-ahead (simulator only; measured no stronger than the heuristic
// Hard bot, so the game does not use it yet). For a decision, the top candidate moves (from the
// heuristic) are each tried in many simulated futures ("rollouts"). Hidden information is
// re-sampled for every rollout (dice, development deck order, opponents' unknown cards), so
// the bot never peeks at anything a human could not know.
import { applyAction, totalVP } from '../engine/rules';
declare const process: { env: Record<string, string | undefined> } | undefined;
import { Rng } from '../engine/rng';
import { RESOURCES, emptyCounts, type Action, type Board, type GameState, type ResourceCounts } from '../engine/types';
import { botAcceptsTrade, botChooseGold, botDiscard, botMove, candidateMoves, incomeOf, newMemory, type BotMemory, type BotMove } from './bot';

export interface MCOptions {
  rollouts: number; // per candidate
  horizonTurns: number; // how many player-turns to simulate before scoring
  timeBudgetMs?: number;
}

/** Re-sample everything the deciding player cannot see. */
export function determinize(state: GameState, pid: number, rng: Rng): GameState {
  const s = structuredClone(state);
  s.rng = (rng.next() * 0xffffffff) >>> 0;
  // unknown dev deck = deck + opponents' dev cards; reshuffle and redeal opponents' cards
  const pool = [...s.devDeck];
  for (const p of s.players) if (p.id !== pid) for (const c of p.devCards) pool.push(c.type);
  rng.shuffle(pool);
  for (const p of s.players) {
    if (p.id === pid) continue;
    p.devCards = p.devCards.map((c) => ({ ...c, type: pool.pop()! }));
  }
  s.devDeck = pool;
  // opponents' hands: sample a hand of the right size from the public estimate
  for (const p of s.players) {
    if (p.id === pid) continue;
    const n = RESOURCES.reduce((t, r) => t + p.resources[r], 0);
    const est = s.estimates[p.id];
    const hand: ResourceCounts = emptyCounts();
    const tot = RESOURCES.reduce((t, r) => t + est[r], 0);
    for (let i = 0; i < n; i++) {
      let x = rng.next() * (tot || 1);
      let pick = RESOURCES[rng.int(5)];
      if (tot > 0)
        for (const r of RESOURCES) {
          if (x < est[r]) {
            pick = r;
            break;
          }
          x -= est[r];
        }
      hand[pick]++;
    }
    // keep the bank consistent
    for (const r of RESOURCES) s.bank[r] += p.resources[r] - hand[r];
    p.resources = hand;
  }
  // rollouts use the fast medium policy for everyone
  for (const p of s.players) {
    p.isAI = true;
    p.level = 'medium';
  }
  return s;
}

function score(board: Board, s: GameState, pid: number): number {
  const val = (p: number) => {
    if (s.winner === p) return 100;
    const inc = incomeOf(board, s, p);
    const income = RESOURCES.reduce((t, r) => t + inc[r], 0);
    const pl = s.players[p];
    const hand = RESOURCES.reduce((t, r) => t + pl.resources[r], 0);
    return totalVP(s, p) * 1.0 + income * 4.5 + pl.devCards.length * 0.35 + Math.min(hand, 7) * 0.12 + pl.longestRoad * 0.05;
  };
  const mine = val(pid);
  let best = -Infinity;
  for (const p of s.players) if (p.id !== pid) best = Math.max(best, val(p.id));
  if (s.winner !== null) return s.winner === pid ? 1 : 0;
  // squash the lead into a 0..1 win estimate
  return 1 / (1 + Math.exp(-(mine - best) * 0.9));
}

/** Play from `s` until absolute turn `stopAtTurn` with the medium policy. */
function rollout(board: Board, s: GameState, stopAtTurn: number, mems: BotMemory[]): GameState {
  const endTurn = stopAtTurn;
  let guard = 0;
  while (s.phase !== 'gameOver' && s.turn < endTurn && guard++ < 2000) {
    try {
      if (s.phase === 'gold') {
        const p = Number(Object.keys(s.pendingGold ?? {})[0]);
        s = applyAction(board, s, { type: 'chooseGold', player: p, cards: botChooseGold(board, s, p, mems[p]) }, p);
        continue;
      }
      if (s.phase === 'discard') {
        const p = Number(Object.keys(s.pendingDiscards)[0]);
        s = applyAction(board, s, { type: 'discard', player: p, cards: botDiscard(board, s, p, mems[p]) }, p);
        continue;
      }
      const mv = botMove(board, s, s.current, mems[s.current]);
      if (mv.kind === 'offer') {
        const taker = mv.to.find((o) => botAcceptsTrade(board, s, o, s.current, mv.get, mv.give, mems[o]));
        if (taker !== undefined) s = applyAction(board, s, { type: 'playerTrade', partner: taker, give: mv.give, get: mv.get });
        continue;
      }
      s = applyAction(board, s, mv.action);
    } catch {
      if (s.phase === 'main') s = applyAction(board, s, { type: 'endTurn' });
      else break;
    }
  }
  return s;
}

/** Evaluate candidate actions by rollouts; returns the best one. */
export function monteCarloChoose(board: Board, state: GameState, pid: number, candidates: Action[], opts: MCOptions, seed: number): Action {
  if (candidates.length <= 1) return candidates[0];
  const rng = new Rng(seed);
  const totals = candidates.map(() => 0);
  const counts = candidates.map(() => 0);
  const start = Date.now();
  for (let r = 0; r < opts.rollouts; r++) {
    // same determinization for every candidate in this round (common random numbers)
    const base = determinize(state, pid, rng);
    const roundSeed = rng.int(1e9);
    for (let c = 0; c < candidates.length; c++) {
      let s: GameState;
      try {
        s = applyAction(board, base, candidates[c]);
      } catch {
        totals[c] -= 1;
        counts[c]++;
        continue;
      }
      const mems = s.players.map((_, i) => newMemory(roundSeed + i));
      // every candidate is simulated to the same absolute turn (fair comparison)
      s = rollout(board, s, state.turn + opts.horizonTurns, mems);
      totals[c] += score(board, s, pid);
      counts[c]++;
    }
    if (opts.timeBudgetMs && Date.now() - start > opts.timeBudgetMs && r >= 3) break;
  }
  let best = 0;
  for (let c = 1; c < candidates.length; c++) if (totals[c] / counts[c] > totals[best] / counts[best]) best = c;
  return candidates[best];
}


export interface HardBotOptions {
  setup: MCOptions;
  robber: MCOptions;
  main: MCOptions;
}

export const HARD_SEARCH: HardBotOptions = {
  setup: { rollouts: 24, horizonTurns: 30, timeBudgetMs: 2500 },
  robber: { rollouts: 16, horizonTurns: 6, timeBudgetMs: 700 },
  main: { rollouts: 14, horizonTurns: 12, timeBudgetMs: 900 },
};

/**
 * Hard-bot move: heuristic for routine steps, Monte Carlo look-ahead for the decisions that
 * matter most (starting settlements, robber placement, and what to spend cards on).
 */
export function searchMove(board: Board, state: GameState, pid: number, mem: BotMemory, opts: HardBotOptions = HARD_SEARCH): BotMove {
  const heuristic = botMove(board, state, pid, mem);
  const phase = state.phase;
  if (phase !== 'setupSettlement' && phase !== 'robber' && phase !== 'main') return heuristic;
  const only = typeof process !== 'undefined' ? process.env.MC_PHASES : undefined;
  if (only && !only.split(',').includes(phase)) return heuristic;
  if (heuristic.kind === 'offer') return heuristic;
  const a = heuristic.action;
  if (a.type.startsWith('play')) return heuristic; // dev-card timing handled by heuristics
  const cands = candidateMoves(board, state, pid, mem);
  if (!cands.some((c) => JSON.stringify(c) === JSON.stringify(a))) cands.unshift(a);
  if (cands.length < 2) return heuristic;
  const o = phase === 'setupSettlement' ? opts.setup : phase === 'robber' ? opts.robber : opts.main;
  return { kind: 'action', action: monteCarloChoose(board, state, pid, cands, o, mem.rng.int(1e9)) };
}
