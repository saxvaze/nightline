import * as THREE from 'three';
import { Rock, SMOKES, choose, loudness, meets, pitchOf, type Met, type Passing } from './airborne';
import { hdr, type Materials } from './materials';
import { pick, seeded } from './random';
import { ScreenWall } from './screens';
import { SURF, Sculpt, tube, type Ring, type Surf } from './sculpt';

/**
 * Traffic in the air above the city. Every kind is one instanced mesh, however many are flying.
 * Models point towards -z. People see them from the street, so the detail is on the belly.
 */
export type FlyerKind = 'taxi' | 'police' | 'sedan' | 'pale' | 'racer' | 'bus' | 'hauler' | 'courier';

/** Rings run from the tail (negative) to the nose (positive): position, half width, half height, 0, middle height. */
const hull = (rings: Ring[], square = 3, seg = 20, smooth = 3) => tube(rings, { seg, square, smooth }).rotateX(-Math.PI / 2);
const JET = hdr('#7fdcff', 2.6), HEAD = hdr('#e6f0ff', 4), TAIL = hdr('#ff1a22', 2.6);

/** An open duct: from below one looks up past the lip and the vanes to the light inside. */
function jet(s: Sculpt, x: number, y: number, z: number, r: number, color = JET) {
  const cut = [[0.74, 0.02], [0.8, -0.3], [0.9, -0.5], [1.02, -0.52], [1.1, -0.38], [1.12, 0.05], [0.98, 0.4], [0.6, 0.52], [0.01, 0.54]].map(([a, h]) => new THREE.Vector2(a * r, h * r));
  s.add(new THREE.LatheGeometry(cut, 14), SURF.satin, 0x2a2e37, { x, y, z }, 50); s.rod(SURF.metal, 0x8a909c, x, y - r * 0.44, z, r * 0.2, r * 0.34, { seg: 10, top: r * 0.3 });
  s.rod(SURF.glow, color, x, y - r * 0.04, z, r * 0.78, 0.02, { seg: 16 }); for (const a of [0.2, 1.25, 2.3]) s.box(SURF.metal, 0x3a3e48, x, y - r * 0.36, z, r * 1.62, r * 0.2, 0.025, { ry: a });
}
/** Folded landing gear: a skid and two struts on each side of the belly. */
function gear(s: Sculpt, x: number, y: number, z0: number, z1: number) {
  for (const e of [-1, 1]) { s.limb(SURF.metal, 0x5d636f, [e * x, y, z0], [e * x, y, z1], [[0, 0.02, 0.02], [0.06, 0.035, 0.035], [0.94, 0.035, 0.035], [1, 0.02, 0.02]], { seg: 6, smooth: 1 }); for (const t of [0.22, 0.78]) s.limb(SURF.satin, 0x2c3038, [e * x, y, z0 + (z1 - z0) * t], [e * x * 0.72, y + 0.14, z0 + (z1 - z0) * t], [[0, 0.03, 0.03], [1, 0.045, 0.045]], { seg: 6, smooth: 1 }); }
}

