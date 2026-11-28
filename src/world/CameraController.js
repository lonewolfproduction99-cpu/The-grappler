// Smooth follow camera with look-ahead in the movement direction, extra headroom
// for grapple targeting, and room bounds. No shake, no zoom changes.

import { CAMERA } from '../config/gameConfig.js';

export class CameraController {
  constructor(scene, target, bounds) {
    this.cam = scene.cameras.main;
    this.cfg = CAMERA;
    this.offsetX = 0;
    this.lookUp = scene.sys.game.device.input.touch ? CAMERA.lookUpTouch : CAMERA.lookUp;
    this.cam.setBounds(0, 0, bounds.width, bounds.height);
    this.cam.startFollow(target, true, CAMERA.lerp, CAMERA.lerp);
    this.cam.setFollowOffset(0, this.lookUp);
    this.cam.setRoundPixels(true);
  }

  update(player) {
    // Look ahead based on actual velocity (stable during swings), facing as tiebreak.
    const vx = player.vx;
    const dir = Math.abs(vx) > 60 ? Math.sign(vx) : player.facing;
    const speedFactor = Math.min(1, Math.abs(vx) / 600) * 0.6 + 0.4;
    const desired = dir * this.cfg.lookAhead * speedFactor;
    this.offsetX += (desired - this.offsetX) * this.cfg.lookAheadLerp;
    // Phaser subtracts the follow offset, so negative X looks to the right.
    this.cam.setFollowOffset(-this.offsetX, this.lookUp);
  }

  snap(target) {
    this.offsetX = 0;
    this.cam.setFollowOffset(0, this.lookUp);
    this.cam.centerOn(target.x, target.y - this.lookUp);
  }
}
