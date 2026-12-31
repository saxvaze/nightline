import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Breakable, Breakables } from '../world/breakables';
import { hdr, whole, type Materials } from '../world/materials';
import { DETAIL } from '../world/detail';
import { cap } from '../world/forge';
import { snowRoof } from '../world/alpine';
import { tiled } from '../world/relief';
import { lerp, seeded, smooth } from '../world/random';
import { SURF, Sculpt, grid, modelMaterial, outward, place, profile, sides, swell, tube, type Climate, type Place, type Ring, type Surf, type V3 } from '../world/sculpt';
import { JP, LATIN, canvas, texture } from '../world/textures';
import { timber, turned, woven, type Grain, type Kind } from '../world/timber';
import { CAR_LENGTH, CHUNK, RAIL_Y } from './trainRoute';

type RGB = THREE.ColorRepresentation;

// ================================================================================================================
// Along the line. Pieces of 80 m (or single things) in the space of a chunk: z runs from 0 back to -80.
// Drawn by the material for the outside, which reads the surface kind from Sculpt.
// ================================================================================================================
/** Dressed stone and track ballast. Only the outside knows these two. */
const STONE: Surf = [0.94, 0, 0, 0.5], BALLAST: Surf = [0.92, 0, 0, 0.5];
const WHITE = 0xd3e0f2, IRON = 0x4c525e, RED_LEAD = 0x5f3530;

/** `lamps` [x, y, z, power] shine on the piece itself: how much of their light each point gets is written into the surface, where only glowing parts use that number. */
const piece = (f: (s: Sculpt) => void, bake = false, lamps: [number, number, number, number][] = []) => {
  const s = new Sculpt(); s.plain = true; f(s); if (bake) s.bake(); const g = s.merge(); if (!lamps.length || !g) return g; const p = g.attributes.position, n = g.attributes.normal, q = g.attributes.surf;
  for (let i = 0; i < p.count; i++) { if (q.getZ(i) > 0) continue; let l = 0; for (const [x, y, z, k] of lamps) { const a = x - p.getX(i), b = y - p.getY(i), c = z - p.getZ(i), d = Math.hypot(a, b, c) || 1; l += (k * (0.1 + 0.9 * Math.max(0, (a * n.getX(i) + b * n.getY(i) + c * n.getZ(i)) / d))) / (1 + d * d * 0.42); } q.setZ(i, Math.min(0.49, l * 0.3)); }
  return g;
};
/** Flat bar between two points; cheaper than a rounded limb. */
function bar(s: Sculpt, surf: Surf, c: RGB, a: V3, b: V3, w: number, d = w) {
  const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = v.length(), g = new THREE.BoxGeometry(w, len, d);
  s.add(g, surf, c, new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()), new THREE.Vector3(1, 1, 1)));
}
/** Wire that hangs through between two points. */
function wire(s: Sculpt, a: V3, b: V3, sag: number, w = 0.022, n = 8) {
  const at = (i: number): V3 => { const t = i / n; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)]; }; for (let i = 0; i < n; i++) bar(s, SURF.rubber, 0x14161b, at(i), at(i + 1), w);
}
const icicle = (s: Sculpt, x: number, y: number, z: number, len: number, r = 0.035) => s.add(new THREE.ConeGeometry(r, len, 5).rotateX(Math.PI), SURF.ice, 0xa9c8e2, { x, y: y - len / 2, z });
/** Low mound of snow, longer than wide. */
const heap = (s: Sculpt, x: number, y: number, z: number, rx: number, h: number, rz: number) => s.add(new THREE.SphereGeometry(1, 8, 4, 0, 6.2832, 0, 1.5).scale(rx, h, rz), SURF.snow, WHITE, { x, y, z });
/** A strip that follows the track: a cross-section repeated along the line, pushed sideways by `shift`. */
function along(section: [number, number][], shift: (z: number) => number, wob: number, seed: number, from = 0, to = CHUNK, n = 32): THREE.BufferGeometry {
  const r = seeded(seed), rows: V3[][] = []; for (let i = 0; i <= n; i++) { const z = lerp(from, to, i / n), edge = i === 0 || i === n ? 0 : wob; rows.push(section.map(([x, y], k) => [x + shift(z) + (r() - 0.5) * edge * 2, y + (k && k < section.length - 1 ? (r() - 0.5) * edge : 0), -z] as V3)); }
  return grid(rows);
}

/** Ballast bed with snow lying on its shoulders and between the rails. */
export const trackPiece = (snowed: boolean) => piece((s) => {
  s.add(along([[-2.95, RAIL_Y - 0.62], [-1.75, RAIL_Y - 0.06], [-0.7, RAIL_Y - 0.09], [0.7, RAIL_Y - 0.09], [1.75, RAIL_Y - 0.06], [2.95, RAIL_Y - 0.62]], () => 0, 0.05, 3), BALLAST, 0xffffff, {}, 80);
  const r = seeded(8); if (snowed) for (const x of [-2.15, 2.15]) for (let z = 1; z < 80; z += 2.1 + r() * 2.5) heap(s, x + (r() - 0.5) * 0.3, RAIL_Y - 0.3, -z, 0.35 + r() * 0.4, 0.16 + r() * 0.12, 0.9 + r() * 1.5);
});
/** One sleeper of the main line with chairs under the rails, half under snow. */
export const sleeperPiece = () => piece((s) => {
  s.plain = false; s.box(SURF.wood, 0x3a302a, 0, RAIL_Y - 0.085, 0, 2.5, 0.17, 0.26, { r: 0.02 }); s.plain = true;
  for (const x of [-0.75, 0.75]) { s.box(SURF.metal, 0x3a2c26, x, RAIL_Y + 0.012, 0, 0.34, 0.03, 0.2); for (const e of [-1, 1]) s.box(SURF.metal, 0x4a3a32, x + e * 0.1, RAIL_Y + 0.045, 0, 0.05, 0.05, 0.09); }
  heap(s, 0.03, RAIL_Y - 0.03, 0.05, 0.52, 0.075, 0.42); heap(s, -1.12, RAIL_Y - 0.03, 0.02, 0.24, 0.07, 0.24); heap(s, 1.1, RAIL_Y - 0.04, -0.06, 0.26, 0.07, 0.26);
});

export const LOOP_X = -4.6;
/** The passing loop beside the main line: the points where it leaves, a straight piece, the points where it returns. */
export const loopPiece = (kind: 'out' | 'straight' | 'in') => piece((s) => {
  const o = (z: number) => LOOP_X * (kind === 'straight' ? 1 : kind === 'out' ? smooth(0, 1, z / CHUNK) : 1 - smooth(0, 1, z / CHUNK)), clear = (z: number, k: number) => Math.abs(o(z)) > k;
  let a = 0, b = CHUNK; while (a < CHUNK && !clear(a, 2.3)) a += 1; while (b > 0 && !clear(b, 2.3)) b -= 1;
  s.add(along([[-2.3, RAIL_Y - 0.6], [-1.6, RAIL_Y - 0.12], [1.6, RAIL_Y - 0.12], [2.0, RAIL_Y - 0.5]], o, 0.05, 5, a, b, 24), BALLAST, 0xffffff, {}, 80);
  for (let z = 0.6; z < CHUNK; z += 1.25) if (clear(z, 0.9)) s.box(SURF.wood, 0x352c27, o(z) - (Math.abs(o(z)) < 2.4 ? 0.6 : 0), RAIL_Y - 0.12, -z, Math.abs(o(z)) < 2.4 ? 1.8 : 2.4, 0.16, 0.25);
  for (const e of [-0.75, 0.75]) { let from = 0; while (from < CHUNK && kind === 'out' && !clear(from, 0.12)) from += 1; let to = CHUNK; while (to > 0 && kind === 'in' && !clear(to, 0.12)) to -= 1; s.add(along([[e - 0.06, RAIL_Y - 0.03], [e - 0.034, RAIL_Y + 0.12], [e + 0.034, RAIL_Y + 0.12], [e + 0.06, RAIL_Y - 0.03]], o, 0, 1, from, to, 24), SURF.metal, 0x6b5a50, {}, 30); }
  const r = seeded(21); for (let z = 1; z < CHUNK; z += 2.2 + r() * 1.6) if (clear(z, 2)) heap(s, o(z) + (r() - 0.5) * 0.5, RAIL_Y - 0.13, -z, 0.5 + r() * 0.35, 0.13 + r() * 0.08, 1.0 + r() * 1.1);
  if (kind !== 'straight') { const z = kind === 'out' ? 14 : 66; s.box(SURF.metal, 0x2c3038, -2.0, RAIL_Y + 0.05, -z, 0.5, 0.3, 0.7); s.box(SURF.satin, 0xd8dde6, -2.05, RAIL_Y + 0.55, -z, 0.26, 0.26, 0.26, { ry: 0.6 }); s.box(SURF.glow, hdr('#ffc27a', 1.6), -2.05, RAIL_Y + 0.55, -z + 0.15, 0.09, 0.09, 0.02); }
});

const stack = (s: Sculpt, a: V3, b: V3) => { for (let i = 0; i < 5; i++) { const t = i / 4, dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); s.add(new THREE.CylinderGeometry(0.05, 0.085, 0.045, 7), SURF.glass, 0x5b3524, new THREE.Matrix4().compose(new THREE.Vector3(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(1, 1, 1))); } };
/** Lattice mast with a hinged bracket that carries the overhead wire. */
export const mastPiece = () => piece((s) => {
  const x = 3.75, y0 = RAIL_Y - 0.9, y1 = 7.0; s.box(SURF.concrete, 0x7d818a, x, y0 + 0.35, 0, 0.75, 0.8, 0.75); heap(s, x, y0 + 0.6, 0.1, 0.75, 0.3, 0.7);
  for (const z of [-0.19, 0.19]) { s.box(SURF.metal, IRON, x, (y0 + y1) / 2, z, 0.16, y1 - y0, 0.035); for (const e of [-1, 1]) s.box(SURF.metal, IRON, x + e * 0.075, (y0 + y1) / 2, z * 0.86, 0.02, y1 - y0, 0.07); }
  const n = 17; for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const a = y0 + 0.7 + (i / n) * (y1 - y0 - 0.8), b = a + (y1 - y0 - 0.8) / n, k = i % 2 ? 1 : -1; bar(s, SURF.metal, IRON, [x + e * 0.08, a, -0.17 * k], [x + e * 0.08, b, 0.17 * k], 0.012, 0.045); }
  const top: V3 = [x - 0.15, 6.55, 0], foot: V3 = [x - 0.15, 5.35, 0], tip: V3 = [0.25, 5.98, 0]; stack(s, [x - 0.28, 6.5, 0], [x - 0.6, 6.45, 0]); stack(s, [x - 0.28, 5.38, 0], [x - 0.6, 5.44, 0]);
  bar(s, SURF.metal, 0x7f8794, top, tip, 0.045); bar(s, SURF.metal, 0x7f8794, foot, tip, 0.06); bar(s, SURF.metal, 0x7f8794, [1.75, 5.68, 0], [0.12, 5.12, 0], 0.035); bar(s, SURF.metal, 0x7f8794, tip, [0, 5.03, 0], 0.02); stack(s, [0.25, 5.98, 0], [0.12, 5.86, 0]);
  s.box(SURF.satin, 0xe2e6ec, x - 0.12, 1.2, 0, 0.02, 0.34, 0.24); s.box(SURF.satin, 0x1a1c22, x - 0.133, 1.22, 0, 0.006, 0.12, 0.14); s.box(SURF.snow, WHITE, x, y1 + 0.05, 0, 0.26, 0.12, 0.5); bar(s, SURF.snow, WHITE, [x - 0.7, 6.52, 0], [0.7, 6.13, 0], 0.05, 0.06);
}, true);
/** The wires of 80 m: contact wire, the cable that carries it, droppers between them, and a feeder along the masts. */
export const wirePiece = () => piece((s) => {
  bar(s, SURF.metal, 0x5a4038, [0, 5.0, 0], [0, 5.0, -CHUNK], 0.024);
  for (const z of [-20, -60]) { wire(s, [0.12, 5.86, z], [0.12, 5.86, z - 40], 0.55, 0.022, 10); for (let i = 1; i < 7; i++) { const t = i / 7; bar(s, SURF.rubber, 0x14161b, [0.06, 5.0, z - 40 * t], [0.1, 5.86 - 0.55 * 4 * t * (1 - t), z - 40 * t], 0.01); } wire(s, [3.75, 6.95, z], [3.75, 6.95, z - 40], 0.7); }
});
/** Telegraph pole on the left, with the four wires to the next one. */
export const polePiece = () => piece((s) => {
  const x = -7.5, h = 5.2; s.rod(SURF.wood, 0x3b2f28, x, (h - 2.6) / 2, 0, 0.13, h + 2.6, { top: 0.09, seg: 7 }); s.box(SURF.snow, WHITE, x, h + 0.04, 0, 0.22, 0.12, 0.22); heap(s, x, RAIL_Y - 0.5, 0.1, 0.7, 0.5, 0.6);
  for (const [y, w] of [[h - 0.4, 1.7], [h - 1.0, 1.3]]) { s.box(SURF.wood, 0x33291f, x, y, 0.1, w, 0.1, 0.1); s.box(SURF.snow, WHITE, x, y + 0.075, 0.1, w, 0.055, 0.12); for (const e of [-1, 1]) { s.rod(SURF.glass, 0x6f9a92, x + e * w * 0.43, y + 0.15, 0.1, 0.045, 0.14, { top: 0.03, seg: 7 }); wire(s, [x + e * w * 0.43, y + 0.18, 0.1], [x + e * w * 0.43, y + 0.18, -39.9], 0.55 + e * 0.04, 0.018, 7); } }
  bar(s, SURF.metal, 0x59606d, [x, h - 1.2, 0], [x - 2.0, RAIL_Y - 0.3, 0.6], 0.02);
});

/** Relay hut half buried in the bank, somebody still at work inside. */
export const hutPiece = () => piece((s) => {
  s.plain = false; const x = 7.1, y0 = -2.3, w = 2.1, d = 3.2, h = 2.7; s.box(SURF.concrete, 0x6a6e78, x, y0 + 0.35, 0, w + 0.2, 0.7, d + 0.2);
  s.box(SURF.wood, 0x2c2320, x, y0 + h / 2 + 0.3, 0, w - 0.06, h - 0.4, d - 0.06); for (let i = 0; i < 16; i++) { const z = -d / 2 + 0.1 + i * 0.2; if (Math.abs(z - 0.55) > 0.42 && Math.abs(z + 0.75) > 0.44) s.box(SURF.wood, i % 3 ? 0x4b3a30 : 0x3e3029, x - w / 2, y0 + h / 2 + 0.35, z, 0.05, h - 0.5, 0.18, { r: 0.01 }); } for (const e of [-1, 1]) for (let i = 0; i < 10; i++) s.box(SURF.wood, i % 3 ? 0x4b3a30 : 0x3e3029, x - w / 2 + 0.12 + i * 0.205, y0 + h / 2 + 0.35, e * d / 2, 0.18, h - 0.5, 0.05, { r: 0.01 });
  s.box(SURF.wood, 0x5a6a62, x - w / 2 - 0.01, y0 + 1.25, 0.55, 0.05, 1.75, 0.8, { r: 0.012 }); s.box(SURF.glow, hdr('#ffbe72', 1.5), x - w / 2, y0 + 1.72, -0.75, 0.03, 0.6, 0.72); for (const z of [-1.13, -0.75, -0.37]) s.box(SURF.wood, 0x241c18, x - w / 2 - 0.03, y0 + 1.72, z, 0.05, 0.72, 0.045); for (const y of [1.38, 1.74, 2.06]) s.box(SURF.wood, 0x241c18, x - w / 2 - 0.03, y0 + y, -0.75, 0.05, 0.045, 0.8); s.box(SURF.snow, WHITE, x - w / 2 - 0.08, y0 + 1.4, -0.75, 0.14, 0.07, 0.84, { r: 0.03 });
  for (const e of [-1, 1]) { s.box(SURF.metal, 0x2c3038, x + e * 0.62, y0 + h + 0.36, 0, 1.5, 0.05, d + 0.7, { rz: -e * 0.42, r: 0.01 }); } for (const e of [-1, 1]) s.add(profile([[-w / 2, 0], [w / 2, 0], [0, 0.5]], 0.05, { front: true, bevel: 0.005 }), SURF.wood, 0x3e3029, { x, y: y0 + h + 0.08, z: e * d / 2 });
  for (let i = 0; i < 12; i++) icicle(s, x - w / 2 - 0.28, y0 + h + 0.03, -1.7 + i * 0.3 + (i % 3) * 0.05, 0.14 + ((i * 37) % 10) * 0.03, 0.025); s.rod(SURF.metal, 0x2a2622, x + 0.4, y0 + h + 1.1, -0.9, 0.07, 1.1, { seg: 8 }); s.box(SURF.metal, 0x2a2622, x + 0.4, y0 + h + 1.7, -0.9, 0.24, 0.04, 0.24);
  s.box(SURF.satin, 0x8d97a5, x - w / 2 - 0.35, y0 + 1.3, 1.95, 0.5, 1.2, 0.4, { r: 0.03 }); s.box(SURF.snow, WHITE, x - w / 2 - 0.35, y0 + 1.95, 1.95, 0.54, 0.14, 0.44, { r: 0.05 }); s.box(SURF.glow, hdr('#ffe0b0', 3), x - w / 2 - 0.16, y0 + 2.4, 0.55, 0.12, 0.09, 0.16);
  // The two slopes in one coat, thick at the eaves, swept off the ridge
  const rows: V3[][] = []; for (let i = 0; i <= 14; i++) { const t = i / 14, zz = (t - 0.5) * (d + 0.9), end = Math.min(1, Math.min(t, 1 - t) * 9), row: V3[] = []; for (let j = 0; j <= 18; j++) { const u = (j / 18) * 2 - 1, q = Math.abs(u), rim = smooth(1, 0.86, q), lump = 0.03 * Math.sin(zz * 2.6 + u * 3) + 0.025 * Math.sin(zz * 5.3 - u * 7); row.push([x + u * 1.42, y0 + h + 0.64 - q * 0.6 + (0.13 + 0.16 * smooth(0, 0.7, q) + lump) * rim * (0.35 + 0.65 * end) - (1 - rim) * 0.06, zz]); } rows.push(row); } s.add(outward(grid(rows), [x, y0, 0]), SURF.snow, WHITE, {}, 70);
}, true, [[4.9, 0.1, 0.55, 2.4], [5.2, -0.6, -0.75, 1.0]]);
/** Colour-light signal with a ladder and a back plate. Green for us. */
export const signalPiece = () => piece((s) => {
  const x = 3.2; s.rod(SURF.metal, 0x8a919d, x, 1.1, 0, 0.075, 6.2, { seg: 8 }); s.box(SURF.concrete, 0x7d818a, x, RAIL_Y - 0.3, 0, 0.7, 0.5, 0.7); for (const e of [-1, 1]) bar(s, SURF.metal, 0x767d8a, [x + e * 0.17, RAIL_Y, -0.5], [x + e * 0.17, 3.5, -0.18], 0.03); for (let i = 0; i < 14; i++) s.box(SURF.metal, 0x767d8a, x, RAIL_Y + 0.3 + i * 0.34, -0.48 + i * 0.021, 0.34, 0.025, 0.025);
  s.box(SURF.satin, 0x0d0f13, x, 3.9, 0.1, 0.66, 1.7, 0.05); s.box(SURF.satin, 0x15181e, x, 3.9, 0.2, 0.34, 1.36, 0.2); for (const [y, c] of [[4.35, 0x12301f], [3.9, 0x3a2a0c], [3.45, 0x2c0c0c]]) { s.add(new THREE.CylinderGeometry(0.14, 0.14, 0.26, 10, 1, true, 1.2, 4.0).rotateX(Math.PI / 2), SURF.satin, 0x0d0f13, { x, y, z: 0.42 }); s.rod(SURF.glass, c, x, y, 0.3, 0.1, 0.03, { axis: 'z', seg: 10 }); }
  s.rod(SURF.glow, hdr('#45ffb0', 5), x, 4.35, 0.32, 0.09, 0.03, { axis: 'z', seg: 12 }); s.box(SURF.snow, WHITE, x, 4.82, 0.16, 0.68, 0.13, 0.34); s.box(SURF.satin, 0xd8dde6, x, 2.4, 0.12, 0.36, 0.36, 0.03); s.box(SURF.satin, 0x15181e, x, 2.4, 0.14, 0.2, 0.05, 0.01); s.box(SURF.satin, 0x8d97a5, x + 0.05, RAIL_Y + 0.5, 0.75, 0.6, 1.3, 0.45); s.box(SURF.snow, WHITE, x + 0.05, RAIL_Y + 1.2, 0.75, 0.64, 0.14, 0.5);
}, true);
/** Slatted fence on the left that keeps the drifts off the line, leaning and broken in places. */
export const fencePiece = () => piece((s) => {
  const r = seeded(14), x = -9.0; for (let k = 0; k < 24; k++) { if (r() < 0.12) continue; const z = -1.6 - k * 3.3, lean = (r() - 0.5) * 0.22 + 0.12, y = -1.75 + (r() - 0.5) * 0.25; for (const e of [-1.5, 1.5]) s.box(SURF.wood, 0x40332a, x, y + 0.75, z + e, 0.1, 1.9, 0.1, { rz: lean }); for (let i = 0; i < 6; i++) { if (r() < 0.1) continue; s.box(SURF.wood, new THREE.Color(0x55443a).multiplyScalar(0.7 + r() * 0.5), x - lean * (0.2 + i * 0.24 - 0.75), y + 0.25 + i * 0.24, z, 0.03, 0.15, 3.25, { rz: lean, rx: (r() - 0.5) * 0.03 }); } s.box(SURF.snow, WHITE, x - lean * 0.72, y + 1.6, z, 0.12, 0.08, 3.1, { rz: lean }); heap(s, x + 0.5, y - 0.35, z, 0.9, 0.55 + r() * 0.5, 1.9); }
});
/** A halt nobody uses at this hour: platform, shelter, two lamps. Goes past in two seconds. */
export const haltPiece = () => piece((s) => {
  s.plain = false; const x0 = 2.75, x1 = 6.4, z0 = -27, z1 = -53, zc = (z0 + z1) / 2, y = -0.45, xc = (x0 + x1) / 2; s.box(STONE, 0x767b86, xc, y - 0.75, zc, x1 - x0, 1.4, z0 - z1, { r: 0.03 });
  // Slabs along the edge, each a little out of line, a yellow strip, and the snow nobody has cleared behind it
  for (let i = 0; i < 20; i++) { const z = z0 - 0.65 - i * 1.3, k = Math.sin(i * 7.3) * 0.008; s.box(SURF.concrete, i % 3 ? 0xb9bdc6 : 0xa4a9b3, x0 + 0.2 + k, y + k * 0.6, z, 0.5, 0.12, 1.275, { r: 0.02 }); s.box(SURF.satin, 0xc79a24, x0 + 0.62, y + 0.006, z, 0.16, 0.12, 1.29, { r: 0.008 }); }
  { const rows: V3[][] = []; for (let i = 0; i <= 52; i++) { const z = z0 - 0.08 - (i / 52) * (z0 - z1 - 0.16), row: V3[] = []; for (let j = 0; j <= 11; j++) { const t = j / 11, edge = 0.09 * Math.sin(i * 0.9) + 0.06 * Math.sin(i * 2.3 + 1), px = x0 + 0.82 + edge * (1 - t) + t * (x1 - x0 - 0.85), rim = smooth(0, 0.16, Math.min(t, (1 - t) * 1.4)); row.push([px, y + 0.055 + rim * (0.1 + 0.16 * t * t + 0.03 * Math.sin(z * 1.7 + px * 2) + 0.02 * Math.sin(z * 4.1 - px * 3)), z]); } rows.push(row); } s.add(outward(grid(rows), [xc, -9, zc]), SURF.snow, WHITE, {}, 70); }
  const zs = -40, xs = 5.5; for (const e of [-1, 1]) for (const xx of [xs - 0.8, xs + 0.7]) s.box(SURF.wood, 0x3b2d24, xx, y + 1.3, zs + e * 3, 0.13, 2.6, 0.13); for (let i = 0; i < 26; i++) s.box(SURF.wood, i % 4 ? 0x4b3a2e : 0x3c2e25, xs + 0.72, y + 1.15, zs - 3 + i * 0.24, 0.04, 2.1, 0.22, { r: 0.008 }); s.box(SURF.wood, 0x5e4635, xs + 0.4, y + 0.5, zs, 0.45, 0.06, 4.2, { r: 0.012 }); s.box(SURF.glow, hdr('#ffc98a', 0.55), xs + 0.69, y + 1.7, zs, 0.02, 0.7, 2.4);
  s.box(SURF.metal, 0x23272f, xs - 0.15, y + 2.72, zs, 2.5, 0.06, 7.2, { rz: 0.12, r: 0.01 }); s.base = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(xs - 0.15, y + 2.77, zs); snowRoof(s, 0, 0, 0, 7.1, 2.5, 0.26, 9, 0.12); s.base = null; for (let i = 0; i < 16; i++) icicle(s, xs - 1.38, y + 2.55, zs - 3.4 + i * 0.45, 0.12 + ((i * 53) % 9) * 0.035, 0.025);
  for (const z of [z0 - 3, z1 + 3]) { s.rod(SURF.metal, 0x2e4a43, xs + 0.2, y + 1.6, z, 0.05, 3.2, { seg: 8 }); s.rod(SURF.paint, 0x2f5548, xs + 0.2 - 0.5, y + 3.1, z, 0.26, 0.16, { top: 0.07, seg: 14 }); bar(s, SURF.metal, 0x2e4a43, [xs + 0.2, y + 3.0, z], [xs - 0.3, y + 3.2, z], 0.03); s.ball(SURF.glow, hdr('#ffc27a', 3.5), xs - 0.3, y + 3.0, z, 0.09); }
  s.box(SURF.satin, 0xeef0f3, xs - 0.3, y + 1.7, zs + 4.6, 0.05, 0.55, 1.7, { r: 0.01 }); s.box(SURF.satin, 0x1f6a55, xs - 0.33, y + 1.55, zs + 4.6, 0.02, 0.09, 1.7, { r: 0.004 }); for (const [z, w] of [[-0.35, 0.22], [0, 0.22], [0.35, 0.22]]) s.box(SURF.satin, 0x14161b, xs - 0.33, y + 1.78, zs + 4.6 + z, 0.02, 0.2, w, { r: 0.02 }); for (const e of [-1, 1]) s.box(SURF.wood, 0x3b2d24, xs - 0.28, y + 1.0, zs + 4.6 + e * 0.8, 0.08, 2.0, 0.08); s.box(SURF.snow, WHITE, xs - 0.3, y + 2.02, zs + 4.6, 0.14, 0.1, 1.76, { r: 0.04 });
}, true, [[5.2, 2.4, -30, 5], [5.2, 2.4, -50, 5], [5.6, 1.2, -40, 1.6]]);

