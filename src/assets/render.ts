import Phaser from 'phaser';
import type { Accessory, Species } from '../data/rules';
import { PET_TINT } from '../art/stage';
import { wallShadowKey } from '../art/petlight';
import { FONT, bakeGraphics } from '../ui';
import {
  PET_FRAME,
  accessoryLayer,
  petBase,
  type Expression,
  type PlaceholderSpec,
  type VisualSpec,
} from './manifest';

const TWO_PI = Math.PI * 2; // (Phaser.Math.TAU is gone in v4)
const INK = 0x2b2236;

interface Face {
  container: Phaser.GameObjects.Container;
  setExpression(e: Expression): void;
}

/** Draws a placeholder face into `g`, centred on (cx, cy), body diameter `size`. */
function drawPlaceholder(
  g: Phaser.GameObjects.Graphics,
  spec: PlaceholderSpec,
  size: number,
  expression: Expression,
  cx: number,
  cy: number,
): void {
  const r = size / 2;
  g.fillStyle(spec.color, 1);
  g.lineStyle(Math.max(2, r * 0.05), INK, 1);
  // Ears first, so the body overlaps their base.
  if (spec.ears === 'pointy') {
    for (const s of [-1, 1]) {
      const t: [number, number, number, number, number, number] = [
        cx + s * r * 0.25, cy - r * 0.7, cx + s * r * 0.85, cy - r * 0.55, cx + s * r * 0.8, cy - r * 1.25,
      ];
      g.fillTriangle(...t);
      g.strokeTriangle(...t);
    }
  } else if (spec.ears === 'floppy') {
    for (const s of [-1, 1]) {
      g.fillEllipse(cx + s * r * 0.95, cy - r * 0.2, r * 0.5, r * 0.95);
      g.strokeEllipse(cx + s * r * 0.95, cy - r * 0.2, r * 0.5, r * 0.95);
    }
  } else {
    for (const s of [-1, 1]) {
      g.fillEllipse(cx + s * r * 0.4, cy - r * 1.2, r * 0.42, r * 1.1);
      g.strokeEllipse(cx + s * r * 0.4, cy - r * 1.2, r * 0.42, r * 1.1);
    }
  }
  g.fillCircle(cx, cy, r);
  g.beginPath();
  g.arc(cx, cy, r, 0, TWO_PI);
  g.strokePath();

  g.fillStyle(INK, 1);
  if (expression === 'worried') {
    // Bigger eyes, raised inner brows, small frown and a sweat drop.
    g.fillCircle(cx - r * 0.32, cy - r * 0.22, r * 0.1);
    g.fillCircle(cx + r * 0.32, cy - r * 0.22, r * 0.1);
    g.lineStyle(Math.max(3, r * 0.05), INK, 1);
    g.lineBetween(cx - r * 0.52, cy - r * 0.4, cx - r * 0.16, cy - r * 0.55);
    g.lineBetween(cx + r * 0.52, cy - r * 0.4, cx + r * 0.16, cy - r * 0.55);
    g.beginPath();
    g.arc(cx, cy + r * 0.1, r * 0.12, Math.PI * 1.15, Math.PI * 1.85);
    g.strokePath();
    g.fillStyle(0x7fc8f0, 1);
    g.fillEllipse(cx + r * 0.68, cy - r * 0.3, r * 0.14, r * 0.22);
  } else {
    g.fillCircle(cx - r * 0.32, cy - r * 0.25, r * 0.08);
    g.fillCircle(cx + r * 0.32, cy - r * 0.25, r * 0.08);
  }
}

/**
 * Placeholder pet (circle body, ears, letter). Centred on (0,0), diameter `size`.
 * Each species x expression x size is baked to a texture once (static Graphics would
 * otherwise be re-tessellated every frame); only the letter is a live Text.
 */
