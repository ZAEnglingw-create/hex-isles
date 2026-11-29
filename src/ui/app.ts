// Main application: start screen, game loop (human + computer players), panels and dialogs.
import { botAcceptsTrade, botDiscard, botMove, newMemory, type BotMemory } from '../ai/bot';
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
  playableDevCards,
  publicVP,
  totalVP,
  tradeRatios,
} from '../engine/rules';
import { randomSeed } from '../engine/rng';
import {
  COSTS,
  RESOURCES,
  totalCards,
  type Action,
  type AILevel,
  type Board,
  type DevCardType,
  type GameEvent,
  type GameState,
  type Personality,
  type PlayerConfig,
  type Resource,
  type ResourceCounts,
} from '../engine/types';
import { generateMap, type BalanceReport, type NumberMode } from '../scenarios/generator';
import { SCENARIOS, getScenario } from '../scenarios/scenarios';
import { DEV_HELP, DEV_LABEL, devIcon, RESOURCE_COLORS, RESOURCE_LABEL, resourceIconSvg } from './art';
import { BoardView } from './boardView';

const PLAYER_COLORS = [
  { name: 'Crimson', value: '#d63c3c' },
  { name: 'Royal Blue', value: '#2f6fd6' },
  { name: 'Amber', value: '#f0932b' },
  { name: 'Ivory', value: '#f4f1e8' },
  { name: 'Violet', value: '#8e5cd6' },
  { name: 'Teal', value: '#1fa39a' },
];
const BOT_NAMES = ['Ada', 'Bjorn', 'Cleo', 'Dorian', 'Esme', 'Felix'];
const SPEEDS = { slow: 1000, normal: 600, fast: 260 } as const;
type Speed = keyof typeof SPEEDS;

interface Setup {
  scenarioId: string;
  mode: NumberMode;
  seed: number;
  name: string;
  color: string;
  opponents: { level: AILevel; personality: Personality }[];
  speed: Speed;
}

