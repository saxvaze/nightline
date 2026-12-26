import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Materials } from './materials';
import { lerp, smooth } from './random';
import { SURF, bevelBox, type Surf, type V3 } from './sculpt';

/**
 * The workshop for vehicles. A body is a function that gives a point for every place on it, so highlights run along
 * it without a break; windows, lamps and intakes are real holes in that surface; panel gaps are laid on it exactly.
 * Only one side is modelled. The other is its mirror image, which halves the work of building and shading.
 */

export type Pt = [number, number];
/** Colours that change from car to car. Everything else keeps the colour it was built with. */
export const enum Role { Fixed, Paint, Hood, Roof, Low, Door, Rim, Head, Pipe, Tail, Amber, Stripe, Tube, Dash, Brake }
/** Parts only some cars have. */
export const enum Only { All, Stripe, Taxi, Tube, Wheels, Hover, Load }
export interface Coat { s: Surf; c: THREE.ColorRepresentation; role?: Role }
export const coat = (s: Surf, c: THREE.ColorRepresentation = 0xffffff, role: Role = Role.Fixed): Coat => ({ s, c, role });

const col = new THREE.Color(), vec = new THREE.Vector3(), nm = new THREE.Matrix3();
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const mix = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Smooth curve through points that never overshoots them. */
export function curve(points: Pt[]) {
  const p = [...points].sort((a, b) => a[0] - b[0]), n = p.length;
  if (n === 1) return () => p[0][1];
  const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  const m = p.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x: number) => {
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, a = 1 - t;
    return a * a * (1 + 2 * t) * p[i][1] + t * a * a * h * m[i] + t * t * (3 - 2 * t) * p[i + 1][1] - t * t * a * h * m[i + 1];
  };
}

/** Points, colours and surfaces of a model, with shared corners. */
export class Model {
  pos: number[] = []; nor: number[] = []; col: number[] = []; surf: number[] = []; role: number[] = []; only: number[] = []; idx: number[] = [];
  /** Given to everything added from now on. */
  part: Only = Only.All;

