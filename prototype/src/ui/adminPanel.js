/**
 * Admin panel — the screen behind `src/data/admin.js`.
 *
 * A console, one tab per thing an administrator does with this game: an
 * overview (figures and the last two weeks), the players, the reports they
 * send, the grids they publish (since 2026-11-10 they go live on their own
 * from 6 moves, so the job is taking the odd bad one out), the puzzle of the
 * day, and the attempts the server found implausible. On a wide window the
 * tabs are a sidebar; on a phone, a row under the title.
 *
 * It only ever appears for an account that holds the admin role, and it renders
 * nothing on its own: every list comes from Supabase, filtered server-side by
 * RLS. When a call is refused, the refusal is shown as-is rather than swallowed
 * — an admin tool that hides its errors is worse than no tool.
 */

import * as admin from '../data/admin.js';
import { t } from './i18n.js';
import { toast } from './screens.js';
import { isNative } from '../native/capacitor.js';

const el = (id) => document.getElementById(id);
const today = () => new Date().toISOString().slice(0, 10);

let currentTab = 'overview';
let filter = 'all';
let modes = [];

/** Opens the panel and loads the current tab. */
export async function open() {
  el('overlay-admin').hidden = false;
  const user = await admin.currentUser();
  el('admin-who').textContent = user?.email || user?.id || '—';
  refreshBadges();
  if (!modes.length) modes = await admin.gameModes();
  await show(currentTab);
}

export function close() {
  el('overlay-admin').hidden = true;
}

/** The red counters on the tabs: what is waiting for a decision. */
async function refreshBadges() {
  const { data } = await admin.overview();
  for (const b of document.querySelectorAll('#admin-tabs [data-badge]')) {
    const n = Number(data?.[b.dataset.badge]) || 0;
    b.textContent = n > 99 ? '99+' : String(n);
    b.hidden = n === 0;
  }
}

/** Switches tab. The body is emptied first: a stale list reads as a fresh one. */
async function show(tab) {
  currentTab = tab;
  for (const b of el('admin-tabs').children) {
    b.classList.toggle('sel', b.dataset.tab === tab);
    b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  }
  const body = el('admin-body');
  body.replaceChildren(emptyLine('admin.loading'));
  body.scrollTop = 0;
  if (tab === 'overview') await renderOverview(body);
  else if (tab === 'players') await renderPlayers(body);
  else if (tab === 'community') await renderCommunity(body);
  else if (tab === 'daily') await renderDaily(body);
  else if (tab === 'feedback') await renderFeedback(body);
  else await renderFlagged(body);
}

function node(tag, className = '', text = null) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== null) n.textContent = text;
  return n;
}

const emptyLine = (key) => node('p', 'admin-empty', t(key));

const shortDate = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'short' });
  } catch {
    return iso.slice(0, 10);
  }
};

const dailyMode = () => modes.find((m) => m.code === 'daily')?.id ?? modes[0]?.id;

/**
 * A grid drawn small: cells, blocks in their colours, the gates as bars on the
 * border — enough to recognise a grid and spot an obvious mess.
 */
function preview(grid) {
  const W = grid?.width || 0, H = grid?.height || 0;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'admin-thumb');
  svg.setAttribute('aria-hidden', 'true');
  if (!W || !H) return svg;
  const S = 10, P = 2;
  svg.setAttribute('viewBox', `${-P} ${-P} ${W * S + 2 * P} ${H * S + 2 * P}`);
  const rect = (x, y, w, h, fill, rx = 0, cls = '') => {
    const r = document.createElementNS(svg.namespaceURI, 'rect');
    Object.entries({ x, y, width: w, height: h, rx }).forEach(([k, v]) => r.setAttribute(k, v));
    if (fill) r.style.fill = fill;
    if (cls) r.setAttribute('class', cls);
    svg.append(r);
  };
  rect(0, 0, W * S, H * S, null, 2, 'admin-thumb-ground');
  for (const g of grid.gates || []) {
    const fill = `var(--c${g.color})`;
    const a = g.start * S + 1, len = g.length * S - 2;
    if (g.side === 'top') rect(a, -P, len, P, fill);
    else if (g.side === 'bottom') rect(a, H * S, len, P, fill);
    else if (g.side === 'left') rect(-P, a, P, len, fill);
    else rect(W * S, a, P, len, fill);
  }
  for (const b of grid.blocks || []) {
    const fill = b.kind === 'wall' ? 'var(--ink-faint)' : b.kind === 'joker' ? 'var(--ink-soft)' : `var(--c${b.color})`;
    for (const [dx, dy] of b.cells || [[0, 0]]) rect((b.x + dx) * S + 0.8, (b.y + dy) * S + 0.8, S - 1.6, S - 1.6, fill, 2.4);
  }
  return svg;
}

