import * as THREE from 'three';
import { hdr, type Materials } from '../world/materials';
import { clamp, damp, lerp, smooth } from '../world/random';
import { SURF, Sculpt, bevelBox, grid, outward, tube, type Ring, type Surf, type V3 } from '../world/sculpt';
import { REST, actPose, mouthAt, type Act, type Pose } from './acting';
import { fist } from './figures';
import { SKULL, cloth, complexion, drape, cord as lock, faceShape, piece, pipes, ringAt, skinOf, type Bump } from './foeParts';

/** What Mako can notice in one frame. */
export interface Cue {
  /** The player's eyes. */
  eye: THREE.Vector3;
  /** What Mako is saying right now, and how long ago it began. */
  line: { text: string; act?: Act; t: number; secs: number } | null;
  /** Where the nearest enemy is. */
  threat: THREE.Vector3 | null;
}

const SKIN = 0xcf9b77, HAIR = 0x2a1c16, COAT = 0x3a5678, SCARF = 0xdd5f22, TRIM = hdr('#ffb64a', 1.5);
/** Hair shines without gathering drops. */
const STRANDS: Surf = [0.58, 0, 0, 1.25];
const RAD = Math.PI / 180;
const WAIST = 1.03, SHOULDER = 1.365, NAPE = 1.485, UPPER = 0.285, FORE = 0.285, BONE = 0.433, ANKLE = 0.07, HIP = 0.93;

/** A soft cord through some points: lips, brows, fingers. `across` is any direction not along it. */
function cord(pts: V3[], r: number[], across: V3, seg = 7): THREE.BufferGeometry {
  const p = pts.map((v) => new THREE.Vector3(...v)), a = new THREE.Vector3(...across);
  const rows = p.map((c, i) => {
    const t = p[Math.min(p.length - 1, i + 1)].clone().sub(p[Math.max(0, i - 1)]).normalize(), u = a.clone().addScaledVector(t, -a.dot(t)).normalize(), v = t.cross(u);
    return Array.from({ length: seg }, (_, j) => { const w = (j / seg) * Math.PI * 2; return c.clone().addScaledVector(u, Math.cos(w) * r[i]).addScaledVector(v, Math.sin(w) * r[i]).toArray() as V3; });
  });
  return outward(grid(rows, { ring: true, caps: true }), pts[pts.length >> 1]);
}

const FACE = ['jaw', 'wide', 'round', 'smile', 'blink', 'up', 'frown', 'right', 'down'] as const;
type Face = Record<(typeof FACE)[number], number>;

/** Bones under the face: a long narrow nose, eyes set back under a brow, cheekbones. The lips are parts of their own. */
const BONES: Bump[] = [
  [0, 0.177, 0.0058, 0.014, 0.0060], [0, 0.157, 0.0060, 0.013, 0.0092], [0, 0.138, 0.0076, 0.0105, 0.0136], [0, 0.1262, 0.0092, 0.0078, 0.0112], [0.0092, 0.1218, 0.0062, 0.0066, 0.0056],
  [0.0315, 0.1690, 0.0170, 0.0110, -0.0128], [0.014, 0.172, 0.005, 0.009, -0.0036], [0.027, 0.1925, 0.019, 0.0065, 0.0040], [0.047, 0.187, 0.01, 0.007, 0.002],
  [0.0490, 0.1420, 0.0150, 0.0110, 0.0056], [0.0440, 0.1080, 0.0140, 0.0170, -0.0062], [0.066, 0.175, 0.012, 0.022, -0.003], [0, 0.1030, 0.0034, 0.0060, -0.0016], [0, 0.0700, 0.013, 0.004, -0.003], [0, 0.0535, 0.0150, 0.0105, 0.0062], [0, 0.225, 0.04, 0.02, 0.002],
];
let bare: THREE.BufferGeometry | null = null;

/** The part of the head that moves. Every shape in it must keep its number of points, whatever the expression. */
function face(s: Sculpt, e: Face) {
  const c = new THREE.Color(SKIN), dark = c.clone().multiplyScalar(0.6); bare ??= faceShape({ seg: 30, features: BONES });
  const chin = (g: THREE.BufferGeometry) => {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = clamp((0.092 - y) / 0.03, 0, 1) * clamp((0.03 - z) / 0.06, 0, 1);
      const cheek = Math.exp(-((Math.abs(x) - 0.045) ** 2 + (y - 0.115) ** 2) / 0.0006) * (z < 0 ? 1 : 0) * e.smile;
      p.setXYZ(i, x + Math.sign(x) * cheek * 0.004, y - e.jaw * 0.017 * k + cheek * 0.004, z + e.jaw * 0.004 * k - cheek * 0.003);
    }
    return g;
  };
  s.add(chin(bare.clone()), SURF.skin, c, {}, 80).tint((x, y, z, q) => complexion(x, y, z, q, { lips: 0.15 }));

  // Mouth: a dark opening with teeth in it, and two lips that follow its edge
  const open = 0.0011 + e.jaw * 0.0125 + e.round * 0.0025, w = 0.0225 * (1 + 0.2 * e.wide + 0.28 * e.smile - 0.4 * e.round), y0 = 0.0855 - e.jaw * 0.0065, corner = e.smile * 0.008 - e.frown * 0.004, out = e.round * 0.004;
  s.ball(SURF.polymer, 0x1a0707, 0, y0, -0.0862, w * (0.93 - 0.3 * Math.max(0, e.smile)), open, 0.0066, 14);
  s.add(bevelBox(w * 1.25, 0.0004 + open * 0.36, 0.003, 0.0002), SURF.skin, 0xd9d2c4, { y: y0 + open * 0.6, z: -0.0914 });
  for (const lip of [1, -1]) {
    const us = [-1, -0.75, -0.45, -0.15, 0.15, 0.45, 0.75, 1];
    s.add(cord(us.map((u) => [u * w, y0 + lip * (open + 0.0018) * (1 - u * u) + corner * u * u, -0.0935 - out + 0.0065 * u * u] as V3), us.map((u) => (lip > 0 ? 0.0034 : 0.0042) * (1 - 0.55 * u * u)), [0, 1, 0]), SURF.skin, lip > 0 ? 0x9c5148 : 0xb0625a, {}, 80);
  }

  for (const side of [-1, 1]) {
    const at = new THREE.Vector3(side * 0.0315, 0.169, -0.0762), R = 0.0136, yaw = e.right * 0.55, pitch = e.down * 0.45;
    s.ball(SURF.skin, dark, at.x, at.y, at.z + 0.002, 0.0168, 0.0158, 0.0120, 8);
    s.ball(SURF.leather, 0xd9dbdd, at.x, at.y, at.z, R, R, R, 12);
    const ray = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const on = (k: number, r: number, d: number, surf: typeof SURF.glass | typeof SURF.skin, color: THREE.ColorRepresentation) => s.ball(surf, color, at.x + ray.x * R * k, at.y + ray.y * R * k, at.z + ray.z * R * k, r, r, d, 10);
    on(0.88, 0.0069, 0.0033, SURF.skin, 0x7a4a1c); on(0.985, 0.0036, 0.0022, SURF.skin, 0x050304);
    s.ball(SURF.glow, hdr('#ffffff', 1.1), at.x + ray.x * R + 0.0028, at.y + ray.y * R + 0.0034, at.z - R - 0.0005, 0.0014, 0.0014, 0.001, 6);
    // Lids are half shells that turn over the eye. `edge` is how high the front edge stands.
    const top = clamp(0.38 + e.up * 0.36 - e.frown * 0.16 - e.down * 0.18, 0, 1) * (1 - e.blink) - 0.42 * e.blink, low = -0.62 + e.smile * 0.2 + e.frown * 0.1 + e.blink * 0.14, r = 0.0168; // Clear of the iris, or it shows through a closing lid
    s.add(new THREE.SphereGeometry(r, 14, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(top).translate(at.x, at.y, at.z), SURF.skin, c.clone().multiplyScalar(0.78));
    s.add(new THREE.SphereGeometry(r, 14, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).rotateX(low).translate(at.x, at.y, at.z), SURF.skin, c.clone().multiplyScalar(0.84));
    const lash = [-1.05, -0.7, -0.35, 0, 0.35, 0.7, 1.05].map((a) => new THREE.Vector3(Math.sin(a) * r, 0, -Math.cos(a) * r).applyAxisAngle(new THREE.Vector3(1, 0, 0), top).add(at).toArray() as V3);
    s.add(cord(lash, lash.map((_, i) => 0.0013 + 0.0004 * Math.sin((i / 6) * Math.PI)), [0, 1, 0], 5), SURF.cloth, 0x0c0808, {}, 80);
    const brow = [0, 0.25, 0.5, 0.75, 1];
    s.add(cord(brow.map((u) => [side * (0.0125 + u * 0.041 - e.frown * 0.003 * (1 - u)), 0.196 + Math.sin(u * 2.6) * 0.004 - u * 0.003 + e.up * (0.008 + 0.005 * Math.sin(u * Math.PI)) - e.frown * (0.011 * (1 - u) - 0.003 * u), -0.0972 + u * u * 0.0195 - e.up * 0.0006] as V3), [0.0032, 0.0042, 0.0040, 0.0031, 0.0014], [0, 1, 0]), SURF.cloth, 0x1d1411, {}, 80);
  }
}

