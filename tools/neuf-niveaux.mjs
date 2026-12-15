#!/usr/bin/env node
/**
 * The twenty new worlds (realms 50–69, levels 1001–1400): build their levels, then assemble them.
 * Everything lives beside the old pipeline, none of it touches it: the first thousand levels, their
 * generator and their files are frozen.
 *
 *   node tools/neuf-niveaux.mjs --shard 0/15            # build this slice of the 400 slots (resumable)
 *   node tools/neuf-niveaux.mjs --shard 0/15 --realm 66 # only one world
 *   node tools/neuf-niveaux.mjs --shard 0/15 --improve # second pass: rebuild the slots that came out easier than asked, keep the better
 *   node tools/neuf-niveaux.mjs --status                # which slots exist
 *   node tools/neuf-niveaux.mjs --assemble              # deal the built slots out along each world's sawtooth
 *
 * A slot is one level of one world: its target comes from `realmShape` (the same sawtooth as every
 * other world, shared with the game — a hard level closes each cycle, the last level of the world is
 * its summit). Built slots are kept one file each in `prototype/levels-neuf/slots/`, so a stopped run
 * resumes; `--assemble` writes `prototype/levels-neuf/monde-<id>.json` and `index.json`. Nothing is
 * published: no database, no `prototype/levels/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NEW_REALMS, FIRST_REALM, LEVELS_PER_REALM } from '../generator/neuf/mondes.js';
import { buildLevel, buildLevelLB, BUILD_STATS, TIMES } from '../generator/neuf/build.js';
import { realmShape } from '../prototype/src/core/sawtooth.js';
import { limitsFor } from '../generator/curve.js';
import { ctxOfLevel, colorsOf } from '../generator/neuf/level.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'prototype', 'levels-neuf');
const args = process.argv.slice(2);
// `--lb`: the CERTIFIED pass (see `buildLevelLB` in build.js) — its slots live apart, in `slots-lb/`, and
// `parks` there is a proven floor (or the exact count). The first pass's `slots/` are left as they are.
const LB = args.includes('--lb');
const oldSlotsDir = path.join(dir, 'slots');
const slotsDir = path.join(dir, LB ? 'slots-lb' : 'slots');
fs.mkdirSync(slotsDir, { recursive: true });

const flag = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const shard = flag('--shard', null)?.split('/').map(Number) ?? [0, 1];
const only = flag('--realm', null) !== null ? Number(flag('--realm')) : null;
const attempts = Number(flag('--attempts', 4));
const FIRST_LEVEL = 1001;

const slotFile = (realm, k) => path.join(slotsDir, `${realm}-${k}.json`);
const tasks = [];
for (let r = FIRST_REALM; r < FIRST_REALM + NEW_REALMS.length; r++) for (let k = 0; k < LEVELS_PER_REALM; k++) tasks.push([r, k]);

if (args.includes('--status')) {
  for (const R of NEW_REALMS) {
    const have = [...Array(LEVELS_PER_REALM).keys()].filter((k) => fs.existsSync(slotFile(R.id, k))).length;
    console.log(`${R.id} ${R.name.fr.padEnd(22)} ${have}/${LEVELS_PER_REALM}`);
  }
  process.exit(0);
}

/** The game refuses a gate no block can use (test.mjs: "aucune porte ne sert une couleur absente"). A climb that
 *  removed the last block of a colour can leave one; it plays no part, so it goes at assembly. A chameleon
 *  gate wears other colours, and a joker leaves by any gate: neither is ever dropped. */
function servedGates(g) {
  const live = g.blocks.filter((b) => b.kind !== 'wall');
  if (live.some((b) => b.kind === 'joker')) return g.gates;
  const colours = new Set(live.flatMap((b) => colorsOf(b)));
  return g.gates.filter((x) => x.chameleon || colorsOf(x).some((c) => colours.has(c)));
}

