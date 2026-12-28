import * as THREE from 'three';
import { WHITE, along, around, bank, bar, bent, bolts, cap, hang, inside, iron, lettering, old, rope, shade, sheet, snowLine, solidsAt, spun, stand, turnTo, warning, wobble, block, type Paint, type Solid } from './forge';
import { icicles } from './alpine';
import { hdr } from './materials';
import { seeded } from './random';
import { SURF, Sculpt, grid, outward, profile, type Place, type V3 } from './sculpt';

/**
 * An old power station in the snow: built in the seventies in concrete, grey-green enamel and porcelain, taken over by Orison.
 * Every part stands on y 0 with its middle at `x`, `z`. The side people work at looks towards -z before `ry`, as in army.ts;
 * wall, gate and hall look outwards to +z, the way they stand in the valley. `SOLIDS` are the boxes at `ry` 0. Parts with a
 * length have a function for theirs (`wallSolids`, `pipeSolids` ...). Lamps, panes and tips for arcs are positions only.
 */
const ENAMEL = 0x7d9686, DEEP = 0x3f5549, CONC = 0xa3a6a6, BROWN = 0x5e2c17, CREAM = 0xd2d3c8, STEEL = 0x5d6265, DARK = 0x1a1c1e, ALU = 0xa4abb2, COPPER = 0xb2602f, YELLOW = 0xc4900c, ORISON = 0xcdd6e2, SOOT = 0x0c0b0b;
const P = old(0.26), WORN = old(0.55), RUST = old(0.88), Q = Math.PI / 2;
/** Boxes of a part drawn looking at +z and then turned round. */
const faced = (list: Solid[]) => solidsAt(list, 0, 0, Math.PI);

// ---- Shared pieces -------------------------------------------------------------------------------------------------
/** Porcelain with its skirts, from `a` to `b`, with metal at both ends. */
function skirts(s: Sculpt, a: V3, b: V3, n: number, core: number, r: number, c: Paint = BROWN, seg = 14) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), p = len / n, pts: [number, number][] = [[core, 0]], m = along(a, b);
  for (let i = 0; i < n; i++) { const y = i * p, q = i % 2 ? core + (r - core) * 0.74 : r; pts.push([core, y + p * 0.14], [q, y + p * 0.26], [q * 0.985, y + p * 0.4], [core * 1.05, y + p * 0.92]); }
  s.add(spun([...pts, [core, len]], seg), SURF.porcelain, c, m, 50);
  s.add(spun([[0.001, -0.05], [core * 1.35, -0.05], [core * 1.35, 0.03], [core, 0.05]], 12), SURF.metal, 0x6d7276, m, 40); s.add(spun([[core, len - 0.05], [core * 1.3, len - 0.03], [core * 1.3, len + 0.045], [0.001, len + 0.06]], 12), SURF.metal, 0x6d7276, m, 40);
}
/** Round instrument looking at +z: `turn` is where the needle stands, 0 to 1. */
function dial(s: Sculpt, x: number, y: number, z: number, r: number, turn: number, lit = false) {
  s.add(spun([[0.001, 0], [r * 1.14, 0], [r * 1.16, 0.03], [r * 1.02, 0.05], [r, 0.03]], 18), SURF.satin, DARK, turnTo(x, y, z, 'z'), 34); s.add(new THREE.CircleGeometry(r, 18), lit ? SURF.lens : SURF.paint, lit ? 0xf2dfae : 0xd8d6c8, { x, y, z: z + 0.031 });
  for (let i = 0; i < 7; i++) { const a = -0.7 + (i / 6) * (Math.PI + 1.4); s.add(new THREE.PlaneGeometry(r * 0.2, r * 0.05), SURF.satin, i > 4 ? 0xb0261c : DARK, { x: x + Math.cos(a) * r * 0.8, y: y + Math.sin(a) * r * 0.8, z: z + 0.033, rz: a }); }
  const a = Math.PI + 0.7 - turn * (Math.PI + 1.4); s.add(new THREE.PlaneGeometry(r * 0.95, r * 0.055), SURF.satin, 0x14130f, { x: x + Math.cos(a) * r * 0.32, y: y + Math.sin(a) * r * 0.32, z: z + 0.036, rz: a }); s.rod(SURF.metal, 0x8a8f94, x, y, z + 0.036, r * 0.1, 0.012, { axis: 'z', seg: 8 });
}
/** Handwheel looking at +z of its place. */
function wheel(s: Sculpt, at: Place, r: number, c: Paint = 0x8f1d14) { inside(s, at, () => { s.add(new THREE.TorusGeometry(r, r * 0.09, 6, 18), P, c); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; bar(s, P, c, [0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], r * 0.07, r * 0.07, 5); } s.rod(SURF.metal, STEEL, 0, 0, -0.05, r * 0.13, 0.14, { axis: 'z', seg: 8 }); }); }
/** Flange with its ring of bolts, across a pipe. */
function flange(s: Sculpt, x: number, y: number, z: number, r: number, axis: 'x' | 'y' | 'z', c: Paint = STEEL, t = 0.05) { s.rod(P, c, x, y, z, r, t, { axis, seg: 16 }); const n = 8; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, u = Math.cos(a) * r * 0.84, v = Math.sin(a) * r * 0.84; s.rod(SURF.metal, 0x4b4640, ...(axis === 'x' ? [x, y + u, z + v] : axis === 'y' ? [x + u, y, z + v] : [x + u, y + v, z]) as V3, r * 0.07, t + 0.05, { axis, seg: 5 }); } }
/** Pipe railing through points, with a post at every point and at most 1.5 m apart. */
function railing(s: Sculpt, pts: V3[], c: Paint = YELLOW, h = 1.02) {
  for (let k = 0; k < pts.length - 1; k++) {
    const [a, b] = [pts[k], pts[k + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.5)), at = (t: number, y: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + y, a[2] + (b[2] - a[2]) * t];
    for (let i = k ? 1 : 0; i <= n; i++) { bar(s, P, c, at(i / n, 0), at(i / n, h), 0.02, 0.02, 6); const f = at(i / n, 0.01); s.box(P, c, ...f, 0.1, 0.02, 0.1, { r: 0.004 }); }
    for (const y of [h, h * 0.52]) bar(s, P, c, at(0, y), at(1, y), y === h ? 0.024 : 0.017, undefined, 7);
  }
}
/** Ladder looking at +z of its place, from y0 up to y1. `cage` puts hoops round it. */
function ladder(s: Sculpt, at: Place, y0: number, y1: number, o: { w?: number; c?: Paint; cage?: boolean } = {}) {
  const w = o.w ?? 0.46, c = o.c ?? YELLOW; inside(s, at, () => {
    for (const e of [-1, 1]) { bar(s, P, c, [(e * w) / 2, y0, 0], [(e * w) / 2, y1 + 0.9, 0], 0.022, 0.022, 6); bar(s, P, c, [(e * w) / 2, y1 + 0.9, 0], [(e * w) / 2, y1 + 0.9, -0.3], 0.022, 0.022, 6); }
    for (let y = y0 + 0.28; y < y1 + 0.05; y += 0.29) s.rod(P, shade(c, 0.8), 0, y, 0, 0.014, w, { axis: 'x', seg: 6 });
    if (o.cage) { for (let y = y0 + 2.3; y < y1 + 0.9; y += 0.8) s.add(new THREE.TorusGeometry(0.36, 0.014, 4, 14, Math.PI).rotateX(Q), P, c, { y, z: 0 }); for (const a of [0.5, 1.57, 2.64]) bar(s, P, c, [Math.cos(a) * 0.36, y0 + 2.3, Math.sin(a) * 0.36], [Math.cos(a) * 0.36, y1 + 0.9, Math.sin(a) * 0.36], 0.01, 0.01, 4); }
  });
}
/** Steel door with hinges, handle and a louvre, looking at +z. Its middle at `x`, `y`. */
function hatch(s: Sculpt, x: number, y: number, z: number, w: number, h: number, c: Paint, o: { vent?: boolean; flip?: boolean } = {}) {
  const e = o.flip ? -1 : 1; s.box(SURF.satin, shade(c, 0.35), x, y, z, w + 0.03, h + 0.03, 0.012, { r: 0.003 }); s.box(P, c, x, y, z + 0.014, w, h, 0.026, { r: 0.008 });
  for (const k of [-0.36, 0.36]) s.rod(SURF.metal, STEEL, x - (e * w) / 2, y + k * h, z + 0.026, 0.013, 0.09, { seg: 7 });
  s.box(SURF.metal, 0x8b9196, x + e * w * 0.4, y, z + 0.036, 0.035, 0.15, 0.02, { r: 0.006 }); s.box(SURF.satin, DARK, x + e * w * 0.4, y + 0.02, z + 0.052, 0.022, 0.09, 0.02, { r: 0.006 });
  if (o.vent) for (const g of [-1, 1]) for (let i = 0; i < 5; i++) s.box(SURF.satin, shade(c, 0.6), x, y + g * h * 0.34 + (i - 2) * 0.032, z + 0.03, w * 0.55, 0.012, 0.022, { rx: 0.6, r: 0.002 });
}
/** Lamp behind a wire cage on a wall, looking at +z. The light itself comes from the map. */
function bulkhead(s: Sculpt, at: Place, warm = true) { inside(s, at, () => { s.box(P, DEEP, 0, 0, 0.03, 0.2, 0.28, 0.06, { r: 0.015 }); s.add(new THREE.SphereGeometry(1, 12, 8).scale(0.075, 0.115, 0.07), SURF.glow, hdr(warm ? '#ffc67a' : '#cfe4ff', 3.2), { z: 0.075 }); for (const y of [-0.06, 0.06]) s.add(new THREE.TorusGeometry(0.095, 0.007, 4, 10, Math.PI).rotateX(Q), SURF.metal, STEEL, { y, z: 0.05 }); s.add(new THREE.TorusGeometry(0.135, 0.007, 4, 12, Math.PI).rotateZ(-Q).rotateY(-Q), SURF.metal, STEEL, { z: 0.05 }); }); }
const lampDot = (s: Sculpt, x: number, y: number, z: number, c: string | null, r = 0.016) => { s.rod(SURF.satin, DARK, x, y, z, r * 1.5, 0.02, { axis: 'z', seg: 10 }); s.ball(c ? SURF.glow : SURF.lens, c ? hdr(c, 3) : 0x3a1410, x, y, z + 0.012, r, r, r * 0.7, 8); };
/** Trodden stones between kerbs. */
function gravel(s: Sculpt, w: number, d: number, y: number, seed: number) {
  const r = seeded(seed), nx = Math.round(w / 0.17), nz = Math.round(d / 0.17), rows: V3[][] = []; for (let i = 0; i <= nx; i++) rows.push(Array.from({ length: nz + 1 }, (_, j): V3 => [(i / nx - 0.5) * w + (r() - 0.5) * 0.1, y + (r() - 0.5) * 0.07, (j / nz - 0.5) * d + (r() - 0.5) * 0.1]));
  s.add(outward(grid(rows), [0, -5, 0]), SURF.rock, 0x7b7f86, {}, 8);
}

// ---- 1. Machines ---------------------------------------------------------------------------------------------------
/** Tips of the bushings, for arcs and cables, at `ry` 0. */
export const TIPS: Record<string, V3[]> = { transformer: [[0.62, 3.95, -0.4], [0, 3.95, -0.4], [-0.62, 3.95, -0.4]], breaker: [-1.1, 0, 1.1].flatMap((x) => [-1, 1].map((e): V3 => [x, 3.45, e * 1.05])) };

/** Oil-cooled, humming, 3 wide and 4 deep with its gravel pit. `burnt` is how it looks after it has gone off. */
export function transformer(s: Sculpt, x: number, z: number, ry: number, o: { burnt?: boolean; no?: number } = {}) {
  stand(s, x, z, ry + Math.PI, () => {
    const b = !!o.burnt, c = b ? 0x34312e : ENAMEL, p = b ? RUST : P, d = shade(c, 0.72), M = SURF.metal;
    for (const e of [-1, 1]) { s.box(SURF.poured, CONC, e * 1.5, 0.12, 0, 0.18, 0.24, 4.18, { r: 0.02 }); s.box(SURF.poured, CONC, 0, 0.12, e * 2, 2.84, 0.24, 0.18, { r: 0.02 }); }
    gravel(s, 2.9, 3.9, 0.12, 3); s.box(SURF.poured, CONC, 0, 0.22, 0, 1.7, 0.3, 2.9, { r: 0.03 });
    for (const e of [-1, 1]) { iron(s, WORN, STEEL, [e * 0.55, 0.43, -1.4], [e * 0.55, 0.43, 1.4], 0.12, 'I', [0, 1, 0]); for (const k of [-0.9, 0.9]) s.rod(WORN, STEEL, e * 0.55, 0.5, k, 0.1, 0.12, { axis: 'x', seg: 14 }); }
    // Tank, its bolted lid and the bands that stiffen it
    s.box(p, c, 0, 1.38, 0, 1.44, 1.7, 2.3, { r: 0.05 }); s.box(p, d, 0, 0.55, 0, 1.56, 0.1, 2.42, { r: 0.02 }); s.box(p, c, 0, 2.25, 0, 1.64, 0.09, 2.5, { r: 0.015 }); s.box(p, c, 0, 2.33, 0, 1.4, 0.1, 2.24, { r: 0.04 });
    for (const y of [1.02, 1.78]) { s.box(p, d, 0, y, 0, 1.54, 0.1, 2.4, { r: 0.02 }); s.box(p, shade(d, 0.8), 0, y + 0.055, 0, 1.56, 0.02, 2.42, { r: 0.005 }); }
    for (const e of [-1, 1]) for (const k of [-0.6, 0, 0.6]) s.box(p, d, k, 1.4, e * 1.17, 0.08, 1.6, 0.08, { r: 0.012 });
    const rim: V3[] = []; for (let i = 0; i < 11; i++) for (const e of [-1, 1]) rim.push([e * 0.77, 2.3, -1.15 + i * 0.23]); for (let i = 0; i < 7; i++) for (const e of [-1, 1]) rim.push([-0.6 + i * 0.2, 2.3, e * 1.2]); bolts(s, rim, 'y', 0.02);
    for (const e of [-1, 1]) for (const k of [-0.95, 0.95]) { s.box(p, d, e * 0.6, 2.42, k, 0.05, 0.2, 0.18, { r: 0.012 }); s.add(new THREE.TorusGeometry(0.05, 0.015, 5, 10), M, STEEL, { x: e * 0.6, y: 2.56, z: k, ry: Q }); }
    // Radiators: banks of pressed fins between two headers
    for (const e of [-1, 1]) for (const bz of [-0.58, 0.58]) {
      for (const y of [0.68, 2.02]) { s.rod(p, c, e * 1.06, y, bz, 0.07, 1.02, { axis: 'z', seg: 12 }); for (const k of [-0.51, 0.51]) s.rod(p, d, e * 1.06, y, bz + k, 0.09, 0.03, { axis: 'z', seg: 12 }); s.rod(p, c, e * 0.88, y, bz, 0.055, 0.36, { axis: 'x', seg: 10 }); flange(s, e * 0.84, y, bz, 0.1, 'x', d, 0.05); if (y > 1) wheel(s, { x: e * 0.9, y: y + 0.13, z: bz, rx: -Q }, 0.07); }
      for (let i = 0; i < 9; i++) { const fz = bz - 0.46 + i * 0.115, lean = b ? Math.sin(i * 2.7 + bz * 9) * 0.05 : 0; s.box(p, c, e * 1.1, 1.35, fz, 0.52, 1.56, 0.022, { r: 0.01, ry: lean }); for (const k of [-0.17, 0, 0.17]) s.add(new THREE.CylinderGeometry(0.028, 0.028, 1.5, 6).scale(1.7, 1, 1), p, c, { x: e * 1.1 + k, y: 1.35, z: fz }); }
      for (const y of [0.95, 1.72]) s.box(p, d, e * 1.375, y, bz, 0.025, 0.05, 0.98, { r: 0.006 });
      // One fan per bank on the near side
      if (e > 0) { s.add(spun([[0.33, 0], [0.37, 0], [0.37, 0.12], [0.33, 0.12], [0.33, 0]], 24), p, d, turnTo(1.38, 1.35, bz, 'x'), 40); for (const r of [0.11, 0.2, 0.28]) s.add(new THREE.TorusGeometry(r, 0.006, 4, 20), M, STEEL, { x: 1.505, y: 1.35, z: bz, ry: Q }); for (let i = 0; i < 6; i++) { const a = i * 1.047; bar(s, M, STEEL, [1.5, 1.35, bz], [1.5, 1.35 + Math.sin(a) * 0.34, bz + Math.cos(a) * 0.34], 0.006, 0.006, 4); s.add(new THREE.BoxGeometry(0.012, 0.13, 0.22).translate(0, 0, 0.19).rotateZ(0.5), p, DARK, { x: 1.43, y: 1.35, z: bz, rx: a + 0.4 }); } s.rod(p, d, 1.43, 1.35, bz, 0.08, 0.12, { axis: 'x', seg: 10 }); }
    }
    // Oil tank on its stand, with the pipe down to the lid
    s.add(spun([[0.001, -1.12], [0.17, -1.1], [0.27, -1.05], [0.3, -0.98], [0.3, 0.98], [0.27, 1.05], [0.17, 1.1], [0.001, 1.12]], 22), p, c, turnTo(0, 3.06, -0.78, 'x'), 34); for (const e of [-1, 1]) { s.add(new THREE.TorusGeometry(0.305, 0.018, 5, 22), p, d, { x: e * 0.62, y: 3.06, z: -0.78, ry: Q }); for (const k of [-0.24, 0.24]) iron(s, p, d, [e * 0.62, 2.36, -0.78 + k * 1.5], [e * 0.62, 2.86, -0.78 + k], 0.08, 'L'); s.box(p, d, e * 0.62, 2.82, -0.78, 0.09, 0.07, 0.5, { r: 0.01 }); }
    rope(s, p, d, [[0.25, 2.8, -0.7], [0.25, 2.66, -0.66], [0.25, 2.58, -0.45], [0.25, 2.42, -0.2], [0.25, 2.34, -0.1]], 0.045, 0.08, 9); s.box(p, 0x86877a, 0.25, 2.6, -0.5, 0.17, 0.16, 0.2, { r: 0.02 }); inside(s, { x: 1.115, y: 3.06, z: -0.78, ry: Q }, () => dial(s, 0, 0, 0, 0.12, 0.6));
    // Breather with its blue crystals, and the vent that bursts first
    rope(s, p, d, [[-1.0, 2.9, -0.62], [-1.0, 2.7, -0.45], [-0.96, 2.2, -0.2], [-0.94, 1.7, -0.02]], 0.02, 0.1, 6); s.rod(SURF.lens, 0x2c5fa8, -0.94, 1.55, 0, 0.055, 0.22, { seg: 12 }); for (const y of [1.43, 1.67]) s.rod(M, STEEL, -0.94, y, 0, 0.066, 0.03, { seg: 12 });
    rope(s, p, c, [[0.5, 2.36, -0.2], [0.5, 2.8, -0.2], [0.5, 3.1, -0.16], [0.52, 3.24, 0.05], [0.54, 3.2, 0.24]], 0.095, 0.08, 12); inside(s, { x: 0.545, y: 3.18, z: 0.3, rx: 0.2 }, () => flange(s, 0, 0, 0, 0.14, 'z', d));
    // Bushings: three tall brown ones, four short white ones
    for (const [i, k] of [-1, 0, 1].entries()) { const gone = b && i === 1, a: V3 = [k * 0.42, 2.62, 0.4], q: V3 = [k * 0.6, gone ? 2.95 : 3.72, 0.4]; s.rod(p, c, k * 0.4, 2.48, 0.4, 0.17, 0.26, { seg: 16 }); flange(s, k * 0.41, 2.61, 0.4, 0.2, 'y', d, 0.04); skirts(s, a, q, gone ? 4 : 13, 0.075, 0.165, BROWN, 16); if (!gone) { s.add(spun([[0.07, 0], [0.1, 0.04], [0.1, 0.13], [0.05, 0.17], [0.02, 0.17], [0.02, 0.26], [0.001, 0.26]], 14), M, ALU, along(q, [k * 0.62, 3.95, 0.4]), 40); } }
    for (let i = 0; i < 4; i++) { const k = -0.45 + i * 0.3; skirts(s, [k, 2.4, 0.95], [k, 2.68, 0.98], 4, 0.035, 0.07, CREAM, 10); s.box(SURF.metal, COPPER, k, 2.78, 0.98, 0.05, 0.12, 0.014, { r: 0.003 }); }
    // The working side: cabinet, gauges, plates, valve
    s.box(p, c, 0.32, 1.32, 1.36, 0.62, 0.92, 0.28, { r: 0.02 }); s.box(p, d, 0.32, 1.8, 1.38, 0.68, 0.04, 0.36, { r: 0.01 }); hatch(s, 0.32, 1.3, 1.5, 0.54, 0.82, c, { vent: true }); for (const k of [0.12, 0.3, 0.48]) rope(s, p, DARK, [[k, 0.88, 1.36], [k, 0.62, 1.34], [k - 0.05, 0.42, 1.42], [k - 0.05, 0.18, 1.44]], 0.022, 0.1, 6);
    for (const [k, t] of [[-0.5, 0.35], [-0.26, 0.66]]) { dial(s, k, 1.56, 1.22, 0.085, t, !b); rope(s, SURF.metal, STEEL, [[k, 1.62, 1.22], [k, 1.86, 1.23], [k + 0.03, 2.2, 1.24], [k + 0.05, 2.34, 1.1]], 0.008, 0.12, 5); }
    if (!b) warning(s, { x: -0.38, y: 1.2, z: 1.225 }, 0.52, '高圧危険', 'HIGH VOLTAGE'); s.box(M, 0x9a9f9f, -0.38, 0.86, 1.22, 0.3, 0.2, 0.01, { r: 0.003 }); for (let i = 0; i < 4; i++) s.box(SURF.satin, 0x25282a, -0.38, 0.92 - i * 0.035, 1.227, 0.24, 0.008, 0.003);
    s.rod(p, d, -0.6, 0.62, 1.28, 0.05, 0.24, { axis: 'z', seg: 10 }); flange(s, -0.6, 0.62, 1.32, 0.09, 'z', d); wheel(s, { x: -0.6, y: 0.78, z: 1.28, rx: -Q }, 0.09);
    inside(s, { z: -1.21, ry: Math.PI }, () => { if (!b) lettering(s, `${o.no ?? 2}号主変圧器`, 0.24, CREAM, { x: 0, y: 1.42, z: 0.016 }, { jp: true, weight: 800 }); });
    if (!b) { cap(s, 0, 2.38, -0.75, 1.3, 0.72, 0.13, 4); cap(s, 0.05, 2.38, 0.05, 1.2, 0.4, 0.07, 8); for (const e of [-1, 1]) for (const k of [-0.58, 0.58]) cap(s, e * 1.1, 2.12, k, 0.56, 1.05, 0.1, k > 0 ? 5 + e : 9 + e); snowLine(s, [-1.08, 3.06, -0.78], [1.08, 3.06, -0.78], 0.29, 0.1, 6); cap(s, 0.32, 1.82, 1.4, 0.66, 0.34, 0.07, 2); bank(s, -1.25, 1.75, 0.5, 0.42, 0.24); bank(s, 1.2, -1.7, 0.55, 0.4, 0.26); }
  });
}

