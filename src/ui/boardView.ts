// SVG board renderer. Static layers are drawn once; pieces are diffed by key so that new pieces
// animate in and nothing flickers or re-renders unnecessarily.
import type { Board, GameState } from '../engine/types';
import { RESOURCES } from '../engine/types';
import {
  cityShape,
  harborBadge,
  hexPoints,
  numberToken,
  resourceIcon,
  RESOURCE_COLORS,
  robberShape,
  settlementShape,
  svgDefs,
  terrainArt,
} from './art';

const NS = 'http://www.w3.org/2000/svg';

export type HighlightKind = 'vertex' | 'edge' | 'hex';

export class BoardView {
  svg: SVGSVGElement;
  private layers: Record<string, SVGGElement> = {};
  private pieces = new Map<string, SVGGElement>();
  private robber: SVGGElement | null = null;
  private colors: string[] = [];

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
    this.svg.setAttribute('viewBox', `${minX} ${minY} ${w} ${h}`);
    this.svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    this.svg.innerHTML = svgDefs();
    for (const name of ['tiles', 'harbors', 'tokens', 'roads', 'buildings', 'robber', 'fx', 'highlights']) {
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', `layer-${name}`);
      this.svg.appendChild(g);
      this.layers[name] = g;
    }
    container.innerHTML = '';
    container.appendChild(this.svg);
    this.drawStatic();
  }

  setColors(colors: string[]) {
    this.colors = colors;
  }

  private drawStatic() {
    const { board } = this;
    let tiles = '';
    let tokens = '';
    for (const h of board.hexes) {
      const isSea = h.terrain === 'sea';
      tiles += `<g transform="translate(${h.x} ${h.y})" data-hex="${h.id}" class="hex ${isSea ? 'sea' : 'land'}">
        <polygon points="${hexPoints(isSea ? 1.02 : 0.985)}" fill="url(#g-${h.terrain})" stroke="${isSea ? '#1e5f8f' : '#f3e6c4'}" stroke-width="${isSea ? 0.02 : 0.045}"/>
        ${terrainArt(h.terrain, (h.q * 7 + h.r * 13 + 100) % 6)}
      </g>`;
      if (h.number) tokens += `<g transform="translate(${h.x} ${h.y})">${numberToken(h.number)}</g>`;
    }
    this.layers.tiles.innerHTML = tiles;
    this.layers.tokens.innerHTML = tokens;
    let harbors = '';
    for (const hb of board.harbors) {
      const sea = board.hexes[hb.hex];
      const edge = board.edges[hb.edge];
      const bx = sea.x + (edge.x - sea.x) * 0.38;
      const by = sea.y + (edge.y - sea.y) * 0.38;
      for (const v of edge.v) {
        const vx = board.vertices[v].x;
        const vy = board.vertices[v].y;
        harbors += `<line x1="${vx}" y1="${vy}" x2="${bx}" y2="${by}" stroke="#7a5a32" stroke-width="0.07" stroke-linecap="round"/>
          <line x1="${vx}" y1="${vy}" x2="${bx}" y2="${by}" stroke="#c49a5a" stroke-width="0.04" stroke-dasharray="0.06 0.03"/>`;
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
        const g = this.el(
          `<g transform="translate(${edge.x} ${edge.y}) rotate(${edge.angle})"><g class="piece"><rect x="-0.34" y="-0.065" width="0.68" height="0.13" rx="0.05" fill="${this.colors[owner]}" stroke="#1d1d1d" stroke-width="0.03" filter="url(#f-shadow)"/></g></g>`,
        );
        return g;
      });
    }
    for (const [v, b] of Object.entries(state.buildings)) {
      const vert = board.vertices[Number(v)];
      wanted.set(`bld-${v}-${b.owner}-${b.type}`, () =>
        this.el(`<g transform="translate(${vert.x} ${vert.y})"><g class="piece">${b.type === 'city' ? cityShape(this.colors[b.owner]) : settlementShape(this.colors[b.owner])}</g></g>`),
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
      (k.startsWith('road') ? this.layers.roads : this.layers.buildings).appendChild(node);
      this.pieces.set(k, node);
    }
    const rh = board.hexes[state.robberHex];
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

  highlight(kind: HighlightKind, ids: number[], onPick: (id: number) => void, color = '#fff') {
    this.clearHighlights();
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

  hexCenter(id: number) {
    const h = this.board.hexes[id];
    return this.screenPoint(h.x, h.y);
  }
}

export const RESOURCE_ORDER = RESOURCES;
