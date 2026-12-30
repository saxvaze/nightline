import * as THREE from 'three';
import { DETAIL, simplify, weld } from '../world/detail';
import { hdr } from '../world/materials';
import { clamp, lerp, smooth } from '../world/random';
import { drape } from './foeParts';
import { SURF, bevelBox, grid, place, type Place, type Surf, type V3 } from '../world/sculpt';

/**
 * The courier's own hands, seen all the time and from very close.
 *
 * One hand is described as flesh on bones (a distance field), turned into a surface once, dressed with
 * a glove and a sleeve that are pressed onto that surface, and bent with real bones from then on. So the
 * fingers close, open and pinch, and every gun uses the same shape. The left hand is the right one mirrored.
 *
 * Hand space: the wrist is the origin, fingers point to -z, the back of the hand is up, the thumb is at -x.
 */
const V = (p: V3) => new THREE.Vector3(...p);

interface Digit { at: V3; len: V3; /** Thickness at the root, both joints and the tip. */ r: [number, number, number, number]; yaw: number; bare?: boolean }
const DIGITS: Digit[] = [
  { at: [-0.0205, -0.0105, -0.0215], len: [0.043, 0.033, 0.0225], r: [0.0158, 0.0132, 0.0114, 0.0093], yaw: 0, bare: true },
  { at: [-0.0305, 0.0025, -0.0885], len: [0.0445, 0.0265, 0.0180], r: [0.0118, 0.0105, 0.0091, 0.0074], yaw: 0.13, bare: true },
  { at: [-0.0095, 0.0050, -0.0930], len: [0.0490, 0.0300, 0.0190], r: [0.0120, 0.0108, 0.0096, 0.0080], yaw: 0.03 },
  { at: [0.0112, 0.0035, -0.0880], len: [0.0455, 0.0280, 0.0185], r: [0.0115, 0.0103, 0.0092, 0.0076], yaw: -0.08 },
  { at: [0.0300, -0.0010, -0.0790], len: [0.0360, 0.0205, 0.0165], r: [0.0105, 0.0092, 0.0083, 0.0069], yaw: -0.2 },
];
/** Bones: 0 the hand, 1 the forearm, then three for each digit. The shape is made half closed, so it bends well both ways. */
const HAND = 0, FORE = 1, bone = (digit: number, k: number) => 2 + digit * 3 + k;
const REST: V3 = [0.5, 0.75, 0.42], REST_THUMB: V3 = [0, 0.3, 0.32], THUMB_TURN: V3 = [0.72, -0.3, 0.95];
const turned = (yaw: number, pitch = 0, roll = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));

/** Where each bone of a digit starts, and the tip. */
function joints(d: Digit, frame: THREE.Quaternion, bend: V3): THREE.Vector3[] {
  const out = [V(d.at)]; let a = 0;
  for (let i = 0; i < 3; i++) { a += bend[i]; out.push(new THREE.Vector3(0, -Math.sin(a), -Math.cos(a)).applyQuaternion(frame).multiplyScalar(d.len[i]).add(out[i])); }
  return out;
}

// ---- Flesh -----------------------------------------------------------------
type Cap = [ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number];
const cap = (a: THREE.Vector3 | V3, b: THREE.Vector3 | V3, ra: number, rb: number): Cap => [...(Array.isArray(a) ? a : a.toArray()), ...(Array.isArray(b) ? b : b.toArray()), ra, rb] as Cap;
const away = (c: Cap, x: number, y: number, z: number) => {
  const bx = c[3] - c[0], by = c[4] - c[1], bz = c[5] - c[2], px = x - c[0], py = y - c[1], pz = z - c[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (c[6] + (c[7] - c[6]) * t);
};
const melt = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

interface Bent { frame: THREE.Quaternion; at: THREE.Vector3[]; dir: THREE.Vector3[]; back: THREE.Vector3[]; side: THREE.Vector3; caps: Cap[]; mid: THREE.Vector3; reach: number }
const BENT: Bent[] = DIGITS.map((d, i) => {
  const frame = i ? turned(d.yaw) : turned(...THUMB_TURN), bend = i ? REST : REST_THUMB, at = joints(d, frame, bend), dir: THREE.Vector3[] = [], back: THREE.Vector3[] = [];
  let a = 0; for (let k = 0; k < 3; k++) { a += bend[k]; dir.push(at[k + 1].clone().sub(at[k]).normalize()); back.push(new THREE.Vector3(0, Math.cos(a), -Math.sin(a)).applyQuaternion(frame)); }
  const caps = [0, 1, 2].map((k) => cap(at[k], at[k + 1], d.r[k] * (k ? 0.97 : 0.95), d.r[k + 1] * 0.97));
  for (let k = 1; k < 3; k++) { const j = at[k].clone().addScaledVector(back[k - 1], 0.0011).addScaledVector(back[k], 0.0011); caps.push(cap(j, j.clone().addScaledVector(dir[k], 0.001), d.r[k], d.r[k])); } // Knuckles
  // Soft pads on the inside of each bone, and the ball of the fingertip
  for (let k = i ? 0 : 1; k < 3; k++) caps.push(cap(at[k].clone().lerp(at[k + 1], 0.38).addScaledVector(back[k], -0.0026), at[k].clone().lerp(at[k + 1], k === 2 ? 0.95 : 0.7).addScaledVector(back[k], -0.0024), d.r[k + 1] * 0.9, d.r[k + 1] * 0.88));
  const mid = at[1].clone().lerp(at[2], 0.4);
  return { frame, at, dir, back, side: new THREE.Vector3(1, 0, 0).applyQuaternion(frame), caps, mid, reach: Math.max(...at.map((p) => p.distanceTo(mid))) + 0.016 };
});
const PALM: Cap[] = [
  cap([-0.015, 0, -0.016], DIGITS[1].at, 0.0132, 0.0122), cap([-0.005, 0.0015, -0.014], DIGITS[2].at, 0.0135, 0.0126), cap([0.006, 0.001, -0.014], DIGITS[3].at, 0.0132, 0.012), cap([0.015, -0.001, -0.016], DIGITS[4].at, 0.0125, 0.0108),
  cap([0.0185, -0.0095, -0.016], [0.0265, -0.0085, -0.058], 0.0142, 0.0116), // Edge of the hand
  cap([-0.022, -0.0065, -0.078], [0.024, -0.0075, -0.072], 0.0108, 0.0102), // Under the knuckles
  cap([-0.024, -0.004, -0.038], [-0.0315, -0.0035, -0.068], 0.0112, 0.0092), // Between thumb and first finger
  cap([-0.0095, 0, 0], [-0.0115, 0, 0.07], 0.0202, 0.021), cap([0.0095, 0, 0], [0.0115, 0, 0.07], 0.0202, 0.021),
];
const THENAR: Cap[] = [cap([-0.011, -0.0115, -0.014], [-0.0335, -0.0165, -0.046], 0.0152, 0.0132)];

/** Distance to the skin of the hand; negative inside. With `only`, that digit alone and no palm. */
function flesh(x: number, y: number, z: number, only = -1): number {
  let hand = 1;
  if (only < 0) { for (const c of PALM) hand = melt(hand, away(c, x, y, z), 0.011); hand = melt(hand, away(THENAR[0], x, y, z), 0.014); }
  let all = hand;
  for (let i = 0; i < 5; i++) {
    const b = BENT[i];
    if (only >= 0 ? i !== only : Math.hypot(x - b.mid.x, y - b.mid.y, z - b.mid.z) - b.reach > Math.max(0.02, all + 0.004)) continue;
    let d = 1; for (const c of b.caps) d = melt(d, away(c, x, y, z), 0.0042);
    all = Math.min(all, only < 0 ? melt(hand, d, i ? 0.0075 : 0.014) : d);
  }
  return all;
}
type Field = (x: number, y: number, z: number) => number;
const E = 0.0006;
/** Which way is out. */
function slope(x: number, y: number, z: number, f: Field = flesh): V3 {
  const a = f(x + E, y - E, z - E), b = f(x - E, y - E, z + E), c = f(x - E, y + E, z - E), d = f(x + E, y + E, z + E), gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d, l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l];
}
/** Moves a point straight onto a surface, or `h` above it. */
function press(p: V3, h: number, f: Field = flesh): V3 {
  let [x, y, z] = p;
  for (let k = 0; k < 4; k++) { const n = slope(x, y, z, f), d = f(x, y, z) - h; x -= n[0] * d; y -= n[1] * d; z -= n[2] * d; }
  return [x, y, z];
}
const finger = DIGITS.map((_, i): Field => (x, y, z) => flesh(x, y, z, i)), hand: Field = (x, y, z) => flesh(x, y, z);
/** How much sky a point on the hand sees: dark between fingers and in the palm. */
const open = (p: V3, n: V3) => { let shut = 0; for (const [s, w] of [[0.003, 0.4], [0.008, 0.35], [0.018, 0.3]]) shut += w * clamp(1 - flesh(p[0] + n[0] * s, p[1] + n[1] * s, p[2] + n[2] * s) / s, 0, 1); return 1 - shut * 0.62; };

