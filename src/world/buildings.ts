import * as THREE from 'three';
import type { Batcher } from './Batcher';
import { hdr, type Materials } from './materials';
import { pick, seeded } from './random';
import { SURF, Sculpt, place } from './sculpt';
import { BAY, FLOOR } from './textures';
import { OLD_WOOD, turned as turnShape } from './timber';

/**
 * Relief on buildings: everything that stands out from the painted skin of a facade.
 * Positions follow the texture, so frames sit round windows and air conditioners between them.
 */
export type Face = 'E' | 'W' | 'S' | 'N';
/** A region that must stay free, such as a screen or a sign. */
export type Keep = [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number];
export interface Front { x0: number; x1: number; z0: number; z1: number; base: number; h: number; style: number; face: Face; shops: boolean; tint: THREE.ColorRepresentation }

/** Small things that are repeated: built and shaded once, then copied. All face +z with their back at z 0. */
const cache = new Map<string, THREE.BufferGeometry>();
function part(name: string, make: (s: Sculpt) => void): THREE.BufferGeometry {
  let g = cache.get(name);
  if (!g) { const s = new Sculpt(); s.plain = true; make(s); s.bake(); cache.set(name, (g = s.merge())); }
  return g;
}

export const cooler = (k: number) => part('cooler' + k, (s) => {
  const c = [0xb9bdc4, 0x9a9f98, 0xc7bfae][k];
  s.box(SURF.satin, c, 0, 0, 0.24, 0.92, 0.6, 0.32, { r: 0.025 }); s.rod(SURF.rubber, 0x0c0d10, -0.14, 0, 0.402, 0.235, 0.012, { axis: 'z', seg: 20 });
  for (let i = 0; i < 2; i++) s.add(new THREE.TorusGeometry(0.11 + i * 0.112, 0.007, 3, 14), SURF.metal, 0x7d838d, { x: -0.14, z: 0.415 });
  for (let i = 0; i < 3; i++) s.box(SURF.metal, 0x7d838d, -0.14, 0, 0.412, 0.46, 0.012, 0.01, { rz: (i * Math.PI) / 3 });
  for (let i = 0; i < 6; i++) s.box(SURF.rubber, 0x33363c, 0.31, -0.2 + i * 0.08, 0.402, 0.2, 0.02, 0.01, { r: 0.002 });
  for (const e of [-0.34, 0.34]) { s.box(SURF.metal, 0x4b4f58, e, -0.33, 0.2, 0.04, 0.04, 0.44); s.box(SURF.metal, 0x4b4f58, e, -0.46, 0.13, 0.035, 0.035, 0.36, { rx: -0.75 }); }
  s.limb(SURF.rubber, 0x17191d, [0.46, -0.1, 0.2], [0.62, -0.95, 0.05], [[0, 0.022, 0.022], [0.5, 0.022, 0.022, 0.05, 0], [1, 0.022, 0.022]], { seg: 6 });
});