/** Small cars of the air share one body; paint and fittings differ. */
function skycar(s: Sculpt, paint: number, second: number, o: { taxi?: boolean; police?: boolean; racer?: boolean } = {}) {
  const long = o.racer ? 1.12 : 1, low = o.racer ? 0.82 : 1, L = 2.35 * long;
  s.add(hull([[-L, 0.62, 0.2, 0, 0.72], [-L + 0.25, 0.86, 0.33 * low, 0, 0.7], [-1.1, 0.98, 0.38 * low, 0, 0.66], [0.3, 0.95, 0.36 * low, 0, 0.62], [1.4, 0.84, 0.27 * low, 0, 0.56], [L - 0.12, 0.6, 0.13, 0, 0.5], [L, 0.4, 0.06, 0, 0.48]], 3.2), SURF.paint, paint, {}, 38);
  s.add(hull([[-1.7, 0.4, 0.05, 0, 0.98], [-1.15, 0.6, 0.27 * low, 0, 1.0], [-0.2, 0.64, 0.38 * low, 0, 1.0], [0.55, 0.58, 0.26 * low, 0, 0.92], [1.2, 0.42, 0.05, 0, 0.78]], 2.6), SURF.glass, 0x121a24, {}, 60);
  s.box(SURF.paint, paint, 0, 1.0 + 0.375 * low, 0.35, 0.86, 0.05, 1.0, { r: 0.02 }); for (const e of [-1, 1]) s.box(SURF.satin, 0x14161b, e * 0.6, 1.03, 0.3, 0.05, 0.5 * low, 0.07, { rz: e * 0.2 });
  // Belly: dark tray, panels, strobe
  s.box(SURF.satin, 0x1a1d24, 0, 0.32, 0.1, 1.15, 0.14, 3.2 * long, { r: 0.04 }); for (let i = 0; i < 4; i++) s.box(SURF.metal, 0x343842, 0, 0.245, -1.0 + i * 0.68, 0.8, 0.03, 0.5, { r: 0.01 }); s.box(SURF.glow, hdr(o.police ? '#5aa2ff' : '#ffffff', 2), 0, 0.225, 0.02, 0.09, 0.02, 0.09);
  s.box(SURF.satin, second, 0, 0.53, 0.1, 1.98, 0.08, 2.7, { r: 0.03 }); gear(s, 0.44, 0.17, -0.95, 1.15); for (const e of [-1, 1]) s.limb(SURF.metal, 0x6a5038, [e * 0.5, 0.27, -1.3], [e * 0.5, 0.27, 1.5], [[0, 0.03, 0.03], [1, 0.03, 0.03]], { seg: 6, smooth: 1 });
  for (const x of [-1, 1]) {
    for (const z of o.racer ? [-1.25] : [-1.25, 1.35]) { const wx = x * (z < 0 && !o.racer ? 0.98 : o.racer ? 0.86 : 1.0); s.add(hull([[-0.52, 0.12, 0.05], [-0.4, 0.29, 0.13], [0, 0.37, 0.165], [0.36, 0.3, 0.13], [0.6, 0.12, 0.04]], 2.6, 12, 1), SURF.paint, second, { x: wx, y: 0.62, z }, 50); jet(s, wx, 0.46, z, 0.31); }
    s.box(SURF.glow, HEAD, x * 0.44, 0.53, -L + 0.09, 0.36, 0.055, 0.06, { ry: x * -0.3 }); s.box(SURF.glow, TAIL, x * 0.42, 0.78, L - 0.05, 0.42, 0.06, 0.05); s.box(SURF.satin, 0x0d0e11, x * 0.97, 0.72, -0.2, 0.04, 0.05, 1.5);
    if (o.racer) { s.rod(SURF.satin, 0x2a2e37, x * 0.62, 0.8, 1.9, 0.32, 1.7, { axis: 'z', seg: 18 }); s.rod(SURF.metal, 0x7a808c, x * 0.62, 0.8, 2.78, 0.33, 0.1, { axis: 'z', seg: 18 }); s.rod(SURF.glow, hdr('#ff8a3a', 4), x * 0.62, 0.8, 2.82, 0.24, 0.04, { axis: 'z', seg: 16 }); s.rod(SURF.rubber, 0x050608, x * 0.62, 0.8, 1.03, 0.26, 0.05, { axis: 'z', seg: 16 }); s.box(SURF.paint, paint, x * 1.15, 1.05, 2.1, 0.9, 0.05, 0.6, { rz: x * 0.35, r: 0.02 }); s.box(SURF.paint, paint, x * 0.95, 0.5, -1.7, 0.8, 0.045, 0.45, { rz: x * -0.12, r: 0.02 }); }
  }
  if (o.taxi) { s.box(SURF.glow, hdr('#ffd23f', 2.4), 0, 1.49, 0.3, 0.62, 0.15, 0.2, { r: 0.03 }); for (let i = 0; i < 12; i++) for (const x of [-1, 1]) s.box(SURF.satin, i % 2 ? 0x0f1013 : 0xf1ede0, x * 0.985, 0.64, -1.0 + i * 0.18, 0.03, 0.1, 0.17); s.box(SURF.glow, hdr('#ffd23f', 1.5), 0, 0.3, -1.75, 0.6, 0.03, 0.16); }
  if (o.police) { s.box(SURF.satin, 0x15171c, 0, 1.44, 0.25, 1.0, 0.05, 0.24); s.rod(SURF.satin, 0x1a1d24, 0, 0.16, -1.35, 0.17, 0.22, { seg: 14 }); s.rod(SURF.glow, hdr('#eaf4ff', 5), 0, 0.04, -1.35, 0.13, 0.02, { seg: 14 }); s.box(SURF.paint, 0x14306e, 0, 0.72, 0.1, 2.0, 0.16, 1.7, { r: 0.03 }); }
}

