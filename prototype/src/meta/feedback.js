/**
 * Reports: bugs, suggestions, remarks.
 *
 * The player writes, attaches screenshots if they want, and leaves with a
 * complete report. What this module does NOT do, and this is the part to
 * understand: until 2026-12-28 it sent nothing, and no report ever arrived.
 * `send()` now stores the report in `feedback_reports` (migration
 * 20261228120000), read in the admin panel. The other routes stay for a player
 * with no session or no network: copy it, download it, or open the mail client /
 * share sheet with the text already written. Screenshots travel to the server
 * (shrunk) or in the downloaded file — no `mailto:` attaches anything.
 *
 * The TECHNICAL CONTEXT is attached automatically: version, language, screen,
 * current level, window size, browser. That is what is always missing from a
 * bug report, and what nobody thinks to provide.
 */

import * as store from '../data/save.js';
import { track } from '../data/events.js';
import { supabase } from '../data/supabaseClient.js';

const KEY = 'puzzlequest.feedback.v1';
const MAX = 20;

/** Offered categories. The id goes into the report, not the label. */
export const CATEGORIES = ['bug', 'idea', 'other'];

/**
 * Screenshots are NOT kept in local storage: a few phone images in base64
 * exceed a browser's quota on their own, and the history would become the
 * reason the game stops saving. They live for the duration of the writing, and
 * travel in the exported file.
 */
const read = () => {
  try {
    const raw = localStorage.getItem(KEY);
    const l = raw ? JSON.parse(raw) : [];
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
};

const write = (l) => {
  try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, MAX))); } catch { /* quota */ }
};

/** What the developer will want to know and the player will not think to say. */
export function context(extra = {}) {
  const d = store.load();
  return {
    version: 'prototype',
    date: new Date().toISOString(),
    language: d.language || 'auto',
    unlockedLevel: d.unlockedLevel,
    coins: d.coins,
    glyphs: d.glyphs === true,
    screen: typeof window === 'undefined' ? null
      : `${window.innerWidth}×${window.innerHeight}`,
    browser: typeof navigator === 'undefined' ? null : navigator.userAgent,
    ...extra,
  };
}

/**
 * Composes the report. `screenshots` is a list of { name, type, size, data },
 * `data` being a `data:` URI — that is the form in which whoever receives the
 * file can read them back.
 */
export function compose({ category, message, screenshots = [], extra = {} }) {
  return {
    category: CATEGORIES.includes(category) ? category : 'other',
    message: String(message || '').slice(0, 4000),
    context: context(extra),
    screenshots,
  };
}

/** Stores the report, without its screenshots. @returns {string} id */
export function record(report) {
  const l = read();
  const id = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  l.unshift({
    id,
    category: report.category,
    message: report.message,
    context: report.context,
    screenshots: report.screenshots.length,   // the count, not the images
  });
  write(l);
  track('feedback_submitted', { id, category: report.category, screenshots: report.screenshots.length });
  return id;
}

export const list = () => read();
export const clear = () => write([]);

/** Screenshots a report may carry to the server, and the longest side they are shrunk to. */
export const MAX_SHOTS = 3;
const SHOT_SIDE = 1280;

/**
 * A phone screenshot is several MB; the server takes ~1.5 MB for all three.
 * Redrawn at 1280 px at most, as a JPEG — still legible, 100–300 KB.
 * Resolves null for a file the browser cannot decode.
 */
function shrink(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, SHOT_SIDE / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * k));
      canvas.height = Math.max(1, Math.round(img.height * k));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';           // a transparent PNG would turn black as a JPEG
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * Sends the report to the developer (RPC `submit_feedback`).
 * Rejects with the server's own message: no session, too many reports today,
 * images too large… the caller shows it and leaves the other routes open.
 */
export async function send(report) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('not signed in');
  const shots = (await Promise.all(report.screenshots.slice(0, MAX_SHOTS).map((c) => shrink(c.data))))
    .filter(Boolean);
  const { error } = await supabase.rpc('submit_feedback', {
    p_category: report.category,
    p_message: report.message,
    p_context: report.context,
    p_screenshots: shots,
  });
  if (error) throw error;
  track('feedback_sent', { category: report.category, screenshots: shots.length });
}

/** The report as readable text — this is what goes into an e-mail. */
export function asText(report) {
  const lines = [
    `[${report.category}] Quiet Puzzle`,
    '',
    report.message,
    '',
    '--- context ---',
    ...Object.entries(report.context).map(([k, v]) => `${k}: ${v}`),
  ];
  if (report.screenshots.length) {
    lines.push('', `${report.screenshots.length} screenshot(s) in the attached file.`);
  }
  return lines.join('\n');
}
