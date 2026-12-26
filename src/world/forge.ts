import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { seeded } from './random';
import { SURF, Sculpt, grid, outward, place, type Place, type Surf, type V3 } from './sculpt';
import { JP, LATIN, canvas } from './textures';

/** Tools for big steel things: welded hulls, bent sheet, lattices, chains, painted words. Used by army.ts and powerStation.ts. */
export type Paint = THREE.ColorRepresentation;
export type Solid = [x: number, y: number, z: number, w: number, h: number, d: number];
export const WHITE = 0xdde6f5;
export const shade = (c: Paint, k: number) => new THREE.Color(c).multiplyScalar(k);
/** Old paint with a given amount of rust, 0 to 1. */
export const old = (rust: number): Surf => [SURF.wreck[0], rust, 0, SURF.wreck[3]];

/** Draws in its own space, on top of whatever space is set already. */
export function inside(s: Sculpt, at: Place | THREE.Matrix4, f: () => void) { const was = s.base, m = at instanceof THREE.Matrix4 ? at : place(at); s.base = was ? was.clone().multiply(m) : m.clone(); f(); s.base = was; }
/** One object standing on the ground. Shades its corners when it is finished. */
export function stand(s: Sculpt, x: number, z: number, ry: number, f: () => void, y = 0) { inside(s, { x, y, z, ry }, f); s.bake({ ground: y < 0.01 }); }

/** The boxes of a part, turned by whole quarters and moved to where it stands. */
export function solidsAt(list: readonly Solid[], x: number, z: number, ry: number): Solid[] {
  const q = ((Math.round(ry / (Math.PI / 2)) % 4) + 4) % 4, c = [1, 0, -1, 0][q], k = [0, 1, 0, -1][q];
  return list.map(([bx, by, bz, w, h, d]) => [x + bx * c + bz * k, by, z - bx * k + bz * c, q % 2 ? d : w, h, q % 2 ? w : d]);
}
/** A point of a part, moved to where the part stands. */
export const spot = (p: V3, x: number, z: number, ry: number) => new THREE.Vector3(...p).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry).add(new THREE.Vector3(x, 0, z));

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
/** Round bar between two points. */
export function bar(s: Sculpt, surf: Surf, c: Paint, a: V3, b: V3, r: number, r2 = r, seg = 7) {
  const from = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(from), len = dir.length();
  s.add(new THREE.CylinderGeometry(r2, r, len, seg), surf, c, new THREE.Matrix4().compose(from.addScaledVector(dir, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()), ONE));
}
/** Rolled steel between two points: `L` angle iron, `I` beam, or a flat strip. `face` is where its back looks. */
export function iron(s: Sculpt, surf: Surf, c: Paint, a: V3, b: V3, w: number, kind: 'L' | 'I' | 'flat' = 'L', face: V3 = [0, 0, 1]) {
  const from = new THREE.Vector3(...a), y = new THREE.Vector3(...b).sub(from), len = y.length(); y.normalize();
  const x = new THREE.Vector3().crossVectors(y, C.set(...face)); if (x.lengthSq() < 1e-4) x.crossVectors(y, C.set(1, 0, 0)); x.normalize(); const z = new THREE.Vector3().crossVectors(x, y), m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(from.addScaledVector(y, len / 2)), t = Math.max(0.008, w * 0.13);
  inside(s, m, () => {
    const put = (px: number, pz: number, sx: number, sz: number) => s.add(new THREE.BoxGeometry(sx, len, sz), surf, c, { x: px, z: pz });
    if (kind === 'flat') put(0, 0, w, t); else if (kind === 'L') { put(0, 0, w, t); put(-w / 2 + t / 2, w / 2, t, w); } else { put(0, -w / 2, w * 0.8, t * 1.3); put(0, w / 2, w * 0.8, t * 1.3); put(0, 0, t, w); }
  });
}