/**
 * Skin of anything that can be described by its distance: hands, a carved stock. One point in every cell the
 * surface passes through, joined where neighbours meet.
 */
export function surface(f: Field, from: V3, hi: V3, cell: number): THREE.BufferGeometry {
  const lo = from.map((v) => v - cell) as V3; // The first cell joins nothing, so it has to be empty
  const B = 4, [nx, ny, nz] = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / cell / B) * B), step = [1, nx, nx * ny], v = new Float32Array(nx * ny * nz).fill(1), id = new Int32Array(nx * ny * nz).fill(-1), at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // In blocks: most of them are nowhere near the surface and need only one look
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(lo[0] + (i + 1.5) * cell, lo[1] + (j + 1.5) * cell, lo[2] + (k + 1.5) * cell), far = Math.abs(c) > cell * 3.6;
    for (let r = k; r < k + B; r++) for (let q = j; q < j + B; q++) for (let p = i; p < i + B; p++) v[at(p, q, r)] = far ? c : f(lo[0] + p * cell, lo[1] + q * cell, lo[2] + r * cell);
  }
  const pos: number[] = [], idx: number[] = [], a = [0, 0, 0];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = at(i, j, k); let n = 0, x = 0, y = 0, z = 0;
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2; a[ax] = 0; a[(ax + 1) % 3] = e & 1; a[(ax + 2) % 3] = (e >> 1) & 1;
      const s = o + a[0] + a[1] * step[1] + a[2] * step[2], p = v[s], q = v[s + step[ax]];
      if (p < 0 === q < 0) continue;
      a[ax] = p / (p - q); x += a[0]; y += a[1]; z += a[2]; n++;
    }
    if (!n) continue;
    id[o] = pos.length / 3; pos.push(...press([lo[0] + (i + x / n) * cell, lo[1] + (j + y / n) * cell, lo[2] + (k + z / n) * cell], 0, f));
    if (i && j && k) for (let ax = 0; ax < 3; ax++) {
      const p = v[o], q = v[o + step[ax]]; if (p < 0 === q < 0) continue;
      const u = step[(ax + 1) % 3], w = step[(ax + 2) % 3], [c0, c1, c2, c3] = [id[o - u - w], id[o - w], id[o], id[o - u]];
      if (p < 0) idx.push(c0, c1, c2, c0, c2, c3); else idx.push(c0, c2, c1, c0, c3, c2);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
}

/** Which bones carry a point, and how much. */
function carried(x: number, y: number, z: number): [number, number][] {
  const w = new Map<number, number>(), add = (b: number, v: number) => { if (v > 0.004) w.set(b, (w.get(b) ?? 0) + v); };
  let palm = 1; for (const c of PALM) palm = Math.min(palm, away(c, x, y, z)); palm += 0.004;
  const near = BENT.map((b, i) => { let d = 1; for (const c of b.caps) d = Math.min(d, away(c, x, y, z)); return i ? d : Math.min(d, away(THENAR[0], x, y, z) + 0.002); }), best = Math.min(palm, ...near), pull = (d: number) => Math.exp(-(d - best) / 0.0036);
  let sum = pull(palm); near.forEach((d) => { sum += pull(d); });
  const arm = smooth(-0.014, 0.03, z); add(FORE, (pull(palm) / sum) * arm); add(HAND, (pull(palm) / sum) * (1 - arm));
  BENT.forEach((b, i) => {
    let left = pull(near[i]) / sum; if (left < 0.004) return;
    for (let k = 0; k < 3; k++) { // Past a joint the next bone takes over, softly
      const o = b.at[k], before = k ? b.dir[k - 1] : i ? new THREE.Vector3(0, 0, -1) : b.dir[0], t = new THREE.Vector3().addVectors(before, b.dir[k]).normalize(), s = (x - o.x) * t.x + (y - o.y) * t.y + (z - o.z) * t.z, r = k ? DIGITS[i].r[k] * 0.95 : i ? 0.0125 : 0.02;
      const on = smooth(-r, r, s), stay = left * (1 - on); add(k ? bone(i, k - 1) : HAND, stay); left -= stay;
    }
    add(bone(i, 2), left);
  });
  const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((s, t) => s + t[1], 0);
  return top.map(([b, v]) => [b, v / all]);
}

// ---- Glove and sleeve ------------------------------------------------------
type Paint = [surf: Surf, color: THREE.ColorRepresentation]; type P2 = [number, number];
const SHELL = 0x6d7c93, HIDE = 0x94765a, PAD = 0x6f5640, WELT = 0x4c5462, KNIT = 0x454f5f, GUARD = 0x353c48, JACKET = 0x535f70, BAND = 0xd9992a, FLESH = 0xc08a66, THREAD = 0xd9c29a;
const NAIL: Surf = [0.46, 0, 0, 1.1];

/** Collects skinned parts. Everything knows its bones, so the finished arm is one draw call. */
class Dress {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private surf: number[] = []; private bones: number[] = []; private share: number[] = []; private idx: number[] = [];
  private tint = new THREE.Color();

