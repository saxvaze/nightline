import * as THREE from 'three';
import { hdr } from '../world/materials';
import { clamp, lerp, smooth } from '../world/random';
import { SURF, Sculpt, type V3 } from '../world/sculpt';
import { grasp, type Pose } from './hands';

/**
 * A med stim: both hands take the gun down out of the picture and let go of it. They come up empty but for an
 * injector out of the pocket, the right one puts it into the left forearm, both go down again and bring the
 * gun back up. Nobody can shoot meanwhile, so all of it is quick.
 *
 * Everything here is a plain function of time, so it can be looked at frozen and tested without a picture.
 */
export const INJECT = {
  /** Seconds from the key to the next shot. */
  secs: 0.7,
  /** Share of that at which the needle is in: this is when the health comes. */
  at: 0.53,
};

export type Place = 'grip' | 'pocket' | 'over' | 'in';
/** Where the right hand is by share of the whole: it rests on the grip at both ends. */
const WAY: [at: number, place: Place][] = [[0, 'grip'], [0.16, 'grip'], [0.235, 'pocket'], [0.45, 'over'], [INJECT.at, 'in'], [0.61, 'in'], [0.87, 'grip'], [1, 'grip']];

export interface InjectPose {
  from: Place; to: Place; t: number;
  /** How far the gun is down, out of the picture. */ down: number;
  /** How far the left hand has let go of it and come up. */ up: number;
  /** How far the fingers have closed round the injector instead of the grip. */ held: number;
  /** The injector is in the hand. */ shown: boolean;
  /** What is left in it. */ left: number;
}
export function injectPose(k: number): InjectPose {
  let i = 0; while (i < WAY.length - 2 && k >= WAY[i + 1][0]) i++;
  const [a, from] = WAY[i], [b, to] = WAY[i + 1], s = clamp((k - a) / (b - a), 0, 1);
  // A stab speeds up all the way in; every other way starts and ends softly
  return { from, to, t: from === 'over' && to === 'in' ? s * s : s * s * (3 - 2 * s), down: smooth(0, 0.24, k) * (1 - smooth(0.74, 1, k)), up: smooth(0.14, 0.41, k) * (1 - smooth(0.61, 0.87, k)), held: smooth(0.16, 0.23, k) * (1 - smooth(0.82, 0.92, k)), shown: k > 0.236 && k < 0.81, left: 1 - smooth(INJECT.at, 0.62, k) };
}

// ---- The injector ----------------------------------------------------------
/** Its middle in the space of the hand that holds it. It lies across the palm, needle on the side of the little finger. */
const MID: V3 = [0.004, -0.0335, -0.0715], R = 0.0112;
/** From the middle to the end of the nose. */
export const NOSE = 0.072;
export const AT = new THREE.Vector3(...MID);

/** A fist round the injector, with the thumb on its cap. */
export const fist = (): Pose => grasp(1, { wrist: [0, 0, 0], fore: [0, 0, -1], back: [0, 1, 0], tips: { 0: [MID[0] - 0.071, MID[1] + 0.003, MID[2] + 0.004] }, thumb: [0.35, -0.5, 0.7], elbow: [0.34, -0.36, 0.05] }, [{ at: MID, half: [0.06, R, R], r: R }]);

/** The left hand with nothing in it: loosely closed, its wrist the origin, pointing along -z. */
export const loose = (): Pose => ({ ...grasp(-1, { wrist: [0, 0, 0], fore: [0, 0, -1], back: [0, 1, 0], most: [0.75, 0.95, 0.6], thumb: [0.35, -0.6, 0.6] }, []), elbow: new THREE.Vector3(-0.38, -0.3, -0.03) });

export interface Injector { root: THREE.Group; fill(left: number): void }
export function injector(mat: THREE.Material): Injector {
  const s = new Sculpt(), { polymer, steel, rubber } = SURF, WHITE = 0xe6ecf2, X = { axis: 'x' as const, seg: 24 };
  // White shell, open in the middle where the glass shows; a dark grip, a steel nose and the button under the thumb
  s.rod(polymer, WHITE, -0.043, 0, 0, R, 0.03, X); s.rod(polymer, WHITE, 0.037, 0, 0, R, 0.026, X); s.rod(rubber, 0x14181d, -0.0285, 0, 0, R + 0.0006, 0.004, X); s.rod(rubber, 0x14181d, 0.0235, 0, 0, R + 0.0006, 0.004, X);
  s.rod(polymer, 0x1f9a63, -0.0605, 0, 0, 0.0072, 0.008, X); s.rod(steel, 0xaab4c0, 0.054, 0, 0, 0.0088, 0.01, X); s.rod(steel, 0xc8d0d8, 0.064, 0, 0, 0.0056, 0.016, X);
  for (const a of [0, 1, 2]) { const q = (a / 3) * Math.PI * 2 + 0.5; s.box(polymer, WHITE, -0.002, Math.cos(q) * (R - 0.0014), Math.sin(q) * (R - 0.0014), 0.052, 0.0026, 0.0034, { rx: -q, r: 0.0008 }); }
  s.bake();
  const f = new Sculpt(); f.rod(SURF.glow, hdr('#4dffa0', 1.5), 0.0235, 0, 0, 0.0079, 0.047, X);
  const root = new THREE.Group(), body = s.build(mat), fluid = f.build(mat); fluid.position.x = -0.0255; root.add(body, fluid); root.position.copy(AT);
  root.traverse((o) => { o.frustumCulled = false; o.userData.noShadow = true; });
  return { root, fill(left) { fluid.scale.x = lerp(0.04, 1, left); } };
}
