import * as THREE from 'three';
import { Batcher } from './Batcher';
import { bolts, inside, lettering } from './forge';
import { carriages } from './nightline';
import { hdr, type Materials } from './materials';
import { SURF, Sculpt, grid, outward, profile, sides, type V3 } from './sculpt';

/** What the city itself has built: the legs of the highway, kerbs, street lamps, and the hall of the central station. */
type RGB = THREE.ColorRepresentation;

/** Leg of the highway, poured in one piece: corners cut off, a foot that spreads a little, a head that opens under the road. Fills `w` by `d`; the head is `cap` by 11 m. */
export function pier(s: Sculpt, x: number, z: number, w: number, d: number, cap: number, h: number) {
  const ring = (y: number, a: number, b: number, c: number): V3[] => { const p: V3[] = []; for (const [sx, sz, first] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 0], [1, -1, 1]]) { const one: V3 = [sx * a, y, sz * (b - c)], two: V3 = [sx * (a - c), y, sz * b]; p.push(...(first ? [two, one] : [one, two])); } return p; };
  const a = w / 2, b = d / 2, rows = [ring(0, a, b, 0.2), ring(0.5, a, b, 0.2), ring(0.56, a - 0.03, b - 0.03, 0.2), ring(3.2, a - 0.03, b - 0.03, 0.2), ring(5.6, a - 0.03, b - 0.03, 0.2)];
  for (let i = 1; i <= 9; i++) { const t = i / 9, k = 1 - Math.sqrt(1 - t * t); rows.push(ring(5.6 + (h - 6.35) * t, a - 0.03 + (cap / 2 - a) * k, b - 0.03 + (5.5 - b) * k, 0.2 + 0.1 * k)); } rows.push(ring(h, cap / 2 - 0.03, 5.47, 0.3));
  s.add(outward(grid(rows, { ring: true }), [0, h / 2, 0]), SURF.poured, 0x878d99, { x, z }, 28);
  // Pour line, bearings between head and road, a number stencilled on by the city
  for (const q of [-4.2, -1.4, 1.4, 4.2]) s.box(SURF.rubber, 0x15171b, x, h - 0.02, z + q, cap * 0.5, 0.1, 0.5);
  for (const e of [-1, 1]) lettering(s, `C1-${Math.round(Math.abs(x)) + (x < 0 ? 100 : 200)}`, 0.2, 0x2a2d33, { x, y: 2.95, z: z + e * (b - 0.026), ry: e > 0 ? 0 : Math.PI });
}

/** Kerb stones along z from `z0` down to `z1`, their rounded nose towards `out`. */
export function kerb(s: Sculpt, x: number, z0: number, z1: number, out: 1 | -1, r: () => number) {
  const nose: [number, number][] = [[-0.1, 0.17], [0.045, 0.17], [0.08, 0.158], [0.1, 0.125], [0.115, 0]];
  for (let z = z0; z > z1; z -= 1.5) {
    if (r() <= 0.05) continue; const k = 0.75 + 0.35 * Math.abs(Math.sin(z * 12.9 + x)), dip = 0.004 * Math.sin(z * 7.7), end = (q: number, g: number): V3[] => nose.map(([u, v]) => [x + out * (u - g * 0.6), Math.max(0, v - g + dip), z + q]);
    s.add(outward(grid([end(-0.738, 0.02), end(-0.715, 0), end(0.715, 0), end(0.738, 0.02)]), [x - out, -1, z]), SURF.concrete, new THREE.Color(0x6a6f7a).multiplyScalar(k), {}, 40);
  }
}

