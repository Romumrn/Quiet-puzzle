/**
 * The lab page — plays `levels-lab/lab.json` (see `tools/lab-niveaux.mjs`) on the
 * game's own board, view and input, with none of the game around them: no
 * account, no hearts, no ads, no saved progress. A few levels of each new
 * mechanic, to look at and to try.
 *
 * `lab.html#plate-2` (or `#plate/2`) opens the second plate level.
 */

import { Board } from '../core/board.js';
import { GameState } from '../core/gameState.js';
import { BoardView } from '../render/boardView.js';
import { InputHandler } from '../input/input.js';
import { makeLab } from './explore.js';

const $ = (id) => document.getElementById(id);

let data = null;
let wi = 0, li = 0;
let board = null, view = null, input = null;
let remembered = false, busy = false, finished = false;
let thinking = false;
let plan = null;   // the way out the hint found: { keys: [start, …], steps: [gesture, …] }

async function main() {
  try {
    // The published artifact carries the levels inside the page (window.__LAB_DATA__).
    data = window.__LAB_DATA__ ?? await (await fetch('levels-lab/lab.json', { cache: 'no-cache' })).json();
  } catch {
    $('lab-title').textContent = 'Aucun niveau de labo';
    $('lab-rule').textContent = 'Lance : node tools/lab-niveaux.mjs';
    return;
  }
  const [w, l] = location.hash.slice(1).split(/[/-]/);
  const found = data.worlds.findIndex((x) => x.id === w);
  wi = found >= 0 ? found : 0;
  li = Math.max(0, Math.min((data.worlds[wi]?.levels.length || 1) - 1, (Number(l) || 1) - 1));

  view = new BoardView($('board'));
  input = new InputHandler(view, { onDrag, onEnd, canGrab: (id) => !!board && board.canMove(board.blocks.get(id)), onRefused: (id) => view.bump(id) });
  $('lab-undo').onclick = undo;
  $('lab-hint').onclick = hint;
  $('lab-restart').onclick = () => load(wi, li);
  $('lab-next').onclick = next;
  drawTabs();
  load(wi, li);
}

function drawTabs() {
  const worlds = $('lab-worlds');
  const many = data.worlds.length > 6;
  // Twenty worlds do not fit as buttons (they pushed the board off the screen): a menu instead.
  if (many) {
    let sel = worlds.querySelector('select');
    if (!sel) {
      sel = document.createElement('select');
      sel.className = 'lab-select';
      data.worlds.forEach((w, i) => {
        const o = document.createElement('option');
        o.value = i; o.textContent = w.name.fr; o.disabled = !w.levels.length;
        sel.append(o);
      });
      sel.onchange = () => { wi = Number(sel.value); li = 0; load(wi, li); drawTabs(); };
      worlds.replaceChildren(sel);
    }
    sel.value = String(wi);
  } else {
    worlds.replaceChildren(...data.worlds.map((w, i) => {
      const b = document.createElement('button');
      b.textContent = w.name.fr;
      b.disabled = !w.levels.length;
      b.className = i === wi ? 'on' : '';
      b.onclick = () => { wi = i; li = 0; load(wi, li); drawTabs(); };
      return b;
    }));
  }
  const levels = $('lab-levels');
  levels.classList.toggle('compact', many);
  levels.replaceChildren(...data.worlds[wi].levels.map((lv, i) => {
    const b = document.createElement('button');
    b.textContent = many ? `${i + 1}${lv.difficulty ? '★' : ''}` : `${i + 1} · ${lv.difficulty}`;
    b.className = i === li ? 'on' : '';
    b.onclick = () => { li = i; load(wi, li); drawTabs(); };
    return b;
  }));
}

function load(w, l) {
  const world = data.worlds[w];
  const level = world?.levels[l];
  if (!level) return;
  // `#plate-2`: a plain name, which also survives inside an artifact frame.
  try { history.replaceState(null, '', `#${world.id}-${l + 1}`); } catch { /* a frame may refuse it */ }
  const root = $('device');
  root.style.setProperty('--h', world.hue);
  document.documentElement.style.setProperty('--h', world.hue);
  world.palette.forEach((c, i) => { root.style.setProperty(`--c${i}`, c); document.documentElement.style.setProperty(`--c${i}`, c); });

  $('lab-title').textContent = `${world.name.fr} — niveau ${l + 1}`;
  $('lab-rule').textContent = world.rule.fr;
  const lab = level.lab || {};
  const mix = lab.mix?.length ? `mêlé à : ${lab.mix.join(' + ')} · ` : '';
  $('lab-meta').textContent = `${mix}${level.width}×${level.height} · ${level.blocks.length} blocs · ${level.parks} parks · `
    + `${level.minDrags} gestes au mieux · ${lab.probed ?? '?'} positions sondées, ${lab.dead ?? '?'} impasse`;
  $('lab-win').classList.remove('on');

  board = new Board({ ...level, timeLimit: 9999 });
  finished = false; busy = false; remembered = false; thinking = false; plan = null;
  $('lab-hint').removeAttribute('aria-busy');
  view.mount(board);
  input.locked = false;
  update();
}

