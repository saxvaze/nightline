import { describe, expect, it } from 'vitest';
import { DONE, FAR, FAR_INSIDE, LAND, REST, SOON, STILL_FROM, dimAt, pace, rideAt, roomAlong, travel, worthy } from '../src/entities/greatShot';
import { CollisionWorld } from '../src/world/Collision';

const steps = (from: number, to: number) => Array.from({ length: Math.round((to - from) * 60) + 1 }, (_, i) => from + i / 60);

describe('the great shot', () => {
  it('is over quickly, because it interrupts a fight', () => {
    expect(DONE).toBeLessThan(3); expect(LAND).toBeLessThan(DONE - 0.8); // Most of the rest belongs to the fall
  });
  it('is only for far shots, and only now and then', () => {
    const s = { dist: FAR + 4, since: Infinity, best: 0, lastFoe: false };
    expect(worthy(s)).toBe(true);
    expect(worthy({ ...s, dist: FAR - 0.1 })).toBe(false);
    expect(worthy({ ...s, dist: FAR - 2, inside: true })).toBe(true); expect(worthy({ ...s, dist: 10, inside: true })).toBe(false);
    expect(worthy({ ...s, dist: 110, scoped: true, lastFoe: false })).toBe(false); expect(worthy({ ...s, dist: 110, scoped: true, lastFoe: true })).toBe(true); expect(worthy({ ...s, dist: 40, scoped: true, lastFoe: true })).toBe(false);
    expect(worthy({ ...s, since: REST - 1, best: FAR + 4 })).toBe(false);
    expect(worthy({ ...s, since: REST, best: FAR + 4 })).toBe(true);
    // Sooner for a clearly longer one, and for the one that ends the fight
    expect(worthy({ ...s, since: SOON, best: FAR - 3 })).toBe(true);
    expect(worthy({ ...s, since: SOON, best: FAR + 4, lastFoe: true })).toBe(true);
    expect(worthy({ ...s, since: SOON - 1, best: 0, lastFoe: true })).toBe(false);
  });
  it('nearly stops the world while the bullet flies, and lets the fall be seen', () => {
    for (const t of steps(0.1, LAND - 0.02)) expect(pace(t)).toBeLessThan(0.06);
    let world = 0; for (const t of steps(LAND, DONE)) world += pace(t) / 60;
    expect(world).toBeGreaterThan(0.55); expect(pace(DONE)).toBeLessThanOrEqual(1);
  });
  it('takes the bullet all the way without ever turning back, near or far', () => {
    for (const d of [FAR_INSIDE, FAR, 30, 90]) {
      expect(travel(0, d)).toBe(0); expect(travel(LAND, d)).toBeCloseTo(d); expect(travel(DONE, d)).toBeCloseTo(d);
      let was = 0; for (const t of steps(0, DONE)) { const s = travel(t, d); expect(s).toBeGreaterThanOrEqual(was - 1e-9); was = s; }
      expect(d - travel(LAND - 0.2, d)).toBeLessThan(1.4); // Slow again in front of the target
    }
  });
  it('leaves the ride out when shaking is off', () => {
    expect(rideAt(STILL_FROM, 0)).toBe(1); expect(rideAt(LAND, 0)).toBe(1);
    expect(rideAt(0, 1)).toBe(0); expect(rideAt(LAND + 0.1, 1)).toBe(1);
  });
  it('closes the picture before the cut back and is clear while anything happens', () => {
    expect(dimAt(DONE, 1)).toBeCloseTo(1); for (const t of steps(0.15, DONE - 0.15)) expect(dimAt(t, 1)).toBe(0);
  });
  it('keeps the camera out of walls beside the path', () => {
    const w = new CollisionWorld(); w.add(1, 0, -10, 0.4, 3, 0.4); // A post beside the way
    const r = roomAlong(w, { x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }, 20, { x: 1, y: 0, z: 0 }, 2);
    expect(r(10)).toBeLessThan(0.7); expect(r(9.2)).toBeLessThan(0.7); expect(r(2)).toBeGreaterThan(1.6);
    let was = r(0); for (let s = 0; s <= 20; s += 0.1) { expect(Math.abs(r(s) - was)).toBeLessThan(0.25); was = r(s); }
  });
});
