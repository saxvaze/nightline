import { describe, expect, it } from 'vitest';
import { Pace } from '../src/core/Pace';

const run = (p: Pace, ms: number, secs: number) => { let changes = 0; for (let t = 0; t < secs * 1000; t += ms) if (p.note(ms)) changes++; return changes; };

describe('Pace', () => {
  it('leaves a smooth game alone', () => { const p = new Pace(4); expect(run(p, 16.7, 60)).toBe(0); expect(p.level).toBe(0); });
  it('is also happy on a fast screen', () => { const p = new Pace(4); run(p, 8.3, 30); expect(p.level).toBe(0); });
  it('gives up sharpness when frames keep coming late', () => { const p = new Pace(4); run(p, 25, 3); expect(p.level).toBeGreaterThan(0); });
  it('stops at the last level', () => { const p = new Pace(4); run(p, 40, 60); expect(p.level).toBe(3); });
  it('ignores a single hitch, such as loading', () => { const p = new Pace(4); run(p, 16.7, 5); p.note(400); p.note(60); run(p, 16.7, 5); expect(p.level).toBe(0); });
  it('tries again later, and waits longer each time it was wrong', () => {
    const p = new Pace(4); let changes = 0;
    // A computer that manages level 1 but never level 0
    for (let t = 0; t < 300_000;) { const ms = p.level ? 16.7 : 24; if (p.note(ms)) changes++; t += ms; }
    expect(p.level).toBe(1); expect(changes).toBeLessThan(14);
  });
  it('gives a phone that holds itself to 30 a second its sharpness back', () => { const p = new Pace(6, true); run(p, 33.3, 40); expect(p.level).toBe(0); expect(run(p, 33.3, 60)).toBe(0); });
  it('still gives up sharpness on that phone when even 30 is too much', () => { const p = new Pace(6, true); run(p, 33.3, 40); run(p, 50, 5); expect(p.level).toBeGreaterThan(0); });
  it('does not take a slow phone for one that saves its battery', () => { const p = new Pace(6, true); run(p, 45, 60); expect(p.level).toBe(5); });
  it('starts over when asked', () => { const p = new Pace(4); run(p, 40, 20); p.reset(); expect(p.level).toBe(0); });
});
