/**
* Play Store promo video — `node tools/trailer.mjs [--langs fr,en,…] [--reuse]`
*
* Two passes, both in headless Chrome (the driver is tools/captures.mjs):
*
*   1. FILM — the game plays real levels with real drags (reference
*      solutions), Chrome's screencast records the phone screen, and every
*      sound the game asks for (`audio._play`) is logged with its wall-clock
*      time. Chrome itself runs muted: the soundtrack is rebuilt afterwards
*      from that log, so the chimes land on the exact frame a block leaves.
*   2. COMPOSE — one 1920×1080 HTML page (pastel sky, drifting petals, the
*      caption, the phone) is stepped frame by frame: every CSS animation is
*      seeked to the frame's time, the phone gets the screencast frame of that
*      instant, and the screenshot is piped into ffmpeg. Deterministic: the
*      same clips give the same film.
*
* The audio is the game's own: « Jardin » (audio/4-jardin.mp3) under the
* exit chimes. Captions come from tools/trailer-captions.json, one film per
* language, written to media/store/<lang>/trailer.mp4 — upload it to YouTube
* and paste the link into Play Console → Main store listing → Video.
*
* Needs ffmpeg with libx264 (`FFMPEG=/path/to/ffmpeg` if not on PATH). The
* filmed clips are kept in a temp folder between runs: `--reuse` films only
* the clips missing.
*
* VERTICAL — `--vertical [--clips sakura,forget-me-not]` composes the same
* clips as a 1080×1920 short for TikTok, Reels and Shorts, written to
* media/store/<lang>/trailer-vertical.mp4: caption on top, phone below, both
* inside the part of the screen the apps do not cover (nothing important above
* ~150 px or under ~1480 px). Shorts keep people to the end only when they are
* short — pick two or three clips. `--stills` renders three frames as PNGs
* (trailer-still-N.png, in the same folder) instead of the film, to check a
* layout without ffmpeg.
*/

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { launch, sleep, waitFor } from './captures.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');   // prototype/
const OUTPUT = join(ROOT, '..', 'media', 'store');
const WORK = join(tmpdir(), 'quiet-puzzle-trailer');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FPS = 30;

const args = process.argv.slice(2);
const argOf = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const CAPTIONS = JSON.parse(readFileSync(join(ROOT, 'tools', 'trailer-captions.json'), 'utf8'));
const LANGS = (argOf('--langs') ?? Object.keys(CAPTIONS).join(',')).split(',');
const REUSE = args.includes('--reuse');
const VERTICAL = args.includes('--vertical');
const STILLS = args.includes('--stills');
const ONLY_CLIPS = argOf('--clips')?.split(',') ?? null;
const OUT_NAME = argOf('--out');   // writes media/shorts/<lang>/<name>.mp4 instead of media/store/<lang>/trailer[-vertical].mp4
const W = VERTICAL ? 1080 : 1920, H = VERTICAL ? 1920 : 1080;

// ---------------------------------------------------------------------------
// Pass 1 — the clips.
// ---------------------------------------------------------------------------

/**
 * Each clip: a level, and how much of its solution is played off camera
 * first — a trailer shows the END of a grid, the run of exits and the win
 * card, not its slow opening. `hue` is the sky behind the phone, `caption` a
 * key of tools/trailer-captions.json.
 *
 * The editor clip opens a real level as a draft with a few blocks taken out,
 * puts them back with the editor's own gestures (colour, shape, press on the
 * grid), then asks the editor to check the grid.
 */
