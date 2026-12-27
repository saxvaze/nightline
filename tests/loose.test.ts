import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/world/Collision';
import { Loose, type Body, type Build, type Carrier } from '../src/world/loose';
import { THINGS } from '../src/world/looseThings';

const TIN: Build = { knock: 'tin', mass: 0.05, size: [0.066, 0.12, 0.066], rings: [[-0.06, 0.03], [0.06, 0.03]], core: [[0, 0.028, 0, 0.031], [0, -0.028, 0, 0.031]], bounce: 0.35, grip: 0.4, roll: 0.002 };
const CARTON: Build = { knock: 'card', mass: 0.6, size: [0.42, 0.3, 0.32], points: [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x * 0.21, y * 0.15, z * 0.16] as const))), core: [[0.05, 0, 0, 0.15], [-0.05, 0, 0, 0.15]], bounce: 0.12, grip: 0.6 };
const TURN = (x: number, y: number, z: number, a: number) => { const l = Math.hypot(x, y, z), s = Math.sin(a / 2) / l; return [x * s, y * s, z * s, Math.cos(a / 2)] as const; };
const world = () => { const w = new CollisionWorld(); w.add(5, 0, 0, 0.3, 3, 20); w.add(0, 0, -4, 1.6, 1.1, 1.6); return w; };
const run = (l: Loose, secs: number, each?: () => void) => { for (let i = 0; i < secs * 60; i++) { l.update(1 / 60); each?.(); } };
/** The lowest corner of a carton. */
const lowest = (b: Body) => { let low = 9; for (const p of b.build.points ?? []) { const { qx: x, qy: y, qz: z, qw: w } = b; low = Math.min(low, b.y + 2 * (x * y + z * w) * p[0] + (1 - 2 * (x * x + z * z)) * p[1] + 2 * (y * z - x * w) * p[2]); } return low; };

/** The lowest point of a tin. */
const lowRing = (b: Body) => { const { qx: x, qz: z } = b, up = 1 - 2 * (x * x + z * z); return Math.min(...b.build.rings!.map(([h, r]) => b.y + up * h - r * Math.sqrt(Math.max(0, 1 - up * up)))); };

