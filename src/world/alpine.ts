import * as THREE from 'three';
import { hdr } from './materials';
import { DETAIL } from './detail';
import { lerp, seeded, smooth } from './random';
import { SURF, Sculpt, grid, outward, place, profile, swell, tube, type Ring, type Surf, type V3 } from './sculpt';
import { OILED_OAK, OILED_RED, OLD_WOOD, PAINTED, PLANED, woven } from './timber';

/** Things that stand in the snow on the mountain. Like props.ts: each fills the solid box it is given, `x`/`z` is the middle, `y` 0 the ground. */
type RGB = THREE.ColorRepresentation;
export const SNOW: Surf = SURF.snow;
/** Lake ice: a little of its own light, because it carries the light of the sky inside. */
export const ICE: Surf = [0.09, 0, 0.1, 2.2];
const WHITE = 0xdde6f5;
const stand = (s: Sculpt, x: number, z: number, ry: number, f: () => void, y = 0) => { const old = s.base; s.base = place({ x, y, z, ry }); f(); s.base = old; s.bake({ ground: y < 0.01 }); };

/** Snow blown against the foot of something. */
export function drift(s: Sculpt, x: number, z: number, rx: number, rz: number, h: number, ry = 0) {
  const at = place({ x, z, ry }); s.lay(swell(rx, rz, h, Math.round(x * 13 + z * 7 + rx * 31)), s.base ? s.base.clone().multiply(at) : at);
}
/** Snow that a fence has caught: a long back, steep on the side of the boards (+z), running out softly on the other. `half` its length, `h` its height. */
function ridge(half: number, h: number, seed: number): THREE.BufferGeometry {
  const n = DETAIL.lite ? 12 : 30, m = DETAIL.lite ? 9 : 18, a = seed * 1.7, rows: V3[][] = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1, x = u * half * 1.22, end = (1 - Math.abs(u) ** 3.2) ** 1.4, wave = 1 + 0.07 * Math.sin(x * 2.1 + a) + 0.04 * Math.sin(x * 4.7 + a * 2);
    rows.push(Array.from({ length: m + 1 }, (_, j): V3 => { const v = (j / m) * 2 - 1, reach = v > 0 ? 0.62 : 1.25, z = v * reach * (0.55 + 0.45 * end); return [x, h * end * wave * Math.max(0, 1 - Math.abs(v) ** (v > 0 ? 2.2 : 1.7)) ** 1.35 - 0.04 * Math.max(Math.abs(u), Math.abs(v)) ** 6, z]; }));
  }
  return outward(grid(rows), [0, -9, 0]);
}
/** A thick soft layer lying on a flat top. */
export function snowCap(s: Sculpt, x: number, y: number, z: number, w: number, d: number, h = 0.16, seed = 1) {
  const r = seeded(seed * 77 + 3), e = 0.06, wob = () => (r() - 0.5) * 0.07;
  s.add(tube([[0, w / 2 - 0.02, d / 2 - 0.02], [h * 0.35, w / 2 + e, d / 2 + e, wob(), wob()], [h * 0.75, w / 2 - 0.03, d / 2 - 0.03, wob(), wob()], [h, w * 0.36, d * 0.36, wob() * 2, wob() * 2]] as Ring[], { seg: 24, square: 7, folds: 0.012, seed }), SNOW, WHITE, { x, y, z }, 75);
}

type Face = V3[];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
/** Cuts a convex block with a plane and closes the cut. Keeps the side where n·p is below `d`. */
function cleave(faces: Face[], n: V3, d: number): Face[] {
  const out: Face[] = [], rim: V3[] = [];
  for (const f of faces) {
    const q: Face = [];
    f.forEach((a, i) => { const b = f[(i + 1) % f.length], da = dot(a, n) - d, db = dot(b, n) - d; if (da <= 0) q.push(a); if (da < 0 !== db < 0) { const t = da / (da - db), p: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; q.push(p); rim.push(p); } });
    if (q.length > 2) out.push(q);
  }
  if (rim.length > 2) {
    const c = [0, 1, 2].map((k) => rim.reduce((s, p) => s + p[k], 0) / rim.length) as V3, u = Math.abs(n[1]) > 0.7 ? unit(1, -n[0] / n[1], 0) : unit(-n[2], 0, n[0]), v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const turn = (p: V3) => { const e: V3 = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; return Math.atan2(dot(e, v), dot(e, u)); };
    const lid = rim.map((p) => [turn(p), p] as const).sort((p, q) => p[0] - q[0]).filter(([, p], i, l) => { const [, q] = l[(i + 1) % l.length]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-3; }).map(([, p]) => p);
    if (lid.length > 2) out.push(lid);
  }
  return out;
}
const slab = (a: number, y0: number, y1: number, c: number): Face[] => [[[-a, y0, -c], [a, y0, -c], [a, y0, c], [-a, y0, c]], [[-a, y1, -c], [-a, y1, c], [a, y1, c], [a, y1, -c]], [[-a, y0, -c], [-a, y1, -c], [a, y1, -c], [a, y0, -c]], [[-a, y0, c], [a, y0, c], [a, y1, c], [-a, y1, c]], [[-a, y0, -c], [-a, y0, c], [-a, y1, c], [-a, y1, -c]], [[a, y0, -c], [a, y1, -c], [a, y1, c], [a, y0, c]]];
/** The plane each face lies in, facing out. */
const planesOf = (faces: Face[]): [n: V3, d: number][] => {
  const all = faces.flat(), mid = [0, 1, 2].map((k) => all.reduce((s, p) => s + p[k], 0) / all.length) as V3;
  return faces.map((f) => { let n: V3 = [0, 0, 0]; f.forEach((a, i) => { const b = f[(i + 1) % f.length]; n = [n[0] + (a[1] - b[1]) * (a[2] + b[2]), n[1] + (a[2] - b[2]) * (a[0] + b[0]), n[2] + (a[0] - b[0]) * (a[1] + b[1])]; }); n = unit(...n); const d = dot(n, f[0]); return dot(n, mid) > d ? [[-n[0], -n[1], -n[2]], -d] : [n, d]; });
};
const wave = (p: V3, k: number) => Math.sin(p[0] * 2.3 + k) * Math.sin(p[1] * 3.1 + k * 1.7 + p[0]) * Math.sin(p[2] * 2.7 + k * 0.6 + p[1] * 0.8) + 0.5 * Math.sin(p[0] * 6.1 + p[2] * 4.3 + k) * Math.sin(p[1] * 7.3 + p[2] * 3.1);

/**
 * A rock that ice and water have worked on: broad faces, blunt edges, here and there a sharp one. One closed skin, for `rockMaterial`,
 * which puts snow on whatever faces up. It keeps to the solid box of 0.86 of its width and depth and 0.92 of its height.
 * `split` gives it the ledges and open joints of a rock that has come out of the mountain, for big ones.
 */
export function crag(s: Sculpt, out: (g: THREE.BufferGeometry) => void, x: number, z: number, w: number, h: number, d: number, seed: number, split = false) {
  const r = seeded(seed * 97 + 11), tone = r(), a = w / 2, c = d / 2, planes: [V3, number][] = [], k = r() * 9, huge = split && Math.max(w, d) > 5;
  for (let i = 0; i < 13; i++) { const q = i * 2.4 + r() * 0.7, y = i < 7 ? 0.03 + r() * 0.32 : 0.35 + r() * 0.8, n = unit(Math.cos(q), y, Math.sin(q)); planes.push([n, 0.84 + r() * 0.2]); }
  planes.push([unit((r() - 0.5) * 0.35, 1, (r() - 0.5) * 0.35), 0.9]);
  // A mountain rock is two or three broken blocks grown into one: a wide one with a shoulder, a higher one on it, flakes that lean on a side.
  // Each holds its part of the solid box, so no bullet stops in the air
  const blocks: [V3, number][][] = [];
  if (split) {
    const block = (hx: number, top: number, hz: number, ox: number, oz: number) => {
      const list: [V3, number][] = [], touch = (n: V3, cut: number) => list.push([n, Math.max(0.12, Math.abs(n[0]) * hx + Math.abs(n[2]) * hz + n[1] * (n[1] > 0 ? top : 0) + n[0] * ox + n[2] * oz - cut)]);
      for (let i = 0; i < 4; i++) for (const e of [-1, 1]) { const q = i * 1.5708 + e * (0.05 + r() * 0.16); touch(unit(Math.cos(q), 0.02 + r() * 0.16, Math.sin(q)), 0.02 + r() * 0.05); } // Every side is broken into two faces
      for (let i = 0; i < 4; i++) { const q = 0.785 + i * 1.5708 + (r() - 0.5) * 0.5; touch(unit(Math.cos(q), r() * 0.3, Math.sin(q)), Math.min(hx, hz) * (0.08 + r() * 0.16)); }
      for (let i = 0; i < 3; i++) { const q = r() * 6.28; touch(unit(Math.cos(q), 1.1 + r() * 0.8, Math.sin(q)), Math.min(hx, hz, top) * (0.06 + r() * 0.12)); }
      touch(unit((r() - 0.5) * 0.16, 1, (r() - 0.5) * 0.16), 0); blocks.push(list);
    }, sx = r() < 0.5 ? -1 : 1, sz = r() < 0.5 ? -1 : 1;
    block(a * 0.9, h * 0.72, c * 0.9, 0, 0); block(a * 0.74, h * 0.96, c * 0.74, 0, 0); block(a * 0.5, h * (0.84 + r() * 0.06), c * 0.55, sx * a * 0.36, sz * c * 0.3);
    block(a * (0.24 + r() * 0.1), h * (0.3 + r() * 0.16), c * 0.4, -sx * a * 0.42, sz * c * 0.58);
  }
  const skin = (D: V3) => { let far = 0; for (const list of blocks) { let near = 0; for (const [n, m] of list) { const q = dot(n, D) / m; if (q > 0) near += q ** 22; } far += near ** (-28 / 22); } return far ** (1 / 28); };
  // Joints run through the whole stone, each a little bent; beds lie one on the other, the upper ones further back
  const joints: [V3, number, number][] = [], beds: [number, number][] = [], lean = (r() - 0.5) * 0.5;
  if (split) { for (let i = 0; i < Math.round(Math.max(w, d) / 1.5) + 1; i++) { const q = (w > d ? 0 : 1.57) + (r() - 0.5) * 1.3; joints.push([unit(Math.cos(q), (r() - 0.5) * 0.7, Math.sin(q)), (r() - 0.5) * Math.max(w, d) * 0.85, 0.05 + r() * 0.10]); } for (let y = 0.5 + r() * 0.4; y < h * 0.85; y += 0.55 + r() * 0.75) beds.push([y, 0.05 + r() * 0.09]); }
  const cutIn = ([px, py, pz]: V3) => {
    let e = 0; const bend = 0.16 * wave([px * 0.9, py * 0.9, pz * 0.9], k + 5);
    for (const [n, m, deep] of joints) { const q = (px * n[0] + py * n[1] + pz * n[2] - m + bend * 1.3) / 0.13; e += deep * (0.8 * Math.exp(-q * q) + 0.7 * smooth(-0.2, 0.5, q)) * (0.45 + 0.55 * Math.sin(py * 1.3 + m * 5)); }
    for (const [y, deep] of beds) { const q = (py - y - px * lean * 0.3 + bend) / 0.12; e += deep * (0.55 * smooth(-0.4, 0.5, q) + 0.7 * Math.exp(-q * q)) * (0.6 + 0.4 * Math.sin(px * 1.1 + pz * 1.4 + y * 7)); }
    return e;
  };
  const big = Math.max(w, d), nu = DETAIL.lite ? (huge ? 34 : 22) : huge ? 100 : split ? 38 + Math.round(big * 6) : Math.min(56, 30 + Math.round(big * 7)), nv = DETAIL.lite ? (huge ? 16 : 12) : huge ? 36 : split ? 13 + Math.round(h * 7) : Math.min(30, 16 + Math.round(big * 4)), pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const v = j / nv, t = (1 - v) * 1.95, u = ((i % nu) / nu) * 6.2832, e: V3 = [Math.sin(t) * Math.cos(u), Math.cos(t), Math.sin(t) * Math.sin(u)]; // From a little below the ground up to the top
    // How far out in this direction: the smaller of a rounded box and the broken faces, joined softly
    let sum = split ? skin([e[0] * a, e[1] * h, e[2] * c]) ** -12 : (Math.abs(e[0]) ** 5 + Math.abs(e[1]) ** 5 + Math.abs(e[2]) ** 5) ** (12 / 5); if (!split) for (const [n, m] of planes) { const q = dot(n, e) / m; if (q > 0) sum += q ** 12; }
    const R = sum ** (-1 / 12), p: V3 = [e[0] * R * a, e[1] * R * h, e[2] * R * c], rough = 0.045 * wave([p[0] * 1.3, p[1] * 1.3, p[2] * 1.3], k) + 0.02 * wave([p[0] * 3.4, p[1] * 3.1, p[2] * 3.7], k + 3), grow = 1 + (rough - (split ? Math.min(0.26, cutIn(p)) - 0.06 : 0)) / Math.max(0.4, Math.hypot(...p));
    pos.push(x + p[0] * grow, Math.max(-0.3, p[1] * grow), z + p[2] * grow); col.push(lerp(0.55, 1, smooth(-0.05, 0.4, p[1])), 0, tone);
    if (i < nu && j < nv) { const o = j * (nu + 1) + i; idx.push(o, o + nu + 1, o + 1, o + 1, o + nu + 1, o + nu + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; for (let j = 0; j <= nv; j++) { const p = j * (nu + 1), q = p + nu, n = unit(N.getX(p) + N.getX(q), N.getY(p) + N.getY(q), N.getZ(p) + N.getZ(q)); N.setXYZ(p, ...n); N.setXYZ(q, ...n); } // No seam where the skin closes
  for (let i = 0; i <= nu; i++) N.setXYZ(nv * (nu + 1) + i, 0, 1, 0);
  const face = new THREE.Vector3(N.getX(Math.floor(nv / 3) * (nu + 1)), 0, N.getZ(Math.floor(nv / 3) * (nu + 1))); if (face.x < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); for (let i = 0; i < N.count - nu - 1; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); }
  const paint = g.attributes.color; for (let i = 0; i < N.count; i++) paint.setY(i, split ? smooth(0.52, 0.80, N.getY(i)) * smooth(h * 0.35, h * 0.6, g.attributes.position.getY(i)) : smooth(0.70, 0.90, N.getY(i))); // Snow stays on what lies level
  out(g.toNonIndexed());
  // The wind comes from one side: a long tail of snow behind, a low sill in front
  drift(s, x + a * 0.62, z + c * 0.62, a * 0.95, c * 0.95, Math.min(0.5, h * 0.34)); drift(s, x - a * 0.7, z - c * 0.2, a * 0.6, c * 0.9, Math.min(0.28, h * 0.2)); drift(s, x + a * 0.1, z - c * 0.85, a * 0.8, c * 0.45, Math.min(0.22, h * 0.17));
}

/** Snow lying on a pile of blocks: thick on the level, nothing on the steep, smooth across the cracks. */
function snowOn(pieces: Face[][], a: number, c: number, h: number, thick: number, seed: number, at: V3): THREE.BufferGeometry {
  const step = Math.max(a, c) > 2.4 ? 0.2 : 0.14, nx = Math.ceil((a * 2 + 0.3) / step), nz = Math.ceil((c * 2 + 0.3) / step), all = pieces.map(planesOf), H = new Float32Array((nx + 1) * (nz + 1)).fill(-1);
  const X = (i: number) => (i / nx - 0.5) * (a * 2 + 0.3), Z = (j: number) => (j / nz - 0.5) * (c * 2 + 0.3), get = (i: number, j: number) => (i < 0 || j < 0 || i > nx || j > nz ? -1 : H[j * (nx + 1) + i]);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) for (const planes of all) {
    let hi = h + 1, lo = -1; for (const [n, d] of planes) { const e = d - n[0] * X(i) - n[2] * Z(j); if (n[1] > 0.02) hi = Math.min(hi, e / n[1]); else if (n[1] < -0.02) lo = Math.max(lo, e / n[1]); else if (e < 0) hi = -2; }
    if (hi > lo && hi < h + 0.04 && hi > get(i, j)) H[j * (nx + 1) + i] = hi;
  }
  const pos: number[] = [], col: number[] = [], idx: number[] = [], on: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const here = get(i, j); let sum = 0, n = 0, level = 0; for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const v = get(i + p, j + q); if (v > 0 && Math.abs(v - here) < 0.4) { const e = 3 - Math.max(Math.abs(p), Math.abs(q)); sum += v * e; n += e; level++; } }
    // Thick where it lies level all round, nothing at an edge or beside a step: there the sheet dips into the stone and ends unseen
    const soft = n ? sum / n : 0, dx = get(i + 1, j) > 0 && get(i - 1, j) > 0 ? get(i + 1, j) - get(i - 1, j) : 0, dz = get(i, j + 1) > 0 && get(i, j - 1) > 0 ? get(i, j + 1) - get(i, j - 1) : 0, m = here < 0 ? 0 : smooth(1.5, 0.7, Math.hypot(dx, dz) / (2 * step)) * smooth(0.66, 0.94, level / 25), t = thick * (0.75 + 0.5 * Math.sin(X(i) * 1.9 + seed) * Math.sin(Z(j) * 2.3 + seed * 2));
    on.push(m); pos.push(at[0] + X(i), at[1] + here - 0.2 + (Math.max(0, soft - here) + t + 0.2) * Math.sqrt(m), at[2] + Z(j)); col.push(1, 1, 0);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const p = j * (nx + 1) + i, q = p + nx + 1, four = [p, p + 1, q, q + 1], hs = four.map((v) => H[v]); if (Math.min(...hs) > 0 && Math.max(...hs) - Math.min(...hs) < 0.35 && four.some((v) => on[v] > 0.12)) idx.push(p, q, p + 1, p + 1, q, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g.toNonIndexed();
}