/** One bay wide. `kind` 0 plain, 1 washing, 2 plants, 3 closed in. */
const balcony = (kind: number) => part('balcony' + kind, (s) => {
  const w = 2.3, d = 1.05;
  s.box(SURF.concrete, 0x6d6a6a, 0, 0.07, d / 2, w, 0.15, d, { r: 0.02 }); s.box(SURF.concrete, 0x57555a, 0, -0.03, 0.2, w - 0.3, 0.1, 0.4);
  if (kind === 3) { s.box(SURF.concrete, 0x787472, 0, 0.6, d - 0.05, w, 0.92, 0.1, { r: 0.015 }); for (const e of [-1, 1]) s.box(SURF.concrete, 0x787472, e * (w / 2 - 0.05), 0.6, d / 2, 0.1, 0.92, d - 0.12, { r: 0.015 }); s.box(SURF.metal, 0x3d4049, 0, 1.1, d - 0.05, w, 0.05, 0.12, { r: 0.012 }); }
  else {
    s.box(SURF.metal, 0x3b3e47, 0, 1.08, d - 0.04, w, 0.05, 0.06, { r: 0.012 }); s.box(SURF.metal, 0x3b3e47, 0, 0.24, d - 0.04, w, 0.03, 0.03);
    for (let i = 0; i <= 14; i++) if (i) s.box(SURF.metal, 0x3b3e47, (i / 14 - 0.5) * (w - 0.05), 0.65, d - 0.04, 0.022, 0.84, 0.022, { r: 0.004 });
    for (const e of [-1, 1]) { s.box(SURF.metal, 0x3b3e47, e * (w / 2 - 0.02), 1.08, d / 2, 0.05, 0.05, d, { r: 0.012 }); for (let i = 1; i < 6; i++) s.box(SURF.metal, 0x3b3e47, e * (w / 2 - 0.02), 0.65, (i / 6) * d, 0.022, 0.84, 0.022, { r: 0.004 }); }
  }
  if (kind === 1) { s.rod(SURF.metal, 0x9aa0a8, 0, 1.95, 0.72, 0.012, w - 0.1, { axis: 'x', seg: 6 }); [0xd9d4c8, 0x8c2f3a, 0x35607a, 0xcfd6dc, 0x4b4f42].forEach((c, i) => { const h = [0.62, 0.5, 0.78, 0.45, 0.7][i]; s.add(new THREE.BoxGeometry(0.34, h, 0.02, 4, 4, 1), SURF.cloth, c, { x: -0.86 + i * 0.42, y: 1.94 - h / 2, z: 0.72, ry: (i % 2 ? 1 : -1) * 0.12 }); }); }
  if (kind === 2) for (let i = 0; i < 4; i++) { const x = -0.84 + i * 0.54; s.box(SURF.concrete, [0x8a4a30, 0x5b5f66][i % 2], x, 0.27, 0.82, 0.26, 0.24, 0.24, { r: 0.03 }); for (let k = 0; k < 10; k++) { const a = k * 2.4 + i; s.add(new THREE.ConeGeometry(0.045, 0.4 + (k % 3) * 0.14, 4), SURF.cloth, [0x2f6b3c, 0x24532f, 0x4a7d3a][k % 3], { x: x + Math.cos(a) * 0.09, y: 0.58, z: 0.82 + Math.sin(a) * 0.09, rz: -Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5 }); } }
  if (kind !== 1) { s.box(SURF.satin, 0x30333b, 0.86, 1.95, 0.05, 0.12, 0.2, 0.1); s.box(SURF.glow, hdr('#ffc98a', 2.2), 0.86, 1.92, 0.105, 0.08, 0.12, 0.02); }
});

/** Cloth roof over a shop, 3.7 wide. */
const awning = (color: number, stripe: number) => part(`awning${color}${stripe}`, (s) => {
  const n = 12, w = 3.7;
  for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * w - w / 2, c = i % 2 ? stripe : color; s.box(SURF.cloth, c, x, -0.19, 0.72, w / n, 0.03, 1.5, { rx: 0.27, r: 0.004 }); s.box(SURF.cloth, c, x, -0.5, 1.45, w / n - 0.01, 0.24, 0.02, { r: 0.006 }); }
  s.rod(SURF.metal, 0x6d727c, 0, -0.41, 1.44, 0.022, w, { axis: 'x', seg: 8 }); s.box(SURF.satin, 0x23262d, 0, 0.02, 0.06, w, 0.14, 0.12, { r: 0.03 });
  for (const e of [-1, 1]) s.limb(SURF.metal, 0x6d727c, [e * (w / 2 - 0.12), -0.72, 0.02], [e * (w / 2 - 0.12), -0.42, 1.42], [[0, 0.014, 0.014], [1, 0.014, 0.014]], { seg: 6, smooth: 1 });
});

