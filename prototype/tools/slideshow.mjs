/**
* TikTok photo-mode slideshows — `node tools/slideshow.mjs [--langs fr,en] [--only challenge,progression,mechanics,cozy] [--fresh]`
*
* Each post is a folder of 1080×1920 slides plus its caption:
*
*   media/slideshows/<lang>/<format>-<n>/01.jpg … NN.jpg (2160×3840)
*   media/slideshows/<lang>/<format>-<n>/caption.txt     hook and tags
*   media/slideshows/index.html                          every post on one page, to review before posting
*
* The boards are REAL: the game is driven in headless Chrome (the driver is
* tools/captures.mjs), each level opened as a player would, the reference
* solution played with real drags, and the board cut out of the screenshot at
* 3× — nothing is drawn by hand, so a slideshow can never show a grid the game
* cannot produce. Captures are kept in a temp folder (`--fresh` forgets them),
* so rerunning only costs the slide rendering.
*
* FORMATS (one post per variant; the texts are in tools/slideshow-texts.json,
* French and English — add a language there to get it here):
*   challenge    "Can you clear this grid?" — hook, three stages of the solution,
*                the win card. Swipe-for-the-answer, the format that gets saved.
*   progression  level 1 → level 1000, each board with how many moves it takes.
*   mechanics    one slide per world, titled with the new mechanic. Reads the
*                catalogue, so every language the game speaks is already there.
*   cozy         the calm pitch in six lines — no game over, one note per exit…
*   holiday      two December posts: winter evenings (worlds with winter names),
*                then "a new Android phone under the tree?" for the 25th–27th
*                (`--only holiday,newphone`). Nothing in the game is Christmas-themed:
*                the posts say so by showing nothing that is not there.
*
* TikTok's own interface covers the top ~230 px (the search bar or the tabs,
* depending on where the post is shown) and everything under ~1480 px of a photo
* post, and its right edge: slides keep the words and the board between those
* lines. Links are not clickable in a post, and a personal account has none in
* its bio yet — the caption does not mention one, the slide ends on the store line.
*
* Needs Chrome (`CHROME=` if it is not `google-chrome`); no ffmpeg.
*/

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { launch, sleep, waitFor } from './captures.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');   // prototype/
const OUTPUT = join(ROOT, '..', 'media', 'slideshows');
const CACHE = join(tmpdir(), 'quiet-puzzle-slideshow');
const W = 1080, H = 1920;

const args = process.argv.slice(2);
const argOf = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const TEXTS = JSON.parse(readFileSync(join(ROOT, 'tools', 'slideshow-texts.json'), 'utf8'));
const LANGS = (argOf('--langs') ?? 'fr,en').split(',');
const ONLY = argOf('--only')?.split(',') ?? null;
const FRESH = args.includes('--fresh');

const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const upper1 = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const esc = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

// ---------------------------------------------------------------------------
// What the game knows: levels, worlds.
// ---------------------------------------------------------------------------

const INDEX = JSON.parse(readFileSync(join(ROOT, 'levels', 'index.json'), 'utf8'));
const worldOf = (level) => INDEX.realms.find((r) => level >= r.first && level <= r.last);
const worlds = new Map();
function levelData(number) {
  const world = worldOf(number);
  if (!worlds.has(world.file)) worlds.set(world.file, JSON.parse(readFileSync(join(ROOT, 'levels', world.file), 'utf8')));
  return worlds.get(world.file).levels.find((l) => l.number === number);
}

// ---------------------------------------------------------------------------
// Captures — one fresh Chrome per level (a won level leaves progress behind
// that the next boot would pick up: see tools/trailer.mjs).
// ---------------------------------------------------------------------------

mkdirSync(CACHE, { recursive: true });
const cacheFile = (name) => join(CACHE, name);
const boardFile = (level, steps) => cacheFile(`board-${level}-${steps}.png`);
const winFile = (lang, level) => cacheFile(`win-${lang}-${level}.png`);

