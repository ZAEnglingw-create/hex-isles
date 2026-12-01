// AI designer for Claude's Archipelago: generates symmetric Seafarers maps
// (src/scenarios/archipelago.ts), screens them by calculation, playtests the best with bot games
// and freezes the winner into src/scenarios/claudeArchipelago.ts.
//
// usage:  npx tsx sim/design-archipelago.ts generate <players> <count>          -> sim/out/arch-<p>-candidates.json
//         npx tsx sim/design-archipelago.ts test <players> <from> <to> <games> <tag>  -> sim/out/arch-<p>-test-<tag>.json
//         npx tsx sim/design-archipelago.ts rank <players> <tags...>            (prints the ranking)
//         npx tsx sim/design-archipelago.ts export <seed3> <seed4>              -> src/scenarios/claudeArchipelago.ts
//
// Playtest: three (or four) Medium bots with different strategies (Aggressive Expansion,
// Aggressive Trading, Aggressive Building; the 4th is all-Medium), every seat order rotated.
// A map scores well when no seat and no strategy dominates, the game length is right, and the
// fog and the islets are actually used.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { runBotGame } from '../src/ai/runner';
import { archipelagoMap } from '../src/scenarios/archipelago';
import { buildSeafarersBoard } from '../src/scenarios/seafarersBoard';
import type { BotSkills, PlayerConfig } from '../src/engine/types';
import type { SeafarersMap } from '../src/scenarios/seafarersMaps';

mkdirSync('sim/out', { recursive: true });
const PIPS: Record<number, number> = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
const TARGET_ROUNDS: Record<number, number> = { 3: 23, 4: 19 };

const STRATS: { name: string; skills: BotSkills }[] = [
  { name: 'expansion', skills: { expansion: 'aggressive', trading: 'medium', building: 'medium' } },
  { name: 'trading', skills: { expansion: 'medium', trading: 'aggressive', building: 'medium' } },
  { name: 'building', skills: { expansion: 'medium', trading: 'medium', building: 'aggressive' } },
  { name: 'balanced', skills: { expansion: 'medium', trading: 'medium', building: 'medium' } },
];

/** Calculated screening: resources should be evenly supplied, spots not over-powered. */
function staticScore(m: SeafarersMap): number {
  const res: Record<string, number> = {};
  for (const h of m.land) if (h.number && h.terrain !== 'gold') res[h.terrain] = (res[h.terrain] ?? 0) + PIPS[h.number];
  const vals = ['hills', 'forest', 'pasture', 'fields', 'mountains'].map((t) => res[t] ?? 0);
  const mean = vals.reduce((a, b) => a + b, 0) / 5;
  const spread = Math.sqrt(vals.reduce((a, v) => a + (v - mean) ** 2, 0) / 5) / Math.max(1, mean);
  const b = buildSeafarersBoard(m);
  let best = 0;
  for (const v of b.vertices) {
    if (!v.land) continue;
    const p = v.hexes.reduce((t, h) => t + (b.hexes[h].number ? PIPS[b.hexes[h].number!] : 0), 0);
    best = Math.max(best, p);
  }
  return spread * 10 + Math.max(0, best - 12) * 0.8;
}

interface TestResult {
  seed: number;
  games: number;
  finished: number;
  errors: number;
  rounds: number;
  seatWins: number[];
  stratWins: Record<string, number>;
  stratPlays: Record<string, number>;
  fogExplored: number;
  fogTotal: number;
  islandBonuses: number;
}

function playtest(seed: number, players: 3 | 4, games: number): TestResult {
  const m = archipelagoMap(seed, players)!;
  const strats = STRATS.slice(0, players);
  const out: TestResult = { seed, games, finished: 0, errors: 0, rounds: 0, seatWins: Array(players).fill(0), stratWins: {}, stratPlays: {}, fogExplored: 0, fogTotal: m.fog?.at.length ?? 0, islandBonuses: 0 };
  for (let g = 0; g < games; g++) {
    // rotate strategies over seats, and the first player
    const rot = strats.map((_, i) => strats[(i + g) % players]);
    const configs: PlayerConfig[] = rot.map((s, i) => ({ name: `${s.name}#${i}`, color: 'x', isAI: true, level: 'medium', skills: s.skills }));
    const first = Math.floor(g / players) % players;
    const r = runBotGame(buildSeafarersBoard(m), configs, 31000 + g * 7 + seed, 500, { firstPlayer: first });
    out.errors += r.errors.length;
    for (const s of rot) out.stratPlays[s.name] = (out.stratPlays[s.name] ?? 0) + 1;
    out.fogExplored += Object.keys(r.state.fog?.revealed ?? {}).length;
    out.islandBonuses += (r.state.bonusIslands ?? []).reduce((a, b) => a + b.length, 0);
    if (r.winner === null) continue;
    out.finished++;
    out.rounds += r.turns / players;
    out.seatWins[(r.winner - first + players) % players]++;
    out.stratWins[rot[r.winner].name] = (out.stratWins[rot[r.winner].name] ?? 0) + 1;
  }
  return out;
}