/** Street lamp: flange and bolts, a hatch for the wires, an arm that bends over the road, a flat head with a lens. Its lens is at (x - side * 1.4, 6.28). */
export function streetLamp(s: Sculpt, x: number, z: number, side: number, color: string) {
  const STEEL = 0x3d424e, arm: V3[] = Array.from({ length: 8 }, (_, i) => { const t = i / 7, a = t * Math.PI / 2; return [x - side * (0.75 * (1 - Math.cos(a)) + t * 0.12), 5.72 + 0.7 * Math.sin(a), z]; });
  s.rod(SURF.metal, 0x2c3038, x, 0.02, z, 0.19, 0.05, { seg: 16 }); bolts(s, [[0.14, 0], [-0.14, 0], [0, 0.14], [0, -0.14]].map(([a, b]): V3 => [x + a, 0.055, z + b]), 'y', 0.018, 0x6d747f);
  s.rod(SURF.satin, STEEL, x, 0.55, z, 0.105, 1.06, { seg: 14 }); s.rod(SURF.satin, 0x2c3038, x, 1.09, z, 0.112, 0.03, { seg: 14 }); s.rod(SURF.satin, STEEL, x, 3.4, z, 0.08, 4.66, { top: 0.052, seg: 12 });
  s.box(SURF.satin, 0x31353f, x - side * 0.094, 0.62, z, 0.035, 0.4, 0.11, { r: 0.01 }); s.box(SURF.satin, 0xc7ccd4, x - side * 0.079, 1.72, z, 0.012, 0.16, 0.1, { r: 0.003 }); for (const y of [1.66, 1.78]) s.rod(SURF.metal, 0x6d747f, x, y, z, 0.082, 0.016, { seg: 12 });
  for (let i = 0; i < arm.length - 1; i++) s.limb(SURF.satin, STEEL, arm[i], arm[i + 1], [[0, 0.05 - i * 0.002, 0.05 - i * 0.002], [1, 0.048 - i * 0.002, 0.048 - i * 0.002]], { seg: 10, smooth: 1 });
  const hx = x - side * 1.4; s.add(profile([[-0.55, 0], [0.5, 0], [0.56, 0.03], [0.5, 0.09], [0.1, 0.135], [-0.4, 0.12], [-0.56, 0.05]], 0.3, { bevel: 0.02, round: 0.03 }), SURF.satin, 0x4a505d, { x: hx, y: 6.33, z, ry: side * Math.PI / 2 });
  s.box(SURF.satin, 0x1b1e25, hx, 6.325, z, 0.82, 0.03, 0.25, { r: 0.008 }); s.box(SURF.glow, hdr(color, 5), hx, 6.305, z, 0.7, 0.03, 0.2, { r: 0.012 }); s.rod(SURF.polymer, 0x15171c, hx + side * 0.3, 6.48, z, 0.035, 0.05, { seg: 10 }); // The eye that tells night from day
}

/** Ticket gate, 0.5 by 1.05 by 2 m along z: brushed flanks, a dark glass top with the reader, a lit arrow at each end, flaps folded away. */
function ticketGate(s: Sculpt, x: number, z: number) {
  inside(s, { x, z }, () => {
    const side: [number, number][] = [[-1, 0.06], [1, 0.06], [1, 0.8], [0.94, 0.95], [0.78, 1.0], [-0.78, 1.0], [-0.94, 0.95], [-1, 0.8]];
    s.add(profile(side, 0.44, { bevel: 0.02, round: 0.05 }), SURF.alu, 0x8b929d, {}, 35); s.box(SURF.satin, 0x15171c, 0, 0.035, 0, 0.4, 0.07, 1.9);
    for (const e of [-1, 1]) { s.box(SURF.satin, 0x20242c, e * 0.223, 0.52, 0, 0.016, 0.62, 1.5, { r: 0.006 }); s.box(SURF.satin, 0x1f55c8, e * 0.233, 0.76, 0, 0.004, 0.03, 1.46); for (const q of [-0.36, 0.36]) { s.box(SURF.rubber, 0x0c0d10, e * 0.232, 0.5, q, 0.006, 0.5, 0.05); s.box(SURF.lens, 0xd8a43a, e * 0.238, 0.55, q, 0.012, 0.42, 0.03, { r: 0.004 }); } }
    s.box(SURF.glass, 0x0a0f16, 0, 1.004, 0, 0.36, 0.024, 1.36, { r: 0.008 });
    for (const e of [-1, 1]) {
      s.rod(SURF.satin, 0x12161d, 0, 1.022, e * 0.42, 0.115, 0.018, { seg: 26 }); s.add(new THREE.TorusGeometry(0.098, 0.008, 6, 34).rotateX(Math.PI / 2), SURF.glow, hdr('#3aa0ff', 2.2), { y: 1.034, z: e * 0.42 });
      s.box(SURF.glow, hdr('#8fe6c4', 0.5), 0, 1.018, e * 0.12, 0.2, 0.004, 0.11); s.box(SURF.satin, 0x0b0d11, 0, 0.66, e * 0.994, 0.26, 0.26, 0.02, { r: 0.01 });
      const g = (w: number, h: number, dx: number, dy: number, rz: number) => s.box(SURF.glow, hdr('#38ffb0', 2), dx, 0.66 + dy, e * 1.006, w, h, 0.004, { rz }); g(0.026, 0.13, 0, -0.02, 0); g(0.026, 0.09, -0.028, 0.03, -0.75); g(0.026, 0.09, 0.028, 0.03, 0.75);
    }
  });
}

