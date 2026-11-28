import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TileGrid, TILE, parseRoom, mergeSolidRects } from '../src/world/TileGrid.js';
import { Targeting } from '../src/grapple/Targeting.js';
import { GrappleSystem } from '../src/grapple/GrappleSystem.js';
import { InputState, PressTracker } from '../src/input/InputState.js';
import { GRAPPLE, STEP_S } from '../src/config/gameConfig.js';
import { ROOMS } from '../src/levels/index.js';

const S = 40;
function room(rows) { return parseRoom(rows, S).grid; }

const BOX = room([
  '##########',
  '#........#',
  '#........#',
  '#........#',
  '#........#',
  '#........#',
  '##########'
]);

test('raycast hits ceiling exactly at tile boundary with downward normal', () => {
  const hit = BOX.raycast(100, 200, 0, -1, 1000);
  assert.ok(hit);
  assert.equal(hit.y, 40);
  assert.equal(hit.ny, 1);
  assert.equal(hit.dist, 160);
});

test('raycast respects max distance', () => {
  assert.equal(BOX.raycast(100, 200, 0, -1, 100), null);
});

test('raycast diagonal hits wall', () => {
  const d = Math.SQRT1_2;
  const hit = BOX.raycast(200, 200, d, -d, 1000);
  assert.ok(hit);
  assert.ok(hit.x <= 360 + 1e-6 && hit.y >= 40 - 1e-6);
});

test('line of sight blocked by a pillar', () => {
  const g = room([
    '##########',
    '#...#....#',
    '#...#....#',
    '#........#',
    '##########'
  ]);
  assert.equal(g.lineOfSight(60, 60, 300, 60), false);
  assert.equal(g.lineOfSight(60, 140, 300, 140), true);
});

test('mergeSolidRects covers every solid tile exactly once', () => {
  for (const data of ROOMS) {
    const { grid } = parseRoom(data.tiles, S);
    const rects = mergeSolidRects(grid);
    const cover = new Uint8Array(grid.cols * grid.rows);
    for (const r of rects) {
      for (let row = r.r0; row <= r.r1; row++)
        for (let c = r.c0; c <= r.c1; c++) {
          assert.equal(grid.get(c, row), r.type);
          cover[row * grid.cols + c]++;
        }
    }
    for (let row = 0; row < grid.rows; row++)
      for (let c = 0; c < grid.cols; c++) {
        const solid = grid.get(c, row) === TILE.ROCK || grid.get(c, row) === TILE.METAL;
        assert.equal(cover[row * grid.cols + c], solid ? 1 : 0, `tile ${c},${row}`);
      }
    assert.ok(rects.length < grid.cols * grid.rows / 4, 'merging should reduce body count');
  }
});

test('targeting prefers ceiling above-ahead and ignores metal', () => {
  const g = room([
    '####################',
    '####################',
    '#..........XXXX....#',
    '#..................#',
    '#..................#',
    '#..................#',
    '#..................#',
    '####################'
  ]);
  const t = new Targeting(g, GRAPPLE);
  // standing under the metal patch facing right
  const tgt = t.update(470, 260, 1, 16.67);
  assert.ok(tgt, 'should find a target');
  assert.equal(g.tileAt(tgt.x, tgt.y - 1), TILE.ROCK, 'target must be rock, not metal');
  assert.ok(tgt.y < 260, 'target should be above');
});

test('targeting returns null when everything in range is non-grappleable', () => {
  const g = room([
    'XXXXXXXXXX',
    'X........X',
    'X........X',
    'X........X',
    'XXXXXXXXXX'
  ]);
  const t = new Targeting(g, GRAPPLE);
  assert.equal(t.update(200, 140, 1, 16.67), null);
});

test('targeting is stable: small movements do not switch target', () => {
  const g = room([
    '##############################',
    '#............................#',
    '#............................#',
    '#............................#',
    '#............................#',
    '#............................#',
    '#............................#',
    '##############################'
  ]);
  const t = new Targeting(g, GRAPPLE);
  let switches = 0;
  let prev = null;
  for (let x = 200; x < 260; x += 2) {
    const tgt = t.update(x, 240, 1, 16.67);
    if (prev && (tgt.x !== prev.x || tgt.y !== prev.y)) switches++;
    prev = { x: tgt.x, y: tgt.y };
  }
  assert.ok(switches <= 1, `switched ${switches} times`);
});

