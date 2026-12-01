// How high can the winning target go on a scenario? Plays bot games at several targets, with
// standard and extended pieces, and reports how many finish and how long they take.
// usage: npx tsx sim/vp-test.ts <scenario id> <players> <games> <target[:ext],...>
//   e.g. npx tsx sim/vp-test.ts sf-claude 3 100 13,15,15:ext,18:ext
import { runBotGame } from '../src/ai/runner';
import { generateMap } from '../src/scenarios/generator';
import { getScenario } from '../src/scenarios/scenarios';
import type { PlayerConfig } from '../src/engine/types';

const EXTENDED = { roads: 20, settlements: 7, cities: 6 };
const [id, playersArg, gamesArg, targets] = process.argv.slice(2);
const players = Number(playersArg);
const games = Number(gamesArg);
const sc = getScenario(id);
for (const t of targets.split(',')) {
  const [vpS, ext] = t.split(':');
  const vp = Number(vpS);
  let finished = 0, rounds = 0, maxRounds = 0;
  for (let g = 0; g < games; g++) {
    const { board } = generateMap(sc, 4000 + g, undefined, { players });
    const configs: PlayerConfig[] = Array.from({ length: players }, (_, i) => ({ name: `P${i}`, color: 'x', isAI: true, level: 'medium' }));
    const r = runBotGame(board, configs, 6000 + g, 900, { firstPlayer: g % players, vpToWin: vp, ...(ext ? { pieces: EXTENDED } : {}) });
    if (r.winner === null) continue;
    finished++;
    rounds += r.turns / players;
    maxRounds = Math.max(maxRounds, r.turns / players);
  }
  console.log(`${sc.name} ${players}p  ${vp} VP ${ext ? 'extended' : 'standard'}: finished ${finished}/${games}, avg ${(rounds / Math.max(1, finished)).toFixed(1)} rounds, longest ${maxRounds.toFixed(0)}`);
}
