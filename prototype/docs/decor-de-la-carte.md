# Map-decor guide

This document explains how the branch art behind the level map is generated, how to regenerate it, and why each styling choice matters.

The short version: each world carries one branch image placed by `.realm::before`, which makes the visual transition land exactly on the world title. The images are generated offline and then post-processed to impose the paper color.

---

## 1. Model

A branch is attached to the world section (`section.realm`), not to the scrolling container (`#map-scroll`). This solves the transition problem: the worlds are all exactly 1605 px tall, so the change from one branch to the next always falls on the border between worlds, exactly where the title is displayed. No dynamic positioning is needed; a CSS `nth-child` rule is enough.

The palette changes every world on a short cycle of 10 hues: pink, violet, blue, sky blue, green, yellow, gold, orange, red, white. One hundred worlds therefore produce exactly ten cycles, and the 100th loops back to the first world's pink.

The source order is kept in sync across three files:

- `tools/mondes.py` — key, name, subject, flower palette, paper colour and hue;
- `REALMS` in `generator/realms.js` — world metadata used by the generator;
- CSS `nth-child` rules — the visual branch ordering.

---

## 2. CSS behavior

```css
.realm::before {
  background-color: var(--papier);
  background-image: var(--branche);
  background-repeat: no-repeat;
  background-size: 100% auto;
  opacity: 0.5;
  mask-image: linear-gradient(180deg, transparent, #000 96px,
                              #000 calc(100% - 96px), transparent);
}
```

Four decisions matter here:

- `no-repeat` and `--papier` fill the remaining height without visible repetition;
- the gradient mask softens the branch edge around the title so the decor fades in and out instead of creating a hard line;
- the artwork is placed in `::before`, not on the main element, so it stays behind the content while still appearing over the parent background;
- `opacity` is used instead of a flat tinted overlay to preserve the calibrated paper colors while keeping the artwork readable.

---

## 3. Image generation

Branches 51 to 100 (and any later one) are drawn on this machine's GPU with
`diffusers`, by `tools/gen_diffusers.py`. Branches 01 to 50 were drawn on a Mac
with Automatic1111 by `tools/gen_30.py`; that Mac is gone, and Automatic1111
cannot be rebuilt here (the `Stability-AI/stablediffusion` repository it clones
was removed). `gen_diffusers.py` reuses `BASE`, `NEG` and `papier()` from
`gen_30.py` and the same settings, so only the engine differs.

```bash
cd prototype
~/diff-env/bin/python tools/gen_diffusers.py            # draws what is missing
~/diff-env/bin/python tools/gen_diffusers.py 52 64      # these two, even if they exist
OUT=/tmp/essai ~/diff-env/bin/python tools/gen_diffusers.py 52   # write elsewhere, to compare
```

About 22 s per image on the RTX A2000. `~/diff-env` holds torch, diffusers,
compel, transformers, pillow and numpy; the model file is
`~/stable-diffusion-webui/models/Stable-diffusion/DreamShaper_8_pruned.safetensors`
(`CKPT=` points elsewhere). An image drawn here is **not** identical to one
Automatic1111 would draw from the same seed: the starting noise is the same, but
long prompts are cut into 75-token blocks at slightly different commas. So never
regenerate a branch between 01 and 50 "to refresh it" — it would come out a
different picture. Rerunning the script for 51–100 does give the same image back, insects included.

The script skips already-generated files, so it is safe to rerun: it only draws
what is missing. To refresh one branch, name it on the command line.

### Adding a branch for a new world

This is the path you take when you add world 71, not a full regeneration.

**1. One row in `tools/mondes.py`,** at the end of `MONDES`:

```python
("71", "Name Shown", "many clearly visible pink X flowers in full bloom, with green leaves",
 "soft rose and blush pink pastel colours with fresh green", ROSE),
```

Five fields: the key (which becomes `branche-71.webp`), the display name, the
subject fed to `{fleur}` in the prompt, the palette fed to `{palette}`, and one
of the ten paper constants. The hue cycle repeats every ten worlds — world 71
comes back to `ROSE`, world 72 to `VIOLET`, and so on — so the constant is
determined by position, not taste.

Write the subject the way rows 51–70 do (see "Making the flowers visible"
below). Rows 01–50 say "small …", which gave the thin, delicate look of the first
thirty worlds; it is also why several of them have almost invisible flowers.
The prompt already asks for a single slender stem with wide empty margins; a
subject that implies mass fights it and the negative prompt has to catch it.

**2. Run the script.** It skips the ones that exist and draws only the new one:

```bash
cd prototype
~/diff-env/bin/python tools/gen_diffusers.py
```

The seed is `1000 + index × 13`, so world 71 gets seed 1910 and the result is
reproducible. If the composition is wrong, change the subject wording rather than
the seed — the seed formula keeps the whole set deterministic.

**3. One CSS rule,** after the existing ones in `styles/main.css`:

```css
.realm:nth-child(71) { --branche: url('../images/branches/branche-71.webp'); --papier: #f8eaee; }
```

