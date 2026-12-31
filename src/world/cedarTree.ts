import * as THREE from 'three';
import { DETAIL } from './detail';
import { BARK, Shape, TOP, rod, type P } from './forest';
import { clamp, lerp, seeded, smooth } from './random';

/**
 * Cedars that have stood in wind and on slopes for a hundred years: no trunk is straight, none is round, the roots lie
 * open, and the crown hangs in clumps on limbs that dip and rise again. Eight of them, each a shape of its own.
 * Every point carries `flex`, how far the wind may move it (see `rustle`).
 */
export interface Trunk { h: number; /** Where the crown begins. */ first: number; spread: number; r: number; /** How far the foot stands beside the trunk: it began to grow on a slope. */ foot: number; /** Bends: how wide and how close together. */ wave: number; pitch: number; lean: number; limbs: number; /** A second stem from this height on. */ twin?: number; /** Clumps of the crown missing on one side. */ gaps: number }
export const TRUNKS: readonly Trunk[] = [
  { h: 16, first: 5.6, spread: 2.5, r: 0.29, foot: 0.05, wave: 0.32, pitch: 0.55, lean: 0.25, limbs: 38, gaps: 0.2 },
  { h: 15, first: 5.0, spread: 2.7, r: 0.31, foot: 0.26, wave: 0.24, pitch: 0.42, lean: -0.2, limbs: 36, gaps: 0.35 },
  { h: 14.5, first: 5.4, spread: 2.3, r: 0.32, foot: 0.10, wave: 0.19, pitch: 0.5, lean: -0.15, limbs: 30, twin: 3.1, gaps: 0.2 },
  { h: 17, first: 6.6, spread: 2.9, r: 0.37, foot: 0.12, wave: 0.42, pitch: 0.36, lean: 0.12, limbs: 34, gaps: 0.45 },
  { h: 13, first: 4.8, spread: 2.0, r: 0.21, foot: 0.16, wave: 0.40, pitch: 0.7, lean: 0.3, limbs: 30, gaps: 0.25 },
  // Young ones and those at the edge of the wood keep their limbs down to the ground
  { h: 10.5, first: 0.9, spread: 2.4, r: 0.19, foot: 0.12, wave: 0.27, pitch: 0.75, lean: 0.2, limbs: 44, gaps: 0.15 },
  { h: 12, first: 1.6, spread: 2.2, r: 0.22, foot: 0.06, wave: 0.32, pitch: 0.6, lean: -0.25, limbs: 44, gaps: 0.3 },
  { h: 8.5, first: 0.6, spread: 2.1, r: 0.16, foot: 0.2, wave: 0.26, pitch: 0.9, lean: 0.12, limbs: 38, gaps: 0.1 },
];
/** The first so many are for beside a path: nothing hangs below 4 m. */
export const HIGH = 5;

/** Where the middle of the trunk is at a height. At the height of a body it stands over its root, because that is where people run into it. */
export function axisOf(k: number): (y: number) => P {
  const o = TRUNKS[k], a = k * 2.17 + 0.6, c = Math.cos(a), s = Math.sin(a), from = Math.sin(k * 1.9);
  return (y) => { const up = smooth(1.1, 4.6, y), w = o.wave * up * (Math.sin(y * o.pitch + k * 1.9) - from * 0.4), v = o.wave * 0.7 * up * Math.sin(y * o.pitch * 0.63 + k * 3.1), l = o.lean * smooth(1.5, o.h, y), f = -o.foot * Math.exp(-Math.max(0, y) / 0.75); return [c * (w + l + f) - s * v, y, s * (w + l + f) + c * v]; };
}

