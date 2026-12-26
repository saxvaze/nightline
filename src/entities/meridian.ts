import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DETAIL } from '../world/detail';
import { hdr } from '../world/materials';
import { SURF, Sculpt, place, profile, tube, type Ring, type Surf, type V3 } from '../world/sculpt';
import type { Hold, Solid } from './hands';
import { RELOADS, type Fingers } from './reload';
import type { Print } from './weapons';

/**
 * The Meridian: a long rifle of dark steel with pale ceramic panels. The barrel lies open inside an eight-sided
 * shroud, whose slots glow once it is hot. The magazine is clear, and what is left in it can be counted.
 */
type P2 = [number, number];
type Bar = (s: Sculpt, surf: Surf, color: number, pts: P2[], z0: number, z1: number, bevel?: number, round?: number) => void;
/** The tools of the bench in `weapons.ts`, set up for this gun. */
export interface Bench {
  body: Sculpt; mag: Sculpt; slide: Sculpt; near: boolean; beam: string; print: Print | null; profile: typeof profile; bar: Bar;
  lathe(pts: P2[], seg?: number): THREE.BufferGeometry; pierced(pts: P2[], w: number, holes: P2[][], o?: { bevel?: number; round?: number; front?: boolean; curve?: number }): THREE.BufferGeometry;
  slot(z: number, y: number, l: number, h: number, lean?: number): P2[]; both(f: (e: number) => void): void; mirror(pts: P2[]): P2[];
  screw(x: number, y: number, z: number, r?: number, turn?: number): void; trigger(z: number, y: number, l: number, h: number, color: number): void;
  grip(rings: Ring[], color: number, panel: number): void; rail(y: number, z0: number, z1: number, w?: number): void;
  screen(at: [number, number, number, number, number, number], from: V3): void;
}
/** Smooth and hard, without a grain: fired ceramic. */
const CERAMIC: Surf = [0.48, 0, 0, 1.25];
const { steel, alu, polymer, rubber, glow } = SURF;
const PALE = 0xb9bdb8, STEEL = 0x98a1b0, GUN = 0x59616e, DARK = 0x3d444f, POLY = 0x3a414c, SOFT = 0x24282f, BLACK = 0x0b0d10, BRASS = 0xc49a52;
const LEFT = -Math.PI / 2, BORE = 0.028, ROUNDS = 24;
/** How the magazine curves forward on its way down: z at a height, and how far it leans there. */
const curve = (y: number) => -0.107 - 0.95 * Math.min(0, y + 0.02) ** 2, lean = (y: number) => -1.9 * Math.min(0, y + 0.02);
const roundAt = (i: number): V3 => [i % 2 ? 0.0046 : -0.0046, -0.0175 - i * 0.0053, curve(-0.0175 - i * 0.0053)];

