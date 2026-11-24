import Phaser from 'phaser';
import { audioState, onMuteChange, toggleMuted } from './audio';
import { mulberry32 } from './rng';

export const W = 540;
export const H = 960;
// Self-hosted Fredoka (OFL), see src/assets/fonts. System fonts only as fallback.
export const FONT = '"Fredoka", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

export const COLORS = {
  // Papers and ink
  ink: 0x1f2b4d,
  paper: 0xf6ebcf,
  paperShade: 0xe3d2a4,
  paperEdge: 0xb89c62,
  // Woods
  woodLight: 0xd3a26a,
  woodMid: 0xa8744a,
  woodDark: 0x5a3b28,
  woodDeep: 0x2a1b12,
  // Stamp inks
  green: 0x2f9e57,
  greenDark: 0x1c6b3a,
  red: 0xd2453d,
  redDark: 0x8f2b26,
  gold: 0xffc83d,
  goldDark: 0xb98a00,
  grey: 0x8c8f99,
  greyDark: 0x5c606b,
  // Debug overlay
  bg: 0x1b2433,
  panel: 0x243247,
  panelEdge: 0x3a4d6b,
} as const;

export const INK = '#1f2b4d';
export const CREAM = '#fff4d6';

export function hex(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

/** Shrinks a Text object's font size until it fits `maxW`. */
export function fitText(t: Phaser.GameObjects.Text, maxW: number, minSize = 14): Phaser.GameObjects.Text {
  let size = parseInt(String(t.style.fontSize), 10);
  while (t.width > maxW && size > minSize) {
    size -= 2;
    t.setFontSize(size);
  }
  return t;
}

export interface ButtonOpts {
  x: number;
  y: number;
  w: number;
  h: number;
  color: number;
  shade: number;
  label: string;
  hint?: string;
  onPress: () => void;
  labelSize?: number;
  /** Wooden stamp handle above the face (default true). */
  handle?: boolean;
}

export interface Button {
  root: Phaser.GameObjects.Container;
  zone: Phaser.GameObjects.Zone;
  setEnabled(on: boolean): void;
}

/**
 * Runs `draw` once into a Graphics and bakes it to a texture (Canvas path, so no
 * gradients; fine for flat shapes). Static Graphics are re-tessellated every frame
 * if left on screen, which was measurable in headless software GL.
 */
export function bakeGraphics(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (g: Phaser.GameObjects.Graphics) => void,
): void {
  if (scene.textures.exists(key)) return;
  // Draw into a CanvasTexture's own canvas, then refresh() to upload it to the GPU.
  // (Graphics.generateTexture(key) created textures that rendered partly missing here.)
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) throw new Error(`could not create canvas texture ${key}`);
  const g = scene.make.graphics({}, false);
  draw(g);
  g.generateTexture(tex.canvas, w, h);
  g.destroy();
  tex.refresh();
}

const BTN_PAD = { x: 14, top: 56, top0: 12, bottom: 26 } as const;

/** Bakes one rubber-stamp face (shadow, optional handle, rubber, ink border). */
function bakeButtonFace(
  scene: Phaser.Scene,
  o: ButtonOpts,
  fill: number,
  shade: number,
  grey: boolean,
): { key: string; ox: number; oy: number } {
  const handle = o.handle !== false;
  const top = handle ? BTN_PAD.top : BTN_PAD.top0;
  const tw = o.w + BTN_PAD.x * 2;
  const th = top + o.h + BTN_PAD.bottom;
  const ox = BTN_PAD.x + o.w / 2; // face centre inside the texture
  const oy = top + o.h / 2;
  const key = `btn-${o.w}x${o.h}-${fill.toString(16)}-${handle ? 'h' : 'n'}${grey ? '-off' : ''}`;
  bakeGraphics(scene, key, tw, th, (g) => {
    const hw = o.w / 2;
    const hh = o.h / 2;
    // Soft drop shadow on the desk.
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(ox - hw + 4, oy - hh + 14, o.w, o.h, 22);
    // Wooden handle on a metal ferrule (pokes out above the hit area).
    if (handle) {
      g.fillStyle(0xc9ced6, 1);
      g.fillRoundedRect(ox - 30, oy - hh - 12, 60, 18, 4);
      g.lineStyle(3, COLORS.ink, 1);
      g.strokeRoundedRect(ox - 30, oy - hh - 12, 60, 18, 4);
      g.fillStyle(COLORS.woodMid, 1);
      g.fillRoundedRect(ox - 50, oy - hh - 50, 100, 42, 17);
      g.fillStyle(COLORS.woodLight, 0.85);
      g.fillRoundedRect(ox - 40, oy - hh - 45, 80, 8, 4);
      g.lineStyle(3, COLORS.ink, 1);
      g.strokeRoundedRect(ox - 50, oy - hh - 50, 100, 42, 17);
    }
    // Rubber thickness (darker band under the face).
    g.fillStyle(shade, 1);
    g.fillRoundedRect(ox - hw, oy - hh + 9, o.w, o.h, 22);
    // Face.
    g.fillStyle(fill, 1);
    g.fillRoundedRect(ox - hw, oy - hh, o.w, o.h, 22);
    // Rubber texture: a fixed scatter of light / dark specks.
    const rng = mulberry32(o.w * 31 + o.h);
    for (let i = 0; i < 46; i++) {
      const px = ox - hw + 14 + rng() * (o.w - 28);
      const py = oy - hh + 12 + rng() * (o.h - 24);
      g.fillStyle(rng() > 0.5 ? 0xffffff : 0x000000, 0.1);
      g.fillCircle(px, py, 1 + rng() * 2.2);
    }
    // Ink border + inner ring.
    g.lineStyle(6, COLORS.ink, 1);
    g.strokeRoundedRect(ox - hw, oy - hh, o.w, o.h, 22);
    g.lineStyle(2, 0xfff4d6, 0.6);
    g.strokeRoundedRect(ox - hw + 11, oy - hh + 11, o.w - 22, o.h - 22, 14);
  });
  return { key, ox, oy };
}