/**
 * Runs `fn` with the page rendered at `scale`× its CSS size. The density has to be set on the
 * viewport, and the picture asked for must fit inside the viewport's own width (393 CSS px):
 * a wider one is squashed into the corner and the rest of it comes out grey.
 */
async function atScale(s, scale, fn) {
  const [w, h] = await s.evalJs('[window.innerWidth, window.innerHeight]');
  await s.setViewport(w, h, scale);
  await sleep(400);
  try { return await fn(); } finally { await s.setViewport(w, h, 2); }
}

/** Cuts the board (frame, gates and their soft shadow) out of the live page at 4×. */
async function boardPng(s) {
  return atScale(s, 4, async () => {
    const r = await s.evalJs(`(() => { const b = document.getElementById('board').getBoundingClientRect();
      return { x: b.x, y: b.y, width: b.width, height: b.height }; })()`);
    const pad = Math.min(24, Math.floor((392 - r.width) / 2));   // capacity badges hang off the frame; the whole picture must stay under the 393 px viewport
    const shot = await s.send('Page.captureScreenshot', { format: 'png', clip: {
      x: r.x - pad, y: r.y - pad, width: r.width + 2 * pad, height: r.height + 2 * pad, scale: 1,
    } });
    return Buffer.from(shot.result.data, 'base64');
  });
}

async function captureLevel(level, { steps, win }) {
  const wanted = [...new Set(steps)].filter((k) => FRESH || !existsSync(boardFile(level, k)));
  const winLangs = win.filter((lang) => FRESH || !existsSync(winFile(lang, level)));
  if (!wanted.length && !winLangs.length) return;

  process.stdout.write(`  level ${level} (steps ${steps.join(',')}${win.length ? ', win' : ''})… `);
  // The win card is localised: one session per language that needs it.
  const sessions = [...(wanted.length ? [{ lang: 'en', boards: wanted, win: winLangs.includes('en') }] : [])];
  for (const lang of winLangs) if (!sessions.some((x) => x.lang === lang && x.win)) sessions.push({ lang, boards: [], win: true });

  for (const session of sessions) {
    // A headless Chrome sometimes stalls on a busy machine: three tries before giving up.
    for (let attempt = 1; ; attempt++) {
      try { await captureSession(level, session); break; }
      catch (e) { if (attempt === 3) throw e; process.stdout.write(`retry (${String(e.message).split('\n')[0]})… `); }
    }
  }
  console.log('ok');
}

async function captureSession(level, session) {
  const { s, close } = await launch();
  try {
    await s.boot({ lang: session.lang, level, still: true });
    await s.login();
    await s.playCurrent();
    let done = 0;
    for (const k of [...session.boards].sort((a, b) => a - b)) {
      if (k > done) { await s.playSolution({ from: done, steps: k - done, msPerCell: 40, pause: 120 }); done = k; await sleep(500); }
      writeFileSync(boardFile(level, k), await boardPng(s));
    }
    if (session.win) {
      await s.playSolution({ from: done, msPerCell: 30, pause: 120 });
      await waitFor(async () => await s.evalJs(`!document.getElementById('overlay-result').hidden`), 12000);
      // The card builds itself for a few seconds (shards fly into the purse, the buttons come last).
      await waitFor(async () => await s.evalJs(`(() => { const b = document.querySelector('#overlay-result .result-card button:not([hidden])');
        return !!b && getComputedStyle(b).opacity === '1'; })()`), 12000).catch(() => {});
      await sleep(4500);
      const png = await atScale(s, 4, async () => {
        const r = await s.evalJs(`(() => { const b = document.querySelector('#overlay-result .result-card').getBoundingClientRect();
          return { x: b.x, y: b.y, width: b.width, height: b.height }; })()`);
        const pad = 14;
        const shot = await s.send('Page.captureScreenshot', { format: 'png', clip: {
          x: r.x - pad, y: r.y - pad, width: r.width + 2 * pad, height: r.height + 2 * pad, scale: 1,
        } });
        return Buffer.from(shot.result.data, 'base64');
      });
      writeFileSync(winFile(session.lang, level), png);
    }
  } finally {
    close();
  }
}