export function meridian(b: Bench): { muzzle: THREE.Vector3; sight: number; heat: THREE.BufferGeometry; handle: Sculpt; right: [Hold, Solid[]] | null; left: Partial<Record<Fingers, [Hold, Solid[]]>> } {
  const { body, mag, slide, near, beam, print, bar, lathe, pierced, slot, both, mirror, screw } = b, handle = new Sculpt(); handle.plain = !near;
  const seg = (n: number) => (near ? n : Math.max(8, n >> 1)), prof = b.profile;

  // ---- Receiver: a faceted bar of steel, side plates with the bolt running behind them
  bar(body, steel, GUN, mirror([[-0.0188, 0.004], [-0.0192, 0.0335], [-0.0128, 0.0545]]), -0.206, 0.058, 0.0016, 0.003);
  both((e) => {
    body.add(pierced([[0.054, 0.0065], [0.054, 0.0335], [0.047, 0.0405], [-0.19, 0.0405], [-0.203, 0.031], [-0.203, 0.0065]], 0.004, near ? [slot(-0.104, 0.0335, 0.128, 0.0078), ...(e > 0 ? [slot(-0.1, 0.0185, 0.062, 0.0135, 0.2)] : [])] : [], { bevel: 0.0012 }), steel, GUN, { x: e * 0.0202 });
    if (!near) return;
    body.box(rubber, BLACK, e * 0.0188, 0.0335, -0.104, 0.0012, 0.0082, 0.128, { r: 0.0002 });
    slide.box(steel, 0xc4cad4, e * 0.0199, 0.0335, -0.099, 0.0014, 0.0056, 0.082, { r: 0.0004 }); for (let i = 0; i < 6; i++) slide.box(rubber, BLACK, e * 0.0206, 0.0335, -0.07 - i * 0.0042, 0.0004, 0.0042, 0.0014, { r: 0.0001 }); // The bolt, with cuts to grip it by
    for (const [y, z] of [[0.0365, 0.0455], [0.0115, -0.1945], [0.0365, -0.187]]) screw(e * 0.0222, y, z, 0.0028, z * 30);
  });
  if (near) { body.box(rubber, BLACK, 0.0189, 0.0185, -0.1, 0.0012, 0.014, 0.064, { r: 0.0002 }); slide.box(steel, STEEL, 0.0197, 0.0185, -0.107, 0.0016, 0.0112, 0.044, { r: 0.0005 }); slide.rod(steel, 0xc4cad4, 0.0195, 0.0185, -0.083, 0.0045, 0.004, { axis: 'x', seg: 14 }); body.add(prof([[-0.066, 0.0275], [-0.0585, 0.0245], [-0.0585, 0.0125], [-0.066, 0.0095]], 0.0075, { bevel: 0.0018, round: 0.002 }), steel, GUN, { x: 0.0245 }); } // Port, and the wedge that throws spent cells forward
  // Handle of the bolt: a hooked paddle in the track, on the player's side
  handle.box(steel, STEEL, -0.0208, 0.0335, -0.15, 0.0045, 0.0062, 0.017, { r: 0.0012 });
  handle.add(prof([[-0.141, -0.004], [-0.1435, 0.004], [-0.1555, 0.0045], [-0.1605, 0.0015], [-0.1575, -0.0045]], 0.0165, { bevel: 0.0022, round: 0.002 }), alu, STEEL, { x: -0.0305, y: 0.0342 });
  if (near) for (let i = 0; i < 4; i++) handle.box(rubber, SOFT, -0.0245 - i * 0.0034, 0.0342, -0.1417, 0.0017, 0.0062, 0.0022, { r: 0.0005, rx: 0.3 });
  // Pale plate with the name, cut at an angle
  both((e) => {
    body.add(prof([[0.0475, 0.0088], [0.0475, 0.0225], [0.0405, 0.0283], [-0.0285, 0.0283], [-0.0405, 0.0183], [-0.0405, 0.0088]], 0.0032, { bevel: 0.0011, round: 0.0016 }), CERAMIC, PALE, { x: e * 0.0227 });
    if (near) { screw(e * 0.0244, 0.0135, 0.0418, 0.0021); screw(e * 0.0244, 0.0135, -0.0352, 0.0021, 1.4); body.box(glow, hdr(beam, 0.95), e * 0.0222, 0.0305, 0.0045, 0.0006, 0.0013, 0.066, { r: 0.0002 }); }
  });
  b.rail(0.0565, -0.2, 0.048);
  if (near) { // The back, which is all the player sees of it when aiming: a lid with a latch and two pins
    body.add(prof([[-0.0148, 0.0085], [-0.0158, 0.0325], [-0.0108, 0.0495], [0.0108, 0.0495], [0.0158, 0.0325], [0.0148, 0.0085]], 0.0046, { front: true, bevel: 0.0014, round: 0.003 }), steel, DARK, { z: 0.0588 });
    body.box(rubber, BLACK, 0, 0.0435, 0.0607, 0.0135, 0.0058, 0.0014, { r: 0.0006 }); body.box(alu, STEEL, 0, 0.0435, 0.0622, 0.0105, 0.0036, 0.0034, { r: 0.0011 }); for (let i = 0; i < 4; i++) body.box(rubber, BLACK, -0.0036 + i * 0.0024, 0.0435, 0.064, 0.0008, 0.0026, 0.0005, { r: 0.0002 });
    both((e) => { body.add(lathe([[0, 0.0024], [0.0012, 0.0024], [0.0018, 0.0017], [0.0018, 0]], 14), steel, STEEL, { x: e * 0.0112, y: 0.0365, z: 0.061 }); body.box(steel, GUN, e * 0.0118, 0.0508, -0.075, 0.0032, 0.0014, 0.24, { rz: e * -0.95, r: 0.0005 }); });
  }

  // ---- Lower half, with a deep, flared well for the magazine
  body.add(prof([[0.057, 0.0075], [-0.196, 0.0075], [-0.203, -0.004], [-0.19, -0.0175], [-0.152, -0.0225], [-0.1505, -0.0455], [-0.067, -0.0455], [-0.0635, -0.0185], [0.036, -0.0175], [0.057, -0.0065]], 0.0365, { bevel: 0.0042, round: 0.006 }), polymer, POLY);
  if (near) both((e) => {
    body.add(prof([[-0.0715, -0.0075], [-0.1465, -0.0075], [-0.1465, -0.041], [-0.0715, -0.041]], 0.0026, { bevel: 0.0011, round: 0.004 }), polymer, POLY, { x: e * 0.0184 }); for (let i = 0; i < 5; i++) body.box(rubber, SOFT, e * 0.0198, -0.0135 - i * 0.0056, -0.109, 0.0013, 0.0028, 0.058 - i * 0.0045, { r: 0.0005 });
    body.add(lathe([[-0.001, 0.0062], [0.0012, 0.0058], [0.0016, 0.0048], [0.0016, 0]], 20), steel, STEEL, { x: e * 0.0182, y: -0.0055, z: 0.0085, ry: e * -LEFT }); body.box(steel, STEEL, e * 0.0205, -0.0035, 0.0015, 0.0024, 0.0044, 0.0185, { rx: 0.35, r: 0.001 }); // Selector
    body.box(polymer, SOFT, e * 0.0188, -0.0125, -0.0595, 0.0034, 0.0085, 0.0078, { r: 0.0014 }); for (let i = 0; i < 3; i++) body.box(rubber, BLACK, e * 0.0206, -0.0125, -0.0572 - i * 0.0022, 0.0006, 0.0062, 0.0009, { r: 0.0002 }); // Lets the magazine go
    screw(e * 0.0183, -0.0045, -0.043, 0.0032, 0); screw(e * 0.0183, -0.0015, 0.0445, 0.0034); screw(e * 0.0183, -0.0015, -0.1845, 0.0034, 2);
  });
  b.trigger(-0.0145, -0.0155, 0.049, 0.0385, POLY);
  b.grip([[-0.128, 0.0158, 0.0265, 0, 0.0268], [-0.116, 0.0162, 0.026, 0, 0.0246], [-0.088, 0.0168, 0.0262, 0, 0.0196], [-0.055, 0.0156, 0.0242, 0, 0.0146], [-0.03, 0.0152, 0.0262, 0, 0.0136], [-0.012, 0.015, 0.031, 0, 0.0146]], POLY, SOFT);

  // ---- Shroud: eight plates round the barrel, the upper five slotted
  const side = (k: number, w: number, holes: P2[][], z0: number, z1: number, out: number, surf: Surf, color: number, thick = 0.0028) => {
    const a = (k * Math.PI) / 4; body.add(pierced([[z1, -w], [z0, -w], [z0, w], [z1, w]], thick, holes, { bevel: 0.0008, round: 0.0014 }), surf, color, place({ x: Math.cos(a) * out, y: BORE + Math.sin(a) * out, rz: a }));
  };
  const cuts = Array.from({ length: 8 }, (_, i) => slot(-0.243 - i * 0.0345, 0, 0.0245, 0.0088, 0.32)), cutsBack = Array.from({ length: 8 }, (_, i) => slot(-0.243 - i * 0.0345, 0, 0.0245, 0.0088, -0.32)), top = Array.from({ length: 8 }, (_, i) => slot(-0.226 - i * 0.0345, 0, 0.017, 0.0068));
  for (let k = 0; k < 8; k++) side(k, 0.0088, k > 4 ? [] : k === 2 ? top : k > 2 ? cutsBack : cuts, -0.512, -0.206, 0.0205, steel, DARK);
  if (near) for (const [z, w] of [[-0.2105, 0.009], [-0.508, 0.0085]]) for (let k = 0; k < 8; k++) side(k, 0.0098, [], z - w / 2, z + w / 2, 0.0222, steel, GUN, 0.0024); // Bands at both ends
  const octagon = (r: number): P2[] => Array.from({ length: 8 }, (_, i): P2 => { const a = ((i + 0.5) * Math.PI) / 4; return [Math.cos(a) * r, BORE + Math.sin(a) * r]; }), hole = (r: number): P2[] => Array.from({ length: 12 }, (_, i): P2 => [Math.cos((i / 12) * 6.283) * r, BORE + Math.sin((i / 12) * 6.283) * r]);
  body.add(pierced(octagon(0.0218), 0.004, [hole(0.0112)], { front: true, bevel: 0.001, round: 0.001 }), steel, GUN, { z: -0.511 });
  // Barrel with collars, seen through the slots; then in the open, with flutes; then the brake
  const ringed: P2[] = []; if (near) for (let i = 0; i < 9; i++) { const z = -0.492 + i * 0.0345; ringed.push([z - 0.0001, 0.0092], [z, 0.0108], [z + 0.0042, 0.0108], [z + 0.0043, 0.0092]); }
  body.add(lathe([[-0.7, 0.0052], [-0.7, 0.0082], [-0.632, 0.0084], [-0.6315, 0.0104], [-0.62, 0.0104], [-0.6195, 0.0088], [-0.538, 0.0092], [-0.5375, 0.0122], [-0.5265, 0.0126], [-0.526, 0.0112], [-0.509, 0.0112], [-0.5085, 0.0092], ...ringed, [-0.2, 0.0092]], seg(24)), steel, 0x828b9a, { y: BORE }); body.add(lathe([[-0.698, 0], [-0.698, 0.0054], [-0.7, 0.0054]], 14), rubber, BLACK, { y: BORE });
  if (near) { for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; body.box(rubber, BLACK, Math.cos(a) * 0.0088, BORE + Math.sin(a) * 0.0088, -0.579, 0.0014, 0.0026, 0.068, { rz: a, r: 0.0006 }); } for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; body.box(steel, GUN, Math.cos(a) * 0.0124, BORE + Math.sin(a) * 0.0124, -0.532, 0.0015, 0.0026, 0.0088, { rz: a, r: 0.0005 }); } }
  for (const [z, w] of near ? [[-0.6375, 0.0085], [-0.6535, 0.0052], [-0.6675, 0.0052], [-0.6885, 0.0165]] : [[-0.667, 0.062]]) body.add(pierced(octagon(0.0152), w, [hole(0.0086)], { front: true, bevel: 0.0011, round: 0.0014 }), steel, GUN, { z });
  if (near) { for (const e of [-1, 1]) body.add(prof([[-0.6345, -0.003], [-0.694, -0.003], [-0.694, 0.003], [-0.6345, 0.003]], 0.0098, { bevel: 0.0008, round: 0.001 }), steel, GUN, { y: BORE + e * 0.0122 }); both((e) => screw(e * 0.0141, BORE, -0.6905, 0.0024)); }
  // Pale guard under the shroud, in two pieces with a dark seam, and rubber where the hand lies
  const under = (g: number): P2[] => mirror([[-0.0152 - g, -0.0145 - g], [-0.0235 - g, -0.004 - g], [-0.0242 - g, 0.0125], [-0.0215, 0.0158]]);
  bar(body, polymer, SOFT, under(0), -0.434, -0.21, 0.0014, 0.003); for (const [z0, z1] of [[-0.4335, -0.3385], [-0.3355, -0.2145]]) bar(body, CERAMIC, PALE, under(0.0026), z0, z1, 0.0018, 0.0035);
  both((e) => {
    body.box(glow, hdr(beam, 0.9), e * 0.0246, 0.0148, -0.324, 0.0007, 0.0014, 0.2, { r: 0.0002 }); if (!near) return;
    for (const [z, n] of [[-0.2785, 9], [-0.386, 7]]) { const l = n * 0.0088 + 0.004; body.add(prof([[z - l / 2, -0.0008], [z - l / 2 + 0.006, 0.0092], [z + l / 2, 0.0092], [z + l / 2 - 0.006, -0.0008]], 0.0016, { bevel: 0.0006, round: 0.001 }), rubber, SOFT, { x: e * 0.0268 }); for (let i = 0; i < n - 1; i++) body.box(rubber, 0x31363f, e * 0.0278, 0.0042, z - l / 2 + 0.0095 + i * 0.0084, 0.0012, 0.0068, 0.0032, { rx: -0.52, r: 0.0005 }); }
    for (const z of [-0.2215, -0.4265]) screw(e * 0.0269, 0.0045, z, 0.0025, z * 20);
  });
  body.add(prof([[-0.441, 0.006], [-0.441, -0.0095], [-0.452, -0.0265], [-0.459, -0.0285], [-0.4635, -0.0235], [-0.4655, -0.0045], [-0.482, 0.006]], 0.0215, { bevel: 0.003, round: 0.004 }), polymer, POLY); if (near) body.add(new THREE.TorusGeometry(0.0066, 0.0014, 8, 18), steel, STEEL, { x: -0.0245, y: 0.0135, z: -0.4735 }); // Stop for the hand

  // ---- Stock: one open frame, low enough to see over, a pale rest for the cheek
  body.add(prof([[0.056, 0.0345], [0.0655, 0.0325], [0.0655, -0.0035], [0.056, -0.0055]], 0.0335, { bevel: 0.002 }), steel, GUN);
  body.add(pierced([[0.062, 0.0295], [0.1, 0.0255], [0.252, 0.0215], [0.258, 0.016], [0.258, -0.083], [0.247, -0.0885], [0.2265, -0.0855], [0.182, -0.0445], [0.118, -0.0165], [0.062, -0.0025]], 0.0235, [[[0.106, 0.0035], [0.222, -0.0015], [0.2325, -0.009], [0.2325, -0.0645], [0.2125, -0.0535], [0.162, -0.0155], [0.108, -0.0055]]], { bevel: 0.0042, round: 0.007 }), polymer, POLY);
  body.add(prof([[0.0995, 0.0272], [0.1045, 0.0305], [0.206, 0.0282], [0.222, 0.0215], [0.222, 0.0095], [0.119, 0.0125], [0.0995, 0.019]], 0.0302, { bevel: 0.0036, round: 0.004 }), CERAMIC, PALE);
  if (near) { // Groove along the cheek rest, with a soft insert
    const tilt = 0.0226; body.box(rubber, BLACK, 0, 0.0296, 0.156, 0.0105, 0.002, 0.082, { rx: tilt, r: 0.0009 }); for (let i = 0; i < 13; i++) body.box(rubber, 0x2c313a, 0, 0.0306 - (i - 6) * 0.0062 * tilt, 0.156 + (i - 6) * 0.0062, 0.0078, 0.0012, 0.0036, { rx: tilt, r: 0.0005 });
    for (const z of [0.1085, 0.2025]) for (const e of [-1, 1]) body.rod(steel, STEEL, e * 0.0085, 0.0303 - (z - 0.1085) * 0.0226, z, 0.0019, 0.0012, { seg: 12 });
  }
  body.add(prof([[0.2555, 0.0235], [0.2555, -0.0905], [0.2665, -0.0885], [0.2705, -0.034], [0.267, 0.0205]], 0.0315, { bevel: 0.0042, round: 0.005 }), rubber, SOFT);
  if (near) {
    for (let i = 0; i < 8; i++) body.box(rubber, BLACK, 0, 0.0085 - i * 0.0125, 0.2698 - Math.abs(i - 3.4) * 0.0005, 0.024, 0.003, 0.0022, { r: 0.0008 });
    both((e) => { screw(e * 0.0168, 0.0265, 0.0608, 0.0026); screw(e * 0.0168, 0.0025, 0.0608, 0.0026, 2); screw(e * 0.0152, 0.0205, 0.1125, 0.0022); screw(e * 0.0152, 0.018, 0.2145, 0.0022, 1.8); body.add(lathe([[-0.001, 0.0078], [0.0022, 0.0076], [0.0032, 0.0066], [0.0032, 0.0032], [0.0024, 0.0028], [0.0024, 0]], 22), alu, STEEL, { x: e * 0.0118, y: -0.0735, z: 0.2445, ry: e * -LEFT }); });
    body.add(new THREE.TorusGeometry(0.0072, 0.0015, 8, 18), steel, STEEL, { x: 0, y: -0.0605, z: 0.1965, ry: Math.PI / 2 });
  }

  // ---- Magazine: clear, with a dark spine, steel lips and a rubber foot
  const spine = (z: number, w: number, y0: number, y1: number): P2[] => { const a = Array.from({ length: 7 }, (_, i): P2 => { const y = y0 + ((y1 - y0) * i) / 6; return [curve(y) + z, y]; }); return [...a.map(([z, y]): P2 => [z - w / 2, y]), ...a.reverse().map(([z, y]): P2 => [z + w / 2, y])]; };
  if (near) { mag.add(prof(spine(-0.0286, 0.0046, 0.004, -0.158), 0.0235, { bevel: 0.0012, round: 0.001 }), polymer, SOFT, {}, 30); mag.add(prof(spine(0.0286, 0.0046, 0.004, -0.158), 0.0235, { bevel: 0.0012, round: 0.001 }), polymer, SOFT, {}, 30); } else mag.add(prof(spine(0, 0.061, 0.004, -0.158), 0.0255, { bevel: 0.002, round: 0.003 }), polymer, 0x5d6350);
  { const y = -0.156, z = curve(y), r = lean(y); mag.box(rubber, SOFT, 0, y - 0.0052, z - 0.001, 0.0292, 0.0135, 0.0668, { rx: r, r: 0.0032 }); if (near) { mag.box(steel, STEEL, 0, 0.0005, -0.107, 0.0232, 0.0085, 0.0592, { r: 0.0018 }); both((e) => { mag.box(steel, STEEL, e * 0.0074, 0.0062, -0.107, 0.0052, 0.0042, 0.0575, { rz: e * 0.35, r: 0.001 }); mag.box(polymer, POLY, e * 0.0148, y - 0.0052, z - 0.001, 0.0012, 0.0042, 0.05, { rx: r, r: 0.0005 }); }); } }

  // ---- Sight: a wide hood round coated glass, on its own clamp. What it shows is drawn by `reticle`
  const S = 0.101;
  body.add(prof([[0.03, 0.0615], [0.0315, 0.0685], [0.0225, 0.0762], [-0.0365, 0.0762], [-0.0555, 0.0715], [-0.058, 0.0615]], 0.0335, { bevel: 0.0022, round: 0.003 }), alu, DARK);
  const frame: P2[] = [[-0.0262, 0.0745], [-0.0278, 0.1145], [-0.0196, 0.1234], [0.0196, 0.1234], [0.0278, 0.1145], [0.0262, 0.0745]], glass: P2[] = [[-0.0236, 0.0808], [-0.0248, 0.1132], [-0.0182, 0.1205], [0.0182, 0.1205], [0.0248, 0.1132], [0.0236, 0.0808]];
  if (near && DETAIL.lite) { // On a phone close points are joined, and a hood in one piece would lose its thin walls. Straight pieces keep them
    both((e) => { body.box(alu, DARK, e * 0.0258, 0.0955, -0.0125, 0.0028, 0.041, 0.03, { rz: e * -0.03 }); body.box(alu, DARK, e * 0.023, 0.1184, -0.0125, 0.0028, 0.0122, 0.03, { rz: e * 0.82 }); });
    body.box(alu, DARK, 0, 0.1219, -0.0125, 0.0385, 0.0028, 0.03); body.box(alu, DARK, 0, 0.0777, -0.0125, 0.0524, 0.0062, 0.03);
  } else body.add(pierced(frame, 0.03, [glass], { front: true, bevel: 0.0011, round: 0.003 }), alu, DARK, { z: -0.0125 });
  if (near) {
    both((e) => { body.add(prof([[0.0015, 0.0775], [-0.0265, 0.0775], [-0.0265, 0.1045], [-0.02, 0.1105], [-0.0045, 0.1105], [0.0015, 0.1045]], 0.0024, { bevel: 0.0009, round: 0.002 }), CERAMIC, PALE, { x: e * 0.0281 }); screw(e * 0.0296, 0.083, -0.0045, 0.0019); screw(e * 0.0296, 0.105, -0.0205, 0.0019, 2); screw(e * 0.0171, 0.0672, 0.0215, 0.0027); });
    const drum = (e: number, r: number) => { body.add(lathe([[0, r], [0.0052, r], [0.0064, r * 0.88], [0.0064, 0]], 24), alu, STEEL, { x: e * 0.0165, y: 0.0695, z: -0.0375, ry: e * -LEFT }); for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; body.box(alu, GUN, e * 0.0192, 0.0695 + Math.sin(a) * r, -0.0375 + Math.cos(a) * r, 0.0042, 0.0007, 0.0013, { rx: -a, r: 0.0002 }); } }; drum(1, 0.0066); drum(-1, 0.0058);
    for (let i = 0; i < 3; i++) body.box(rubber, 0x3c434e, -0.0174, 0.0705, 0.0125 - i * 0.0088, 0.0016, 0.0062, 0.0068, { r: 0.0009 }); body.box(glow, hdr(beam, 1.1), -0.0174, 0.0705, -0.0125, 0.0012, 0.0014, 0.0014, { r: 0.0003 });
    body.box(rubber, BLACK, 0, 0.0785, -0.0128, 0.03, 0.0026, 0.012, { r: 0.0008 }); // Where the light comes from
    print!.pane(0.0472, 0.0396, { x: 0, y: S - 0.0004, z: 0.0008 }, '#7a5bff').pane(0.0472, 0.0396, { x: 0, y: S - 0.0004, z: -0.0262, rx: -0.1 }, '#46e0a0');
  }
  b.screen([-0.0385, 0.0505, 0.0475, -0.3, -0.16, 0.033], [-0.0195, 0.038, 0.036]);

  let right: [Hold, Solid[]] | null = null, left: Partial<Record<Fingers, [Hold, Solid[]]>> = {};
  if (near) {
    const ink = '#22262d'; // Dark on the pale plates, light on the steel
    print!.text('MERIDIAN', 0.0098, { x: -0.02445, y: 0.0196, z: 0.0085, ry: LEFT }, { weight: 700, color: ink }).text('6.8 ARC', 0.0041, { x: -0.02445, y: 0.0117, z: 0.0225, ry: LEFT }, { color: ink }).text('AUTO', 0.0041, { x: -0.02445, y: 0.0117, z: -0.0035, ry: LEFT }, { color: '#8a2f22' })
      .text('VANTRY WORKS  NORTH LINE', 0.0037, { x: -0.0223, y: 0.0245, z: -0.0785, ry: LEFT }).text('VM-600218', 0.0037, { x: -0.0223, y: 0.0195, z: -0.0605, ry: LEFT }).text('CLOSED', 0.0032, { x: -0.0223, y: 0.0279, z: -0.158, ry: LEFT }).text('SAFE', 0.0034, { x: -0.0184, y: 0.0005, z: 0.0215, ry: LEFT }, { color: '#4dffb0' }).text('FIRE', 0.0034, { x: -0.0184, y: 0.0025, z: -0.013, ry: LEFT }, { color: '#ff6a5a' })
      .text('HOT BARREL', 0.0044, { x: -0.0235, y: BORE, z: -0.2105, ry: LEFT, rx: 0 }, { box: true, color: '#e8c04a' }).text('MERIDIAN', 0.0075, { x: 0.02445, y: 0.0186, z: 0.0085, ry: -LEFT }, { weight: 700, color: ink }).text('0.5 STEP', 0.003, { x: 0, y: 0.0722, z: 0.0301, rx: -0.7 })
      .scale(0.176, 0.0052, { x: -0.02705, y: -0.0058, z: -0.3255, ry: LEFT, rz: 0 }, ink);
    for (const n of [8, 16, 24]) { const y = roundAt(n - 1)[1] - 0.0012; print!.text(String(n), 0.0068, { x: -0.01345, y, z: curve(y) + 0.0225, ry: LEFT }, { weight: 700, to: 'mag' }); }
    right = [{ wrist: [0.0125, -0.0705, 0.108], fore: [0.2, 0.05, -0.97], back: [0.96, 0.12, 0.22], tips: { 0: [-0.03, -0.012, -0.022], 1: [0.0015, -0.0365, -0.044] }, thumb: [0.35, -0.75, 0.7] }, [{ at: [0, -0.07, 0.0185], half: [0.016, 0.062, 0.0255], lean: -0.142, r: 0.013 }, { at: [0, 0.018, -0.06], half: [0.0235, 0.0355, 0.12] }, { at: [0, -0.035, -0.039], half: [0.0055, 0.02, 0.0245], r: 0.003 }]];
    const guard: Solid[] = [{ at: [0, 0.0005, -0.322], half: [0.0272, 0.0178, 0.108], r: 0.007 }, { at: [0, BORE, -0.36], half: [0.0222, 0.0222, 0.15], r: 0.011 }], clip: Solid[] = [{ at: [0, -0.09, -0.1125], half: [0.0134, 0.07, 0.031], lean: 0.12, r: 0.005 }];
    left = {
      hold: [{ wrist: [-0.066, -0.0305, -0.224], fore: [0.3, -0.03, -0.95], back: [-0.84, -0.52, -0.1], tips: { 0: [-0.0355, 0.0245, -0.303] }, thumb: [0.4, -0.5, 0.6], from: RELOADS.rifle.rest }, guard],
      open: [{ wrist: [-0.045, -0.02, 0.09], fore: [0.2, 0.2, -0.95], back: [-0.8, 0.4, 0], most: [0.35, 0.5, 0.3] }, []],
      mag: [{ wrist: [-0.0405, -0.124, -0.006], fore: [0.12, 0.1, -0.98], back: [-0.95, -0.25, 0], tips: { 0: [0.013, -0.088, -0.0665] }, from: RELOADS.rifle.grab }, clip],
      rack: [{ wrist: [-0.093, 0.003, -0.077], fore: [0.34, 0.24, -0.9], back: [-0.8, 0.55, -0.1], most: [0.95, 1.25, 0.7], from: RELOADS.rifle.rack }, []],
    };
  }
  // What glows when it is hot: the air round the barrel, inside the shroud and in the brake
  const tubes = ([[0.0132, -0.508, -0.225], [0.0112, -0.682, -0.636]] as const).map(([r, z0, z1]) => new THREE.CylinderGeometry(r, r, z1 - z0, 18, 1, true).rotateX(Math.PI / 2).translate(0, BORE, (z0 + z1) / 2));
  return { muzzle: new THREE.Vector3(0, BORE, -0.705), sight: S, heat: mergeGeometries(tubes), handle, right, left };
}

