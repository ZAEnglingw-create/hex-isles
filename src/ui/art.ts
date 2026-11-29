// Original vector artwork for Hex Isles. Everything is drawn in a unit space where a hex has
// radius 1 (corner distance). Strings are SVG fragments placed inside a translated <g>.
import type { Resource, Terrain } from '../engine/types';

export const TERRAIN_COLORS: Record<Terrain, [string, string]> = {
  forest: ['#3f7d3a', '#1f4d24'],
  pasture: ['#9fd36a', '#5e9c3c'],
  fields: ['#f3d36b', '#d39b2a'],
  hills: ['#d9855a', '#9c4a2a'],
  mountains: ['#a3aab5', '#5d6470'],
  desert: ['#ecd9a6', '#c9ae6e'],
  gold: ['#ffe27a', '#c9971a'],
  sea: ['#2f7fb7', '#1b5a8c'],
};

export const RESOURCE_COLORS: Record<Resource, string> = {
  brick: '#c4593a',
  lumber: '#2f6b34',
  wool: '#8cc95c',
  grain: '#e8b830',
  ore: '#7c8794',
};

export const RESOURCE_LABEL: Record<Resource, string> = {
  brick: 'Brick',
  lumber: 'Lumber',
  wool: 'Wool',
  grain: 'Grain',
  ore: 'Ore',
};

export function hexPoints(r = 1): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = ((60 * i - 90) * Math.PI) / 180;
    pts.push(`${(Math.cos(a) * r).toFixed(4)},${(Math.sin(a) * r).toFixed(4)}`);
  }
  return pts.join(' ');
}

export function svgDefs(): string {
  const grads = (Object.keys(TERRAIN_COLORS) as Terrain[])
    .map((t) => {
      const [a, b] = TERRAIN_COLORS[t];
      return `<radialGradient id="g-${t}" cx="40%" cy="35%" r="75%"><stop offset="0%" stop-color="${a}"/><stop offset="100%" stop-color="${b}"/></radialGradient>`;
    })
    .join('');
  return `<defs>
    ${grads}
    <radialGradient id="g-ocean" cx="50%" cy="50%" r="70%"><stop offset="0%" stop-color="#2a6f9e"/><stop offset="100%" stop-color="#0d2c4a"/></radialGradient>
    <radialGradient id="g-token" cx="40%" cy="35%" r="70%"><stop offset="0%" stop-color="#fffaf0"/><stop offset="100%" stop-color="#e9dcc0"/></radialGradient>
    <filter id="f-shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="0.05" stdDeviation="0.05" flood-color="#000" flood-opacity="0.45"/></filter>
    <filter id="f-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="0.06" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>`;
}

