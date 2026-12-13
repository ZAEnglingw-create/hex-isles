// Campaign: a ladder of stages from a small island against two easy computer players to Claude's
// Archipelago against three hard ones. Each attempt draws its opponents at random (characters,
// skill styles and seats); win a stage to unlock the next.
import { trueRandomInt } from '../engine/dice';
import type { AILevel, BotSkills, SkillTier } from '../engine/types';
import { CHARACTERS } from './avatars';

export interface CampaignStage {
  n: number;
  title: string;
  scenarioId: string;
  levels: AILevel[]; // one per computer player (2 or 3)
  vp?: number; // points to win (default: the map's standard)
  /** chance of each style tier for the computer players [basic, medium, aggressive] */
  styleWeights: [number, number, number];
  /** difficulty shown as stars (1-5) */
  stars: number;
  blurb: string;
}

export const STAGES: CampaignStage[] = [
  { n: 1, title: 'First landfall', scenarioId: 'beginner', levels: ['easy', 'easy'], styleWeights: [3, 2, 0], stars: 1, blurb: 'The starter island against two easy-going settlers.' },
  { n: 2, title: 'The classic isle', scenarioId: 'classic', levels: ['easy', 'medium'], styleWeights: [2, 3, 1], stars: 1, blurb: 'A new island layout every time. One rival starts to plan ahead.' },
  { n: 3, title: 'Fair winds', scenarioId: 'balanced', levels: ['medium', 'medium'], styleWeights: [1, 3, 1], stars: 2, blurb: 'A carefully balanced island: no lucky spots to hide behind.' },
  { n: 4, title: 'A crowded shore', scenarioId: 'classic', levels: ['easy', 'medium', 'medium'], styleWeights: [1, 3, 1], stars: 2, blurb: 'Three rivals now. Space runs out fast.' },
  { n: 5, title: "Claude's Isle", scenarioId: 'claude', levels: ['medium', 'medium', 'medium'], styleWeights: [1, 2, 2], stars: 3, blurb: 'The AI-designed island, wood-rich and brick-scarce.' },
  { n: 6, title: 'The grand isle', scenarioId: 'grand', levels: ['medium', 'hard', 'hard'], styleWeights: [1, 2, 2], stars: 3, blurb: 'A bigger island and two hard opponents.' },
  { n: 7, title: 'The long game', scenarioId: 'large', levels: ['hard', 'hard', 'hard'], vp: 12, styleWeights: [0, 2, 2], stars: 4, blurb: 'The large island, first to 12 points, three hard rivals.' },
  { n: 8, title: 'New shores', scenarioId: 'sf-new-shores', levels: ['medium', 'hard'], styleWeights: [0, 2, 2], stars: 4, blurb: 'Take to the sea: ships, gold and islands worth bonus points.' },
  { n: 9, title: 'The four islands', scenarioId: 'sf-four-islands', levels: ['hard', 'hard', 'hard'], styleWeights: [0, 2, 3], stars: 4, blurb: 'Four islands, three rivals, every island a race.' },
  { n: 10, title: 'Through the desert', scenarioId: 'sf-desert', levels: ['medium', 'hard', 'hard'], styleWeights: [0, 1, 3], stars: 5, blurb: 'Cross the sands or sail around them, first to 14.' },
  { n: 11, title: 'Into the fog', scenarioId: 'sf-fog', levels: ['hard', 'hard', 'hard'], styleWeights: [0, 1, 3], stars: 5, blurb: 'Uncharted waters: whoever explores first, wins first.' },
  { n: 12, title: "Claude's Archipelago", scenarioId: 'sf-claude', levels: ['hard', 'hard', 'hard'], styleWeights: [0, 1, 4], stars: 5, blurb: 'The finale: three hard rivals around the fogged lagoon.' },
];

export interface CampaignProgress {
  /** highest stage you may play (stages 1..unlocked) */
  unlocked: number;
  results: Record<number, { attempts: number; wins: number; bestRounds: number | null }>;
  completedAt?: string;
}

export const newProgress = (): CampaignProgress => ({ unlocked: 1, results: {} });

export interface DrawnOpponent {
  characterId: string;
  level: AILevel;
  skills: BotSkills;
}


function tier(w: [number, number, number]): SkillTier {
  const total = w[0] + w[1] + w[2];
  let r = trueRandomInt(total);
  if ((r -= w[0]) < 0) return 'basic';
  if ((r -= w[1]) < 0) return 'medium';
  return 'aggressive';
}

/** Random opponents for one attempt at a stage: characters, styles and seat order. */
export function drawOpponents(stage: CampaignStage, yourCharacter: string): DrawnOpponent[] {
  const pool = CHARACTERS.filter((c) => c.id !== yourCharacter).map((c) => c.id);
  const levels = [...stage.levels];
  // shuffle who sits where (true random)
  for (let i = levels.length - 1; i > 0; i--) {
    const j = trueRandomInt(i + 1);
    [levels[i], levels[j]] = [levels[j], levels[i]];
  }
  return levels.map((level) => {
    const characterId = pool.splice(trueRandomInt(pool.length), 1)[0];
    return { characterId, level, skills: { expansion: tier(stage.styleWeights), trading: tier(stage.styleWeights), building: tier(stage.styleWeights) } };
  });
}

/** Record the end of a campaign game; returns true when it unlocked the next stage. */
export function recordStage(p: CampaignProgress, stage: number, won: boolean, rounds: number): boolean {
  const r = (p.results[stage] ??= { attempts: 0, wins: 0, bestRounds: null });
  r.attempts++;
  if (!won) return false;
  r.wins++;
  r.bestRounds = r.bestRounds === null ? rounds : Math.min(r.bestRounds, rounds);
  if (stage === STAGES.length && !p.completedAt) p.completedAt = new Date().toISOString();
  if (stage >= p.unlocked && stage < STAGES.length) {
    p.unlocked = stage + 1;
    return true;
  }
  return false;
}

/** Difficulty in stars (1-5) for the stage list. */
export function stars(stage: CampaignStage): number {
  return stage.stars;
}

