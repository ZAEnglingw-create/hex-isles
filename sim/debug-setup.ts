// Where do bots settle during setup on a map, per seat? (diagnostic)
import { botMove, newMemory } from '../src/ai/bot';
import { searchMove } from '../src/ai/montecarlo';
import { applyAction, createGame, vertexIsland } from '../src/engine/rules';
import { generateMap } from '../src/scenarios/generator';
import { getScenario } from '../src/scenarios/scenarios';
import { PIPS } from '../src/engine/types';
const level = (process.argv[2] ?? 'hard') as 'hard';
const { board } = generateMap(getScenario('sf-four-islands'), 1, undefined, { players: 3 });
for (let g = 0; g < Number(process.env.GAMES ?? 4); g++) {
  let s = createGame(board, [0, 1, 2].map((i) => ({ name: `P${i}`, color: 'x', isAI: true, level })), { seed: 50 + g, firstPlayer: 0 });
  const mems = [0, 1, 2].map((i) => newMemory(g * 10 + i));
  const picks: string[][] = [[], [], []];
  while (s.phase === 'setupSettlement' || s.phase === 'setupRoad' || s.phase === 'gold') {
    const pid = s.current;
    const mv = process.env.SEARCH && s.phase === 'setupSettlement' ? searchMove(board, s, pid, mems[pid]) : botMove(board, s, pid, mems[pid]);
    if (mv.kind !== 'action') break;
    if (mv.action.type === 'placeSettlement') {
      const v = mv.action.vertex;
      const pips = board.vertices[v].hexes.reduce((t, h) => t + (board.hexes[h].number ? PIPS[board.hexes[h].number!] : 0), 0);
      const isl = vertexIsland(board, v);
      const islSize = board.hexes.filter((h) => h.island === isl && h.terrain !== 'sea').length;
      picks[pid].push(`island ${isl} (size ${islSize}) ${pips} pips`);
    }
    s = applyAction(board, s, mv.action);
  }
  console.log(`game ${g}:`, picks.map((p, i) => `seat ${i + 1}: ${p.join(' + ')}`).join(' | '));
}
