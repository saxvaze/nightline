import * as THREE from 'three';
import { hdr } from './materials';
import { seeded } from './random';
import { SURF, Sculpt, grid, outward, place, profile, tube, type Ring, type Surf, type V3 } from './sculpt';

/** Things that stand in the snow on the mountain. Like props.ts: each fills the solid box it is given, `x`/`z` is the middle, `y` 0 the ground. */
type RGB = THREE.ColorRepresentation;
export const SNOW: Surf = [0.9, 0, 0, 0.7];
const WHITE = 0xc9d9f0;
const stand = (s: Sculpt, x: number, z: number, ry: number, f: () => void, y = 0) => { const old = s.base; s.base = place({ x, y, z, ry }); f(); s.base = old; s.bake({ ground: y < 0.01 }); };

/** Snow blown against the foot of something. */
export function drift(s: Sculpt, x: number, z: number, rx: number, rz: number, h: number, ry = 0) {
  s.add(new THREE.SphereGeometry(1, 14, 7, 0, 6.2832, 0, 1.5).scale(rx, h, rz), SNOW, WHITE, { x, y: -0.03, z, ry });
}
/** A thick soft layer lying on a flat top. */
export function snowCap(s: Sculpt, x: number, y: number, z: number, w: number, d: number, h = 0.16, seed = 1) {
  const r = seeded(seed * 77 + 3), e = 0.06, wob = () => (r() - 0.5) * 0.07;
  s.add(tube([[0, w / 2 - 0.02, d / 2 - 0.02], [h * 0.35, w / 2 + e, d / 2 + e, wob(), wob()], [h * 0.75, w / 2 - 0.03, d / 2 - 0.03, wob(), wob()], [h, w * 0.36, d * 0.36, wob() * 2, wob() * 2]] as Ring[], { seg: 24, square: 7, folds: 0.012, seed }), SNOW, WHITE, { x, y, z }, 75);
}

/** Split grey rock under a cap of snow. Close to its box on all sides, so bullets stop where the stone is. */
export function boulder(s: Sculpt, x: number, z: number, w: number, h: number, d: number, seed: number) {
  const r = seeded(seed * 131 + 7), seg = 13, rows: V3[][] = [], tilt = (r() - 0.5) * 0.25;
  const bump = Array.from({ length: seg }, () => 0.9 + r() * 0.12);
  for (const [t, k] of [[-0.05, 1.03], [0.18, 1.02], [0.42, 1], [0.66, 0.95], [0.86, 0.86], [1, 0.62]] as const) rows.push(Array.from({ length: seg }, (_, j) => {
    const a = (j / seg) * 6.2832 + t * tilt, c = Math.cos(a), q = Math.sin(a), e = 0.42, m = k * bump[j] * (0.95 + r() * 0.09);
    return [Math.sign(c) * Math.abs(c) ** e * (w / 2) * m, Math.min(h, t * h * (0.94 + r() * 0.08)), Math.sign(q) * Math.abs(q) ** e * (d / 2) * m] as V3;
  }));
  stand(s, x, z, 0, () => {
    s.add(outward(grid(rows, { ring: true, caps: true }), [0, h / 2, 0]), SURF.concrete, new THREE.Color(0x6b768f).multiplyScalar(0.8 + r() * 0.35), {}, 24);
    // Snow on the shoulders: the upper rings again, a little fatter and smooth
    const cap = rows.slice(3).map((row, i) => row.map(([px, py, pz], j) => [px * (1.02 + i * 0.03), py + 0.05 + i * 0.035 + (i ? 0 : Math.sin(j * 2.3 + seed) * h * 0.07), pz * (1.02 + i * 0.03)] as V3));
    s.add(outward(grid(cap, { ring: true, caps: true }), [0, h * 0.6, 0]), SNOW, WHITE, {}, 75);
    drift(s, w * 0.28, d * 0.3, w * 0.42, d * 0.42, 0.3 + h * 0.06); drift(s, -w * 0.35, -d * 0.2, w * 0.3, d * 0.44, 0.22);
  });
}

/** Slatted snow fence with the drift it was put there to catch. 3 m long, 1.2 high, 0.5 deep. */
export function snowFence(s: Sculpt, x: number, z: number, turned: boolean, seed: number) {
  const r = seeded(seed + 40);
  stand(s, x, z, turned ? Math.PI / 2 : 0, () => {
    for (let i = 0; i < 17; i++) s.box(SURF.wood, new THREE.Color(0x6b4a34).multiplyScalar(0.7 + r() * 0.55), -1.44 + i * 0.18, 0.6 + (r() - 0.5) * 0.05, 0.02, 0.1, 1.16, 0.03, { r: 0.008, rz: (r() - 0.5) * 0.05 });
    for (const y of [0.42, 0.98]) s.box(SURF.wood, 0x4a3324, 0, y, 0.055, 3, 0.09, 0.05, { r: 0.012 });
    for (const e of [-1.35, 0, 1.35]) { s.rod(SURF.metal, 0x59616e, e, 0.62, 0.1, 0.03, 1.3, { seg: 8 }); s.box(SNOW, WHITE, e, 1.28, 0.1, 0.1, 0.05, 0.1, { r: 0.02 }); }
    for (let i = 0; i < 6; i++) s.box(SNOW, WHITE, -1.25 + i * 0.5, 1.19, 0.03, 0.42, 0.05, 0.1, { r: 0.022 });
    // The bank behind it, high enough to stop a bullet
    s.add(tube([[-1.55, 0.02, 0.05], [-1.35, 0.5, 0.16], [-0.7, 0.86, 0.26], [0, 0.95, 0.3], [0.8, 0.84, 0.25], [1.4, 0.45, 0.14], [1.58, 0.02, 0.05]] as Ring[], { seg: 16, folds: 0.03, seed }), SNOW, WHITE, { rz: -Math.PI / 2, y: 0.02, z: -0.12 }, 80);
  });
}

