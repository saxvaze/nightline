import { describe, expect, it } from 'vitest';
import { CHUNK, ROUTE_LENGTH, TRAIN_SPEED, bridgeFactor, sectionAt, tunnelFactor } from '../src/maps/trainRoute';
import { TrainShake } from '../src/maps/TrainShake';

const start = (surface: string) => {
  for (let s = 0; s < ROUTE_LENGTH; s += 5) if (sectionAt(s).surface === surface) return s;
  throw new Error('missing ' + surface);
};
const peak = (s: number, brace: number, amount: number) => {
  const shake = new TrainShake(() => 0.5);
  let cam = 0, push = 0, jolts = 0, spread = 0;
  for (let t = 0; t < 8; t += 1 / 60) {
    const f = shake.update(1 / 60, s + 60 + t * 10, brace, amount);
    cam = Math.max(cam, Math.abs(f.roll) + Math.abs(f.pitch) + Math.abs(f.x) + Math.abs(f.y));
    push = Math.max(push, Math.abs(f.push));
    spread = Math.max(spread, f.spread);
    if (f.jolt > 0) jolts++;
  }
  return { cam, push, jolts, spread };
};

describe('train route', () => {
  it('has all three surfaces and loops forever', () => {
    for (const k of ['snow', 'bridge', 'tunnel']) expect(start(k)).toBeGreaterThanOrEqual(0);
    expect(sectionAt(ROUTE_LENGTH + 10)).toEqual(sectionAt(10));
  });
  it('knows what is next and how far away it is', () => {
    const a = sectionAt(10);
    expect(sectionAt(10 + a.remaining + 1).surface).toBe(a.next);
  });
  it('opens the gorge only on bridges and closes the roof only in tunnels', () => {
    expect(bridgeFactor(start('bridge') + 100)).toBe(1);
    expect(bridgeFactor(start('tunnel') + 100)).toBe(0);
    expect(tunnelFactor(start('tunnel') + 100)).toBe(1);
    expect(tunnelFactor(start('bridge') + 100)).toBe(0);
  });
  it('starts every section on a scenery chunk boundary', () => {
    for (let s = 0; s < ROUTE_LENGTH; s += CHUNK) expect(sectionAt(s + 1).surface).toBe(sectionAt(s + CHUNK - 1).surface);
  });
  it('keeps each section long enough to be felt', () => {
    let s = 0;
    while (s < ROUTE_LENGTH) {
      const sec = sectionAt(s + 1);
      expect(sec.remaining / TRAIN_SPEED).toBeGreaterThan(8);
      s += sec.remaining + 1;
    }
  });
});

describe('train shake', () => {
  it('each surface feels different', () => {
    const snow = peak(start('snow'), 0, 1), bridge = peak(start('bridge'), 0, 1), tunnel = peak(start('tunnel'), 0, 1);
    expect(bridge.push).toBeGreaterThan(snow.push * 2);
    expect(tunnel.jolts).toBeGreaterThan(0);
    expect(snow.jolts).toBe(0);
    expect(tunnel.cam).toBeGreaterThan(snow.cam);
  });
  it('bracing cuts it by more than half', () => {
    const s = start('bridge');
    expect(peak(s, 1, 1).push).toBeLessThan(peak(s, 0, 1).push / 2);
    expect(peak(s, 1, 1).cam).toBeLessThan(peak(s, 0, 1).cam / 2);
  });
  it('0% removes all motion but tunnels still cost accuracy', () => {
    const t = peak(start('tunnel'), 0, 0);
    expect(t.cam).toBe(0);
    expect(t.push).toBe(0);
    expect(t.spread).toBeGreaterThan(0);
  });
});