`--papier` is the same RGB as the `ROSE`-style constant chosen in step 1, written
as hex. It fills the world's height below the artwork, so a mismatch shows as a
visible seam.

**4. Check the three files agree.** `mondes.py`, `REALMS` in
`generator/realms.js` and the `nth-child` rules are one ordered list split across
three files. A world present in two of them and missing from the third renders
with no branch, or with its neighbour's.

### What `papier()` does, and why it exists

The model paints a vertical gradient into the background — on one ginkgo image it
ran from (232, 213, 180) at the top to (245, 239, 223) at the bottom, 43 points
apart on blue, which reads as two different papers. A flat global shift preserved
that gradient, so the function estimates the background row by row and flattens
it to the target colour, leaving the ink its distance from the paper.

It then fades the last 260 px to the target. That fade does two jobs: it joins the
image to the flat CSS colour that completes the world's height, and it ends a
plant that would otherwise be cut off hard at the bottom edge.

The image is flipped vertically before all this (`FLIP_TOP_BOTTOM`), because the
prompt asks for a stem growing up from the bottom and the map needs it hanging
down.

### Insects (worlds 51 to 100)

From world 51 on, butterflies, bees, dragonflies and ladybugs fly around the
flowers: that is what marks the second half of the map, worlds 51 to 100. They
are **not** in the prompt. Asked for in the prompt they come out about 20 px wide
on a 512 px image, and asking for bigger ones makes them vanish and the flowers
change. So `tools/insectes.py` draws each insect alone on white (same style, a
prompt and a seed per insect, six candidates tried, one kept) and multiplies it
onto the finished branch, so it takes the paper and blends like a touch of
watercolour. Each world gets a large insect near the flowers and a smaller one
lower down (three for the ladybug worlds), placed in the nearest empty spot by
`poser()`, with a rotation seeded by the world number: same input, same image.

Rules for choosing them (the table is `INSECTES` at the bottom of `mondes.py`):

- **Insects follow the flowers' colours**: lilac butterfly on violet worlds, blue
  butterflies and dragonflies on blue and sky-blue ones, a pale green luna moth on
  the green worlds, white butterflies on the white ones. A yellow butterfly on
  violet flowers clashed and was removed.
- **Yellow (bees, bumblebees, yellow butterflies) only on the yellow and gold
  worlds.** Ladybugs keep their natural red and may be added anywhere there is
  green or red; more of them is fine.
- To add an insect: a letter in `SUJETS` and a line in `SPRITES` of `insectes.py`
  (try six seeds, `5001`–`5006`, keep the one with a clean white background), then
  list it in `INSECTES`. A new insect changes nothing in the other worlds.
- Worlds 51 to 100 all have theirs. The arc after that (101 on) is meant to bring a different element, not more insects.

### Making the flowers visible

Worlds 51–70 were drawn with the flowers as the point, not a hint of them. What
the twenty tries taught:

- **"small …" makes flowers vanish.** The model obeys it and the 50 % opacity of
  `.realm::before` finishes the job. Use "many clearly visible X flowers in full
  bloom … with green leaves" (or "large …" for the ones that stayed faint).
- **Pale paper eats pale flowers.** On the sky-blue, green, white and gold papers
  a pale flower disappears (world 50 is the example: nearly invisible). Name a
  saturated colour in the palette — "saturated sky blue and cobalt blue" for
  sky-blue worlds (54, 64), "saturated golden yellow" for gold (57, 67),
  "saturated crimson red" for red (69).
- **White worlds need dark green leaves.** A white flower on near-white paper
  has no contrast; give it "glossy dark green leaves" (60) or green lotus leaves
  with pink-tipped petals (70) so the shape reads.
- **Green worlds are foliage worlds** (5, 15, 25, 35, 45, and 55): a green
  flower on green paper cannot be seen, so 55 is hop leaves on purpose, and 65
  adds pink-blushed edges to its hellebore.
- **Stable Diffusion misdraws exotic species** (31–50: the "orchid" labelled
  Ivory Magnolia, the bird of paradise of 38, 46, 50). Stay with flowers it knows
  well; check the picture, then the name.
- Rows 51–100 in `mondes.py` carry the exact text that produced the kept image.
  Several went through four or five wordings; do not "tidy" a row without
  regenerating and looking at the result.

Recommended settings:

| Setting | Value | Reason |
|---|---|---|
| Model | `DreamShaper_8_pruned` | soft watercolor look |
| Size | 512 × 2304 | matches the world height |
| Steps | 30 | enough without adding visible noise |
| CFG | 7.0 | balanced detail |
| Sampler | DPM++ 2M, Karras (`dpmsolver++`, order 2, Karras sigmas in diffusers) | stable result |
| Seed | `1000 + index × 13` | deterministic output |
| Export | WebP quality 78 | compact and consistent |

---

## 4. Why 2304 px

The selected height emerged from trial and error:

- 768 and 1024 were too short;
- 1792 produced a clean result, but still left a large gap under the artwork;
- 2304 was retained because it covers almost the entire world height with minimal filler, preserving a cleaner composition.

The resulting branch images remain easy to regenerate and keep a consistent style across all worlds.