function bus(s: Sculpt) {
  s.add(hull([[-5.4, 1.05, 0.9, 0, 1.6], [-5.1, 1.3, 1.15, 0, 1.6], [4.5, 1.3, 1.15, 0, 1.6], [5.3, 1.05, 0.85, 0, 1.45], [5.5, 0.7, 0.5, 0, 1.3]], 5, 24, 2), SURF.paint, 0x1b6d74, {}, 34);
  for (const x of [-1, 1]) {
    s.box(SURF.glow, hdr('#ffdca8', 0.95), x * 1.3, 2.05, 0.2, 0.03, 0.72, 8.6); for (let i = 0; i < 9; i++) s.box(SURF.satin, 0x12333a, x * 1.315, 2.05, -4.1 + i * 1.075, 0.04, 0.8, 0.12);
    const r = seeded(12 + x); for (let i = 0; i < 9; i++) if (r() < 0.7) { const z = -3.6 + i * 1.0 + r() * 0.3; s.ball(SURF.rubber, 0x0a0806, x * 1.312, 1.98, z, 0.02, 0.13, 0.12, 8); s.box(SURF.rubber, 0x0a0806, x * 1.312, 1.76, z, 0.03, 0.22, 0.36); }
    s.box(SURF.satin, 0xe8e4d8, x * 1.31, 1.38, 0, 0.03, 0.14, 9.6); s.box(SURF.glow, hdr('#49f0ff', 1.8), x * 1.22, 0.75, 0, 0.05, 0.05, 9.4);
    for (const z of [-3.6, 0, 3.6]) { s.box(SURF.satin, 0x243036, x * 1.35, 0.72, z, 0.95, 0.4, 1.4, { r: 0.12 }); jet(s, x * 1.35, 0.5, z, 0.42); }
    s.box(SURF.glow, HEAD, x * 0.7, 1.05, -5.42, 0.4, 0.12, 0.06); s.box(SURF.glow, TAIL, x * 0.85, 1.4, 5.36, 0.22, 0.5, 0.06);
  }
  s.box(SURF.glass, 0x101820, 0, 1.85, -5.35, 1.7, 0.75, 0.3, { r: 0.1, rx: -0.2 }); s.box(SURF.glow, hdr('#ffb52e', 2.4), 0, 2.45, -5.08, 1.2, 0.2, 0.1);
  s.box(SURF.satin, 0x1a1d24, 0, 0.5, 0, 1.6, 0.2, 9.4, { r: 0.05 }); for (let i = 0; i < 8; i++) s.box(SURF.metal, 0x343842, 0, 0.38, -4 + i * 1.14, 1.2, 0.05, 0.9); s.box(SURF.satin, 0x2c3138, 0, 2.85, 1.2, 1.4, 0.25, 3.2, { r: 0.08 }); gear(s, 0.72, 0.28, -3.6, 3.8);
}