// ---------------------------------------------------------------------------
// Slides.
// ---------------------------------------------------------------------------

const ICON = readFileSync(join(ROOT, '..', 'mobile', 'assets-src', 'icon.svg')).toString('base64');
const dataUrl = (file) => `data:image/png;base64,${readFileSync(file).toString('base64')}`;

const CSS = `
  html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden}
  body{position:relative;font-family:Outfit,'Noto Sans SC',sans-serif;color:#4a3542;
       background:
         radial-gradient(900px 700px at 105% 8%,hsl(calc(var(--h) + 20) 85% 90% / .85),transparent 70%),
         radial-gradient(800px 700px at -10% 78%,hsl(calc(var(--h) - 25) 80% 91% / .8),transparent 70%),
         linear-gradient(165deg,hsl(var(--h) 72% 95%) 0%,hsl(calc(var(--h) + 35) 58% 89%) 100%)}
  .col{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;padding:240px 70px 530px}
  .kicker{font:500 31px Outfit,'Noto Sans SC',sans-serif;letter-spacing:.16em;text-transform:uppercase;
          color:hsl(var(--h) 30% 40%);margin:0 0 26px;text-align:center}
  h1{font:500 94px/1.05 Fraunces,'Noto Sans SC',serif;margin:0 0 44px;text-align:center;letter-spacing:-.015em;
     text-wrap:balance;max-width:920px}
  h1.small{font-size:80px}
  .stage{flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center}
  .stage img{max-height:100%;max-width:900px;display:block;border-radius:54px;
             box-shadow:0 36px 80px rgba(90,50,80,.26),0 0 0 10px #fff,0 0 0 11px rgba(90,50,80,.10)}
  .stage img.phone{border-radius:64px}
  .brand{position:absolute;left:0;right:0;top:1415px;display:flex;justify-content:center;align-items:center;gap:16px;
         font:500 34px Outfit,sans-serif;color:hsl(var(--h) 25% 38%);opacity:.8}
  .brand img{width:54px;height:54px;border-radius:14px;box-shadow:0 6px 16px rgba(90,50,80,.18)}
  .cta{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;padding-top:300px}
  .cta img{width:270px;height:270px;border-radius:62px;box-shadow:0 36px 80px rgba(90,50,80,.28)}
  .cta h2{font:600 122px/1 Fraunces,'Noto Sans SC',serif;margin:52px 0 18px;letter-spacing:-.015em;color:#4a3542}
  .cta p{font:300 48px/1.25 Outfit,'Noto Sans SC',sans-serif;margin:0 80px;text-align:center;color:#7a6070;text-wrap:balance}
  .pill{margin-top:64px;padding:26px 56px;border-radius:99px;background:#4a3542;color:#fff;
        font:500 46px Outfit,'Noto Sans SC',sans-serif;box-shadow:0 22px 50px rgba(74,53,66,.32)}
  .cta small{margin-top:34px;font:300 32px Outfit,'Noto Sans SC',sans-serif;color:#85727a;text-align:center;padding:0 70px}
`;

const FONTS = `<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=Outfit:wght@300;400;500&family=Noto+Sans+SC:wght@300;500&display=swap" rel="stylesheet">`;

/** A slide: optional kicker and title over a framed picture (a board, or a phone screenshot). */
function pictureSlide({ hue, kicker, title, image, phone = false, brand }) {
  return `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>${CSS}</style></head>
<body style="--h:${hue}"><div class="col">
  ${kicker ? `<p class="kicker">${esc(kicker)}</p>` : ''}
  ${title ? `<h1 class="${title.length > 38 ? 'small' : ''}">${esc(title)}</h1>` : ''}
  <div class="stage"><img class="${phone ? 'phone' : ''}" src="${dataUrl(image)}"></div>
</div>
<div class="brand"><img src="data:image/svg+xml;base64,${ICON}"><span>${esc(brand)}</span></div></body></html>`;
}

