# Prompt — générer les vidéos promo de Quiet Puzzle (à donner à un autre agent)

> Copier tout ce qui suit la ligne `---` dans l'agent. Avant : les changements de ce prompt doivent être **commités et poussés** (voir « État du dépôt » en bas), sinon l'agent travaille sur un dépôt qui n'a pas le générateur à jour.

---

Tu travailles sur **Quiet Puzzle**, un jeu de casse-tête Android (1 000 niveaux, 50 mondes, hors connexion, gratuit avec pubs). Le dépôt est https://github.com/Romumrn/Quiet-puzzle (branche `main`). Lis d'abord `CLAUDE.md` puis `AGENTS.md` : c'est la carte du projet. Ne lis pas tout le code.

## Objectif

Produire des **vidéos verticales de gameplay** pour TikTok / Reels / Shorts, **pas des slideshows** (ils ne fonctionnent pas assez). Chaque vidéo :

- 1080×1920, H.264 + AAC, **15 à 25 secondes** ;
- montre le **vrai jeu** : un niveau d'un monde, les blocs qui glissent vers leur porte, la carte « Grille vidée ! » ;
- porte en haut le **nom du monde** et la **règle qu'il apporte** (lue dans `prototype/levels/index.json`, dans la langue de la vidéo) ;
- joue **la musique du jeu** (« Jardin ») avec une note douce à chaque bloc qui sort ;
- se termine sur **une capture de la vraie page Google Play** (`media/store/<lang>/play-listing.png`) sous la phrase « Free on Google Play » / « Gratuit sur Google Play ».

Jeu de 7 vidéos × 2 langues (`en`, `fr`) = 14 fichiers : `wisteria`, `mimosa`, `ginkgo`, `maple`, `apple-blossom`, `forget-me-not`, `sakura`.

## Ton et contraintes (importants)

- **Calme, doux, zen.** Aucun effet flashy, aucun « CLEAR! » criard, pas de texte qui crie. Le jeu se vend sur « pas de pression ».
- **Honnêteté du texte.** Le jeu a une horloge qui ne garde que la 3e étoile : on dit « aucun game over », jamais « pas de chrono ». Aucun contenu de Noël n'existe dans le jeu : n'en fais pas semblant. L'appli est **Android uniquement**.
- Ne copie pas les visuels ni la marque d'un autre jeu.
- **Ne pousse rien sur `main`.** Si tu dois rendre les fichiers via git, utilise une branche `promo-shorts`.
- Aucune ligne `Co-Authored-By` dans les commits ni les pull requests.

## Pré-requis de la machine

- Node ≥ 22, **Google Chrome** (variable `CHROME=/chemin/vers/chrome` si ce n'est pas `google-chrome`), **ffmpeg avec libx264**, accès Internet (les polices viennent de Google Fonts).
- Aucun `npm install` : le jeu se sert depuis `prototype/` sans build, et `prototype/tools/captures.mjs` pilote Chrome sans dépendance.
- Environ 4 cœurs et 8 Go de RAM. **Le dossier temporaire doit avoir au moins 3 Go libres** (les images filmées y sont gardées) : sur une machine où `/tmp` est un tmpfs plein, lance avec `TMPDIR=/un/disque/grand`.

## Comment on génère une vidéo

Depuis `prototype/` :

```bash
node tools/trailer.mjs --langs en --vertical --clips wisteria --out short-wisteria
```

- `tools/trailer.mjs` filme le jeu dans un Chrome sans écran (les glissements sont de vrais gestes joués par `playSolution`, la solution venant des niveaux), puis compose la vidéo image par image et la mixe avec l'audio. Les clips sont décrits dans le tableau `CLIPS` du fichier (`name`, `world`, `level`, `hue`, `skip`, `film`). `skip` joue des coups hors caméra pour ne garder que ~10 coups.
- `--out short-<nom>` écrit `media/shorts/<lang>/short-<nom>.mp4` (sans `--out`, c'est `media/store/<lang>/trailer-vertical.mp4`).
- `--reuse` saute le tournage des clips déjà filmés (dossier temporaire `quiet-puzzle-trailer`).
- `--stills` écrit 3 PNG de contrôle au lieu de la vidéo, sans ffmpeg : à utiliser pour vérifier une mise en page vite.
- Les légendes viennent de `tools/trailer-captions.json` (`store` et `end` pour la fin) et de `levels/index.json` (nom et règle du monde).

Boucle complète (un clip à la fois, anglais d'abord) :

```bash
for lang in en fr; do
  for c in wisteria mimosa ginkgo maple apple-blossom forget-me-not sakura; do
    nice -n 19 node tools/trailer.mjs --langs $lang --vertical --reuse --clips $c --out short-$c || echo "FAILED $lang $c"
    find "${TMPDIR:-/tmp}" -maxdepth 1 -name 'quiet-puzzle-captures-*' -exec rm -rf {} +
  done
done
```

Compte ~3 à 5 minutes par clip et par langue sur un ordinateur récent. Lance-la **détachée** (`setsid nohup … &`) : elle doit survivre à la fin de ta session.

## Pièges déjà rencontrés

- **« Disk quota exceeded » / `EPIPE` pendant ffmpeg** : le dossier temporaire est plein. Chaque lancement de Chrome laisse un profil `quiet-puzzle-captures-*` : supprime-les entre deux clips (boucle ci-dessus). Si ça arrive, relance avec `--reuse`.
- **Ne tue pas Chrome avec `pkill -f "quiet-puzzle-captures"`** : le motif apparaît dans la ligne de commande de ton propre shell et tu te tues toi-même. Passe par les PID (`ps -eo pid,args | awk … | xargs kill`).
- **Un niveau gagné laisse de la progression** : un Chrome neuf par clip, c'est voulu, ne le « optimise » pas.
- La zone visible de TikTok exclut **le haut (~230 px)** et **le bas (~1 480 px)** : rien d'important dans ces bandes. La mise en page vertical de `trailer.mjs` (`LAYOUT`) en tient déjà compte.

## Vérification avant de rendre

Pour chaque fichier :

1. `ffprobe` : 1080×1920, `h264` + `aac`, durée entre 15 et 25 s.
2. Extrais trois images (à 3 s, au milieu, 2 s avant la fin) avec `ffmpeg -ss … -frames:v 1` et **regarde-les** : le titre du monde est entier et sous la barre du haut, le téléphone n'est pas coupé, la fin montre la page Google Play avec la phrase « Free on Google Play » / « Gratuit sur Google Play ».
3. Vérifie que l'audio n'est pas vide (`ffprobe` donne un flux `aac`, et `ffmpeg -i … -af volumedetect -f null -` un volume moyen différent de `-inf`).

## Livrable

- Les 14 fichiers dans `media/shorts/en/` et `media/shorts/fr/`.
- Un message final avec la liste (chemin, durée, taille) et ce que tu n'as **pas** pu vérifier.
- Si tu ne peux pas me donner les fichiers directement : commite-les sur la branche `promo-shorts` (environ 30 Mo en tout) et pousse-la. **Pas sur `main`.**

## État du dépôt au moment de ce prompt

Ces changements sont dans le dossier de travail de l'utilisateur et **doivent être commités et poussés avant de lancer l'agent** : `prototype/tools/trailer.mjs` (clips par monde, `--out`, fin sur la page Google Play), `prototype/tools/trailer-captions.json` (clé `store`), `prototype/tools/slideshow.mjs`, `prototype/tools/slideshow-texts.json`, `media/store/{fr,en}/play-listing.png`.
