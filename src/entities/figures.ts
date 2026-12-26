import * as THREE from 'three';
import { hdr, type Materials } from '../world/materials';
import { SURF, Sculpt, bevelBox, plate, tube, type Ring, type V3 } from '../world/sculpt';

/**
 * People. Everyone is 1.8 m tall, looks along -z, and is made of seven joined parts:
 * torso (with arms and gun), head, two thighs, two shins. Enemy.ts moves the joints.
 */
export const HIP = 0.94, NECK = 0.58, KNEE = 0.44;
type RGB = THREE.ColorRepresentation;

export interface Look {
  skin: number; hair: number; plate: number; plate2: number; cloth: number; cloth2: number;
  /** Colour of visor and small lamps: how you spot them in the dark. */
  eye: string;
  head: 'visor' | 'mask' | 'cap' | 'heavy';
  bulk: number;
}

export const GUARDS: Look[] = [
  { skin: 0xb98463, hair: 0x15110f, plate: 0xb9c1ce, plate2: 0x5d6778, cloth: 0x2f3848, cloth2: 0x181c25, eye: '#ff0d18', head: 'visor', bulk: 1.03 },
  { skin: 0xe0b08e, hair: 0x2a1c14, plate: 0x727d90, plate2: 0x3e4655, cloth: 0x3a3e46, cloth2: 0x1a1d23, eye: '#ff0d18', head: 'mask', bulk: 1.03 },
  { skin: 0x8a5a3e, hair: 0x0e0c0c, plate: 0xaeb7c6, plate2: 0x2c4a86, cloth: 0x2b374b, cloth2: 0x141a26, eye: '#ff0d18', head: 'cap', bulk: 1 },
];
export const HEAVY: Look = { skin: 0xc09070, hair: 0x111111, plate: 0x4a515f, plate2: 0x2e333e, cloth: 0x2a2e38, cloth2: 0x15171d, eye: '#ffb020', head: 'heavy', bulk: 1.22 };

/** A bare head, origin at the base of the neck, face towards -z. */
export function face(s: Sculpt, skin: RGB, o: { hair?: RGB; brow?: RGB; lips?: RGB } = {}) {
  const c = new THREE.Color(skin), dark = c.clone().multiplyScalar(0.62), brow = o.brow ?? 0x1a1310;
  s.add(tube([[-0.06, 0.062, 0.062, 0, 0.012], [0.03, 0.053, 0.056, 0, 0.012], [0.075, 0.054, 0.062, 0, 0.006]], { seg: 14 }), SURF.skin, c, {}, 80);
  s.add(tube([[0.032, 0.022, 0.02, 0, -0.062], [0.045, 0.044, 0.046, 0, -0.045], [0.07, 0.057, 0.07, 0, -0.022], [0.105, 0.066, 0.084, 0, -0.008], [0.145, 0.0725, 0.092, 0, 0], [0.185, 0.0735, 0.097, 0, 0.004], [0.225, 0.074, 0.099, 0, 0.007], [0.26, 0.064, 0.086, 0, 0.012], [0.285, 0.04, 0.056, 0, 0.014], [0.294, 0.008, 0.012, 0, 0.014]], { seg: 18, square: 2.25 }), SURF.skin, c, {}, 80);
  s.add(tube([[0.112, 0.016, 0.014, 0, -0.092], [0.122, 0.0175, 0.02, 0, -0.094], [0.15, 0.0095, 0.014, 0, -0.091], [0.182, 0.008, 0.008, 0, -0.088]], { seg: 8 }), SURF.skin, c, {}, 80); // Nose
  s.add(bevelBox(0.044, 0.009, 0.012, 0.004), SURF.skin, o.lips ?? dark, { y: 0.0875, z: -0.0885 }); s.add(bevelBox(0.036, 0.008, 0.012, 0.0035), SURF.skin, c.clone().multiplyScalar(0.85), { y: 0.0785, z: -0.086 });
  for (const e of [-1, 1]) {
    s.ball(SURF.skin, dark, e * 0.0305, 0.171, -0.083, 0.0185, 0.0125, 0.011, 10); s.ball(SURF.leather, 0xcfd2d4, e * 0.0305, 0.17, -0.0862, 0.0125, 0.0075, 0.0095, 10); s.ball(SURF.glass, 0x1c120c, e * 0.0305, 0.17, -0.0915, 0.0058, 0.006, 0.005, 8);
    s.add(bevelBox(0.036, 0.0075, 0.012, 0.0035), SURF.cloth, brow, { x: e * 0.032, y: 0.1905, z: -0.0895, rz: e * -0.1, ry: e * -0.25 });
    s.ball(SURF.skin, c, e * 0.0755, 0.158, 0.012, 0.011, 0.027, 0.018, 10); s.ball(SURF.skin, dark, e * 0.083, 0.158, 0.008, 0.005, 0.016, 0.009, 8);
  }
  if (o.hair !== undefined) s.add(tube([[0.12, 0.066, 0.05, 0, 0.055], [0.16, 0.0785, 0.078, 0, 0.032], [0.2, 0.081, 0.09, 0, 0.022], [0.228, 0.0815, 0.106, 0, 0.007], [0.262, 0.072, 0.097, 0, 0.01], [0.293, 0.048, 0.068, 0, 0.012], [0.305, 0.01, 0.015, 0, 0.012]], { seg: 20, folds: 0.025, square: 2.2 }), SURF.cloth, o.hair, {}, 35);
}

