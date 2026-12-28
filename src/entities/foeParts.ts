import * as THREE from 'three';
import { SURF, Sculpt, bevelBox, grid, outward, type Ring, type Surf, type V3 } from '../world/sculpt';
import { DETAIL } from '../world/detail';
import { clamp } from '../world/random';

/** Shapes that people and machines of Orison are built from: cloth, shaped plates, straps, pouches, gloves, boots, stencils. */
export type RGB = THREE.ColorRepresentation;
const TAU = Math.PI * 2, RAD = Math.PI / 180;

const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth random numbers from 0 to 1, about one bump per unit. */
export function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const line = (b: number, c: number) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return mix(mix(line(0, 0), line(1, 0), v), mix(line(0, 1), line(1, 1), v), w);
}

/** Half width, half depth and shift of a body at some height. Rings run upwards. */
export function ringAt(r: Ring[], y: number): [rx: number, rz: number, x: number, z: number] {
  let i = 0; while (i < r.length - 2 && y > r[i + 1][0]) i++;
  const a = r[i], b = r[i + 1], h = b[0] - a[0], t = clamp((y - a[0]) / h, 0, 1), p = r[i - 1], q = r[i + 2];
  return [1, 2, 3, 4].map((c) => {
    const va = a[c] ?? 0, vb = b[c] ?? 0, ma = p ? ((vb - (p[c] ?? 0)) / (b[0] - p[0])) * h : vb - va, mb = q ? (((q[c] ?? 0) - va) / (q[0] - a[0])) * h : vb - va;
    return va + t * (ma + t * (3 * (vb - va) - 2 * ma - mb + t * (2 * (va - vb) + ma + mb)));
  }) as [number, number, number, number];
}

/** A point on a body: direction in degrees (-90 the front, 0 the right side, 90 the back), height, and distance off it. */
export type Skin = (deg: number, y: number, out: number) => V3;
export const skinOf = (r: Ring[], square = 2.3): Skin => (deg, y, out) => {
  const [rx, rz, x, z] = ringAt(r, y), e = 2 / square, c = Math.cos(deg * RAD), s = Math.sin(deg * RAD);
  return [x + Math.sign(c) * Math.abs(c) ** e * (rx + out), y, z + Math.sign(s) * Math.abs(s) ** e * (rz + out)];
};
/** Metres per degree round a body at some point. */
const pace = (skin: Skin, deg: number, y: number) => { const a = skin(deg - 4, y, 0), b = skin(deg + 4, y, 0); return Math.hypot(b[0] - a[0], b[2] - a[2]) / 8; };

/** Where things sit on a body: x to the right as seen from outside, y up along it, z away from it. */
export function on(skin: Skin, deg: number, y: number, out = 0, roll = 0): THREE.Matrix4 {
  const v = (p: V3) => new THREE.Vector3(...p), o = v(skin(deg, y, out)), x = v(skin(deg - 5, y, out)).sub(v(skin(deg + 5, y, out))).normalize(), up = v(skin(deg, y + 0.01, out)).sub(v(skin(deg, y - 0.01, out))).normalize();
  const z = x.clone().cross(up).normalize(), m = new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z).setPosition(o);
  return roll ? m.multiply(new THREE.Matrix4().makeRotationZ(roll)) : m;
}
/** Everything added inside `f` is placed by `m`. */
export function within(s: Sculpt, m: THREE.Matrix4, f: () => void) { const old = s.base; s.base = old ? old.clone().multiply(m) : m; f(); s.base = old; }
export const move = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);

