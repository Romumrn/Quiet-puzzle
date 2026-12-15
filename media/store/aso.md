# ASO — Quiet Puzzle on Google Play

Written 2026-12-15 from the live listing, Play's own search pages and Google's autocomplete. **No paid keyword tool was used** (AppTweak, Sensor Tower…): there are no search volumes here, only signs of demand and a map of who is already there. Positions can be re-measured any time with `node tools/aso-rank.mjs` (history in `aso-rank.csv`).

## Where the app stands

- 10+ downloads, 17 ratings averaging 5.0, updated 2026-11-23.
- It ranks **#1 for its own name** (#2 in English, behind another "quiet…" app) and **nowhere in the top 30 for any descriptive keyword** (fr/en/es/it baseline in `aso-rank.csv`).
- Titles today: FR `Quiet Puzzle : Blocs Zen` · EN `Quiet Puzzle: Calm Blocks` · ES `…Bloques Calma` · IT `…Blocchi Calmi`. The French long description is good copy and almost keyword-free ("jeu de réflexion", "casse-tête", "relaxant" never appear as such).
- Play ranks on the title, the short and long descriptions — but also, and more, on **install velocity, retention, ratings and Android vitals**. With 10 installs, rewriting the words alone will not move anything; it makes every visitor from TikTok, Reddit or a friend count for more, and it is what makes the app findable once velocity exists.

## The genre you are really in

The mechanic (slide a block out through the door of its colour) is the **"block jam / color block jam / block escape"** genre, one of the biggest casual puzzle families on Play right now:

| App | Installs | Ratings |
|---|---|---|
| Color Block Jam | 10M+ | 4.18 ★ (371 k) |
| Block Jam: 3D Color Puzzle | 10M+ | 4.50 ★ (42 k) |
| Block Away – Tap Out Puzzle (neighbouring mechanic) | 10M+ | 4.73 ★ (421 k) |
| Color Block: Sort Puzzle 3D | 1M+ | 4.58 ★ |
| Block Escape | 1M+ | 4.13 ★ |
| **Block Jam Out: No Timer Puzzle** | 500K+ | **4.92 ★** (10.5 k) |

Three things follow:

1. **Demand exists and it is large.** Google/YouTube autocomplete is full of `color block jam level 1008`, `block jam 795`… — players stuck on a level, searching for the answer. That is an audience that already plays this kind of game.
2. **"No timer" is a selling point on its own.** The best-rated app of the family built its name on it. Quiet Puzzle's "no game over, the clock never makes you lose" is a real, checkable difference.
3. **Calm is a gap.** The "relaxing / cozy / stress relief" results are dominated by antistress mini-games, loop puzzles and sorting games — none of them a 1000-level sliding-block puzzle with an editor and a hint that really solves the board.

## Keywords

| Keyword (language) | What the data says | Verdict |
|---|---|---|
| `block escape`, `color block jam`, `block jam` (en/fr) | The genre's own words; 10M+ apps first; autocomplete shows huge level-by-level demand. Too strong to rank for with 10 installs. | **Use `block escape` in the EN title** (generic, dozens of apps carry it). Keep `block jam` out of titles: it is another app's name in `Color Block Jam`. |
| `relaxing puzzle game(s) android`, `jeu relaxant android/gratuit`, `puzzle zen` | Real autocomplete suggestions; top results are word/antistress games, weak match → winnable niche. | **Title + short description** (FR `casse-tête relaxant`, EN `relaxing block puzzle`). |
| `jeu de réflexion android`, `jeu de logique android`, `casse-tête adulte gratuit` (fr) | All autocomplete suggestions; top results: brain-test apps. | **Short + first paragraph.** |
| `puzzle game offline`, `jeu hors ligne / sans wifi` | Strong demand (autocomplete) but won by "offline games" aggregators with millions of installs. | Say it once in the description ("fonctionne hors connexion"); do not build the title on it. |
| `no timer` / `sans chrono` / `no game over` | Validated by Block Jam Out: No Timer (500K+, 4.92 ★). | **Short description.** Keep it truthful: there is a clock, it only guards the third star → say "no game over". |
| `daily puzzle`, `puzzle du jour` | Results are jigsaw and word games. Weak for us. | Description only. |
| `unblock`, `sliding block puzzle` | Unblock Me (car-sliding) owns it; adjacent mechanic. | Description, once. |
| `block puzzle`, `puzzle blocs`, `jeu de blocs` | **Wrong audience**: means the 1010/Tetris-like genre (Block Blast, Block Puzzle Jewel, 10M+). Installs would come with the wrong expectation and churn. | **Avoid.** |
| `jeu zen`, `jeu pastel` | Autocomplete is brand names (Zenith…) and kids' dress-up games. | Avoid as standalone. |