/** Where the hall ends: platform doors in a row, and behind them the last train, waiting with its lamps on. */
export const HALL = { back: -139.32, train: -143.4 };
export interface Hall { s: Sculpt; b: Batcher; mats: Materials; scene: THREE.Object3D; lamp: (x: number, y: number, z: number, color: string, power: number, range: number) => void }
export function stationHall({ s, b, mats, scene, lamp }: Hall): THREE.Group {
  for (const x of [-4.5, -1.5, 1.5, 4.5]) ticketGate(s, x, -125.5);
  // Ceiling of long panels with deep joints, and troughs for the lamps
  b.box(mats.sheet, 0, 6.1, -131.4, 13, 0.1, 16.4, { color: 0x4d5463 }); for (let i = 0; i < 9; i++) s.box(SURF.satin, 0x343a46, -6 + i * 1.5, 6.02, -131.4, 0.09, 0.14, 16.2, { r: 0.012 });
  for (let i = 0; i < 5; i++) { const z = -124 - i * 3.2; for (const e of [-1, 1]) s.box(SURF.alu, 0x7d8592, 0, 5.95, z + e * 0.25, 9.2, 0.14, 0.05, { r: 0.012 }); for (const e of [-1, 1]) s.box(SURF.alu, 0x7d8592, e * 4.58, 5.95, z, 0.05, 0.14, 0.5, { r: 0.012 }); }
  // Yellow guide strip through the gates and along the doors
  s.plain = true; for (let i = 0; i < 26; i++) s.box(SURF.polymer, 0xb98a1c, 0, 0.104, -124.2 - i * 0.55, 0.3, 0.012, 0.53); for (let i = 0; i < 22; i++) s.box(SURF.polymer, 0xb98a1c, -5.78 + i * 0.55, 0.104, -138.5, 0.53, 0.012, 0.3); s.plain = false;
  // Platform doors: eight leaves in steel, glass to 2.5 m, a lit band above that says where the train goes
  const Z = HALL.back, W = 12.9, bay = W / 8, GREEN = 0x1f6a55;
  for (let i = 0; i <= 8; i++) s.box(SURF.alu, 0x9aa1ac, -W / 2 + i * bay, 1.36, Z - 0.05, i % 2 ? 0.05 : 0.11, 2.5, 0.12, { r: 0.012 });
  for (const [y, h] of [[0.2, 0.2], [2.62, 0.13]]) s.box(SURF.alu, 0x9aa1ac, 0, y, Z - 0.05, W, h, 0.13, { r: 0.012 }); s.box(SURF.satin, 0x15181e, 0, 3.12, Z - 0.03, W, 0.88, 0.12, { r: 0.015 }); s.box(SURF.satin, GREEN, 0, 2.735, Z + 0.036, W, 0.07, 0.012);
  for (let i = 0; i < 8; i++) { const x = -W / 2 + (i + 0.5) * bay; s.box(SURF.satin, GREEN, x, 1.18, Z - 0.05, bay - 0.1, 0.03, 0.02); if (i % 2) s.rod(SURF.chrome, 0xb4bbc5, x - bay / 2 + 0.12, 1.25, Z + 0.02, 0.014, 0.5, { seg: 10 }); }
  const AMBER = hdr('#ffb43a', 1.5), say = (t: string, h: number, x: number, y: number, jp = false, c: RGB = AMBER) => lettering(s, t, h, c, { x, y, z: Z + 0.034 }, { jp, surf: SURF.glow });
  s.box(SURF.glass, 0x07090d, 0, 3.14, Z + 0.03, 5.6, 0.62, 0.006); say('夜行', 0.34, -2.15, 3.14, true); say('NIGHTLINE', 0.24, -0.55, 3.14); say('23:59', 0.32, 1.95, 3.14); for (const e of [-1, 1]) { s.rod(SURF.satin, GREEN, e * 4.6, 3.14, Z + 0.036, 0.27, 0.014, { axis: 'z', seg: 32 }); lettering(s, '1', 0.32, 0xeef2f6, { x: e * 4.6, y: 3.14, z: Z + 0.046 }); lettering(s, '番線', 0.17, 0xc9d0da, { x: e * 4.6 + 0.55, y: 3.14, z: Z + 0.034 }, { jp: true }); }
  // Tiles above, a ledge, and a clock
  for (let j = 0; j < 5; j++) for (let i = 0; i < 13; i++) s.box(SURF.porcelain, new THREE.Color(0x9ba8b4).multiplyScalar(0.72 + 0.3 * Math.abs(Math.sin(i * 7.1 + j * 3.7))), -6 + i, 3.83 + j * 0.47, Z - 0.03, 0.985, 0.455, 0.05, { r: 0.008 });
  s.rod(SURF.alu, 0x7d8592, 0, 4.75, Z + 0.05, 0.47, 0.1, { axis: 'z', seg: sides(0.47, 36) }); s.rod(SURF.glow, hdr('#e8f0ff', 0.9), 0, 4.75, Z + 0.1, 0.42, 0.012, { axis: 'z', seg: 40 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; s.box(SURF.satin, 0x15181e, Math.sin(a) * 0.36, 4.75 + Math.cos(a) * 0.36, Z + 0.108, i % 3 ? 0.014 : 0.026, 0.07, 0.004, { rz: -a }); } s.box(SURF.satin, 0x15181e, -0.012, 4.85, Z + 0.112, 0.03, 0.24, 0.004, { rz: 0.02 }); s.box(SURF.satin, 0x15181e, -0.017, 4.9, Z + 0.114, 0.02, 0.34, 0.004, { rz: 0.1 });
  // The platform behind: its own small space, seen through the glass only
  const far = new Batcher(), q = new Sculpt(), own = new THREE.Group(); far.box(mats.matte, 0, -0.12, -141.4, 26, 0.2, 3.3, { color: 0x7a808c }); far.box(mats.matte, 0, -1.5, -146, 26, 0.3, 8, { color: 0x15171b }); far.box(mats.matte, 0, 4.7, -143.6, 26, 0.2, 8, { color: 0x3c424d }); far.box(mats.sheet, 0, -1.5, -147.6, 26, 6.4, 0.3, { color: 0x59616e }); for (const e of [-1, 1]) far.box(mats.matte, e * 12.9, -1.5, -143.6, 0.3, 6.4, 8, { color: 0x2c3038 });
  far.box(mats.matte, 0, 0.085, -142.75, 26, 0.02, 0.32, { color: 0xb98a1c }); for (const x of [-7.4, 0, 7.4]) { far.cyl(mats.matte, x, 0, -140.9, 0.2, 4.7, { seg: 22, color: 0x8a92a0 }); far.box(mats.glow, x, 4.5, -141.9, 4.6, 0.06, 0.16, { color: hdr('#ffe9c4', 2.6) }); }
  q.into(far, mats.model); own.add(far.build());
  const tb = new Batcher(), ts = new Sculpt(), train = new THREE.Group(); carriages(tb, ts, mats, 0, [0], () => {}); ts.into(tb, mats.model); train.add(tb.build()); train.rotation.y = Math.PI; train.position.set(1.4, 0.12, HALL.train); own.add(train);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, 2.3).translate(0, 1.42, Z - 0.05), new THREE.MeshStandardMaterial({ color: 0x0a1216, transparent: true, opacity: 0.22, roughness: 0.07, metalness: 0, depthWrite: false })); own.add(glass);
  lamp(-3.5, 3.6, -141.7, '#ffdca8', 26, 11); lamp(4.2, 3.6, -141.7, '#ffdca8', 26, 11); scene.add(own);
  own.traverse((o) => { o.userData.noShadow = true; }); return own;
}