  /** `on` is the bone that carries the part, or null to bend with the skin under it. `shade` darkens it like the hand it lies on. */
  put(g: THREE.BufferGeometry, paint: Paint | ((p: V3, n: V3) => Paint), on: number | null, o: { at?: Place; shade?: boolean; dim?: (i: number) => number; out?: (p: V3) => V3 } = {}) {
    if (o.at) g.applyMatrix4(place(o.at));
    const p = g.attributes.position, idx = g.index!.array;
    if (o.out) { // Faces outwards, whichever way it was laid
      let sum = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      for (let i = 0; i < idx.length; i += 3) { a.fromBufferAttribute(p, idx[i]); b.fromBufferAttribute(p, idx[i + 1]).sub(a); c.fromBufferAttribute(p, idx[i + 2]).sub(a); sum += b.cross(c).dot(c.set(...o.out(a.toArray() as V3))); }
      if (sum < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (DETAIL.lite) { // Small enough on a phone that a third of the points will do. What `dim` says travels along
      if (o.dim) g.setAttribute('dim', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, (_, i) => o.dim!(i)), 1));
      if (!simplify(g, 0.0034)) return;
      weld(g);
    }
    this.lay(g, paint, on, o);
  }
  private lay(g: THREE.BufferGeometry, paint: Paint | ((p: V3, n: V3) => Paint), on: number | null, o: { shade?: boolean; dim?: (i: number) => number }) {
    const p = g.attributes.position, idx = g.index!.array, from = this.pos.length / 3, q = g.attributes.normal, dim = g.attributes.dim;
    for (let i = 0; i < p.count; i++) {
      const a: V3 = [p.getX(i), p.getY(i), p.getZ(i)], n: V3 = [q.getX(i), q.getY(i), q.getZ(i)], [s, c] = typeof paint === 'function' ? paint(a, n) : paint, k = (o.shade ? open(a, n) : 1) * (dim ? dim.getX(i) : o.dim?.(i) ?? 1);
      this.tint.set(c); this.pos.push(...a); this.nor.push(...n); this.col.push(this.tint.r * k, this.tint.g * k, this.tint.b * k); this.surf.push(s[0], s[1], s[2], s[3] * k * k);
      const w = on === null ? carried(...a) : [[on, 1]]; for (let j = 0; j < 4; j++) { this.bones.push(w[j]?.[0] ?? 0); this.share.push(w[j]?.[1] ?? 0); }
    }
    for (const i of idx) this.idx.push(i + from);
  }

  box(paint: Paint, on: number, x: number, y: number, z: number, w: number, h: number, d: number, r: number, turn: Place = {}) { this.put(bevelBox(w, h, d, r), paint, on, { at: { ...turn, x, y, z } }); }

  finish(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('surf', f(this.surf, 4));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bones, 4)); g.setAttribute('skinWeight', f(this.share, 4)); g.setIndex(this.idx);
    return g;
  }
}

/** A point round a finger bone: `t` along it, `a` from its back (0) to its sides. */
const round = (i: number, k: number, t: number, a: number): V3 => {
  const b = BENT[i], r = lerp(DIGITS[i].r[k], DIGITS[i].r[k + 1], clamp(t, 0, 1)) + 0.002;
  return b.at[k].clone().addScaledVector(b.dir[k], DIGITS[i].len[k] * t).addScaledVector(b.back[k], Math.cos(a) * r).addScaledVector(b.side, Math.sin(a) * r).toArray() as V3;
};
/** A piece of material laid on the hand: a grid of points pressed onto it, `h` above the skin, with its rim turned down. */
function patch(nu: number, nv: number, at: (u: number, v: number) => V3, h: number | ((u: number, v: number) => number), o: { only?: number; ring?: boolean; rim?: number } = {}): THREE.BufferGeometry {
  const e = o.rim ?? 0.05, line = (n: number) => [0, e * 0.35, ...Array.from({ length: n - 1 }, (_, i) => e + ((1 - 2 * e) * i) / Math.max(1, n - 2)), 1 - e * 0.35, 1], us = o.ring ? Array.from({ length: nu }, (_, i) => i / nu) : line(nu), vs = line(nv);
  return grid(vs.map((v, i) => us.map((u, j) => press(at(u, v), i === 0 || i === vs.length - 1 || (!o.ring && (j === 0 || j === us.length - 1)) ? -0.0007 : typeof h === 'number' ? h : h(u, v), o.only === undefined ? hand : finger[o.only]))), { ring: o.ring });
}

