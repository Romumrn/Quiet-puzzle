/**
 * The lab's worlds — one new mechanic each (the fifth gathers two), mixed with
 * some of the OLD mechanics, three levels apiece, to see what they look like and
 * whether they can be played before any of them is taught to the production solver
 * and generator (see `explore.js`).
 *
 * Every board is built from scratch by the production climb (`generator/rush/`),
 * with the old mechanics of its SLOT switched on; the new mechanic is then added to
 * it and the lab's own search judges the result. A slot is one level of the world:
 * which old mechanics it mixes in, and how many parks it aims at.
 *
 * Nothing here ships. `tools/lab-niveaux.mjs` writes `prototype/levels-lab/` and
 * `prototype/lab.html` plays it.
 *
 * Every world keeps to one rule the user set for these: NO DEAD END. A game with
 * no defeat cannot have a level where a player can wedge themselves for good, so
 * a candidate is kept only when the explorer finds no reachable position that has
 * lost its way out (`dead === 0`) — and, for the mechanics that change the rules
 * (plate, chameleon), only when the mechanic actually costs something: the same
 * board without it is a shorter level.
 */

import { EXTRA_SHAPES } from '../../prototype/src/core/block.js';
import { profileOf } from '../realms.js';
import { buildLevel, randomBoard, toLevel, mulberry32 } from '../rush/build.js';
import { solve, probeDead } from './explore.js';

const SHAPE_KEYS = Object.keys(EXTRA_SHAPES);
const same = (a, b) => a.length === b.length && a.every(([x, y]) => b.some(([p, q]) => p === x && q === y));
const isExtra = (cells) => SHAPE_KEYS.some((k) => same(cells, EXTRA_SHAPES[k]));

const range = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));
const pick = (rng, a) => a[Math.floor(rng() * a.length)];

/**
 * @typedef {object} LabWorld
 * @property {string} id
 * @property {object} name           fr / en
 * @property {object} rule           what the player is told, fr / en
 * @property {number[]} board        [W, H]
 * @property {(level:object, rng:Function) => boolean} apply   adds the mechanic; false = unusable board
 * @property {(level:object) => object|null} [without]         the same board with the mechanic taken out
 */

