import { clamp, smooth } from '../world/random';

/** Pixels from the middle of the stick to its rim. A CSS pixel is about the same size on every phone. */
export const STICK = 52;
/** Pushed this many times further than the rim, straight ahead, the stick can be left there: the player keeps running. */
export const LOCK = 1.75;
const DEAD = 0.14, FORWARD = Math.cos((42 * Math.PI) / 180);

export interface Stick { /** To the right. */ x: number; /** Forward. */ y: number; run: boolean; lock: boolean }

/** What a thumb means that has moved this far from where it came down. `dy` grows downwards, as on screen. */
export function stickOf(dx: number, dy: number, size = STICK): Stick {
  const far = Math.hypot(dx, dy) / size; if (far < DEAD) return { x: 0, y: 0, run: false, lock: false };
  const k = Math.min(1, (far - DEAD) / (0.92 - DEAD)) / (far * size), ahead = -dy / (far * size);
  return { x: dx * k, y: -dy * k, run: far > 0.9 && ahead > FORWARD, lock: far > LOCK && ahead > 0.85 };
}

/** How many mouse steps one pixel of a swipe is worth. A slow thumb is aiming, a quick one is turning round. */
export const lookGain = (pixelsPerSecond: number) => 2.7 + 1.5 * smooth(150, 1100, pixelsPerSecond);

/** The part of a movement that goes beyond `slop`, so a tap on a button does not also turn the view. */
export function past(dx: number, dy: number, slop: number): [number, number] {
  const d = Math.hypot(dx, dy); if (d <= slop) return [0, 0];
  const k = clamp((d - slop) / d, 0, 1); return [dx * k, dy * k];
}
