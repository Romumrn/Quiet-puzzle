/**
 * BoardView — equivalent of Scripts/Animation/BlockAnimator.cs + VFXManager.cs
 *
 * The only module allowed to touch the board's DOM. It decides nothing: it
 * replays the events produced by core/board.js.
 *
 * Blocks are polyominoes: each cell carries a corner radius computed from its
 * neighbours, which gives a single merged shape rather than a string of
 * squares.
 */

import { KIND, colorsOf } from '../core/block.js';
import { t, colorName } from '../ui/i18n.js';
import { play, reducedMotion } from './motion.js';

/*
 * Accessibility option ("patterns on blocks", `.with-glyphs` on the app): the
 * six colours are normally told apart by hue alone; with it, each colour id
 * also carries a TEXTURE over the whole block and its gates — stripes, dots,
 * checks, zebra, leopard, grid (styles/main.css, "Colour patterns"). It used to
 * be a small glyph (●◆▲★■⬢) in the middle of the block, too small to read.
 * Pure CSS: nothing to draw here, and the ids never change from one world's
 * palette to the next, so a texture keeps its meaning all game long.
 */

/** Fraction of a cell beyond which a grab reaches into the neighbouring cell. */
const GRAB_MARGIN = 0.22;

const BASE_TIMING = { MOVE: 95, POP: 130, EXIT: 300, UNLOCK: 420, BUMP: 130 };
export const TIMING = { ...BASE_TIMING };

export function setSpeed(multiplier) {
  for (const k of Object.keys(BASE_TIMING)) TIMING[k] = Math.max(1, Math.round(BASE_TIMING[k] * multiplier));
  return TIMING;
}
if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) setSpeed(0.15);

/**
 * Animation wait. In the background we do not wait: the logic of the move is
 * already resolved, only the display is left to lay down. Without this
 * short-circuit, coming back to the app would replay the whole animation in
 * slow motion (browsers throttle hidden pages' timers to one second minimum).
 */
const wait = (ms) => (document.hidden ? Promise.resolve() : new Promise((r) => setTimeout(r, ms)));

/** Exit direction, as shown on the gate. */
const ARROWS = { top: '▲', right: '▶', bottom: '▼', left: '◀' };
const GHOST_SIDES = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };

/**
 * Padlock for a key lock.
 *
 * Drawn, not 🔒: the emoji lands in bright yellow in the middle of a pastel
 * palette and becomes the first place the eye falls. It replaces the ◈ diamond
 * that echoed the key's — an abstract symbol you had to have learnt, where a
 * padlock says "shut" without teaching anything. The key keeps its diamond:
 * that is what distinguishes it from what it opens.
 */
const PADLOCK_SVG = `<svg class="padlock" viewBox="0 0 20 20" aria-hidden="true">
  <path d="M6.7 9V6.6a3.3 3.3 0 0 1 6.6 0V9" fill="none" stroke-width="2" stroke-linecap="round"/>
  <rect x="3.9" y="8.7" width="12.2" height="9.1" rx="2.8"/>
  <circle cx="10" cy="12.6" r="1.45"/>
</svg>`;

export class BoardView {
  constructor(root) {
    this.root = root;
    this.wrap = root.parentElement;
    this.gateLayer = root.querySelector('.gate-layer');
    this.blockLayer = root.querySelector('.block-layer');
    this.fxLayer = root.querySelector('.fx-layer');
    this.gridLayer = root.querySelector('.grid-layer');
    /**
     * Above the blocks: the one-way cells a block hides, shown again as a
     * breathing white chevron (see `refreshOneWay`). Made here rather than in
     * the HTML, so the editor's board gets one too.
     */
    this.glowLayer = document.createElement('div');
    this.glowLayer.className = 'one-way-glow-layer';
    this.glowLayer.setAttribute('aria-hidden', 'true');
    this.blockLayer.after(this.glowLayer);
    /**
     * Plates, above the blocks: the block that holds a plate down hides it, and the
     * ring is what says "this one is holding the gate open".
     */
    this.plateLayer = document.createElement('div');
    this.plateLayer.className = 'plate-layer';
    this.plateLayer.setAttribute('aria-hidden', 'true');
    this.blockLayer.after(this.plateLayer);
    /** Set by the game: `(gate) => void`, a tap on a gate that shows a number. */
    this.onGateTap = null;
    this.gateLayer.addEventListener('click', (ev) => {
      const node = ev.target.closest?.('.gate-info');
      const gate = node && this.board?.gates[Number(node.dataset.i)];
      if (gate && this.onGateTap) this.onGateTap(gate);
    });
    this.nodes = new Map(); // id -> element
    this.board = null;
    this.cell = 0;

    this._ro = new ResizeObserver(() => this.layout());
    this._ro.observe(this.wrap);
  }

  destroy() { this._ro.disconnect(); }

  // --- Layout --------------------------------------------------------------

  layout() {
    if (!this.board) return;
    const { W, H } = this.board;
    const wall = 14;
    const availW = this.wrap.clientWidth - 2 * wall - 6;
    const availH = this.wrap.clientHeight - 2 * wall - 6;
    const cell = Math.max(24, Math.floor(Math.min(availW / W, availH / H)));
    // A new cell size once blocks are drawn: their cells, marks and arrows were
    // sized in pixels for the old one, and moving them is not enough — redraw.
    // (The editor's grid shrinks when its settings panel grows; a phone can
    // rotate or resize mid-level.)
    const resized = this.cell && cell !== this.cell && this.nodes.size;

    this.cell = cell;
    this.root.style.setProperty('--cell', `${cell}px`);
    this.root.style.setProperty('--wall', `${wall}px`);
    // Tile of the colour patterns, in WHOLE pixels: a fractional tile is
    // rounded by the browser and drifts, breaking the texture at cell joins.
    this.root.style.setProperty('--pat-t', `${Math.max(4, Math.round(cell / 4))}px`);
    this.root.style.width = `${cell * W}px`;
    this.root.style.height = `${cell * H}px`;

    if (resized) {
      // Grid cells come first in their layer, row by row (see `mount`).
      [...this.gridLayer.querySelectorAll('.grid-cell')].forEach((c, i) => this._place(c, i % W, Math.floor(i / W)));
      for (const a of this.board.level.oneWay || []) {
        for (const c of this.root.querySelectorAll(`[data-at="${a.x},${a.y}"]`)) this._place(c, a.x, a.y);
      }
      for (const c of this.root.querySelectorAll('.plate')) {
        const [x, y] = c.dataset.at.split(',').map(Number);
        this._place(c, x, y);
      }
      this.refreshGlyphs();   // rebuilds blocks and gates at the new size
      this.refreshLocks();
      return;
    }
    for (const [id, node] of this.nodes) {
      const b = this.board.blocks.get(id);
      if (b) this._place(node, b.x, b.y);
    }
    this._drawGates();
  }

