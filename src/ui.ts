import Phaser from 'phaser';

export const W = 540;
export const H = 960;
export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export const COLORS = {
  bg: 0x1b2433,
  panel: 0x243247,
  panelEdge: 0x3a4d6b,
  desk: 0x5b4636,
  green: 0x2fb457,
  greenDark: 0x1d7a3a,
  red: 0xd94a4a,
  redDark: 0x9a2f2f,
  gold: 0xffc83d,
  grey: 0x59606b,
  greyDark: 0x3b4048,
  ink: 0x2b2236,
} as const;

export function hex(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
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
}

export interface Button {
  root: Phaser.GameObjects.Container;
  zone: Phaser.GameObjects.Zone;
  setEnabled(on: boolean): void;
}

/** Big tap target: rounded rect + label, works with touch and mouse. */
export function makeButton(scene: Phaser.Scene, o: ButtonOpts): Button {
  const root = scene.add.container(o.x, o.y);
  const g = scene.add.graphics();
  const draw = (fill: number, shade: number): void => {
    g.clear();
    g.fillStyle(shade, 1);
    g.fillRoundedRect(-o.w / 2, -o.h / 2 + 8, o.w, o.h, 22);
    g.fillStyle(fill, 1);
    g.fillRoundedRect(-o.w / 2, -o.h / 2, o.w, o.h, 22);
  };
  draw(o.color, o.shade);

  const label = scene.add
    .text(0, o.hint ? -12 : 0, o.label, {
      fontFamily: FONT,
      fontSize: `${o.labelSize ?? 40}px`,
      fontStyle: 'bold',
      color: '#ffffff',
    })
    .setOrigin(0.5);
  root.add([g, label]);
  if (o.hint) {
    const hint = scene.add
      .text(0, 32, o.hint, { fontFamily: FONT, fontSize: '20px', color: '#ffffffcc' })
      .setOrigin(0.5);
    root.add(hint);
  }

  const zone = scene.add.zone(o.x, o.y, o.w, o.h).setInteractive({ useHandCursor: true });
  let enabled = true;
  const press = (down: boolean): void => {
    scene.tweens.killTweensOf(root);
    scene.tweens.add({ targets: root, scale: down ? 0.94 : 1, duration: 70 });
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
      if (on) draw(o.color, o.shade);
      else draw(COLORS.grey, COLORS.greyDark);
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
