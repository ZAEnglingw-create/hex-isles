// Two dice engines, and a fair choice between them for every roll.
//
// Engine 1 ("seeded"): the game's own generator (mulberry32 in GameState.rng). Reproducible,
//   which the simulator and the tests rely on.
// Engine 2 ("true"): true randomness from the operating system's entropy source
//   (crypto.getRandomValues, the same source used for security keys). It has no seed and no
//   state, so nothing in the game, and no computer player, can know a roll before it happens.
// For every real game roll a coin from engine 2 decides which engine throws the dice.
import type { Action } from './types';

export type DiceEngine = 'seeded' | 'true';

/** A uniform whole number 0..n-1 from the operating system's entropy (no modulo bias). */
export function trueRandomInt(n: number): number {
  const c = globalThis.crypto;
  if (!c?.getRandomValues) throw new Error('No secure random source available');
  const limit = Math.floor(256 / n) * n; // reject values that would favour small results
  const buf = new Uint8Array(1);
  do c.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
}

export const trueDie = () => 1 + trueRandomInt(6);

/**
 * The roll action for a real game: a fair coin (true random) picks the engine. With the seeded
 * engine the rules engine throws the dice from the game's generator; with the true engine the
 * dice are thrown here and handed to the rules engine.
 */
export function mixedRoll(): Extract<Action, { type: 'roll' }> {
  if (trueRandomInt(2) === 0) return { type: 'roll', engine: 'seeded' };
  return { type: 'roll', forced: [trueDie(), trueDie()], engine: 'true' };
}
