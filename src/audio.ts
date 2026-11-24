// Hand-written WebAudio synth: sound effects + a shared mixer bus. No audio files, no network,
// no dependencies. Uses the AudioContext that Phaser's own sound manager creates and unlocks.
//
// Mixer:   sfx ----------------------------------------> master -> limiter -> out
//          music -> musicIn -> duck (dips on every sfx) -> master
// The music sits well below the effects, and every effect ducks it briefly, so the stamp /
// buzzer / jingles are never drowned out. Mute silences the whole master.

import Phaser from 'phaser';

export type Wave = OscillatorType;

/** Music level before ducking (sfx are 1.0). */
const MUSIC_LEVEL = 0.62;

// ------------------------------------------------------------------ mute state

export const audioState = { muted: false };
const muteListeners = new Set<(muted: boolean) => void>();
let activeBus: AudioBus | null = null;
let onMuteForMusic: ((muted: boolean) => void) | null = null;

export function onMuteChange(fn: (muted: boolean) => void): () => void {
  muteListeners.add(fn);
  return () => muteListeners.delete(fn);
}

/** Registered by the music engine so muting also pauses its scheduler. */
export function bindMusicMute(fn: (muted: boolean) => void): void {
  onMuteForMusic = fn;
}

export function setMuted(on: boolean): void {
  audioState.muted = on;
  activeBus?.setMuted(on);
  onMuteForMusic?.(on);
  muteListeners.forEach((fn) => fn(on));
}

export function toggleMuted(): boolean {
  setMuted(!audioState.muted);
  return audioState.muted;
}

// ------------------------------------------------------------------------ bus

export class AudioBus {
  readonly master: GainNode;
  readonly sfxIn: GainNode;
  readonly musicIn: GainNode;
  private readonly duckGain: GainNode;

  constructor(readonly ctx: BaseAudioContext) {
    this.master = ctx.createGain();
    this.master.gain.value = audioState.muted ? 0 : 1;
    // Safety net against clipping when several sounds stack.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    this.sfxIn = ctx.createGain();
    this.musicIn = ctx.createGain();
    this.musicIn.gain.value = MUSIC_LEVEL;
    this.duckGain = ctx.createGain();
    this.sfxIn.connect(this.master);
    this.musicIn.connect(this.duckGain).connect(this.master);
    this.master.connect(limiter).connect(ctx.destination);
  }

  setMuted(on: boolean): void {
    const g = this.master.gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    g.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.02);
  }

  /** Dip the music for an effect that starts at time `t`. Call in time order. */
  duck(t: number, depth = 0.5, hold = 0.14, release = 0.3): void {
    const g = this.duckGain.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(depth, t, 0.012);
    g.setTargetAtTime(1, t + hold, release / 3);
  }
}

const buses = new WeakMap<BaseAudioContext, AudioBus>();

export function getBus(ctx: BaseAudioContext, live = true): AudioBus {
  let b = buses.get(ctx);
  if (!b) {
    b = new AudioBus(ctx);
    buses.set(ctx, b);
    if (live) activeBus = b;
  }
  return b;
}

// ----------------------------------------------------------------- primitives

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseBuffers.get(ctx);
  if (!b) {
    const len = Math.floor(ctx.sampleRate * 0.6);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    let s = 12345; // fixed seed: offline renders are reproducible
    for (let i = 0; i < len; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      d[i] = (s / 4294967296) * 2 - 1;
    }
    noiseBuffers.set(ctx, b);
  }
  return b;
}

/** One oscillator with a pitch glide and a quick attack / exponential decay. */
export function playTone(
  ctx: BaseAudioContext,
  dest: AudioNode,
  t: number,
  wave: Wave,
  from: number,
  to: number,
  dur: number,
  vol: number,
  attack = 0.004,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(from, t);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(vol, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** Filtered noise burst (slaps, shakers, whooshes). */
export function playNoise(
  ctx: BaseAudioContext,
  dest: AudioNode,
  t: number,
  type: BiquadFilterType,
  f0: number,
  f1: number,
  dur: number,
  vol: number,
  q = 0.8,
): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) filter.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(gain).connect(dest);
  src.start(t);
  src.stop(t + dur + 0.02);
}

// ------------------------------------------------------------------------ sfx

export type SfxKind = 'arrive' | 'slam' | 'stamp' | 'wrong' | 'win' | 'fail';

/** Schedules one effect at time `t` (works on a live or an offline context). */
export function playSfx(kind: SfxKind, ctx: BaseAudioContext, bus: AudioBus, t: number): void {
  const out = bus.sfxIn;
  switch (kind) {
    case 'arrive':
      // Tiny rising "pup" as a pet hops up to the counter.
      playTone(ctx, out, t, 'sine', 300, 520, 0.09, 0.07);
      playTone(ctx, out, t + 0.11, 'sine', 360, 600, 0.08, 0.05);
      break;
    case 'slam':
      // Whoosh as the stamp comes down.
      playNoise(ctx, out, t, 'bandpass', 2600, 520, 0.15, 0.14, 1.1);
      playTone(ctx, out, t, 'sine', 420, 170, 0.12, 0.06);
      break;
    case 'stamp':
      // Impact: low thump + wooden knock + rubber slap.
      playTone(ctx, out, t, 'sine', 190, 46, 0.2, 0.85, 0.002);
      playTone(ctx, out, t, 'triangle', 620, 150, 0.07, 0.3, 0.002);
      playNoise(ctx, out, t, 'lowpass', 1500, 600, 0.09, 0.42, 0.7);
      playTone(ctx, out, t + 0.012, 'square', 940, 640, 0.03, 0.07, 0.002);
      bus.duck(t, 0.42, 0.2, 0.32);
      break;
    case 'wrong':
      playTone(ctx, out, t, 'sawtooth', 150, 90, 0.24, 0.24);
      playTone(ctx, out, t, 'square', 112, 70, 0.22, 0.12);
      bus.duck(t, 0.45, 0.2, 0.3);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => playTone(ctx, out, t + i * 0.09, 'triangle', f, f, 0.2, 0.34));
      bus.duck(t, 0.35, 0.6, 0.5);
      break;
    case 'fail':
      [392, 330, 262].forEach((f, i) => playTone(ctx, out, t + i * 0.14, 'triangle', f, f * 0.97, 0.26, 0.34));
      bus.duck(t, 0.35, 0.6, 0.5);
      break;
  }
}

export class Sfx {
  private ctx: AudioContext | null = null;
  private bus: AudioBus | null = null;

  constructor(scene: Phaser.Scene) {
    const mgr = scene.sound;
    if (mgr instanceof Phaser.Sound.WebAudioSoundManager) {
      this.ctx = mgr.context;
      this.bus = getBus(mgr.context);
    }
  }

  private play(kind: SfxKind): void {
    const ctx = this.ctx;
    if (!ctx || !this.bus || ctx.state === 'closed') return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    if (audioState.muted) return;
    playSfx(kind, ctx, this.bus, ctx.currentTime);
  }

  /** Whoosh as the stamp starts to come down. */
  slam(): void {
    this.play('slam');
  }

  /** Stamp impact (correct decision). */
  stamp(): void {
    this.play('stamp');
  }

  /** Buzzer (wrong decision / timeout). */
  wrong(): void {
    this.play('wrong');
  }

  /** Soft hop sound when a pet arrives. */
  arrive(): void {
    this.play('arrive');
  }

  win(): void {
    this.play('win');
  }

  fail(): void {
    this.play('fail');
  }
}
