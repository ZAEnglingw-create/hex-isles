// Main application: start screen, game loop (human + computer players), panels and dialogs.
import { botAcceptsTrade, botChooseGold, botCounterOffer, botDiscard, botMove, newMemory, PERSONALITY_SKILLS, skillsOf, type BotMemory } from '../ai/bot';
import {
  applyAction,
  canAfford,
  createGame,
  handSize,
  hiddenVP,
  legalCities,
  legalRoads,
  legalRobberHexes,
  legalSettlements,
  legalSetupRoads,
  legalSetupSettlements,
  legalSetupShips,
  legalShips,
  legalPirateHexes,
  movableShips,
  shipMoveTargets,
  playableDevCards,
  publicVP,
  totalVP,
  tradeRatios,
  syncFog,
} from '../engine/rules';
import { randomSeed } from '../engine/rng';
import {
  COSTS,
  RESOURCES,
  TERRAIN_RESOURCE,
  totalCards,
  type Action,
  type AILevel,
  type Board,
  type DevCardType,
  type GameEvent,
  type GameState,
  type Personality,
  type BotSkills,
  type SkillTier,
  type PlayerConfig,
  type Resource,
  type ResourceCounts,
  type Terrain,
} from '../engine/types';
import { generateMap, type BalanceReport, type DesertMode, type HarborMode, type NumberMode } from '../scenarios/generator';
import { SCENARIOS, SEAFARERS_SCENARIOS, getScenario } from '../scenarios/scenarios';
import { DEV_HELP, DEV_LABEL, devIcon, RESOURCE_COLORS, RESOURCE_LABEL, resourceIconSvg } from './art';
import { BoardView } from './boardView';
import { mixedRoll } from '../engine/dice';
import { UndoHistory } from '../engine/undo';
import { STAGES, drawOpponents, newProgress, recordStage, stars, type CampaignStage } from './campaign';
import { OnlineClient, defaultServer, savedPassword, type ConnState } from './online';
import type { RoomSummary } from '../net/protocol';
import type { Offer, RoomView } from '../../server/room';
import { CHARACTERS, avatarSvg, getCharacter, type Mood } from './avatars';
import { emptyCareer, loadCareer, recordGame, saveCareer, type Career } from './career';
import { DATA_SUBFOLDER, folderStatus, linkFolder, reconnectFolder, unlinkFolder, type FolderStatus } from './storage';
import { careerHtml, thisGameHtml, wireCharts } from './statsView';

const PLAYER_COLORS = [
  { name: 'Crimson', value: '#d63c3c' },
  { name: 'Royal Blue', value: '#2f6fd6' },
  { name: 'Amber', value: '#f0932b' },
  { name: 'Ivory', value: '#f4f1e8' },
  { name: 'Violet', value: '#8e5cd6' },
  { name: 'Teal', value: '#1fa39a' },
];
/** Speed is a 0..100 slider value: 0 = very slow (about 3 s per computer move), 100 = very fast. */
type Speed = number;
const speedDelay = (v: number) => Math.round(2800 * Math.pow(1 - v / 100, 1.6) + 140);
const speedLabel = (v: number) => (v < 20 ? 'Very slow' : v < 45 ? 'Slow' : v < 70 ? 'Normal' : v < 88 ? 'Fast' : 'Very fast');
const LEGACY_SPEED: Record<string, number> = { verySlow: 10, slow: 35, normal: 60, fast: 90 };
const speedSlider = (id: string, v: number) =>
  `<span class="speed-slider"><span class="muted small">Slow</span><input type="range" id="${id}" min="0" max="100" step="1" value="${v}" aria-label="Game speed"><span class="muted small">Fast</span><span class="speed-val" id="${id}-val">${speedLabel(v)}</span></span>`;

interface Setup {
  scenarioId: string;
  mode: NumberMode;
  seed: number;
  name: string;
  color: string; // legacy, unused
  avatar: string; // your comic character
  opponents: { level: AILevel; skills: BotSkills; personality?: Personality; online?: boolean; character?: string }[];
  /** set while playing a campaign stage */
  campaignStage?: number;
  speed: Speed;
  vpTarget: number | null; // null = scenario default
  extended: boolean; // extra pieces for long games
  harbors: HarborMode;
  desert: DesertMode;
}

const EXTENDED_PIECES = { roads: 20, settlements: 7, cities: 6 };
/** Highest target that still finished reliably in simulation (>= 99% of games). */
const maxVP = (extended: boolean, sc?: { maxVP?: { standard: number; extended: number } }) =>
  extended ? sc?.maxVP?.extended ?? 18 : sc?.maxVP?.standard ?? 15;
/** Measured average rounds at each scenario's default target (bot simulations), by player count. */
const TERRAIN_NAME: Partial<Record<Terrain, string>> = { hills: 'hills', forest: 'a forest', pasture: 'a pasture', fields: 'fields', mountains: 'mountains', desert: 'desert' };

/** A link like https://server/join/HX-4821 fills in the code on the start screen. */
function joinCodeFromUrl(): string {
  if (typeof location === 'undefined') return '';
  const m = /\/join\/(HX-[A-Z2-9]{4})/i.exec(location.pathname) ?? /[?&]join=(HX-[A-Z2-9]{4})/i.exec(location.search);
  return m ? m[1].toUpperCase() : '';
}

/** Start-screen skill settings for each computer player. */
const SKILL_PARTS: [keyof BotSkills, string, string][] = [
  ['expansion', 'Expansion', 'Settlements, roads and ships; Aggressive also races you for building spots'],
  ['trading', 'Trading', 'Trade offers, hard bargains and harbors; Basic gives cards away cheaply'],
  ['building', 'Building', 'Cities and development cards'],
];
const SKILL_TIERS: [SkillTier, string][] = [
  ['basic', 'Basic'],
  ['medium', 'Medium'],
  ['aggressive', 'Aggressive'],
];
/** Compact panel label, e.g. "Exp▲ Trd● Bld▼" (▲ Aggressive, ● Medium, ▼ Basic). */
function skillTag(sk: BotSkills): string {
  const mark = (t: SkillTier) => (t === 'aggressive' ? '▲' : t === 'basic' ? '▼' : '●');
  const full = SKILL_PARTS.map(([k, label]) => `${label}: ${SKILL_TIERS.find(([t]) => t === sk[k])![1]}`).join(', ');
  return `<span class="skilltag" title="${full}">Exp${mark(sk.expansion)} Trd${mark(sk.trading)} Bld${mark(sk.building)}</span>`;
}

const BASE_ROUNDS: Record<string, Record<number, number>> = {
  classic: { 2: 29.7, 3: 20.3, 4: 16.4 },
  balanced: { 2: 29.7, 3: 19.7, 4: 16.4 },
  beginner: { 2: 29.7, 3: 19.8, 4: 16.4 },
  grand: { 3: 20.5, 4: 15.4 },
  large: { 3: 21, 4: 15.9 },
  claude: { 2: 29, 3: 20.5, 4: 16 },
  'sf-new-shores': { 3: 26.5, 4: 20.4 },
  'sf-four-islands': { 3: 21.2, 4: 18 },
  'sf-desert': { 3: 24.5, 4: 17.8 },
  'sf-fog': { 3: 29, 4: 20.8 },
  'sf-claude': { 3: 22.9, 4: 19.5 },
  'sf-greater': { 3: 34.5, 4: 27.1 },
  'sf-new-world': { 3: 25.7, 4: 19.5 },
  duel: { 2: 25.4 },
};
/** Extra rounds per point above the standard target, as a share of the standard length (default 10%). */
const ROUND_SLOPE: Record<string, number> = { 'sf-claude': 0.048 };
function estimateRounds(scenarioId: string, players: number, vp: number, def: number): number {
  const base = BASE_ROUNDS[scenarioId]?.[players] ?? 20;
  return Math.round(base * (1 + (ROUND_SLOPE[scenarioId] ?? 0.1) * (vp - def)));
}

interface SaveGame {
  setup: Setup;
  state: GameState;
  board?: Board; // stored so a save still loads if map generation changes in a later version
  format?: 'hex-isles-save';
  version?: string;
  savedAt?: string;
  name?: string;
}

const SLOTS_KEY = 'hex-isles-slots-v1';
const MAX_SLOTS = 12;
function readSlots(): SaveGame[] {
  try {
    return JSON.parse(safeGet(SLOTS_KEY) ?? '[]') as SaveGame[];
  } catch {
    return [];
  }
}

const SEA_HL = '#7cd3ff'; // highlight colour for ships and the pirate
const SAVE_KEY = 'hex-isles-save-v1';
const SETUP_KEY = 'hex-isles-setup-v1';

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
const h = (html: string) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
}

// ------------------------------------------------------------------------------------------------
// Small inline icons for panels
// ------------------------------------------------------------------------------------------------
const ICON = {
  vp: `<svg viewBox="-1 -1 2 2" width="16" height="16"><circle r="0.45" fill="#f4c542"/>${Array.from({ length: 8 }, (_, i) => `<line y1="-0.6" y2="-0.9" stroke="#f4c542" stroke-width="0.18" stroke-linecap="round" transform="rotate(${i * 45})"/>`).join('')}</svg>`,
  knight: `<svg viewBox="-1 -1 2 2" width="16" height="16"><path d="M-0.12,-0.95 L0.12,-0.95 L0.12,0.35 L-0.12,0.35 Z" fill="#dfe6ee"/><rect x="-0.45" y="0.3" width="0.9" height="0.16" rx="0.06" fill="#c9a24a"/><rect x="-0.1" y="0.45" width="0.2" height="0.45" fill="#7a4a24"/></svg>`,
  cards: `<svg viewBox="-1 -1 2 2" width="16" height="16"><rect x="-0.75" y="-0.7" width="0.95" height="1.3" rx="0.12" fill="#8fb3d9" transform="rotate(-12)"/><rect x="-0.3" y="-0.65" width="0.95" height="1.3" rx="0.12" fill="#dbe8f5" stroke="#5c7fa6" stroke-width="0.08"/></svg>`,
  dev: `<svg viewBox="-1 -1 2 2" width="16" height="16"><rect x="-0.6" y="-0.8" width="1.2" height="1.6" rx="0.14" fill="#6b4ca8" stroke="#d9c8f5" stroke-width="0.1"/><circle r="0.25" fill="#f4c542"/></svg>`,
  road: `<svg viewBox="-1 -1 2 2" width="16" height="16"><rect x="-0.9" y="-0.2" width="1.8" height="0.4" rx="0.15" fill="#c49a5a" transform="rotate(-25)"/></svg>`,
};

function scenarioCard(sc: ReturnType<typeof getScenario>): string {
  return `<label class="scenario"><input type="radio" name="scn" value="${sc.id}">
    <b>${esc(sc.name)}</b> <span class="muted">${sc.minPlayers === sc.maxPlayers ? sc.minPlayers : `${sc.minPlayers}–${sc.maxPlayers}`} players · ${sc.vpToWin} VP</span><br><span class="muted small">${esc(sc.description)}</span></label>`;
}

// ------------------------------------------------------------------------------------------------
export class App {
  private root: HTMLElement;
  private setup!: Setup;
  private board!: Board;
  private report!: BalanceReport;
  private state!: GameState;
  private mems: BotMemory[] = [];
  private view!: BoardView;
  private human = 0;
  private mode: 'none' | 'road' | 'settlement' | 'city' | 'ship' | 'moveFrom' | 'moveTo' = 'none';
  private moveFrom: number | null = null; // ship chosen to move
  private placeAsShip = false; // Road/Ship switch during setup and Road Building
  private aiTimer: number | null = null;
  private busy = false; // waiting for a dialog answer
  private modalOpen = false;
  private lastLogLen = 0;
  private gameGen = 0;
  private career: Career = emptyCareer();
  private folder: FolderStatus = { state: 'none' };
  private paused = false;
  private waitUntil = 0; // computer players wait until animations like the dice throw finish
  // ---- online play ----
  private net: OnlineClient | null = null;
  /** the online game on screen (lobby or table), or null for an offline game */
  private online: { code: string; view: RoomView | null; inGame: boolean; stateKey: string; myOfferId: number | null } | null = null;
  private answeredOffers = new Set<number>();
  private seenChat = 0;
  /** your free-play settings, kept aside while a campaign stage is played */
  private freeSetup: Setup | null = null;
  private campaignUnlocked = false;
  /** your moves this turn that can still be taken back (offline; online the server keeps them) */
  private undo = new UndoHistory();

  constructor(root: HTMLElement) {
    this.root = root;
    this.loadSetup();
    this.showStart();
    void this.refreshCareer();
    window.addEventListener('keydown', (e) => this.onKey(e));
    // Scale panels, cards and text with the window so small and large screens both work.
    const fit = () => {
      const ui = Math.max(0.62, Math.min(1.6, Math.min(window.innerWidth / 1400, window.innerHeight / 820)));
      document.documentElement.style.setProperty('--ui', ui.toFixed(3));
    };
    fit();
    window.addEventListener('resize', fit);
  }

  // ---------------------------------------------------------------------------------------------
  // Start screen
  // ---------------------------------------------------------------------------------------------
  private loadSetup() {
    const saved = safeGet(SETUP_KEY);
    const defaults: Setup = {
      scenarioId: 'classic',
      mode: 'spiral',
      seed: randomSeed(),
      name: 'You',
      color: PLAYER_COLORS[0].value,
      avatar: 'ada',
      opponents: [
        { level: 'medium', skills: { ...PERSONALITY_SKILLS.builder } },
        { level: 'medium', skills: { ...PERSONALITY_SKILLS.explorer } },
      ],
      speed: 60,
      vpTarget: null,
      extended: false,
      harbors: 'official',
      desert: 'random',
    };
    try {
      this.setup = saved ? { ...defaults, ...JSON.parse(saved), seed: randomSeed() } : defaults;
      if (typeof this.setup.speed !== 'number') this.setup.speed = LEGACY_SPEED[this.setup.speed as unknown as string] ?? 60;
      // older saved setups chose a personality: turn it into the three skill settings
      for (const o of this.setup.opponents) o.skills ??= { ...skillsOf(o) };
    } catch {
      this.setup = defaults;
    }
  }