/** 80 m of riveted through-truss on stone piers. The deck is open: between the sleepers you look down at the river. */
export const bridgePiece = () => piece((s) => {
  const X = 4.3, lo = RAIL_Y - 0.75, hi = 6.35, web = (x: number, y: number, z: number, w: number, h: number, d: number, c: RGB = RED_LEAD) => s.box(SURF.metal, c, x, y, z, w, h, d);
  for (const e of [-1, 1]) {
    // Bottom chord as a plate girder, top chord as a box with a lip, snow on both
    web(e * X, lo, -40, 0.06, 0.95, 80); for (const y of [lo - 0.47, lo + 0.47]) web(e * X, y, -40, 0.42, 0.05, 80); for (let i = 0; i < 40; i++) web(e * (X - 0.12), lo, -1 - i * 2, 0.17, 0.9, 0.03); s.box(SURF.snow, WHITE, e * (X - 0.02), lo + 0.54, -40, 0.36, 0.1, 80);
    web(e * X, hi, -40, 0.4, 0.44, 80); web(e * X, hi + 0.24, -40, 0.54, 0.04, 80); s.box(SURF.snow, WHITE, e * X, hi + 0.33, -40, 0.5, 0.16, 80);
    for (let i = 0; i < 10; i++) {
      const z = -4 - i * 8, y0 = lo + 0.45, y1 = hi - 0.2; for (const k of [-0.16, 0.16]) web(e * X, (y0 + y1) / 2, z + k, 0.3, y1 - y0, 0.035); web(e * X, (y0 + y1) / 2, z, 0.035, y1 - y0, 0.3); for (let j = 0; j < 9; j++) { const y = y0 + 0.5 + j * 0.78; bar(s, SURF.metal, RED_LEAD, [e * (X - 0.15), y, z - 0.15], [e * (X - 0.15), y + 0.6, z + 0.15], 0.02, 0.05); }
      // Two flat ties crossing in every bay, heavier towards the piers, with plates where they meet
      const thick = [0, 1, 4, 5, 8, 9].includes(i) ? 0.2 : 0.13; for (const k of [-0.13, 0.13]) bar(s, SURF.metal, RED_LEAD, [e * X + k, y0 + 0.1, z], [e * X + k, y1 - 0.1, z - 8], 0.03, thick); bar(s, SURF.metal, RED_LEAD, [e * X, y1 - 0.1, z], [e * X, y0 + 0.1, z - 8], 0.03, 0.1);
      for (const [y, up] of [[y0 + 0.28, 1], [y1 - 0.28, -1]]) { s.add(profile([[z - 0.85, y - 0.3 * up], [z + 0.85, y - 0.3 * up], [z + 0.45, y + 0.42 * up], [z - 0.45, y + 0.42 * up]], 0.045, { bevel: 0.006, round: 0.03 }), SURF.metal, 0x6d3e37, { x: e * (X - 0.2) }); for (let j = 0; j < 7; j++) s.box(SURF.metal, 0x7d4a42, e * (X - 0.235), y - 0.2 * up, z - 0.7 + j * 0.233, 0.03, 0.05, 0.05); }
      if (i % 2) { s.box(SURF.satin, 0x1b1d22, e * (X - 0.28), 3.2, z, 0.1, 0.36, 0.3); s.box(SURF.glow, hdr('#ff3a2a', 4), e * (X - 0.34), 3.2, z, 0.04, 0.24, 0.2); }
      s.box(SURF.snow, WHITE, e * (X - 0.2), y0 + 0.78, z, 0.14, 0.07, 0.9);
    }
    // Walkway of gratings with a rope of a handrail, half of it under snow
    for (let i = 0; i < 40; i++) { s.box(SURF.metal, 0x3b404a, e * 3.35, RAIL_Y - 0.22, -1 - i * 2, 0.95, 0.05, 1.94); if (i % 2) heap(s, e * 3.5, RAIL_Y - 0.22, -1 - i * 2, 0.4, 0.12, 1.3); s.box(SURF.metal, IRON, e * 3.9, RAIL_Y + 0.3, -1 - i * 2, 0.04, 1.05, 0.04); } for (const y of [0.42, 0.8]) web(e * 3.9, RAIL_Y + y, -40, 0.03, 0.03, 80, IRON);
    web(e * 0.78, RAIL_Y - 0.5, -40, 0.22, 0.62, 80, 0x3d424e);
  }
  for (let i = 0; i < 20; i++) { web(0, RAIL_Y - 0.72, -2 - i * 4, 8.4, 0.42, 0.24, 0x3d424e); if (i % 2) bar(s, SURF.metal, 0x3d424e, [-4.1, lo - 0.3, -2 - i * 4], [4.1, lo - 0.3, -6 - i * 4], 0.12, 0.04); }
  for (let i = 0; i < 10; i++) { const z = -4 - i * 8; for (const y of [hi - 0.1, hi - 0.62]) web(0, y, z, 8.5, 0.07, 0.16); for (let j = 0; j < 10; j++) bar(s, SURF.metal, RED_LEAD, [-4.1 + j * 0.82, hi - 0.62, z], [-4.1 + (j + 1) * 0.82 - 0.41 * 0, j % 2 ? hi - 0.62 : hi - 0.1, z], 0.04, 0.03); for (const e of [-1, 1]) bar(s, SURF.metal, RED_LEAD, [e * 4.2, hi - 1.5, z], [e * 3.1, hi - 0.6, z], 0.09, 0.05); bar(s, SURF.metal, RED_LEAD, [-4.2, hi, z], [4.2, hi, z - 8], 0.09, 0.05); bar(s, SURF.metal, RED_LEAD, [4.2, hi, z], [-4.2, hi, z - 8], 0.09, 0.05); s.box(SURF.snow, WHITE, 0, hi - 0.02, z, 8.2, 0.1, 0.18); if (i % 3 === 1) for (let j = 0; j < 7; j++) icicle(s, -3 + j + (j % 2) * 0.3, hi - 0.65, z, 0.2 + ((j * 29) % 7) * 0.06); }
  bar(s, SURF.metal, 0x5a4038, [0, 5.0, 0], [0, 5.0, -80], 0.024); bar(s, SURF.metal, 0x20242b, [0.1, 5.5, 0], [0.1, 5.5, -80], 0.022);
  // Piers: tall tapered stone with a footing that splits the ice
  for (const z of [-20, -60]) {
    s.add(tube([[-96, 5.6, 3.6], [-80, 5.0, 3.0], [-79, 4.5, 2.6], [-40, 3.9, 2.1], [-6.2, 3.35, 1.7], [-6.0, 4.0, 2.2], [-5.1, 4.0, 2.2], [-5.0, 4.7, 1.5], [-2.75, 4.7, 1.3]] as Ring[], { seg: 20, square: 7, smooth: 1 }), STONE, 0x7b8290, { z }, 35); s.box(SURF.snow, WHITE, 0, -5.02, z, 7.9, 0.2, 4.2); for (const e of [-1, 1]) s.box(SURF.metal, 0x2b2f37, e * X, lo - 0.75, z, 0.6, 0.5, 1.4); heap(s, 0, -80.5, z, 6.5, 1.6, 5);
  }
});

/** 80 m of old brick tunnel: ribs, cables on brackets, a walkway, lamps every 10 m from side to side, refuges, ice in the roof. */
export const tunnelPiece = () => piece((s) => {
  const arch = (r: number, z: number, d: number, surf: Surf, c: RGB, n = 18) => { const rows: V3[][] = [z, z - d].map((q) => [[r, -2.2], ...Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.cos(a) * r, 1.1 + Math.sin(a) * r]; }), [-r, -2.2]].map(([x, y]) => [x, y, q] as V3)); s.add(grid(rows), surf, c, {}, 60); };
  for (let i = 0; i < 8; i++) arch(4.9, -i * 10, 10, STONE, 0x6f6a68); // In short lengths, so the lamps have points to light
  const rib = (z: number) => { const n = 16, ring = (r: number, q: number) => [[r, -2.2], ...Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.cos(a) * r, 1.1 + Math.sin(a) * r]; }), [-r, -2.2]].map(([x, y]) => [x, y, q] as V3); s.add(grid([ring(4.92, z), ring(4.6, z - 0.06), ring(4.6, z - 0.5), ring(4.92, z - 0.56)]), SURF.concrete, 0x77767a, {}, 30); };
  for (let i = 0; i < 16; i++) rib(-2.2 - i * 5);
  const r = seeded(5);
  for (const e of [-1, 1]) {
    s.box(SURF.concrete, 0x55565c, e * 4.15, -1.5, -40, 1.3, 0.6, 80); s.box(SURF.concrete, 0x6a6b72, e * 3.52, -1.24, -40, 0.12, 0.12, 80);
    for (let i = 0; i < 16; i++) { const z = -i * 5 - 0.1; s.box(SURF.metal, 0x2c2c30, e * 4.62, 2.75, z, 0.24, 0.62, 0.06); [2.52, 2.72, 2.92, 3.02].forEach((y, k) => wire(s, [e * (4.52 - (k % 2) * 0.06), y, z], [e * (4.52 - (k % 2) * 0.06), y, z - 5], 0.05 + k * 0.02, [0.07, 0.05, 0.06, 0.03][k], 3)); }
    s.rod(SURF.metal, 0x5b3a30, e * 4.6, 0.1, -40, 0.09, 80, { axis: 'z', seg: 8 });
    for (let i = 0; i < 4; i++) { const z = -5 - i * 20 - (e > 0 ? 10 : 0); s.box(SURF.metal, 0x1d1e22, e * 4.62, 1.75, z, 0.2, 0.34, 1.7); s.box(SURF.glow, hdr('#ffb35a', 5), e * 4.5, 1.75, z, 0.08, 0.16, 1.46); for (let k = 0; k < 5; k++) s.box(SURF.metal, 0x1d1e22, e * 4.44, 1.75, z - 0.66 + k * 0.33, 0.02, 0.24, 0.02); }
    for (const z of [-32, -72]) { s.box(SURF.rubber, 0x030304, e * 4.86, -0.15, z + (e > 0 ? 4 : 0), 0.12, 2.1, 1.3); s.box(SURF.satin, 0xc9ccd2, e * 4.78, 1.15, z + (e > 0 ? 4 : 0), 0.05, 0.26, 1.1); s.box(SURF.satin, 0x1f6a55, e * 4.74, 1.15, z + (e > 0 ? 4 : 0), 0.02, 0.1, 0.7); }
  }
  for (let i = 0; i < 22; i++) { const a = 0.9 + r() * 1.34, z = -r() * 80; for (let k = 0; k < 4; k++) icicle(s, Math.cos(a) * 4.7 + r() * 0.3, 1.1 + Math.sin(a) * 4.75, z + k * 0.2, 0.15 + r() * 0.5, 0.04); }
  bar(s, SURF.metal, 0x5a4038, [0, 5.0, 0], [0, 5.0, -80], 0.024); for (let i = 0; i < 8; i++) { bar(s, SURF.metal, 0x4a4d55, [0, 5.02, -5 - i * 10], [1.4, 5.55, -5 - i * 10], 0.04); stack(s, [1.0, 5.4, -5 - i * 10], [1.2, 5.48, -5 - i * 10]); }
});

/** Mouth of a tunnel, facing +z: cut stone, a ring of wedge stones, buttresses, a parapet under snow, icicles. */
export const portalPiece = () => piece((s) => {
  s.plain = false; const shape = new THREE.Shape(); shape.moveTo(-10.5, -3); shape.lineTo(10.5, -3); shape.lineTo(10.0, 9.2); shape.lineTo(-10.0, 9.2); shape.closePath();
  const hole = new THREE.Path(); hole.moveTo(-4.75, -3); hole.lineTo(-4.75, 1.1); hole.absarc(0, 1.1, 4.75, Math.PI, 0, true); hole.lineTo(4.75, -3); hole.closePath(); shape.holes.push(hole);
  const face = new THREE.ExtrudeGeometry(shape, { depth: 1.8, bevelEnabled: false, curveSegments: 20 }); face.deleteAttribute('uv'); face.translate(0, 0, -0.3); s.add(face, STONE, 0x7c8290);
  const n = 21; for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI, key = i === n >> 1, r = key ? 5.5 : 5.28, w = (Math.PI * 5.2) / n - 0.03; s.box(SURF.concrete, new THREE.Color(0x949aa8).multiplyScalar(0.82 + ((i * 37) % 10) * 0.035), Math.cos(a) * r, 1.1 + Math.sin(a) * r, 1.5, key ? 1.5 : 1.05, w, key ? 0.7 : 0.46, { rz: a, r: 0.04 }); } for (const e of [-1, 1]) for (let i = 0; i < 6; i++) s.box(SURF.concrete, new THREE.Color(0x949aa8).multiplyScalar(0.84 + (i % 3) * 0.06), e * (5.2 + (i % 2) * 0.12), -2.2 + i * 0.6 + 0.02, 1.5, 1.0 + (i % 2) * 0.24, 0.56, 0.46, { r: 0.04 });
  for (const e of [-1, 1]) { s.add(tube([[-3, 1.0, 1.1], [7.6, 0.8, 0.75], [7.7, 1.0, 0.95], [8.1, 1.0, 0.95]] as Ring[], { seg: 16, square: 8, smooth: 1 }), STONE, 0x848a98, { x: e * 8.1, z: 1.7 }, 35); s.box(SURF.snow, WHITE, e * 8.1, 8.2, 1.7, 1.9, 0.3, 1.8, { r: 0.13 }); s.add(profile([[-13, -3], [1.4, -3], [1.4, 8], [-1.5, 8]], 0.9, { bevel: 0.04 }), STONE, 0x6f7583, { x: e * 10.2, z: 0 }); s.box(SURF.satin, 0x1b1d22, e * 6.55, 3.4, 1.62, 0.36, 0.7, 0.24, { r: 0.04 }); s.box(SURF.glow, hdr('#ff3a2a', 5), e * 6.55, 3.4, 1.78, 0.22, 0.46, 0.06, { r: 0.02 }); }
  s.box(SURF.concrete, 0x9aa0ae, 0, 8.35, 1.35, 20.4, 0.36, 1.1, { r: 0.05 }); for (let i = 0; i < 26; i++) s.box(SURF.concrete, 0x8a909e, -9.6 + i * 0.768, 8.02, 1.62, 0.32, 0.34, 0.4, { r: 0.03 }); s.box(STONE, 0x7c8290, 0, 9.05, 1.0, 20, 1.1, 0.9, { r: 0.04 }); s.box(SURF.concrete, 0x9aa0ae, 0, 9.68, 1.0, 20.4, 0.22, 1.2, { r: 0.05 }); s.add(tube([[-10.2, 0.2, 0.5], [-9.6, 0.42, 0.75], [-3, 0.5, 0.8], [3, 0.42, 0.75], [9.4, 0.5, 0.8], [10.2, 0.2, 0.5]] as Ring[], { seg: 12, folds: 0.05 }), SURF.snow, WHITE, { y: 9.85, z: 0.95, rz: -Math.PI / 2 }, 80);
  s.box(SURF.concrete, 0xa7adb9, 0, 7.3, 1.56, 4.2, 0.95, 0.2, { r: 0.04 }); s.box(SURF.concrete, 0x5f6572, 0, 7.3, 1.665, 3.9, 0.7, 0.03, { r: 0.01 }); for (let i = 0; i < 6; i++) s.box(SURF.concrete, 0xb9bec9, -1.45 + i * 0.58, 7.3, 1.69, 0.32, 0.4, 0.03, { r: 0.05 });
  const r = seeded(19); for (let i = 0; i < 46; i++) { const a = 0.35 + r() * 2.44; icicle(s, Math.cos(a) * 4.76, 1.1 + Math.sin(a) * 4.76, 0.3 + r() * 1.1, 0.2 + r() * r() * 1.5, 0.03 + r() * 0.05); } for (let i = 0; i < 40; i++) icicle(s, -9.8 + r() * 19.6, 8.16, 1.86, 0.15 + r() * r() * 1.0, 0.04); for (let i = 0; i < 10; i++) { const e = i % 2 ? 1 : -1; heap(s, e * (6 + r() * 4.5), -2.2, 2 + r() * 1.5, 1.2 + r(), 0.7 + r() * 0.9, 1.1 + r()); }
}, true);

// ================================================================================================================
// The carriages. A piece of joinery is made once as an Assembly and stamped into a Room as often as needed.
// ================================================================================================================
/** Inside of the wall, and the solid roof. The vault curves from CORNICE at the walls up to just under it. */
export const HALF = 2.3, ROOF = 2.95, BAYS = 8, BAY_LEN = CAR_LENGTH / BAYS;
const CORNICE = 2.44, vaultY = (x: number) => CORNICE + 0.47 * Math.sqrt(Math.max(0, 1 - (x / HALF) ** 2));
/** High-gloss enamel, and dark varnished mouldings. */
const LACQUER: Surf = [0.2, 0.02, 0, 1.5], VARNISH: Surf = timber('mahogany', 'varnish', 1.2), BRASS: Surf = [0.24, 1, 0, 1.7], ENAMEL: Surf = [0.4, 0.1, 0, 1.1], LINEN: Surf = woven('plain'), PAPER: Surf = SURF.ripstop;
const GOLD = 0xb58a4a, DIM_GOLD = 0x8a6a3c;

export interface Palette { kind: Kind; wood: RGB; dark: RGB; lacquer: RGB; ceiling: RGB; seat: RGB; curtain: RGB; tie: RGB; blind: RGB; lamp: string; motif: 'lozenge' | 'lines' | 'fan'; carpet: [string, string, string] }
export const PALETTES: Record<'lounge' | 'coach' | 'dining', Palette> = {
  lounge: { kind: 'walnut', wood: 0x573a28, dark: 0x3a1f12, lacquer: 0x0f3328, ceiling: 0xb7a37c, seat: 0x6a1019, curtain: 0x5a0f17, tie: 0xb58a4a, blind: 0xcdbf9f, lamp: '#ffc98c', motif: 'lozenge', carpet: ['#4d1016', '#b08a4a', '#1f3a30'] },
  coach: { kind: 'oak', wood: 0x94693c, dark: 0x40281a, lacquer: 0x0d2a38, ceiling: 0x8c9a98, seat: 0x142c55, curtain: 0x17434a, tie: 0xc9c0ab, blind: 0xbfc4bd, lamp: '#ffd9ac', motif: 'lines', carpet: ['#14233f', '#9fa9ae', '#7a5a2c'] },
  dining: { kind: 'mahogany', wood: 0x74301c, dark: 0x2c0f0a, lacquer: 0x240608, ceiling: 0x5a2018, seat: 0x5c1218, curtain: 0x7a4a16, tie: 0xb58a4a, blind: 0xcdb98f, lamp: '#ffb26b', motif: 'fan', carpet: ['#1a1214', '#a87a38', '#5c141a'] },
};

/** Swings with the train: x is the lean of the carriage in metres at arm's length, y the time, z how lively it is. */
export const SWAY = { value: new THREE.Vector3(0, 0, 0.012) };
function swayMaterial(climate: Climate): THREE.MeshStandardMaterial {
  const m = modelMaterial(climate), paint = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    paint.call(m, s, r); s.uniforms.uSway = SWAY;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 sway; uniform vec3 uSway;')
      .replace('#include <project_vertex>', 'transformed.x += sway.x * (uSway.x + sin(uSway.y * 2.1 + sway.y) * uSway.z); transformed.z += sway.x * (sin(uSway.y * 1.6 + sway.y * 1.7) + 0.5 * sin(uSway.y * 4.3 + sway.y)) * uSway.z * 0.7;\n#include <project_vertex>');
  };
  m.customProgramCacheKey = () => 'model sway'; m.side = THREE.DoubleSide;
  return m;
}

/** Turns a drawn pattern into pile: every tuft is one colour, lit from above and dark where it meets the next. `n` tufts across. */
function tufted(c: HTMLCanvasElement, g: CanvasRenderingContext2D, n: number, seed: number) {
  const W = c.width, H = c.height, t = W / n, img = g.getImageData(0, 0, W, H), d = img.data, from = d.slice(), r = seeded(seed), tone = Float32Array.from({ length: n * n }, () => 0.72 + r() * 0.5);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = Math.min(n - 1, Math.floor(x / t)), b = Math.min(n - 1, Math.floor(y / t)), q = (Math.floor((b + 0.5) * t) * W + Math.floor((a + 0.5) * t)) * 4, i = (y * W + x) * 4, u = x / t - a - 0.5, v = y / t - b - 0.5, k = tone[b * n + a] * (1.16 - (u * u + v * v) * 1.5 - v * 0.2);
    for (let e = 0; e < 3; e++) d[i + e] = from[q + e] * k;
  }
  g.putImageData(img, 0, 0);
}
/** Woven runner with a key border. Runs the length of the aisle; one repeat is as long as it is wide. */
function runner([field, line, accent]: Palette['carpet'], motif: Palette['motif']): THREE.Texture {
  const S = 256, k0 = DETAIL.lite ? 1 : 4, [c, g] = canvas(S * k0, S * k0), r = seeded(6); g.scale(k0, k0); g.fillStyle = field; g.fillRect(0, 0, S, S);
  g.fillStyle = accent; g.fillRect(12, 0, 34, S); g.fillRect(S - 46, 0, 34, S); g.fillStyle = line; for (const x of [10, 45, S - 47, S - 12]) g.fillRect(x, 0, 2.5, S); g.lineWidth = 2.6; g.strokeStyle = line;
  for (let k = 0; k < 8; k++) for (const m of [0, 1]) { const y = k * 32, X = (v: number) => (m ? S - v : v); g.beginPath(); g.moveTo(X(17), y); g.lineTo(X(17), y + 25); g.lineTo(X(39), y + 25); g.lineTo(X(39), y + 7); g.lineTo(X(26), y + 7); g.lineTo(X(26), y + 17); g.lineTo(X(32), y + 17); g.stroke(); }
  g.lineWidth = 2; const mid = S / 2;
  if (motif === 'lozenge') for (let k = 0; k < 2; k++) { const y = k * 128 + 64; for (const q of [46, 34, 14]) { g.strokeStyle = q === 34 ? accent : line; g.beginPath(); g.moveTo(mid, y - q * 1.25); g.lineTo(mid + q, y); g.lineTo(mid, y + q * 1.25); g.lineTo(mid - q, y); g.closePath(); g.stroke(); } g.fillStyle = line; g.beginPath(); g.arc(mid, y, 4, 0, 7); g.arc(mid, y + 64, 3, 0, 7); g.fill(); }
  else if (motif === 'lines') { g.globalAlpha = 0.55; for (let k = 0; k < 8; k++) for (let j = -2; j <= 2; j++) { g.strokeStyle = (k + j) % 3 ? line : accent; g.beginPath(); g.moveTo(mid + j * 24 - 8, k * 32 + (j & 1) * 16 + 4); g.lineTo(mid + j * 24 + 8, k * 32 + (j & 1) * 16 + 20); g.stroke(); } g.globalAlpha = 1; }
  else for (let k = 0; k < 5; k++) for (let j = -2; j <= 2; j++) { const x = mid + j * 32 + (k % 2) * 16 - 8, y = k * 64; g.strokeStyle = k % 2 ? line : accent; for (const q of [28, 20, 12]) { g.beginPath(); g.arc(x, y, q, 0, Math.PI); g.stroke(); } }
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.6 ? 'rgba(0,0,0,.16)' : 'rgba(255,240,220,.05)'; g.fillRect(r() * S, r() * S, 1.4, 2.6); } g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(mid - 38, 0, 76, S); // Walked on for years
  if (!DETAIL.lite) tufted(c, g, 340, 7);
  return texture(c);
}
function field([base, line, accent]: Palette['carpet']): THREE.Texture {
  const k = DETAIL.lite ? 1 : 4, [c, g] = canvas(128 * k, 128 * k), r = seeded(2); g.scale(k, k); g.fillStyle = base; g.fillRect(0, 0, 128, 128); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.globalAlpha = 0.45; g.fillStyle = (x + y) % 2 ? line : accent; const px = x * 32 + (y % 2) * 16, py = y * 32; g.beginPath(); g.moveTo(px + 16, py + 9); g.lineTo(px + 20, py + 16); g.lineTo(px + 16, py + 23); g.lineTo(px + 12, py + 16); g.fill(); } g.globalAlpha = 1;
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.6 ? 'rgba(0,0,0,.2)' : 'rgba(255,240,220,.05)'; g.fillRect(r() * 128, r() * 128, 1.2, 2.2); }
  if (!DETAIL.lite) tufted(c, g, 176, 3);
  return texture(c);
}
function netting(): THREE.Texture { const [c, g] = canvas(128, 128); g.clearRect(0, 0, 128, 128); g.strokeStyle = '#8a7a5c'; g.lineWidth = 7; for (const [a, b, d, e] of [[0, 0, 128, 128], [128, 0, 0, 128]]) { g.beginPath(); g.moveTo(a - (d - a) * 0.1, b - (e - b) * 0.1); g.lineTo(d + (d - a) * 0.1, e + (e - b) * 0.1); g.stroke(); } g.fillStyle = '#a3916e'; for (const [x, y] of [[64, 64], [0, 0], [128, 0], [0, 128], [128, 128]]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } return texture(c); }
/** Dark green marble with white veins. */
function marble(): THREE.Texture {
  const [c, g] = canvas(512, 256), r = seeded(33); g.fillStyle = '#12211c'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,74,60' : '6,12,10'},${r() * 0.3})`; g.beginPath(); g.ellipse(r() * 512, r() * 256, 8 + r() * 50, 4 + r() * 22, r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(214,226,214,${0.08 + r() * 0.5})`; g.lineWidth = 0.4 + r() * r() * 2.6; g.beginPath(); let x = r() * 512, y = r() * 256, a = 0.5 + r() * 0.6; g.moveTo(x, y); for (let k = 0; k < 26; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 12; y += Math.sin(a) * 12; g.lineTo(x, y); } g.stroke(); }
  return texture(c);
}
/** Chequer plate, worn smooth where people walk. */
function chequer(): { map: THREE.Texture; bump: THREE.Texture } {
  const [a, m] = canvas(256, 256), [b, h] = canvas(256, 256), r = seeded(40); m.fillStyle = '#8b8d92'; m.fillRect(0, 0, 256, 256); h.fillStyle = '#404040'; h.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const px = x * 32 + 16, py = y * 32 + 16, t = (x + y) % 2 ? 0.785 : -0.785; for (const [g, f] of [[h, '#e0e0e0'], [m, 'rgba(205,205,210,.4)']] as const) { g.save(); g.translate(px, py); g.rotate(t); g.fillStyle = f; g.beginPath(); g.ellipse(0, 0, 13, 4, 0, 0, 7); g.fill(); g.restore(); } }
  for (let i = 0; i < 500; i++) { m.fillStyle = `rgba(${r() < 0.75 ? '22,20,20' : '120,72,44'},${r() * 0.16})`; m.fillRect(r() * 256, r() * 256, 2 + r() * 30, 1 + r() * 10); }
  return { map: texture(a), bump: texture(b, false) };
}

