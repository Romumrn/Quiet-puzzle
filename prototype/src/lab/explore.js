/**
 * Lab search — solve and probe a level on the game's REAL `Board`.
 *
 * The production search (`prototype/src/core/rush/`) is a compact copy of the
 * rules, fast enough for hundreds of thousands of states, and it does not know
 * the lab's new mechanics (plates, resting gates, chameleon gates). Teaching it costs days; to
 * see whether a mechanic is worth that, this walks the real rules instead, slowly
 * (a few thousand positions a second).
 *
 * Three questions, which the production solver cannot answer for these rules:
 *
 *  - `solve`: the fewest GESTURES that clear the board (a gesture = one block
 *    carried anywhere it can go, or out of a gate — the game's own count). A-star, with
 *    "blocks left" as the bound: every gesture takes out at most one block.
 *  - `probeDead`: can a player paint themselves into a corner? THE question for a
 *    game with no defeat. Proving it means visiting every reachable position, which
 *    even a 5×5 board makes too many, so it SAMPLES: random plays that like to take
 *    exits (the irreversible step, where a corner is made), and from every position
 *    they pass through a search that either finds a win (alive), runs out of
 *    positions to try (dead: its whole reachable region holds no win), or gives up
 *    (unknown). A position that is lost has a small region — it is stuck — so it
 *    runs out quickly; one that can still be won is found quickly. `dead > 0` is a
 *    proof; `dead === 0` is strong evidence, not a proof — and says so.
 *  - `explore`: the exhaustive version, for the boards small enough to hold.
 *
 * A position is where every block stands, plus, for each resting gate, how many
 * gestures it still has to wait, plus — with a chameleon gate — the colour of the last
 * block that left. A plate adds nothing: it is open while a block
 * stands on it, which the positions already say.
 */

