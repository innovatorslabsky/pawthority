// Procedural background music for the booth: a light, cheerful 16-bar loop (C major, 112 BPM)
// played by the same hand-written WebAudio synth as the effects. No audio files.
//
//   bass     sine + soft triangle octave   (root / fifth bounce)
//   strum    three-note triangle chords on the off-beats (ukulele "chick")
//   lead     music-box bell with a dotted-eighth echo (the tune)
//   rhythm   very soft kick, woodblock "tok", shaker
//
// A: C Am F G | C Am F G      B: C Em F G | Am F G G      (then back to A)
// The lead is written so bar 15 leads straight back into bar 0, so the loop is seamless.

import { audioState, bindMusicMute, getBus, playNoise, playTone, type AudioBus } from './audio';

export const BPM = 112;
/** One eighth note, in seconds. */
export const STEP = 60 / BPM / 2;
const BAR_STEPS = 8;
const BARS = 16;
export const LOOP_STEPS = BAR_STEPS * BARS;
export const LOOP_SECONDS = LOOP_STEPS * STEP;

const mtof = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

interface Chord {
  /** Bass root (MIDI). */
  bass: number;
  /** Strum voicing (MIDI), kept close together for smooth voice leading. */
  comp: readonly [number, number, number];
}

const C: Chord = { bass: 48, comp: [55, 60, 64] };
const AM: Chord = { bass: 45, comp: [57, 60, 64] };
const F: Chord = { bass: 41, comp: [57, 60, 65] };
const G: Chord = { bass: 43, comp: [55, 59, 62] };
const EM: Chord = { bass: 52, comp: [55, 59, 64] };

const PROGRESSION: readonly Chord[] = [C, AM, F, G, C, AM, F, G, C, EM, F, G, AM, F, G, G];

/** Lead notes per bar as [eighth-step 0..7, MIDI]. All notes belong to the bar's chord / C major. */
const MELODY: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  // A
  [[0, 76], [1, 79], [2, 84], [4, 79], [6, 76]],
  [[0, 81], [1, 79], [2, 76], [4, 72], [6, 76]],
  [[0, 77], [1, 81], [2, 84], [4, 81], [6, 77]],
  [[0, 79], [1, 83], [2, 79], [4, 74], [6, 79]],
  [[0, 79], [2, 84], [3, 86], [4, 84], [6, 79]],
  [[0, 81], [2, 84], [3, 81], [4, 79], [6, 76]],
  [[0, 77], [1, 79], [2, 81], [3, 84], [4, 81], [6, 77]],
  [[0, 79], [2, 83], [4, 79], [6, 74], [7, 79]],
  // B
  [[0, 84], [2, 79], [3, 76], [4, 79], [6, 84]],
  [[0, 83], [2, 79], [3, 76], [4, 71], [6, 76]],
  [[0, 81], [1, 84], [2, 81], [4, 77], [6, 81]],
  [[0, 83], [2, 79], [3, 74], [4, 79], [6, 83]],
  [[0, 81], [2, 84], [3, 88], [4, 84], [6, 81]],
  [[0, 84], [2, 81], [4, 77], [5, 81], [6, 84]],
  [[0, 83], [1, 81], [2, 79], [4, 74], [6, 79]],
  [[0, 79], [2, 83], [4, 86], [6, 83]],
];

// Bass: [step, semitones above the root, volume]
const BASS_EVEN: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 0.9],
  [3, 7, 0.6],
  [4, 0, 0.8],
  [6, 7, 0.55],
];
const BASS_ODD: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 0.9],
  [2, 12, 0.35],
  [3, 7, 0.6],
  [4, 0, 0.8],
  [7, 7, 0.45],
];

export interface MusicGraph {
  /** Where the lead plays: dry to the bus, plus an echo send. */
  lead: GainNode;
  /** Everything else plays straight into this node. */
  out: AudioNode;
}

export function createMusicGraph(ctx: BaseAudioContext, dest: AudioNode): MusicGraph {
  const lead = ctx.createGain();
  const send = ctx.createGain();
  send.gain.value = 0.32;
  const delay = ctx.createDelay(1);
  delay.delayTime.value = STEP * 3; // dotted-eighth echo, about 0.4 s
  const feedback = ctx.createGain();
  feedback.gain.value = 0.34;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 3200;
  lead.connect(dest);
  lead.connect(send);
  send.connect(delay);
  delay.connect(tone);
  tone.connect(feedback);
  feedback.connect(delay);
  tone.connect(dest);
  return { lead, out: dest };
}

