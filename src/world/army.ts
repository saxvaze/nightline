import * as THREE from 'three';
import { radioSet } from './alpine';
import { bank, bar, belt, blanket, block, bolts, inside, iron, lettering, old, panel, rope, shade, sheet, snowLine, solidsAt, spun, stand, turnTo, warning, wobble, type Paint, type Solid } from './forge';
import { hdr } from './materials';
import { seeded } from './random';
import { SURF, Sculpt, grid, outward, place, profile, tube, type Place, type Ring, type V3 } from './sculpt';
import { OLD_WOOD, PAINTED, PLANED } from './timber';

/**
 * Wrecks of an old war, in olive and rust, and what Orison has put up beside them, in white and blue. Nothing here drives
 * or fires: it is cover. Every part stands on y 0 with its middle at `x`, `z`; its front looks towards -z before `ry`.
 * `ry` is in radians. `SOLIDS` are its boxes at `ry` 0, and `solidsOf` turns them by the nearest quarter.
 */
const OLIVE = 0x78825a, DARK = 0x1a1b1c, STEEL = 0x55524e, SOOT = 0x0b0a0a;
const P = old(0.42), WORN = old(0.62), RUIN = old(0.92);

// ---- Shared pieces -------------------------------------------------------------------------------------------------
/** One link of a track, its pad down and the guide horn up, `w` wide and `l` long. */
function link(s: Sculpt, w: number, l: number, seed: number, plain = false) {
  const c = shade(0x3c342e, 0.75 + ((seed * 37) % 10) * 0.05);
  if (plain) { s.add(new THREE.BoxGeometry(w, 0.05, l * 0.86), WORN, c, { y: 0 }); return; }
  s.box(WORN, c, 0, 0, 0, w, 0.045, l * 0.84, { r: 0.01 });
  for (const e of [-1, 1]) { s.add(new THREE.BoxGeometry(w * 0.4, 0.026, 0.034), WORN, shade(c, 0.8), { x: e * w * 0.25, y: -0.03, z: e * l * 0.16, ry: e * 0.22 }); s.add(new THREE.BoxGeometry(0.04, 0.05, l * 1.02), SURF.metal, 0x4a4038, { x: e * w * 0.49, y: 0.002 }); }
  s.add(new THREE.CylinderGeometry(0.012, 0.045, 0.085, 4), WORN, shade(c, 1.1), { y: 0.06, ry: Math.PI / 4 });
  s.add(new THREE.CylinderGeometry(0.017, 0.017, w * 0.94, 5).rotateZ(Math.PI / 2), SURF.metal, 0x3a332e, { y: 0, z: l * 0.46 });
}
/** Track lying along a curve, for one that came off: points in the middle of the track, `twist` rolls it over along the way. */
function strip(s: Sculpt, pts: V3[], w: number, l: number, twist: (t: number) => number = () => 0, seed = 1) {
  const k = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), n = Math.floor(k.getLength() / l), side = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i <= n; i++) {
    const p = k.getPointAt(i / n), z = k.getTangentAt(i / n), x = side.clone().addScaledVector(z, -side.dot(z)).normalize(), y = new THREE.Vector3().crossVectors(z, x); side.copy(x); const a = twist(i / n);
    inside(s, new THREE.Matrix4().makeBasis(x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), y.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, -Math.sin(a)), z).setPosition(p), () => link(s, w, l, i + seed));
  }
}
/** Dished steel wheel with a rubber rim, the outside towards +x. */
function roadWheel(s: Sculpt, x: number, y: number, z: number, r: number, w: number, side: 1 | -1, o: { rim?: boolean; seed?: number; paint?: Paint } = {}) {
  const c = o.paint ?? OLIVE, m = turnTo(x, y, z, side > 0 ? 'x' : '-x');
  if (o.rim !== false) s.add(spun([[r * 0.8, -w / 2], [r * 0.96, -w / 2], [r, -w * 0.38], [r, w * 0.38], [r * 0.96, w / 2], [r * 0.8, w / 2]], 22), SURF.tyre, 0x161718, m, 30);
  s.add(spun([[r * 0.8, -w / 2], [r * 0.82, w * 0.46], [r * 0.74, w * 0.46], [r * 0.7, w * 0.1], [r * 0.4, w * 0.02], [r * 0.34, w * 0.4], [r * 0.2, w * 0.55], [r * 0.18, w * 0.68], [0.001, w * 0.7]], 22), P, shade(c, 0.9), m, 34);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + (o.seed ?? 0); s.rod(SURF.metal, 0x4c443c, x + side * w * 0.44, y + Math.sin(a) * r * 0.27, z + Math.cos(a) * r * 0.27, 0.014, 0.02, { axis: 'x', seg: 6 }); if (i % 2) s.rod(SURF.rubber, SOOT, x + side * w * 0.1, y + Math.sin(a) * r * 0.55, z + Math.cos(a) * r * 0.55, 0.045, 0.012, { axis: 'x', seg: 8 }); }
}
/** Burnt paint round a hole, darkest in the middle. Lies on the plane z 0 of its place, `out` is the colour round about. */
function scorch(s: Sculpt, r0: number, r1: number, out: Paint, seed: number, up = 0.5, low = -9, high = 9) {
  const w = wobble(seed), rows: V3[][] = [], n = 26; for (let i = 0; i <= 5; i++) rows.push(Array.from({ length: n }, (_, j): V3 => { const a = (j / n) * 6.283, r = r0 + (r1 - r0) * (i / 5) * (0.75 + 0.3 * w(Math.cos(a) * 2, Math.sin(a) * 2) + up * Math.max(0, Math.sin(a))); return [Math.cos(a) * r, Math.min(high, Math.max(low, Math.sin(a) * r)), 0]; }));
  const g = grid(rows, { ring: true }), was = new Sculpt(); was.add(outward(g, [0, 0, -5]), P, out); const m = (was as unknown as { parts: THREE.BufferGeometry[] }).parts[0], c = m.attributes.color, p = m.attributes.position, ink = new THREE.Color(SOOT), far = shade(out, 0.74), /* the plate round it is shaded by its far corners, this ring by its own points */ q = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getY(i)), end = r0 + (r1 - r0) * (0.75 + 0.3 * w(Math.cos(a) * 2, Math.sin(a) * 2) + up * Math.max(0, Math.sin(a))), t = Math.min(1, Math.max(0, (r - r0) / (end - r0))); q.copy(ink).lerp(far, t ** 1.5); c.setXYZ(i, q.r, q.g, q.b); }
  if (s.base) m.applyMatrix4(s.base); (s as unknown as { parts: THREE.BufferGeometry[] }).parts.push(m);
}
/** Moves a point of a grid onto the edge of a tear, where `f` is 0, if that is less than half a cell away: tears then have a line and not steps. */
function onEdge(f: (u: number, v: number) => number, u: number, v: number, du: number, dv: number): [number, number] {
  const d = f(u, v), e = 0.004, gu = (f(u + e, v) - f(u - e, v)) / (2 * e), gv = (f(u, v + e) - f(u, v - e)) / (2 * e), a = gu * du, b = gv * dv, k = -d / (a * a + b * b || 1), l = Math.hypot(a * k, b * k); return l > 0.72 ? [u, v] : [u + a * k * du, v + b * k * dv];
}
/** Teeth of torn steel standing round a hole, bent outwards. */
function petals(s: Sculpt, r: number, seed: number, n = 9, long = 0.16) {
  const q = seeded(seed); for (let i = 0; i < n; i++) { const a = ((i + q() * 0.5) / n) * 6.283, l = long * (0.5 + q()), w = r * 0.42 * (0.7 + q() * 0.6), curl = 0.7 + q() * 0.9;
    inside(s, { x: Math.cos(a) * r, y: Math.sin(a) * r, rz: a - Math.PI / 2 }, () => s.add(sheet((u, v) => { const t = v * curl; return [(u - 0.5) * w * (1 - v * 0.75), (Math.sin(t) / curl) * l * 0.35 - 0.02, ((1 - Math.cos(t)) / curl) * l * 1.6 + v * l * 0.5]; }, 2, 4, 0.016), RUIN, 0x3b322c, {}, 50)); }
}
/** Hand tool strapped to a hull: along z. */
const TOOLS = {
  shovel: (s: Sculpt, x: number, y: number, z: number, e: number) => { bar(s, PLANED, 0x7a5c3a, [x, y, z - 0.45], [x, y, z + 0.35], 0.017); s.add(sheet((u, v) => [(u - 0.5) * 0.2 * (1 - v ** 3 * 0.7), Math.sin(u * Math.PI) * 0.02, v * 0.28], 4, 4, 0.006), P, 0x4b4a44, { x, y, z: z + 0.35, rz: (-e * Math.PI) / 2 }, 50); },
  axe: (s: Sculpt, x: number, y: number, z: number) => { bar(s, PLANED, 0x6d5030, [x, y, z - 0.4], [x, y, z + 0.4], 0.018); s.add(profile([[-0.05, -0.03], [0.04, -0.04], [0.06, 0.12], [-0.08, 0.13]], 0.03, { bevel: 0.008 }), P, 0x4a3a32, { x, y: y - 0.02, z: z - 0.36 }); },
  bar: (s: Sculpt, x: number, y: number, z: number) => bar(s, SURF.metal, 0x46403a, [x, y, z - 0.6], [x, y, z + 0.6], 0.015),
};
/** Riveted box for tools or blankets, with a lid and two catches on +x or -x. */
function bin(s: Sculpt, x: number, y: number, z: number, w: number, h: number, d: number, e: number, c: Paint = OLIVE) {
  s.box(P, c, x, y, z, w, h, d, { r: 0.015 }); s.box(P, shade(c, 0.86), x, y + h / 2 - 0.03, z, w + 0.016, 0.06, d + 0.016, { r: 0.012 });
  for (const q of [-0.3, 0.3]) { s.box(SURF.metal, 0x5b554c, x + e * (w / 2 + 0.01), y + h / 2 - 0.06, z + q * d, 0.02, 0.08, 0.05, { r: 0.006 }); s.box(P, shade(c, 0.8), x + e * (w / 2 + 0.004), y - 0.02, z + q * d * 0.5, 0.014, h * 0.55, 0.02, { r: 0.004 }); }
}
function jerry(s: Sculpt, at: Place, c: Paint = OLIVE) {
  inside(s, at, () => { s.box(P, c, 0, 0.21, 0, 0.17, 0.42, 0.33, { r: 0.04 }); for (const e of [-1, 1]) for (const f of [-1, 1]) bar(s, P, shade(c, 0.75), [e * 0.086, 0.08, -f * 0.11], [e * 0.086, 0.36, f * 0.11], 0.009, 0.009, 5); for (const k of [-0.05, 0, 0.05]) s.box(P, c, k, 0.445, -0.03, 0.018, 0.02, 0.15); s.rod(SURF.metal, 0x59554c, 0, 0.44, 0.12, 0.03, 0.05, { seg: 10 }); });
}
/** Bare young birch, twigs and all. Grows through what nobody has moved for years. */
export function sapling(s: Sculpt, x: number, y: number, z: number, h: number, seed: number) {
  const r = seeded(seed + 400), grow = (a: V3, dir: THREE.Vector3, len: number, q: number, level: number) => {
    const n = level ? 2 : 5, pts: V3[] = [a]; let p = new THREE.Vector3(...a), d = dir.clone();
    for (let i = 0; i < n; i++) { d.add(new THREE.Vector3((r() - 0.5) * 0.3, 0.06, (r() - 0.5) * 0.3)).normalize(); p = p.clone().addScaledVector(d, len / n); pts.push(p.toArray() as V3); }
    for (let i = 1; i < pts.length; i++) bar(s, SURF.bark, level ? 0x3a312c : 0x9a948a, pts[i - 1], pts[i], q * (1 - (i - 1) / n * 0.8), q * (1 - i / n * 0.8), level ? 4 : 6);
    if (level < 2) for (let i = 1; i < pts.length; i++) for (let k = 0; k < (level ? 2 : 3); k++) { const t = r() * 6.283, up = 0.5 + r() * 0.5; grow(pts[i], new THREE.Vector3(Math.cos(t), up, Math.sin(t)).normalize(), len * (0.36 - i * 0.03) * (0.7 + r() * 0.6), q * 0.42, level + 1); }
  };
  grow([x, y, z], new THREE.Vector3((r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2).normalize(), h, h * 0.014, 0);
}

// ---- Tank ----------------------------------------------------------------------------------------------------------
/**
 * Knocked out long ago. 7 long and 3.4 wide, its gun another 2.5 in front and to the left. The hole that stopped it is in the left
 * side, the right track lies behind it in the snow. The hull is chest high, so one fires over the engine deck and hides behind the turret.
 */
export function tank(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry, () => {
    const wheels = Array.from({ length: 6 }, (_, i) => -2.05 + i * 0.82), W = 0.56;
    // Running gear: left complete, right bare
    for (const e of [-1, 1] as const) {
      const cx = e * 1.38, sink = e > 0 ? -0.07 : 0; // The bare side has settled into the snow
      wheels.forEach((wz, i) => { roadWheel(s, cx + e * 0.13, 0.41 + sink, wz, 0.34, 0.15, e, { seed: i }); s.rod(SURF.tyre, 0x161718, cx - e * 0.13, 0.41 + sink, wz, 0.34, 0.15, { axis: 'x', seg: 18 }); bar(s, WORN, 0x3a3733, [e * 1.04, 0.62, wz + 0.42], [cx - e * 0.1, 0.42 + sink, wz], 0.07, 0.055, 8); });
      for (const wz of [-1.5, 0.2, 1.8]) s.rod(P, shade(OLIVE, 0.7), cx - e * 0.05, 0.9, wz, 0.09, 0.3, { axis: 'x', seg: 12 });
      // Idler with spokes in front, toothed sprocket behind
      s.add(spun([[0.2, -0.17], [0.31, -0.17], [0.32, -0.05], [0.24, 0], [0.32, 0.05], [0.31, 0.17], [0.2, 0.17], [0.19, 0], [0.2, -0.17]], 22), P, shade(OLIVE, 0.8), turnTo(cx, 0.68, -2.92, 'x'), 40); for (let i = 0; i < 6; i++) { const a = i * 1.047; bar(s, P, shade(OLIVE, 0.8), [cx + e * 0.05, 0.68, -2.92], [cx + e * 0.05, 0.68 + Math.sin(a) * 0.24, -2.92 + Math.cos(a) * 0.24], 0.035, 0.026, 6); } s.rod(P, OLIVE, cx + e * 0.12, 0.68, -2.92, 0.09, 0.16, { axis: 'x', seg: 14 });
      for (const k of [-0.2, 0.2]) { const teeth: [number, number][] = []; for (let i = 0; i < 13; i++) for (const [f, q] of [[0, 0.27], [0.32, 0.36], [0.5, 0.36], [0.82, 0.27]]) { const a = ((i + f) / 13) * 6.283; teeth.push([Math.cos(a) * q, Math.sin(a) * q]); } s.add(profile(teeth, 0.04, { bevel: 0.006, round: 0.006 }), WORN, 0x4a4038, { x: cx + k, y: 0.7, z: 2.86 }); }
      s.add(spun([[0.24, -0.2], [0.24, 0.2], [0.15, 0.24], [0.14, 0.32], [0.001, 0.33]], 18), P, shade(OLIVE, 0.85), turnTo(cx, 0.7, 2.86, e > 0 ? 'x' : '-x'), 34); for (let i = 0; i < 8; i++) s.rod(SURF.metal, 0x4c443c, cx + e * 0.245, 0.7 + Math.sin(i * 0.785) * 0.18, 2.86 + Math.cos(i * 0.785) * 0.18, 0.016, 0.03, { axis: 'x', seg: 6 });
    }
    belt([[-2.92, 0.68, 0.35], ...wheels.map((wz): [number, number, number] => [wz, 0.41, 0.375]), [2.86, 0.7, 0.35]], 0.168).forEach((k, i) => inside(s, { x: -1.38, y: k.y, z: k.z, rx: -k.a }, () => link(s, W, 0.168, i, k.y > 0.95 && k.z > -2.4 && k.z < 2.4)));
    // The one it threw: from under the wheels, out behind and folded over itself, and a torn end over the sprocket
    strip(s, [[1.38, 0.03, -2.3], [1.38, 0.0, 0], [1.38, 0.02, 2.4], [1.5, 0.04, 3.4], [1.95, 0.05, 4.25], [2.5, 0.1, 4.6], [2.95, 0.3, 4.35], [2.85, 0.36, 3.75], [2.55, 0.17, 3.3]], W, 0.168, (t) => (t > 0.86 ? (t - 0.86) * 4 : 0), 5);
    strip(s, [[1.38, 0.99, 2.2], [1.38, 1.05, 2.75], [1.4, 0.98, 3.12], [1.42, 0.72, 3.27], [1.46, 0.42, 3.32]], W, 0.168, (t) => t * 0.25, 9);

    // Hull: tub, sponsons over the tracks, sloping front
    s.add(profile([[-3.34, 0.96], [-2.72, 0.46], [2.75, 0.46], [3.28, 0.82], [3.22, 1.56], [-1.92, 1.56], [-3.42, 1.1]], 2.1, { bevel: 0.02, round: 0.03 }), P, OLIVE);
    s.add(block([[-1.66, 1.03, -3.3], [1.66, 1.03, -3.3], [-1.66, 1.11, -3.42], [1.66, 1.11, -3.42], [-1.62, 1.575, -1.9], [1.62, 1.575, -1.9], [-1.0, 1.03, -1.7], [1.0, 1.03, -1.7], [-1.0, 1.575, -1.7], [1.0, 1.575, -1.7]], 0.025), P, OLIVE); // Glacis, full width
    s.add(block([[1.0, 1.03, -1.95], [1.67, 1.03, -1.95], [1.0, 1.03, 3.2], [1.67, 1.03, 3.2], [1.0, 1.575, -1.95], [1.62, 1.575, -1.95], [1.0, 1.575, 3.14], [1.62, 1.575, 3.14]], 0.02), P, OLIVE);
    s.box(P, OLIVE, -1.32, 1.045, 0.62, 0.68, 0.03, 5.1); s.box(P, OLIVE, -1.32, 1.56, 0.6, 0.66, 0.035, 5.1); s.box(P, OLIVE, -1.32, 1.3, 3.15, 0.66, 0.53, 0.05); // Left sponson is hollow, because one looks into it
    s.box(SURF.rubber, 0x060606, -1.08, 1.3, 0.62, 0.02, 0.5, 4.9);
    const HZ = 0.95, HY = 1.3, hole: [number, number][] = Array.from({ length: 13 }, (_, i) => { const a = (i / 13) * 6.283, k = 0.17 + 0.05 * Math.sin(i * 2.4) + 0.025 * Math.sin(i * 5.1); return [HZ + Math.cos(a) * k * 1.25, HY + Math.sin(a) * k]; });
    // In two halves that meet at the hole: a closed hole in a long plate does not always come out open
    const hi: [number, number] = [HZ, HY + 0.2], lo: [number, number] = [HZ, HY - 0.19], front = hole.filter(([q]) => q < HZ - 0.02), rear = hole.filter(([q]) => q > HZ + 0.02).sort((a, b) => a[1] - b[1]); front.sort((a, b) => b[1] - a[1]);
    s.add(profile([[-1.98, 1.575], [-1.98, 1.03], [HZ, 1.03], lo, ...[...front].reverse(), hi, [HZ, 1.575]], 0.06, { bevel: 0.006, round: 0.003 }), P, OLIVE, { x: -1.64 }); s.add(profile([[3.13, 1.575], [HZ, 1.575], hi, ...[...rear].reverse(), lo, [HZ, 1.03], [3.17, 1.03]], 0.06, { bevel: 0.006, round: 0.003 }), P, OLIVE, { x: -1.64 });
    inside(s, { x: -1.673, y: HY, z: HZ, ry: -Math.PI / 2 }, () => { scorch(s, 0.2, 0.62, OLIVE, 4, 0.1, -0.25, 0.255); petals(s, 0.2, 11, 10, 0.17); }); s.box(P, SOOT, -1.15, 1.3, HZ, 0.06, 0.4, 0.9); s.box(SURF.rubber, SOOT, -1.36, 1.066, HZ, 0.5, 0.014, 1.5); for (let i = 0; i < 5; i++) bar(s, RUIN, 0x2c2520, [-1.55 + i * 0.07, 1.07, HZ - 0.4 + i * 0.17], [-1.3 + i * 0.03, 1.5 - (i % 2) * 0.14, HZ - 0.3 + i * 0.12], 0.014 + (i % 3) * 0.006);
    for (const e of [-1, 1]) { // Mudguards, the left one kicked up
      s.add(sheet((u, v) => { const a = v * 1.15, up = e < 0 ? v * v * 0.24 : 0; return [e * (1.06 + u * 0.62), 1.05 - (1 - Math.cos(a)) * 0.42 + up * (0.4 + u), -3.38 - Math.sin(a) * 0.3 + up * 0.5]; }, 4, 6, 0.012), P, shade(OLIVE, 0.92), {}, 50);
      s.add(sheet((u, v) => [e * (1.06 + u * 0.62), 1.08 - v * v * 0.42 + (e > 0 ? Math.sin(u * 4) * 0.05 * v : 0), 3.18 + v * 0.26], 4, 5, 0.012), P, shade(OLIVE, 0.92), {}, 50);
      s.box(P, shade(OLIVE, 0.82), e * 1.655, 1.04, 0.6, 0.05, 0.03, 5.3); bolts(s, Array.from({ length: 12 }, (_, i): V3 => [e * 1.685, 1.05, -1.8 + i * 0.42]), 'x', 0.012);
    }
    // Skirts: what is left of them
    const skirt = (e: number, wz: number, tilt = 0, out = 0) => inside(s, { x: e * 1.715, y: 1.06, z: wz + 0.49, rx: tilt }, () => { s.add(sheet((u, v) => { const q = (u - 1) * 0.98 + 0.0, dent = Math.sin(u * 5 + wz) * 0.012 * v; return [e * (out * v * v * (0.35 + u) + dent), -v * 0.5 + (v > 0.99 ? Math.sin(u * 9 + wz * 3) * 0.012 : 0), q]; }, 6, 5, 0.014), P, shade(OLIVE, 0.95), {}, 50); for (const q of [-0.85, -0.49, -0.13]) { s.rod(SURF.metal, 0x5a5046, e * 0.016, -0.05, q, 0.02, 0.02, { axis: 'x', seg: 6 }); s.box(P, shade(OLIVE, 0.8), e * (0.012 + out * 0.12), -0.25, q, 0.012, 0.36, 0.03); } });
    skirt(-1, -2.1); skirt(-1, -1.08, 0, 0.3); skirt(-1, 1.98); skirt(1, -2.1, 0.32); skirt(1, 0.96); for (const [e, q] of [[-1, 0], [-1, 1.0], [1, -1.0], [1, 2.0]]) for (const f of [-0.3, 0.3]) s.box(WORN, STEEL, e * 1.69, 1.0, q + f, 0.03, 0.1, 0.06);

    // Front: driver's hatch half open with its periscopes, lamps behind bars, spare links, shackles
    inside(s, { y: 1.345, z: -2.66, rx: 0.312 }, () => { // On the slope
      for (let i = 0; i < 5; i++) inside(s, { x: -0.2 + i * 0.172 + 0.32, y: 0.06, z: -0.12, ry: Math.PI / 2 }, () => link(s, 0.5, 0.168, i)); s.box(P, shade(OLIVE, 0.8), 0.46, 0.09, -0.34, 1.05, 0.03, 0.05); s.box(P, shade(OLIVE, 0.8), 0.46, 0.09, 0.1, 1.05, 0.03, 0.05);
      for (const e of [-1, 1]) { s.box(P, shade(OLIVE, 0.85), e * 1.3, 0.06, -0.1, 0.36, 0.14, 0.3, { r: 0.03 }); for (const k of [-0.08, 0.08]) { s.add(spun([[0.03, 0], [0.075, 0.03], [0.08, 0.09], [0.068, 0.095], [0.001, e > 0 && k > 0 ? 0.04 : 0.088]], 14), P, shade(OLIVE, 0.8), turnTo(e * 1.3 + k, 0.17, -0.2, '-z'), 34); if (!(e > 0 && k > 0)) s.rod(SURF.glass, 0x1b2730, e * 1.3 + k, 0.17, -0.292, 0.064, 0.008, { axis: 'z', seg: 14 }); } for (const k of [-0.16, 0, 0.16]) rope(s, WORN, STEEL, [[e * 1.3 + k, 0.05, -0.24], [e * 1.3 + k, 0.24, -0.36], [e * 1.3 + k, 0.3, -0.18], [e * 1.3 + k, 0.1, 0.02]], 0.011, 0.1, 5); }
      s.box(P, shade(OLIVE, 0.9), 0, 0.012, 0.52, 2.9, 0.02, 0.035); for (const e of [-1, 1]) s.box(P, shade(OLIVE, 0.9), e * 0.76, 0.03, 0.44, 0.03, 0.05, 0.7);
      lettering(s, '407', 0.24, 0x8f9284, { x: -0.62, y: 0.0145, z: -0.36, rx: -Math.PI / 2 }, { weight: 700 });
    });
    s.add(spun([[0.3, 0], [0.31, 0.05], [0.27, 0.06], [0.26, -0.01], [0.001, -0.02]], 20), P, OLIVE, { x: -0.5, y: 1.57, z: -1.72 }, 34); inside(s, { x: -0.82, y: 1.63, z: -1.72, rz: 0.5 }, () => s.add(spun([[0.001, -0.02], [0.27, -0.02], [0.28, 0.02], [0.24, 0.045], [0.001, 0.055]], 20), P, shade(OLIVE, 0.95), { x: 0.29 }, 34)); for (const k of [-0.18, 0, 0.18]) { s.box(P, shade(OLIVE, 0.8), -0.5 + k, 1.62, -2.0 + Math.abs(k) * 0.2, 0.13, 0.09, 0.08, { r: 0.015, ry: -k * 1.4 }); s.box(SURF.glass, 0x101820, -0.5 + k * 1.1, 1.63, -2.045 + Math.abs(k) * 0.2, 0.1, 0.045, 0.01, { ry: -k * 1.4 }); }
    for (const e of [-1, 1]) { s.add(new THREE.TorusGeometry(0.075, 0.024, 8, 16, 4.6), WORN, STEEL, { x: e * 0.72, y: 0.78, z: -3.16, ry: Math.PI / 2, rx: 0.2 }); s.box(P, OLIVE, e * 0.72, 0.84, -3.12, 0.13, 0.14, 0.12, { r: 0.03, rx: 0.7 }); }

    // Engine deck: louvres, filler caps, exhausts; tools and boxes along the edges
    s.box(SURF.rubber, SOOT, 0, 1.566, 2.32, 1.9, 0.012, 1.4); for (const [gx, gw] of [[-0.5, 0.86], [0.5, 0.86]]) { for (let i = 0; i < 12; i++) if (!(gx > 0 && (i === 4 || i === 5))) s.add(new THREE.BoxGeometry(gw, 0.012, 0.085), P, shade(OLIVE, 0.8), { x: gx, y: 1.592, z: 1.7 + i * 0.108, rx: 0.6 + (gx > 0 && i === 3 ? 0.5 : 0) }); for (const f of [-1, 1]) { s.box(P, OLIVE, gx + f * (gw / 2 + 0.03), 1.59, 2.3, 0.06, 0.06, 1.44); s.box(P, OLIVE, gx, 1.59, 2.3 + f * 0.71, gw, 0.06, 0.06); } } for (const [cx, cz] of [[-1.25, 1.75], [1.22, 1.4]]) { s.rod(P, shade(OLIVE, 0.85), cx, 1.6, cz, 0.12, 0.05, { seg: 16 }); s.box(P, shade(OLIVE, 0.7), cx, 1.635, cz, 0.16, 0.025, 0.03); }
    for (const e of [-1, 1]) { s.add(spun([[0.09, 0], [0.105, 0.02], [0.105, 0.4], [0.085, 0.42], [0.08, 0.1], [0.001, 0.08]], 14), RUIN, 0x4a3b30, turnTo(e * 0.62, 1.22, 3.16, 'z'), 34); s.box(P, shade(OLIVE, 0.8), e * 0.62, 1.4, 3.32, 0.32, 0.02, 0.34, { rx: 0.12 }); s.box(SURF.lens, 0x4a0c08, e * 1.46, 1.32, 3.19, 0.12, 0.07, 0.03); s.add(new THREE.TorusGeometry(0.07, 0.022, 8, 14, 4.6), WORN, STEEL, { x: e * 0.75, y: 0.86, z: 3.32, ry: Math.PI / 2 }); }
    for (let i = 0; i < 4; i++) inside(s, { x: -0.255 + i * 0.17, y: 1.0, z: 3.33, ry: Math.PI / 2, rx: Math.PI / 2 }, () => link(s, 0.42, 0.168, i + 3)); s.box(P, shade(OLIVE, 0.8), 0, 1.02, 3.38, 0.78, 0.04, 0.02);
    bin(s, 1.4, 1.71, 0.95, 0.42, 0.26, 0.82, 1); bin(s, 1.4, 1.7, -0.3, 0.4, 0.24, 0.7, 1, 0x666b4c); TOOLS.shovel(s, -1.42, 1.63, -0.7, 1); TOOLS.axe(s, -1.3, 1.62, 2.55); TOOLS.bar(s, -1.52, 1.61, -0.5); for (const q of [-1.0, -0.45, 2.35, 2.8]) s.box(SURF.leather, 0x2a2019, -1.42, 1.635, q, 0.22, 0.025, 0.03, { r: 0.008 });
    rope(s, SURF.steel, 0x3a3632, [[1.7, 1.42, -1.5], [1.72, 1.38, -0.6], [1.725, 1.3, 0.4], [1.72, 1.36, 1.6], [1.7, 1.42, 2.6], [1.62, 1.38, 3.1], [1.2, 1.1, 3.36], [0.78, 0.9, 3.4]], 0.02, 0.09, 6); for (const q of [-1.5, 0.4, 2.5]) s.box(WORN, STEEL, 1.69, 1.4 - (q === 0.4 ? 0.08 : 0), q, 0.05, 0.09, 0.05);

    // Turret, turned to the left front
    s.rod(P, shade(OLIVE, 0.7), 0, 1.6, -0.1, 1.06, 0.1, { seg: 36 });
    inside(s, { y: 1.63, z: -0.1, ry: 0.44, rz: 0.012 }, () => {
      s.add(block([[-0.5, 0.02, -1.28], [0.5, 0.02, -1.28], [-1.12, 0.02, -0.5], [1.12, 0.02, -0.5], [-1.14, 0.02, 0.95], [1.14, 0.02, 0.95], [-0.8, 0.1, 1.5], [0.8, 0.1, 1.5], [-0.56, 0.27, -1.56], [0.56, 0.27, -1.56], [-1.32, 0.26, -0.6], [1.32, 0.26, -0.6], [-1.3, 0.28, 1.05], [1.3, 0.28, 1.05], [-0.92, 0.3, 1.66], [0.92, 0.3, 1.66], [-0.42, 0.66, -0.86], [0.42, 0.66, -0.86], [-0.92, 0.7, -0.36], [0.92, 0.7, -0.36], [-0.94, 0.7, 0.9], [0.94, 0.7, 0.9], [-0.76, 0.66, 1.45], [0.76, 0.66, 1.45]], 0.035), P, OLIVE);
      // Blocks bolted on the cheeks. One has gone and left its brackets
      const cheek = (e: number, i: number) => { const t = 0.16 + i * 0.335; inside(s, { x: e * (0.49 + t * 0.63), y: 0.48, z: -1.21 + t * 0.73, ry: e * -0.85, rx: 0.95 }, () => { if (e > 0 && i === 1) { for (const [p, q] of [[-0.12, 0.1], [0.12, 0.1], [-0.12, -0.12], [0.12, -0.12]]) s.rod(WORN, STEEL, p, q, -0.03, 0.022, 0.09, { axis: 'z', seg: 8 }); scorch2(s); return; } s.box(P, shade(OLIVE, 0.92 + i * 0.05), 0, 0, -0.05, 0.29, 0.42, 0.13, { r: 0.025 }); for (const p of [-0.1, 0.1]) for (const q of [-0.16, 0.16]) s.rod(SURF.metal, 0x4c443c, p, q, -0.12, 0.018, 0.02, { axis: 'z', seg: 6 }); }); };
      for (const e of [-1, 1]) for (let i = 0; i < 3; i++) cheek(e, i);
      // Gun: mantlet, sleeve in lengths with bands, a bulge for the fumes, a brake with slots; it hangs, because nothing holds it any more
      s.add(block([[-0.36, 0.1, -1.4], [0.36, 0.1, -1.4], [-0.36, 0.62, -1.15], [0.36, 0.62, -1.15], [-0.26, 0.2, -1.78], [0.26, 0.2, -1.78], [-0.26, 0.5, -1.74], [0.26, 0.5, -1.74]], 0.04), P, shade(OLIVE, 0.9)); s.rod(SURF.rubber, SOOT, 0.22, 0.42, -1.77, 0.03, 0.06, { axis: 'z', seg: 10 });
      inside(s, { y: 0.35, z: -1.6, rx: -0.085 }, () => {
        const gun: [number, number][] = [[0.001, 0], [0.16, 0], [0.165, 0.1], [0.125, 0.16], [0.118, 0.9], [0.128, 0.91], [0.128, 0.97], [0.112, 0.98], [0.108, 1.5], [0.15, 1.56], [0.155, 1.98], [0.105, 2.05], [0.1, 2.6], [0.11, 2.61], [0.11, 2.67], [0.092, 2.68], [0.086, 3.32], [0.12, 3.35], [0.125, 3.75], [0.105, 3.78], [0.062, 3.785], [0.055, 3.5]]; s.add(spun(gun, 20), P, OLIVE, turnTo(0, 0, 0, '-z'), 30);
        for (const e of [-1, 1]) for (const q of [3.44, 3.6]) s.box(SURF.rubber, SOOT, e * 0.115, 0, -q, 0.025, 0.12, 0.07, { r: 0.01 }); s.add(sheet((u, v) => { const a = 0.4 + u * 1.9, r = 0.119 + v * u * 0.07; return [Math.cos(a) * r, Math.sin(a) * r, -1.05 - v * 0.38]; }, 6, 3, 0.006), WORN, 0x4d4638, {}, 60); // A torn length of sleeve
        snowLine(s, [0, 0, -0.2], [0, 0, -1.45], 0.115, 0.07, 1); snowLine(s, [0, 0.02, -1.5], [0, 0.02, -2.02], 0.14, 0.08, 2); snowLine(s, [0, 0, -2.08], [0, 0, -3.7], 0.095, 0.06, 3); for (const q of [-3.3, -2.5]) s.add(new THREE.ConeGeometry(0.012, 0.16, 5).rotateX(Math.PI), SURF.ice, 0xbfd4ea, { y: -0.17, z: q });
      });
      // Commander's cupola with its lid thrown back, a machine gun that points at the sky
      const CX = 0.42, CZ = 0.38; s.add(spun([[0.42, 0], [0.4, 0.13], [0.36, 0.2], [0.29, 0.21], [0.28, -0.25], [0.001, -0.26]], 24), P, OLIVE, { x: CX, y: 0.68, z: CZ }, 34); s.rod(SURF.rubber, SOOT, CX, 0.72, CZ, 0.275, 0.02, { seg: 20 }); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3; s.box(P, shade(OLIVE, 0.75), CX + Math.sin(a) * 0.37, 0.8, CZ + Math.cos(a) * 0.37, 0.15, 0.1, 0.09, { ry: a, r: 0.02 }); s.box(SURF.glass, 0x111a22, CX + Math.sin(a) * 0.417, 0.81, CZ + Math.cos(a) * 0.417, 0.105, 0.05, 0.01, { ry: a }); }
      inside(s, { x: CX, y: 0.9, z: CZ + 0.33, rx: -1.86 }, () => { s.add(spun([[0.001, -0.03], [0.28, -0.03], [0.31, 0], [0.28, 0.05], [0.12, 0.09], [0.001, 0.095]], 24), P, shade(OLIVE, 0.95), { z: -0.3 }, 34); s.add(new THREE.TorusGeometry(0.2, 0.02, 6, 20).rotateX(Math.PI / 2), SURF.leather, 0x17120e, { y: -0.04, z: -0.3 }); s.box(WORN, STEEL, 0, -0.05, -0.3, 0.04, 0.03, 0.24); }); s.box(P, shade(OLIVE, 0.8), CX, 0.86, CZ + 0.36, 0.26, 0.08, 0.1, { r: 0.02 });
      inside(s, { x: CX - 0.36, y: 0.88, z: CZ - 0.3, ry: 0.5, rx: 0.55 }, () => { s.box(WORN, DARK, 0, 0, 0.1, 0.09, 0.12, 0.42, { r: 0.015 }); bar(s, SURF.metal, 0x38332f, [0, 0.015, -0.1], [0, 0.015, -0.85], 0.02, 0.016); s.rod(WORN, DARK, 0, 0.015, -0.3, 0.032, 0.3, { axis: 'z', seg: 10 }); s.box(P, OLIVE, 0.11, -0.03, 0.08, 0.1, 0.17, 0.2, { r: 0.012 }); for (const e of [-1, 1]) bar(s, WORN, DARK, [e * 0.04, 0, 0.31], [e * 0.05, -0.03, 0.42], 0.014); }); bar(s, WORN, STEEL, [CX - 0.36, 0.7, CZ - 0.3], [CX - 0.36, 0.86, CZ - 0.3], 0.035);
      s.add(spun([[0.3, 0], [0.3, 0.05], [0.26, 0.075], [0.001, 0.09]], 22), P, shade(OLIVE, 0.94), { x: -0.45, y: 0.69, z: 0.3 }, 34); s.box(P, shade(OLIVE, 0.75), -0.45, 0.74, 0.61, 0.22, 0.05, 0.07); bar(s, WORN, STEEL, [-0.53, 0.8, 0.2], [-0.37, 0.8, 0.2], 0.012);
      // Sight housing, smoke tubes, bent aerial, wind vane
      s.box(P, shade(OLIVE, 0.88), 0.42, 0.77, -0.42, 0.34, 0.2, 0.36, { r: 0.04 }); s.box(SURF.glass, 0x16222c, 0.42, 0.785, -0.605, 0.24, 0.11, 0.012); s.box(P, shade(OLIVE, 0.8), 0.42, 0.885, -0.46, 0.38, 0.02, 0.46);
      for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const a = e * (1.1 + i * 0.13); s.add(spun([[0.001, 0], [0.043, 0], [0.043, 0.2], [0.034, 0.2], [0.034, 0.05], [0.001, 0.05]], 10), P, shade(OLIVE, 0.82), new THREE.Matrix4().compose(new THREE.Vector3(e * (1.12 - i * 0.012), 0.5 + (i % 2) * 0.09, -0.18 + i * 0.1), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.sin(a), 0.5, -Math.cos(a)).normalize()), new THREE.Vector3(1, 1, 1)), 34); }
      s.rod(P, DARK, -0.72, 0.76, 1.12, 0.035, 0.16, { seg: 8 }); rope(s, SURF.metal, 0x2c2a28, [[-0.72, 0.8, 1.12], [-0.76, 1.5, 1.2], [-0.95, 2.1, 1.5], [-1.4, 2.35, 1.9]], 0.009, 0.2, 4); s.rod(P, DARK, 0.7, 0.75, 1.15, 0.035, 0.16, { seg: 8 }); bar(s, SURF.metal, 0x2c2a28, [0.7, 0.8, 1.15], [0.74, 1.35, 1.2], 0.01, 0.007, 4);
      // Basket behind, still holding what they carried
      for (const y of [0.18, 0.42]) rope(s, P, shade(OLIVE, 0.8), [[-0.86, y, 1.5], [-0.84, y, 2.05], [-0.8, y, 2.1], [0, y, 2.12], [0.8, y, 2.1], [0.84, y, 2.05], [0.86, y, 1.5]], 0.017, 0.2, 6); for (let i = 0; i < 7; i++) bar(s, P, shade(OLIVE, 0.8), [-0.78 + i * 0.26, 0.18, 2.1], [-0.78 + i * 0.26, 0.42, 2.1], 0.012, 0.012, 5); for (let i = 0; i < 6; i++) s.box(P, shade(OLIVE, 0.7), -0.7 + i * 0.28, 0.175, 1.86, 0.05, 0.012, 0.52);
      s.add(tube([[-0.72, 0.1, 0.1], [-0.68, 0.15, 0.14], [-0.2, 0.16, 0.15, 0, 0.01], [0.2, 0.15, 0.15], [0.66, 0.155, 0.14], [0.7, 0.09, 0.09]] as Ring[], { seg: 12, folds: 0.05 }), SURF.cloth, 0x4d4a36, { rz: Math.PI / 2, x: -0.05, y: 0.33, z: 1.92 }, 70); for (const q of [-0.4, 0.3]) s.add(new THREE.TorusGeometry(0.158, 0.012, 5, 16).rotateY(Math.PI / 2), SURF.leather, 0x241a12, { x: q, y: 0.33, z: 1.92 }); jerry(s, { x: 0.72, y: 0.19, z: 1.88, ry: 0.1, rz: -0.12 });
      lettering(s, '407', 0.26, 0x8f9284, { x: -1.2, y: 0.47, z: 0.42, ry: -Math.PI / 2, rx: -0.72 }); s.rod(SURF.metal, 0x4c443c, -1.17, 0.5, -0.1, 0.02, 0.1, { axis: 'x' });
      for (const e of [-1, 1]) for (const q of [-0.1, 0.75]) rope(s, P, shade(OLIVE, 0.85), [[e * 1.2, 0.36, q], [e * 1.27, 0.42, q + 0.03], [e * 1.27, 0.42, q + 0.27], [e * 1.2, 0.36, q + 0.3]], 0.011, 0.1, 5); // Hand rails
      blanket(s, [[-0.92, 0.7, -0.34], [0.1, 0.7, -0.34], [0.0, 0.7, 0.95], [-0.93, 0.7, 0.95]], 0.13, 3); blanket(s, [[-0.7, 0.67, 0.86], [0.72, 0.67, 0.86], [0.72, 0.65, 1.46], [-0.72, 0.65, 1.46]], 0.12, 4); blanket(s, [[-0.6, 0.45, 1.75], [0.55, 0.45, 1.75], [0.55, 0.43, 2.1], [-0.6, 0.43, 2.1]], 0.1, 5); blanket(s, [[0.24, 0.89, -0.66], [0.6, 0.89, -0.66], [0.6, 0.89, -0.26], [0.24, 0.89, -0.26]], 0.07, 6, { n: 6 }); blanket(s, [[-0.36, 0.67, -0.84], [0.2, 0.67, -0.84], [0.2, 0.69, -0.4], [-0.6, 0.69, -0.4]], 0.09, 7, { n: 6 });
    });

    // Winter
    blanket(s, [[-1.2, 1.51, -2.12], [-0.72, 1.51, -2.12], [-0.9, 1.22, -3.1], [-1.55, 1.22, -3.1]], 0.09, 8); blanket(s, [[-0.1, 1.55, -2.0], [1.5, 1.55, -2.0], [1.5, 1.42, -2.42], [-0.1, 1.42, -2.42]], 0.1, 9); blanket(s, [[-0.92, 1.62, 1.72], [-0.05, 1.62, 1.72], [-0.05, 1.62, 2.95], [-0.92, 1.62, 2.95]], 0.13, 10); blanket(s, [[0.1, 1.62, 2.3], [1.5, 1.6, 2.2], [1.5, 1.58, 3.1], [0.1, 1.6, 3.05]], 0.15, 11);
    blanket(s, [[1.2, 1.84, 0.56], [1.6, 1.84, 0.56], [1.6, 1.84, 1.34], [1.2, 1.84, 1.34]], 0.11, 12, { n: 6 }); blanket(s, [[1.21, 1.82, -0.63], [1.59, 1.82, -0.63], [1.59, 1.82, 0.03], [1.21, 1.82, 0.03]], 0.1, 13, { n: 6 }); blanket(s, [[-1.62, 1.58, 0.3], [-1.1, 1.58, 0.3], [-1.1, 1.58, 1.6], [-1.62, 1.58, 1.6]], 0.1, 14);
    bank(s, -1.6, -1.7, 1.0, 1.5, 0.42); bank(s, -1.7, 2.2, 1.1, 1.5, 0.5); bank(s, 0.2, -3.0, 1.9, 1.2, 0.5, 0.1); bank(s, 1.6, -0.7, 1.0, 2.0, 0.36); bank(s, -0.2, 3.1, 1.5, 1.1, 0.55); bank(s, 2.3, 3.7, 1.0, 0.8, 0.16);
    sapling(s, 1.55, 0.1, 3.3, 2.9, 5); sapling(s, 0.55, 1.5, 2.15, 1.3, 8);
  });
}
/** Bare primer where a block of armour was. */
function scorch2(s: Sculpt) { s.box(RUIN, 0x4a3a2c, 0, 0, -0.004, 0.32, 0.33, 0.012, { r: 0.004 }); }