## Proposed store text

Limits: title 30, short description 80, long description 4000 characters (full-width and half-width count the same, which matters for Chinese). Play warns that repeated or irrelevant keywords can get a listing suspended: the texts below say each word once or twice, in sentences. Do not put competitors' names in them.

### Titles

| Lang | Now | Proposed (chars) |
|---|---|---|
| fr | Quiet Puzzle : Blocs Zen | **Quiet Puzzle : Casse-tête Zen** (29) |
| en | Quiet Puzzle: Calm Blocks | **Quiet Puzzle: Zen Block Escape** (30) |
| es | Quiet Puzzle: Bloques Calma | **Quiet Puzzle: Puzle Relajante** (29) |
| it | Quiet Puzzle: Blocchi Calmi | **Quiet Puzzle: Blocchi Zen** (25) |

Keep the brand first: the "quiet puzzle" searches (the only ones that rank today) must still land on it.

### Short descriptions

| Lang | Text (chars) |
|---|---|
| fr | Casse-tête relaxant : faites sortir chaque bloc par sa porte. Sans game over. (77) |
| en | Relaxing block puzzle: slide each block out its door. No game over, no pressure. (80) |
| es | Puzle relajante: saca cada bloque por su puerta. Sin game over, sin presión. (76) |
| it | Puzzle rilassante: porta ogni blocco alla sua porta. Niente game over. (70) |

### Long description — French

Same voice as today's text (kept, not rewritten); what changes is the opening paragraph (Play weighs the first lines most and shows only the first ~170 characters before "read more") and a short "for whom" paragraph carrying the genre words.

```
Quiet Puzzle est un casse-tête relaxant : un jeu de réflexion où l'on fait glisser des blocs pastel jusqu'à la porte de leur couleur. 1000 niveaux, aucun game over, gratuit, et il fonctionne hors connexion.

Il est tard. La journée a été longue. Vous avez envie de jouer, mais pas à un jeu qui vous brusque.

Quiet Puzzle, c'est une grille, quelques blocs pastel et des portes colorées sur les bords. Faites glisser un bloc vers la porte de sa couleur et il s'en va. Puis le suivant. Peu à peu, le puzzle se vide, et l'esprit aussi.

Pas de chrono oppressant, pas d'adversaire, pas de musique qui vous presse. Vous observez, vous essayez, vous vous trompez, vous annulez, vous recommencez. Et un moment, vous voyez la solution, ce petit déclic, c'est tout le plaisir du jeu.

POUR QUI ?
Pour celles et ceux qui aiment les puzzles de blocs à faire sortir (block escape, unblock), les jeux de logique et les casse-tête calmes, ceux qui se jouent cinq minutes dans le bus comme une heure sous un plaid.

LE SON
Chaque bloc qui part joue une note, enchaînez quelques bons coups et vous obtenez une petite mélodie, sans l'avoir cherché. La musique est enregistrée avec de vrais instruments : piano, harpe, hang drum, kalimba.

AU PROGRAMME
• 1000 niveaux répartis en 50 mondes, de la fleur de cerisier, en passant par la glycine, l'eucalyptus et l'érable d'automne
• Une nouvelle idée dans chaque monde : blocs sur rails, cadenas et clés, portes qui ne laissent passer qu'un certain nombre de blocs, cases à sens unique… Les règles restent simples, la réflexion devient plus profonde.
• Chaque niveau est vérifié par un solveur. Il y a toujours une solution.
• Un puzzle du jour, identique pour tous, et un jour sur deux conçu par un joueur
• Un éditeur de niveaux pour créer vos propres grilles et les partager
• Une ampoule pour les moments où vous êtes bloqué. Elle ne devine pas : elle analyse votre plateau et indique le prochain coup.
• Une fleur qui ouvre un pétale à chaque niveau terminé
• Annulation illimitée

DÉTAILS PRATIQUES
• Fonctionne hors connexion (sans wifi), sans compte
• Connexion Google facultative pour retrouver votre progression sur un autre appareil
• Mode daltonien : chaque couleur a son propre motif
• Disponible en français, anglais, espagnol, italien et chinois
• Gratuit, avec publicités. Aucun achat intégré.

Respirez. Faites glisser un bloc. Videz le plateau. Videz votre esprit.
```

