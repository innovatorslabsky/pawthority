import Phaser from 'phaser';
import { lightPetSprites } from '../art/petlight';
import { allImageSpecs } from '../assets/manifest';
import { debug } from '../debug';
import { music } from '../music';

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
      lightPetSprites(this); // one-off: window light, rim and wall shadow baked into the pet textures
      // Background music: attaches to Phaser's AudioContext and starts once the browser allows audio
      // (the first tap / key press), then loops for the whole session.
      if (this.sound instanceof Phaser.Sound.WebAudioSoundManager) music.ensure(this.sound.context);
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
