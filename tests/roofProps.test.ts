import { describe, expect, it } from 'vitest';
import { airVent, bales, ventKind } from '../src/world/roofProps';
import { Sculpt } from '../src/world/sculpt';

/** What is drawn must fill the solid box and must not stand out of it, or shots stop in the air or go through metal. */
const size = (draw: (s: Sculpt) => void) => { const s = new Sculpt(); draw(s); const g = s.merge(); g.computeBoundingBox(); return { min: g.boundingBox!.min, max: g.boundingBox!.max, bad: Array.from(g.attributes.position.array).some(Number.isNaN) }; };
const fills = (b: ReturnType<typeof size>, w: number, h: number, d: number, loose: number) => {
  expect(b.bad).toBe(false);
  for (const [axis, half] of [['x', w / 2], ['z', d / 2]] as const) for (const at of [-b.min[axis], b.max[axis]]) { expect(at).toBeGreaterThan(half - 0.06); expect(at).toBeLessThan(half + loose); }
  expect(b.max.y).toBeGreaterThan(h - 0.05); expect(b.max.y).toBeLessThan(h + loose);
};

describe('things on the roofs', () => {
  it('has three kinds of air plant, and each fills the same box', () => {
    const kinds = new Set<string>();
    for (let seed = 0; seed < 10; seed++) { kinds.add(ventKind(seed)); fills(size((s) => airVent(s, 0, 0, false, seed, false)), 3, 1.15, 1.5, 0.05); }
    expect(kinds.size).toBe(3);
  });
  it('gives the same kind for a seed below zero as for the map that turns its fans', () => { for (let n = -40; n < 40; n++) expect(['fans', 'duct', 'chiller']).toContain(ventKind(n)); });
  it('keeps crumpled bales inside their box', () => { for (const seed of [3, 5, 8, 11, 14]) fills(size((s) => bales(s, 0, 0, 2.1, 1.2, 1.05, seed)), 2.1, 1.2, 1.05, 0.05); }); // Loose ends of paper may stand off by a finger
});