function ctaSlide({ hue, cta }) {
  return `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>${CSS}</style></head>
<body style="--h:${hue}"><div class="cta">
  <img src="data:image/svg+xml;base64,${ICON}">
  <h2>${esc(cta.title)}</h2><p>${esc(cta.tagline)}</p>
  <div class="pill">${esc(cta.pill)}</div><small>${esc(cta.sub)}</small>
</div></body></html>`;
}

async function renderSlide(s, html, out) {
  await s.setViewport(W, H, 2, false);   // 2160×3840: TikTok shrinks it, so the text stays sharp
  await s.send('Page.navigate', { url: 'about:blank' });
  await sleep(150);
  const frame = await s.send('Page.getFrameTree');
  await s.send('Page.setDocumentContent', { frameId: frame.result.frameTree.frame.id, html });
  await s.evalJs('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 350)))', true);
  const shot = await s.send('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
  writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
}

// ---------------------------------------------------------------------------
// Formats. Each returns posts: { id, captures: [{ level, steps, win }], slides(lang, T) , caption(lang, T) }.
// ---------------------------------------------------------------------------

const hueOf = (level) => worldOf(level).hue;

const CHALLENGE_LEVELS = [23, 69, 37, 52, 14, 85];
const PROGRESSIONS = [[1, 40, 150, 400, 700, 1000], [3, 70, 260, 520, 850, 1000]];
const MECHANICS = [
  { levels: [21, 61, 81, 101, 121, 181, 261, 281] },
  { levels: [41, 141, 161, 201, 241, 301, 321, 341] },
];
// Winter-named worlds (Winter Maple, Snow Willow, Winter Frost…): the first level of each.
const HOLIDAY = { hook: 461, lines: [381, 161, 801, 781, 861] };
const NEWPHONE = { hook: 1, lines: [25, 70, 130, 200] };
const COZY = [
  { levels: [1, 25, 70, 130, 200, 330, 520] },
  { levels: [4, 45, 110, 170, 250, 410, 640] },
];

const stepsOf = (level) => {
  const n = levelData(level).solution.length;
  return [0, Math.round(n * 0.25), Math.round(n * 0.5), Math.round(n * 0.75)];
};

const FORMATS = {
  challenge: () => CHALLENGE_LEVELS.map((level, i) => ({
    id: `challenge-${i + 1}`,
    captures: [{ level, steps: stepsOf(level), win: true }],
    slides: (lang, T) => {
      const c = T.challenge, n = levelData(level).solution.length, hue = hueOf(level);
      const steps = stepsOf(level);
      const hook = c.hooks[i % c.hooks.length];
      const kicker = `${fill(T.level, { n: level })} · ${fill(T.moves, { n })}`;
      const slides = [{ hue, kicker, title: hook, image: boardFile(level, 0) }];
      steps.slice(1).forEach((k, j) => slides.push({
        hue, kicker: fill(T.step, { k, n }), title: j === 0 ? c.solution : '', image: boardFile(level, k),
      }));
      slides.push({ hue, title: fill(c.win, { n }), image: winFile(lang, level), phone: true });
      slides.push({ cta: true, hue });
      return slides;
    },
    caption: (lang, T) => fill(T.challenge.caption, { hook: T.challenge.hooks[i % T.challenge.hooks.length], level }),
  })),

  progression: () => PROGRESSIONS.map((levels, i) => ({
    id: `progression-${i + 1}`,
    captures: levels.map((level) => ({ level, steps: [0], win: false })),
    slides: (lang, T) => {
      const p = T.progression;
      const slides = levels.map((level, j) => ({
        hue: hueOf(level),
        kicker: `${fill(T.level, { n: level })} · ${fill(T.moves, { n: levelData(level).minDrags })}`,
        title: j === 0 ? p.hook : p.labels[j],
        image: boardFile(level, 0),
      }));
      slides.push({ hue: hueOf(levels.at(-1)), title: p.end, image: boardFile(levels.at(-1), 0) });
      slides.push({ cta: true, hue: hueOf(levels.at(-1)) });
      return slides;
    },
    caption: (lang, T) => T.progression.caption,
  })),

  mechanics: () => MECHANICS.map(({ levels }, i) => ({
    id: `mechanics-${i + 1}`,
    captures: levels.map((level) => ({ level, steps: [0], win: false })),
    slides: (lang, T) => {
      const m = T.mechanics;
      const slides = [{ hue: hueOf(levels[0]), title: m.hook, image: boardFile(levels[0], 0) }];
      for (const level of levels) {
        const world = worldOf(level);
        slides.push({
          hue: world.hue,
          kicker: fill(m.kicker, { w: world.id + 1, name: world.name[lang] ?? world.name.en }),
          title: upper1(world.introduces[lang] ?? world.introduces.en),
          image: boardFile(level, 0),
        });
      }
      slides.push({ cta: true, hue: hueOf(levels.at(-1)) });
      return slides;
    },
    caption: (lang, T) => T.mechanics.caption,
  })),

  cozy: () => COZY.map(({ levels }, i) => ({
    id: `cozy-${i + 1}`,
    captures: levels.map((level) => ({ level, steps: [0], win: false })),
    slides: (lang, T) => {
      const c = T.cozy;
      const slides = [{ hue: hueOf(levels[0]), kicker: c.kicker, title: c.hook, image: boardFile(levels[0], 0) }];
      c.lines.forEach((line, j) => slides.push({ hue: hueOf(levels[j + 1]), title: line, image: boardFile(levels[j + 1], 0) }));
      slides.push({ cta: true, hue: hueOf(levels.at(-1)) });
      return slides;
    },
    caption: (lang, T) => T.cozy.caption,
  })),

  // Seasonal pair (December): evenings at home, then the new phone under the tree.
  holiday: () => [{
    id: 'holiday-evenings',
    when: 'Dec 18–24',
    extraTags: (T) => T.holiday.tags,
    captures: [HOLIDAY.hook, ...HOLIDAY.lines].map((level) => ({ level, steps: [0], win: false })),
    slides: (lang, T) => {
      const h = T.holiday;
      const slides = [{ hue: hueOf(HOLIDAY.hook), kicker: h.kicker, title: h.hook, image: boardFile(HOLIDAY.hook, 0) }];
      h.lines.forEach((line, j) => {
        const level = HOLIDAY.lines[j], world = worldOf(level);
        slides.push({
          hue: world.hue, title: line, image: boardFile(level, 0),
          kicker: j === 3 || j === 1 ? fill(T.mechanics.kicker, { w: world.id + 1, name: world.name[lang] ?? world.name.en }) : '',
        });
      });
      slides.push({ cta: true, hue: hueOf(HOLIDAY.hook) });
      return slides;
    },
    caption: (lang, T) => T.holiday.caption,
  }],

  newphone: () => [{
    id: 'holiday-new-phone',
    when: 'Dec 25–27',
    extraTags: (T) => T.newphone.tags,
    captures: [NEWPHONE.hook, ...NEWPHONE.lines].map((level) => ({ level, steps: [0], win: false })),
    slides: (lang, T) => {
      const n = T.newphone;
      const slides = [{ hue: hueOf(NEWPHONE.hook), kicker: n.kicker, title: n.hook, image: boardFile(NEWPHONE.hook, 0) }];
      n.lines.forEach((line, j) => slides.push({ hue: hueOf(NEWPHONE.lines[j]), title: line, image: boardFile(NEWPHONE.lines[j], 0) }));
      slides.push({ cta: true, hue: hueOf(NEWPHONE.lines.at(-1)) });
      return slides;
    },
    caption: (lang, T) => T.newphone.caption,
  }],
};

// ---------------------------------------------------------------------------

async function run() {
  const names = Object.keys(FORMATS).filter((f) => !ONLY || ONLY.includes(f));
  const posts = names.flatMap((f) => FORMATS[f]().map((p) => ({ ...p, format: f })));

  // 1. The captures, deduplicated: one visit per level, however many posts use it.
  const visits = new Map();
  for (const post of posts) for (const c of post.captures) {
    const v = visits.get(c.level) ?? { steps: [], win: [] };
    v.steps.push(...c.steps);
    if (c.win) v.win.push(...LANGS);
    visits.set(c.level, v);
  }
  console.log(`captures (${visits.size} levels):`);
  for (const [level, v] of [...visits].sort((a, b) => a[0] - b[0])) {
    await captureLevel(level, { steps: v.steps, win: [...new Set(v.win)] });
  }

  // 2. The slides.
  mkdirSync(OUTPUT, { recursive: true });
  const { s, close } = await launch();
  const manifest = [];
  try {
    for (const lang of LANGS) {
      const T = TEXTS[lang];
      if (!T) { console.log(`no texts for "${lang}" in slideshow-texts.json — skipped`); continue; }
      console.log(`\nslides (${lang}):`);
      for (const post of posts) {
        const dir = join(OUTPUT, lang, post.id);
        rmSync(dir, { recursive: true, force: true });
        mkdirSync(dir, { recursive: true });
        const slides = post.slides(lang, T);
        const files = [];
        for (const [i, slide] of slides.entries()) {
          const html = slide.cta
            ? ctaSlide({ hue: slide.hue, cta: T.cta })
            : pictureSlide({ ...slide, brand: T.brand });
          const file = join(dir, `${String(i + 1).padStart(2, '0')}.jpg`);
          await renderSlide(s, html, file);
          files.push(file);
        }
        const caption = `${post.caption(lang, T)}\n\n${T.tags}${post.extraTags ? ` ${post.extraTags(T)}` : ''}\n`;
        writeFileSync(join(dir, 'caption.txt'), caption);
        const entry = { lang, id: post.id, when: post.when, format: post.format, dir: relative(OUTPUT, dir), slides: files.map((f) => relative(OUTPUT, f)), caption };
        writeFileSync(join(dir, 'post.json'), JSON.stringify(entry));
        manifest.push(entry);
        console.log(`  ${post.id}: ${files.length} slides`);
      }
    }
  } finally {
    close();
  }

  // The page lists every post on disk, not only this run's (`--only` rebuilds a few).
  const all = readdirSync(OUTPUT, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((l) =>
    readdirSync(join(OUTPUT, l.name), { withFileTypes: true }).filter((d) => d.isDirectory())
      .map((d) => join(OUTPUT, l.name, d.name, 'post.json')).filter((f) => existsSync(f)).map((f) => JSON.parse(readFileSync(f, 'utf8'))));
  writeFileSync(join(OUTPUT, 'index.html'), indexPage(all));
  console.log(`\n${manifest.length} posts built, ${all.length} listed → ${relative(process.cwd(), join(OUTPUT, 'index.html'))}`);
}

/** One page to look at everything before posting. */
function indexPage(manifest) {
  const rows = manifest.map((p) => `<section><h2>${p.lang} · ${p.id}${p.when ? ` · post ${p.when}` : ''}</h2>
<div class="row">${p.slides.map((f) => `<img loading="lazy" src="${f}">`).join('')}</div>
<pre>${esc(p.caption)}</pre></section>`).join('\n');
  return `<!doctype html><meta charset="utf-8"><title>Slideshows</title>
<style>body{font:15px system-ui;margin:24px;background:#f6eef1;color:#4a3542}h2{margin:28px 0 8px}
.row{display:flex;gap:10px;overflow-x:auto;padding-bottom:8px}.row img{height:420px;border-radius:10px;flex:none}
pre{white-space:pre-wrap;background:#fff;padding:12px;border-radius:8px;max-width:760px}</style>
<h1>Quiet Puzzle — slideshows</h1>${rows}`;
}

run().catch((e) => { console.error(e); process.exitCode = 1; });