/** Short stitches running round the arm: [x, y, z, angle]. A ridge each, four triangles. */
function threads(list: number[][]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (const [x, y, z, a] of list) {
    const c = Math.cos(a), s = Math.sin(a), n = pos.length / 3;
    for (const l of [-0.0017, 0.0017]) for (const e of [-1, 0, 1]) { const o = e ? -0.0002 : 0.0006; pos.push(x + c * o - s * l, y + s * o + c * l, z + e * 0.0007); nor.push(c * 0.8, s * 0.8, e * 0.6); }
    for (const k of [0, 1]) idx.push(n + k, n + k + 3, n + k + 1, n + k + 1, n + k + 3, n + k + 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

/**
 * Folds of the sleeve behind the band, where the player always looks: the arm is bent, so the cloth is dragged to the
 * elbow in two slanting families that meet.
 */
const drag = drape([
  // Long ones, fanning out from the inside of the elbow
  [-1.9, 0.166, -0.03, 0.95, 0.0046, 0.0036, 0.006], [-1.75, 0.188, -0.042, 1.05, 0.0052, 0.0050, 0.004], [-2.1, 0.214, -0.05, 1.0, 0.0056, 0.0054], [-1.7, 0.24, -0.06, 1.1, 0.0062, 0.0062, -0.004], [-2.05, 0.272, -0.068, 1.1, 0.0066, 0.0064], [-1.75, 0.303, -0.072, 1.15, 0.0072, 0.0068],
  // Short ones that run into them
  [-2.75, 0.196, 0.02, 0.5, 0.0044, 0.0036], [-1.15, 0.186, 0.022, 0.42, 0.0044, 0.0034], [-2.7, 0.238, 0.012, 0.55, 0.0050, 0.0044, 0.01], [-1.1, 0.222, 0.026, 0.45, 0.0048, 0.0040], [-2.55, 0.282, 0.02, 0.5, 0.0054, 0.0044], [-1.2, 0.262, 0.03, 0.5, 0.0052, 0.0044],
  [0.2, 0.18, 0.02, 0.8, 0.007, 0.004], [0.6, 0.22, -0.03, 0.8, 0.008, 0.005], [0.3, 0.272, 0.03, 0.9, 0.009, 0.006], [1.7, 0.2, 0.03, 0.9, 0.008, 0.0045], [1.9, 0.25, -0.03, 0.9, 0.009, 0.005], [1.6, 0.3, 0.02, 1, 0.009, 0.005],
]);
const wrapped = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
/** The zip of the forearm pocket: its angle at some height. The tape is stiff and keeps the cloth beside it flatter. */
const ZIP: [number, number] = [0.166, 0.29], zipAt = (z: number) => -2.42 + (z - ZIP[0]) * 5.2;
/** How far the cloth stands off its plain shape. */
function crease(z: number, a: number): number {
  const s = Math.sin(a), held = 1 - 0.85 * Math.exp(-(((z - 0.128) / 0.0155) ** 2)), cuff = 0.0058 * Math.exp(-(((z - 0.078) / 0.024) ** 2)) + 0.0026 * smooth(0.15, 0.12, z);
  let h = cuff * smooth(0.046, 0.058, z) * (Math.abs(Math.sin(z * 118 + Math.sin(a + 0.7) * 1.1 + Math.sin(2 * a + 1.9) * 0.6)) ** 0.8 * 0.62 + Math.abs(Math.sin(z * 61 - a + 1 + Math.sin(3 * a) * 0.35)) * 0.6 - 0.45 + (s < 0 ? 0.35 * s * s : 0));
  if (z > 0.1) {
    h += drag(a, z);
    if (z < ZIP[1] + 0.02) h *= 1 - 0.6 * Math.exp(-((wrapped(a - zipAt(z)) / 0.2) ** 2)) * smooth(ZIP[0] - 0.02, ZIP[0], z) * smooth(ZIP[1] + 0.02, ZIP[1], z);
    // Pleats where the band draws it in
    h += 0.0013 * Math.sin(a * 13 + Math.sin(a * 3) * 1.6) * (Math.exp(-Math.max(0, z - 0.143) / 0.011) * smooth(0.136, 0.144, z) + Math.exp(-Math.max(0, 0.113 - z) / 0.006) * smooth(0.12, 0.112, z));
  }
  return h * held;
}
/** A point of the sleeve: tight at the cuff, bunched behind it, wider towards the elbow. */
function cloth(z: number, a: number, lift = 0): V3 {
  const k = smooth(0.03, 0.3, z), w = crease(z, a) + lift;
  return [Math.cos(a) * (0.0352 + 0.017 * k + w), Math.sin(a) * (0.0318 + 0.017 * k + w) - 0.002 * k, z];
}
/** Stitches along a line on the sleeve, `every` metres apart: a small ridge each. `line` gives [z, angle] from 0 to 1. */
function sewing(line: (t: number) => [number, number], every: number, lift: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], at = (t: number) => V(cloth(...line(t), lift)); let long = 0; for (let i = 0; i < 24; i++) long += at(i / 24).distanceTo(at((i + 1) / 24));
  const n = Math.max(2, Math.round(long / every));
  for (let i = 0; i < n; i++) {
    const a = at((i + 0.18) / n), b = at((i + 0.82) / n), up = new THREE.Vector3(a.x + b.x, a.y + b.y, 0).normalize(), side = b.clone().sub(a).cross(up).normalize(), k = pos.length / 3;
    for (const p of [a, b]) for (const e of [-1, 0, 1]) { const q = p.clone().addScaledVector(side, e * 0.0006).addScaledVector(up, e ? -0.0002 : 0.0006), m = up.clone().addScaledVector(side, e * 0.8).normalize(); pos.push(q.x, q.y, q.z); nor.push(m.x, m.y, m.z); }
    for (const j of [0, 1]) idx.push(k + j, k + j + 3, k + j + 1, k + j + 1, k + j + 3, k + j + 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

/** Which way the back of the hand looks near a point, turning smoothly from bone to bone, and what covers it there. */
function covering(p: V3): { back: THREE.Vector3; end: 'tip' | 'wrist' | null; digit: number } {
  let i = -1, best = 0.0045; BENT.forEach((b, k) => { for (const c of b.caps) { const v = away(c, ...p); if (v < best) { best = v; i = k; } } });
  const back = new THREE.Vector3(0, 1, 0), P = V(p); if (i < 0) return { back, end: p[2] > -0.004 ? 'wrist' : null, digit: i };
  const b = BENT[i], along = (k: number) => P.clone().sub(b.at[k]).dot(b.dir[k]); if (!i) back.copy(b.back[0]);
  for (let k = i ? 0 : 1; k < 3; k++) back.lerp(b.back[k], smooth(-0.008, 0.008, along(k)));
  return { back: back.normalize(), end: along(2) > DIGITS[i].len[2] * 0.12 ? 'tip' : null, digit: i };
}

/** Skin of the glove, cut along the line where cloth meets leather, with a sewn welt over the cut. */
function tailor(d: Dress) {
  const g = surface(hand, [-0.108, -0.086, -0.172], [0.054, 0.032, 0.05], 0.0041), p = g.attributes.position, idx = g.index!.array, n = p.count;
  const at: V3[] = [], nor: V3[] = [], over: number[] = [], cover = [] as ReturnType<typeof covering>[];
  for (let i = 0; i < n; i++) {
    const a: V3 = [p.getX(i), p.getY(i), p.getZ(i)], q = slope(...a), c = covering(a), up = c.back.x * q[0] + c.back.y * q[1] + c.back.z * q[2];
    // The cloth reaches further round on the thumb's side, which is the side the player sees
    at.push(a); nor.push(q); cover.push(c); over.push(c.digit <= 0 ? up - q[0] * 0.55 + 0.1 : up - 0.12);
  }
  const make = () => ({ pos: [] as number[], nor: [] as number[], idx: [] as number[], seen: new Map<string, number>() }), cloth = make(), hide = make(), bare = make(), knit = make(), welt = make();
  type Part = typeof cloth; type Point = { key: string; p: V3; n: V3 };
  const put = (s: Part, v: Point) => { let i = s.seen.get(v.key); if (i === undefined) { s.seen.set(v.key, (i = s.pos.length / 3)); s.pos.push(...v.p); s.nor.push(...v.n); } return i; };
  const point = (i: number): Point => ({ key: String(i), p: at[i], n: nor[i] });
  const cut = (i: number, j: number): Point & { side: V3 } => { if (i > j) [i, j] = [j, i]; const t = over[i] / (over[i] - over[j]), m = (a: V3, b: V3) => [0, 1, 2].map((k) => lerp(a[k], b[k], t)) as V3, w = V(m(nor[i], nor[j])).normalize(), s = cover[i].back.clone().lerp(cover[j].back, t); s.addScaledVector(w, -s.dot(w)).normalize(); return { key: `${i}/${j}`, p: m(at[i], at[j]), n: w.toArray() as V3, side: s.toArray() as V3 }; };
  for (let q = 0; q < idx.length; q += 3) {
    const t = [idx[q], idx[q + 1], idx[q + 2]], ends = t.map((i) => cover[i]), end = ends.filter((c) => c.end === 'tip').length > 1 ? 'tip' : ends.filter((c) => c.end === 'wrist').length > 1 ? 'wrist' : null;
    if (end) { const s = end === 'wrist' ? knit : DIGITS[ends[0].digit < 0 ? 1 : ends[0].digit].bare ? bare : hide; s.idx.push(...t.map((i) => put(s, point(i)))); continue; }
    const ups = t.filter((i) => over[i] > 0).length;
    if (ups === 0 || ups === 3) { const s = ups ? cloth : hide; s.idx.push(...t.map((i) => put(s, point(i)))); continue; }
    while (over[t[0]] > 0 !== (ups === 1)) t.push(t.shift()!); // The odd one out comes first
    if (over[t[1]] > 0 === over[t[0]] > 0) t.push(t.shift()!);
    const [one, two] = ups === 1 ? [cloth, hide] : [hide, cloth], a = point(t[0]), b = point(t[1]), c = point(t[2]), x = cut(t[0], t[1]), y = cut(t[0], t[2]);
    one.idx.push(put(one, a), put(one, x), put(one, y)); two.idx.push(put(two, x), put(two, b), put(two, c), put(two, x), put(two, c), put(two, y));
    const rib = [x, y].map((v) => [-1, 0, 1].map((e) => put(welt, { key: v.key + e, p: [0, 1, 2].map((k) => v.p[k] + v.side[k] * e * 0.0011 + v.n[k] * (e ? -0.0002 : 0.0007)) as V3, n: V(v.n).addScaledVector(V(v.side), e * 1.1).normalize().toArray() as V3 })));
    const [l, r] = ups === 1 ? rib : [rib[1], rib[0]]; for (const k of [0, 1]) welt.idx.push(l[k], l[k + 1], r[k], l[k + 1], r[k + 1], r[k]);
  }
  for (const [s, paint] of [[cloth, [SURF.ripstop, SHELL]], [hide, [SURF.leather, HIDE]], [bare, [SURF.skin, FLESH]], [knit, [SURF.webbing, KNIT]], [welt, [SURF.leather, WELT]]] as [Part, Paint][]) {
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(s.nor, 3)); o.setIndex(s.idx); d.put(o, paint, null, { shade: true });
  }
}

function glove(device: boolean): THREE.BufferGeometry {
  const d = new Dress(), up = (p: V3) => slope(...p); tailor(d);

  BENT.forEach((_, i) => {
    const digit = DIGITS[i], bar = (k: number, a: number, b: number, wide: number, h: number, paint: Paint, n = 6) => d.put(patch(n, 4, (u, v) => round(i, k, lerp(a, b, v), (u * 2 - 1) * wide), h, { only: i, rim: 0.12 }), paint, null, { out: up, shade: true });
    // Moulded guards on the bones, soft pleats over the joints
    if (i) bar(0, 0.4, 0.8, 0.85, 0.0021, [SURF.polymer, GUARD]);
    bar(1, i ? 0.32 : 0.2, i ? 0.74 : 0.72, 0.8, 0.0018, [SURF.polymer, GUARD]);
    for (let j = 0; j < 3; j++) d.put(patch(7, 2, (u, v) => round(i, 1, (-0.0045 + j * 0.0042 + v * 0.0034) / digit.len[1], (u * 2 - 1) * 1.05), 0.0014, { only: i, rim: 0.2 }), [SURF.leather, KNIT], null, { out: up, shade: true });
    // Rolled hem where the glove ends, or the welt round a leather fingertip
    d.put(patch(16, 3, (u, v) => round(i, 2, 0.02 + v * 0.16, u * Math.PI * 2), (_u, v) => 0.0009 + 0.0007 * Math.sin(v * Math.PI), { only: i, ring: true }), [SURF.leather, digit.bare ? KNIT : PAD], null, { out: up, shade: true });
    if (digit.bare) d.put(patch(7, 6, (u, v) => round(i, 2, 0.5 + v * 0.72, (u * 2 - 1) * (0.82 - 0.25 * v * v)), 0.0005, { only: i, rim: 0.1 }), [NAIL, 0xe0b8a0], null, { out: up });
  });

  // Knuckle guard: one moulded piece with a boss over every knuckle
  const heads = DIGITS.slice(1).map((g) => g.at), line = (u: number): V3 => { const s = clamp(u * 3.5 - 0.25, -0.25, 3.25), a = Math.min(2, Math.max(0, Math.floor(s))), t = s - a; return [0, 1, 2].map((k) => heads[a][k] + (heads[a + 1][k] - heads[a][k]) * t) as V3; };
  const boss = (u: number) => { const s = u * 3.5 - 0.25, f = s - Math.round(s); return Math.exp(-f * f * 14); };
  d.put(patch(30, 9, (u, v) => { const p = line(u); return [p[0], p[1] + 0.016, p[2] + lerp(0.017, -0.010, v)]; }, (u, v) => 0.0021 + 0.0026 * boss(u) * smooth(0.0, 0.5, v) * smooth(1.05, 0.75, v), { rim: 0.07 }), [SURF.polymer, GUARD], null, { out: up, shade: true });
  // Two raised tapes of leather from the wrist to the guard, and the seam of the thumb
  for (const [x0, x1] of [[-0.019, -0.026], [0.017, 0.0245]]) d.put(patch(3, 9, (u, v) => [lerp(x0, x1, v) + (u - 0.5) * 0.0055, 0.018, lerp(-0.012, -0.066, v)], 0.0011, { rim: 0.12 }), [SURF.leather, HIDE], null, { out: up, shade: true });
  // Padded heel, for landing on hands
  d.put(patch(6, 7, (u, v) => [0.0185 + (u - 0.5) * 0.02, -0.026, lerp(-0.014, -0.058, v)], 0.002, { rim: 0.12 }), [SURF.leather, PAD], null, { out: up, shade: true });
  d.put(patch(6, 6, (u, v) => [lerp(-0.012, -0.03, v) + (u - 0.5) * 0.018, -0.03, lerp(-0.016, -0.046, v)], 0.0018, { rim: 0.12 }), [SURF.leather, PAD], null, { out: up, shade: true });

  // Rolled hem where the glove meets the knit cuff, then a strap with a buckle
  d.put(patch(34, 3, (u, v) => [Math.cos(u * Math.PI * 2) * 0.034, Math.sin(u * Math.PI * 2) * 0.024, -0.0078 + v * 0.0072], (_u, v) => 0.0009 + 0.0009 * Math.sin(v * Math.PI), { ring: true, rim: 0.1 }), [SURF.leather, WELT], null, { out: up });
  d.put(patch(36, 3, (u, v) => [Math.cos(u * Math.PI * 2) * 0.034, Math.sin(u * Math.PI * 2) * 0.024, 0.0055 + v * 0.0185], 0.0024, { ring: true, rim: 0.08 }), [SURF.webbing, 0x3a424f], null, { out: up });
  d.put(patch(8, 3, (u, v) => [lerp(-0.004, 0.026, u), 0.026, 0.0075 + v * 0.0145], 0.0044, { rim: 0.08 }), [SURF.webbing, 0x566173], null, { out: up });
  d.box([SURF.alu, 0x9aa3b0], HAND, -0.0085, 0.0252, 0.0148, 0.0135, 0.0034, 0.0225, 0.0012); d.box([SURF.polymer, 0x1a1d23], HAND, -0.0085, 0.0258, 0.0148, 0.0062, 0.0034, 0.0165, 0.0008); d.box([SURF.alu, 0x9aa3b0], HAND, -0.0085, 0.0264, 0.0148, 0.0022, 0.003, 0.0185, 0.0008);

  // Sleeve: turned-in hem, a stitched cuff, folds pushed up behind it. Fine on the left, which is always in view
  const fine = device && !DETAIL.lite, zs = [0.056, 0.04, 0.0368, 0.0362, 0.0372, 0.0395, 0.044, 0.0485, 0.0498, 0.0508]; for (let z = 0.053; z < 0.33; z += z < 0.145 ? 0.0046 : fine ? 0.0033 : 0.0068) zs.push(z);
  const inner = [-0.0045, -0.0042, -0.003, -0.0008, 0.0009, 0.0014, 0.0014, 0.0014, 0.0008, 0], out = (p: V3): V3 => [p[0], p[1], 0];
  // Two panels, the darker one on the inside of the arm. One surface for both: between two, the shader would draw a third along the seam
  const SEAM = [-1.42, 1.5], turns = [...Array.from({ length: fine ? 32 : 18 }, (_, i, l = fine ? 32 : 18) => SEAM[1] - Math.PI * 2 + ((SEAM[0] - SEAM[1] + Math.PI * 2) * i) / l), ...Array.from({ length: 10 }, (_, i, l = 10) => SEAM[0] + ((SEAM[1] - SEAM[0]) * i) / l)], n = turns.length;
  const rows = zs.map((z, i) => turns.map((a) => cloth(z, a, inner[i] ?? 0))), shell = new THREE.Color(JACKET), worn = new THREE.Color(0x7c8590), damp = new THREE.Color(0x2f3947), tough = new THREE.Color(0x2c323c);
  const dye = (p: V3): Paint => { // Rubbed pale on the folds, dark in the creases, never one flat colour
    const a = Math.atan2(p[1], p[0]), h = crease(p[2], a), under = a > SEAM[0] + 0.02 && a < SEAM[1] - 0.02 && p[2] > 0.05, blot = 0.5 + 0.25 * Math.sin(p[2] * 53 + a * 1.7) + 0.25 * Math.sin(p[2] * 21 - a * 3.1 + 2), c = (under ? tough : shell).clone();
    return [SURF.ripstop, c.lerp(worn, clamp(h * 105 + 0.1 * blot - 0.06, 0, under ? 0.2 : 0.46)).lerp(damp, clamp(-h * 260, 0, 0.6) + 0.22 * blot * smooth(0.2, 0.33, p[2]))];
  };
  d.put(grid(rows, { ring: true }), dye, FORE, { out, dim: (i) => { const r = Math.floor(i / n); return r < 3 ? 0.25 : clamp(1 + crease(zs[r], turns[i % n]) * (crease(zs[r], turns[i % n]) < 0 ? 190 : 60), 0.42, 1.14); } });
  /** A strip of something sewn to the sleeve, from z to z and angle to angle. */
  const sewn = (z0: number, z1: number, a0: number, a1: number, h: number, paint: Paint, nu = 28, ring = true) => {
    const vs = [0, 0.06, 0.3, 0.7, 0.94, 1], us = ring ? Array.from({ length: nu }, (_, i) => i / nu) : [0, 0.03, ...Array.from({ length: nu }, (_, i) => 0.06 + (0.88 * i) / (nu - 1)), 0.97, 1];
    d.put(grid(vs.map((v, i) => us.map((u, j) => cloth(lerp(z0, z1, v), lerp(a0, a1, u), i === 0 || i === 5 || (!ring && (j === 0 || j === us.length - 1)) ? -0.001 : h))), { ring }), paint, FORE, { out });
  };
  const all = Math.PI * 2, stitch = (z: number, h: number, every: number, color: number) => { const thread: number[][] = []; for (let i = 0; i < every; i++) { const a = (i / every) * all; if (Math.sin(a) < -0.55) continue; const [x, y] = cloth(z, a, h); thread.push([x, y, z, Math.atan2(y, x)]); } d.put(threads(thread), [SURF.cloth, color], FORE); };
  stitch(0.0415, 0.0016, 44, THREAD); stitch(0.0465, 0.0016, 44, THREAD);
  // The courier's band
  sewn(0.114, 0.142, 0, all, 0.0018, [SURF.webbing, BAND], 40); stitch(0.1165, 0.0019, 46, 0x4a3510); stitch(0.1395, 0.0019, 46, 0x4a3510);
  /** A ribbon along the arm: `cut` is its section as [metres sideways, height]. */
  const ribbon = (z0: number, z1: number, at: (z: number) => number, cut: P2[], paint: Paint, step = fine ? 0.0033 : 0.0068) => {
    const m = Math.round((z1 - z0) / step), line = Array.from({ length: m + 1 }, (_, i) => z0 + ((z1 - z0) * i) / m);
    d.put(grid(line.map((z) => { const a = at(z), r = Math.hypot(...(cloth(z, a).slice(0, 2) as P2)); return cut.map(([x, h]) => cloth(z, a + x / r, h)); })), paint, FORE, { out });
  };
  // The seam in view has a pale piping that catches the light, and a row of stitches beside it
  const pipe: P2[] = [[-0.0056, -0.0006], [-0.005, 0.0011], [-0.0013, 0.0012], [-0.0008, 0.0026], [0.0008, 0.0026], [0.0014, 0.0008], [0.0022, -0.0008]];
  { const a = SEAM[0]; ribbon(0.144, 0.33, () => a, pipe, [SURF.ripstop, 0x46515f]); ribbon(0.146, 0.33, () => a, [[-0.0009, 0.002], [-0.0005, 0.0031], [0.0005, 0.0031], [0.0009, 0.002]], [SURF.satin, 0x9aa2ac]); d.put(sewing((t) => [0.147 + t * 0.18, a - 0.075], 0.0052, 0.0014), [SURF.cloth, 0x8e97a4], FORE); }
  if (device) { pocket(); wristScreen(d, sewn); }
  return d.finish();

  /** Pocket on the left forearm: two lips, a zip between them, stitched all round, the slider pulled up to the band. */
  function pocket() {
    const [y0, y1] = ZIP, zip = (z: number, side: number, r = 0.046) => zipAt(z) + side / r;
    ribbon(y0, y1, zipAt, [[-0.005, 0.0004], [-0.0045, 0.0012], [0.0045, 0.0012], [0.005, 0.0004]], [SURF.webbing, 0x14171c]);
    for (const e of [-1, 1]) { ribbon(y0 - 0.004, y1, (z) => zip(z, e * 0.0056), [[-0.0032, -0.0008], [-0.0024, 0.0019], [0, 0.0029], [0.0024, 0.0019], [0.0032, -0.0008]], [SURF.ripstop, 0x465263]); d.put(sewing((t) => [y0 - 0.004 + t * (y1 - y0 + 0.004), zip(y0 + t * (y1 - y0), e * 0.0118)], 0.0046, 0.0005), [SURF.cloth, 0x98a1ad], FORE); }
    d.put(threads(Array.from({ length: Math.round((y1 - y0) / 0.0026) }, (_, i) => { const z = y0 + 0.004 + i * 0.0026, a = zipAt(z), [x, y] = cloth(z, a, 0.0014); return [x, y, z, Math.atan2(y, x)]; })), [SURF.alu, 0x8d95a1], FORE);
    { const z = y0 + 0.005, a = zipAt(z), [x, y] = cloth(z, a, 0.0036), rz = Math.atan2(y, x) - Math.PI / 2, [px, py] = cloth(z + 0.016, zip(z + 0.016, 0.001), 0.0042), pz = Math.atan2(py, px) - Math.PI / 2; // Slider, its loop and a cord to pull
      d.box([SURF.satin, 0x59606b], FORE, x, y, z, 0.0082, 0.0034, 0.0105, 0.0012, { rz }); d.box([SURF.satin, 0x59606b], FORE, (x + px) / 2, (y + py) / 2, z + 0.007, 0.0044, 0.0016, 0.009, 0.0007, { rz }); d.box([SURF.webbing, BAND], FORE, px, py, z + 0.0205, 0.0054, 0.0028, 0.021, 0.0012, { rz: pz, ry: 0.12 }); }
    sewn(y0 - 0.0075, y0 + 0.0005, zipAt(y0) - 0.26, zipAt(y0) + 0.26, 0.0026, [SURF.leather, 0x2a2f38], 6, false); // Tab over the end of the zip
  }
}

/** Small terminal on the left wrist: a departure board, amber on black. */
function wristScreen(d: Dress, sewn: (z0: number, z1: number, a0: number, a1: number, h: number, paint: Paint) => void) {
  const y = 0.0345, z = 0.081; sewn(0.071, 0.091, 0, Math.PI * 2, 0.0026, [SURF.webbing, 0x2f3641]);
  d.box([SURF.rubber, 0x23272f], FORE, 0, y + 0.002, z, 0.047, 0.009, 0.041, 0.0035); d.box([SURF.alu, 0x8b94a3], FORE, 0, y + 0.0078, z, 0.0435, 0.0052, 0.0375, 0.0022); d.box([SURF.glass, 0x06070a], FORE, 0, y + 0.0098, z, 0.037, 0.0024, 0.0305, 0.001);
  for (const e of [-1, 1]) { d.box([SURF.rubber, 0x1c2027], FORE, e * 0.0185, y + 0.0062, z - 0.0205, 0.006, 0.006, 0.004, 0.001); d.box([SURF.alu, 0xaab2bf], FORE, e * 0.0222, y + 0.0074, z + 0.008, 0.0018, 0.0034, 0.008, 0.0006); }
  const lamp: Paint = [SURF.glow, hdr('#ffb52e', 0.85)], faint: Paint = [SURF.glow, hdr('#ffb52e', 0.34)];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) if ((r * 3 + c) % 7 !== 5) d.box(r ? faint : lamp, FORE, -0.0105 + c * 0.0098 + (c === 2 ? 0.001 : 0), y + 0.0111, z - 0.0105 + r * 0.0068, c === 1 ? 0.0088 : 0.0064, 0.0003, 0.0032, 0.0001);
}

/**
 * The same hand without a glove, for somebody seen from outside: skin paler in the palm, redder over the knuckles and at
 * the fingertips, a crease at every joint, and nails. One shape for both sides, shared by everybody.
 */
export function bareHand(skin: THREE.ColorRepresentation): THREE.BufferGeometry {
  if (naked) return naked;
  const d = new Dress(), g = surface(hand, [-0.108, -0.086, -0.172], [0.054, 0.032, 0.05], DETAIL.lite ? 0.0058 : 0.0043), p = g.attributes.position, nor: number[] = [], up = (q: V3) => slope(...q), c = new THREE.Color(skin), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) nor.push(...slope(p.getX(i), p.getY(i), p.getZ(i))); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const tone = (a: V3, n: V3): Paint => {
    const { back, digit } = covering(a), top = back.x * n[0] + back.y * n[1] + back.z * n[2]; let red = 0, fold = 0;
    if (digit >= 0) {
      const b = BENT[digit], P = V(a);
      for (let k = digit ? 0 : 1; k < 3; k++) { const s = P.clone().sub(b.at[k]).dot(b.dir[k]); red += Math.exp(-((s / 0.0085) ** 2)) * (k ? 0.75 : 0.9) * smooth(-0.1, 0.7, top); if (k) fold += Math.exp(-((s / 0.0024) ** 2)) * (top < 0 ? 0.3 : 0.16); }
      red += smooth(0.45, 1, P.sub(b.at[2]).dot(b.dir[2]) / DIGITS[digit].len[2]) * 0.6;
    }
    t.copy(c).multiplyScalar(lerp(1.05, 0.97, smooth(-0.5, 0.5, top)) * (1 - Math.min(0.4, fold))); red = Math.min(1, red + smooth(0.1, -0.7, top) * 0.35); t.g *= 1 - 0.16 * red; t.b *= 1 - 0.18 * red;
    return [SURF.face, t.clone()];
  };
  d.put(g, tone, null, { shade: true });
  const nail = new THREE.Color(skin).lerp(new THREE.Color(0xf0c8bc), 0.55);
  BENT.forEach((_, i) => { d.put(patch(6, 6, (u, v) => round(i, 2, 0.42 + v * 0.62, (u * 2 - 1) * (0.8 - 0.22 * v * v)), 0.0005, { only: i, rim: 0.1 }), [NAIL, nail], null, { out: up }); });
  return (naked = d.finish());
}
let naked: THREE.BufferGeometry | null = null;

const made: Partial<Record<'left' | 'right', THREE.BufferGeometry>> = {};
const dressed = (side: 1 | -1) => (made[side < 0 ? 'left' : 'right'] ??= glove(side < 0));

// ---- Poses -----------------------------------------------------------------
/** How a hand is held: wrist, turn, and each digit. In mirrored space for the left hand. */
export interface Pose { at: THREE.Vector3; turn: THREE.Quaternion; digits: { frame: THREE.Quaternion; bend: V3 }[]; /** Where the elbow is, seen from the player's eyes. */ elbow: THREE.Vector3 }
/** Something to hold: rounded boxes in the space of the gun. `lean` turns a box about x. */
export interface Solid { at: V3; half: V3; lean?: number; r?: number }
export interface Hold {
  wrist: V3; /** Where the knuckles are from the wrist, and which way the back of the hand looks. */ fore: V3; back: V3;
  /** Fans the fingers out, first to little. */ fan?: [number, number, number, number];
  /** Digits put on an exact spot; the others close until they touch. */ tips?: Partial<Record<0 | 1 | 2 | 3 | 4, V3>>;
  /** Fingers that hold nothing stop here. */ most?: V3; thumb?: V3;
  /** Where the origin of the hand's group is meanwhile. */ from?: V3; elbow?: V3;
}

/** Finds the bend of every finger: they close joint by joint until they touch, so nothing is held by thin air or passes through the gun. */
export function grasp(side: 1 | -1, o: Hold, solids: Solid[]): Pose {
  const flip = (p: V3) => new THREE.Vector3(p[0] * side, p[1], p[2]), from = o.from ?? [0, 0, 0];
  const Z = flip(o.fore).normalize().negate(), X = flip(o.back).cross(Z).normalize(), Y = new THREE.Vector3().crossVectors(Z, X), turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)), wrist = flip(o.wrist);
  const inside = (p: THREE.Vector3) => { // Distance to the nearest solid, for a point of the hand
    const q = p.clone().applyQuaternion(turn).add(wrist); q.x *= side; let best = 1;
    for (const b of solids) {
      const x = Math.abs(q.x - b.at[0]), y0 = q.y - b.at[1], z0 = q.z - b.at[2], c = Math.cos(b.lean ?? 0), s = Math.sin(b.lean ?? 0), r = b.r ?? 0.006, y = Math.abs(y0 * c + z0 * s), z = Math.abs(-y0 * s + z0 * c), dx = x - b.half[0] + r, dy = y - b.half[1] + r, dz = z - b.half[2] + r;
      best = Math.min(best, Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dy, dz), 0) - r);
    }
    return best;
  };
  const clear = (i: number, at: THREE.Vector3[], k: number) => { let m = 1; for (let t = k ? 0.2 : 0.5; t <= 1.001; t += 0.2) m = Math.min(m, inside(at[k].clone().lerp(at[k + 1], t)) - lerp(DIGITS[i].r[k], DIGITS[i].r[k + 1], t) * 1.04); return m; };
  const digits = DIGITS.map((d, i) => {
    const fan = i ? d.yaw * 0.35 + (o.fan?.[i - 1] ?? 0) : 0, want = o.tips?.[i as 0];
    const goal = want && V(want).setX(want[0] * side).sub(wrist).applyQuaternion(turn.clone().invert());
    if (goal) { // Search: try small turns of each joint, keep what brings the pad of the finger closer
      const base = o.thumb ?? THUMB_TURN, x = i ? [fan, 0.5, 0.6] : [base[0], base[1], 0.25, 0.3], set = (v: number[]) => (i ? { frame: turned(v[0]), bend: [v[1], v[2], v[2] * 0.6] as V3 } : { frame: turned(v[0], v[1], base[2]), bend: [0, v[2], v[3]] as V3 });
      const cost = (v: number[]) => {
        const p = set(v), at = joints(d, p.frame, p.bend); let c = at[3].distanceToSquared(goal) * 9e3; for (let k = i ? 0 : 1; k < 3; k++) c += Math.min(0, clear(i, at, k)) ** 2 * 5e4;
        const [lo, hi] = i ? [[-0.5, -0.35, 0.05], [0.5, 1.5, 1.7]] : [[base[0] - 0.9, base[1] - 0.8, -0.2, -0.25], [base[0] + 0.9, base[1] + 0.8, 1.0, 1.2]];
        v.forEach((a, k) => { c += 40 * (Math.max(0, lo[k] - a) + Math.max(0, a - hi[k])) + (i ? 0.004 : 0.01) * (a - x0[k]) ** 2; }); return c;
      };
      const x0 = [...x]; let best = cost(x);
      for (let s = 0.3; s > 0.004; s *= 0.6) for (let again = 0; again < 8; again++) { const was = best; for (let k = 0; k < x.length; k++) for (const e of [-s, s]) { x[k] += e; const c = cost(x); if (c < best) best = c; else x[k] -= e; } if (was - best < 1e-7) break; }
      return set(x);
    }
    const frame = i ? turned(fan) : turned(...(o.thumb ?? THUMB_TURN)), most = i ? o.most ?? [1.45, 1.75, 1.1] : ([0, 0.7, 0.9] as V3), pace = i ? [1, 1.2, 0.75] : [0, 1, 1], bend: V3 = i ? [0.05, 0.12, 0.08] : [0, 0, 0.1];
    for (let free = 0, n = 0; free < 3 && n < 120; n++) {
      for (let k = free; k < 3; k++) bend[k] = Math.min(most[k], bend[k] + pace[k] * 0.03);
      const at = joints(d, frame, bend); for (let k = 2; k >= free; k--) if (clear(i, at, k) < 0) { free = k + 1; break; }
    }
    return { frame, bend };
  });
  return { at: wrist.sub(flip(from)), turn, digits, elbow: V(o.elbow ?? (side > 0 ? [0.27, -0.44, 0.04] : [-0.2, -0.46, 0.02])) };
}

