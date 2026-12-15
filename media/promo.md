# Promotion playbook — organic only

Written 2026-12-15. Everything here is free and runs on what the repository already produces. The store text and keywords are in [`store/aso.md`](store/aso.md).

## The loop

```
slideshows + vertical short  →  TikTok / Reels / Shorts  →  link in bio (tracked)  →  Play listing  →  install
        ↑                                                                                     │
        └──────────────── look at which post brought installs, make more of that ────────────┘
```

## 1. The tracked link

Use one link everywhere you can put one (TikTok bio, Instagram bio, YouTube description, Reddit posts), with the source named:

```
https://play.google.com/store/apps/details?id=com.romumrn.quietpuzzle&referrer=utm_source%3Dtiktok%26utm_medium%3Dslideshow
```

Change `utm_source` per place (`tiktok`, `instagram`, `youtube`, `reddit`). Play Console → *Statistics* / *Acquisition reports* then splits installs by `utm_source`. A post's link is not clickable on TikTok: the slides say "Google Play", the caption says "link in bio".

## 2. Slideshows (TikTok photo mode)

```bash
cd prototype && node tools/slideshow.mjs --langs fr,en      # → media/slideshows/index.html to review
```

12 posts per language: 6 `challenge` (a real level, its solution in three stages), 2 `progression` (level 1 → 1000), 2 `mechanics` (one world per slide), 2 `cozy` (the calm pitch).

For each post, on the phone (3–5 minutes):

1. Send the slides to the phone (USB, Drive…), in order.
2. TikTok → **+** → **Upload** → **Photo** → select `01…NN` in order.
3. Add a **sound** that is trending in the "satisfying / puzzle / cozy" corner — this is the one thing the files cannot carry, and photo posts lean on it. Keep the volume low, it is the sound's reach you borrow.
4. Paste `caption.txt` (hook + "link in bio" + hashtags).
5. Turn on **"Content disclosure → Your brand"** if TikTok offers it for a post that promotes your own app (it is promotion; TikTok marks it and it avoids the "undisclosed" trap).
6. Post, at the hour your audience is awake (evening, 18:00–21:00, is where "calm puzzle" belongs).

Rhythm: **one post a day for the first three weeks**, rotating formats, then keep the two formats that brought installs. Reply to every comment in the first hour. Do not post the same slides twice; do not buy views.

What to judge, after 20 posts: views per post, saves and shares (more telling than likes for a puzzle), installs by `utm_source=tiktok` in the Play Console. A post with views and no installs is a hook problem; with saves and no views, a distribution problem.

## 3. Vertical short

```bash
cd prototype && node tools/trailer.mjs --langs fr,en --vertical --clips sakura,forget-me-not   # needs ffmpeg
```

→ `media/store/<lang>/trailer-vertical.mp4`, ~35 s with the game's own music and chimes. Post it as a TikTok, a Reel and a Short (the same file, three uploads — each platform wants its own upload). Shorter performs better: `--clips sakura` alone is ~17 s.

## 4. Communities

None was verified from here: Reddit refuses automated reads and the pages I could reach are third-party summaries, so **read each subreddit's sidebar (and its pinned self-promotion thread) before posting**, and message the moderators first where the rules are silent. What the summaries say, as of September 2026:

| Where | What is reported | How to approach |
|---|---|---|
| r/playmygame | The place built for this: first-person post, platform and "free" stated, a playable link, a precise ask (feedback, bugs), about a month between your posts | A post as the developer: "I made a calm sliding-block puzzle (Android, free) — I'd like your take on the difficulty curve". Link the Play page. |
| r/IndieGaming, r/indiegames | Self-promotion tolerated but framed: a gameplay clip is expected, posts every two weeks at most, and "feedback" posts that are really promotion were banned in 2024 | The vertical short, no pitch in the title. |
| r/AndroidGaming, r/cozygamers | Promotion only with moderator permission or in a designated thread | Message the mods with a link and ask where it fits. |
| r/IndieDev | Links only when they serve a purpose (post-mortem, data, feedback) | A real devlog: "the solver proves every one of my 1000 levels solvable" is a post on its own. |

Rules that hold everywhere: be a member before you promote, answer comments, never post to several subreddits the same day with the same text, never ask for upvotes or installs. The interesting angle for these audiences is the work, not the game: a solver-verified 1000-level generator, an editor whose grids become the daily puzzle.

## 5. Automating the posting (not done)

Posting through TikTok's API is possible but gated: an unaudited app (what you get by registering your own at developers.tiktok.com) can only publish **private** posts (`SELF_ONLY`) and 5 users a day; its "draft" mode puts the post in your TikTok inbox to finish by hand. Public automatic posting needs TikTok to audit the app. Third-party schedulers (Postiz, Blotato, Upload-Post…) post through their own app on your behalf — their claims of being audited were not confirmable from here, and TikTok's API cannot attach a sound, so even then the slideshow goes out without one. The honest compromise is the 3–5 minute manual step above, and letting a scheduler's *draft* mode do the upload if you want to save the file transfer.
