import { describe, expect, it } from 'vitest';
import { Flight, ROCKET, harmAt, speedAt, type Sky } from '../src/entities/rocket';

const empty: Sky = { raycast: () => null, foes: () => null };
/** A wall across the way at this z. */
const wall = (z: number): Sky => ({ raycast: (o, d, max) => { const t = (z - o.z) / d.z; return t > 0 && t <= max ? { dist: t } : null; }, foes: () => null });
const fly = (sky: Sky, dt: number) => { const f = new Flight({ x: 0, y: 4, z: 0 }, { x: 0, y: 0, z: -1 }); let t = 0, at = null; while (!at && t < 9) { at = f.update(dt, sky); t += dt; } return { at: at!, t, f }; };

describe('the round of the launcher', () => {
  it('leaves slowly, then runs', () => { expect(speedAt(0)).toBe(ROCKET.start); expect(speedAt(0.3)).toBeGreaterThan(ROCKET.start * 2); expect(speedAt(9)).toBe(ROCKET.top); });
  it('goes off at the wall and never behind it, at any speed of the pictures', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 30, 1 / 8]) { const { at } = fly(wall(-40), dt); expect(at.z).toBeGreaterThan(-40); expect(at.z).toBeLessThan(-39.6); expect(at.y).toBeCloseTo(fly(wall(-40), 1 / 60).at.y, 1); }
  });
  it('stops at whoever is in the way first', () => { const both: Sky = { ...wall(-40), foes: (o, d, max) => { const t = (-12 - o.z) / d.z; return t > 0 && t <= max ? { dist: t } : null; } }; expect(fly(both, 1 / 60).at.z).toBeCloseTo(-11.88, 1); });
  it('goes off by itself if it meets nothing', () => { expect(fly(empty, 1 / 60).t).toBeCloseTo(ROCKET.life, 1); });
  it('takes a whole group, less the further away', () => {
    expect(harmAt(0)).toBe(ROCKET.harm); expect(harmAt(ROCKET.core)).toBe(ROCKET.harm); expect(harmAt(6)).toBeGreaterThan(82); expect(harmAt(3)).toBeGreaterThan(290); expect(harmAt(ROCKET.reach)).toBe(0);
    for (let d = 0; d < 11; d += 0.25) expect(harmAt(d + 0.25)).toBeLessThanOrEqual(harmAt(d));
  });
});
