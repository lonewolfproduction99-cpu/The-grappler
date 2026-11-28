// Builds a playable room from level data: tile grid, Matter static bodies,
// placeholder visuals and markers (spawn, checkpoints, exit).

import { parseRoom, mergeSolidRects, TILE } from './TileGrid.js';
import { GAME, COLORS } from '../config/gameConfig.js';

export class Room {
  constructor(scene, data) {
    this.scene = scene;
    this.data = data;
    const { grid, markers } = parseRoom(data.tiles, GAME.tileSize);
    this.grid = grid;
    this.markers = markers;
    const s = GAME.tileSize;

    const p = markers.P?.[0] ?? { col: 2, row: 2 };
    this.spawn = { x: (p.col + 0.5) * s, y: (p.row + 1) * s - 22, id: 'start' };

    this.checkpoints = (markers.C || []).map((m, i) => ({
      id: `${data.id}-cp${i + 1}`,
      label: `${i + 1}`,
      x: (m.col + 0.5) * s,
      y: (m.row + 1) * s - 22,
      col: m.col,
      row: m.row,
      active: false,
      gfx: null
    }));

    const ex = markers.E || [];
    if (ex.length) {
      const cols = ex.map((m) => m.col), rows = ex.map((m) => m.row);
      this.exit = {
        x: Math.min(...cols) * s, y: Math.min(...rows) * s,
        w: (Math.max(...cols) - Math.min(...cols) + 1) * s,
        h: (Math.max(...rows) - Math.min(...rows) + 1) * s
      };
    }

    this.buildBodies();
    this.draw();
  }

  buildBodies() {
    this.bodies = [];
    for (const r of mergeSolidRects(this.grid)) {
      const b = this.scene.matter.add.rectangle(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, {
        isStatic: true,
        label: r.type === TILE.METAL ? 'metal' : 'rock',
        friction: 0,
        frictionStatic: 0,
        restitution: 0
      });
      this.bodies.push(b);
    }
  }

  draw() {
    const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
    const grid = this.grid;
    const s = grid.size;

    for (const r of mergeSolidRects(grid)) {
      if (r.type === TILE.ROCK) {
        g.fillStyle(COLORS.rock, 1).fillRect(r.x, r.y, r.w, r.h);
      } else if (r.type === TILE.METAL) {
        g.fillStyle(COLORS.metal, 1).fillRect(r.x, r.y, r.w, r.h);
      }
    }

    // Per-tile details: exposed rock edges, metal hazard stripes, lava, spikes.
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        const t = grid.get(col, row);
        const x = col * s, y = row * s;
        if (t === TILE.ROCK || t === TILE.METAL) {
          const edge = t === TILE.ROCK ? COLORS.rockEdge : COLORS.metalStripe;
          const open = (c, r) => {
            const n = grid.get(c, r);
            return n !== TILE.ROCK && n !== TILE.METAL && r < grid.rows;
          };
          g.fillStyle(edge, 1);
          if (open(col, row - 1)) g.fillRect(x, y, s, 4);
          if (open(col, row + 1)) g.fillRect(x, y + s - 4, s, 4);
          if (open(col - 1, row)) g.fillRect(x, y, 4, s);
          if (open(col + 1, row)) g.fillRect(x + s - 4, y, 4, s);
          if (t === TILE.METAL) {
            // diagonal stripes = "can't grapple here"
            g.lineStyle(4, COLORS.metalStripe, 0.55);
            g.lineBetween(x + 4, y + s - 4, x + s - 4, y + 4);
          }
        } else if (t === TILE.LAVA) {
          const surface = grid.get(col, row - 1) !== TILE.LAVA;
          g.fillStyle(COLORS.lava, 1).fillRect(x, y, s, s);
          if (surface) g.fillStyle(COLORS.lavaGlow, 1).fillRect(x, y, s, 6);
        } else if (t === TILE.SPIKE) {
          g.fillStyle(COLORS.spike, 1);
          for (let i = 0; i < 3; i++) {
            const bx = x + i * (s / 3);
            g.fillTriangle(bx, y + s, bx + s / 6, y + s * 0.35, bx + s / 3, y + s);
          }
        }
      }
    }

    this.bake(g);

    // Exit door
    const dg = this.scene.add.graphics().setDepth(6);
    if (this.exit) {
      const e = this.exit;
      const g = dg;
      g.fillStyle(COLORS.exit, 0.25).fillRect(e.x, e.y, e.w, e.h);
      g.lineStyle(3, COLORS.exit, 1).strokeRect(e.x + 2, e.y + 2, e.w - 4, e.h - 4);
      this.scene.add.text(e.x + e.w / 2, e.y - 10, 'EXIT', {
        fontFamily: 'monospace', fontSize: '18px', color: '#3ddc84'
      }).setOrigin(0.5, 1).setDepth(6);
    }

    // Checkpoints: flag poles
    for (const cp of this.checkpoints) {
      const baseY = (cp.row + 1) * s;
      const cg = this.scene.add.graphics().setDepth(6);
      cp.gfx = cg;
      this.drawCheckpoint(cp, baseY);
    }
  }

  /** Render static terrain graphics into texture chunks (cheap to draw every frame). */
  bake(g) {
    const CHUNK = 1024;
    const W = this.grid.width, H = this.grid.height;
    this.chunks = [];
    for (let cy = 0; cy < H; cy += CHUNK) {
      for (let cx = 0; cx < W; cx += CHUNK) {
        const w = Math.min(CHUNK, W - cx), h = Math.min(CHUNK, H - cy);
        const rt = this.scene.add.renderTexture(cx, cy, w, h).setOrigin(0, 0).setDepth(5);
        rt.draw(g, -cx, -cy);
        this.chunks.push(rt);
      }
    }
    g.destroy();
  }

  drawCheckpoint(cp) {
    const s = this.grid.size;
    const baseY = (cp.row + 1) * s;
    const g = cp.gfx;
    g.clear();
    const color = cp.active ? COLORS.checkpointOn : COLORS.checkpointOff;
    g.fillStyle(0x9a948a, 1).fillRect(cp.x - 2, baseY - 60, 4, 60);
    g.fillStyle(color, 1).fillTriangle(cp.x + 2, baseY - 60, cp.x + 28, baseY - 50, cp.x + 2, baseY - 40);
    if (cp.active) g.fillStyle(color, 0.25).fillCircle(cp.x, baseY - 30, 30);
  }

  setActiveCheckpoint(id) {
    for (const cp of this.checkpoints) {
      const was = cp.active;
      cp.active = cp.id === id;
      if (was !== cp.active) this.drawCheckpoint(cp);
    }
  }

  /** Returns the checkpoint the player is touching, if any. */
  checkpointAt(x, y) {
    for (const cp of this.checkpoints) {
      if (Math.abs(x - cp.x) < 34 && Math.abs(y - cp.y) < 50) return cp;
    }
    return null;
  }

  inExit(x, y) {
    const e = this.exit;
    return e && x > e.x && x < e.x + e.w && y > e.y && y < e.y + e.h;
  }
}