/** Slabs of lake ice pushed up on end. Lets the light through at its edges. */
export function iceSlabs(s: Sculpt, x: number, z: number, w: number, h: number, d: number, seed: number) {
  const r = seeded(seed * 17 + 1), n = Math.max(3, Math.round(w / 0.62)), turned = d > w, L = turned ? d : w, D = turned ? w : d;
  stand(s, x, z, turned ? Math.PI / 2 : 0, () => {
    for (let i = 0; i < n; i++) {
      const lx = ((i + 0.5) / n - 0.5) * (L - 0.3), k = h * (0.82 + r() * 0.2), wide = L / n + 0.34;
      const pts: [number, number][] = [[-wide / 2, -0.1], [wide / 2, -0.1], [wide * (0.36 + r() * 0.14), k * (0.55 + r() * 0.25)], [wide * (r() - 0.5) * 0.5, k], [-wide * (0.36 + r() * 0.14), k * (0.6 + r() * 0.25)]];
      const at = { x: lx, z: (r() - 0.5) * (D - 0.42), rx: (r() - 0.5) * 0.35, ry: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.12 };
      s.add(profile(pts, 0.2 + r() * 0.12, { bevel: 0.025, round: 0.02, front: true }), [0.14, 0.15, 0, 2.2], new THREE.Color(0x2f7f96).lerp(new THREE.Color(0x9fdcea), r() * 0.6), at, 25);
    }
    s.box([0.25, 0.1, 0, 1.8], 0x4a91a6, 0, h * 0.24, 0, L - 0.2, h * 0.5, D * 0.6, { r: 0.12 });
    for (let i = 0; i < n + 2; i++) drift(s, (r() - 0.5) * L, (r() - 0.5) * D * 1.1, 0.35 + r() * 0.5, 0.3 + r() * 0.3, 0.14 + r() * 0.22);
  });
}

