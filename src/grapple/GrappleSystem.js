// Grappling gun: attach / detach, swing input and the rope constraint.
//
// The rope is an inextensible distance constraint (slack allowed): after each
// physics step, if the player is farther than the rope length from the anchor we
// project them back onto the circle and remove only the outward radial velocity.
// Tangential velocity is untouched, so momentum is preserved on attach and the
// player leaves with their full swing velocity on release. Nothing ever pulls the
// player toward the anchor beyond keeping the rope taut.

import { StandardAnchor } from './anchors.js';
import { STEP_S, STEP_MS } from '../config/gameConfig.js';

export class GrappleSystem {
  constructor(grid, targeting, cfg) {
    this.grid = grid;
    this.targeting = targeting;
    this.cfg = cfg;
    this.anchor = null;
    this.ropeLength = 0;
    this.blockedSteps = 0;
    this.pendingPressMs = 0; // grace window: press with no target
    this.failFlashMs = 0;    // "no target" feedback timer
    this.lastDetachReason = null;
  }

  get attached() { return this.anchor !== null; }

  reset() {
    this.anchor = null;
    this.blockedSteps = 0;
    this.pendingPressMs = 0;
    this.failFlashMs = 0;
    this.targeting.reset();
  }

  attach(target, player) {
    const anchor = new StandardAnchor(target.x, target.y, target);
    const d = Math.hypot(player.x - anchor.x, player.y - anchor.y);
    this.anchor = anchor;
    this.ropeLength = Math.max(this.cfg.minRopeLength, Math.min(d, this.cfg.range));
    this.blockedSteps = 0;
    this.pendingPressMs = 0;
    this.taut = false;
    anchor.onAttach(player);
  }

  detach(player, reason = 'release') {
    if (!this.anchor) return;
    this.anchor.onDetach(player);
    this.anchor = null;
    this.lastDetachReason = reason;
  }

  /** Targeting + attach/detach from input. Call each step before movement. */
  handleInput(player, input, pressed) {
    if (this.failFlashMs > 0) this.failFlashMs -= STEP_MS;

    if (!this.attached) {
      const target = this.targeting.update(player.x, player.y, player.facing, STEP_MS);
      if (pressed.grapple) {
        if (target) this.attach(target, player);
        else { this.pendingPressMs = this.cfg.pressGraceMs; this.failFlashMs = 220; }
      } else if (this.pendingPressMs > 0) {
        this.pendingPressMs -= STEP_MS;
        if (!input.grapple) this.pendingPressMs = 0;
        else if (target) { this.attach(target, player); this.failFlashMs = 0; }
      }
    }

    if (this.attached && !input.grapple) this.detach(player, 'release');
  }

  /** Left/right while airborne on a rope adds tangential acceleration. */
  applySwing(player, dir) {
    if (!this.attached || player.grounded || dir === 0) return;
    const a = this.anchor.getPosition();
    const rx = player.x - a.x, ry = player.y - a.y;
    const d = Math.hypot(rx, ry);
    if (d < 1) return;
    // Rope must be close to taut for swing input to bite.
    if (d < this.ropeLength - 8) return;
    let tx = -ry / d, ty = rx / d;
    if (tx * dir < 0) { tx = -tx; ty = -ty; }
    const vt = player.vx * tx + player.vy * ty;
    if (vt > this.cfg.swingMaxTangentialSpeed) return;
    player.vx += tx * this.cfg.swingAccel * STEP_S;
    player.vy += ty * this.cfg.swingAccel * STEP_S;
  }

  /**
   * Enforce rope after the physics step. Returns a corrected {x, y, vx, vy}
   * or null if no correction is needed. Also detaches on obstruction.
   */
  constrain(player) {
    if (!this.attached) return null;
    const anchor = this.anchor;
    anchor.update(STEP_S);
    if (anchor.isBroken()) { this.detach(player, 'broken'); return null; }
    const a = anchor.getPosition();

    // Obstruction: rope crossing solid terrain → detach (no rope wrapping yet).
    if (!this.grid.lineOfSight(player.x, player.y, a.x, a.y, this.cfg.losTolerance)) {
      this.blockedSteps++;
      if (this.blockedSteps >= this.cfg.obstructionDetachSteps) {
        this.detach(player, 'obstructed');
        return null;
      }
    } else {
      this.blockedSteps = 0;
    }

    const rx = player.x - a.x, ry = player.y - a.y;
    const d = Math.hypot(rx, ry);
    if (d <= this.ropeLength || d < 1e-6) {
      if (d < this.ropeLength - 2) this.taut = false;
      return null;
    }

    const nx = rx / d, ny = ry / d;
    const x = a.x + nx * this.ropeLength;
    const y = a.y + ny * this.ropeLength;
    let { vx, vy } = player;
    const vr = vx * nx + vy * ny;
    if (vr > 0) {
      vx -= nx * vr; vy -= ny * vr;
      // Rope snapping taut after slack: redirect part of the lost radial speed into
      // the swing so a falling attach turns into a strong swing instead of a dead stop.
      // Only on the snap — continuous corrections (gravity) are simply removed.
      if (!this.taut && vr > this.cfg.tautRedirectMinSpeed) {
        let tx = -ny, ty = nx; // tangent
        let vt = vx * tx + vy * ty;
        let sign = Math.sign(vt) || Math.sign(player.vx) || player.facing;
        if (Math.abs(vt) < 1) sign = player.facing;
        const extra = vr * this.cfg.tautRedirect;
        const newVt = Math.sign(sign) * Math.hypot(vt, extra);
        vx += tx * (newVt - vt);
        vy += ty * (newVt - vt);
      }
    }
    this.taut = true;
    return { x, y, vx, vy };
  }
}
