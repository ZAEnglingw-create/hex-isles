// Statistics screens: this game's dice and robber figures, and the player's lifetime record.
// Charts follow one rule: a single accent colour for bars; players are identified by avatar +
// name labels (never by colour alone); every bar has a hover tooltip and there is a table view.
import { statsOf } from '../engine/rules';
import { TERRAIN_RESOURCE, type Board, type GameState } from '../engine/types';
import type { Career } from './career';

const ACCENT = '#f3c24a';
const EXPECT = '#9db1c6';
const WAYS = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '–');

/** Dice histogram: bars = actual rolls; tick = expected count from the 2-dice odds. */
export function diceChart(rolls: number[], title: string): string {
  const total = rolls.slice(2, 13).reduce((a, b) => a + b, 0);
  if (!total) return `<div class="chart"><div class="chart-head"><b>${esc(title)}</b></div><div class="muted small">No dice rolls recorded yet.</div></div>`;
  const exp = (n: number) => (total * WAYS[n]) / 36;
  const max = Math.max(1, ...rolls.slice(2, 13), ...[...Array(11)].map((_, i) => exp(i + 2)));
  const W = 440;
  const H = 170;
  const bw = 30;
  const gap = (W - 30 - 11 * bw) / 10;
  const y = (v: number) => H - 22 - (v / max) * (H - 40);
  let bars = '';
  for (let n = 2; n <= 12; n++) {
    const x = 30 + (n - 2) * (bw + gap);
    const v = rolls[n] ?? 0;
    const e = exp(n);
    const tip = `${n}: rolled ${v}× (${pct(v, total)}) · expected ${e.toFixed(1)}× (${pct(WAYS[n], 36)})`;
    bars += `<g class="bar" data-tip="${esc(tip)}">
      <rect x="${x - 4}" y="0" width="${bw + 8}" height="${H}" fill="transparent"/>
      ${v ? `<path d="M${x},${H - 22} V${y(v) + 4} q0,-4 4,-4 h${bw - 8} q4,0 4,4 V${H - 22} Z" fill="${n === 7 ? '#e86f5c' : ACCENT}"/>` : ''}
      <line x1="${x - 3}" x2="${x + bw + 3}" y1="${y(e)}" y2="${y(e)}" stroke="${EXPECT}" stroke-width="2" stroke-dasharray="4 3"/>
      <text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" class="axis">${n}</text>
      ${v ? `<text x="${x + bw / 2}" y="${y(v) - 5}" text-anchor="middle" class="val">${v}</text>` : ''}
    </g>`;
  }
  const table = `<table class="stat-table"><tr><th>Sum</th>${[...Array(11)].map((_, i) => `<th>${i + 2}</th>`).join('')}</tr>
    <tr><td>Rolled</td>${[...Array(11)].map((_, i) => `<td>${rolls[i + 2] ?? 0}</td>`).join('')}</tr>
    <tr><td>Expected</td>${[...Array(11)].map((_, i) => `<td>${exp(i + 2).toFixed(1)}</td>`).join('')}</tr></table>`;
  return `<div class="chart">
    <div class="chart-head"><b>${esc(title)}</b><span class="muted small">${total} rolls · <span class="legend-bar"></span> rolled <span class="legend-line"></span> expected</span>
      <button class="small-btn ghost tbl-toggle">Table</button></div>
    <svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img" aria-label="${esc(title)}">${bars}</svg>
    <div class="chart-table" hidden>${table}</div>
  </div>`;
}

/** One horizontal bar per player, labelled with avatar + name. */
export function playerBars(title: string, rows: { label: string; avatar: string; value: number; note?: string }[], unit: string): string {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return `<div class="chart">
    <div class="chart-head"><b>${esc(title)}</b></div>
    ${rows
      .map(
        (r) => `<div class="hbar" data-tip="${esc(`${r.label}: ${r.value} ${unit}${r.note ? ` · ${r.note}` : ''}`)}">
        <span class="hbar-label">${r.avatar}${esc(r.label)}</span>
        <span class="hbar-track"><span class="hbar-fill" style="width:${(100 * r.value) / max}%;background:${ACCENT}"></span></span>
        <span class="hbar-val">${r.value}</span></div>`,
      )
      .join('')}
  </div>`;
}