/** The clear walls of the magazine, as one smoked sheet. */
export function magazineShell(): THREE.BufferGeometry {
  const rings: Ring[] = Array.from({ length: 9 }, (_, i) => { const y = -0.156 + (0.158 * i) / 8; return [y, 0.0131, 0.0282, 0, curve(y)]; });
  const g = tube(rings, { seg: 28, square: 6, smooth: 1 }); g.computeVertexNormals(); return g;
}

/** All rounds in one shape, the next one first, so that drawing fewer of them takes them off the bottom of the pile. */
export function magazineRounds(beam: string): { mesh: THREE.BufferGeometry; each: number; total: number } {
  const s = new Sculpt(); s.exact = true; const turned = (pts: P2[], n: number) => { const g = new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(Math.max(r, 1e-5), z)), n).rotateX(Math.PI / 2); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g; };
  s.add(turned([[0.0255, 0], [0.0255, 0.0042], [0.0248, 0.0049], [0.0228, 0.0049], [0.0222, 0.0042], [0.021, 0.0042], [0.0204, 0.0049], [-0.0105, 0.0047], [-0.0135, 0.0036]].map(([z, r]): P2 => [z, r]).reverse(), 10), steel, BRASS);
  s.add(turned([[-0.0262, 0], [-0.0255, 0.0011], [-0.021, 0.0026], [-0.0135, 0.0034]], 10), glow, hdr(beam, 0.62));
  const one = s.merge(), all = Array.from({ length: ROUNDS }, (_, i) => { const [x, y, z] = roundAt(i); return one.clone().applyMatrix4(place({ x, y, z, rx: lean(y) })); });
  return { mesh: mergeGeometries(all), each: one.attributes.position.count, total: ROUNDS };
}
/** The plate the pile stands on, when `n` rounds are left. */
export const followerAt = (n: number): { y: number; z: number; rx: number } => { const y = -0.0175 - n * 0.0053 - 0.001; return { y, z: curve(y), rx: lean(y) }; };
export const follower = (): THREE.BufferGeometry => { const s = new Sculpt(); s.exact = true; s.box(polymer, 0xd8a62a, 0, 0, 0, 0.0205, 0.0042, 0.051, { r: 0.0012 }); return s.merge(); };