const CLIPS = [
  { name: 'sakura', level: 1, hue: 345, caption: 'relax', film: { msPerCell: 90, pause: 150 } },
  { name: 'forget-me-not', level: 69, hue: 200, caption: 'rules', skip: 9, film: { msPerCell: 85, pause: 120 } },
  { name: 'editor', editor: { level: 15, place: [4, 2, 9] }, hue: 145, caption: 'editor' },
  { name: 'worlds', map: true, hue: 30, caption: 'worlds' },
  // One world each: the caption is the world's own name and the idea it brings (levels/index.json).
  // `skip` leaves about ten moves for the camera, so a short runs 12–15 s.
  { name: 'wisteria', world: 1, level: 28, hue: 275, skip: 7, film: { msPerCell: 90, pause: 150 } },
  { name: 'mimosa', world: 5, level: 108, hue: 55, skip: 16, film: { msPerCell: 90, pause: 150 } },
  { name: 'ginkgo', world: 6, level: 128, hue: 40, skip: 15, film: { msPerCell: 90, pause: 150 } },
  { name: 'maple', world: 8, level: 168, hue: 5, skip: 18, film: { msPerCell: 90, pause: 150 } },
  { name: 'apple-blossom', world: 9, level: 188, hue: 30, skip: 18, film: { msPerCell: 90, pause: 150 } },
].filter((clip) => !ONLY_CLIPS || ONLY_CLIPS.includes(clip.name));

/** Logs every sound the game plays, as wall-clock seconds (the screencast's clock). */
const HOOK_SOUND = `(() => {
  const a = window.__game.audio;
  window.__sounds = [];
  if (!a.__hooked) {
    const play = a._play.bind(a);
    a._play = (key, gain = 1, delay = 0) => {
      window.__sounds?.push({ key, gain, t: Date.now() / 1000 + delay });
      return play(key, gain, delay);
    };
    a.__hooked = true;
  }
  return true;
})()`;

/** Centre of an element, in page pixels. */
const centerOf = (s, selector) => s.evalJs(`(() => {
  const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
})()`);

async function tap(s, at, hold = 90) {
  if (typeof at === 'string') {
    // Chips sit in rows that scroll sideways: bring the chip in view first.
    await s.evalJs(`document.querySelector(${JSON.stringify(at)}).scrollIntoView({ block: 'nearest', inline: 'center' })`);
    await sleep(250);
    at = await centerOf(s, at);
  }
  await s.mouse('mouseMoved', at.x, at.y);
  await s.mouse('mousePressed', at.x, at.y);
  await sleep(hold);
  await s.mouse('mouseReleased', at.x, at.y);
}

async function filmEditor(s, clip, lang) {
  const { level: number, place } = clip.editor;
  const world = Math.floor((number - 1) / 20);
  await s.boot({ lang, level: 50, still: false });
  // The draft: the level minus the blocks the clip puts back.
  await s.evalJs(`fetch('levels/monde-${world}.json').then(r => r.json()).then(w => {
    const level = w.levels.find(l => l.number === ${number});
    const removed = ${JSON.stringify(place)};
    const draft = { ...level, blocks: level.blocks.filter(b => !removed.includes(b.id)) };
    localStorage.setItem('puzzlequest.mesniveaux.v1', JSON.stringify([{ id: 'trailer', title: 'Brouillon', updatedAt: new Date().toISOString(),
      width: level.width, height: level.height, blocks: draft.blocks.length, submitted: false, level: draft }]));
    window.__placed = removed.map(id => level.blocks.find(b => b.id === id));
    window.__gridW = level.width;
    return true;
  })`, true);
  const blocks = await s.evalJs('window.__placed');
  const W = await s.evalJs('window.__gridW');
  const SHAPES = await s.evalJs(`import('./src/core/block.js').then(m => m.SHAPES.map(x => x.cells))`, true);
  await s.login();
  await s.click('#user-btn');
  await sleep(300);
  await s.click('#btn-editor');
  await sleep(400);
  await s.click('#ed-mine');
  await sleep(300);
  await s.click('.mine-open');
  await sleep(900);

  const key = (cells) => cells.map(([x, y]) => `${x},${y}`).sort().join(' ');
  const cellAt = async (x, y) => {
    const r = await s.evalJs(`(() => { const r = document.getElementById('ed-hit').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width }; })()`);
    const cell = r.width / W;
    return { x: r.left + (x + 0.5) * cell, y: r.top + (y + 0.5) * cell };
  };

  const frames = await s.film(async () => {
    await sleep(500);
    for (const b of blocks) {
      const shape = SHAPES.findIndex((c) => key(c) === key(b.cells));
      await tap(s, `.ed-colors .ed-color.c${b.color}`);
      await sleep(350);
      await tap(s, `.ed-shape:nth-of-type(${shape + 1})`);
      await sleep(350);
      const [cx, cy] = SHAPES[shape][0];
      await tap(s, await cellAt(b.x + cx, b.y + cy), 450);
      await sleep(650);
    }
    await tap(s, '#ed-check');
    await waitFor(async () => await s.evalJs(`/ok/.test(document.getElementById('ed-status')?.className || '')`), 20000).catch(() => {});
  }, { tail: 2200, format: 'jpeg' });
  return { frames, sounds: [] };
}

