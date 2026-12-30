import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HULLS, MOST_HEARD, Rock, SMOKES, choose, loudness, meets, pitchOf } from '../src/world/airborne';
import { flyerModel, type FlyerKind } from '../src/world/flyers';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const KINDS = Object.keys(HULLS) as FlyerKind[];

describe('hitting something in the air', () => {
  for (const kind of KINDS) it(`the boxes of the ${kind} fit what is drawn`, () => {
    const g = flyerModel(kind); g.computeBoundingBox(); const b = g.boundingBox!, all = new THREE.Box3(); for (const h of HULLS[kind]) all.union(new THREE.Box3(v(h.minX, h.minY, h.minZ), v(h.maxX, h.maxY, h.maxZ)));
    expect(b.clone().expandByScalar(0.06).containsBox(all)).toBe(true); const a = all.getSize(v(0, 0, 0)), s = b.getSize(v(0, 0, 0)); expect(a.x / s.x).toBeGreaterThan(0.6); expect(a.z / s.z).toBeGreaterThan(0.8);
  });
  it('is hit from below wherever it flies and however it leans', () => {
    const m = new THREE.Matrix4().compose(v(12, 26, -40), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 2.2, 0.3)), v(1, 1, 1)), o = v(0, 1.6, 0), d = v(12, 26.6, -40).sub(o).normalize();
    const h = meets('taxi', m, o, d, 160)!; expect(h.at.distanceTo(v(12, 26.6, -40))).toBeLessThan(2.6); expect(h.at.clone().sub(o).normalize().dot(d)).toBeCloseTo(1, 5); expect(h.normal.dot(d)).toBeLessThan(0);
    expect(meets('taxi', m, o, d, 20)).toBeNull(); expect(meets('taxi', m, o, v(0, 1, 0), 160)).toBeNull();
  });
});

describe('rocking after a hit', () => {
  const below = v(0, 1, 0), side = v(0.9, 0.4, 0);
  it('tips away from the side that was hit, and comes to rest', () => {
    const r = new Rock('taxi'); r.strike(side, below, 1); let most = 0; for (let i = 0; i < 60; i++) { r.update(1 / 60); most = Math.max(most, Math.abs(r.roll)); }
    expect(most).toBeGreaterThan(0.06); for (let i = 0; i < 600; i++) r.update(1 / 60); expect(Math.abs(r.roll) + Math.abs(r.up)).toBeLessThan(0.002);
    const left = new Rock('taxi'), right = new Rock('taxi'); left.strike(v(-0.9, 0.4, 0), below, 1); right.strike(side, below, 1); left.update(0.05); right.update(0.05); expect(left.roll * right.roll).toBeLessThan(0);
  });
  it('never leaves its lane, however long somebody fires', () => {
    for (const kind of KINDS) { const r = new Rock(kind); for (let i = 0; i < 1200; i++) { if (i % 4 === 0) r.strike(v(0.6, 0.2, i % 8 ? 0.5 : -0.5), v(0.6, 0.8, 0), 3); r.update(1 / 60); expect(Math.hypot(r.side, r.up)).toBeLessThan(1.25); expect(Math.abs(r.roll)).toBeLessThan(1); } }
  });
  it('moves the heavy ones less', () => { const at = (k: FlyerKind) => { const r = new Rock(k); r.strike(side, below, 1); r.update(0.1); return Math.abs(r.roll); }; expect(at('bus')).toBeLessThan(at('taxi') * 0.4); expect(at('hauler')).toBeLessThan(at('taxi') * 0.4); });
  it('is the same at every frame rate', () => {
    const at = (fps: number) => { const r = new Rock('sedan'); r.strike(side, v(0.3, 0.9, 0.3).normalize(), 1); for (let i = 0; i < fps * 0.5; i++) r.update(1 / fps); return [r.roll, r.up, r.pitch]; }, usual = at(60);
    for (const fps of [30, 120, 240]) at(fps).forEach((q, i) => expect(q).toBeCloseTo(usual[i], 6));
  });
  it('smokes after a few shots, not after one, and stops again', () => { const r = new Rock('sedan'); r.strike(side, below, 1); expect(r.heat).toBeLessThan(SMOKES); for (let i = 0; i < 40; i++) r.strike(side, below, 1); expect(r.heat).toBeGreaterThan(SMOKES); for (let i = 0; i < 40; i++) r.update(1); expect(r.heat).toBe(0); });
});

describe('hearing it pass', () => {
  it('swells as it comes and is gone far away', () => { expect(loudness('taxi', 25)).toBeGreaterThan(loudness('taxi', 45)); expect(loudness('taxi', 200)).toBe(0); expect(loudness('hauler', 40)).toBeGreaterThan(loudness('courier', 40)); });
  it('is higher on the way in than on the way out', () => { expect(pitchOf(-15)).toBeGreaterThan(1.02); expect(pitchOf(15)).toBeLessThan(0.98); expect(pitchOf(0)).toBe(1); });
  it('picks the loudest few, and does not change its mind over a trifle', () => {
    expect(choose([0.1, 0.5, 0, 0.4, 0.3], []).sort()).toEqual([1, 3, 4]); expect(MOST_HEARD).toBe(3);
    expect(choose([0.29, 0.5, 0, 0.4, 0.3], [0, 1, 3]).sort()).toEqual([0, 1, 3]); expect(choose([0.1, 0.5, 0, 0.4, 0.3], [0, 1, 3]).sort()).toEqual([1, 3, 4]); expect(choose([0, 0], [0])).toEqual([]);
  });
});