/**
 * What the sight shows. It is not painted on the glass: every point of the glass asks which way it is looked through,
 * and lights up where that is the way of the shot. So it lies at the distance of the target and never wanders off the
 * aiming point when the gun moves, and it cannot be seen from the side.
 */
export function reticle(color: string): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uColor: { value: new THREE.Color(color) } },
    vertexShader: `varying vec3 vEye, vAxis, vUp;
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vEye = p.xyz; vAxis = normalize(mat3(modelViewMatrix) * vec3(0.0, 0.0, -1.0)); vUp = mat3(modelViewMatrix) * vec3(0.0, 1.0, 0.0); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec3 vEye, vAxis, vUp; uniform vec3 uColor;
      float line(float d, float half_, float px) { return 1.0 - smoothstep(-0.5 * px, 0.5 * px, abs(d) - max(half_, 0.6 * px)); }
      void main() {
        // Shots leave from the middle of the picture. A gun that points nearly there points there
        vec3 axis = normalize(mix(vec3(0.0, 0.0, -1.0), vAxis, smoothstep(0.05, 0.11, length(vAxis.xy)))), r = normalize(cross(axis, vUp)), u = cross(r, axis), d = normalize(vEye);
        vec2 q = vec2(dot(d, r), dot(d, u)) / max(dot(d, axis), 0.1); float px = max(fwidth(q.y), 1e-5), l = length(q);
        float gap = smoothstep(0.0, px, min(abs(q.x), abs(q.y)) - 0.0062);
        float dot_ = 1.0 - smoothstep(-0.5 * px, 0.5 * px, l - max(0.0011, 1.15 * px)), ring = line(l - 0.0225, 0.00055, px) * gap;
        float ticks = max(line(q.y, 0.00045, px) * step(0.0165, abs(q.x)) * step(abs(q.x), 0.0225), line(q.x, 0.00045, px) * step(0.0165, -q.y) * step(-q.y, 0.0225));
        float drop = 0.0; for (int i = 1; i < 3; i++) { float y = -0.0035 - 0.0046 * float(i); drop = max(drop, line(q.y - y, 0.00035, px) * step(abs(q.x), 0.0040 - 0.0010 * float(i))); }
        float a = max(max(dot_, ring * 0.82), max(ticks, drop * 0.7 * (1.0 - smoothstep(0.0012, 0.0017, px)))); // Too fine for a small screen
        // A thin dark rim, or it would be lost against snow
        float rim = max(1.0 - smoothstep(0.0, 1.5 * px, l - max(0.0011, 1.15 * px)), line(l - 0.0225, 0.00055 + 1.2 * px, px) * gap) * 0.38, whole = max(a, rim);
        if (whole < 0.01) discard;
        gl_FragColor = vec4(uColor * (a / whole), whole);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.0476, 0.0398), mat); m.position.set(0, 0.1006, -0.0245); m.name = 'reticle'; m.userData.noShadow = true; return m;
}
