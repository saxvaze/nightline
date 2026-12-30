import * as THREE from 'three';
import { clamp, smooth } from '../world/random';
import type { Ring, V3 } from '../world/sculpt';
import { ringAt } from './foeParts';
import { armBack, bendsTo, type Trunk } from './joints';

/**
 * Where the arms of Paracetamol are, as numbers. A gesture says where the wrist is and how the hand is turned from the
 * forearm; this finds the elbow a person would have there, and keeps hand, wrist and elbow out of the coat.
 * Metres on a standing body: the ground is y 0, the front is -z, the left hand is at -x.
 */
export const WAIST = 1.04, NAPE = 1.485, SHOULDER: V3 = [0.166, 1.398, 0.008], UPPER = 0.284, FORE = 0.262;

/** The coat above and below the belt. The meshes are made from the same tables, so what is kept clear is what is drawn. */
export const CHEST: Ring[] = [[0.94, 0.162, 0.124], [1.0, 0.161, 0.121], [1.06, 0.153, 0.113], [1.14, 0.157, 0.117], [1.24, 0.169, 0.124], [1.33, 0.178, 0.126], [1.385, 0.175, 0.118], [1.43, 0.15, 0.1], [1.465, 0.104, 0.084, 0, 0.006], [1.5, 0.07, 0.07, 0, 0.01]];
export const SKIRT: Ring[] = [[0.4, 0.232, 0.208, 0, 0.004], [0.55, 0.218, 0.193], [0.72, 0.2, 0.172, 0, 0.002], [0.86, 0.184, 0.152], [0.97, 0.169, 0.131], [1.06, 0.158, 0.119]];
/** Scarf and head, from the shoulders up. */
const ABOVE: Ring[] = [[1.42, 0.155, 0.116], [1.455, 0.124, 0.12], [1.5, 0.112, 0.116], [1.54, 0.1, 0.11], [1.6, 0.082, 0.104], [1.7, 0.092, 0.118, 0, 0.006], [1.77, 0.074, 0.098, 0, 0.012], [1.81, 0.03, 0.04, 0, 0.012]];
/** How far pleats, lapels and flaps stand off the plain shape. */
export const pleat = (y: number) => 0.004 + 0.017 * clamp((1.0 - y) / 0.6, 0, 1);
/** How much of its swing the coat has at some height: nothing at the belt, all at the hem. */
export const swinging = (y: number) => clamp((1.05 - y) / 0.63, 0, 1) ** 1.6;

const SQUARE = 2.3;
/** Metres from the cloth: below zero inside it. */
function off(r: Ring[], more: number, x: number, y: number, z: number): number {
  const [rx, rz, cx, cz] = ringAt(r, y), dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz); if (l < 1e-5) return -Math.min(rx, rz);
  const v = (Math.abs(dx / (rx + more)) ** SQUARE + Math.abs(dz / (rz + more)) ** SQUARE) ** (1 / SQUARE); return l * (1 - 1 / v);
}
/** The body around which the arms move: the chest turns and leans on the hips, the coat swings below them. */
export class Room {
  /** From the chest to the standing body, and back. */
  readonly chest = new THREE.Matrix4(); readonly back = new THREE.Matrix4();
  sway: [number, number] = [0, 0];
  private p = new THREE.Vector3();
  turn(q: THREE.Quaternion) { this.chest.makeRotationFromQuaternion(q); const p = this.p.set(0, WAIST, 0); p.sub(p.clone().applyQuaternion(q)); this.chest.setPosition(p); this.back.copy(this.chest).invert(); return this; }
  /** Distance of a point from coat, scarf and head. */
  gap(at: THREE.Vector3): number {
    let d = 1; if (at.y < 1.07) { const k = swinging(at.y); d = at.y < 0.38 ? 1 : off(SKIRT, pleat(at.y), at.x - this.sway[0] * k, at.y, at.z - this.sway[1] * k); }
    const q = this.p.copy(at).applyMatrix4(this.back); if (q.y > 1.03 && q.y < 1.44) d = Math.min(d, off(CHEST, 0.012, q.x, q.y, q.z)); else if (q.y >= 1.44 && q.y < 1.81) d = Math.min(d, off(ABOVE, 0, q.x, q.y, q.z));
    return d;
  }
}