/** The left hand with the first finger out, for pressing something. Its wrist is the origin, it points along -z. */
export function pointPose(): Pose {
  const o: Hold = { wrist: [0, 0, 0], fore: [0, 0, -1], back: [-0.35, 0.94, 0], most: [0.08, 0.14, 0.1], thumb: [0.35, -0.6, 0.6] }, out = grasp(-1, o, []), shut = grasp(-1, { ...o, most: [1.0, 1.35, 0.8] }, []);
  return { ...out, digits: out.digits.map((d, i) => (i > 1 ? shut.digits[i] : d)), elbow: new THREE.Vector3(-0.24, -0.4, 0.02) };
}

/** Bends the digits of a pose as a row of numbers says (`Fingers` in `acting.ts`). */
export function curl(pose: Pose, f: readonly number[]) {
  pose.digits.forEach((d, i) => {
    if (i) { const k = 1 + i * 4; d.frame.setFromEuler(E3.set(0, f[k], 0)); d.bend[0] = f[k + 1]; d.bend[1] = f[k + 2]; d.bend[2] = f[k + 3]; }
    else { d.frame.setFromEuler(E3.set(f[1], f[0], f[2])); d.bend[0] = 0; d.bend[1] = f[3]; d.bend[2] = f[4]; }
  });
}
/** A pose to be filled in by `curl`. */
export const idlePose = (): Pose => ({ at: new THREE.Vector3(), turn: new THREE.Quaternion(), digits: DIGITS.map(() => ({ frame: new THREE.Quaternion(), bend: [0, 0, 0] as V3 })), elbow: new THREE.Vector3() });