/** Steam turbine and generator in one line along z, on a chest-high block 3.2 by 12. The steam comes in at the -z end. */
export function turbineSet(s: Sculpt, x: number, z: number, ry: number, o: { no?: number } = {}) {
  stand(s, x, z, ry, () => {
    const Y = 1.75, T = 0.85, M = SURF.metal, G = ENAMEL, D = shade(G, 0.7), round = (pts: [number, number][], z0: number, c: Paint = G, seg = 28, y = Y, sf = P) => s.add(spun(pts, seg), sf, c, turnTo(0, y, z0, 'z'), 34);
    /** Row of studs with tall nuts along both edges of a joint. */
    const studs = (hx: number, z0: number, z1: number, n: number, y = Y) => { for (const e of [-1, 1]) for (let i = 0; i < n; i++) s.rod(M, 0x57534c, e * hx, y, z0 + ((z1 - z0) * i) / (n - 1), 0.03, 0.26, { seg: 6 }); };
    s.box(SURF.poured, CONC, 0, T / 2, 0, 3.1, T, 11.9, { r: 0.05 }); s.box(SURF.poured, shade(CONC, 0.8), 0, 0.09, 0, 3.2, 0.18, 12, { r: 0.03 }); s.box(P, shade(G, 0.6), 0, T + 0.012, 0, 2.86, 0.03, 11.6, { r: 0.008 });
    for (const e of [-1, 1]) { s.box(P, YELLOW, e * 1.5, T, 0, 0.12, 0.06, 11.9, { r: 0.012 }); for (let i = 0; i < 7; i++) if (i !== 3) { const k = -5 + i * 1.67; s.box(SURF.satin, shade(DEEP, 0.7), e * 1.555, 0.5, k, 0.02, 0.36, 0.86, { r: 0.006 }); for (let j = 0; j < 6; j++) s.box(P, D, e * 1.572, 0.37 + j * 0.05, k, 0.03, 0.016, 0.8, { rz: e * 0.6, r: 0.003 }); } }
    // Governor end
    s.add(block([[-0.62, T, -5.75], [0.62, T, -5.75], [0.62, T, -4.75], [-0.62, T, -4.75], [-0.5, 1.95, -5.6], [0.5, 1.95, -5.6], [0.5, 1.95, -4.75], [-0.5, 1.95, -4.75]], 0.05), P, G); s.box(P, D, 0, 1.99, -5.18, 1.08, 0.07, 0.92, { r: 0.02 }); inside(s, { z: -5.7, y: 1.5, ry: Math.PI, rx: -0.13 }, () => { dial(s, -0.28, 0.12, 0, 0.13, 0.7, true); dial(s, 0.05, 0.12, 0, 0.13, 0.42, true); dial(s, 0.34, 0.12, 0, 0.09, 0.2, true); wheel(s, { y: -0.3, z: 0.14 }, 0.19); });
    round([[0.16, 0], [0.16, 0.3]], -4.85, 0x8a8f94, 16, Y, SURF.steel); s.rod(P, D, 0.22, 2.2, -5.2, 0.13, 0.36, { seg: 14 }); s.ball(M, STEEL, 0.22, 2.4, -5.2, 0.12, 0.07);
    // High pressure
    round([[0.2, 0], [0.4, 0.02], [0.42, 0.14], [0.58, 0.24], [0.66, 0.36], [0.66, 1.22], [0.56, 1.42], [0.4, 1.5], [0.38, 1.68], [0.2, 1.7]], -4.65); s.box(P, D, 0, Y, -3.83, 1.6, 0.15, 1.2, { r: 0.02 }); studs(0.71, -4.33, -3.35, 7); for (const k of [-4.1, -3.6]) round([[0.65, 0], [0.7, 0.02], [0.7, 0.1], [0.65, 0.12]], k, D);
    s.add(block([[-0.62, T, -4.4], [0.62, T, -4.4], [0.62, T, -3.2], [-0.62, T, -3.2], [-0.4, 1.4, -4.2], [0.4, 1.4, -4.2], [0.4, 1.4, -3.4], [-0.4, 1.4, -3.4]], 0.04), P, D);
    s.box(P, G, 0, 2.46, -4.02, 1.0, 0.28, 0.42, { r: 0.05 }); for (const k of [-0.32, 0, 0.32]) { s.rod(P, D, k, 2.65, -4.02, 0.09, 0.12, { seg: 12 }); s.add(spun(Array.from({ length: 13 }, (_, i): [number, number] => [i % 2 ? 0.075 : 0.052, i * 0.017]), 10), M, 0x7a5a34, { x: k, y: 2.7, z: -4.02 }, 60); s.rod(M, STEEL, k, 2.93, -4.02, 0.06, 0.03, { seg: 10 }); } bar(s, M, STEEL, [-0.45, 2.97, -4.02], [0.45, 2.97, -4.02], 0.018);
    // Low pressure: a half drum on a square chest
    const arch = (r: number, w: number, z0: number, c: Paint) => s.add(profile([...Array.from({ length: 19 }, (_, i): [number, number] => [Math.cos((i / 18) * Math.PI) * r, Math.sin((i / 18) * Math.PI) * r]), [-r, -0.1], [r, -0.1]], w, { front: true, bevel: 0.02, round: 0.01 }), P, c, { y: Y + 0.02, z: z0 }, 24);
    s.box(P, G, 0, 1.3, -1.1, 2.3, 0.92, 2.7, { r: 0.05 }); arch(1.04, 2.5, -1.1, G); for (const k of [-2.32, -1.7, -1.1, -0.5, 0.12]) arch(1.1, 0.07, k, D); s.box(P, D, 0, Y, -1.1, 2.56, 0.16, 2.84, { r: 0.02 }); studs(1.2, -2.42, 0.22, 13); for (const e of [-1, 1]) for (const k of [-2.0, -1.1, -0.2]) s.box(P, D, e * 1.18, 1.26, k, 0.07, 0.8, 0.09, { r: 0.012 });
    s.rod(P, D, 0, 2.86, -0.35, 0.24, 0.14, { seg: 18 }); flange(s, 0, 2.94, -0.35, 0.29, 'y', D); s.rod(M, ALU, 0, 2.975, -0.35, 0.2, 0.02, { seg: 18 }); inside(s, { x: 1.16, y: 1.32, z: -1.55, ry: Q }, () => { flange(s, 0, 0, 0.02, 0.25, 'z', D); s.box(M, STEEL, 0, 0, 0.09, 0.2, 0.03, 0.03); });
    // Steam pipes: over the top, and up through the floor on both sides
    rope(s, P, 0x9aa19e, [[0, 2.3, -3.45], [0, 2.7, -3.45], [0, 3.0, -3.2], [0, 3.1, -2.7], [0, 3.02, -2.15], [0, 2.7, -1.95]], 0.2, 0.09, 16); flange(s, 0, 2.44, -3.45, 0.29, 'y', D); s.rod(P, D, 0, 2.76, -1.95, 0.27, 0.14, { seg: 18 }); for (const [k, y, a] of [[-3.05, 3.05, 0.55], [-2.4, 3.075, -0.35]]) s.add(new THREE.TorusGeometry(0.205, 0.015, 5, 18), M, ALU, { y, z: k, rx: a });
    for (const e of [-1, 1]) { rope(s, M, ALU, [[e * 1.18, T, -4.02], [e * 1.18, 1.5, -4.02], [e * 1.18, 2.1, -4.02], [e * 1.05, 2.42, -4.02], [e * 0.75, 2.47, -4.02], [e * 0.45, 2.47, -4.02]], 0.12, 0.09, 13); for (const y of [1.1, 1.55, 2.0]) s.add(new THREE.TorusGeometry(0.123, 0.01, 4, 14).rotateX(Q), M, 0x70767b, { x: e * 1.18, y, z: -4.02 }); flange(s, e * 1.18, T + 0.05, -4.02, 0.2, 'y', D); flange(s, e * 0.6, 2.47, -4.02, 0.18, 'x', D); }
    // Coupling and bearings
    for (const [a, c] of [[0.24, 0.9], [4.72, 0.55]]) { s.add(block([[-0.55, T, a], [0.55, T, a], [0.55, T, a + c], [-0.55, T, a + c], [-0.4, Y, a + 0.06], [0.4, Y, a + 0.06], [0.4, Y, a + c - 0.06], [-0.4, Y, a + c - 0.06]], 0.03), P, D); } round([[0.36, 0], [0.4, 0.03], [0.4, 0.7], [0.36, 0.73]], 0.36, YELLOW, 20); s.box(P, YELLOW, 0, Y, 0.72, 0.9, 0.06, 0.7, { r: 0.01 }); for (const e of [-1, 1]) lettering(s, '回転注意', 0.12, 0x14130f, { x: e * 0.36, y: Y + 0.2, z: 0.72, ry: e * Q, rx: -0.5 }, { jp: true, weight: 800, max: 0.6 });
    // Generator: a ribbed frame with louvres, coolers low on both sides
    const oct = (k: number): [number, number][] => [[-1.0 * k, T], [1.0 * k, T], [1.06 * k, 1.35], [1.04 * k, 2.2], [0.72 * k, 2.68 * (0.4 + 0.6 * k)], [-0.72 * k, 2.68 * (0.4 + 0.6 * k)], [-1.04 * k, 2.2], [-1.06 * k, 1.35]];
    s.add(profile(oct(1), 3.3, { front: true, bevel: 0.04, round: 0.22 }), P, G, { z: 2.95 }, 26); for (let i = 0; i < 7; i++) s.add(profile(oct(1.045), 0.07, { front: true, bevel: 0.012, round: 0.22 }), P, D, { z: 1.32 + i * 0.543 }, 26);
    for (const e of [-1, 1]) {
      for (const i of [1, 2, 3, 4]) { const k = 1.32 + i * 0.543 + 0.27; for (let j = 0; j < 7; j++) s.box(SURF.satin, shade(G, 0.32), e * 1.065, 1.55 + j * 0.075, k, 0.03, 0.03, 0.36, { rz: e * 0.5, r: 0.004 }); }
      inside(s, { x: e * 1.08, y: 2.18, z: 2.95, ry: e * Q, rx: 0 }, () => { s.box(SURF.satin, 0x1f4fa8, 0, 0.03, 0, 1.0, 0.2, 0.012, { r: 0.003 }); lettering(s, 'ORISON', 0.15, 0xe8eef8, { y: 0.03, z: 0.008 }, { weight: 700 }); lettering(s, `${o.no ?? 1}号機`, 0.4, CREAM, { y: -0.98, z: 0.05 }, { jp: true, weight: 800 }); });
      s.box(P, shade(G, 0.85), e * 1.13, 1.1, 2.95, 0.16, 0.44, 2.2, { r: 0.03 }); for (const k of [2.2, 3.7]) { s.rod(P, 0x2f5e8c, e * 1.3, 1.02, k, 0.055, 0.3, { axis: 'x', seg: 10 }); rope(s, P, 0x2f5e8c, [[e * 1.42, 1.02, k], [e * 1.44, 0.94, k], [e * 1.44, 0.8, k]], 0.055, 0.06, 9); }
    }
    for (const k of [1.86, 4.04]) for (const e of [-1, 1]) { s.box(P, D, e * 0.6, 2.72, k, 0.07, 0.16, 0.18, { r: 0.015 }); s.add(new THREE.TorusGeometry(0.06, 0.018, 5, 12), M, STEEL, { x: e * 0.6, y: 2.84, z: k, ry: Q }); } s.box(P, G, 0, 2.76, 2.95, 0.7, 0.16, 1.1, { r: 0.03 }); s.box(P, D, 0, 2.86, 2.95, 0.76, 0.04, 1.16, { r: 0.012 });
    // Exciter
    round([[0.3, 0], [0.52, 0.03], [0.55, 0.1], [0.55, 0.78], [0.5, 0.86], [0.2, 0.9], [0.001, 0.92]], 4.98, G, 24); for (const k of [5.12, 5.62]) round([[0.54, 0], [0.585, 0.01], [0.585, 0.06], [0.54, 0.07]], k, D, 24); s.box(P, D, 0, 1.12, 5.4, 0.9, 0.55, 0.85, { r: 0.03 }); for (const e of [-1, 1]) for (let i = 0; i < 4; i++) s.box(SURF.satin, SOOT, e * 0.55, Y + 0.08 - i * 0.055, 5.42, 0.03, 0.025, 0.28, { r: 0.004 }); inside(s, { y: Y, z: 5.9 }, () => { dial(s, 0, 0, 0, 0.12, 0.5, true); });
    // Gauge board, oil pipes, railing, ladder
    inside(s, { x: -1.25, y: T, z: -2.95, ry: -Q }, () => { for (const e of [-1, 1]) bar(s, P, D, [e * 0.38, 0, 0], [e * 0.38, 0.86, 0], 0.025); s.box(P, DEEP, 0, 1.12, 0, 0.94, 0.62, 0.07, { r: 0.015 }); for (let i = 0; i < 6; i++) dial(s, -0.3 + (i % 3) * 0.3, 1.27 - Math.floor(i / 3) * 0.29, 0.035, 0.105, (i * 0.37 + 0.2) % 1, true); });
    for (const [i, k] of [0.62, 0.72].entries()) { rope(s, SURF.metal, i ? COPPER : 0x7b8288, [[1.42, T, -5.3], [1.42 - i * 0.09, k * 1.5, -5.3], [1.42 - i * 0.09, k * 1.5, -4.6], [1.42 - i * 0.09, k * 1.5, -1], [1.42 - i * 0.09, k * 1.5, 1.4]], 0.03, 0.4, 8); }
    railing(s, [[-1.45, T, -5.85], [-1.45, T, 0.35]]); railing(s, [[-1.45, T, 1.0], [-1.45, T, 5.85], [1.45, T, 5.85]]); railing(s, [[-1.45, T, -5.85], [1.45, T, -5.85]]); ladder(s, { x: -1.62, z: 0.68, ry: -Q }, 0, T);
  });
}

