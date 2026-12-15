/**
 * Puts the twenty new worlds (levels 1001–1400) where the game and `publish-levels.mjs` read them:
 * `prototype/levels/monde-50.json … monde-69.json`, and their twenty entries appended to
 * `prototype/levels/index.json` (the first fifty are left exactly as they are).
 *
 *   node tools/neuf-vers-jeu.mjs            # copy
 *   node tools/neuf-vers-jeu.mjs --check    # print what would change, touch nothing
 *
 * Idempotent: rerun after `neuf-niveaux.mjs --assemble`. It never rewrites a world below 50.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FROM = path.join(ROOT, 'prototype', 'levels-neuf');
const TO = path.join(ROOT, 'prototype', 'levels');
const check = process.argv.includes('--check');

const neuf = JSON.parse(fs.readFileSync(path.join(FROM, 'index.json'), 'utf8'));
const index = JSON.parse(fs.readFileSync(path.join(TO, 'index.json'), 'utf8'));

const kept = index.realms.filter((r) => r.id < 50);
if (kept.length !== 50) throw new Error(`expected the 50 first worlds in ${TO}/index.json, found ${kept.length}`);
const realms = [...kept, ...neuf.realms];
const merged = { ...index, generatedOn: neuf.generatedOn, totalLevels: 50 * index.levelsPerRealm + neuf.realms.length * neuf.levelsPerRealm, realms };

for (const r of neuf.realms) {
  const file = `monde-${r.id}.json`;
  const world = JSON.parse(fs.readFileSync(path.join(FROM, file), 'utf8'));
  if (world.levels.length !== neuf.levelsPerRealm) throw new Error(`${file}: ${world.levels.length} levels`);
  console.log(`${file}: ${world.levels.length} levels, numbers ${world.levels[0].number}–${world.levels.at(-1).number}`);
  if (!check) fs.copyFileSync(path.join(FROM, file), path.join(TO, file));
}
console.log(`index: ${realms.length} worlds, ${merged.totalLevels} levels`);
if (!check) fs.writeFileSync(path.join(TO, 'index.json'), JSON.stringify(merged));