/** A solid with flat sides through these corners, with rounded edges. Every welded or cast lump of steel starts here. */
export function block(pts: V3[], r = 0.015): THREE.BufferGeometry {
  const v = pts.map((p) => new THREE.Vector3(...p)), sides = (g: THREE.BufferGeometry) => { const p = g.attributes.position, out: { n: THREE.Vector3; at: THREE.Vector3[] }[] = []; for (let i = 0; i < p.count; i += 3) { const a = new THREE.Vector3().fromBufferAttribute(p, i), b = new THREE.Vector3().fromBufferAttribute(p, i + 1), c = new THREE.Vector3().fromBufferAttribute(p, i + 2), n = b.clone().sub(a).cross(c.clone().sub(a)); if (n.lengthSq() < 1e-12) continue; n.normalize(); const f = out.find((q) => q.n.dot(n) > 0.9995); if (f) f.at.push(a, b, c); else out.push({ n, at: [a, b, c] }); } return out; };
  const faces = sides(new ConvexGeometry(v)), normals: [THREE.Vector3, THREE.Vector3][] = [], moved: THREE.Vector3[] = [];
  for (const p of v) {
    const mine = faces.filter((f) => f.at.some((q) => q.distanceToSquared(p) < 1e-8)).map((f) => f.n); if (!mine.length) continue;
    const mid = mine.reduce((a, n) => a.add(n), new THREE.Vector3()).normalize(), least = Math.max(0.35, Math.min(...mine.map((n) => n.dot(mid)))), core = p.clone().addScaledVector(mid, -r / least);
    for (const n of mine) { const q = core.clone().addScaledVector(n, r); moved.push(q); normals.push([q, n]); }
  }
  const g = new ConvexGeometry(moved), p = g.attributes.position, nor = g.attributes.normal; g.deleteAttribute('uv');
  for (let i = 0; i < p.count; i += 3) {
    A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 2).sub(A); const flat = B.cross(C).normalize().clone();
    for (let j = i; j < i + 3; j++) { A.fromBufferAttribute(p, j); let best = flat, near = 0.3; for (const [q, n] of normals) if (q.distanceToSquared(A) < 1e-9 && n.dot(flat) > near) { near = n.dot(flat); best = n; } nor.setXYZ(j, best.x, best.y, best.z); }
  }
  return g;
}
/** Flat plate through three or four corners, `t` thick, the corners on its middle. */
export function panel(q: V3[], t: number, r = Math.min(0.012, t * 0.4)): THREE.BufferGeometry {
  const n = new THREE.Vector3(...q[1]).sub(A.set(...q[0])).cross(new THREE.Vector3(...q[2]).sub(A)).normalize().multiplyScalar(t / 2);
  return block(q.flatMap(([x, y, z]): V3[] => [[x + n.x, y + n.y, z + n.z], [x - n.x, y - n.y, z - n.z]]), r);
}
/** Bent sheet with two sides: `f` gives the place for u, v from 0 to 1. `skip` leaves cells out, for tears and holes. */
export function sheet(f: (u: number, v: number) => V3, nu: number, nv: number, t: number, skip?: (i: number, j: number) => boolean): THREE.BufferGeometry {
  const P: THREE.Vector3[][] = [], N: THREE.Vector3[][] = [], pos: number[] = [];
  for (let i = 0; i <= nu; i++) P.push(Array.from({ length: nv + 1 }, (_, j) => new THREE.Vector3(...f(i / nu, j / nv))));
  for (let i = 0; i <= nu; i++) N.push(Array.from({ length: nv + 1 }, (_, j) => A.subVectors(P[Math.min(nu, i + 1)][j], P[Math.max(0, i - 1)][j]).cross(B.subVectors(P[i][Math.min(nv, j + 1)], P[i][Math.max(0, j - 1)])).normalize().clone()));
  const at = (i: number, j: number, e: number) => C.copy(P[i][j]).addScaledVector(N[i][j], (e * t) / 2).toArray(), tri = (...v: number[][]) => { for (const q of v) pos.push(...q); }, gone = (i: number, j: number) => i < 0 || j < 0 || i >= nu || j >= nv || !!skip?.(i, j);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    if (gone(i, j)) continue;
    for (const e of [1, -1]) { const a = at(i, j, e), b = at(i + 1, j, e), c = at(i + 1, j + 1, e), d = at(i, j + 1, e); if (e > 0) tri(a, b, c, a, c, d); else tri(a, c, b, a, d, c); }
    const rim = (i0: number, j0: number, i1: number, j1: number) => { const a = at(i0, j0, 1), b = at(i1, j1, 1), c = at(i1, j1, -1), d = at(i0, j0, -1); tri(a, c, b, a, d, c); };
    if (gone(i, j - 1)) rim(i, j, i + 1, j); if (gone(i + 1, j)) rim(i + 1, j, i + 1, j + 1); if (gone(i, j + 1)) rim(i + 1, j + 1, i, j + 1); if (gone(i - 1, j)) rim(i, j + 1, i, j);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}
