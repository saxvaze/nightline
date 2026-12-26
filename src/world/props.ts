import * as THREE from 'three';
import { hdr } from './materials';
import { pick, seeded } from './random';
import { SURF, Sculpt, grid, outward, place, tube, type Ring, type V3 } from './sculpt';

/**
 * Things to hide behind. Each one fills the solid box it is given, so bullets stop where the shape is.
 * `y` is the underside. `turned` swaps length and depth.
 */
type RGB = THREE.ColorRepresentation;

const stand = (s: Sculpt, x: number, y: number, z: number, turned: boolean, f: () => void) => {
  const old = s.base;
  s.base = place({ x, y, z, ry: turned ? Math.PI / 2 : 0 });
  f();
  s.base = old; s.bake({ ground: y < 0.01 });
};

/** Cast concrete road barrier: 2.6 long, 1.05 high, 0.7 deep at the foot. */
export function roadBarrier(s: Sculpt, x: number, z: number, turned: boolean, seed: number) {
  const r = seeded(seed), half: [number, number][] = [[0.35, 0], [0.35, 0.27], [0.27, 0.45], [0.215, 0.98], [0.18, 1.05]];
  const side = (y: number) => { for (let i = 1; i < half.length; i++) if (y <= half[i][1]) { const [a, b] = [half[i - 1], half[i]]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); } return 0.18; };
  stand(s, x, 0, z, turned, () => {
    const tint = new THREE.Color(0x9a9ca3).multiplyScalar(0.85 + r() * 0.25);
    const rows: V3[][] = [-1.3, -1.255, 1.255, 1.3].map((lx, i) => { const k = i % 3 ? 0 : 0.045; return [...half.map(([d, h]) => [lx, Math.max(0, h - (h > 0.9 ? k : 0)), d - k] as V3), ...[...half].reverse().map(([d, h]) => [lx, Math.max(0, h - (h > 0.9 ? k : 0)), -(d - k)] as V3)]; });
    s.add(outward(grid(rows, { ring: true, caps: true }), [0, 0.5, 0]), SURF.concrete, tint, {}, 20);
    for (const f of [-1, 1]) {
      const on = (lx: number, y: number, w: number, h: number, c: RGB, surf: (typeof SURF)[keyof typeof SURF] = SURF.satin, lean = 0) => {
        const q = (dx: number, dy: number): V3 => [lx + dx + (dy / h) * lean, y + dy, f * (side(y + dy) + 0.004)];
        s.add(outward(grid([[q(-w / 2, 0), q(-w / 2, h)], [q(w / 2, 0), q(w / 2, h)]]), [0, 0.4, 0]), surf, c);
      };
      for (let i = 0; i < 8; i++) on(-1.09 + i * 0.31, 0.6, 0.155, 0.27, i % 2 ? 0x17181b : 0xd99a1c, SURF.satin, 0.16); // Hazard stripes
      on(0, 0.9, 2.5, 0.028, hdr('#ffb020', 1.5), SURF.glow);
      for (const lx of [-0.62, 0.62]) { s.box(SURF.rubber, 0x0b0c0e, lx, 0.06, f * 0.345, 0.34, 0.12, 0.02, { r: 0.004 }); }
      for (const lx of [-1.12, 1.12]) { s.rod(SURF.satin, 0x25272c, lx, 0.36, f * 0.31, 0.055, 0.03, { axis: 'z', seg: 14 }); s.rod(SURF.glow, hdr('#ff7a1a', 1.7), lx, 0.36, f * 0.325, 0.04, 0.02, { axis: 'z', seg: 12 }); }
      for (let i = 0; i < 3; i++) on(-1 + r() * 2, 0.3 + r() * 0.5, 0.05 + r() * 0.12, 0.03 + r() * 0.05, 0x5d5f66, SURF.concrete, 0.03); // Chips and patches
    }
    for (const lx of [-0.75, 0.75]) { const g = new THREE.TorusGeometry(0.055, 0.013, 6, 12, Math.PI); s.add(g, SURF.metal, 0x5a4636, { x: lx, y: 1.045 }); }
    for (const e of [-1, 1]) s.box(SURF.metal, 0x44474f, e * 1.3, 0.62, 0, 0.03, 0.3, 0.12, { r: 0.005 });
  });
}

