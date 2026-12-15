"""Dessine les branches de la carte avec diffusers, sur le GPU de cette machine.

Meme chose que gen_30.py (qui parlait a Automatic1111 sur l'ancien Mac), aux
memes reglages : DreamShaper_8_pruned, 512x2304, 30 pas, CFG 7, DPM++ 2M Karras,
graine 1000 + index x 13, memes BASE / NEG / papier() (importes de gen_30.py),
meme retournement haut-bas, meme WebP qualite 78. Seul le moteur change.

Ecarts connus avec Automatic1111 (donc avec les branches 01 a 50) :
 - le bruit initial est tire comme lui (generateur CPU, meme graine, meme forme),
 - les prompts longs sont decoupes en blocs de 75 jetons et concatenes (compel),
   comme le fait A1111 — diffusers tronquerait sinon a 77 jetons,
 - les blocs ne sont pas coupes exactement aux memes virgules : une image
   regeneree ici ne sera jamais identique au pixel pres a l'ancienne. Les
   branches 51 a 70 ont ete faites ici : relancer le script, a modele et
   versions egaux, redonne la meme image.

usage (depuis prototype/) :
    ~/diff-env/bin/python tools/gen_diffusers.py            # dessine ce qui manque
    ~/diff-env/bin/python tools/gen_diffusers.py 52 64      # ces mondes seulement,
                                                            # meme si l'image existe
    OUT=/tmp/essai ~/diff-env/bin/python tools/gen_diffusers.py 52
                                                            # ecrit ailleurs
    CKPT=/chemin/DreamShaper_8_pruned.safetensors ...       # autre emplacement du modele

Branches 51 et suivantes : une fois la branche dessinee, tools/insectes.py y pose
ses insectes (liste INSECTES de mondes.py), eux aussi dessines ici, a part.

Environnement : ~/diff-env (torch, diffusers, compel, transformers, pillow,
numpy), carte NVIDIA avec pilote. ~22 s par image sur une RTX A2000.
"""
import os
import sys

import torch
from compel import Compel
from diffusers import DPMSolverMultistepScheduler, StableDiffusionPipeline
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_30                      # BASE, NEG, papier, MONDES (la boucle A1111 est gardee derriere __main__)
from gen_30 import BASE, NEG, papier
from mondes import INSECTES, MONDES
import insectes

CKPT = os.path.expanduser(os.environ.get(
    "CKPT", "~/stable-diffusion-webui/models/Stable-diffusion/DreamShaper_8_pruned.safetensors"))
OUT = os.environ.get("OUT", gen_30.OUT)

_pipe = None
_compel = None


def pipe():
    global _pipe, _compel
    if _pipe is None:
        p = StableDiffusionPipeline.from_single_file(
            CKPT, torch_dtype=torch.float16, safety_checker=None,
            config="stable-diffusion-v1-5/stable-diffusion-v1-5")
        p.scheduler = DPMSolverMultistepScheduler.from_config(
            p.scheduler.config, algorithm_type="dpmsolver++", solver_order=2,
            use_karras_sigmas=True)
        p.to("cuda")
        _pipe = p
        _compel = Compel(tokenizer=p.tokenizer, text_encoder=p.text_encoder,
                         truncate_long_prompts=False)
    return _pipe


def txt2img(prompt, negative, seed, width=512, height=2304, steps=30, cfg=7.0):
    p = pipe()
    cond = _compel.build_conditioning_tensor(prompt)
    neg = _compel.build_conditioning_tensor(negative)
    cond, neg = _compel.pad_conditioning_tensors_to_same_length([cond, neg])
    gen = torch.Generator("cpu").manual_seed(seed)
    latents = torch.randn((1, 4, height // 8, width // 8), generator=gen,
                          device="cpu", dtype=torch.float32).to("cuda", torch.float16)
    return p(prompt_embeds=cond, negative_prompt_embeds=neg, latents=latents,
             num_inference_steps=steps, guidance_scale=cfg,
             width=width, height=height).images[0]


if __name__ == "__main__":
    voulus = set(sys.argv[1:])
    os.makedirs(OUT, exist_ok=True)
    for i, (cle, nom, fleur, palette, (rvb, _teinte)) in enumerate(MONDES):
        if voulus and cle not in voulus:
            continue
        cible = os.path.join(OUT, f"branche-{cle}.webp")
        if not voulus and os.path.exists(cible):
            print("deja la", cle, flush=True); continue
        im = txt2img(BASE.format(fleur=fleur, palette=palette), NEG, 1000 + i * 13)
        im = papier(im.transpose(Image.FLIP_TOP_BOTTOM), rvb)   # les fleurs doivent tomber
        if cle in INSECTES:                                      # 51 et suivants : voir insectes.py
            im = insectes.poser(im, int(cle), rvb, INSECTES[cle], txt2img)
        im.save(cible, "WEBP", quality=78, method=6)
        print(f"ok {cle} {nom}  {os.path.getsize(cible)//1024} Ko", flush=True)
