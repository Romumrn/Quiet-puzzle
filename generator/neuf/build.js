/**
 * Builds one level of the NEW worlds — the "parks" generator of `generator/rush/build.js`, taught the
 * lab's mechanics. A fork, on purpose: nothing here touches the generator that built the first
 * thousand levels (which stay frozen); the pieces that did not change are copied, the ones that did
 * are rewritten.
 *
 * What differs from the old generator:
 *  - The board is judged by `engine.js` — exits are branches there, not free gestures — so the
 *    "parks" of a level are the gestures beyond one per block, measured ON the new rules.
 *  - Gates are dressed with the world's mechanics (`p.mech`: resting gates, one plate, one
 *    chameleon gate) BEFORE the climb, so the climb shapes the board around them instead of having
 *    them bolted on afterwards.
 *  - A kept level has: a reference solution replayed on the REAL `Board` with the position compared
 *    after every gesture (any disagreement discards the grid); a dead-end probe (a game with no
 *    defeat cannot have a position that can no longer be won); and each mechanic is shown to MATTER
 *    (the same board without it needs a different number of gestures).
 *  - Strict exit always (`level.strictExit`): a piece leaves only when every cell has a clear run.
 */

import { Board } from '../../prototype/src/core/board.js';
import { EXTRA_SHAPES } from '../../prototype/src/core/block.js';
import { pathTo } from '../../prototype/src/core/solver.js';
import { measureGestures } from '../rush/measure.js';
import { makeEngine, relaxCtx, DIRS, colorsOf } from './engine.js';
import { levelOfCtx, stateOfBoard } from './level.js';

const SHAPES = {
  n1: [[0, 0]],
  h2: [[0, 0], [1, 0]], v2: [[0, 0], [0, 1]],
  h3: [[0, 0], [1, 0], [2, 0]], v3: [[0, 0], [0, 1], [0, 2]],
  l3a: [[0, 0], [0, 1], [1, 1]], l3b: [[1, 0], [0, 1], [1, 1]],
  l3c: [[0, 0], [1, 0], [0, 1]], l3d: [[0, 0], [1, 0], [1, 1]],
  o4: [[0, 0], [1, 0], [0, 1], [1, 1]],
  h4: [[0, 0], [1, 0], [2, 0], [3, 0]], v4: [[0, 0], [0, 1], [0, 2], [0, 3]],
  ...EXTRA_SHAPES,
};
const RAIL_H = ['h2', 'h2', 'h3'], RAIL_V = ['v2', 'v2', 'v3'];
const FREE = ['n1', 'n1', 'h2', 'v2', 'l3a', 'l3b', 'l3c', 'l3d'];
const LARGE_FREE = ['h3', 'v3', 'o4', 'h4', 'v4'];

export const TIMES = {};
const timed = (name, f) => { const t = Date.now(); try { return f(); } finally { TIMES[name] = (TIMES[name] || 0) + Date.now() - t; } };