  private showStart() {
    if (this.freeSetup) {
      this.setup = this.freeSetup;
      this.freeSetup = null;
    }
    this.stopAI();
    this.gameGen++;
    const s = this.setup;
    const save = safeGet(SAVE_KEY);
    this.root.innerHTML = '';
    const el = h(`<div class="start">
      <div class="start-card">
        <div class="brand"><svg viewBox="-1.1 -1.1 2.2 2.2" width="54" height="54"><polygon points="0,-1 0.87,-0.5 0.87,0.5 0,1 -0.87,0.5 -0.87,-0.5" fill="#f3d36b" stroke="#7a5a32" stroke-width="0.08"/><polygon points="0,-0.55 0.48,-0.27 0.48,0.27 0,0.55 -0.48,0.27 -0.48,-0.27" fill="#3f7d3a"/></svg>
          <div><h1>Hex Isles <span class="version">${__GAME_VERSION__}</span></h1><p>Settle the islands. Trade, build and outwit the computer players.</p></div></div>
        <div class="start-grid">
          <section>
            <h2>Scenario</h2>
            <div class="scenarios">
              <div class="scn-group">Base game</div>
              ${SCENARIOS.map(scenarioCard).join('')}
              <div class="scn-group sea">⚓ Seafarers</div>
              ${SEAFARERS_SCENARIOS.map(scenarioCard).join('')}
            </div>
            <div id="layoutopts">
            <h2>Number placement</h2>
            <div class="seg" id="mode">
              <button data-v="spiral">Official spiral</button><button data-v="random">Random</button><button data-v="balanced">Balanced (calculated)</button>
            </div>
            <h2>Harbors</h2>
            <div class="seg" id="harb"><button data-v="official">Official positions</button><button data-v="coast">Anywhere on the coast</button></div>
            <h2>Desert</h2>
            <div class="seg" id="des"><button data-v="random">Random</button><button data-v="center">In the centre</button></div>
            </div>
            <div id="fixednote" class="muted small" hidden></div>
            <h2>Points to win</h2>
            <div class="vp-row"><input type="range" id="vp" min="6" max="15" step="1"><b id="vpval"></b><span class="muted small" id="vpest"></span></div>
            <label class="check"><input type="checkbox" id="ext" ${s.extended ? 'checked' : ''}> Extended pieces (7 settlements, 6 cities, 20 roads) for long games, up to <span id="extcap">18</span> points</label>
          </section>
          <section>
            <h2>You</h2>
            <div class="row"><input id="pname" maxlength="14" value="${esc(s.name)}" aria-label="Your name"></div>
            <div class="muted small pick-label">Choose your character (your pieces take its colour)</div>
            <div class="chars">${CHARACTERS.map(
              (c) => `<button class="char ${c.id === s.avatar ? 'sel' : ''}" data-a="${c.id}" title="${esc(c.title)}">${avatarSvg(c.id, 52)}<span>${esc(c.title)}</span></button>`,
            ).join('')}</div>
            <h2>Opponents</h2>
            <div class="seg" id="oppcount"><button data-v="1">1</button><button data-v="2">2</button><button data-v="3">3</button></div>
            <div id="opps"></div>
            <h2>Game speed</h2>
            ${speedSlider('speed', s.speed)}
          </section>
          <section class="preview-col">
            <h2>Map preview</h2>
            <div class="preview" id="preview"></div>
            <div class="stats" id="stats"></div>
            <button class="ghost" id="reroll">New map</button>
          </section>
        </div>
        <div class="career-summary" id="career-summary"></div>
        <section class="online-panel">
          <h2>🌍 Play online with family</h2>
          <p class="muted small">Needs the Hex Isles game server. To invite family, set opponents to <b>Person (online)</b> above, then <b>Create online game</b> and share the code. To join, type the code you were given.</p>
          <div class="row online-row"><input id="osrv" placeholder="Server address, e.g. hexisles.example.com" value="${esc(defaultServer())}" aria-label="Server address">
            <input id="opw" type="password" placeholder="Family password (if any)" value="${esc(savedPassword())}" aria-label="Family password"></div>
          <div class="row online-row"><button class="primary" id="ocreate">Create online game</button>
            <input id="ocode" placeholder="Code, e.g. HX-4821" maxlength="8" aria-label="Game code" value="${esc(joinCodeFromUrl())}"><button id="ojoin">Join</button>
            <button class="ghost" id="omine">My online games</button></div>
          <div id="omsg" class="muted small"></div>
          <div id="olist"></div>
        </section>
        <div class="start-actions">
          <button class="ghost campaign-btn" id="campaign">🏆 Campaign</button>
          <button class="ghost" id="load">Load game…</button>
          ${save ? `<button class="ghost" id="resume">Resume last game</button>` : ''}
          <button class="primary" id="go">Start game</button>
        </div>
      </div>
    </div>`);
    this.root.appendChild(el);

    // mark the chosen scenario (fall back to Classic if a saved choice no longer exists)
    const chosen = el.querySelector<HTMLInputElement>(`input[name=scn][value="${s.scenarioId}"]`) ?? el.querySelector<HTMLInputElement>('input[name=scn][value="classic"]')!;
    s.scenarioId = chosen.value;
    chosen.checked = true;
    chosen.closest('.scenario')!.classList.add('sel');
    const refreshSeg = (id: string, v: string) => el.querySelectorAll(`#${id} button`).forEach((b) => b.classList.toggle('sel', (b as HTMLElement).dataset.v === v));
    const renderOpps = () => {
      const sc = getScenario(s.scenarioId);
      const max = sc.maxPlayers - 1;
      const min = Math.max(1, sc.minPlayers - 1);
      while (s.opponents.length > max) s.opponents.pop();
      while (s.opponents.length < min) s.opponents.push({ level: 'medium', skills: { ...PERSONALITY_SKILLS.balanced } });
      refreshSeg('oppcount', String(s.opponents.length));
      el.querySelectorAll('#oppcount button').forEach((b) => {
        const n = Number((b as HTMLElement).dataset.v);
        (b as HTMLButtonElement).disabled = n > max || n < min;
      });
      $('#opps', el).innerHTML = s.opponents
        .map(
          (o, i) => o.online
            ? `<div class="opp">${avatarSvg(this.botChar(i).id, 34)}<b>Family</b>
          <select data-i="${i}" data-k="kind"><option value="bot">Computer</option><option value="person" selected>Person (online)</option></select>
          <span class="muted small">joins an online game with its code</span></div>`
            : `<div class="opp">${avatarSvg(this.botChar(i).id, 34)}<b>${this.botChar(i).name}</b>
          <select data-i="${i}" data-k="kind"><option value="bot" selected>Computer</option><option value="person">Person (online)</option></select>
          <select data-i="${i}" data-k="level">${(['easy', 'medium', 'hard'] as AILevel[]).map((l) => `<option ${o.level === l ? 'selected' : ''} value="${l}">${l[0].toUpperCase() + l.slice(1)}</option>`).join('')}</select>
          <div class="skills">${SKILL_PARTS.map(([k, label, tip]) => `<label class="skill" title="${tip}"><span>${label}</span><select data-i="${i}" data-k="${k}">${SKILL_TIERS.map(([t, name]) => `<option ${o.skills[k] === t ? 'selected' : ''} value="${t}">${name}</option>`).join('')}</select></label>`).join('')}</div></div>`,
        )
        .join('');
    };
    const renderPreview = () => {
      const sc = getScenario(s.scenarioId);
      const { board, report } = generateMap(sc, s.seed, s.mode, { harbors: s.harbors, desert: s.desert, players: s.opponents.length + 1 });
      this.board = board;
      this.report = report;
      const pv = new BoardView($('#preview', el), board);
      pv.setColors([]);
      const res = report.resourcePips;
      $('#stats', el).innerHTML = (sc.seafarers ? `<div>${sc.seafarers.random ? 'Random archipelago' : 'Official map'} for <b>${s.opponents.length + 1} players</b>${sc.seafarers.random ? ' · press New map for another' : ''}</div>` : `<div>Fairness score <b>${report.score.toFixed(1)}</b> <span class="muted">(lower is fairer)</span></div>`) + `
        <div>Best spot <b>${report.bestSpot}</b> pips · top-8 spread <b>${report.topSpotSpread}</b></div>
        <div class="muted small">Pips per resource: ${Object.entries(res)
          .map(([t, p]) => `${t} ${p}`)
          .join(' · ')}</div>`;
    };
    const renderVP = () => {
      const sc = getScenario(s.scenarioId);
      const cap = maxVP(s.extended, sc);
      $('#extcap', el).textContent = String(maxVP(true, sc));
      const vpIn = $('#vp', el) as HTMLInputElement;
      vpIn.max = String(cap);
      const v = Math.min(cap, s.vpTarget ?? sc.vpToWin);
      vpIn.value = String(v);
      $('#vpval', el).textContent = `${v} VP${v === sc.vpToWin ? ' (standard)' : ''}`;
      $('#vpest', el).textContent = `≈ ${estimateRounds(sc.id, s.opponents.length + 1, v, sc.vpToWin)} rounds`;
      const fixed = !!sc.fixedLayout || !!sc.seafarers;
      ($('#layoutopts', el) as HTMLElement).hidden = fixed;
      ($('#fixednote', el) as HTMLElement).hidden = !fixed;
      $('#fixednote', el).textContent = sc.seafarers?.random
        ? 'A new random archipelago is drawn for every game.'
        : 'This is the official fixed map: tiles, numbers and harbors are always in the printed positions.';
      el.querySelectorAll<HTMLButtonElement>('#harb button').forEach((b) => (b.disabled = !sc.harborSlots && b.dataset.v === 'official'));
    };
    refreshSeg('mode', s.mode);
    refreshSeg('harb', getScenario(s.scenarioId).harborSlots ? s.harbors : 'coast');
    refreshSeg('des', s.desert);
    renderOpps();
    renderPreview();
    renderVP();
    ($('#vp', el) as HTMLInputElement).addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      s.vpTarget = v === getScenario(s.scenarioId).vpToWin ? null : v;
      renderVP();
    });
    ($('#ext', el) as HTMLInputElement).addEventListener('change', (e) => {
      s.extended = (e.target as HTMLInputElement).checked;
      renderVP();
    });
    for (const [id, key] of [['harb', 'harbors'], ['des', 'desert']] as const) {
      el.querySelectorAll<HTMLElement>(`#${id} button`).forEach((b) =>
        b.addEventListener('click', () => {
          (s as unknown as Record<string, string>)[key] = b.dataset.v!;
          refreshSeg(id, b.dataset.v!);
          renderPreview();
        }),
      );
    }

    el.querySelectorAll<HTMLInputElement>('input[name=scn]').forEach((inp) =>
      inp.addEventListener('change', () => {
        s.scenarioId = inp.value;
        s.mode = getScenario(inp.value).defaultMode;
        s.vpTarget = null;
        if (!getScenario(inp.value).harborSlots) s.harbors = 'coast';
        el.querySelectorAll('.scenario').forEach((x) => x.classList.toggle('sel', x.contains(inp)));
        refreshSeg('mode', s.mode);
        refreshSeg('harb', s.harbors);
        renderOpps();
        renderPreview();
        renderVP();
      }),
    );
    el.querySelectorAll('#mode button').forEach((b) =>
      b.addEventListener('click', () => {
        s.mode = (b as HTMLElement).dataset.v as NumberMode;
        refreshSeg('mode', s.mode);
        renderPreview();
      }),
    );
    const sp = $('#speed', el) as HTMLInputElement;
    sp.addEventListener('input', () => {
      s.speed = Number(sp.value);
      $('#speed-val', el).textContent = speedLabel(s.speed);
    });
    el.querySelectorAll('#oppcount button').forEach((b) =>
      b.addEventListener('click', () => {
        const n = Number((b as HTMLElement).dataset.v);
        while (s.opponents.length < n) s.opponents.push({ level: 'medium', skills: { ...PERSONALITY_SKILLS[(['balanced', 'merchant', 'explorer'] as Personality[])[s.opponents.length % 3]] } });
        while (s.opponents.length > n) s.opponents.pop();
        renderOpps();
        renderVP();
        if (getScenario(s.scenarioId).seafarers) renderPreview(); // the map depends on the player count
      }),
    );
    $('#opps', el).addEventListener('change', (e) => {
      const t = e.target as HTMLSelectElement;
      const o = s.opponents[Number(t.dataset.i)];
      if (t.dataset.k === 'kind') {
        o.online = t.value === 'person';
        renderOpps();
        return;
      }
      if (t.dataset.k === 'level') o.level = t.value as AILevel;
      else o.skills[t.dataset.k as keyof BotSkills] = t.value as SkillTier;
    });
    el.querySelectorAll('.char').forEach((b) =>
      b.addEventListener('click', () => {
        s.avatar = (b as HTMLElement).dataset.a!;
        el.querySelectorAll('.char').forEach((x) => x.classList.toggle('sel', x === b));
        renderOpps();
      }),
    );
    $('#reroll', el).addEventListener('click', () => {
      s.seed = randomSeed();
      renderPreview();
    });
    $('#go', el).addEventListener('click', () => {
      s.name = ($('#pname', el) as HTMLInputElement).value.trim() || 'You';
      if (s.opponents.some((o) => o.online)) {
        $('#omsg', el).textContent = 'Some opponents are set to Person (online): use Create online game below, or set them back to Computer.';
        $('#omsg', el).scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      this.online = null;
      safeSet(SETUP_KEY, JSON.stringify({ ...s, seed: undefined }));
      this.startGame(null);
    });
    const omsg = $('#omsg', el);
    const onlineArgs = () => {
      s.name = ($('#pname', el) as HTMLInputElement).value.trim() || 'You';
      safeSet(SETUP_KEY, JSON.stringify({ ...s, seed: undefined }));
      const server = ($('#osrv', el) as HTMLInputElement).value.trim();
      if (!server) throw new Error('Type the address of the game server first.');
      return { server, password: ($('#opw', el) as HTMLInputElement).value };
    };
    const busy = (b: boolean, text = '') => {
      el.querySelectorAll<HTMLButtonElement>('#ocreate, #ojoin, #omine').forEach((x) => (x.disabled = b));
      omsg.textContent = text;
    };
    $('#ocreate', el).addEventListener('click', async () => {
      try {
        const a = onlineArgs();
        if (!s.opponents.some((o) => o.online)) throw new Error('Set at least one opponent to Person (online), so family can join.');
        busy(true, 'Connecting…');
        await this.createOnline(a.server, a.password);
      } catch (e) {
        busy(false, (e as Error).message);
      }
    });
    $('#ojoin', el).addEventListener('click', async () => {
      try {
        const a = onlineArgs();
        const code = ($('#ocode', el) as HTMLInputElement).value;
        if (!/^\s*(HX-?)?[A-Z2-9]{4}\s*$/i.test(code)) throw new Error('A game code looks like HX-4821.');
        busy(true, 'Connecting…');
        await this.joinOnline(a.server, a.password, code);
      } catch (e) {
        this.online = null;
        busy(false, (e as Error).message);
      }
    });
    $('#omine', el).addEventListener('click', async () => {
      try {
        const a = onlineArgs();
        busy(true, 'Connecting…');
        const c = await this.connectOnline(a.server, a.password);
        const rooms = (await c.request({ t: 'myRooms' })) as RoomSummary[];
        busy(false, rooms.length ? '' : 'You have no online games on this server yet.');
        $('#olist', el).innerHTML = rooms
          .map(
            (r) => `<div class="oroom"><b>${esc(r.code)}</b> ${esc(r.scenario)} · ${r.status === 'lobby' ? 'waiting to start' : r.status === 'playing' ? (r.yourTurn ? '<b>your turn</b>' : 'playing') : 'finished'}
            <span class="muted small">${r.players.map((p) => esc(p.taken ? p.name : 'open seat')).join(', ')}</span>
            <button class="small-btn" data-open="${esc(r.code)}">Open</button></div>`,
          )
          .join('');
        $('#olist', el).querySelectorAll<HTMLElement>('[data-open]').forEach((b) =>
          b.addEventListener('click', () => {
            busy(true, 'Opening…');
            this.joinOnline(a.server, a.password, b.dataset.open!, true).catch((e: Error) => busy(false, e.message));
          }),
        );
      } catch (e) {
        busy(false, (e as Error).message);
      }
    });
    $('#load', el).addEventListener('click', () => this.openLoad());
    $('#campaign', el).addEventListener('click', () => {
      s.name = ($('#pname', el) as HTMLInputElement).value.trim() || 'You';
      safeSet(SETUP_KEY, JSON.stringify({ ...s, seed: undefined }));
      this.showCampaign();
    });
    this.renderCareerSummary();
    $('#resume', el)?.addEventListener('click', () => {
      try {
        const sg = JSON.parse(save!) as SaveGame;
        if (sg.setup.campaignStage) this.freeSetup = this.setup;
        this.setup = sg.setup;
        this.startGame(sg.state);
      } catch {
        safeSet(SAVE_KEY, null);
        this.showStart();
      }
    });
  }

  /** Reload statistics and folder status, then refresh the start-screen summary. */
  private async refreshCareer() {
    this.folder = await folderStatus();
    this.career = (await loadCareer()).career;
    this.renderCareerSummary();
  }

  private async persistCareer() {
    const ok = await saveCareer(this.career);
    if (!ok && this.folder.state === 'linked') this.folder = await folderStatus();
  }

  private folderLine(): string {
    const f = this.folder;
    if (f.state === 'unsupported') return `<span class="muted small">Saved in this browser. (Folder saving needs Chrome or Edge.)</span>`;
    if (f.state === 'none') return `<span class="muted small">Saved in this browser only.</span> <button class="small-btn" data-folder="link">Link a stats folder…</button>`;
    if (f.state === 'needs-permission') return `<span class="muted small">Folder <b>${esc(f.name)}</b> needs permission again.</span> <button class="small-btn primary" data-folder="reconnect">Reconnect folder</button>`;
    return `<span class="small">✔ Saved in <b>${esc(f.name)}\\${DATA_SUBFOLDER}</b></span> <button class="small-btn ghost" data-folder="unlink" title="Stop saving to this folder">Unlink</button>`;
  }

  private wireFolderButtons(root: HTMLElement, after: () => void) {
    root.querySelectorAll<HTMLElement>('[data-folder]').forEach((b) =>
      b.addEventListener('click', async () => {
        try {
          const what = b.dataset.folder;
          if (what === 'link') this.folder = await linkFolder();
          else if (what === 'reconnect') this.folder = await reconnectFolder();
          else {
            await unlinkFolder();
            this.folder = await folderStatus();
          }
          if (this.folder.state === 'linked') {
            // merge: keep whichever copy is newer, then write it to the folder
            this.career = (await loadCareer()).career;
            await this.persistCareer();
          }
        } catch {
          /* picker cancelled */
        }
        after();
      }),
    );
  }

  private renderCareerSummary() {
    const box = document.getElementById('career-summary');
    if (!box) return;
    const c = this.career;
    box.innerHTML = `<div class="cs-line"><b>My record:</b> ${c.gamesWon} won of ${c.gamesFinished} played${
      c.gamesFinished ? ` (${Math.round((100 * c.gamesWon) / c.gamesFinished)}%)` : ''
    } <button class="small-btn" id="mystats">My statistics</button></div><div class="cs-line">${this.folderLine()}</div>`;
    $('#mystats', box).addEventListener('click', () => this.openStats('career'));
    this.wireFolderButtons(box, () => this.renderCareerSummary());
  }

  private openStats(tab: 'game' | 'career') {
    const inGame = !!document.querySelector('.game') && !!this.state;
    const m = this.openModal(`<div class="stats-modal">
      <div class="stats-head"><h3>Statistics</h3>
        <div class="seg" id="stab">${inGame ? `<button data-t="game">This game</button>` : ''}<button data-t="career">My record</button></div></div>
      <div class="stats-body" id="sbody"></div>
      <div class="stats-foot"><div id="sfolder">${this.folderLine()}</div><button class="primary" id="sclose">Close</button></div>
    </div>`, true);
    m.classList.add('wide');
    const body = $('#sbody', m);
    const show = (t: 'game' | 'career') => {
      m.querySelectorAll<HTMLElement>('#stab button').forEach((b) => b.classList.toggle('sel', b.dataset.t === t));
      body.innerHTML = t === 'game' && inGame ? thisGameHtml(this.board, this.state, (pid) => this.avatarOf(pid, 22)) : careerHtml(this.career);
      wireCharts(body);
    };
    m.querySelectorAll<HTMLElement>('#stab button').forEach((b) => b.addEventListener('click', () => show(b.dataset.t as 'game' | 'career')));
    $('#sclose', m).addEventListener('click', () => this.closeModal());
    const refreshFolder = () => {
      $('#sfolder', m).innerHTML = this.folderLine();
      this.wireFolderButtons($('#sfolder', m), refreshFolder);
      if (!inGame || m.querySelector('#stab .sel')?.getAttribute('data-t') === 'career') show('career');
    };
    this.wireFolderButtons($('#sfolder', m), refreshFolder);
    show(inGame ? tab : 'career');
  }

  /** Computer players get the characters you did not pick, in order. */
  private botChar(i: number) {
    const drawn = this.setup.opponents[i]?.character; // campaign: characters are drawn at random
    if (drawn) return getCharacter(drawn);
    return CHARACTERS.filter((c) => c.id !== (this.setup.avatar ?? 'ada'))[i];
  }

  /** Character of a player in the current game (older saves fall back by colour). */
  private charOf(pid: number) {
    const p = this.state.players[pid];
    return p.avatar ? getCharacter(p.avatar) : CHARACTERS.find((c) => c.color === p.color) ?? CHARACTERS[pid % CHARACTERS.length];
  }

  private avatarOf(pid: number, size: number, mood?: Mood): string {
    const m = mood ?? this.moodOf(pid);
    return avatarSvg(this.charOf(pid).id, size, m);
  }

  private moods = new Map<number, { mood: Mood; until: number }>();
  private moodOf(pid: number): Mood {
    const m = this.moods.get(pid);
    return m && m.until > Date.now() ? m.mood : 'neutral';
  }
  private setMood(pid: number, mood: Mood, ms = 2600) {
    this.moods.set(pid, { mood, until: Date.now() + ms * this.animScale() });
    setTimeout(() => this.state && document.getElementById('players') && this.renderPlayers(), ms * this.animScale() + 50);
  }

  // ---------------------------------------------------------------------------------------------
  // Game screen
  // ---------------------------------------------------------------------------------------------
  private startGame(saved: GameState | null, savedBoard?: Board) {
    this.online = null; // an offline game
    const s = this.setup;
    const sc = getScenario(s.scenarioId);
    const gen = generateMap(sc, s.seed, s.mode, { harbors: s.harbors, desert: s.desert, players: s.opponents.length + 1 });
    this.board = savedBoard ?? gen.board;
    this.report = gen.report;
    const configs: PlayerConfig[] = [
      { name: s.name, color: getCharacter(s.avatar).color, avatar: getCharacter(s.avatar).id, isAI: false },
      ...s.opponents.map((o, i) => ({ name: this.botChar(i).name, color: this.botChar(i).color, avatar: this.botChar(i).id, isAI: true, level: o.level, skills: { ...o.skills } })),
    ];
    this.human = 0;
    this.gameGen++;
    const vpToWin = Math.min(maxVP(s.extended, sc), s.vpTarget ?? sc.vpToWin);
    this.state = saved ?? createGame(this.board, configs, { seed: s.seed ^ 0x5bd1e995, vpToWin, pieces: s.extended ? EXTENDED_PIECES : undefined });
    syncFog(this.board, this.state); // The Fog Islands: put explored spaces back on a reloaded board
    if (!this.state.gameId) this.state.gameId = `${Date.now().toString(36)}-${randomSeed().toString(36)}`;
    if (!saved) {
      this.career.gamesStarted++;
      void this.persistCareer();
    }
    this.mems = configs.map((_, i) => newMemory(s.seed + i * 7919));
    this.undo.clear();
    this.mode = 'none';
    this.lastLogLen = 0;
    this.buildGameScreen();
    this.view.sync(this.state, false);
    this.advance();
  }

  private buildGameScreen() {
    this.root.innerHTML = '';
    const el = h(`<div class="game">
      <header class="topbar">
        <div class="title"><b>Hex Isles</b><span class="version">${__GAME_VERSION__}</span> <span class="muted">· ${this.setup.campaignStage && !this.online ? `🏆 Stage ${this.setup.campaignStage} · ` : ''}${esc(this.board.scenarioName)} · first to ${this.state.vpToWin} VP</span></div>
        <div class="status" id="status"></div>
        <div class="top-actions">
          <div class="speedctl" title="How fast the computer players move">
            ${speedSlider('topspeed', this.setup.speed)}
            <button class="ghost small-btn" id="pause" title="Pause the computer players (P)">Pause</button>
          </div>
          <button class="ghost small-btn" id="statsbtn" title="Dice, robber and your record">Stats</button><button class="ghost small-btn" id="savebtn" title="Save the game (Ctrl+S)">Save</button><button class="ghost small-btn" id="costs">Building costs</button><button class="ghost small-btn" id="menu">Menu</button><button class="ghost small-btn exit-btn" id="exitbtn" title="Leave this game and go back to the start screen">Exit</button></div>
      </header>
      <main class="main">
        <div class="board-wrap" id="boardwrap"><div class="board" id="board"></div><div class="toasts" id="toasts"></div>
          <div class="zoom-ctl"><span class="muted tiny zoom-hint">Scroll to zoom · drag to move</span><button class="small-btn" id="zoomreset" hidden>Reset view</button></div>
          <div class="dice" id="dice"><div class="die" id="d1"></div><div class="die red" id="d2"></div></div></div>
        <aside class="side">
          <div class="players" id="players"></div>
          <div class="log-wrap"><div class="log-title">Game log</div><div class="log" id="log"></div></div>
        </aside>
      </main>
      <footer class="bottombar">
        <div class="hand" id="hand"></div>
        <div class="devs" id="devs"></div>
        <div class="actions" id="actions"></div>
      </footer>
      <div class="modal-layer" id="modal"></div>
      <div class="fly-layer" id="fly"></div>
    </div>`);
    this.root.appendChild(el);
    this.view = new BoardView($('#board'), this.board);
    this.view.onZoom = (z) => (($('#zoomreset') as HTMLButtonElement).hidden = !z);
    $('#zoomreset').addEventListener('click', () => {
      this.view.resetZoom();
      ($('#zoomreset') as HTMLButtonElement).hidden = true;
    });
    this.view.setColors(this.state.players.map((p) => p.color));
    $('#menu').addEventListener('click', () => this.openMenu());
    $('#exitbtn').addEventListener('click', () => this.exitGame());
    $('#savebtn').addEventListener('click', () => this.openSave());
    $('#statsbtn').addEventListener('click', () => this.openStats('game'));
    const ts = $('#topspeed', el) as HTMLInputElement;
    ts.addEventListener('input', () => this.setSpeed(Number(ts.value)));
    $('#pause').addEventListener('click', () => this.togglePause());
    this.applySpeed();
    $('#costs').addEventListener('click', () => this.openCosts());
    if (this.online) {
      // online: the server saves and runs the computer players; chat instead
      $('#savebtn').hidden = true;
      $('#pause').hidden = true;
      const chat = h(`<button class="ghost small-btn" id="chatbtn" title="Chat with the table">Chat</button>`);
      $('#statsbtn').before(chat);
      chat.addEventListener('click', () => this.openChat());
      $('.title', el).appendChild(h(`<span class="conn" id="conn"></span>`));
    }
    this.renderDice(null);
  }

  private stopAI() {
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
  }

  private setSpeed(sp: Speed) {
    this.setup.speed = sp;
    const prefs = this.freeSetup ?? this.setup; // a campaign game never overwrites free-play settings
    prefs.speed = sp;
    safeSet(SETUP_KEY, JSON.stringify({ ...prefs, seed: undefined }));
    for (const id of ['topspeed', 'menuspeed']) {
      const inp = document.getElementById(id) as HTMLInputElement | null;
      if (inp && Number(inp.value) !== sp) inp.value = String(sp);
      const lab = document.getElementById(`${id}-val`);
      if (lab) lab.textContent = speedLabel(sp);
    }
    this.applySpeed();
  }

  /** Scale animation durations with the chosen speed so slow games also animate slowly. */
  private applySpeed() {
    const f = this.animScale();
    document.documentElement.style.setProperty('--anim', String(f));
  }

  private animScale(): number {
    return Math.max(0.5, Math.min(2.4, speedDelay(this.setup.speed) / 650));
  }

  private togglePause() {
    this.paused = !this.paused;
    const b = document.getElementById('pause');
    if (b) {
      b.textContent = this.paused ? 'Resume' : 'Pause';
      b.classList.toggle('on', this.paused);
    }
    if (this.paused) this.stopAI();
    this.advance();
  }

  private save() {
    if (this.online) return; // the server keeps online games
    if (this.state.phase === 'gameOver') safeSet(SAVE_KEY, null);
    else safeSet(SAVE_KEY, JSON.stringify({ setup: this.setup, state: { ...this.state, events: [] } } satisfies SaveGame));
  }

  /** Apply an action, play its animations and continue the game loop. */
  private dispatch(action: Action, actor?: number): boolean {
    // every real roll: a true-random coin picks one of the two dice engines (src/engine/dice.ts)
    if (action.type === 'roll' && !action.forced) action = mixedRoll();
    if (this.online) {
      if (action.type === 'roll') action = { type: 'roll' }; // the server rolls online
      // online: the server applies the move and sends everyone the new state
      void this.net?.request({ t: 'act', code: this.online.code, action }).catch((e: Error) => this.toast(e.message, 'warn'));
      return true;
    }
    try {
      const before = this.state;
      this.state = applyAction(this.board, this.state, action, actor);
      this.undo.record(action, before, this.state, actor ?? before.current);
    } catch (e) {
      this.toast((e as Error).message, 'warn');
      return false;
    }
    this.playEvents(this.state.events);
    this.view.sync(this.state);
    this.save();
    this.advance();
    return true;
  }

  private delay(): number {
    return speedDelay(this.setup.speed);
  }

  private advance() {
    this.stopAI();
    this.mode = this.mode === 'none' ? 'none' : this.mode;
    this.render();
    const st = this.state;
    if (st.phase === 'gameOver') {
      if (recordGame(this.career, st, this.human, st.gameId ?? `seed-${this.setup.seed}`, this.board.scenarioName)) {
        if (this.setup.campaignStage && !this.online) {
          this.career.campaign ??= newProgress();
          this.campaignUnlocked = recordStage(this.career.campaign, this.setup.campaignStage, st.winner === this.human, Math.ceil(st.turn / st.players.length));
        }
        void this.persistCareer();
      }
      this.showGameOver();
      return;
    }
    if (this.busy) return;
    if (this.online) {
      this.advanceOnline();
      return;
    }
    if (this.paused && st.players[st.current].isAI) {
      $('#status').innerHTML = `<span class="paused-tag">Paused</span> press Resume (or P) to continue`;
      return;
    }
    if (st.phase === 'gold') {
      const pending = Object.keys(st.pendingGold ?? {}).map(Number);
      const ai = pending.filter((p) => st.players[p].isAI);
      if (ai.length) {
        this.aiTimer = window.setTimeout(() => {
          const pid = ai[0];
          this.dispatch({ type: 'chooseGold', player: pid, cards: botChooseGold(this.board, this.state, pid, this.mems[pid]) }, pid);
        }, this.delay() * 0.6);
        return;
      }
      if (st.pendingGold?.[this.human] !== undefined) this.openGold();
      return;
    }
    if (st.phase === 'discard') {
      const aiPending = Object.keys(st.pendingDiscards)
        .map(Number)
        .filter((p) => st.players[p].isAI);
      if (aiPending.length) {
        this.aiTimer = window.setTimeout(() => {
          const pid = aiPending[0];
          this.dispatch({ type: 'discard', player: pid, cards: botDiscard(this.board, this.state, pid, this.mems[pid]) }, pid);
        }, this.delay() * 0.6);
        return;
      }
      if (st.pendingDiscards[this.human] !== undefined) this.openDiscard();
      return;
    }
    if (this.paused && st.players[st.current].isAI) {
      $('#status').innerHTML = `<span class="paused-tag">Paused</span> press Resume (or P) to continue`;
      return;
    }
    if (st.players[st.current].isAI) {
      const pause = Math.max(st.phase === 'roll' ? this.delay() * 1.2 : this.delay(), this.waitUntil - Date.now());
      this.aiTimer = window.setTimeout(() => this.aiStep(), pause);
      return;
    }
    // human turn
    if (st.phase === 'steal') this.openSteal();
    if (st.phase !== 'main') {
      this.mode = 'none';
      this.moveFrom = null;
    }
    if (st.phase !== 'setupRoad' && st.phase !== 'roadBuilding') this.placeAsShip = false;
    this.renderHighlights();
  }

  private async aiStep() {
    const pid = this.state.current;
    const mv = botMove(this.board, this.state, pid, this.mems[pid]);
    if (mv.kind === 'action') {
      if (!this.dispatch(mv.action)) {
        // safety net: never let a bot stall the game
        if (this.state.phase === 'main') this.dispatch({ type: 'endTurn' });
        else if (this.state.phase === 'roadBuilding') this.dispatch({ type: 'endRoadBuilding' });
      }
      return;
    }
    // trade offer
    this.busy = true;
    let deal: { partner: number; give: Partial<ResourceCounts>; get: Partial<ResourceCounts> } | null = null;
    for (const o of mv.to) {
      if (o === this.human) {
        // never show an offer the human cannot pay (the bot is not told why)
        if (!this.humanCanPay(mv.get)) continue;
        const res = await this.askOffer(pid, mv.give, mv.get);
        if (res) {
          deal = { partner: o, ...res };
          break;
        }
      } else if (botAcceptsTrade(this.board, this.state, o, pid, mv.get, mv.give, this.mems[o])) {
        deal = { partner: o, give: mv.give, get: mv.get };
        break;
      }
    }
    this.busy = false;
    if (deal && this.state.current === pid) {
      this.dispatch({ type: 'playerTrade', partner: deal.partner, give: deal.give, get: deal.get });
    } else {
      this.advance();
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------------------------
  private render() {
    this.renderStatus();
    this.renderPlayers();
    this.renderHand();
    this.renderActions();
    this.renderLog();
    if (this.state.dice) this.renderDice(this.state.dice);
  }

  private renderStatus() {
    const st = this.state;
    const cur = st.players[st.current];
    let text = '';
    const mine = st.current === this.human;
    switch (st.phase) {
      case 'setupSettlement':
        text = mine ? 'Place a settlement on a glowing corner.' : `${cur.name} is placing a settlement…`;
        break;
      case 'setupRoad':
        text = mine
          ? this.placeAsShip
            ? 'Place a ship next to your new settlement (or switch to Road).'
            : `Place a road next to your new settlement${legalSetupShips(this.board, st).length ? ' (or switch to Ship)' : ''}.`
          : `${cur.name} is placing a road…`;
        break;
      case 'roll':
        text = mine ? 'Your turn: roll the dice (or play a Knight first).' : `${cur.name} is about to roll…`;
        break;
      case 'discard':
        text = st.pendingDiscards[this.human] !== undefined ? `A 7! Discard ${st.pendingDiscards[this.human]} cards.` : 'Players are discarding…';
        break;
      case 'robber':
        text = mine
          ? this.board.seafarers
            ? 'Move the robber (yellow, on land) or the pirate (blue, at sea).'
            : 'Move the robber: click a highlighted hex.'
          : `${cur.name} is moving the ${this.board.seafarers ? 'robber or pirate' : 'robber'}…`;
        break;
      case 'steal':
        text = mine ? 'Choose a player to steal from.' : `${cur.name} is stealing…`;
        break;
      case 'roadBuilding':
        text = mine
          ? `Road Building: place ${st.roadBuildingLeft} free ${this.board.seafarers ? (this.placeAsShip ? 'ship' : 'road') : 'road'}${st.roadBuildingLeft > 1 ? 's' : ''}${this.board.seafarers ? ' (switch Road/Ship below)' : ''}.`
          : `${cur.name} is building roads…`;
        break;
      case 'main':
        text = mine
          ? this.mode === 'road'
            ? 'Click a highlighted edge to build a road. (Esc to cancel)'
            : this.mode === 'settlement'
              ? 'Click a highlighted corner to build a settlement.'
              : this.mode === 'city'
                ? 'Click one of your settlements to upgrade it.'
                : this.mode === 'ship'
                  ? 'Click a highlighted sea edge to build a ship. (Esc to cancel)'
                  : this.mode === 'moveFrom'
                    ? 'Click the ship you want to move (only ships with an open end).'
                    : this.mode === 'moveTo'
                      ? 'Click where the ship should go. (Esc to cancel)'
                      : 'Trade, build or play a card, then end your turn.'
          : `${cur.name} is taking their turn…`;
        break;
      case 'gold':
        text = st.pendingGold?.[this.human] !== undefined ? `Gold! Choose ${st.pendingGold[this.human]} resource${st.pendingGold[this.human] > 1 ? 's' : ''}.` : 'Players are choosing gold…';
        break;
      case 'gameOver':
        text = `${st.players[st.winner!].name} wins!`;
        break;
    }
    const s = $('#status');
    s.innerHTML = `<span class="status-av">${this.avatarOf(cur.id, 24)}</span>${esc(text)}`;
  }

  private renderPlayers() {
    const st = this.state;
    const box = $('#players');
    box.innerHTML = st.players
      .map((p) => {
        const isMe = p.id === this.human;
        const vp = publicVP(st, p.id);
        const hidden = isMe ? hiddenVP(st, p.id) : 0;
        const active = st.current === p.id && st.phase !== 'gameOver';
        const role = isMe ? 'You' : p.isAI ? `${cap(p.level ?? 'medium')} · ${skillTag(skillsOf(p))}` : 'Online player';
        const badges = [
          st.longestRoadOwner === p.id ? `<span class="badge">Longest Road</span>` : '',
          st.largestArmyOwner === p.id ? `<span class="badge">Largest Army</span>` : '',
          st.specialVP?.[p.id] ? `<span class="badge sea" title="Island bonus points (included in VP)">⚓ Islands +${st.specialVP[p.id]}</span>` : '',
        ].join('');
        return `<div class="pcard ${active ? 'active' : ''}" style="--pc:${p.color}" data-pid="${p.id}">
          <div class="pc-head"><span class="pc-av">${this.avatarOf(p.id, 42)}</span><b>${esc(p.name)}</b><span class="muted small">${role}</span>${active && p.isAI ? '<span class="thinking">thinking</span>' : ''}</div>
          <div class="pc-stats">
            <span title="Victory points${isMe ? ' (+ your hidden VP cards)' : ' (visible)'}">${ICON.vp}<b>${vp}</b>${hidden ? `<span class="hidden-vp">+${hidden}</span>` : ''}</span>
            <span title="Knights played">${ICON.knight}${p.knightsPlayed}</span>
            <span title="Resource cards in hand" class="${handSize(p) > 7 ? 'danger' : ''}">${ICON.cards}${handSize(p)}</span>
            <span title="Development cards in hand">${ICON.dev}${p.devCards.length}</span>
            <span title="Longest road length">${ICON.road}${p.longestRoad}</span>
          </div>
          ${badges ? `<div class="pc-badges">${badges}</div>` : ''}
        </div>`;
      })
      .join('');
  }

  private renderHand() {
    const me = this.state.players[this.human];
    $('#hand').innerHTML = RESOURCES.map(
      (r) => `<div class="rcard ${me.resources[r] ? '' : 'empty'}" style="--rc:${RESOURCE_COLORS[r]}" title="${RESOURCE_LABEL[r]}" data-res="${r}">
        ${resourceIconSvg(r, 44)}<span class="rname">${RESOURCE_LABEL[r]}</span><span class="rcount">${me.resources[r]}</span></div>`,
    ).join('');
    const playable = new Set(playableDevCards(this.state, this.human));
    const groups = new Map<DevCardType, { n: number; fresh: number }>();
    for (const c of me.devCards) {
      const g = groups.get(c.type) ?? { n: 0, fresh: 0 };
      g.n++;
      if (c.boughtTurn >= this.state.turn) g.fresh++;
      groups.set(c.type, g);
    }
    const devs = $('#devs');
    devs.innerHTML = groups.size
      ? [...groups.entries()]
          .map(([t, g]) => {
            const can = playable.has(t) && g.n > g.fresh && !this.busy;
            return `<div class="dcard ${t}" title="${DEV_HELP[t]}"><svg viewBox="-0.5 -0.5 1 1" width="26" height="26">${devIcon(t)}</svg>
            <div><div class="dname">${DEV_LABEL[t]}${g.n > 1 ? ` ×${g.n}` : ''}</div>${g.fresh ? `<div class="muted tiny">${g.fresh} new (next turn)</div>` : ''}</div>
            ${t !== 'victoryPoint' ? `<button class="small-btn" data-play="${t}" ${can ? '' : 'disabled'}>Play</button>` : ''}</div>`;
          })
          .join('')
      : `<div class="muted small dev-empty">No development cards</div>`;
    devs.querySelectorAll<HTMLButtonElement>('button[data-play]').forEach((b) => b.addEventListener('click', () => this.playDev(b.dataset.play as DevCardType)));
  }

  private renderActions() {
    const st = this.state;
    const me = st.players[this.human];
    const myTurn = st.current === this.human && !this.busy;
    const main = myTurn && st.phase === 'main';
    const cost = (c: Partial<ResourceCounts>) =>
      RESOURCES.filter((r) => c[r])
        .map((r) => `<span class="cost">${resourceIconSvg(r, 14)}${c[r]! > 1 ? `<i>${c[r]}</i>` : ''}</span>`)
        .join('');
    const canRoad = main && canAfford(me, COSTS.road) && legalRoads(this.board, st, this.human).length > 0;
    const canSet = main && canAfford(me, COSTS.settlement) && legalSettlements(this.board, st, this.human).length > 0;
    const canCity = main && canAfford(me, COSTS.city) && legalCities(st, this.human).length > 0;
    const canDev = main && canAfford(me, COSTS.dev) && st.devDeck.length > 0;
    const sea = !!this.board.seafarers;
    const canShip = sea && main && canAfford(me, COSTS.ship) && legalShips(this.board, st, this.human).length > 0;
    const canMove = sea && main && movableShips(this.board, st, this.human).length > 0;
    const switchable =
      sea && myTurn && ((st.phase === 'setupRoad' && legalSetupShips(this.board, st).length > 0) || (st.phase === 'roadBuilding' && legalShips(this.board, st, this.human).length > 0));
    // pieces still in your supply, shown as a badge above each build button
    const left = (n: number, what: string) => `<span class="left ${n ? '' : 'none'}" title="${n} ${what} left to build">${n}</span>`;
    const a = $('#actions');
    a.innerHTML = `
      <button class="act roll" id="b-roll" ${myTurn && st.phase === 'roll' ? '' : 'disabled'}>Roll dice <kbd>R</kbd></button>
      <button class="act ${this.mode === 'road' ? 'on' : ''}" id="b-road" ${canRoad ? '' : 'disabled'}>Road ${cost(COSTS.road)}${left(me.roadsLeft, 'roads')}</button>
      <button class="act ${this.mode === 'settlement' ? 'on' : ''}" id="b-set" ${canSet ? '' : 'disabled'}>Settlement ${cost(COSTS.settlement)}${left(me.settlementsLeft, 'settlements')}</button>
      <button class="act ${this.mode === 'city' ? 'on' : ''}" id="b-city" ${canCity ? '' : 'disabled'}>City ${cost(COSTS.city)}${left(me.citiesLeft, 'cities')}</button>
      ${sea ? `<button class="act ${this.mode === 'ship' ? 'on' : ''}" id="b-ship" ${canShip ? '' : 'disabled'}>Ship ${cost(COSTS.ship)}${left(me.shipsLeft ?? 0, 'ships')}</button>
      <button class="act ${this.mode === 'moveFrom' || this.mode === 'moveTo' ? 'on' : ''}" id="b-move" ${canMove ? '' : 'disabled'} title="Move one ship with an open end (once per turn)">Move ship</button>` : ''}
      ${switchable ? `<div class="seg small-seg" id="rsw"><button data-v="road" class="${this.placeAsShip ? '' : 'sel'}">Road</button><button data-v="ship" class="${this.placeAsShip ? 'sel' : ''}">Ship</button></div>` : ''}
      <button class="act" id="b-dev" ${canDev ? '' : 'disabled'}>Dev card ${cost(COSTS.dev)} <span class="muted tiny">(${st.devDeck.length})</span></button>
      <button class="act" id="b-trade" ${main && handSize(me) > 0 ? '' : 'disabled'}>Trade <kbd>T</kbd></button>
      ${st.phase === 'roadBuilding' && myTurn ? `<button class="act" id="b-endrb">Stop building</button>` : ''}
      <button class="act undo" id="b-undo" ${this.canUndoNow() ? '' : 'disabled'} title="Take back your last building move this turn (Ctrl+Z)">↶ Undo</button>
      <button class="act end" id="b-end" ${main ? '' : 'disabled'}>End turn <kbd>E</kbd></button>`;
    $('#b-undo').addEventListener('click', () => this.undoMove());
    $('#b-roll').addEventListener('click', () => this.dispatch({ type: 'roll' }));
    $('#b-road').addEventListener('click', () => this.setMode('road'));
    $('#b-set').addEventListener('click', () => this.setMode('settlement'));
    $('#b-city').addEventListener('click', () => this.setMode('city'));
    $('#b-dev').addEventListener('click', () => this.dispatch({ type: 'buyDev' }));
    document.getElementById('b-ship')?.addEventListener('click', () => this.setMode('ship'));
    document.getElementById('b-move')?.addEventListener('click', () => this.setMode('moveFrom'));
    document.querySelectorAll<HTMLElement>('#rsw button').forEach((b) =>
      b.addEventListener('click', () => {
        this.placeAsShip = b.dataset.v === 'ship';
        this.render();
        this.renderHighlights();
      }),
    );
    $('#b-trade').addEventListener('click', () => this.openTrade());
    $('#b-end').addEventListener('click', () => {
      this.mode = 'none';
      this.dispatch({ type: 'endTurn' });
    });
    document.getElementById('b-endrb')?.addEventListener('click', () => this.dispatch({ type: 'endRoadBuilding' }));
  }

  private canUndoNow(): boolean {
    if (this.busy || this.state.current !== this.human) return false;
    if (this.online) return !!(this.online.view as (RoomView & { canUndo?: boolean }) | null)?.canUndo;
    return this.undo.canUndo(this.state, this.human);
  }

  /** Take back the last building move of this turn. */
  private undoMove() {
    if (!this.canUndoNow()) return;
    if (this.online) {
      void this.net?.request({ t: 'undo', code: this.online.code }).catch((e: Error) => this.toast(e.message, 'warn'));
      return;
    }
    this.state = this.undo.undo(this.state, this.human);
    this.mode = 'none';
    this.moveFrom = null;
    this.view.sync(this.state);
    this.save();
    this.toast('Move taken back.');
    this.advance();
  }

  private setMode(m: 'road' | 'settlement' | 'city' | 'ship' | 'moveFrom') {
    const on = this.mode === m || (m === 'moveFrom' && this.mode === 'moveTo');
    this.mode = on ? 'none' : m;
    this.moveFrom = null;
    this.render();
    this.renderHighlights();
  }

  private renderHighlights() {
    const st = this.state;
    const v = this.view;
    const phaseAtRender = st.phase;
    const guard = (fn: (id: number) => void) => (id: number) => {
      // ignore clicks on highlights that became stale (turn or phase changed)
      if (this.state.current !== this.human || this.state.phase !== phaseAtRender || this.busy || this.modalOpen) return;
      fn(id);
    };
    v.clearHighlights();
    if (st.current !== this.human || this.busy) return;
    const color = st.players[this.human].color === '#f4f1e8' ? '#ffe680' : '#ffffff';
    switch (st.phase) {
      case 'setupSettlement':
        v.highlight('vertex', legalSetupSettlements(this.board, st), guard((id) => this.dispatch({ type: 'placeSettlement', vertex: id })), color);
        break;
      case 'setupRoad': {
        const roads = legalSetupRoads(this.board, st);
        if (!roads.length && legalSetupShips(this.board, st).length) this.placeAsShip = true;
        if (this.placeAsShip) v.highlight('edge', legalSetupShips(this.board, st), guard((id) => this.dispatch({ type: 'placeRoad', edge: id, ship: true })), SEA_HL);
        else v.highlight('edge', roads, guard((id) => this.dispatch({ type: 'placeRoad', edge: id })), color);
        break;
      }
      case 'robber':
        v.highlight('hex', legalRobberHexes(this.board, st), guard((id) => this.dispatch({ type: 'moveRobber', hex: id })), '#ffdd55');
        if (this.board.seafarers) v.highlight('hex', legalPirateHexes(this.board, st), guard((id) => this.dispatch({ type: 'movePirate', hex: id })), SEA_HL, true);
        break;
      case 'roadBuilding': {
        const roads = legalRoads(this.board, st, this.human);
        if (!roads.length && legalShips(this.board, st, this.human).length) this.placeAsShip = true;
        if (this.placeAsShip) v.highlight('edge', legalShips(this.board, st, this.human), guard((id) => this.dispatch({ type: 'buildShip', edge: id })), SEA_HL);
        else v.highlight('edge', roads, guard((id) => this.dispatch({ type: 'buildRoad', edge: id })), color);
        break;
      }
      case 'main':
        if (this.mode === 'road')
          v.highlight('edge', legalRoads(this.board, st, this.human), guard((id) => {
            this.mode = canAfford(this.state.players[this.human], COSTS.road) ? 'road' : 'none';
            this.dispatch({ type: 'buildRoad', edge: id });
          }), color);
        else if (this.mode === 'settlement')
          v.highlight('vertex', legalSettlements(this.board, st, this.human), guard((id) => {
            this.mode = 'none';
            this.dispatch({ type: 'buildSettlement', vertex: id });
          }), color);
        else if (this.mode === 'city')
          v.highlight('vertex', legalCities(st, this.human), guard((id) => {
            this.mode = 'none';
            this.dispatch({ type: 'buildCity', vertex: id });
          }), color);
        else if (this.mode === 'ship')
          v.highlight('edge', legalShips(this.board, st, this.human), guard((id) => {
            this.mode = 'none';
            this.dispatch({ type: 'buildShip', edge: id });
            if (canAfford(this.state.players[this.human], COSTS.ship) && legalShips(this.board, this.state, this.human).length) {
              this.mode = 'ship'; // keep building ships while affordable
              this.render();
              this.renderHighlights();
            }
          }), SEA_HL);
        else if (this.mode === 'moveFrom')
          v.highlight('edge', movableShips(this.board, st, this.human), guard((id) => {
            this.moveFrom = id;
            this.mode = 'moveTo';
            this.render();
            this.renderHighlights();
          }), '#ffdd55');
        else if (this.mode === 'moveTo' && this.moveFrom !== null) {
          const from = this.moveFrom;
          v.highlight('edge', [from], guard(() => this.setMode('moveFrom')), '#ffdd55');
          v.highlight('edge', shipMoveTargets(this.board, st, this.human, from), guard((id) => {
            this.mode = 'none';
            this.moveFrom = null;
            this.dispatch({ type: 'moveShip', from, to: id });
          }), SEA_HL, true);
        }
        break;
    }
    if (st.phase === 'main' && this.mode === 'road') {
      // keep road mode only while affordable (checked after each build)
      if (!canAfford(st.players[this.human], COSTS.road)) {
        this.mode = 'none';
        v.clearHighlights();
      }
    }
  }

  private renderLog() {
    const st = this.state;
    const box = $('#log');
    if (st.log.length === this.lastLogLen && box.childElementCount) return;
    const start = Math.max(0, st.log.length - 80);
    box.innerHTML = st.log
      .slice(start)
      .map((l) => {
        const c = l.player !== null ? st.players[l.player]?.color : '#999';
        return `<div class="le ${l.kind ?? ''}" style="--lc:${c}">${esc(this.youGrammar(l.text))}</div>`;
      })
      .join('');
    this.lastLogLen = st.log.length;
    box.scrollTop = box.scrollHeight;
  }

  /** The engine writes third-person text; fix it up when the human is literally named "You". */
  private youGrammar(text: string): string {
    const name = this.state.players[this.human].name;
    if (name !== 'You') return text;
    return text
      .replace(/\bYou (\w+?)s\b/g, (_, v: string) => `You ${v.endsWith('ie') ? v.slice(0, -2) + 'y' : v}`)
      .replace(/from You\b/g, 'from you')
      .replace(/to You\b/g, 'to you');
  }

  private renderDice(d: [number, number] | null) {
    const face = (n: number) => {
      const pos: Record<number, [number, number][]> = {
        1: [[50, 50]],
        2: [[28, 28], [72, 72]],
        3: [[25, 25], [50, 50], [75, 75]],
        4: [[28, 28], [72, 28], [28, 72], [72, 72]],
        5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]],
        6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
      };
      return `<svg viewBox="0 0 100 100">${pos[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('')}</svg>`;
    };
    const d1 = $('#d1');
    const d2 = $('#d2');
    if (!d1) return;
    if (!d) {
      d1.innerHTML = face(1);
      d2.innerHTML = face(1);
      $('#dice').classList.add('idle');
      return;
    }
    $('#dice').classList.remove('idle');
    d1.innerHTML = face(d[0]);
    d2.innerHTML = face(d[1]);
  }

  // ---------------------------------------------------------------------------------------------
  // Animations
  // ---------------------------------------------------------------------------------------------
  private playEvents(events: GameEvent[]) {
    for (const ev of events) {
      if (ev.type === 'build' && ev.what !== 'road') this.setMood(ev.player, 'happy');
      if (ev.type === 'discard') this.setMood(ev.player, 'grumpy');
      if (ev.type === 'robber') for (const v of this.board.hexes[ev.hex].vertices) {
        const b = this.state.buildings[v];
        if (b && b.owner !== this.state.current) this.setMood(b.owner, 'grumpy');
      }
      if (ev.type === 'trade' && ev.b !== 'bank') {
        this.setMood(ev.a, 'happy');
        this.setMood(ev.b, 'happy');
      }
      switch (ev.type) {
        case 'roll':
          this.animateDice(ev.dice);
          break;
        case 'produce':
          this.view.flashHex(ev.hex);
          for (let i = 0; i < Math.min(ev.amount, 3); i++) setTimeout(() => this.flyResource(ev.resource, ev.hex, ev.player), this.throwMs() * 0.9 + (120 + i * 120) * this.animScale());
          break;
        case 'steal':
          this.setMood(ev.thief, 'happy');
          this.setMood(ev.victim, 'grumpy');
          this.flyCardBetween(ev.victim, ev.thief, ev.thief === this.human || ev.victim === this.human ? ev.resource : null);
          if (ev.victim === this.human && ev.resource) this.toast(`${this.state.players[ev.thief].name} stole 1 ${RESOURCE_LABEL[ev.resource].toLowerCase()} from you.`, 'warn');
          if (ev.thief === this.human && ev.resource) this.toast(`You stole 1 ${RESOURCE_LABEL[ev.resource].toLowerCase()}.`);
          break;
        case 'numberPlaced': {
          this.view.refreshTiles();
          this.view.flashHex(ev.hex);
          if (ev.from !== null) this.view.flashHex(ev.from);
          const who = ev.player === this.human ? 'Your' : `${this.state.players[ev.player].name}'s`;
          this.toast(ev.from === null ? `${who} fleet reaches new land: it gets the number ${ev.number}.` : `New land needs a number: the ${ev.number} moves there from the home island.`, ev.from === null ? 'gold' : 'warn');
          break;
        }
        case 'discover': {
          this.view.refreshTiles();
          this.view.flashHex(ev.hex);
          const who = ev.player === this.human ? 'You discover' : `${this.state.players[ev.player].name} discovers`;
          const what = ev.terrain === 'sea' ? 'open sea' : ev.terrain === 'gold' ? `a gold field (${ev.number})` : `${TERRAIN_NAME[ev.terrain]} (${ev.number})`;
          const r = TERRAIN_RESOURCE[ev.terrain];
          this.toast(`${who} ${what}${r ? ` and ${ev.player === this.human ? 'take' : 'takes'} 1 ${RESOURCE_LABEL[r].toLowerCase()}` : ''}.`, ev.terrain === 'sea' ? undefined : 'gold');
          if (r) this.flyResource(r, ev.hex, ev.player);
          break;
        }
        case 'islandBonus':
          this.setMood(ev.player, 'happy', 3500);
          this.toast(`${this.state.players[ev.player].name} settles a new island: +${ev.vp} VP!`, 'gold');
          break;
        case 'award':
          if (ev.player !== null) this.setMood(ev.player, 'happy', 3500);
          if (ev.player !== null) this.toast(`${this.state.players[ev.player].name} takes the ${ev.what === 'longestRoad' ? 'Longest Road' : 'Largest Army'}!`, 'gold');
          break;
        case 'devPlayed':
          if (ev.player !== this.human) this.toast(`${this.state.players[ev.player].name} plays ${DEV_LABEL[ev.card]}.`);
          break;
        case 'trade':
          if (ev.b !== 'bank' && (ev.a === this.human || ev.b === this.human)) this.toast('Trade completed.');
          break;
        case 'devBought':
          if (ev.player === this.human) {
            const card = this.state.players[this.human].devCards.at(-1);
            if (card) this.toast(`You drew: ${DEV_LABEL[card.type]}.`, card.type === 'victoryPoint' ? 'gold' : undefined);
          }
          break;
      }
    }
  }

  /** Time the dice throw takes (ms), so production and computer moves wait for it. */
  private throwMs(): number {
    return 1500 * this.animScale();
  }

  /**
   * Throw two 3D dice across the board: they fly in, tumble and bounce, then land showing the
   * rolled faces flat on the dice tray in the corner, and the total pops up.
   */
  private animateDice(d: [number, number]) {
    const wrap = document.getElementById('boardwrap');
    if (!wrap) return;
    this.waitUntil = Date.now() + this.throwMs() + 250;
    wrap.querySelector('.dice-throw')?.remove();
    const pips = (n: number) => {
      const pos: Record<number, [number, number][]> = {
        1: [[50, 50]],
        2: [[28, 28], [72, 72]],
        3: [[25, 25], [50, 50], [75, 75]],
        4: [[28, 28], [72, 28], [28, 72], [72, 72]],
        5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]],
        6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
      };
      return `<svg viewBox="0 0 100 100">${pos[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('')}</svg>`;
    };
    // face layout: front 1, top 2, right 3, left 4, bottom 5, back 6 (opposites add to 7)
    const faces = [
      ['front', 1],
      ['top', 2],
      ['right', 3],
      ['left', 4],
      ['bottom', 5],
      ['back', 6],
    ] as const;
    const show: Record<number, [number, number]> = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };
    const layer = h(`<div class="dice-throw"><div class="throw-sum"></div></div>`);
    wrap.appendChild(layer);
    const H = wrap.clientHeight;
    const T = this.throwMs();
    // the dice land exactly on the dice tray in the corner (never over the tiles) and stay there
    const tray = $('#dice') as HTMLElement;
    const wr = wrap.getBoundingClientRect();
    const slots = [$('#d1'), $('#d2')].map((e) => (e as HTMLElement).getBoundingClientRect());
    const size = slots[0].width;
    tray.classList.add('throwing');
    d.forEach((value, i) => {
      const die = h(`<div class="tdie ${i ? 'red' : ''}" style="--s:${size}px"><div class="cube">${faces
        .map(([f, n]) => `<div class="face ${f}">${pips(n)}</div>`)
        .join('')}</div></div>`);
      layer.appendChild(die);
      const x1 = slots[i].left - wr.left;
      const y1 = slots[i].top - wr.top;
      // thrown in from below the board, a high arc and one small bounce, then settle flat
      const x0 = x1 + size * (4.5 + i * 0.6);
      const y0 = H + size * 0.5;
      die.animate(
        [
          { transform: `translate(${x0}px, ${y0}px)`, easing: 'cubic-bezier(.2,.6,.4,1)' },
          { transform: `translate(${x1 + size * 2.2}px, ${y1 - size * 2.6}px)`, offset: 0.4, easing: 'cubic-bezier(.5,0,.8,.6)' },
          { transform: `translate(${x1 + size * 0.6}px, ${y1}px)`, offset: 0.68, easing: 'cubic-bezier(.2,.6,.4,1)' },
          { transform: `translate(${x1 + size * 0.2}px, ${y1 - size * 0.5}px)`, offset: 0.82, easing: 'cubic-bezier(.5,0,.8,.6)' },
          { transform: `translate(${x1}px, ${y1}px)`, offset: 0.94 },
          { transform: `translate(${x1}px, ${y1}px)` },
        ],
        { duration: T, fill: 'forwards' },
      );
      const [rx, ry] = show[value];
      const spinX = 360 * (2 + i);
      const spinY = 360 * (2 - i);
      die.querySelector<HTMLElement>('.cube')!.animate(
        [
          { transform: `rotateZ(0deg) rotateX(${rx + 35 + i * 40}deg) rotateY(${ry - 30 + i * 25}deg)` },
          { transform: `rotateZ(${i ? -50 : 50}deg) rotateX(${rx + spinX * 0.6}deg) rotateY(${ry + spinY * 0.6}deg)`, offset: 0.68 },
          { transform: `rotateZ(${i ? 8 : -8}deg) rotateX(${rx + spinX}deg) rotateY(${ry + spinY}deg)`, offset: 0.9 },
          { transform: `rotateZ(0deg) rotateX(${rx + spinX}deg) rotateY(${ry + spinY}deg)` },
        ],
        { duration: T, fill: 'forwards', easing: 'cubic-bezier(.25,.6,.35,1)' },
      );
    });
    const sum = d[0] + d[1];
    const bubble = layer.querySelector<HTMLElement>('.throw-sum')!;
    bubble.textContent = String(sum);
    bubble.classList.toggle('seven', sum === 7);
    bubble.style.left = `${slots[1].right - wr.left + size * 0.7}px`;
    bubble.style.top = `${slots[0].top - wr.top + size * 0.5}px`;
    setTimeout(() => {
      bubble.classList.add('pop');
      if (sum === 7) this.toast('Seven! The robber strikes.', 'warn');
    }, T * 0.9);
    // once settled, the tray takes over showing the result (same place, same faces)
    setTimeout(() => {
      this.renderDice(d);
      tray.classList.remove('throwing');
      layer.querySelectorAll('.tdie').forEach((e) => e.remove());
    }, T);
    setTimeout(() => layer.classList.add('fade'), T + 900 * this.animScale());
    setTimeout(() => layer.remove(), T + 1500 * this.animScale());
  }

  private panelPoint(pid: number): { x: number; y: number } {
    const target = pid === this.human ? $('#hand') : document.querySelector(`.pcard[data-pid="${pid}"]`);
    const r = (target as HTMLElement | null)?.getBoundingClientRect();
    if (!r) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  private flyResource(res: Resource, hex: number, pid: number) {
    const from = this.view.hexCenter(hex);
    let to = this.panelPoint(pid);
    if (pid === this.human) {
      const card = document.querySelector(`.rcard[data-res="${res}"]`)?.getBoundingClientRect();
      if (card) to = { x: card.left + card.width / 2, y: card.top + card.height / 2 };
    }
    this.fly(resourceIconSvg(res, 30), from, to);
  }

  private flyCardBetween(from: number, to: number, res: Resource | null) {
    const html = res ? resourceIconSvg(res, 30) : `<div class="card-back"></div>`;
    this.fly(html, this.panelPoint(from), this.panelPoint(to));
  }

  private fly(html: string, from: { x: number; y: number }, to: { x: number; y: number }) {
    const layer = document.getElementById('fly');
    if (!layer) return;
    const node = h(`<div class="flyer">${html}</div>`);
    layer.appendChild(node);
    const anim = node.animate(
      [
        { transform: `translate(${from.x - 15}px, ${from.y - 15}px) scale(0.6)`, opacity: 0 },
        { transform: `translate(${from.x - 15}px, ${from.y - 35}px) scale(1.15)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${to.x - 15}px, ${to.y - 15}px) scale(0.8)`, opacity: 0.9 },
      ],
      { duration: 800 * this.animScale(), easing: 'cubic-bezier(.5,.0,.3,1)' },
    );
    anim.onfinish = () => node.remove();
  }

  private toast(text: string, kind?: 'warn' | 'gold') {
    const box = document.getElementById('toasts');
    if (!box) return;
    const t = h(`<div class="toast ${kind ?? ''}">${esc(text)}</div>`);
    box.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3100);
  }

  // ---------------------------------------------------------------------------------------------
  // Dialogs
  // ---------------------------------------------------------------------------------------------
  private openModal(html: string, dismissable = false): HTMLElement {
    let layer = document.getElementById('modal');
    if (!layer) {
      layer = h(`<div class="modal-layer" id="modal"></div>`);
      this.root.appendChild(layer);
    }
    layer.innerHTML = '';
    const m = h(`<div class="modal-backdrop"><div class="modal">${html}</div></div>`);
    layer.appendChild(m);
    this.modalOpen = true;
    if (dismissable) m.addEventListener('click', (e) => e.target === m && this.closeModal());
    return m.querySelector('.modal') as HTMLElement;
  }

  private closeModal() {
    const layer = document.getElementById('modal');
    if (layer) layer.innerHTML = '';
    this.modalOpen = false;
  }

  /** Resource picker with +/- steppers. */
  private picker(
    container: HTMLElement,
    opts: { max?: (r: Resource) => number; onChange?: (c: ResourceCounts) => void; initial?: Partial<ResourceCounts> },
  ): () => ResourceCounts {
    const counts: ResourceCounts = { brick: 0, lumber: 0, wool: 0, grain: 0, ore: 0 };
    for (const r of RESOURCES) counts[r] = opts.initial?.[r] ?? 0;
    container.innerHTML = RESOURCES.map(
      (r) => `<div class="pick ${counts[r] ? 'has' : ''}" data-r="${r}" style="--rc:${RESOURCE_COLORS[r]}">${resourceIconSvg(r, 30)}<button class="minus">−</button><span class="n">${counts[r]}</span><button class="plus">+</button>${
        opts.max ? `<span class="muted tiny">/${opts.max(r)}</span>` : ''
      }</div>`,
    ).join('');
    container.querySelectorAll<HTMLElement>('.pick').forEach((p) => {
      const r = p.dataset.r as Resource;
      const upd = (d: number) => {
        const nv = counts[r] + d;
        if (nv < 0 || (opts.max && nv > opts.max(r))) return;
        counts[r] = nv;
        p.querySelector('.n')!.textContent = String(nv);
        p.classList.toggle('has', nv > 0);
        opts.onChange?.(counts);
      };
      p.querySelector('.minus')!.addEventListener('click', () => upd(-1));
      p.querySelector('.plus')!.addEventListener('click', () => upd(1));
    });
    return () => counts;
  }

  /** Gold field: choose free resources (1 per settlement, 2 per city). */
  private openGold() {
    if (this.modalOpen) return;
    const st = this.state;
    const need = Math.min(st.pendingGold?.[this.human] ?? 0, totalCards(st.bank));
    const m = this.openModal(`<h3>⛏ Gold! Choose ${need} resource${need > 1 ? 's' : ''}</h3><p class="muted">A gold field next to your building produced. Take any resources you like.</p>
      <div class="picker" id="pk"></div><div class="modal-actions"><button class="primary" id="ok" disabled>Take</button></div>`);
    const ok = $('#ok', m) as HTMLButtonElement;
    const get = this.picker($('#pk', m), {
      max: (r) => Math.min(need, st.bank[r]),
      onChange: (c) => {
        const n = totalCards(c);
        ok.disabled = n !== need;
        ok.textContent = n === need ? 'Take' : `Choose ${need - n} more`;
      },
    });
    ok.textContent = `Choose ${need} more`;
    ok.addEventListener('click', () => {
      this.closeModal();
      this.dispatch({ type: 'chooseGold', player: this.human, cards: get() }, this.human);
    });
  }

  private openDiscard() {
    if (this.modalOpen) return;
    const need = this.state.pendingDiscards[this.human];
    const me = this.state.players[this.human];
    const m = this.openModal(`<h3>Discard ${need} cards</h3><p class="muted">A 7 was rolled and you hold ${handSize(me)} cards. Choose which to return to the bank.</p>
      <div class="picker" id="pk"></div><div class="modal-actions"><button class="primary" id="ok" disabled>Discard</button></div>`);
    const ok = $('#ok', m) as HTMLButtonElement;
    const get = this.picker($('#pk', m), {
      max: (r) => me.resources[r],
      onChange: (c) => {
        const n = totalCards(c);
        ok.disabled = n !== need;
        ok.textContent = n === need ? 'Discard' : `Select ${need - n} more`;
      },
    });
    ok.textContent = `Select ${need} more`;
    ok.addEventListener('click', () => {
      this.closeModal();
      this.dispatch({ type: 'discard', player: this.human, cards: get() }, this.human);
    });
  }

  private openSteal() {
    if (this.modalOpen) return;
    const st = this.state;
    const m = this.openModal(`<h3>Steal a card</h3><p class="muted">Pick whose hand to draw a random card from.</p>
      <div class="choices">${st.stealCandidates
        .map((p) => `<button class="choice" data-p="${p}" style="--pc:${st.players[p].color}">${this.avatarOf(p, 34)}${esc(st.players[p].name)} <span class="muted">${handSize(st.players[p])} cards</span></button>`)
        .join('')}</div>`);
    m.querySelectorAll<HTMLElement>('.choice').forEach((b) =>
      b.addEventListener('click', () => {
        this.closeModal();
        this.dispatch({ type: 'steal', victim: Number(b.dataset.p) });
      }),
    );
  }

  private playDev(t: DevCardType) {
    if (t === 'knight') return this.dispatch({ type: 'playKnight' });
    if (t === 'roadBuilding') return this.dispatch({ type: 'playRoadBuilding' });
    if (t === 'monopoly') {
      const m = this.openModal(`<h3>Monopoly</h3><p class="muted">Name a resource. Every opponent hands you all of theirs.</p>
        <div class="choices res">${RESOURCES.map((r) => `<button class="choice" data-r="${r}" style="--pc:${RESOURCE_COLORS[r]}">${resourceIconSvg(r, 30)}${RESOURCE_LABEL[r]}</button>`).join('')}</div>
        <div class="modal-actions"><button class="ghost" id="cancel">Cancel</button></div>`, true);
      m.querySelectorAll<HTMLElement>('.choice').forEach((b) =>
        b.addEventListener('click', () => {
          this.closeModal();
          this.dispatch({ type: 'playMonopoly', resource: b.dataset.r as Resource });
        }),
      );
      $('#cancel', m).addEventListener('click', () => this.closeModal());
      return;
    }
    if (t === 'yearOfPlenty') {
      const m = this.openModal(`<h3>Year of Plenty</h3><p class="muted">Take any 2 resources from the bank.</p><div class="picker" id="pk"></div>
        <div class="modal-actions"><button class="ghost" id="cancel">Cancel</button><button class="primary" id="ok" disabled>Take</button></div>`, true);
      const ok = $('#ok', m) as HTMLButtonElement;
      const get = this.picker($('#pk', m), { max: (r) => Math.min(2, this.state.bank[r]), onChange: (c) => (ok.disabled = totalCards(c) !== 2) });
      $('#cancel', m).addEventListener('click', () => this.closeModal());
      ok.addEventListener('click', () => {
        const c = get();
        const list: Resource[] = [];
        for (const r of RESOURCES) for (let i = 0; i < c[r]; i++) list.push(r);
        this.closeModal();
        this.dispatch({ type: 'playYearOfPlenty', resources: [list[0], list[1]] });
      });
    }
  }

  private openTrade() {
    const st = this.state;
    const me = st.players[this.human];
    const ratios = tradeRatios(this.board, st, this.human);
    const m = this.openModal(`<h3>Trade</h3>
      <div class="trade-cols">
        <div><div class="label">You give</div><div class="picker" id="give"></div></div>
        <div><div class="label">You get</div><div class="picker" id="get"></div></div>
      </div>
      <div class="trade-out" id="out"><span class="muted">Choose cards, then ask the other players or trade with the bank. Only know what you need? Pick it under <b>You get</b> and press <b>What do you want?</b></span></div>
      <div class="modal-actions"><button class="ghost" id="close">Close</button><button id="bank">Trade with bank</button><button id="quote" title="Ask the other players what they want in exchange">❓ What do you want?</button><button class="primary" id="ask">Ask players</button></div>
      <div class="ratios muted small">Bank rates: ${RESOURCES.map((r) => `${resourceIconSvg(r, 14)} ${ratios[r]}:1`).join(' &nbsp; ')}</div>`, true);
    const out = $('#out', m);
    const give = this.picker($('#give', m), { max: (r) => me.resources[r], onChange: () => upd() });
    const get = this.picker($('#get', m), { max: () => 9, onChange: () => upd() });
    const bankBtn = $('#bank', m) as HTMLButtonElement;
    const askBtn = $('#ask', m) as HTMLButtonElement;
    const quoteBtn = $('#quote', m) as HTMLButtonElement;
    if (this.online) quoteBtn.hidden = true; // online, other players' hands are secret
    const bankPlan = (): { give: Resource; get: Resource; count: number }[] | null => {
      // bank trade: each "get" card must be paid by `ratio` identical cards of one give resource
      const g = give();
      const w = get();
      const wants: Resource[] = [];
      for (const r of RESOURCES) for (let i = 0; i < w[r]; i++) wants.push(r);
      if (!wants.length) return null;
      let units = 0;
      for (const r of RESOURCES) {
        if (g[r] === 0) continue;
        if (g[r] % ratios[r] !== 0 || w[r] > 0) return null;
        units += g[r] / ratios[r];
      }
      if (units !== wants.length) return null;
      const plan: { give: Resource; get: Resource; count: number }[] = [];
      let k = 0;
      for (const r of RESOURCES) for (let u = 0; u < g[r] / ratios[r]; u++) plan.push({ give: r, get: wants[k++], count: 1 });
      return plan;
    };
    const upd = () => {
      const g = give();
      const w = get();
      const valid = totalCards(g) > 0 && totalCards(w) > 0 && RESOURCES.every((r) => !(g[r] && w[r]));
      askBtn.disabled = !valid;
      bankBtn.disabled = !bankPlan();
      quoteBtn.disabled = !(totalCards(w) > 0 && RESOURCES.every((r) => !(g[r] && w[r])));
    };
    upd();
    $('#close', m).addEventListener('click', () => this.closeModal());
    bankBtn.addEventListener('click', () => {
      const plan = bankPlan();
      if (!plan) return;
      this.closeModal();
      if (this.online) {
        // one bank trade after the other, each confirmed by the server
        const code = this.online.code;
        void (async () => {
          for (const p of plan) {
            try {
              await this.net!.request({ t: 'act', code, action: { type: 'bankTrade', give: p.give, get: p.get, count: p.count } });
            } catch (e) {
              this.toast((e as Error).message, 'warn');
              break;
            }
          }
        })();
        return;
      }
      for (const p of plan) {
        try {
          const before = this.state;
          const action = { type: 'bankTrade' as const, give: p.give, get: p.get, count: p.count };
          this.state = applyAction(this.board, this.state, action);
          this.undo.record(action, before, this.state, before.current);
        } catch (e) {
          this.toast((e as Error).message, 'warn');
          break;
        }
      }
      this.save();
      this.advance();
    });
    // "What do you want?": the human names what they need; each bot names its price.
    quoteBtn.addEventListener('click', () => {
      const w = { ...get() };
      const offered = { ...give() };
      out.innerHTML = '';
      for (const p of this.state.players) {
        if (p.id === this.human) continue;
        const has = RESOURCES.every((r) => p.resources[r] >= w[r]);
        let quote: { give: Partial<ResourceCounts>; get: Partial<ResourceCounts> } | null = null;
        if (has) {
          // if the human already put some cards on the table, see if that is enough first
          if (totalCards(offered) > 0 && botAcceptsTrade(this.board, this.state, p.id, this.human, w, offered, this.mems[p.id])) quote = { give: w, get: offered };
          else quote = botCounterOffer(this.board, this.state, p.id, this.human, w, {}, this.mems[p.id], (_bg, bw) => this.humanCanPay(bw));
        }
        const humanCanPay = quote && RESOURCES.every((r) => (quote!.get[r] ?? 0) <= me.resources[r]);
        const row = h(`<div class="resp">${this.avatarOf(p.id, 30)}<b>${esc(p.name)}</b>
          ${
            !has
              ? `<span class="no">doesn't have that to trade</span>`
              : quote
                ? `<span class="counter">wants ${this.cardList(quote.get)} for ${this.cardList(quote.give)}</span>
                   <span class="resp-btns"><button class="small-btn" data-act="no">Reject</button><button class="small-btn primary" data-act="yes" ${humanCanPay ? '' : 'disabled title="You do not have those cards"'}>Accept</button></span>`
                : `<span class="no">won't trade that right now</span>`
          }</div>`);
        row.querySelector('[data-act=yes]')?.addEventListener('click', () => {
          this.closeModal();
          this.dispatch({ type: 'playerTrade', partner: p.id, give: quote!.get, get: quote!.give });
        });
        row.querySelector('[data-act=no]')?.addEventListener('click', () => {
          row.querySelector('.resp-btns')?.remove();
          row.querySelector('.counter')!.innerHTML += ' <span class="no">(rejected)</span>';
        });
        out.appendChild(row);
      }
    });
    askBtn.addEventListener('click', () => {
      const g = { ...give() };
      const w = { ...get() };
      if (this.online) {
        const to = this.state.players.filter((p) => p.id !== this.human).map((p) => p.id);
        const code = this.online.code;
        this.net!.request({ t: 'offer', code, give: g, get: w, to })
          .then((d) => {
            if (!this.online) return;
            this.online.myOfferId = (d as { offerId: number }).offerId;
            this.closeModal();
            this.openMyOffer();
          })
          .catch((e: Error) => this.toast(e.message, 'warn'));
        return;
      }
      out.innerHTML = '';
      for (const p of this.state.players) {
        if (p.id === this.human) continue;
        const has = RESOURCES.every((r) => p.resources[r] >= w[r]);
        const ok = has && botAcceptsTrade(this.board, this.state, p.id, this.human, w, g, this.mems[p.id]);
        // a bot that declines may propose an alternative (bot perspective: give/get)
        const counter = ok ? null : botCounterOffer(this.board, this.state, p.id, this.human, has ? w : clampTo(w, p.resources), g, this.mems[p.id], (_bg, bw) => this.humanCanPay(bw));
        const humanCanPay = counter && RESOURCES.every((r) => (counter.get[r] ?? 0) <= me.resources[r]);
        const row = h(`<div class="resp">${this.avatarOf(p.id, 30)}<b>${esc(p.name)}</b>
          ${
            ok
              ? `<span class="yes">accepts</span><button class="small-btn primary" data-act="take">Trade with ${esc(p.name)}</button>`
              : counter
                ? `<span class="counter">counter-offer: you give ${this.cardList(counter.get)} for ${this.cardList(counter.give)}</span>
                   <span class="resp-btns"><button class="small-btn" data-act="no">Reject</button><button class="small-btn primary" data-act="counter" ${humanCanPay ? '' : 'disabled title="You do not have those cards"'}>Accept</button></span>`
                : `<span class="no">declines</span>`
          }</div>`);
        row.querySelector('[data-act=take]')?.addEventListener('click', () => {
          this.closeModal();
          this.dispatch({ type: 'playerTrade', partner: p.id, give: g, get: w });
        });
        row.querySelector('[data-act=counter]')?.addEventListener('click', () => {
          this.closeModal();
          this.dispatch({ type: 'playerTrade', partner: p.id, give: counter!.get, get: counter!.give });
        });
        row.querySelector('[data-act=no]')?.addEventListener('click', () => {
          row.querySelector('.resp-btns')?.remove();
          row.querySelector('.counter')!.innerHTML += ' <span class="no">(rejected)</span>';
        });
        out.appendChild(row);
      }
    });
  }

  /** True when the human holds at least these cards. */
  private humanCanPay(c: Partial<ResourceCounts>): boolean {
    const me = this.state.players[this.human];
    return RESOURCES.every((r) => (c[r] ?? 0) <= me.resources[r]);
  }

  private cardList(c: Partial<ResourceCounts>): string {
    return RESOURCES.filter((r) => c[r])
      .map((r) => `<span class="mini-res">${resourceIconSvg(r, 20)}${c[r]! > 1 ? `×${c[r]}` : ''}</span>`)
      .join(' ');
  }

  /**
   * A bot offers the human a trade. The human can accept, decline, or send back a counter-offer
   * which the bot accepts, rejects, or answers with its own alternative.
   * Resolves with the agreed deal from the bot's perspective (give = bot gives) or null.
   */
  private askOffer(from: number, give: Partial<ResourceCounts>, get: Partial<ResourceCounts>): Promise<{ give: Partial<ResourceCounts>; get: Partial<ResourceCounts> } | null> {
    return new Promise((resolve) => {
      const st = this.state;
      const p = st.players[from];
      const me = st.players[this.human];
      const list = (c: Partial<ResourceCounts>) =>
        RESOURCES.filter((r) => c[r])
          .map((r) => `<span class="offer-res">${resourceIconSvg(r, 34)}×${c[r]}</span>`)
          .join('') || '<span class="muted">nothing</span>';
      const canPay = (c: Partial<ResourceCounts>) => RESOURCES.every((r) => (c[r] ?? 0) <= me.resources[r]);
      let rounds = 0;
      const finish = (v: { give: Partial<ResourceCounts>; get: Partial<ResourceCounts> } | null) => {
        this.closeModal();
        resolve(v);
      };
      // show an offer (bot perspective) with Accept / Decline / Counter
      const showOffer = (bGive: Partial<ResourceCounts>, bGet: Partial<ResourceCounts>, note: string) => {
        const m = this.openModal(`<h3 class="av-title">${this.avatarOf(from, 56, note.startsWith('rejects') ? 'grumpy' : 'happy')}<span>${esc(p.name)} ${note}</span></h3>
          <div class="offer"><div><div class="label">You receive</div>${list(bGive)}</div><div class="arrow">⇄</div><div><div class="label">You give</div>${list(bGet)}</div></div>
          ${canPay(bGet) ? '' : `<p class="muted small">You don't have the cards for this trade, but you can send a counter-offer.</p>`}
          <div class="modal-actions"><button class="ghost" id="no">Decline</button><button id="ctr">Counter-offer…</button><button class="primary" id="yes" ${canPay(bGet) ? '' : 'disabled'}>Accept</button></div>`);
        $('#yes', m).addEventListener('click', () => finish({ give: bGive, get: bGet }));
        $('#no', m).addEventListener('click', () => finish(null));
        $('#ctr', m).addEventListener('click', () => showCounter(bGive, bGet));
      };
      // human edits a counter-offer
      const showCounter = (bGive: Partial<ResourceCounts>, bGet: Partial<ResourceCounts>) => {
        const m = this.openModal(`<h3>Counter-offer to ${esc(p.name)}</h3>
          <div class="trade-cols">
            <div><div class="label">You give</div><div class="picker" id="cg"></div></div>
            <div><div class="label">You get</div><div class="picker" id="cw"></div></div>
          </div>
          <div class="trade-out" id="cres"></div>
          <div class="modal-actions"><button class="ghost" id="back">Back</button><button class="ghost" id="no">Decline offer</button><button class="primary" id="send">Send counter-offer</button></div>`);
        const sendBtn = $('#send', m) as HTMLButtonElement;
        const valid = () => {
          const a = yourGive();
          const b = yourGet();
          sendBtn.disabled = !(totalCards(a) > 0 && totalCards(b) > 0 && RESOURCES.every((r) => !(a[r] && b[r])));
        };
        const yourGive = this.picker($('#cg', m), { max: (r) => me.resources[r], initial: clampTo(bGet, me.resources), onChange: valid });
        const yourGet = this.picker($('#cw', m), { max: () => 9, initial: bGive, onChange: valid });
        valid();
        $('#back', m).addEventListener('click', () => showOffer(bGive, bGet, 'offers a trade'));
        $('#no', m).addEventListener('click', () => finish(null));
        sendBtn.addEventListener('click', () => {
          rounds++;
          const humanGive = { ...yourGive() };
          const humanGet = { ...yourGet() };
          const botHas = RESOURCES.every((r) => p.resources[r] >= humanGet[r]);
          const accepted = botHas && botAcceptsTrade(this.board, this.state, from, this.human, humanGet, humanGive, this.mems[from]);
          if (accepted) {
            this.toast(`${p.name} accepts your counter-offer.`);
            finish({ give: humanGet, get: humanGive });
            return;
          }
          const alt = rounds < 3 ? botCounterOffer(this.board, this.state, from, this.human, clampTo(humanGet, p.resources), humanGive, this.mems[from], (_bg, bw) => this.humanCanPay(bw)) : null;
          if (alt) showOffer(alt.give, alt.get, 'rejects that, but suggests');
          else {
            const res = $('#cres', m);
            res.innerHTML = `<div class="resp"><span class="no">${esc(p.name)} rejects your counter-offer${rounds >= 3 ? ' and ends the negotiation' : ''}.</span></div>`;
            if (rounds >= 3) sendBtn.disabled = true;
          }
        });
      };
      showOffer(give, get, 'offers a trade');
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Online play (server/): lobby, table fed by the server, offers between people, chat
  // ---------------------------------------------------------------------------------------------

  /** Connect to the game server (or reuse the open connection). */
  private async connectOnline(server: string, password: string): Promise<OnlineClient> {
    const ch = getCharacter(this.setup.avatar);
    if (this.net && this.net.server === server && this.net.state === 'online') return this.net;
    this.net?.close();
    const c = new OnlineClient(server, { name: this.setup.name, avatar: ch.id, password });
    c.onRoom = (v) => this.onRoomView(v as RoomView);
    c.onState = (st) => this.renderConn(st);
    c.onError = (e) => this.toast(e, 'warn');
    this.net = c;
    await c.connect();
    return c;
  }

  private renderConn(st: ConnState) {
    const el = document.getElementById('conn');
    if (!el) return;
    el.className = `conn ${st}`;
    el.textContent = st === 'online' ? '● online' : st === 'connecting' ? '● connecting…' : '● offline – reconnecting';
  }

  /** Create an online game from the start-screen choices; opponents marked "Person" are open seats. */
  private async createOnline(server: string, password: string) {
    const s = this.setup;
    const c = await this.connectOnline(server, password);
    const seats = [
      { kind: 'human' as const },
      ...s.opponents.map((o, i) =>
        o.online ? { kind: 'human' as const } : { kind: 'bot' as const, level: o.level, skills: { ...o.skills }, avatar: this.botChar(i).id, name: this.botChar(i).name },
      ),
    ];
    const settings = { scenarioId: s.scenarioId, mode: s.mode, harbors: s.harbors, desert: s.desert, vpTarget: s.vpTarget, extended: s.extended };
    this.online = { code: '', view: null, inGame: false, stateKey: '', myOfferId: null };
    const { code } = (await c.request({ t: 'createRoom', settings, seats })) as { code: string };
    this.online.code = code;
    c.watching.add(code);
    if (this.online.view?.code === code) this.onRoomView(this.online.view);
  }

  private async joinOnline(server: string, password: string, code: string, watchOnly = false) {
    const c = await this.connectOnline(server, password);
    // accept "hx-4821", "HX4821" or just "4821"
    const clean = `HX-${code.trim().toUpperCase().replace(/^HX-?/, '')}`;
    this.online = { code: clean, view: null, inGame: false, stateKey: '', myOfferId: null };
    c.watching.add(clean);
    await c.request(watchOnly ? { t: 'watchRoom', code: clean } : { t: 'joinRoom', code: clean });
  }

  private onRoomView(v: RoomView) {
    if (!this.online || (this.online.code && v.code !== this.online.code)) return;
    if (!this.online.code) this.online.code = v.code;
    const prev = this.online.view;
    this.online.view = v;
    // chat from others pops up as a message
    const lastChat = v.chat.at(-1);
    if (lastChat && lastChat.at > this.seenChat) {
      if (prev && lastChat.seat !== v.you && this.online.inGame) this.toast(`${lastChat.seat === null ? 'Note' : v.seats[lastChat.seat]?.name ?? '?'}: ${lastChat.text}`);
      this.seenChat = lastChat.at;
    }
    if (v.status === 'lobby') {
      this.online.inGame = false;
      this.showLobby(v);
      return;
    }
    if (!v.state) return;
    if (v.board) this.onlineBoard = v.board;
    if (!this.online.inGame) {
      if (!this.onlineBoard) {
        // the board comes with the first view of a running game; ask again if we missed it
        void this.net?.request({ t: 'watchRoom', code: v.code }).catch(() => {});
        return;
      }
      this.enterOnlineGame(v);
      return;
    }
    this.updateOnlineGame(v);
  }

  private onlineBoard: Board | null = null;

  private enterOnlineGame(v: RoomView) {
    this.stopAI();
    this.closeModal();
    this.board = this.onlineBoard!;
    this.state = v.state!;
    syncFog(this.board, this.state);
    this.human = v.you ?? 0;
    this.gameGen++;
    this.mode = 'none';
    this.lastLogLen = 0;
    this.online!.inGame = true;
    this.online!.stateKey = JSON.stringify(this.state);
    this.answeredOffers.clear();
    if (this.state.turn === 0) {
      this.career.gamesStarted++;
      void this.persistCareer();
    }
    this.buildGameScreen();
    this.renderConn(this.net?.state ?? 'offline');
    this.view.sync(this.state, false);
    this.advance();
  }

  private updateOnlineGame(v: RoomView) {
    const key = JSON.stringify(v.state);
    const changed = key !== this.online!.stateKey;
    this.online!.stateKey = key;
    this.state = v.state!;
    syncFog(this.board, this.state);
    if (changed) {
      this.playEvents(this.state.events);
      this.view.sync(this.state);
    }
    // my open offer: refresh its window, or close it when it is over
    const my = this.online!.myOfferId;
    if (my !== null && !v.offers.some((o) => o.id === my)) {
      this.online!.myOfferId = null;
      if (document.getElementById('myoffer')) this.closeModal();
    } else if (my !== null) this.renderMyOffer();
    this.advance();
  }

  /** Online: no computer moves here (the server plays them); just the prompts that are mine. */
  private advanceOnline() {
    const st = this.state;
    const v = this.online!.view;
    const me = this.human;
    if (v && v.you !== null) {
      const incoming = v.offers.find((o) => o.to.includes(me) && o.answers[me] === undefined && !this.answeredOffers.has(o.id));
      if (incoming) this.openIncomingOffer(incoming);
    }
    if (st.phase === 'gold') {
      if (st.pendingGold?.[me] !== undefined) this.openGold();
      return;
    }
    if (st.phase === 'discard') {
      if (st.pendingDiscards[me] !== undefined) this.openDiscard();
      return;
    }
    if (st.current !== me) return;
    if (st.phase === 'steal') this.openSteal();
    if (st.phase !== 'main') {
      this.mode = 'none';
      this.moveFrom = null;
    }
    if (st.phase !== 'setupRoad' && st.phase !== 'roadBuilding') this.placeAsShip = false;
    this.renderHighlights();
  }

  /** Another player (person or computer) offers me a trade. */
  private openIncomingOffer(o: Offer) {
    if (this.modalOpen) return;
    const from = this.state.players[o.from];
    const canPay = this.humanCanPay(o.get);
    const m = this.openModal(`<h3>${this.avatarOf(o.from, 34)} ${esc(from.name)} offers a trade</h3>
      <p>You give ${this.cardList(o.get)} and get ${this.cardList(o.give)}.</p>
      ${canPay ? '' : '<p class="muted small">You do not have those cards.</p>'}
      <div class="modal-actions"><button class="ghost" id="no">Decline</button><button class="ghost" id="ctr">Counter-offer…</button><button class="primary" id="yes" ${canPay ? '' : 'disabled'}>Accept</button></div>`);
    $('#ctr', m).addEventListener('click', () => {
      this.answeredOffers.add(o.id);
      this.closeModal();
      this.openCounterOnline(o);
    });
    const answer = (a: 'accept' | 'decline') => {
      this.answeredOffers.add(o.id);
      this.closeModal();
      void this.net?.request({ t: 'answer', code: this.online!.code, offerId: o.id, answer: a }).catch((e: Error) => this.toast(e.message, 'warn'));
      this.advance();
    };
    $('#yes', m).addEventListener('click', () => answer('accept'));
    $('#no', m).addEventListener('click', () => answer('decline'));
  }

  /** Answer an offer with my own terms (what I give / what I want). */
  private openCounterOnline(o: Offer) {
    const me = this.state.players[this.human];
    const from = this.state.players[o.from];
    const m = this.openModal(`<h3>Counter-offer to ${esc(from.name)}</h3>
      <div class="trade-cols">
        <div><div class="label">You give</div><div class="picker" id="cg"></div></div>
        <div><div class="label">You want</div><div class="picker" id="cw"></div></div>
      </div>
      <div class="modal-actions"><button class="ghost" id="back">Decline instead</button><button class="primary" id="send" disabled>Send counter-offer</button></div>`);
    const send = $('#send', m) as HTMLButtonElement;
    const valid = () => (send.disabled = !(totalCards(give()) > 0 && totalCards(want()) > 0));
    const give = this.picker($('#cg', m), { max: (r) => me.resources[r], initial: clampTo(o.get, me.resources), onChange: valid });
    const want = this.picker($('#cw', m), { max: () => 9, initial: o.give, onChange: valid });
    valid();
    const code = this.online!.code;
    $('#back', m).addEventListener('click', () => {
      this.closeModal();
      void this.net?.request({ t: 'answer', code, offerId: o.id, answer: 'decline' }).catch(() => {});
      this.advance();
    });
    send.addEventListener('click', () => {
      this.closeModal();
      void this.net?.request({ t: 'counter', code, offerId: o.id, give: give(), get: want() }).catch((e: Error) => this.toast(e.message, 'warn'));
      this.advance();
    });
  }

  /** My offer to the table: answers come in as the others decide. */
  private openMyOffer() {
    this.openModal(`<div id="myoffer"></div>`);
    this.renderMyOffer();
  }

  private renderMyOffer() {
    const box = document.getElementById('myoffer');
    const v = this.online?.view;
    const o = v?.offers.find((x) => x.id === this.online?.myOfferId);
    if (!box || !o) return;
    const rows = o.to
      .map((p) => {
        const a = o.answers[p];
        const who = `${this.avatarOf(p, 30)}<b>${esc(this.state.players[p].name)}</b>`;
        if (a === undefined) return `<div class="resp">${who}<span class="muted">thinking…</span></div>`;
        if (a === 'accept') return `<div class="resp">${who}<span class="yes">accepts</span></div>`;
        if (a === 'decline') return `<div class="resp">${who}<span class="no">declines</span></div>`;
        const ok = this.humanCanPay(a.get);
        return `<div class="resp">${who}<span class="counter">counter-offer: you give ${this.cardList(a.get)} for ${this.cardList(a.give)}</span>
          <button class="small-btn primary" data-take="${p}" ${ok ? '' : 'disabled title="You do not have those cards"'}>Accept</button></div>`;
      })
      .join('');
    box.innerHTML = `<h3>Your offer</h3><p>You give ${this.cardList(o.give)} for ${this.cardList(o.get)}.</p>${rows}
      <div class="modal-actions"><button class="ghost" id="cancel">Withdraw offer</button></div>`;
    box.querySelectorAll<HTMLElement>('[data-take]').forEach((b) =>
      b.addEventListener('click', () => {
        void this.net?.request({ t: 'takeCounter', code: this.online!.code, offerId: o.id, from: Number(b.dataset.take) }).catch((e: Error) => this.toast(e.message, 'warn'));
      }),
    );
    $('#cancel', box).addEventListener('click', () => {
      void this.net?.request({ t: 'cancelOffer', code: this.online!.code, offerId: o.id }).catch(() => {});
      this.online!.myOfferId = null;
      this.closeModal();
      this.advance();
    });
  }

  private openChat() {
    const v = this.online?.view;
    if (!v) return;
    const lines = v.chat
      .map((c) => `<div class="chat-line"><b>${c.seat === null ? 'Note' : esc(v.seats[c.seat]?.name ?? '?')}</b> ${esc(c.text)}</div>`)
      .join('');
    const m = this.openModal(`<h3>Chat</h3><div class="chat-box">${lines || '<span class="muted">No messages yet.</span>'}</div>
      <div class="row"><input id="chatin" maxlength="300" placeholder="Write a message…"><button class="primary" id="send">Send</button></div>
      <div class="modal-actions"><button class="ghost" id="close">Close</button></div>`, true);
    const inp = $('#chatin', m) as HTMLInputElement;
    const sendIt = () => {
      const t = inp.value.trim();
      if (!t) return;
      void this.net?.request({ t: 'chat', code: this.online!.code, text: t }).catch((e: Error) => this.toast(e.message, 'warn'));
      this.closeModal();
    };
    $('#send', m).addEventListener('click', sendIt);
    inp.addEventListener('keydown', (e) => e.key === 'Enter' && sendIt());
    $('#close', m).addEventListener('click', () => this.closeModal());
    inp.focus();
  }

  /** The waiting room: share the code, see who has joined, chat; the host starts the game. */
  private showLobby(v: RoomView) {
    this.stopAI();
    const keep = (document.getElementById('lchat') as HTMLInputElement | null)?.value ?? '';
    const sc = getScenario(v.settings.scenarioId);
    const host = v.seats.find((x) => x.host);
    const iAmHost = !!v.seats[v.you ?? -1]?.host;
    const open = v.seats.filter((x) => !x.taken).length;
    const link = /^https?:$/.test(location.protocol) ? `${location.origin}/join/${v.code}` : '';
    const vp = Math.min(v.settings.extended ? sc.maxVP?.extended ?? 18 : sc.maxVP?.standard ?? 15, v.settings.vpTarget ?? sc.vpToWin);
    this.root.innerHTML = '';
    const el = h(`<div class="start"><div class="start-card lobby">
      <h1>Online game <span class="code">${esc(v.code)}</span> <span class="conn" id="conn"></span></h1>
      <p>Share the code <b>${esc(v.code)}</b> with your family${link ? ` or send them this link: <a href="${esc(link)}">${esc(link)}</a>` : ''}. They choose a character, then press <b>Join</b> under <i>Play online</i>.</p>
      <p class="muted">${esc(sc.name)} · first to ${vp} VP${host ? ` · host: ${esc(host.name)}` : ''}</p>
      <div class="lobby-seats">${v.seats
        .map(
          (x) => `<div class="lobby-seat ${x.you ? 'me' : ''}" style="--pc:${x.color}">${x.avatar ? avatarSvg(x.avatar, 38) : ''}<b>${esc(x.kind === 'bot' || x.taken ? x.name : 'Open seat')}</b>
            <span class="muted small">${x.kind === 'bot' ? `Computer · ${cap(x.level ?? 'medium')}` : x.taken ? `Player${x.you ? ' (you)' : ''}${x.host ? ' · host' : ''}` : 'waiting for a family member…'}</span></div>`,
        )
        .join('')}</div>
      <h2>Chat</h2>
      <div class="chat-box">${v.chat.map((c) => `<div class="chat-line"><b>${c.seat === null ? 'Note' : esc(v.seats[c.seat]?.name ?? '?')}</b> ${esc(c.text)}</div>`).join('') || '<span class="muted">No messages yet.</span>'}</div>
      <div class="row"><input id="lchat" maxlength="300" placeholder="Say hello…"><button id="lsend">Send</button></div>
      <div class="start-actions">
        <button class="ghost" id="lback">Back to start</button>
        ${!iAmHost && v.you !== null ? `<button class="ghost" id="lleave">Give up my seat</button>` : ''}
        ${iAmHost ? `<button class="primary" id="lstart" ${open ? 'disabled' : ''}>${open ? `Waiting for ${open} player${open > 1 ? 's' : ''}…` : 'Start game'}</button>` : `<span class="muted">The host starts the game when everyone is here.</span>`}
      </div>
    </div></div>`);
    this.root.appendChild(el);
    this.renderConn(this.net?.state ?? 'offline');
    const inp = $('#lchat', el) as HTMLInputElement;
    inp.value = keep;
    const box = el.querySelector('.chat-box');
    if (box) box.scrollTop = box.scrollHeight;
    const sendIt = () => {
      const t = inp.value.trim();
      if (!t) return;
      inp.value = '';
      void this.net?.request({ t: 'chat', code: v.code, text: t }).catch(() => {});
    };
    $('#lsend', el).addEventListener('click', sendIt);
    inp.addEventListener('keydown', (e) => e.key === 'Enter' && sendIt());
    $('#lback', el).addEventListener('click', () => {
      this.online = null;
      this.showStart();
    });
    document.getElementById('lleave')?.addEventListener('click', () => {
      void this.net?.request({ t: 'leaveRoom', code: v.code }).catch(() => {});
      this.online = null;
      this.showStart();
    });
    document.getElementById('lstart')?.addEventListener('click', () => {
      void this.net?.request({ t: 'start', code: v.code }).catch((e: Error) => alert(e.message));
    });
  }

  private openCosts() {
    const row = (label: string, c: Partial<ResourceCounts>, note: string) =>
      `<div class="cost-row"><b>${label}</b><span>${RESOURCES.filter((r) => c[r])
        .map((r) => Array.from({ length: c[r]! }, () => resourceIconSvg(r, 24)).join(''))
        .join('')}</span><span class="muted small">${note}</span></div>`;
    const m = this.openModal(`<h3>Building costs</h3>
      ${row('Road', COSTS.road, '0 VP · Longest Road (5+) = 2 VP')}
      ${row('Settlement', COSTS.settlement, '1 VP')}
      ${row('City', COSTS.city, '2 VP · doubles production')}
      ${row('Development card', COSTS.dev, 'Knight, VP, or progress card')}
      <p class="muted small">Roll 7: players with 8+ cards discard half; move the robber and steal. One development card per turn, never one bought this turn. Largest Army = 3+ knights (2 VP).</p>
      <div class="modal-actions"><button class="primary" id="ok">Close</button></div>`, true);
    $('#ok', m).addEventListener('click', () => this.closeModal());
  }

  private snapshot(name: string): SaveGame {
    return {
      format: 'hex-isles-save',
      version: __GAME_VERSION__,
      savedAt: new Date().toISOString(),
      name,
      setup: this.setup,
      board: this.board,
      state: { ...this.state, events: [] },
    };
  }

  private defaultSaveName(): string {
    const st = this.state;
    return `${this.board.scenarioName} – turn ${st.turn} – ${new Date().toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}`;
  }

  /** Save dialog: to a file on the PC, or to a named slot in this browser. */
  private openSave() {
    if (this.state.phase === 'gameOver') {
      this.toast('The game is over, so there is nothing to save.');
      return;
    }
    const slots = readSlots();
    const m = this.openModal(`<h3>Save game</h3>
      <label class="label" for="sname">Name</label>
      <input id="sname" class="wide-input" maxlength="80" value="${esc(this.defaultSaveName())}">
      <div class="save-opts">
        <div class="save-opt"><b>Save to a file on your PC</b><span class="muted small">Downloads a .hexsave file. Keep it in your game folder; it survives clearing the browser and can be opened on another PC.</span><button class="primary" id="tofile">Save file</button></div>
        <div class="save-opt"><b>Save in this browser</b><span class="muted small">Quick slot (up to ${MAX_SLOTS}). Stays in Chrome on this PC.</span><button id="toslot">Save to slot</button></div>
      </div>
      ${slots.length ? `<div class="label">Saved slots</div><div class="slots">${slots.map((sl, i) => `<div class="slot"><span>${esc(sl.name ?? 'Save')}</span><button class="small-btn" data-over="${i}">Overwrite</button></div>`).join('')}</div>` : ''}
      <p class="muted small">The game also autosaves after every move; "Resume last game" on the start screen picks that up.</p>
      <div class="modal-actions"><button class="ghost" id="close">Close</button></div>`, true);
    const nameIn = $('#sname', m) as HTMLInputElement;
    const name = () => nameIn.value.trim() || this.defaultSaveName();
    $('#close', m).addEventListener('click', () => this.closeModal());
    $('#tofile', m).addEventListener('click', () => {
      const data = JSON.stringify(this.snapshot(name()));
      const blob = new Blob([data], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      const d = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
      a.download = `HexIsles_${this.board.scenarioName.replace(/\W+/g, '-')}_turn${this.state.turn}_${stamp}.hexsave`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
      }, 1000);
      this.closeModal();
      this.toast('Game saved to a file (check your Downloads folder).', 'gold');
    });
    const toSlot = (index: number | null) => {
      const list = readSlots();
      const snap = this.snapshot(name());
      if (index === null) list.unshift(snap);
      else list[index] = snap;
      while (list.length > MAX_SLOTS) list.pop();
      safeSet(SLOTS_KEY, JSON.stringify(list));
      if (safeGet(SLOTS_KEY) === null) {
        this.toast('This browser blocked saving. Use "Save file" instead.', 'warn');
        return;
      }
      this.closeModal();
      this.toast('Game saved in this browser.', 'gold');
    };
    $('#toslot', m).addEventListener('click', () => toSlot(null));
    m.querySelectorAll<HTMLElement>('[data-over]').forEach((b) => b.addEventListener('click', () => toSlot(Number(b.dataset.over))));
  }

  private loadSave(sg: SaveGame) {
    if (!sg || !sg.state || !sg.setup || !Array.isArray(sg.state.players)) throw new Error('Not a Hex Isles save');
    if (sg.setup.campaignStage) this.freeSetup = this.setup;
    this.setup = { ...this.setup, ...sg.setup };
    this.closeModal();
    this.startGame(sg.state, sg.board);
    this.toast(`Loaded: ${sg.name ?? 'saved game'}`, 'gold');
  }

  /** Load dialog on the start screen: open a save file or pick a browser slot. */
  private openLoad() {
    const slots = readSlots();
    const m = this.openModal(`<h3>Load game</h3>
      <div class="save-opts">
        <div class="save-opt"><b>Open a save file</b><span class="muted small">A .hexsave file you saved earlier.</span>
          <label class="primary file-btn">Choose file…<input type="file" id="file" accept=".hexsave,.json,application/json" hidden></label></div>
      </div>
      <div class="label">Saved in this browser</div>
      <div class="slots">${
        slots.length
          ? slots
              .map((sl, i) => `<div class="slot"><span>${esc(sl.name ?? 'Save')}<br><span class="muted tiny">${sl.version ?? ''}</span></span><span class="slot-btns"><button class="small-btn primary" data-load="${i}">Load</button><button class="small-btn" data-del="${i}">Delete</button></span></div>`)
              .join('')
          : '<div class="muted small">No saves yet. Use the Save button during a game.</div>'
      }</div>
      <div class="load-err no" id="lerr"></div>
      <div class="modal-actions"><button class="ghost" id="close">Close</button></div>`, true);
    $('#close', m).addEventListener('click', () => this.closeModal());
    ($('#file', m) as HTMLInputElement).addEventListener('change', async (e) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (!f) return;
      try {
        this.loadSave(JSON.parse(await f.text()) as SaveGame);
      } catch {
        $('#lerr', m).textContent = "That file isn't a Hex Isles save.";
      }
    });
    m.querySelectorAll<HTMLElement>('[data-load]').forEach((b) =>
      b.addEventListener('click', () => {
        try {
          this.loadSave(slots[Number(b.dataset.load)]);
        } catch {
          $('#lerr', m).textContent = 'That save could not be loaded.';
        }
      }),
    );
    m.querySelectorAll<HTMLElement>('[data-del]').forEach((b) =>
      b.addEventListener('click', () => {
        const list = readSlots();
        list.splice(Number(b.dataset.del), 1);
        safeSet(SLOTS_KEY, JSON.stringify(list));
        this.closeModal();
        this.openLoad();
      }),
    );
  }

  private openMenu() {
    if (this.online) {
      this.openOnlineMenu();
      return;
    }
    const m = this.openModal(`<h3>Menu</h3>
      <div class="menu-list">
        <div class="row">Speed: ${speedSlider('menuspeed', this.setup.speed)}</div>
        <button id="msave">Save game…</button>
        <button id="new">Quit to start screen (game is saved)</button>
        <button id="restart">Restart this map</button>
      </div>
      <div class="modal-actions"><button class="primary" id="ok">Back to game</button></div>`, true);
    const ms = $('#menuspeed', m) as HTMLInputElement;
    ms.addEventListener('input', () => this.setSpeed(Number(ms.value)));
    $('#msave', m).addEventListener('click', () => {
      this.closeModal();
      this.openSave();
    });
    $('#new', m).addEventListener('click', () => {
      this.closeModal();
      this.showStart();
    });
    $('#restart', m).addEventListener('click', () => {
      this.closeModal();
      this.stopAI();
      this.startGame(null);
    });
    $('#ok', m).addEventListener('click', () => this.closeModal());
  }

  /** Exit button: back to the start screen (asks first while the game is still going). */
  private exitGame() {
    const over = this.state.phase === 'gameOver';
    if (!over) {
      const msg = this.online
        ? 'Leave this table? The online game goes on; open it again from My online games.'
        : 'Leave this game? It is saved: press Resume last game on the start screen to continue later.';
      if (!confirm(msg)) return;
      this.save(); // make sure the latest position is saved (offline; online the server keeps it)
    }
    this.closeModal();
    this.stopAI();
    this.online = null;
    this.setup.seed = randomSeed();
    this.showStart();
  }

  private openOnlineMenu() {
    const v = this.online!.view;
    const meSeat = v?.seats[v.you ?? -1];
    const iAmHost = !!meSeat?.host;
    const others = (v?.seats ?? []).map((x, i) => ({ x, i })).filter(({ x, i }) => x.kind === 'human' && i !== v?.you);
    const m = this.openModal(`<h3>Menu · online game ${esc(this.online!.code)}</h3>
      <div class="menu-list">
        <div class="row">Animation speed: ${speedSlider('menuspeed', this.setup.speed)}</div>
        <button id="auto">${meSeat?.autoplay ? 'Take over again (stop the computer playing for me)' : 'Let the computer play for me while I am away'}</button>
        ${iAmHost ? others.map(({ x, i }) => `<button data-bot="${i}">Hand ${esc(x.name)}'s seat to the computer for the rest of the game</button>`).join('') : ''}
        <button id="new">Back to the start screen (the game goes on; open it again from My online games)</button>
      </div>
      <div class="modal-actions"><button class="primary" id="ok">Back to game</button></div>`, true);
    const ms = $('#menuspeed', m) as HTMLInputElement;
    ms.addEventListener('input', () => this.setSpeed(Number(ms.value)));
    const code = this.online!.code;
    $('#auto', m).addEventListener('click', () => {
      void this.net?.request({ t: 'autoplay', code, on: !meSeat?.autoplay }).catch((e: Error) => this.toast(e.message, 'warn'));
      this.closeModal();
    });
    m.querySelectorAll<HTMLElement>('[data-bot]').forEach((b) =>
      b.addEventListener('click', () => {
        if (!confirm('The computer will play this seat until the end of the game. Continue?')) return;
        void this.net?.request({ t: 'replaceWithBot', code, seat: Number(b.dataset.bot) }).catch((e: Error) => this.toast(e.message, 'warn'));
        this.closeModal();
      }),
    );
    $('#new', m).addEventListener('click', () => {
      this.closeModal();
      this.online = null;
      this.showStart();
    });
    $('#ok', m).addEventListener('click', () => this.closeModal());
  }

  // ---------------------------------------------------------------------------------------------
  // Campaign
  // ---------------------------------------------------------------------------------------------
  private showCampaign() {
    this.stopAI();
    const prog = (this.career.campaign ??= newProgress());
    const done = !!prog.completedAt;
    this.root.innerHTML = '';
    const el = h(`<div class="start"><div class="start-card campaign">
      <h1>🏆 Campaign</h1>
      <p>Twelve stages, from a small island against two easy settlers to Claude's Archipelago against three hard rivals. The maps grow and the computer players get stronger. Every attempt draws new opponents at random. Win a stage to unlock the next.</p>
      ${done ? `<p class="gold-note">You conquered the whole campaign on ${new Date(prog.completedAt!).toLocaleDateString()}! Replay any stage.</p>` : ''}
      <div class="stage-list">${STAGES.map((st) => {
        const r = prog.results[st.n];
        const locked = st.n > prog.unlocked;
        const won = (r?.wins ?? 0) > 0;
        const sc = getScenario(st.scenarioId);
        return `<div class="stage ${locked ? 'locked' : ''} ${won ? 'won' : ''} ${st.n === prog.unlocked && !won ? 'next' : ''}">
          <div class="stage-n">${won ? '✓' : locked ? '🔒' : st.n}</div>
          <div class="stage-info"><b>${st.n}. ${esc(st.title)}</b> <span class="muted small">${esc(sc.name)} · ${st.levels.length} computer players · first to ${st.vp ?? sc.vpToWin}</span>
            <div class="small">${esc(st.blurb)}</div>
            <div class="muted tiny">Difficulty ${'★'.repeat(stars(st))}${'☆'.repeat(5 - stars(st))}${r ? ` · ${r.wins} win${r.wins === 1 ? '' : 's'} in ${r.attempts} attempt${r.attempts === 1 ? '' : 's'}${r.bestRounds ? ` · fastest win ${r.bestRounds} rounds` : ''}` : ''}</div></div>
          <button class="${st.n === prog.unlocked && !won ? 'primary' : 'ghost'}" data-stage="${st.n}" ${locked ? 'disabled' : ''}>${won ? 'Play again' : 'Play'}</button>
        </div>`;
      }).join('')}</div>
      <div class="start-actions"><button class="ghost" id="cback">Back</button><button class="ghost" id="creset">Reset campaign</button></div>
    </div></div>`);
    this.root.appendChild(el);
    el.querySelectorAll<HTMLElement>('[data-stage]').forEach((b) => b.addEventListener('click', () => this.introStage(STAGES[Number(b.dataset.stage) - 1])));
    $('#cback', el).addEventListener('click', () => this.showStart());
    $('#creset', el).addEventListener('click', () => {
      if (!confirm('Start the campaign again from stage 1? Your wins so far will be forgotten.')) return;
      this.career.campaign = newProgress();
      void this.persistCareer();
      this.showCampaign();
    });
  }

  /** Draw this attempt's opponents and introduce them. */
  private introStage(stage: CampaignStage) {
    const base = this.freeSetup ?? this.setup;
    const opp = drawOpponents(stage, base.avatar);
    const sc = getScenario(stage.scenarioId);
    const tierName = (t: SkillTier) => (t === 'aggressive' ? 'Aggressive' : t === 'basic' ? 'Basic' : 'Medium');
    const m = this.openModal(`<h3>Stage ${stage.n}: ${esc(stage.title)}</h3>
      <p>${esc(sc.name)} · first to ${stage.vp ?? sc.vpToWin} points. ${esc(stage.blurb)}</p>
      <div class="label">Your opponents this time</div>
      ${opp
        .map((o) => {
          const ch = getCharacter(o.characterId);
          return `<div class="resp">${avatarSvg(ch.id, 34)}<b>${esc(ch.name)}</b><span class="muted small">${cap(o.level)} · Expansion ${tierName(o.skills.expansion)} · Trading ${tierName(o.skills.trading)} · Building ${tierName(o.skills.building)}</span></div>`;
        })
        .join('')}
      <div class="modal-actions"><button class="ghost" id="cancel">Back</button><button class="primary" id="go">Set sail</button></div>`);
    $('#cancel', m).addEventListener('click', () => this.closeModal());
    $('#go', m).addEventListener('click', () => {
      this.closeModal();
      this.startStage(stage, opp);
    });
  }

  private startStage(stage: CampaignStage, opp: ReturnType<typeof drawOpponents>) {
    const base = this.freeSetup ?? this.setup;
    const sc = getScenario(stage.scenarioId);
    this.freeSetup = base;
    this.setup = {
      ...base,
      scenarioId: sc.id,
      mode: sc.defaultMode,
      seed: randomSeed(),
      harbors: sc.harborSlots ? 'official' : 'coast',
      desert: 'random',
      vpTarget: stage.vp ?? null,
      extended: false,
      opponents: opp.map((o) => ({ level: o.level, skills: { ...o.skills }, character: o.characterId })),
      campaignStage: stage.n,
    };
    this.campaignUnlocked = false;
    this.startGame(null);
    this.toast(`Campaign stage ${stage.n}: ${stage.title}`, 'gold');
  }

  private campaignOverHtml(): string {
    const n = this.setup.campaignStage;
    if (!n || this.online) return '';
    const won = this.state.winner === this.human;
    if (!won) return `<p class="small">Campaign stage ${n}: not this time. Try again with new opponents.</p>`;
    if (n === STAGES.length) return `<p class="gold-note">🏆 You won the final stage: the whole campaign is yours!</p>`;
    return `<p class="gold-note">Campaign stage ${n} won!${this.campaignUnlocked ? ` Stage ${n + 1}, <b>${esc(STAGES[n].title)}</b>, is unlocked.` : ''}</p>`;
  }

  private markExit() {
    document.getElementById('exitbtn')?.classList.toggle('done', this.state.phase === 'gameOver');
  }

  private showGameOver() {
    this.markExit();
    const st = this.state;
    const w = st.players[st.winner!];
    const rows = [...st.players]
      .sort((a, b) => totalVP(st, b.id) - totalVP(st, a.id))
      .map(
        (p) => `<div class="final">${this.avatarOf(p.id, 40, p.id === st.winner ? 'happy' : 'grumpy')}<b>${esc(p.name)}</b><span>${totalVP(st, p.id)} VP</span><span class="muted small">${
          hiddenVP(st, p.id) ? `${hiddenVP(st, p.id)} hidden VP card(s)` : ''
        }</span></div>`,
      )
      .join('');
    const m = this.openModal(`<h3>${w.id === this.human ? 'Victory! 🎉' : `${esc(w.name)} wins`}</h3>
      <p class="muted">Game finished on turn ${st.turn} (${Math.ceil(st.turn / st.players.length)} rounds).</p>${rows}
      <p class="small">Your record: <b>${this.career.gamesWon}</b> won of <b>${this.career.gamesFinished}</b> played · current streak ${this.career.currentStreak}</p>
      ${this.campaignOverHtml()}
      <div class="modal-actions"><button class="ghost" id="view">View board</button><button class="ghost" id="gstats">Statistics</button>${
        this.setup.campaignStage && !this.online
          ? `<button class="ghost" id="ctry">${st.winner === this.human ? 'Play stage again' : 'Try again'}</button>${
              st.winner === this.human && this.setup.campaignStage < STAGES.length ? `<button class="primary" id="cnext">Next stage →</button>` : `<button class="primary" id="cmap">Campaign</button>`
            }`
          : `<button class="primary" id="again">New game</button>`
      }</div>`);
    document.getElementById('ctry')?.addEventListener('click', () => {
      this.closeModal();
      this.introStage(STAGES[this.setup.campaignStage! - 1]);
    });
    document.getElementById('cnext')?.addEventListener('click', () => {
      this.closeModal();
      this.introStage(STAGES[this.setup.campaignStage!]);
    });
    document.getElementById('cmap')?.addEventListener('click', () => {
      this.closeModal();
      this.showCampaign();
    });
    $('#gstats', m).addEventListener('click', () => this.openStats('game'));
    document.getElementById('again')?.addEventListener('click', () => {
      this.closeModal();
      this.online = null;
      this.setup.seed = randomSeed();
      this.showStart();
    });
    $('#view', m).addEventListener('click', () => this.closeModal());
  }

  private onKey(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (document.querySelector('.game') && !this.modalOpen) this.openSave();
      return;
    }
    if (!this.state || this.modalOpen || (e.target as HTMLElement).tagName === 'INPUT') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      this.undoMove();
      return;
    }
    const st = this.state;
    const k = e.key.toLowerCase();
    if (k === 'p') return this.togglePause();
    if (st.current !== this.human || this.busy) return;
    if (k === 'r' && st.phase === 'roll') this.dispatch({ type: 'roll' });
    else if (k === 'e' && st.phase === 'main') {
      this.mode = 'none';
      this.dispatch({ type: 'endTurn' });
    } else if (k === 't' && st.phase === 'main') this.openTrade();
    else if (k === 'escape' && this.mode !== 'none') {
      this.mode = 'none';
      this.moveFrom = null;
      this.render();
      this.renderHighlights();
    }
  }
}

/** Limit each count in `c` to what `max` holds. */
function clampTo(c: Partial<ResourceCounts>, max: ResourceCounts): Partial<ResourceCounts> {
  const out: Partial<ResourceCounts> = {};
  for (const r of RESOURCES) if (c[r]) out[r] = Math.min(c[r]!, max[r]);
  return out;
}

function cap(s: string) {
  return s[0].toUpperCase() + s.slice(1);
}
