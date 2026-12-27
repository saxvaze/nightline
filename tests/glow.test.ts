import { describe, expect, it } from 'vitest';
import { CEILING, glowOf, glowShares } from '../src/core/Glow';

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
/** How much the glow covers: strength times reach, as a share of the height of the screen: the width of a blur is a number of pixels of a picture halved again and again. */
const reach = (h: number) => sum(glowShares(h).map((s, i) => s * [2, 10 / 3, 14 / 3, 6, 22 / 3][i] * 2 ** (i + 1))) / h;

describe('the glow', () => {
  it('leaves out what is not brighter than white', () => { expect(glowOf(0.9)).toBe(0); expect(glowOf(1.2)).toBeGreaterThan(1); });
  it('has a limit, however bright the light', () => { let was = 0; for (const l of [1.1, 2, 4, 8, 14, 60, 5000]) { const g = glowOf(l); expect(g).toBeGreaterThan(was); expect(g).toBeLessThanOrEqual(CEILING); was = g; } });
  it('is never stronger on a phone than on a computer, and still there', () => { for (const h of [180, 292, 356, 713, 900, 1350]) { const k = sum(glowShares(h)) / sum(glowShares(1350)); expect(k).toBeLessThanOrEqual(1.0001); expect(k).toBeGreaterThan(0.2); } });
  it('covers about as much of the screen of a phone as of a computer', () => { for (const h of [240, 292, 356, 500, 900]) expect(reach(h) / reach(1350)).toBeLessThan(1.35); });
});
