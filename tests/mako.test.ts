import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTS, type Act } from '../src/entities/acting';
import { Mako } from '../src/entities/mako';
import { BONES } from '../src/entities/makoCoat';
import { FACE } from '../src/entities/makoHead';
import { Room, bends } from '../src/entities/makoArms';
import type { Materials } from '../src/world/materials';
import { seeded } from '../src/world/random';

const mats = { model: new THREE.MeshStandardMaterial() } as unknown as Materials, eye = new THREE.Vector3(0, 1.65, -2);
const names = Object.keys(ACTS) as Act[];
beforeEach(() => { vi.spyOn(Math, 'random').mockImplementation(seeded(7)); });

/** Everything about the two arms that can be measured, in metres and degrees, on the standing body. */
class Ruler {
  readonly m = new Mako(mats, 0, 0, 0, 0);
  private left: THREE.SkinnedMesh; private right: THREE.SkinnedMesh; private coat: THREE.SkinnedMesh; private trunk: THREE.Object3D; private head: THREE.Mesh;
  private cuffs: number[] = [];
  constructor() {
    const find = (n: string) => this.m.root.getObjectByName(n) as THREE.SkinnedMesh; this.left = find('left'); this.right = find('right'); this.coat = find('body'); this.trunk = this.left.parent!.parent!; this.head = find('face') as THREE.Mesh;
    const at = this.coat.geometry.attributes.skinIndex, by = this.coat.geometry.attributes.skinWeight, low = ['foreL', 'cuffL', 'foreR', 'cuffR'].map((n) => BONES.indexOf(n as never));
    for (let i = 0; i < at.count; i += 5) { let k = 0; for (let j = 0; j < 4; j++) if (low.includes(at.getComponent(i, j))) k += by.getComponent(i, j); if (k > 0.8) this.cuffs.push(i); }
  }
  private points(mesh: THREE.SkinnedMesh, pick: number[]) { const inv = this.trunk.matrixWorld.clone().invert().multiply(mesh.matrixWorld); return pick.map((i) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(inv)); }
  /** Beside the face the real shape counts: a cup is held closer to it than any simple shape round the head would allow. */
  private face(v: THREE.Vector3) {
    const p = this.head.geometry.attributes.position, n = this.head.geometry.attributes.normal, q = this.trunk.localToWorld(v.clone()); this.head.worldToLocal(q); let best = 1, at = 0; for (let i = 0; i < p.count; i += 2) { const d = (p.getX(i) - q.x) ** 2 + (p.getY(i) - q.y) ** 2 + (p.getZ(i) - q.z) ** 2; if (d < best) { best = d; at = i; } }
    return Math.sqrt(best) > 0.05 ? 1 : (q.x - p.getX(at)) * n.getX(at) + (q.y - p.getY(at)) * n.getY(at) + (q.z - p.getZ(at)) * n.getZ(at);
  }
  read(close = false) {
    const { m } = this; m.root.updateMatrixWorld(true); const every = (g: THREE.SkinnedMesh, n: number) => Array.from({ length: Math.ceil(g.geometry.attributes.position.count / n) }, (_, i) => i * n);
    const step = close ? 2 : 9, L = this.points(this.left, every(this.left, step)), R = this.points(this.right, every(this.right, step)), gap = (p: THREE.Vector3[]) => Math.min(...p.map((v) => (v.y > 1.52 && v.z < -0.05 ? this.face(v) : m.room.gap(v))));
    // The cup, and the other hand
    let apart = 1; if (close) {
      const inv = this.m.root.getObjectByName('cup')!.matrix.clone().invert(), v = new THREE.Vector3();
      for (const p of L) { v.copy(p).applyMatrix4(inv); apart = Math.min(apart, Math.max(Math.hypot(v.x, v.z) - 0.035, Math.abs(v.y) - 0.055)); }
      const near = new THREE.Box3().setFromPoints(R).expandByScalar(0.05); for (const p of L) if (near.containsPoint(p)) for (const q of R) apart = Math.min(apart, p.distanceTo(q));
    }
    return { at: [gap(L), gap(R)], hand: Math.min(gap(L), gap(R)), sleeve: gap(this.points(this.coat, this.cuffs)), apart, bends: [bends(-1, m.arms[0], m.room), bends(1, m.arms[1], m.room)] };
  }
}
type Reading = ReturnType<Ruler['read']>;
/** Limits of a person, and of the cloth. A wrist goes 42 degrees sideways at most here, and no gesture may be held near that. */
function human(r: Reading, where: string, side = 42) {
  expect(r.hand, `${where}: hand in the coat ${r.at}`).toBeGreaterThan(-0.004); expect(r.sleeve, `${where}: sleeve in the coat`).toBeGreaterThan(-0.009); expect(r.apart, `${where}: hand in hand or cup`).toBeGreaterThan(0.001);
  for (const b of r.bends) {
    expect(b.behind, `${where}: elbow behind the back`).toBeLessThan(Math.min(20, b.most + 0.5)); expect(b.elbow, `${where}: elbow`).toBeGreaterThan(3); expect(b.elbow, `${where}: elbow`).toBeLessThan(145);
    expect(Math.abs(b.turn), `${where}: forearm twisted`).toBeLessThan(88); expect(Math.abs(b.bend), `${where}: wrist bent`).toBeLessThan(60); expect(Math.abs(b.side), `${where}: wrist sideways`).toBeLessThan(side);
  }
}