/** Pictures on the walls: maps, prints, notices. Four across and two down; [0] is the menu. */
export const PRINT = (i: number): [number, number, number, number] => [(i % 4) / 4 + 0.002, 1 - (Math.floor(i / 4) + 1) / 2 + 0.003, ((i % 4) + 1) / 4 - 0.002, 1 - Math.floor(i / 4) / 2 - 0.003];
function prints(): THREE.Texture {
  const W = 256, H = 340, [c, g] = canvas(W * 4, H * 2), r = seeded(8), tex = texture(c, true, false);
  const hills = (y: number, amp: number, color: string, seed: number, snow = false) => { const q = seeded(seed), pts: [number, number][] = [[0, y]]; for (let x = 0; x <= W; x += 16) pts.push([x, y - amp * (0.3 + q() * 0.7) * (0.5 + 0.5 * Math.sin((x / W) * 3.14))]); g.fillStyle = color; g.beginPath(); g.moveTo(0, H); for (const [x, v] of pts) g.lineTo(x, v); g.lineTo(W, H); g.fill(); if (snow) { g.fillStyle = '#eef0ea'; for (let i = 2; i < pts.length - 1; i++) if (pts[i][1] < pts[i - 1][1] && pts[i][1] < pts[i + 1][1]) { const [x, v] = pts[i]; g.beginPath(); g.moveTo(x, v); g.lineTo(x + 11, v + 17); g.lineTo(x + 4, v + 13); g.lineTo(x - 2, v + 21); g.lineTo(x - 10, v + 16); g.fill(); } } };
  const text = (t: string, x: number, y: number, size: number, color: string, font = LATIN, align: CanvasTextAlign = 'center', weight = 700) => { g.font = `${weight} ${size}px ${font}`; g.textAlign = align; g.fillStyle = color; g.fillText(t, x, y); };
  const cells: (() => void)[] = [
    () => { g.fillStyle = '#17211d'; g.fillRect(0, 0, W, H); g.strokeStyle = '#b58a4a'; g.lineWidth = 2; g.strokeRect(10, 10, W - 20, H - 20); text('お品書き', W / 2, 48, 30, '#f0dfb8', JP); text('TONIGHT', W / 2, 72, 15, '#b58a4a'); [['鮭の塩焼き', 'Salmon', '18'], ['ビーフシチュー', 'Beef stew', '21'], ['きのこ鍋', 'Mushroom pot', '16'], ['月見そば', 'Moon soba', '12'], ['珈琲', 'Coffee', '5']].forEach(([jp, en, p], i) => { const y = 112 + i * 42; text(jp, 24, y, 19, '#efe6d2', JP, 'left', 600); text(en, 24, y + 16, 12, '#a89c80', LATIN, 'left', 500); text(p, W - 24, y + 4, 17, '#e0b35a', LATIN, 'right'); }); },
    () => { const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, '#1c3557'); s.addColorStop(0.7, '#d98a5a'); g.fillStyle = s; g.fillRect(0, 0, W, H); g.fillStyle = '#f3e4c4'; g.beginPath(); g.arc(168, 96, 30, 0, 7); g.fill(); hills(210, 120, '#31507a', 3, true); hills(250, 60, '#1f3854', 5); hills(290, 36, '#10202f', 9); text('雪の北へ', W / 2, 44, 28, '#f6ecd6', JP); text('NORTH BY NIGHT', W / 2, H - 20, 17, '#f6ecd6'); },
    () => { g.fillStyle = '#e6dcc3'; g.fillRect(0, 0, W, H); text('路線図', W / 2, 36, 24, '#2b2a26', JP); g.lineWidth = 5; g.strokeStyle = '#7c1a20'; g.beginPath(); g.moveTo(60, 300); g.bezierCurveTo(70, 210, 190, 230, 170, 150); g.bezierCurveTo(160, 110, 90, 120, 110, 66); g.stroke(); [[60, 300, '新東京'], [104, 226, '黒瀬'], [172, 170, '白銀'], [134, 112, '峠'], [110, 66, '北岬']].forEach(([x, y, t]) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(+x, +y, 7, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = '#2b2a26'; g.stroke(); text(String(t), +x + 14, +y + 5, 14, '#2b2a26', JP, 'left', 600); }); g.strokeStyle = 'rgba(40,70,110,.35)'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 190); g.bezierCurveTo(90, 160, 140, 260, W, 210); g.stroke(); },
    () => { g.fillStyle = '#efe7d6'; g.fillRect(0, 0, W, H); hills(300, 170, '#aebfcb', 21, true); hills(320, 90, '#5d7d8c', 22); for (let i = 0; i < 12; i++) { const x = 14 + i * 21 + r() * 8, h = 40 + r() * 56; g.fillStyle = '#22403c'; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x, 322 - h + k * h * 0.2); g.lineTo(x + 6 + k * 3, 322 - h + (k + 1.6) * h * 0.2); g.lineTo(x - 6 - k * 3, 322 - h + (k + 1.6) * h * 0.2); g.fill(); } } g.fillStyle = '#a02a22'; g.fillRect(W - 40, 24, 22, 60); text('雪', W - 29, 48, 18, '#f3ead8', JP); text('嶺', W - 29, 74, 18, '#f3ead8', JP); },
    () => { g.fillStyle = '#122b3a'; g.fillRect(0, 0, W, H); g.strokeStyle = '#c9b37a'; g.lineWidth = 3; for (let i = 0; i < 13; i++) { const a = Math.PI + (i / 12) * Math.PI; g.beginPath(); g.moveTo(W / 2, 214); g.lineTo(W / 2 + Math.cos(a) * 170, 214 + Math.sin(a) * 170); g.stroke(); } g.fillStyle = '#c9b37a'; g.beginPath(); g.moveTo(70, 296); g.lineTo(98, 150); g.quadraticCurveTo(128, 118, 158, 150); g.lineTo(186, 296); g.fill(); g.fillStyle = '#122b3a'; g.fillRect(106, 158, 44, 24); g.fillStyle = '#f7eccb'; g.beginPath(); g.arc(128, 222, 13, 0, 7); g.fill(); text('夜行', W / 2, 44, 30, '#f0e2b8', JP); text('NIGHTLINE', W / 2, H - 16, 20, '#f0e2b8'); },
    () => { g.fillStyle = '#f4f6fa'; g.fillRect(0, 0, W, H); g.fillStyle = '#1f55c8'; g.fillRect(0, 0, W, 70); text('ORISON', W / 2, 46, 30, '#ffffff'); text('安全のために', W / 2, 116, 24, '#1f55c8', JP); text('FOR YOUR SAFETY', W / 2, 140, 15, '#58677f'); g.strokeStyle = '#1f55c8'; g.lineWidth = 7; g.beginPath(); g.arc(W / 2, 214, 40, 0, 7); g.moveTo(W / 2, 190); g.lineTo(W / 2, 222); g.stroke(); g.fillStyle = '#1f55c8'; g.fillRect(W / 2 - 4, 230, 8, 8); text('Please keep your seat.', W / 2, 294, 16, '#2a3648', LATIN, 'center', 500); text('We are already here.', W / 2, 316, 16, '#2a3648', LATIN, 'center', 500); },
    () => { g.fillStyle = '#d8cdb4'; g.fillRect(0, 0, W, H); g.fillStyle = '#3c3428'; g.fillRect(16, 16, W - 32, H - 32); const s = g.createLinearGradient(0, 20, 0, 320); s.addColorStop(0, '#8d8470'); s.addColorStop(1, '#3a342a'); g.fillStyle = s; g.fillRect(20, 20, W - 40, H - 40); hillsClip(); },
    () => { g.fillStyle = '#f2ead6'; g.fillRect(0, 0, W, H); text('非常口', W / 2, 60, 34, '#1b6e4a', JP); text('EMERGENCY', W / 2, 90, 20, '#1b6e4a'); g.fillStyle = '#1b6e4a'; g.fillRect(36, 112, W - 72, 120); g.strokeStyle = '#f2ead6'; g.lineWidth = 6; g.strokeRect(58, 128, 60, 90); g.beginPath(); g.moveTo(134, 172); g.lineTo(196, 172); g.moveTo(176, 152); g.lineTo(198, 172); g.lineTo(176, 192); g.stroke(); for (let i = 0; i < 4; i++) { g.fillStyle = '#6b6555'; g.fillRect(36, 254 + i * 16, 184 - i * 22, 5); } },
  ];
  function hillsClip() { g.save(); g.beginPath(); g.rect(20, 20, W - 40, H - 40); g.clip(); hills(230, 110, '#6b6352', 41); hills(270, 40, '#4b4438', 42); g.fillStyle = '#241f18'; g.fillRect(30, 236, 150, 36); g.fillRect(150, 214, 34, 58); for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(46 + i * 30, 274, 10, 0, 7); g.fill(); } g.fillStyle = 'rgba(235,228,210,.5)'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(166 - i * 20, 196 - i * 8, 9 + i * 4, 0, 7); g.fill(); } g.restore(); text('1936', W - 50, H - 26, 14, '#d8cdb4'); }
  const draw = () => { cells.forEach((f, i) => { g.save(); g.translate((i % 4) * W, Math.floor(i / 4) * H); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.textBaseline = 'alphabetic'; f(); g.restore(); }); tex.needsUpdate = true; };
  draw(); void document.fonts?.load(`700 20px "Chakra Petch"`).then(draw);
  return tex;
}

/** What only the train is made of. Everything else comes from the shared palette. */
export function carriageMaterials(mats: Materials, climate: Climate) {
  const plate = chequer(), std = ({ surf, ...o }: THREE.MeshStandardMaterialParameters & { surf: number }) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, ...o }); m.userData.surf = surf; return m; };
  const cloth = (k: keyof typeof PALETTES) => ({ runner: std({ map: runner(PALETTES[k].carpet, PALETTES[k].motif), surf: 0.95, roughness: 0.96, envMapIntensity: 0.3 }), field: std({ map: field(PALETTES[k].carpet), surf: 0.95, roughness: 0.96, envMapIntensity: 0.3 }) });
  return {
    model: mats.model, sway: swayMaterial(climate), prints: std({ map: prints(), surf: 0.85, roughness: 0.22, envMapIntensity: 0.8 }), marble: std({ map: marble(), surf: 0.93, roughness: 0.1, envMapIntensity: 1.3 }),
    net: std({ map: netting(), surf: 0.95, roughness: 0.9, side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true }), plate: std({ surf: 0.38, map: plate.map, bumpMap: plate.bump, bumpScale: 1.6, roughness: 0.4, metalness: 0.75 }),
    lounge: cloth('lounge'), coach: cloth('coach'), dining: cloth('dining'),
    /** Lamp glass. Unlike other glowing parts it fades with the power. */
    fixture: new THREE.MeshBasicMaterial({ vertexColors: true }),
    /** Light lying on a surface, by corner colours. Fades with the power as well. */
    wash: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  };
}
export type CarMats = ReturnType<typeof carriageMaterials>;

/** Corner colours for a shape that had none. */
const dye = (g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => THREE.Color) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) f(p.getX(i), p.getY(i), p.getZ(i)).toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };

/** Part of a carriage: sculpted shapes, textured boards, hanging cloth and lamp glass that belong together. */
export class Assembly {
  s = new Sculpt();
  readonly made = new Map<THREE.Material, THREE.BufferGeometry[]>();
  constructor(readonly m: CarMats) {}
  put(mat: THREE.Material, g: THREE.BufferGeometry) { const l = this.made.get(mat); if (l) l.push(g); else this.made.set(mat, [g]); return this; }
  private textured(mat: THREE.Material, g: THREE.BufferGeometry, color: RGB, at: Place) {
    const f = g.index ? g.toNonIndexed() : g, c = new THREE.Color(color); f.applyMatrix4(place(at)); if (this.s.base) f.applyMatrix4(this.s.base);
    const kind = mat.userData.surf as number | undefined; if (kind !== undefined) { const q = new Float32Array(f.attributes.position.count * 4); for (let i = 0; i < q.length; i += 4) q[i] = kind; f.setAttribute('surf', new THREE.BufferAttribute(q, 4)); } // So a bullet knows wood from cloth
    return this.put(mat, dye(f, () => c));
  }
  /** Any shape that brings its own texture coordinates. */
  shape(mat: THREE.Material, g: THREE.BufferGeometry, color: RGB, at: Place = {}) { if (!g.attributes.normal) g.computeVertexNormals(); return this.textured(mat, g, color, at); }
  /** Textured box; `tile` is metres per repeat. */
  board(mat: THREE.Material, color: RGB, x: number, y: number, z: number, w: number, h: number, d: number, o: Place & { tile?: number; shift?: number } = {}) {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, t = o.tile ?? 1.4, k = o.shift ?? x * 0.37 + y; for (let f = 0; f < 6; f++) { const fw = f < 2 ? d : w, fh = f === 2 || f === 3 ? d : h; for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, ((uv.getX(i) - 0.5) * fw) / t + k, (uv.getY(i) * fh) / t); }
    return this.textured(mat, g, color, { ...o, x, y, z });
  }
  /** Varnished wood of this carriage. It keeps sharp edges and is not darkened by what stands on it. The grain stands upright unless told otherwise. */
  panel(p: Palette, x: number, y: number, z: number, w: number, h: number, d: number, grain: Grain = 'y') { const q = new Sculpt(); q.base = this.s.base; q.plain = true; q.box(timber(p.kind, 'varnish', 1), p.wood, x, y, z, w, h, d, { grain }); return this.put(this.m.model, q.merge()); }
  /** Flat picture facing +z. `region` is the part of the texture it shows. */
  sheet(mat: THREE.Material, color: RGB, w: number, h: number, at: Place, region: [number, number, number, number] = [0, 0, 1, 1]) { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) ? region[2] : region[0], uv.getY(i) ? region[3] : region[1]); return this.textured(mat, g, color, at); }
  /** Lamp glass: brightest in the middle, darker at the rim. */
  lamp(g: THREE.BufferGeometry, color: RGB, k: number, at: Place) { return this.textured(this.m.fixture, g, hdr(color, k), at); }
  /** Something that hangs from height `top` and swings the more the lower it gets. */
  hang(top: number, len: number, phase: number, f: (s: Sculpt) => void) {
    const s = new Sculpt(); s.base = this.s.base; f(s); s.bake(); const g = s.merge(), p = g.attributes.position, a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { a[i * 2] = smooth(0, len, top - p.getY(i)); a[i * 2 + 1] = phase; } g.setAttribute('sway', new THREE.BufferAttribute(a, 2)); return this.put(this.m.sway, g);
  }
  /** Finishes the sculpted parts. Call once, before stamping. */
  seal(ground = false) { this.s.bake({ ground }); const g = this.s.merge(); if (g) this.put(this.m.model, g); return this; }
}

/** The inside of one carriage. Not drawn while its doors are shut and nobody is in it. */
export class Room {
  readonly group = new THREE.Group();
  /** For things that occur once. */
  readonly a: Assembly;
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  constructor(readonly m: CarMats, readonly from: number, readonly to: number) { this.a = new Assembly(m); }
  /** `tint` makes one copy a little lighter or darker than the next. */
  stamp(a: Assembly, at: THREE.Matrix4, tint = 1) {
    for (const [mat, list] of a.made) for (const g of list) { const q = turned(g.clone(), at); if (tint !== 1) { const c = q.attributes.color.array; for (let i = 0; i < c.length; i++) c[i] *= tint; } this.take(mat, q); } return this;
  }
  take(mat: THREE.Material, g: THREE.BufferGeometry) { const l = this.parts.get(mat); if (l) l.push(g); else this.parts.set(mat, [g]); }
  finish(): THREE.Group {
    for (const [mat, list] of this.a.made) for (const g of list) this.take(mat, g); const own = this.a.s.merge(); if (own) this.take(this.m.model, own);
    for (const [mat, list] of this.parts) { const m = new THREE.Mesh(mergeGeometries(list), mat); list.forEach((g) => g.dispose()); m.matrixAutoUpdate = false; if (mat === this.m.net || mat === this.m.wash || mat === this.m.fixture || mat === this.m.sway || mat === this.m.prints) m.userData.noShadow = true; if (mat === this.m.wash) m.renderOrder = 2; this.group.add(m); }
    this.parts.clear(); return this.group;
  }
}

/** Copies of one shape in one draw call, each of which can be shot to pieces on its own. */
export class Fragile {
  private list: { at: THREE.Matrix4; what: Omit<Breakable, 'at' | 'size'> }[] = [];
  constructor(private geo: THREE.BufferGeometry, private mat: THREE.Material) {}
  add(at: THREE.Matrix4, what: Omit<Breakable, 'at' | 'size'>) { this.list.push({ at, what }); return this; }
  into(group: THREE.Group, breakables: Breakables, shadow = false) {
    if (!this.list.length) return; const m = new THREE.InstancedMesh(this.geo, this.mat, this.list.length), box = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3(); this.geo.computeBoundingBox();
    this.list.forEach(({ at, what }, index) => {
      m.setMatrixAt(index, at); box.copy(this.geo.boundingBox!).applyMatrix4(at); box.getSize(size); box.getCenter(mid);
      breakables.add({ ...what, mesh: m, index, at: { x: mid.x, y: mid.y, z: mid.z }, size: { x: Math.max(size.x, 0.03), y: size.y, z: Math.max(size.z, 0.03) } });
    });
    m.computeBoundingSphere(); if (!shadow) m.userData.noShadow = true; group.add(m);
  }
}

// ---- Joinery ---------------------------------------------------------------
/** A place on a side wall: x along the carriage, y up, z into the room. */
export const onWall = (s: number, z: number, y = 0) => place({ x: s * HALF, y, z, ry: -s * Math.PI / 2 });
/** A thin line of brass let into a board: a rectangle whose corners step inwards. */
function inlay(s: Sculpt, x: number, y: number, z: number, w: number, h: number, step = 0.03, t = 0.005, c = GOLD) {
  const was = s.plain; s.plain = true; const q = step, a = w / 2, b = h / 2, line = (px: number, py: number, pw: number, ph: number) => s.box(BRASS, c, x + px, y + py, z, pw, ph, 0.004);
  for (const e of [-1, 1]) { line(0, e * b, w - q * 2, t); line(e * a, 0, t, h - q * 2); if (q) for (const f of [-1, 1]) { line(e * (a - q), f * (b - q / 2), t, q + t); line(e * (a - q / 2), f * (b - q), q + t, t); } } s.plain = was;
}
/** Raised lacquer panel with its inlay. */
function lacquer(s: Sculpt, c: RGB, x: number, y: number, z: number, w: number, h: number, gap = 0.045, step = 0.03) { s.box(LACQUER, c, x, y, z + 0.006, w, h, 0.02, { r: 0.007 }); if (Math.min(w, h) > gap * 3) inlay(s, x, y, z + 0.0165, w - gap * 2, h - gap * 2, step); }
/** Four mouldings round an opening. */
function frame(s: Sculpt, surf: Surf, c: RGB, x: number, y: number, z: number, w: number, h: number, t: number, d: number, r = 0.01) { for (const e of [-1, 1]) { s.box(surf, c, x, y + e * (h + t) / 2, z, w + t * 2, t, d, { r }); s.box(surf, c, x + e * (w + t) / 2, y, z, t, h, d, { r }); } }
export function picture(a: Assembly, i: number, x: number, y: number, z: number, w: number, h: number, wood: RGB = 0x2a160d) { frame(a.s, VARNISH, wood, x, y, z + 0.012, w, h, 0.032, 0.026, 0.008); a.sheet(a.m.prints, 0xffffff, w, h, { x, y, z: z + 0.008 }, PRINT(i)); }
/** Pool of light on a surface behind or above a lamp. */
function glow(a: Assembly, color: RGB, k: number, r: number, at: Place) {
  const g = new THREE.CircleGeometry(r, 20).toNonIndexed(), c = new THREE.Color(color).multiplyScalar(k), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getY(i)) < r * 0.5) c.toArray(col, i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.applyMatrix4(place(at)); if (a.s.base) g.applyMatrix4(a.s.base); a.put(a.m.wash, g);
}

/** One window with the wall round it, from floor to cornice. `len` runs from the middle of one post to the next. */
export function windowBay(m: CarMats, p: Palette, len: number, vent: boolean): Assembly {
  const a = new Assembly(m), { s } = a, open = len - 0.62, W = open / 2, dark = p.dark;
  a.panel(p, 0, 0.46, -0.01, len, 0.92, 0.02); a.panel(p, 0, 2.28, -0.01, len, 0.36, 0.02); for (const e of [-1, 1]) a.panel(p, e * (len / 2 - 0.155), 1.51, -0.01, 0.31, 1.18, 0.02);
  // Reveal, sash and casing
  s.box(VARNISH, dark, 0, 0.905, -0.075, open, 0.03, 0.15, { r: 0.004 }); s.box(VARNISH, dark, 0, 2.115, -0.075, open, 0.03, 0.15, { r: 0.004 }); for (const e of [-1, 1]) s.box(VARNISH, dark, e * (W + 0.012), 1.51, -0.075, 0.03, 1.2, 0.15, { r: 0.004 });
  frame(s, BRASS, DIM_GOLD, 0, 1.51, -0.1, open - 0.05, 1.13, 0.026, 0.03, 0.006); s.box(BRASS, DIM_GOLD, 0, 1.83, -0.1, open - 0.05, 0.03, 0.034, { r: 0.008 }); for (const e of [-1, 1]) s.box(BRASS, GOLD, e * open * 0.3, 1.856, -0.075, 0.07, 0.016, 0.02, { r: 0.006 });
  frame(s, VARNISH, dark, 0, 1.51, 0.016, open, 1.18, 0.062, 0.04, 0.014); frame(s, BRASS, GOLD, 0, 1.51, 0.03, open - 0.004, 1.176, 0.008, 0.016, 0.003); s.box(VARNISH, dark, 0, 0.9, 0.035, open + 0.2, 0.034, 0.12, { r: 0.015 });
  // Below the sill: lacquer between two veneered fields, then the heater behind its grille
  lacquer(s, p.lacquer, 0, 0.55, 0, open - 0.24, 0.42); s.box(VARNISH, dark, 0, 0.275, 0.02, len, 0.03, 0.05, { r: 0.012 }); s.box(SURF.satin, 0x08090b, 0, 0.13, 0.012, open, 0.2, 0.03);
  s.plain = true; for (let i = 0; i < 34; i++) s.box(BRASS, i % 2 ? DIM_GOLD : 0x74582f, (i / 33 - 0.5) * (open - 0.03), 0.145, 0.042, 0.011, 0.19, 0.012); s.plain = false;
  for (const y of [0.05, 0.24]) s.box(BRASS, DIM_GOLD, 0, y, 0.044, open, 0.018, 0.022, { r: 0.006 }); for (const e of [-1, 1]) s.box(VARNISH, dark, e * (len / 2 - 0.155), 0.13, 0.02, 0.31, 0.26, 0.05, { r: 0.012 });
  // Frieze, vent, cornice and curtain rail
  s.box(LACQUER, p.lacquer, 0, 2.29, 0.004, len - 0.02, 0.15, 0.02, { r: 0.005 }); s.plain = true; for (const y of [2.225, 2.355]) s.box(BRASS, GOLD, 0, y, 0.015, len, 0.006, 0.006);
  if (vent) { s.box(SURF.satin, 0x07080a, 0, 2.29, 0.012, 0.5, 0.1, 0.012); for (let i = 0; i < 7; i++) s.box(BRASS, DIM_GOLD, 0, 2.252 + i * 0.0128, 0.024, 0.48, 0.003, 0.016, { rx: 0.6 }); s.plain = false; frame(s, BRASS, GOLD, 0, 2.29, 0.022, 0.48, 0.086, 0.014, 0.018, 0.004); } s.plain = false;
  s.box(VARNISH, dark, 0, 2.43, 0.03, len, 0.075, 0.075, { r: 0.028 }); s.box(VARNISH, dark, 0, 2.475, 0.075, len, 0.05, 0.06, { r: 0.02 }); s.rod(BRASS, GOLD, 0, 2.405, 0.062, 0.007, len, { axis: 'x', seg: 6 });
  s.rod(BRASS, GOLD, 0, 2.17, 0.085, 0.011, open + 0.3, { axis: 'x', seg: 8 }); for (const e of [-1, 1]) { s.ball(BRASS, GOLD, e * (W + 0.165), 2.17, 0.085, 0.021, 0.021, 0.021, 8); s.box(BRASS, GOLD, e * (W + 0.09), 2.17, 0.045, 0.02, 0.05, 0.09, { r: 0.006 }); }
  return a.seal();
}
/** What stands between two windows: lacquer, and a bracket for the reading lamp. The shade is separate, so it can break. */
export function post(m: CarMats, p: Palette, wide: number, lamp: boolean): Assembly {
  const a = new Assembly(m), { s } = a; lacquer(s, p.lacquer, 0, 1.51, 0, wide - 0.2, 1.08, 0.04, 0.024);
  if (lamp) { s.add(new THREE.CylinderGeometry(0.045, 0.052, 0.018, 16).rotateX(Math.PI / 2), BRASS, GOLD, { y: 1.56, z: 0.024 }); const arm: V3[] = [[0, 1.56, 0.035], [0, 1.535, 0.08], [0, 1.57, 0.125], [0, 1.64, 0.13]]; for (let i = 0; i < 3; i++) s.limb(BRASS, GOLD, arm[i], arm[i + 1], [[0, 0.0075, 0.0075], [1, 0.0075, 0.0075]], { seg: 6, smooth: 1 }); s.rod(BRASS, GOLD, 0, 1.645, 0.13, 0.022, 0.014, { seg: 12 }); }
  return a.seal();
}
/** Heavy cloth drawn to one side and tied. `e` is the side of the window it hangs on. */
export function curtain(m: CarMats, p: Palette, e: number, seed: number): Assembly {
  const a = new Assembly(m), r = seeded(seed), folds = 6 + Math.floor(r() * 2), tie = 1.27 + r() * 0.1, wide = 0.3 + r() * 0.12, off = [0, 1, 2, 3, 4, 5, 6].map(() => r());
  a.hang(2.17, 1.25, seed, (s) => {
    const rows: V3[][] = []; for (let i = 0; i <= 13; i++) { const y = lerp(2.185, 0.965, i / 13), k = Math.abs(y - tie), pull = Math.exp(-k * k * 26), w = lerp(wide * (y > tie ? 1 : 0.84), 0.13, pull), row: V3[] = []; for (let j = 0; j <= 26; j++) { const u = j / 26, f = u * folds, swing = off[Math.floor(f) % 7]; row.push([e * (-0.02 - u * w), y, 0.085 + (0.026 - pull * 0.008) * Math.sin(f * 6.283 + swing * 0.8 + (2 - y) * swing * 1.4) + 0.006 * Math.sin(u * 9 + y * 7)]); } rows.push(row); }
    s.add(grid(rows), SURF.velvet, p.curtain, {}, 70); s.box(SURF.webbing, p.tie, e * -0.085, tie, 0.09, 0.155, 0.035, 0.075, { r: 0.012, rz: e * 0.12 }); s.rod(SURF.webbing, p.tie, e * -0.15, tie - 0.075, 0.125, 0.018, 0.09, { top: 0.008, seg: 9 });
  });
  return a;
}
/** Luggage rack over one window: brass arms and rails with a net between them. */
export function rack(m: CarMats, len: number): Assembly {
  const a = new Assembly(m), { s } = a; for (const [y, z, r] of [[2.215, 0.1, 0.009], [2.21, 0.27, 0.007], [2.22, 0.45, 0.012], [2.31, 0.475, 0.009]]) s.rod(BRASS, GOLD, 0, y, z, r, len, { axis: 'x', seg: 7 });
  const x = -len / 2, arm: V3[] = [[x, 2.12, 0.02], [x, 2.15, 0.16], [x, 2.19, 0.32], [x, 2.225, 0.45], [x, 2.315, 0.478]]; for (let i = 0; i < 4; i++) s.limb(BRASS, GOLD, arm[i], arm[i + 1], [[0, 0.011, 0.011], [1, 0.011, 0.011]], { seg: 7, smooth: 1 }); s.box(BRASS, GOLD, x, 2.13, 0.02, 0.05, 0.11, 0.016, { r: 0.006 });
  const net = new THREE.PlaneGeometry(len, 0.36, 6, 3).rotateX(-Math.PI / 2), q = net.attributes.position, uv = net.attributes.uv; for (let i = 0; i < q.count; i++) { uv.setXY(i, q.getX(i) / 0.06, q.getZ(i) / 0.06); q.setY(i, -0.022 * (1 - (q.getZ(i) / 0.18) ** 2)); } a.shape(m.net, net, 0xffffff, { y: 2.212, z: 0.275 }); return a.seal();
}
/** Wooden rib across the vault, with a brass line. */
export function arch(m: CarMats, c: RGB): Assembly {
  const a = new Assembly(m), strip = (w: number, lift: number, deep: number) => { const rows: V3[][] = []; for (let i = 0; i <= 22; i++) { const t = (i / 22) * Math.PI, x = -Math.cos(t) * (HALF - 0.09), n = [Math.cos(t) * 0.47, -Math.sin(t) * HALF], l = Math.hypot(...n), y = vaultY(x) - 0.004, p = (d: number, z: number): V3 => [x + (n[0] / l) * d, y + (n[1] / l) * d, z]; rows.push([p(-0.02, -w), p(lift - deep, -w), p(lift, -w + deep), p(lift, w - deep), p(lift - deep, w), p(-0.02, w)]); } return outward(grid(rows), [0, 6, 0]); };
  a.s.add(strip(0.055, 0.036, 0.012), VARNISH, c, {}, 40); a.s.add(strip(0.006, 0.0385, 0.001), BRASS, GOLD, {}, 40); return a.seal();
}
/** Painted vault with mouldings along the carriage. */
export function vault(a: Assembly, p: Palette, zc: number) {
  const { s } = a, rows = [zc + CAR_LENGTH / 2, zc - CAR_LENGTH / 2].map((z) => Array.from({ length: 21 }, (_, i): V3 => { const x = -Math.cos((i / 20) * Math.PI) * HALF; return [x, vaultY(x), z]; }));
  s.add(outward(grid(rows), [0, 9, zc]), ENAMEL, p.ceiling, {}, 60);
  for (const x of [-1.42, -0.58, 0.58, 1.42]) { const tilt = Math.atan2(vaultY(x + 0.02) - vaultY(x - 0.02), 0.04); s.box(VARNISH, p.dark, x, vaultY(x) - 0.012, zc, 0.065, 0.034, CAR_LENGTH - 0.1, { r: 0.012, rz: tilt }); s.box(BRASS, GOLD, x, vaultY(x) - 0.03, zc, 0.012, 0.006, CAR_LENGTH - 0.1, { rz: tilt }); }
}