/** One icicle hanging from a point. */
export function icicle(s: Sculpt, x: number, y: number, z: number, l: number, r: () => number) {
  const k = 0.012 + l * 0.032; s.add(new THREE.LatheGeometry([[0, -l], [k * 0.28, -l * 0.72], [k * 0.5, -l * 0.42], [k * 0.72, -l * 0.18], [k * 1.15, 0.02], [0, 0.03]].map(([a, b]) => new THREE.Vector2(a * (0.92 + r() * 0.16), b)), 6), ICE, 0xa9cfdd, { x, y, z, ry: r() * 3 });
}

/** Slatted snow fence with the drift it was put there to catch. 3 m long, 1.2 high, 0.5 deep. */
export function snowFence(s: Sculpt, x: number, z: number, turned: boolean, seed: number) {
  const r = seeded(seed + 40);
  stand(s, x, z, turned ? Math.PI / 2 : 0, () => {
    for (let i = 0; i < 17; i++) s.box(OLD_WOOD, new THREE.Color(0x6b4a34).multiplyScalar(0.7 + r() * 0.55), -1.44 + i * 0.18, 0.6 + (r() - 0.5) * 0.05, 0.02, 0.1, 1.16, 0.03, { r: 0.008, rz: (r() - 0.5) * 0.05 });
    for (const y of [0.42, 0.98]) s.box(OLD_WOOD, 0x4a3324, 0, y, 0.055, 3, 0.09, 0.05, { r: 0.012 });
    for (const e of [-1.35, 0, 1.35]) { s.rod(SURF.metal, 0x59616e, e, 0.62, 0.1, 0.03, 1.3, { seg: 8 }); s.box(SNOW, WHITE, e, 1.28, 0.1, 0.1, 0.05, 0.1, { r: 0.02 }); }
    for (let i = 0; i < 6; i++) s.box(SNOW, WHITE, -1.25 + i * 0.5, 1.19, 0.03, 0.42, 0.05, 0.1, { r: 0.022 });
    // The bank behind it, high enough to stop a bullet
    s.lay(ridge(1.62, 0.95, seed), s.base!.clone().multiply(place({ z: -0.2 })));
  });
}

/** A flat-sided piece of ice. Red in the vertex colour runs from 0 in the middle of a face to 1 at its edges. */
function icePiece(faces: Face[], tone: number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], put = (p: V3, e: number) => { pos.push(...p); col.push(e, 0, tone); }, own = planesOf(faces);
  faces.forEach((f, i) => {
    const c = [0, 1, 2].map((q) => f.reduce((s, p) => s + p[q], 0) / f.length) as V3, [n] = own[i], ring = f.map((p) => { const l = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]), t = Math.min(0.42, 0.075 / l); return p.map((v, q) => v + (c[q] - v) * t) as V3; });
    const u = f[0].map((v, q) => v - c[q]) as V3, v = f[1].map((e, q) => e - c[q]) as V3, flip = dot(n, [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]) < 0;
    const tri = (...t: [V3, number][]) => (flip ? t.reverse() : t).forEach(([p, e]) => put(p, e));
    f.forEach((p, j) => { const q = (j + 1) % f.length; tri([p, 1], [f[q], 1], [ring[j], 0.15]); tri([f[q], 1], [ring[q], 0.15], [ring[j], 0.15]); tri([ring[j], 0.15], [ring[q], 0.15], [c, 0]); });
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}

/** A pressure ridge: plates of lake ice pushed up and over each other, solid all along its box. For `iceMaterial`. */
export function iceSlabs(out: (g: THREE.BufferGeometry) => void, x: number, z: number, w: number, h: number, d: number, seed: number) {
  const r = seeded(seed * 17 + 1), turned = d > w, L = turned ? d : w, D = turned ? w : d, pieces: Face[][] = [], m = new THREE.Matrix4(), e = new THREE.Euler(), v = new THREE.Vector3();
  const add = (faces: Face[], at: V3, rx: number, ry: number, rz: number) => { m.makeRotationFromEuler(e.set(rx, ry, rz, 'YXZ')).setPosition(...at); if (turned) m.premultiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)); const f = faces.map((q) => q.map((p) => v.set(...p).applyMatrix4(m).toArray() as V3)); pieces.push(f); };
  const sheet = (wide: number, long: number, t: number) => { let f = slab(wide / 2, 0, long, t / 2); for (const k of [-1, 1]) f = cleave(f, unit(k, 0.35 + r() * 0.9, (r() - 0.5) * 0.4), (wide * 0.34 + long * 0.5) * (0.66 + r() * 0.2)); f = cleave(f, unit((r() - 0.5) * 0.8, 1, (r() - 0.5) * 0.5), long * (0.88 + r() * 0.08)); f = cleave(f, unit(r() < 0.5 ? -1 : 1, (r() - 0.6) * 0.5, 0), wide * 0.42); return f; };
  // The heart: thick blocks from end to end, so nobody shoots through
  const n = Math.max(2, Math.round(L / 0.95)); for (let i = 0; i < n; i++) { let f = slab((L / n) * 0.62, -0.2, h * (0.76 + r() * 0.12), D * 0.36); for (let q = 0; q < 6; q++) f = cleave(f, unit(r() - 0.5, r() * 0.9, (r() - 0.5) * 1.6), 0.3 * D + h * 0.28 + r() * 0.12); add(f, [((i + 0.5) / n - 0.5) * (L - 0.25), 0, (r() - 0.5) * D * 0.12], (r() - 0.5) * 0.2, (r() - 0.5) * 0.3, (r() - 0.5) * 0.16); }
  // Plates standing on end, thrust one over the other, all leaning much the same way
  const lean = (r() < 0.5 ? -1 : 1) * (0.34 + r() * 0.2), many = Math.round(L / 0.42); for (let i = 0; i < many; i++) { const k = (i + 0.5) / many - 0.5, tilt = lean * (0.6 + r() * 0.9), long = (h * (0.78 + r() * 0.36) * (1 - Math.abs(k) * 0.35)) / Math.cos(tilt) + 0.15; add(sheet(0.62 + r() * 0.6, long, 0.1 + r() * 0.12), [k * (L - 0.5), -0.15, -Math.sin(tilt) * long * 0.45 + (r() - 0.5) * D * 0.35], tilt, (r() - 0.5) * 0.7, (r() - 0.5) * 0.5); }
  // Broken pieces lying against it and round about
  for (let i = 0; i < 4; i++) { const k = r() - 0.5, f = i % 2 ? 1 : -1, tilt = -f * (0.95 + r() * 0.35), long = 0.6 + r() * 0.45; add(sheet(0.6 + r() * 0.5, long, 0.09 + r() * 0.08), [k * (L - 0.4), 0.0, f * (D * 0.5 + 0.22 + r() * 0.15)], tilt, (r() - 0.5) * 0.6, (r() - 0.5) * 0.2); }
  for (let i = 0; i < 6; i++) { const a = r() * 6.283, q = 0.07 + r() * 0.12; let f = slab(q, -q * 0.6, q * 0.7, q); for (let j = 0; j < 4; j++) f = cleave(f, unit(r() - 0.5, r() * 0.8, r() - 0.5), q * 0.8); if (f.length > 3) add(f, [Math.cos(a) * (L / 2 + 0.05 + r() * 0.3), q * 0.3, Math.sin(a) * (D / 2 + 0.25 + r() * 0.35)], 0, r() * 3, 0); }
  for (const f of pieces) out(icePiece(f, r()).translate(x, 0, z)); out(snowOn(pieces, w / 2 + 0.1, d / 2 + 0.1, h * 1.2, 0.07, seed, [x, 0, z]));
}