/** A closed gloved hand around something that runs along z. `side` is 1 for the right hand. */
export function fist(s: Sculpt, at: V3, side: number, glove: RGB, guard: RGB | null, o: { rx?: number; ry?: number; rz?: number; size?: number } = {}) {
  const old = s.base, k = o.size ?? 1, m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), new THREE.Vector3(k, k, k));
  s.base = old ? old.clone().multiply(m) : m;
  s.box(SURF.leather, glove, side * 0.022, -0.012, 0.004, 0.034, 0.088, 0.082, { r: 0.014 }); // Palm
  for (let i = 0; i < 4; i++) { // Fingers: over the knuckle, then back round the grip
    const y = 0.024 - i * 0.0215, z = -0.034 + Math.abs(i - 1.2) * 0.003;
    s.limb(SURF.leather, glove, [side * 0.03, y, z + 0.012], [side * 0.006, y - 0.001, z - 0.022], [[-0.2, 0.0095, 0.0095], [0.5, 0.0112, 0.0112], [1.1, 0.0095, 0.0095]], { seg: 8, smooth: 1 });
    s.limb(SURF.leather, glove, [side * 0.008, y - 0.001, z - 0.022], [side * -0.024, y - 0.002, z - 0.006], [[-0.15, 0.0098, 0.0098], [0.6, 0.0098, 0.0098], [1.1, 0.006, 0.006]], { seg: 8, smooth: 1 });
    if (guard !== null) s.add(bevelBox(0.02, 0.017, 0.016, 0.005), SURF.satin, guard, { x: side * 0.036, y, z: z + 0.014 });
  }
  s.limb(SURF.leather, glove, [side * 0.018, 0.03, 0.02], [side * -0.018, 0.034, -0.012], [[-0.2, 0.013, 0.013], [0.5, 0.0118, 0.0118], [1.1, 0.008, 0.008]], { seg: 8, smooth: 1 }); // Thumb
  s.limb(SURF.leather, glove, [side * 0.02, -0.02, 0.03], [side * 0.022, -0.03, 0.075], [[0, 0.028, 0.034], [0.5, 0.03, 0.033], [1, 0.034, 0.036]], { seg: 10, smooth: 1 }); // Wrist
  s.base = old;
}

function rifle(s: Sculpt, l: Look) {
  const steel = 0x23272f, big = l.head === 'heavy';
  s.box(SURF.satin, steel, 0.03, 0.255, -0.36, 0.048, 0.078, 0.32, { r: 0.01 }); s.box(SURF.satin, 0x32373f, 0.03, 0.262, -0.58, 0.044, 0.056, 0.2, { r: 0.012 });
  for (let i = 0; i < 4; i++) for (const e of [-1, 1]) s.box(SURF.rubber, 0x07080a, 0.03 + e * 0.022, 0.264, -0.52 - i * 0.04, 0.004, 0.022, 0.024, { r: 0.001 });
  s.rod(SURF.metal, 0x4a505b, 0.03, 0.264, -0.75, 0.0105, 0.2, { axis: 'z', seg: 10 }); s.rod(SURF.metal, 0x1a1d22, 0.03, 0.264, -0.86, 0.017, 0.07, { axis: 'z', seg: 10 });
  s.box(SURF.rubber, 0x101216, 0.03, 0.235, -0.12, 0.036, 0.085, 0.17, { r: 0.014 }); s.box(SURF.rubber, 0x101216, 0.03, 0.18, -0.265, 0.034, 0.1, 0.042, { rx: 0.3, r: 0.01 });
  s.box(SURF.satin, 0x2c3038, 0.03, 0.165, -0.4, 0.027, 0.16, 0.055, { rx: -0.18, r: 0.008 });
  s.box(SURF.satin, 0x15181d, 0.03, 0.304, -0.38, 0.026, 0.018, 0.26, { r: 0.004 }); s.rod(SURF.satin, 0x15181d, 0.03, 0.332, -0.36, 0.02, 0.09, { axis: 'z', seg: 12 }); s.rod(SURF.glow, hdr(l.eye, 1.6), 0.03, 0.332, -0.406, 0.014, 0.004, { axis: 'z', seg: 10 });
  if (big) { s.rod(SURF.metal, 0x3d434e, 0.03, 0.16, -0.44, 0.1, 0.09, { axis: 'x', seg: 18 }); s.rod(SURF.satin, 0xffb020, 0.03, 0.16, -0.44, 0.05, 0.094, { axis: 'x', seg: 12 }); s.rod(SURF.metal, 0x30343d, 0.03, 0.264, -0.68, 0.032, 0.22, { axis: 'z', seg: 12 }); }
}

const BLUE = 0x1f55c8;

