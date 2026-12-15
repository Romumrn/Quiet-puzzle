#!/usr/bin/env node
/**
 * Does the new engine play by the real rules? From positions reached by random play, the set of
 * positions one gesture away is computed twice — by the real `Board` (the lab's `explore.js`, slow,
 * the truth) and by `engine.js` (fast) — and the two must be the same set.
 *
 *   node generator/neuf/parity.mjs [levels.json ...]    # default: the lab's levels
 */
import fs from 'node:fs';
import { makeLab } from '../../prototype/src/lab/explore.js';
import { makeEngine } from './engine.js';
import { ctxOfLevel } from './level.js';

const files = process.argv.slice(2);
const levels = [];
for (const f of files.length ? files : ['prototype/levels-lab/lab.json']) {
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const w of d.worlds ?? [{ id: f, levels: d.levels ?? d }]) for (const l of w.levels) levels.push({ id: `${w.id}-${l.number}`, level: { strictExit: true, ...l } });
}
let rng = 12345;
const rand = () => { rng = (rng * 1103515245 + 12345) & 0x7fffffff; return rng / 0x7fffffff; };
let bad = 0, checked = 0;
for (const { id, level } of levels) {
  const lab = makeLab(level);
  const { ctx, pos } = ctxOfLevel(level);
  const eng = makeEngine(ctx);
  let s = eng.startState(pos);
  for (let step = 0; step < 14; step++) {
    const truth = new Set(lab.successors(Array.from(s)).map((x) => x.s.join(',')));
    const mine = eng.successors(s);
    const mineSet = new Set(mine.map((x) => Array.from(x.s).join(',')));
    checked++;
    const missing = [...truth].filter((k) => !mineSet.has(k)).length;
    const extra = [...mineSet].filter((k) => !truth.has(k)).length;
    if (missing || extra) { bad++; console.log(`MISMATCH ${id} step ${step}: ${missing} missing, ${extra} extra (of ${truth.size})`); break; }
    if (!mine.length) break;
    const exits = mine.filter((x) => x.exit);
    s = (exits.length && rand() < 0.5 ? exits[Math.floor(rand() * exits.length)] : mine[Math.floor(rand() * mine.length)]).s;
  }
}
console.log(`${checked} positions compared over ${levels.length} levels: ${bad ? bad + ' level(s) disagree' : 'the two agree'}`);
process.exit(bad ? 1 : 0);
