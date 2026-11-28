// Desktop keyboard → shared InputState.
const KEYMAP = {
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'jump',
  KeyW: 'jump',
  ArrowUp: 'jump',
  KeyE: 'grapple',
  Escape: 'pause',
  KeyP: 'pause',
  KeyR: 'restart'
};

export class KeyboardInput {
  constructor(input, target = window) {
    this.input = input;
    this.target = target;
    this.onKeyDown = (e) => {
      const action = KEYMAP[e.code];
      if (!action) return;
      e.preventDefault();
      if (e.repeat) return;
      this.input.set('keyboard', action, true);
    };
    this.onKeyUp = (e) => {
      const action = KEYMAP[e.code];
      if (!action) return;
      e.preventDefault();
      this.input.set('keyboard', action, false);
    };
    this.onBlur = () => this.input.resetSource('keyboard');
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  destroy() {
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}