/** Turned on a lathe round y: [radius, height] from bottom to top. */
export const spun = (pts: [number, number][], seg = 20) => { const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg); g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g; };
/** Points an axis of a part along y somewhere else: `spun` and `block` shapes laid along x or z. */
export const ALONG = { x: { rz: -Math.PI / 2 }, z: { rx: Math.PI / 2 }, back: { rx: -Math.PI / 2 } } as const;
export const turnTo = (x: number, y: number, z: number, axis: 'x' | 'z' | '-x' | '-z') => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromUnitVectors(UP, C.set(axis === 'x' ? 1 : axis === '-x' ? -1 : 0, 0, axis === 'z' ? 1 : axis === '-z' ? -1 : 0)), ONE);

/** Snow lying on four corners, in order round the edge: thick in the middle, an uneven rim, a lip that hangs over. */
export function blanket(s: Sculpt, q: [V3, V3, V3, V3], h: number, seed: number, o: { n?: number; ragged?: number } = {}) {
  const r = seeded(seed * 31 + 7), k = [r() * 9, r() * 9, r() * 9], n = o.n ?? 12, rag = o.ragged ?? 0.2, rows: V3[][] = [], wave = (a: number, b: number) => 0.5 + 0.3 * Math.sin(a * 5.1 + b * 2.3 + k[0]) + 0.2 * Math.sin(a * 11.7 - b * 7.1 + k[1]);
  for (let i = 0; i <= n; i++) { const row: V3[] = []; for (let j = 0; j <= n; j++) {
    // Seen as a square drawn into a rounder one, whose edge wanders in and out
    let a = (i / n) * 2 - 1, b = (j / n) * 2 - 1; const m = Math.max(Math.abs(a), Math.abs(b)), l = Math.hypot(a, b) || 1, turn = Math.atan2(b, a), pull = (1 - 0.32 * (1 - m / l) * m) * (1 - rag * wave(Math.cos(turn), Math.sin(turn)) * m); a *= pull; b *= pull;
    const u = 0.5 + a / 2, v = 0.5 + b / 2, p = [0, 1, 2].map((c) => (q[0][c] * (1 - u) + q[1][c] * u) * (1 - v) + (q[3][c] * (1 - u) + q[2][c] * u) * v) as V3;
    p[1] += m > 0.999 ? -0.014 : h * (1 - m ** 5) ** 0.7 * (0.62 + 0.55 * wave(u * 0.8, v * 0.8)); row.push(p);
  } rows.push(row); }
  s.add(outward(grid(rows), [(q[0][0] + q[2][0]) / 2, Math.min(...q.map((p) => p[1])) - 3, (q[0][2] + q[2][2]) / 2]), SURF.snow, WHITE, {}, 80);
}
/** Snow along the top of a bar or barrel. */
export function snowLine(s: Sculpt, a: V3, b: V3, r: number, h: number, seed: number) {
  const n = 9, k = seeded(seed + 5)() * 9, rows: V3[][] = [], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l;
  for (let i = 0; i <= n; i++) { const t = i / n, w = r * Math.min(1, Math.min(i, n - i) * 0.6 + 0.1) * (0.8 + 0.2 * Math.sin(i * 2 + k)); rows.push([-1, -0.72, 0, 0.72, 1].map((u): V3 => [a[0] + dx * t + sx * u * w, a[1] + (b[1] - a[1]) * t + (1 - u * u) * h * (w / r) + Math.sqrt(1 - (u * 0.9) ** 2) * r - 0.004, a[2] + dz * t + sz * u * w])); }
  s.add(outward(grid(rows), [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 2, (a[2] + b[2]) / 2]), SURF.snow, WHITE, {}, 80);
}
/** Snow blown against the foot of something: a long low swell that runs out into the ground. */
export function bank(s: Sculpt, x: number, z: number, rx: number, rz: number, h: number, ry = 0) {
  const n = 22, k = wobble(Math.round(x * 13 + z * 7 + rx * 31)), rows: V3[][] = []; for (let i = 0; i <= 7; i++) { const q = i / 7; rows.push(Array.from({ length: n }, (_, j): V3 => { const a = (j / n) * 6.283, w = 1 + 0.16 * k(Math.cos(a), Math.sin(a)); return [Math.cos(a) * rx * 1.25 * q * w, h * (1 - q * q) ** 2 * (1 + 0.14 * k(q * 2 + a, a)) - 0.02 - q * 0.02, Math.sin(a) * rz * 1.25 * q * w]; })); }
  s.add(outward(grid(rows, { ring: true }), [0, -9, 0]), SURF.snow, WHITE, { x, z, ry }, 80);
}

