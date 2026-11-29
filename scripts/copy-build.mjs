import { copyFileSync } from 'node:fs';
copyFileSync('dist/index.html', 'HexIsles.html');
console.log('Wrote HexIsles.html (double-click to play offline).');