/** Schedules everything that happens on eighth-note `stepIndex` of the loop at time `t`. */
export function scheduleStep(ctx: BaseAudioContext, g: MusicGraph, t: number, stepIndex: number): number {
  const bar = Math.floor(stepIndex / BAR_STEPS) % BARS;
  const s = stepIndex % BAR_STEPS;
  const chord = PROGRESSION[bar]!;
  let notes = 0;

  // Bass.
  for (const [step, semis, vol] of bar % 2 === 0 ? BASS_EVEN : BASS_ODD) {
    if (step !== s) continue;
    const f = mtof(chord.bass + semis);
    playTone(ctx, g.out, t, 'sine', f, f, 0.34, 0.3 * vol);
    playTone(ctx, g.out, t, 'triangle', f * 2, f * 2, 0.2, 0.13 * vol);
    notes++;
  }

  // Strum on the off-beats.
  if (s === 2 || s === 6) {
    chord.comp.forEach((m, i) => {
      const f = mtof(m);
      playTone(ctx, g.out, t + i * 0.009, 'triangle', f, f, 0.18, 0.085);
    });
    notes += 3;
  }

  // Rhythm: kick on 1 and 3, woodblock on 2 and 4, shaker on every eighth.
  if (s === 0 || s === 4) playTone(ctx, g.out, t, 'sine', 140, 52, 0.17, 0.2, 0.002);
  if (s === 2 || s === 6) {
    playTone(ctx, g.out, t, 'sine', 1560, 1180, 0.05, 0.07, 0.001);
    playNoise(ctx, g.out, t, 'bandpass', 3200, 3200, 0.02, 0.03, 1.5);
  }
  playNoise(ctx, g.out, t, 'highpass', 7000, 7000, 0.035, s % 2 === 1 ? 0.045 : 0.028);

  // Lead (music-box bell).
  for (const [step, midi] of MELODY[bar]!) {
    if (step !== s) continue;
    const f = mtof(midi);
    playTone(ctx, g.lead, t, 'sine', f, f, 0.6, 0.15, 0.003);
    playTone(ctx, g.lead, t, 'sine', f * 2, f * 2, 0.32, 0.04, 0.003);
    playTone(ctx, g.lead, t, 'sine', f * 3, f * 3, 0.16, 0.025, 0.002);
    notes++;
  }
  return notes;
}

// ---------------------------------------------------------------- live engine

const LOOKAHEAD = 0.3; // seconds scheduled ahead of the audio clock
const TICK_MS = 50;

class MusicEngine {
  private ctx: AudioContext | null = null;
  private graph: MusicGraph | null = null;
  private bus: AudioBus | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextTime = 0;
  private step = 0;
  private stepsScheduled = 0;

  constructor() {
    bindMusicMute((muted) => {
      if (muted) this.stopTimer();
      else this.tryRun();
    });
  }

  /** Attach to an AudioContext; playback begins as soon as the browser lets it run. */
  ensure(ctx: AudioContext): void {
    if (this.ctx !== ctx) {
      this.stopTimer();
      this.ctx = ctx;
      this.bus = getBus(ctx);
      this.graph = createMusicGraph(ctx, this.bus.musicIn);
      this.step = 0;
      ctx.addEventListener('statechange', () => this.tryRun());
    }
    this.tryRun();
  }

  private tryRun(): void {
    const ctx = this.ctx;
    if (!ctx || this.timer !== null || audioState.muted || ctx.state !== 'running') return;
    this.nextTime = ctx.currentTime + 0.08;
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  private stopTimer(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private tick(): void {
    const ctx = this.ctx;
    const graph = this.graph;
    if (!ctx || !graph) return;
    if (ctx.state !== 'running') {
      this.stopTimer(); // statechange restarts us when the context runs again
      return;
    }
    if (this.nextTime < ctx.currentTime - 0.05) this.nextTime = ctx.currentTime + 0.06; // after a stall
    while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
      scheduleStep(ctx, graph, this.nextTime, this.step);
      this.step = (this.step + 1) % LOOP_STEPS;
      this.nextTime += STEP;
      this.stepsScheduled++;
    }
  }

  stats(): { playing: boolean; ctxState: string; stepsScheduled: number; muted: boolean } {
    return {
      playing: this.timer !== null,
      ctxState: this.ctx?.state ?? 'none',
      stepsScheduled: this.stepsScheduled,
      muted: audioState.muted,
    };
  }
}

export const music = new MusicEngine();
