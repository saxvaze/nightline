import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as army from '../src/world/army';
import { Sculpt } from '../src/world/sculpt';

const DRAW: Record<string, (s: Sculpt) => void> = {
  tank: (s) => army.tank(s, 0, 0, 0), carrier: (s) => army.carrier(s, 0, 0, 0), truckStands: (s) => army.truck(s, 0, 0, 0, 'stands'), truckTipped: (s) => army.truck(s, 0, 0, 0, 'tipped'), scoutCar: (s) => army.scoutCar(s, 0, 0, 0),
  sandbags: (s) => army.sandbags(s, 0, 0, 0), wire: (s) => army.wire(s, 0, 0, 0), hedgehog: (s) => army.hedgehog(s, 0, 0, 0), tent: (s) => army.tent(s, 0, 0, 0), watchtower: (s) => army.watchtower(s, 0, 0, 0), boom: (s) => army.boom(s, 0, 0, 0),
  lampMast: (s) => army.lampMast(s, 0, 0, 0), fieldDesk: (s) => army.fieldDesk(s, 0, 0, 0), ammoStack: (s) => army.ammoStack(s, 0, 0, 0), brazier: (s) => army.brazier(s, 0, 0, 0), fieldGun: (s) => army.fieldGun(s, 0, 0, 0),
};

describe('wrecks and camp', () => {
  it('draws everything that has boxes', () => expect(Object.keys(DRAW).sort()).toEqual(Object.keys(army.SOLIDS).sort()));
  for (const [name, draw] of Object.entries(DRAW)) it(`${name}: no broken points, and no box sticks out of what is drawn`, () => {
    const s = new Sculpt(); draw(s); const g = s.merge(), p = g.attributes.position.array; expect(p.every(Number.isFinite)).toBe(true); expect(g.attributes.normal.array.every(Number.isFinite)).toBe(true);
    g.computeBoundingBox(); const b = g.boundingBox!.expandByScalar(0.06);
    for (const [x, y, z, w, h, d] of army.SOLIDS[name]) expect(b.containsBox(new THREE.Box3(new THREE.Vector3(x - w / 2, y, z - d / 2), new THREE.Vector3(x + w / 2, y + h, z + d / 2)))).toBe(true);
  });
  it('turns boxes the way the drawing turns', () => {
    const [x, , z, w, , d] = army.solidsOf('scoutCar', 10, 20, Math.PI / 2)[3], p = new THREE.Vector3(0.12, 0, 1.82).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    expect(x).toBeCloseTo(10 + p.x); expect(z).toBeCloseTo(20 + p.z); expect([w, d]).toEqual([0.2, 0.74]); expect(army.solidsOf('sandbags', 0, 0, 0, 5)[0][3]).toBe(5);
  });
});