export const BUILD_STATS = { boards: 0, noBoard: 0, unsolved: 0, noMatter: 0, dead: 0, unread: 0, engineDisagreed: 0 };

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const range = (rng, [a, b]) => a + Math.floor(rng() * (b - a + 1));
const pick = (rng, a) => a[Math.floor(rng() * a.length)];
const shuffle = (rng, a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const lr = (side) => side === 'left' || side === 'right';

// ---------------------------------------------------------------------------
// Random board
// ---------------------------------------------------------------------------

function makeGates(p, rng) {
  const gates = [];
  const colors = shuffle(rng, [...Array(p.colors).keys()]);
  let ci = 0;
  for (const side of shuffle(rng, ['left', 'right', 'top', 'bottom'])) {
    const span = lr(side) ? p.H : p.W;
    const n = range(rng, p.gatesPerSide);
    let at = Math.floor(rng() * 2);
    for (let k = 0; k < n; k++) {
      const len = range(rng, p.gateLen);
      if (at + len > span) break;
      gates.push({ side, start: at, length: len, color: colors[ci++ % colors.length] });
      at += len + 1 + Math.floor(rng() * 2);
    }
  }
  return gates;
}

function gateOptions(gates, b, x, y) {
  const rows = b.cells.map(([, cy]) => y + cy), cols = b.cells.map(([cx]) => x + cx);
  const h = new Set(rows).size, w = new Set(cols).size;
  const inLine = (g) => (lr(g.side) ? rows : cols).every((v) => v >= g.start && v < g.start + g.length);
  return gates.filter((g) => {
    if (b.kind === 'rail') return lr(g.side) === (b.axis === 'h') && inLine(g);
    if (b.kind === 'anchor') return g.side === b.dir && inLine(g);
    return (lr(g.side) ? h : w) <= g.length;
  });
}

function drawShape(p, rng, kind) {
  if (kind === 'rail') {
    const k = pick(rng, rng() < 0.5 ? RAIL_H : RAIL_V);
    return { cells: SHAPES[k], axis: k[0] };
  }
  if (kind === 'anchor') return { cells: SHAPES[pick(rng, ['n1', 'n1', 'h2', 'v2'])], axis: null };
  if (kind === 'wall') return { cells: SHAPES.n1, axis: null };
  let pool = p.largeShapes ? [...FREE, ...LARGE_FREE, ...LARGE_FREE] : FREE;
  if (p.extraShapes) pool = [...pool, ...p.extraShapes, ...p.extraShapes];
  if (p.minShapeSize) pool = pool.filter((k) => SHAPES[k].length >= p.minShapeSize);
  return { cells: SHAPES[pick(rng, pool)], axis: null };
}

/** Draws block `spec` somewhere free, with a colour it can actually use. */
function placeBlock(p, rng, gates, occ, spec) {
  for (let t = 0; t < 60; t++) {
    const { cells, axis } = drawShape(p, rng, spec.kind);
    const b = { ...spec, cells, axis, dir: spec.kind === 'anchor' ? pick(rng, ['left', 'right', 'top', 'bottom']) : null };
    const x = Math.floor(rng() * p.W), y = Math.floor(rng() * p.H);
    if (!cells.every(([cx, cy]) => x + cx < p.W && y + cy < p.H && occ[(y + cy) * p.W + x + cx] === -1)) continue;
    if (b.kind === 'wall') return { b: { ...b, color: -1 }, x, y };
    const opts = gateOptions(gates, b, x, y);
    if (!opts.length) continue;
    const g = pick(rng, opts);
    b.color = pick(rng, colorsOf(g));
    if (b.kind === 'joker') b.color = Math.floor(rng() * p.colors);
    return { b, x, y };
  }
  return null;
}

function composition(p, t) {
  const at = ([a, b]) => Math.round(a + (b - a) * t);
  const specs = [];
  for (const [kind, span] of Object.entries(p.counts || {})) {
    for (let k = at(span); k > 0; k--) specs.push({ kind });
  }
  return specs;
}

function finishCtx(ctx, pos) {
  for (const b of ctx.blocks) b.cost = b.cells.length;
  ctx.hasArrows = !!ctx.arrows?.some((a) => a);
  return { ctx, pos: Int16Array.from(pos) };
}

/** Walls and the like fill in first, rails and free blocks after (rails most: they cannot step aside). */
function drawBoard(p, t, rng) {
  const gates = makeGates(p, rng);
  if (!gates.length) return null;
  const occ = new Int16Array(p.W * p.H).fill(-1);
  const blocks = [], pos = [];
  const put = (b, x, y) => {
    const i = blocks.length;
    blocks.push(b); pos.push(y * p.W + x);
    for (const [cx, cy] of b.cells) occ[(y + cy) * p.W + x + cx] = i;
  };
  for (const spec of composition(p, t)) {
    const r = placeBlock(p, rng, gates, occ, spec);
    if (r) put(r.b, r.x, r.y);
  }
  const target = Math.round(p.W * p.H * (p.fill[0] + (p.fill[1] - p.fill[0]) * t));
  let filled = blocks.reduce((s, b) => s + b.cells.length, 0);
  for (let tries = 0; filled < target && tries < (p.fillTries || 300); tries++) {
    const r = placeBlock(p, rng, gates, occ, { kind: rng() < p.railShare ? 'rail' : 'normal' });
    if (!r) continue;
    put(r.b, r.x, r.y);
    filled += r.b.cells.length;
  }

  const idx = blocks.map((b, i) => i);
  const locked = idx.filter((i) => blocks[i].kind === 'locked');
  if (p.key && locked.length) {
    const candidates = idx.filter((i) => blocks[i].kind === 'normal' || blocks[i].kind === 'rail');
    if (candidates.length) {
      const k = pick(rng, candidates);
      blocks[k].isKey = true;
      for (const i of locked.slice(0, Math.max(1, Math.ceil(locked.length / 2)))) blocks[i].condition = { type: 'block', index: k };
    }
  }
  for (const i of locked) if (!blocks[i].condition) blocks[i].condition = { type: 'exits', count: 1 + Math.floor(rng() * (p.lockMax || 3)) };

  const arrows = new Int8Array(p.W * p.H);
  const nArrows = p.oneWay ? range(rng, p.oneWay) : 0;
  for (let k = 0; k < nArrows; k++) arrows[Math.floor(rng() * p.W * p.H)] = 1 + Math.floor(rng() * 4);

  return finishCtx({ W: p.W, H: p.H, gates, blocks, arrows }, pos);
}

/** Cells a plate may sit on: inside, not under a block, not on an arrow. */
function plateCells(ctx, pos) {
  const { W, H } = ctx;
  const taken = new Set();
  ctx.blocks.forEach((b, i) => { for (const [cx, cy] of b.cells) taken.add((Math.floor(pos[i] / W) + cy) * W + (pos[i] % W) + cx); });
  const free = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const c = y * W + x;
    if (!taken.has(c) && !ctx.arrows[c]) free.push({ x, y });
  }
  return free;
}

/**
 * Dresses the gates with the world's mechanics: a plate on a gate that is the only one of its colour
 * (with another gate of that colour open the plate would seem to do nothing), a chameleon gate, and
 * resting gates — never two mechanics on one gate. Null when the board cannot take them.
 */