export const LAB_WORLDS = [
  {
    id: 'shapes',
    name: { fr: 'Formes enlacées', en: 'Interlocking shapes' },
    rule: {
      fr: 'Des pièces en L, en zigzag, en U ou en croix. Une pièce ne sort que si toutes ses parties ont le champ libre jusqu’au bord : un bloc posé le long de son chemin, même derrière la partie qui mène, la retient. Un bloc dans le creux d’un U le retient aussi.',
      en: 'L, zigzag, U and cross pieces. A piece leaves only if every part of it has a clear run to the edge.',
    },
    board: [8, 8],
    // Tight boards from the production climb (the shapes are plain cell lists), a few
    // parks each. The climb judges them on the classic one-cell exit rule; the lab
    // then solves them again on the strict one (see `strictExit` in board.js).
    slots: [
      { features: ['large'], parks: 8 },
      { features: ['anchors', 'walls'], parks: 11 },
      { features: ['anchors', 'walls'], parks: 14 },
    ],
    extraShapes: SHAPE_KEYS,
    apply(level) {
      return level.blocks.filter((b) => isExtra(b.cells)).length >= 2;
    },
  },
  {
    id: 'rest',
    name: { fr: 'Portes qui se reposent', en: 'Resting gates' },
    rule: {
      fr: 'Quand un bloc sort par une de ces portes, elle se referme et se repose : un voile la couvre et un chiffre dit combien de gestes il faut encore avant qu’elle rouvre. Peu à peu, le voile se lève. N’importe quel geste compte, et elle rouvre toujours.',
      en: 'When a block leaves through one of these gates it shuts and rests: a veil covers it and a number says how many gestures before it reopens. Any gesture counts, and it always reopens.',
    },
    board: [8, 8],
    // Two or three of the board's gates made to rest after each use. Never beside capacity.
    slots: [
      { features: ['walls'], parks: 8 },
      { features: ['oneway', 'anchors'], parks: 11 },
      { features: ['oneway', 'anchors'], parks: 14 },
    ],
    variants: 4,
    apply(level, rng) {
      const gates = level.gates;
      if (gates.length < 3) return false;
      const chosen = gates.slice().sort(() => rng() - 0.5).slice(0, rng() < 0.5 ? 2 : 3);
      // An uneven rest: two or three gestures, in turn.
      for (const g of chosen) g.rest = rng() < 0.5 ? [2, 3] : [3, 2];
      return true;
    },
    without(level) {
      return { ...level, gates: level.gates.map(({ rest, ...g }) => g) };
    },
  },
  {
    id: 'chameleon',
    name: { fr: 'Portes caméléon', en: 'Chameleon gates' },
    rule: {
      fr: 'Une porte caméléon prend la couleur du dernier bloc qui a quitté la grille, par n’importe quelle porte. Déplacer des blocs ne la change pas : seule une sortie le fait. Tant qu’aucun bloc n’est sorti, ou s’il ne reste plus de bloc de la couleur qu’elle porte, elle reprend la sienne.',
      en: 'A chameleon gate wears the colour of the last block that left the grid, through any gate. Moving blocks does not change it, only an exit does. Before anything has left, or when no block of the colour it wears is left, it goes back to its own colour.',
    },
    board: [8, 8],
    // Any of the board's gates may be the chameleon; the key's exit opens the locks AND sets its colour.
    slots: [
      { features: ['walls'], parks: 8 },
      { features: ['key', 'oneway'], parks: 11 },
      { features: ['key', 'oneway'], parks: 14 },
    ],
    variants: 6,
    apply(level, rng) {
      // Any gate may be the chameleon: the cost check and the dead-end probe decide
      // whether that board is worth keeping.
      if (level.gates.length < 3) return false;
      pick(rng, level.gates).chameleon = true;
      return true;
    },
    without(level) {
      return { ...level, gates: level.gates.map(({ chameleon, ...g }) => g) };
    },
  },
  {
    id: 'plate',
    cap: 8000,
    name: { fr: 'Plaques de pression', en: 'Pressure plates' },
    rule: {
      fr: 'Une porte voilée est fermée : elle ne s’ouvre que tant qu’un bloc — n’importe lequel — se tient sur sa plaque, le rond en pointillés de la même couleur. Dès qu’il la quitte, la porte se referme. Il faut garer un bloc là, exprès, le temps que les autres sortent.',
      en: 'A veiled gate is open only while a block stands on its plate. Step off and it shuts.',
    },
    board: [8, 8],
    slots: [
      { features: ['narrow'], parks: 8 },
      { features: ['joker', 'walls'], parks: 11 },
      { features: ['joker', 'walls'], parks: 14 },
    ],
    variants: 4,
    apply(level, rng) {
      const W = level.width, H = level.height;
      const arrows = new Set((level.oneWay || []).map((a) => a.y * W + a.x));
      const taken = new Set(level.blocks.flatMap((b) => b.cells.map(([dx, dy]) => (b.y + dy) * W + b.x + dx)));
      // A plate in the open, not against a wall: a block has to be able to stop on it.
      const free = [];
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (!taken.has(y * W + x) && !arrows.has(y * W + x)) free.push([x, y]);
      if (!free.length) return false;
      // The plate's gate is the ONLY one of its colour: with another gate of the same
      // colour already open, the plate would seem to do nothing, and the player would
      // take the gate for open from the start.
      const count = new Map();
      for (const gt of level.gates) count.set(gt.color, (count.get(gt.color) || 0) + 1);
      const single = level.gates.filter((gt) => count.get(gt.color) === 1);
      if (!single.length) return false;
      const g = pick(rng, single);
      const [x, y] = pick(rng, free);
      g.plate = { x, y };
      return true;
    },
    without(level) {
      return { ...level, gates: level.gates.map(({ plate, ...g }) => g) };
    },
  },
  {
    id: 'duo',
    cap: 8000,
    name: { fr: 'Plaques et caméléons', en: 'Plates and chameleons' },
    rule: {
      fr: 'Les deux ensemble : une porte voilée ne s’ouvre que tant qu’un bloc se tient sur sa plaque, et une porte caméléon prend la couleur du dernier bloc sorti. Garer un bloc sur la plaque, c’est ouvrir une porte ; le bloc qui sort ensuite décide de la couleur que prendra le caméléon.',
      en: 'Both together: a veiled gate opens only while a block stands on its plate, and a chameleon gate wears the colour of the last block out.',
    },
    board: [8, 8],
    slots: [
      { features: ['walls'], parks: 8 },
      { features: ['walls', 'oneway'], parks: 11 },
      { features: ['oneway', 'anchors'], parks: 14 },
    ],
    variants: 8,
    apply(level, rng) {
      if (level.gates.length < 4) return false;
      if (!LAB_WORLDS.find((w) => w.id === 'plate').apply(level, rng)) return false;
      const rest = level.gates.filter((g) => !g.plate);
      pick(rng, rest).chameleon = true;
      return true;
    },
    without(level) {
      return { ...level, gates: level.gates.map(({ plate, chameleon, ...g }) => g) };
    },
  },
];

/** Playable blocks of a level (walls aside). */
const playableOf = (level) => level.blocks.filter((b) => b.kind !== 'wall').length;

const asLevel = (g) => ({ strictExit: true, width: g.W, height: g.H, gates: g.gates, blocks: g.blocks,
  ...(g.oneWay?.length ? { oneWay: g.oneWay } : {}), timeLimit: 999, moveLimit: 999, starDrags: [0, 0], solution: [] });

/**
 * Candidate boards for a world: `{ level, rng, tries, slot }`, lazily. `shard` = [k, n] takes
 * every n-th draw. The slot rotates with the draw, so every slice works on every level.
 */
