// Single place that maps game concepts -> visuals. P0 uses drawn placeholders.
// To swap in real art later: change a `placeholder` entry to an `image` entry
// (and put the file under public/assets/). Scene code does not change.

import type { Species } from '../data/rules';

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
  /** URL relative to the page (base is './'), e.g. 'assets/pets/cat.png'. */
  url: string;
}

export type VisualSpec = PlaceholderSpec | ImageSpec;

export const PET_VISUALS: Record<Species, VisualSpec> = {
  cat: { kind: 'placeholder', letter: 'C', color: 0xf2a65a, ears: 'pointy' },
  dog: { kind: 'placeholder', letter: 'D', color: 0xc08a5b, ears: 'floppy' },
  rabbit: { kind: 'placeholder', letter: 'R', color: 0xe8e2f0, ears: 'tall' },
};

/** Icons shown in the rule banner, keyed by Rule.icon. */
export const RULE_ICONS: Record<string, VisualSpec> = {
  'cats-only': PET_VISUALS.cat,
};

/** Every image the Boot scene must load before the shift starts (none in P0). */
export function allImageSpecs(): ImageSpec[] {
  const out: ImageSpec[] = [];
  for (const spec of [...Object.values(PET_VISUALS), ...Object.values(RULE_ICONS)]) {
    if (spec.kind === 'image' && !out.some((s) => s.key === spec.key)) out.push(spec);
  }
  return out;
}