  vert(p: V3, n: V3, c: Coat, k = 1): number {
    const i = this.role.length; col.set(c.c).multiplyScalar(k);
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.col.push(col.r, col.g, col.b); this.surf.push(c.s[0], c.s[1], c.s[2], c.s[3]); this.role.push(c.role ?? Role.Fixed); this.only.push(this.part);
    return i;
  }

  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }

  /** Another model, moved into place. */
  stamp(m: Model, at: THREE.Matrix4) {
    const base = this.role.length; nm.getNormalMatrix(at);
    for (let i = 0; i < m.pos.length; i += 3) { vec.fromArray(m.pos, i).applyMatrix4(at); this.pos.push(vec.x, vec.y, vec.z); vec.fromArray(m.nor, i).applyMatrix3(nm).normalize(); this.nor.push(vec.x, vec.y, vec.z); this.only.push(this.part); }
    for (const v of m.col) this.col.push(v); for (const v of m.surf) this.surf.push(v); for (const v of m.role) this.role.push(v); for (const i of m.idx) this.idx.push(base + i);
    return this;
  }

  /** Any finished shape. Without normals of its own it gets some, sharp where it bends more than `crease` degrees. */
  add(g: THREE.BufferGeometry, c: Coat, at: THREE.Matrix4 | null = null, crease = 38): this {
    if (!g.attributes.normal) g = toCreasedNormals(g, (crease * Math.PI) / 180);
    const p = g.attributes.position, q = g.attributes.normal, base = this.role.length; if (at) nm.getNormalMatrix(at);
    for (let i = 0; i < p.count; i++) {
      vec.fromBufferAttribute(p, i); if (at) vec.applyMatrix4(at); const a: V3 = [vec.x, vec.y, vec.z];
      vec.fromBufferAttribute(q, i); if (at) vec.applyMatrix3(nm).normalize(); this.vert(a, [vec.x, vec.y, vec.z], c);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    return this;
  }

  box(c: Coat, x: number, y: number, z: number, w: number, h: number, d: number, o: { r?: number; rx?: number; ry?: number; rz?: number; at?: THREE.Matrix4 } = {}) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')).setPosition(x, y, z);
    return this.add(bevelBox(w, h, d, o.r ?? Math.min(0.02, Math.min(w, h, d) * 0.2)), c, o.at ? m.premultiply(o.at) : m);
  }

  /** A turned shape: points are [radius, distance along the axis], starting at the outer end. */
  spin(c: Coat, pts: Pt[], seg: number, at: THREE.Matrix4, crease = 34, arc?: [number, number]) {
    const rows: V3[][] = pts.map(([r, h]) => Array.from({ length: seg + (arc ? 1 : 0) }, (_, i) => { const a = arc ? lerp(arc[0], arc[1], i / seg) : (i / seg) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, h] as V3; }));
    return this.loft(rows, c, { ring: !arc, crease, at, out: (p) => p, turned: true });
  }

  /**
   * Skin over a list of rows. Smooth along each row; across rows it is smooth too, except where it bends more than
   * `crease` degrees. `out` tells which way is outside.
   */
  loft(rows: V3[][], c: Coat | ((i: number) => Coat), o: { ring?: boolean; crease?: number; at?: THREE.Matrix4; out: (p: V3) => V3; turned?: boolean }) {
    const n = rows[0].length, m = o.ring ? n : n - 1, faces: V3[][] = [];
    for (let i = 0; i < rows.length - 1; i++) faces.push(Array.from({ length: m }, (_, j) => { const a = rows[i][j], b = rows[i][(j + 1) % n], d = rows[i + 1][j], e = rows[i + 1][(j + 1) % n]; return unit(cross(sub(e, a), sub(d, b))); }));
    // Which way round: a turned shape with its axis on z runs from the outside in, everything else asks `out`
    let sum = 0;
    if (o.turned) { for (let i = 0; i < faces.length; i++) { const a = rows[i][0], b = rows[i + 1][0], r0 = Math.hypot(a[0], a[1]), r1 = Math.hypot(b[0], b[1]); const f = faces[i][0], want: V3 = [(a[0] / (r0 || 1)) * (a[2] - b[2]), (a[1] / (r0 || 1)) * (a[2] - b[2]), r1 - r0]; sum += dot(f, want); } } else for (let i = 0; i < faces.length; i++) for (let j = 0; j < m; j += 1) sum += dot(faces[i][j], o.out(mix(rows[i][j], rows[i + 1][(j + 1) % n], 0.5)));
    const s = sum < 0 ? -1 : 1, cos = Math.cos(((o.crease ?? 34) * Math.PI) / 180), paint = typeof c === 'function' ? c : () => c, at = o.at ?? null; if (at) nm.getNormalMatrix(at);
    const put = (p: V3, q: V3, k: Coat) => { if (at) { vec.set(...p).applyMatrix4(at); p = [vec.x, vec.y, vec.z]; vec.set(...q).applyMatrix3(nm).normalize(); q = [vec.x, vec.y, vec.z]; } return this.vert(p, q, k); };
    const along = (i: number, j: number): V3 => { const f = faces[i], a = f[o.ring ? (j + m - 1) % m : Math.max(0, j - 1)], b = f[o.ring ? j % m : Math.min(m - 1, j)]; return dot(a, b) > cos ? plus(a, b) : b; };
    for (let i = 0; i < faces.length; i++) {
      const k = paint(i), lo: number[] = [], hi: number[] = [];
      for (let j = 0; j < n; j++) for (const [r, side, list] of [[i, -1, lo], [i + 1, 1, hi]] as const) {
        let q = unit(along(i, j)); const other = i + side;
        if (other >= 0 && other < faces.length) { const w = unit(along(other, j)); if (dot(q, w) > cos) q = unit(plus(q, w)); }
        list.push(put(rows[r][j], [q[0] * s, q[1] * s, q[2] * s], k));
      }
      for (let j = 0; j < m; j++) { const a = lo[j], b = lo[(j + 1) % n], d = hi[j], e = hi[(j + 1) % n]; if (s > 0) this.idx.push(a, b, e, a, e, d); else this.idx.push(a, e, b, a, d, e); }
    }
    return this;
  }

  /** A tapered peg between two points. */
  limb(c: Coat, a: V3, b: V3, r0: number, r1: number, seg = 10) {
    const d = unit(sub(b, a)), x = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), y = cross(d, x), ring = (p: V3, r: number) => Array.from({ length: seg }, (_, j): V3 => { const q = (j / seg) * Math.PI * 2; return plus(plus(p, x, Math.cos(q) * r), y, Math.sin(q) * r); });
    return this.loft([ring(a, r0), ring(b, r1), ring(b, r1 * 0.02)], c, { ring: true, crease: 50, out: (p) => { const t = dot(sub(p, a), d); return sub(p, plus(a, d, t * 0.98)); } });
  }

  /** A pipe or wire through points. */
  wire(c: Coat, pts: V3[], r: number | ((t: number) => number), seg = 6) {
    const k = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = Math.max(2, (pts.length - 1) * 3), fr = k.computeFrenetFrames(n, false), rows: V3[][] = [];
    for (let i = 0; i <= n; i++) { const p = k.getPoint(i / n), q = typeof r === 'number' ? r : r(i / n); rows.push(Array.from({ length: seg }, (_, j) => { const a = (j / seg) * Math.PI * 2, x = Math.cos(a) * q, y = Math.sin(a) * q, N = fr.normals[i], B = fr.binormals[i]; return [p.x + N.x * x + B.x * y, p.y + N.y * x + B.y * y, p.z + N.z * x + B.z * y] as V3; })); }
    const mid = (p: V3) => { let best = 1e9, o: V3 = p; for (let i = 0; i <= n; i++) { const q = k.getPoint(i / n), d = Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]); if (d < best) { best = d; o = sub(p, [q.x, q.y, q.z]); } } return o; };
    return this.loft(rows, c, { ring: true, crease: 80, out: mid });
  }
}

