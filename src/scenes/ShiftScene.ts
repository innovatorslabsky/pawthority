import Phaser from 'phaser';
import { Sfx } from '../audio';
import { PET_VISUALS, RULE_ICONS } from '../assets/manifest';
import { createVisual } from '../assets/render';
import { P0_RULE } from '../data/rules';
import {
  MAX_STRIKES,
  PATIENCE_MS,
  SCORE_PER_CORRECT,
  buildShift,
  starsFor,
  type Pet,
} from '../data/shift';
import { debug } from '../debug';
import { getSeedString } from '../rng';
import { COLORS, FONT, H, W, hex, makeButton } from '../ui';

type State = 'idle' | 'entering' | 'waiting' | 'resolving' | 'done';
type Decision = 'in' | 'deny' | 'timeout';

const PET_Y = 470;
const PET_SIZE = 220;
const ENTER_MS = 300;
const RESOLVE_MS = 260; // time the stamp / flash stays visible
const EXIT_MS = 170;

const BAR_X = 60;
const BAR_Y = 690;
const BAR_W = W - 120;
const BAR_H = 22;

export class ShiftScene extends Phaser.Scene {
  private rule = P0_RULE;
  private pets: Pet[] = [];
  private index = -1;
  private state: State = 'idle';
  private patienceLeft = PATIENCE_MS;

  private score = 0;
  private strikes = 0;
  private streak = 0;
  private bestStreak = 0;
  private correct = 0;