/** Sides of a limb or a cord: half as many again on a computer. A phone keeps what is written, its people are small. */
const rounder = (seg: number) => (DETAIL.lite || seg < 7 ? seg : Math.min(30, Math.round(seg * 1.45)));
/** Cloth bunched up round a limb: at a height, over a width, by so many metres. `at` is the side it is deepest on. */
export interface Gather { y: number; w: number; amp: number; step?: number; at?: number }
/** Trousers, sleeves, jackets: a body with folds where cloth is squeezed, and soft unevenness everywhere else. */
export function cloth(r: Ring[], o: { seg?: number; rows?: number; square?: number; seed?: number; loose?: number; gathers?: Gather[]; caps?: boolean; /** From, to: heights where a strap or a wrap holds it down, so that no fold comes through. */ tight?: [number, number][] } = {}): THREE.BufferGeometry {
  const seg = rounder(o.seg ?? 18), n = o.rows ?? 16, skin = skinOf(r, o.square ?? 2.2), g = o.gathers ?? [], s = o.seed ?? 0, y0 = r[0][0], y1 = r[r.length - 1][0], loose = o.loose ?? 0.004;
  // More rows where the folds are
  const busy: number[] = [0]; for (let i = 1; i <= 120; i++) { const y = y0 + ((y1 - y0) * i) / 120; busy.push(busy[i - 1] + 1 + g.reduce((a, k) => a + 2.2 * Math.exp(-(((y - k.y) / k.w) ** 2)), 0)); }
  const ys = Array.from({ length: n + 1 }, (_, i) => { const want = (busy[120] * i) / n; let k = 0; while (k < 119 && busy[k + 1] < want) k++; return y0 + ((y1 - y0) * (k + clamp((want - busy[k]) / (busy[k + 1] - busy[k]), 0, 1))) / 120; });
  const tight = o.tight ?? []; if (tight.length) { ys.push(...tight.flatMap(([a, b]) => [a - 0.004, a, ...(b - a > 0.06 ? [(a * 2 + b) / 3, (a + b * 2) / 3] : []), b, b + 0.004]).filter((y) => y > y0 && y < y1)); ys.sort((a, b) => a - b); for (let i = ys.length - 2; i > 0; i--) if (ys[i + 1] - ys[i] < 0.0025) ys.splice(i, 1); }
  const rows = ys.map((y) => Array.from({ length: seg }, (_, j) => {
    const a = (j / seg) * TAU, cx = Math.cos(a), cz = Math.sin(a);
    let d = (noise(cx * 1.7 + s * 3.1 + 40, y * 9 + s, cz * 1.7 + 40) - 0.5) * 2 * loose + (noise(cx * 3.4 + s + 80, y * 21, cz * 3.4 + 80) - 0.5) * loose;
    for (const k of g) {
      const near = Math.exp(-(((y - k.y) / k.w) ** 2)), step = k.step ?? 0.034, side = k.at === undefined ? 1 : 0.45 + 0.55 * Math.cos(a - k.at * RAD);
      const ph = (y / step) * Math.PI + 1.1 * Math.sin(a + s * 1.7 + k.y * 30) + 0.8 * Math.sin(a * 2 - s * 2.3) + 2.2 * noise(cx * 1.4 + s * 5 + 9, y * 12, cz * 1.4 + 9);
      d += k.amp * near * side * (0.75 - Math.abs(Math.sin(ph)) ** 0.75 * 1.25) * (0.5 + noise(cx * 2 + s + 5, y * 16 + s, cz * 2 + 5));
    }
    if (tight.some(([a, b]) => y > a - 0.001 && y < b + 0.001)) d = Math.min(d * 0.2, 0) - 0.0015;
    return skin((j / seg) * 360, y, d);
  }));
  return outward(grid(rows, { ring: true, caps: o.caps }), [rows[n >> 1].reduce((q, p) => q + p[0], 0) / seg, (y0 + y1) / 2, rows[n >> 1].reduce((q, p) => q + p[2], 0) / seg]);
}

/** One fold: angle and height of its middle, slant along the angle, half length in radians, half width and height in metres, and how it bends. */
export type Fold = readonly [at: number, y: number, slant: number, long: number, wide: number, high: number, bend?: number];
/** Cloth that something drags at, as a height over a plain body. A fold is steep below, with a crease at its foot, and falls away slowly above. */
export const drape = (folds: readonly Fold[]) => (a: number, y: number): number => {
  let h = 0;
  for (const [at, mid, slant, long, wide, high, bend = 0] of folds) {
    const d = a - at - TAU * Math.round((a - at) / TAU), e = d / (long * 1.75); if (e * e >= 1) continue;
    const t = (y - mid - slant * d - bend * d * d) / wide; if (t < -4 || t > 6) continue;
    h += high * (1 - e * e) ** 1.5 * (Math.exp(-(Math.abs(t) ** 1.35) * (t < 0 ? 1.5 : 0.62)) - 0.62 * Math.exp(-((t + 1.75) ** 2) * 1.3));
  }
  return h;
};
/** The hanging part of a coat: round pipes with sharp creases between them, `n` of them round the body, none two alike. From -1 in a crease to 1. */
export const pipes = (a: number, y: number, n: number, seed = 0) => 1.9 * Math.abs(Math.sin(a * n * 0.5 + 0.55 * Math.sin(a * 2 + seed) + 0.35 * Math.sin(a * 5 + seed * 2) + 0.5 * Math.sin(y * 4 + a * 2 + seed))) ** 0.7 - 1;
/** A piece of cloth laid on a body: a grid of points `at` takes to their place, the rim turned in. `lift` is its height, `rim` how much of it the turn takes. */
export function piece(nu: number, nv: number, at: (u: number, v: number, h: number) => V3, lift: number | ((u: number, v: number) => number), rim: [number, number] = [0.06, 0.06], sink = -0.002): THREE.BufferGeometry {
  const line = (n: number, e: number) => [0, e * 0.4, ...Array.from({ length: n - 1 }, (_, i) => e + ((1 - 2 * e) * i) / Math.max(1, n - 2)), 1 - e * 0.4, 1], us = line(nu, rim[0]), vs = line(nv, rim[1]);
  return grid(vs.map((v, i) => us.map((u, j) => at(u, v, i === 0 || i === vs.length - 1 || j === 0 || j === us.length - 1 ? sink : typeof lift === 'number' ? lift : lift(u, v)))));
}