/** Neck, ears, hair and glasses. The rims are lit and empty, so the eyes can be read from across the street. */
function hair(s: Sculpt) {
  const c = new THREE.Color(SKIN), dark = c.clone().multiplyScalar(0.62), gold = 0xc8a24e;
  s.add(tube([[-0.06, 0.062, 0.062, 0, 0.012], [0.03, 0.053, 0.056, 0, 0.012], [0.075, 0.054, 0.062, 0, 0.006]], { seg: 14 }), SURF.skin, c, {}, 80);
  for (const e of [-1, 1]) { s.ball(SURF.skin, c, e * 0.0755, 0.158, 0.012, 0.011, 0.027, 0.018, 10); s.ball(SURF.skin, dark, e * 0.083, 0.158, 0.008, 0.005, 0.016, 0.009, 8); }
  // Hair: a mass combed down from the crown in locks, long over the ears and at the neck, wet at the ends
  const skull = skinOf(SKULL, 2.2), N = 64, rows: V3[][] = [], comb = (x: number, y: number, z: number, q: THREE.Color) => { const k = 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 34 + y * 40); q.multiplyScalar(0.72 + 0.75 * k * smooth(0.06, 0.3, y)); };
  const low = (d: number) => { const f = Math.abs(((d + 90 + 540) % 360) - 180); return f < 62 ? 0.262 - 0.022 * (f / 62) ** 3 : f < 84 ? lerp(0.24, 0.118, smooth(62, 84, f)) : lerp(0.118, 0.052, smooth(84, 150, f)); }; // 0 is the front
  for (let i = 0; i <= 10; i++) {
    const v = i / 10; rows.push(Array.from({ length: N }, (_, j) => {
      const a = (j / N) * 360, turn = a + 13 * Math.sin(v * 2.6 + a * RAD * 2) * v, bottom = low(turn), lockAt = Math.abs(Math.sin(a * RAD * 8 + 0.7 * Math.sin(a * RAD * 3) + v * 1.2)) ** 0.6, y = 0.306 - (0.306 - bottom + 0.016 * lockAt * v) * v ** 0.86, back = 0.5 - 0.5 * Math.cos((turn + 90) * RAD);
      const thick = (0.013 + 0.012 * back) * Math.sin(Math.min(1, v * 0.86 + 0.16) * Math.PI) ** 0.45 + 0.0075 * (lockAt - 0.65) * smooth(0.05, 0.4, v); return skull(turn, Math.min(y, 0.2935), i === 10 ? -0.001 : Math.max(0.002, thick) + (i ? 0 : -0.004)).map((c, k) => (k === 1 ? y + (y > 0.27 ? 0.012 * (1 - v) * Math.min(1, v * 9) : 0) : c)) as V3;
    }));
  }
  s.add(outward(grid(rows, { ring: true, caps: true }), [0, 0.17, 0.01]), STRANDS, HAIR, {}, 62).tint(comb);
  const strand = (pts: [deg: number, y: number, out: number][], r: number[]) => s.add(lock(pts.map(([d, y, o]) => { const p = skull(d, Math.min(y, 0.29), o); return [p[0], y, p[2]] as V3; }), r, { seg: 6, smooth: 2, flat: 0.55, across: [0, 1, 0.2] }), STRANDS, HAIR, {}, 80).tint(comb);
  for (const e of [-1, 1]) { // A parting off the middle: curtains to both temples, one lock loose on the brow
    for (let i = 0; i < 5; i++) { const k = i * 7; strand([[-84 + e * (3 + i * 2), 0.3 - i * 0.001, -0.004 + i * 0.001], [-87 + e * (17 + k), 0.287 - i * 0.006, 0.012], [-88 + e * (34 + k), 0.258 - i * 0.009, 0.0185 - i * 0.001], [-89 + e * (50 + k), 0.218 - i * 0.013, 0.016], [-90 + e * (60 + k), 0.178 - i * 0.017, 0.0105], [-90 + e * (60 + k * 1.1), 0.142 - i * 0.017, 0.006]], [0.004, 0.0085, 0.0105, 0.0095, 0.007, 0.0016]); }
    for (let i = 0; i < 2; i++) strand([[90 + e * (20 + i * 26), 0.12, 0.016], [90 + e * (22 + i * 27), 0.075, 0.018], [90 + e * (19 + i * 28), 0.044 + i * 0.012, 0.013]], [0.008, 0.009, 0.002]);
  }
  strand([[-84, 0.297, 0.002], [-97, 0.276, 0.0135], [-107, 0.243, 0.0115], [-104, 0.212, 0.0075]], [0.003, 0.0055, 0.0045, 0.001]);
  for (const e of [-1, 1]) {
    s.add(new THREE.TorusGeometry(0.0245, 0.0019, 5, 24), SURF.glow, hdr('#ffbf45', 1.25), { x: e * 0.0315, y: 0.169, z: -0.1045, ry: e * -0.12 }); s.add(new THREE.TorusGeometry(0.0262, 0.0016, 4, 24), SURF.alu, gold, { x: e * 0.0315, y: 0.169, z: -0.1035, ry: e * -0.12 });
    s.box(SURF.alu, gold, e * 0.07, 0.172, -0.05, 0.002, 0.003, 0.1, { ry: e * 0.22, r: 0.0008 });
  }
  s.box(SURF.alu, gold, 0, 0.174, -0.1065, 0.014, 0.003, 0.003, { r: 0.001 }); s.ball(SURF.chrome, 0xd8b45a, 0.082, 0.132, 0.004, 0.006, 0.006, 0.006, 8);
}

