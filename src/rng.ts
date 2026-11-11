// Small seeded RNG (mulberry32) so a seed always produces the same shift.

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function todaySeed(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}${mm}${dd}`;
}

/** Seed string from ?seed=, default today's date YYYYMMDD. */
export function getSeedString(): string {
  const raw = new URLSearchParams(window.location.search).get('seed');
  return raw && raw.trim() !== '' ? raw.trim() : todaySeed();
}

export function seedToNumber(seed: string): number {
  return /^\d+$/.test(seed) ? Number(seed) >>> 0 : hashString(seed);
}
