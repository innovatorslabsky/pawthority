import Phaser from 'phaser';
import { copyText, debug } from '../debug';
import { COLORS, H, W } from '../ui';

const MONO = 'ui-monospace, Menlo, Consolas, "Courier New", monospace';
const SHEET = { y: 706, h: 206 } as const;
const COPY = { x: 424, y: SHEET.y + SHEET.h / 2, w: 176, h: 64 } as const;

/**
 * Overlay scene, only ever started when the URL has ?debug=1.
 * The panel is a bottom sheet: it leaves the banner, HUD, pet and counter
 * visible. Tap anywhere outside the sheet (or the DBG button) to close it.
 */
export class DebugScene extends Phaser.Scene {
  private sheet!: Phaser.GameObjects.Container;
  private closer!: Phaser.GameObjects.Zone;
  private body!: Phaser.GameObjects.Text;
  private copyLabel!: Phaser.GameObjects.Text;
  private open = false;

  constructor() {
    super('Debug');
  }

  create(): void {
    this.scene.bringToTop();
    this.open = false;

    // Full-screen catcher below the sheet: a tap outside closes the panel and is
    // swallowed, so it cannot trigger a decision underneath.
    this.closer = this.add.zone(W / 2, H / 2, W, H).setInteractive().setDepth(900);
    this.closer.disableInteractive();
    this.closer.on('pointerdown', () => this.setOpen(false));

    // Panel.
    const bg = this.add.rectangle(W / 2, SHEET.y + SHEET.h / 2, W - 16, SHEET.h, COLORS.bg, 1).setStrokeStyle(3, COLORS.panelEdge);
    this.body = this.add.text(24, SHEET.y + 10, '', {
      fontFamily: MONO,
      fontSize: '15px',
      color: '#d7e3f5',
      lineSpacing: 3,
    });
    const copyBg = this.add
      .rectangle(COPY.x, COPY.y, COPY.w, COPY.h, COLORS.green)
      .setStrokeStyle(2, 0xffffff, 0.6);
    this.copyLabel = this.add
      .text(COPY.x, COPY.y, 'Copy report', { fontFamily: MONO, fontSize: '17px', fontStyle: 'bold', color: '#ffffff' })
      .setOrigin(0.5);
    const copyZone = this.add.zone(COPY.x, COPY.y, COPY.w, COPY.h).setInteractive({ useHandCursor: true });
    copyZone.on('pointerdown', () => void this.copy());
    const bgZone = this.add.zone(W / 2, SHEET.y + SHEET.h / 2, W - 16, SHEET.h).setInteractive(); // swallow taps on the sheet
    this.sheet = this.add.container(0, 0, [bg, bgZone, this.body, copyBg, this.copyLabel, copyZone]);
    this.sheet.setDepth(950).setVisible(false);

    // 44x44 toggle button, bottom-left corner.
    const btnBg = this.add.rectangle(0, 0, 44, 44, 0x000000, 0.7).setStrokeStyle(2, 0xffffff, 0.8);
    const btnTxt = this.add
      .text(0, 0, 'DBG', { fontFamily: MONO, fontSize: '14px', fontStyle: 'bold', color: '#ffffff' })
      .setOrigin(0.5);
    const btn = this.add.container(8 + 22, H - 8 - 22, [btnBg, btnTxt]).setDepth(1000);
    const btnZone = this.add.zone(btn.x, btn.y, 44, 44).setInteractive({ useHandCursor: true }).setDepth(1001);
    btnZone.on('pointerdown', () => this.setOpen(!this.open));
  }

  private setOpen(on: boolean): void {
    this.open = on;
    this.sheet.setVisible(on);
    if (on) {
      this.closer.setInteractive();
      this.refresh();
    } else {
      this.closer.disableInteractive();
    }
  }

  private async copy(): Promise<void> {
    const ok = await copyText(JSON.stringify(debug.report(), null, 2));
    this.copyLabel.setText(ok ? 'Copied!' : 'Copy failed');
    this.time.delayedCall(1200, () => this.copyLabel.setText('Copy report'));
  }

  private refresh(): void {
    const r = debug.report() as Record<string, unknown>;
    const sec = (ms: unknown): string => (typeof ms === 'number' ? `${(ms / 1000).toFixed(1)} s` : '-');
    this.body.setText(
      [
        `seed          ${String(r.seed)}`,
        `outcome       ${String(r.outcome)}`,
        `1st decision  ${r.msToFirstDecision === null ? '-' : `${String(r.msToFirstDecision)} ms`}`,
        `correct       ${String(r.correct)}`,
        `wrong         ${String(r.wrong)} (timeouts ${String(r.timeouts)})`,
        `strikes       ${String(r.strikes)}`,
        `shift time    ${sec(r.shiftDurationMs)}`,
        `replays       ${String(r.replays)}`,
        `total play    ${sec(r.totalPlayMs)}`,
      ].join('\n'),
    );
  }

  override update(): void {
    if (this.open) this.refresh();
  }
}
