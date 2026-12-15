# Images de branches prêtes pour les prochains arcs (au-delà du monde 100)

17 branches déjà au format de l'application, regroupées en trois arcs possibles :
**fruits** (9), **neige** (7), **futur** (1). Aucune n'est encore branchée : pas de règle CSS,
pas de ligne dans `mondes.py`, pas de monde dans `generator/realms.js`.

## Format (identique aux branches 01 à 100)

- 512 × 2304 px, WebP (qualité 80–82, 25 à 65 Ko), déjà retournée haut-bas (les fleurs tombent).
- Le fond est **aplati à la couleur de papier** indiquée ci-dessous et la fin de l'image
  s'estompe dans ce papier sur ~260 px. Pour que le raccord soit invisible, la règle CSS doit
  donner exactement ce `--papier` (colonne « papier »). La couleur n'est donc **pas** liée au rang
  du monde : le cycle de dix teintes n'est qu'une convention, le CSS fixe `--papier` monde par monde.
- Dans l'application, `.realm::before` les affiche à opacité 0,5.

## Les images

| fichier | nom provisoire | teinte | papier | surcouche | Ko |
|---|---|---|---|---|---|
| `fruits-framboise.webp` | Raspberry | rose | `#f8eaee` | aucune | 48 |
| `fruits-raisin.webp` | Grape | violet | `#f0e8f6` | aucune | 50 |
| `fruits-myrtille.webp` | Blueberry | violet | `#f0e8f6` | aucune | 31 |
| `fruits-abricot.webp` | Apricot | orange | `#fae8da` | aucune | 39 |
| `fruits-kaki.webp` | Persimmon | orange | `#fae8da` | aucune | 49 |
| `fruits-orange.webp` | Orange | orange | `#fae8da` | aucune | 47 |
| `fruits-cerise.webp` | Cherry | rouge | `#fae6e4` | aucune | 48 |
| `fruits-fraise.webp` | Strawberry | rouge | `#fae6e4` | aucune | 62 |
| `fruits-peche.webp` | Peach | doré | `#f6ecd6` | aucune | 32 |
| `neige-hellebore.webp` | Winter Hellebore | blanc | `#f6f2ec` | neige | 44 |
| `neige-camelia.webp` | Snow Camellia | ciel | `#e2eff7` | neige | 41 |
| `neige-perce-neige.webp` | Snowdrop | ciel | `#e2eff7` | neige | 25 |
| `neige-rose-d-hiver.webp` | Winter Rose | rose | `#f8eaee` | neige | 46 |
| `neige-houx.webp` | Holly | blanc | `#f6f2ec` | neige | 65 |
| `neige-givre.webp` | Frost | bleu | `#e4e9f6` | neige | 47 |
| `neige-givre-etincelant.webp` | Hoar Frost | bleu | `#e4e9f6` | neige | 36 |
| `futur-orchidee-de-verre.webp` | Glass Orchid | bleu | `#e4e9f6` | poussière d'or | 25 |

`manifeste.json` donne, pour chaque image, la graine, le texte exact du prompt, la palette et la
surcouche. `apercu.png` montre les dix-sept côte à côte, dans l'ordre du tableau.
Les noms sont **provisoires** (en anglais, comme ceux de `mondes.py` pour 51 à 100) ; l'ordre des
mondes dans chaque arc n'est pas décidé, celui du tableau n'est qu'une suggestion (dans les fruits :
du rose au doré).

## Ce que sont les surcouches

- **neige** : l'image du modèle (fleurs ou givre) + cristaux à six branches et petites boules de
  neige **dessinés par le code** (`outils/neigefx.py`). Le modèle ne dessine pas la neige posée.
- **poussière d'or** : éclats de feuille d'or, étincelles, grains et grands disques flous dessinés
  par le code (`outils/or2.py`), posés sur l'orchidée de verre. Le même procédé peut s'appliquer à
  n'importe quelle branche, avec une densité croissante au fil d'un arc (paramètre `densite`,
  1 = quelques dizaines de pièces, 4,5 = pluie d'or).

Les deux surcouches sont déterministes (graine = numéro de monde) : refaire tourner le script sur la
même image redonne la même surcouche.

## Pour les mettre en place (ce qui reste à faire)

1. Décider l'ordre et le numéro de chaque monde (101 et suivants).
2. Copier chaque image dans `prototype/images/branches/` sous le nom `branche-NNN.webp`
   (convention des 100 existantes ; chaque règle CSS donne l'URL en toutes lettres).
3. `prototype/styles/main.css` : une règle par monde, sur le modèle exact des existantes :
   `.realm:nth-child(101) { --branche: url('../images/branches/branche-101.webp'); --papier: #fae8da; }  /* Apricot */`
   (colonne « papier » du tableau).
4. `prototype/tools/mondes.py` : une ligne par monde (clé, nom, texte du sujet, palette, `(rvb, teinte)`),
   en recopiant `prompt_fleur` et `palette` de `manifeste.json`. Les surcouches n'y ont pas de
   place aujourd'hui : voir `outils/` pour le principe, ou ajouter une table `SURCOUCHES` comme `INSECTES`.
5. **Ne pas** les régénérer avec `gen_diffusers.py` sans surcouche : sans `neigefx.py` / `or2.py`
   on perd la neige et l'or.
6. Hors images (autre chantier, non commencé) : ajouter les mondes à `REALMS` / `IDENTITY` dans
   `generator/realms.js` (5 langues), puis `node prototype/tools/build-levels.mjs`, puis
   `node tools/publish-levels.mjs`. Lire `AGENTS.md` avant.

## Limites connues

- Le modèle n'a pas su dessiner : bananes, citrons, poires (il ne sort que des feuilles).
- Fleurs « futuristes » : une seule réussie (l'orchidée de verre). Lotus holographique, tulipe de
  perle, fleur de néon et cristal à facettes étaient trop pâles et abstraits, donc écartés.
- La neige est un décor posé : aucun pétale n'est réellement enneigé.
- Les scripts de `outils/` portent des chemins de travail provisoires (`/tmp/.../scratchpad`) et ne sont
  là que comme référence : prompt, graine et principe. Le moteur est `tools/gen_diffusers.py`
  (`txt2img`, `BASE`, `NEG`, `papier`).
- Les branches 91 à 100 (insectes) sont dans `prototype/images/branches/` mais **pas encore commitées**,
  ni leurs règles CSS ni leurs lignes `mondes.py`. Le zip `arcs-a-venir.zip` en contient une copie dans
  `branches-91-a-100/`, pour un dépôt cloné ailleurs qui ne les aurait pas.