// ---- Seats and tables --------------------------------------------------------
/** Upholstery: a soft slab, w by d, swelling to `h`. `quilt` is 0 in a seam and 1 on top of the padding. */
function cushion(w: number, d: number, h: number, nx: number, nz: number, quilt: (x: number, z: number) => number, deep = 0.02): THREE.BufferGeometry {
  const ease = (t: number) => t - Math.sin(t * 6.2832) * 0.1, round = (t: number) => Math.pow(1 - Math.min(1, Math.abs(2 * t - 1)) ** 7, 0.42), rows: V3[][] = [];
  for (let i = 0; i <= nz; i++) { const v = ease(i / nz), row: V3[] = []; for (let j = 0; j <= nx; j++) { const u = ease(j / nx), x = (u - 0.5) * w, z = (v - 0.5) * d; row.push([x, h * round(u) * round(v) - deep * (1 - quilt(x, z)) * Math.min(1, round(u) * round(v) * 1.3), z]); } rows.push(row); }
  return outward(grid(rows), [0, -9, 0]);
}
const DIAMOND = (x: number, z: number) => Math.sqrt(Math.abs(Math.sin((x / 0.2 + z / 0.2) * Math.PI) * Math.sin((x / 0.2 - z / 0.2) * Math.PI)));
const FLUTE = (x: number) => Math.pow(Math.abs(Math.sin((x / 0.12) * Math.PI)), 0.6);
/** A bench for two. Its back is towards +z; `aisle` says which end is seen. Fills the solid boxes of a seat and no more. */
export function bench(m: CarMats, p: Palette, w: number, aisle: number, style: 'button' | 'flute' | 'hide'): Assembly {
  const a = new Assembly(m), { s } = a, surf = style === 'hide' ? SURF.leather : woven(style === 'button' ? 'diamond' : 'herringbone'), trim = p.tie, half = w / 2, brown = 0x4a2a18, button = style === 'button', fine = button ? 22 : 36;
  s.add(cushion(w - 0.1, 0.53, 0.11, fine, button ? 9 : 5, button ? DIAMOND : (x) => 0.55 + 0.45 * FLUTE(x), 0.014), surf, p.seat, { y: 0.355, z: -0.015 }, 80);
  s.box(surf, p.seat, 0, 0.325, -0.015, w - 0.11, 0.075, 0.51, { r: 0.025 }); s.rod(SURF.webbing, trim, 0, 0.358, -0.275, 0.008, w - 0.13, { axis: 'x', seg: 6 });
  s.add(cushion(w - 0.1, 0.74, 0.085, fine, button ? 12 : 5, button ? DIAMOND : FLUTE, 0.018), surf, p.seat, { y: 0.815, z: 0.292, rx: -Math.PI / 2 + 0.09 }, 80); s.rod(SURF.webbing, trim, 0, 1.188, 0.315, 0.009, w - 0.13, { axis: 'x', seg: 6 });
  // Linen over the headrests, worn soft
  if (style !== 'hide') for (const e of [-1, 1]) { const rows = [[0.9, 0.2], [1.0, 0.212], [1.1, 0.226], [1.172, 0.25], [1.206, 0.3], [1.18, 0.356], [1.06, 0.366]].map(([y, z], i) => Array.from({ length: 9 }, (_, j): V3 => { const u = j / 8 - 0.5; return [e * w * 0.235 + u * 0.4, y - (i === 0 ? 0.012 * Math.abs(Math.sin(u * 25)) : 0), z - 0.004 + 0.004 * Math.sin(u * 17 + i * 1.3 + e)]; })); s.add(outward(grid(rows), [e * w * 0.235, 1.0, 0.3]), LINEN, 0xcfc4a8, {}, 60); }
  // Frame, feet and the panel behind
  a.panel(p, 0, 0.66, 0.355, w - 0.05, 1.06, 0.022); inlay(s, 0, 0.7, 0.368, w - 0.2, 0.86, 0.04); s.box(VARNISH, brown, 0, 1.196, 0.352, w - 0.04, 0.034, 0.036, { r: 0.013 });
  s.box(VARNISH, brown, 0, 0.24, -0.02, w - 0.08, 0.1, 0.47, { r: 0.015 }); s.box(SURF.satin, 0x0b0b0c, 0, 0.12, 0.03, w - 0.16, 0.16, 0.36); for (const e of [-1, 1]) for (const z of [-0.21, 0.3]) { s.rod(BRASS, GOLD, e * (half - 0.09), 0.095, z, 0.014, 0.19, { top: 0.022, seg: 9 }); s.rod(BRASS, GOLD, e * (half - 0.09), 0.012, z, 0.026, 0.024, { seg: 10 }); }
  // The end that faces the aisle is what people see most of
  const side: [number, number][] = [[-0.2, 0.05], [-0.265, 0.3], [-0.285, 0.55], [-0.265, 0.655], [-0.02, 0.665], [0.1, 0.72], [0.165, 0.95], [0.2, 1.2], [0.285, 1.22], [0.368, 1.19], [0.368, 0.05]], X = aisle * (half - 0.022);
  s.add(profile(side, 0.042, { bevel: 0.006, round: 0.045 }), VARNISH, brown, { x: X }, 30); s.add(profile(side.map(([z, y]): [number, number] => [0.06 + (z - 0.06) * 0.8, 0.55 + (y - 0.55) * 0.86]), 0.05, { bevel: 0.003, round: 0.04 }), LACQUER, p.lacquer, { x: X }, 30);
  s.limb(SURF.leather, 0x2a1a12, [X, 0.672, -0.26], [X, 0.68, 0.02], [[0, 0.026, 0.014], [0.12, 0.034, 0.022], [0.9, 0.034, 0.02], [1, 0.02, 0.01]], { seg: 10 });
  const x = X + aisle * 0.028; s.box(BRASS, GOLD, x, 1.0, 0.285, 0.006, 0.05, 0.075, { r: 0.002 }); for (const q of [-0.05, 0.05]) s.box(BRASS, GOLD, x + aisle * 0.012, 1.15, 0.285 + q, 0.03, 0.014, 0.014, { r: 0.004 }); s.rod(BRASS, GOLD, x + aisle * 0.026, 1.15, 0.285, 0.009, 0.125, { axis: 'z', seg: 8 });
  s.box(VARNISH, brown, -aisle * (half - 0.03), 0.63, -0.02, 0.045, 0.05, 0.46, { r: 0.018 }); s.box(VARNISH, brown, -aisle * (half - 0.03), 0.45, 0.0, 0.035, 0.36, 0.4, { r: 0.01 });
  if (style === 'flute') { s.box(SURF.leather, 0x2a1a12, 0, 0.625, -0.01, 0.075, 0.055, 0.38, { r: 0.024 }); s.box(VARNISH, brown, 0, 0.58, 0.0, 0.05, 0.05, 0.36, { r: 0.012 }); }
  return a.seal(true);
}
/** Folding table between two benches: walnut, brass edge, one leg. */
export function tableTop(m: CarMats, p: Palette): Assembly {
  const a = new Assembly(m), { s } = a; a.panel(p, 0, 0.72, 0, 0.88, 0.028, 0.48, 'x'); for (const e of [-1, 1]) { s.box(BRASS, GOLD, 0, 0.72, e * 0.244, 0.9, 0.032, 0.012, { r: 0.004 }); s.box(BRASS, GOLD, e * 0.444, 0.72, 0, 0.012, 0.032, 0.49, { r: 0.004 }); }
  s.box(VARNISH, p.dark, 0, 0.68, 0, 0.78, 0.05, 0.36, { r: 0.012 }); s.rod(BRASS, GOLD, -0.22, 0.33, 0, 0.018, 0.66, { seg: 10 }); s.rod(BRASS, GOLD, -0.22, 0.02, 0, 0.09, 0.03, { top: 0.05, seg: 16 }); s.rod(BRASS, GOLD, -0.22, 0.61, 0, 0.05, 0.05, { top: 0.075, seg: 12 }); return a.seal(true);
}

// ---- What people brought with them ---------------------------------------------
const inBase = (s: Sculpt, at: Place, f: () => void) => { const old = s.base; s.base = (old?.clone() ?? new THREE.Matrix4()).multiply(place(at)); f(); s.base = old; };
/** Suitcase lying flat with its handle towards +z. `metal` is a ribbed flight case. */
export function suitcase(s: Sculpt, at: Place, w: number, h: number, d: number, c: RGB, metal = false) {
  const base = new THREE.Color(c), dark = base.clone().multiplyScalar(0.5), hide = metal ? SURF.alu : SURF.leather;
  inBase(s, at, () => {
    const y = h / 2; s.box(hide, base, 0, y, 0, w, h, d, { r: 0.028 }); s.box(SURF.satin, 0x17120e, 0, y + 0.01, 0, w + 0.004, 0.008, d + 0.004, { r: 0.003 });
    if (metal) for (let i = -3; i <= 3; i++) s.box(hide, base, i * w * 0.125, y, 0, 0.018, h + 0.008, d + 0.008, { r: 0.004 }); else for (const e of [-1, 1]) { s.box(SURF.leather, dark, e * w * 0.28, y, 0, 0.034, h + 0.01, d + 0.01, { r: 0.004 }); s.box(BRASS, GOLD, e * w * 0.28, y + 0.01, d / 2 + 0.008, 0.044, 0.034, 0.008, { r: 0.003 }); }
    for (const q of [-1, 1]) for (const f of [-1, 1]) for (const g of [-1, 1]) s.box(metal ? SURF.rubber : SURF.leather, metal ? 0x15171b : dark, q * (w / 2 - 0.022), y + f * (h / 2 - 0.022), g * (d / 2 - 0.022), 0.056, 0.056, 0.056, { r: 0.022 });
    for (const e of [-1, 1]) { s.box(BRASS, GOLD, e * 0.075, y, d / 2 + 0.012, 0.018, 0.026, 0.026, { r: 0.004 }); s.box(BRASS, GOLD, e * w * 0.13, y + 0.014, d / 2 + 0.006, 0.05, 0.03, 0.012, { r: 0.003 }); } s.limb(SURF.leather, dark, [-0.08, y, d / 2 + 0.03], [0.08, y, d / 2 + 0.03], [[0, 0.012, 0.008], [0.5, 0.015, 0.012], [1, 0.012, 0.008]], { seg: 7 });
  });
}
export const hatBox = (s: Sculpt, at: Place, c: RGB) => inBase(s, at, () => { s.rod(SURF.leather, c, 0, 0.09, 0, 0.165, 0.18, { seg: 26 }); s.rod(SURF.leather, new THREE.Color(c).multiplyScalar(0.8), 0, 0.185, 0, 0.174, 0.055, { seg: 26 }); s.box(SURF.webbing, 0xc9b88f, 0, 0.106, 0, 0.03, 0.222, 0.352, { r: 0.004 }); s.ball(SURF.webbing, 0xc9b88f, 0, 0.222, 0, 0.045, 0.012, 0.022, 9); });
export const rucksack = (s: Sculpt, at: Place, c: RGB) => inBase(s, at, () => {
  const dark = new THREE.Color(c).multiplyScalar(0.6); s.add(tube([[0, 0.12, 0.1], [0.05, 0.17, 0.13], [0.2, 0.18, 0.135], [0.32, 0.15, 0.12], [0.37, 0.06, 0.06]], { seg: 16, square: 2.8, folds: 0.03 }), SURF.ripstop, c, {}, 60); s.add(tube([[0.27, 0.16, 0.13], [0.33, 0.172, 0.142], [0.38, 0.12, 0.1], [0.4, 0.03, 0.03]], { seg: 16, square: 2.6, folds: 0.03 }), SURF.ripstop, dark, {}, 60);
  s.box(SURF.ripstop, dark, 0, 0.13, 0.14, 0.21, 0.15, 0.06, { r: 0.028 }); for (const e of [-1, 1]) { s.box(SURF.webbing, 0x1b1c1f, e * 0.075, 0.2, 0.166, 0.022, 0.2, 0.012, { r: 0.003 }); s.box(SURF.alu, 0x9aa0a8, e * 0.075, 0.23, 0.175, 0.032, 0.024, 0.008, { r: 0.002 }); }
});
/** Lying on its back, neck along +x. */
export const guitarCase = (s: Sculpt, at: Place) => inBase(s, at, () => { const half: [number, number][] = [[-0.5, 0.0], [-0.49, 0.12], [-0.4, 0.19], [-0.27, 0.185], [-0.17, 0.14], [-0.08, 0.135], [0.02, 0.15], [0.08, 0.11], [0.13, 0.065], [0.42, 0.06], [0.5, 0.07], [0.54, 0.04]], all = [...half, ...half.slice(1).reverse().map(([x, z]): [number, number] => [x, -z])]; s.add(profile(all, 0.115, { bevel: 0.016, round: 0.03, front: true }).rotateX(-Math.PI / 2), SURF.leather, 0x17120f, { y: 0.06 }, 35); s.add(profile(all.map(([x, z]): [number, number] => [x * 1.004, z * 1.02]), 0.008, { bevel: 0.002, round: 0.03, front: true }).rotateX(-Math.PI / 2), BRASS, DIM_GOLD, { y: 0.07 }, 35); });
export const foldedCoat = (s: Sculpt, at: Place, c: RGB) => inBase(s, at, () => { for (let i = 0; i < 3; i++) s.add(cushion(0.44 - i * 0.03, 0.3 - i * 0.02, 0.05, 10, 7, (x, z) => 0.6 + 0.4 * Math.sin(x * 21 + i * 2 + z * 9), 0.014), SURF.cloth, new THREE.Color(c).multiplyScalar(0.85 + i * 0.12), { y: i * 0.034, x: (i % 2) * 0.012, ry: i * 0.05 }, 80); });
/** Coat on a hook, hanging down from y. Swings a little with the train. */
export function hungCoat(a: Assembly, x: number, y: number, z: number, c: RGB, long: number, seed: number) {
  a.hang(y, long, seed, (s) => {
    s.add(tube([[-long, 0.19, 0.075, 0, 0.02], [-long * 0.7, 0.175, 0.075, 0.01, 0.015], [-long * 0.4, 0.165, 0.07], [-0.2, 0.18, 0.07], [-0.1, 0.13, 0.055], [-0.03, 0.05, 0.035], [0, 0.02, 0.02]], { seg: 22, folds: 0.07, seed, smooth: 3 }), SURF.cloth, c, { x, y, z }, 70); const dark = new THREE.Color(c).multiplyScalar(0.72);
    for (const e of [-1, 1]) { s.limb(SURF.cloth, dark, [x + e * 0.15, y - 0.15, z + 0.01], [x + e * 0.2, y - 0.15 - long * 0.6, z + 0.03], [[0, 0.055, 0.05], [0.5, 0.052, 0.05], [1, 0.048, 0.045]], { seg: 10, folds: 0.09, seed }); s.box(SURF.cloth, dark, x + e * 0.045, y - 0.13, z + 0.055, 0.05, 0.2, 0.02, { r: 0.008, rz: e * -0.28 }); } for (let i = 0; i < 4; i++) s.ball(SURF.polymer, 0x15110e, x + 0.012, y - 0.27 - i * 0.14, z + 0.082, 0.011, 0.011, 0.006, 7);
  });
}
/** Turned shape from a list of [radius, height]. */
export const lathe = (pts: [number, number][], seg = 16) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), sides(Math.max(...pts.map((q) => q[0])), seg));
export function cup(s: Sculpt, x: number, y: number, z: number, c: RGB = 0xd8d0be) { s.add(lathe([[0.001, 0.004], [0.075, 0.008], [0.082, 0.018], [0.05, 0.008]]), LACQUER, c, { x, y, z }); s.add(lathe([[0.02, 0.012], [0.034, 0.02], [0.042, 0.05], [0.044, 0.075], [0.041, 0.075], [0.038, 0.05], [0.001, 0.046]]), LACQUER, c, { x, y, z }); s.rod(SURF.leather, 0x1a0d06, x, y + 0.056, z, 0.037, 0.004, { seg: 14 }); s.add(new THREE.TorusGeometry(0.018, 0.004, 5, 10), LACQUER, c, { x: x + 0.052, y: y + 0.045, z }); }
export function paper(s: Sculpt, x: number, y: number, z: number, ry: number, w = 0.3, h = 0.4) {
  for (let i = 0; i < 3; i++) s.box(PAPER, 0xb0aa98, x + i * 0.004, y + 0.003 + i * 0.004, z, w, 0.004, h, { ry: ry + i * 0.03, r: 0.001 }); s.plain = true; const c = Math.cos(ry), q = Math.sin(ry), at = (u: number, v: number, pw: number, ph: number, col: RGB) => s.box(LINEN, col, x + u * c + v * q, y + 0.0155, z - u * q + v * c, pw, 0.002, ph, { ry: ry + 0.06 });
  at(0, -h * 0.4, w * 0.8, 0.034, 0x26241f); at(-w * 0.2, -h * 0.12, w * 0.4, h * 0.3, 0x55534c); for (let i = 0; i < 8; i++) { at(w * 0.23, -h * 0.26 + i * 0.022, w * 0.36, 0.006, 0x6b685f); at(-w * 0.2, h * 0.1 + i * 0.022, w * 0.36, 0.006, 0x6b685f); } s.plain = false;
}
export const book = (s: Sculpt, x: number, y: number, z: number, ry: number, c: RGB) => { s.box(SURF.leather, c, x, y + 0.016, z, 0.13, 0.032, 0.19, { ry, r: 0.004 }); s.box(LINEN, 0xb8ae96, x + 0.004 * Math.cos(ry), y + 0.016, z, 0.126, 0.024, 0.182, { ry, r: 0.002 }); };

// ---- Shell of a passenger carriage ------------------------------------------------
/** Wall without a window: `len` along the carriage, with a tall lacquer panel and, if wanted, a picture. */
export function sidePanel(m: CarMats, p: Palette, len: number, print: number | null): Assembly {
  const a = new Assembly(m), { s } = a; a.panel(p, 0, 1.23, -0.01, len, 2.46, 0.02); lacquer(s, p.lacquer, 0, 0.55, 0, len - 0.24, 0.42); lacquer(s, p.lacquer, 0, 1.5, 0, len - 0.24, 1.12, 0.06, 0.05);
  s.box(VARNISH, p.dark, 0, 0.9, 0.022, len, 0.034, 0.05, { r: 0.014 }); s.box(VARNISH, p.dark, 0, 0.13, 0.02, len, 0.26, 0.05, { r: 0.014 }); s.box(LACQUER, p.lacquer, 0, 2.29, 0.004, len, 0.15, 0.02, { r: 0.005 }); s.box(VARNISH, p.dark, 0, 2.43, 0.03, len, 0.075, 0.075, { r: 0.028 }); s.box(VARNISH, p.dark, 0, 2.475, 0.075, len, 0.05, 0.06, { r: 0.02 }); s.rod(BRASS, GOLD, 0, 2.405, 0.062, 0.007, len, { axis: 'x', seg: 6 });
  if (print !== null) picture(a, print, 0, 1.55, 0.02, 0.54, 0.72); return a.seal();
}
/** Brass rail with hooks. */
export function hooks(a: Assembly, x: number, y: number, z: number, n: number) { const { s } = a; s.box(VARNISH, 0x3a1f12, x, y, z + 0.012, n * 0.2, 0.08, 0.022, { r: 0.008 }); for (let i = 0; i < n; i++) { const q = x + (i - (n - 1) / 2) * 0.2; s.limb(BRASS, GOLD, [q, y, z + 0.02], [q, y + 0.03, z + 0.085], [[0, 0.007, 0.007], [1, 0.006, 0.006]], { seg: 6, smooth: 1 }); s.ball(BRASS, GOLD, q, y + 0.035, z + 0.088, 0.012, 0.012, 0.012, 8); s.limb(BRASS, GOLD, [q, y - 0.02, z + 0.02], [q, y - 0.012, z + 0.055], [[0, 0.006, 0.006], [1, 0.005, 0.005]], { seg: 6, smooth: 1 }); } }
/** Inside of an end wall, facing +z, with the casing of the door and the frame of the display over it. */
export function endPanel(m: CarMats, p: Palette, prints: [number | null, number | null]): Assembly {
  const a = new Assembly(m), { s } = a, L = HALF - 0.66; for (const e of [-1, 1]) {
    const x = e * (0.66 + L / 2); a.panel(p, x, 1.23, 0.01, L, 2.46, 0.02); lacquer(s, p.lacquer, x + e * 0.03, 0.55, 0.02, L - 0.36, 0.46); lacquer(s, p.lacquer, x + e * 0.03, 1.52, 0.02, L - 0.36, 1.16, 0.06, 0.05); s.box(VARNISH, p.dark, x, 0.9, 0.04, L, 0.034, 0.05, { r: 0.014 }); s.box(VARNISH, p.dark, x, 0.13, 0.04, L, 0.26, 0.05, { r: 0.014 });
    const i = prints[e < 0 ? 0 : 1]; if (i !== null) picture(a, i, x + e * 0.03, 1.55, 0.04, 0.58, 0.77);
    // Fluted post beside the door
    s.box(VARNISH, p.dark, e * 0.7, 1.1, 0.045, 0.15, 2.2, 0.07, { r: 0.016 }); for (let k = -1; k <= 1; k++) s.box(BRASS, GOLD, e * 0.7 + k * 0.036, 1.18, 0.082, 0.008, 1.8, 0.006, { r: 0.002 }); s.box(BRASS, GOLD, e * 0.7, 0.13, 0.05, 0.164, 0.24, 0.075, { r: 0.008 });
  }
  a.panel(p, 0, 2.55, 0.01, HALF * 2, 0.82, 0.02, 'x'); s.box(VARNISH, p.dark, 0, 2.225, 0.05, 1.66, 0.11, 0.085, { r: 0.022 }); s.box(BRASS, GOLD, 0, 2.225, 0.094, 1.5, 0.008, 0.005, { r: 0.002 }); frame(s, VARNISH, p.dark, 0, 2.52, 0.035, 1.9, 0.3, 0.05, 0.06, 0.014); frame(s, BRASS, GOLD, 0, 2.52, 0.05, 1.9, 0.3, 0.012, 0.05, 0.004); s.box(SURF.satin, 0x050506, 0, 2.52, 0.022, 1.9, 0.3, 0.012);
  for (const e of [-1, 1]) { s.box(VARNISH, p.dark, e * 1.62, 2.43, 0.05, 1.2, 0.075, 0.075, { r: 0.028 }); } return a.seal();
}
/** One half of a sliding door, middle at the origin. `s` is the side it slides to. */
export function doorLeaf(m: CarMats, p: Palette | null, s: number): THREE.BufferGeometry {
  const q = new Sculpt(), w = 0.62, wood: RGB = p ? 0x3f2214 : 0x4a525f, face = p ? p.lacquer : 0x5c6675, surf = p ? VARNISH : SURF.satin, trim = p ? BRASS : SURF.alu, gold = p ? GOLD : 0x8c939e; void m;
  // Stiles and rails round a window and a lower panel, so both have depth
  for (const e of [-1, 1]) q.box(surf, wood, e * (w / 2 - 0.05), 0, 0, 0.1, 2.12, 0.06, { r: 0.008 }); for (const [y, h] of [[-0.99, 0.14], [-0.17, 0.12], [1.0, 0.12]]) q.box(surf, wood, 0, y, 0, w - 0.18, h, 0.056, { r: 0.006 });
  q.box(p ? LACQUER : SURF.satin, face, 0, -0.575, 0, w - 0.19, 0.7, 0.03, { r: 0.004 }); q.box(SURF.glass, p ? 0x3b4650 : 0x2c3742, 0, 0.415, 0, w - 0.19, 1.06, 0.012, { r: 0.002 });
  for (const f of [-1, 1]) {
    frame(q, trim, gold, 0, 0.415, f * 0.022, w - 0.216, 1.034, 0.013, 0.018, 0.004); frame(q, trim, gold, 0, -0.575, f * 0.018, w - 0.29, 0.58, 0.005, 0.006, 0.001); q.box(trim, gold, 0, -0.985, f * 0.031, w - 0.04, 0.13, 0.004, { r: 0.001 });
    for (let i = -1; i <= 1; i++) q.box(trim, gold, i * 0.1, 0.415, f * 0.012, 0.007, 1.03, 0.006, { r: 0.001 }); // Bars in front of the glass
    const x = -s * (w / 2 - 0.055); q.box(trim, gold, x, -0.02, f * 0.034, 0.044, 0.34, 0.008, { r: 0.003 }); for (const e of [-1, 1]) q.box(trim, gold, x, -0.02 + e * 0.12, f * 0.052, 0.016, 0.016, 0.034, { r: 0.004 }); q.rod(trim, gold, x, -0.02, f * 0.07, 0.011, 0.3, { seg: 9 });
  }
  q.bake(); return q.merge();
}