// ---- Troop carrier ---------------------------------------------------------------------------------------------------
/** Eight-wheeled carrier that burnt until its tyres were gone. 2.8 wide, 6.8 long, 2 high; the ramp at the back lies in the snow and one can look inside. */
export function carrier(s: Sculpt, x: number, z: number, ry: number) {
  const C = 0x6a6152, K = old(0.8), IN = 0x1f1c1a;
  stand(s, x, z, ry, () => inside(s, { y: -0.02, rz: 0.025, rx: -0.008 }, () => {
    s.add(block([[-1.12, 1.0, -3.5], [1.12, 1.0, -3.5], [-0.95, 0.42, -2.75], [0.95, 0.42, -2.75], [-0.95, 0.42, -1.45], [0.95, 0.42, -1.45], [-1.38, 1.03, -2.6], [1.38, 1.03, -2.6], [-1.38, 1.03, -1.45], [1.38, 1.03, -1.45], [-1.1, 1.52, -2.1], [1.1, 1.52, -2.1], [-1.02, 1.95, -1.55], [1.02, 1.95, -1.55], [-1.02, 1.95, -1.45], [1.02, 1.95, -1.45]], 0.025), K, C);
    const plate = (q: V3[], c: Paint = C, th = 0.045) => s.add(panel(q, th), K, c);
    for (const e of [-1, 1]) { plate([[e * 0.95, 0.42, -1.5], [e * 0.95, 0.42, 3.2], [e * 0.95, 1.03, 3.25], [e * 0.95, 1.03, -1.5]]); plate([[e * 0.94, 1.03, -1.5], [e * 0.94, 1.03, 3.24], [e * 1.38, 1.03, 3.24], [e * 1.38, 1.03, -1.5]]); }
    plate([[-1.38, 1.03, -1.5], [-1.38, 1.03, 3.25], [-1.02, 1.95, 3.1], [-1.02, 1.95, -1.5]]);
    // Right side: what went off inside pushed the plate out and opened it
    const wv = wobble(21), HU = 0.56, HV = 0.55, far = (u: number, v: number) => Math.hypot((u - HU) * 4.6, (v - HV) * 1.0) * (1 + 0.22 * wv(u * 7, v * 5));
    s.add(sheet((u0, v0) => { const [u, v] = v0 > 0.01 && v0 < 0.99 ? onEdge((a, b) => far(a, b) - 0.33, u0, v0, 1 / 30, 1 / 8) : [u0, v0], d = far(u, v), out = 0.3 * Math.exp(-((d / 0.42) ** 2)), q = -1.5 + u * (4.75 - v * 0.15); return [1.38 - v * 0.36 + out + 0.02 * wv(u * 9, v * 3), 1.03 + v * 0.92 + out * 0.3 * (v - 0.4), q]; }, 30, 8, 0.035, (i, j) => far((i + 0.5) / 30, (j + 0.5) / 8) < 0.33), K, C, {}, 45);
    // Roof with two hatches for the men in the back, both thrown open
    plate([[-1.04, 1.95, -1.5], [1.04, 1.95, -1.5], [1.04, 1.95, 0.2], [-1.04, 1.95, 0.2]]); plate([[-1.04, 1.95, 1.5], [1.04, 1.95, 1.5], [1.04, 1.95, 3.12], [-1.04, 1.95, 3.12]]); for (const [a, b] of [[-1.04, -0.82], [-0.12, 0.12], [0.82, 1.04]]) plate([[a, 1.95, 0.18], [b, 1.95, 0.18], [b, 1.95, 1.52], [a, 1.95, 1.52]]);
    for (const e of [-1, 1]) inside(s, { x: e * 0.84, y: 1.98, z: 0.85, rz: -e * (e > 0 ? 1.95 : 1.2) }, () => { s.box(K, shade(C, 0.9), e * -0.35, 0.02, 0, 0.7, 0.04, 1.3, { r: 0.012 }); s.box(K, shade(C, 0.7), e * -0.35, -0.02, 0, 0.5, 0.03, 1.1); s.box(K, STEEL, e * -0.55, 0.06, 0, 0.04, 0.04, 0.3); });
    // Back frame, ramp with treads, its ram bent
    for (const e of [-1, 1]) { plate([[e * 0.74, 0.44, 3.25], [e * 0.96, 0.44, 3.25], [e * 1.38, 1.03, 3.25], [e * 1.05, 1.95, 3.1], [e * 0.74, 1.95, 3.1]]); s.box(SURF.lens, 0x3a0a06, e * 1.15, 1.18, 3.27, 0.1, 0.14, 0.04); s.box(K, shade(C, 0.8), e * 0.78, 1.2, 3.29, 0.05, 1.3, 0.05); } plate([[-0.76, 1.78, 3.13], [0.76, 1.78, 3.13], [0.76, 1.95, 3.1], [-0.76, 1.95, 3.1]]);
    s.add(panel([[-0.74, 0.46, 3.3], [0.74, 0.46, 3.3], [0.74, 0.03, 4.72], [-0.74, 0.05, 4.7]], 0.07), K, shade(C, 0.8)); for (let i = 0; i < 9; i++) { const t = (i + 0.7) / 9.6; s.box(K, shade(C, 0.95), 0, 0.5 - t * 0.43, 3.3 + t * 1.42, 1.3, 0.025, 0.04, { rx: 0.29 }); } bar(s, SURF.metal, 0x4c453d, [0.85, 1.0, 3.2], [0.8, 0.36, 3.85], 0.028); bar(s, SURF.metal, 0x6a6258, [0.85, 1.2, 3.0], [0.85, 1.0, 3.2], 0.04);
    // Inside: ash, two benches down to their springs, straps, a rib every metre
    s.box(RUIN, IN, 0, 0.49, 0.9, 1.88, 0.05, 4.7); s.box(RUIN, SOOT, 0, 1.2, -1.42, 1.9, 1.5, 0.04); s.box(RUIN, 0x2b2622, -0.3, 1.0, -1.37, 0.7, 0.9, 0.05); for (let i = 0; i < 5; i++) for (const e of [-1, 1]) { const q = -1.0 + i * 1.0; bar(s, RUIN, 0x3a332c, [e * 1.33, 1.05, q], [e * 0.99, 1.9, q], 0.028, 0.028, 5); }
    for (const e of [-1, 1]) { for (const px of [0.55, 0.9]) bar(s, RUIN, 0x4a3b2f, [e * px, 0.86, -1.2], [e * px, 0.86, 2.9], 0.018, 0.018, 6); for (let i = 0; i < 18; i++) { const q = -1.1 + i * 0.23; s.add(new THREE.TorusGeometry(0.05, 0.007, 4, 9), RUIN, 0x5a4232, { x: e * (0.64 + (i % 2) * 0.16), y: 0.9, z: q, rx: Math.PI / 2, rz: i }); } for (const q of [-0.9, 0.6, 2.2]) bar(s, RUIN, 0x3a332c, [e * 0.55, 0.5, q], [e * 0.55, 0.86, q], 0.016, 0.016, 5); } s.add(sheet((u, v) => [-0.9 + u * 0.36, 0.9 + Math.sin(u * 3 + v * 5) * 0.03, 1.4 + v * 1.1], 4, 6, 0.03, (i, j) => (i * 7 + j * 3) % 5 === 0), RUIN, 0x15110f); inside(s, { y: 0.5 }, () => bank(s, 0.3, 2.6, 0.4, 0.5, 0.14)); for (const q of [0.1, 1.4]) rope(s, SURF.webbing, 0x1a1613, [[-0.4, 1.92, q], [-0.42, 1.5, q + 0.04], [-0.36, 1.32, q], [-0.32, 1.5, q - 0.03], [-0.3, 1.92, q]], 0.012);
    // Eight rims on the ground, the wire of the tyres still round some of them
    for (const e of [-1, 1]) for (let i = 0; i < 4; i++) {
      const q = -2.28 + i * 1.42 + (i > 1 ? 0.06 : 0), cx = e * 1.17, y = 0.32; s.add(spun([[0.24, -0.15], [0.31, -0.15], [0.32, -0.12], [0.26, -0.09], [0.25, 0.06], [0.31, 0.12], [0.33, 0.15], [0.3, 0.16], [0.22, 0.1], [0.12, 0.06], [0.11, 0.14], [0.001, 0.15]], 20), RUIN, 0x5b4a3c, turnTo(cx, y, q, e > 0 ? 'x' : '-x'), 34); for (let k = 0; k < 6; k++) s.rod(SURF.metal, 0x40372f, cx + e * 0.1, y + Math.sin(k * 1.047) * 0.17, q + Math.cos(k * 1.047) * 0.17, 0.014, 0.03, { axis: 'x', seg: 6 });
      bar(s, RUIN, 0x3a332c, [e * 0.9, 0.58, q], [cx - e * 0.12, y, q], 0.06, 0.05, 8); bar(s, RUIN, 0x3a332c, [e * 0.93, 0.95, q + 0.2], [e * 1.02, 0.4, q + 0.06], 0.032, 0.032, 7); if ((i + (e > 0 ? 1 : 0)) % 2) for (let k = 0; k < 4; k++) s.add(new THREE.TorusGeometry(0.36 + k * 0.022, 0.006, 4, 22), RUIN, 0x5a4232, { x: cx - e * 0.06 + k * e * 0.05, y: 0.34 - k * 0.004, z: q + k * 0.02, ry: Math.PI / 2 + (k - 1.5) * 0.12 });
      s.add(sheet((u, v) => { const a = -0.3 + u * 3.7; return [e * (0.95 + v * 0.42), 0.62 + Math.sin(a) * 0.42, q + Math.cos(a) * 0.56]; }, 8, 1, 0.02), K, shade(C, 0.8), {}, 50);
    }
    // Small turret, its gun drooping; drivers' shutters; what hangs on the front
    s.add(spun([[0.6, 0], [0.6, 0.06], [0.54, 0.07], [0.4, 0.36], [0.36, 0.4], [0.001, 0.42]], 26), K, C, { x: 0.05, y: 1.96, z: -0.75 }, 34); inside(s, { x: 0.05, y: 2.17, z: -0.75, ry: -0.7 }, () => { s.box(K, shade(C, 0.85), 0, 0, -0.5, 0.28, 0.2, 0.24, { r: 0.04 }); inside(s, { z: -0.6, rx: -0.2 }, () => { s.add(spun([[0.05, 0], [0.05, 0.5], [0.032, 0.54], [0.028, 1.45], [0.044, 1.47], [0.044, 1.62], [0.02, 1.62]], 12), K, shade(C, 0.7), turnTo(0, 0, 0, '-z'), 30); snowLine(s, [0, 0, -0.1], [0, 0, -1.2], 0.045, 0.05, 6); }); s.box(K, shade(C, 0.9), -0.24, 0.14, -0.22, 0.16, 0.12, 0.2, { r: 0.02 }); });
    inside(s, { y: 1.735, z: -1.83, rx: -0.66 }, () => { for (const e of [-1, 1]) { s.box(SURF.rubber, SOOT, e * 0.5, 0.0, -0.02, 0.62, 0.34, 0.06); s.box(K, shade(C, 0.8), e * 0.5, 0.2, -0.1, 0.72, 0.03, 0.3, { r: 0.01, rx: e > 0 ? -0.9 : 0.2 }); for (const f of [-1, 1]) s.box(K, shade(C, 0.8), e * 0.5 + f * 0.34, 0, -0.04, 0.04, 0.42, 0.05); } });
    s.add(sheet((u, v) => [(u - 0.5) * 2.1, 1.09 + v * 0.5 + Math.sin(u * 5) * 0.012, -3.42 + v * 0.99 + (u > 0.8 ? v * -0.08 : 0)], 6, 3, 0.02), K, shade(C, 0.88)); for (const e of [-1, 1]) { s.add(spun([[0.03, 0], [0.1, 0.04], [0.105, 0.1], [0.09, 0.105], [0.05, 0.05], [0.001, 0.045]], 14), K, shade(C, 0.8), turnTo(e * 1.12, 1.27, -2.82, '-z'), 34); s.add(new THREE.TorusGeometry(0.06, 0.02, 7, 14, 4.6), K, STEEL, { x: e * 0.6, y: 0.76, z: -3.22, ry: Math.PI / 2 }); }
    s.rod(K, shade(C, 0.75), -1.36, 1.5, -0.6, 0.075, 1.3, { axis: 'z', seg: 12 }); for (let i = 0; i < 7; i++) s.box(K, shade(C, 0.6), -1.36, 1.5, -1.1 + i * 0.17, 0.17, 0.17, 0.02, { r: 0.004 }); for (const q of [0.6, 1.5, 2.4]) inside(s, { x: -1.21, y: 1.49, z: q, rz: -0.37 }, () => { s.rod(K, shade(C, 0.8), 0, 0, 0, 0.075, 0.05, { axis: 'x', seg: 12 }); s.rod(SURF.rubber, SOOT, -0.026, 0, 0, 0.035, 0.01, { axis: 'x', seg: 8 }); });
    lettering(s, '12', 0.3, 0x5c584e, { x: -1.262, y: 1.42, z: 0.1, ry: -Math.PI / 2, rx: -0.373 });
    blanket(s, [[-0.98, 1.98, -1.45], [-0.45, 1.98, -1.45], [-0.5, 1.98, 0.1], [-0.98, 1.98, 0.1]], 0.12, 31); blanket(s, [[-0.98, 1.98, 1.65], [0.98, 1.98, 1.65], [0.98, 1.98, 3.05], [-0.98, 1.98, 3.05]], 0.17, 32); blanket(s, [[-0.95, 1.52, -2.3], [0.9, 1.52, -2.3], [0.95, 1.14, -3.3], [-1.0, 1.14, -3.3]], 0.1, 33); blanket(s, [[-0.32, 2.36, -1.0], [0.38, 2.36, -1.0], [0.38, 2.36, -0.45], [-0.32, 2.36, -0.45]], 0.11, 34, { n: 8 });
    bank(s, -1.3, 0.4, 0.8, 2.2, 0.36); bank(s, 1.4, -1.7, 0.8, 1.3, 0.4); bank(s, 0, -3.2, 1.3, 0.8, 0.45); bank(s, 1.3, 3.2, 0.7, 0.9, 0.5); bank(s, -0.9, 4.5, 0.6, 0.7, 0.18);
  }));
}

