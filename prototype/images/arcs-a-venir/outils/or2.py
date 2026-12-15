"""Poussiere d'or v2 : bokeh dore, grains, paillettes de feuille d'or avec reflet, etincelles a longs rayons,
regroupes en nuages qui suivent la tige. Tout est dessine par le code, graine = numero du monde."""
import math, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CYCLE = [(248,234,238),(240,232,246),(228,233,246),(226,239,247),(230,242,233),(247,243,219),(246,236,214),(250,232,218),(250,230,228),(246,242,236)]
OR_CLAIR = np.array([255, 236, 170.]); OR = np.array([238, 190, 70.]); OR_FONCE = np.array([176, 124, 34.])

def _grille(s):
    y, x = np.mgrid[0:s, 0:s].astype(float); c = (s-1)/2
    return (x-c)/c, (y-c)/c          # -1 .. 1

def bokeh(rnd, d):
    """Disque flou dore, un peu plus clair au bord que au centre (comme un vrai bokeh)."""
    s = d*3; x, y = _grille(s); r = np.hypot(x, y)
    disque = np.clip((1-r)/0.12, 0, 1)
    anneau = np.exp(-((r-0.86)/0.09)**2) * 0.55
    a = (disque*0.55 + anneau) * rnd.uniform(.16, .30)
    col = OR[None,None,:]*(1-r[...,None]*.4) + OR_CLAIR[None,None,:]*(r[...,None]*.4)
    im = Image.fromarray(np.dstack([col, a*255]).astype(np.uint8), "RGBA")
    return im.filter(ImageFilter.GaussianBlur(s*0.035)).resize((d, d), Image.LANCZOS)

def grain(rnd, d):
    """Un grain d'or : point lumineux au coeur chaud, halo court."""
    s = d*8; x, y = _grille(s); r = np.hypot(x, y)
    a = np.clip(np.exp(-(r/0.34)**2)*1.15, 0, 1)
    k = np.clip(np.exp(-(r/0.17)**2), 0, 1)[...,None]
    col = OR[None,None,:]*(1-k) + np.array([255,246,205.])[None,None,:]*k
    im = Image.fromarray(np.dstack([col, a*255]).astype(np.uint8), "RGBA")
    return im.resize((d, d), Image.LANCZOS)

def paillette(rnd, d):
    """Eclat de feuille d'or : polygone irregulier, degrade metallique a plusieurs tons, reflet en biais, liseré."""
    S = d*6
    n = rnd.randint(5, 8); c = S/2; pts = []
    for i in range(n):
        a = 2*math.pi*i/n + rnd.uniform(-.3,.3); r = S*rnd.uniform(.26,.46)*(1.0 if i%2 else rnd.uniform(.6,.85))
        pts.append((c + r*math.cos(a), c + r*math.sin(a)*rnd.uniform(.5,.85)))
    m = Image.new("L", (S, S), 0); ImageDraw.Draw(m).polygon(pts, fill=255)
    ang = rnd.uniform(0, math.pi); yy, xx = np.mgrid[0:S, 0:S].astype(float)
    u = ((xx-c)*math.cos(ang) + (yy-c)*math.sin(ang))/S + .5           # 0..1 le long du reflet
    # trois bandes : ombre, or, lumiere ; une raie claire etroite comme un reflet de metal
    t = np.clip(u + .08*np.sin(u*14 + rnd.uniform(0,6)), 0, 1)
    col = np.where(t[...,None] < .5, OR_FONCE*(1-t[...,None]*2) + OR*(t[...,None]*2),
                   OR*(1-(t[...,None]-.5)*2) + OR_CLAIR*((t[...,None]-.5)*2))
    raie = np.exp(-((u-rnd.uniform(.35,.65))/0.05)**2)[...,None]
    col = col*(1-raie*.85) + np.array([255,251,232.])[None,None,:]*raie*.85
    alpha = np.asarray(m, float)
    im = Image.fromarray(np.dstack([col, alpha]).astype(np.uint8), "RGBA")
    # liseré sombre fin
    bord = np.asarray(m.filter(ImageFilter.MinFilter(5)), float)
    arr = np.asarray(im).copy(); contour = (alpha > 0) & (bord == 0)
    arr[contour, :3] = (arr[contour, :3]*0.62).astype(np.uint8)
    im = Image.fromarray(arr, "RGBA").rotate(rnd.uniform(0,360), resample=Image.BICUBIC)
    # halo doux
    halo = Image.new("RGBA", im.size, (240,196,80,0)); h = np.asarray(im)[...,3].astype(float)
    ha = Image.fromarray((h*0.28).astype(np.uint8)).filter(ImageFilter.GaussianBlur(S*0.06))
    halo.putalpha(ha); out = Image.alpha_composite(halo, im)
    return out.resize((d, d), Image.LANCZOS)