/** A closed belt round a row of wheels [z, y, radius], front wheel first and then along the bottom: places and angles every `pitch` metres or a little more. */
export function belt(wheels: [number, number, number][], pitch: number): { z: number; y: number; a: number }[] {
  const pts: [number, number][] = [], n = wheels.length, tan = (i: number) => { const [ax, ay, ar] = wheels[i], [bx, by, br] = wheels[(i + 1) % n], d = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax), k = Math.acos((ar - br) / d); return a - k; };
  for (let i = 0; i < n; i++) { const [x, y, r] = wheels[i]; let from = tan((i + n - 1) % n), to = tan(i); while (to < from - 0.6) to += Math.PI * 2; to = Math.max(to, from); const m = Math.max(1, Math.ceil((to - from) / 0.2)); for (let j = 0; j <= m; j++) { const a = from + ((to - from) * j) / m; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } }
  pts.push(pts[0]); let total = 0; for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const count = Math.floor(total / pitch), step = total / count, out: { z: number; y: number; a: number }[] = []; let want = 0, run = 0;
  for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay); while (want <= run + l && out.length < count) { const t = l ? (want - run) / l : 0; out.push({ z: ax + (bx - ax) * t, y: ay + (by - ay) * t, a: Math.atan2(by - ay, bx - ax) }); want += step; } run += l; }
  return out;
}

/** A curve through points as a hose, rope or cable. */
export function rope(s: Sculpt, surf: Surf, c: Paint, pts: V3[], r: number, step = 0.12, seg = 6) { const k = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), g = new THREE.TubeGeometry(k, Math.max(4, Math.round(k.getLength() / step)), r, seg); s.add(g, surf, c); }
/** Hangs between two points; `sag` metres down in the middle. */
export function hang(s: Sculpt, surf: Surf, c: Paint, a: V3, b: V3, sag: number, r: number, n = 12, seg = 5) { rope(s, surf, c, Array.from({ length: n + 1 }, (_, i): V3 => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; }), r, 99, seg); }
export function bolts(s: Sculpt, list: V3[], axis: 'x' | 'y' | 'z', r = 0.014, c: Paint = 0x4a4038, surf: Surf = SURF.metal) { for (const [x, y, z] of list) s.rod(surf, c, x, y, z, r, r * 1.1, { axis, seg: 6 }); }