export function hexName(board: Board, id: number): string {
  const h = board.hexes[id];
  const r = TERRAIN_RESOURCE[h.terrain];
  const name = { hills: 'Hills', forest: 'Forest', pasture: 'Pasture', fields: 'Fields', mountains: 'Mountains', desert: 'Desert', gold: 'Gold field', sea: 'Sea', fog: 'Fog' }[h.terrain];
  return `${name}${h.number ? ` ${h.number}` : ''}${r ? ` (${r})` : ''}`;
}

export function thisGameHtml(board: Board, s: GameState, avatar: (pid: number) => string): string {
  const st = statsOf(s);
  const players = s.players;
  const sevens = players.map((p) => ({ label: p.name, avatar: avatar(p.id), value: st.rollsBy[p.id]?.[7] ?? 0 }));
  const moved = players.map((p) => ({ label: p.name, avatar: avatar(p.id), value: st.robberMoves.filter((m) => m.by === p.id).length, note: `${st.robberMoves.filter((m) => m.by === p.id && m.knight).length} by Knight` }));
  const pirateRows = st.pirateMoves
    ? players.map((p) => ({ label: p.name, avatar: avatar(p.id), value: st.pirateMoves!.filter((m) => m.by === p.id).length }))
    : null;
  const robbed = players.map((p) => ({ label: p.name, avatar: avatar(p.id), value: st.steals.reduce((t, row) => t + (row[p.id] ?? 0), 0) }));
  const blocked = players.map((p) => ({ label: p.name, avatar: avatar(p.id), value: st.blocked[p.id] ?? 0 }));
  const produced = players.map((p) => ({ label: p.name, avatar: avatar(p.id), value: st.produced[p.id] ?? 0 }));
  const hexCount = new Map<number, number>();
  for (const m of st.robberMoves) hexCount.set(m.hex, (hexCount.get(m.hex) ?? 0) + 1);
  const topHexes = [...hexCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const stealTable = `<table class="stat-table"><tr><th>Thief ↓ / victim →</th>${players.map((p) => `<th>${esc(p.name)}</th>`).join('')}</tr>${players
    .map((t) => `<tr><td>${esc(t.name)}</td>${players.map((v) => `<td>${t.id === v.id ? '–' : st.steals[t.id]?.[v.id] ?? 0}</td>`).join('')}</tr>`)
    .join('')}</table>`;
  return `
    ${diceChart(st.rolls, 'Dice rolls this game')}
    ${st.diceEngines ? `<p class="muted small">Dice engines: <b>${st.diceEngines.seeded}</b> rolls by the game's seeded generator, <b>${st.diceEngines.true}</b> by true randomness from your computer. A true-random coin picks the engine for every roll, so nobody (computer players included) can know a roll in advance.</p>` : ''}
    <div class="chart-grid">
      ${playerBars('Sevens rolled', sevens, 'sevens')}
      ${playerBars('Cards received from production', produced, 'cards')}
    </div>
    <h4>Robber</h4>
    <div class="chart-grid">
      ${playerBars('Robber moves', moved, 'moves')}
      ${pirateRows ? playerBars('Pirate moves', pirateRows, 'moves') : ''}
      ${playerBars('Cards stolen from', robbed, 'cards stolen')}
      ${playerBars('Production blocked by the robber', blocked, 'cards lost')}
      <div class="chart"><div class="chart-head"><b>Most-targeted hexes</b></div>${
        topHexes.length ? `<ol class="hex-list">${topHexes.map(([h, n]) => `<li>${esc(hexName(board, h))} <span class="muted">${n}×</span></li>`).join('')}</ol>` : '<div class="muted small">The robber has not moved yet.</div>'
      }<div class="muted small">Robber now on: ${esc(hexName(board, s.robberHex))}</div></div>
    </div>
    <div class="chart"><div class="chart-head"><b>Who stole from whom</b></div>${stealTable}</div>`;
}

export function careerHtml(c: Career): string {
  const avgVP = c.gamesFinished ? (c.totalVP / c.gamesFinished).toFixed(1) : '–';
  const tile = (label: string, value: string, sub = '') => `<div class="tile"><div class="tile-v">${value}</div><div class="tile-l">${label}</div>${sub ? `<div class="muted tiny">${sub}</div>` : ''}</div>`;
  const breakdown = (title: string, m: Record<string, { played: number; won: number }>) => {
    const rows = Object.entries(m);
    if (!rows.length) return '';
    return `<div class="chart"><div class="chart-head"><b>${title}</b></div><table class="stat-table"><tr><th></th><th>Played</th><th>Won</th><th>Win rate</th></tr>${rows
      .map(([k, v]) => `<tr><td>${esc(k[0].toUpperCase() + k.slice(1))}</td><td>${v.played}</td><td>${v.won}</td><td>${pct(v.won, v.played)}</td></tr>`)
      .join('')}</table></div>`;
  };
  const hist = c.history.slice(0, 15);
  return `
    <div class="tiles">
      ${tile('Games played', String(c.gamesFinished), `${c.gamesStarted} started`)}
      ${tile('Games won', String(c.gamesWon))}
      ${tile('Win rate', pct(c.gamesWon, c.gamesFinished))}
      ${tile('Current streak', String(c.currentStreak), `best ${c.bestStreak}`)}
      ${tile('Fastest win', c.fastestWinRounds ? `${c.fastestWinRounds} rounds` : '–')}
      ${tile('Average VP', avgVP)}
    </div>
    <div class="chart-grid">
      ${breakdown('By map', c.byScenario)}
      ${breakdown('By hardest opponent', c.byLevel)}
    </div>
    ${diceChart(c.dice, 'All dice rolls in your games')}
    <div class="tiles small-tiles">
      ${tile('Sevens you rolled', String(c.yourSevens))}
      ${tile('Robber moved by you', String(c.robberMovedByYou))}
      ${tile('Cards you stole', String(c.youStole))}
      ${tile('Cards stolen from you', String(c.robbedYou))}
      ${tile('Cards the robber blocked', String(c.cardsBlockedForYou))}
      ${tile('Cards you discarded on 7s', String(c.cardsDiscardedByYou))}
    </div>
    <div class="chart"><div class="chart-head"><b>Recent games</b></div>${
      hist.length
        ? `<table class="stat-table history"><tr><th>Date</th><th>Map</th><th>Opponents</th><th>Result</th><th>Your VP</th><th>Rounds</th></tr>${hist
            .map(
              (h) => `<tr><td>${new Date(h.date).toLocaleDateString()}</td><td>${esc(h.scenario)}</td><td>${esc(h.opponents.join(', '))}</td><td class="${h.won ? 'yes' : 'no'}">${h.won ? 'Won' : `Lost (${esc(h.winner)})`}</td><td>${h.vp}/${h.target}</td><td>${h.rounds}</td></tr>`,
            )
            .join('')}</table>`
        : '<div class="muted small">No finished games yet.</div>'
    }</div>`;
}

/** Shared hover tooltip + table toggles for a container of charts. */
export function wireCharts(root: HTMLElement) {
  let tip = root.querySelector<HTMLElement>('.chart-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'chart-tip';
    tip.hidden = true;
    root.appendChild(tip);
  }
  const t = tip;
  root.querySelectorAll<HTMLElement>('[data-tip]').forEach((el) => {
    el.addEventListener('mouseenter', () => {
      t.textContent = el.dataset.tip!;
      t.hidden = false;
    });
    el.addEventListener('mousemove', (e) => {
      const r = root.getBoundingClientRect();
      t.style.left = `${(e as MouseEvent).clientX - r.left + 12}px`;
      t.style.top = `${(e as MouseEvent).clientY - r.top + root.scrollTop + 12}px`;
    });
    el.addEventListener('mouseleave', () => (t.hidden = true));
  });
  root.querySelectorAll<HTMLElement>('.tbl-toggle').forEach((b) =>
    b.addEventListener('click', () => {
      const tbl = b.closest('.chart')!.querySelector<HTMLElement>('.chart-table')!;
      tbl.hidden = !tbl.hidden;
      b.textContent = tbl.hidden ? 'Table' : 'Chart';
      b.closest('.chart')!.querySelector<HTMLElement>('.chart-svg')!.style.display = tbl.hidden ? '' : 'none';
    }),
  );
}
