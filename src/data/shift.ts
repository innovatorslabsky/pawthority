import { ACCESSORIES, SPECIES, TAGS, type PetAttrs, type Rule } from './rules';
import { mulberry32, seedToNumber } from '../rng';

export const SHIFT_LENGTH = 12;
export const MAX_STRIKES = 3;
export const PATIENCE_MS = 4000;
export const SCORE_PER_CORRECT = 10;

export interface Pet extends PetAttrs {
  id: number;
}

function pick<T>(list: readonly T[], r: number): T {
  return list[Math.min(list.length - 1, Math.floor(r * list.length))]!;
}

/**
 * Builds the pets for one shift from a seed. A shift always contains at least
 * 3 pets to let in and 3 to deny, so neither button can win by spamming.
 */
export function buildShift(seed: string, rule: Rule): Pet[] {
  const rng = mulberry32(seedToNumber(seed));
  for (;;) {
    const pets: Pet[] = [];
    for (let i = 0; i < SHIFT_LENGTH; i++) {
      pets.push({
        id: i,
        species: pick(SPECIES, rng()),
        accessory: pick(ACCESSORIES, rng()),
        tag: pick(TAGS, rng()),
      });
    }
    const allowed = pets.filter((p) => rule.allows(p)).length;
    if (allowed >= 3 && SHIFT_LENGTH - allowed >= 3) return pets;
  }
}

export function starsFor(opts: { failed: boolean; strikes: number; correct: number }): number {
  if (opts.failed) return 0;
  if (opts.strikes === 0 && opts.correct >= 11) return 3;
  if (opts.strikes <= 1) return 2;
  return 1;
}
