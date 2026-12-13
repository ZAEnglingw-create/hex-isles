import { describe, expect, it } from 'vitest';
import { STAGES, drawOpponents, newProgress, recordStage, stars } from '../src/ui/campaign';
import { getScenario } from '../src/scenarios/scenarios';
import { CHARACTERS } from '../src/ui/avatars';

describe('campaign', () => {
  it('every stage is a real map with a legal number of players, 2 or 3 computer opponents', () => {
    expect(STAGES.map((s) => s.n)).toEqual(STAGES.map((_, i) => i + 1));
    for (const st of STAGES) {
      const sc = getScenario(st.scenarioId);
      expect(sc.id).toBe(st.scenarioId);
      expect([2, 3]).toContain(st.levels.length);
      expect(st.levels.length + 1).toBeGreaterThanOrEqual(sc.minPlayers);
      expect(st.levels.length + 1).toBeLessThanOrEqual(sc.maxPlayers);
      expect(stars(st)).toBeGreaterThanOrEqual(1);
    }
    // difficulty never drops from one stage to the next (by stars)
    for (let i = 1; i < STAGES.length; i++) expect(stars(STAGES[i])).toBeGreaterThanOrEqual(stars(STAGES[i - 1]) - 0);
  });

  it('opponents are drawn at random: distinct characters, never yours, levels from the stage', () => {
    const seen = new Set<string>();
    for (let k = 0; k < 200; k++) {
      const st = STAGES[k % STAGES.length];
      const opp = drawOpponents(st, 'ada');
      expect(opp).toHaveLength(st.levels.length);
      expect(new Set(opp.map((o) => o.characterId)).size).toBe(opp.length);
      expect(opp.map((o) => o.characterId)).not.toContain('ada');
      expect([...opp.map((o) => o.level)].sort()).toEqual([...st.levels].sort());
      for (const o of opp) seen.add(o.characterId);
    }
    expect(seen.size).toBe(CHARACTERS.length - 1); // over many draws, everyone shows up
  });

  it('winning unlocks the next stage; losing counts an attempt; the last win completes the campaign', () => {
    const p = newProgress();
    expect(recordStage(p, 1, false, 20)).toBe(false);
    expect(p.unlocked).toBe(1);
    expect(recordStage(p, 1, true, 22)).toBe(true);
    expect(p.unlocked).toBe(2);
    expect(p.results[1]).toEqual({ attempts: 2, wins: 1, bestRounds: 22 });
    expect(recordStage(p, 1, true, 18)).toBe(false); // replaying an old stage
    expect(p.results[1].bestRounds).toBe(18);
    p.unlocked = STAGES.length;
    recordStage(p, STAGES.length, true, 30);
    expect(p.completedAt).toBeTruthy();
    expect(p.unlocked).toBe(STAGES.length);
  });
});