/** Snow groomer in Orison's white and blue. 2.7 wide, 2.4 high, 4.8 long; blade towards -z before `ry`. */
export function groomer(s: Sculpt, x: number, z: number, ry: number) {
  // The way a track runs round its wheels, as [z, y], from the front over the bottom to the top
  const WAY: [number, number][] = [[-2.02, 0.5], [-1.9, 0.26], [-1.62, 0.05], [-0.8, 0.02], [0, 0.02], [0.8, 0.02], [1.62, 0.05], [1.94, 0.26], [2.06, 0.5], [1.98, 0.72], [1.76, 0.86], [0.9, 0.84], [0, 0.83], [-0.9, 0.84], [-1.72, 0.86], [-1.94, 0.72]];
  const lite = DETAIL.lite, long: number[] = [0]; for (let i = 0; i < WAY.length; i++) { const [a, b] = WAY[i], [c, d] = WAY[(i + 1) % WAY.length]; long.push(long[i] + Math.hypot(c - a, d - b)); }
  const along = (q: number) => { const at = ((q % 1) + 1) % 1 * long[WAY.length]; let i = 0; while (long[i + 1] < at) i++; const [a, b] = WAY[i], [c, d] = WAY[(i + 1) % WAY.length], k = (at - long[i]) / (long[i + 1] - long[i]), l = long[i + 1] - long[i]; return { z: lerp(a, c, k), y: lerp(b, d, k), nz: -(d - b) / -l, ny: (c - a) / -l }; };
  stand(s, x, z, ry, () => {
    const cleats = lite ? 30 : 46;
    for (const e of [-1, 1]) {
      // Belt: an open band with bars across it, guides in the middle, wheels to be seen in between
      const band = Array.from({ length: 49 }, (_, i) => { const p = along(i / 48); return { ...p }; });
      s.add(outward(grid(band.map((p): V3[] => [[-0.36, p.y, p.z], [0.36, p.y, p.z], [0.36, p.y - p.ny * 0.05, p.z - p.nz * 0.05], [-0.36, p.y - p.ny * 0.05, p.z - p.nz * 0.05]]), { ring: true }), [0, 0.45, 0]), SURF.rubber, 0x1b1d21, { x: e * 0.96 }, 40);
      for (let i = 0; i < cleats; i++) { const p = along((i + 0.5) / cleats), tilt = Math.atan2(p.nz, p.ny); s.box(SURF.metal, i % 5 ? 0x7d8591 : 0x99a1ad, e * 0.96, p.y + p.ny * 0.025, p.z + p.nz * 0.025, 0.8, 0.055, 0.045, { rx: tilt, r: 0.012 }); if (!lite) s.box(SURF.metal, 0x4d535d, e * 0.96, p.y - p.ny * 0.075, p.z - p.nz * 0.075, 0.07, 0.07, 0.06, { rx: tilt, r: 0.012 }); }
      for (let i = 0; i < 4; i++) for (const o of [0.2, -0.2]) { const wz = -1.17 + i * 0.78, wx = e * (0.96 + o); s.rod(SURF.rubber, 0x15171a, wx, 0.375, wz, 0.3, 0.12, { axis: 'x', seg: 20 }); s.rod(SURF.satin, 0xc3cad5, wx + e * 0.055, 0.375, wz, 0.2, 0.03, { axis: 'x', seg: 18 }); s.rod(SURF.metal, 0x6a727e, wx + e * 0.08, 0.375, wz, 0.075, 0.05, { axis: 'x', seg: 12 }); }
      for (const f of [-1, 1]) { const wz = f * 1.72 + 0.02; s.rod(SURF.metal, 0x5d6571, e * 0.96, 0.47, wz, 0.24, 0.5, { axis: 'x', seg: 18 }); s.rod(SURF.metal, 0x8b93a0, e * 1.24, 0.47, wz, 0.13, 0.06, { axis: 'x', seg: 14 }); if (!lite) for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283; s.box(SURF.metal, 0x737b88, e * 1.22, 0.47 + Math.sin(a) * 0.25, wz + Math.cos(a) * 0.25, 0.05, 0.07, 0.07, { rx: -a, r: 0.012 }); } }
      s.box(SURF.metal, 0x3a4049, e * 0.7, 0.45, 0, 0.08, 0.2, 3, { r: 0.02 });
      // Mudguard with a turned-down edge and a tread plate to climb in by
      s.add(profile([[-2.1, 0.86], [-1.95, 0.99], [2.0, 0.99], [2.16, 0.84], [2.16, 0.9], [2.03, 1.06], [-1.98, 1.06], [-2.14, 0.92]], 0.84, { bevel: 0.012, round: 0.03 }), SURF.armour, 0xc9d0db, { x: e * 0.96 }); s.box(SURF.satin, 0x1f55c8, e * 1.386, 1.02, 0.02, 0.012, 0.045, 3.9, { r: 0.004 });
      s.box(SURF.metal, 0x59616e, e * 1.12, 1.07, -0.35, 0.42, 0.016, 0.9, { r: 0.006 }); if (!lite) for (let k = 0; k < 7; k++) s.box(SURF.metal, 0x8b93a0, e * 1.12, 1.08, -0.68 + k * 0.11, 0.38, 0.012, 0.02, { r: 0.004 });
      s.box(SURF.metal, 0x59616e, e * 1.43, 0.58, -0.35, 0.05, 0.04, 0.5, { r: 0.012 }); for (const f of [-0.22, 0.22]) s.limb(SURF.metal, 0x59616e, [e * 1.43, 0.58, -0.35 + f], [e * 1.36, 0.98, -0.35 + f], [[0, 0.013, 0.013], [1, 0.013, 0.013]], { seg: 6, smooth: 1 });
      s.box(SURF.glow, hdr('#ff2a1c', 0.9), e * 1.2, 0.95, 2.168, 0.2, 0.05, 0.02, { r: 0.006 });
    }
    s.box(SURF.satin, 0x23272e, 0, 0.72, 0.1, 1.16, 0.62, 3.9, { r: 0.06 });
    // Cab: leaning glass in rubber, doors with seams, roof with lamps and a beacon
    s.add(profile([[-1.5, 1.05], [0.35, 1.05], [0.42, 1.5], [0.36, 2.2], [-0.95, 2.24], [-1.5, 1.5]], 1.7, { bevel: 0.07, round: 0.12 }), SURF.armour, 0xd3d9e3);
    s.add(profile([[-1.5, 1.49], [-0.94, 2.17], [-0.9, 2.14], [-1.44, 1.47]], 1.54, { bevel: 0.01, round: 0.03 }), SURF.rubber, 0x101216, { z: -0.038, y: 0.008 }); s.add(profile([[-1.47, 1.52], [-0.95, 2.14], [-0.9, 2.12], [-1.4, 1.5]], 1.44, { bevel: 0.01, round: 0.02 }), SURF.glass, 0x0b1824, { z: -0.055, y: 0.015 });
    for (const e of [-0.36, 0.36]) s.limb(SURF.rubber, 0x0c0d10, [e, 1.52, -1.545], [e + 0.24, 1.94, -1.2], [[0, 0.014, 0.01], [1, 0.008, 0.01]], { seg: 5, smooth: 1 });
    for (const e of [-1, 1]) {
      s.add(profile([[-1.27, 1.46], [0.17, 1.46], [0.21, 2.12], [-0.88, 2.12]], 0.02, { bevel: 0.006, round: 0.08 }), SURF.rubber, 0x101216, { x: e * 0.852 }); s.add(profile([[-1.22, 1.5], [0.12, 1.5], [0.16, 2.08], [-0.86, 2.08]], 0.03, { bevel: 0.006, round: 0.06 }), SURF.glass, 0x0b1824, { x: e * 0.856 });
      s.box(SURF.satin, 0x15171c, e * 0.865, 1.79, -0.36, 0.03, 0.62, 0.05, { r: 0.008 }); for (const f of [-1.02, 0.24]) s.box(SURF.rubber, 0x15171c, e * 0.854, 1.27, f, 0.012, 0.36, 0.014, { r: 0.003 }); s.box(SURF.satin, 0x1f55c8, e * 0.86, 1.24, -0.42, 0.012, 0.13, 1.5, { r: 0.004 });
      s.box(SURF.chrome, 0xaab2be, e * 0.885, 1.4, 0.12, 0.03, 0.035, 0.17, { r: 0.012 }); s.limb(SURF.metal, 0x59616e, [e * 0.92, 1.5, 0.3], [e * 0.92, 2.1, 0.3], [[0, 0.016, 0.016], [1, 0.016, 0.016]], { seg: 8, smooth: 1 }); for (const y of [1.5, 2.1]) s.box(SURF.metal, 0x59616e, e * 0.885, y, 0.3, 0.08, 0.03, 0.03, { r: 0.01 });
      s.limb(SURF.metal, 0x2a2e36, [e * 0.85, 1.9, -1.0], [e * 1.12, 1.95, -1.15], [[0, 0.014, 0.014], [1, 0.014, 0.014]], { seg: 6, smooth: 1 }); s.box(SURF.satin, 0x15171c, e * 1.14, 1.9, -1.15, 0.05, 0.28, 0.16, { r: 0.024 }); s.box(SURF.chrome, 0x9aa6b6, e * 1.14, 1.9, -1.066, 0.034, 0.24, 0.012, { r: 0.004 });
    }
    s.box(SURF.satin, 0x23272f, 0, 2.27, -0.3, 1.56, 0.09, 1.36, { r: 0.04 }); s.box(SURF.metal, 0x3a404a, 0, 2.36, -0.95, 1.5, 0.03, 0.04, { r: 0.012 });
    for (let i = 0; i < 4; i++) { const lx = -0.54 + i * 0.36; s.box(SURF.satin, 0x15171c, lx, 2.38, -0.95, 0.25, 0.15, 0.12, { r: 0.045 }); s.box(SURF.glow, hdr('#a8d4ff', i % 3 ? 2.6 : 1.4), lx, 2.38, -1.014, 0.19, 0.09, 0.012, { r: 0.004 }); }
    s.rod(SURF.satin, 0x15171c, 0.5, 2.36, 0.2, 0.075, 0.05, { seg: 14 }); s.rod(SURF.glass, 0x8a4a10, 0.5, 2.43, 0.2, 0.058, 0.1, { top: 0.045, seg: 14 }); s.limb(SURF.metal, 0x2a2e36, [-0.6, 2.3, 0.26], [-0.62, 3.0, 0.4], [[0, 0.01, 0.01], [1, 0.004, 0.004]], { seg: 5, smooth: 1 });
    // Engine under a hood with louvres, exhaust with a rain flap
    s.add(profile([[0.42, 1.06], [2.0, 1.06], [2.02, 1.42], [1.84, 1.58], [0.42, 1.6]], 1.6, { bevel: 0.05, round: 0.09 }), SURF.armour, 0xbcc4d0); s.box(SURF.rubber, 0x15171c, 0, 1.33, 1.2, 1.612, 0.014, 1.5, { r: 0.003 });
    for (const e of [-1, 1]) { for (let i = 0; i < (lite ? 4 : 7); i++) s.box(SURF.rubber, 0x0e1014, e * 0.805, 1.2, 0.72 + i * 0.09, 0.014, 0.17, 0.045, { r: 0.005, rx: 0.25 }); s.box(SURF.metal, 0x8b93a0, e * 0.812, 1.45, 1.6, 0.02, 0.05, 0.12, { r: 0.01 }); }
    s.box(SURF.rubber, 0x0c0e12, 0, 1.3, 2.025, 1.1, 0.26, 0.02, { r: 0.008 }); for (let i = 0; i < 5; i++) s.box(SURF.metal, 0x59616e, 0, 1.21 + i * 0.045, 2.04, 1.06, 0.012, 0.02, { r: 0.003 });
    s.rod(SURF.metal, 0x5a5148, 0.62, 1.82, 0.6, 0.07, 0.42, { seg: 14 }); s.rod(SURF.metal, 0x7a6a58, 0.62, 2.08, 0.6, 0.05, 0.24, { seg: 14 }); s.box(SURF.metal, 0x5a5148, 0.62, 2.215, 0.63, 0.1, 0.012, 0.12, { r: 0.004, rx: 0.5 });
    // Blade: curved, ribbed behind, with ears at both ends, on two arms and two rams
    const face: [number, number][] = [[-2.44, 0.03], [-2.33, 0.2], [-2.29, 0.45], [-2.32, 0.72], [-2.43, 1.02], [-2.37, 1.04], [-2.25, 0.74], [-2.21, 0.45], [-2.25, 0.18], [-2.36, 0.01]];
    s.add(profile(face, 2.62, { bevel: 0.012, round: 0.03 }), SURF.satin, 0xd39a22); s.box(SURF.metal, 0x8b93a0, 0, 0.055, -2.425, 2.6, 0.1, 0.03, { r: 0.008, rx: 0.5 });
    for (const e of [-1, 1]) {
      s.add(profile([[-2.62, 0.05], [-2.2, 0.02], [-2.18, 0.98], [-2.56, 1.0]], 0.05, { bevel: 0.01, round: 0.05 }), SURF.satin, 0xd39a22, { x: e * 1.32 }); for (const o of [0.42, 0.95]) s.box(SURF.satin, 0xb07f18, e * o, 0.5, -2.19, 0.05, 0.8, 0.08, { r: 0.014 });
      s.limb(SURF.metal, 0x59606d, [e * 0.42, 0.55, -1.7], [e * 0.42, 0.34, -2.2], [[0, 0.06, 0.07], [1, 0.06, 0.07]], { seg: 10, smooth: 1 }); s.limb(SURF.satin, 0x2a2e36, [e * 0.3, 0.92, -1.72], [e * 0.3, 0.84, -2.0], [[0, 0.045, 0.045], [1, 0.045, 0.045]], { seg: 10, smooth: 1 }); s.limb(SURF.chrome, 0xc7cfda, [e * 0.3, 0.84, -2.0], [e * 0.3, 0.78, -2.24], [[0, 0.022, 0.022], [1, 0.022, 0.022]], { seg: 8, smooth: 1 });
    }
    // The comb behind, which leaves the pattern in the snow
    s.rod(SURF.metal, 0x4d535d, 0, 0.3, 2.22, 0.09, 2.3, { axis: 'x', seg: 12 }); s.box(SURF.rubber, 0x17191d, 0, 0.13, 2.36, 2.4, 0.2, 0.04, { r: 0.014, rx: -0.5 });
    snowCap(s, 0, 1.59, 1.25, 1.3, 1.05, 0.13, 3); snowCap(s, -0.1, 2.31, -0.1, 1.1, 0.7, 0.09, 5); for (const e of [-1, 1]) snowCap(s, e * 1.02, 1.06, 1.2, 0.5, 1.4, 0.08, 7 + e);
  });
}

/** Stacked firewood with a snow lid. */
export function woodPile(s: Sculpt, x: number, z: number, w: number, h: number, d: number, seed: number) {
  const r = seeded(seed + 9), turned = d > w, L = turned ? d : w, D = turned ? w : d, q = 0.125, rows = Math.round((h - 0.2) / (q * 1.76)), cols = Math.floor(L / (q * 2));
  stand(s, x, z, turned ? Math.PI / 2 : 0, () => {
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const lx = (i - (cols - 1) / 2) * q * 2 + (j % 2 ? q * 0.5 : -q * 0.5), y = q + 0.1 + j * q * 1.76, k = q * (0.80 + r() * 0.20), long = D - 0.04 - r() * 0.1;
      s.rod(SURF.wood, new THREE.Color(0x4a3426).multiplyScalar(0.7 + r() * 0.6), lx, y, 0, k, long, { axis: 'z', seg: 12 });
      for (const e of [-1, 1]) { const c = 0.7 + r() * 0.5; s.rod(SURF.wood, new THREE.Color(0xb08a5a).multiplyScalar(c), lx, y, e * long * 0.5, k * 0.88, 0.012, { axis: 'z', seg: 12 }); if (!DETAIL.lite) s.rod(SURF.wood, new THREE.Color(0x8a6238).multiplyScalar(c), lx + (r() - 0.5) * 0.03, y + (r() - 0.5) * 0.03, e * (long * 0.5 + 0.004), k * 0.4, 0.012, { axis: 'z', seg: 10 }); } // Cut ends, darker at the heart
    }
    for (const e of [-1, 1]) s.box(OLD_WOOD, 0x3a281d, e * (L / 2 + 0.02), h / 2, 0, 0.08, h, 0.1, { r: 0.012 });
    snowCap(s, 0, h - 0.12, 0, L + 0.06, D + 0.04, 0.2, seed); for (const e of [-1, 1]) { s.box(OLD_WOOD, 0x2f2119, e * L * 0.32, 0.05, 0, 0.14, 0.12, D * 0.96, { r: 0.02 }); drift(s, 0, e * D * 0.55, L * 0.42, 0.3, 0.17); }
  });
}

