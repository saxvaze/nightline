import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/world/Collision';
import { NavGrid } from '../src/world/Nav';

describe('NavGrid', () => {
  it('finds a way round a wall', () => {
    const w = new CollisionWorld();
    w.add(0, 0, 0, 10, 3, 1);
    const nav = new NavGrid(w, { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }, 0.5);
    const path = nav.find(0, 5, 0, -5);
    expect(path.length).toBeGreaterThan(1);
    expect(path.some((p) => Math.abs(p.x) > 5)).toBe(true);
    expect(path.at(-1)!.z).toBeCloseTo(-5, 0);
  });

  it('goes straight when nothing is in the way', () => {
    const nav = new NavGrid(new CollisionWorld(), { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }, 0.5);
    expect(nav.find(0, 5, 0, -5)).toHaveLength(1);
  });

  it('returns nothing when sealed off, and works again once the door opens', () => {
    const w = new CollisionWorld();
    const door = w.add(0, 0, 0, 40, 3, 1);
    const nav = new NavGrid(w, { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }, 0.5);
    expect(nav.find(0, 5, 0, -5)).toEqual([]);
    door.walkable = true; // unlocked but still shut
    nav.rebuild();
    expect(nav.find(0, 5, 0, -5).length).toBeGreaterThan(0);
    door.walkable = false; door.enabled = false;
    nav.rebuild();
    expect(nav.find(0, 5, 0, -5).length).toBeGreaterThan(0);
  });

  it('leads a body pressed against a narrow box round it, never through it', () => {
    // The middle bale of the barge in Skyline, where this once went wrong
    const w = new CollisionWorld(); w.add(0, -1, -179, 9, 1, 28); w.add(0.1, 0, -179.2, 1.05, 1.2, 2.1);
    const nav = new NavGrid(w, { minX: -4.5, maxX: 4.5, minZ: -193.5, maxZ: -165 }, 0.75);
    for (let x = -0.8; x <= 1; x += 0.05) for (const [from, to] of [[-177.78, -187.13], [-180.62, -170]]) {
      const p = { x, y: 0, z: from }; let way = nav.find(p.x, p.z, 0, to), t = 0;
      for (; t < 8 && Math.hypot(p.x, p.z - to) > 0.5; t += 1 / 30) {
        if (Math.round(t * 30) % 15 === 0) way = nav.find(p.x, p.z, 0, to);
        const q = way[0], d = Math.hypot(q.x - p.x, q.z - p.z); if (way.length > 1 && d < 0.4) way.shift();
        w.move(p, ((q.x - p.x) / (d || 1)) * 0.12, -0.02, ((q.z - p.z) / (d || 1)) * 0.12, 0.36, 1.78);
      }
      expect(t, `from ${x.toFixed(2)}, ${from}`).toBeLessThan(8);
    }
  });
});
