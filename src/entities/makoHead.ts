import * as THREE from 'three';
import { DETAIL } from '../world/detail';
import { hdr, type Materials } from '../world/materials';
import { clamp, lerp, seeded, smooth } from '../world/random';
import { SURF, Sculpt, grid, outward, tube, type Ring, type Surf, type V3 } from '../world/sculpt';
import { cord, ringAt, skinOf } from './foeParts';

/**
 * The head of Paracetamol. The face is one sheet of skin with real openings for eyes and mouth. An expression says where
 * every point of the skin goes, so lips, lids, cheeks and brows pull at one another as on a real face.
 * The neck is at the origin, the face looks to -z. The eyeballs are balls of their own that turn.
 */
export const FACE = ['jaw', 'wide', 'round', 'press', 'smile', 'squint', 'blink', 'open', 'brow', 'quirk', 'worry', 'frown'] as const;
export type Face = Record<(typeof FACE)[number], number>;

export const SKIN = 0xcb9672;
const HAIR = 0x2b1d17, STRANDS: Surf = [0.58, 0, 0, 1.25];
const RAD = Math.PI / 180;

const HEAD: Ring[] = [[0.03, 0.022, 0.024, 0, -0.05], [0.036, 0.031, 0.038, 0, -0.0465], [0.046, 0.0395, 0.0505, 0, -0.038], [0.062, 0.0475, 0.066, 0, -0.0245], [0.085, 0.0560, 0.078, 0, -0.013], [0.11, 0.0628, 0.085, 0, -0.006], [0.14, 0.0686, 0.09, 0, -0.001], [0.17, 0.0715, 0.0935, 0, 0.003], [0.2, 0.073, 0.0965, 0, 0.006], [0.235, 0.0722, 0.0965, 0, 0.008], [0.262, 0.064, 0.086, 0, 0.011], [0.284, 0.043, 0.058, 0, 0.013], [0.2945, 0.01, 0.014, 0, 0.014]];
const skull = skinOf(HEAD, 2.08);

// ---- Skin -------------------------------------------------------------------
/** Height of the nose along its length, and half its width. */
const NOSE: [y: number, high: number, half: number][] = [[0.109, 0, 0.014], [0.1135, 0.0014, 0.015], [0.1165, 0.0058, 0.0165], [0.119, 0.0122, 0.018], [0.1225, 0.0172, 0.0185], [0.1265, 0.0186, 0.018], [0.132, 0.0172, 0.0166], [0.14, 0.0142, 0.0152], [0.15, 0.0108, 0.0142], [0.16, 0.0076, 0.0136], [0.17, 0.0045, 0.0136], [0.179, 0.0024, 0.014], [0.192, 0, 0.015]];
type Bump = [x: number, y: number, sx: number, sy: number, out: number];
const BUMPS: Bump[] = [
  [0.0128, 0.1212, 0.0046, 0.0050, 0.0066], [0, 0.1912, 0.011, 0.011, 0.0012], // Wings of the nose, between the brows
  [0.0312, 0.1695, 0.0180, 0.0125, -0.0118], [0.0140, 0.1720, 0.0052, 0.0100, -0.0042], [0.0275, 0.1925, 0.0200, 0.0078, 0.0036], [0.0500, 0.1880, 0.0100, 0.0090, 0.0016], // Sockets and brow
  [0.0470, 0.1455, 0.0165, 0.0125, 0.0050], [0.0465, 0.1080, 0.0140, 0.0180, -0.0046], [0.0660, 0.1880, 0.0120, 0.0240, -0.0026], [0.0240, 0.1500, 0.0100, 0.0080, 0.0012], // Cheekbones, cheeks, temples
  [0, 0.0890, 0.0260, 0.0200, 0.0044], [0, 0.1035, 0.0026, 0.0055, -0.0013], [0.0048, 0.1020, 0.0020, 0.0060, 0.0006], [0.0262, 0.1010, 0.0050, 0.0110, -0.0010], // Muzzle, the groove under the nose, the fold beside the mouth
  [0, 0.0686, 0.0150, 0.0042, -0.0036], [0, 0.0530, 0.0150, 0.0105, 0.0066], [0.0520, 0.0680, 0.0140, 0.0120, 0.0024], [0, 0.2250, 0.0400, 0.0220, 0.0022], // Chin, jaw, forehead
];
const LIPS = 0.0855, CORNER = 0.0238, EYE = 0.1688, INNER = 0.0172, WIDTH = 0.0274;
/** The middle of an eyeball, its size, and how far the lids stand off it. */
const BALL: V3 = [0.0315, 0.1693, -0.0752], ROUND = 0.0123, LID = 0.0014;
const bow = (x: number, half: number, p: number) => Math.max(0, 1 - (x / half) ** 2) ** p;
/** How far the skin stands off the plain skull, forwards. */
function relief(x: number, y: number): number {
  let d = 0; x = Math.abs(x); for (const [bx, by, sx, sy, out] of BUMPS) { const u = (x - bx) / sx, v = (y - by) / sy, q = u * u + v * v; if (q < 9) d += out * Math.exp(-q); }
  if (x < 0.019 && y > 0.109 && y < 0.192) { let i = 0; while (NOSE[i + 1][0] < y) i++; const [a, b] = [NOSE[i], NOSE[i + 1]], t = (y - a[0]) / (b[0] - a[0]); d += lerp(a[1], b[1], t) * bow(x, lerp(a[2], b[2], t), 2.1); }
  if (x < 0.026 && y > 0.068 && y < 0.104) d += 0.0040 * bow(x, 0.0250, 0.8) * Math.exp(-(((y - 0.0896) / 0.0040) ** 2)) + 0.0056 * bow(x, 0.0218, 0.9) * Math.exp(-(((y - 0.0792) / 0.0049) ** 2)) - 0.0022 * bow(x, 0.0262, 0.35) * Math.exp(-(((y - LIPS) / 0.0017) ** 2));
  if (x > INNER && x < INNER + WIDTH) d -= 0.0013 * Math.sin(((x - INNER) / WIDTH) * Math.PI) ** 0.5 * Math.exp(-(((y - 0.1768) / 0.0014) ** 2)); // Crease of the upper lid
  return d;
}
const near = (v: number, at: number, w: number) => Math.exp(-(((v - at) / w) ** 2));
/** How far the lids are open, at `s` from the inner corner to the outer. */
const upper = (s: number) => 0.0059 * Math.sin(Math.PI * s ** 0.86) ** 0.78, lower = (s: number) => 0.0040 * Math.sin(Math.PI * s ** 1.18) ** 0.9;
/** Which edge a point belongs to where the skin is open: 1 above, -1 below. `deep` is how far it is folded in behind the edge. */
interface Edge { side: 1 | -1; deep: number }

