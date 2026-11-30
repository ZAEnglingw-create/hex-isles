// Bot-vs-bot simulator. Measures AI strength and scenario balance.
// usage: npx tsx sim/simulate.ts <scenario> <games> <levels comma list> [mode]
import { runBotGame } from '../src/ai/runner';
import { generateMap, type NumberMode } from '../src/scenarios/generator';
import { getScenario } from '../src/scenarios/scenarios';
import type { AILevel, Personality, PlayerConfig, SkillTier } from '../src/engine/types';

const scenario = process.argv[2] ?? 'classic';
const games = Number(process.argv[3] ?? 200);
const seats = (process.argv[4] ?? 'hard,medium,easy').split(',');
const mode = (process.argv[5] || undefined) as NumberMode | undefined;
const offset = Number(process.argv[6] ?? 0);
const def = getScenario(scenario);

const wins: Record<string, number> = {};
const plays: Record<string, number> = {};
const seatWins: number[] = Array(seats.length).fill(0);
let turns = 0, finished = 0, errors = 0, margin = 0, stalls = 0;
for (let g = offset; g < offset + games; g++) {
  const { board } = generateMap(def, 1000 + g, mode);
  if (process.env.VP) board.vpToWin = Number(process.env.VP);
  // rotate who sits where so first-player advantage is averaged out
  const rot = seats.map((_, i) => seats[(i + g) % seats.length]);
  const configs: PlayerConfig[] = rot.map((s, i) => {
    const [level, style] = s.split(':') as [AILevel, string?];
    // style: a personality name, or three letters b/m/a for expansion, trading, building (e.g. aab)
    if (style && /^[bma]{3}$/.test(style)) {
      const t = (ch: string) => (ch === 'b' ? 'basic' : ch === 'a' ? 'aggressive' : 'medium') as SkillTier;
      return { name: `${s}#${i}`, color: 'x', isAI: true, level, skills: { expansion: t(style[0]), trading: t(style[1]), building: t(style[2]) } };
    }
    return { name: `${s}#${i}`, color: 'x', isAI: true, level, personality: (style as Personality) ?? 'balanced' };
  });
  const pc = process.env.PIECES?.split(',').map(Number);
  const r = runBotGame(board, configs, 5000 + g, 400, pc ? { pieces: { roads: pc[0], settlements: pc[1], cities: pc[2] } } : {});
  errors += r.errors.length;
  for (const s of rot) plays[s] = (plays[s] ?? 0) + 1;
  if (r.winner === null) stalls++;
  if (r.winner !== null) {
    const others = r.vp.filter((_, i) => i !== r.winner);
    margin += r.vp[r.winner] - Math.max(...others);
    finished++;
    turns += r.turns;
    wins[rot[r.winner]] = (wins[rot[r.winner]] ?? 0) + 1;
    // seat index relative to the player who moved first
    seatWins[(r.winner - firstOf(r) + seats.length) % seats.length]++;
  }
}
function firstOf(r: ReturnType<typeof runBotGame>): number {
  const m = /\. ([^.]+) places first/.exec(r.state.log[0].text);
  return Math.max(0, r.state.players.findIndex((p) => m && p.name === m[1]));
}
console.log(`Scenario ${def.name} (${mode ?? def.defaultMode}), ${games} games, seats: ${seats.join(' vs ')}`);
for (const s of Object.keys(plays)) console.log(`  ${s.padEnd(18)} win rate ${((100 * (wins[s] ?? 0)) / plays[s]).toFixed(1)}%  (${wins[s] ?? 0}/${plays[s]})`);
console.log(`  JSON ${JSON.stringify({ wins, plays, turns, finished, seatWins, margin, stalls })}`);
console.log(`  finished ${finished}/${games}, avg turns ${(turns / Math.max(1, finished)).toFixed(1)} (${(turns / Math.max(1, finished) / seats.length).toFixed(1)} rounds), engine errors ${errors}`);
console.log(`  wins by seat order (1st..): ${seatWins.map((w) => ((100 * w) / Math.max(1, finished)).toFixed(1) + '%').join(' ')}`);
