// SVG board renderer. Static layers are drawn once; pieces are diffed by key so that new pieces
// animate in and nothing flickers or re-renders unnecessarily.
import type { Board, GameState } from '../engine/types';
import { RESOURCES } from '../engine/types';
import {
  cityShape,
  ensureGlobalDefs,
  harborBadge,
  hexPoints,
  numberToken,
  resourceIcon,
  RESOURCE_COLORS,
  roadShape,
  robberShape,
  pirateShape,
  shipShape,
  settlementShape,
  tileSvg,
} from './art';

const NS = 'http://www.w3.org/2000/svg';

export type HighlightKind = 'vertex' | 'edge' | 'hex';

/** How much larger the tiles start than a whole-board fit (open sea at the rim is cropped). */
const TILE_ZOOM = 1.15;

export class BoardView {
  svg: SVGSVGElement;
  private layers: Record<string, SVGGElement> = {};
  private pieces = new Map<string, SVGGElement>();
  private robber: SVGGElement | null = null;
  private shadedHex = -1;
  private shadedPirate = -1;
  private pirate: SVGGElement | null = null;
  private colors: string[] = [];
  private base = { x: 0, y: 0, w: 1, h: 1 };
  private view = { x: 0, y: 0, w: 1, h: 1 };
  /** Starting view: the board shown up to 15% larger, cropping only open sea at the rim. */
  private home = { x: 0, y: 0, w: 1, h: 1 };
  private land = { x: 0, y: 0, w: 1, h: 1 };
  /** Width / height of the board area on screen; the view box always has this shape. */
  private aspect = 1;
  private dragged = false;

  constructor(private container: HTMLElement, private board: Board) {
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.classList.add('board-svg');
    const xs = board.hexes.map((h) => h.x);
    const ys = board.hexes.map((h) => h.y);
    const pad = 1.15;
    const minX = Math.min(...xs) - pad;
    const minY = Math.min(...ys) - pad;
    const w = Math.max(...xs) + pad - minX;
    const h = Math.max(...ys) + pad - minY;
    this.base = { x: minX, y: minY, w, h };
    // land plus room for the harbor markers on the coast must stay in view
    const land = board.hexes.filter((hx) => hx.terrain !== 'sea');
    const lx0 = Math.min(...land.map((hx) => hx.x)) - 1.45;
    const ly0 = Math.min(...land.map((hx) => hx.y)) - 1.5;
    this.land = { x: lx0, y: ly0, w: Math.max(...land.map((hx) => hx.x)) + 1.45 - lx0, h: Math.max(...land.map((hx) => hx.y)) + 1.5 - ly0 };
    this.aspect = w / h;
    this.fitHome();
    this.svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    this.svg.classList.toggle('zoomed', this.canPan);
    ensureGlobalDefs();
    for (const name of ['sea', 'seashade', 'tiles', 'harbors', 'tokens', 'shade', 'roads', 'buildings', 'robber', 'fx', 'highlights']) {
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', `layer-${name}`);
      this.svg.appendChild(g);
      this.layers[name] = g;
    }
    container.innerHTML = '';
    container.appendChild(this.svg);
    this.fitHome();
    new ResizeObserver(() => this.fitHome()).observe(container);
    this.drawStatic();
    this.enableZoom();
  }

  private applyView() {
    const v = this.view;
    this.svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
  }

  /** Board point (in viewBox units) under a screen position, allowing for letterboxing. */
  private toBoard(clientX: number, clientY: number) {
    const r = this.svg.getBoundingClientRect();
    const k = Math.min(r.width / this.view.w, r.height / this.view.h);
    const ox = (r.width - this.view.w * k) / 2;
    const oy = (r.height - this.view.h * k) / 2;
    return { x: this.view.x + (clientX - r.left - ox) / k, y: this.view.y + (clientY - r.top - oy) / k, k };
  }

  /** Widest view: the whole board, in the shape of the board area. */
  private get fullW(): number {
    return Math.max(this.base.w, this.base.h * this.aspect);
  }

  /**
   * The starting view: tiles TILE_ZOOM times larger than a whole-board fit, centred on the land.
   * Only open sea at the rim is cropped; if the land would not fit, the zoom is reduced.
   */
  private fitHome() {
    const r = this.container.getBoundingClientRect();
    const wasHome = !this.zoomed;
    if (r.width > 0 && r.height > 0) this.aspect = r.width / r.height;
    const needW = Math.max(this.land.w, this.land.h * this.aspect);
    const w = Math.min(this.fullW, Math.max(needW, this.fullW / TILE_ZOOM));
    this.home = { x: this.land.x + this.land.w / 2 - w / 2, y: this.land.y + this.land.h / 2 - w / this.aspect / 2, w, h: w / this.aspect };
    this.clampBox(this.home);
    if (wasHome) this.view = { ...this.home };
    this.clampView();
    this.applyView();
    this.svg.classList.toggle('zoomed', this.canPan);
  }