/** Where a point of the skin goes: `x`, `y` and `z` on the resting skull, with the expression `e`. */
function moved(x0: number, y0: number, z0: number, e: Face, edge: Edge | null, lift = 0): V3 {
  const sg = Math.sign(x0) || 1, x = Math.abs(x0), front = clamp(-z0 / 0.05, 0, 1); let X = x, Y = y0, Z = z0 - (relief(x, y0) + lift) * front;
  const right = sg > 0 ? 1 : 0;
  // Jaw: turns about a hinge by the ears. The corners of the mouth go part of the way
  const low = edge && y0 === LIPS ? edge.side < 0 : y0 < LIPS, c = Math.min(1, x / CORNER) ** 3, share = low ? lerp(lerp(1, 0.42, c), 1, smooth(LIPS, 0.066, y0)) : lerp(0, 0.42, c) * smooth(0.122, LIPS, y0) * smooth(0.075, 0.03, x), hold = share * smooth(0.02, -0.03, z0);
  if (hold > 0) { const a = e.jaw * 0.155 * hold, hy = 0.128, hz = 0.012, dy = Y - hy, dz = Z - hz, C = Math.cos(a), S = Math.sin(a); Y = hy + dy * C + dz * S; Z = hz + dz * C - dy * S; }
  // Lips
  const lips = near(y0, LIPS, 0.0125) * smooth(0.05, 0.02, x), at = near(x, CORNER, 0.013) * near(y0, LIPS, 0.015), mid = near(x, 0, 0.017) * near(y0, LIPS, 0.0085);
  X += e.wide * 0.0034 * at - e.round * 0.0078 * lips * Math.min(1, x / 0.018); Z += at * (e.wide * 0.0012 + e.smile * 0.0022) - e.round * 0.0062 * mid;
  Y += (low ? -1 : 1) * e.round * 0.0028 * mid; Z += e.press * 0.0026 * mid; Y += (low ? 1 : -1) * e.press * 0.0014 * mid * Math.min(1, Math.abs(y0 - LIPS) / 0.004);
  X += e.smile * (0.0052 * at + 0.0016 * near(x, 0.044, 0.014) * near(y0, 0.125, 0.018)); Y += e.smile * (0.0052 * at + 0.0008 * lips) - e.frown * 0.0016 * at - e.worry * 0.0012 * at;
  // Cheeks come up and out with a smile and when the eyes narrow; the fold beside the mouth deepens
  const cheek = near(x, 0.040, 0.0155) * near(y0, 0.137, 0.0155); Y += cheek * (e.smile * 0.0042 + e.squint * 0.0024); Z -= cheek * (e.smile * 0.0036 + e.squint * 0.0014) * front; Z += e.smile * 0.0017 * near(x, 0.0285, 0.0042) * near(y0, 0.107, 0.014) * front;
  // Brows. One can go up alone, the inner ends can rise by themselves
  const brow = smooth(0.176, 0.192, y0) * smooth(0.25, 0.2, y0) * smooth(0.075, 0.05, x), inner = near(x, 0.012, 0.0125);
  Y += brow * ((e.brow + e.quirk * right * 1.05 - e.quirk * (1 - right) * 0.12) * (0.0058 + 0.0014 * near(x, 0.034, 0.015)) + e.worry * (0.0062 * inner - 0.0016 * near(x, 0.046, 0.013)) - e.frown * (0.0046 * near(x, 0.017, 0.0165) - 0.0006));
  X -= brow * (e.frown * 0.0036 + e.worry * 0.0018) * near(x, 0.014, 0.011) * Math.min(1, x / 0.006); Z -= brow * e.frown * 0.0014 * near(x, 0.013, 0.009); Z += e.frown * 0.0014 * near(x, 0.0045, 0.0022) * near(y0, 0.19, 0.008);
  // Nose: wings widen a little with a smile
  X += e.smile * 0.0011 * near(x, 0.0135, 0.004) * near(y0, 0.121, 0.006);
  // Lids: the opening pushes the skin above and below it aside, and all of it slides over the eyeball
  const s = (x - INNER) / WIDTH;
  if (z0 < 0 && s > 0 && s < 1 && y0 > 0.150 && y0 < 0.190) {
    const lid = right ? e.quirk * 0.0007 : 0, down = lower(s) * (1 - 0.42 * e.squint - 0.22 * e.smile - 0.1 * e.blink + 0.12 * e.open), top = upper(s) * (1 - 0.13 * e.squint - 0.06 * e.smile) + Math.sin(Math.PI * s) * (e.open * 0.0017 + e.brow * 0.0005 + lid) - e.frown * 0.0014 * near(s, 0.3, 0.28) + e.worry * 0.0004 * (1 - s);
    const up = edge && y0 === EYE ? edge.side > 0 : y0 > EYE, tilt = (s - 0.42) * 0.0022;
    Y += up ? (lerp(top, 0.0004 - down, e.blink) + tilt) * clamp(1 - (y0 - EYE) / 0.0205, 0, 1) ** 1.55 : (tilt - down) * clamp(1 - (EYE - y0) / 0.0185, 0, 1) ** 1.7;
  }
  const bx = X - BALL[0], by = Y - BALL[1], R = ROUND + LID + lift * 0.6, q = bx * bx + by * by;
  if (z0 < 0 && q < R * R) { const zl = BALL[2] - Math.sqrt(R * R - q), h = Math.max(0.0026 - Math.abs(Z - zl), 0) / 0.0026; Z = Math.min(Z, zl) - h * h * 0.0026 * 0.25; }
  if (edge) { Z += edge.deep; if (y0 === LIPS) Y += edge.side * (edge.deep > 0.01 ? 0.0055 : 0); }
  return [sg * X, Y, Z];
}
/** Round the head in degrees from the middle of the face, positive to the right. */
const place = (t: number, y: number): V3 => skull(-90 + t, y, 0);
/** A point of the face by metres to the side. */
const turnTo = (x: number, y: number) => Math.sign(x) * Math.asin(Math.min(1, (Math.abs(x) / ringAt(HEAD, y)[0]) ** 1.1)) / RAD;
const on = (x: number, y: number, e: Face, lift = 0, edge: Edge | null = null): V3 => { const p = place(turnTo(x, y), y); return moved(p[0], y, p[2], e, edge, lift); };