/** Where the big lever turns, and how far: rotate it about x from 0 (open, handle up) to `down` (closed). At `ry` 0. */
export const LEVER = { pivot: [0, 1.36, -0.44] as V3, down: -3.1, handle: [0, 0.62, -0.07] as V3 };
/** Where the new glass sits on the old boards, at `ry` 0: on a breaker, and on the desk. */
export const GLASS = { board: [1.0, 1.72, -0.315] as V3, desk: [0, 1.06, -0.2] as V3 };
/** Breaker panel 3 wide and 2.4 high, to be worked from -z. The lever is a part of its own. */
export function switchboard(s: Sculpt, x: number, z: number, ry: number, o: { no?: number } = {}) {
  stand(s, x, z, ry + Math.PI, () => {
    const c = ENAMEL, F = 0.26, M = SURF.metal, no = o.no ?? 1, r = seeded(no * 17);
    s.box(SURF.poured, CONC, 0, 0.06, 0, 3.12, 0.12, 0.72, { r: 0.02 }); s.box(P, shade(c, 0.7), 0, 1.24, -0.03, 2.98, 2.24, 0.5, { r: 0.02 }); s.box(P, shade(c, 0.6), 0, 2.36, 0.02, 3.08, 0.12, 0.66, { r: 0.03 });
    for (const [i, k] of [-1.0, 0, 1.0].entries()) {
      s.box(P, c, k, 1.24, F - 0.03, 0.96, 2.12, 0.06, { r: 0.018 });
      if (i !== 1) {
        // Side bays: meters, lamps, knobs, a door below
        if (i) for (let j = 0; j < 4; j++) { const mx = k - 0.21 + (j % 2) * 0.42, my = 2.02 - Math.floor(j / 2) * 0.38; s.box(SURF.satin, DARK, mx, my, F + 0.012, 0.34, 0.33, 0.024, { r: 0.012 }); dial(s, mx, my + 0.015, F + 0.022, 0.125, 0.15 + r() * 0.7, true); }
        if (i) { s.box(SURF.satin, 0x2a2e2f, k, 1.36, F + 0.01, 0.82, 0.13, 0.02, { r: 0.006 }); for (let j = 0; j < 7; j++) lampDot(s, k - 0.33 + j * 0.11, 1.37, F + 0.024, r() < 0.5 ? null : j === 5 ? '#ff3a22' : r() < 0.55 ? '#ffb02a' : '#5dff9a');
        for (let j = 0; j < 4; j++) { const mx = k - 0.3 + j * 0.2; s.rod(SURF.satin, DARK, mx, 1.17, F + 0.02, 0.04, 0.04, { axis: 'z', seg: 14 }); s.box(SURF.satin, 0x26292b, mx, 1.17, F + 0.055, 0.018, 0.075, 0.03, { r: 0.006, rz: r() < 0.5 ? 0.7 : -0.7 }); s.box(SURF.paint, CREAM, mx, 1.095, F + 0.004, 0.09, 0.025, 0.005, { r: 0.001 }); }
        }
        hatch(s, k, 0.6, F, 0.8, 0.82, c, { vent: true, flip: i > 1 });
      }
      for (const e of [-1, 1]) bolts(s, [[k + e * 0.455, 0.24, F + 0.003], [k + e * 0.455, 2.24, F + 0.003]], 'z', 0.014, 0x8b9196);
    }
    // The middle bay: copper jaws for the lever on a slate board
    s.box(SURF.satin, 0x202527, 0, 1.36, F + 0.02, 0.78, 1.42, 0.05, { r: 0.012 }); s.box(P, CREAM, 0, 2.17, F + 0.012, 0.8, 0.16, 0.02, { r: 0.006 }); lettering(s, `第${no}遮断器`, 0.11, 0x15181a, { x: 0, y: 2.17, z: F + 0.024 }, { jp: true, weight: 800, max: 0.72 });
    for (const e of [-1, 1]) {
      s.box(P, 0x3d4346, e * 0.27, 1.36, F + 0.12, 0.06, 0.2, 0.2, { r: 0.014 }); s.rod(M, 0x8b9196, e * 0.27, 1.36, 0.44, 0.045, 0.1, { axis: 'x', seg: 12 });
      for (const y of [0.92, 1.78]) { s.box(M, COPPER, e * 0.17, y, F + 0.06, 0.12, 0.15, 0.03, { r: 0.006 }); bolts(s, [[e * 0.17, y + 0.045, F + 0.08], [e * 0.17, y - 0.045, F + 0.08]], 'z', 0.014, 0xc0a060); if (y < 1) for (const j of [-0.022, 0.022]) s.box(M, COPPER, e * 0.17 + j, y, F + 0.13, 0.012, 0.13, 0.15, { r: 0.003 }); }
      s.box(M, COPPER, e * 0.17, 0.77, F + 0.05, 0.05, 0.22, 0.014, { r: 0.003 });
    }
    lettering(s, '入', 0.12, '#e8a020', { x: 0, y: 0.665, z: F + 0.048 }, { jp: true, weight: 800 }); lettering(s, '切', 0.12, 0xb9c0c4, { x: 0, y: 1.92, z: F + 0.048 }, { jp: true, weight: 800 }); for (let i = 0; i < 6; i++) s.box(SURF.paint, i % 2 ? 0x15161a : YELLOW, -0.325 + i * 0.13, 0.57, F + 0.05, 0.13, 0.05, 0.008, { r: 0.001 });
    warning(s, { x: 0, y: 0.36, z: F + 0.012 }, 0.44, '高圧危険', 'HIGH VOLTAGE');
    for (const k of [-1.2, -1.0, -0.8, 0.7, 0.92, 1.14]) { s.rod(M, 0x7d8388, k, 2.72, -0.08, 0.035, 0.66, { seg: 8 }); s.rod(M, STEEL, k, 2.46, -0.08, 0.05, 0.06, { seg: 8 }); } s.box(P, shade(c, 0.6), 0, 2.98, -0.08, 2.7, 0.1, 0.32, { r: 0.01 });
    inside(s, { x: 1.0, y: 2.362, z: 0.355 }, () => { s.box(SURF.satin, 0x1f4fa8, 0, 0, 0, 0.5, 0.075, 0.01, { r: 0.003 }); lettering(s, 'ORISON', 0.055, 0xe8eef8, { z: 0.007 }); });
  });
}
/** The big lever, turning about the origin along x. Draw it into its own Sculpt and put that at `LEVER.pivot`. */
export function lever(s: Sculpt) {
  for (const e of [-1, 1]) { s.box(SURF.metal, COPPER, e * 0.17, 0.2, -0.0, 0.016, 0.56, 0.06, { r: 0.004 }); s.box(P, 0x54595c, e * 0.17, 0.46, -0.03, 0.03, 0.26, 0.05, { r: 0.008, rx: -0.18 }); s.rod(SURF.metal, 0x8b9196, e * 0.17, 0, 0, 0.05, 0.05, { axis: 'x', seg: 12 }); }
  s.rod(SURF.steel, 0x9aa0a4, 0, 0, 0, 0.022, 0.5, { axis: 'x', seg: 10 }); s.box(P, 0x54595c, 0, 0.42, -0.03, 0.36, 0.05, 0.03, { r: 0.008 });
  s.add(spun([[0.03, -0.3], [0.042, -0.28], [0.034, -0.1], [0.04, 0], [0.034, 0.1], [0.042, 0.28], [0.03, 0.3], [0.001, 0.305]], 14), SURF.lens, 0x8a1408, turnTo(0, 0.62, -0.07, 'x'), 50); for (const e of [-1, 1]) s.rod(SURF.metal, 0xb0b5b8, e * 0.17, 0.6, -0.066, 0.03, 0.04, { axis: 'x', seg: 10 });
  s.bake();
}