// ---- Painted words -----------------------------------------------------------------------------------------------
type Glyphs = { pos: number[]; w: number };
const words = new Map<string, Glyphs>();
/** Outlines of a word as triangles, one unit high, its middle at 0. Letters are traced from the page's own fonts, so they need no picture. */
function trace(text: string, font: string, weight: number): Glyphs {
  const key = `${text}|${font}|${weight}`, had = words.get(key); if (had) return had; const none = { pos: [], w: 0 }; if (typeof document === 'undefined') return none;
  const H = 104, size = 80, probe = canvas(8, 8)[1]; probe.font = `${weight} ${size}px ${font}`; const W = Math.ceil(probe.measureText(text).width) + 12, [, g] = canvas(W, H); g.font = `${weight} ${size}px ${font}`; g.textBaseline = 'middle'; g.fillText(text, 6, H / 2 + 3);
  const d = g.getImageData(0, 0, W, H).data, v = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[(y * W + x) * 4 + 3] / 255), next = new Map<string, [number, number]>(), start = new Map<string, [number, number]>(), id = (p: [number, number]) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
  for (let y = -1; y < H; y++) for (let x = -1; x < W; x++) { // Marching squares, ink on the left of every line
    const a = v(x, y), b = v(x + 1, y), c = v(x + 1, y + 1), e = v(x, y + 1), k = (a > 0.5 ? 8 : 0) | (b > 0.5 ? 4 : 0) | (c > 0.5 ? 2 : 0) | (e > 0.5 ? 1 : 0); if (!k || k === 15) continue;
    const m = (p: number, q: number) => (0.5 - p) / (q - p), T = (): [number, number] => [x + m(a, b), y], R = (): [number, number] => [x + 1, y + m(b, c)], D = (): [number, number] => [x + m(e, c), y + 1], L = (): [number, number] => [x, y + m(a, e)];
    const go = (p: [number, number], q: [number, number]) => { next.set(id(p), q); start.set(id(p), p); };
    ({ 1: () => go(L(), D()), 2: () => go(D(), R()), 3: () => go(L(), R()), 4: () => go(R(), T()), 5: () => { go(L(), T()); go(R(), D()); }, 6: () => go(D(), T()), 7: () => go(L(), T()), 8: () => go(T(), L()), 9: () => go(T(), D()), 10: () => { go(T(), R()); go(D(), L()); }, 11: () => go(T(), R()), 12: () => go(R(), L()), 13: () => go(R(), D()), 14: () => go(D(), L()) } as Record<number, () => void>)[k]();
  }
  const loops: THREE.Vector2[][] = [];
  while (start.size) { const [k0, p0] = start.entries().next().value!, line: [number, number][] = []; let k = k0, p = p0; while (start.has(k)) { line.push(p); start.delete(k); p = next.get(k)!; k = id(p); } if (line.length > 5) loops.push(thinned(line).map(([x, y]) => new THREE.Vector2((x - W / 2) / size, (H / 2 - y) / size))); }
  const area = loops.map((l) => THREE.ShapeUtils.area(l)), most = area.reduce((m, a) => (Math.abs(a) > Math.abs(m) ? a : m), 0), pos: number[] = [], inPoly = (p: THREE.Vector2, l: THREE.Vector2[]) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i].y > p.y !== l[j].y > p.y && p.x < ((l[j].x - l[i].x) * (p.y - l[i].y)) / (l[j].y - l[i].y) + l[i].x) c = !c; return c; };
  loops.forEach((l, i) => { if (area[i] * most <= 0) return; const holes = loops.filter((h, j) => area[j] * most < 0 && inPoly(h[0], l)), all = [l, ...holes].flat(); for (const t of THREE.ShapeUtils.triangulateShape(l, holes)) { const [a, b, c] = t.map((q) => all[q]), flip = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0; for (const q of flip ? [a, c, b] : [a, b, c]) pos.push(q.x, q.y, 0); } });
  const out = { pos, w: (W - 12) / size }; words.set(key, out); return out;
}
/** Drops points that lie nearly on a line. */
function thinned(line: [number, number][]): [number, number][] {
  const keep = new Set([0, line.length >> 1]), cut = (a: number, b: number) => { const [ax, ay] = line[a], [bx, by] = line[b % line.length], l = Math.hypot(bx - ax, by - ay) || 1; let far = 0, at = -1; for (let i = a + 1; i < b; i++) { const d = Math.abs((line[i][0] - ax) * (by - ay) - (line[i][1] - ay) * (bx - ax)) / l; if (d > far) { far = d; at = i; } } if (far > 0.55) { keep.add(at); cut(a, at); cut(at, b); } };
  cut(0, line.length >> 1); cut(line.length >> 1, line.length); return [...keep].sort((a, b) => a - b).map((i) => line[i]);
}
/** Paints words on a surface: middle at `at`, facing +z before it is turned, `h` metres high. Returns how wide they are. */
export function lettering(s: Sculpt, text: string, h: number, color: Paint, at: Place, o: { jp?: boolean; weight?: number; max?: number; surf?: Surf } = {}): number {
  const t = trace(text, o.jp ? JP : LATIN, o.weight ?? 700), k = Math.min(h, o.max && t.w ? o.max / t.w : h); if (!t.pos.length) return 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.pos.map((v) => v * k), 3));
  // Counted as a lamp by the lighter build for phones, or its small shapes would be joined up into blots. Its own light is half of a dark colour.
  inside(s, at, () => s.add(g, o.surf ?? [0.7, 0, 0.51, 0.4], color)); return t.w * k;
}
/** Enamelled plate: yellow with a warning, or white and blue from Orison. Faces +z before it is turned. */
export function warning(s: Sculpt, at: Place, w: number, jp: string, latin: string, o: { bolt?: boolean; kind?: 'danger' | 'orison' } = {}) {
  const h = w * 0.62, blue = o.kind === 'orison', ink = blue ? 0x123a8a : 0x14130f;
  inside(s, at, () => {
    s.box(SURF.paint, blue ? 0xc9d2de : 0xb98a10, 0, 0, 0, w, h, 0.012, { r: 0.004 }); s.box(SURF.satin, ink, 0, h * 0.5 - h * 0.05, 0.0065, w * 0.95, h * 0.035, 0.002); s.box(SURF.satin, ink, 0, -h * 0.5 + h * 0.05, 0.0065, w * 0.95, h * 0.035, 0.002);
    if (!blue) { const q = h * 0.3; s.add(new THREE.CircleGeometry(q, 3, Math.PI / 2), SURF.satin, ink, { x: -w * 0.33, y: -h * 0.02, z: 0.0085 }); const z: [number, number][] = [[0.1, 0.62], [-0.24, -0.1], [-0.02, -0.06], [-0.14, -0.55], [0.24, 0.12], [0.02, 0.08]]; s.add(new THREE.ShapeGeometry(new THREE.Shape(z.map(([a, b]) => new THREE.Vector2(a * q * 0.8, b * q * 0.8)))), SURF.paint, 0xb98a10, { x: -w * 0.33, y: -h * 0.05, z: 0.0105 }); }
    const cx = blue ? 0 : w * 0.14, max = blue ? w * 0.86 : w * 0.6; lettering(s, jp, h * 0.34, ink, { x: cx, y: h * 0.12, z: 0.0085 }, { jp: true, weight: 800, max }); lettering(s, latin, h * 0.17, ink, { x: cx, y: -h * 0.24, z: 0.0085 }, { weight: 700, max });
    if (o.bolt !== false) bolts(s, ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([a, b]): V3 => [a * w * 0.465, b * h * 0.4, 0.008]), 'z', w * 0.014, 0x7a7f88);
  });
}
/** Unevenly spread, always the same for one seed. */
export const wobble = (seed: number) => { const r = seeded(seed), a = [r() * 9, r() * 9, r() * 9]; return (x: number, y = 0, z = 0) => Math.sin(x * 2.1 + a[0] + y) * Math.sin(y * 2.7 + a[1] + z * 1.3) * 0.6 + Math.sin(x * 5.3 + z * 4.1 + a[2]) * 0.4; };