if (args.includes('--assemble')) {
  const index = { version: 1, generatedOn: new Date().toISOString().slice(0, 10), levelsPerRealm: LEVELS_PER_REALM,
    firstLevel: FIRST_LEVEL, totalLevels: 0, realms: [] };
  for (const R of NEW_REALMS) {
    const pool = [];
    for (let k = 0; k < LEVELS_PER_REALM; k++) {
      if (fs.existsSync(slotFile(R.id, k))) pool.push(JSON.parse(fs.readFileSync(slotFile(R.id, k), 'utf8')));
    }
    if (pool.length < LEVELS_PER_REALM) { console.log(`${R.id} ${R.name.fr}: ${pool.length}/${LEVELS_PER_REALM} built, skipped`); continue; }
    // As in the old generator: measured, then dealt out by rank along the sawtooth.
    const shape = realmShape(R.id, LEVELS_PER_REALM);
    const weigh = (g) => g.parks * 10 + g.minDrags / 10;
    pool.sort((a, b) => weigh(a) - weigh(b));
    const slots = shape.map((s, k) => ({ ...s, k })).sort((a, b) => a.f - b.f || a.k - b.k);
    const placed = new Array(LEVELS_PER_REALM);
    slots.forEach((s, rank) => { placed[s.k] = { ...pool[rank], tier: s.tier }; });
    const first = FIRST_LEVEL + (R.id - FIRST_REALM) * LEVELS_PER_REALM;
    const levels = placed.map((g, k) => {
      const n = first + k;
      const { starDrags, moveLimit, timeLimit, playable } = limitsFor(n, g);
      return {
        levelId: `lvl_${n}`, number: n, realm: R.name.en, difficulty: R.difficulty.en,
        width: g.W, height: g.H, colorCount: g.colorCount, moveLimit, timeLimit, minDrags: g.minDrags,
        parks: g.parks, stuckPhases: g.stuckPhases,
        ...(g.tier ? { tier: g.tier } : {}), ...(g.parksShort ? { parksShort: g.parksShort } : {}),
        strictExit: true,
        objective: { type: 'clear_all', target: playable }, starDrags, estimatedTime: timeLimit,
        gates: servedGates(g), ...(g.oneWay?.length ? { oneWay: g.oneWay } : {}), blocks: g.blocks, solution: g.solution,
      };
    });
    fs.writeFileSync(path.join(dir, `monde-${R.id}.json`), JSON.stringify({ realm: R.id, name: R.name, levels }));
    index.realms.push({ id: R.id, name: R.name, difficulty: R.difficulty, introduces: R.introduces, hue: R.hue, palette: R.palette,
      mechanics: R.mech, features: R.features, file: `monde-${R.id}.json`, first, last: first + LEVELS_PER_REALM - 1 });
    index.totalLevels += levels.length;
    console.log(`${R.id} ${R.name.fr}: ${levels.map((l) => l.parks).join(' ')}`);
  }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index));
  console.log(`index: ${index.realms.length} worlds, ${index.totalLevels} levels`);
  process.exit(0);
}