// ---- 2. Wall and gate ----------------------------------------------------------------------------------------------
const WALL_H = 3.6;
/** Boxes of `wallRun` at `ry` 0. */
export const wallSolids = (len: number): Solid[] => [[0, 0, 0, len, WALL_H, 0.42]];
/** Poured wall along x, `len` long and 3.6 high, with coils of wire on top. The outside looks at +z. `sign` puts a plate on it. */
export function wallRun(s: Sculpt, x: number, z: number, ry: number, len: number, o: { seed?: number; sign?: boolean } = {}) {
  const seed = o.seed ?? Math.round(x * 3 + z), r = seeded(seed + 70), n = Math.max(1, Math.round(len / 4)), w = len / n;
  for (let i = 0; i < n; i++) stand(s, x, z, ry, () => {
    const cx = -len / 2 + (i + 0.5) * w, tone = shade(CONC, 0.86 + r() * 0.2);
    s.box(SURF.poured, tone, cx, 1.7, 0, w - 0.02, 3.4, 0.3, { r: 0.012 }); s.box(SURF.poured, shade(tone, 0.85), cx, 0.25, 0, w, 0.5, 0.42, { r: 0.03 });
    s.box(SURF.poured, tone, cx - w / 2 + 0.2, 1.75, 0, 0.4, 3.5, 0.42, { r: 0.03 }); if (i === n - 1) s.box(SURF.poured, tone, cx + w / 2 - 0.2, 1.75, 0, 0.4, 3.5, 0.42, { r: 0.03 });
    s.add(block([[cx - w / 2, 3.4, -0.29], [cx + w / 2, 3.4, -0.29], [cx + w / 2, 3.4, 0.29], [cx - w / 2, 3.4, 0.29], [cx - w / 2, 3.52, -0.29], [cx + w / 2, 3.52, -0.29], [cx + w / 2, 3.52, 0.29], [cx - w / 2, 3.52, 0.29], [cx - w / 2, 3.6, 0], [cx + w / 2, 3.6, 0]], 0.015), SURF.poured, shade(tone, 1.08));
    for (const e of [-1, 1]) for (let k = 0; k < 3; k++) for (const y of [1.0, 2.0, 3.0]) s.rod(SURF.poured, shade(tone, 0.25), cx - w / 2 + 0.95 + (k * (w - 1.5)) / 2, y, e * 0.146, 0.025, 0.014, { axis: 'z', seg: 7 });
    if (r() < 0.6) { // Where the damp has blown the concrete off its iron
      const px = cx + (r() - 0.3) * 1.6, py = 0.8 + r() * 1.6, e = r() < 0.7 ? 1 : -1, k = wobble(seed + i), pts = Array.from({ length: 11 }, (_, j): V3 => { const a = (j / 11) * 6.283, q = 0.3 * (1 + 0.5 * k(a * 2)); return [px + Math.cos(a) * q, py + Math.sin(a) * q * 1.3, e * 0.153]; }); s.add(outward(grid([pts, pts.map(([a, b]): V3 => [px + (a - px) * 0.8, py + (b - py) * 0.8, e * 0.156])], { ring: true, caps: true }), [px, py, 0]), SURF.rock, 0x6b6660);
      for (const q of [-0.12, 0.06]) bar(s, RUST, 0x4a2c1c, [px + q, py - 0.27, e * 0.162], [px + q * 0.8, py + 0.25, e * 0.162], 0.009, 0.009, 5);
    }
    // What has been hung on it since: a number in paint, a pipe with its junction box, a strip of light Orison put up
    if (i !== n >> 1) lettering(s, `${String.fromCharCode(65 + (seed & 3))}-${i + 1}`, 0.42, shade(tone, 1.1), { x: cx + w * 0.22, y: 2.55, z: 0.154 }, { weight: 800 });
    for (const y of [0.78, 0.88]) s.rod(SURF.metal, y > 0.8 ? 0x6a4a30 : 0x7a8288, cx, y, 0.19, 0.022, w + 0.01, { axis: 'x', seg: 7 }); for (const e of [-0.3, 0.3]) s.box(SURF.metal, 0x4b5256, cx + e * w, 0.83, 0.175, 0.05, 0.2, 0.05, { r: 0.006 });
    if (i % 2) { s.box(P, 0x6c7674, cx + 0.5, 1.12, 0.2, 0.34, 0.44, 0.1, { r: 0.016 }); s.box(P, 0x59635f, cx + 0.5, 1.12, 0.253, 0.28, 0.37, 0.012, { r: 0.006 }); s.box(SURF.metal, 0x8b9196, cx + 0.61, 1.12, 0.265, 0.02, 0.07, 0.02, { r: 0.005 }); s.rod(SURF.metal, 0x7a8288, cx + 0.4, 2.3, 0.17, 0.018, 2.0, { seg: 7 }); s.box(SURF.satin, 0x2a3036, cx + 0.4, 3.2, 0.19, 0.5, 0.07, 0.08, { r: 0.012 }); s.box(SURF.glow, hdr('#9fc4ff', 1.5), cx + 0.4, 3.162, 0.2, 0.44, 0.01, 0.05, { r: 0.003 }); }
    if (o.sign !== false && i === n >> 1) warning(s, { x: cx + 0.3, y: 2.1, z: 0.158 }, 0.95, '立入禁止', 'KEEP OUT');
    cap(s, cx, 3.55, 0, w * 1.02, 0.5, 0.13, seed + i, 10, 0.1); icicles(s, cx - w / 2 + 0.2, cx + w / 2 - 0.2, 3.41, 0.27, seed + i * 3);
    // Arms leaning out, three strands and a coil lying in them
    const arms = Math.max(1, Math.round(w / 2)); for (let k = 0; k < arms; k++) { const ax = cx - w / 2 + 0.2 + (k * w) / arms; for (const e of [-1, 1]) iron(s, WORN, STEEL, [ax, 3.5, 0], [ax, 4.02, e * 0.34], 0.045, 'L'); }
    for (const [y, q] of [[3.72, 0.14], [3.86, 0.235], [4.0, 0.33]]) for (const e of [-1, 1]) bar(s, WORN, 0x6b6f72, [cx - w / 2, y, e * q], [cx + w / 2, y, e * q], 0.006, 0.006, 3);
    const turns = Math.round(w / 0.36), pts = Array.from({ length: turns * 9 + 1 }, (_, k) => { const t = k / (turns * 9), a = t * turns * 6.283 + i, q = 0.27 + 0.02 * Math.sin(k * 0.7); return new THREE.Vector3(cx + (t - 0.5) * w * 1.01 + Math.sin(k * 0.21) * 0.03, 4.02 + Math.sin(a) * q, Math.cos(a) * q); });
    s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 9, 0.008, 3), SURF.metal, 0x8a9094);
    if (i % 2) bank(s, cx + (r() - 0.5), 0.3, 1.5, 0.62, 0.42); else bank(s, cx, -0.3, 1.3, 0.5, 0.34);
  });
}
/** Lamp on top of the post. */
export const POST_LAMP: V3 = [0, 4.05, 0.62];
/** Pier 0.9 square and 4.3 high beside the gate. `side` 1 has the station's name, -1 Orison's panel. The outside looks at +z. */
export function gatePost(s: Sculpt, x: number, z: number, ry: number, side: 1 | -1 = 1) {
  stand(s, x, z, ry, () => {
    s.box(SURF.poured, CONC, 0, 2.05, 0, 0.88, 4.1, 0.88, { r: 0.04 }); s.box(SURF.poured, shade(CONC, 0.82), 0, 0.3, 0, 1.0, 0.6, 1.0, { r: 0.05 }); s.box(SURF.poured, shade(CONC, 1.05), 0, 4.16, 0, 1.04, 0.16, 1.04, { r: 0.03 }); cap(s, 0, 4.23, 0, 1.06, 1.06, 0.2, 3 + side); icicles(s, -0.5, 0.5, 4.09, 0.5, 8 + side);
    for (const y of [0.55, 1.75, 2.95]) for (const e of [-1, 1]) { s.box(P, STEEL, e * 0.4, y, 0, 0.12, 0.26, 0.92, { r: 0.015 }); bolts(s, [[e * 0.4, y + 0.08, 0.465], [e * 0.4, y - 0.08, 0.465]], 'z', 0.02); }
    if (side > 0) { s.box(P, 0x23272a, 0, 2.3, 0.45, 0.44, 2.5, 0.04, { r: 0.012 }); [...'霜谷発電所'].forEach((c, i) => lettering(s, c, 0.34, CREAM, { x: 0, y: 3.28 - i * 0.48, z: 0.475 }, { jp: true, weight: 800 })); for (const e of [-1, 1]) bolts(s, [[e * 0.18, 3.48, 0.472], [e * 0.18, 1.12, 0.472]], 'z', 0.013, 0x9aa0a4); }
    else { s.box(SURF.paint, ORISON, 0, 1.62, 0.49, 0.46, 1.0, 0.1, { r: 0.035 }); s.box(SURF.satin, 0x0d1118, 0, 1.8, 0.543, 0.36, 0.42, 0.012, { r: 0.01 }); s.box(SURF.glow, hdr('#ff3326', 2.6), 0, 1.92, 0.55, 0.3, 0.02, 0.006); lettering(s, '通行不可', 0.085, hdr('#ff5a48', 1.6), { x: 0, y: 1.8, z: 0.552 }, { jp: true, weight: 700, surf: SURF.glow }); lettering(s, 'ORISON', 0.075, 0x1d56b4, { x: 0, y: 1.42, z: 0.542 }); s.box(SURF.satin, 0x20242c, 0, 1.24, 0.545, 0.2, 0.1, 0.012, { r: 0.006 }); s.ball(SURF.glass, 0x0a0c10, 0, 2.3, 0.5, 0.075, 0.075, 0.075, 12); s.rod(SURF.paint, ORISON, 0, 2.3, 0.46, 0.09, 0.06, { axis: 'z', seg: 16 }); rope(s, SURF.rubber, DARK, [[0.2, 1.2, 0.46], [0.26, 0.9, 0.46], [0.27, 0.3, 0.52], [0.3, 0.02, 0.56]], 0.014, 0.1, 5); }
    bar(s, P, DEEP, [0, 4.02, 0.42], [0, 4.22, 0.75], 0.03); s.add(spun([[0.17, 0], [0.16, 0.05], [0.06, 0.13], [0.045, 0.2], [0.001, 0.2]], 18), P, DEEP, { x: 0, y: 4.06, z: 0.72 }, 40); s.add(new THREE.CircleGeometry(0.15, 16), SURF.glow, hdr('#ffc67a', 3), { x: 0, y: 4.065, z: 0.72, rx: Q });
    bank(s, 0, 0.5, 0.8, 0.45, 0.3);
  });
}
const LEAF_W = 2.96, LEAF_H = 3.4;
/** The leaf itself, hinge at the origin, reaching towards +x for `side` 1. `burnt` darkens it. */
function leaf(s: Sculpt, side: 1 | -1, burnt: boolean) {
  const c = burnt ? 0x3c423e : 0x64786c, d = shade(c, 0.65), p = burnt ? RUST : old(0.36), L = LEAF_W, y0 = 0.1, H = LEAF_H - y0, X = (u: number) => side * u;
  const long = (cx: number, cy: number, w: number, h: number, t: number, z = 0, k: Paint = d) => s.add(new THREE.BoxGeometry(w, h, t, Math.max(1, Math.round(w / 0.3)), Math.max(1, Math.round(h / 0.3)), 1), p, k, { x: X(cx), y: cy, z });
  // Pressed sheet, seen from both sides, in a frame of channel
  s.add(sheet((u, v) => [X(0.1 + u * (L - 0.2)), y0 + 0.08 + v * (H - 0.16), Math.max(-0.02, Math.min(0.02, Math.sin(u * 13 * 6.283) * 0.05))], 78, 10, 0.012), p, c, {}, 30);
  for (const u of [0.07, L - 0.07]) long(u, y0 + H / 2, 0.14, H, 0.16); for (const y of [y0 + 0.07, y0 + H - 0.07]) long(L / 2, y, L, 0.14, 0.16); for (const y of [1.25, 2.4]) long(L / 2, y, L - 0.2, 0.1, 0.13);
  // Braces on the inside, rivets, hinges
  for (const [a, b] of [[y0 + 0.14, 1.2], [1.3, 2.35], [2.45, y0 + H - 0.14]]) for (let i = 0; i < 6; i++) { const at = (t: number): V3 => [X(0.14 + (L - 0.28) * t), a + (b - a) * t, -0.055]; iron(s, p, d, at(i / 6), at((i + 1) / 6), 0.075, 'L', [0, 0, 1]); }
  const dots: V3[] = []; for (let i = 0; i < 15; i++) for (const y of [y0 + 0.07, 1.25, 2.4, y0 + H - 0.07]) dots.push([X(0.12 + (i * (L - 0.24)) / 14), y, y === 1.25 || y === 2.4 ? 0.068 : 0.083]); for (let i = 1; i < 14; i++) for (const u of [0.07, L - 0.07]) dots.push([X(u), y0 + (i * H) / 14, 0.083]); for (const q of dots) s.add(new THREE.SphereGeometry(0.018, 5, 3, 0, 6.283, 0, 1.57).rotateX(Q), p, shade(c, 0.9), { x: q[0], y: q[1], z: q[2] });
  for (const y of [0.55, 1.75, 2.95]) { s.rod(SURF.metal, STEEL, 0, y, 0, 0.06, 0.24, { seg: 12 }); s.box(p, d, X(0.32), y, 0.095, 0.62, 0.12, 0.03, { r: 0.008 }); s.box(p, d, X(0.32), y, -0.095, 0.62, 0.12, 0.03, { r: 0.008 }); }
  // Stripes along the foot, big words, the bolt
  for (let i = 0; i < 12; i++) { const u = 0.16 + (i * (L - 0.32)) / 12, w = (L - 0.32) / 12; s.add(new THREE.BoxGeometry(w * 0.99, 0.3, 0.012), SURF.satin, burnt ? SOOT : i % 2 ? 0x15161a : YELLOW, { x: X(u + w / 2), y: 0.42, z: 0.05 }); }
  s.add(new THREE.BoxGeometry(L - 0.3, 0.02, 0.02, 10, 1, 1), p, d, { x: X(L / 2), y: 0.59, z: 0.052 }); if (!burnt) lettering(s, side > 0 ? '立入' : '禁止', 0.86, CREAM, { x: X(L / 2), y: 1.82, z: 0.04 }, { jp: true, weight: 800 });
  long(L - 0.25, 1.05, 0.7, 0.09, 0.07, 0.11, STEEL); for (const u of [L - 0.5, L - 0.12]) s.box(p, d, X(u), 1.05, 0.1, 0.07, 0.17, 0.1, { r: 0.01 }); s.rod(SURF.metal, STEEL, X(L - 0.32), 1.13, 0.13, 0.014, 0.14, { axis: 'y', seg: 6 });
  if (!burnt) { s.box(SURF.paint, ORISON, X(L - 0.62), 2.86, 0.06, 0.6, 0.34, 0.03, { r: 0.012 }); lettering(s, 'ORISON', 0.13, 0x1d56b4, { x: X(L - 0.62), y: 2.92, z: 0.078 }); s.box(SURF.satin, 0xb0261c, X(L - 0.62), 2.77, 0.077, 0.5, 0.045, 0.004); warning(s, { x: X(0.62), y: 0.95, z: 0.05 }, 0.5, '頭上注意', 'MIND YOUR HEAD', { bolt: false }); snowLine(s, [X(0.02), LEAF_H - 0.03, 0], [X(L - 0.02), LEAF_H - 0.03, 0], 0.085, 0.07, side + 4); }
  s.rod(p, STEEL, X(L - 0.2), 0.05, -0.02, 0.05, 0.06, { axis: 'z', seg: 12 });
}
/** Boxes of a shut leaf at `ry` 0. */
export const leafSolids = (side: 1 | -1): Solid[] => [[(side * LEAF_W) / 2, 0, 0, LEAF_W, LEAF_H, 0.2]];
/** Steel gate leaf, 2.96 wide and 3.4 high, its hinge at `x`, `z`. Give it a Sculpt of its own at 0, 0 to swing it. Opens towards -z. */
export function gateLeaf(s: Sculpt, x: number, z: number, ry: number, side: 1 | -1) { inside(s, { x, z, ry }, () => leaf(s, side, false)); s.bake({ ground: true }); }
/** The same leaf torn off and thrown in towards -z: creased across the middle, one corner up. Its middle is at `x`, `z`. */
export function gateBent(s: Sculpt, x: number, z: number, ry: number, side: 1 | -1) {
  stand(s, x, z, ry, () => bent(s, (q) => leaf(q, side, true), (p) => {
    const u = p.x * side, v = p.y / LEAF_H, out = p.z, fold = Math.max(0, 1 - Math.abs(v - 0.52) / 0.5), up = 0.05 + fold ** 1.3 * (0.62 + 0.3 * (u / LEAF_W)) + 0.28 * Math.max(0, u / LEAF_W - 0.7) * v * 3 + 0.05 * Math.sin(u * 2.4 + v * 5);
    p.set(side * (u - LEAF_W / 2) + 0.25 * side * v, up + out * 0.9, 1.35 - v * 2.75 - fold * 0.05 * out);
  }));
}
/** The steel shutter in the north wall, 3 by 3, its middle at 0 and its foot at y 0. It is lifted to open. Both faces are finished. */
export function northDoor(s: Sculpt) {
  const P = old(0.22), C = 0x3f5c62;
  s.box(P, shade(C, 0.8), 0, 1.5, 0, 2.98, 2.98, 0.05, { r: 0.004 });
  for (const e of [-1, 1]) inside(s, { ry: e > 0 ? 0 : Math.PI }, () => {
    for (const q of [-1.42, 0, 1.42]) iron(s, P, C, [q, 0.05, 0.05], [q, 2.95, 0.05], 0.13, 'I', [0, 0, 1]); for (const y of [0.1, 1.02, 1.98, 2.9]) s.box(P, C, 0, y, 0.055, 2.9, 0.12, 0.06, { r: 0.01 });
    for (const y of [1.02, 1.98]) for (let i = 0; i < 13; i++) s.ball(SURF.metal, 0x6c6a63, -1.32 + i * 0.22, y, 0.088, 0.016, 0.016, 0.01, 8);
    for (const [y0, y1] of [[0.18, 0.95], [1.1, 1.9], [2.06, 2.82]]) for (let i = 0; i < 22; i++) if (Math.abs(i - 10.5) > 0.9) s.add(profile([[0, -0.03], [0.026, -0.016], [0.026, 0.016], [0, 0.03]], y1 - y0, { bevel: 0.003 }).rotateZ(Math.PI / 2), P, shade(C, 0.9 + ((i * 7) % 5) * 0.04), { x: -1.29 + i * 0.123, y: (y0 + y1) / 2, z: 0.026 }, 40);
    for (let i = 0; i < 12; i++) s.box(SURF.paint, i % 2 ? 0xc99a1e : 0x15161a, -1.32 + i * 0.24, 0.1, 0.087, 0.2, 0.1, 0.004, { rz: 0 });
    s.box(SURF.metal, 0x1a1d20, 0.72, 1.5, 0.07, 0.5, 0.2, 0.05, { r: 0.02 }); s.box(SURF.glass, 0x0f2028, 0.72, 1.5, 0.09, 0.42, 0.12, 0.02, { r: 0.01 }); // A slot to look through
    for (const q of [-0.62, -0.3]) s.rod(SURF.metal, 0x8a8f96, q, 0.72, 0.12, 0.014, 0.1, { axis: 'z', seg: 10 }); s.limb(SURF.metal, 0x8a8f96, [-0.64, 0.72, 0.165], [-0.28, 0.72, 0.165], [[0, 0.017, 0.017], [1, 0.017, 0.017]], { seg: 10 });
    s.box(SURF.paint, 0xd8d2bd, -0.72, 1.5, 0.082, 0.86, 0.42, 0.012, { r: 0.004 }); lettering(s, e > 0 ? '北口' : '発電所', 0.2, 0x1d2a2c, { x: -0.72, y: 1.55, z: 0.092 }, { jp: true, weight: 800 }); lettering(s, e > 0 ? 'NORTH EXIT' : 'POWER STATION', 0.065, 0x1d2a2c, { x: -0.72, y: 1.36, z: 0.092 }, { weight: 700 });
  });
  s.bake({ ground: true });
}
// ---- 3. Turbine hall -----------------------------------------------------------------------------------------------
const HW = 19, HD = 23, EAVE = 9.4, RIDGE = 11, THICK = 0.5, BAY = 5.75, FRONTS = [6.45, 10.15, 13.85, 17.3];
type Gap = [x0: number, x1: number, y0: number, y1: number];
const tall = (list: number[], w: number, y0: number, y1: number): Gap[] => list.map((c) => [c - w / 2, c + w / 2, y0, y1]);
const LONG = tall([0, 1, 2, 3, 4, 5, 6, 7].map((i) => -HD + (i + 0.5) * BAY), 3.6, 2.4, 7.2), ENDS = tall(FRONTS.flatMap((x) => [-x, x]), 2.2, 3.4, 7.4);
/** Openings of the four walls, each along its own wall from its middle: the south wall and the north wall by x, the long ones by z. */
const HOLES = { south: [[-3, 3, 0, 5], [-14.6, -13.4, 0, 2.3], ...ENDS] as Gap[], north: [[-1.5, 1.5, 0, 3.2], ...ENDS] as Gap[], side: LONG };
export interface Pane { p: V3; w: number; h: number; along: 'x' | 'z' }
const roofY = (x: number) => EAVE + (RIDGE - EAVE) * (1 - Math.abs(x) / HW);
/** Lights of the windows: how many across and up, and which are gone. 0 is glass, 1 broken, 2 boarded over. */
const lights = (w: number) => (w > 3 ? [3, 4] : [2, 4]);
const state = (wall: number, i: number, a: number, b: number) => { const q = seeded(wall * 977 + i * 131 + a * 17 + b * 7 + 3)(); return q < 0.2 ? 1 : q < 0.26 ? 2 : 0; };
const WALLS: { gaps: Gap[]; at: Place; along: 'x' | 'z'; put(u: number, y: number): V3 }[] = [
  { gaps: ENDS, at: { z: HD - THICK / 2 }, along: 'x', put: (u, y) => [u, y, HD - THICK / 2] }, { gaps: ENDS, at: { z: -HD + THICK / 2, ry: Math.PI }, along: 'x', put: (u, y) => [-u, y, -HD + THICK / 2] },
  { gaps: LONG, at: { x: HW - THICK / 2, ry: Q }, along: 'z', put: (u, y) => [HW - THICK / 2, y, -u] }, { gaps: LONG, at: { x: -HW + THICK / 2, ry: -Q }, along: 'z', put: (u, y) => [-HW + THICK / 2, y, u] },
];
/** Everything about the hall that is not a shape, for `ry` 0 with its middle at 0, 0. Turn and move points with `spot`. */
export const HALL = {
  w: HW * 2, d: HD * 2, h: RIDGE,
  /** Glass still in the windows. Each pane is a flat rectangle; the frames round it are drawn. */
  panes: WALLS.flatMap(({ gaps, along: way, put }, k) => gaps.flatMap(([a, b, y0, y1], i): Pane[] => { const [nx, ny] = lights(b - a), w = (b - a) / nx, h = (y1 - y0) / ny, out: Pane[] = []; for (let u = 0; u < nx; u++) for (let v = 0; v < ny; v++) if (!state(k, i, u, v)) out.push({ p: put(a + (u + 0.5) * w, y0 + (v + 0.5) * h), w: w - 0.05, h: h - 0.05, along: way }); return out; })),
  /** Whole windows, for boxes that stop shots: same form as `panes`. */
  windows: WALLS.flatMap(({ gaps, along: way, put }) => gaps.map(([a, b, y0, y1]): Pane => ({ p: put((a + b) / 2, (y0 + y1) / 2), w: b - a, h: y1 - y0, along: way }))),
  /** Wall lamps inside, four on each side, and those outside. A lamp of the map goes 0.4 m in front of each. */
  lamps: [1, 3, 5, 7].flatMap((i) => [-1, 1].map((e): V3 => [e * 17.75, 5.6, -HD + i * BAY])), outside: [[-3.75, 4.5, 23.75], [3.75, 4.5, 23.75], [-14, 2.75, 23.35], [0, 3.75, -23.4]] as V3[],
  /** Bare steel plate over the gateway, for a sign. It faces +z. */
  plate: { p: [0, 7.05, 23.19] as V3, w: 7.6, h: 1.5 },
  /** Where the lines come out through the south wall, and the hook of the crane when `craneZ` is 0. */
  bushings: [10.3, 11.9, 13.5].map((x): V3 => [x, 8.45, 24.15]), craneZ: -6, hook: [4, 4.3, 0] as V3,
};
/** Steel window in a hole of a wall, drawn with the outside at +z. */
function sash(s: Sculpt, [a, b, y0, y1]: Gap, wall: number, i: number) {
  const [nx, ny] = lights(b - a), w = (b - a) / nx, h = (y1 - y0) / ny, c = 0x2f3e38, r = seeded(wall * 50 + i), bars = (x: number, y: number, bw: number, bh: number, t: number) => s.add(new THREE.BoxGeometry(bw, bh, t), P, c, { x, y });
  for (let u = 0; u <= nx * 2; u++) bars(a + (u * w) / 2, (y0 + y1) / 2, u % 2 ? 0.025 : 0.06, y1 - y0, u % 2 ? 0.04 : 0.09); for (let v = 0; v <= ny * 2; v++) bars((a + b) / 2, y0 + (v * h) / 2, b - a, v % 2 ? 0.025 : 0.06, v % 2 ? 0.038 : 0.088);
  s.add(block([[a - 0.1, y0 - 0.16, 0], [b + 0.1, y0 - 0.16, 0], [b + 0.1, y0 - 0.16, 0.42], [a - 0.1, y0 - 0.16, 0.42], [a - 0.1, y0 + 0.02, 0], [b + 0.1, y0 + 0.02, 0], [b + 0.1, y0 - 0.05, 0.42], [a - 0.1, y0 - 0.05, 0.42]], 0.015), SURF.poured, CONC); cap(s, (a + b) / 2, y0 - 0.03, 0.22, b - a, 0.36, 0.12, i + wall, 7, 0.08); s.box(SURF.poured, shade(CONC, 0.9), (a + b) / 2, y1 + 0.12, 0.3, b - a + 0.3, 0.24, 0.14, { r: 0.02 }); s.box(SURF.poured, CONC, (a + b) / 2, y0 - 0.06, -0.27, b - a + 0.06, 0.1, 0.16, { r: 0.015 });
  for (let u = 0; u < nx; u++) for (let v = 0; v < ny; v++) {
    const k = state(wall, i, u, v), x0 = a + u * w + 0.03, x1 = x0 + w - 0.06, b0 = y0 + v * h + 0.03, b1 = b0 + h - 0.06;
    if (k === 2) { s.box(SURF.wood, 0x5d4a36, (x0 + x1) / 2, (b0 + b1) / 2, 0.055, w - 0.04, h - 0.04, 0.02, { r: 0.004 }); continue; }
    if (k === 1) { // Splinters left in the putty, all pointing at where the stone went through
      const cx = x0 + (x1 - x0) * (0.3 + r() * 0.4), cy = b0 + (b1 - b0) * (0.3 + r() * 0.4), rim: [number, number][] = []; for (const [fx, fy, gx, gy] of [[x0, b0, x1, b0], [x1, b0, x1, b1], [x1, b1, x0, b1], [x0, b1, x0, b0]]) for (let j = 0; j < 3; j++) rim.push([fx + ((gx - fx) * j) / 3, fy + ((gy - fy) * j) / 3]);
      const pos: number[] = []; rim.forEach(([px, py], j) => { if (r() < 0.25) return; const [qx, qy] = rim[(j + 1) % rim.length], t = 0.25 + r() * 0.55, m = r(), tx = (px + (qx - px) * m) * (1 - t) + cx * t, ty = (py + (qy - py) * m) * (1 - t) + cy * t; pos.push(px, py, 0, qx, qy, 0, tx, ty, 0, px, py, -0.003, tx, ty, -0.003, qx, qy, -0.003); });
      if (pos.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); s.add(g, SURF.glass, 0x6d8894); } continue;
    }
    // Frost creeps in from the corners at the foot of the pane, on both sides of the glass
    const tone = seeded(i * 9 + u * 3 + v)() * 6, lift = (t: number) => 0.03 + (0.2 + 0.1 * Math.sin(tone)) * Math.abs(t * 2 - 1) ** 2.4 + 0.025 * Math.sin(t * 21 + tone), pos: number[] = [];
    for (let j = 0; j < 8; j++) { const t0 = j / 8, t1 = (j + 1) / 8, p0 = x0 + (x1 - x0) * t0, p1 = x0 + (x1 - x0) * t1; for (const e of [1, -1]) { const z = e * 0.012, A = [p0, b0, z], B = [p1, b0, z], C = [p1, b0 + lift(t1), z], D = [p0, b0 + lift(t0), z]; pos.push(...(e > 0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C]).flat()); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); s.add(g, SURF.snow, 0xb9c8da);
  }
}
/** Boxes of the walls, the columns inside, the roof and the gallery, at `ry` 0 round 0, 0. The windows are left open: see `HALL.windows`. */
export function hallSolids(): Solid[] {
  const out: Solid[] = [], wall = (gaps: Gap[], w: number, h: number, f: (u: number, y: number, uw: number, uh: number) => Solid) => { for (const [a, b, y0, y1] of around(w, h, gaps)) out.push(f((a + b) / 2, y0, b - a, y1 - y0)); };
  wall(HOLES.south, HW * 2, EAVE, (u, y, w, h) => [u, y, HD - THICK / 2, w, h, THICK]); wall(HOLES.north.map(([a, b, c, d]): Gap => [-b, -a, c, d]), HW * 2, EAVE, (u, y, w, h) => [u, y, -HD + THICK / 2, w, h, THICK]);
  for (const e of [-1, 1]) { wall(HOLES.side, HD * 2, EAVE, (u, y, w, h) => [e * (HW - THICK / 2), y, u, THICK, h, w]); for (let i = 1; i < 8; i++) out.push([e * 18.22, 0, -HD + i * BAY, 0.56, 8, 0.44]); out.push([e * 3.65, 0, HD + 0.26, 1.1, 5.6, 0.54]); }
  out.push([0, 5.5, HD + 0.85, 8.6, 0.32, 1.7], [0, EAVE, 0, HW * 2, 0.35, HD * 2], [17.75, 4.12, 0, 1.4, 0.12, HD * 2 - 1.2]); return out;
}
/** A roof truss across the hall, its lower edge at 8.9. */
export function truss(s: Sculpt, x: number, z: number, ry: number) {
  const n = 16, W = HW - THICK, c = 0x4d5a55, top = (i: number): V3 => { const u = -W + (2 * W * i) / n; return [u, roofY(u) - 0.42, 0]; }, low = (i: number): V3 => [-W + (2 * W * i) / n, 8.72, 0];
  inside(s, { x, z, ry }, () => {
    iron(s, P, c, top(0), top(8), 0.2, 'I', [0, 1, 0]); iron(s, P, c, top(8), top(16), 0.2, 'I', [0, 1, 0]); iron(s, P, c, low(0), low(n), 0.2, 'I', [0, 1, 0]);
    for (let i = 1; i < n; i++) iron(s, P, shade(c, 0.9), low(i), top(i), i === 8 ? 0.14 : 0.09, 'L'); for (let i = 0; i < n; i++) iron(s, P, shade(c, 0.9), i < 8 ? low(i + 1) : low(i), i < 8 ? top(i) : top(i + 1), 0.09, 'L');
    for (let i = 1; i < n; i += 1) s.add(new THREE.BoxGeometry(0.34, 0.24, 0.02), P, c, { x: low(i)[0], y: 8.85, z: 0.055 });
    s.add(new THREE.BoxGeometry(0.7, 0.44, 0.03), P, c, { y: RIDGE - 0.6, z: 0.06 });
  });
}
/** Travelling crane across the hall, its rail wheels at 7.6. `trolley` is where along the bridge the hook hangs. */
export function crane(s: Sculpt, x: number, z: number, ry: number, trolley = 4) {
  stand(s, x, z, ry, () => {
    const c = 0xb98412, d = shade(c, 0.6), p = old(0.34), L = 35.4;
    for (const e of [-1, 1]) {
      s.add(profile([[-L / 2, 7.95], [-L / 2 + 1.6, 7.62], [L / 2 - 1.6, 7.62], [L / 2, 7.95], [L / 2, 8.36], [-L / 2, 8.36]], 0.34, { front: true, bevel: 0.012 }), p, c, { z: e * 0.85 }); for (const y of [7.63, 8.37]) s.box(p, d, 0, y, e * 0.85, y > 8 ? L : L - 3.3, 0.035, 0.46, { r: 0.006 });
      for (let i = 1; i < 18; i++) s.add(new THREE.BoxGeometry(0.03, 0.68, 0.4), p, d, { x: -L / 2 + (i * L) / 18, y: 7.99, z: e * 0.85 }); s.box(SURF.metal, 0x8a8f94, 0, 8.42, e * 0.85, L, 0.06, 0.07, { r: 0.01 });
      s.box(p, c, e * (L / 2 + 0.05), 7.98, 0, 0.42, 0.5, 3.0, { r: 0.03 }); for (const k of [-1.2, 1.2]) s.rod(SURF.metal, STEEL, e * (L / 2 + 0.05), 7.78, k, 0.2, 0.14, { axis: 'x', seg: 18 }); for (const k of [-1.55, 1.55]) s.rod(SURF.rubber, DARK, e * (L / 2 + 0.05), 7.98, k, 0.09, 0.12, { axis: 'z', seg: 10 });
      for (let i = 0; i < 8; i++) s.add(new THREE.BoxGeometry(0.2, 0.3, 0.012), SURF.satin, i % 2 ? YELLOW : 0x15161a, { x: e * (L / 2 - 1.8) + (i - 3.5) * 0.2, y: 7.86, z: 1.03 });
    }
    inside(s, { y: 7.98, z: 1.032 }, () => { lettering(s, '吊上荷重 20t', 0.42, 0x15161a, { x: 0 }, { jp: true, weight: 800 }); }); inside(s, { y: 7.98, z: -1.032, ry: Math.PI }, () => { lettering(s, '吊上荷重 20t', 0.42, 0x15161a, { x: 0 }, { jp: true, weight: 800 }); });
    s.plain = true; s.box(P, STEEL, 0, 8.36, 1.36, L - 1, 0.03, 0.6); s.plain = false; for (const y of [8.9, 9.35]) bar(s, p, c, [-L / 2 + 0.6, y, 1.64], [L / 2 - 0.6, y, 1.64], 0.018, 0.018, 5); for (let i = 0; i <= 18; i++) { const k = -L / 2 + 0.6 + (i * (L - 1.2)) / 18; bar(s, p, c, [k, 8.38, 1.64], [k, 9.35, 1.64], 0.018, 0.018, 5); }
    // Trolley: frame, drum with its rope, motor, and the hook on four falls
    inside(s, { x: trolley }, () => {
      for (const e of [-1, 1]) { s.box(p, 0x55605b, e * 0.7, 8.6, 0, 0.16, 0.2, 2.1, { r: 0.015 }); s.box(p, 0x55605b, 0, 8.6, e * 0.62, 1.5, 0.16, 0.14, { r: 0.015 }); for (const k of [-0.5, 0.5]) s.rod(SURF.metal, STEEL, k, 8.53, e * 0.85, 0.11, 0.09, { axis: 'z', seg: 14 }); }
      s.add(spun([[0.26, -0.5], [0.26, -0.46], [0.2, -0.45], ...Array.from({ length: 19 }, (_, i): [number, number] => [i % 2 ? 0.215 : 0.195, -0.42 + i * 0.0467]), [0.2, 0.45], [0.26, 0.46], [0.26, 0.5]], 18), SURF.metal, 0x6d6456, turnTo(0, 8.8, 0, 'z'), 50); s.rod(p, 0x2f5e8c, 0.5, 8.84, -0.25, 0.15, 0.6, { axis: 'z', seg: 14 }); s.box(p, 0x55605b, 0.5, 8.82, 0.3, 0.36, 0.34, 0.34, { r: 0.03 });
      for (const [k, q] of [[-0.12, -0.3], [0.12, -0.1], [-0.12, 0.1], [0.12, 0.3]]) bar(s, SURF.metal, 0x3a3630, [k * 1.4, 8.7, q], [k, 5.12, q * 0.35], 0.013, 0.013, 5);
      s.box(p, c, 0, 5.0, 0, 0.38, 0.52, 0.3, { r: 0.05 }); for (const e of [-1, 1]) { s.rod(p, d, 0, 5.05, e * 0.17, 0.2, 0.05, { axis: 'z', seg: 18 }); for (let i = 0; i < 3; i++) s.add(new THREE.BoxGeometry(0.06, 0.4, 0.006), SURF.satin, 0x15161a, { x: -0.12 + i * 0.12, y: 4.98, z: e * 0.2, rz: 0.5 }); } s.rod(SURF.metal, STEEL, 0, 4.68, 0, 0.06, 0.18, { seg: 12 });
      const hook = new THREE.CatmullRomCurve3([[0, 4.62], [0, 4.5], [0.1, 4.42], [0.16, 4.3], [0.1, 4.17], [-0.03, 4.13], [-0.15, 4.21], [-0.17, 4.32]].map(([a, b]) => new THREE.Vector3(a, b, 0))); s.add(new THREE.TubeGeometry(hook, 20, 0.05, 9), WORN, 0x4a4540); s.ball(WORN, 0x4a4540, -0.17, 4.33, 0, 0.05, 0.05, 0.05, 8); s.rod(WORN, 0x4a4540, 0, 4.62, 0, 0.075, 0.08, { seg: 12 });
    });
    // The driver's cabin hangs at one end
    inside(s, { x: -12.6, z: -1.6 }, () => { s.box(p, c, 0, 5.72, 0, 1.5, 0.9, 1.3, { r: 0.04 }); s.box(p, d, 0, 7.18, 0, 1.62, 0.1, 1.42, { r: 0.02 }); s.box(SURF.glass, 0x1c2a30, 0, 6.65, 0, 1.4, 0.98, 1.2, { r: 0.02 }); for (const e of [-1, 1]) for (const k of [-1, 1]) s.box(p, c, e * 0.7, 6.65, k * 0.6, 0.09, 1.0, 0.09, { r: 0.01 }); for (const e of [-0.5, 0.5]) iron(s, p, d, [e, 7.2, 0.3], [e, 7.7, 0.6], 0.1); });
  });
}
/** Concrete floor of the hall with its joints and yellow lines, just above y 0. */
export function hallFloor(s: Sculpt, x: number, z: number, ry: number) {
  inside(s, { x, z, ry }, () => {
    const r = seeded(77), nx = 15, nz = 18, w = (HW * 2 - 1) / nx, d = (HD * 2 - 0.1) / nz; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) s.add(new THREE.PlaneGeometry(w - 0.025, d - 0.025).rotateX(-Q), [0.5, 0, 0, 1.1], shade(0x4d544f, 0.72 + r() * 0.36), { x: (i + 0.5) * w - HW + 0.5, y: 0.012, z: (j + 0.5) * d - HD + 0.05 }); s.add(new THREE.PlaneGeometry(HW * 2 - 0.4, HD * 2).rotateX(-Q), SURF.rock, 0x17191a, { y: 0.004 });
    for (const e of [-1, 1]) for (let j = 0; j < 14; j++) if (r() < 0.86) s.add(new THREE.PlaneGeometry(0.12, 2.4 + r() * 0.6).rotateX(-Q), [0.5, 0, 0, 1.1], shade(YELLOW, 0.5 + r() * 0.35), { x: e * 2.6, y: 0.017, z: -20.8 + j * 3.2 });
  });
}
/** Turbine hall, 38 by 46 and 11 high. The gateway is in the +z wall at x 0, a small door at x -14, and a door 3 wide in the -z wall. */
export function hall(s: Sculpt, x: number, z: number, ry: number, o: { crane?: number | null; trolley?: number } = {}) {
  const here = (f: () => void, ground = true) => { inside(s, { x, z, ry }, f); s.bake({ ground }); }, r = seeded(431), tone = () => shade(CONC, 0.92 + r() * 0.12);
  /** Walls as slabs with the outside at +z, a wider foot outside and a painted band inside. */
  const face = (at: Place, w: number, holes: Gap[]) => here(() => inside(s, at, () => {
    for (const [a, b, y0, y1] of around(w, EAVE, holes)) s.box(SURF.poured, tone(), (a + b) / 2, (y0 + y1) / 2, 0, b - a, y1 - y0, THICK, { r: 0.006 });
    const doors = holes.filter((g) => g[2] === 0); for (const [a, b, y0, y1] of around(w, 1.1, doors.map(([p, q]): Gap => [p - 0.02, q + 0.02, 0, 1.1]))) { s.box(SURF.poured, shade(CONC, 0.78), (a + b) / 2, (y0 + y1) / 2, 0.29, b - a, y1 - y0, 0.14, { r: 0.03 }); }
    for (const [a, b] of around(w - 1, 1.5, doors.map(([p, q]): Gap => [p - 0.1, q + 0.1, 0, 1.5]))) { s.box(SURF.satin, 0x476053, (a + b) / 2, 0.8, -0.258, b - a, 1.4, 0.02, { r: 0.004 }); s.box(SURF.satin, 0x22302a, (a + b) / 2, 1.53, -0.26, b - a, 0.06, 0.024, { r: 0.004 }); s.box(SURF.satin, 0x1d2220, (a + b) / 2, 0.08, -0.265, b - a, 0.16, 0.04, { r: 0.008 }); }
  }));
  face(WALLS[0].at, HW * 2, HOLES.south); face(WALLS[1].at, HW * 2, HOLES.north); face(WALLS[2].at, HD * 2 - 1, LONG); face(WALLS[3].at, HD * 2 - 1, LONG);
  WALLS.forEach(({ gaps, at }, k) => gaps.forEach((g, i) => here(() => inside(s, at, () => sash(s, g, k, i)), false)));
  // Gables, coping, snow
  for (const e of [-1, 1]) here(() => {
    const zz = e * (HD - THICK / 2), a = THICK / 2; s.add(block([[-HW, EAVE, zz - a], [HW, EAVE, zz - a], [0, RIDGE + 0.1, zz - a], [-HW, EAVE, zz + a], [HW, EAVE, zz + a], [0, RIDGE + 0.1, zz + a]], 0.01), SURF.poured, CONC);
    for (const q of [-1, 1]) { s.add(block([[q * (HW + 0.15), EAVE + 0.02, zz - 0.4], [q * (HW + 0.15), EAVE + 0.02, zz + 0.4], [0, RIDGE + 0.08, zz - 0.4], [0, RIDGE + 0.08, zz + 0.4], [q * (HW + 0.15), EAVE + 0.3, zz - 0.4], [q * (HW + 0.15), EAVE + 0.3, zz + 0.4], [0, RIDGE + 0.36, zz - 0.4], [0, RIDGE + 0.36, zz + 0.4]], 0.02), SURF.poured, shade(CONC, 1.05)); snowLine(s, [q * HW, EAVE + 0.2, zz], [0, RIDGE + 0.26, zz], 0.42, 0.02, 5 + q + e); }
    s.box(SURF.poured, shade(CONC, 0.95), 0, 8.0, e * (HD + 0.12), HW * 2 + 0.3, 0.3, 0.32, { r: 0.03 }); cap(s, -9.6, 8.13, e * (HD + 0.15), 19, 0.28, 0.1, 6 + e, 14, 0.05); cap(s, 9.6, 8.13, e * (HD + 0.15), 19, 0.28, 0.1, 16 + e, 14, 0.05); icicles(s, -18.5, 18.5, 7.86, e * (HD + 0.25), 31 + e);
    for (const q of [4.6, 8.3, 12, 15.7, 18.72]) for (const f of [-1, 1]) { s.box(SURF.poured, tone(), f * q, 4.0, e * (HD + 0.13), 0.56, 8.0, 0.36, { r: 0.03 }); s.box(SURF.poured, shade(CONC, 0.8), f * q, 0.6, e * (HD + 0.16), 0.7, 1.2, 0.44, { r: 0.03 }); s.box(SURF.poured, tone(), f * q, 8.75, e * (HD + 0.06), 0.46, 1.3 + (18.72 - q) * 0.045, 0.2, { r: 0.02 }); }
  });
  // The front: gateway, canopy, sign plate, old name in the gable, lines coming out, pipes down
  here(() => {
    const f = HD, D = shade(CONC, 0.88);
    for (const e of [-1, 1]) { s.box(SURF.poured, D, e * 3.65, 2.8, f + 0.2, 1.1, 5.6, 0.6, { r: 0.04 }); s.box(P, YELLOW, e * 3.08, 1.1, f + 0.28, 0.12, 2.2, 0.5, { r: 0.015 }); for (let i = 0; i < 6; i++) s.box(SURF.satin, 0x15161a, e * 3.08, 0.22 + i * 0.36, f + 0.28, 0.125, 0.16, 0.505, { r: 0.012, rz: 0 }); s.box(P, STEEL, e * 3.04, 2.5, f - 0.36, 0.14, 5, 0.2, { r: 0.01 });
      for (const k of [-2, 2]) if (e > 0) bar(s, WORN, STEEL, [k * 1.7, 7.7, f + 0.28], [k * 1.7, 5.85, f + 1.55], 0.025); inside(s, { x: e * 3.75, y: 4.5, z: f + 0.5 }, () => bulkhead(s, {})); s.rod(P, STEEL, e * 3.75, 5.05, f + 0.53, 0.015, 0.8, { seg: 6 }); }
    s.add(block([[-4.3, 5.5, f], [4.3, 5.5, f], [4.3, 5.6, f + 1.7], [-4.3, 5.6, f + 1.7], [-4.3, 5.82, f], [4.3, 5.82, f], [4.3, 5.8, f + 1.7], [-4.3, 5.8, f + 1.7]], 0.02), SURF.poured, CONC); cap(s, 0, 5.8, f + 0.85, 8.6, 1.66, 0.24, 9, 16, 0.05); icicles(s, -4.2, 4.2, 5.6, f + 1.66, 12);
    s.box(P, shade(ENAMEL, 0.6), 0, 5.3, f - 0.55, 6.5, 0.6, 0.6, { r: 0.05 }); for (let i = 0; i < 6; i++) s.box(P, i % 2 ? 0x6f7d76 : 0x66746d, 0, 4.94 - i * 0.1, f - 0.42, 6.0, 0.094, 0.05, { r: 0.015 }); s.box(P, YELLOW, 0, 4.37, f - 0.42, 6.0, 0.09, 0.07, { r: 0.01 });
    const S = HALL.plate; s.box(P, 0x3a4744, 0, S.p[1], f + 0.08, S.w + 0.24, S.h + 0.24, 0.14, { r: 0.02 }); s.box(P, 0x4a5854, 0, S.p[1], f + 0.165, S.w, S.h, 0.04, { r: 0.006 }); const dots: V3[] = []; for (let i = 0; i < 14; i++) for (const e of [-1, 1]) dots.push([-S.w / 2 + 0.05 + (i * (S.w - 0.1)) / 13, S.p[1] + e * (S.h / 2 + 0.05), f + 0.15]); bolts(s, dots, 'z', 0.026);
    lettering(s, '霜谷発電所', 0.8, shade(CREAM, 0.72), { x: 0, y: 9.15, z: f + 0.012 }, { jp: true, weight: 800 }); lettering(s, '1974', 0.36, shade(CREAM, 0.6), { x: 0, y: 10.25, z: f + 0.012 }, { weight: 700 });
    // Small door with its leaf standing open
    for (const e of [-1, 1]) s.box(P, DEEP, -14 + e * 0.64, 1.18, f, 0.1, 2.36, 0.62, { r: 0.012 }); s.box(P, DEEP, -14, 2.36, f, 1.38, 0.12, 0.62, { r: 0.012 }); s.box(SURF.poured, CONC, -14, 2.55, f + 0.45, 1.9, 0.12, 0.6, { r: 0.02 }); cap(s, -14, 2.6, f + 0.46, 1.86, 0.56, 0.14, 21); bulkhead(s, { x: -14, y: 2.75 + 0.18, z: f + 0.01 }); inside(s, { x: -14.62, y: 1.16, z: f + 0.34, ry: -Math.PI + 0.12 }, () => { s.box(P, ENAMEL, 0.6, 0, 0, 1.16, 2.24, 0.05, { r: 0.01 }); hatch(s, 0.6, 0, -0.04, 1.0, 2.1, ENAMEL, { vent: true }); }); warning(s, { x: -12.9, y: 1.7, z: f + 0.02 }, 0.55, '関係者以外立入禁止', 'STAFF ONLY');
    for (const [k, y] of [[8.3, 0], [-8.3, 0], [15.7, 1]]) { bar(s, P, DEEP, [k + 0.42, 0.25, f + 0.14], [k + 0.42, 7.8, f + 0.14], 0.065, 0.065, 9); for (const q of [1.4, 3.6, 5.8]) s.rod(P, STEEL, k + 0.42, q, f + 0.14, 0.085, 0.07, { seg: 9 }); if (y) for (const q of [0.62, 0.74, 0.86]) bar(s, SURF.metal, 0x7d8388, [k + q, 0, f + 0.05], [k + q, 8.4, f + 0.05], 0.028, 0.028, 6); }
    for (const [i, q] of HALL.bushings.entries()) { s.box(P, 0x5b6864, q[0], 8.45, f + 0.03, 0.8, 0.8, 0.08, { r: 0.02 }); skirts(s, [q[0], 8.45, f + 0.08], [q[0], 8.45, 24.05], 9, 0.07, 0.17, BROWN, 14); s.rod(SURF.metal, ALU, q[0], 8.45, 24.14, 0.04, 0.12, { axis: 'z', seg: 8 }); if (!i) warning(s, { x: q[0] - 1.05, y: 8.5, z: f + 0.02 }, 0.7, '高圧危険', 'HIGH VOLTAGE'); }
    s.box(P, ENAMEL, 6.4, 1.25, f + 0.28, 1.1, 1.7, 0.36, { r: 0.02 }); hatch(s, 6.4, 1.25, f + 0.465, 0.98, 1.55, ENAMEL, { vent: true }); for (const k of [6.1, 6.4, 6.7]) bar(s, SURF.metal, 0x7d8388, [k, 2.1, f + 0.18], [k, 3.3, f + 0.18], 0.03, 0.03, 7); s.box(P, YELLOW, -6.45, 1.55, f + 0.38, 0.5, 0.7, 0.05, { r: 0.01 }); warning(s, { x: -6.45, y: 2.45, z: f + 0.02 }, 0.9, '火気厳禁', 'NO OPEN FLAME');
    for (const [k, w, h] of [[-10.6, 2.6, 0.5], [-17, 1.7, 0.6], [10.6, 2.4, 0.46], [16.8, 2.0, 0.7], [-4.9, 1.3, 0.42], [5.0, 1.0, 0.4]]) bank(s, k, f + 0.45, w, 0.8, h);
  });
  // The back: a plain door with a lamp, and the long sides with their ribs outside
  here(() => { const f = -HD; for (const e of [-1, 1]) s.box(SURF.poured, shade(CONC, 0.88), e * 1.72, 1.7, f - 0.12, 0.44, 3.4, 0.8, { r: 0.03 }); s.box(SURF.poured, shade(CONC, 0.9), 0, 3.4, f - 0.3, 3.9, 0.3, 1.2, { r: 0.03 }); cap(s, 0, 3.53, f - 0.42, 3.8, 0.9, 0.18, 33); bulkhead(s, { y: 3.8, z: f - 0.01, ry: Math.PI }); inside(s, { z: f + THICK + 0.02, y: 4.35 }, () => { s.box(SURF.paint, 0xd4d8d2, 0, 0, 0, 4.4, 0.9, 0.05, { r: 0.012 }); for (const e of [-1, 1]) { s.box(SURF.satin, 0x1c7a45, e * 1.85, 0, 0.03, 0.5, 0.16, 0.012); s.box(SURF.satin, 0x1c7a45, e * 1.85, 0, 0.03, 0.16, 0.5, 0.012); } lettering(s, '安全第一', 0.62, 0x1c5a38, { z: 0.03 }, { jp: true, weight: 800 }); }); for (const k of [-9, 9, 15]) bank(s, k, f - 0.45, 2.4, 0.8, 0.5); });
  for (const e of [-1, 1]) for (let i = 0; i <= 8; i++) here(() => {
    const zz = Math.max(-HD + 0.4, Math.min(HD - 0.4, -HD + i * BAY)), k = 0x55645d; s.box(SURF.poured, tone(), e * (HW + 0.12), 4.55, zz, 0.36, 9.1, 0.56, { r: 0.03 }); s.box(SURF.poured, shade(CONC, 0.8), e * (HW + 0.16), 0.6, zz, 0.46, 1.2, 0.7, { r: 0.03 }); if (i < 8) bank(s, e * (HW + 0.5), zz + BAY / 2, 0.7, 2.3, 0.35 + r() * 0.35); if (i === 0 || i === 8) return;
    // Steel column with its bracket for the crane rail
    s.plain = true; for (const q of [-1, 1]) s.box(P, k, e * 18.22 + q * 0.25, 4.2, zz, 0.035, 8.4, 0.42); s.box(P, k, e * 18.22, 4.2, zz, 0.5, 8.4, 0.03); s.plain = false; s.box(P, shade(k, 0.8), e * 18.22, 0.14, zz, 0.62, 0.28, 0.54, { r: 0.02 }); s.add(profile([[e * 18.0, 6.7], [e * 17.55, 7.2], [e * 17.55, 7.32], [e * 18.0, 7.32]], 0.3, { front: true, bevel: 0.01 }), P, k, { z: zz }); for (let q = 0; q < 6; q++) s.add(new THREE.BoxGeometry(0.012, 0.16, 0.43), SURF.satin, q % 2 ? YELLOW : 0x15161a, { x: e * 17.945, y: 0.6 + q * 0.16, z: zz });
    if (i % 2) { bar(s, SURF.metal, STEEL, [e * 17.93, 5.7, zz + 0.1], [e * 17.93, 8.2, zz + 0.1], 0.014, 0.014, 5); bulkhead(s, { x: e * 17.94, y: 5.6, z: zz, ry: -e * Q }); }
  });
  // Crane rails, trays of cable, pipes, the gallery
  here(() => {
    const N = HD - 0.6; s.plain = true;
    for (const e of [-1, 1]) { iron(s, P, 0x55645d, [e * 17.72, 7.43, -N], [e * 17.72, 7.43, N], 0.26, 'I', [0, 1, 0]); s.box(SURF.metal, 0x83888c, e * 17.72, 7.59, 0, 0.07, 0.07, N * 2); }
    for (const q of [-17.2, -16.7]) s.box(SURF.metal, 0x6b7276, q, 8.32, 0, 0.03, 0.12, N * 2); for (let i = 0; i < 76; i++) s.box(SURF.metal, 0x6b7276, -16.95, 8.28, -N + 0.3 + i * 0.59, 0.5, 0.025, 0.05); for (const [i, q] of [-17.1, -17.02, -16.93, -16.85, -16.78].entries()) rope(s, SURF.rubber, [0x1a1c1e, 0x26221f, 0x6b2a18, 0x1a1c1e, 0x33404a][i], Array.from({ length: 24 }, (_, j): V3 => [q + Math.sin(j * 1.7 + i) * 0.02, 8.33 + Math.sin(j * 2.3 + i * 2) * 0.008, -N + (j * N * 2) / 23]), 0.034, 1.2, 6);
    for (const [q, y, p, c] of [[16.7, 8.3, 0.17, 0x8f979a], [16.25, 8.38, 0.1, 0x9a4a22], [15.95, 8.4, 0.07, 0x2f5e8c]]) { s.rod(c === 0x8f979a ? SURF.metal : P, c, q, y, 0, p, N * 2, { axis: 'z', seg: 12 }); for (let j = 0; j < 8; j++) s.rod(P, shade(c, 0.6), q, y, -20.6 + j * 5.9, p * 1.45, 0.07, { axis: 'z', seg: 12 }); }
    for (let i = 0; i < 9; i++) { const k = -N + 0.4 + i * 5.45; for (const [a, b] of [[-17.25, -16.65], [15.8, 16.95]]) { s.box(P, 0x4d5a55, (a + b) / 2, a < 0 ? 8.22 : 8.1, k, b - a, 0.05, 0.05); for (const q of [a, b]) bar(s, P, 0x4d5a55, [q, 8.1, k], [q, 9.0, k], 0.01, 0.01, 4); } }
    const G = 4.2; s.box(P, 0x39423e, 17.75, G, 0, 1.36, 0.04, N * 2); for (const q of [17.08, 18.42]) s.box(P, 0x55645d, q, G - 0.05, 0, 0.05, 0.18, N * 2); for (let i = 0; i < 90; i++) s.box(SURF.metal, 0x565d60, 17.75, G + 0.03, -N + 0.25 + i * 0.5, 1.3, 0.02, 0.03); s.plain = false;
    railing(s, Array.from({ length: 9 }, (_, i): V3 => [17.1, G, -N + (i * N * 2) / 8])); for (let i = 1; i < 8; i++) iron(s, P, 0x55645d, [18.0, 3.1, -HD + i * BAY], [17.1, G - 0.1, -HD + i * BAY], 0.1); ladder(s, { x: 16.9, z: 12.2, ry: -Q }, 0, G, { cage: true });
  });
  // Roof: trusses, purlins, bent sheet, and the snow on it
  for (let i = 1; i < 8; i++) { inside(s, { x, z, ry }, () => truss(s, 0, -HD + i * BAY, 0)); s.bake(); }
  here(() => {
    for (const e of [-1, 1]) { for (let i = 0; i < 7; i++) { const u = e * (1 + i * 2.85); s.add(new THREE.BoxGeometry(0.09, 0.17, HD * 2 - 1), P, 0x4d5a55, { x: u, y: roofY(u) - 0.22, z: 0 }); }
      const n = 100; s.add(sheet((u, v) => { const px = e * v * (HW - 0.3), zz = (u - 0.5) * (HD * 2 - 0.9) * -e; return [px, roofY(px) - 0.09 + (Math.floor(u * n + 0.5) % 2 ? 0.035 : -0.02), zz]; }, n, 1, 0.02), P, 0x55605b, {}, 20); }
    const k = wobble(90), top: V3[][] = [], nx = 36, nz = 44; for (let i = 0; i <= nx; i++) top.push(Array.from({ length: nz + 1 }, (_, j): V3 => { const u = (i / nx) * 2 - 1, v = (j / nz) * 2 - 1, edge = Math.max(Math.abs(u), 0) > 0.999, px = u * (HW + 0.34 + 0.12 * k(v * 9, u)), end = Math.abs(v) > 0.999; return [px, roofY(Math.min(HW, Math.abs(px))) + (edge ? -0.16 : end ? 0 : 0.2 + 0.09 * k(u * 5, v * 6) + 0.05 * k(u * 17, v * 13)), v * (HD - 0.62)]; }));
    s.add(outward(grid(top), [0, 0, 0]), SURF.snow, WHITE, {}, 80); for (const e of [-1, 1]) { s.box(P, 0x55605b, e * (HW + 0.12), EAVE - 0.14, 0, 0.26, 0.24, HD * 2 - 1, { r: 0.02 }); inside(s, {}, () => icicles(s, -HD + 1, HD - 1, EAVE - 0.24, e * (HW + 0.22), 55 + e, true)); }
    // On the ridge: long vents, and two cowls
    for (const zz of [-13, 0, 13]) { s.box(P, 0x55645d, 0, RIDGE + 0.35, zz, 1.7, 0.9, 6.4, { r: 0.02 }); for (const e of [-1, 1]) for (let i = 0; i < 5; i++) s.add(new THREE.BoxGeometry(0.16, 0.02, 6.1), P, shade(ENAMEL, 0.45), { x: e * 0.88, y: RIDGE + 0.12 + i * 0.13, z: zz, rz: -e * 0.6 }); s.box(P, 0x4d5a55, 0, RIDGE + 0.86, zz, 2.1, 0.09, 6.7, { r: 0.02 }); cap(s, 0, RIDGE + 0.89, zz, 2.1, 6.6, 0.26, zz + 40, 12, 0.06); }
    for (const [px, zz] of [[9, 15], [-10.5, 8], [10, -12]]) { const y = roofY(px); s.rod(P, 0x5d6b64, px, y + 0.7, zz, 0.42, 1.5, { seg: 16 }); s.add(spun([[0.42, 0], [0.78, 0.12], [0.8, 0.3], [0.5, 0.52], [0.001, 0.6]], 18), P, 0x5d6b64, { x: px, y: y + 1.5, z: zz }, 34); s.ball(SURF.snow, WHITE, px, y + 2.02, zz, 0.66, 0.16, 0.66, 12); }
    bar(s, WORN, STEEL, [16.5, EAVE, 21.8], [16.5, 14.2, 21.8], 0.05, 0.02, 6);
  }, false);
  if (o.crane !== null) inside(s, { x, z, ry }, () => crane(s, 0, o.crane ?? HALL.craneZ, 0, o.trolley ?? HALL.hook[0]));
}

