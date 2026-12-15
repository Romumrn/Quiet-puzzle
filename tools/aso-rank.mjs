/**
* Where does Quiet Puzzle show up in Google Play search? — `node tools/aso-rank.mjs [--langs fr,en] [--queries "a,b"] [--no-save]`
*
* Reads Play's public search page (the one a logged-out browser gets) for each
* keyword and notes the position of our app among the results it lists — up to
* about thirty, so "—" means "not in the top thirty", not "nowhere". Every run
* appends to `media/store/aso-rank.csv` (date, language, query, position, who is
* first), so a listing change can be judged a week later instead of guessed.
*
* This is an unofficial reading of a page Google can reshape at any time: if
* every query suddenly says "—" with 0 results, the markup moved, not the app.
* Install velocity and retention weigh more than the words, and neither shows here.
*/

import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CSV = join(ROOT, 'media', 'store', 'aso-rank.csv');
const ME = 'com.romumrn.quietpuzzle';

/** What each language is searched for: the genre, the mood, the use. */
const QUERIES = {
  fr: { gl: 'FR', list: ['quiet puzzle', 'casse-tête', 'jeu de réflexion', 'jeu relaxant', 'jeu de logique', 'jeu hors ligne',
    'puzzle zen', 'block escape', 'color block jam', 'bloc coulissant', 'jeu antistress', 'puzzle du jour'] },
  en: { gl: 'US', list: ['quiet puzzle', 'relaxing puzzle game', 'zen puzzle', 'block escape', 'color block jam', 'unblock puzzle',
    'sliding block puzzle', 'offline puzzle', 'cozy puzzle', 'stress relief game', 'daily puzzle', 'puzzle no timer'] },
  es: { gl: 'ES', list: ['quiet puzzle', 'puzzle relajante', 'juego de logica', 'juegos sin internet', 'bloques deslizantes'] },
  it: { gl: 'IT', list: ['quiet puzzle', 'puzzle rilassante', 'gioco di logica', 'giochi offline', 'blocchi scorrevoli'] },
};

const args = process.argv.slice(2);
const argOf = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const LANGS = (argOf('--langs') ?? 'fr,en').split(',');
const CUSTOM = argOf('--queries')?.split(',');
const SAVE = !args.includes('--no-save');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function search(query, hl, gl) {
  const url = `https://play.google.com/store/search?q=${encodeURIComponent(query)}&c=apps&hl=${hl}&gl=${gl}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36' } });
  const html = await res.text();
  const ids = [];
  for (const m of html.matchAll(/href="\/store\/apps\/details\?id=([\w.]+)"/g)) if (!ids.includes(m[1])) ids.push(m[1]);
  return ids;
}

const today = new Date().toISOString().slice(0, 10);
if (SAVE && !existsSync(CSV)) { mkdirSync(dirname(CSV), { recursive: true }); writeFileSync(CSV, 'date,lang,query,position,results,first\n'); }

for (const lang of LANGS) {
  const cfg = QUERIES[lang];
  if (!cfg) { console.log(`no query list for "${lang}"`); continue; }
  console.log(`\n${lang}:`);
  for (const query of CUSTOM ?? cfg.list) {
    const ids = await search(query, lang, cfg.gl);
    const at = ids.indexOf(ME) + 1;
    console.log(`  ${(at ? `#${at}` : '—').padEnd(4)} ${query.padEnd(24)} ${ids.length} results · first: ${ids[0] ?? '?'}`);
    if (SAVE) appendFileSync(CSV, `${today},${lang},"${query}",${at || ''},${ids.length},${ids[0] ?? ''}\n`);
    await sleep(1200);
  }
}