// Certified build: climb every slot from what exists (its own certified level, else the first pass's one),
// replace it only by a level whose floor is higher.
if (LB) {
  const minutes = Number(flag('--minutes-per', 10));
  const stopLB = Date.now() + Number(flag('--minutes', 100000)) * 60000;
  const todo = tasks.filter((t, i) => i % shard[1] === shard[0] && (only === null || t[0] === only) && (flag('--slot', null) === null || t[1] === Number(flag('--slot'))));
  const tgt = ([r, k]) => { const R = NEW_REALMS.find((x) => x.id === r); return Math.round(R.parks[0] + (R.parks[1] - R.parks[0]) * realmShape(r, LEVELS_PER_REALM)[k].f); };
  const parksOf = ([r, k]) => (fs.existsSync(slotFile(r, k)) ? JSON.parse(fs.readFileSync(slotFile(r, k), 'utf8')).parks : -1);
  const deficitOf = new Map(todo.map((t) => [t, tgt(t) - parksOf(t)]));
  todo.sort((a, b) => deficitOf.get(b) - deficitOf.get(a));
  for (const [realm, k] of todo) {
    if (Date.now() > stopLB) { console.log('time limit reached'); break; }
    const R = NEW_REALMS.find((x) => x.id === realm);
    const target = tgt([realm, k]);
    const have = fs.existsSync(slotFile(realm, k)) ? JSON.parse(fs.readFileSync(slotFile(realm, k), 'utf8')) : null;
    if (have && have.parks >= target + Number(flag('--over', 0))) continue;
    const oldFile = path.join(oldSlotsDir, `${realm}-${k}.json`);
    const src = have || (fs.existsSync(oldFile) ? JSON.parse(fs.readFileSync(oldFile, 'utf8')) : null);
    const f = realmShape(realm, LEVELS_PER_REALM)[k].f;
    const n = FIRST_LEVEL + (realm - FIRST_REALM) * LEVELS_PER_REALM + k;
    const base = Number(flag('--base', 0));
    const t0 = Date.now();
    let grid = null;
    // `--nobite`: the harder pass. From the fifth level of a world on, a level need not prove that its
    // mechanics change the solution; only that the board is hard (a proven floor). The first levels of
    // a world still have to teach the mechanic.
    const NB = process.argv.includes('--nobite') && k >= 4;
    const prof = { ...R.profile, restarts: 1, maxMs: minutes * 60000, lbCap: 30000, addBlock: 0.15, noBite: NB, beat: have ? (have.parksFloor ?? have.parks) : -1 };
    const floorOf = (g) => g.parksFloor ?? g.parks;
    // A world of the new mechanics whose level is still low is rebuilt from a fresh board of BIG pieces:
    // few free cells means few moves per state, so a high floor can be proven in reasonable time (the
    // worlds of shapes alone reach 14 and more that way). Else the level in hand is climbed on.
    const mechanical = R.mech.some((m) => m !== 'shapes');
    const weak = !have || floorOf(have) < (NB ? target : 8);
    if (mechanical && weak) {
      // Two kinds of tight start, one per round: big pieces, or a board packed to the brim and thinned
      // until it solves. (A level is only replaced by a higher floor, so trying both costs nothing.)
      const dense = Math.floor(base / 3) % 2 === 1;
      const tight = dense
        ? { ...R.profile, dense: true, fill: [0.84, 0.92], fillTries: 2500, restarts: 4, maxMs: minutes * 60000, lbCap: 30000, addBlock: 0.15, noBite: NB }
        : { ...R.profile, largeShapes: true, minShapeSize: 2, fill: [0.58, 0.66], restarts: 4, maxMs: minutes * 60000, lbCap: 30000, addBlock: 0.15, noBite: NB };
      grid = buildLevelLB(tight, f, n + (base + 31) * 100000);
    }
    for (let a = 0; a < attempts && !grid; a++) {
      if (src) {
        const { ctx, pos } = ctxOfLevel({ width: src.W, height: src.H, gates: src.gates, blocks: src.blocks, oneWay: src.oneWay, strictExit: true });
        for (const b of ctx.blocks) b.cost = b.cells.length;
        grid = buildLevelLB(prof, f, n + (base + a) * 100000, { ctx, pos });
      }
    }
    // Nothing from the existing board (and no certified level yet): a fresh board, a few restarts.
    if (!grid && !have) grid = buildLevelLB({ ...R.profile, restarts: 8, maxMs: minutes * 60000, lbCap: 30000, addBlock: 0.15 }, f, n + (base + 77) * 100000);
    const sec = ((Date.now() - t0) / 1000).toFixed(0);
    if (!grid) { console.log(`${realm}/${k}: NOTHING in ${sec}s${have ? ` (kept ${have.parks})` : ''}`); continue; }
    if (have && (grid.parksFloor ?? grid.parks) <= (have.parksFloor ?? have.parks)) { console.log(`${realm}/${k}: kept ${have.parks} (new ${grid.parks}) in ${sec}s`); continue; }
    fs.writeFileSync(slotFile(realm, k), JSON.stringify(grid));
    console.log(`${realm}/${k}: ${grid.parks} parks, floor ${grid.parksFloor}${grid.inexact ? ` (real ≤ ${grid.realParks})` : ' exact'} (asked ${grid.targetParks}) in ${sec}s${have ? ` (was ${have.parks})` : ''}`);
  }
  console.log('stats', JSON.stringify(BUILD_STATS), JSON.stringify(TIMES));
  process.exit(0);
}