// ---- 4. Switchyard and small things --------------------------------------------------------------------------------
/** Square lattice mast from y0 to y1 with half widths w0 and w1. */
function lattice(s: Sculpt, y0: number, y1: number, w0: number, w1: number, n: number, k: number, c: Paint, o: { far?: boolean; grow?: number } = {}) {
  const at = (i: number) => { const t = o.grow ? 1 - (1 - i / n) ** o.grow : i / n; return [y0 + (y1 - y0) * t, w0 + (w1 - w0) * t]; }, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], kind = o.far ? 'flat' : 'L';
  for (let q = 0; q < 4; q++) { const [ax, az] = C[q], [bx, bz] = C[(q + 1) % 4], out: V3 = [(ax + bx) / 2, 0, (az + bz) / 2]; iron(s, P, c, [ax * w0, y0, az * w0], [ax * w1, y1, az * w1], k * 1.7, 'L', [-ax, 0, -az]);
    for (let i = 0; i < n; i++) { const [ya, wa] = at(i), [yb, wb] = at(i + 1), flip = (i + q) % 2; iron(s, P, c, flip ? [ax * wa, ya, az * wa] : [bx * wa, ya, bz * wa], flip ? [bx * wb, yb, bz * wb] : [ax * wb, yb, az * wb], k, kind, out); if (!o.far && wa > 0.7) iron(s, P, c, flip ? [bx * wa, ya, bz * wa] : [ax * wa, ya, az * wa], flip ? [ax * wb, yb, az * wb] : [bx * wb, yb, bz * wb], k, kind, out); iron(s, P, c, [ax * wb, yb, az * wb], [bx * wb, yb, bz * wb], k, kind, out); } }
}
/** Glass or porcelain discs strung from `a` to `b`, with a fitting at both ends. Not tied to a part: give it real places. */
export function insulator(s: Sculpt, a: V3, b: V3, o: { c?: Paint; r?: number } = {}) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(3, Math.round((len - 0.2) / 0.15)), r = o.r ?? 0.14, p = (len - 0.2) / n, pts: [number, number][] = [[0.02, 0], [0.02, 0.1]]; for (let i = 0; i < n; i++) { const y = 0.1 + i * p; pts.push([0.035, y + p * 0.05], [0.05, y + p * 0.3], [r * 0.7, y + p * 0.42], [r, y + p * 0.66], [r * 0.97, y + p * 0.72], [0.045, y + p * 0.62]); }
  s.add(spun([...pts, [0.02, len - 0.1], [0.02, len]], 12), SURF.porcelain, o.c ?? BROWN, along(a, b), 50); for (const q of [a, b]) s.ball(SURF.metal, STEEL, ...q, 0.045, 0.045, 0.045, 7);
}
/** Boxes of `frame` at `ry` 0: its two feet. */
export const frameSolids = (width: number, height: number): Solid[] => [-1, 1].map((e): Solid => [(e * width) / 2, 0, 0, 0.95, height, 0.95]);
/** Where lines hang from the beam of `frame`, at `ry` 0. */
export const frameTips = (width: number, height: number): V3[] => [-1, 0, 1].map((k) => [k * width * 0.3, height - 1.75, 0]);
/** Lattice portal along x: `width` between the middles of its legs. Three strings hang from the beam. */
export function frame(s: Sculpt, x: number, z: number, ry: number, width: number, height: number) {
  stand(s, x, z, ry, () => {
    const c = 0x6f787c, B = 0.62; for (const e of [-1, 1]) { s.box(SURF.poured, CONC, (e * width) / 2, 0.22, 0, 1.0, 0.44, 1.0, { r: 0.04 }); inside(s, { x: (e * width) / 2 }, () => { lattice(s, 0.4, height, 0.4, 0.27, Math.round(height / 0.85), 0.05, c); lattice(s, height, height + 1.3, 0.27, 0.02, 2, 0.045, c); }); bank(s, (e * width) / 2 + e * 0.2, 0.45, 0.75, 0.5, 0.32); }
    inside(s, { x: -width / 2, y: height - B / 2, rz: -Q }, () => lattice(s, 0.3, width - 0.3, B / 2, B / 2, Math.round(width / 0.75), 0.045, c)); snowLine(s, [-width / 2, height - 0.02, 0.28], [width / 2, height - 0.02, 0.28], 0.06, 0.05, 3); snowLine(s, [-width / 2, height - 0.02, -0.28], [width / 2, height - 0.02, -0.28], 0.06, 0.05, 4);
    for (const [tx, ty] of frameTips(width, height)) insulator(s, [tx, height - B, 0], [tx, ty, 0]); inside(s, { x: width / 2, y: 1.9, z: 0.42 }, () => warning(s, {}, 0.5, '感電注意', 'DANGER'));
  });
}
/** Outdoor circuit breaker for three lines, 3 wide, on a steel stand with its drive cabinets low down. Worked from -z. */
export function breaker(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry + Math.PI, () => {
    const c = 0x8a9391; s.box(SURF.poured, CONC, 0, 0.1, 0, 3.4, 0.2, 1.3, { r: 0.03 }); for (const e of [-1, 1]) { iron(s, P, STEEL, [-1.6, 1.42, e * 0.36], [1.6, 1.42, e * 0.36], 0.14, 'I', [0, 1, 0]); for (const k of [-1.45, 0, 1.45]) iron(s, P, STEEL, [k, 0.2, e * 0.36], [k, 1.36, e * 0.36], 0.12, 'I'); }
    for (const k of [-1.1, 0, 1.1]) {
      s.box(P, c, k, 0.82, 0.12, 0.86, 1.14, 0.66, { r: 0.03 }); hatch(s, k, 0.82, 0.45, 0.72, 0.98, c, { vent: true }); s.box(P, shade(c, 0.7), k, 1.42, 0.12, 0.92, 0.05, 0.76, { r: 0.01 }); s.rod(P, ENAMEL, k, 1.62, 0, 0.27, 0.34, { seg: 18 }); flange(s, k, 1.8, 0, 0.29, 'y', STEEL, 0.05);
      skirts(s, [k, 1.86, 0], [k, 2.92, 0], 11, 0.085, 0.19, BROWN, 16); s.box(P, ALU, k, 3.05, 0, 0.26, 0.24, 0.3, { r: 0.05 });
      for (const e of [-1, 1]) { skirts(s, [k, 3.08, e * 0.15], [k, 3.34, e * 0.95], 8, 0.06, 0.13, BROWN, 14); s.ball(SURF.metal, ALU, k, 3.4, e * 1.05, 0.085); s.box(SURF.metal, ALU, k, 3.44, e * 0.98, 0.05, 0.02, 0.4, { r: 0.004 }); }
      dial(s, k + 0.2, 1.12, 0.47, 0.055, 0.5, true); lampDot(s, k - 0.2, 1.14, 0.48, k ? '#5dff9a' : '#ff3a22', 0.02); lettering(s, 'RST'[Math.round(k / 1.1) + 1], 0.24, 0xd8dcd6, { x: k - 0.02, y: 0.86, z: 0.475 }, { weight: 700 }); cap(s, k, 1.44, 0.3, 0.84, 0.32, 0.09, 6 + k * 3);
    }
    bank(s, -1.2, 0.72, 0.9, 0.4, 0.3); bank(s, 1.0, -0.7, 1.2, 0.4, 0.28);
  });
}
const busStands = (a: V3, b: V3) => { const len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(len / 5)); return Array.from({ length: n + 1 }, (_, i): V3 => { const t = (0.4 + ((len - 0.8) * i) / n) / len; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }); };
/** Boxes of the stands under `busbars`, where they stand. */
export const busSolids = (a: V3, b: V3): Solid[] => busStands(a, b).map(([x, y, z]) => { const wide = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]); return [x, 0, z, wide ? 0.3 : 0.5, y - 1.1, wide ? 0.5 : 0.3]; });
/** Three aluminium tubes side by side from `a` to `b`, their middle line at those places, on porcelain and steel stands every 5 m. */
export function busbars(s: Sculpt, a: V3, b: V3) {
  const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz), sx = -dz / len, sz = dx / len, ry = Math.atan2(-dz, dx), gap = 0.75;
  for (const [i, [px, py, pz]] of busStands(a, b).entries()) stand(s, px, pz, ry, () => {
    const top = py - 0.72; s.box(SURF.poured, CONC, 0, 0.12, 0, 0.5, 0.24, 0.7, { r: 0.03 }); for (const e of [-1, 1]) iron(s, P, 0x6f787c, [0, 0.2, e * 0.16], [0, top, e * 0.16], 0.12, 'I', [0, 0, 1]); for (let y = 0.6; y < top - 0.3; y += 0.55) iron(s, P, 0x6f787c, [0.06, y, -0.16], [0.06, y + 0.45, 0.16], 0.045, 'flat', [1, 0, 0]); s.box(P, 0x6f787c, 0, top, 0, 0.16, 0.12, gap * 2 + 0.3, { r: 0.01 });
    for (const k of [-1, 0, 1]) { skirts(s, [0, top + 0.08, k * gap], [0, py - 0.08, k * gap], 6, 0.045, 0.1, i % 2 ? BROWN : BROWN, 12); s.box(SURF.metal, ALU, 0, py - 0.005, k * gap, 0.12, 0.13, 0.14, { r: 0.015 }); } cap(s, 0, top + 0.06, 0, 0.18, gap * 2, 0.05, i, 6); bank(s, 0.1, 0.35, 0.55, 0.4, 0.26);
  });
  for (const k of [-1, 0, 1]) { const o: V3 = [sx * k * gap, 0, sz * k * gap]; bar(s, SURF.metal, ALU, [a[0] + o[0], a[1], a[2] + o[2]], [b[0] + o[0], b[1], b[2] + o[2]], 0.045, 0.045, 10); for (const q of [a, b]) s.ball(SURF.metal, ALU, q[0] + o[0], q[1], q[2] + o[2], 0.07); } s.bake();
}
/** Bare line from `a` to `b`, `sag` metres lower in the middle. */
export function cable(s: Sculpt, a: V3, b: V3, sag: number, r = 0.016) { hang(s, SURF.rubber, 0x15181b, a, b, sag, r, Math.max(8, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 2.5)), 5); s.bake(); }