/** One storey of outside stairs. */
const stairs = () => part('stairs', (s) => {
  const w = 2.4, d = 1.1, c = 0x4a3530;
  for (let i = 0; i < 9; i++) s.box(SURF.metal, c, 0, 0.03, 0.1 + i * 0.115, w, 0.03, 0.05, { r: 0.004 }); for (const z of [0.04, d - 0.04]) s.box(SURF.metal, c, 0, 0.02, z, w, 0.09, 0.04, { r: 0.006 });
  for (const y of [0.55, 1.05]) { s.box(SURF.metal, c, 0, y, d - 0.04, w, 0.035, 0.035); for (const e of [-1, 1]) s.box(SURF.metal, c, e * (w / 2 - 0.02), y, d / 2, 0.035, 0.035, d); }
  for (let i = 0; i <= 6; i++) s.box(SURF.metal, c, (i / 6 - 0.5) * (w - 0.04), 0.55, d - 0.04, 0.03, 1.05, 0.03);
  for (let i = 0; i < 11; i++) s.box(SURF.metal, c, -0.85 + i * 0.155, 0.28 + i * 0.27, 0.62, 0.2, 0.025, 0.55, { r: 0.004 });
  for (const z of [0.34, 0.9]) s.box(SURF.metal, c, -0.08, 1.63, z, 0.07, 3.15, 0.03, { rz: -0.52 });
});

const dish = () => part('dish', (s) => {
  const g = new THREE.SphereGeometry(0.62, 18, 6, 0, Math.PI * 2, 0, 0.75); g.translate(0, -0.62, 0); g.rotateX(-Math.PI / 2 - 0.5);
  s.add(g, SURF.satin, 0xb9bdc6, { y: 0.9, z: 0.35 }); s.rod(SURF.metal, 0x565b66, 0, 0.45, 0.1, 0.035, 0.95, { seg: 8 }); s.limb(SURF.metal, 0x565b66, [0, 0.9, 0.2], [0, 1.12, 0.78], [[0, 0.014, 0.014], [1, 0.014, 0.014]], { seg: 5, smooth: 1 }); s.box(SURF.satin, 0x22252c, 0, 1.12, 0.78, 0.09, 0.09, 0.13);
});

