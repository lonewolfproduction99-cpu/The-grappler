// Multitouch on-screen controls → shared InputState.
//
// Stuck-button protection: on every touch event the full button state is rebuilt
// from `event.touches` (the browser's list of fingers currently on screen) instead
// of tracking individual starts/ends. A missed touchend can therefore never leave
// a button held. Blur / visibility change / touchcancel also clear everything.

const MOVE_ACTIONS = ['left', 'right', 'jump', 'grapple'];
const HIT_PADDING = 14; // px of forgiveness around each button

export class TouchControls {
  constructor(input, { onPause } = {}) {
    this.input = input;
    this.onPause = onPause;
    this.root = document.getElementById('touch-controls');
    this.pauseBtn = document.getElementById('btn-pause');
    this.buttons = [...this.root.querySelectorAll('.tbtn')].map((el) => ({
      el,
      action: el.dataset.action,
      rect: null
    }));
    this.enabled = false;

    this.handleTouch = (e) => {
      if (!this.enabled) this.enable();
      // Let taps on the pause button through as a normal click.
      if (e.target === this.pauseBtn) return;
      if (e.cancelable) e.preventDefault();
      this.rebuild(e.touches);
    };
    this.clear = () => this.rebuild([]);
    this.onResize = () => this.measure();
    this.onVisibility = () => { if (document.hidden) this.clear(); };

    const opts = { passive: false };
    document.addEventListener('touchstart', this.handleTouch, opts);
    document.addEventListener('touchmove', this.handleTouch, opts);
    document.addEventListener('touchend', this.handleTouch, opts);
    document.addEventListener('touchcancel', this.handleTouch, opts);
    window.addEventListener('blur', this.clear);
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    // Block iOS pinch gestures and long-press menus.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('contextmenu', (e) => e.preventDefault());

    this.pauseBtn.addEventListener('click', (e) => {
      e.preventDefault();
      this.onPause?.();
    });

    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (coarse || navigator.maxTouchPoints > 0) this.enable();
    // Pause button is useful on desktop too.
    this.pauseBtn.classList.remove('hidden');
  }

  enable() {
    this.enabled = true;
    this.root.classList.remove('hidden');
    this.measure();
  }

  measure() {
    for (const b of this.buttons) b.rect = b.el.getBoundingClientRect();
  }

  rebuild(touches) {
    if (!this.buttons[0].rect || this.buttons[0].rect.width === 0) this.measure();
    const held = { left: false, right: false, jump: false, grapple: false };
    for (let i = 0; i < touches.length; i++) {
      const t = touches[i];
      const b = this.hit(t.clientX, t.clientY);
      if (b) held[b.action] = true;
    }
    // Left+right together cancel out in gameplay anyway; keep both for honesty.
    for (const a of MOVE_ACTIONS) this.input.set('touch', a, held[a]);
    for (const b of this.buttons) b.el.classList.toggle('active', held[b.action]);
  }

  hit(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const b of this.buttons) {
      const r = b.rect;
      if (!r) continue;
      if (x >= r.left - HIT_PADDING && x <= r.right + HIT_PADDING &&
          y >= r.top - HIT_PADDING && y <= r.bottom + HIT_PADDING) {
        const cx = (r.left + r.right) / 2;
        const cy = (r.top + r.bottom) / 2;
        const d = (x - cx) ** 2 + (y - cy) ** 2;
        if (d < bestD) { bestD = d; best = b; }
      }
    }
    return best;
  }
}