import { Board } from '../core/board.js';
import { KIND } from '../core/block.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function makeLab(level) {
  const board = new Board({ ...level, timeLimit: 99999, moveLimit: 99999, starDrags: [0, 0] });
  const all = [...board.blocks.values()];
  const n = all.length;
  const W = board.W;
  const playable = all.map((b) => b.kind !== KIND.WALL);
  // The gates that remember something between gestures: a resting gate holds how
  // many gestures it still has to wait and how often it has been used. A plate holds
  // nothing — it is read off where the blocks stand.
  const resting = board.gates.map((g, i) => (g.rest ? i : -1)).filter((i) => i >= 0);
  const usesMod = resting.map((i) => [].concat(board.gates[i].rest).length);
  // A chameleon gate wears the colour of the last block that left: one more number.
  const chameleon = board.gates.some((g) => g.chameleon);

  // A state is `n` positions (-1 = gone), then (wait, uses mod length) per resting gate.
  const keyOf = (s) => s.join(',');
  const put = (s) => {
    board.blocks.clear();
    board.exited = [];
    all.forEach((b, i) => {
      if (s[i] >= 0) { b.x = s[i] % W; b.y = (s[i] / W) | 0; board.blocks.set(b.id, b); }
      else board.exited.push(b.id);
    });
    resting.forEach((gi, k) => {
      const g = board.gates[gi];
      g.cool = s[n + 2 * k]; g.uses = s[n + 2 * k + 1]; g.restK = 0;
    });
    if (chameleon) board.lastColor = s[s.length - 1] < 0 ? null : s[s.length - 1];
    board._reindex();
    board._press();
  };
  /** The position as it stands after one counted gesture: every wait goes down by one. */
  const read = (gesture) => {
    const s = all.map((b) => (board.blocks.has(b.id) ? b.y * W + b.x : -1));
    resting.forEach((gi, k) => {
      const g = board.gates[gi];
      s.push(gesture && g.cool > 0 ? g.cool - 1 : g.cool, g.uses % usesMod[k]);
    });
    // Read through the board's own rule: a colour no block is left to use counts as none.
    if (chameleon) s.push(board.lastColor !== null && board._colourLeft(board.lastColor) ? board.lastColor : -1);
    return s;
  };
  const isGoal = (s) => all.every((b, i) => s[i] < 0 || !playable[i]);
  const left = (s) => { let c = 0; for (let i = 0; i < n; i++) if (s[i] >= 0 && playable[i]) c++; return c; };

  /**
   * Every position one gesture away: [{ s, exit }], each once. A gesture is one block
   * carried anywhere it can go, or out of a gate; the game counts it once and the
   * waits of the resting gates go down by one.
   */
  function successors(s) {
    const out = [];
    const sk = keyOf(s);
    const have = new Set([sk]);
    put(s);
    for (let i = 0; i < n; i++) {
      const b = all[i];
      if (s[i] < 0 || !board.canMove(b)) continue;
      // Everywhere THIS block can be carried in one gesture: a walk over its own
      // positions, the others standing still. The gates do not change during it.
      // `par` remembers where each position was reached from: the route, for the hint.
      const par = new Map([[s[i], null]]);
      const route = (pos) => {
        const cells = [];
        for (let q = pos; q !== null; q = par.get(q)) cells.push({ x: q % W, y: (q / W) | 0 });
        return cells.reverse();
      };
      const frontier = [{ x: s[i] % W, y: (s[i] / W) | 0 }];
      while (frontier.length) {
        const at = frontier.pop();
        const atPos = at.y * W + at.x;
        for (const [dx, dy] of DIRS) {
          put(s);
          b.x = at.x; b.y = at.y; board._reindex(); board._press();
          const r = board.step(b.id, dx, dy);
          if (!r.ok) continue;
          const next = read(true);
          if (r.event.type === 'exit') {
            const k = keyOf(next);
            if (!have.has(k)) { have.add(k); out.push({ s: next, exit: true, id: b.id, path: route(atPos), gate: r.event.gate.side }); }
            continue;
          }
          const pos = b.y * W + b.x;
          if (par.has(pos)) continue;
          par.set(pos, atPos);
          frontier.push({ x: b.x, y: b.y });
          const k = keyOf(next);
          if (!have.has(k)) { have.add(k); out.push({ s: next, exit: false, id: b.id, path: route(pos), gate: null }); }
        }
      }
    }
    return out;
  }

  /**
   * A-star from `from`, weighted or not. `weight` 1 is optimal; higher finds a win sooner
   * and may not be the shortest. `exhausted` means the whole region reachable
   * from `from` was visited without finding a win — the position is lost.
   */
  function* searchSteps(from, { cap = 20000, weight = 1, track = false } = {}) {
    const heap = [];
    const push = (item) => {
      heap.push(item);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p].f <= heap[i].f) break;
        [heap[p], heap[i]] = [heap[i], heap[p]]; i = p;
      }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < heap.length && heap[l].f < heap[m].f) m = l;
          if (r < heap.length && heap[r].f < heap[m].f) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
        }
      }
      return top;
    };
    const best = new Map([[keyOf(from), 0]]);
    const par = new Map();   // position -> { p: where it came from, via: the gesture }
    const startKey = keyOf(from);
    push({ s: from, g: 0, f: weight * left(from) });
    let expanded = 0;
    while (heap.length) {
      const { s, g } = pop();
      if (best.get(keyOf(s)) < g) continue;
      if (isGoal(s)) {
        // The whole way out, from `from` to the goal: the hint keeps it, so that following it step by
        // step never starts a new search that could pick another way (and, one step later, turn back).
        let first = null;
        const plan = [];
        if (track) {
          for (let k = keyOf(s); par.has(k); k = par.get(k).p) plan.unshift({ key: k, via: par.get(k).via });
          first = plan[0]?.via ?? null;
        }
        return { found: true, gestures: g, expanded, exhausted: false, first, plan, startKey };
      }
      if (expanded && expanded % 25 === 0) yield expanded;   // the page lets itself breathe here
      if (++expanded > cap) return { found: false, gestures: Infinity, expanded, exhausted: false };
      for (const via of successors(s)) {
        const t = via.s;
        const k = keyOf(t);
        if (best.has(k) && best.get(k) <= g + 1) continue;
        best.set(k, g + 1);
        if (track) par.set(k, { p: keyOf(s), via });
        push({ s: t, g: g + 1, f: g + 1 + weight * left(t) });
      }
    }
    return { found: false, gestures: Infinity, expanded, exhausted: true };
  }

  /** The whole search at once, for the tools. */
  function search(from, opts) {
    const it = searchSteps(from, opts);
    for (;;) { const r = it.next(); if (r.done) return r.value; }
  }

  /** The position the board in play is in, as this search reads it. */
  function stateOfBoard(live) {
    const s = all.map((b) => (live.blocks.has(b.id) ? live.blocks.get(b.id).y * W + live.blocks.get(b.id).x : -1));
    resting.forEach((gi) => {
      const g = live.gates[gi];
      s.push(g.cool, g.uses % [].concat(g.rest).length);
    });
    if (chameleon) s.push(live.lastColor !== null && live._colourLeft(live.lastColor) ? live.lastColor : -1);
    return s;
  }

  return { board, all, n, keyOf, read, put, isGoal, left, successors, search, searchSteps, stateOfBoard };
}