async function filmClip(s, clip, lang) {
  const fast = { msPerCell: 18, pause: 50 };
  if (clip.editor) return filmEditor(s, clip, lang);
  if (clip.map) {
    await s.boot({ lang, level: 300, still: false });
    await s.login();
    await s.click('#btn-play');
    await sleep(400);
    await s.click('#screen-brief [data-nav="map"]');
    await sleep(1200);
    const frames = await s.film(async () => {
      const from = await s.evalJs(`document.getElementById('map-scroll').scrollTop`);
      const span = Math.min(from, 5200);
      const steps = 200;
      for (let i = 1; i <= steps; i++) {
        const e = 0.5 - Math.cos(Math.PI * i / steps) / 2;
        await s.evalJs(`document.getElementById('map-scroll').scrollTop = ${Math.round(from - span * e)}`);
        await sleep(33);
      }
    }, { tail: 400, format: 'jpeg' });
    return { frames, sounds: [] };
  }

  await s.boot({ lang, level: clip.level, still: false });
  await s.login();
  await s.playCurrent();
  if (clip.skip) {
    await s.playSolution({ steps: clip.skip, ...fast });
    await sleep(600);
  }
  await s.evalJs(HOOK_SOUND);
  // Filmed until the win card has settled, its stars and shards included.
  const frames = await s.film(async () => {
    await s.playSolution({ from: clip.skip ?? 0, ...clip.film });
    await waitFor(async () => await s.evalJs(`!document.getElementById('overlay-result').hidden`), 10000);
  }, { tail: 2600, format: 'jpeg' });
  const sounds = await s.evalJs('window.__sounds');
  return { frames, sounds };
}

/**
 * One fresh Chrome per clip: a won level leaves progress behind somewhere
 * localStorage.clear() does not reach, and the next clip's Play then opened
 * the level after it instead of the one asked for.
 */
async function filmAll(lang) {
  for (const clip of CLIPS) {
    if (REUSE && existsSync(join(WORK, lang, clip.name, 'clip.json'))) continue;
    const { s, close } = await launch();
    try {
      process.stdout.write(`  film ${clip.name}… `);
      const { frames, sounds } = await filmClip(s, clip, lang);
      const dir = join(WORK, lang, clip.name);
      mkdirSync(dir, { recursive: true });
      const t0 = frames[0].t;
      const list = frames.map((f, i) => {
        const file = `f${String(i).padStart(5, '0')}.jpg`;
        writeFileSync(join(dir, file), Buffer.from(f.data, 'base64'));
        return { file, t: f.t - t0 };
      });
      writeFileSync(join(dir, 'clip.json'), JSON.stringify({
        frames: list,
        sounds: sounds.map((x) => ({ ...x, t: x.t - t0 })).filter((x) => x.t >= 0),
      }));
      const span = list.at(-1).t;
      console.log(`${list.length} frames, ${span.toFixed(1)} s (${(list.length / span).toFixed(0)} fps), ${sounds.length} sounds`);
    } finally {
      close();
    }
  }
}

// ---------------------------------------------------------------------------
// Pass 2 — the film.
// ---------------------------------------------------------------------------

