// Reusable grapple-anchor behaviours. Every attachment is an anchor object with a
// common interface so special grapple objects (spinners, crumbling, moving,
// elastic anchors — Phase 2+) plug into GrappleSystem without changing it.
//
// Interface:
//   type: string
//   getPosition() -> {x, y}        current world-space attach point
//   update(dtS)                    advance anchor state (moving / crumbling)
//   constrain(player, rope)        optional: custom rope behaviour; return true if handled
//   isBroken() -> bool             anchor no longer holds (forces detach)
//   onAttach(player) / onDetach(player)

export class StandardAnchor {
  constructor(x, y, surface = null) {
    this.type = 'standard';
    this.x = x;
    this.y = y;
    this.surface = surface; // tile info, for future surface-specific rules
  }
  getPosition() { return { x: this.x, y: this.y }; }
  update() {}
  isBroken() { return false; }
  onAttach() {}
  onDetach() {}
}

export const ANCHOR_TYPES = {
  standard: StandardAnchor
};
