import * as THREE from 'three';
import { clamp, lerp, smooth } from '../world/random';

/**
 * How far the joints of a body go. A falling body is only points and rods (`Fall` in `figures.ts`), and rods let an arm
 * swing anywhere. Here each limb is judged from its own upper part, as in a real shoulder, elbow, hip and knee.
 * Every direction is `out` (away from the middle), `up` (towards the head) and `back`, in the frame of the trunk.
 */
export interface Trunk { x: THREE.Vector3; y: THREE.Vector3; z: THREE.Vector3 }

/** How far behind the shoulders the upper arm goes, as a share of its length: about 35 degrees hanging, 25 held out, hardly at all when raised. */
export const armBack = (up: number) => (up < 0 ? lerp(0.42, 0.56, -up) : lerp(0.42, 0.1, up));
/** How far it crosses the body: only in front. */
export const armIn = (back: number) => -0.04 - 0.6 * Math.max(0, -back);
/** How far the thigh goes behind, outwards and inwards. A raised leg opens wider. */
export const LEG_BACK = 0.26, LEG_IN = -0.24, legOut = (back: number) => 0.5 + 0.28 * Math.max(0, -back);
/** The forearm turns about 95 degrees either way round the upper arm, the shin hardly more than 40 round the thigh. */
const ELBOW = -0.09, KNEE = 0.85;
/** Half the width of the trunk with an arm beside it, and how far in front of its middle the belly ends. */
const SIDE = 0.2, BELLY = 0.13;

const a = new THREE.Vector3(), w = new THREE.Vector3(), t = new THREE.Vector3(), m = new THREE.Vector3();

/** Where a limb bends to when it is not turned: `to` (the way it bends while hanging) carried along with the swing of its upper part `u`. */
export function bendsTo(u: THREE.Vector3, f: Trunk, to: 1 | -1, out: THREE.Vector3): THREE.Vector3 {
  // The shortest turn from hanging down to `u`
  const k = to * f.z.dot(u) / Math.max(0.03, 1 - f.y.dot(u)); return out.copy(f.z).multiplyScalar(to).addScaledVector(u, -k).addScaledVector(f.y, k);
}

/** Puts one arm back where an arm can be. `e` is -1 for the left side and 1 for the right, `hips` the middle between the hips. */
export function holdArm(sh: THREE.Vector3, el: THREE.Vector3, wr: THREE.Vector3, hips: THREE.Vector3, f: Trunk, e: number, tall: number) {
  // Shoulder
  a.subVectors(el, sh); const long = a.length() || 1e-4; a.divideScalar(long);
  let out = e * a.dot(f.x), up = a.dot(f.y), back = a.dot(f.z); const b0 = back, o0 = out;
  back = Math.min(back, armBack(up)); out = Math.max(out, armIn(back));
  if (back !== b0 || out !== o0) {
    const rest = Math.sqrt(Math.max(0, 1 - back * back)); let s = Math.hypot(out, up); if (s < 0.2) { up -= 0.3; out += 0.15; s = Math.hypot(out, up); }
    t.copy(f.x).multiplyScalar(e * out * rest / s).addScaledVector(f.y, up * rest / s).addScaledVector(f.z, back).sub(a).multiplyScalar(long * 0.5);
    el.add(t); wr.add(t); sh.addScaledVector(t, -0.2); a.subVectors(el, sh).normalize(); up = a.dot(f.y);
  }
  // Elbow
  w.subVectors(wr, el); w.addScaledVector(a, -w.dot(a)); bendsTo(a, f, -1, m);
  const wrong = (ELBOW * w.length() - w.dot(m)) * (1 - smooth(0.75, 0.97, up)); if (wrong > 0) { wr.addScaledVector(m, wrong * 0.55); el.addScaledVector(m, -wrong * 0.25); }
  // Neither hand nor elbow goes behind the back or through the belly
  for (const p of [el, wr]) {
    t.subVectors(p, hips); const high = t.dot(f.y), side = e * t.dot(f.x), deep = t.dot(f.z); if (high < -0.12 || high > tall + 0.02) continue;
    if (deep > -0.04) { if (side < SIDE) p.addScaledVector(f.x, e * Math.min(0.05, (SIDE - side) * 0.4)); } else if (Math.abs(side) < 0.16 && deep > -BELLY) p.addScaledVector(f.z, (-BELLY - deep) * 0.3);
  }
}

/** Lets an arm drop to the side: moves elbow and wrist a little towards hanging, `bend` (0 to 1) tells how far the forearm lies across the belly. */
export function dropArm(sh: THREE.Vector3, el: THREE.Vector3, wr: THREE.Vector3, f: Trunk, e: number, upper: number, fore: number, bend: number, k: number) {
  a.copy(f.y).multiplyScalar(-0.93).addScaledVector(f.x, e * 0.34).addScaledVector(f.z, 0.1).normalize(); t.copy(sh).addScaledVector(a, upper);
  w.copy(f.y).multiplyScalar(-1 + 0.55 * bend).addScaledVector(f.z, -0.2 - 0.6 * bend).addScaledVector(f.x, -e * 0.5 * bend).normalize(); m.copy(t).addScaledVector(w, fore);
  el.addScaledVector(t.sub(el), k); wr.addScaledVector(m.sub(wr), k);
}