const XFADE = 0.6;          // seconds two clips overlap, phone crossfading
const OUTRO = 4.8;          // logo and tagline, after the last clip
const PHONE_H = VERTICAL ? 1180 : 930;

/** Where things sit: beside the phone on a landscape film, above it on a vertical one. */
const LAYOUT = VERTICAL
  ? { phoneLeft: (phoneW) => (W - phoneW) / 2, phoneTop: 560, glow: [540, 1100],
      brand: 'left:0;right:0;top:245px;justify-content:center',
      cap: 'left:60px;top:345px;width:960px;text-align:center', h1: 70, p: 34 }
  : { phoneLeft: (phoneW) => 1270 - phoneW / 2, phoneTop: (H - PHONE_H) / 2, glow: [1010, 540],
      brand: 'left:150px;top:150px', cap: 'left:150px;top:380px;width:740px', h1: 76, p: 34 };

/** Clips laid end to end on one timeline, with the frames and sounds they carry. */
function timeline(lang) {
  let at = 0;
  const scenes = CLIPS.map((clip) => {
    const dir = join(WORK, lang, clip.name);
    const data = JSON.parse(readFileSync(join(dir, 'clip.json'), 'utf8'));
    const scene = { ...clip, ...data, dir, start: at, dur: data.frames.at(-1).t };
    at += scene.dur - XFADE;
    return scene;
  });
  return { scenes, total: at + XFADE + OUTRO };
}

/** The screencast frame on screen at clip time `t` (the last one shot before it). */
function frameAt(scene, t) {
  const f = scene.frames;
  let lo = 0, hi = f.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (f[mid].t <= t) lo = mid; else hi = mid - 1; }
  return join(scene.dir, f[lo].file);
}

/**
 * The stage. Everything that moves is placed by `render(t, state)`, called for
 * each frame — no CSS animation, so a frame is exactly reproducible.
 */