function dress(p, rng, cand) {
  const { ctx, pos } = cand;
  const mech = p.mech || {};
  const gates = ctx.gates.map((g) => ({ ...g }));
  const free = gates.map((g, k) => k);
  const take = (list) => { const k = pick(rng, list); free.splice(free.indexOf(k), 1); return k; };
  if (mech.plate) {
    const count = new Map();
    for (const g of gates) count.set(g.color, (count.get(g.color) || 0) + 1);
    const single = free.filter((k) => count.get(gates[k].color) === 1);
    const cells = plateCells(ctx, pos);
    if (!single.length || !cells.length) return null;
    gates[take(single)].plate = pick(rng, cells);
  }
  if (mech.chameleon) {
    if (free.length < 2) return null;
    gates[take(free)].chameleon = true;
  }
  if (mech.rest) {
    if (free.length < 1) return null;
    const n = Math.min(free.length, rng() < 0.5 ? 2 : 3);
    for (let k = 0; k < n; k++) gates[take(free)].rest = rng() < 0.5 ? [2, 3] : [3, 2];
  }
  return { ctx: { ...ctx, gates }, pos };
}

// ---------------------------------------------------------------------------
// Climbing
// ---------------------------------------------------------------------------

/** The engine of a candidate's board (it depends on the board, not on where the blocks stand). */
const engineOf = (cand) => (cand.eng ??= makeEngine(cand.ctx));

/** Phases of a plan: exits between parks. A "stuck phase" is a park that unblocks something. */
function phasesOf(steps) {
  const phases = [];
  let run = 0;
  for (const st of steps) { if (st.exit) run++; else { phases.push(run); run = 0; } }
  phases.push(run);
  return { stuckPhases: phases.slice(1).filter((e) => e > 0).length, initialExits: phases[0] };
}

/** The board without block `i` (a key stays; the conditions that point past it are shifted). */
function removeBlock(cand, i) {
  const { ctx } = cand;
  const blocks = ctx.blocks.filter((_, j) => j !== i).map((b) => (b.condition?.type === 'block'
    ? { ...b, condition: { ...b.condition, index: b.condition.index - (b.condition.index > i ? 1 : 0) } } : b));
  const pos = Int16Array.from([...cand.pos].filter((_, j) => j !== i));
  return finishCtx({ ...ctx, blocks }, pos);
}

function mutate(p, rng, cand) {
  const { ctx } = cand;
  const pos = Int16Array.from(cand.pos);
  const roll = rng();

  const plateGate = ctx.gates.findIndex((g) => g.plate);
  if (plateGate >= 0 && roll < 0.1) {
    const cells = plateCells(ctx, pos);
    if (!cells.length) return null;
    const gates = ctx.gates.map((g, k) => (k === plateGate ? { ...g, plate: pick(rng, cells) } : g));
    return { ctx: { ...ctx, gates }, pos };
  }
  if (roll < 0.16 && p.oneWay) {
    const arrows = Int8Array.from(ctx.arrows);
    const on = [...arrows.keys()].filter((k) => arrows[k]);
    if (on.length) arrows[pick(rng, on)] = 0;
    arrows[Math.floor(rng() * p.W * p.H)] = 1 + Math.floor(rng() * 4);
    return finishCtx({ ...ctx, arrows }, pos);
  }

  // Denser boards jam more: now and then a block is ADDED on a free spot (the certified builder only).
  if (p.addBlock && roll < p.addBlock) {
    const occ = new Int16Array(p.W * p.H).fill(-1);
    ctx.blocks.forEach((b, j) => { for (const [cx, cy] of b.cells) occ[(Math.floor(pos[j] / p.W) + cy) * p.W + (pos[j] % p.W) + cx] = j; });
    const r = placeBlock(p, rng, ctx.gates, occ, { kind: rng() < p.railShare ? 'rail' : 'normal' });
    if (!r) return null;
    const blocks = ctx.blocks.concat([r.b]);
    const pos2 = Int16Array.from([...pos, r.y * p.W + r.x]);
    return finishCtx({ ...ctx, blocks }, pos2);
  }
  const movable = ctx.blocks.map((b, i) => i).filter((i) => ctx.blocks[i].kind !== 'wall');
  if (!movable.length) return null;
  const i = pick(rng, movable);
  if (roll < 0.58) {
    const eng = engineOf(cand);
    const s = eng.startState(pos);
    const cells = eng.reach(s, i, eng.occBits(s)).cells;
    if (!cells.length) return null;
    pos[i] = pick(rng, cells);
    return { ctx, pos, eng, leng: cand.leng };   // same board, shuffled: same engines
  }
  const occ = new Int16Array(p.W * p.H).fill(-1);
  ctx.blocks.forEach((b, j) => {
    if (j === i) return;
    for (const [cx, cy] of b.cells) occ[(Math.floor(pos[j] / p.W) + cy) * p.W + (pos[j] % p.W) + cx] = j;
  });
  const old = ctx.blocks[i];
  const r = placeBlock(p, rng, ctx.gates, occ, { kind: old.kind, condition: old.condition, isKey: old.isKey });
  if (!r) return null;
  const blocks = ctx.blocks.slice();
  blocks[i] = r.b;
  pos[i] = r.y * p.W + r.x;
  return finishCtx({ ...ctx, blocks }, pos);
}

/** No block on the plate at the start: the gate must read as shut. */
function plateFree(cand) {
  const { ctx, pos } = cand;
  const g = ctx.gates.find((x) => x.plate);
  if (!g) return true;
  const c = g.plate.y * ctx.W + g.plate.x;
  return ctx.blocks.every((b, i) => b.cells.every(([cx, cy]) => (Math.floor(pos[i] / ctx.W) + cy) * ctx.W + (pos[i] % ctx.W) + cx !== c));
}