/** Snow groomer in Orison's white and blue. 2.7 wide, 2.4 high, 4.8 long; blade towards -z before `ry`. */
export function groomer(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry, () => {
    for (const e of [-1, 1]) {
      s.add(profile([[-2.05, 0.42], [-1.6, 0.02], [1.6, 0.02], [2.1, 0.45], [1.95, 0.86], [-1.7, 0.86]], 0.72, { bevel: 0.03, round: 0.16 }), SURF.rubber, 0x0c0d10, { x: e * 0.96 });
      for (let i = 0; i < 17; i++) s.box(SURF.metal, 0x565d69, e * 0.96, 0.03, -1.62 + i * 0.2, 0.78, 0.05, 0.05, { r: 0.01 }); for (let i = 0; i < 17; i++) s.box(SURF.metal, 0x565d69, e * 0.96, 0.88, -1.6 + i * 0.2, 0.78, 0.04, 0.05, { r: 0.01 });
      for (let i = 0; i < 5; i++) { s.rod(SURF.rubber, 0x17191d, e * 1.31, 0.36, -1.4 + i * 0.7, 0.27, 0.05, { axis: 'x', seg: 18 }); s.rod(SURF.metal, 0x848c99, e * 1.335, 0.36, -1.4 + i * 0.7, 0.13, 0.04, { axis: 'x', seg: 14 }); }
      s.box(SURF.armour, 0xc9d0db, e * 0.96, 1.0, 0.05, 0.8, 0.1, 3.9, { r: 0.03 }); s.box(SURF.satin, 0x1f55c8, e * 1.36, 1.0, 0.05, 0.012, 0.05, 3.7, { r: 0.004 });
    }
    s.box(SURF.satin, 0x1b1e24, 0, 0.75, 0.1, 1.3, 0.7, 3.9, { r: 0.05 });
    // Cab, leaning glass, roof with lamps
    s.add(profile([[-1.5, 1.05], [0.35, 1.05], [0.4, 2.2], [-0.95, 2.24], [-1.5, 1.5]], 1.7, { bevel: 0.05, round: 0.1 }), SURF.armour, 0xd3d9e3);
    s.add(profile([[-1.47, 1.52], [-0.95, 2.14], [-0.9, 2.12], [-1.4, 1.5]], 1.46, { bevel: 0.01, round: 0.02 }), SURF.glass, 0x0b1824, { z: -0.045, y: 0.01 });
    for (const e of [-1, 1]) { s.add(profile([[-1.22, 1.5], [0.12, 1.5], [0.16, 2.08], [-0.86, 2.08]], 0.03, { bevel: 0.006, round: 0.06 }), SURF.glass, 0x0b1824, { x: e * 0.855 }); s.box(SURF.satin, 0x15171c, e * 0.862, 1.79, -0.36, 0.03, 0.6, 0.05, { r: 0.008 }); s.box(SURF.satin, 0x1f55c8, e * 0.86, 1.27, -0.5, 0.012, 0.16, 1.5, { r: 0.004 }); s.box(SURF.chrome, 0xaab2be, e * 0.875, 1.4, 0.18, 0.03, 0.03, 0.16, { r: 0.01 }); s.limb(SURF.metal, 0x2a2e36, [e * 0.85, 1.9, -1.0], [e * 1.12, 1.95, -1.15], [[0, 0.014, 0.014], [1, 0.014, 0.014]], { seg: 6, smooth: 1 }); s.box(SURF.satin, 0x15171c, e * 1.14, 1.9, -1.15, 0.05, 0.26, 0.15, { r: 0.02 }); }
    s.box(SURF.satin, 0x23272f, 0, 2.27, -0.3, 1.5, 0.08, 1.3, { r: 0.03 }); for (let i = 0; i < 4; i++) { s.box(SURF.satin, 0x15171c, -0.54 + i * 0.36, 2.33, -0.95, 0.24, 0.13, 0.1, { r: 0.03 }); s.box(SURF.glow, hdr('#a8d4ff', i % 3 ? 2.6 : 1.4), -0.54 + i * 0.36, 2.33, -1.004, 0.19, 0.08, 0.012, { r: 0.004 }); }
    // Engine deck, exhaust, blade on two arms
    s.box(SURF.armour, 0xbcc4d0, 0, 1.32, 1.2, 1.6, 0.52, 1.55, { r: 0.08 }); for (let i = 0; i < 6; i++) s.box(SURF.rubber, 0x0c0e12, 0, 1.585, 0.72 + i * 0.17, 1.2, 0.02, 0.07, { r: 0.006 }); s.rod(SURF.metal, 0x5a5148, 0.62, 1.85, 0.6, 0.055, 0.7, { seg: 12 });
    s.add(profile([[-2.42, 0.05], [-2.3, 0.02], [-2.2, 0.5], [-2.28, 1.0], [-2.44, 1.02], [-2.34, 0.5]], 2.7, { bevel: 0.015, round: 0.04 }), SURF.satin, 0xd39a22); for (const e of [-1, 1]) s.limb(SURF.metal, 0x59606d, [e * 0.5, 0.5, -1.3], [e * 0.5, 0.45, -2.25], [[0, 0.06, 0.07], [1, 0.06, 0.07]], { seg: 8, smooth: 1 });
    snowCap(s, 0, 1.58, 1.35, 1.4, 1.1, 0.14, 3); snowCap(s, 0, 2.3, -0.1, 1.3, 0.8, 0.1, 5);
  });
}

/** Stacked firewood with a snow lid. */
export function woodPile(s: Sculpt, x: number, z: number, w: number, h: number, d: number, seed: number) {
  const r = seeded(seed + 9), turned = d > w, L = turned ? d : w, D = turned ? w : d, q = 0.125, rows = Math.floor((h - 0.1) / (q * 1.76)), cols = Math.floor(L / (q * 2));
  stand(s, x, z, turned ? Math.PI / 2 : 0, () => {
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const lx = (i - (cols - 1) / 2) * q * 2 + (j % 2 ? q * 0.5 : -q * 0.5), y = q + j * q * 1.76, k = q * (0.86 + r() * 0.13), long = D - 0.04 - r() * 0.1;
      s.rod(SURF.wood, new THREE.Color(0x4a3426).multiplyScalar(0.7 + r() * 0.6), lx, y, 0, k, long, { axis: 'z', seg: 9 });
      for (const e of [-1, 1]) s.rod(SURF.wood, new THREE.Color(0xb08a5a).multiplyScalar(0.7 + r() * 0.5), lx, y, e * long * 0.5, k * 0.86, 0.012, { axis: 'z', seg: 9 });
    }
    for (const e of [-1, 1]) s.box(SURF.wood, 0x3a281d, e * (L / 2 + 0.02), h / 2, 0, 0.08, h, 0.1, { r: 0.012 });
    snowCap(s, 0, h - 0.12, 0, L + 0.06, D + 0.04, 0.2, seed);
  });
}

