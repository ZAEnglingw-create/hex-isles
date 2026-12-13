// Bot-vs-bot games on a Seafarers map: do the computer players sail, settle islands and finish?
// usage: npx tsx sim/seafarers-sim.ts <games> <levels comma list> [offset] [scenario id]
import { runBotGame } from '../src/ai/runner';
import { generateMap } from '../src/scenarios/generator';
import { getScenario } from '../src/scenarios/scenarios';
import { statsOf, totalVP } from '../src/engine/rules';
import type { AILevel, PlayerConfig } from '../src/engine/types';

const games = Number(process.argv[2] ?? 40);
const seats = (process.argv[3] ?? 'medium,medium,medium,medium').split(',') as AILevel[];
const offset = Number(process.argv[4] ?? 0);
const scenario = getScenario(process.argv[5] ?? 'sf-new-shores');

let placedNew = 0, migrated = 0, discovered = 0, finished = 0, turns = 0, errors = 0, ships = 0, islandSettles = 0, bonusVP = 0, pirate = 0, robber = 0, setupShips = 0, goldCards = 0;
const wins: Record<string, number> = {};
const plays: Record<string, number> = {};
const seatWins = Array(seats.length).fill(0);
const errorSamples: string[] = [];
for (let g = offset; g < offset + games; g++) {
  const rot = seats.map((_, i) => seats[(i + g) % seats.length]);
  const configs: PlayerConfig[] = rot.map((l, i) => ({ name: `${l}#${i}`, color: 'x', isAI: true, level: l }));
  const { board } = generateMap(scenario, 9000 + g, undefined, { players: seats.length }); // New World: a new map each game
  const r = runBotGame(board, configs, 7000 + g, 500, { firstPlayer: g % seats.length });
  errors += r.errors.length;
  if (r.errors.length && errorSamples.length < 5) errorSamples.push(...r.errors.slice(0, 2));
  const s = r.state;
  ships += Object.keys(s.ships ?? {}).length;
  bonusVP += (s.specialVP ?? []).reduce((a, b) => a + b, 0);
  islandSettles += (s.bonusIslands ?? []).reduce((a, b) => a + b.length, 0);
  pirate += statsOf(s).pirateMoves?.length ?? 0;
  robber += statsOf(s).robberMoves.length;
  setupShips += s.log.filter((l) => /places a second settlement|places a settlement/.test(l.text)).length ? 0 : 0;
  goldCards += s.log.filter((l) => /from a gold field/.test(l.text)).length;
  discovered += Object.keys(s.fog?.revealed ?? {}).length;
  placedNew += s.log.filter((l) => /reaches new land: it gets/.test(l.text)).length;
  migrated += s.log.filter((l) => /moves there from the home island/.test(l.text)).length;
  for (const l of rot) plays[l] = (plays[l] ?? 0) + 1;
  if (r.winner !== null) {
    finished++;
    turns += r.turns;
    wins[rot[r.winner]] = (wins[rot[r.winner]] ?? 0) + 1;
    seatWins[(r.winner - (g % seats.length) + seats.length) % seats.length]++;
  }
  void totalVP;
}
const per = (x: number) => (x / games).toFixed(1);
console.log(`${scenario.name} (${seats.length}p, ${scenario.vpToWin} VP) - ${games} games: ${seats.join(' vs ')}`);
console.log(`  finished ${finished}/${games}, avg ${(turns / Math.max(1, finished) / seats.length).toFixed(1)} rounds, engine errors ${errors}`);
console.log(`  per game: ships built ${per(ships)}, island bonuses earned ${per(islandSettles)} (+${per(bonusVP)} VP), pirate moves ${per(pirate)}, robber moves ${per(robber)}, gold choices ${per(goldCards)}, fog explored ${per(discovered)}, new land numbered ${per(placedNew)}, numbers migrated ${per(migrated)}`);
console.log(`  win rate: ${Object.keys(plays).map((k) => `${k} ${((100 * (wins[k] ?? 0)) / plays[k]).toFixed(0)}%`).join(', ')}`);
console.log(`  wins by turn order: ${seatWins.map((w) => ((100 * w) / Math.max(1, finished)).toFixed(0) + '%').join(' / ')}`);
if (errorSamples.length) console.log('  sample errors:', errorSamples);