// ---------- Terrain illustrations (unit hex) ----------
function tree(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-0.05" y="0.25" width="0.1" height="0.18" fill="#5a3b1e"/>
    <polygon points="0,-0.45 0.3,0.05 -0.3,0.05" fill="#2d6a2f"/>
    <polygon points="0,-0.25 0.36,0.3 -0.36,0.3" fill="#24592a"/>
    <polygon points="0,-0.45 0.12,-0.25 -0.12,-0.25" fill="#4f9a48" opacity="0.6"/>
  </g>`;
}
function sheep(x: number, y: number, s: number, flip = false): string {
  return `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})">
    <ellipse cx="0" cy="0" rx="0.3" ry="0.2" fill="#fbfbf4"/>
    <circle cx="-0.18" cy="-0.08" r="0.12" fill="#fbfbf4"/><circle cx="0.15" cy="-0.1" r="0.12" fill="#fbfbf4"/>
    <ellipse cx="0.32" cy="-0.05" rx="0.1" ry="0.08" fill="#3a3a3a"/>
    <rect x="-0.18" y="0.15" width="0.05" height="0.14" fill="#3a3a3a"/><rect x="0.12" y="0.15" width="0.05" height="0.14" fill="#3a3a3a"/>
  </g>`;
}
function wheat(x: number, y: number, s: number): string {
  let g = `<g transform="translate(${x} ${y}) scale(${s})" stroke="#a8741a" stroke-width="0.04" fill="#f8d65a">`;
  g += `<line x1="0" y1="0.45" x2="0" y2="-0.3"/>`;
  for (let i = 0; i < 4; i++) {
    const yy = -0.3 + i * 0.15;
    g += `<ellipse cx="-0.08" cy="${yy}" rx="0.07" ry="0.11" transform="rotate(-25 -0.08 ${yy})"/><ellipse cx="0.08" cy="${yy}" rx="0.07" ry="0.11" transform="rotate(25 0.08 ${yy})"/>`;
  }
  return g + `</g>`;
}
function mountain(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <polygon points="-0.5,0.35 0,-0.45 0.5,0.35" fill="#6f7782"/>
    <polygon points="0,-0.45 0.5,0.35 0.1,0.35" fill="#545b66"/>
    <polygon points="0,-0.45 0.16,-0.19 0.05,-0.12 -0.04,-0.2 -0.15,-0.13" fill="#f4f6f8"/>
  </g>`;
}
function bricks(x: number, y: number, s: number): string {
  let g = `<g transform="translate(${x} ${y}) scale(${s})" stroke="#7a3219" stroke-width="0.025">`;
  const rows = [[-0.3, 0, 0.3], [-0.15, 0.15], [0]];
  rows.forEach((xs, ri) => {
    for (const bx of xs) g += `<rect x="${bx - 0.14}" y="${0.1 - ri * 0.17}" width="0.28" height="0.15" rx="0.02" fill="#c75b36"/>`;
  });
  return g + `</g>`;
}
function hill(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-0.5,0.2 Q-0.2,-0.3 0.1,0.05 Q0.3,-0.2 0.5,0.2 Z" fill="#b5613b"/></g>`;
}
function dune(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-0.5,0.15 Q-0.1,-0.25 0.5,0.15 Z" fill="#dcc283"/></g>`;
}
function cactus(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="#5e8c4a"><rect x="-0.05" y="-0.3" width="0.1" height="0.55" rx="0.05"/><rect x="-0.22" y="-0.12" width="0.08" height="0.22" rx="0.04"/><rect x="-0.22" y="0.04" width="0.2" height="0.07" rx="0.03"/><rect x="0.14" y="-0.2" width="0.08" height="0.2" rx="0.04"/><rect x="0.03" y="-0.04" width="0.18" height="0.07" rx="0.03"/></g>`;
}
function waves(): string {
  return `<g stroke="#9fd0ef" stroke-width="0.035" fill="none" opacity="0.45" stroke-linecap="round">
    <path d="M-0.45,-0.2 q0.1,-0.08 0.2,0 t0.2,0"/><path d="M0.05,0.25 q0.1,-0.08 0.2,0 t0.2,0"/><path d="M-0.3,0.5 q0.08,-0.06 0.16,0 t0.16,0"/></g>`;
}
function nugget(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})"><polygon points="-0.25,0.1 -0.1,-0.18 0.18,-0.15 0.28,0.08 0.05,0.2" fill="#f5c542" stroke="#a87a0f" stroke-width="0.03"/><polygon points="-0.1,-0.18 0.05,-0.05 0.18,-0.15" fill="#fff2b0"/></g>`;
}

// Decoration positions avoid the centre where the number token sits.
const SPOTS: [number, number][] = [
  [-0.45, -0.45],
  [0.42, -0.42],
  [-0.62, 0.12],
  [0.6, 0.15],
  [-0.3, 0.55],
  [0.3, 0.55],
];

