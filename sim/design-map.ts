// AI map designer: generates candidate islands under the standard rules, screens them with the
// fairness calculation, then playtests the best with bot-vs-bot games and keeps the winner.
//
// usage:  npx tsx sim/design-map.ts generate <count> <seed>        -> sim/out/candidates.json
//         npx tsx sim/design-map.ts test <from> <to> <games> <tag> -> sim/out/test-<tag>.json
//         npx tsx sim/design-map.ts export <index>                 -> src/scenarios/claudeIsle.ts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { AXIAL_DIRS, axialKey, hexesInRadius } from '../src/engine/board';
import { Rng } from '../src/engine/rng';
import type { Board, HarborType, PlayerConfig, Personality, Terrain } from '../src/engine/types';
import { runBotGame } from '../src/ai/runner';
import { generateMap, type ScenarioDef } from '../src/scenarios/generator';

mkdirSync('sim/out', { recursive: true });

interface Candidate {
  id: number;
  def: ScenarioDef;
  seed: number;
  lake: boolean;
  staticScore: number;
}

const BASE_NUMBERS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];

function growShape(rng: Rng, size: number): [number, number][] {
  const land = new Map<string, [number, number]>(hexesInRadius(1).map((c) => [axialKey(...c), c]));
  const inBounds = (q: number, r: number) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= 3;
  while (land.size < size) {
    const frontier = new Map<string, { c: [number, number]; w: number }>();
    for (const [q, r] of land.values()) {
      for (const [dq, dr] of AXIAL_DIRS) {
        const c: [number, number] = [q + dq, r + dr];
        const k = axialKey(...c);
        if (land.has(k) || !inBounds(...c)) continue;
        const n = AXIAL_DIRS.filter(([a, b]) => land.has(axialKey(c[0] + a, c[1] + b))).length;
        frontier.set(k, { c, w: n * n }); // prefer compact growth
      }
    }
    const items = [...frontier.values()];
    let x = rng.next() * items.reduce((s, i) => s + i.w, 0);
    for (const it of items) {
      if ((x -= it.w) <= 0) {
        land.set(axialKey(...it.c), it.c);
        break;
      }
    }
  }
  return [...land.values()];
}

function terrainPool(rng: Rng, producing: number): Terrain[] {
  const kinds: Terrain[] = ['hills', 'forest', 'pasture', 'fields', 'mountains'];
  const share = [3 / 18, 4 / 18, 4 / 18, 4 / 18, 3 / 18];
  const counts = share.map((s) => Math.floor(s * producing));
  while (counts.reduce((a, b) => a + b, 0) < producing) counts[rng.int(5)]++;
  if (rng.next() < 0.5) {
    // small deliberate imbalance: one resource gets a tile from another
    const a = rng.int(5);
    const b = rng.int(5);
    if (a !== b && counts[b] > 2) {
      counts[a]++;
      counts[b]--;
    }
  }
  return [...kinds.flatMap((k, i) => Array<Terrain>(counts[i]).fill(k)), 'desert'];
}

function numberPool(rng: Rng, producing: number): number[] {
  const nums = [...BASE_NUMBERS];
  const extras = rng.shuffle([3, 4, 5, 9, 10, 11, 4, 10, 5, 9]);
  while (nums.length < producing) nums.push(extras.pop()!);
  const removable = [12, 2, 11, 3];
  while (nums.length > producing) nums.splice(nums.indexOf(removable.shift()!), 1);
  return nums;
}

function generate(count: number, seed: number) {
  const rng = new Rng(seed);
  const out: Candidate[] = [];
  for (let id = 0; out.length < count && id < count * 5; id++) {
    const size = 19 + rng.int(5); // 19..23 hexes before an optional lake
    let land = growShape(rng, size);
    let lake = false;
    if (rng.next() < 0.4) {
      const keys = new Set(land.map((c) => axialKey(...c)));
      const interior = land.filter(([q, r]) => (q || r) && AXIAL_DIRS.every(([a, b]) => keys.has(axialKey(q + a, r + b))));
      if (interior.length) {
        const pick = rng.pick(interior);
        land = land.filter((c) => axialKey(...c) !== axialKey(...pick));
        lake = true;
      }
    }
    const producing = land.length - 1;
    const harborCount = land.length >= 21 ? 10 : 9;
    const harborPool: HarborType[] = ['any', 'any', 'any', 'any', 'brick', 'lumber', 'wool', 'grain', 'ore'];
    if (harborCount === 10) harborPool.push('any');
    const def: ScenarioDef = {
      id: `cand-${id}`,
      name: `Candidate ${id}`,
      description: '',
      minPlayers: 3,
      maxPlayers: 4,
      vpToWin: 10,
      land,
      terrainPool: terrainPool(rng, producing),
      numberPool: numberPool(rng, producing),
      harborPool,
      defaultMode: 'balanced',
    };
    const mapSeed = rng.int(1e9);
    try {
      const { report } = generateMap(def, mapSeed, 'balanced', { harbors: 'coast' });
      out.push({ id, def, seed: mapSeed, lake, staticScore: report.score });
    } catch {
      /* unplaceable numbers: skip */
    }
  }
  out.sort((a, b) => a.staticScore - b.staticScore);
  writeFileSync('sim/out/candidates.json', JSON.stringify(out));
  console.log(`generated ${out.length} candidates; best static scores: ${out.slice(0, 5).map((c) => c.staticScore.toFixed(1)).join(', ')}`);
}

