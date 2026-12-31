import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/world/Collision';
import { Land } from '../src/world/Land';
import { NavGrid } from '../src/world/Nav';

const B = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };
/** A slope of 1 in 2.5 that rises towards +x, with a ridge 6 m high at x 0 when asked for. */
const slope = () => new Land(B, 1, (x) => x * 0.4);
const ridge = () => new Land(B, 1, (x) => 6 * Math.exp(-(x * x) / 18));
const world = (land: Land) => { const w = new CollisionWorld(); w.floorY = -60; w.land = land; return w; };

describe('hills', () => {
  it('are as high between the points of the grid as the shape they were made from', () => {
    const l = slope(); for (const [x, z] of [[0.3, 0.7], [-12.45, 8.2], [33.3, -39.2]]) expect(l.at(x, z)).toBeCloseTo(x * 0.4, 5);
    expect(l.at(900, 0)).toBeCloseTo(16, 3); // Outside it goes on as at the edge
  });

  it('carry whoever walks up and down them, without a single step in the air', () => {
    const w = world(slope()), p = { x: -10, y: -4, z: 0 };
    for (const way of [1, -1]) for (let i = 0; i < 240; i++) { const r = w.move(p, way * 7.1 / 60, -1 / 60, 0, 0.35, 1.78); expect(r.grounded).toBe(true); expect(p.y).toBeCloseTo(p.x * 0.4, 1); }
  });

  it('let go of whoever jumps', () => {
    const w = world(slope()), p = { x: 0, y: 0, z: 0 }; w.move(p, 0, 0.09, 0, 0.35, 1.78); expect(p.y).toBeCloseTo(0.09, 3);
    expect(w.move(p, 0, 0.05, 0, 0.35, 1.78).grounded).toBe(false);
  });

  it('stop a shot and a look, and say where and which way they face', () => {
    const w = world(ridge()), o = { x: -20, y: 1.6, z: 0 };
    const h = w.raycast(o, { x: 1, y: 0, z: 0 }, 60)!; expect(h).not.toBeNull(); expect(w.land!.at(-20 + h.dist, 0)).toBeCloseTo(1.6, 1); expect(h.normal.y).toBeGreaterThan(0.4); expect(h.normal.x).toBeLessThan(-0.2);
    expect(w.clear(o, { x: 20, y: 1.6, z: 0 })).toBe(false); expect(w.clear({ ...o, y: 8 }, { x: 20, y: 8, z: 0 })).toBe(true); expect(w.clear(o, { x: -10, y: 1.6, z: 5 })).toBe(true);
    expect(w.raycast({ x: 5, y: 30, z: 5 }, { x: 0, y: -1, z: 0 }, 60)!.dist).toBeCloseTo(30 - w.land!.at(5, 5), 1);
  });

  it('never let a look from high up slip through a thin crest', () => {
    const w = world(ridge()); let through = 0;
    for (let i = 0; i < 400; i++) { const z = -38 + i * 0.19, o = { x: -30, y: 14, z }, to = { x: 14, y: 0.6, z }; const s = [...Array(400)].some((_, k) => { const t = k / 400; return 14 + (0.6 - 14) * t < w.land!.at(-30 + 44 * t, z) - 0.05; }); if (s === w.clear(o, to)) through++; }
    expect(through).toBe(0);
  });

  it('have a fence nobody gets over, and it lets them slide along', () => {
    const w = world(slope()); w.fence = (x, z) => 8 - Math.hypot(x, z); const p = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 400; i++) w.move(p, 0.1, -0.02, 0.04, 0.35, 1.78);
    expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(8.001); expect(p.z).toBeGreaterThan(1.5);
    expect(new NavGrid(w, B, 0.75, (x, z) => w.land!.at(x, z)).isFree(9, 0)).toBe(false);
  });

  it('lead the way round what is too steep', () => {
    const land = new Land(B, 0.5, (x, z) => (z > -10 ? 8 * Math.min(1, Math.max(0, x)) : 0)), w = world(land), nav = new NavGrid(w, B, 0.75, (x, z) => land.at(x, z));
    expect(nav.find(-5, 0, 6, -20).length).toBeGreaterThan(0); expect(nav.find(-5, 0, 6, 0)).toEqual([]);
  });
});
