// Phase 1 title screen: tap / key to start. (Full main menu arrives in Phase 3.)

import Phaser from 'phaser';
import { GAME } from '../config/gameConfig.js';

export class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }

  create() {
    this.cameras.main.setBackgroundColor(GAME.background);
    this.title = this.add.text(0, 0, 'GRAPPLER', {
      fontFamily: 'monospace', fontSize: '84px', color: '#e8d9b0', stroke: '#000', strokeThickness: 8
    }).setOrigin(0.5);
    this.sub = this.add.text(0, 0, 'Phase 1 — physics sandbox', {
      fontFamily: 'monospace', fontSize: '24px', color: '#9fe9ff'
    }).setOrigin(0.5);
    this.prompt = this.add.text(0, 0, this.sys.game.device.input.touch ? 'Tap to start' : 'Press any key or click to start', {
      fontFamily: 'monospace', fontSize: '28px', color: '#ffffff'
    }).setOrigin(0.5);
    this.tweens.add({ targets: this.prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });
    this.layout();
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this));

    const start = () => {
      if (this.started) return;
      this.started = true;
      this.scene.start('Game', { roomIndex: 0 });
    };
    this.input.once('pointerup', start);
    this.input.keyboard?.once('keydown', start);
  }

  layout() {
    const { width, height } = this.scale;
    this.title.setPosition(width / 2, height * 0.35);
    this.sub.setPosition(width / 2, height * 0.35 + 70);
    this.prompt.setPosition(width / 2, height * 0.68);
  }
}
