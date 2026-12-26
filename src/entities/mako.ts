import * as THREE from 'three';
import { hdr, type Materials } from '../world/materials';
import { clamp, damp } from '../world/random';
import { SURF, Sculpt, bevelBox, grid, outward, profile, tube, type Ring, type V3 } from '../world/sculpt';
import { REST, actPose, mouthAt, type Act, type Pose } from './acting';
import { fist } from './figures';

/** What Mako can notice in one frame. */
export interface Cue {
  /** The player's eyes. */
  eye: THREE.Vector3;
  /** What Mako is saying right now, and how long ago it began. */
  line: { text: string; act?: Act; t: number; secs: number } | null;
  /** Where the nearest enemy is. */
  threat: THREE.Vector3 | null;
}

const SKIN = 0xd6a480, HAIR = 0x1d1512, COAT = 0x3c5f8c, SCARF = 0xf0702a, TRIM = hdr('#ffb64a', 1.5);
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

/** The part of the head that moves. Every shape in it must keep its number of points, whatever the expression. */
function face(s: Sculpt, e: Face) {
  const c = new THREE.Color(SKIN), dark = c.clone().multiplyScalar(0.55);
  const chin = (g: THREE.BufferGeometry) => {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = clamp((0.092 - y) / 0.03, 0, 1) * clamp((0.03 - z) / 0.06, 0, 1);
      const cheek = Math.exp(-((Math.abs(x) - 0.045) ** 2 + (y - 0.115) ** 2) / 0.0006) * (z < 0 ? 1 : 0) * e.smile;
      p.setXYZ(i, x + Math.sign(x) * cheek * 0.004, y - e.jaw * 0.017 * k + cheek * 0.004, z + e.jaw * 0.004 * k - cheek * 0.003);
    }
    return g;
  };
  s.add(chin(tube([[0.032, 0.022, 0.02, 0, -0.062], [0.045, 0.044, 0.046, 0, -0.045], [0.07, 0.057, 0.07, 0, -0.022], [0.105, 0.066, 0.084, 0, -0.008], [0.145, 0.0725, 0.092, 0, 0], [0.185, 0.0735, 0.097, 0, 0.004], [0.225, 0.074, 0.099, 0, 0.007], [0.26, 0.064, 0.086, 0, 0.012], [0.285, 0.04, 0.056, 0, 0.014], [0.294, 0.008, 0.012, 0, 0.014]], { seg: 30, square: 2.25, smooth: 3 })), SURF.skin, c, {}, 80);
  s.add(tube([[0.112, 0.015, 0.012, 0, -0.092], [0.122, 0.0165, 0.019, 0, -0.094], [0.15, 0.0095, 0.014, 0, -0.091], [0.182, 0.008, 0.008, 0, -0.088]], { seg: 10 }), SURF.skin, c, {}, 80); // Nose

  // Mouth: a dark opening with teeth in it, and two lips that follow its edge
  const open = 0.0011 + e.jaw * 0.0125 + e.round * 0.0025, w = 0.0225 * (1 + 0.2 * e.wide + 0.28 * e.smile - 0.4 * e.round), y0 = 0.0855 - e.jaw * 0.0065, corner = e.smile * 0.008 - e.frown * 0.004, out = e.round * 0.004;
  s.ball(SURF.polymer, 0x1a0707, 0, y0, -0.0862, w * 0.93, open, 0.0066, 14);
  s.add(bevelBox(w * 1.25, 0.0004 + open * 0.36, 0.003, 0.0002), SURF.skin, 0xd9d2c4, { y: y0 + open * 0.6, z: -0.0914 });
  for (const lip of [1, -1]) {
    const us = [-1, -0.75, -0.45, -0.15, 0.15, 0.45, 0.75, 1];
    s.add(cord(us.map((u) => [u * w, y0 + lip * (open + 0.0018) * (1 - u * u) + corner * u * u, -0.0935 - out + 0.0065 * u * u] as V3), us.map((u) => (lip > 0 ? 0.0034 : 0.0042) * (1 - 0.55 * u * u)), [0, 1, 0]), SURF.skin, lip > 0 ? 0x9c5148 : 0xb0625a, {}, 80);
  }

  for (const side of [-1, 1]) {
    const at = new THREE.Vector3(side * 0.0315, 0.169, -0.0785), R = 0.0152, yaw = e.right * 0.55, pitch = e.down * 0.45;
    s.ball(SURF.skin, dark, at.x, at.y + 0.001, at.z - 0.001, 0.0205, 0.0165, 0.0115, 12);
    s.ball(SURF.leather, 0xe9ebee, at.x, at.y, at.z, R, R, R, 14);
    const ray = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const on = (k: number, r: number, d: number, surf: typeof SURF.glass | typeof SURF.skin, color: THREE.ColorRepresentation) => s.ball(surf, color, at.x + ray.x * R * k, at.y + ray.y * R * k, at.z + ray.z * R * k, r, r, d, 12);
    on(0.88, 0.0076, 0.0034, SURF.skin, 0x8a5520); on(0.98, 0.0041, 0.0026, SURF.skin, 0x050304);
    s.ball(SURF.glow, hdr('#ffffff', 1.1), at.x + ray.x * R + 0.0028, at.y + ray.y * R + 0.0034, at.z - R - 0.0014, 0.0014, 0.0014, 0.001, 6);
    // Lids are half shells that turn over the eye. `edge` is how high the front edge stands.
    const top = clamp(0.5 + e.up * 0.28 - e.frown * 0.16 - e.down * 0.18, 0, 1) * (1 - e.blink) - 0.42 * e.blink, low = -0.62 + e.smile * 0.2 + e.frown * 0.1 + e.blink * 0.14, r = 0.0176;
    s.add(new THREE.SphereGeometry(r, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(top).translate(at.x, at.y, at.z), SURF.skin, c.clone().multiplyScalar(0.82));
    s.add(new THREE.SphereGeometry(r, 16, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).rotateX(low).translate(at.x, at.y, at.z), SURF.skin, c.clone().multiplyScalar(0.88));
    const lash = [-1.05, -0.7, -0.35, 0, 0.35, 0.7, 1.05].map((a) => new THREE.Vector3(Math.sin(a) * r, 0, -Math.cos(a) * r).applyAxisAngle(new THREE.Vector3(1, 0, 0), top).add(at).toArray() as V3);
    s.add(cord(lash, lash.map((_, i) => 0.0013 + 0.0004 * Math.sin((i / 6) * Math.PI)), [0, 1, 0], 5), SURF.cloth, 0x0c0808, {}, 80);
    const brow = [0, 0.25, 0.5, 0.75, 1];
    s.add(cord(brow.map((u) => [side * (0.0125 + u * 0.041 - e.frown * 0.003 * (1 - u)), 0.196 + Math.sin(u * 2.6) * 0.004 - u * 0.003 + e.up * (0.008 + 0.005 * Math.sin(u * Math.PI)) - e.frown * (0.011 * (1 - u) - 0.003 * u), -0.0955 + u * u * 0.021 - e.up * 0.0006] as V3), [0.004, 0.0048, 0.0045, 0.0036, 0.0018], [0, 1, 0]), SURF.cloth, HAIR, {}, 80);
  }
}