/** Steel fuel drums, standing. */
export function drums(s: Sculpt, x: number, z: number, list: [number, number, RGB][]) {
  const seg = DETAIL.lite ? 16 : 36, turn = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  // Rolled hoops and rims in one line from the bottom up to the lid
  const hoop = (y: number): [number, number][] => [[0.29, y - 0.035], [0.302, y - 0.02], [0.308, y], [0.302, y + 0.02], [0.29, y + 0.035]], side: [number, number][] = [[0, 0.02], [0.27, 0.02], [0.28, 0], [0.303, 0.005], [0.305, 0.03], [0.29, 0.045], ...hoop(0.3), ...hoop(0.58), [0.29, 0.84], [0.305, 0.855], [0.303, 0.885], [0.28, 0.89], [0.272, 0.865], [0, 0.862]];
  stand(s, x, z, 0, () => list.forEach(([lx, lz, c], i) => {
    s.add(turn(side), SURF.satin, c, { x: lx, z: lz, ry: i * 1.3 }); s.rod(SURF.metal, 0x8b93a0, lx + 0.17, 0.872, lz + 0.05, 0.035, 0.03, { seg: 12 });
    s.add(turn([[0.262, 0.862], [0.268, 0.885], [0.25, 0.925], [0.2, 0.955], [0.11, 0.978], [0, 0.985]]), SNOW, WHITE, { x: lx - 0.008, z: lz - 0.01, ry: i }, 80);
    // The label follows the round of the drum
    const label = (w: number, h: number, y: number, off: number) => outward(grid([y - h / 2, y + h / 2].map((q) => Array.from({ length: 9 }, (_, k): V3 => { const a = (k / 8 - 0.5) * (w / 0.29); return [Math.sin(a) * (0.29 + off), q, Math.cos(a) * (0.29 + off)]; }))), [0, y, 0]);
    s.add(label(0.22, 0.15, 0.44, 0.003), SURF.satin, 0xd9dde4, { x: lx, z: lz, ry: i * 0.5 - 0.3 }); s.add(label(0.14, 0.05, 0.445, 0.006), SURF.satin, 0xc2372e, { x: lx, z: lz, ry: i * 0.5 - 0.3 }); drift(s, lx + 0.2, lz + 0.2, 0.36, 0.3, 0.16);
  }));
}

/** Rowing boat left upside down when the lake froze. 1.5 wide, 0.95 high, 4 long. */
export function boat(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry, () => {
    // Clinker-built: each plank laps over the one below. A pointed bow, a flat stern, the keel along the top
    const N = DETAIL.lite ? 12 : 26, L = 4, planks = 6, half = (t: number) => 0.76 * Math.min(1, Math.sin(Math.PI * Math.min(0.5, t * 0.62 + 0.003)) ** 0.8) * (1 - 0.12 * smooth(0.75, 1, t)), tall = (t: number) => 0.84 + 0.06 * smooth(0.4, 0, t);
    const at = (t: number, q: number, off: number, e: number): V3 => { const a = Math.min(1, q) * 1.5707, w = half(t); return [e * (Math.cos(a) ** 0.8 * w + off * Math.cos(a)), Math.sin(a) ** 0.72 * tall(t) + off * Math.sin(a), (t - 0.5) * L]; };
    for (const e of [-1, 1]) for (let p = 0; p < planks; p++) {
      const q0 = p / planks, q1 = (p + 1) / planks + 0.012, rows = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [at(t, q0, 0.03, e), at(t, (q0 + q1) / 2, 0.02, e), at(t, Math.min(1, q1), 0.004, e), at(t, Math.min(1, q1), -0.02, e), at(t, q0, 0.004, e)]; });
      s.add(outward(grid(rows, { ring: true, caps: true }), [e * 0.1, 0.1, 0]), PAINTED, new THREE.Color(p === 0 ? 0xc3b48e : 0x3b6d70).multiplyScalar(0.86 + ((p * 7 + 3) % 5) * 0.06), {}, 34);
    }
    const stern = Array.from({ length: 13 }, (_, j) => { const [px, py] = at(1, Math.min(1, j < 7 ? j / 6 : (12 - j) / 6), 0, j < 7 ? 1 : -1); return new THREE.Vector2(px, py); }), board = new THREE.ExtrudeGeometry(new THREE.Shape(stern), { depth: 0.05, bevelEnabled: false }); s.add(board, PLANED, 0x6b4a34, { z: L / 2 - 0.05 });
    s.limb(PLANED, 0x6b4a34, [0, -0.02, -L / 2 - 0.02], [0, 0.95, -L / 2 - 0.01], [[0, 0.05, 0.07], [1, 0.045, 0.06]], { seg: 10, smooth: 1 }); // The stem the planks run into
    const keel = Array.from({ length: 9 }, (_, i): Ring => [(i / 8 - 0.5) * L * 0.99, 0.028, 0.045]); s.add(tube(keel, { seg: 8, square: 5 }), PLANED, 0x6b4a34, { rx: Math.PI / 2, y: 0.88 });
    // Snow lies over the back of it and thins out down the planks
    const rows = Array.from({ length: 17 }, (_, i) => { const t = 0.05 + (i / 16) * 0.9, end = Math.sin((i / 16) * Math.PI) ** 0.4, wob = Math.sin(t * 19) * 0.03 + Math.sin(t * 43) * 0.015; return Array.from({ length: 13 }, (_, j): V3 => { const v = (j / 12) * 2 - 1, e = Math.sign(v) || 1, q = 1 - Math.abs(v) * (0.36 + wob), thick = Math.abs(v) > 0.99 ? -0.02 : 0.045 + 0.10 * (1 - v * v) ** 0.6 * end * (1 + wob * 4); return at(t, q, thick, e); }); });
    for (const i of [0, 16]) for (const p of rows[i]) p[1] -= 0.09; s.add(outward(grid(rows), [0, 0, 0]), SNOW, WHITE, {}, 80); for (const e of [-1, 1]) drift(s, e * 0.72, 0.1, 0.42, 1.8, 0.27);
  });
}

/** Wooden pole with an enamel lamp shade on an arm. The bulb itself is drawn elsewhere, because it is switched. */
export function lampPole(s: Sculpt, x: number, z: number, arm: number, h = 4.4) {
  s.rod(OLD_WOOD, 0x3d2c22, x, h / 2, z, 0.1, h, { top: 0.075, seg: 9 }); s.box(OLD_WOOD, 0x35261d, x, h - 0.35, z, 1.1, 0.09, 0.09, { r: 0.02 }); for (const e of [-0.48, 0.48]) { s.rod(SURF.glass, 0x3c6b66, x + e, h - 0.24, z, 0.045, 0.13, { top: 0.03, seg: 10 }); }
  const ax = x + Math.cos(arm) * 0.62, az = z + Math.sin(arm) * 0.62; s.limb(SURF.metal, 0x3a404a, [x, h - 0.95, z], [ax, h - 0.72, az], [[0, 0.02, 0.02], [0.5, 0.02, 0.02], [1, 0.02, 0.02]], { seg: 7, smooth: 1 });
  s.rod(SURF.paint, 0x2f5548, ax, h - 0.82, az, 0.27, 0.16, { top: 0.06, seg: 18 }); s.rod(SURF.satin, 0xd9dde0, ax, h - 0.905, az, 0.25, 0.01, { seg: 18 }); s.rod(SNOW, WHITE, ax, h - 0.71, az, 0.17, 0.08, { top: 0.07, seg: 12 }); s.rod(SNOW, WHITE, x, h + 0.03, z, 0.1, 0.09, { top: 0.04, seg: 9 });
  drift(s, x + 0.15, z + 0.1, 0.55, 0.45, 0.22); s.bake({ ground: true });
  return { x: ax, y: h - 0.94, z: az };
}

/** Marker stake for the edge of the path, with a reflecting band. */
export function stake(s: Sculpt, x: number, z: number, lean = 0) {
  s.box(SURF.satin, 0xb8322c, x, 0.72, z, 0.06, 1.5, 0.06, { r: 0.012, rz: lean }); s.box(SURF.glow, hdr('#cfe6ff', 0.75), x - lean * 0.45, 1.2, z, 0.066, 0.12, 0.066, { r: 0.006, rz: lean }); s.box(SNOW, WHITE, x - lean * 0.75, 1.49, z, 0.09, 0.05, 0.09, { r: 0.02 });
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
    for (const [a, b] of parts.filter(([, , y0, y1]) => y > y0 && y < y1)) { const out0 = a === 0 ? 0.26 + r() * 0.08 : 0, out1 = b === len ? 0.26 + r() * 0.08 : 0; s.rod(PLANED, c, (a + b) / 2 + (out1 - out0) / 2, y, 0, q, b - a + out0 + out1, { axis: 'x', seg: 10 }); }
    for (const [a, b] of parts.filter(([, , y0, y1]) => y > y0 && y < y1)) s.box(SURF.wood, 0x9a8a72, (a + b) / 2, y + q * 0.93, 0, b - a, 0.05, 0.16, { r: 0.01 });
  }
  for (const [a, b, y0, y1] of gaps) {
    const c = 0x2f4d46; for (const e of [a, b]) s.box(SURF.satin, c, e, (y0 + y1) / 2, 0, 0.12, y1 - y0 + 0.12, 0.42, { r: 0.02 }); s.box(SURF.satin, c, (a + b) / 2, y1 + 0.03, 0, b - a + 0.3, 0.13, 0.44, { r: 0.02 });
    if (y0 > 0) { s.box(SURF.satin, c, (a + b) / 2, y0, 0, b - a + 0.3, 0.09, 0.5, { r: 0.02 }); for (const e of [-1, 1]) { const px = e < 0 ? a - (b - a) * 0.27 : b + (b - a) * 0.27; for (let k = 0; k < 4; k++) s.box(PAINTED, new THREE.Color(0x3c6157).multiplyScalar(0.85 + r() * 0.3), px + (k - 1.5) * (b - a) * 0.118, (y0 + y1) / 2, out * 0.19, (b - a) * 0.11, y1 - y0, 0.03, { r: 0.006 }); s.box(PAINTED, 0x2c4a42, px, (y0 + y1) / 2 + 0.25, out * 0.215, (b - a) * 0.47, 0.07, 0.03, { r: 0.006 }); } s.box(SNOW, WHITE, (a + b) / 2, y0 + 0.07, out * 0.12, b - a, 0.06, 0.22, { r: 0.025 }); }
  }
  s.base = old; s.bake();
}

