/**
 * The flower's big moment — played when the player taps the opened flower on
 * the result screen (`collectBloom` in resultScreen.js).
 *
 * The small flower of the result card grows to the middle of the screen as a
 * closed bud, opens ring by ring — five outer petals, five middle ones, five
 * small warm ones, a chime rising with each — then its heart ignites: a
 * shock-wave, rays of light, a shower of confetti. The gift comes out of the
 * heart (shards counting up, or the hint's / hammer's own icon) and waits for
 * a tap on "Collect"; the flower then shrinks back into its place on the card,
 * where `collectBloom` carries on (shards flying to the purse…).
 *
 * The gift is already in the save when this plays (meta/bloom.js pays on the
 * win): this is only the telling of it, so a tap during the opening just jumps
 * to the end, and reduced motion shows the end at once.
 *
 * Every motion is the Web Animations API on elements this file creates, tinted
 * by the realm's hue (`--h`, inherited from `.app`); the styles are the
 * `.bs-*` block at the end of main.css.
 */

import { reducedMotion, skippable } from '../render/motion.js';
import { t } from './i18n.js';
import { burst } from '../render/confetti.js';

const SVG = 'http://www.w3.org/2000/svg';
/** Same petal as the card's small flower (resultScreen.js), so the player knows it again. */
const PETAL = 'M20 20C12.6 15.2 13.2 6.4 20 2.8C26.8 6.4 27.4 15.2 20 20Z';
const VEIN = 'M20 18.4C19.7 14.2 19.8 9.8 20 6';
const GLOSS = 'M18.6 15.5C16.3 12.6 16.6 8.4 19 6.2C18 9.2 18 12.4 18.6 15.5Z';
/** The flower is drawn in a 40-unit square with a margin for petals that overshoot. */
const VIEW = { min: -6, size: 52 };

/** Outer petals first: the order they open in. `s` is the petal's size against the full one. */
const RINGS = [
  { count: 5, offset: 0, s: 1, grad: 'bs-g0', gap: 150 },
  { count: 5, offset: 36, s: 0.76, grad: 'bs-g1', gap: 85 },
  { count: 5, offset: 0, s: 0.47, grad: 'bs-g2', gap: 70 },
];

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ease = { out: 'cubic-bezier(.2,.9,.3,1)', spring: 'cubic-bezier(.2,1.25,.35,1)', soft: 'cubic-bezier(.4,0,.2,1)' };

let current = null;

/** True while the stage is on screen — main.js keeps Back / Escape from leaving the level under it. */
export const isOpen = () => !!current;
/** Back / Escape: skips the opening, or collects once it is ready. */
export const back = () => current?.back();

function flowerSvg() {
  const rings = RINGS.map((ring, r) => Array.from({ length: ring.count }, (_, i) => {
    const angle = ring.offset + (360 / ring.count) * i;
    return `<g class="bs-pg" data-ring="${r}" data-angle="${angle}" style="transform: rotate(${angle}deg)">`
      + `<g class="bs-pp"><path d="${PETAL}" fill="url(#${ring.grad})"/>`
      + `<path class="bs-vein" d="${VEIN}"/><path class="bs-gloss" d="${GLOSS}"/></g></g>`;
  }).join('')).join('');
  const stamens = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 10;
    return `<circle class="bs-stamen" cx="${(20 + Math.sin(a) * 5.7).toFixed(2)}" cy="${(20 - Math.cos(a) * 5.7).toFixed(2)}" r="0.62"/>`;
  }).join('');
  const grad = (id, a, b, c) => `<linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0">`
    + `<stop offset="0" class="${a}"/><stop offset="0.55" class="${b}"/><stop offset="1" class="${c}"/></linearGradient>`;
  return `<svg class="bs-flower" viewBox="${VIEW.min} ${VIEW.min} ${VIEW.size} ${VIEW.size}" aria-hidden="true"><defs>`
    + grad('bs-g0', 'bs-a0', 'bs-b0', 'bs-c0') + grad('bs-g1', 'bs-a1', 'bs-b1', 'bs-c1') + grad('bs-g2', 'bs-a2', 'bs-b2', 'bs-c2')
    + `<radialGradient id="bs-heart" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#fffbe3"/>`
    + `<stop offset="0.6" stop-color="#ffd978"/><stop offset="1" stop-color="#d9a441"/></radialGradient>`
    + `</defs>${rings}${stamens}<circle class="bs-heart" cx="20" cy="20" r="3.5" fill="url(#bs-heart)"/></svg>`;
}