/** Orison's folding shield: clean white panels on a steel frame. 2.6 long, 1.05 high, 0.34 deep. */
export function shieldBarrier(s: Sculpt, x: number, z: number, turned: boolean) {
  stand(s, x, 0, z, turned, () => {
    s.box(SURF.satin, 0x23272f, 0, 0.56, 0, 2.52, 0.86, 0.2, { r: 0.03 });
    for (const e of [-1, 0, 1]) {
      s.box(SURF.metal, 0x565c68, e * 1.24, 0.54, 0, 0.1, 1.0, 0.28, { r: 0.025 });
      s.box(SURF.satin, 0x16181d, e * 1.24, 0.045, 0, 0.17, 0.09, 0.66, { r: 0.03 });
      for (const f of [-1, 1]) { s.box(SURF.metal, 0x565c68, e * 1.24, 0.22, f * 0.2, 0.05, 0.4, 0.05, { rx: f * -0.62, r: 0.01 }); s.box(SURF.rubber, 0x08090b, e * 1.24, 0.02, f * 0.3, 0.2, 0.04, 0.1); }
    }
    for (const e of [-1, 1]) for (const f of [-1, 1]) {
      s.box(SURF.armour, 0xd3d8e1, e * 0.62, 0.72, f * 0.115, 1.08, 0.46, 0.07, { r: 0.025 });
      s.box(SURF.armour, 0xaeb6c4, e * 0.62, 0.3, f * 0.115, 1.08, 0.26, 0.07, { r: 0.025 });
      s.box(SURF.rubber, 0x0c0e12, e * 0.62, 0.3, f * 0.15, 0.62, 0.12, 0.01); for (let i = 0; i < 5; i++) s.box(SURF.satin, 0x555c69, e * 0.62, 0.255 + i * 0.022, f * 0.153, 0.6, 0.006, 0.014, { r: 0.002, rx: f * 0.5 });
      s.box(SURF.satin, 0x1f55c8, e * 0.62 - 0.36, 0.72, f * 0.152, 0.1, 0.44, 0.008, { r: 0.002 });
      s.box(SURF.glow, hdr('#4aa8ff', 2.4), e * 0.62, 0.465, f * 0.145, 1.06, 0.022, 0.02, { r: 0.004 });
      for (const [dx, dy] of [[-0.49, 0.2], [0.49, 0.2], [-0.49, -0.18], [0.49, -0.18]]) s.rod(SURF.metal, 0x7a818e, e * 0.62 + dx, 0.72 + dy, f * 0.152, 0.014, 0.012, { axis: 'z', seg: 8 });
      s.box(SURF.satin, 0x16181d, e * 0.62 + 0.2, 0.8, f * 0.16, 0.26, 0.03, 0.03, { r: 0.01 });
    }
    s.box(SURF.metal, 0x3a3f4a, 0, 1.02, 0, 2.56, 0.06, 0.3, { r: 0.02 });
    s.box(SURF.glow, hdr('#ff3a4a', 1.8), 0, 1.045, 0, 0.5, 0.014, 0.08, { r: 0.004 });
  });
}

const LONG = (w: number, d: number) => d > w;

