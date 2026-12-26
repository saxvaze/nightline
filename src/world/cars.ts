import * as THREE from 'three';
import { Batcher } from './Batcher';
import { hdr, type Materials } from './materials';
import { lerp, smooth } from './random';
import { SURF, Sculpt, grid, outward, type Surf, type V3 } from './sculpt';

/** Original designs. The first three nod to 90s Japanese coupes and saloons; no real names or badges. */
export type CarKind = 'coupe' | 'sedan' | 'hatch' | 'wedge' | 'van';
export interface CarSize { l: number; w: number; h: number }
export const CAR_SIZE: Record<CarKind, CarSize> = {
  coupe: { l: 4.4, w: 1.8, h: 1.25 }, sedan: { l: 4.6, w: 1.82, h: 1.4 }, hatch: { l: 4.1, w: 1.68, h: 1.36 },
  wedge: { l: 4.9, w: 2.05, h: 1.15 }, van: { l: 4.6, w: 1.85, h: 2.1 },
};

type Pt = [number, number];
/** All curves run along the car: +x is forward, 0 is the middle. */
interface Plan {
  axles: [number, number]; wheel: number;
  /** Bonnet, belt and boot height; underside; half width. */
  top: Pt[]; under: Pt[]; wide: Pt[];
  /** Fall from the centre line to the shoulder. */
  crown: number;
  /** Cabin, front to back: windscreen base and top, rear glass top and base. */
  cabin: [number, number, number, number];
  roof: [front: number, rear: number, half: number];
  /** Where the side glass starts and ends, as shares of the cabin length, and the door post between. */
  glass: [number, number, number];
  doors: number[];
}

const PLANS: Record<CarKind, Plan> = {
  coupe: {
    axles: [1.32, -1.28], wheel: 0.33, crown: 0.045,
    top: [[2.2, 0.55], [2.15, 0.63], [2.0, 0.69], [1.3, 0.8], [0.8, 0.86], [-1.4, 0.95], [-2.0, 0.97], [-2.14, 0.95], [-2.2, 0.86]],
    under: [[2.2, 0.23], [2.14, 0.17], [1.95, 0.16], [-1.9, 0.18], [-2.12, 0.26], [-2.2, 0.4]],
    wide: [[2.2, 0.6], [2.14, 0.72], [1.95, 0.81], [1.4, 0.87], [0, 0.865], [-1.3, 0.885], [-1.95, 0.84], [-2.13, 0.76], [-2.2, 0.68]],
    cabin: [0.92, 0.12, -0.62, -1.62], roof: [1.2, 1.19, 0.56], glass: [0.07, 0.68, 0.94], doors: [0.72, -0.66],
  },
  sedan: {
    axles: [1.36, -1.32], wheel: 0.34, crown: 0.035,
    top: [[2.3, 0.7], [2.26, 0.77], [2.1, 0.81], [1.3, 0.88], [0.95, 0.91], [-1.4, 0.98], [-2.1, 1.0], [-2.25, 0.98], [-2.3, 0.9]],
    under: [[2.3, 0.3], [2.25, 0.2], [2.05, 0.18], [-2.0, 0.19], [-2.24, 0.26], [-2.3, 0.4]],
    wide: [[2.3, 0.72], [2.25, 0.8], [2.05, 0.85], [1.3, 0.875], [-1.3, 0.88], [-2.05, 0.85], [-2.24, 0.8], [-2.3, 0.73]],
    cabin: [1.0, 0.36, -0.86, -1.5], roof: [1.36, 1.35, 0.6], glass: [0.06, 0.44, 0.84], doors: [0.86, -0.12, -1.0],
  },
  hatch: {
    axles: [1.22, -1.16], wheel: 0.3, crown: 0.035,
    top: [[2.05, 0.68], [2.01, 0.75], [1.86, 0.78], [1.2, 0.83], [0.76, 0.86], [-1.5, 0.92], [-1.9, 0.92], [-2.0, 0.9], [-2.05, 0.82]],
    under: [[2.05, 0.3], [2.0, 0.21], [1.8, 0.19], [-1.75, 0.2], [-1.99, 0.27], [-2.05, 0.4]],
    wide: [[2.05, 0.66], [2.0, 0.74], [1.8, 0.785], [1.2, 0.805], [-1.15, 0.81], [-1.8, 0.78], [-1.99, 0.73], [-2.05, 0.66]],
    cabin: [0.8, 0.22, -0.8, -1.82], roof: [1.3, 1.29, 0.55], glass: [0.06, 0.6, 0.9], doors: [0.66, -0.62],
  },
  wedge: {
    axles: [1.5, -1.45], wheel: 0.4, crown: 0.07,
    top: [[2.45, 0.4], [2.38, 0.46], [2.0, 0.56], [1.5, 0.8], [1.2, 0.78], [0.4, 0.8], [-1.0, 0.92], [-1.6, 1.0], [-2.2, 1.0], [-2.38, 0.96], [-2.45, 0.86]],
    under: [[2.45, 0.27], [2.38, 0.19], [2.0, 0.15], [-1.9, 0.18], [-2.3, 0.34], [-2.45, 0.56]],
    wide: [[2.45, 0.7], [2.38, 0.84], [2.05, 0.94], [1.5, 0.98], [0.2, 0.93], [-1.45, 1.0], [-2.1, 0.96], [-2.38, 0.88], [-2.45, 0.8]],
    cabin: [1.42, 0.02, -0.72, -1.95], roof: [1.13, 1.12, 0.46], glass: [0.03, 0.55, 0.8], doors: [0.95, -0.6],
  },
  van: {
    axles: [1.5, -1.4], wheel: 0.33, crown: 0.03,
    top: [[2.3, 0.98], [2.27, 1.05], [2.1, 1.1], [1.8, 1.13], [-2.1, 1.14], [-2.26, 1.14], [-2.3, 1.1]],
    under: [[2.3, 0.34], [2.25, 0.24], [2.1, 0.22], [-2.05, 0.22], [-2.25, 0.26], [-2.3, 0.36]],
    wide: [[2.3, 0.78], [2.25, 0.85], [2.05, 0.89], [1.4, 0.905], [-2.0, 0.905], [-2.24, 0.885], [-2.3, 0.86]],
    cabin: [2.02, 1.5, -2.14, -2.25], roof: [2.0, 2.02, 0.78], glass: [0.05, 0.3, 0.3], doors: [1.42, 0.4],
  },
};

