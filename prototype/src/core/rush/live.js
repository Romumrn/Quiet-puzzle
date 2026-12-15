/**
 * The exact solver, asked about a board IN PLAY — what the hint runs before
 * pointing at anything or charging for it.
 *
 * Anchors and one-way cells make some gestures irreversible: an anchor pushed
 * too early can stand where another block had to pass, and nothing can move it
 * back. The reference solution cannot tell that the player has left it for good,
 * and a hint read from it can point at a block that moves but no longer leads
 * anywhere. A hint must never be wrong, so it comes from a search started where
 * the player stands.
 *
 * Only on a tap of the bulb, never after every gesture, and in a worker: on a
 * low-end phone the search can take a couple of seconds, and the screen must
 * not freeze while it thinks.
 */

import { newState, sideOf } from './engine.js';
import { findSolution, solveParks, replay } from './solve.js';
import { pathTo } from '../solver.js';
import { makeEngine, DIRS as RULE_DIRS } from './newRules.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Search budget, in states. Sized for a 1 GB phone: the search keeps every
 * state it has seen, and this bounds both the memory and the wait on a slow
 * CPU (measures in AGENTS.md). Past it nothing is proven either way, and the
 * bulb says it has no hint rather than guess.
 */
export const LIVE_BUDGET = 15000;

/**
 * The search engine's view of `board` as it stands: every block of the level,
 * the ones already out at position -1, so that a key's lock still finds its
 * key by index; the gates with the room they have LEFT.
 */
export function engineOf(board) {
  const W = board.W;
  const index = new Map(board.level.blocks.map((b, i) => [b.id, i]));
  const blocks = board.level.blocks.map((b) => {
    const c = b.condition;
    return {
      cells: b.cells, kind: b.kind || 'normal', axis: b.axis || null, dir: b.dir || null,
      color: b.color, ...(b.colors ? { colors: b.colors } : {}), ...(b.isKey ? { isKey: true } : {}),
      condition: c && c.type === 'block' ? { type: 'block', index: index.get(c.id) } : c || null,
      cost: b.cells.length * (b.kind === 'bulky' ? 2 : 1),
    };
  });
  const arrows = new Int8Array(W * board.H);
  for (const [k, [dx, dy]] of board.arrows) {
    arrows[k] = 1 + DIRS.findIndex(([ax, ay]) => ax === dx && ay === dy);
  }
  const ctx = { W, H: board.H, gates: board.gates.map((g) => ({ ...g })), blocks, arrows };
  ctx.hasArrows = arrows.some((a) => a);
  const pos = board.level.blocks.map((b) => {
    const live = board.blocks.get(b.id);
    return live ? live.y * W + live.x : -1;
  });
  return { ctx, state: newState(ctx, pos) };
}

/**
 * The search itself — what the worker runs.
 * @returns {{status:'dead'} | {status:'unknown'} | {status:'ok', first:object|null}}
 *          `first` is the first gesture of a solution from here, safe exits
 *          included: `{type:'exit', i, p, dx, dy, gate}` or `{type:'park', i, to}`.
 */
export function searchFrom(ctx, state, budget = LIVE_BUDGET) {
  const r = findSolution(ctx, state, budget);
  if (!r) return { status: 'unknown' };
  if (r.dead) return { status: 'dead' };
  return { status: 'ok', first: replay(ctx, state.pos, r.moves).steps[0] || null };
}

// ---------------------------------------------------------------------------------------------
// The NEW rules (worlds 50+): strict exit, resting gates, plates, chameleon gates. The engine above
// does not know them, so a hint or a verdict from it would be a guess — and a hint is never a guess.
// These boards go through `newRules.js` instead (the engine that built and checked the levels).
// ---------------------------------------------------------------------------------------------

let hintPlan = [];   // the plan the bulb is following on the new rules: [{ step, s: position after it }]

/** Does this board play by the new rules? */
export const usesNewRules = (board) => board.strictExit || board.gates.some((g) => g.rest || g.plate || g.chameleon);

