import * as THREE from 'three';
import { DETAIL, reachNow } from './detail';
import { clamp, lerp, seeded, smooth } from './random';
import { relief, shattered, tiled } from './relief';
import { canvas } from './textures';

/**
 * Snow-laden conifers. A tree is a trunk with whorls of drooping boughs; each bough is a bent card painted with
 * needles and snow, with a fringe hanging under it. Far away the same tree is one flat picture that turns to the
 * viewer and still takes the light, so a whole forest costs one draw call and two triangles a tree.
 *
 * On an ordinary map: `scene.add(plantForest(renderer, spots, { near: (x, z) => ... }))`.
 */
export type P = [number, number, number];

// ---- The painted sheet: bough from above, bough from below, bough from the side, bark, snow ---------------------
const SHEET = 1024;
export const TOP = { x: 0, y: 0, w: 512, h: 512 }, SIDE = { x: 0, y: 520, w: 768, h: 312 }, BARK = { x: 784, y: 520, w: 232, h: 496 }, WHITE = { x: 16, y: 856, w: 120, h: 120 };
const NEEDLES = ['#0b1f1d', '#12302b', '#1b4139', '#28554a', '#3a6b5c'], GREEN = ['#0c1a0e', '#152a14', '#22401c', '#355a27', '#527c38'];
/** A wood under snow, or a green one in the warm half of the year: then moss takes the place of the snow. */
export type Season = 'snow' | 'green';