function torso(l: Look): Sculpt {
  const s = new Sculpt(), w = l.bulk, d = l.bulk, big = l.head === 'heavy', glow = hdr(l.eye, 2.6);
  const body: Ring[] = [[-0.1, 0.12, 0.1], [-0.04, 0.158, 0.115], [0.03, 0.16, 0.115], [0.1, 0.142, 0.103], [0.18, 0.15, 0.108], [0.28, 0.182, 0.126], [0.38, 0.203, 0.134], [0.465, 0.205, 0.124], [0.525, 0.165, 0.102], [0.565, 0.095, 0.082, 0, 0.008], [0.595, 0.066, 0.068, 0, 0.01], [0.65, 0.06, 0.064, 0, 0.012]];
  const ring = (from: number, to: number, k = 1): Ring[] => body.filter(([y]) => y >= from && y <= to).map(([y, x, z, a, b]) => [y, x * w * k, z * d * k, a ?? 0, b ?? 0]);
  s.add(tube(ring(-1, 1), { seg: 24, square: 2.35, folds: 0.022 }), SURF.cloth, l.cloth, {}, 70);
  // Ribbed under-armour shows at the flanks, between the plates
  for (let i = 0; i < 7; i++) { const y = 0.115 + i * 0.03; s.add(tube([[y, 0.149 * w + i * 0.006, 0.108 * d + i * 0.003], [y + 0.011, 0.156 * w + i * 0.006, 0.113 * d + i * 0.003], [y + 0.022, 0.149 * w + i * 0.006, 0.108 * d + i * 0.003]], { seg: 22, square: 2.5, smooth: 1 }), SURF.rubber, 0x14161b, {}, 50); }

  // Breastplate in two halves around a lit core, belly bands below, a raised collar above
  const chest: Ring[] = [[0.255, 0.18 * w, 0.128 * d], [0.31, 0.196 * w, 0.137 * d], [0.39, 0.208 * w, 0.142 * d], [0.47, 0.2 * w, 0.13 * d], [0.505, 0.176 * w, 0.115 * d]];
  for (const e of [-1, 1]) {
    s.add(plate(chest, -90 + e * 39, [30, 33], 0.018, { square: 2.7 }), SURF.armour, l.plate, {}, 34);
    s.add(plate(chest.slice(1, 4), -90 + e * 43, [17, 20], 0.027, { square: 2.7 }), SURF.armour, l.plate2, {}, 34);
    s.add(plate([[0.44, 0.2 * w, 0.133 * d], [0.462, 0.199 * w, 0.13 * d]], -90 + e * 38, [20, 20], 0.0225, { square: 2.7, ny: 1 }), SURF.satin, 0x0e1014, {}, 34);
  }
  s.add(plate([[0.27, 0.183 * w, 0.129 * d], [0.39, 0.206 * w, 0.141 * d], [0.49, 0.186 * w, 0.121 * d]], -90, [7, 8], 0.012, { square: 2.7, nx: 4 }), SURF.satin, 0x101318, {}, 34);
  s.box(SURF.glow, glow, 0, 0.385, -0.1555 * d, 0.012, 0.085, 0.006, { r: 0.002 }); for (const y of [0.33, 0.44]) s.box(SURF.satin, 0x596272, 0, y, -0.151 * d, 0.026, 0.012, 0.012, { r: 0.003 });
  for (let i = 0; i < 3; i++) s.add(plate([[0.108 + i * 0.049, (0.146 + i * 0.008) * w, (0.107 + i * 0.006) * d], [0.15 + i * 0.049, (0.152 + i * 0.008) * w, (0.111 + i * 0.006) * d]], -90, [44 + i * 4, 48 + i * 4], 0.014, { square: 2.6, ny: 2 }), SURF.armour, i % 2 ? l.plate2 : l.plate, {}, 34);
  // Blue Orison flash and a stencilled number
  s.add(plate([[0.345, 0.203 * w, 0.14 * d], [0.375, 0.207 * w, 0.142 * d]], -132, [9, 9], 0.0295, { square: 2.7, ny: 1, nx: 4 }), SURF.satin, BLUE, {}, 34);
  for (let i = 0; i < 3; i++) s.box(SURF.satin, 0xe8ecf2, 0.075 * w + i * 0.017, 0.355, -0.1665 * d + i * 0.0018, 0.009, 0.024, 0.004, { ry: -0.35, r: 0.001 });

  // Back: plate, spine, and a pack with vents, cells and an aerial
  const back: Ring[] = [[0.2, 0.158 * w, 0.114 * d], [0.31, 0.196 * w, 0.137 * d], [0.4, 0.208 * w, 0.142 * d], [0.5, 0.182 * w, 0.118 * d]];
  s.add(plate(back, 90, [42, 60], 0.016, { square: 2.7 }), SURF.armour, l.plate, {}, 34);
  for (let i = 0; i < 4; i++) s.box(SURF.satin, 0x1a1d24, 0, 0.1 + i * 0.036, (0.121 + i * 0.004) * d, 0.052, 0.027, 0.03, { r: 0.008 });
  if (!big) {
    s.box(SURF.satin, 0x232833, 0, 0.355, 0.192 * d, 0.235 * w, 0.235, 0.085, { r: 0.026 }); s.box(SURF.armour, l.plate2, 0, 0.415, 0.235 * d, 0.2 * w, 0.088, 0.03, { r: 0.012 }); s.box(SURF.armour, l.plate, 0, 0.292, 0.236 * d, 0.13 * w, 0.075, 0.024, { r: 0.01 });
    s.box(SURF.glow, hdr(l.eye, 1.7), 0, 0.415, 0.2525 * d, 0.105, 0.009, 0.004, { r: 0.002 });
    for (const e of [-1, 1]) { s.rod(SURF.metal, 0x5a6372, e * 0.094 * w, 0.31, 0.228 * d, 0.024, 0.13, { seg: 14 }); s.rod(SURF.satin, 0x111318, e * 0.094 * w, 0.38, 0.228 * d, 0.019, 0.02, { seg: 12 }); s.rod(SURF.satin, BLUE, e * 0.094 * w, 0.3, 0.228 * d, 0.0246, 0.016, { seg: 14 }); s.limb(SURF.rubber, 0x0b0c0f, [e * 0.094 * w, 0.39, 0.228 * d], [e * 0.13 * w, 0.5, 0.07 * d], [[0, 0.008, 0.008], [0.5, 0.008, 0.008, 0, 0.03], [1, 0.008, 0.008]], { seg: 8, smooth: 3 }); }
    for (let i = 0; i < 4; i++) s.box(SURF.rubber, 0x07080a, 0, 0.268 + i * 0.015, 0.2485 * d, 0.09, 0.006, 0.004, { r: 0.001 });
    s.rod(SURF.rubber, 0x08090b, -0.088 * w, 0.57, 0.2 * d, 0.0035, 0.24, { seg: 6 }); s.ball(SURF.glow, hdr(l.eye, 1.5), -0.088 * w, 0.692, 0.2 * d, 0.006, 0.006, 0.006, 8);
  }
  // Collar
  s.add(tube([[0.53, 0.112 * w, 0.1 * d, 0, 0.004], [0.57, 0.092, 0.092, 0, 0.008], [0.612, 0.08, 0.084, 0, 0.012]], { seg: 18, smooth: 1 }), SURF.cloth, l.cloth2, {}, 50);
  if (!big) for (const e of [-1, 1]) s.add(plate([[0.505, 0.146 * w, 0.112 * d, 0, 0.002], [0.55, 0.115 * w, 0.102 * d, 0, 0.004], [0.6, 0.098, 0.1, 0, 0.008]], -90 + e * 84, [62, 50], 0.008, { square: 2.3 }), SURF.armour, l.plate2, {}, 34);

  // Belt with pouches, and hip plates
  s.add(tube([[0.035, 0.171 * w, 0.127 * d], [0.055, 0.176 * w, 0.131 * d], [0.095, 0.162 * w, 0.121 * d]], { seg: 24, square: 2.4, smooth: 1 }), SURF.leather, 0x14161a, {}, 50); s.box(SURF.metal, 0x8b919c, 0, 0.066, -0.133 * d, 0.056, 0.038, 0.016, { r: 0.006 }); s.box(SURF.glow, hdr(l.eye, 1.1), 0, 0.066, -0.1425 * d, 0.024, 0.005, 0.002, { r: 0.001 });
  for (const [px, pz, pw, ry] of [[-0.1, -0.113, 0.055, 0.35], [0.1, -0.113, 0.055, -0.35], [0.168, 0.05, 0.06, -1.5], [-0.168, 0.05, 0.075, 1.5], [0.07, 0.122, 0.07, 0.2], [-0.07, 0.122, 0.08, -0.2]]) {
    s.box(SURF.cloth, l.cloth2, px * w, 0.066, pz * d, pw, 0.088, 0.046, { ry, r: 0.012 }); s.box(SURF.leather, 0x23262e, px * w, 0.098, pz * d, pw + 0.006, 0.03, 0.053, { ry, r: 0.009 }); s.box(SURF.metal, 0x747c8a, px * w * 1.1, 0.086, pz * d * 1.19, 0.012, 0.014, 0.008, { ry, r: 0.002 });
  }
  for (const e of [-1, 1]) s.add(plate([[-0.115, 0.172 * w, 0.134 * d], [-0.04, 0.178 * w, 0.132 * d], [0.03, 0.17 * w, 0.126 * d]], -90 + e * 62, [15, 25], 0.012, { square: 2.4 }), SURF.armour, l.plate, {}, 34);

  if (big) {
    // Blast collar, slab chest and a power pack with cooling cells
    s.add(tube([[0.48, 0.2, 0.165], [0.56, 0.182, 0.162, 0, 0.01], [0.64, 0.152, 0.152, 0, 0.02]], { seg: 22, square: 2.6, smooth: 1 }), SURF.armour, l.plate, {}, 40); s.add(tube([[0.632, 0.156, 0.156, 0, 0.02], [0.648, 0.158, 0.158, 0, 0.02], [0.652, 0.14, 0.14, 0, 0.02]], { seg: 22, square: 2.6, smooth: 1 }), SURF.satin, 0x14161b, {}, 40);
    s.box(SURF.armour, l.plate, 0, 0.375, -0.158 * d, 0.27, 0.15, 0.045, { r: 0.022, rx: 0.06 }); for (const e of [-1, 1]) for (let i = 0; i < 3; i++) s.box(SURF.glow, hdr('#ffb020', 1.6), e * 0.075, 0.345 + i * 0.03, -0.1815 * d, 0.07, 0.007, 0.005, { r: 0.002 });
    s.box(SURF.satin, 0x232731, 0, 0.32, 0.225 * d, 0.36, 0.38, 0.13, { r: 0.04 }); s.box(SURF.armour, l.plate, 0, 0.42, 0.285 * d, 0.24, 0.14, 0.05, { r: 0.02 });
    for (const e of [-1, 1]) { s.rod(SURF.metal, 0x596070, e * 0.115, 0.33, 0.315 * d, 0.05, 0.34, { seg: 16 }); for (const y of [0.21, 0.33, 0.45]) s.rod(SURF.glow, hdr('#ffb020', 1.5), e * 0.115, y, 0.315 * d, 0.0512, 0.014, { seg: 16 }); s.rod(SURF.satin, 0x15171c, e * 0.115, 0.51, 0.315 * d, 0.034, 0.03, { seg: 14 }); s.limb(SURF.rubber, 0x0b0c0f, [e * 0.115, 0.52, 0.315 * d], [e * 0.1, 0.6, 0.12], [[0, 0.016, 0.016], [0.5, 0.016, 0.016, 0, 0.04], [1, 0.016, 0.016]], { seg: 8, smooth: 3, folds: 0.1 }); }
    for (let i = 0; i < 3; i++) s.add(plate([[-0.17 + i * 0.062, 0.17 * w, 0.13 * d], [-0.115 + i * 0.062, 0.176 * w, 0.134 * d]], -90, [28 + i * 3, 30 + i * 3], 0.014 + i * 0.004, { square: 2.6, ny: 2 }), SURF.armour, i % 2 ? l.plate2 : l.plate, {}, 34);
  }
  rifle(s, l);

  // Arms: right hand on the grip, left hand under the barrel
  for (const [e, elbow, hand] of [[1, [0.315, 0.2, -0.02], [0.07, 0.185, -0.235]], [-1, [-0.25, 0.165, -0.22], [0.0, 0.215, -0.55]]] as [number, V3, V3][]) {
    const sh: V3 = [e * 0.2 * w, 0.462, 0.0], el: V3 = [elbow[0] * w, elbow[1], elbow[2]];
    s.limb(SURF.cloth, l.cloth, sh, el, [[-0.12, 0.05 * w, 0.05 * w], [0.05, 0.066 * w, 0.064 * w], [0.35, 0.059 * w, 0.061 * w], [0.75, 0.049 * w, 0.051 * w], [1.03, 0.046 * w, 0.047 * w]], { seg: 14, folds: 0.055, seed: e });
    s.limb(SURF.cloth, l.cloth, el, hand, [[-0.08, 0.044 * w, 0.044 * w], [0.12, 0.052 * w, 0.05 * w], [0.4, 0.047 * w, 0.046 * w], [0.85, 0.034 * w, 0.034 * w]], { seg: 14, folds: 0.05, seed: e + 4 });
    // Forearm guard: a closed sleeve with a raised ridge and a lit slot, and a cup over the elbow
    s.limb(SURF.satin, 0x1b1f27, el, hand, [[0.2, 0.055 * w, 0.054 * w], [0.3, 0.058 * w, 0.056 * w], [0.72, 0.045 * w, 0.045 * w]], { seg: 14, square: 2.6, smooth: 1 });
    const from = new THREE.Vector3(...el), dir = new THREE.Vector3(...hand).sub(from), len = dir.length(), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const along = new THREE.Matrix4().compose(from, turn, new THREE.Vector3(1, 1, 1)), up = Math.atan2(...((v) => [v.z, v.x] as const)(new THREE.Vector3(e * 0.55, 0.85, 0).applyQuaternion(turn.clone().invert()))) * 180 / Math.PI;
    s.add(plate([[len * 0.16, 0.055 * w, 0.054 * w], [len * 0.32, 0.06 * w, 0.058 * w], [len * 0.74, 0.046 * w, 0.046 * w]], up, [78, 62], 0.007, { square: 2.6 }), SURF.armour, l.plate, along, 34);
    s.add(plate([[len * 0.26, 0.059 * w, 0.057 * w], [len * 0.62, 0.05 * w, 0.049 * w]], up, [24, 20], 0.014, { square: 2.6, nx: 5 }), SURF.armour, l.plate2, along, 34);
    s.add(plate([[len * 0.34, 0.058 * w, 0.056 * w], [len * 0.52, 0.053 * w, 0.052 * w]], up, [5, 5], 0.0155, { square: 2.6, nx: 2, ny: 1, edge: 0.002 }), SURF.glow, hdr(l.eye, 1.3), along, 34);
    s.ball(SURF.armour, l.plate2, el[0], el[1], el[2] + 0.01, 0.054 * w, 0.054 * w, 0.05 * w, 12);
    // Shoulder: three plates that overlap like tiles, on a dark cap
    s.base = new THREE.Matrix4().makeTranslation(e * 0.222 * w, 0.455, 0).multiply(new THREE.Matrix4().makeRotationZ(e * 0.3));
    const side = e > 0 ? 0 : 180, o = { square: 2.7, nx: 12 };
    s.add(tube([[-0.09, 0.062 * w, 0.07 * w], [0, 0.066 * w, 0.076 * w], [0.04, 0.045 * w, 0.055 * w], [0.052, 0.012, 0.015]], { seg: 16, square: 2.5 }), SURF.satin, 0x1b1f27, {}, 50);
    s.add(plate([[-0.13, 0.066 * w, 0.074 * w], [-0.075, 0.071 * w, 0.08 * w]], side, [66, 86], 0.007, { ...o, ny: 2 }), SURF.armour, l.plate2, {}, 34);
    s.add(plate([[-0.09, 0.07 * w, 0.079 * w], [-0.03, 0.074 * w, 0.085 * w]], side, [80, 96], 0.012, { ...o, ny: 2 }), SURF.armour, l.plate, {}, 34);
    s.add(plate([[-0.045, 0.074 * w, 0.085 * w], [0.012, 0.07 * w, 0.082 * w], [0.05, 0.044 * w, 0.056 * w]], side, [92, 104], 0.017, o), SURF.armour, l.plate, {}, 34);
    s.add(plate([[-0.034, 0.075 * w, 0.086 * w], [0.004, 0.072 * w, 0.084 * w]], side, [22, 22], 0.0205, { ...o, nx: 5, ny: 1 }), SURF.satin, e < 0 ? BLUE : 0x15181e, {}, 34);
    s.base = null;
    fist(s, hand, e, 0x1a1c21, l.plate2, e > 0 ? { rx: -0.1, ry: 0.15, size: 1.12 } : { rx: 0.1, rz: -1.1, size: 1.12 });
  }
  return s;
}

