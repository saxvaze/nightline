import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SURF, Sculpt } from '../src/world/sculpt';
import { FINISHES, KINDS, WEAVES, grainOf, pack, timber, turned, unpack, woven } from '../src/world/timber';
import { skinOfSurf } from '../src/world/damage';

const ways = (g: THREE.BufferGeometry) => { const s = g.attributes.surf; return unpack(s.getY(0)); };

describe('Wood', () => {
  it('keeps kind, finish, number and grain in one number that a float holds exactly', () => {
    for (const k of KINDS) for (const f of FINISHES) for (const seed of [0, 7, 31]) for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0.6, 0.64, -0.48]]) {
      const spec = timber(k, f)[1], n = new THREE.Vector3(...d).normalize(), q = pack(spec, seed, n), back = unpack(q);
      expect(Math.fround(q)).toBe(q); expect([back.spec, back.seed]).toEqual([spec, seed]); expect(Math.abs(back.d.dot(n))).toBeGreaterThan(0.998);
    }
  });
  it('gives every kind and finish a number of its own', () => {
    const all = KINDS.flatMap((k) => FINISHES.map((f) => timber(k, f)[1])); expect(new Set(all).size).toBe(all.length); expect(new Set(WEAVES.map((w) => woven(w)[1])).size).toBe(WEAVES.length);
  });
  it('runs the grain along the longest side, also when the part is turned', () => {
    expect(grainOf(new THREE.BoxGeometry(0.1, 2, 0.3))).toBe('y');
    const along = (f: (s: Sculpt) => void) => { const s = new Sculpt(); f(s); return ways(s.merge()).d; };
    expect(Math.abs(along((s) => s.box(SURF.wood, 0, 0, 0, 0, 2, 0.1, 0.2)).x)).toBeCloseTo(1, 3);
    expect(Math.abs(along((s) => s.box(SURF.wood, 0, 0, 0, 0, 2, 0.1, 0.2, { ry: Math.PI / 2 })).z)).toBeCloseTo(1, 3);
    expect(Math.abs(along((s) => s.box(SURF.wood, 0, 0, 0, 0, 2, 0.1, 0.2, { grain: 'z' })).z)).toBeCloseTo(1, 3);
    expect(Math.abs(along((s) => { s.base = new THREE.Matrix4().makeRotationZ(Math.PI / 2); s.box(SURF.wood, 0, 0, 0, 0, 2, 0.1, 0.2); }).y)).toBeCloseTo(1, 3);
    expect(Math.abs(along((s) => s.limb(SURF.wood, 0, [0, 0, 0], [0, 0, 3], [[0, 0.1, 0.1], [1, 0.1, 0.1]])).z)).toBeCloseTo(1, 3);
    // The end of a log is short, and its rings still belong to the length of the log
    expect(Math.abs(along((s) => s.rod(SURF.wood, 0, 0, 0, 0, 0.3, 0.01, { axis: 'z' })).z)).toBeCloseTo(1, 3);
  });
  it('takes the grain along when a finished shape is turned, and leaves other surfaces alone', () => {
    const s = new Sculpt(); s.box(timber('oak', 'varnish'), 0, 0, 0, 0, 2, 0.1, 0.2); s.box(SURF.steel, 0, 0, 0, 0, 1, 1, 1);
    const g = s.merge(), last = g.attributes.surf.count - 1, was = ways(g); turned(g, new THREE.Matrix4().makeRotationY(Math.PI / 2)); const now = ways(g);
    expect(Math.abs(now.d.z)).toBeCloseTo(1, 3); expect([now.spec, now.seed]).toEqual([was.spec, was.seed]); expect(g.attributes.surf.getY(last)).toBeCloseTo(SURF.steel[1], 6);
  });
  it('gives boards beside each other different numbers', () => {
    const seeds = new Set(Array.from({ length: 24 }, (_, i) => { const s = new Sculpt(); s.box(SURF.wood, 0, i * 0.2, 0, 0, 0.18, 0.03, 3); return ways(s.merge()).seed; })); expect(seeds.size).toBeGreaterThan(11);
  });
  it('is still wood and cloth to a bullet', () => {
    expect(skinOfSurf(timber('painted')[0])).toBe('wood'); expect(skinOfSurf(timber('walnut', 'varnish')[0])).toBe('wood'); expect(skinOfSurf(woven('diamond')[0])).toBe('cloth');
  });
  it('has a roughness nobody else has', () => {
    const all = Object.entries(SURF); for (const [a, x] of all) for (const [b, y] of all) if (a !== b && (a === 'wood' || a === 'woven')) expect(Math.abs(x[0] - y[0]), `${a} ${b}`).toBeGreaterThanOrEqual(0.01);
  });
});