// ---- Lorry -----------------------------------------------------------------------------------------------------------
/** Wooden ammunition box with rope handles, its underside at `y`. `open` shows what is in it. */
export function ammoBox(s: Sculpt, at: Place, w = 0.8, h = 0.34, d = 0.4, o: { open?: boolean; seed?: number; mark?: string } = {}) {
  const r = seeded((o.seed ?? 1) * 17 + 3), C = 0x5d6242, wood = (k = 1) => shade(C, k * (0.8 + r() * 0.35));
  inside(s, at, () => {
    for (const e of [-1, 1]) { for (let i = 0; i < 2; i++) { s.box(SURF.wood, wood(), 0, h * (0.27 + i * 0.47), e * (d / 2 - 0.012), w, h * 0.45, 0.024, { r: 0.004 }); s.box(SURF.wood, wood(), e * (w / 2 - 0.012), h * (0.27 + i * 0.47), 0, 0.024, h * 0.45, d - 0.05, { r: 0.004 }); } for (const f of [-1, 1]) s.box(SURF.wood, wood(0.8), f * w * 0.36, h * 0.49, e * (d / 2 + 0.008), 0.05, h * 0.94, 0.018, { r: 0.004 }); rope(s, SURF.webbing, 0xa08c62, [[e * (w / 2 + 0.005), h * 0.62, -d * 0.24], [e * (w / 2 + 0.05), h * 0.5, 0], [e * (w / 2 + 0.005), h * 0.62, d * 0.24]], 0.011, 0.06, 5); }
    s.box(SURF.wood, wood(0.6), 0, 0.02, 0, w - 0.04, 0.03, d - 0.04); const lid = () => { for (let i = 0; i < 3; i++) s.box(SURF.wood, wood(), 0, 0, (i - 1) * d * 0.335, w + 0.02, 0.022, d * 0.32, { r: 0.004 }); for (const f of [-1, 1]) s.box(SURF.wood, wood(0.8), f * w * 0.36, 0.018, 0, 0.05, 0.018, d, { r: 0.004 }); };
    if (o.open) inside(s, { x: 0.04, y: h * 0.5, z: -d * 0.5 - 0.1, rx: -1.25, rz: 0.03 }, lid); else inside(s, { y: h - 0.005 }, lid);
    for (const [q, a] of [[d / 2 + 0.0015, 0], [-d / 2 - 0.0015, Math.PI]]) lettering(s, o.mark ?? '7.62', h * 0.3, 0xa9a992, { y: h * 0.5, z: q, ry: a }, { jp: !!o.mark });
  });
}
/** One brick of explosive in waxed paper with a strap. */
const brick = (s: Sculpt, x: number, y: number, z: number, ry: number) => inside(s, { x, y, z, ry }, () => { s.box(SURF.leather, 0x8f7d54, 0, 0.03, 0, 0.21, 0.058, 0.07, { r: 0.01 }); s.box(SURF.webbing, 0x3c3a2c, 0.03, 0.03, 0, 0.022, 0.062, 0.074, { r: 0.004 }); s.box(SURF.satin, 0xa32a1c, -0.05, 0.0602, 0, 0.05, 0.002, 0.04); });
/** Drum of fuel, standing or lying. */
export function drum(s: Sculpt, at: Place, c: Paint = 0x54603f, rust = 0.5) {
  inside(s, at, () => { s.add(spun([[0.001, 0.02], [0.27, 0.02], [0.275, 0], [0.29, 0], [0.29, 0.02], [0.284, 0.03], [0.284, 0.28], [0.298, 0.295], [0.284, 0.31], [0.284, 0.57], [0.298, 0.585], [0.284, 0.6], [0.284, 0.85], [0.29, 0.86], [0.29, 0.88], [0.275, 0.88], [0.27, 0.86], [0.001, 0.86]], 22), old(rust), c, {}, 30); s.rod(SURF.metal, 0x5f5950, 0.17, 0.87, 0.05, 0.035, 0.03, { seg: 10 }); s.rod(SURF.metal, 0x5f5950, -0.18, 0.865, 0, 0.018, 0.02, { seg: 8 }); });
}
/** Big wheel of a lorry with a block tread. */
function lorryWheel(s: Sculpt, x: number, y: number, z: number, side: 1 | -1, twin: boolean) {
  const r = 0.48, w = 0.24, way = side > 0 ? 'x' : '-x';
  for (const k of twin ? [0, -0.27] : [0]) { const cx = x + side * k; s.add(spun([[0.27, -w / 2], [r * 0.9, -w / 2], [r - 0.01, -w * 0.4], [r, -w * 0.2], [r, w * 0.2], [r - 0.01, w * 0.4], [r * 0.9, w / 2], [0.27, w / 2]], 26), SURF.tyre, 0x1a1b1c, turnTo(cx, y, z, way), 34); if (!k) for (let i = 0; i < 26; i++) for (const f of [-1, 1]) s.add(new THREE.BoxGeometry(w * 0.46, 0.03, 0.055), SURF.tyre, 0x202122, new THREE.Matrix4().makeTranslation(cx + f * w * 0.25, y, z).multiply(new THREE.Matrix4().makeRotationX((i / 26) * 6.283)).multiply(place({ y: r, ry: f * 0.35, z: f * 0.03 }))); }
  s.add(spun([[0.28, w * 0.46], [0.26, w * 0.5], [0.24, w * 0.3], [0.2, w * 0.05], [0.13, w * 0.05], [0.12, w * 0.45], [0.08, w * 0.5], [0.07, w * 0.75], [0.001, w * 0.78]], 20), P, shade(OLIVE, 0.85), turnTo(x, y, z, way), 34); for (let i = 0; i < 8; i++) { const a = i * 0.785; s.rod(SURF.metal, 0x4c443c, x + side * w * 0.1, y + Math.sin(a) * 0.165, z + Math.cos(a) * 0.165, 0.014, 0.03, { axis: 'x', seg: 6 }); }
}
/** Splinter of glass left in a frame: three corners in x and y. */
const splinter = (s: Sculpt, [a, b, c]: [number, number][], z = 0) => s.add(sheet((u, v) => [a[0] + (b[0] - a[0]) * u * (1 - v) + (c[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u * (1 - v) + (c[1] - a[1]) * v, z], 1, 3, 0.006), SURF.glass, 0x33464f);
/** The lorry itself, on its wheels, its middle at 0. `rags` is how much of the canvas has gone. */
function lorry(s: Sculpt, rags: number, seed: number) {
  const C = OLIVE, w = 1.12, r = seeded(seed), wv = wobble(seed);
  // Frame, axles, springs
  for (const e of [-1, 1] as const) { s.box(WORN, 0x5e594e, e * 0.42, 0.78, 0.05, 0.09, 0.18, 6.3, { r: 0.012 }); lorryWheel(s, e * 0.98, 0.47, -2.2, e, false); for (const q of [1.3, 2.36]) lorryWheel(s, e * 1.0, 0.47, q, e, true); for (const q of [-2.2, 1.3, 2.36]) for (let i = 0; i < 4; i++) s.box(WORN, 0x564b41, e * 0.42, 0.55 + i * 0.022, q, 0.07, 0.018, 0.9 - i * 0.17); s.box(P, shade(C, 0.8), e * 0.86, 0.75, -0.15, 0.42, 0.42, 0.95, { r: 0.05 }); }
  for (const q of [-2.2, 1.3, 2.36]) { bar(s, WORN, 0x5e594e, [-0.95, 0.47, q], [0.95, 0.47, q], 0.06, 0.06, 8); if (q > 0) s.ball(WORN, 0x5e594e, 0, 0.47, q, 0.19, 0.19, 0.2, 12); } bar(s, WORN, 0x5e594e, [0, 0.62, -1.2], [0, 0.48, 1.2], 0.045, 0.045, 8); for (const q of [-1.2, 0.3, 1.85, 3.1]) s.box(WORN, 0x5e594e, 0, 0.78, q, 0.8, 0.12, 0.08);
  // Bonnet, grille, wings, bumper with a winch
  s.add(block([[-0.52, 0.95, -3.16], [0.52, 0.95, -3.16], [-0.66, 0.95, -1.9], [0.66, 0.95, -1.9], [-0.46, 1.5, -3.12], [0.46, 1.5, -3.12], [-0.6, 1.62, -1.9], [0.6, 1.62, -1.9], [-0.3, 1.58, -3.1], [0.3, 1.58, -3.1], [-0.4, 1.72, -1.9], [0.4, 1.72, -1.9]], 0.04), P, C); s.box(SURF.rubber, SOOT, 0, 1.25, -3.165, 0.8, 0.5, 0.03); for (let i = 0; i < 9; i++) s.box(P, shade(C, 0.9), -0.36 + i * 0.09, 1.25, -3.19, 0.035, 0.52, 0.03, { r: 0.01 }); s.box(P, C, 0, 1.53, -3.18, 0.9, 0.06, 0.06, { r: 0.02 }); for (const e of [-1, 1]) for (let i = 0; i < 6; i++) s.box(SURF.rubber, SOOT, e * 0.605, 1.24, -2.75 + i * 0.09, 0.02, 0.24, 0.035, { ry: e * 0.1 });
  for (const e of [-1, 1]) { s.add(sheet((u, v) => { const a = 0.05 + u * 2.75, q = Math.min(1, Math.sin(a) * 1.25); return [e * (0.56 + v * 0.6), 0.78 + q * 0.44 + (v > 0.95 ? -0.03 : 0), -2.2 - Math.cos(a) * 0.66]; }, 10, 3, 0.025), P, C, {}, 50); s.add(spun([[0.05, 0], [0.115, 0.05], [0.125, 0.11], [0.11, 0.12], [0.001, 0.1]], 16), P, shade(C, 0.9), turnTo(e * 0.78, 1.32, -2.72, '-z'), 34); s.rod(SURF.glass, 0x202c34, e * 0.78, 1.32, -2.838, 0.1, 0.012, { axis: 'z', seg: 16 }); s.box(P, shade(C, 0.8), e * 0.5, 0.75, -3.38, 0.09, 0.22, 0.2); s.box(SURF.metal, 0x4c463e, e * 1.0, 0.62, -1.25, 0.34, 0.03, 0.4); }
  s.box(P, shade(C, 0.85), 0, 0.78, -3.45, 2.3, 0.2, 0.1, { r: 0.03 }); s.rod(WORN, 0x5e594e, 0, 0.86, -3.3, 0.09, 0.5, { axis: 'x', seg: 12 }); for (let i = 0; i < 8; i++) s.add(new THREE.TorusGeometry(0.095, 0.01, 5, 14), SURF.steel, 0x4a443c, { x: -0.18 + i * 0.05, y: 0.86, z: -3.3, ry: Math.PI / 2 });
  // Cab
  s.add(block([[-w, 0.95, -1.95], [w, 0.95, -1.95], [-w, 0.95, -0.72], [w, 0.95, -0.72], [-w, 1.66, -1.95], [w, 1.66, -1.95], [-w, 1.66, -0.72], [w, 1.66, -0.72]], 0.05), P, C); s.box(SURF.rubber, 0x08090a, 0, 1.98, -1.28, 2.06, 0.66, 0.96); s.add(block([[-w + 0.03, 2.3, -1.9], [w - 0.03, 2.3, -1.9], [-w + 0.03, 2.3, -0.7], [w - 0.03, 2.3, -0.7], [-w + 0.12, 2.44, -1.76], [w - 0.12, 2.44, -1.76], [-w + 0.12, 2.44, -0.76], [w - 0.12, 2.44, -0.76]], 0.03), P, C);
  for (const e of [-1, 1]) {
    s.box(P, C, e * (w - 0.05), 1.98, -1.84, 0.09, 0.7, 0.09, { rx: 0.1 }); s.box(P, C, e * (w - 0.05), 1.98, -0.76, 0.09, 0.7, 0.1); s.box(SURF.rubber, SOOT, e * (w + 0.002), 1.32, -1.86, 0.008, 0.68, 0.012); s.box(SURF.rubber, SOOT, e * (w + 0.002), 1.32, -0.86, 0.008, 0.68, 0.012); s.box(SURF.rubber, SOOT, e * (w + 0.002), 0.99, -1.36, 0.008, 0.012, 1.0); s.box(P, shade(C, 0.92), e * (w + 0.004), 1.24, -1.36, 0.02, 0.36, 0.72, { r: 0.02 }); s.box(SURF.metal, 0x5a544a, e * (w + 0.025), 1.54, -1.0, 0.03, 0.03, 0.14, { r: 0.01 }); for (const q of [1.12, 1.52]) s.rod(P, shade(C, 0.8), e * (w + 0.01), q, -1.86, 0.022, 0.09, { seg: 8 });
    rope(s, SURF.metal, 0x3a3631, [[e * w, 1.6, -1.95], [e * (w + 0.26), 1.72, -2.08], [e * (w + 0.26), 2.1, -2.08]], 0.011, 0.1, 5); s.box(P, DARK, e * (w + 0.26), 2.0, -2.1, 0.2, 0.3, 0.03, { r: 0.012 }); s.box(SURF.glass, 0x222c36, e * (w + 0.26), 2.0, -2.082, 0.17, 0.27, 0.006);
    inside(s, { x: e * 0.52, y: 1.98, z: -1.9, rx: 0.1 }, () => { for (const [px, py, pw, ph] of [[0, 0.3, 0.98, 0.06], [0, -0.3, 0.98, 0.06], [-0.46, 0, 0.06, 0.66], [0.46, 0, 0.06, 0.66]]) s.box(P, C, px, py, 0, pw, ph, 0.06, { r: 0.012 }); if (e < 0) s.box(SURF.glass, 0x18232c, 0, 0, 0.0, 0.88, 0.56, 0.012); else { splinter(s, [[-0.44, -0.28], [-0.1, -0.28], [-0.44, 0.1]]); splinter(s, [[0.44, -0.28], [0.44, 0.2], [0.28, -0.05]]); splinter(s, [[0.1, 0.28], [0.44, 0.28], [0.36, 0.12]]); } bar(s, SURF.metal, DARK, [-0.1, -0.3, -0.04], [0.2, 0.05, -0.03], 0.006, 0.006, 4); });
  }
  s.box(P, shade(C, 0.6), 0, 2.0, -0.7, 1.7, 0.5, 0.02); bar(s, RUIN, 0x4a3b30, [w - 0.1, 1.0, -0.55], [w - 0.1, 2.62, -0.55], 0.055, 0.055, 12); bar(s, RUIN, 0x4a3b30, [w - 0.1, 2.6, -0.55], [w - 0.1, 2.74, -0.46], 0.05, 0.05, 12);
  // Bed: planks, drop sides with ribs, tailgate hanging
  for (let i = 0; i < 9; i++) s.box(OLD_WOOD, shade(0x6a5a44, 0.7 + r() * 0.5), -w + 0.125 + i * 0.249, 1.1, 1.35, 0.24, 0.05, 3.7, { r: 0.006 }); for (let i = 0; i < 6; i++) s.box(WORN, 0x5e594e, 0, 1.03, -0.3 + i * 0.68, 2.2, 0.1, 0.07);
  for (const e of [-1, 1]) { for (let i = 0; i < 3; i++) s.box(PAINTED, shade(0x6f7654, 0.75 + r() * 0.4), e * w, 1.23 + i * 0.17, 1.35, 0.035, 0.155, 3.7, { r: 0.006 }); for (let i = 0; i < 7; i++) s.box(P, shade(C, 0.75), e * (w + 0.025), 1.38, -0.4 + i * 0.58, 0.03, 0.56, 0.06); s.box(P, C, e * w, 1.665, 1.35, 0.06, 0.035, 3.72); s.box(P, shade(C, 0.8), e * 0.98, 1.0, 3.1, 0.3, 0.34, 0.02); s.box(SURF.lens, 0x4a0c08, e * 0.98, 0.98, 3.22, 0.16, 0.08, 0.03); }
  for (let i = 0; i < 3; i++) s.box(PAINTED, shade(0x6f7654, 0.8 + r() * 0.3), 0, 1.23 + i * 0.17, -0.48, 2.2, 0.155, 0.035); inside(s, { y: 1.08, z: 3.22, rx: Math.PI - 0.12 }, () => { for (let i = 0; i < 3; i++) s.box(PAINTED, shade(0x6f7654, 0.75 + r() * 0.4), 0, 0.12 + i * 0.17, 0, 2.2, 0.155, 0.035, { r: 0.006 }); for (const q of [-0.9, 0, 0.9]) s.box(P, shade(C, 0.75), q, 0.29, -0.03, 0.06, 0.54, 0.03); }); for (const e of [-1, 1]) rope(s, SURF.metal, 0x4a4038, [[e * w, 1.6, 3.2], [e * (w - 0.03), 1.2, 3.34], [e * (w - 0.05), 0.72, 3.3]], 0.009, 0.1, 4);
  // Hoops and canvas
  const arch = (u: number, k = 1): [number, number] => { const a = Math.PI * u, c = Math.cos(a), n = Math.sin(a); return [-Math.sign(c) * Math.abs(c) ** 0.55 * w * k, 1.66 + Math.abs(n) ** 0.7 * 1.2 * k]; };
  for (let i = 0; i < 5; i++) { const q = -0.42 + i * 0.885, lean = rags > 0.5 ? (r() - 0.5) * 0.35 : 0; rope(s, P, shade(C, 0.7), Array.from({ length: 13 }, (_, j): V3 => { const [px, py] = arch(j / 12, 0.985); return [px, py, q + lean * (py - 1.66)]; }), 0.018, 0.14, 6); }
  const tear = (u: number, v: number) => 1.15 - rags * 1.35 - wv(u * 3.4 + 2, v * 6.5) - wv(v * 9, u * 5) * 0.4, back = (u: number) => 0.9 + 0.035 * Math.sin(u * 23) + 0.02 * Math.sin(u * 51), hem = (u: number, v: number) => (u > 0.12 && u < 0.88 ? back(u) - v : 1), NU = 28, NV = 40;
  const cloth = (u: number, v: number): V3 => { const [px, py] = arch(u), between = Math.sin(v * Math.PI * 4) ** 2, top = Math.max(0, Math.sin(Math.PI * u)); return [px * (1 + 0.012 * wv(v * 14, u * 9)) - Math.sign(px) * between * 0.04 * (1 - top), py - between * (0.09 * top + 0.02) + 0.012 * wv(u * 11, v * 12), -0.46 + v * 3.66]; };
  s.add(sheet((u0, v0) => { let [u, v] = u0 > 0.01 && u0 < 0.99 && v0 > 0.01 ? onEdge(tear, u0, v0, 1 / NU, 1 / NV) : [u0, v0]; if (u > 0.12 && u < 0.88 && Math.abs(v - back(u)) < 0.6 / NV) v = back(u); return cloth(u, v); }, NU, NV, 0.012, (i, j) => { const u = (i + 0.5) / NU, v = (j + 0.5) / NV; return tear(u, v) < 0 || hem(u, v) < 0; }), SURF.cloth, 0x5a5f45, {}, 70);
  if (rags < 0.5) { // Snow in the hollows of the roof, nowhere near a hole
    const rows: V3[][] = []; for (let j = 0; j <= 34; j++) rows.push(Array.from({ length: 13 }, (_, i): V3 => { const u = 0.3 + (i / 12) * 0.4, v = 0.02 + (j / 34) * 0.84, p = cloth(u, v), side = Math.min(i, 12 - i, j, 34 - j) / 2.5, h = side ? 0.13 * Math.min(1, side) ** 0.6 * Math.min(1, Math.max(0, tear(u, v) - 0.12) * 3) * (0.45 + 0.55 * Math.sin(v * Math.PI * 4) ** 2) : 0; return [p[0], p[1] + h - (h < 0.012 ? 0.03 : 0), p[2]]; })); s.add(outward(grid(rows), [0, 0, 1.3]), SURF.snow, 0xdde6f5, {}, 80);
  }
  for (let i = 0; i < 7; i++) { const u = 0.18 + r() * 0.64, v = i < 4 ? 0.9 : r() * 0.8, [px, py] = arch(u), l = 0.25 + r() * 0.5, q = -0.46 + v * 3.66, wide = 0.08 + r() * 0.12; s.add(sheet((a, b) => [px + (a - 0.5) * wide * (1 - b * 0.6) + Math.sin(b * 4 + i) * 0.03, py - 0.04 - b * l, q + Math.sin(b * 3 + i * 2) * 0.06], 2, 5, 0.008), SURF.cloth, 0x50553d, {}, 70); }
  for (const e of [-1, 1]) for (let i = 0; i < 9; i++) bar(s, SURF.webbing, 0x8a7a55, [e * (w + 0.012), 1.74, -0.3 + i * 0.42], [e * (w + 0.04), 1.42, -0.3 + i * 0.42 + 0.05], 0.006, 0.006, 4);
}
/** Where the open crate of explosives stands in the back of the lorry that stands, before it is placed: reach it from behind. */
export const CHARGE: V3 = [0.15, 1.4, 2.72];
/** Army lorry, 2.4 x 6.8, 2.9 high. `stands` has an open back with the crate at `CHARGE`; `tipped` lies on its left side with its load in the snow. */
export function truck(s: Sculpt, x: number, z: number, ry: number, how: 'stands' | 'tipped') {
  stand(s, x, z, ry, () => {
    if (how === 'stands') {
      lorry(s, 0.18, 5); const y = 1.127;
      ammoBox(s, { x: 0.15, y, z: 2.72, ry: 0.06 }, 0.86, 0.36, 0.5, { open: true, seed: 3, mark: '爆薬' }); s.box(SURF.wood, 0xa58f5c, 0.15, y + 0.16, 2.72, 0.78, 0.1, 0.42, { ry: 0.06 }); for (let i = 0; i < 8; i++) brick(s, 0.15 + ((i % 4) - 1.5) * 0.19, y + 0.21, 2.62 + Math.floor(i / 4) * 0.19, i % 3 ? 1.6 : 1.45); s.box(SURF.glow, hdr('#ff4a2a', 2.2), 0.4, y + 0.274, 2.62, 0.02, 0.012, 0.02);
      for (const [px, py, q, a] of [[-0.62, 0, 2.5, 0.1], [-0.6, 0.36, 2.45, -0.05], [-0.62, 0, 1.5, 0], [0.55, 0, 1.6, 0.04], [0.5, 0.36, 1.62, 0.12], [-0.05, 0, 0.7, 0], [0.7, 0, 0.5, 0], [0.68, 0.36, 0.5, 0.1]]) ammoBox(s, { x: px, y: y + py, z: q, ry: Math.PI / 2 + a }, 0.8, 0.35, 0.42, { seed: px * 10 + q }); drum(s, { x: -0.72, y, z: 0.4 }); drum(s, { x: 0.1, y, z: -0.08 }, 0x4a5a6a);
      blanket(s, [[-1.0, 2.44, -1.76], [1.0, 2.44, -1.76], [1.0, 2.44, -0.78], [-1.0, 2.44, -0.78]], 0.16, 41); blanket(s, [[-0.42, 1.6, -3.05], [0.42, 1.6, -3.05], [0.5, 1.72, -1.98], [-0.5, 1.72, -1.98]], 0.1, 42); for (const e of [-1, 1]) blanket(s, [[e * 0.62, 1.24, -2.6], [e * 1.12, 1.23, -2.6], [e * 1.12, 1.23, -1.85], [e * 0.62, 1.24, -1.85]], 0.08, 48 + e, { n: 8 });
      bank(s, -1.1, -2.0, 0.8, 1.2, 0.4); bank(s, 1.2, 1.6, 0.8, 1.7, 0.4); bank(s, -1.2, 1.9, 0.7, 1.3, 0.34); bank(s, 0, -3.4, 1.2, 0.7, 0.34);
    } else {
      inside(s, { x: 1.38, y: 1.12, z: 0, rz: Math.PI / 2 - 0.05, rx: 0.012 }, () => lorry(s, 0.62, 9)); // Its left side is down and its wheels look to +x
      const spill: [number, number, number, number, number, number][] = [[-1.9, 0, 1.2, 0.4, 0, 0], [-2.35, 0, 0.4, 1.2, 0, 0], [-1.75, 0.02, 2.5, -0.3, 0.2, 0], [-1.95, 0.33, 1.1, 0.9, 0, 0.05], [-0.9, 0, 3.75, 0.7, 0, 0], [-1.6, 0, 3.6, 2.0, 0.55, 0], [-0.7, 0.33, 3.8, 0.3, 0, 0], [0.3, 0, 4.0, 1.1, 0, 0]]; spill.forEach(([px, py, q, a, b, c], i) => ammoBox(s, { x: px, y: py, z: q, ry: a, rx: b, rz: c }, 0.8, 0.34, 0.42, { seed: i + 60, open: i === 1 }));
      drum(s, { x: -2.6, y: 0.27, z: 2.0, rx: Math.PI / 2, ry: 0.5 }); drum(s, { x: 0.55, y: 0.27, z: 3.5, rx: Math.PI / 2, ry: 1.9 }, 0x4a5a6a, 0.7); drum(s, { x: -2.2, y: 0, z: -0.5 }); jerry(s, { x: -1.95, y: 0.0, z: 0.2, ry: 0.6 }); for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 0.25 + ((i * 13) % 10) * 0.07, px = -2.45 + Math.cos(a) * d, q = 0.85 + Math.sin(a) * d * 0.8; bar(s, SURF.metal, 0xa08548, [px, 0.02, q], [px + 0.05 * Math.cos(i), 0.025, q + 0.05 * Math.sin(i)], 0.008, 0.005, 6); }
      blanket(s, [[0.0, 2.22, -0.55], [0.36, 2.22, -0.55], [0.36, 2.24, 3.1], [0.0, 2.24, 3.1]], 0.12, 51); blanket(s, [[-0.95, 2.2, -1.9], [0.3, 2.24, -1.9], [0.3, 2.24, -0.78], [-0.95, 2.2, -0.78]], 0.16, 52);
      for (const q of [-2.2, 1.3, 2.36]) blanket(s, [[0.55, 2.2, q - 0.38], [1.2, 2.17, q - 0.38], [1.2, 2.17, q + 0.38], [0.55, 2.2, q + 0.38]], 0.11, 54 + q, { n: 9 }); for (const [px, py] of [[0.62, 1.59], [0.66, 0.75]]) snowLine(s, [px, py, -3.0], [px, py, 3.1], 0.07, 0.06, py);
      bank(s, -0.9, -1.2, 1.6, 1.5, 0.5); bank(s, 0.9, 0.2, 0.9, 1.6, 0.36); bank(s, 0.6, -3.1, 1.1, 0.9, 0.55); bank(s, -1.4, 1.9, 1.3, 1.6, 0.22); bank(s, 0.1, 3.4, 1.4, 0.9, 0.26); sapling(s, 1.5, 0, -1.2, 2.4, 12);
    }
  });
}

// ---- Scout car --------------------------------------------------------------------------------------------------------
/** The lamp that still burns, before the car is placed, and where it points. */
export const HEADLAMP = { at: [0.5, 0.76, -1.68] as V3, to: [0.16, -0.09, -1] as V3 };
/** Where the rifle lies in the foam: its middle, and its turn (order YXZ) for a gun built with its barrel to -z: on its right side, muzzle to -x. */
export const CASE = { at: [0, 1.06, 1.2] as V3, rotation: new THREE.Euler(0, Math.PI / 2, -Math.PI / 2, 'YXZ'), long: 1.16, wide: 0.36 };
/** Foot of the tree it hit. A pine with its trunk here hides the cut top. */
export const TRUNK = { at: [-0.12, 0, -2.02] as V3, r: 0.27, h: 2.5 };
/** Small open car, 1.7 x 3.7 and 1.6 high at the bar, its nose wrapped round a tree not long ago. An open rifle case lies on the deck behind the seats. */
export function scoutCar(s: Sculpt, x: number, z: number, ry: number) {
  const C = 0x7d8272, Q = old(0.16), K = shade(C, 0.62), [tx, , tz] = TRUNK.at, wv = wobble(33), UPY = new THREE.Vector3(0, 1, 0);
  stand(s, x, z, ry, () => {
    s.add(tube([[-0.05, 0.62, 0.58], [0.08, 0.46, 0.44], [0.3, 0.34, 0.33], [0.8, 0.29, 0.29], [1.7, 0.27, 0.27], [2.5, 0.25, 0.25]] as Ring[], { seg: 16, folds: 0.05, seed: 4 }), SURF.bark, 0x4a4038, { x: tx, z: tz }, 60); for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4; s.limb(SURF.bark, 0x423931, [tx + Math.cos(a) * 0.26, 0.16, tz + Math.sin(a) * 0.26], [tx + Math.cos(a) * 0.85, -0.05, tz + Math.sin(a) * 0.85], [[0, 0.14, 0.12], [0.5, 0.08, 0.07], [1, 0.03, 0.03]], { seg: 8 }); }
    s.add(sheet((u, v) => { const a = Math.PI / 2 - 0.75 + u * 1.5, k = 0.315 + 0.01 * wv(u * 8, v * 9); return [tx + Math.cos(a) * k, 0.45 + v * 0.62 + 0.05 * wv(u * 9), tz + Math.sin(a) * k]; }, 7, 5, 0.02), SURF.wood, 0xc9a56c, {}, 40); // Bark torn off
    inside(s, { y: 0.02, rx: 0.02, rz: -0.02 }, () => {
      // Tub: floor, sides with cut-away doors, tail
      s.box(Q, K, 0, 0.46, 0.3, 1.3, 0.05, 2.5); for (const e of [-1, 1]) { s.add(profile([[-0.78, 0.42], [1.68, 0.47], [1.72, 0.94], [0.62, 0.94], [0.5, 0.66], [-0.3, 0.64], [-0.5, 1.02], [-0.78, 1.02]], 0.045, { bevel: 0.012, round: 0.06 }), Q, C, { x: e * 0.68 }); s.box(Q, K, e * 0.42, 0.44, 0.1, 0.08, 0.12, 3.1); s.box(Q, shade(C, 0.8), e * 0.71, 0.5, 0.1, 0.05, 0.07, 1.0, { r: 0.02 }); for (const q of [0.68, 1.02]) s.rod(SURF.metal, 0x59554c, e * 0.71, 0.72, q, 0.016, 0.02, { axis: 'x', seg: 8 });
        s.add(sheet((u, v) => { const a = 0.15 + u * 2.6, q = Math.min(1, Math.sin(a) * 1.3); return [e * (0.68 + v * 0.2), 0.5 + q * 0.36 - (v > 0.9 ? 0.02 : 0), 1.12 - Math.cos(a) * 0.46]; }, 10, 3, 0.018), Q, C, {}, 50); }
      s.box(Q, C, 0, 0.7, 1.7, 1.38, 0.5, 0.045, { r: 0.015 }); s.box(Q, C, 0, 0.935, 1.23, 1.36, 0.03, 0.94, { r: 0.01 }); s.box(Q, shade(C, 0.85), 0, 0.72, 0.77, 1.3, 0.42, 0.03); for (let i = 0; i < 6; i++) s.box(Q, shade(C, 0.9), -0.5 + i * 0.2, 0.953, 1.23, 0.05, 0.012, 0.84, { r: 0.005 });
      // Bonnet folded up in the middle, wings pushed back, grille and bumper round the trunk
      const push = (px: number) => 0.36 * Math.exp(-(((px - tx) / 0.4) ** 2));
      s.add(sheet((u, v) => { const px = (u - 0.5) * 1.12, k = push(px), fold = Math.exp(-(((v - 0.56) / 0.13) ** 2)); return [px * (1 - v * 0.06), 1.0 - v * 0.1 + fold * (0.13 + k * 0.42) + 0.014 * wv(u * 7, v * 9) - Math.abs(u - 0.5) ** 3 * 0.35, -0.76 - v * 0.86 + k * v + fold * 0.02]; }, 14, 16, 0.014), Q, C, {}, 32);
      s.add(sheet((u, v) => { const px = (u - 0.5) * 1.3; return [px, 0.9 - v * 0.42 + 0.012 * wv(u * 9, 2), -1.64 + push(px) * (1.02 - v * 0.1) + Math.sin(v * 3) * 0.02]; }, 18, 4, 0.02), Q, shade(C, 0.95), {}, 40); for (let i = 0; i < 9; i++) { const px = -0.36 + i * 0.09; s.box(SURF.rubber, SOOT, px, 0.7, -1.655 + push(px) * 0.98, 0.034, 0.26, 0.02, { ry: (px - tx) * -1.1 * Math.min(1, push(px) * 4), r: 0.01 }); }
      rope(s, Q, 0x3b3d3a, Array.from({ length: 13 }, (_, i): V3 => { const px = -0.84 + i * 0.14; return [px, 0.47 + 0.03 * wv(i), -1.8 + push(px) * 1.25 + Math.abs(px) * 0.06]; }), 0.045, 0.08, 8); s.box(Q, 0x3b3d3a, 0.55, 0.38, -1.7, 0.05, 0.12, 0.12);
      for (const e of [-1, 1]) s.add(sheet((u, v) => { const crush = e < 0 ? 0.3 : 0.06, drop = u > 0.72 ? (u - 0.72) * 1.3 : 0; return [e * (0.56 + v * 0.34), 0.88 - drop + crush * Math.exp(-(((u - 0.34) / 0.12) ** 2)) * (0.5 + v * 0.5) + (e < 0 ? 0.03 * wv(u * 9, v * 4) : 0), -1.66 + u * 1.02 + crush * (1 - u) * 0.8]; }, 14, 4, 0.016), Q, C, {}, 36);
      s.box(SURF.metal, 0x34322e, 0.05, 0.72, -1.05, 0.62, 0.36, 0.5, { r: 0.05 });
      // Lamps: the left one is in pieces
      s.add(spun([[0.04, 0], [0.095, 0.03], [0.108, 0.1], [0.098, 0.115], [0.085, 0.1], [0.001, 0.05]], 18), Q, C, new THREE.Matrix4().compose(new THREE.Vector3(HEADLAMP.at[0], HEADLAMP.at[1], HEADLAMP.at[2] + 0.1), new THREE.Quaternion().setFromUnitVectors(UPY, new THREE.Vector3(...HEADLAMP.to).normalize()), new THREE.Vector3(1, 1, 1)), 34); s.ball(SURF.glow, hdr('#ffe6b8', 3.4), HEADLAMP.at[0] + 0.006, HEADLAMP.at[1] - 0.004, HEADLAMP.at[2] + 0.008, 0.082, 0.082, 0.025, 14);
      s.add(spun([[0.04, 0], [0.095, 0.03], [0.108, 0.1], [0.096, 0.1], [0.001, 0.03]], 18), Q, C, { x: -0.6, y: 0.7, z: -1.5, rx: -1.1, ry: 0.5 }, 34); rope(s, SURF.rubber, 0x141414, [[-0.58, 0.72, -1.46], [-0.56, 0.6, -1.6], [-0.62, 0.45, -1.58]], 0.006, 0.05, 4);
      // Windscreen: frame bent, glass gone but for the corners
      inside(s, { y: 1.0, z: -0.7, rx: 0.22 }, () => { rope(s, Q, C, [[-0.66, 0, 0], [-0.65, 0.42, 0.01], [-0.6, 0.5, 0.02], [0, 0.49, 0.05], [0.6, 0.5, 0], [0.65, 0.42, -0.02], [0.66, 0, 0]], 0.02, 0.07, 8); s.box(Q, C, 0, 0.02, 0, 1.34, 0.05, 0.04, { r: 0.012 }); s.box(Q, C, 0, 0.25, 0.02, 0.03, 0.48, 0.03); splinter(s, [[-0.63, 0.05], [-0.2, 0.05], [-0.63, 0.34]], 0.015); splinter(s, [[0.63, 0.05], [0.63, 0.44], [0.4, 0.05]], 0.015); splinter(s, [[-0.02, 0.05], [-0.02, 0.4], [-0.16, 0.05]], 0.015); splinter(s, [[0.02, 0.47], [0.3, 0.47], [0.02, 0.2]], 0.015); });
      // Seats, wheel, dials, sticks, the bar over their heads
      s.box(Q, K, 0, 0.9, -0.62, 1.3, 0.22, 0.12, { r: 0.03 }); for (let i = 0; i < 4; i++) { s.rod(SURF.metal, 0x59554c, -0.42 + i * 0.12, 0.92, -0.555, 0.042, 0.02, { axis: 'z', seg: 14 }); s.rod(SURF.glow, hdr('#ffb45a', i < 2 ? 0.8 : 0.12), -0.42 + i * 0.12, 0.92, -0.544, 0.032, 0.004, { axis: 'z', seg: 12 }); } inside(s, { x: -0.36, y: 1.0, z: -0.38, rx: -0.5 }, () => { s.add(new THREE.TorusGeometry(0.17, 0.014, 7, 24), SURF.leather, 0x17130f); for (let i = 0; i < 3; i++) bar(s, SURF.metal, 0x59554c, [0, 0, 0], [Math.cos(i * 2.09 + 0.5) * 0.17, Math.sin(i * 2.09 + 0.5) * 0.17, 0], 0.009, 0.009, 5); }); bar(s, SURF.metal, 0x3a3833, [-0.36, 1.0, -0.38], [-0.36, 0.84, -0.66], 0.018); for (const q of [-0.04, 0.05]) { bar(s, SURF.metal, 0x59554c, [q, 0.5, -0.2], [q + 0.02, 0.86, -0.1], 0.01); s.ball(SURF.rubber, 0x121212, q + 0.02, 0.87, -0.1, 0.024); }
      for (const e of [-1, 1]) { const px = e * 0.35, seat = 0x3d3a2e; s.add(tube([[-0.05, 0.2, 0.2], [-0.03, 0.225, 0.225], [0.03, 0.225, 0.225], [0.055, 0.19, 0.19], [0.06, 0.02, 0.02]] as Ring[], { seg: 20, square: 5, folds: 0.01 }), SURF.leather, seat, { x: px, y: 0.72, z: 0.16 }, 60); s.add(tube([[-0.24, 0.19, 0.035], [-0.21, 0.215, 0.055], [0.18, 0.21, 0.055], [0.25, 0.17, 0.04]] as Ring[], { seg: 20, square: 5, folds: 0.01 }), SURF.leather, seat, { x: px, y: 1.02, z: 0.42, rx: 0.2 }, 60); for (const f of [-1, 1]) rope(s, SURF.metal, 0x34322e, [[px + f * 0.2, 0.5, 0.0], [px + f * 0.2, 0.68, 0.02], [px + f * 0.2, 0.68, 0.34], [px + f * 0.2, 1.24, 0.48]], 0.013, 0.12, 6); }
      rope(s, Q, shade(C, 0.8), [[-0.64, 0.92, 0.7], [-0.63, 1.44, 0.66], [-0.56, 1.55, 0.65], [0, 1.56, 0.65], [0.56, 1.55, 0.65], [0.63, 1.44, 0.66], [0.64, 0.92, 0.7]], 0.026, 0.08, 9); for (const e of [-1, 1]) bar(s, Q, shade(C, 0.8), [e * 0.6, 1.46, 0.66], [e * 0.65, 0.95, 1.58], 0.02);
      // Wheels: the front left one knocked under
      const tyre = (px: number, py: number, q: number, e: 1 | -1, tilt = 0, steer = 0) => inside(s, { x: px, y: py, z: q, rz: tilt, ry: steer }, () => { const way = e > 0 ? 'x' : '-x'; s.add(spun([[0.2, -0.09], [0.33, -0.09], [0.36, -0.06], [0.365, 0], [0.36, 0.06], [0.33, 0.09], [0.2, 0.09]], 26), SURF.tyre, 0x1a1b1c, turnTo(0, 0, 0, way), 34); for (let i = 0; i < 24; i++) for (const f of [-1, 1]) s.add(new THREE.BoxGeometry(0.08, 0.022, 0.045), SURF.tyre, 0x202122, new THREE.Matrix4().makeRotationX((i / 24) * 6.283 + (f > 0 ? 0.13 : 0)).multiply(place({ x: f * 0.045, y: 0.362, ry: f * 0.3 }))); s.add(spun([[0.205, 0.075], [0.195, 0.085], [0.18, 0.04], [0.1, 0.0], [0.09, 0.05], [0.05, 0.06], [0.045, 0.1], [0.001, 0.105]], 20), Q, C, turnTo(0, 0, 0, way), 34); for (let i = 0; i < 5; i++) s.rod(SURF.metal, 0x59554c, e * 0.03, Math.sin(i * 1.257) * 0.125, Math.cos(i * 1.257) * 0.125, 0.012, 0.025, { axis: 'x', seg: 6 }); });
      tyre(-0.74, 0.33, -0.98, -1, -0.32, 0.45); tyre(0.75, 0.35, -1.14, 1, 0.02, 0.3); tyre(-0.76, 0.35, 1.12, -1); tyre(0.76, 0.35, 1.12, 1); for (const q of [-1.1, 1.12]) bar(s, SURF.metal, 0x34322e, [-0.7, 0.35, q], [0.7, 0.35, q], 0.035, 0.035, 8); inside(s, { x: 0.12, y: 0.72, z: 1.82, ry: -Math.PI / 2 }, () => tyre(0, 0, 0, 1)); jerry(s, { x: -0.5, y: 0.52, z: 1.86, ry: Math.PI / 2 }, C); s.box(Q, K, -0.5, 0.51, 1.84, 0.4, 0.03, 0.22); for (const e of [-1, 1]) s.box(SURF.lens, 0x5a0f0a, e * 0.6, 0.62, 1.735, 0.09, 0.06, 0.03);
      lettering(s, '伝令', 0.17, 0xb9beb0, { x: 0.5, y: 0.8, z: 1.7245 }, { jp: true });
      // Rifle case, open, the lid leaning on the bar
      inside(s, { y: 0.952, z: 1.2 }, () => {
        const W = 1.24, D = 0.44; s.add(profile([[-D / 2, 0], [D / 2, 0], [D / 2, 0.13], [D / 2 - 0.025, 0.13], [D / 2 - 0.025, 0.03], [-D / 2 + 0.025, 0.03], [-D / 2 + 0.025, 0.13], [-D / 2, 0.13]], W, { bevel: 0.006, round: 0.008 }), SURF.polymer, 0x20242a); for (const e of [-1, 1]) s.box(SURF.polymer, 0x20242a, e * (W / 2 - 0.013), 0.066, 0, 0.026, 0.128, D - 0.02); s.box(SURF.velvet, 0x3a3f49, 0, 0.045, 0, W - 0.05, 0.05, D - 0.05, { r: 0.004 }); // Foam, with the shape of the gun pressed into it
        s.box(SURF.velvet, 0x14161a, 0, 0.0705, -0.02, 1.12, 0.003, 0.13, { r: 0.001 }); s.box(SURF.velvet, 0x14161a, 0.12, 0.0705, 0.09, 0.1, 0.003, 0.14, { r: 0.001 }); for (let i = 0; i < 3; i++) s.box(SURF.velvet, 0x14161a, -0.44 + i * 0.1, 0.0705, 0.125, 0.075, 0.003, 0.11, { r: 0.001 });
        for (const e of [-1, 1]) { s.box(SURF.metal, 0x8a919c, e * 0.38, 0.09, D / 2 + 0.008, 0.09, 0.06, 0.018, { r: 0.005 }); s.box(SURF.metal, 0x5b616b, e * (W / 2 + 0.004), 0.07, 0, 0.016, 0.1, 0.2, { r: 0.004 }); } s.box(SURF.rubber, 0x101216, 0, 0.07, D / 2 + 0.03, 0.2, 0.03, 0.03, { r: 0.012 }); s.box(SURF.glow, hdr('#d6ff45', 1.7), 0, 0.1315, D / 2 - 0.012, 0.5, 0.004, 0.01, { r: 0.001 });
        inside(s, { y: 0.135, z: -D / 2, rx: -1.86 }, () => { s.box(SURF.polymer, 0x20242a, 0, 0.022, D / 2, W, 0.05, D, { r: 0.012 }); s.box(SURF.velvet, 0x3a3f49, 0, -0.012, D / 2, W - 0.06, 0.03, D - 0.06, { r: 0.012 }); for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) s.add(new THREE.ConeGeometry(0.05, 0.03, 4).rotateX(Math.PI), SURF.velvet, 0x343943, { x: -0.52 + i * 0.13, y: -0.036, z: D / 2 - 0.12 + j * 0.12, ry: 0.785 }); for (let i = 0; i < 4; i++) s.box(SURF.polymer, 0x2a2f36, -0.45 + i * 0.3, 0.052, D / 2, 0.05, 0.014, D * 0.86, { r: 0.005 }); lettering(s, 'MERIDIAN', 0.06, 0xb8c832, { y: 0.0485, z: D / 2, rx: -Math.PI / 2, ry: Math.PI }); });
      });
      blanket(s, [[-0.5, 1.0, -0.8], [0.52, 1.0, -0.8], [0.52, 0.97, -1.05], [-0.5, 0.97, -1.05]], 0.05, 61, { n: 8 }); blanket(s, [[0.17, 0.79, -0.02], [0.52, 0.79, -0.02], [0.52, 0.79, 0.33], [0.17, 0.79, 0.33]], 0.06, 62, { n: 7 }); blanket(s, [[0.3, 0.95, 1.46], [0.66, 0.95, 1.46], [0.66, 0.95, 1.68], [0.3, 0.95, 1.68]], 0.05, 63, { n: 6 }); snowLine(s, [-0.55, 1.56, 0.65], [0.55, 1.56, 0.65], 0.027, 0.03, 4);
    });
    bank(s, tx + 0.3, tz - 0.1, 0.8, 0.7, 0.3); bank(s, -0.85, 1.4, 0.5, 0.7, 0.2); bank(s, 0.8, -0.3, 0.4, 0.8, 0.18);
  });
}