/** Parks, and how the board jams, from a plan (see the old generator's `evaluate`). */
function evaluate(cand, { cap, weight, approx = false }) {
  if (!plateFree(cand)) return null;
  const eng = engineOf(cand);
  const start = eng.startState(cand.pos);
  const r = eng.search(start, { cap, weight, plan: true, approx });
  BUILD_STATS.evals = (BUILD_STATS.evals || 0) + 1; BUILD_STATS.expanded = (BUILD_STATS.expanded || 0) + r.expanded; if (r.found) BUILD_STATS.solved = (BUILD_STATS.solved || 0) + 1;
  if (!r.found) return null;
  const playable = cand.ctx.blocks.filter((b) => b.kind !== 'wall').length;
  const { stuckPhases, initialExits } = phasesOf(r.steps);
  const parks = r.gestures - playable;
  return { eng, start, steps: r.steps, gestures: r.gestures, parks, stuckPhases, initialExits,
    score: parks * 10 + stuckPhases * 6 - initialExits * 4 };
}

// ---------------------------------------------------------------------------
// Real-engine replay
// ---------------------------------------------------------------------------

/**
 * Replays a plan on the real `Board`, gesture by gesture, and compares the position after each one
 * with the engine's. Returns the level and the game's reference solution, or null on any difference.
 */
export function verify(cand, e) {
  const level = levelOfCtx(cand.ctx, cand.pos);
  const board = new Board({ ...level, moveLimit: 9999, timeLimit: 9999, solution: [] });
  const ids = cand.ctx.blocks.map((_, i) => i + 1);
  const W = cand.ctx.W;
  const solution = [];
  for (const st of e.steps) {
    const id = ids[st.i];
    const b = board.blocks.get(id);
    if (!b) return null;
    const home = { x: b.x, y: b.y };
    const tx = (st.exit ? st.p : st.to) % W, ty = Math.floor((st.exit ? st.p : st.to) / W);
    let path = [home];
    if (tx !== home.x || ty !== home.y) {
      path = pathTo(board, id, tx, ty);
      if (!path) return null;
      for (const q of path.slice(1)) board.dragTowards(id, q.x, q.y);
    }
    if (st.exit) {
      const [dx, dy] = DIRS[st.d];
      const r = board.step(id, dx, dy);
      if (!r.ok || r.event.type !== 'exit' || board.gates.indexOf(r.event.gate) !== st.gate) return null;
      solution.push({ id, gate: r.event.gate.side, path: path.length > 1 ? path : [home, home] });
    } else {
      const now = board.blocks.get(id);
      if (!now || now.x !== tx || now.y !== ty) return null;
      solution.push({ id, gate: null, path });
    }
    board.endGesture(true);
    const mine = Array.from(st.s).join(',');
    if (Array.from(stateOfBoard(e.eng, board, ids)).join(',') !== mine) return null;
  }
  if (!board.isSolved()) return null;
  return { level, solution };
}

/** The same board with a mechanic taken out, to ask whether it changes anything. */
function without(cand, what) {
  const gates = cand.ctx.gates.map(({ rest, plate, chameleon, ...g }) => ({
    ...g, ...(what !== 'rest' && rest ? { rest } : {}), ...(what !== 'plate' && plate ? { plate } : {}),
    ...(what !== 'chameleon' && chameleon ? { chameleon } : {}),
  }));
  return { ctx: { ...cand.ctx, gates }, pos: cand.pos };
}

/** The fewest gestures, as exact as the budget allows, with the plan; null when it does not solve. */
function bestGestures(cand, budget, plan = false) {
  const eng = engineOf(cand);
  const start = eng.startState(cand.pos);
  for (const weight of [1, 1.5, 3]) {
    const r = eng.search(start, { cap: budget, weight, plan });
    if (r.found) return { gestures: r.gestures, exact: weight === 1, steps: r.steps, eng, start };
    if (r.exhausted) return null;
  }
  return null;
}

// ---------------------------------------------------------------------------

/**
 * @param p     the world's profile (see mondes.js)
 * @param t     position in the world, 0 … 1
 * @param seed  the level's seed — same seed, same grid
 * @param from  optional `{ctx, pos}`: climb from this board instead of drawing one (the improve pass
 *              goes on from the level already built rather than starting over)
 */
