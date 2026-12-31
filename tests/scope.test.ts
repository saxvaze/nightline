import { describe, expect, it } from 'vitest';
import { BREATH, Breath, fovAt, lookIn } from '../src/entities/scope';

const run = (b: Breath, secs: number, want: boolean, duck = 0, shake = 1) => { let most = 0; for (let i = 0; i < secs * 60; i++) { const [x, y] = b.step(1 / 60, want, duck, 0, shake); most = Math.max(most, Math.hypot(x, y)); } return most; };

describe('the telescope', () => {
  it('is only there once the gun is up', () => { expect(lookIn(0.7)).toBe(0); expect(lookIn(0.95)).toBe(1); });
  it('shows things as much larger as it says', () => {
    for (const times of [4, 8]) expect(Math.tan((78 * Math.PI) / 360) / Math.tan((fovAt(78, times) * Math.PI) / 360)).toBeCloseTo(times, 6);
  });
});
describe('breath', () => {
  it('can be held for its time, then has to come back', () => {
    const b = new Breath(); run(b, BREATH.hold - 0.1, true); expect(b.spent).toBe(false); run(b, 0.2, true); expect(b.spent).toBe(true);
    run(b, 1, false); expect(b.spent).toBe(true); run(b, BREATH.back * BREATH.again, false); expect(b.spent).toBe(false);
  });
  it('makes the view nearly still', () => { const b = new Breath(), loose = run(b, 8, false); run(b, 0.8, true); expect(run(b, 1.5, true)).toBeLessThan(loose * 0.25); });
  it('is calmer when crouching', () => expect(run(new Breath(), 8, false, 1)).toBeLessThan(run(new Breath(), 8, false, 0) * 0.6));
  it('leaves the view alone when shaking is off', () => expect(run(new Breath(), 8, false, 0, 0)).toBe(0));
  it('never moves a man-sized target 100 m away out of the cross', () => expect(run(new Breath(), 20, false, 0, 1) * 100).toBeLessThan(0.45));
});