/** A surface: a point for every (u, v). `sign` turns the measured normal outwards. */
export interface Skin { f: (u: number, v: number) => V3; du: number; dv: number; sign: number; /** Exact direction, where measuring it would fail. */ n?: (u: number, v: number) => V3 }
export function skin(f: Skin['f'], du: number, dv: number, probe: [number, number, V3]): Skin {
  const s: Skin = { f, du, dv, sign: 1 }; if (dot(normalAt(s, probe[0], probe[1]), probe[2]) < 0) s.sign = -1; return s;
}
export function normalAt(s: Skin, u: number, v: number): V3 {
  if (s.n) return s.n(u, v);
  const a = sub(s.f(u + s.du, v), s.f(u - s.du, v)), b = sub(s.f(u, v + s.dv), s.f(u, v - s.dv)), n = unit(cross(a, b));
  return s.sign > 0 ? n : [-n[0], -n[1], -n[2]];
}
/** Where a point sits when it is lifted off the surface, or sunk with a negative `off`. */
export const lifted = (s: Skin, u: number, v: number, off: number): V3 => plus(s.f(u, v), normalAt(s, u, v), off);
/** Local axes on a surface: x runs along it towards bigger u, y up it, z straight out. */
export function frame(s: Skin, u: number, v: number, off = 0): THREE.Matrix4 {
  const p = lifted(s, u, v, off), n = normalAt(s, u, v), a = unit(sub(s.f(u + s.du, v), s.f(u - s.du, v))), y = unit(cross(n, a)), up = y[1] < 0 ? -1 : 1, x = cross([y[0] * up, y[1] * up, y[2] * up], n);
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(y[0] * up, y[1] * up, y[2] * up), new THREE.Vector3(...n)).setPosition(...p);
}

/** A line across a patch: fixed, or changing with the other direction. */
export type Guide = number | ((t: number) => number);
const on = (g: Guide, t: number) => (typeof g === 'number' ? g : g(t));

/** Steps in a rounded corner. */
const CORNER = 4;
/** An opening between guides `i` and `j` of a patch, with rounded corners. `open` lets it run into the middle of the car. */
export interface Hole { i: Pt; j: Pt; r: number; open?: boolean }