const tank = () => part('tank', (s) => {
  s.rod(OLD_WOOD, 0x5b4636, 0, 3.0, 0, 1.45, 2.6, { seg: 22 }); for (const y of [1.95, 2.6, 3.3, 4.0]) s.rod(SURF.metal, 0x3f434c, 0, y, 0, 1.475, 0.06, { seg: 22 });
  s.add(new THREE.ConeGeometry(1.65, 0.8, 22), SURF.metal, 0x474b55, { y: 4.7 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) { s.box(SURF.metal, 0x3a3d46, x * 0.95, 0.85, z * 0.95, 0.13, 1.7, 0.13); } for (const z of [-0.95, 0.95]) s.box(SURF.metal, 0x3a3d46, 0, 0.8, z, 2.4, 0.08, 0.06, { rz: 0.7 });
  s.box(SURF.metal, 0x3a3d46, 0, 1.66, 0, 2.7, 0.1, 2.7);
});

const plant = () => part('plant', (s) => {
  s.box(SURF.satin, 0x8b9099, 0, 0.95, 0, 2.8, 1.5, 1.9, { r: 0.05 }); for (const x of [-0.7, 0.7]) { s.rod(SURF.metal, 0x5d626d, x, 1.78, 0, 0.55, 0.2, { seg: 20 }); s.rod(SURF.rubber, 0x0c0d10, x, 1.885, 0, 0.48, 0.02, { seg: 20 }); }
  for (let i = 0; i < 9; i++) s.box(SURF.satin, 0x565b66, 0, 0.45 + i * 0.12, 0.96, 2.5, 0.06, 0.04, { rx: 0.5 }); s.box(SURF.metal, 0x6d727d, 2.1, 0.6, 0, 1.6, 0.5, 0.6, { r: 0.03 }); s.box(SURF.metal, 0x3a3d46, 0, 0.1, 0, 3, 0.2, 2);
});

/** Where red lamps belong on far towers, collected while they are built. */
export type Masts = [x: number, y: number, z: number, size?: number][];

/**
 * A tower nobody ever reaches: steps back as it rises, and ends in something you can tell apart against the sky.
 * Walls stay square to the world, because the rooms behind the glass need that. `y0` is its foot.
 */
export function farTower(b: Batcher, mats: Materials, x: number, y0: number, z: number, w: number, d: number, h: number, seed: number, tint: THREE.ColorRepresentation, masts: Masts) {
  const r = seeded(seed), style = Math.floor(r() * 4), kind = Math.floor(r() * 5), stone = new THREE.Color(tint).multiplyScalar(0.5), neon = pick(r, ['#ff2f7d', '#22d3ff', '#ffb02e', '#7a4dff', '#dfe8ff']), shift = (): [number, number] => [Math.floor(r() * 8) / 8, Math.floor(r() * 16) / 16];
  const wall = (px: number, y: number, pz: number, pw: number, ph: number, pd: number, s = style) => b.box(mats.facades[s], px, y, pz, pw, ph, pd, { color: tint, uvShift: shift() }), slab = (px: number, y: number, pz: number, pw: number, ph: number, pd: number, k = 1) => b.box(mats.concrete, px, y, pz, pw, ph, pd, { color: stone.clone().multiplyScalar(k) });
  const line = (px: number, y: number, pz: number, pw: number, ph: number, pd: number, k = 1.1) => b.box(mats.glow, px, y, pz, pw, ph, pd, { color: hdr(neon, k) });
  /** Boxes, a tank and a mast on a roof of pw by pd. */
  const top = (px: number, y: number, pz: number, pw: number, pd: number, mast: number) => {
    slab(px, y, pz, pw + 0.5, 1.1, pd + 0.5); slab(px + pw * (r() - 0.5) * 0.3, y + 1.1, pz + pd * (r() - 0.5) * 0.3, pw * 0.42, 2.6 + r() * 2.4, pd * 0.4, 0.8);
    for (let i = 0; i < 3; i++) b.box(mats.concrete, px + pw * (r() - 0.5) * 0.75, y + 1.1, pz + pd * (r() - 0.5) * 0.75, 1.4 + r() * 2.4, 1 + r() * 1.6, 1.4 + r() * 2, { color: 0x4c515d }); if (r() < 0.5) { const tx = px + pw * (r() < 0.5 ? -0.3 : 0.3), tz = pz + pd * 0.24; b.cyl(mats.concrete, tx, y + 2.6, tz, 1.3, 2.6, { seg: 12, color: 0x4a3c33 }); b.cyl(mats.concrete, tx, y + 5.2, tz, 1.5, 1.0, { top: 0.1, seg: 12, color: 0x2b2d34 }); for (const e of [-0.8, 0.8]) b.box(mats.concrete, tx + e, y + 1, tz, 0.16, 1.7, 1.7, { color: 0x2b2d34 }); }
    if (mast > 0) { b.cyl(mats.concrete, px, y + 1, pz, 0.3, mast * 0.6, { top: 0.16, seg: 6, color: 0x3a3d46 }); b.cyl(mats.concrete, px, y + 1 + mast * 0.6, pz, 0.12, mast * 0.4, { top: 0.05, seg: 5, color: 0x3a3d46 }); for (const k of [0.3, 0.5, 0.62]) b.box(mats.concrete, px, y + 1 + mast * k, pz, 2.4 * (1 - k), 0.1, 0.1, { ry: k * 9, color: 0x3a3d46 }); masts.push([px, y + mast + 1.2, pz, 1.1]); masts.push([px, y + mast * 0.55, pz, 0.6]); }
  };
  const tall = h > 90 ? 10 + r() * 16 : r() < 0.4 ? 5 + r() * 6 : 0;
  if (kind === 0) { // Three steps
    const a = h * (0.5 + r() * 0.12), c = h * 0.8; wall(x, y0, z, w, a, d); slab(x, y0 + a, z, w + 0.8, 0.9, d + 0.8); wall(x, y0 + a, z, w * 0.78, c - a, d * 0.8); slab(x, y0 + c, z, w * 0.78 + 0.7, 0.8, d * 0.8 + 0.7); wall(x, y0 + c, z, w * 0.52, h - c, d * 0.56); top(x, y0 + h, z, w * 0.52, d * 0.56, tall); line(x, y0 + a + 0.9, z, w * 0.79, 0.35, d * 0.81);
  } else if (kind === 1) { // A crown of blades round a lit core
    wall(x, y0, z, w, h, d); slab(x, y0 + h, z, w + 0.8, 1, d + 0.8); const c = 5 + r() * 5, n = 8; b.box(mats.glow, x, y0 + h + 1, z, w * 0.6, c * 0.7, d * 0.6, { color: hdr(neon, 0.16) }); for (let i = 0; i <= n; i++) for (const e of [-1, 1]) { const k = c * (0.7 + 0.3 * Math.sin((i / n) * 3.14)); slab(x + (i / n - 0.5) * w * 0.94, y0 + h + 1, z + e * d * 0.46, 0.45, k, 0.8, 0.9); slab(x + e * w * 0.46, y0 + h + 1, z + (i / n - 0.5) * d * 0.94, 0.8, k, 0.45, 0.9); } if (tall) { b.cyl(mats.concrete, x, y0 + h, z, 0.3, c + tall, { top: 0.08, seg: 6, color: 0x3a3d46 }); masts.push([x, y0 + h + c + tall, z, 1.1]); }
  } else if (kind === 2) { // Two slabs of different height with a bridge between them
    const long = w > d, a = h * (0.72 + r() * 0.12); for (const e of [-1, 1]) { const hh = e > 0 ? h : a, px = x + (long ? e * w * 0.29 : 0), pz = z + (long ? 0 : e * d * 0.29), pw = long ? w * 0.42 : w, pd = long ? d : d * 0.42; wall(px, y0, pz, pw, hh, pd, e > 0 ? style : (style + 1) % 4); top(px, y0 + hh, pz, pw, pd, e > 0 ? tall : 0); } for (const k of [0.36, 0.62]) { slab(x, y0 + h * k, z, long ? w * 0.3 : w * 0.7, 3.6, long ? d * 0.7 : d * 0.3); line(x, y0 + h * k + 1.4, z, long ? w * 0.3 : w * 0.71, 0.7, long ? d * 0.71 : d * 0.3, 0.7); }
  } else if (kind === 3) { // Slab with a lift shaft on its side and a sloping head
    wall(x, y0, z, w, h, d); const e = r() < 0.5 ? -1 : 1; slab(x + e * (w / 2 + 1.2), y0, z, 2.6, h + 6, d * 0.34, 0.85); for (let i = 0; i < 6; i++) slab(x - (w * i) / 14, y0 + h + i * 1.1, z, w * (1 - i / 7), 1.15, d * (1 - i * 0.05), 0.95 - i * 0.05); line(x + e * (w / 2 + 2.52), y0 + h * 0.2, z, 0.12, h * 0.82, 0.5); masts.push([x + e * (w / 2 + 1.2), y0 + h + 7, z, 0.9]);
  } else { // Plain block with floors for machines, and a lit parapet
    wall(x, y0, z, w, h, d); for (const k of [0.33, 0.66]) slab(x, y0 + Math.round((h * k) / FLOOR) * FLOOR, z, w + 0.35, 3.2, d + 0.35, 0.8); top(x, y0 + h, z, w, d, tall); line(x, y0 + h + 0.2, z, w + 0.7, 0.35, d + 0.7, 0.9);
  }
  // A sign down the side, legible only as colour
  if (r() < 0.5) { const e = r() < 0.5 ? -1 : 1, sh = Math.min(26, h * 0.3), sy = y0 + h * (0.45 + r() * 0.2), c = pick(r, ['#ff2f7d', '#22d3ff', '#ffb02e', '#ff5a3a', '#4dff9d']), n = Math.floor(sh / 3.1); for (const f of [-1, 1]) { b.box(mats.concrete, x + e * w * 0.36, sy - 0.4, z + f * (d / 2 + 0.35), 3.3, sh + 0.8, 0.5, { color: 0x101218 }); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const up = r() < 0.33; b.box(mats.glow, x + e * w * 0.36 + (up ? (k - 1) * 0.8 : 0), sy + i * 3.1 + 0.5 + (up ? 0 : k * 0.85), z + f * (d / 2 + 0.62), up ? 0.34 : 2.2 - k * 0.3, up ? 2.1 : 0.34, 0.06, { color: hdr(c, 1.5) }); } } }
}

