// Original comic-style characters. Each player is one character; the character's colour is used
// for that player's pieces. Faces change mood (neutral / happy / grumpy) during play.
export type Mood = 'neutral' | 'happy' | 'grumpy';

export interface Character {
  id: string;
  name: string; // short name used in the game
  title: string; // shown on the start screen
  color: string; // piece colour
  skin: string;
  draw: (m: Mood) => string; // hair / hats / accessories drawn around the shared face
}

const INK = '#1b1410';
const S = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;

function face(skin: string, m: Mood, opts: { glasses?: boolean; mustache?: string; freckles?: boolean; smudge?: boolean; patch?: boolean } = {}): string {
  const eyeY = -4;
  const brow =
    m === 'grumpy'
      ? `<path d="M-19,-17 L-7,-12 M19,-17 L7,-12" ${S} fill="none"/>`
      : m === 'happy'
        ? `<path d="M-19,-15 Q-13,-21 -7,-16 M7,-16 Q13,-21 19,-15" ${S} fill="none"/>`
        : `<path d="M-18,-15 Q-13,-18 -8,-15 M8,-15 Q13,-18 18,-15" ${S} fill="none"/>`;
  const eye = (x: number) =>
    m === 'happy'
      ? `<path d="M${x - 6},${eyeY + 1} Q${x},${eyeY - 6} ${x + 6},${eyeY + 1}" ${S} fill="none"/>`
      : `<ellipse cx="${x}" cy="${eyeY}" rx="6" ry="7.5" fill="#fff" ${S}/><circle cx="${x + (m === 'grumpy' ? -1 : 1.5)}" cy="${eyeY + 1}" r="3.2" fill="${INK}"/><circle cx="${x + 2.5}" cy="${eyeY - 1}" r="1.1" fill="#fff"/>`;
  const mouth =
    m === 'happy'
      ? `<path d="M-13,10 Q0,12 13,10 Q11,25 0,25 Q-11,25 -13,10 Z" fill="#7a1f1f" ${S}/><path d="M-6,20 Q0,17 6,20 Q3,24 0,24 Q-3,24 -6,20 Z" fill="#e0675f"/><path d="M-11,11 L11,11 L10,14 L-10,14 Z" fill="#fff"/>`
      : m === 'grumpy'
        ? `<path d="M-10,19 Q0,11 10,19" ${S} fill="none"/>`
        : `<path d="M-10,13 Q0,20 10,13" ${S} fill="none"/>`;
  const blush = m !== 'grumpy' ? `<ellipse cx="-20" cy="9" rx="5" ry="3" fill="#ff7b7b" opacity="0.45"/><ellipse cx="20" cy="9" rx="5" ry="3" fill="#ff7b7b" opacity="0.45"/>` : '';
  return `
    <ellipse cx="-27" cy="2" rx="6" ry="8" fill="${skin}" ${S}/><ellipse cx="27" cy="2" rx="6" ry="8" fill="${skin}" ${S}/>
    <ellipse cx="0" cy="2" rx="27" ry="29" fill="${skin}" ${S}/>
    <ellipse cx="-9" cy="-12" rx="9" ry="5" fill="#fff" opacity="0.25"/>
    ${blush}
    ${opts.freckles ? `<g fill="#b5653a"><circle cx="-17" cy="5" r="1.2"/><circle cx="-13" cy="8" r="1.2"/><circle cx="-19" cy="9" r="1.2"/><circle cx="17" cy="5" r="1.2"/><circle cx="13" cy="8" r="1.2"/><circle cx="19" cy="9" r="1.2"/></g>` : ''}
    ${opts.smudge ? `<ellipse cx="16" cy="11" rx="6" ry="3" fill="#5a4a3a" opacity="0.5"/>` : ''}
    ${opts.patch ? `<path d="M-26,-14 L22,-20" ${S} fill="none"/><ellipse cx="-13" cy="-4" rx="8" ry="8" fill="${INK}"/>${eye(13)}` : `${eye(-13)}${eye(13)}`}
    ${brow}
    <path d="M-3,0 Q0,7 4,5" ${S} fill="none"/>
    ${opts.mustache ? `<path d="M-15,10 Q-8,3 0,8 Q8,3 15,10 Q8,13 0,10 Q-8,13 -15,10 Z" fill="${opts.mustache}" ${S}/>` : ''}
    ${mouth}
    ${opts.glasses ? `<circle cx="-13" cy="-4" r="10" fill="none" ${S}/><circle cx="13" cy="-4" r="10" fill="none" ${S}/><path d="M-3,-5 L3,-5" ${S}/>` : ''}
  `;
}

