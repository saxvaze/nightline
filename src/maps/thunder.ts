import { lerp } from '../world/random';

/** Seconds. A flash, `lag` later the roll, and while it rolls nobody hears a shot. */
export const THUNDER = { lag: 3, roll: 3.6, /** From one flash to the next. */ every: [10, 13], /** The first one after arriving. */ first: 4 } as const;
export type ThunderPhase = 'quiet' | 'coming' | 'roll';

/** How bright the flash still is, `t` seconds after it began: two soft beats, so nobody's eyes are hurt. 0 to 1. */
export const flashAt = (t: number) => { const beat = (s: number, k: number) => (s < 0 ? 0 : k * Math.min(1, s / 0.05) * Math.exp(-Math.max(0, s - 0.05) / 0.16)); return t < 0 || t > 2 ? 0 : Math.min(1, Math.max(beat(t, 0.75), beat(t - 0.55, 1))); };

/** The storm over the cedar wood: quiet, a flash with the thunder on its way, the roll, and round again. */
export class Thunder {
  phase: ThunderPhase = 'quiet';
  /** Seconds until the next phase. */
  left: number = THUNDER.first;
  /** Seconds since the last flash. */
  since = 99;
  /** Development only: freezes the flash at this brightness, for looking at it with a still camera. */
  hold: number | null = null;
  constructor(private random: () => number = Math.random) {}

  /** A shot fired now is heard by nobody. */
  get rolling() { return this.phase === 'roll'; }
  get flash() { return this.hold ?? flashAt(this.since); }

  /** Returns the new phase on the frame it begins. */
  update(dt: number): ThunderPhase | null {
    this.since += dt; this.left -= dt; if (this.left > 0) return null;
    if (this.phase === 'quiet') { this.phase = 'coming'; this.left += THUNDER.lag; this.since = 0; }
    else if (this.phase === 'coming') { this.phase = 'roll'; this.left += THUNDER.roll; }
    else { this.phase = 'quiet'; this.left += lerp(THUNDER.every[0], THUNDER.every[1], this.random()) - THUNDER.lag - THUNDER.roll; }
    return this.phase;
  }
}
