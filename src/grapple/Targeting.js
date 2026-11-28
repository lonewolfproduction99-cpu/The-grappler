// Automatic grapple targeting. Pure JS (no Phaser).
//
// Casts a fan of rays (biased up-and-ahead) against the tile grid, scores every
// grappleable hit and keeps the current target unless a clearly better one appears
// (hysteresis + minimum hold time), so the indicator does not flicker between
// surfaces while moving.

import { TILE_PROPS } from '../world/TileGrid.js';

const DEG = Math.PI / 180;

export class Targeting {
  constructor(grid, cfg) {
    this.grid = grid;
    this.cfg = cfg;
    this.current = null;      // { x, y, nx, ny, tile, score, dist }
    this.heldMs = 0;
    this.aimDir = { x: 1, y: -1 }; // fallback direction for "no target" feedback
  }

  reset() {
    this.current = null;
    this.heldMs = 0;
  }

  /** Score a candidate point from the player's position. Higher is better. */
  score(px, py, facing, x, y, nx, ny) {
    const c = this.cfg;
    const dx = x - px, dy = y - py;
    const dist = Math.hypot(dx, dy);
    // angle relative to facing: 0 ahead, 90 up, 180 behind
    const ang = Math.atan2(-dy, dx * facing) / DEG;
    const angPenalty = Math.abs(ang - c.preferredAngleDeg) / 90;
    const distPenalty = Math.abs(dist / c.range - c.preferredDistanceRatio);
    const ceiling = ny > 0 ? c.ceilingBonus : 0; // surface faces downward
    const floor = ny < 0 ? c.floorPenalty : 0;   // tops of platforms make poor swing points
    return 1 - angPenalty * c.angleWeight - distPenalty * c.distanceWeight + ceiling - floor;
  }

  /** Is a stored target still reachable (in range, unobstructed)? */
  validate(px, py, t) {
    const dx = t.x - px, dy = t.y - py;
    const d = Math.hypot(dx, dy);
    if (d > this.cfg.range || d < this.cfg.minRopeLength) return false;
    return this.grid.lineOfSight(px, py, t.x, t.y, this.cfg.losTolerance);
  }

  findBest(px, py, facing, exclude) {
    const c = this.cfg;
    let best = null;
    const n = c.rayCount;
    for (let i = 0; i < n; i++) {
      const a = (c.sweepMinDeg + (c.sweepMaxDeg - c.sweepMinDeg) * (i / (n - 1))) * DEG;
      const dx = Math.cos(a) * facing;
      const dy = -Math.sin(a);
      const hit = this.grid.raycast(px, py, dx, dy, c.range);
      if (!hit || hit.inside) continue;
      if (!TILE_PROPS[hit.tile].grappleable) continue;
      if (hit.dist < c.minRopeLength) continue;
      if (exclude && exclude(hit)) continue;
      const s = this.score(px, py, facing, hit.x, hit.y, hit.nx, hit.ny);
      if (!best || s > best.score) {
        best = { x: hit.x, y: hit.y, nx: hit.nx, ny: hit.ny, tile: hit.tile, col: hit.col, row: hit.row, dist: hit.dist, score: s };
      }
    }
    return best;
  }

  /** Call once per simulation step. Returns the current target or null. */
  update(px, py, facing, dtMs, exclude) {
    const c = this.cfg;
    const pa = c.preferredAngleDeg * DEG;
    this.aimDir = { x: Math.cos(pa) * facing, y: -Math.sin(pa) };

    const best = this.findBest(px, py, facing, exclude);

    if (this.current && this.validate(px, py, this.current) && !(exclude && exclude(this.current))) {
      this.heldMs += dtMs;
      const cur = this.current;
      cur.score = this.score(px, py, facing, cur.x, cur.y, cur.nx, cur.ny);
      cur.dist = Math.hypot(cur.x - px, cur.y - py);
      const canSwitch = this.heldMs >= c.minHoldMs;
      if (best && canSwitch && best.score > cur.score + c.switchMargin) {
        this.current = best;
        this.heldMs = 0;
      }
    } else {
      this.current = best;
      this.heldMs = 0;
    }
    return this.current;
  }
}
