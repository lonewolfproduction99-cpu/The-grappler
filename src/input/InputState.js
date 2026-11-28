// Shared input model. Keyboard and touch both write into this, gameplay only reads
// from it, so both control schemes produce identical behaviour.
//
// Each source (keyboard, touch) keeps its own button states; an action is "down" if
// any source holds it. Presses are counted so a press+release between two
// simulation steps is never lost.

export const ACTIONS = ['left', 'right', 'jump', 'grapple', 'pause', 'restart'];

export class InputState {
  constructor() {
    this.sources = new Map();
    this.pressCounts = Object.fromEntries(ACTIONS.map((a) => [a, 0]));
  }

  _source(name) {
    let s = this.sources.get(name);
    if (!s) {
      s = Object.fromEntries(ACTIONS.map((a) => [a, false]));
      this.sources.set(name, s);
    }
    return s;
  }

  isDown(action) {
    for (const s of this.sources.values()) if (s[action]) return true;
    return false;
  }

  set(sourceName, action, down) {
    const src = this._source(sourceName);
    if (src[action] === down) return;
    const wasDown = this.isDown(action);
    src[action] = down;
    if (!wasDown && this.isDown(action)) this.pressCounts[action]++;
  }

  /** Release everything held by one source (blur, touchcancel, etc). */
  resetSource(sourceName) {
    const src = this._source(sourceName);
    for (const a of ACTIONS) src[a] = false;
  }

  resetAll() {
    for (const name of this.sources.keys()) this.resetSource(name);
  }

  snapshot() {
    const snap = { presses: { ...this.pressCounts } };
    for (const a of ACTIONS) snap[a] = this.isDown(a);
    return snap;
  }
}

/** Tracks press edges between consecutive snapshots taken by the fixed-step loop. */
export class PressTracker {
  constructor() { this.last = null; }
  /** Returns { jump: bool, grapple: bool, ... } true if pressed since the last call. */
  update(snap) {
    const pressed = {};
    for (const a of ACTIONS) {
      pressed[a] = this.last ? snap.presses[a] !== this.last[a] : false;
    }
    this.last = { ...snap.presses };
    return pressed;
  }
}
