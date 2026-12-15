# AGENTS.md — Project map

Purpose of this file: know what to modify without reading the whole codebase. It answers: "I want to change X, where do I go?" Read it first, then open the relevant files.

Quiet Puzzle is a mobile puzzle game where blocks leave the grid through color-coded doors. This is a no-build web prototype using plain HTML, CSS, and native ES modules.

```
prototype/          source files — this is the working area
prototype/levels/   JSON level database — what the game actually reads
prototype/images/   map decorations, one branch per world
prototype/docs/     docs: level creation, map decoration
prototype/vendor/   third-party JS, pre-bundled — see "Vendored dependencies" below
site/               published site (GitHub Pages): landing page → Google Play, privacy.html, delete-account.html. The game is NOT online — never publish prototype/ there
mobile/             Capacitor Android wrapper — see "Android app" below
media/              README screenshots and animations, Play Store screenshots per language (`prototype/tools/captures.mjs`), Play Store promo video per language `store/<lang>/trailer.mp4` (`prototype/tools/trailer.mjs` — clips list `CLIPS`; needs ffmpeg, `FFMPEG=` if not on PATH)
```

---

## Documentation localization and naming cleanup

We normalized the user-facing documentation to English and recorded the canonical names. Main updates:

| Original | Canonical / current | Notes |
|---|---|---|
| `Document_Technique_Developpeurs.md` | `Technical_Document_Developers.md` | French document was renamed to the English canonical name |
| `AGENTS.md` | `AGENTS.md` | Project map retained as the local working reference; English summary also maintained in `PROJECT_AGENTS.md` |
| `calibrer()` | `recalibrate()` | Example of naming normalization used in documentation |
| `resoudre()` | `solve()` | Example of naming normalization used in documentation |
| `accepteCouleur()` | `acceptColor()` | Example of naming normalization used in documentation |

The runtime code already used mostly English identifiers, so the functional rename work was limited to documentation and naming consistency. No broad runtime refactor was necessary because the core game files were already in English.

---

## I want... → I modify...

### Levels and difficulty

The generator lives in `generator/` at the repository root. It is node-only: no
module served to the browser imports it. Its search engine (`core/rush/`) lives
in the game instead, because the bulb uses it. The game reads the level database —
Supabase first, `prototype/levels/` as a seed.

| Need | File | Reference |
|---|---|---|
| Add / adjust a world | `generator/realms.js` | `PLAN` — one line per world: features, board, colours, `parks` ramp |
| Add a mechanic to the world vocabulary | `generator/realms.js` | `FEATURES` — name in 5 languages + what it adds to the profile (`profileOf()`) |
| Change what makes a level hard | `generator/rush/build.js` | `buildLevel()` — climbs on the fewest parks; `evaluate()` scores parks and `stuckPhases` |
| Minimum parks of a board | `prototype/src/core/rush/solve.js` | `solveParks()` — 0-1 BFS; exits taken greedily by `normalize()` except capacity choices |
| The bulb (hint) | `prototype/src/core/rush/live.js` | `askHint()` — exact search from the board in play, in a worker; never a guess, says when the board is lost; `LIVE_BUDGET` |
| Game rules as the generator sees them | `prototype/src/core/rush/engine.js` | mirrors `board.js` rule by rule — change one, change both |
| Adjust star thresholds | `src/core/stars.js` | `starThresholds()` / `MARGIN_3_STAR` / `MARGIN_2_STAR` — the only place |
| Change limit formulas (moves, time) | `generator/curve.js` | `limitsFor()` — time is paid per park and per trap, up to 10 min; `moveLimit` is the 1★ line, never a defeat |
| Traps (joker exits that strand a block) | `generator/rush/build.js`, `core/rush/solve.js` | `capacityVariants()` re-routes a joker; `countTraps()` + `capacityDead()` prove the dead end; `traps: true` in `PLAN` |
| Recalibrate thresholds against real scores | `src/data/levelStore.js` | `starThresholds(ref)` and the saved `level.starDrags` table |
| Order a world's levels (sawtooth, hard / super hard labels) | `prototype/src/core/sawtooth.js` | `realmShape()` — shared by `generator/index.js` (targets) and `levelStore.tierOf()` (map flames, brief label); change it and the realm must be rebuilt |
| Daily challenge grids | `tools/build-daily.mjs` | writes `levels/daily.json`, one grid per date; loaded by `api.getDailyPuzzle()` |
| Regenerate levels | `tools/build-levels.mjs` | `--realm <id>` for one world — run worlds in parallel, then `--index-only` |
| Publish to Supabase | `tools/publish-levels.mjs` | needs `SUPABASE_TOKEN`; `--dry-run` prints the SQL |
| See the whole difficulty curve | `generator/difficulty-map.mjs` | renders all levels as one page |
| Add a world (full procedure) | `generator/README.md` | the files that must agree, and the ceiling |
| Sliding blocks | `board.js` `slideTarget()` | the engine, `solver.js` and `core/rush/engine.js` must agree |
| Draw a world's branch image | `prototype/docs/decor-de-la-carte.md` | one row in `mondes.py`, `~/diff-env/bin/python tools/gen_diffusers.py`, one CSS rule |
| Add a block type | 4 files — see the New block section |

> **Regenerating a published world changes its grids**, hence its star
> thresholds, hence every record set against them. The 2026-09 rebuild was done
> in beta, with player progress reset.

> Changing `realms.js` has no effect until `node tools/build-levels.mjs` runs, and no effect on players until `node tools/publish-levels.mjs` has pushed the result to Supabase. The game reads the database, not the generator. Routine UI, docs, naming, or gameplay-rule edits do not require regenerating the level set.

### Game rules

| Need | File | Reference |
|---|---|---|
| Movement, exits, door capacity | `src/core/board.js` | `step()`, `_gateFor()`, `canMove()` |
| What a block is allowed to do | `src/core/board.js` | `conditionMet()`, `canMove()`, `step()` |
| Block types, shapes, colors | `src/core/block.js` | `KIND`, `SHAPES`, `COLORS`, `capacityCost()` |
| Stars, win, loss | `src/core/board.js` | `stars()`, `_settle()` |
| Verify if a grid is solvable | `src/core/solver.js` | `solve()` |
| Is the board in play still winnable? What is the next move? | `src/core/rush/live.js` | `askHint()`, `stillSolvable()` |

### UI

