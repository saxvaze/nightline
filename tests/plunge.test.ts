import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GONE, HIT, OPEN, UP, fallAt, fallDark, wakeDark, wakeHigh, Wake } from '../src/entities/plunge';

const over = (to: number, f: (t: number) => void) => { for (let t = 0; t <= to; t += 1 / 60) f(t); };
describe('the fall and the waking', () => {
  it('falls ever faster, outwards, and stays under four seconds', () => {
    let last = fallAt(0); expect(last.down).toBeCloseTo(0); expect(GONE).toBeLessThan(4);
    over(HIT, (t) => { const n = fallAt(t); if (t > 0.4) expect(n.down).toBeGreaterThanOrEqual(last.down); expect(n.out).toBeGreaterThanOrEqual(last.out); last = n; });
    expect(last.down).toBeGreaterThan(35);
  });
  it('clears the rail on the way out', () => over(1, (t) => { const n = fallAt(t); if (n.out > 0.6 && n.out < 2.4) expect(1.62 - n.down).toBeGreaterThan(1.3); }));
  it('is black before the world is changed, and black when the next one begins', () => {
    for (const s of [0, 0.5, 1]) { expect(fallDark(HIT + 0.1, s)).toBe(1); expect(wakeDark(0, s)).toBe(1); expect(fallDark(0, s)).toBe(0); }
    over(UP, (t) => { for (const s of [0, 1]) { expect(wakeDark(t, s)).toBeGreaterThanOrEqual(0); expect(wakeDark(t, s)).toBeLessThanOrEqual(1); } });
    expect(wakeDark(OPEN, 1)).toBe(0);
  });
  it('ends standing exactly where the player stands, looking where they look', () => {
    const cam = new THREE.PerspectiveCamera(), w = new Wake(new THREE.Vector3(2, 0, -1), 0.3, 1); w.t = UP; w.frame(cam);
    expect(cam.position.distanceTo(new THREE.Vector3(2, 1.62, -1))).toBeLessThan(0.02); expect(wakeHigh(UP)).toBeCloseTo(1.62);
    expect(cam.quaternion.angleTo(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.3, 0, 'YXZ')))).toBeLessThan(0.02);
  });
  it('does not move the camera at 0% shake', () => {
    const cam = new THREE.PerspectiveCamera(), w = new Wake(new THREE.Vector3(), 0, 0); w.frame(cam); const p = cam.position.clone(), q = cam.quaternion.clone();
    for (let i = 0; i < 60; i++) { w.update(1 / 60); w.frame(cam); } expect(cam.position.equals(p) && cam.quaternion.equals(q)).toBe(true);
  });
});