/** Neck, ears, hair and glasses. The rims are lit and empty, so the eyes can be read from across the street. */
function hair(s: Sculpt) {
  const c = new THREE.Color(SKIN), dark = c.clone().multiplyScalar(0.62), gold = 0xc8a24e;
  s.add(tube([[-0.06, 0.062, 0.062, 0, 0.012], [0.03, 0.053, 0.056, 0, 0.012], [0.075, 0.054, 0.062, 0, 0.006]], { seg: 14 }), SURF.skin, c, {}, 80);
  for (const e of [-1, 1]) { s.ball(SURF.skin, c, e * 0.0755, 0.158, 0.012, 0.011, 0.027, 0.018, 10); s.ball(SURF.skin, dark, e * 0.083, 0.158, 0.008, 0.005, 0.016, 0.009, 8); }
  s.add(tube([[0.045, 0.082, 0.05, 0, 0.052], [0.08, 0.091, 0.062, 0, 0.045], [0.14, 0.092, 0.078, 0, 0.034], [0.2, 0.088, 0.094, 0, 0.022], [0.238, 0.085, 0.112, 0, 0.005], [0.27, 0.074, 0.1, 0, 0.009], [0.3, 0.048, 0.066, 0, 0.012], [0.312, 0.01, 0.014, 0, 0.012]], { seg: 28, folds: 0.035 }), SURF.leather, HAIR, {}, 50);
  // A parting: strands fall to both sides of the brow
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) s.limb(SURF.leather, HAIR, [e * 0.016 + 0.01, 0.289 - i * 0.003, -0.066 + i * 0.012], [e * (0.078 + i * 0.006), 0.19 - i * 0.045, -0.062 + i * 0.022], [[0, 0.01, 0.01], [0.45, 0.0125, 0.016, e * 0.02, -0.011], [1, 0.004, 0.005]], { seg: 9, seed: i });
  // Wet locks from the crown forward, over the edge of the cap
  for (let i = -3; i <= 3; i++) s.limb(SURF.leather, HAIR, [i * 0.013, 0.31 - Math.abs(i) * 0.005, 0.045], [i * 0.025 + 0.006, 0.243 - Math.abs(i) * 0.012 + (i & 1) * 0.008, -0.103 + Math.abs(i) * 0.0085], [[-0.1, 0.006, 0.006], [0.25, 0.013, 0.014, 0, 0], [0.62, 0.0135, 0.015, i * 0.002, -0.034], [1, 0.004, 0.005]], { seg: 9, seed: i });
  for (const e of [-1, 1]) {
    s.add(new THREE.TorusGeometry(0.0245, 0.0019, 6, 26), SURF.glow, hdr('#ffbf45', 1.25), { x: e * 0.0315, y: 0.169, z: -0.1045, ry: e * -0.12 }); s.add(new THREE.TorusGeometry(0.0262, 0.0016, 6, 26), SURF.alu, gold, { x: e * 0.0315, y: 0.169, z: -0.1035, ry: e * -0.12 });
    s.box(SURF.alu, gold, e * 0.07, 0.172, -0.05, 0.002, 0.003, 0.1, { ry: e * 0.22, r: 0.0008 });
  }
  s.box(SURF.alu, gold, 0, 0.174, -0.1065, 0.014, 0.003, 0.003, { r: 0.001 }); s.ball(SURF.chrome, 0xd8b45a, 0.082, 0.132, 0.004, 0.006, 0.006, 0.006, 8);
}

