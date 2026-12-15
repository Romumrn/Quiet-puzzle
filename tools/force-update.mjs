/**
 * Forces the update once the new build is live — `node tools/force-update.mjs`
 *
 * Raises `app_config.min_version_code` to the versionCode of
 * `mobile/android/app/build.gradle`, but only when the Play Store page already
 * shows that versionName as the current version. Meant to be run on a timer
 * (cron) after a release: it does nothing until the store has the build, then
 * raises the minimum once and stays quiet.
 *
 * Why wait: below `min_version_code` the client shows a screen with no way
 * past it (src/native/update.js). It only does so when Google tells that
 * device an update exists, so a player the store has not reached yet is never
 * stuck — but we still do not raise it before the build is visible.
 *
 * Usage:
 *   node tools/force-update.mjs                         # check, change nothing
 *   SUPABASE_TOKEN=sbp_xxx node tools/force-update.mjs --apply
 *
 * Exit codes: 0 done or nothing to do, 2 store version could not be read
 * (the page changed: nothing is touched), 3 build not live yet, 4 no token.
 * The token is the same personal access token as `publish-levels.mjs`, read
 * from the environment or from `SUPABASE_TOKEN=...` in the git-ignored `.env`.
 */

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROJECT = 'vwriqaufkrihmxrvykec';
const SUPABASE = `https://${PROJECT}.supabase.co`;
const APPLY = process.argv.includes('--apply');

// A timer has no shell profile: SUPABASE_TOKEN may sit in the git-ignored .env.
let TOKEN = process.env.SUPABASE_TOKEN;
const envFile = join(ROOT, '.env');
if (!TOKEN && existsSync(envFile)) {
  TOKEN = readFileSync(envFile, 'utf8').match(/^\s*SUPABASE_TOKEN\s*=\s*["']?([^"'\s]+)/m)?.[1];
}

const gradle = readFileSync(join(ROOT, 'mobile/android/app/build.gradle'), 'utf8');
const appId = gradle.match(/applicationId\s+"([^"]+)"/)[1];
const versionCode = Number(gradle.match(/versionCode\s+(\d+)/)[1]);
const versionName = gradle.match(/versionName\s+"([^"]+)"/)[1];

// The anon key is public (it ships in the app); app_config is readable by it.
const clientSrc = readFileSync(join(ROOT, 'prototype/src/data/supabaseClient.js'), 'utf8');
const anonKey = clientSrc.match(/eyJ[\w.-]+/)[0];

/** "1.14" > "1.9": compare each number, not the text. */
function atLeast(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0;
  }
  return true;
}

async function storeVersion() {
  const res = await fetch(`https://play.google.com/store/apps/details?id=${appId}&hl=en&gl=FR`, {
    headers: { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36' },
  });
  if (!res.ok) return null;
  // The page embeds the current version alone in a nested array: [[["1.13"]]
  const m = (await res.text()).match(/\[\[\["(\d+\.\d+(?:\.\d+)?)"\]\]/);
  return m ? m[1] : null;
}

async function currentMin() {
  const res = await fetch(`${SUPABASE}/rest/v1/app_config?select=value&key=eq.min_version_code`, {
    headers: { apikey: anonKey, authorization: `Bearer ${anonKey}` },
  });
  const rows = await res.json();
  return Number(rows?.[0]?.value) || 0;
}

const log = (s) => console.log(`${new Date().toISOString()}  ${s}`);

const live = await storeVersion();
if (!live) { log('Play Store version unreadable (page changed?): nothing touched'); process.exit(2); }
const min = await currentMin();
log(`store ${live}, build ${versionName} (code ${versionCode}), min_version_code ${min}`);

if (min >= versionCode) { log('already forced: nothing to do'); process.exit(0); }
if (!atLeast(live, versionName)) { log(`${versionName} is not live yet`); process.exit(3); }

const sql = `update public.app_config set value = '${versionCode}' where key = 'min_version_code';`;
if (!APPLY) { log(`would run: ${sql}`); process.exit(0); }
if (!TOKEN) { log('SUPABASE_TOKEN missing: cannot apply'); process.exit(4); }

const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT}/database/query`, {
  method: 'POST',
  headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
  body: JSON.stringify({ query: sql }),
});
if (!res.ok) { log(`Supabase refused (${res.status}): ${await res.text()}`); process.exit(1); }
log(`min_version_code raised to ${versionCode}: players below ${versionName} must update`);