describe('loose things', () => {
  it('stay where they were put', () => {
    const l = new Loose(world()), b = l.add(TIN, 0, 0.06, 0), c = l.add(CARTON, 1, 0.15, 0); l.wake(b); l.wake(c); run(l, 2);
    expect(l.awake).toBe(0); for (const [q, x, y] of [[b, 0, 0.06], [c, 1, 0.15]] as const) { expect(Math.abs(q.x - x)).toBeLessThan(0.002); expect(Math.abs(q.y - y)).toBeLessThan(0.0025); expect(q.qw).toBeGreaterThan(0.9999); }
  });
  it('fall, tumble and come to rest without sinking in', () => {
    for (let k = 0; k < 24; k++) {
      const l = new Loose(world()), b = l.add(CARTON, 0, 1.2, 0, TURN(1, k, 0.5, k * 0.7)); l.wake(b); b.wx = 5 - k * 0.4; b.vx = 1; let low = 9; run(l, 6, () => { low = Math.min(low, lowest(b)); });
      expect(l.awake, `carton ${k}`).toBe(0); expect(low).toBeGreaterThan(-0.05); expect(Math.abs(lowest(b)), `carton ${k}`).toBeLessThan(0.004);
      const t = new Loose(world()), c = t.add(TIN, 0, 1.2, 0, TURN(1, k, 0.5, k * 0.7)); t.wake(c); c.wz = k; run(t, 9); expect(t.awake, `tin ${k}`).toBe(0); expect(Math.min(Math.abs(c.y - 0.03), Math.abs(c.y - 0.06)), `tin ${k} at ${c.y}`).toBeLessThan(0.003);
    }
  });
  it('lie on boxes, and fall when those are gone', () => {
    const w = world(), l = new Loose(w), b = l.add(CARTON, 0, 1.6, -4, TURN(0, 1, 0, 0.4)); l.wake(b); run(l, 3); expect(l.awake).toBe(0); expect(Math.abs(lowest(b) - 1.1)).toBeLessThan(0.004);
    w.boxes[1].enabled = false; run(l, 3); expect(l.awake).toBe(0); expect(Math.abs(lowest(b))).toBeLessThan(0.004);
  });
  it('lie on the edge of a box without dipping into it', () => {
    const l = new Loose(world()), b = l.add(CARTON, 0.7, 1.26, -4); l.wake(b); run(l, 4); expect(l.awake).toBe(0); expect(b.y).toBeGreaterThan(1.22);
  });
  it('roll, and stop rolling', () => {
    const l = new Loose(world()), b = l.add(TIN, 0, 0.03, 2, TURN(1, 0, 0, Math.PI / 2)); l.wake(b); b.vx = -1.6; run(l, 10); expect(l.awake).toBe(0); expect(b.x).toBeLessThan(-0.5); expect(b.x).toBeGreaterThan(-6); expect(b.y).toBeCloseTo(0.03, 2);
  });
  it('do not go through walls, however fast', () => {
    for (let k = 0; k < 40; k++) { const l = new Loose(world()), b = l.add(k % 2 ? TIN : CARTON, 3, 0.5 + (k % 7) * 0.1, k * 0.1 - 2, TURN(k, 1, 2, k)); l.wake(b); b.vx = 6 + (k % 8); b.wy = k - 20; let far = 0; run(l, 4, () => { far = Math.max(far, b.x); }); expect(far, `throw ${k}`).toBeLessThan(4.87); }
  });
  it('behave the same at every frame rate', () => {
    const at = [30, 60, 144, 240].map((f) => { const l = new Loose(world()), b = l.add(CARTON, 0, 0.9, 1, TURN(1, 2, 3, 1)); l.wake(b); b.vx = 2; for (let i = 0; i < f * 5; i++) l.update(1 / f); return [b.x, b.y, b.z]; });
    for (const p of at) for (let k = 0; k < 3; k++) expect(p[k]).toBeCloseTo(at[1][k], 6);
  });
  it('are gone when they fall off the roofs', () => {
    const w = new CollisionWorld(); w.floorY = -90; w.add(0, -30, 0, 10, 30, 10); const l = new Loose(w), b = l.add(TIN, 4.9, 0.06, 0), c = l.add(TIN, 0, 0.06, 0); l.wake(b); b.vx = 3; run(l, 4); expect(b.gone).toBe(true); expect(c.gone).toBe(false); expect(l.awake).toBe(0);
    expect(l.shot({ x: 5, y: -95, z: 0 }, { x: 0, y: 1, z: 0 }, 200, 1)).toBeNull();
  });
  it('travel with a sliding place, and wait while it is not there', () => {
    const w = new CollisionWorld(); w.floorY = -90; const box = w.add(0, -30, 0, 10, 30, 10), at = { x: 0, y: 0, z: 0 }, place = { group: { position: at, visible: true }, solid: true }, l = new Loose(w), b = l.add(TIN, 1, 0.06, 0, undefined, place as Carrier); l.wake(b); run(l, 1);
    at.z = 40; box.minZ += 40; box.maxZ += 40; place.solid = false; box.enabled = false; l.wake(b); run(l, 1); expect(b.y).toBeCloseTo(0.06, 2); expect(l.awake).toBe(0);
    place.solid = true; box.enabled = true; expect(l.shot({ x: -5, y: 0.06, z: 40 }, { x: 1, y: 0, z: 0 }, 20, 1)?.body).toBe(b); run(l, 1); expect(b.x).toBeGreaterThan(1.2); expect(b.gone).toBe(false);
  });
  it('fly from shots, blasts and feet, and stop nobody', () => {
    const w = world(), boxes = w.boxes.length, l = new Loose(w), heard: number[] = []; l.onKnock = (_k, _p, s) => { heard.push(s); };
    const b = l.add(TIN, 0, 0.06, 0), c = l.add(CARTON, 0, 0.15, 3), d = l.add(CARTON, -4, 0.15, 0); expect(l.shot({ x: -2, y: 0.06, z: 0 }, { x: 1, y: 0, z: 0 }, 1.5, 1)).toBeNull();
    expect(l.shot({ x: -2, y: 0.06, z: 0 }, { x: 1, y: 0, z: 0 }, 30, 1)?.body).toBe(b); run(l, 5); expect(b.x).toBeGreaterThan(0.5);
    expect(l.blast({ x: -0.5, y: 0.1, z: 3 }, 3)).toContain(c); run(l, 5); expect(c.x).toBeGreaterThan(0.6);
    for (let i = 0; i < 60; i++) l.update(1 / 60, [{ x: -5 + i * 0.08, y: 0, z: 0, vx: 4.8, vz: 0 }]); expect(d.x).toBeGreaterThan(-3); run(l, 5);
    expect(l.awake).toBe(0); expect(w.boxes.length).toBe(boxes); expect(heard.length).toBeGreaterThan(2); expect(heard.length).toBeLessThan(80); for (const s of heard) { expect(s).toBeGreaterThan(0); expect(s).toBeLessThanOrEqual(1); }
  });
  it('knock into each other and part', () => {
    const l = new Loose(world()), b = l.add(TIN, 0, 0.03, 2, TURN(1, 0, 0, Math.PI / 2)), c = l.add(TIN, 0.5, 0.03, 2, TURN(1, 0, 0, Math.PI / 2)); l.wake(b); b.vx = 2; run(l, 10); expect(c.x).toBeGreaterThan(0.6); expect(l.awake).toBe(0); expect(Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z)).toBeGreaterThan(0.05);
  });
  it('rest on what is drawn where that lies above the solid floor', () => {
    const l = new Loose(world()); l.rise = (x) => (x > 1 ? 0.05 : 0); const b = l.add(TIN, 2, 0.5, 0), c = l.add(TIN, 0, 0.5, 0); l.wake(b); l.wake(c); run(l, 4);
    expect(l.awake).toBe(0); expect(lowRing(b)).toBeCloseTo(0.05, 2); expect(lowRing(c)).toBeCloseTo(0, 2);
  });
  it('of every kind are made standing on the floor, with nothing of them under it', () => {
    for (const [name, k] of Object.entries(THINGS)) {
      const low = Math.min(...k.core.map(([, y, , r]) => y - r), ...(k.rings ?? []).map(([y]) => y), ...(k.points ?? []).map(([, y]) => y)) + k.mid; expect(Math.abs(low), name).toBeLessThan(0.002);
      const l = new Loose(world()), b = l.add(k, 0, k.mid, 0); l.wake(b); run(l, 2); expect(l.awake, name).toBe(0); expect(Math.hypot(b.x, b.y - k.mid, b.z), name).toBeLessThan(0.02);
    }
  });
});
