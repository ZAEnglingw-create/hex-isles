// Original vector artwork for Hex Isles, drawn with lighting from the upper left so tiles,
// pieces and resources read as 3D objects. Unit space: a hex has corner radius 1.
// Shared gradients live in one hidden <svg> (see ensureGlobalDefs) so every SVG on the page,
// including the small card icons, can use them.
import type { Resource, Terrain } from '../engine/types';

export const TERRAIN_COLORS: Record<Terrain, [string, string]> = {
  forest: ['#4f8f45', '#1f4a22'],
  pasture: ['#a8d870', '#5f9a3a'],
  fields: ['#f2d675', '#c9962c'],
  hills: ['#d98a5c', '#94462a'],
  mountains: ['#a9b0ba', '#5a616c'],
  desert: ['#f1dfae', '#c7a865'],
  gold: ['#ffe27a', '#c9971a'],
  sea: ['#2f7fb7', '#1b5a8c'],
};

const TERRAIN_SIDE: Record<Terrain, string> = {
  forest: '#173a1a',
  pasture: '#466f2a',
  fields: '#94701f',
  hills: '#6e3119',
  mountains: '#424851',
  desert: '#9c824b',
  gold: '#8c6a12',
  sea: '#123f63',
};

export const RESOURCE_COLORS: Record<Resource, string> = {
  brick: '#c4593a',
  lumber: '#7a4e26',
  wool: '#8cc95c',
  grain: '#e8b830',
  ore: '#6f7c8c',
};

export const RESOURCE_LABEL: Record<Resource, string> = {
  brick: 'Brick',
  lumber: 'Lumber',
  wool: 'Wool',
  grain: 'Grain',
  ore: 'Ore',
};

// ------------------------------------------------------------------------------------------------
// Colour helpers
// ------------------------------------------------------------------------------------------------
export function shade(hex: string, f: number): string {
  // f > 0 lightens toward white, f < 0 darkens toward black
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const t = f < 0 ? 0 : 255;
  const p = Math.abs(f);
  r = Math.round((t - r) * p + r);
  g = Math.round((t - g) * p + g);
  b = Math.round((t - b) * p + b);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function hexPoints(r = 1, dy = 0): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = ((60 * i - 90) * Math.PI) / 180;
    pts.push(`${(Math.cos(a) * r).toFixed(4)},${(Math.sin(a) * r + dy).toFixed(4)}`);
  }
  return pts.join(' ');
}

// Deterministic pseudo-random for decoration placement
function prng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ------------------------------------------------------------------------------------------------
// Shared definitions
// ------------------------------------------------------------------------------------------------
function lin(id: string, stops: [number, string, number?][], x2 = 0, y2 = 1, x1 = 0, y1 = 0): string {
  return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops
    .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`)
    .join('')}</linearGradient>`;
}
function rad(id: string, stops: [number, string, number?][], cx = '50%', cy = '50%', r = '50%', fx?: string, fy?: string): string {
  return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}"${fx ? ` fx="${fx}" fy="${fy}"` : ''}>${stops
    .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`)
    .join('')}</radialGradient>`;
}