  _place(node, x, y) {
    node.style.transform = `translate3d(${x * this.cell}px, ${y * this.cell}px, 0)`;
  }

  // --- Mounting ------------------------------------------------------------

  mount(board) {
    this.clearGhost();
    this.board = board;
    this.nodes.clear();
    this.blockLayer.replaceChildren();
    this.gateLayer.replaceChildren();
    this.gridLayer.replaceChildren();
    this.fxLayer.replaceChildren();
    this.glowLayer.replaceChildren();
    this.plateLayer.replaceChildren();

    this.layout();

    // Chequered background: a visual guide for anticipating moves.
    for (let y = 0; y < board.H; y++) {
      for (let x = 0; x < board.W; x++) {
        const c = document.createElement('div');
        c.className = 'grid-cell';
        this.gridLayer.appendChild(c);
        this._place(c, x, y);
      }
    }

    /**
     * ONE-WAY CELLS. Drawn on the grid layer, under the blocks: the arrow is a
     * property of the BOARD, not of whatever happens to be standing on it, and
     * a player has to be able to read it before deciding to move onto it.
     *
     * An invisible one-way cell is not a difficulty, it is a bug — the block
     * simply refuses to move and nothing on screen says why.
     */
    for (const a of board.level.oneWay || []) {
      const cell = document.createElement('div');
      cell.className = 'one-way';
      cell.dataset.dir = a.dx === 1 ? 'right' : a.dx === -1 ? 'left' : a.dy === 1 ? 'down' : 'up';
      cell.dataset.at = `${a.x},${a.y}`;
      cell.setAttribute('aria-hidden', 'true');
      this.gridLayer.appendChild(cell);
      this._place(cell, a.x, a.y);

      // Its double above the blocks, lit only while a block hides the cell.
      const glow = document.createElement('div');
      glow.className = 'one-way-glow';
      glow.dataset.dir = cell.dataset.dir;
      glow.dataset.at = cell.dataset.at;
      glow.innerHTML = '<i></i>';
      this.glowLayer.appendChild(glow);
      this._place(glow, a.x, a.y);
    }

    // PLATES: the cell that opens a gate, drawn on the grid in the gate's colour
    // with the gate's own arrow on it — the link between the two is the colour
    // and the direction, so a plate is never a puzzle to decode.
    board.gates.forEach((g, i) => {
      if (!g.plate) return;
      const pad = document.createElement('div');
      pad.className = `plate c${g.color}`;
      pad.dataset.gate = i;
      pad.dataset.at = `${g.plate.x},${g.plate.y}`;
      pad.setAttribute('aria-hidden', 'true');
      pad.innerHTML = `<i>${ARROWS[g.side]}</i><em class="plate-wave"></em><em class="plate-wave w2"></em>`;
      this.plateLayer.appendChild(pad);
      this._place(pad, g.plate.x, g.plate.y);
    });

    for (const b of board.blocks.values()) this._createBlock(b);
    this._entranceUntil = Date.now() + 3800;   // a level has just opened: the chameleon gates make their entrance
    this._drawGates();
    this.refreshOneWay();
  }

  /**
   * A block standing on a one-way cell hides its arrow — and the rule with it:
   * the block refuses three directions and nothing on screen says why. So the
   * hidden arrow comes back ABOVE the block, as a white see-through chevron
   * that breathes (`.one-way-glow.covered` in main.css). A light rather than a mark:
   * a white arrow drawn flat would read as a rail block's own arrows.
   */
  refreshOneWay() {
    for (const glow of this.glowLayer.children) {
      const [x, y] = glow.dataset.at.split(',').map(Number);
      const b = this.board.blockAt(x, y);
      // A sealed block never moves: an arrow lit on it would promise a way out.
      glow.classList.toggle('covered', !!b && b.kind !== KIND.WALL);
    }
  }

  _drawGates() {
    if (!this.board) return;
    this.gateLayer.replaceChildren();
    this.board.gates.forEach((g, i) => {
      const el = document.createElement('div');
      const shared = colorsOf(g).length > 1;
      el.className = `gate gate-${g.side} c${g.color}` + (shared ? ' gate-shared' : '');
      el.dataset.i = i;
      // A gate that carries a number answers a tap with what it means (see
      // `onGateTap`): the only gates the pointer reaches.
      el.classList.toggle('gate-info', g.capacity !== undefined || !!g.opensAfter);
      // Shared gate: the second colour goes into a variable, and the CSS
      // gradient shows both families it accepts.
      if (shared) el.style.setProperty('--c-alt', `var(--c${colorsOf(g)[1]})`);
      const length = `${g.length * this.cell}px`;
      const start = `${g.start * this.cell}px`;
      if (g.side === 'top' || g.side === 'bottom') { el.style.left = start; el.style.width = length; }
      else { el.style.top = start; el.style.height = length; }
      // An arrow pointing OUTWARDS, the way blocks leave the grid. The colour
      // glyph used to sit here, mirrored exactly on the blocks, and served to
      // match block and gate without relying on colour; it is still carried by
      // the blocks, and the matching aid has moved to the gate's tooltip (see
      // `title`).
      const arrow = document.createElement('span');
      arrow.className = 'gate-arrow';
      arrow.textContent = ARROWS[g.side];
      el.appendChild(arrow);
      el.title = t('gate.exit', { color: colorsOf(g).map(colorName).join(' / ') });

      /**
       * A SHUTTERED gate says how many blocks still have to leave before it
       * opens, and goes visibly dim while it is closed. Same rule as the
       * capacity gauge below: a constraint the player cannot see reads as a
       * broken gate, not as a rule — they drag a block at it, nothing happens,
       * and there is nothing on screen to explain why.
       */
      if (g.opensAfter) this._shutter(el, g);

      // A gate with limited capacity MUST show what it has left: an invisible
      // constraint reads like a bug, not like a rule.
      if (g.capacity !== undefined) {
        const gauge = document.createElement('b');
        gauge.className = 'gate-cap';
        gauge.textContent = g.capacity;
        el.appendChild(gauge);
      }
      // The lab's gates: they rest after each use, they wait for a plate, they change colour.
      if (g.rest) {
        el.classList.add('gate-rest');
        const wait = document.createElement('b');
        wait.className = 'gate-wait';
        el.appendChild(wait);
      }
      if (g.plate) el.classList.add('gate-plated');
      if (g.chameleon) {
        el.classList.add('gate-chameleon');
        // The colours it can wear, for the multicoloured moments (see `.gate-flow`).
        const seen = [...new Set(this.board.gates.map((x) => x.color))];
        const stops = [g.color, ...seen.filter((c) => c !== g.color), g.color].map((c) => `var(--c${c})`).join(', ');
        el.style.setProperty('--chroma', stops);
        // A redraw (resize) must not cut the entrance short, nor replay it.
        const left = (this._entranceUntil || 0) - Date.now();
        if (left > 0) this._flow(el, left);
      }
      if (g.rest || g.chameleon) this._fx(el, g);
      if (g.rest) {
        const zzz = document.createElement('s');
        zzz.className = 'gate-zzz';
        // Two groups of three « z », like the 💤 emoji; each one pops up somewhere on the gate,
        // fades, and lands somewhere else the next time round.
        for (let k = 0; k < 2; k++) {
          const grp = document.createElement('b');
          grp.className = 'zg';
          grp.style.setProperty('--o', `${-k * 2.3}s`);
          grp.innerHTML = '<i>z</i><i>z</i><i>z</i>';
          const spot = () => {
            grp.style.setProperty('--gx', `${10 + Math.random() * 60}%`);
            grp.style.setProperty('--gy', `${55 + Math.random() * 35}%`);
          };
          spot();
          grp.addEventListener('animationiteration', (e) => { if (e.target === grp) spot(); });
          zzz.appendChild(grp);
        }
        el.appendChild(zzz);
      }
      this.gateLayer.appendChild(el);
      this._dress(el, g);
    });
  }