const REST_CUE = { eye, line: null, threat: null };

describe('Paracetamol keeps hands and elbows where a person can', () => {
  it.each(['rest', ...names])('%s, over its whole length', (a) => {
    const r = new Ruler();
    for (let i = 0; i <= 40; i++) { r.m.hold = a === 'rest' ? null : { act: a as Act, k: i / 40 }; for (let j = 0; j < 4; j++) r.m.update(1 / 30, REST_CUE); human(r.read(i % 4 === 0), `${a} at ${i / 40}`, 41); }
  });
  it('from any gesture into any other, broken off at any moment', () => {
    const r = new Ruler(), dice = seeded(3); let frame = 0;
    for (const a of names) for (const b of names) { if (a === b) continue; r.m.play(a, 2.6); for (let j = Math.floor(20 + dice() * 90); j > 0; j--) { r.m.update(1 / 60, REST_CUE); if (++frame % 9 === 0) human(r.read(frame % 54 === 0), `${a}, before ${b}`); } r.m.play(b, 2.6); for (let j = 0; j < 30; j++) { r.m.update(1 / 60, REST_CUE); if (j % 5 === 0) human(r.read(), `${a} into ${b}`); } }
  }, 60000);
  it('while running to a hiding place, crouching there, and coming back up', () => {
    const r = new Ruler(), run = (secs: number, where: string) => { for (let j = 0; j < secs * 60; j++) { r.m.update(1 / 60, REST_CUE); if (j % 6 === 0) { const v = r.read(); expect(v.hand, `${where} ${j} ${JSON.stringify(v.at)} ${r.m.arms[0].wrist.toArray()} ${r.m.arms[1].wrist.toArray()}`).toBeGreaterThan(-0.004); for (const b of v.bends) { expect(b.behind, where).toBeLessThan(b.most + 0.5); expect(b.elbow, where).toBeLessThan(150); expect(Math.abs(b.bend), where).toBeLessThan(65); expect(Math.abs(b.side), where).toBeLessThan(42); } } } };
    run(1, 'standing'); r.m.hide(4, 3); run(3, 'running and crouching'); r.m.flinch(); run(2, 'shot at'); r.m.rise(); run(2, 'coming up');
  });
  it('at every frame rate, and with somebody who walks round them', () => {
    for (const fps of [20, 144]) { const r = new Ruler(); for (let i = 0; i < fps * 9; i++) { const t = i / fps, a = t * 0.9; r.m.update(1 / fps, { eye: new THREE.Vector3(Math.sin(a) * 2, 1.65, -Math.cos(a) * 2), line: { text: 'Midnight, Orison cuts the power.', act: names[Math.floor(t / 3) % 5], t: t % 3, secs: 3 }, threat: null }); if (i % Math.round(fps / 6) === 0) human(r.read(), `${fps} a second, ${t.toFixed(1)} s`); } }
  });
});

