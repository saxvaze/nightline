/** How the head moves with the feet. Pure numbers, so the comfort rules can be tested. */
export interface Gait { x: number; y: number; roll: number; pitch: number; yaw: number }

/** Sharp at the footfall, slow at the top of the step, like a body that lands on its feet. */
const fall = (s: number) => { const t = s - Math.floor(s); return Math.sin(Math.PI * t ** 0.72); };

/**
 * `stride` counts steps, `walk` is 0 to 1 with speed, `run` is 0 to 1 when sprinting, `shake` is the setting.
 * Walking keeps a quarter of its bob at 0%; everything that running adds goes away completely.
 */
export function gait(stride: number, walk: number, run: number, shake: number): Gait {
  const a = stride * Math.PI, w = walk * Math.min(1, shake + 0.25), r = run * walk * shake, up = fall(stride), side = Math.cos(a);
  return {
    x: side * (0.022 * w + 0.034 * r),
    y: up * (0.045 * w + 0.062 * r),
    roll: -side * (0.0026 * w + 0.0165 * r),
    // The head dips as a foot lands, and the shoulders turn with each stride.
    pitch: (0.45 - up) * 0.0125 * r + Math.sin(a * 0.5) * 0.002 * r,
    yaw: side * 0.0075 * r,
  };
}