function* candidates(world, seedBase, maxTries, shard = [0, 1], slots = null, until = Infinity) {
  const [W, H] = world.board;
  const [k, n] = shard;
  for (let tries = 0; tries < maxTries * n; tries++) {
    if (tries % n !== k) continue;
    if (Date.now() > until) return;
    const allowed = slots ?? world.slots.map((_, i) => i);
    const slot = allowed[Math.floor(tries / n) % allowed.length];
    const { features, parks: goal } = world.slots[slot];
    const seed = seedBase * 100003 + tries * 7919;
    const rng = mulberry32(seed);
    const p = profileOf({ features, W, H, colors: 4, parks: [goal, goal], overshoot: 3 });
    p.maxEvaluations = world.maxEvaluations ?? 4000;
    if (world.extraShapes) p.extraShapes = world.extraShapes;
    const g = buildLevel(p, 0, seed % 100000 + 1);
    if (g) yield { level: { ...asLevel(g), minDrags: g.minDrags ?? null }, rng, tries, slot, climbed: g };
  }
}

/**
 * Draws boards until every slot of the world has one that passes. A candidate is built
 * for ONE slot (its old mechanics, its parks target) and judged on the parks it really
 * needs on the lab's rules.
 *
 * Kept only when: it solves; it has no dead end the sampling can find; and the new
 * mechanic COSTS something — the same board without it is shorter, or does not even solve.
 *
 * On 8×8 the lab's search is a weighted A-star, not exact, so "costs something" is
 * "the same search needs more gestures with the mechanic than without", and the
 * dead-end probe reads a few dozen positions: evidence, not proof.
 */
export function buildLabWorld(world, { seedBase = 1, maxTries = 400, cap = 1500, plays = 30, deadline = 12000,
  shard = [0, 1], verbose = false, slots = null, until = Infinity } = {}) {
  // Two budgets: a cheap one to find out whether a board is worth anything, and the world's own
  // (plates make the search wander: it needs far more positions to find the same win).
  const bigCap = Math.max(cap, world.cap ?? cap);
  const wanted = slots ?? world.slots.map((_, i) => i);
  const found = new Map();
  const why = (tries, reason) => { if (verbose) console.error(`  try ${tries}: ${reason}`); };
  for (const { level: drawn, rng: r0, tries, slot } of candidates(world, seedBase, maxTries, shard, wanted, until)) {
    if (wanted.every((k) => found.has(k))) break;
    if (found.has(slot)) continue;
    const target = world.slots[slot].parks;
    // The board without the mechanic, once: cheap, and it says whether this board can reach the
    // slot at all (the mechanic adds a few gestures, never ten) before paying for the dear solve.
    const s0 = world.without ? solve(world.without(JSON.parse(JSON.stringify(drawn))), { cap }) : null;
    if (s0?.found) {
      const base = s0.gestures - playableOf(drawn);
      if (base > target + 2 || base < target - 8) { why(tries, `${base} parks before the mechanic, slot ${slot} wants ${target}`); continue; }
    }
    // Some mechanics (a gate added somewhere) have many places to go: try several
    // on the same board, which is cheap next to drawing a new one.
    for (let v = 0; v < (world.variants ?? 1) && !found.has(slot); v++) {
      const level = JSON.parse(JSON.stringify(drawn));
      if (!world.apply(level, v === 0 ? r0 : mulberry32(tries * 131 + v * 7919 + seedBase))) { why(tries, 'mechanic does not fit the board'); break; }

      // The production solver's count is for the one-cell exit rule and for gates that do
      // not rest: the lab solves every level itself.
      let s = solve(level, { cap });
      if (!s.found && !s.lost && bigCap > cap) s = solve(level, { cap: bigCap });
      if (!s.found) { why(tries, s.lost ? 'lost from the start' : 'not solved within the budget'); continue; }
      const parks = s.gestures - playableOf(level);
      if (parks < target - 1 || parks > target + 3) { why(tries, `${parks} parks, slot ${slot} wants ${target}`); continue; }

      if (s0) {
        if (s0.found && s0.gestures >= s.gestures) { why(tries, `the mechanic costs nothing (${s.gestures} vs ${s0.gestures})`); continue; }
      }
      // Sampling is the slow part: bounded in time, and a level the probe cannot
      // read (too many positions it gave up on) is no better than one with a dead end.
      const probe = probeDead(level, { plays, rng: r0, cap: 2500, deadline: Date.now() + deadline });
      if (probe.dead > 0) { why(tries, `dead end found (${probe.dead} of ${probe.probed} positions)`); continue; }
      if (probe.probed < 8 || probe.unknown > probe.probed * 0.25) { why(tries, `${probe.unknown} of ${probe.probed} positions unread`); continue; }
      why(tries, `KEPT, slot ${slot}, ${parks} parks`);
      process.stderr.write(`KEPT ${world.id} slot ${slot}: ${parks} parks (try ${tries})\n`);
      found.set(slot, { level, parks, minGestures: s.gestures, probe, tries, slot });
    }
  }
  return [...found.keys()].sort((a, b) => a - b).map((k) => found.get(k));
}
