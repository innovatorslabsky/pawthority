// Runtime "lighting" for the pet sprites. The 18 PNG files are NOT touched: at startup each
// sprite is redrawn once into a canvas with a window-light gradient, a shade where the pet
// meets the counter, and a thin warm rim / dark form edge, then registered under the SAME
// texture key. Every layer of one pet (body + accessory) shares the same canvas coordinates,
// so the gradients line up and accessories stay consistent with the body.
// A soft silhouette shadow for the wall behind the pet is baked from each neutral body.

import Phaser from 'phaser';
import { PET_PNG, SPRITES_AVAILABLE, spriteFiles } from '../assets/manifest';

export const wallShadowKey = (bodyKey: string): string => `wallshadow-${bodyKey}`;

/** Padding (px at half resolution) around the blurred wall shadow. */
const SHADOW_PAD = 14;
export const WALL_SHADOW = { pad: SHADOW_PAD, w: PET_PNG.w / 2 + SHADOW_PAD * 2, h: PET_PNG.h / 2 + SHADOW_PAD * 2 } as const;

type Src = HTMLImageElement | HTMLCanvasElement;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d');
  if (!c) throw new Error('2d context unavailable');
  return [cv, c];
}

/** Only the edge of `src` that is NOT covered by a copy of itself shifted by (dx, dy), tinted. */
function edgeSliver(src: Src, w: number, h: number, dx: number, dy: number, color: string): HTMLCanvasElement {
  const [cv, c] = makeCanvas(w, h);
  c.drawImage(src, 0, 0);
  c.globalCompositeOperation = 'destination-out';
  c.drawImage(src, dx, dy);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  return cv;
}

/**
 * The cut-out sprites carry a faint 1-2 px pale fringe (left over from the light background they were
 * cut from) that shows against the darker wall. Shaving the outermost pixel row at runtime removes it
 * without touching the PNG files: keep a pixel only if its 4 neighbours (1 px away) are also covered.
 */
function erode(src: Src, w: number, h: number): HTMLCanvasElement {
  const [cv, c] = makeCanvas(w, h);
  c.drawImage(src, 0, 0);
  c.globalCompositeOperation = 'destination-in';
  for (const [dx, dy] of [
    [-1.5, 0],
    [1.5, 0],
    [0, -1.5],
    [0, 1.5],
  ] as const) {
    c.drawImage(src, dx, dy);
  }
  return cv;
}

function paintLit(raw: Src, w: number, h: number): HTMLCanvasElement {
  const src = erode(raw, w, h);
  const [cv, c] = makeCanvas(w, h);
  // Slightly punchier colour where the browser supports canvas filters (ignored otherwise).
  c.save();
  if ('filter' in c) c.filter = 'contrast(1.07) saturate(1.1)';
  c.drawImage(src, 0, 0);
  c.restore();

  // Shading, only on the sprite's own pixels.
  c.save();
  c.globalCompositeOperation = 'source-atop';
  const side = c.createLinearGradient(0, 0, w, 0); // window on the left
  side.addColorStop(0, 'rgba(255,228,176,0.22)');
  side.addColorStop(0.5, 'rgba(255,228,176,0)');
  side.addColorStop(1, 'rgba(60,26,6,0.26)');
  c.fillStyle = side;
  c.fillRect(0, 0, w, h);
  const top = c.createLinearGradient(0, 0, 0, h * 0.3);
  top.addColorStop(0, 'rgba(255,244,214,0.12)');
  top.addColorStop(1, 'rgba(255,244,214,0)');
  c.fillStyle = top;
  c.fillRect(0, 0, w, h * 0.3);
  const ground = c.createLinearGradient(0, h * 0.62, 0, h); // contact shade at the counter
  ground.addColorStop(0, 'rgba(40,18,4,0)');
  ground.addColorStop(1, 'rgba(40,18,4,0.42)');
  c.fillStyle = ground;
  c.fillRect(0, h * 0.62, w, h * 0.38);
  c.restore();

  // Rim light (upper-left edge) and form shadow (lower-right edge): pops the pet off the wall.
  c.drawImage(edgeSliver(src, w, h, 6, 5, 'rgba(255,228,168,0.55)'), 0, 0);
  c.drawImage(edgeSliver(src, w, h, -6, -5, 'rgba(70,30,8,0.4)'), 0, 0);
  return cv;
}

/** Soft blurred silhouette (drawn many times, slightly offset, so it needs no canvas filter). */
function paintWallShadow(src: Src): HTMLCanvasElement {
  const hw = PET_PNG.w / 2;
  const hh = PET_PNG.h / 2;
  const [sil, sc] = makeCanvas(hw, hh);
  sc.drawImage(src, 0, 0, hw, hh);
  sc.globalCompositeOperation = 'source-in';
  sc.fillStyle = 'rgb(58,24,6)';
  sc.fillRect(0, 0, hw, hh);
  const [cv, c] = makeCanvas(WALL_SHADOW.w, WALL_SHADOW.h);
  c.globalAlpha = 0.07;
  c.drawImage(sil, SHADOW_PAD, SHADOW_PAD);
  for (const r of [4, 8]) {
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      c.drawImage(sil, SHADOW_PAD + Math.cos(ang) * r, SHADOW_PAD + Math.sin(ang) * r);
    }
  }
  return cv;
}

/** Re-registers every pet body / accessory texture lit, and bakes the wall shadows. Call once, after loading. */
export function lightPetSprites(scene: Phaser.Scene): void {
  if (!SPRITES_AVAILABLE) return;
  for (const f of spriteFiles()) {
    if (f.role === 'icon' || !scene.textures.exists(f.key)) continue;
    const src = scene.textures.get(f.key).getSourceImage() as Src;
    if (src.width !== f.w || src.height !== f.h) continue; // unexpected size: leave it untouched
    if (f.role === 'base' && f.key.endsWith('-neutral')) {
      scene.textures.addCanvas(wallShadowKey(f.key), paintWallShadow(src));
    }
    const lit = paintLit(src, f.w, f.h);
    scene.textures.remove(f.key);
    scene.textures.addCanvas(f.key, lit);
  }
}
