# Pet sprite spec (P1) — status: DELIVERED (18/18 in `public/assets/pets/`)

The 18 sprites below were rendered outside this session, approved by Vincent, and are now in the
game (`SPRITES_AVAILABLE = true` in `src/assets/manifest.ts`, `npm run sprites:check` = 18/18 OK).
This document stays as the spec for any re-render or new species. With the flag set to `false`
the game falls back to the old placeholder pets.

> Provenance note: the earlier game's sprite pipeline lives **on Kem's own machine**
> (`~/workspace/game-meo-pho/sprites-3d/`), which this cloud session cannot reach, so I have
> **not** opened its raw / final images. Section 0 below is the process **as Kem described it**,
> not something I verified; the style notes in section 3 come from the P1 brief. The old
> sprites are full-body board-game sprites and cannot be reused here; only the process carries over.
> Every sprite must be rendered **new** (new pose, new expression). Do not reuse any earlier
> game's images, names or UI.

## 0. Pipeline (as reported by Kem) and where this game differs

Reported process for the earlier game: (1) generate a raw image with Kem's image tool in a 3:4
portrait frame; (2) remove the background and normalise to a transparent image with soft
(feathered) edges at a fixed size (finals were 512 x 512 WebP); (3) upload to a temporary link so
the builder could read it (the builder could not read attachments).

Same idea here, with these differences. They follow from this game's layout and from my own spec;
none was checked against Kem's files:

| Step | Earlier game (as reported) | This game |
| --- | --- | --- |
| 1. Generate | 3:4 portrait raw, full-body pet | 3:4 portrait raw, **chest-up** pet behind a counter (prompts in section 4) |
| 2. Cut out | background removed, soft feathered edges | same, **but the bottom edge must stay a hard, fully opaque straight cut** running to the bottom of the canvas. Never feather or fade it: the counter hides it, and a soft bottom edge shows a gap and fails `npm run sprites:check` |
| 2. Size | 512 x 512 square WebP | **480 x 640 portrait PNG** (crop / pad, never stretch). Convert WebP to PNG if the tool outputs WebP (lossless, alpha kept), e.g. `python3 -c "from PIL import Image; Image.open('in.webp').save('out.png')"` |
| 2. Same silhouette | idle and happy were separate images (their silhouettes did not have to match) | `neutral` and `worried` of one species **must have the same silhouette**. Make `worried` by editing the neutral image (not a fresh generation). After the cut-out, if the outlines differ by a few pixels, apply the **neutral alpha channel to the worried image** so both share one outline. This is my suggestion, not part of the earlier process |
| 3. Hand-off | upload to a temp link | no upload needed: put the 18 files in `public/assets/pets/` (commit them to the branch, or attach them in the chat), then `npm run sprites:check` |

Open questions for Kem (I could not answer them without the files): which cut-out tool and what
feather radius gave the good soft edge; how large the raw images were before the 512 normalise;
whether the finals were cropped tight or padded with margin. Answers go into this section.

## 1. What to deliver (18 PNG files)

All files go in `public/assets/pets/`. PNG, RGBA, **transparent background**.

| Files | Count | Pixel size | Notes |
| --- | --- | --- | --- |
| `cat-neutral.png` `cat-worried.png` `dog-neutral.png` `dog-worried.png` `rabbit-neutral.png` `rabbit-worried.png` | 6 | **480 × 640** | body + face, one per species x expression |
| `<species>-hat.png` `<species>-bow.png` `<species>-collar.png` (species = cat, dog, rabbit) | 9 | **480 × 640** | accessory layer only, same canvas as the body |
| `icon-cat.png` `icon-dog.png` `icon-rabbit.png` | 3 | **256 × 256** | head icon for the rule banner |

Why 480 x 640: the pet is shown at 240 x 320 on screen; the files are 2x so they stay sharp
on retina. The game stacks every layer at the same position, so **all 480 x 640 files must
share one canvas and one registration** (the accessory is just painted on that canvas where
it belongs on the body).

## 2. Composition rules (480 x 640 canvas)

- Pet stands **behind a counter**: chest-up view, facing the camera straight on.
- The body runs **to the bottom edge** of the canvas (the counter hides the bottom ~32 px).
  The bottom edge must be fully opaque across the torso. `npm run sprites:check` enforces this.
- Head centred horizontally, head centre around y = 250. Ears may reach the top
  (rabbit ears up to y ~ 10). Keep >= 8 px of transparent margin at the top and sides.
