// End-to-end check of online play: builds the web client, starts a throwaway game server and lets
// two browsers (two people) and a computer player play a whole game through it.
// usage: npm run e2e:online [-- <maxSeconds> <scenario>]
import { spawn, execSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [maxS = '420', scenario = 'classic'] = process.argv.slice(2);
execSync('npx vite build', { stdio: 'ignore' });
const data = mkdtempSync(join(tmpdir(), 'hexisles-e2e-'));
const out = join(data, 'shots');
mkdirSync(out);
const port = String(8100 + Math.floor(Math.random() * 800));
// node itself runs the server (through tsx), so stopping it really stops the server
const srv = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: port, DATA_DIR: join(data, 'rooms'), BOT_DELAY_MS: '150' }, stdio: 'inherit' });
await new Promise((r) => setTimeout(r, 3000));
const run = spawn('node', ['tests/e2e/online-e2e.cjs', `http://127.0.0.1:${port}`, out, maxS, scenario], { stdio: 'inherit' });
const code = await new Promise((r) => run.on('exit', r));
srv.kill('SIGTERM');
console.log(code === 0 ? `online e2e passed (screenshots in ${out})` : 'online e2e FAILED');
if (code === 0) rmSync(join(data, 'rooms'), { recursive: true, force: true });
process.exit(code ?? 1);