/** Steel fuel drums, standing. */
export function drums(s: Sculpt, x: number, z: number, list: [number, number, RGB][]) {
  stand(s, x, z, 0, () => list.forEach(([lx, lz, c], i) => {
    s.rod(SURF.satin, c, lx, 0.44, lz, 0.29, 0.88, { seg: 20 }); for (const y of [0.02, 0.3, 0.58, 0.87]) s.rod(SURF.satin, new THREE.Color(c).multiplyScalar(0.75), lx, y, lz, 0.303, 0.03, { seg: 20 });
    s.rod(SNOW, WHITE, lx, 0.93, lz, 0.27, 0.1, { top: 0.2, seg: 16 }); s.box(SURF.satin, 0xd9dde4, lx, 0.46, lz + 0.285, 0.2, 0.14, 0.02, { r: 0.004 }); s.box(SURF.satin, 0xc2372e, lx, 0.44, lz + 0.297, 0.12, 0.05, 0.006, { r: 0.002, rz: i }); drift(s, lx + 0.2, lz + 0.2, 0.36, 0.3, 0.16);
  }));
}

/** Rowing boat left upside down when the lake froze. 1.5 wide, 0.95 high, 4 long. */
export function boat(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry, () => {
    const ribs: V3[][] = []; for (let i = 0; i <= 12; i++) { const t = i / 12, k = Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, t * 0.9 + 0.08))) ** 0.6; ribs.push(Array.from({ length: 9 }, (_, j) => { const a = (j / 8) * Math.PI; return [Math.cos(a) * 0.74 * k, Math.sin(a) ** 0.75 * 0.9 * (0.72 + 0.28 * k), (t - 0.5) * 4] as V3; })); }
    s.add(outward(grid(ribs), [0, 0, 0]), SURF.wood, 0x2f5a5c, {}, 30);
    for (let j = 1; j < 8; j += 1) { const a = (j / 8) * Math.PI; s.limb(SURF.wood, j % 2 ? 0x254749 : 0x3a6c6e, [Math.cos(a) * 0.745, Math.sin(a) ** 0.75 * 0.91, -1.5], [Math.cos(a) * 0.745, Math.sin(a) ** 0.75 * 0.91, 1.5], [[0, 0.012, 0.012], [1, 0.012, 0.012]], { seg: 5, smooth: 1 }); }
    s.box(SURF.wood, 0x6b4a34, 0, 0.93, 0, 0.07, 0.07, 3.7, { r: 0.02 });
    s.add(tube([[-1.7, 0.02, 0.02], [-1.3, 0.34, 0.1], [0, 0.5, 0.13], [1.2, 0.36, 0.1], [1.65, 0.02, 0.02]] as Ring[], { seg: 14, folds: 0.03 }), SNOW, WHITE, { rx: Math.PI / 2, y: 0.9 }, 80); for (const e of [-1, 1]) drift(s, e * 0.7, 0, 0.45, 1.9, 0.3);
  });
}

/** Wooden pole with an enamel lamp shade on an arm. The bulb itself is drawn elsewhere, because it is switched. */
export function lampPole(s: Sculpt, x: number, z: number, arm: number, h = 4.4) {
  s.rod(SURF.wood, 0x3d2c22, x, h / 2, z, 0.1, h, { top: 0.075, seg: 9 }); s.box(SURF.wood, 0x35261d, x, h - 0.35, z, 1.1, 0.09, 0.09, { r: 0.02 }); for (const e of [-0.48, 0.48]) { s.rod(SURF.glass, 0x3c6b66, x + e, h - 0.24, z, 0.045, 0.13, { top: 0.03, seg: 10 }); }
  const ax = x + Math.cos(arm) * 0.62, az = z + Math.sin(arm) * 0.62; s.limb(SURF.metal, 0x3a404a, [x, h - 0.95, z], [ax, h - 0.72, az], [[0, 0.02, 0.02], [0.5, 0.02, 0.02], [1, 0.02, 0.02]], { seg: 7, smooth: 1 });
  s.rod(SURF.paint, 0x2f5548, ax, h - 0.82, az, 0.27, 0.16, { top: 0.06, seg: 18 }); s.rod(SURF.satin, 0xd9dde0, ax, h - 0.905, az, 0.25, 0.01, { seg: 18 }); s.rod(SNOW, WHITE, ax, h - 0.71, az, 0.17, 0.08, { top: 0.07, seg: 12 }); s.rod(SNOW, WHITE, x, h + 0.03, z, 0.1, 0.09, { top: 0.04, seg: 9 });
  drift(s, x + 0.15, z + 0.1, 0.55, 0.45, 0.22); s.bake({ ground: true });
  return { x: ax, y: h - 0.94, z: az };
}

/** Marker stake for the edge of the path, with a reflecting band. */
export function stake(s: Sculpt, x: number, z: number, lean = 0) {
  s.box(SURF.satin, 0xb8322c, x, 0.72, z, 0.06, 1.5, 0.06, { r: 0.012, rz: lean }); s.box(SURF.glow, hdr('#cfe6ff', 0.75), x - lean * 0.45, 1.2, z, 0.066, 0.12, 0.066, { r: 0.006, rz: lean }); s.box(SNOW, WHITE, x - lean * 0.75, 1.49, z, 0.09, 0.05, 0.09, { r: 0.02 });
}