  private sfx!: Sfx;
  private petRoot: Phaser.GameObjects.Container | null = null;
  private flash!: Phaser.GameObjects.Rectangle;
  private bar!: Phaser.GameObjects.Rectangle;
  private scoreText!: Phaser.GameObjects.Text;
  private streakText!: Phaser.GameObjects.Text;
  private countText!: Phaser.GameObjects.Text;
  private strikeGfx!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Shift');
  }

  create(): void {
    this.rule = P0_RULE;
    const seed = getSeedString();
    this.pets = buildShift(seed, this.rule);
    this.index = -1;
    this.state = 'idle';
    this.patienceLeft = PATIENCE_MS;
    this.score = this.strikes = this.streak = this.bestStreak = this.correct = 0;
    this.petRoot = null;
    this.sfx = new Sfx(this);

    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.buildBanner();
    this.buildStage();
    this.buildHud();
    this.buildPatienceBar();
    this.buildButtons();
    this.buildKeys();

    // Red "wrong" flash sits above everything in this scene.
    this.flash = this.add.rectangle(W / 2, H / 2, W, H, 0xff2020, 1).setAlpha(0).setDepth(100);

    debug.shiftStart(seed);
    this.nextPet();
  }

  // ---------------------------------------------------------------- layout

  private buildBanner(): void {
    const g = this.add.graphics();
    g.fillStyle(COLORS.panel, 1);
    g.fillRect(0, 0, W, 130);
    g.fillStyle(COLORS.panelEdge, 1);
    g.fillRect(0, 128, W, 4);

    const icon = createVisual(this, RULE_ICONS[this.rule.icon] ?? PET_VISUALS.cat, 64);
    icon.setPosition(64, 74);
    this.add.existing(icon);

    this.add
      .text(122, 32, "TODAY'S RULE", { fontFamily: FONT, fontSize: '16px', color: '#9fb2cc' })
      .setOrigin(0, 0.5);
    this.add
      .text(122, 78, this.rule.text, {
        fontFamily: FONT,
        fontSize: '38px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0, 0.5);
  }

  private buildStage(): void {
    const g = this.add.graphics();
    // Booth desk the pets wait behind.
    g.fillStyle(COLORS.desk, 1);
    g.fillRoundedRect(20, 590, W - 40, 70, 16);
    g.fillStyle(0x7a5f49, 1);
    g.fillRoundedRect(20, 590, W - 40, 16, { tl: 16, tr: 16, bl: 0, br: 0 });
  }

  private buildHud(): void {
    this.scoreText = this.add.text(24, 148, 'SCORE 0', {
      fontFamily: FONT,
      fontSize: '30px',
      fontStyle: 'bold',
      color: '#ffffff',
    });
    this.streakText = this.add.text(24, 188, 'STREAK 0', {
      fontFamily: FONT,
      fontSize: '22px',
      color: hex(COLORS.gold),
    });
    this.countText = this.add
      .text(W / 2, 164, '', { fontFamily: FONT, fontSize: '26px', color: '#9fb2cc' })
      .setOrigin(0.5);
    this.strikeGfx = this.add.graphics();
    this.drawStrikes();
  }

  private drawStrikes(): void {
    const g = this.strikeGfx;
    g.clear();
    const size = 36;
    const gap = 8;
    const startX = W - 24 - (MAX_STRIKES * size + (MAX_STRIKES - 1) * gap);
    for (let i = 0; i < MAX_STRIKES; i++) {
      const x = startX + i * (size + gap);
      const y = 150;
      const hit = i < this.strikes;
      g.fillStyle(hit ? COLORS.red : COLORS.panel, 1);
      g.fillRoundedRect(x, y, size, size, 8);
      g.lineStyle(3, hit ? 0xffffff : COLORS.panelEdge, 1);
      g.strokeRoundedRect(x, y, size, size, 8);
      if (hit) {
        g.lineStyle(5, 0xffffff, 1);
        g.lineBetween(x + 10, y + 10, x + size - 10, y + size - 10);
        g.lineBetween(x + size - 10, y + 10, x + 10, y + size - 10);
      }
    }
  }

  private updateHud(): void {
    this.scoreText.setText(`SCORE ${this.score}`);
    this.streakText.setText(`STREAK ${this.streak}`);
    this.countText.setText(`${Math.min(this.index + 1, this.pets.length)} / ${this.pets.length}`);
    this.drawStrikes();
  }

  private buildPatienceBar(): void {
    const g = this.add.graphics();
    g.fillStyle(COLORS.panel, 1);
    g.fillRoundedRect(BAR_X - 6, BAR_Y - 6, BAR_W + 12, BAR_H + 12, 14);
    this.bar = this.add.rectangle(BAR_X, BAR_Y, BAR_W, BAR_H, COLORS.green).setOrigin(0, 0);
  }

  private buildButtons(): void {
    const w = 225;
    const h = 130;
    const y = 830;
    makeButton(this, {
      x: 30 + w / 2,
      y,
      w,
      h,
      color: COLORS.red,
      shade: COLORS.redDark,
      label: 'DENY',
      hint: '← / A',
      onPress: () => this.decide('deny'),
    });
    makeButton(this, {
      x: W - 30 - w / 2,
      y,
      w,
      h,
      color: COLORS.green,
      shade: COLORS.greenDark,
      label: 'LET IN',
      hint: '→ / D',
      onPress: () => this.decide('in'),
    });
  }

  private buildKeys(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    kb.on('keydown-RIGHT', () => this.decide('in'));
    kb.on('keydown-D', () => this.decide('in'));
    kb.on('keydown-LEFT', () => this.decide('deny'));
    kb.on('keydown-A', () => this.decide('deny'));
  }

  // ------------------------------------------------------------------ flow

  private nextPet(): void {
    this.index++;
    this.updateHud();
    const pet = this.pets[this.index]!;

    const root = this.add.container(W + 260, PET_Y);
    root.add(createVisual(this, PET_VISUALS[pet.species], PET_SIZE));
    this.petRoot = root;
    this.patienceLeft = PATIENCE_MS;
    this.drawBar();
    this.state = 'entering';
    debug.petShown();
    this.sfx.arrive();

    this.tweens.add({
      targets: root,
      x: W / 2,
      duration: ENTER_MS,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (this.state === 'entering') this.state = 'waiting';
      },
    });
  }

  private decide(d: Decision): void {
    if (this.state !== 'entering' && this.state !== 'waiting') return;
    this.resolve(d);
  }

  private resolve(d: Decision): void {
    const root = this.petRoot;
    if (!root) return;
    const pet = this.pets[this.index]!;
    const letIn = d === 'in';
    const byPlayer = d !== 'timeout';
    // A timeout is always wrong, whatever the rule says.
    const right = byPlayer && this.rule.allows(pet) === letIn;

    this.state = 'resolving';
    this.tweens.killTweensOf(root);
    root.x = W / 2;
    debug.decision(right, byPlayer);

    if (right) {
      this.score += SCORE_PER_CORRECT;
      this.correct++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.showStamp(root, letIn);
      this.cameras.main.shake(120, 0.004);
      this.sfx.stamp();
    } else {
      this.strikes++;
      this.streak = 0;
      debug.strike(this.strikes);
      this.flash.setAlpha(0.35);
      this.tweens.add({ targets: this.flash, alpha: 0, duration: 150 });
      this.sfx.wrong();
    }
    this.updateHud();

    const failed = this.strikes >= MAX_STRIKES;
    const last = this.index >= this.pets.length - 1;
    this.time.delayedCall(RESOLVE_MS, () => {
      this.tweens.add({
        targets: root,
        x: letIn ? W + 300 : -300,
        duration: EXIT_MS,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          root.destroy();
          if (this.petRoot === root) this.petRoot = null;
          if (failed || last) this.finish(failed);
          else this.nextPet();
        },
      });
    });
  }

  private showStamp(root: Phaser.GameObjects.Container, letIn: boolean): void {
    const color = letIn ? COLORS.green : COLORS.red;
    const stamp = this.add.container(0, 70);
    const g = this.add.graphics();
    g.lineStyle(8, color, 1);
    g.strokeRoundedRect(-120, -42, 240, 84, 14);
    g.fillStyle(0xffffff, 0.25);
    g.fillRoundedRect(-120, -42, 240, 84, 14);
    const t = this.add
      .text(0, 0, letIn ? 'APPROVED' : 'DENIED', {
        fontFamily: FONT,
        fontSize: '40px',
        fontStyle: 'bold',
        color: hex(color),
      })
      .setOrigin(0.5);
    stamp.add([g, t]);
    stamp.setAngle(-10).setScale(2).setAlpha(0);
    root.add(stamp);
    // Scale 2.0 -> 1.0 in 200 ms.
    this.tweens.add({ targets: stamp, scale: 1, duration: 200, ease: 'Cubic.easeIn' });
    this.tweens.add({ targets: stamp, alpha: 1, duration: 80 });
  }

  private finish(failed: boolean): void {
    this.state = 'done';
    debug.shiftEnd(failed);
    const stars = starsFor({ failed, strikes: this.strikes, correct: this.correct });
    if (failed) this.sfx.fail();
    else this.sfx.win();
    this.scene.start('Result', {
      score: this.score,
      strikes: this.strikes,
      bestStreak: this.bestStreak,
      correct: this.correct,
      total: this.pets.length,
      failed,
      stars,
    });
  }

  // ---------------------------------------------------------------- update

  private drawBar(): void {
    const f = Phaser.Math.Clamp(this.patienceLeft / PATIENCE_MS, 0, 1);
    this.bar.width = Math.max(0, BAR_W * f);
    this.bar.setFillStyle(f > 0.5 ? COLORS.green : f > 0.25 ? COLORS.gold : COLORS.red);
  }

  override update(_time: number, delta: number): void {
    if (this.state !== 'waiting') return;
    this.patienceLeft -= delta;
    this.drawBar();
    if (this.patienceLeft <= 0) this.resolve('timeout');
  }
}