export function terrainArt(t: Terrain, seed: number): string {
  const pick = (i: number) => SPOTS[(i + seed) % SPOTS.length];
  const out: string[] = [];
  const n = 4;
  for (let i = 0; i < n; i++) {
    const [x, y] = pick(i * 2 + (i > 2 ? 1 : 0));
    const s = 0.55 + ((seed + i) % 3) * 0.06;
    switch (t) {
      case 'forest':
        out.push(tree(x, y, s), tree(x * 0.7 + 0.12, y * 0.7 + 0.08, s * 0.8));
        break;
      case 'pasture':
        if (i < 3) out.push(sheep(x, y, s * 0.7, i % 2 === 1));
        break;
      case 'fields':
        out.push(wheat(x, y, s * 0.8), wheat(x + 0.12, y + 0.04, s * 0.7));
        break;
      case 'mountains':
        out.push(mountain(x, y, s));
        break;
      case 'hills':
        out.push(i % 2 ? hill(x, y, s) : bricks(x, y, s * 0.8));
        break;
      case 'desert':
        out.push(i % 2 ? dune(x, y, s) : i === 0 ? cactus(x, y, s * 0.7) : dune(x, y, s * 0.8));
        break;
      case 'gold':
        out.push(nugget(x, y, s * 0.8));
        break;
      case 'sea':
        if (i === 0) out.push(waves());
        break;
    }
  }
  return out.join('');
}

export function pipDots(n: number): number {
  return 6 - Math.abs(7 - n);
}

export function numberToken(n: number): string {
  const red = n === 6 || n === 8;
  const pips = pipDots(n);
  let dots = '';
  for (let i = 0; i < pips; i++) dots += `<circle cx="${(i - (pips - 1) / 2) * 0.075}" cy="0.17" r="0.026"/>`;
  return `<g class="token" filter="url(#f-shadow)">
    <circle r="0.32" fill="url(#g-token)" stroke="#b9a47a" stroke-width="0.02"/>
    <text y="0.07" text-anchor="middle" font-size="${red ? 0.27 : 0.24}" font-weight="700" font-family="Georgia, serif" fill="${red ? '#c0281e' : '#2b2b2b'}">${n}</text>
    <g fill="${red ? '#c0281e' : '#2b2b2b'}">${dots}</g>
  </g>`;
}

// ---------- Resource icons (unit box -0.5..0.5) ----------
export function resourceIcon(r: Resource): string {
  switch (r) {
    case 'brick':
      return `<g stroke="#6e2b14" stroke-width="0.03"><rect x="-0.4" y="0.05" width="0.38" height="0.2" rx="0.03" fill="#d4643f"/><rect x="0.02" y="0.05" width="0.38" height="0.2" rx="0.03" fill="#d4643f"/><rect x="-0.2" y="-0.18" width="0.38" height="0.2" rx="0.03" fill="#e07a52"/></g>`;
    case 'lumber':
      return `<g><rect x="-0.38" y="-0.12" width="0.7" height="0.24" rx="0.12" fill="#8b5a2b"/><ellipse cx="0.32" cy="0" rx="0.08" ry="0.12" fill="#e2b77a" stroke="#8b5a2b" stroke-width="0.03"/><circle cx="0.32" cy="0" r="0.04" fill="#b9864b"/><path d="M-0.1,-0.12 l0.08,-0.15 l0.05,0.15" fill="#3f7d3a"/></g>`;
    case 'wool':
      return `<g fill="#fdfdf6" stroke="#9aa08c" stroke-width="0.025"><circle cx="-0.15" cy="0.02" r="0.17"/><circle cx="0.12" cy="-0.05" r="0.19"/><circle cx="0.05" cy="0.15" r="0.15"/><circle cx="-0.05" cy="-0.15" r="0.14"/></g>`;
    case 'grain':
      return wheat(0, 0, 0.9);
    case 'ore':
      return `<g stroke="#3d434b" stroke-width="0.03"><polygon points="-0.35,0.25 -0.2,-0.15 0.05,-0.3 0.3,-0.05 0.35,0.25" fill="#8c96a3"/><polygon points="-0.2,-0.15 0.05,-0.3 0.05,0.05" fill="#b7c0cb"/></g>`;
  }
}

export function resourceIconSvg(r: Resource, size = 22): string {
  return `<svg width="${size}" height="${size}" viewBox="-0.5 -0.5 1 1" aria-hidden="true">${resourceIcon(r)}</svg>`;
}