function stagePage(lang, scenes, total) {
  const icon = readFileSync(join(ROOT, '..', 'mobile', 'assets-src', 'icon.svg')).toString('base64');
  const text = CAPTIONS[lang];
  const realms = JSON.parse(readFileSync(join(ROOT, 'levels', 'index.json'), 'utf8'));
  const worldCaption = (n) => { const w = (realms.realms ?? realms.worlds ?? realms).find((r) => r.id === n);
    return { title: w.name[lang] ?? w.name.en, sub: w.introduces[lang] ?? w.introduces.en }; };
  // A vertical film ends on the real store page (media/store/<lang>/play-listing.png, a screenshot of the live listing).
  const shotFile = join(OUTPUT, lang, 'play-listing.png');
  const storeShot = VERTICAL && text.store && existsSync(shotFile) ? readFileSync(shotFile).toString('base64') : null;
  const captions = scenes.map((s) => (s.world !== undefined ? worldCaption(s.world) : text[s.caption]));
  const phoneW = Math.round(PHONE_H * 393 / 852);
  return `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500&family=Outfit:wght@300;400&family=Quicksand:wght@600&family=Noto+Sans+SC:wght@300;500&display=swap" rel="stylesheet">
<style>
  html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;font-family:Outfit,'Noto Sans SC',sans-serif;color:#4a3542}
  #sky{position:absolute;inset:0}
  #glow{position:absolute;left:${LAYOUT.glow[0]}px;top:${LAYOUT.glow[1]}px;width:1300px;height:1300px;margin:-650px;border-radius:50%;
        background:radial-gradient(circle,rgba(255,255,255,.75) 0%,rgba(255,255,255,0) 62%)}
  .petal{position:absolute;left:0;top:0;width:22px;height:30px;will-change:transform}
  .petal svg{width:100%;height:100%;display:block}
  .phone{position:absolute;left:${LAYOUT.phoneLeft(phoneW)}px;top:${LAYOUT.phoneTop}px;width:${phoneW}px;height:${PHONE_H}px;border-radius:52px;overflow:hidden;
         box-shadow:0 40px 90px rgba(90,50,80,.30),0 0 0 11px #fff,0 0 0 12px rgba(90,50,80,.10);background:#fff}
  .phone img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:top}
  #brand{position:absolute;${LAYOUT.brand};display:flex;align-items:center;gap:18px;font:600 34px Quicksand,sans-serif}
  #brand img{width:64px;height:64px;border-radius:16px;box-shadow:0 8px 20px rgba(90,50,80,.18)}
  .cap{position:absolute;${LAYOUT.cap}}
  .cap h1{font:500 ${LAYOUT.h1}px/1.08 Fraunces,'Noto Sans SC',serif;margin:0 0 26px;letter-spacing:-.015em;text-wrap:balance}
  .cap p{font:300 ${LAYOUT.p}px/1.35 Outfit,'Noto Sans SC',sans-serif;margin:0;color:#7a6070;text-wrap:balance}
  #outro{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0}
  #outro img{width:230px;height:230px;border-radius:52px;box-shadow:0 30px 70px rgba(90,50,80,.25)}
  #outro h2{font:600 92px Quicksand,sans-serif;margin:46px 0 10px;letter-spacing:-.01em}
  #outro p{font:300 38px Outfit,'Noto Sans SC',sans-serif;margin:0;color:#7a6070}
  #outro.store{justify-content:flex-start;padding-top:270px}
  #outro.store h2{font:500 70px Fraunces,'Noto Sans SC',serif;margin:0 0 12px;text-align:center}
  #outro.store .shot{width:720px;height:auto;margin-top:46px;border-radius:40px;
    box-shadow:0 40px 90px rgba(90,50,80,.30),0 0 0 10px #fff,0 0 0 11px rgba(90,50,80,.10)}
</style></head><body>
<div id="sky"></div><div id="glow"></div><div id="petals"></div>
<div id="brand"><img src="data:image/svg+xml;base64,${icon}"><span>Quiet Puzzle</span></div>
${captions.map((c, i) => `<div class="cap" id="cap${i}"><h1>${c.title}</h1><p>${c.sub}</p></div>`).join('')}
${scenes.map((_, i) => `<div class="phone" id="phone${i}"><img></div>`).join('')}
${storeShot
  ? `<div id="outro" class="store"><h2>${text.store}</h2><p>${text.end}</p><img class="shot" src="data:image/png;base64,${storeShot}"></div>`
  : `<div id="outro"><img src="data:image/svg+xml;base64,${icon}"><h2>Quiet Puzzle</h2><p>${text.end}</p></div>`}
<script>
  const SCENES = ${JSON.stringify(scenes.map((s) => ({ start: s.start, dur: s.dur, hue: s.hue })))};
  const TOTAL = ${total}, XF = ${XFADE}, OUTRO = ${OUTRO};
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => 0.5 - Math.cos(Math.PI * clamp(x)) / 2;

  // Petals: a fixed seeded cloud drifting down and to the right, swaying.
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const PETAL = '<svg viewBox="0 0 22 30"><path d="M11 29C5 24 1 15 4 6Q6 2 9 3L11 6L13 3Q16 2 18 6C21 15 17 24 11 29Z" fill="currentColor"/></svg>';
  const petals = Array.from({ length: 34 }, () => {
    const p = { x: rnd() * ${W}, y: rnd() * ${H + 200}, size: 0.6 + rnd() * 1.3, fall: 28 + rnd() * 40,
      drift: 10 + rnd() * 30, sway: 20 + rnd() * 50, freq: 0.25 + rnd() * 0.4, phase: rnd() * 6.3,
      spin: (rnd() - 0.5) * 60, tone: rnd(), el: document.createElement('div') };
    p.el.className = 'petal';
    p.el.innerHTML = PETAL;
    p.el.style.opacity = (0.35 + p.size * 0.3).toFixed(2);
    if (p.size < 0.9) p.el.style.filter = 'blur(1.5px)';
    document.getElementById('petals').appendChild(p.el);
    return p;
  });

  /** Sky hue at time t: each clip's hue, blended across the crossfades. */
  function hueAt(t) {
    let h = SCENES[0].hue;
    for (const s of SCENES) {
      const k = ease((t - s.start) / XF);
      if (k > 0) { let d = ((s.hue - h + 540) % 360) - 180; h = h + d * k; }
    }
    const outroK = ease((t - (TOTAL - OUTRO)) / 1.2);
    let d = ((SCENES[0].hue - h + 540) % 360) - 180;
    return (h + d * outroK + 360) % 360;
  }

  window.render = (t) => {
    const h = hueAt(t);
    document.getElementById('sky').style.background =
      'linear-gradient(160deg, hsl(' + h + ' 72% 95%) 0%, hsl(' + ((h + 35) % 360) + ' 58% 89%) 100%)';
    for (const p of petals) {
      const y = ((p.y + p.fall * t) % ${H + 200}) - 100;
      const x = ((p.x + p.drift * t + p.sway * Math.sin(p.freq * t * 6.28 + p.phase)) % ${W + 100} + ${W + 100}) % ${W + 100} - 50;
      p.el.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + (p.phase * 57 + p.spin * t) + 'deg) scale(' + p.size + ')';
      p.el.style.color = 'hsl(' + ((h + p.tone * 40 - 10 + 360) % 360) + ' 70% ' + (80 + p.tone * 8) + '%)';
    }
    const outro = ease((t - (TOTAL - OUTRO)) / 0.9);
    SCENES.forEach((s, i) => {
      const local = t - s.start;
      const isLast = i === SCENES.length - 1;
      const inK = i === 0 ? 1 : ease(local / XF);
      const outK = isLast ? 1 - outro : 1 - ease((local - (s.dur - XF)) / XF);
      document.getElementById('phone' + i).style.opacity = Math.min(inK, outK);
      // Captions arrive a beat after their phone, and leave before it.
      const cIn = i === 0 ? ease((local - 0.15) / 0.7) : ease((local - XF) / 0.7);
      const cOut = isLast ? 1 - outro : 1 - ease((local - (s.dur - XF - 0.5)) / 0.5);
      const c = Math.min(cIn, cOut);
      const cap = document.getElementById('cap' + i);
      cap.style.opacity = c;
      cap.style.transform = 'translateY(' + ((1 - cIn) * 26) + 'px)';
    });
    const brand = document.getElementById('brand');
    brand.style.opacity = 1 - outro;
    const o = document.getElementById('outro');
    const oIn = ease((t - (TOTAL - OUTRO) - 0.5) / 1.0);
    o.style.opacity = oIn;
    o.style.transform = 'scale(' + (0.96 + 0.04 * oIn) + ')';
  };

  /** The phone's picture for clip i; skipped when it is already on screen. */
  window.setFrame = (i, src) => {
    const img = document.querySelector('#phone' + i + ' img');
    if (img.dataset.src === src) return true;
    img.dataset.src = src;
    img.src = src;
    return img.decode().then(() => true);
  };
</script></body></html>`;
}

