import Phaser from 'phaser';
import { allImageSpecs } from '../assets/manifest';
import { debug } from '../debug';

/** No menu: loads whatever the manifest lists (nothing in P0) and goes straight to the shift. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    for (const spec of allImageSpecs()) this.load.image(spec.key, spec.url);
  }

  create(): void {
    if (debug.enabled) this.scene.launch('Debug');
    this.scene.start('Shift');
  }
}
