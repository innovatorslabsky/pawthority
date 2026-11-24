import Phaser from 'phaser';
import { CERT, TEX_CERT, TEX_DESK, ensureResultTextures } from '../art/stage';
import { debug } from '../debug';
import { COLORS, CREAM, FONT, H, INK, W, fitText, hex, makeButton, makeMuteButton, starPoints } from '../ui';

export interface ResultData {
  score: number;
  strikes: number;
  bestStreak: number;
  correct: number;
  total: number;
  failed: boolean;
  stars: number;
}

export class ResultScene extends Phaser.Scene {
  private data0!: ResultData;
  private toast: Phaser.GameObjects.Text | null = null;

  constructor() {
    super('Result');
  }

  init(data: ResultData): void {
    this.data0 = data;
  }

  create(): void {
    const d = this.data0;
    this.toast = null;
    this.cameras.main.setBackgroundColor(COLORS.woodDeep);
    ensureResultTextures(this);

    this.add.image(0, 0, TEX_DESK).setOrigin(0, 0);
    // Certificate paper (image includes a margin for its drop shadow).
    this.add.image(W / 2, 20 + CERT.h / 2, TEX_CERT);

    this.add
      .text(W / 2, 74, 'OFFICIAL CUSTOMS REPORT', { fontFamily: FONT, fontSize: '17px', fontStyle: '600', color: INK })
      .setOrigin(0.5)
      .setAlpha(0.6);
    const title = this.add
      .text(W / 2, 114, d.failed ? 'SHIFT FAILED' : 'SHIFT COMPLETE', {
        fontFamily: FONT,
        fontSize: '48px',
        fontStyle: 'bold',
        color: INK,
      })
      .setOrigin(0.5);
    fitText(title, 340);

    // Divider with a small diamond.
    const g = this.add.graphics();
    g.lineStyle(2, COLORS.ink, 0.6);
    g.lineBetween(110, 152, 250, 152);
    g.lineBetween(290, 152, 430, 152);
    g.fillStyle(COLORS.ink, 0.7);
    g.fillPoints(
      [
        new Phaser.Math.Vector2(270, 145),
        new Phaser.Math.Vector2(277, 152),
        new Phaser.Math.Vector2(270, 159),
        new Phaser.Math.Vector2(263, 152),
      ],
      true,
    );

    // Stars: gold when earned, empty paper slots otherwise.
    for (let i = 0; i < 3; i++) {
      const on = i < d.stars;
      const cx = W / 2 + (i - 1) * 118;
      const cy = 232;
      const pts = starPoints(54, 23).map((p) => new Phaser.Math.Vector2(p.x + cx, p.y + cy));
      g.fillStyle(0x000000, on ? 0.2 : 0.08);
      g.fillPoints(
        pts.map((p) => new Phaser.Math.Vector2(p.x + 2, p.y + 4)),
        true,
      );
      g.fillStyle(on ? COLORS.gold : COLORS.paperShade, 1);
      g.fillPoints(pts, true);
      g.lineStyle(5, on ? COLORS.goldDark : COLORS.paperEdge, 1);
      g.strokePoints(pts, true);
    }

    // Stats with dotted leaders, like a ledger line.
    const rows: Array<[string, string]> = [
      ['Score', String(d.score)],
      ['Correct', `${d.correct} / ${d.total}`],
      ['Strikes', `${d.strikes} / 3`],
      ['Best streak', String(d.bestStreak)],
    ];
    const left = 98;
    const right = W - 98;
    rows.forEach(([k, v], i) => {
      const y = 318 + i * 46;
      const kt = this.add
        .text(left, y, k, { fontFamily: FONT, fontSize: '28px', fontStyle: '600', color: INK })
        .setOrigin(0, 0.5);
      const vt = this.add
        .text(right, y, v, { fontFamily: FONT, fontSize: '34px', fontStyle: 'bold', color: INK })
        .setOrigin(1, 0.5);
      g.fillStyle(COLORS.ink, 0.45);
      for (let x = left + kt.width + 12; x < right - vt.width - 12; x += 9) g.fillCircle(x, y + 10, 1.6);
    });

    if (d.failed) this.failedStamp();
    else this.seal();

    makeButton(this, {
      x: W / 2,
      y: 700,
      w: 400,
      h: 110,
      color: COLORS.green,
      shade: COLORS.greenDark,
      label: 'REPLAY',
      hint: 'Enter / R',
      handle: false,
      onPress: () => this.replay(),
    });
    // Placeholder: P0 has a single shift.
    makeButton(this, {
      x: W / 2,
      y: 850,
      w: 400,
      h: 110,
      color: COLORS.grey,
      shade: COLORS.greyDark,
      label: 'NEXT SHIFT',
      handle: false,
      onPress: () => this.say('Next shift: coming soon'),
    });

    makeMuteButton(this);

    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-ENTER', () => this.replay());
      kb.on('keydown-R', () => this.replay());
      kb.on('keydown-SPACE', () => this.replay());
    }
  }

  /** Green wax seal with a star and two ribbon tails. */
  private seal(): void {
    const cx = W / 2;
    const cy = 530;
    const g = this.add.graphics();
    g.fillStyle(0x1c6b3a, 1);
    g.fillPoints(
      [
        new Phaser.Math.Vector2(cx - 22, cy + 18),
        new Phaser.Math.Vector2(cx - 40, cy + 50),
        new Phaser.Math.Vector2(cx - 22, cy + 42),
        new Phaser.Math.Vector2(cx - 8, cy + 52),
        new Phaser.Math.Vector2(cx - 2, cy + 22),
      ],
      true,
    );
    g.fillPoints(
      [
        new Phaser.Math.Vector2(cx + 22, cy + 18),
        new Phaser.Math.Vector2(cx + 40, cy + 50),
        new Phaser.Math.Vector2(cx + 22, cy + 42),
        new Phaser.Math.Vector2(cx + 8, cy + 52),
        new Phaser.Math.Vector2(cx + 2, cy + 22),
      ],
      true,
    );
    g.fillStyle(0x000000, 0.25);
    g.fillCircle(cx + 2, cy + 4, 40);
    g.fillStyle(COLORS.green, 1);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI * 2) / 16;
      g.fillCircle(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34, 8);
    }
    g.fillCircle(cx, cy, 34);
    g.lineStyle(3, 0xfff4d6, 0.75);
    g.strokeCircle(cx, cy, 26);
    g.fillStyle(0xfff4d6, 1);
    g.fillPoints(
      starPoints(17, 7).map((p) => new Phaser.Math.Vector2(p.x + cx, p.y + cy)),
      true,
    );
  }

  /** Big crooked red "FAILED" ink stamp over the lower half of the paper. */
  private failedStamp(): void {
    const box = this.add.container(W / 2, 530).setAngle(-12);
    const g = this.add.graphics();
    g.lineStyle(8, COLORS.red, 0.9);
    g.strokeRoundedRect(-150, -50, 300, 100, 14);
    g.lineStyle(2.5, COLORS.red, 0.9);
    g.strokeRoundedRect(-139, -39, 278, 78, 8);
    const t = this.add
      .text(0, 2, 'FAILED', { fontFamily: FONT, fontSize: '70px', fontStyle: 'bold', color: hex(COLORS.red) })
      .setOrigin(0.5)
      .setAlpha(0.92);
    box.add([g, t]);
  }

  private replay(): void {
    debug.replay();
    this.scene.start('Shift');
  }

  private say(msg: string): void {
    this.toast?.destroy();
    const t = this.add
      .text(W / 2, H - 40, msg, { fontFamily: FONT, fontSize: '22px', fontStyle: '600', color: CREAM })
      .setOrigin(0.5)
      .setAlpha(0);
    this.toast = t;
    this.tweens.add({ targets: t, alpha: 1, duration: 120, yoyo: true, hold: 1100, onComplete: () => t.destroy() });
  }
}
