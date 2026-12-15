/**
 * The search engine for the NEW worlds — the rules of the lab, over flat arrays.
 *
 * `prototype/src/core/rush/engine.js` (the engine that built the first thousand levels) rests on one
 * idea: an exit is always safe to take at once, so the search only branches on PARKS. That stops
 * being true with the new mechanics — a resting gate, a plate and a chameleon gate make the next
 * exit depend on what came before — so this engine branches on exits as well. It does not touch the
 * old one: it borrows its geometry (`blockMasks`: where a block can stand, step, leave) and adds the
 * rules on top.
 *
 * What it mirrors, and where in `Board` (change one, change both; `parity.mjs` and `build.js`
 * replay on the real `Board` and refuse any disagreement):
 *  - STRICT EXIT (`pathClearOut`): a block leaves only if every one of its cells has a clear run to
 *    the edge. The new worlds always use it.
 *  - RESTING GATE (`gate.rest = [k, …]`): after an exit it shuts for k gestures, k in turn from the
 *    list; EVERY gesture that moves something cools it (`endGesture`).
 *  - PLATE (`gate.plate = {x, y}`): the gate is open only while a block — the mover included —
 *    stands on that cell (`_press`).
 *  - CHAMELEON (`gate.chameleon`): wears the colour of the last block that left, as long as a block
 *    of that colour is left, else its own (`gateColors`).
 *  - conditions of locked blocks, one-way cells, rails, anchors, jokers: as in the old engine.
 * Not supported (the new worlds never mix them): capacity, late gates, shared gates, sliders.
 *
 * A state is an Int16Array: the position of every block (-1 = gone), then, per resting gate,
 * (gestures left to wait, uses mod length), then, if any gate is a chameleon, the colour of the last
 * block that left (-1: none, or none of that colour left). The lab's `explore.js` keys positions the
 * same way, which is what lets the two be compared state for state.
 */

import { blockMasks, DIRS, colorsOf } from './engine.js';

export { DIRS, colorsOf };

// The table of best costs, shared by every engine (one search at a time): open addressing over
// typed arrays, cleared by a generation stamp instead of by filling. A Map keyed by a 52-bit
// float was the second cost of the search after the states themselves.
const TB = 22;
const TA = new Int32Array(1 << TB), TBb = new Int32Array(1 << TB), TG = new Int16Array(1 << TB), TS = new Uint32Array(1 << TB);
let tgen = 0, tcount = 0;
const TMASK = (1 << TB) - 1;
/** Slot of the key (a,b); `TS[slot] !== tgen` means it is free. */
const slotOf = (a, b) => {
  let h = (Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b)) >>> 0;
  for (h &= TMASK; TS[h] === tgen && (TA[h] !== a || TBb[h] !== b); h = (h + 1) & TMASK);
  return h;
};


/**
 * The same board with every new mechanic taken OUT, so that every play of the real board is also a play
 * of this one: a resting gate always open, a plate gate always open, a chameleon gate open to every
 * colour. Its fewest gestures can only be smaller than the real board's — a LOWER BOUND — and, with
 * none of the mechanics left, `exactNormalize` holds: the search is exact and as quick as the old
 * generator's. Use with `makeEngine(relaxCtx(ctx), { relaxed: true })`.
 */
export function relaxCtx(ctx) {
  const all = [...new Set(ctx.blocks.filter((b) => b.kind !== 'wall').flatMap(colorsOf))];
  const gates = ctx.gates.map(({ rest, plate, chameleon, ...g }) => (chameleon ? { ...g, colors: all.length ? all : [g.color] } : g));
  return { ...ctx, gates };
}