const E3 = new THREE.Euler(0, 0, 0, 'YXZ');
const Q = new THREE.Quaternion(), W = new THREE.Vector3(), BACK = new THREE.Vector3(0, 0, 1);

/** One arm from the elbow to the fingertips. `side` is 1 for the right and -1 for the left. */
export class Arm {
  /** Lives in the space of the gun, or of the group that carries the hand. */
  readonly root = new THREE.Group();
  private bones: THREE.Bone[] = [];
  /** Bends the trigger finger, 0 to 1. */
  squeeze = 0;
  /** Where the elbow of the present pose is, seen from the player's eyes. */
  readonly elbow = new THREE.Vector3();

  /** `shape` is the hand to use instead of the gloved one of the courier. */
  constructor(mat: THREE.Material, private side: 1 | -1, pose: Pose, shape?: THREE.BufferGeometry) {
    const { bones } = this; for (let i = 0; i < 17; i++) bones.push(new THREE.Bone());
    bones[HAND].add(bones[FORE]);
    BENT.forEach((b, i) => {
      const [f0, f1, f2] = [0, 1, 2].map((k) => bones[bone(i, k)]), d = DIGITS[i], bend = i ? REST : REST_THUMB;
      bones[HAND].add(f0); f0.add(f1); f1.add(f2); f0.position.set(...d.at); f1.position.z = -d.len[0]; f2.position.z = -d.len[1];
      f0.quaternion.copy(b.frame).multiply(Q.setFromAxisAngle(W.set(1, 0, 0), -bend[0])); f1.rotation.x = -bend[1]; f2.rotation.x = -bend[2];
    });
    bones[HAND].updateMatrixWorld(true);
    const mesh = new THREE.SkinnedMesh(shape ?? dressed(side), mat); mesh.frustumCulled = false; mesh.name = side < 0 ? 'left' : 'right';
    this.root.add(bones[HAND], mesh); this.root.scale.x = side; mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
    this.set(pose); this.reach(new THREE.Vector3(side * 0.2, -0.3, 0.42));
  }

