import { Lean } from './stride';
import * as THREE from 'three';
import { bendsTo, dropArm, holdArm, holdLeg, keepMomentum, strain, type Strain, type Trunk } from './joints';
import { hdr, type Materials } from '../world/materials';
import { DETAIL, reachNow } from '../world/detail';
import { clamp, damp, lerp, smooth } from '../world/random';
import { SURF, Sculpt, bevelBox, grid, outward, tube, type Ring, type Surf, type V3 } from '../world/sculpt';
import { boot, buckle, cloth, complexion, cord, cuff, cut, faceShape, glove, magazine, move, noise, on, pipes, pouch, rodAt, shell, skinOf, stencil, strap, within, type RGB, type Shape, type Skin } from './foeParts';
import { RUNNER, STAND, runner } from './runnerLook';
import { FIRST, MarkedSkeleton, Wounds, meet, skinPoints, type SkinPoints } from './wounds';

/**
 * People. Each look is one skinned mesh of about 1.8 m that faces -z, so a whole soldier is a single draw call and
 * bends at every joint. The shape is built once per look and shared. `Body` is one person: it takes a `Pose` and works
 * out where every bone goes. Enemy.ts decides the poses.
 */
export const HIP_Y = 0.935, KNEE_Y = 0.5, ANKLE_Y = 0.085, UPPER = 0.285, FORE = 0.255, SHOULDER_Y = 1.435, NECK_Y = 1.505, THIGH = HIP_Y - KNEE_Y, SHIN = KNEE_Y - ANKLE_Y;
/** How far the arms stand off the body in the shape the skin is made in. */
const SPREAD = 0.62;

export interface Look {
  id: 'breacher' | 'marksman' | 'officer' | 'heavy' | 'courier' | 'runner';
  /** Height as a share of 1.8 m. */
  tall: number;
  /** Half the distance between the shoulders and between the hips. */
  shoulder: number; hip: number;
  /** Colour of visor and small lamps: how you spot them in the dark. */
  eye: string;
  white: number; blue: number; cloth: number; dark: number;
  /** On the gun, measured from the right hand: where the left hand holds it, how thick that grip is, and the end of the barrel. */
  hold: V3; rod: number; tip: V3;
  /** Size of the hands. */
  fist: number;
}
export const GUARDS: Look[] = [
  { id: 'breacher', tall: 1.0, shoulder: 0.19, hip: 0.098, eye: '#ff0d18', white: 0xa6aebb, blue: 0x234f9c, cloth: 0x2b323f, dark: 0x15181e, hold: [0, 0.008, -0.3], rod: 0.0155, tip: [0, 0.085, -0.575], fist: 1 },
  { id: 'marksman', tall: 1.022, shoulder: 0.18, hip: 0.094, eye: '#ff0d18', white: 0x98a1ae, blue: 0x234f9c, cloth: 0x39424f, dark: 0x171b22, hold: [0, 0.008, -0.31], rod: 0.0155, tip: [0, 0.085, -0.65], fist: 1 },
  { id: 'officer', tall: 0.985, shoulder: 0.18, hip: 0.094, eye: '#ff0d18', white: 0xadb4c0, blue: 0x1f468c, cloth: 0x222e48, dark: 0x14171f, hold: [0, 0.008, -0.27], rod: 0.0155, tip: [0, 0.085, -0.46], fist: 1 },
];
export const HEAVY: Look = { id: 'heavy', tall: 1, shoulder: 0.255, hip: 0.135, eye: '#ffb020', white: 0x565e6b, blue: 0x234f9c, cloth: 0x1f2329, dark: 0x14161b, hold: [-0.078, 0.02, -0.2], rod: 0.017, tip: [0, 0.035, -0.72], fist: 1.2 };

/** The player, only ever seen from outside in the death scene. Clothes as on the arms in `hands.ts`; the face stays hidden, because it is yours. */
export const COURIER: Look = { id: 'courier', tall: 1, shoulder: 0.182, hip: 0.094, eye: '#ffae42', white: 0x353c48, blue: 0x535f70, cloth: 0x535f70, dark: 0x20242c, hold: [-0.02, -0.01, -0.11], rod: 0.0155, tip: [0, 0.06, -0.3], fist: 1 };

/** A closed bare or gloved hand around something that runs along z. `side` is 1 for the right hand. Used for Paracetamol's cup hand. */
export function fist(s: Sculpt, at: V3, side: number, skin: RGB, guard: RGB | null, o: { rx?: number; ry?: number; rz?: number; size?: number } = {}) {
  const old = s.base, k = o.size ?? 1, m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), new THREE.Vector3(k, k, k));
  s.base = old ? old.clone().multiply(m) : m;
  const surf = guard === null ? SURF.skin : SURF.leather;
  s.add(tube([[-0.058, 0.012, 0.03, side * 0.021, 0.018], [-0.05, 0.0165, 0.037, side * 0.0215, 0.012], [-0.03, 0.0185, 0.0405, side * 0.022, 0.006], [0, 0.0185, 0.0415, side * 0.0225, 0.002], [0.022, 0.0165, 0.039, side * 0.023, 0], [0.032, 0.011, 0.031, side * 0.0235, 0]], { seg: 12, square: 2.7, smooth: 1 }), surf, skin, {}, 65); // Palm
  for (let i = 0; i < 4; i++) { // Fingers: over the knuckle, then back round the grip
    const y = 0.024 - i * 0.0215, z = -0.034 + Math.abs(i - 1.2) * 0.003;
    s.limb(surf, skin, [side * 0.03, y, z + 0.012], [side * 0.006, y - 0.001, z - 0.022], [[-0.2, 0.0095, 0.0095], [0.5, 0.0112, 0.0112], [1.1, 0.0095, 0.0095]], { seg: 8, smooth: 1 });
    s.limb(surf, skin, [side * 0.008, y - 0.001, z - 0.022], [side * -0.024, y - 0.002, z - 0.006], [[-0.15, 0.0098, 0.0098], [0.6, 0.0098, 0.0098], [1.1, 0.006, 0.006]], { seg: 8, smooth: 1 });
    if (guard !== null) s.add(bevelBox(0.02, 0.017, 0.016, 0.005), SURF.satin, guard, { x: side * 0.036, y, z: z + 0.014 });
  }
  s.limb(surf, skin, [side * 0.018, 0.03, 0.02], [side * -0.018, 0.034, -0.012], [[-0.2, 0.013, 0.013], [0.5, 0.0118, 0.0118], [1.1, 0.008, 0.008]], { seg: 8, smooth: 1 }); // Thumb
  s.limb(surf, skin, [side * 0.02, -0.02, 0.03], [side * 0.022, -0.03, 0.075], [[0, 0.028, 0.034], [0.5, 0.03, 0.033], [1, 0.034, 0.036]], { seg: 10, smooth: 1 }); // Wrist
  s.base = old;
}

// ---- Bones ------------------------------------------------------------------
const NAMES = ['hips', 'spine', 'chest', 'neck', 'head', 'gun', 'tailL', 'tailR', 'aerial',
  'armL', 'elbowL', 'foreL', 'handL', 'padL', 'thighL', 'kneeL', 'shinL', 'footL',
  'armR', 'elbowR', 'foreR', 'handR', 'padR', 'thighR', 'kneeR', 'shinR', 'footR'] as const;
type BoneName = (typeof NAMES)[number];
const ID = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<BoneName, number>;
type Side = 'L' | 'R';
export const SIDES: [Side, number][] = [['L', -1], ['R', 1]];
/** Where every bone is in the shape the skin is made in. */
function bindOf(l: Look): Record<BoneName, THREE.Matrix4> {
  const b = { hips: move(0, HIP_Y, 0), spine: move(0, 1.05, 0), chest: move(0, 1.2, 0), neck: move(0, NECK_Y - 0.01, 0.012), head: move(0, NECK_Y + 0.055, 0.004), gun: l.id === 'heavy' ? HUNG.clone() : move(0, 0, 0), aerial: move(-0.09, 1.44, 0.17), tailL: move(-0.07, 1.0, 0.08), tailR: move(0.07, 1.0, 0.08) } as Record<BoneName, THREE.Matrix4>;
  for (const [n, e] of SIDES) {
    const arm = move(e * l.shoulder, SHOULDER_Y, 0.004).multiply(new THREE.Matrix4().makeRotationZ(e * SPREAD)), down = (y: number) => arm.clone().multiply(move(0, y, 0));
    b[`arm${n}`] = arm; b[`elbow${n}`] = down(-UPPER); b[`fore${n}`] = down(-UPPER); b[`hand${n}`] = down(-UPPER - FORE); b[`pad${n}`] = arm.clone();
    b[`thigh${n}`] = move(e * l.hip, HIP_Y, 0); b[`knee${n}`] = move(e * l.hip, KNEE_Y, 0); b[`shin${n}`] = move(e * l.hip, KNEE_Y, 0); b[`foot${n}`] = move(e * l.hip, ANKLE_Y, 0);
  }
  return b;
}

export type Weights = [BoneName, number][];
/** Which bones pull a part: one of them, or a mix worked out per point. */
export type Pull = BoneName | ((x: number, y: number, z: number) => Weights);
type Paint = (x: number, y: number, z: number, c: THREE.Color) => void;

/** Collects the parts of one person. Parts of a region are shaded together, then all become one skinned shape. */
export class Suit {
  private parts: { region: string; s: Sculpt; pull: Pull; paint?: Paint }[] = [];
  readonly bind: Record<BoneName, THREE.Matrix4>;
  constructor(readonly look: Look) { this.bind = bindOf(look); }
  /** A sculpt whose parts follow `pull`. `base` is where its own middle is. */
  part(region: string, pull: Pull, base?: THREE.Matrix4, paint?: Paint): Sculpt { const s = new Sculpt(); s.base = base ?? null; this.parts.push({ region, s, pull, paint }); return s; }
  /** On an arm: y runs down from the shoulder. */
  arm(n: Side, at: 'arm' | 'elbow' | 'fore' | 'hand' | 'pad') { return this.part('arm' + n, `${at}${n}` as BoneName, this.bind[`arm${n}`]); }
  /** On a leg: y is the height above the ground, x and z are measured from its middle. */
  leg(n: Side, at: 'thigh' | 'knee' | 'shin') { return this.part('leg' + n, `${at}${n}` as BoneName, move((n === 'L' ? -1 : 1) * this.look.hip, 0, 0)); }

  finish(): THREE.BufferGeometry { return stitch(this.parts.map(({ region, s, pull, paint }) => ({ region, s, paint: (x, y, z, c) => { paint?.(x, y, z, c); grime(x, y, z, c, region); }, pull: typeof pull === 'string' ? [[ID[pull], 1]] : (x, y, z) => pull(x, y, z).map(([n, k]) => [ID[n], k]) }))); }
}
/** Shares of bones, by their number. */
export type Shares = [bone: number, share: number][];
export interface Panel { region: string; s: Sculpt; pull: Shares | ((x: number, y: number, z: number) => Shares); paint?: Paint }
/** Sews the parts of a person into one skinned shape. Parts of a region are shaded together. */
export function stitch(parts: Panel[]): THREE.BufferGeometry {
  const c = new THREE.Color(), out = { pos: [] as number[], nor: [] as number[], col: [] as number[], surf: [] as number[], si: [] as number[], sw: [] as number[], idx: [] as number[] }, seen = new Map<string, number>();
  for (const region of new Set(parts.map((p) => p.region))) {
    const mine = parts.filter((p) => p.region === region);
    Sculpt.together(mine.map((p) => p.s)).forEach((g, i) => {
      const { pull, paint } = mine[i], p = g.attributes.position.array, n = g.attributes.normal.array, q = g.attributes.color.array, s = g.attributes.surf.array;
      seen.clear();
      for (let v = 0; v < p.length / 3; v++) {
        const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2], key = `${(x * 5e4) | 0},${(y * 5e4) | 0},${(z * 5e4) | 0},${(n[v * 3] * 90) | 0},${(n[v * 3 + 1] * 90) | 0},${(n[v * 3 + 2] * 90) | 0},${(s[v * 4] * 1e3) | 0},${(q[v * 3] * 400) | 0}`;
        let at = seen.get(key);
        if (at === undefined) {
          at = out.pos.length / 3; seen.set(key, at); c.setRGB(q[v * 3], q[v * 3 + 1], q[v * 3 + 2], THREE.LinearSRGBColorSpace); if (s[v * 4 + 2] < 0.5) paint?.(x, y, z, c);
          out.pos.push(x, y, z); out.nor.push(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]); out.col.push(c.r, c.g, c.b); out.surf.push(s[v * 4], s[v * 4 + 1], s[v * 4 + 2], s[v * 4 + 3]);
          const w: Shares = typeof pull !== 'function' ? pull : pull(x, y, z).filter(([, k]) => k > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((a, [, k]) => a + k, 0);
          for (let k = 0; k < 4; k++) { out.si.push(w[k] ? w[k][0] : 0); out.sw.push(w[k] ? w[k][1] / sum : 0); }
        }
        out.idx.push(at);
      }
      g.dispose();
    });
  }
  const g = new THREE.BufferGeometry(), f = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  f('position', out.pos, 3); f('normal', out.nor, 3); f('color', out.col, 3); f('surf', out.surf, 4); f('skinWeight', out.sw, 4);
  g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(out.si, 4)); g.setIndex(out.idx);
  return g;
}
/** Street dirt: boots and trouser legs are darker towards the ground. */
function grime(_x: number, y: number, _z: number, c: THREE.Color, region: string) { if (region.startsWith('leg')) c.multiplyScalar(0.62 + 0.38 * smooth(0.03, 0.55, y)); }

export const mix = (a: BoneName, b: BoneName, k: number): Weights => [[a, 1 - k], [b, k]];
export const spineAt = (_x: number, y: number): Weights => y < 1.07 ? mix('hips', 'spine', smooth(0.95, 1.07, y)) : y < 1.45 ? mix('spine', 'chest', smooth(1.07, 1.24, y)) : mix('chest', 'neck', smooth(1.46, 1.54, y));
export const legAt = (n: Side) => (_x: number, y: number): Weights => y > 0.7 ? mix(`thigh${n}`, 'hips', smooth(0.86, 1.0, y) * 0.85) : y > 0.3 ? mix(`shin${n}`, `thigh${n}`, smooth(KNEE_Y - 0.06, KNEE_Y + 0.06, y)) : mix(`foot${n}`, `shin${n}`, smooth(0.07, 0.16, y));

// ---- Clothes and gear that several looks share ------------------------------
const LEG: Ring[] = [[0.17, 0.056, 0.061, 0, 0.006], [0.215, 0.064, 0.070, 0, 0.007], [0.27, 0.061, 0.069, 0, 0.012], [0.35, 0.066, 0.076, 0, 0.014], [0.43, 0.062, 0.068, 0, 0.004], [0.5, 0.061, 0.070, 0, -0.005], [0.57, 0.066, 0.074, 0, -0.003], [0.68, 0.079, 0.088, 0, 0], [0.8, 0.089, 0.097, 0, 0.002], [0.9, 0.090, 0.102, 0, 0.006], [0.97, 0.080, 0.094, 0, 0.004]];
const SLEEVE: Ring[] = [[-0.53, 0.032, 0.035], [-0.48, 0.038, 0.041], [-0.39, 0.047, 0.049], [-0.325, 0.052, 0.053, 0, 0.003], [-0.285, 0.051, 0.055, 0, 0.005], [-0.23, 0.052, 0.056], [-0.12, 0.059, 0.064], [-0.04, 0.063, 0.069], [0.02, 0.056, 0.064], [0.07, 0.03, 0.042]];
const JACKET: Ring[] = [[0.82, 0.118, 0.098, 0, 0.004], [0.88, 0.162, 0.121, 0, 0.008], [0.95, 0.168, 0.124, 0, 0.007], [1.02, 0.155, 0.113, 0, 0.004], [1.09, 0.147, 0.106], [1.17, 0.156, 0.110], [1.27, 0.176, 0.120], [1.36, 0.186, 0.122], [1.42, 0.17, 0.109, 0, 0.003], [1.462, 0.122, 0.09, 0, 0.008], [1.495, 0.078, 0.074, 0, 0.012], [1.54, 0.064, 0.066, 0, 0.012]];
const torso = skinOf(JACKET, 2.4), leg = skinOf(LEG, 2.2), arm = skinOf(SLEEVE, 2.1);
const armY = (suit: Suit, n: Side) => { const inv = suit.bind[`arm${n}`].clone().invert(), p = new THREE.Vector3(); return (x: number, y: number, z: number) => p.set(x, y, z).applyMatrix4(inv).y; };
export const sleeveAt = (suit: Suit, n: Side): Pull => { const down = armY(suit, n); return (x, y, z) => { const p = down(x, y, z); return p > -0.1 ? mix(`arm${n}`, 'chest', smooth(-0.05, 0.07, p)) : p > -0.42 ? mix(`fore${n}`, `arm${n}`, smooth(-UPPER - 0.05, -UPPER + 0.05, p)) : mix(`hand${n}`, `fore${n}`, smooth(-UPPER - FORE - 0.02, -UPPER - FORE + 0.02, p)); }; };
/** Which way is outwards on a side, in degrees, and a turn from there towards the back. */
export const outer = (e: number, back = 0) => (e > 0 ? back : 180 - back);

/** `legs` and `arms` are the heights of the straps over the cloth. */
function fatigues(suit: Suit, trousers: RGB, jacket: RGB, legs: number[] = [], arms: number[] = []) {
  const under = (list: number[]) => list.map((y) => [y - 0.02, y + 0.012] as [number, number]);
  for (const [n, e] of SIDES) {
    suit.part('leg' + n, legAt(n), move(e * suit.look.hip, 0, 0)).add(cloth(LEG, { seg: 14, rows: 21, tight: under(legs), seed: e * 3 + 1, loose: 0.006, gathers: [{ y: 0.235, w: 0.06, amp: 0.019, step: 0.055 }, { y: 0.45, w: 0.06, amp: 0.018, step: 0.055, at: 90 }, { y: 0.6, w: 0.08, amp: 0.015, step: 0.075 }, { y: 0.86, w: 0.08, amp: 0.017, step: 0.075, at: -90 }] }), SURF.ripstop, trousers, {}, 70);
    suit.part('arm' + n, sleeveAt(suit, n), suit.bind[`arm${n}`]).add(cloth(SLEEVE, { seg: 12, rows: 16, tight: under(arms), square: 2.1, seed: e * 5 + 2, loose: 0.005, gathers: [{ y: -0.3, w: 0.08, amp: 0.019, step: 0.055, at: -90 }, { y: -0.45, w: 0.05, amp: 0.011, step: 0.05 }, { y: -0.13, w: 0.08, amp: 0.015, step: 0.07 }], caps: true }), SURF.ripstop, jacket, {}, 70);
  }
  suit.part('torso', spineAt).add(cloth(JACKET, { seg: 22, rows: 15, square: 2.4, seed: 7, loose: 0.006, gathers: [{ y: 1.05, w: 0.06, amp: 0.011, step: 0.06 }], caps: true }), SURF.ripstop, jacket, {}, 70);
}

export function hands(suit: Suit, color: RGB, guard: RGB | null, surf: Surf = SURF.leather) {
  for (const [n, e] of SIDES) {
    glove(suit.part('arm' + n, `hand${n}`, suit.bind[`hand${n}`]), e, { rod: e > 0 ? 0.0165 : suit.look.rod, color, guard, surf, trigger: e > 0 });
    cuff(suit.part('arm' + n, `fore${n}`, suit.bind[`hand${n}`]), -0.004, 0.05, 0.034, surf, color, 0x101217);
  }
}

/** Boots, with the shaft up under the trousers. */
export function boots(suit: Suit, c: RGB, o: Parameters<typeof boot>[3] = {}) {
  for (const [n, e] of SIDES) {
    const at = move(e * suit.look.hip, 0, 0), k = o.wide ?? 1; boot(suit.part('leg' + n, `foot${n}`, move(e * suit.look.hip, ANKLE_Y, 0)), e, c, o);
    const shaft = suit.part('leg' + n, (_x, y) => mix(`foot${n}`, `shin${n}`, smooth(0.075, 0.17, y)), at), r: Ring[] = [[0.06, 0.039 * k, 0.05 * k, 0, 0.004], [0.1, 0.0405 * k, 0.055 * k, 0, 0.002], [0.15, 0.045 * k, 0.053 * k, 0, 0.004], [0.2, 0.053 * k, 0.058 * k, 0, 0.007], [0.225, 0.054 * k, 0.059 * k, 0, 0.007]];
    shaft.add(cloth(r, { seg: 12, rows: 5, square: 2.3, seed: e, loose: 0.0015, gathers: [{ y: 0.105, w: 0.03, amp: 0.005, step: 0.02 }] }), SURF.leather, c, {}, 65);
    shaft.add(strap(skinOf(r, 2.3), [[-180, 0.168], [-90, 0.165], [0, 0.168], [90, 0.17], [180, 0.168]], 0.024, { n: 3, out: 0.001 }), SURF.webbing, 0x101216);
  }
}