const CHEST: Ring[] = [[0.94, 0.17, 0.13], [1.0, 0.178, 0.138], [1.08, 0.172, 0.128], [1.2, 0.185, 0.132], [1.33, 0.205, 0.138], [1.4, 0.196, 0.124], [1.45, 0.14, 0.1], [1.48, 0.09, 0.085, 0, 0.01]];
/** How far forward the coat stands at some point of the chest. */
const front = (x: number, y: number) => { const [rx, rz] = ringAt(CHEST, y); return -rz * Math.max(0, 1 - (Math.abs(x) / rx) ** 2.2) ** (1 / 2.2); };

/** The coat on the chest: blown out over the belt, dragged from the armpits to the waist. Degrees as in `skinOf`: -90 the front. */
const pull = drape([[-2.3, 1.115, 0.09, 0.42, 0.017, 0.013], [-2.55, 1.185, 0.11, 0.45, 0.019, 0.014], [-2.8, 1.265, 0.12, 0.4, 0.018, 0.012], [-0.85, 1.115, -0.09, 0.42, 0.017, 0.013], [-0.6, 1.19, -0.11, 0.45, 0.019, 0.014], [-0.35, 1.27, -0.12, 0.4, 0.018, 0.012],
  [2.25, 1.125, -0.1, 0.5, 0.018, 0.014], [0.9, 1.125, 0.1, 0.5, 0.018, 0.014], [2.0, 1.2, -0.09, 0.5, 0.019, 0.012], [1.15, 1.205, 0.09, 0.5, 0.019, 0.012]]);
const body = skinOf(CHEST, 2.2), chest = (deg: number, y: number, out: number): V3 => {
  const a = deg * RAD, belt = Math.exp(-(((y - 1.083) / 0.026) ** 2)), side = smooth(0.1, 0.5, 1 - Math.abs(Math.sin(a)) * (Math.sin(a) < 0 ? 1 : 0.55));
  return body(deg, y, out + pull(a, y) + belt * (0.007 + 0.0035 * Math.sin(a * 17 + 2 * Math.sin(a * 3))) * (0.35 + 0.65 * side));
};
const LIGHT = new THREE.Color(COAT).multiplyScalar(1.22), LINING = 0x1b2029;
/** Worn pale where the cloth stands up, never one flat blue. */
const worn = (x: number, y: number, z: number, q: THREE.Color) => { q.multiplyScalar(0.86 + 0.16 * Math.sin(x * 31 + y * 17 + 1) * Math.sin(z * 27 - y * 23) + 0.1 * Math.sin(y * 61 + x * 40) * Math.sin(z * 50)); };

