import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Arcs, HALL, SOLIDS, hallSolids, solidsOf, stairSolids } from '../src/world/powerStation';
import { around, type Solid } from '../src/world/forge';

const hits = (list: Solid[], x: number, y: number, z: number, r = 0.35) => list.some(([bx, by, bz, w, h, d]) => Math.abs(x - bx) < w / 2 + r && Math.abs(z - bz) < d / 2 + r && y + 1.8 > by && y < by + h);

describe('power station', () => {
  it('turns the boxes of a part with it', () => {
    const [flat] = solidsOf('switchboard', 5, 7, 0), [turned] = solidsOf('switchboard', 5, 7, Math.PI / 2); expect([turned[3], turned[5]]).toEqual([flat[5], flat[3]]);
    for (const list of Object.values(SOLIDS)) for (const b of list) { expect(b[1]).toBeGreaterThanOrEqual(0); for (const v of b.slice(3)) expect(v).toBeGreaterThan(0); }
  });
  it('cuts a wall round its openings without losing any of it', () => {
    const left = around(10, 5, [[-1, 1, 0, 3], [2, 4, 1, 4], [-0.5, 0.5, 4, 4.5]]), area = left.reduce((n, [a, b, c, d]) => n + (b - a) * (d - c), 0); expect(area).toBeCloseTo(50 - 6 - 6 - 0.5);
  });
  it('lets people through the three doors of the hall and nowhere else', () => {
    const s = hallSolids(); for (const [x, z] of [[0, 23], [2.6, 22.75], [-14, 22.75], [0, -22.75], [1.1, -22.75]]) expect(hits(s, x, 0, z)).toBe(false);
    for (let x = -18.5; x < 18.6; x += 0.5) { if (Math.abs(x) > 3 && Math.abs(x + 14) > 0.6) expect(hits(s, x, 0, 22.75, 0.01)).toBe(true); if (Math.abs(x) > 1.5) expect(hits(s, x, 0, -22.75, 0.01)).toBe(true); } for (let z = -22; z < 22; z += 0.5) for (const e of [-1, 1]) expect(hits(s, e * 18.75, 0, z, 0.01)).toBe(true);
  });
  it('puts every pane inside a window that has no wall in it', () => { const s = hallSolids(); expect(HALL.panes.length).toBeGreaterThan(100); for (const { p } of HALL.panes) expect(s.some(([x, y, z, w, h, d]) => Math.abs(p[0] - x) < w / 2 - 0.01 && Math.abs(p[2] - z) < d / 2 - 0.01 && p[1] > y + 0.01 && p[1] < y + h - 0.01)).toBe(false); });
  it('makes stairs that can be walked up', () => { const s = stairSolids(1.6); for (let i = 1; i < s.length; i++) expect(s[i][4] - s[i - 1][4]).toBeLessThan(0.45); });
  it('ends an arc in time and never makes its arrays anew', () => {
    const a = new Arcs(), pos = (a.mesh.geometry.attributes.position as THREE.BufferAttribute).array, eye = new THREE.Vector3(0, 1.7, 9); for (let i = 0; i < 30; i++) a.strike(new THREE.Vector3(i, 3, 0), new THREE.Vector3(i + 3, 4, 0), 0.5);
    a.update(0.016, eye); expect(a.mesh.geometry.drawRange.count).toBeGreaterThan(0); expect(a.glow).toBeGreaterThan(0); for (const v of pos) expect(Number.isFinite(v)).toBe(true);
    for (let i = 0; i < 40; i++) a.update(0.016, eye); expect(a.mesh.visible).toBe(false); expect((a.mesh.geometry.attributes.position as THREE.BufferAttribute).array).toBe(pos);
  });
});