export const both = (f: (n: Side, e: number) => void) => SIDES.forEach(([n, e]) => f(n, e));
export const HARD = 50;
/** Ceramic plate: matt and white, with bare edges where it is rounded. */
export const CERAMIC: Surf = [0.5, 0.1, 0, 1];
/** Padded shell and hard cap on each knee, held by two straps behind it. */
function knees(suit: Suit, cap: RGB, pad: RGB, only?: number) {
  both((n, e) => {
    if (only && e !== only) return;
    const s = suit.leg(n, 'knee');
    s.add(shell(leg, { at: -90, half: [50, 64, 54], y: [0.405, 0.595], out: 0.004, thick: 0.013, bevel: 0.006, corner: 0.03, nx: 4, ny: 2 }), SURF.polymer, pad, {}, HARD);
    s.add(shell(leg, { at: -90, half: [30, 46, 34], y: [0.43, 0.572], out: 0.016, thick: 0.011, bevel: 0.006, corner: 0.03, nx: 4, ny: 2, lift: (u, v) => 0.009 * (1 - u * u) * (1 - v * v) }), CERAMIC, cap, {}, HARD);
    for (const [m, y] of [[`thigh${n}`, 0.575], [`shin${n}`, 0.425]] as const) suit.part('leg' + n, m, move(e * suit.look.hip, 0, 0)).add(strap(leg, [[-38, y], [30, y - 0.006], [90, y - 0.012], [150, y - 0.006], [218, y]], 0.02, { n: 3, out: 0.003 }), SURF.webbing, 0x101216);
  });
}
/** Guards down the front of the shins. */
function greaves(suit: Suit, c: RGB, back: RGB, rib: RGB) {
  both((n) => {
    const s = suit.leg(n, 'shin');
    s.add(shell(leg, { at: -90, half: [52, 66, 72], y: [0.15, 0.415], out: 0.004, thick: 0.009, corner: 0.005, nx: 4, ny: 2 }), SURF.polymer, back, {}, HARD);
    s.add(shell(leg, { at: -90, half: [34, 50, 54], y: [0.165, 0.4], out: 0.012, thick: 0.011, bevel: 0.006, corner: 0.02, nx: 6, ny: 3, low: (u) => 0.03 * u * u, top: (u) => -0.018 * (1 - u * u), lift: (u) => 0.008 * Math.max(0, 1 - Math.abs(u) * 1.6) }), CERAMIC, c, {}, HARD);
    s.add(shell(leg, { at: -90, half: [5, 9], y: [0.2, 0.35], out: 0.026, thick: 0.007, bevel: 0.003, corner: 0.006, nx: 2, ny: 2 }), SURF.polymer, rib, {}, HARD);
    for (const y of [0.235, 0.34]) { s.add(strap(leg, [[-22, y], [40, y], [90, y], [140, y], [202, y]], 0.022, { n: 3, out: 0.003 }), SURF.webbing, 0x101216); within(s, on(leg, 28, y, 0.006), () => buckle(s, 0.026, 0.02)); }
  });
}
/** Belt over the hips with whatever hangs on it: [direction, width, height, depth]. */
function belt(suit: Suit, c: RGB, bags: [number, number, number, number][], bag: RGB, flap: RGB) {
  const s = suit.part('torso', 'hips'), y = 0.985;
  s.add(strap(torso, [[-180, y], [-135, y - 0.004], [-90, y - 0.008], [-45, y - 0.004], [0, y], [45, y + 0.004], [90, y + 0.006], [135, y + 0.004], [180, y]], 0.048, { n: 2, out: 0.007, thick: 0.006 }), SURF.webbing, c);
  within(s, on(torso, -90, y - 0.008, 0.014), () => { s.box(SURF.alu, 0x5b626e, 0, 0, 0, 0.052, 0.04, 0.01, { r: 0.004 }); s.box(SURF.polymer, 0x101216, 0, 0, 0.004, 0.03, 0.024, 0.008, { r: 0.003 }); });
  for (const [deg, w, h, d] of bags) within(s, on(torso, deg, y - h * 0.32, 0.012), () => pouch(s, w, h, d, bag, flap));
}
/** Pistol in a moulded holster on the right thigh. */
function holster(suit: Suit) {
  const s = suit.leg('R', 'thigh');
  for (const y of [0.72, 0.79]) s.add(strap(leg, [[-175, y - 0.012], [-90, y - 0.006], [0, y], [90, y - 0.006], [178, y - 0.012]], 0.026, { n: 3, out: 0.003 }), SURF.webbing, 0x101216);
  within(s, on(leg, 4, 0.765, 0.006, 0.06), () => {
    s.box(SURF.polymer, 0x0f1115, 0, 0, 0.004, 0.075, 0.14, 0.01, { r: 0.004 }); // Plate it hangs on
    s.add(cut([[-0.034, 0.072], [0.03, 0.072], [0.03, 0.02], [0.012, -0.085], [-0.026, -0.085], [-0.036, -0.02]], 0.032, { bevel: 0.007, round: 0.01, front: true }), SURF.polymer, 0x17191e, { z: 0.024 });
    s.add(cut([[-0.03, 0.058], [0.03, 0.062], [0.034, 0.09], [-0.03, 0.088]], 0.02, { bevel: 0.004, round: 0.006, front: true }), SURF.steel, 0x26292f, { z: 0.024 }); s.add(cut([[0.006, 0.07], [0.036, 0.074], [0.056, 0.15], [0.026, 0.155]], 0.024, { bevel: 0.006, round: 0.008, front: true }), SURF.polymer, 0x0c0d10, { z: 0.024 });
    s.box(SURF.webbing, 0x191c22, -0.004, 0.03, 0.043, 0.05, 0.018, 0.005, { r: 0.002 });
  });
}
/** Three overlapping plates over a shoulder. */
function pauldron(suit: Suit, n: Side, e: number, c: RGB, low: RGB, o: { big?: number; text?: string; mark?: RGB } = {}) {
  const s = suit.arm(n, 'pad'), k = o.big ?? 1, r: Ring[] = [[-0.19, 0.07, 0.077], [-0.11, 0.076 * k, 0.087 * k], [-0.03, 0.075 * k, 0.088 * k], [0.03, 0.058 * k, 0.072 * k], [0.068 * k, 0.026, 0.036]], sk = skinOf(r, 2.5), at = outer(e);
  s.add(shell(sk, { at, half: [56, 72], y: [-0.178, -0.1], thick: 0.008, corner: 0.018, nx: 5, ny: 1, hollow: true }), CERAMIC, low, {}, HARD);
  s.add(shell(sk, { at, half: [70, 86], y: [-0.132, -0.048], out: 0.006, thick: 0.009, corner: 0.016, nx: 6, ny: 1 }), CERAMIC, c, {}, HARD);
  s.add(shell(sk, { at, half: [84, 104, 118], y: [-0.076, 0.062], out: 0.013, thick: 0.011, bevel: 0.007, corner: 0.018, nx: 7, ny: 3, low: (u) => 0.012 * u * u }), CERAMIC, c, {}, HARD);
  if (o.mark !== undefined) s.add(shell(sk, { at, half: 26, y: [-0.05, -0.012], out: 0.0215, thick: 0.004, bevel: 0.002, corner: 0.002, nx: 3, ny: 1 }), SURF.satin, o.mark, {}, HARD);
  if (o.text) s.add(stencil(o.text, 0.02, sk, at, -0.09, 0.0166), SURF.satin, 0x2b3038);
}
function elbows(suit: Suit, c: RGB, pad: RGB) {
  both((n) => { const s = suit.arm(n, 'elbow'); s.add(shell(arm, { at: 90, half: [48, 58, 48], y: [-0.355, -0.215], out: 0.003, thick: 0.01, corner: 0.026, nx: 3, ny: 1 }), SURF.polymer, pad, {}, HARD); s.add(shell(arm, { at: 90, half: [28, 38, 28], y: [-0.335, -0.238], out: 0.012, thick: 0.009, corner: 0.022, nx: 2, ny: 2, lift: (u, v) => 0.008 * (1 - u * u) * (1 - v * v) }), CERAMIC, c, {}, HARD); });
}
function bracers(suit: Suit, c: RGB, under: RGB) {
  both((n, e) => {
    const s = suit.arm(n, 'fore'), at = outer(e, 30);
    s.add(shell(arm, { at, half: [62, 78], y: [-0.505, -0.36], out: 0.003, thick: 0.007, corner: 0.005, nx: 5, ny: 1 }), SURF.polymer, under, {}, HARD);
    s.add(shell(arm, { at, half: [40, 56], y: [-0.495, -0.368], out: 0.009, thick: 0.009, bevel: 0.005, corner: 0.014, nx: 4, ny: 1, top: (u) => 0.012 * (1 - u * u) }), CERAMIC, c, {}, HARD);
    for (const y of [-0.39, -0.465]) s.add(strap(arm, [[at + 60, y], [at + 120, y], [at + 180, y], [at + 240, y], [at + 300, y]], 0.017, { n: 3, out: 0.003 }), SURF.webbing, 0x101216);
  });
}
/** Handset on the chest and a coiled lead up to the ear. */
function radio(suit: Suit, deg: number, y: number, eye: string, to: V3) {
  const s = suit.part('torso', 'chest');
  within(s, on(torso, deg, y, 0.018), () => { s.box(SURF.ripstop, 0x191c22, 0, -0.01, 0.012, 0.052, 0.082, 0.03, { r: 0.006 }); s.box(SURF.polymer, 0x0e1013, 0, 0.036, 0.013, 0.044, 0.03, 0.026, { r: 0.004 }); s.rod(SURF.polymer, 0x0a0b0d, -0.013, 0.062, 0.013, 0.006, 0.03, { seg: 7 }); s.rod(SURF.rubber, 0x08090b, 0.013, 0.11, 0.013, 0.0032, 0.13, { seg: 5 }); s.box(SURF.lens, hdr(eye, 1.2), 0.004, 0.042, 0.0265, 0.012, 0.004, 0.002, { r: 0.0008 }); });
  const a = torso(deg, y + 0.05, 0.03), b = torso(deg + (deg > -90 ? 14 : -14), y + 0.1, 0.035); s.add(cord([a, [a[0] * 1.06, a[1] + 0.035, a[2] - 0.012], b, to], 0.0042, { seg: 5, smooth: 3 }), SURF.rubber, 0x0a0b0d, {}, 80);
}

/** How the hands are turned on the grips of a gun. */
const GRIP = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)));

/** The guards' rifle: moulded white shroud over black steel. The right hand is at the origin. */
function carbine(s: Sculpt, l: Look, o: { scope?: boolean; short?: boolean } = {}) {
  const steel = 0x24272d, black = 0x121419, [, y, tip] = l.tip, end = tip + (o.short ? 0.07 : 0.15), len = -end - 0.2, mid = -0.2 - len / 2;
  s.add(cut([[0.055, 0.064], [0.055, 0.112], [0.03, 0.12], [-0.215, 0.12], [-0.22, 0.06], [-0.1, 0.052]], 0.036, { bevel: 0.004, round: 0.005 }), SURF.steel, steel);
  s.add(cut([[0.052, 0.034], [0.055, 0.068], [-0.14, 0.066], [-0.145, 0.006], [-0.088, 0.006], [-0.078, 0.036]], 0.031, { bevel: 0.004, round: 0.005 }), SURF.polymer, black);
  // Shroud with cooling slots, rail, barrel
  s.add(tube([[0.2, 0.021, 0.027], [0.215, 0.0235, 0.0315], [0.2 + len - 0.02, 0.0225, 0.0295], [0.2 + len, 0.0165, 0.022]], { seg: 10, square: 3.4, smooth: 1 }).rotateX(-Math.PI / 2), CERAMIC, l.white, { y: y - 0.001 }, 40);
  const slots = Math.round(len / 0.055); for (const e of [-1, 1]) for (let i = 0; i < slots; i++) s.add(new THREE.BoxGeometry(0.004, 0.013, 0.028), SURF.rubber, 0x050607, { x: e * 0.0225, y: y + 0.006, z: -0.245 - i * 0.043, rx: 0.3 });
  s.box(SURF.steel, black, 0, 0.1235, mid + 0.06, 0.02, 0.009, len + 0.14, { r: 0.002 });
  s.rod(SURF.steel, 0x3a3e46, 0, y, (end + tip) / 2, 0.0085, end - tip, { axis: 'z', seg: 8 }); s.rod(SURF.steel, 0x1c1e23, 0, y, tip + (o.scope ? 0.07 : 0.045), o.scope ? 0.0185 : 0.0155, o.scope ? 0.14 : 0.09, { axis: 'z', seg: 10 }); s.rod(SURF.rubber, 0x010101, 0, y, tip - 0.0005, 0.008, 0.002, { axis: 'z', seg: 8 });
  // Stock with a cheek rest, grip, trigger guard, magazine
  s.add(cut([[0.05, 0.104], [0.13, 0.108], [0.235, 0.112], [0.262, 0.104], [0.266, 0.0], [0.24, -0.006], [0.215, 0.03], [0.15, 0.058], [0.05, 0.062]], 0.03, { bevel: 0.006, round: 0.01 }), SURF.polymer, black); s.box(SURF.rubber, 0x0a0b0d, 0, 0.05, 0.27, 0.031, 0.112, 0.014, { r: 0.005 }); s.box(CERAMIC, l.white, 0, 0.082, 0.17, 0.034, 0.026, 0.08, { r: 0.006 });
  s.add(cut([[-0.02, 0.044], [0.022, 0.044], [0.04, -0.056], [0.006, -0.064]], 0.03, { bevel: 0.007, round: 0.008 }), SURF.polymer, 0x0e1014);
  s.add(cord([[0, 0.034, -0.026], [0, 0.007, -0.04], [0, 0.007, -0.066], [0, 0.03, -0.08]], 0.0032, { seg: 4, smooth: 1 }), SURF.polymer, black);
  s.add(cut([[-0.091, 0.02], [-0.139, 0.02], [-0.152, -0.06], [-0.172, -0.118], [-0.126, -0.13], [-0.106, -0.066]], 0.023, { bevel: 0.004, round: 0.005 }), SURF.polymer, 0x2a2e36);
  // Front grip and sight
  const [hx, hy, hz] = l.hold; s.rod(SURF.polymer, 0x0e1014, hx, hy, hz, l.rod, 0.105, { seg: 9 }); s.rod(SURF.polymer, 0x1b1e24, hx, hy - 0.052, hz, l.rod * 1.12, 0.008, { seg: 9 });
  s.box(SURF.polymer, 0x15171c, 0, 0.133, -0.085, 0.024, 0.014, o.scope ? 0.12 : 0.06, { r: 0.003 });
  if (o.scope) { s.rod(SURF.steel, 0x17191d, 0, 0.162, -0.09, 0.0165, 0.2, { axis: 'z', seg: 12 }); s.rod(SURF.steel, 0x1d2026, 0, 0.162, -0.185, 0.024, 0.06, { axis: 'z', seg: 14, top: 0.021 }); s.rod(SURF.steel, 0x24272d, 0, 0.18, -0.09, 0.009, 0.02, { seg: 8 }); s.rod(SURF.lens, hdr(l.eye, 1.5), 0, 0.162, -0.2145, 0.0195, 0.003, { axis: 'z', seg: 14 }); s.rod(SURF.glass, 0x07090c, 0, 0.162, 0.0105, 0.013, 0.003, { axis: 'z', seg: 12 }); }
  else { s.box(SURF.steel, 0x1d2026, 0, 0.16, -0.085, 0.036, 0.042, 0.066, { r: 0.007 }); s.rod(SURF.lens, hdr(l.eye, 1.4), 0, 0.161, -0.119, 0.0125, 0.003, { axis: 'z', seg: 12 }); s.rod(SURF.glass, 0x07090c, 0, 0.161, -0.0505, 0.0125, 0.003, { axis: 'z', seg: 12 }); }
}

export const inHead = (suit: Suit, paint?: Paint) => suit.part('head', 'head', move(0, NECK_Y, 0), paint);