const sheets: Partial<Record<Season, THREE.DataTexture>> = {};
/** Painted once and kept; the graphics card gets a fresh copy whenever a map asks for it. */
export function boughSheet(season: Season = 'snow'): THREE.DataTexture {
  const green = season === 'green', ink = green ? GREEN : NEEDLES; if (sheets[season]) return sheets[season];
  const [, g] = canvas(SHEET, SHEET);
  g.lineCap = 'round';
  type Twig = { x: number; y: number; a: number; len: number };
  /** Needles along a list of twigs, all strokes of one shade in one path. */
  const needles = (list: Twig[], seed: number, dim: number) => {
    const r = seeded(seed), paths = ink.map(() => new Path2D()), wood = new Path2D();
    for (const t of list) {
      const dx = Math.cos(t.a), dy = Math.sin(t.a); wood.moveTo(t.x, t.y); wood.lineTo(t.x + dx * t.len, t.y + dy * t.len);
      for (let d = 0; d < t.len + 5; d += 1.9) for (const s of [-1, 1]) {
        const a = t.a + s * (0.42 + r() * 0.55), l = (7 + r() * 8) * (1 - 0.35 * (d / t.len)), x = t.x + dx * Math.min(d, t.len), y = t.y + dy * Math.min(d, t.len), p = paths[Math.floor(r() * r() * 5.2) % 5];
        p.moveTo(x, y); p.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      }
    }
    g.lineWidth = 2.6; g.strokeStyle = '#2a1f1a'; g.stroke(wood);
    g.lineWidth = 1.7; paths.forEach((p, i) => { g.strokeStyle = ink[Math.max(0, i - dim)]; g.stroke(p); });
  };
  /** Lumps of snow: a blue underside first, then the lit top a little higher. */
  const lumps = (list: [number, number, number][], up: P) => {
    if (green) return;
    for (const [k, color, dx, dy] of [[1, '#6f8bb8', 0, 0], [0.9, '#a9bfe0', up[0] * 1.4, up[1] * 1.4], [0.74, '#dbe7f7', up[0] * 2.6, up[1] * 2.6], [0.44, '#f7fbff', up[0] * 3.8, up[1] * 3.8]] as const) {
      g.fillStyle = color; g.beginPath(); for (const [x, y, q] of list) { g.moveTo(x + dx + q * k, y + dy); g.arc(x + dx, y + dy, q * k, 0, 6.3); } g.fill();
    }
  };
  // The bough lies with its foot at the bottom and its tip at the top
  const twigs = (() => {
    const r = seeded(31), list: Twig[] = [{ x: 256, y: 506, a: -Math.PI / 2, len: 480 }];
    for (let i = 0; i < 34; i++) {
      const t = (i + 0.5) / 34, env = Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) ** 0.8, y = 496 - t * 476;
      for (const s of [-1, 1]) {
        if (r() < 0.07) continue;
        const a = -Math.PI / 2 + s * (1.08 - t * 0.42 + (r() - 0.5) * 0.22), len = env * (150 + r() * 95) + 14, tw = { x: 256, y: y + r() * 8, a, len }; list.push(tw);
        for (let d = 26 + r() * 14; d < len - 16; d += 24 + r() * 12) for (const q of [-1, 1]) if (r() < 0.75) list.push({ x: tw.x + Math.cos(a) * d, y: tw.y + Math.sin(a) * d, a: a + q * (0.62 + r() * 0.3), len: (18 + r() * 24) * (1 - 0.4 * (d / len)) });
      }
    }
    return list;
  })();
  g.save(); g.beginPath(); g.rect(TOP.x, TOP.y, TOP.w, TOP.h); g.clip(); needles(twigs, 5, 0);
  { const r = seeded(77), list: [number, number, number][] = [];
    twigs.forEach((t, i) => { const long = t.len > 60; if (!long && r() < 0.4) return; const bare = r() < 0.12 ? 0.35 : 0; for (let d = long ? 4 : 6; d < t.len * (0.8 - bare + r() * 0.12); d += 6 + r() * 5) if (r() < 0.93) list.push([t.x + Math.cos(t.a) * d + (r() - 0.5) * 7, t.y + Math.sin(t.a) * d + (r() - 0.5) * 7, (i ? 8 + r() * 8 : 12 + r() * 6) * (1 - 0.45 * (d / t.len)) * (long ? 1 : 0.7)]); });
    lumps(list, [-0.6, -0.9, 0]); }
  g.restore();
  g.save(); g.translate(512, 0); g.beginPath(); g.rect(0, 0, 512, 512); g.clip(); needles(twigs, 5, 1); g.restore();
  // From the side: a lumpy ridge of snow with twigs hanging under it. Trunk on the left, tip on the right.
  g.save(); g.translate(SIDE.x, SIDE.y); g.beginPath(); g.rect(0, 0, SIDE.w, SIDE.h); g.clip();
  { const r = seeded(12), list: Twig[] = [{ x: 4, y: 62, a: 0.03, len: 730 }], snow: [number, number, number][] = [];
    for (let x = 10; x < 748; x += 11 + r() * 7) {
      const t = x / 760, len = (86 + r() * 150) * (1 - t * 0.68) * (r() < 0.2 ? 0.5 : 1), a = Math.PI / 2 - 0.5 + r() * 0.7, y = 62 + t * 20; list.push({ x, y, a, len });
      for (let d = 24; d < len - 14; d += 22 + r() * 12) for (const q of [-1, 1]) if (r() < 0.7) list.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, a: a + q * (0.5 + r() * 0.35), len: 14 + r() * 26 });
      if (r() < 0.5) for (let d = 14; d < len * 0.55; d += 9) snow.push([x + Math.cos(a) * d + (r() - 0.5) * 9, y + Math.sin(a) * d, 6 + r() * 6]);
    }
    for (let x = 6; x < 752; x += 6) { const t = x / 760, k = 0.65 + 0.35 * Math.sin(x * 0.045) * Math.sin(x * 0.021 + 1); snow.push([x, 54 + t * 20 + r() * 8, (15 + r() * 11) * k * (1 - t * 0.45)]); }
    needles(list, 8, 0); lumps(snow, [-0.3, -1.1, 0]); }
  g.restore();
  // Bark: long cracked plates, with snow blown into one side
  // Only its colour, and what a tree far away shows: the plates and cracks are a relief of their own, see `barkRelief`
  { const r = seeded(4); g.fillStyle = '#544840'; g.fillRect(BARK.x - 8, BARK.y - 6, BARK.w + 16, BARK.h + 12);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '30,24,21' : '122,104,90'},${0.06 + r() * 0.16})`; g.fillRect(BARK.x - 8 + r() * (BARK.w + 12), BARK.y - 6 + r() * BARK.h, 1 + r() * 4, 10 + r() * 46); } }
  g.fillStyle = green ? '#33451f' : '#e6eefa'; g.fillRect(WHITE.x - 14, WHITE.y - 14, WHITE.w + 28, WHITE.h + 28);
  // Empty pixels get the colour of needles, or every edge would carry a dark or pale line
  const d = g.getImageData(0, 0, SHEET, SHEET).data, out = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3], k = a / 255; out[i] = lerp(green ? 30 : 26, d[i], k); out[i + 1] = lerp(green ? 54 : 50, d[i + 1], k); out[i + 2] = lerp(green ? 25 : 48, d[i + 2], k); out[i + 3] = a; }
  const sheet = (sheets[season] = new THREE.DataTexture(out, SHEET, SHEET)); sheet.colorSpace = THREE.SRGBColorSpace; sheet.generateMipmaps = true; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.magFilter = THREE.LinearFilter; sheet.anisotropy = 4; sheet.needsUpdate = true;
  return sheet;
}

// ---- Shapes -----------------------------------------------------------------------------------------------------
export class Shape {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = []; low: number[] = [];
  vert(p: P, n: P, x: number, y: number, shade: number) { const l = Math.hypot(...n) || 1; this.pos.push(...p); this.nor.push(n[0] / l, n[1] / l, n[2] / l); this.uv.push(x / SHEET, y / SHEET); this.col.push(shade, shade, shade); return this.pos.length / 3 - 1; }
  /** Joins `rows` rows of `n` points each, counted from `from`. */
  weave(from: number, rows: number, n: number, low = 1, round = false, skip = 1) { // `low` and `skip`: the far version takes every so many rows and columns, `low` 0 leaves the piece out. `round`: a tube, which has to face outwards
    const put = (to: number[], a: number, b: number, c: number, d: number) => { if (round) to.push(a, c, b, b, c, d); else to.push(a, b, c, b, d, c); };
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < n - 1; j++) { const a = from + i * n + j; put(this.idx, a, a + 1, a + n, a + n + 1); }
    if (low) for (let i = 0; i + low < rows; i += low) for (let j = 0; j + skip < n; j += skip) { const a = from + i * n + j; put(this.low, a, a + skip, a + n * low, a + n * low + skip); }
  }
  /** With `both`, the triangles of the far version follow those of the near one: `parts` says how many of each. */
  done(both = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['color', this.col, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
    g.setIndex(both ? [...this.idx, ...this.low] : this.idx); if (both) g.userData.parts = [this.idx.length, this.low.length]; g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}

/** Round tapering stem through a list of points: trunk, bare limb, stump. */
function stem(s: Shape, pts: P[], radius: (t: number) => number, seg: number, shade = 1, low = 1) {
  const from = s.pos.length / 3;
  pts.forEach((p, i) => { const t = i / (pts.length - 1), q = radius(t); for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, c = Math.cos(a), k = Math.sin(a); s.vert([p[0] + c * q, p[1], p[2] + k * q], [c, 0.05, k], BARK.x + (j / seg) * BARK.w, BARK.y + BARK.h * clamp(1 - t, 0.01, 0.99), shade * lerp(0.75, 1, t)); } });
  s.weave(from, pts.length, seg + 1, low, true);
}

/**
 * The trunk of a tree somebody walks past: round, thick where it stands, spreading into roots that go under the snow,
 * with the stubs of dead branches below the crown.
 */
function bole(s: Shape, axis: (y: number) => P, h: number, crown: number, r: () => number) {
  const seg = DETAIL.lite ? 10 : 20, ys = DETAIL.lite ? [-0.35, 0.06, 0.3, 1, h * 0.3, h * 0.62, h * 0.97] : [-0.35, 0, 0.07, 0.16, 0.3, 0.55, 1.1, 2.4, h * 0.3, h * 0.46, h * 0.62, h * 0.8, h * 0.97], from = s.pos.length / 3, turn = r() * 6.28, roots = 4 + Math.floor(r() * 3);
  const girth = (y: number) => h * 0.0172 * Math.max(0.05, 1 - y / h) ** 0.85, flare = (y: number, a: number) => h * 0.0082 * Math.exp(-Math.max(-0.05, y) / 0.26) * (0.45 + 0.9 * (0.5 + 0.5 * Math.cos(a * roots + turn + 0.7 * Math.sin(a * 2 + turn))) ** 1.25);
  ys.forEach((y) => { const p = axis(Math.max(0, y)); for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * Math.PI * 2, c = Math.cos(a), k = Math.sin(a), q = girth(Math.max(0, y)) + flare(y, a), e = 0.05, out = (flare(y, a) - flare(y + e, a)) / e, side = (flare(y, a + 0.05) - flare(y, a - 0.05)) / 0.1 / q; // How it leans out towards the ground, and round each root
    s.vert([p[0] + c * q, y, p[2] + k * q], [c + k * side, 0.04 + Math.min(1.6, out), k - c * side], BARK.x + (j / seg) * BARK.w, BARK.y + BARK.h * clamp(1 - y / h, 0.01, 0.99), lerp(0.42, 1, smooth(-0.05, 0.75, y)) * (1 - 0.35 * smooth(0.5, 0, y) * smooth(0.5, 0, flare(y, a) / (h * 0.011))));
  } });
  s.weave(from, ys.length, seg + 1, DETAIL.lite ? 2 : 3, true, 2);
  if (!DETAIL.lite) for (let i = 0; i < 9; i++) { const y = lerp(1.9, crown - 0.2, r()), a = r() * 6.28, l = 0.16 + r() * r() * 0.75, p = axis(y), q = girth(y) * 0.8, up = -0.15 + r() * 0.5; stem(s, [0, 0.5, 1].map((t): P => [p[0] + Math.cos(a + t * 0.12) * (q + l * t), y + l * t * up - t * t * 0.05, p[2] + Math.sin(a + t * 0.12) * (q + l * t)]), (t) => 0.026 * (1 - t * 0.72), 5, 0.75, 0); }
}

/** A limb that may run any way at all, unlike `stem`, whose rings always lie level. */
export function rod(s: Shape, pts: P[], radius: (t: number) => number, seg: number, shade: (t: number) => number) {
  const from = s.pos.length / 3, along = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), n = pts.length - 1; let run = 0;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], t = i / n, q = radius(t); along.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    if (i) side.addScaledVector(along, -side.dot(along)).normalize(); else side.set(0, 1, 0).cross(along).lengthSq() > 0.02 ? side.normalize() : side.set(1, 0, 0); up.crossVectors(along, side);
    if (i) run += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]);
    for (let j = 0; j <= seg; j++) { const w = (j / seg) * Math.PI * 2, c = Math.cos(w), k = Math.sin(w), x = side.x * c - up.x * k, y = side.y * c - up.y * k, z = side.z * c - up.z * k; s.vert([p[0] + x * q, p[1] + y * q, p[2] + z * q], [x, y, z], BARK.x + (j / seg) * BARK.w, BARK.y + BARK.h * clamp(1 - run / 14, 0.01, 0.99), shade(t)); }
  });
  s.weave(from, pts.length, seg + 1, 0, true);
}

/**
 * A fallen pine, 6 m long and 0.34 m thick, standing on its butt: the map lays it down. The root plate came up with it,
 * a disc of frozen earth with the roots torn out of the ground all round.
 */
/** A trunk that lies on its side. `stubs`: how much is left of its broken branches; 1 is all of it. */
export function logShape(stubs = 1): THREE.BufferGeometry {
  const r = seeded(612), s = new Shape(), L = 6, R = 0.34, seg = DETAIL.lite ? 12 : 26, rows = DETAIL.lite ? 7 : 18, at = (t: number): P => [Math.sin(t * 5) * 0.03, t * L, Math.cos(t * 4) * 0.02];
  rod(s, Array.from({ length: rows + 1 }, (_, i) => at(i / rows)), (t) => R * (1.0 - t * 0.27 + 0.32 * Math.exp(-t * 26)) * (1 + 0.02 * Math.sin(t * 31)), seg, () => 1);
  { const a = s.pos.length / 3, end = at(1); for (let i = 0; i < 4; i++) for (let j = 0; j <= seg; j++) { const w = (j / seg) * 6.2832, q = R * 0.73 * [1, 0.92, 0.5, 0][i] * (1 + (i === 1 ? 0.05 * Math.sin(w * 7) : 0)); s.vert([end[0] + Math.cos(w) * q, L + [0, 0.05, 0.09, 0.02][i] * (0.6 + 0.8 * Math.abs(Math.sin(w * 3.5))), end[2] + Math.sin(w) * q], [Math.cos(w) * 0.3, 1, Math.sin(w) * 0.3], BARK.x + (j / seg) * BARK.w, BARK.y + BARK.h * (0.2 + i * 0.05), 1.5); } s.weave(a, 4, seg + 1, 0, true); } // Broken off, not sawn
  { const a = s.pos.length / 3, n = DETAIL.lite ? 14 : 40, m = 6; for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) { const w = (j / n) * 6.2832, q = [0.3, 0.62, 0.8, 0.74, 0.5, 0.24, 0][i] * (1 + 0.13 * Math.sin(w * 3 + 1) + 0.045 * Math.sin(w * 7 + i * 0.6)), y = [0.34, 0.2, 0, -0.16, -0.26, -0.31, -0.33][i] + 0.05 * Math.sin(w * 4 + i) + 0.03 * Math.sin(w * 9 + i * 1.5); s.vert([Math.cos(w) * q, y, Math.sin(w) * q], [Math.cos(w) * [0.4, 0.7, 1, 0.8, 0.4, 0.2, 0][i], [1, 0.8, 0, -0.6, -1, -1, -1][i], Math.sin(w) * [0.4, 0.7, 1, 0.8, 0.4, 0.2, 0][i]], BARK.x + (j / n) * BARK.w, BARK.y + BARK.h * (0.3 + i * 0.022), 0.6); } const f = s.pos.length / 3; for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const c = a + i * (n + 1) + j, d = c + n + 1; s.idx.push(c, c + 1, d, d, c + 1, d + 1); } void f; }
  for (let i = 0; i < (DETAIL.lite ? 8 : 15); i++) {
    const w = i * 2.4 + r() * 0.5, len = 0.55 + r() * 0.75, thick = 0.085 - r() * 0.045, pts: P[] = []; let a = w, x = Math.cos(w) * 0.4, y = 0.1 - r() * 0.3, z = Math.sin(w) * 0.4, dip = (r() - 0.6) * 0.5;
    for (let k = 0; k <= 6; k++) { pts.push([x, y, z]); a += (r() - 0.5) * 0.7; dip += (r() - 0.5) * 0.5; x += Math.cos(a) * len / 6; z += Math.sin(a) * len / 6; y += dip * len / 6; }
    rod(s, pts, (t) => thick * (1 - t) ** 0.8 + 0.006, DETAIL.lite ? 5 : 8, (t) => lerp(0.5, 0.85, t));
    if (!DETAIL.lite) for (const k of [2, 4]) { const q = pts[k], b = a + (r() - 0.5) * 2.4, l = 0.16 + r() * 0.3; rod(s, [0, 1, 2, 3].map((e): P => [q[0] + Math.cos(b + e * 0.2) * l * e / 3, q[1] + (r() - 0.6) * 0.08 * e, q[2] + Math.sin(b + e * 0.2) * l * e / 3]), (t) => 0.02 * (1 - t) + 0.004, 5, () => 0.6); }
  }
  for (let i = 0; i < (DETAIL.lite ? 6 : 13); i++) { const t = 0.22 + (i / 13) * 0.72, w = r() * 6.28, l = (0.14 + r() * r() * 0.95) * stubs, c = at(t), q = R * 0.75, lean = 0.2 + r() * 0.5; rod(s, [0, 1, 2, 3].map((k): P => { const e = q + (l * k) / 3, b = w + k * 0.1; return [c[0] + Math.cos(b) * e, c[1] + lean * (l * k) / 3 + 0.02 * k * k, c[2] + Math.sin(b) * e]; }), (e) => 0.034 * (1 - e * 0.75), 6, () => 0.8); }
  return s.done();
}

interface Bough { y: number; a: number; len: number; wide: number; from: number; to: number; root: P; shade: number; fine: number }
/** One bough: a card bent down by its load and folded along its spine, and the fringe under it. */
function bough(s: Shape, b: Bough) {
  const n = b.fine > 1 ? 6 : 4, dx = Math.cos(b.a), dz = Math.sin(b.a), sx = -dz, sz = dx, line: { p: P; pitch: number }[] = [];
  let out = 0.03, h = 0; for (let i = 0; i <= n; i++) { const t = i / n, pitch = lerp(b.from, b.to, t ** 1.15); line.push({ p: [b.root[0] + dx * out, b.root[1] + h, b.root[2] + dz * out], pitch }); out += (Math.cos(pitch) * b.len) / n; h += (Math.sin(pitch) * b.len) / n; }
  const cols = b.fine > 1 ? [-1, -0.5, 0, 0.5, 1] : [-1, 0, 1], a0 = s.pos.length / 3;
  line.forEach(({ p, pitch }, i) => { const t = i / n, up: P = [-Math.sin(pitch) * dx * 0.8, Math.cos(pitch) + 0.2, -Math.sin(pitch) * dz * 0.8]; for (const u of cols) {
    const w = (u * b.wide) / 2, sag = Math.abs(u) ** 1.4 * b.wide * 0.2, shade = b.shade * lerp(0.34, 1, smooth(0, 0.65, t)); // Dark towards the trunk
    s.vert([p[0] + sx * w, p[1] - sag, p[2] + sz * w], [up[0] + sx * u * 0.55 + dx * 0.35, up[1] * 0.9 + 0.15, up[2] + sz * u * 0.55 + dz * 0.35], TOP.x + TOP.w * (0.5 + u * 0.49), lerp(505, 8, t), shade);
  } });
  s.weave(a0, n + 1, cols.length, n / 2, false, b.fine > 1 ? 2 : 1);
  const a1 = s.pos.length / 3, deep = b.len * 0.36;
  line.forEach(({ p }, i) => { const t = i / n; for (const v of [0, 1]) s.vert([p[0], p[1] + deep * 0.17 - v * deep * (1 - 0.3 * t), p[2]], [dx * 0.8 + sx * 0.2, 0.55 - v * 0.5, dz * 0.8 + sz * 0.2], SIDE.x + SIDE.w * (0.004 + t * 0.985), SIDE.y + SIDE.h * (0.012 + v * 0.97), b.shade * lerp(0.45, 0.95, t)); });
  s.weave(a1, n + 1, 2, 0);
}

interface Recipe { /** Somebody walks past it: a trunk with roots. */ close?: boolean; h: number; spread: number; first: number; gap: number; dense: number; lean: number; load: number; missing: number }
/** A living conifer. Everything is a little irregular: lengths, gaps, height of each bough, lean of the trunk. */
function conifer(seed: number, o: Recipe, fine: number, both = false): THREE.BufferGeometry {
  const r = seeded(seed * 97 + 5), s = new Shape(), bend = r() * 6.28, axis = (y: number): P => { const k = o.lean * (Math.max(0, y) / o.h) ** 1.6 * o.h; return [Math.cos(bend) * k, y, Math.sin(bend) * k]; };
  if (o.close) bole(s, axis, o.h, o.first, r); else stem(s, [-0.6, 0, 0.35, o.h * 0.3, o.h * 0.65, o.h * 0.97].map((y) => { const p = axis(Math.max(0, y)); return [p[0], y, p[2]] as P; }), (t) => o.h * 0.021 * (1 - t * 0.93) * (t < 0.15 ? 1.35 : 1), fine > 1 ? 9 : 6, 0.8);
  // Dark heart, so the sky does not show between the whorls
  { const a = s.pos.length / 3, n = 8, rows = 7; for (let i = 0; i <= rows; i++) { const t = i / rows, y = lerp(o.first + 0.3, o.h * 0.96, t), c = axis(y); for (let j = 0; j <= n; j++) { const w = (j / n) * 6.2832 + i * 0.4, q = o.spread * 0.3 * (1 - t) ** 0.85 * smooth(-0.12, 0.3, t) * (0.6 + 0.8 * r()) + 0.02; s.vert([c[0] + Math.cos(w) * q, y - 0.25 * (j % 2), c[2] + Math.sin(w) * q], [Math.cos(w), 0.2, Math.sin(w)], 512 + 150 + (j / n) * 200, 420 - (i % 2) * 180, 0.4); } } s.weave(a, rows + 1, n + 1, 1, true); }
  const side = r() * 6.28; // The side that lost its boughs to the wind
  let turn = r() * 6.28;
  for (let y = o.first; y < o.h * 0.965; ) {
    const t = (y - o.first) / (o.h - o.first), reach = o.spread * (1 - t) ** 0.82 * smooth(-0.12, 0.1, t) + 0.16, n = Math.max(4, Math.round(o.dense * lerp(1, 0.62, t)));
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * 6.2832 + (r() - 0.5) * 0.5, worn = Math.cos(a - side) > 0.4 ? o.missing * 1.8 : o.missing * 0.5; if (r() < worn) continue;
      const len = reach * (0.74 + r() * 0.42), at = y + (r() - 0.5) * o.gap * 1.25, load = o.load * (0.8 + r() * 0.4) * lerp(1, 0.62, t);
      bough(s, { y: at, a, len, wide: Math.min(len * 0.95, 0.42 + len * 0.62), from: lerp(-0.12, 0.42, t) + (r() - 0.5) * 0.16, to: lerp(-0.86, -0.5, t) * load - 0.1, root: axis(at), shade: lerp(0.72, 1, smooth(0, 0.55, t)) * (0.88 + r() * 0.16), fine });
    }
    turn += 0.9 + r() * 1.2; y += o.gap * lerp(1.1, 0.6, t) * (0.8 + r() * 0.4) * (r() < o.missing * 0.6 ? 1.7 : 1);
  }
  // The leader: one straight shoot, and a few short ones that hug it
  for (let i = 0; i < 6; i++) { const a = turn + i * 2.2, len = (i ? 0.34 : 0.62) + o.h * (i ? 0.012 : 0.03); bough(s, { y: 0, a, len, wide: len * (i ? 0.7 : 0.42), from: i ? 0.55 : 1.52, to: i ? -0.2 : 1.5, root: axis(o.h * (i ? 0.915 + i * 0.008 : 0.95)), shade: 1, fine: 1 }); }
  return s.done(both);
}

/** A larch without needles, or what is left of a tree that broke. Snow lies along the upper side of every limb. */
function bare(seed: number, h: number, broken: boolean, fine: number, both = false): THREE.BufferGeometry {
  const r = seeded(seed * 53 + 1), s = new Shape(), lean = (r() - 0.5) * (broken ? 0.22 : 0.08), axis = (y: number): P => [lean * y, y, lean * 0.5 * y + Math.sin(y * 0.9 + seed) * 0.05];
  stem(s, Array.from({ length: 7 }, (_, i) => { const y = lerp(-0.6, h, i / 6), p = axis(Math.max(0, y)); return [p[0], y, p[2]] as P; }), (t) => h * 0.019 * (broken ? 2.5 - t * 1.1 : 1.15 - t * 1.05) + 0.012, fine > 1 ? 9 : 6);
  if (broken) { for (let i = 0; i < 6; i++) { const p = axis(h), a = i * 1.05; stem(s, [[p[0] + Math.cos(a) * 0.07, h - 0.3, p[2] + Math.sin(a) * 0.07], [p[0] + Math.cos(a) * 0.12, h + 0.1 + r() * r() * 1.3, p[2] + Math.sin(a) * 0.12]], (t) => 0.075 * (1 - t) + 0.004, 4, 1.3); } for (let i = 0; i < 9; i++) { const at = h * (0.3 + r() * 0.6); bough(s, { y: at, a: r() * 6.28, len: 0.5 + r() * 0.8, wide: 0.5 + r() * 0.3, from: -0.3, to: -1.1, root: axis(at), shade: 0.7, fine: 1 }); } }
  const limb = (from: P, a: number, len: number, up: number, thick: number, deep: number) => {
    const pts: P[] = []; let x = from[0], y = from[1], z = from[2], pitch = up; for (let i = 0; i <= 4; i++) { pts.push([x, y, z]); a += (r() - 0.5) * 0.35; pitch += (r() - 0.62) * 0.22; x += (Math.cos(a) * Math.cos(pitch) * len) / 4; y += (Math.sin(pitch) * len) / 4; z += (Math.sin(a) * Math.cos(pitch) * len) / 4; }
    stem(s, pts, (t) => thick * (1 - t * 0.88), 4, 0.9);
    const at = s.pos.length / 3; pts.forEach((p, i) => { const w = thick * 1.25 * (1 - (i / 4) * 0.6) * (i ? 1 : 0.4), nx = -Math.sin(a), nz = Math.cos(a); for (const u of [-1, 0, 1]) s.vert([p[0] + nx * u * w, p[1] + thick * (1 - i / 5) * (u ? 0.35 : 1.7) + 0.012, p[2] + nz * u * w], [nx * u, 1, nz * u], WHITE.x + 40 + u * 20, WHITE.y + 40 + i * 8, 1); }); s.weave(at, 5, 3);
    if (deep) for (let i = 1; i < 4; i++) if (r() < 0.8) limb(pts[i], a + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.5), len * (0.3 + r() * 0.25), up * 0.7 + 0.1, thick * 0.5, 0);
  };
  const n = broken ? 7 : 24; for (let i = 0; i < n; i++) { const t = broken ? 0.3 + r() * 0.65 : 0.16 + (i / n) * 0.8, len = broken ? 0.3 + r() * 0.9 : h * 0.27 * (1 - t) ** 0.7 * (0.7 + r() * 0.5) + 0.2; limb(axis(t * h), i * 2.4 + r(), len, broken ? -0.2 + r() * 0.5 : lerp(0.05, 0.75, t), h * 0.0055 * (1.2 - t), broken ? 0 : 1); }
  return s.done(both);
}

/** The trees there are. Heights in metres; scale an instance by 0.6 to 1.5 for more variety. */
export const TREES = ['spruce', 'spire', 'old', 'heavy', 'young', 'sapling', 'larch', 'snag'] as const;
export type TreeKind = (typeof TREES)[number];
const MAKE: Record<TreeKind, (fine: number, both?: boolean) => THREE.BufferGeometry> = {
  spruce: (f, b) => conifer(1, { h: 10, spread: 2.5, first: 0.9, gap: 0.62, dense: 8, lean: 0.02, load: 1.15, missing: 0.1 }, f, b),
  spire: (f, b) => conifer(2, { h: 12, spread: 1.75, first: 1.4, gap: 0.6, dense: 7, lean: 0.035, load: 1.35, missing: 0.13 }, f, b),
  old: (f, b) => conifer(3, { h: 11, spread: 3.0, first: 2.3, gap: 0.85, dense: 7, lean: 0.06, load: 1.0, missing: 0.3 }, f, b),
  heavy: (f, b) => conifer(4, { h: 8, spread: 2.1, first: 0.4, gap: 0.5, dense: 8, lean: 0.05, load: 1.6, missing: 0.04 }, f, b),
  young: (f, b) => conifer(5, { h: 4.6, spread: 1.45, first: 0.2, gap: 0.42, dense: 7, lean: 0.03, load: 1.25, missing: 0.08 }, f, b),
  sapling: (f, b) => conifer(6, { h: 2.1, spread: 0.85, first: 0.05, gap: 0.3, dense: 6, lean: 0.1, load: 1.2, missing: 0.1 }, f, b),
  larch: (f, b) => bare(7, 9, false, f, b), snag: (f, b) => bare(8, 4.6, true, f, b),
};
const shapes = new Map<string, THREE.BufferGeometry>();
/** `fine` 1 is for trees that go past, 2 for trees somebody can walk up to. A fresh copy, so a map may throw it away. */
export function treeShape(kind: TreeKind, fine: 1 | 2 = 1, both = false): THREE.BufferGeometry { const k = kind + fine + both; let g = shapes.get(k); if (!g) shapes.set(k, (g = MAKE[kind](fine, both))); return g.clone(); }

/** A tall pine whose crown starts above everybody's head, so people can walk, see and shoot under it. Three to choose from. */
export const PINES = 3;
/** Draws a block of pines with a third of the triangles from `metres` away, and always in shadows. */
export function thinFar(mesh: THREE.InstancedMesh, metres: number) {
  const g = mesh.geometry, [near, far] = g.userData.parts as [number, number], eye = new THREE.Vector3(); mesh.computeBoundingSphere(); const ball = mesh.boundingSphere!;
  mesh.onBeforeRender = (_r, _s, camera) => { if (ball.distanceToPoint(eye.setFromMatrixPosition(camera.matrixWorld)) > metres * reachNow()) g.setDrawRange(near, far); else g.setDrawRange(0, near); };
  mesh.onBeforeShadow = () => g.setDrawRange(near, far);
}
export function pineShape(i: number, fine: 1 | 2 = 1): THREE.BufferGeometry {
  const k = `pine${i}${fine}`; let g = shapes.get(k);
  if (!g) {
    const o = [{ h: 15, spread: 2.7, first: 5.2, gap: 0.95, dense: 7, lean: 0.03, load: 0.9, missing: 0.22 }, { h: 17, spread: 2.3, first: 6.6, gap: 0.9, dense: 6, lean: 0.045, load: 1.05, missing: 0.3 }, { h: 12.5, spread: 3.1, first: 4.4, gap: 0.9, dense: 7, lean: 0.06, load: 0.85, missing: 0.26 }][i % PINES];
    shapes.set(k, (g = conifer(21 + i, { ...o, close: true }, fine, true)));
  }
  return g.clone();
}
/** Picks a kind for a spot: mostly living trees, now and then a bare or broken one. `t` is 0 to 1. */
export function treeKind(t: number): number { let i = 0; for (const w of [0.24, 0.19, 0.13, 0.16, 0.13, 0.08, 0.045, 0.025]) { t -= w; if (t < 0) return i; i++; } return 0; }

/** GLSL: colour of a bough card. Seen from below a bough shows needles, not snow; thin parts are kept from vanishing with distance. */
export const BOUGH = `
  vec4 boughTexel(sampler2D t, vec2 uv, bool front) {
    if (!front && uv.y < 0.5 && uv.x < 0.5) uv.x += 0.5;
    vec4 c = texture2D(t, uv); vec2 k = fwidth(uv) * ${SHEET}.0; c.a = clamp(c.a * (1.0 + 0.32 * max(0.0, log2(max(k.x, k.y)))), 0.0, 1.0); return c;
  }`;

// ---- The flat pictures for far away -------------------------------------------------------------------------------
const CELL = { w: 256, h: 512, cols: 4, rows: 2 };
interface Pictures { color: THREE.Texture; normal: THREE.Texture; size: THREE.Vector2[] }
const pictures: Partial<Record<Season, Pictures>> = {};
/** Takes a picture of every kind of tree from the side: colour, and which way its surface faces. */
export function treePictures(renderer: THREE.WebGLRenderer, season: Season = 'snow'): Pictures {
  if (pictures[season]) return pictures[season];
  const target = () => new THREE.WebGLRenderTarget(CELL.w * CELL.cols, CELL.h * CELL.rows, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }), color = target(), normal = target(), size: THREE.Vector2[] = [];
  const mat = (body: string) => new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uSheet: { value: boughSheet(season) } },
    vertexShader: 'attribute vec3 color; varying vec2 vUv; varying vec3 vN; varying float vS; void main() { vUv = uv; vN = normal; vS = color.r; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uSheet; varying vec2 vUv; varying vec3 vN; varying float vS; ${BOUGH} void main() { vec4 c = boughTexel(uSheet, vUv, gl_FrontFacing); if (c.a < 0.45) discard; ${body} }`,
  });
  // Stored as a square root, so the dark needles keep their detail in 8 bits
  const paint = mat('gl_FragColor = vec4(sqrt(c.rgb * vS), 1.0);'), facing = mat('vec3 n = normalize(vN); if (!gl_FrontFacing) n = normalize(n * vec3(1.0, -0.4, 1.0)); n.z = abs(n.z); gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);');
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), paint), cam = new THREE.OrthographicCamera(); mesh.frustumCulled = false; scene.add(mesh); cam.position.z = 20; cam.near = 1; cam.far = 40;
  const was = { t: renderer.getRenderTarget(), auto: renderer.autoClear, tone: renderer.toneMapping, color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadow: renderer.shadowMap.enabled };
  renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0x000000, 0); renderer.shadowMap.enabled = false;
  TREES.forEach((k, i) => {
    const g = treeShape(k), b = g.boundingBox!, h = b.max.y + 0.15, w = Math.max(-b.min.x, b.max.x) * 2.1; size.push(new THREE.Vector2(w, h)); mesh.geometry = g;
    cam.left = -w / 2; cam.right = w / 2; cam.bottom = 0; cam.top = h; cam.updateProjectionMatrix();
    for (const [t, m] of [[color, paint], [normal, facing]] as const) { mesh.material = m; renderer.setRenderTarget(t); if (!i) renderer.clear(); t.viewport.set((i % CELL.cols) * CELL.w + 2, Math.floor(i / CELL.cols) * CELL.h + 2, CELL.w - 4, CELL.h - 4); renderer.setRenderTarget(t); renderer.render(scene, cam); }
    g.dispose();
  });
  renderer.setRenderTarget(was.t); renderer.autoClear = was.auto; renderer.toneMapping = was.tone; renderer.setClearColor(was.color, was.alpha); renderer.shadowMap.enabled = was.shadow; paint.dispose(); facing.dispose();
  return (pictures[season] = { color: color.texture, normal: normal.texture, size });
}

