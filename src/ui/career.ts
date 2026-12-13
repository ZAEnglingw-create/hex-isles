// The player's lifetime record ("My statistics"). Stored in the linked folder
// (.hexisles/stats.json) with a backup copy in the browser.
import type { CampaignProgress } from './campaign';
import { totalVP, statsOf } from '../engine/rules';
import type { GameState } from '../engine/types';
import { readFolderJSON, readLocal, writeFolderJSON, writeLocal } from './storage';

export interface GameRecord {
  key: string;
  date: string;
  scenario: string;
  players: number;
  opponents: string[]; // e.g. "Ada (hard)"
  won: boolean;
  winner: string;
  vp: number;
  target: number;
  turns: number;
  rounds: number;
}

export interface Career {
  format: 'hex-isles-stats';
  updatedAt: string;
  gamesStarted: number;
  gamesFinished: number;
  gamesWon: number;
  currentStreak: number;
  bestStreak: number;
  fastestWinRounds: number | null;
  totalVP: number;
  byScenario: Record<string, { played: number; won: number }>;
  byLevel: Record<string, { played: number; won: number }>; // hardest opponent in the game
  dice: number[]; // every roll in your finished games, index = sum
  yourSevens: number;
  robberMovedByYou: number;
  robbedYou: number; // times a card was stolen from you
  youStole: number;
  cardsBlockedForYou: number;
  cardsDiscardedByYou: number;
  cardsProducedForYou: number;
  history: GameRecord[]; // newest first, last 100
  /** campaign progress (see campaign.ts) */
  campaign?: CampaignProgress;
}

const LOCAL_KEY = 'hex-isles-career-v1';
const FILE = 'stats.json';

export function emptyCareer(): Career {
  return {
    format: 'hex-isles-stats',
    updatedAt: new Date(0).toISOString(),
    gamesStarted: 0,
    gamesFinished: 0,
    gamesWon: 0,
    currentStreak: 0,
    bestStreak: 0,
    fastestWinRounds: null,
    totalVP: 0,
    byScenario: {},
    byLevel: {},
    dice: Array(13).fill(0),
    yourSevens: 0,
    robberMovedByYou: 0,
    robbedYou: 0,
    youStole: 0,
    cardsBlockedForYou: 0,
    cardsDiscardedByYou: 0,
    cardsProducedForYou: 0,
    history: [],
  };
}

function normalize(c: Partial<Career> | null): Career | null {
  if (!c || c.format !== 'hex-isles-stats') return null;
  return { ...emptyCareer(), ...c };
}

/** Load the newest copy (folder or browser). */
export async function loadCareer(): Promise<{ career: Career; source: 'folder' | 'browser' | 'new' }> {
  const fromFolder = normalize(await readFolderJSON<Career>(FILE));
  const fromLocal = normalize(readLocal<Career>(LOCAL_KEY));
  if (fromFolder && (!fromLocal || fromFolder.updatedAt >= fromLocal.updatedAt)) return { career: fromFolder, source: 'folder' };
  if (fromLocal) return { career: fromLocal, source: 'browser' };
  return { career: emptyCareer(), source: 'new' };
}

/** Save to the browser and, when a folder is linked, to .hexisles/stats.json. */
export async function saveCareer(c: Career): Promise<boolean> {
  c.updatedAt = new Date().toISOString();
  writeLocal(LOCAL_KEY, c);
  return writeFolderJSON(FILE, c);
}

/** Add a finished game to the record. Returns false if this game was already recorded. */
export function recordGame(c: Career, s: GameState, human: number, key: string, scenarioName: string): boolean {
  if (c.history.some((h) => h.key === key) || s.winner === null) return false;
  const st = statsOf(s);
  const won = s.winner === human;
  const rounds = Math.ceil(s.turn / s.players.length);
  const levels = ['easy', 'medium', 'hard'];
  const hardest = s.players.filter((p) => p.isAI).reduce((m, p) => Math.max(m, levels.indexOf(p.level ?? 'medium')), 0);
  const level = levels[hardest];
  c.gamesFinished++;
  if (won) c.gamesWon++;
  c.currentStreak = won ? c.currentStreak + 1 : 0;
  c.bestStreak = Math.max(c.bestStreak, c.currentStreak);
  if (won && (c.fastestWinRounds === null || rounds < c.fastestWinRounds)) c.fastestWinRounds = rounds;
  const vp = totalVP(s, human);
  c.totalVP += vp;
  c.byScenario[scenarioName] ??= { played: 0, won: 0 };
  c.byScenario[scenarioName].played++;
  if (won) c.byScenario[scenarioName].won++;
  c.byLevel[level] ??= { played: 0, won: 0 };
  c.byLevel[level].played++;
  if (won) c.byLevel[level].won++;
  for (let i = 2; i <= 12; i++) c.dice[i] += st.rolls[i] ?? 0;
  c.yourSevens += st.rollsBy[human]?.[7] ?? 0;
  c.robberMovedByYou += st.robberMoves.filter((m) => m.by === human).length;
  c.robbedYou += st.steals.reduce((t, row) => t + (row[human] ?? 0), 0);
  c.youStole += (st.steals[human] ?? []).reduce((t, x) => t + x, 0);
  c.cardsBlockedForYou += st.blocked[human] ?? 0;
  c.cardsDiscardedByYou += st.discarded[human] ?? 0;
  c.cardsProducedForYou += st.produced[human] ?? 0;
  c.history.unshift({
    key,
    date: new Date().toISOString(),
    scenario: scenarioName,
    players: s.players.length,
    opponents: s.players.filter((p) => p.isAI).map((p) => `${p.name} (${p.level ?? 'medium'})`),
    won,
    winner: s.players[s.winner].name,
    vp,
    target: s.vpToWin,
    turns: s.turn,
    rounds,
  });
  c.history.length = Math.min(c.history.length, 100);
  return true;
}
