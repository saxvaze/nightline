import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Body, GUARDS, HEAVY } from '../src/entities/figures';
import { RUNNER } from '../src/entities/runnerLook';
import { droneModel, goDark, limpAlong } from '../src/entities/drone';
import { Enemy } from '../src/entities/Enemy';
import { MOST, Wounds, matterOf } from '../src/entities/wounds';
import type { Materials } from '../src/world/materials';
import { SURF } from '../src/world/sculpt';

const mats = { model: new THREE.MeshStandardMaterial() } as unknown as Materials;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

describe('marks on somebody', () => {
  it('keeps the newest and never more than there is room for', () => {
    const w = new Wounds(); for (let i = 0; i < MOST + 3; i++) w.add(v(i, 0, 0), 0.05, '#ffffff');
    expect(w.count).toBe(MOST); const xs = Array.from({ length: MOST }, (_, i) => w.data[i * 8]); expect(xs).toContain(MOST + 2); expect(xs).not.toContain(0);
  });
  it('makes one mark larger when the next shot lands in it, up to a limit', () => {
    const w = new Wounds(); for (let i = 0; i < 40; i++) w.add(v(0, 1, 0), 0.05, '#ffffff');
    expect(w.count).toBe(1); expect(w.data[3]).toBeGreaterThan(0.05); expect(w.data[3]).toBeLessThan(0.11);
  });
  it('cools the same at every frame rate, and the mark stays', () => {
    const after = (fps: number) => { const w = new Wounds(); w.add(v(0, 1, 0), 0.05, '#ffffff'); for (let i = 0; i < fps; i++) w.cool(1 / fps); return [w.data[4], w.data[3]]; };
    const usual = after(60); expect(usual[0]).toBeLessThan(0.6); expect(usual[1]).toBeCloseTo(0.05);
    for (const fps of [30, 144, 240]) expect(after(fps)[0]).toBeCloseTo(usual[0], 3);
  });
  it('knows what was hit', () => {
    expect(matterOf(SURF.armour[0])).toBe('plate'); expect(matterOf(SURF.ripstop[0])).toBe('cloth'); expect(matterOf(SURF.glass[0])).toBe('glass'); expect(matterOf(SURF.steel[0])).toBe('metal');
  });
});

describe('where a shot leaves its mark', () => {
  for (const look of [...GUARDS, HEAVY, RUNNER]) it(`lies on the body of the ${look.id}, wherever it stands`, () => {
    const b = new Body(mats, look); b.pose({ ...(({ hips: [0, 0.9, 0], hipYaw: 0, hipPitch: 0, hipRoll: 0, chestYaw: 0.3, chestPitch: -0.2, chestRoll: 0, headYaw: 0.2, headPitch: 0, headRoll: 0, gun: [0.1, 0, -0.25], gunYaw: 0.5, gunPitch: -0.5, gunRoll: 0, left: [-0.12, 0, 0], right: [0.12, 0, 0] }) as Parameters<Body['pose']>[0]) });
    b.root.position.set(7, 1, -4); b.root.rotation.y = 0.8; b.root.updateMatrixWorld(true);
    for (const [y, name] of [[1.62, 'head'], [1.3, 'chest'], [0.95, 'hips']] as const) for (const turn of [0, 1.5, 3, 4.5]) {
      const to = v(7, 1 + y, -4), from = to.clone().add(v(Math.sin(turn) * 8, 0.2, Math.cos(turn) * 8)), d = to.clone().sub(from).normalize(), hit = b.struck(from, d, 0.05, '#ffffff')!;
      const p = hit.at, along = p.clone().sub(from).dot(d), off = p.clone().sub(from).addScaledVector(d, -along).length();
      expect(off, `${name} ${turn}`).toBeLessThan(0.08); expect(along, `${name} ${turn}`).toBeLessThan(8.1); expect(along).toBeGreaterThan(7);
    }
  });
  it('tells each guard from the next', () => { const a = new Body(mats, GUARDS[0]), b = new Body(mats, GUARDS[0]); a.root.updateMatrixWorld(true); a.struck(v(0, 1.3, -5), v(0, 0, 1), 0.05, '#ffffff'); expect(a.wounds.count).toBe(1); expect(b.wounds.count).toBe(0); });
});

describe('a drone that has been hit', () => {
  it('is hurt after a pistol shot, and no longer once it is down', () => { const e = new Enemy('drone', mats, 0, 3, 0, 0); expect(e.hurt).toBe(false); e.damage(30, v(0, 0, 5)); expect(e.hurt).toBe(true); e.damage(30, v(0, 0, 5)); expect(e.hurt).toBe(false); });
  it('is never said of a guard', () => { const e = new Enemy('guard', mats, 0, 0, 0, 0); e.damage(60, v(0, 0, 5)); expect(e.hurt).toBe(false); });
  it('keeps its eye lit until it is down', () => {
    const lit = (m: THREE.Mesh) => { const { surf, position } = m.geometry.attributes; let eye = 0, all = 0; for (let i = 0; i < surf.count; i++) if (surf.getZ(i) > 0) { all++; if (Math.abs(position.getX(i)) < 0.07 && position.getZ(i) < -0.2) eye++; } return { eye, all }; };
    const solid = droneModel(mats).children[0].children[0] as THREE.Mesh, whole = lit(solid), clean = solid.geometry;
    limpAlong(solid); const hurt = lit(solid); expect(solid.geometry).not.toBe(clean); expect(hurt.eye).toBe(whole.eye); expect(hurt.all).toBeLessThan(whole.all);
    const was = solid.geometry; limpAlong(solid); expect(solid.geometry).toBe(was); goDark(solid); expect(lit(solid).all).toBe(0);
  });
});