/** Smooth curve through points that never overshoots them. */
function curve(points: Pt[]) {
  const p = [...points].sort((a, b) => a[0] - b[0]), n = p.length;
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

const LAST = 9;
/** The painted body as a function: how far along the car, and how far round from belly (0) to centre line (9). */
class Shell {
  private top; private under; private wide;
  readonly arch: number;
  constructor(readonly p: Plan, private wheels: boolean) { this.top = curve(p.top); this.under = curve(p.under); this.wide = curve(p.wide); this.arch = p.wheel + 0.035; }

  section(x: number): Pt[] {
    const { p, arch } = this, lo = this.under(x), hi = this.top(x), w = this.wide(x), sh = hi - p.crown, h = sh - lo;
    let cut = -1, flare = 0;
    if (this.wheels) for (const a of p.axles) {
      const d = Math.abs(x - a);
      if (d < arch) cut = p.wheel + Math.sqrt(arch * arch - d * d);
      flare = Math.max(flare, 0.052 * (1 - smooth(arch * 0.9, arch * 1.55, d)));
    }
    const s: Pt[] = [[lo, 0], [lo, w * 0.8], [lo + 0.035, w * 0.925], [lo + h * 0.24, w * 0.968 + flare], [lo + h * 0.5, w + flare], [lo + h * 0.735, w * 0.997 + flare * 0.7],
      [lo + h * 0.8, w * 0.975 + flare * 0.5], [sh - h * 0.02, w * 0.93 + flare * 0.2], [hi - p.crown * 0.3, w * 0.55], [hi, 0]];
    if (cut > 0) for (let i = 0; i < 7; i++) s[i][0] = Math.min(Math.max(s[i][0], cut + Math.max(0, i - 2) * 0.012), s[7][0] - (7 - i) * 0.006);
    return s;
  }

  at(x: number, v: number, side: number, off = 0): V3 {
    const s = this.section(x), i = Math.min(LAST - 1, Math.floor(v)), t = v - i;
    const y = lerp(s[i][0], s[i + 1][0], t), z = lerp(s[i][1], s[i + 1][1], t);
    if (!off) return [x, y, z * side];
    // Outward direction from neighbours along and around the body.
    const e = 0.02, half = this.p.top[0][0], a = this.at(Math.min(half, x + e), v, 1), b = this.at(Math.max(-half, x - e), v, 1), c = this.at(x, Math.min(LAST, v + 0.06), 1), d = this.at(x, Math.max(0, v - 0.06), 1);
    const n = new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(new THREE.Vector3(c[0] - d[0], c[1] - d[1], c[2] - d[2])).normalize();
    if (n.y * (y - 0.5) + n.z * z + n.x * x * 0.4 < 0) n.negate();
    return [x + n.x * off, y + n.y * off, (z + n.z * off) * side];
  }

  body(fine: boolean) {
    const half = this.p.top[0][0], xs = new Set<number>();
    for (const e of [0, 0.02, 0.05, 0.09, 0.15, 0.24, 0.36]) { xs.add(half - e); xs.add(e - half); }
    const n = fine ? 18 : 8; for (let i = 1; i < n; i++) xs.add(lerp(half - 0.36, 0.36 - half, i / n));
    if (this.wheels) for (const a of this.p.axles) {
      for (const x of [...xs]) if (Math.abs(x - a) < this.arch + 0.04) xs.delete(x);
      const k = fine ? 12 : 6;
      for (let i = 0; i <= k; i++) xs.add(a + Math.cos((i / k) * Math.PI) * (this.arch - 0.0005));
      for (const s of [-1, 1]) { xs.add(a + s * (this.arch + 0.0005)); xs.add(a + s * this.arch * 1.35); }
    }
    const rows = [...xs].sort((a, b) => b - a).map((x) => {
      const s = this.section(x);
      return [...s.map(([y, z]) => [x, y, z] as V3), ...s.slice(1, LAST).reverse().map(([y, z]) => [x, y, -z] as V3)];
    });
    return outward(grid(rows, { ring: true, caps: true }), [0, 0.55, 0]);
  }

  /** A piece of the body's own surface, lifted slightly: lamps, seams, trim. */
  skin(x0: number, x1: number, v0: number, v1: number, side: number, off = 0.004, nx = 4, nv = 3) {
    // Always include the body's own ridges, or a long strip would cut through them.
    const vs = new Set(Array.from({ length: nv + 1 }, (_, j) => lerp(v0, v1, j / nv)));
    for (let v = Math.ceil(v0 + 0.05); v < v1 - 0.05; v++) vs.add(v);
    const rows: V3[][] = [], cols = [...vs].sort((a, b) => a - b);
    for (let i = 0; i <= nx; i++) rows.push(cols.map((v) => this.at(lerp(x0, x1, i / nx), v, side, off)));
    const mid = this.at((x0 + x1) / 2, (v0 + v1) / 2, side, -0.3);
    return outward(grid(rows), mid);
  }
}

/** Curved glass and roof, also as functions, so posts and glass always meet. */
function cabin(shell: Shell, p: Plan) {
  const [a0, a1, d1, d0] = p.cabin, [r0, r1, half] = p.roof, crown = 0.05, bow = 0.16;
  const roofY = (u: number) => lerp(r0, r1, u) + 0.018 * Math.sin(Math.PI * u);
  const base = (x: number, s: number): V3 => {
    const v = lerp(LAST, 7.15, Math.abs(s)), q = shell.at(x, v, 1);
    return [x, q[1] - 0.012, q[2]];
  };
  const mix = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const patch = (f: (i: number, j: number) => V3, ni: number, nj: number, from: V3) => {
    const rows: V3[][] = [];
    for (let i = 0; i <= ni; i++) { const row: V3[] = []; for (let j = 0; j <= nj; j++) row.push(f(i / ni, j / nj)); rows.push(row); }
    return outward(grid(rows), from);
  };
  const mid: V3 = [(a1 + d1) / 2, 0.8, 0];
  return {
    side: (u0: number, u1: number, v0: number, v1: number, side: number, off = 0) => patch((i, j) => {
      const u = lerp(u0, u1, i), v = lerp(v0, v1, j), q = mix(base(lerp(a0, d0, u), 1), [lerp(a1, d1, u), roofY(u) - crown, half], v);
      return [q[0], q[1], (q[2] + Math.sin(Math.PI * v) * 0.028 + off) * side];
    }, 8, 6, mid),
    /** `s` runs across the car from -1 to 1, `t` from the bonnet or boot up to the roof. */
    screen: (rear: boolean, s0: number, s1: number, t0: number, t1: number, off = 0) => patch((i, j) => {
      const s = lerp(s0, s1, i), t = lerp(t0, t1, j), k = 1 - s * s, way = rear ? -1 : 1, x0 = rear ? d0 : a0, x1 = rear ? d1 : a1;
      const lo = base(x0 + way * bow * k * (rear ? 0.5 : 1), s), hi: V3 = [x1 + way * bow * 0.45 * k, roofY(rear ? 1 : 0) - crown * s * s, half];
      const q = mix([lo[0], lo[1], base(x0, 1)[2]], hi, t);
      return [q[0] + way * (off + Math.sin(Math.PI * t) * 0.02), q[1] + off * 0.7, q[2] * s];
    }, 10, 5, mid),
    roof: (s0: number, s1: number, u0: number, u1: number, off = 0) => patch((i, j) => {
      const s = lerp(s0, s1, i), u = lerp(u0, u1, j), k = 1 - s * s;
      return [lerp(a1 + bow * 0.45 * k, d1 - bow * 0.45 * k, u), roofY(u) - crown * s * s + off, half * s];
    }, 8, 6, [mid[0], 0, 0]),
    base, roofY,
  };
}

export interface CarOpts { paint: THREE.ColorRepresentation; under?: THREE.ColorRepresentation; lights?: boolean; hover?: boolean; /** Far-away traffic: same shape, fewer details. */ far?: boolean; /** Racing stripes from nose to tail. */ stripe?: number; /** Roof sign and chequered doors. */ taxi?: boolean }

const DARK = 0x07080a, TRIM = 0x101216, CHROME = 0xc9ced6;

function wheel(s: Sculpt, kind: CarKind, x: number, r: number, side: number, half: number, fine: boolean) {
  const z = side * (half - 0.12), w = 0.115, seg = fine ? 26 : 12;
  const spin = (pts: Pt[]) => { const g = new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg); g.rotateX(side * Math.PI / 2); return g; };
  s.add(spin([[r * 0.68, -w], [r * 0.93, -w], [r * 0.985, -w * 0.8], [r, -w * 0.45], [r, w * 0.45], [r * 0.985, w * 0.8], [r * 0.93, w], [r * 0.72, w * 0.98], [r * 0.68, w * 0.8]]), SURF.rubber, 0x101113, { x, y: r, z }, 30);
  const face = z + side * w;
  const rim = kind === 'hatch' ? 0x3a3c42 : kind === 'van' ? 0x8d9199 : kind === 'wedge' ? 0x1b1e25 : CHROME;
  s.add(spin([[0.001, w * 0.1], [r * 0.6, w * 0.1], [r * 0.655, w * 0.75], [r * 0.7, w * 0.99], [r * 0.725, w * 0.93]]), SURF.chrome, 0x3b3f47, { x, y: r, z }, 30);
  if (!fine) { s.rod(SURF.metal, rim, x, r, face - side * 0.03, r * 0.6, 0.03, { axis: 'z', seg: 10 }); return; }
  s.add(new THREE.TorusGeometry(r * 0.7, 0.012, 6, seg), SURF.chrome, rim, { x, y: r, z: face - side * 0.004 });
  s.rod(SURF.metal, 0x6d727c, x, r, z + side * w * 0.28, r * 0.5, 0.02, { axis: 'z', seg: 20 }); // Brake disc
  s.box(SURF.armour, 0xb3202a, x - r * 0.36, r + r * 0.12, z + side * w * 0.38, r * 0.24, r * 0.5, 0.05, { r: 0.015 });
  const spokes = kind === 'coupe' ? 10 : kind === 'wedge' ? 9 : kind === 'van' ? 6 : 5;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2 + x, twist = kind === 'wedge' ? 0.35 : kind === 'coupe' ? (i % 2 ? 0.2 : -0.2) : 0;
    const wide = kind === 'wedge' ? 0.24 : spokes > 6 ? 0.09 : kind === 'van' ? 0.3 : 0.2;
    const g = new THREE.BoxGeometry(r * wide, r * 0.6, 0.026); g.translate(0, r * 0.37, 0); g.rotateX(-side * 0.08); g.rotateZ(twist);
    s.add(g, SURF.metal, rim, { x, y: r, z: face - side * 0.022, rz: a });
  }
  s.rod(SURF.metal, rim, x, r, face - side * 0.018, r * 0.16, 0.045, { axis: 'z', seg: 14 });
  s.rod(SURF.rubber, DARK, x, r, face + side * 0.006, r * 0.08, 0.006, { axis: 'z', seg: 10 });
}