// ---- The breacher: closed helmet, high collar, armour everywhere -------------
function breacher(suit: Suit) {
  const l = suit.look, W = l.white, D = l.dark, PAD = 0x1c2028, GREY = 0x59626f, glow = hdr(l.eye, 3.4);
  fatigues(suit, l.cloth, l.cloth, [0.239, 0.344, 0.42, 0.57, 0.696, 0.795], [-0.386, -0.461]); hands(suit, 0x17191e, 0x2a2f39); boots(suit, 0x17181c, { cap: 0x101114 });
  carbine(suit.part('gun', 'gun'), l); knees(suit, W, PAD); greaves(suit, W, PAD, GREY); elbows(suit, GREY, PAD); bracers(suit, W, PAD); holster(suit);
  belt(suit, 0x14161b, [[-152, 0.06, 0.12, 0.04], [172, 0.075, 0.13, 0.05], [118, 0.09, 0.11, 0.05], [62, 0.08, 0.1, 0.045]], D, 0x1f242d);
  both((n, e) => {
    const s = suit.leg(n, 'thigh'); s.add(shell(leg, { at: -90 + e * 30, half: [30, 44, 48], y: [0.635, 0.86], out: 0.008, thick: 0.011, bevel: 0.006, corner: 0.022, nx: 5, ny: 3, lift: (u) => 0.004 * (1 - u * u) }), CERAMIC, W, {}, HARD);
    if (e < 0) for (const y of [0.69, 0.8]) s.add(strap(leg, [[-150, y], [170, y], [90, y], [10, y], [-62, y]], 0.024, { n: 2, out: 0.004 }), SURF.webbing, 0x101216);
  });

  // Plate carrier: soft vest, then ceramic over it
  const c = suit.part('torso', 'chest'), w = suit.part('torso', spineAt), plate = (s: Sculpt, o: Shape, col: RGB, surf: Surf = CERAMIC) => s.add(shell(torso, o), surf, col, {}, HARD);
  plate(w, { at: -90, half: [50, 54, 52, 34], y: [1.075, 1.44], out: 0.006, thick: 0.012, nx: 6, ny: 3, corner: 0.02, top: (u) => -0.035 * (1 - u * u) }, D, SURF.ripstop);
  plate(w, { at: 90, half: [50, 54, 52, 34], y: [1.075, 1.445], out: 0.006, thick: 0.012, nx: 6, ny: 3, corner: 0.02 }, D, SURF.ripstop);
  plate(c, { at: -90, half: [38, 45, 45, 27], y: [1.21, 1.43], out: 0.018, thick: 0.015, bevel: 0.007, nx: 8, ny: 4, fine: true, corner: 0.022, low: (u) => -0.018 * (1 - Math.abs(u)), top: (u) => -0.03 * (1 - u * u), lift: (u, v) => 0.012 * (1 - Math.abs(u)) * (1 - v * v * 0.6) }, W);
  for (const e of [-1, 1]) { // Belly plates, side wings, shoulder straps
    plate(w, { at: -90 + e * 20, half: [14, 17], y: [1.098, 1.183], out: 0.018, thick: 0.01, nx: 3, ny: 2, corner: 0.012, low: (u) => 0.01 * e * u }, W);
    plate(w, { at: outer(e), half: 38, y: [1.09, 1.235], out: 0.004, thick: 0.008, nx: 5, ny: 1, corner: 0.006 }, 0x22262f, SURF.webbing);
    for (const y of [1.125, 1.165, 1.205]) w.add(strap(torso, [[-90 + e * 52, y], [-90 + e * 90, y], [-90 + e * 128, y]], 0.018, { out: 0.013, n: 2 }), SURF.webbing, 0x101217);
    c.add(strap(torso, [[-90 + e * 24, 1.405], [-90 + e * 34, 1.448], [-90 + e * 64, 1.474], [-90 + e * 116, 1.474], [-90 + e * 146, 1.45], [-90 + e * 154, 1.41]], 0.056, { out: 0.008, thick: 0.012, n: 2 }), SURF.webbing, D);
  }
  c.add(stencil('ORISON', 0.021, torso, -110, 1.372, (d) => 0.0345 + 0.012 * (1 - Math.abs(d + 90) / 41)), SURF.satin, 0x2c3139); c.add(stencil('07', 0.03, torso, -66, 1.37, (d) => 0.0345 + 0.012 * (1 - Math.abs(d + 90) / 41)), SURF.satin, l.blue);
  plate(c, { at: -90, half: 5, y: [1.262, 1.315], out: 0.042, thick: 0.004, bevel: 0.002, corner: 0.006, nx: 2, ny: 1 }, 0x0c0d10, SURF.polymer); plate(c, { at: -90, half: 2.2, y: [1.27, 1.307], out: 0.0465, thick: 0.0012, bevel: 0.001, corner: 0.001, nx: 1, ny: 1 }, hdr(l.eye, 1.3) as unknown as RGB, SURF.lens);
  radio(suit, -140, 1.33, l.eye, [-0.1, 1.55, 0.02]);
  // Collar that stands round the jaw, open in front
  const neck = skinOf([[1.43, 0.15, 0.118, 0, 0.004], [1.48, 0.124, 0.112, 0, 0.004], [1.55, 0.112, 0.118, 0, 0.0], [1.62, 0.119, 0.126, 0, 0.0]], 2.3);
  c.add(shell(neck, { at: 90, half: [116, 134], y: [1.445, 1.6], thick: 0.013, bevel: 0.006, corner: 0.03, nx: 14, ny: 3, hollow: true, top: (u) => -0.05 * Math.abs(u) ** 3 + 0.012 * (1 - u * u) }), CERAMIC, W, {}, HARD);
  c.add(shell(neck, { at: 90, half: 26, y: [1.475, 1.58], out: 0.013, thick: 0.006, corner: 0.012, nx: 3, ny: 2 }), SURF.polymer, GREY, {}, HARD);
  pauldron(suit, 'L', -1, W, GREY, { mark: l.blue, big: 1.04 }); pauldron(suit, 'R', 1, W, GREY, { big: 1.04, text: '07' });
  pack(suit, W, GREY, l.eye);

  // Helmet: one smooth shell, black glass from brow to cheek with a line of light behind it, and a jaw guard
  const H: Ring[] = [[-0.02, 0.066, 0.07, 0, 0.012], [0.015, 0.078, 0.088, 0, 0.003], [0.06, 0.091, 0.108, 0, -0.002], [0.11, 0.097, 0.118, 0, -0.002], [0.17, 0.101, 0.124, 0, 0.001], [0.22, 0.099, 0.123, 0, 0.004], [0.262, 0.087, 0.11, 0, 0.008], [0.292, 0.062, 0.08, 0, 0.011], [0.308, 0.026, 0.034, 0, 0.012], [0.311, 0.004, 0.005, 0, 0.012]], h = inHead(suit), hs = skinOf(H, 2.25);
  h.add(tube(H, { seg: 26, square: 2.25 }), CERAMIC, W, {}, 60);
  const cap = (o: Shape, col: RGB, surf: Surf = CERAMIC) => h.add(shell(hs, o), surf, col, {}, HARD);
  cap({ at: -90, half: [62, 80, 76], y: [0.098, 0.216], out: -0.002, thick: 0.006, bevel: 0.004, corner: 0.026, nx: 12, ny: 3, low: (u) => 0.016 * u * u }, 0x05060a, SURF.glass);
  cap({ at: -90, half: [58, 58], y: [0.153, 0.168], out: 0.0035, thick: 0.0022, bevel: 0.001, corner: 0.001, nx: 14, ny: 1, sink: 0.001, low: (u) => 0.018 * Math.abs(u) ** 1.5, top: (u) => 0.018 * Math.abs(u) ** 1.5 }, glow as unknown as RGB, SURF.glow);
  cap({ at: -90, half: [70, 62, 20], y: [0.198, 0.3], out: 0.001, thick: 0.01, bevel: 0.005, corner: 0.012, nx: 9, ny: 3, low: (u) => 0.012 * u * u, lift: (u, v) => 0.006 * (1 - u * u) * (1 - v) * 0.5 }, W);
  cap({ at: -90, half: [44, 62, 66], y: [0.006, 0.1], out: 0.001, thick: 0.013, bevel: 0.007, corner: 0.02, nx: 9, ny: 3, top: (u) => 0.018 * u * u, lift: (u, v) => 0.011 * (1 - Math.abs(u)) * (1 - v * v * 0.5) }, W);
  for (const e of [-1, 1]) { // Breathing slots, ear pods, seams
    for (let i = 0; i < 3; i++) cap({ at: -90 + e * (21 + i * 9), half: 2.6, y: [0.034 + i * 0.003, 0.074 + i * 0.002], out: 0.0165 - i * 0.0012, thick: 0.002, bevel: 0.0012, corner: 0.003, nx: 1, ny: 1 }, 0x07080a, SURF.rubber);
    h.rod(SURF.polymer, 0x15171c, e * 0.106, 0.142, 0.022, 0.034, 0.022, { axis: 'x', seg: 16 }); h.rod(CERAMIC, GREY, e * 0.12, 0.142, 0.022, 0.025, 0.01, { axis: 'x', seg: 14 }); h.rod(SURF.lens, hdr(l.eye, 1.2), e * 0.1255, 0.142, 0.022, 0.006, 0.002, { axis: 'x', seg: 8 });
    h.add(strap(hs, [[-90 + e * 64, 0.225], [-90 + e * 74, 0.265], [-90 + e * 100, 0.286], [-90 + e * 136, 0.262], [-90 + e * 150, 0.2]], 0.005, { out: 0.0005, thick: 0.0008, n: 2 }), SURF.rubber, 0x0b0c0e);
  }
  h.add(strap(hs, [[-90, 0.24], [-90, 0.282], [-90, 0.303]], 0.026, { out: 0.009, thick: 0.004, n: 2 }), SURF.satin, l.blue);
  cap({ at: 90, half: [46, 60, 50], y: [0.03, 0.17], out: 0.001, thick: 0.009, corner: 0.022, nx: 7, ny: 3 }, GREY); for (let i = 0; i < 3; i++) cap({ at: 90, half: 15, y: [0.066 + i * 0.024, 0.074 + i * 0.024], out: 0.009, thick: 0.0025, bevel: 0.001, corner: 0.002, nx: 3, ny: 1 }, 0x07080a, SURF.rubber);
}

/** Slim power unit between the shoulder blades. */
function pack(suit: Suit, c: RGB, grey: RGB, eye: string) {
  const s = suit.part('torso', 'chest');
  within(s, on(torso, 90, 1.27, 0.016), () => {
    s.box(SURF.polymer, 0x191c22, 0, -0.005, 0.03, 0.2, 0.25, 0.07, { r: 0.02 });
    s.add(cut([[-0.08, 0.1], [0.08, 0.1], [0.088, 0.03], [0.05, -0.02], [-0.05, -0.02], [-0.088, 0.03]], 0.022, { bevel: 0.007, round: 0.012, front: true }), CERAMIC, c, { z: 0.07 }); s.box(CERAMIC, grey, 0, -0.078, 0.066, 0.1, 0.06, 0.018, { r: 0.007 });
    for (let i = 0; i < 4; i++) s.box(SURF.rubber, 0x060709, 0, 0.02 + i * 0.016, 0.081, 0.07, 0.006, 0.003, { r: 0.001 });
    s.box(SURF.lens, hdr(eye, 1.3), 0, 0.09, 0.0805, 0.05, 0.005, 0.003, { r: 0.001 });
    for (const e of [-1, 1]) { s.rod(SURF.alu, 0x59606c, e * 0.083, -0.045, 0.062, 0.022, 0.13, { seg: 12 }); s.rod(SURF.polymer, 0x0f1115, e * 0.083, 0.024, 0.062, 0.017, 0.016, { seg: 10 }); s.add(cord([[e * 0.083, 0.03, 0.062], [e * 0.088, 0.085, 0.06], [e * 0.1, 0.15, 0.02], [e * 0.085, 0.19, -0.03]], 0.0075, { seg: 6, smooth: 2 }), SURF.rubber, 0x0b0c0e, {}, 80); }
  });
  const a = suit.part('torso', 'aerial'); a.rod(SURF.rubber, 0x0a0b0d, -0.09, 1.42, 0.17, 0.006, 0.05, { seg: 6 }); a.rod(SURF.rubber, 0x08090b, -0.09, 1.55, 0.17, 0.0028, 0.24, { seg: 5 }); a.ball(SURF.lens, hdr(eye, 1.4), -0.09, 1.672, 0.17, 0.005, 0.005, 0.005, 6);
}