// ---- Earthworks and obstacles -------------------------------------------------------------------------------------------
/** Wall of sandbags along x, `len` metres long, 1 high and 0.55 deep. */
export function sandbags(s: Sculpt, x: number, z: number, ry: number, len = 3) {
  const r = seeded(Math.round(x * 7 + z * 13 + len * 5)), C = [0x8a8168, 0x7b745f, 0x94896c, 0x6f6b58];
  const bag = (px: number, y: number, pz: number, across: boolean, k = 1) => { const l = 0.285 * k, a = (r() - 0.5) * 0.1; s.add(tube([[-l, 0.05, 0.03], [-l * 0.86, 0.13, 0.078], [0, 0.152 + r() * 0.012, 0.1], [l * 0.86, 0.13, 0.078], [l, 0.05, 0.03]] as Ring[], { seg: 9, square: 2.7, folds: 0.03, seed: r() * 9 }), SURF.cloth, shade(C[Math.floor(r() * 4)], 0.8 + r() * 0.35), new THREE.Matrix4().multiplyMatrices(place({ x: px, y, z: pz, ry: (across ? Math.PI / 2 : 0) + a, rx: (r() - 0.5) * 0.08 }), new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0))), 75); };
  stand(s, x, z, ry, () => {
    for (let row = 0; row < 6; row++) {
      const y = 0.085 + row * 0.168, end = len / 2 - (row === 5 ? 0.12 : 0), across = row % 2 === 1, step = across ? 0.31 : 0.53, n = Math.max(1, Math.floor((end * 2) / step)), gap = (end * 2) / n;
      for (let i = 0; i < n; i++) { const px = -end + gap * (i + 0.5) + (row === 2 ? gap * 0.42 * (i < n - 1 ? 1 : -0.1) : row === 4 ? -gap * 0.3 * (i ? 1 : -0.2) : 0); if (across) bag(px, y, (r() - 0.5) * 0.03, true); else if (row === 5) bag(px, y, 0, false); else for (const e of [-1, 1]) bag(px + (e > 0 ? 0.04 : -0.04), y, e * 0.13, false); }
    }
    const n = Math.max(1, Math.round(len / 1.1)); for (let i = 0; i < n; i++) { const a = -len / 2 + (len / n) * i + 0.06, b = a + len / n - 0.1; blanket(s, [[a, 1.0, -0.15], [b, 1.0, -0.15], [b, 1.0, 0.15], [a, 1.0, 0.15]], 0.09, i + 70, { n: 8 }); } bank(s, len * 0.1, 0.3, len * 0.42, 0.4, 0.26); bank(s, -len * 0.15, -0.32, len * 0.3, 0.32, 0.16);
  });
}
/** Three steel beams bolted into a cross, against vehicles. 1.5 across, 1.3 high. */
export function hedgehog(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry, () => {
    const mid: V3 = [0, 0.62, 0]; for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.35, d = new THREE.Vector3(Math.cos(a) * 0.816, 0.577, Math.sin(a) * 0.816), l = i === 1 ? 1.0 : 1.1; iron(s, WORN, 0x6b5b4c, [mid[0] - d.x * l, mid[1] - d.y * l + 0.02, mid[2] - d.z * l], [mid[0] + d.x * l, mid[1] + d.y * l, mid[2] + d.z * l], 0.15, 'I', [Math.sin(a), 0, -Math.cos(a)]); snowLine(s, [d.x * 0.2, mid[1] + d.y * 0.2 + 0.03, d.z * 0.2], [d.x * 0.95, mid[1] + d.y * 0.95 + 0.03, d.z * 0.95], 0.06, 0.05, i); }
    for (const e of [-1, 1]) s.add(profile([[-0.2, -0.16], [0.2, -0.16], [0.26, 0.05], [0, 0.26], [-0.26, 0.05]], 0.02, { front: true, bevel: 0.004 }), WORN, 0x5a4a3e, { y: 0.62, z: e * 0.1, ry: e * 0.2 }); bolts(s, [[-0.12, 0.56, 0.12], [0.12, 0.56, 0.12], [0, 0.76, 0.12], [-0.12, 0.56, -0.12], [0.12, 0.56, -0.12]], 'z', 0.022); bank(s, 0.1, 0.05, 0.65, 0.6, 0.24);
  });
}
/** Coiled barbed wire along x on short pickets, `len` metres long, 0.95 high. Bullets pass through. */
export function wire(s: Sculpt, x: number, z: number, ry: number, len = 3) {
  const r = seeded(Math.round(x * 3 + z * 11 + len));
  stand(s, x, z, ry, () => {
    for (const [oy, oz, q, ph] of [[0.44, 0.0, 0.42, 0]] as const) { const turns = Math.round(len / 0.2), n = turns * 11, pts: V3[] = Array.from({ length: n + 1 }, (_, i) => { const a = (i / 11) * 6.283 + ph, k = q * (0.94 + 0.1 * Math.sin(i * 0.37)); return [(i / n - 0.5) * len + Math.sin(a * 0.5) * 0.05, oy + Math.sin(a) * k, oz + Math.cos(a) * k * 0.86]; }); for (let i = 0; i < n; i++) { bar(s, SURF.metal, 0x8a8f98, pts[i], pts[i + 1], 0.0045, 0.0045, 3); if (i % 3 === 0) { const [a, b, c] = pts[i], t = r() * 6; for (const f of [0, 1.6]) bar(s, SURF.metal, 0x9aa0aa, [a, b - Math.cos(t + f) * 0.028, c - Math.sin(t + f) * 0.028], [a, b + Math.cos(t + f) * 0.028, c + Math.sin(t + f) * 0.028], 0.0032, 0.001, 3); } } }
    const n = Math.max(2, Math.round(len / 1.5) + 1); for (let i = 0; i < n; i++) { const px = -len / 2 + 0.05 + ((len - 0.1) * i) / (n - 1), lean = (r() - 0.5) * 0.14; iron(s, WORN, 0x5f554a, [px, -0.05, 0], [px + lean, 1.12, 0.03], 0.045, 'L'); s.rod(SURF.snow, 0xdde6f5, px + lean, 1.13, 0.03, 0.035, 0.035, { top: 0.015, seg: 7 }); } for (const y of [0.3, 0.72]) rope(s, SURF.metal, 0x8a8f98, [[-len / 2, y, 0.02], [0, y - 0.06, 0.05], [len / 2, y, 0.02]], 0.005, 0.5, 3);
    bank(s, 0, 0, len * 0.42, 0.42, 0.14);
  });
}

