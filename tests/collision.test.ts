import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/world/Collision';

const body = (x: number, y: number, z: number) => ({ x, y, z });

describe('CollisionWorld', () => {
  it('stops at a wall and slides along it', () => {
    const w = new CollisionWorld();
    w.add(5, 0, 0, 1, 3, 20);
    const p = body(0, 0, 0);
    for (let i = 0; i < 100; i++) w.move(p, 0.1, 0, 0.05, 0.4, 1.8);
    expect(p.x).toBeCloseTo(4.1, 2);
    expect(p.z).toBeCloseTo(5, 1);
  });

  it('a huge single step cannot tunnel through a thin wall', () => {
    const w = new CollisionWorld();
    w.add(5, 0, 0, 0.2, 3, 20);
    const p = body(0, 0, 0);
    w.move(p, 40, 0, 0, 0.4, 1.8);
    expect(p.x).toBeLessThan(4.6);
  });

  it('steps up a kerb but not a crate', () => {
    const w = new CollisionWorld();
    w.add(2, 0, 0, 2, 0.2, 4);
    w.add(6, 0, 0, 2, 1.2, 4);
    const p = body(0, 0, 0);
    for (let i = 0; i < 80; i++) w.move(p, 0.1, -0.05, 0, 0.4, 1.8);
    expect(p.x).toBeCloseTo(4.6, 1);
  });

  it('lands on top of a box and reports ground', () => {
    const w = new CollisionWorld();
    w.add(0, 0, 0, 2, 1, 2);
    const p = body(0, 3, 0);
    let grounded = false;
    for (let i = 0; i < 100; i++) grounded = w.move(p, 0, -0.1, 0, 0.4, 1.8).grounded;
    expect(p.y).toBeCloseTo(1, 5);
    expect(grounded).toBe(true);
  });

  it('does not squeeze a body between a crate and a low roof', () => {
    const w = new CollisionWorld(); // A cargo car: walls at 2.2, roof at 2.95, a crate just too high to stand on.
    w.add(-2.48, 0, 0, 0.36, 3.3, 20); w.add(2.48, 0, 0, 0.36, 3.3, 20); w.add(0, 2.95, 0, 5, 0.4, 20);
    w.add(-1.5, 0, 0, 1.5, 1.2, 1.6);
    const jumpOver = (h: number) => {
      const p = body(0.2, 0, 0); let vy = 5.3;
      for (let i = 0; i < 90; i++) { vy -= 15.5 / 60; if (w.move(p, -0.08, vy / 60, 0, 0.36, h).grounded) vy = -1; }
      return p;
    };
    const standing = jumpOver(1.78), ducked = jumpOver(1.15);
    expect(standing.x).toBeGreaterThan(-2.3); expect(standing.y).toBeLessThan(0.01);
    expect(ducked.x).toBeGreaterThan(-2.3); expect(ducked.y).toBeCloseTo(1.2, 5);
  });

  it('lets a body stand on a crate beside a second one stacked on it', () => {
    const w = new CollisionWorld();
    w.add(-1.6, 0, 0, 1.3, 1.15, 2.2); w.add(-1.6, 1.15, 0.2, 1, 0.7, 1.1); w.add(0, 2.95, 0, 5, 0.4, 20); w.add(-2.48, 0, 0, 0.36, 3.3, 20);
    const p = body(-1.6, 1.15, -0.75);
    for (let i = 0; i < 60; i++) w.move(p, 0, -0.02, 0.05, 0.36, 1.78);
    expect(p.y).toBeCloseTo(1.15, 5); expect(p.x).toBeCloseTo(-1.6, 2); expect(p.z).toBeCloseTo(-0.71, 2);
  });

  it('never pushes a body through a wall when it stands up under a roof', () => {
    const w = new CollisionWorld();
    w.add(-2.48, 0, 0, 0.36, 3.3, 20); w.add(2.48, 0, 0, 0.36, 3.3, 20); w.add(0, 2.95, 0, 5, 0.4, 20); w.add(1.65, 0, 0, 1.1, 1.1, 1.6);
    const p = body(1.8, 1.1, 0); let vy = 5.3, h = 1.4, top = 0;
    for (let i = 0; i < 90; i++) {
      h = Math.min(1.78, h + 0.06); vy -= 15.5 / 60;
      if (w.move(p, 0.03, vy / 60, 0, 0.36, h).grounded) vy = -1;
      expect(Math.abs(p.x)).toBeLessThan(2.31); top = Math.max(top, p.y + h);
    }
    expect(top).toBeLessThan(2.96); expect(p.y).toBeCloseTo(1.1, 5);
  });

  it('still frees a body when a door shuts on it', () => {
    const w = new CollisionWorld();
    w.add(0, 0, 0, 1.24, 2.1, 0.2);
    const p = body(0, 0, 0.02);
    w.move(p, 0, 0, 0, 0.36, 1.78);
    expect(p.z).toBeCloseTo(0.46, 2);
  });

  it('casts rays to the nearest enabled box with its normal', () => {
    const w = new CollisionWorld();
    const near = w.add(0, 0, -5, 2, 2, 1);
    w.add(0, 0, -9, 2, 2, 1);
    const hit = w.raycast(body(0, 1, 0), body(0, 0, -1), 50)!;
    expect(hit.box).toBe(near);
    expect(hit.dist).toBeCloseTo(4.5);
    expect(hit.normal.z).toBe(1);
    near.enabled = false;
    expect(w.raycast(body(0, 1, 0), body(0, 0, -1), 50)!.dist).toBeCloseTo(8.5);
  });

  it('glass stops bodies but not bullets', () => {
    const w = new CollisionWorld();
    w.add(0, 0, -5, 2, 2, 1, { bulletproof: false });
    expect(w.raycast(body(0, 1, 0), body(0, 0, -1), 50)).toBeNull();
  });
});

describe('a floor made of a box', () => {
  it('holds somebody who stands up beside something that hangs over it', () => {
    for (const under of [1.05, 1.22, 1.6, 1.66]) {
      const w = new CollisionWorld(); w.floorY = -5; w.add(0, -5, 0, 20, 5, 20); w.add(0, 0, 0, 2, under, 8); w.add(0, under, 0, 2, 0.6, 8);
      const p = { x: 1.36, y: 0, z: 0 };
      for (let h = 1; h < 1.9; h += 0.002) w.move(p, -0.02, -0.02, 0, 0.36, h);
      expect([under, p.y > -0.001, p.x > 1.3]).toEqual([under, true, true]);
    }
  });
});