/** The new engine's view of `board` as it stands: the level's own gates, and the position with the extras. */
export function newRulesOf(board) {
  const { ctx } = engineOf(board);
  ctx.gates = board.level.gates.map((g) => ({ ...g }));
  const n = ctx.blocks.length;
  const rests = ctx.gates.map((g, k) => (g.rest ? k : -1)).filter((k) => k >= 0);
  const chameleon = ctx.gates.some((g) => g.chameleon);
  const state = new Int16Array(n + 2 * rests.length + (chameleon ? 1 : 0));
  board.level.blocks.forEach((b, i) => {
    const live = board.blocks.get(b.id);
    state[i] = live ? live.y * board.W + live.x : -1;
  });
  rests.forEach((k, r) => {
    const g = board.gates[k];
    state[n + 2 * r] = g.cool || 0;
    state[n + 2 * r + 1] = (g.uses || 0) % [].concat(g.rest).length;
  });
  if (chameleon) {
    const c = board.lastColor;
    state[n + 2 * rests.length] = c !== null && c !== undefined && board._colourLeft(c) ? c : -1;
  }
  return { ctx, state };
}

/** A step of the new engine, in the shape `toAdvice` reads. */
function adviceStep(step) {
  if (!step) return null;
  if (!step.exit) return { type: 'park', i: step.i, to: step.to };
  const [dx, dy] = RULE_DIRS[step.d];
  return { type: 'exit', i: step.i, p: step.p, dx, dy, gate: step.gate };
}

/**
 * The bulb's search on the new rules. A greedy search (weight 3) finds a win fast; if it visits the
 * whole region without one, the position is proven lost. Out of budget proves nothing.
 */
export function searchNew(ctx, state, budget = LIVE_BUDGET) {
  const eng = makeEngine(ctx);
  let r = eng.search(state, { cap: budget, weight: 3, plan: true, approx: false });
  // Out of budget proves nothing; a much greedier search often still finds a way (not the shortest).
  if (!r.found && !r.exhausted) r = eng.search(state, { cap: budget, weight: 10, plan: true, approx: false });
  if (r.found) return { status: 'ok', first: adviceStep(r.steps[0]), plan: r.steps.map((st) => ({ step: adviceStep(st), s: Array.from(st.s) })) };
  return { status: r.exhausted ? 'dead' : 'unknown' };
}

/** The editor's verdict on the new rules: the fewest gestures when the budget allows, else any win. */
export function gridVerdictNew(ctx, state, budget = EDITOR_BUDGET) {
  const eng = makeEngine(ctx);
  const playable = ctx.blocks.filter((b) => b.kind !== 'wall').length;
  let r = eng.search(state, { cap: budget, weight: 1, approx: false });
  const proven = r.found;
  if (!r.found && !r.exhausted) r = eng.search(state, { cap: LIVE_BUDGET, weight: 3, approx: false });
  if (r.exhausted) return { status: 'dead' };
  if (!r.found) return { status: 'unknown' };
  return { status: 'ok', proven, gestures: r.gestures, parks: r.gestures - playable };
}

/** Can the board still be cleared from here? true / false, or null when out of budget. */
export function stillSolvable(board, budget = LIVE_BUDGET) {
  const neu = usesNewRules(board);
  const { ctx, state } = neu ? newRulesOf(board) : engineOf(board);
  const r = neu ? searchNew(ctx, state, budget) : searchFrom(ctx, state, budget);
  return r.status === 'unknown' ? null : r.status === 'ok';
}

/**
 * Budget of the editor's check, in states. Twice the bulb's: the player asked
 * and waits for a verdict, but it still has to fit a 1 GB phone (the search
 * keeps every state it has seen — about 2 KB each, see LIVE_BUDGET).
 */
export const EDITOR_BUDGET = 30000;

/** Gestures as the game counts them: consecutive steps of the same block are one. */
export function gesturesOf(steps) {
  let n = 0;
  steps.forEach((s, k) => { if (!k || steps[k - 1].i !== s.i) n++; });
  return n;
}

/**
 * The editor's check: can this grid be cleared, and in how few gestures?
 *
 * The exact search first (`solveParks`, the fewest parks — a park being a block
 * moved aside without leaving): its answer is the true minimum, `proven`. Out
 * of budget, the best-first search (`findSolution`) can still prove the grid
 * solvable, with a solution that may not be the shortest. The old check asked
 * the exits-only solver, and called unsolvable any grid where one block had to
 * be moved out of another's way first.
 *
 * @returns {{status:'dead'} | {status:'unknown'}
 *          | {status:'ok', proven:boolean, gestures:number, parks:number}}
 */