/** Snow-laden pine, about 6.5 m. */
export function pine(s: Sculpt, seed: number) {
  const r = seeded(seed); s.rod(SURF.wood, 0x231a17, 0, 1, 0, 0.17, 2.4, { top: 0.12, seg: 7 });
  for (let i = 0; i < 6; i++) {
    const R = 1.75 - i * 0.27, y = 1.1 + i * 0.86, n = 13, ring = (k: number, up: number): V3[] => Array.from({ length: n }, (_, j) => { const a = (j / n) * 6.2832 + i * 0.5, q = R * k * (j % 2 ? 1 : 0.66) * (0.88 + r() * 0.2); return [Math.cos(a) * q, y + up - (j % 2 ? 0.22 : 0) * k, Math.sin(a) * q]; });
    const top: V3[] = Array.from({ length: n }, () => [0, y + 1.35, 0]);
    s.add(outward(grid([ring(1, 0), ring(0.5, 0.62), top], { ring: true }), [0, y + 0.3, 0]), SURF.cloth, new THREE.Color(0x1a3a36).multiplyScalar(0.8 + r() * 0.4), {}, 20);
    s.add(outward(grid([ring(0.86, 0.12), ring(0.5, 0.7), top.map(([a, b, c]) => [a, b + 0.09, c] as V3)], { ring: true }), [0, y + 0.3, 0]), SNOW, WHITE, {}, 35);
  }
}

/** Dish aerial on a frame, about `r` metres in radius, tipped back and turned. */
export function dish(s: Sculpt, x: number, y: number, z: number, r: number, ry: number, tip: number) {
  const old = s.base, bowl = (k: number): THREE.BufferGeometry => new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => new THREE.Vector2((i / 8) * r, (i / 8) ** 2 * r * 0.34 + k)), 28);
  s.base = place({ x, y, z, ry }); for (const e of [-1, 1]) s.limb(SURF.metal, 0x58606d, [e * r * 0.4, 0, r * 0.35], [0, r * 0.78, 0], [[0, 0.06, 0.06], [1, 0.05, 0.05]], { seg: 7, smooth: 1 }); s.limb(SURF.metal, 0x58606d, [0, 0, -r * 0.5], [0, r * 0.78, 0], [[0, 0.06, 0.06], [1, 0.05, 0.05]], { seg: 7, smooth: 1 }); s.box(SURF.satin, 0x353b46, 0, 0.06, 0, r * 1.1, 0.12, r * 1.1);
  s.base = s.base.clone().multiply(place({ y: r * 0.86, rx: -Math.PI / 2 + tip })); const inside = bowl(0.03), back = bowl(0); back.index && back.setIndex([...back.index.array].reverse()); back.computeVertexNormals();
  s.add(back, SURF.satin, 0x8791a2); s.add(inside, SURF.satin, 0xb9c3d2); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; s.limb(SURF.metal, 0x6b7482, [0, -0.06, 0], [Math.cos(a) * r * 0.9, r * 0.24, Math.sin(a) * r * 0.9], [[0, 0.03, 0.03], [1, 0.02, 0.02]], { seg: 5, smooth: 1 }); }
  s.add(new THREE.TorusGeometry(r, 0.045, 6, 36).rotateX(Math.PI / 2), SURF.metal, 0xaab2be, { y: r * 0.345 }); for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283; s.limb(SURF.metal, 0x4c5460, [Math.cos(a) * r * 0.82, r * 0.24, Math.sin(a) * r * 0.82], [0, r * 0.95, 0], [[0, 0.022, 0.022], [1, 0.022, 0.022]], { seg: 5, smooth: 1 }); } s.rod(SURF.satin, 0xd3d9e3, 0, r * 0.95, 0, 0.13, 0.3, { seg: 12 });
  s.base = old; s.bake();
}

/** The mast: a square lattice that narrows on the way up. */
export function mast(s: Sculpt, x: number, z: number, h: number, base = 1.7) {
  const w = (y: number) => base * (1 - (y / h) * 0.82), bays = Math.round(h / 2.6), thin = (a: V3, b: V3, r: number, c: RGB) => s.limb(SURF.satin, c, a, b, [[0, r, r], [1, r, r]], { seg: 5, smooth: 1 }), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < bays; i++) {
    const y0 = (i / bays) * h, y1 = ((i + 1) / bays) * h, a = w(y0), b = w(y1), c = Math.floor(i / 2) % 2 ? 0xb8322c : 0xc7cfda;
    C.forEach(([p, q], j) => { const [u, v] = C[(j + 1) % 4]; thin([x + p * a, y0, z + q * a], [x + p * b, y1, z + q * b], 0.06, c); thin([x + p * a, y0, z + q * a], [x + u * b, y1, z + v * b], 0.028, c); thin([x + p * b, y1, z + q * b], [x + u * b, y1, z + v * b], 0.03, c); });
  }
  s.rod(SURF.metal, 0xc7cfda, x, h + 2, z, 0.05, 4, { top: 0.02, seg: 6 }); for (const y of [h * 0.55, h * 0.72, h * 0.86]) for (const e of [-1, 1]) { s.rod(SURF.satin, 0xd3d9e3, x + e * (w(y) + 0.35), y, z, 0.42, 0.24, { axis: 'x', seg: 18 }); s.rod(SURF.metal, 0x59616e, x + e * (w(y) + 0.1), y, z, 0.06, 0.5, { axis: 'x', seg: 6 }); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.78; for (const y of [h * 0.5, h * 0.95]) s.limb(SURF.metal, 0x49505c, [x, y, z], [x + Math.cos(a) * 17, 0, z + Math.sin(a) * 17], [[0, 0.014, 0.014], [1, 0.014, 0.014]], { seg: 4, smooth: 1 }); }
}