function headOf(l: Look): Sculpt {
  const s = new Sculpt(), glow = hdr(l.eye, 2.2), front = -90;
  // The inside of every helmet: dark, close to the skull, so gaps between plates look deep
  const skull: Ring[] = [[0.02, 0.07, 0.082, 0, 0.004], [0.08, 0.084, 0.1], [0.15, 0.09, 0.112], [0.22, 0.09, 0.114, 0, 0.004], [0.27, 0.077, 0.1, 0, 0.01], [0.3, 0.052, 0.068, 0, 0.014], [0.312, 0.01, 0.012, 0, 0.014]];
  if (l.head === 'heavy') {
    s.add(tube([[-0.02, 0.095, 0.1, 0, 0.01], [0.04, 0.11, 0.122], [0.12, 0.12, 0.137], [0.2, 0.121, 0.139], [0.27, 0.106, 0.122, 0, 0.008], [0.315, 0.062, 0.077, 0, 0.012], [0.326, 0.01, 0.01, 0, 0.012]], { seg: 26, square: 2.9 }), SURF.armour, l.plate2, {}, 50);
    // Brow, cheeks and crown as separate slabs, with a slot of light between them
    s.add(plate([[0.205, 0.121, 0.139], [0.255, 0.112, 0.128, 0, 0.005], [0.3, 0.08, 0.096, 0, 0.01]], front, [64, 40], 0.013, { square: 2.9 }), SURF.armour, l.plate, {}, 34);
    for (const e of [-1, 1]) s.add(plate([[0.0, 0.1, 0.108], [0.06, 0.113, 0.127], [0.138, 0.121, 0.138]], front + e * 46, [26, 34], 0.014, { square: 2.9 }), SURF.armour, l.plate, {}, 34);
    s.add(plate([[0.14, 0.12, 0.137], [0.205, 0.121, 0.139]], front, [58, 58], 0.004, { square: 2.9 }), SURF.glass, 0x090a0d, {}, 34); s.add(plate([[0.164, 0.121, 0.139], [0.18, 0.121, 0.139]], front, [46, 46], 0.006, { square: 2.9, ny: 1, edge: 0.002 }), SURF.glow, glow, {}, 34);
    s.add(plate([[0.05, 0.111, 0.124], [0.2, 0.121, 0.139], [0.29, 0.09, 0.106, 0, 0.008]], 90, [70, 50], 0.01, { square: 2.9 }), SURF.armour, l.plate, {}, 34);
    for (let i = 0; i < 4; i++) s.box(SURF.rubber, 0x060709, 0, 0.045 + i * 0.019, -0.142 + i * -0.0028, 0.055, 0.008, 0.01, { r: 0.002 });
    for (const e of [-1, 1]) { s.rod(SURF.satin, 0x15171c, e * 0.128, 0.155, 0.01, 0.046, 0.034, { axis: 'x', seg: 18 }); s.rod(SURF.metal, 0x6b717d, e * 0.147, 0.155, 0.01, 0.026, 0.008, { axis: 'x', seg: 16 }); s.rod(SURF.glow, hdr('#ffb020', 1.4), e * 0.151, 0.155, 0.01, 0.009, 0.003, { axis: 'x', seg: 10 }); s.rod(SURF.satin, 0x15171c, e * 0.06, 0.05, -0.138, 0.027, 0.045, { axis: 'z', seg: 14 }); s.rod(SURF.metal, 0x596070, e * 0.06, 0.05, -0.162, 0.019, 0.005, { axis: 'z', seg: 12 }); s.limb(SURF.rubber, 0x0b0c0f, [e * 0.065, 0.045, -0.13], [e * 0.13, -0.06, 0.05], [[0, 0.016, 0.016], [0.5, 0.017, 0.017, e * 0.02, 0], [1, 0.016, 0.016]], { seg: 8, folds: 0.12 }); }
    return s;
  }
  if (l.head === 'cap') {
    face(s, l.skin, { hair: l.hair });
    s.add(tube([[0.212, 0.0835, 0.108, 0, 0.007], [0.245, 0.086, 0.112, 0, 0.008], [0.285, 0.08, 0.104, 0, 0.012], [0.312, 0.052, 0.068, 0, 0.014], [0.319, 0.008, 0.01, 0, 0.014]], { seg: 24 }), SURF.cloth, l.cloth2, {}, 45); for (let i = 0; i < 3; i++) s.limb(SURF.cloth, 0x0c0f16, [Math.sin(i * 1.05 - 1.05) * 0.086, 0.215, 0.008 - Math.cos(i * 1.05 - 1.05) * 0.1], [0, 0.319, 0.014], [[0, 0.0016, 0.0016], [0.5, 0.0016, 0.0016, 0, -0.012], [1, 0.0016, 0.0016]], { seg: 5, smooth: 3 });
    s.add(tube([[0.214, 0.066, 0.06, 0, -0.118], [0.224, 0.066, 0.06, 0, -0.114]], { seg: 20, smooth: 1, square: 2.4 }), SURF.cloth, l.cloth2, { rx: -0.04 }, 45); s.box(SURF.satin, BLUE, 0, 0.258, -0.106, 0.05, 0.026, 0.008, { r: 0.003 });
    // Aiming glass over one eye, on a headset
    s.box(SURF.satin, 0x15171c, 0.052, 0.195, -0.105, 0.05, 0.01, 0.03, { r: 0.004 }); s.box(SURF.satin, 0x15171c, 0.074, 0.18, -0.085, 0.014, 0.03, 0.05, { r: 0.004 }); s.box(SURF.glow, glow, 0.034, 0.172, -0.117, 0.044, 0.026, 0.004, { r: 0.0015 });
    for (const e of [-1, 1]) { s.rod(SURF.satin, 0x1b1e24, e * 0.088, 0.16, 0.012, 0.034, 0.026, { axis: 'x', seg: 18 }); s.rod(SURF.armour, l.plate, e * 0.103, 0.16, 0.012, 0.022, 0.008, { axis: 'x', seg: 16 }); }
    s.limb(SURF.rubber, 0x0b0c0f, [0.092, 0.14, 0], [0.034, 0.085, -0.108], [[0, 0.0045, 0.0045], [1, 0.0045, 0.0045]], { seg: 6, smooth: 1 }); s.ball(SURF.rubber, 0x0b0c0f, 0.032, 0.084, -0.11, 0.011, 0.009, 0.009, 8);
    return s;
  }
  s.add(tube([[-0.05, 0.06, 0.062, 0, 0.012], [0.05, 0.062, 0.068, 0, 0.01]], { seg: 16, folds: 0.05 }), SURF.cloth, l.cloth2, {}, 70);
  s.add(tube(skull, { seg: 26, square: 2.4 }), SURF.satin, 0x14171d, {}, 60);
  const shell: Ring[] = [[0.2, 0.093, 0.117, 0, 0.003], [0.245, 0.087, 0.11, 0, 0.007], [0.28, 0.07, 0.092, 0, 0.011], [0.306, 0.044, 0.058, 0, 0.014]];
  // Crown in three parts with a raised keel, back plate, and pods over the ears
  for (const e of [-1, 1]) s.add(plate(shell, front + e * 92, [84, 70], 0.012, { square: 2.4, nx: 14 }), SURF.armour, l.plate, {}, 34);
  s.box(SURF.armour, l.plate2, 0, 0.318, 0.012, 0.036, 0.022, 0.15, { r: 0.009 }); s.box(SURF.armour, l.plate2, 0, 0.283, -0.092, 0.036, 0.055, 0.022, { r: 0.008, rx: 0.5 }); s.box(SURF.armour, l.plate2, 0, 0.272, 0.114, 0.036, 0.075, 0.022, { r: 0.008, rx: -0.5 });
  s.add(plate([[0.055, 0.082, 0.09, 0, 0.01], [0.12, 0.092, 0.112, 0, 0.004], [0.195, 0.094, 0.117, 0, 0.003]], 90, [48, 62], 0.012, { square: 2.4 }), SURF.armour, l.plate, {}, 34); for (let i = 0; i < 3; i++) s.box(SURF.rubber, 0x07080a, 0, 0.1 + i * 0.022, 0.1325, 0.05, 0.008, 0.008, { r: 0.002 });
  for (const e of [-1, 1]) {
    s.rod(SURF.satin, 0x1b1e24, e * 0.103, 0.155, 0.018, 0.038, 0.03, { axis: 'x', seg: 18 }); s.rod(SURF.armour, l.plate2, e * 0.12, 0.155, 0.018, 0.028, 0.01, { axis: 'x', seg: 18 }); s.rod(SURF.glow, hdr(l.eye, 1.4), e * 0.126, 0.155, 0.018, 0.007, 0.002, { axis: 'x', seg: 10 });
    s.box(SURF.armour, l.plate2, e * 0.114, 0.215, 0.05, 0.014, 0.075, 0.022, { rx: -0.5, r: 0.005 });
  }
  if (l.head === 'visor') {
    // Black glass from brow to cheek with one bright line in it, and a white jaw that comes to a point
    s.add(plate([[0.115, 0.089, 0.108], [0.16, 0.092, 0.115], [0.205, 0.093, 0.117, 0, 0.002]], front, [62, 74], 0.0105, { square: 2.4, nx: 16 }), SURF.glass, 0x07090d, {}, 34);
    s.add(plate([[0.16, 0.092, 0.115], [0.171, 0.0925, 0.1155]], front, [54, 56], 0.0125, { square: 2.4, ny: 1, nx: 16, edge: 0.002 }), SURF.glow, glow, {}, 34);
    for (const e of [-1, 1]) { s.add(plate([[0.018, 0.068, 0.084, 0, 0.0], [0.06, 0.081, 0.099], [0.112, 0.088, 0.108]], front + e * 37, [33, 36], 0.015, { square: 2.4 }), SURF.armour, l.plate, {}, 34); s.add(plate([[0.045, 0.076, 0.094], [0.075, 0.083, 0.102]], front + e * 30, [10, 12], 0.018, { square: 2.4, nx: 4, ny: 1 }), SURF.rubber, 0x090a0d, {}, 34); }
    s.add(plate([[0.03, 0.072, 0.09], [0.105, 0.088, 0.107]], front, [5, 5], 0.02, { square: 2.4, nx: 2 }), SURF.satin, l.plate2, {}, 34);
  } else {
    // Gas mask: two lit lenses, a muzzle with twin filters, a hood of cloth down the neck
    s.add(plate([[0.05, 0.076, 0.094], [0.13, 0.09, 0.111], [0.205, 0.093, 0.117, 0, 0.002]], front, [66, 76], 0.006, { square: 2.4, nx: 14 }), SURF.rubber, 0x15171b, {}, 40);
    for (const e of [-1, 1]) { s.add(new THREE.CylinderGeometry(0.031, 0.034, 0.026, 20).rotateX(-Math.PI / 2), SURF.metal, 0x3a404c, { x: e * 0.043, y: 0.166, z: -0.116, ry: e * -0.32 }); s.add(new THREE.CylinderGeometry(0.0225, 0.0225, 0.006, 20).rotateX(-Math.PI / 2), SURF.glow, hdr(l.eye, 1.7), { x: e * 0.0475, y: 0.166, z: -0.13, ry: e * -0.32 }); }
    s.box(SURF.satin, 0x23272f, 0, 0.085, -0.118, 0.062, 0.062, 0.06, { r: 0.02 }); s.rod(SURF.metal, 0x737a87, 0, 0.082, -0.15, 0.02, 0.01, { axis: 'z', seg: 16 }); for (let i = 0; i < 3; i++) s.box(SURF.rubber, 0x07080a, 0, 0.074 + i * 0.008, -0.156, 0.026, 0.003, 0.003, { r: 0.001 });
    for (const e of [-1, 1]) { s.add(new THREE.CylinderGeometry(0.028, 0.03, 0.042, 18).rotateX(-Math.PI / 2), SURF.satin, 0x2a2e36, { x: e * 0.058, y: 0.062, z: -0.108, ry: e * -0.6 }); s.add(new THREE.CylinderGeometry(0.019, 0.019, 0.006, 16).rotateX(-Math.PI / 2), SURF.metal, 0x737a87, { x: e * 0.071, y: 0.062, z: -0.127, ry: e * -0.6 }); }
    s.add(tube([[-0.045, 0.1, 0.1, 0, 0.012], [0.02, 0.092, 0.098, 0, 0.014], [0.08, 0.095, 0.092, 0, 0.026], [0.13, 0.098, 0.086, 0, 0.036]], { seg: 22, folds: 0.05, square: 2.2 }), SURF.cloth, l.cloth2, {}, 60);
  }
  return s;
}