function boardOf(c: Candidate): Board {
  return generateMap(c.def, c.seed, 'balanced', { harbors: 'coast' }).board;
}

/** Playtest one fixed board: seat fairness, strategy diversity, game length. */
function playtest(c: Candidate, games: number) {
  const board = boardOf(c);
  const pers: Personality[] = ['builder', 'explorer', 'merchant'];
  const seatWins = [0, 0, 0];
  const persWins: Record<string, number> = { builder: 0, explorer: 0, merchant: 0 };
  let turns = 0;
  let finished = 0;
  let errors = 0;
  for (let g = 0; g < games; g++) {
    const rot = pers.map((_, i) => pers[(i + g) % 3]);
    const configs: PlayerConfig[] = rot.map((p, i) => ({ name: `P${i}`, color: 'x', isAI: true, level: 'medium', personality: p }));
    const r = runBotGame(board, configs, (games > 100 ? 500_000 : 90_000) + g * 7, 400, { firstPlayer: g % 3 });
    errors += r.errors.length;
    if (r.winner === null) continue;
    finished++;
    turns += r.turns;
    seatWins[(r.winner - (g % 3) + 3) % 3]++;
    persWins[rot[r.winner]]++;
  }
  const pct = (x: number) => (100 * x) / Math.max(1, finished);
  const seat = seatWins.map(pct);
  const per = Object.values(persWins).map(pct);
  const rounds = turns / Math.max(1, finished) / 3;
  const seatSpread = Math.max(...seat) - Math.min(...seat);
  const persSpread = Math.max(...per) - Math.min(...per);
  const stallPct = 100 - pct(finished) * (finished / games);
  const score = seatSpread + 0.7 * persSpread + 1.5 * Math.abs(rounds - 20) + 3 * (100 * (1 - finished / games)) + c.staticScore * 0.3;
  return { id: c.id, lake: c.lake, land: c.def.land.length, staticScore: c.staticScore, seat, persWins, rounds, seatSpread, persSpread, finished, games, errors, stallPct, score };
}

const [cmd, a, b, c, d] = process.argv.slice(2);
if (cmd === 'generate') generate(Number(a ?? 300), Number(b ?? 2026));
else if (cmd === 'test') {
  const cands = JSON.parse(readFileSync('sim/out/candidates.json', 'utf8')) as Candidate[];
  const res = [];
  if (a.includes(',') || b === 'ids') {
    // "test <id,id,...> ids <games> <tag>": confirm specific candidates by id
    for (const id of a.split(',').map(Number)) res.push(playtest(cands.find((x) => x.id === id)!, Number(c)));
  } else for (let i = Number(a); i < Math.min(cands.length, Number(b)); i++) res.push(playtest(cands[i], Number(c)));
  writeFileSync(`sim/out/test-${d}.json`, JSON.stringify(res));
  console.log(`tested ${res.length} candidates`);
} else if (cmd === 'export') {
  const cands = JSON.parse(readFileSync('sim/out/candidates.json', 'utf8')) as Candidate[];
  const cand = cands.find((x) => x.id === Number(a))!;
  const board = boardOf(cand);
  const layout = board.hexes.filter((h) => h.terrain !== 'sea').map((h) => ({ at: [h.q, h.r], terrain: h.terrain, number: h.number }));
  const slots = board.harbors.map((hb) => {
    const sea = board.hexes[hb.hex];
    const landHex = board.edges[hb.edge].hexes.map((x) => board.hexes[x]).find((x) => x.terrain !== 'sea')!;
    return { sea: [sea.q, sea.r], land: [landHex.q, landHex.r], type: hb.type };
  });
  const src = `// GENERATED by sim/design-map.ts (candidate ${cand.id}). Do not edit by hand; re-run the designer.
import type { HarborType, Terrain } from '../engine/types';

export const CLAUDE_ISLE = {
  candidate: ${cand.id},
  lake: ${cand.lake},
  land: ${JSON.stringify(layout.map((l) => l.at))} as [number, number][],
  layout: ${JSON.stringify(layout)} as { at: [number, number]; terrain: Terrain; number: number | null }[],
  harbors: ${JSON.stringify(slots)} as { sea: [number, number]; land: [number, number]; type: HarborType }[],
};
`;
  writeFileSync('src/scenarios/claudeIsle.ts', src);
  console.log(`exported candidate ${cand.id} (${layout.length} land hexes, lake: ${cand.lake})`);
}