export function buildLevel(p, t, seed, from = null) {
  const rng = mulberry32(seed * 7919 + 17);
  const target = Math.round(p.parks[0] + (p.parks[1] - p.parks[0]) * t);
  const ceiling = Math.min(p.maxParks || 30, target + (p.overshoot ?? Math.max(3, Math.round(target * 0.7))));
  const climb = { cap: p.climbCap || 3000, weight: p.climbWeight || 3 };
  const maxEvaluations = p.maxEvaluations || 4000;
  let evaluations = 0;
  // A cap on the time as well, for the boards that never reach their target (counted in evaluations
  // elsewhere so the same seed gives the same grid; this one only stops a runaway).
  const until = Date.now() + (p.maxMs || 300000);
  const judge = (c) => { evaluations++; return evaluate(c, climb); };
  let best = null;

  for (let restart = 0; restart < (p.restarts || 40) && evaluations < maxEvaluations && Date.now() < until; restart++) {
    const fillScale = Math.max(0.75, 1 - 0.03 * restart);
    let cur;
    if (from && restart === 0) cur = from;
    else {
      const raw = drawBoard({ ...p, fill: p.fill.map((f) => f * fillScale) }, t, rng);
      BUILD_STATS.boards++;
      cur = raw && dress(p, rng, raw);
    }
    if (!cur) { BUILD_STATS.noBoard++; continue; }
    let e = timed('climb', () => judge(cur));
    for (let fix = 0; !e && fix < 15 && evaluations < maxEvaluations; fix++) {
      const m = mutate(p, rng, cur);
      if (!m) continue;
      cur = m;
      e = judge(cur);
    }
    if (!e) { BUILD_STATS.unsolved++; continue; }
    // The walk uses the cheap weighted search, an upper bound that can flatter a board the true
    // optimum solves in fewer gestures. So each strict gain is confirmed with a tighter search, and
    // the board the walk ends on is the best CONFIRMED one, not the last one it drifted to.
    const confirmed = (c) => timed('confirm', () => evaluate(c, { cap: p.confirmCap || 20000, weight: p.confirmWeight || 1.5, approx: false }));
    // HONEST mode: the walk's values are exact (weight 1). The cheap weighted search is an upper
    // bound, so a board whose cheap parks fall short of the current exact parks cannot match it and
    // is dropped without an exact search; the rest are searched exactly, and dropped if the exact
    // search does not finish within its cap. What the walk holds is always a true count.
    const exactEval = (c) => timed('confirm', () => evaluate(c, { cap: p.exactClimbCap || 15000, weight: 1, approx: false }));
    if (p.honest) { const x = exactEval(cur); if (x) e = x; }
    let top = p.honest ? e : (confirmed(cur) ?? e), topCand = cur, since = 0;
    if (process.env.NEUF_DEBUG) console.error("start", top.parks, "target", target, "evals", evaluations, maxEvaluations, "ceil", ceiling);
    for (let it = 0; it < (p.iterations || 4000) && top.parks < target && evaluations < maxEvaluations && Date.now() < until; it++) {
      let m = mutate(p, rng, cur);
      if (!m) continue;
      if (rng() < (p.kick ?? 0.3)) { const m2 = mutate(p, rng, m); if (m2) m = m2; }
      let me = timed('climb', () => judge(m));
      if (p.honest) {
        if (!me || me.parks < e.parks) { if (++since > (p.stall || 1500)) break; continue; }
        me = exactEval(m);
        if (me && me.score > top.score) { top = me; topCand = m; since = 0; if (process.env.NEUF_DEBUG) console.error('gain', evaluations, 'parks', me.parks, 'score', me.score); }
      }
      if (me && me.parks <= ceiling && (me.score >= e.score || (rng() < (p.anneal ?? 0.03) && me.score >= e.score - 10))) {
        const gain = me.score > e.score && !p.honest;
        cur = m; e = me;
        if (gain) {
          const c = confirmed(m);
          if (c && c.parks <= ceiling && c.score > top.score) { top = c; topCand = m; since = 0; if (process.env.NEUF_DEBUG) console.error('gain', evaluations, 'parks', c.parks, 'score', c.score, 'cheap', e.parks, 'ms', Date.now() - (until - (p.maxMs || 300000))); }
        }
      }
      if (++since > (p.stall || 1500)) break;
      // Back to the best confirmed board now and then: the walk drifts, and a long drift is a lost one.
      if (since % (p.homeEvery || 700) === 0) { cur = topCand; e = top; }
    }
    cur = topCand; e = top;
    if (e.parks > ceiling) continue;

    // The climb measures with a weighted search (an upper bound); the verdict below is as exact as
    // the budget allows, and decides what the level is.
    const exact = timed('exact', () => bestGestures(cur, p.exactCap || 120000, true));
    if (!exact) { BUILD_STATS.unsolved++; continue; }
    const playable = cur.ctx.blocks.filter((b) => b.kind !== 'wall').length;
    const parks = exact.gestures - playable;
    if (parks > ceiling) continue;
    if (from && parks <= (p.beat ?? -1)) { BUILD_STATS.noGain = (BUILD_STATS.noGain || 0) + 1; break; }
    const mine = best && best.parks;
    const nearer = !best || (parks >= target && (mine < target || parks < mine)) || (parks < target && mine < target && parks > mine);
    if (!nearer) continue;

    // Each mechanic must change something.
    const active = ['rest', 'plate', 'chameleon'].filter((m) => cur.ctx.gates.some((g) => g[m]));
    let matters = true;
    for (const m of active) {
      const w = timed('matters', () => bestGestures(without(cur, m), 60000));
      if (w && w.gestures === exact.gestures) { matters = false; break; }
    }
    if (!matters) { BUILD_STATS.noMatter++; continue; }

    // The plan the level is built from: the exact one when the search was exact.
    const e2 = { eng: exact.eng, start: exact.start, steps: exact.steps, gestures: exact.gestures, ...phasesOf(exact.steps) };
    const checked = timed('verify', () => verify(cur, e2));
    if (!checked) { BUILD_STATS.engineDisagreed++; continue; }

    // No dead end: a corner a player could paint themselves into.
    const probe = timed('probe', () => e2.eng.probeDead(e2.start, { plays: p.plays || 60, cap: p.probeCap || 8000, rng: mulberry32(seed + restart), deadline: Date.now() + (p.probeMs || 45000), recheckMs: p.recheckMs ?? 60000 }));
    if (probe.dead > 0) { BUILD_STATS.dead++; continue; }
    if (probe.probed < 10 || probe.unknown > probe.probed * 0.2) { BUILD_STATS.unread++; if (process.env.NEUF_DEBUG) console.error('unread', JSON.stringify({ ...probe, example: null }), 'parks', parks); continue; }

    best = { cand: cur, e: e2, parks: e2.gestures - playable, checked, probe, exact: exact.exact };
    if (best && best.parks >= target) break;
  }
  if (!best) return null;

  const { level, solution } = best.checked;
  const minDrags = measureGestures({ ...level, solution });
  return {
    W: level.width, H: level.height, gates: level.gates, blocks: level.blocks, oneWay: level.oneWay,
    colorCount: new Set(level.gates.flatMap(colorsOf)).size,
    solution, minDrags, strictExit: true,
    parks: best.parks, stuckPhases: best.e.stuckPhases, targetParks: target,
    probe: { probed: best.probe.probed, unknown: best.probe.unknown },
    ...(best.exact ? {} : { inexact: true }),
    ...(best.parks < target ? { parksShort: target } : {}),
  };
}


