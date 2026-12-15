#!/usr/bin/env node
/**
 * Independent check of the new worlds: every reference solution is replayed on the game's real
 * `Board` (same method as `prototype/tools/test.mjs`), and each level must clear completely.
 *   node tools/neuf-verifier.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Board } from '../prototype/src/core/board.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'prototype', 'levels-neuf');
const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
let bad = 0, total = 0, gestures = 0;
for (const r of index.realms) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, r.file), 'utf8'));
  for (const level of d.levels) {
    total++;
    const b = new Board({ ...level, moveLimit: 9999, timeLimit: 9999 });
    let why = '';
    for (const step of level.solution) {
      for (const pos of step.path.slice(1)) {
        const x = b.dragTowards(step.id, pos.x, pos.y);
        const blk = b.blocks.get(step.id);
        if (!x.exited && blk && (blk.x !== pos.x || blk.y !== pos.y)) { why = `bloc ${step.id} bloqué`; break; }
      }
      if (why) break;
      if (step.gate && b.blocks.has(step.id)) {
        const [dx, dy] = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] }[step.gate];
        const x = b.step(step.id, dx, dy);
        if (!x.ok || x.event.type !== 'exit') { why = `bloc ${step.id} ne sort pas`; break; }
      }
      b.endGesture(true);
    }
    gestures += level.solution.length;
    if (!why && !b.isSolved()) why = `${b.remaining()} bloc(s) restant(s)`;
    // (minDrags may exceed the number of solution steps: consecutive moves of one block are one step there, as in the old levels)
    if (!why && level.solution.length > level.minDrags) why = `minDrags ${level.minDrags} < ${level.solution.length} étapes`;
    if (why) { bad++; console.log(`✗ ${level.levelId} (monde ${r.id}): ${why}`); }
  }
}
console.log(`${total - bad}/${total} niveaux rejoués sur le vrai plateau, ${gestures} gestes`);
process.exit(bad ? 1 : 0);