export function globalDefs(): string {
  const terrain = (Object.keys(TERRAIN_COLORS) as Terrain[])
    .map((t) => {
      const [a, b] = TERRAIN_COLORS[t];
      return lin(`g-${t}`, [[0, shade(a, 0.12)], [0.55, a], [1, b]], 0.7, 1, 0.2, 0);
    })
    .join('');
  return `<defs>
    ${terrain}
    ${lin('g-light', [[0, '#ffffff', 0.32], [0.38, '#ffffff', 0.04], [0.62, '#000000', 0], [1, '#000000', 0.28]], 0.65, 1, 0.25, 0)}
    ${lin('g-bevel', [[0, '#fff6dc', 0.9], [0.5, '#e9dcb8', 0.5], [1, '#5a4a2a', 0.6]], 0, 1)}
    ${rad('g-ocean', [[0, '#2f7fb4'], [0.6, '#1a5683'], [1, '#0b2a47']])}
    ${lin('g-sea', [[0, '#3a8fc6'], [1, '#1d5e90']], 0.4, 1, 0, 0)}
    ${rad('g-token', [[0, '#fffdf5'], [0.7, '#f3e8cc'], [1, '#d8c69c']], '42%', '38%', '62%')}
    ${lin('g-gloss', [[0, '#ffffff', 0.55], [0.45, '#ffffff', 0.08], [1, '#ffffff', 0]], 0, 1)}
    ${lin('g-bark', [[0, '#2f1a0b'], [0.25, '#6b4220'], [0.5, '#8c5a2c'], [0.75, '#5c3618'], [1, '#26150a']], 0, 1)}
    ${rad('g-endgrain', [[0, '#f6dba6'], [0.55, '#e2b371'], [0.85, '#c48c4a'], [1, '#8a5a2a']])}
    ${lin('g-brick-front', [[0, '#d9714a'], [1, '#a94326']], 0, 1)}
    ${lin('g-brick-top', [[0, '#f0a07c'], [1, '#df8060']], 0, 1)}
    ${lin('g-brick-side', [[0, '#9a3a1e'], [1, '#6f2611']], 1, 0)}
    ${lin('g-ore-lit', [[0, '#d5dde6'], [1, '#8d99a7']], 1, 1)}
    ${lin('g-ore-mid', [[0, '#8f9aa8'], [1, '#5f6976']], 1, 1)}
    ${lin('g-ore-dark', [[0, '#5c6571'], [1, '#2f353d']], 1, 1)}
    ${rad('g-kernel', [[0, '#fff3b0'], [0.55, '#e9bb45'], [1, '#a8741a']], '35%', '30%', '70%')}
    ${lin('g-stalk', [[0, '#e9c45a'], [1, '#a77a1c']], 1, 0)}
    ${rad('g-wool', [[0, '#ffffff'], [0.6, '#f1ede1'], [1, '#c8c0aa']], '35%', '30%', '75%')}
    ${rad('g-tree-round', [[0, '#7dbd5a'], [0.6, '#3f7f33'], [1, '#1f4a1d']], '35%', '30%', '70%')}
    ${rad('g-nugget', [[0, '#fff6c2'], [0.5, '#f2c33d'], [1, '#9a6a08']], '35%', '30%', '70%')}
    ${rad('g-robber', [[0, '#6a6070'], [0.7, '#2f2834'], [1, '#141016']], '35%', '25%', '80%')}
    ${rad('g-shadow', [[0, '#000000', 0.45], [1, '#000000', 0]])}
    ${lin('g-plank', [[0, '#c79a5e'], [1, '#8a6235']], 0, 1)}
    <clipPath id="clip-hex"><polygon points="${hexPoints(0.97)}"/></clipPath>
    <filter id="f-shadow" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0.02" dy="0.06" stdDeviation="0.04" flood-color="#000" flood-opacity="0.5"/></filter>
    <filter id="f-island" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0.05" dy="0.18" stdDeviation="0.14" flood-color="#04182b" flood-opacity="0.65"/></filter>
    <filter id="f-icon" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0.01" dy="0.03" stdDeviation="0.025" flood-color="#000" flood-opacity="0.45"/></filter>
  </defs>`;
}

let defsInstalled = false;
/** Install the shared gradients once into the document (needed by every inline SVG). */
export function ensureGlobalDefs() {
  if (defsInstalled || typeof document === 'undefined') return;
  const holder = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  holder.setAttribute('width', '0');
  holder.setAttribute('height', '0');
  holder.setAttribute('aria-hidden', 'true');
  holder.style.position = 'absolute';
  holder.style.width = '0';
  holder.style.height = '0';
  holder.innerHTML = globalDefs();
  document.body.prepend(holder);
  defsInstalled = true;
}

// ------------------------------------------------------------------------------------------------
// Terrain illustrations
// ------------------------------------------------------------------------------------------------
const groundShadow = (x: number, y: number, rx: number, ry = rx * 0.35) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#g-shadow)"/>`;

function conifer(x: number, y: number, s: number): string {
  const tier = (w: number, top: number, bot: number, lit: string, dark: string) =>
    `<polygon points="0,${top} ${-w},${bot} 0,${bot - 0.03}" fill="${lit}"/><polygon points="0,${top} ${w},${bot} 0,${bot - 0.03}" fill="${dark}"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s})">${groundShadow(0.06, 0.28, 0.2)}
    <rect x="-0.035" y="0.12" width="0.07" height="0.16" fill="#4a2d14"/><rect x="0" y="0.12" width="0.035" height="0.16" fill="#2e1b0b"/>
    ${tier(0.24, -0.02, 0.18, '#3d8a3a', '#1f5524')}${tier(0.19, -0.2, 0.03, '#4c9c45', '#25602a')}${tier(0.13, -0.38, -0.13, '#5aae50', '#2c6c30')}
  </g>`;
}

