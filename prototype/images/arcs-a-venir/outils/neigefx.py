"""Neige procedurale : cristaux a six branches, boulettes de neige, poudre. Meme principe que la poussiere d'or."""
import math, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from or2 import axe, CYCLE
GLACE = (140, 178, 218); GLACE_FONCE = (104, 146, 196)

def cristal(rnd, d):
    S = d*8; im = Image.new("RGBA", (S, S), (0,0,0,0)); dr = ImageDraw.Draw(im); c = S/2
    R = S*0.46; w = max(2, int(S*0.022)); riche = rnd.random() < .6
    for k in range(6):
        a = k*math.pi/3
        ex, ey = c+R*math.cos(a), c+R*math.sin(a); dr.line([(c,c),(ex,ey)], fill=GLACE+(255,), width=w)
        for f, ln in ([(.55,.36),(.8,.22)] if riche else [(.62,.3)]):
            bx, by = c+R*f*math.cos(a), c+R*f*math.sin(a)
            for s in (-1, 1):
                b = a + s*math.pi/3
                dr.line([(bx,by),(bx+R*ln*math.cos(b), by+R*ln*math.sin(b))], fill=GLACE+(255,), width=max(2,int(w*.8)))
        if riche: dr.ellipse([ex-w*1.1, ey-w*1.1, ex+w*1.1, ey+w*1.1], fill=GLACE_FONCE+(255,))
    dr.ellipse([c-w*1.6, c-w*1.6, c+w*1.6, c+w*1.6], fill=(255,255,255,255), outline=GLACE_FONCE+(255,), width=max(1,w//2))
    halo = im.filter(ImageFilter.GaussianBlur(S*0.03)); ha = np.asarray(halo).copy(); ha[...,:3] = 255; ha[...,3] = (ha[...,3]*.7).astype(np.uint8)
    out = Image.alpha_composite(Image.fromarray(ha, "RGBA"), im).rotate(rnd.uniform(0,60), resample=Image.BICUBIC)
    return out.resize((d, d), Image.LANCZOS)

def boulette(rnd, d):
    """Flocon rond et doux : disque blanc, ombre bleutee en bas, reflet en haut."""
    S = d*8; yy, xx = np.mgrid[0:S, 0:S].astype(float); c = S/2
    x, y = (xx-c)/c, (yy-c)/c; r = np.hypot(x, y)
    a = np.clip((1-r)/0.10, 0, 1)
    sh = np.clip((y*0.7 + x*0.2 + r*0.4), 0, 1)[...,None]
    col = np.array([255,255,255.])*(1-sh*.35) + np.array(GLACE, float)*(sh*.35)
    hl = np.exp(-(((x+.35)**2+(y+.38)**2)/0.05))[...,None]*0.9
    col = col*(1-hl) + 255*hl
    im = Image.fromarray(np.dstack([col, a*255]).astype(np.uint8), "RGBA")
    ha = Image.fromarray(((np.clip((1.3-r)/1.3,0,1)**2)*70).astype(np.uint8)).filter(ImageFilter.GaussianBlur(S*.05))
    halo = Image.new("RGBA", im.size, GLACE+(0,)); halo.putalpha(ha)
    return Image.alpha_composite(halo, im).resize((d, d), Image.LANCZOS)

def poser(src, dst, n, dens, papr):
    rnd = random.Random(n*104729)
    base = Image.open(src).convert("RGBA"); W, H = base.size
    a = np.asarray(base.convert("RGB"), float); papier = np.array(papr, float)
    ink0 = (np.abs(a - papier).max(axis=2) > 14).astype(np.uint8)*255
    pris = np.asarray(Image.fromarray(ink0).filter(ImageFilter.MaxFilter(13)), float)/255
    cx = axe(ink0.astype(float)/255); fin = H-300
    P = rnd.uniform(620, 820); ph = rnd.uniform(0, 6.28); amp = rnd.uniform(110, 160)
    def tirer():
        y = rnd.uniform(60, fin)
        if rnd.random() < .35: return rnd.uniform(14, W-14), y
        return cx[int(y)] + amp*math.sin(2*math.pi*y/P+ph) + rnd.gauss(0, 55), y + rnd.gauss(0, 40)
    for kind, nb, (lo, hi), lim in [("boulette", int(40*dens), (5, 14), .35), ("cristal", int(6+5*dens), (24, 62), .04), ("boulette", int(4+3*dens), (14, 26), .05)]:
        placed = tries = 0
        while placed < nb and tries < nb*120:
            tries += 1; x, y = tirer(); d = int(round(lo + (hi-lo)*rnd.random()**1.8)); x = int(x-d/2); y = int(y-d/2)
            if x < 4 or x > W-d-4 or y < 40 or y > fin or pris[y:y+d, x:x+d].mean() > lim: continue
            base.alpha_composite((cristal if kind == "cristal" else boulette)(rnd, d), (x, y)); placed += 1
            if d > 14: pris[max(y-6,0):y+d+6, max(x-6,0):x+d+6] = 1
    base.convert("RGB").save(dst, "WEBP", quality=82, method=6)

if __name__ == "__main__":
    import os; os.makedirs("neigefx", exist_ok=True)
    B = {"neige1": (CYCLE[9], 2.5), "neige3": (CYCLE[2], 2.5), "neige2": (CYCLE[3], 2.5)}
    for k, (p, dd) in B.items():
        poser(f"nouv/{k}.webp", f"neigefx/{k}.webp", 11 + len(k), dd, p); print("ok", k, flush=True)
