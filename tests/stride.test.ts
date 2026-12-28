import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Lean, arriving, lengthOf, swing } from '../src/entities/stride';
import { Enemy, type Arena } from '../src/entities/Enemy';
import type { Materials } from '../src/world/materials';
import { CollisionWorld } from '../src/world/Collision';

describe('turning', () => {
  const turn = (by: number, most: number, dt: number) => { let spin = 0, at = 0, top = 0, first = 0, over = 0; for (let t = 0; t < 3; t += dt) { spin = swing(spin, by - at, most, dt); if (!t) first = spin; at += spin * dt; top = Math.max(top, spin); over = Math.max(over, at - by); } return { at, top, first, over }; };
  it('ends where it should, never faster than allowed', () => { const r = turn(2, 5, 1 / 60); expect(r.at).toBeCloseTo(2, 2); expect(r.top).toBeLessThanOrEqual(5); });
  it('does not start at full speed', () => { expect(turn(2, 5, 1 / 60).first).toBeLessThan(2); });
  it('hardly goes past', () => { expect(turn(2, 5, 1 / 60).over).toBeLessThan(0.12); });
  it('is nearly the same at every frame rate', () => { const at = (fps: number) => { let spin = 0, a = 0; for (let i = 0; i < fps * 0.4; i++) { spin = swing(spin, 2 - a, 5, 1 / fps); a += spin / fps; } return a; }; for (const fps of [30, 120, 240]) expect(Math.abs(at(fps) - at(60))).toBeLessThan(0.13); });
});

describe('stopping', () => {
  it('slows down before the end and never stands still on the way', () => { expect(arriving(3)).toBe(1); expect(arriving(0.6)).toBeLessThan(0.6); expect(arriving(0)).toBeGreaterThan(0.2); });
  it('counts the way round corners', () => { expect(lengthOf(0, 0, [{ x: 3, z: 0 }, { x: 3, z: 2 }])).toBeCloseTo(5); expect(lengthOf(0, 0, [])).toBe(0); expect(lengthOf(0, 0, [{ x: 90, z: 0 }], 6)).toBe(6); });
});

describe('leaning', () => {
  it('follows, rocks once and is still', () => { const l = new Lean(); let most = 0; for (let i = 0; i < 180; i++) most = Math.max(most, l.update(1, 1 / 60)); expect(l.at).toBeCloseTo(1, 2); expect(most).toBeGreaterThan(1.01); expect(most).toBeLessThan(1.4); });
});

describe('a guard on the way', () => {
  const make = (fps: number) => {
    const world = new CollisionWorld(), e = new Enemy('guard', { model: new THREE.MeshStandardMaterial() } as unknown as Materials, 0, 0, 0, 0); (e as unknown as { tempo: number }).tempo = 1;
    e.alert = true; (e as unknown as { path: unknown; rest: number; choose(): void }).path = [{ x: 0, z: -6 }]; (e as unknown as { rest: number }).rest = 9; (e as unknown as { choose(): void }).choose = () => {};
    const target = { pos: new THREE.Vector3(12, 0, -3), eye: new THREE.Vector3(12, 1.6, -3), alive: true, speed: 0 };
    const a = { target, map: { collision: world, nav: { find: () => [], isFree: () => true, bounds: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 } } }, enemies: [e], view: 90, sight: 1, blind: false, easy: false, mayFire: () => false, shoot() {}, tell() {} } as unknown as Arena;
    return { e, step: (secs: number) => { let far = 0; for (let i = 0; i < Math.round(secs * fps); i++) { const z = e.pos.z, x = e.pos.x; e.update(1 / fps, a); far = Math.max(far, Math.hypot(e.pos.x - x, e.pos.z - z) * fps); } return far; } };
  };
  it('needs a moment to reach full speed', () => { const g = make(60); g.step(0.1); const early = -g.e.pos.z; expect(early).toBeLessThan(0.16); expect(g.step(0.7)).toBeGreaterThan(3.2); });
  it('gets there and stops', () => { const g = make(60); g.step(4); expect(Math.hypot(g.e.pos.x, g.e.pos.z + 6)).toBeLessThan(0.5); expect(g.step(0.3)).toBeLessThan(0.05); });
  it('takes the same way at every frame rate', () => { const at = (fps: number) => { const g = make(fps); g.step(1); return -g.e.pos.z; }, usual = at(60); for (const fps of [30, 144]) expect(Math.abs(at(fps) - usual)).toBeLessThan(0.15); });
  it('takes a step back when hit, and does not kneel', () => { const g = make(60); (g.e as unknown as { path: unknown[] }).path = []; g.step(0.5); const x = g.e.pos.x; g.e.damage(35, { x: 12, y: 1.4, z: 0 }); g.step(0.5); expect(x - g.e.pos.x).toBeGreaterThan(0.1); expect(x - g.e.pos.x).toBeLessThan(0.7); expect(g.e.tall).toBeGreaterThan(0.9); });
});
