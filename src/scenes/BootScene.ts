import Phaser from 'phaser';
import { allImageSpecs } from '../assets/manifest';
import { debug } from '../debug';

/**
 * No menu: loads what the manifest lists (pet sprites once they exist) and the
 * self-hosted font, then goes straight to the shift.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    for (const spec of allImageSpecs()) this.load.image(spec.key, spec.url);
  }

  create(): void {
    const go = (): void => {
      if (debug.enabled) this.scene.launch('Debug');
      this.scene.start('Shift');
    };
    // Canvas text only uses a web font that is already loaded, so wait for it
    // (tens of ms from the local file). If it fails, the system fallback is used.
    const fonts = document.fonts;
    if (!fonts) {
      go();
      return;
    }
    Promise.all([
      fonts.load('700 32px Fredoka'),
      fonts.load('600 20px Fredoka'),
      fonts.load('500 20px Fredoka'),
    ])
      .catch(() => undefined)
      .then(go);
  }
}