const CHEST: Ring[] = [[0.94, 0.17, 0.13], [1.0, 0.178, 0.138], [1.08, 0.172, 0.128], [1.2, 0.185, 0.132], [1.33, 0.205, 0.138], [1.4, 0.196, 0.124], [1.45, 0.14, 0.1], [1.48, 0.09, 0.085, 0, 0.01]];
/** How far forward the coat stands at some point of the chest. */
const front = (x: number, y: number) => { let i = 0; while (i < CHEST.length - 2 && y > CHEST[i + 1][0]) i++; const a = CHEST[i], b = CHEST[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1); return -(a[2] + (b[2] - a[2]) * t) * Math.max(0, 1 - (Math.abs(x) / (a[1] + (b[1] - a[1]) * t)) ** 2.2) ** (1 / 2.2); };

/** Torso with belt, lapels and scarf, in standing height. */
function torso(s: Sculpt) {
  s.add(tube(CHEST, { seg: 32, square: 2.2, folds: 0.012, smooth: 3 }), SURF.cloth, COAT, {}, 65);
  const light = new THREE.Color(COAT).multiplyScalar(1.35);
  for (const e of [-1, 1]) {
    // Lapels open in a V, with a line of light along the outer edge
    const flap = (pts: [number, number][], out: number) => { const g = profile(pts.map(([x, y]) => [e * x, y]), 0.01, { front: true, bevel: 0.003 }), p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + front(p.getX(i), p.getY(i)) - out); return g; };
    s.add(flap([[0.014, 1.12], [0.05, 1.22], [0.05, 1.32], [0.112, 1.31], [0.102, 1.27], [0.07, 1.19]], 0.006), SURF.cloth, light); s.add(flap([[0.05, 1.325], [0.05, 1.41], [0.105, 1.4], [0.125, 1.33]], 0.007), SURF.cloth, light);
    const edge = ([[0.019, 1.12], [0.075, 1.19], [0.107, 1.27], [0.117, 1.31]] as const).map(([x, y]) => [e * x, y, front(x, y) - 0.009] as V3); s.add(cord(edge, edge.map(() => 0.0026), [0, 0, 1], 6), SURF.glow, TRIM);
    s.rod(SURF.alu, 0x8d7444, e * 0.05 + 0.02, 1.1, -0.135, 0.011, 0.012, { axis: 'z', seg: 10 }); s.box(SURF.cloth, light, e * 0.182, 1.415, 0, 0.05, 0.012, 0.075, { rz: e * -0.45, r: 0.005 });
  }
  s.add(tube([[1.01, 0.189, 0.149], [1.03, 0.193, 0.152], [1.06, 0.188, 0.146]], { seg: 24, square: 2.2, smooth: 1 }), SURF.leather, 0x1a1411, {}, 50); s.box(SURF.alu, 0xa58a52, 0.02, 1.035, -0.152, 0.055, 0.045, 0.014, { r: 0.005 });
  for (const [y, k, lean] of [[1.462, 1.12, 0.1], [1.502, 1, -0.12]]) { const t = new THREE.TorusGeometry(0.086 * k, 0.034, 9, 26), q = t.attributes.position as THREE.BufferAttribute; for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getY(i), q.getX(i)); q.setZ(i, q.getZ(i) * (1 + 0.16 * Math.sin(a * 11))); } t.rotateX(Math.PI / 2 + lean); t.deleteAttribute('normal'); s.add(t, SURF.cloth, SCARF, { y, z: 0.004 }, 60); }
}

