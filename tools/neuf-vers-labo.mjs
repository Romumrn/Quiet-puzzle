#!/usr/bin/env node
/**
 * The twenty new worlds, in the lab page's format (`prototype/levels-lab/neuf.json`), to play them
 * on `lab.html` (or in the artifact bundle) before anything is published. Reads what
 * `tools/neuf-niveaux.mjs --assemble` wrote.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NEW_REALMS } from '../generator/neuf/mondes.js';
import { LAB_WORLDS } from '../generator/lab/worlds.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'prototype', 'levels-neuf');
const ruleOf = Object.fromEntries(LAB_WORLDS.map((w) => [w.id, w.rule.fr]));
const MECH_RULE = { rest: ruleOf.rest, plate: ruleOf.plate, chameleon: ruleOf.chameleon, shapes: ruleOf.shapes };

const worlds = [];
for (const R of NEW_REALMS) {
  const f = path.join(src, `monde-${R.id}.json`);
  if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  worlds.push({
    id: `m${R.id}`, name: { fr: `${R.id - 49} · ${R.name.fr}` }, hue: R.hue, palette: R.palette,
    rule: { fr: `${R.introduces.fr}. ${R.mech.map((m) => MECH_RULE[m]).join(' ')}` },
    levels: d.levels.map((l, i) => ({
      ...l, difficulty: l.tier === 'superhard' ? 'sommet' : l.tier === 'hard' ? 'dur' : '',
      lab: { dead: 0, probed: '—', mix: [...R.mech.map((m) => ({ rest: 'repos', plate: 'plaques', chameleon: 'caméléon', shapes: 'formes' })[m]), ...R.features] },
    })),
  });
}
fs.writeFileSync(path.join(root, 'prototype', 'levels-lab', 'neuf.json'), JSON.stringify({ generatedOn: new Date().toISOString().slice(0, 10), worlds }));
console.log(`${worlds.length} worlds → prototype/levels-lab/neuf.json`);