- Torso width at the bottom edge about 320 px (x 80 to 400) so all three species look the same size.
- Soft top-left key light (the window is on the left). No ground shadow, no background, no text.
- `neutral` and `worried` of the same species must have **identical head position and silhouette**
  (within ~4 px) so swapping expression does not make the pet jump.

## 3. Style (shared by every sprite)

Soft, chunky, toy-like 3D render: rounded forms, glossy dark eyes with a clear highlight,
detailed soft fur, gentle subsurface glow, warm lighting, friendly. Original characters:
pick a clear, readable look per species (below), not a copy of any real or fictional character.

| Species | Look (matches the placeholder colours so the species reads at a glance) |
| --- | --- |
| cat | short-haired orange tabby, cream muzzle, two pointed ears |
| dog | caramel-brown short-haired dog, white chest patch, two soft floppy ears |
| rabbit | pale lavender-white rabbit, pink inner ears, two tall ears |

Expressions:

- **neutral**: calm, tiny smile, eyes open looking forward.
- **worried** (shown when the pet is denied): inner eyebrows raised, slightly bigger eyes,
  small wobbly mouth, optional single sweat drop beside the head (inside the canvas).

Accessories (layers, each species):

- **hat**: small round traveller's hat sitting between/behind the ears.
- **bow**: red ribbon bow on the head, to one side.
- **collar**: navy collar with a small gold tag at the neck.

## 4. Prompts (copy, replace the {braces})

Image tools usually cannot output exact sizes: generate at 3:4 portrait, then crop / pad to
exactly 480 x 640 (never stretch). If the tool cannot give a transparent background, ask for a
flat pure-green (#00FF00) background and remove it, then run `npm run sprites:check`.

### 4a. Body sprites (6)

```
Soft chunky toy-like 3D render of a {SPECIES_LOOK}, chest-up view standing behind a counter,
facing the camera straight on, centred. {EXPRESSION}. Glossy dark eyes with a bright highlight,
detailed soft fur, rounded friendly proportions, warm soft light from the upper left,
gentle rim light. The body is cut off by a straight horizontal edge at the very bottom of the
image and fills the full width there. Isolated on a fully transparent background, no ground
shadow, no props, no text. Portrait 3:4. Original character design.
```

`{SPECIES_LOOK}` and `{EXPRESSION}` from section 3. Make `neutral` first, then create `worried`
by **editing the neutral image** (same head position, only the face changes) so the two match.

### 4b. Accessory layers (9)

Use the finished `{species}-neutral.png` as the reference image / base for editing:

```
On this exact image, add only: {ACCESSORY} on the {SPECIES}. Do not change the animal.
Output the accessory ALONE on a fully transparent background, same canvas size and the same
position it has on the animal, same soft 3D toy-like style and lighting. No animal, no
background, no shadow on the canvas.
```

`{ACCESSORY}`: `a small round traveller's hat sitting between the ears` / `a red ribbon bow on the head, to one side` / `a navy collar with a small gold tag at the neck`.
Fallback if the tool cannot isolate it: render the animal wearing the accessory, then compute
the difference against the plain `*-neutral.png` and keep only the changed pixels as the layer.

### 4c. Icons (3)

```
Soft chunky toy-like 3D render of the head only of a {SPECIES_LOOK}, facing the camera,
neutral calm expression, glossy dark eyes, soft fur, centred with ~8% empty margin, fully
transparent background, no text, no shadow. Square 1:1.
```

## 5. Delivery checklist

1. Put the 18 files in `public/assets/pets/`.
2. `npm run sprites:check` must say `18/18 OK` (checks names, exact size, alpha channel, a really
   transparent background, a filled bottom edge, accessory layers that are not full-canvas).
3. Set `SPRITES_AVAILABLE = true` in `src/assets/manifest.ts`. The placeholder letters
   (C / D / R) disappear automatically.
4. `npm run verify` must pass again, then look at the screenshots (play, stamp, denied/worried, result).

## 6. Out of scope here (decision needed later)

The brief mentions disguise accessories (e.g. a rabbit with cat-ear headband, a dog with a
bone tag). The current pet data only has `hat`, `bow`, `collar` (`src/data/rules.ts`, which P1
must not change), so the layers above follow those three. Adding disguise accessories means
adding values to `Accessory` and new layer files; ask for that as a separate task.
