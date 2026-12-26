import { clamp, lerp } from '../world/random';

/**
 * What enemies hear. The player makes a noise that carries so many metres; whoever is nearer than that hears it. The
 * first noise only makes somebody curious. A second one, or a loud one close by, and they know.
 */
export const NOISE = { creep: 2.5, walk: 8, run: 17, land: 10, shot: 45 } as const;
/** Inside this share of its reach a noise leaves no doubt. */
export const LOUD = 0.35;
/** For so many seconds everything belongs to the noise that was heard first: time for the player to stop. */
export const SAME = 1.6;
/** Suspicion lost in a second, and what is left of it while somebody is still on their way to look. */
const FADE = 0.09, LOOKING = 0.3;
const WALK = 4.7, RUN = 7.1, CREEP = 2.4;

/** Metres the player's feet are heard over, by how fast they move and how far they crouch (0 to 1). */
export function footNoise(speed: number, crouch: number): number {
  const up = speed < WALK ? NOISE.walk * clamp(speed / WALK, 0, 1) : lerp(NOISE.walk, NOISE.run, clamp((speed - WALK) / (RUN - WALK), 0, 1));
  return lerp(up, Math.min(up, NOISE.creep * clamp(speed / CREEP, 0, 1)), clamp(crouch, 0, 1));
}
/** The same noise beside a stream or a transformer: `muffle` 1 halves it. */
export const carries = (metres: number, muffle: number) => metres * (1 - 0.5 * clamp(muffle, 0, 1));
export const hears = (dist: number, noise: number) => noise > 0 && dist <= noise;

/** One pair of ears, and what they make of it. */
export class Ears {
  /** 0 suspects nothing, 1 is sure. */
  level = 0;
  /** Seconds since the last noise that counted. */
  private since = Infinity;

  /** Call every frame. Says `look` at a first noise and `alert` when there is no more doubt. `looking` is true while they are on their way to see what it was. */
  update(dt: number, dist: number, noise: number, looking = false): 'look' | 'alert' | null {
    this.since += dt;
    if (this.level < 1) this.level = Math.max(looking ? Math.min(this.level, LOOKING) : 0, this.level - FADE * dt);
    if (!hears(dist, noise) || this.level >= 1) return null;
    const near = 1 - dist / noise;
    if (near >= 1 - LOUD || (this.level > 0 && this.since >= SAME)) { this.level = 1; return 'alert'; }
    if (this.level > 0) return null;
    this.level = lerp(0.45, 0.8, near); this.since = 0;
    return 'look';
  }
}
