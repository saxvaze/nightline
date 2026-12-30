import * as THREE from 'three';
import { rayBox } from './Collision';
import { clamp } from './random';
import type { FlyerKind } from './flyers';

/** What happens to the traffic in the air when it is shot at, and how it is heard. Rules only: `flyers.ts` draws it. Nothing ever falls: these are people on their way home. */
export interface Hull { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }
const box = (w: number, y0: number, y1: number, z0: number, z1: number): Hull => ({ minX: -w, maxX: w, minY: y0, maxY: y1, minZ: z0, maxZ: z1 });
const CAR = [box(1.15, 0.3, 0.92, -2.3, 2.3), box(0.6, 0.9, 1.34, -1.5, 1.0)];
export const HULLS: Record<FlyerKind, Hull[]> = {
  taxi: CAR, police: CAR, sedan: CAR, pale: CAR, racer: [box(1.05, 0.3, 0.9, -2.6, 2.7), box(0.6, 0.88, 1.24, -1.5, 1.0)],
  bus: [box(1.3, 0.45, 2.75, -5.3, 5.3), box(1.75, 0.5, 0.92, -4.2, 4.2)], hauler: [box(1.3, 0.6, 3.05, -6.0, 6.3), box(2.3, 0.4, 1.1, -4.1, 6.5)], courier: [box(0.32, 0, 0.6, -0.36, 0.36), box(0.8, 0.5, 0.62, -0.8, 0.8)],
};
export const SHIP: Hull[] = [box(2.7, -2.7, 2.7, -10, 10), box(3.6, -1.6, 1.6, -6, 6), box(0.85, -4.4, -2.6, -4.7, 1.7)];

const BACK = new THREE.Matrix4(), O = new THREE.Vector3(), D = new THREE.Vector3();
export interface Met { dist: number; at: THREE.Vector3; normal: THREE.Vector3; /** The same place and direction as the craft itself sees them. */ spot: THREE.Vector3; way: THREE.Vector3 }
/** Where a line of fire meets something that flies, `m` being where it is and how it leans. */
export function meets(kind: FlyerKind | 'ship', m: THREE.Matrix4, o: THREE.Vector3, d: THREE.Vector3, max: number): Met | null {
  const e = m.elements, x = e[12] - o.x, y = e[13] - o.y, z = e[14] - o.z, t = x * d.x + y * d.y + z * d.z, r = kind === 'ship' ? 15 : 8;
  if (t < -r || t > max + r || x * x + y * y + z * z - t * t > r * r) return null;
  BACK.copy(m).invert(); O.copy(o).applyMatrix4(BACK); D.copy(d).transformDirection(BACK);
  let best: { dist: number; normal: { x: number; y: number; z: number } } | null = null;
  for (const b of kind === 'ship' ? SHIP : HULLS[kind]) { const h = rayBox(O, D, b, best?.dist ?? max); if (h) best = h; }
  return best && { dist: best.dist, at: o.clone().addScaledVector(d, best.dist), normal: new THREE.Vector3(best.normal.x, best.normal.y, best.normal.z).transformDirection(m), spot: O.clone().addScaledVector(D, best.dist), way: D.clone() };
}

/** Compared with a car: how hard it is to move, how fast it rocks, how far it can go: to the side, up, nose, tail, over. */
interface Make { mass: number; beat: number; most: readonly [number, number, number, number, number]; half: readonly [number, number]; mid: number }
const LIGHT: Make = { mass: 1, beat: 4.6, most: [0.5, 0.45, 0.14, 0.12, 0.4], half: [1, 2.3], mid: 0.7 }, MAKE: Record<FlyerKind, Make> = {
  taxi: LIGHT, police: LIGHT, sedan: LIGHT, pale: LIGHT, racer: { ...LIGHT, mass: 0.9, beat: 5.4 },
  bus: { mass: 3.4, beat: 2.6, most: [0.3, 0.25, 0.04, 0.04, 0.14], half: [1.3, 5.3], mid: 1.6 }, hauler: { mass: 4.5, beat: 2.2, most: [0.25, 0.2, 0.03, 0.03, 0.11], half: [1.6, 6], mid: 1.6 }, courier: { mass: 0.45, beat: 6.5, most: [0.7, 0.7, 0.5, 0.6, 0.8], half: [0.6, 0.6], mid: 0.4 },
};
const SOFT = 0.17;
/** Smoke comes out above this. One is a pistol shot, and it cools by a quarter a second. */
export const SMOKES = 2.6;

