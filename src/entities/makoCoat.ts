import * as THREE from 'three';
import { DETAIL } from '../world/detail';
import { hdr } from '../world/materials';
import { clamp, lerp, smooth } from '../world/random';
import { SURF, Sculpt, grid, outward, tube, type Ring, type Surf, type V3 } from '../world/sculpt';
import { boot, cloth, cord, drape, piece, pipes, ringAt, skinOf } from './foeParts';
import { stitch, type Panel, type Shares } from './figures';
import { CHEST, FORE, SHOULDER, SKIRT, UPPER, pleat, swinging } from './makoArms';

/**
 * Everything Paracetamol wears, as one skinned shape: long coat with a belt, scarf, trousers, boots. It is made standing,
 * the ground at y 0, with the arms a little away from the body; the bones of `BONES` then move it.
 */
export const BONES = ['hips', 'hem', 'chest', 'capL', 'armL', 'foreL', 'cuffL', 'capR', 'armR', 'foreR', 'cuffR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'tail', 'tip'] as const;
export type Bone = (typeof BONES)[number];
const ID = Object.fromEntries(BONES.map((n, i) => [n, i])) as Record<Bone, number>;
export const HIP = 0.93, KNEE = 0.5, ANKLE = 0.085, APART = 0.092;
/** How far the arms stand off in the shape as it is made: half way between hanging and raised, so cloth creases little either way. */
const SPREAD = 0.42, TAIL: V3 = [0.022, 1.45, -0.128], TIP: V3 = [0.03, 1.24, -0.158];
const move = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
/** Where each bone is in the shape as it is made. */
export function binding(): Record<Bone, THREE.Matrix4> {
  const b = { hips: new THREE.Matrix4(), hem: new THREE.Matrix4(), chest: new THREE.Matrix4(), tail: move(...TAIL), tip: move(...TIP) } as Record<Bone, THREE.Matrix4>;
  for (const [n, e] of [['L', -1], ['R', 1]] as const) {
    const arm = move(e * SHOULDER[0], SHOULDER[1], SHOULDER[2]).multiply(new THREE.Matrix4().makeRotationZ(e * SPREAD)), down = (y: number) => arm.clone().multiply(move(0, -y, 0));
    b[`cap${n}`] = b[`arm${n}`] = arm; b[`fore${n}`] = down(UPPER); b[`cuff${n}`] = down(UPPER + FORE); b[`thigh${n}`] = move(e * APART, HIP, 0); b[`shin${n}`] = move(e * APART, KNEE, 0); b[`foot${n}`] = move(e * APART, ANKLE, 0);
  }
  return b;
}
const mix = (a: Bone, b: Bone, k: number): Shares => [[ID[a], 1 - k], [ID[b], k]];

const COAT = 0x35526f, LIGHT = new THREE.Color(COAT).multiplyScalar(1.24), LINING = 0x1a1f28, SCARF = 0xd2561e, HIDE = 0x3a251b, BRASS = 0x9a7c45, PIPING = 0xb9853c, TROUSER = 0x20232c;
const RAD = Math.PI / 180;
/** How far forward the coat stands at some point of the chest. */
const front = (x: number, y: number) => { const [rx, rz, , cz] = ringAt(CHEST, y); return cz - rz * Math.max(0, 1 - (Math.abs(x) / rx) ** 2.2) ** (1 / 2.2); };
/** The coat on the chest: blown out over the belt, dragged from the armpits to the waist. Degrees as in `skinOf`: -90 the front. */
const pull = drape([[-2.3, 1.115, 0.09, 0.42, 0.017, 0.010], [-2.55, 1.185, 0.11, 0.45, 0.019, 0.011], [-2.8, 1.265, 0.12, 0.4, 0.018, 0.009], [-0.85, 1.115, -0.09, 0.42, 0.017, 0.010], [-0.6, 1.19, -0.11, 0.45, 0.019, 0.011], [-0.35, 1.27, -0.12, 0.4, 0.018, 0.009],
  [2.25, 1.125, -0.1, 0.5, 0.018, 0.011], [0.9, 1.125, 0.1, 0.5, 0.018, 0.011], [2.0, 1.2, -0.09, 0.5, 0.019, 0.010], [1.15, 1.205, 0.09, 0.5, 0.019, 0.010]]);
const body = skinOf(CHEST, 2.25), chest = (deg: number, y: number, out: number): V3 => {
  const a = deg * RAD, belt = Math.exp(-(((y - 1.083) / 0.024) ** 2)), side = smooth(0.1, 0.5, 1 - Math.abs(Math.sin(a)) * (Math.sin(a) < 0 ? 1 : 0.55));
  return body(deg, y, out + pull(a, y) + belt * (0.005 + 0.003 * Math.sin(a * 17 + 2 * Math.sin(a * 3))) * (0.35 + 0.65 * side));
};
type Tint = (x: number, y: number, z: number, q: THREE.Color) => void;
/** Worn pale where the cloth stands up, never one flat blue. */
const worn: Tint = (x, y, z, q) => { q.multiplyScalar(0.88 + 0.13 * Math.sin(x * 31 + y * 17 + 1) * Math.sin(z * 27 - y * 23) + 0.08 * Math.sin(y * 61 + x * 40) * Math.sin(z * 50)); };

/** A thin cord sewn on an edge. */
const piping = (pts: V3[], r = 0.0019) => cord(pts, r, { seg: 5, smooth: 2, across: [0, 0, 1] });

function torso(s: Sculpt) {
  const ys = [0.98, 1.02, 1.045, 1.062, 1.075, 1.088, 1.102, 1.118, 1.135, 1.153, 1.172, 1.192, 1.213, 1.236, 1.26, 1.285, 1.31, 1.335, 1.36, 1.385, 1.405, 1.425, 1.445, 1.465, 1.485], n = 48;
  s.add(outward(grid(ys.map((y) => Array.from({ length: n }, (_, j) => chest((j / n) * 360, y, 0))), { ring: true, caps: true }), [0, 1.2, 0]), SURF.cloth, COAT, {}, 80).tint((x, y, z, q) => { worn(x, y, z, q); q.multiplyScalar(1 + clamp(pull(Math.atan2(z, x), y) * 34, -0.36, 0.14)); });
  /** On the chest by metres to the side, following its curve. */
  const on = (x: number, y: number, out: number): V3 => [x, y, front(x, y) - out];
  const lay = (g: THREE.BufferGeometry, surf: Surf, c: THREE.ColorRepresentation, crease = 70) => s.add(outward(g, [0, 1.25, 0.05]), surf, c, {}, crease);
  // What the coat is open over: a dark jersey, up to the scarf
  lay(piece(4, 10, (u, v, h) => on((u * 2 - 1) * lerp(0.012, 0.058, v), lerp(1.112, 1.45, v), h), 0.0055, [0.05, 0.03]), SURF.webbing, LINING);
  // The left side laps over the right: an edge from the lapel down into the belt
  lay(piece(4, 3, (u, v, h) => on(lerp(-0.05, 0.034, u), lerp(1.052, 1.13, v), h), (u) => 0.0015 + 0.0055 * u, [0.05, 0.08], 0), SURF.cloth, COAT).tint(worn);
  for (const e of [-1, 1]) {
    // Lapel rolled over a soft edge, a notch, then the leaf of the collar
    const outer = (v: number) => (v < 0.9 ? lerp(0.024, 0.11, (v / 0.9) ** 0.82) : lerp(0.11, 0.098, (v - 0.9) / 0.1)), roll = (u: number) => 0.0065 + 0.0065 * Math.sin(Math.min(1, u * 2.2) * Math.PI) * (u < 0.46 ? 1 : 0) + 0.0012 * Math.sin(u * 7);
    lay(piece(8, 9, (u, v, h) => on(e * lerp(lerp(0.014, 0.054, v), outer(v), u), lerp(1.112, 1.318, v) - u * v * 0.012, h), roll, [0.07, 0.04]), SURF.cloth, LIGHT).tint(worn);
    lay(piece(6, 5, (u, v, h) => on(e * lerp(0.054, lerp(0.115, 0.094, v), u), lerp(1.326, 1.43, v) + (1 - v) * u * 0.008, h), (u) => roll(u) + 0.001, [0.08, 0.06]), SURF.cloth, LIGHT).tint(worn);
    s.add(piping([0.02, 0.2, 0.45, 0.7, 0.88].map((v) => on(e * (outer(v) - 0.001), lerp(1.112, 1.318, v) - v * 0.012, 0.0074))), SURF.leather, PIPING, {}, 80);
    button(s, e * 0.06 + 0.02, 1.092, front(e * 0.06 + 0.02, 1.092) - 0.0095, 0);
    // Straps on the shoulders
    lay(piece(8, 2, (u, v, h) => { const x = lerp(0.075, 0.168, u), y = lerp(1.455, 1.407, u ** 1.4), z = (v - 0.5) * 0.034 + 0.004; return [e * x, y + h, z]; }, 0.0105, [0.05, 0.14], -0.006), SURF.cloth, LIGHT).tint(worn);
    s.add(new THREE.CylinderGeometry(0.0078, 0.0085, 0.005, 12), SURF.alu, BRASS, { x: e * 0.094, y: 1.459, z: 0.004, rz: e * -0.3 });
  }
  // Behind: the fall of the collar, and a second layer over the shoulders against the rain, open below
  lay(piece(18, 3, (u, v, h) => body(lerp(-46, 226, u), lerp(1.392 + 0.02 * Math.abs(u * 2 - 1) ** 4, 1.452, v), h), (_u, v) => 0.0125 - 0.004 * v, [0.03, 0.1]), SURF.cloth, LIGHT).tint(worn);
  lay(piece(20, 5, (u, v, h) => chest(lerp(16, 164, u), lerp(1.262 - 0.022 * Math.sin(u * Math.PI), 1.41, v), h), (u, v) => 0.008 + 0.005 * (1 - v) * (0.6 + 0.4 * Math.sin(u * 19)), [0.03, 0.06]), SURF.cloth, COAT).tint(worn);
}
function button(s: Sculpt, x: number, y: number, z: number, ry: number) {
  const m = move(x, y, z).multiply(new THREE.Matrix4().makeRotationY(ry)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
  s.add(new THREE.CylinderGeometry(0.0098, 0.0104, 0.0055, 14), SURF.polymer, 0x2a1a12, m); s.add(new THREE.TorusGeometry(0.0078, 0.0016, 5, 14).rotateX(Math.PI / 2), SURF.polymer, 0x4a3122, m.clone().multiply(move(0, -0.0028, 0)));
}
function belt(s: Sculpt) {
  s.add(tube([[1.006, 0.168, 0.13], [1.011, 0.175, 0.137], [1.049, 0.172, 0.134], [1.054, 0.166, 0.128]], { seg: 32, square: 2.25, smooth: 1 }), SURF.leather, HIDE, {}, 50);
  s.box(SURF.alu, BRASS, 0.02, 1.03, -0.138, 0.054, 0.05, 0.007, { r: 0.003 }); s.box(SURF.leather, HIDE, 0.02, 1.03, -0.1405, 0.037, 0.033, 0.007, { r: 0.002 }); s.box(SURF.alu, BRASS, 0.012, 1.03, -0.1445, 0.0045, 0.034, 0.004, { r: 0.0016 });
  // The end of it, through a loop and hanging
  s.box(SURF.leather, HIDE, -0.055, 1.03, -0.134, 0.016, 0.052, 0.012, { r: 0.003, ry: 0.12 });
  s.add(outward(piece(3, 6, (u, v, h) => { const p = hips(-107 - (u - 0.5) * 11 - (1 - v) * 3, lerp(0.86, 1.012, v), h); return p; }, 0.014, [0.12, 0.04]), [0, 0.95, 0]), SURF.leather, HIDE, {}, 60);
  for (const e of [-1, 1]) s.box(SURF.cloth, LIGHT, e * 0.166, 1.03, 0.045, 0.012, 0.064, 0.014, { r: 0.003, ry: e * 0.3 });
}

// ---- Below the belt ---------------------------------------------------------
const hips = skinOf(SKIRT, 2.35);
/** Where the coat hangs: pleats that start small under the belt and open towards the hem, flatter in front and where the hands hang. */
const hang = (deg: number, y: number, out: number): V3 => {
  const a = deg * RAD, k = clamp((1.0 - y) / 0.6, 0, 1), flat = (1 - 0.72 * Math.max(0, -Math.sin(a)) ** 3) * (1 - 0.35 * Math.abs(Math.cos(a)) ** 4), p = pipes(a, y, 9, 1.4);
  return hips(deg, y - 0.009 * k * p * flat, out + pleat(y) * p * flat * k ** 0.3 + 0.0026 * Math.sin(a * 27 + Math.sin(a * 4) * 2) * Math.exp(-Math.max(0, 0.998 - y) / 0.045) * flat - 0.006 * smooth(0.965, 1.004, y));
};
/** The edge of the side that laps over, in degrees: straight down from the belt, a little to the side. */
const EDGE = (y: number) => -90 + (0.032 / ringAt(SKIRT, y)[1]) * 57 * 1.12;
function skirt(s: Sculpt) {
  // One piece of cloth wrapped once round, one end over the other. The last row turns in at the hem
  const ys = [0.445, 0.422, 0.43, 0.455, 0.5, 0.56, 0.62, 0.69, 0.76, 0.83, 0.89, 0.935, 0.965, 0.99, 1.012, 1.04], n = 84;
  const rows = ys.map((y, i) => Array.from({ length: n }, (_, j) => { const t = j < 2 ? j * 0.004 : 0.004 + ((j - 1) / (n - 2)) * 0.996; return hang(EDGE(y) - t * 372, y, (i ? 0 : -0.014) + (j ? 0.0085 * (1 - smooth(0, 0.16, t)) : 0) - 0.003 * smooth(0.85, 1, t)); }));
  s.add(outward(grid(rows, { caps: true }), [0, 0.75, 0]), SURF.cloth, COAT, {}, 80).tint((x, y, z, q) => { worn(x, y, z, q); q.multiplyScalar((1 - 0.45 * smooth(0.56 + 0.05 * Math.sin(Math.atan2(z, x) * 7), 0.44, y)) * (0.8 + 0.3 * clamp(pipes(Math.atan2(z, x), y, 9, 1.4), -1, 1) * smooth(0.98, 0.7, y))); });
  // Piping down the edge, buttons in two rows, flaps over the pockets, set at a slant for the hand
  s.add(piping([0.436, 0.5, 0.58, 0.67, 0.76, 0.85, 0.93, 1].map((y) => hang(EDGE(y) - 0.6, y, 0.0092))), SURF.leather, PIPING, {}, 80);
  for (const x of [-1, 1]) {
    const mid = -90 + x * 46; s.add(outward(piece(7, 3, (u, v, h) => hips(mid + (u - 0.5) * 32, 0.835 + v * 0.05 + x * (u - 0.5) * 0.03, h), (_u, v) => 0.0145 - 0.004 * v, [0.05, 0.12], 0.002), [0, 0.86, 0]), SURF.cloth, LIGHT, {}, 70).tint(worn);
    for (let i = 0; i < 2; i++) { const y = 0.95 - i * 0.12, deg = -90 + (x * 0.05 + 0.02) / ringAt(SKIRT, y)[1] * 62, [px, , pz] = hang(deg, y, 0.0105 - (x > 0 ? 0.006 : 0)); button(s, px, y, pz, -Math.atan2(px * 0.6, -pz)); }
  }
}

// ---- Arms -------------------------------------------------------------------
const SLEEVE: Ring[] = [[-0.525, 0.043, 0.0435], [-0.46, 0.0465, 0.0475], [-0.39, 0.0495, 0.0515], [-0.33, 0.0515, 0.0545, 0, 0.002], [-0.284, 0.052, 0.0565, 0, 0.004], [-0.23, 0.0525, 0.0565, 0, 0.002], [-0.14, 0.0565, 0.0605], [-0.06, 0.0595, 0.0645, 0.002, 0], [0.0, 0.055, 0.06, 0.006, 0], [0.036, 0.036, 0.044, 0.012, 0], [0.052, 0.012, 0.018, 0.016, 0]];
/** Cut in one piece from shoulder to wrist: creased inside the elbow, pushed up a little above the cuff. y runs down the arm, the elbow points to +z. */
function sleeve(s: Sculpt, e: number) {
  s.add(cloth(SLEEVE.map(([y, a, b, x = 0, z = 0]) => [y, a, b, -e * x, z] as Ring), { seg: 16, rows: 34, square: 2.1, seed: e > 0 ? 1 : 4, loose: 0.0035, caps: true, gathers: [{ y: -0.284, w: 0.055, amp: 0.017, step: 0.042, at: -90 }, { y: -0.18, w: 0.06, amp: 0.009, step: 0.07, at: 70 }, { y: -0.44, w: 0.05, amp: 0.010, step: 0.04 }, { y: -0.03, w: 0.04, amp: 0.006, step: 0.05, at: -90 }] }), SURF.cloth, COAT, {}, 80).tint(worn);
}
/** Turned back at the wrist, hollow, with a strap and its button. */
function cuff(s: Sculpt, e: number) {
  const at = (y: number, r: number, n = 24): V3[] => Array.from({ length: n }, (_, j) => { const a = (j / n) * Math.PI * 2, c = Math.cos(a), k = Math.sin(a), w = 1 + 0.018 * Math.sin(a * 3 + e) + 0.012 * Math.sin(a * 5 + y * 60); return [Math.sign(c) * Math.abs(c) ** 0.93 * r * w, y, Math.sign(k) * Math.abs(k) ** 0.93 * r * 1.02 * w]; });
  s.add(outward(grid([at(-0.44, 0.0465), at(-0.443, 0.0508), at(-0.452, 0.0522), at(-0.49, 0.0512), at(-0.524, 0.0492), at(-0.532, 0.0478), at(-0.5335, 0.0452), at(-0.529, 0.0424)], { ring: true }), [0, -0.49, 0]), SURF.cloth, LIGHT, {}, 60).tint(worn);
  s.add(new THREE.CylinderGeometry(0.0425, 0.0425, 0.05, 24, 1, true).translate(0, -0.504, 0).scale(-1, 1, 1), SURF.cloth, 0x0d1016); // The dark inside
  s.add(tube([[-0.503, 0.0512, 0.0522], [-0.502, 0.0534, 0.0545], [-0.4805, 0.0538, 0.055], [-0.4795, 0.0518, 0.053]], { seg: 24, square: 2.1, smooth: 1 }), SURF.cloth, COAT, {}, 50).tint(worn); // Strap
  if (e < 0) return terminal(s);
  const m = new THREE.Matrix4().makeRotationZ(-Math.PI / 2 * e); m.setPosition(e * 0.056, -0.491, 0.012); s.add(new THREE.CylinderGeometry(0.0085, 0.009, 0.005, 12), SURF.polymer, 0x2a1a12, m);
}
/** A small departure board strapped over the left cuff, on the back of the wrist: amber on black. */
function terminal(s: Sculpt) {
  const x = -0.0565, y = -0.4905; s.box(SURF.rubber, 0x1d2026, x, y, 0, 0.011, 0.04, 0.052, { r: 0.004 }); s.box(SURF.alu, 0x8b94a3, x - 0.0052, y, 0, 0.0045, 0.0365, 0.0475, { r: 0.002 }); s.box(SURF.glass, 0x06070a, x - 0.0072, y, 0, 0.002, 0.031, 0.042, { r: 0.0008 });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) if ((r * 3 + c) % 7 !== 5) s.box(SURF.glow, hdr('#ffb52e', r ? 0.4 : 1), x - 0.0084, y + 0.0105 - r * 0.007, -0.0125 + c * 0.0125, 0.0004, 0.0034, c === 1 ? 0.0105 : 0.0078, { r: 0.0001 });
}
const armShares = (n: 'L' | 'R') => (_x: number, y: number, _z: number, inv: THREE.Matrix4, v: THREE.Vector3): Shares => {
  const h = v.set(_x, y, _z).applyMatrix4(inv).y, body = smooth(0.0, 0.05, h), cap = (1 - body) * smooth(-0.13, -0.01, h), fore = smooth(-UPPER + 0.045, -UPPER - 0.045, h), low = smooth(-UPPER - 0.07, -UPPER - FORE + 0.05, h), arm = 1 - body - cap;
  return [[ID.chest, body], [ID[`cap${n}`], cap], [ID[`arm${n}`], arm * (1 - fore)], [ID[`fore${n}`], arm * fore * (1 - low)], [ID[`cuff${n}`], arm * fore * low]].filter(([, k]) => k > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 4) as Shares;
};

// ---- Scarf ------------------------------------------------------------------
/** Wool is darker where it folds away from the light, ribbed along its length, and never quite even. */
const knit: Tint = (x, y, z, q) => { q.multiplyScalar(0.86 + 0.09 * Math.sin(y * 420 + Math.atan2(z, x) * 5) + 0.1 * Math.sin(x * 60 + z * 47 + y * 31)); };
/** Two turns round the neck, each a wide cloth fallen into soft folds along its length. */
function scarf(s: Sculpt) {
  for (const [y0, R0, lean, seed, thick] of [[1.452, 0.094, 0.2, 0.4, 0.034], [1.497, 0.081, -0.2, 2.6, 0.03]]) {
    const m = DETAIL.lite ? 26 : 48, w = DETAIL.lite ? 10 : 18, mid = (a: number): V3 => { const R = R0 * (1 + 0.05 * Math.sin(a * 2 + seed)); return [Math.cos(a) * R * 1.02, y0 - Math.sin(a) * lean * R0 + 0.005 * Math.sin(a * 3 + seed), Math.sin(a) * R + 0.006]; };
    const row = (i: number) => { const a = (i / m) * Math.PI * 2, c = mid(a), fat = thick * (1 + 0.12 * Math.sin(a * 2 + seed * 2) + 0.07 * Math.sin(a * 5 + seed)); return Array.from({ length: w }, (_, j) => {
      const b = (j / w) * Math.PI * 2, fold = 0.17 * Math.sin(b * 3 + a * 1.5 + seed + 0.8 * Math.sin(a * 2)) + 0.07 * Math.sin(b * 5 - a * 3 + seed) + 0.03 * Math.sin(a * 13 + b * 2), out = Math.cos(b) * fat * 0.78 * (1 + fold), up = Math.sin(b) * fat * 1.12 * (1 + fold);
      return [c[0] + Math.cos(a) * out, c[1] + up, c[2] + Math.sin(a) * out] as V3; }); };
    const rows = Array.from({ length: m + 1 }, (_, i) => row(i % m)), g = grid(rows, { ring: true }), p = g.attributes.position, idx = g.index!.array, A = new THREE.Vector3().fromBufferAttribute(p, idx[0]), B = new THREE.Vector3().fromBufferAttribute(p, idx[1]).sub(A), C = new THREE.Vector3().fromBufferAttribute(p, idx[2]).sub(A);
    if (B.cross(C).dot(A.sub(new THREE.Vector3(...mid(0)))) < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    s.add(g, SURF.cloth, SCARF, {}, 100).tint(knit);
  }
}
/** The loose end, hanging from the neck over the chest: two long folds, a dark stripe, tassels. */
function scarfEnd(s: Sculpt) {
  const n = 16, long = 0.404, at = (v: number, u: number, back: number): V3 => {
    const half = lerp(0.027, 0.044, smooth(0, 0.35, v)), y = 1.462 - v * long, x = 0.018 + v * 0.016 + u * half + 0.004 * Math.sin(v * 9), wave = (0.0055 * Math.sin(u * 4.2 + v * 2.2) + 0.002 * Math.sin(u * 9 - v * 5)) * smooth(0, 0.25, v) + 0.003 * Math.sin(v * 13 + u);
    return [x, y, lerp(-0.086, Math.min(-0.118, front(x, Math.min(1.44, y)) - 0.03 - 0.004 * smooth(0.5, 1, v)), smooth(0.02, 0.08, v)) + wave + back];
  };
  const rows = Array.from({ length: 18 }, (_, i) => { const v = i / 17; return Array.from({ length: n }, (_, j) => (j < n / 2 ? at(v, -1 + (2 * j) / (n / 2 - 1), -0.004) : at(v, 1 - (2 * (j - n / 2)) / (n / 2 - 1), 0.004))); });
  s.add(outward(grid(rows, { ring: true, caps: true }), [0.03, 1.27, -0.14]), SURF.cloth, SCARF, {}, 75).tint((x, y, z, q) => { knit(x, y, z, q); const k = (1.462 - y) / long; if ((k > 0.82 && k < 0.87) || (k > 0.9 && k < 0.93)) q.multiplyScalar(0.3); });
  for (let i = 0; i < 9; i++) { const u = -0.94 + i * 0.235, [x, y, z] = at(1, u, 0); s.add(cord([[x, y + 0.006, z], [x + 0.002 * Math.sin(i * 5), y - 0.018, z - 0.001], [x + 0.004 * Math.sin(i * 3.3), y - 0.04 - 0.005 * Math.sin(i * 7), z - 0.001]], [0.0038, 0.0032, 0.0016], { seg: 5, smooth: 1 }), SURF.cloth, SCARF, {}, 80); }
}

// ---- Legs -------------------------------------------------------------------
function leg(s: Sculpt, e: number) {
  s.base = move(e * APART, 0, 0);
  s.add(cloth([[0.13, 0.05, 0.056, 0, 0.006], [0.19, 0.058, 0.064, 0, 0.008], [0.27, 0.058, 0.066, 0, 0.012], [0.36, 0.062, 0.071, 0, 0.012], [0.45, 0.06, 0.068, 0, 0.002], [0.56, 0.064, 0.072], [0.68, 0.072, 0.08]], { seg: 14, rows: 16, seed: e, loose: 0.004, caps: true, gathers: [{ y: 0.2, w: 0.045, amp: 0.012, step: 0.035 }, { y: 0.44, w: 0.05, amp: 0.012, step: 0.04, at: 90 }] }), SURF.cloth, TROUSER, {}, 80);
}
function shoe(s: Sculpt, e: number) {
  s.base = move(e * APART, ANKLE, 0).multiply(new THREE.Matrix4().makeRotationY(-e * 0.16)); boot(s, e, HIDE, { trim: 0x1d1410, wide: 0.92 });
  s.add(tube([[0.05, 0.05, 0.058, 0, 0.002], [0.056, 0.054, 0.062, 0, 0.003], [0.082, 0.054, 0.062, 0, 0.005], [0.088, 0.05, 0.058, 0, 0.005]], { seg: 16, smooth: 1 }), SURF.leather, HIDE, {}, 60);
}

let made: THREE.BufferGeometry | null = null;
/** The whole outfit. Made once and shared. */
export function outfit(): THREE.BufferGeometry {
  if (made) return made;
  const parts: Panel[] = [], part = (region: string, pull: Panel['pull'], f: (s: Sculpt) => void, base?: THREE.Matrix4) => { const s = new Sculpt(); s.base = base ?? null; f(s); parts.push({ region, s, pull }); }, bind = binding();
  part('body', (x, y) => { const up = smooth(1.02, 1.12, y), side = 0.6 * smooth(0.1, 0.17, Math.abs(x)) * smooth(1.28, 1.4, y); return [[ID.hips, 1 - up], [ID.chest, up * (1 - side)], [ID[x < 0 ? 'capL' : 'capR'], up * side]]; }, torso);
  part('body', [[ID.hips, 1]], belt); part('body', (_x, y) => mix('hips', 'hem', swinging(y)), skirt);
  part('body', [[ID.chest, 1]], scarf); part('tail', (_x, y) => { const k = smooth(1.42, 1.38, y), t = smooth(1.34, 1.14, y); return [[ID.chest, 1 - k], [ID.tail, k * (1 - t)], [ID.tip, k * t]]; }, scarfEnd);
  for (const [n, e] of [['L', -1], ['R', 1]] as const) {
    const inv = bind[`arm${n}`].clone().invert(), v = new THREE.Vector3(), share = armShares(n);
    part('arm' + n, (x, y, z) => share(x, y, z, inv, v), (s) => sleeve(s, e), bind[`arm${n}`]); part('arm' + n, [[ID[`cuff${n}`], 1]], (s) => cuff(s, e), bind[`arm${n}`]);
    part('leg' + n, (_x, y) => (y > 0.3 ? mix(`shin${n}`, `thigh${n}`, smooth(KNEE - 0.06, KNEE + 0.06, y)) : mix(`foot${n}`, `shin${n}`, smooth(0.1, 0.18, y))), (s) => leg(s, e)); part('leg' + n, [[ID[`foot${n}`], 1]], (s) => shoe(s, e));
  }
  return (made = stitch(parts));
}
