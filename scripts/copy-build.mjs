// Saves the single-file build as releases/HexIsles.VerN.html (N = "gameVersion" in package.json).
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
const { gameVersion } = JSON.parse(readFileSync('package.json', 'utf8'));
mkdirSync('releases', { recursive: true });
const out = `releases/HexIsles.Ver${gameVersion}.html`;
copyFileSync('dist/index.html', out);
console.log(`Wrote ${out} (double-click to play offline).`);