function hauler(s: Sculpt) {
  s.add(hull([[3.4, 1.35, 1.0, 0, 1.5], [4.6, 1.4, 1.15, 0, 1.55], [5.6, 1.25, 0.9, 0, 1.35], [6.1, 0.9, 0.5, 0, 1.1]], 4.4, 22, 2), SURF.paint, 0xb9702a, {}, 34);
  s.box(SURF.glass, 0x101820, 0, 2.0, -5.62, 2.0, 0.7, 0.5, { r: 0.1, rx: -0.45 }); s.box(SURF.satin, 0x24282f, 0, 0.75, 1.0, 1.3, 0.55, 11.4, { r: 0.05 });
  const boxes: [number, number][] = [[-1.6, 0x7c2f2a], [1.35, 0x2f5a6a], [4.3, 0x585c66]];
  for (const [z, c] of boxes) { s.box(SURF.satin, c, 0, 2.05, z, 2.5, 2.1, 2.8, { r: 0.03 }); for (const x of [-1, 1]) for (let i = 0; i < 9; i++) s.box(SURF.satin, c, x * 1.27, 2.05, z - 1.2 + i * 0.3, 0.07, 1.8, 0.16); for (let i = 0; i < 7; i++) s.box(SURF.satin, new THREE.Color(c).multiplyScalar(0.7), 0, 0.98, z - 1.2 + i * 0.4, 2.4, 0.08, 0.12); }
  for (const x of [-1, 1]) {
    s.box(SURF.metal, 0x4a4f5a, x * 1.0, 0.85, 1.2, 0.22, 0.4, 9.4); for (const z of [-3.6, 0.0, 2.9, 6.0]) { s.box(SURF.metal, 0x4a4f5a, x * 1.45, 0.8, z, 1.1, 0.24, 0.4); s.rod(SURF.satin, 0x2a2e37, x * 1.85, 0.75, z, 0.62, 0.7, { seg: 18 }); jet(s, x * 1.85, 0.55, z, 0.56, hdr('#ffb46a', 2.4)); }
    s.box(SURF.glow, HEAD, x * 0.75, 0.95, -5.98, 0.5, 0.14, 0.06); s.box(SURF.glow, TAIL, x * 0.9, 1.15, 6.75, 0.3, 0.2, 0.08); s.box(SURF.glow, hdr('#ffb020', 3), x * 1.1, 2.72, -4.6, 0.2, 0.12, 0.2);
  }
  for (let i = 0; i < 6; i++) s.box(SURF.satin, i % 2 ? 0x15161a : 0xe0a020, -1 + i * 0.4, 0.62, -5.4, 0.4, 0.16, 0.3);
}

function courier(s: Sculpt) {
  s.box(SURF.armour, 0xd9dde4, 0, 0.5, 0, 0.5, 0.18, 0.7, { r: 0.06 }); s.box(SURF.cloth, 0x9a6a3a, 0, 0.18, 0, 0.55, 0.42, 0.55, { r: 0.02 }); s.box(SURF.satin, 0xefe9da, 0, 0.18, 0, 0.56, 0.43, 0.1);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { s.limb(SURF.metal, 0x4a4f5a, [x * 0.2, 0.5, z * 0.26], [x * 0.6, 0.56, z * 0.58], [[0, 0.03, 0.03], [1, 0.022, 0.022]], { seg: 6, smooth: 1 }); s.add(new THREE.TorusGeometry(0.27, 0.02, 5, 18).rotateX(Math.PI / 2), SURF.satin, 0x22262e, { x: x * 0.6, y: 0.58, z: z * 0.58 }); s.rod(SURF.glass, 0x2a303a, x * 0.6, 0.585, z * 0.58, 0.25, 0.008, { seg: 16 }); }
  s.box(SURF.glow, hdr('#4dff9d', 3), 0, 0.42, -0.36, 0.2, 0.05, 0.03); s.box(SURF.glow, hdr('#ffffff', 3), 0, 0.42, 0.36, 0.2, 0.05, 0.03);
}

const BUILD: Record<FlyerKind, (s: Sculpt) => void> = {
  taxi: (s) => skycar(s, 0xe0a512, 0x1b1d22, { taxi: true }), police: (s) => skycar(s, 0xdfe4ec, 0x14306e, { police: true }), sedan: (s) => skycar(s, 0x151a28, 0x3a4150), pale: (s) => skycar(s, 0xb8bfca, 0x5a2030),
  racer: (s) => skycar(s, 0xb01822, 0x15171c, { racer: true }), bus, hauler, courier,
};
/** Half length, half width and lamp height, for the light each one trails behind it. */
const LAMPS: Record<FlyerKind, [number, number, number]> = { taxi: [2.3, 0.42, 0.78], police: [2.3, 0.42, 0.78], sedan: [2.3, 0.42, 0.78], pale: [2.3, 0.42, 0.78], racer: [2.8, 0.62, 0.8], bus: [5.4, 0.85, 1.4], hauler: [6.8, 0.9, 1.15], courier: [0.4, 0, 0.42] };

let models: Map<FlyerKind, THREE.BufferGeometry> | null = null;
export function flyerModel(kind: FlyerKind): THREE.BufferGeometry {
  models ??= new Map();
  let g = models.get(kind);
  if (!g) { const s = new Sculpt(); s.plain = true; BUILD[kind](s); s.bake(); models.set(kind, (g = s.merge())); }
  return g;
}