// ---- Orison's camp -------------------------------------------------------------------------------------------------------
const CLEAN = 0xc4ccd8, BLUE = 0x1f55c8, FRAME = 0x4b525e, CANVAS = 0xc9d0dc;
/** Field tent, 4.4 wide, 6 long, 2.8 high at the ridge, open towards -z. One can walk in; a bunk and a locker stand along the walls. */
export function tent(s: Sculpt, x: number, z: number, ry: number) {
  const W = 2.15, L = 3, H = 1.75, R = 2.75, wv = wobble(51), skin = [0.9, 0, 0.05, 0.6] as const; // Lamps inside show through a little
  stand(s, x, z, ry, () => {
    for (const e of [-1, 1]) {
      // The wall hangs from pole to pole: tight at each, bellied out between, creased towards the corners
      const wall = (u: number, v: number, off = 0): V3 => { const bay = Math.sin(u * Math.PI * 3) ** 2, crease = 0.016 * Math.sin((u * 3 % 1) * 9 + v * 7) * bay * v; return [e * (W + off + 0.075 * bay * Math.sin(v * Math.PI) + crease + 0.018 * wv(u * 8, v * 3)), v * H, -L + u * L * 2]; };
      s.add(sheet((u, v) => wall(u, v), 42, 10, 0.012), skin, CANVAS, {}, 70);
      s.add(sheet((u, v) => { const p = wall(u, v * 0.13, 0.014 + 0.05 * (1 - v)); return p; }, 42, 2, 0.006), SURF.ripstop, 0x59606b, {}, 70); // The skirt, dark with wet
      for (const u of [0.012, 1 / 3, 2 / 3, 0.988]) { s.add(sheet((a, v) => wall(u + (a - 0.5) * 0.011, v, 0.012), 1, 10, 0.004), SURF.webbing, 0x8c94a3, {}, 70); const p = wall(u, 0.94, 0.02); s.box(SURF.ripstop, BLUE, p[0], p[1], p[2], 0.016, 0.17, 0.17, { r: 0.006, rx: Math.PI / 4 }); s.rod(SURF.metal, 0xb5bcc8, p[0] + e * 0.008, p[1], p[2], 0.022, 0.012, { axis: 'x', seg: 10 }); }
      // Windows of clear film with the light of the lamp behind them
      for (const u of [1 / 6, 5 / 6]) { const p = wall(u, 0.66, 0.018); s.box(SURF.webbing, 0x747c8a, p[0], p[1], p[2], 0.02, 0.5, 0.74, { r: 0.03 }); s.box([0.2, 0, 0.35, 1.6], 0x7f9fbd, p[0] + e * 0.008, p[1], p[2], 0.016, 0.4, 0.64, { r: 0.02 }); s.box(SURF.webbing, 0x747c8a, p[0] + e * 0.014, p[1], p[2], 0.014, 0.41, 0.025, { r: 0.003 }); s.limb(SURF.ripstop, CANVAS, [p[0] + e * 0.05, p[1] + 0.29, p[2] - 0.4], [p[0] + e * 0.05, p[1] + 0.29, p[2] + 0.4], [[0, 0.035, 0.04], [0.5, 0.045, 0.05], [1, 0.035, 0.04]], { seg: 10, folds: 0.05, seed: 3 }); }
      s.add(sheet((u, v) => { const bay = Math.sin(u * Math.PI * 3) ** 2; return [e * W * 1.06 * (1 - v), H - 0.05 + v * (R - H + 0.05) - bay * Math.sin(v * Math.PI) * 0.07, -L - 0.12 + u * (L * 2 + 0.24)]; }, 24, 7, 0.014), skin, CANVAS, {}, 70);
      s.add(sheet((u, v) => { const bay = Math.sin(u * Math.PI * 3) ** 2, q = 0.3 + v * 0.1; return [e * (W * 1.06 * (1 - q)), H - 0.05 + q * (R - H + 0.05) - bay * Math.sin(q * Math.PI) * 0.07 + 0.012, -L - 0.12 + u * (L * 2 + 0.24)]; }, 24, 1, 0.004), SURF.ripstop, BLUE, {}, 70); // Stripe
      s.add(sheet((u, v) => [e * W * 1.06, H - 0.04 - v * 0.17 - 0.02 * Math.abs(Math.sin(u * 28)), -L - 0.12 + u * (L * 2 + 0.24)], 40, 1, 0.006), skin, shade(CANVAS, 0.9), {}, 70);
      for (let i = 0; i < 4; i++) { const q = -L + i * 2; bar(s, SURF.alu, 0x9aa3b0, [e * (W - 0.05), 0, q], [e * (W - 0.05), H, q], 0.022, 0.022, 8); bar(s, SURF.alu, 0x9aa3b0, [e * (W - 0.05), H - 0.03, q], [0, R - 0.07, q], 0.022, 0.022, 8); if (i < 4) { bar(s, SURF.webbing, 0x2f5fd0, [e * W * 1.05, H, q], [e * (W + 0.95), 0.03, q], 0.007, 0.007, 4); bar(s, SURF.metal, 0x8f8a80, [e * (W + 0.93), 0.12, q], [e * (W + 1.0), -0.06, q], 0.012, 0.012, 5); } }
      // Front wall beside the way in, its flap rolled and tied
      s.add(sheet((u, v) => { const px = 0.82 + u * (W - 0.82), top = H + (R - H) * (1 - px / W); return [e * px, v * top, -L + 0.02 * wv(u * 6, v * 4) + (1 - u) * 0.02]; }, 14, 12, 0.012), skin, CANVAS, {}, 70); s.box(SURF.webbing, 0x8c94a3, e * (W - 0.03), H / 2, -L - 0.012, 0.05, H, 0.01, { r: 0.004 }); s.box(SURF.ripstop, 0x59606b, e * (0.86 + (W - 0.86) / 2), 0.1, -L - 0.022, W - 0.88, 0.2, 0.012, { r: 0.005 }); s.add(tube([[0.05, 0.06, 0.05], [0.5, 0.08, 0.07], [1.0, 0.055, 0.06], [1.5, 0.08, 0.07], [2.0, 0.05, 0.05]] as Ring[], { seg: 16, folds: 0.09, seed: e }), SURF.ripstop, CANVAS, { x: e * 0.82, z: -L - 0.05 }, 70); for (const y of [0.55, 1.05, 1.6]) s.rod(SURF.webbing, BLUE, e * 0.82, y, -L - 0.05, 0.079, 0.035, { seg: 14 });
      s.add(sheet((u, v) => { const px = u * W, top = H + (R - H) * (1 - u); return [e * px, v * top, L + 0.025 * wv(u * 7, v * 4)]; }, 6, 8, 0.012), skin, CANVAS, {}, 70);
      bank(s, e * (W + 0.1), 0.2, 0.62, 2.6, 0.22); bank(s, e * 1.6, -L - 0.15, 0.6, 0.35, 0.18);
    }
    s.add(sheet((u, v) => [(u * 2 - 1) * 0.82, 2.1 + v * (R - 0.02 - Math.abs(u * 2 - 1) * 0.82 * 0.45 - 2.1), -L], 6, 2, 0.012), skin, CANVAS, {}, 70); bar(s, SURF.alu, 0x9aa3b0, [0, R - 0.06, -L], [0, R - 0.06, L], 0.025, 0.025, 8); bank(s, 0, L + 0.1, 1.8, 0.45, 0.4);
    warning(s, { x: 1.45, y: 1.35, z: -L - 0.03, ry: Math.PI }, 0.62, '前進基地 3', 'ORISON FORWARD', { kind: 'orison' });
    for (let i = 0; i < 3; i++) for (const e of [-1, 1]) { const q = -L + 0.1 + i * 2; blanket(s, [[e * 0.12, R - 0.11, q], [e * 0.95, R - 0.52, q], [e * 0.95, R - 0.52, q + 1.8], [e * 0.12, R - 0.11, q + 1.8]], 0.13, 80 + i * 2 + (e > 0 ? 1 : 0), { n: 9 }); }
    // Inside: matting, bunk, locker, lamp on a hook
    for (let i = 0; i < 9; i++) s.box(OLD_WOOD, shade(0x6c5f4d, 0.8 + (i % 3) * 0.12), 0, 0.02, -2.55 + i * 0.64, 1.5, 0.03, 0.56, { r: 0.006 }); s.box(SURF.ripstop, 0x2c3f66, -1.62, 0.44, 1.2, 0.72, 0.05, 1.95, { r: 0.02 }); s.add(tube([[-0.9, 0.3, 0.05], [-0.6, 0.33, 0.09], [0.6, 0.32, 0.08], [0.9, 0.26, 0.05]] as Ring[], { seg: 12, square: 3, folds: 0.04 }), SURF.velvet, 0x5b6578, { x: -1.62, y: 0.5, z: 1.15, rx: Math.PI / 2 }, 70); for (const q of [0.35, 1.2, 2.05]) for (const f of [-1, 1]) bar(s, SURF.alu, 0x9aa3b0, [-1.62 + f * 0.34, 0.0, q + 0.1], [-1.62 - f * 0.34, 0.44, q + 0.1], 0.014, 0.014, 6);
    // Transit cases, one on the other: ribbed shells, latches, corner guards, a lamp that says they are locked
    for (const [y, h, seed] of [[0.29, 0.54, 1], [0.835, 0.53, 2]] as const) {
      s.box(SURF.armour, seed > 1 ? CLEAN : shade(CLEAN, 0.62), 1.7, y, 2.2, 0.58, h, 1.08, { r: 0.045 }); s.box(SURF.rubber, 0x0b0d11, 1.7, y + h * 0.18, 2.2, 0.592, 0.018, 1.092, { r: 0.004 });
      for (let i = 0; i < 6; i++) s.box(SURF.satin, shade(CLEAN, seed > 1 ? 0.8 : 0.48), 1.408, y - h * 0.16, 1.78 + i * 0.168, 0.018, h * 0.5, 0.05, { r: 0.008 });
      for (const q of [1.86, 2.54]) { s.box(SURF.metal, 0x8d94a1, 1.402, y + h * 0.18, q, 0.022, 0.13, 0.09, { r: 0.008 }); s.box(SURF.metal, 0x3c414b, 1.39, y + h * 0.15, q, 0.014, 0.06, 0.05, { r: 0.004 }); }
      for (const q of [1.69, 2.71]) for (const e of [-1, 1]) s.box(SURF.metal, 0x474c57, 1.44, y + e * (h / 2 - 0.045), q, 0.1, 0.09, 0.09, { r: 0.016 });
      s.box(SURF.satin, BLUE, 1.405, y + h * 0.35, 2.2, 0.012, 0.06, 0.5, { r: 0.003 }); s.box(SURF.glow, hdr(seed > 1 ? '#4dffb0' : '#4aa8ff', 1.8), 1.4, y + h * 0.35, 2.58, 0.008, 0.012, 0.05, { r: 0.002 });
    }
    inside(s, { x: 1.396, y: 0.98, z: 2.2, ry: -Math.PI / 2 }, () => lettering(s, '起爆装置', 0.05, 0xe8eef8, { z: 0.008 }, { jp: true, weight: 700 }));
    // The back wall: a board with the map of the yard, photographs and string; a rail of coats beside it
    inside(s, { x: 0, y: 1.42, z: L - 0.07, ry: Math.PI }, () => {
      s.box(SURF.satin, 0x20252e, 0, 0, 0, 1.5, 0.86, 0.03, { r: 0.012 }); s.box(SURF.cloth, 0x2a3f5c, -0.16, 0, 0.018, 1.02, 0.74, 0.006, { r: 0.002 }); for (let i = 0; i < 5; i++) { s.box(SURF.satin, 0x6d8db0, -0.16, -0.3 + i * 0.15, 0.022, 0.98, 0.004, 0.002); s.box(SURF.satin, 0x6d8db0, -0.56 + i * 0.2, 0, 0.022, 0.004, 0.7, 0.002); }
      for (const [a, b, w, h] of [[-0.42, 0.12, 0.22, 0.12], [-0.02, 0.16, 0.16, 0.2], [-0.2, -0.16, 0.4, 0.14], [0.2, -0.12, 0.12, 0.1]]) s.box(SURF.satin, 0xb8cbe0, a, b, 0.0235, w, h, 0.003, { r: 0.001 }); for (const [a, b] of [[-0.42, 0.12], [-0.02, 0.2], [-0.1, -0.16]]) { s.ball(SURF.paint, 0xd2281c, a, b, 0.034, 0.012, 0.012, 0.012, 8); }
      bar(s, SURF.satin, 0xc8352a, [-0.42, 0.12, 0.034], [-0.02, 0.2, 0.034], 0.0025, 0.0025, 3); bar(s, SURF.satin, 0xc8352a, [-0.02, 0.2, 0.034], [-0.1, -0.16, 0.034], 0.0025, 0.0025, 3);
      for (let i = 0; i < 5; i++) s.box(SURF.cloth, [0xd9d5c6, 0xcfd6df, 0xe2dcc4][i % 3], 0.54 + (i % 2) * 0.1 - 0.04, 0.28 - i * 0.135, 0.02 + i * 0.0008, 0.13, 0.11, 0.003, { rz: ((i * 37) % 11) * 0.02 - 0.1, r: 0.001 });
    });
    // A folding table by the way in: a slate that still glows, a lamp, a flask, a tangle of cable
    inside(s, { x: 1.62, z: -0.75, ry: -Math.PI / 2 }, () => {
      s.box(SURF.alu, 0x8d97a5, 0, 0.72, 0, 1.3, 0.03, 0.6, { r: 0.008 }); for (const e of [-1, 1]) { bar(s, SURF.alu, 0x7b8492, [e * 0.55, 0, -0.25], [e * 0.55, 0.71, 0.24], 0.013, 0.013, 6); bar(s, SURF.alu, 0x7b8492, [e * 0.55, 0, 0.25], [e * 0.55, 0.71, -0.24], 0.013, 0.013, 6); }
      s.box(SURF.satin, 0x14171d, -0.25, 0.9, -0.1, 0.46, 0.3, 0.02, { r: 0.012, rx: -0.3 }); inside(s, { x: -0.25, y: 0.903, z: -0.088, rx: -0.3 }, () => { s.box(SURF.glow, 0x0b2038, 0, 0, 0, 0.43, 0.27, 0.003); for (let i = 0; i < 6; i++) s.box(SURF.glow, hdr('#6fc4ff', 0.9), -0.08 - ((i * 7) % 5) * 0.012, 0.1 - i * 0.034, 0.003, 0.22 - ((i * 7) % 5) * 0.024, 0.01, 0.002); s.box(SURF.glow, hdr('#6fc4ff', 0.6), 0.13, -0.01, 0.003, 0.1, 0.14, 0.002); });
      s.box(SURF.polymer, 0x20242b, -0.25, 0.748, 0.14, 0.4, 0.022, 0.15, { r: 0.008 }); for (let i = 0; i < 3; i++) for (let k = 0; k < 9; k++) s.box(SURF.polymer, 0x3a404a, -0.41 + k * 0.04, 0.762, 0.1 + i * 0.04, 0.031, 0.008, 0.031, { r: 0.004 });
      s.add(spun([[0.04, 0], [0.043, 0.01], [0.043, 0.2], [0.03, 0.23], [0.03, 0.27], [0.001, 0.275]], 14), SURF.metal, 0x5d6b7c, { x: 0.3, y: 0.735, z: -0.1 }, 40); s.box(SURF.ripstop, 0x2c3f66, 0.42, 0.8, 0.1, 0.26, 0.13, 0.2, { r: 0.035, ry: 0.2 }); s.box(SURF.webbing, 0x15181d, 0.42, 0.87, 0.1, 0.05, 0.012, 0.21, { ry: 0.2, r: 0.004 }); s.box(SURF.armour, 0x4b5667, 0.2, 0.2, 0, 0.5, 0.36, 0.42, { r: 0.03 });
    });
    // A heater hose along the wall, a bag at the foot of the bunk
    s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-1.95, 0.12, -2.4], [-1.96, 0.13, -1.2], [-1.9, 0.12, -0.2], [-1.98, 0.5, 0.0], [-2.02, 1.05, 0.02], [-2.03, 1.3, 0.02], [-2.04, 1.42, 0.02]].map((q) => new THREE.Vector3(...q))), 40, 0.07, 9), SURF.ripstop, 0x9a7a2c); s.add(tube([[-0.36, 0.05, 0.05], [-0.3, 0.17, 0.15], [0.3, 0.18, 0.16], [0.36, 0.05, 0.05]] as Ring[], { seg: 14, folds: 0.05, seed: 4 }), SURF.ripstop, 0x3b4a3a, { x: -1.6, y: 0.17, z: -0.55, rx: Math.PI / 2 }, 70);
    s.rod(SURF.satin, FRAME, LAMPS.tent[0].at[0], R - 0.27, LAMPS.tent[0].at[2], 0.11, 0.05, { top: 0.05, seg: 14 }); s.ball(SURF.glow, hdr('#cfe4ff', 3), LAMPS.tent[0].at[0], R - 0.33, LAMPS.tent[0].at[2], 0.06, 0.05, 0.06, 10); bar(s, SURF.metal, FRAME, [0, R - 0.24, LAMPS.tent[0].at[2]], [0, R - 0.06, LAMPS.tent[0].at[2]], 0.006, 0.006, 4);
  });
}
/** Orison's watchtower: 2.6 square at the foot, floor at 4.4, roof at 6.7. The searchlight hangs under the front edge of the roof. */
export function watchtower(s: Sculpt, x: number, z: number, ry: number) {
  const F = 4.4, at = (y: number) => 1.25 - (y / F) * 0.2, L = SURF.satin, C = 0x59616e;
  stand(s, x, z, ry, () => {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    corners.forEach(([p, q], i) => { iron(s, L, C, [p * at(0), 0, q * at(0)], [p * at(F), F, q * at(F)], 0.13, 'L', [p, 0, 0]); s.box(SURF.poured, 0x9a9da2, p * at(0), 0.08, q * at(0), 0.5, 0.2, 0.5, { r: 0.03 }); const [u, v] = corners[(i + 1) % 4]; for (const [y0, y1] of [[0.35, 2.3], [2.3, F - 0.1]]) { iron(s, L, C, [p * at(y0), y0, q * at(y0)], [u * at(y1), y1, v * at(y1)], 0.06, 'L', [p + u, 0, q + v]); iron(s, L, C, [u * at(y0), y0, v * at(y0)], [p * at(y1), y1, q * at(y1)], 0.06, 'L', [p + u, 0, q + v]); iron(s, L, C, [p * at(y1), y1, q * at(y1)], [u * at(y1), y1, v * at(y1)], 0.07, 'L', [p + u, 0, q + v]); } s.box(SURF.metal, 0x747c89, p * at(2.3), 2.3, q * at(2.3), 0.2, 0.24, 0.2, { r: 0.01 }); s.rod(L, C, p * 1.12, 5.6, q * 1.12, 0.035, 2.3, { seg: 8 }); });
    // Floor, armoured parapet with a slot of light, roof
    s.box(L, 0x343a44, 0, F, 0, 2.5, 0.14, 2.5, { r: 0.02 }); for (let i = 0; i < 6; i++) s.box(L, C, 0, F - 0.13, -1.1 + i * 0.44, 2.3, 0.12, 0.05);
    for (let i = 0; i < 4; i++) inside(s, { ry: (i * Math.PI) / 2 }, () => { const door = i === 2; for (const e of door ? [-1, 1] : [0]) { const w = door ? 0.78 : 2.36, px = e * 0.8; s.box(SURF.armour, CLEAN, px, F + 0.6, -1.2, w, 0.96, 0.07, { r: 0.025 }); s.box(L, BLUE, px, F + 0.86, -1.24, w - 0.1, 0.14, 0.012); s.box(L, 0x343a44, px, F + 1.1, -1.2, w + 0.04, 0.06, 0.13, { r: 0.015 }); for (const f of [-0.42, 0, 0.42]) s.box(SURF.satin, 0x8d96a4, px + f * w, F + 0.52, -1.245, 0.03, 0.7, 0.02, { r: 0.006 }); snowLine(s, [px - w / 2, F + 1.1, -1.2], [px + w / 2, F + 1.1, -1.2], 0.06, 0.06, i + 3); } }); lettering(s, 'ORISON', 0.2, BLUE, { x: 0, y: F + 0.5, z: -1.262, ry: Math.PI }, { weight: 700 });
    s.add(block([[-1.45, 6.6, -1.5], [1.45, 6.6, -1.5], [-1.45, 6.72, 1.45], [1.45, 6.72, 1.45], [-1.42, 6.72, -1.48], [1.42, 6.72, -1.48], [-1.42, 6.9, 1.42], [1.42, 6.9, 1.42]], 0.02), SURF.armour, 0xaeb7c5); blanket(s, [[-1.45, 6.73, -1.48], [1.45, 6.73, -1.48], [1.45, 6.9, 1.44], [-1.45, 6.9, 1.44]], 0.26, 91, { ragged: 0.06 }); for (let i = 0; i < 7; i++) s.add(new THREE.ConeGeometry(0.018, 0.16 + (i % 3) * 0.12, 5).rotateX(Math.PI), SURF.ice, 0xbfd4ea, { x: -1.3 + i * 0.42, y: 6.52 - (i % 3) * 0.05, z: -1.48 });
    // Searchlight, box of electrics, aerial, ladder through a cage
    const p = LAMPS.watchtower[0].at; inside(s, { x: p[0], y: p[1], z: p[2] + 0.06, rx: -0.42 }, () => { s.add(spun([[0.001, -0.34], [0.12, -0.33], [0.2, -0.2], [0.25, 0], [0.27, 0.04], [0.25, 0.05], [0.235, 0.02], [0.001, 0.0]], 22), L, 0x3a404b, turnTo(0, 0, 0, '-z'), 34); s.rod(SURF.glow, hdr('#dcebff', 4), 0, 0, -0.026, 0.225, 0.02, { axis: 'z', seg: 22 }); for (const e of [-1, 0, 1]) s.box(L, 0x2a2e36, e * 0.1, 0, -0.045, 0.012, 0.48, 0.02); }); for (const e of [-1, 1]) bar(s, L, C, [p[0] + e * 0.29, p[1], p[2] + 0.12], [p[0] + e * 0.29, 6.6, p[2] + 0.12], 0.022, 0.022, 6); s.box(L, 0x8d96a4, 0.9, F + 0.5, 0.95, 0.4, 0.86, 0.3, { r: 0.03 }); s.box(SURF.glow, hdr('#4aa8ff', 1.6), 0.9, F + 0.7, 0.796, 0.2, 0.03, 0.006); bar(s, SURF.metal, C, [1.2, 6.8, 1.2], [1.2, 8.6, 1.2], 0.02, 0.008, 5); s.ball(SURF.glow, hdr('#ff3a4a', 2.4), 1.2, 8.62, 1.2, 0.045, 0.045, 0.045, 8);
    for (const e of [-1, 1]) bar(s, L, C, [e * 0.24, 0, 1.5], [e * 0.24, F + 1.1, 1.28], 0.022, 0.022, 7); for (let i = 0; i < 15; i++) { const y = 0.3 + i * 0.29; bar(s, SURF.metal, 0x7b838f, [-0.24, y, 1.5 - y * 0.04], [0.24, y, 1.5 - y * 0.04], 0.014, 0.014, 5); } bank(s, -0.9, -0.9, 0.7, 0.6, 0.3); bank(s, 0.9, 1.0, 0.8, 0.7, 0.32);
  });
}
/** Barrier across a road with a guard's hut. The pole reaches from x -1.4 to 2.7 at hip height, the hut is 1.5 square at x -2.6. */
export function boom(s: Sculpt, x: number, z: number, ry: number) {
  const L = SURF.satin; stand(s, x, z, ry, () => {
    inside(s, { x: -2.6 }, () => {
      s.box(SURF.poured, 0x8f9298, 0, 0.07, 0, 1.6, 0.14, 1.6, { r: 0.02 }); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.box(L, FRAME, a * 0.7, 1.25, c * 0.7, 0.1, 2.3, 0.1, { r: 0.015 });
      for (let i = 0; i < 4; i++) inside(s, { ry: (i * Math.PI) / 2 }, () => { if (i === 1) { s.box(SURF.armour, CLEAN, 0, 1.2, -0.7, 1.3, 2.05, 0.05, { r: 0.02 }); s.box(SURF.glass, 0x1a2a38, 0, 1.65, -0.728, 0.5, 0.6, 0.01); s.box(L, 0x2a2e36, 0.5, 1.15, -0.745, 0.05, 0.16, 0.04, { r: 0.01 }); return; } s.box(SURF.armour, CLEAN, 0, 0.62, -0.7, 1.3, 0.95, 0.06, { r: 0.02 }); s.box(L, BLUE, 0, 0.95, -0.734, 1.28, 0.1, 0.01); s.box([0.05, 0.6, 0.06, 2.4], 0x35536e, 0, 1.68, -0.69, 1.3, 1.1, 0.012); for (const y of [1.12, 2.22]) s.box(L, FRAME, 0, y, -0.7, 1.32, 0.06, 0.09); s.box(L, FRAME, 0, 1.68, -0.7, 0.05, 1.1, 0.06); });
      s.box(L, 0x343a44, 0, 2.45, 0, 1.9, 0.12, 1.9, { r: 0.03 }); s.box(SURF.glow, hdr('#bcd8ff', 1.7), 0, 2.375, 0, 0.7, 0.03, 0.12); blanket(s, [[-0.95, 2.51, -0.95], [0.95, 2.51, -0.95], [0.95, 2.51, 0.95], [-0.95, 2.51, 0.95]], 0.24, 95, { ragged: 0.07 }); s.box(L, 0x2a2e36, 0.2, 1.05, -0.45, 0.8, 0.05, 0.4, { r: 0.01 }); warning(s, { x: 0, y: 0.6, z: -0.737, ry: Math.PI }, 0.5, '検問所', 'CHECKPOINT', { kind: 'orison' }); });
    s.box(L, FRAME, -1.4, 0.5, 0, 0.34, 1.0, 0.36, { r: 0.03 }); s.box(L, BLUE, -1.4, 0.8, 0, 0.35, 0.08, 0.37); s.box(L, 0x2a2e36, -1.4, 1.06, 0, 0.2, 0.2, 0.3, { r: 0.03 }); s.box(WORN, 0x4a4d52, -1.85, 1.06, 0, 0.42, 0.26, 0.2, { r: 0.02 });
    for (let i = 0; i < 10; i++) s.rod(SURF.paint, i % 2 ? 0xd9dee6 : 0xb3201c, -1.2 + i * 0.4 + 0.0, 1.06, 0, 0.05 - i * 0.0012, 0.4, { axis: 'x', seg: 12 }); for (const px of [-0.2, 1.0, 2.2]) s.box(SURF.glow, hdr('#ff3a30', 2.1), px, 1.125, 0, 0.09, 0.05, 0.05, { r: 0.012 }); s.box(L, 0xb3201c, 0.7, 0.82, -0.012, 0.5, 0.36, 0.012, { r: 0.004 }); lettering(s, '止まれ', 0.15, 0xd9dee6, { x: 0.7, y: 0.86, z: -0.02, ry: Math.PI }, { jp: true, weight: 800 }); lettering(s, 'STOP', 0.09, 0xd9dee6, { x: 0.7, y: 0.71, z: -0.02, ry: Math.PI }); for (const px of [0.5, 0.9]) bar(s, SURF.metal, FRAME, [px, 1.0, -0.012], [px, 1.05, 0], 0.008, 0.008, 4);
    bar(s, L, FRAME, [2.66, 0, 0], [2.66, 0.98, 0], 0.045, 0.045, 8); s.add(new THREE.TorusGeometry(0.08, 0.018, 6, 12, Math.PI).rotateZ(Math.PI), L, FRAME, { x: 2.66, y: 1.06, ry: Math.PI / 2 }); snowLine(s, [-1.1, 1.06, 0], [2.6, 1.06, 0], 0.045, 0.045, 7); bank(s, -1.4, 0.2, 0.6, 0.4, 0.24); bank(s, 2.65, 0, 0.4, 0.35, 0.18); bank(s, -2.6, 0.75, 1.0, 0.5, 0.3);
  });
}
/** Field floodlight: a mast of 4.6 m on three legs with four lamps looking to -z and down, and the generator that feeds it. */
export function lampMast(s: Sculpt, x: number, z: number, ry: number) {
  const L = SURF.satin; stand(s, x, z, ry, () => {
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + Math.PI / 6, f: V3 = [Math.cos(a) * 0.85, 0.05, Math.sin(a) * 0.85]; bar(s, SURF.alu, 0x9aa3b0, [0, 1.35, 0], f, 0.026, 0.026, 8); bar(s, SURF.alu, 0x7b8492, [0, 0.5, 0], [f[0] * 0.55, 0.62, f[2] * 0.55], 0.016, 0.016, 6); s.rod(SURF.rubber, 0x15171b, f[0], 0.03, f[2], 0.08, 0.05, { seg: 12 }); } s.rod(SURF.alu, 0x9aa3b0, 0, 1.3, 0, 0.05, 2.2, { seg: 12 }); s.rod(SURF.alu, 0xaab3c0, 0, 3.1, 0, 0.037, 2.6, { seg: 12 }); for (const y of [1.35, 2.38]) s.rod(L, BLUE, 0, y, 0, 0.068, 0.12, { seg: 12 });
    s.box(L, FRAME, 0, 4.42, 0, 1.3, 0.07, 0.07, { r: 0.012 }); for (let i = 0; i < 4; i++) inside(s, { x: -0.5 + (i % 2) * 1.0, y: 4.2 + Math.floor(i / 2) * 0.42, z: -0.1, rx: -0.5, ry: i % 2 ? -0.2 : 0.2 }, () => { s.box(L, 0x2c313a, 0, 0, 0.04, 0.42, 0.32, 0.13, { r: 0.03 }); for (let k = 0; k < 6; k++) s.box(L, 0x3b414c, -0.15 + k * 0.06, 0, 0.13, 0.016, 0.28, 0.07); s.box(SURF.glow, hdr('#e4efff', 3.6), 0, 0, -0.028, 0.36, 0.26, 0.012, { r: 0.004 }); for (const e of [-1, 1]) s.box(L, 0x2c313a, e * 0.215, 0, -0.06, 0.012, 0.32, 0.12, { ry: e * -0.3 }); }); blanket(s, [[-0.68, 4.8, -0.18], [-0.32, 4.8, -0.18], [-0.32, 4.8, 0.08], [-0.68, 4.8, 0.08]], 0.06, 97, { n: 6 }); blanket(s, [[0.32, 4.8, -0.18], [0.68, 4.8, -0.18], [0.68, 4.8, 0.08], [0.32, 4.8, 0.08]], 0.06, 98, { n: 6 });
    inside(s, { z: 0.95, x: 0.2 }, () => { s.box(SURF.armour, CLEAN, 0, 0.42, 0, 1.0, 0.62, 0.6, { r: 0.05 }); s.box(L, BLUE, 0, 0.6, -0.303, 0.98, 0.1, 0.01); for (let i = 0; i < 6; i++) s.box(SURF.rubber, 0x0c0e12, 0.22, 0.22 + i * 0.05, -0.304, 0.4, 0.02, 0.012); s.box(L, 0x23272f, -0.28, 0.4, -0.306, 0.3, 0.22, 0.014, { r: 0.006 }); s.box(SURF.glow, hdr('#4dffb0', 1.4), -0.35, 0.45, -0.315, 0.05, 0.02, 0.004); for (const e of [-1, 1]) for (const f of [-1, 1]) s.rod(SURF.tyre, 0x17191d, e * 0.36, 0.1, f * 0.24, 0.1, 0.08, { axis: 'z', seg: 14 }); rope(s, L, FRAME, [[-0.45, 0.74, -0.26], [-0.45, 0.88, -0.26], [0.45, 0.88, -0.26], [0.45, 0.74, -0.26]], 0.017, 0.1, 6); blanket(s, [[-0.48, 0.73, -0.2], [0.48, 0.73, -0.2], [0.48, 0.73, 0.29], [-0.48, 0.73, 0.29]], 0.11, 99, { n: 8 }); }); rope(s, SURF.rubber, 0x15171b, [[-0.2, 0.4, 0.66], [-0.45, 0.1, 0.5], [-0.3, 0.03, 0.1], [-0.05, 0.4, 0.05], [0.04, 2.2, 0.05], [0.03, 4.3, 0.05]], 0.014, 0.12, 5); bank(s, 0.3, 1.25, 0.7, 0.4, 0.26);
  });
}
/** Folding table with a radio, a map under a lamp, a telephone and a cold mug. 1.5 x 0.75, 0.78 high; one works at it from +z. */
export function fieldDesk(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry, () => {
    for (let i = 0; i < 4; i++) s.box(SURF.alu, 0x9aa3b0, 0, 0.76, -0.28 + i * 0.187, 1.5, 0.028, 0.18, { r: 0.006 }); for (const e of [-1, 1]) { for (const f of [-1, 1]) bar(s, SURF.alu, 0x7b8492, [e * 0.62, 0.0, f * 0.3], [e * 0.62, 0.745, -f * 0.3], 0.014, 0.014, 6); s.box(SURF.satin, BLUE, e * 0.752, 0.76, 0, 0.012, 0.04, 0.74); }
    radioSet(s, -0.42, 0.775, -0.12, 0.25); const wv = wobble(3); s.add(sheet((u, v) => [-0.06 + u * 0.72, 0.779 + 0.012 * Math.max(0, wv(u * 6, v * 5)) + (u > 0.93 ? (u - 0.93) * 0.5 : 0), -0.3 + v * 0.54], 12, 8, 0.002), SURF.cloth, 0xcfcab4, {}, 70); for (const [a, c] of [[[0.02, 0.784, -0.2], [0.55, 0.784, 0.1]], [[0.1, 0.784, 0.14], [0.35, 0.784, -0.22]], [[0.35, 0.784, -0.22], [0.6, 0.784, -0.16]]] as [V3, V3][]) bar(s, SURF.satin, 0x3a5a8a, [a[0], 0.786, a[2]], [c[0], 0.789, c[2]], 0.004, 0.004, 3); for (const [px, pz] of [[0.2, -0.05], [0.44, 0.02], [0.5, -0.18]]) { s.rod(SURF.paint, 0xb8261c, px, 0.8, pz, 0.008, 0.025, { seg: 6 }); s.ball(SURF.paint, 0xd2281c, px, 0.818, pz, 0.012, 0.012, 0.012, 7); }
    bar(s, SURF.metal, FRAME, [0.66, 0.77, -0.3], [0.66, 1.16, -0.3], 0.01, 0.01, 6); bar(s, SURF.metal, FRAME, [0.66, 1.16, -0.3], [0.42, 1.22, -0.12], 0.009, 0.009, 6); s.add(spun([[0.09, 0], [0.085, 0.02], [0.04, 0.09], [0.001, 0.1]], 16), SURF.satin, BLUE, { x: 0.4, y: 1.15, z: -0.1 }, 40); s.ball(SURF.glow, hdr('#ffdca8', 3), 0.4, 1.165, -0.1, 0.045, 0.03, 0.045, 10);
    s.box(SURF.leather, 0x2a2f26, -0.55, 0.82, 0.24, 0.24, 0.09, 0.14, { r: 0.012 }); bar(s, SURF.polymer, 0x15171b, [-0.65, 0.885, 0.24], [-0.45, 0.885, 0.24], 0.017, 0.017, 8); s.add(spun([[0.036, 0], [0.04, 0.005], [0.04, 0.09], [0.034, 0.09], [0.033, 0.03], [0.001, 0.028]], 14), SURF.porcelain, 0xb8c0cc, { x: 0.63, y: 0.775, z: 0.2 }, 40); s.add(new THREE.TorusGeometry(0.026, 0.006, 6, 10), SURF.porcelain, 0xb8c0cc, { x: 0.68, y: 0.82, z: 0.2 });
    inside(s, { x: 0.1, z: 0.72 }, () => { s.box(SURF.ripstop, 0x2c3f66, 0, 0.44, 0, 0.44, 0.03, 0.38, { r: 0.012 }); for (const e of [-1, 1]) for (const f of [-1, 1]) bar(s, SURF.alu, 0x7b8492, [e * 0.2, 0, f * 0.17], [e * 0.2, 0.44, -f * 0.17], 0.011, 0.011, 5); });
  });
}
/** Stack of ammunition on pallets under a half drawn sheet: 2.2 x 1.2, 1.25 high. */
export function ammoStack(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry, () => {
    for (const e of [-0.55, 0.55]) { for (const f of [-0.45, 0, 0.45]) s.box(SURF.wood, 0x6d5a42, e, 0.06, f, 1.05, 0.09, 0.1); for (let i = 0; i < 5; i++) s.box(SURF.wood, shade(0x7a6549, 0.8 + (i % 3) * 0.15), e - 0.44 + i * 0.22, 0.12, 0, 0.16, 0.025, 1.1, { r: 0.005 }); }
    const list: [number, number, number, number][] = [[-0.62, 0, -0.27, 0], [-0.62, 0, 0.25, 0.03], [0.28, 0, -0.27, -0.02], [0.28, 0, 0.26, 0.04], [-0.6, 1, -0.25, 0.05], [-0.58, 1, 0.26, 0], [0.3, 1, -0.24, 0.02], [-0.6, 2, -0.05, 0.12]]; list.forEach(([px, l, q, a], i) => ammoBox(s, { x: px, y: 0.135 + l * 0.36, z: q, ry: a }, 0.86, 0.35, 0.48, { seed: i + 20, mark: i % 3 ? undefined : '注意' })); ammoBox(s, { x: 0.86, y: 0.135, z: 0, ry: Math.PI / 2 }, 0.95, 0.35, 0.28, { seed: 33 });
    for (let i = 0; i < 5; i++) { const px = 0.12 + i * 0.12; s.add(spun([[0.045, 0], [0.05, 0.01], [0.05, 0.34], [0.046, 0.36], [0.044, 0.42], [0.025, 0.55], [0.001, 0.62]], 12), i === 2 ? SURF.satin : SURF.metal, i === 2 ? 0xa03222 : 0x9b7f45, { x: px, y: 0.5, z: 0.3 }, 40); s.rod(SURF.satin, 0xc9a01c, px, 0.88, 0.3, 0.047, 0.02, { seg: 12 }); }
    const wv = wobble(12); s.add(sheet((u, v) => { const px = -1.13 + u * 0.98, over = v < 0.25 ? 1 - v / 0.25 : v > 0.72 ? (v - 0.72) / 0.28 : 0, top = (v > 0.25 && v < 0.72 ? 1.24 : 1.24 - over * 0.62) - (v < 0.3 || v > 0.6 ? 0.0 : 0) - (Math.abs(v - 0.45) > 0.2 ? 0.02 : 0); return [px + 0.02 * wv(v * 7, u * 3), top + 0.02 * wv(u * 7, v * 6), -0.56 + Math.min(1, Math.max(0, (v - 0.22) / 0.5)) * 1.1 + 0.025 * wv(u * 9, v * 4) + (over ? Math.sign(v - 0.5) * over * 0.05 : 0)]; }, 10, 14, 0.01), SURF.cloth, 0x55604a, {}, 70); blanket(s, [[-1.08, 1.245, -0.42], [-0.22, 1.245, -0.42], [-0.22, 1.245, 0.36], [-1.08, 1.245, 0.36]], 0.13, 101); blanket(s, [[-0.1, 0.87, -0.46], [0.7, 0.87, -0.46], [0.7, 0.87, -0.04], [-0.1, 0.87, -0.04]], 0.1, 102, { n: 8 }); bank(s, -0.4, -0.7, 0.9, 0.4, 0.28); bank(s, 1.05, 0.3, 0.4, 0.6, 0.2);
  });
}
/** Fire in an old drum. */
export function brazier(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry, () => {
    s.add(sheet((u, v) => { const a = u * 6.283; return [Math.cos(a) * 0.29, 0.12 + v * 0.72 + (v > 0.95 ? 0.02 * Math.sin(u * 40) : 0), Math.sin(a) * 0.29]; }, 24, 8, 0.012, (i, j) => (j === 1 || j === 4) && i % 4 < 2), RUIN, 0x5a4738, {}, 50); for (const y of [0.15, 0.48, 0.83]) s.add(new THREE.TorusGeometry(0.295, 0.012, 6, 24).rotateX(Math.PI / 2), RUIN, 0x4a3a2f, { y }); for (let i = 0; i < 3; i++) s.box(SURF.poured, 0x77797d, Math.cos(i * 2.1) * 0.2, 0.06, Math.sin(i * 2.1) * 0.2, 0.2, 0.12, 0.11, { ry: i });
    s.rod(SURF.glow, hdr('#ff5a14', 1.3), 0, 0.5, 0, 0.27, 0.5, { seg: 14 }); const r = seeded(8); for (let i = 0; i < 16; i++) s.add(new THREE.DodecahedronGeometry(0.05 + r() * 0.03, 0), i % 3 ? SURF.glow : SURF.bark, i % 3 ? hdr(['#ff4a10', '#ff7a20', '#ffb040'][i % 3], 1.4 + r()) : 0x17110e, { x: (r() - 0.5) * 0.4, y: 0.77 + r() * 0.05, z: (r() - 0.5) * 0.4, rx: r() * 6 }, 10); for (let i = 0; i < 6; i++) { const a = i * 1.1; bar(s, SURF.bark, 0x2a1f18, [Math.cos(a) * 0.12, 0.72, Math.sin(a) * 0.12], [Math.cos(a + 2.6) * 0.3, 1.02 + r() * 0.12, Math.sin(a + 2.6) * 0.3], 0.022, 0.018, 6); }
  });
}
/** Old field gun, still pointing at the pass. 1.9 wide and 5.4 long with its trails apart; the shield is chest high. */
export function fieldGun(s: Sculpt, x: number, z: number, ry: number) {
  const C = OLIVE; stand(s, x, z, ry, () => {
    for (const e of [-1, 1] as const) { lorryWheel(s, e * 0.8, 0.46, 0, e, false); bar(s, P, C, [e * 0.22, 0.52, 0.2], [e * 0.95, 0.12, 2.75], 0.085, 0.06, 9); s.add(profile([[-0.16, -0.12], [0.16, -0.16], [0.2, 0.18], [-0.1, 0.22]], 0.34, { bevel: 0.01 }), WORN, 0x5e594e, { x: e * 0.98, y: 0.1, z: 2.85, ry: e * 0.28 }); rope(s, P, C, [[e * 0.7, 0.32, 1.9], [e * 0.72, 0.5, 1.95], [e * 0.78, 0.48, 2.2], [e * 0.8, 0.26, 2.25]], 0.014, 0.1, 5); }
    bar(s, P, shade(C, 0.8), [-0.78, 0.46, 0], [0.78, 0.46, 0], 0.07, 0.07, 9); s.add(block([[-0.3, 0.4, -0.25], [0.3, 0.4, -0.25], [-0.3, 0.4, 0.35], [0.3, 0.4, 0.35], [-0.22, 0.95, -0.12], [0.22, 0.95, -0.12], [-0.22, 0.95, 0.2], [0.22, 0.95, 0.2]], 0.03), P, C);
    // Shield in four leaves with a splinter hole, a slot for the barrel
    for (const e of [-1, 1]) { s.add(panel([[e * 0.16, 0.5, -0.34], [e * 0.62, 0.5, -0.34], [e * 0.62, 1.5, -0.2], [e * 0.16, 1.42, -0.21]], 0.02), P, C); s.add(panel([[e * 0.62, 0.62, -0.335], [e * 0.98, 0.75, -0.18], [e * 0.94, 1.36, -0.08], [e * 0.62, 1.5, -0.2]], 0.02), P, C); s.add(panel([[e * 0.2, 0.48, -0.35], [e * 0.62, 0.48, -0.35], [e * 0.58, 0.2, -0.25], [e * 0.24, 0.2, -0.25]], 0.018), P, shade(C, 0.9)); bolts(s, Array.from({ length: 5 }, (_, i): V3 => [e * 0.58, 0.6 + i * 0.2, -0.352 + i * 0.028]), 'z', 0.014); bar(s, P, shade(C, 0.8), [e * 0.5, 1.3, -0.22], [e * 0.24, 0.8, 0.2], 0.018, 0.018, 6); }
    s.add(panel([[-0.62, 1.5, -0.2], [0.62, 1.5, -0.2], [0.5, 1.62, -0.12], [-0.5, 1.62, -0.12]], 0.018), P, C); s.add(panel([[-0.16, 1.2, -0.24], [0.16, 1.2, -0.24], [0.16, 1.5, -0.2], [-0.16, 1.5, -0.2]], 0.02), P, C); s.rod(SURF.rubber, SOOT, 0.42, 1.12, -0.268, 0.03, 0.03, { axis: 'z', seg: 9 });
    inside(s, { y: 1.02, z: 0.1, rx: 0.12 }, () => { s.add(spun([[0.1, -0.7], [0.115, -0.68], [0.115, 0.5], [0.085, 0.6], [0.07, 2.2], [0.075, 2.22], [0.1, 2.26], [0.1, 2.5], [0.05, 2.52], [0.045, 2.2]], 18), P, C, turnTo(0, 0, 0, '-z'), 30); s.box(P, shade(C, 0.8), 0, 0, 0.72, 0.26, 0.28, 0.3, { r: 0.03 }); s.box(SURF.metal, 0x6a6258, 0, 0.02, 0.885, 0.14, 0.2, 0.05, { r: 0.01 }); for (const y of [-0.17, 0.18]) { s.rod(P, shade(C, 0.92), 0, y, -0.45, 0.065, 1.5, { axis: 'z', seg: 14 }); s.rod(P, shade(C, 0.75), 0, y, -1.2, 0.074, 0.08, { axis: 'z', seg: 14 }); } for (const e of [-1, 1]) s.box(SURF.rubber, SOOT, e * 0.095, 0, -2.38, 0.02, 0.11, 0.09); snowLine(s, [0, 0.18, 0.1], [0, 0.18, -1.15], 0.065, 0.05, 12); snowLine(s, [0, 0.0, -1.3], [0, 0.0, -2.4], 0.075, 0.05, 13); });
    s.add(new THREE.TorusGeometry(0.13, 0.013, 6, 20).rotateY(Math.PI / 2), WORN, 0x5e594e, { x: -0.34, y: 0.86, z: 0.3 }); bar(s, WORN, 0x5e594e, [-0.34, 0.86, 0.3], [-0.2, 0.86, 0.25], 0.016); blanket(s, [[-0.5, 1.62, -0.2], [0.5, 1.62, -0.2], [0.5, 1.62, -0.06], [-0.5, 1.62, -0.06]], 0.06, 111, { n: 7 }); ammoBox(s, { x: 0.2, y: 0, z: 1.5, ry: 0.5 }, 0.9, 0.34, 0.4, { seed: 44, open: true }); for (let i = 0; i < 4; i++) s.rod(SURF.metal, 0x9b7f45, -0.45 + i * 0.17, 0.05, 1.2 + (i % 2) * 0.3, 0.05, 0.42, { axis: i % 2 ? 'x' : 'z', seg: 12 }); bank(s, -0.8, -0.2, 0.6, 0.7, 0.32); bank(s, 0.8, 0.3, 0.6, 0.7, 0.28); bank(s, 0, 2.2, 0.8, 0.8, 0.2);
  });
}
/** Satchel charge on a wall or gate: hangs at `y`, its back at z 0, facing -z. The red lamp is part of it. */
export function charge(s: Sculpt, x: number, y: number, z: number, ry: number) {
  inside(s, { x, y, z, ry }, () => {
    s.box(SURF.cloth, 0x55573d, 0, 0, -0.09, 0.38, 0.3, 0.16, { r: 0.04 }); for (let i = 0; i < 3; i++) { s.box(SURF.leather, 0x8f7d54, -0.115 + i * 0.115, 0.13, -0.09, 0.1, 0.11, 0.12, { r: 0.012 }); s.box(SURF.satin, 0xa32a1c, -0.115 + i * 0.115, 0.11, -0.152, 0.09, 0.02, 0.004); } for (const e of [-1, 1]) { s.box(SURF.webbing, 0x2c2e22, e * 0.12, 0.0, -0.174, 0.035, 0.31, 0.01, { r: 0.003 }); s.box(SURF.metal, 0x8a8478, e * 0.12, -0.05, -0.182, 0.05, 0.036, 0.01, { r: 0.003 }); }
    rope(s, SURF.webbing, 0x2c2e22, [[-0.18, 0.1, -0.08], [-0.13, 0.33, -0.02], [0, 0.43, 0.0], [0.13, 0.33, -0.02], [0.18, 0.1, -0.08]], 0.013, 0.05, 6); s.rod(SURF.metal, 0x6a6f78, 0, 0.43, -0.015, 0.045, 0.03, { axis: 'z', seg: 14 });
    s.box(SURF.polymer, 0x1b1e23, 0.0, -0.02, -0.2, 0.16, 0.1, 0.05, { r: 0.012 }); s.box(SURF.glow, hdr('#ff7a2a', 1.3), -0.025, -0.005, -0.2265, 0.07, 0.026, 0.003); s.ball(SURF.glow, hdr('#ff0c08', 2.6), 0.055, 0.0, -0.228, 0.013, 0.013, 0.01, 8); for (const [c, q] of [[0xb8261c, 0.03], [0x2b5fb8, 0.0], [0xc9a01c, -0.03]]) rope(s, SURF.rubber, c, [[q, 0.03, -0.2], [q * 2, 0.09, -0.21], [q * 3 + 0.02, 0.17, -0.14]], 0.005, 0.03, 4);
  }); s.bake();
}