// ---------- Player pieces ----------
export function settlementShape(color: string): string {
  return `<g filter="url(#f-shadow)"><polygon points="-0.17,0.13 -0.17,-0.05 0,-0.2 0.17,-0.05 0.17,0.13" fill="${color}" stroke="#1d1d1d" stroke-width="0.03" stroke-linejoin="round"/><rect x="-0.04" y="0.02" width="0.08" height="0.11" fill="#1d1d1d" opacity="0.35"/></g>`;
}

export function cityShape(color: string): string {
  return `<g filter="url(#f-shadow)"><polygon points="-0.26,0.16 -0.26,-0.04 -0.1,-0.04 -0.1,-0.16 0.02,-0.27 0.14,-0.16 0.14,-0.04 0.26,-0.04 0.26,0.16" fill="${color}" stroke="#1d1d1d" stroke-width="0.03" stroke-linejoin="round"/><rect x="-0.2" y="0.02" width="0.06" height="0.07" fill="#1d1d1d" opacity="0.35"/><rect x="0.12" y="0.02" width="0.06" height="0.07" fill="#1d1d1d" opacity="0.35"/><rect x="-0.01" y="-0.13" width="0.06" height="0.07" fill="#1d1d1d" opacity="0.35"/></g>`;
}

export function robberShape(): string {
  return `<g filter="url(#f-shadow)"><ellipse cx="0" cy="0.26" rx="0.17" ry="0.05" fill="#000" opacity="0.3"/><path d="M-0.14,0.26 Q-0.16,-0.02 -0.08,-0.08 L0.08,-0.08 Q0.16,-0.02 0.14,0.26 Z" fill="#3b3540" stroke="#151217" stroke-width="0.025"/><circle cx="0" cy="-0.16" r="0.1" fill="#3b3540" stroke="#151217" stroke-width="0.025"/><circle cx="-0.035" cy="-0.17" r="0.018" fill="#ffcf4d"/><circle cx="0.035" cy="-0.17" r="0.018" fill="#ffcf4d"/></g>`;
}

export function harborBadge(label: string, color: string | null, icon: string | null): string {
  return `<g filter="url(#f-shadow)"><circle r="0.24" fill="#f7ecd2" stroke="#7a5a32" stroke-width="0.03"/>${
    icon ? `<g transform="translate(0 -0.07) scale(0.28)">${icon}</g>` : ''
  }<text y="${icon ? 0.14 : 0.06}" text-anchor="middle" font-size="${icon ? 0.12 : 0.16}" font-weight="700" font-family="Verdana, sans-serif" fill="${color ?? '#3b2a14'}">${label}</text></g>`;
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
      return `<g fill="#e9e3d6" stroke="#2b2b2b" stroke-width="0.03"><path d="M-0.05,-0.38 L0.05,-0.38 L0.05,0.15 L-0.05,0.15 Z"/><rect x="-0.18" y="0.12" width="0.36" height="0.06"/><rect x="-0.04" y="0.18" width="0.08" height="0.18" fill="#7a4a24"/></g>`;
    case 'victoryPoint':
      return `<g><circle r="0.2" fill="#f4c542" stroke="#a37a12" stroke-width="0.03"/>${Array.from({ length: 8 }, (_, i) => `<line x1="0" y1="-0.26" x2="0" y2="-0.36" stroke="#f4c542" stroke-width="0.05" transform="rotate(${i * 45})"/>`).join('')}</g>`;
    case 'roadBuilding':
      return `<g fill="#c49a5a" stroke="#5a3d1c" stroke-width="0.03"><rect x="-0.35" y="-0.2" width="0.5" height="0.12" rx="0.03" transform="rotate(-20)"/><rect x="-0.15" y="0.08" width="0.5" height="0.12" rx="0.03" transform="rotate(-20)"/></g>`;
    case 'yearOfPlenty':
      return `<g>${wheat(-0.12, 0, 0.6)}${wheat(0.12, 0, 0.6)}</g>`;
    case 'monopoly':
      return `<g><circle cx="-0.1" cy="0.05" r="0.16" fill="#f4c542" stroke="#a37a12" stroke-width="0.03"/><circle cx="0.12" cy="-0.06" r="0.16" fill="#f7d469" stroke="#a37a12" stroke-width="0.03"/></g>`;
    default:
      return '';
  }
}
