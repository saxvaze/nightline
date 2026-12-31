import { Land } from '../world/Land';
import { HIGH, TRUNKS } from '../world/cedarTree';
import type { Solid } from '../world/forge';
import { clamp, lerp, seeded, smooth } from '../world/random';
import { noise } from './mountainShape';

/**
 * The cedar wood as numbers. The player keeps to a trail along the western ridge and shoots down into the valley and
 * across it. Whoever is over there cannot come up. Metres, north is -z.
 */
export const BOUNDS = { minX: -80, maxX: 140, minZ: -240, maxZ: 40 };
/** Fine enough for a sunken path and the hummocks beside it. */
export const CELL = 1;
type P3 = readonly [x: number, z: number, y: number];

/** The path, from the platform to the ledge over the waterfall. */
export const TRAIL: readonly P3[] = [[0, 14, 4], [-8, 4, 5.6], [-9, -7, 8], [-2, -18, 10], [-15, -27, 10.8], [-31, -36, 12], [-48, -54, 13], [-51, -70, 12.4], [-45, -84, 11], [-36, -96, 9]];
/** The three places to shoot from: middle, how wide, height. */
export const HIDES = { cedar: { x: -2, z: -18, r: 5, y: 10 }, rock: { x: -48, z: -54, r: 5.4, y: 13 }, falls: { x: -36, z: -96, r: 4.8, y: 9 } } as const;
/** Wider places on the path, with something to stand behind. */
export const BAYS: readonly P3[] = [[-9.5, -3, 7.2], [-24, -32, 11.4], [-51, -67, 12.6]];
export const PLATFORM = { x0: -13, x1: 13, z0: 13.2, z1: 18.4, y: 4 }, RAILS = { z: 20.1, y: 2.62 };
/** The train at the platform: its side, and the middles of its two carriages. It looks east, down the line. */
export const TRAIN = { z: 18.62, wide: 3, cars: [-22, 0.2], nose: 11.3, end: 15.6 } as const;
/** The yard of the loggers down in the valley. */
export const LANDING = { x: 28, z: -84, r: 13, y: 0 };
/** `y` is the ground they stand on, `h` how far up the floor lies. */
export const TOWERS = [{ x: 52, z: -118, y: 3, h: 10 }, { x: 8, z: -150, y: 5, h: 10 }] as const;
export const DECK = { half: 1.55, rail: 1.02, roof: 2.75 } as const;
export const RELAY = { x: 18, z: -196, r: 10, y: 27 };
/** What the station listens with. Shoot them, and it is deaf. */
export const GLASSES: readonly (readonly [x: number, y: number, z: number])[] = [[11.6, 31.4, -189.4], [18, 34.2, -190.6], [24.4, 31.4, -189.4]];
/** The bridge with the signals over the line, far down the track. */
export const GANTRY = { x: 122, z: 20.1, y: 11.4 };
/** The stream: over the ledge, down, and through the valley to the east. */
export const STREAM: readonly P3[] = [[-79, -122, 14], [-58, -114, 11], [-44, -109, 8.6], [-37, -107, 7.6], [-29, -105.5, -1.3], [-14, -104, -1.6], [8, -103, -1.7], [38, -100, -1.8], [80, -92, -2], [140, -88, -2.2]];
export const FALL = { x: -33, z: -106.4 };

/** Metres from a line between two points, and how far along it is. */
const near = (x: number, z: number, a: P3, b: P3) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return { d: Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t }; };
export const streamAt = (x: number, z: number) => { let d = 1e9, y = 0; for (let i = 1; i < STREAM.length; i++) { const q = near(x, z, STREAM[i - 1], STREAM[i]); if (q.d < d) { d = q.d; y = lerp(STREAM[i - 1][2], STREAM[i][2], q.t); } } return { d, y }; };
export const trailAt = (x: number, z: number) => { let d = 1e9; for (let i = 1; i < TRAIL.length; i++) d = Math.min(d, near(x, z, TRAIL[i - 1], TRAIL[i]).d); return d; };

