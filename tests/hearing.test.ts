import { describe, expect, it } from 'vitest';
import { Ears, LOUD, NOISE, SAME, carries, footNoise, hears } from '../src/entities/hearing';

const DT = 1 / 60;
/** Lets some time pass with the same noise all along, and says what the ear made of it. */
const wait = (e: Ears, secs: number, dist = 99, noise = 0, looking = false) => { const said: string[] = []; for (let t = 0; t < secs; t += DT) { const s = e.update(DT, dist, noise, looking); if (s) said.push(s); } return said; };

describe('how far the player is heard', () => {
  it('follows how they move', () => {
    expect(footNoise(0, 0)).toBe(0);
    expect(footNoise(2.4, 1)).toBeCloseTo(NOISE.creep);
    expect(footNoise(4.7, 0)).toBeCloseTo(NOISE.walk);
    expect(footNoise(7.1, 0)).toBeCloseTo(NOISE.run);
    expect(footNoise(9, 0)).toBeCloseTo(NOISE.run); // A boost pad is not louder than a sprint
  });
  it('never gets quieter by going faster', () => {
    for (const crouch of [0, 0.5, 1]) for (let v = 0; v < 8; v += 0.1) expect(footNoise(v + 0.1, crouch)).toBeGreaterThanOrEqual(footNoise(v, crouch));
  });
  it('is half as far beside running water', () => {
    expect(carries(NOISE.walk, 0)).toBe(8);
    expect(carries(NOISE.walk, 1)).toBe(4);
    expect(carries(NOISE.shot, 0.5)).toBeCloseTo(33.75);
    expect(carries(NOISE.walk, 7)).toBe(4);
  });
  it('is heard within that distance and not beyond, and silence never is', () => {
    expect(hears(7.9, 8)).toBe(true);
    expect(hears(8.1, 8)).toBe(false);
    expect(hears(0, 0)).toBe(false);
  });
});

describe('suspicion', () => {
  it('stays at nothing while nothing is heard', () => {
    const e = new Ears(); expect(wait(e, 10, 12, NOISE.walk)).toEqual([]); expect(e.level).toBe(0);
  });
  it('the first noise makes them look, not shoot', () => {
    const e = new Ears(); expect(e.update(DT, 7, NOISE.walk)).toBe('look');
    expect(e.level).toBeGreaterThan(0.3); expect(e.level).toBeLessThan(1);
  });
  it('one step more is still the same noise: there is time to stop', () => {
    const e = new Ears(); expect(wait(e, SAME - 0.1, 7, NOISE.walk)).toEqual(['look']); expect(e.level).toBeLessThan(1);
  });
  it('whoever walks on is found', () => {
    const e = new Ears(); expect(wait(e, SAME + 0.1, 7, NOISE.walk)).toEqual(['look', 'alert']); expect(e.level).toBe(1);
  });
  it('a second noise some seconds later gives the player away', () => {
    const e = new Ears(); e.update(DT, 7, NOISE.walk); expect(wait(e, 3)).toEqual([]); expect(e.update(DT, 7, NOISE.walk)).toBe('alert');
  });
  it('fades, and then the next noise is a first one again', () => {
    const e = new Ears(); e.update(DT, 7, NOISE.walk); const was = e.level; wait(e, 1); expect(e.level).toBeLessThan(was);
    wait(e, 12); expect(e.level).toBe(0); expect(e.update(DT, 7, NOISE.walk)).toBe('look');
  });
  it('does not fade away while they are still on their way to look', () => {
    const e = new Ears(); e.update(DT, 7, NOISE.walk); wait(e, 20, 99, 0, true); expect(e.level).toBeGreaterThan(0.2);
    expect(e.update(DT, 7, NOISE.walk)).toBe('alert');
  });
  it('a loud noise close by leaves no doubt', () => {
    expect(new Ears().update(DT, NOISE.shot * LOUD - 0.1, NOISE.shot)).toBe('alert');
    expect(new Ears().update(DT, NOISE.shot * LOUD + 1, NOISE.shot)).toBe('look');
    expect(new Ears().update(DT, 4, NOISE.run)).toBe('alert');
  });
  it('the nearer the noise, the more it worries them', () => {
    const far = new Ears(), close = new Ears(); far.update(DT, 16, NOISE.run); close.update(DT, 8, NOISE.run); expect(close.level).toBeGreaterThan(far.level);
  });
  it('makes no difference how fast the game runs', () => {
    const at = (dt: number) => { const e = new Ears(); e.update(dt, 7, NOISE.walk); for (let t = 0; t < 3; t += dt) e.update(dt, 99, 0); return e.level; };
    expect(at(1 / 30)).toBeCloseTo(at(1 / 120), 1);
  });
  it('creeping up behind somebody works until they could be touched', () => {
    const e = new Ears(); expect(wait(e, 20, 2.6, NOISE.creep)).toEqual([]);
  });
});