export interface Shape {
  /** The middle and half the width in degrees. Widths may be a list from the bottom to the top. */
  at: number; half: number | number[]; y: [number, number];
  /** Extra height along the upper and lower edge; `u` runs from -1 to 1. */
  top?: (u: number) => number; low?: (u: number) => number;
  /** Gap under it, thickness, roundness of the edges, radius of the corners. */
  out?: number; thick?: number; bevel?: number; corner?: number;
  /** Ridges and hollows, in metres. */
  lift?: (u: number, v: number) => number;
  nx?: number; ny?: number; sink?: number;
  /** One more step in the rim and the corners, for the few plates everybody looks at. */
  fine?: boolean;
  /** Closes it from behind, for plates that stand away from the body. */
  hollow?: boolean;
}
const along = (list: number | number[], v: number) => { if (typeof list === 'number') return list; const t = clamp(v, 0, 1) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(t)), k = t - i; return list[i] + (list[i + 1] - list[i]) * k * k * (3 - 2 * k) * 0.5 + (list[i + 1] - list[i]) * k * 0.5; };
/** A shaped plate that follows a body: rounded rim, round corners, any outline. */
export function shell(skin: Skin, o: Shape): THREE.BufferGeometry {
  const [y0, y1] = o.y, H = y1 - y0, thick = o.thick ?? 0.009, bevel = o.bevel ?? 0.005, corner = o.corner ?? 0.014, out = o.out ?? 0, asked = o.nx ?? 5, wide = 2 * (typeof o.half === 'number' ? o.half : Math.max(...o.half)), nx = DETAIL.lite || asked < 3 ? asked : Math.max(asked, Math.min(14, Math.ceil(wide / 9))), ny = o.ny ?? 3, per = pace(skin, o.at, (y0 + y1) / 2);
  const spot = (u: number, v: number, h: number): V3 => {
    const edge = Math.min(v, 1 - v) * H, cut = edge < corner ? corner - Math.sqrt(Math.max(0, corner * corner - (corner - edge) ** 2)) : 0, half = Math.max(0.5, along(o.half, v) - cut / per);
    return skin(o.at - u * half, y0 + H * v + (o.low?.(u) ?? 0) * (1 - v) + (o.top?.(u) ?? 0) * v, h);
  };
  const W = Math.max(0.01, along(o.half, 0.5) * per), bu = Math.min(0.4, bevel / W), bv = Math.min(0.22, bevel / H), cv = corner / H;
  const arc = !DETAIL.lite, steps = o.fine ? [0.32, 1] : [1], us = [-1, -1, ...steps.map((k) => -1 + bu * k), ...Array.from({ length: nx - 1 }, (_, i) => (-1 + bu) + ((2 - 2 * bu) * (i + 1)) / nx), ...steps.map((k) => 1 - bu * k).reverse(), 1, 1];
  const round = corner > bevel * 1.6 && cv < 0.45, low = [0, 0, ...steps.map((k) => bv * k), ...(round ? (arc ? [0.12, 0.3, 0.58, 1].map((k) => Math.max(bv * (1.15 + k * 0.35), cv * k)) : o.fine ? [Math.max(bv * 1.3, cv * 0.5), cv] : [Math.max(bv * 1.4, cv * 0.6)]) : [])], last = low[low.length - 1];
  const vs = [...low, ...Array.from({ length: ny - 1 }, (_, i) => last + ((1 - 2 * last) * (i + 1)) / ny), ...low.map((v) => 1 - v).reverse()];
  const rim = (i: number, n: number) => i === 0 || i === n - 1, rows = vs.map((v, i) => us.map((u, j) => {
    const d = Math.min((1 - Math.abs(u)) * W, Math.min(v, 1 - v) * H) / bevel, k = d >= 1 ? 1 : 0.3 + 0.7 * Math.sqrt(1 - (1 - d) ** 2);
    return spot(u, v, rim(i, vs.length) || rim(j, us.length) ? out - (o.sink ?? 0.012) : out + (thick + (o.lift?.(u, v * 2 - 1) ?? 0)) * k);
  }));
  const mid = (y0 + y1) / 2, ring = [0, 90, 180, 270].map((d) => skin(d, mid, 0)), g = outward(grid(rows), [ring.reduce((a, p) => a + p[0], 0) / 4, mid, ring.reduce((a, p) => a + p[2], 0) / 4]);
  if (!o.hollow) return g;
  const back = grid(Array.from({ length: ny + 1 }, (_, i) => Array.from({ length: nx + 1 }, (_, j) => spot(-1 + (2 * j) / nx, i / ny, out - 0.001)))), a = g.attributes.position.array, b = back.attributes.position.array, ia = g.index!.array, ib = back.index!.array;
  const front = outward(back.clone(), [ring.reduce((q, p) => q + p[0], 0) / 4, mid, ring.reduce((q, p) => q + p[2], 0) / 4]).index!.array, idx = [...ia]; void ib;
  for (let i = 0; i < front.length; i += 3) idx.push(front[i] + a.length / 3, front[i + 2] + a.length / 3, front[i + 1] + a.length / 3);
  const both = new THREE.BufferGeometry(); both.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b], 3)); both.setIndex(idx);
  return both;
}