/** What one arm is asked to do. */
export interface Reach {
  /** The wrist, on the chest while it faces forward. */
  at: V3;
  /** How far the elbow swings out from where it hangs by itself, in radians. */
  out: number;
  /** The hand from the forearm: `turn` 0 is thumb up, above it the palm turns up, below it down; `bend` towards the palm; `side` towards the little finger. */
  turn: number; bend: number; side: number;
  /** Or the hand as it is, for one that holds something level. `at` is then on the standing body, whatever the chest does. */
  hand?: THREE.Quaternion;
  shrug: number;
  /** How far the fingers reach beyond the wrist. */
  long: number;
}
/** What it does. `hand` is in mirrored space for the left side, like the hands in `hands.ts`. */
export interface Limb { shoulder: THREE.Vector3; elbow: THREE.Vector3; wrist: THREE.Vector3; /** The way the point of the elbow looks. */ pole: THREE.Vector3; hand: THREE.Quaternion; /** How far the hand is turned round the forearm. The sleeve turns with it. */ roll: number }
export const limb = (): Limb => ({ shoulder: new THREE.Vector3(), elbow: new THREE.Vector3(), wrist: new THREE.Vector3(), pole: new THREE.Vector3(), hand: new THREE.Quaternion(), roll: 0 });

const f: Trunk = { x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3() }, d = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), R = new THREE.Euler();
const LONG = UPPER + FORE - 0.004;
/** The forearm as a frame: x to the point of the elbow, -z to the hand, y the back of a hand held thumb up. */
const frame = (o: THREE.Quaternion, from: THREE.Vector3, to: THREE.Vector3, pole: THREE.Vector3) => { Z.subVectors(from, to).normalize(); X.copy(pole).addScaledVector(Z, -pole.dot(Z)).normalize(); Y.crossVectors(Z, X); return o.setFromRotationMatrix(M.makeBasis(X, Y, Z)); };

