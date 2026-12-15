/**
 * Level ⇄ engine context, for the new worlds (see `engine.js`).
 *
 * A level is the game's own format (`gates`, `blocks` with `id`/`x`/`y`, `oneWay`); the engine reads
 * a context (flat arrays, blocks by index). `ctxOfLevel` and `levelOfCtx` are the two directions.
 */

import { colorsOf } from '../../prototype/src/core/rush/engine.js';

export function ctxOfLevel(level) {
  const { width: W, height: H } = level;
  const index = new Map(level.blocks.map((b, i) => [b.id, i]));
  const blocks = level.blocks.map((b) => {
    const out = { cells: b.cells, kind: b.kind, axis: b.axis || null, dir: b.dir || null, color: b.color,
      cost: b.cells.length * (b.kind === 'bulky' ? 2 : 1) };
    if (b.colors) out.colors = b.colors;
    if (b.isKey) out.isKey = true;
    if (b.condition) out.condition = b.condition.type === 'block' ? { type: 'block', index: index.get(b.condition.id) } : b.condition;
    return out;
  });
  const arrows = new Int8Array(W * H);
  for (const a of level.oneWay || []) {
    arrows[a.y * W + a.x] = 1 + [[1, 0], [-1, 0], [0, 1], [0, -1]].findIndex(([dx, dy]) => dx === a.dx && dy === a.dy);
  }
  const gates = level.gates.map((g) => ({ ...g }));
  return { ctx: { W, H, gates, blocks, arrows, hasArrows: arrows.some((a) => a) },
    pos: Int16Array.from(level.blocks.map((b) => b.y * W + b.x)),
    ids: level.blocks.map((b) => b.id) };
}

/** The level object (game format) for a context and a starting position. */
export function levelOfCtx(ctx, pos) {
  const W = ctx.W;
  const blocks = ctx.blocks.map((b, i) => {
    const out = { id: i + 1, color: b.color, cells: b.cells, x: pos[i] % W, y: Math.floor(pos[i] / W),
      kind: b.kind, axis: b.axis || null, dir: b.dir || null };
    if (b.colors) out.colors = b.colors;
    if (b.isKey) out.isKey = true;
    if (b.condition) out.condition = b.condition.type === 'block' ? { type: 'block', id: b.condition.index + 1 } : b.condition;
    return out;
  });
  const oneWay = [];
  ctx.arrows?.forEach((a, k) => {
    if (a) { const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][a - 1]; oneWay.push({ x: k % W, y: Math.floor(k / W), dx, dy }); }
  });
  const gates = ctx.gates.map(({ side, start, length, color, rest, plate, chameleon }) => ({
    side, start, length, color,
    ...(rest ? { rest } : {}), ...(plate ? { plate } : {}), ...(chameleon ? { chameleon: true } : {}),
  }));
  return { width: W, height: ctx.H, strictExit: true, gates, blocks, ...(oneWay.length ? { oneWay } : {}) };
}

/** The engine's position for a `Board` (by the order of `ids`). */
export function stateOfBoard(engine, board, ids) {
  const s = new Int16Array(engine.size);
  ids.forEach((id, i) => { const b = board.blocks.get(id); s[i] = b ? b.y * board.W + b.x : -1; });
  engine.restGates.forEach((k, r) => {
    const g = board.gates[k];
    s[engine.n + 2 * r] = g.cool || 0;
    s[engine.n + 2 * r + 1] = (g.uses || 0) % [].concat(g.rest).length;
  });
  if (engine.hasChameleon) {
    const c = board.lastColor;
    s[engine.lastSlot] = c !== null && c !== undefined && board._colourLeft(c) ? c : -1;
  }
  return s;
}

export { colorsOf };