// ---- The marksman: hood, scarf, long coat, one big lens ----------------------
function marksman(suit: Suit) {
  const l = suit.look, W = l.white, D = l.dark, COAT = l.cloth, PAD = 0x1c2028, SCARF = 0x7d8692;
  fatigues(suit, 0x262b34, COAT, [0.42, 0.57]); hands(suit, 0x1b1d22, null, SURF.leather); boots(suit, 0x1b1a1a, { cap: 0x131314 });
  carbine(suit.part('gun', 'gun'), l, { scope: true }); knees(suit, 0x4a525e, PAD); elbows(suit, 0x3c434e, PAD);
  belt(suit, 0x14161b, [[-140, 0.055, 0.1, 0.036], [-40, 0.055, 0.1, 0.036]], D, 0x232831);
  // Coat: drawn in by the belt, open in front and split behind, falling in pleats that open towards the hem
  both((n, e) => {
    const r: Ring[] = [[0.36, 0.262, 0.24, 0, 0.045], [0.55, 0.246, 0.216, 0, 0.032], [0.75, 0.226, 0.186, 0, 0.018], [0.88, 0.206, 0.158, 0, 0.011], [0.95, 0.181, 0.135, 0, 0.007], [0.99, 0.169, 0.124, 0, 0.005], [1.035, 0.163, 0.119, 0, 0.004]], sk = skinOf(r, 2.3), from = -90 + e * 32, to = -90 + e * 176, ys = [0.37, 0.378, 0.42, 0.5, 0.58, 0.66, 0.74, 0.81, 0.87, 0.915, 0.945, 0.965, 0.99, 1.008], cols = 17;
    const fold = (u: number, y: number) => pipes(lerp(from, to, u) * 0.01745, y, 13, e * 1.7), at = (u: number, y: number, h: number): V3 => {
      const k = clamp((1.0 - y) / 0.62, 0, 1), f = fold(u, y), near = Math.min(1, u * 5, (1 - u) * 5); // Both edges hang straight
      const free = sk(lerp(from, to, u), y + (0.02 * Math.sin(u * 5 + e) - 0.01 * f) * clamp((0.8 - y) / 0.4, 0, 1), h + (0.004 + 0.032 * k ** 1.1) * k ** 0.4 * f * near + 0.007 * (noise(u * 5 + e * 9, y * 6, 3) - 0.5) * k + 0.0028 * Math.sin(u * 61) * Math.exp(-Math.max(0, 0.965 - y) / 0.05)), held = torso(lerp(from, to, u), y, h * 0.4 + 0.001), tied = smooth(0.925, 0.962, y); // The belt holds it on the body
      return free.map((c, i) => lerp(c, held[i], tied)) as V3;
    };
    const rows = ys.map((y) => [...Array.from({ length: cols }, (_, i) => at(i / (cols - 1), y, 0.006)), ...Array.from({ length: cols }, (_, i) => at(1 - i / (cols - 1), y, -0.004))]);
    const pull: Pull = (_x, y, z) => { const k = smooth(0.98, 0.6, y), front = smooth(0.06, -0.12, z); return [['hips', 1 - k], [`thigh${n}`, k * (0.14 + 0.8 * front)], [`tail${n}`, k * (0.86 - 0.8 * front)]]; };
    // Dark in the pleats, worn on the ridges, soaked at the hem
    const dye: Paint = (x, y, z, c) => { const u = clamp(((((Math.atan2(z - 0.02, x) * 57.3 - from) * e) % 360 + 360) % 360) / 144, 0, 1); c.multiplyScalar((0.8 + 0.26 * fold(u, y) * smooth(0.98, 0.75, y)) * (0.55 + 0.45 * smooth(0.37, 0.5 + 0.04 * Math.sin(u * 23), y))); };
    suit.part('coat' + n, pull, undefined, dye).add(closed(rows, [e * 0.1, 0.7, 0.02]), SURF.ripstop, COAT, {}, 65);
    suit.part('coat' + n, pull).add(cord(ys.slice(1, -1).map((y) => at(0.02, y, 0.0085)), 0.0042, { seg: 5, smooth: 1 }), SURF.webbing, 0x8a93a0, {}, 80);
  });
  // Chest: light plate, bandolier, coat collar
  const c = suit.part('torso', 'chest'), w = suit.part('torso', spineAt), plate = (s: Sculpt, o: Shape, col: RGB, surf: Surf = CERAMIC) => s.add(shell(torso, o), surf, col, {}, HARD);
  plate(w, { at: -90, half: [40, 46, 44, 32], y: [1.14, 1.42], out: 0.005, thick: 0.01, nx: 6, ny: 3, corner: 0.02, top: (u) => -0.03 * (1 - u * u) }, D, SURF.ripstop);
  plate(c, { at: -90, half: [30, 36, 34], y: [1.245, 1.385], out: 0.014, thick: 0.011, bevel: 0.006, nx: 6, ny: 3, corner: 0.02, lift: (u) => 0.008 * (1 - Math.abs(u)) }, W);
  for (const [deg, y] of [[-123, 1.185], [-90, 1.175], [-57, 1.185]]) within(w, on(torso, deg, y, 0.014), () => magazine(w, 0.056, 0.105, 0x232831, 0x2a2e36));
  for (const e of [-1, 1]) c.add(strap(torso, [[-90 + e * 26, 1.39], [-90 + e * 36, 1.44], [-90 + e * 66, 1.472], [-90 + e * 116, 1.472], [-90 + e * 148, 1.44], [-90 + e * 162, 1.34]], 0.038, { out: 0.006, thick: 0.007, n: 2 }), SURF.webbing, D);
  c.add(stencil('ORISON', 0.017, torso, -90, 1.345, (d) => 0.0262 + 0.008 * (1 - Math.abs(d + 90) / 35)), SURF.satin, 0x2c3139);
  pauldron(suit, 'L', -1, W, 0x4a525e, { big: 0.98, mark: l.blue }); radio(suit, -37, 1.36, l.eye, [0.09, 1.5, 0.0]);
  tube_(c);
  function tube_(s: Sculpt) { // Rolled sleeping mat and a quiver of long cells on the back
    within(s, on(torso, 90, 1.25, 0.012, 0.5), () => { s.rod(SURF.ripstop, 0x2a3039, 0.0, 0.02, 0.05, 0.05, 0.36, { seg: 14 }); for (const y of [-0.09, 0.03, 0.14]) s.rod(SURF.webbing, 0x111318, 0, y, 0.05, 0.0525, 0.022, { seg: 14 }); s.rod(SURF.polymer, 0x14161b, 0, 0.21, 0.05, 0.044, 0.03, { seg: 14 }); s.rod(SURF.lens, hdr(l.eye, 1.1), 0, 0.2265, 0.05, 0.012, 0.004, { seg: 8 }); });
  }

  // Scarf in three turns round the neck and over the nose, ends down the chest
  const n = suit.part('head', (_x, y) => mix('chest', 'head', smooth(1.5, 1.585, y)), move(0, NECK_Y, 0));
  for (const [y, rx, rz, z, r, tilt] of [[-0.022, 0.108, 0.104, 0.004, 0.034, 0.1], [0.018, 0.09, 0.098, 0.0, 0.031, -0.12], [0.056, 0.077, 0.094, -0.004, 0.028, 0.06]] as const) {
    const rows = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * 6.2832, R = r * (1 + 0.16 * Math.sin(a * 3 + y * 90)); return Array.from({ length: 8 }, (_, j) => { const b = (j / 8) * 6.2832, k = 1 + 0.17 * Math.sin(b * 3 + a * 2 + y * 60) + 0.1 * Math.sin(a * 9 + b); return [Math.cos(a) * (rx + Math.cos(b) * R * 0.62 * k), y + Math.sin(b) * R * k + Math.sin(a) * -tilt * rz, z + Math.sin(a) * (rz + Math.cos(b) * R * 0.62 * k)] as V3; }); });
    n.add(outward2(grid([...rows, rows[0]], { ring: true })), SURF.cloth, SCARF, {}, 70);
  }
  const hang = suit.part('torso', 'chest'); for (const [x, len, k] of [[-0.03, 0.2, 0], [0.028, 0.15, 1]]) hang.add(cloth([[0, 0.034, 0.006, x * 0.6, -0.017], [len * 0.4, 0.036, 0.009, x * 0.3, -0.012], [len, 0.026, 0.014, 0, 0]], { seg: 10, rows: 7, square: 3, seed: k, loose: 0.006, caps: true }), SURF.cloth, SCARF, { x: x * 0.8, y: 1.485 - len, z: -0.142 - k * 0.006, rx: -0.08 }, 60);

  // Hood over a mask, with a lens on the right eye and a slit on the left
  const h = inHead(suit), H: Ring[] = [[0.02, 0.07, 0.08, 0, 0.004], [0.08, 0.079, 0.096], [0.15, 0.083, 0.106, 0, 0.0], [0.21, 0.083, 0.107, 0, 0.004], [0.26, 0.072, 0.094, 0, 0.01], [0.285, 0.048, 0.064, 0, 0.013], [0.293, 0.01, 0.012, 0, 0.013]], hs = skinOf(H, 2.3);
  h.add(tube(H, { seg: 20, square: 2.3 }), SURF.cloth, 0x14161b, {}, 60);
  h.add(shell(hs, { at: -90, half: [58, 70, 62], y: [0.125, 0.212], out: 0.001, thick: 0.013, bevel: 0.005, corner: 0.02, nx: 9, ny: 2 }), SURF.rubber, 0x101216, {}, HARD);
  h.add(shell(hs, { at: -112, half: [15, 18], y: [0.158, 0.178], out: 0.0125, thick: 0.004, bevel: 0.002, corner: 0.006, nx: 5, ny: 1 }), SURF.glow, hdr(l.eye, 2.4), {}, HARD);
  within(h, on(hs, -68, 0.17, 0.008), () => {
    h.rod(SURF.polymer, 0x17191e, 0, 0, 0.016, 0.03, 0.04, { axis: 'z', seg: 18 }); h.rod(SURF.alu, 0x515863, 0, 0, 0.044, 0.0275, 0.022, { axis: 'z', seg: 18 }); h.add(new THREE.TorusGeometry(0.0255, 0.0035, 6, 20), SURF.alu, 0x6a717d, { z: 0.056 });
    h.rod(SURF.glow, hdr(l.eye, 2.3), 0, 0, 0.0545, 0.0215, 0.003, { axis: 'z', seg: 18 }); h.ball(SURF.glow, hdr('#ff6a5a', 4), 0, 0, 0.055, 0.0075, 0.0075, 0.004, 8); h.box(SURF.polymer, 0x101216, -0.034, 0.012, 0.014, 0.018, 0.02, 0.03, { r: 0.004 });
  });
  const hood: Ring[] = [[-0.075, 0.15, 0.13, 0, 0.03], [-0.02, 0.118, 0.122, 0, 0.022], [0.06, 0.104, 0.126, 0, 0.016], [0.14, 0.104, 0.132, 0, 0.012], [0.21, 0.101, 0.13, 0, 0.012], [0.265, 0.082, 0.108, 0, 0.014], [0.296, 0.048, 0.066, 0, 0.016], [0.306, 0.014, 0.02, 0, 0.016]], ho = skinOf(hood, 2.15), k = suit.part('head', (_x, y) => mix('chest', 'head', smooth(1.45, 1.56, y)), move(0, NECK_Y, 0));
  k.add(shell(ho, { at: 90, half: [112, 116, 122, 128, 136, 150, 170], y: [-0.07, 0.305], out: -0.004, thick: 0.012, bevel: 0.007, corner: 0.004, nx: 18, ny: 9, hollow: true, lift: (u, v) => 0.012 * Math.sin(v * 9 + u * u * 5) * (1 - Math.abs(v) * 0.6) * Math.abs(u) + 0.01 * (noise(u * 4 + 7, v * 4 + 3, 1) - 0.5) + 0.012 * Math.max(0, Math.abs(u) - 0.78) * 4 }), SURF.ripstop, COAT, {}, 65);
}
const outward2 = (g: THREE.BufferGeometry) => { // A ring round the neck: faces must point away from the middle of its own thickness
  const p = g.attributes.position, idx = g.index!.array as Uint16Array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let sum = 0;
  for (let i = 0; i < 48; i += 3) { a.fromBufferAttribute(p, idx[i]); b.fromBufferAttribute(p, idx[i + 1]).sub(a); c.fromBufferAttribute(p, idx[i + 2]).sub(a); const m = new THREE.Vector3(); for (let j = 0; j < 8; j++) m.add(new THREE.Vector3().fromBufferAttribute(p, j)); sum += b.cross(c).dot(a.sub(m.divideScalar(8))); }
  if (sum < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  return g;
};
const closed = (rows: V3[][], from: V3) => outward(grid(rows, { ring: true, caps: true }), from);

// ---- The officer: beret, headset, bare face, short jacket --------------------
function officer(suit: Suit) {
  const l = suit.look, W = l.white, D = l.dark, PAD = 0x1c2028, SKIN = 0x9a6a4c;
  fatigues(suit, 0x3a414c, l.cloth, [0.42, 0.57, 0.717, 0.787], [-0.386, -0.461]); hands(suit, 0x14151a, null, SURF.leather); boots(suit, 0x121316);
  carbine(suit.part('gun', 'gun'), l, { short: true }); knees(suit, 0x59626f, PAD); bracers(suit, W, PAD); holster(suit);
  belt(suit, 0x101216, [[-150, 0.055, 0.09, 0.034], [-168, 0.05, 0.09, 0.034], [120, 0.1, 0.075, 0.03]], 0x15181f, 0x20252e);
  const c = suit.part('torso', 'chest'), w = suit.part('torso', spineAt), plate = (s: Sculpt, o: Shape, col: RGB, surf: Surf = CERAMIC) => s.add(shell(torso, o), surf, col, {}, HARD);
  // Jacket: ribbed hem, stand collar, piping
  suit.part('torso', spineAt).add(cloth([[1.0, 0.17, 0.127, 0, 0.005], [1.02, 0.176, 0.132, 0, 0.004], [1.06, 0.172, 0.13, 0, 0.002], [1.12, 0.163, 0.12]], { seg: 24, rows: 5, square: 2.4, loose: 0.004, seed: 3 }), SURF.ripstop, l.cloth, {}, 60);
  const neck = skinOf([[1.44, 0.135, 0.108, 0, 0.006], [1.48, 0.098, 0.09, 0, 0.01], [1.53, 0.077, 0.082, 0, 0.01], [1.57, 0.079, 0.085, 0, 0.008]], 2.2);
  c.add(shell(neck, { at: 90, half: [150, 162], y: [1.465, 1.558], thick: 0.007, bevel: 0.004, corner: 0.02, nx: 14, ny: 2, hollow: true, top: (u) => -0.018 * u ** 4 }), SURF.ripstop, l.cloth, {}, HARD);
  // Slick white plate over it, badge and number
  plate(w, { at: -90, half: [44, 48, 46, 30], y: [1.13, 1.432], out: 0.005, thick: 0.01, nx: 6, ny: 3, corner: 0.02, top: (u) => -0.034 * (1 - u * u) }, D, SURF.ripstop); plate(w, { at: 90, half: [44, 48, 46, 34], y: [1.13, 1.44], out: 0.005, thick: 0.01, nx: 6, ny: 3, corner: 0.02 }, D, SURF.ripstop);
  plate(c, { at: -90, half: [24, 39, 41, 25], y: [1.17, 1.422], out: 0.014, thick: 0.014, bevel: 0.007, nx: 8, ny: 4, fine: true, corner: 0.024, top: (u) => -0.03 * (1 - u * u), lift: (u, v) => 0.01 * (1 - u * u) * (1 - v * v * 0.6) }, W); plate(c, { at: 90, half: [30, 40, 42, 28], y: [1.19, 1.42], out: 0.014, thick: 0.013, bevel: 0.006, nx: 6, ny: 3, corner: 0.024 }, W);
  plate(c, { at: -90, half: [23, 38], y: [1.2, 1.222], out: 0.0288, thick: 0.002, bevel: 0.001, corner: 0.001, nx: 12, ny: 1, lift: (u) => 0.0086 * (1 - u * u * 0.9) }, l.blue, SURF.satin); c.add(stencil('ORISON', 0.02, torso, -90, 1.352, (d) => 0.0292 + 0.01 * (1 - ((d + 90) / 40) ** 2)), SURF.satin, 0x262b33); c.add(stencil('ORISON', 0.034, torso, 90, 1.36, 0.0285), SURF.satin, 0x262b33);
  for (const e of [-1, 1]) {
    plate(w, { at: outer(e), half: 40, y: [1.15, 1.23], out: 0.004, thick: 0.007, nx: 5, ny: 1, corner: 0.006 }, D, SURF.webbing); within(w, on(torso, outer(e, -14), 1.19, 0.012), () => buckle(w, 0.04, 0.03));
    c.add(strap(torso, [[-90 + e * 24, 1.4], [-90 + e * 34, 1.446], [-90 + e * 64, 1.473], [-90 + e * 116, 1.473], [-90 + e * 146, 1.448], [-90 + e * 154, 1.4]], 0.046, { out: 0.006, thick: 0.008, n: 2 }), SURF.webbing, D);
  }
  radio(suit, -138, 1.32, l.eye, [-0.085, 1.56, 0.02]);
  both((n, e) => { // Shoulder boards, a small cap on each shoulder, white armband
    const s = suit.arm(n, 'pad'), r = skinOf([[-0.14, 0.066, 0.072], [-0.05, 0.07, 0.078], [0.02, 0.06, 0.069], [0.06, 0.03, 0.042]], 2.3); s.add(shell(r, { at: outer(e), half: [54, 76, 96], y: [-0.115, 0.05], out: 0.002, thick: 0.01, bevel: 0.006, corner: 0.03, nx: 7, ny: 3 }), CERAMIC, W, {}, HARD); s.add(shell(r, { at: outer(e), half: 20, y: [-0.06, -0.02], out: 0.011, thick: 0.004, bevel: 0.002, corner: 0.003, nx: 3, ny: 1 }), SURF.satin, l.blue, {}, HARD);
    if (e < 0) { const a = suit.arm(n, 'arm'); a.add(shell(arm, { at: outer(e), half: 176, y: [-0.21, -0.135], out: 0.004, thick: 0.004, bevel: 0.002, corner: 0.001, nx: 14, ny: 1 }), SURF.cloth, 0xb4bbc6, {}, HARD); a.add(stencil('07', 0.034, arm, outer(e), -0.172, 0.0092), SURF.satin, l.blue); }
  });

  const paint: Paint = (x, y, z, col) => complexion(x, y - NECK_Y, z, col, { beard: 0.5, lips: 0.6 }), squat = move(0, NECK_Y, 0).multiply(new THREE.Matrix4().makeScale(1.05, 0.95, 1)), f = suit.part('head', 'head', squat, paint), h = suit.part('head', 'head', squat);
  f.add(faceShape({ seg: 28, top: 0.225 }), SURF.skin, SKIN, {}, 80);
  suit.part('head', (_x, y) => mix('chest', 'head', smooth(1.45, 1.56, y)), squat, paint).add(tube([[-0.11, 0.07, 0.068, 0, 0.016], [-0.05, 0.062, 0.063, 0, 0.014], [0.0, 0.058, 0.06, 0, 0.012], [0.05, 0.056, 0.06, 0, 0.01], [0.08, 0.056, 0.058, 0, 0.012]], { seg: 14, smooth: 1 }), SURF.skin, SKIN, {}, 80);
  for (const e of [-1, 1]) {
    const x = e * 0.0315; h.ball(SURF.leather, 0x8d9194, x, 0.169, -0.0735, 0.0125, 0.0125, 0.0125, 10); h.ball(SURF.glass, 0x120b08, x, 0.169, -0.0838, 0.0052, 0.0056, 0.0028, 8);
    const lid = new THREE.Color(SKIN).multiplyScalar(0.72); h.add(new THREE.SphereGeometry(0.0142, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(0.13).translate(x, 0.169, -0.0735), SURF.skin, lid); h.add(new THREE.SphereGeometry(0.0142, 12, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).rotateX(-0.2).translate(x, 0.169, -0.0735), SURF.skin, lid);
    h.add(cord([[e * 0.0115, 0.1835, -0.0985], [e * 0.028, 0.1925, -0.0965], [e * 0.05, 0.1895, -0.083]], [0.0032, 0.0042, 0.0022], { seg: 6, smooth: 2, across: [0, 1, 0] }), SURF.cloth, 0x14100e, {}, 80);
    h.rod(SURF.polymer, 0x14161b, e * 0.083, 0.152, 0.014, 0.034, 0.022, { axis: 'x', seg: 16 }); h.rod(SURF.rubber, 0x0c0d10, e * 0.073, 0.152, 0.014, 0.036, 0.012, { axis: 'x', seg: 16 }); h.rod(CERAMIC, W, e * 0.096, 0.152, 0.014, 0.022, 0.007, { axis: 'x', seg: 14 });
  }
  h.add(tube([[0.08, 0.05, 0.04, 0, 0.048], [0.11, 0.073, 0.067, 0, 0.037], [0.15, 0.0825, 0.085, 0, 0.0255], [0.18, 0.0845, 0.0945, 0, 0.0155], [0.206, 0.083, 0.097, 0, 0.0115], [0.229, 0.082, 0.1, 0, 0.0105]], { seg: 16, folds: 0.02, smooth: 1 }), SURF.cloth, 0x120f0e, {}, 50); // Cropped hair
  h.add(cord([[-0.086, 0.13, 0.03], [-0.07, 0.115, 0.082], [0, 0.11, 0.106], [0.07, 0.115, 0.082], [0.086, 0.13, 0.03]], 0.0055, { seg: 6 }), SURF.polymer, 0x101216, {}, 80);
  h.add(cord([[-0.094, 0.14, 0], [-0.09, 0.108, -0.05], [-0.058, 0.082, -0.1], [-0.026, 0.078, -0.112]], 0.0032, { seg: 5, smooth: 3 }), SURF.polymer, 0x0c0d10, {}, 80); h.ball(SURF.rubber, 0x0a0b0d, -0.02, 0.078, -0.113, 0.0105, 0.0075, 0.0075, 7);
  // Red glass over the right eye on an arm from the headset
  h.add(cord([[0.095, 0.162, 0], [0.094, 0.178, -0.055], [0.076, 0.184, -0.098]], 0.0045, { seg: 5, smooth: 2 }), SURF.polymer, 0x101216, {}, 80); h.box(SURF.polymer, 0x15171c, 0.066, 0.178, -0.108, 0.022, 0.036, 0.018, { r: 0.004, ry: -0.35 });
  h.rod(SURF.polymer, 0x0d0e11, 0.034, 0.17, -0.11, 0.0225, 0.014, { axis: 'z', seg: 16 }); h.rod(SURF.glow, hdr(l.eye, 2.4), 0.034, 0.17, -0.1165, 0.0185, 0.002, { axis: 'z', seg: 16 }); h.add(new THREE.TorusGeometry(0.0205, 0.0028, 5, 18), SURF.alu, 0x59606c, { x: 0.034, y: 0.17, z: -0.117 }); h.ball(SURF.glow, hdr('#ff6a5a', 4), 0.034, 0.17, -0.1175, 0.006, 0.006, 0.003, 8);
  // Beret, pulled down to the right
  const top = new THREE.Matrix4().makeRotationZ(-0.055), b = suit.part('head', 'head', move(0.001, NECK_Y - 0.011, 0).multiply(top));
  b.add(cloth([[0.193, 0.0835, 0.1055, -0.002, 0.005], [0.218, 0.087, 0.111, -0.002, 0.006], [0.232, 0.097, 0.121, 0.006, 0.01], [0.252, 0.106, 0.125, 0.018, 0.014], [0.272, 0.094, 0.11, 0.026, 0.016], [0.284, 0.056, 0.067, 0.026, 0.016], [0.288, 0.01, 0.012, 0.024, 0.016]], { seg: 22, rows: 10, loose: 0.008, seed: 4, caps: true }), SURF.velvet, 0x17305e, {}, 65);
  b.add(cloth([[0.184, 0.0865, 0.108, -0.001, 0.006], [0.206, 0.0895, 0.112, -0.001, 0.007]], { seg: 20, rows: 1, loose: 0.0002 }), SURF.leather, 0x0e0f12, {}, 50);
  within(b, on(skinOf([[0.21, 0.09, 0.114, 0, 0.007], [0.26, 0.1, 0.122, 0, 0.012]], 2.2), -108, 0.232, 0.004), () => { b.rod(SURF.alu, 0xaab1bd, 0, 0, 0.002, 0.014, 0.005, { axis: 'z', seg: 12 }); b.add(new THREE.TorusGeometry(0.0085, 0.0018, 5, 14), SURF.satin, 0x15181e, { z: 0.005 }); });
}

// ---- The heavy: powered armour with an engine on its back --------------------
/** Where the big gun hangs in the shape the skin is made in, so that its feed can bend between back and gun. */
const HUNG = new THREE.Matrix4().compose(new THREE.Vector3(0.13, 1.09, -0.19), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
function rotary(s: Sculpt, l: Look) {
  const [, y, tip] = l.tip, steel = 0x2b2f36, black = 0x121419, end = -0.4;
  s.add(cut([[0.1, -0.02], [0.1, 0.09], [0.06, 0.125], [-0.3, 0.125], [-0.34, 0.1], [-0.34, -0.03], [-0.27, -0.055], [-0.06, -0.055], [-0.05, 0.0], [0.04, 0.0]], 0.092, { bevel: 0.01, round: 0.016 }), SURF.steel, steel);
  s.add(cut([[0.07, 0.03], [0.05, 0.1], [-0.28, 0.1], [-0.3, 0.03], [-0.25, -0.03], [-0.09, -0.03], [-0.06, 0.02]], 0.108, { bevel: 0.006, round: 0.014 }), CERAMIC, l.white);
  s.add(cut([[-0.02, 0.0], [0.024, 0.0], [0.044, -0.105], [0.006, -0.112]], 0.036, { bevel: 0.009, round: 0.008 }), SURF.polymer, 0x0e1014);
  // Six barrels in two clamps, motor behind
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.rod(SURF.steel, 0x3a3e46, Math.cos(a) * 0.029, y + Math.sin(a) * 0.029, (end + tip) / 2, 0.0105, end - tip, { axis: 'z', seg: 7 }); s.rod(SURF.rubber, 0x010101, Math.cos(a) * 0.029, y + Math.sin(a) * 0.029, tip - 0.001, 0.0065, 0.002, { axis: 'z', seg: 6 }); }
  for (const [z, r, d] of [[end + 0.01, 0.058, 0.05], [-0.53, 0.047, 0.022], [tip + 0.035, 0.048, 0.03]]) s.rod(SURF.steel, 0x1c1e23, 0, y, z, r, d, { axis: 'z', seg: 16 });
  s.rod(SURF.lens, hdr(l.eye, 1.3), 0, y, end - 0.016, 0.0595, 0.006, { axis: 'z', seg: 18 }); s.rod(SURF.alu, 0x565d69, 0, y, 0.115, 0.045, 0.05, { axis: 'z', seg: 16 });
  // Side grip for the left hand, carrying bar on top, drum
  const [hx, hy, hz] = l.hold; s.rod(SURF.polymer, 0x0e1014, hx, hy, hz, l.rod, 0.13, { seg: 9 }); for (const e of [-1, 1]) s.box(SURF.steel, steel, hx / 2 - 0.012, hy + e * 0.068, hz, 0.075, 0.016, 0.03, { r: 0.004 });
  for (const z of [-0.03, -0.24]) s.box(SURF.steel, black, 0, 0.145, z, 0.018, 0.05, 0.022, { r: 0.004 }); s.rod(SURF.polymer, black, 0, 0.172, -0.135, 0.013, 0.24, { axis: 'z', seg: 9 });
  s.rod(SURF.steel, 0x363b44, 0.075, 0.02, -0.17, 0.075, 0.07, { axis: 'x', seg: 20 }); s.rod(CERAMIC, l.white, 0.113, 0.02, -0.17, 0.056, 0.01, { axis: 'x', seg: 18 }); s.rod(SURF.steel, 0x7b828e, 0.12, 0.02, -0.17, 0.014, 0.008, { axis: 'x', seg: 6 });
}

function heavy(suit: Suit) {
  const l = suit.look, W = l.white, D = l.dark, GREY = 0x343a45, STEEL = 0x6d7581, AMBER = hdr(l.eye, 1.5), big = (r: Ring[], k: number) => r.map(([y, x, z, a, b]) => [y, x * k, z * k, a ?? 0, b ?? 0] as Ring);
  const L = big(LEG, 1.24), A = big(SLEEVE, 1.2), leg = skinOf(L, 2.4), arm = skinOf(A, 2.2), put = (s: Sculpt, sk: Skin, o: Shape, col: RGB, surf: Surf = CERAMIC) => s.add(shell(sk, o), surf, col, {}, HARD);
  rotary(suit.part('gun', 'gun', suit.bind.gun), l);
  both((n, e) => {
    // Legs: dark suit, then slabs with gaps between them, hinges at the hip and knee, a ram on the outside
    suit.part('leg' + n, legAt(n), move(e * l.hip, 0, 0)).add(cloth(L, { seg: 14, rows: 15, square: 2.4, seed: e, loose: 0.005, gathers: [{ y: 0.47, w: 0.07, amp: 0.014, step: 0.05 }] }), SURF.ripstop, l.cloth, {}, 70);
    boot(suit.part('leg' + n, `foot${n}`, move(e * l.hip, ANKLE_Y, 0)), e, 0x15161a, { wide: 1.38, laces: false, cap: 0x15161a });
    const f = suit.part('leg' + n, `foot${n}`, move(e * l.hip, 0, 0)); f.add(cut([[-0.225, 0.034], [-0.2, 0.085], [-0.09, 0.125], [-0.055, 0.1], [-0.06, 0.03]], 0.132, { bevel: 0.012, round: 0.014 }), CERAMIC, W); f.box(CERAMIC, GREY, 0, 0.07, 0.075, 0.11, 0.09, 0.05, { r: 0.014 });
    const t = suit.leg(n, 'thigh'), k = suit.leg(n, 'knee'), s = suit.leg(n, 'shin'), side = outer(e);
    put(t, leg, { at: -90 + e * 22, half: [44, 60, 66], y: [0.6, 0.885], out: 0.01, thick: 0.022, bevel: 0.009, corner: 0.028, nx: 6, ny: 3, fine: true, low: (u) => -0.02 * (1 - u * u) }, W);
    put(t, leg, { at: -90 + e * 22, half: [20, 30], y: [0.66, 0.85], out: 0.03, thick: 0.01, bevel: 0.005, corner: 0.014, nx: 3, ny: 2 }, GREY); put(t, leg, { at: 90 + e * 10, half: [44, 52], y: [0.62, 0.84], out: 0.008, thick: 0.014, bevel: 0.006, corner: 0.02, nx: 5, ny: 2 }, GREY);
    put(k, leg, { at: -90, half: [52, 68, 54], y: [0.4, 0.61], out: 0.014, thick: 0.026, bevel: 0.01, corner: 0.05, nx: 6, ny: 3, lift: (u, v) => 0.012 * (1 - u * u) * (1 - v * v) }, W); put(k, leg, { at: -90, half: [13, 18, 13], y: [0.45, 0.565], out: 0.05, thick: 0.009, bevel: 0.004, corner: 0.02, nx: 3, ny: 2 }, GREY);
    k.rod(SURF.steel, 0x2c3037, e * 0.092, KNEE_Y, 0.004, 0.056, 0.04, { axis: 'x', seg: 18 }); k.rod(SURF.alu, STEEL, e * 0.113, KNEE_Y, 0.004, 0.034, 0.012, { axis: 'x', seg: 14 }); k.rod(SURF.steel, 0x22252b, e * 0.12, KNEE_Y, 0.004, 0.012, 0.008, { axis: 'x', seg: 6 });
    put(s, leg, { at: -90, half: [80, 78, 70], y: [0.105, 0.425], out: 0.012, thick: 0.024, bevel: 0.009, corner: 0.03, nx: 8, ny: 3, fine: true, low: (u) => 0.02 * (1 - u * u), top: (u) => -0.035 * (1 - u * u), lift: (u, v) => 0.012 * Math.max(0, 1 - Math.abs(u) * 1.8) - 0.004 * v }, W);
    put(s, leg, { at: 90, half: [72, 78], y: [0.12, 0.4], out: 0.012, thick: 0.018, bevel: 0.008, corner: 0.03, nx: 6, ny: 2 }, GREY); for (const y of [0.2, 0.3]) put(s, leg, { at: -90 + e * 38, half: 9, y: [y, y + 0.05], out: 0.035, thick: 0.006, bevel: 0.003, corner: 0.003, nx: 2, ny: 1 }, GREY);
    // Rams: a cylinder on one part, a bright rod on the next
    const ram = (from: Sculpt, to: Sculpt, a: V3, b: V3, c: V3, r: number) => { from.add(cord([a, b], [r, r], { seg: 10, smooth: 1 }), SURF.steel, 0x3a3f49, {}, HARD); from.add(cord([b.map((v, i) => v + (a[i] - v) * 0.12) as V3, b], [r * 1.22, r * 1.22], { seg: 10, smooth: 1 }), SURF.steel, 0x1e2126, {}, HARD); to.add(cord([a.map((v, i) => v + (c[i] - v) * 0.5) as V3, c], [r * 0.52, r * 0.52], { seg: 8, smooth: 1 }), SURF.alu, 0xa9b0bb, {}, HARD); to.ball(SURF.steel, 0x24272d, c[0], c[1], c[2], r * 1.15, r * 1.15, r * 1.15, 8); };
    ram(t, t, [e * 0.122, 0.86, 0.05], [e * 0.126, 0.7, 0.045], [e * 0.112, 0.535, 0.035], 0.018); ram(s, s, [e * 0.05, 0.42, 0.105], [e * 0.055, 0.27, 0.118], [e * 0.04, 0.13, 0.085], 0.016);
    put(suit.part('torso', 'hips'), torso, { at: -90 + e * 52, half: [20, 24], y: [0.79, 0.985], out: 0.055, thick: 0.02, bevel: 0.008, corner: 0.024, nx: 4, ny: 2, hollow: true }, W);
    const h = suit.part('torso', 'hips'); h.rod(SURF.steel, 0x2c3037, e * 0.205, 0.93, 0.02, 0.066, 0.05, { axis: 'x', seg: 18 }); h.rod(SURF.alu, STEEL, e * 0.233, 0.93, 0.02, 0.042, 0.014, { axis: 'x', seg: 16 }); h.rod(SURF.steel, 0x1c1f24, e * 0.241, 0.93, 0.02, 0.015, 0.01, { axis: 'x', seg: 6 }); void side;

    // Arms
    suit.part('arm' + n, sleeveAt(suit, n), suit.bind[`arm${n}`]).add(cloth(A, { seg: 12, rows: 13, square: 2.2, seed: e + 4, loose: 0.004, gathers: [{ y: -0.29, w: 0.06, amp: 0.012, step: 0.045 }], caps: true }), SURF.ripstop, l.cloth, {}, 70);
    const big2 = suit.bind[`hand${n}`].clone().multiply(new THREE.Matrix4().makeScale(l.fist, l.fist, l.fist)); glove(suit.part('arm' + n, `hand${n}`, big2), e, { rod: (e > 0 ? 0.018 : l.rod) / l.fist, color: 0x15161a, guard: GREY, surf: SURF.leather, trigger: e > 0 });
    const fa = suit.arm(n, 'fore'), el = suit.arm(n, 'elbow'), ua = suit.arm(n, 'arm');
    put(fa, arm, { at: outer(e, 20), half: [82, 100], y: [-0.525, -0.335], out: 0.008, thick: 0.022, bevel: 0.009, corner: 0.026, nx: 7, ny: 2 }, W); put(fa, arm, { at: outer(e, 20) + 180, half: [62, 66], y: [-0.51, -0.35], out: 0.006, thick: 0.014, bevel: 0.006, corner: 0.02, nx: 5, ny: 1 }, GREY); put(fa, arm, { at: outer(e, 20), half: [22, 34], y: [-0.495, -0.365], out: 0.029, thick: 0.01, bevel: 0.005, corner: 0.012, nx: 3, ny: 1 }, GREY);
    el.rod(SURF.steel, 0x2c3037, e * 0.062, -UPPER, 0.0, 0.046, 0.034, { axis: 'x', seg: 16 }); el.rod(SURF.alu, STEEL, e * 0.081, -UPPER, 0.0, 0.028, 0.01, { axis: 'x', seg: 12 }); put(el, arm, { at: 90, half: [36, 52, 36], y: [-0.36, -0.21], out: 0.01, thick: 0.02, bevel: 0.008, corner: 0.04, nx: 4, ny: 2 }, W);
    ram(ua, ua, [e * 0.03, -0.06, 0.08], [e * 0.03, -0.16, 0.084], [e * 0.028, -0.25, 0.07], 0.013);
    // Shoulders like roof tiles
    const p = suit.arm(n, 'pad'), P = skinOf([[-0.24, 0.098, 0.106], [-0.14, 0.108, 0.122], [-0.03, 0.108, 0.13], [0.05, 0.088, 0.112], [0.105, 0.05, 0.07], [0.12, 0.03, 0.045]], 2.7), at = outer(e);
    put(p, P, { at, half: [58, 74], y: [-0.232, -0.12], thick: 0.014, bevel: 0.006, corner: 0.024, nx: 6, ny: 1, hollow: true }, GREY); put(p, P, { at, half: [74, 88], y: [-0.17, -0.055], out: 0.012, thick: 0.017, bevel: 0.008, corner: 0.02, nx: 6, ny: 1, hollow: true }, W);
    put(p, P, { at, half: [88, 106, 126], y: [-0.095, 0.112], out: 0.026, thick: 0.02, bevel: 0.01, corner: 0.026, nx: 8, ny: 4, fine: true, low: (u) => 0.016 * u * u }, W); put(p, P, { at, half: [66, 60], y: [-0.075, -0.045], out: 0.0445, thick: 0.004, bevel: 0.002, corner: 0.002, nx: 7, ny: 1 }, e < 0 ? l.blue : 0x9aa2ae, SURF.satin);
    if (e > 0) p.add(stencil('01', 0.055, P, at, 0.012, 0.0472), SURF.satin, 0x9aa2ae); else p.add(stencil('ORISON', 0.028, P, at, 0.002, 0.0472), SURF.satin, 0x9aa2ae);
  });

  // Trunk: bellows at the waist, one big shell for the ribs, slabs over it
  const w = suit.part('torso', spineAt), c = suit.part('torso', 'chest'), hp = suit.part('torso', 'hips');
  w.add(tube(Array.from({ length: 15 }, (_, i) => { const y = 0.95 + i * 0.0165, k = i % 2 ? 1.0 : 0.92; return [y, (0.178 + i * 0.0018) * k, (0.132 + i * 0.0012) * k, 0, 0.006] as Ring; }), { seg: 18, square: 2.5, smooth: 1 }), SURF.tyre, 0x15171b, {}, 60);
  hp.add(cloth([[0.8, 0.12, 0.105, 0, 0.006], [0.86, 0.182, 0.138, 0, 0.01], [0.94, 0.192, 0.142, 0, 0.008], [1.0, 0.18, 0.13, 0, 0.006]], { seg: 18, rows: 5, square: 2.5, loose: 0.003, caps: true }), SURF.ripstop, l.cloth, {}, 65);
  put(hp, torso, { at: -90, half: [10, 26, 32], y: [0.8, 0.99], out: 0.028, thick: 0.02, bevel: 0.008, corner: 0.02, nx: 5, ny: 2, low: (u) => -0.02 * (1 - u * u) }, GREY); put(hp, torso, { at: 90, half: [30, 40], y: [0.82, 0.985], out: 0.03, thick: 0.018, bevel: 0.008, corner: 0.024, nx: 5, ny: 2 }, GREY);
  const R: Ring[] = [[1.11, 0.19, 0.145, 0, 0.004], [1.17, 0.228, 0.172, 0, 0.002], [1.27, 0.268, 0.198], [1.38, 0.272, 0.198, 0, 0.004], [1.45, 0.235, 0.178, 0, 0.01], [1.5, 0.18, 0.155, 0, 0.016], [1.53, 0.12, 0.12, 0, 0.016]], ribs = skinOf(R, 3);
  c.add(tube(R, { seg: 22, square: 3, smooth: 2 }), SURF.satin, 0x20242b, {}, 50);
  for (const e of [-1, 1]) {
    put(c, ribs, { at: -90 + e * 30, half: [17, 27, 26], y: [1.255, 1.47], out: 0.004, thick: 0.034, bevel: 0.012, corner: 0.03, nx: 6, ny: 3, fine: true, low: (u) => 0.02 * e * u, lift: (_u, v) => 0.008 * (1 - v * v) }, W); put(c, ribs, { at: -90 + e * 34, half: [9, 12], y: [1.33, 1.42], out: 0.042, thick: 0.007, bevel: 0.004, corner: 0.01, nx: 3, ny: 1 }, GREY);
    put(c, ribs, { at: outer(e), half: [26, 34], y: [1.16, 1.33], out: 0.004, thick: 0.02, bevel: 0.008, corner: 0.02, nx: 5, ny: 2 }, GREY); for (let i = 0; i < 3; i++) put(c, ribs, { at: outer(e), half: 17, y: [1.19 + i * 0.04, 1.208 + i * 0.04], out: 0.022, thick: 0.005, bevel: 0.002, corner: 0.002, nx: 3, ny: 1 }, 0x07080a, SURF.rubber);
    // Air hoses from the mask over the chest
    suit.part('torso', (_x, y) => mix('chest', 'head', smooth(1.49, 1.56, y))).add(cord([[e * 0.058, 1.545, -0.125], [e * 0.088, 1.5, -0.185], [e * 0.125, 1.45, -0.215], [e * 0.19, 1.43, -0.17], [e * 0.225, 1.44, -0.05]], 0.0175, { seg: 8, smooth: 3 }), SURF.tyre, 0x101115, {}, 80);
  }
  for (const [y, half, out] of [[1.165, 34, 0.012], [1.095, 34, 0.034], [1.03, 32, 0.034]]) put(w, y > 1.15 ? ribs : torso, { at: -90, half: [half - 4, half], y: [y - 0.03, y + 0.062], out, thick: 0.018, bevel: 0.008, corner: 0.014, nx: 6, ny: 1 }, y > 1.08 && y < 1.1 ? GREY : W);
  put(c, ribs, { at: -90, half: [5.5, 7.5], y: [1.27, 1.44], out: 0.006, thick: 0.012, bevel: 0.005, corner: 0.006, nx: 2, ny: 2 }, 0x101217, SURF.steel); for (let i = 0; i < 3; i++) put(c, ribs, { at: -90, half: 4, y: [1.3 + i * 0.04, 1.31 + i * 0.04], out: 0.018, thick: 0.003, bevel: 0.0015, corner: 0.001, nx: 1, ny: 1 }, AMBER as unknown as RGB, SURF.lens);
  const neck = skinOf([[1.45, 0.2, 0.17, 0, 0.012], [1.53, 0.168, 0.165, 0, 0.01], [1.62, 0.16, 0.165, 0, 0.008]], 2.5); put(c, neck, { at: 90, half: [128, 140], y: [1.455, 1.625], thick: 0.026, bevel: 0.01, corner: 0.03, nx: 14, ny: 2, fine: true, hollow: true, top: (u) => -0.045 * Math.abs(u) ** 3 }, W); for (const e of [-1, 0, 1]) put(c, neck, { at: 90 + e * 52, half: 14, y: [1.5, 1.585], out: 0.026, thick: 0.009, bevel: 0.004, corner: 0.012, nx: 3, ny: 1 }, GREY);

  // Generator: block, two cells, a fan, two chimneys, pipes
  within(c, move(0, 1.3, 0.2), () => {
    c.box(SURF.steel, 0x2a2e36, 0, -0.01, 0.075, 0.36, 0.36, 0.13, { r: 0.03 }); c.add(cut([[-0.13, 0.13], [-0.09, 0.17], [0.09, 0.17], [0.13, 0.13], [0.13, -0.03], [0.09, -0.08], [-0.09, -0.08], [-0.13, -0.03]], 0.05, { bevel: 0.01, round: 0.012, front: true }), CERAMIC, W, { z: 0.15 });
    c.rod(SURF.steel, 0x1a1d22, 0, 0.045, 0.175, 0.085, 0.03, { axis: 'z', seg: 22 }); c.rod(SURF.rubber, 0x050608, 0, 0.045, 0.191, 0.072, 0.003, { axis: 'z', seg: 20 }); c.rod(SURF.lens, AMBER, 0, 0.045, 0.1935, 0.03, 0.003, { axis: 'z', seg: 14 }); for (let i = 0; i < 6; i++) c.add(new THREE.BoxGeometry(0.146, 0.008, 0.006), SURF.steel, 0x4a505b, { y: 0.045, z: 0.196, rz: (i * Math.PI) / 6 }); c.add(new THREE.TorusGeometry(0.079, 0.007, 6, 24), SURF.alu, STEEL, { y: 0.045, z: 0.193 });
    for (const e of [-1, 1]) {
      c.rod(SURF.alu, 0x5b626e, e * 0.185, -0.03, 0.1, 0.066, 0.3, { seg: 16 }); for (let i = 0; i < 4; i++) c.rod(SURF.steel, 0x23262c, e * 0.185, -0.14 + i * 0.074, 0.1, 0.0715, 0.018, { seg: 16 }); c.rod(SURF.steel, 0x23262c, e * 0.185, 0.135, 0.1, 0.066, 0.04, { seg: 16, top: 0.044 }); c.rod(SURF.lens, AMBER, e * 0.185, -0.03 + 0.045, 0.1, 0.0675, 0.012, { seg: 16 });
      c.rod(SURF.steel, 0x4b4440, e * 0.1, 0.225, 0.09, 0.027, 0.13, { seg: 12 }); c.rod(SURF.steel, 0x6b5a4c, e * 0.1, 0.285, 0.09, 0.031, 0.03, { seg: 12 }); c.rod(SURF.rubber, 0x040405, e * 0.1, 0.301, 0.09, 0.023, 0.003, { seg: 10 });
      c.add(cord([[e * 0.185, -0.185, 0.1], [e * 0.2, -0.25, 0.06], [e * 0.2, -0.27, -0.06], [e * 0.17, -0.22, -0.14]], 0.02, { seg: 8, smooth: 3 }), SURF.tyre, 0x101115, {}, 80); c.box(SURF.steel, 0x7b828e, e * 0.055, -0.13, 0.142, 0.06, 0.05, 0.012, { r: 0.004 });
    }
    c.add(stencil('ORISON', 0.03, null), SURF.satin, 0x9aa2ae, { y: -0.055, z: 0.1765 });
  });
  // Feed: a jointed chute from the generator to the drum
  const chute: V3[] = [[0.24, 1.13, 0.27], [0.36, 1.08, 0.2], [0.4, 1.04, 0.05], [0.36, 1.05, -0.12], [0.24, 1.1, -0.3]], curve = new THREE.CatmullRomCurve3(chute.map((p) => new THREE.Vector3(...p))), feed = suit.part('gun', (_x, _y, z) => mix('gun', 'chest', smooth(-0.26, 0.2, z)));
  for (let i = 0; i <= 15; i++) { const p = curve.getPoint(i / 15), q = curve.getTangent(i / 15); feed.add(bevelBox(0.05, 0.03, 0.026, 0.004).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), q)), i % 2 ? SURF.alu : SURF.steel, i % 2 ? 0x59606c : 0x2a2e35, { x: p.x, y: p.y, z: p.z }); }

  // Head: a small dome sunk behind the collar, a thick face plate with one slot
  const H: Ring[] = [[-0.01, 0.085, 0.094, 0, 0.008], [0.06, 0.1, 0.116], [0.13, 0.105, 0.124], [0.2, 0.103, 0.123, 0, 0.003], [0.25, 0.088, 0.108, 0, 0.008], [0.284, 0.058, 0.074, 0, 0.012], [0.298, 0.012, 0.016, 0, 0.012]], h = inHead(suit), hs = skinOf(H, 2.7);
  h.add(tube(H, { seg: 22, square: 2.7 }), SURF.satin, 0x24282f, {}, 60);
  put(h, hs, { at: -90, half: [50, 64, 62], y: [0.012, 0.145], out: 0.004, thick: 0.017, bevel: 0.008, corner: 0.022, nx: 8, ny: 2, fine: true, lift: (u, v) => 0.014 * (1 - Math.abs(u)) * (1 - v * 0.6) }, W); put(h, hs, { at: -90, half: [62, 56, 34], y: [0.184, 0.287], out: 0.004, thick: 0.018, bevel: 0.008, corner: 0.02, nx: 8, ny: 2, fine: true, low: (u) => -0.006 * (1 - u * u) }, W);
  put(h, hs, { at: -90, half: 64, y: [0.135, 0.195], out: 0.001, thick: 0.004, bevel: 0.002, corner: 0.004, nx: 10, ny: 1 }, 0x050608, SURF.glass); put(h, hs, { at: -90, half: 48, y: [0.157, 0.1735], out: 0.0055, thick: 0.002, bevel: 0.001, corner: 0.001, nx: 12, ny: 1, sink: 0.001 }, hdr(l.eye, 2.6) as unknown as RGB, SURF.glow);
  put(h, hs, { at: 90, half: [70, 84, 60], y: [0.05, 0.27], out: 0.003, thick: 0.013, bevel: 0.006, corner: 0.03, nx: 8, ny: 2 }, GREY); h.add(cord([[0, 0.262, -0.112], [0, 0.299, -0.07], [0, 0.314, 0.008], [0, 0.297, 0.08], [0, 0.25, 0.122]], [0.011, 0.012, 0.012, 0.011, 0.008], { seg: 7, smooth: 2 }), CERAMIC, W, {}, HARD);
  for (const e of [-1, 1]) { h.rod(SURF.steel, 0x1a1d22, e * 0.116, 0.15, 0.012, 0.038, 0.034, { axis: 'x', seg: 16 }); h.rod(SURF.alu, STEEL, e * 0.135, 0.15, 0.012, 0.022, 0.008, { axis: 'x', seg: 12 }); h.rod(SURF.steel, 0x1a1d22, e * 0.055, 0.045, -0.138, 0.024, 0.04, { axis: 'z', seg: 12 }); h.rod(SURF.alu, STEEL, e * 0.055, 0.045, -0.16, 0.017, 0.006, { axis: 'z', seg: 12 }); for (let i = 0; i < 2; i++) put(h, hs, { at: -90 + e * (30 + i * 12), half: 4, y: [0.05, 0.1], out: 0.0215, thick: 0.004, bevel: 0.002, corner: 0.003, nx: 1, ny: 1 }, 0x07080a, SURF.rubber); }
  void D;
}