/** Everything needed to work on an opening after it was cut: its edge at any inset and depth, and points inside it. */
export class Opening {
  private W: number; private H: number;
  constructor(readonly s: Skin, private u: [Guide, Guide], private v: [Guide, Guide], private o: Hole, private n: Pt, private mid: number) {
    const a = this.at(0, 0.5), b = this.at(1, 0.5), c = this.at(0.5, 0), d = this.at(0.5, 1); let w = 0; const k = 8;
    for (let i = 0; i < k; i++) { const p = s.f(...this.at(i / k, 0.5)), q = s.f(...this.at((i + 1) / k, 0.5)); w += Math.hypot(...sub(p, q)); }
    void a; void b; this.W = w; this.H = Math.hypot(...sub(s.f(...c), s.f(...d)));
  }
  get width() { return this.W; }
  get height() { return this.H; }
  /** Surface coordinates of a place in the opening: `a` across and `b` up, both 0 to 1. */
  at(a: number, b: number): Pt {
    let v = this.mid, u = 0;
    for (let k = 0; k < 3; k++) { u = lerp(on(this.u[0], v), on(this.u[1], v), a); v = lerp(on(this.v[0], u), on(this.v[1], u), b); }
    return [u, v];
  }
  /** The edge, moved inwards along the surface and down into it. */
  ring(inset: number, depth: number): V3[] { return this.loop(inset).map(([a, b]) => lifted(this.s, ...this.at(a, b), -depth)); }
  loop(inset: number): Pt[] {
    const { W, H } = this, { r, open } = this.o, x0 = open ? 0 : inset, x1 = W - inset, y0 = inset, y1 = H - inset, q = Math.max(0.0015, Math.min(r - inset * 0.6, (y1 - y0) * 0.49, (x1 - x0) * 0.49)), nc = CORNER, [nx, ny] = this.n, out: Pt[] = [];
    const arc = (cx: number, cy: number, from: number) => { for (let k = 0; k <= nc; k++) { const a = from + (k / nc) * Math.PI * 0.5; out.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); } };
    const side = (a: Pt, b: Pt, n: number, first = false) => { for (let k = first ? 0 : 1; k < n; k++) out.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); };
    const l = open ? 0 : x0 + q;
    side([l, y0], [x1 - q, y0], nx, open); arc(x1 - q, y0 + q, -Math.PI / 2); side([x1, y0 + q], [x1, y1 - q], ny); arc(x1 - q, y1 - q, 0); side([x1 - q, y1], [l, y1], nx);
    if (open) out.push([0, y1]); else { arc(x0 + q, y1 - q, Math.PI / 2); side([x0, y1 - q], [x0, y0 + q], ny); arc(x0 + q, y0 + q, Math.PI); }
    return out.map(([x, y]) => [x / W, y / H]);
  }
  /** Steps down into the opening: each one an inset and a depth. */
  steps(m: Model, list: Pt[], c: Coat | ((i: number) => Coat), o: { crease?: number; inside?: boolean } = {}) {
    const mid = this.s.f(...this.at(this.o.open ? 0 : 0.5, 0.5)), n = normalAt(this.s, ...this.at(0.5, 0.5)), k = o.inside ? -1 : 1;
    m.loft(list.map(([a, d]) => this.ring(a, d)), c, { ring: !this.o.open, crease: o.crease ?? 30, out: (p) => { const t = unit(sub(mid, p)); if (this.o.open) t[2] = -Math.sign(p[2] || 1) * Math.abs(t[2]); return [n[0] * k + t[0], n[1] * k + t[1], n[2] * k + t[2]]; } });
  }
  /** A sheet across the opening: glass, the back of a lamp. Its corners hide behind the edge. `ribs` flutes it like lamp glass. */
  sheet(m: Model, depth: number, c: Coat, nu = 6, nv = 4, o: { from?: Pt; to?: Pt; ribs?: number } = {}) {
    const [a0, b0] = o.from ?? [0, 0], [a1, b1] = o.to ?? [1, 1], ids: number[][] = []; if (o.ribs) nu = o.ribs * 2;
    for (let i = 0; i <= nu; i++) { ids.push([]); for (let j = 0; j <= nv; j++) { const a = lerp(a0, a1, i / nu), b = lerp(b0, b1, j / nv), [u, v] = this.at(a, b), n = normalAt(this.s, u, v); ids[i].push(m.vert(plus(this.s.f(u, v), n, -depth), n, c, o.ribs && i % 2 ? 0.4 : 1)); } }
    knit(m, ids, this.s.sign);
  }
  /** Local axes at a place in the opening. */
  frame(a: number, b: number, depth = 0) { return frame(this.s, ...this.at(a, b), -depth); }
}

/** Joins rows of corners that run along u, each going up v. */
function knit(m: Model, ids: number[][], sign: number, skip?: (i: number, j: number) => boolean) {
  for (let i = 0; i < ids.length - 1; i++) for (let j = 0; j < ids[i].length - 1; j++) {
    if (skip?.(i, j)) continue;
    const a = ids[i][j], b = ids[i + 1][j], c = ids[i + 1][j + 1], d = ids[i][j + 1];
    if (sign > 0) m.idx.push(a, b, c, a, c, d); else m.idx.push(a, c, b, a, d, c);
  }
}

export interface PatchOpts { holes?: Hole[]; /** Colour by cell between guides. */ paint?: (i: number, j: number) => Coat | null; /** Sunk below the surface and seen from inside. */ inner?: number; /** Fill the holes with these instead of cutting them. */ fill?: (hole: number) => Coat }
/**
 * A piece of a surface between guides, each gap cut into `nu` and `nv` cells, with openings. Returns the openings and
 * the u of every column at the upper edge, so the next piece can start from exactly the same points.
 */
