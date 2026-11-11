import Phaser from 'phaser';
import { debug } from '../debug';
import { COLORS, FONT, H, W, hex, makeButton, starPoints } from '../ui';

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
    this.cameras.main.setBackgroundColor(COLORS.bg);

    this.add
      .text(W / 2, 110, d.failed ? 'SHIFT FAILED' : 'SHIFT COMPLETE', {
        fontFamily: FONT,
        fontSize: '48px',
        fontStyle: 'bold',
        color: d.failed ? hex(COLORS.red) : '#ffffff',
      })
      .setOrigin(0.5);

    // Stars (3 slots, filled ones in gold).
    const g = this.add.graphics();
    for (let i = 0; i < 3; i++) {
      const on = i < d.stars;
      const cx = W / 2 + (i - 1) * 130;
      const cy = 250;
      const pts = starPoints(56, 24).map((p) => new Phaser.Math.Vector2(p.x + cx, p.y + cy));
      g.fillStyle(on ? COLORS.gold : COLORS.panel, 1);
      g.fillPoints(pts, true);
      g.lineStyle(5, on ? 0xb98a00 : COLORS.panelEdge, 1);
      g.strokePoints(pts, true);
    }

    // Stats.
    const rows: Array<[string, string]> = [
      ['Score', String(d.score)],
      ['Correct', `${d.correct} / ${d.total}`],
      ['Strikes', `${d.strikes} / 3`],
      ['Best streak', String(d.bestStreak)],
    ];
    const panel = this.add.graphics();
    panel.fillStyle(COLORS.panel, 1);
    panel.fillRoundedRect(50, 350, W - 100, 250, 20);
    rows.forEach(([k, v], i) => {
      const y = 392 + i * 58;
      this.add.text(80, y, k, { fontFamily: FONT, fontSize: '28px', color: '#9fb2cc' }).setOrigin(0, 0.5);
      this.add
        .text(W - 80, y, v, { fontFamily: FONT, fontSize: '34px', fontStyle: 'bold', color: '#ffffff' })
        .setOrigin(1, 0.5);
    });

    makeButton(this, {
      x: W / 2,
      y: 700,
      w: 400,
      h: 110,
      color: COLORS.green,
      shade: COLORS.greenDark,
      label: 'REPLAY',
      hint: 'Enter / R',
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
      onPress: () => this.say('Next shift: coming soon'),
    });

    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-ENTER', () => this.replay());
      kb.on('keydown-R', () => this.replay());
      kb.on('keydown-SPACE', () => this.replay());
    }
  }

  private replay(): void {
    debug.replay();
    this.scene.start('Shift');
  }

  private say(msg: string): void {
    this.toast?.destroy();
    const t = this.add
      .text(W / 2, H - 40, msg, { fontFamily: FONT, fontSize: '22px', color: '#ffffff' })
      .setOrigin(0.5)
      .setAlpha(0);
    this.toast = t;
    this.tweens.add({ targets: t, alpha: 1, duration: 120, yoyo: true, hold: 1100, onComplete: () => t.destroy() });
  }
}
