import { runBotGame } from '../src/ai/runner';
import { generateMap } from '../src/scenarios/generator';
import { getScenario } from '../src/scenarios/scenarios';
const def = getScenario(process.argv[2] ?? 'classic');
const { board, report } = generateMap(def, 42);
console.log('hexes', board.hexes.length, 'vertices', board.vertices.length, 'edges', board.edges.length, 'harbors', board.harbors.length, report);
const t = Date.now();
const r = runBotGame(board, [
  { name: 'A', color: 'red', isAI: true, level: 'hard' },
  { name: 'B', color: 'blue', isAI: true, level: 'medium' },
  { name: 'C', color: 'orange', isAI: true, level: 'easy' },
], 7);
console.log('winner', r.winner, 'turns', r.turns, 'vp', r.vp, 'actions', r.actions, 'ms', Date.now() - t);
console.log(r.errors.slice(0, 10));
console.log(r.state.log.slice(-15).map((l) => l.text).join('\n'));
