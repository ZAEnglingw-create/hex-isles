// Turns a transcribed Seafarers map into a playable Board with the Seafarers rules switched on.
import { axialKey, buildBoard, type HexSpec } from '../engine/board';
import type { Board } from '../engine/types';
import type { SeafarersMap } from './seafarersMaps';

export function buildSeafarersBoard(map: SeafarersMap): Board {
  const landKeys = new Set(map.land.map((h) => axialKey(...h.at)));
  const hexes: HexSpec[] = map.land.map((h) => ({ q: h.at[0], r: h.at[1], terrain: h.terrain, number: h.number }));
  for (const at of map.fog?.at ?? []) {
    landKeys.add(axialKey(...at));
    hexes.push({ q: at[0], r: at[1], terrain: 'fog', number: null });
  }
  const seen = new Set(landKeys);
  for (const [q, r] of map.frame) {
    const k = axialKey(q, r);
    if (seen.has(k)) continue;
    seen.add(k);
    hexes.push({ q, r, terrain: 'sea', number: null });
  }
  const board = buildBoard({
    scenarioId: map.id,
    scenarioName: map.name,
    vpToWin: map.vpToWin,
    hexes,
    harbors: map.harbors.map((h) => ({ sea: h.sea, land: h.land, type: h.type })),
    robberStart: map.robber,
  });
  const idAt = (c: [number, number]) => board.hexes.findIndex((h) => h.q === c[0] && h.r === c[1]);
  // regions come from the map's labels (e.g. the strip beyond a desert is its own region even
  // though it touches the main island by land)
  const labels = [...new Set(map.land.map((h) => h.island))];
  for (const h of map.land) board.hexes[idAt(h.at)].island = labels.indexOf(h.island);
  const mainIslands = new Set(map.land.filter((h) => h.island === 'main').map((h) => board.hexes[idAt(h.at)].island));
  board.seafarers = {
    islandBonusVP: map.islandBonusVP,
    setupIslands: map.setupIslands === 'main' ? [...mainIslands] : null,
    pirateStart: idAt(map.pirate),
  };
  if (map.fog) board.fogStack = { hexes: [...map.fog.hexes], numbers: [...map.fog.numbers] };
  if (map.numberSupply) {
    board.numberSupply = [...map.numberSupply];
    board.homeIslands = [...mainIslands];
  }
  if (map.cities) board.pieces = { cities: map.cities };
  return board;
}
