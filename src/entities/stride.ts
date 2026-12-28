import { clamp, damp } from '../world/random';

/**
 * How a body with weight speeds up, turns and stops. Plain numbers, so it can be tested without a picture.
 * People do none of it at once: a turn begins and ends gently, and whoever sets off or brakes leans into it.
 */

/** How quickly somebody reaches the way they want to go: first the will, then the body. Heavy armour takes longer. */
export const WILL = 9, WILL_HEAVY = 4.5;
/** From this far before the end of a way they slow down, and never below this share of their pace. */
const BRAKE = 1.15, LEAST = 0.34;
export const arriving = (left: number) => clamp(left / BRAKE, LEAST, 1);

/** Turning: `by` is how far there is still to go and `spin` how fast they turn now. Returns the new speed; `most` is never passed. */
export const swing = (spin: number, by: number, most: number, dt: number) => damp(spin, clamp(by * 7, -most, most), 17, dt);

/** The length of a way from here, along all its corners. Stops counting at `enough`. */
export function lengthOf(x: number, z: number, path: { x: number; z: number }[], enough = 6) {
  let sum = 0; for (const p of path) { sum += Math.hypot(p.x - x, p.z - z); if (sum > enough) return enough; x = p.x; z = p.z; } return sum;
}

/** A lean on a spring: it follows what pushes, a little late, and rocks once before it is still. */
export class Lean {
  at = 0; private v = 0;
  constructor(private stiff = 120, private soft = 13) {}
  update(to: number, dt: number) { for (let left = dt; left > 1e-9; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.v += ((to - this.at) * this.stiff - this.v * this.soft) * h; this.at += this.v * h; } return this.at; }
}
