// Tile grid for room terrain: lookup, collision queries and exact grid raycasts.
// Pure JS (no Phaser) so it can be unit-tested in Node.

export const TILE = {
  EMPTY: 0,
  ROCK: 1,    // solid, grappleable
  METAL: 2,   // solid, NOT grappleable (striped)
  LAVA: 3,    // lethal, not solid
  SPIKE: 4    // lethal, not solid
};

export const TILE_PROPS = {
  [TILE.EMPTY]: { solid: false, grappleable: false, lethal: false },
  [TILE.ROCK]: { solid: true, grappleable: true, lethal: false },
  [TILE.METAL]: { solid: true, grappleable: false, lethal: false },
  [TILE.LAVA]: { solid: false, grappleable: false, lethal: true },
  [TILE.SPIKE]: { solid: false, grappleable: false, lethal: true }
};

export const CHAR_TO_TILE = {
  '.': TILE.EMPTY,
  ' ': TILE.EMPTY,
  '#': TILE.ROCK,
  'X': TILE.METAL,
  'L': TILE.LAVA,
  '^': TILE.SPIKE
};

export class TileGrid {
  constructor(cols, rows, size, data) {
    this.cols = cols;
    this.rows = rows;
    this.size = size;
    this.data = data || new Uint8Array(cols * rows);
    this.width = cols * size;
    this.height = rows * size;
  }

  /** Out-of-bounds counts as rock so nothing escapes the room sideways/upwards. */
  get(col, row) {
    if (col < 0 || col >= this.cols || row < 0) return TILE.ROCK;
    if (row >= this.rows) return TILE.EMPTY; // falling out the bottom = death, handled elsewhere
    return this.data[row * this.cols + col];
  }

  set(col, row, t) {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return;
    this.data[row * this.cols + col] = t;
  }

  tileAt(x, y) {
    return this.get(Math.floor(x / this.size), Math.floor(y / this.size));
  }

  isSolidAt(x, y) {
    return TILE_PROPS[this.tileAt(x, y)].solid;
  }

  /** True if any tile overlapping the AABB has the given property. */
  aabbHas(left, top, right, bottom, prop) {
    const s = this.size;
    const c0 = Math.floor(left / s), c1 = Math.floor((right - 0.001) / s);
    const r0 = Math.floor(top / s), r1 = Math.floor((bottom - 0.001) / s);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (TILE_PROPS[this.get(c, r)][prop]) return true;
      }
    }
    return false;
  }

  /**
   * Exact DDA raycast against solid tiles.
   * (dx, dy) must be normalized. Returns the first solid hit within maxDist or null.
   * Hit: { x, y, dist, tile, col, row, nx, ny } where (nx, ny) is the surface normal.
   */
  raycast(ox, oy, dx, dy, maxDist) {
    const s = this.size;
    let col = Math.floor(ox / s);
    let row = Math.floor(oy / s);

    const startTile = this.get(col, row);
    if (TILE_PROPS[startTile].solid) {
      return { x: ox, y: oy, dist: 0, tile: startTile, col, row, nx: 0, ny: 0, inside: true };
    }

    const stepX = dx > 0 ? 1 : -1;
    const stepY = dy > 0 ? 1 : -1;
    const tDeltaX = dx !== 0 ? Math.abs(s / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(s / dy) : Infinity;
    let tMaxX = dx > 0 ? ((col + 1) * s - ox) / dx : dx < 0 ? (col * s - ox) / dx : Infinity;
    let tMaxY = dy > 0 ? ((row + 1) * s - oy) / dy : dy < 0 ? (row * s - oy) / dy : Infinity;

    let t = 0;
    let nx = 0, ny = 0;
    // Bound iterations defensively.
    const maxIter = Math.ceil(maxDist / s) * 2 + 4;
    for (let i = 0; i < maxIter; i++) {
      if (tMaxX < tMaxY) {
        col += stepX; t = tMaxX; tMaxX += tDeltaX; nx = -stepX; ny = 0;
      } else {
        row += stepY; t = tMaxY; tMaxY += tDeltaY; nx = 0; ny = -stepY;
      }
      if (t > maxDist) return null;
      if (row >= this.rows) return null; // below room: nothing to hit
      const tile = this.get(col, row);
      if (TILE_PROPS[tile].solid) {
        return { x: ox + dx * t, y: oy + dy * t, dist: t, tile, col, row, nx, ny, inside: false };
      }
    }
    return null;
  }

  /** True if the straight segment between two points is free of solid tiles (with end tolerance). */
  lineOfSight(x0, y0, x1, y1, tolerance = 4) {
    const dx = x1 - x0, dy = y1 - y0;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return true;
    const hit = this.raycast(x0, y0, dx / d, dy / d, d);
    return !hit || hit.dist >= d - tolerance;
  }
}

/** Build a grid from ASCII rows. Returns { grid, markers } where markers maps char → [{col,row}]. */
export function parseRoom(rows, tileSize, markerChars = 'PCE') {
  const height = rows.length;
  const width = Math.max(...rows.map((r) => r.length));
  const grid = new TileGrid(width, height, tileSize);
  const markers = {};
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const ch = rows[r][c] ?? '.';
      if (markerChars.includes(ch)) {
        (markers[ch] ||= []).push({ col: c, row: r });
        grid.set(c, r, TILE.EMPTY);
      } else {
        const t = CHAR_TO_TILE[ch];
        if (t === undefined) throw new Error(`Unknown tile '${ch}' at ${c},${r}`);
        grid.set(c, r, t);
      }
    }
  }
  return { grid, markers };
}

/**
 * Merge solid tiles of the same type into as few rectangles as possible
 * (horizontal runs, then stack identical runs vertically). Fewer physics bodies,
 * fewer internal seams for the player to snag on.
 */
export function mergeSolidRects(grid) {
  const rects = [];
  const open = new Map(); // key "c0,c1,type" -> rect being extended downward
  for (let r = 0; r < grid.rows; r++) {
    const runs = [];
    let c = 0;
    while (c < grid.cols) {
      const t = grid.get(c, r);
      if (!TILE_PROPS[t].solid) { c++; continue; }
      const start = c;
      while (c < grid.cols && grid.get(c, r) === t) c++;
      runs.push({ c0: start, c1: c - 1, type: t });
    }
    const nextOpen = new Map();
    for (const run of runs) {
      const key = `${run.c0},${run.c1},${run.type}`;
      const rect = open.get(key);
      if (rect) {
        rect.r1 = r;
        nextOpen.set(key, rect);
        open.delete(key);
      } else {
        const nr = { c0: run.c0, c1: run.c1, r0: r, r1: r, type: run.type };
        rects.push(nr);
        nextOpen.set(key, nr);
      }
    }
    open.clear();
    for (const [k, v] of nextOpen) open.set(k, v);
  }
  return rects.map((q) => ({
    ...q,
    x: q.c0 * grid.size,
    y: q.r0 * grid.size,
    w: (q.c1 - q.c0 + 1) * grid.size,
    h: (q.r1 - q.r0 + 1) * grid.size
  }));
}
