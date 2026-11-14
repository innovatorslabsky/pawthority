import Phaser from 'phaser';
import type { VisualSpec } from './manifest';

const TWO_PI = Math.PI * 2; // (Phaser.Math.TAU is gone in v4)

/** Builds the visual for a manifest entry. `size` is the body diameter in px. */
export function createVisual(
  scene: Phaser.Scene,
  spec: VisualSpec,
  size: number,
): Phaser.GameObjects.Container {
  const box = scene.add.container(0, 0);
  if (spec.kind === 'image') {
    const img = scene.add.image(0, 0, spec.key);
    img.setScale(size / Math.max(img.width, img.height));
    box.add(img);
    return box;
  }

  const r = size / 2;
  const g = scene.add.graphics();

  // Ears (drawn first so the body overlaps their base).
  g.fillStyle(spec.color, 1);
  g.lineStyle(Math.max(2, r * 0.05), 0x2b2236, 1);
  if (spec.ears === 'pointy') {
    for (const s of [-1, 1]) {
      g.fillTriangle(s * r * 0.25, -r * 0.7, s * r * 0.85, -r * 0.55, s * r * 0.8, -r * 1.25);
      g.strokeTriangle(s * r * 0.25, -r * 0.7, s * r * 0.85, -r * 0.55, s * r * 0.8, -r * 1.25);
    }
  } else if (spec.ears === 'floppy') {
    for (const s of [-1, 1]) {
      g.fillEllipse(s * r * 0.95, -r * 0.2, r * 0.5, r * 0.95);
      g.strokeEllipse(s * r * 0.95, -r * 0.2, r * 0.5, r * 0.95);
    }
  } else {
    for (const s of [-1, 1]) {
      g.fillEllipse(s * r * 0.4, -r * 1.2, r * 0.42, r * 1.1);
      g.strokeEllipse(s * r * 0.4, -r * 1.2, r * 0.42, r * 1.1);
    }
  }

  // Body.
  g.fillCircle(0, 0, r);
  g.beginPath();
  g.arc(0, 0, r, 0, TWO_PI);
  g.strokePath();

  // Eyes.
  g.fillStyle(0x2b2236, 1);
  g.fillCircle(-r * 0.32, -r * 0.25, r * 0.08);
  g.fillCircle(r * 0.32, -r * 0.25, r * 0.08);

  const letter = scene.add
    .text(0, r * 0.28, spec.letter, {
      fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
      fontSize: `${Math.round(r * 0.8)}px`,
      fontStyle: 'bold',
      color: '#2b2236',
    })
    .setOrigin(0.5);

  box.add([g, letter]);
  return box;
}