/** Everything that does not depend on where the car stands or its colour. */
function buildCar(kind: CarKind, o: { on: boolean; hover: boolean; fine: boolean; under?: string; stripe?: number; taxi?: boolean }): { paint: THREE.BufferGeometry; rest: THREE.BufferGeometry } {
  const p = PLANS[kind], half = p.top[0][0], back = -half, { fine } = o, shell = new Shell(p, !o.hover), cab = cabin(shell, p);
  const paint = new Sculpt(), s = new Sculpt(), W = Math.max(...p.wide.map((q) => q[1]));
  const head = o.on ? hdr('#dcebff', 5) : new THREE.Color(0x59606c), tail = o.on ? hdr('#ff0008', 1.25) : new THREE.Color(0x4a070b);
  const lens: Surf = o.on ? SURF.glow : SURF.glass, amber = o.on ? hdr('#ff9a2a', 1.6) : new THREE.Color(0x6b3a10), white = 0xffffff;
  const put = (x0: number, x1: number, v0: number, v1: number, surf: Surf, c: THREE.ColorRepresentation, off = 0.004, nx = 4, nv = 3) => { for (const side of [-1, 1]) s.add(shell.skin(x0, x1, v0, v1, side, off, nx, nv), surf, c, {}, 60); };

  paint.add(shell.body(fine), SURF.paint, white, {}, 34);

  // ---- Cabin
  const [g0, post, g1] = p.glass, van = kind === 'van', wedge = kind === 'wedge';
  for (const side of [-1, 1]) {
    paint.add(cab.side(0, g0, 0, 1, side), SURF.paint, white); paint.add(cab.side(g1, 1, 0, 1, side), SURF.paint, white); paint.add(cab.side(g0, g1, 0.93, 1, side), SURF.paint, white);
    if (g1 > g0) s.add(cab.side(g0, g1, 0, 0.94, side, -0.006), SURF.glass, 0x141a22, {}, 60);
    if (!fine) continue;
    if (!van && !wedge) s.add(cab.side(post - 0.018, post + 0.018, 0, 0.94, side, 0.003), SURF.satin, DARK);
    s.add(cab.side(0.01, Math.max(g1, 0.3), 0, 0.045, side, 0.006), kind === 'sedan' ? SURF.chrome : SURF.rubber, kind === 'sedan' ? CHROME : DARK);
    s.add(cab.side(0.01, 0.98, 0.955, 0.985, side, 0.006), SURF.rubber, DARK);
  }
  paint.add(cab.roof(-1, 1, 0, 1), wedge ? SURF.glass : SURF.paint, wedge ? 0x10141b : white, {}, 50);
  for (const rear of [false, true]) {
    const e = wedge ? 0.97 : 0.92, solid = van && rear ? 0.45 : 0;
    s.add(cab.screen(rear, -e, e, solid, 0.96, -0.004), SURF.glass, 0x141a22, {}, 60);
    paint.add(cab.screen(rear, -1, -e, 0, 1), SURF.paint, white); paint.add(cab.screen(rear, e, 1, 0, 1), SURF.paint, white); paint.add(cab.screen(rear, -e, e, 0.96, 1), SURF.paint, white);
    if (solid) paint.add(cab.screen(rear, -e, e, 0, solid), SURF.paint, white);
    if (fine) { s.add(cab.screen(rear, -e, e, solid, solid + 0.06, 0.003), SURF.rubber, DARK); s.add(cab.screen(rear, -e, e, 0.9, 0.96, 0.002), SURF.rubber, DARK); }
  }
  // Underbody, so nothing shows through the arches
  s.box(SURF.rubber, 0x040405, 0, 0.36, 0, half * 1.78, 0.26, W * 1.18);

  // ---- Wheels
  if (!o.hover) for (const ax of p.axles) for (const side of [-1, 1]) wheel(s, kind, ax, p.wheel, side, shell.at(ax, 4, 1)[2] + 0.005, fine);
  else for (const ax of p.axles) for (const side of [-1, 1]) {
    s.rod(SURF.metal, 0x20242c, ax, 0.2, side * W * 0.72, 0.34, 0.16, { seg: 16, top: 0.4 }); s.rod(SURF.glow, hdr('#6fdcff', 3), ax, 0.115, side * W * 0.72, 0.25, 0.02, { seg: 16 });
  }

  // ---- Seams, sills and mirrors
  if (fine) {
    const lo = 2.4, hi = 7.1;
    for (const x of p.doors) put(x - 0.005, x + 0.005, lo, hi, SURF.rubber, 0x020203, 0.005, 1, 10);
    put(p.doors[0], p.doors[p.doors.length - 1], lo, lo + 0.05, SURF.rubber, 0x020203, 0.0025, 12, 1);
    const [f, r] = [p.axles[0] - shell.arch - 0.06, p.axles[1] + shell.arch + 0.06];
    put(f, r, 1.4, 2.35, SURF.satin, TRIM, 0.012, 12, 2); // Side skirt
    put(p.cabin[0] + (van ? 0.02 : 0.2), p.cabin[0] + (van ? 0.03 : 0.21), 7.3, 9, SURF.rubber, 0x020203, 0.002, 1, 8);
    if (!van) { put(half - 0.24, half - 0.232, 7.2, 9, SURF.rubber, 0x020203, 0.002, 1, 8); if (kind !== 'hatch') put(back + 0.16, back + 0.166, 7.2, 9, SURF.rubber, 0x020203, 0.002, 1, 8); }
    for (let i = 1; i < p.doors.length; i++) for (const side of [-1, 1]) { const q = shell.at(p.doors[i] + 0.17, 5.6, side, 0.008); s.box(kind === 'sedan' ? SURF.chrome : SURF.satin, kind === 'sedan' ? CHROME : TRIM, q[0], q[1], q[2], 0.17, 0.028, 0.026, { r: 0.01 }); }
    for (const side of [-1, 1]) {
      const m = cab.base(p.cabin[0] - 0.22, 1), y = m[1] + 0.1, z = side * (m[2] + 0.13);
      paint.add(new THREE.SphereGeometry(1, 12, 8).scale(0.075, 0.062, 0.105), SURF.paint, white, { x: m[0], y, z });
      s.box(SURF.chrome, 0x9aa4b2, m[0] - 0.066, y, z, 0.012, 0.085, 0.15, { r: 0.006 }); s.box(SURF.satin, TRIM, m[0], y - 0.055, side * (m[2] + 0.04), 0.05, 0.03, 0.13);
    }
    if (!wedge) for (const z of [-0.36, 0.12]) { const t = shell.at(p.cabin[0] + 0.1, LAST, 1); s.box(SURF.rubber, DARK, p.cabin[0] + 0.045, t[1] + 0.018, z + 0.1, 0.02, 0.014, 0.52, { rx: 0, ry: 0.12, r: 0.004 }); }
    if (kind === 'coupe' || kind === 'hatch') { const x = p.axles[0] + 0.05; for (const side of [-1, 1]) for (let i = 0; i < 4; i++) { const q = shell.at(x - i * 0.06, 8.35, side, 0.004); s.box(SURF.rubber, 0x020203, q[0], q[1], q[2], 0.022, 0.008, 0.2, { r: 0.002, rz: 0.12 }); } }
  }

  if (fine) {
    for (const side of [-1, 1]) {
      // Dark lips round the wheel arches
      if (!o.hover) for (const ax of p.axles) {
        const pts: THREE.Vector3[] = []; for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI, x = ax + Math.cos(a) * (shell.arch + 0.012), y = p.wheel + Math.sin(a) * (shell.arch + 0.012); let v = 1.5; while (v < 7 && shell.at(x, v, 1)[1] < y) v += 0.1; pts.push(new THREE.Vector3(x, Math.max(y, 0.2), shell.at(x, v, side)[2] + side * 0.004)); }
        s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.016, 5), SURF.satin, 0x0c0d10);
      }
      // Breather behind the front wheel, small indicator above it
      if (!van) { const x = p.axles[0] - shell.arch - 0.13; s.add(shell.skin(x - 0.09, x + 0.03, 4.0, 5.4, side, 0.003), SURF.rubber, 0x030304, {}, 60); for (let i = 0; i < 3; i++) s.add(shell.skin(x - 0.085, x + 0.025, 4.2 + i * 0.42, 4.36 + i * 0.42, side, 0.016, 2, 1), SURF.satin, 0x3b3f48, {}, 60); }
      s.add(shell.skin(p.axles[0] + 0.02, p.axles[0] - 0.07, 6.05, 6.3, side, 0.007, 2, 1), lens, amber, {}, 60);
      // Crease along the flank that catches the light
      if (kind !== 'van') s.add(shell.skin(p.axles[0] - shell.arch - 0.24, p.axles[1] + shell.arch + 0.08, 5.86, 5.97, side, 0.006, 16, 1), SURF.chrome, 0x8a909a, {}, 60);
      // Light tube under the sill
      if (o.under && !wedge) s.box(SURF.glow, hdr(o.under, 2.6), (p.axles[0] + p.axles[1]) / 2, shell.at(0, 0, 1)[1] + 0.005, side * (W * 0.86), p.axles[0] - p.axles[1] - shell.arch * 2 - 0.2, 0.022, 0.03);
    }
    if (o.stripe !== undefined) for (const side of [-1, 1]) {
      const strip = (x0: number, x1: number, n: number) => s.add(shell.skin(x0, x1, 8.35, 8.86, side, 0.0035, n, 2), SURF.paint, o.stripe!, {}, 60);
      strip(half - 0.1, p.cabin[0] + 0.24, 10); if (kind !== 'hatch') strip(p.cabin[3] - 0.16, back + 0.12, 4); s.add(cab.roof(side * 0.12, side * 0.46, 0.02, 0.98, 0.004), SURF.paint, o.stripe, {}, 60);
    }
    // Glow of the dashboard through the windscreen
    if (o.on) s.add(cab.screen(false, -0.5, 0.02, 0.1, 0.16, 0.001), SURF.glow, hdr('#ff9a4a', 0.55));
    s.limb(SURF.satin, 0x0c0d10, [p.cabin[2] + 0.12, cab.roofY(1), 0], [p.cabin[2] - 0.06, cab.roofY(1) + (kind === 'hatch' ? 0.3 : 0.09), 0], [[0, 0.022, 0.012], [1, 0.006, 0.004]], { seg: 6, smooth: 1 });
  }
  if (o.taxi) {
    s.box(SURF.satin, 0x15171b, p.cabin[1] - 0.35, cab.roofY(0.4) + 0.03, 0, 0.2, 0.05, 0.62, { r: 0.015 }); s.box(SURF.glow, hdr('#ffd257', 2.2), p.cabin[1] - 0.35, cab.roofY(0.4) + 0.11, 0, 0.15, 0.13, 0.54, { r: 0.03 });
    for (let i = 0; i < 18; i++) for (let k = 0; k < 2; k++) { const x = p.doors[0] - i * 0.1; if (x < p.axles[1] + shell.arch + 0.1) break; put(x, x - 0.1, 4.9 + k * 0.4, 5.3 + k * 0.4, SURF.satin, (i + k) % 2 ? 0x0e0f12 : 0xf0ecdf, 0.007, 1, 1); }
  }

  // ---- Front
  const nose = (dx: number, y: number, z: number, w: number, h: number, d: number, surf: Surf, c: THREE.ColorRepresentation, r?: number, rx = 0) => s.box(surf, c, half - dx, y, z, d, h, w, { r, rx });
  const tailEnd = (dx: number, y: number, z: number, w: number, h: number, d: number, surf: Surf, c: THREE.ColorRepresentation, r?: number) => s.box(surf, c, back + dx, y, z, d, h, w, { r });
  const plate = (x: number, y: number) => { s.box(SURF.satin, 0xe9e6d6, x, y, 0, 0.018, 0.13, 0.33, { r: 0.005 }); const f = Math.sign(x); for (let i = 0; i < 4; i++) s.box(SURF.satin, 0x1d5b3c, x + f * 0.01, y - 0.018, -0.105 + i * 0.07, 0.004, 0.06, 0.042, { r: 0.001 }); s.box(SURF.satin, 0x1d5b3c, x + f * 0.01, y + 0.042, 0, 0.004, 0.018, 0.14, { r: 0.001 }); };
  const round = (dx: number, y: number, z: number, r: number, c: THREE.ColorRepresentation, surf: Surf = lens) => { s.rod(SURF.chrome, 0x80868f, half - dx, y, z, r * 1.18, 0.05, { axis: 'x', seg: 18 }); s.rod(surf, c, half - dx + 0.018, y, z, r, 0.03, { axis: 'x', seg: 16 }); };
  if (kind === 'coupe') {
    nose(0.02, 0.36, 0, 0.98, 0.13, 0.08, SURF.rubber, 0x030304, 0.03);
    if (fine) { for (let i = 0; i < 3; i++) nose(-0.015, 0.325 + i * 0.035, 0, 0.94, 0.008, 0.02, SURF.satin, 0x2a2d33); nose(0.16, 0.165, 0, 1.4, 0.022, 0.36, SURF.satin, TRIM, 0.008); }
    put(half - 0.012, half - 0.2, 5.75, 7.0, SURF.rubber, 0x050506, 0.003, 6, 3); put(half - 0.02, half - 0.13, 5.95, 6.8, lens, head, 0.008, 5, 3); put(half - 0.15, half - 0.19, 5.95, 6.8, lens, amber, 0.008, 2, 2);
    for (const z of [-0.62, 0.62]) { nose(0.05, 0.33, z, 0.16, 0.08, 0.06, SURF.rubber, 0x030304, 0.02); if (fine) round(0.03, 0.33, z, 0.032, o.on ? hdr('#ffd98a', 3) : 0x6a6250); }
  } else if (kind === 'sedan' || kind === 'hatch') {
    const y = kind === 'sedan' ? 0.63 : 0.615, w = kind === 'sedan' ? 0.62 : 0.56;
    nose(-0.002, y, 0, w * 2.08, 0.155, 0.05, SURF.rubber, 0x040405, 0.02);
    if (fine) for (let i = 0; i < 5; i++) nose(-0.024, y - 0.05 + i * 0.025, 0, w * 0.86, 0.007, 0.012, kind === 'sedan' ? SURF.chrome : SURF.satin, kind === 'sedan' ? CHROME : 0x25282e, 0.002);
    for (const side of [-1, 1]) {
      if (kind === 'sedan') { nose(-0.022, y, side * 0.45, 0.3, 0.115, 0.02, lens, head, 0.008); if (fine) for (const k of [0.38, 0.52]) nose(-0.032, y, side * k, 0.012, 0.115, 0.01, SURF.chrome, CHROME, 0.002); }
      else { round(-0.012, y, side * 0.44, 0.068, head); if (fine) s.add(new THREE.TorusGeometry(0.074, 0.008, 6, 20).rotateY(Math.PI / 2), SURF.chrome, CHROME, { x: half + 0.04, y, z: side * 0.44 }); round(-0.012, y, side * 0.29, 0.045, o.on ? hdr('#ffdf9a', 2.2) : 0x6a6250); }
      put(half - 0.04, half - 0.17, 5.5, 6.7, lens, amber, 0.006, 3, 2);
    }
    nose(0.01, 0.34, 0, 0.86, 0.1, 0.05, SURF.rubber, 0x030304, 0.02); if (fine) { nose(-0.004, 0.47, 0, 1.3, 0.035, 0.03, SURF.satin, TRIM, 0.01); nose(0.12, 0.2, 0, 1.4, 0.02, 0.26, SURF.satin, TRIM, 0.008); }
  } else if (wedge) {
    put(half - 0.004, half - 0.42, 6.2, 6.75, lens, head, 0.006, 8, 2); nose(-0.004, 0.375, 0, 1.36, 0.022, 0.02, lens, head, 0.004);
    nose(0.05, 0.28, 0, 1.2, 0.08, 0.1, SURF.rubber, 0x030304, 0.02); nose(0.16, 0.16, 0, 1.74, 0.02, 0.4, SURF.satin, TRIM, 0.008);
    for (const side of [-1, 1]) if (fine) for (let i = 0; i < 3; i++) { const q = shell.at(p.axles[1] + 0.72 - i * 0.07, 4.6, side, 0.004); s.box(SURF.rubber, 0x020203, q[0], q[1], q[2], 0.03, 0.2, 0.03, { rz: -0.5, r: 0.004 }); }
    put(p.axles[0] - 0.6, p.axles[1] + 0.6, 2.42, 2.62, SURF.glow, o.under ? hdr(o.under, 3) : hdr('#cfe6ff', 2), 0.006, 14, 1);
  } else {
    nose(0.0, 0.8, 0, 1.4, 0.2, 0.05, SURF.rubber, 0x050506, 0.03);
    for (const side of [-1, 1]) { nose(-0.024, 0.8, side * 0.56, 0.24, 0.15, 0.02, lens, head, 0.03); put(half - 0.05, half - 0.16, 5.2, 6.4, lens, amber, 0.006, 3, 2); }
    if (fine) for (let i = 0; i < 4; i++) nose(-0.02, 0.745 + i * 0.036, 0, 0.74, 0.012, 0.014, SURF.satin, 0x3a3e46, 0.003);
    nose(-0.02, 0.44, 0, 1.62, 0.17, 0.1, SURF.satin, 0x1a1c21, 0.035);
  }

  // ---- Back
  if (kind === 'coupe') {
    tailEnd(-0.002, 0.74, 0, 1.24, 0.15, 0.04, SURF.rubber, 0x070304, 0.02);
    for (const side of [-1, 1]) { tailEnd(-0.02, 0.74, side * 0.42, 0.34, 0.1, 0.02, lens, tail, 0.02); if (fine) { tailEnd(-0.026, 0.74, side * 0.42, 0.34, 0.008, 0.02, SURF.rubber, 0x100203); tailEnd(-0.02, 0.74, side * 0.2, 0.06, 0.1, 0.02, lens, amber, 0.01); } }
    put(back + 0.02, back + 0.15, 5.7, 6.9, lens, tail, 0.006, 4, 2);
  } else if (kind === 'sedan') {
    tailEnd(-0.002, 0.78, 0, 1.36, 0.19, 0.04, SURF.rubber, 0x070304, 0.02);
    for (const side of [-1, 1]) for (const [z, r] of [[0.56, 0.08], [0.355, 0.068]]) { s.rod(SURF.chrome, 0x5a5f68, back - 0.025, 0.78, side * z, r * 1.14, 0.03, { axis: 'x', seg: 20 }); s.rod(lens, tail, back - 0.036, 0.78, side * z, r, 0.02, { axis: 'x', seg: 18 }); s.rod(SURF.rubber, 0x1a0204, back - 0.045, 0.78, side * z, r * 0.42, 0.012, { axis: 'x', seg: 14 }); }
  } else if (kind === 'hatch') {
    for (const side of [-1, 1]) { tailEnd(-0.004, 0.7, side * 0.48, 0.3, 0.16, 0.04, SURF.rubber, 0x070304, 0.02); tailEnd(-0.02, 0.725, side * 0.48, 0.26, 0.07, 0.02, lens, tail, 0.012); tailEnd(-0.02, 0.655, side * 0.48, 0.26, 0.04, 0.02, lens, amber, 0.01); }
    put(p.axles[0] - 0.4, p.axles[1] + 0.4, 3.1, 4.3, SURF.paint, 0x0b0c0e, 0.003, 12, 2); // Two-tone sides
  } else if (wedge) {
    put(back + 0.004, back + 0.34, 6.2, 6.7, lens, tail, 0.006, 8, 2); tailEnd(-0.006, 0.8, 0, 1.52, 0.03, 0.02, lens, tail, 0.004); tailEnd(0.02, 0.66, 0, 1.2, 0.14, 0.08, SURF.rubber, 0x040405, 0.02);
    for (const side of [-1, 1]) s.box(SURF.satin, TRIM, back + 0.3, 1.04, side * 0.72, 0.5, 0.12, 0.025, { rz: 0.1 });
  } else {
    for (const side of [-1, 1]) { tailEnd(-0.006, 0.98, side * 0.76, 0.11, 0.42, 0.04, SURF.rubber, 0x070304, 0.015); tailEnd(-0.022, 1.06, side * 0.76, 0.08, 0.2, 0.02, lens, tail, 0.012); tailEnd(-0.022, 0.86, side * 0.76, 0.08, 0.12, 0.02, lens, amber, 0.012); }
    tailEnd(-0.02, 0.42, 0, 1.66, 0.16, 0.1, SURF.satin, 0x1a1c21, 0.035);
    if (fine) { tailEnd(-0.004, 1.2, 0, 0.012, 1.3, 0.012, SURF.rubber, 0x020203); for (const side of [-1, 1]) { put(0.36, -1.9, 5.05, 5.35, SURF.satin, 0x15171b, 0.006, 6, 1); for (const z of [0.55]) s.rod(SURF.satin, 0x24272e, -0.4, cab.roofY(0.5) + 0.07, side * z, 0.018, 3.2, { axis: 'x', seg: 8 }); } for (let i = 0; i < 4; i++) s.rod(SURF.satin, 0x24272e, 0.9 - i * 0.9, cab.roofY(0.5) + 0.07, 0, 0.016, 1.12, { axis: 'z', seg: 8 }); }
  }
  if (!o.hover && !van) {
    const y = shell.at(back + 0.1, 0, 1)[1] + 0.05;
    tailEnd(0.1, y, 0, 1.06, 0.12, 0.16, SURF.rubber, 0x060607, 0.02); if (fine) for (let i = -2; i <= 2; i++) tailEnd(0.05, y - 0.01, i * 0.16, 0.014, 0.12, 0.2, SURF.satin, TRIM, 0.004);
    for (const side of kind === 'hatch' ? [1] : [-1, 1]) { s.rod(SURF.chrome, 0xb9bfc8, back + 0.03, y + 0.01, side * 0.5, 0.05, 0.16, { axis: 'x', seg: 16 }); s.rod(SURF.rubber, 0x020202, back - 0.052, y + 0.01, side * 0.5, 0.04, 0.006, { axis: 'x', seg: 14 }); }
  }
  if (!o.hover) { plate(back - 0.012, van ? 0.7 : kind === 'coupe' ? 0.57 : wedge ? 0.66 : 0.58); if (fine && !wedge) plate(half + 0.018, kind === 'coupe' ? 0.36 : van ? 0.46 : 0.42); }

  // ---- Wings
  const wing = (x: number, y: number, w: number, chord: number) => {
    const foil: Pt[] = [[0.5, 0], [0.32, 0.055], [-0.1, 0.05], [-0.5, 0.03], [-0.48, 0.01], [-0.1, 0.0], [0.35, -0.015]];
    paint.add(outward(grid([-1, 1].map((e) => foil.map(([a, b]) => [x + a * chord, y + b * chord * 1.6 + a * chord * -0.16, e * w] as V3)), { ring: true, caps: true }), [x, y, 0]), SURF.paint, white, {}, 30);
  };
  if (kind === 'coupe' || kind === 'sedan') {
    const y = kind === 'coupe' ? 1.19 : 1.17, x = back + 0.26, deck = shell.at(x, 8.5, 1)[1];
    wing(x, y, W * 0.86, 0.3);
    for (const side of [-1, 1]) { s.box(SURF.satin, TRIM, x + 0.01, (y + deck) / 2 - 0.01, side * 0.52, 0.13, y - deck + 0.03, 0.022, { rz: -0.12, r: 0.006 }); paint.box(SURF.paint, white, x, y, side * W * 0.86, 0.34, 0.13, 0.018, { rz: -0.08, r: 0.008 }); }
  }
  if (kind === 'hatch') wing(p.cabin[2] - 0.1, p.roof[1] + 0.015, 0.5, 0.26);
  // Shade both halves together, or the wheels would not darken their arches.
  const [a, c] = Sculpt.together([paint, s], { ground: !o.hover });
  return { paint: a, rest: c };
}