/** Lit window and lamp of the hut, at `ry` 0. */
export const KIOSK = { window: { p: [-0.62, 1.62, -1.12] as V3, w: 0.9, h: 0.7 }, lamp: [0.55, 2.42, -1.35] as V3 };
/** Control hut of sheet steel, 2.7 by 2.2 and 2.7 high, its door towards -z. */
export function kiosk(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry + Math.PI, () => {
    const c = ENAMEL, d = shade(c, 0.7); s.box(SURF.poured, CONC, 0, 0.1, 0, 2.9, 0.2, 2.4, { r: 0.03 }); s.box(P, shade(c, 0.9), 0, 1.36, 0, 2.6, 2.32, 2.1, { r: 0.02 });
    for (const e of [-1, 1]) { for (let i = 0; i < 9; i++) s.box(P, c, e * 1.31, 1.36, -0.92 + i * 0.23, 0.04, 2.2, 0.11, { r: 0.015 }); for (let i = 0; i < 11; i++) { const k = -1.18 + i * 0.236; if (e > 0 && (k < -0.0 || k > -0.05)) continue; s.box(P, c, k, 1.36, e * 1.06, 0.11, 2.2, 0.04, { r: 0.015 }); } for (const k of [-1.28, 1.28]) s.box(P, d, k, 1.36, e * 1.04, 0.1, 2.34, 0.1, { r: 0.015 }); }
    s.add(block([[-1.5, 2.5, -1.25], [1.5, 2.5, -1.25], [1.5, 2.5, 1.4], [-1.5, 2.5, 1.4], [-1.5, 2.74, -1.25], [1.5, 2.74, -1.25], [1.5, 2.62, 1.4], [-1.5, 2.62, 1.4]], 0.02), P, d); s.add(new THREE.BoxGeometry(3.04, 0.05, 0.05), P, STEEL, { y: 2.52, z: 1.42 }); cap(s, 0, 2.66, 0.06, 3.0, 2.6, 0.28, 12, 12, 0.08); icicles(s, -1.45, 1.45, 2.5, 1.4, 9);
    hatch(s, -0.55, 1.27, 1.055, 0.86, 2.06, shade(c, 1.12), { vent: true }); s.box(P, STEEL, -0.55, 0.24, 1.3, 0.95, 0.06, 0.44, { r: 0.01 }); warning(s, { x: -0.55, y: 1.72, z: 1.1 }, 0.46, '高圧危険', 'HIGH VOLTAGE');
    s.box(P, d, 0.62, 1.62, 1.065, 1.04, 0.84, 0.05, { r: 0.012 }); s.add(new THREE.PlaneGeometry(0.9, 0.7), SURF.glow, hdr('#ffb765', 0.9), { x: 0.62, y: 1.62, z: 1.094 }); s.box(SURF.satin, 0x1c1712, 0.44, 1.42, 1.096, 0.3, 0.3, 0.004); s.box(SURF.satin, 0x241c14, 0.86, 1.36, 1.096, 0.22, 0.18, 0.004); for (const k of [0.62]) s.box(P, d, k, 1.62, 1.1, 0.035, 0.72, 0.03); s.box(P, d, 0.62, 1.74, 1.1, 0.92, 0.03, 0.03); s.box(P, d, 0.62, 1.19, 1.12, 1.1, 0.05, 0.14, { r: 0.01 }); cap(s, 0.62, 1.21, 1.12, 1.0, 0.13, 0.06, 4, 5);
    bulkhead(s, { x: -0.55, y: 2.42, z: 1.06 }); inside(s, { x: 1.32, y: 1.0, z: 0.1, ry: Q }, () => { s.box(P, ORISON, 0, 0.35, 0.18, 0.8, 0.62, 0.34, { r: 0.03 }); s.add(new THREE.CircleGeometry(0.22, 20), SURF.satin, SOOT, { x: -0.12, y: 0.35, z: 0.353 }); for (const r of [0.08, 0.15, 0.21]) s.add(new THREE.TorusGeometry(r, 0.006, 4, 18), SURF.metal, STEEL, { x: -0.12, y: 0.35, z: 0.36 }); lettering(s, 'ORISON', 0.06, 0x1d56b4, { x: 0.26, y: 0.52, z: 0.354 }, { max: 0.2 }); for (const e of [-1, 1]) iron(s, P, STEEL, [e * 0.3, 0.02, 0], [e * 0.3, 0.02, 0.34], 0.04); });
    s.rod(P, STEEL, -1.0, 3.5, -0.8, 0.022, 1.7, { seg: 7 }); for (let i = 0; i < 4; i++) s.rod(SURF.metal, ALU, -1.0, 3.7 + i * 0.17, -0.8, 0.008, 0.7 - i * 0.12, { axis: 'x', seg: 5 }); for (const k of [-0.5, -0.3]) { bar(s, SURF.metal, 0x7d8388, [-1.36, 0, k], [-1.36, 2.3, k], 0.03, 0.03, 7); } inside(s, { x: -1.335, y: 1.3, z: 0.3, ry: -Q }, () => { s.box(P, 0x8a9391, 0, 0, 0.08, 0.5, 0.7, 0.16, { r: 0.02 }); dial(s, 0, 0.12, 0.17, 0.1, 0.4); });
    bank(s, 1.45, 0.6, 0.45, 0.9, 0.42); bank(s, 0.3, -1.2, 1.4, 0.45, 0.5); bank(s, 0.9, 1.35, 0.6, 0.35, 0.22);
  });
}
/** Places where a line of `pylon` hangs, at `ry` 0: three on each side, then the earth wire on top. The line runs along z. */
export const pylonTips = (h: number): V3[] => [...[0.66, 0.79, 0.92].flatMap((t, i) => [-1, 1].map((e): V3 => [e * h * [0.17, 0.22, 0.14][i], h * t - 1.5, 0])), [0, h, 0]];
/** Boxes of the four feet of `pylon`. */
export const pylonSolids = (h: number): Solid[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]): Solid => [a * h * 0.1, 0, b * h * 0.1, 0.8, h * 0.12, 0.8]);
/** Tower of a power line, its arms along x. `far` has a sixth of the triangles, for towers nobody reaches. */
export function pylon(s: Sculpt, x: number, z: number, ry: number, h: number, far = false) {
  stand(s, x, z, ry, () => {
    const c = 0x6b7479, k = h * 0.0028, b = h * 0.1, w = h * 0.026; if (!far) for (const [a, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { s.add(block([[a * b - 0.5, -0.1, q * b - 0.5], [a * b + 0.5, -0.1, q * b - 0.5], [a * b + 0.5, -0.1, q * b + 0.5], [a * b - 0.5, -0.1, q * b + 0.5], [a * b - 0.28, 0.6, q * b - 0.28], [a * b + 0.28, 0.6, q * b - 0.28], [a * b + 0.28, 0.6, q * b + 0.28], [a * b - 0.28, 0.6, q * b + 0.28]], 0.03), SURF.poured, CONC); bank(s, a * b + 0.2, q * b + 0.4, 0.9, 0.6, 0.35); }
    lattice(s, far ? 0 : 0.5, h * 0.6, b, w, far ? 4 : 7, k, c, { far, grow: 1.5 }); lattice(s, h * 0.6, h * 0.94, w, w * 0.8, far ? 4 : 8, k * 0.8, c, { far }); for (const a of [-1, 1]) for (const q of [-1, 1]) iron(s, P, c, [a * w * 0.8, h * 0.94, q * w * 0.8], [0, h, 0], k * 1.2, far ? 'flat' : 'L');
    pylonTips(h).slice(0, 6).forEach(([tx, ty]) => { const y = ty + 1.5, e = Math.sign(tx), kind = far ? 'flat' : 'L'; for (const q of [-1, 1]) { iron(s, P, c, [e * w * 0.9, y, q * w], [tx, y, 0], k * 1.1, kind); iron(s, P, c, [e * w * 0.9, y + h * 0.045, q * w * 0.9], [tx, y + 0.05, 0], k * 1.1, kind); if (!far) for (let i = 0; i < 4; i++) { const at = (t: number, u: number): V3 => [e * w * 0.9 + (tx - e * w * 0.9) * t, y + u * h * 0.045 * (1 - t), q * w * (1 - t)]; iron(s, P, c, at(i / 4, i % 2), at((i + 1) / 4, (i + 1) % 2), k * 0.7, 'L'); } } if (far) bar(s, SURF.porcelain, BROWN, [tx, y, 0], [tx, ty, 0], 0.09, 0.09, 5); else { insulator(s, [tx, y - 0.05, 0], [tx, ty, 0], { r: 0.15 }); bar(s, SURF.metal, STEEL, [tx, ty, -0.4], [tx, ty, 0.4], 0.03, 0.03, 6); } });
    if (!far) { inside(s, { x: 0, y: h * 0.12, z: b * 0.86 }, () => { iron(s, P, c, [-b * 0.9, 0, 0], [b * 0.9, 0, 0], 0.08); warning(s, { y: 0.1, z: 0.06 }, 0.9, '登るな危険', 'DO NOT CLIMB'); }); for (let i = 0; i < 22; i++) { const t = 0.12 + i * 0.022, g = 1 - (1 - t / 0.6) ** 1; s.rod(P, STEEL, b + (w - b) * g + 0.08, 0.5 + (h * 0.6 - 0.5) * (t / 0.6), b + (w - b) * g, 0.012, 0.24, { axis: 'x', seg: 5 }); } }
  });
}
/** Dry cooler: a low steel case 2.6 by 1.3 with two fans on top, 1.15 high. */
export function coolingFan(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry, () => {
    const c = 0x8a9391, d = shade(c, 0.6); for (const e of [-1, 1]) for (const k of [-0.5, 0.5]) s.box(P, STEEL, e * 1.1, 0.1, k, 0.16, 0.2, 0.14, { r: 0.01 }); s.box(P, c, 0, 0.6, 0, 2.6, 0.84, 1.26, { r: 0.03 }); s.box(P, d, 0, 1.04, 0, 2.66, 0.06, 1.32, { r: 0.012 });
    for (const e of [-1, 1]) { s.box(SURF.satin, SOOT, 0, 0.6, e * 0.632, 2.3, 0.64, 0.01, { r: 0.002 }); for (let i = 0; i < 44; i++) s.add(new THREE.BoxGeometry(0.012, 0.64, 0.03), SURF.alu, 0x8f989c, { x: -1.13 + i * 0.0526, y: 0.6, z: e * 0.645 }); for (const k of [-1.2, 0, 1.2]) s.box(P, c, k, 0.6, e * 0.65, 0.09, 0.84, 0.05, { r: 0.012 }); s.rod(P, 0x2f5e8c, -1.38, 0.42 + e * 0.12, e * 0.28, 0.05, 0.22, { axis: 'x', seg: 10 }); }
    for (const k of [-0.64, 0.64]) { s.add(spun([[0.5, 0], [0.56, 0], [0.54, 0.12], [0.49, 0.12], [0.48, 0.02]], 26), P, d, { x: k, y: 1.05, z: 0 }, 40); s.add(new THREE.CircleGeometry(0.5, 24), SURF.satin, SOOT, { x: k, y: 1.075, rx: -Q }); for (let i = 0; i < 5; i++) s.add(new THREE.BoxGeometry(0.4, 0.012, 0.2).rotateX(0.45).translate(0.25, 0, 0), P, 0x3a4144, { x: k, y: 1.11, ry: i * 1.257 + k }); s.rod(P, STEEL, k, 1.12, 0, 0.09, 0.08, { seg: 12 }); for (const r of [0.14, 0.24, 0.34, 0.44]) s.add(new THREE.TorusGeometry(r, 0.006, 4, 24).rotateX(Q), SURF.metal, 0x7b8286, { x: k, y: 1.17 }); for (let i = 0; i < 4; i++) s.add(new THREE.BoxGeometry(1.04, 0.012, 0.014), SURF.metal, 0x7b8286, { x: k, y: 1.172, ry: i * 0.785 }); }
    cap(s, 0, 1.06, 0.55, 2.5, 0.2, 0.08, 3, 7); inside(s, { x: 1.31, y: 0.66, ry: Q }, () => { hatch(s, 0, 0, 0, 0.7, 0.62, ORISON, {}); lettering(s, 'ORISON', 0.09, 0x1d56b4, { y: 0.17, z: 0.03 }); }); bank(s, 0.4, 0.75, 1.2, 0.35, 0.3); bank(s, -0.8, -0.7, 0.8, 0.35, 0.26);
  });
}
/** Four oil drums, two of them on a pallet and one fallen over: 2.8 wide and 1 high, for hiding behind. */
export function drumRow(s: Sculpt, x: number, z: number, ry: number, seed = 1) {
  stand(s, x, z, ry, () => {
    const r = seeded(seed * 71), ring: [number, number][] = [[0.001, 0.01], [0.27, 0.01], [0.285, 0], [0.295, 0.02], [0.285, 0.04], [0.285, 0.28], [0.298, 0.3], [0.285, 0.32], [0.285, 0.57], [0.298, 0.59], [0.285, 0.61], [0.285, 0.85], [0.295, 0.87], [0.285, 0.89], [0.27, 0.875], [0.001, 0.875]], cols = [0x2f5e8c, ENAMEL, 0x8f3a1c, YELLOW];
    const drum = (at: Place, c: Paint) => inside(s, at, () => { s.add(spun(ring, 22), old(0.3 + r() * 0.3), c, {}, 30); s.rod(SURF.metal, STEEL, 0.17, 0.885, 0, 0.035, 0.03, { seg: 10 }); s.rod(SURF.metal, STEEL, -0.18, 0.885, 0.04, 0.022, 0.025, { seg: 8 }); inside(s, { ry: r() * 1.2 - 0.6 }, () => { s.box(SURF.satin, CREAM, 0, 0.45, 0.283, 0.2, 0.17, 0.012, { r: 0.002 }); lettering(s, '絶縁油', 0.07, 0x15161a, { y: 0.47, z: 0.291 }, { jp: true, weight: 800, max: 0.17 }); s.box(SURF.satin, 0xb0261c, 0, 0.395, 0.29, 0.17, 0.02, 0.003); }); });
    for (const k of [-0.36, 0, 0.36]) s.box(SURF.wood, 0x6d5a42, -0.75, 0.05, k, 1.3, 0.1, 0.1, { r: 0.008 }); for (let i = 0; i < 6; i++) s.box(SURF.wood, shade(0x7d684c, 0.8 + r() * 0.4), -1.34 + i * 0.236, 0.115, 0, 0.17, 0.025, 0.92, { r: 0.006 });
    drum({ x: -1.07, y: 0.128, z: 0.04, ry: 0.3 }, cols[0]); drum({ x: -0.45, y: 0.128, z: -0.05, ry: -0.5 }, cols[1]); drum({ x: 0.28, z: 0.06, ry: 0.2 }, cols[2]); drum({ x: 0.78, y: 0.29, z: 0.12, rz: -Q, rx: 0 }, cols[3]); for (const [k, y, q] of [[-1.07, 1.0, 0.04], [-0.45, 1.0, -0.05], [0.28, 0.875, 0.06]]) cap(s, k, y, q, 0.52, 0.52, 0.12, k * 9 + 12, 8, 0.05); snowLine(s, [0.82, 0.29, 0.12], [1.62, 0.29, 0.12], 0.27, 0.06, 4); bank(s, 0.4, 0.42, 0.8, 0.35, 0.24); bank(s, -0.8, -0.5, 0.8, 0.3, 0.2);
  });
}
/** Boxes of `cabinetRow` at `ry` 0. */
export const cabinetSolids = (n = 4): Solid[] => [[0, 0, 0, n * 0.8 + 0.06, 2.16, 0.64]];
/** `n` electrical cabinets side by side, 0.8 wide and 2.15 high each, their doors towards -z. One stands open. */
export function cabinetRow(s: Sculpt, x: number, z: number, ry: number, n = 4, seed = 1) {
  stand(s, x, z, ry + Math.PI, () => {
    const r = seeded(seed * 37), gap = Math.floor(r() * n); s.box(P, DARK, 0, 0.05, 0, n * 0.8 + 0.02, 0.1, 0.56, { r: 0.01 });
    for (let i = 0; i < n; i++) {
      const k = (i - (n - 1) / 2) * 0.8, c = shade(i % 3 === 2 ? 0x9aa39c : ENAMEL, 0.9 + r() * 0.2); if (i !== gap) { s.box(P, shade(c, 0.85), k, 1.1, 0, 0.785, 2.0, 0.6, { r: 0.015 }); hatch(s, k, 1.1, 0.3, 0.72, 1.9, c, { vent: true, flip: i % 2 > 0 }); for (let j = 0; j < 3; j++) lampDot(s, k - 0.14 + j * 0.14, 1.88, 0.335, r() < 0.45 ? null : r() < 0.6 ? '#5dff9a' : '#ffb02a', 0.015); dial(s, k, 1.67, 0.328, 0.075, r(), true); s.box(SURF.paint, CREAM, k, 1.52, 0.33, 0.3, 0.06, 0.006, { r: 0.001 }); if (i % 2) warning(s, { x: k, y: 1.3, z: 0.332 }, 0.26, '高圧危険', 'HIGH VOLTAGE', { bolt: false }); continue; }
      // The open one: fuses, coils and a tangle of wire
      s.box(P, shade(c, 0.6), k, 1.1, -0.27, 0.785, 2.0, 0.06, { r: 0.01 }); for (const e of [-1, 1]) s.box(P, c, k + e * 0.38, 1.1, 0, 0.03, 2.0, 0.6, { r: 0.006 }); for (const y of [0.115, 2.085]) s.box(P, c, k, y, 0, 0.785, 0.03, 0.6, { r: 0.006 }); for (let j = 0; j < 4; j++) { const y = 0.45 + j * 0.42; s.box(SURF.metal, 0x8b9196, k, y, -0.21, 0.66, 0.05, 0.03, { r: 0.004 }); for (let q = 0; q < 5; q++) if (r() < 0.85) s.box(j % 2 ? SURF.polymer : SURF.porcelain, j % 2 ? [0x1d2022, 0x7a1f14, 0x2b3b4a][q % 3] : CREAM, k - 0.26 + q * 0.13, y, -0.15, 0.1, 0.19, 0.12, { r: 0.01 }); }
      for (let j = 0; j < 9; j++) { const a = k - 0.28 + r() * 0.56, b = k - 0.28 + r() * 0.56, y = 0.55 + Math.floor(r() * 3) * 0.42; rope(s, SURF.rubber, [0x9a2418, 0x1b1d1f, 0x1f4f8a, 0xb08a1c][j % 4], [[a, y, -0.08], [a + 0.02, y + 0.12, 0.0 + r() * 0.06], [b, y + 0.25, 0.02], [b, y + 0.34, -0.09]], 0.007, 0.06, 5); } lampDot(s, k + 0.2, 1.95, -0.2, '#ff3a22', 0.014);
      inside(s, { x: k - 0.38, y: 1.1, z: 0.3, ry: -1.95 }, () => { s.box(P, c, 0.38, 0, 0, 0.74, 1.94, 0.03, { r: 0.008 }); s.box(SURF.satin, 0xb9bdb2, 0.38, 0.2, -0.018, 0.4, 0.55, 0.004); for (let j = 0; j < 7; j++) s.box(SURF.satin, 0x3a3f42, 0.38, 0.4 - j * 0.065, -0.022, 0.3 - (j % 3) * 0.05, 0.012, 0.003); });
    }
    // The back is what one meets from the other side: pressed panels, vents, cables coming down into boxes
    for (let i = 0; i < n; i++) inside(s, { x: (i - (n - 1) / 2) * 0.8, z: -0.3, ry: Math.PI }, () => {
      const c = shade(i % 3 === 2 ? 0x9aa39c : ENAMEL, 0.95), low = i % 2 > 0; s.box(P, c, 0, 1.12, 0.012, 0.7, 1.82, 0.03, { r: 0.012 }); s.box(P, shade(c, 0.82), 0, low ? 1.5 : 0.72, 0.03, 0.56, low ? 0.8 : 0.7, 0.02, { r: 0.01 });
      const vy = low ? 0.62 : 1.66; s.box(SURF.satin, DARK, 0, vy, 0.028, 0.5, 0.44, 0.01, { r: 0.004 }); for (let j = 0; j < 8; j++) s.box(P, c, 0, vy - 0.18 + j * 0.052, 0.036, 0.47, 0.022, 0.022, { rx: 0.6, r: 0.003 });
      bolts(s, [[-0.32, 0.26, 0.028], [0.32, 0.26, 0.028], [-0.32, 1.12, 0.028], [0.32, 1.12, 0.028], [-0.32, 1.98, 0.028], [0.32, 1.98, 0.028]], 'z', 0.012, 0x8b9196);
      if (low) { warning(s, { x: 0, y: 1.62, z: 0.043 }, 0.3, '高圧危険', 'HIGH VOLTAGE'); s.box(P, YELLOW, 0, 1.2, 0.042, 0.5, 0.03, 0.004); } else { s.box(SURF.satin, 0x2a2e2f, 0.08, 0.72, 0.07, 0.26, 0.34, 0.09, { r: 0.012 }); s.box(SURF.paint, CREAM, 0.08, 0.8, 0.117, 0.16, 0.05, 0.003); for (const k of [0.02, 0.08, 0.14]) s.limb(SURF.rubber, [0x15181b, 0x7a2a1c, 0x15181b][Math.round(k * 16) % 3], [k, 0.89, 0.07], [k + 0.04, 2.1, 0.05], [[0, 0.014, 0.014], [0.5, 0.014, 0.014, 0.02], [1, 0.014, 0.014]], { seg: 7, smooth: 1 }); lettering(s, `B-${seed}${i + 1}`, 0.07, 0x20262a, { x: -0.2, y: 0.98, z: 0.043 }, { weight: 800 }); }
    });
    s.box(P, STEEL, 0, 2.13, 0, n * 0.8 + 0.04, 0.05, 0.64, { r: 0.01 }); for (let i = 0; i < n; i++) if (i % 2) s.rod(SURF.metal, 0x7d8388, (i - (n - 1) / 2) * 0.8, 2.45, -0.1, 0.045, 0.62, { seg: 8 });
  });
}
/** Two screens of the desk: middle, size, and how far they lean back. At `ry` 0, facing -z. */
export const DESK = { screens: [-0.78, 0.78].map((x) => ({ p: [x, 1.32, 0.06] as V3, rx: 0.12 })) };
/** Control desk 3.2 wide and 1.45 high, to be worked from -z. */
export function controlDesk(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry + Math.PI, () => {
    const c = ENAMEL, d = shade(c, 0.7), r = seeded(5); for (const [k, w] of [[-1.06, 1.04], [0, 1.04], [1.06, 1.04]]) {
      s.add(profile([[-0.42, 0.1], [0.2, 0.1], [0.2, 0.68], [0.46, 0.7], [0.46, 0.78], [0.02, 0.98], [-0.02, 1.02], [-0.42, 1.02]], w, { bevel: 0.012, round: 0.02 }), P, c, { x: k }); s.box(P, d, k, 0.05, -0.12, w - 0.06, 0.1, 0.56, { r: 0.01 }); hatch(s, k, 0.4, 0.2, w * 0.8, 0.48, c, { vent: true });
      if (k) inside(s, { x: k, y: 0.885, z: 0.245, rx: -Q + 0.43 }, () => { s.box(SURF.satin, 0x2a3033, 0, 0, 0, w * 0.93, 0.42, 0.016, { r: 0.006 }); for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) { const bx = -0.4 + i * 0.1, by = -0.14 + j * 0.09, q = r(); if (q < 0.18) continue; if (q > 0.72) s.box(SURF.glow, hdr(['#ffb02a', '#5dff9a', '#ff3a22', '#ffb02a'][Math.floor(r() * 4)], 1.4), bx, by, 0.018, 0.052, 0.04, 0.02, { r: 0.006 }); else if (q > 0.6) { s.rod(SURF.satin, DARK, bx, by, 0.022, 0.026, 0.035, { axis: 'z', seg: 10 }); s.box(SURF.paint, CREAM, bx, by + 0.012, 0.041, 0.006, 0.024, 0.003); } else s.box(SURF.polymer, [0xb9bdb2, 0x7a1f14, 0x8f8a78][Math.floor(r() * 3)], bx, by, 0.018, 0.052, 0.04, 0.022, { r: 0.006 }); } for (let i = 0; i < 4; i++) dial(s, -0.36 + i * 0.24, 0.145, 0.006, 0.05, r(), true); });
    }
    for (const { p: [px, , pz] } of DESK.screens) { s.box(SURF.satin, 0x1a1f22, -px, 1.06, -pz - 0.12, 0.1, 0.2, 0.05, { r: 0.012 }); s.box(SURF.satin, 0x1a1f22, -px, 1.028, -pz - 0.12, 0.34, 0.016, 0.2, { r: 0.006 }); } // Feet of the two screens
    s.box(P, d, 0, 1.13, -0.2, 0.7, 0.22, 0.36, { r: 0.02 }); for (const k of [-0.2, 0, 0.2]) dial(s, k, 1.14, -0.02, 0.08, r(), true); s.rod(SURF.polymer, 0x9a2418, 1.4, 1.05, -0.2, 0.06, 0.06, { seg: 12 }); inside(s, { x: 1.38, y: 1.045, z: -0.1 }, () => { s.box(SURF.polymer, 0x1b1d1f, 0, 0.03, 0, 0.2, 0.06, 0.2, { r: 0.015 }); s.add(new THREE.CapsuleGeometry(0.022, 0.2, 3, 8).rotateZ(Q), SURF.polymer, 0x1b1d1f, { y: 0.085, z: -0.04 }); }); s.rod(SURF.porcelain, 0xd8d6cc, -1.42, 1.07, -0.12, 0.038, 0.09, { seg: 12 }); s.box(SURF.satin, 0xc9c6b6, -0.1, 0.795, 0.4, 0.3, 0.012, 0.18, { ry: 0.14, r: 0.002, rx: 0.42 });
  });
}
/** Boxes of `pipes` at `ry` 0. */
export const pipeSolids = (len: number): Solid[] => [[0, 0, 0, len, 1.24, 0.95]];
/** Bundle of thick pipes on concrete saddles, `len` along x and 1.2 high: long low cover. */
export function pipes(s: Sculpt, x: number, z: number, ry: number, len: number, o: { snow?: boolean } = {}) {
  stand(s, x, z, ry, () => {
    const n = Math.max(2, Math.round(len / 2.6)); for (let i = 0; i < n; i++) { const k = -len / 2 + 0.4 + (i * (len - 0.8)) / (n - 1); s.add(block([[k - 0.2, 0, -0.5], [k + 0.2, 0, -0.5], [k + 0.2, 0, 0.5], [k - 0.2, 0, 0.5], [k - 0.14, 0.46, -0.42], [k + 0.14, 0.46, -0.42], [k + 0.14, 0.46, 0.42], [k - 0.14, 0.46, 0.42]], 0.02), SURF.poured, CONC); for (const [q, y, r] of [[-0.22, 0.62, 0.225], [0.25, 0.58, 0.19]]) s.add(new THREE.TorusGeometry(r, 0.018, 4, 16, Math.PI).rotateY(Q), P, STEEL, { x: k, y, z: q }); }
    s.rod(P, ENAMEL, 0, 0.62, -0.22, 0.215, len, { axis: 'x', seg: 20 }); s.rod(SURF.metal, 0x9aa1a5, 0, 0.58, 0.25, 0.18, len, { axis: 'x', seg: 18 }); s.rod(P, 0x8f3a1c, 0, 0.99, -0.12, 0.13, len, { axis: 'x', seg: 14 }); s.rod(P, 0x2f5e8c, 0, 0.93, 0.18, 0.08, len, { axis: 'x', seg: 12 });
    for (let i = 0; i < len / 0.9; i++) s.rod(SURF.metal, 0x767d82, -len / 2 + 0.3 + i * 0.9, 0.58, 0.25, 0.186, 0.03, { axis: 'x', seg: 18 }); for (const e of [-1, 1]) { flange(s, e * (len / 2 - 0.03), 0.62, -0.22, 0.31, 'x', shade(ENAMEL, 0.7), 0.06); flange(s, e * (len / 2 - 0.03), 0.99, -0.12, 0.19, 'x', 0x5e2714, 0.05); flange(s, e * len * 0.18, 0.62, -0.22, 0.31, 'x', shade(ENAMEL, 0.7), 0.09); }
    inside(s, { x: len * 0.18 }, () => { s.ball(P, 0x8f3a1c, 0, 0.99, -0.12, 0.2, 0.18, 0.2, 12); s.rod(P, 0x5e2714, 0, 1.15, -0.12, 0.07, 0.14, { seg: 10 }); wheel(s, { y: 1.24, z: -0.12, rx: -Q }, 0.17, YELLOW); }); inside(s, { x: -len * 0.12, y: 0.99, z: -0.25, ry: Math.PI }, () => { s.rod(SURF.metal, STEEL, 0, 0.1, 0, 0.02, 0.2, { seg: 6 }); dial(s, 0, 0.24, 0.0, 0.08, 0.6); }); for (const e of [-1, 1]) s.box(SURF.satin, 0xd8dcd6, -len * 0.3, 0.62, -0.22 + e * 0.213, 0.4, 0.12, 0.012, { r: 0.002 });
    if (o.snow !== false) { snowLine(s, [-len / 2, 0.99, -0.12], [len / 2, 0.99, -0.12], 0.12, 0.05, 3); snowLine(s, [-len / 2, 0.58, 0.27], [len / 2, 0.58, 0.27], 0.17, 0.05, 7); bank(s, -len * 0.25, 0.5, len * 0.22, 0.35, 0.3); bank(s, len * 0.3, -0.5, len * 0.15, 0.35, 0.26); }
  });
}
const stepsOf = (h: number) => { const n = Math.max(1, Math.round(h / 0.19)); return { n, rise: h / n, run: 0.27 }; };
/** Boxes of `stairs` at `ry` 0: one for every two steps, low enough to walk up, and the landing. */
export const stairSolids = (h: number, w = 1.2): Solid[] => { const { n, rise, run } = stepsOf(h), out: Solid[] = []; for (let i = 0; i < n; i++) out.push([0, 0, ((n - 1) / 2 - i) * run, w, rise * (i + 1), run]); out.push([0, 0, (-n / 2) * run - 0.5, w, h, 1]); return out; };
/** Steel stairs with a landing, going up towards -z, `h` high. The foot is at +z. */
export function stairs(s: Sculpt, x: number, z: number, ry: number, h: number, w = 1.2) {
  stand(s, x, z, ry, () => {
    const { n, rise, run } = stepsOf(h), z0 = (n / 2) * run, z1 = -z0, c = 0x56645e; for (const e of [-1, 1]) { s.add(profile([[z0 + 0.1, 0], [z0 + 0.1, 0.12], [z1, h], [z1, h - 0.26], [z0 - 0.16, 0]], 0.05, { bevel: 0.006 }), P, c, { x: (e * w) / 2 }); s.box(P, c, (e * w) / 2, h - 0.08, z1 - 0.5, 0.05, 0.16, 1.0, { r: 0.006 }); for (const q of [z1 - 0.08, z1 - 0.94]) s.box(P, c, (e * w) / 2, h / 2, q, 0.08, h, 0.08, { r: 0.008 }); railing(s, [[(e * w) / 2, 0.15, z0], [(e * w) / 2, h, z1], [(e * w) / 2, h, z1 - 0.96]]); }
    for (let i = 0; i < n; i++) { const y = rise * (i + 1), q = z0 - (i + 0.5) * run; s.box(P, 0x3f4a45, 0, y - 0.02, q, w - 0.04, 0.035, run + 0.02, { r: 0.006 }); s.box(P, YELLOW, 0, y - 0.018, q + run / 2, w - 0.04, 0.042, 0.03, { r: 0.006 }); s.box(P, 0x333c38, 0, y - rise / 2 - 0.02, q - run / 2, w - 0.05, rise, 0.01); } s.box(P, 0x3f4a45, 0, h - 0.02, z1 - 0.5, w, 0.035, 1.0, { r: 0.006 }); for (let i = 0; i < 7; i++) s.box(SURF.metal, 0x5f676a, 0, h + 0.002, z1 - 0.12 - i * 0.13, w - 0.06, 0.012, 0.02);
  });
}