/** Slow airship with a screen on each side. */
function airship(mats: Materials): THREE.Group {
  const s = new Sculpt(), skin: Surf = [0.42, 0.35, 0, 1.2], g = new THREE.Group();
  s.add(hull([[-13, 0.3, 0.3], [-11.5, 1.6, 1.6], [-7, 3.1, 3.1], [0, 3.7, 3.7], [7, 3.2, 3.2], [11, 1.8, 1.8], [12.6, 0.4, 0.4]], 2, 32, 4), skin, 0x59616f, {}, 60);
  for (const z of [-9, -5.5, -2, 2, 5.5, 9]) { const r = 3.72 * Math.sqrt(Math.max(0, 1 - (z / 13.2) ** 2)) ** 0.86; s.add(new THREE.TorusGeometry(r, 0.07, 5, 40), SURF.satin, 0x343a46, { z }); }
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; s.box(SURF.paint, 0x8f2438, Math.cos(a) * 2.6, Math.sin(a) * 2.6, 10.6, 3.4, 0.16, 3, { rz: a, r: 0.05 }); }
  s.box(SURF.satin, 0x252a33, 0, -3.9, -1.5, 1.7, 1.1, 6.4, { r: 0.25 }); s.box(SURF.glow, hdr('#ffd9a0', 1.6), 0, -3.75, -1.5, 1.74, 0.34, 5.4); for (let i = 0; i < 7; i++) s.box(SURF.satin, 0x252a33, 0, -3.75, -4 + i * 0.85, 1.78, 0.4, 0.14);
  for (const x of [-1, 1]) { s.box(SURF.metal, 0x4a4f5a, x * 2.0, -3.4, 2.4, 2.4, 0.14, 0.5); s.rod(SURF.satin, 0x2a2e37, x * 3.2, -3.4, 2.4, 0.62, 1.7, { axis: 'z', seg: 20 }); s.rod(SURF.glow, hdr('#7fdcff', 2.6), x * 3.2, -3.4, 3.27, 0.44, 0.03, { axis: 'z', seg: 18 }); s.box(SURF.satin, 0x15171c, x * 3.72, 0.1, 0, 0.16, 5.1, 11.6, { r: 0.05 }); s.ball(SURF.glow, hdr(x < 0 ? '#ff2a2a' : '#4dff9d', 4), x * 3.7, -2.9, -3, 0.12); }
  s.ball(SURF.glow, hdr('#ffffff', 5), 0, 3.8, 0, 0.14); s.ball(SURF.glow, hdr('#ff2a2a', 4), 0, 0, 13.0, 0.18);
  const wall = new ScreenWall(); wall.add(3.83, 0.1, 0, 11.2, 4.7, Math.PI / 2, 21.4); wall.add(-3.83, 0.1, 0, 11.2, 4.7, -Math.PI / 2, 23.9);
  g.add(s.build(mats.model), wall.build());
  return g;
}

interface Craft { kind: FlyerKind; slot: number; path: THREE.CatmullRomCurve3; length: number; at: number; speed: number; side: number; up: number; phase: number; rock: Rock; /** Metres a second it comes nearer or goes away, for the ear. */ away: number }

/** Paths keep clear of walls: the avenue is 25 m wide, and roofs beside it end below y 31 where the loop leaves it. */
const loop = (pts: [number, number, number][]) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), true, 'centripetal');
const LOOP: [number, number, number][] = [[5, 28, 18], [5, 26, -8], [5, 27, -40], [8, 30, -64], [20, 34, -80], [23, 37, -98], [10, 38, -113], [-10, 38, -113], [-23, 37, -98], [-20, 34, -80], [-8, 30, -64], [-5, 27, -40], [-5, 26, -8], [-5, 30, 12], [-10, 36, 26], [-8, 39, 40], [2, 39, 45], [7, 35, 36]];
const COURIER: [number, number, number][] = [[2.5, 21, 44], [3, 20, 10], [-2, 21, -20], [3, 21, -60], [10, 19, -84], [0, 18, -106], [-11, 19, -86], [-4, 21, -58], [-3, 22, -10], [-3, 21, 40]];