// ---- The courier: the player, seen from outside ------------------------------
function courier(suit: Suit) {
  const l = suit.look, COAT = l.cloth, D = l.dark, BAND = 0xe8a92a, PAD = 0x353c48, lamp = hdr(l.eye, 2.2) as unknown as RGB;
  fatigues(suit, 0x2b303a, COAT); hands(suit, 0x94765a, PAD); boots(suit, 0x2b2622, { cap: 0x1c1a19, trim: 0x23201e }); knees(suit, PAD, 0x1c2028);
  belt(suit, 0x14161b, [[-146, 0.06, 0.1, 0.036], [8, 0.075, 0.12, 0.045]], D, 0x2b303a);
  both((n, e) => { // The amber bands of the trade: on both forearms, and one wide band on the left arm
    suit.arm(n, 'fore').add(shell(arm, { at: outer(e), half: 176, y: [-0.445, -0.405], out: 0.003, thick: 0.004, bevel: 0.002, corner: 0.001, nx: 14, ny: 1 }), SURF.webbing, BAND, {}, HARD);
    if (e < 0) suit.arm(n, 'arm').add(shell(arm, { at: outer(e), half: 176, y: [-0.205, -0.145], out: 0.005, thick: 0.004, bevel: 0.002, corner: 0.001, nx: 14, ny: 1 }), SURF.webbing, BAND, {}, HARD);
    suit.leg(n, 'shin').add(shell(leg, { at: 90, half: 60, y: [0.29, 0.315], out: 0.006, thick: 0.003, bevel: 0.001, corner: 0.001, nx: 6, ny: 1 }), SURF.webbing, BAND, {}, HARD);
  });
  const w = suit.part('torso', spineAt), c = suit.part('torso', 'chest');
  // Jacket: loose hem, zip, chest pocket, and yoke of tougher cloth over the shoulders
  w.add(cloth([[0.93, 0.176, 0.134, 0, 0.006], [0.96, 0.181, 0.137, 0, 0.005], [1.02, 0.173, 0.13, 0, 0.003], [1.1, 0.163, 0.12]], { seg: 24, rows: 6, square: 2.4, loose: 0.006, seed: 5, gathers: [{ y: 1.0, w: 0.04, amp: 0.01, step: 0.03 }] }), SURF.ripstop, COAT, {}, 60);
  w.add(strap(torso, [[-90, 0.96], [-90, 1.1], [-90, 1.25], [-90, 1.42]], 0.012, { out: 0.012, thick: 0.003, n: 3 }), SURF.polymer, 0x14161b);
  w.add(shell(torso, { at: -56, half: 15, y: [1.29, 1.37], out: 0.004, thick: 0.007, bevel: 0.003, corner: 0.01, nx: 3, ny: 2 }), SURF.ripstop, 0x43546f, {}, HARD);
  // Strap of the case across the chest, with a light on it, so the body is found whichever way it lies
  w.add(strap(torso, [[-168, 1.12], [-140, 1.17], [-112, 1.25], [-84, 1.33], [-58, 1.41], [-30, 1.465], [40, 1.47], [66, 1.42]], 0.046, { out: 0.011, thick: 0.006, n: 3 }), SURF.webbing, 0x1b1e25);
  w.add(strap(torso, [[-140, 1.17], [-112, 1.25], [-84, 1.33], [-58, 1.41]], 0.008, { out: 0.0175, thick: 0.001, n: 3 }), SURF.satin, BAND);
  within(c, on(torso, -98, 1.293, 0.018), () => { c.box(SURF.polymer, 0x101216, 0, 0, 0.004, 0.05, 0.036, 0.014, { r: 0.004 }); c.box(SURF.glow, lamp, 0, 0, 0.0115, 0.03, 0.008, 0.002, { r: 0.0008 }); });
  // The case with the stolen data
  within(c, on(torso, 90, 1.25, 0.014), () => {
    c.box(SURF.polymer, 0x23272f, 0, 0, 0.045, 0.27, 0.33, 0.085, { r: 0.022 }); c.box(SURF.alu, 0x7e8896, 0, 0, 0.045, 0.276, 0.02, 0.09, { r: 0.004 }); c.box(SURF.polymer, 0x343a46, 0, 0.085, 0.087, 0.2, 0.1, 0.012, { r: 0.005 }); c.box(SURF.polymer, 0x343a46, 0, -0.085, 0.087, 0.2, 0.1, 0.012, { r: 0.005 });
    c.box(SURF.glow, lamp, 0, 0.128, 0.0945, 0.15, 0.007, 0.002, { r: 0.0008 }); c.box(SURF.webbing, BAND, 0, -0.128, 0.0935, 0.2, 0.016, 0.003, { r: 0.001 });
    for (const x of [-1, 1]) { c.box(SURF.alu, 0x9aa3b0, x * 0.085, 0, 0.094, 0.03, 0.046, 0.012, { r: 0.003 }); c.box(SURF.rubber, 0x0c0d10, x * 0.13, 0.15, 0.045, 0.03, 0.05, 0.095, { r: 0.008 }); c.box(SURF.rubber, 0x0c0d10, x * 0.13, -0.15, 0.045, 0.03, 0.05, 0.095, { r: 0.008 }); }
    c.add(stencil('N-01', 0.026, null, 0, 0, 0).translate(0, 0.082, 0.0945), SURF.satin, 0xaab2bf);
  });
  // Head: mask up to the eyes, dark goggles, hood
  const h = inHead(suit), H: Ring[] = [[0.02, 0.066, 0.074, 0, 0.004], [0.08, 0.075, 0.091], [0.15, 0.08, 0.101, 0, 0.0], [0.21, 0.08, 0.103, 0, 0.004], [0.26, 0.07, 0.09, 0, 0.01], [0.285, 0.046, 0.06, 0, 0.013], [0.293, 0.01, 0.012, 0, 0.013]], hs = skinOf(H, 2.3);
  h.add(tube(H, { seg: 20, square: 2.3 }), SURF.cloth, 0x191c22, {}, 60); h.add(shell(hs, { at: -90, half: [40, 58, 60], y: [0.03, 0.142], out: 0.001, thick: 0.009, bevel: 0.005, corner: 0.02, nx: 8, ny: 3, lift: (u, v) => 0.012 * (1 - u * u) * (1 - v * v) }), SURF.ripstop, 0x2a2f39, {}, HARD);
  h.add(shell(hs, { at: -90, half: [58, 64, 58], y: [0.138, 0.208], out: 0.002, thick: 0.014, bevel: 0.005, corner: 0.022, nx: 10, ny: 2 }), SURF.rubber, 0x14161b, {}, HARD); h.add(shell(hs, { at: -90, half: [50, 56, 50], y: [0.147, 0.199], out: 0.013, thick: 0.005, bevel: 0.003, corner: 0.018, nx: 10, ny: 2 }), SURF.glass, 0x0a1418, {}, HARD);
  suit.part('head', (_x, y) => mix('chest', 'head', smooth(1.45, 1.56, y)), move(0, NECK_Y, 0)).add(cloth([[-0.07, 0.088, 0.086, 0, 0.012], [-0.03, 0.078, 0.078, 0, 0.01], [0.02, 0.072, 0.08, 0, 0.004], [0.06, 0.073, 0.086, 0, 0.002]], { seg: 16, rows: 6, loose: 0.005, seed: 2, gathers: [{ y: 0, w: 0.05, amp: 0.012, step: 0.03 }] }), SURF.cloth, 0x2a2f39, {}, 60);
  const hood: Ring[] = [[-0.075, 0.15, 0.13, 0, 0.03], [-0.02, 0.118, 0.122, 0, 0.022], [0.06, 0.104, 0.126, 0, 0.016], [0.14, 0.104, 0.132, 0, 0.012], [0.21, 0.101, 0.13, 0, 0.012], [0.265, 0.082, 0.108, 0, 0.014], [0.296, 0.048, 0.066, 0, 0.016], [0.306, 0.014, 0.02, 0, 0.016]], ho = skinOf(hood, 2.15), k = suit.part('head', (_x, y) => mix('chest', 'head', smooth(1.45, 1.56, y)), move(0, NECK_Y, 0));
  k.add(shell(ho, { at: 90, half: [112, 116, 122, 128, 136, 150, 170], y: [-0.07, 0.305], out: -0.004, thick: 0.012, bevel: 0.007, corner: 0.004, nx: 18, ny: 9, hollow: true, lift: (u, v) => 0.012 * Math.sin(v * 9 + u * u * 5) * (1 - Math.abs(v) * 0.6) * Math.abs(u) + 0.01 * (noise(u * 4 + 7, v * 4 + 3, 1) - 0.5) + 0.012 * Math.max(0, Math.abs(u) - 0.78) * 4 }), SURF.ripstop, COAT, {}, 65);
}