// ---- 5. Arcs -------------------------------------------------------------------------------------------------------
const MAX = 10, STEM = 26, FORK = 5, TWIG = 7, STRIPS = MAX * (STEM + FORK * TWIG), ARC_VERTEX = 'attribute vec2 aGlow; varying vec2 vGlow; void main() { vGlow = aGlow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const ARC_FRAGMENT = 'varying vec2 vGlow; void main() { float d = abs(vGlow.x), core = 1.0 - smoothstep(0.04, 0.16, d), halo = pow(max(0.0, 1.0 - d), 3.0); gl_FragColor = vec4((vec3(0.9, 0.96, 1.0) * core * 7.0 + vec3(0.12, 0.34, 1.0) * halo * 1.5) * vGlow.y, 1.0); }';
interface Bolt { from: THREE.Vector3; to: THREE.Vector3; left: number; span: number; next: number; bright: number; pts: Float32Array; forks: Float32Array; root: Int8Array }
/**
 * Lightning between two points: up to ten at once in one draw call. It has no light of its own; flash a lamp of the map with
 * `glow`, the brightness of the strongest arc from 0 to 1. Nothing is made anew while it runs.
 */
export class Arcs {
  readonly mesh: THREE.Mesh;
  glow = 0;
  private bolts: Bolt[] = Array.from({ length: MAX }, () => ({ from: new THREE.Vector3(), to: new THREE.Vector3(), left: 0, span: 1, next: 0, bright: 1, pts: new Float32Array((STEM + 1) * 3), forks: new Float32Array(FORK * (TWIG + 1) * 3), root: new Int8Array(FORK) }));
  private pos = new Float32Array(STRIPS * 12);
  private shine = new Float32Array(STRIPS * 8);
  private geo = new THREE.BufferGeometry();
  private n = 0;
  private place: THREE.BufferAttribute;
  private look: THREE.BufferAttribute;