/** How far something in the air has been knocked out of its lane. It rocks and comes back: a spring, worked out exactly, so it is the same at every frame rate. */
export class Rock {
  private at = [0, 0, 0, 0, 0]; private v = [0, 0, 0, 0, 0]; private still = true;
  heat = 0;
  private make: Make;
  constructor(kind: FlyerKind) { this.make = MAKE[kind]; }
  get side() { return this.at[0]; } get up() { return this.at[1]; } get pitch() { return this.at[2]; } get yaw() { return this.at[3]; } get roll() { return this.at[4]; }

  /** `p` and `d` as the craft sees them. A shot under one side lifts that side, and the driver swerves away from it: without that a hit in the middle hardly showed. */
  strike(p: THREE.Vector3, d: THREE.Vector3, power: number) {
    const { mass, beat, most, half: [w, l], mid } = this.make, k = power / mass, y = p.y - mid, swerve = p.x < 0 ? -1 : 1, push = [0.9 * d.x - 0.55 * swerve, 0.8 * d.y, 1.1 * (y * d.z - p.z * d.y) / (l * l), 1.1 * (p.z * d.x - p.x * d.z) / (l * l), 0.95 * (p.x * d.y - y * d.x) / (w * w) + 0.6 * swerve];
    for (let i = 0; i < 5; i++) this.v[i] = clamp(this.v[i] + push[i] * k, -most[i] * beat, most[i] * beat);
    this.heat = Math.min(5, this.heat + power); this.still = false;
  }

  update(dt: number) {
    this.heat = Math.max(0, this.heat - dt * 0.25); if (this.still || dt <= 0) return;
    const { beat: w, most } = this.make, turn = w * Math.sqrt(1 - SOFT * SOFT), e = Math.exp(-SOFT * w * dt), c = Math.cos(turn * dt), s = Math.sin(turn * dt) / turn; let left = 0;
    for (let i = 0; i < 5; i++) {
      const x = this.at[i], v = this.v[i]; this.at[i] = clamp(e * (x * c + (v + SOFT * w * x) * s), -most[i], most[i]); this.v[i] = e * (v * c - (w * w * x + SOFT * w * v) * s); left = Math.max(left, Math.abs(this.at[i]) + Math.abs(this.v[i]));
    }
    if (left < 2e-4) { this.at.fill(0); this.v.fill(0); this.still = true; }
  }
}

/** Metres at which it can no longer be heard. */
const REACH: Record<FlyerKind, number> = { taxi: 58, police: 58, sedan: 58, pale: 58, racer: 78, bus: 70, hauler: 84, courier: 34 };
/** 0 to 1. Steeper than the real thing: a street full of traffic would otherwise be one long roar. */
export const loudness = (kind: FlyerKind, d: number) => Math.max(0, 1 - d / REACH[kind]) ** 2;
/** `away` is metres a second. Twice what it really is, or nobody would notice at these speeds. */
export const pitchOf = (away: number) => 343 / (343 + 2 * clamp(away, -60, 60));
/** So many at once. */
export const MOST_HEARD = 3;
/** Which of them are heard. One that is heard already stays until another is clearly louder. */
export function choose(loud: readonly number[], held: readonly number[]): number[] {
  const worth = (i: number) => loud[i] * (held.includes(i) ? 1.3 : 1);
  return loud.map((_, i) => i).filter((i) => loud[i] > 0.004).sort((a, b) => worth(b) - worth(a)).slice(0, MOST_HEARD);
}
/** One craft as the ear finds it. */
export interface Passing { id: number; kind: FlyerKind; x: number; y: number; z: number; far: number; loud: number; pitch: number }