type AddCraft = (kind: FlyerKind, path: THREE.CatmullRomCurve3, share: number, speed: number, side?: number, up?: number) => void;
/** Where everything flies over one map, and the middle of the airship's circle. Only one police car: it carries the searchlight. */
export interface Traffic { lanes(add: AddCraft, r: () => number): void; ship: [number, number, number] }

const CITY: Traffic = {
  ship: [0, 52, -90],
  lanes(add, r) {
    const ring = loop(LOOP), small = loop(COURIER);
    // Along the avenue and round the plaza, all at one speed, so nobody runs into the one in front
    (['taxi', 'sedan', 'bus', 'racer', 'pale', 'taxi', 'police', 'hauler', 'sedan', 'taxi', 'pale'] as const).forEach((k, i) => add(k, ring, i / 11, 11));
    // Across the city, above the raised road
    for (const [z, y, dir, speed] of [[-33, 20.5, 1, 19], [-39.5, 21.5, -1, 23], [-34, 40, -1, 16], [-39, 44, 1, 27]] as const) {
      const line = new THREE.CatmullRomCurve3([-190, -60, 60, 190].map((x) => new THREE.Vector3(x * dir, y, z)));
      const kinds: FlyerKind[] = speed > 24 ? ['racer', 'racer', 'pale'] : ['hauler', 'taxi', 'sedan', 'bus', 'pale'];
      const n = 5; for (let i = 0; i < n; i++) add(pick(r, kinds), line, (i + r() * 0.5) / n, speed);
    }
    for (let i = 0; i < 5; i++) add('courier', small, i / 5, 6.5, 0, r() * 1.2);
  },
};

/** Above the clouds: lanes on both sides of the roofs, at eye level. The group travels with the player. */
export const ROOFTOPS: Traffic = {
  ship: [-74, 26, -95],
  lanes(add, r) {
    for (const [x, y, dir, speed, n] of [[36, 1.5, -1, 15, 7], [-37, 4.5, 1, 17, 7], [43, 10, 1, 24, 5], [-45, 13, -1, 27, 5], [52, 23, -1, 20, 5], [-39, -7, -1, 14, 6]] as const) {
      const line = new THREE.CatmullRomCurve3([240, 80, -80, -240].map((z, i) => new THREE.Vector3(x + (i % 2 ? 2.5 : -2.5), y, -z * dir)));
      const kinds: FlyerKind[] = speed > 22 ? ['racer', 'pale', 'sedan'] : ['hauler', 'taxi', 'sedan', 'bus', 'taxi', 'pale'];
      for (let i = 0; i < n; i++) add(pick(r, kinds), line, (i + r() * 0.5) / n, speed);
    }
    const small = loop([[17, 9, 30], [16, 8, -20], [6, 10, -48], [-15, 9, -30], [-17, 8, 14], [-4, 10, 36]]);
    for (let i = 0; i < 6; i++) add('courier', small, i / 6, 6.5, 0, r() * 1.6);
  },
};

export class Flyers {
  readonly group = new THREE.Group();
  /** Faint light that a puddle need not show. */
  readonly beams: THREE.Object3D[] = [];
  private craft: Craft[] = [];
  private meshes = new Map<FlyerKind, THREE.InstancedMesh>();
  private trails: THREE.InstancedMesh;
  private flash: THREE.InstancedMesh;
  private ship: THREE.Group;
  private cone: THREE.Mesh;
  private pool: THREE.Mesh;