/** One tree far away: where it stands, how big, which kind, and a number that makes it differ from its neighbours. */
export interface FarTree { x: number; y: number; z: number; scale: number; kind: number; vary: number }
/** A flat card per tree. Fill it with `setFar`. */
export function farShape(count: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const k of ['aAt', 'aLook']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
  return g;
}
export function setFar(g: THREE.InstancedBufferGeometry, list: readonly FarTree[]) {
  const at = g.attributes.aAt as THREE.InstancedBufferAttribute, look = g.attributes.aLook as THREE.InstancedBufferAttribute, n = Math.min(at.count, list.length);
  for (let i = 0; i < n; i++) { const t = list[i]; at.setXYZW(i, t.x, t.y, t.z, t.scale); look.setXYZW(i, t.kind, t.vary < 0.5 ? -1 : 1, (t.vary * 7.3) % 1, 0); }
  at.needsUpdate = look.needsUpdate = true; g.instanceCount = n;
}
export const farUniforms = (renderer: THREE.WebGLRenderer, season: Season = 'snow') => { const p = treePictures(renderer, season); return { uTreeColor: { value: p.color }, uTreeNormal: { value: p.normal }, uTreeSize: { value: p.size } }; };
/** GLSL for the card: `farTree` places a corner, `farPixel` reads colour and facing. Shared by every material that draws far trees. */
export const FAR_VERTEX = `
  attribute vec4 aAt, aLook; uniform vec2 uTreeSize[${TREES.length}]; varying vec2 vCell; varying vec3 vRight, vToEye; varying float vTone;
  vec3 farTree(vec3 p, mat4 model) {
    vec3 foot = (model * vec4(aAt.xyz, 1.0)).xyz, to = cameraPosition - foot; to.y = 0.0; to = normalize(to + vec3(0.0, 0.0, 1e-4)); vec3 right = vec3(to.z, 0.0, -to.x);
    int k = int(aLook.x + 0.5); vec2 size = uTreeSize[k] * aAt.w; vRight = right * aLook.y; vToEye = to; vTone = 0.78 + 0.4 * aLook.z;
    vCell = (vec2(mod(aLook.x, ${CELL.cols}.0), floor(aLook.x / ${CELL.cols}.0)) + vec2(0.008, 0.004) + vec2(p.x * aLook.y + 0.5, p.y) * vec2(0.984, 0.992)) / vec2(${CELL.cols}.0, ${CELL.rows}.0);
    return foot + right * p.x * size.x + vec3(0.0, p.y * size.y, 0.0) + right * p.y * p.y * (aLook.z - 0.5) * 0.5 * aAt.w;
  }`;
