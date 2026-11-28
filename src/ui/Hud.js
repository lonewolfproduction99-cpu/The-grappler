// Minimal in-game HUD: room, checkpoint, deaths, optional debug readout.

const STYLE = {
  fontFamily: 'monospace',
  fontSize: '20px',
  color: '#e8e4f0',
  stroke: '#000000',
  strokeThickness: 4
};

export class Hud {
  constructor(scene, { debug = false } = {}) {
    this.scene = scene;
    this.debug = debug;
    this.info = scene.add.text(16, 12, '', STYLE).setScrollFactor(0).setDepth(100);
    this.debugText = scene.add.text(16, 44, '', { ...STYLE, fontSize: '16px', color: '#9fe9ff' })
      .setScrollFactor(0).setDepth(100).setVisible(debug);
    this.banner = scene.add.text(0, 0, '', { ...STYLE, fontSize: '40px', align: 'center' })
      .setOrigin(0.5).setScrollFactor(0).setDepth(101).setVisible(false);
    this.hint = scene.add.text(0, 0, '', { ...STYLE, fontSize: '18px', color: '#c9c2d6', align: 'center' })
      .setOrigin(0.5, 0).setScrollFactor(0).setDepth(100);
    this.hintTimer = null;
    this.layout();
    scene.scale.on('resize', this.layout, this);
  }

  layout() {
    const { width, height } = this.scene.scale;
    this.banner.setPosition(width / 2, height / 2 - 40);
    this.hint.setPosition(width / 2, this.debug ? 72 : 46);
  }

  set({ room, checkpoint, deaths }) {
    const t = `${room}   CP: ${checkpoint}   Deaths: ${deaths}`;
    if (t !== this._last) { this.info.setText(t); this._last = t; }
  }

  setDebug(lines) {
    if (this.debug) this.debugText.setText(lines);
  }

  showBanner(text) {
    this.banner.setText(text).setVisible(true);
  }

  hideBanner() {
    this.banner.setVisible(false);
  }

  showHint(text, ms = 5000) {
    this.hint.setText(text).setAlpha(1);
    this.hintTimer?.remove();
    this.hintTimer = this.scene.time.delayedCall(ms, () => {
      this.scene.tweens.add({ targets: this.hint, alpha: 0, duration: 600 });
    });
  }

  destroy() {
    this.scene.scale.off('resize', this.layout, this);
  }
}