/** One arm. `e` is -1 for the left and 1 for the right. */
export function reach(e: 1 | -1, o: Reach, room: Room, out: Limb): Limb {
  const { shoulder: S, elbow: E, wrist: W } = out;
  // The shoulder rises with the arm, and when it is shrugged
  const up = smooth(1.28, 1.7, o.at[1]); S.set(e * (SHOULDER[0] - 0.012 * up), SHOULDER[1] + 0.028 * up + 0.034 * o.shrug, SHOULDER[2]).applyMatrix4(room.chest);
  // A raised hand goes with the chest. One that hangs is pulled straight down, whichever way the body leans
  p.set(...o.at).applyMatrix4(room.chest); d.set(o.at[0] - e * SHOULDER[0], o.at[1] - SHOULDER[1], o.at[2] - SHOULDER[2]); X.setFromMatrixColumn(room.chest, 0).setY(0).normalize(); Z.crossVectors(X, q.set(0, 1, 0));
  q.copy(S).addScaledVector(X, d.x).addScaledVector(Z, d.z); q.y += d.y; W.lerpVectors(q, p, smooth(0.9, 1.15, o.at[1]));
  if (o.hand) W.set(...o.at);
  f.x.setFromMatrixColumn(room.chest, 0); f.y.setFromMatrixColumn(room.chest, 1); f.z.setFromMatrixColumn(room.chest, 2);
  let swing = o.out;
  for (let pass = 0; pass < 7; pass++) {
    // Never quite straight
    d.subVectors(W, S); const l0 = d.length() || 1e-4, l = l0 > LONG - 0.03 ? LONG - 0.03 * Math.exp((LONG - 0.03 - l0) / 0.03) : Math.max(0.12, l0); d.divideScalar(l0); W.copy(S).addScaledVector(d, l);
    // The elbow hangs where the shoulder leaves it, then swings out round the line from shoulder to wrist
    bendsTo(d, f, -1, p).negate(); p.addScaledVector(d, -p.dot(d)).normalize(); q.crossVectors(d, p); const s = swing * -e; p.multiplyScalar(Math.cos(s)).addScaledVector(q, Math.sin(s)); // `p` is the pole
    const c = clamp((UPPER * UPPER + l * l - FORE * FORE) / (2 * UPPER * l), -1, 1); E.copy(S).addScaledVector(d, UPPER * c).addScaledVector(p, UPPER * Math.sqrt(1 - c * c)); out.pole.copy(p);
    // Clear of the coat: the sleeve at the elbow, half way down the forearm and at the cuff, then the hand
    const elbow = 0.052 - room.gap(E); if (elbow > 0) swing += Math.min(0.5, elbow * 5);
    let most = 0; q.set(0, 0, 0);
    const push = (at: THREE.Vector3, r: number, k: number) => { const low = r - room.gap(at); if (low <= 0) return; most = Math.max(most, low / k); };
    push(p.lerpVectors(E, W, 0.55), 0.05, 0.55); push(p.lerpVectors(E, W, 0.9), 0.052, 0.9);
    if (!o.hand) { d.subVectors(W, E).normalize(); for (const t of [0.35, 0.7, 1]) push(p.copy(W).addScaledVector(d, o.long * t), 0.03 - 0.008 * t, 1); const curl = Math.max(0, Math.cos(o.turn)) * 0.115; for (const t of [0.4, 0.65]) push(p.copy(W).addScaledVector(d, o.long * t).addScaledVector(f.x, -e * curl * t), 0.014, 1); } // The last: the fingers, which hang bent towards the thigh
    if (most > 0) { q.set(W.x, 0, W.z); if (Math.abs(q.x) < 0.04) q.x = e * 0.04; W.addScaledVector(q.normalize(), Math.min(0.08, most)); } else if (elbow <= 0) break;
  }
  // The hand
  if (o.hand) { out.hand.copy(o.hand); frame(Q, E, W, out.pole).invert().multiply(o.hand); const roll = -2 * Math.atan2(Q.z, Q.w); out.roll = Math.atan2(Math.sin(roll), Math.cos(roll)); return out; }
  out.roll = o.turn; if (e < 0) { p.copy(E).setX(-E.x); q.copy(W).setX(-W.x); d.copy(out.pole).setX(-out.pole.x); } else { p.copy(E); q.copy(W); d.copy(out.pole); }
  frame(out.hand, p.clone(), q.clone(), d); out.hand.multiply(Q.setFromEuler(R.set(0, 0, -o.turn))).multiply(Q.setFromEuler(R.set(-o.bend, 0, 0))).multiply(Q.setFromEuler(R.set(0, -o.side, 0)));
  return out;
}

/** How far each joint of an arm has gone. Degrees; `behind` is how far the upper arm is behind the chest, `most` how far it may be. */
export interface Bends { behind: number; most: number; elbow: number; turn: number; bend: number; side: number }
export function bends(e: 1 | -1, a: Limb, room: Room): Bends {
  const deg = 180 / Math.PI, u = a.elbow.clone().sub(a.shoulder).normalize(), w = a.wrist.clone().sub(a.elbow).normalize(), z = new THREE.Vector3().setFromMatrixColumn(room.chest, 2), y = new THREE.Vector3().setFromMatrixColumn(room.chest, 1);
  const m = (v: THREE.Vector3) => (e < 0 ? v.clone().setX(-v.x) : v.clone()), rel = frame(new THREE.Quaternion(), m(a.elbow), m(a.wrist), m(a.pole)).invert().multiply(a.hand);
  const roll = -2 * Math.atan2(rel.z, rel.w), arm = new THREE.Vector3(0, 0, -1).applyQuaternion(rel.clone().invert());
  return { behind: Math.asin(clamp(u.dot(z), -1, 1)) * deg, most: Math.asin(armBack(u.dot(y))) * deg, elbow: Math.acos(clamp(u.dot(w), -1, 1)) * deg, turn: Math.atan2(Math.sin(roll), Math.cos(roll)) * deg, bend: Math.asin(clamp(arm.y, -1, 1)) * deg, side: Math.asin(clamp(-arm.x, -1, 1)) * deg };
}
