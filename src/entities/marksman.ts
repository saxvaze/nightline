import { lerp } from '../world/random';

/** Seconds and metres. What a marksman on a tower does with the player. */
export const MARKSMAN = {
  /** It has to see the player this long before it takes aim. */
  find: 1.1,
  /** From the red line and the tone to the shot: time enough to duck. */
  takes: 1.7,
  /** Out of sight this long, and it has lost the player. */
  lost: 0.4,
  /** Down behind its parapet after a shot, and after losing the player. */
  down: [1.7, 2.6], seek: [0.5, 1.1],
  harm: 34,
  /** Somebody who stands in the open is noticed after so many seconds, also without a shot. Running is noticed sooner. */
  notice: 5,
  /** How far off the line starts, in metres. It closes in on the player. */
  wide: 2.2,
} as const;

export interface Quarry { sees: boolean; alive: boolean; /** 0 standing still, 1 running. */ moving: number; easy: boolean; /** Nobody else is aiming: never two lines at once. */ free: boolean }
export type Said = 'aim' | 'lost' | 'fire' | null;

/** Looks for the player, takes aim for all to see, fires once, ducks. Numbers only, so the timing can be tested. */
export class Marksman {
  phase: 'seek' | 'aim' | 'down' = 'seek';
  /** How far it is with aiming, 0 to 1. */
  share = 0;
  private seen = 0; private blind = 0; private left = 0;
  constructor(private random: () => number = Math.random) {}

  get low() { return this.phase === 'down'; }
  /** How likely the shot finds somebody who is still in sight. */
  odds(q: Quarry) { return lerp(0.92, 0.3, q.moving) * (q.easy ? 0.7 : 1); }
  /** Hit, or the player is gone: down at once. */
  duck(): boolean { const was = this.phase === 'aim'; this.rest(MARKSMAN.down); return was; }
  private rest([lo, hi]: readonly [number, number]) { this.phase = 'down'; this.left = lerp(lo, hi, this.random()); this.share = this.seen = this.blind = 0; }

  update(dt: number, q: Quarry): Said {
    if (!q.alive) { const was = this.phase === 'aim'; this.phase = 'seek'; this.share = this.seen = 0; return was ? 'lost' : null; }
    if (this.phase === 'down') { if ((this.left -= dt) <= 0) this.phase = 'seek'; return null; }
    if (this.phase === 'seek') {
      this.seen = q.sees ? this.seen + dt : Math.max(0, this.seen - dt);
      if (this.seen < MARKSMAN.find * (q.easy ? 1.5 : 1) || !q.free) return null;
      this.phase = 'aim'; this.share = this.blind = 0; return 'aim';
    }
    this.blind = q.sees ? 0 : this.blind + dt;
    if (this.blind > MARKSMAN.lost) { this.phase = 'seek'; this.share = 0; this.seen = -lerp(...MARKSMAN.seek, this.random()); return 'lost'; }
    this.share += dt / (MARKSMAN.takes * (q.easy ? 1.4 : 1)); if (this.share < 1) return null;
    this.rest(MARKSMAN.down); return 'fire';
  }
}