const soft = (pts: V3[], n: number): V3[] => { if (n < 2 || pts.length < 3) return pts; const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), m = (pts.length - 1) * n; return Array.from({ length: m + 1 }, (_, i) => c.getPoint(i / m).toArray() as V3); };
/** A soft cord through some points: cables, hoses, fingers. Radii are spread along it. */
export function cord(pts: V3[], r: number | number[], o: { seg?: number; smooth?: number; across?: V3; flat?: number } = {}): THREE.BufferGeometry {
  const p = soft(pts, o.smooth ?? 2).map((v) => new THREE.Vector3(...v)), a = new THREE.Vector3(...(o.across ?? [0.31, 0.17, 0.93])), seg = DETAIL.lite || (o.seg ?? 7) < 6 ? o.seg ?? 7 : Math.round((o.seg ?? 7) * 1.4), flat = o.flat ?? 1;
  const rows = p.map((c, i) => {
    const t = p[Math.min(p.length - 1, i + 1)].clone().sub(p[Math.max(0, i - 1)]).normalize(), u = a.clone().addScaledVector(t, -a.dot(t)).normalize(), v = t.cross(u), k = along(r, i / (p.length - 1));
    return Array.from({ length: seg }, (_, j) => { const w = (j / seg) * TAU; return c.clone().addScaledVector(u, Math.cos(w) * k * flat).addScaledVector(v, Math.sin(w) * k).toArray() as V3; });
  });
  return outward(grid(rows, { ring: true, caps: true }), p[p.length >> 1].toArray() as V3);
}

/** A strap laid over a body through some points [degrees, height]. */
export function strap(skin: Skin, pts: [number, number][], width: number, o: { out?: number; thick?: number; n?: number } = {}): THREE.BufferGeometry {
  const n = (o.n ?? 4) * (DETAIL.lite ? 1 : 2), path = soft(pts.map(([a, y]) => [a * 0.004, y, 0] as V3), n).map((p) => [p[0] / 0.004, p[1]] as const), out = o.out ?? 0, t = o.thick ?? 0.003, at = (i: number, h: number) => new THREE.Vector3(...skin(path[clamp(i, 0, path.length - 1)][0], path[clamp(i, 0, path.length - 1)][1], h));
  const rows = path.map((_, i) => {
    const c = at(i, out), up = at(i, out + 0.01).sub(c).normalize(), side = at(i + 1, out).sub(at(i - 1, out)).cross(up).normalize().multiplyScalar(width / 2);
    return ([[-1, -0.004], [-0.94, t], [0.94, t], [1, -0.004]] as const).map(([x, h]) => c.clone().addScaledVector(side, x).addScaledVector(up, h).toArray() as V3);
  });
  const m = at(path.length >> 1, -0.05), g = outward(grid(rows), m.toArray() as V3);
  return g;
}