const COATS = ['x', 'z', 'squat'] as const;
type Coat = Record<(typeof COATS)[number], number>;

/** The coat below the belt. It swings from the waist, and spreads on the ground when Mako crouches. */
function skirt(s: Sculpt, e: Coat) {
  const warp = (g: THREE.BufferGeometry, folds = true) => {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(z, x), k = Math.max(0, (1.05 - y) / 0.63), f = folds ? 1 + 0.075 * k * Math.sin(a * 9 + Math.sin(y * 5)) : 1;
      x *= f; z *= f; if (folds) y -= 0.03 * k * Math.sin(a * 4 + 1);
      p.setXYZ(i, x * (1 + e.squat * 0.32 * k) + e.x * k ** 1.6, WAIST + (y - WAIST) * (1 - 0.2 * e.squat), z * (1 + e.squat * 0.6 * k) - e.squat * 0.1 * k + e.z * k ** 1.6);
    }
    return g;
  };
  s.add(warp(tube([[0.42, 0.265, 0.235, 0, 0.02], [0.55, 0.245, 0.215, 0, 0.015], [0.75, 0.215, 0.18, 0, 0.01], [0.95, 0.188, 0.148], [1.05, 0.176, 0.136]], { seg: 40, square: 2.2, smooth: 4 })), SURF.cloth, COAT, {}, 65);
  // The open front edge, a line of light down it, buttons and pocket flaps
  const strip = (x: number, w: number, d: number, z: number) => { const g = new THREE.BoxGeometry(w, 0.56, d, 1, 8, 1); const p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + x, p.getY(i) + 0.715, p.getZ(i) + z - 0.147 - (0.995 - (p.getY(i) + 0.715)) * 0.135); g.deleteAttribute('normal'); return warp(g, false); };
  s.add(strip(0.02, 0.014, 0.03, 0), SURF.cloth, 0x141b26); s.add(strip(0.031, 0.0045, 0.008, -0.013), SURF.glow, TRIM);
  for (const x of [-1, 1]) {
    s.add(warp(new THREE.BoxGeometry(0.12, 0.05, 0.025).rotateX(0.12).rotateY(x * -0.45).translate(x * 0.125, 0.86, -0.147), false), SURF.cloth, new THREE.Color(COAT).multiplyScalar(0.8));
    for (let i = 0; i < 2; i++) s.add(warp(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 10).rotateX(Math.PI / 2).translate(x * 0.05 + 0.02, 0.95 - i * 0.12, -0.158 - i * 0.014), false), SURF.alu, 0x8d7444);
  }
}

/** Shin and boot. The knee is at the origin; everything above it stays under the coat. */
function shin(s: Sculpt, e: number) {
  s.limb(SURF.cloth, 0x20222b, [0, 0.1, 0.01], [0, -BONE, 0.002], [[0, 0.07, 0.078], [0.4, 0.061, 0.069], [0.7, 0.057, 0.063], [1, 0.05, 0.056]], { seg: 12, folds: 0.05, seed: e });
  s.base = new THREE.Matrix4().makeTranslation(0, -BONE - ANKLE, 0);
  const foot = tube([[-0.07, 0.034, 0.032], [0.02, 0.043, 0.046], [0.1, 0.043, 0.034, 0, -0.008], [0.17, 0.034, 0.022, 0, -0.018], [0.185, 0.01, 0.01, 0, -0.02]] as Ring[], { seg: 12, square: 2.4 }); foot.rotateX(-Math.PI / 2);
  s.add(foot, SURF.leather, 0x33201b, { y: 0.05, ry: e * -0.25 }, 60); s.box(SURF.rubber, 0x0c0c0e, 0, 0.014, -0.05, 0.088, 0.026, 0.26, { ry: e * -0.25, r: 0.01 });
  s.limb(SURF.leather, 0x33201b, [0, 0.04, 0.0], [0, 0.26, 0.0], [[0, 0.046, 0.056], [0.5, 0.052, 0.058], [1, 0.06, 0.066]], { seg: 12, smooth: 1 });
}

