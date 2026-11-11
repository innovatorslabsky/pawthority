// Rules are plain data: a predicate over pet attributes. Scenes never hard-code
// a rule; they ask `rule.allows(pet)`. To add a rule, append to RULES.

export type Species = 'cat' | 'dog' | 'rabbit';
export type Accessory = 'none' | 'hat' | 'bow' | 'collar';
export type Tag = 'none' | 'vip' | 'stray';

export const SPECIES: readonly Species[] = ['cat', 'dog', 'rabbit'];
export const ACCESSORIES: readonly Accessory[] = ['none', 'hat', 'bow', 'collar'];
export const TAGS: readonly Tag[] = ['none', 'vip', 'stray'];

export interface PetAttrs {
  species: Species;
  accessory: Accessory;
  tag: Tag;
}

export interface Rule {
  id: string;
  /** Banner text. */
  text: string;
  /** Key into RULE_ICONS in src/assets/manifest.ts. */
  icon: string;
  /** True when a pet matching these attributes must be LET IN. */
  allows: (pet: PetAttrs) => boolean;
}

export const RULES: readonly Rule[] = [
  {
    id: 'cats-only',
    text: 'Let in: CATS only',
    icon: 'cats-only',
    allows: (pet) => pet.species === 'cat',
  },
];

/** P0 plays a single fixed rule. */
export const P0_RULE: Rule = RULES[0]!;