/** Steel cargo case, wooden crate or corrugated container, picked by `type`. Fits its box exactly. */
export function crate(s: Sculpt, type: 'case' | 'wood' | 'container', x: number, y: number, z: number, w: number, h: number, d: number, color: RGB, seed = Math.round(x * 131 + z * 17)) {
  const r = seeded(seed), turned = LONG(w, d), L = Math.max(w, d), D = Math.min(w, d);
  stand(s, x, y, z, turned, () => {
    const base = new THREE.Color(color), shade = (k: number) => base.clone().multiplyScalar(k);
    // Runs once per side, with the side's own width; +z is outward.
    const faces = (f: (len: number, ends: boolean, k: number) => void) => {
      const keep = s.base!;
      [[0, D / 2, L, 0], [Math.PI, D / 2, L, 0], [Math.PI / 2, L / 2, D, 1], [-Math.PI / 2, L / 2, D, 1]].forEach(([ry, off, len, e], k) => {
        s.base = keep.clone().multiply(place({ ry })).multiply(place({ z: off })); f(len, !!e, k);
      });
      s.base = keep;
    };
    if (type === 'wood') {
      s.box(SURF.wood, 0x1c120b, 0, h / 2, 0, L - 0.1, h - 0.06, D - 0.1);
      faces((len) => {
        const n = Math.max(3, Math.round(h / 0.17)), ph = (h - 0.04) / n;
        for (let i = 0; i < n; i++) s.box(SURF.wood, shade(0.75 + r() * 0.5), (r() - 0.5) * 0.008, 0.02 + ph * (i + 0.5), -0.05, len - 0.06, ph - 0.012, 0.03, { r: 0.006, rz: (r() - 0.5) * 0.006 });
        for (const e of [-1, 1]) s.box(SURF.wood, shade(0.62), e * (len / 2 - 0.055), h / 2, -0.018, 0.11, h, 0.036, { r: 0.008 });
        for (const e of [0.055, h - 0.055]) s.box(SURF.wood, shade(0.68), 0, e, -0.02, len - 0.2, 0.11, 0.036, { r: 0.008 });
        const diag = Math.hypot(len - 0.22, h - 0.22); s.box(SURF.wood, shade(0.7), 0, h / 2, -0.024, diag, 0.09, 0.028, { r: 0.006, rz: Math.atan2(h - 0.22, len - 0.22) });
        for (const e of [-1, 1]) for (const q of [0.055, h - 0.055]) for (const k of [-0.022, 0.022]) s.rod(SURF.metal, 0x4c4a48, e * (len / 2 - 0.055) + k, q, 0.002, 0.007, 0.006, { axis: 'z', seg: 6 });
      });
      const n = Math.max(3, Math.round(D / 0.18)); for (let i = 0; i < n; i++) s.box(SURF.wood, shade(0.8 + r() * 0.45), 0, h - 0.016, -D / 2 + (D / n) * (i + 0.5), L - 0.02, 0.032, D / n - 0.012, { r: 0.006 });
      return;
    }
    if (type === 'container') {
      s.box(SURF.satin, shade(0.55), 0, h / 2, 0, L - 0.12, h - 0.1, D - 0.12);
      faces((len, ends, k) => {
        if (ends && k === 2) { // Doors
          for (const e of [-1, 1]) {
            s.box(SURF.satin, base, e * len * 0.235, h / 2, -0.035, len * 0.44, h - 0.24, 0.04, { r: 0.01 });
            for (const q of [0.12, 0.33]) { s.rod(SURF.metal, 0x9aa0ab, e * len * q, h / 2, 0.0, 0.016, h - 0.2, { seg: 8 }); for (const v of [0.12, 0.5, 0.88]) s.box(SURF.metal, 0x6b717d, e * len * q, h * v, -0.004, 0.07, 0.05, 0.03, { r: 0.008 }); }
            s.box(SURF.metal, 0x9aa0ab, e * len * 0.18, h * 0.46, 0.006, 0.24, 0.028, 0.02, { r: 0.006 });
          }
        } else { const n = Math.round(len / 0.19); for (let i = 0; i < n; i++) s.box(SURF.satin, shade(0.92 + (i % 2) * 0.12), -len / 2 + (len / n) * (i + 0.5), h / 2, -0.04, (len / n) * 0.58, h - 0.22, 0.055, { r: 0.022 }); }
        for (const v of [0.055, h - 0.055]) s.box(SURF.satin, shade(0.7), 0, v, -0.03, len - 0.1, 0.11, 0.06, { r: 0.012 });
        if (!ends) { s.box(SURF.satin, 0xe6e8ec, -len * 0.28, h * 0.74, -0.005, 0.5, 0.2, 0.012, { r: 0.003 }); for (let i = 0; i < 6; i++) s.box(SURF.satin, 0x1b1d22, -len * 0.28 - 0.18 + i * 0.072, h * 0.74, 0.003, 0.02 + (i % 3) * 0.012, 0.12, 0.006, { r: 0.001 }); }
      });
      for (const a of [-1, 1]) for (const c of [-1, 1]) { s.box(SURF.satin, shade(0.65), a * (L / 2 - 0.06), h / 2, c * (D / 2 - 0.06), 0.12, h, 0.12, { r: 0.012 }); for (const v of [0.07, h - 0.07]) { s.box(SURF.metal, 0x3a3e47, a * (L / 2 - 0.075), v, c * (D / 2 - 0.075), 0.16, 0.14, 0.16, { r: 0.015 }); s.rod(SURF.rubber, 0x050506, a * (L / 2 - 0.075), v, c * (D / 2 + 0.003), 0.03, 0.006, { axis: 'z', seg: 10 }); } }
      return;
    }
    // Steel case
    const lid = h > 0.8 ? h * 0.76 : h * 0.66;
    s.box(SURF.armour, base, 0, lid / 2 + 0.02, 0, L - 0.07, lid - 0.06, D - 0.07, { r: 0.05 }); s.box(SURF.armour, shade(1.15), 0, (h + lid) / 2, 0, L - 0.05, h - lid - 0.015, D - 0.05, { r: 0.05 });
    s.box(SURF.rubber, 0x08090b, 0, lid, 0, L - 0.09, 0.04, D - 0.09);
    faces((len, ends, k) => {
      const n = Math.max(2, Math.round(len / 0.5));
      for (let i = 0; i <= n; i++) { const lx = (i / n - 0.5) * (len - 0.2); s.box(SURF.satin, shade(0.7), lx, lid / 2, -0.018, 0.07, lid - 0.09, 0.036, { r: 0.012 }); }
      for (let i = 0; i < n; i++) s.box(SURF.satin, shade(0.86), ((i + 0.5) / n - 0.5) * (len - 0.2), lid / 2, -0.03, (len - 0.2) / n - 0.13, lid - 0.24, 0.02, { r: 0.01 });
      for (const e of ends ? [0] : [-0.28, 0.28]) { s.box(SURF.metal, 0x8d94a1, e * len, lid + 0.005, -0.004, 0.11, 0.15, 0.035, { r: 0.012 }); s.box(SURF.metal, 0x3c414b, e * len, lid - 0.02, 0.016, 0.06, 0.07, 0.016, { r: 0.006 }); }
      if (ends) { s.box(SURF.rubber, 0x101216, 0, lid * 0.62, 0.0, 0.3, 0.035, 0.05, { r: 0.015 }); for (const e of [-1, 1]) s.box(SURF.metal, 0x5a606c, e * 0.15, lid * 0.62, -0.01, 0.04, 0.07, 0.05, { r: 0.01 }); }
      else if (k === 0 || k === 1) {
        const lx = -len * 0.5 + 0.2 + len * 0.18; s.box(SURF.satin, 0xe4e6ea, lx, lid * 0.62, -0.013, 0.24, 0.13, 0.012, { r: 0.002 }); for (let i = 0; i < 4; i++) s.box(SURF.satin, 0x17191d, lx - 0.075 + i * 0.05, lid * 0.62 + 0.012, -0.004, 0.02, 0.07, 0.006, { r: 0.001 });
        s.box(SURF.satin, 0xd99a1c, lx, lid * 0.62 - 0.05, -0.004, 0.2, 0.014, 0.006, { r: 0.001 });
        s.box(SURF.glow, hdr(pick(r, ['#4dffb0', '#4aa8ff', '#ffb020']), 2.4), len * 0.5 - 0.17, lid + 0.075, -0.014, 0.05, 0.014, 0.012, { r: 0.002 });
      }
    });
    for (const a of [-1, 1]) for (const c of [-1, 1]) for (const v of [0.05, h - 0.05]) s.box(SURF.metal, 0x474c57, a * (L / 2 - 0.055), v, c * (D / 2 - 0.055), 0.12, 0.1, 0.12, { r: 0.02 });
    s.box(SURF.satin, shade(0.8), 0, h - 0.006, 0, L * 0.62, 0.02, D * 0.56, { r: 0.008 });
  });
}

