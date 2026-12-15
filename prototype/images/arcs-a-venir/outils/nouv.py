"""Essais : fleurs futuristes, fleurs sous la neige, fruits. Un fichier par idee, dans nouv/."""
import os, sys
sys.path.insert(0, "/home/ubuntu/Quiet-puzzle/prototype/tools")
from PIL import Image
import gen_diffusers as g
from gen_30 import BASE, NEG, papier
OUT = "/tmp/claude-1000/-home-ubuntu-Quiet-puzzle/a338f8ae-b278-481b-a110-df7de9bfd992/scratchpad/nouv"
CYCLE = [(248,234,238),(240,232,246),(228,233,246),(226,239,247),(230,242,233),(247,243,219),(246,236,214),(250,232,218),(250,230,228),(246,242,236)]
ROSE,VIOLET,BLEU,CIEL,VERT,JAUNE,DORE,ORANGE,ROUGE,BLANC = CYCLE
E = [
 # futuristes
 ("fut1", BLEU, "many clearly visible futuristic flowers in full bloom, translucent crystal glass petals with soft iridescent pastel sheen, glowing tiny light orbs, thin silver filament stems", "soft pastel cyan, lilac and pearl"),
 ("fut2", VIOLET, "many clearly visible futuristic bioluminescent flowers in full bloom, geometric faceted petals with softly glowing cores, thin metallic silver stems, tiny floating light particles", "soft pastel pink, cyan and lavender"),
 ("fut3", BLANC, "many clearly visible futuristic pearl flowers in full bloom, smooth holographic pearl petals with a pastel rainbow sheen, silver stems with small glowing nodes", "soft pearl white, mint and lilac"),
 ("fut4", CIEL, "many clearly visible futuristic low poly origami flowers in full bloom, faceted paper-like petals in pastel gradients, thin chrome stems", "soft pastel coral, mint and sky blue"),
 # neige
 ("neige1", BLANC, "many clearly visible pale pink hellebore flowers in full bloom, a soft layer of white snow resting on the petals and on the twigs, a few snowflakes falling, with dark green leaves", "soft pink, white snow and dark green"),
 ("neige2", CIEL, "many clearly visible white snowdrop flowers and pink camellia flowers in full bloom, snow resting on leaves and petals, frost on the twigs, a few snowflakes", "soft white, pink and dark green"),
 ("neige3", BLEU, "many clearly visible frosted pale blue winter flowers in full bloom, ice crystals on the petals and twigs, hoar frost, snowflakes drifting", "soft icy blue, white and silver"),
 ("neige4", ROSE, "many clearly visible pink winter roses in full bloom covered with a light dusting of snow, snow on the thorny twigs, tiny snowflakes falling, with dark green leaves", "soft pink, snow white and dark green"),
 # fruits
 ("fruit1", ROUGE, "many clearly visible ripe red raspberries hanging on the twigs, round bumpy berries, with green serrated leaves", "soft red, pink and green"),
 ("fruit2", ORANGE, "many clearly visible ripe apricots hanging on the twigs, round orange fruits with a soft pink blush, with green leaves", "soft orange, peach and green"),
 ("fruit3", JAUNE, "many clearly visible bunches of yellow bananas hanging on a thin stem, with large green banana leaves", "soft yellow and green"),
 ("fruit4", VIOLET, "many clearly visible ripe blueberries and purple plums hanging on the twigs, round dusty blue fruits, with green leaves", "soft blue, violet and green"),
 ("fruit5", ROUGE, "many clearly visible ripe red cherries hanging in pairs on thin stalks, shiny round cherries, with green leaves", "soft red and green"),
 ("fruit6", DORE, "many clearly visible ripe peaches hanging on the twigs, round fuzzy peaches with a pink blush, with green leaves", "soft peach, gold and green"),
 ("fruit7", VERT, "many clearly visible bunches of green and purple grapes hanging from a vine, with large green vine leaves", "soft green and violet"),
 ("fruit8", ORANGE, "many clearly visible ripe oranges and tangerines hanging on the twigs, round orange fruits, with glossy green leaves", "soft orange and green"),
]
only = set(sys.argv[1:])
for i, (nom, papr, fleur, pal) in enumerate(E):
    if only and nom not in only: continue
    cible = f"{OUT}/{nom}.webp"
    if os.path.exists(cible) and not only: continue
    im = g.txt2img(BASE.format(fleur=fleur, palette=pal), NEG, 2000 + i*13)
    im = papier(im.transpose(Image.FLIP_TOP_BOTTOM), papr)
    im.save(cible, "WEBP", quality=80, method=6); print("ok", nom, flush=True)
