import * as THREE from 'three';
import { clamp, lerp, seeded, smooth } from '../world/random';
import { shadowed } from '../world/LightPool';
import type { Materials } from '../world/materials';
import { SURF, Sculpt } from '../world/sculpt';

/**
 * Two short scenes seen through the courier's own eyes: the edge of a cliff breaks off under them, and they come
 * round at its foot. The world is changed for another one in the dark between the two.
 */

/** The ground goes black here, and the scene ends a moment later. */
export const HIT = 3.05, GONE = 3.5;
/** With the shake setting at 0 nothing falls: the picture goes black as the edge breaks. */
export const STILL_GONE = 1.1;
/** Waking: eyes stay open from here, and on their feet at the end. */
export const OPEN = 2.7, UP = 4.5, STILL_UP = 1.2;
/** Neither can be skipped before this. */
export const SKIP_AFTER = 0.8;

/** How far out over the edge, and how far down, `t` seconds after it broke. */
/** The blast lifts them over the rail first. */
export const fallAt = (t: number) => ({ out: 1.1 * t + 4.2 * t * smooth(0, 0.35, t), down: 4.9 * Math.max(0, t - 0.32) ** 2 - 0.42 * Math.sin(Math.PI * Math.min(1, t / 0.7)) });
export const fallDark = (t: number, shake: number) => (shake > 0 ? smooth(HIT - 0.12, HIT + 0.05, t) : smooth(0.05, 0.4, t));
/** Eyes that open, fall shut, and open again. */
export function wakeDark(t: number, shake: number) {
  if (shake <= 0) return 1 - smooth(0.2, STILL_UP, t);
  if (t < 0.5) return 1;
  if (t < 1.2) return lerp(1, 0.3, smooth(0.5, 1.2, t));
  if (t < 1.65) return lerp(0.3, 0.97, smooth(1.2, 1.65, t));
  if (t < 2.25) return lerp(0.97, 0.06, smooth(1.65, 2.25, t));
  if (t < 2.45) return lerp(0.06, 0.6, smooth(2.25, 2.45, t));
  return lerp(0.6, 0, smooth(2.45, OPEN, t));
}
/** Height of the eyes above the ground while getting up. */
export const wakeHigh = (t: number) => (t < 2.5 ? 0.2 : t < 3.4 ? lerp(0.2, 0.82, smooth(2.5, 3.3, t)) : lerp(0.82, 1.62, smooth(3.4, UP - 0.1, t)));

interface Key { t: number; yaw: number; pitch: number; roll: number }
const E = new THREE.Euler(), A = new THREE.Quaternion(), B = new THREE.Quaternion();
/** Which way a head looks along a list of moments. Turned with `yaw`; `loose` is how much of the tumbling is left. */
export function headAt(keys: Key[], t: number, yaw: number, loose: number, out: THREE.Quaternion) {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1], k = smooth(a.t, b.t, t), turn = (q: THREE.Quaternion, n: Key) => q.setFromEuler(E.set(n.pitch, yaw + n.yaw, n.roll * loose, 'YXZ'));
  return out.copy(turn(A, a)).slerp(turn(B, b), k);
}
/** Thrown forward, a look down into the valley, then over onto the back: the broken edge going away above. */
const FALL: Key[] = [
  { t: 0, yaw: 0, pitch: 0, roll: 0 }, { t: 0.3, yaw: 0.1, pitch: -0.5, roll: 0.2 }, { t: 1.05, yaw: -0.15, pitch: -0.72, roll: -0.3 },
  { t: 1.85, yaw: -1.7, pitch: 0.1, roll: -0.9 }, { t: 2.45, yaw: -2.95, pitch: 0.98, roll: -0.35 }, { t: HIT, yaw: -3.2, pitch: 1.1, roll: 0.35 },
];
/** On one side in the snow, up at where they came from, then round to the forest. */
const WAKE: Key[] = [
  { t: 0, yaw: 0.5, pitch: 0.06, roll: 1.1 }, { t: 1.4, yaw: 0.4, pitch: 0.1, roll: 1.0 }, { t: 2.35, yaw: 2.7, pitch: 0.75, roll: 0.25 }, { t: 3.0, yaw: 2.75, pitch: 0.82, roll: 0.1 },
  { t: 3.9, yaw: 0.9, pitch: -0.25, roll: -0.1 }, { t: UP, yaw: 0, pitch: 0, roll: 0 },
];

/** What the game needs from either scene. */
export interface OwnEyes { readonly kind: 'fall' | 'wake'; t: number; over: boolean; readonly dark: number; update(dt: number): void; frame(cam: THREE.PerspectiveCamera): void; end(): void; dispose(): void }

export class Plunge implements OwnEyes {
  readonly kind = 'fall';
  t = 0; over = false;
  private bits: { o: THREE.Object3D; v: THREE.Vector3; spin: THREE.Vector3 }[] = [];
  private group = new THREE.Group();

  constructor(private scene: THREE.Scene, mats: Materials, private eye: THREE.Vector3, private yaw: number, private shake: number) {
    if (shake > 0) this.breakOff(mats);
  }