function roundTree(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">${groundShadow(0.06, 0.24, 0.2)}
    <rect x="-0.03" y="0.05" width="0.06" height="0.19" fill="#4a2d14"/>
    <circle cx="0" cy="-0.06" r="0.19" fill="url(#g-tree-round)"/><circle cx="-0.11" cy="0.02" r="0.12" fill="url(#g-tree-round)"/><circle cx="0.11" cy="0.03" r="0.12" fill="url(#g-tree-round)"/>
  </g>`;
}

function sheep(x: number, y: number, s: number, flip: boolean): string {
  return `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})">${groundShadow(0.02, 0.2, 0.3, 0.07)}
    <rect x="-0.17" y="0.06" width="0.05" height="0.15" rx="0.02" fill="#2c2620"/><rect x="0.1" y="0.06" width="0.05" height="0.15" rx="0.02" fill="#2c2620"/>
    <ellipse cx="0" cy="0" rx="0.27" ry="0.17" fill="url(#g-wool)"/>
    <circle cx="-0.15" cy="-0.08" r="0.1" fill="url(#g-wool)"/><circle cx="0.02" cy="-0.12" r="0.11" fill="url(#g-wool)"/><circle cx="0.15" cy="-0.06" r="0.09" fill="url(#g-wool)"/>
    <ellipse cx="0.29" cy="-0.06" rx="0.09" ry="0.075" fill="#2f2a25"/><ellipse cx="0.26" cy="-0.12" rx="0.04" ry="0.025" fill="#2f2a25" transform="rotate(-30 0.26 -0.12)"/>
    <circle cx="0.32" cy="-0.08" r="0.012" fill="#e9e2d0"/>
  </g>`;
}

function grassTuft(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke="#3f7a2a" stroke-width="0.025" stroke-linecap="round" fill="none"><path d="M0,0 q-0.03,-0.08 -0.07,-0.1"/><path d="M0,0 q0,-0.1 0.01,-0.13"/><path d="M0,0 q0.04,-0.07 0.08,-0.09"/></g>`;
}

function wheatStalk(x: number, y: number, s: number, lean = 0): string {
  let k = '';
  for (let i = 0; i < 5; i++) {
    const yy = -0.32 + i * 0.075;
    k += `<ellipse cx="-0.04" cy="${yy}" rx="0.035" ry="0.06" transform="rotate(-28 -0.04 ${yy})" fill="url(#g-kernel)"/><ellipse cx="0.04" cy="${yy}" rx="0.035" ry="0.06" transform="rotate(28 0.04 ${yy})" fill="url(#g-kernel)"/>`;
  }
  return `<g transform="translate(${x} ${y}) rotate(${lean}) scale(${s})"><path d="M0,0.32 Q0.01,0 0,-0.38" stroke="url(#g-stalk)" stroke-width="0.03" fill="none"/>${k}<ellipse cx="0" cy="-0.4" rx="0.03" ry="0.055" fill="url(#g-kernel)"/></g>`;
}

function sheaf(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">${groundShadow(0.03, 0.3, 0.22)}${wheatStalk(-0.08, 0, 0.8, -14)}${wheatStalk(0.08, 0, 0.8, 14)}${wheatStalk(0, -0.02, 0.85, 0)}
    <rect x="-0.09" y="0.02" width="0.18" height="0.05" rx="0.02" fill="#8a5a24"/></g>`;
}

function peak(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">${groundShadow(0.05, 0.36, 0.45, 0.1)}
    <polygon points="-0.5,0.36 -0.02,-0.46 0.1,0.36" fill="#9aa3ae"/>
    <polygon points="-0.02,-0.46 0.5,0.36 0.1,0.36" fill="#5b636e"/>
    <polygon points="-0.02,-0.46 -0.16,-0.22 -0.08,-0.17 -0.02,-0.24 0.05,-0.15 0.14,-0.2" fill="#f7f9fb"/>
    <polygon points="-0.02,-0.46 0.14,-0.2 0.05,-0.15 0.03,-0.3" fill="#cfd7e0"/>
    <path d="M-0.3,0.1 L-0.12,0.02 M-0.22,0.24 L0,0.16 M0.18,0.05 L0.3,0.18" stroke="#6b737e" stroke-width="0.025" opacity="0.7"/>
  </g>`;
}

function mound(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">${groundShadow(0.05, 0.2, 0.42, 0.09)}
    <path d="M-0.45,0.2 Q-0.18,-0.32 0.12,0.2 Z" fill="#c76f46"/><path d="M-0.1,-0.05 Q0.05,-0.12 0.12,0.2 L-0.02,0.2 Z" fill="#9c4a2a"/>
    <path d="M-0.05,0.2 Q0.22,-0.2 0.47,0.2 Z" fill="#b65e3a"/><path d="M0.2,-0.02 Q0.36,0.02 0.47,0.2 L0.26,0.2 Z" fill="#8a3e22"/></g>`;
}

function brickStack(x: number, y: number, s: number): string {
  // small isometric stack of bricks
  const b = (bx: number, by: number) =>
    `<g transform="translate(${bx} ${by})"><polygon points="0,0 0.16,0 0.22,-0.05 0.06,-0.05" fill="url(#g-brick-top)"/><rect x="0" y="0" width="0.16" height="0.07" fill="url(#g-brick-front)"/><polygon points="0.16,0 0.22,-0.05 0.22,0.02 0.16,0.07" fill="url(#g-brick-side)"/></g>`;
  return `<g transform="translate(${x} ${y}) scale(${s})">${groundShadow(0.1, 0.08, 0.3, 0.06)}${b(-0.17, 0)}${b(0, 0)}${b(-0.09, -0.07)}</g>`;
}

function dune(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-0.5,0.16 Q-0.12,-0.24 0.5,0.16 Z" fill="#e3c98a"/><path d="M-0.12,-0.08 Q0.2,-0.02 0.5,0.16 L0.05,0.16 Z" fill="#c9ab69"/></g>`;
}