/** Drinks machine, 1.05 wide, 0.78 deep, standing on the pavement. Faces +z before `ry`. */
export function vendingMachine(s: Sculpt, x: number, z: number, ry: number, glow: string, seed: number) {
  const r = seeded(seed), old = s.base, red = glow === '#ff4a5a', body = red ? 0x9c1422 : 0x6f7f92;
  s.base = place({ x, y: 0.16, z, ry });
  s.box(SURF.armour, body, 0, 0.98, -0.03, 1.04, 1.86, 0.7, { r: 0.045 }); s.box(SURF.satin, 0x15171b, 0, 0.03, -0.03, 0.96, 0.08, 0.64);
  s.box(SURF.rubber, 0x0a0b0d, -0.02, 1.3, 0.3, 0.94, 0.98, 0.06, { r: 0.02 });
  s.box(SURF.glow, hdr('#dfeeff', 0.5), -0.02, 1.3, 0.325, 0.88, 0.92, 0.02);
  for (let row = 0; row < 3; row++) {
    const y = 0.95 + row * 0.3; s.box(SURF.chrome, 0xaab2be, -0.02, y - 0.015, 0.35, 0.88, 0.018, 0.07);
    for (let i = 0; i < 7; i++) {
      const c = pick(r, [0xc8201f, 0x178a52, 0x1f4fc0, 0xe6a50f, 0x15171b, 0xdadde2, 0xd8601c]), lx = -0.41 + i * 0.13, tall = r() < 0.4 ? 0.2 : 0.15;
      s.rod(SURF.paint, c, lx, y + tall / 2, 0.36, 0.036, tall, { seg: 10 }); s.rod(SURF.chrome, 0xc9ced6, lx, y + tall + 0.006, 0.36, 0.027, 0.014, { seg: 10 }); s.box(SURF.satin, 0xf2f3f5, lx, y + tall * 0.5, 0.394, 0.03, 0.04, 0.006, { r: 0.001 });
      s.box(SURF.glow, hdr(r() < 0.15 ? '#ff3a3a' : '#7dffc0', 1.4), lx, y - 0.045, 0.375, 0.05, 0.016, 0.012, { r: 0.002 });
    }
  }
  s.box(SURF.glow, hdr(glow, 1.7), 0, 1.85, 0.325, 0.94, 0.09, 0.02, { r: 0.006 });
  s.box(SURF.satin, 0x23262d, 0.32, 0.66, 0.325, 0.24, 0.2, 0.03, { r: 0.012 }); s.box(SURF.glow, hdr('#ffb84a', 1.6), 0.32, 0.71, 0.345, 0.14, 0.035, 0.006); s.rod(SURF.chrome, 0xaab2be, 0.32, 0.63, 0.345, 0.02, 0.02, { axis: 'z', seg: 12 });
  s.box(SURF.rubber, 0x060708, -0.12, 0.34, 0.31, 0.56, 0.2, 0.05, { r: 0.02 }); s.box(SURF.satin, 0x30343d, -0.12, 0.37, 0.335, 0.5, 0.13, 0.014, { rx: -0.2, r: 0.004 });
  for (let i = 0; i < 4; i++) s.box(SURF.rubber, 0x101114, 0.32, 0.22 + i * 0.03, 0.323, 0.22, 0.01, 0.008);
  s.base = old; s.bake();
}