/**
 * @param {object} o
 * @param {{kind:'coins'|'hint'|'hammer', amount:number}} o.gift
 * @param {string} [o.giftText]   the gift in words, for a hint or a hammer ("A free hint")
 * @param {Element} [o.from]      the small flower the big one grows out of, and returns to
 * @param {Element} [o.icon]      the booster button's icon, cloned for a hint or a hammer
 * @param {{star?:Function, pop?:Function, chime?:Function, victory?:Function}} [o.fx]
 * @returns {Promise<void>} resolves once the player has collected and the stage is gone
 */
export async function play({ gift, giftText = '', from = null, icon = null, fx = {} }) {
  if (current) return;
  const app = document.getElementById('app');
  if (!app) return;

  const reduced = reducedMotion() || document.hidden;
  const seq = skippable();
  const running = new Set();
  const anim = (node, keyframes, options) => {
    if (!node || reduced) return Promise.resolve();
    const a = node.animate(keyframes, { fill: 'both', ...options });
    running.add(a);
    return a.finished.then(() => {}, () => {});
  };
  const finishAll = () => { for (const a of running) { try { a.finish(); } catch { /* already ended */ } } };

  // ---- Build -------------------------------------------------------------

  const root = document.createElement('div');
  root.className = 'bs';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-live', 'polite');
  root.innerHTML = `
    <div class="bs-veil"></div>
    <div class="bs-rays"></div>
    <div class="bs-glow"></div>
    <p class="bs-title"></p>
    <div class="bs-stage">${flowerSvg()}</div>
    <div class="bs-gift">
      <div class="bs-medal"><i class="bs-medal-halo"></i><span class="bs-medal-icon"></span></div>
      <b class="bs-amount"></b>
      <span class="bs-label"></span>
    </div>
    <button class="btn btn-primary bs-collect" type="button"></button>`;
  const $ = (sel) => root.querySelector(sel);
  const veil = $('.bs-veil'), rays = $('.bs-rays'), glow = $('.bs-glow'), title = $('.bs-title');
  const stage = $('.bs-stage'), flower = $('.bs-flower'), heart = $('.bs-heart');
  const giftBox = $('.bs-gift'), medal = $('.bs-medal'), amountEl = $('.bs-amount'), labelEl = $('.bs-label');
  const collect = $('.bs-collect');

  title.textContent = t('bloom.open');
  collect.textContent = t('bloom.collect');
  const isCoins = gift.kind === 'coins';
  if (isCoins) {
    $('.bs-medal-icon').innerHTML = '<i class="shard" aria-hidden="true"></i>';
    labelEl.textContent = t('menu.coins');
    amountEl.textContent = '+0';
  } else {
    if (icon) $('.bs-medal-icon').append(icon.cloneNode(true));
    labelEl.textContent = giftText.replace(/^\+?\d+\s*/, '');
    amountEl.textContent = `+${gift.amount}`;
  }

  // Sizes in px, from the screen the game is drawn on (a phone, or a PC window).
  const box = app.getBoundingClientRect();
  const size = Math.round(Math.min(box.width * 0.82, box.height * 0.44, 440));
  root.style.setProperty('--bs-size', `${size}px`);
  app.appendChild(root);

  let skipped = false;
  let ready = false;
  let resolveClosed;
  const closed = new Promise((resolve) => { resolveClosed = resolve; });
  /** The player is done: only once the gift is shown. */
  const finishCollect = () => { if (ready) resolveClosed(); };
  const skip = () => { skipped = true; seq.skip(); finishAll(); };
  current = { back: () => (ready ? finishCollect() : skip()) };

  // A tap while it plays jumps to the end; once the gift is shown, only the button (or Enter) collects.
  root.addEventListener('pointerdown', () => { if (!ready) skip(); });
  const onKey = (ev) => {
    if (!['Escape', 'Enter', ' '].includes(ev.key)) return;
    ev.stopPropagation(); ev.preventDefault();   // before main.js's own Escape (back out of the level)
    if (ready) finishCollect(); else skip();
  };
  document.addEventListener('keydown', onKey, true);

  const unit = size / VIEW.size;                       // px per svg unit
  const stageRect = stage.getBoundingClientRect();
  const cx = stageRect.left + stageRect.width / 2 - box.left;
  const cy = stageRect.top + stageRect.height / 2 - box.top;
  const toApp = (ux, uy) => ({ x: cx + (ux - 20) * unit, y: cy + (uy - 20) * unit });

  // ---- Helpers -----------------------------------------------------------

  const spark = (x, y, { count = 7, reach = 70, size: sz = 9, hue = null, life = 760 } = {}) => {
    if (reduced) return;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('i');
      p.className = 'bs-spark';
      const a = Math.random() * Math.PI * 2;
      const d = reach * (0.45 + Math.random() * 0.55);
      const s = sz * (0.6 + Math.random() * 0.9);
      p.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s}px;`
        + `background:${hue ?? ['#fff', '#fff3c4', 'hsl(var(--h) 95% 86%)', 'hsl(45 100% 72%)'][i % 4]}`;
      root.appendChild(p);
      p.animate([
        { transform: 'translate(-50%,-50%) scale(0) rotate(0deg)', opacity: 0 },
        { transform: 'translate(-50%,-50%) scale(1.2) rotate(40deg)', opacity: 1, offset: 0.25 },
        { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d + 18}px)) scale(0) rotate(160deg)`, opacity: 0 },
      ], { duration: life * (0.8 + Math.random() * 0.5), easing: 'cubic-bezier(.2,.7,.3,1)' }).finished.then(() => p.remove(), () => p.remove());
    }
  };

  const shockwave = (delay = 0, scale = 3.1) => {
    if (reduced) return;
    const ring = document.createElement('i');
    ring.className = 'bs-shock';
    ring.style.cssText = `left:${cx}px;top:${cy}px;`;
    root.appendChild(ring);
    ring.animate([
      { transform: 'translate(-50%,-50%) scale(0.1)', opacity: 0.9 },
      { transform: `translate(-50%,-50%) scale(${scale})`, opacity: 0 },
    ], { duration: 1100, delay, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'both' }).finished.then(() => ring.remove(), () => ring.remove());
  };

  /** Petals drifting up and around once the flower is open: the screen keeps breathing. */
  const drift = () => {
    if (reduced) return;
    for (let i = 0; i < 16; i++) {
      const p = document.createElement('i');
      p.className = 'bs-drift';
      p.style.cssText = `--x:${Math.round(Math.random() * 100)}%;--d:${(7 + Math.random() * 6).toFixed(1)}s;`
        + `--delay:${(-Math.random() * 9).toFixed(1)}s;--size:${Math.round(9 + Math.random() * 11)}px;`
        + `--sway:${Math.round(-60 + Math.random() * 120)}px;--rot:${Math.round(Math.random() * 360)}deg`;
      root.insertBefore(p, title);   // behind the flower, the gift and the button
    }
  };

  // ---- Where the small flower is: the big one grows out of it ------------

  let fromPose = null;
  if (from?.isConnected) {
    const r = from.getBoundingClientRect();
    if (r.width) {
      fromPose = `translate(${r.left + r.width / 2 - box.left - cx}px, ${r.top + r.height / 2 - box.top - cy}px) scale(${r.width / size})`;
      from.style.visibility = 'hidden';
    }
  }

  // ---- Act 0: the veil, the bud's flight ---------------------------------

  const outer = RINGS.map((_, r) => [...flower.querySelectorAll(`.bs-pg[data-ring="${r}"] .bs-pp`)]);
  const petalFinal = (r) => `rotate(0deg) scale(${RINGS[r].s})`;
  outer.forEach((list, r) => list.forEach((pp) => {
    pp.style.transform = reduced ? petalFinal(r) : `rotate(-14deg) scale(${RINGS[r].s * 0.1})`;
    pp.style.opacity = reduced ? '1' : '0';
  }));
  flower.querySelectorAll('.bs-stamen').forEach((s) => { s.style.opacity = reduced ? '1' : '0'; });
  heart.style.opacity = reduced ? '1' : '0';
  if (reduced) { rays.style.opacity = '1'; glow.style.opacity = '1'; }

  // The bud: the first ring half-closed, as it was on the card.
  const buds = outer[0];
  anim(veil, [{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
  anim(glow, [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 1000, easing: 'ease-out' });
  anim(title, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: 450, easing: 'ease-out' });
  if (fromPose) {
    anim(stage, [{ transform: fromPose }, { transform: 'none' }], { duration: 820, easing: ease.out });
  } else {
    anim(stage, [{ transform: 'scale(0.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: ease.out });
  }
  buds.forEach((pp, i) => anim(pp, [
    { transform: `rotate(${-24 + i * 12}deg) scale(0.55)`, opacity: 0.0 },
    { transform: `rotate(${-8 + i * 4}deg) scale(0.5)`, opacity: 1, offset: 0.35 },
    { transform: `rotate(${-8 + i * 4}deg) scale(0.5)`, opacity: 1 },
  ], { duration: 820, easing: ease.out }));
  await seq.wait(900);

  // ---- Act 1: the petals open --------------------------------------------

  const open = (r, i) => {
    const pp = outer[r][i];
    const g = pp.parentElement;
    const angle = Number(g.dataset.angle);
    anim(pp, [
      { transform: `rotate(-16deg) scale(${RINGS[r].s * 0.12})`, opacity: 0 },
      { transform: `rotate(4deg) scale(${RINGS[r].s * 1.1})`, opacity: 1, offset: 0.62 },
      { transform: petalFinal(r), opacity: 1 },
    ], { duration: 820, easing: ease.out });
    // A glint at the tip as the petal lands.
    const rad = (angle * Math.PI) / 180;
    const tipY = 20 - 17.2 * RINGS[r].s;
    const tip = toApp(20 + Math.sin(rad) * (20 - tipY), 20 - Math.cos(rad) * (20 - tipY));
    setTimeout(() => !skipped && spark(tip.x, tip.y, { count: r === 0 ? 6 : 4, reach: r === 0 ? 60 : 40 }), 420);
    fx.star?.();
  };
  for (let r = 0; r < RINGS.length && !skipped; r++) {
    for (let i = 0; i < RINGS[r].count && !skipped; i++) {
      open(r, i);
      if (r === 0) fx.chime?.(i, 0.5);
      await seq.wait(RINGS[r].gap);
    }
    await seq.wait(r === 0 ? 260 : 120);
  }
  if (skipped) { for (let r = 0; r < RINGS.length; r++) outer[r].forEach((pp) => { pp.style.opacity = '1'; pp.style.transform = petalFinal(r); }); }

  // ---- Act 2: the heart ignites ------------------------------------------

  await seq.wait(250);
  fx.victory?.();
  anim(heart, [
    { transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.9)', opacity: 1, offset: 0.5 }, { transform: 'scale(1)', opacity: 1 },
  ], { duration: 700, easing: ease.spring });
  flower.querySelectorAll('.bs-stamen').forEach((s, i) => anim(s, [
    { transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.6)', opacity: 1, offset: 0.6 }, { transform: 'scale(1)', opacity: 1 },
  ], { duration: 520, delay: 80 + i * 35, easing: ease.out }));
  anim(flower, [{ transform: 'scale(1)' }, { transform: 'scale(1.07)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 760, easing: ease.soft });
  anim(rays, [{ opacity: 0, transform: 'rotate(0deg) scale(0.5)' }, { opacity: 1, transform: 'rotate(40deg) scale(1)' }], { duration: 1400, easing: 'ease-out' });
  shockwave(0, 3.2);
  shockwave(180, 2.3);
  spark(cx, cy, { count: 16, reach: size * 0.5, size: 12, life: 1100 });
  if (!reduced && !skipped) burst(root);
  stage.classList.add('open');
  drift();
  await seq.wait(750);

  // ---- Act 3: the gift comes out of the heart ----------------------------

  title.textContent = t('bloom.open');
  const giftRect = giftBox.getBoundingClientRect();
  const gy = giftRect.top + giftRect.height * 0.3 - box.top;
  const rise = cy - gy;                                    // from the heart, down to where the gift settles
  anim(medal, [
    { transform: `translateY(${rise}px) scale(0.1)`, opacity: 0 },
    { transform: `translateY(${rise * 0.35}px) scale(1.25)`, opacity: 1, offset: 0.5 },
    { transform: 'translateY(0) scale(0.94)', opacity: 1, offset: 0.78 },
    { transform: 'translateY(0) scale(1)', opacity: 1 },
  ], { duration: 1000, easing: ease.out });
  anim(amountEl, [{ opacity: 0, transform: 'translateY(10px) scale(0.8)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: 650, easing: ease.spring });
  anim(labelEl, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: 800, easing: 'ease-out' });
  if (reduced) { medal.style.opacity = amountEl.style.opacity = labelEl.style.opacity = '1'; }
  setTimeout(() => {
    if (skipped) return;
    fx.pop?.();
    const m = medal.getBoundingClientRect();
    spark(m.left + m.width / 2 - box.left, m.top + m.height / 2 - box.top, { count: 12, reach: 80, size: 11 });
  }, 820);

  // Shards count up; a hint or a hammer is simply "+1".
  const countUp = async () => {
    if (!isCoins) return;
    const total = gift.amount;
    const start = performance.now();
    const duration = reduced || skipped ? 0 : 1000;
    await seq.wait(650);
    for (;;) {
      const k = duration ? Math.min(1, (performance.now() - start - 650) / duration) : 1;
      amountEl.textContent = `+${Math.round(total * (1 - (1 - Math.max(0, k)) ** 3))}`;
      if (k >= 1 || skipped) break;
      await new Promise((r) => requestAnimationFrame(r));
    }
    amountEl.textContent = `+${total}`;
  };
  await countUp();
  await seq.wait(350);
  if (skipped) { amountEl.textContent = isCoins ? `+${gift.amount}` : amountEl.textContent; medal.style.opacity = amountEl.style.opacity = labelEl.style.opacity = '1'; }

  // ---- Act 4: wait for the player ----------------------------------------

  ready = true;
  collect.classList.add('show');
  anim(collect, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: ease.out });
  root.classList.add('ready');
  collect.onclick = finishCollect;
  collect.focus({ preventScroll: true });

  await closed;
  document.removeEventListener('keydown', onKey, true);
  ready = false;

  // ---- Act 5: it folds back into the card --------------------------------

  collect.onclick = null;
  fx.star?.();
  anim(collect, [{ opacity: 1 }, { opacity: 0 }], { duration: 220 });
  anim(title, [{ opacity: 1 }, { opacity: 0 }], { duration: 260 });
  anim(giftBox, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-26px) scale(0.85)' }], { duration: 380, easing: 'ease-in' });
  anim(rays, [{ opacity: 1 }, { opacity: 0 }], { duration: 420 });
  anim(glow, [{ opacity: 1 }, { opacity: 0 }], { duration: 480 });
  root.querySelectorAll('.bs-drift').forEach((d) => d.remove());
  const back = anim(stage, [
    { transform: 'none', opacity: 1 },
    { transform: fromPose ?? 'scale(0.3)', opacity: fromPose ? 1 : 0 },
  ], { duration: 620, easing: 'cubic-bezier(.55,0,.3,1)' });
  anim(veil, [{ opacity: 1 }, { opacity: 0 }], { duration: 560, delay: 120 });
  await back;
  await seq.wait(80);
  if (from) from.style.visibility = '';
  root.remove();
  current = null;
}
