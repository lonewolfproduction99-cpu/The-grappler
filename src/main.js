import Phaser from 'phaser';
import { GAME } from './config/gameConfig.js';
import { InputState } from './input/InputState.js';
import { KeyboardInput } from './input/KeyboardInput.js';
import { TouchControls } from './input/TouchControls.js';
import { TitleScene } from './scenes/TitleScene.js';
import { GameScene } from './scenes/GameScene.js';

const input = new InputState();
new KeyboardInput(input);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: GAME.background,
  // EXPAND keeps the 1280x720 reference area always visible and extends the view
  // to fill other aspect ratios (16:10 tablets, 20:9 phones) without letterboxing.
  scale: {
    mode: Phaser.Scale.EXPAND ?? Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME.width,
    height: GAME.height
  },
  physics: {
    default: 'matter',
    matter: {
      gravity: { x: 0, y: 0 }, // gravity is applied by the player controller in px/s^2
      autoUpdate: false,       // we step the world ourselves at a fixed 60 Hz
      positionIterations: 8,
      velocityIterations: 6,
      debug: new URLSearchParams(window.location.search).has('physics')
    }
  },
  input: { activePointers: 4 },
  render: { antialias: false, pixelArt: false, powerPreference: 'high-performance' },
  fps: { target: 60, smoothStep: true },
  scene: [TitleScene, GameScene]
});

game.registry.set('input', input);
window.__grappler = { game, input }; // handy for debugging from the console

new TouchControls(input, {
  onPause: () => game.registry.get('togglePause')?.()
});

// Mobile: go fullscreen + lock landscape on the first tap (needs a user gesture).
const isTouch = window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
if (isTouch) {
  const goFull = () => {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req && !document.fullscreenElement) {
      Promise.resolve(req.call(el, { navigationUI: 'hide' }))
        .then(() => screen.orientation?.lock?.('landscape'))
        .catch(() => {});
    }
  };
  window.addEventListener('pointerup', goFull, { once: true });
}