function update() {
  $('lab-drags').textContent = board.dragsUsed();
  $('lab-undo').disabled = !board.canUndo();
}

/** Why a gate is shut, in the player's words. */
function shutText(g) {
  if (g?.plate) return 'Cette porte attend qu’un bloc se tienne sur sa plaque';
  if (g?.cool > 0) return `Cette porte se repose encore ${g.cool} geste${g.cool > 1 ? 's' : ''}`;
  return 'Cette porte est fermée';
}

let toastTimer = null;
function toast(text) {
  const el = $('lab-toast');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 1400);
}

function onDrag(id, x, y) {
  if (busy || thinking || board.gameState !== GameState.PLAYING) return false;
  view.clearGhost();
  const before = remembered ? null : board.snapshot();
  const { events, blockedReason, blockedGate } = board.dragTowards(id, x, y);
  if (!events.length) {
    if (blockedReason === 'closed') toast(shutText(blockedGate));
    else if (blockedReason) toast({ rail: 'Ce bloc glisse sur un rail', anchor: 'Cette ancre ne va que vers sa porte', oneway: 'Sens unique' }[blockedReason] || '');
    return false;
  }
  if (!remembered) { board.remember(before); remembered = true; }
  view.apply(events);
  view.refreshGates();
  update();
  return true;
}

async function onEnd(id, hasMoved) {
  remembered = false;
  if (!hasMoved || board.gameState !== GameState.PLAYING) return;
  const events = board.endGesture(true, id);
  await view.apply(events);
  view.refreshGates();
  update();
  if (board.gameState === GameState.WON && !finished) {
    finished = true;
    const level = data.worlds[wi].levels[li];
    setTimeout(() => {
      $('lab-win-text').textContent = `${board.dragsUsed()} gestes (au mieux : ${level.minDrags})`;
      $('lab-next').style.display = nextExists() ? '' : 'none';
      $('lab-win').classList.add('on');
    }, 900);
  }
}

function undo() {
  if (thinking) return;
  view.clearGhost();
  if (!board || !board.undo()) return;
  view.resync();
  view.refreshGates();
  update();
}

/**
 * The bulb: an exact-enough search from the board as it stands, on the game's real rules
 * (`explore.js`: it knows the resting gates, plates and chameleons the game's solver does
 * not), then the first gesture of the way out shown as a ghost, like the game's. It runs in
 * slices so the page keeps drawing. A board it proves lost is said so — never a wrong hint.
 */
async function hint() {
  if (!board || thinking || busy || finished || board.gameState !== GameState.PLAYING) return;
  const asked = board;
  thinking = true;
  $('lab-hint').setAttribute('aria-busy', 'true');
  view.clearGhost();
  try {
    const lab = makeLab(data.worlds[wi].levels[li]);
    const from = lab.stateOfBoard(board);
    // Still on the way the last hint found (the player followed it, or came back to it)? Next step of it.
    const at = plan ? plan.keys.indexOf(lab.keyOf(from)) : -1;
    if (at >= 0 && at < plan.steps.length) {
      const st = plan.steps[at];
      view.ghost(st.id, st.path, st.gate);
      return;
    }
    plan = null;
    const steps = lab.searchSteps(from, { cap: 40000, weight: 3, track: true });
    let r;
    for (;;) {
      const n = steps.next();
      if (n.done) { r = n.value; break; }
      await new Promise((go) => setTimeout(go, 0));
      if (board !== asked) return;
    }
    if (board !== asked) return;
    if (r.found && r.first) {
      plan = { keys: [r.startKey, ...r.plan.map((x) => x.key)], steps: r.plan.map((x) => x.via) };
      view.ghost(r.first.id, r.first.path, r.first.gate);
    }
    else if (r.exhausted) toast('Ce plateau est bloqué : recommence ou annule');
    else toast('Pas d’indice trouvé pour ce plateau');
  } finally {
    thinking = false;
    $('lab-hint').removeAttribute('aria-busy');
  }
}

function nextExists() {
  return li + 1 < data.worlds[wi].levels.length || data.worlds.slice(wi + 1).some((w) => w.levels.length);
}

function next() {
  if (li + 1 < data.worlds[wi].levels.length) li++;
  else { do { wi++; } while (wi < data.worlds.length && !data.worlds[wi].levels.length); li = 0; }
  drawTabs();
  load(wi, li);
}

// For the console, and for scripted screenshots of a state.
window.lab = { get board() { return board; }, get view() { return view; } };

main();
