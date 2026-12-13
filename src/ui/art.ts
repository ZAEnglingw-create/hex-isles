// Original vector artwork for Hex Isles, drawn with lighting from the upper left so tiles,
// pieces and resources read as 3D objects. Unit space: a hex has corner radius 1.
// Shared gradients live in one hidden <svg> (see ensureGlobalDefs) so every SVG on the page,
// including the small card icons, can use them.
import type { Resource, Terrain } from '../engine/types';

export const TERRAIN_COLORS: Record<Terrain, [string, string]> = {
  forest: ['#3f8f3c', '#163f1d'],
  pasture: ['#a8d870', '#5f9a3a'],
  fields: ['#f2d675', '#c9962c'],
  hills: ['#d98a5c', '#94462a'],
  mountains: ['#8f9aa8', '#4a525e'],
  desert: ['#f1dfae', '#c7a865'],
  gold: ['#ffe27a', '#c9971a'],
  sea: ['#2f7fb7', '#1b5a8c'],
  fog: ['#eef3f7', '#b9c6d2'],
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
    <filter id="f-halo" x="-40%" y="-40%" width="180%" height="180%"><feMorphology in="SourceAlpha" operator="dilate" radius="0.03" result="d1"/><feFlood flood-color="#ffffff"/><feComposite in2="d1" operator="in" result="white"/><feMorphology in="SourceAlpha" operator="dilate" radius="0.052" result="d2"/><feFlood flood-color="#0b0f14" flood-opacity="0.85"/><feComposite in2="d2" operator="in" result="dark"/><feMerge><feMergeNode in="dark"/><feMergeNode in="white"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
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


// ---------- Feature scenes: forest (wood) and mountains (ore) ----------
function pine(x: number, y: number, s: number, hue: 0 | 1 | 2): string {
  const pal = [
    ['#5fb35a', '#2f7d3a', '#1b5228'],
    ['#6cc066', '#358a40', '#1d5a2c'],
    ['#4fa452', '#2a7035', '#164722'],
  ][hue];
  const tier = (w: number, top: number, bot: number) =>
    `<polygon points="0,${top} ${-w},${bot} ${-w * 0.25},${bot - 0.04} 0,${bot + 0.01}" fill="${pal[1]}"/>` +
    `<polygon points="0,${top} ${w},${bot} ${w * 0.25},${bot - 0.04} 0,${bot + 0.01}" fill="${pal[2]}"/>` +
    `<path d="M0,${top} L${-w * 0.92},${bot - 0.01}" stroke="${pal[0]}" stroke-width="0.025" stroke-linecap="round"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0.07" cy="0.33" rx="0.26" ry="0.07" fill="#0b2a12" opacity="0.45"/>
    <rect x="-0.035" y="0.18" width="0.07" height="0.15" fill="#5a3418"/>
    ${tier(0.27, -0.02, 0.24)}${tier(0.22, -0.2, 0.07)}${tier(0.16, -0.38, -0.1)}${tier(0.1, -0.52, -0.27)}
  </g>`;
}

function autumnTree(x: number, y: number, s: number, warm: boolean): string {
  const [l, m, d] = warm ? ['#ffb347', '#e8742a', '#a8461b'] : ['#ffd25e', '#e0a320', '#9a6a10'];
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0.06" cy="0.3" rx="0.22" ry="0.06" fill="#0b2a12" opacity="0.45"/>
    <path d="M-0.03,0.3 L-0.02,0.02 L0.03,0.02 L0.04,0.3 Z" fill="#5a3418"/>
    <circle cx="0.05" cy="-0.06" r="0.2" fill="${d}"/><circle cx="-0.1" cy="0.02" r="0.14" fill="${m}"/><circle cx="0.12" cy="0.04" r="0.13" fill="${d}"/>
    <circle cx="-0.02" cy="-0.12" r="0.15" fill="${m}"/><circle cx="-0.06" cy="-0.16" r="0.08" fill="${l}"/>
  </g>`;
}

function logPile(x: number, y: number, s: number): string {
  const end = (cx: number, cy: number) =>
    `<circle cx="${cx}" cy="${cy}" r="0.075" fill="url(#g-endgrain)" stroke="#5c3618" stroke-width="0.015"/><circle cx="${cx}" cy="${cy}" r="0.04" fill="none" stroke="#b9854a" stroke-width="0.008"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0.02" cy="0.13" rx="0.3" ry="0.07" fill="#0b2a12" opacity="0.5"/>
    <rect x="-0.3" y="-0.02" width="0.5" height="0.15" rx="0.07" fill="url(#g-bark)"/>
    <rect x="-0.26" y="-0.15" width="0.44" height="0.15" rx="0.07" fill="url(#g-bark)"/>
    ${end(0.2, 0.055)}${end(0.18, -0.075)}
    <ellipse cx="-0.42" cy="0.06" rx="0.1" ry="0.05" fill="#8a5a2c"/><rect x="-0.52" y="0.06" width="0.2" height="0.07" fill="#6b4220"/><ellipse cx="-0.42" cy="0.06" rx="0.1" ry="0.045" fill="url(#g-endgrain)"/>
    <path d="M-0.42,0.04 L-0.33,-0.2" stroke="#7a4a24" stroke-width="0.035" stroke-linecap="round"/>
    <path d="M-0.36,-0.22 L-0.26,-0.2 L-0.29,-0.12 Z" fill="#cfd7e0" stroke="#5b6672" stroke-width="0.012"/>
  </g>`;
}

function forestScene(r: () => number): string {
  const out: string[] = [];
  // dark undergrowth texture
  let floor = '';
  for (let i = 0; i < 14; i++) floor += `<ellipse cx="${(-0.8 + r() * 1.6).toFixed(2)}" cy="${(-0.8 + r() * 1.6).toFixed(2)}" rx="${(0.15 + r() * 0.2).toFixed(2)}" ry="${(0.08 + r() * 0.1).toFixed(2)}" fill="#1a4a22" opacity="0.35"/>`;
  out.push(`<g clip-path="url(#clip-hex)">${floor}</g>`);
  const pts: [number, number][] = [];
  for (let gy = -0.62; gy <= 0.66; gy += 0.2) {
    for (let gx = -0.78; gx <= 0.78; gx += 0.21) {
      const x = gx + (r() - 0.5) * 0.1 + (Math.round(gy * 5) % 2 ? 0.1 : 0);
      const y = gy + (r() - 0.5) * 0.08;
      if (Math.abs(x) * 0.5 + Math.abs(y) > 0.8 || Math.abs(x) > 0.78) continue; // inside hex
      if (Math.hypot(x, y) < 0.4) continue; // keep the number token clear
      if (x > 0.15 && x < 0.7 && y > 0.28 && y < 0.66) continue; // room for the log pile
      pts.push([x, y]);
    }
  }
  pts.sort((a, b) => a[1] - b[1]);
  for (const [x, y] of pts) {
    const k = r();
    const s = 0.42 + r() * 0.16;
    out.push(k < 0.12 ? autumnTree(x, y, s * 0.95, true) : k < 0.2 ? autumnTree(x, y, s * 0.95, false) : pine(x, y, s, (Math.floor(r() * 3) as 0 | 1 | 2)));
  }
  out.push(logPile(0.42, 0.48, 0.62));
  return out.join('');
}

function mountainScene(r: () => number): string {
  const peakShape = (x: number, y: number, w: number, h: number, lit: string, dark: string, snow: boolean, far: boolean) => {
    const top = `${x + w * 0.05},${y - h}`;
    const left = `${x - w},${y}`;
    const right = `${x + w},${y}`;
    const mid = `${x + w * 0.18},${y}`;
    const cap = snow
      ? `<polygon points="${top} ${x - w * 0.32},${y - h * 0.62} ${x - w * 0.15},${y - h * 0.68} ${x - w * 0.02},${y - h * 0.58} ${x + w * 0.12},${y - h * 0.7} ${x + w * 0.36},${y - h * 0.6}" fill="#f7fbff"/>
         <polygon points="${top} ${x + w * 0.36},${y - h * 0.6} ${x + w * 0.12},${y - h * 0.7} ${x + w * 0.08},${y - h * 0.85}" fill="#b9cde3"/>`
      : '';
    const strata = far
      ? ''
      : `<path d="M${x - w * 0.55},${y - h * 0.25} l${w * 0.25},-${h * 0.06} M${x - w * 0.35},${y - h * 0.42} l${w * 0.2},-${h * 0.05} M${x + w * 0.35},${y - h * 0.3} l${w * 0.22},${h * 0.08}" stroke="${dark}" stroke-width="0.02" opacity="0.7"/>`;
    return `<polygon points="${left} ${top} ${mid}" fill="${lit}"/><polygon points="${top} ${right} ${mid}" fill="${dark}"/>${cap}${strata}`;
  };
  const crystal = (x: number, y: number, s: number) =>
    `<g transform="translate(${x} ${y}) scale(${s})">
      <ellipse cx="0" cy="0.06" rx="0.14" ry="0.04" fill="#1b2430" opacity="0.5"/>
      <polygon points="-0.08,0.05 -0.05,-0.14 0,-0.2 0.03,0.05" fill="#9fd8ff" stroke="#3a6f99" stroke-width="0.012"/>
      <polygon points="0,0.05 0.05,-0.1 0.1,-0.06 0.1,0.05" fill="#6fb6e8" stroke="#3a6f99" stroke-width="0.012"/>
      <polygon points="-0.05,-0.14 0,-0.2 -0.02,-0.02" fill="#e6f6ff"/>
      <path d="M0.12,-0.2 l0,0.08 M0.08,-0.16 l0.08,0" stroke="#fff" stroke-width="0.018" stroke-linecap="round"/>
    </g>`;
  const mine = (x: number, y: number, s: number) =>
    `<g transform="translate(${x} ${y}) scale(${s})">
      <ellipse cx="0.02" cy="0.16" rx="0.42" ry="0.07" fill="#1b2430" opacity="0.5"/>
      <path d="M-0.16,0.15 L-0.16,-0.04 Q0,-0.22 0.16,-0.04 L0.16,0.15 Z" fill="#14100c"/>
      <path d="M-0.19,0.15 L-0.19,-0.06 M0.19,0.15 L0.19,-0.06" stroke="#7a4a24" stroke-width="0.06"/>
      <path d="M-0.23,-0.08 L0.23,-0.08" stroke="#8a5a2c" stroke-width="0.07" stroke-linecap="round"/>
      <path d="M-0.05,0.15 L0.42,0.15 M-0.02,0.19 L0.45,0.19" stroke="#6b737e" stroke-width="0.02"/>
      <g transform="translate(0.3 0.08)">
        <path d="M-0.12,-0.06 L0.12,-0.06 L0.09,0.06 L-0.09,0.06 Z" fill="#7c4a26" stroke="#3a2210" stroke-width="0.015"/>
        <circle cx="-0.06" cy="0.075" r="0.025" fill="#2b2b2b"/><circle cx="0.06" cy="0.075" r="0.025" fill="#2b2b2b"/>
        <polygon points="-0.1,-0.06 -0.06,-0.14 0,-0.1 0.05,-0.15 0.1,-0.06" fill="url(#g-ore-mid)"/>
        <polygon points="-0.06,-0.14 0,-0.1 -0.03,-0.07" fill="#e3eef8"/><circle cx="0.05" cy="-0.11" r="0.012" fill="#fff"/>
      </g>
    </g>`;
  return [
    `<g clip-path="url(#clip-hex)"><ellipse cx="0" cy="0.55" rx="1" ry="0.35" fill="#4c535d" opacity="0.35"/></g>`,
    peakShape(-0.42, -0.05, 0.36, 0.5, '#c7ced8', '#8a939f', true, true),
    peakShape(0.45, -0.1, 0.33, 0.45, '#c2c9d3', '#858e9a', true, true),
    peakShape(-0.02, 0.38, 0.72, 0.98, '#b3bcc7', '#59626e', true, false),
    peakShape(-0.55, 0.5, 0.3, 0.42, '#a6afba', '#4e5762', false, false),
    crystal(-0.5, 0.52, 0.9),
    crystal(-0.3, 0.6, 0.6),
    mine(0.38, 0.45, 0.72),
  ].join('');
}

// ---------- Feature scenes for the other terrains ----------
/** Random points inside the tile, clear of the number token and of `avoid` areas, back-to-front. */
function scatter(r: () => number, n: number, minDist: number, avoid: (x: number, y: number) => boolean = () => false): [number, number][] {
  const pts: [number, number][] = [];
  for (let t = 0; pts.length < n && t < 400; t++) {
    const x = -0.78 + r() * 1.56;
    const y = -0.72 + r() * 1.44;
    if (Math.abs(x) > 0.76 || Math.abs(x) * 0.5 + Math.abs(y) > 0.78) continue;
    if (Math.hypot(x, y) < 0.4 || avoid(x, y)) continue;
    if (pts.some(([px, py]) => Math.hypot(px - x, py - y) < minDist)) continue;
    pts.push([x, y]);
  }
  return pts.sort((p, q) => p[1] - q[1]);
}

const inFeature = (x: number, y: number, fx: number, fy: number, rad: number) => Math.hypot(x - fx, y - fy) < rad;

function hillBand(y: number, color: string, amp: number, r: () => number): string {
  let d = `M-1.2,${y}`;
  for (let x = -1.2; x <= 1.2; x += 0.3) d += ` Q${(x + 0.15).toFixed(2)},${(y - amp * (0.5 + r())).toFixed(2)} ${(x + 0.3).toFixed(2)},${y}`;
  return `<path d="${d} L1.2,1.2 L-1.2,1.2 Z" fill="${color}"/>`;
}

function barn(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0.04" cy="0.17" rx="0.3" ry="0.06" fill="#1f3d12" opacity="0.45"/>
    <polygon points="-0.2,0.16 0.08,0.16 0.08,-0.04 -0.06,-0.16 -0.2,-0.04" fill="#c8402f" stroke="#5a1a12" stroke-width="0.015"/>
    <polygon points="0.08,0.16 0.22,0.08 0.22,-0.1 0.08,-0.04" fill="#8f2a1e" stroke="#5a1a12" stroke-width="0.015"/>
    <polygon points="-0.06,-0.16 0.08,-0.22 0.22,-0.1 0.08,-0.04" fill="#5a4a40" stroke="#2b221d" stroke-width="0.015"/>
    <polygon points="-0.22,-0.03 -0.06,-0.18 0.1,-0.04" fill="none" stroke="#f1e4c4" stroke-width="0.02"/>
    <rect x="-0.12" y="0.03" width="0.12" height="0.13" fill="#f1e4c4"/><path d="M-0.12,0.03 L0,0.16 M0,0.03 L-0.12,0.16" stroke="#c8402f" stroke-width="0.015"/>
  </g>`;
}

function fence(x: number, y: number, s: number): string {
  let posts = '';
  for (let i = 0; i < 5; i++) posts += `<rect x="${-0.3 + i * 0.15}" y="${-0.09 + i * 0.02}" width="0.03" height="0.14" fill="#8a5a2c" stroke="#4a2d14" stroke-width="0.01"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-0.31,-0.05 L0.32,0.03 M-0.31,0.0 L0.32,0.08" stroke="#a87642" stroke-width="0.025"/>${posts}</g>`;
}

function pastureScene(r: () => number): string {
  const out = [`<g clip-path="url(#clip-hex)">${hillBand(-0.35, '#b6e07c', 0.18, r)}${hillBand(0.15, '#8fcb5c', 0.16, r)}${hillBand(0.55, '#7cbc4c', 0.14, r)}</g>`];
  for (let i = 0; i < 14; i++) out.push(grassTuft(-0.72 + r() * 1.44, -0.62 + r() * 1.24, 0.8));
  for (let i = 0; i < 16; i++) out.push(`<circle cx="${(-0.7 + r() * 1.4).toFixed(2)}" cy="${(-0.6 + r() * 1.2).toFixed(2)}" r="0.022" fill="${['#fff6a8', '#ffffff', '#ffb3d1', '#c9b6ff'][Math.floor(r() * 4)]}"/>`);
  out.push(fence(-0.42, -0.5, 0.8));
  for (const [x, y] of scatter(r, 5, 0.3, (x, y) => inFeature(x, y, 0.45, 0.42, 0.3) || inFeature(x, y, -0.42, -0.5, 0.25))) out.push(sheep(x, y, 0.62 + r() * 0.12, r() < 0.5));
  out.push(barn(0.45, 0.42, 0.85));
  return out.join('');
}

function windmill(x: number, y: number, s: number, angle: number): string {
  const blade = (a: number) => `<g transform="rotate(${a})"><rect x="-0.018" y="-0.3" width="0.036" height="0.3" fill="#7a4a24"/><rect x="0.018" y="-0.28" width="0.07" height="0.22" fill="#f6efe0" stroke="#7a4a24" stroke-width="0.01"/></g>`;
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0.04" cy="0.22" rx="0.2" ry="0.05" fill="#5a3d0a" opacity="0.45"/>
    <polygon points="-0.11,0.22 -0.07,-0.14 0.07,-0.14 0.11,0.22" fill="#efe3c8" stroke="#6b4a2a" stroke-width="0.015"/>
    <polygon points="0.02,0.22 0.03,-0.14 0.07,-0.14 0.11,0.22" fill="#cdbb95"/>
    <polygon points="-0.1,-0.14 0,-0.26 0.1,-0.14" fill="#9c3d2a" stroke="#5a1a12" stroke-width="0.015"/>
    <rect x="-0.03" y="0.1" width="0.06" height="0.12" fill="#6b4a2a"/>
    <g transform="translate(0 -0.15) rotate(${angle})">${blade(0)}${blade(90)}${blade(180)}${blade(270)}<circle r="0.03" fill="#4a2d14"/></g>
  </g>`;
}

function fieldsScene(r: () => number): string {
  let rows = '';
  for (let i = -7; i <= 7; i++) rows += `<path d="M-1.2,${(i * 0.14).toFixed(2)} Q0,${(i * 0.14 - 0.1).toFixed(2)} 1.2,${(i * 0.14 + 0.06).toFixed(2)}" stroke="${i % 2 ? '#d29a2e' : '#f7d978'}" stroke-width="0.08" fill="none"/>`;
  const out = [`<g clip-path="url(#clip-hex)">${rows}</g>`];
  for (const [x, y] of scatter(r, 22, 0.13, (x, y) => inFeature(x, y, -0.42, -0.36, 0.3))) out.push(wheatStalk(x, y, 0.32 + r() * 0.08, (r() - 0.5) * 18));
  for (const [x, y] of scatter(r, 3, 0.4, (x, y) => inFeature(x, y, -0.42, -0.36, 0.35))) out.push(sheaf(x, y, 0.5));
  out.push(windmill(-0.42, -0.36, 1.0, Math.floor(r() * 90)));
  return out.join('');
}

function kiln(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0.04" cy="0.17" rx="0.3" ry="0.06" fill="#3a1608" opacity="0.5"/>
    <path d="M-0.22,0.16 Q-0.22,-0.18 0,-0.2 Q0.22,-0.18 0.22,0.16 Z" fill="#b5532f" stroke="#5a1f0c" stroke-width="0.02"/>
    <path d="M0.02,-0.2 Q0.22,-0.18 0.22,0.16 L0.06,0.16 Z" fill="#8a3a1e"/>
    <path d="M-0.16,-0.02 L0.16,-0.02 M-0.2,0.08 L0.2,0.08 M-0.08,-0.12 L0.1,-0.12 M-0.06,-0.02 L-0.06,0.08 M0.07,0.08 L0.07,0.16 M0.02,-0.12 L0.02,-0.02" stroke="#5a1f0c" stroke-width="0.012" opacity="0.7"/>
    <path d="M-0.09,0.16 L-0.09,0.04 Q0,-0.04 0.09,0.04 L0.09,0.16 Z" fill="#2a0f05"/>
    <path d="M-0.06,0.16 Q-0.04,0.06 0,0.08 Q0.04,0.04 0.06,0.16 Z" fill="#ff9a2e"/><path d="M-0.03,0.16 Q0,0.09 0.03,0.16 Z" fill="#ffe066"/>
    <rect x="0.08" y="-0.36" width="0.07" height="0.2" fill="#8a3a1e" stroke="#5a1f0c" stroke-width="0.015"/>
    <circle cx="0.14" cy="-0.44" r="0.05" fill="#d8d2cc" opacity="0.8"/><circle cx="0.2" cy="-0.52" r="0.065" fill="#e6e1dc" opacity="0.7"/><circle cx="0.28" cy="-0.6" r="0.08" fill="#efebe7" opacity="0.6"/>
  </g>`;
}

function hillsScene(r: () => number): string {
  const out = [`<g clip-path="url(#clip-hex)">${hillBand(-0.3, '#e19a6c', 0.22, r)}${hillBand(0.2, '#cf7b4c', 0.2, r)}${hillBand(0.6, '#b8653b', 0.15, r)}</g>`];
  for (let i = 0; i < 10; i++) out.push(`<path d="M${(-0.7 + r() * 1.4).toFixed(2)},${(-0.6 + r() * 1.2).toFixed(2)} q0.06,-0.03 0.12,0" stroke="#8a3e22" stroke-width="0.02" fill="none" opacity="0.6"/>`);
  for (const [x, y] of scatter(r, 3, 0.4, (x, y) => inFeature(x, y, 0.42, -0.38, 0.38))) out.push(mound(x, y, 0.75));
  for (const [x, y] of scatter(r, 3, 0.35, (x, y) => inFeature(x, y, 0.42, -0.38, 0.38))) out.push(brickStack(x, y, 0.95));
  out.push(kiln(0.42, -0.38, 0.95));
  return out.join('');
}

function palm(x: number, y: number, s: number): string {
  const leaf = (a: number) => `<path d="M0,-0.3 Q${0.18 * Math.cos(a)},${-0.42 + 0.1 * Math.sin(a)} ${0.3 * Math.cos(a)},${-0.26 + 0.12 * Math.abs(Math.sin(a))}" stroke="#3f8a3a" stroke-width="0.06" fill="none" stroke-linecap="round"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0,0.12 Q0.06,-0.1 0,-0.3" stroke="#8a5a2c" stroke-width="0.05" fill="none"/>${[0, 0.8, 2.3, 3.1, -0.5].map(leaf).join('')}<circle cx="0.02" cy="-0.28" r="0.03" fill="#6b4220"/></g>`;
}

function desertScene(r: () => number): string {
  const out = [`<g clip-path="url(#clip-hex)">${hillBand(-0.3, '#f6e4b2', 0.16, r)}${hillBand(0.2, '#ecd29a', 0.18, r)}${hillBand(0.62, '#dfbf80', 0.14, r)}</g>`];
  for (let i = 0; i < 12; i++) {
    const x = -0.7 + r() * 1.4;
    const y = -0.6 + r() * 1.2;
    out.push(`<path d="M${x.toFixed(2)},${y.toFixed(2)} q0.08,-0.04 0.16,0" stroke="#c9a865" stroke-width="0.015" fill="none" opacity="0.7"/>`);
  }
  out.push(`<ellipse cx="-0.4" cy="0.46" rx="0.2" ry="0.08" fill="#4fa8d8" stroke="#2f7fb7" stroke-width="0.015"/><ellipse cx="-0.44" cy="0.44" rx="0.08" ry="0.025" fill="#bfe6fb" opacity="0.8"/>`);
  out.push(palm(-0.3, 0.42, 0.9), palm(-0.52, 0.44, 0.7));
  for (const [x, y] of scatter(r, 2, 0.45, (x, y) => inFeature(x, y, -0.4, 0.45, 0.35))) out.push(cactus(x, y, 0.62));
  for (const [x, y] of scatter(r, 3, 0.3, (x, y) => inFeature(x, y, -0.4, 0.45, 0.35))) out.push(rock(x, y, 0.9));
  return out.join('');
}

function goldScene(r: () => number): string {
  const out = [`<g clip-path="url(#clip-hex)">${hillBand(-0.2, '#ffe9a0', 0.2, r)}${hillBand(0.35, '#f2c94c', 0.18, r)}</g>`];
  for (const [x, y] of scatter(r, 4, 0.32)) out.push(rock(x, y, 1.1), `<path d="M${x - 0.06},${y} l0.05,-0.04 l0.05,0.02" stroke="#ffd700" stroke-width="0.02" fill="none"/>`);
  for (const [x, y] of scatter(r, 4, 0.3)) out.push(nugget(x, y, 0.55));
  for (let i = 0; i < 6; i++) {
    const [x, y] = [-0.65 + r() * 1.3, -0.55 + r() * 1.1];
    out.push(`<path d="M${x},${y - 0.05} l0,0.1 M${x - 0.05},${y} l0.1,0" stroke="#fffbe0" stroke-width="0.02" stroke-linecap="round"/>`);
  }
  return out.join('');
}

/** Each terrain is a small scene with a "signature" object showing what it produces. */
export function terrainArt(t: Terrain, seed: number): string {
  const r = prng(seed * 7919 + 17);
  switch (t) {
    case 'sea':
      return waves(seed);
    case 'forest':
      return forestScene(r);
    case 'mountains':
      return mountainScene(r);
    case 'pasture':
      return pastureScene(r);
    case 'fields':
      return fieldsScene(r);
    case 'hills':
      return hillsScene(r);
    case 'desert':
      return desertScene(r);
    case 'gold':
      return goldScene(r);
    case 'fog':
      return fogScene(r);
  }
}

/** Unexplored water: drifting mist bands and a question mark. */
function fogScene(r: () => number): string {
  const out: string[] = [];
  for (let i = 0; i < 4; i++) {
    const y = -0.5 + i * 0.3 + r() * 0.08;
    const x = -0.75 + r() * 0.3;
    out.push(`<path d="M${x},${y} q0.25,-0.09 0.5,0 t0.5,0 t0.45,0" stroke="#ffffff" stroke-width="0.07" stroke-linecap="round" fill="none" opacity="${0.55 + r() * 0.3}"/>`);
  }
  out.push(`<text y="0.17" text-anchor="middle" font-size="0.62" font-weight="700" font-family="Georgia, serif" fill="#5d6e7f" opacity="0.75">?</text>`);
  return out.join('');
}

/** A tile with thickness: side wall, lit top, decorations, bevelled rim. */
/** Tile detail is faded 15% into the tile colour so the number discs stand out. */
const TILE_ART_OPACITY = 0.85;

export function tileSvg(t: Terrain, seed: number): string {
  if (t === 'sea') return `<polygon points="${hexPoints(1.01)}" fill="url(#g-sea)" stroke="#1a5785" stroke-width="0.02"/>${waves(seed)}`;
  // flat tiles: no side wall, no lighting, no bevel; just a thin flat edge between tiles
  return `<polygon points="${hexPoints(0.975)}" fill="url(#g-${t})"/>
    <g opacity="${TILE_ART_OPACITY}">${terrainArt(t, seed)}</g>
    <polygon points="${hexPoints(0.965)}" fill="none" stroke="#efe4c4" stroke-opacity="0.55" stroke-width="0.03"/>`;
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
  // flat number discs (no shadow, edge or shading), 15% larger than the original design
  return `<g class="token" transform="scale(1.15)">
    <circle r="0.31" fill="#f6eedb" stroke="#b39a68" stroke-width="0.02"/>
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
    <g filter="url(#f-halo)">
    <polygon points="-0.15,0.14 0.05,0.14 0.05,-0.02 -0.05,-0.13 -0.15,-0.02" fill="${front}" stroke="#1a1a1a" stroke-width="0.016" stroke-linejoin="round"/>
    <polygon points="0.05,0.14 0.15,0.08 0.15,-0.07 0.05,-0.02" fill="${side}" stroke="#1a1a1a" stroke-width="0.016" stroke-linejoin="round"/>
    <polygon points="-0.05,-0.13 0.05,-0.19 0.15,-0.07 0.05,-0.02" fill="${roofDark}" stroke="#1a1a1a" stroke-width="0.016" stroke-linejoin="round"/>
    <polygon points="-0.05,-0.13 -0.15,-0.02 -0.16,-0.01 -0.05,-0.15 0.05,-0.21 0.05,-0.19" fill="${roofLit}"/>
    <rect x="-0.08" y="0.04" width="0.06" height="0.1" fill="${shade(color, -0.6)}"/>
    <polygon points="-0.15,-0.02 -0.05,-0.13 0.05,-0.02 0.05,0.0 -0.15,0.0" fill="#fff" opacity="0.18"/>
  </g>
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
    <g filter="url(#f-halo)">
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
  </g>
  </g>`;
}

/** Road drawn as a bevelled bar with visible thickness (thickness offset stays vertical on screen). */
export function roadShape(color: string, angle: number): string {
  return `<g>
    <g transform="translate(0.01 0.05) rotate(${angle})"><rect x="-0.33" y="-0.07" width="0.66" height="0.14" rx="0.05" fill="#000" opacity="0.28"/></g>
    <g filter="url(#f-halo)">
    <g transform="translate(0 0.035) rotate(${angle})"><rect x="-0.32" y="-0.075" width="0.64" height="0.15" rx="0.05" fill="${shade(color, -0.45)}"/></g>
    <g transform="rotate(${angle})"><rect x="-0.32" y="-0.075" width="0.64" height="0.15" rx="0.05" fill="${color}" stroke="${shade(color, -0.55)}" stroke-width="0.015"/>
      <rect x="-0.29" y="-0.065" width="0.58" height="0.055" rx="0.025" fill="url(#g-gloss)"/></g>
    </g>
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

// ---------- Seafarers pieces ----------
/** A player's ship: coloured hull, white sail, outlined like the other pieces. */
/**
 * A ship seen from above, lying along its edge like a road (rotate by the edge angle):
 * pointed bow, hull and deck in the player's colour, two white sails across, a flag at the stern.
 */
export function shipShape(color: string, angle = 0): string {
  const dark = shade(color, -0.45);
  return `<g transform="rotate(${angle})">
    <g filter="url(#f-halo)">
      <path d="M-0.31,-0.085 L0.17,-0.085 Q0.3,-0.06 0.34,0 Q0.3,0.06 0.17,0.085 L-0.31,0.085 Q-0.34,0 -0.31,-0.085 Z" fill="${color}" stroke="${dark}" stroke-width="0.018" stroke-linejoin="round"/>
      <path d="M-0.27,-0.05 L0.16,-0.05 Q0.25,-0.035 0.27,0 Q0.25,0.035 0.16,0.05 L-0.27,0.05 Z" fill="${shade(color, 0.3)}" stroke="${dark}" stroke-width="0.012"/>
      <path d="M-0.06,-0.13 Q-0.015,0 -0.06,0.13" fill="none" stroke="#f7f3e8" stroke-width="0.05" stroke-linecap="round"/>
      <path d="M0.11,-0.1 Q0.15,0 0.11,0.1" fill="none" stroke="#ece6d6" stroke-width="0.04" stroke-linecap="round"/>
      <circle cx="-0.05" cy="0" r="0.022" fill="#5a3a1c"/>
      <circle cx="0.12" cy="0" r="0.018" fill="#5a3a1c"/>
      <path d="M-0.27,0 L-0.36,-0.04 L-0.36,0.04 Z" fill="${color}" stroke="${dark}" stroke-width="0.01"/>
    </g>
  </g>`;
}

/** The pirate ship: black hull and sails, skull flag. */
export function pirateShape(): string {
  return `<g>
    <ellipse cx="0.02" cy="0.2" rx="0.36" ry="0.07" fill="#04182b" opacity="0.5"/>
    <path d="M-0.36,0.04 L0.36,0.04 Q0.3,0.2 0.18,0.21 L-0.2,0.21 Q-0.32,0.18 -0.36,0.04 Z" fill="#2a2228" stroke="#0d0a0f" stroke-width="0.025" stroke-linejoin="round"/>
    <path d="M-0.3,0.09 L0.3,0.09" stroke="#7a2a2a" stroke-width="0.03"/>
    <circle cx="-0.15" cy="0.135" r="0.022" fill="#0d0a0f"/><circle cx="0" cy="0.135" r="0.022" fill="#0d0a0f"/><circle cx="0.15" cy="0.135" r="0.022" fill="#0d0a0f"/>
    <rect x="-0.016" y="-0.36" width="0.032" height="0.4" fill="#3a2614"/>
    <path d="M0.016,-0.33 Q0.21,-0.18 0.016,-0.02 Z" fill="#3b3540" stroke="#151217" stroke-width="0.015"/>
    <path d="M-0.016,-0.3 Q-0.18,-0.16 -0.016,-0.03 Z" fill="#332d38" stroke="#151217" stroke-width="0.015"/>
    <path d="M-0.016,-0.36 L-0.2,-0.4 L-0.2,-0.29 L-0.016,-0.3 Z" fill="#111"/>
    <circle cx="-0.11" cy="-0.355" r="0.025" fill="#f2f2f2"/><path d="M-0.15,-0.31 L-0.07,-0.33 M-0.15,-0.33 L-0.07,-0.31" stroke="#f2f2f2" stroke-width="0.012"/>
  </g>`;
}
