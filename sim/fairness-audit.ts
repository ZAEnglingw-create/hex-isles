// Do the computer players gang up on the human? Seat 0 is marked as a person (isAI: false) but is
// played by the same Medium logic as everyone else, so if the bots treated people differently,
// seat 0 would be robbed, stolen from, refused or traded with differently from the other seats.
// usage: npx tsx sim/fairness-audit.ts <scenario> <players> <games>
import { runBotGame } from '../src/ai/runner';
import { generateMap } from '../src/scenarios/generator';
import { getScenario } from '../src/scenarios/scenarios';
import type { PlayerConfig } from '../src/engine/types';

const [id = 'classic', pArg = '3', gArg = '400'] = process.argv.slice(2);
const players = Number(pArg);
const games = Number(gArg);
const sc = getScenario(id);
const human = { wins: 0, robbed: 0, stolenFrom: 0, tradesWith: 0, seats: 0 };
const bots = { wins: 0, robbed: 0, stolenFrom: 0, tradesWith: 0, seats: 0 };
for (let g = 0; g < games; g++) {
  const { board } = generateMap(sc, 2000 + g, undefined, { players });
  const configs: PlayerConfig[] = Array.from({ length: players }, (_, i) => ({ name: `P${i}`, color: 'x', isAI: i !== 0, level: 'medium' }));
  const r = runBotGame(board, configs, 3000 + g, 500, { firstPlayer: g % players });
  const st = r.state;
  for (let p = 0; p < players; p++) {
    const t = p === 0 ? human : bots;
    t.seats++;
    if (r.winner === p) t.wins++;
    // robber moves by other players onto a hex where p has a building
    t.robbed += st.stats!.robberMoves.filter((m) => m.by !== p && board.hexes[m.hex].vertices.some((v) => st.buildings[v]?.owner === p)).length;
    t.stolenFrom += st.stats!.steals.reduce((a, row, thief) => a + (thief === p ? 0 : row[p]), 0);
    t.tradesWith += st.log.filter((l) => l.kind === 'trade' && !/\(\d:1\)/.test(l.text) && l.text.includes(`P${p}`)).length;
  }
}
const per = (t: typeof human, k: 'wins' | 'robbed' | 'stolenFrom' | 'tradesWith') => (t[k] / t.seats).toFixed(2);
console.log(`${sc.name}, ${players} players, ${games} games (seat 0 marked as a person, all seats Medium logic)`);
console.log(`                 person seat   average bot seat`);
console.log(`  win rate       ${((100 * human.wins) / human.seats).toFixed(1).padStart(6)}%      ${((100 * bots.wins) / bots.seats).toFixed(1).padStart(6)}%`);
for (const k of ['robbed', 'stolenFrom', 'tradesWith'] as const) console.log(`  ${k.padEnd(14)} ${per(human, k).padStart(7)}       ${per(bots, k).padStart(7)}   per game`);
