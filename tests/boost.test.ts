import { describe, expect, it } from 'vitest';
import { BOOST, GRAVITY, boostGrip, launchVelocity, padUnder, type BoostKind, type Pad } from '../src/world/boost';
import { CollisionWorld } from '../src/world/Collision';
import { glide, rise } from '../src/world/motion';

const pad = (kind: BoostKind = 'leap'): Pad => ({ x: 0, y: 0, z: 0, kind });

/** Flies the way the player does, with no keys held, and reports the path. */
function fly(w: CollisionWorld, kind: BoostKind, dt = 1 / 60) {
  const p = { x: 0, y: 0, z: 0 }, v = launchVelocity(kind, 0, -5);
  let top = 0, time = 0;
  for (; time < 4; time += dt) {
    const k = Math.exp(-boostGrip(false) * dt), x = glide(v.x, 0, boostGrip(false), dt), y = rise(v.y, GRAVITY, dt), z = glide(v.z, 0, boostGrip(false), dt);
    v.x *= k; v.z *= k; v.y -= GRAVITY * dt;
    const r = w.move(p, x, y, z, 0.36, 1.78);
    top = Math.max(top, p.y);
    if (r.grounded) break;
  }
  return { p, top, time };
}

describe('Boost pads', () => {
  it('launch the way you are running, whatever your speed', () => {
    const v = launchVelocity('leap', 3, -4);
    expect(v.x / v.z).toBeCloseTo(-0.75);
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(BOOST.leap.along);
    expect(v.y).toBe(BOOST.leap.up);
  });

  it('reach the same height when you jump into them', () => {
    const peak = (above: number) => above + launchVelocity('leap', 0, -5, above).y ** 2 / (2 * GRAVITY);
    expect(peak(0.9)).toBeCloseTo(peak(0));
    expect(peak(1.29)).toBeCloseTo(peak(0));
    expect(launchVelocity('dash', 0, -5, 1.2).y).toBeGreaterThanOrEqual(0);
  });

  it('fire when you run or jump over them, not when you creep, aim or stand', () => {
    expect(padUnder([pad()], { x: 0.4, y: 0, z: 0.3 }, 4.7)).toBeTruthy();
    expect(padUnder([pad()], { x: 0.4, y: 0.8, z: 0.3 }, 4.7)).toBeTruthy();
    expect(padUnder([pad()], { x: 0, y: 0, z: 0 }, 2.92)).toBeNull();
    expect(padUnder([pad()], { x: 0, y: 0, z: 0 }, 0)).toBeNull();
    expect(padUnder([pad()], { x: 1.6, y: 0, z: 0 }, 7)).toBeNull();
    expect(padUnder([pad()], { x: 0, y: 2.6, z: 0 }, 7)).toBeNull();
  });

  it('leave a lane past them in a train aisle', () => {
    const aisle = { x: 0.45, y: 0, z: 0, kind: 'dash' as const }; // Seats start 1.02 m from the middle, the body is 0.36 m wide.
    expect(padUnder([aisle], { x: -0.4, y: 0, z: 0 }, 7)).toBeNull();
    expect(padUnder([aisle], { x: 0.1, y: 0, z: 0 }, 7)).toBe(aisle);
  });

  it('a leap clears a car right in front of it and lands well away', () => {
    const w = new CollisionWorld();
    w.add(0, 0, -5, 1.9, 1.45, 4.6);
    const { p, top, time } = fly(w, 'leap');
    expect(p.z).toBeLessThan(-10);
    expect(p.y).toBe(0);
    expect(time).toBeLessThan(1.4);
    // Higher than this and the player could step onto shop ledges or carriage roofs.
    expect(top).toBeGreaterThan(2.6); expect(top).toBeLessThan(3.2);
  });

  it('a dash fits through a train door', () => {
    const w = new CollisionWorld();
    w.add(0, 2.14, -3, 1.24, 0.96, 0.2);
    const { p, top } = fly(w, 'dash');
    expect(top).toBeLessThan(0.36);
    expect(p.z).toBeLessThan(-4.5);
  });
});
