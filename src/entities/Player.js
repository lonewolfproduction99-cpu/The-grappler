// Player: Matter body + platformer movement controller.
//
// Velocities are kept in px/s here. Matter stores velocity in px per 16.67 ms
// (its base delta), so we convert at the boundary. The simulation always steps at
// a fixed 60 Hz, so behaviour is identical on 30/60/90/120 Hz displays.

import Phaser from 'phaser';
import { PLAYER, STEP_S, STEP_MS, COLORS } from '../config/gameConfig.js';

const MatterBody = Phaser.Physics.Matter.Matter.Body;
const TO_MATTER = 1 / 60;   // px/s -> px per base step
const FROM_MATTER = 60;

function approach(v, target, amount) {
  if (v < target) return Math.min(v + amount, target);
  if (v > target) return Math.max(v - amount, target);
  return v;
}

export class Player {
  constructor(scene, grid, x, y) {
    this.scene = scene;
    this.grid = grid;
    this.cfg = PLAYER;
    this.w = PLAYER.width;
    this.h = PLAYER.height;

    this.body = scene.matter.add.rectangle(x, y, this.w, this.h, {
      label: 'player',
      chamfer: { radius: 5 },
      friction: 0,
      frictionStatic: 0,
      frictionAir: 0,
      restitution: 0,
      inertia: Infinity,
      slop: 0.02
    });

    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = false;
    this.coyoteMs = 0;
    this.bufferMs = 0;
    this.jumping = false;
    this.prevX = x;
    this.prevY = y;

    // Placeholder visuals: body + visor showing facing.
    this.view = scene.add.container(x, y).setDepth(20);
    this.bodyGfx = scene.add.rectangle(0, 0, this.w, this.h, COLORS.player).setStrokeStyle(2, 0x3b3226);
    this.visor = scene.add.rectangle(6, -9, 10, 7, COLORS.playerVisor);
    this.pack = scene.add.rectangle(-11, 2, 6, 18, 0x8a6f4a);
    this.view.add([this.pack, this.bodyGfx, this.visor]);
  }

  get x() { return this.body.position.x; }
  get y() { return this.body.position.y; }

  readVelocity() {
    this.vx = this.body.velocity.x * FROM_MATTER;
    this.vy = this.body.velocity.y * FROM_MATTER;
  }

  writeVelocity() {
    MatterBody.setVelocity(this.body, { x: this.vx * TO_MATTER, y: this.vy * TO_MATTER });
  }

  setPosition(x, y) {
    MatterBody.setPosition(this.body, { x, y });
  }

  teleport(x, y) {
    MatterBody.setPosition(this.body, { x, y });
    this.vx = 0; this.vy = 0;
    this.writeVelocity();
    this.prevX = x; this.prevY = y;
    this.coyoteMs = 0; this.bufferMs = 0; this.jumping = false;
    this.grounded = false;
  }

  /** Compute this step's desired velocity from input (does not write to Matter yet). */
  preStep(input, pressed, grapple) {
    const c = this.cfg;
    const dt = STEP_S;
    this.prevX = this.x;
    this.prevY = this.y;
    this.readVelocity();

    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir !== 0) this.facing = dir;
    const swinging = grapple.attached && !this.grounded;

    // Horizontal
    if (this.grounded) {
      const target = dir * c.runSpeed;
      let accel = dir === 0 ? c.groundDecel : c.groundAccel;
      if (dir !== 0 && this.vx !== 0 && Math.sign(this.vx) !== dir) accel = c.turnAccel;
      // Above run speed on ground (e.g. landing from a swing): bleed off with decel.
      if (dir !== 0 && Math.abs(this.vx) > c.runSpeed && Math.sign(this.vx) === dir) accel = c.groundDecel * 0.5;
      this.vx = approach(this.vx, target, accel * dt);
    } else if (!swinging) {
      if (dir !== 0) {
        // Air control only accelerates up to run speed; never brakes existing momentum.
        if (this.vx * dir < c.runSpeed) {
          this.vx = approach(this.vx, dir * c.runSpeed, c.airAccel * dt);
        }
      } else {
        this.vx = approach(this.vx, 0, c.airDrag * dt);
      }
    } else {
      grapple.applySwing(this, dir);
    }

    // Gravity
    this.vy += c.gravity * dt;
    if (!grapple.attached && this.vy > c.maxFallSpeed) this.vy = c.maxFallSpeed;

    // Jump: buffer + coyote time
    if (pressed.jump) this.bufferMs = c.jumpBufferMs;
    else this.bufferMs = Math.max(0, this.bufferMs - STEP_MS);
    this.coyoteMs = this.grounded ? c.coyoteTimeMs : Math.max(0, this.coyoteMs - STEP_MS);

    if (this.bufferMs > 0 && this.coyoteMs > 0) {
      this.vy = -c.jumpVelocity;
      this.bufferMs = 0;
      this.coyoteMs = 0;
      this.jumping = true;
      this.grounded = false;
    }

    // Variable jump height
    if (this.jumping) {
      if (this.vy >= 0) this.jumping = false;
      else if (!input.jump) { this.vy *= c.jumpCutMultiplier; this.jumping = false; }
    }
  }

  clampSpeed() {
    const s = Math.hypot(this.vx, this.vy);
    const max = this.cfg.maxSpeed;
    if (s > max) { this.vx *= max / s; this.vy *= max / s; }
  }

  /** After the physics step: read results, anti-tunnel guard, ground probe. */
  postStep() {
    this.readVelocity();

    // Anti-tunnel guard: if the centre ended inside solid terrain, roll back.
    if (this.grid.isSolidAt(this.x, this.y)) {
      this.setPosition(this.prevX, this.prevY);
      this.vx *= 0.2; this.vy *= 0.2;
    }
    // Swept check between previous and current centre (catches thin-wall skips).
    const dx = this.x - this.prevX, dy = this.y - this.prevY;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      const hit = this.grid.raycast(this.prevX, this.prevY, dx / d, dy / d, d);
      if (hit && !hit.inside && hit.dist < d - 1) {
        const back = Math.min(this.w, this.h) / 2 + 1;
        this.setPosition(hit.x - (dx / d) * back, hit.y - (dy / d) * back);
        if (hit.nx !== 0) this.vx = 0;
        if (hit.ny !== 0) this.vy = 0;
      }
    }

    this.clampSpeed();
    this.writeVelocity();

    // Ground probe: thin strip just below the feet.
    const bottom = this.y + this.h / 2;
    const inset = 4;
    const probeY = bottom + 3;
    const onGround =
      this.grid.isSolidAt(this.x - this.w / 2 + inset, probeY) ||
      this.grid.isSolidAt(this.x, probeY) ||
      this.grid.isSolidAt(this.x + this.w / 2 - inset, probeY);
    this.grounded = onGround && this.vy > -30;
  }

  /** Overlap with lethal tiles (slightly forgiving hitbox). */
  touchesLethal() {
    const m = 4;
    return this.grid.aabbHas(
      this.x - this.w / 2 + m, this.y - this.h / 2 + m,
      this.x + this.w / 2 - m, this.y + this.h / 2 - m, 'lethal'
    );
  }

  render(alpha) {
    const x = this.prevX + (this.x - this.prevX) * alpha;
    const y = this.prevY + (this.y - this.prevY) * alpha;
    this.view.setPosition(x, y);
    this.view.scaleX = this.facing;
    return { x, y };
  }
}
