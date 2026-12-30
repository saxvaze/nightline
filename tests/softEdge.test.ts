import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AHEAD, SOFT, ahead, softly } from '../src/core/SoftEdge';

describe('smoke that meets something', () => {
  it('is gone where it touches, whole where there is room, and never jumps between', () => {
    expect(softly(0, 0.3)).toBe(0); expect(softly(-1, 0.3)).toBe(0); expect(softly(0.3, 0.3)).toBe(1); expect(softly(50, 0.3)).toBe(1);
    let was = 0; for (let gap = 0; gap <= 0.4; gap += 0.005) { const k = softly(gap, 0.3); expect(k).toBeGreaterThanOrEqual(was); expect(k - was).toBeLessThan(0.04); was = k; }
  });
  it('reads metres back out of the depth of the picture', () => {
    const cam = new THREE.PerspectiveCamera(78, 1.6, 0.04, 900); cam.updateProjectionMatrix();
    for (const far of [0.5, 3, 12, 40]) { const z = new THREE.Vector3(0, 0, -far).applyMatrix4(cam.projectionMatrix).z * 0.5 + 0.5; expect(ahead(z, cam.near, cam.far)).toBeCloseTo(far, 2); }
  });
  it('tells neighbours apart at the end of a street with the depth the picture has', () => {
    const near = 0.04, far = 900, step = 1 / (2 ** 24 - 1), z = (far * (40 - near)) / (40 * (far - near)); expect(ahead(z + step, near, far) - ahead(z, near, far)).toBeLessThan(0.01);
  });
  it('does nothing until there is a picture to read', () => { expect(SOFT.uSoft.value).toBe(0); expect(AHEAD).toContain('uSoft'); });
});