  /** Slabs of packed snow and a length of the rail come down with them. */
  private breakOff(mats: Materials) {
    const r = seeded(77), dir = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), side = new THREE.Vector3(-dir.z, 0, dir.x);
    const slab = (w: number, h: number, d: number) => { const s = new Sculpt(); s.box(SURF.snow, 0xc9d9f0, 0, 0, 0, w, h, d, { r: h * 0.3 }); s.box(SURF.snow, 0x8fa6c8, w * 0.06, -h * 0.55, d * 0.05, w * 0.8, h * 0.7, d * 0.75, { r: h * 0.2 }); s.box(SURF.ice, 0x5f7fa6, -w * 0.1, -h * 0.95, 0, w * 0.5, h * 0.4, d * 0.5, { r: 0.05 }); s.bake(); return s.build(mats.model); };
    const kinds = [slab(1.7, 0.42, 1.2), slab(1.0, 0.34, 1.3), slab(0.55, 0.3, 0.6), slab(0.3, 0.2, 0.26)];
    for (let i = 0; i < 44; i++) {
      const o = kinds[Math.min(3, Math.floor(i / 7))].clone(), far = r();
      o.position.copy(this.eye).addScaledVector(side, (r() - 0.5) * 7).addScaledVector(dir, 0.4 + far * 2.6).setY(this.eye.y - 1.75 - r() * 0.4); o.rotation.set((r() - 0.5) * 0.3, r() * 6.28, (r() - 0.5) * 0.3);
      // Slower to go than the courier, so they are seen coming down from above
      this.bits.push({ o, v: dir.clone().multiplyScalar(0.8 + r() * 2.4).addScaledVector(side, (r() - 0.5) * 1.6).setY(1.2 + r() * 1.8), spin: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(5) }); this.group.add(o);
    }
    const s = new Sculpt(); for (const y of [0.05, 0.52]) s.rod(SURF.metal, 0x767e8d, 0, y, 0, 0.028, 3.7, { axis: 'x', seg: 8 }); for (const x of [-1.8, 0, 1.8]) s.rod(SURF.metal, 0x59616e, x, 0, 0, 0.035, 1.15, { seg: 8 }); s.box(SURF.snow, 0xc9d9f0, 0.7, 0.6, 0, 1.5, 0.07, 0.11, { r: 0.03 }); s.bake();
    const rail = s.build(mats.model); rail.position.copy(this.eye).addScaledVector(dir, 1.6).setY(this.eye.y - 1); rail.rotation.y = this.yaw; this.group.add(rail);
    this.bits.push({ o: rail, v: dir.clone().multiplyScalar(2.1).setY(2.6), spin: new THREE.Vector3(1.3, 0.5, 0.9) });
    shadowed(this.group, false); this.scene.add(this.group);
  }

  get dark() { return fallDark(this.t, this.shake); }
  update(dt: number) {
    this.t += dt; if (this.t > (this.shake > 0 ? GONE : STILL_GONE)) this.over = true;
    for (const b of this.bits) { b.v.y -= 6.8 * dt; b.o.position.addScaledVector(b.v, dt); b.o.rotation.x += b.spin.x * dt; b.o.rotation.y += b.spin.y * dt; b.o.rotation.z += b.spin.z * dt; }
  }
  /** How fast they are falling, 0 to 1, for the wind in the ears. */
  get rush() { return this.shake > 0 ? clamp((this.t - 0.2) / 2.2, 0, 1) : 0; }
  frame(cam: THREE.PerspectiveCamera) {
    if (this.shake <= 0) return;
    const { out, down } = fallAt(this.t); cam.position.set(this.eye.x - Math.sin(this.yaw) * out, this.eye.y - down, this.eye.z - Math.cos(this.yaw) * out);
    headAt(FALL, this.t, this.yaw, Math.min(1, this.shake), cam.quaternion);
    const k = this.t < HIT ? this.rush * 0.012 * this.shake : 0; cam.rotateX(Math.sin(this.t * 61) * k); cam.rotateZ(Math.sin(this.t * 47 + 1) * k);
  }
  end() { this.over = true; this.t = Math.max(this.t, GONE); }
  dispose() { this.scene.remove(this.group); this.group.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); }); }
}

export class Wake implements OwnEyes {
  readonly kind = 'wake';
  t = 0; over = false;
  constructor(private feet: THREE.Vector3, private yaw: number, private shake: number) {}
  get dark() { return wakeDark(this.t, this.shake); }
  update(dt: number) { this.t += dt; if (this.t > (this.shake > 0 ? UP : STILL_UP)) this.over = true; }
  frame(cam: THREE.PerspectiveCamera) {
    if (this.shake <= 0) { cam.position.set(this.feet.x, this.feet.y + 1.62, this.feet.z); cam.quaternion.setFromEuler(E.set(0, this.yaw, 0, 'YXZ')); return; }
    const k = Math.min(1, this.shake), h = wakeHigh(this.t), away = 1 - smooth(3.2, UP, this.t); // They lie a little way from where they will stand
    cam.position.set(this.feet.x + away * 0.5, this.feet.y + h, this.feet.z + away * 0.25);
    headAt(WAKE, this.t, this.yaw, k, cam.quaternion); cam.rotateX(Math.sin(this.t * 1.7) * 0.012 * k * away);
  }
  end() { this.over = true; }
  dispose() {}
}