  /** Takes a pose, or something between two. */
  set(a: Pose, b: Pose = a, t = 0) {
    const h = this.bones[HAND]; h.position.lerpVectors(a.at, b.at, t); h.quaternion.slerpQuaternions(a.turn, b.turn, t); this.elbow.lerpVectors(a.elbow, b.elbow, t);
    for (let i = 0; i < 5; i++) {
      const p = a.digits[i], q = b.digits[i], bend = (k: number) => lerp(p.bend[k], q.bend[k], t), pull = i === 1 ? this.squeeze : 0;
      this.bones[bone(i, 0)].quaternion.slerpQuaternions(p.frame, q.frame, t).multiply(Q.setFromAxisAngle(W.set(1, 0, 0), -bend(0)));
      this.bones[bone(i, 1)].rotation.x = -bend(1) - pull * 0.13; this.bones[bone(i, 2)].rotation.x = -bend(2) - pull * 0.1;
    }
  }

  /** The hand itself, for something it carries: moves with it, in hand space. */
  get palm(): THREE.Object3D { return this.bones[HAND]; }
  /** A point on the forearm `z` metres behind the wrist, in the space this arm lives in; `way` gets the direction to the elbow. */
  along(z: number, out: THREE.Vector3, way: THREE.Vector3) {
    const h = this.bones[HAND]; way.copy(BACK).applyQuaternion(this.bones[FORE].quaternion).applyQuaternion(h.quaternion);
    out.copy(h.position).addScaledVector(way, z); out.x *= this.side; way.x *= this.side; return out;
  }

  /** Turns the forearm towards the elbow, given in the space this arm lives in. A wrist only bends so far. */
  reach(elbow: THREE.Vector3) {
    const h = this.bones[HAND]; W.copy(elbow); W.x *= this.side; W.sub(h.position).applyQuaternion(Q.copy(h.quaternion).invert()).normalize();
    const a = Math.acos(clamp(W.z, -1, 1)); if (a > 0.95) { const k = Math.sin(0.95) / Math.max(1e-4, Math.hypot(W.x, W.y)); W.set(W.x * k, W.y * k, Math.cos(0.95)); }
    this.bones[FORE].quaternion.setFromUnitVectors(BACK, W);
  }
}