// ---------------------------------------------------------------------------
// The CERTIFIED builder.
//
// What went wrong with `buildLevel`: its climb is scored by a weighted search, which only gives an
// UPPER bound on a board's fewest gestures — and a climb that maximises an upper bound ends by
// finding the boards the search is worst at (a level the climb scored at 10 parks turned out to be
// solvable with none: every block simply leaves in the right order). The exact search that would
// settle it does not finish on most boards with a resting gate, a plate or a chameleon gate.
//
// So this builder climbs on a LOWER bound it can compute exactly and fast: the same board with the
// new mechanics taken out (`relaxCtx`: every play of the real board is a play of that one), whose
// fewest gestures are found by the old generator's own kind of search. What it reports as `parks` is
// therefore a floor: the real board needs AT LEAST that many, whatever else the mechanics add. The
// real board is only asked to be solvable (and dead-end free, and for each mechanic to matter).
// ---------------------------------------------------------------------------

let noBiteMode = false;   // set per `buildLevelLB` call (one build at a time per process)
const lengOf = (cand) => (cand.leng ??= makeEngine(relaxCtx(cand.ctx), { relaxed: true }));

/** The relaxed board's exact fewest gestures, with its plan; null when it does not finish within `cap`. */
function evaluateLB(cand, cap, weight = 1) {
  if (!plateFree(cand)) return null;
  const eng = lengOf(cand);
  const r = eng.search(eng.startState(cand.pos), { cap, weight, plan: true });
  BUILD_STATS.evals = (BUILD_STATS.evals || 0) + 1; BUILD_STATS.expanded = (BUILD_STATS.expanded || 0) + r.expanded;
  if (!r.found) return null;
  const playable = cand.ctx.blocks.filter((b) => b.kind !== 'wall').length;
  const { stuckPhases, initialExits } = phasesOf(r.steps);
  const parks = r.gestures - playable;
  // A plan that is also legal on the real board means the mechanics cost nothing here: not what a
  // world about them is for. Marked, and scored down so the climb leaves such boards.
  const legal = weight === 1 && !noBiteMode && cand.ctx.gates.some((g) => g.rest || g.plate || g.chameleon) ? planLegal(cand, r.steps) : false;
  return { steps: r.steps, gestures: r.gestures, parks, stuckPhases, initialExits, legal, expanded: r.expanded,
    // The size of the search breaks ties between boards of the same floor, the SMALLER the better: what
    // can be certified at a high floor is a tight board (few free cells, so few moves), and the cost of
    // an evaluation grows with the number of moves to the power of the floor.
    score: parks * 10 + stuckPhases * 6 - initialExits * 4 - 0.7 * Math.log2(1 + r.expanded) - (legal ? 40 : 0) };
}

/**
 * Is a plan of the relaxed board also a play of the real one? Gesture by gesture: the destination
 * (or the gate) must be available on the real board, with its gates resting, its plate and its colour.
 */
function planLegal(cand, steps) {
  const eng = engineOf(cand);
  let s = eng.startState(cand.pos);
  for (const st of steps) {
    const r = eng.reach(s, st.i, eng.occBits(s));
    if (st.exit) {
      const e = r.exits.find((x) => x.gate === st.gate);
      if (!e) return false;
      s = eng.applyMove(s, { exit: true, i: st.i, gate: e.gate });
    } else {
      if (!r.cells.includes(st.to)) return false;
      s = eng.applyMove(s, { exit: false, i: st.i, to: st.to });
    }
  }
  return eng.isGoal(s);
}

/**
 * PROOF that the mechanics bite: the real board has no solution within `gestures` gestures (the
 * relaxed optimum), i.e. its true parks are more than the floor. An exhaustive search bounded by that
 * budget: true = proven, false = a solution of that size exists, null = did not finish.
 */
function bitesProven(cand, gestures, cap) {
  const eng = engineOf(cand);
  const r = eng.search(eng.startState(cand.pos), { cap, weight: 1, approx: false, limit: gestures });
  if (r.found) return false;
  return r.exhausted ? true : null;
}