// ---- Lamps and glass ----------------------------------------------------------------
/** Lamp glass as a turned shape; `k` is its brightness from the lowest to the highest point. */
export function opal(pts: [number, number][], color: RGB, k: [number, number], seg = 24): THREE.BufferGeometry { const g = lathe(pts, seg).toNonIndexed(), ys = pts.map((q) => q[1]), lo = Math.min(...ys), hi = Math.max(...ys); return dye(g, (_, y) => hdr(color, lerp(k[0], k[1], (y - lo) / (hi - lo)))); }
export const BOWL: [number, number][] = [[0.001, -0.13], [0.07, -0.122], [0.13, -0.095], [0.17, -0.05], [0.18, 0]];
export const SHADE: [number, number][] = [[0.001, 0.085], [0.036, 0.09], [0.078, 0.004], [0.084, 0], [0.046, 0.115]];
/** Brass rose and rim that hold an opal bowl under the vault. */
export function bowlMount(a: Assembly, x: number, y: number, z: number) { const { s } = a; s.rod(BRASS, GOLD, x, y - 0.012, z, 0.225, 0.03, { top: 0.24, seg: 28 }); s.add(new THREE.TorusGeometry(0.186, 0.014, 7, 28).rotateX(Math.PI / 2), BRASS, GOLD, { x, y: y - 0.045, z }); for (let i = 0; i < 3; i++) { const t = i * 2.094 + 0.4; s.box(BRASS, GOLD, x + Math.cos(t) * 0.186, y - 0.045, z + Math.sin(t) * 0.186, 0.03, 0.05, 0.03, { ry: -t, r: 0.006 }); } s.rod(SURF.satin, 0x1b1613, x, y - 0.03, z, 0.165, 0.012, { seg: 20 }); s.ball(SURF.glass, 0x2a2119, x, y - 0.085, z, 0.034, 0.045, 0.034, 9); }
export function lampFoot(s: Sculpt, x: number, y: number, z: number) { s.add(lathe([[0.001, 0.022], [0.02, 0.022], [0.03, 0.012], [0.052, 0.008], [0.056, 0], [0.001, 0]], 18), BRASS, GOLD, { x, y, z }); s.rod(BRASS, GOLD, x, y + 0.1, z, 0.007, 0.17, { seg: 8 }); s.ball(BRASS, GOLD, x, y + 0.07, z, 0.014, 0.018, 0.014, 9); }
export const washRound = glow;
/** Window glass: frost along the edges, and the lit room mirrored on top of what is behind it. */
export function paneMaterial(frost: THREE.Texture, room: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: frost, color: 0xb9cbe6, transparent: true, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide, envMap: room, envMapIntensity: 0.9, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= diffuseColor.a;'); }; m.customProgramCacheKey = () => 'train pane'; return m;
}
/** What metal and glass mirror inside: dark walnut, a row of warm lamps and cold windows. */
export function cabinEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene(), gen = new THREE.PMREMGenerator(renderer), box = (c: RGB, k: number, x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: hdr(c, k), side: THREE.DoubleSide })); m.position.set(x, y, z); scene.add(m); };
  box('#3a2114', 0.35, 0, 0, 0, 4.6, 2.9, 22); box('#8a7350', 0.4, 0, 1.4, 0, 4.4, 0.05, 21); for (let i = -4; i <= 4; i++) { if (i % 2 === 0) box('#ffc98a', 9, 0, 1.2, i * 2.4, 0.4, 0.12, 0.4); for (const s of [-1, 1]) { box('#24406e', 0.8, s * 2.2, 0.1, i * 2.4, 0.04, 1.1, 1.8); box('#ffb870', 4, s * 2.1, 0.2, i * 2.4 + 1.2, 0.12, 0.16, 0.12); } }
  const t = whole(gen.fromScene(scene, 0.02, 0.1, 60, { size: 256 })); scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); gen.dispose(); return t;
}
/** Strip of cloth or plate on the floor from z0 to z1. `tile` is metres per repeat across and along. */
export function floorStrip(a: Assembly, mat: THREE.Material, x: number, y: number, w: number, z0: number, z1: number, tile: [number, number], color: RGB = 0xffffff) { const d = Math.abs(z1 - z0), g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile[0], (uv.getY(i) * d) / tile[1]); a.shape(mat, g, color, { x, y, z: (z0 + z1) / 2 }); }

// ---- Dining car -----------------------------------------------------------------------
/** Bottles for the back bar: each its own shape, liquor and label. Glass glows a little, because it stands in front of lamps. */
export function bottles(): THREE.BufferGeometry[] {
  const make = (pts: [number, number][], c: RGB, label: [number, number, number, RGB] | null, cap: [number, number, RGB]) => { const s = new Sculpt(); s.add(lathe(pts, 14), SURF.lens, c); if (label) s.add(new THREE.CylinderGeometry(label[0], label[0], label[2], 14, 1, true), LINEN, label[3], { y: label[1] }); s.rod(BRASS, cap[2], 0, cap[1], 0, cap[0], 0.03, { seg: 10 }); return s.merge(); };
  const wine: [number, number][] = [[0.001, 0], [0.036, 0.002], [0.038, 0.17], [0.03, 0.2], [0.014, 0.225], [0.013, 0.295]], round: [number, number][] = [[0.001, 0], [0.045, 0.004], [0.05, 0.05], [0.046, 0.13], [0.02, 0.175], [0.014, 0.19], [0.014, 0.235]], tall: [number, number][] = [[0.001, 0], [0.031, 0.002], [0.032, 0.21], [0.026, 0.235], [0.013, 0.25], [0.013, 0.285]], squat: [number, number][] = [[0.001, 0], [0.047, 0.003], [0.049, 0.12], [0.04, 0.145], [0.016, 0.155], [0.016, 0.195]];
  return [make(wine, 0x1c4a22, [0.0388, 0.085, 0.075, 0xcfc4a4], [0.0145, 0.3, 0x7a1c22]), make(round, 0xa8560f, [0.0505, 0.07, 0.05, 0x221812], [0.018, 0.24, GOLD]), make(tall, 0x8fb8c4, [0.0327, 0.12, 0.09, 0x2a4a7a], [0.016, 0.292, 0xb8bcc4]), make(squat, 0x7a2408, [0.0495, 0.07, 0.06, 0xb99a5a], [0.02, 0.204, 0x1a1512]), make(tall, 0x9c1a16, [0.0327, 0.13, 0.05, 0xd8cdb0], [0.016, 0.292, GOLD]), make(wine, 0x55340c, [0.0388, 0.08, 0.05, 0xb9b09a], [0.0145, 0.3, 0x1a1512])];
}
/** Stemmed glass and tumbler. */
export const goblet = (): THREE.BufferGeometry => { const s = new Sculpt(); s.add(lathe([[0.001, 0.003], [0.032, 0.002], [0.005, 0.01], [0.004, 0.08], [0.026, 0.1], [0.034, 0.13], [0.031, 0.168], [0.029, 0.168], [0.031, 0.13], [0.001, 0.1]], 14), SURF.lens, 0x5a6670); return s.merge(); };
export const tumbler = (): THREE.BufferGeometry => { const s = new Sculpt(); s.add(lathe([[0.001, 0.002], [0.03, 0.002], [0.035, 0.09], [0.032, 0.09], [0.028, 0.012], [0.001, 0.012]], 12), SURF.lens, 0x4e5a64); return s.merge(); };
/** Bar counter with its front towards -x; `len` along z, middle at the origin. Stays inside 0.62 by 1.08. */
export function barCounter(m: CarMats, p: Palette, len: number): Assembly {
  const a = new Assembly(m), { s } = a, n = Math.round(len / 1.2), step = len / n; a.panel(p, 0.02, 0.56, 0, 0.5, 0.9, len - 0.04);
  // Ribbed lacquer between wooden posts
  for (let i = 0; i < n; i++) { const z0 = -len / 2 + (i + 0.5) * step, rows = [0.24, 0.92].map((y) => Array.from({ length: 73 }, (_, k): V3 => { const u = k / 72; return [-0.232 - 0.026 * Math.abs(Math.sin(u * 12 * Math.PI)), y, z0 + (u - 0.5) * (step - 0.16)]; })); s.add(outward(grid(rows), [3, 0.5, z0]), LACQUER, p.lacquer, {}, 50); for (const y of [0.24, 0.92]) s.box(BRASS, GOLD, -0.245, y, z0, 0.04, 0.018, step - 0.15, { r: 0.005 }); }
  for (let i = 0; i <= n; i++) { const z = Math.max(-len / 2 + 0.07, Math.min(len / 2 - 0.07, -len / 2 + i * step)); s.box(VARNISH, p.dark, -0.25, 0.56, z, 0.075, 0.9, 0.14, { r: 0.016 }); s.box(BRASS, GOLD, -0.289, 0.58, z, 0.004, 0.6, 0.014, { r: 0.001 }); s.box(BRASS, GOLD, -0.27, 0.16, z, 0.05, 0.09, 0.15, { r: 0.006 }); if (i % 2 === 0) { s.limb(BRASS, GOLD, [-0.26, 0.2, z], [-0.41, 0.2, z], [[0, 0.012, 0.012], [1, 0.011, 0.011]], { seg: 8, smooth: 1 }); s.ball(BRASS, GOLD, -0.41, 0.2, z, 0.031, 0.031, 0.031, 10); } }
  s.rod(BRASS, GOLD, -0.41, 0.2, 0, 0.022, len, { axis: 'z', seg: 12 }); s.box(SURF.satin, 0x0b0a0a, 0, 0.06, 0, 0.48, 0.12, len - 0.06); s.box(VARNISH, p.dark, -0.03, 0.99, 0, 0.58, 0.07, len, { r: 0.022 });
  a.board(m.marble, 0xffffff, -0.01, 1.052, 0, 0.7, 0.05, len + 0.06, { tile: 1.5, shift: 0.2 }); s.rod(BRASS, GOLD, -0.36, 1.05, 0, 0.026, len + 0.06, { axis: 'z', seg: 10 }); return a.seal(true);
}
/** Cupboards, marble shelf, mirror and three lit shelves behind the bar. Its back is at x 0 and it faces -x. */
export function backBar(m: CarMats, p: Palette, len: number): Assembly {
  const a = new Assembly(m), { s } = a, n = 6, step = len / n; a.panel(p, -0.155, 0.46, 0, 0.31, 0.88, len); s.box(SURF.satin, 0x0b0a0a, -0.14, 0.03, 0, 0.28, 0.06, len); a.board(m.marble, 0xffffff, -0.17, 0.92, 0, 0.34, 0.035, len, { tile: 1.5 });
  for (let i = 0; i < n; i++) { const z = -len / 2 + (i + 0.5) * step; if (i === 1) { s.box(SURF.alu, 0x9aa0a8, -0.316, 0.47, z, 0.012, 0.76, step - 0.08, { r: 0.004 }); s.box(SURF.lens, 0x4d5b62, -0.324, 0.5, z, 0.008, 0.62, step - 0.2, { r: 0.002 }); } else for (const e of [-1, 1]) { s.box(LACQUER, p.lacquer, -0.316, 0.47, z + e * step * 0.245, 0.018, 0.74, step * 0.45, { r: 0.006 }); s.ball(BRASS, GOLD, -0.336, 0.52, z + e * 0.045, 0.013, 0.013, 0.013, 8); } }
  s.box(SURF.glass, 0x7a6a58, -0.012, 1.5, 0, 0.012, 1.1, len - 0.1, { r: 0.002 }); // Old mirror, gone brown
  for (let i = 0; i <= n; i++) { const z = Math.max(-len / 2 + 0.035, Math.min(len / 2 - 0.035, -len / 2 + i * step)); s.box(VARNISH, p.dark, -0.13, 1.5, z, 0.24, 1.14, 0.06, { r: 0.012 }); s.box(BRASS, GOLD, -0.252, 1.5, z, 0.004, 1.06, 0.01, { r: 0.001 }); }
  for (const y of [1.22, 1.6]) { s.box(SURF.lens, 0x3c3020, -0.12, y, 0, 0.21, 0.014, len - 0.08, { r: 0.003 }); s.box(BRASS, GOLD, -0.228, y, 0, 0.012, 0.022, len - 0.08, { r: 0.004 }); s.rod(BRASS, GOLD, -0.232, y + 0.055, 0, 0.005, len - 0.08, { axis: 'z', seg: 6 }); }
  a.panel(p, -0.16, 2.06, 0, 0.32, 0.08, len, 'z'); s.box(VARNISH, p.dark, -0.17, 2.09, 0, 0.35, 0.03, len + 0.02, { r: 0.012 }); s.box(BRASS, GOLD, -0.322, 2.06, 0, 0.005, 0.012, len, { r: 0.001 });
  for (let i = 0; i < n; i++) { const z = -len / 2 + (i + 0.5) * step; a.lamp(new THREE.BoxGeometry(0.05, 0.018, step - 0.2), '#ffb464', 2.0, { x: -0.21, y: 2.012, z }); a.lamp(new THREE.PlaneGeometry(step - 0.1, 0.36), '#ff9a45', 0.16, { x: -0.019, y: 1.82, z, ry: -Math.PI / 2 }); a.lamp(new THREE.PlaneGeometry(step - 0.1, 0.34), '#ff9a45', 0.09, { x: -0.019, y: 1.41, z, ry: -Math.PI / 2 }); }
  return a.seal(true);
}
/** Two-group espresso machine, front towards -x. */
export function espresso(s: Sculpt, at: Place) { inBase(s, at, () => { s.box(SURF.chrome, 0xb8bcc2, 0, 0.2, 0, 0.27, 0.3, 0.62, { r: 0.05 }); s.box(LACQUER, 0x5c0f14, -0.02, 0.3, 0, 0.26, 0.09, 0.56, { r: 0.03 }); s.box(SURF.satin, 0x111214, -0.1, 0.05, 0, 0.12, 0.05, 0.56, { r: 0.01 }); s.ball(BRASS, GOLD, 0, 0.4, 0, 0.05, 0.05, 0.05, 12); s.rod(BRASS, GOLD, 0, 0.36, 0, 0.09, 0.03, { seg: 18 }); for (const e of [-1, 1]) { s.rod(SURF.chrome, 0xc4c8ce, -0.135, 0.2, e * 0.14, 0.032, 0.06, { seg: 14 }); s.limb(SURF.polymer, 0x120e0c, [-0.14, 0.165, e * 0.14], [-0.2, 0.155, e * 0.14], [[0, 0.012, 0.012], [1, 0.015, 0.013]], { seg: 8 }); s.rod(BRASS, 0xd8d0bc, -0.142, 0.3, e * 0.14, 0.03, 0.012, { axis: 'x', seg: 16 }); s.limb(SURF.chrome, 0xc4c8ce, [-0.12, 0.26, e * 0.29], [-0.16, 0.1, e * 0.3], [[0, 0.006, 0.006], [1, 0.005, 0.005]], { seg: 6 }); } }); }
/** Bar stool: buttoned leather on a turned brass column. */
export function stool(m: CarMats, c: RGB): Assembly { const a = new Assembly(m), { s } = a; s.add(lathe([[0.001, 0.028], [0.06, 0.026], [0.15, 0.014], [0.17, 0], [0.001, 0]], 22), BRASS, GOLD); s.rod(BRASS, GOLD, 0, 0.32, 0, 0.022, 0.6, { seg: 12 }); s.add(new THREE.TorusGeometry(0.125, 0.009, 7, 24).rotateX(Math.PI / 2), BRASS, GOLD, { y: 0.24 }); for (const t of [0.5, 2.6, 4.7]) s.limb(BRASS, GOLD, [0, 0.24, 0], [Math.cos(t) * 0.125, 0.24, Math.sin(t) * 0.125], [[0, 0.007, 0.007], [1, 0.007, 0.007]], { seg: 6, smooth: 1 }); s.rod(BRASS, GOLD, 0, 0.635, 0, 0.15, 0.03, { top: 0.18, seg: 22 }); s.add(lathe([[0.001, 0.105], [0.06, 0.1], [0.075, 0.094], [0.14, 0.088], [0.178, 0.06], [0.184, 0.03], [0.172, 0], [0.001, 0]], 26), SURF.leather, c, { y: 0.648 }); s.ball(BRASS, GOLD, 0, 0.752, 0, 0.012, 0.007, 0.012, 8); return a.seal(true); }
/** Table for two under a linen cloth that falls in folds. */
export function dressedTable(m: CarMats): Assembly {
  const a = new Assembly(m), { s } = a, W = 0.5, D = 0.4, ring = (k: number, y: number, wave: number): V3[] => Array.from({ length: 56 }, (_, i) => { const t = (i / 56) * Math.PI * 2, c = Math.cos(t), q = Math.sin(t), e = 2 / 9, f = 1 + wave * Math.sin(t * 14 + Math.sin(t * 3)); return [Math.sign(c) * Math.abs(c) ** e * W * k * f, y + (wave ? Math.sin(t * 4) * 0.012 : 0), Math.sign(q) * Math.abs(q) ** e * D * k * f]; });
  s.add(outward(grid([ring(0.05, 0.772, 0), ring(0.5, 0.772, 0), ring(0.93, 0.772, 0), ring(0.985, 0.766, 0), ring(0.998, 0.74, 0.004), ring(0.995, 0.66, 0.012), ring(0.99, 0.55, 0.024)], { ring: true, caps: false }), [0, 0.5, 0]), LINEN, 0xb9ad94, {}, 50); s.box(LINEN, 0xb9ad94, 0, 0.768, 0, 0.1, 0.006, 0.1); s.box(LINEN, 0x6a1a1c, 0, 0.7735, 0, 0.98, 0.003, 0.2, { r: 0.001 });
  s.rod(BRASS, GOLD, 0, 0.35, 0, 0.035, 0.7, { seg: 12 }); s.rod(BRASS, GOLD, 0, 0.02, 0, 0.2, 0.04, { top: 0.09, seg: 20 }); return a.seal(true);
}
/** One place laid at a table; the guest sits at +z. `eaten` leaves crumbs and sauce. */
export function setting(s: Sculpt, at: Place, eaten: boolean) { inBase(s, at, () => { const china = 0xcfc8b8; s.add(lathe([[0.001, 0.005], [0.07, 0.005], [0.1, 0.012], [0.125, 0.018], [0.124, 0.012], [0.07, 0]], 26), LACQUER, china); s.add(new THREE.TorusGeometry(0.112, 0.0022, 4, 28).rotateX(Math.PI / 2), BRASS, GOLD, { y: 0.0165 }); for (const [x, w] of [[-0.155, 0.018], [-0.18, 0.016], [0.155, 0.014], [0.178, 0.02]]) { s.box(SURF.chrome, 0xb9bcc2, x, 0.004, 0.02, 0.007, 0.003, 0.15, { r: 0.001 }); s.box(SURF.chrome, 0xb9bcc2, x, 0.005, -0.065, w, 0.003, 0.05, { r: 0.0015 }); } if (eaten) { for (let i = 0; i < 5; i++) s.ball(SURF.leather, [0x5a2a12, 0x6b4a1c, 0x2f4a1c][i % 3], Math.cos(i * 2.1) * 0.035, 0.014, Math.sin(i * 1.7) * 0.035, 0.022, 0.012, 0.017, 8); s.add(cushion(0.13, 0.12, 0.03, 8, 6, (x, z) => 0.5 + 0.5 * Math.sin(x * 60 + z * 40), 0.02), LINEN, 0xb9ad94, { x: 0.25, y: 0.002, z: 0.05, ry: 0.6 }, 80); } else { s.add(new THREE.ConeGeometry(0.045, 0.12, 9, 1), LINEN, 0x7a1c20, { y: 0.07 }); s.rod(BRASS, GOLD, 0, 0.03, 0, 0.034, 0.014, { seg: 12 }); } }); }

// ================================================================================================================
// Steel carriages: goods, engine, open wagon.
// ================================================================================================================
const CANVAS: Surf = SURF.ripstop, FROST = 0xc3d0e2;
/** Worn boards: grey where feet and crates have gone, nails at the joints. One tile is 1.2 by 2.4 m, boards along v. */
export function boards(seed: number, base: string): THREE.Texture {
  const [c, g] = canvas(512, 1024), r = seeded(seed); g.fillStyle = base; g.fillRect(0, 0, 512, 1024);
  for (let i = 0; i < 6; i++) { const x = i * 85.33, joint = r() * 1024; g.fillStyle = `rgba(${r() < 0.5 ? '20,12,6' : '190,170,140'},${0.06 + r() * 0.2})`; g.fillRect(x, 0, 86, 1024); for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(${r() < 0.7 ? '18,10,5' : '200,180,150'},${r() * 0.22})`; g.fillRect(x + r() * 84, r() * 1024, 1 + r() * 2, 60 + r() * 420); } g.fillStyle = '#0b0704'; g.fillRect(x, 0, 5, 1024); g.fillRect(x, joint, 86, 4); for (const d of [-14, 16]) for (const q of [18, 66]) { g.beginPath(); g.arc(x + q, joint + d, 3, 0, 7); g.fill(); } }
  for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '10,8,6' : '205,195,180'},${0.08 + r() * 0.2})`; g.lineWidth = 1 + r() * 3; const x = r() * 512, y = r() * 1024; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 60, y + r() * 240); g.stroke(); } return texture(c);
}
/** Paint over steel that has stood in salt and snow: chalky where the sun was, scraped, blistered in patches, and brown water run down from every blister. Tinted per object. */
function rusted(): THREE.Texture {
  const S = Math.round(512 * DETAIL.paper), [c, g] = canvas(S, S), r = seeded(77), img = g.createImageData(S, S), n = (k: number, l = k) => tiled(k, l, r), chalk = n(3), stain = n(6, 2), where = n(4), blister = n(13), crumb = n(37), dust = n(110), column = n(40, 1), reach = n(16, 1), run = new Float32Array(S);
  // Twice from top to bottom, so what runs off the foot of the picture comes in again at its head
  for (let pass = 0; pass < 2; pass++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, sick = where(u, v) * 0.62 + blister(u, v) * 0.42 + crumb(u, v) * 0.2, core = smooth(0.42, 0.56, sick), halo = smooth(0.24, 0.46, sick);
    run[x] = Math.max(run[x] * (1 - (512 / S) * (0.007 + 0.016 * (0.5 + 0.5 * reach(u, 0)))), core * smooth(-0.35, 0.5, column(u, 0))); if (!pass) continue;
    const i = (y * S + x) * 4, wet = run[x] * run[x] * (0.72 + 0.28 * crumb(u, v)) * (1 - core), pale = 194 + chalk(u, v) * 26 + stain(u, v) * 14 + dust(u, v) * 9, deep = 0.55 + 0.45 * (0.5 + 0.5 * dust(u, v)) + crumb(u, v) * 0.25;
    const a = halo * 0.4 + wet * 0.52, put = (k: number, warm: number, brown: number) => { img.data[i + k] = Math.max(0, Math.min(255, (pale * (1 - a) + warm * a) * (1 - core) + brown * deep * core)); }; put(0, 126, 104); put(1, 72, 52); put(2, 40, 30); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // Scrapes from loading: bright, with a thread of rust below
  const k = S / 512; for (let i = 0; i < 26; i++) { const x = r() * S, y = r() * S, w = (12 + r() * 60) * k, h = (r() - 0.5) * 10 * k; for (const [q, col] of [[0, `rgba(226,228,230,${0.2 + r() * 0.3})`], [1.4 * k, 'rgba(92,46,22,0.35)']] as const) { g.strokeStyle = col; g.lineWidth = (0.7 + r()) * k; g.beginPath(); g.moveTo(x, y + q); g.lineTo(x + w, y + h + q); g.stroke(); } }
  return texture(c);
}
/** Bar grating over a dark pit. */
function grating(): { map: THREE.Texture; bump: THREE.Texture } { const [a, m] = canvas(128, 128), [b, h] = canvas(128, 128); m.fillStyle = '#050608'; m.fillRect(0, 0, 128, 128); h.fillStyle = '#000'; h.fillRect(0, 0, 128, 128); for (const [g, f, f2] of [[m, '#9aa1ab', '#6c737d'], [h, '#fff', '#bbb']] as const) { g.fillStyle = f2; for (let i = 0; i < 2; i++) g.fillRect(0, i * 64 + 26, 128, 9); g.fillStyle = f; for (let i = 0; i < 8; i++) g.fillRect(i * 16 + 5, 0, 5, 128); } return { map: texture(a), bump: texture(b, false) }; }
const STENCILS = ['ORISON 貨物', '取扱注意', '天地無用  ▲', 'MAX 3.5 t', '郵便 MAIL', 'N-07', '危険 DANGER', '高電圧 25 kV'];
function stencils(): THREE.Texture { const [c, g] = canvas(1024, 512), t = texture(c, true, false), draw = () => { g.clearRect(0, 0, 1024, 512); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; STENCILS.forEach((q, i) => { g.font = `800 70px ${JP}`; g.fillText(q, (i % 2) * 512 + 256, Math.floor(i / 2) * 128 + 66, 480); }); const r = seeded(4); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 1500; i++) g.fillRect(r() * 1024, r() * 512, 1 + r() * 9, 1 + r() * 4); g.globalCompositeOperation = 'source-over'; t.needsUpdate = true; }; draw(); void document.fonts?.load('700 20px "Chakra Petch"').then(draw); return t; }
export function steelMaterials() {
  const g = grating(), std = (surf: number, o: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, ...o }); m.userData.surf = surf; return m; };
  return { deck: std(0.85, { map: boards(51, '#6a5641'), roughness: 0.86 }), rust: std(0.34, { map: rusted(), roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide }), grate: std(0.38, { map: g.map, bumpMap: g.bump, bumpScale: 2.4, roughness: 0.45, metalness: 0.7 }), ink: std(0.34, { map: stencils(), roughness: 0.7, alphaTest: 0.45 }) };
}
export type SteelMats = ReturnType<typeof steelMaterials>;
/** Painted lettering on a load or a wall, facing +z. */
export const stencil = (a: Assembly, k: SteelMats, i: number, w: number, at: Place, c: RGB = 0xc9ccd0) => a.sheet(k.ink, c, w, w / 4, at, [(i % 2) / 2, 1 - (Math.floor(i / 2) + 1) / 4, (i % 2) / 2 + 0.5, 1 - Math.floor(i / 2) / 4]);

