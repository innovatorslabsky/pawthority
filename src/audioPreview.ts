// Debug-only (loaded by main.ts when ?debug=1 or in dev): lets tests inspect the audio engine and
// render the music + effects offline, so loudness / ducking can be measured and a WAV exported.

import { audioState, getBus, playSfx, setMuted, type SfxKind } from './audio';
import { LOOP_SECONDS, LOOP_STEPS, STEP, createMusicGraph, music, scheduleStep } from './music';

export interface PreviewResult {
  rate: number;
  seconds: number;
  /** 16-bit little-endian mono PCM, base64. */
  pcm16: string;
}

/** Renders `seconds` of the music loop with the given effects mixed in, through the real bus. */
export async function renderPreview(seconds: number, events: Array<[number, SfxKind]>, withMusic = true): Promise<PreviewResult> {
  const rate = 44100;
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate);
  const bus = getBus(ctx, false);
  if (withMusic) {
    const graph = createMusicGraph(ctx, bus.musicIn);
    for (let i = 0; i * STEP < seconds; i++) scheduleStep(ctx, graph, i * STEP, i % LOOP_STEPS);
  }
  for (const [t, kind] of [...events].sort((a, b) => a[0] - b[0])) playSfx(kind, ctx, bus, t);
  const buf = await ctx.startRendering();
  const data = buf.getChannelData(0);
  const bytes = new Uint8Array(data.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < data.length; i++) {
    const v = Math.max(-1, Math.min(1, data[i]!));
    view.setInt16(i * 2, Math.round(v * 32767), true);
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { rate, seconds, pcm16: btoa(bin) };
}

export const audioDebug = { music, audioState, setMuted, renderPreview, LOOP_SECONDS };