/** Is the real board solvable (cheap, weighted — only a yes/no and a rough size)? */
function realSolvable(cand, cap = 4000) {
  const eng = engineOf(cand);
  const r = eng.search(eng.startState(cand.pos), { cap, weight: 3, approx: true });
  return r.found;
}

/** The checks a climbed board must pass to be a level; null when it fails one. */
function finalizeLB(p, cur, e, probeSeed) {
  const playable = cur.ctx.blocks.filter((b) => b.kind !== 'wall').length;
  const active = ['rest', 'plate', 'chameleon'].filter((m) => cur.ctx.gates.some((g) => g[m]));
  // The mechanics must bite: the real board needs more gestures than the relaxed optimum. Proven by
  // an exhaustive search within that budget when it finishes; failing that, at least the relaxed
  // plan must not be playable as it stands.
  const bite = active.length && !p.noBite ? timed('matters', () => bitesProven(cur, e.gestures, p.biteCap || 150000)) : 'none';
  if (bite === false || (bite === null && e.legal)) { BUILD_STATS.noMatter++; return null; }
  // The real board's fewest gestures: when the budget allows, EXACT — the same bounded search with
  // one more gesture each time, the first budget that holds a solution is the optimum. Otherwise the
  // best plan the weighted searches find (an upper bound).
  let real = null;
  if (bite === true || bite === 'none') {
    const eng = engineOf(cur), start = eng.startState(cur.pos);
    real = timed('exact', () => {
      for (let k = 1; k <= (p.exactSteps || 4); k++) {
        const r = eng.search(start, { cap: p.exactCap || 200000, weight: 1, approx: false, plan: true, limit: e.gestures + k });
        if (r.found) return { gestures: r.gestures, exact: true, steps: r.steps, eng, start };
        if (!r.exhausted) return null;
      }
      return null;
    });
  }
  if (!real) real = timed('exact', () => bestGestures(cur, p.exactCap || 60000, true));
  if (!real) { BUILD_STATS.unsolved++; return null; }
  const realParks = real.gestures - playable;
  // And with two of them, each must change something: the board without it needs fewer gestures.
  if (active.length > 1 && !p.noBite) {
    for (const m of active) {
      const w = timed('matters', () => bestGestures(without(cur, m), 60000));
      if (w && w.gestures >= real.gestures) { BUILD_STATS.noMatter++; return null; }
    }
  }
  const e2 = { eng: real.eng, start: real.start, steps: real.steps, gestures: real.gestures, ...phasesOf(real.steps) };
  const checked = timed('verify', () => verify(cur, e2));
  if (!checked) { BUILD_STATS.engineDisagreed++; return null; }
  const probe = timed('probe', () => e2.eng.probeDead(e2.start, { plays: p.plays || 60, cap: p.probeCap || 8000, rng: mulberry32(probeSeed), deadline: Date.now() + (p.probeMs || 45000), recheckMs: p.recheckMs ?? 60000 }));
  if (probe.dead > 0) { BUILD_STATS.dead++; return null; }
  if (probe.probed < 10 || probe.unknown > probe.probed * 0.2) { BUILD_STATS.unread++; return null; }
  // What the level reports: the real count when it is exact, else the proven floor.
  return { cand: cur, e, parks: real.exact ? realParks : e.parks, floor: e.parks, realParks, exact: real.exact, checked, probe, bite };
}


/**
 * @param p     the world's profile; `p.parks` ramps as before, but it is now a floor that is proven
 * @param t     position in the world, 0 … 1
 * @param seed  the level's seed
 */