function thigh(l: Look, e: number): Sculpt {
  const s = new Sculpt(), w = l.bulk, leg: Ring[] = [[-KNEE - 0.02, 0.058 * w, 0.063 * w, 0, -0.004], [-0.38, 0.062 * w, 0.07 * w, 0, -0.006], [-0.25, 0.073 * w, 0.084 * w, 0, -0.004], [-0.1, 0.084 * w, 0.097 * w], [0, 0.084 * w, 0.098 * w], [0.05, 0.07 * w, 0.085 * w]];
  s.add(tube([...leg].reverse(), { seg: 20, folds: 0.06, seed: e * 3, square: 2.2, smooth: 4 }), SURF.cloth, l.cloth, {}, 70);
  // Front plate, tapering to the knee, with a second leaf over it; the heavy's reach further round
  const wide = l.head === 'heavy' ? 1.35 : 1;
  s.add(plate([[-0.345, 0.064 * w, 0.074 * w, 0, -0.005], [-0.24, 0.074 * w, 0.085 * w, 0, -0.004], [-0.085, 0.085 * w, 0.098 * w]], -90 + e * 14, [38 * wide, 58 * wide], 0.012, { square: 2.4 }), SURF.armour, l.plate, {}, 34);
  s.add(plate([[-0.25, 0.073 * w, 0.084 * w, 0, -0.004], [-0.13, 0.082 * w, 0.095 * w]], -90 + e * 22, [18, 30], 0.018, { square: 2.4 }), SURF.armour, l.plate2, {}, 34);
  for (const y of [-0.215, -0.1]) s.add(tube([[y, 0.0775 * w + (y + 0.215) * 0.08, 0.0895 * w + (y + 0.215) * 0.08], [y + 0.024, 0.079 * w + (y + 0.215) * 0.08, 0.091 * w + (y + 0.215) * 0.08]], { seg: 18, smooth: 1, square: 2.2 }), SURF.leather, 0x14161a, {}, 50);
  if (e > 0) { s.box(SURF.leather, 0x17191e, e * 0.099 * w, -0.17, 0.012, 0.036, 0.16, 0.08, { r: 0.012 }); s.box(SURF.rubber, 0x0d0e11, e * 0.102 * w, -0.075, 0.032, 0.028, 0.07, 0.038, { rx: 0.35, r: 0.01 }); s.box(SURF.metal, 0x596272, e * 0.119 * w, -0.13, 0.012, 0.004, 0.012, 0.07, { r: 0.002 }); }
  else { s.box(SURF.cloth, l.cloth2, e * 0.092 * w, -0.16, 0.01, 0.044, 0.14, 0.1, { r: 0.018 }); s.box(SURF.leather, 0x23262e, e * 0.096 * w, -0.105, 0.01, 0.046, 0.04, 0.106, { r: 0.01 }); }
  return s;
}