/** Icicles along an edge, in clusters with bare stretches between them. */
export function icicles(s: Sculpt, x0: number, x1: number, y: number, z: number, seed: number, alongZ = false) {
  const r = seeded(seed + 5), a = Math.min(x0, x1), b = Math.max(x0, x1);
  for (let t = a + r() * 0.2; t < b; t += 0.05 + r() * 0.16) { const wet = 0.5 + 0.5 * Math.sin(t * 1.7 + seed) * Math.sin(t * 0.63 + seed * 2); if (r() > wet * 1.1) continue; const l = 0.07 + r() ** 2 * 0.62 * wet; if (alongZ) icicle(s, z, y, t, l, r); else icicle(s, t, y, z + (r() - 0.5) * 0.04, l, r); }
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

/** Where the glass of the generator is, before `ry`: it looks along -x and leans back. */
export const GENERATOR = { x: -1.23, y: 1.21, lean: 0.42 };
/** Diesel generator on skids. 2.6 long, 1.35 high, 1.2 deep. The switch panel faces -x before `ry`. */
export function generator(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry, () => {
    for (const e of [-1, 1]) s.box(SURF.satin, 0x1e2229, 0, 0.08, e * 0.42, 2.6, 0.16, 0.14, { r: 0.02 });
    s.box(SURF.paint, 0x3e6a4e, 0.35, 0.58, 0, 1.5, 0.75, 0.78, { r: 0.06 }); s.box(SURF.satin, 0x2c4d39, 0.35, 1.05, 0, 1.3, 0.24, 0.56, { r: 0.05 });
    for (let i = 0; i < 4; i++) { s.rod(SURF.metal, 0x8a929f, -0.1 + i * 0.3, 1.2, 0, 0.08, 0.14, { seg: 12 }); s.limb(SURF.metal, 0x6a5a4a, [-0.1 + i * 0.3, 0.95, 0.3], [-0.1 + i * 0.3, 0.75, 0.46], [[0, 0.04, 0.04], [1, 0.04, 0.04]], { seg: 8, smooth: 1 }); }
    s.rod(SURF.metal, 0x5a4e44, 0.35, 0.74, 0.48, 0.07, 1.3, { axis: 'x', seg: 12 }); s.rod(SURF.metal, 0x5a4e44, 1.02, 1.0, 0.48, 0.055, 0.6, { seg: 10 });
    s.rod(SURF.satin, 0x4a5464, -0.72, 0.6, 0, 0.36, 0.7, { axis: 'x', seg: 22 }); for (let i = 0; i < 5; i++) s.rod(SURF.metal, 0x2a303a, -0.95 + i * 0.11, 0.6, 0, 0.375, 0.03, { axis: 'x', seg: 22 });
    s.box(SURF.satin, 0x23272f, 1.2, 0.62, 0, 0.12, 0.85, 0.9, { r: 0.02 }); for (let i = 0; i < 8; i++) s.box(SURF.metal, 0x6b717d, 1.265, 0.28 + i * 0.1, 0, 0.012, 0.04, 0.78, { r: 0.004 });
    // The control head: a steel box with its own post, cables down into the engine. The glass goes on `GENERATOR`
    s.box(SURF.armour, 0x8d96a0, -1.17, 0.52, 0, 0.2, 0.72, 0.74, { r: 0.03 }); s.box(SURF.satin, 0x1c2027, -1.275, 0.46, 0, 0.016, 0.44, 0.56, { r: 0.006 }); for (let i = 0; i < 6; i++) s.box(SURF.metal, 0x59616c, -1.288, 0.3 + i * 0.062, 0, 0.014, 0.022, 0.5, { r: 0.004, rz: 0.5 });
    for (const e of [-1, 1]) { s.box(SURF.satin, 0x2a3038, -1.13, 0.98, e * 0.24, 0.07, 0.34, 0.07, { r: 0.012 }); s.limb(SURF.rubber, 0x101216, [-1.08, 1.05, e * 0.13], [-0.72, 0.9, e * 0.2], [[0, 0.017, 0.017], [0.5, 0.017, 0.017, -0.09], [1, 0.017, 0.017]], { seg: 8, smooth: 1 }); }
    s.box(SURF.satin, 0xd99a1c, -1.286, 0.76, 0, 0.012, 0.05, 0.6, { r: 0.003 }); for (let i = 0; i < 6; i++) s.box(SURF.satin, 0x15171c, -1.292, 0.76, -0.25 + i * 0.1, 0.008, 0.05, 0.035, { rx: 0.6, r: 0.002 });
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
    s.box(OILED_OAK, 0x6b4a32, 0, 0.75, 0, len, 0.05, 0.8, { r: 0.012 }); for (const e of [-1, 1]) { s.box(OILED_OAK, 0x4a3324, e * (len / 2 - 0.3), 0.37, 0, 0.5, 0.72, 0.7, { r: 0.012 }); for (let i = 0; i < 3; i++) for (const f of [-1, 1]) { s.box(OILED_OAK, 0x5d4030, e * (len / 2 - 0.3), 0.16 + i * 0.22, f * 0.355, 0.44, 0.19, 0.02, { r: 0.008 }); s.box(SURF.metal, 0xa8926a, e * (len / 2 - 0.3), 0.16 + i * 0.22, f * 0.372, 0.12, 0.02, 0.02, { r: 0.006 }); } }
    for (let i = 0; i < 5; i++) s.box(SURF.cloth, pickPaper(r), (r() - 0.5) * (len - 0.5), 0.782 + i * 0.002, (r() - 0.5) * 0.4, 0.21, 0.004, 0.297, { r: 0.001, ry: r() * 1.4 }); s.rod(SURF.paint, 0xd9dde0, len * 0.2, 0.83, 0.2, 0.04, 0.1, { seg: 14 });
    const lx = -len / 2 + 0.4; s.rod(SURF.satin, 0x1d2027, lx, 0.79, -0.15, 0.09, 0.025, { seg: 16 }); s.limb(SURF.metal, 0x8a7a54, [lx, 0.8, -0.15], [lx + 0.08, 1.16, -0.1], [[0, 0.01, 0.01], [1, 0.01, 0.01]], { seg: 6, smooth: 1 }); s.rod(SURF.paint, 0x2f5548, lx + 0.12, 1.16, -0.06, 0.11, 0.1, { top: 0.04, seg: 16 }); s.rod(SURF.glow, hdr('#ffc27a', 2.4), lx + 0.12, 1.112, -0.06, 0.08, 0.01, { seg: 14 });
  });
}
/** The desk the relay is run from: 5.6 wide, 1.2 high, worked from +z. Its glass is put on by the map. */
export function transmitterDesk(s: Sculpt, x: number, z: number) {
  stand(s, x, z, 0, () => {
    const SHELL = 0x59626f, DARK = 0x1b2027;
    for (const k of [-1.72, 0, 1.72]) {
      s.add(profile([[-0.5, 0.14], [0.1, 0.14], [0.16, 0.7], [0.4, 0.78], [0.4, 0.83], [0.04, 1.2], [-0.1, 1.22], [-0.5, 1.22]], 1.66, { bevel: 0.012, round: 0.02 }), SURF.paint, SHELL, { x: k }); s.box(SURF.satin, DARK, k, 0.07, -0.2, 1.6, 0.14, 0.5, { r: 0.01 });
      // Doors with a dark vent and a pull, and a light under the edge of the top
      for (const e of [-1, 1]) { const q = k + e * 0.4; s.box(SURF.paint, 0x464e5a, q, 0.42, 0.122, 0.74, 0.48, 0.03, { r: 0.012, rx: 0.107 }); s.box(SURF.satin, DARK, q, 0.42, 0.142, 0.5, 0.2, 0.012, { r: 0.006, rx: 0.107 }); for (let i = 0; i < 5; i++) s.box(SURF.metal, 0x59616c, q, 0.35 + i * 0.036, 0.142 + i * 0.0035, 0.46, 0.012, 0.012, { r: 0.003 }); s.box(SURF.metal, 0xb9c0ca, q, 0.6, 0.168, 0.18, 0.016, 0.02, { r: 0.006 }); }
      s.box(SURF.glow, hdr('#8fc4ff', 0.8), k, 0.757, 0.3, 1.3, 0.008, 0.012, { r: 0.003 });
    }
    for (const k of [-0.86, 0.86, -2.62, 2.62]) s.box(SURF.satin, DARK, k, 0.72, -0.17, 0.07, 1.0, 0.62, { r: 0.012 });
    // Between the sheets of glass: a rail of real keys, guarded switches, and a dial for each hand
    for (const k of [-0.86, 0.86]) stand2(s, k, () => { s.box(SURF.satin, DARK, 0, 0, 0, 0.5, 0.42, 0.02, { r: 0.012 }); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { s.box(SURF.polymer, j === 1 && i === 2 ? 0xa3382a : 0x59626f, -0.14 + i * 0.14, 0.12 - j * 0.085, 0.02, 0.1, 0.055, 0.022, { r: 0.009 }); if ((i + j) % 2) s.box(SURF.glow, hdr('#8fc4ff', 1.1), -0.14 + i * 0.14, 0.135 - j * 0.085, 0.032, 0.05, 0.005, 0.003, { r: 0.001 }); } s.rod(SURF.metal, 0xaab2be, 0, -0.145, 0.03, 0.042, 0.05, { axis: 'z', seg: 24 }); s.box(SURF.glow, hdr('#8fc4ff', 1.3), 0, -0.118, 0.056, 0.005, 0.02, 0.003, { r: 0.001 }); });
    // A microphone on a neck, headphones, a mug
    s.rod(SURF.satin, DARK, 0.62, 1.235, -0.2, 0.05, 0.03, { seg: 18 }); s.limb(SURF.metal, 0x8a929f, [0.62, 1.24, -0.2], [0.5, 1.5, 0.05], [[0, 0.008, 0.008], [0.5, 0.008, 0.008, 0.05], [1, 0.008, 0.008]], { seg: 8, smooth: 1 }); s.limb(SURF.rubber, 0x101114, [0.5, 1.5, 0.05], [0.47, 1.49, 0.13], [[0, 0.018, 0.018], [0.5, 0.026, 0.026], [1, 0.022, 0.022]], { seg: 12, smooth: 1 });
    s.add(new THREE.TorusGeometry(0.085, 0.01, 6, 20, Math.PI), SURF.satin, DARK, { x: -1.0, y: 1.25, z: -0.28, rx: -1.4 }); for (const e of [-1, 1]) s.rod(SURF.rubber, 0x15171b, -1.0 + e * 0.085, 1.25, -0.27, 0.036, 0.035, { seg: 14 }); s.rod(SURF.paint, 0xd9dde0, 1.9, 1.27, -0.3, 0.04, 0.095, { seg: 16 });
  });
}
/** What hangs on the front of the relay: cladding between the windows, heat pumps, small dishes, meters, a porch. `x` is the middle of the door, +z is out. */
export function relayFront(s: Sculpt, x: number, z: number, h: number) {
  stand(s, x, z, 0, () => {
    const METAL = 0x4d5663, DARK = 0x1b2027;
    // Ribbed steel from the foot to the sills, and a flashing over it
    for (const [a, b] of [[-10.6, -1.55], [1.55, 9.6]]) { const n = Math.round((b - a) / 0.3); for (let i = 0; i < n; i++) s.box(SURF.satin, new THREE.Color(METAL).multiplyScalar(0.86 + ((i * 7) % 5) * 0.06), a + (i + 0.5) * ((b - a) / n), 0.44, 0.03, 0.2, 0.84, 0.05, { r: 0.018 }); s.box(SURF.metal, 0x7b8492, (a + b) / 2, 0.88, 0.04, b - a, 0.03, 0.1, { r: 0.006, rx: 0.2 }); }
    // The porch: two steel posts, a roof with snow on it, a light strip under its edge
    for (const e of [-1, 1]) { s.box(SURF.satin, DARK, e * 1.44, 1.36, 0.12, 0.12, 2.72, 0.2, { r: 0.014 }); s.limb(SURF.metal, 0x59616c, [e * 1.44, 2.3, 0.2], [e * 1.44, 2.72, 1.0], [[0, 0.025, 0.025], [1, 0.025, 0.025]], { seg: 6 }); s.box(SURF.glow, hdr('#8fc4ff', 1.6), e * 1.44, 1.4, 0.224, 0.018, 1.7, 0.008, { r: 0.003 }); }
    s.box(SURF.satin, METAL, 0, 2.76, 0.62, 3.2, 0.09, 1.2, { r: 0.016, rx: 0.06 }); s.box(SURF.satin, DARK, 0, 2.72, 1.22, 3.24, 0.14, 0.05, { r: 0.01 }); snowCap(s, 0, 2.8, 0.62, 3.2, 1.2, 0.2, 5);
    // Heat pumps on brackets
    for (const [px, py] of [[-10.3, 1.72], [3.35, 1.72]]) { s.box(SURF.paint, 0x9aa3ae, px, py, 0.26, 0.95, 0.68, 0.36, { r: 0.03 }); s.rod(SURF.satin, DARK, px - 0.12, py, 0.445, 0.27, 0.015, { axis: 'z', seg: 24 }); for (let i = 0; i < 4; i++) s.add(new THREE.TorusGeometry(0.06 + i * 0.062, 0.006, 4, 24), SURF.metal, 0x8a929f, { x: px - 0.12, y: py, z: 0.456 }); for (const a of [0, 1.05, 2.1]) s.box(SURF.metal, 0x8a929f, px - 0.12, py, 0.458, 0.52, 0.01, 0.006, { rz: a }); for (let i = 0; i < 6; i++) s.box(SURF.satin, DARK, px + 0.35, py - 0.2 + i * 0.075, 0.442, 0.16, 0.02, 0.006); for (const e of [-0.34, 0.34]) s.box(SURF.metal, 0x4b525e, px + e, py - 0.37, 0.22, 0.05, 0.06, 0.44, { r: 0.008 }); snowCap(s, px, py + 0.33, 0.26, 0.95, 0.36, 0.12, px); s.limb(SURF.rubber, 0x15171b, [px + 0.42, py - 0.3, 0.12], [px + 0.42, 0.95, 0.07], [[0, 0.022, 0.022], [1, 0.022, 0.022]], { seg: 7 }); }
    // Meters, conduits up to the roof, a row of small dishes
    for (const [px, w] of [[2.25, 0.42], [9.2, 0.5]]) { s.box(SURF.paint, 0x6e7884, px, 1.75, 0.09, w, 0.6, 0.16, { r: 0.018 }); s.box(SURF.satin, DARK, px, 1.86, 0.172, w * 0.6, 0.2, 0.01, { r: 0.004 }); s.box(SURF.glow, hdr('#ffb84a', 1.2), px, 1.86, 0.178, w * 0.4, 0.05, 0.004); s.box(SURF.metal, 0xb9c0ca, px + w * 0.32, 1.6, 0.18, 0.02, 0.08, 0.02, { r: 0.006 }); for (const e of [-0.09, 0, 0.09]) s.rod(SURF.metal, 0x7b8492, px + e, (2.05 + h) / 2, 0.06, 0.016, h - 2.05, { seg: 7 }); }
    for (const [px, r] of [[-5.6, 0.34], [-4.75, 0.26], [8.3, 0.3]]) { s.limb(SURF.metal, 0x59616c, [px, 2.62, 0.02], [px, 2.72, 0.32], [[0, 0.02, 0.02], [1, 0.02, 0.02]], { seg: 6 }); const pts: Ring[] = [[0, 0.02, 0.02], [0.03, r * 0.5, r * 0.5], [0.1, r * 0.85, r * 0.85], [0.17, r, r], [0.18, r * 0.98, r * 0.98]]; s.add(tube(pts, { seg: 20 }), SURF.paint, 0xb9c1cc, { x: px, y: 2.74, z: 0.3, rx: 1.15, ry: px > 0 ? -0.4 : 0.3 }, 50); }
    // Orison's sheets on the wall beside the door
    s.box(SURF.satin, 0xdfe6ef, -2.15, 1.66, 0.045, 0.62, 0.86, 0.02, { r: 0.006 }); s.box(SURF.satin, 0x1f55c8, -2.15, 1.98, 0.058, 0.62, 0.2, 0.006); for (let i = 0; i < 6; i++) s.box(SURF.satin, 0x59616c, -2.19 + (i % 2) * 0.03, 1.8 - i * 0.075, 0.058, 0.44 - (i % 3) * 0.06, 0.018, 0.004);
  });
}
/** A place on the sloping top of the transmitter desk. */
const stand2 = (s: Sculpt, x: number, f: () => void) => { const was = s.base; s.base = (was ?? new THREE.Matrix4()).clone().multiply(place({ x, y: 1.035, z: 0.225, rx: -0.76 })); f(); s.base = was; };
const pickPaper = (r: () => number) => [0xe9e4d6, 0xd9dde4, 0xe3d8b8][Math.floor(r() * 3)];

// ---- Rooms ---------------------------------------------------------------------------------------------------------
// Everything below hangs on or stands close against a wall: `x`, `z` is a point on the face of the wall and local +z
// points into the room. Nothing reaches further out than a person's own shoulders, so none of it needs a solid box.
type Paint = THREE.ColorRepresentation;
const within = (old: THREE.Matrix4 | null, at: Parameters<typeof place>[0]) => (old ? old.clone().multiply(place(at)) : place(at));
const tint = (c: Paint, k: number) => new THREE.Color(c).multiplyScalar(k);
const wall = (s: Sculpt, x: number, z: number, ry: number, f: () => void) => stand(s, x, z, ry, f, 0.02);

/** Floorboards, wall boards or ceiling: planks of different lengths and shades. `flat` lies, `x` and `z` stand up along that axis. */
export function planks(s: Sculpt, way: 'flat' | 'x' | 'z', x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, wide: number, color: Paint, seed: number, wood = PLANED) {
  const r = seeded(seed + 301), was = s.plain; s.plain = true;
  if (way === 'flat') for (let x = x0; x < x1 - 0.02; x += wide) for (let z = z0 - r() * 2; z < z1 - 0.02; ) { const l = 2.2 + r() * 1.9, a = Math.max(z, z0), e = Math.min(z + l, z1), w = Math.min(wide, x1 - x); if (e - a > 0.05) s.box(wood, tint(color, 0.72 + r() * 0.5), x + w / 2, (y0 + y1) / 2 + (r() - 0.5) * 0.004, (a + e) / 2, w - 0.012, y1 - y0, e - a - 0.01); z += l; }
  else for (let t = way === 'x' ? x0 : z0; t < (way === 'x' ? x1 : z1) - 0.02; t += wide) { const w = Math.min(wide, (way === 'x' ? x1 : z1) - t), c = tint(color, 0.76 + r() * 0.42); if (way === 'x') s.box(wood, c, t + w / 2, (y0 + y1) / 2, (z0 + z1) / 2, w - 0.01, y1 - y0, z1 - z0); else s.box(wood, c, (x0 + x1) / 2, (y0 + y1) / 2, t + w / 2, x1 - x0, y1 - y0, w - 0.01); }
  s.plain = was;
}