function placeholderFace(scene: Phaser.Scene, spec: PlaceholderSpec, size: number): Face {
  const r = size / 2;
  const box = scene.add.container(0, 0);
  // Texture bounds: ears reach 1.8r up and 1.3r to each side.
  const tw = Math.ceil(r * 2.7);
  const th = Math.ceil(r * 2.9);
  const ox = tw / 2;
  const oy = r * 1.85;
  const keyFor = (e: Expression): string => `ph-${spec.letter}-${e}-${Math.round(size)}`;
  const ensure = (e: Expression): string => {
    const key = keyFor(e);
    bakeGraphics(scene, key, tw, th, (g) => drawPlaceholder(g, spec, size, e, ox, oy));
    return key;
  };
  const img = scene.add.image(0, 0, ensure('neutral')).setOrigin(ox / tw, oy / th).setTint(PET_TINT);
  const letter = scene.add
    .text(0, r * 0.3, spec.letter, {
      fontFamily: FONT,
      fontSize: `${Math.round(r * 0.8)}px`,
      fontStyle: 'bold',
      color: '#2b2236',
    })
    .setOrigin(0.5);
  box.add([img, letter]);

  return {
    container: box,
    setExpression: (e) => img.setTexture(ensure(e)),
  };
}

/** Icon-sized visual (rule banner). Centred on (0,0). */
export function createVisual(
  scene: Phaser.Scene,
  spec: VisualSpec,
  size: number,
): Phaser.GameObjects.Container {
  if (spec.kind === 'image') {
    const box = scene.add.container(0, 0);
    const img = scene.add.image(0, 0, spec.key);
    img.setScale(size / Math.max(img.width, img.height));
    box.add(img);
    return box;
  }
  return placeholderFace(scene, spec, size).container;
}

export interface PetView {
  /**
   * Bottom-anchored: local (0,0) is where the pet meets the counter top.
   * Scale / bob this container; it never moves the pet sideways.
   */
  container: Phaser.GameObjects.Container;
  setExpression(e: Expression): void;
  /** Texture key of the soft wall-shadow silhouette for this pet, or null (placeholders). */
  wallShadowKey: string | null;
}

const PLACEHOLDER_SIZE = 220;

/** Pets are shown a bit larger than the 240x320 frame so they fill the booth (bottom-anchored, so they stay on the counter). */
export const PET_SCALE = 1.12;
export const PET_DISPLAY = { w: PET_FRAME.w * PET_SCALE, h: PET_FRAME.h * PET_SCALE } as const;

/** Builds one pet: body (+ expression) with an optional accessory layer stacked on top. */
export function createPetView(scene: Phaser.Scene, species: Species, accessory: Accessory): PetView {
  const container = scene.add.container(0, 0);
  const base = petBase(species, 'neutral');

  if (base.kind === 'placeholder') {
    const face = placeholderFace(scene, base, PLACEHOLDER_SIZE);
    // Sit the body so its lowest part tucks behind the counter.
    face.container.setPosition(0, -PLACEHOLDER_SIZE * 0.41);
    container.add(face.container);
    return { container, setExpression: (e) => face.setExpression(e), wallShadowKey: null };
  }

  // Real sprites: every layer shares one canvas size and registration, so the
  // accessory overlay lines up with the body with no per-species offsets.
  const body = scene.add
    .image(0, 0, base.key)
    .setOrigin(0.5, 1)
    .setDisplaySize(PET_DISPLAY.w, PET_DISPLAY.h)
    .setTint(PET_TINT);
  container.add(body);
  const layer = accessoryLayer(species, accessory);
  if (layer) {
    container.add(
      scene.add.image(0, 0, layer.key).setOrigin(0.5, 1).setDisplaySize(PET_DISPLAY.w, PET_DISPLAY.h).setTint(PET_TINT),
    );
  }
  return {
    container,
    setExpression: (e) => {
      const spec = petBase(species, e);
      if (spec.kind === 'image') body.setTexture(spec.key);
    },
    wallShadowKey: wallShadowKey(base.key),
  };
}
