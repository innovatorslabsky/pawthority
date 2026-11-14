# Stamp Shift (working title)

Fast rule-based decision game: you are a customs officer for pets. A shift is 12 pets;
read the rule in the banner, then **LET IN** or **DENY** before the patience bar runs out.

P0 goal: test one hypothesis — *does fast rule-based deciding keep a player for 3+ minutes?*

> "Stamp Shift" is a placeholder name; the final name is decided later.

## Run

```bash
npm install
npm run dev        # dev server
npm run build      # typecheck + production build into dist/
npm run verify     # build + headless-Chromium playthrough (real keyboard/mouse input)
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
  With debug off nothing renders and nothing is stored.

## Layout

```
src/
  main.ts              game config, scene list
  audio.ts             WebAudio-synth sfx (no audio files)
  debug.ts             ?debug=1 metrics (in memory only)
  rng.ts               seeded RNG + seed helpers
  ui.ts                shared layout constants, button helper
  assets/manifest.ts   concept -> visual mapping (swap placeholders for real sprites here)
  assets/render.ts     builds a visual from a manifest entry
  data/rules.ts        rules = predicates over {species, accessory, tag}
  data/shift.ts        shift generation, scoring constants, star rules
  scenes/              Boot -> Shift -> Result (+ Debug overlay)
scripts/verify.mjs     headless gameplay check
```

## Adding a rule

Append to `RULES` in `src/data/rules.ts` (an `allows(pet)` predicate plus banner text and an icon key).
Scene code does not change. P0 plays only `P0_RULE` (cats only).

## Agent skills

`.agents/skills/` (symlinked into `.claude/skills/`) holds the
[phaser4-gamedev](https://github.com/Yakoub-ai/phaser4-gamedev) skills (`/phaser-playtest` etc.), pinned in `skills-lock.json`.