/** Lies between two points at the height of both, flat for `r` metres on each side. Everything else is drawn between these. */
type Lie = { a: P3; b: P3; r: number };
const dot = (x: number, z: number, y: number, r: number): Lie => ({ a: [x, z, y], b: [x + 0.01, z, y], r }), way = (pts: readonly P3[], r: number): Lie[] => pts.slice(1).map((b, i) => ({ a: pts[i], b, r }));
/** Where people walk: these are exact. */
const FLAT: Lie[] = [...way(TRAIL, 2.7), ...Object.values(HIDES).map((h) => dot(h.x, h.z, h.y, h.r)), ...BAYS.map(([x, z, y]) => dot(x, z, y, 3.6)), { a: [-13, 14.9, 3.78], b: [13, 14.9, 3.78], r: 2.4 }, dot(LANDING.x, LANDING.z, 0, LANDING.r), ...TOWERS.map((t) => dot(t.x, t.z, t.y, 5)), dot(RELAY.x, RELAY.z, RELAY.y, RELAY.r)];
const LIES: Lie[] = [...FLAT, { a: [-120, 20.1, 2.5], b: [260, 20.1, 2.5], r: 2.3 }, ...way(STREAM.map(([x, z, y]) => [x, z, y - 0.5] as const), 1.7),
  // The slopes over the path, the hill behind the train, the cliff with the ground at its foot, the far hills
  { a: [-86, -140, 34], b: [-84, 6, 30], r: 7 }, { a: [-60, -20, 21], b: [-26, 2, 16], r: 2 }, { a: [-100, 48, 15], b: [150, 48, 13], r: 4 },
  { a: [-26, -176, 8], b: [62, -177, 6.5], r: 5 }, { a: [-20, -222, 33], b: [60, -226, 31], r: 10 }, dot(-56, -168, 24, 9), dot(112, -190, 27, 16),
  { a: [14, -52, 0.6], b: [66, -66, 0.2], r: 7 }, { a: [52, -8, 2.4], b: [118, -10, 2.2], r: 7 }, { a: [104, -50, 3], b: [116, -130, 6], r: 8 }, dot(32, -128, 2.2, 6), dot(-18, -128, 5, 5), { a: [10, -30, 3.4], b: [22, -4, 3.2], r: 3 },
  // Beyond the map: hills all round
  { a: [-190, -260, 74], b: [-190, 160, 62], r: 24 }, { a: [-160, -370, 86], b: [260, -380, 78], r: 26 }, { a: [270, -330, 70], b: [290, -120, 52], r: 26 }, { a: [270, 60, 40], b: [270, 160, 60], r: 20 }, { a: [-160, 150, 60], b: [260, 160, 56], r: 26 }];

/** How high the ground is, anywhere. */
export function heightAt(x: number, z: number): number {
  let sum = 0, all = 0, flat = 1e9; const n = FLAT.length;
  LIES.forEach((l, i) => { const q = near(x, z, l.a, l.b), d = Math.max(0, q.d - l.r), w = 1 / (d + 0.25) ** 3; sum += w * lerp(l.a[2], l.b[2], q.t); all += w; if (i < n + 1 + STREAM.length - 1) flat = Math.min(flat, d); });
  const rough = smooth(0.5, 11, flat), far = smooth(20, 90, flat); return sum / all + trodden(x, z) + rough * (noise(x * 0.62 + 11, z * 0.62) - 0.5) * 0.34 + rough * ((noise(x * 0.09 + 40, z * 0.09) - 0.5) * 2.6 + (noise(x * 0.27, z * 0.27 + 7) - 0.5) * 0.8) + far * (noise(x * 0.021, z * 0.021 + 3) - 0.4) * 30;
}
/** What feet and rain have made of the path: it dips and rises, lies lower than the wood, and has a bank on either side. Level at the hides and at the platform. */
function trodden(x: number, z: number): number {
  if (z > 11.5 || z < -106 || x > 12 || x < -64) return 0; const d = trailAt(x, z); if (d > 9) return 0;
  let k = smooth(11.5, 7.5, z); for (const h of Object.values(HIDES)) k *= smooth(h.r - 0.6, h.r + 2.2, Math.hypot(x - h.x, z - h.z)); if (!k) return 0;
  const roll = (noise(x * 0.21 + 3, z * 0.21) - 0.5) * 0.62 + (noise(x * 0.55, z * 0.55 + 8) - 0.5) * 0.13, bank = smooth(1.2, 2.4, d) * smooth(5.4, 2.9, d) * (0.10 + 0.26 * noise(x * 0.33 + 20, z * 0.33));
  return k * (roll * smooth(9, 5, d) - 0.17 * smooth(2.1, 0.7, d) + bank);
}
/** Tussocks, stones under the moss, prints: only drawn, because nobody feels them. Added to the height wherever something is put on the ground close to the path. */
export function tinyAt(x: number, z: number): number { if (z > PLATFORM.z0 - 1.6 && Math.abs(x) < 15) return 0; const on = 0.4 + 0.6 * smooth(0.8, 2.2, trailAt(x, z)); return on * ((noise(x * 1.7 + 5, z * 1.7) - 0.5) * 0.085 + (noise(x * 4.1, z * 4.1 + 31) - 0.5) * 0.05); }