export const FAR_PIXEL = `
  uniform sampler2D uTreeColor, uTreeNormal; varying vec2 vCell; varying vec3 vRight, vToEye; varying float vTone;
  vec4 farPixel(out vec3 n) {
    vec4 c = texture2D(uTreeColor, vCell); float a = max(c.a, 1e-3); vec3 q = texture2D(uTreeNormal, vCell).rgb / a * 2.0 - 1.0;
    n = normalize(vRight * q.x + vec3(0.0, q.y, 0.0) + vToEye * max(q.z, 0.12)); vec2 k = fwidth(vCell) * vec2(${CELL.w * CELL.cols}.0, ${CELL.h * CELL.rows}.0);
    return vec4(c.rgb / a * c.rgb / a * vTone, clamp(c.a * (1.0 + 0.2 * max(0.0, log2(max(k.x, k.y)))), 0.0, 1.0));
  }`;

// ---- Ordinary maps ------------------------------------------------------------------------------------------------
/** Lit like everything else on a map, and takes part in its shadows. */
let bark: THREE.Texture | null = null;
/** Pine bark: long plates with deep cracks between them, flaking in layers. One repeat is about a metre wide and two and a half high. */
function barkRelief(): THREE.Texture {
  if (bark) return bark;
  const r = seeded(77), plates = shattered(7, r), flakes = shattered(13, r), warp = tiled(4, 5, r), warp2 = tiled(23, 9, r), warp3 = tiled(61, 23, r), fibre = tiled(110, 9, r), grain = tiled(120, 90, r), tone = new Float32Array(1021).map(() => r());
  // Twice as many plates across as along, so each is a hand high and three fingers wide; nothing about their edges is straight
  bark = relief(DETAIL.lite ? 256 : 512, 1.3, 0.07, (u, v) => {
    const wob = warp2(u, v) * 0.010 + warp3(u, v) * 0.0045, a = u + warp(u, v) * 0.03 + wob, b = v + warp(v, u) * 0.05 + warp2(v, u) * 0.02, [e, id] = plates(a * 2, b), [e2, id2] = flakes(a * 2, b + 0.3), k = tone[id % 1021], k2 = tone[(id2 + 300) % 1021];
    const deep = 0.6 + 0.4 * smooth(-0.3, 0.3, warp(v + 0.2, u)), plate = 1 - (1 - smooth(-0.02, 0.34, e + warp3(u, v) * 0.05)) * deep, layer = smooth(0.0, 0.16, e2);
    return [plate * (0.016 + k * 0.008) + layer * plate * (0.002 + k2 * 0.006) + fibre(u, v) * 0.003 * plate + grain(u, v) * 0.0014 - 0.018, clamp(plate * (0.3 + 0.3 * k + 0.25 * k2 + fibre(u, v) * 0.35), 0, 1)];
  });
  return bark;
}
let fibres: THREE.Texture | null = null;
/** Cedar bark: long strips that run up the trunk, part and join, and come away at their edges. */
function stripRelief(): THREE.Texture {
  if (fibres) return fibres;
  const r = seeded(91), warp = tiled(3, 4, r), bow = tiled(7, 3, r), split = tiled(12, 2, r), split2 = tiled(27, 3, r), fibre = tiled(118, 7, r), hair = tiled(60, 5, r), tone = tiled(16, 2, r), lift = tiled(20, 11, r);
  fibres = relief(DETAIL.lite ? 256 : 512, 1.3, 0.07, (u, v) => {
    const a = u + warp(u, v) * 0.035 + bow(u, v) * 0.012, deep = smooth(0.0, 0.11, Math.abs(split(a, v))), fine = smooth(0.0, 0.13, Math.abs(split2(a, v + 0.3))), strip = deep * (0.62 + 0.38 * fine), peel = smooth(0.12, 0.42, lift(a, v)) * strip;
    return [strip * 0.019 + peel * 0.006 + fibre(a, v) * 0.0042 * strip + hair(a, v) * 0.003 - 0.018, clamp(strip * (0.36 + tone(a, v) * 0.75 + fibre(a, v) * 0.5) + peel * 0.12, 0, 1)];
  });
  return fibres;
}
/** Where the snow blew from: the same side of every trunk. */
const BLOWN = 'vec3(0.62, 0.0, 0.78)';
/** Lit like everything else on a map, and takes part in its shadows. Bark has its own relief; needles let some of the moon through. */
export function treeMaterial(season: Season = 'snow'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: boughSheet(season), vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true, envMapIntensity: 0.4 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uBark = { value: season === 'green' ? stripRelief() : barkRelief() };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uBark; vec4 gBark; float gWood, gLain; ${BOUGH}`)
      .replace('#include <map_fragment>', `diffuseColor *= boughTexel(map, vMapUv, gl_FrontFacing);
        gWood = step(${((BARK.x - 6) / SHEET).toFixed(4)}, vMapUv.x) * step(${((BARK.y - 6) / SHEET).toFixed(4)}, vMapUv.y); gBark = vec4(0.5); gLain = 0.0;
        vec2 round = vec2((vMapUv.x * ${SHEET}.0 - ${BARK.x}.0) / ${BARK.w}.0, (1.0 - (vMapUv.y * ${SHEET}.0 - ${BARK.y}.0) / ${BARK.h}.0) * 14.0); // Once round the trunk is 0 to 1
        vec4 barkA = texture2D(uBark, round * vec2(2.0, 0.42)), barkB = texture2D(uBark, round * vec2(1.0, 0.055) + 0.3);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (gWood > 0.5) { gBark = barkA; diffuseColor.a = 1.0;
          ${season === 'green' ? 'vec3 plate = mix(vec3(0.070, 0.040, 0.028), vec3(0.330, 0.200, 0.140), gBark.a); plate = mix(plate, vec3(dot(plate, vec3(0.45))) * vec3(1.0, 1.02, 0.96), smoothstep(0.35, 0.8, barkB.b) * 0.55);' : 'vec3 plate = mix(vec3(0.085, 0.066, 0.056), vec3(0.265, 0.205, 0.165), gBark.a); plate = mix(plate, plate * vec3(0.72, 0.86, 0.62), smoothstep(0.45, 0.8, barkB.b) * 0.6);'}
          diffuseColor.rgb = plate * (0.35 + 0.8 * smoothstep(0.2, 0.62, gBark.b)) * vColor.rgb; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (gWood > 0.5) {
          vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), rim = normalize(cross(normal, up) + 1e-5), tall = cross(rim, normal), out3 = inverseTransformDirection(normal, viewMatrix);
          // Snow the wind has pressed into the cracks on one side, and heaped where the roots begin
          float grip = (barkB.a - 0.4) * 0.7 + (0.52 - gBark.b) * 0.8;
          gLain = smoothstep(0.62, 0.86, dot(out3, ${BLOWN}) * 0.60 + grip * 1.25) * 0.72; gLain = max(gLain, smoothstep(0.42, 0.72, out3.y + grip * 0.35));${season === 'green' ? ' gLain = max(gLain * 0.8, smoothstep(1.5, 0.1, round.y + (barkB.a - 0.5) * 2.2) * 0.85); // Moss climbs from the foot' : ' // What lies on top of a root or a fallen trunk'}
          float near = 1.0 - smoothstep(10.0, 30.0, length(vViewPosition)); vec2 lean = (gBark.rg - 0.5) * 2.8 * (0.25 + 0.75 * near) * (1.0 - 0.7 * gLain);
          normal = normalize(normal - rim * lean.x - tall * lean.y); diffuseColor.rgb = mix(diffuseColor.rgb, ${season === 'green' ? 'vec3(0.050, 0.086, 0.024) * (0.55 + gBark.b)' : 'vec3(0.62, 0.71, 0.84)'}, gLain);
        }`)
      .replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
        outgoingLight += diffuseColor.rgb * directionalLights[0].color * pow(max(0.0, dot(-normalize(vViewPosition), directionalLights[0].direction)), 4.0) * 0.22 * (1.0 - gWood);
        #endif
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (season === 'green' ? 'bough green' : 'bough');
  return m;
}
export function farTreeMaterial(renderer: THREE.WebGLRenderer, season: Season = 'snow'): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ alphaTest: 0.42, alphaToCoverage: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, farUniforms(renderer, season));
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${FAR_VERTEX}`).replace('#include <begin_vertex>', 'vec3 transformed = (inverse(modelMatrix) * vec4(farTree(position, modelMatrix), 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FAR_PIXEL}`).replace('#include <map_fragment>', 'vec3 farN; diffuseColor = farPixel(farN);').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize((viewMatrix * vec4(farN, 0.0)).xyz); vec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'far tree';
  return m;
}