/** A gap in a wall: from, to (metres along it), bottom and top. */
export type Gap = [from: number, to: number, y0: number, y1: number];
/** The solid parts of a wall with gaps in it, as rectangles: from, to, bottom, top. */
export function wallParts(len: number, h: number, gaps: Gap[]): [number, number, number, number][] {
  const out: [number, number, number, number][] = []; let at = 0;
  for (const [a, b, y0, y1] of [...gaps].sort((p, q) => p[0] - q[0])) { if (a > at) out.push([at, a, 0, h]); if (y0 > 0) out.push([a, b, 0, y0]); if (y1 < h) out.push([a, b, y1, h]); at = b; }
  if (at < len) out.push([at, len, 0, h]);
  return out;
}

/** Log wall along x (or z), seen from both sides, with frames round its gaps. Starts at `x`, `z`. Shutters go on the `out` side, in the wall's own direction. */
export function logWall(s: Sculpt, x: number, z: number, alongZ: boolean, len: number, h: number, gaps: Gap[], seed: number, out: 1 | -1) {
  const r = seeded(seed + 60), q = 0.145, n = Math.round(h / (q * 1.86)), old = s.base, parts = wallParts(len, h, gaps);
  s.base = place({ x, z, ry: alongZ ? -Math.PI / 2 : 0 });
  for (let i = 0; i < n; i++) {
    const y = q + i * q * 1.86, c = new THREE.Color(0x5b3f2c).multiplyScalar(0.72 + r() * 0.42);
    for (const [a, b] of parts.filter(([, , y0, y1]) => y > y0 && y < y1)) { const out0 = a === 0 ? 0.26 + r() * 0.08 : 0, out1 = b === len ? 0.26 + r() * 0.08 : 0; s.rod(SURF.wood, c, (a + b) / 2 + (out1 - out0) / 2, y, 0, q, b - a + out0 + out1, { axis: 'x', seg: 10 }); }
    for (const [a, b] of parts.filter(([, , y0, y1]) => y > y0 && y < y1)) s.box(SURF.wood, 0x9a8a72, (a + b) / 2, y + q * 0.93, 0, b - a, 0.05, 0.16, { r: 0.01 });
  }
  for (const [a, b, y0, y1] of gaps) {
    const c = 0x2f4d46; for (const e of [a, b]) s.box(SURF.satin, c, e, (y0 + y1) / 2, 0, 0.12, y1 - y0 + 0.12, 0.42, { r: 0.02 }); s.box(SURF.satin, c, (a + b) / 2, y1 + 0.03, 0, b - a + 0.3, 0.13, 0.44, { r: 0.02 });
    if (y0 > 0) { s.box(SURF.satin, c, (a + b) / 2, y0, 0, b - a + 0.3, 0.09, 0.5, { r: 0.02 }); for (const e of [-1, 1]) { const px = e < 0 ? a - (b - a) * 0.27 : b + (b - a) * 0.27; for (let k = 0; k < 4; k++) s.box(SURF.wood, new THREE.Color(0x3c6157).multiplyScalar(0.85 + r() * 0.3), px + (k - 1.5) * (b - a) * 0.118, (y0 + y1) / 2, out * 0.19, (b - a) * 0.11, y1 - y0, 0.03, { r: 0.006 }); s.box(SURF.wood, 0x2c4a42, px, (y0 + y1) / 2 + 0.25, out * 0.215, (b - a) * 0.47, 0.07, 0.03, { r: 0.006 }); } s.box(SNOW, WHITE, (a + b) / 2, y0 + 0.07, out * 0.12, b - a, 0.06, 0.22, { r: 0.025 }); }
  }
  s.base = old; s.bake();
}

/** Icicles along an edge. */
export function icicles(s: Sculpt, x0: number, x1: number, y: number, z: number, seed: number, alongZ = false) {
  const r = seeded(seed + 5), a = Math.min(x0, x1), b = Math.max(x0, x1);
  for (let t = a; t < b; t += 0.1 + r() * 0.3) { const l = 0.12 + r() ** 2 * 0.55; s.add(new THREE.ConeGeometry(0.022 + l * 0.03, l, 6).rotateX(Math.PI), [0.08, 0.1, 0, 2.6], 0x8fc3d8, alongZ ? { x: z, y: y - l / 2, z: t } : { x: t, y: y - l / 2, z }); }
}