export function patch(m: Model, s: Skin, U: Guide[], nu: number[], V: Guide[], nv: number[], c: Coat, o: PatchOpts = {}): { holes: Opening[]; top: number[] } {
  const cols: Guide[] = [], rows: Guide[] = [], ci: number[] = [], rj: number[] = [], sink = -(o.inner ?? 0), side = o.inner ? -1 : 1;
  const between = (a: Guide, b: Guide, k: number): Guide => (typeof a === 'number' && typeof b === 'number' ? lerp(a, b, k) : (t) => lerp(on(a, t), on(b, t), k));
  for (let i = 0; i < U.length - 1; i++) for (let k = 0; k < nu[i]; k++) { cols.push(between(U[i], U[i + 1], k / nu[i])); ci.push(i); } cols.push(U[U.length - 1]);
  for (let j = 0; j < V.length - 1; j++) for (let k = 0; k < nv[j]; k++) { rows.push(between(V[j], V[j + 1], k / nv[j])); rj.push(j); } rows.push(V[V.length - 1]);
  const vm = (on(V[0], on(U[0], 0.5)) + on(V[V.length - 1], on(U[U.length - 1], 0.5))) / 2;
  const at = (g: Guide, h: Guide): Pt => { let v = vm, u = 0; for (let k = 0; k < (typeof g === 'number' ? 1 : 3); k++) { u = on(g, v); v = on(h, u); } return [u, v]; };
  const inside = (i: number, j: number) => (o.fill ? false : !!o.holes?.some((h) => ci[i] >= h.i[0] && ci[i] < h.i[1] && rj[j] >= h.j[0] && rj[j] < h.j[1]));
  const lost = (i: number, j: number) => { for (const a of [i - 1, i]) for (const b of [j - 1, j]) if (a >= 0 && b >= 0 && a < ci.length && b < rj.length && !inside(a, b)) return false; return true; };
  const paint = (i: number, j: number): Coat | null => { const q = o.fill ? (o.holes ?? []).findIndex((h) => ci[i] >= h.i[0] && ci[i] < h.i[1] && rj[j] >= h.j[0] && rj[j] < h.j[1]) : -1; if (q >= 0) return o.fill!(q); return o.paint ? o.paint(ci[i], rj[j]) : c; };
  const P: { p: V3; n: V3 }[][] = [], top: number[] = [];
  cols.forEach((g, i) => { P.push([]); rows.forEach((h, j) => { if (lost(i, j)) { P[i].push({ p: [0, 0, 0], n: [0, 0, 0] }); return; } const [u, v] = at(g, h), n = normalAt(s, u, v), p = plus(s.f(u, v), n, sink); P[i].push({ p, n: side > 0 ? n : [-n[0], -n[1], -n[2]] }); if (j === rows.length - 1) top[i] = u; }); });
  // Corners are shared between cells of the same colour
  const made = new Map<string, number>(), id = (i: number, j: number, k: Coat) => { const key = `${i},${j},${k.role ?? 0},${k.s[0]},${k.c}`; let q = made.get(key); if (q === undefined) made.set(key, (q = m.vert(P[i][j].p, P[i][j].n, k))); return q; };
  const sg = s.sign * side;
  for (let i = 0; i < ci.length; i++) for (let j = 0; j < rj.length; j++) {
    if (inside(i, j)) continue; const k = paint(i, j); if (!k) continue;
    const a = id(i, j, k), b = id(i + 1, j, k), d = id(i + 1, j + 1, k), e = id(i, j + 1, k);
    if (sg > 0) m.idx.push(a, b, d, a, d, e); else m.idx.push(a, d, b, a, e, d);
  }
  const holes = (o.holes ?? []).map((h) => {
    const sum = (list: number[], a: number, b: number) => list.slice(a, b).reduce((q, x) => q + x, 0);
    const w = new Opening(s, [U[h.i[0]], U[h.i[1]]], [V[h.j[0]], V[h.j[1]]], h, [Math.max(2, sum(nu, ...h.i)), Math.max(2, sum(nv, ...h.j))], vm);
    if (o.fill) return w;
    // Fill the square corners up to the rounded edge
    const loop = w.loop(0), n = loop.length, [nx, ny] = [Math.max(2, sum(nu, ...h.i)), Math.max(2, sum(nv, ...h.j))], put = (a: number, b: number) => { const [u, v] = w.at(a, b), q = normalAt(s, u, v); return m.vert(plus(s.f(u, v), q, sink), side > 0 ? q : [-q[0], -q[1], -q[2]], c); };
    const corner = (from: number, a: number, b: number) => { const o0 = put(a, b), arc = Array.from({ length: CORNER + 1 }, (_, k) => put(...loop[(from + k) % n])); for (let k = 0; k < CORNER; k++) if (sg > 0) m.idx.push(o0, arc[k + 1], arc[k]); else m.idx.push(o0, arc[k], arc[k + 1]); };
    const first = h.open ? nx : nx - 1; corner(first, 1, 0); corner(first + CORNER + ny, 1, 1); if (!h.open) { const k = first + CORNER * 2 + ny + nx; corner(k, 0, 1); corner(k + CORNER + ny, 0, 0); }
    return w;
  });
  return { holes, top };
}

/** A panel gap that follows the body: dark in the middle, with a bent-in edge on both sides that catches the light. */
export function seam(m: Model, path: { p: V3; n: V3 }[], c: Coat, w = 0.0055, closed = false) {
  const n = path.length, e = 0.0045, dark = coat(SURF.rubber, 0x010102), rows: number[][] = path.map(({ p, n: q }, i) => {
    const a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)].p, b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)].p, side = unit(cross(q, unit(sub(b, a)))), h = w / 2;
    const at = (x: number, off: number): V3 => [p[0] + side[0] * x + q[0] * off, p[1] + side[1] * x + q[1] * off, p[2] + side[2] * x + q[2] * off], tilt = (k: number) => unit(plus(q, side, k));
    return [m.vert(at(-h - e, 0.0004), q, c), m.vert(at(-h, 0.0016), tilt(0.9), c), m.vert(at(-h, 0.0016), q, dark), m.vert(at(h, 0.0016), q, dark), m.vert(at(h, 0.0016), tilt(-0.9), c), m.vert(at(h + e, 0.0004), q, c)];
  });
  for (let i = 0; i < (closed ? n : n - 1); i++) for (const k of [0, 2, 4]) { const a = rows[i], b = rows[(i + 1) % n]; m.idx.push(a[k], b[k], b[k + 1], a[k], b[k + 1], a[k + 1]); }
}