// ---- Lamps ---------------------------------------------------------------------------------------------------------------
export interface PartLamp { at: V3; color: string; power: number; range: number; /** Where it points, for a beam. */ to?: V3 }
/** The light each part gives, before it is placed: hand them to the pool of lamps with `spot`. The bulbs themselves are drawn. */
export const LAMPS: Record<string, PartLamp[]> = {
  scoutCar: [{ at: [0.62, 0.78, -2.1], color: '#ffe2b0', power: 4.5, range: 13, to: HEADLAMP.to }], tent: [{ at: [0, 2.42, 0.4], color: '#cfe4ff', power: 8, range: 9 }], watchtower: [{ at: [0, 5.9, -1.42], color: '#dcebff', power: 30, range: 26, to: [0, -0.55, -1] }],
  lampMast: [{ at: [0, 4.1, -0.7], color: '#e4efff', power: 24, range: 20, to: [0, -0.75, -1] }], boom: [{ at: [-2.6, 2.2, 0], color: '#bcd8ff', power: 5, range: 7 }], fieldDesk: [{ at: [0.4, 1.08, -0.1], color: '#ffdca8', power: 1.2, range: 5 }], brazier: [{ at: [0, 1.05, 0], color: '#ff7a2a', power: 6, range: 9 }],
};