  /**
   * The lab gates' light: a layer holding a few twinkles, laid out along the gate with
   * a fixed pseudo-random spread (the same every time a level opens). The looks in
   * `lab-looks.css` decide what they do; they twinkle for as long as the gate is seen.
   */
  _fx(el, g) {
    const fx = document.createElement('s');
    fx.className = 'gate-fx';
    const n = Math.max(3, Math.round(g.length * 3));
    for (let k = 0; k < n; k++) {
      const u = document.createElement('u');
      const r = (a) => ((Math.sin((k + 1) * a + g.start * 7.3 + g.side.length) * 43758.5453) % 1 + 1) % 1;
      u.style.setProperty('--p', `${6 + (88 * (k + r(1.7))) / n}%`);
      u.style.setProperty('--q', `${25 + r(3.1) * 50}%`);
      u.style.setProperty('--d', `${(-r(5.3) * 4).toFixed(2)}s`);
      u.style.setProperty('--t', `${(2.2 + r(7.9) * 2.2).toFixed(2)}s`);
      fx.appendChild(u);
    }
    el.appendChild(fx);
  }

  /** The multicoloured moment of a chameleon gate: at the start of a level, and at each change. */
  _flow(el, ms) {
    el.classList.add('gate-flow');
    clearTimeout(el._flowTimer);
    el._flowTimer = setTimeout(() => el.classList.remove('gate-flow'), ms);
  }

  /**
   * What a gate looks like NOW, for the gates whose state is not fixed.
   *
   *  - RESTING: a veil, and a badge with the number of gestures left. The
   *    veil thins out as the number goes down (`--wake`), so the gate is seen to wake
   *    up rather than to flip.
   *  - PLATE: a veil while nobody stands on the plate.
   *  - CHAMELEON: its colour NOW is the gate's own colour (`--tile`, which fades from
   *    one to the next), with a soft pulse when an exit has changed it. The colour
   *    class stays the gate's OWN colour: `_gateEl` finds the element by it.
   */
  _dress(el, g) {
    const b = this.board;
    if (g.rest) {
      const left = b.restLeft(g);
      el.classList.toggle('gate-veil', left > 0);
      el.style.setProperty('--wake', left > 0 ? String(1 - left / Math.max(1, g.restK)) : '1');
      // The same little badge as a late gate's countdown: gestures instead of exits.
      const wait = el.querySelector('.gate-wait');
      if (wait) { wait.textContent = String(left); wait.hidden = left <= 0; }
    }
    if (g.plate) {
      el.classList.toggle('gate-veil', !g.pressed);
      this.root.querySelector(`.plate[data-gate="${el.dataset.i}"]`)?.classList.toggle('pressed', !!g.pressed);
    }
    if (g.chameleon) {
      const now = b.gateColors(g)[0];
      el.style.setProperty('--tile', `var(--c${now})`);
      // The accessibility texture is keyed on the colour class: it must follow the colour worn now.
      el.className = el.className.replace(/\bc\d+\b/, `c${now}`);
      // A change of colour is felt, not only seen: one soft pulse in the new colour.
      if (el.dataset.now !== undefined && el.dataset.now !== String(now)) {
        el.classList.remove('gate-turned');
        void el.offsetWidth;
        el.classList.add('gate-turned');
        setTimeout(() => el.classList.remove('gate-turned'), 1300);
        this._flow(el, 1900);
      }
      el.dataset.now = String(now);
      el.title = t('gate.exit', { color: colorName(now) });
    }
  }

