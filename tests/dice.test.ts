import { describe, expect, it } from 'vitest';
import { blindState, botMove, newMemory } from '../src/ai/bot';
import { mixedRoll, trueDie, trueRandomInt } from '../src/engine/dice';
import { applyAction, createGame } from '../src/engine/rules';
import { generateMap } from '../src/scenarios/generator';
import { getScenario } from '../src/scenarios/scenarios';
import type { PlayerConfig } from '../src/engine/types';

describe('two dice engines', () => {
  it('the true-random die is fair (60,000 throws, every face within 3% of 1/6)', () => {
    const n = 60000;
    const faces = Array(7).fill(0);
    for (let i = 0; i < n; i++) faces[trueDie()]++;
    expect(faces[0]).toBe(0);
    for (let f = 1; f <= 6; f++) expect(Math.abs(faces[f] / n - 1 / 6)).toBeLessThan(0.03 / 6); // within 3% of 1/6
    // chi-square with 5 degrees of freedom: 20.5 is the 0.1% critical value
    const chi = faces.slice(1).reduce((a, o) => a + (o - n / 6) ** 2 / (n / 6), 0);
    expect(chi).toBeLessThan(20.5);
    expect(() => trueRandomInt(6)).not.toThrow();
  });

  it('a true-random coin chooses the engine, about half and half', () => {
    let seeded = 0;
    for (let i = 0; i < 4000; i++) {
      const r = mixedRoll();
      if (r.engine === 'seeded') {
        seeded++;
        expect(r.forced).toBeUndefined();
      } else {
        expect(r.engine).toBe('true');
        expect(r.forced!.every((d) => d >= 1 && d <= 6)).toBe(true);
      }
    }
    expect(seeded / 4000).toBeGreaterThan(0.45);
    expect(seeded / 4000).toBeLessThan(0.55);
  });

  it('the rules engine counts which engine rolled, and refuses impossible dice', () => {
    const { board } = generateMap(getScenario('classic'), 3);
    const cfg: PlayerConfig[] = [0, 1, 2].map((i) => ({ name: `P${i}`, color: 'x', isAI: true }));
    let s = createGame(board, cfg, { seed: 9, firstPlayer: 0 });
    s.phase = 'roll';
    s.setupOrder = [];
    s.turn = 1;
    expect(() => applyAction(board, s, { type: 'roll', forced: [7, 0] })).toThrow(/Bad dice/);
    s = applyAction(board, s, { type: 'roll', forced: [3, 4], engine: 'true' });
    expect(s.stats!.diceEngines).toEqual({ seeded: 0, true: 1 });
  });
});

describe('computer players are blindfolded', () => {
  it('they never see the dice generator or the order of hidden cards, and play the same without them', () => {
    const { board } = generateMap(getScenario('sf-fog'), 5, undefined, { players: 3 });
    const cfg: PlayerConfig[] = [0, 1, 2].map((i) => ({ name: `P${i}`, color: 'x', isAI: true, level: 'hard' }));
    const s = createGame(board, cfg, { seed: 77, firstPlayer: 0 });
    const b = blindState(s);
    expect(b.rng).toBe(0);
    expect(b.devDeck).toHaveLength(s.devDeck.length);
    expect(new Set(b.devDeck)).toEqual(new Set(['knight']));
    expect(b.fog!.hexes).toEqual([...s.fog!.hexes].sort());
    // the real state is untouched
    expect(s.rng).not.toBe(0);
    // same decision with the full state or the blind one (they never used the secrets)
    expect(botMove(board, s, 0, newMemory(1))).toEqual(botMove(board, b, 0, newMemory(1)));
  });
});