/** Post that projects one end of a light barrier. */
export function emitter(s: Sculpt, x: number, z: number, h: number, glow = '#ff3355') {
  s.box(SURF.satin, 0x15171c, x, 0.07, z, 0.62, 0.14, 0.62, { r: 0.03 }); s.box(SURF.armour, 0xc4cad4, x, 0.62, z, 0.4, 0.98, 0.4, { r: 0.07 });
  s.box(SURF.satin, 0x1d2027, x, h / 2 + 0.4, z, 0.22, h - 0.6, 0.22, { r: 0.04 }); s.box(SURF.armour, 0xc4cad4, x, h + 0.02, z, 0.34, 0.26, 0.34, { r: 0.06 });
  for (const f of [-1, 1]) {
    s.box(SURF.glow, hdr(glow, 2.4), x, h / 2 + 0.5, z + f * 0.112, 0.045, h - 1.2, 0.01, { r: 0.002 }); s.box(SURF.glow, hdr(glow, 2.4), x + f * 0.112, h / 2 + 0.5, z, 0.01, h - 1.2, 0.045, { r: 0.002 });
    s.box(SURF.satin, 0x1f55c8, x, 0.86, z + f * 0.202, 0.3, 0.07, 0.01, { r: 0.002 }); for (let i = 0; i < 4; i++) s.box(SURF.rubber, 0x0a0b0d, x, 0.34 + i * 0.07, z + f * 0.2, 0.24, 0.025, 0.012, { r: 0.002 });
  }
  s.rod(SURF.glow, hdr('#ffb020', 2.6), x, h + 0.2, z, 0.06, 0.1, { seg: 10 }); s.bake({ ground: true });
}

