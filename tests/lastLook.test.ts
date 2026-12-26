import { describe, expect, it } from 'vitest';
import { BEATS, CUT, MENU_AT, SKIP_FROM, darkAt, glowAt, howItEnded, pace, shotAt } from '../src/entities/lastLook';

const steps = (to: number) => Array.from({ length: Math.round(to * 60) + 1 }, (_, i) => i / 60);

describe('the death scene', () => {
  it('nearly stops the world, then lets it go again before the menu', () => {
    expect(pace(0.05)).toBeLessThan(0.1);
    expect(pace(0.5)).toBeLessThan(0.4);
    expect(pace(2)).toBe(1);
    expect(MENU_AT).toBeGreaterThan(2); expect(MENU_AT).toBeLessThan(3);
    expect(SKIP_FROM).toBeLessThan(MENU_AT);
  });
  it('starts in the eyes of the player and ends high above the body', () => {
    const a = shotAt(0, 1.68, 1), b = shotAt(MENU_AT, 1.68, 1);
    expect(a.back).toBe(0); expect(a.high).toBeCloseTo(1.68); expect(a.look).toBe(0);
    expect(b.high).toBeGreaterThan(4); expect(b.high).toBeGreaterThan(CUT + 1);
    expect(Math.atan2(b.high, b.back)).toBeGreaterThan(1.2); // looks almost straight down
  });
  it('never jerks the camera and never comes back down', () => {
    let was = shotAt(0, 1.02, 1);
    for (const t of steps(20).slice(1)) { const q = shotAt(t, 1.02, 1); expect(q.high).toBeGreaterThanOrEqual(was.high - 1e-9); expect(Math.hypot(q.high - was.high, q.back - was.back)).toBeLessThan(0.2); was = q; }
  });
  it('does not move the camera at all when shaking is off', () => {
    const first = shotAt(0, 1.68, 0);
    for (const t of steps(12)) expect(shotAt(t, 1.68, 0)).toEqual(first);
    expect(darkAt(0.2, 0)).toBe(1); expect(darkAt(1, 0)).toBe(0);
    for (const t of steps(3)) expect(darkAt(t, 1)).toBe(0);
  });
  it('lets the light beat slower and weaker, and never go out', () => {
    expect(BEATS[2] - BEATS[1]).toBeGreaterThan(BEATS[1] - BEATS[0]);
    expect(glowAt(BEATS[0] + 0.01)).toBeGreaterThan(glowAt(BEATS[2] + 0.01));
    for (const t of steps(30)) expect(glowAt(t)).toBeGreaterThan(0.25);
  });
  it('says in one line what happened', () => {
    expect(howItEnded('guard', 14.2, 3)).toBe('A guard shot you from 14 m. 3 were left.');
    expect(howItEnded('heavy', 0.2, 1)).toBe('The heavy shot you from 1 m. It was the last one.');
    expect(howItEnded('gunship', 40, 1)).toBe('The gunship shot you from 40 m.');
    expect(howItEnded('drone', 9, 0)).toBe('A drone shot you from 9 m.');
    expect(howItEnded('runner', 1.1, 2)).toBe('A runner got to you with the knife. 2 were left.');
    expect(howItEnded('runner', 1.1, 1)).toBe('A runner got to you with the knife. It was the last one.');
  });
});
