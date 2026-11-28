// Centralized tuning values. Units: pixels, seconds (unless suffixed Ms), degrees.
// All gameplay code reads from here so feel can be tuned in one place.

export const GAME = {
  width: 1280,              // reference resolution
  height: 720,
  stepHz: 60,               // fixed simulation rate (independent of display refresh)
  maxStepsPerFrame: 5,      // avoid spiral-of-death after a stall
  tileSize: 40,
  background: 0x0b0a10
};

export const STEP_MS = 1000 / GAME.stepHz;
export const STEP_S = 1 / GAME.stepHz;

export const PLAYER = {
  width: 26,
  height: 40,
  gravity: 2300,            // px/s^2
  runSpeed: 390,            // px/s
  groundAccel: 3400,
  groundDecel: 4200,
  turnAccel: 6000,          // accel when reversing direction on ground
  airAccel: 1500,           // limited air control
  airDrag: 140,             // horizontal slow-down in air with no input (low: keeps momentum)
  jumpVelocity: 830,
  jumpCutMultiplier: 0.45,  // releasing jump early cuts upward speed (variable jump)
  coyoteTimeMs: 100,
  jumpBufferMs: 130,
  maxFallSpeed: 1150,
  maxSpeed: 1300            // absolute cap (anti-tunneling: < tile thickness per step)
};

export const GRAPPLE = {
  range: 470,               // max attach distance
  minRopeLength: 56,
  // Targeting fan, measured relative to facing: 0 = straight ahead, 90 = straight up, 180 = behind.
  sweepMinDeg: -20,
  sweepMaxDeg: 170,
  rayCount: 48,
  preferredAngleDeg: 62,    // up-and-ahead is the most desirable direction
  preferredDistanceRatio: 0.6,
  angleWeight: 1.0,
  distanceWeight: 0.55,
  ceilingBonus: 0.12,       // prefer surfaces facing down (ceilings) over walls
  floorPenalty: 0.35,       // avoid targeting the tops of platforms
  switchMargin: 0.18,       // new target must beat the current one by this much
  minHoldMs: 140,           // min time a target is held before switching
  pressGraceMs: 150,        // press with no target still attaches if one appears this soon
  tautRedirect: 0.8,        // share of radial speed turned into swing when the rope snaps taut
  tautRedirectMinSpeed: 60,
  swingAccel: 1100,         // tangential accel from left/right while swinging
  swingMaxTangentialSpeed: 950,
  obstructionDetachSteps: 4,// rope detaches after being blocked this many steps
  losTolerance: 6
};

export const CAMERA = {
  lerp: 0.12,
  lookAhead: 150,
  lookAheadLerp: 0.035,
  lookUp: 70,               // keep extra space above the player for targeting
  lookUpTouch: 120          // more on touch devices so the on-screen buttons don't cover the player
};

export const COLORS = {
  rock: 0x4a4458,
  rockEdge: 0x6d6683,
  metal: 0x2b3a44,
  metalStripe: 0xd9b23a,
  lava: 0xff5a1f,
  lavaGlow: 0xffb347,
  spike: 0xc9c2d6,
  player: 0xe8d9b0,
  playerVisor: 0x2fd3ff,
  rope: 0xd8c7a0,
  target: 0x5ce1ff,
  noTarget: 0xff4d6a,
  exit: 0x3ddc84,
  checkpointOff: 0x6b6b7a,
  checkpointOn: 0x3ddc84
};