def etincelle(rnd, d):
    """Etoile a quatre branches fines et longues, rayons diagonaux courts, coeur blanc-or, halo."""
    s = d*6; x, y = _grille(s); r = np.hypot(x, y)+1e-6
    L = 0.80; w = 0.020
    h = np.exp(-np.abs(y)/w) * np.exp(-(np.abs(x)/L)**1.4)
    v = np.exp(-np.abs(x)/w) * np.exp(-(np.abs(y)/L)**1.4)
    xd, yd = (x+y)/1.414, (x-y)/1.414; Ld = 0.36
    d1 = np.exp(-np.abs(yd)/(w*1.2)) * np.exp(-(np.abs(xd)/Ld)**1.6)
    d2 = np.exp(-np.abs(xd)/(w*1.2)) * np.exp(-(np.abs(yd)/Ld)**1.6)
    coeur = np.exp(-(r/0.10)**2)
    halo = np.exp(-(r/0.28)**2)*.38
    I = np.clip(h + v + .55*(d1+d2) + coeur*1.4 + halo, 0, 1.4)
    a = np.clip(I, 0, 1)
    k = np.clip(coeur*1.3 + (h+v)*.25, 0, 1)[...,None]
    col = OR[None,None,:]*(1-k) + np.array([255,250,225.])[None,None,:]*k
    im = Image.fromarray(np.dstack([col, a*255]).astype(np.uint8), "RGBA")
    return im.resize((d, d), Image.LANCZOS)

def axe(ink):
    """x de la tige par ligne : centre de gravite de l'encre, lisse ; sert a regrouper l'or autour de la plante."""
    H, W = ink.shape; cols = np.arange(W)
    poids = ink.sum(1); xs = np.where(poids > 2, (ink*cols).sum(1)/np.maximum(poids,1), W/2)
    k = 201; pad = np.pad(xs, (k//2, k//2), mode="edge")
    return np.convolve(pad, np.ones(k)/k, mode="valid")

def poser(src, dst, n, densite):
    """densite : 1 = quelques dizaines de pieces, 4 = pluie."""
    rnd = random.Random(n*7919)
    base = Image.open(src).convert("RGBA"); W, H = base.size
    a = np.asarray(base.convert("RGB"), float)
    papier = np.array(CYCLE[(n-1)%10], float)
    ink0 = (np.abs(a - papier).max(axis=2) > 14).astype(np.uint8)*255
    ink = np.asarray(Image.fromarray(ink0).filter(ImageFilter.MaxFilter(13)), float)/255
    cx = axe(ink0.astype(float)/255)
    pris = ink.copy()
    fin = H - 300                                    # pas d'or dans le fondu de la fin
    # un ruban d'or qui serpente de part et d'autre de la tige ; plus il est dense, plus il s'epaissit
    P = rnd.uniform(620, 820); ph = rnd.uniform(0, 6.28); amp = rnd.uniform(120, 170)
    def tirer():
        y = rnd.uniform(70, fin)
        if rnd.random() < .18:                      # semis diffus dans les marges
            return rnd.uniform(14, W-14), y
        x = cx[int(y)] + amp*math.sin(2*math.pi*y/P + ph)
        sg = 22 + 20*densite**.5
        return x + rnd.gauss(0, sg), y + rnd.gauss(0, 40)
    # (type, nombre, tailles)
    k = densite
    plan = [("bokeh", int(2 + 1.2*k), (50, 110)),
            ("grain", int(75*k), (6, 15)),
            ("paillette", int(10 + 9*k), (17, 40)),
            ("etincelle", int(4 + 3*k), (46, 104))]
    ordre = {"bokeh": 0, "grain": 1, "paillette": 2, "etincelle": 3}
    for kind, nb, (lo, hi) in sorted(plan, key=lambda p: ordre[p[0]]):
        placed = tries = 0
        while placed < nb and tries < nb*120:
            tries += 1
            x, y = tirer(); d = int(round(lo + (hi-lo)*rnd.random()**2.2))   # beaucoup de petits, peu de grands
            x = int(x - d/2); y = int(y - d/2)
            if x < 4 or x > W-d-4 or y < 40 or y > fin: continue
            libre = pris[y:y+d, x:x+d].mean() < (0.35 if kind == "grain" else 0.03 if kind == "bokeh" else 0.05)
            if not libre: continue
            sp = {"bokeh": bokeh, "grain": grain, "paillette": paillette, "etincelle": etincelle}[kind](rnd, d)
            base.alpha_composite(sp, (x, y)); placed += 1
            if kind in ("bokeh", "paillette", "etincelle"): pris[max(y-6,0):y+d+6, max(x-6,0):x+d+6] = 1
    base.convert("RGB").save(dst, "WEBP", quality=82, method=6)

if __name__ == "__main__":
    import os
    S = "/tmp/claude-1000/-home-ubuntu-Quiet-puzzle/a338f8ae-b278-481b-a110-df7de9bfd992/scratchpad"
    os.makedirs(S+"/or2", exist_ok=True)
    for n, dens in [(71,1),(74,2),(77,3),(80,4.5)]:
        poser(f"{S}/base/branche-{n}.webp", f"{S}/or2/branche-{n}.webp", n, dens); print("ok", n, flush=True)
