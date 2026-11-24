import Phaser from 'phaser';
import { Sfx } from '../audio';
import {
  BAR,
  COUNTER_Y,
  PET_BASE_Y,
  SHADOW_SIZE,
  SHADOW_Y,
  TEX_BG,
  TEX_COUNTER,
  TEX_SHADOW,
  ensureStageTextures,
} from '../art/stage';
import { WALL_SHADOW } from '../art/petlight';
import { ruleIcon } from '../assets/manifest';
import { PET_SCALE, createPetView, createVisual, type PetView } from '../assets/render';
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
import { COLORS, FONT, H, INK, W, bakeGraphics, fitText, hex, makeButton, makeMuteButton } from '../ui';

type State = 'idle' | 'entering' | 'waiting' | 'resolving' | 'done';
type Decision = 'in' | 'deny' | 'timeout';

const ENTER_MS = 300;
const RESOLVE_MS = 260; // time the stamp / flash stays visible
const EXIT_MS = 170;
// The stamp comes down in 170 ms (was 200) so its impact lands with a visible beat before the pet
// leaves; the 260 ms + 170 ms pet turnaround, and so when the next decision is possible, is unchanged.
const STAMP_MS = 170;
/** Where the wall shadow falls relative to the pet: away from the window (right and down). */
const WALL_SHADOW_OFFSET = { x: 14, y: 5 } as const;

