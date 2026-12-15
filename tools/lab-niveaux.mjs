#!/usr/bin/env node
/**
 * Lab levels — a few levels of each NEW mechanic, to see them and play them.
 *
 *   node tools/lab-niveaux.mjs                 # every lab world
 *   node tools/lab-niveaux.mjs plate           # one world (ids in generator/lab/worlds.js)
 *   node tools/lab-niveaux.mjs --tries 120     # draw more boards per world
 *   node tools/lab-niveaux.mjs plate --shard 2/8 --seed 1    # one slice of the draws (8x8 levels take
 *                                                            # minutes each: run the slices side by side)
 *   node tools/lab-niveaux.mjs --merge         # assemble lab.json from the slices
 *
 * Writes `prototype/levels-lab/lab.json`, read by `prototype/lab.html`. Nothing
 * here reaches the game's level database or its players.
 *
 * Every level it keeps has been SOLVED on the game's real `Board` and sampled for
 * dead ends (a position that can no longer be won): see `generator/lab/explore.js`
 * for what that does and does not prove.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LAB_WORLDS, buildLabWorld } from '../generator/lab/worlds.js';
import { REALMS, FEATURES } from '../generator/realms.js';
import { limitsFor } from '../generator/curve.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'prototype', 'levels-lab', 'lab.json');

const args = process.argv.slice(2);
const flag = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const VALUE_FLAGS = ['--tries', '--seed', '--shard', '--deadline', '--minutes', '--slots'];
const only = args.filter((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(args[i - 1]));
const tries = Number(flag('--tries', 80));
const seedBase = Number(flag('--seed', 1));
const deadline = Number(flag('--deadline', 40)) * 1000;
const shard = flag('--shard', null)?.split('/').map(Number) ?? null;   // "k/n"
const merge = args.includes('--merge');
const until = flag('--minutes', null) ? Date.now() + Number(flag('--minutes')) * 60000 : Infinity;
const slotsOnly = flag('--slots', null)?.split(',').map(Number) ?? null;   // e.g. --slots 1,2

// Each lab world borrows a shipped world's colours, so the four look different.
const PALETTE_FROM = { shapes: 2, rest: 12, chameleon: 24, plate: 36, duo: 44 };

const dir = path.dirname(out);
const worldFile = (id) => path.join(dir, `world-${id}.json`);
const shardFile = (id, k, seed) => path.join(dir, `shard-${id}-s${seed}-${k}.json`);
fs.mkdirSync(dir, { recursive: true });

/** Built candidates → the levels a lab world holds. */
function toLevels(world, built) {
  return built.map((b) => {
    const { level } = b;
    const k = b.slot;
    const mix = world.slots[k].features;
    const blocks = level.blocks;
    const minDrags = b.minGestures;
    const limits = limitsFor(k + 1, { minDrags, parks: b.parks, blocks });
    const { minDrags: _m, parks: _p, ...plain } = level;
    return {
      levelId: `lab_${world.id}_${k + 1}`,
      number: k + 1,
      realm: world.name.fr,
      difficulty: ['intro', 'milieu', 'plus dur'][k] ?? '',
      width: level.width, height: level.height,
      colorCount: new Set(level.gates.flatMap((g) => [g.color])).size,
      moveLimit: limits.moveLimit, timeLimit: Math.max(120, limits.timeLimit), minDrags, parks: b.parks,
      stuckPhases: 0,
      objective: { type: 'clear_all', target: blocks.filter((x) => x.kind !== 'wall').length },
      starDrags: limits.starDrags, estimatedTime: limits.timeLimit,
      ...(level.strictExit ? { strictExit: true } : {}),
      gates: level.gates, oneWay: level.oneWay || [], blocks, solution: [],
      lab: { dead: b.probe.dead, unknown: b.probe.unknown, probed: b.probe.probed, tries: b.tries, mix: mix.map((f) => FEATURES[f]?.name.fr ?? f) },
    };
  });
}

const writeWorld = (world, built) => {
  const identity = REALMS[PALETTE_FROM[world.id] ?? 0];
  const levels = toLevels(world, built);
  fs.writeFileSync(worldFile(world.id), JSON.stringify({ id: world.id, name: world.name, rule: world.rule,
    hue: identity.hue, palette: identity.palette, levels }, null, 1));
  return levels;
};

if (merge) {
  // Pool every slice of a world, then keep three that spread over the parks.
  for (const world of LAB_WORLDS) {
    if (only.length && !only.includes(world.id)) continue;
    const files = fs.readdirSync(dir).filter((f) => f.startsWith(`shard-${world.id}-`));
    if (!files.length) continue;
    const pooled = files.flatMap((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
    // Per level of the world, the candidate whose parks are nearest its target.
    const pick = world.slots.map((sl, k) => pooled.filter((c) => c.slot === k)
      .sort((x, y) => Math.abs(x.parks - sl.parks) - Math.abs(y.parks - sl.parks) || x.parks - y.parks)[0]).filter(Boolean);
    const levels = writeWorld(world, pick);
    console.log(`${world.id}: ${pooled.length} kept in ${files.length} slice(s) → ${levels.map((l) => `${l.parks} parks`).join(', ')}`);
  }
} else {
  for (const world of LAB_WORLDS) {
    if (only.length && !only.includes(world.id)) continue;
    const t0 = Date.now();
    const built = buildLabWorld(world, { seedBase, maxTries: tries, deadline, shard: shard ?? [0, 1], slots: slotsOnly, until,
      verbose: !!process.env.LAB_VERBOSE });
    if (shard) {
      fs.writeFileSync(shardFile(world.id, shard[0], seedBase), JSON.stringify(built));
      console.log(`${world.id} slice ${shard.join('/')}: ${built.length} kept in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      continue;
    }
    const levels = writeWorld(world, built);
    console.log(`${world.id}: ${levels.length} level(s) in ${((Date.now() - t0) / 1000).toFixed(0)}s — `
      + built.map((b) => `${b.parks} parks, ${b.probe.probed} positions probed, ${b.probe.dead} dead`).join(' | '));
  }
}

if (!shard) {
  const worlds = LAB_WORLDS.map((w) => worldFile(w.id)).filter((f) => fs.existsSync(f)).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
  fs.writeFileSync(out, JSON.stringify({ generatedOn: new Date().toISOString().slice(0, 10), worlds }, null, 1));
  console.log(`wrote ${path.relative(root, out)} — ${worlds.reduce((n, w) => n + w.levels.length, 0)} levels`);
}