/** Torso with belt, lapels and scarf, in standing height. */
function torso(s: Sculpt) {
  const ys = [0.94, 1, 1.045, 1.062, 1.075, 1.088, 1.102, 1.118, 1.135, 1.153, 1.172, 1.192, 1.213, 1.236, 1.26, 1.285, 1.31, 1.34, 1.37, 1.4, 1.425, 1.45, 1.48], n = 40;
  s.add(outward(grid(ys.map((y) => Array.from({ length: n }, (_, j) => chest((j / n) * 360, y, 0))), { ring: true, caps: true }), [0, 1.2, 0]), SURF.cloth, COAT, {}, 70).tint((x, y, z, q) => { worn(x, y, z, q); q.multiplyScalar(1 + clamp(pull(Math.atan2(z, x), y + WAIST) * 34, -0.4, 0.14)); });
  /** On the chest by metres to the side, following its curve. */
  const on = (x: number, y: number, out: number): V3 => [x, y, front(x, y) - out];
  const lay = (g: THREE.BufferGeometry, surf: Surf, c: THREE.ColorRepresentation) => s.add(outward(g, [0, 1.25, 0.05]), surf, c, {}, 60);
  // What the coat is open over: a dark jersey, up to the scarf
  lay(piece(4, 10, (u, v, h) => on((u * 2 - 1) * lerp(0.012, 0.06, v), lerp(1.112, 1.45, v), h), 0.0055, [0.05, 0.03]), SURF.webbing, LINING);
  // The left side laps over the right: an edge from the lapel down into the belt
  lay(piece(4, 3, (u, v, h) => on(lerp(-0.05, 0.034, u), lerp(1.052, 1.13, v), h), (u) => 0.0015 + 0.0065 * u, [0.05, 0.08], 0), SURF.cloth, COAT).tint(worn);
  for (const e of [-1, 1]) {
    // Lapel rolled over a soft edge, a notch, then the leaf of the collar
    const outer = (v: number) => (v < 0.9 ? lerp(0.024, 0.118, (v / 0.9) ** 0.82) : lerp(0.118, 0.105, (v - 0.9) / 0.1)), roll = (u: number) => 0.0075 + 0.0065 * Math.sin(Math.min(1, u * 2.4) * Math.PI) * (u < 0.42 ? 1 : 0);
    lay(piece(6, 7, (u, v, h) => on(e * lerp(lerp(0.014, 0.056, v), outer(v), u), lerp(1.112, 1.318, v) - u * v * 0.012, h), roll, [0.07, 0.04]), SURF.cloth, LIGHT).tint(worn);
    lay(piece(5, 4, (u, v, h) => on(e * lerp(0.056, lerp(0.124, 0.1, v), u), lerp(1.326, 1.43, v) + (1 - v) * u * 0.008, h), (u) => roll(u) + 0.001, [0.08, 0.06]), SURF.cloth, LIGHT).tint(worn);
    const edge = [0.02, 0.22, 0.45, 0.68, 0.88].map((v) => on(e * (outer(v) - 0.001), lerp(1.112, 1.318, v) - v * 0.012, 0.0085)); s.add(cord(edge, edge.map(() => 0.0021), [0, 0, 1], 5), SURF.glow, TRIM);
    s.rod(SURF.alu, 0x8d7444, e * 0.062 + 0.02, 1.092, front(e * 0.062 + 0.02, 1.092) - 0.011, 0.0105, 0.008, { axis: 'z', seg: 10 });
  }
  // Behind: the fall of the collar, and a second layer over the shoulders against the rain, open below
  lay(piece(14, 2, (u, v, h) => body(lerp(-46, 226, u), lerp(1.388 + 0.02 * Math.abs(u * 2 - 1) ** 4, 1.468, v), h), (_u, v) => 0.0135 - 0.005 * v, [0.03, 0.1]), SURF.cloth, LIGHT).tint(worn);
  lay(piece(16, 4, (u, v, h) => chest(lerp(6, 174, u), lerp(1.262 - 0.022 * Math.sin(u * Math.PI), 1.41, v), h), (u, v) => 0.009 + 0.006 * (1 - v) * (0.6 + 0.4 * Math.sin(u * 19)), [0.03, 0.06]), SURF.cloth, COAT).tint(worn);
  s.add(tube([[1.006, 0.186, 0.146], [1.012, 0.192, 0.152], [1.05, 0.192, 0.152], [1.056, 0.186, 0.146]], { seg: 28, square: 2.2, smooth: 1 }), SURF.leather, 0x211813, {}, 50); s.box(SURF.alu, 0x8f7746, 0.02, 1.031, -0.153, 0.056, 0.05, 0.009, { r: 0.004 }); s.box(SURF.leather, 0x211813, 0.02, 1.031, -0.156, 0.036, 0.03, 0.009, { r: 0.003 }); s.box(SURF.alu, 0x8f7746, 0.012, 1.031, -0.161, 0.005, 0.034, 0.005, { r: 0.002 });
  s.box(SURF.leather, 0x211813, -0.062, 1.031, -0.148, 0.018, 0.053, 0.014, { r: 0.004, ry: 0.12 });
  // Scarf: two turns of a wide knitted cloth, creased along its length
  for (const [y, k, lean, seed] of [[1.458, 1.16, 0.13, 0], [1.498, 0.98, -0.14, 2]]) {
    const m = 26, w = 10, turnOf = (i: number) => { const a = (i / m) * Math.PI * 2, r = 0.031 * (1 + 0.16 * Math.sin(a * 2 + seed) + 0.1 * Math.sin(a * 5 + seed * 3)); return Array.from({ length: w }, (_, j) => { const b = (j / w) * Math.PI * 2, f = 1 + 0.26 * (Math.abs(Math.sin(b * 1.5 + a * 0.8 + seed)) ** 0.7 - 0.6) + 0.07 * Math.sin(a * 11 + b * 2), R = 0.085 * k + Math.cos(b) * r * 0.8 * f, z = Math.sin(a) * R; return [Math.cos(a) * R, y + Math.sin(b) * r * 1.12 * f - z * lean + 0.004 * Math.sin(a * 3 + seed), z + 0.004] as V3; }); };
    const g = grid(Array.from({ length: m + 1 }, (_, i) => turnOf(i % m)), { ring: true }), p = g.attributes.position, idx = g.index!.array, a = v1.fromBufferAttribute(p, idx[0]).clone(), nrm = v2.fromBufferAttribute(p, idx[1]).sub(a).cross(v3.fromBufferAttribute(p, idx[2]).sub(a)), mid = turnOf(0).reduce((q, c) => [q[0] + c[0] / w, q[1] + c[1] / w, q[2] + c[2] / w] as V3, [0, 0, 0] as V3);
    if (nrm.dot(a.sub(v3.set(...mid))) < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    s.add(g, SURF.cloth, SCARF, {}, 75).tint(knit);
  }
}
/** Wool is darker where it folds away from the light, and never quite even. */
const knit = (x: number, y: number, z: number, q: THREE.Color) => { q.multiplyScalar(0.84 + 0.2 * Math.sin(y * 210 + Math.atan2(z, x) * 3) + 0.08 * Math.sin(x * 90 + z * 70)); };
/** The loose end of the scarf, hanging from the neck: two long folds, a dark stripe, tassels. */
function scarfEnd(s: Sculpt) {
  const n = 12, at = (v: number, u: number, back: number): V3 => { const half = lerp(0.034, 0.055, smooth(0, 0.35, v)), z = 0.006 * Math.sin(u * 4.4 + v * 2.2) * smooth(0, 0.25, v) + 0.003 * Math.sin(v * 15 + u); return [v * 0.04 + u * half + 0.005 * Math.sin(v * 9), 0.02 - v * 0.46, 0.018 - 0.063 * smooth(-0.02, 0.24, v) - 0.046 * v + z + back]; };
  const rows = Array.from({ length: 12 }, (_, i) => { const v = i / 11; return Array.from({ length: n }, (_, j) => (j < n / 2 ? at(v, -1 + (2 * j) / (n / 2 - 1), -0.0045) : at(v, 1 - (2 * (j - n / 2)) / (n / 2 - 1), 0.0045))); });
  s.add(outward(grid(rows, { ring: true, caps: true }), [0.02, -0.22, -0.034]), SURF.cloth, SCARF, {}, 60).tint((x, y, z, q) => { knit(x, y, z, q); const k = (0.02 - y) / 0.46; if ((k > 0.8 && k < 0.86) || (k > 0.9 && k < 0.94)) q.multiplyScalar(0.3); });
  for (let i = 0; i < 9; i++) { const u = -0.94 + i * 0.235, [x, y, z] = at(1, u, 0); s.add(cord([[x, y + 0.006, z], [x + 0.002 * Math.sin(i * 5), y - 0.022, z - 0.001], [x + 0.005 * Math.sin(i * 3.3), y - 0.05 - 0.006 * Math.sin(i * 7), z - 0.002]], [0.0042, 0.0034, 0.0018], [0, 0, 1], 5), SURF.cloth, SCARF, {}, 80); }
}

const COATS = ['x', 'z', 'squat'] as const;
type Coat = Record<(typeof COATS)[number], number>;

const SKIRT: Ring[] = [[0.42, 0.264, 0.249, 0, 0.004], [0.55, 0.248, 0.235, 0, -0.003], [0.75, 0.216, 0.19, 0, 0.003], [0.95, 0.188, 0.148], [1.05, 0.176, 0.136]], hips = skinOf(SKIRT, 2.4);
/** Where the coat hangs below the belt: pleats that start small under the belt and open towards the hem, flatter in front. */
const hang = (deg: number, y: number, out: number): V3 => {
  const a = deg * RAD, k = clamp((1.0 - y) / 0.58, 0, 1), flat = 1 - 0.72 * Math.max(0, -Math.sin(a)) ** 3, p = pipes(a, y, 9, 1.4);
  return hips(deg, y - 0.011 * k * p * flat, out + (0.006 + 0.03 * k ** 1.1) * k ** 0.35 * p * flat + 0.0032 * Math.sin(a * 27 + Math.sin(a * 4) * 2) * Math.exp(-Math.max(0, 0.998 - y) / 0.045) * flat - 0.008 * smooth(0.965, 1.004, y)); // In under the belt
};
/** The edge of the side that laps over, in degrees: straight down from the belt, a little to the side. */
const EDGE = (y: number) => -90 + (0.032 / ringAt(SKIRT, y)[1]) * 57 * 1.12;
let draped: V3[][] | null = null;

/** The coat below the belt. It swings from the waist, and spreads on the ground when Mako crouches. */
function skirt(s: Sculpt, e: Coat) {
  const warp = (g: THREE.BufferGeometry) => {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.max(0, (1.05 - y) / 0.63);
      p.setXYZ(i, x * (1 + e.squat * 0.32 * k) + e.x * k ** 1.6, WAIST + (y - WAIST) * (1 - 0.2 * e.squat), z * (1 + e.squat * 0.6 * k) - e.squat * 0.1 * k + e.z * k ** 1.6);
    }
    return g;
  };
  // One piece of cloth wrapped once round, one end over the other. The last row turns in at the hem
  const ys = [0.445, 0.422, 0.43, 0.47, 0.54, 0.62, 0.7, 0.78, 0.85, 0.91, 0.955, 0.985, 1.01, 1.05], n = 60;
  draped ??= ys.map((y, i) => Array.from({ length: n }, (_, j) => { const t = j < 2 ? j * 0.004 : 0.004 + ((j - 1) / (n - 2)) * 0.996; return hang(EDGE(y) - t * 372, y, (i ? 0 : -0.014) + (j ? 0.0095 * (1 - smooth(0, 0.16, t)) : 0) - 0.003 * smooth(0.85, 1, t)); }));
  const soak = (x: number, y: number, z: number, q: THREE.Color) => { const h = y + WAIST; worn(x, h, z, q); q.multiplyScalar(1 - 0.45 * smooth(0.56 + 0.05 * Math.sin(Math.atan2(z, x) * 7), 0.44, h)); q.multiplyScalar(0.8 + 0.3 * clamp(pipes(Math.atan2(z, x), h, 9, 1.4), -1, 1) * smooth(0.98, 0.7, h)); };
  s.add(warp(outward(grid(draped, { caps: true }), [0, 0.75, 0])), SURF.cloth, COAT, {}, 70).tint(soak);
  // A line of light down the edge, buttons in two rows, flaps over the pockets
  const line = [0.436, 0.5, 0.58, 0.67, 0.76, 0.85, 0.93, 1].map((y) => hang(EDGE(y) - 0.6, y, 0.0105)); s.add(warp(cord(line, line.map(() => 0.0023), [0, 0, 1], 5)), SURF.glow, TRIM);
  for (const x of [-1, 1]) {
    const mid = -90 + x * 43; s.add(warp(outward(piece(5, 2, (u, v, h) => hips(mid + (u - 0.5) * 34, 0.835 + v * 0.052 + x * (u - 0.5) * 0.012, h), (_u, v) => 0.017 - 0.006 * v, [0.05, 0.12], 0.002), [0, 0.86, 0])), SURF.cloth, LIGHT, {}, 60);
    for (let i = 0; i < 2; i++) { const y = 0.95 - i * 0.12, g = new THREE.CylinderGeometry(0.0105, 0.0105, 0.008, 10).rotateX(Math.PI / 2), deg = -90 + (x * 0.05 + 0.02) / ringAt(SKIRT, y)[1] * 62, [px, , pz] = hang(deg, y, 0.0125 - (x > 0 ? 0.007 : 0)); s.add(warp(g.rotateY(Math.atan2(px * 0.6, pz)).translate(px, y, pz)), SURF.alu, 0x8d7444); }
  }
}