/** Building crane, `h` high with its arm along `ry`. */
export function crane(b: Batcher, mats: Materials, x: number, y0: number, z: number, h: number, ry: number, masts: Masts, color = 0x8a6a2a) {
  const c = Math.cos(ry), s = Math.sin(ry), m = mats.concrete, bar = (a: [number, number], q: [number, number], t: number) => { const dx = q[0] - a[0], dy = q[1] - a[1], l = Math.hypot(dx, dy), mx = (a[0] + q[0]) / 2, my = (a[1] + q[1]) / 2; b.geo(m, new THREE.BoxGeometry(l, t, t), x + c * mx, y0 + my, z - s * mx, { ry, rz: Math.atan2(dy, dx), color }); };
  for (const e of [-0.8, 0.8]) for (const f of [-0.8, 0.8]) b.box(m, x + e, y0, z + f, 0.24, h, 0.24, { color }); for (let y = 0; y < h; y += 3) for (const e of [-1, 1]) { b.geo(m, new THREE.BoxGeometry(3.4, 0.14, 0.14), x, y0 + y + 1.5, z + e * 0.8, { rz: e * 1.08, color }); b.geo(m, new THREE.BoxGeometry(0.14, 0.14, 3.4), x + e * 0.8, y0 + y + 1.5, z, { rx: e * 1.08, color }); }
  b.box(m, x + c * 1.7, y0 + h, z - s * 1.7, 2, 2.4, 1.8, { ry, color: 0x9aa0ab }); b.box(mats.glow, x + c * 2.72, y0 + h + 1.1, z - s * 2.72, 0.05, 0.9, 1.4, { ry, color: hdr('#ffd9a0', 0.9) });
  bar([-14, h + 3], [40, h + 3], 0.34); bar([-14, h + 4.7], [36, h + 4.7], 0.26); for (let i = 0; i < 18; i++) bar([-14 + i * 3, h + (i % 2 ? 4.7 : 3)], [-11 + i * 3, h + (i % 2 ? 3 : 4.7)], 0.16); bar([0, h + 3], [0, h + 11], 0.4); bar([0, h + 11], [26, h + 4.8], 0.12); bar([0, h + 11], [-13, h + 4.8], 0.12); b.box(m, x - c * 12, y0 + h + 0.6, z + s * 12, 3.4, 2.4, 1.6, { ry, color: 0x70747d });
  b.cyl(m, x + c * 29, y0 + h - 14, z - s * 29, 0.05, 17, { seg: 4, color: 0x22242a }); b.box(m, x + c * 29, y0 + h - 15.2, z - s * 29, 0.7, 1.2, 0.7, { color: 0xb08a2a }); masts.push([x, y0 + h + 11.4, z, 1.1], [x + c * 40, y0 + h + 3.6, z - s * 40, 0.9], [x - c * 14, y0 + h + 3.6, z + s * 14, 0.7]);
}