describe('Paracetamol moves as a person does', () => {
  const place = (m: Mako) => [m.arms[0].wrist, m.arms[1].wrist, m.arms[0].elbow, m.arms[1].elbow].map((v) => v.clone());
  it.each(names)('%s has no jerk in it', (a) => {
    const m = new Mako(mats, 0, 0, 0, 0); for (let i = 0; i < 60; i++) m.update(1 / 60, REST_CUE); m.play(a, a === 'warm' ? 9 : 3); let before = place(m);
    for (let i = 0; i < 240; i++) { m.update(1 / 60, REST_CUE); const now = place(m); now.forEach((v, j) => expect(v.distanceTo(before[j]) * 60, `at ${i / 60} s`).toBeLessThan(j < 2 ? 3 : 2.6)); before = now; }
  });
  it('lets the free hand hang between two lines', () => { const m = new Mako(mats, 0, 0, 0, 0); m.play('explain', 2); for (let i = 0; i < 200; i++) m.update(1 / 60, REST_CUE); expect(m.arms[0].wrist.y).toBeLessThan(0.95); });
  it('never stands quite still, and blinks', () => {
    const m = new Mako(mats, 0, 0, 0, 0), face = m.root.getObjectByName('face') as THREE.Mesh, lid = FACE.indexOf('blink'); let before = new THREE.Vector3(), shut = 0, was = 0; 
    for (let s = 0; s < 30; s++) { for (let i = 0; i < 60; i++) { m.update(1 / 60, REST_CUE); const v = face.morphTargetInfluences![lid]; if (v > 0.8 && was <= 0.8) shut++; was = v; } const at = m.arms[1].wrist.clone().add(face.parent!.position); expect(at.distanceTo(before)).toBeGreaterThan(0.0002); before = at; }
    expect(shut).toBeGreaterThan(5); expect(shut).toBeLessThan(25);
  });
  it('talks with the whole face', () => {
    const m = new Mako(mats, 0, 0, 0, 0), face = m.root.getObjectByName('face') as THREE.Mesh, most = FACE.map(() => 0); for (let i = 0; i < 180; i++) { m.update(1 / 60, { eye, threat: null, line: { text: 'Eleven thousand people live there. They told the news it is empty.', act: 'explain', t: i / 60, secs: 3 } }); face.morphTargetInfluences!.forEach((v, j) => { most[j] = Math.max(most[j], v); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }); }
    for (const n of ['jaw', 'wide', 'round', 'press', 'brow', 'quirk', 'frown'] as const) expect(most[FACE.indexOf(n)], n).toBeGreaterThan(0.15);
  });
});

describe('the body the arms keep clear of', () => {
  it('is the coat that is drawn', () => {
    // Every point of coat and belt lies inside the shape used for the arms, or hardly outside
    const m = new Mako(mats, 0, 0, 0, 0), g = (m.root.getObjectByName('body') as THREE.SkinnedMesh).geometry, p = g.attributes.position, at = g.attributes.skinIndex, by = g.attributes.skinWeight, own = ['hips', 'hem', 'chest'].map((n) => BONES.indexOf(n as never)), room = new Room().turn(new THREE.Quaternion()), v = new THREE.Vector3(); let out = 0, many = 0, worst = '';
    for (let i = 0; i < p.count; i++) { let k = 0; for (let j = 0; j < 4; j++) if (own.includes(at.getComponent(i, j))) k += by.getComponent(i, j); if (k < 0.99) continue; v.fromBufferAttribute(p, i); many++; if (Math.abs(v.x) > 0.06 && v.y < 1.4) { const d = room.gap(v); if (d > out) { out = d; worst = v.toArray().map((q) => q.toFixed(3)).join(); } } }
    expect(many).toBeGreaterThan(3000); expect(out, worst).toBeLessThan(0.02);
  });
});