const GLYPHS: Record<string, [number, number, number, number][]> = {
  O: [[0, 0, 0, 4], [2, 0, 2, 4], [0, 0, 2, 0], [0, 4, 2, 4]], R: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 2], [0, 2, 2, 2], [0.8, 2, 2, 0]], I: [[0, 0, 0, 4]], S: [[0, 0, 2, 0], [2, 0, 2, 2], [0, 2, 2, 2], [0, 2, 0, 4], [0, 4, 2, 4]], N: [[0, 0, 0, 4], [2, 0, 2, 4], [0, 4, 2, 0]],
  '0': [[0, 0, 0, 4], [2, 0, 2, 4], [0, 0, 2, 0], [0, 4, 2, 4], [0, 1, 2, 3]], '1': [[1, 0, 1, 4], [0, 3, 1, 4]], '2': [[0, 4, 2, 4], [2, 4, 2, 2], [0, 2, 2, 2], [0, 2, 0, 0], [0, 0, 2, 0]], '3': [[0, 4, 2, 4], [2, 4, 2, 0], [0.5, 2, 2, 2], [0, 0, 2, 0]], '4': [[0, 4, 0, 2], [0, 2, 2, 2], [2, 4, 2, 0]], '7': [[0, 4, 2, 4], [2, 4, 0.7, 0]], '-': [[0, 2, 1.4, 2]], ' ': [],
};
/** Painted lettering on a body or, without one, on the plane z 0. The middle of the text is at `deg`, `y`. */
export function stencil(text: string, size: number, skin: Skin | null, deg = 0, y = 0, out: number | ((deg: number, y: number) => number) = 0): THREE.BufferGeometry {
  const u = size / 4, wide = [...text].map((c) => (c === 'I' ? 1.1 : c === ' ' ? 2 : 3.1)), all = wide.reduce((a, b) => a + b, 0) - 1.1, per = skin ? pace(skin, deg, y) : 1, pos: number[] = [], w = 0.34;
  let x = -all / 2;
  [...text].forEach((c, i) => {
    for (const [ax, ay, bx, by] of GLYPHS[c] ?? []) {
      const l = Math.hypot(bx - ax, by - ay), dx = ((bx - ax) / l) * w, dy = ((by - ay) / l) * w, q = [[ax - dx + dy, ay - dy - dx], [ax - dx - dy, ay - dy + dx], [bx + dx - dy, by + dy + dx], [bx + dx + dy, by + dy - dx]].map(([px, py]) => { const lx = (x + px) * u, ly = (py - 2) * u; const h = typeof out === 'number' ? out : out(deg - lx / per, y + ly); return skin ? skin(deg - lx / per, y + ly, h) : [lx, ly, h] as V3; });
      pos.push(...q[0], ...q[2], ...q[1], ...q[0], ...q[3], ...q[2]);
    }
    x += wide[i];
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(Array.from({ length: pos.length / 3 }, (_, i) => i));
  return g;
}

/** The same as `profile` for a third of the triangles: one cut per corner and one per edge. For things seen from a few metres. */
export function cut(pts: [number, number][], w: number, o: { bevel?: number; round?: number; front?: boolean } = {}): THREE.BufferGeometry {
  const b = Math.min(o.bevel ?? 0.003, w * 0.45), r = o.round ?? 0.004, n = pts.length, line: [number, number][] = [];
  pts.forEach((p, i) => { for (const q of [pts[(i + n - 1) % n], pts[(i + 1) % n]]) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(r, l * 0.4) / l; line.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); } });
  const m = line.length, area = line.reduce((s, p, i) => { const q = line[(i + 1) % m]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), turn = Math.sign(area);
  const inner = line.map((p, i) => { const a = line[(i + m - 1) % m], c = line[(i + 1) % m], d = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [p[0] - ((c[1] - a[1]) / d) * b * turn, p[1] + ((c[0] - a[0]) / d) * b * turn] as [number, number]; });
  const layers = ([[inner, -w / 2], [line, b - w / 2], [line, w / 2 - b], [inner, w / 2]] as const).map(([ring, z]) => ring.map(([x, y]) => (o.front ? [x, y, z] : [-z, y, x]) as V3)), pos = layers.flat(2), idx: number[] = [];
  for (let k = 0; k < 3; k++) for (let i = 0; i < m; i++) { const a = k * m + i, q = k * m + ((i + 1) % m); idx.push(a, q, a + m, q, q + m, a + m); }
  for (const f of THREE.ShapeUtils.triangulateShape(inner.map((p) => new THREE.Vector2(...p)), [])) { idx.push(f[0], f[2], f[1]); idx.push(f[0] + 3 * m, f[1] + 3 * m, f[2] + 3 * m); }
  if (turn < 0) for (let i = 0; i < m * 18; i += 3) { const s = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = s; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
}

/** Bolt with a washer. */
export function bolt(s: Sculpt, x: number, y: number, z: number, r = 0.004) { s.rod(SURF.steel, 0x7b828e, x, y, z, r, 0.004, { axis: 'z', seg: 6 }); }

/** A cloth pouch with a flap and a pull tab. Its back is at z 0. */
export function pouch(s: Sculpt, w: number, h: number, d: number, c: RGB, trim: RGB) {
  s.add(cloth([[-h / 2, w * 0.46, d * 0.42], [-h * 0.15, w * 0.505, d * 0.53], [h * 0.42, w * 0.47, d * 0.44]], { seg: 8, rows: 3, square: 5, loose: 0.0022, seed: w * 90, caps: true }), SURF.ripstop, c, { z: d * 0.45 }, 50);
  s.add(bevelBox(w * 1.07, h * 0.36, d * 1.1, 0.006), SURF.ripstop, trim, { y: h * 0.34, z: d * 0.5, rx: 0.05 });
  s.add(new THREE.BoxGeometry(w * 0.28, h * 0.5, 0.005), SURF.webbing, 0x14161b, { y: h * 0.1, z: d * 1.055 }); s.add(new THREE.BoxGeometry(w * 0.34, 0.011, 0.007), SURF.polymer, 0x0d0e11, { y: 0, z: d * 1.07 });
}

/** A rifle magazine standing in an open pouch. */
export function magazine(s: Sculpt, w: number, h: number, c: RGB, body: RGB) {
  s.add(bevelBox(w * 0.84, h * 0.7, 0.024, 0.004), SURF.polymer, body, { y: h * 0.24, z: 0.017 }); s.add(bevelBox(w * 0.92, 0.012, 0.028, 0.003), SURF.polymer, 0x0c0d10, { y: h * 0.6, z: 0.017 });
  s.add(bevelBox(w, h * 0.72, 0.034, 0.007), SURF.ripstop, c, { y: -h * 0.14, z: 0.017 });
  s.add(new THREE.BoxGeometry(w * 1.04, 0.016, 0.038), SURF.webbing, 0x15171c, { y: 0.0, z: 0.017 }); s.add(new THREE.BoxGeometry(0.012, h * 0.3, 0.005), SURF.webbing, 0x15171c, { y: h * 0.18, z: 0.036 });
}

/** Press-together buckle on a strap that runs sideways. */
export function buckle(s: Sculpt, w = 0.034, h = 0.024) {
  s.add(bevelBox(w, h, 0.008, 0.0025), SURF.polymer, 0x0d0e11, { z: 0.003 }); s.add(new THREE.BoxGeometry(w * 0.34, h * 0.62, 0.0095), SURF.polymer, 0x1b1e23, { x: -w * 0.16, z: 0.004 });
}

/**
 * A gloved hand closed round a rod. The wrist is at the origin, the arm comes from +y, the thumb is on the -z side and
 * the back of the hand faces `side`. The rod runs along z through `rodAt(side, rod)`.
 */
export const rodAt = (side: number, rod: number): V3 => [-side * (0.0135 + rod), -0.081, 0];
export function glove(s: Sculpt, side: number, o: { rod: number; color: RGB; guard: RGB | null; surf?: Surf; trigger?: boolean; seg?: number }) {
  const surf = o.surf ?? SURF.leather, seg = o.seg ?? 6, [cx, cy] = rodAt(side, o.rod);
  s.add(cloth([[-0.1, 0.0115, 0.036, side * 0.002], [-0.086, 0.0165, 0.0425, side * 0.001], [-0.05, 0.0195, 0.041, 0], [-0.018, 0.021, 0.034, 0], [0.012, 0.024, 0.0295, 0]], { seg: 10, rows: 5, square: 2.9, loose: 0.0015, caps: true }), surf, o.color, {}, 70);
  // Ball of the thumb
  s.ball(surf, o.color, -side * 0.012, -0.036, -0.022, 0.018, 0.031, 0.017, 7);
  for (let i = 0; i < 4; i++) {
    const z = -0.0305 + i * 0.0203, r = [0.0096, 0.0101, 0.0097, 0.0087][i], R = o.rod + r * 0.92, at = (deg: number): V3 => [cx + side * Math.cos(deg * RAD) * R, cy - Math.sin(deg * RAD) * R, z + (deg - 60) * 0.00001 * (1.5 - i)];
    const kn: V3 = [side * 0.003, -0.086 - [0.003, 0.006, 0.003, -0.002][i], z], pts: V3[] = o.trigger && i === 0
      ? [kn, [side * 0.0, -0.116, z - 0.001], [-side * 0.006, -0.139, z - 0.002], [-side * 0.02, -0.153, z - 0.002]]
      : [kn, at(38), at(82), at(128), at(178), at(215)];
    s.add(cord(pts, [r * 1.06, r * 1.0, r * 1.08, r * 0.94, r * 0.98, r * 0.7], { seg, smooth: 1, across: [0, 0, 1] }), surf, o.color, {}, 75);
  }
  // Thumb: across the front of the rod and down over the fingers
  s.add(cord([[-side * 0.004, -0.028, -0.026], [-side * 0.012, -0.052, -0.045], [cx + side * (o.rod * 0.2), cy + o.rod + 0.012, -0.044], [cx - side * (o.rod + 0.004), cy + o.rod * 0.55, -0.036], [cx - side * (o.rod + 0.01), cy - 0.006, -0.03]], [0.0125, 0.0135, 0.0118, 0.0112, 0.0078], { seg, smooth: 1, across: [0, 0, 1] }), surf, o.color, {}, 75);
  if (o.guard !== null) { s.add(bevelBox(0.011, 0.024, 0.078, 0.0045), SURF.polymer, o.guard, { x: side * 0.0165, y: -0.084, z: -0.0005, rz: side * 0.1 }); s.add(bevelBox(0.006, 0.034, 0.05, 0.0025), SURF.webbing, 0x191b21, { x: side * 0.02, y: -0.045, z: 0 }); }
}
/** The end of a sleeve or the long cuff of a glove. */
export function cuff(s: Sculpt, y0: number, y1: number, r: number, surf: Surf, c: RGB, trim: RGB) {
  s.add(cloth([[y0, r * 0.9, r * 0.96], [y0 + (y1 - y0) * 0.2, r, r * 1.05], [y1, r * 1.12, r * 1.16]], { seg: 12, rows: 3, square: 2.4, loose: 0.0014, caps: true }), surf, c, {}, 60);
  const k = skinOf([[y0, r, r * 1.05], [y1, r * 1.12, r * 1.16]], 2.4), m = y0 + (y1 - y0) * 0.45; s.add(strap(k, [[-170, m], [-85, m], [0, m], [85, m], [175, m]], (y1 - y0) * 0.36, { out: 0.0005, n: 2 }), SURF.webbing, trim);
}

/** A combat boot. The ankle is at the origin, 0.085 m above the ground, toes towards -z. */
export function boot(s: Sculpt, side: number, c: RGB, o: { cap?: RGB; wide?: number; trim?: RGB; laces?: boolean } = {}) {
  const w = o.wide ?? 1, G = -0.085;
  // Upper: heel, instep, toe box. Rings run from the heel to the tip.
  const upper: Ring[] = [[-0.086, 0.020, 0.022, 0, 0.056], [-0.078, 0.031, 0.036, 0, 0.055], [-0.05, 0.0375, 0.052, 0, 0.066], [-0.01, 0.0385, 0.056, 0, 0.072], [0.04, 0.0395, 0.046, 0, 0.064], [0.085, 0.0435, 0.0345, 0, 0.053], [0.13, 0.0465, 0.0285, 0, 0.0475], [0.168, 0.042, 0.0255, 0, 0.045], [0.193, 0.030, 0.019, 0, 0.041], [0.204, 0.012, 0.008, 0, 0.036]];
  const lean = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, G, 0), wide = (r: Ring[]) => r.map(([y, x, z, a, b]) => [y, x * w, z, a, b] as Ring), foot = skinOf(wide(upper), 2.5);
  within(s, lean, () => {
    s.add(cloth(wide(upper), { seg: 14, rows: 11, square: 2.5, loose: 0.002, seed: side, gathers: [{ y: 0.05, w: 0.035, amp: 0.004, step: 0.018, at: 90 }], caps: true }), SURF.leather, c, {}, 65);
    // Toe cap and heel counter
    s.add(shell(foot, { at: 90, half: [88, 100, 100], y: [0.125, 0.199], thick: 0.0035, bevel: 0.003, corner: 0.004, nx: 6, ny: 2, sink: 0.004, low: (u) => -0.012 * (1 - u * u) }), o.cap === undefined ? SURF.leather : SURF.polymer, o.cap ?? c, {}, 50);
    s.add(shell(foot, { at: 90, half: [96, 80], y: [-0.084, -0.03], thick: 0.004, bevel: 0.003, corner: 0.004, nx: 5, ny: 1, sink: 0.004 }), SURF.polymer, o.trim ?? 0x17191d, {}, 50);
  });
  // Sole: two layers a little wider than the boot, and a heel
  const ring = Array.from({ length: 18 }, (_, i) => { const t = (i / 18) * TAU, q = Math.sin(t), z = -0.0595 + Math.cos(t) * 0.152; return [Math.abs(q) < 0.01 ? 0 : Math.sign(q) * (ringAt(wide(upper), clamp(-z, -0.084, 0.2))[0] + 0.005) * Math.min(1, Math.abs(q) * 2.2) ** 0.6, z] as const; });
  for (const [y, h, grow, col] of [[G + 0.0175, 0.013, 1, 0x1f2126], [G + 0.006, 0.012, 1.05, 0x08090a]] as const)
    s.add(outward(grid([[-h / 2, 0.97], [h / 2 - 0.003, 1], [h / 2, 0.95]].map(([dy, k]) => ring.map(([x, z]) => [x * k * grow, y + dy, z * k] as V3)), { ring: true, caps: true }), [0, y, -0.06]), SURF.rubber, col, {}, 40);
  s.add(bevelBox(0.066 * w, 0.02, 0.068, 0.005), SURF.rubber, 0x08090a, { y: G + 0.009, z: 0.047 });
  // Laces over the tongue
  if (o.laces !== false) for (let i = 0; i < 5; i++) { const t = i / 4, z = -0.072 + t * 0.05, y = G + 0.093 + t * 0.052 + (i === 4 ? 0.012 : 0); s.add(cord([[-0.026 * w, y - 0.008, z - 0.002], [0, y + 0.0035, z - 0.008], [0.026 * w, y - 0.008, z - 0.002]], 0.0028, { seg: 4, smooth: 1 }), SURF.webbing, 0x0b0c0e); }
}

export type Bump = [x: number, y: number, sx: number, sy: number, out: number];
/** What makes a front of a skull a face. Everything off the middle is on both sides. */
const FEATURES: Bump[] = [
  [0, 0.176, 0.0065, 0.014, 0.0075], [0, 0.156, 0.0068, 0.013, 0.0105], [0, 0.136, 0.0078, 0.0105, 0.0155], [0, 0.1245, 0.0088, 0.0062, 0.0135], [0.0095, 0.1195, 0.0052, 0.0048, 0.0085], // Nose
  [0.0315, 0.1695, 0.0165, 0.0105, -0.0125], [0.014, 0.172, 0.005, 0.009, -0.004], [0.026, 0.1915, 0.019, 0.0065, 0.0058], [0.047, 0.187, 0.01, 0.007, 0.003], // Sockets and brow
  [0.0475, 0.1405, 0.015, 0.0105, 0.0055], [0.043, 0.105, 0.0135, 0.017, -0.0055], [0.066, 0.175, 0.012, 0.022, -0.003], // Cheekbones, cheeks, temples
  [0, 0.0915, 0.0165, 0.0033, 0.0052], [0, 0.0795, 0.0145, 0.0042, 0.0062], [0, 0.0855, 0.0205, 0.0017, -0.004], [0.022, 0.0855, 0.004, 0.005, -0.003], [0, 0.0705, 0.013, 0.004, -0.0035], [0, 0.1015, 0.003, 0.006, -0.0016], // Lips
  [0, 0.0545, 0.0165, 0.0105, 0.0075], [0.05, 0.062, 0.014, 0.012, 0.004], [0, 0.225, 0.04, 0.02, 0.002], // Chin, jaw, forehead
];
export const SKULL: Ring[] = [[0.026, 0.018, 0.018, 0, -0.056], [0.034, 0.034, 0.036, 0, -0.05], [0.045, 0.0475, 0.05, 0, -0.041], [0.07, 0.0585, 0.07, 0, -0.022], [0.105, 0.0655, 0.084, 0, -0.008], [0.145, 0.0715, 0.092], [0.185, 0.0735, 0.097, 0, 0.004], [0.225, 0.0735, 0.099, 0, 0.007], [0.26, 0.064, 0.086, 0, 0.012], [0.285, 0.04, 0.056, 0, 0.014], [0.294, 0.008, 0.012, 0, 0.014]];
const FACE_ROWS = [0.026, 0.032, 0.039, 0.047, 0.055, 0.063, 0.0695, 0.0745, 0.0785, 0.082, 0.0852, 0.0885, 0.0925, 0.098, 0.105, 0.112, 0.1175, 0.1225, 0.1285, 0.136, 0.144, 0.152, 0.159, 0.165, 0.171, 0.177, 0.184, 0.191, 0.198, 0.208, 0.222, 0.238, 0.256, 0.272, 0.285, 0.294];
/** A bare head from the chin up, face towards -z, neck at the origin. `top` leaves out what a hat covers. */
export function faceShape(o: { seg?: number; top?: number; features?: Bump[] } = {}): THREE.BufferGeometry {
  const seg = o.seg ?? 36, skin = skinOf(SKULL, 2.2), top = o.top ?? 1;
  const rows = FACE_ROWS.filter((y) => y <= top).map((y) => Array.from({ length: seg }, (_, j) => {
    const t = (j / seg) * 2 - 1, turn = 180 * Math.sign(t) * (0.42 * Math.abs(t) + 0.58 * Math.abs(t) ** 2.4), p = skin(-90 + turn, y, 0), front = clamp(-p[2] / 0.05, 0, 1);
    let d = 0; if (front > 0) for (const [x, fy, sx, sy, out] of o.features ?? FEATURES) d += out * Math.exp(-(((Math.abs(p[0]) - x) / sx) ** 2) - ((y - fy) / sy) ** 2);
    return [p[0] * (1 + d * 1.2), y, p[2] - d * front] as V3;
  }));
  return outward(grid(rows, { ring: true, caps: true }), [0, 0.15, 0]);
}
/** Skin is never one colour: red lips, nose and ears, darker round the eyes, a shadow of beard. */
export function complexion(x: number, y: number, z: number, c: THREE.Color, o: { beard?: number; lips?: number } = {}) {
  if (z > 0.02) return;
  const near = (px: number, py: number, sx: number, sy: number) => Math.exp(-(((Math.abs(x) - px) / sx) ** 2) - ((y - py) / sy) ** 2), lips = near(0, 0.0852, 0.02, 0.0075) * (o.lips ?? 0.7), blush = near(0.045, 0.135, 0.018, 0.014) * 0.22 + near(0, 0.124, 0.012, 0.01) * 0.25, eye = near(0.0315, 0.17, 0.018, 0.012) * 0.45, beard = (o.beard ?? 0) * (near(0, 0.06, 0.05, 0.026) + near(0, 0.1, 0.024, 0.006) * 0.7);
  c.multiplyScalar(1 - eye * 0.8); c.r *= 1 - lips * 0.12; c.g *= 1 - lips * 0.45 - blush * 0.5; c.b *= 1 - lips * 0.4 - blush * 0.45; c.multiplyScalar(1 - Math.min(0.5, beard));
}
