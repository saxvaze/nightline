import { clamp, damp } from '../world/random';

/** The telescope of a rifle: when it is up, how far it wanders with the breath, and how long the breath can be held. */
export const BREATH = { /** Seconds it can be held. */ hold: 4, /** Seconds until it is all back. */ back: 5, /** Below this share after running out, it cannot be held again. */ again: 0.4, /** Radians the view wanders at most, standing. */ sway: 0.0032 };

/** 0 while the gun is still coming up, 1 once the eye is behind the glass. */
export const lookIn = (aim: number) => { const k = clamp((aim - 0.74) / 0.16, 0, 1); return k * k * (3 - 2 * k); };
/** The angle of view for a magnification, both in degrees. */
export const fovAt = (fov: number, times: number) => (Math.atan(Math.tan((fov * Math.PI) / 360) / times) * 360) / Math.PI;

export class Breath {
  /** What is left, 0 to 1. */
  air = 1;
  /** Out of breath: it has to come back some way first. */
  spent = false;
  /** How calm the view is just now, 0 to 1. */
  calm = 0;
  private t = 0;

  /** `want` is the key, `duck` how far the player crouches. Returns how far the view is off, to the right and up. `amount` is the shaking the player has chosen. */
  step(dt: number, want: boolean, duck: number, move: number, amount: number): [x: number, y: number] {
    const hold = want && !this.spent && this.air > 0;
    this.air = clamp(this.air + (hold ? -dt / BREATH.hold : dt / BREATH.back), 0, 1);
    if (this.air <= 0) this.spent = true; else if (this.air >= BREATH.again) this.spent = false;
    this.calm = damp(this.calm, hold ? 1 : 0, 7, dt); this.t += dt * (this.spent ? 1.7 : 1);
    const k = BREATH.sway * amount * (1 - this.calm * 0.94) * (1 - duck * 0.5) * (1 + move * 1.6) * (this.spent ? 1.7 : 1), t = this.t;
    return [(Math.sin(t * 0.83) * 0.7 + Math.sin(t * 1.91 + 1) * 0.3) * k, (Math.sin(t * 1.31 + 2) * 0.7 + Math.sin(t * 2.6) * 0.3) * k];
  }
}