/** A winter of snow on a roof: thick, sagging, hanging over the edges. `y` is the top of the roof; `rx` tips it with a slope. */
export function snowRoof(s: Sculpt, x: number, y: number, z: number, w: number, d: number, h: number, seed: number, rx = 0, lip = 0.16) {
  const n = Math.max(4, Math.ceil(w / 0.42)), wob = (t: number, k: number) => 0.5 + 0.28 * Math.sin(t * 1.3 + seed + k * 2.1) + 0.22 * Math.sin(t * 3.1 + seed * 1.7 + k);
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const e = Math.min(i, n - i) / n * w, px = (i / n - 0.5) * (w + lip * 1.4), end = 0.35 + 0.65 * smooth(0, 0.4, e), H = h * end, side = (f: number): V3[] => { const out = lip * (0.45 + wob(px, f) * 0.9) * end, drop = 0.02 + 0.13 * wob(px * 1.4, f + 3) * end; return [[px, 0, f * (d / 2 - 0.12)], [px, -drop, f * (d / 2 + out * 0.45)], [px, -drop * 0.4 + H * 0.2, f * (d / 2 + out)], [px, H * 0.68, f * (d / 2 + out * 0.6)], [px, H * 0.95, f * (d / 2 - 0.16)]]; };
    const over = [-0.28, 0, 0.28].map((q): V3 => [px, H * (0.98 + 0.2 * wob(px * 0.8 + q * 5, 7)), q * d]);
    return [...side(-1), ...over, ...side(1).reverse()];
  });
  s.add(outward(grid(rows, { ring: true, caps: true }), [0, h * 0.4, 0]), SNOW, WHITE, { x, y, z, rx }, 80);
}

/** Skis in pairs, leaning on a rail, with their poles. `n` pairs, 0.34 m each. */
export function skiRack(s: Sculpt, x: number, z: number, ry: number, n: number, seed: number) {
  const r = seeded(seed + 80);
  wall(s, x, z, ry, () => {
    for (const y of [0.32, 1.32]) s.box(OILED_OAK, 0x4a382a, 0, y, 0.05, n * 0.34 + 0.2, 0.09, 0.05, { r: 0.012 });
    for (let i = 0; i < n; i++) for (const e of [-1, 1]) {
      const lx = (i - (n - 1) / 2) * 0.34 + e * 0.045, c = [0xb23a2e, 0x2f5a70, 0xc9b27a, 0x3d6a55][Math.floor(r() * 4 + i) % 4], tall = 1.78 + r() * 0.1;
      s.add(profile([[0.2, 0.02], [0.212, 0.02], [0.125, tall - 0.16], [0.15, tall - 0.05], [0.2, tall], [0.19, tall + 0.012], [0.138, tall - 0.04], [0.112, tall - 0.16]], 0.072, { bevel: 0.003, round: 0.004 }), SURF.paint, c, { x: lx }); s.box(SURF.metal, 0x9aa1ad, lx, 0.82, 0.185, 0.066, 0.13, 0.045, { r: 0.01, rx: -0.05 }); s.box(SURF.webbing, 0x1d2027, lx, 0.93, 0.19, 0.07, 0.03, 0.05, { r: 0.008 });
      s.limb(SURF.alu, 0xa8b0bc, [lx + e * 0.09, 0.02, 0.17], [lx + e * 0.07, 1.22, 0.09], [[0, 0.007, 0.007], [1, 0.009, 0.009]], { seg: 6, smooth: 1 }); s.rod(SURF.rubber, 0x15171b, lx + e * 0.07, 1.27, 0.088, 0.014, 0.13, { seg: 8 }); s.add(new THREE.TorusGeometry(0.045, 0.005, 5, 12).rotateX(Math.PI / 2), SURF.polymer, 0x15171b, { x: lx + e * 0.09, y: 0.12, z: 0.162 });
    }
  });
}

/** Winter coats on a row of hooks, with a cap or a scarf here and there. */
export function coats(s: Sculpt, x: number, z: number, ry: number, colors: Paint[], seed: number) {
  const r = seeded(seed + 90), n = colors.length;
  wall(s, x, z, ry, () => {
    s.box(OILED_OAK, 0x5a4330, 0, 1.78, 0.025, n * 0.42 + 0.16, 0.12, 0.04, { r: 0.01 });
    colors.forEach((c, i) => {
      const lx = (i - (n - 1) / 2) * 0.42, long = 0.95 + r() * 0.25, lean = (r() - 0.5) * 0.06; s.limb(SURF.metal, 0xb09a62, [lx, 1.78, 0.04], [lx, 1.8, 0.12], [[0, 0.009, 0.009], [1, 0.007, 0.007]], { seg: 6, smooth: 1 });
      s.add(tube([[-long, 0.2, 0.09, lean], [-long * 0.6, 0.19, 0.085, lean * 0.5], [-0.32, 0.18, 0.08], [-0.12, 0.17, 0.075], [-0.03, 0.09, 0.055], [0.02, 0.05, 0.04]] as Ring[], { seg: 20, folds: 0.028, seed: seed + i }), SURF.cloth, c, { x: lx, y: 1.76, z: 0.13 }, 70);
      for (const e of [-1, 1]) s.limb(SURF.cloth, tint(c, 0.9), [lx + e * 0.14, 1.63, 0.14], [lx + e * 0.21, 1.02 + r() * 0.05, 0.16], [[0, 0.06, 0.055], [0.5, 0.055, 0.05, 0.01], [1, 0.05, 0.045]], { seg: 10, folds: 0.012, seed: i });
      s.box(SURF.metal, 0x8a8f98, lx, 1.35, 0.215, 0.006, 0.55, 0.004, { r: 0.001 }); if (r() < 0.5) s.add(tube([[-0.5, 0.045, 0.02], [0, 0.05, 0.025], [0.05, 0.06, 0.05]] as Ring[], { seg: 10, folds: 0.01 }), SURF.velvet, 0x9c3b30, { x: lx + 0.09, y: 1.72, z: 0.2 }, 70);
      for (const e of [-1, 1]) s.add(profile([[-0.13, 0], [0.13, 0], [0.13, 0.07], [0.02, 0.12], [-0.02, 0.3], [-0.12, 0.3]], 0.095, { bevel: 0.012, round: 0.02 }), SURF.leather, tint(0x2a211b, 0.8 + r() * 0.5), { x: lx + e * 0.06, z: 0.17, ry: (r() - 0.5) * 0.4 });
    });
  });
}

/** Shelves along a wall, filled. `tins`, `books` or `radio` per shelf; from the bottom up, `y` of each. */
export function shelves(s: Sculpt, x: number, z: number, ry: number, w: number, list: [y: number, what: 'tins' | 'books' | 'gear'][], seed: number, sides = false) {
  const r = seeded(seed + 110);
  wall(s, x, z, ry, () => {
    if (sides) { for (const e of [-1, 1]) s.box(OILED_OAK, 0x4f3b2b, e * (w / 2), (list[list.length - 1][0] + 0.4) / 2, 0.15, 0.035, list[list.length - 1][0] + 0.4, 0.3, { r: 0.008 }); s.box(OILED_OAK, 0x4f3b2b, 0, list[list.length - 1][0] + 0.4, 0.15, w + 0.06, 0.035, 0.32, { r: 0.008 }); }
    for (const [y, what] of list) {
      s.box(OILED_OAK, 0x66503a, 0, y, 0.145, w, 0.03, 0.28, { r: 0.006 }); if (!sides) for (const e of [-1, 1]) { s.box(SURF.metal, 0x3a404a, e * (w / 2 - 0.18), y - 0.1, 0.012, 0.025, 0.2, 0.02, { r: 0.004 }); s.limb(SURF.metal, 0x3a404a, [e * (w / 2 - 0.18), y - 0.18, 0.02], [e * (w / 2 - 0.18), y - 0.02, 0.22], [[0, 0.008, 0.008], [1, 0.008, 0.008]], { seg: 5, smooth: 1 }); }
      for (let t = -w / 2 + 0.06; t < w / 2 - 0.08; ) {
        if (what === 'books') { if (r() < 0.12) { t += 0.1 + r() * 0.16; continue; } const k = 0.03 + r() * 0.045, h = 0.21 + r() * 0.09; s.box(r() < 0.5 ? SURF.cloth : SURF.leather, [0x5b2b26, 0x24405a, 0x2f4d3c, 0x7a6a44, 0x3a3d44, 0x8c8472, 0x6a4a2c][Math.floor(r() * 7)], t + k / 2, y + 0.016 + h / 2, 0.15 + (r() - 0.5) * 0.03, k - 0.003, h, 0.18, { r: 0.005, rz: r() < 0.1 ? 0.16 : 0 }); if (r() < 0.7) s.box(SURF.cloth, 0xd8d0ba, t + k / 2, y + 0.06 + h * 0.5, 0.247, k * 0.6, 0.05, 0.003, { r: 0.001 }); t += k; }
        else if (what === 'tins') { const k = 0.035 + r() * 0.035, h = 0.09 + r() * 0.13, c = [0x8f2f28, 0xc9ccc4, 0x35594a, 0xb08a34, 0x2f4d66, 0x8a8f98][Math.floor(r() * 6)]; s.rod(r() < 0.6 ? SURF.paint : SURF.metal, c, t + k, y + 0.016 + h / 2, 0.12 + r() * 0.07, k, h, { seg: 14 }); s.rod(SURF.metal, 0xaab0ba, t + k, y + 0.018 + h, 0.15, k * 0.72, 0.012, { seg: 12 }); if (r() < 0.7) s.rod(SURF.cloth, 0xddd5bd, t + k, y + 0.016 + h * 0.5, 0.12 + r() * 0.07, k * 1.012, h * 0.45, { seg: 14 }); t += k * 2 + 0.015 + r() * 0.09; }
        else { const k = 0.14 + r() * 0.16, h = 0.1 + r() * 0.12; s.box(r() < 0.5 ? SURF.paint : SURF.polymer, [0x4a5140, 0x2b3038, 0x6b5a3a, 0x7d8590][Math.floor(r() * 4)], t + k / 2, y + 0.016 + h / 2, 0.14, k, h, 0.2, { r: 0.014 }); s.box(SURF.metal, 0x9aa1ad, t + k / 2, y + 0.02 + h, 0.14, k * 0.5, 0.014, 0.02, { r: 0.004 }); if (r() < 0.6) { s.rod(SURF.metal, 0x15171c, t + k * 0.3, y + 0.016 + h * 0.5, 0.243, 0.022, 0.014, { axis: 'z', seg: 12 }); s.box(SURF.glow, hdr('#ffb84a', 1.1), t + k * 0.72, y + 0.016 + h * 0.6, 0.242, 0.03, 0.012, 0.004, { r: 0.001 }); } t += k + 0.05 + r() * 0.1; }
      }
    }
  });
}

/** Tools hung on a board: saw, hammer, spanners, axe, rope. About 1.6 wide, 0.75 high. */
export function toolBoard(s: Sculpt, x: number, y: number, z: number, ry: number, seed: number) {
  const r = seeded(seed + 130);
  wall(s, x, z, ry, () => {
    for (let i = 0; i < 6; i++) s.box(SURF.wood, tint(0x5b4632, 0.8 + r() * 0.4), 0, y - 0.31 + i * 0.125, 0.015, 1.66, 0.118, 0.025, { r: 0.004 });
    for (let i = 0; i < 5; i++) { const lx = -0.72 + i * 0.09, l = 0.16 + i * 0.035; s.box(SURF.metal, 0xa3aab6, lx, y + 0.12 - l / 2, 0.036, 0.022, l, 0.01, { r: 0.004 }); for (const e of [0, -l]) s.rod(SURF.metal, 0xa3aab6, lx, y + 0.12 + e, 0.036, 0.021, 0.012, { axis: 'z', seg: 10 }); }
    s.box(PLANED, 0x9a7446, -0.12, y - 0.06, 0.05, 0.028, 0.34, 0.032, { r: 0.012 }); s.box(SURF.metal, 0x4c525c, -0.12, y + 0.13, 0.055, 0.15, 0.045, 0.045, { r: 0.01 }); // Hammer
    s.add(profile([[-0.16, 0], [0.34, 0.03], [0.34, 0.06], [-0.16, 0.16]], 0.006, { bevel: 0.001 }), SURF.metal, 0xb3bac4, { x: 0.28, y: y + 0.02, z: 0.04, ry: Math.PI / 2 }); s.box(OILED_RED, 0x9a5a34, 0.1, y + 0.1, 0.04, 0.1, 0.15, 0.026, { r: 0.02 }); // Saw
    s.limb(PLANED, 0x9a7446, [0.62, y - 0.32, 0.05], [0.7, y + 0.26, 0.05], [[0, 0.018, 0.013], [0.5, 0.015, 0.011], [1, 0.017, 0.013]], { seg: 8 }); s.add(profile([[-0.05, -0.05], [0.05, -0.04], [0.13, -0.09], [0.15, 0.06], [0.05, 0.04], [-0.05, 0.05]], 0.028, { bevel: 0.006 }), SURF.metal, 0x8b929e, { x: 0.7, y: y + 0.22, z: 0.05, ry: -Math.PI / 2 }); // Axe
    for (let i = 0; i < 5; i++) s.add(new THREE.TorusGeometry(0.11 - i * 0.006, 0.011, 6, 22), SURF.webbing, tint(0xb09a6a, 0.85 + r() * 0.3), { x: 0.42 + (r() - 0.5) * 0.012, y: y - 0.2, z: 0.03 + i * 0.013 });
  });
}

