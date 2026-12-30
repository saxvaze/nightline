import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Body, COURIER, Fall, GUARDS, HEAVY, KNEEL, READY, RUN, type Look, type Pose } from '../src/entities/figures';
import { keepMomentum, type Strain } from '../src/entities/joints';

/** A body without its skin: bones are all a fall needs. */
function bare(look: Look, pose: Pose): Body {
  const bones = new Proxy({} as Record<string, THREE.Bone>, { get: (t, n: string) => (t[n] ??= new THREE.Bone()) }), b = Object.assign(Object.create(Body.prototype), { bones, look, round: new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.1) }) as Body; b.pose(pose); return b;
}
/** The same chance every time. */
function dice(seed: number) { let s = seed * 7919 + 1; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; r(); vi.spyOn(Math, 'random').mockImplementation(r); return r; }
const KEYS = ['shoulder', 'elbow', 'hip', 'knee', 'behind'] as const, LOTS = Array.from({ length: 120 }, (_, i) => i + 1);
afterEach(() => { vi.restoreAllMocks(); });

/** Shot from any side, standing, kneeling or running. */
function die(seed: number, look: Look, power: number, thrown = false) {
  const r = dice(seed), run = r() < 0.4, way = r() * 6.28, from = r() * 6.28, v = run ? 6.5 : r() * 4, pose = run ? RUN : r() < 0.25 ? KNEEL : READY;
  return new Fall(bare(look, pose), { x: Math.sin(way) * v, z: Math.cos(way) * v, y: thrown ? 3 : undefined }, { x: Math.sin(from), z: Math.cos(from) }, { x: r() < 0.5 ? -0.1 : 0.1, y: 1.28 }, power, thrown);
}
/** Shot in the chest from the front, standing still. */
const struck = () => { dice(3); return new Fall(bare(COURIER, READY), { x: 0, z: 0 }, { x: 0, z: 1 }, { x: 0.1, y: 1.28 }, 1.15); };

describe('somebody who falls dead', () => {
  it.each([['the courier', COURIER, 1.15, false], ['a guard', GUARDS[0], 1, false], ['the heavy', HEAVY, 1, false], ['somebody thrown', GUARDS[1], 1, true]] as const)('%s never bends a joint the wrong way', (_, look, power, thrown) => {
    const all: Strain[] = [];
    for (const s of LOTS) { const f = die(s, look, power, thrown); for (let i = 0; i < 300; i++) { f.update(1 / 60, () => true); all.push(...f.strain()); } for (const q of f.strain()) for (const k of KEYS) expect(q[k], `${k} of ${s}`).toBeLessThan(6); }
    for (const k of KEYS) expect(all.filter((q) => q[k] > 15).length / all.length, k).toBeLessThan(0.002);
  });
  it('is drawn wherever it is thrown, its gun included', () => {
    let far = 0; // The camera leaves out whatever this ball does not touch
    for (const s of LOTS.slice(0, 40)) {
      dice(s); const f = new Fall(bare(GUARDS[s % 3], READY), { x: 0, z: -3.8 * 2.1, y: 2.7 * 2.1 }, { x: 0, z: -1 }, { x: 0.05, y: 1.66 }, 1.5, true), { round, bones } = f.body;
      for (let i = 0; i < 240; i++) { f.update(1 / 60, () => true); for (const n of ['hips', 'head', 'gun', 'handL', 'handR', 'footL', 'footR'] as const) expect(bones[n].position.distanceTo(round.center) + 0.9, `${n} of ${s}`).toBeLessThan(round.radius); }
      far = Math.max(far, bones.hips.position.length());
    }
    expect(far).toBeGreaterThan(4);
  });
  it('lets go of the gun: the hands drop and never come up to the face', () => {
    for (const slow of [1, 0.06]) {
      const f = struck(), b = f.body.bones; for (let t = 0; t < 0.4; t += slow / 60) { f.update(slow / 60, () => true); for (const n of ['handL', 'handR'] as const) expect(b[n].position.y).toBeLessThan(b.neck.position.y - 0.05); }
      for (const n of ['L', 'R'] as const) expect(b[`hand${n}`].position.y).toBeLessThan(b[`arm${n}`].position.y - 0.2);
    }
  });
  it('falls the same way in slow motion', () => {
    const a = struck(), b = struck(); for (let i = 0; i < 90; i++) a.update(1 / 60, () => true); for (let i = 0; i < 900; i++) b.update(1 / 600, () => true);
    for (const n of ['hips', 'chest', 'head', 'handL', 'handR', 'footL', 'footR'] as const) expect(a.body.bones[n].position.distanceTo(b.body.bones[n].position), n).toBeLessThan(0.05);
  });
  it('falls away from the shot, on its back', () => {
    const f = struck(); for (let i = 0; i < 200; i++) f.update(1 / 60, () => true); const { chest } = f.body.bones;
    expect(chest.position.z).toBeGreaterThan(0.4); expect(chest.position.y).toBeLessThan(0.4); expect(new THREE.Vector3(0, 0, -1).applyQuaternion(chest.quaternion).y).toBeGreaterThan(0.6);
  });
  it('stays on its side of a wall and never climbs it', () => {
    const wall = 0.45, clear = (a: THREE.Vector3, b: THREE.Vector3) => a.z < wall && b.z < wall, floor = (p: THREE.Vector3) => (p.z < wall ? 0 : p.y + 0.3); // From inside a wall a ray finds "ground" at once
    for (const s of LOTS) { dice(s); const f = new Fall(bare(COURIER, READY), { x: 0, z: 5 }, { x: 0, z: 1 }, { x: 0.1, y: 1.28 }, 1.15); for (let i = 0; i < 300; i++) f.update(1 / 60, clear, floor); const { hips, chest } = f.body.bones; expect(hips.position.z).toBeLessThan(wall + 0.05); expect(chest.position.y).toBeLessThan(1.2); expect(hips.position.y).toBeLessThan(0.7); }
  });
});

it('a joint can neither move nor turn a whole body', () => {
  const r = dice(5), was = Array.from({ length: 6 }, () => new THREE.Vector3(r(), r(), r())), mass = [1, 2, 3, 4, 5, 6], p = was.map((q) => q.clone().add(new THREE.Vector3(r(), r(), r()).multiplyScalar(0.01))); keepMomentum(p, was, mass);
  const push = new THREE.Vector3(), turn = new THREE.Vector3(); p.forEach((q, i) => { const d = q.clone().sub(was[i]).multiplyScalar(mass[i]); push.add(d); turn.add(was[i].clone().cross(d)); });
  expect(push.length()).toBeLessThan(1e-9); expect(turn.length()).toBeLessThan(1e-9);
});
