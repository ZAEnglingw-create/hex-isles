// Taking back moves within your own turn. Only moves that reveal nothing new can be undone
// (building, moving a ship, bank trades); anything involving chance or other players (dice,
// development cards, robber, steals, agreed trades, exploring fog) locks in everything before it.
// Used by the offline game (src/ui/app.ts) and the server (server/room.ts) alike.
import type { Action, GameState } from './types';

const UNDOABLE = new Set<Action['type']>(['placeSettlement', 'buildRoad', 'buildSettlement', 'buildCity', 'buildShip', 'moveShip', 'bankTrade']);

/** Can the player take back `action`, given the state before and after it? */
export function undoable(action: Action, before: GameState, after: GameState): boolean {
  if (!UNDOABLE.has(action.type)) return false;
  if (after.current !== before.current) return false; // the turn moved on (setup)
  if (after.phase === 'gameOver' || after.phase === 'gold') return false; // a win, or a gold field to choose from
  if (after.events.some((e) => e.type === 'discover' || e.type === 'numberPlaced')) return false; // fog turned over, or a number disc placed
  return true;
}

/** The states to go back to during one player's turn. */
export class UndoHistory {
  private seat = -1;
  private turn = -1;
  private states: GameState[] = [];

  /** Call after every applied action. */
  record(action: Action, before: GameState, after: GameState, actor: number) {
    if (actor === before.current && undoable(action, before, after)) {
      if (this.seat !== actor || this.turn !== before.turn) this.clear();
      this.seat = actor;
      this.turn = before.turn;
      this.states.push(before);
      if (this.states.length > 60) this.states.shift();
    } else this.clear();
  }

  /** Can `seat` undo now (in `state`)? */
  canUndo(state: GameState, seat: number): boolean {
    return this.states.length > 0 && this.seat === seat && state.current === seat && state.turn === this.turn;
  }

  /** The state before the last undoable move (removes it from the history). */
  undo(state: GameState, seat: number): GameState {
    if (!this.canUndo(state, seat)) throw new Error('Nothing to undo');
    const prev = this.states.pop()!;
    return { ...prev, events: [] };
  }

  clear() {
    this.states = [];
    this.seat = -1;
    this.turn = -1;
  }
}