const templates = new Map<string, ReturnType<typeof buildCar>>();

/** Adds a car to a batch. At `ry` 0 it points towards -z. */
export function addCar(b: Batcher, mats: Materials, kind: CarKind, x: number, y: number, z: number, ry: number, o: CarOpts) {
  const { l, w } = CAR_SIZE[kind], half = l / 2, on = o.lights !== false, under = o.under && !o.far ? '#' + new THREE.Color(o.under).getHexString() : undefined;
  const key = [kind, on, !!o.hover, !!o.far, under, o.stripe, !!o.taxi].join();
  let t = templates.get(key);
  if (!t) templates.set(key, (t = buildCar(kind, { on, hover: !!o.hover, fine: !o.far, under, stripe: o.stripe, taxi: o.taxi })));
  const base = new THREE.Matrix4().makeRotationY(ry + Math.PI / 2).setPosition(x, y, z);
  const body = t.paint.clone().applyMatrix4(base), c = body.attributes.color as THREE.BufferAttribute, tint = new THREE.Color(o.paint);
  for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * tint.r, c.getY(i) * tint.g, c.getZ(i) * tint.b);
  b.put(mats.model, body);
  b.put(mats.model, t.rest.clone().applyMatrix4(base));

  const pool = (cx: number, pw: number, pd: number, color: THREE.Color) => { const g = new THREE.PlaneGeometry(pw, pd); g.rotateX(-Math.PI / 2); g.translate(cx, 0.03, 0); b.add(mats.halo, g, base, color); };
  if (o.under) pool(0, l * 1.25, w * 1.9, hdr(o.under, 1.6));
  if (on && !o.hover) { pool(half + 2.6, 5.5, 3.4, hdr('#bcd2ff', 0.55)); pool(-half - 0.9, 2.2, 2.6, hdr('#ff2020', 0.6)); }
}