/** @param ctx { W, H, gates, blocks, arrows, hasArrows } — the old engine's context, gates with rest/plate/chameleon */
export function makeEngine(ctx, { relaxed = false } = {}) {
  const { W, H, blocks, gates } = ctx;
  const n = blocks.length;
  const N = W * H;
  for (const g of gates) {
    if (g.capacity !== undefined || g.opensAfter || (g.colors && !relaxed)) throw new Error('neuf/engine: capacity, late and shared gates are not supported');
  }
  if (blocks.some((b) => b.kind === 'slide')) throw new Error('neuf/engine: sliders are not supported');

  // The old engine's geometry, with a chameleon gate listed for every block that could ever fit it.
  const ALL = [...new Set(blocks.filter((b) => b.kind !== 'wall').flatMap(colorsOf))];
  const mctx = { ...ctx, gates: gates.map((g) => (g.chameleon ? { ...g, colors: ALL.length ? ALL : [g.color] } : g)) };
  const M = blocks.map((_, i) => blockMasks(mctx, i));

  // Strict exit: the cells a block must find free, from where it stands to the edge, own cells aside.
  const runLo = blocks.map(() => new Int32Array(N * 4));
  const runHi = blocks.map(() => new Int32Array(N * 4));
  blocks.forEach((b, i) => {
    const m = M[i];
    for (let p = 0; p < N; p++) {
      const x = p % W, y = (p / W) | 0;
      for (let d = 0; d < 4; d++) {
        if (m.step[p * 4 + d] !== -2) continue;
        let lo = 0, hi = 0;
        const [dx, dy] = DIRS[d];
        for (const [cx, cy] of b.cells) {
          for (let nx = x + cx + dx, ny = y + cy + dy; nx >= 0 && ny >= 0 && nx < W && ny < H; nx += dx, ny += dy) {
            const c = ny * W + nx;
            if (c < 32) lo |= 1 << c; else hi |= 1 << (c - 32);
          }
        }
        runLo[i][p * 4 + d] = lo & ~m.lo[p];
        runHi[i][p * 4 + d] = hi & ~m.hi[p];
      }
    }
  });

  const restGates = gates.map((g, k) => (g.rest ? k : -1)).filter((k) => k >= 0);
  const restList = restGates.map((k) => [].concat(gates[k].rest));
  const restSlot = new Int16Array(gates.length).fill(-1);   // gate -> slot of its (cool, uses)
  restGates.forEach((k, r) => { restSlot[k] = n + 2 * r; });
  const hasChameleon = gates.some((g) => g.chameleon);
  const lastSlot = n + 2 * restGates.length;
  const size = lastSlot + (hasChameleon ? 1 : 0);

  const plateLo = new Int32Array(gates.length), plateHi = new Int32Array(gates.length);
  gates.forEach((g, k) => {
    if (!g.plate) return;
    const c = g.plate.y * W + g.plate.x;
    if (c < 32) plateLo[k] = 1 << c; else plateHi[k] = 1 << (c - 32);
  });

  // The blocks that carry a colour, for "is a block of that colour left" (jokers and walls do not count).
  const carriers = new Map();
  blocks.forEach((b, i) => {
    if (b.kind === 'wall' || b.kind === 'joker') return;
    for (const c of colorsOf(b)) { if (!carriers.has(c)) carriers.set(c, []); carriers.get(c).push(i); }
  });
  const colourLeft = (s, c) => (carriers.get(c) || []).some((i) => s[i] >= 0);

  const playable = blocks.map((b, i) => i).filter((i) => blocks[i].kind !== 'wall');
  const isGoal = (s) => playable.every((i) => s[i] < 0);
  const left = (s) => { let c = 0; for (const i of playable) if (s[i] >= 0) c++; return c; };
  const outOf = (s) => { let c = 0; for (let i = 0; i < n; i++) if (s[i] < 0) c++; return c; };
  const keyOf = (s) => String.fromCharCode.apply(null, s);

  /** Board.conditionMet / Board.canMove */
  function canMove(s, i) {
    const b = blocks[i];
    if (b.kind === 'wall') return false;
    if (b.kind !== 'locked') return true;
    const c = b.condition;
    if (!c) return true;
    if (c.type === 'exits') return outOf(s) >= c.count;
    if (c.type === 'color') { for (let j = 0; j < n; j++) if (s[j] >= 0 && blocks[j].color === c.color) return false; return true; }
    if (c.type === 'block') return s[c.index] < 0;
    return true;
  }

  /** Board._gateFor, among the gates that can take this block here: the first one that is open and fits. */
  function gateFor(s, i, list, p, oLo, oHi) {
    const b = blocks[i], m = M[i];
    for (const k of list) {
      const g = gates[k];
      if (g.rest && s[restSlot[k]] > 0) continue;
      if (g.plate && !((plateLo[k] & (oLo | m.lo[p])) || (plateHi[k] & (oHi | m.hi[p])))) continue;
      if (g.chameleon && b.kind !== 'joker') {
        const c = s[lastSlot];
        const wears = c >= 0 && colourLeft(s, c) ? c : g.color;
        if (!colorsOf(b).includes(wears)) continue;
      }
      return k;
    }
    return -1;
  }

  const seen = new Uint32Array(N);
  let stamp = 0;

  /**
   * Where block `i` can go in ONE gesture: `cells` (positions) and `exits` (one per gate:
   * `{ p, d, gate }`, the position it leaves from). Others stand still. `oc` = occupied bits.
   */
  function reach(s, i, oc) {
    const out = { cells: [], exits: [] };
    if (s[i] < 0 || !canMove(s, i)) return out;
    const m = M[i];
    const p0 = s[i];
    const oLo = oc.lo & ~m.lo[p0], oHi = oc.hi & ~m.hi[p0];
    if (++stamp === 0xffffffff) { seen.fill(0); stamp = 1; }
    seen[p0] = stamp;
    const queue = [p0];
    const done = [];
    for (let q = 0; q < queue.length; q++) {
      const p = queue[q];
      for (let d = 0; d < 4; d++) {
        const st = m.step[p * 4 + d];
        if (st === -1) continue;
        if ((m.clrLo[p * 4 + d] & oLo) !== 0 || (m.clrHi[p * 4 + d] & oHi) !== 0) continue;
        if (st === -2) {
          if ((runLo[i][p * 4 + d] & oLo) !== 0 || (runHi[i][p * 4 + d] & oHi) !== 0) continue;
          const g = gateFor(s, i, m.gates[p * 4 + d], p, oLo, oHi);
          if (g >= 0 && !done.includes(g)) { done.push(g); out.exits.push({ p, d, gate: g }); }
          continue;
        }
        const np = m.next[p * 4 + d];
        if (seen[np] !== stamp) { seen[np] = stamp; queue.push(np); out.cells.push(np); }
      }
    }
    return out;
  }

  function occBits(s) {
    let lo = 0, hi = 0;
    for (let i = 0; i < n; i++) if (s[i] >= 0) { lo |= M[i].lo[s[i]]; hi |= M[i].hi[s[i]]; }
    return { lo, hi };
  }

  /** What one gesture does to the rest of the position: every wait goes down, the colour is read afresh. */
  function settle(t) {
    for (const k of restGates) if (t[restSlot[k]] > 0) t[restSlot[k]]--;
    if (hasChameleon && t[lastSlot] >= 0 && !colourLeft(t, t[lastSlot])) t[lastSlot] = -1;
  }

  /** The position after block `i` has left through `gate` (before `settle`). */
  function exitInto(t, i, gate) {
    t[i] = -1;
    const k = restSlot[gate];
    if (k >= 0) {
      const list = restList[restGates.indexOf(gate)];
      t[k] = list[t[k + 1] % list.length] + 1;
      t[k + 1] = (t[k + 1] + 1) % list.length;
    }
    if (hasChameleon) t[lastSlot] = colorsOf(blocks[i])[0];
  }

  /** Every position one gesture away: `{ s, exit, i, p (where it stands / leaves from), to, gate, d }`. */
  function successors(s) {
    const out = [];
    const oc = occBits(s);
    for (let i = 0; i < n; i++) {
      if (s[i] < 0) continue;
      const r = reach(s, i, oc);
      for (const to of r.cells) {
        const t = Int16Array.from(s);
        t[i] = to;
        settle(t);
        out.push({ s: t, exit: false, i, p: s[i], to, gate: -1, d: -1 });
      }
      for (const e of r.exits) {
        const t = Int16Array.from(s);
        exitInto(t, i, e.gate);
        settle(t);
        out.push({ s: t, exit: true, i, p: e.p, to: -1, gate: e.gate, d: e.d });
      }
    }
    return out;
  }

  // ---------------------------------------------------------------------------------------------
  // Safe exits. The old engine's key idea, kept where it still holds: leaving only frees room, counts
  // an exit and empties a colour, so a block that can leave by a PLAIN gate (it neither rests nor
  // wears a colour, there is no chameleon gate whose colour the exit would change) is better out than
  // in — except when it is standing on a plate, where it may be holding a gate open for another.
  // Taking those at once, instead of branching on them, is what keeps the search small. Exits that
  // are NOT safe stay branches. The plans stay valid either way (they are replayed on the real board);
  // only their optimality leans on this.
  // ---------------------------------------------------------------------------------------------
  let platesLo = 0, platesHi = 0;
  for (let k = 0; k < gates.length; k++) { platesLo |= plateLo[k]; platesHi |= plateHi[k]; }
  const hasPlates = (platesLo | platesHi) !== 0;
  const everyBlock = blocks.map((b, i) => i).filter((i) => blocks[i].kind !== 'wall');

  // Only in a world with none of the new mechanics: with a resting gate an exit is also a TICK of
  // the clock, and where it falls matters; with a plate, a block that could still go and hold it is
  // worth keeping on the board. Both found by comparing with the full search, which found a shorter
  // way than the one that took its exits at once.
  const exactNormalize = !hasChameleon && restGates.length === 0 && !hasPlates;
  // `approx` searches (the generator's climb) take safe exits at once in rest and plate worlds too:
  // fast, and every plan is still a legal play, but it may be a gesture longer than the best and it
  // can miss a solution that needs a block kept on the board. Never used for a verdict.
  let canNormalize = exactNormalize;

  function safeExit(s, i, exits) {
    if (!canNormalize) return null;
    const m = M[i];
    if ((m.lo[s[i]] & platesLo) || (m.hi[s[i]] & platesHi)) return null;
    for (const e of exits) if (!gates[e.gate].rest) return e;
    return null;
  }

  /**
   * Takes every safe exit, repeatedly, on `t` (mutated). `mover` and `vac` (the cells it left) narrow
   * the blocks that can have gained an exit; `mover < 0` checks every block. `log` receives each
   * exit, with the position after it.
   */
  function normalize(t, mover, vacLo, vacHi, log, pressChanged) {
    if (!canNormalize) return;
    let all = mover < 0 || pressChanged;
    for (;;) {
      const oc = occBits(t);
      let took = false;
      for (let q = 0; q < everyBlock.length; q++) {
        const i = everyBlock[q];
        if (t[i] < 0) continue;
        if (!all && i !== mover && !((M[i].hLo[t[i]] & vacLo) || (M[i].hHi[t[i]] & vacHi))) continue;
        const r = reach(t, i, oc);
        if (!r.exits.length) continue;
        const e = safeExit(t, i, r.exits);
        if (!e) continue;
        oc.lo &= ~M[i].lo[t[i]]; oc.hi &= ~M[i].hi[t[i]];
        exitInto(t, i, e.gate);
        settle(t);
        log?.push({ s: Int16Array.from(t), exit: true, i, p: e.p, to: -1, gate: e.gate, d: e.d });
        took = true;
        all = true;   // an exit can unlock a lock, empty a colour, free room anywhere
      }
      if (!took) return;
    }
  }

  /** Does one gesture change which plates are pressed? (then every block must be looked at again) */
  const pressedBits = (oc) => (hasPlates ? [oc.lo & platesLo, oc.hi & platesHi] : null);

  /**
   * Every position one gesture away, safe exits already taken: `{ s, cost, steps }` where `steps` is
   * the gesture and the exits it set off, each with the position after it, and `cost` their number.
   */
  function expand(s) {
    const out = [];
    const oc = occBits(s);
    const before = pressedBits(oc);
    for (let i = 0; i < n; i++) {
      if (s[i] < 0) continue;
      const r = reach(s, i, oc);
      const m = M[i];
      for (const to of r.cells) {
        const t = Int16Array.from(s);
        t[i] = to;
        settle(t);
        const step = { s: Int16Array.from(t), exit: false, i, p: s[i], to, gate: -1, d: -1 };
        const steps = [step];
        let changed = false;
        if (hasPlates) {
          const lo = (oc.lo & ~m.lo[s[i]]) | m.lo[to], hi = (oc.hi & ~m.hi[s[i]]) | m.hi[to];
          changed = (lo & platesLo) !== before[0] || (hi & platesHi) !== before[1];
        }
        normalize(t, i, m.lo[s[i]], m.hi[s[i]], steps, changed);
        out.push({ s: t, cost: steps.length, steps });
      }
      for (const e of r.exits) {
        const t = Int16Array.from(s);
        exitInto(t, i, e.gate);
        settle(t);
        const steps = [{ s: Int16Array.from(t), exit: true, i, p: e.p, to: -1, gate: e.gate, d: e.d }];
        normalize(t, -1, 0, 0, steps, true);
        out.push({ s: t, cost: steps.length, steps });
      }
    }
    return out;
  }

  /** The start, with its safe exits taken: `{ s, steps }`. */
  function begin(s0) {
    const t = Int16Array.from(s0);
    const steps = [];
    normalize(t, -1, 0, 0, steps, true);
    return { s: t, steps };
  }

  /** The position the level starts in. */
  function startState(pos) {
    const s = new Int16Array(size);
    for (let i = 0; i < n; i++) s[i] = pos[i];
    if (hasChameleon) s[lastSlot] = -1;
    return s;
  }

  // ---------------------------------------------------------------------------------------------
  // A-star on gestures: the fewest gestures that clear the board. `weight` > 1 finds a win sooner
  // and may not be the shortest. `exhausted`: the whole region reachable from `from` was visited and
  // holds no win — the position is LOST.
  // ---------------------------------------------------------------------------------------------

  function searchPlain(from, { cap = 20000, weight = 1, plan = false, deadline = Infinity, maxStates = 1500000 } = {}) {
    const heap = [];
    const push = (it) => {
      heap.push(it);
      let i = heap.length - 1;
      while (i > 0) {
        const pa = (i - 1) >> 1;
        if (heap[pa].f <= heap[i].f) break;
        [heap[pa], heap[i]] = [heap[i], heap[pa]]; i = pa;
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
    const first = begin(from);
    const startKey = keyOf(first.s);
    const best = new Map([[startKey, first.steps.length]]);
    const par = plan ? new Map() : null;
    push({ s: first.s, g: first.steps.length, f: first.steps.length + weight * left(first.s), key: startKey });
    let expanded = 0;
    while (heap.length) {
      const { s, g, key } = pop();
      if (best.get(key) < g) continue;
      if (isGoal(s)) {
        let steps = [];
        if (plan) {
          for (let k = key; par.has(k); k = par.get(k).p) steps = par.get(k).steps.concat(steps);
          steps = first.steps.concat(steps);
        }
        return { found: true, gestures: g, expanded, exhausted: false, steps };
      }
      if (++expanded > cap || best.size > maxStates || ((expanded & 255) === 0 && Date.now() > deadline)) {
        return { found: false, gestures: Infinity, expanded, exhausted: false };
      }
      for (const via of expand(s)) {
        const t = via.s;
        const k = keyOf(t);
        const g2 = g + via.cost;
        if (best.has(k) && best.get(k) <= g2) continue;
        best.set(k, g2);
        if (plan) par.set(k, { p: key, steps: via.steps });
        push({ s: t, g: g2, f: g2 + weight * left(t), key: k });
      }
    }
    return { found: false, gestures: Infinity, expanded, exhausted: true };
  }


  // ---------------------------------------------------------------------------------------------
  // The fast search, for worlds where exits are branches (resting gates, plates, chameleon gates).
  //
  // The profile of the plain search was: states built for every neighbour, a string key for each,
  // a Map lookup on the string, and the garbage collector behind all of it. Here a position is
  // hashed (Zobrist: one random number per block-and-cell, per extra value), so the key of a
  // neighbour is its parent's key with two numbers swapped — no state is built until it is known to
  // be new. A key is 52 bits; a collision would only make the search skip a position, never accept a
  // wrong plan (every plan is replayed on the real board).
  // ---------------------------------------------------------------------------------------------
  let zseed = 0x9e3779b9;
  const zr = () => { zseed ^= zseed << 13; zseed ^= zseed >>> 17; zseed ^= zseed << 5; return zseed | 0; };
  const ZP1 = new Int32Array(n * (N + 1)), ZP2 = new Int32Array(n * (N + 1));
  for (let k = 0; k < ZP1.length; k++) { ZP1[k] = zr(); ZP2[k] = zr(); }
  const EX = 16;   // values per extra slot: -1 … 14
  const ZE1 = new Int32Array((size - n) * EX), ZE2 = new Int32Array((size - n) * EX);
  for (let k = 0; k < ZE1.length; k++) { ZE1[k] = zr(); ZE2[k] = zr(); }
  const posZ = (i, p) => i * (N + 1) + (p < 0 ? N : p);
  const exZ = (j, v) => (j - n) * EX + v + 1;
  const join = (a, b) => (a >>> 12) * 4294967296 + (b >>> 0);

  function hashOf(s) {
    let a = 0, b = 0;
    for (let i = 0; i < n; i++) { const z = posZ(i, s[i]); a ^= ZP1[z]; b ^= ZP2[z]; }
    for (let j = n; j < size; j++) { const z = exZ(j, s[j]); a ^= ZE1[z]; b ^= ZE2[z]; }
    return [a, b];
  }

  /** The move `mv` from `s`, as a position: { s, ... } (same rules as `successors`). */
  function applyMove(s, mv) {
    const t = Int16Array.from(s);
    if (mv.exit) exitInto(t, mv.i, mv.gate); else t[mv.i] = mv.to;
    settle(t);
    return t;
  }

  /** Whichever search suits the world: the plain one takes safe exits at once, the fast one hashes. */
  const search = (from, o) => {
    canNormalize = exactNormalize || (!!o?.approx && !hasChameleon);
    return canNormalize ? searchPlain(from, o) : searchFast(from, o);
  };

  function searchFast(from, { cap = 20000, weight = 1, plan = false, deadline = Infinity, maxStates = 1500000, limit = Infinity } = {}) {
    if (++tgen === 0xffffffff) { TS.fill(0); tgen = 1; }
    tcount = 0;
    const maxSlots = Math.min(maxStates, (1 << TB) * 0.6);
    // Items are what a heap holds: a neighbour is only a parent and a move until it is popped —
    // its position is built then, and only then (most neighbours never are).
    const heap = [];
    const push = (it) => {
      heap.push(it);
      let i = heap.length - 1;
      while (i > 0) {
        const pa = (i - 1) >> 1;
        if (heap[pa].f <= it.f) break;
        heap[i] = heap[pa]; i = pa;
      }
      heap[i] = it;
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          const l = 2 * i + 1;
          if (l >= heap.length) break;
          const r = l + 1;
          const c = r < heap.length && heap[r].f < heap[l].f ? r : l;
          if (heap[c].f >= last.f) break;
          heap[i] = heap[c]; i = c;
        }
        heap[i] = last;
      }
      return top;
    };
    const [a0, b0] = hashOf(from);
    const l0 = left(from);
    let sl = slotOf(a0, b0);
    TS[sl] = tgen; TA[sl] = a0; TBb[sl] = b0; TG[sl] = 0; tcount++;
    const par = plan ? new Map() : null;
    // A node: the position, its "settled" copy (what a park does to the extras), its key.
    push({ f: weight * l0, node: { s: from, a: a0, b: b0, g: 0, l: l0 }, g: 0, a: a0, b: b0, l: l0, mv: null });
    let expanded = 0;
    while (heap.length) {
      const it = pop();
      let { a, b, g, l } = it;
      sl = slotOf(a, b);
      if (TG[sl] < g) continue;
      // Build the position now.
      let s;
      if (!it.mv) s = it.node.s;
      else {
        const mv = it.mv, pn = it.node;
        if (mv.exit) { s = Int16Array.from(pn.s); exitInto(s, mv.i, mv.gate); settle(s); }
        else { s = Int16Array.from(pn.settled); s[mv.i] = mv.to; }
      }
      const key = join(a, b);
      if (plan && it.mv) par.set(key, { p: join(it.node.a, it.node.b), mv: it.mv });
      if (l === 0) {
        const moves = [];
        if (plan) for (let k = key; par.has(k); k = par.get(k).p) moves.unshift(par.get(k).mv);
        let cur = from;
        const steps = moves.map((mv) => { cur = applyMove(cur, mv); return { ...mv, s: cur }; });
        return { found: true, gestures: g, expanded, exhausted: false, steps };
      }
      if (++expanded > cap || tcount > maxSlots || ((expanded & 255) === 0 && Date.now() > deadline)) {
        return { found: false, gestures: Infinity, expanded, exhausted: false };
      }
      // What every PARK does to the extras is the same whichever block moves: settle once.
      const settled = Int16Array.from(s);
      settle(settled);
      let da = 0, db = 0;
      for (let j = n; j < size; j++) {
        if (settled[j] !== s[j]) { const z0 = exZ(j, s[j]), z1 = exZ(j, settled[j]); da ^= ZE1[z0] ^ ZE1[z1]; db ^= ZE2[z0] ^ ZE2[z1]; }
      }
      const node = { s, settled, a, b, g, l };
      const oc = occBits(s);
      const g2 = g + 1, fp = g2 + weight * l;
      for (let i = 0; i < n; i++) {
        if (s[i] < 0) continue;
        const r = reach(s, i, oc);
        const zo = posZ(i, s[i]);
        for (const to of r.cells) {
          const zn = posZ(i, to);
          const na = a ^ ZP1[zo] ^ ZP1[zn] ^ da, nb = b ^ ZP2[zo] ^ ZP2[zn] ^ db;
          const h = slotOf(na, nb);
          if (fp > limit) continue;
          if (TS[h] === tgen && TG[h] <= g2) continue;
          if (TS[h] !== tgen) { TS[h] = tgen; TA[h] = na; TBb[h] = nb; tcount++; }
          TG[h] = g2;
          push({ f: fp, node, g: g2, a: na, b: nb, l, mv: { exit: false, i, p: s[i], to, gate: -1, d: -1 } });
        }
        for (const e of r.exits) {
          const t = Int16Array.from(s);
          exitInto(t, i, e.gate);
          settle(t);
          const [na, nb] = hashOf(t);
          const h = slotOf(na, nb);
          if (g2 + weight * (l - 1) > limit) continue;
          if (TS[h] === tgen && TG[h] <= g2) continue;
          if (TS[h] !== tgen) { TS[h] = tgen; TA[h] = na; TBb[h] = nb; tcount++; }
          TG[h] = g2;
          push({ f: g2 + weight * (l - 1), node, g: g2, a: na, b: nb, l: l - 1, mv: { exit: true, i, p: e.p, to: -1, gate: e.gate, d: e.d } });
        }
      }
    }
    return { found: false, gestures: Infinity, expanded, exhausted: true };
  }

  /**
   * Can a player paint themselves into a corner? Random plays from the start that like to take
   * exits (the irreversible step, where a corner is made); from every position they pass through, a
   * search that either finds a win (alive), exhausts its region (DEAD: it holds no win) or gives up.
   * `dead > 0` is a proof; `dead === 0` is evidence, not proof.
   */
  function probeDead(start, { plays = 40, length = 24, cap = 4000, rng = Math.random, deadline = Infinity, recheckMs = 0 } = {}) {
    const verdict = new Map();
    const out = { dead: 0, unknown: 0, alive: 0, probed: 0, example: null };
    const unknownStates = [];
    const classify = (s) => {
      const k = keyOf(s);
      if (verdict.has(k)) return verdict.get(k);
      const r = search(s, { cap, weight: 3 });
      const v = r.found ? 'alive' : r.exhausted ? 'dead' : 'unknown';
      verdict.set(k, v);
      out[v]++; out.probed++;
      if (v === 'unknown') unknownStates.push([k, s]);
      if (v === 'dead' && !out.example) out.example = Array.from(s);
      return v;
    };
    for (let play = 0; play < plays && Date.now() < deadline; play++) {
      let s = start;
      for (let step = 0; step < length && !isGoal(s); step++) {
        const next = successors(s);
        if (!next.length) break;
        const exits = next.filter((x) => x.exit);
        const choice = exits.length && rng() < 0.5 ? exits[Math.floor(rng() * exits.length)] : next[Math.floor(rng() * next.length)];
        s = choice.s;
        if (choice.exit || step % 4 === 3) classify(s);
        if (verdict.get(keyOf(s)) === 'dead') break;
      }
    }
    // The positions the first look could not settle get a second one, greedier and twice as deep, while
    // there is time: most are alive but far from a win.
    for (const [k, st] of unknownStates) {
      if (Date.now() > deadline + recheckMs) break;
      const r = search(st, { cap: cap * 2, weight: 12 });
      if (r.found) { out.unknown--; out.alive++; verdict.set(k, 'alive'); }
      else if (r.exhausted) { out.unknown--; out.dead++; verdict.set(k, 'dead'); if (!out.example) out.example = Array.from(st); }
    }
    return out;
  }

  return { ctx, n, size, M, startState, successors, expand, begin, search, searchPlain, searchFast, probeDead, applyMove, isGoal, left, keyOf, reach, occBits, canMove,
    restGates, hasChameleon, lastSlot, restSlot, colourLeft };
}