const ROWS = [0.03, 0.033, 0.037, 0.042, 0.048, 0.054, 0.06, 0.0655, 0.0695, 0.073, 0.0758, 0.0783, 0.0808, 0.0833, LIPS, 0.0875, 0.0896, 0.0918, 0.0942, 0.0975, 0.101, 0.105, 0.109, 0.1125, 0.115, 0.117, 0.119, 0.121, 0.1235, 0.1265, 0.13, 0.1345, 0.1395, 0.1445, 0.1495, 0.154, 0.158, 0.1615, 0.1645, 0.1668, EYE, 0.1708, 0.1732, 0.1756, 0.178, 0.181, 0.1845, 0.1885, 0.193, 0.198, 0.2045, 0.213, 0.224, 0.238, 0.254, 0.27, 0.284, 0.2945];
/** Rows a phone does without. */
const SPARE = new Set([0.033, 0.042, 0.0695, 0.0758, 0.0896, 0.101, 0.109, 0.115, 0.119, 0.1235, 0.13, 0.1395, 0.1495, 0.158, 0.1645, 0.1732, 0.178, 0.1845, 0.193, 0.2045, 0.224, 0.254]);
const tone = new THREE.Color(SKIN);
/** Skin is never one colour. `x` and `y` on the resting face. */
function complexion(x: number, y: number, z: number): THREE.Color {
  const c = tone.clone(), a = Math.abs(x), spot = (px: number, py: number, sx: number, sy: number) => Math.exp(-(((a - px) / sx) ** 2) - ((y - py) / sy) ** 2); if (z > 0.02) return c;
  const top = LIPS + 0.0082 * bow(a, 0.0246, 0.75) - 0.0013 * near(a, 0, 0.0028), foot = LIPS - 0.0098 * bow(a, 0.0232, 0.62), lips = y >= LIPS ? smooth(top + 0.0009, top - 0.0009, y) : smooth(foot - 0.0011, foot + 0.0011, y);
  const red = spot(0.044, 0.138, 0.02, 0.016) * 0.34 + spot(0, 0.125, 0.012, 0.009) * 0.36 + spot(0, 0.055, 0.014, 0.01) * 0.12, dim = spot(0.0312, 0.1735, 0.017, 0.007) * 0.2 + spot(0.024, 0.157, 0.012, 0.005) * 0.13 + spot(0.0062, 0.1168, 0.0028, 0.0018) * 0.62 + spot(0, LIPS, 0.024, 0.0011) * 0.4;
  c.g *= 1 - red * 0.3; c.b *= 1 - red * 0.3; if (a < 0.026) c.lerp(new THREE.Color(0xa65f50), lips * (y > LIPS ? 0.82 : 0.68));
  return c.multiplyScalar((1 - dim) * (1 - 0.1 * smooth(0.06, 0.035, y)));
}