/** Snowshoes, a shovel and two ice axes on pegs. 1.7 wide. */
export function wallGear(s: Sculpt, x: number, z: number, ry: number) {
  wall(s, x, z, ry, () => {
    for (const e of [-1, 1]) { const lx = -0.55 + e * 0.15; s.add(new THREE.TorusGeometry(0.13, 0.011, 6, 26).scale(0.85, 2.3, 1), PLANED, 0xa07a4a, { x: lx, y: 1.55, z: 0.04, rz: e * 0.04 }); for (let i = -4; i <= 4; i++) { const k = Math.sqrt(1 - (i / 4.6) ** 2) * 0.105; for (const f of [-1, 1]) s.limb(SURF.webbing, 0xb9a988, [lx - k, 1.55 + i * 0.06, 0.04], [lx + k, 1.55 + i * 0.06 + f * 0.05, 0.04], [[0, 0.003, 0.003], [1, 0.003, 0.003]], { seg: 4, smooth: 1 }); } s.box(SURF.leather, 0x3a2a1f, lx, 1.55, 0.055, 0.2, 0.05, 0.02, { r: 0.006 }); s.limb(PLANED, 0x3d2c20, [lx, 1.86, 0], [lx, 1.87, 0.09], [[0, 0.01, 0.01], [1, 0.01, 0.01]], { seg: 6, smooth: 1 }); }
    s.limb(PLANED, 0x9a7446, [0.12, 0.42, 0.13], [0.12, 1.5, 0.05], [[0, 0.017, 0.017], [1, 0.016, 0.016]], { seg: 8, smooth: 1 }); s.add(profile([[0, 0], [0.012, 0], [0.05, 0.2], [0.03, 0.4], [0.016, 0.4], [0.034, 0.2]], 0.27, { bevel: 0.003, round: 0.004 }), SURF.alu, 0xb4bcc8, { x: 0.12, y: 0.04, z: 0.11 }); s.box(SURF.polymer, 0x15171b, 0.12, 1.52, 0.05, 0.13, 0.03, 0.03, { r: 0.012 });
    for (const e of [0, 1]) { const lx = 0.48 + e * 0.24; s.limb(SURF.alu, e ? 0xc7402e : 0x3a6ea5, [lx, 1.1, 0.04], [lx, 1.72, 0.04], [[0, 0.012, 0.009], [1, 0.013, 0.01]], { seg: 8, smooth: 1 }); s.add(profile([[-0.15, -0.045], [-0.02, 0.012], [0.09, 0.012], [0.1, -0.015], [0, -0.014], [-0.13, -0.06]], 0.014, { bevel: 0.002 }), SURF.metal, 0xb3bac4, { x: lx, y: 1.73, z: 0.04, ry: Math.PI / 2 }); }
  });
}

/** Grey fuse cabinet with breakers, a meter and the pipes that run into it. */
export function fuseBox(s: Sculpt, x: number, z: number, ry: number, top: number, seed: number) {
  const r = seeded(seed + 150);
  wall(s, x, z, ry, () => {
    s.box(SURF.paint, 0x7c858f, 0, 1.5, 0.08, 0.62, 0.86, 0.15, { r: 0.018 }); s.box(SURF.paint, 0x666f79, 0, 1.62, 0.158, 0.5, 0.48, 0.012, { r: 0.006 });
    for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) { const lx = -0.2 + i * 0.057, y = 1.72 - j * 0.2; s.box(SURF.polymer, 0x1a1c21, lx, y, 0.168, 0.048, 0.12, 0.02, { r: 0.005 }); s.box(SURF.polymer, r() < 0.8 ? 0xd6d2c4 : 0xb23a2e, lx, y + (r() < 0.75 ? 0.02 : -0.02), 0.185, 0.02, 0.045, 0.022, { r: 0.004 }); }
    s.rod(SURF.metal, 0x15171c, 0.13, 1.22, 0.16, 0.07, 0.03, { axis: 'z', seg: 20 }); s.box(SURF.cloth, 0xe6dfcc, 0.13, 1.22, 0.177, 0.09, 0.08, 0.004, { r: 0.002 }); s.box(SURF.paint, 0xc03a2c, 0.13, 1.225, 0.181, 0.004, 0.05, 0.003, { r: 0.001, rz: 0.5 }); s.box(SURF.paint, 0xd99a1c, -0.14, 1.22, 0.16, 0.13, 0.11, 0.006, { r: 0.004 }); s.box(SURF.glow, hdr('#7dffc0', 1.2), -0.14, 1.12, 0.16, 0.02, 0.012, 0.004, { r: 0.002 });
    for (const lx of [-0.2, -0.1, 0.05, 0.2]) { s.rod(SURF.metal, 0x8b939f, lx, (top + 1.93) / 2, 0.05, 0.018, top - 1.93, { seg: 8 }); for (const y of [2.1, top - 0.2]) s.box(SURF.metal, 0x59616e, lx, y, 0.03, 0.06, 0.03, 0.05, { r: 0.006 }); } s.limb(SURF.rubber, 0x15171b, [0.24, 1.08, 0.05], [0.24, 0.02, 0.06], [[0, 0.022, 0.022], [1, 0.022, 0.022]], { seg: 8, smooth: 1 });
  });
}

/** Steel lockers, `n` of them, 0.45 wide each. One door stands open. */
export function lockers(s: Sculpt, x: number, z: number, ry: number, n: number) {
  wall(s, x, z, ry, () => { for (let i = 0; i < n; i++) {
    const lx = (i - (n - 1) / 2) * 0.45, open = i === n - 2; s.box(SURF.paint, 0x46545c, lx, 1.0, 0.17, 0.445, 1.86, 0.32, { r: 0.012 }); s.box(SURF.polymer, 0x15171b, lx, 0.04, 0.16, 0.44, 0.08, 0.28, { r: 0.01 });
    if (open) s.box(SURF.polymer, 0x0b0c0f, lx, 1.0, 0.332, 0.38, 1.74, 0.004, { r: 0.002 }); const k = open ? { x: lx - 0.2, z: 0.35, ry: -0.35 } : { x: lx, z: 0.338, ry: 0 }, old = s.base; s.base = within(old, k); const m = open ? 0.2 : 0;
    s.box(SURF.paint, 0x53636c, m, 1.0, 0, 0.415, 1.8, 0.018, { r: 0.008 }); for (const y of [1.6, 1.64, 1.68, 0.3, 0.34, 0.38]) s.box(SURF.polymer, 0x15191e, m, y, 0.01, 0.22, 0.014, 0.006, { r: 0.002 }); s.box(SURF.metal, 0xa3aab6, m + 0.15, 1.05, 0.018, 0.02, 0.11, 0.025, { r: 0.006 }); s.box(SURF.cloth, 0xddd5bd, m, 1.48, 0.012, 0.11, 0.045, 0.004, { r: 0.001 }); s.base = old;
  } });
}

/** Bed folded up against the wall, with its blanket roll on the straps. 1.9 wide. */
export function foldedBunk(s: Sculpt, x: number, y: number, z: number, ry: number, blanket: Paint) {
  wall(s, x, z, ry, () => {
    s.box(PLANED, 0x54402f, 0, y, 0.05, 1.92, 0.7, 0.05, { r: 0.012 }); s.box(SURF.ripstop, 0xa9a48f, 0, y, 0.12, 1.8, 0.6, 0.1, { r: 0.045 }); for (let i = 0; i < 6; i++) s.box(SURF.webbing, 0x7c7762, -0.75 + i * 0.3, y, 0.172, 0.012, 0.58, 0.006, { r: 0.002 });
    s.rod(woven('wool'), blanket, 0.35, y + 0.44, 0.13, 0.095, 0.85, { axis: 'x', seg: 16 }); s.rod(SURF.velvet, tint(blanket, 0.6), 0.35, y + 0.44, 0.13, 0.05, 0.86, { axis: 'x', seg: 12 }); s.add(new THREE.SphereGeometry(1, 14, 10).scale(0.26, 0.085, 0.12), SURF.cloth, 0xcfc9b6, { x: -0.52, y: y + 0.42, z: 0.13 }, 80);
    for (const e of [-0.62, 0.62]) { s.box(SURF.webbing, 0x2c2f27, e, y, 0.18, 0.045, 0.74, 0.008, { r: 0.002 }); s.box(SURF.metal, 0x9aa1ad, e, y + 0.12, 0.187, 0.06, 0.045, 0.01, { r: 0.003 }); }
  });
}

/** Swivel chair with a worn seat. Pushed in under a desk it stays within reach of the desk's own box. */
export function chair(s: Sculpt, x: number, z: number, ry: number, color: Paint = 0x3a2c22) {
  stand(s, x, z, ry, () => {
    for (let i = 0; i < 5; i++) { const a = i * 1.2566; s.limb(SURF.metal, 0x4b525e, [0, 0.09, 0], [Math.cos(a) * 0.25, 0.055, Math.sin(a) * 0.25], [[0, 0.022, 0.018], [1, 0.013, 0.011]], { seg: 6, smooth: 1 }); s.ball(SURF.rubber, 0x15171b, Math.cos(a) * 0.25, 0.028, Math.sin(a) * 0.25, 0.026, 0.026, 0.026, 8); }
    s.rod(SURF.metal, 0x6b7380, 0, 0.26, 0, 0.022, 0.34, { seg: 10 }); s.add(tube([[-0.035, 0.18, 0.18], [-0.02, 0.215, 0.21], [0.02, 0.215, 0.21], [0.045, 0.17, 0.17], [0.05, 0.02, 0.02]] as Ring[], { seg: 20, square: 4 }), SURF.leather, color, { y: 0.455 }, 60);
    s.limb(SURF.metal, 0x4b525e, [0, 0.42, 0.14], [0, 0.76, 0.24], [[0, 0.02, 0.01], [0.5, 0.02, 0.01, 0, 0.03], [1, 0.02, 0.01]], { seg: 6 }); s.add(tube([[-0.13, 0.19, 0.02], [-0.11, 0.205, 0.035], [0.1, 0.205, 0.035], [0.14, 0.17, 0.02]] as Ring[], { seg: 18, square: 5 }), SURF.leather, color, { y: 0.8, z: 0.235, rx: 0.14 }, 60);
  });
}

/** Short-wave set: dial, knobs, meter, handset on a coiled lead. 0.52 wide, stands on a desk or shelf at `y`. */
export function radioSet(s: Sculpt, x: number, y: number, z: number, ry: number) {
  const old = s.base; s.base = within(old, { x, y, z, ry });
  s.box(SURF.paint, 0x4d5646, 0, 0.13, 0, 0.52, 0.25, 0.3, { r: 0.018 }); s.box(SURF.metal, 0x23272d, 0, 0.13, 0.152, 0.48, 0.21, 0.01, { r: 0.006 }); s.box(SURF.glow, hdr('#ffc27a', 0.85), -0.06, 0.175, 0.158, 0.2, 0.055, 0.004, { r: 0.002 }); for (let i = 0; i < 9; i++) s.box(SURF.polymer, 0x1a1410, -0.145 + i * 0.021, 0.183, 0.161, 0.002, i % 2 ? 0.014 : 0.026, 0.002); s.box(SURF.paint, 0xc03a2c, -0.03, 0.175, 0.162, 0.003, 0.05, 0.002);
  for (const [a, b, c] of [[-0.18, 0.075, 0.03], [-0.08, 0.075, 0.022], [0, 0.075, 0.022], [0.17, 0.16, 0.042]]) { s.rod(SURF.polymer, 0x101114, a, b, 0.17, c, 0.03, { axis: 'z', seg: 16 }); s.box(SURF.paint, 0xdcd8ca, a, b + c * 0.6, 0.187, 0.004, c * 0.6, 0.002); } for (let i = 0; i < 5; i++) s.box(SURF.polymer, 0x0b0c0e, 0.13 + i * 0.02, 0.075, 0.158, 0.008, 0.05, 0.004, { r: 0.002 });
  for (const e of [-1, 1]) s.limb(SURF.metal, 0x6b7380, [e * 0.2, 0.25, 0], [e * 0.2, 0.3, 0], [[0, 0.008, 0.008], [1, 0.008, 0.008]], { seg: 6, smooth: 1 }); s.rod(SURF.metal, 0x6b7380, 0, 0.3, 0, 0.01, 0.41, { axis: 'x', seg: 8 });
  s.limb(SURF.polymer, 0x15171b, [0.33, 0.03, 0.02], [0.33, 0.04, 0.2], [[0, 0.028, 0.022], [0.2, 0.018, 0.016], [0.8, 0.018, 0.016], [1, 0.028, 0.022]], { seg: 10 }); for (let i = 0; i < 9; i++) s.add(new THREE.TorusGeometry(0.012, 0.0035, 5, 9), SURF.rubber, 0x101114, { x: 0.26, y: 0.018, z: 0.17 - i * 0.012, ry: 0.4 }); s.base = old;
}

/** Cable lying on the floor or along a wall through a list of points, sagging into a natural line. */
export function cable(s: Sculpt, pts: V3[], r = 0.011, color: Paint = 0x121418) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'); s.add(new THREE.TubeGeometry(c, Math.max(6, Math.round(c.getLength() / 0.16)), r, 5), SURF.rubber, color, {}, 80);
}

/** Open steel tray under the ceiling with a bundle of cables in it. Along x (or z). */
export function cableTray(s: Sculpt, x: number, y: number, z: number, len: number, alongZ: boolean, seed: number) {
  const r = seeded(seed + 170), old = s.base; s.base = within(old, { x, y, z, ry: alongZ ? Math.PI / 2 : 0 });
  for (const e of [-1, 1]) s.box(SURF.metal, 0x77808d, 0, 0.03, e * 0.15, len, 0.06, 0.012, { r: 0.003 }); for (let t = -len / 2 + 0.15; t < len / 2; t += 0.3) s.box(SURF.metal, 0x6b7380, t, 0.004, 0, 0.03, 0.008, 0.29); for (let t = -len / 2 + 0.4; t < len / 2; t += 1.6) for (const e of [-1, 1]) s.rod(SURF.metal, 0x8b939f, t, 0.2, e * 0.15, 0.006, 0.36, { seg: 5 });
  for (let i = 0; i < 7; i++) { const q = (i - 3) * 0.036; cable(s, Array.from({ length: 6 }, (_, k): V3 => [(k / 5 - 0.5) * len, 0.025 + r() * 0.03, q + (r() - 0.5) * 0.03]), 0.012 + r() * 0.006, [0x121418, 0x121418, 0x2b3440, 0x5a2a20, 0x3c4a2e][Math.floor(r() * 5)]); }
  s.base = old;
}