/** Clearings the player only sees through the scope; grass stands round them too. */
const CLEARINGS = [LANDING, RELAY, ...TOWERS.map((t) => ({ x: t.x, z: t.z, r: 4.4 }))];
/** How thick plants stand, 0 to 1. `kind` 0 is short grass, 1 long grass with seed heads, 2 dwarf bamboo. */
export function grassAt(x: number, z: number, kind = 0): number {
  if (streamAt(x, z).d < 2 + kind * 0.6 || Math.abs(z - RAILS.z) < 3.4 || (z > PLATFORM.z0 - 0.9 && x > PLATFORM.x0 - 1 && x < PLATFORM.x1 + 1)) return 0;
  const d = trailAt(x, z), n = noise(x * 0.19 + kind * 17, z * 0.19 + 4) * 0.65 + noise(x * 0.53 + 9, z * 0.53 + kind * 5) * 0.35; let k = 0;
  if (kind === 0) k = smooth(0.95, 1.9, d) * smooth(18, 11, d) * smooth(0.20, 0.46, n);
  else k = smooth(2.1, 3.2, d) * smooth(18, 11, d) * smooth(kind === 1 ? 0.46 : 0.52, kind === 1 ? 0.62 : 0.64, n);
  for (const h of Object.values(HIDES)) { const q = Math.hypot(x - h.x, z - h.z); if (kind) k *= smooth(h.r + 1.8, h.r + 4, q); else if (q < h.r) k = Math.max(k, 0.6 * smooth(h.r * 0.45, h.r * 0.95, q)); }
  for (const c of CLEARINGS) { const q = Math.hypot(x - c.x, z - c.z) - c.r; if (kind < 2 && q > -0.8 && q < 7) k = Math.max(k, (kind ? 0.25 : 0.55) * smooth(-0.8, 0.6, q) * smooth(7, 3, q) * smooth(0.25, 0.5, n)); }
  return k;
}
export const makeLand = () => new Land(BOUNDS, CELL, heightAt);

/** Metres inside the ground people may walk on; below zero outside. The path is one piece; the others are for whoever stands there. */
export function insideAt(x: number, z: number): number {
  let d = 2.5 - trailAt(x, z); for (const h of Object.values(HIDES)) d = Math.max(d, h.r - 0.3 - Math.hypot(x - h.x, z - h.z)); for (const [a, b] of BAYS) d = Math.max(d, 3.5 - Math.hypot(x - a, z - b));
  d = Math.max(d, Math.min(x - PLATFORM.x0, PLATFORM.x1 - x, z - PLATFORM.z0 + 0.6, PLATFORM.z1 - z));
  d = Math.max(d, LANDING.r - 0.5 - Math.hypot(x - LANDING.x, z - LANDING.z), RELAY.r - 0.9 - Math.hypot(x - RELAY.x, z - RELAY.z)); for (const t of TOWERS) d = Math.max(d, 4.8 - Math.hypot(x - t.x, z - t.z)); return d;
}
/** Out of the trees: from here the player sees the valley, and the valley sees the player. */
export const openAt = (x: number, z: number) => Object.values(HIDES).some((h) => Math.hypot(x - h.x, z - h.z) < h.r + 1.2) || z > PLATFORM.z0 - 0.5;