/** A small pill: what state a grid or a day is in. */
const chip = (text, tone) => node('span', `admin-chip ${tone}`, text);

/**
 * A button that runs `action` and says how it went. `action` returns
 * `{ ok, error }`, like every write in admin.js.
 */
function actionButton(label, kind, action, after) {
  const b = node('button', `btn btn-sm ${kind}`, label);
  b.onclick = async () => {
    b.disabled = true;
    const r = await action();
    if (r === null) { b.disabled = false; return; } // cancelled
    if (r.ok) { toast(t('admin.done')); await after?.(); }
    else { b.disabled = false; toast(t('admin.failed', { error: r.error ?? '' }), 3200); }
  };
  return b;
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

const num = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString(document.documentElement.lang || undefined));
const errorLine = (msg) => {
  const p = node('div', 'admin-error');
  p.append(node('b', '', t('admin.ov.error')), node('small', '', msg || ''));
  return p;
};

/** `bars`: one column per day, the tallest filling the box; today's is drawn in the accent. */
function chartCard(title, values, days, total) {
  const card = node('article', 'admin-chart');
  card.append(node('h3', '', title), node('b', 'admin-chart-big', num(total)));
  const max = Math.max(1, ...values);
  const bars = node('div', 'admin-bars');
  values.forEach((v, i) => {
    const bar = node('i');
    bar.style.height = `${Math.max(3, Math.round((v / max) * 100))}%`;
    bar.title = `${shortDate(days[i])} : ${num(v)}`;
    bars.append(bar);
  });
  const axis = node('div', 'admin-axis');
  axis.append(node('span', '', shortDate(days[0])), node('span', '', t('admin.ov.today')));
  card.append(bars, axis);
  return card;
}

async function renderOverview(body) {
  const [ov, series] = await Promise.all([admin.overview(), admin.daily(14)]);
  body.replaceChildren();
  if (ov.error) { body.append(errorLine(ov.error)); return; }
  const d = ov.data;

  const tile = (label, value, { sub = null, tone = '', go = null } = {}) => {
    const el_ = node(go ? 'button' : 'div', `admin-tile ${tone}`.trim());
    el_.append(node('b', '', num(value)), node('span', '', label));
    if (sub) el_.append(node('small', '', sub));
    if (go) el_.onclick = () => show(go);
    return el_;
  };

  body.append(node('h3', 'admin-section-title', t('admin.ov.players')));
  const tiles = node('div', 'admin-tiles');
  tiles.append(
    tile(t('admin.ov.accounts'), d.accounts_total, { sub: t('admin.ov.anon', { n: num(d.accounts_anonymous) }), go: 'players' }),
    tile(t('admin.ov.active24'), d.active_24h),
    tile(t('admin.ov.active7'), d.active_7d),
    tile(t('admin.ov.active30'), d.active_30d),
    tile(t('admin.ov.new7'), d.new_7d, { sub: t('admin.ov.new24', { n: num(d.new_24h) }) }),
  );
  body.append(tiles);

  body.append(node('h3', 'admin-section-title', t('admin.ov.play')));
  const play = node('div', 'admin-tiles');
  play.append(
    tile(t('admin.ov.done24'), d.completed_24h),
    tile(t('admin.ov.done7'), d.completed_7d, { sub: t('admin.ov.tries', { n: num(d.attempts_7d) }) }),
    tile(t('admin.ov.doneAll'), d.completed_total),
    tile(t('admin.ov.stars'), d.stars_total),
    tile(t('admin.ov.shopads'), d.shop_ads_7d, { sub: t('admin.ov.shopadsNote') }),
  );
  body.append(play);

  if (series.data?.length) {
    body.append(node('h3', 'admin-section-title', t('admin.ov.last14')));
    const rows = series.data;
    const days = rows.map((r) => r.day);
    const sum = (k) => rows.reduce((n, r) => n + Number(r[k] || 0), 0);
    const charts = node('div', 'admin-charts');
    charts.append(
      chartCard(t('admin.ov.chart.active'), rows.map((r) => Number(r.active_players)), days, rows.at(-1).active_players),
      chartCard(t('admin.ov.chart.done'), rows.map((r) => Number(r.levels_completed)), days, sum('levels_completed')),
      chartCard(t('admin.ov.chart.new'), rows.map((r) => Number(r.new_accounts)), days, sum('new_accounts')),
    );
    body.append(charts);
  }

  body.append(node('h3', 'admin-section-title', t('admin.ov.todo')));
  const todo = node('div', 'admin-tiles');
  todo.append(
    tile(t('admin.ov.reports'), d.reports_new, { tone: d.reports_new ? 'warn' : '', go: 'feedback' }),
    tile(t('admin.ov.pending'), d.community_pending, { tone: d.community_pending ? 'warn' : '', go: 'community', sub: t('admin.ov.communityAll', { n: num(d.community_total) }) }),
    tile(t('admin.ov.flagged'), d.flagged, { go: 'flagged' }),
  );
  body.append(todo);
  body.append(node('p', 'admin-note', t('admin.ov.adsNote')));
}