const HAND = ['curl', 'index'] as const;
/** An open left hand: fingers along -y, palm towards -z, thumb towards -x. `curl` closes it, the index finger on its own. */
function hand(s: Sculpt, e: Record<(typeof HAND)[number], number>) {
  s.limb(SURF.skin, SKIN, [0, 0.02, 0], [0, -0.04, 0], [[0, 0.027, 0.023], [1, 0.032, 0.018]], { seg: 10, smooth: 1 });
  s.box(SURF.skin, SKIN, 0, -0.068, 0, 0.08, 0.085, 0.03, { r: 0.013 });
  const finger = (x: number, y: number, len: number, r: number, bend: number, fan: number) => {
    const pts: V3[] = [[x, y + 0.012, 0]]; let a = 0.12 + bend * 0.5, p: V3 = [x, y, 0];
    pts.push(p);
    for (const part of [0.42, 0.32, 0.26]) { p = [p[0] + Math.sin(fan) * len * part * Math.cos(a), p[1] - Math.cos(a) * len * part, p[2] - Math.sin(a) * len * part]; pts.push(p); a += 0.12 + bend * 1.35; }
    s.add(cord(pts, [r, r * 1.05, r, r * 0.92, r * 0.7], [1, 0, 0]), SURF.skin, SKIN, {}, 80);
  };
  finger(-0.029, -0.108, 0.082, 0.0092, e.index, -0.08); finger(-0.0095, -0.11, 0.09, 0.0095, e.curl, -0.02); finger(0.0105, -0.109, 0.083, 0.0092, e.curl, 0.04); finger(0.029, -0.105, 0.066, 0.0082, e.curl, 0.12);
  const k = e.curl; s.add(cord([[-0.03, -0.035, -0.004], [-0.052 + k * 0.01, -0.062, -0.014 - k * 0.01], [-0.066 + k * 0.03, -0.09, -0.02 - k * 0.018], [-0.074 + k * 0.055, -0.114, -0.024 - k * 0.022]], [0.013, 0.0125, 0.0108, 0.007], [0, 0, 1]), SURF.skin, SKIN, {}, 80);
}

const sleeve: Ring[] = [[-0.2, 0.012, 0.012], [-0.15, 0.04, 0.045], [-0.04, 0.062, 0.066], [0.15, 0.067, 0.068], [0.5, 0.062, 0.063], [1.05, 0.055, 0.056], [1.14, 0.03, 0.03]], cuff: Ring[] = [[-0.12, 0.034, 0.034], [-0.05, 0.053, 0.053], [0.3, 0.056, 0.055], [0.85, 0.052, 0.05], [0.95, 0.054, 0.052]];
function sleeves(upper: Sculpt, fore: Sculpt, seed: number) {
  upper.limb(SURF.cloth, COAT, [0, 0, 0], [0, -UPPER, 0], sleeve, { seg: 14, folds: 0.05, seed });
  fore.limb(SURF.cloth, COAT, [0, 0, 0], [0, -FORE, 0], cuff, { seg: 14, folds: 0.05, seed: seed + 2 });
  fore.add(new THREE.TorusGeometry(0.0545, 0.0028, 5, 24).rotateX(Math.PI / 2).translate(0, -FORE * 0.86, 0), SURF.glow, TRIM);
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
    this.tail.add(made((s) => { s.limb(SURF.cloth, SCARF, [0, 0, 0], [0.04, -0.44, -0.068], [[0, 0.042, 0.02], [0.3, 0.05, 0.016], [0.7, 0.054, 0.013], [1, 0.058, 0.012]], { seg: 12, square: 3, folds: 0.08 }); for (let i = 0; i < 6; i++) s.box(SURF.cloth, SCARF, -0.005 + i * 0.018, -0.465, -0.07, 0.007, 0.055, 0.007, { r: 0.002 }); }));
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