const MAKE: Record<Look['id'], (s: Suit) => void> = { breacher, marksman, officer, heavy, courier, runner };

// ---- One person -------------------------------------------------------------
/** How somebody holds themselves. Metres and radians, on a person of 1.8 m who faces -z. */
export interface Pose {
  /** Middle of the hips, and how the parts of the body are turned against the way the person faces. Pitch below 0 leans forward. */
  hips: V3; hipYaw: number; hipPitch: number; hipRoll: number;
  chestYaw: number; chestPitch: number; chestRoll: number;
  headYaw: number; headPitch: number; headRoll: number;
  /** The right hand on the gun, measured from the middle of the chest, and where the gun points. */
  gun: V3; gunYaw: number; gunPitch: number; gunRoll: number;
  /** Where the feet want to be: right, back, turned. */
  left: V3; right: V3;
  /** For somebody whose left hand is not on a gun: where it is, measured from the middle of the chest, and how it is turned (yaw, pitch, roll). */
  off?: V3; offTurn?: V3;
}
/** At ease: gun across the body, weight on one leg. */
export const EASE: Pose = { hips: [0.012, 0.912, 0.012], hipYaw: 0.1, hipPitch: 0, hipRoll: 0.02, chestYaw: -0.06, chestPitch: -0.03, chestRoll: 0, headYaw: 0, headPitch: -0.02, headRoll: 0, gun: [0.085, 0.0, -0.245], gunYaw: 0.62, gunPitch: -0.66, gunRoll: 0.2, left: [-0.12, -0.05, 0.2], right: [0.13, 0.05, -0.32] };
/** Ready to fire: stock in the shoulder, cheek on it, left foot in front. */
export const AIM: Pose = { hips: [0.0, 0.885, 0.05], hipYaw: -0.32, hipPitch: -0.06, hipRoll: 0, chestYaw: -0.2, chestPitch: -0.2, chestRoll: 0.02, headYaw: 0.02, headPitch: -0.15, headRoll: -0.16, gun: [0.052, 0.3, -0.258], gunYaw: 0, gunPitch: 0, gunRoll: 0, left: [-0.13, -0.17, 0.05], right: [0.14, 0.2, -0.6] };

/** The heavy walks with its gun at the hip. */
export const HEFT: Pose = { hips: [0, 0.895, 0.03], hipYaw: -0.2, hipPitch: -0.03, hipRoll: 0, chestYaw: -0.3, chestPitch: -0.1, chestRoll: 0, headYaw: 0, headPitch: -0.05, headRoll: 0, gun: [0.17, -0.1, -0.2], gunYaw: 0, gunPitch: 0, gunRoll: 0, left: [-0.21, -0.1, 0.18], right: [0.22, 0.14, -0.5] };

const at = (p: V3) => new THREE.Vector3(...p), euler = new THREE.Euler(0, 0, 0, 'YXZ');
const turned = (yaw: number, pitch: number, roll: number) => new THREE.Quaternion().setFromEuler(euler.set(pitch, yaw, roll, 'YXZ'));
const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), basis = new THREE.Matrix4();
/** Points the -y axis of a bone from one joint to the next, its +z axis as near to `back` as it can be. */
function aim(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, back: THREE.Vector3) {
  by.subVectors(from, to).normalize(); bz.copy(back).addScaledVector(by, -back.dot(by)).normalize(); bx.crossVectors(by, bz);
  o.position.copy(from); o.quaternion.setFromRotationMatrix(basis.makeBasis(bx, by, bz));
}
/** The joint of a limb of two parts whose end has to reach `to`. The end comes nearer when it is too far. */
function bend(from: THREE.Vector3, to: THREE.Vector3, pole: THREE.Vector3, la: number, lb: number): THREE.Vector3 {
  const dir = to.clone().sub(from), d = clamp(dir.length(), Math.abs(la - lb) + 0.02, la + lb - 0.0015); dir.normalize(); to.copy(from).addScaledVector(dir, d);
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize(), k = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1);
  return from.clone().addScaledVector(dir, la * k).addScaledVector(side, la * Math.sqrt(1 - k * k));
}

/** The skin of a look, built once and shared by everybody who wears it. */
const skins = new Map<Look, { geo: THREE.BufferGeometry; /** For somebody far away: the way a phone builds them. */ far: THREE.BufferGeometry; inverses: THREE.Matrix4[]; points: SkinPoints }>();
/** Metres from the camera at which the other version comes, and at which the fine one is back. */
const AWAY = [17, 15];
function skinOfLook(l: Look) {
  let k = skins.get(l);
  if (!k) {
    const suit = new Suit(l), make = (s: Suit) => { MAKE[l.id](s); return s.finish(); }, geo = make(suit); let far = geo;
    if (!DETAIL.lite) { DETAIL.lite = true; try { far = make(new Suit(l)); } finally { DETAIL.lite = false; } }
    k = { geo, far, inverses: NAMES.map((n) => suit.bind[n].clone().invert()), points: skinPoints(geo) }; skins.set(l, k); FIRST.value = NAMES.length * 4;
  }
  return k;
}

export class Body {
  readonly root = new THREE.Group();
  readonly bones: Record<BoneName, THREE.Bone>;
  readonly wounds = new Wounds();
  /** Everything of this body lies in here, counted from where it stands. The camera draws nobody whose ball it does not see. */
  readonly round = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.1);
  private skeleton: THREE.Skeleton;
  private mesh: THREE.SkinnedMesh;

  constructor(m: Materials, readonly look: Look) {
    const { geo, inverses } = skinOfLook(look), list = NAMES.map((n) => { const b = new THREE.Bone(); b.name = n; return b; }), mesh = new THREE.SkinnedMesh(geo, m.foe ?? m.model);
    this.bones = Object.fromEntries(NAMES.map((n, i) => [n, list[i]])) as Record<BoneName, THREE.Bone>;
    this.skeleton = new MarkedSkeleton(list, inverses, this.wounds); mesh.boundingSphere = this.round; mesh.matrixAutoUpdate = false;
    this.root.add(mesh, ...list); mesh.bind(this.skeleton, new THREE.Matrix4()); this.mesh = mesh;
  }

  /** A shot along a line leaves its mark. Gives the place it landed on and the roughness that names the surface there. */
  struck(from: THREE.Vector3, d: THREE.Vector3, size: number, tint: THREE.ColorRepresentation): { at: THREE.Vector3; rough: number } | null {
    this.root.updateWorldMatrix(true, true); const { points, inverses } = skinOfLook(this.look), hit = meet(points, NAMES.map((n, i) => this.bones[n].matrixWorld.clone().multiply(inverses[i])), from, d);
    if (hit) this.wounds.add(hit.rest, size, tint); return hit;
  }

  /** Picks the version that suits the distance from the camera, which is not always where the player stands. */
  seenFrom(eye: THREE.Vector3) { const { geo, far } = skinOfLook(this.look), away = this.root.position.distanceTo(eye); if (away > AWAY[0] * reachNow()) this.mesh.geometry = far; else if (away < AWAY[1] * reachNow()) this.mesh.geometry = geo; }

  /** Feet are given as ankles in the space of the body: place, turn, and how far the toes point up. */
  pose(p: Pose, feet: { at: THREE.Vector3; yaw: number; pitch: number }[] = [p.left, p.right].map(([x, z, yaw]) => ({ at: new THREE.Vector3(x, ANKLE_Y, z), yaw, pitch: 0 }))) {
    const b = this.bones, l = this.look, hipQ = turned(p.hipYaw, p.hipPitch, p.hipRoll), chestQ = turned(p.chestYaw, p.chestPitch, p.chestRoll), headQ = turned(p.headYaw, p.headPitch, p.headRoll);
    b.hips.position.set(...p.hips); b.hips.quaternion.copy(hipQ);
    b.spine.position.copy(at([0, 0.115, 0]).applyQuaternion(hipQ).add(b.hips.position)); b.spine.quaternion.slerpQuaternions(hipQ, chestQ, 0.5);
    b.chest.position.copy(at([0, 0.15, 0]).applyQuaternion(b.spine.quaternion).add(b.spine.position)); b.chest.quaternion.copy(chestQ);
    const inChest = (v: V3) => at(v).applyQuaternion(chestQ).add(b.chest.position);
    b.neck.position.copy(inChest([0, NECK_Y - 0.01 - 1.2, 0.012])); b.neck.quaternion.slerpQuaternions(chestQ, headQ, 0.5);
    b.head.position.copy(at([0, 0.065, -0.008]).applyQuaternion(b.neck.quaternion).add(b.neck.position)); b.head.quaternion.copy(headQ);
    b.aerial.position.copy(inChest([-0.09, 0.24, 0.17])); b.aerial.quaternion.copy(chestQ);
    b.gun.position.copy(inChest(p.gun)); b.gun.quaternion.copy(turned(p.gunYaw, p.gunPitch, p.gunRoll));

    for (const [n, e] of SIDES) {
      // Arms reach for their grip on the gun
      const wrist = b[`hand${n}`], free = e < 0 && p.off, q = wrist.quaternion.copy(free ? turned(...p.offTurn ?? [0, 0, 0] as V3) : b.gun.quaternion).multiply(turned(0, 0, 0)).multiply(GRIP).multiply(turned(0, e > 0 ? 0.22 : 0.12, 0)), rod = rodAt(e, (e > 0 ? (l.fist > 1 ? 0.018 : 0.0165) : l.rod) / l.fist), grip = free ? inChest(p.off!) : at(e > 0 ? [0, 0, 0] : l.hold).applyQuaternion(b.gun.quaternion).add(b.gun.position);
      const hand = grip.sub(at(rod).multiplyScalar(l.fist).applyQuaternion(q)), sh = inChest([e * l.shoulder, SHOULDER_Y - 1.2, 0.004]), far = hand.distanceTo(sh) - 0.44; if (far > 0) sh.addScaledVector(hand.clone().sub(sh).normalize(), Math.min(0.035, far * 0.5));
      const pole = at([e * (e > 0 ? 0.75 : 0.35), -1, 0.25]).applyQuaternion(chestQ), el = bend(sh, hand, pole, UPPER, FORE), back = el.clone().sub(sh.clone().add(hand).multiplyScalar(0.5));
      aim(b[`arm${n}`], sh, el, back); aim(b[`fore${n}`], el, hand, back); wrist.position.copy(hand);
      b[`elbow${n}`].position.copy(el); b[`elbow${n}`].quaternion.slerpQuaternions(b[`arm${n}`].quaternion, b[`fore${n}`].quaternion, 0.5);
      b[`pad${n}`].position.copy(sh); b[`pad${n}`].quaternion.copy(chestQ).multiply(turned(0, 0, e * SPREAD)).slerp(b[`arm${n}`].quaternion, 0.55);
      // Legs from the hips to where the feet stand
      const f = feet[e > 0 ? 1 : 0], hip = at([e * l.hip, 0, 0]).applyQuaternion(hipQ).add(b.hips.position), ankle = f.at.clone(), out = turned(f.yaw * 0.6 + p.hipYaw * 0.4, 0, 0), front = at([e * 0.12, 0, -1]).applyQuaternion(out), knee = bend(hip, ankle, front, THIGH, SHIN), rear = front.negate();
      aim(b[`thigh${n}`], hip, knee, rear); aim(b[`shin${n}`], knee, ankle, rear); b[`knee${n}`].position.copy(knee); b[`knee${n}`].quaternion.slerpQuaternions(b[`thigh${n}`].quaternion, b[`shin${n}`].quaternion, 0.5);
      b[`foot${n}`].position.copy(ankle); b[`foot${n}`].quaternion.copy(turned(f.yaw, f.pitch, 0));
      b[`tail${n}`].position.copy(at([e * 0.07, 0.065, 0.08]).applyQuaternion(hipQ).add(b.hips.position)); b[`tail${n}`].quaternion.copy(hipQ);
    }
  }
  /** The end of the barrel, in the space of the body. */
  tip() { return at(this.look.tip).applyQuaternion(this.bones.gun.quaternion).add(this.bones.gun.position); }
  dispose() { this.skeleton.dispose(); }
}

/** Somebody standing at ease, for showing the look. */
export function humanoid(m: Materials, l: Look, p: Pose = l.id === 'heavy' ? HEFT : l.id === 'runner' ? STAND : AIM): THREE.Group {
  const b = new Body(m, l); b.pose(p); b.root.scale.setScalar(l.tall); return b.root;
}