// ---- Boxes ---------------------------------------------------------------------------------------------------------
export const SOLIDS: Record<string, Solid[]> = {
  tank: [[0, 0, 0, 3.42, 1.58, 6.6], [0.05, 1.58, 0, 2.6, 0.74, 2.7], [1.4, 1.58, 0.35, 0.44, 0.27, 2.05], [0.75, 1.58, 1.55, 1.6, 0.5, 0.9], [-0.95, 1.55, -1.65, 0.75, 0.6, 0.8], [-1.45, 1.5, -2.6, 0.7, 0.6, 1.2], [-2.0, 1.4, -3.7, 0.7, 0.6, 1.2], [-2.35, 1.36, -4.6, 0.6, 0.55, 0.8]],
};
Object.assign(SOLIDS, {
  carrier: [[0, 0, 0.0, 2.7, 1.05, 6.5], [0, 1.05, 0.5, 2.36, 0.92, 5.3], [0, 1.05, -2.45, 2.2, 0.38, 0.9], [0.05, 1.97, -0.75, 1.1, 0.4, 1.1], [0, 0, 3.6, 1.45, 0.34, 0.75]],
  truckStands: [[0, 0, -2.6, 2.3, 1.22, 1.75], [0, 1.22, -2.6, 1.2, 0.46, 1.3], [0, 0, -1.3, 2.26, 2.46, 1.3], [0, 0, 1.35, 2.3, 1.66, 3.78], [0, 1.66, 0.6, 2.26, 1.2, 2.3], [-1.1, 1.66, 2.45, 0.08, 0.9, 1.4], [1.1, 1.66, 2.45, 0.08, 0.9, 1.4]],
  truckTipped: [[0.15, 0, -2.6, 1.75, 1.75, 1.75], [-0.1, 0, -1.3, 2.2, 2.3, 1.3], [0.5, 0, 1.35, 1.6, 2.28, 3.8], [-0.85, 0, 1.0, 1.1, 1.2, 3.0], [-2.0, 0, 1.15, 0.85, 0.66, 0.7], [-2.35, 0, 0.4, 0.5, 0.35, 0.85], [-0.8, 0, 3.75, 0.9, 0.66, 0.6]],
  scoutCar: [[0, 0, 0.05, 1.7, 0.98, 3.3], [0, 0.98, -0.65, 1.34, 0.5, 0.2], [0, 0.98, 0.52, 1.3, 0.56, 0.32], [0.12, 0.3, 1.82, 0.74, 0.78, 0.2], [-0.12, 0, -2.02, 0.62, 2.5, 0.62]],
  // 3 metres long; `solidsOf` stretches them to another length
  sandbags: [[0, 0, 0, 3, 1.02, 0.54]], wire: [[0, 0, 0, 3, 0.95, 0.62]], hedgehog: [[0, 0, 0, 0.95, 1.1, 0.95]],
  tent: [[-2.15, 0, 0, 0.16, 2.0, 6], [2.15, 0, 0, 0.16, 2.0, 6], [0, 0, 3, 4.4, 2.5, 0.16], [-1.5, 0, -3, 1.36, 2.2, 0.16], [1.5, 0, -3, 1.36, 2.2, 0.16], [-1.62, 0, 1.2, 0.74, 0.55, 1.95], [1.7, 0, 2.2, 0.6, 1.1, 1.1], [1.65, 0, -0.75, 0.62, 0.76, 1.3]],
  watchtower: [...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]): Solid => [a * 1.17, 0, b * 1.17, 0.26, 4.3, 0.26]), [0, 4.25, 0, 2.5, 0.22, 2.5], [0, 4.47, -1.2, 2.4, 1.05, 0.12], [-1.2, 4.47, 0, 0.12, 1.05, 2.4], [1.2, 4.47, 0, 0.12, 1.05, 2.4], [-0.8, 4.47, 1.2, 0.8, 1.05, 0.12], [0.8, 4.47, 1.2, 0.8, 1.05, 0.12], [0, 6.62, 0, 2.9, 0.4, 2.9], [0, 0, 1.45, 0.56, 4.2, 0.14]],
  boom: [[-2.6, 0, 0, 1.52, 2.55, 1.52], [-1.45, 0, 0, 0.5, 1.2, 0.38], [0.75, 0.7, 0, 3.95, 0.48, 0.12], [2.66, 0, 0, 0.12, 1.12, 0.14]],
  lampMast: [[0, 0, 0, 0.2, 4.6, 0.2], [0.2, 0, 0.95, 1.0, 0.86, 0.62], [0, 0, 0, 0.7, 0.8, 0.7]], fieldDesk: [[0, 0, 0, 1.5, 0.8, 0.75]], ammoStack: [[0, 0, 0, 2.0, 0.86, 1.12], [-0.62, 0.86, 0, 0.98, 0.42, 1.12]], brazier: [[0, 0, 0, 0.6, 0.86, 0.6]],
  fieldGun: [[0, 0, -0.1, 1.94, 1.52, 0.5], [0, 0.75, -1.4, 0.32, 0.62, 2.1], [0, 0, 0.6, 0.6, 1.2, 0.9], [-0.6, 0, 1.7, 0.42, 0.46, 1.6], [0.6, 0, 1.7, 0.42, 0.46, 1.6]],
} satisfies Record<string, Solid[]>);
/** Parts whose boxes stop people and not bullets: add them with `{ bulletproof: false }`. */
export const OPEN = new Set(['wire']);
/** What is solid of a part that stands at `x`, `z`. `len` for sandbags and wire. */
export const solidsOf = (name: string, x: number, z: number, ry: number, len = 3): Solid[] => solidsAt(name === 'sandbags' || name === 'wire' ? SOLIDS[name].map(([a, b, c, , h, d]): Solid => [a, b, c, len, h, d]) : SOLIDS[name], x, z, ry);