export interface Spot { x: number; y: number; z: number; scale: number }
/**
 * A standing forest for a map that does not move. Spots for which `near` answers true get real trees with shadows
 * (one draw call for each kind in use), the rest flat pictures (one draw call for all of them).
 */
export function plantForest(renderer: THREE.WebGLRenderer, spots: readonly Spot[], o: { near: (x: number, z: number) => boolean; fine?: 1 | 2; /** Metres from which close trees show their far version, see `thinFar` */ thin?: number; seed?: number; kind?: (s: Spot, t: number) => number }): THREE.Group {
  const r = seeded(o.seed ?? 5), out = new THREE.Group(), close = TREES.map(() => [] as THREE.Matrix4[]), far: FarTree[] = [], mat = treeMaterial(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const s of spots) {
    const t = r(), kind = o.kind?.(s, t) ?? treeKind(t), vary = r();
    if (o.near(s.x, s.z)) close[kind].push(new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), q.setFromEuler(e.set((r() - 0.5) * 0.07, vary * 6.2832, (r() - 0.5) * 0.07)), new THREE.Vector3(s.scale, s.scale * (0.9 + r() * 0.2), s.scale)));
    else far.push({ ...s, kind, vary });
  }
  close.forEach((list, k) => { if (!list.length) return; const m = new THREE.InstancedMesh(treeShape(TREES[k], o.fine ?? 1, !!o.thin), mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.computeBoundingSphere(); if (o.thin) thinFar(m, o.thin); out.add(m); });
  if (far.length) { const g = farShape(far.length); setFar(g, far); const m = new THREE.Mesh(g, farTreeMaterial(renderer)); m.frustumCulled = false; m.userData.noShadow = true; out.add(m); }
  return out;
}
export const treeHeight = (kind: number) => [10, 12, 11, 8, 4.6, 2.1, 9, 4.6][clamp(kind, 0, 7)];
