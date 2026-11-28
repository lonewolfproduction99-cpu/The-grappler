# Grappler

A physics-based 2D landscape platformer: an underground explorer with a grappling
gun swings through caves, mines and volcanic chambers. Built with **Phaser 3**,
**Matter.js** (bundled with Phaser), **JavaScript** and **Vite**.

**Playtest:** https://lonewolfproduction99-cpu.github.io/the-grappler/
(add `?debug` to the URL for an FPS / velocity readout, `?physics` to draw Matter bodies)

## Status

**Phase 1 — Core physics sandbox** (current): running, jumping (coyote time, jump
buffering, variable height), terrain collision with anti-tunnelling, automatic
grapple targeting with line-of-sight, swinging, momentum-preserving release,
non-grappleable surfaces, lava/spike death with instant respawn, checkpoints,
camera, touch + keyboard controls.

Later phases (spinners and special anchors, room progression, save data, hazards,
the eight prototype rooms) are listed in the design brief and are not started yet.

## Controls

| Action | Desktop | Mobile |
|--------|---------|--------|
| Move | A / D (or ← / →) | ◀ ▶ buttons, lower-left |
| Jump | Space (or W / ↑) | JUMP, lower-right |
| Grapple | **hold** E — release to let go | **hold** GRAPPLE — release to let go |
| Pause | Esc (or P) | II button, top-right |
| Restart from checkpoint | R | — |

All controls go through one shared input system (`src/input/InputState.js`), so
touch and keyboard behave identically. Touch supports multitouch (move + jump +
grapple at once). Mobile goes fullscreen on the first tap.

## Project structure

```
index.html                 page shell, touch-control DOM, gesture blocking
src/
  main.js                  Phaser game config (1280x720 reference, EXPAND scaling, Matter)
  config/gameConfig.js     ALL tuning values: movement, gravity, grapple, camera, colours
  input/                   InputState (shared), KeyboardInput, TouchControls
  world/TileGrid.js        tile types, grid raycasts, line of sight, body merging (pure JS)
  world/Room.js            builds a room: Matter bodies, baked visuals, checkpoints, exit
  world/CameraController.js
  entities/Player.js       movement controller + Matter body
  grapple/Targeting.js     automatic target selection (pure JS)
  grapple/GrappleSystem.js attach/detach, swing input, rope constraint (pure JS)
  grapple/anchors.js       anchor interface for special grapple objects
  levels/                  handcrafted ASCII room data
  scenes/                  TitleScene, GameScene (fixed-timestep loop)
  ui/                      HUD, CSS
tests/                     Node unit tests for the pure-JS core
```

### Physics notes

- The simulation steps at a **fixed 60 Hz** regardless of display rate; rendering
  interpolates between steps, so 90/120 Hz screens stay smooth and physics is identical.
- Gravity and movement are applied in px/s by the player controller; Matter handles
  collision response.
- The rope is an inextensible distance constraint with slack: only outward radial
  velocity is removed, so tangential momentum is kept on attach and release. The
  rope detaches if terrain blocks it (no rope wrapping yet).
- Anti-tunnelling: speed is capped below one tile per step, plus a swept grid check.

### Level format

Rooms are arrays of strings in `src/levels/`. Legend: `#` rock (grappleable),
`X` metal (not grappleable), `L` lava, `^` spikes, `P` spawn, `C` checkpoint, `E` exit.

## Development

```bash
npm install
npm run dev       # local dev server (also reachable on your LAN)
npm test          # unit tests
npm run build     # production build -> dist/
npm run preview   # serve the production build
```

## Deployment

Every push to **`main`** runs `.github/workflows/deploy.yml`: install → unit tests →
Vite build → deploy to GitHub Pages. `vite.config.js` uses `base: './'` so all asset
paths are relative and work under the `/the-grappler/` subdirectory.

Pages must be set to **Source: GitHub Actions** (Settings → Pages). This is already
configured for this repo.

## Assets

Placeholder graphics only. Any added asset must be listed in [CREDITS.md](CREDITS.md)
with source, author and license.