  /** Keep a view box over the board: inside it when smaller, around it when larger. */
  private clampBox(v: { x: number; y: number; w: number; h: number }) {
    const b = this.base;
    const axis = (pos: number, size: number, bmin: number, bsize: number) =>
      size <= bsize ? Math.min(bmin + bsize - size, Math.max(bmin, pos)) : Math.min(bmin, Math.max(bmin + bsize - size, pos));
    v.x = axis(v.x, v.w, b.x, b.w);
    v.y = axis(v.y, v.h, b.y, b.h);
  }

  private clampView() {
    const v = this.view;
    v.w = Math.min(this.fullW, Math.max(this.fullW / 4, v.w));
    v.h = v.w / this.aspect;
    this.clampBox(v);
  }

  /** True when the view differs from the starting view (shows the Reset view button). */
  get zoomed(): boolean {
    const v = this.view;
    const o = this.home;
    return Math.abs(v.w - o.w) > 1e-6 || Math.abs(v.x - o.x) > 1e-3 || Math.abs(v.y - o.y) > 1e-3;
  }

  /** Dragging pans whenever part of the board is outside the view. */
  private get canPan(): boolean {
    return this.view.w < this.base.w - 1e-6 || this.view.h < this.base.h - 1e-6;
  }

  resetZoom() {
    this.view = { ...this.home };
    this.applyView();
    this.svg.classList.toggle('zoomed', this.canPan);
    this.onZoom?.(false);
  }