function cactus(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">${groundShadow(0.05, 0.25, 0.18, 0.05)}
    <rect x="-0.06" y="-0.3" width="0.12" height="0.55" rx="0.06" fill="#6e9e56"/><rect x="0.01" y="-0.3" width="0.05" height="0.55" rx="0.025" fill="#4c7a3a"/>
    <path d="M-0.06,0.02 h-0.1 a0.04 0.04 0 0 1 -0.04,-0.04 v-0.12" stroke="#6e9e56" stroke-width="0.08" fill="none" stroke-linecap="round"/>
    <path d="M0.06,-0.06 h0.09 a0.04 0.04 0 0 0 0.04,-0.04 v-0.1" stroke="#4c7a3a" stroke-width="0.08" fill="none" stroke-linecap="round"/></g>`;
}

function rock(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">${groundShadow(0.02, 0.08, 0.16, 0.04)}<polygon points="-0.14,0.07 -0.08,-0.07 0.05,-0.09 0.14,0.07" fill="#b49b6e"/><polygon points="0.05,-0.09 0.14,0.07 0.02,0.07" fill="#8a7550"/></g>`;
}

function nugget(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">${groundShadow(0.02, 0.12, 0.25, 0.06)}<polygon points="-0.25,0.1 -0.12,-0.16 0.16,-0.16 0.27,0.07 0.05,0.18" fill="url(#g-nugget)" stroke="#8a5e06" stroke-width="0.02"/><polygon points="-0.12,-0.16 0.02,-0.04 0.16,-0.16" fill="#fff7cf" opacity="0.8"/></g>`;
}

function waves(seed: number): string {
  const r = prng(seed + 11);
  let w = '';
  for (let i = 0; i < 4; i++) {
    const x = -0.55 + r() * 0.8;
    const y = -0.55 + r() * 1.05;
    w += `<path d="M${x.toFixed(2)},${y.toFixed(2)} q0.09,-0.07 0.18,0 t0.18,0" />`;
  }
  return `<g stroke="#a9dbf5" stroke-width="0.03" fill="none" opacity="0.45" stroke-linecap="round">${w}</g>`;
}

/** Decorations avoid the centre (number token) and are drawn back-to-front. */
export function terrainArt(t: Terrain, seed: number): string {
  const r = prng(seed * 7919 + 17);
  const spots: [number, number][] = [];
  const want = t === 'forest' ? 9 : t === 'fields' ? 8 : t === 'pasture' ? 7 : t === 'mountains' ? 3 : t === 'hills' ? 4 : 5;
  for (let tries = 0; spots.length < want && tries < 200; tries++) {
    const a = r() * Math.PI * 2;
    const d = 0.42 + r() * 0.35;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d * 0.95;
    if (Math.abs(x) > 0.72 || Math.abs(y) > 0.66 || Math.abs(x) * 0.5 + Math.abs(y) > 0.82) continue;
    if (spots.some(([sx, sy]) => Math.hypot(sx - x, sy - y) < (t === 'mountains' ? 0.42 : t === 'hills' ? 0.34 : 0.24))) continue;
    spots.push([x, y]);
  }
  spots.sort((a, b) => a[1] - b[1]);
  const out: string[] = [];
  if (t === 'fields') {
    // ploughed rows clipped to the tile
    let rows = '';
    for (let i = -6; i <= 6; i++) rows += `<path d="M-1.2,${i * 0.16} Q0,${i * 0.16 - 0.08} 1.2,${i * 0.16 + 0.05}" stroke="${i % 2 ? '#d9ab3e' : '#f5d777'}" stroke-width="0.07" fill="none" opacity="0.55"/>`;
    out.push(`<g clip-path="url(#clip-hex)">${rows}</g>`);
  }
  if (t === 'pasture') for (let i = 0; i < 10; i++) out.push(grassTuft(-0.7 + r() * 1.4, -0.6 + r() * 1.2, 0.9));
  if (t === 'sea') return waves(seed);
  spots.forEach(([x, y], i) => {
    const s = 0.75 + r() * 0.25;
    switch (t) {
      case 'forest':
        out.push(i % 3 === 2 ? roundTree(x, y, s * 0.85) : conifer(x, y, s * 0.85));
        break;
      case 'pasture':
        out.push(i < 3 ? sheep(x, y, s * 0.55, r() < 0.5) : `<circle cx="${x}" cy="${y}" r="0.025" fill="${r() < 0.5 ? '#fff6a8' : '#f2f2f2'}"/>`);
        break;
      case 'fields':
        out.push(i % 3 === 0 ? sheaf(x, y, s * 0.55) : wheatStalk(x, y, s * 0.45, (r() - 0.5) * 20));
        break;
      case 'mountains':
        out.push(peak(x, y, s * 0.95));
        break;
      case 'hills':
        out.push(i % 2 ? brickStack(x, y, s * 0.9) : mound(x, y, s * 0.8));
        break;
      case 'desert':
        out.push(i === 1 ? cactus(x, y, s * 0.6) : i % 2 ? rock(x, y, s) : dune(x, y, s * 0.9));
        break;
      case 'gold':
        out.push(i % 2 ? nugget(x, y, s * 0.7) : rock(x, y, s));
        break;
    }
  });
  return out.join('');
}

/** A tile with thickness: side wall, lit top, decorations, bevelled rim. */
export function tileSvg(t: Terrain, seed: number): string {
  if (t === 'sea') return `<polygon points="${hexPoints(1.01)}" fill="url(#g-sea)" stroke="#1a5785" stroke-width="0.02"/>${waves(seed)}`;
  return `<polygon points="${hexPoints(0.975, 0.13)}" fill="${TERRAIN_SIDE[t]}"/>
    <polygon points="${hexPoints(0.975)}" fill="url(#g-${t})"/>
    ${terrainArt(t, seed)}
    <polygon points="${hexPoints(0.975)}" fill="url(#g-light)" pointer-events="none"/>
    <polygon points="${hexPoints(0.955)}" fill="none" stroke="url(#g-bevel)" stroke-width="0.045"/>`;
}

export function pipDots(n: number): number {
  return 6 - Math.abs(7 - n);
}

export function numberToken(n: number): string {
  const red = n === 6 || n === 8;
  const pips = pipDots(n);
  const ink = red ? '#b8231a' : '#2b2b2b';
  let dots = '';
  for (let i = 0; i < pips; i++) dots += `<circle cx="${(i - (pips - 1) / 2) * 0.075}" cy="0.16" r="0.027"/>`;
  return `<g class="token">
    <ellipse cx="0.03" cy="0.1" rx="0.34" ry="0.3" fill="url(#g-shadow)"/>
    <circle cy="0.045" r="0.31" fill="#b39a68"/>
    <circle r="0.31" fill="url(#g-token)"/>
    <circle r="0.255" fill="none" stroke="#c9b384" stroke-width="0.015"/>
    <text y="0.06" text-anchor="middle" font-size="${red ? 0.27 : 0.24}" font-weight="700" font-family="Georgia, serif" fill="${ink}">${n}</text>
    <g fill="${ink}">${dots}</g>
  </g>`;
}

// ------------------------------------------------------------------------------------------------
// Resource illustrations (unit box -0.5..0.5) — used on cards, harbors and flying animations
// ------------------------------------------------------------------------------------------------
function logPiece(x: number, y: number, len: number, r: number): string {
  // horizontal log seen from the front-right: bark body + end grain with rings
  return `<g transform="translate(${x} ${y})">
    <rect x="${-len / 2}" y="${-r}" width="${len}" height="${r * 2}" rx="${r * 0.3}" fill="url(#g-bark)"/>
    <path d="M${-len / 2 + 0.05},${-r * 0.35} h${len * 0.5} M${-len / 2 + 0.12},${r * 0.3} h${len * 0.45} M${-len / 2 + 0.02},${r * 0.05} h${len * 0.25}" stroke="#2a170a" stroke-width="0.012" opacity="0.6"/>
    <ellipse cx="${len / 2}" cy="0" rx="${r * 0.55}" ry="${r}" fill="url(#g-endgrain)" stroke="#5c3618" stroke-width="0.018"/>
    <ellipse cx="${len / 2}" cy="0" rx="${r * 0.36}" ry="${r * 0.66}" fill="none" stroke="#b9854a" stroke-width="0.01"/>
    <ellipse cx="${len / 2}" cy="0" rx="${r * 0.18}" ry="${r * 0.33}" fill="none" stroke="#b9854a" stroke-width="0.01"/>
    <circle cx="${len / 2}" cy="0" r="${r * 0.06}" fill="#9a6a34"/>
  </g>`;
}

function brickPiece(x: number, y: number, w = 0.34, hgt = 0.13, d = 0.1): string {
  return `<g transform="translate(${x} ${y})">
    <polygon points="0,0 ${w},0 ${w + d},${-d * 0.6} ${d},${-d * 0.6}" fill="url(#g-brick-top)"/>
    <rect x="0" y="0" width="${w}" height="${hgt}" fill="url(#g-brick-front)"/>
    <polygon points="${w},0 ${w + d},${-d * 0.6} ${w + d},${hgt - d * 0.6} ${w},${hgt}" fill="url(#g-brick-side)"/>
    <circle cx="${w * 0.25}" cy="${hgt * 0.5}" r="0.012" fill="#7a2c14" opacity="0.6"/><circle cx="${w * 0.7}" cy="${hgt * 0.35}" r="0.01" fill="#7a2c14" opacity="0.6"/>
    <rect x="0" y="0" width="${w}" height="0.018" fill="#ffd2b8" opacity="0.35"/>
  </g>`;
}

export function resourceIcon(r: Resource): string {
  switch (r) {
    case 'brick':
      return `<g filter="url(#f-icon)">${brickPiece(-0.4, 0.17)}${brickPiece(-0.02, 0.17)}${brickPiece(-0.22, 0.0)}${brickPiece(-0.06, -0.17, 0.3)}</g>`;
    case 'lumber':
      return `<g filter="url(#f-icon)">${logPiece(-0.07, 0.2, 0.62, 0.12)}${logPiece(0.02, 0.2, 0.62, 0.12).replace('translate(0.02 0.2)', 'translate(-0.04 0.2)')}${logPiece(-0.01, -0.03, 0.62, 0.12)}${logPiece(0.04, -0.25, 0.55, 0.11)}</g>`;
    case 'wool':
      return `<g filter="url(#f-icon)">
        ${[[-0.22, 0.08, 0.17], [0.02, 0.12, 0.19], [0.22, 0.06, 0.16], [-0.12, -0.1, 0.17], [0.12, -0.12, 0.18], [0, -0.26, 0.13], [-0.3, -0.08, 0.11], [0.32, -0.1, 0.11]]
          .map(([x, y, rr]) => `<circle cx="${x}" cy="${y}" r="${rr}" fill="url(#g-wool)"/>`)
          .join('')}
        ${[[-0.14, 0.06], [0.08, 0.02], [0.2, -0.12], [-0.02, -0.18], [-0.24, -0.06]].map(([x, y]) => `<path d="M${x},${y} q0.04,-0.05 0.08,0" stroke="#bdb39a" stroke-width="0.015" fill="none"/>`).join('')}
      </g>`;
    case 'grain':
      return `<g filter="url(#f-icon)">${wheatStalk(-0.16, 0.02, 1.05, -18)}${wheatStalk(0.16, 0.02, 1.05, 18)}${wheatStalk(-0.07, -0.02, 1.15, -6)}${wheatStalk(0.07, -0.02, 1.15, 6)}${wheatStalk(0, -0.04, 1.2, 0)}
        <rect x="-0.13" y="0.12" width="0.26" height="0.07" rx="0.03" fill="#8a5a24"/><rect x="-0.13" y="0.12" width="0.26" height="0.025" rx="0.012" fill="#b98a4c"/></g>`;
    case 'ore':
      return `<g filter="url(#f-icon)">
        <polygon points="-0.42,0.28 -0.3,-0.05 -0.08,-0.2 0.02,0.28" fill="url(#g-ore-mid)"/>
        <polygon points="-0.3,-0.05 -0.08,-0.2 -0.14,0.05" fill="url(#g-ore-lit)"/>
        <polygon points="-0.08,-0.2 0.02,0.28 -0.14,0.05" fill="url(#g-ore-dark)"/>
        <polygon points="-0.1,0.3 0.02,-0.12 0.22,-0.34 0.42,-0.02 0.38,0.3" fill="url(#g-ore-mid)"/>
        <polygon points="0.02,-0.12 0.22,-0.34 0.2,-0.04" fill="url(#g-ore-lit)"/>
        <polygon points="0.22,-0.34 0.42,-0.02 0.2,-0.04" fill="url(#g-ore-dark)"/>
        <polygon points="0.2,-0.04 0.42,-0.02 0.38,0.3 0.16,0.3" fill="url(#g-ore-dark)" opacity="0.85"/>
        <path d="M-0.05,0.18 l0.12,-0.08 l0.08,0.04 M0.24,0.1 l0.08,0.06 M-0.32,0.18 l0.1,-0.05" stroke="#e3eef8" stroke-width="0.02" stroke-linecap="round"/>
        <circle cx="0.06" cy="0.06" r="0.018" fill="#fff"/><circle cx="-0.24" cy="0.05" r="0.014" fill="#fff"/><circle cx="0.3" cy="0.16" r="0.014" fill="#dce8f3"/>
      </g>`;
  }
}

export function resourceIconSvg(r: Resource, size = 22): string {
  ensureGlobalDefs();
  return `<svg width="${size}" height="${size}" viewBox="-0.55 -0.55 1.1 1.1" aria-hidden="true">${resourceIcon(r)}</svg>`;
}

// ------------------------------------------------------------------------------------------------
// Player pieces (3/4 view, lit from upper left)
// ------------------------------------------------------------------------------------------------
export function settlementShape(color: string): string {
  const front = color;
  const side = shade(color, -0.35);
  const roofLit = shade(color, -0.15);
  const roofDark = shade(color, -0.5);
  return `<g>
    <ellipse cx="0.04" cy="0.15" rx="0.22" ry="0.06" fill="url(#g-shadow)"/>
    <polygon points="-0.15,0.14 0.05,0.14 0.05,-0.02 -0.05,-0.13 -0.15,-0.02" fill="${front}" stroke="#1a1a1a" stroke-width="0.016" stroke-linejoin="round"/>
    <polygon points="0.05,0.14 0.15,0.08 0.15,-0.07 0.05,-0.02" fill="${side}" stroke="#1a1a1a" stroke-width="0.016" stroke-linejoin="round"/>
    <polygon points="-0.05,-0.13 0.05,-0.19 0.15,-0.07 0.05,-0.02" fill="${roofDark}" stroke="#1a1a1a" stroke-width="0.016" stroke-linejoin="round"/>
    <polygon points="-0.05,-0.13 -0.15,-0.02 -0.16,-0.01 -0.05,-0.15 0.05,-0.21 0.05,-0.19" fill="${roofLit}"/>
    <rect x="-0.08" y="0.04" width="0.06" height="0.1" fill="${shade(color, -0.6)}"/>
    <polygon points="-0.15,-0.02 -0.05,-0.13 0.05,-0.02 0.05,0.0 -0.15,0.0" fill="#fff" opacity="0.18"/>
  </g>`;
}

export function cityShape(color: string): string {
  const front = color;
  const side = shade(color, -0.35);
  const roof = shade(color, -0.5);
  const lit = shade(color, 0.18);
  const win = shade(color, -0.65);
  return `<g>
    <ellipse cx="0.05" cy="0.17" rx="0.3" ry="0.07" fill="url(#g-shadow)"/>
    <!-- hall -->
    <polygon points="-0.27,0.16 -0.02,0.16 -0.02,0.0 -0.27,0.0" fill="${front}" stroke="#1a1a1a" stroke-width="0.016"/>
    <polygon points="-0.27,0.0 -0.02,0.0 0.06,-0.05 -0.19,-0.05" fill="${lit}" stroke="#1a1a1a" stroke-width="0.016"/>
    <rect x="-0.22" y="0.05" width="0.05" height="0.06" fill="${win}"/><rect x="-0.12" y="0.05" width="0.05" height="0.06" fill="${win}"/>
    <!-- tower -->
    <polygon points="-0.02,0.16 0.12,0.16 0.12,-0.12 0.05,-0.24 -0.02,-0.12" fill="${front}" stroke="#1a1a1a" stroke-width="0.016" stroke-linejoin="round"/>
    <polygon points="0.12,0.16 0.2,0.11 0.2,-0.17 0.12,-0.12" fill="${side}" stroke="#1a1a1a" stroke-width="0.016" stroke-linejoin="round"/>
    <polygon points="0.05,-0.24 0.13,-0.29 0.2,-0.17 0.12,-0.12" fill="${roof}" stroke="#1a1a1a" stroke-width="0.016" stroke-linejoin="round"/>
    <rect x="0.02" y="-0.07" width="0.06" height="0.08" rx="0.03" fill="${win}"/>
    <rect x="0.02" y="0.07" width="0.06" height="0.09" fill="${win}"/>
    <polygon points="-0.02,-0.12 0.05,-0.24 0.12,-0.12 0.12,-0.1 -0.02,-0.1" fill="#fff" opacity="0.2"/>
  </g>`;
}

/** Road drawn as a bevelled bar with visible thickness (thickness offset stays vertical on screen). */
export function roadShape(color: string, angle: number): string {
  return `<g>
    <g transform="translate(0.01 0.05) rotate(${angle})"><rect x="-0.33" y="-0.07" width="0.66" height="0.14" rx="0.05" fill="#000" opacity="0.28"/></g>
    <g transform="translate(0 0.035) rotate(${angle})"><rect x="-0.33" y="-0.065" width="0.66" height="0.13" rx="0.05" fill="${shade(color, -0.45)}"/></g>
    <g transform="rotate(${angle})"><rect x="-0.33" y="-0.065" width="0.66" height="0.13" rx="0.05" fill="${color}" stroke="${shade(color, -0.55)}" stroke-width="0.015"/>
      <rect x="-0.3" y="-0.055" width="0.6" height="0.05" rx="0.025" fill="url(#g-gloss)"/></g>
  </g>`;
}

export function robberShape(): string {
  return `<g>
    <ellipse cx="0.03" cy="0.27" rx="0.2" ry="0.06" fill="url(#g-shadow)"/>
    <path d="M-0.15,0.26 Q-0.17,-0.02 -0.08,-0.09 L0.08,-0.09 Q0.17,-0.02 0.15,0.26 Q0,0.3 -0.15,0.26 Z" fill="url(#g-robber)" stroke="#0d0a0f" stroke-width="0.02"/>
    <circle cx="0" cy="-0.17" r="0.11" fill="url(#g-robber)" stroke="#0d0a0f" stroke-width="0.02"/>
    <path d="M-0.1,-0.2 Q0,-0.3 0.1,-0.2" stroke="#4d4552" stroke-width="0.02" fill="none"/>
    <circle cx="-0.035" cy="-0.17" r="0.018" fill="#ffd24d"/><circle cx="0.035" cy="-0.17" r="0.018" fill="#ffd24d"/>
    <path d="M-0.09,-0.02 Q-0.12,0.1 -0.1,0.22" stroke="#ffffff" stroke-width="0.02" opacity="0.18" fill="none"/>
  </g>`;
}

export function harborBadge(label: string, color: string | null, icon: string | null): string {
  return `<g>
    <ellipse cx="0.02" cy="0.06" rx="0.27" ry="0.24" fill="url(#g-shadow)"/>
    <circle cy="0.035" r="0.25" fill="#6e4f2a"/>
    <circle r="0.25" fill="#f7ecd2" stroke="#7a5a32" stroke-width="0.025"/>
    <circle r="0.25" fill="url(#g-light)" opacity="0.6"/>
    ${icon ? `<g transform="translate(0 -0.07) scale(0.3)">${icon}</g>` : `<g transform="translate(0 -0.06) scale(0.17)" fill="#5a3d1c"><path d="M-0.6,0.2 L0.6,0.2 L0.4,0.45 L-0.4,0.45 Z"/><rect x="-0.03" y="-0.6" width="0.06" height="0.8"/><path d="M0.05,-0.55 L0.5,0.1 L0.05,0.1 Z" fill="#f1e4c4" stroke="#5a3d1c" stroke-width="0.05"/></g>`}
    <text y="${0.15}" text-anchor="middle" font-size="0.12" font-weight="700" font-family="Verdana, sans-serif" fill="${color ?? '#3b2a14'}">${label}</text>
  </g>`;
}

export const DEV_LABEL: Record<string, string> = {
  knight: 'Knight',
  victoryPoint: 'Victory Point',
  roadBuilding: 'Road Building',
  yearOfPlenty: 'Year of Plenty',
  monopoly: 'Monopoly',
};

export const DEV_HELP: Record<string, string> = {
  knight: 'Move the robber and steal 1 card. Counts toward Largest Army.',
  victoryPoint: '1 hidden victory point. Counts automatically.',
  roadBuilding: 'Build 2 roads for free.',
  yearOfPlenty: 'Take any 2 resources from the bank.',
  monopoly: 'Name a resource; every opponent gives you all of it.',
};

export function devIcon(type: string): string {
  switch (type) {
    case 'knight':
      return `<g><path d="M-0.04,-0.4 L0.04,-0.4 L0.05,0.12 L-0.05,0.12 Z" fill="#dfe6ee" stroke="#5b6672" stroke-width="0.02"/><path d="M0,-0.4 L0.04,-0.4 L0.05,0.12 L0,0.12 Z" fill="#a9b5c2"/><rect x="-0.18" y="0.1" width="0.36" height="0.06" rx="0.02" fill="#d4a93a" stroke="#7a5a12" stroke-width="0.015"/><rect x="-0.035" y="0.16" width="0.07" height="0.18" fill="#7a4a24"/><circle cy="0.37" r="0.045" fill="#d4a93a"/></g>`;
    case 'victoryPoint':
      return `<g><circle r="0.2" fill="url(#g-nugget)" stroke="#a37a12" stroke-width="0.02"/>${Array.from({ length: 8 }, (_, i) => `<line x1="0" y1="-0.26" x2="0" y2="-0.37" stroke="#f4c542" stroke-width="0.05" stroke-linecap="round" transform="rotate(${i * 45})"/>`).join('')}</g>`;
    case 'roadBuilding':
      return `<g>${roadShape('#c49a5a', -20).replace('<g>', '<g transform="translate(-0.05 -0.1) scale(0.75)">')}${roadShape('#c49a5a', -20).replace('<g>', '<g transform="translate(0.05 0.12) scale(0.75)">')}</g>`;
    case 'yearOfPlenty':
      return `<g transform="scale(0.85)">${resourceIcon('grain')}</g>`;
    case 'monopoly':
      return `<g><circle cx="-0.1" cy="0.06" r="0.16" fill="url(#g-nugget)" stroke="#a37a12" stroke-width="0.02"/><circle cx="0.12" cy="-0.06" r="0.16" fill="url(#g-nugget)" stroke="#a37a12" stroke-width="0.02"/></g>`;
    default:
      return '';
  }
}