/** Shin and boot. The knee is at the origin; everything above it stays under the coat. */
function shin(s: Sculpt, e: number) {
  s.limb(SURF.cloth, 0x20222b, [0, 0.1, 0.01], [0, -BONE, 0.002], [[0, 0.04, 0.044], [0.2, 0.05, 0.054], [0.36, 0.06, 0.067], [0.7, 0.057, 0.063], [1, 0.05, 0.056]], { seg: 12, folds: 0.05, seed: e });
  s.base = new THREE.Matrix4().makeTranslation(0, -BONE - ANKLE, 0);
  const foot = tube([[-0.07, 0.034, 0.032], [0.02, 0.043, 0.046], [0.1, 0.043, 0.034, 0, -0.008], [0.17, 0.034, 0.022, 0, -0.018], [0.185, 0.01, 0.01, 0, -0.02]] as Ring[], { seg: 12, square: 2.4 }); foot.rotateX(-Math.PI / 2);
  s.add(foot, SURF.leather, 0x33201b, { y: 0.05, ry: e * -0.25 }, 60); s.box(SURF.rubber, 0x0c0c0e, 0, 0.014, -0.05, 0.088, 0.026, 0.26, { ry: e * -0.25, r: 0.01 });
  s.limb(SURF.leather, 0x33201b, [0, 0.04, 0.0], [0, 0.26, 0.0], [[0, 0.046, 0.056], [0.5, 0.052, 0.058], [1, 0.06, 0.066]], { seg: 12, smooth: 1 });
}

const HAND = ['curl', 'index'] as const;
/** An open left hand: fingers along -y, palm towards -z, thumb towards -x. `curl` closes it, the index finger on its own. */
function hand(s: Sculpt, e: Record<(typeof HAND)[number], number>) {
  s.add(tube([[-0.117, 0.034, 0.0095, 0, 0.001], [-0.108, 0.0395, 0.0135], [-0.085, 0.0415, 0.0158, 0, -0.0015], [-0.055, 0.0385, 0.0172, 0, -0.002], [-0.03, 0.0315, 0.018], [-0.005, 0.0265, 0.0205], [0.025, 0.027, 0.023]], { seg: 14, square: 2.8, smooth: 1 }), SURF.skin, SKIN, {}, 70);
  const finger = (x: number, y: number, len: number, r: number, bend: number, fan: number) => {
    const pts: V3[] = [[x, y + 0.012, 0]]; let a = 0.12 + bend * 0.5, p: V3 = [x, y, 0];
    pts.push(p);
    for (const part of [0.42, 0.32, 0.26]) { p = [p[0] + Math.sin(fan) * len * part * Math.cos(a), p[1] - Math.cos(a) * len * part, p[2] - Math.sin(a) * len * part]; pts.push(p); a += 0.12 + bend * 1.35; }
    s.add(cord(pts, [r, r * 1.05, r, r * 0.92, r * 0.7], [1, 0, 0]), SURF.skin, SKIN, {}, 80);
  };
  finger(-0.029, -0.108, 0.082, 0.0092, e.index, -0.08); finger(-0.0095, -0.11, 0.09, 0.0095, e.curl, -0.02); finger(0.0105, -0.109, 0.083, 0.0092, e.curl, 0.04); finger(0.029, -0.105, 0.066, 0.0082, e.curl, 0.12);
  const k = e.curl; s.add(cord([[-0.03, -0.035, -0.004], [-0.052 + k * 0.01, -0.062, -0.014 - k * 0.01], [-0.066 + k * 0.03, -0.09, -0.02 - k * 0.018], [-0.074 + k * 0.055, -0.114, -0.024 - k * 0.022]], [0.013, 0.0125, 0.0108, 0.007], [0, 0, 1]), SURF.skin, SKIN, {}, 80);
}