### Long description — English

```
Quiet Puzzle is a relaxing block puzzle: slide pastel blocks out through the door of their colour. 1000 levels, no game over, free, and it works offline.

It's late. The day was long. You feel like playing, but not something that rushes you.

Quiet Puzzle is a grid, a few pastel blocks and coloured doors on the edges. Drag a block to the door of its colour and it leaves. Then the next one. Little by little the board empties, and so does your mind.

No frantic timer, no opponent, no music pushing you along. You look, you try, you get it wrong, you undo, you try again. And at some point you see the solution — that small click is the whole pleasure of the game.

WHO IT'S FOR
Anyone who likes sliding-block escape puzzles, logic games and calm brain teasers — five minutes on the bus or an hour under a blanket.

THE SOUND
Every block that leaves plays a note; chain a few good moves and you get a little melody without trying. The music is recorded with real instruments: piano, harp, hang drum, kalimba.

WHAT'S INSIDE
• 1000 levels across 50 worlds, from cherry blossom to wisteria, eucalyptus and autumn maple
• A new idea in every world: blocks on rails, padlocks and keys, gates that let only so many blocks through, one-way cells… The rules stay simple, the thinking gets deeper.
• Every level is checked by a solver. There is always a solution.
• A daily puzzle, the same for everyone, and every other day one made by a player
• A level editor to build your own grids and share them
• A bulb for when you're stuck. It doesn't guess: it analyses your board and shows the next move.
• A flower that opens a petal with every level you finish
• Unlimited undo

THE PRACTICAL BITS
• Works offline, no account needed
• Optional Google sign-in to keep your progress on another device
• Colour-blind mode: every colour has its own pattern
• Available in English, French, Spanish, Italian and Chinese
• Free with ads. No in-app purchases.

Breathe. Slide a block. Clear the board. Clear your mind.
```

Spanish and Italian: keep the existing long texts, replace only the first paragraph with the same idea (`Quiet Puzzle es un puzle relajante…` / `Quiet Puzzle è un puzzle rilassante…`) and add the "for whom" line. Chinese: not researched — left as is.

> Before pasting: the current listing says "1000 niveaux, sans chrono, sans pression". If the clock is still in the game (it only guards the third star), "aucun game over" is the more exact wording; the proposal above uses it.

## What counts more than the words

1. **Screenshots 1–2 and the icon decide the conversion** — they are all a visitor sees. Test one at a time in *Play Console → Grow users → Store listing experiments* (one week minimum). Candidate for slot 1: a board with a question on it ("Can you clear this grid?"), the way the slideshows open.
2. **A custom store listing for TikTok traffic** (*Custom store listings*, reached through a URL with `&listing=<name>`, to check in the console): a first screenshot that continues the slide the viewer just saw. Add `&referrer=utm_source%3Dtiktok` to the same link to see in *Acquisition reports* how many installs the posts bring.
3. **Ratings.** 17 five-star ratings is a start; the in-app review prompt (level 5+, first 3-star win) is already there. Do not ask in any other way — Google forbids it.
4. **Android vitals.** 1.12 crashed on ads; the crash rate of the last weeks is held against the ranking until it ages out.
5. **Promo video.** `media/store/<lang>/trailer.mp4` exists in five languages: make sure each language's listing points to its own YouTube upload.
6. **The first 100 installs** matter more than any keyword: they come from outside Play (posts, friends, communities) and give the algorithm the velocity signal that the words then convert into search ranking.