// ---------------------------------------------------------------------------
// Players
// ---------------------------------------------------------------------------

const PAGE = 25;
let playerQuery = '';
let playerPage = 0;
let searchTimer = null;

const fullDate = (iso) => {
  if (!iso) return t('admin.pl.never');
  try {
    return new Date(iso).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'short', year: '2-digit' });
  } catch {
    return String(iso).slice(0, 10);
  }
};

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

async function exportPlayers() {
  const r = await admin.players({ search: playerQuery, limit: 1000, offset: 0 });
  if (r.error) { toast(t('admin.failed', { error: r.error }), 3200); return; }
  const head = ['username', 'email', 'anonymous', 'stars', 'level', 'completed_7d', 'last_play', 'created_at'];
  const lines = [head.join(',')].concat(r.data.map((p) => [p.username, p.email, p.anonymous, p.total_stars,
    p.reached_level, p.completed_7d, p.last_play, p.created_at].map(csvCell).join(',')));
  const link = node('a');
  link.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  link.download = `quiet-puzzle-players-${today()}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

async function renderPlayers(body) {
  body.replaceChildren();
  const bar = node('div', 'admin-toolbar');
  const search = node('input', 'admin-search');
  search.type = 'search';
  search.placeholder = t('admin.pl.search');
  search.value = playerQuery;
  search.oninput = () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { playerQuery = search.value.trim(); playerPage = 0; load(); }, 300);
  };
  const count = node('span', 'admin-count');
  bar.append(search, count);
  if (!isNative()) {
    const csv = node('button', 'btn btn-ghost btn-sm', t('admin.pl.export'));
    csv.onclick = exportPlayers;
    bar.append(csv);
  }
  const table = node('div', 'admin-table');
  const pager = node('div', 'admin-pager');
  body.append(bar, table, pager, node('p', 'admin-note', t('admin.pl.private')));

  const cell = (cls, label, text) => {
    const c = node('span', `admin-cell ${cls}`, text);
    if (label) c.dataset.label = label;
    return c;
  };

  async function load() {
    table.replaceChildren(emptyLine('admin.loading'));
    const r = await admin.players({ search: playerQuery, limit: PAGE, offset: playerPage * PAGE });
    table.replaceChildren();
    pager.replaceChildren();
    if (r.error) { table.append(errorLine(r.error)); count.textContent = ''; return; }
    const rows = r.data;
    const total = Number(rows[0]?.total_count || 0);
    count.textContent = t('admin.pl.count', { n: num(total) });
    if (!rows.length) { table.append(emptyLine('admin.pl.empty')); return; }

    const head = node('div', 'admin-row head');
    head.append(
      cell('c-name', '', t('admin.pl.col.player')), cell('c-mail', '', t('admin.pl.col.email')),
      cell('c-num', '', t('admin.pl.col.stars')), cell('c-num', '', t('admin.pl.col.level')),
      cell('c-num', '', t('admin.pl.col.week')), cell('c-date', '', t('admin.pl.col.last')),
      cell('c-date', '', t('admin.pl.col.joined')),
    );
    table.append(head);
    for (const p of rows) {
      const row = node('div', 'admin-row');
      const name = cell('c-name', '', '');
      name.append(node('b', '', p.username), chip(t(p.anonymous ? 'admin.pl.anon' : 'admin.pl.google'), p.anonymous ? 'grey' : 'green'));
      row.append(
        name,
        cell('c-mail', '', p.email || '—'),
        cell('c-num', t('admin.pl.col.stars'), num(p.total_stars)),
        cell('c-num', t('admin.pl.col.level'), num(p.reached_level)),
        cell('c-num', t('admin.pl.col.week'), num(p.completed_7d)),
        cell('c-date', t('admin.pl.col.last'), fullDate(p.last_play)),
        cell('c-date', t('admin.pl.col.joined'), fullDate(p.created_at)),
      );
      table.append(row);
    }

    const pages = Math.max(1, Math.ceil(total / PAGE));
    const prev = node('button', 'btn btn-ghost btn-sm', t('admin.pl.prev'));
    const next = node('button', 'btn btn-ghost btn-sm', t('admin.pl.next'));
    prev.disabled = playerPage === 0;
    next.disabled = playerPage + 1 >= pages;
    prev.onclick = () => { playerPage--; load(); };
    next.onclick = () => { playerPage++; load(); };
    pager.append(prev, node('span', 'admin-count', t('admin.pl.page', { p: playerPage + 1, n: pages })), next);
  }
  await load();
}

// ---------------------------------------------------------------------------
// Community grids
// ---------------------------------------------------------------------------

const FILTERS = {
  all: () => true,
  live: (e, featured) => e.status === 'approved' && !featured.has(e.id),
  featured: (e, featured) => featured.has(e.id),
  pending: (e) => e.status === 'submitted',
  removed: (e) => e.status === 'rejected' || e.status === 'archived',
};

async function renderCommunity(body) {
  const [levels, calendar] = await Promise.all([admin.communityLevels(), admin.dailyCalendar()]);
  // When each grid is, or was, the puzzle of the day.
  const featured = new Map(calendar.filter((r) => r.community_level_id).map((r) => [r.community_level_id, r.puzzle_date]));
  body.replaceChildren();

  const bar = node('div', 'admin-filters');
  for (const key of Object.keys(FILTERS)) {
    const n = levels.filter((e) => FILTERS[key](e, featured)).length;
    const b = node('button', `admin-filter${key === filter ? ' sel' : ''}`, `${t(`admin.filter.${key}`)} · ${n}`);
    b.onclick = () => { filter = key; renderCommunity(body); };
    bar.append(b);
  }
  body.append(bar);

  const shown = levels.filter((e) => FILTERS[filter](e, featured));
  if (!shown.length) { body.append(emptyLine('admin.community.empty')); return; }

  const reload = async () => { refreshBadges(); await renderCommunity(body); };
  for (const entry of shown) {
    const grid = entry.grid || {};
    const card = node('article', 'admin-item');
    const text = node('div', 'admin-item-text');
    text.append(node('b', 'admin-item-title', entry.title || t('editor.untitled')));

    const author = entry.creator?.username;
    const facts = [
      author && t('admin.by', { name: author }),
      `${grid.width ?? '?'}×${grid.height ?? '?'}`,
      grid.minDrags && t('admin.moves', { n: grid.minDrags }),
      shortDate(entry.created_at),
    ].filter(Boolean).join(' · ');
    text.append(node('small', 'admin-item-meta', facts));

    const day = featured.get(entry.id);
    const state = node('div', 'admin-item-state');
    if (day) state.append(chip(t(day > today() ? 'admin.status.scheduled' : 'admin.status.featured', { date: shortDate(day) }), 'blue'));
    else state.append(chip(t(`admin.status.${entry.status}`), {
      approved: 'green', submitted: 'amber', rejected: 'red', archived: 'grey', published: 'green',
    }[entry.status] || 'grey'));
    if (entry.moderation_notes) state.append(node('small', 'admin-item-note', entry.moderation_notes));
    text.append(state);

    const actions = node('div', 'admin-actions');
    if (entry.status === 'approved' || entry.status === 'published') {
      actions.append(actionButton(t('admin.unpublish'), 'btn-ghost admin-danger', () => {
        const notes = prompt(t('admin.unpublish.ask'), '');
        return notes === null ? null : admin.moderate(entry.id, 'rejected', notes);
      }, reload));
      if (!day) {
        actions.append(actionButton(t('admin.schedule'), 'btn-ghost', () => {
          const date = prompt(t('admin.schedule.ask'), today());
          return date ? admin.setDailyPuzzle(date.trim(), dailyMode(), { communityLevelId: entry.id }) : null;
        }, reload));
      }
    } else {
      actions.append(actionButton(t('admin.approve'), 'btn-primary', () => admin.moderate(entry.id, 'approved'), reload));
    }
    text.append(actions);
    card.append(preview(grid), text);
    body.append(card);
  }
}

// ---------------------------------------------------------------------------
// Daily puzzle
// ---------------------------------------------------------------------------

async function renderDaily(body) {
  const [calendar, levels] = await Promise.all([admin.dailyCalendar(), admin.communityLevels()]);
  const titles = new Map(levels.map((e) => [e.id, e.title]));
  body.replaceChildren();

  // The form comes first: this tab exists to SET a puzzle, the calendar below
  // is there to check what was set.
  const form = node('div', 'admin-form');
  const field = (labelKey, input) => {
    const label = node('label', 'admin-field');
    label.append(node('span', '', t(labelKey)), input);
    return label;
  };

  const date = node('input');
  date.type = 'date';
  date.value = today();

  const levelId = node('input');
  levelId.type = 'number';
  levelId.min = '1';
  levelId.inputMode = 'numeric';
  levelId.placeholder = t('admin.daily.auto');

  const apply = actionButton(t('admin.daily.apply'), 'btn-primary', () => {
    const id = Number(levelId.value);
    return admin.setDailyPuzzle(date.value, dailyMode(), id > 0 ? { levelId: id } : {});
  }, () => show('daily'));

  form.append(field('admin.daily.date', date), field('admin.daily.levelId', levelId), apply);
  body.append(form, node('p', 'admin-note', t('admin.daily.note')));

  if (!calendar.length) { body.append(emptyLine('admin.daily.empty')); return; }

  const list = node('ol', 'admin-days');
  for (const row of [...calendar].sort((a, b) => b.puzzle_date.localeCompare(a.puzzle_date))) {
    const li = node('li', row.puzzle_date === today() ? 'today' : row.puzzle_date > today() ? 'future' : '');
    const community = row.source_type === 'community_level';
    const when = node('b', 'admin-day-date', row.puzzle_date === today() ? t('admin.daily.today') : shortDate(row.puzzle_date));
    const what = node('span', 'admin-day-what', community
      ? (titles.get(row.community_level_id) || t('editor.untitled'))
      : t('admin.daily.level', { id: row.level_id }));
    li.append(when, chip(t(community ? 'admin.daily.community' : 'admin.daily.official'), community ? 'blue' : 'grey'), what,
      node('small', 'admin-day-by', row.selected_by));
    list.append(li);
  }
  body.append(list);
}

// ---------------------------------------------------------------------------
// Player reports
// ---------------------------------------------------------------------------

const REPORT_TONE = { new: 'amber', read: 'blue', done: 'green' };
const CATEGORY_TONE = { bug: 'red', idea: 'green', other: 'grey' };

async function renderFeedback(body) {
  const rows = await admin.feedbackReports();
  body.replaceChildren();
  if (!rows.length) { body.append(emptyLine('admin.feedback.empty')); return; }

  const reload = async () => { refreshBadges(); await renderFeedback(body); };
  for (const r of rows) {
    const card = node('article', `admin-item admin-report${r.status === 'new' ? ' unread' : ''}`);
    const text = node('div', 'admin-item-text');

    const state = node('div', 'admin-item-state');
    state.append(
      chip(t(`feedback.cat.${r.category}`), CATEGORY_TONE[r.category] || 'grey'),
      chip(t(`admin.feedback.status.${r.status}`), REPORT_TONE[r.status] || 'grey'),
    );
    text.append(state);
    text.append(node('p', 'admin-report-message', r.message));

    const ctx = r.context || {};
    const who = r.reporter_anonymous ? t('admin.feedback.anonymous') : (r.reporter_email || '—');
    text.append(node('small', 'admin-item-meta', [
      shortDate(r.created_at),
      who,
      ctx.currentLevel != null && t('admin.feedback.level', { n: ctx.currentLevel }),
      ctx.platform,
      ctx.language,
    ].filter(Boolean).join(' · ')));
    // What the game added by itself: screen, sound state, browser… for a bug.
    const details = node('details', 'admin-report-ctx');
    details.append(node('summary', '', t('admin.feedback.context')));
    details.append(node('pre', '', Object.entries(ctx).map(([k, v]) => `${k}: ${v}`).join('\n')));
    text.append(details);

    if (r.screenshot_count) {
      const shots = node('div', 'admin-report-shots');
      const open = node('button', 'btn btn-ghost btn-sm', t('admin.feedback.shots', { n: r.screenshot_count }));
      open.onclick = async () => {
        open.disabled = true;
        const images = await admin.feedbackScreenshots(r.id);
        shots.replaceChildren(...images.map((src) => {
          const a = node('a');
          a.href = src; a.target = '_blank'; a.rel = 'noopener';
          const img = node('img');
          img.src = src; img.alt = '';
          a.append(img);
          return a;
        }));
        if (!images.length) shots.append(emptyLine('admin.feedback.noshots'));
      };
      shots.append(open);
      text.append(shots);
    }

    const actions = node('div', 'admin-actions');
    if (r.status !== 'done') {
      actions.append(actionButton(t('admin.feedback.markdone'), 'btn-primary', () => admin.setFeedbackStatus(r.id, 'done'), reload));
    }
    if (r.status === 'new') {
      actions.append(actionButton(t('admin.feedback.markread'), 'btn-ghost', () => admin.setFeedbackStatus(r.id, 'read'), reload));
    } else {
      actions.append(actionButton(t('admin.feedback.reopen'), 'btn-ghost', () => admin.setFeedbackStatus(r.id, 'new'), reload));
    }
    actions.append(actionButton(t('admin.feedback.delete'), 'btn-ghost admin-danger', () => (
      confirm(t('admin.feedback.delete.confirm')) ? admin.deleteFeedback(r.id) : null
    ), reload));
    text.append(actions);

    card.append(text);
    body.append(card);
  }
}

// ---------------------------------------------------------------------------
// Flagged attempts
// ---------------------------------------------------------------------------

async function renderFlagged(body) {
  const rows = await admin.flaggedAttempts();
  body.replaceChildren();
  if (!rows.length) { body.append(emptyLine('admin.flagged.empty')); return; }

  body.append(node('p', 'admin-note', t('admin.flagged.note')));
  const list = node('ol', 'admin-days');
  for (const row of rows) {
    const li = node('li');
    li.append(
      node('b', 'admin-day-date', `#${row.level_id}`),
      node('span', 'admin-day-what', t('admin.flagged.line', {
        moves: row.moves, time: Math.round(row.time_ms / 100) / 10,
        stars: row.stars, date: shortDate(row.created_at),
      })),
    );
    list.append(li);
  }
  body.append(list);
}

// ---------------------------------------------------------------------------
// Wiring — done once, at module load
// ---------------------------------------------------------------------------

export function wire() {
  el('admin-close').onclick = close;
  el('admin-refresh').onclick = () => { refreshBadges(); show(currentTab); };
  for (const b of el('admin-tabs').children) {
    b.onclick = () => show(b.dataset.tab);
  }
}