/** Raised bed with a bench edge and a blossoming tree. 3.6 by 3.6, 0.9 high. */
export function planter(s: Sculpt, x: number, z: number, seed: number) {
  const r = seeded(seed), old = s.base;
  s.base = place({ x, z });
  s.box(SURF.concrete, 0x747987, 0, 0.42, 0, 3.46, 0.84, 3.46, { r: 0.06 }); s.box(SURF.concrete, 0x9499a6, 0, 0.84, 0, 3.6, 0.12, 3.6, { r: 0.035 }); s.box(SURF.cloth, 0x120d0b, 0, 0.88, 0, 2.86, 0.06, 2.86);
  for (let i = 0; i < 4; i++) {
    s.base = place({ x, z, ry: (i * Math.PI) / 2 });
    s.box(SURF.glow, hdr('#ff4d9a', 1.9), 0, 0.09, 1.735, 3.3, 0.035, 0.02); for (const lx of [-1.15, 0, 1.15]) s.box(SURF.concrete, 0x5a5f6b, lx, 0.45, 1.732, 0.035, 0.6, 0.02, { r: 0.004 });
    for (let k = 0; k < 4; k++) s.box(SURF.wood, new THREE.Color(0x7a4a2c).multiplyScalar(0.8 + r() * 0.4), 0, 0.92, 1.33 + k * 0.13, 2.5, 0.05, 0.105, { r: 0.012 });
  }
  s.base = place({ x, z });
  const bark = 0x33231e, tips: V3[] = [];
  s.add(tube([[0.86, 0.3, 0.28], [1.05, 0.19, 0.18, 0.02, 0.01], [1.7, 0.14, 0.14, 0.09, -0.05], [2.4, 0.11, 0.11, 0.02, 0.06], [2.85, 0.08, 0.08, -0.04, 0.02]] as Ring[], { seg: 9, folds: 0.1, seed }), SURF.wood, bark, {}, 60);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.28 + r() * 0.5, y = 2.0 + r() * 0.8, out = 0.95 + r() * 0.75, end: V3 = [Math.cos(a) * out, y + 0.7 + r() * 0.8, Math.sin(a) * out];
    s.limb(SURF.wood, bark, [0.03, y, 0], end, [[0, 0.065, 0.065], [0.5, 0.04, 0.04, 0.05], [1, 0.015, 0.015]], { seg: 6, smooth: 1 }); tips.push(end);
  }
  tips.push([0, 3.9, 0]);
  for (const [tx, ty, tz] of tips) for (let k = 0; k < 16; k++) {
    const q = 0.11 + r() * 0.15, a = r() * 6.28, out = r() * 0.62;
    const g = new THREE.IcosahedronGeometry(q, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = 0.82 + 0.3 * Math.abs(Math.sin(p.getX(i) * 31 + p.getY(i) * 47 + p.getZ(i) * 23)); p.setXYZ(i, p.getX(i) * n, p.getY(i) * n * 0.75, p.getZ(i) * n); }
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    s.add(g, SURF.cloth, pick(r, [0xffb3d0, 0xf889b2, 0xe0608f, 0xffd0e0]), { x: tx + Math.cos(a) * out, y: ty + (r() - 0.35) * 0.55, z: tz + Math.sin(a) * out, ry: r() * 6 }, 38);
  }
  for (let i = 0; i < 26; i++) s.box(SURF.cloth, 0xe487ab, (r() - 0.5) * 2.7, 0.915, (r() - 0.5) * 2.7, 0.05, 0.006, 0.035, { ry: r() * 6, r: 0.002 });
  s.base = old; s.bake({ ground: true });
}

