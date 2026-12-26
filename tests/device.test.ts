import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { isHandheld, type Facts } from '../src/core/device';
import { simplify, weld } from '../src/world/detail';

const what = (o: Partial<Facts>): Facts => ({ coarse: false, touches: 0, agent: '', ask: null, ...o });

describe('isHandheld', () => {
  it('knows phones and tablets by their finger', () => { expect(isHandheld(what({ coarse: true, touches: 5, agent: 'iPhone' }))).toBe(true); expect(isHandheld(what({ coarse: true, touches: 10, agent: 'Android' }))).toBe(true); });
  it('leaves computers alone, also those with a touch screen', () => { expect(isHandheld(what({}))).toBe(false); expect(isHandheld(what({ touches: 10, agent: 'Windows NT 10.0' }))).toBe(false); });
  it('is not fooled by an iPad that calls itself a Mac', () => { expect(isHandheld(what({ touches: 5, agent: 'Macintosh; Intel Mac OS X 10_15_7' }))).toBe(true); expect(isHandheld(what({ touches: 0, agent: 'Macintosh; Intel Mac OS X 10_15_7' }))).toBe(false); });
  it('does as the address says', () => { expect(isHandheld(what({ ask: 'phone' }))).toBe(true); expect(isHandheld(what({ coarse: true, touches: 5, ask: 'computer' }))).toBe(false); });
});

const triangles = (g: THREE.BufferGeometry) => (g.index?.count ?? g.attributes.position.count) / 3, size = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getSize(new THREE.Vector3()); };
describe('lighter shapes for phones', () => {
  it('needs fewer triangles and keeps the size', () => { const g = new THREE.SphereGeometry(1, 48, 32), n = triangles(g), was = size(g); expect(simplify(g, 0.2)).toBe(true); expect(triangles(g)).toBeLessThan(n * 0.35); const is = size(g); for (const k of ['x', 'y', 'z'] as const) expect(Math.abs(is[k] - was[k])).toBeLessThan(0.2); });
  it('keeps the thickness of a thin plate', () => { const g = new THREE.BoxGeometry(2, 0.01, 1); expect(simplify(g, 0.1)).toBe(true); expect(size(g).y).toBeCloseTo(0.01); expect(triangles(g)).toBe(12); });
  it('drops what is too small to see', () => { expect(simplify(new THREE.BoxGeometry(0.02, 0.02, 0.02), 0.05)).toBe(false); });
  it('carries every attribute along', () => { const g = new THREE.SphereGeometry(1, 24, 16); simplify(g, 0.2); for (const a of Object.values(g.attributes)) expect(a.count).toBe(g.attributes.position.count); });
  it('welds points that are the same and nothing else', () => {
    const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), flat = [...Array(36)].map((_, i) => [0, 1, 2].map((k) => g.attributes.position.array[i * 3 + k])); weld(g);
    expect(g.attributes.position.count).toBe(24); expect(triangles(g)).toBe(12);
    [...g.index!.array].forEach((v, i) => flat[i].forEach((x, k) => expect(g.attributes.position.array[v * 3 + k]).toBe(x)));
  });
});