  constructor(mats: Materials, seed: number, private traffic: Traffic = CITY) {
    const r = seeded(seed), count = new Map<FlyerKind, number>();
    const add: AddCraft = (kind, path, share, speed, side = 0, up = 0) => { const slot = count.get(kind) ?? 0; count.set(kind, slot + 1); const length = path.getLength(); this.craft.push({ kind, slot, path, length, at: share * length, speed, side, up, phase: r() * 6, rock: new Rock(kind), away: 0 }); };
    traffic.lanes(add, r);

    for (const [kind, n] of count) { const m = new THREE.InstancedMesh(flyerModel(kind).clone(), mats.model, n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.meshes.set(kind, m); this.group.add(m); }

    const glow = (fragment: string) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; varying vec3 vC; varying float vD; void main() { vUv = uv; vec4 p = vec4(position, 1.0); vC = vec3(1.0);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\n#ifdef USE_INSTANCING_COLOR\nvC = instanceColor;\n#endif\nvec4 mv = modelViewMatrix * p; vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vC; varying float vD; void main() { float a; ${fragment} gl_FragColor = vec4(vC * a * exp(-vD * vD * 0.00004), 1.0); }` });
    // Two streaks each, lying flat behind the tail lamps
    const streak = new THREE.PlaneGeometry(1, 1); streak.rotateX(-Math.PI / 2); streak.translate(0, 0, 0.5);
    this.trails = new THREE.InstancedMesh(streak, glow('a = pow(1.0 - abs(vUv.x - 0.5) * 2.0, 2.0) * pow(vUv.y, 1.8);'), this.craft.length * 2);
    this.flash = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), glow('a = pow(max(0.0, 1.0 - length(vUv - 0.5) * 2.0), 2.5);'), 2);
    for (const m of [this.trails, this.flash]) { m.frustumCulled = false; m.renderOrder = 3; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < m.count; i++) m.setColorAt(i, new THREE.Color()); this.group.add(m); }
    this.craft.forEach((c, i) => { const col = c.kind === 'courier' ? new THREE.Color(0, 0, 0) : c.kind === 'racer' ? hdr('#ff7a30', 1.3) : c.kind === 'police' ? hdr('#5a8cff', 0.9) : hdr('#ff2030', 0.8); this.trails.setColorAt(i * 2, col); this.trails.setColorAt(i * 2 + 1, col); });

