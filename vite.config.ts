import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const { gameVersion } = JSON.parse(readFileSync('package.json', 'utf8'));

// Builds one self-contained HTML file (dist/index.html) that runs offline by double-clicking.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  define: { __GAME_VERSION__: JSON.stringify(`Ver${gameVersion ?? 0}`) },
  build: { target: 'es2020', assetsInlineLimit: 100000000 },
});
