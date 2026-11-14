// In-memory P0 metrics. Everything here is a no-op unless the URL has ?debug=1,
// and nothing is persisted (no localStorage, no network).

const enabled = new URLSearchParams(window.location.search).get('debug') === '1';

interface ShiftMetrics {
  seed: string;
  /** ms from the first pet appearing to the player's first input (timeouts excluded). */
  msToFirstDecision: number | null;
  correct: number;
  wrong: number;
  timeouts: number;
  strikes: number;
  /** ms from shift start to shift end; null while a shift is running. */
  shiftDurationMs: number | null;
  outcome: 'running' | 'completed' | 'failed';
}

function blank(seed: string): ShiftMetrics {
  return {
    seed,
    msToFirstDecision: null,
    correct: 0,
    wrong: 0,
    timeouts: 0,
    strikes: 0,
    shiftDurationMs: null,
    outcome: 'running',
  };
}

let current: ShiftMetrics = blank('');
let shiftStartedAt = 0;
let firstPetAt: number | null = null;
let replays = 0;
let totalPlayMs = 0;

const now = (): number => performance.now();

export const debug = {
  enabled,

  shiftStart(seed: string): void {
    if (!enabled) return;
    current = blank(seed);
    shiftStartedAt = now();
    firstPetAt = null;
  },

  petShown(): void {
    if (!enabled || firstPetAt !== null) return;
    firstPetAt = now();
  },

  /** `byPlayer` is false for a patience timeout. */
  decision(correct: boolean, byPlayer: boolean): void {
    if (!enabled) return;
    if (correct) current.correct++;
    else current.wrong++;
    if (!byPlayer) current.timeouts++;
    if (byPlayer && current.msToFirstDecision === null && firstPetAt !== null) {
      current.msToFirstDecision = Math.round(now() - firstPetAt);
    }
  },

  strike(total: number): void {
    if (!enabled) return;
    current.strikes = total;
  },

  shiftEnd(failed: boolean): void {
    if (!enabled) return;
    current.shiftDurationMs = Math.round(now() - shiftStartedAt);
    current.outcome = failed ? 'failed' : 'completed';
    totalPlayMs += current.shiftDurationMs;
  },

  replay(): void {
    if (!enabled) return;
    replays++;
  },

  report(): Record<string, unknown> {
    const running = current.shiftDurationMs === null && shiftStartedAt > 0;
    return {
      generatedAt: new Date().toISOString(),
      ...current,
      shiftDurationMs: running ? Math.round(now() - shiftStartedAt) : current.shiftDurationMs,
      replays,
      totalPlayMs: totalPlayMs + (running ? Math.round(now() - shiftStartedAt) : 0),
    };
  },
};

/** Clipboard write with a fallback for non-secure contexts. Resolves true on success. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
