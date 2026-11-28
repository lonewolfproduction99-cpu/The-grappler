// Main gameplay scene: fixed-timestep simulation loop tying together room,
// player, targeting, grapple, camera and HUD.

import Phaser from 'phaser';
import { GAME, GRAPPLE, STEP_MS, COLORS } from '../config/gameConfig.js';
import { ROOMS } from '../levels/index.js';
import { Room } from '../world/Room.js';
import { Player } from '../entities/Player.js';
import { Targeting } from '../grapple/Targeting.js';
import { GrappleSystem } from '../grapple/GrappleSystem.js';
import { CameraController } from '../world/CameraController.js';
import { Hud } from '../ui/Hud.js';
import { PressTracker } from '../input/InputState.js';

export class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  init(data) {
    this.roomIndex = data?.roomIndex ?? 0;
  }

  create() {
    this.controls = this.registry.get('input');
    this.press = new PressTracker();
    this.press.update(this.controls.snapshot()); // ignore presses from the title screen
    this.debug = new URLSearchParams(window.location.search).has('debug');

    this.cameras.main.setBackgroundColor(GAME.background);
    this.drawBackground();

    this.room = new Room(this, ROOMS[this.roomIndex]);
    this.matter.world.setBounds(0, 0, this.room.grid.width, this.room.grid.height + 400, 64, true, true, true, false);

    this.respawnPoint = { ...this.room.spawn, label: 'Start' };
    this.player = new Player(this, this.room.grid, this.respawnPoint.x, this.respawnPoint.y);
    this.targeting = new Targeting(this.room.grid, GRAPPLE);
    this.grapple = new GrappleSystem(this.room.grid, this.targeting, GRAPPLE);

    this.ropeGfx = this.add.graphics().setDepth(19);
    this.aimGfx = this.add.graphics().setDepth(25);

    this.cameraCtl = new CameraController(this, this.player.view, this.room.grid);
    this.cameraCtl.snap(this.player);
    this.hud = new Hud(this, { debug: this.debug });

    this.deaths = 0;
    this.paused = false;
    this.accumulator = 0;
    this.completed = false;
    this.fpsSamples = [];

    this.hud.showHint(this.sys.game.device.input.touch
      ? 'Hold GRAPPLE to attach, release to let go'
      : 'A/D move · Space jump · hold E grapple · R restart · Esc pause', 7000);

    this.registry.set('togglePause', () => this.togglePause());
    this.events.on('shutdown', () => this.hud.destroy());

    this.onVisibility = () => { if (document.hidden && !this.paused) this.togglePause(); };
    document.addEventListener('visibilitychange', this.onVisibility);
    this.events.once('shutdown', () => document.removeEventListener('visibilitychange', this.onVisibility));
  }

  drawBackground() {
    // Simple parallax-free cave backdrop: dark gradient bands.
    const g = this.add.graphics().setScrollFactor(0.2).setDepth(0);
    for (let i = 0; i < 8; i++) {
      g.fillStyle(0x15121d + i * 0x010102, 1);
      g.fillRect(-400, i * 160, 4000, 160);
    }
  }

  togglePause() {
    this.paused = !this.paused;
    this.controls.resetAll();
    if (this.paused) this.hud.showBanner('PAUSED\n\nEsc / II to resume');
    else this.hud.hideBanner();
  }

  update(_time, delta) {
    this.accumulator += Math.min(delta, 250);
    let steps = 0;
    while (this.accumulator >= STEP_MS && steps < GAME.maxStepsPerFrame) {
      this.fixedStep();
      this.accumulator -= STEP_MS;
      steps++;
    }
    if (steps >= GAME.maxStepsPerFrame) this.accumulator = 0;

    const alpha = this.paused ? 1 : this.accumulator / STEP_MS;
    const pos = this.player.render(alpha);
    this.cameraCtl.update(this.player);
    this.drawGrapple(pos);
    this.updateHud(delta);
  }

  fixedStep() {
    const input = this.controls.snapshot();
    const pressed = this.press.update(input);

    if (pressed.pause) this.togglePause();
    if (this.paused) return;
    if (pressed.restart) { this.respawn(); return; }

    const p = this.player;
    this.grapple.handleInput(p, input, pressed);
    p.preStep(input, pressed, this.grapple);
    p.clampSpeed();
    p.writeVelocity();

    this.matter.world.step(STEP_MS);

    p.readVelocity();
    const fix = this.grapple.constrain(p);
    if (fix) {
      // Never let the rope drag the player into terrain.
      const blocked = this.room.grid.aabbHas(
        fix.x - p.w / 2 + 1, fix.y - p.h / 2 + 1, fix.x + p.w / 2 - 1, fix.y + p.h / 2 - 1, 'solid');
      if (!blocked) p.setPosition(fix.x, fix.y);
      p.vx = fix.vx; p.vy = fix.vy;
      p.writeVelocity();
    }
    p.postStep();

    this.checkWorld();
  }

  checkWorld() {
    const p = this.player;
    if (p.touchesLethal() || p.y > this.room.grid.height + 60) { this.die(); return; }

    const cp = this.room.checkpointAt(p.x, p.y);
    if (cp && this.respawnPoint.id !== cp.id) {
      this.respawnPoint = { x: cp.x, y: cp.y, id: cp.id, label: cp.label };
      this.room.setActiveCheckpoint(cp.id);
      this.hud.showHint('Checkpoint reached', 1500);
    }

    if (!this.completed && this.room.inExit(p.x, p.y)) {
      this.completed = true;
      this.hud.showBanner('SANDBOX CLEAR!\n\nMore rooms arrive in Phase 3');
      this.time.delayedCall(2200, () => {
        this.hud.hideBanner();
        this.completed = false;
        this.respawnPoint = { ...this.room.spawn, label: 'Start' };
        this.room.setActiveCheckpoint(null);
        this.respawn();
      });
    }
  }

  die() {
    this.deaths++;
    this.cameras.main.flash(90, 120, 20, 20);
    this.respawn();
  }

  respawn() {
    this.grapple.reset();
    this.player.teleport(this.respawnPoint.x, this.respawnPoint.y);
    this.cameraCtl.snap(this.player);
  }

  drawGrapple(pos) {
    const rope = this.ropeGfx;
    const aim = this.aimGfx;
    rope.clear();
    aim.clear();

    if (this.grapple.attached) {
      const a = this.grapple.anchor.getPosition();
      rope.lineStyle(3, COLORS.rope, 1).lineBetween(pos.x, pos.y, a.x, a.y);
      rope.fillStyle(COLORS.rope, 1).fillCircle(a.x, a.y, 5);
      return;
    }

    const t = this.targeting.current;
    if (t) {
      // Dotted line + reticle at the exact attach point.
      const dx = t.x - pos.x, dy = t.y - pos.y;
      const d = Math.hypot(dx, dy);
      const n = Math.floor(d / 18);
      aim.fillStyle(COLORS.target, 0.75);
      for (let i = 2; i < n; i++) {
        const f = i / n;
        aim.fillCircle(pos.x + dx * f, pos.y + dy * f, 2.5);
      }
      aim.lineStyle(3, COLORS.target, 1).strokeCircle(t.x, t.y, 10);
      aim.lineBetween(t.x - 15, t.y, t.x - 6, t.y).lineBetween(t.x + 6, t.y, t.x + 15, t.y);
      aim.lineBetween(t.x, t.y - 15, t.x, t.y - 6).lineBetween(t.x, t.y + 6, t.x, t.y + 15);
    } else {
      // No valid target: small faded X in the aim direction (bright red after a failed press).
      const flash = this.grapple.failFlashMs > 0;
      const dir = this.targeting.aimDir;
      const x = pos.x + dir.x * 70, y = pos.y + dir.y * 70;
      aim.lineStyle(3, COLORS.noTarget, flash ? 1 : 0.35);
      aim.lineBetween(x - 7, y - 7, x + 7, y + 7).lineBetween(x - 7, y + 7, x + 7, y - 7);
    }
  }

  updateHud(delta) {
    this.hud.set({
      room: this.room.data.name,
      checkpoint: this.respawnPoint.label,
      deaths: this.deaths
    });
    if (this.debug) {
      this.fpsSamples.push(delta);
      if (this.fpsSamples.length > 30) this.fpsSamples.shift();
      const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
      const p = this.player;
      this.hud.setDebug(
        `fps ${(1000 / avg).toFixed(0)}  v ${p.vx.toFixed(0)},${p.vy.toFixed(0)}  ` +
        `speed ${Math.hypot(p.vx, p.vy).toFixed(0)}  ground ${p.grounded ? 'Y' : 'n'}  ` +
        `rope ${this.grapple.attached ? this.grapple.ropeLength.toFixed(0) : '-'}  ` +
        `x ${p.x.toFixed(0)} y ${p.y.toFixed(0)}`
      );
    }
  }
}