const range = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => f(i));
/** The part of the head that moves. Every shape in it keeps its number of points, whatever the expression. */
function face(s: Sculpt, e: Face) {
  const lite = DETAIL.lite, half = [...range(lite ? 16 : 26, (i) => i * (lite ? 2.9 : 1.75)), ...(lite ? [50, 58, 68, 80, 95, 113, 134, 157] : [48, 52, 56, 60, 64, 68, 72, 77, 82, 88, 95, 104, 113, 134, 157])], turns = [...half.slice(1).reverse().map((v) => -v), ...half, 180], ys = ROWS.filter((y) => !lite || !SPARE.has(y)), n = turns.length;
  const pos: number[] = [], cols: THREE.Color[] = [], idx: number[] = [], put = (p: V3, c: THREE.Color) => { pos.push(...p); cols.push(c); return cols.length - 1; };
  const dark = new THREE.Color(0x2a0b0b), wet = new THREE.Color(0x8c4a42);
  const line = (y: number, edge: Edge | null, paint?: THREE.Color, open?: (x: number) => boolean, same?: number[]) => turns.map((t, j) => { const p = place(t, y); return open && same && !open(Math.abs(p[0])) ? same[j] : put(moved(p[0], y, p[2], e, edge), paint && open!(Math.abs(p[0])) ? paint : complexion(p[0], y, p[2])); });
  /** Joins two rows, and leaves out what has shrunk to a line. */
  const join = (a: number[], b: number[]) => { for (let j = 0; j < n; j++) { const k = (j + 1) % n, [p, q, r, t] = [a[j], a[k], b[j], b[k]]; if (p !== r || q !== t) { if (p !== r) idx.push(p, r, q); if (q !== t) idx.push(q, r, t); } } };
  const mouth = (x: number) => x < CORNER, eye = (x: number) => x > INNER && x < INNER + WIDTH;
  let last: number[] | null = null;
  for (const y of ys) {
    if (y !== LIPS && y !== EYE) { const row = line(y, null); if (last) join(last, row); last = row; continue; }
    const open = y === LIPS ? mouth : eye, lo = line(y, { side: -1, deep: 0 }), hi = line(y, { side: 1, deep: 0 }, undefined, open, lo); join(last!, lo);
    if (y === LIPS) { const l1 = line(y, { side: -1, deep: 0.004 }, wet, open, lo), l2 = line(y, { side: -1, deep: 0.017 }, dark, open, lo), h2 = line(y, { side: 1, deep: 0.017 }, dark, open, lo), h1 = line(y, { side: 1, deep: 0.004 }, wet, open, lo); join(lo, l1); join(l1, l2); join(l2, h2); join(h2, h1); join(h1, hi); }
    else { const rim = new THREE.Color(0xb98272), l1 = line(y, { side: -1, deep: 0.0024 }, rim, open, lo), h1 = line(y, { side: 1, deep: 0.0024 }, rim.clone().multiplyScalar(0.55), open, lo); join(lo, l1); join(h1, hi); }
    last = hi;
  }
  for (const [row, y] of [[last!, 0.2955]] as const) { const m = put([0, y, 0.014], tone.clone()); for (let j = 0; j < n; j++) idx.push(row[j], m, row[(j + 1) % n]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  let k = 0; s.add(g, SURF.face, SKIN).tint((_x, _y, _z, q) => { q.copy(cols[idx[k++]]); });

  // Teeth and tongue: the upper row belongs to the skull, the lower one goes with the jaw
  const jaw = (p: V3): V3 => { const a = e.jaw * 0.155, dy = p[1] - 0.128, dz = p[2] - 0.012, C = Math.cos(a), S = Math.sin(a); return [p[0], 0.128 + dy * C + dz * S, 0.012 + dz * C - dy * S]; };
  for (const low of [false, true]) {
    const y0 = low ? 0.0745 : 0.0915, y1 = low ? 0.0800 : 0.0806, rows = [[y0, 0], [lerp(y0, y1, 0.6), -0.0006], [y1, 0.0004], [y1, 0.004]].map(([y, d]) => range(13, (i) => -1 + i / 6).map((u): V3 => { const p: V3 = [u * 0.0185, y, -0.0868 + (low ? 0.0016 : 0) + u * u * 0.0065 + d]; return low ? jaw(p) : p; }));
    s.add(outward(grid(rows), [0, 0.084, -0.05]), SURF.face, 0xd6cdc0, {}, 70).tint((x, _y, _z, q) => { q.multiplyScalar((1 - 0.35 * smooth(0.008, 0.018, Math.abs(x))) * (0.9 + 0.1 * Math.min(1, Math.abs(Math.sin((x * Math.PI) / 0.0078)) * 5))); });
  }
  s.add(new THREE.SphereGeometry(1, 10, 6).scale(0.0125, 0.0045, 0.014), SURF.face, 0x9c4a46, (() => { const [x, y, z] = jaw([0, 0.0775, -0.0755]); return { x, y, z }; })());

  for (const side of [-1, 1]) {
    // Lashes along the edge of the upper lid, and the small pink corner of the eye
    const lash = (u: number, out: number): V3 => { const p = on(side * (INNER + WIDTH * u), EYE, e, 0, { side: 1, deep: 0 }); return [p[0] + side * out * 0.25 * u, p[1] - 0.0003 + out * 0.25 * u, p[2] - 0.0005 - out]; }, us = range(9, (i) => 0.05 + (0.93 * i) / 8);
    s.add(outward(grid([us.map((u) => lash(u, 0)), us.map((u) => lash(u, 0.0006 + 0.0016 * Math.sin(u * 2.95) + 0)), us.map((u) => { const p = lash(u, 0.0004); p[1] += 0.0010; return p; })], { caps: false }), [side * BALL[0], EYE + 0.004, BALL[2]]), SURF.cloth, 0x120c0a, {}, 80);
    s.add(new THREE.SphereGeometry(0.0019, 8, 6), SURF.face, 0xb06a5e, { x: side * (INNER + 0.0013), y: 0.1678, z: BALL[2] - 0.0052 });
    // Brows: short hairs that lean outwards
    const many = lite ? 9 : 24, hair = seeded(side > 0 ? 5 : 9);
    for (let i = 0; i < many; i++) {
      const u = i / (many - 1), x = 0.0108 + u * 0.0385, y = 0.1915 + Math.sin(u * 2.45) * 0.0046 - u * 0.0014, lean = lerp(1.0, 1.52, u ** 0.6) - 0.22 + (hair() - 0.5) * 0.3, long = lerp(0.0092, 0.0090, u) * (lite ? 1.35 : 1), tall = lerp(0.72, 0.85, u);
      const pts = [-0.45, 0.1, 0.6].map((q) => on(side * (x + Math.sin(lean) * long * q), y + Math.cos(lean) * long * q * tall, e, 0.0007 + 0.0005 * (0.6 - Math.abs(q)))), thick = lerp(0.00165, 0.00115, u) * (lite ? 1.3 : 1);
      s.add(cord(pts, [thick * 0.7, thick, thick * 0.3], { seg: 4, smooth: 1, across: [0, 0, 1], flat: 0.45 }), SURF.cloth, 0x3a261b, {}, 80);
    }
  }
}

// ---- Eyeballs ---------------------------------------------------------------
let ball: THREE.BufferGeometry | null = null;
/** Looks to -z. White, a dark rim, an iris of fine threads, a pupil. */
function eyeball(): THREE.BufferGeometry {
  if (ball) return ball;
  const deg = [0.01, 5, 10.2, 11, 13, 18, 24, 27, 29.5, 32, 38, 48, 62, 80, 104], n = DETAIL.lite ? 14 : 30, s = new Sculpt(); s.exact = true;
  const rows = deg.map((d) => range(n, (j) => (j / n) * Math.PI * 2).map((a): V3 => { const r = ROUND * (d < 32 ? 1 + 0.024 * Math.cos((d / 32) * (Math.PI / 2)) : 1); return [Math.sin(d * RAD) * Math.cos(a) * r, Math.sin(d * RAD) * Math.sin(a) * r, -Math.cos(d * RAD) * r]; }));
  const white = new THREE.Color(0xc4beb8), rim = new THREE.Color(0x120a07), iris = new THREE.Color(0x4a2c18), warm = new THREE.Color(0x7a4c22), black = new THREE.Color(0x030303), pink = new THREE.Color(0xc48b80);
  s.add(outward(grid(rows, { ring: true }), [0, 0, 0]), SURF.eye, white, {}, 180).tint((x, y, z, q) => {
    const d = Math.atan2(Math.hypot(x, y), -z) / RAD, a = Math.atan2(y, x), thread = 0.78 + 0.3 * Math.abs(Math.sin(a * 11 + Math.sin(a * 5))) + 0.14 * Math.sin(a * 23);
    if (d < 10.6) q.copy(black); else if (d < 28.5) q.copy(warm).lerp(iris, smooth(12, 20, d)).multiplyScalar(thread * (1.25 - 0.5 * smooth(0, 0.004, y))).lerp(rim, smooth(22, 28.5, d) * 0.9); else q.copy(rim).lerp(white, smooth(28.8, 33, d)).lerp(pink, smooth(46, 78, d) * 0.7);
    q.multiplyScalar(1 - 0.42 * smooth(0.0012, 0.0062, y)); // In the shade of the upper lid
  });
  return (ball = s.merge());
}

// ---- Hair, ears, neck -------------------------------------------------------
function ear(s: Sculpt, e: number) {
  const n = 22, rings: [r: number, h: number][] = [[0.02, -0.0030], [0.2, -0.0036], [0.36, -0.0010], [0.5, 0.0042], [0.62, 0.0048], [0.74, 0.0022], [0.85, 0.0052], [0.94, 0.0068], [1, 0.0042], [0.97, 0.0004], [0.8, -0.006]];
  const rows = rings.map(([r, h]) => range(n, (j) => (j / n) * Math.PI * 2).map((a): V3 => {
    const c = Math.cos(a), k = Math.sin(a), w = c > 0 ? 0.0205 * (1 + 0.12 * k) : 0.0095, tall = k > 0 ? 0.031 : 0.0285, lobe = k < 0 ? 1 - 0.35 * smooth(0.55, 1, -k) * Math.abs(c) : 1, z = c * w * r * lobe, y = k * tall * r, soft = k < -0.6 ? 0.35 : 1, open = c < -0.3 ? 0.3 : 1;
    return [e * (0.0702 + h * soft * open + 0.34 * Math.max(0, z + 0.002)), 0.1565 + y + z * 0.12, 0.0135 + z - y * 0.16];
  }));
  s.add(outward(grid(rows, { ring: true }), [e * 0.05, 0.157, 0.014]), SURF.face, SKIN, {}, 80).tint((x, y, _z, q) => { const deep = smooth(0.074, 0.068, Math.abs(x)); q.multiplyScalar(1 - 0.35 * deep); q.g *= 0.93; q.b *= 0.9; void y; });
}
/** A broad flat lock through some points: it follows the curve of the head across its width, and is ridged as combed wet hair is. */
function lock(path: THREE.Vector3[], out: THREE.Vector3[], wide: number[], thick: number, ridges: number): THREE.BufferGeometry {
  const top = DETAIL.lite ? 5 : 3 * ridges + 1, rows = path.map((p, i) => {
    const t = path[Math.min(path.length - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).normalize(), up = out[i].clone().addScaledVector(t, -out[i].dot(t)).normalize(), side = t.clone().cross(up), w = wide[i], h = Math.min(thick, w * 0.7);
    const at = (u: number, lift: number) => p.clone().addScaledVector(side, u * w).addScaledVector(up, lift - (u * w) ** 2 / 0.15).toArray() as V3;
    return [...range(top, (j) => -1 + (2 * j) / (top - 1)).map((u) => at(u, h * Math.sqrt(Math.max(0, 1 - u * u)) ** 0.8 * (DETAIL.lite ? 1 : 0.8 + 0.24 * Math.cos(u * ridges * Math.PI)))), at(0.6, -0.002), at(-0.6, -0.002)];
  });
  return outward(grid(rows, { ring: true, caps: true }), path[path.length >> 1].toArray() as V3);
}
/** A guide hair: round the head in degrees from the face (positive to the right), height, how far off the skull. */
type Guide = [t: number, y: number, lift: number][];
/**
 * Parted on the right and combed back, damp, long to the nape. Between two guide hairs lie as many locks as are asked for.
 * On the right it is tucked behind the ear, on the left it falls over it and a strand has got away beside the cheek.
 */
function hair(s: Sculpt) {
  const r = seeded(11), deep = new THREE.Color(HAIR).multiplyScalar(0.55);
  // What lies under the locks
  const low = (d: number) => { const f = Math.abs(((d + 90 + 540) % 360) - 180); return f < 58 ? 0.2535 - 0.012 * (f / 58) ** 3 : f < 80 ? lerp(0.2415, 0.188, smooth(58, 80, f)) : f < 104 ? lerp(0.188, 0.19, smooth(80, 104, f)) : lerp(0.19, 0.05, smooth(104, 128, f)); }; // 0 is the front, over the ear, down to the nape
  s.add(outward(grid(range(9, (i) => i / 8).map((v) => range(44, (j) => (j / 44) * 360).map((a): V3 => { const y = lerp(0.2938, low(a), v ** 0.8), p = skull(a, y, v === 1 ? -0.0015 : 0.005 + 0.002 * Math.sin(v * 3)); return v === 0 ? [p[0], 0.2995, p[2]] : p; })), { ring: true, caps: true }), [0, 0.18, 0.01]), STRANDS, deep, {}, 80);
  // Below the widest part hair hangs and leaves the jaw and the neck alone
  const at = ([t, y, lift]: Guide[number]) => { const p = skull(t - 90, clamp(y, 0.11, 0.288), lift), k = 1 - 0.16 * smooth(0.11, 0.04, y); return new THREE.Vector3(p[0] * k, y < 0.11 ? y : y > 0.288 ? y : p[1], p[2] * k); };
  const strand = (g: Guide, wide: number, thick: number, ridges: number, tip = 0.55) => {
    const n = DETAIL.lite ? 7 : 13, path = new THREE.CatmullRomCurve3(g.map(at), false, 'centripetal').getPoints(n), out = path.map((p) => new THREE.Vector3(p.x, (p.y - 0.175) * 0.75, p.z - 0.006).normalize()), pale = 0.8 + r() * 0.45, phase = r() * 9;
    s.add(lock(path, out, path.map((_, i) => { const u = i / n; return wide * Math.min(1, 0.5 + u * 2.2) * (1 - smooth(tip, 1.02, u) * 0.9); }), thick, ridges), STRANDS, HAIR, {}, 100).tint((x, y, z, q) => { q.multiplyScalar(pale * (0.85 + 0.2 * Math.sin(x * 1500 + z * 1300 + phase) + 0.3 * smooth(0.06, 0.2, y))); });
  };
  const between = (a: Guide, b: Guide, many: number, wide: number, thick: number, o: { ends?: number; wild?: number; tip?: number } = {}) => { for (let i = 0; i < many; i++) { const u = i / (many - 1), odd = (i % 2) * 0.0028, w = o.wild ?? 1, shift = (r() - 0.5) * 5 * w, last = r() * (o.ends ?? 0.014); strand(a.map((p, k) => { const q = b[k], m = k / (a.length - 1); return [lerp(p[0], q[0], u) + shift * m, lerp(p[1], q[1], u) + last * m ** 3, lerp(p[2], q[2], u) + odd] as Guide[number]; }), wide * (0.85 + r() * 0.35), thick * (0.85 + r() * 0.3), 3, o.tip); } };
  for (const [many, off, end] of [[8, 0, 0.036], [7, 0.0032, 0.058]] as const) between([[118, 0.2905, 0.002 + off], [124, 0.272, 0.006 + off], [132, 0.23, 0.0075 + off], [140, 0.175, 0.0075 + off], [146, 0.115, 0.006 + off], [150, end, 0.002]], [[240, 0.2905, 0.002 + off], [236, 0.272, 0.006 + off], [230, 0.23, 0.0085 + off], [224, 0.175, 0.009 + off], [220, 0.115, 0.007 + off], [216, end, 0.003]], many, 0.0175, 0.005, { ends: 0.018, tip: 0.8 });
  between([[25, 0.263, -0.003], [44, 0.2535, 0.0085], [72, 0.228, 0.009], [98, 0.205, 0.0085], [122, 0.172, 0.0085], [136, 0.12, 0.007], [143, 0.062, 0.003]], [[70, 0.2925, -0.003], [82, 0.281, 0.009], [106, 0.256, 0.0105], [126, 0.215, 0.011], [140, 0.165, 0.0105], [148, 0.11, 0.008], [152, 0.05, 0.003]], 6, 0.0135, 0.0045, { wild: 0.5 });
  between([[14, 0.261, -0.003], [-16, 0.268, 0.0165], [-50, 0.243, 0.0165], [-78, 0.2, 0.0125], [-96, 0.148, 0.0095], [-106, 0.092, 0.006]], [[60, 0.2945, -0.003], [-95, 0.2875, 0.011], [-122, 0.256, 0.0145], [-134, 0.2, 0.0135], [-140, 0.13, 0.010], [-143, 0.055, 0.004]], 10, 0.0165, 0.0055, { wild: 0.7 });
  // Strands that got away
  strand([[12, 0.260, 0.006], [-12, 0.264, 0.021], [-38, 0.237, 0.0215], [-58, 0.195, 0.0205], [-66, 0.15, 0.0175], [-69, 0.112, 0.0165]], 0.0062, 0.0032, 2, 0.4); strand([[8, 0.2585, 0.006], [-10, 0.256, 0.0195], [-24, 0.232, 0.0185], [-31, 0.208, 0.0155]], 0.0036, 0.0022, 1, 0.3); strand([[46, 0.25, 0.007], [66, 0.222, 0.0085], [76, 0.18, 0.0075], [77, 0.142, 0.0055]], 0.0042, 0.0024, 1, 0.35);
}
function still(s: Sculpt) {
  s.add(tube([[-0.07, 0.062, 0.06, 0, 0.012], [0.0, 0.0535, 0.0545, 0, 0.01], [0.045, 0.051, 0.055, 0, 0.004], [0.085, 0.05, 0.056, 0, 0.004]], { seg: 20 }), SURF.face, SKIN, {}, 80).tint((_x, y, z, q) => { q.multiplyScalar(0.92 - 0.12 * smooth(0.02, 0.06, y) * (z < 0 ? 1 : 0)); });
  for (const e of [-1, 1]) { s.add(cord([[e * 0.044, 0.085, 0.028], [e * 0.034, 0.03, -0.018], [e * 0.016, -0.03, -0.043]], [0.006, 0.0078, 0.006], { seg: 7, smooth: 2 }), SURF.face, SKIN, {}, 80); ear(s, e); }
  hair(s);
  s.ball(SURF.chrome, 0xd8b45a, 0.0775, 0.1255, 0.0105, 0.0032, 0.0032, 0.0032, 8); // One small earring, on the side where the hair is tucked away
  for (const e of [-1, 1]) s.ball(SURF.glow, hdr('#fff4e2', 1), e * BALL[0] - 0.0026, BALL[1] + 0.0035, BALL[2] - Math.sqrt((ROUND * 1.018) ** 2 - 0.0026 ** 2 - 0.0035 ** 2), 0.001, 0.001, 0.0004, 6); // The lamp in the eyes. It must stay under a closed lid
}

// ---- Blending ---------------------------------------------------------------
/** Lets triangles share points that are the same in every expression: a fifth of the points, so a fifth of the work. */
function share(g: THREE.BufferGeometry) {
  const base = Object.values(g.attributes) as THREE.BufferAttribute[], extra = [...(g.morphAttributes.position ?? []), ...(g.morphAttributes.normal ?? [])] as THREE.BufferAttribute[], n = base[0].count, seen = new Map<string, number>(), first: number[] = [], idx: number[] = [], p = g.attributes.position, q = g.attributes.normal, c = g.attributes.color, jaw = g.morphAttributes.position![0], lid = g.morphAttributes.position![FACE.indexOf('blink')];
  const key = (i: number) => `${[p, jaw, lid].map((a) => `${Math.round(a.getX(i) * 1e5)},${Math.round(a.getY(i) * 1e5)},${Math.round(a.getZ(i) * 1e5)}`).join()},${[q, c].map((a) => `${Math.round(a.getX(i) * 60)},${Math.round(a.getY(i) * 60)},${Math.round(a.getZ(i) * 60)}`).join()}`;
  for (let i = 0; i < n; i++) { const k = key(i); let at = seen.get(k); if (at === undefined) { seen.set(k, (at = first.length)); first.push(i); } idx.push(at); }
  const pack = (a: THREE.BufferAttribute) => { const w = a.itemSize, to = new Float32Array(first.length * w); first.forEach((v, i) => { for (let e = 0; e < w; e++) to[i * w + e] = a.array[v * w + e]; }); return new THREE.BufferAttribute(to, w); };
  for (const [name, a] of Object.entries(g.attributes)) g.setAttribute(name, pack(a as THREE.BufferAttribute)); for (const k of ['position', 'normal'] as const) g.morphAttributes[k] = g.morphAttributes[k]!.map((a) => pack(a as THREE.BufferAttribute)); void extra; g.setIndex(idx);
}
let shapes: [THREE.BufferGeometry, THREE.BufferGeometry] | null = null;
/** The face with all its expressions, and everything on the head that keeps still. Shading is worked out once, for the resting face. */
function make(): [THREE.BufferGeometry, THREE.BufferGeometry] {
  if (shapes) return shapes;
  const shape = (only?: string) => { const s = new Sculpt(); s.exact = true; face(s, Object.fromEntries(FACE.map((n) => [n, n === only ? 1 : 0])) as Face); return s; }, rest = new Sculpt(); still(rest);
  const [geo, other] = Sculpt.together([shape(), rest], { strength: 0.46 }); geo.morphTargetsRelative = true;
  // The shade in the corners is worked out in steps of 4 mm: too coarse round the eyes, where it would leave smudges
  const bare = shape().merge(), was = bare.attributes.color.array, now = geo.attributes.color.array as Float32Array, p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const soft = 0.55 + 0.37 * smooth(-0.035, -0.055, p.getZ(i)) * smooth(0.04, 0.06, p.getY(i)); for (let e = 0; e < 3; e++) now[i * 3 + e] = Math.max(now[i * 3 + e], was[i * 3 + e] * soft); } bare.dispose();
  geo.morphAttributes.position = []; geo.morphAttributes.normal = [];
  for (const n of FACE) { const g = shape(n).merge(); for (const k of ['position', 'normal'] as const) { const a = g.attributes[k].array as Float32Array, b = geo.attributes[k].array as Float32Array; geo.morphAttributes[k]!.push(new THREE.Float32BufferAttribute(a.map((v, i) => v - b[i]), 3)); } g.dispose(); }
  share(geo); return (shapes = [geo, other]);
}

export class Head {
  readonly group = new THREE.Group();
  private skin: THREE.Mesh; private eyes: THREE.Mesh[];
  constructor(mats: Materials) {
    const [geo, other] = make(); this.skin = new THREE.Mesh(geo, mats.model); this.skin.updateMorphTargets(); this.skin.name = 'face'; this.skin.userData.noShadow = true; this.skin.receiveShadow = true; /* The lashes and lids would throw smudges on the face: one dot of the shadow is as big as they are */ const rest = new THREE.Mesh(other, mats.model); for (const m of [this.skin, rest]) m.matrixAutoUpdate = false;
    this.eyes = [-1, 1].map((e) => { const m = new THREE.Mesh(eyeball(), mats.model); m.position.set(e * BALL[0], BALL[1], BALL[2]); m.rotation.order = 'YXZ'; m.userData.noShadow = true; return m; });
    this.group.add(this.skin, rest, ...this.eyes); this.group.scale.set(1.045, 0.945, 1.02);
  }
  set(e: Face) { const w = this.skin.morphTargetInfluences!; FACE.forEach((n, i) => { w[i] = e[n]; }); }
  /** Turns both eyes: `right` and `up` in radians. Somebody close makes them turn towards each other by `near`. */
  gaze(right: number, up: number, near = 0) { this.eyes.forEach((m, i) => m.rotation.set(up, -right + (i ? 1 : -1) * near, 0)); }
}
