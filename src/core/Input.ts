export type Action = 'forward' | 'back' | 'left' | 'right' | 'jump' | 'crouch' | 'sprint' | 'reload' | 'use' | 'stim' | 'weapon1' | 'weapon2' | 'weapon3' | 'fire' | 'aim';

const KEYS: Record<string, Action> = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'jump', KeyC: 'crouch', ShiftLeft: 'sprint', KeyR: 'reload', KeyE: 'use', KeyF: 'use', KeyQ: 'stim',
  Digit1: 'weapon1', Digit2: 'weapon2', Digit3: 'weapon3',
};

/** Keyboard and mouse. Reads physical keys, so it works on any keyboard layout. */
export class Input {
  active = false;
  /** Set when the browser refuses mouse capture; looking then follows the bare cursor. */
  lockless = false;
  lookX = 0;
  lookY = 0;
  wheel = 0;
  private held = new Set<Action>();
  private fresh = new Set<Action>();
  onLockLost: () => void = () => {};

  constructor(private target: HTMLElement) {
    addEventListener('keydown', (e) => {
      const a = KEYS[e.code];
      if (!a || !this.active) return;
      e.preventDefault();
      if (!e.repeat) this.press(a);
    });
    addEventListener('keyup', (e) => { const a = KEYS[e.code]; if (a) this.release(a); });
    addEventListener('mousemove', (e) => {
      if (!this.active || (!this.lockless && document.pointerLockElement !== this.target)) return;
      // Some browsers report one huge jump right after capture; drop it.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.lookX += e.movementX; this.lookY += e.movementY;
    });
    addEventListener('mousedown', (e) => { if (this.active) this.press(e.button === 2 ? 'aim' : 'fire'); });
    addEventListener('mouseup', (e) => this.release(e.button === 2 ? 'aim' : 'fire'));
    addEventListener('wheel', (e) => { if (this.active) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => { this.clear(); if (this.active) this.onLockLost(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.active) this.onLockLost(); });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.active) { this.clear(); this.onLockLost(); }
    });
  }

  /** Browsers refuse for about a second after Esc, so a quick resume needs a few tries. */
  async capture(): Promise<boolean> {
    for (let i = 0; i < 4; i++) {
      try {
        await this.target.requestPointerLock();
        // Older browsers return at once and capture a moment later.
        for (let k = 0; k < 10 && !this.captured; k++) await new Promise((r) => setTimeout(r, 30));
        if (this.captured) return true;
      } catch { await new Promise((r) => setTimeout(r, 400)); }
    }
    return false;
  }

  get captured() { return document.pointerLockElement === this.target; }

  free() { if (document.pointerLockElement) document.exitPointerLock(); }

  press(a: Action) { this.held.add(a); this.fresh.add(a); }
  release(a: Action) { this.held.delete(a); }
  is(a: Action) { return this.held.has(a); }
  /** True only on the frame the key went down. */
  hit(a: Action) { return this.fresh.has(a); }
  endFrame() { this.fresh.clear(); this.lookX = this.lookY = this.wheel = 0; }
  clear() { this.held.clear(); this.fresh.clear(); this.lookX = this.lookY = this.wheel = 0; }
}