/** Points along a list of corners with the corners rounded off. */
export function bend(pts: Pt[], r: number, step = 0.06, closed = false): Pt[] {
  const out: Pt[] = [], n = pts.length, d = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]), to = (a: Pt, b: Pt, k: number): Pt => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
  const cut = pts.map((p, i) => { if (!closed && (i === 0 || i === n - 1)) return [p, p] as const; const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], q = Math.min(r, d(a, p) * 0.48, d(b, p) * 0.48); return [to(p, a, q / d(a, p)), to(p, b, q / d(b, p))] as const; });
  pts.forEach((p, i) => {
    const [a, b] = cut[i]; if (a === b) out.push(a); else for (let k = 0; k <= 4; k++) { const t = k / 4; out.push(to(to(a, p, t), to(p, b, t), t)); }
    if (i < n - 1 || closed) { const q = cut[(i + 1) % n][0], len = d(b, q), k = Math.max(1, Math.round(len / step)); for (let j = 1; j < k; j++) out.push(to(b, q, j / k)); }
  });
  return out;
}

/** Turns a model and its mirror image into plain arrays, shaded where they are closed in. */
export interface Template { pos: Float32Array; nor: Float32Array; col: Float32Array; surf: Float32Array; role: Uint8Array; only: Uint8Array; idx: Uint32Array }

const RAYS = (() => { const v: V3[] = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) v.push(unit([x, y, z])); return v; })();
const REACH = [0.6, 1.5, 2.6, 4, 6, 9, 13];