  /** Mouse wheel zooms toward the pointer; dragging pans while zoomed in. */
  private enableZoom() {
    this.svg.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const before = this.toBoard(e.clientX, e.clientY);
        const factor = Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * 0.0015)));
        this.view.w *= factor;
        this.clampView();
        // keep the point under the mouse fixed
        const after = this.toBoard(e.clientX, e.clientY);
        this.view.x += before.x - after.x;
        this.view.y += before.y - after.y;
        this.clampView();
        this.applyView();
        this.svg.classList.toggle('zoomed', this.canPan);
        this.onZoom?.(this.zoomed);
      },
      { passive: false },
    );
    let start: { x: number; y: number; vx: number; vy: number } | null = null;
    this.svg.addEventListener('pointerdown', (e) => {
      if (!this.canPan || e.button !== 0) return;
      start = { x: e.clientX, y: e.clientY, vx: this.view.x, vy: this.view.y };
      this.dragged = false;
    });
    window.addEventListener('pointermove', (e) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!this.dragged && Math.hypot(dx, dy) < 5) return;
      this.dragged = true;
      this.svg.classList.add('panning');
      const k = this.toBoard(e.clientX, e.clientY).k;
      this.view.x = start.vx - dx / k;
      this.view.y = start.vy - dy / k;
      this.clampView();
      this.applyView();
      this.onZoom?.(this.zoomed);
    });
    window.addEventListener('pointerup', () => {
      start = null;
      this.svg.classList.remove('panning');
    });
    // a drag must not also count as a click on a highlighted spot
    this.svg.addEventListener(
      'click',
      (e) => {
        if (this.dragged) {
          e.stopPropagation();
          e.preventDefault();
          this.dragged = false;
        }
      },
      true,
    );
  }

  onZoom?: (zoomed: boolean) => void;

  /** Screen rectangle of the land (for placing things beside the island). */
  landRect(): DOMRect {
    return (this.layers.tiles as SVGGElement).getBoundingClientRect();
  }

  setColors(colors: string[]) {
    this.colors = colors;
  }

  /** Redraw the tiles (The Fog Islands: after a fog space is turned over). */
  refreshTiles() {
    this.drawStatic();
  }

  private drawStatic() {
    const { board } = this;
    let sea = '';
    let tiles = '';
    let tokens = '';
    // draw land back-to-front so each tile's thickness is covered by the tile below it
    const land = board.hexes.filter((h) => h.terrain !== 'sea').sort((a, b) => a.y - b.y || a.x - b.x);
    for (const h of board.hexes.filter((x) => x.terrain === 'sea')) {
      sea += `<g transform="translate(${h.x} ${h.y})" data-hex="${h.id}" class="hex sea">${tileSvg('sea', h.id)}</g>`;
    }
    for (const h of land) {
      tiles += `<g transform="translate(${h.x} ${h.y})" data-hex="${h.id}" class="hex land">${tileSvg(h.terrain, h.q * 31 + h.r * 17 + 500)}</g>`;
      if (h.number) tokens += `<g transform="translate(${h.x} ${h.y})">${numberToken(h.number)}</g>`;
    }
    this.layers.sea.innerHTML = sea;
    this.layers.tiles.innerHTML = tiles;
    // flat board: no drop shadow under the island
    this.layers.tokens.innerHTML = tokens;
    let harbors = '';
    for (const hb of board.harbors) {
      const seaHex = board.hexes[hb.hex];
      const edge = board.edges[hb.edge];
      const bx = seaHex.x + (edge.x - seaHex.x) * 0.38;
      const by = seaHex.y + (edge.y - seaHex.y) * 0.38;
      for (const v of edge.v) {
        const vx = board.vertices[v].x;
        const vy = board.vertices[v].y;
        const ang = (Math.atan2(by - vy, bx - vx) * 180) / Math.PI;
        const len = Math.hypot(bx - vx, by - vy);
        harbors += `<g transform="translate(${vx} ${vy}) rotate(${ang})">
          <rect x="0" y="-0.02" width="${len}" height="0.09" fill="#3d2a14" opacity="0.5" transform="translate(0 0.03)"/>
          <rect x="0" y="-0.045" width="${len}" height="0.09" rx="0.015" fill="url(#g-plank)" stroke="#5a3d1c" stroke-width="0.012"/>
          ${Array.from({ length: Math.floor(len / 0.07) }, (_, i) => `<line x1="${0.05 + i * 0.07}" y1="-0.045" x2="${0.05 + i * 0.07}" y2="0.045" stroke="#5a3d1c" stroke-width="0.01"/>`).join('')}
        </g>`;
      }
      const label = hb.type === 'any' ? '3:1' : '2:1';
      const color = hb.type === 'any' ? null : RESOURCE_COLORS[hb.type];
      const icon = hb.type === 'any' ? null : resourceIcon(hb.type);
      harbors += `<g transform="translate(${bx} ${by})">${harborBadge(label, color, icon)}</g>`;
    }
    this.layers.harbors.innerHTML = harbors;
  }

  /** Bring pieces in line with state. New pieces get an entrance animation. */
  sync(state: GameState, animate = true) {
    const { board } = this;
    const wanted = new Map<string, () => SVGGElement>();
    for (const [e, owner] of Object.entries(state.roads)) {
      const edge = board.edges[Number(e)];
      wanted.set(`road-${e}-${owner}`, () => {
        return this.el(`<g transform="translate(${edge.x} ${edge.y})"><g class="piece">${roadShape(this.colors[owner], edge.angle)}</g></g>`);
      });
    }
    for (const [e, owner] of Object.entries(state.ships ?? {})) {
      const edge = board.edges[Number(e)];
      wanted.set(`ship-${e}-${owner}`, () => this.el(`<g transform="translate(${edge.x} ${edge.y})"><g class="piece">${shipShape(this.colors[owner], edge.angle)}</g></g>`));
    }
    for (const [v, b] of Object.entries(state.buildings)) {
      const vert = board.vertices[Number(v)];
      wanted.set(`bld-${v}-${b.owner}-${b.type}`, () =>
        this.el(`<g transform="translate(${vert.x} ${vert.y})"><g class="piece"><g transform="scale(1.3)">${b.type === 'city' ? cityShape(this.colors[b.owner]) : settlementShape(this.colors[b.owner])}</g></g></g>`),
      );
    }
    for (const [k, node] of this.pieces) {
      if (!wanted.has(k)) {
        node.remove();
        this.pieces.delete(k);
      }
    }
    for (const [k, make] of wanted) {
      if (this.pieces.has(k)) continue;
      const node = make();
      if (animate) node.querySelector('.piece')?.classList.add('drop-in');
      (k.startsWith('road') || k.startsWith('ship') ? this.layers.roads : this.layers.buildings).appendChild(node);
      this.pieces.set(k, node);
    }
    if (state.pirateHex !== undefined && state.pirateHex !== null) {
      const ph = board.hexes[state.pirateHex];
      // the pirate's sea tile is darkened too (below harbors: they still work)
      if (this.shadedPirate !== state.pirateHex) {
        this.shadedPirate = state.pirateHex;
        this.layers.seashade.innerHTML = `<g class="robber-shade" transform="translate(${ph.x} ${ph.y})"><polygon points="${hexPoints(1.01)}"/></g>`;
      }
      if (!this.pirate) {
        this.pirate = this.el(`<g class="robber pirate-piece" style="transform: translate(${ph.x}px, ${ph.y}px)"><g transform="scale(1.1)">${pirateShape()}</g></g>`);
        this.layers.robber.appendChild(this.pirate);
      } else this.pirate.style.transform = `translate(${ph.x}px, ${ph.y}px)`;
    }
    const rh = board.hexes[state.robberHex];
    // the robber's tile is darkened: it produces nothing while he stands there
    if (this.shadedHex !== state.robberHex) {
      this.shadedHex = state.robberHex;
      // (Greater Catan, 3 players: no desert, so the robber waits at sea; nothing to darken there)
      this.layers.shade.innerHTML =
        rh.terrain === 'sea' ? '' : `<g class="robber-shade" transform="translate(${rh.x} ${rh.y})"><polygon points="${hexPoints(0.975)}"/></g>`;
    }
    if (!this.robber) {
      this.robber = this.el(`<g class="robber" style="transform: translate(${rh.x}px, ${rh.y + 0.02}px)"><g transform="translate(0.42 -0.05)">${robberShape()}</g></g>`);
      this.layers.robber.appendChild(this.robber);
    } else {
      this.robber.style.transform = `translate(${rh.x}px, ${rh.y + 0.02}px)`;
    }
  }

  private el(html: string): SVGGElement {
    const g = document.createElementNS(NS, 'g');
    g.innerHTML = html;
    return g.firstElementChild as SVGGElement;
  }

  clearHighlights() {
    this.layers.highlights.innerHTML = '';
  }

  highlight(kind: HighlightKind, ids: number[], onPick: (id: number) => void, color = '#fff', keep = false) {
    if (!keep) this.clearHighlights();
    const g = this.layers.highlights;
    for (const id of ids) {
      let node: SVGGElement;
      if (kind === 'vertex') {
        const v = this.board.vertices[id];
        node = this.el(`<g class="hl hl-vertex" transform="translate(${v.x} ${v.y})"><circle r="0.2" fill="transparent"/><circle class="ring" r="0.12" fill="${color}" fill-opacity="0.35" stroke="${color}" stroke-width="0.04"/></g>`);
      } else if (kind === 'edge') {
        const e = this.board.edges[id];
        node = this.el(`<g class="hl hl-edge" transform="translate(${e.x} ${e.y}) rotate(${e.angle})"><rect x="-0.4" y="-0.16" width="0.8" height="0.32" fill="transparent"/><rect class="ring" x="-0.3" y="-0.055" width="0.6" height="0.11" rx="0.05" fill="${color}" fill-opacity="0.45" stroke="${color}" stroke-width="0.03"/></g>`);
      } else {
        const h = this.board.hexes[id];
        node = this.el(`<g class="hl hl-hex" transform="translate(${h.x} ${h.y})"><polygon class="ring" points="${hexPoints(0.9)}" fill="${color}" fill-opacity="0.12" stroke="${color}" stroke-width="0.06"/></g>`);
      }
      node.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onPick(id);
      });
      g.appendChild(node);
    }
  }

  flashHex(hexId: number) {
    const h = this.board.hexes[hexId];
    const node = this.el(`<g transform="translate(${h.x} ${h.y})"><polygon class="flash" points="${hexPoints(0.95)}" fill="#fff6c8" fill-opacity="0.0" stroke="#ffe680" stroke-width="0.08"/></g>`);
    this.layers.fx.appendChild(node);
    setTimeout(() => node.remove(), 1100);
  }

  /** Screen-space centre (client px) of a hex or vertex, for flying-card animations. */
  screenPoint(x: number, y: number): { x: number; y: number } {
    const pt = this.svg.createSVGPoint();
    pt.x = x;
    pt.y = y;
    const m = this.svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = pt.matrixTransform(m);
    return { x: p.x, y: p.y };
  }

  /** Uses the rendered element, so it follows zoom and pan. */
  hexCenter(id: number) {
    const el = this.svg.querySelector(`[data-hex="${id}"]`);
    if (el) {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    const h = this.board.hexes[id];
    return this.screenPoint(h.x, h.y);
  }
}

export const RESOURCE_ORDER = RESOURCES;