export function buildLevelLB(p, t, seed, from = null) {
  noBiteMode = !!p.noBite;
  const rng = mulberry32(seed * 7919 + 17);
  const target = Math.round(p.parks[0] + (p.parks[1] - p.parks[0]) * t);
  const ceiling = p.maxParks || 40;
  const cap = p.lbCap || 40000;
  const maxEvaluations = p.maxEvaluations || 40000;
  let evaluations = 0;
  const until = Date.now() + (p.maxMs || 600000);
  // A candidate far harder to solve than the board in hand (or unsolvable: the search then goes to the
  // cap) is not worth its full cost — most candidates are such, and each used to cost the cap. The cap
  // follows the board being climbed: a few times the size of its own search.
  // The WALK scores boards with a cheap weighted search of the relaxed board (a few thousand states:
  // 50 times the evaluations of the exact one); a board that would be a new best is then CONFIRMED by
  // the exact search, and only that value is ever kept. On the relaxed board, where exits are
  // normalised, the cheap search lands on the exact value almost always.
  const walkCap = p.walkCap || 3000;
  const judge = (c) => { evaluations++; return evaluateLB(c, walkCap, 3); };
  const confirm = (c) => timed('confirm', () => evaluateLB(c, cap, 1));
  let best = null;

  for (let restart = 0; restart < (p.restarts || 40) && evaluations < maxEvaluations && Date.now() < until; restart++) {
    const fillScale = Math.max(0.85, 1 - 0.02 * restart);
    let cur;
    if (from && restart === 0) cur = from;
    else {
      const raw = drawBoard({ ...p, fill: p.fill.map((f) => f * fillScale) }, t, rng);
      BUILD_STATS.boards++;
      cur = raw && dress(p, rng, raw);
    }
    if (!cur) { BUILD_STATS.noBoard++; continue; }
    let e = timed('climb', () => (evaluations++, evaluateLB(cur, from && restart === 0 ? cap * 5 : walkCap * 4, 3)));
    for (let fix = 0; !e && fix < (p.dense ? 40 : 15) && evaluations < maxEvaluations; fix++) {
      // A DENSE start (the boards that can be proven hard are tight ones) that does not solve loses a
      // block, not a shuffle: it is the smallest step back towards a board that does.
      const removable = p.dense ? cur.ctx.blocks.map((b, i) => i).filter((i) => ['normal', 'rail'].includes(cur.ctx.blocks[i].kind) && !cur.ctx.blocks[i].isKey) : [];
      const m = p.dense && removable.length && cur.ctx.blocks.length > 10 && rng() < 0.7 ? removeBlock(cur, pick(rng, removable)) : mutate(p, rng, cur);
      if (!m) continue;
      cur = m;
      e = judge(cur);
    }
    if (!e || !(from && restart === 0) && !realSolvable(cur)) { BUILD_STATS.unsolved++; continue; }
    let x0 = confirm(cur) ?? (from && restart === 0 ? evaluateLB(cur, cap * 5, 1) : null);
    if (!x0) { BUILD_STATS.unsolved++; continue; }
    let top = x0, topCand = cur, since = 0;
    const tops = x0.legal ? [] : [{ cand: cur, e: x0 }];   // the bests found, last = best: the last may fail the final checks, the one before is tried then
    if (x0.legal) top = { ...x0, score: -1e9 };   // a start whose mechanics cost nothing is not a top until the climb has fixed that
    for (let it = 0; it < (p.iterations || 20000) && top.parks < target && evaluations < maxEvaluations && Date.now() < until; it++) {
      let m = mutate(p, rng, cur);
      if (!m) continue;
      if (rng() < (p.kick ?? 0.3)) { const m2 = mutate(p, rng, m); if (m2) m = m2; }
      const me = timed('climb', () => judge(m));
      if (me && me.parks <= ceiling && (me.score >= e.score || (rng() < (p.anneal ?? 0.03) && me.score >= e.score - 10))) {
        // The real board is only searched for a gain: a walk that drifts onto an unsolvable board is
        // brought back to the best one now and then, and a gain is never taken without the check.
        const gain = me.score > e.score;
        if (gain && !timed('real', () => realSolvable(m))) { BUILD_STATS.realUnsolved = (BUILD_STATS.realUnsolved || 0) + 1; }
        else {
          cur = m; e = me;
          // A board that looks like a new best is confirmed exactly; it must have mechanics that bite:
          // proven by a bounded exhaustive search when that finishes (cheap while the budget is small),
          // else the relaxed plan must not be playable. (A world with no mechanic — shapes alone —
          // has nothing to bite: the relaxed board IS the board.)
          if (gain && me.parks >= top.parks) {
            const ce = confirm(m);
            if (ce && ce.score > top.score && !ce.legal) {
              const bite = !p.noBite && m.ctx.gates.some((g) => g.rest || g.plate || g.chameleon) ? timed('bite', () => bitesProven(m, ce.gestures, p.climbBiteCap || 30000)) : null;
              if (bite === false) BUILD_STATS.biteNo = (BUILD_STATS.biteNo || 0) + 1;
              else { top = ce; topCand = m; since = 0; tops.push({ cand: m, e: ce }); if (tops.length > 6) tops.shift(); }
            } else if (ce) BUILD_STATS.confirmNo = (BUILD_STATS.confirmNo || 0) + 1;
          }
        }
      }
      if (++since > (p.stall || 4000)) break;
      if (since % (p.homeEvery || 1500) === 0) { cur = topCand; e = judge(topCand) ?? e; }
    }
    // The finishing checks, from the best board down: the first that passes is the level.
    for (let ti = tops.length - 1; ti >= 0; ti--) {
      const { cand: cur2, e: e2f } = tops[ti];
      // Continuing a level already built: nothing to keep unless the floor went up.
      if (from && e2f.parks <= (p.beat ?? -1)) { BUILD_STATS.noGain = (BUILD_STATS.noGain || 0) + 1; break; }
      if (best && e2f.parks <= best.floor) break;
      const r = finalizeLB(p, cur2, e2f, seed + restart);
      if (r) { best = r; break; }
    }
    if (from && !best) break;
    if (best && best.parks >= target) break;
  }
  if (!best) return null;

  const { level, solution } = best.checked;
  const minDrags = measureGestures({ ...level, solution });
  return {
    W: level.width, H: level.height, gates: level.gates, blocks: level.blocks, oneWay: level.oneWay,
    colorCount: new Set(level.gates.flatMap(colorsOf)).size,
    solution, minDrags, strictExit: true,
    // `parks`: the real count when exact; otherwise the proven floor (and `inexact` + the best plan's size).
    // `parksFloor`: what the board needs even without its mechanics — always a proof.
    parks: best.parks, parksFloor: best.floor, ...(best.exact ? {} : { inexact: true, realParks: best.realParks }),
    ...(best.bite === true ? { bitesProven: true } : {}),
    ...(p.noBite ? { noBite: true } : {}),
    stuckPhases: best.e.stuckPhases, targetParks: target,
    probe: { probed: best.probe.probed, unknown: best.probe.unknown },
    ...(best.parks < target ? { parksShort: target } : {}),
  };
}