/** ffmpeg filter graph: the music under every logged chime, at its game volumes. */
function soundtrack(scenes, total, videoPath, out) {
  const inputs = ['-i', videoPath, '-i', join(ROOT, 'audio', '4-jardin.mp3')];
  const parts = [`[1:a]atrim=0:${total.toFixed(2)},volume=0.34,afade=t=in:d=1.2,afade=t=out:st=${(total - 3).toFixed(2)}:d=3[m]`];
  const labels = ['[m]'];
  let n = 2;
  for (const s of scenes) {
    for (const snd of s.sounds) {
      const degree = Number(snd.key.replace('exit', ''));
      if (!Number.isInteger(degree)) continue;
      const at = Math.round((s.start + snd.t) * 1000);
      if (at >= total * 1000) continue;
      inputs.push('-i', join(ROOT, 'audio', `sfx-sortie-${degree + 1}.mp3`));
      parts.push(`[${n}:a]volume=${(0.62 * snd.gain).toFixed(3)},adelay=${at}|${at}[s${n}]`);
      labels.push(`[s${n}]`);
      n++;
    }
  }
  parts.push(`${labels.join('')}amix=inputs=${labels.length}:normalize=0:duration=first,alimiter=limit=0.9[a]`);
  return [...inputs, '-filter_complex', parts.join(';'), '-map', '0:v', '-map', '[a]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', '-y', out];
}