| Need | File |
|---|---|
| Board rendering, animations, block marks | `src/render/boardView.js` |
| One-way arrow hidden under a block (breathing chevron) | `BoardView.refreshOneWay()`, `.one-way-glow` and `@keyframes oneway-breathe` in `styles/main.css` |
| The hint's ghost (the move shown on the board) | `src/render/boardView.js` — `ghost()`, `clearGhost()`; `.block.ghost` in `styles/main.css` |
| Block material (rounded edges, reflection, shadow, relief) | `styles/main.css` — all styling is on `.block`: `--bevel`, `--reflection`, and shadow `filter`; silhouette relief is on `.block-cell::after` |
| Touch dragging | `src/input/input.js` |
| Result screen (win / loss) | `src/ui/resultScreen.js` — shards come out from behind the card into the purse in its middle, "Double" beside it: `flyShards()`, `.result-gain`; the next novelty is only announced from `NOVELTY_WINDOW` (6) levels away |
| Level map (10-level horizon, dusk, flames, glowing summit) | `src/ui/mapScreen.js` — `LOOKAHEAD`; styles `.map-dusk`, `.map-node.hard::before`, `@keyframes boss-halo` |
| Map replay of the levels won since the map was last shown (stars, one glowing line through the whole run, lit a few seconds then faded out, unlocks with a climbing chime) | `src/ui/mapScreen.js` — `playRun()`, `glowLine()`, `MAX_RUN`, `TRAIL_HOLD_MS`; the run is `mapRun` in `main.js`, consumed by `showMap()` |
| Map decoration (scrolling branches) | `styles/main.css` — `.realm::before` and 100 `nth-child` rules; images live in `images/branches/`, 01–50 drawn with `tools/gen_30.py` (Automatic1111, the old Mac), 51–100 with `tools/gen_diffusers.py` (GPU box, `~/diff-env`), insects from 51 on (`tools/insectes.py`, `INSECTES` in `mondes.py`). The branches and `mondes.py` exist for 100 worlds, `REALMS` for 50 |
| World name | `generator/realms.js` — `name` field in `REALMS`; rerun `build-levels.mjs --index-only` (fast, catalogue only) then `publish-levels.mjs` |
| HUD during play (time, blocks, stars) | `src/ui/gameplayUI.js` — a tap on the stars opens `starInfo()` |
| "What is this?" card (tap a block, a numbered gate, the HUD stars) | `src/ui/blockInfo.js` (`describe()`, `describeGate()`, `oneWayUnder()`); `openInfoCard()` in `main.js`; gate taps reach `BoardView.onGateTap` (`.gate-info`) |
| Colors, palettes, night mode | `src/ui/theme.js` — realm hue/palette; `.night` block in `styles/main.css` for the dark tokens |
| Menu colour at cold start, first-launch loading veil | inline script in `index.html` `<head>` reads the skin `theme.apply(…, { remember: true })` kept in localStorage; no skin → `html.booting` + `.boot-veil`, lifted by `theme.endBoot()`. Native splash, WebView background and veil share one neutral pastel `#f1ecf0`: `mobile/assets-src/splash.svg`, `mobile/capacitor.config.json`, `windowSplashScreenBackground` in `styles.xml`, `.boot-veil` |
| Realm-complete celebration (confetti, next-realm preview) | `src/ui/realmComplete.js`, `src/render/confetti.js` |
| Level editor | `src/ui/editor.js` |
| Music (which track plays) | `src/audio/manifest.js` — `MUSIC`; volume `MUSIC_VOLUME` in `src/audio/audioManager.js` |
| Make or change the music | `tools/music_organic.py` — composed in code (seeded), played by REAL instruments (FreePats CC0 soundfonts: piano, harp, hang, kalimba, water glasses) through FluidSynth (`brew install fluidsynth`). The soundfonts live in a local `soundfonts` folder next to the script — gitignored, so absent from clones and CI (~150 MB; re-download from freepats.zenvoid.org, file names in the script's `SF2`). Never add room noise before normalising: it came out as loud hiss. `python3 tools/music_organic.py sons` re-renders the six kalimba exit chimes (`ECHELLE_SORTIE`). The old numpy-synth `tools/music.py` only keeps « Verrière » |
| All visible text | `src/ui/i18n.js` (5 languages) + `data-i18n` in `index.html` |
| Navigation and wiring across screens | `src/main.js` |
| Styles | `styles/main.css` |

### Economy and monetization

| Need | File | Reference |
|---|---|---|
| Prices, ad rewards | `src/monetization/currency.js` | `PRICES`, `AD_REWARD` — no in-app purchases: shards come from play and from the shop's rewarded video (+25, 5 a day) |
| Hint (bulb) price | `src/monetization/currency.js` | `HINT_LADDER` (50, 100, 150, 200, then 200), counted per UTC day — `hintPrice()`, `buyHint()`; `hintBuysDay`/`hintBuysCount` in the save |
| Rewards per level | `src/data/api.js` | `COINS_PER_STAR`, `coinsFor()` |
| When an ad appears | `src/monetization/brokerPolicy.js` | `RULES` |
| Simulated ad playback | `src/monetization/brokerManager.js` | `PLACEMENT`, `AdBroker` |
| Defeat / continue screen | `src/monetization/failOffer.js` | `offer()`, `BONUS` |
| Lives (hearts): max, refill time, costs | `src/meta/lives.js` | `MAX_LIVES`, `REGEN_MS`, `COST`; price `PRICES.LIFE` in `currency.js`; pill + hearts card in `src/ui/livesUI.js` (`GRANT_WITHOUT_AD` while ads don't fill); charged in `main.js` via `usesLives()` |
| Shop | `src/main.js` | `updateShop()` |

### Retention

| Need | File |
|---|---|
| Daily streaks, tiers, badges | `src/meta/daily.js` — `STREAK_TIERS` |
| Level-streak reward (consecutive wins) | `src/data/api.js` — `completeLevel()`; shown on `src/ui/resultScreen.js` |
| Daily puzzle, score, leaderboard | `src/meta/dailyPuzzle.js`; `api.getDailyPuzzle()`: the community grid on its days (RPC `daily_community_level`), else the official one (`levels/daily.json`), else this device's queue |
| Community grids (editor → daily puzzle) | `api.submitDailyPuzzle()` → RPC `submit_community_level`: approved on arrival from `MIN_MOVES` (6, `editor.js`) — migration `20261110130000`; rotation and creator name in `20261110120000_community_daily.sql`; take one out from the admin panel |
| Editor's Check (is the grid solvable, in how many moves) | `checkGrid()` / `gridVerdict()` in `src/core/rush/live.js`, run in `hintWorker.js`; `EDITOR_BUDGET`; editor grids capped at 8 × 8 (64-cell engine) |
| Admin panel (in the app) | `src/ui/adminPanel.js` (Community / Daily puzzle / Suspicious tabs), data in `src/data/admin.js`, styles `.admin-*` at the end of `main.css` |
| Daily quests (3 a day + chest) | `src/meta/quests.js` — `POOL`, `DAILY`, `CHEST`; UI in `main.js` (`renderQuests`) |
| Flower (a petal per NEW level won, surprise gift at 5) | `src/meta/bloom.js` — `PETALS`, `GIFTS`; played on `src/ui/resultScreen.js` (`fillBloom`, `settleBloom`); opened, it waits for a tap (`collectBloom`: the gift comes out — shards into the purse, `givePresent` for a hint/hammer — then the petals fold back); while it grows a tap explains it (`explainBloom` in `main.js`). The gift is in the save from the win, tapped or not; `bloom` in the save |
| Home "Play" goes straight to the current level's brief (map one tap back) | `src/main.js` — `btn-play` handler, `paintPlayLevel()` |
| Win-streak bonus boosters | `src/meta/streakBonus.js` — `TIERS`; spent via `useFreebie()` in `main.js`. The streak still resets when the app reopens (user decision) |
| Players' leaderboard (signed-in accounts) | `src/meta/leaderboard.js` → RPC `public.leaderboard(p_limit, p_by)` — by stars or by level reached (migration `20261110140000_leaderboard_by_level.sql`); tabs `#board-order`, `showPlayersBoard()` in `main.js` |
| Editor drafts | `src/meta/myLevels.js` |
| Bug reporting | `src/meta/feedback.js` |
| Event names and parameters | `src/data/analytics.js` — `EVENTS` |

### Data

| Need | File |
|---|---|
| Read a level or the level catalog | `src/data/levelStore.js` — public interface, catalogue readable synchronously after `open()` |
| Change WHERE levels come from (cache, Supabase, seed) | `src/data/levelSource.js` |
| Level tables, catalogue view, RLS | `supabase/migrations/` — `level_catalog` view, `levels`, `level_groups` |
| Local save state | `src/data/save.js` — `EMPTY()` lists all fields |
| API facade | `src/data/api.js` |

### Android app

`prototype/` is wrapped, unmodified, into a Capacitor Android project under
`mobile/` — same source, and since the web version was taken offline, the only way to play. Native
behavior (back button, haptics, fullscreen, orientation, real AdMob ads,
native Google Sign-In) all live in `prototype/src/`, gated by
`isNative()` (`src/native/capacitor.js`) so the web build never runs them.

| Need | File | Reference |
|---|---|---|
| Rebuild the app's web content and push it into the native project | `tools/build-mobile-www.mjs` then `mobile/` → `npx cap sync android` | full level set embedded |
| Android hardware back button, pause/resume | `src/native/lifecycle.js` | `registerBackHandler()` — resolves per current screen, see the call site in `main.js` |
| Vibration | `src/audio/haptics.js` | mirrors `audioManager.js`'s call sites; toggle is `vibration` in `save.js` |
| Edge to edge, immersive, orientation lock | `mobile/android/app/src/main/java/.../MainActivity.java` | `EdgeToEdge.enable()` (Android 15+ edge to edge, Play Console asks for it) — AFTER `super.onCreate`, never before: before, the window is built under the splash theme and keeps a title bar over the page (1.10 shipped with it); system bars hidden; portrait locked IN CODE on phones only (smallest width < 600dp) — never `screenOrientation` in the manifest, the Play Console flags it for large screens |
| Safe-area insets in the page | Capacitor 8's built-in `SystemBars` (`capacitor.config.json` → `SystemBars`) | feeds `env(safe-area-inset-*)` (needs `viewport-fit=cover`, in `index.html`) and `--safe-area-inset-*`. Do NOT add `@capacitor/status-bar` back: it calls `setStatusBarColor`, deprecated in Android 15 and flagged by the Play Console |
| Tablets, landscape, foldables | `styles/main.css` — `@media (min-aspect-ratio: 3/4)` after `.native-app .device` | a portrait screen fills the display; anything wider gets the web's 9:16 column |
| Real rewarded/interstitial ads | `src/monetization/admob.js`, `src/monetization/admobConfig.js` | swapped in by `brokerManager.js` when `isNative()`; `admobConfig.js` holds the REAL ad unit IDs — no ads are served until the app is live on the Play Store (see the checklist below) |
| Play Store rating prompt | `src/native/review.js` — `afterWin()`, called from `main.js` after a win | Google's own in-app review card, from level 5 on, after a first 3-star win or a realm's last level, at most every 45 days (`reviewAskedAt` in `save.js`); never behind a button or a "Do you like it?" question — Google's policy forbids both, and its quota may show nothing |
| New version on the Play Store, minimum version | `src/native/update.js` — `checkForUpdate()`, at game start and on resume (every 6 h at most) | Google's In-App Updates (`@capawesome/capacitor-app-update`): a note at the foot of the menu, flexible download, then "Restart"; "×" hides it until the next build. `app_config.min_version_code` (migration `20261123120000_app_config.sql`, **apply it in the SQL editor**) above the installed versionCode → `#overlay-update`, no way past it. Only installs from the Play Store see updates; 1.11 and older have none of this |
| Reminders (local notifications) | `src/native/reminders.js` — `plan()` on pause, `cancel()` on resume and at start, `afterWin()` asks Android's permission once from level 3 | lives refilled (same day, 9:00–21:00), then ONE for tomorrow: streak about to break (≥ 3 days, 19:00) else the daily puzzle (18:00); never repeated if ignored. Switch "Reminders" in the user panel (`notifications` in `save.js`, native only). Icon `res/drawable/ic_stat_notify.xml` |
| Account deletion (Google Play requirement) | `btn-delete-account` in `main.js` → RPC `delete_my_account` (migration `20261123130000_delete_my_account.sql`, **apply it in the SQL editor**) | deletes `auth.users` and everything cascading; then the device's save, and a reload onto the login screen. Web route: `site/delete-account.html` (by email, plus the in-game steps) |
| Ad consent (UMP/GDPR) | `src/monetization/admob.js` — `ensureInitialized()`, `manageConsent()` | reachable from Settings → Ads → "Manage ad consent" (hidden on web) |
| Native Google Sign-In | `src/ui/loginScreen.js` — `signInGoogleNative()` | needs `serverClientId` (the Google Cloud **Web** OAuth client) set in `mobile/capacitor.config.json`, plus an **Android** OAuth client (package name + release/debug SHA-1) — the web build keeps the old `signInWithOAuth` redirect flow |
| App icon / splash / Play Store icon and feature graphic | `mobile/assets-src/logo.py` — the logo (board + sakura branch) is drawn in code; `python3 mobile/assets-src/logo.py` writes the SVGs beside it and rasterizes them with headless Chrome into `mobile/assets/*.png` and `media/store/icon-512.png`, `feature-1024x500.png` (rsvg-convert would drop the shadows and blur) → then `npx @capacitor/assets generate --android` in `mobile/` | edit `logo.py`, never the generated SVGs |
| Signing / release `.aab` | `mobile/android/app/build.gradle`, a **local, gitignored** `keystore.properties` | the keystore itself is never committed — losing it means losing the ability to update the app on the Play Store; a lost upload key can be replaced, see below |

### Play Store upload key — creating or replacing it

Play App Signing keeps the real app-signing key at Google; ours is only the
**upload key**, and Google replaces it on request. Lost on 2026-11-03 (no
`.jks` on the machine any more), replaced this way:

1. `tools/new-upload-key.sh` (from the repository root) — asks for a password
   (6+ characters), then writes `mobile/android/app/upload-keystore.jks`
   (alias `upload`, PKCS12, same password for store and key),
   `mobile/android/app/keystore.properties` and `upload_certificate.pem` at the
   root — all three gitignored — and prints the key's SHA-1. It refuses to run
   over an existing keystore.
2. **Back up** the `.jks` and `keystore.properties` outside this computer
   (password manager, USB stick). Losing them again means doing all this again.
3. Play Console → the app → *Test and release* → *Setup* → *App signing* →
   *Request upload key reset*, reason "lost", upload `upload_certificate.pem`.
   Google takes one to two days; until the new key is active a bundle signed
   with it is rejected.
4. Then build: `node tools/build-mobile-www.mjs`, `npx cap sync android` in
   `mobile/`, `./gradlew bundleRelease` in `mobile/android/` →
   `app/build/outputs/bundle/release/app-release.aab`. Gradle needs Java 21 (`JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64`: the system's Java 25 fails with "Unsupported class file major version 69") and the SDK:
   `mobile/android/local.properties` (gitignored) with
   `sdk.dir=/home/romuald/Android/Sdk`, or `ANDROID_HOME` — without it the
   build stops on "SDK location not found". Check the signature with
   `keytool -printcert -jarfile <the .aab>`: its SHA-1 must be the upload key's.

Google Sign-In does not change for installs from the Play Store: the Android
OAuth client is matched on the APP-SIGNING key's SHA-1, which is Google's and
did not move. Only an APK installed directly (adb, sideload) is signed with the
upload key — add the SHA-1 the script printed to the Android OAuth client in
Google Cloud Console if that build must sign in.

### Before the first Play Store release — ads checklist

AdMob serves nothing until the app is published and linked; until then the
lives' ad button grants the heart anyway. When the app goes live:

- [ ] **AdMob**: link the app to its Play Store listing (Apps → Quiet Puzzle → App settings).
- [ ] **Consent**: publish the GDPR message (Privacy & messaging) — without it nothing is served in Europe, and `ensureInitialized()` in `admob.js` never gets to `AdMob.initialize()` if the consent request errors.
- [ ] **`app-ads.txt`**: host it at the root of the developer website shown on the Play Store listing.
- [ ] **Test device**: register your own phone in AdMob — clicking your own real ads can get the account suspended.
- [x] **Code**: set `GRANT_WITHOUT_AD` to `false` in `prototype/src/ui/livesUI.js`, so a heart is earned by the ad again.

### Vendored dependencies

`prototype/vendor/*.esm.js` are third-party packages pre-bundled into single
browser-ready ES modules with esbuild (`prototype/tools/vendor-supabase.mjs`,
`prototype/tools/vendor-native.mjs`), instead of importing them from a CDN or
leaving them as bare `node_modules` specifiers — neither works with this
project's no-build, plain-`<script type=module>` setup, and a CDN import
inside the packaged Android app reads to Play Store review as fetching
executable code at runtime. Regenerate a vendor file after bumping the
corresponding version in `package.json` (`prototype/` for Supabase,
`mobile/` for the Capacitor plugins) by rerunning the matching script.

### Commands

```bash
cd prototype
python3 -m http.server 8123
node tools/build-levels.mjs          # --realm <id> for one world, --index-only for a naming-only change
node tools/test.mjs
node tools/balance.mjs
node tools/check.mjs
python3 tools/music_organic.py        # re-render the music (needs fluidsynth + tools/soundfonts/)
node tools/bundle.mjs
node tools/vendor-supabase.mjs       # regenerate vendor/supabase-js.esm.js
node tools/vendor-native.mjs         # regenerate vendor/capacitor-*.esm.js (needs mobile/node_modules)

cd ..
SUPABASE_TOKEN=sbp_xxx node tools/publish-levels.mjs   # --realm <id>, --dry-run
node tools/build-mobile-www.mjs                        # refresh mobile/www from prototype/

cd mobile
npx cap sync android
cd android && ./gradlew assembleDebug      # or bundleRelease, once signing is configured
```

---

## Changelog

Newest first. Short enough to skim, detailed enough to know whether a bug you just hit is new or already-known.

### 2026-11-10 (afternoon)

- **The editor's Check was wrong about any grid needing a block moved aside.** It called `solve()` with no park allowed, so a block that had to be shifted out of another's way first read as "no solution". It now runs the exact search the generator uses (`solveParks`, fewest parks, 30 000 states; best-first `findSolution` past that), in the bulb's worker: `checkGrid()` in `core/rush/live.js`. It also gives the true move count (`gesturesOf()`: consecutive steps of one block are one move) — level 1 → 10, level 50 → 21, as the reference. Editor grids are capped at 8 × 8 (the engine's 64 cells); an older bigger draft falls back on `solve()` with 3 parks. Tests "Vérification de l'éditeur". A large impossible grid can still come back "too vast to decide" — proving impossibility means exhausting every position.
- **Community grids go live without moderation from 6 moves** (user decision: the game must live without the admin). The editor refuses to submit under `MIN_MOVES`; migration `20261110130000_community_autoapprove.sql` (**apply it in the SQL editor**) approves on arrival when `minDrags ≥ 6` and backfills pending ones. The server trusts the client's count, as it trusts the star grade. Stars and move limit of a submitted grid now come from its real move count (`starThresholds`).
- **Admin panel rebuilt** — it had no CSS at all. Full-screen sheet on a phone, stat tiles, segmented tabs; the Community tab lists every grid (filters: all / in rotation / featured / pending / removed) with a thumbnail, creator, size, moves, status chip, and Remove / Approve / Schedule; the calendar names community grids and marks today. Data: `admin.communityLevels()`.
- **Leaderboard by level**: Stars / Level tabs; migration `20261110140000_leaderboard_by_level.sql` (**apply it**) adds `p_by` to `public.leaderboard` (the one-argument version is dropped so old clients still resolve). Before it is applied, the Level tab re-sorts the stars' top 50.
- **Boosters card**: the stopwatch line is gone (the time booster was removed on 2026-10-27), and the dead `toast.time` key with it.

### 2026-11-10

- **Past the clock, a win is worth 0★** (user decision; it kept 2★). `Board.stars()`; HUD, toast `toast.timeup`, result `result.goal.time` follow. Server: `complete_level` takes `least(grade, p_stars)`, so a 0★ goes through as is — and never lowers a better grade already stored (`greatest`). Test "Le chrono ne fait pas perdre".
- **The bulb's price climbs: 50, 100, 150, 200, then 200**, hint after hint bought with shards the same UTC day (`HINT_LADDER`). Per day rather than per level: per level, one hint a level would cost 50 each time — less than the old flat 100, the opposite of the aim; per day the climb carries across levels and the first hint of the morning stays cheap. Free and ad-paid hints do not count. Tests in "Coin shop".
- **Tapping a numbered gate explains its number**: capacity left ("only N blocks can still pass", full) and the countdown of a shuttered gate ("opens after N exits — M to go"). `.gate-info` gates take the pointer on the game board only (`#board`), with a hit area overflowing outwards; the block layer stays in front inwards, so edge blocks keep their touches. `input.js` ignores a press that starts on one.
- **Tapping the HUD's stars** shows the moves for 3★, 2★, 1★ (`starDrags`, `moveLimit`), the clock, and the moves played so far. The clock stops while the card is open, like the block card (`openInfoCard()` in `main.js`, shared by the three cards).
- **A block standing on a one-way cell explains it on a tap** — the arrow is hidden under the block. Plain blocks used to show nothing; special ones get the rule appended (`blockInfo.oneWayUnder()`).
- **The hidden arrow shows through the block**: a white see-through chevron above it that breathes, nothing more (user's pick after five mock-ups — a flat chevron read as a rail block's arrows, a badge was not pretty, light stripes and a passing spark rejected). `BoardView.glowLayer` (`.one-way-glow`, above the blocks), toggled by `refreshOneWay()` after every `apply()`, `resync()` and hammer blow; never on a sealed block. Reduced motion: a still chevron.
- **Community grids in the daily puzzle.** The schema was there from the start (`community_levels`, moderation, `daily_puzzles`), but the editor's "Submit" only ever filled a queue on the author's own device. Migration `20261110120000_community_daily.sql` (applied in the SQL editor on 2026-11-10): `submit_community_level` (5 a day per player, straight to `submitted`) and `daily_community_level` — one day in two (odd days since 2026-01-01, UTC) the oldest approved grid never featured, written into `daily_puzzles` by the first call so everyone gets the same; the official grid otherwise. An admin's `select_daily_puzzle` row wins over the rotation. **Nothing is shown before a moderator approves** (admin panel). The button and a toast name the creator (Google first name, else the profile's pseudonym, as on the leaderboard). The client keeps the day's answer in localStorage (`quietpuzzle.communityDaily`): offline mid-day, the score still goes under the same id. Known gap: a player who asked before the day's first approval keeps the official grid that day.

### 2026-11-03

- **Upload key lost and replaced**: `tools/new-upload-key.sh`, procedure in "Play Store upload key" above.
- **The network coming back no longer throws the player out of a level.** When the SDK cannot refresh a session (typically right as the network returns after playing offline) it emits `SIGNED_OUT`, and `stopGameLoop()` sent the player to the menu and the login screen mid-level — it looked like the app reloading. Only a sign-out the player asked for (`signOutRequested`, `btn-logout`) acts now; an involuntary one waits for the next `showMenu()` (`deferredSignOut` in `main.js`).
- **Leaderboard and home screen count the same stars.** The home screen counts the device, the leaderboard `profiles.total_stars`. Three gaps: `complete_level` read `star_thresholds` (`[3★, 2★]`) backwards — 3★ up to the 2★ line, never 2★; it refused wins past `move_limit` (0★ wins on the device); and offline wins never reached the server. Migration `20261103120000_star_sync.sql`: `grade_drags()`, `complete_level` takes the client's grade `p_stars` (capped at what the drags are worth — only the device knows the clock), new `sync_progress()` that `syncFromCloud()` calls first (also on the `online` event) to push the local table up, then the server's per-level grade becomes the device's; repairs inflated rows and recounts every total. **Apply it in the SQL editor before shipping the client** — until then `sync_progress` and the 6-argument `complete_level` fail silently and the old behaviour stays.
- **The map's glowing run fades out** after `TRAIL_HOLD_MS` (3.2 s) instead of staying lit.
- **Shuttered gates (`opensAfter`, from level 301) count down again.** The number was drawn by `_drawGates()` once and `refreshGates()` only touched capacities: the gate stayed dim on "2". `BoardView._shutter()` now serves both, and `onDrag` refreshes the gates as soon as a block leaves.

### 2026-10-27

- **Leaving a level in progress costs the same as Restart** (user decision). The back arrow and the phone's back button were a free restart: leave, come back, fresh board. All three go through `giveUp()` in `main.js` — streak reset, and half a heart once a move has been played (no move, no charge, Restart included).
- **No daily gift on the very first launch** (`daily.openSession()` marks it claimed, `canClaim()` is false before any session): the gift rewards coming back. Offered from the next day.
- **Undo can be bought with shards**, like the hint, and falls back on an ad when the player is broke (`payBooster()`): `PRICES.HINT` 100, `UNDO` 100. The hammer stays rewarded-ad only.
- **The time booster is gone** (`btn-time`): with no defeat on the clock, +30 s bought nothing.
- **Level 45: the right yellow gate removed by hand** in `prototype/levels/monde-2.json` — two walls sealed it off, so it led nowhere. The reference solution never used it (replayed: still won in 21 drags). A rebuild of world 2 would bring it back. Not yet published to Supabase.

### 2026-10-05

- **The bulb never gives a wrong hint, and says when the board is lost** (user decision). Anchors and one-way cells make some gestures irreversible, and `board.hint()` reads the REFERENCE solution: off its path it could point at a block that still moves but no longer leads anywhere — and charge for it. The bulb now calls `askHint()` (`prototype/src/core/rush/live.js`): an exact search from the board as it stands (`findSolution()` in `core/rush/solve.js`, best-first on parks + 0.2 × blocks left), in a module worker (`hintWorker.js`), on the tap only — never after every gesture. Proven lost → toast `toast.nosolution`, free, and nothing else: the player restarts on their own. Solution found → its first gesture is the hint. Out of budget → `toast.nohint`, no guess. Untouched board → the reference hint, proven at build time. Gestures wait while it thinks (`busy`; the bulb fades, `aria-busy`).
  - **Why `rush/engine.js` and `rush/solve.js` moved into `prototype/src/core/rush/`**: the game is served from `prototype/` unbundled and cannot import `generator/`. The generator imports them from there, as it already did `board.js`.
  - **Budget `LIVE_BUDGET` = 15 000 states, sized for a 1 GB phone.** Measured: peak heap ≈ 30 MB (runs under a 48 MB cap), 34 ms median / 0.6 s worst on a Mac, so roughly 0.3 s / 5 s on a low-end phone — in the worker, the screen keeps drawing. 97 % of mid-game positions on the densest worlds get a hint (`solveParks` at the same budget: 56 %).
  - **The hint is shown as a ghost**, not a blinking outline: `BoardView.ghost(id, path, gate)` sends a see-through copy of the block, haloed in its own colour (`.block.ghost`, `--tile`), along the cell-by-cell route (`pathTo()` in `core/solver.js`) — out through the gate for an exit, resting on the spot for a park. Three passes; the first drag, an undo or a new board clears it (`clearGhost`). Reduced motion: it simply waits at the destination. `highlight()` and `.hinted` are gone.
  - **Try it without signing in**: `prototype/park-test.html?n=101` (local, gitignored) opens any level of the base with the real bulb and ghost.
  - **Getting stuck is rare in practice**: 4 800 random positions on the anchor (101–120) and one-way (281–300) worlds, anchors pushed early on purpose — not one dead end. They show up with capacity and traps.

- **No defeat any more: the clock only holds the third star** (user decision). `Board._settle()` never sets FAILED; the clock runs to 0 and stays there, `stars()` caps at 2 past it (`inTime()`, `dragStars()`). HUD: no red when low, the time fades at 0, a toast says it once. Brief shows "★★★ en N · m:ss". Consequences: the fail offer (rewarded "continue") and `lives.COST.FAIL` are dormant — hearts are now only spent on a restart (half) — and the win streak only breaks on restart or abandon. Lives deliberately left as they are ("on verra à l'usage"). Tests: "Le chrono ne fait pas perdre".
- **Rewards**: the flower (`meta/bloom.js`), the 3★ target / new best on the result screen, shards flying into the card's purse, "Play" straight to the current level, and the map replaying the whole run of levels won since it was last shown, with one glowing line that stays lit.
- **Cold start**: menu painted in the player's realm colour before the first frame (skin kept in localStorage), a neutral loading veil on first launch, the native splash and WebView background in the same pastel `#f1ecf0` (no more violet). Combo "×N" tag removed.

### 2026-09-30

- **Playtest round 2 (evening), not released yet** — Android is at versionCode 6 (1.5) in `build.gradle`, but the next release waits for more tester feedback:
  - **Daily puzzle ranked across all players**: table `daily_scores` + RPCs `submit_daily_score` / `daily_leaderboard` (migration `20260930190000`, applied via the SQL editor). The local ranking is only the offline fallback. First names, as on the main leaderboard (`20260930180000`, applied).
  - **Consecutive gestures on the same block are one move** (`Board.endGesture(hasMoved, id)`, `lastMovedId` in the snapshot); another block or a hammer blow in between and it counts again. Tests in `test.mjs`, "Compte des coups".
  - HUD shows Time · Moves · Stars (no blocks-left counter, no moves pill). Win screen: no note per star, third star same size, level scenery behind the card. Back from the daily puzzle → home.
  - Home: lives top-left, daily quests / daily puzzle as two small buttons that glow when something waits (no red dot), 26 falling petals, a tap around the buttons lets a few float down (`confetti.petalBurst`).
  - Google avatar: `referrerpolicy="no-referrer"` and an initial-letter badge when the photo fails.
- **1.12 crashed on ads and showed an empty win-card slot (pulled from rollout, fixed in 1.13).** Three causes, all invisible in the browser and in debug builds:
  - **Release minification stripped Capacitor's annotations**: `LocalNotifications.checkPermissions()` crashed natively (NullPointerException in `getPermissionStates`) — on every full-screen ad, since the game going to the background planned the reminders. Fixed by keep rules in `mobile/android/app/proguard-rules.pro` (`com.getcapacitor.**`, plugins, `*Annotation*`). Any plugin that reads permissions needs them.
  - **`removeBanner()` resolves before the view is gone**: a `showBanner()` right after only reloaded the old view, which the removal then destroyed. `removeBannerAndWait()` in `admob.js` waits for its "size 0" event.
  - **The plugin applies `margin` to the top AND the bottom**: a TOP_CENTER banner 616 dp down was squeezed to 0 px high. `showBanner(top)` takes the margin from the nearer edge (BOTTOM_CENTER for the result card).
  - Also: `LocalNotifications.schedule` defaults to `isExactNotification: true`, which opened Android's "Alarms & reminders" settings page; and planning on `pause` never finished (the page is frozen in the background) — reminders are planned while the game is open.
  - **Debugging on a device**: a `qa` build type (`initWith release`, `applicationIdSuffix ".qa"`, `debuggable true`, debug signing) installs beside the Play version and keeps minification; MIUI refuses `adb install` without a Mi account — push the APK to `/sdcard/Download` and install it from the file manager; `adb forward tcp:9555 localabstract:webview_devtools_remote_<pid>` then gives the page's DevTools. `dumpsys activity top` shows the AdView's real size.
- **Replay after a win showed a frozen, empty board (Android).** `startLevel()` hides the result screen, then awaits the interstitial; `admob.showInterstitial()` called `ensureInitialized()` outside its `try`, so a consent/initialize failure (app not live yet) rejected through `startLevel()` before the board was rebuilt. Now never rejects, loading capped at 5 s, and `adBeforeLevel()` catches anyway.
- **Daily ranking popping up after an ordinary level.** `dailyEntry` / `editorTrial` were only cleared by `finishLevel`: leaving the daily puzzle with the back arrow scored the next map level as the daily puzzle (and never saved it). Cleared in `showBrief()`.
- **Onboarding.** Boosters hidden before level 5 (`BOOSTERS_FROM`), one card explains them; monochrome line icons. Home screen trimmed (no level count, leaderboard moved to the ☰ panel, daily gift folded into the streak badge); menu counters painted from the save before any network.
- **Economy.** No in-app purchases (coin packs removed); daily puzzle pays a random bonus once a day (50 shards, a hammer or a hint — hammers/hints kept in stock, `hints`/`hammers` in the save); daily quests: always "finish 10 or 20 levels" + two drawn.
- **Life.** Win sequence on the result screen, slow-motion last block + finale, first-win unlock on the map, block lift/squash/suction, chained exits felt in a fuller spark burst (no "×N" number, user decision), petals on menu and brief, "next novelty" bar, streak flame. Shared helpers in `src/render/motion.js`.
- **Level editor rebuilt for phones** (`src/ui/editor.js`): four modes (Blocks / Gates / Arrows / Eraser), the grid drawn by the game's own `BoardView`, press-and-release placement with a ghost, every mechanic (two-colour, slider, key and its locks, colour seals, capacity / late / shared gates, one-way cells), full undo. Export, import and Clear removed.
- **Touches were read a quarter cell off.** `BoardView.cellFromPoint*` measured from the board's outer edge, wall (CSS border) included: now from the grid's corner (`_origin()`). And `layout()` redraws blocks when the cell size changes (they kept the old size).
- **Stale French selectors** in `main.css` (`.k-double`, `.gate-partagee`, `--c-bis`, `.lock-couleur`, `.cadenas`, `.poids-mark`, `.gate-fleche`, `.brief-nouveaute`…) matched nothing: two-colour blocks and shared gates showed one colour, colour seals no dot. Renamed to what the code writes.
- **Colour-blind option = textures** (stripes, dots, checks, zebra, leopard, grid) over blocks and gates, instead of small glyphs.
- **Clock kept, floored at 60 s** (`MIN_TIME_S` in `main.js`, `limitsFor()`); the map's levels already start at 100 s or more.

### 2026-09-27

- **Full story of the rebuild** — what was tried, what failed, timings, how to rebuild all 1000 overnight: `generator/README.md`, sections "History of the 2026-09 rebuild" and "Rebuilding all 1000".
- **Published 2026-09-28**: levels on Supabase, progress reset (old progress kept in schema `backup`, tables `*_20260928`, not exposed by the API — drop once the beta settles), web site pushed, Android 1.3 (versionCode 4) ready to sign.
- **Harder levels, validated by playtest.** Worlds 1–4 on 5×5, 5×6, 6×6, 6×7, then 7×7 up to level 200 (peaks at 12 parks), 8×8 beyond (peaks 15–18). The climb budget dropped to 8 000 states: hard boards are TIGHT and solve in a few thousand states, and the old generous budget spent its time on loose boards — the climb now reaches 13–22 parks where it stalled at 8–10. Solver 5× faster (precomputed bitmask moves, `engine.js`), identical results on 800 boards.
- **Ceiling: 30 parks.** No level may need more (`maxParks` in `buildLevel()`); the first 8×8 summit came out at 30 and playtest said: this far, no further.
- **Level 1000 is hand-picked**: a separate 24-park search (world 50's profile, seed 65352, `parks: [23, 23]`) replaced the generated 17-park summit. A rebuild of world 50 puts the generated one back.
- **Traps.** Worlds with capacity (from the 8th) add jokers, and capacities are chosen so the gate a joker reaches first is the WRONG one: taking it leaves a coloured block with no room. `countTraps()` counts only proven dead ends (`capacityDead()` proves most of them by counting).
- **Sawtooth worlds.** Random cycles of 3–6 levels per world, each ending on a labelled HARD level (pastel flame on the map), the last level SUPER HARD (a halo that flickers). Shared function `core/sawtooth.js`, so labels match what was built.
- **No move limit.** Moves never cause a defeat any more: past `moveLimit` a win is worth 0★. The briefing shows the 3★ target; the continue offer only adds time.
- **Map horizon.** The map shows 10 levels past the next one; everything past the next level — scenery included — sinks into dusk.
- **Retention.** Win-streak boosters (2 wins: hint, 4: +3 undos, 6: +hammer), daily quests with a chest, an official daily challenge per date, a leaderboard of signed-in players. The ten-tap unlock is gone ("Impossible de tricher 😉").

### 2026-09-26

- **New level generator — difficulty measured in PARKS.** The old generator (build.js, tiers.js and curve() in generator/, all removed) walked each block backwards out of its gate. Measured over its 1000 levels: with gate capacity set aside, a player picking free blocks at random won 100 % of them, and no reference solution contained a single non-exit gesture — the player was tidying, not thinking. The replacement (`generator/rush/`) fills a board, asks an exact solver for the fewest **parks** (gestures that move a block without taking it out) and climbs on that number, then replays every solution on the real `Board` and discards any disagreement. Playtesting put "hard but fair" at 6–11 parks spread across the level; the measured ceiling on a 7×7 board is about the same. **Worlds redesigned**: 0–16 introduce one mechanic each, 17–49 combine two or three known ones (`PLAN` in `generator/realms.js`; names, hues, palettes and map images unchanged). Time limits now pay per park (`limitsFor()`, up to 5 min).
- **Player progress reset for the new level set.** `PROGRESS_EPOCH` in `prototype/src/data/save.js`: a save from an older level set loses its level progress (cursor, stars, records) and keeps coins, purchases, streaks and settings. The server side (`user_progress`, `user_mode_progress`, `profiles.total_stars`) must be reset BEFORE clients sync, or `syncFromCloud()`'s max-wins merge hands the old cursor back.
- **One-way cells were never published.** `tools/publish-levels.mjs` sent only `gates`, `blocks` and `solution` in the `grid` column; the client spreads `grid` into the level, so every one-way world went online with no arrows. `oneWay` now travels in `grid`.

- **Cached level sets never refreshed.** The catalogue is served from IndexedDB without revalidation (`loadCatalog()` in `prototype/src/data/levelSource.js`), so a replaced level set would never reach a device that had the old one cached. Cache keys now carry `CACHE_GENERATION` — bump it with `PROGRESS_EPOCH`. Also new there: `?seed` in the URL reads `prototype/levels/` directly, to try a freshly built set locally before publishing.
- **Players were thrown back to the menu mid-level.** `startGameLoop()` showed the menu on every call after the first, and Supabase emits `SIGNED_IN` again on session refresh — repeatedly when the refresh fails (expired or clock-skewed JWT). A second call now does nothing; a real sign-in after a sign-out goes through `stopGameLoop()`, which resets `started`.

### 2026-09-24

- **Cold start with an open session never started the game.** `startGameLoop()` (`prototype/src/main.js`) is a hoisted function declaration, but the `let started` guard it reads was declared *after* the startup `try` that calls it. With a session already open — every returning player — the first call hit the temporal dead zone (`ReferenceError: Cannot access 'started' before initialization`), the `catch` called it again and threw uncaught, and the menu stayed on `index.html`'s static placeholders ("0 stars", "1 level"). Only fresh installs (no session → login screen → callback later) escaped it. The 2026-09-23 "cold-start robustness" `try/catch` did not cover it: the catch path hits the same error. Fix: `let started = false` moved above the `try`. **Pitfall:** anything `startGameLoop` reads must be declared before that `try`.

### 2026-09-23

- **Native Google sign-in fixed.** Root cause: the Android OAuth client in Google Cloud Console had the wrong SHA-1 — not the one that actually signs the AAB Play App Signing distributes (confirmed by pulling the installed APK off a test device and computing its real signing-cert SHA-1 directly; it didn't match what was registered). Corrected in Google Cloud Console. No code change.
- **Anonymous sign-in fixed.** `initSession()` (`prototype/src/data/auth.js`) — the function meant to call `signInAnonymously()` on first launch — was never actually invoked anywhere. Now called (fire-and-forget) when the player taps "Continue without an account" on the login screen (`prototype/src/ui/loginScreen.js`). Also required turning on "Allow anonymous sign-ins" in the Supabase dashboard (Authentication → Providers) — off by default, done.
- **Anonymous → Google account merge.** New `merge_anonymous_progress(p_anonymous_user_id)` Postgres RPC (`supabase/migrations/20260923150000_merge_anonymous_progress.sql`, permission fix in `20260923150100_...sql`) merges stars/coins/xp/unlocked-level from an anonymous account into the Google account replacing it, same max-wins rules as `syncFromCloud()`. Called from `loginScreen.js` right after a successful native Google sign-in, before the old anonymous id is lost. Note: there is currently no UI to link Google from an already-anonymous session without signing out first — the merge only fires on the direct anonymous→Google path from the login screen.
- **Cold-start robustness.** The session check at app startup (`prototype/src/main.js`) had no `try/catch`: a slow or failing network left the player staring at the menu's static HTML placeholders ("0 stars", "1 level") indefinitely, with no error and no retry — only an unrelated interaction (opening the account panel) happened to force a fresh render. Wrapped in the same best-effort pattern used everywhere else in the app. Also fixed the Google avatar never showing on the greeting pill (same root cause).
- **Directional-block feedback (new).** Dragging a RAIL/ANCHOR/one-way-locked block the wrong way now bumps it, plays a small synthesised "no" sound (`AudioManager.blocked()`, no new audio asset), and shows a red-pastel toast naming which rule blocked it (`toast.blocked.rail` / `.anchor` / `.oneway`, all 5 languages). Previously silent — `board.js`'s `step()` rejected the move but nothing surfaced why.
- **New-block introduction is more prominent.** The "New: <mechanic>" badge shown the first time a realm introduces a block kind (level-brief screen, and the realm-complete preview of what's next) now pops in and gently pulses/shimmers instead of sitting as plain text (`.brief-novelty` in `prototype/styles/main.css`). Respects `prefers-reduced-motion`.
- **Beta-tester easter egg.** Ten taps on the same level node on the map (locked or not) within ~700ms of each other unlocks that level — and everything before it, since progress is a single cursor (`unlockedLevel`) — and triggers a screen-wide eggplant emoji snowfall (`snow()` in `prototype/src/render/confetti.js`). Lives entirely in `prototype/src/ui/mapScreen.js`.
- **World names were stuck in English.** Not a code bug: Supabase's `level_groups.name` column held `{"en": "..."}` only for all 50 worlds — the translations added to `generator/realms.js` were never republished (`tools/publish-levels.mjs` needs a `SUPABASE_TOKEN` that wasn't available in this environment). Fixed by writing the correct `{fr,en,es,it,zh}` object straight to the 50 rows via SQL, generated from `generator/realms.js` rather than hand-typed. **Still worth doing properly with `tools/publish-levels.mjs` next time a token is available**, to catch any other field that might have drifted the same way.

## Project notes

- The project already relies mostly on English code names; documentation and naming were aligned to that standard.
- The main documentation source is `Technical_Document_Developers.md`.
- `PROJECT_AGENTS.md` is the English summary version of this project map.
- Only rebuild the generated level files with `node tools/build-levels.mjs` when changing the generator logic, `REALMS`, or the shipped database itself. Routine UI, docs, and naming-only changes should not trigger a full level rebuild — use `--index-only`.
- **Pitfall already hit:** `build-levels.mjs` used to write the catalogue's realm `name` as `R.name.en` — English only — while `difficulty` and `introduces` correctly carried the full `{ fr, en, es, it, zh }` object. A realm's name translated in `REALMS` therefore never reached the index, and the map/brief screens showed English regardless of the player's language even though `i18n.realmText()` and `levelStore.js` were already written to expect a full table. Fixed by writing `name: R.name` (the whole object) in both the per-realm file and the index — check this stays true if `build-levels.mjs` is ever rewritten.