/** `half` is mirrored, `once` is not. `panes` only receive shade: light passes through them. */
export function finish(half: Model, once: Model, panes: Model, o: { ground?: boolean; strength?: number } = {}): { body: Template; glass: Template } {
  let x0 = 1e9, x1 = -1e9, y1 = -1e9, zz = 0;
  for (const m of [half, once]) for (let i = 0; i < m.pos.length; i += 3) { x0 = Math.min(x0, m.pos[i]); x1 = Math.max(x1, m.pos[i]); y1 = Math.max(y1, m.pos[i + 1]); zz = Math.max(zz, Math.abs(m.pos[i + 2])); }
  const cell = (x1 - x0) / 76, inv = 1 / cell, pad = 2, ox = x0 - pad * cell, oy = -pad * cell, oz = -zz - pad * cell, nx = Math.ceil((x1 - x0) * inv) + pad * 2 + 1, ny = Math.ceil(y1 * inv) + pad * 2 + 1, nz = Math.ceil(zz * 2 * inv) + pad * 2 + 1, full = new Uint8Array(nx * ny * nz);
  const mark = (x: number, y: number, z: number) => { full[(((x - ox) * inv) | 0) + nx * (((Math.max(0, y - oy) * inv) | 0) + ny * (((z - oz) * inv) | 0))] = 1; };
  for (const m of [half, once]) for (let t = 0; t < m.idx.length; t += 3) {
    const [i, j, k] = [m.idx[t] * 3, m.idx[t + 1] * 3, m.idx[t + 2] * 3], p = m.pos; if (m.surf[(i / 3) * 4 + 2] > 0.5 || m.only[i / 3] > Only.Wheels) continue;
    const ux = p[j] - p[i], uy = p[j + 1] - p[i + 1], uz = p[j + 2] - p[i + 2], vx = p[k] - p[i], vy = p[k + 1] - p[i + 1], vz = p[k + 2] - p[i + 2], n = Math.max(1, Math.ceil(Math.hypot(ux, uy, uz) * inv * 1.2)), q = Math.max(1, Math.ceil(Math.hypot(vx, vy, vz) * inv * 1.2));
    for (let a = 0; a <= n; a++) for (let b = 0; b <= q * (1 - a / n) + 1e-6; b++) { const u = a / n, v = b / q, x = p[i] + ux * u + vx * v, y = p[i + 1] + uy * u + vy * v, z = p[i + 2] + uz * u + vz * v; mark(x, y, z); if (m === half) mark(x, y, -z); }
  }
  const strength = o.strength ?? 0.8, floor = o.ground ? 0.004 : -1e9;
  for (const m of [half, once]) for (let i = 0, k = 0; i < m.pos.length; i += 3, k += 4) {
    if (m.surf[k + 2] > 0.5) continue;
    const a = m.nor[i], b = m.nor[i + 1], c = m.nor[i + 2], X = m.pos[i] + a * cell * 1.7, Y = m.pos[i + 1] + b * cell * 1.7, Z = m.pos[i + 2] + c * cell * 1.7; let hit = 0, all = 0;
    for (const r of RAYS) {
      const w = r[0] * a + r[1] * b + r[2] * c; if (w < 0.2) continue; all += w;
      for (const t of REACH) {
        const y = Y + r[1] * cell * t; if (y < floor) { hit += w * (1 - t / 16); break; }
        const ix = ((X + r[0] * cell * t - ox) * inv) | 0, iy = ((y - oy) * inv) | 0, iz = ((Z + r[2] * cell * t - oz) * inv) | 0;
        if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny || iz >= nz) break;
        if (full[ix + nx * (iy + ny * iz)]) { hit += w * (1 - t / 16); break; }
      }
    }
    const ao = 1 - strength * Math.min(1, (hit / Math.max(all, 1e-6)) * 1.25); m.col[i] *= ao; m.col[i + 1] *= ao; m.col[i + 2] *= ao; m.surf[k + 3] *= ao * ao;
  }
  const join = (a: Model, b: Model | null): Template => {
    const n = a.role.length, k = b?.role.length ?? 0, t: Template = { pos: new Float32Array((n * 2 + k) * 3), nor: new Float32Array((n * 2 + k) * 3), col: new Float32Array((n * 2 + k) * 3), surf: new Float32Array((n * 2 + k) * 4), role: new Uint8Array(n * 2 + k), only: new Uint8Array(n * 2 + k), idx: new Uint32Array(a.idx.length * 2 + (b?.idx.length ?? 0)) };
    for (const [name, w] of [['pos', 3], ['nor', 3], ['col', 3], ['surf', 4], ['role', 1], ['only', 1]] as const) { t[name].set(a[name]); t[name].set(a[name], n * w); if (b) t[name].set(b[name], n * 2 * w); }
    for (let i = n; i < n * 2; i++) { t.pos[i * 3 + 2] *= -1; t.nor[i * 3 + 2] *= -1; }
    t.idx.set(a.idx); for (let i = 0, q = a.idx.length; i < q; i += 3) { t.idx[q + i] = a.idx[i] + n; t.idx[q + i + 1] = a.idx[i + 2] + n; t.idx[q + i + 2] = a.idx[i + 1] + n; }
    if (b) for (let i = 0, q = a.idx.length * 2; i < b.idx.length; i++) t.idx[q + i] = b.idx[i] + n * 2;
    return t;
  };
  return { body: join(half, once), glass: join(panes, null) };
}