/** A sheet of needles: three points across, bent down along its length and at its sides. Lit as part of a round clump, or it would shine like a plank. */
function spray(s: Shape, into: number[], at: P, yaw: number, from: number, to: number, len: number, wide: number, mid: P, shade: number, n: number) {
  const dx = Math.cos(yaw), dz = Math.sin(yaw), a = s.pos.length / 3; let out = 0, up = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n, pitch = lerp(from, to, t); for (const u of [-1, 0, 1]) {
      const w = u * wide * 0.5, p: P = [at[0] + dx * out - dz * w, at[1] + up - Math.abs(u) * wide * 0.17, at[2] + dz * out + dx * w], b: P = [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]], l = Math.hypot(...b) || 1;
      s.vert(p, [b[0] / l - dz * u * 0.35, b[1] / l + 0.55, b[2] / l + dx * u * 0.35], TOP.x + TOP.w * (0.5 + u * 0.49), lerp(503, 8, t), shade * lerp(0.42, 1.05, smooth(0, 0.8, t)) * (u ? 0.94 : 1));
    }
    out += (Math.cos(pitch) * len) / n; up += (Math.sin(pitch) * len) / n;
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const q = a + i * 3 + j; into.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
}

const shapes = new Map<number, THREE.BufferGeometry>();
export function cedarShape(k: number): THREE.BufferGeometry { let g = shapes.get(k); if (!g) shapes.set(k, (g = grow(k))); return g.clone(); }

