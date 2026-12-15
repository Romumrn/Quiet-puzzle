#!/usr/bin/env node
/**
 * Difficulty numbers of the 1000 shipped levels and the 400 new ones, side by side.
 *   node tools/neuf-metriques.mjs [out.json]
 * Per level: number, world, parks (gestures that do not take a block out), minDrags (gestures of the
 * reference solution), blocks, board size, tier. Per world: median / min / max / mean of parks.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'prototype');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const rows = [];
const worlds = [];
const take = (dir, kind) => {
  const index = read(path.join(dir, 'index.json'));
  for (const r of index.realms) {
    const d = read(path.join(dir, r.file ?? r.fichier));
    const ps = [];
    for (const l of d.levels) {
      const parks = l.parks ?? (l.minDrags - l.blocks.filter((b) => b.kind !== 'wall').length);
      ps.push(parks);
      rows.push({ n: l.number, world: r.id, kind, parks, drags: l.minDrags, blocks: l.blocks.length, size: `${l.width}x${l.height}`, tier: l.tier ?? '' });
    }
    ps.sort((a, b) => a - b);
    const q = (p) => ps[Math.min(ps.length - 1, Math.floor(p * ps.length))];
    worlds.push({ id: r.id, kind, median: q(0.5), min: ps[0], max: ps[ps.length - 1], mean: +(ps.reduce((a, b) => a + b, 0) / ps.length).toFixed(1), p25: q(0.25), p75: q(0.75) });
  }
};
take(path.join(root, 'levels'), 'old');
take(path.join(root, 'levels-neuf'), 'new');
const out = { levels: rows, worlds };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out));
const row = (w) => `${String(w.id).padStart(2)} ${w.kind} med ${String(w.median).padStart(2)}  p25-p75 ${w.p25}-${w.p75}  min ${w.min} max ${w.max} mean ${w.mean}`;
for (const w of worlds.filter((x) => x.id >= 40)) console.log(row(w));
