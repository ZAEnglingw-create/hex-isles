// Does the campaign get harder? A standard Medium player (balanced style) stands in for you and
// plays every stage against randomly drawn opponents, as the campaign draws them.
// usage: npx tsx sim/campaign-ladder.ts <games per stage> [from] [to]
import { runBotGame } from '../src/ai/runner';
import { generateMap } from '../src/scenarios/generator';
import { getScenario } from '../src/scenarios/scenarios';
import { STAGES, drawOpponents } from '../src/ui/campaign';
import type { PlayerConfig } from '../src/engine/types';

const games = Number(process.argv[2] ?? 100);
const from = Number(process.argv[3] ?? 1);
const to = Number(process.argv[4] ?? STAGES.length);
for (const st of STAGES.filter((s) => s.n >= from && s.n <= to)) {
  const sc = getScenario(st.scenarioId);
  let wins = 0, finished = 0, rounds = 0;
  for (let g = 0; g < games; g++) {
    const opp = drawOpponents(st, 'ada');
    const players = opp.length + 1;
    const { board } = generateMap(sc, 500 + g, sc.defaultMode, { players });
    const configs: PlayerConfig[] = [
      { name: 'You', color: 'x', isAI: false, level: 'medium', skills: { expansion: 'medium', trading: 'medium', building: 'medium' } },
      ...opp.map((o, i) => ({ name: `B${i}`, color: 'x', isAI: true, level: o.level, skills: o.skills })),
    ];
    const r = runBotGame(board, configs, 900 + g, 600, { firstPlayer: g % players, ...(st.vp ? { vpToWin: st.vp } : {}) });
    if (r.winner === null) continue;
    finished++;
    rounds += r.turns / players;
    if (r.winner === 0) wins++;
  }
  console.log(`stage ${String(st.n).padStart(2)} ${st.title.padEnd(22)} ${sc.name.padEnd(24)} ${st.levels.length} bots: Medium stand-in wins ${((100 * wins) / Math.max(1, finished)).toFixed(0).padStart(3)}% (fair share ${Math.round(100 / (st.levels.length + 1))}%), ${(rounds / Math.max(1, finished)).toFixed(1)} rounds, finished ${finished}/${games}`);
}