// ---- How they move ----------------------------------------------------------
/** Low ready: stock in the shoulder, barrel down, eyes up. */
export const READY: Pose = { ...AIM, hips: [0, 0.895, 0.045], chestPitch: -0.13, headPitch: -0.04, headRoll: -0.03, gun: [0.07, 0.19, -0.265], gunYaw: 0.2, gunPitch: -0.62, gunRoll: 0.1 };
/** On the round: upright, gun level at the ribs, so that the light under it shines where they look. */
export const PATROL: Pose = { ...EASE, hips: [0.01, 0.912, 0.015], chestYaw: -0.12, chestPitch: -0.05, gun: [0.1, 0.09, -0.27], gunYaw: 0, gunPitch: -0.1, gunRoll: 0.06 };
/** Running with the gun held across the chest. The hips stay back, so the head keeps over the feet. */
export const RUN: Pose = { hips: [0, 0.88, 0.09], hipYaw: 0, hipPitch: -0.15, hipRoll: 0, chestYaw: -0.12, chestPitch: -0.34, chestRoll: 0, headYaw: 0, headPitch: -0.08, headRoll: 0, gun: [0.1, 0.04, -0.26], gunYaw: 0.85, gunPitch: -0.32, gunRoll: 0.2, left: [-0.1, -0.1, 0.05], right: [0.1, 0.1, -0.15] };
/** On the right knee behind cover. */
export const KNEEL: Pose = { hips: [0.02, 0.45, 0.13], hipYaw: -0.3, hipPitch: -0.14, hipRoll: 0, chestYaw: -0.2, chestPitch: -0.4, chestRoll: 0, headYaw: 0, headPitch: -0.08, headRoll: -0.05, gun: [0.07, 0.19, -0.255], gunYaw: 0.2, gunPitch: -0.12, gunRoll: 0.08, left: [-0.14, -0.25, 0.08], right: [0.15, 0.36, -0.2] };

/** Just hit: folded over it, gun out of the shoulder. */
export const REEL: Pose = { ...READY, hips: [0.02, 0.86, 0.09], hipPitch: -0.2, chestPitch: -0.46, chestYaw: -0.34, chestRoll: 0.1, headPitch: -0.3, headRoll: -0.12, gun: [0.12, 0.05, -0.25], gunYaw: 0.5, gunPitch: -0.75, gunRoll: 0.35 };

const TURNS = ['hipYaw', 'hipPitch', 'hipRoll', 'chestYaw', 'chestPitch', 'chestRoll', 'headYaw', 'headPitch', 'headRoll', 'gunYaw', 'gunPitch', 'gunRoll'] as const, PLACES = ['hips', 'gun', 'left', 'right'] as const;
/** `k` of the way from one pose to another. */
export function between(a: Pose, b: Pose, k: number): Pose {
  const p = { ...a }; for (const n of TURNS) p[n] = lerp(a[n], b[n], k);
  for (const n of PLACES) p[n] = [lerp(a[n][0], b[n][0], k), lerp(a[n][1], b[n][1], k), lerp(a[n][2], b[n][2], k)];
  for (const n of ['off', 'offTurn'] as const) { const v = a[n] ?? b[n], w = b[n] ?? v; if (v && w) p[n] = [lerp(v[0], w[0], k), lerp(v[1], w[1], k), lerp(v[2], w[2], k)]; }
  return p;
}

/** What somebody is doing in this frame. */
export interface Doing {
  pos: THREE.Vector3; yaw: number;
  /** Ground covered on their own feet. Whatever else moves them takes the feet along. */
  step: { x: number; z: number };
  mood: 'ease' | 'search' | 'ready' | 'aim';
  /** Up or down to what they aim at, 0..1 behind cover, 0..1 just after a shot. */
  pitch: number; duck: number; recoil: number;
  /** What the upper body does instead, for a look with poses of its own, and how fast it gets there. */
  act?: Pose; quick?: number;
  /** Where they are looking, in radians to the left of straight on. Head, chest and gun go along. Without it they glance about by themselves. */
  look?: number;
  /** Off balance after a hit, 1 to 0. */
  reel?: number;
  /** Running to the next place. `eyes`: where the head turns meanwhile, to the left of straight on. */
  dash?: boolean; eyes?: number;
}
/** A foot: where its ankle would be if it stood flat, how high it is above that, and how it is tipped (toes down below 0). */
interface Foot { x: number; z: number; yaw: number; lift: number; tip: number; q: number; from: { x: number; z: number; yaw: number; lift: number; tip: number } | null }
const TAU = Math.PI * 2, part = (x: number) => x - Math.floor(x), near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Turns what somebody does into a pose. A foot on the ground stays where it is until it is lifted, so nobody slides. */
export class Carriage {
  private now: Pose;
  private feet: Foot[] | null = null;
  private phase = Math.random();
  private pace = 0; private going = false; private way = { x: 0, z: 0 };
  private last = new THREE.Vector3();
  private clock = Math.random() * 50;
  private aimed = 0; private low = 0;
  /** Blows still ringing through the body: back, sideways, twist, legs. Each is a spring. */
  private blow = [0, 0, 0, 0]; private kick = [0, 0, 0, 0];
  /** The body leans into speeding up, braking and corners. */
  private lean = [new Lean(), new Lean(95, 11)]; private went = { x: 0, z: 0 }; private pull = { x: 0, z: 0 }; private yaw: number | null = null; private spin = 0; private eyes = 0;
  /** Nobody walks quite like anybody else: length of step, sway, how far they bend forward. */
  private own = [0.95 + Math.random() * 0.1, 0.75 + Math.random() * 0.5, Math.random() * 0.05 - 0.02];
  private tails = [0, 0]; private whip = 0; private gaze = 0;
  /** Counts the feet put down while running or walking, for the sound of steps. */
  steps = 0;

  constructor(readonly body: Body, start?: Pose) { this.now = start ?? (body.look.id === 'heavy' ? HEFT : EASE); }

  /** A shot has landed. `x` and `z` say which way it pushes, seen from the body; `at` is where on the body it hit. */
  struck(x: number, z: number, at: { x: number; y: number }, power: number) {
    const high = smooth(0.7, 1.0, at.y), k = power * (this.body.look.id === 'heavy' ? 0.35 : 1);
    this.kick[0] += z * k * 5.5 * high; this.kick[1] += x * k * 5.5 * high; this.kick[2] -= clamp(at.x, -0.25, 0.25) * z * k * 26 * high; this.kick[3] += k * 4 * (1 - high) + k * 1.2;
  }

  update(dt: number, d: Doing) {
    const { body } = this, k = body.root.scale.x, heavy = body.look.id === 'heavy', sin = Math.sin(d.yaw), cos = Math.cos(d.yaw), wide = heavy ? 1.7 : 1;
    const stand = (f: V3): Foot => ({ x: d.pos.x + (f[0] * cos + f[1] * sin) * k, z: d.pos.z + (f[1] * cos - f[0] * sin) * k, yaw: d.yaw + f[2], lift: 0, tip: 0, q: 0, from: null });
    // Carried along by something else: a barge that turns, a door that pushes
    const sx = d.pos.x - this.last.x - d.step.x, sz = d.pos.z - this.last.z - d.step.z; this.last.copy(d.pos);
    if (!this.feet || Math.hypot(sx, sz) > 1.5) this.feet = [stand(this.now.left), stand(this.now.right)];
    else for (const f of this.feet) for (const g of f.from ? [f, f.from] : [f]) { g.x += sx; g.z += sz; }
    const feet = this.feet; this.clock += dt;

    // Speed and direction
    const v = dt > 0 ? Math.hypot(d.step.x, d.step.z) / dt / k : 0; this.pace = damp(this.pace, v, 12, dt);
    if (v > 0.05) { this.way.x = damp(this.way.x, d.step.x / dt / k / v, 10, dt); this.way.z = damp(this.way.z, d.step.z / dt / k / v, 10, dt); }
    const len = Math.hypot(this.way.x, this.way.z) || 1, wx = this.way.x / len, wz = this.way.z / len, right = wx * cos - wz * sin, ahead = -(wx * sin + wz * cos), pace = this.pace;
    const was = this.going; this.going = pace > (was ? 0.2 : 0.34) && d.duck < 0.6;
    const walk = this.going ? smooth(0.2, 1.1, pace) : 0, fast = smooth(1.7, 3.1, pace), reel = d.reel ?? 0, L = (0.5 + 0.6 * pace - 0.03 * pace * pace) * this.own[0], stance = lerp(0.64, 0.42, fast) - 0.13 * smooth(4, 6, pace); // A real sprint: more in the air than on the ground

    // What the speed and the turns do to the body: `push` forward and `slip` to the right, in metres per second squared
    const gx = dt > 0 ? d.step.x / dt / k : this.went.x, gz = dt > 0 ? d.step.z / dt / k : this.went.z; if (dt > 0) { this.pull.x = damp(this.pull.x, clamp((gx - this.went.x) / dt, -22, 22), 9, dt); this.pull.z = damp(this.pull.z, clamp((gz - this.went.z) / dt, -22, 22), 9, dt); this.went.x = gx; this.went.z = gz; this.spin = damp(this.spin, this.yaw === null ? 0 : near(d.yaw - this.yaw) / dt, 10, dt); } this.yaw = d.yaw;
    const mass = d.act && d.look === 0 ? 0 : heavy ? 0.55 : 1, push = this.lean[0].update(clamp(-(this.pull.x * sin + this.pull.z * cos), -11, 11) * mass, dt), slip = this.lean[1].update(clamp(this.pull.x * cos - this.pull.z * sin, -11, 11) * mass, dt);

    // What the upper body does
    const aim = d.mood === 'aim', base = d.act ?? (heavy ? HEFT : d.mood === 'ease' ? EASE : aim ? AIM : READY), sprint = d.act || heavy || d.recoil > 0.02 ? 0 : (d.dash ? smooth(0.9, 2.2, pace) : fast) * smooth(0.25, 0.75, ahead) * (aim ? 0 : 1);
    this.now = between(this.now, sprint > 0 ? between(base, RUN, sprint) : base, 1 - Math.exp(-(d.quick ?? (aim ? 12 : 7)) * dt)); this.aimed = damp(this.aimed, aim || (heavy && d.mood !== 'ease') ? 1 : 0, 12, dt);
    let p = between(this.now, REEL, heavy ? reel * 0.4 : d.act ? 0 : reel * 0.85); const t = this.clock, still = 1 - walk, loose = still * (aim ? 0.25 : 1), breath = Math.sin(t * (d.mood === 'ease' ? 1.6 : 2.4));
    p.chestPitch += 0.013 * breath; p.gun[1] += 0.003 * breath; p.hips[1] += 0.0025 * breath;
    const shift = Math.sin(t * 0.43) * 0.7 + Math.sin(t * 0.19 + 1) * 0.3; p.hips[0] += 0.026 * shift * loose; p.hipRoll += 0.035 * shift * loose; p.chestRoll -= 0.022 * shift * loose;
    if (d.look !== undefined) { this.gaze = damp(this.gaze, d.look, 7, dt); const g = this.gaze; p.headYaw += g; p.chestYaw += g * 0.55; p.gunYaw += g; }
    else if (!aim) { const glance = (d.mood === 'search' ? 0.75 : 0.5) * Math.sin(t * 0.34 + 2) * smooth(-0.3, 0.6, Math.sin(t * 0.77)) * (1 - sprint); p.headYaw += glance; p.chestYaw += glance * 0.3; p.gunYaw += glance * 0.3; }
    // The head turns first, then the chest, then the hips
    const ahead1 = clamp(this.spin * 0.13, -0.5, 0.5) * mass * (d.look === undefined ? 1 : 0.6); this.eyes = damp(this.eyes, d.eyes ?? 0, 9, dt); p.headYaw += ahead1 * (aim ? 0.35 : 1) + this.eyes * 0.82; p.chestYaw += ahead1 * 0.3 + this.eyes * 0.2; p.hipYaw -= ahead1 * 0.35;
    p.chestPitch -= push * 0.024 + this.own[2]; p.hipPitch -= push * 0.013; p.headPitch += push * 0.008; p.hips[2] -= push * 0.0085; p.hips[1] -= Math.abs(push) * 0.0035 + Math.abs(slip) * 0.002;
    p.chestRoll -= slip * 0.021; p.hipRoll -= slip * 0.013; p.headRoll += slip * 0.01; p.hips[0] += slip * 0.008; if (!aim) p.gunRoll -= slip * 0.012; p.gun[1] -= Math.abs(push) * 0.0016;
    p.chestPitch += d.pitch * 0.4 * this.aimed; p.headPitch += d.pitch * 0.9 * this.aimed; p.gunPitch += d.pitch * this.aimed;

    // Legs. A cycle is one step of each foot; `phase` runs with the ground covered.
    if (this.going) {
      if (!was) { const z = feet.map((f) => (f.x - d.pos.x) * wx + (f.z - d.pos.z) * wz); this.phase = z[0] < z[1] ? stance : part(stance + 0.5); } // The foot behind goes first
      const from = this.phase; this.phase = part(from + (pace * dt) / L); if (Math.floor(from * 2) !== Math.floor(this.phase * 2)) this.steps++;
    }
    feet.forEach((f, i) => {
      const e = i ? 1 : -1, want = stand(i ? p.right : p.left), forward = clamp(-(wx * Math.sin(f.yaw) + wz * Math.cos(f.yaw)), 0, 1), own = part(this.phase + (i ? 0.5 : 0)), off = lerp(0.55, 0.95, fast) * (0.2 + 0.8 * forward);
      let tip = i && d.duck > 0 ? -1.15 * smooth(0.2, 0.9, d.duck) : 0, lift = 0;
      if (this.going && own < stance) { // Carries the weight: heel down first, heel up last
        const u = own / stance; f.from = null; f.q = 0; tip = 0.24 * (1 - fast * 0.6) * forward * clamp(1 - u / 0.22, 0, 1) - off * smooth(0.55, 1, u);
      } else if (this.going || f.from) { // In the air
        f.from ??= { x: f.x, z: f.z, yaw: f.yaw, lift: f.lift, tip: f.tip };
        f.q = this.going ? Math.max(f.q, (own - stance) / (1 - stance)) : Math.min(1, f.q + dt / (d.duck > 0.05 ? 0.2 : 0.28));
        const { from, q } = f, go = q * q * (3 - 2 * q), rest = this.going ? ((1 - own) + stance * 0.5) * L * k : 0, lane = e * lerp(0.1, 0.065, fast) * wide * k;
        const tx = this.going ? d.pos.x + wx * rest + lane * cos : want.x, tz = this.going ? d.pos.z + wz * rest - lane * sin : want.z, ty = this.going ? d.yaw + p.hipYaw * 0.6 + e * -0.1 : want.yaw;
        f.x = lerp(from.x, tx, go); f.z = lerp(from.z, tz, go); f.yaw = from.yaw + near(ty - from.yaw) * go;
        lift = Math.sin(Math.PI * Math.pow(q, 0.8)) * (this.going ? (lerp(0.055, 0.25, fast) + 0.13 * smooth(4, 6, pace)) * (heavy ? 1.5 : 1) : 0.06); tip = this.going ? lerp(-off, 0.24 * forward, smooth(0, 0.8, q)) - fast * forward * 0.8 * Math.sin(Math.PI * q) * (1 - q) : lerp(from.tip, tip, go);
        if (!this.going && q >= 1) { f.from = null; f.q = 0; }
      } else if (!feet[1 - i].from && (Math.hypot(f.x - want.x, f.z - want.z) > 0.09 * k || Math.abs(near(f.yaw - want.yaw)) > 0.38)) { f.from = { x: f.x, z: f.z, yaw: f.yaw, lift: f.lift, tip: f.tip }; f.q = 0; }
      f.lift = this.going || f.from ? lift : damp(f.lift, 0, 30, dt); f.tip = damp(f.tip, tip, 34, dt);
    });

    // Hips ride on the legs
    const mid = TAU * (this.phase - stance / 2), swing = walk * (heavy ? 1.7 : 1) * this.own[1]; p.hips[0] -= 0.022 * Math.cos(mid) * swing * (1 - fast * 0.5); p.hipRoll -= 0.05 * Math.cos(mid) * swing; p.chestRoll += 0.03 * Math.cos(mid) * swing;
    p.hips[1] += walk * lerp(0.012, -0.026, fast) * Math.cos(2 * mid); p.chestPitch -= walk * (0.05 * ahead + 0.02 * Math.cos(2 * mid + 0.6) * fast); p.chestRoll -= right * walk * 0.035 * pace;
    p.hipYaw += (ahead > -0.35 ? -right : right) * 0.5 * walk; const lead = (f: Foot) => ((f.x - d.pos.x) * sin + (f.z - d.pos.z) * cos) / k, twist = clamp((lead(feet[0]) - lead(feet[1])) * 0.3, -0.24, 0.24) * walk * Math.max(0, ahead); p.hipYaw += twist; p.chestYaw -= twist * (aim ? 0.2 : 0.7); p.gunYaw -= twist * (aim ? 0 : 0.5); p.gun[1] += walk * 0.012 * Math.cos(2 * mid + 1);
    if (!d.act) { const jog = walk * (0.35 + 0.65 * fast) * (heavy ? 0.6 : 1); p.gun[0] += 0.014 * Math.cos(mid + 0.5) * jog; p.gun[1] += 0.013 * Math.cos(2 * mid - 0.6) * jog; p.gunPitch += 0.035 * Math.sin(2 * mid) * jog; p.gunYaw += 0.04 * Math.cos(mid) * jog; p.chestYaw += 0.07 * Math.cos(mid - 0.3) * jog; p.chestPitch -= fast * 0.09 * Math.max(0, ahead) * (aim ? 1 : 0.4); p.headPitch += fast * 0.05 * Math.max(0, ahead); p.headRoll += 0.02 * Math.cos(mid) * jog; }
    if (p.off) { const s = clamp(lead(feet[0]) - lead(feet[1]), -1, 1) * walk * fast; p.off = [p.off[0] + 0.05 * Math.max(0, s), p.off[1] + 0.16 * s, p.off[2] - 0.2 * s]; p.gun = [p.gun[0], p.gun[1] - 0.05 * s, p.gun[2]]; } // The free arm swings against the legs, the knife stays back
    if (!this.going) p.hipYaw += clamp((near(feet[0].yaw - d.yaw - p.left[2]) + near(feet[1].yaw - d.yaw - p.right[2])) * 0.3, -0.5, 0.5); // Turning on the spot: the hips come after
    if (d.duck > 0) { const g = p.gun, y = p.gunYaw, r = p.gunRoll, h = p.gunPitch; p = between(p, KNEEL, d.duck); if (heavy) { p.gun = g; p.gunYaw = y; p.gunRoll = r; p.gunPitch = h; } }

    // Blows and recoil
    for (let i = 0; i < 4; i++) for (let left = dt; left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.kick[i] += (-190 * this.blow[i] - 15 * this.kick[i]) * h; this.blow[i] = clamp(this.blow[i] + this.kick[i] * h, -0.6, 0.6); }
    const [back, side, spin, buckle] = this.blow; p.chestPitch += back; p.hipPitch -= back * 0.25; p.headPitch += back * 0.4 - this.kick[0] * 0.03; p.chestRoll -= side; p.headRoll -= side * 0.3 - this.kick[1] * 0.03; p.chestYaw += spin; p.gunYaw += spin * 0.8; p.gunPitch += back * 0.6 - Math.abs(buckle) * 0.4; p.hips[0] += side * 0.12; p.hips[2] += back * 0.14; p.hips[1] -= Math.abs(buckle) * 0.22;
    const r = d.recoil, jitter = heavy ? Math.sin(t * 150) * r * 0.006 : 0; p.gun[2] += 0.02 * r; p.gun[1] += jitter; p.gunPitch += (heavy ? 0.012 : 0.03) * r; p.chestPitch += 0.014 * r; p.headPitch -= 0.008 * r;

    // Down as far as the standing legs can reach
    const placed = feet.map((f) => {
      const x = f.x - d.pos.x, z = f.z - d.pos.z, yaw = f.yaw - d.yaw, s = Math.sin(-f.tip), c = Math.cos(f.tip), roll = f.tip < 0 ? 0.105 * (1 - c) + ANKLE_Y * s : -(0.045 * (1 - c) - ANKLE_Y * s), up = f.tip < 0 ? 0.105 * s + ANKLE_Y * c : 0.045 * -s + ANKLE_Y * c;
      return { at: new THREE.Vector3((x * cos - z * sin) / k - Math.sin(yaw) * roll, up + f.lift, (x * sin + z * cos) / k - Math.cos(yaw) * roll), yaw, pitch: f.tip };
    });
    let most = 9; placed.forEach((f, i) => { if (feet[i].from && this.going) return; const e = i ? 1 : -1, hx = p.hips[0] + e * body.look.hip * Math.cos(p.hipYaw), hz = p.hips[2] - e * body.look.hip * Math.sin(p.hipYaw), far = Math.hypot(f.at.x - hx, f.at.z - hz); most = Math.min(most, f.at.y + Math.sqrt(Math.max(0.04, (THIGH + SHIN - 0.01) ** 2 - far * far))); });
    this.low = damp(this.low, clamp(p.hips[1] - most, 0, 0.12), 26, dt); p.hips[1] -= this.low;
    body.pose(p, placed);

    // Coat and aerial come after the body
    const b = body.bones; SIDES.forEach(([n], i) => {
      const hang = b[`thigh${n}`].position, knee = b[`knee${n}`].position, back = Math.atan2(knee.z - hang.z, Math.max(0.1, hang.y - knee.y)); this.tails[i] = damp(this.tails[i], Math.max(back * 0.85, 0.05 + 0.13 * pace * Math.max(0, ahead)) + 0.05 * Math.sin(t * (3 + pace * 3) + i * 2) * (0.2 + walk), 9, dt);
      b[`tail${n}`].quaternion.copy(turned(p.hipYaw, 0, 0)).multiply(turned(0, -this.tails[i], right * walk * -0.12));
    });
    this.whip = damp(this.whip, back + 0.12 * walk * Math.sin(2 * mid) + r * 0.05, 10, dt); b.aerial.quaternion.multiply(turned(0, this.whip, side * 0.5));
  }
}

