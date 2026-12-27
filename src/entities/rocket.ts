import * as THREE from 'three';
import { hdr } from '../world/materials';
import { SURF, Sculpt } from '../world/sculpt';

/**
 * The round of the launcher: it leaves slowly, then its motor lights and it runs. `core` and `reach` are metres
 * from where it lands: inside the first everybody gets all of `harm`, at the second nothing is left.
 */
export const ROCKET = { start: 20, coast: 0.07, push: 130, top: 76, sink: 1.5, life: 3, core: 3.2, reach: 9.5, harm: 340, own: 30 };
export const speedAt = (t: number) => (t < ROCKET.coast ? ROCKET.start : Math.min(ROCKET.top, ROCKET.start + (t - ROCKET.coast) * ROCKET.push));
export function harmAt(d: number): number {
  if (d <= ROCKET.core) return ROCKET.harm; if (d >= ROCKET.reach) return 0;
  return ROCKET.harm * (1 - (d - ROCKET.core) / (ROCKET.reach - ROCKET.core)) ** 1.2;
}

type P3 = { x: number; y: number; z: number };
interface Hit { dist: number }
/** What it can fly into. */
export interface Sky { raycast(o: P3, d: P3, max: number): Hit | null; foes(o: P3, d: P3, max: number): Hit | null }

/** The flight without a picture. `update` answers with the place where it went off. */
export class Flight {
  readonly pos: THREE.Vector3; readonly dir: THREE.Vector3;
  t = 0;
  private fall = 0;
  constructor(from: P3, dir: P3) { this.pos = new THREE.Vector3(from.x, from.y, from.z); this.dir = new THREE.Vector3(dir.x, dir.y, dir.z).normalize(); }
  update(dt: number, sky: Sky): THREE.Vector3 | null {
    for (let left = dt; left > 1e-6;) { // Small steps, or at 5 pictures a second it would fly another way than at 60
      const s = Math.min(left, 1 / 60); left -= s; this.t += s; this.fall += ROCKET.sink * s;
      const v = this.dir.clone().multiplyScalar(speedAt(this.t)); v.y -= this.fall; const far = v.length() * s, d = v.normalize(), a = sky.raycast(this.pos, d, far + 0.15), b = sky.foes(this.pos, d, a ? a.dist : far + 0.15), hit = b ?? a;
      if (hit) return this.pos.addScaledVector(d, Math.max(0, hit.dist - 0.12)).clone();
      this.pos.addScaledVector(d, far); if (this.t > ROCKET.life) return this.pos.clone();
    }
    return null;
  }
}

type P2 = [number, number];
const turned = (pts: P2[], seg: number) => { const g = new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(Math.max(r, 1e-5), z)), seg).rotateX(Math.PI / 2); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g; };
/**
 * The round, along -z with the widest part of its head at z 0: a pale head with a steel nose, a motor behind it, six
 * fins. In the tube the fins lie against the motor; once it flies they stand out. The same shape is loaded and fired.
 */
export function round(s: Sculpt, y: number, z: number, o: { open: boolean; near: boolean; white: string }) {
  const n = (k: number) => (o.near ? k : k >> 1), at = { y, z }, { steel, armour, rubber, glow, satin } = SURF;
  s.add(turned([[-0.156, 0], [-0.156, 0.0052], [-0.1535, 0.0068], [-0.138, 0.0072], [-0.137, 0.0105], [-0.128, 0.0118], [-0.1265, 0.0148]], n(24)), steel, 0x98a1b0, at); // Fuse
  s.add(turned([[-0.1265, 0.0165], [-0.12, 0.0205], [-0.1, 0.0302], [-0.076, 0.0388], [-0.048, 0.0452], [-0.02, 0.0488], [-0.0185, 0.0488]], n(36)), armour, 0xc2c6bf, at);
  s.add(turned([[-0.0185, 0.0482], [-0.0175, 0.0474], [-0.0115, 0.0474], [-0.0105, 0.0482]], n(36)), glow, hdr(o.white, 0.85), at); // Its own light: it is live
  s.add(turned([[-0.0105, 0.0488], [-0.0095, 0.0494], [0.012, 0.0494], [0.0135, 0.0486]], n(36)), armour, 0xd8961c, at);
  s.add(turned([[0.0135, 0.0486], [0.0155, 0.0478], [0.034, 0.0405], [0.05, 0.0335], [0.053, 0.0312]], n(36)), armour, 0xc2c6bf, at);
  s.add(turned([[0.053, 0.0312], [0.0535, 0.0336], [0.0605, 0.0336], [0.061, 0.0312], [0.195, 0.0312], [0.196, 0.0336], [0.211, 0.0336], [0.2125, 0.0312], [0.222, 0.027], [0.228, 0.0205], [0.236, 0.0265], [0.236, 0.0235], [0.229, 0.0165], [0.224, 0]], n(28)), steel, 0x707a88, at);
  s.add(turned([[0.09, 0.0314], [0.0905, 0.0322], [0.0945, 0.0322], [0.095, 0.0314]], n(28)), satin, 0x2a55a3, at); s.add(turned([[0.0975, 0.0314], [0.098, 0.0325], [0.133, 0.0325], [0.1335, 0.0314]], n(28)), glow, hdr(o.white, 0.5), at); // Seen through the window of the lid
  if (o.near || o.open) for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; s.box(steel, 0x59616e, Math.cos(a) * 0.0322, y + Math.sin(a) * 0.0322, z + 0.1155, 0.0022, 0.0032, 0.0385, { rz: a, r: 0.0007 }); }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26, c = Math.cos(a), q = Math.sin(a), r = o.open ? 0.062 : 0.0372;
    s.box(steel, 0x98a1b0, c * r, y + q * r, z + 0.172, o.open ? 0.062 : 0.0022, o.open ? 0.0028 : 0.026, 0.056, { rz: a, r: 0.0009 }); if (o.near) s.box(steel, 0x59616e, c * 0.0335, y + q * 0.0335, z + 0.1395, 0.0052, 0.0075, 0.011, { rz: a, r: 0.0014 });
  }
  if (o.near) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; s.box(rubber, 0x24282f, Math.cos(a) * 0.0332, y + Math.sin(a) * 0.0332, z + 0.2035, 0.0016, 0.0062, 0.0085, { rz: a, r: 0.0005 }); } // Mouths of the starting charge
}

/** What flies: the round with its fins out and fire behind. It points along -z. */
export function rocketModel(mat: THREE.Material): { root: THREE.Group; fire: THREE.Mesh } {
  const s = new Sculpt(); round(s, 0, -0.04, { open: true, near: false, white: '#f2f6ff' });
  const root = s.build(mat), fire = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.5, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.44), new THREE.MeshBasicMaterial({ color: hdr('#fff0dc', 4.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  root.add(fire); return { root, fire };
}