    // The police cruiser's searchlight, and where it lands
    const g = new THREE.CylinderGeometry(0.12, 1, 1, 28, 1, true); g.translate(0, -0.5, 0);
    this.cone = new THREE.Mesh(g, glow('a = 0.075 * vUv.y * vUv.y + 0.012 * vUv.y;')); this.pool = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), glow('a = 0.42 * pow(max(0.0, 1.0 - length(vUv - 0.5) * 2.0), 0.7);'));
    this.cone.frustumCulled = this.pool.frustumCulled = false; this.cone.renderOrder = this.pool.renderOrder = 3; this.beams.push(this.cone, this.pool);
    this.ship = airship(mats);
    this.group.add(this.cone, this.pool, this.ship);
    if (!count.has('police')) this.cone.visible = this.pool.visible = this.flash.visible = false;
    this.update(0, 0, new THREE.Vector3());
  }

  private m = new THREE.Matrix4();
  private placeOf(c: Craft) { this.meshes.get(c.kind)!.getMatrixAt(c.slot, this.m); const { position: g } = this.group, e = this.m.elements; e[12] += g.x; e[13] += g.y; e[14] += g.z; return this.m; }

  /** The first thing in the air on a line of fire. `strike` then knocks it about; the airship is too big to care. */
  hit(o: THREE.Vector3, d: THREE.Vector3, max: number): (Met & { craft: number }) | null {
    let best: (Met & { craft: number }) | null = null;
    this.craft.forEach((c, i) => { const h = meets(c.kind, this.placeOf(c), o, d, best?.dist ?? max); if (h) best = { ...h, craft: i }; });
    this.ship.updateWorldMatrix(true, false); const h = meets('ship', this.ship.matrixWorld, o, d, (best as Met | null)?.dist ?? max); return h ? { ...h, craft: -1 } : best;
  }
  strike(hit: Met & { craft: number }, power: number) { this.craft[hit.craft]?.rock.strike(hit.spot, hit.way, power); }

  /** Calls for everything that has taken a few shots and smokes, near enough to be seen. */
  smoking(eye: THREE.Vector3, tell: (at: THREE.Vector3, far: number) => void) { for (const c of this.craft) if (c.rock.heat > SMOKES) { this.p.set(0, 0.8, 0).applyMatrix4(this.placeOf(c)); const far = this.p.distanceTo(eye); if (far < 90) tell(this.p, far); } }

  private held: number[] = [];
  /** What the ear hears of it all. */
  passing(eye: THREE.Vector3): Passing[] {
    const at = this.craft.map((c) => { const e = this.placeOf(c).elements, x = e[12], y = e[13] + 0.8, z = e[14], far = Math.max(0.1, Math.hypot(x - eye.x, y - eye.y, z - eye.z)); c.away = (-(x - eye.x) * e[8] - (y - eye.y) * e[9] - (z - eye.z) * e[10]) / far * c.speed; return { x, y, z, far, loud: loudness(c.kind, far) }; });
    this.held = choose(at.map((q) => q.loud), this.held); return this.held.map((id) => ({ id, kind: this.craft[id].kind, ...at[id], pitch: pitchOf(this.craft[id].away) }));
  }

  private p = new THREE.Vector3(); private t = new THREE.Vector3(); private q = new THREE.Vector3(); private o = new THREE.Object3D(); private tail = new THREE.Object3D();

  update(dt: number, time: number, eye: THREE.Vector3) {
    const { p, t, q, o, tail } = this;
    this.craft.forEach((c, i) => {
      c.at = (c.at + c.speed * dt) % c.length; const { rock } = c; rock.update(dt);
      const u = c.at / c.length, ahead = c.path.closed ? (u + 4 / c.length) % 1 : u;
      c.path.getPointAt(u, p); c.path.getTangentAt(u, t); c.path.getTangentAt(ahead, q);
      const yaw = Math.atan2(-t.x, -t.z); let turn = Math.atan2(-q.x, -q.z) - yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      o.position.set(p.x + Math.cos(yaw) * rock.side, p.y + c.up + Math.sin(time * 0.9 + c.phase) * 0.22 + rock.up, p.z - Math.sin(yaw) * rock.side);
      // Lean into turns, and rock a little in the wind
      o.rotation.set(Math.asin(t.y) * 0.7 + rock.pitch, yaw + rock.yaw, Math.max(-0.5, Math.min(0.5, turn * 1.6)) + Math.sin(time * 0.7 + c.phase * 2) * 0.025 + rock.roll, 'YXZ'); o.updateMatrix();
      this.meshes.get(c.kind)!.setMatrixAt(c.slot, o.matrix);
      const [l, w, h] = LAMPS[c.kind];
      for (const e of [0, 1]) { tail.position.set((e * 2 - 1) * w, h, l); tail.scale.set(0.34, 1, c.speed * 0.42); tail.updateMatrix(); this.trails.setMatrixAt(i * 2 + e, tail.matrix.premultiply(o.matrix)); }
      if (c.kind === 'police') {
        for (const e of [0, 1]) { tail.position.set((e - 0.5) * 0.7, 1.56, 0.25).applyMatrix4(o.matrix); tail.scale.setScalar(2.6); tail.lookAt(eye); tail.updateMatrix(); this.flash.setMatrixAt(e, tail.matrix); const on = Math.sin(time * 9 + e * Math.PI) > 0 && Math.sin(time * 38) > -0.4 ? 2.4 : 0; this.flash.setColorAt(e, e ? new THREE.Color(0.15 * on, 0.35 * on, on) : new THREE.Color(on, 0.08 * on, 0.12 * on)); tail.rotation.set(0, 0, 0); }
        this.flash.instanceColor!.needsUpdate = true;
        p.set(0, 0.04, -1.35).applyMatrix4(o.matrix); q.set(p.x * 0.4 + Math.sin(time * 0.5) * 4, 0.06, p.z + Math.cos(time * 0.37) * 6 + t.z * 5);
        this.pool.position.copy(q).setY(0.2); this.pool.scale.set(3.4, 1, 3.4 * (1 + 0.2 * Math.abs(p.z - q.z) / p.y));
        this.cone.position.copy(p); t.copy(p).sub(q); const len = t.length(); this.cone.scale.set(2.8, len, 2.8); this.cone.quaternion.setFromUnitVectors(o.up, t.normalize());
      }
    });
    for (const m of this.meshes.values()) m.instanceMatrix.needsUpdate = true;
    this.trails.instanceMatrix.needsUpdate = this.flash.instanceMatrix.needsUpdate = true;
    const a = time * 0.14; const [sx, sy, sz] = this.traffic.ship; this.ship.position.set(sx + Math.cos(a) * 12, sy + Math.sin(time * 0.2) * 0.8, sz - Math.sin(a) * 12); this.ship.rotation.set(0, a, Math.sin(time * 0.17) * 0.03);
  }
}