// ---- Added for the power station -----------------------------------------------------------------------------------
/** Puts a finished shape (with colours and surfaces) in as it is, in the space that is set now. */
export function splice(s: Sculpt, g: THREE.BufferGeometry) { if (s.base) g.applyMatrix4(s.base); (s as unknown as { parts: THREE.BufferGeometry[] }).parts.push(g); }
/** Moves every point of what `f` draws, for steel that was bent after it was made. Long pieces need points along their length. */
export function bent(s: Sculpt, f: (q: Sculpt) => void, move: (p: THREE.Vector3) => void) {
  const q = new Sculpt(); f(q); const g = q.merge(), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), e = 0.004;
  for (let i = 0; i < p.count; i++) { // The normal follows two small steps along the surface
    v.fromBufferAttribute(p, i); A.fromBufferAttribute(n, i); a.set(A.y, A.z, A.x).cross(A).normalize(); b.crossVectors(A, a);
    const at = v.clone(); move(at); a.multiplyScalar(e).add(v); move(a); a.sub(at); b.multiplyScalar(e).add(v); move(b); b.sub(at); t.crossVectors(a, b).normalize(); p.setXYZ(i, at.x, at.y, at.z); n.setXYZ(i, t.x, t.y, t.z);
  }
  splice(s, g);
}
/** Lays a shape made along y from `a` towards `b`. */
export const along = (a: V3, b: V3) => new THREE.Matrix4().compose(new THREE.Vector3(...a), new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...b).sub(A.set(...a)).normalize()), ONE);
/** Snow on a level rectangle, its middle at `x`, `z`. */
export const cap = (s: Sculpt, x: number, y: number, z: number, w: number, d: number, h: number, seed: number, n = 9, ragged = 0.16) => blanket(s, [[x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2]], h, seed, { n, ragged });
/** What is left of a wall `w` by `h` round its openings [x0, x1, y0, y1], as rectangles in the same form. x runs from -w/2 to w/2. */
export function around(w: number, h: number, gaps: [number, number, number, number][]): [number, number, number, number][] {
  const xs = [...new Set([-w / 2, w / 2, ...gaps.flatMap((g) => [g[0], g[1]])])].sort((a, b) => a - b), out: [number, number, number, number][] = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const [a, b] = [xs[i], xs[i + 1]]; if (b - a < 1e-6) continue; let y = 0;
    for (const g of gaps.filter((q) => q[0] < b - 1e-6 && q[1] > a + 1e-6).sort((p, q) => p[2] - q[2])) { if (g[2] > y) out.push([a, b, y, g[2]]); y = Math.max(y, g[3]); }
    if (y < h) out.push([a, b, y, h]);
  }
  return out;
}