/** Rubber-stamp button: wooden handle, ink-bordered rubber face. Touch + mouse. */
export function makeButton(scene: Phaser.Scene, o: ButtonOpts): Button {
  const root = scene.add.container(o.x, o.y);
  // Buttons are deliberately not rotated: rotated images / texts inside them rendered with a
  // corner missing in headless Chromium (software GL) with Phaser 4.2.1.
  const face = scene.add.container(0, 0);
  const art = scene.add.image(0, 0, '__DEFAULT');

  const show = (fill: number, shade: number, grey: boolean): void => {
    const { key, ox, oy } = bakeButtonFace(scene, o, fill, shade, grey);
    const tex = scene.textures.get(key).getSourceImage();
    art.setTexture(key).setOrigin(ox / tex.width, oy / tex.height);
  };
  show(o.color, o.shade, false);
  face.add(art);

  const label = scene.add
    .text(0, 0, o.label, {
      fontFamily: FONT,
      fontSize: `${o.labelSize ?? 42}px`,
      fontStyle: 'bold',
      color: CREAM,
      stroke: INK,
      strokeThickness: 7,
    })
    .setOrigin(0.5);
  face.add(label.setPosition(0, o.hint ? -10 : 0));
  if (o.hint) {
    const hint = scene.add
      .text(0, 0, o.hint, { fontFamily: FONT, fontSize: '20px', fontStyle: '600', color: CREAM })
      .setOrigin(0.5)
      .setAlpha(0.9);
    face.add(hint.setPosition(0, 34));
  }
  root.add(face);

  const zone = scene.add.zone(o.x, o.y, o.w, o.h).setInteractive({ useHandCursor: true });
  let enabled = true;
  const press = (down: boolean): void => {
    scene.tweens.killTweensOf(root);
    scene.tweens.add({ targets: root, scale: down ? 0.94 : 1, y: o.y + (down ? 6 : 0), duration: 70 });
  };
  zone.on('pointerdown', () => {
    if (!enabled) return;
    press(true);
    o.onPress();
  });
  zone.on('pointerup', () => press(false));
  zone.on('pointerout', () => press(false));

  return {
    root,
    zone,
    setEnabled(on: boolean) {
      enabled = on;
      if (on) show(o.color, o.shade, false);
      else show(COLORS.grey, COLORS.greyDark, true);
    },
  };
}

/** Five-point star centred on (0,0). */
export function starPoints(outer: number, inner: number): Phaser.Math.Vector2[] {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  return pts;
}

/**
 * Speaker toggle in the bottom-right corner (44x44 tap target; key M also works). It mutes everything:
 * music and effects. The state lives in memory only (nothing is stored on the device).
 */
export function makeMuteButton(scene: Phaser.Scene): void {
  const size = 44;
  const x = W - 8 - size / 2;
  const y = H - 8 - size / 2;
  const key = (muted: boolean): string => (muted ? 'mute-off' : 'mute-on');
  for (const muted of [false, true]) {
    bakeGraphics(scene, key(muted), 52, 52, (g) => {
      const c = 26;
      g.fillStyle(0x000000, 0.28);
      g.fillRoundedRect(c - 22 + 2, c - 22 + 4, 44, 44, 11);
      g.fillStyle(COLORS.paper, 1);
      g.fillRoundedRect(c - 22, c - 22, 44, 44, 11);
      g.lineStyle(3.5, COLORS.ink, 1);
      g.strokeRoundedRect(c - 22, c - 22, 44, 44, 11);
      // Speaker: small box + cone.
      g.fillStyle(COLORS.ink, 1);
      g.fillRect(c - 13, c - 5, 7, 10);
      g.fillPoints(
        [
          new Phaser.Math.Vector2(c - 7, c - 5),
          new Phaser.Math.Vector2(c + 1, c - 12),
          new Phaser.Math.Vector2(c + 1, c + 12),
          new Phaser.Math.Vector2(c - 7, c + 5),
        ],
        true,
      );
      if (muted) {
        g.lineStyle(4, COLORS.red, 1);
        g.lineBetween(c + 6, c - 7, c + 16, c + 7);
        g.lineBetween(c + 16, c - 7, c + 6, c + 7);
      } else {
        g.lineStyle(3, COLORS.ink, 1);
        for (const r of [7, 12]) {
          g.beginPath();
          g.arc(c + 1, c, r, -0.9, 0.9);
          g.strokePath();
        }
      }
    });
  }
  const img = scene.add.image(x, y, key(audioState.muted)).setDepth(41);
  const zone = scene.add.zone(x, y, size, size).setInteractive({ useHandCursor: true }).setDepth(42);
  zone.on('pointerdown', () => {
    toggleMuted();
  });
  const off = onMuteChange((muted) => img.setTexture(key(muted)));
  const kb = scene.input.keyboard;
  const onKey = (): void => {
    toggleMuted();
  };
  kb?.on('keydown-M', onKey);
  scene.events.once('shutdown', () => {
    off();
    kb?.off('keydown-M', onKey);
  });
}