/** Points of a falling body, in this order, and how thick it is round each. */
const HL = 0, HR = 1, SL = 2, SR = 3, TOP = 4, EL = 5, ER = 6, WL = 7, WR = 8, KL = 9, KR = 10, AL = 11, AR = 12, ROUND = [0.115, 0.115, 0.1, 0.1, 0.105, 0.05, 0.05, 0.045, 0.045, 0.066, 0.066, 0.062, 0.062];
/** Weight of each point, in kilos: the arms follow the trunk, never the other way round. */
const HEFTY = [13, 13, 13, 13, 6, 2.4, 2.4, 1.6, 1.6, 7, 7, 3.5, 3.5], LIGHT = HEFTY.map((m) => 1 / m);
/** Which point each part of a limb hangs from, and how quickly it stops moving against it: joints are not oiled hinges. */
const HANGS: [number, number, number][] = [[EL, SL, 7], [ER, SR, 7], [WL, EL, 7], [WR, ER, 7], [KL, HL, 1], [KR, HR, 1], [AL, KL, 1.5], [AR, KR, 1.5]];
/** How far the gear on the back stands out, for lying on it. */
const BACK: Record<Look['id'], number> = { breacher: 0.085, marksman: 0.06, officer: 0.03, heavy: 0.2, courier: 0.1, runner: 0.035 };

/**
 * Somebody shot dead: points held together by the bones and left to gravity, pushed where the shot hit. They stop
 * at walls and lie down with bent limbs. Everything is in the space of the body.
 */
const STEP = 1 / 90;
export class Fall {
  /** Time not yet stepped, and where the points were one step ago: deaths are seen in slow motion, so a body always moves in whole steps. */
  private owed = 0; private before: THREE.Vector3[] = [];
  private p: THREE.Vector3[]; private o: THREE.Vector3[];
  private rods: [number, number, number][]; private hold: [number, number, number][];
  private t = 0; private calm = 0;
  private start: Record<string, THREE.Quaternion>;
  private gun: { v: THREE.Vector3; spin: THREE.Vector3; flat: THREE.Quaternion | null };
  private toes = [-0.3, -0.3];
  private under = ROUND.map(() => 0); private underGun = 0;
  /** How far each forearm lies across the belly when it drops. */
  private drop = [Math.random(), Math.random()];
  /** Where the hips were last with nothing solid in the way, and which points are now behind something. */
  private safe = new THREE.Vector3(0, -1, 0); private shut: boolean[] = [];
  private held = ROUND.map(() => new THREE.Vector3());
  private facing: Trunk = { x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3() };

  constructor(readonly body: Body, vel: { x: number; z: number; y?: number }, push: { x: number; z: number }, at: { x: number; y: number }, power: number, private thrown = false) {
    const b = body.bones, l = body.look, joint = (e: number) => new THREE.Vector3(e * l.hip, 0, 0).applyQuaternion(b.hips.quaternion).add(b.hips.position), heavy = l.id === 'heavy';
    this.p = [joint(-1), joint(1), b.armL.position.clone(), b.armR.position.clone(), new THREE.Vector3(0, 0.1, 0).applyQuaternion(b.head.quaternion).add(b.head.position), ...(['foreL', 'foreR', 'handL', 'handR', 'shinL', 'shinR', 'footL', 'footR'] as const).map((n) => b[n].position.clone())];
    this.start = Object.fromEntries(NAMES.map((n) => [n, b[n].quaternion.clone()]));
    const w = l.hip * 2, s = l.shoulder * 2, tall = SHOULDER_Y - HIP_Y, across = Math.hypot(tall, l.hip + l.shoulder), down = Math.hypot(tall, l.shoulder - l.hip), neck = Math.hypot(0.225, l.shoulder);
    this.rods = [[HL, HR, w], [SL, SR, s], [HL, SL, down], [HR, SR, down], [HL, SR, across], [HR, SL, across], [TOP, SL, neck], [TOP, SR, neck], [SL, EL, UPPER], [SR, ER, UPPER], [EL, WL, FORE], [ER, WR, FORE], [HL, KL, THIGH], [HR, KR, THIGH], [KL, AL, SHIN], [KR, AR, SHIN]];
    // For a moment the legs still hold: they give way, instead of dropping like a rag
    this.hold = ([[SL, KL], [SR, KR], [HL, AL], [HR, AR]] as const).map(([a, c]) => [a, c, this.p[a].distanceTo(this.p[c])]);
    const give = Math.random() < 0.5 ? KL : KR, k = (heavy ? 0.5 : 1) * power;
    this.o = this.p.map((q, i) => {
      const close = Math.exp(-(((q.y - at.y) / 0.42) ** 2)) * (1 + clamp((q.x * Math.sign(at.x) + 0.05) * Math.abs(at.x) * 12, -0.4, 1)), v = new THREE.Vector3(vel.x * 0.8 + push.x * k * (0.5 + 2.6 * close), 0.25 * close * k + (vel.y ?? 0), vel.z * 0.8 + push.z * k * (0.5 + 2.6 * close));
      if (i === give) v.z -= 1.3; else if (i === KL || i === KR) v.z -= 0.5; if (i === AL || i === AR) v.multiplyScalar(at.y < 0.7 ? 1 : 0.15);
      if (i >= EL && i <= WR) v.set(vel.x * 0.8 + push.x * k * 2.3, vel.y ?? 0, vel.z * 0.8 + push.z * k * 2.3); // It is the trunk that is hit, the arms only come along
      // Thrown: the whole body goes at once, legs first into the air, so that it comes down on its back
      if (thrown) { const u = (q.y - 0.9) / 0.9; v.set(vel.x * (1 + 0.72 * u), (vel.y ?? 0) * (1 - 0.32 * u), vel.z * (1 + 0.72 * u)); if (i === give) v.y *= 1.35; if (i >= EL && i <= WR) v.multiplyScalar(0.8); }
      return q.clone().addScaledVector(v, -STEP);
    });
    this.gun = { v: new THREE.Vector3(vel.x + push.x * 0.6 + (Math.random() - 0.5) * 0.8, 0.5, vel.z + push.z * 0.6 - 0.5), spin: new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 4, -2 - Math.random() * 3), flat: null };
  }

  /** `clear` tells whether nothing solid is between two points of the body's space, `floor` how high the ground is under one. Without it the ground is flat, at 0. */
  update(dt: number, clear: (a: THREE.Vector3, b: THREE.Vector3) => boolean, floor?: (p: THREE.Vector3) => number) {
    if (this.calm > 0.4 || dt <= 0) return;
    // Ground is only looked for where a part of the body can be seen from its middle: inside a wall, the top of the wall would count as ground
    if (floor) { this.p.forEach((q, i) => { if (!this.t || !this.shut[i]) this.under[i] = floor(q); }); this.underGun = floor(this.body.bones.gun.position); }
    this.t += dt; this.owed += dt; const h = STEP, n = Math.floor(this.owed / h + 1e-6); this.owed -= n * h;
    for (let i = 0; i < n; i++) { this.before = this.p.map((q) => q.clone()); this.tick(h); }
    if (!n) { this.between(dt); return; }
    const { p, o } = this, mid = p[HL].clone().add(p[HR]).multiplyScalar(0.5), { safe } = this; mid.y = Math.max(mid.y, 0.2 + this.under[HL]);
    // The trunk goes through no wall, and it takes the limbs along
    if (safe.y < 0 || clear(safe, mid)) safe.copy(mid); else { const x = safe.x - mid.x, z = safe.z - mid.z; p.forEach((q, i) => { q.x += x; q.z += z; o[i].x += x; o[i].z += z; if (i <= TOP) { o[i].x = q.x; o[i].z = q.z; } }); mid.copy(safe); }
    p.forEach((q, i) => { this.shut[i] = !clear(mid, q); if (i >= SL && this.shut[i]) { const { y } = q; q.lerp(mid, 0.2); q.y = y; o[i].copy(q); } });
    let fast = 0; p.forEach((q, i) => { fast = Math.max(fast, q.distanceTo(o[i]) / h); }); this.calm = this.t > 0.8 && (fast < 0.12 || this.t > 4) ? this.calm + dt : 0;
    this.between(dt);
  }
  /** The body leaves the place it stood on, thrown by a blast up to 6 m: the ball round it goes along, wide enough for the gun that flies off. */
  private around() { const { bones, round } = this.body; let far = 0; round.center.copy(bones.hips.position); for (const n of NAMES) far = Math.max(far, bones[n].position.distanceTo(round.center)); round.radius = Math.max(2.1, far + 1); }
  /** Shows the body where it is between two steps. */
  private between(dt: number) {
    const { p, before } = this; if (!before.length) { this.show(dt); this.around(); return; }
    this.p = p.map((q, i) => before[i].clone().lerp(q, this.owed / STEP)); this.show(dt); this.p = p; this.around();
  }

  private tick(h: number) {
    const { p, o } = this, g = 9.8 * h * h, tone = clamp(1 - this.t / 0.42, 0, 1), heavy = this.body.look.id === 'heavy', v = new THREE.Vector3(), keep = Math.pow(lerp(0.45, 0.02, smooth(1.4, 2, this.t)), h);
    p.forEach((q, i) => { v.subVectors(q, o[i]).multiplyScalar(keep); const most = 10.8 * h; if (v.length() > most) v.setLength(most); o[i].copy(q); q.add(v); q.y -= g; });
    const last = 1 + 7 * smooth(1.2, 1.8, this.t); for (const [i, j, k] of HANGS) { v.subVectors(p[j], o[j]).sub(p[i]).add(o[i]).multiplyScalar(1 - Math.exp(-k * last * h)); p[i].add(v); }
    // The arms lose the gun and drop while the trunk is still upright. On the ground they stay where they fell.
    const slack = smooth(0.04, 0.2, this.t) * clamp(this.trunk().y.y * 1.6 - 0.2, 0, 1) * (this.thrown ? 0.3 : 1);
    if (slack > 0) { p.forEach((q, i) => this.held[i].copy(q)); dropArm(p[SL], p[EL], p[WL], this.facing, -1, UPPER, FORE, this.drop[0], 170 * slack * h * h); dropArm(p[SR], p[ER], p[WR], this.facing, 1, UPPER, FORE, this.drop[1], 170 * slack * h * h); keepMomentum(p, this.held, HEFTY); }
    const c = new THREE.Vector3(), { z } = this.facing;
    const pull = (a: number, b: number, len: number, k: number, apart = false) => { v.subVectors(p[b], p[a]); const d = v.length() || 1e-4; if (apart && d > len) return; v.multiplyScalar(((d - len) / d) * k / (LIGHT[a] + LIGHT[b])); p[a].addScaledVector(v, LIGHT[a]); p[b].addScaledVector(v, -LIGHT[b]); };
    for (let pass = 0; pass < 7; pass++) {
      for (const [a, b, len] of this.rods) pull(a, b, len, 1);
      if (tone > 0) for (const [a, b, len] of this.hold) pull(a, b, len, 0.22 * tone);
      // How far joints go
      const f = this.trunk(), hips = c.copy(p[HL]).add(p[HR]).multiplyScalar(0.5), tall = SHOULDER_Y - HIP_Y;
      p.forEach((q, i) => this.held[i].copy(q));
      for (const [e, hip, knee, ankle, sh, el, wr] of [[-1, HL, KL, AL, SL, EL, WL], [1, HR, KR, AR, SR, ER, WR]]) {
        holdLeg(p[hip], p[knee], p[ankle], f, e); holdArm(p[sh], p[el], p[wr], hips, f, e, tall);
      }
      keepMomentum(p, this.held, HEFTY);
      for (const [hip, knee, ankle, sh, el, wr] of [[HL, KL, AL, SL, EL, WL], [HR, KR, AR, SR, ER, WR]]) {
        pull(hip, ankle, 0.36, 0.8, true); pull(sh, wr, 0.24, 0.8, true); pull(knee, sh, 0.46, 0.6, true); pull(wr, hip, 0.17, 0.5, true); pull(el, hip, 0.2, 0.5, true);
      }
      for (const [a, b, len] of [[KL, KR, 0.16], [AL, AR, 0.16], [TOP, HL, 0.6], [TOP, HR, 0.6], [KL, AR, 0.15], [KR, AL, 0.15]]) pull(a, b, len, 0.65, true);
      // Ground. On the back they lie on their gear.
      const gear = BACK[this.body.look.id] * clamp(z.y * -1.2, 0, 1), thick = heavy ? 1.5 : 1;
      for (let i = 0; i < p.length; i++) { const r = ROUND[i] * thick + (i === SL || i === SR ? gear : i <= HR ? gear * 0.35 : i === TOP ? gear * 0.3 : 0) + this.under[i]; if (p[i].y < r) { p[i].y = r; const rub = i >= AL && this.t < 0.5 ? 0.06 : 0.16; o[i].x += (p[i].x - o[i].x) * rub; o[i].z += (p[i].z - o[i].z) * rub; o[i].y = Math.max(o[i].y, r - 0.002); } }
    }
  }

  /** How far the joints are beyond what a body can do, left and right. For the tests. */
  strain(): [Strain, Strain] {
    const { p } = this, f = this.trunk(), hips = p[HL].clone().add(p[HR]).multiplyScalar(0.5), tall = SHOULDER_Y - HIP_Y;
    return [strain([p[SL], p[EL], p[WL]], [p[HL], p[KL], p[AL]], hips, f, -1, tall), strain([p[SR], p[ER], p[WR]], [p[HR], p[KR], p[AR]], hips, f, 1, tall)];
  }
  /** The way the trunk faces. */
  private trunk(f: Trunk = this.facing): Trunk {
    const { p } = this, { x, y, z } = f; x.subVectors(p[SR], p[SL]).add(p[HR]).sub(p[HL]).normalize(); y.copy(p[SL]).add(p[SR]).sub(p[HL]).sub(p[HR]); y.addScaledVector(x, -y.dot(x)).normalize(); z.crossVectors(x, y); return f;
  }

  /** Bones along the points. */
  private show(dt: number) {
    this.trunk();
    const b = this.body.bones, { p } = this, heavy = this.body.look.id === 'heavy', k = smooth(0, 0.18, this.t), mid = (a: number, c: number) => p[a].clone().add(p[c]).multiplyScalar(0.5), hips = mid(HL, HR), chest = mid(SL, SR), up = chest.clone().sub(hips).normalize();
    const frame = (x: THREE.Vector3, y: THREE.Vector3) => { const z = x.clone().cross(y).normalize(), r = y.clone().cross(z).normalize(); return new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(r, y, z)); };
    const set = (n: BoneName, q: THREE.Quaternion, to?: THREE.Vector3) => { b[n].quaternion.slerpQuaternions(this.start[n], q, k); if (to) b[n].position.copy(to); };
    const hq = frame(p[HR].clone().sub(p[HL]).normalize(), up), wide = p[SR].clone().sub(p[SL]).normalize(), cq = frame(wide, up), along = (f: number) => hips.clone().lerp(chest, f);
    set('hips', hq, hips); set('spine', hq.clone().slerp(cq, 0.5), along(0.23)); set('chest', cq, along(0.53)); const neck = chest.clone().addScaledVector(up, 0.06), face = p[TOP].clone().sub(neck).normalize(), headQ = frame(wide, face);
    set('neck', cq.clone().slerp(headQ, 0.5), neck); set('head', headQ, neck.clone().addScaledVector(up, 0.033).addScaledVector(face, 0.033)); set('aerial', cq, new THREE.Vector3(-0.09, 0.24, 0.17).applyQuaternion(b.chest.quaternion).add(b.chest.position));
    const o = new THREE.Object3D(), limb = (n: BoneName, from: THREE.Vector3, to: THREE.Vector3, back: THREE.Vector3) => { aim(o, from, to, back); set(n, o.quaternion, from); };
    for (const [n, e, sh, el, wr, hip, kn, an] of [['L', -1, SL, EL, WL, HL, KL, AL], ['R', 1, SR, ER, WR, HR, KR, AR]] as const) {
      const swing = (a: number, c: number, to: 1 | -1) => bendsTo(p[c].clone().sub(p[a]).normalize(), this.facing, to, new THREE.Vector3()).multiplyScalar(0.02 * to);
      // Which way sleeve and trousers face: from the bend, and from the joint itself where the limb is straight
      const elbow = p[el].clone().sub(mid(sh, wr)).add(swing(sh, el, -1)), knee = mid(hip, an).sub(p[kn]).add(swing(hip, kn, 1));
      limb(`arm${n}`, p[sh], p[el], elbow); limb(`fore${n}`, p[el], p[wr], elbow); set(`hand${n}`, b[`fore${n}`].quaternion, p[wr]); set(`elbow${n}`, b[`arm${n}`].quaternion.clone().slerp(b[`fore${n}`].quaternion, 0.5), p[el]);
      set(`pad${n}`, cq.clone().multiply(turned(0, 0, e * SPREAD)).slerp(b[`arm${n}`].quaternion, 0.55), p[sh]);
      limb(`thigh${n}`, p[hip], p[kn], knee); limb(`shin${n}`, p[kn], p[an], knee); set(`knee${n}`, b[`thigh${n}`].quaternion.clone().slerp(b[`shin${n}`].quaternion, 0.5), p[kn]);
      // Toes go limp, and flat along the leg when they would dig into the ground
      const i = e > 0 ? 1 : 0, toe = (a: number) => new THREE.Vector3(0, -0.03, -0.17).applyQuaternion(b[`shin${n}`].quaternion.clone().multiply(turned(0, a, 0))).y + p[an].y - this.under[an]; let a = -0.4; while (a > -1.35 && toe(a) < 0.03) a -= 0.15; this.toes[i] = damp(this.toes[i], a, 14, dt);
      set(`foot${n}`, b[`shin${n}`].quaternion.clone().multiply(turned(0, this.toes[i], 0)), p[an]); set(`tail${n}`, hq.clone().slerp(b[`thigh${n}`].quaternion, 0.45), new THREE.Vector3(e * 0.07, 0.065, 0.08).applyQuaternion(b.hips.quaternion).add(b.hips.position));
    }
    // The gun drops on its own. The heavy's is chained to the pack and stays in its hand.
    const g = b.gun, G = this.gun, rest = (heavy ? 0.09 : 0.032) + this.underGun;
    if (heavy) g.position.lerp(p[WR], 1 - Math.exp(-14 * dt)); else { G.v.y -= 9.8 * dt; g.position.addScaledVector(G.v, dt); }
    if (g.position.y < rest) { g.position.y = rest; if (!G.flat) { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(g.quaternion), r = new THREE.Vector3(1, 0, 0).applyQuaternion(g.quaternion); G.flat = turned(Math.atan2(-f.x, -f.z), 0, r.y > 0 ? Math.PI / 2 : -Math.PI / 2); } G.v.set(G.v.x * 0.5, Math.abs(G.v.y) > 0.8 ? -G.v.y * 0.22 : 0, G.v.z * 0.5); }
    if (G.flat) g.quaternion.slerp(G.flat, 1 - Math.exp(-13 * dt)); else if (!heavy) g.quaternion.multiply(turned(G.spin.y * dt, G.spin.x * dt, G.spin.z * dt));
  }
}

// Sewing a look takes about a tenth of a second, so it is done while the title is on screen, one at a time.
if (typeof window !== 'undefined') { let queue: Look[] | null = null; const later = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 300)), sew = () => { queue ??= [...GUARDS, HEAVY, RUNNER, COURIER]; const l = queue.shift(); if (l) { skinOfLook(l); later(sew); } }; later(sew); }