const flip = (r: Ring[], len: number) => r.map(([t, ...rest]) => [-t * len, ...rest] as Ring).reverse();
const sleeve = flip([[-0.2, 0.012, 0.012], [-0.15, 0.036, 0.042], [-0.04, 0.059, 0.064], [0.15, 0.066, 0.068], [0.5, 0.061, 0.063], [1.05, 0.056, 0.057], [1.14, 0.03, 0.03]], UPPER), cuff = flip([[-0.12, 0.034, 0.034], [-0.05, 0.053, 0.053], [0.3, 0.056, 0.055], [0.85, 0.05, 0.049], [0.95, 0.052, 0.05]], FORE);
/** Creased inside the elbow and pushed up above the wrist. The elbow points to +z. */
function sleeves(upper: Sculpt, fore: Sculpt, seed: number) {
  upper.add(cloth(sleeve, { seg: 14, rows: 14, square: 2.1, seed, loose: 0.005, caps: true, gathers: [{ y: -0.245, w: 0.06, amp: 0.032, step: 0.05, at: -90 }, { y: -0.09, w: 0.09, amp: 0.026, step: 0.07, at: 60 }] }), SURF.cloth, COAT, {}, 70).tint(worn);
  fore.add(cloth(cuff, { seg: 14, rows: 12, square: 2.1, seed: seed + 2, loose: 0.004, caps: true, gathers: [{ y: -0.045, w: 0.05, amp: 0.027, step: 0.05, at: -90 }, { y: -0.185, w: 0.05, amp: 0.022, step: 0.045 }] }), SURF.cloth, COAT, {}, 70).tint(worn);
  fore.add(tube([[-FORE * 0.945, 0.0535, 0.0515], [-FORE * 0.94, 0.0585, 0.0565], [-FORE * 0.76, 0.0605, 0.0585], [-FORE * 0.75, 0.0545, 0.0525]], { seg: 16, square: 2.1, smooth: 1 }), SURF.cloth, LIGHT, {}, 50); // Turned back at the wrist
  fore.add(new THREE.TorusGeometry(0.0592, 0.0023, 4, 22).rotateX(Math.PI / 2).translate(0, -FORE * 0.765, 0), SURF.glow, TRIM);
}

/** One mesh that can be blended between shapes. Shading is worked out once, for the resting shape. */
function blend<K extends string>(mats: Materials, names: readonly K[], make: (s: Sculpt, e: Record<K, number>) => void, rest: Partial<Record<K, number>> = {}, base: V3 = [0, 0, 0], beside?: Sculpt) {
  const shape = (on?: K) => { const s = new Sculpt(); s.exact = true; s.base = new THREE.Matrix4().makeTranslation(...base); make(s, Object.fromEntries(names.map((n) => [n, n === on ? 1 : rest[n] ?? 0])) as Record<K, number>); return s; };
  const first = shape(), [geo, other] = Sculpt.together(beside ? [first, beside] : [first]);
  geo.morphTargetsRelative = true; geo.morphAttributes.position = []; geo.morphAttributes.normal = [];
  for (const n of names) {
    const g = shape(n).merge();
    for (const k of ['position', 'normal'] as const) { const a = g.attributes[k].array as Float32Array, b = geo.attributes[k].array as Float32Array, d = new Float32Array(a.length); for (let i = 0; i < a.length; i++) d[i] = a[i] - b[i]; geo.morphAttributes[k]!.push(new THREE.Float32BufferAttribute(d, 3)); }
    g.dispose();
  }
  const mesh = new THREE.Mesh(geo, mats.model), group = new THREE.Group(); mesh.updateMorphTargets(); mesh.matrixAutoUpdate = false; group.add(mesh);
  if (other) { const m = new THREE.Mesh(other, mats.model); m.matrixAutoUpdate = false; group.add(m); }
  const set = (e: Partial<Record<K, number>>) => names.forEach((n, i) => { if (e[n] !== undefined) mesh.morphTargetInfluences![i] = e[n]!; });
  return { group, set };
}

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), basis = new THREE.Matrix4(), turn = new THREE.Euler(0, 0, 0, 'YXZ'), spin = new THREE.Quaternion();
/** Points the -y axis of `o` from one joint to the next, with its +z axis on the side of `side`. */
function aim(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, side: THREE.Vector3) {
  const y = v1.subVectors(from, to).normalize(), z = v2.copy(side).addScaledVector(y, -side.dot(y)).normalize(), x = v3.crossVectors(y, z);
  o.position.copy(from); o.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
}
/** Bends a limb of two parts so that its end gets to `to`, with the joint pushed towards `pole`. */
function bend(a: THREE.Object3D | null, b: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, pole: THREE.Vector3, la: number, lb: number) {
  const dir = to.clone().sub(from), d = Math.min(dir.length(), la + lb - 0.002); dir.normalize();
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize(), c = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1);
  const joint = from.clone().addScaledVector(dir, la * c).addScaledVector(side, la * Math.sqrt(1 - c * c)), end = from.clone().addScaledVector(dir, d);
  if (a) aim(a, from, joint, side);
  aim(b, joint, end, side);
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const some = (a: number, b: number) => a + Math.random() * (b - a);

/** Mako, the fixer: long coat, orange scarf, lit glasses, a cup that never spills. Breathes, looks, talks, waves and ducks. */
export class Mako {
  readonly root = new THREE.Group();
  /** Used by the test camera to hold a pose still. */
  hold: { act: Act; k: number } | null = null;
  private hips = new THREE.Group(); private chest = new THREE.Group(); private neck = new THREE.Group(); private tail = new THREE.Group(); private grip = new THREE.Group();
  private face; private coat; private hand;
  private arms: THREE.Group[]; private shins: THREE.Group[];
  private clock = Math.random() * 10;
  private pose: Pose = structuredClone(REST);
  private act: { name: Act; t: number; secs: number } | null = null;
  private said = ''; private greeted = false; private nextSip = some(3, 6);
  private look = new THREE.Vector3(); private lookFor = 0; private aside = 0; private nextAside = 4;
  private headYaw = 0; private headPitch = 0; private chestYaw = 0;
  private blink = 0; private nextBlink = 1; private dart = [0, 0]; private nextDart = 0;
  private stride = 0; private pace = 0; private swing = [0, 0]; private swingV = [0, 0]; private was = new THREE.Vector3();
  private low = 0; private peek = 0; private nextPeek = 2; private scare = 0; private voice = 0;
  private hiding = false; private goal: { x: number; z: number } | null = null;
  private smile = 0;

  constructor(mats: Materials, x: number, z: number, private yaw: number, private floor = 0.16) {
    const skull = new Sculpt(); hair(skull);
    this.face = blend(mats, FACE, face, {}, [0, 0, 0], skull);
    this.coat = blend(mats, COATS, skirt, {}, [0, -WAIST, 0]);
    this.hand = blend(mats, HAND, hand);
    const made = (f: (s: Sculpt) => void, base?: V3) => { const s = new Sculpt(); if (base) s.base = new THREE.Matrix4().makeTranslation(...base); f(s); return s.build(mats.model); };
    const l = [new Sculpt(), new Sculpt()], r = [new Sculpt(), new Sculpt()]; sleeves(l[0], l[1], 0); sleeves(r[0], r[1], 1);
    this.arms = [...l, ...r].map((s) => s.build(mats.model));
    this.shins = [-1, 1].map((e) => made((s) => shin(s, e)));
    this.grip.add(made((s) => {
      fist(s, [0, 0, 0], 1, SKIN, null); s.rod(SURF.polymer, 0xf2ecdd, -0.015, 0, -0.005, 0.028, 0.095, { top: 0.034, seg: 18 }); s.rod(SURF.polymer, 0x2c1a10, -0.015, 0.0478, -0.005, 0.03, 0.002, { seg: 18 }); s.rod(SURF.polymer, 0xd23a2c, -0.015, -0.005, -0.005, 0.0325, 0.03, { seg: 18 });
    }));
    this.tail.position.set(0.055, 1.46 - WAIST, -0.118);
    this.tail.add(made(scarfEnd));
    this.neck.position.set(0, NAPE - WAIST, 0); this.neck.rotation.order = 'YXZ'; this.neck.add(this.face.group);
    this.chest.rotation.order = 'YXZ'; this.chest.add(made(torso, [0, -WAIST, 0]), this.neck, this.tail, this.grip, ...this.arms);
    this.hand.group.position.y = -FORE; this.hand.group.rotation.order = 'YXZ'; this.arms[1].add(this.hand.group);
    this.hips.add(this.coat.group, this.chest); this.root.add(this.hips, ...this.shins);
    this.root.position.set(x, floor, z); this.root.rotation.y = yaw; this.was.copy(this.root.position); this.look.set(x - 6, 1.5, z + 6);
  }