export const CHARACTERS: Character[] = [
  {
    id: 'ada',
    name: 'Ada',
    title: 'Captain Ada',
    color: '#d63c3c',
    skin: '#f6c9a0',
    draw: (m) => `
      <path d="M-24,0 Q-34,30 -20,40 L-14,20 Z" fill="#6b3b1f" ${S}/>
      ${face('#f6c9a0', m, { patch: true })}
      <path d="M-38,-16 Q-30,-46 0,-44 Q30,-46 38,-16 Q20,-24 0,-22 Q-20,-24 -38,-16 Z" fill="#2b2230" ${S}/>
      <path d="M-34,-18 Q0,-28 34,-18" stroke="#f2c14e" stroke-width="3" fill="none"/>
      <path d="M-8,-38 L0,-30 L8,-38 L0,-44 Z" fill="#fff" ${S}/>
      <path d="M-6,-37 L6,-37 M-4,-33 L4,-33" stroke="${INK}" stroke-width="1.5"/>
      <path d="M-18,30 Q0,38 18,30 L22,50 L-22,50 Z" fill="#d63c3c" ${S}/>`,
  },
  {
    id: 'bjorn',
    name: 'Bjorn',
    title: 'Bjorn the Bold',
    color: '#f0932b',
    skin: '#f3c3a1',
    draw: (m) => `
      <path d="M-22,26 L22,26 L24,50 L-24,50 Z" fill="#7a5230" ${S}/>
      ${face('#f3c3a1', m)}
      <path d="M-27,6 Q-30,40 -10,46 L0,38 L10,46 Q30,40 27,6 Q20,24 0,22 Q-20,24 -27,6 Z" fill="#e07a2a" ${S}/>
      <path d="M-12,12 Q0,8 12,12 Q6,16 0,14 Q-6,16 -12,12 Z" fill="#c25e17" ${S}/>
      ${m === 'happy' ? `<path d="M-9,16 Q0,24 9,16" stroke="#7a1f1f" stroke-width="4" fill="none"/>` : ''}
      <path d="M-30,-10 Q-30,-40 0,-40 Q30,-40 30,-10 Z" fill="#9aa4ae" ${S}/>
      <path d="M-30,-12 L30,-12" ${S}/><path d="M-3,-40 L3,-40 L3,-12 L-3,-12 Z" fill="#c9d1d9" ${S}/>
      <path d="M-29,-22 Q-46,-26 -44,-48 Q-36,-34 -26,-32 Z" fill="#f3ead0" ${S}/>
      <path d="M29,-22 Q46,-26 44,-48 Q36,-34 26,-32 Z" fill="#f3ead0" ${S}/>`,
  },
  {
    id: 'cleo',
    name: 'Cleo',
    title: 'Cleo the Trader',
    color: '#8e5cd6',
    skin: '#c98d5e',
    draw: (m) => `
      <path d="M-20,28 Q0,36 20,28 L24,50 L-24,50 Z" fill="#8e5cd6" ${S}/>
      ${face('#c98d5e', m)}
      <circle cx="-28" cy="14" r="5" fill="none" stroke="#f2c14e" stroke-width="3"/><circle cx="28" cy="14" r="5" fill="none" stroke="#f2c14e" stroke-width="3"/>
      <path d="M-31,-12 Q-36,-46 0,-48 Q36,-46 31,-12 Q16,-22 0,-20 Q-16,-22 -31,-12 Z" fill="#8e5cd6" ${S}/>
      <path d="M-28,-22 Q0,-38 28,-22" stroke="#6a3bb0" stroke-width="3" fill="none"/>
      <path d="M0,-34 L6,-26 L0,-18 L-6,-26 Z" fill="#3fd0c0" ${S}/>
      <path d="M2,-48 Q14,-60 6,-66" ${S} fill="none"/><circle cx="6" cy="-66" r="3" fill="#f2c14e" ${S}/>`,
  },
  {
    id: 'dorian',
    name: 'Dorian',
    title: 'Farmer Dorian',
    color: '#1fa39a',
    skin: '#f7d2ae',
    draw: (m) => `
      <path d="M-20,28 Q0,36 20,28 L24,50 L-24,50 Z" fill="#3c6fb4" ${S}/><path d="M-12,30 L-12,50 M12,30 L12,50" ${S}/>
      ${face('#f7d2ae', m, { freckles: true })}
      ${m !== 'happy' ? `<path d="M8,15 L30,4" stroke="#d9a52e" stroke-width="3"/><path d="M30,4 l4,-5 M30,4 l6,-1 M28,5 l3,-6" stroke="#d9a52e" stroke-width="2"/>` : ''}
      <ellipse cx="0" cy="-20" rx="44" ry="10" fill="#f0cf6a" ${S}/>
      <path d="M-24,-22 Q-24,-46 0,-46 Q24,-46 24,-22 Z" fill="#f0cf6a" ${S}/>
      <path d="M-24,-26 L24,-26" stroke="#d94b3a" stroke-width="5"/>
      <path d="M-36,-20 L-30,-22 M-20,-17 L-14,-19 M30,-22 L36,-20 M14,-19 L20,-17" stroke="#b8932f" stroke-width="2"/>`,
  },
  {
    id: 'esme',
    name: 'Esme',
    title: 'Esme the Miner',
    color: '#2f6fd6',
    skin: '#e9b08a',
    draw: (m) => `
      <path d="M-20,28 Q0,36 20,28 L24,50 L-24,50 Z" fill="#2f6fd6" ${S}/>
      <path d="M-26,-4 Q-34,24 -24,32 L-20,8 Z M26,-4 Q34,24 24,32 L20,8 Z" fill="#3a2418" ${S}/>
      ${face('#e9b08a', m, { smudge: true })}
      <path d="M-32,-14 Q-32,-48 0,-48 Q32,-48 32,-14 Z" fill="#f2c94c" ${S}/>
      <path d="M-38,-14 L38,-14" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
      <path d="M-36,-14 L36,-14" stroke="#e0b030" stroke-width="2.5" stroke-linecap="round"/>
      <rect x="-9" y="-40" width="18" height="14" rx="3" fill="#9aa4ae" ${S}/>
      <circle cx="0" cy="-33" r="5" fill="#fff8b0" ${S}/>
      ${m === 'happy' ? `<path d="M-10,-44 L-16,-54 M0,-46 L0,-58 M10,-44 L16,-54" stroke="#ffe066" stroke-width="3" stroke-linecap="round"/>` : ''}`,
  },
  {
    id: 'felix',
    name: 'Felix',
    title: 'Professor Felix',
    color: '#f4f1e8',
    skin: '#f9d7bd',
    draw: (m) => `
      <path d="M-20,28 Q0,36 20,28 L24,50 L-24,50 Z" fill="#4a5a6b" ${S}/>
      <path d="M-10,30 L0,36 L10,30 L10,40 L0,36 L-10,40 Z" fill="#d63c3c" ${S}/>
      ${face('#f9d7bd', m, { glasses: true, mustache: '#e9e9e9' })}
      <path d="M-28,-4 Q-38,-14 -30,-24 Q-36,-8 -24,-12 Z M28,-4 Q38,-14 30,-24 Q36,-8 24,-12 Z" fill="#f2f2f2" ${S}/>
      <path d="M-14,-29 Q-10,-35 -6,-29 M6,-29 Q10,-35 14,-29" stroke="${INK}" stroke-width="2" fill="none" opacity="0.4"/>
      ${m === 'grumpy' ? `<path d="M30,-30 q4,6 0,9 q-4,-3 0,-9 Z" fill="#7fd3ff" ${S}/>` : ''}`,
  },
];

export function getCharacter(id: string | undefined): Character {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

/** Character portrait inside a round badge. */
export function avatarSvg(id: string | undefined, size = 44, mood: Mood = 'neutral'): string {
  const c = getCharacter(id);
  return `<svg class="avatar mood-${mood}" width="${size}" height="${size}" viewBox="-50 -50 100 100" aria-hidden="true">
    <defs><clipPath id="av-clip"><circle r="48"/></clipPath></defs>
    <circle r="48" fill="${c.color}" opacity="0.28"/>
    <g clip-path="url(#av-clip)"><g transform="translate(0 6) scale(0.86)">${c.draw(mood)}</g></g>
    <circle r="47" fill="none" stroke="${c.color}" stroke-width="4"/>
  </svg>`;
}