/** What a role looks like on one particular car. */
export interface Dress { c: THREE.Color; s?: Surf }
/** A finished shape for a map's batch: turned into place, dressed, and with road dirt creeping up from below. */
export function dress(t: Template, at: THREE.Matrix4, looks: Partial<Record<Role, Dress>>, has: (part: Only) => boolean, dirt: { amount: number; seed: number }): THREE.BufferGeometry {
  const n = t.role.length, C = new Float32Array(n * 3), S = t.surf.slice(), P = new Float32Array(n * 3), N = new Float32Array(n * 3), e = at.elements, mud = [0.085, 0.074, 0.062];
  for (let i = 0; i < n; i++) {
    const a = i * 3, x = t.pos[a], y = t.pos[a + 1], z = t.pos[a + 2], p = t.nor[a], q = t.nor[a + 1], r = t.nor[a + 2], look = looks[t.role[i] as Role];
    P[a] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[a + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[a + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    N[a] = e[0] * p + e[4] * q + e[8] * r; N[a + 1] = e[1] * p + e[5] * q + e[9] * r; N[a + 2] = e[2] * p + e[6] * q + e[10] * r;
    let cr = t.col[a], cg = t.col[a + 1], cb = t.col[a + 2];
    if (look) { cr *= look.c.r; cg *= look.c.g; cb *= look.c.b; if (look.s) { const w = t.surf[i * 4 + 3] / 1.7; S.set(look.s, i * 4); if (look.s[2] < 0.5) S[i * 4 + 3] *= Math.min(1, w); } }
    const painted = t.role[i] >= Role.Paint && t.role[i] <= Role.Door;
    if (painted && dirt.amount > 0) {
      const v = Math.sin(x * 9.1 + dirt.seed) * Math.sin(x * 23.7 + y * 7 + dirt.seed * 3) * 0.5 + 0.5, k = Math.min(0.75, dirt.amount * (smooth(0.62, 0.2, y) * (0.45 + 0.55 * v) + 0.1 * v * smooth(0.95, 0.5, y))), ao = Math.min(1, (t.col[a] + t.col[a + 1] + t.col[a + 2]) / 3);
      cr = lerp(cr, mud[0] * ao, k); cg = lerp(cg, mud[1] * ao, k); cb = lerp(cb, mud[2] * ao, k); S[i * 4 + 3] *= 1 - k * 0.8;
    }
    C[a] = cr; C[a + 1] = cg; C[a + 2] = cb;
  }
  let count = 0; const { idx } = t; for (let i = 0; i < idx.length; i += 3) if (has(t.only[idx[i]] as Only)) count += 3;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), colr = new Float32Array(count * 3), surf = new Float32Array(count * 4);
  for (let i = 0, k = 0; i < idx.length; i += 3) {
    if (!has(t.only[idx[i]] as Only)) continue;
    for (let j = 0; j < 3; j++, k++) { const a = idx[i + j] * 3, b = k * 3, c = idx[i + j] * 4, d = k * 4; pos[b] = P[a]; pos[b + 1] = P[a + 1]; pos[b + 2] = P[a + 2]; nor[b] = N[a]; nor[b + 1] = N[a + 1]; nor[b + 2] = N[a + 2]; colr[b] = C[a]; colr[b + 1] = C[a + 1]; colr[b + 2] = C[a + 2]; surf[d] = S[c]; surf[d + 1] = S[c + 1]; surf[d + 2] = S[c + 2]; surf[d + 3] = S[c + 3]; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(colr, 3)); g.setAttribute('surf', new THREE.BufferAttribute(surf, 4));
  return g;
}

const panes = new WeakMap<THREE.Material, THREE.MeshStandardMaterial>();
/**
 * Tinted glass you can see through. It is the shared model material (rain and all) with one change at the end: what it
 * mirrors is added at full strength, and only the tint covers what is behind. One more draw call for a whole block of cars.
 */
export function paneMaterial(mats: Materials): THREE.MeshStandardMaterial {
  let m = panes.get(mats.model);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    m.onBeforeCompile = (s, r) => {
      mats.model.onBeforeCompile(s, r);
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        float lean = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 4.0);
        gl_FragColor = vec4(outgoingLight * mix(0.35, 1.0, lean), mix(0.5, 0.94, lean));`)
        // Mist only over the part of the picture that the glass itself covers
        .replace('#include <fog_fragment>', `
        #ifdef USE_FOG
        #ifdef FOG_EXP2
        float mist = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        #else
        float mist = smoothstep(fogNear, fogFar, vFogDepth);
        #endif
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, mist);
        #endif`);
    };
    m.customProgramCacheKey = () => 'pane';
    panes.set(mats.model, m);
  }
  return m;
}

/**
 * A detailed car is drawn once, for the player's own eye. Puddles and shadows get its simple far version instead:
 * they are drawn again every frame, and nobody can tell the two apart there. The mirror's camera is the one held upside down.
 */
const onlyFor = <T extends THREE.Material>(m: T, mirror: boolean): T => {
  m.onBeforeRender = (_r, _s, camera, geometry, object) => {
    if (!mirror) object.castShadow = false;
    if (camera.up.y < 0.5 !== mirror) geometry.setDrawRange(0, 0);
    object.onAfterRender = whole;
  };
  return m;
};
/** Shadows and bullets need the full shape again once the picture is drawn. */
const whole: THREE.Object3D['onAfterRender'] = (_r, _s, _c, geometry) => { geometry.setDrawRange(0, Infinity); };

const pairs = new WeakMap<THREE.Material, { near: THREE.MeshStandardMaterial; distant: THREE.MeshStandardMaterial }>();
export function carMaterials(mats: Materials) {
  let q = pairs.get(mats.model);
  if (!q) {
    const like = (side: THREE.Side) => { const m = mats.model.clone() as THREE.MeshStandardMaterial; m.onBeforeCompile = (s, r) => mats.model.onBeforeCompile(s, r); m.customProgramCacheKey = () => mats.model.customProgramCacheKey(); m.side = side; return m; };
    // Bullets pass through back sides, so the stand-in is built inside out and never gets in their way
    pairs.set(mats.model, (q = { near: onlyFor(like(THREE.FrontSide), false), distant: onlyFor(like(THREE.BackSide), true) }));
    onlyFor(paneMaterial(mats), false);
  }
  return q;
}
/** Turns a finished shape inside out: with a back-side material it looks just as before. */
export function insideOut(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) { const n = a.itemSize, q = a.array; for (let i = 0; i < a.count; i += 3) for (let k = 0; k < n; k++) { const x = (i + 1) * n + k, y = (i + 2) * n + k, t = q[x]; q[x] = q[y]; q[y] = t; } }
  const nor = g.attributes.normal.array; for (let i = 0; i < nor.length; i++) nor[i] = -nor[i];
  return g;
}
