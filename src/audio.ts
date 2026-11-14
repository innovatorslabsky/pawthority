// P0 sound: tiny WebAudio synth, no audio files, no network, no licences.
// Uses the AudioContext that Phaser's own sound manager creates and unlocks.

import Phaser from 'phaser';

type Wave = OscillatorType;

export class Sfx {
  private ctx: AudioContext | null = null;

  constructor(scene: Phaser.Scene) {
    const mgr = scene.sound;
    if (mgr instanceof Phaser.Sound.WebAudioSoundManager) this.ctx = mgr.context;
  }

  private ready(): AudioContext | null {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return null;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  }

  private tone(
    wave: Wave,
    from: number,
    to: number,
    dur: number,
    vol: number,
    delay = 0,
  ): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** Stamp thunk (correct decision). */
  stamp(): void {
    this.tone('sine', 220, 60, 0.14, 0.5);
    this.tone('triangle', 880, 660, 0.08, 0.12, 0.02);
  }

  /** Buzzer (wrong decision / timeout). */
  wrong(): void {
    this.tone('sawtooth', 150, 90, 0.22, 0.22);
  }

  /** Soft whoosh when a pet arrives. */
  arrive(): void {
    this.tone('sine', 300, 500, 0.08, 0.05);
  }

  win(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.16, 0.2, i * 0.09));
  }

  fail(): void {
    [392, 330, 262].forEach((f, i) => this.tone('triangle', f, f * 0.97, 0.22, 0.2, i * 0.14));
  }
}