// Build: every n-th slot, hardest first (they are the ones that take the time).
const slotOnly = flag('--slot', null) !== null ? Number(flag('--slot')) : null;
const mine = tasks.filter((t, i) => i % shard[1] === shard[0] && (only === null || t[0] === only) && (slotOnly === null || t[1] === slotOnly));
const targetOf = (realm, k) => {
  const R = NEW_REALMS.find((x) => x.id === realm);
  return Math.round(R.parks[0] + (R.parks[1] - R.parks[0]) * realmShape(realm, LEVELS_PER_REALM)[k].f);
};
if (args.includes('--improve')) {
  // The second pass goes to the levels furthest below what is asked first: an easy level in a hard
  // world is what a player notices, whatever the time left.
  const deficit = ([r, k]) => targetOf(r, k) - (fs.existsSync(slotFile(r, k)) ? JSON.parse(fs.readFileSync(slotFile(r, k), 'utf8')).parks : 0);
  const memo = new Map(mine.map((t) => [t, deficit(t)]));
  mine.sort((a, b) => memo.get(b) - memo.get(a));
} else mine.sort((a, b) => realmShape(b[0], LEVELS_PER_REALM)[b[1]].f - realmShape(a[0], LEVELS_PER_REALM)[a[1]].f);
const improve = args.includes('--improve');
const slack = Number(flag('--slack', 2));
const stopAt = Date.now() + Number(flag('--minutes', 100000)) * 60000;
for (const [realm, k] of mine) {
  if (Date.now() > stopAt) { console.log('time limit reached'); break; }
  const have = fs.existsSync(slotFile(realm, k)) ? JSON.parse(fs.readFileSync(slotFile(realm, k), 'utf8')) : null;
  const R0 = NEW_REALMS.find((x) => x.id === realm);
  const target = Math.round(R0.parks[0] + (R0.parks[1] - R0.parks[0]) * realmShape(realm, LEVELS_PER_REALM)[k].f);
  if (have && (!improve || have.parks >= target - slack)) continue;
  if (!have && improve) continue;
  const R = NEW_REALMS.find((x) => x.id === realm);
  const f = realmShape(realm, LEVELS_PER_REALM)[k].f;
  const n = FIRST_LEVEL + (realm - FIRST_REALM) * LEVELS_PER_REALM + k;
  const t0 = Date.now();
  let grid = null;
  // The second pass uses other seeds than the first, and only replaces a slot by a harder level.
  const base = Number(flag('--base', improve ? 5 : 0));
  if (args.includes('--continue') && have) {
    // Goes on climbing from the level already built (several seeds = several walks from it).
    const { ctx, pos } = ctxOfLevel({ width: have.W, height: have.H, gates: have.gates, blocks: have.blocks, oneWay: have.oneWay, strictExit: true });
    for (const b of ctx.blocks) b.cost = b.cells.length;
    for (let a = 0; a < attempts; a++) {
      const g = buildLevel({ ...R.profile, restarts: 1, beat: have.parks }, f, n + (base + a) * 100000, { ctx: { ...ctx, gates: ctx.gates.map((x) => ({ ...x })) }, pos });
      if (g && (!grid || g.parks > grid.parks)) grid = g;
      if (grid && grid.parks >= target) break;
    }
  } else for (let a = 0; !grid && a < attempts; a++) grid = buildLevel(R.profile, f, n + (base + a) * 100000);
  const sec = ((Date.now() - t0) / 1000).toFixed(0);
  if (!grid) { console.log(`${realm}/${k}: NOTHING in ${sec}s`); continue; }
  if (have && grid.parks <= have.parks) { console.log(`${realm}/${k}: kept ${have.parks} (new ${grid.parks}) in ${sec}s`); continue; }
  fs.writeFileSync(slotFile(realm, k), JSON.stringify(grid));
  console.log(`${realm}/${k}: ${grid.parks} parks (asked ${grid.targetParks})${grid.inexact ? ' inexact' : ''} in ${sec}s${have ? ` (was ${have.parks})` : ''}`);
}
console.log('stats', JSON.stringify(BUILD_STATS), JSON.stringify(TIMES));
