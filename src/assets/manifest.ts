// Single place that maps game concepts -> visuals. Scene code never contains an
// image path or texture key: it asks this file.
//
// Sprite pipeline (see docs/art/SPRITE_SPEC.md):
//   public/assets/pets/<name>.png  ->  listed below  ->  loaded by BootScene.
// Until the real PNGs exist, SPRITES_AVAILABLE stays false and every pet is drawn
// with the placeholder (circle + ears + letter). Flip it to true once
// `npm run sprites:check` reports all files OK.

import type { Accessory, Species } from '../data/rules';

export const SPRITES_AVAILABLE = false;

export type Expression = 'neutral' | 'worried';
export type EarStyle = 'pointy' | 'floppy' | 'tall';

export interface PlaceholderSpec {
  kind: 'placeholder';
  letter: string;
  color: number;
  ears: EarStyle;
}

export interface ImageSpec {
  kind: 'image';
  /** Texture key. */
  key: string;
  /** URL relative to the page (base is './'). */
  url: string;
}

export type VisualSpec = PlaceholderSpec | ImageSpec;

/** Pet art is authored at 2x. Logical (on-screen) size of one pet sprite: */
export const PET_FRAME = { w: 240, h: 320 } as const;
/** Pixel size of every pet base / accessory PNG (2x the logical frame). */
export const PET_PNG = { w: PET_FRAME.w * 2, h: PET_FRAME.h * 2 } as const;
/** Pixel size of the rule-banner species icons. */
export const ICON_PNG = { w: 256, h: 256 } as const;

const PLACEHOLDERS: Record<Species, PlaceholderSpec> = {
  cat: { kind: 'placeholder', letter: 'C', color: 0xf2a65a, ears: 'pointy' },
  dog: { kind: 'placeholder', letter: 'D', color: 0xc08a5b, ears: 'floppy' },
  rabbit: { kind: 'placeholder', letter: 'R', color: 0xe8e2f0, ears: 'tall' },
};

export const SPECIES_LIST: readonly Species[] = ['cat', 'dog', 'rabbit'];
export const EXPRESSIONS: readonly Expression[] = ['neutral', 'worried'];
/** Accessories that have an overlay layer ('none' has no art). */
export const LAYERED_ACCESSORIES: readonly Exclude<Accessory, 'none'>[] = ['hat', 'bow', 'collar'];

const baseImage = (s: Species, e: Expression): ImageSpec => ({
  kind: 'image',
  key: `pet-${s}-${e}`,
  url: `assets/pets/${s}-${e}.png`,
});

const accessoryImage = (s: Species, a: Exclude<Accessory, 'none'>): ImageSpec => ({
  kind: 'image',
  key: `acc-${s}-${a}`,
  url: `assets/pets/${s}-${a}.png`,
});

const iconImage = (s: Species): ImageSpec => ({
  kind: 'image',
  key: `icon-${s}`,
  url: `assets/pets/icon-${s}.png`,
});

/** Visual for a pet's body in a given expression (placeholder until sprites exist). */
export function petBase(species: Species, expression: Expression): VisualSpec {
  return SPRITES_AVAILABLE ? baseImage(species, expression) : PLACEHOLDERS[species];
}

/** Overlay layer for an accessory, or null (none / sprites not available yet). */
export function accessoryLayer(species: Species, accessory: Accessory): ImageSpec | null {
  if (!SPRITES_AVAILABLE || accessory === 'none') return null;
  return accessoryImage(species, accessory);
}

/** Icons shown in the rule banner, keyed by Rule.icon. */
export const RULE_ICONS: Record<string, { species: Species }> = {
  'cats-only': { species: 'cat' },
};

export function ruleIcon(iconKey: string): VisualSpec {
  const species = RULE_ICONS[iconKey]?.species ?? 'cat';
  return SPRITES_AVAILABLE ? iconImage(species) : PLACEHOLDERS[species];
}

/** Every file the sprite set consists of, with its required pixel size. */
export function spriteFiles(): Array<ImageSpec & { w: number; h: number; role: 'base' | 'accessory' | 'icon' }> {
  const out: Array<ImageSpec & { w: number; h: number; role: 'base' | 'accessory' | 'icon' }> = [];
  for (const s of SPECIES_LIST) {
    for (const e of EXPRESSIONS) out.push({ ...baseImage(s, e), ...PET_PNG, role: 'base' });
    for (const a of LAYERED_ACCESSORIES) out.push({ ...accessoryImage(s, a), ...PET_PNG, role: 'accessory' });
    out.push({ ...iconImage(s), ...ICON_PNG, role: 'icon' });
  }
  return out;
}

/** Images the Boot scene must load before the shift starts (none until sprites are available). */
export function allImageSpecs(): ImageSpec[] {
  return SPRITES_AVAILABLE ? spriteFiles().map(({ kind, key, url }) => ({ kind, key, url })) : [];
}