/** Jerrycans against a wall. */
export function cans(s: Sculpt, x: number, z: number, ry: number, colors: Paint[]) {
  wall(s, x, z, ry, () => colors.forEach((c, i) => { const lx = (i - (colors.length - 1) / 2) * 0.22; s.box(SURF.paint, c, lx, 0.22, 0.2, 0.17, 0.42, 0.33, { r: 0.035 }); for (const e of [-1, 1]) for (const f of [-1, 1]) s.limb(SURF.paint, tint(c, 0.8), [lx + e * 0.086, 0.08, 0.2 - f * 0.11], [lx + e * 0.086, 0.36, 0.2 + f * 0.11], [[0, 0.008, 0.008], [1, 0.008, 0.008]], { seg: 5, smooth: 1 }); for (const k of [-0.05, 0, 0.05]) s.limb(SURF.paint, c, [lx + k, 0.43, 0.13], [lx + k, 0.43, 0.27], [[0, 0.011, 0.011, 0, 0], [0.5, 0.011, 0.011, 0, 0.03], [1, 0.011, 0.011]], { seg: 6 }); s.rod(SURF.metal, 0x59616e, lx, 0.45, 0.31, 0.028, 0.05, { seg: 12 }); }));
}

/** Woven mat. */
export function rug(s: Sculpt, x: number, z: number, w: number, d: number, colors: [Paint, Paint, Paint], ry = 0) {
  const old = s.base; s.base = within(old, { x, z, ry }); const n = 13;
  for (let i = 0; i < n; i++) s.box(woven('wool'), colors[i === 0 || i === n - 1 ? 2 : i % 4 === 2 ? 1 : i % 4 === 0 ? 2 : 0], ((i + 0.5) / n - 0.5) * w, 0.055, 0, w / n + 0.002, 0.016, d - (i % 2) * 0.01, { r: 0.005 }); for (let i = 0; i < 26; i++) for (const e of [-1, 1]) s.box(SURF.webbing, 0xb9ad92, ((i + 0.5) / 26 - 0.5) * w, 0.051, e * (d / 2 + 0.03), 0.012, 0.006, 0.07); s.base = old;
}

/** Six-element beam aerial on a short mast. */
export function yagi(s: Sculpt, x: number, y: number, z: number, h: number, ry: number) {
  s.rod(SURF.metal, 0x8a929f, x, y + h / 2, z, 0.028, h, { seg: 8 }); const old = s.base; s.base = within(old, { x, y: y + h - 0.12, z, ry }); s.rod(SURF.alu, 0xaab2be, 0, 0, 0.2, 0.018, 1.7, { axis: 'z', seg: 7 }); for (let i = 0; i < 6; i++) s.rod(SURF.alu, 0xb4bcc8, 0, 0.02, -0.58 + i * 0.3, 0.008, 1.0 - i * 0.07, { axis: 'x', seg: 5 }); s.box(SURF.polymer, 0x1a1c21, 0, 0.03, -0.28, 0.1, 0.05, 0.05, { r: 0.01 }); s.base = old;
  for (const a of [0.6, 2.7, 4.8]) s.limb(SURF.metal, 0x49505c, [x, y + h * 0.62, z], [x + Math.cos(a) * h * 0.4, y, z + Math.sin(a) * h * 0.4], [[0, 0.006, 0.006], [1, 0.006, 0.006]], { seg: 4, smooth: 1 });
}

/** Printed things for the walls, all on one sheet: maps, timetable, poster, calendar, clock, notices. Regions are u0, v0, u1, v1. */
export const PRINTS = { route: [0, 0.625, 0.625, 1], net: [0.625, 0.625, 1, 1], times: [0, 0.3125, 0.5, 0.625], poster: [0.5, 0.3125, 0.6875, 0.625], month: [0.6875, 0.43, 0.84, 0.625], clock: [0.844, 0.469, 1, 0.625], note0: [0.6875, 0.315, 0.765, 0.427], note1: [0.766, 0.315, 0.843, 0.427], note2: [0.844, 0.315, 0.921, 0.427], note3: [0.922, 0.315, 1, 0.427], label: [0, 0.2, 0.25, 0.3125] } as const satisfies Record<string, readonly [number, number, number, number]>;
export function paintPrints(g: CanvasRenderingContext2D, latin: string, jp: string) {
  const r = seeded(515), S = 1024, at = (k: keyof typeof PRINTS, f: (w: number, h: number) => void) => { const [u0, v0, u1, v1] = PRINTS[k]; g.save(); g.beginPath(); g.rect(u0 * S, (1 - v1) * S, (u1 - u0) * S, (v1 - v0) * S); g.clip(); g.translate(u0 * S, (1 - v1) * S); f((u1 - u0) * S, (v1 - v0) * S); g.restore(); };
  const word = (t: string, x: number, y: number, size: number, c: string, font = latin, align: CanvasTextAlign = 'left') => { g.font = `700 ${size}px ${font}`; g.fillStyle = c; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y); }, paper = (w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '90,70,40' : '255,250,235'},${r() * 0.06})`; g.beginPath(); g.arc(r() * w, r() * h, 2 + r() * 26, 0, 7); g.fill(); } };
  at('route', (w, h) => { // Contour map of the climb
    paper(w, h, '#d9d2bb'); g.strokeStyle = 'rgba(120,92,58,.55)'; for (let c = 0; c < 26; c++) { g.lineWidth = c % 5 ? 0.8 : 1.8; g.beginPath(); for (let x = -10; x < w + 10; x += 6) { const y = h * (c / 24) + Math.sin(x * 0.013 + c * 0.35) * 26 + Math.sin(x * 0.031 + c * 0.6) * 11 + Math.sin(x * 0.07 + c) * 3; if (x < 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = 'rgba(96,140,165,.5)'; g.beginPath(); g.ellipse(w * 0.6, h * 0.42, 52, 26, 0.3, 0, 7); g.fill(); g.strokeStyle = '#a8301f'; g.lineWidth = 3.5; g.setLineDash([10, 5]); g.beginPath(); g.moveTo(w * 0.1, h * 0.88); g.bezierCurveTo(w * 0.3, h * 0.6, w * 0.34, h * 0.82, w * 0.45, h * 0.55); g.bezierCurveTo(w * 0.55, h * 0.3, w * 0.7, h * 0.5, w * 0.86, h * 0.2); g.stroke(); g.setLineDash([]);
    for (const [x, y, t] of [[0.1, 0.88, '風峰口'], [0.45, 0.55, '発電小屋'], [0.6, 0.42, '氷湖'], [0.86, 0.2, '中継所']] as const) { g.fillStyle = '#a8301f'; g.beginPath(); g.arc(w * x, h * y, 7, 0, 7); g.fill(); word(t, w * x + 12, h * y - 15, 21, '#2c2a26', jp); } g.strokeStyle = '#5a5344'; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, h - 16); word('KAZAMINE  1 : 5 000', 26, 32, 22, '#2c2a26');
  });
  at('net', (w, h) => { paper(w, h, '#1c2b33'); g.strokeStyle = 'rgba(170,205,215,.16)'; g.lineWidth = 1; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo((i * w) / 15, 0); g.lineTo((i * w) / 15, h); g.moveTo(0, (i * h) / 15); g.lineTo(w, (i * h) / 15); g.stroke(); } const p = Array.from({ length: 11 }, () => [40 + r() * (w - 80), 70 + r() * (h - 110)]); g.strokeStyle = '#8fb8c4'; g.lineWidth = 2; for (let i = 1; i < 11; i++) { g.beginPath(); g.moveTo(p[i][0], p[i][1]); g.lineTo(p[Math.floor(r() * i)][0], p[Math.floor(r() * i)][1]); g.stroke(); } p.forEach(([x, y], i) => { g.fillStyle = i ? '#cfe3e8' : '#ffb84a'; g.beginPath(); g.arc(x, y, i ? 7 : 12, 0, 7); g.fill(); word(`${88 + i * 1.4}`.slice(0, 5), x + 13, y - 11, 14, '#b9d2d8'); }); word('中継網  RELAYS', 20, 30, 26, '#e4eef0', jp); });
  at('times', (w, h) => { paper(w, h, '#e6e0cd'); g.fillStyle = '#24453e'; g.fillRect(0, 0, w, 50); word('時刻表  TIMETABLE', 20, 27, 28, '#f1ead6', jp); for (let i = 0; i < 7; i++) { const y = 78 + i * 34; g.fillStyle = i % 2 ? 'rgba(36,69,62,.10)' : 'rgba(0,0,0,0)'; g.fillRect(10, y - 16, w - 20, 33); word(`${String(5 + i * 2 + (i > 3 ? 1 : 0)).padStart(2, '0')}:${['12', '48', '05', '31', '20', '57', '40'][i]}`, 28, y, 24, '#2b2a26'); word(['北港', '白根', '夜行', '北港', '鷹沢', '白根', '夜行'][i], 160, y, 23, '#2b2a26', jp); word(['LOCAL', 'LOCAL', 'NIGHTLINE', 'LOCAL', 'EXPRESS', 'LOCAL', 'NIGHTLINE'][i], 260, y, 21, i % 4 === 2 ? '#a8301f' : '#4a473e'); word(i === 5 ? '運休' : `${1 + (i % 2)}`, w - 50, y, 22, i === 5 ? '#a8301f' : '#2b2a26', jp); } });
  at('poster', (w, h) => { const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#173a56'); f.addColorStop(0.6, '#d88a5a'); f.addColorStop(1, '#efd3a0'); g.fillStyle = f; g.fillRect(0, 0, w, h); g.fillStyle = '#f3e6c4'; g.beginPath(); g.arc(w * 0.68, h * 0.3, 22, 0, 7); g.fill(); for (const [y, c] of [[0.44, '#5a6f86'], [0.58, '#35506a'], [0.72, '#1f3448']] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 8; i++) g.lineTo((i / 8) * w, h * y + (i % 2 ? -34 : 16) * (0.6 + r() * 0.7)); g.lineTo(w, h); g.fill(); } word('風峰', w / 2, h * 0.86, 50, '#f3e6c4', jp, 'center'); word('KAZAMINE', w / 2, h * 0.955, 19, '#f3e6c4', latin, 'center'); });
  at('month', (w, h) => { paper(w, h, '#ece6d6'); g.fillStyle = '#8f2f28'; g.fillRect(0, 0, w, 36); word('12月', w / 2, 19, 24, '#f4eddc', jp, 'center'); for (let i = 0; i < 31; i++) { const x = 16 + ((i + 2) % 7) * 21, y = 56 + Math.floor((i + 2) / 7) * 27; word(`${i + 1}`, x, y, 14, (i + 2) % 7 === 0 ? '#a8301f' : '#3a372f', latin, 'center'); if (i < 24) { g.strokeStyle = 'rgba(60,70,110,.6)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - 7, y + 7); g.lineTo(x + 7, y - 7); g.stroke(); } } });
  at('clock', (w, h) => { g.fillStyle = '#ece8dc'; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); for (let i = 0; i < 60; i++) { g.save(); g.rotate((i / 60) * 6.2832); g.fillStyle = '#23262b'; g.fillRect(i % 5 ? -0.8 : -2.5, -h * 0.45, i % 5 ? 1.6 : 5, i % 5 ? 6 : 15); g.restore(); } for (const [a, l, k] of [[1.05, 0.25, 7], [3.35, 0.37, 5]] as const) { g.save(); g.rotate(a); g.fillStyle = '#15171b'; g.fillRect(-k / 2, -h * l, k, h * (l + 0.06)); g.restore(); } g.fillStyle = '#a8301f'; g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill(); });
  (['note0', 'note1', 'note2', 'note3'] as const).forEach((k, i) => at(k, (w, h) => { paper(w, h, ['#ece7d8', '#e8dfae', '#d5dfe4', '#ecdcd0'][i]); if (i === 0) word('暖房 21時まで', w / 2, 18, 11, '#2b2a26', jp, 'center'); if (i === 3) { g.fillStyle = '#b8352a'; g.fillRect(0, 0, w, 26); word('猫に餌を', w / 2, 14, 13, '#fff', jp, 'center'); } for (let y = i === 0 || i === 3 ? 38 : 16; y < h - 10; y += 9) { g.fillStyle = 'rgba(50,55,75,.62)'; for (let x = 9; x < w - 14; ) { const l = 5 + r() * 16; g.fillRect(x, y, Math.min(l, w - 9 - x), 2.4); x += l + 4; } if (r() < 0.15) y += 9; } }));
  at('label', (w, h) => { paper(w, h, '#e2c24a'); g.fillStyle = '#1a1712'; g.beginPath(); g.moveTo(58, 16); g.lineTo(100, 90); g.lineTo(16, 90); g.fill(); word('!', 58, 66, 50, '#e2c24a', latin, 'center'); word('高電圧', 116, 44, 40, '#1a1712', jp); word('HIGH VOLTAGE', 116, 84, 18, '#1a1712'); });
}
/** Frost grown from the edges of a pane. White, with how thick it is in the alpha. */
export function paintFrost(g: CanvasRenderingContext2D, S: number) {
  const r = seeded(88), img = g.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const e = Math.min(x, y * 1.3, S - x, (S - y) * 0.8) / S, n = Math.sin(x * 0.11 + Math.sin(y * 0.07) * 3) * Math.sin(y * 0.13 + Math.sin(x * 0.05) * 2.6), k = smooth(0.2 + n * 0.07, 0.0, e), o = (y * S + x) * 4; img.data[o] = 214; img.data[o + 1] = 228; img.data[o + 2] = 245; img.data[o + 3] = 18 + k * k * 185; } g.putImageData(img, 0, 0);
  g.lineCap = 'round'; const fern = (x: number, y: number, a: number, l: number, d: number) => { g.strokeStyle = `rgba(232,242,255,${0.3 + d * 0.12})`; g.lineWidth = 0.5 + d * 0.5; g.beginPath(); g.moveTo(x, y); const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l; g.lineTo(ex, ey); g.stroke(); if (d) for (let i = 1; i < 6; i++) for (const f of [-1, 1]) fern(x + ((ex - x) * i) / 6, y + ((ey - y) * i) / 6, a + f * 0.95, l * 0.42 * (1 - i / 8), d - 1); };
  for (let i = 0; i < 34; i++) { const side = Math.floor(r() * 4), t = r() * S; fern(side === 0 ? 0 : side === 1 ? S : t, side === 2 ? 0 : side === 3 ? S : t, (side === 0 ? 0 : side === 1 ? Math.PI : side === 2 ? 1.57 : -1.57) + (r() - 0.5) * 1.3, S * (0.07 + r() * 0.13), 2); }
}