/** One field of a steel wall: swaged sheet, a frame at its -x end and, in the goods van, boards that take the knocks. */
export function steelBay(m: CarMats, len: number, c: RGB, timber: boolean, seed: number): Assembly {
  const a = new Assembly(m), { s } = a, r = seeded(seed), line: [number, number][] = [], n = 5, w = len / n, x = -len / 2, frameC = new THREE.Color(c).multiplyScalar(1.3); for (let i = 0; i < n; i++) { const q = x + (i + 0.5) * w; line.push([q - w * 0.5, 0], [q - w * 0.3, 0], [q - w * 0.19, 0.034], [q + w * 0.19, 0.034], [q + w * 0.3, 0]); } line.push([len / 2, 0]);
  s.add(outward(grid([0, 0.5, 1.2, 1.9, 2.5].map((y) => line.map(([u, z]): V3 => [u, y, z]))), [0, 1.2, -9]), SURF.armour, c, {}, 20);
  s.box(SURF.armour, frameC, x, 1.23, 0.055, 0.018, 2.46, 0.11, { r: 0.004 }); s.box(SURF.armour, frameC, x, 1.23, 0.112, 0.1, 2.46, 0.016, { r: 0.005 }); for (let i = 0; i < 7; i++) for (const e of [-1, 1]) s.rod(SURF.metal, 0x9aa2ad, x + e * 0.032, 0.2 + i * 0.35, 0.122, 0.01, 0.012, { axis: 'z', seg: 6 }); s.add(profile([[0, 0], [0.2, 0], [0, 0.26]], 0.014, { bevel: 0.002, round: 0.01 }), SURF.armour, frameC, { x, y: 0.02, z: 0.1 });
  if (timber) { for (let i = 0; i < 5; i++) s.box(SURF.wood, new THREE.Color(0x5c4630).multiplyScalar(0.65 + r() * 0.55), 0, 0.14 + i * 0.205, 0.055, len - 0.11, 0.193, 0.034, { r: 0.007, rz: (r() - 0.5) * 0.004 }); }
  else { s.box(SURF.armour, frameC, 0, 0.52, 0.05, len - 0.16, 0.9, 0.03, { r: 0.014 }); for (const e of [-1, 1]) for (const f of [-1, 1]) s.rod(SURF.metal, 0x8c939e, e * (len / 2 - 0.13), 0.52 + f * 0.39, 0.067, 0.014, 0.012, { axis: 'z', seg: 6 }); s.plain = true; for (let i = 0; i < 6; i++) s.box(SURF.satin, 0x0b0d10, 0, 0.36 + i * 0.05, 0.066, 0.52, 0.016, 0.006); s.plain = false; }
  // Lashing rail with its slots
  s.box(SURF.alu, 0x7d8692, 0, 1.24, 0.062, len - 0.1, 0.12, 0.024, { r: 0.006 }); s.plain = true; for (let i = 0; i < 9; i++) s.box(SURF.satin, 0x08090b, (i - 4) * len * 0.103, 1.24, 0.0755, 0.03, 0.062, 0.003); s.plain = false; s.box(SURF.armour, frameC, 0, 2.36, 0.05, len, 0.09, 0.09, { r: 0.02 }); return a.seal();
}
/** Loading door: a leaf on rollers under a rail, with its lever. */
export function loadingDoor(m: CarMats, k: SteelMats, len: number, c: RGB): Assembly {
  const a = new Assembly(m), { s } = a, W = len - 0.2, light = new THREE.Color(c).multiplyScalar(1.35), z = 0.15; s.box(SURF.armour, c, 0, 1.13, z, W, 2.1, 0.03, { r: 0.008 }); for (const y of [0.13, 0.78, 1.46, 2.12]) s.box(SURF.armour, light, 0, y, z + 0.032, W, 0.12, 0.045, { r: 0.014 }); for (const e of [-1, 0, 1]) s.box(SURF.armour, light, e * (W / 2 - 0.05), 1.13, z + 0.034, 0.1, 2.1, 0.05, { r: 0.014 });
  s.box(SURF.steel, 0x3c434d, 0, 2.3, z, len + 0.5, 0.1, 0.09, { r: 0.012 }); s.box(SURF.steel, 0x3c434d, 0, 0.025, z, len + 0.3, 0.05, 0.1, { r: 0.01 }); for (const e of [-0.62, 0.62]) { s.rod(SURF.steel, 0x59616c, e * W * 0.5, 2.25, z + 0.06, 0.055, 0.03, { axis: 'z', seg: 16 }); s.box(SURF.steel, 0x59616c, e * W * 0.5, 2.17, z + 0.07, 0.07, 0.2, 0.014, { r: 0.004 }); }
  s.rod(SURF.steel, 0x6b737e, W / 2 - 0.2, 1.13, z + 0.07, 0.014, 1.9, { seg: 10 }); s.limb(SURF.steel, 0x6b737e, [W / 2 - 0.2, 1.1, z + 0.075], [W / 2 - 0.52, 1.02, z + 0.085], [[0, 0.014, 0.014], [0.6, 0.012, 0.012], [0.62, 0.02, 0.02], [1, 0.02, 0.02]], { seg: 8 }); s.box(SURF.steel, 0x59616c, W / 2 - 0.2, 1.1, z + 0.068, 0.1, 0.14, 0.03, { r: 0.008 }); stencil(a, k, 0, 1.0, { x: -W * 0.25, y: 1.8, z: z + 0.018 }); return a.seal();
}
/** Ceiling, floor and side walls of a steel carriage. `doors` is where a loading door stands: side and field. */
export function steelShell(room: Room, k: SteelMats, zc: number, c: RGB, timber: boolean, doors: [number, number][] = []) {
  const m = room.m, n = 14, len = CAR_LENGTH / n, { a } = room, { s } = a, kinds = [0, 1].map((q) => steelBay(m, len, c, timber, 60 + q)), light = new THREE.Color(c).multiplyScalar(1.25), rows = [zc + CAR_LENGTH / 2, zc - CAR_LENGTH / 2].map((z) => Array.from({ length: 17 }, (_, i): V3 => { const x = -Math.cos((i / 16) * Math.PI) * HALF; return [x, vaultY(x), z]; }));
  s.add(outward(grid(rows), [0, 9, zc]), SURF.armour, light, {}, 60); const hoop = steelHoop(m, light); for (let i = 0; i <= n; i++) room.stamp(hoop, new THREE.Matrix4().makeTranslation(0, 0, zc + CAR_LENGTH / 2 - Math.min(CAR_LENGTH - 0.06, Math.max(0.06, i * len)))); for (const x of [-1.3, 0, 1.3]) s.box(SURF.armour, light, x, vaultY(x) - 0.018, zc, 0.07, 0.04, CAR_LENGTH - 0.1, { r: 0.01 });
  for (const side of [-1, 1]) { for (let i = 0; i < n; i++) room.stamp(kinds[(i + (side > 0 ? 1 : 0)) % 2], onWall(side, zc + CAR_LENGTH / 2 - (i + 0.5) * len), 0.92 + ((i * 7) % 5) * 0.04); for (const [q, i] of doors) if (q === side) room.stamp(loadingDoor(m, k, len * 2, new THREE.Color(c).multiplyScalar(0.85)), onWall(side, zc + CAR_LENGTH / 2 - (i + 1) * len)); }
}
function steelHoop(m: CarMats, c: RGB): Assembly { const a = new Assembly(m), rows: V3[][] = []; for (let i = 0; i <= 18; i++) { const t = (i / 18) * Math.PI, x = -Math.cos(t) * (HALF - 0.06), y = vaultY(x), l = Math.hypot(Math.cos(t) * 0.47, Math.sin(t) * HALF), nx = (Math.cos(t) * 0.47) / l, ny = (-Math.sin(t) * HALF) / l, p = (d: number, z: number): V3 => [x + nx * d, y + ny * d, z]; rows.push([p(-0.02, -0.012), p(0.06, -0.012), p(0.06, -0.05), p(0.075, -0.05), p(0.075, 0.05), p(0.06, 0.05), p(0.06, 0.012), p(-0.02, 0.012)]); } a.s.add(outward(grid(rows), [0, 6, 0]), SURF.armour, c, {}, 30); return a.seal(); }
/** Inside of a steel end wall, facing +z. */
export function steelEnd(m: CarMats, k: SteelMats, c: RGB, text: number, outside = false): Assembly {
  const a = new Assembly(m), { s } = a, light = new THREE.Color(c).multiplyScalar(1.3), L = HALF - 0.68; for (const e of [-1, 1]) { const x = e * (0.68 + L / 2); s.box(outside ? SURF.cloth : SURF.armour, c, x, 1.25, 0.012, L, 2.5, 0.024, { r: 0.004 }); for (const y of [0.1, 0.86, 1.62, 2.38]) s.box(SURF.armour, light, x, y, 0.045, L, 0.09, 0.06, { r: 0.016 }); s.box(SURF.armour, light, e * 2.16, 1.25, 0.045, 0.1, 2.5, 0.06, { r: 0.016 }); s.box(SURF.steel, 0x4a525d, e * 0.71, 1.09, 0.05, 0.11, 2.18, 0.09, { r: 0.012 }); for (let i = 0; i < 6; i++) s.rod(SURF.metal, 0x9aa2ad, e * 0.71, 0.2 + i * 0.36, 0.098, 0.013, 0.012, { axis: 'z', seg: 6 }); }
  s.box(SURF.steel, 0x4a525d, 0, 2.2, 0.05, 1.54, 0.09, 0.09, { r: 0.012 }); s.box(SURF.armour, c, 0, 2.6, 0.012, HALF * 2, 0.74, 0.024); stencil(a, k, text, 0.8, { x: -1.42, y: 1.98, z: 0.026 });
  if (outside) { // Upright ribs, grab rails, foot steps, brake hose, and snow on every ledge
    for (const e of [-1, 1]) { for (const x of [1.08, 1.45, 1.82]) for (const y of [0.48, 1.24]) s.box(SURF.satin, light, e * x, y, 0.034, 0.07, 0.68, 0.045, { r: 0.014 }); for (const x of [0.92]) { s.rod(SURF.satin, 0xa07c1c, e * x, 1.24, 0.14, 0.016, 0.86, { seg: 10 }); for (const y of [0.83, 1.65]) s.rod(SURF.satin, 0xa07c1c, e * x, y, 0.085, 0.016, 0.11, { axis: 'z', seg: 8 }); } for (let i = 0; i < 5; i++) bar(s, SURF.steel, 0x7c848f, [e * 1.72, 0.3 + i * 0.44, 0.13], [e * 2.06, 0.3 + i * 0.44, 0.13], 0.02, 0.02); for (const x of [1.72, 2.06]) s.rod(SURF.steel, 0x7c848f, e * x, 1.2, 0.13, 0.014, 2.2, { seg: 8 }); for (const y of [0.9, 1.66, 2.42]) s.add(new THREE.SphereGeometry(1, 12, 5, 0, 6.2832, 0, 1.6).scale(L * 0.42, 0.025, 0.035), SURF.snow, FROST, { x: e * (0.76 + L / 2), y: y - 0.0, z: 0.05 }); }
    s.box(SURF.satin, light, 0, 2.62, 0.05, HALF * 2 - 0.2, 0.09, 0.06, { r: 0.016 }); s.box(SURF.steel, 0x3a414b, 0, 2.33, 0.13, 1.6, 0.025, 0.26, { r: 0.006 }); s.add(new THREE.SphereGeometry(1, 16, 5, 0, 6.2832, 0, 1.6).scale(0.76, 0.05, 0.12), SURF.snow, FROST, { y: 2.34, z: 0.13 }); return a.seal(); }
  frame(s, SURF.steel, 0x3c434d, 0, 2.52, 0.04, 1.9, 0.3, 0.05, 0.07, 0.012); s.box(SURF.satin, 0x050506, 0, 2.52, 0.024, 1.9, 0.3, 0.012);
  // Fire extinguisher by the door
  s.rod(LACQUER, 0x7d1512, 1.2, 0.98, 0.13, 0.07, 0.42, { seg: 16 }); s.ball(LACQUER, 0x7d1512, 1.2, 1.19, 0.13, 0.07, 0.05, 0.07, 14); s.rod(SURF.steel, 0x30353c, 1.2, 1.25, 0.13, 0.022, 0.06, { seg: 10 }); s.box(SURF.polymer, 0x111214, 1.2, 1.29, 0.15, 0.03, 0.02, 0.13, { r: 0.006 }); s.limb(SURF.tyre, 0x0d0e10, [1.23, 1.25, 0.14], [1.29, 0.9, 0.15], [[0, 0.009, 0.009], [1, 0.011, 0.011]], { seg: 6 }); s.box(SURF.steel, 0x30353c, 1.2, 0.98, 0.07, 0.16, 0.05, 0.05, { r: 0.006 }); s.box(LINEN, 0xb9b3a0, 1.2, 0.99, 0.198, 0.07, 0.12, 0.004, { r: 0.001 }); return a.seal();
}
export const DOME: [number, number][] = [[0.001, -0.165], [0.045, -0.158], [0.078, -0.12], [0.09, -0.06], [0.09, 0]];
/** Bulkhead lamp: iron base and a wire cage round the glass. */
export function cage(a: Assembly, x: number, y: number, z: number) { const { s } = a; s.rod(SURF.steel, 0x3a4049, x, y + 0.02, z, 0.15, 0.06, { top: 0.17, seg: 20 }); s.rod(SURF.steel, 0x4e5661, x, y - 0.012, z, 0.115, 0.03, { seg: 20 }); for (const [r, h] of [[0.112, -0.05], [0.106, -0.12], [0.045, -0.185]]) s.add(new THREE.TorusGeometry(r, 0.005, 5, 20).rotateX(Math.PI / 2), SURF.steel, 0x59616c, { x, y: y + h, z }); for (let i = 0; i < 6; i++) { const t = (i / 6) * 6.283, p = (r: number, h: number): V3 => [x + Math.cos(t) * r, y + h, z + Math.sin(t) * r], q = [p(0.112, -0.01), p(0.108, -0.12), p(0.045, -0.187)]; for (let j = 0; j < 2; j++) s.limb(SURF.steel, 0x59616c, q[j], q[j + 1], [[0, 0.005, 0.005], [1, 0.005, 0.005]], { seg: 5, smooth: 1 }); } }

// ---- Freight. Each fills its box of w by h by d, underside at y 0. --------------------------------------------------
const round4 = (s: Sculpt, w: number, d: number, f: (span: number, k: number) => void) => { for (let k = 0; k < 4; k++) inBase(s, { ry: (k * Math.PI) / 2 }, () => inBase(s, { z: k % 2 ? w / 2 : d / 2 }, () => f(k % 2 ? d : w, k))); };
function pallet(s: Sculpt, w: number, d: number) { const n = Math.round(w / 0.16); for (let i = 0; i < n; i++) s.box(SURF.wood, i % 3 ? 0x7a6040 : 0x5f4a32, -w / 2 + ((i + 0.5) * w) / n, 0.125, 0, w / n - 0.03, 0.022, d - 0.02, { r: 0.004 }); for (const x of [-1, 0, 1]) { s.box(SURF.wood, 0x5a452e, x * (w / 2 - 0.06), 0.012, 0, 0.1, 0.022, d - 0.02, { r: 0.004 }); for (const z of [-1, 0, 1]) s.box(SURF.wood, 0x6b5236, x * (w / 2 - 0.06), 0.068, z * (d / 2 - 0.08), 0.1, 0.09, 0.14, { r: 0.006 }); } }
/** Ratchet strap over a load, across x at the given z. */
function strap(s: Sculpt, w: number, h: number, z: number, c: RGB, y0 = 0.02) { s.box(SURF.webbing, c, 0, h - 0.003, z, w, 0.006, 0.05, { r: 0.002 }); for (const e of [-1, 1]) s.box(SURF.webbing, c, e * (w / 2 - 0.003), (h + y0) / 2, z, 0.006, h - y0, 0.05, { r: 0.002 }); s.box(SURF.steel, 0x7c848f, w / 2 - 0.012, h * 0.62, z, 0.03, 0.15, 0.064, { r: 0.006 }); s.rod(SURF.steel, 0x4a515b, w / 2 - 0.004, h * 0.62 + 0.03, z, 0.018, 0.08, { axis: 'z', seg: 9 }); }
export function woodCrate(m: CarMats, k: SteelMats, w: number, h: number, d: number, seed: number, o: { open?: boolean; text?: number; straps?: boolean } = {}): Assembly {
  const a = new Assembly(m), { s } = a, r = seeded(seed), tone = () => new THREE.Color([0x7d5f3c, 0x6b5033, 0x8a6c47, 0x5e4830][Math.floor(r() * 4)]).multiplyScalar(0.8 + r() * 0.35); if (!o.open) s.box(SURF.wood, 0x120c07, 0, h / 2, 0, w - 0.12, h - 0.08, d - 0.12); const n = Math.round(h / 0.17), bh = (h - 0.06) / n;
  round4(s, w, d, (span, side) => { for (let i = 0; i < n; i++) if (!o.open || i % 2 === 0) s.box(SURF.wood, tone(), 0, 0.05 + (i + 0.5) * bh, -0.036, span - 0.05, bh - (o.open ? 0.03 : 0.012), 0.022, { r: 0.004, rz: (r() - 0.5) * 0.006 }); for (const e of [-1, 1]) { s.box(SURF.wood, tone(), e * (span / 2 - 0.05), h / 2, -0.013, 0.1, h, 0.026, { r: 0.005 }); s.box(SURF.wood, tone(), 0, h / 2 + e * (h / 2 - 0.05), -0.012, span - 0.2, 0.1, 0.024, { r: 0.005 }); for (let i = 0; i < 4; i++) s.rod(SURF.metal, 0x4c4038, e * (span / 2 - 0.05), 0.09 + (i * (h - 0.18)) / 3, 0.001, 0.008, 0.004, { axis: 'z', seg: 6 }); }
    if (!o.open && span > 1.2) s.box(SURF.wood, tone(), 0, h / 2, -0.014, Math.hypot(span - 0.2, h - 0.2) - 0.06, 0.09, 0.022, { r: 0.005, rz: Math.atan2(h - 0.2, span - 0.2) * (side % 2 ? -1 : 1) }); if (o.text !== undefined && side < 2) inBase(s, { z: 0.0015 }, () => stencil(a, k, side ? o.text! : 1, Math.min(0.8, span * 0.55), { x: 0, y: h * 0.72, z: 0.002 }, 0x1b1714)); });
  const t = Math.round(w / 0.17); for (let i = 0; i < t; i++) if (!o.open || i % 2 === 0) s.box(SURF.wood, tone(), -w / 2 + ((i + 0.5) * w) / t, h - 0.012, 0, w / t - 0.012, 0.022, d - 0.02, { r: 0.004 }); for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0.06, h - 0.05]) s.box(SURF.steel, 0x3c3a3a, x * (w / 2 - 0.045), y, z * (d / 2 - 0.045), 0.096, 0.1, 0.096, { r: 0.004 });
  if (o.straps) for (const z of [-d * 0.28, d * 0.28]) strap(s, w + 0.012, h + 0.008, z, 0x8a6a1c); return a.seal(true);
}
/** A pump under slats: something heavy that was meant for somebody. */
export function cratedPump(m: CarMats, k: SteelMats, w: number, h: number, d: number): Assembly { const a = woodCrate(m, k, w, h, d, 5, { open: true, text: 2 }), { s } = a; s.box(SURF.wood, 0x4d3a26, 0, 0.12, 0, w - 0.14, 0.12, d - 0.14, { r: 0.01 }); s.add(lathe([[0.001, 0.2], [0.42, 0.2], [0.44, 0.3], [0.4, 0.34], [0.4, 0.62], [0.47, 0.64], [0.47, 0.72], [0.4, 0.74], [0.38, 1.1], [0.3, 1.32], [0.14, 1.42], [0.14, 1.62], [0.24, 1.63], [0.24, 1.7], [0.001, 1.7]], 26), SURF.armour, 0x35606a); for (let i = 0; i < 12; i++) { const t = (i / 12) * 6.283; s.rod(SURF.steel, 0x8a919b, Math.cos(t) * 0.445, 0.68, Math.sin(t) * 0.445, 0.017, 0.13, { seg: 6 }); } s.rod(SURF.steel, 0x6a727c, 0, 0.95, 0.42, 0.13, 0.36, { axis: 'z', seg: 18 }); s.rod(SURF.steel, 0x6a727c, 0, 0.95, 0.59, 0.2, 0.05, { axis: 'z', seg: 20 }); a.seal(true); return a; }
export function mailSacks(m: CarMats, k: SteelMats, w: number, h: number, d: number): Assembly {
  const a = new Assembly(m), { s } = a, r = seeded(19); pallet(s, w, d); const tall = (h - 0.14) / 3, body = (seed: number) => tube([[-0.36, 0.1, 0.07], [-0.32, 0.19, 0.13], [-0.1, 0.225, 0.17], [0.14, 0.215, 0.165], [0.27, 0.12, 0.1], [0.31, 0.045, 0.045], [0.345, 0.045, 0.045], [0.4, 0.09, 0.07]], { seg: 14, square: 2.5, folds: 0.06, seed });
  for (let y = 0; y < 3; y++) { const along = y % 2 === 0, cols = along ? 3 : 2, rows = along ? 2 : 3; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const u = (i + 0.5) / cols - 0.5, v = (j + 0.5) / rows - 0.5, c = new THREE.Color([0x8c7c5c, 0x6f6a55, 0x7c6547, 0x4e5a52][Math.floor(r() * 4)]).multiplyScalar(0.8 + r() * 0.35); const m4 = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, (along ? 0 : Math.PI / 2) + (r() - 0.5) * 0.22 + (r() < 0.5 ? Math.PI : 0), 0)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(((along ? w : d) / (along ? 3 : 3)) / 0.45, ((along ? d / 2 : w / 2) / 0.76), tall / 0.31)); m4.setPosition(u * (w - 0.02), 0.14 + (y + 0.5) * tall, v * (d - 0.02)); s.add(body(i * 3 + j + y), CANVAS, c, m4, 60); } }
  // Webbing pulled tight over the heap
  const lash = (across: boolean, at: number) => { const half = (across ? w : d) / 2, side: [number, number][] = [[half - 0.05, 0.13], [half + 0.004, h * 0.34], [half - 0.004, h * 0.72], [half * 0.86, h * 0.95], [half * 0.45, h + 0.002]], pts = [...side.map(([u, y]) => [-u, y]), ...[...side].reverse()]; for (let i = 0; i < pts.length - 1; i++) { const p = (q: number[]): V3 => (across ? [q[0], q[1], at] : [at, q[1], q[0]]); bar(s, SURF.webbing, 0x2c3038, p(pts[i]), p(pts[i + 1]), across ? 0.008 : 0.045, across ? 0.045 : 0.008); } };
  for (const z of [-0.33, 0, 0.33]) lash(true, z * d); for (const x of [-0.27, 0.27]) lash(false, x * w); void k; return a.seal(true);
}
/** A strap pulled round four drums whose middles stand `x` and `z` from the centre: round the outer ones, straight between them. */
function girth(s: Sculpt, x: number, z: number, r: number, y: number, wide: number, c: RGB) {
  const n = 9, line = [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([a, b], k) => Array.from({ length: n }, (_, i) => { const t = (k + i / (n - 1)) * Math.PI / 2; return [a * x, b * z, Math.cos(t), Math.sin(t)]; })), row = (q: number, h: number) => line.map(([a, b, u, v]): V3 => [a + u * q, y + h * wide / 2, b + v * q]);
  s.add(outward(grid([row(r - 0.004, -1), row(r + 0.002, -1), row(r + 0.002, 1), row(r - 0.004, 1)], { ring: true }), [0, y, 0]), SURF.webbing, c, {}, 40);
}
export function drums(m: CarMats, w: number, h: number, d: number): Assembly { const a = new Assembly(m), { s } = a, r = Math.min(w, d) / 4 - 0.012, H = h - 0.15, k = H / 0.955, shape = lathe([[0.001, 0], [r - 0.015, 0], [r, 0.015], [r - 0.008, 0.03], [r - 0.008, 0.3 * k], [r, 0.315 * k], [r - 0.008, 0.33 * k], [r - 0.008, 0.62 * k], [r, 0.635 * k], [r - 0.008, 0.65 * k], [r - 0.008, 0.93 * k], [r, 0.945 * k], [r - 0.012, H], [r - 0.02, H - 0.02], [0.001, H - 0.022]], 34); pallet(s, w, d); [[-1, -1, 0x274a63], [1, -1, 0x7a3a1c], [-1, 1, 0x3b4148], [1, 1, 0x2f5a48]].forEach(([x, z, c]) => { s.add(shape.clone(), SURF.armour, c, { x: (x * w) / 4, y: 0.14, z: (z * d) / 4 }); s.rod(SURF.metal, 0x8a9099, (x * w) / 4 + r * 0.55, h - 0.022, (z * d) / 4, 0.036, 0.02, { seg: 12 }); s.rod(SURF.metal, 0x8a9099, (x * w) / 4 - r * 0.5, h - 0.024, (z * d) / 4 + 0.05, 0.02, 0.014, { seg: 10 }); s.add(new THREE.CylinderGeometry(r - 0.0055, r - 0.0055, 0.17, sides(r, 34), 1, true), LINEN, 0xa89c7c, { x: (x * w) / 4, y: 0.14 + 0.475 * k, z: (z * d) / 4 }); }); for (const y of [0.36, 0.8]) girth(s, w / 4, d / 4, r + 0.0035, h * y, 0.05, 0x8a6a1c); s.box(SURF.steel, 0x7c848f, 0, h * 0.8, d / 4 + r + 0.014, 0.17, 0.064, 0.026, { r: 0.006 }); s.rod(SURF.steel, 0x4a515b, 0.05, h * 0.8, d / 4 + r + 0.022, 0.017, 0.085, { seg: 10 }); return a.seal(true); }
/** Orison's own container: clean white, one blue line, a small lamp that says it is awake. */
export function whiteUnit(m: CarMats, k: SteelMats, w: number, h: number, d: number): Assembly { const a = new Assembly(m), { s } = a; s.box(SURF.satin, 0x14171c, 0, 0.05, 0, w - 0.08, 0.1, d - 0.08); s.box(ENAMEL, 0xb9c1cb, 0, h / 2 + 0.04, 0, w - 0.05, h - 0.1, d - 0.05, { r: 0.05 }); round4(s, w, d, (span, side) => { for (const e of [-1, 1]) s.box(ENAMEL, 0xd2d8e0, e * (span / 2 - 0.07), h / 2 + 0.03, -0.022, 0.13, h - 0.08, 0.044, { r: 0.018 }); s.box(ENAMEL, 0xd2d8e0, 0, h - 0.07, -0.022, span - 0.1, 0.13, 0.044, { r: 0.018 }); s.box(ENAMEL, 0xd2d8e0, 0, 0.17, -0.022, span - 0.1, 0.14, 0.044, { r: 0.018 }); s.box(SURF.satin, 0x1f55c8, 0, h * 0.63, -0.022, span - 0.28, 0.035, 0.008, { r: 0.002 }); s.plain = true; for (let i = 0; i < 7; i++) s.box(SURF.satin, 0x15181d, 0, 0.34 + i * 0.045, -0.021, span * 0.5, 0.02, 0.008); s.plain = false; if (side % 2 === 1) { stencil(a, k, 0, 0.72, { y: h * 0.75, z: -0.019 }, 0x1f55c8); s.box(SURF.polymer, 0x121418, 0.2, h * 0.5, -0.012, 0.26, 0.17, 0.03, { r: 0.01 }); s.box(SURF.glow, hdr('#5aa0ff', 1.1), 0.17, h * 0.51, 0.0045, 0.12, 0.06, 0.002); s.rod(SURF.steel, 0x8d959f, -0.28, h * 0.5, -0.004, 0.011, 0.2, { axis: 'x', seg: 8 }); } }); return a.seal(true); }
/** Something square under a tarpaulin, roped down: tight over the top edges, pulled in by the rope, loose pleats and a torn-looking hem below it. */
export function tarped(m: CarMats, w: number, h: number, d: number, c: RGB): Assembly {
  const a = new Assembly(m), { s } = a, n = DETAIL.lite ? 72 : 128, tie = h * 0.44, k = w * 7 + d * 3, rope = 0x9a8a5c;
  const ring = (q: number, y: number, deep: number, dip = 0): V3[] => Array.from({ length: n }, (_, i) => {
    const t = (i / n) * 6.2832, cs = Math.cos(t), sn = Math.sin(t), e = 0.2, corner = (2 * Math.abs(cs * sn)) ** 6; // The cloth has nowhere to go at the corners: there the pleats are deepest
    const pleat = (0.5 + 0.5 * Math.sin(t * 17 + 2.2 * Math.sin(t * 3 + k))) ** 2 * (0.35 + 0.65 * corner) + 0.35 * (0.5 + 0.5 * Math.sin(t * 6 + k)), f = q * (1 - deep * pleat);
    return [Math.sign(cs) * Math.abs(cs) ** e * (w / 2) * f, y - dip * (0.5 + 0.5 * Math.sin(t * 5 + k)) , Math.sign(sn) * Math.abs(sn) ** e * (d / 2) * f];
  });
  pallet(s, w - 0.06, d - 0.06);
  s.add(outward(grid([ring(0.03, h - 0.035, 0), ring(0.35, h - 0.03, 0, 0.02), ring(0.7, h - 0.016, 0, 0.018), ring(0.93, h - 0.004, 0, 0.004), ring(0.978, h - 0.022, 0.003), ring(0.99, h - 0.07, 0.008), ring(0.99, h * 0.8, 0.02), ring(0.985, h * 0.62, 0.035), ring(0.97, tie + 0.06, 0.03), ring(0.955, tie, 0.012), ring(0.97, tie - 0.07, 0.04), ring(0.99, h * 0.24, 0.07), ring(1, 0.14, 0.1, 0.05), ring(0.975, 0.135, 0.1, 0.05)], { ring: true }), [0, h / 2, 0]), CANVAS, c, {}, 55); s.box(CANVAS, c, 0, h - 0.042, 0, 0.2, 0.01, 0.2);
  // Rope round the middle with its knot, two straps over the top, eyelets in the hem
  const cord = (g: number) => ring(0.964 + g, tie, 0.008); for (let i = 0; i < n; i += 2) { const l = cord(0.008); bar(s, SURF.webbing, rope, l[i], l[(i + 2) % n], 0.017, 0.017); }
  s.ball(SURF.webbing, rope, w * 0.2, tie, d / 2 - 0.02, 0.034, 0.028, 0.026, 10); for (const q of [-1, 1]) bar(s, SURF.webbing, rope, [w * 0.2 + q * 0.01, tie, d / 2 - 0.004], [w * 0.2 + q * 0.05, tie - 0.17, d / 2 + 0.002], 0.013, 0.013);
  for (const z of [-0.27, 0.27]) strap(s, w + 0.004, h + 0.002, z * d, rope); for (let i = 0; i < n; i += Math.round(n / 16)) { const [x, y, z] = ring(1.002, 0.2, 0.085, 0.05)[i]; s.ball(SURF.steel, 0x8a9099, x, y, z, 0.014, 0.014, 0.014, 7); } return a.seal(true);
}

