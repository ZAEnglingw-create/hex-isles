// Saves the single-file build as releases/HexIsles.VerN.html (N = "gameVersion" in package.json).
// Refuses to overwrite a version that is already committed: released versions are never changed.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
const { gameVersion } = JSON.parse(readFileSync('package.json', 'utf8'));
mkdirSync('releases', { recursive: true });
const out = `releases/HexIsles.Ver${gameVersion}.html`;
let committed = false;
try {
  committed = existsSync(out) && execSync(`git ls-files -- "${out}"`, { encoding: 'utf8' }).trim() !== '';
} catch {
  /* not a git checkout */
}
if (committed) {
  console.error(`${out} is already released (committed). Bump "gameVersion" in package.json before building.`);
  process.exit(1);
}
copyFileSync('dist/index.html', out);
console.log(`Wrote ${out} (double-click to play offline).`);