/** A car that can move on its own. */
export function carModel(mats: Materials, kind: CarKind, o: CarOpts): THREE.Group {
  const b = new Batcher();
  addCar(b, mats, kind, 0, 0, 0, 0, o);
  return b.build();
}

/** Parked motorcycle: 2.1 long, 0.6 wide, 1.1 high. Points along -z before `ry`. */
export function motorbike(s: Sculpt, x: number, y: number, z: number, ry: number, paint: number, glow: string) {
  const old = s.base; s.base = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry + Math.PI / 2, 0, 'YXZ')).setPosition(x, y, z).multiply(new THREE.Matrix4().makeRotationX(0.09));
  const r = 0.33;
  for (const [ax, w] of [[0.72, 0.075], [-0.7, 0.115]]) {
    s.add(new THREE.TorusGeometry(r - 0.075, 0.075, 10, 30).scale(1, 1, w / 0.075), SURF.rubber, 0x0d0e10, { x: ax, y: r }); s.rod(SURF.satin, 0x1b1e25, ax, r, 0, r * 0.62, w * 0.9, { axis: 'z', seg: 24 });
    for (const e of [-1, 1]) { s.add(new THREE.TorusGeometry(r * 0.66, 0.009, 5, 28), SURF.glow, hdr(glow, 2.2), { x: ax, y: r, z: e * w * 0.62 }); s.rod(SURF.metal, 0x7b818d, ax, r, e * w * 0.7, 0.05, 0.03, { axis: 'z', seg: 12 }); }
  }
  // One long body: nose, tank, seat, tail
  s.add(outward(grid(([[1.02, 0.52, 0.66, 0.05], [0.86, 0.5, 0.9, 0.15], [0.55, 0.5, 1.02, 0.17], [0.2, 0.42, 0.95, 0.19], [-0.12, 0.42, 0.83, 0.15], [-0.4, 0.55, 0.77, 0.12], [-0.75, 0.68, 0.86, 0.12], [-1.05, 0.82, 0.92, 0.05]] as number[][]).map(([bx, lo, hi, w]) => [[lo, 0.55], [lo + (hi - lo) * 0.45, 1], [lo + (hi - lo) * 0.8, 0.86], [hi, 0.4]].flatMap(([h, k], i, all) => (i < all.length ? [[bx, h, w * k] as V3] : [])).concat([[hi, -0.4], [lo + (hi - lo) * 0.8, -0.86], [lo + (hi - lo) * 0.45, -1], [lo, -0.55]].map(([h, k]) => [bx, h, w * k] as V3))), { ring: true, caps: true }), [0, 0.7, 0]), SURF.paint, paint, {}, 28);
  s.box(SURF.leather, 0x111215, -0.42, 0.82, 0, 0.62, 0.07, 0.24, { r: 0.03, rz: -0.12 }); s.box(SURF.satin, 0x24272f, 0.05, 0.42, 0, 0.62, 0.3, 0.3, { r: 0.05 }); for (let i = 0; i < 5; i++) s.box(SURF.metal, 0x5a606c, 0.05, 0.31 + i * 0.05, 0, 0.5, 0.016, 0.33, { r: 0.004 });
  for (const e of [-1, 1]) {
    s.limb(SURF.metal, 0x8d94a1, [0.72, r, e * 0.12], [0.44, 0.96, e * 0.12], [[0, 0.026, 0.026], [0.55, 0.026, 0.026], [0.56, 0.036, 0.036], [1, 0.036, 0.036]], { seg: 10, smooth: 1 }); s.limb(SURF.metal, 0x3c414b, [-0.7, r, e * 0.15], [-0.05, 0.42, e * 0.13], [[0, 0.04, 0.03], [1, 0.055, 0.03]], { seg: 8, smooth: 1 });
    s.limb(SURF.rubber, 0x0b0c0e, [0.42, 0.99, e * 0.1], [0.3, 0.97, e * 0.34], [[0, 0.016, 0.016], [0.5, 0.016, 0.016], [0.52, 0.021, 0.021], [1, 0.021, 0.021]], { seg: 8, smooth: 1 }); s.box(SURF.glow, hdr(glow, 2), 0.02, 0.6, e * 0.193, 0.5, 0.014, 0.01, { rz: 0.1 });
    s.limb(SURF.chrome, 0xa6acb8, [0.0, 0.3, e * 0.17], [-0.92, 0.46, e * 0.19], [[0, 0.03, 0.03], [0.4, 0.035, 0.035], [0.45, 0.055, 0.055], [1, 0.045, 0.045]], { seg: 12, smooth: 1 });
  }
  s.box(SURF.glass, 0x1a222e, 0.7, 1.05, 0, 0.26, 0.2, 0.22, { r: 0.05, rz: 0.75 }); s.box(SURF.glow, hdr('#e2ecff', 2.2), 1.015, 0.62, 0, 0.03, 0.03, 0.09); s.box(SURF.glow, hdr('#ff1420', 2.4), -1.05, 0.88, 0, 0.03, 0.03, 0.09); s.box(SURF.glow, hdr('#ffb45e', 1.4), 0.4, 1.0, 0, 0.05, 0.03, 0.1);
  s.limb(SURF.metal, 0x5a606c, [-0.1, 0.3, -0.12], [-0.2, 0.0, -0.34], [[0, 0.014, 0.014], [1, 0.014, 0.014]], { seg: 6, smooth: 1 });
  s.base = old; s.bake();
}
