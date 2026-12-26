import { describe, expect, it } from 'vitest';
import { Trail } from '../src/entities/hunt';
import { seeded } from '../src/world/random';

const from = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('searching in a gust', () => {
  it('goes to where the player was last seen, not to where the player is now', () => {
    const t = new Trail(seeded(1));
    t.see({ x: 5, z: -20 });
    expect(t.at).toEqual({ x: 5, z: -20 });
    expect(t.next()).toEqual({ x: 5, z: -20 });
  });
  it('then looks around that place, further out each time, but never wanders off', () => {
    const t = new Trail(seeded(2)), seen = { x: 0, z: 0 };
    t.see(seen); t.next();
    const early = [t.next(), t.next()], late = Array.from({ length: 30 }, () => t.next());
    for (const p of early) expect(from(p, seen)).toBeLessThan(6);
    for (const p of late) expect(from(p, seen)).toBeLessThanOrEqual(10);
    expect(Math.max(...late.map((p) => from(p, seen)))).toBeGreaterThan(6);
  });
  it('a shot gives away roughly where it came from, less exactly from further off', () => {
    const miss = (away: number) => { const r = seeded(3); let sum = 0; for (let i = 0; i < 200; i++) { const t = new Trail(r); t.hear({ x: 0, z: 0 }, away); sum += from(t.at!, { x: 0, z: 0 }); } return sum / 200; };
    expect(miss(4)).toBeLessThan(3);
    expect(miss(24)).toBeGreaterThan(miss(4) * 1.8);
    expect(miss(24)).toBeLessThan(9);
  });
  it('starts again from the newest sign of the player', () => {
    const t = new Trail(seeded(4));
    t.see({ x: 0, z: 0 }); for (let i = 0; i < 9; i++) t.next();
    t.see({ x: 30, z: 0 });
    expect(t.next()).toEqual({ x: 30, z: 0 });
  });
});