/** Pot-bellied stove with a lit grate. Faces +z before `ry`. */
export function stove(s: Sculpt, x: number, z: number, ry: number, top: number) {
  stand(s, x, z, ry, () => {
    s.add(tube([[0.2, 0.2, 0.2], [0.28, 0.27, 0.27], [0.55, 0.32, 0.32], [0.82, 0.26, 0.26], [0.92, 0.28, 0.28], [0.96, 0.28, 0.28]] as Ring[], { seg: 20 }), SURF.satin, 0x1c1e22, {}, 50); s.rod(SURF.metal, 0x2a2d33, 0, (top + 0.95) / 2, -0.05, 0.075, top - 0.95, { seg: 12 });
    for (const a of [0.8, 2.35, 3.9, 5.5]) s.limb(SURF.metal, 0x24272d, [Math.cos(a) * 0.2, 0.25, Math.sin(a) * 0.2], [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], [[0, 0.03, 0.03], [1, 0.02, 0.02]], { seg: 6, smooth: 1 });
    s.box(SURF.metal, 0x34383f, 0, 0.55, 0.3, 0.3, 0.26, 0.05, { r: 0.02 }); for (let i = 0; i < 4; i++) s.box(SURF.glow, hdr('#ff7a2a', 2.6), 0, 0.47 + i * 0.05, 0.328, 0.2, 0.022, 0.01, { r: 0.003 }); s.rod(SURF.chrome, 0xaab2be, 0.18, 0.55, 0.34, 0.016, 0.09, { seg: 8 });
    s.add(tube([[0, 0.12, 0.12], [0.1, 0.13, 0.13], [0.18, 0.07, 0.07], [0.2, 0.03, 0.03]] as Ring[], { seg: 14 }), SURF.paint, 0x9c2a22, { y: 0.97 }, 50);
  });
}

/** Diesel generator on skids. 2.6 long, 1.35 high, 1.2 deep. The switch panel faces -x before `ry`. */
export function generator(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry, () => {
    for (const e of [-1, 1]) s.box(SURF.satin, 0x1e2229, 0, 0.08, e * 0.42, 2.6, 0.16, 0.14, { r: 0.02 });
    s.box(SURF.paint, 0x3e6a4e, 0.35, 0.58, 0, 1.5, 0.75, 0.78, { r: 0.06 }); s.box(SURF.satin, 0x2c4d39, 0.35, 1.05, 0, 1.3, 0.24, 0.56, { r: 0.05 });
    for (let i = 0; i < 4; i++) { s.rod(SURF.metal, 0x8a929f, -0.1 + i * 0.3, 1.2, 0, 0.08, 0.14, { seg: 12 }); s.limb(SURF.metal, 0x6a5a4a, [-0.1 + i * 0.3, 0.95, 0.3], [-0.1 + i * 0.3, 0.75, 0.46], [[0, 0.04, 0.04], [1, 0.04, 0.04]], { seg: 8, smooth: 1 }); }
    s.rod(SURF.metal, 0x5a4e44, 0.35, 0.74, 0.48, 0.07, 1.3, { axis: 'x', seg: 12 }); s.rod(SURF.metal, 0x5a4e44, 1.02, 1.0, 0.48, 0.055, 0.6, { seg: 10 });
    s.rod(SURF.satin, 0x4a5464, -0.72, 0.6, 0, 0.36, 0.7, { axis: 'x', seg: 22 }); for (let i = 0; i < 5; i++) s.rod(SURF.metal, 0x2a303a, -0.95 + i * 0.11, 0.6, 0, 0.375, 0.03, { axis: 'x', seg: 22 });
    s.box(SURF.satin, 0x23272f, 1.2, 0.62, 0, 0.12, 0.85, 0.9, { r: 0.02 }); for (let i = 0; i < 8; i++) s.box(SURF.metal, 0x6b717d, 1.265, 0.28 + i * 0.1, 0, 0.012, 0.04, 0.78, { r: 0.004 });
    s.box(SURF.armour, 0xb9bfae, -1.2, 0.82, 0, 0.18, 1.0, 0.7, { r: 0.03 }); for (const [y, k, c] of [[1.12, -0.18, '#ffb84a'], [1.12, 0, '#ffb84a'], [1.12, 0.18, '#ff5a3a']] as const) { s.rod(SURF.satin, 0x15171c, -1.295, y, k, 0.075, 0.02, { axis: 'x', seg: 18 }); s.box(SURF.glow, hdr(c, 1.6), -1.31, y + 0.015, k, 0.006, 0.05, 0.012, { r: 0.002, rx: 0.5 }); }
    s.box(SURF.satin, 0xd99a1c, -1.3, 0.74, 0, 0.02, 0.3, 0.4, { r: 0.006 }); s.box(SURF.satin, 0x15171c, -1.32, 0.74, 0, 0.04, 0.12, 0.08, { r: 0.01 }); s.limb(SURF.metal, 0xc9ced8, [-1.33, 0.74, 0], [-1.5, 0.92, 0], [[0, 0.018, 0.018], [1, 0.018, 0.018]], { seg: 8, smooth: 1 }); s.ball(SURF.paint, 0xc8231e, -1.51, 0.94, 0, 0.045, 0.045, 0.045, 12);
  });
}

