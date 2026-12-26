import { describe, expect, it } from 'vitest';
import { LOCK, STICK, lookGain, past, stickOf } from '../src/core/touch';
import { helpAim, type AimHelp } from '../src/entities/aimHelp';

describe('the stick', () => {
  it('rests in the middle and ignores a trembling thumb', () => { expect(stickOf(0, 0)).toMatchObject({ x: 0, y: 0, run: false }); expect(stickOf(4, -4)).toMatchObject({ x: 0, y: 0 }); });
  it('goes the way it is pushed', () => {
    expect(stickOf(0, -STICK).y).toBeCloseTo(1); expect(stickOf(0, STICK).y).toBeCloseTo(-1); expect(stickOf(-STICK, 0).x).toBeCloseTo(-1); expect(stickOf(STICK, 0).x).toBeCloseTo(1);
  });
  it('is slower when pushed less, and never faster than all the way', () => { const half = stickOf(0, -STICK / 2).y; expect(half).toBeGreaterThan(0.2); expect(half).toBeLessThan(0.7); const far = stickOf(300, -300); expect(Math.hypot(far.x, far.y)).toBeCloseTo(1); });
  it('runs only when pushed all the way forward', () => { expect(stickOf(0, -STICK).run).toBe(true); expect(stickOf(STICK * 0.6, -STICK).run).toBe(true); expect(stickOf(0, -STICK * 0.7).run).toBe(false); expect(stickOf(STICK, 0).run).toBe(false); expect(stickOf(0, STICK).run).toBe(false); });
  it('offers to keep running when the thumb goes well past the top', () => { expect(stickOf(0, -STICK * LOCK - 1).lock).toBe(true); expect(stickOf(0, -STICK * 1.2).lock).toBe(false); expect(stickOf(STICK * LOCK * 1.5, -STICK * LOCK).lock).toBe(false); });
});

describe('the swipe', () => {
  it('turns about half a circle for a swipe over half a phone', () => { const turn = 400 * lookGain(800) * 0.0021; expect(turn).toBeGreaterThan(2.6); expect(turn).toBeLessThan(4.2); });
  it('is finer when slow', () => { expect(lookGain(60)).toBeLessThan(lookGain(1500)); expect(lookGain(1500) / lookGain(60)).toBeLessThan(2); });
  it('swallows the first few pixels of a tap, without a jump afterwards', () => { expect(past(3, 0, 10)).toEqual([0, 0]); const [x] = past(12, 0, 10); expect(x).toBeCloseTo(2); });
});

const eye = { x: 0, y: 1.65, z: 0 }, base: AimHelp = { eye, yaw: 0, pitch: 0, aim: 0, firing: false, sinceAim: 9, lookX: 0, lookY: 0, range: 46, targets: [], clear: () => true };
const man = (x: number, z: number) => ({ x, y: 0, z, low: 0.95, high: 1.68, wide: 0.28 });
describe('aim help', () => {
  it('does nothing without anybody there', () => { expect(helpAim(base, 1 / 60)).toEqual({ slow: 1, yaw: 0, pitch: 0 }); });
  it('slows the swipe on a target and not beside it', () => { expect(helpAim({ ...base, targets: [man(0, -15)] }, 1 / 60).slow).toBeLessThan(0.75); expect(helpAim({ ...base, targets: [man(6, -15)] }, 1 / 60).slow).toBe(1); });
  it('never turns the view by itself', () => { const r = helpAim({ ...base, targets: [man(0.6, -15)] }, 1 / 60); expect(r.yaw).toBe(0); expect(r.pitch).toBe(0); });
  it('leans towards a target while firing, the right way and not past it', () => {
    let yaw = 0; const at = Math.atan2(-0.6, 15); for (let i = 0; i < 240; i++) { const r = helpAim({ ...base, yaw, firing: true, targets: [man(0.6, -15)] }, 1 / 60); expect(r.yaw).toBeLessThanOrEqual(0); yaw += r.yaw; }
    expect(yaw).toBeLessThan(-0.01); expect(yaw).toBeGreaterThanOrEqual(at - 1e-6);
  });
  it('is quick just after raising the gun', () => { const t = [man(0.8, -15)]; expect(Math.abs(helpAim({ ...base, aim: 0.5, sinceAim: 0.05, targets: t }, 1 / 60).yaw)).toBeGreaterThan(3 * Math.abs(helpAim({ ...base, aim: 1, sinceAim: 2, targets: t }, 1 / 60).yaw)); });
  it('leaves a head alone when that is where the player aims', () => { const pitch = Math.atan2(1.6 - 1.65, 15); expect(Math.abs(helpAim({ ...base, pitch, firing: true, targets: [man(0, -15)] }, 1 / 60).pitch)).toBeLessThan(1e-9); });
  it('lets go when the thumb pulls the other way', () => { expect(helpAim({ ...base, firing: true, lookX: -8, targets: [man(0.6, -15)] }, 1 / 60).yaw).toBe(0); });
  it('sees no further than the player and not through walls', () => { const t = [man(0, -20)]; expect(helpAim({ ...base, range: 11, targets: t }, 1 / 60).slow).toBe(1); expect(helpAim({ ...base, clear: () => false, targets: t }, 1 / 60).slow).toBe(1); });
});