/** Upholstered train seat for two. `back` is the side the backrest is on: 1 or -1. */
export function trainSeat(s: Sculpt, x: number, z: number, back: number, color: RGB, w: number) {
  const old = s.base, c = new THREE.Color(color), n = 2, cw = w / n;
  s.base = place({ x, z, ry: back < 0 ? Math.PI : 0 });
  for (let i = 0; i < n; i++) {
    const lx = (i - 0.5) * cw;
    s.box(SURF.cloth, c, lx, 0.4, -0.02, cw - 0.015, 0.15, 0.5, { r: 0.055 });
    s.box(SURF.cloth, c, lx, 0.74, 0.255, cw - 0.015, 0.62, 0.12, { rx: 0.1, r: 0.05 }); s.box(SURF.cloth, c.clone().multiplyScalar(1.25), lx, 0.72, 0.19, cw * 0.62, 0.44, 0.04, { rx: 0.1, r: 0.019 });
    s.box(SURF.leather, 0xd8cfbb, lx, 1.12, 0.272, cw * 0.74, 0.19, 0.11, { rx: 0.1, r: 0.045 });
  }
  s.box(SURF.satin, 0x24272e, 0, 0.72, 0.335, w - 0.04, 0.86, 0.03, { rx: 0.1, r: 0.012 }); s.box(SURF.satin, 0x2b2e36, 0, 0.29, -0.01, w - 0.06, 0.08, 0.46, { r: 0.02 });
  for (const e of [-1, 1]) {
    s.box(SURF.leather, 0x2a1d17, e * (w / 2 - 0.035), 0.64, 0.0, 0.06, 0.05, 0.42, { r: 0.022 }); s.box(SURF.metal, 0x8f8066, e * (w / 2 - 0.035), 0.54, -0.16, 0.03, 0.18, 0.03, { r: 0.008 });
    s.box(SURF.metal, 0x4a4e57, e * w * 0.33, 0.13, 0, 0.05, 0.26, 0.3, { r: 0.015 }); s.box(SURF.metal, 0x4a4e57, e * w * 0.33, 0.015, 0, 0.12, 0.03, 0.42, { r: 0.01 });
  }
  s.rod(SURF.chrome, 0xc8b083, 0, 1.17, 0.37, 0.014, w * 0.94, { axis: 'x', seg: 10 }); for (const e of [-1, 1]) s.box(SURF.chrome, 0xc8b083, e * w * 0.44, 1.15, 0.35, 0.022, 0.05, 0.05, { r: 0.006 });
  s.base = old; s.bake({ ground: true });
}

/** Knotted bin bag. */
export function binBag(s: Sculpt, x: number, z: number, size: number, color: RGB, seed: number) {
  const k = size;
  s.add(tube([[0, 0.7 * k, 0.6 * k], [0.18 * k, 1.05 * k, 0.92 * k], [0.7 * k, 0.98 * k, 0.86 * k], [1.15 * k, 0.55 * k, 0.5 * k], [1.32 * k, 0.16 * k, 0.15 * k], [1.42 * k, 0.12 * k, 0.12 * k], [1.62 * k, 0.3 * k, 0.24 * k]] as Ring[], { seg: 16, folds: 0.09, seed }), SURF.leather, color, { x, z, ry: seed }, 35); s.bake({ ground: true });
}
