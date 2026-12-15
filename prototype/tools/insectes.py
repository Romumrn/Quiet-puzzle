"""Les insectes des branches 51 et suivantes : dessines a part, poses sur l'image.

Pourquoi a part : demandes dans le prompt de la branche, les insectes sortent
minuscules (20 px sur 512) et le modele les gomme des qu'on les agrandit. On les
dessine donc seuls sur fond blanc, avec le meme style que les fleurs, puis on les
pose sur la branche *par multiplication* : le papier de l'insecte disparait et ses
couleurs se melent a celles du fond, comme une touche d'aquarelle.

Les couleurs d'un insecte suivent celles des fleurs de son monde (papillon lilas
sur fleurs violettes, bleu sur bleues...). Le jaune des abeilles reste reserve aux
mondes jaunes et dores, les coccinelles vont partout ou il y a du vert et du rouge.

Le catalogue (SPRITES) et la liste par monde (`INSECTES` dans mondes.py) suffisent
a tout refaire : chaque insecte est un prompt et une graine, donc reproductible
comme les branches. Appele par gen_diffusers.py ; rien ici ne parle au modele.
"""
import random

import numpy as np
from PIL import Image, ImageFilter

# lettre -> (sujet a dessiner). La graine de l'insecte retenu suit dans SPRITES.
SUJETS = {
    "A": "a pastel pink and white butterfly with open wings",
    "B": "a fuzzy bumblebee with soft yellow and brown stripes and translucent wings",
    "C": "a delicate pastel blue dragonfly with transparent wings",
    "D": "a small pastel sky blue butterfly with open wings",
    "E": "a ladybug with soft red wings and black dots",
    "F": "a honey bee with golden stripes and translucent wings",
    "G": "a soft orange monarch butterfly with open wings and dark veins",
    "H": "a soft red dragonfly with transparent wings",
    "I": "a white butterfly with open wings, soft grey blue edges and a thin dark outline",
    "J": "a pastel lilac and violet butterfly with open wings",
    "K": "a pale green luna moth with open wings and long tails",
    "L": "a pastel yellow butterfly with open wings and thin dark veins",
    "M": "a periwinkle blue butterfly with open wings",
    "R": "a delicate pastel lilac dragonfly with transparent wings",
    "S": "a delicate pastel pink dragonfly with transparent wings",
}

BASE = ("{s}, one single insect seen from above, centered, hand drawn illustration, children's picture book art, "
        "soft gouache and watercolor, delicate thin outline, soft pastel colours, visible matte paper texture, "
        "plain white background, lots of empty space around it")
NEG = ("flowers, plant, leaf, stem, branch, two insects, several, duplicated, photograph, photorealistic, 3d render, "
       "glossy, dark, black background, neon, oversaturated, harsh contrast, text, watermark, signature, frame, border, person, face, blurry, low quality")

# nom -> (lettre du sujet, graine retenue, largeur sur la branche en px). Les graines
# sont 5000 + n : on a dessine six candidats par sujet et garde celui dont le fond est propre.
SPRITES = {
    "A": ("A", 5004, 175), "B": ("B", 5002, 135), "C": ("C", 5001, 189), "D": ("D", 5001, 149),
    "E": ("E", 5004, 95),  "F": ("F", 5001, 122), "F2": ("F", 5002, 128), "G": ("G", 5002, 175),
    "H": ("H", 5001, 189), "I": ("I", 5001, 162), "J": ("J", 5006, 175), "K": ("K", 5004, 175),
    "L": ("L", 5002, 162), "M": ("M", 5002, 162), "R": ("R", 5004, 189), "S": ("S", 5004, 189),
}

_cache = {}


def _sprite_brut(nom, dessine):
    """L'insecte seul, ramene sur fond blanc pur (valeurs 0..1)."""
    if nom not in _cache:
        lettre, graine, _ = SPRITES[nom]
        im = dessine(BASE.format(s=SUJETS[lettre]), NEG, graine, width=512, height=512)
        a = np.asarray(im.convert("RGB"), float)
        bord = np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3),
                               a[:, :6].reshape(-1, 3), a[:, -6:].reshape(-1, 3)])
        fond = np.median(bord, axis=0)
        n = np.clip(a / fond, 0, 1)
        n = np.clip(n / 0.93, 0, 1)                  # le blanc du papier redevient blanc pur
        d = np.abs(a - fond).max(axis=2)
        ys, xs = np.where(d > 40)
        y0, y1 = max(ys.min() - 6, 0), min(ys.max() + 6, 511)
        x0, x1 = max(xs.min() - 6, 0), min(xs.max() + 6, 511)
        n = n[y0:y1, x0:x1]
        if lettre in "AI":
            n = n ** 1.6                             # papillons pales : un peu plus de contraste
        _cache[nom] = Image.fromarray((n * 255).astype(np.uint8))
    return _cache[nom]


def _sprite(nom, echelle, rot, dessine):
    sp = _sprite_brut(nom, dessine)
    larg = max(int(SPRITES[nom][2] * echelle), 16)
    sp = sp.resize((larg, int(sp.height * larg / sp.width)), Image.LANCZOS)
    return sp.rotate(rot, expand=True, resample=Image.BICUBIC, fillcolor=(255, 255, 255))


def _place(ink, w, h, ycible, xpref):
    """Le meilleur endroit libre pres de (xpref, ycible) : peu d'encre, peu d'ecart."""
    best = None
    H, W = ink.shape
    for y in range(max(40, ycible - 200), min(H - 300 - h, ycible + 200), 20):
        for x in range(10, W - w - 10, 10):
            cout = ink[y:y + h, x:x + w].mean() * 100 + abs((x + w / 2) - xpref) / 400 + abs(y - ycible) / 2000
            if best is None or cout < best[0]:
                best = (cout, x, y)
    return best[1], best[2]


def poser(im, n, papier, liste, dessine):
    """Pose les insectes de `liste` [(nom, echelle), ...] sur la branche `im` du monde n.

    `papier` est la couleur du fond (pour reperer ce qui est de l'encre) ;
    `dessine` est txt2img de gen_diffusers. Place et rotation ne dependent que de n.
    """
    rnd = random.Random(n)
    a = np.asarray(im.convert("RGB"), float)
    ink = (np.abs(a - np.array(papier, float)).max(axis=2) > 14).astype(float)
    ink = np.asarray(Image.fromarray((ink * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)), float) / 255
    out = a.copy()
    cote = 1 if n % 2 else -1
    cibles = [(380 + (n % 5) * 80, cote * 130), (1250 + (n % 4) * 100, -cote * 130), (800 + (n % 3) * 90, cote * 100)]
    for k, (nom, echelle) in enumerate(liste):
        ycible, dx = cibles[k]
        sp = _sprite(nom, echelle, rnd.uniform(-25, 25), dessine)
        if (n + k) % 3 == 0:
            sp = sp.transpose(Image.FLIP_LEFT_RIGHT)
        sw, sh = sp.size
        x, y = _place(ink, sw, sh, ycible, 256 + dx)
        out[y:y + sh, x:x + sw] *= np.asarray(sp, float) / 255
        ink[max(y - 12, 0):y + sh + 12, max(x - 12, 0):x + sw + 12] = 1     # la place est prise
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
