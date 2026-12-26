import { smooth } from '../world/random';
import type { ShakeFrame } from './TrainShake';

/** The flight of the cargo barge: how far, how fast, and when it turns. `dir` 1 slides everybody to the right (+x). */
export const RIDE_SECS = 60, RIDE_LENGTH = 640, TURN_SECS = 2.2, TURN_WARNING = 3;
export const TURNS: readonly { at: number; dir: 1 | -1 }[] = [{ at: 8, dir: -1 }, { at: 17, dir: 1 }, { at: 26, dir: 1 }, { at: 34, dir: -1 }, { at: 42, dir: 1 }, { at: 50, dir: -1 }];
const START = 7, STOP = 8, PUSH = 2.8, ROLL = 0.085, SHIFT = 11, BRACE_CUT = 0.68;

/** Metres covered after `t` seconds. */
export function rideAt(t: number): number {
  const v = RIDE_LENGTH / (RIDE_SECS - (START + STOP) / 2), left = RIDE_SECS - t;
  if (t <= 0) return 0;
  if (left <= 0) return RIDE_LENGTH;
  if (t < START) return (v * t * t) / (2 * START);
  if (left < STOP) return RIDE_LENGTH - (v * left * left) / (2 * STOP);
  return v * (t - START / 2);
}

/** -1 to 1, 0 when flying straight. */
export function leanAt(t: number): number {
  const turn = TURNS.find((q) => t >= q.at && t < q.at + TURN_SECS);
  return turn ? Math.sin((Math.PI * (t - turn.at)) / TURN_SECS) * turn.dir : 0;
}

/** How far the city has slid sideways because of the turns so far. */
export const driftAt = (t: number) => TURNS.reduce((x, q) => x + q.dir * SHIFT * smooth(q.at, q.at + TURN_SECS * 1.6, t), 0);

/** The next turn, once it is close enough to announce. */
export function turnSoon(t: number): { dir: 1 | -1; secs: number } | null {
  const turn = TURNS.find((q) => t < q.at && q.at - t <= TURN_WARNING);
  return turn ? { dir: turn.dir, secs: turn.at - t } : null;
}

/** What the barge does to somebody standing on it. The same kind of answer as `TrainShake` gives. */
export class BargeSway {
  private clock = 0;

  /** `t` is the time into the ride, `brace` 0..1 how far the player has crouched, `amount` 0..1 the shake setting. */
  update(dt: number, t: number, brace: number, amount: number): ShakeFrame {
    this.clock += dt;
    const lean = leanAt(t), k = amount * (1 - brace * BRACE_CUT), c = this.clock, flying = t > 0 && t < RIDE_SECS ? 1 : 0.25;
    const zero = (v: number) => v * k || 0; // Never -0
    return {
      roll: zero(-lean * ROLL + Math.sin(c * 0.9) * 0.006 * flying), pitch: zero(Math.sin(c * 0.7 + 1) * 0.004 * flying), yaw: zero(lean * -0.02),
      x: zero(lean * 0.05), y: zero(Math.sin(c * 1.3) * 0.02 * flying),
      push: zero(lean * PUSH), spread: Math.abs(lean) * 0.008 * (1 - brace * BRACE_CUT), jolt: 0,
    };
  }
}