function shin(l: Look, e: number): Sculpt {
  const s = new Sculpt(), w = l.bulk, boot = 0x15161a;
  s.add(tube([[0.04, 0.054 * w, 0.056 * w], [-0.02, 0.058 * w, 0.061 * w], [-0.12, 0.06 * w, 0.069 * w, 0, 0.012], [-0.24, 0.053 * w, 0.059 * w, 0, 0.01], [-0.31, 0.055 * w, 0.057 * w, 0, 0.004]], { seg: 18, folds: 0.07, seed: e * 5, smooth: 4 }), SURF.cloth, l.cloth, {}, 70);
  s.add(tube([[-0.46, 0.046 * w, 0.06 * w, 0, -0.004], [-0.4, 0.048 * w, 0.055 * w], [-0.33, 0.051 * w, 0.055 * w, 0, 0.004], [-0.28, 0.057 * w, 0.061 * w, 0, 0.004], [-0.255, 0.052 * w, 0.056 * w, 0, 0.004]], { seg: 18, smooth: 2 }), SURF.leather, boot, {}, 60);
  // Boot: foot, toe cap, sole with lugs, ankle strap
  const foot = tube([[-0.075, 0.034 * w, 0.03], [-0.045, 0.044 * w, 0.042], [0.02, 0.045 * w, 0.045, 0, 0.004], [0.09, 0.047 * w, 0.034, 0, -0.006], [0.15, 0.046 * w, 0.027, 0, -0.012], [0.19, 0.034 * w, 0.02, 0, -0.018], [0.2, 0.01, 0.01, 0, -0.02]] as Ring[], { seg: 16, square: 2.5 });
  foot.rotateX(-Math.PI / 2); s.add(foot, SURF.leather, boot, { y: -0.45, z: 0 }, 60);
  s.box(SURF.rubber, 0x08090a, 0, -0.482, -0.058, 0.098 * w, 0.026, 0.285, { r: 0.01 }); s.box(SURF.rubber, 0x08090a, 0, -0.487, 0.045, 0.092 * w, 0.034, 0.075, { r: 0.01 });
  s.box(SURF.armour, l.plate2, 0, -0.45, -0.162, 0.08 * w, 0.038, 0.062, { r: 0.016 }); s.box(SURF.armour, l.plate2, 0, -0.43, 0.066, 0.07 * w, 0.07, 0.026, { r: 0.01 }); s.add(tube([[-0.425, 0.055 * w, 0.067 * w, 0, -0.004], [-0.4, 0.054 * w, 0.063 * w, 0, -0.002]], { seg: 16, smooth: 1 }), SURF.satin, 0x2b303a, {}, 50);
  // Knee cup and a greave that runs down over the boot, ridge in the middle
  s.add(plate([[-0.075, 0.056 * w, 0.062 * w, 0, 0.002], [-0.01, 0.06 * w, 0.066 * w], [0.05, 0.054 * w, 0.058 * w]], -90, [46, 40], 0.02, { square: 2.6 }), SURF.armour, l.plate2, {}, 34); s.add(plate([[-0.045, 0.058 * w, 0.064 * w, 0, 0.001], [0.025, 0.058 * w, 0.063 * w]], -90, [22, 20], 0.027, { square: 2.6, nx: 5 }), SURF.armour, l.plate, {}, 34);
  s.add(plate([[-0.37, 0.05 * w, 0.056 * w, 0, 0.002], [-0.26, 0.057 * w, 0.063 * w, 0, 0.004], [-0.09, 0.061 * w, 0.068 * w, 0, 0.006]], -90, [56, 78], 0.013, { square: 2.6 }), SURF.armour, l.plate, {}, 34);
  s.add(plate([[-0.34, 0.051 * w, 0.057 * w, 0, 0.002], [-0.11, 0.061 * w, 0.067 * w, 0, 0.006]], -90, [7, 13], 0.02, { square: 2.6, nx: 4 }), SURF.armour, l.plate2, {}, 34);
  s.add(plate([[-0.25, 0.054 * w, 0.06 * w, 0, 0.01], [-0.08, 0.06 * w, 0.068 * w, 0, 0.012]], 90, [40, 50], 0.01, { square: 2.6 }), SURF.satin, 0x232833, {}, 34);
  return s;
}

/** Built in the order Enemy.ts expects: the last child of a joint is the next joint. */
export function humanoid(m: Materials, l: Look): THREE.Group {
  const root = new THREE.Group(), t = torso(l).build(m.model), h = headOf(l).build(m.model);
  t.position.y = HIP; h.position.y = NECK; t.add(h); root.add(t);
  for (const e of [-1, 1]) {
    const a = thigh(l, e).build(m.model), b = shin(l, e).build(m.model);
    a.position.set(e * 0.098 * l.bulk, HIP, 0); b.position.y = -KNEE; a.add(b); root.add(a);
  }
  return root;
}
