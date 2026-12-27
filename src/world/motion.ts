/**
 * Movement that comes out the same on every screen. The game was tuned at 60 pictures a second, so that is the
 * measure: at 60 these give to the last digit what adding up picture by picture gave, and at any other rate,
 * even or not, the same path. Nothing is worked out twice and nothing lags behind, as it would with fixed steps.
 */
export const FRAME = 1 / 60;

/** Metres covered in `dt` while a speed goes from `v` towards `to`. The speed itself is `damp(v, to, rate, dt)`. */
export const glide = (v: number, to: number, rate: number, dt: number) => (rate > 0 ? to * dt + (v - to) * -Math.expm1(-rate * dt) * (FRAME / Math.expm1(rate * FRAME)) : v * dt);

/** Metres risen in `dt` by something thrown up at `v`. Its speed is then `v - gravity * dt`. */
export const rise = (v: number, gravity: number, dt: number) => v * dt - (gravity * dt * (dt + FRAME)) / 2;

/** What to multiply a kick by that starts to fade in the frame it is given, or it would look stronger the shorter that frame is. */
export const settled = (rate: number, dt: number) => Math.exp(rate * (dt - FRAME));

/** The next moment of something that happens every `gap` seconds. `left` is the time that was left until now, at or below zero: what is over counts. */
export const nextBeat = (left: number, gap: number, dt: number) => (left > -dt ? left : 0) + gap;
/** Close enough to zero for a beat: sixty times a sixtieth is not quite one. */
export const DUE = 1e-6;