/** Adds a roof's worth of machinery. */
export function dressRoof(b: Batcher, small: Batcher, mats: Materials, x: number, y: number, z: number, w: number, d: number, seed: number) {
  const r = seeded(seed), put = (g: THREE.BufferGeometry, px: number, pz: number, ry = 0) => small.put(mats.model, turnShape(g.clone(), place({ x: px, y, z: pz, ry })));
  if (r() < 0.65) put(tank(), x + w * 0.24, z - d * 0.2);
  put(plant(), x - w * 0.22, z + d * 0.2, r() < 0.5 ? 0 : Math.PI / 2);
  for (let i = 0; i < 3; i++) if (r() < 0.6) put(dish(), x + (r() - 0.5) * w * 0.8, z + (r() - 0.5) * d * 0.8, r() * 6);
  for (let i = 0; i < 3; i++) { const h = 3 + r() * 5, px = x + (r() - 0.5) * w * 0.7, pz = z + (r() - 0.5) * d * 0.7; b.cyl(mats.metal, px, y, pz, 0.05, h, { top: 0.02, seg: 6, color: 0x4a4e58 }); for (let k = 1; k < 4; k++) b.box(mats.metal, px, y + h * (0.55 + k * 0.12), pz, 1.1 - k * 0.2, 0.03, 0.03, { color: 0x4a4e58, ry: 0.4 }); }
}