/** The level's own starting position, as the lab reads it. */
function startOf(lab, level) {
  const W = level.width;
  const s = lab.all.map((b) => b.y * W + b.x);
  for (let k = 0; k < lab.board.gates.filter((g) => g.rest).length; k++) s.push(0, 0);
  if (lab.board.gates.some((g) => g.chameleon)) s.push(-1);
  return s;
}

/**
 * The fewest gestures that clear this level, or `found: false` if the search gave
 * up. `exact` is false when only the weighted search found it (an upper bound).
 */
export function solve(level, { cap = 40000 } = {}) {
  const lab = makeLab(level);
  const start = startOf(lab, level);
  const r = lab.search(start, { cap, weight: 1 });
  if (r.found) return { found: true, gestures: r.gestures, exact: true, expanded: r.expanded };
  if (r.exhausted) return { found: false, lost: true, expanded: r.expanded };
  const w = lab.search(start, { cap, weight: 3 });
  return { found: w.found, gestures: w.gestures, exact: false, expanded: r.expanded + w.expanded };
}

/**
 * Plays at random from the start and checks every position it passes through.
 * @returns {{dead:number, unknown:number, alive:number, probed:number}}
 */
export function probeDead(level, { plays = 40, length = 24, cap = 6000, rng = Math.random, deadline = Infinity } = {}) {
  const lab = makeLab(level);
  const start = startOf(lab, level);
  const verdict = new Map();
  const out = { dead: 0, unknown: 0, alive: 0, probed: 0, example: null };
  const classify = (s) => {
    const k = lab.keyOf(s);
    if (verdict.has(k)) return verdict.get(k);
    const r = lab.search(s, { cap, weight: 3 });
    const v = r.found ? 'alive' : r.exhausted ? 'dead' : 'unknown';
    verdict.set(k, v);
    out[v]++; out.probed++;
    if (v === 'dead' && !out.example) out.example = s;
    return v;
  };
  for (let play = 0; play < plays && Date.now() < deadline; play++) {
    let s = start;
    for (let step = 0; step < length && !lab.isGoal(s); step++) {
      const next = lab.successors(s);
      if (!next.length) break;
      // Exits are where a corner gets made: take one half the time it is offered.
      const exits = next.filter((x) => x.exit);
      const choice = exits.length && rng() < 0.5 ? exits[Math.floor(rng() * exits.length)] : next[Math.floor(rng() * next.length)];
      s = choice.s;
      if (choice.exit || step % 4 === 3) classify(s);
      if (verdict.get(lab.keyOf(s)) === 'dead') break;
    }
  }
  return out;
}
