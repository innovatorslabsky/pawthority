import './style.css';
import Phaser from 'phaser';
import { debug } from './debug';
import { BootScene } from './scenes/BootScene';
import { DebugScene } from './scenes/DebugScene';
import { ResultScene } from './scenes/ResultScene';
import { ShiftScene } from './scenes/ShiftScene';
import { H, W } from './ui';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#1b2433',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: { activePointers: 2 },
  scene: debug.enabled
    ? [BootScene, ShiftScene, ResultScene, DebugScene]
    : [BootScene, ShiftScene, ResultScene],
};

const game = new Phaser.Game(config);

// Lets the headless playtest (scripts/verify.mjs, /phaser-playtest) reach the game.
// Only exposed in dev builds or with ?debug=1.
if (import.meta.env.DEV || debug.enabled) {
  const w = window as unknown as { __PHASER_GAME__: Phaser.Game; __PAWTHORITY_AUDIO__?: unknown };
  w.__PHASER_GAME__ = game;
  // Audio inspection / offline render for tests and previews (separate chunk, never loaded otherwise).
  void import('./audioPreview').then((m) => {
    w.__PAWTHORITY_AUDIO__ = m.audioDebug;
  });
}

export default game;