export function dressFront(b: Batcher, small: Batcher, mats: Materials, f: Front, seed: number, keep: { screens: Keep[]; signs: Keep[] }) {
  const r = seeded(seed), east = f.face === 'E', west = f.face === 'W', turned = east || west;
  const ox = east || f.face === 'N' ? f.x1 : f.x0, oz = east || f.face === 'S' ? f.z1 : f.z0;
  const nx = east ? 1 : west ? -1 : 0, nz = f.face === 'S' ? 1 : f.face === 'N' ? -1 : 0, ux = nz, uz = -nx, len = turned ? f.z1 - f.z0 : f.x1 - f.x0, ry = Math.atan2(nx, nz);
  const free = (u: number, y: number, w: number, h: number, d: number, signs: boolean) => {
    const cx = ox + ux * u + nx * d / 2, cz = oz + uz * u + nz * d / 2, hx = (turned ? d : w) / 2 + 0.12, hz = (turned ? w : d) / 2 + 0.12;
    const hit = (k: Keep) => cx + hx > k[0] && cx - hx < k[1] && y + h / 2 > k[2] && y - h / 2 < k[3] && cz + hz > k[4] && cz - hz < k[5];
    return !keep.screens.some(hit) && !(signs && keep.signs.some(hit));
  };
  /** Box against the wall: `u` along it, `y` its middle, `d` how far it stands out. */
  const bar = (mat: THREE.Material, u: number, y: number, w: number, h: number, d: number, color: THREE.ColorRepresentation) => {
    if (!free(u, y, w, h, d, false)) return;
    const out = d / 2 - 0.02; (y > f.base ? small : b).box(mat, ox + ux * u + nx * out, y - h / 2, oz + uz * u + nz * out, turned ? d + 0.04 : w, h, turned ? w : d + 0.04, { color });
  };
  const put = (g: THREE.BufferGeometry, u: number, y: number, w: number, h: number, d: number) => {
    if (u - w / 2 < 0 || u + w / 2 > len || !free(u, y + h / 2, w, h, d, true)) return false;
    small.put(mats.model, turnShape(g.clone(), place({ x: ox + ux * u, y, z: oz + uz * u, ry }))); return true;
  };
  const tint = new THREE.Color(f.tint), stone = tint.clone().multiplyScalar(0.95), dark = tint.clone().multiplyScalar(0.42), top = Math.min(f.h, 46);
  const bays = Math.floor(len / BAY), floors = Math.floor((top - f.base) / FLOOR), first = f.base ? 0 : 1, taken = new Set<string>();

  // Corners, and a band above the shops
  for (const u of [0.27, len - 0.27]) for (let k = 0; k < floors; k++) bar(mats.concrete, u, f.base + (k + 0.5) * FLOOR, 0.55, FLOOR, 0.16, stone);
  for (let k = first; k < floors; k++) {
    const y = f.base + k * FLOOR;
    for (let i = 0; i < bays; i++) {
      const u = (i + 0.5) * BAY;
      if (f.style === 0) { // Deep frames
        bar(mats.concrete, u, y + 0.52, 2.1, 0.13, 0.32, stone); bar(mats.concrete, u, y + 2.76, 2.1, 0.12, 0.26, stone);
        for (const e of [-1, 1]) bar(mats.concrete, u + e * 0.99, y + 1.64, 0.12, 2.14, 0.22, stone);
      } else if (f.style === 1) { // Long ledges, thin posts
        bar(mats.sheet, u, y + 0.6, BAY, 0.1, 0.42, stone); bar(mats.sheet, u, y + 2.64, BAY, 0.08, 0.24, dark);
        bar(mats.sheet, i * BAY + 0.01, y + 1.6, 0.09, FLOOR, 0.2, dark);
      } else if (f.style === 2) { // Blades from top to bottom
        bar(mats.sheet, u + 0.04, y + 1.6, 0.13, FLOOR, 0.46, stone); bar(mats.sheet, i * BAY + 0.02, y + 1.6, 0.2, FLOOR, 0.28, dark);
        if (k % 3 === 0) bar(mats.sheet, u, y + 0.02, BAY, 0.16, 0.34, dark);
      } else {
        bar(mats.concrete, u, y + 0.82, 1.95, 0.09, 0.2, stone); bar(mats.concrete, u, y + 2.58, 1.95, 0.08, 0.16, stone); bar(mats.concrete, i * BAY + 0.02, y + 1.6, 0.16, FLOOR, 0.12, stone);
      }
    }
  }
  bar(mats.concrete, len / 2, f.h - 0.2, len, 0.4, 0.4, stone); if (f.h > 24) bar(mats.concrete, len / 2, f.h - FLOOR, len, 0.16, 0.24, stone);

  // Outside stairs on one stack of bays, then balconies, coolers and pipes on the rest
  const low = Math.min(floors, 8);
  if (f.style !== 2 && bays > 5 && r() < 0.6) { const i = 1 + Math.floor(r() * (bays - 2)); for (let k = first; k < low - 1; k++) if (put(stairs(), (i + 0.5) * BAY, f.base + k * FLOOR + 0.3, 2.4, 3, 1.1)) taken.add(i + ',' + k); }
  if (f.style === 3 || f.style === 0) for (let i = 0; i < bays; i++) {
    if (f.style === 0 || i % 3 === 1) continue;
    const shut = r() < 0.3 ? 3 : -1;
    for (let k = Math.max(first, 0); k < low; k++) if (!taken.has(i + ',' + k) && r() < 0.86 && put(balcony(shut > 0 ? 3 : Math.floor(r() * 3)), (i + 0.5) * BAY, f.base + k * FLOOR + 0.1, 2.3, 2, 1.1)) taken.add(i + ',' + k);
  }
  if (f.style !== 2) for (let i = 0; i < bays; i++) for (let k = first; k < low; k++) if (!taken.has(i + ',' + k) && !taken.has(i + ',' + (k + 1)) && r() < 0.24) put(cooler(Math.floor(r() * 3)), (i + 0.35 + r() * 0.3) * BAY, f.base + k * FLOOR + 3.18, 1.1, 0.7, 0.5);
  for (let i = 1; i < bays; i++) if (r() < 0.3) {
    const u = i * BAY + 0.14, y1 = f.base + Math.min(floors, 9) * FLOOR - r() * 6, y0 = f.base + 0.2, c = pick(r, [0x5d5147, 0x4a4f5a, 0x6b6f77]), rad = 0.05 + r() * 0.05, out = 0.34;
    if (free(u, (y0 + y1) / 2, 0.3, y1 - y0, 0.4, false)) { b.cyl(mats.metal, ox + ux * u + nx * out, y0, oz + uz * u + nz * out, rad, y1 - y0, { seg: 8, color: c }); for (let y = y0 + 1; y < y1; y += 2.6) bar(mats.metal, u, y, 0.26, 0.07, out + rad, 0x3a3d46); }
  }

  if (!f.shops) return;
  // Shop level: posts between the units, lamps under the ledge, a few cloth roofs
  for (let u = 0; u <= len + 0.1; u += 4) bar(mats.concrete, Math.min(len - 0.12, Math.max(0.12, u)), 1.97, 0.26, 3.94, 0.12, 0x3a3d46);
  for (let u = 2; u < len; u += 4) { bar(mats.glow, u, 4.06, 0.5, 0.03, 0.34, hdr(r() < 0.5 ? '#ffe2b8' : '#d8e8ff', 2.4)); if (r() < 0.3) { const [c, q] = pick(r, [[0x8f2438, 0xd9cfc0], [0x1c5f73, 0x174b5b], [0x2a2c34, 0x3b3e48], [0xa8702a, 0x6d451c], [0x35603f, 0xcfd0bb]] as [number, number][]); put(awning(c, q), u, 3.28, 3.7, 0.4, 1.5); } }
}