/** Radio rack with rows of small lamps. 1 wide, 2.1 high, 0.7 deep; `len` of them side by side. Lit on both long sides. */
export function racks(s: Sculpt, x: number, z: number, turned: boolean, len: number, seed: number) {
  const r = seeded(seed + 21);
  stand(s, x, z, turned ? Math.PI / 2 : 0, () => { for (let i = 0; i < len; i++) {
    const lx = i - (len - 1) / 2; s.box(SURF.satin, 0x232832, lx, 1.05, 0, 0.97, 2.1, 0.6, { r: 0.02 });
    for (const f of [-1, 1]) for (let k = 0; k < 8; k++) {
      const y = 0.26 + k * 0.235; s.box(SURF.metal, k % 3 ? 0x4a5160 : 0x767e8d, lx, y, f * 0.31, 0.86, 0.2, 0.05, { r: 0.012 }); for (const e of [-0.36, 0.36]) s.box(SURF.metal, 0x9aa1ad, lx + e, y, f * 0.345, 0.02, 0.13, 0.03, { r: 0.006 });
      if (r() < 0.45) { s.rod(SURF.satin, 0x15171c, lx - 0.2, y, f * 0.34, 0.06, 0.03, { axis: 'z', seg: 14 }); s.rod(SURF.metal, 0xb9bfca, lx - 0.02, y, f * 0.345, 0.035, 0.04, { axis: 'z', seg: 12 }); }
      for (let m = 0; m < 5; m++) if (r() < 0.7) s.box(SURF.glow, hdr(r() < 0.7 ? '#ffb84a' : r() < 0.6 ? '#7dffc0' : '#ff5a3a', 1.7), lx + 0.08 + m * 0.05, y + (r() < 0.5 ? 0.04 : -0.03), f * 0.338, 0.018, 0.012, 0.006, { r: 0.002 });
    }
    s.box(SURF.satin, 0x15181e, lx, 2.13, 0, 0.9, 0.06, 0.5, { r: 0.02 });
  } });
}

/** Desk with a lamp, a mug and papers. 0.8 deep, 0.78 high. */
export function desk(s: Sculpt, x: number, z: number, turned: boolean, len: number, seed: number) {
  const r = seeded(seed + 33);
  stand(s, x, z, turned ? Math.PI / 2 : 0, () => {
    s.box(SURF.wood, 0x6b4a32, 0, 0.75, 0, len, 0.05, 0.8, { r: 0.012 }); for (const e of [-1, 1]) { s.box(SURF.wood, 0x4a3324, e * (len / 2 - 0.3), 0.37, 0, 0.5, 0.72, 0.7, { r: 0.012 }); for (let i = 0; i < 3; i++) for (const f of [-1, 1]) { s.box(SURF.wood, 0x5d4030, e * (len / 2 - 0.3), 0.16 + i * 0.22, f * 0.355, 0.44, 0.19, 0.02, { r: 0.008 }); s.box(SURF.metal, 0xa8926a, e * (len / 2 - 0.3), 0.16 + i * 0.22, f * 0.372, 0.12, 0.02, 0.02, { r: 0.006 }); } }
    for (let i = 0; i < 5; i++) s.box(SURF.cloth, pickPaper(r), (r() - 0.5) * (len - 0.5), 0.782 + i * 0.002, (r() - 0.5) * 0.4, 0.21, 0.004, 0.297, { r: 0.001, ry: r() * 1.4 }); s.rod(SURF.paint, 0xd9dde0, len * 0.2, 0.83, 0.2, 0.04, 0.1, { seg: 14 });
    const lx = -len / 2 + 0.4; s.rod(SURF.satin, 0x1d2027, lx, 0.79, -0.15, 0.09, 0.025, { seg: 16 }); s.limb(SURF.metal, 0x8a7a54, [lx, 0.8, -0.15], [lx + 0.08, 1.16, -0.1], [[0, 0.01, 0.01], [1, 0.01, 0.01]], { seg: 6, smooth: 1 }); s.rod(SURF.paint, 0x2f5548, lx + 0.12, 1.16, -0.06, 0.11, 0.1, { top: 0.04, seg: 16 }); s.rod(SURF.glow, hdr('#ffc27a', 2.4), lx + 0.12, 1.112, -0.06, 0.08, 0.01, { seg: 14 });
  });
}
const pickPaper = (r: () => number) => [0xe9e4d6, 0xd9dde4, 0xe3d8b8][Math.floor(r() * 3)];
