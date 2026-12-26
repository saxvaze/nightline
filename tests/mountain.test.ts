import { describe, expect, it } from 'vitest';
import { NORTH, SOUTH, climb, edgeWalls, edgesAt, groundAt } from '../src/maps/mountainShape';
import { CollisionWorld } from '../src/world/Collision';
import { seeded } from '../src/world/random';

describe('the mountain', () => {
  it('is flat to walk on, whatever it looks like', () => {
    for (let z = SOUTH; z >= NORTH; z -= 1.7) { const { west, east } = edgesAt(z); for (let x = west; x <= east; x += 1.3) expect(Math.abs(groundAt(x, z))).toBeLessThan(0.04); }
  });
  it('drops away on the valley side and rises on the other', () => {
    for (let z = -10; z > NORTH; z -= 10) { expect(groundAt(-60, z)).toBeLessThan(-25); expect(groundAt(edgesAt(z).east + 25, z)).toBeGreaterThan(8); }
  });
  it('the valley only ever sinks on the way up', () => {
    let last = climb(0);
    for (let z = 0; z > NORTH; z -= 1) { expect(climb(z)).toBeGreaterThanOrEqual(last); last = climb(z); }
    expect(last).toBeGreaterThan(60);
  });
  it('nobody gets past the edge walls, however they run and jump', () => {
    const w = new CollisionWorld(), r = seeded(9);
    for (const e of edgeWalls()) w.add(e.x, 0, e.z, e.w, 14, e.d);
    w.add(0, 0, SOUTH + 1, 70, 14, 2); w.add(0, 0, NORTH - 1, 70, 14, 2);
    const p = { x: 0, y: 0, z: -20 }; let a = 0, up = 0;
    for (let i = 0; i < 60000; i++) {
      if (i % 40 === 0) a = r() * 6.283; if (i % 97 === 0 && !p.y) up = 9.8;
      up -= 15.5 / 60; const m = w.move(p, (Math.cos(a) * 15.5) / 60, up / 60, (Math.sin(a) * 15.5) / 60, 0.36, 1.78); if (m.grounded) up = 0;
      const { west, east } = edgesAt(p.z);
      expect(p.x).toBeGreaterThan(west - 1.2); expect(p.x).toBeLessThan(east + 1.2);
      expect(p.z).toBeLessThan(SOUTH + 0.01); expect(p.z).toBeGreaterThan(NORTH - 0.01);
    }
  });
});