test('rope constraint removes only outward radial velocity (tangential preserved)', () => {
  const g = BOX;
  const sys = new GrappleSystem(g, new Targeting(g, GRAPPLE), GRAPPLE);
  const player = { x: 200, y: 200, vx: 0, vy: 0, facing: 1, grounded: false };
  sys.attach({ x: 200, y: 40 }, player);
  assert.equal(sys.ropeLength, 160);
  // already-taut rope stretched straight down with velocity (300 sideways, 200 outward)
  sys.taut = true;
  player.y = 210; player.vx = 300; player.vy = 200;
  const fix = sys.constrain(player);
  assert.ok(fix);
  assert.equal(fix.y, 200);
  assert.equal(fix.vy, 0);
  assert.equal(fix.vx, 300);
});

test('rope snapping taut redirects falling speed into the swing', () => {
  const sys = new GrappleSystem(BOX, new Targeting(BOX, GRAPPLE), GRAPPLE);
  const player = { x: 200, y: 200, vx: 100, vy: 0, facing: 1, grounded: false };
  sys.attach({ x: 200, y: 40 }, player);
  player.y = 205; player.vx = 100; player.vy = 600; // falling hard when rope snaps
  const fix = sys.constrain(player);
  assert.equal(fix.vy, 0);
  assert.ok(fix.vx > 400, `expected strong swing, got ${fix.vx}`);
  assert.ok(Math.hypot(fix.vx, fix.vy) <= Math.hypot(100, 600), 'never gains energy');
});

test('pendulum keeps energy and release keeps tangential velocity', () => {
  const g = room([
    '##############################',
    ...Array(14).fill('#............................#'),
    '##############################'
  ]);
  const sys = new GrappleSystem(g, new Targeting(g, GRAPPLE), GRAPPLE);
  const p = { x: 400, y: 300, vx: 400, vy: 0, facing: 1, grounded: false };
  sys.attach({ x: 600, y: 40 }, p);
  const L = sys.ropeLength;
  let maxSpeed = 0;
  for (let i = 0; i < 300; i++) {
    p.vy += 2300 * STEP_S;
    p.x += p.vx * STEP_S; p.y += p.vy * STEP_S;
    const fix = sys.constrain(p);
    if (fix) Object.assign(p, fix);
    const d = Math.hypot(p.x - 600, p.y - 40);
    assert.ok(d <= L + 1e-6, 'never beyond rope length');
    maxSpeed = Math.max(maxSpeed, Math.hypot(p.vx, p.vy));
  }
  assert.ok(sys.attached);
  const before = { vx: p.vx, vy: p.vy };
  sys.detach(p);
  assert.equal(p.vx, before.vx);
  assert.equal(p.vy, before.vy);
  assert.ok(maxSpeed > 400 && maxSpeed < 2000, `speed ${maxSpeed}`);
});

test('rope detaches when obstructed', () => {
  const g = room([
    '##########',
    '#........#',
    '#...#....#',
    '#...#....#',
    '#........#',
    '##########'
  ]);
  const sys = new GrappleSystem(g, new Targeting(g, GRAPPLE), GRAPPLE);
  const p = { x: 100, y: 180, vx: 0, vy: 0, facing: 1, grounded: false };
  sys.attach({ x: 300, y: 40 }, p);
  p.x = 100; p.y = 100; // pillar now between? move to where line crosses pillar
  p.x = 60; p.y = 140;
  for (let i = 0; i < GRAPPLE.obstructionDetachSteps + 1; i++) sys.constrain(p);
  assert.equal(sys.attached, false);
});

test('input: press between steps is not lost; sources merge', () => {
  const inp = new InputState();
  const tr = new PressTracker();
  tr.update(inp.snapshot());
  inp.set('touch', 'grapple', true);
  inp.set('touch', 'grapple', false);
  const pressed = tr.update(inp.snapshot());
  assert.equal(pressed.grapple, true);
  inp.set('keyboard', 'left', true);
  inp.set('touch', 'left', true);
  inp.set('touch', 'left', false);
  assert.equal(inp.isDown('left'), true);
  inp.resetSource('keyboard');
  assert.equal(inp.isDown('left'), false);
});

test('sandbox room has spawn, exit and valid size', () => {
  const { grid, markers } = parseRoom(ROOMS[0].tiles, S);
  assert.ok(markers.P?.length === 1);
  assert.ok(markers.E?.length >= 1);
  assert.ok(grid.height >= 720);
});
