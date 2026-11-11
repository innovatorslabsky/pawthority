import Phaser from 'phaser';
import { copyText, debug } from '../debug';
import { COLORS, FONT, H, W } from '../ui';

/** Overlay scene, only ever started when the URL has ?debug=1. */
export class DebugScene extends Phaser.Scene {
  private panel!: Phaser.GameObjects.Container;
  private body!: Phaser.GameObjects.Text;
  private copyLabel!: Phaser.GameObjects.Text;
  private open = false;

  constructor() {
    super('Debug');
  }

  create(): void {
    this.scene.bringToTop();

    // 44x44 toggle button, bottom-left corner.
    const btnBg = this.add.rectangle(0, 0, 44, 44, 0x000000, 0.7).setStrokeStyle(2, 0xffffff, 0.8);
    const btnTxt = this.add
      .text(0, 0, 'DBG', { fontFamily: FONT, fontSize: '14px', fontStyle: 'bold', color: '#ffffff' })
      .setOrigin(0.5);
    const btn = this.add.container(8 + 22, H - 8 - 22, [btnBg, btnTxt]).setDepth(1000);
    const btnZone = this.add.zone(btn.x, btn.y, 44, 44).setInteractive({ useHandCursor: true }).setDepth(1001);
    btnZone.on('pointerdown', () => this.toggle());

    // Panel.
    const pw = W - 60;
    const ph = 520;
    const bg = this.add.rectangle(0, 0, pw, ph, COLORS.bg, 1).setStrokeStyle(3, COLORS.panelEdge);
    this.body = this.add.text(-pw / 2 + 24, -ph / 2 + 24, '', {
      fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
      fontSize: '24px',
      color: '#d7e3f5',
      lineSpacing: 10,
    });
    const copyBg = this.add.rectangle(0, ph / 2 - 56, 260, 64, COLORS.green).setStrokeStyle(2, 0xffffff, 0.6);
    this.copyLabel = this.add
      .text(0, ph / 2 - 56, 'Copy report', { fontFamily: FONT, fontSize: '26px', fontStyle: 'bold', color: '#ffffff' })
      .setOrigin(0.5);
    const copyZone = this.add.zone(0, ph / 2 - 56, 260, 64).setInteractive({ useHandCursor: true });
    copyZone.on('pointerdown', () => void this.copy());
    const bgZone = this.add.zone(0, 0, pw, ph).setInteractive(); // swallow taps behind the panel
    this.panel = this.add.container(W / 2, H / 2 - 40, [bg, bgZone, this.body, copyBg, this.copyLabel, copyZone]);
    this.panel.setDepth(1000).setVisible(false);
  }

  private toggle(): void {
    this.open = !this.open;
    this.panel.setVisible(this.open);
    if (this.open) this.refresh();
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
