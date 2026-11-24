# Pawthority

Fast rule-based decision game: you are a customs officer for pets. A shift is 12 pets;
read the rule in the banner, then **LET IN** or **DENY** before the patience bar runs out.

P0 goal: test one hypothesis — *does fast rule-based deciding keep a player for 3+ minutes?*

> Pawthority is the final name. It was developed under the working title "Stamp Shift", which clashed with an existing game.

## Run

```bash
npm install
npm run dev        # dev server
npm run build      # typecheck + production build into dist/
npm run verify     # build + headless-Chromium playthrough (real keyboard/mouse input)
npm run sprites:check   # validates public/assets/pets/*.png against the manifest
```

Stack: Phaser **4.2.1** (`phaser@^4.2.1`), Vite, TypeScript (strict). Portrait 540x960, Scale FIT + CENTER_BOTH.

## Controls

| Action  | Keyboard        | Touch / mouse |
| ------- | --------------- | ------------- |
| Let in  | Right arrow / D | green button  |
| Deny    | Left arrow / A  | red button    |
| Replay  | Enter / R / Space (result screen) | REPLAY button |

## URL parameters

- `?seed=<text|number>` — same seed = same 12 pets. Default: today's date `YYYYMMDD`.
- `?debug=1` — enables in-memory metrics and the `DBG` button (bottom-left). It opens a panel with
  ms to first decision, correct/wrong, strikes, shift duration and replays, plus **Copy report** (JSON to clipboard).
  The panel is a bottom sheet (banner, HUD and pet stay visible); tap outside it to close it.
  With debug off nothing renders and nothing is stored.

## Layout

```
src/
  main.ts              game config, scene list
  audio.ts             WebAudio synth: sound effects + mixer bus (limiter, music ducking, mute)
  music.ts             procedural background music loop (same synth, no audio files)
  audioPreview.ts      debug-only: offline render of the music/effects for tests and previews
  debug.ts             ?debug=1 metrics (in memory only)
  rng.ts               seeded RNG + seed helpers
  ui.ts                palette, font constant, rubber-stamp button helper
  art/stage.ts         procedural scene art (wall, window, counter, props, certificate), baked once
  art/petlight.ts      runtime lighting for the pet sprites (window light, rim, wall shadow); PNGs untouched
  assets/manifest.ts   concept -> visual mapping, sprite file list, SPRITES_AVAILABLE flag
  assets/render.ts     builds a pet (body + expression + accessory layer) from the manifest
  assets/fonts/        self-hosted Fredoka woff2 + OFL.txt
  data/rules.ts        rules = predicates over {species, accessory, tag}
  data/shift.ts        shift generation, scoring constants, star rules
  scenes/              Boot -> Shift -> Result (+ Debug overlay)
scripts/verify.mjs     headless gameplay check
scripts/check-sprites.mjs   sprite set validator
docs/art/SPRITE_SPEC.md     sprite spec + prompts (the real pet art is still to be rendered)
```

## Art

- **Scene**: cream wall, window, notice board, wooden counter, passports, bell, ink pot and stamp are drawn
  procedurally with Canvas2D into Phaser canvas textures at startup (no image files), then shown as images.
- **UI**: paper-card rule banner, rubber-stamp buttons, certificate-style result screen.
- **Pets**: 18 soft-3D PNG sprites in `public/assets/pets/` (3 species x neutral / worried, 9 accessory
  overlays, 3 rule icons), wired through `src/assets/manifest.ts` (`SPRITES_AVAILABLE`). Validate a set with
  `npm run sprites:check`; spec and prompts in `docs/art/SPRITE_SPEC.md`. With the flag off, placeholders
  (circle + ears + letter) are used.

## Audio

Everything is synthesised with WebAudio at runtime: no audio files, no dependencies, no licences to track.

- **Music** (`src/music.ts`): a light 16-bar loop (C major, 112 BPM, about 34 s): bounce bass, ukulele-style strums,
  a music-box melody with an echo, and a very soft kick / woodblock / shaker. It starts after the first tap or key
  press (browsers do not allow audio before that) and loops for the whole session.
- **Effects** (`src/audio.ts`): stamp whoosh + impact thud, buzzer, hop blips, win / fail jingles.
- **Mix**: music sits well below the effects (about -26 dBFS RMS against effect peaks near 0 dBFS) and ducks by
  about 7 dB for every effect, then recovers within about a second. A limiter prevents clipping.
- **Mute**: speaker button in the bottom-right corner (44x44), or the M key. It mutes music and effects and pauses
  the music scheduler. The setting is kept in memory only (nothing is stored on the device).

## Font

**Fredoka** (weights 500 / 600 / 700, latin subset), SIL Open Font License 1.1, which allows commercial use.
Files are self-hosted in `src/assets/fonts/` with the licence text (`OFL.txt`); no CDN and no external
font requests. Source: the `@fontsource/fredoka` npm package (v5.3.0).

## Adding a rule

Append to `RULES` in `src/data/rules.ts` (an `allows(pet)` predicate plus banner text and an icon key).
Scene code does not change. P0 plays only `P0_RULE` (cats only).

## Agent skills

`.agents/skills/` (symlinked into `.claude/skills/`) holds the
[phaser4-gamedev](https://github.com/Yakoub-ai/phaser4-gamedev) skills (`/phaser-playtest` etc.), pinned in `skills-lock.json`.