  _createBlock(b) {
    const node = document.createElement('div');
    node.className = `block k-${b.kind}`
      + (b.isKey ? ' is-key' : '')
      + (b.color >= 0 && b.kind !== KIND.JOKER ? ` c${b.color}` : '')
      + (b.kind === KIND.RAIL ? ` axis-${b.axis}` : '')
      + (b.kind === KIND.ANCHOR ? ` dir-${b.dir}` : '');
    node.dataset.id = b.id;
    // Dual block: its second colour feeds the gradient that sets it apart.
    if (b.kind === KIND.DUAL) node.style.setProperty('--c-alt', `var(--c${colorsOf(b)[1]})`);
    node.style.width = `${b.width * this.cell}px`;
    node.style.height = `${b.height * this.cell}px`;

    const has = (dx, dy) => b.cells.some(([p, q]) => p === dx && q === dy);
    // A piece with a hollow or a notch (U, L, zigzag, cross) is drawn softer: see `.block-shaped`.
    if (b.cells.length !== b.width * b.height) node.classList.add('block-shaped');
    for (const [dx, dy] of b.cells) {
      const c = document.createElement('i');
      c.className = 'block-cell';
      c.style.left = `${dx * this.cell}px`;
      c.style.top = `${dy * this.cell}px`;
      // The highlight is anchored on the BLOCK'S BOX, not on the cell: each
      // cell shows only its own portion, and the whole shape looks like one
      // piece.
      c.style.backgroundSize = `${b.width * this.cell}px ${b.height * this.cell}px`;
      c.style.backgroundPosition = `${-dx * this.cell}px ${-dy * this.cell}px`;
      // Same anchoring for the colour pattern (accessibility option).
      c.style.setProperty('--pat-pos', `${-dx * this.cell}px ${-dy * this.cell}px`);
      // The four sides ACTUALLY outside the shape, marked on the cell. That is
      // what lets the styles light and shade only the polyomino's silhouette:
      // an interior edge must draw nothing, otherwise the block breaks back
      // into little squares.
      if (!has(dx, dy - 1)) c.classList.add('e-t');
      if (!has(dx, dy + 1)) c.classList.add('e-b');
      if (!has(dx - 1, dy)) c.classList.add('e-l');
      if (!has(dx + 1, dy)) c.classList.add('e-r');
      // A side edge whose run ends at an inner corner (the inside of a U, the elbow of an L)
      // would show its shading cut off square: that whole run goes without relief.
      const concave = (side) => {
        for (const step of [-1, 1]) {
          let y = dy;
          while (has(dx, y) && !has(dx + side, y)) y += step;
          if (has(dx, y)) return true;     // the run stopped against a cell of the piece
        }
        return false;
      };
      if (!has(dx - 1, dy) && concave(-1)) c.classList.add('no-l');
      if (!has(dx + 1, dy) && concave(1)) c.classList.add('no-r');
      // Where a neighbour continues the piece, the cell reaches half a pixel into it: no seam.
      if (has(dx + 1, dy)) c.classList.add('n-r');
      if (has(dx, dy + 1)) c.classList.add('n-b');
      // Rounded corners only where they are genuinely outside the shape.
      const r = 'var(--bevel)';
      c.style.borderTopLeftRadius = !has(dx, dy - 1) && !has(dx - 1, dy) ? r : '0';
      c.style.borderTopRightRadius = !has(dx, dy - 1) && !has(dx + 1, dy) ? r : '0';
      c.style.borderBottomLeftRadius = !has(dx, dy + 1) && !has(dx - 1, dy) ? r : '0';
      c.style.borderBottomRightRadius = !has(dx, dy + 1) && !has(dx + 1, dy) ? r : '0';
      node.appendChild(c);
    }

    // A block only carries a mark if that mark says something about its
    // behaviour: padlock, weight, joker. Colour alone identifies its gate — the
    // family glyphs (●◆▲★■⬢) cluttered it without teaching anything to someone
    // already playing by colour.
    const hasMark = b.isKey
      || b.kind === KIND.LOCKED || b.kind === KIND.BULKY || b.kind === KIND.JOKER;
    if (hasMark) {
      const mark = document.createElement('span');
      mark.className = 'block-mark';
      const [mx, my, mw, mh] = this._markBox(b);
      mark.style.left = `${mx}px`;
      mark.style.top = `${my}px`;
      mark.style.width = `${mw}px`;
      mark.style.height = `${mh}px`;
      if (b.kind === KIND.LOCKED) {
        // What the lock is waiting for: a padlock if it waits for the key, a
        // dot of the colour it watches, a countdown otherwise. `_updateLock`
        // chooses, and refreshes it on every block cleared.
        mark.innerHTML = '<b class="lock-count"></b>';
      } else if (b.kind === KIND.BULKY) {
        // What this block will cost its gate, written on it: without the
        // figure, a bulky block looks like an ordinary one and the player
        // cannot anticipate which gate it is about to saturate.
        mark.classList.add('weight-mark');
        mark.innerHTML = '<b>×2</b>';
      } else if (b.kind === KIND.JOKER) {
        mark.textContent = '✳';
      } else {
        // The key's mark is a rule of the level, not a colour-reading aid. A
        // diamond rather than a key emoji, in the same register as the board.
        mark.textContent = '◈';
      }
      node.appendChild(mark);
    }

    // Rail: a double-headed arrow ↔ along the axis the block can travel. Two
    // heads where the anchor has one: same vocabulary, one axis instead of one
    // way. The translucent bar it replaces went unnoticed by players.
    if (b.kind === KIND.RAIL) node.appendChild(this._axisArrow(b, b.axis === 'h', 'both'));

    /**
     * Slider: three trailing streaks, like something that has just been let go
     * of.
     *
     * Deliberately NOT an arrow. A rail's bar says which axis, an anchor's arrow
     * says which way — both are about DIRECTION, and a slider is free in all
     * four. What sets it apart is that it does not stop where you let go, so the
     * mark has to read as motion rather than as a heading.
     */
    if (b.kind === KIND.SLIDE) {
      const trail = document.createElement('u');
      trail.className = 'block-slide';
      node.appendChild(trail);
    }

    // Anchor: an arrow towards its gate, drawn like the rail's but with one
    // head — the rail reads both ways along an axis, the anchor only one way.
    // An anchor can also be the level's key: the arrow then shrinks to a glyph
    // in a corner so as not to run through the diamond.
    if (b.kind === KIND.ANCHOR) {
      if (hasMark) {
        const arrow = document.createElement('u');
        arrow.className = 'block-arrow arrow-corner';
        arrow.textContent = ARROWS[b.dir] || '';
        node.appendChild(arrow);
      } else {
        const horiz = b.dir === 'left' || b.dir === 'right';
        const forward = b.dir === 'right' || b.dir === 'bottom';
        node.appendChild(this._axisArrow(b, horiz, forward ? 'end' : 'start'));
      }
    }

    if (b.kind === KIND.LOCKED) this._updateLock(node, b);

    this._place(node, b.x, b.y);
    this.blockLayer.appendChild(node);
    this.nodes.set(b.id, node);
    return node;
  }

  /**
   * Where to put a mark: `[left, top, width, height]` in pixels.
   *
   * On the BLOCK'S BOX as soon as its centre falls inside the shape — a "×2" or
   * a padlock centred on a CELL read crooked on any block with several of them.
   * An L or a T, whose centre falls into the hollow of the angle, falls back on
   * the corner cell (see `_centerCell`).
   */
  _markBox(b) {
    const cx = b.width / 2, cy = b.height / 2;
    const xs = [...new Set([Math.ceil(cx) - 1, Math.floor(cx)])];
    const ys = [...new Set([Math.ceil(cy) - 1, Math.floor(cy)])];
    const inside = xs.every((x) => ys.every((y) => b.cells.some(([p, q]) => p === x && q === y)));
    if (inside) return [0, 0, b.width * this.cell, b.height * this.cell];
    const [dx, dy] = this._centerCell(b);
    return [dx * this.cell, dy * this.cell, this.cell, this.cell];
  }