const DEPTH = { bg: 0, pet: 10, counter: 20, shadow: 21, bar: 25, stamp: 30, fx: 32, impact: 33, ui: 40, flash: 100 } as const;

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
  private petView: PetView | null = null;
  private stampRoot: Phaser.GameObjects.Container | null = null;
  private stamps!: { approved: Phaser.GameObjects.Container; denied: Phaser.GameObjects.Container };
  private shadow: Phaser.GameObjects.Image | null = null;
  private flash!: Phaser.GameObjects.Rectangle;
  private impact!: Phaser.GameObjects.Rectangle;
  private ring!: Phaser.GameObjects.Image;
  private dots: Phaser.GameObjects.Image[] = [];
  private bar!: Phaser.GameObjects.Graphics;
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
    this.petView = null;
    this.stampRoot = null;
    this.shadow = null;
    this.sfx = new Sfx(this);

    this.cameras.main.setBackgroundColor(COLORS.woodDeep);
    this.buildStage();
    this.buildBanner();
    this.buildHud();
    this.buildPatienceBar();
    this.buildButtons();
    this.buildKeys();
    makeMuteButton(this);
    this.bakeFx();
    this.buildStamps();

    // Cream "impact frame" for the stamp slam, drawn above the booth but below the HUD.
    this.impact = this.add
      .rectangle(W / 2, H / 2, W, H, 0xfff1cf, 1)
      .setAlpha(0)
      .setDepth(DEPTH.impact);

    // Red "wrong" flash sits above everything in this scene.
    this.flash = this.add
      .rectangle(W / 2, H / 2, W, H, 0xff2020, 1)
      .setAlpha(0)
      .setDepth(DEPTH.flash);

    debug.shiftStart(seed);
    this.nextPet();
  }

  // ---------------------------------------------------------------- layout

  private buildStage(): void {
    ensureStageTextures(this);
    this.add.image(0, 0, TEX_BG).setOrigin(0, 0).setDepth(DEPTH.bg);
    // The counter is drawn over the pet's lower body so the pet stands behind it.
    this.add.image(0, COUNTER_Y, TEX_COUNTER).setOrigin(0, 0).setDepth(DEPTH.counter);
  }

  /**
   * The two ink stamps are built once and reused. Creating a Text per decision cost a visible hitch on
   * the first stamp (canvas text texture creation + GPU upload), so they are drawn invisibly for a moment
   * here, while nothing is on screen, to get their textures uploaded ahead of time.
   */
  private buildStamps(): void {
    const make = (letIn: boolean): Phaser.GameObjects.Container => {
      const color = letIn ? COLORS.green : COLORS.red;
      const box = this.add.container(W / 2, PET_BASE_Y - 108).setDepth(DEPTH.stamp).setAngle(-9).setAlpha(0.003);
      const g = this.add.graphics();
      g.fillStyle(0xfff4d6, 0.6);
      g.fillRoundedRect(-128, -44, 256, 88, 14);
      g.lineStyle(8, color, 0.95);
      g.strokeRoundedRect(-128, -44, 256, 88, 14);
      g.lineStyle(2.5, color, 0.95);
      g.strokeRoundedRect(-116, -32, 232, 64, 8);
      const t = this.add
        .text(0, 1, letIn ? 'APPROVED' : 'DENIED', {
          fontFamily: FONT,
          fontSize: '42px',
          fontStyle: 'bold',
          color: hex(color),
        })
        .setOrigin(0.5);
      box.add([g, t]);
      return box;
    };
    this.stamps = { approved: make(true), denied: make(false) };
    // 0.003 alpha is invisible but still rendered, which uploads the textures; hide them after a moment.
    this.time.delayedCall(150, () => {
      this.stamps.approved.setAlpha(0);
      this.stamps.denied.setAlpha(0);
    });
  }

  /** Tiny shared textures for the stamp impact (tinted per use). */
  private bakeFx(): void {
    bakeGraphics(this, 'fx-ring', 140, 140, (g) => {
      g.lineStyle(10, 0xffffff, 1);
      g.strokeCircle(70, 70, 60);
    });
    bakeGraphics(this, 'fx-dot', 16, 16, (g) => {
      g.fillStyle(0xffffff, 1);
      g.fillCircle(8, 8, 7);
    });
    // One ring and eight dots, created once and reused by every impact (nothing is allocated mid-stamp).
    this.ring = this.add.image(0, 0, 'fx-ring').setAlpha(0).setDepth(DEPTH.fx);
    this.dots = Array.from({ length: 8 }, () => this.add.image(0, 0, 'fx-dot').setAlpha(0).setDepth(DEPTH.fx));
  }

  /** Rule shown as a pinned paper card (not rotated: rotated textured objects rendered with a corner missing in headless software GL). */
  private buildBanner(): void {
    const card = this.add.container(W / 2, 80).setDepth(DEPTH.ui);
    const cw = 500;
    const ch = 120;
    const pad = 16;
    const ox = pad + cw / 2; // card centre inside the baked texture
    const oy = pad + ch / 2;
    bakeGraphics(this, 'rule-card', cw + pad * 2, ch + pad * 2, (g) => {
      g.fillStyle(0x000000, 0.28);
      g.fillRoundedRect(ox - cw / 2 + 4, oy - ch / 2 + 8, cw, ch, 14);
      g.fillStyle(COLORS.paper, 1);
      g.fillRoundedRect(ox - cw / 2, oy - ch / 2, cw, ch, 14);
      g.fillStyle(COLORS.paperShade, 0.55);
      g.fillRoundedRect(ox - cw / 2, oy + ch / 2 - 16, cw, 16, { tl: 0, tr: 0, bl: 14, br: 14 });
      g.lineStyle(4, COLORS.ink, 1);
      g.strokeRoundedRect(ox - cw / 2, oy - ch / 2, cw, ch, 14);
      g.lineStyle(1.5, COLORS.ink, 0.45);
      g.strokeRoundedRect(ox - cw / 2 + 8, oy - ch / 2 + 8, cw - 16, ch - 16, 9);
      // Icon badge.
      g.fillStyle(COLORS.paperShade, 1);
      g.fillCircle(ox - 176, oy, 46);
      g.lineStyle(4, COLORS.ink, 1);
      g.strokeCircle(ox - 176, oy, 46);
      // Push pin.
      g.fillStyle(0x000000, 0.25);
      g.fillCircle(ox + 222, oy - 48, 9);
      g.fillStyle(COLORS.red, 1);
      g.fillCircle(ox + 220, oy - 52, 9);
      g.fillStyle(0xffffff, 0.6);
      g.fillCircle(ox + 217, oy - 55, 3);
    });
    card.add(this.add.image(0, 0, 'rule-card'));

    const icon = createVisual(this, ruleIcon(this.rule.icon), 76);
    icon.setPosition(-176, 2);
    card.add(icon);

    card.add(
      this.add
        .text(-112, -33, "TODAY'S RULE", { fontFamily: FONT, fontSize: '17px', fontStyle: '600', color: INK })
        .setOrigin(0, 0.5)
        .setAlpha(0.6),
    );
    const text = this.add
      .text(-112, 8, this.rule.text, { fontFamily: FONT, fontSize: '40px', fontStyle: 'bold', color: INK })
      .setOrigin(0, 0.5);
    fitText(text, 345);
    card.add(text);
  }

  private buildHud(): void {
    this.scoreText = this.add
      .text(26, 154, 'SCORE 0', { fontFamily: FONT, fontSize: '32px', fontStyle: 'bold', color: INK })
      .setDepth(DEPTH.ui);
    this.streakText = this.add
      .text(26, 192, 'STREAK 0', { fontFamily: FONT, fontSize: '22px', fontStyle: '600', color: '#a0521a' })
      .setDepth(DEPTH.ui);
    this.countText = this.add
      .text(W / 2, 172, '', { fontFamily: FONT, fontSize: '26px', fontStyle: '600', color: INK })
      .setOrigin(0.5)
      .setAlpha(0.75)
      .setDepth(DEPTH.ui);
    this.strikeGfx = this.add.graphics().setDepth(DEPTH.ui);
    this.drawStrikes();
  }

  private drawStrikes(): void {
    const g = this.strikeGfx;
    g.clear();
    const size = 38;
    const gap = 8;
    const startX = W - 24 - (MAX_STRIKES * size + (MAX_STRIKES - 1) * gap);
    for (let i = 0; i < MAX_STRIKES; i++) {
      const x = startX + i * (size + gap);
      const y = 150;
      const hit = i < this.strikes;
      g.fillStyle(0x000000, 0.18);
      g.fillRoundedRect(x + 2, y + 4, size, size, 9);
      g.fillStyle(hit ? COLORS.red : COLORS.paper, 1);
      g.fillRoundedRect(x, y, size, size, 9);
      g.lineStyle(3.5, COLORS.ink, 1);
      g.strokeRoundedRect(x, y, size, size, 9);
      if (hit) {
        g.lineStyle(5, 0xfff4d6, 1);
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
    this.bar = this.add.graphics().setDepth(DEPTH.bar);
    this.drawBar();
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
    }).root.setDepth(DEPTH.ui);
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
    }).root.setDepth(DEPTH.ui);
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

    const root = this.add.container(W + 260, PET_BASE_Y).setDepth(DEPTH.pet);
    const view = createPetView(this, pet.species, pet.accessory);
    // Soft silhouette shadow on the wall, first child so it sits behind the pet and travels with it.
    if (view.wallShadowKey) {
      root.add(
        this.add
          .image(WALL_SHADOW_OFFSET.x, WALL_SHADOW_OFFSET.y, view.wallShadowKey)
          .setOrigin(0.5, (WALL_SHADOW.pad + WALL_SHADOW.h - WALL_SHADOW.pad * 2) / WALL_SHADOW.h)
          .setScale(PET_SCALE)
          .setAlpha(0.36),
      );
    }
    root.add(view.container);
    // The pet hops in: two bounces inside the unchanged 300 ms slide (4 x 75 ms), stretching on the
    // way up and squashing on the way down, landing exactly when the slide ends.
    this.tweens.add({
      targets: view.container,
      y: -16,
      scaleX: 0.96,
      scaleY: 1.06,
      duration: 75,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeOut',
    });
    // Soft contact shadow on the counter top; it travels with the pet.
    const shadow = this.add
      .image(W + 260, SHADOW_Y, TEX_SHADOW)
      .setDisplaySize(SHADOW_SIZE.w, SHADOW_SIZE.h)
      .setDepth(DEPTH.shadow);
    this.petRoot = root;
    this.petView = view;
    this.shadow = shadow;
    this.patienceLeft = PATIENCE_MS;
    this.drawBar();
    this.state = 'entering';
    debug.petShown();
    this.sfx.arrive();

    this.tweens.add({
      targets: [root, shadow],
      x: W / 2,
      duration: ENTER_MS,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (this.state !== 'entering') return;
        this.state = 'waiting';
        this.landAndIdle(view.container);
      },
    });
  }

  /** Squash on landing, then a gentle idle bob while the pet waits. */
  private landAndIdle(body: Phaser.GameObjects.Container): void {
    this.tweens.add({
      targets: body,
      scaleX: { from: 1.1, to: 1 },
      scaleY: { from: 0.88, to: 1 },
      duration: 170,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.state !== 'waiting') return;
        // Idle: bob, breathe and sway on three different periods so it never looks mechanical.
        // (Position and scale only: no rotation, rotated textures glitched in software GL.)
        const idle = { yoyo: true, repeat: -1, ease: 'Sine.easeInOut' } as const;
        this.tweens.add({ targets: body, y: -4, duration: 640, ...idle });
        this.tweens.add({ targets: body, scaleX: 0.99, scaleY: 1.022, duration: 940, ...idle });
        this.tweens.add({ targets: body, x: 2.5, duration: 1700, ...idle });
      },
    });
  }

  private decide(d: Decision): void {
    if (this.state !== 'entering' && this.state !== 'waiting') return;
    this.resolve(d);
  }

  private resolve(d: Decision): void {
    const root = this.petRoot;
    const view = this.petView;
    if (!root || !view) return;
    const pet = this.pets[this.index]!;
    const letIn = d === 'in';
    const byPlayer = d !== 'timeout';
    // A timeout is always wrong, whatever the rule says.
    const right = byPlayer && this.rule.allows(pet) === letIn;

    this.state = 'resolving';
    const shadow = this.shadow;
    this.tweens.killTweensOf(root);
    this.tweens.killTweensOf(view.container);
    if (shadow) this.tweens.killTweensOf(shadow);
    root.x = W / 2;
    shadow?.setX(W / 2);
    const body = view.container;
    body.setPosition(0, 0).setScale(1);
    // Exit reaction, all inside the existing 260 ms resolve window: happy hop when let in,
    // worried face and a droop when denied (or kept waiting too long).
    if (letIn) {
      this.tweens.add({ targets: body, y: -18, scaleX: 0.96, scaleY: 1.06, duration: 110, yoyo: true, ease: 'Sine.easeOut' });
    } else {
      view.setExpression('worried');
      this.tweens.add({ targets: body, y: 4, scaleX: 1.04, scaleY: 0.93, duration: 120, ease: 'Back.easeOut' });
    }
    // A wrong call also makes the pet flinch sideways.
    if (!right) this.tweens.add({ targets: body, x: 5, duration: 45, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' });
    debug.decision(right, byPlayer);

    if (right) {
      this.score += SCORE_PER_CORRECT;
      this.correct++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.showStamp(letIn); // the shake, thud and impact frame fire when the stamp lands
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
    const stamp = this.stampRoot;
    this.time.delayedCall(RESOLVE_MS, () => {
      this.tweens.add({
        targets: [root, ...(stamp ? [stamp] : []), ...(shadow ? [shadow] : [])],
        x: letIn ? W + 300 : -300,
        duration: EXIT_MS,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          root.destroy();
          if (stamp) stamp.setAlpha(0).setPosition(W / 2, PET_BASE_Y - 108); // reused, not destroyed
          shadow?.destroy();
          if (this.shadow === shadow) this.shadow = null;
          if (this.petRoot === root) this.petRoot = null;
          if (this.stampRoot === stamp) this.stampRoot = null;
          this.petView = null;
          if (failed || last) this.finish(failed);
          else this.nextPet();
        },
      });
    });
  }

  /** Ink stamp slammed onto the pet's chest, above the counter. */
  private showStamp(letIn: boolean): void {
    const color = letIn ? COLORS.green : COLORS.red;
    const stamp = letIn ? this.stamps.approved : this.stamps.denied;
    this.tweens.killTweensOf(stamp);
    stamp.setPosition(W / 2, PET_BASE_Y - 108).setScale(2.3).setAlpha(0);
    this.stampRoot = stamp;
    this.sfx.slam();
    // Comes down fast and accelerating (Cubic.easeIn) so it hits hard.
    this.tweens.add({ targets: stamp, scale: 1, duration: STAMP_MS, ease: 'Cubic.easeIn' });
    this.tweens.add({ targets: stamp, alpha: 1, duration: 70 });
    this.time.delayedCall(STAMP_MS, () => this.stampImpact(stamp, color));
  }

  /** The beat when the stamp lands: thud, tiny shake, cream flash, squash, ink ring and splatter. */
  private stampImpact(stamp: Phaser.GameObjects.Container, color: number): void {
    if (this.stampRoot !== stamp) return; // the pet already left
    this.sfx.stamp();
    this.cameras.main.shake(120, 0.004);
    this.impact.setAlpha(0.24);
    this.tweens.add({ targets: this.impact, alpha: 0, duration: 90 });
    this.tweens.add({ targets: stamp, scaleX: 1.07, scaleY: 0.9, duration: 55, yoyo: true, ease: 'Quad.easeOut' });

    const ring = this.ring;
    this.tweens.killTweensOf(ring);
    ring.setPosition(stamp.x, stamp.y).setTint(color).setAlpha(0.75).setScale(0.55);
    this.tweens.add({ targets: ring, scale: 1.9, alpha: 0, duration: 230, ease: 'Quad.easeOut' });
    this.dots.forEach((dot, i) => {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      const dist = 52 + (i % 3) * 14;
      this.tweens.killTweensOf(dot);
      dot
        .setPosition(stamp.x + Math.cos(a) * 70, stamp.y + Math.sin(a) * 34)
        .setTint(color)
        .setAlpha(0.85)
        .setScale(0.9);
      this.tweens.add({
        targets: dot,
        x: stamp.x + Math.cos(a) * (70 + dist),
        y: stamp.y + Math.sin(a) * (34 + dist * 0.5),
        alpha: 0,
        scale: 0.25,
        duration: 240,
        ease: 'Quad.easeOut',
      });
    });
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
    const g = this.bar;
    g.clear();
    const w = BAR.w * f;
    if (w < 1) return;
    const color = f > 0.5 ? COLORS.green : f > 0.25 ? COLORS.gold : COLORS.red;
    g.fillStyle(color, 1);
    g.fillRoundedRect(BAR.x, BAR.y, w, BAR.h, 8);
    g.fillStyle(0xffffff, 0.28);
    g.fillRoundedRect(BAR.x + 3, BAR.y + 3, Math.max(0, w - 6), 7, 4);
    g.fillStyle(0x000000, 0.18);
    g.fillRoundedRect(BAR.x, BAR.y + BAR.h - 7, w, 7, { tl: 0, tr: 0, bl: 8, br: 8 });
  }

  override update(_time: number, delta: number): void {
    if (this.state !== 'waiting') return;
    this.patienceLeft -= delta;
    this.drawBar();
    if (this.patienceLeft <= 0) this.resolve('timeout');
  }
}