// ---- Engine room. Machines stand in 1.15 by 1.5 by 3 m, long side along z, and show +x to the gangway. ------------------
const COPPER: Surf = [0.31, 0.85, 0, 1.4], DULL = 0x59616c;
/** Pipe through points, with a round elbow at every turn. */
export function pipe(s: Sculpt, pts: V3[], r: number, surf: Surf, c: RGB) { for (let i = 0; i < pts.length - 1; i++) { s.limb(surf, c, pts[i], pts[i + 1], [[0, r, r], [1, r, r]], { seg: 11, smooth: 1 }); if (i) s.ball(surf, c, ...pts[i], r * 1.04, r * 1.04, r * 1.04, 11); } }
/** Two bolted discs where pipes or housings meet. */
export function flange(s: Sculpt, x: number, y: number, z: number, r: number, axis: 'x' | 'y' | 'z', c: RGB = DULL, bolts = 8) { for (const e of [-1, 1]) { const q = e * 0.013; s.rod(SURF.steel, c, x + (axis === 'x' ? q : 0), y + (axis === 'y' ? q : 0), z + (axis === 'z' ? q : 0), r, 0.021, { axis, seg: 20 }); } for (let i = 0; i < bolts; i++) { const t = (i / bolts) * 6.283, u = Math.cos(t) * r * 0.82, v = Math.sin(t) * r * 0.82; s.rod(SURF.metal, 0x9aa2ad, x + (axis === 'x' ? 0 : u), y + (axis === 'y' ? 0 : axis === 'x' ? u : v), z + (axis === 'z' ? 0 : v), 0.009 + r * 0.03, 0.066, { axis, seg: 6 }); } }
/** Hand wheel on a stem, facing +x. */
export function valve(s: Sculpt, x: number, y: number, z: number, r: number, c: RGB = 0x8a1a14) { s.rod(SURF.steel, DULL, x - 0.05, y, z, 0.012, 0.12, { axis: 'x', seg: 8 }); s.add(new THREE.TorusGeometry(r, 0.011, 7, 22).rotateY(Math.PI / 2), SURF.satin, c, { x, y, z }); for (let i = 0; i < 3; i++) s.box(SURF.satin, c, x, y, z, 0.01, r * 2, 0.014, { rx: i * 1.047, r: 0.003 }); s.ball(SURF.satin, c, x, y, z, 0.018, 0.018, 0.018, 9); }
/** Dial facing +z: white face, marks, a red arc and a needle at `at`, 0 to 1. */
export function gauge(s: Sculpt, x: number, y: number, z: number, r: number, at: number) { s.rod(BRASS, GOLD, x, y, z, r, 0.03, { axis: 'z', seg: 22 }); s.rod(LINEN, 0xc9c3b0, x, y, z + 0.012, r * 0.86, 0.01, { axis: 'z', seg: 22 }); const was = s.plain, turn = (t: number) => (1.25 - t * 1.5) * Math.PI; s.plain = true; for (let i = 0; i <= 8; i++) { const t = turn(i / 8), c = Math.cos(t), q = Math.sin(t); s.box(LINEN, i > 6 ? 0xa01c14 : 0x17171a, x + c * r * 0.7, y + q * r * 0.7, z + 0.0182, r * 0.18, r * 0.045, 0.002, { rz: t }); } const t = turn(at); s.box(LINEN, 0xa01c14, x + Math.cos(t) * r * 0.26, y + Math.sin(t) * r * 0.26, z + 0.021, r * 0.7, r * 0.055, 0.002, { rz: t }); s.plain = was; s.rod(SURF.steel, 0x1a1c20, x, y, z + 0.02, r * 0.1, 0.008, { axis: 'z', seg: 9 }); }
const faceRoom = (s: Sculpt, x: number, f: () => void) => inBase(s, { x, ry: Math.PI / 2 }, f);
/** Vee engine with its covers, exhaust and blower. */
export function dieselBlock(m: CarMats): Assembly {
  const a = new Assembly(m), { s } = a, green = 0x3c5548, red = 0x741a14; for (const e of [-1, 1]) { s.box(SURF.steel, 0x343a43, e * 0.4, 0.06, 0, 0.14, 0.12, 2.94, { r: 0.012 }); for (const z of [-1.1, 0, 1.1]) s.rod(SURF.rubber, 0x101114, e * 0.4, 0.15, z, 0.06, 0.07, { seg: 12 }); }
  s.add(profile([[-0.34, 0.16], [0.34, 0.16], [0.46, 0.36], [0.46, 0.66], [0.3, 0.8], [-0.3, 0.8], [-0.46, 0.66], [-0.46, 0.36]], 2.5, { bevel: 0.012, round: 0.03, front: true }), SURF.armour, green, {}, 30);
  for (const e of [-1, 1]) for (let i = 0; i < 6; i++) { const z = -1.02 + i * 0.408; inBase(s, { x: e * 0.27, y: 0.8, z, rz: -e * 0.52 }, () => { s.box(SURF.armour, green, 0, 0.1, 0, 0.33, 0.24, 0.37, { r: 0.012 }); s.box(SURF.alu, 0x8b929c, 0, 0.24, 0, 0.34, 0.05, 0.38, { r: 0.008 }); s.box(LACQUER, red, 0, 0.32, 0, 0.27, 0.13, 0.33, { r: 0.045 }); for (const q of [-1, 1]) s.rod(BRASS, GOLD, 0, 0.392, q * 0.09, 0.014, 0.018, { seg: 6 }); s.box(SURF.alu, 0x8b929c, 0, 0.383, 0, 0.12, 0.008, 0.1, { r: 0.003 }); }); if (e > 0) { s.box(SURF.armour, 0x4c6758, 0.466, 0.51, z, 0.026, 0.24, 0.3, { r: 0.012 }); for (const p of [-1, 1]) for (const q of [-1, 1]) s.rod(SURF.metal, 0x9aa2ad, 0.482, 0.51 + p * 0.09, z + q * 0.12, 0.011, 0.014, { axis: 'x', seg: 6 }); } s.limb(BRASS, 0x94683a, [e * 0.44, 0.74, z + 0.12], [e * 0.53, 1.02, z + 0.12], [[0, 0.008, 0.008], [1, 0.008, 0.008]], { seg: 6, smooth: 1 }); }
  // Exhaust in the vee, hot enough to have lost its paint
  s.rod(COPPER, 0x4c3a30, 0, 1.17, -0.06, 0.1, 2.36, { axis: 'z', seg: 16 }); for (let i = 0; i < 6; i++) { const z = -1.02 + i * 0.408; for (const e of [-1, 1]) s.limb(COPPER, 0x54402f, [e * 0.2, 1.02, z], [e * 0.05, 1.14, z], [[0, 0.055, 0.055], [1, 0.06, 0.06]], { seg: 9, smooth: 1 }); if (i < 5) flange(s, 0, 1.17, z + 0.204, 0.13, 'z', 0x5a4a40, 6); }
  s.add(new THREE.TorusGeometry(0.15, 0.085, 12, 24), SURF.alu, 0x7c848f, { y: 1.18, z: 1.24 }); s.add(lathe([[0.001, 0], [0.1, 0], [0.12, 0.05], [0.17, 0.12], [0.18, 0.14], [0.14, 0.14], [0.001, 0.04]], 20).rotateX(Math.PI / 2), SURF.alu, 0x9098a3, { y: 1.18, z: 1.3 }); s.rod(SURF.steel, 0x3a414b, 0, 0.52, 1.32, 0.42, 0.14, { axis: 'z', seg: 28 }); flange(s, 0, 0.52, 1.4, 0.3, 'z', DULL, 10); s.rod(SURF.steel, 0x4a525d, 0, 0.5, -1.34, 0.26, 0.16, { axis: 'z', seg: 24 }); s.rod(SURF.rubber, 0x121316, 0, 0.5, -1.38, 0.268, 0.05, { axis: 'z', seg: 24 });
  pipe(s, [[0.5, 0.3, -1.2], [0.52, 0.3, 1.1], [0.5, 0.62, 1.2]], 0.028, BRASS, 0x94683a); faceRoom(s, 0.5, () => { for (const [i, q] of [0.62, 0.35, 0.5].entries()) gauge(s, 1.0 - i * 0.17, 0.86, 0, 0.065, q); s.box(SURF.steel, 0x343a43, 0.83, 0.86, -0.02, 0.56, 0.18, 0.02, { r: 0.008 }); }); return a.seal(true);
}
/** Generator: a finned drum, open at the +z end so the copper can be seen. This one shows -x to the gangway. */
export function generator(m: CarMats, k: SteelMats): Assembly {
  const a = new Assembly(m), { s } = a, fins: [number, number][] = [[0.001, -0.72], [0.47, -0.72]]; for (let i = 0; i < 24; i++) { const z = -0.7 + i * 0.058; fins.push([0.46, z], [0.53, z + 0.008], [0.53, z + 0.02], [0.46, z + 0.03]); } fins.push([0.47, 0.7], [0.001, 0.7]); s.add(lathe(fins, 30).rotateX(Math.PI / 2), SURF.armour, 0x48535f, { y: 0.8, z: -0.25 }, 25);
  // Windings between the drum and the spoked end shield
  for (const r of [0.42, 0.33]) for (let i = 0; i < 22; i++) { const t = ((i + (r < 0.4 ? 0.5 : 0)) / 22) * 6.283; s.box(COPPER, i % 2 ? 0xa05a2a : 0x8a4a20, Math.cos(t) * r, 0.8 + Math.sin(t) * r, 0.62, 0.075, 0.05, 0.3, { rz: t, rx: 0.12, r: 0.016 }); } s.rod(SURF.satin, 0x0d0f12, 0, 0.8, 0.5, 0.29, 0.5, { axis: 'z', seg: 24 });
  for (const z of [0.47, 0.8]) s.add(new THREE.TorusGeometry(0.485, 0.034, 8, 30), SURF.steel, 0x4a525d, { y: 0.8, z }); for (let i = 0; i < 8; i++) { const t = (i / 8) * 6.283 + 0.2; s.box(SURF.steel, 0x4a525d, Math.cos(t) * 0.485, 0.8 + Math.sin(t) * 0.485, 0.635, 0.05, 0.04, 0.33, { rz: t, r: 0.008 }); if (i % 2) s.box(SURF.steel, 0x4a525d, Math.cos(t) * 0.28, 0.8 + Math.sin(t) * 0.28, 0.82, 0.4, 0.05, 0.035, { rz: t, r: 0.01 }); }
  s.rod(SURF.steel, 0x59616c, 0, 0.8, 0.86, 0.13, 0.14, { axis: 'z', seg: 20 }); s.rod(SURF.chrome, 0x9aa2ad, 0, 0.8, 1.1, 0.055, 0.5, { axis: 'z', seg: 16 }); flange(s, 0, 0.8, 1.08, 0.17, 'z'); s.box(SURF.armour, 0x48535f, 0, 0.45, 1.32, 0.5, 0.7, 0.24, { r: 0.03 }); s.rod(SURF.steel, 0x59616c, 0, 0.8, 1.32, 0.19, 0.27, { axis: 'z', seg: 22 });
  for (const e of [-1, 1]) { s.box(SURF.steel, 0x343a43, e * 0.38, 0.07, 0, 0.18, 0.14, 2.94, { r: 0.014 }); for (const z of [-0.8, 0.2]) s.box(SURF.armour, 0x3f4954, e * 0.36, 0.26, z, 0.2, 0.28, 0.16, { r: 0.016 }); } s.box(SURF.armour, 0x56626f, 0.02, 1.38, -0.3, 0.46, 0.22, 0.62, { r: 0.02 }); for (let i = 0; i < 3; i++) pipe(s, [[0.1, 1.4, -0.6], [0.2 + i * 0.07, 1.4, -1.0], [0.44, 1.2 - i * 0.12, -1.3]], 0.03, SURF.tyre, i === 1 ? 0x7a3a14 : 0x101114);
  inBase(s, { x: -0.214, ry: -Math.PI / 2 }, () => stencil(a, k, 7, 0.42, { x: -0.3, y: 1.38, z: 0 }, 0xc9a02c)); s.box(BRASS, GOLD, -0.532, 0.8, -0.25, 0.006, 0.1, 0.2, { r: 0.002 }); return a.seal(true);
}
/** Traction transformer: three wound columns in a laminated core behind a rail. */
export function transformer(m: CarMats, k: SteelMats): Assembly {
  const a = new Assembly(m), { s } = a; s.box(SURF.steel, 0x343a43, 0, 0.08, 0, 1.08, 0.16, 2.92, { r: 0.016 }); for (const y of [0.28, 1.3]) { for (let i = 0; i < 5; i++) s.box(SURF.steel, i % 2 ? 0x3c434d : 0x4a525d, -0.16 + i * 0.066 - 0.0, y, 0, 0.06, 0.22, 2.6, { r: 0.004 }); for (let i = 0; i < 6; i++) s.rod(SURF.metal, 0x9aa2ad, 0, y, -1.2 + i * 0.48, 0.02, 0.44, { axis: 'x', seg: 6 }); }
  const wound: [number, number][] = [[0.2, 0.42]]; for (let i = 0; i < 18; i++) { const y = 0.42 + i * 0.041; wound.push([0.33, y], [0.352, y + 0.012], [0.352, y + 0.026], [0.33, y + 0.038]); } wound.push([0.2, 1.17]); for (const [i, z] of [-0.86, 0, 0.86].entries()) { s.add(lathe(wound, 26), COPPER, [0x9a5426, 0x8c4a20, 0xa25c2c][i], { x: 0.04, z }); for (const y of [0.41, 1.18]) s.rod(SURF.polymer, 0x4a1d12, 0.04, y, z, 0.37, 0.03, { seg: 26 }); for (let j = 0; j < 6; j++) { const t = j * 1.047; s.box(SURF.polymer, 0x6a5a3c, 0.04 + Math.cos(t) * 0.356, 0.79, z + Math.sin(t) * 0.356, 0.018, 0.74, 0.03, { ry: -t, r: 0.004 }); } s.add(lathe([[0.001, 0], [0.05, 0], [0.03, 0.02], [0.055, 0.03], [0.03, 0.045], [0.05, 0.055], [0.02, 0.07], [0.001, 0.07]], 14), LACQUER, 0x5a2416, { x: 0.3, y: 1.41, z }); }
  s.box(COPPER, 0xa86a34, 0.3, 1.484, 0, 0.05, 0.012, 1.9, { r: 0.003 });
  // Guard rail with wire infill, and one small cyan lamp: it is live
  for (const y of [0.22, 1.02]) s.rod(SURF.satin, 0x8a6a1c, 0.55, y, 0, 0.018, 2.86, { axis: 'z', seg: 9 }); for (let i = 0; i < 5; i++) s.rod(SURF.satin, 0x8a6a1c, 0.55, 0.6, -1.4 + i * 0.7, 0.018, 0.88, { seg: 9 }); s.plain = true; for (let i = 0; i < 40; i++) s.box(SURF.steel, 0x6b737e, 0.55, 0.62, -1.37 + i * 0.0703, 0.005, 0.78, 0.005); for (let i = 0; i < 8; i++) s.box(SURF.steel, 0x6b737e, 0.552, 0.3 + i * 0.093, 0, 0.005, 0.005, 2.8); s.plain = false;
  faceRoom(s, 0.565, () => { s.box(SURF.satin, 0xb08a20, 0.9, 0.72, 0, 0.44, 0.14, 0.006, { r: 0.003 }); stencil(a, k, 6, 0.42, { x: 0.9, y: 0.72, z: 0.005 }, 0x14130f); s.box(SURF.satin, 0x23282f, -1.05, 0.8, 0.0, 0.1, 0.16, 0.03, { r: 0.008 }); s.rod(SURF.glow, hdr('#4fd8ff', 1.5), -1.05, 0.83, 0.017, 0.014, 0.01, { axis: 'z', seg: 10 }); }); return a.seal(true);
}
/** Row of switch cabinets. */
export function cabinets(m: CarMats, k: SteelMats): Assembly {
  const a = new Assembly(m), { s } = a, r = seeded(12), c = 0x5d6a72; s.box(SURF.satin, 0x14161a, -0.02, 0.05, 0, 1.0, 0.1, 2.9); s.box(SURF.armour, c, -0.04, 0.79, 0, 1.02, 1.4, 2.96, { r: 0.014 }); faceRoom(s, 0.47, () => {
    for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.98; s.box(SURF.armour, new THREE.Color(c).multiplyScalar(1.14 + (i % 2) * 0.1), x, 0.8, 0.018, 0.92, 1.32, 0.036, { r: 0.012 }); s.box(SURF.steel, 0x343a43, x + 0.38, 0.78, 0.05, 0.036, 0.2, 0.02, { r: 0.006 }); s.limb(SURF.steel, 0x8d959f, [x + 0.38, 0.8, 0.06], [x + 0.38, 0.68, 0.075], [[0, 0.011, 0.011], [1, 0.013, 0.009]], { seg: 8 }); for (const y of [0.3, 1.3]) s.rod(SURF.steel, 0x343a43, x - 0.45, y, 0.03, 0.014, 0.1, { seg: 8 }); s.plain = true; for (let j = 0; j < 6; j++) s.box(SURF.satin, 0x0b0d10, x, 0.24 + j * 0.036, 0.037, 0.5, 0.014, 0.004); s.plain = false;
      if (i !== 1) { for (const q of [-1, 1]) gauge(s, x + q * 0.16 - 0.06, 1.22, 0.05, 0.095, 0.25 + r() * 0.5); for (let j = 0; j < 5; j++) { const on = r() < 0.45; s.rod(SURF.steel, 0x23282f, x - 0.28 + j * 0.11, 1.03, 0.044, 0.024, 0.02, { axis: 'z', seg: 12 }); s.rod(SURF.lens, on ? [0x2f9a5a, 0xd08a1c, 0x2f9a5a, 0xd8d0b0, 0x2f9a5a][j] : 0x1c1410, x - 0.28 + j * 0.11, 1.03, 0.056, 0.016, 0.012, { axis: 'z', seg: 10 }); } for (let j = 0; j < 4; j++) { s.box(SURF.polymer, 0x15171b, x - 0.25 + j * 0.13, 0.84, 0.044, 0.07, 0.12, 0.016, { r: 0.006 }); s.box(SURF.chrome, 0xb0b6bf, x - 0.25 + j * 0.13, 0.84 + (r() < 0.5 ? 0.016 : -0.016), 0.064, 0.014, 0.05, 0.028, { rx: r() < 0.5 ? 0.5 : -0.5, r: 0.004 }); } }
      else { s.box(SURF.satin, 0x0c0e12, x - 0.04, 1.12, 0.04, 0.56, 0.36, 0.012, { r: 0.006 }); frame(s, SURF.steel, 0x343a43, x - 0.04, 1.12, 0.044, 0.56, 0.36, 0.022, 0.02, 0.005); for (let j = 0; j < 9; j++) { s.box(SURF.polymer, [0x23262c, 0x2f343c][j % 2], x - 0.26 + j * 0.055, 1.12, 0.05, 0.044, 0.22, 0.014, { r: 0.003 }); s.box(SURF.polymer, r() < 0.8 ? 0x111215 : 0x8a1a14, x - 0.26 + j * 0.055, 1.13 + (r() < 0.8 ? 0.03 : -0.03), 0.062, 0.02, 0.05, 0.018, { r: 0.003 }); } stencil(a, k, 7, 0.5, { x: x - 0.04, y: 0.72, z: 0.038 }, 0xc9a02c); } }
  }); s.box(SURF.steel, 0x3c434d, -0.04, 1.49, 0, 1.0, 0.02, 2.9, { r: 0.006 }); return a.seal(true);
}
/** Compressor turbine: intake with blades at the near end, bolted casing, lagged hot end. */
export function turbine(m: CarMats): Assembly {
  const a = new Assembly(m), { s } = a, Y = 0.86, along = (pts: [number, number][], seg = 30) => lathe(pts, seg).rotateX(Math.PI / 2); s.add(along([[0.3, -0.5], [0.42, -0.5], [0.42, -0.1], [0.34, 0.1], [0.32, 0.42], [0.46, 0.84], [0.53, 1.18], [0.54, 1.3], [0.5, 1.34], [0.46, 1.26], [0.4, 0.95], [0.001, 0.8]]), SURF.alu, 0x7f8893, { y: Y }, 35);
  for (let i = 0; i < 18; i++) { const t = (i / 18) * 6.283; s.box(SURF.steel, 0x8d959f, Math.cos(t) * 0.27, Y + Math.sin(t) * 0.27, 1.08, 0.34, 0.008, 0.11, { rz: t, rx: 0.7, r: 0.002 }); } s.add(along([[0.001, 1.24], [0.05, 1.21], [0.09, 1.14], [0.1, 1.0]], 18), SURF.chrome, 0xa4abb5, { y: Y }); flange(s, 0, Y, -0.1, 0.48, 'z', DULL, 18); flange(s, 0, Y, 0.44, 0.38, 'z', DULL, 14);
  // Hot end wrapped in quilted lagging, held by bands
  s.add(grid(Array.from({ length: 15 }, (_, i) => Array.from({ length: 34 }, (_, j): V3 => { const t = (j / 34) * 6.283, z = -1.36 + i * 0.058, r = 0.45 + 0.02 * Math.abs(Math.sin(i * 0.785)) * Math.abs(Math.sin(t * 5)); return [Math.cos(t) * r, Y + Math.sin(t) * r, z]; })), { ring: true, caps: true }), CANVAS, 0x9a9488, {}, 60); for (const z of [-1.3, -0.95, -0.6]) s.add(new THREE.TorusGeometry(0.468, 0.012, 5, 32), SURF.steel, 0x8d959f, { y: Y, z });
  for (const z of [-0.95, 0.24, 1.0]) { s.box(SURF.steel, 0x3c434d, 0, 0.27, z, 0.72, 0.42, 0.09, { r: 0.012 }); } for (const e of [-1, 1]) s.box(SURF.steel, 0x343a43, e * 0.4, 0.06, 0, 0.14, 0.12, 2.92, { r: 0.012 });
  pipe(s, [[0.2, 0.62, 0.26], [0.5, 0.42, 0.26], [0.5, 0.42, -1.2]], 0.036, COPPER, 0x7a4a26); flange(s, 0.5, 0.42, -0.4, 0.07, 'z', DULL, 6); s.box(SURF.steel, DULL, 0.5, 0.42, -0.72, 0.09, 0.1, 0.12, { r: 0.014 }); valve(s, 0.565, 0.5, -0.72, 0.075); faceRoom(s, 0.47, () => gauge(s, -0.28, 1.28, 0, 0.075, 0.7)); s.rod(SURF.steel, DULL, 0.42, 1.2, 0.28, 0.014, 0.18, { seg: 8 }); return a.seal(true);
}
/** Ladder tray with cables along the carriage: middle at the origin, runs along z. */
export function cableTray(m: CarMats, len: number, seed: number): Assembly { const a = new Assembly(m), { s } = a, r = seeded(seed); for (const e of [-1, 1]) s.box(SURF.steel, DULL, e * 0.16, 0, 0, 0.014, 0.07, len, { r: 0.003 }); s.plain = true; for (let i = 0; i < len / 0.4; i++) s.box(SURF.steel, DULL, 0, -0.025, -len / 2 + 0.2 + i * 0.4, 0.31, 0.012, 0.03); s.plain = false; for (let i = 0; i < 8; i++) { const x = -0.13 + i * 0.037, c = [0x101114, 0x15171b, 0x6e2a12, 0x101114, 0x23364a, 0x15171b, 0x101114, 0x7a5c16][i], n = 9; for (let j = 0; j < n; j++) { const z = (q: number) => -len / 2 + (q * len) / n, w = (q: number) => x + Math.sin(q * 1.7 + i * 2.1) * 0.012; s.limb(SURF.tyre, c, [w(j), 0.0 + (i % 3) * 0.006, z(j)], [w(j + 1), (i % 3) * 0.006, z(j + 1)], [[0, 0.013 + (i % 3) * 0.004, 0.013 + (i % 3) * 0.004], [1, 0.013 + (i % 3) * 0.004, 0.013 + (i % 3) * 0.004]], { seg: 6, smooth: 1 }); } } void r; return a.seal(); }