  /**
   * The arrow of a rail (`heads = 'both'`) or an anchor (`'start'` or `'end'`
   * of the segment), as an SVG in CELL units (viewBox = the block's box), so it
   * follows the block whatever the cell size.
   */
  _axisArrow(b, horiz, heads) {
    const { x1, y1, x2, y2 } = this._axisSegment(b, horiz);
    const ux = Math.sign(x2 - x1), uy = Math.sign(y2 - y1);
    const inset = 0.2, head = 0.2, stroke = 0.075;
    const atStart = heads !== 'end', atEnd = heads !== 'start';
    const a = [x1 + ux * inset, y1 + uy * inset], z = [x2 - ux * inset, y2 - uy * inset];
    // A filled, rounded head whose tip sits at (x, y), pointing along (dx, dy).
    const tip = (x, y, dx, dy) => {
      const px = -dy * head * 0.72, py = dx * head * 0.72;
      const bx = x - dx * head, by = y - dy * head;
      return `<path d="M${x},${y} L${bx + px},${by + py} L${bx - px},${by - py} Z"/>`;
    };
    // The shaft stops just inside each head, and stays round where there is none.
    const la = atStart ? head * 0.6 : 0, lz = atEnd ? head * 0.6 : 0;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'block-rail');
    svg.setAttribute('viewBox', `0 0 ${b.width} ${b.height}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.innerHTML = `<line x1="${a[0] + ux * la}" y1="${a[1] + uy * la}"`
      + ` x2="${z[0] - ux * lz}" y2="${z[1] - uy * lz}" stroke-width="${stroke}"/>`
      + `<g stroke-width="${head * 0.28}">`
      + (atEnd ? tip(z[0], z[1], ux, uy) : '')
      + (atStart ? tip(a[0], a[1], -ux, -uy) : '')
      + '</g>';
    return svg;
  }

  /**
   * Where a rail's or an anchor's arrow runs, in cell units: the longest run of
   * cells along the axis. Centring it on the block's box put it in the hollow of
   * an L, or on the seam between two rows. Ties go to the run through the most
   * surrounded cells — an L's elbow, a T's junction, as in `_centerCell`. A
   * full rectangle keeps the middle line of its box.
   */
  _axisSegment(b, horiz) {
    const has = (x, y) => b.cells.some(([p, q]) => p === x && q === y);
    if (b.cells.length === b.width * b.height) {
      return horiz
        ? { x1: 0, y1: b.height / 2, x2: b.width, y2: b.height / 2 }
        : { x1: b.width / 2, y1: 0, x2: b.width / 2, y2: b.height };
    }
    const at = (k, t) => (horiz ? [t, k] : [k, t]);
    const lines = horiz ? b.height : b.width, len = horiz ? b.width : b.height;
    let best = null;
    for (let k = 0; k < lines; k++) {
      let run = [], cur = [];
      for (let t = 0; t <= len; t++) {
        if (t < len && has(...at(k, t))) cur.push(t);
        else { if (cur.length > run.length) run = cur; cur = []; }
      }
      if (!run.length) continue;
      const hug = run.reduce((n, t) => {
        const [x, y] = at(k, t);
        return n + has(x - 1, y) + has(x + 1, y) + has(x, y - 1) + has(x, y + 1);
      }, 0);
      const score = run.length * 100 + hug;
      if (!best || score > best.score) best = { k, from: run[0], to: run[run.length - 1] + 1, score };
    }
    return horiz
      ? { x1: best.from, y1: best.k + 0.5, x2: best.to, y2: best.k + 0.5 }
      : { x1: best.k + 0.5, y1: best.from, x2: best.k + 0.5, y2: best.to };
  }

  /**
   * The cell to put a mark on when the block's centre falls outside the shape:
   * the ANGLE's cell, that is, the most surrounded one.
   *
   * Distance to the centre alone did not separate an L — its three cells are
   * equidistant — and returned whichever came first, hence the tip of an arm,
   * at the mercy of the order of `cells`. The most surrounded cell is an L's
   * elbow, a T's junction, the middle of a line: every time, the one the eye
   * reads as the centre of the shape. Distance to the centre now only breaks
   * ties.
   */
  _centerCell(b) {
    const occupied = (x, y) => b.cells.some(([p, q]) => p === x && q === y);
    const cx = (b.width - 1) / 2, cy = (b.height - 1) / 2;
    let best = b.cells[0], score = -Infinity;
    for (const [dx, dy] of b.cells) {
      const neighbours = occupied(dx, dy - 1) + occupied(dx, dy + 1)
        + occupied(dx - 1, dy) + occupied(dx + 1, dy);
      const s = neighbours - ((dx - cx) ** 2 + (dy - cy) ** 2) / 1000;
      if (s > score) { score = s; best = [dx, dy]; }
    }
    return best;
  }

  // --- Event replay --------------------------------------------------------

  async apply(events) {
    for (const e of events) {
      if (e.type === 'move') {
        const node = this.nodes.get(e.id);
        if (node) this._place(node, e.x, e.y);
        if (e.pressed) this._pressed(e.pressed);
      } else if (e.type === 'exit') {
        if (e.pressed) this._pressed(e.pressed);
        await this._exit(e);
      } else if (e.type === 'unlock') {
        this._unlock(e.id);
      }
    }
    this.refreshOneWay();
  }

  /** A plate just pressed: it pops, its gate lifts the veil. Released: the veil comes back by itself. */
  _pressed({ opened = [] } = {}) {
    for (const i of opened) {
      const pad = this.root.querySelector(`.plate[data-gate="${i}"]`);
      const gate = this.gateLayer.children[i];
      for (const n of [pad, gate]) {
        if (!n) continue;
        n.classList.remove('just-pressed');
        void n.offsetWidth;
        n.classList.add('just-pressed');
        setTimeout(() => n.classList.remove('just-pressed'), 900);
      }
    }
    this.refreshGates();
  }

  /**
   * A block leaving, in two beats: it swells for a fraction of a second (the
   * gesture's acknowledgement), then the gate SWALLOWS it — it stretches
   * towards the opening and thins out as it goes through — while a spray of
   * sparks bursts from the opening and the gate gulps shut behind it. This is
   * the game's only moment of reward: it has to be seen.
   *
   * The LAST block of the level leaves in slow motion (twice the time) with a
   * bigger burst, and hands over to `finale()`: a wave of light over the empty
   * grid, every gate lit at once, a soft firework in the realm's colours.
   *
   * `e.chain` (set by main.js from the audio's run of chained exits) adds
   * sparks: the run is felt in the burst, never spelled out as a number.
   */
  async _exit(e) {
    const node = this.nodes.get(e.id);
    if (!node) return;
    this.nodes.delete(e.id);
    const base = node.style.transform;
    const last = e.remaining === 0;
    const chain = e.chain || 1;
    const exitMs = last ? TIMING.EXIT * 2 : TIMING.EXIT;

    // The block exits mid-grab: its transitions are given back, having been cut
    // by the "grabbed" class so it would stick to the finger.
    node.classList.remove('grabbed');
    node.classList.add('exiting');
    node.style.transition = 'transform 0ms ease-out, opacity 0ms linear';
    node.style.transitionDuration = `${TIMING.POP}ms`;
    node.style.transform = `${base} scale(1.09)`;
    await wait(TIMING.POP);

    this._flashGate(e.gate);
    this._burst(e.gate, node, { last, chain });

    // Sucked in: longer along the exit axis, thinner across it, then gone.
    const k = (along, across) => (e.dx ? `scale(${along}, ${across})` : `scale(${across}, ${along})`);
    const toward = (d) => `translate3d(${e.dx * this.cell * d}px, ${e.dy * this.cell * d}px, 0)`;
    node.style.transition = 'none';
    setTimeout(() => this._gulp(e.gate), exitMs * 0.55);
    const done = play(node, [
      { transform: `${base} scale(1.09)`, opacity: 1 },
      { transform: `${base} ${toward(0.45)} ${k(1.24, 0.8)}`, opacity: 1, offset: 0.38 },
      { transform: `${base} ${toward(2.4)} ${k(0.6, 0.2)}`, opacity: 0 },
    ], { duration: exitMs, easing: 'cubic-bezier(.45,0,.85,.5)', fill: 'forwards' });
    if (reducedMotion() || document.hidden) await wait(exitMs);
    else await done;
    node.remove();
    if (last) this.finale();
  }

  /** The gate's element on the board. */
  _gateEl(gate) {
    return [...this.gateLayer.children].find((n) =>
      n.classList.contains(`gate-${gate.side}`) && n.classList.contains(`c${gate.color}`));
  }

  /** The gate closes on the block it has just let through: a small elastic gulp. */
  _gulp(gate) {
    const el = this._gateEl(gate);
    if (!el) return;
    const vertical = gate.side === 'top' || gate.side === 'bottom';
    const origin = { top: '50% 100%', bottom: '50% 0', left: '100% 50%', right: '0 50%' }[gate.side];
    const s = (v) => (vertical ? `1 ${v}` : `${v} 1`);
    el.style.transformOrigin = origin;
    play(el, [{ scale: s(1) }, { scale: s(1.5), offset: 0.35 }, { scale: s(0.86), offset: 0.7 }, { scale: s(1) }],
      { duration: 280, easing: 'ease-out' });
  }

  /** Centre of a gate, in board pixels. */
  _gateCenter(gate) {
    const middle = (gate.start + gate.length / 2) * this.cell;
    if (gate.side === 'top') return { x: middle, y: 0 };
    if (gate.side === 'bottom') return { x: middle, y: this.board.H * this.cell };
    if (gate.side === 'left') return { x: 0, y: middle };
    return { x: this.board.W * this.cell, y: middle };
  }

  /**
   * Ring + sparks at the gate, in the colour of the block that left. A chained
   * exit throws more sparks (capped); the last block, two rings and a wider,
   * fuller spray. Returns the tint used.
   */
  _burst(gate, source, { last = false, chain = 1 } = {}) {
    const { x, y } = this._gateCenter(gate);
    const tint = getComputedStyle(source).getPropertyValue('--tile') || 'currentColor';

    this._ring(x, y, tint, this.cell * 1.4, 0);
    if (last) this._ring(x, y, tint, this.cell * 2.3, 170);

    const normal = Math.atan2(
      gate.side === 'bottom' ? 1 : gate.side === 'top' ? -1 : 0,
      gate.side === 'right' ? 1 : gate.side === 'left' ? -1 : 0,
    );
    const count = last ? 26 : 10 + Math.min(chain - 1, 6) * 3;
    const reach = last ? 1.5 : 1;
    for (let i = 0; i < count; i++) {
      const angle = normal + (Math.random() - 0.5) * (last ? 2.8 : 2.1);
      const dist = this.cell * (0.7 + Math.random() * 1.5) * reach;
      this._spark(x, y, tint, angle, dist, this.cell * (0.12 + Math.random() * (last ? 0.2 : 0.14)), Math.random() * 70);
    }
    return tint;
  }

  _ring(x, y, tint, size, delay) {
    const ring = document.createElement('div');
    ring.className = 'ring';
    ring.style.setProperty('--tile', tint);
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    ring.style.width = ring.style.height = `${size}px`;
    ring.style.animationDelay = `${delay}ms`;
    this.fxLayer.appendChild(ring);
    setTimeout(() => ring.remove(), 580 + delay);
  }

  _spark(x, y, tint, angle, dist, size, delay) {
    const p = document.createElement('div');
    p.className = 'spark';
    p.style.setProperty('--tile', tint);
    p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.animationDelay = `${delay}ms`;
    p.style.width = p.style.height = `${size}px`;
    this.fxLayer.appendChild(p);
    setTimeout(() => p.remove(), 720 + delay);
  }

  _flashGate(gate) {
    const el = this._gateEl(gate);
    if (!el) return;
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 420);
  }

  /**
   * The grid is empty: a wave of light sweeps over it, every gate lights up at
   * once, then a soft firework in the realm's colours. Runs alongside the
   * victory arpeggio (main.js waits PAUSE_BEFORE_SUCCESS after the last exit).
   */
  finale() {
    if (reducedMotion() || document.hidden || !this.board) return;
    const sweep = document.createElement('div');
    sweep.className = 'sweep';
    this.fxLayer.appendChild(sweep);
    setTimeout(() => sweep.remove(), 900);

    setTimeout(() => {
      for (const g of this.gateLayer.children) {
        g.classList.remove('flash');
        void g.offsetWidth; // restart the animation if a gate was still flashing
        g.classList.add('flash');
        setTimeout(() => g.classList.remove('flash'), 520);
      }
    }, 200);

    const W = this.board.W * this.cell, H = this.board.H * this.cell;
    const spots = [[0.3, 0.35], [0.7, 0.3], [0.5, 0.68]];
    spots.forEach(([fx, fy], i) => setTimeout(() => {
      if (!this.fxLayer.isConnected) return;
      const x = W * (fx + (Math.random() - 0.5) * 0.12);
      const y = H * (fy + (Math.random() - 0.5) * 0.12);
      const tint = `var(--c${(i * 2 + Math.floor(Math.random() * 2)) % 6})`;
      this._ring(x, y, tint, this.cell * 1.2, 0);
      for (let k = 0; k < 14; k++) {
        const angle = (k / 14) * Math.PI * 2 + Math.random() * 0.3;
        this._spark(x, y, tint, angle, this.cell * (0.8 + Math.random() * 0.7), this.cell * (0.1 + Math.random() * 0.1), Math.random() * 60);
      }
    }, 430 + i * 200));
  }

  _unlock(id) {
    const node = this.nodes.get(id);
    if (!node) return;
    node.classList.remove('k-locked');
    node.classList.add('k-normal', 'unlocking');
    // The block is ordinary again: its lock mark has nothing left to say.
    node.querySelector('.block-mark')?.remove();
    node.querySelector('.block-cond')?.remove();
    setTimeout(() => node.classList.remove('unlocking'), TIMING.UNLOCK);
  }

  /**
   * The "symbols" option has just changed: blocks and gates are rebuilt.
   * Adding them on the fly would duplicate, in a second branch, the logic that
   * decides their mark — rebuilding costs a few milliseconds and cannot drift.
   */
  refreshGlyphs() {
    if (!this.board) return;
    this.blockLayer.replaceChildren();
    this.nodes.clear();
    for (const b of this.board.blocks.values()) this._createBlock(b);
    this._drawGates();
  }

  /** Move refused: a small shake, so the failure is legible. */
  bump(id) {
    const node = this.nodes.get(id);
    if (!node || node.classList.contains('bumping')) return;
    node.classList.add('bumping');
    setTimeout(() => node.classList.remove('bumping'), TIMING.BUMP * 2);
  }

  /**
   * Refreshes the lock labels. The countdown must go down with every block
   * cleared: that is what makes the condition legible mid-game.
   */
  refreshLocks() {
    for (const [id, node] of this.nodes) {
      const b = this.board.blocks.get(id);
      if (b && b.kind === KIND.LOCKED) this._updateLock(node, b);
    }
  }

  _updateLock(node, b) {
    const counter = node.querySelector('.lock-count');
    if (!counter) return;
    // A colour seal has no countdown to show: it carries the glyph of the
    // colour it waits for, and the player counts what is left on screen.
    // A key lock shows the key it waits for, not a countdown.
    if (b.condition?.type === 'block') {
      const open = this.board.conditionMet(b);
      counter.innerHTML = open ? '' : PADLOCK_SVG;
      counter.classList.remove('lock-color');
      counter.classList.toggle('lock-padlock', !open);
      node.classList.toggle('lock-open', open);
      return;
    }
    if (b.condition?.type === 'color') {
      // A dot of the awaited colour rather than its glyph: families are now
      // read by colour alone, and the condition must read the same way.
      const open = this.board.conditionMet(b);
      counter.textContent = '';
      counter.classList.toggle('lock-color', !open);
      counter.style.setProperty('--expected', `var(--c${b.condition.color})`);
      node.classList.toggle('lock-open', open);
      return;
    }
    const left = this.board.remainingBeforeUnlock(b);
    counter.textContent = left > 0 ? left : '';
    node.classList.toggle('lock-open', left === 0);
  }

  /**
   * A shuttered gate's countdown: the blocks still to leave before it opens,
   * dimmed while it is closed, the number gone once it is open.
   */
  _shutter(el, g) {
    const left = g.opensAfter - this.board.exited.length;
    el.classList.toggle('gate-shut', left > 0);
    let wait = el.querySelector('.gate-wait');
    if (left <= 0) { wait?.remove(); return; }
    if (!wait) {
      wait = document.createElement('b');
      wait.className = 'gate-wait';
      el.appendChild(wait);
    }
    wait.textContent = left;
    wait.title = t('gate.shut', { n: left });
  }

  /**
   * Refreshes what the gates show after a move: remaining capacities, and the
   * countdown of shuttered gates — which used to be drawn once and never
   * updated, so a late gate stayed dim on its first number all level long.
   */
  refreshGates() {
    const nodes = this.gateLayer.querySelectorAll('.gate');
    this.board.gates.forEach((g, i) => {
      const el = nodes[i];
      if (!el) return;
      this._dress(el, g);
      if (g.opensAfter) this._shutter(el, g);
      const gauge = el.querySelector('.gate-cap');
      if (!gauge) return;
      gauge.textContent = g.capacity;
      el.classList.toggle('gate-full', g.capacity <= 0);
    });
  }

  /** Removes a block from the board (hammer). */
  async removeBlock(id) {
    const node = this.nodes.get(id);
    if (!node) return;
    node.classList.add('smashed');
    this.nodes.delete(id);
    this.refreshOneWay();
    await wait(TIMING.EXIT);
    node.remove();
  }

  /** Rebuilds the display from the board's state (undo). */
  resync() {
    this.clearGhost();
    const board = this.board;
    for (const [id, node] of [...this.nodes]) {
      if (!board.blocks.has(id)) { node.remove(); this.nodes.delete(id); }
    }
    for (const b of board.blocks.values()) {
      if (!this.nodes.has(b.id)) this._createBlock(b);
      else this._place(this.nodes.get(b.id), b.x, b.y);
    }
    this.refreshLocks();
    this.refreshOneWay();
  }

  /**
   * The hint, shown as the move itself: a see-through copy of the block
   * travels its route cell by cell — and out through the gate when the hint is
   * an exit, or settles on the spot when it is a park. Three passes, then it
   * goes; the first touch on the board clears it (`clearGhost`). Under reduced
   * motion it simply waits at the destination.
   */
  ghost(id, path, gate) {
    this.clearGhost();
    const node = this.nodes.get(id);
    const b = this.board.blocks.get(id);
    if (!node || !b || !path?.length) return;
    const el = node.cloneNode(true);
    el.classList.remove('grabbed', 'exiting');
    el.classList.add('ghost');
    el.removeAttribute('data-id');
    el.setAttribute('aria-hidden', 'true');
    this.blockLayer.appendChild(el);

    const c = this.cell;
    const at = ({ x, y }) => `translate3d(${x * c}px, ${y * c}px, 0)`;
    const points = path.slice();
    if (gate) {
      // Out by the block's own length, plus a little: clear of the wall.
      const [dx, dy] = GHOST_SIDES[gate];
      const last = points[points.length - 1];
      const far = (dx ? b.width : b.height) + 0.4;
      points.push({ x: last.x + dx * far, y: last.y + dy * far });
    }
    const end = points[points.length - 1];
    this._ghost = { el, anim: null };

    if (reducedMotion()) {
      el.style.transform = at(path[path.length - 1]);   // on the board, even for an exit
      el.style.opacity = '0.55';
      const timer = setTimeout(() => this.clearGhost(el), 2600);
      this._ghost.stop = () => clearTimeout(timer);
      return;
    }

    // A pass: fade in on the block, travel, then either rest on the spot and
    // fade (park) or glide out through the gate while fading (exit); then a
    // breath before the next pass.
    const steps = Math.max(1, path.length - 1);
    const T = { in: 240, cell: 190, rest: 650, out: 380, gap: 450 };
    const travel = path.length > 1 ? steps * T.cell : 0;
    const total = T.in + travel + (gate ? T.out : T.rest + T.out) + T.gap;
    const o = (ms) => ms / total;
    const shown = 0.62;
    const kf = [{ offset: 0, transform: at(path[0]), opacity: 0 },
      { offset: o(T.in), transform: at(path[0]), opacity: shown, easing: 'ease-in-out' }];
    path.slice(1).forEach((p, i) => {
      kf.push({ offset: o(T.in + (travel * (i + 1)) / steps), transform: at(p), opacity: shown,
        easing: i === path.length - 2 ? 'ease-out' : 'linear' });
    });
    let t = T.in + travel;
    if (gate) {
      kf.push({ offset: o(t += T.out), transform: at(end), opacity: 0 });
    } else {
      kf.push({ offset: o(t += T.rest), transform: at(end), opacity: shown });
      kf.push({ offset: o(t += T.out), transform: at(end), opacity: 0 });
    }
    kf.push({ offset: 1, transform: at(end), opacity: 0 });
    const anim = el.animate(kf, { duration: total, iterations: 3, fill: 'forwards' });
    this._ghost.anim = anim;
    anim.finished.then(() => this.clearGhost(el), () => {});
  }

  /** Removes the hint's ghost — a touch on the board, an undo, a new level. */
  clearGhost(only = null) {
    const g = this._ghost;
    if (!g || (only && g.el !== only)) return;
    this._ghost = null;
    g.stop?.();
    g.anim?.cancel();
    g.el.remove();
  }

  /**
   * The block has just come up against a wall or another block: a small
   * elastic squash along the way it was going (~130 ms). `afterMove` delays it
   * until the slide that brought it there has landed.
   */
  squash(id, dx, dy, afterMove = false) {
    const node = this.nodes.get(id);
    if (!node) return;
    const b = node.classList.contains('grabbed') ? 1.04 : 1;
    const s = (along, across) => (dx ? `${b * along} ${b * across}` : `${b * across} ${b * along}`);
    play(node, [
      { scale: `${b} ${b}` }, { scale: s(0.93, 1.05), offset: 0.4 },
      { scale: s(1.02, 0.99), offset: 0.75 }, { scale: `${b} ${b}` },
    ], { duration: 130, delay: afterMove ? TIMING.MOVE * 0.6 : 0, easing: 'ease-out' });
  }

  setGrabbed(id, on) {
    const node = this.nodes.get(id);
    if (!node) return;
    node.classList.toggle('grabbed', on);
    if (!on) {
      // End of the gesture: the overhang is cleared and the block gets its
      // transition back.
      const b = this.board.blocks.get(id);
      if (b) this._place(node, b.x, b.y);
    }
  }

  /**
   * Overhang of the block towards the finger, as a fraction of a cell.
   *
   * The block moves cell by cell, but the finger is continuous. Without this
   * offset the motion looks jerky; with it, the block follows the finger and
   * visibly bumps into whatever is blocking it.
   */
  setLean(id, lx, ly) {
    const node = this.nodes.get(id);
    const b = this.board.blocks.get(id);
    if (!node || !b) return;
    const max = 0.3;
    const cx = Math.max(-max, Math.min(max, lx)) * this.cell;
    const cy = Math.max(-max, Math.min(max, ly)) * this.cell;
    node.style.transform = `translate3d(${b.x * this.cell + cx}px, ${b.y * this.cell + cy}px, 0)`;
  }

  // --- Hit testing ---------------------------------------------------------

  /**
   * Top-left corner of the GRID on screen. The board's wall is a CSS border
   * (`.board`, `var(--wall)`), and `getBoundingClientRect()` includes it: the
   * cells start `clientLeft`/`clientTop` further in. Measured from the outer
   * edge, every touch was read a quarter of a cell up and to the left.
   */
  _origin() {
    const r = this.root.getBoundingClientRect();
    return { left: r.left + this.root.clientLeft, top: r.top + this.root.clientTop };
  }

  /** Position in cells, as a continuous value — used to follow the finger. */
  cellFromPointFloat(clientX, clientY) {
    const o = this._origin();
    return { x: (clientX - o.left) / this.cell, y: (clientY - o.top) / this.cell };
  }

  /** Grid cell under a screen point (may fall out of bounds). */
  cellFromPoint(clientX, clientY) {
    const f = this.cellFromPointFloat(clientX, clientY);
    return { x: Math.floor(f.x), y: Math.floor(f.y) };
  }

  /**
   * The cell under a point, with a catch-up: a finger that just misses a block
   * — empty cell, wall, gate — falls back on the neighbouring cell if it is
   * very close. The block itself does not grow, only its grab zone spills over.
   */
  blockIdFromPoint(clientX, clientY) {
    const at = (x, y) => (this.board.inside(x, y) ? this.board.blockAt(x, y)?.id : undefined);

    const f = this.cellFromPointFloat(clientX, clientY);
    const cx = Math.floor(f.x), cy = Math.floor(f.y);
    let id = at(cx, cy);
    if (id !== undefined) return id;

    const rx = f.x - cx, ry = f.y - cy;
    const dx = rx < GRAB_MARGIN ? -1 : rx > 1 - GRAB_MARGIN ? 1 : 0;
    const dy = ry < GRAB_MARGIN ? -1 : ry > 1 - GRAB_MARGIN ? 1 : 0;
    if (dx && (id = at(cx + dx, cy)) !== undefined) return id;
    if (dy && (id = at(cx, cy + dy)) !== undefined) return id;
    if (dx && dy && (id = at(cx + dx, cy + dy)) !== undefined) return id;
    return null;
  }
}

/**
 * Label for an unlock condition. Given a board, we show what is LEFT to do
 * rather than the raw condition: "2 to go" makes sense mid-game, "3 cleared"
 * asks the player to count.
 */
export function conditionLabel(condition, board = null) {
  if (!condition) return '';
  if (condition.type === 'exits') {
    if (!board) return t('lock.exits', { n: condition.count });
    const left = Math.max(0, condition.count - board.exited.length);
    return left === 0 ? t('lock.open') : t('lock.left', { n: left });
  }
  if (condition.type === 'block') return '◈';
  const name = colorName(condition.color);
  if (!board) return t('lock.color.done', { color: name });
  const left = [...board.blocks.values()].filter((b) => b.color === condition.color).length;
  return left === 0 ? t('lock.open') : t('lock.color.left', { n: left, color: name });
}