// ---- Solid things ------------------------------------------------------------------------------------------------
/** The cedar the storm threw across the first hide: middle, length, along which way it lies, half its thickness. */
export const CEDAR = { x: 0.6, z: -21.4, len: 7.4, k: 0.52 };
/** Rocks: middle, width, height, depth, and where they stand. */
export const ROCKS: readonly (readonly [x: number, z: number, w: number, h: number, d: number])[] = [
  [-45.2, -57.6, 2.6, 1.35, 1.5], [-49.6, -58.4, 2.3, 1.35, 1.4], [-43.6, -53.6, 1.6, 2.5, 2.2], [-51.6, -51.2, 1.8, 1.4, 1.6],
  [-33.4, -99.6, 2.5, 1.35, 1.3], [-37.0, -99.2, 2.1, 1.35, 1.2], [-31.9, -95.6, 1.4, 1.9, 1.8],
  [-7.2, -2.2, 1.4, 1.3, 1.4], [-11.9, -4.4, 1.3, 1.7, 1.3], [-24.8, -29.6, 1.9, 1.25, 1.2], [-22.6, -34.4, 1.5, 1.5, 1.4], [-48.7, -66.2, 1.5, 1.2, 1.6], [-53.2, -68.6, 1.4, 1.7, 1.4], [-5.6, -15.4, 1.3, 1.5, 1.2],
];
/** Piles of trunks in the yard: middle, length along x or z, how many lie on the ground. */
export const PILES: readonly (readonly [x: number, z: number, len: number, alongX: boolean, wide: number])[] = [[23, -78.6, 6.4, true, 4], [35.4, -80, 6, false, 3], [20.4, -89, 5.6, true, 3], [31.4, -91.6, 6.2, true, 3]];
export const LOG = 0.31;
export const pileHeight = (wide: number) => LOG * 2 + (wide > 3 ? 2 : 1) * LOG * 1.72;
/** Trucks and what else stands about: name, middle, quarter turns. */
export const GEAR: readonly (readonly [name: 'truckStands' | 'sandbags' | 'ammoStack' | 'fieldDesk' | 'lampMast', x: number, z: number, turns: number])[] = [
  ['truckStands', 29.6, -85.2, 1], ['fieldDesk', 24.6, -84.6, 2], ['lampMast', 37.6, -88, 0], ['lampMast', 17.4, -83, 3],
  ['sandbags', 49.4, -114.8, 0], ['ammoStack', 55, -115.4, 1], ['sandbags', 10.4, -146.8, 0], ['ammoStack', 5, -147, 0],
  ['sandbags', 13.2, -188.6, 0], ['sandbags', 22.8, -188.6, 0], ['ammoStack', 25.6, -194, 1],
];
export const HUT = { x: 18, z: -199.4, w: 7, h: 3, d: 4.2 };
export const MAST = { x: 11.4, z: -200, h: 15 };

export function solids(at: (x: number, z: number) => number): { q: Solid; kind: 'wood' | 'rock' | 'metal' | 'concrete' }[] {
  const out: { q: Solid; kind: 'wood' | 'rock' | 'metal' | 'concrete' }[] = [], put = (kind: (typeof out)[number]['kind'], ...q: Solid) => out.push({ q, kind });
  put('wood', CEDAR.x, at(CEDAR.x, CEDAR.z) - 0.4, CEDAR.z, CEDAR.len, 0.4 + CEDAR.k * 1.84, CEDAR.k * 1.7);
  for (const [x, z, w, h, d] of ROCKS) put('rock', x, at(x, z) - 0.5, z, w * 0.86, h * 0.92 + 0.5, d * 0.86);
  for (const [x, z, len, ax, wide] of PILES) put('wood', x, at(x, z) - 0.2, z, ax ? len : wide * LOG * 2, pileHeight(wide) + 0.2, ax ? wide * LOG * 2 : len);
  for (const t of TOWERS) {
    const y = t.y + t.h, h = DECK.half; for (const a of [-1, 1]) for (const b of [-1, 1]) put('metal', t.x + a * 1.5, t.y, t.z + b * 1.5, 0.22, t.h, 0.22);
    put('metal', t.x, y - 0.2, t.z, h * 2, 0.2, h * 2); for (const a of [-1, 1]) { put('metal', t.x + a * h, y, t.z, 0.1, DECK.rail, h * 2); put('metal', t.x, y, t.z + a * h, h * 2, DECK.rail, 0.1); } put('metal', t.x, y + DECK.roof, t.z, h * 2 + 0.7, 0.16, h * 2 + 0.7);
  }
  put('concrete', HUT.x, RELAY.y - 0.4, HUT.z, HUT.w, HUT.h + 0.4, HUT.d); put('metal', MAST.x, RELAY.y, MAST.z, 1.3, 2.4, 1.3);
  put('metal', GANTRY.x, GANTRY.y - 0.18, GANTRY.z, 2, 0.18, 9); for (const a of [-1, 1]) { put('metal', GANTRY.x + a, GANTRY.y, GANTRY.z, 0.1, 0.98, 9); put('metal', GANTRY.x, 3, GANTRY.z + a * 4.6, 0.5, GANTRY.y - 3, 0.5); }
  put('concrete', 0, 2, 16.1, 26, 2.02, 4.6); put('metal', (TRAIN.cars[0] - 11 + TRAIN.end) / 2, 2.6, TRAIN.z + TRAIN.wide / 2, TRAIN.end - TRAIN.cars[0] + 11, 4.8, TRAIN.wide); put('metal', -12.4, 4.02, 14.6, 0.7, 2.4, 3); // Platform and its shelter wall
  return out;
}