  get pos() { return this.root.position; }
  get moving() { return !!this.goal; }
  /** Where the steam rises, in the world. */
  cup(out: THREE.Vector3) { return this.grip.localToWorld(out.set(-0.015, 0.06, -0.005)); }

  /** Runs to a safe spot and ducks. `now` puts Mako there at once, for loading a checkpoint. */
  hide(x: number, z: number, now = false) {
    this.hiding = true; this.act = null; this.greeted = true;
    if (now) { this.root.position.set(x, this.floor, z); this.was.copy(this.root.position); this.goal = null; this.low = 1; } else this.goal = { x, z };
  }
  rise() { this.hiding = false; this.nextSip = some(2, 5); }
  /** Shots nearby. */
  flinch() { this.scare = Math.max(this.scare, 0.4); }
  play(name: Act, secs: number) { this.act = { name, t: 0, secs }; }

  update(dt: number, cue: Cue) {
    const { root } = this, p = root.position, dx = cue.eye.x - p.x, dz = cue.eye.z - p.z, dist = Math.hypot(dx, dz);
    if (dist > 90) return;
    this.clock += dt; const t = this.clock, line = cue.line, talking = !!line;

    // ---- What to do ----
    if (line && line.text !== this.said) { this.said = line.text; if (!this.hiding) this.play(line.act ?? (Math.random() < 0.5 ? 'explain' : 'shrug'), line.secs * 0.92); }
    if (!line) this.said = '';
    if (!this.hiding && !this.goal) {
      if (!this.greeted && dist < 24 && !talking) { this.greeted = true; this.play('wave', 2.8); }
      this.nextSip -= dt; if (this.nextSip <= 0 && !this.act && !talking) { this.nextSip = some(8, 14); this.play('sip', 3.4); }
    }
    if (this.act && (this.act.t += dt) >= this.act.secs) this.act = null;
    if (this.hold) this.act = { name: this.hold.act, t: this.hold.k, secs: 1 };
    const act = this.act, k = act ? act.t / act.secs : 0;

    // ---- Moving to a spot ----
    let going = 0;
    if (this.goal) {
      const gx = this.goal.x - p.x, gz = this.goal.z - p.z, d = Math.hypot(gx, gz), step = 2.7 * dt;
      if (d <= step) { p.x = this.goal.x; p.z = this.goal.z; this.goal = null; } else { p.x += (gx / d) * step; p.z += (gz / d) * step; going = 1; this.yaw += clamp(wrap(Math.atan2(-gx, -gz) - this.yaw), -9 * dt, 9 * dt); }
    }

    // ---- Where to look ----
    this.scare = Math.max(0, this.scare - dt); this.lookFor -= dt; this.nextAside -= dt; this.aside -= dt;
    const attentive = !this.hiding && (talking || dist < 9 || act?.name === 'wave');
    if (this.hiding) {
      this.nextPeek -= dt; this.peek -= dt; if (this.nextPeek <= 0) { this.nextPeek = some(2.5, 5); this.peek = some(0.8, 1.5); }
      if (this.peek > 0 && this.scare <= 0) this.look.copy(cue.threat ?? cue.eye); else this.look.set(p.x - Math.sin(this.yaw) * 0.8, 0.3, p.z - Math.cos(this.yaw) * 0.8);
    } else if (act?.name === 'point' && k > 0.36 && k < 0.7) this.look.set(0, 2, -60);
    else if (act?.name === 'warn' && k < 0.46) this.look.set(-3, 1.6, 48);
    else if (act?.name === 'sip' && k > 0.1 && k < 0.7) { if (dist > 9) this.look.set(p.x - Math.sin(this.yaw) * 3, 1.2, p.z - Math.cos(this.yaw) * 3); else this.look.copy(cue.eye); }
    else if (attentive) {
      // Holding somebody's eye without a break looks wrong, so the street gets a glance now and then.
      if (this.nextAside <= 0) { this.nextAside = some(3.5, 7); this.aside = some(0.5, 1.1); this.look.set(p.x - Math.sin(this.yaw + some(-0.9, 0.9)) * 12, some(0.8, 3), p.z - Math.cos(this.yaw + some(-0.9, 0.9)) * 12); }
      if (this.aside <= 0) this.look.copy(cue.eye);
    } else if (this.lookFor <= 0) { this.lookFor = some(1.4, 3.6); const a = this.yaw + some(-1.2, 1.2), far = Math.random() < 0.2 ? 2.5 : 18; this.look.set(p.x - Math.sin(a) * far, far < 3 ? 0.9 : some(0.8, 5), p.z - Math.cos(a) * far); }

    const eyes = p.y + 1.65 - this.low * 0.5, want = Math.atan2(p.x - this.look.x, p.z - this.look.z), rise = clamp(Math.atan2(this.look.y - eyes, Math.hypot(this.look.x - p.x, this.look.z - p.z)), -0.7, 0.6);
    // Feet follow when the player walks round behind.
    let shuffle = 0;
    if (!going && attentive && this.aside <= 0 && act?.name !== 'point') { const off = wrap(Math.atan2(-dx, -dz) - this.yaw); if (Math.abs(off) > 0.5) { this.yaw += clamp(off, -2.4 * dt, 2.4 * dt); shuffle = 0.3; } }
    root.rotation.y = this.yaw;
    const most = act?.name === 'point' ? 1.05 : 1.5, rel = clamp(wrap(want - this.yaw), -most, most), before = this.headYaw;
    this.chestYaw = damp(this.chestYaw, clamp(rel * 0.3, -0.4, 0.4), 4, dt); this.headYaw = damp(this.headYaw, clamp(rel - this.chestYaw, -1.1, 1.1), 7, dt); this.headPitch = damp(this.headPitch, rise * 0.75, 7, dt);

    // ---- Pose ----
    const aimAt = act ? actPose(act.name, k) : REST, goal: Pose = this.hiding && !going ? { ...REST, left: [-0.1, 1.6, 0.06], twist: 0.4, curl: 0.35, index: 0.35, right: [0.16, 1.17, -0.26], lean: 0.42 + (this.scare > 0 ? 0.16 : 0), brow: 0.8, frown: 0.9, nod: 0.12 } : aimAt, q = this.pose, soft = this.hold ? 60 : 13;
    for (const n of Object.keys(REST) as (keyof Pose)[]) { const g = goal[n]; if (Array.isArray(g)) (q[n] as V3).forEach((v, i, a) => { a[i] = damp(v, g[i], soft, dt); }); else (q as unknown as Record<string, number>)[n] = damp(q[n] as number, g as number, soft, dt); }
    this.low = damp(this.low, this.hiding && !going ? (this.peek > 0 && this.scare <= 0 ? 0.62 : 1) : 0, 7, dt);

    // ---- Body ----
    const breath = Math.sin(t * (this.hiding ? 3.6 : 1.5)), sway = Math.sin(t * 0.43) + Math.sin(t * 0.27 + 1) * 0.6, still = 1 - Math.max(going, this.low), side = sway * 0.021 * still;
    this.pace = damp(this.pace, Math.max(going, shuffle), 10, dt); this.stride += dt * (going ? 13 : 9) * Math.min(1, this.pace * 3);
    const bob = Math.abs(Math.sin(this.stride)) * 0.03 * this.pace, drop = this.low * 0.47;
    this.hips.position.set(side, WAIST - drop - Math.abs(side) * 0.25 + bob, this.low * 0.06); this.hips.rotation.z = -side * 1.3;
    this.chest.rotation.set(-(q.lean + going * 0.22 + this.low * 0.05), this.chestYaw, side * 2.2);
    this.chest.scale.set(1 + breath * 0.004, 1 + breath * 0.0045, 1 + breath * 0.016);
    this.coat.set({ squat: this.low });

    // The hem and the scarf lag behind the body, and the wind plays with them.
    const vx = (p.x - this.was.x) / Math.max(dt, 1e-3), vz = (p.z - this.was.z) / Math.max(dt, 1e-3), cs = Math.cos(this.yaw), sn = Math.sin(this.yaw); this.was.copy(p);
    const gust = 0.5 + 0.5 * Math.sin(t * 0.7) * Math.sin(t * 0.31 + 2), push = [-(vx * cs - vz * sn) * 0.05 - side * 1.6 + Math.sin(t * 2.3) * 0.012 * gust + gust * 0.022, -(vx * sn + vz * cs) * 0.05 + Math.sin(t * 2.9 + 1) * 0.012 * gust];
    for (const i of [0, 1]) { this.swingV[i] += ((clamp(push[i], -0.2, 0.2) - this.swing[i]) * 60 - this.swingV[i] * 7) * Math.min(dt, 0.04); this.swing[i] += this.swingV[i] * Math.min(dt, 0.04); }
    this.coat.set({ x: this.swing[0], z: this.swing[1] });
    this.tail.rotation.set(Math.min(0.03, -this.swing[1] * 1.6 - gust * 0.1 - Math.sin(t * 3.1) * 0.05 * gust) + q.lean * 0.9 + this.low * 0.05, 0, this.swing[0] * 2.4 + Math.sin(t * 2.6) * 0.05 * gust);

    // ---- Legs: feet stay on the ground while the hips move ----
    this.shins.forEach((o, i) => {
      o.visible = this.low < 0.35; // Under the coat, which is on the ground by then
      const e = i ? 1 : -1, a = this.stride + i * Math.PI, w = this.pace, foot = new THREE.Vector3(e * (0.115 + this.low * 0.03), ANKLE + Math.max(0, Math.sin(a)) * 0.13 * w, 0.01 + Math.cos(a) * 0.28 * w * (going ? 1 : 0.35));
      bend(null, o, new THREE.Vector3(e * 0.09 + this.hips.position.x, HIP - drop + bob, this.hips.position.z), foot, new THREE.Vector3(e * 0.25, 0, -1), BONE, BONE);
    });

    // ---- Arms ----
    const swingArm = Math.sin(this.stride) * 0.12 * going, idle = Math.sin(t * 1.5 - 0.6) * 0.004;
    const at = (h: V3, z = 0) => new THREE.Vector3(h[0], h[1] - WAIST + idle, h[2] + z);
    bend(this.arms[0], this.arms[1], new THREE.Vector3(-0.19, SHOULDER - WAIST, 0), at(q.left, swingArm), new THREE.Vector3(-0.6, -0.8, 0.35), UPPER, FORE);
    this.hand.group.rotation.set(q.bend, q.twist, 0); this.hand.set({ curl: q.curl, index: q.index });
    this.grip.position.copy(at(q.right, -swingArm * 0.4)); this.grip.quaternion.setFromEuler(turn.set(q.tip + q.lean * 0.8 * (1 - Math.min(1, q.tip)), 0.45, 0));
    const wrist = new THREE.Vector3(0.02, -0.03, 0.062).applyQuaternion(spin.copy(this.grip.quaternion)).add(this.grip.position);
    bend(this.arms[2], this.arms[3], new THREE.Vector3(0.19, SHOULDER - WAIST, 0), wrist, new THREE.Vector3(0.7, -0.9, 0.3), UPPER, FORE);

    // ---- Head and face ----
    const m = line ? mouthAt(line.text, line.t, line.secs) : { jaw: 0, wide: 0, round: 0 };
    this.voice = damp(this.voice, m.jaw, 5, dt);
    this.neck.rotation.set(this.headPitch + q.lean * 0.6 - q.nod - (this.voice - 0.35) * 0.1 * (talking ? 1 : 0) + breath * 0.006, this.headYaw, q.tilt + side * -1.2 + Math.sin(t * 0.9) * 0.012 + (talking ? Math.sin(t * 2.1) * 0.03 : 0));
    this.nextBlink -= dt; if (Math.abs(this.headYaw - before) > 2.6 * dt && this.nextBlink > 0.5 && this.nextBlink < 2.5) this.nextBlink = 0;
    if (this.nextBlink <= 0) { this.blink = 0.17; this.nextBlink = Math.random() < 0.18 ? 0.28 : some(2, 5); }
    this.blink = Math.max(0, this.blink - dt);
    this.nextDart -= dt; if (this.nextDart <= 0) { this.nextDart = some(0.4, 1.5); this.dart = [some(-0.09, 0.09), some(-0.07, 0.07)]; }
    this.smile = damp(this.smile, this.hiding ? 0 : dist < 9 && !talking ? 0.3 : 0.08, 3, dt);
    const lids = this.hiding && this.scare > 0.15 ? 1 : this.blink > 0 ? Math.sin((this.blink / 0.17) * Math.PI) ** 0.6 : 0, lively = talking ? Math.max(0, Math.sin(t * 1.7) * Math.sin(t * 0.83)) * 0.6 : 0;
    this.face.set({
      jaw: clamp(m.jaw * 0.95 + (this.hiding ? 0.12 : 0), 0, 1), wide: m.wide, round: m.round, smile: clamp(q.smile + this.smile, 0, 1) * (1 - m.round), blink: clamp(lids, 0, 1),
      up: clamp(q.brow + lively, 0, 1), frown: clamp(q.frown, 0, 1), right: clamp(-(rel - this.chestYaw - this.headYaw) / 0.55 + this.dart[0], -1, 1), down: clamp(-(rise - this.headPitch) / 0.45 + this.dart[1], -1, 1),
    });
  }
}