export function scoreResult(r: TestResult, players: number) {
  const fin = Math.max(1, r.finished);
  const seat = r.seatWins.map((w) => (100 * w) / fin);
  const strat = Object.keys(r.stratPlays).map((k) => (100 * (r.stratWins[k] ?? 0) * players) / r.stratPlays[k] / players);
  const seatSpread = Math.max(...seat) - Math.min(...seat);
  const stratSpread = Math.max(...strat) - Math.min(...strat);
  const rounds = r.rounds / fin;
  const fogShare = r.fogTotal ? r.fogExplored / r.games / r.fogTotal : 0;
  const bonuses = r.islandBonuses / r.games;
  let score = seatSpread + 0.6 * stratSpread + 2.5 * Math.abs(rounds - TARGET_ROUNDS[players]);
  score += Math.max(0, 0.5 - fogShare) * 40; // the fog should matter
  score += Math.max(0, 2 - bonuses) * 6; // islets and discovered islands should be settled
  score += (r.games - r.finished) * 5 + r.errors * 50;
  return { score, seat, strat, rounds, fogShare, bonuses };
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'generate') {
  const players = Number(args[0]) as 3 | 4;
  const count = Number(args[1] ?? 400);
  const cands: { seed: number; static: number }[] = [];
  for (let seed = 1; cands.length < count && seed < count * 20; seed++) {
    const m = archipelagoMap(seed, players);
    if (!m) continue;
    try {
      cands.push({ seed, static: staticScore(m) });
    } catch {
      /* invalid board */
    }
  }
  cands.sort((a, b) => a.static - b.static);
  writeFileSync(`sim/out/arch-${players}-candidates.json`, JSON.stringify(cands, null, 1));
  console.log(`${cands.length} candidates; best static ${cands[0].static.toFixed(2)}, 40th ${cands[39]?.static.toFixed(2)}`);
} else if (cmd === 'test') {
  const players = Number(args[0]) as 3 | 4;
  const [from, to, games] = args.slice(1, 4).map(Number);
  const tag = args[4];
  const cands = JSON.parse(readFileSync(`sim/out/arch-${players}-candidates.json`, 'utf8')) as { seed: number }[];
  const seeds = process.env.SEEDS ? process.env.SEEDS.split(',').map(Number) : cands.slice(from, to).map((c) => c.seed);
  const results = seeds.map((seed) => playtest(seed, players, games));
  writeFileSync(`sim/out/arch-${players}-test-${tag}.json`, JSON.stringify(results));
  console.log(`tested ${results.length} maps x ${games} games -> ${tag}`);
} else if (cmd === 'rank') {
  const players = Number(args[0]);
  const results = args.slice(1).flatMap((t) => JSON.parse(readFileSync(`sim/out/arch-${players}-test-${t}.json`, 'utf8')) as TestResult[]);
  const ranked = results.map((r) => ({ r, s: scoreResult(r, players) })).sort((a, b) => a.s.score - b.s.score);
  for (const { r, s } of ranked.slice(0, Number(process.env.TOP ?? 12)))
    console.log(
      `seed ${String(r.seed).padStart(4)}  score ${s.score.toFixed(1).padStart(5)}  seats ${s.seat.map((x) => x.toFixed(0)).join('/')}  strategies ${Object.keys(r.stratPlays).map((k, i) => `${k === 'balanced' ? 'M' : k[0].toUpperCase()}${s.strat[i].toFixed(0)}`).join(' ')}  rounds ${s.rounds.toFixed(1)}  fog ${(100 * s.fogShare).toFixed(0)}%  bonuses ${s.bonuses.toFixed(1)}  errors ${r.errors}  finished ${r.finished}/${r.games}`,
    );
} else if (cmd === 'export') {
  const [s3, s4] = args.map(Number);
  const m3 = archipelagoMap(s3, 3)!;
  const m4 = archipelagoMap(s4, 4)!;
  const src = `// Claude's Archipelago: generated by src/scenarios/archipelago.ts (3 players: seed ${s3}, 4 players: seed ${s4})
// and chosen by sim/design-archipelago.ts after bot playtesting. Frozen here so the map never changes.
import type { SeafarersMap } from './seafarersMaps';

export const CLAUDE_ARCHIPELAGO_3: SeafarersMap = ${JSON.stringify(m3)};

export const CLAUDE_ARCHIPELAGO_4: SeafarersMap = ${JSON.stringify(m4)};
`;
  writeFileSync('src/scenarios/claudeArchipelago.ts', src);
  console.log('wrote src/scenarios/claudeArchipelago.ts');
} else {
  console.log('usage: see the header of sim/design-archipelago.ts');
}