// ---- Trees -------------------------------------------------------------------------------------------------------
export interface Tree { x: number; z: number; y: number; scale: number; /** Beside the path: a tall trunk with its crown overhead. */ tall: boolean; /** Which of the trunks in `cedarTree.ts`. */ kind: number; /** Close enough to somebody to be a real tree. */ real: boolean }
/** From where to where nothing may stand in the way. The second point is what is shot at. */
export function views(): { from: readonly [number, number, number]; to: readonly [number, number, number]; r: number }[] {
  const { cedar, rock, falls } = HIDES, up = (h: { x: number; y: number; z: number }) => [h.x, h.y + 1, h.z] as const, out: ReturnType<typeof views> = [];
  for (const [x, z] of [[17, -80], [28, -74], [39, -82], [28, -93], [28, -84]]) out.push({ from: up(cedar), to: [x, 0.4, z], r: 4.5 });
  for (const t of TOWERS) for (const h of [rock, falls]) { out.push({ from: up(h), to: [t.x, t.y + t.h + 1, t.z], r: 4 }); out.push({ from: up(h), to: [t.x, t.y + 0.5, t.z + 3], r: 5 }); }
  for (const x of [10, 18, 26]) for (const h of [falls, rock]) out.push({ from: up(h), to: [x, RELAY.y + 0.5, RELAY.z + 7], r: 5 });
  out.push({ from: [6, 5.4, 16], to: [GANTRY.x, GANTRY.y, GANTRY.z], r: 6 }, { from: [-8, 5.4, 16], to: [GANTRY.x, 4, GANTRY.z], r: 6 }); return out;
}
/** How high a tree of size 1 grows, and how wide. */
const TALL = 12, WIDE = 2.4;
const VIEWS = views();
/** Whether a tree of this size would hide something that matters. */
export function hides(x: number, z: number, y: number, scale: number): boolean {
  for (const v of VIEWS) { const dx = v.to[0] - v.from[0], dz = v.to[2] - v.from[2], l2 = dx * dx + dz * dz, t = ((x - v.from[0]) * dx + (z - v.from[2]) * dz) / l2; if (t < 0 || t > 1.04) continue; if (Math.hypot(x - v.from[0] - dx * t, z - v.from[2] - dz * t) < v.r * Math.min(1, 0.35 + t * 1.5) + WIDE * scale && y + TALL * scale > lerp(v.from[1], v.to[1], t) - 1.2) return true; }
  return false;
}
export function trees(at: (x: number, z: number) => number): Tree[] {
  const r = seeded(1866), out: Tree[] = [], step = 4.7;
  for (let z = BOUNDS.minZ - 60; z < BOUNDS.maxZ + 50; z += step) for (let x = BOUNDS.minX - 50; x < BOUNDS.maxX + 60; x += step) {
    const px = x + (r() - 0.5) * step * 0.95, pz = z + (r() - 0.5) * step * 0.95, k = r(), inside = insideAt(px, pz), way = trailAt(px, pz); if (Math.abs(pz - RAILS.z) < 7.5 || streamAt(px, pz).d < 3.2 + k || k > 0.93) continue;
    if (inside > -1.1 || (Math.hypot(px - FALL.x, pz - FALL.z) < 5)) continue;
    const y = at(px, pz), steep = Math.hypot(at(px + 1.5, pz) - at(px - 1.5, pz), at(px, pz + 1.5) - at(px, pz - 1.5)) / 3; if (steep > 1.15) continue;
    const tall = way < 13; let scale = tall ? 0.95 + k * 0.5 : 0.95 + k * 0.85;
    // Where a big one would be in the way a small one may stand, or none
    if (hides(px, pz, y, tall ? scale * 1.4 : scale)) { if (hides(px, pz, y, 0.36)) continue; out.push({ x: px, z: pz, y: y - 0.1, scale: 0.36, tall: false, kind: -1, real: way < 24 || inside > -9 }); continue; }
    out.push({ x: px, z: pz, y: y - 0.15, scale, tall, kind: tall ? Math.floor(k * 531) % HIGH : HIGH + (Math.floor(k * 531) % (TRUNKS.length - HIGH)), real: tall || way < 26 || inside > -9 });
  }
  // The hills all round, seen from far away only
  for (let z = -392; z < 190; z += 8.5) for (let x = -215; x < 315; x += 8.5) {
    const px = x + (r() - 0.5) * 8, pz = z + (r() - 0.5) * 8, k = r(); if (px > BOUNDS.minX - 50 && px < BOUNDS.maxX + 60 && pz > BOUNDS.minZ - 60 && pz < BOUNDS.maxZ + 50) continue; if (Math.abs(pz - RAILS.z) < 8 || k > 0.94) continue;
    out.push({ x: px, z: pz, y: at(px, pz) - 0.4, scale: 1.15 + k * 0.8, tall: false, kind: -1, real: false });
  }
  return out;
}