function ffmpeg(argv, stdin = false) {
  const p = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', ...argv], { stdio: [stdin ? 'pipe' : 'ignore', 'inherit', 'inherit'] });
  const done = new Promise((resolve, reject) => p.on('close', (code) => (code ? reject(new Error(`ffmpeg exited ${code}`)) : resolve())));
  return { stdin: p.stdin, done };
}

async function compose(s, lang) {
  const { scenes, total } = timeline(lang);
  await s.setViewport(W, H, 1, false);
  await s.send('Page.navigate', { url: 'about:blank' });
  await sleep(200);
  const frame = await s.send('Page.getFrameTree');
  await s.send('Page.setDocumentContent', { frameId: frame.result.frameTree.frame.id, html: stagePage(lang, scenes, total) });
  await s.evalJs('document.fonts.ready.then(() => new Promise(r => setTimeout(r, 600)))', true);

  const dataUrl = new Map();
  const load = (path) => {
    if (!dataUrl.has(path)) dataUrl.set(path, `data:image/jpeg;base64,${readFileSync(path).toString('base64')}`);
    return dataUrl.get(path);
  };
  /** The page as it looks at film time `t`. */
  const showAt = async (t) => {
    for (const [k, sc] of scenes.entries()) {
      const local = t - sc.start;
      if (local < -XFADE || local > sc.dur + XFADE) continue;
      await s.evalJs(`window.setFrame(${k}, ${JSON.stringify(load(frameAt(sc, Math.max(0, local))))})`, true);
    }
    await s.evalJs(`window.render(${t})`);
  };

  const suffix = VERTICAL ? '-vertical' : '';
  const dir = OUT_NAME ? join(OUTPUT, '..', 'shorts', lang) : join(OUTPUT, lang);
  mkdirSync(dir, { recursive: true });
  if (STILLS) {
    // A look at the layout: a clip's opening, the middle of the film, the end card.
    const times = [scenes[0].start + 1.6, total / 2, total - 1.5];
    for (const [i, t] of times.entries()) {
      await showAt(t);
      await s.screenshot(join(dir, `trailer${suffix}-still-${i + 1}.png`));
    }
    console.log(`  ${lang}: 3 stills in ${dir} (${total.toFixed(1)} s film)`);
    return;
  }

  const silent = join(WORK, `video-${lang}${suffix}.mp4`);
  const enc = ffmpeg(['-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-y', silent], true);

  const count = Math.ceil(total * FPS);
  for (let i = 0; i < count; i++) {
    const t = i / FPS;
    await showAt(t);
    const shot = await s.send('Page.captureScreenshot', { format: 'jpeg', quality: 94 });
    if (!enc.stdin.write(Buffer.from(shot.result.data, 'base64'))) await new Promise((r) => enc.stdin.once('drain', r));
    if (i % 150 === 0) process.stdout.write(`\r  ${lang}: ${Math.round(100 * i / count)}%`);
  }
  enc.stdin.end();
  await enc.done;

  const out = join(dir, OUT_NAME ? `${OUT_NAME}.mp4` : `trailer${suffix}.mp4`);
  await ffmpeg(soundtrack(scenes, total, silent, out)).done;
  console.log(`\r  ${lang}: ${out} (${total.toFixed(1)} s)`);
}

async function run() {
  for (const lang of LANGS) {
    // Filmed per language: the game's own words (level, "Grid cleared!") are on screen.
    console.log(`filming ${lang}:`);
    await filmAll(lang);
    const { s, close } = await launch();
    try {
      await compose(s, lang);
    } finally {
      close();
    }
  }
}

run();