function grow(k: number): THREE.BufferGeometry {
  const o = TRUNKS[k], r = seeded(411 + k * 77), s = new Shape(), lite = DETAIL.lite, axis = axisOf(k), turn = r() * 6.28, lobes = 4 + Math.floor(r() * 3);
  const knots = Array.from({ length: k < HIGH ? 3 : 1 }, () => ({ y: 1.2 + r() * 3.6, a: r() * 6.28, q: 0.10 + r() * 0.2 }));
  const lobe = (a: number) => (0.5 + 0.5 * Math.cos(a * lobes + turn + 0.8 * Math.sin(a * 2 + turn))) ** 1.4;
  /** One stem, never round: ribs that wind up it, knots, and the foot spreading into its roots. */
  const stem = (way: (y: number) => P, y0: number, y1: number, thick: number, seg: number, ys: number[], low: number) => {
    const wide = (y: number, a: number) => { let q = thick * Math.max(0.03, 1 - (y - Math.max(0, y0)) / (y1 - y0 + 0.4)) ** 0.78 * (1 + 0.075 * Math.sin(a * 3 + y * 0.32 + turn) + 0.045 * Math.sin(a * 5 - y * 0.55 + turn * 2)); for (const n of knots) { const d = Math.atan2(Math.sin(a - n.a), Math.cos(a - n.a)); q *= 1 + n.q * Math.exp(-(((y - n.y) / 0.24) ** 2) - (d / 0.55) ** 2); } if (y0 < 0) q += thick * 0.78 * Math.exp(-Math.max(-0.05, y) / 0.30) * (0.35 + 0.95 * lobe(a)); return q; };
    const at = (y: number, a: number): P => { const c = way(y), q = wide(y, a); return [c[0] + Math.cos(a) * q, y, c[2] + Math.sin(a) * q]; }, from = s.pos.length / 3;
    for (const y of ys) for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, p = at(y, a), u = at(y, a + 0.05), v = at(y + 0.04, a), e = [u[0] - p[0], u[1] - p[1], u[2] - p[2]], f = [v[0] - p[0], v[1] - p[1], v[2] - p[2]];
      s.vert(p, [f[1] * e[2] - f[2] * e[1], f[2] * e[0] - f[0] * e[2], f[0] * e[1] - f[1] * e[0]], BARK.x + (j / seg) * BARK.w, BARK.y + BARK.h * clamp(1 - y / 15, 0.01, 0.99), lerp(0.5, 1, smooth(-0.1, 0.9, y)) * lerp(1, 0.6, smooth(o.first, o.h, y)));
    }
    s.weave(from, ys.length, seg + 1, low, true, 2);
  };
  const ys = lite ? [-0.4, 0.05, 0.35, 1.2, 3, 5.5, 8, 10.5] : [-0.45, -0.12, 0.02, 0.12, 0.25, 0.42, 0.7, 1.1, 1.6, 2.2, 2.9, 3.7, 4.6, 5.6, 6.7, 7.9, 9.2, 10.6, 12.1, 13.6, 15.2]; stem(axis, -0.45, o.h, o.r, lite ? 8 : 18, [...ys.filter((y) => y < o.h * 0.94), o.h * 0.97], 2);
  // Two stems out of one foot, leaning away from each other
  const fork = o.twin ?? 0, side = turn + 1.1, second = (y: number): P => { const c = axis(y), q = 0.62 * smooth(fork - 0.5, fork + 3.4, y) + 0.05 * Math.sin(y * 0.8); return [c[0] + Math.cos(side) * q, y, c[2] + Math.sin(side) * q]; };
  if (o.twin) stem(second, fork - 0.5, o.h * 0.9, o.r * 0.66, lite ? 6 : 12, Array.from({ length: lite ? 5 : 11 }, (_, i) => lerp(fork - 0.5, o.h * 0.87, i / (lite ? 4 : 10))), 2);
  // Roots that lie open: they leave the trunk between knee and ankle, wander, and dive
  const foot = axis(0), roots = lite ? 4 : lobes + 2; for (let i = 0; i < roots; i++) {
    let a = (i / roots) * 6.28 + turn + r() * 0.5; const len = (0.8 + r() * 1.25) * (o.r / 0.3), thick = (0.075 + r() * 0.05) * (o.r / 0.3), pts: P[] = [], n = lite ? 4 : 8; let x = foot[0] + Math.cos(a) * o.r * 0.9, z = foot[2] + Math.sin(a) * o.r * 0.9; const hump = 0.05 + r() * 0.05;
    for (let j = 0; j <= n; j++) { const t = j / n; pts.push([x, lerp(0.30, -0.16, t ** 0.55) + hump * Math.sin(t * 9 + i) * (1 - t), z]); a += (r() - 0.5) * 0.75; x += (Math.cos(a) * len) / n; z += (Math.sin(a) * len) / n; } rod(s, pts, (t) => thick * (1 - t * 0.72), lite ? 5 : 7, (t) => lerp(0.62, 0.85, t));
  }
  // What is left of limbs below the crown: grey, crooked, broken off
  if (!lite) for (let i = 0; i < (k < HIGH ? 9 : 3); i++) { const y = lerp(1.9, o.first + 0.6, r()), a0 = r() * 6.28, len = 0.25 + r() * r() * 1.5, c = axis(y), pts: P[] = []; let a = a0, x = c[0] + Math.cos(a) * o.r * 0.6, h = y, z = c[2] + Math.sin(a) * o.r * 0.6, up = -0.1 - r() * 0.35; for (let j = 0; j <= 4; j++) { pts.push([x, h, z]); a += (r() - 0.5) * 0.5; up += 0.12 + (r() - 0.5) * 0.3; x += (Math.cos(a) * Math.cos(up) * len) / 4; h += (Math.sin(up) * len) / 4; z += (Math.sin(a) * Math.cos(up) * len) / 4; } rod(s, pts, (t) => 0.034 * (1 - t * 0.75), 5, () => 0.8); }
  // The dark inside of the crown, so that the sky does not show through
  { const from = s.pos.length / 3, rows = 7, n = 7; for (let i = 0; i <= rows; i++) { const t = i / rows, y = lerp(o.first + 0.9, o.h * 0.95, t), c = axis(y); for (let j = 0; j <= n; j++) { const w = (j / n) * 6.2832 + i * 0.5, q = o.spread * 0.27 * (1 - t) ** 0.8 * smooth(-0.1, 0.25, t) * (0.6 + 0.8 * r()) + 0.03; s.vert([c[0] + Math.cos(w) * q, y - 0.3 * (j % 2), c[2] + Math.sin(w) * q], [Math.cos(w), 0.3, Math.sin(w)], 660 + (j / n) * 200, 420 - (i % 2) * 180, 0.34); } } s.weave(from, rows + 1, n + 1, 1, true); }
  // Limbs in a spiral, in groups: a crown is made of clumps with air between them
  const bare = r() * 6.28; for (let i = 0; i < o.limbs; i++) {
    const t = (i + r() * 0.7) / o.limbs, y = lerp(o.first, o.h * 0.955, t ** 0.92), a0 = i * 2.4 + (r() - 0.5) * 0.7; if (Math.cos(a0 - bare) > 0.55 && r() < o.gaps * 1.6 && t < 0.75) continue;
    const stemAt = o.twin && i % 2 && y < o.h * 0.86 ? second(y) : axis(y), len = o.spread * (1 - t) ** 0.72 * smooth(-0.22, 0.12, t) * (0.62 + r() * 0.5) * (o.twin ? 0.85 : 1) + 0.28, n = 4, pts: P[] = [stemAt], thick = 0.018 + len * 0.016;
    // Out of the trunk, down under its own weight, and up again at the tip
    let a = a0, x = stemAt[0], h = y, z = stemAt[2]; const start = lerp(0.12, 0.7, t), dip = lerp(-0.62, -0.1, t) - r() * 0.2; for (let j = 1; j <= n; j++) { const u = (j - 0.5) / n, up = u < 0.55 ? lerp(start, dip, u / 0.55) : lerp(dip, 0.22, (u - 0.55) / 0.45); x += (Math.cos(a) * Math.cos(up) * len) / n; h += (Math.sin(up) * len) / n; z += (Math.sin(a) * Math.cos(up) * len) / n; pts.push([x, h, z]); a += (r() - 0.5) * 0.55; }
    if (!lite) rod(s, pts, (q) => thick * (1 - q * 0.8), 4, (q) => lerp(0.35, 0.6, q)); const tone = lerp(0.72, 1.05, t) * (0.82 + r() * 0.3), mid: P = [lerp(stemAt[0], x, 0.45), y - 0.55, lerp(stemAt[2], z, 0.45)], on = (q: number): P => { const f = Math.min(n - 1e-4, q * n), j = Math.floor(f), e = f - j; return [0, 1, 2].map((c) => lerp(pts[j][c], pts[j + 1][c], e)) as P; };
    // Sheets of needles to both sides, hanging, one along the top and one over the tip
    const sheets = lite ? 2 : Math.round(lerp(3, 5.4, clamp(len / 2.4, 0, 1))); for (let j = 0; j < sheets; j++) { const q = lerp(0.24, 0.92, j / Math.max(1, sheets - 1)), e = j % 2 ? 1 : -1, last = j === sheets - 1, size = (0.55 + len * 0.27) * (0.85 + r() * 0.35) * (lite ? 1.35 : 1); spray(s, s.idx, on(q), a0 + (last ? 0 : e * (0.65 + r() * 0.5)), last ? 0.15 : 0.1 - r() * 0.25, last ? -0.5 : -0.75 - r() * 0.45, size, size * 0.92, mid, tone, 2); }
    spray(s, s.low, on(0.12), a0, 0.05, -0.35, len * 1.02 + 0.3, len * 0.72 + 0.3, mid, tone * 0.95, 2);
  }
  // The leader is bent over by its own needles
  { const top = axis(o.h * 0.955), a = turn * 2; for (let i = 0; i < 4; i++) { const at: P = [top[0], o.h * (0.945 + i * 0.012), top[2]], mid: P = [top[0], at[1] - 0.7, top[2]]; spray(s, s.idx, at, a + i * 1.7, i === 3 ? 1.35 : 0.7, i === 3 ? 0.5 : -0.5, 0.75 - i * 0.05, 0.55, mid, 1, 2); if (i > 1) spray(s, s.low, at, a + i * 1.7, 1.2, 0, 0.8, 0.6, mid, 1, 2); } }
  const g = s.done(true), p = g.attributes.position, uv = g.attributes.uv, flex = new Float32Array(p.count);
  // Wood gives little, needles much, and more the further out they hang
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), c = axis(Math.max(0, y)), d = Math.hypot(p.getX(i) - c[0], p.getZ(i) - c[2]), wood = uv.getX(i) * 1024 > BARK.x - 4 && uv.getY(i) * 1024 > BARK.y - 4; flex[i] = y < 0.4 ? 0 : clamp((d - o.r) / 2.2, 0, 1) * (wood ? 0.55 : 1); }
  g.setAttribute('flex', new THREE.BufferAttribute(flex, 1)); return g;
}