export function gridVerdict(ctx, state, budget = EDITOR_BUDGET) {
  let moves;
  const exact = solveParks(ctx, state.pos, budget, state);
  if (exact) {
    if (exact.parks === Infinity) return { status: 'dead' };
    moves = exact.moves;
  } else {
    const r = findSolution(ctx, state, LIVE_BUDGET);
    if (!r) return { status: 'unknown' };
    if (r.dead) return { status: 'dead' };
    moves = r.moves;
  }
  const { steps } = replay(ctx, state.pos, moves);
  return {
    status: 'ok', proven: !!exact,
    gestures: gesturesOf(steps), parks: steps.filter((s) => s.type === 'park').length,
  };
}

/** The verdict on a board the editor drew — in the worker, like the bulb. */
export function checkGrid(board) {
  if (usesNewRules(board)) { const { ctx, state } = newRulesOf(board); return run(ctx, state, 'gridNew'); }
  const { ctx, state } = engineOf(board);
  return run(ctx, state, 'grid');
}

const TASKS = { hint: searchFrom, grid: gridVerdict, hintNew: searchNew, gridNew: gridVerdictNew };

let worker = null;
let jobs = 0;

/** Runs a search in a worker when the platform has one, inline otherwise (Node, tests). */
function run(ctx, state, task = 'hint') {
  const inline = () => TASKS[task](ctx, state);
  if (worker === null && typeof Worker !== 'undefined') {
    try { worker = new Worker(new URL('./hintWorker.js', import.meta.url), { type: 'module' }); } catch { worker = false; }
  }
  if (!worker) return Promise.resolve(inline());
  const job = ++jobs;
  return new Promise((resolve) => {
    const done = (result) => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      resolve(result);
    };
    const onMessage = ({ data }) => { if (data.job === job) done(data.result); };
    // A worker that fails to load proves nothing: inline, this once and after.
    const onError = () => { worker.terminate(); worker = false; done(inline()); };
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.postMessage({ job, task, ctx, state });
  });
}

/**
 * A gesture of the search, as the game's hint `{ id, gate, path }`. The search
 * only knows destinations; the path is the cell-by-cell route, which is what
 * the hint's ghost travels along. A slider's gesture is one straight run.
 */
function toAdvice(board, step) {
  const id = board.level.blocks[step.i].id;
  const block = board.blocks.get(id);
  const from = { x: block.x, y: block.y };
  const p = step.type === 'park' ? step.to : step.p;
  const to = { x: p % board.W, y: Math.floor(p / board.W) };
  const path = (block.kind !== 'slide' && pathTo(board, id, to.x, to.y)) || [from, to];
  return { id, gate: step.type === 'park' ? null : sideOf(step.dx, step.dy), path };
}

/**
 * What the bulb should say.
 * @returns {Promise<{dead:true} | {advice:object|null}>}
 *   dead   : proven — no way to win from here; the player restarts.
 *   advice : a gesture that provably still leads to a win, or null when the
 *            search found none in budget. Never a guess.
 */
export async function askHint(board) {
  // Untouched, the board is the one the reference solution was replayed on
  // when the level was built: its first step is proven, and free to give.
  const untouched = !board.exited.length
    && board.level.blocks.every((b) => board.blocks.get(b.id)?.x === b.x && board.blocks.get(b.id)?.y === b.y);
  if (untouched && board.level.solution?.length) {
    const ref = board.hint();
    if (ref) return { advice: ref };
  }
  const neu = usesNewRules(board);
  const { ctx, state } = neu ? newRulesOf(board) : engineOf(board);
  // New rules: each search is greedy, so two searches from two neighbouring positions may disagree and a
  // player who follows the bulb could be sent back and forth. A plan already found is followed while the
  // player stays on it (or has just played its next step), and only searched again once they leave it.
  if (neu) {
    const k = hintPlan.findIndex((p) => p.s.length === state.length && p.s.every((v, j) => v === state[j]));
    if (k >= 0 && hintPlan[k + 1]) { hintPlan = hintPlan.slice(k + 1); return { advice: toAdvice(board, hintPlan[0].step) }; }
  }
  const r = await run(ctx, state, neu ? 'hintNew' : 'hint');
  if (r.status === 'dead') return { dead: true };
  if (r.status === 'ok') {
    if (neu) hintPlan = (r.plan || []).map((p) => ({ step: p.step, s: Int16Array.from(p.s) }));
    return { advice: r.first ? toAdvice(board, r.first) : null };
  }
  return { advice: null };
}
