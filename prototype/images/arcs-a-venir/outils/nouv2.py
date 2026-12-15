"""Essais : fleurs futuristes, fleurs sous la neige, fruits. Un fichier par idee, dans nouv/."""
import os, sys
sys.path.insert(0, "/home/ubuntu/Quiet-puzzle/prototype/tools")
from PIL import Image
import gen_diffusers as g
from gen_30 import BASE, NEG, papier
OUT = "/tmp/claude-1000/-home-ubuntu-Quiet-puzzle/a338f8ae-b278-481b-a110-df7de9bfd992/scratchpad/nouv"
CYCLCYCLE = [(248,234,238),(240,232,246),(228,233,246),(226,239,247),(230,242,233),(247,243,219),(246,236,214),(250,232,218),(250,230,228),(246,242,236)]
CYCLE = [(248,234,238),(240,232,246),(228,233,246),(226,239,247),(230,242,233),(247,243,219),(246,236,214),(250,232,218),(250,230,228),(246,242,236)]
ROSE,VIOLET,BLEU,CIEL,VERT,JAUNE,DORE,ORANGE,ROUGE,BLANC = CYCLE
E = [
 ("futA", BLEU, "many clearly visible orchid flowers made of translucent glass and crystal, glowing softly from within, iridescent pink and cyan highlights, thin silver wire stems, small floating glowing orbs", "soft pastel pink, cyan and silver"),
 ("futB", BLANC, "many clearly visible lotus flowers made of pastel holographic glass, glowing cores, silver stems with tiny light nodes", "soft pastel lilac, mint and silver"),
 ("futC", VIOLET, "many clearly visible tulips made of iridescent pearl and chrome, pastel rainbow reflections, thin silver stems", "soft pastel pink, lilac and silver"),
 ("futD", CIEL, "many clearly visible flowers made of soft pastel neon light, glowing outlines, luminous petals, thin glowing stems, floating light particles", "soft pastel cyan, pink and white"),
 ("futE", ROSE, "many clearly visible geometric flowers with hexagonal faceted crystal petals, pastel gradient, glowing cores, thin silver stems", "soft pastel pink, aqua and silver"),
 ("neigeA", BLANC, "many clearly visible white snowdrop flowers hanging from the twigs, heavy white snow piled on the twigs and leaves, a few snowflakes", "soft white, pale green and snow"),
 ("neigeB", CIEL, "many clearly visible pale pink camellia flowers in full bloom with white snow piled on the petals and the leaves, snowflakes falling", "soft pink, snow white and dark green"),
 ("neigeC", BLEU, "many clearly visible white flowers covered in hoar frost and ice crystals, sparkling frost, small icicles hanging from the twigs", "soft icy blue, white and silver"),
 ("neigeD", ROSE, "many clearly visible pink hellebore flowers, Christmas roses, with thick white snow on the leaves and the twigs, snowflakes falling", "soft pink, snow white and dark green"),
 ("neigeE", BLANC, "many clearly visible red winter holly berries with white snow piled on the twigs and the leaves, snowflakes falling", "soft red, snow white and dark green"),
 ("fruitA", ROSE, "many clearly visible large red raspberries hanging in clusters, big bumpy berries, with green leaves", "soft red, pink and green"),
 ("fruitB", JAUNE, "many clearly visible yellow bananas, curved yellow banana fruits in a hanging bunch", "soft yellow and green"),
 ("fruitC", ROUGE, "many clearly visible ripe red strawberries with tiny seeds and green leafy caps, heart shaped red berries hanging from the stem", "soft red and green"),
 ("fruitD", VIOLET, "many clearly visible purple grape clusters hanging from the vine, round plump grapes in bunches", "soft violet and green"),
 ("fruitE", JAUNE, "many clearly visible yellow lemons hanging on twigs, oval lemons with pointed tips, green leaves", "soft yellow and green"),
 ("fruitF", VERT, "many clearly visible green pears hanging from the twigs, pear shaped fruits, with green leaves", "soft green and yellow"),
 ("fruitG", ORANGE, "many clearly visible orange persimmons and tangerines hanging on twigs, round orange fruits, green leaves", "soft orange and green"),
]
only = set(sys.argv[1:])
for i, (nom, papr, fleur, pal) in enumerate(E):
    if only and nom not in only: continue
    cible = f"{OUT}/{nom}.webp"
    if os.path.exists(cible) and not only: continue
    im = g.txt2img(BASE.format(fleur=fleur, palette=pal), NEG, 3000 + i*13)
    im = papier(im.transpose(Image.FLIP_TOP_BOTTOM), papr)
    im.save(cible, "WEBP", quality=80, method=6); print("ok", nom, flush=True)