  constructor() {
    const idx = new Uint16Array(STRIPS * 6); for (let i = 0; i < STRIPS; i++) { const a = i * 4; idx.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], i * 6); }
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1)); this.geo.setAttribute('position', (this.place = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))); this.geo.setAttribute('aGlow', (this.look = new THREE.BufferAttribute(this.shine, 2).setUsage(THREE.DynamicDrawUsage))); this.geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: ARC_VERTEX, fragmentShader: ARC_FRAGMENT })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.userData.noShadow = true;
  }

  /** Starts one. With all ten busy, the one nearest its end makes room. */
  strike(from: THREE.Vector3, to: THREE.Vector3, secs: number) {
    let b = this.bolts[0]; for (const q of this.bolts) if (q.left < b.left) b = q; b.from.copy(from); b.to.copy(to); b.left = b.span = Math.max(0.05, secs); b.next = 0;
  }

  update(dt: number, eye: THREE.Vector3) {
    this.n = 0; this.glow = 0;
    for (const b of this.bolts) {
      if (b.left <= 0) continue; b.left -= dt; if (b.left <= 0) continue;
      b.next -= dt; if (b.next <= 0) { this.shape(b); b.next = 0.03 + Math.random() * 0.06; b.bright = Math.random() < 0.16 ? 0.12 : 0.55 + Math.random() * 0.45; }
      const k = b.bright * Math.min(1, b.left / (b.span * 0.25)), wide = 0.09 + 0.012 * b.from.distanceTo(b.to); this.glow = Math.max(this.glow, k);
      for (let i = 0; i < STEM; i++) this.strip(b.pts, i * 3, wide, wide, k, k, eye); for (let f = 0; f < FORK; f++) if (b.root[f] >= 0) for (let i = 0; i < TWIG; i++) this.strip(b.forks, (f * (TWIG + 1) + i) * 3, wide * 0.6 * (1 - i / TWIG), wide * 0.6 * (1 - (i + 1) / TWIG), k * 0.7 * (1 - i / TWIG), k * 0.7 * (1 - (i + 1) / TWIG), eye);
    }
    this.geo.setDrawRange(0, this.n * 6); this.mesh.visible = this.n > 0; if (this.n) this.place.needsUpdate = this.look.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }

  /** A new crooked way across: big slow bends with small sharp ones on top, lifted a little by its own heat. */
  private shape(b: Bolt) {
    const { from, to, pts, forks, root } = b, len = from.distanceTo(to), p = Math.random() * 9, q = Math.random() * 9, big = len * 0.075, small = len * 0.028;
    for (let i = 0; i <= STEM; i++) { const t = i / STEM, w = Math.sin(t * Math.PI), e = i && i < STEM ? 1 : 0, j = i * 3; pts[j] = from.x + (to.x - from.x) * t + (Math.sin(t * 7 + p) * big * w + (Math.random() - 0.5) * 2 * small) * e; pts[j + 1] = from.y + (to.y - from.y) * t + (Math.sin(t * 6 + q) * big * w + len * 0.05 * w + (Math.random() - 0.5) * 2 * small) * e; pts[j + 2] = from.z + (to.z - from.z) * t + (Math.sin(t * 8 + p + q) * big * w + (Math.random() - 0.5) * 2 * small) * e; }
    for (let f = 0; f < FORK; f++) {
      root[f] = Math.random() < 0.7 ? 2 + Math.floor(Math.random() * (STEM - 6)) : -1; if (root[f] < 0) continue; const r = root[f] * 3, step = (len * (0.1 + Math.random() * 0.2)) / TWIG, go = Math.random() * 0.8 + 0.2; let x = pts[r], y = pts[r + 1], z = pts[r + 2]; const vx = ((to.x - from.x) / len) * go + (Math.random() - 0.5) * 1.5, vy = ((to.y - from.y) / len) * go + (Math.random() - 0.62) * 1.5, vz = ((to.z - from.z) / len) * go + (Math.random() - 0.5) * 1.5;
      for (let i = 0; i <= TWIG; i++) { const j = (f * (TWIG + 1) + i) * 3; forks[j] = x; forks[j + 1] = y; forks[j + 2] = z; x += (vx + (Math.random() - 0.5) * 1.4) * step; y += (vy + (Math.random() - 0.5) * 1.4) * step; z += (vz + (Math.random() - 0.5) * 1.4) * step; }
    }
  }
  /** One piece as a ribbon turned to the eye. Written out in numbers: it runs some hundred times a frame. */
  private strip(a: Float32Array, i: number, w0: number, w1: number, k0: number, k1: number, eye: THREE.Vector3) {
    const x = a[i], y = a[i + 1], z = a[i + 2], X = a[i + 3], Y = a[i + 4], Z = a[i + 5], dx = X - x, dy = Y - y, dz = Z - z, ex = eye.x - x, ey = eye.y - y, ez = eye.z - z; let sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex; const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
    const P = this.pos, G = this.shine, o = this.n * 12, g = this.n++ * 8; P[o] = x + sx * w0; P[o + 1] = y + sy * w0; P[o + 2] = z + sz * w0; P[o + 3] = x - sx * w0; P[o + 4] = y - sy * w0; P[o + 5] = z - sz * w0; P[o + 6] = X + sx * w1; P[o + 7] = Y + sy * w1; P[o + 8] = Z + sz * w1; P[o + 9] = X - sx * w1; P[o + 10] = Y - sy * w1; P[o + 11] = Z - sz * w1;
    G[g] = 1; G[g + 1] = k0; G[g + 2] = -1; G[g + 3] = k0; G[g + 4] = 1; G[g + 5] = k1; G[g + 6] = -1; G[g + 7] = k1;
  }
}

// ---- Boxes ---------------------------------------------------------------------------------------------------------
export const SOLIDS: Record<string, Solid[]> = {
  transformer: faced([[0, 0, 0, 3.18, 0.2, 4.18], [0, 0.2, 0, 1.6, 2.2, 2.5], [1.12, 0.5, 0, 0.62, 1.65, 2.2], [-1.1, 0.5, 0, 0.58, 1.65, 2.2], [0, 2.4, -0.78, 2.24, 0.95, 0.62], [0, 2.4, 0.4, 1.5, 0.35, 0.36], [0.32, 0.8, 1.36, 0.66, 1.02, 0.34]]),
  turbineSet: [[0, 0, 0, 3.2, 0.87, 12], [0, 0.87, -5.22, 1.2, 1.15, 1.06], [0, 0.87, -3.85, 1.5, 1.8, 1.7], [0, 0.87, -1.1, 2.4, 1.98, 2.8], [0, 0.87, 0.75, 0.9, 1.28, 0.9], [0, 0.87, 2.95, 2.24, 1.95, 3.4], [0, 0.87, 5.3, 1.12, 1.45, 1.2]],
  switchboard: [[0, 0, 0, 3.1, 2.44, 0.66]],
  gatePost: [[0, 0, 0, 0.94, 4.24, 0.94]],
  gateBent: [[0, 0, -0.1, 2.9, 0.72, 0.9], [0, 0, 0, 2.95, 0.3, 2.7]],
  breaker: faced([[0, 0, 0, 3.4, 0.2, 1.3], [0, 0.2, 0.05, 3.1, 1.28, 0.84], [-1.1, 1.48, 0, 0.4, 1.7, 0.4], [0, 1.48, 0, 0.4, 1.7, 0.4], [1.1, 1.48, 0, 0.4, 1.7, 0.4]]),
  kiosk: [[0, 0, 0, 2.7, 2.7, 2.2]], coolingFan: [[0, 0, 0, 2.66, 1.17, 1.32]], drumRow: [[-0.76, 0, 0, 1.32, 1.02, 0.8], [0.28, 0, 0.06, 0.6, 0.9, 0.6], [1.22, 0, 0.12, 0.9, 0.6, 0.6]],
  cabinetRow: [[0, 0, 0, 3.26, 2.16, 0.64]], controlDesk: faced([[0, 0, 0, 3.2, 1.02, 0.86], [0, 1.02, -0.2, 2.2, 0.4, 0.42]]),
};
/** Boxes of a part standing at `x`, `z`, turned by the nearest quarter. */
export const solidsOf = (name: string, x: number, z: number, ry: number): Solid[] => solidsAt(SOLIDS[name] ?? [], x, z, ry);