interface SaveGame {
  setup: Setup;
  state: GameState;
}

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
  private mode: 'none' | 'road' | 'settlement' | 'city' = 'none';
  private aiTimer: number | null = null;
  private busy = false; // waiting for a dialog answer
  private modalOpen = false;
  private lastLogLen = 0;
  private gameGen = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    this.loadSetup();
    this.showStart();
    window.addEventListener('keydown', (e) => this.onKey(e));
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
      opponents: [
        { level: 'medium', personality: 'builder' },
        { level: 'medium', personality: 'explorer' },
      ],
      speed: 'normal',
    };
    try {
      this.setup = saved ? { ...defaults, ...JSON.parse(saved), seed: randomSeed() } : defaults;
    } catch {
      this.setup = defaults;
    }
  }

  private showStart() {
    this.stopAI();
    this.gameGen++;
    const s = this.setup;
    const save = safeGet(SAVE_KEY);
    this.root.innerHTML = '';
    const el = h(`<div class="start">
      <div class="start-card">
        <div class="brand"><svg viewBox="-1.1 -1.1 2.2 2.2" width="54" height="54"><polygon points="0,-1 0.87,-0.5 0.87,0.5 0,1 -0.87,0.5 -0.87,-0.5" fill="#f3d36b" stroke="#7a5a32" stroke-width="0.08"/><polygon points="0,-0.55 0.48,-0.27 0.48,0.27 0,0.55 -0.48,0.27 -0.48,-0.27" fill="#3f7d3a"/></svg>
          <div><h1>Hex Isles</h1><p>Settle the islands. Trade, build and outwit the computer players.</p></div></div>
        <div class="start-grid">
          <section>
            <h2>Scenario</h2>
            <div class="scenarios">${SCENARIOS.map(
              (sc) => `<label class="scenario ${sc.id === s.scenarioId ? 'sel' : ''}"><input type="radio" name="scn" value="${sc.id}" ${sc.id === s.scenarioId ? 'checked' : ''}>
                <b>${esc(sc.name)}</b> <span class="muted">${sc.minPlayers === sc.maxPlayers ? sc.minPlayers : `${sc.minPlayers}–${sc.maxPlayers}`} players · ${sc.vpToWin} VP</span><br><span class="muted small">${esc(sc.description)}</span></label>`,
            ).join('')}
              <div class="scenario disabled"><b>Seafarers scenarios</b> <span class="muted">coming in the next build</span></div>
            </div>
            <h2>Number placement</h2>
            <div class="seg" id="mode">
              <button data-v="spiral">Official spiral</button><button data-v="random">Random</button><button data-v="balanced">Balanced (calculated)</button>
            </div>
          </section>
          <section>
            <h2>You</h2>
            <div class="row"><input id="pname" maxlength="14" value="${esc(s.name)}"><div class="colors">${PLAYER_COLORS.map(
              (c) => `<button class="swatch ${c.value === s.color ? 'sel' : ''}" data-c="${c.value}" title="${c.name}" style="background:${c.value}"></button>`,
            ).join('')}</div></div>
            <h2>Computer opponents</h2>
            <div class="seg" id="oppcount"><button data-v="1">1</button><button data-v="2">2</button><button data-v="3">3</button></div>
            <div id="opps"></div>
            <h2>Game speed</h2>
            <div class="seg" id="speed"><button data-v="slow">Relaxed</button><button data-v="normal">Normal</button><button data-v="fast">Fast</button></div>
          </section>
          <section class="preview-col">
            <h2>Map preview</h2>
            <div class="preview" id="preview"></div>
            <div class="stats" id="stats"></div>
            <button class="ghost" id="reroll">New map</button>
          </section>
        </div>
        <div class="start-actions">
          ${save ? `<button class="ghost" id="resume">Resume saved game</button>` : ''}
          <button class="primary" id="go">Start game</button>
        </div>
      </div>
    </div>`);
    this.root.appendChild(el);

    const refreshSeg = (id: string, v: string) => el.querySelectorAll(`#${id} button`).forEach((b) => b.classList.toggle('sel', (b as HTMLElement).dataset.v === v));
    const renderOpps = () => {
      const sc = getScenario(s.scenarioId);
      const max = sc.maxPlayers - 1;
      const min = Math.max(1, sc.minPlayers - 1);
      while (s.opponents.length > max) s.opponents.pop();
      while (s.opponents.length < min) s.opponents.push({ level: 'medium', personality: 'balanced' });
      refreshSeg('oppcount', String(s.opponents.length));
      el.querySelectorAll('#oppcount button').forEach((b) => {
        const n = Number((b as HTMLElement).dataset.v);
        (b as HTMLButtonElement).disabled = n > max || n < min;
      });
      $('#opps', el).innerHTML = s.opponents
        .map(
          (o, i) => `<div class="opp"><span class="dot" style="background:${this.botColor(i)}"></span><b>${BOT_NAMES[i]}</b>
          <select data-i="${i}" data-k="level">${(['easy', 'medium', 'hard'] as AILevel[]).map((l) => `<option ${o.level === l ? 'selected' : ''} value="${l}">${l[0].toUpperCase() + l.slice(1)}</option>`).join('')}</select>
          <select data-i="${i}" data-k="personality">${(['balanced', 'builder', 'explorer', 'merchant'] as Personality[]).map((p) => `<option ${o.personality === p ? 'selected' : ''} value="${p}">${p[0].toUpperCase() + p.slice(1)}</option>`).join('')}</select></div>`,
        )
        .join('');
    };
    const renderPreview = () => {
      const sc = getScenario(s.scenarioId);
      const { board, report } = generateMap(sc, s.seed, s.mode);
      this.board = board;
      this.report = report;
      const pv = new BoardView($('#preview', el), board);
      pv.setColors([]);
      const res = report.resourcePips;
      $('#stats', el).innerHTML = `<div>Fairness score <b>${report.score.toFixed(1)}</b> <span class="muted">(lower is fairer)</span></div>
        <div>Best spot <b>${report.bestSpot}</b> pips · top-8 spread <b>${report.topSpotSpread}</b></div>
        <div class="muted small">Pips per resource: ${Object.entries(res)
          .map(([t, p]) => `${t} ${p}`)
          .join(' · ')}</div>`;
    };
    refreshSeg('mode', s.mode);
    refreshSeg('speed', s.speed);
    renderOpps();
    renderPreview();

    el.querySelectorAll<HTMLInputElement>('input[name=scn]').forEach((inp) =>
      inp.addEventListener('change', () => {
        s.scenarioId = inp.value;
        s.mode = getScenario(inp.value).defaultMode;
        el.querySelectorAll('.scenario').forEach((x) => x.classList.toggle('sel', x.contains(inp)));
        refreshSeg('mode', s.mode);
        renderOpps();
        renderPreview();
      }),
    );
    el.querySelectorAll('#mode button').forEach((b) =>
      b.addEventListener('click', () => {
        s.mode = (b as HTMLElement).dataset.v as NumberMode;
        refreshSeg('mode', s.mode);
        renderPreview();
      }),
    );
    el.querySelectorAll('#speed button').forEach((b) =>
      b.addEventListener('click', () => {
        s.speed = (b as HTMLElement).dataset.v as Speed;
        refreshSeg('speed', s.speed);
      }),
    );
    el.querySelectorAll('#oppcount button').forEach((b) =>
      b.addEventListener('click', () => {
        const n = Number((b as HTMLElement).dataset.v);
        while (s.opponents.length < n) s.opponents.push({ level: 'medium', personality: (['balanced', 'merchant', 'explorer'] as Personality[])[s.opponents.length % 3] });
        while (s.opponents.length > n) s.opponents.pop();
        renderOpps();
      }),
    );
    $('#opps', el).addEventListener('change', (e) => {
      const t = e.target as HTMLSelectElement;
      const o = s.opponents[Number(t.dataset.i)];
      if (t.dataset.k === 'level') o.level = t.value as AILevel;
      else o.personality = t.value as Personality;
    });
    el.querySelectorAll('.swatch').forEach((b) =>
      b.addEventListener('click', () => {
        s.color = (b as HTMLElement).dataset.c!;
        el.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('sel', x === b));
        renderOpps();
      }),
    );
    $('#reroll', el).addEventListener('click', () => {
      s.seed = randomSeed();
      renderPreview();
    });
    $('#go', el).addEventListener('click', () => {
      s.name = ($('#pname', el) as HTMLInputElement).value.trim() || 'You';
      safeSet(SETUP_KEY, JSON.stringify({ ...s, seed: undefined }));
      this.startGame(null);
    });
    $('#resume', el)?.addEventListener('click', () => {
      try {
        const sg = JSON.parse(save!) as SaveGame;
        this.setup = sg.setup;
        this.startGame(sg.state);
      } catch {
        safeSet(SAVE_KEY, null);
        this.showStart();
      }
    });
  }

  private botColor(i: number): string {
    return PLAYER_COLORS.filter((c) => c.value !== this.setup.color)[i].value;
  }

  // ---------------------------------------------------------------------------------------------
  // Game screen
  // ---------------------------------------------------------------------------------------------
  private startGame(saved: GameState | null) {
    const s = this.setup;
    const sc = getScenario(s.scenarioId);
    const gen = generateMap(sc, s.seed, s.mode);
    this.board = gen.board;
    this.report = gen.report;
    const configs: PlayerConfig[] = [
      { name: s.name, color: s.color, isAI: false },
      ...s.opponents.map((o, i) => ({ name: BOT_NAMES[i], color: this.botColor(i), isAI: true, level: o.level, personality: o.personality })),
    ];
    this.human = 0;
    this.gameGen++;
    this.state = saved ?? createGame(this.board, configs, { seed: s.seed ^ 0x5bd1e995 });
    this.mems = configs.map((_, i) => newMemory(s.seed + i * 7919));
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
        <div class="title"><b>Hex Isles</b> <span class="muted">· ${esc(this.board.scenarioName)} · first to ${this.state.vpToWin} VP</span></div>
        <div class="status" id="status"></div>
        <div class="top-actions"><button class="ghost small-btn" id="costs">Building costs</button><button class="ghost small-btn" id="menu">Menu</button></div>
      </header>
      <main class="main">
        <div class="board-wrap" id="boardwrap"><div class="board" id="board"></div><div class="toasts" id="toasts"></div>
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
    this.view.setColors(this.state.players.map((p) => p.color));
    $('#menu').addEventListener('click', () => this.openMenu());
    $('#costs').addEventListener('click', () => this.openCosts());
    this.renderDice(null);
  }

  private stopAI() {
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
  }

  private save() {
    if (this.state.phase === 'gameOver') safeSet(SAVE_KEY, null);
    else safeSet(SAVE_KEY, JSON.stringify({ setup: this.setup, state: { ...this.state, events: [] } } satisfies SaveGame));
  }

  /** Apply an action, play its animations and continue the game loop. */
  private dispatch(action: Action, actor?: number): boolean {
    try {
      this.state = applyAction(this.board, this.state, action, actor);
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
    return SPEEDS[this.setup.speed];
  }

  private advance() {
    this.stopAI();
    this.mode = this.mode === 'none' ? 'none' : this.mode;
    this.render();
    const st = this.state;
    if (st.phase === 'gameOver') {
      this.showGameOver();
      return;
    }
    if (this.busy) return;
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
    if (st.players[st.current].isAI) {
      const pause = st.phase === 'roll' ? this.delay() * 1.2 : this.delay();
      this.aiTimer = window.setTimeout(() => this.aiStep(), pause);
      return;
    }
    // human turn
    if (st.phase === 'steal') this.openSteal();
    if (st.phase !== 'main') this.mode = 'none';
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
    let taker: number | undefined;
    for (const o of mv.to) {
      if (o === this.human) {
        const me = this.state.players[this.human];
        const can = RESOURCES.every((r) => me.resources[r] >= (mv.get[r] ?? 0));
        if (!can) continue;
        const ok = await this.askOffer(pid, mv.give, mv.get);
        if (ok) {
          taker = o;
          break;
        }
      } else if (botAcceptsTrade(this.board, this.state, o, pid, mv.get, mv.give, this.mems[o])) {
        taker = o;
        break;
      }
    }
    this.busy = false;
    if (taker !== undefined) {
      this.dispatch({ type: 'playerTrade', partner: taker, give: mv.give, get: mv.get });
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
        text = mine ? 'Place a road next to your new settlement.' : `${cur.name} is placing a road…`;
        break;
      case 'roll':
        text = mine ? 'Your turn: roll the dice (or play a Knight first).' : `${cur.name} is about to roll…`;
        break;
      case 'discard':
        text = st.pendingDiscards[this.human] !== undefined ? `A 7! Discard ${st.pendingDiscards[this.human]} cards.` : 'Players are discarding…';
        break;
      case 'robber':
        text = mine ? 'Move the robber: click a highlighted hex.' : `${cur.name} is moving the robber…`;
        break;
      case 'steal':
        text = mine ? 'Choose a player to steal from.' : `${cur.name} is stealing…`;
        break;
      case 'roadBuilding':
        text = mine ? `Road Building: place ${st.roadBuildingLeft} free road${st.roadBuildingLeft > 1 ? 's' : ''}.` : `${cur.name} is building roads…`;
        break;
      case 'main':
        text = mine
          ? this.mode === 'road'
            ? 'Click a highlighted edge to build a road. (Esc to cancel)'
            : this.mode === 'settlement'
              ? 'Click a highlighted corner to build a settlement.'
              : this.mode === 'city'
                ? 'Click one of your settlements to upgrade it.'
                : 'Trade, build or play a card, then end your turn.'
          : `${cur.name} is taking their turn…`;
        break;
      case 'gameOver':
        text = `${st.players[st.winner!].name} wins!`;
        break;
    }
    const s = $('#status');
    s.innerHTML = `<span class="dot" style="background:${cur.color}"></span>${esc(text)}`;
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
        const role = p.isAI ? `${cap(p.level ?? 'medium')} · ${cap(p.personality ?? 'balanced')}` : 'You';
        const badges = [
          st.longestRoadOwner === p.id ? `<span class="badge">Longest Road</span>` : '',
          st.largestArmyOwner === p.id ? `<span class="badge">Largest Army</span>` : '',
        ].join('');
        return `<div class="pcard ${active ? 'active' : ''}" style="--pc:${p.color}" data-pid="${p.id}">
          <div class="pc-head"><span class="pc-color"></span><b>${esc(p.name)}</b><span class="muted small">${role}</span>${active && p.isAI ? '<span class="thinking">thinking</span>' : ''}</div>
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
        ${resourceIconSvg(r, 30)}<span class="rname">${RESOURCE_LABEL[r]}</span><span class="rcount">${me.resources[r]}</span></div>`,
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
    const a = $('#actions');
    a.innerHTML = `
      <button class="act roll" id="b-roll" ${myTurn && st.phase === 'roll' ? '' : 'disabled'}>Roll dice <kbd>R</kbd></button>
      <button class="act ${this.mode === 'road' ? 'on' : ''}" id="b-road" ${canRoad ? '' : 'disabled'}>Road ${cost(COSTS.road)}</button>
      <button class="act ${this.mode === 'settlement' ? 'on' : ''}" id="b-set" ${canSet ? '' : 'disabled'}>Settlement ${cost(COSTS.settlement)}</button>
      <button class="act ${this.mode === 'city' ? 'on' : ''}" id="b-city" ${canCity ? '' : 'disabled'}>City ${cost(COSTS.city)}</button>
      <button class="act" id="b-dev" ${canDev ? '' : 'disabled'}>Dev card ${cost(COSTS.dev)} <span class="muted tiny">(${st.devDeck.length})</span></button>
      <button class="act" id="b-trade" ${main && handSize(me) > 0 ? '' : 'disabled'}>Trade <kbd>T</kbd></button>
      ${st.phase === 'roadBuilding' && myTurn ? `<button class="act" id="b-endrb">Stop building</button>` : ''}
      <button class="act end" id="b-end" ${main ? '' : 'disabled'}>End turn <kbd>E</kbd></button>`;
    $('#b-roll').addEventListener('click', () => this.dispatch({ type: 'roll' }));
    $('#b-road').addEventListener('click', () => this.setMode('road'));
    $('#b-set').addEventListener('click', () => this.setMode('settlement'));
    $('#b-city').addEventListener('click', () => this.setMode('city'));
    $('#b-dev').addEventListener('click', () => this.dispatch({ type: 'buyDev' }));
    $('#b-trade').addEventListener('click', () => this.openTrade());
    $('#b-end').addEventListener('click', () => {
      this.mode = 'none';
      this.dispatch({ type: 'endTurn' });
    });
    document.getElementById('b-endrb')?.addEventListener('click', () => this.dispatch({ type: 'endRoadBuilding' }));
  }

  private setMode(m: 'road' | 'settlement' | 'city') {
    this.mode = this.mode === m ? 'none' : m;
    this.render();
    this.renderHighlights();
  }

  private renderHighlights() {
    const st = this.state;
    const v = this.view;
    v.clearHighlights();
    if (st.current !== this.human || this.busy) return;
    const color = st.players[this.human].color === '#f4f1e8' ? '#ffe680' : '#ffffff';
    switch (st.phase) {
      case 'setupSettlement':
        v.highlight('vertex', legalSetupSettlements(this.board, st), (id) => this.dispatch({ type: 'placeSettlement', vertex: id }), color);
        break;
      case 'setupRoad':
        v.highlight('edge', legalSetupRoads(this.board, st), (id) => this.dispatch({ type: 'placeRoad', edge: id }), color);
        break;
      case 'robber':
        v.highlight('hex', legalRobberHexes(this.board, st), (id) => this.dispatch({ type: 'moveRobber', hex: id }), '#ffdd55');
        break;
      case 'roadBuilding':
        v.highlight('edge', legalRoads(this.board, st, this.human), (id) => this.dispatch({ type: 'buildRoad', edge: id }), color);
        break;
      case 'main':
        if (this.mode === 'road')
          v.highlight('edge', legalRoads(this.board, st, this.human), (id) => {
            this.mode = canAfford(this.state.players[this.human], COSTS.road) ? 'road' : 'none';
            this.dispatch({ type: 'buildRoad', edge: id });
          }, color);
        else if (this.mode === 'settlement')
          v.highlight('vertex', legalSettlements(this.board, st, this.human), (id) => {
            this.mode = 'none';
            this.dispatch({ type: 'buildSettlement', vertex: id });
          }, color);
        else if (this.mode === 'city')
          v.highlight('vertex', legalCities(st, this.human), (id) => {
            this.mode = 'none';
            this.dispatch({ type: 'buildCity', vertex: id });
          }, color);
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
      .replace(/^You (\w+?)s\b/, (_, v: string) => `You ${v.endsWith('ie') ? v.slice(0, -2) + 'y' : v}`)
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
      switch (ev.type) {
        case 'roll':
          this.animateDice(ev.dice);
          break;
        case 'produce':
          this.view.flashHex(ev.hex);
          for (let i = 0; i < Math.min(ev.amount, 3); i++) setTimeout(() => this.flyResource(ev.resource, ev.hex, ev.player), 380 + i * 120);
          break;
        case 'steal':
          this.flyCardBetween(ev.victim, ev.thief, ev.thief === this.human || ev.victim === this.human ? ev.resource : null);
          if (ev.victim === this.human && ev.resource) this.toast(`${this.state.players[ev.thief].name} stole 1 ${RESOURCE_LABEL[ev.resource].toLowerCase()} from you.`, 'warn');
          if (ev.thief === this.human && ev.resource) this.toast(`You stole 1 ${RESOURCE_LABEL[ev.resource].toLowerCase()}.`);
          break;
        case 'award':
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

  private animateDice(d: [number, number]) {
    const box = $('#dice');
    box.classList.remove('idle');
    box.classList.remove('rolling');
    void box.offsetWidth;
    box.classList.add('rolling');
    let n = 0;
    const tick = () => {
      if (n++ < 6) {
        this.renderDice([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]);
        setTimeout(tick, 55);
      } else {
        this.renderDice(d);
        box.classList.remove('rolling');
        if (d[0] + d[1] === 7) this.toast('Seven! The robber strikes.', 'warn');
      }
    };
    tick();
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
      { duration: 750, easing: 'cubic-bezier(.5,.0,.3,1)' },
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
    const layer = $('#modal');
    layer.innerHTML = '';
    const m = h(`<div class="modal-backdrop"><div class="modal">${html}</div></div>`);
    layer.appendChild(m);
    this.modalOpen = true;
    if (dismissable) m.addEventListener('click', (e) => e.target === m && this.closeModal());
    return m.querySelector('.modal') as HTMLElement;
  }

  private closeModal() {
    $('#modal').innerHTML = '';
    this.modalOpen = false;
  }

  /** Resource picker with +/- steppers. */
  private picker(container: HTMLElement, opts: { max?: (r: Resource) => number; onChange?: (c: ResourceCounts) => void }): () => ResourceCounts {
    const counts: ResourceCounts = { brick: 0, lumber: 0, wool: 0, grain: 0, ore: 0 };
    container.innerHTML = RESOURCES.map(
      (r) => `<div class="pick" data-r="${r}" style="--rc:${RESOURCE_COLORS[r]}">${resourceIconSvg(r, 28)}<button class="minus">−</button><span class="n">0</span><button class="plus">+</button>${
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
        .map((p) => `<button class="choice" data-p="${p}" style="--pc:${st.players[p].color}"><span class="dot" style="background:${st.players[p].color}"></span>${esc(st.players[p].name)} <span class="muted">${handSize(st.players[p])} cards</span></button>`)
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
      <div class="trade-out" id="out"><span class="muted">Choose cards, then ask the other players or trade with the bank.</span></div>
      <div class="modal-actions"><button class="ghost" id="close">Close</button><button id="bank">Trade with bank</button><button class="primary" id="ask">Ask players</button></div>
      <div class="ratios muted small">Bank rates: ${RESOURCES.map((r) => `${resourceIconSvg(r, 14)} ${ratios[r]}:1`).join(' &nbsp; ')}</div>`, true);
    const out = $('#out', m);
    const give = this.picker($('#give', m), { max: (r) => me.resources[r], onChange: () => upd() });
    const get = this.picker($('#get', m), { max: () => 9, onChange: () => upd() });
    const bankBtn = $('#bank', m) as HTMLButtonElement;
    const askBtn = $('#ask', m) as HTMLButtonElement;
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
    };
    upd();
    $('#close', m).addEventListener('click', () => this.closeModal());
    bankBtn.addEventListener('click', () => {
      const plan = bankPlan();
      if (!plan) return;
      this.closeModal();
      for (const p of plan) {
        try {
          this.state = applyAction(this.board, this.state, { type: 'bankTrade', give: p.give, get: p.get, count: p.count });
        } catch (e) {
          this.toast((e as Error).message, 'warn');
          break;
        }
      }
      this.save();
      this.advance();
    });
    askBtn.addEventListener('click', () => {
      const g = { ...give() };
      const w = { ...get() };
      const rows = this.state.players
        .filter((p) => p.id !== this.human)
        .map((p) => {
          const has = RESOURCES.every((r) => p.resources[r] >= w[r]);
          const ok = has && botAcceptsTrade(this.board, this.state, p.id, this.human, w, g, this.mems[p.id]);
          return `<div class="resp"><span class="dot" style="background:${p.color}"></span><b>${esc(p.name)}</b> ${
            ok ? `<span class="yes">accepts</span><button class="small-btn primary" data-p="${p.id}">Trade with ${esc(p.name)}</button>` : `<span class="no">declines</span>`
          }</div>`;
        })
        .join('');
      out.innerHTML = rows;
      out.querySelectorAll<HTMLElement>('button[data-p]').forEach((b) =>
        b.addEventListener('click', () => {
          this.closeModal();
          this.dispatch({ type: 'playerTrade', partner: Number(b.dataset.p), give: g, get: w });
        }),
      );
    });
  }

  private askOffer(from: number, give: Partial<ResourceCounts>, get: Partial<ResourceCounts>): Promise<boolean> {
    return new Promise((resolve) => {
      const st = this.state;
      const p = st.players[from];
      const list = (c: Partial<ResourceCounts>) =>
        RESOURCES.filter((r) => c[r])
          .map((r) => `<span class="offer-res">${resourceIconSvg(r, 28)}×${c[r]}</span>`)
          .join('');
      const m = this.openModal(`<h3><span class="dot" style="background:${p.color}"></span>${esc(p.name)} offers a trade</h3>
        <div class="offer"><div><div class="label">You receive</div>${list(give)}</div><div class="arrow">⇄</div><div><div class="label">You give</div>${list(get)}</div></div>
        <div class="modal-actions"><button class="ghost" id="no">Decline</button><button class="primary" id="yes">Accept</button></div>`);
      $('#yes', m).addEventListener('click', () => {
        this.closeModal();
        resolve(true);
      });
      $('#no', m).addEventListener('click', () => {
        this.closeModal();
        resolve(false);
      });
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

  private openMenu() {
    const m = this.openModal(`<h3>Menu</h3>
      <div class="menu-list">
        <div class="row">Speed: <div class="seg" id="spd">${(Object.keys(SPEEDS) as Speed[]).map((s) => `<button data-v="${s}" class="${this.setup.speed === s ? 'sel' : ''}">${cap(s)}</button>`).join('')}</div></div>
        <button id="new">Quit to start screen (game is saved)</button>
        <button id="restart">Restart this map</button>
      </div>
      <div class="modal-actions"><button class="primary" id="ok">Back to game</button></div>`, true);
    m.querySelectorAll<HTMLElement>('#spd button').forEach((b) =>
      b.addEventListener('click', () => {
        this.setup.speed = b.dataset.v as Speed;
        m.querySelectorAll('#spd button').forEach((x) => x.classList.toggle('sel', x === b));
      }),
    );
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

  private showGameOver() {
    const st = this.state;
    const w = st.players[st.winner!];
    const rows = [...st.players]
      .sort((a, b) => totalVP(st, b.id) - totalVP(st, a.id))
      .map(
        (p) => `<div class="final"><span class="dot" style="background:${p.color}"></span><b>${esc(p.name)}</b><span>${totalVP(st, p.id)} VP</span><span class="muted small">${
          hiddenVP(st, p.id) ? `${hiddenVP(st, p.id)} hidden VP card(s)` : ''
        }</span></div>`,
      )
      .join('');
    const m = this.openModal(`<h3>${w.id === this.human ? 'Victory! 🎉' : `${esc(w.name)} wins`}</h3>
      <p class="muted">Game finished on turn ${st.turn} (${Math.ceil(st.turn / st.players.length)} rounds).</p>${rows}
      <div class="modal-actions"><button class="ghost" id="view">View board</button><button class="primary" id="again">New game</button></div>`);
    $('#again', m).addEventListener('click', () => {
      this.closeModal();
      this.setup.seed = randomSeed();
      this.showStart();
    });
    $('#view', m).addEventListener('click', () => this.closeModal());
  }

  private onKey(e: KeyboardEvent) {
    if (!this.state || this.modalOpen || (e.target as HTMLElement).tagName === 'INPUT') return;
    const st = this.state;
    if (st.current !== this.human || this.busy) return;
    const k = e.key.toLowerCase();
    if (k === 'r' && st.phase === 'roll') this.dispatch({ type: 'roll' });
    else if (k === 'e' && st.phase === 'main') {
      this.mode = 'none';
      this.dispatch({ type: 'endTurn' });
    } else if (k === 't' && st.phase === 'main') this.openTrade();
    else if (k === 'escape' && this.mode !== 'none') {
      this.mode = 'none';
      this.render();
      this.renderHighlights();
    }
  }
}

function cap(s: string) {
  return s[0].toUpperCase() + s.slice(1);
}