/** What the driver reads: line ahead, speed, engine, brakes. Four across. */
export function cabScreens(): THREE.Texture {
  const [c, g] = canvas(1024, 192), t = texture(c, true, false), draw = () => { g.fillStyle = '#070603'; g.fillRect(0, 0, 1024, 192); g.lineWidth = 3; g.textBaseline = 'middle'; const amber = '#ffb84a', dim = '#7a5420', text = (q: string, x: number, y: number, z: number, col = amber, f = LATIN) => { g.fillStyle = col; g.font = `700 ${z}px ${f}`; g.fillText(q, x, y); };
    g.strokeStyle = dim; g.beginPath(); for (let i = 0; i < 6; i++) { g.moveTo(16, 40 + i * 26); g.lineTo(240, 40 + i * 26); } g.stroke(); g.strokeStyle = amber; g.lineWidth = 5; g.beginPath(); g.moveTo(16, 150); g.bezierCurveTo(70, 150, 80, 80, 130, 96); g.bezierCurveTo(180, 112, 190, 50, 240, 54); g.stroke(); text('勾配', 16, 22, 22, amber, JP);
    text('158', 276, 92, 96); text('km/h', 446, 120, 24, dim); g.fillStyle = dim; g.fillRect(276, 154, 220, 14); g.fillStyle = amber; g.fillRect(276, 154, 168, 14); text('速度', 276, 22, 22, amber, JP);
    for (let i = 0; i < 9; i++) { g.fillStyle = i === 6 ? '#ff5a3a' : amber; const h = [70, 84, 78, 90, 66, 88, 112, 80, 74][i]; g.fillRect(534 + i * 24, 170 - h, 14, h); } text('機関', 534, 22, 22, amber, JP); text('制動', 790, 22, 22, amber, JP); ['5.0 bar', '4.8 bar', 'LOCKED'].forEach((q, i) => text(q, 790, 62 + i * 44, 32, i === 2 ? '#ff5a3a' : amber)); t.needsUpdate = true; }; draw(); void document.fonts?.load('700 20px "Chakra Petch"').then(draw); return t;
}
export const DESK_SCREENS = [-1.28, -0.62, 0.62, 1.28];
/** Driver's desk, 3.6 by 1.05 by 0.7. It faces +z, where the driver stands. */
export function driverDesk(m: CarMats): Assembly {
  const a = new Assembly(m), { s } = a, r = seeded(5), grey = 0x3b454e, side: [number, number][] = [[-0.34, 0], [-0.34, 1.0], [-0.27, 1.045], [-0.12, 1.04], [0.3, 0.86], [0.345, 0.82], [0.33, 0.74], [0.2, 0.7], [0.16, 0]]; s.add(profile(side, 3.52, { bevel: 0.008, round: 0.03 }), SURF.armour, grey, {}, 30); for (const e of [-1, 1]) s.add(profile(side.map(([z, y]): [number, number] => [z * 1.015, y * 1.004]), 0.05, { bevel: 0.01, round: 0.03 }), SURF.satin, 0x262c33, { x: e * 1.775 }, 30);
  s.rod(SURF.leather, 0x1c1512, 0, 0.8, 0.335, 0.032, 3.44, { axis: 'x', seg: 12 }); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.86; s.box(SURF.armour, 0x4a555f, x, 0.38, 0.165, 0.78, 0.6, 0.02, { r: 0.012 }); s.box(SURF.steel, 0x8d959f, x + 0.3, 0.42, 0.18, 0.03, 0.12, 0.014, { r: 0.004 }); }
  // Everything on the slope is laid out in its own plane
  inBase(s, { y: 0.955, z: 0.09, rx: 0.405 }, () => inBase(s, { rx: -Math.PI / 2 }, () => {
    for (const x of DESK_SCREENS) { s.box(SURF.polymer, 0x14161a, x, 0.03, 0.012, 0.52, 0.32, 0.04, { r: 0.014 }); for (let i = 0; i < 5; i++) s.box(SURF.polymer, 0x2a2f36, x - 0.18 + i * 0.09, -0.155, 0.02, 0.06, 0.028, 0.014, { r: 0.004 }); } gauge(s, -0.2, 0.09, 0.012, 0.085, 0.72); gauge(s, 0.2, 0.09, 0.012, 0.085, 0.44); gauge(s, 0, 0.13, 0.012, 0.06, 0.6);
    s.box(SURF.steel, 0x23282f, 0, -0.08, 0.01, 0.5, 0.17, 0.014, { r: 0.006 }); s.plain = true; s.box(SURF.satin, 0x050506, 0, -0.08, 0.018, 0.03, 0.15, 0.003); s.plain = false; for (const q of [-1, 1]) for (let i = 0; i < 4; i++) { const x = q * (0.09 + i * 0.045); s.rod(SURF.lens, [0x2f9a5a, 0xc98a1c, 0x1c1410, 0x8a1a14][i], x, -0.03, 0.022, 0.012, 0.014, { axis: 'z', seg: 9 }); s.box(SURF.chrome, 0xb0b6bf, x, -0.1 + (r() - 0.5) * 0.02, 0.03, 0.01, 0.034, 0.03, { rx: r() - 0.5, r: 0.003 }); }
  })); for (const e of [-1, 1]) { s.limb(SURF.steel, 0x9aa2ad, [e * 0.93, 0.94, 0.12], [e * 0.93, 1.03, 0.16], [[0, 0.011, 0.011], [1, 0.01, 0.01]], { seg: 8 }); s.ball(SURF.polymer, 0x121316, e * 0.93, 1.03, 0.16, 0.024, 0.024, 0.024, 10); }
  return a.seal(true);
}
/** Frame of the windscreen, wipers and all; the room is towards +z. Panes go between the posts, 1.95 by 1.3 m at x -1.1 and 1.1. */
export function windscreen(m: CarMats): Assembly {
  const a = new Assembly(m), { s } = a, c = 0x46525f, dark = 0x343c46; s.box(SURF.armour, c, 0, 0.46, 0, HALF * 2, 0.92, 0.2, { r: 0.014 }); s.box(SURF.armour, c, 0, 2.66, 0, HALF * 2, 0.62, 0.2, { r: 0.014 }); s.box(SURF.steel, dark, 0, 0.965, 0.05, HALF * 2, 0.09, 0.26, { r: 0.03 }); s.box(SURF.steel, dark, 0, 2.36, 0.03, HALF * 2, 0.1, 0.24, { r: 0.03 }); for (const x of [-2.2, 0, 2.2]) s.add(profile([[-0.12, 0.92], [0.12, 0.96], [0.12, 2.36], [-0.12, 2.4]], x ? 0.2 : 0.15, { bevel: 0.022, round: 0.02 }), SURF.armour, dark, { x }, 30);
  for (const e of [-1, 1]) { frame(s, SURF.rubber, 0x0d0e10, e * 1.09, 1.66, 0, 1.9, 1.26, 0.035, 0.06, 0.01); for (let i = 0; i < 4; i++) for (const y of [0.965, 2.36]) s.rod(SURF.metal, 0x8d959f, e * (0.35 + i * 0.5), y, y < 1 ? 0.182 : 0.152, 0.013, 0.012, { axis: 'z', seg: 6 }); s.rod(SURF.steel, 0x23282f, e * 0.7, 1.06, -0.09, 0.035, 0.07, { axis: 'z', seg: 12 }); bar(s, SURF.steel, 0x23282f, [e * 0.7, 1.06, -0.12], [e * 1.12, 1.72, -0.11], 0.024, 0.012); bar(s, SURF.rubber, 0x0a0b0d, [e * 0.92, 1.3, -0.1], [e * 1.36, 2.08, -0.1], 0.012, 0.03); // Wiper, stopped halfway
    s.rod(CANVAS, 0x3a4238, e * 1.1, 2.29, 0.12, 0.045, 1.7, { axis: 'x', seg: 12 }); s.box(SURF.steel, 0x8d959f, e * 1.1, 2.235, 0.12, 1.72, 0.012, 0.016, { r: 0.004 }); }
  s.rod(SURF.steel, DULL, 0, 1.045, 0.15, 0.022, 4.1, { axis: 'x', seg: 9 }); return a.seal();
}
/** Seat for the second driver, folded up against the side wall: x along the wall, z into the room. */
export function tipUpSeat(m: CarMats): Assembly { const a = new Assembly(m), { s } = a; s.box(SURF.steel, 0x343c46, 0, 0.72, 0.13, 0.4, 0.9, 0.04, { r: 0.012 }); s.add(cushion(0.42, 0.42, 0.07, 12, 9, (x) => 0.6 + 0.4 * FLUTE(x), 0.012), SURF.leather, 0x2a1d17, { y: 0.66, z: 0.16, rx: Math.PI / 2 - 0.08 }, 70); s.add(cushion(0.42, 0.34, 0.06, 12, 7, (x) => 0.6 + 0.4 * FLUTE(x), 0.012), SURF.leather, 0x2a1d17, { y: 1.12, z: 0.15, rx: Math.PI / 2 }, 70); for (const e of [-1, 1]) s.limb(SURF.steel, 0x8d959f, [e * 0.22, 0.42, 0.14], [e * 0.22, 0.86, 0.2], [[0, 0.012, 0.012], [1, 0.012, 0.012]], { seg: 7, smooth: 1 }); return a.seal(); }

// ---- Open wagon ---------------------------------------------------------------------------------------------------------
/** Blown snow, w by d. Its rim dips under the boards, so every plank cuts the edge at its own height. */
/** A soft heap that sinks into the planks at its edge, `w` by `d` over all. */
export function drift(s: Sculpt, x: number, z: number, w: number, d: number, h: number, seed: number) { s.add(swell(w / 2.6, d / 2.6, h, seed), SURF.snow, FROST, { x, z, y: -0.004 }, 80); }
/** Planks across the wagon with snow packed in the gaps, side beams, stakes with chains, and drifts where the wind drops them. */
export function wagonDeck(len: number): THREE.BufferGeometry {
  const s = new Sculpt(), r = seeded(27), n = Math.round(len / 0.235), step = len / n; s.box(SURF.snow, FROST, 0, -0.035, 0, 5.2, 0.04, len); s.plain = true;
  for (let i = 0; i < n; i++) { const z = -len / 2 + (i + 0.5) * step, tone = new THREE.Color([0x5a4c3e, 0x4a4038, 0x665646, 0x3f3833][Math.floor(r() * 4)]).multiplyScalar(0.75 + r() * 0.4), cut = (r() - 0.5) * 1.6; if (r() < 0.3) for (const [x, w] of [[(cut - 2.58) / 2, cut + 2.56], [(cut + 2.58) / 2, 2.56 - cut]]) s.box(SURF.wood, tone, x, -0.018 + r() * 0.004, z, w, 0.04, step - 0.022 - r() * 0.012); else s.box(SURF.wood, tone, 0, -0.018 + r() * 0.005, z, 5.15, 0.04, step - 0.02 - r() * 0.014, { ry: (r() - 0.5) * 0.002 }); if (i % 2) for (const x of [-2.3, -0.75, 0.75, 2.3]) s.box(SURF.metal, 0x6a5a50, x, 0.005, z + (r() - 0.5) * 0.05, 0.022, 0.006, 0.022); } s.plain = false;
  for (const e of [-1, 1]) {
    // Side beam: a channel with ribs, and the rail for the stakes on it
    s.box(SURF.armour, 0x3a434e, e * 2.66, -0.2, 0, 0.09, 0.4, len, { r: 0.012 }); for (const y of [-0.38, 0.0]) s.box(SURF.armour, 0x485361, e * 2.68, y, 0, 0.15, 0.045, len, { r: 0.012 }); for (let z = -10.8; z <= 10.81; z += 2.4) {
      s.box(SURF.armour, 0x485361, e * 2.72, -0.2, z, 0.07, 0.36, 0.1, { r: 0.012 }); s.box(SURF.steel, 0x3a414b, e * 2.6, 0.03, z, 0.13, 0.06, 0.2, { r: 0.01 }); for (const q of [-1, 1]) s.rod(SURF.metal, 0x8d959f, e * 2.58, 0.065, z + q * 0.07, 0.013, 0.02, { seg: 6 }); s.rod(SURF.steel, 0x59616c, e * 2.62, 0.5, z, 0.03, 0.96, { seg: 12 }); s.ball(SURF.snow, FROST, e * 2.62, 1.025, z, 0.04, 0.026, 0.045, 9);
      s.add(new THREE.TorusGeometry(0.045, 0.011, 6, 14).rotateY(Math.PI / 2), SURF.steel, 0x7c848f, { x: e * 2.55, y: 0.09, z: z + 0.3, rz: e * 0.4 });
    }
    // Top rail with snow on it, chain below
    s.rod(SURF.satin, 0x8a6a1c, e * 2.62, 0.975, 0, 0.028, len, { axis: 'z', seg: 12 }); for (let z = -10.7; z < 10.4; z += 0.5 + r() * 1.1) { const l = 0.25 + r() * 0.6; if (r() < 0.72) s.add(new THREE.SphereGeometry(1, 9, 5, 0, 6.2832, 0, 1.6).scale(0.034, 0.024 + r() * 0.018, l / 2), SURF.snow, FROST, { x: e * 2.62, y: 0.992, z: z + l / 2 }); }
    s.rod(SURF.steel, 0x59616c, e * 2.62, 0.5, 0, 0.016, len, { axis: 'z', seg: 8 });
    // Drifts against the rail
for (let z = -10.4, k = 0; z < 10.2; k++) { const l = 1.4 + r() * 2.6; drift(s, e * (2.5 + r() * 0.06), Math.max(-len / 2 + l * 0.75, Math.min(len / 2 - l * 0.75, z + l / 2)), 0.62 + r() * 0.6, l * 1.35, 0.09 + r() * 0.13, 200 + k + e * 40); z += l * (0.7 + r() * 0.5); }
  }
  return s.merge()!;
}
/** Shipping container, w by h by d, doors at +z. Corrugated, rusted, with castings at the corners. */
export function container(m: CarMats, k: SteelMats, w: number, h: number, d: number, c: RGB, text: number): Assembly {
  const a = new Assembly(m), { s } = a, base = new THREE.Color(c), dark = base.clone().multiplyScalar(0.6); s.box(SURF.satin, 0x0c0e11, 0, h / 2, 0, w - 0.16, h - 0.12, d - 0.16);
  const wall = (span: number, at: Place) => { const n = Math.round(span / 0.26), rows: V3[][] = [0.1, h * 0.36, h * 0.7, h - 0.1].map((y) => { const row: V3[] = [], step = (span - 0.16) / n; for (let i = 0; i < n; i++) { const x = -span / 2 + 0.08 + i * step; row.push([x, y, 0], [x + step * 0.34, y, 0], [x + step * 0.5, y, -0.042], [x + step * 0.84, y, -0.042]); } row.push([span / 2 - 0.08, y, 0]); return row; }), g = outward(grid(rows), [0, h / 2, -9]).toNonIndexed(), p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 1.9 + (at.ry ?? 0); uv[i * 2 + 1] = p.getY(i) / 2.1; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals(); a.shape(k.rust, g, base, at); };
  wall(d, { x: w / 2 - 0.02, ry: Math.PI / 2 }); wall(d, { x: -w / 2 + 0.02, ry: -Math.PI / 2 }); wall(w, { z: -d / 2 + 0.02, ry: Math.PI }); a.board(k.rust, base, 0, h - 0.05, 0, w - 0.08, 0.05, d - 0.08, { tile: 1.8 });
  // Frame and castings
  for (const x of [-1, 1]) for (const z of [-1, 1]) { s.box(SURF.armour, dark, x * (w / 2 - 0.045), h / 2, z * (d / 2 - 0.045), 0.09, h - 0.1, 0.09, { r: 0.012 }); for (const y of [0.06, h - 0.06]) { s.box(SURF.steel, 0x3a3f47, x * (w / 2 - 0.06), y, z * (d / 2 - 0.07), 0.12, 0.12, 0.14, { r: 0.016 }); s.rod(SURF.satin, 0x050506, x * (w / 2), y, z * (d / 2 - 0.07), 0.028, 0.006, { axis: 'x', seg: 10 }); } } for (const y of [0.05, h - 0.05]) { for (const x of [-1, 1]) s.box(SURF.armour, dark, x * (w / 2 - 0.035), y, 0, 0.07, 0.1, d - 0.2, { r: 0.012 }); for (const z of [-1, 1]) s.box(SURF.armour, dark, 0, y, z * (d / 2 - 0.035), w - 0.2, 0.1, 0.07, { r: 0.012 }); }
  // Doors: two leaves, seals, four locking bars with cams and handles
  const z = d / 2; for (const e of [-1, 1]) { a.board(k.rust, base, e * (w / 4 - 0.02), h / 2, z - 0.05, w / 2 - 0.1, h - 0.2, 0.03, { tile: 1.9, shift: e * 0.3 }); for (const y of [0.3, 0.5, 0.7]) s.box(SURF.armour, base.clone().multiplyScalar(0.85), e * (w / 4 - 0.02), h * y, z - 0.034, w / 2 - 0.2, 0.05, 0.02, { r: 0.008 }); s.box(SURF.rubber, 0x0b0c0e, e * 0.022, h / 2, z - 0.036, 0.03, h - 0.2, 0.014, { r: 0.004 });
    for (const u of [0.13, 0.33]) { const x = e * w * u; s.rod(SURF.steel, 0x7c848f, x, h / 2, z - 0.012, 0.014, h - 0.14, { seg: 8 }); for (const y of [0.12, h * 0.36, h * 0.64, h - 0.12]) s.box(SURF.steel, 0x59616c, x, y, z - 0.014, 0.07, 0.05, 0.028, { r: 0.006 }); s.limb(SURF.steel, 0x8d959f, [x, h * 0.45, z], [x + e * 0.2 * (u < 0.2 ? 1 : -1), h * 0.445, z + 0.004], [[0, 0.011, 0.011], [1, 0.011, 0.008]], { seg: 7 }); } for (const y of [0.25, 0.5, 0.78]) s.box(SURF.steel, 0x3a3f47, e * (w / 2 - 0.08), h * y, z - 0.012, 0.09, 0.1, 0.03, { r: 0.008 }); }
  stencil(a, k, text, 0.62, { x: w * 0.235, y: h * 0.83, z: z - 0.031 }); for (const e of [-1, 1]) stencil(a, k, 0, 1.3, { x: e * (w / 2 + 0.002), y: h * 0.66, z: 0.15, ry: (e * Math.PI) / 2 }); return a.seal(true);
}
/** Snow lying on a load, w by d: thick in the middle, worn round at the corners by the wind of the train, a lip and icicles along the sides. */
export function snowCap(s: Sculpt, x: number, y: number, z: number, w: number, d: number, seed: number) {
  const r = seeded(seed); cap(s, x, y - 0.004, z, w + 0.1, d + 0.1, 0.11 + r() * 0.05, seed, DETAIL.lite ? 9 : 16, 0.11);
  // A second, smaller drift on the side away from the wind
  cap(s, x + (r() - 0.5) * w * 0.3, y + 0.055, z + d * 0.16, w * 0.62, d * 0.5, 0.075, seed + 40, DETAIL.lite ? 7 : 12, 0.3);
  for (let i = 0; i < 9; i++) if (r() < 0.75) { const e = i % 2 ? 1 : -1; icicle(s, x + e * (w / 2 + 0.004), y + 0.008, z + (r() - 0.5) * (d - 0.5), 0.05 + r() * r() * 0.24, 0.008 + r() * 0.008); }
}
/** Chain from a ring in the deck to the top of a load, with a lever binder in it. */
export function tieDown(s: Sculpt, from: V3, to: V3) { const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), len = a.distanceTo(b), n = Math.floor(len / 0.062), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()), link = new THREE.TorusGeometry(0.021, 0.0066, 5, 9).scale(1, 1.7, 1), one = new THREE.Vector3(1, 1, 1); for (let i = 0; i < n; i++) s.add(link, SURF.steel, 0x6b737e, new THREE.Matrix4().compose(a.clone().lerp(b, (i + 0.5) / n), q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i % 2) * 1.571)), one)); const mid = a.clone().lerp(b, 0.34), up = a.clone().lerp(b, 0.52); s.limb(SURF.satin, 0x8a2a14, [mid.x, mid.y, mid.z], [up.x, up.y, up.z], [[0, 0.02, 0.026], [0.2, 0.017, 0.022], [1, 0.012, 0.014]], { seg: 8 }); }
/** Guard at the side of an open gangway: bent tube, mesh, toe board and a worn yellow band. Runs along z, middle at the origin. */
export function gangwayGuard(m: CarMats): Assembly {
  const a = new Assembly(m), { s } = a, L = 0.78; for (const [from, to] of [[[0, 0, -L], [0, 0.93, -L]], [[0, 0.93, -L], [0, 1.03, -L + 0.1]], [[0, 1.03, -L + 0.1], [0, 1.03, L - 0.1]], [[0, 1.03, L - 0.1], [0, 0.93, L]], [[0, 0.93, L], [0, 0, L]], [[0, 0.56, -L], [0, 0.56, L]]] as [V3, V3][]) { s.limb(SURF.satin, 0x59616c, from, to, [[0, 0.022, 0.022], [1, 0.022, 0.022]], { seg: 10, smooth: 1 }); s.ball(SURF.satin, 0x59616c, ...to, 0.0225, 0.0225, 0.0225, 9); }
  s.rod(SURF.satin, 0xa07c1c, 0, 1.03, 0, 0.026, 0.9, { axis: 'z', seg: 12 }); s.box(SURF.steel, 0x3a414b, 0, 0.09, 0, 0.012, 0.18, L * 2, { r: 0.004 }); for (const e of [-1, 1]) { s.box(SURF.steel, 0x3a414b, 0, 0.015, e * L, 0.13, 0.03, 0.13, { r: 0.008 }); for (const q of [-1, 1]) s.rod(SURF.metal, 0x8d959f, q * 0.042, 0.036, e * L, 0.011, 0.018, { seg: 6 }); }
  s.plain = true; for (let i = 0; i < 15; i++) s.box(SURF.steel, 0x6b737e, 0, 0.38, -0.7 + i * 0.1, 0.006, 0.36, 0.006); for (let i = 0; i < 4; i++) s.box(SURF.steel, 0x6b737e, 0.004, 0.24 + i * 0.09, 0, 0.006, 0.006, L * 2); s.plain = false; for (const z of [-0.42, 0.28]) s.add(new THREE.SphereGeometry(1, 9, 5, 0, 6.2832, 0, 1.6).scale(0.03, 0.03, 0.2), SURF.snow, FROST, { y: 1.045, z }); return a.seal();
}
