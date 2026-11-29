// Headless game loop used by the simulator and tests: all seats are computer players.
import { applyAction, totalVP } from '../engine/rules';
import type { Board, GameState, PlayerConfig } from '../engine/types';
import { createGame, type GameOptions } from '../engine/rules';
import { botAcceptsTrade, botChooseGold, botDiscard, botMove, newMemory, type BotMemory } from './bot';
import { searchMove } from './montecarlo';

export interface SimResult {
  winner: number | null;
  turns: number;
  vp: number[];
  actions: number;
  errors: string[];
  state: GameState;
}

export function runBotGame(board: Board, configs: PlayerConfig[], seed: number, maxTurns = 400, opts: Partial<GameOptions> = {}): SimResult {
  let state = createGame(board, configs, { seed, ...opts });
  const mems: BotMemory[] = configs.map((_, i) => newMemory(seed * 31 + i));
  const errors: string[] = [];
  let actions = 0;
  let perTurn = 0;
  let lastTurn = -1;
  while (state.phase !== 'gameOver' && state.turn <= maxTurns) {
    if (state.turn !== lastTurn) {
      lastTurn = state.turn;
      perTurn = 0;
    }
    perTurn++;
    actions++;
    try {
      if (state.phase === 'gold') {
        const pid = Number(Object.keys(state.pendingGold ?? {})[0]);
        state = applyAction(board, state, { type: 'chooseGold', player: pid, cards: botChooseGold(board, state, pid, mems[pid]) }, pid);
        continue;
      }
      if (state.phase === 'discard') {
        const pid = Number(Object.keys(state.pendingDiscards)[0]);
        state = applyAction(board, state, { type: 'discard', player: pid, cards: botDiscard(board, state, pid, mems[pid]) }, pid);
        continue;
      }
      const pid = state.current;
      if (perTurn > 80 && state.phase === 'main') {
        errors.push(`turn ${state.turn}: action limit reached`);
        state = applyAction(board, state, { type: 'endTurn' });
        continue;
      }
      // Experimental Monte Carlo search (not used in the game): SEARCH=1 npx tsx sim/simulate.ts ...
      const useSearch = state.players[pid].level === 'hard' && !!process.env.SEARCH;
      const mv = useSearch ? searchMove(board, state, pid, mems[pid]) : botMove(board, state, pid, mems[pid]);
      if (mv.kind === 'offer') {
        const taker = mv.to.find((o) => botAcceptsTrade(board, state, o, pid, mv.get, mv.give, mems[o]));
        if (taker !== undefined) state = applyAction(board, state, { type: 'playerTrade', partner: taker, give: mv.give, get: mv.get });
        continue;
      }
      state = applyAction(board, state, mv.action);
    } catch (e) {
      errors.push(`turn ${state.turn} phase ${state.phase}: ${(e as Error).message}`);
      if (errors.length > 20) break;
      // recover: try to end the turn
      try {
        if (state.phase === 'main') state = applyAction(board, state, { type: 'endTurn' });
        else if (state.phase === 'roadBuilding') state = applyAction(board, state, { type: 'endRoadBuilding' });
        else break;
      } catch {
        break;
      }
    }
  }
  return { winner: state.winner, turns: state.turn, vp: state.players.map((p) => totalVP(state, p.id)), actions, errors, state };
}
