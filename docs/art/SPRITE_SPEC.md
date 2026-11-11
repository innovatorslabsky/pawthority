# Pet sprite spec (P1) — status: NOT DELIVERED, needs Vincent

The game is wired for real pet sprites but **no sprite exists yet**: this session has
no image-rendering step I can trust to produce a consistent set of transparent 3D PNGs,
and I did not fake any. Until the 18 files below exist, the game uses the old placeholder
pets (`SPRITES_AVAILABLE = false` in `src/assets/manifest.ts`).

> Provenance note: the style notes below come from the P1 brief and from the build notes
> that mention glossy eyes and detailed fur. I did **not** find a step-by-step sprite
> procedure in any note I could read, so this is a spec written from the brief, not a copy
> of an earlier procedure. Vincent / Kem: if an earlier procedure exists, apply it to the
> prompts below. Every sprite must be rendered **new** (new pose, new expression). Do not
> reuse any earlier game's images, names or UI.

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