/** Puts one leg back where a leg can be. */
export function holdLeg(hip: THREE.Vector3, kn: THREE.Vector3, an: THREE.Vector3, f: Trunk, e: number) {
  a.subVectors(kn, hip); const long = a.length() || 1e-4; a.divideScalar(long);
  const o0 = e * a.dot(f.x), up = a.dot(f.y), b0 = a.dot(f.z), back = Math.min(b0, LEG_BACK), out = clamp(o0, LEG_IN, legOut(back));
  if (back !== b0 || out !== o0) {
    t.copy(f.x).multiplyScalar(e * out).addScaledVector(f.y, Math.min(up, 0.6)).addScaledVector(f.z, back).normalize().sub(a).multiplyScalar(long * 0.4);
    kn.add(t); an.add(t); hip.addScaledVector(t, -0.3); a.subVectors(kn, hip).normalize();
  }
  w.subVectors(an, kn); w.addScaledVector(a, -w.dot(a)); bendsTo(a, f, 1, m);
  const bent = w.dot(m), most = Math.max(0, bent) * KNEE + 0.03; t.set(0, 0, 0); if (bent < 0.01) t.addScaledVector(m, 0.01 - bent);
  w.addScaledVector(m, -bent); const turned = w.length(); if (turned > most) t.addScaledVector(w, most / turned - 1);
  an.addScaledVector(t, 0.5); kn.addScaledVector(t, -0.2);
}

const heart = new THREE.Vector3(), slip = new THREE.Vector3(), spin = new THREE.Vector3(), bulk = new THREE.Matrix3();
/** A joint pushes both of its sides, so it can neither move nor turn the whole body. Takes out of the change from `was` to `p` whatever did. */
export function keepMomentum(p: THREE.Vector3[], was: THREE.Vector3[], mass: readonly number[]) {
  let all = 0, xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0; heart.set(0, 0, 0); slip.set(0, 0, 0); spin.set(0, 0, 0);
  for (let i = 0; i < p.length; i++) { const k = mass[i]; all += k; heart.addScaledVector(was[i], k); slip.addScaledVector(p[i], k).addScaledVector(was[i], -k); } heart.divideScalar(all); slip.divideScalar(all);
  for (let i = 0; i < p.length; i++) {
    const k = mass[i]; t.subVectors(was[i], heart); const { x, y, z } = t; xx += k * (y * y + z * z); yy += k * (x * x + z * z); zz += k * (x * x + y * y); xy -= k * x * y; xz -= k * x * z; yz -= k * y * z;
    spin.addScaledVector(m.subVectors(p[i], was[i]).sub(slip).cross(t), -k);
  }
  spin.applyMatrix3(bulk.set(xx, xy, xz, xy, yy, yz, xz, yz, zz).invert());
  for (let i = 0; i < p.length; i++) p[i].sub(slip).sub(m.crossVectors(spin, t.subVectors(was[i], heart)));
}

/** How wrong a pose is: degrees beyond what the joint can do, and for `behind` the centimetres of a hand behind the back. */
export interface Strain { shoulder: number; elbow: number; hip: number; knee: number; behind: number }
const deg = (v: number) => THREE.MathUtils.radToDeg(Math.asin(clamp(v, -1, 1)));
export function strain(arm: THREE.Vector3[], leg: THREE.Vector3[], hips: THREE.Vector3, f: Trunk, e: number, tall: number): Strain {
  const [sh, el, wr] = arm, [hip, kn, an] = leg, r: Strain = { shoulder: 0, elbow: 0, hip: 0, knee: 0, behind: 0 };
  a.subVectors(el, sh).normalize(); let up = a.dot(f.y), back = a.dot(f.z), out = e * a.dot(f.x);
  r.shoulder = Math.max(0, deg(back) - deg(armBack(up)), deg(armIn(Math.min(back, armBack(up)))) - deg(out));
  w.subVectors(wr, el).normalize(); w.addScaledVector(a, -w.dot(a)); if (up < 0.75) r.elbow = Math.max(0, deg(ELBOW * w.length() - w.dot(bendsTo(a, f, -1, m))));
  t.subVectors(wr, hips); const high = t.dot(f.y), side = e * t.dot(f.x); if (high > 0 && high < tall && t.dot(f.z) > 0.02) r.behind = Math.max(0, SIDE - side) * 100;
  a.subVectors(kn, hip).normalize(); up = a.dot(f.y); back = a.dot(f.z); out = e * a.dot(f.x);
  r.hip = Math.max(0, deg(back) - deg(LEG_BACK), deg(out) - deg(legOut(back)), deg(LEG_IN) - deg(out));
  w.subVectors(an, kn).normalize(); w.addScaledVector(a, -w.dot(a)); bendsTo(a, f, 1, m); const bent = w.dot(m); w.addScaledVector(m, -bent);
  r.knee = Math.max(0, deg(-bent), deg(w.length() - Math.max(0, bent) * KNEE - 0.07)); return r;
}
