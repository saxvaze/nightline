import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DETAIL } from '../world/detail';
import { hdr } from '../world/materials';
import { SURF, Sculpt, tube, type Ring, type V3 } from '../world/sculpt';
import type { Hold, Solid } from './hands';
import type { Bench } from './meridian';
import { RELOADS, type Fingers } from './reload';

/**
 * The Cicada: six short barrels turned by a motor, carried at the hip by a handle on top. Its cells come out of the
 * drum on the left on an endless belt. The barrels are the `slide`: they turn about AXIS, everything else stands still.
 */
type P2 = [number, number];
const { steel, alu, polymer, rubber, armour, glow, tyre } = SURF;
const COAT = 0x45677a, DEEP = 0x33505f, STEEL = 0x98a1b0, GUN = 0x59616e, DARK = 0x3d444f, POLY = 0x3a414c, SOFT = 0x24282f, BLACK = 0x0b0d10, BRASS = 0xc49a52, AMBER = 0xd8962a;
const LEFT = -Math.PI / 2, AXIS = 0.046, SPREAD = 0.0325, TAU = Math.PI * 2;
/** Middle of the drum, the place along the gun where the belt runs, and the distance from cell to cell. */
const DRUM = { x: -0.127, y: -0.022, r: 0.061 }, FEED = -0.066, STEP = 0.0172;

export function cicada(b: Bench): { muzzle: THREE.Vector3; sight: number; axis: number; heat: THREE.BufferGeometry; right: [Hold, Solid[]] | null; left: Partial<Record<Fingers, [Hold, Solid[]]>> } {
  const cut = (pts: P2[], w: number, o: { front?: boolean; bevel?: number; round?: number } = {}) => b.pierced(pts, w, [], o); // Cheaper than `prof`, for what is small
  const { body, slide, near, beam, print, bar, lathe, pierced, slot, both, mirror, screw } = b, prof = b.profile, lite = DETAIL.lite, seg = (n: number) => (near && !lite ? n : Math.max(8, n >> 1)); // A phone joins points that lie close, so it gets fewer to begin with
  const round = (n: number, r: number, f: (x: number, y: number, a: number) => void, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * TAU; f(Math.cos(a) * r, AXIS + Math.sin(a) * r, a); } };

  // ---- Barrels: six tubes in three clamps round a core that is lit from inside
  const pipe = lathe([[-0.768, 0.0056], [-0.768, 0.0092], [-0.762, 0.0104], [-0.738, 0.0104], [-0.7365, 0.0088], [-0.7, 0.0086], [-0.42, 0.0092], [-0.4185, 0.0102], [-0.36, 0.0104], [-0.3585, 0.0092], [-0.215, 0.0098]], lite ? 9 : seg(14)), bore = lathe([[-0.764, 0], [-0.764, 0.0058], [-0.768, 0.0058]], 12);
  round(6, SPREAD, (x, y, a) => {
    slide.add(pipe.clone(), steel, 0x7a8494, { x, y }); // Tempered where they get hot: straw, violet, blue
    if (near) slide.tint((_x, _y, z, c) => { const t = (-0.6 - z) / 0.16; if (t > 0) c.lerp(new THREE.Color(t < 0.35 ? 0xa88850 : t < 0.65 ? 0x76506e : 0x3f5c94), Math.min(0.85, t * 2.6)); });
    slide.add(bore.clone(), rubber, BLACK, { x, y });
    if (near && !lite) for (const z of [-0.7455, -0.7535]) slide.box(rubber, BLACK, x + Math.cos(a) * 0.0099, y + Math.sin(a) * 0.0099, z, 0.0016, 0.0062, 0.0034, { rz: a, r: 0.0005 }); // Vents
  });
  const clamp = (z: number, w: number, r: number, color: number) => { // A disc with a scallop between each two barrels
    const edge: P2[] = Array.from({ length: seg(24) }, (_, i) => { const n = seg(24), a = (i / n) * TAU, k = r - (near ? 0.0052 : 0.002) * (0.5 - 0.5 * Math.cos(a * 6)); return [Math.cos(a) * k, Math.sin(a) * k]; });
    slide.add(near ? pierced(edge, w, [], { front: true, bevel: 0.0012, round: 0.001 }) : lathe([[-w / 2, 0], [-w / 2, r], [w / 2, r], [w / 2, 0]], 12), steel, color, { y: AXIS, z });
    if (near && !lite) round(6, 0.0145, (x, y) => { slide.add(lathe([[0, 0.003], [0.0012, 0.0028], [0.0012, 0]], 8), steel, STEEL, { x, y, z: z + w / 2 }); }, TAU / 12);
  };
  clamp(-0.718, 0.013, 0.0478, GUN); clamp(-0.548, 0.0085, 0.0468, GUN); clamp(-0.392, 0.0085, 0.0468, GUN);
  slide.add(lathe([[-0.7295, 0], [-0.7295, 0.0065], [-0.724, 0.0105], [-0.711, 0.0105]], seg(16)), steel, STEEL, { y: AXIS });
  slide.rod(glow, hdr('#3f74ff', 0.8), 0, AXIS, -0.46, 0.0066, 0.51, { axis: 'z', seg: 10 }); if (near) for (let i = 0; i < 11; i++) slide.rod(steel, DARK, 0, AXIS, -0.27 - i * 0.042, 0.0092, 0.012, { axis: 'z', seg: seg(12) });
  slide.add(lathe([[-0.262, 0.0265], [-0.262, 0.0435], [-0.259, 0.0452], [-0.232, 0.0452], [-0.229, 0.0435], [-0.229, 0.02]], seg(30)), steel, GUN, { y: AXIS }); // Rotor, with teeth that show how fast it turns
  if (near) round(18, 0.0452, (x, y, a) => slide.box(steel, STEEL, x, y, -0.2455, 0.0032, 0.0052, 0.0225, { rz: a, r: 0.0009 }));

  // ---- Receiver: a square steel box with plates in worn blue-green paint
  bar(body, steel, DARK, mirror([[-0.0455, -0.001], [-0.0455, 0.0885], [-0.0405, 0.0935]]), -0.205, 0.042, 0.0016, 0.002);
  const feed: P2[] = [[FEED + 0.0295, 0.0365], [FEED - 0.0305, 0.0365], [FEED - 0.0305, 0.0745], [FEED + 0.0295, 0.0745]];
  both((e) => {
    body.add(pierced([[0.038, 0.003], [0.038, 0.081], [0.0325, 0.087], [-0.192, 0.087], [-0.199, 0.08], [-0.199, 0.003]], 0.0062, e < 0 ? [feed] : near ? [slot(FEED, 0.056, 0.058, 0.026)] : [], { bevel: 0.0017, round: 0.003 }), armour, COAT, { x: e * 0.0475 });
    if (!near) return;
    for (const [y, z] of [[0.0105, 0.0295], [0.0785, 0.0275], [0.0105, -0.19], [0.0785, -0.188], [0.0105, -0.115]]) screw(e * 0.0508, y, z, 0.0034, z * 40 + e);
    for (let i = 0; i < 4; i++) body.box(armour, DEEP, e * 0.0511, 0.0265 + i * 0.0085, -0.151, 0.0022, 0.0042, 0.066 - i * 0.006, { r: 0.0009 }); // Pressed ribs
    body.box(glow, hdr(beam, 0.95), e * 0.0509, 0.0832, -0.078, 0.0005, 0.0015, 0.2, { r: 0.0002 });
  });
  body.box(rubber, BLACK, -0.0462, 0.0555, FEED, 0.0012, 0.036, 0.058, { r: 0.0003 });
  // Right side: a chute that throws empty links away
  if (near && !lite) { body.box(rubber, BLACK, 0.0462, 0.056, FEED, 0.0012, 0.025, 0.056, { r: 0.0003 }); body.add(cut([[0.05, 0.0735], [0.0745, 0.0605], [0.0745, 0.0575], [0.05, 0.0705]], 0.062, { front: true, bevel: 0.0008, round: 0.001 }), steel, GUN, { z: FEED }); for (const z of [FEED + 0.0315, FEED - 0.0315]) body.add(cut([[0.05, 0.0425], [0.05, 0.073], [0.074, 0.0595]], 0.0026, { front: true, bevel: 0.0007, round: 0.001 }), steel, GUN, { z }); }
  // Cooling fins across the top, with the light of the core between them
  body.box(rubber, BLACK, 0, 0.0945, -0.0275, 0.07, 0.003, 0.13, { r: 0.0006 }); body.box(glow, hdr('#3f74ff', 0.6), 0, 0.0966, -0.0275, 0.03, 0.0016, 0.122, { r: 0.0004 });
  const fins = near ? 11 : 4; for (let i = 0; i < fins; i++) { const z = 0.0315 - i * (near ? 0.0119 : 0.036), h = near && i % 5 === 0 ? 0.0025 : 0; body.add(pierced(mirror([[-0.0375, 0.0935], [-0.0395, 0.0975 + h], [-0.0335, 0.1145 + h], [-0.0275, 0.1175 + h]]), near ? 0.0036 : 0.012, [], { front: true, bevel: 0.0009, round: 0.002 }), alu, h ? STEEL : 0x7d8794, { z }); }
  if (near) both((e) => { body.rod(steel, STEEL, e * 0.0285, 0.1045, -0.028, 0.0024, 0.134, { axis: 'z', seg: 10 }); for (const z of [0.0405, -0.0965]) body.rod(steel, GUN, e * 0.0285, 0.1045, z, 0.0042, 0.004, { axis: 'z', seg: 6 }); });
  // Lid over the feed, with its latch
  body.add(prof(mirror([[-0.0405, 0.091], [-0.0405, 0.0965], [-0.0335, 0.1035]]), 0.094, { front: true, bevel: 0.002, round: 0.003 }), armour, COAT, { z: -0.148 });
  if (near) { both((e) => { body.rod(steel, STEEL, e * 0.029, 0.1045, -0.1885, 0.0036, 0.0024, { seg: 14 }); body.box(rubber, BLACK, e * 0.029, 0.1058, -0.1885, 0.0056, 0.0006, 0.0011, { ry: 0.5 + e, r: 0.0001 }); body.box(armour, DEEP, e * 0.0265, 0.1043, -0.146, 0.0052, 0.0022, 0.062, { r: 0.0009 }); }); }

  // ---- Motor at the back, the part nearest to the player
  body.add(lathe([[0.04, 0.0425], [0.0485, 0.0425], [0.05, 0.041], [0.05, 0.0375], [0.0535, 0.0365], [0.0925, 0.0355], [0.0935, 0.0385], [0.1015, 0.0385], [0.1045, 0.036], [0.1055, 0.026], [0.1035, 0.024], [0.1035, 0]], seg(40)), armour, COAT, { y: AXIS });
  if (near) {
    round(lite ? 14 : 22, 0.0375, (x, y, a) => body.box(alu, 0x7d8794, x, y, 0.0725, 0.0052, 0.0024, 0.037, { rz: a, r: 0.0007 }));
    body.add(lathe([[0.1025, 0.0225], [0.1055, 0.0215], [0.1065, 0.0185], [0.1065, 0.0085], [0.1085, 0.0075], [0.1085, 0]], 26), steel, STEEL, { y: AXIS }); round(6, 0.0148, (x, y, a) => { body.add(lathe([[0, 0.0026], [0.0015, 0.0024], [0.0015, 0]], 8), steel, GUN, { x, y, z: 0.1065 }); body.box(rubber, BLACK, x, y, 0.1081, 0.0034, 0.0008, 0.0004, { rz: a, r: 0.0001 }); });
    if (!lite) round(4, 0.0315, (x, y) => { body.add(lathe([[0, 0.0034], [0.0022, 0.0032], [0.0028, 0.0024], [0.0028, 0]], 6), steel, STEEL, { x, y, z: 0.1035 }); }, TAU / 8);
    body.add(new THREE.TorusGeometry(0.0258, 0.0011, 6, 40), glow, hdr(beam, 0.95), { y: AXIS, z: 0.1052 });
  }

  // ---- Lower half with the grip, and a bow behind the hand to carry the weight
  body.add(prof([[0.048, 0.004], [-0.074, 0.004], [-0.079, -0.006], [-0.07, -0.0165], [0.03, -0.0165], [0.048, -0.008]], 0.044, { bevel: 0.004, round: 0.005 }), polymer, POLY);
  b.trigger(-0.0145, -0.0145, 0.05, 0.039, POLY);
  b.grip([[-0.13, 0.0165, 0.0275, 0, 0.0268], [-0.118, 0.0168, 0.027, 0, 0.0246], [-0.09, 0.0172, 0.027, 0, 0.0196], [-0.056, 0.016, 0.025, 0, 0.0146], [-0.03, 0.0156, 0.0268, 0, 0.0136], [-0.011, 0.0154, 0.031, 0, 0.0146]], POLY, SOFT);
  body.add(prof([[0.046, -0.003], [0.092, -0.006], [0.1015, -0.0185], [0.0835, -0.1265], [0.0725, -0.1385], [0.03, -0.1385], [0.03, -0.1285], [0.0685, -0.1285], [0.074, -0.122], [0.0895, -0.0225], [0.085, -0.0165], [0.046, -0.0135]], 0.021, { bevel: 0.003, round: 0.004 }), polymer, POLY);
  if (near) both((e) => { screw(e * 0.0222, -0.006, -0.061, 0.0034, e); screw(e * 0.0222, -0.006, 0.0385, 0.0034, 2); body.box(steel, STEEL, e * 0.0232, -0.0055, -0.006, 0.0026, 0.005, 0.021, { rx: 0.35, r: 0.001 }); });

  // ---- Fixed cage round the root of the barrels: two rings and four struts
  const ring = (z: number, w: number, r: number, color: number) => body.add(lathe([[z + w / 2, 0.0472], [z - w / 2, 0.0472], [z - w / 2, r - 0.0018], [z - w / 2 + 0.0018, r], [z + w / 2 - 0.0018, r], [z + w / 2, r - 0.0018], [z + w / 2, 0.0472]], seg(44)), armour, color, { y: AXIS });
  ring(-0.2115, 0.018, 0.0585, COAT); ring(-0.3295, 0.02, 0.0585, COAT);
  round(4, 0.0535, (x, y, a) => { body.box(steel, GUN, x, y, -0.27, 0.0062, 0.0165, 0.108, { rz: a, r: 0.0016 }); if (near) for (const z of [-0.232, -0.308]) body.rod(steel, STEEL, Math.cos(a) * 0.0568, AXIS + Math.sin(a) * 0.0568, z, 0.0034, 0.0034, { seg: 8, axis: Math.abs(Math.cos(a)) > 0.7 ? 'x' : 'y' }); }, TAU / 8);
  if (near) { if (!lite) round(16, 0.0532, (x, y) => { body.add(lathe([[0, 0.0027], [0.0016, 0.0025], [0.0016, 0]], 6), steel, STEEL, { x, y, z: -0.3395, ry: Math.PI }); }); for (const z of [-0.3225, -0.3365]) body.add(new THREE.TorusGeometry(0.0584, 0.0009, 6, 44), steel, DEEP, { y: AXIS, z }); }

  // ---- Handle on top, wrapped in rubber, and the ring sight in front of it
  const BAR = 0.146, MID = -0.1655;
  body.add(prof([[-0.204, 0.1], [-0.2235, 0.1], [-0.2455, 0.1335], [-0.2435, 0.148], [-0.2325, 0.1535], [-0.2135, 0.1535], [-0.2135, 0.1395], [-0.2285, 0.1365]], 0.0185, { bevel: 0.0026, round: 0.005 }), alu, DARK);
  body.add(prof([[-0.1235, 0.1], [-0.0985, 0.1], [-0.0885, 0.1365], [-0.0925, 0.149], [-0.1035, 0.1535], [-0.1175, 0.1535], [-0.1175, 0.1395], [-0.1065, 0.1365]], 0.0185, { bevel: 0.0026, round: 0.005 }), alu, DARK);
  body.add(tube([[-0.05, 0.0122, 0.0128], [-0.0465, 0.014, 0.0146], [-0.024, 0.0136, 0.0142], [0, 0.0146, 0.0152], [0.024, 0.0136, 0.0142], [0.0465, 0.014, 0.0146], [0.05, 0.0122, 0.0128]].map(([y, rx, rz]): Ring => [y, rx, rz]), { seg: seg(22), square: 2.5, smooth: near ? 3 : 1 }), rubber, SOFT, { y: BAR, z: MID, rx: Math.PI / 2 }, 60);
  if (near) {
    for (let i = 0; i < 14; i += lite ? 2 : 1) body.add(new THREE.TorusGeometry(0.0143, 0.0012, 3, 12), rubber, 0x31363f, { y: BAR, z: MID + 0.0445 - i * 0.0068 }); both((e) => { screw(e * 0.0094, 0.1445, -0.2345, 0.0034, e); screw(e * 0.0094, 0.1445, -0.0985, 0.0034, 2); screw(e * 0.0094, 0.1115, -0.2175, 0.003); screw(e * 0.0094, 0.1085, -0.1075, 0.003); });
    body.box(polymer, AMBER, 0, 0.1545, -0.2275, 0.0085, 0.0042, 0.013, { r: 0.0014 }); // Safety, under the thumb
  }
  const S = 0.256, MAST = -0.241;
  body.add(prof([[MAST + 0.0065, 0.142], [MAST - 0.0055, 0.142], [MAST - 0.0025, S - 0.026], [MAST + 0.002, S - 0.026]], 0.0052, { bevel: 0.001, round: 0.001 }), steel, GUN);
  if (near) {
    for (const [r, w] of [[0.0268, 0.0013], [0.0118, 0.0007]]) body.add(new THREE.TorusGeometry(r, w, 6, 44), steel, GUN, { y: S, z: MAST });
    for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4; body.box(steel, GUN, Math.cos(a) * 0.0193, S + Math.sin(a) * 0.0193, MAST, 0.0146, 0.0011, 0.0011, { rz: a, r: 0.0002 }); } body.ball(glow, hdr(beam, 1.2), 0, S, MAST, 0.0011, 0.0011, 0.0011, 8);
  }

  // ---- Drum: hung on the left side, its back window shows how the cells lie inside
  const D = DRUM, z0 = FEED - 0.058, z1 = FEED + 0.058;
  body.add(lathe([[z0, 0], [z0, D.r - 0.004], [z0 + 0.004, D.r], [z0 + 0.012, D.r], [z0 + 0.0135, D.r - 0.0022], [z1 - 0.0135, D.r - 0.0022], [z1 - 0.012, D.r], [z1 - 0.004, D.r], [z1, D.r - 0.004], [z1, D.r - 0.0125], [z1 - 0.004, D.r - 0.014], [z1 - 0.004, 0]], seg(48)), armour, COAT, { x: D.x, y: D.y });
  body.box(steel, GUN, -0.062, 0.0105, (z0 + z1) / 2, 0.032, 0.013, 0.05, { r: 0.002 }); body.box(steel, GUN, -0.062, -0.0125, (z0 + z1) / 2, 0.036, 0.01, 0.05, { rz: -0.55, r: 0.002 });
  if (near) {
    for (let i = 0; i < 12; i += lite ? 2 : 1) { const a = (i / 12) * TAU, c = Math.cos(a), s = Math.sin(a); body.box(armour, COAT, D.x + c * (D.r - 0.0012), D.y + s * (D.r - 0.0012), (z0 + z1) / 2, 0.0034, 0.0105, 0.088, { rz: a, r: 0.0012 }); } // Ribs
    const face = z1 - 0.0036; body.add(lathe([[face, 0.0465], [face + 0.0004, 0.0465], [face + 0.0004, 0.021], [face, 0.021]].reverse() as P2[], 40), rubber, BLACK, { x: D.x, y: D.y });
    for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU, c = Math.cos(a), s = Math.sin(a), r = 0.0385; body.add(lathe([[0, 0.0062], [0.0012, 0.0062], [0.0018, 0.0052], [0.0018, 0.0034]], lite ? 6 : 10), steel, BRASS, { x: D.x + c * r, y: D.y + s * r, z: face }); body.add(lathe([[0, 0.0036], [0.0014, 0.0033], [0.0018, 0]], 10), glow, hdr('#3f74ff', 0.9), { x: D.x + c * r, y: D.y + s * r, z: face }); } // Ends of the cells
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; body.box(armour, COAT, D.x + Math.cos(a) * 0.0345, D.y + Math.sin(a) * 0.0345, z1 - 0.0008, 0.032, 0.0056, 0.005, { rz: a, r: 0.0014 }); }
    body.add(lathe([[0, 0.0225], [0.004, 0.0215], [0.0052, 0.019], [0.0052, 0.0125], [0.0085, 0.0115], [0.0092, 0.0095], [0.0092, 0]], 30), steel, GUN, { x: D.x, y: D.y, z: z1 - 0.003 }); body.box(polymer, AMBER, D.x, D.y, z1 + 0.0078, 0.0185, 0.0046, 0.0038, { rz: 0.6, r: 0.0013 }); // Hub and its key
  }
  // Throat where the belt leaves the drum, and lips that lead it into the receiver
  body.add(cut([[-0.196, -0.022], [-0.2035, -0.012], [-0.2035, 0.006], [-0.1995, 0.006], [-0.1985, -0.008], [-0.1845, -0.02]], 0.068, { front: true, bevel: 0.001, round: 0.002 }), steel, GUN, { z: FEED });
  for (const z of near ? [FEED - 0.0335, FEED + 0.0335] : []) { body.add(cut([[-0.179, -0.03], [-0.203, -0.016], [-0.203, 0.004], [-0.186, 0.0075], [-0.177, -0.005]], 0.0024, { front: true, bevel: 0.0006, round: 0.002 }), steel, GUN, { z }); body.add(cut([[-0.0485, 0.0375], [-0.0725, 0.0445], [-0.0765, 0.054], [-0.0735, 0.0735], [-0.0485, 0.0745]], 0.0026, { front: true, bevel: 0.0007, round: 0.002 }), steel, GUN, { z }); }
  body.add(cut([[-0.0485, 0.0745], [-0.0735, 0.0735], [-0.0835, 0.0795], [-0.0825, 0.0825], [-0.0725, 0.0775], [-0.0485, 0.0785]], 0.07, { front: true, bevel: 0.0008, round: 0.001 }), steel, GUN, { z: FEED }); body.add(cut([[-0.0485, 0.0375], [-0.0725, 0.0435], [-0.0725, 0.0405], [-0.0485, 0.034]], 0.07, { front: true, bevel: 0.0008, round: 0.001 }), steel, GUN, { z: FEED });
  if (!near) for (let i = 0; i < 6; i++) { const [x, y] = path((i + 0.5) / 6); body.rod(glow, hdr(beam, 0.8), x, y, FEED, 0.0068, 0.046, { axis: 'z', seg: 6 }); }

  // ---- Power: a ribbed hose from the motor to the drum
  if (near) {
    const way = new THREE.CatmullRomCurve3(([[-0.0375, 0.062, 0.0785], [-0.068, 0.056, 0.074], [-0.098, 0.036, 0.062], [-0.112, 0.012, 0.034], [-0.112, 0.004, -0.008]] as V3[]).map((p) => new THREE.Vector3(...p)));
    body.add(new THREE.TubeGeometry(way, 18, 0.0058, 9), tyre, SOFT, {}, 60); for (let i = 1; i < 20; i += lite ? 2 : 1) { const t = i / 20, p = way.getPointAt(t), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), way.getTangentAt(t)); body.add(new THREE.TorusGeometry(0.0062, 0.0012, 3, 9), tyre, SOFT, new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1))); }
    for (const t of [0.02, 0.98]) { const p = way.getPointAt(t), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.getTangentAt(t)); body.add(new THREE.CylinderGeometry(0.0088, 0.0088, 0.011, 8), steel, STEEL, new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1))); }
  }
  b.screen([-0.0275, 0.134, 0.0245, -0.62, -0.1, 0.036], [-0.0235, 0.112, 0.0085]);

  let right: [Hold, Solid[]] | null = null, left: Partial<Record<Fingers, [Hold, Solid[]]>> = {};
  if (near) {
    const pale = '#cdd8dc';
    print!.text('CICADA', 0.0148, { x: -0.05085, y: 0.0655, z: 0.0035, ry: LEFT }, { weight: 700, color: pale }).text('VANTRY WORKS', 0.0044, { x: -0.05085, y: 0.0545, z: 0.0035, ry: LEFT }, { color: pale }).text('SIX BARREL', 0.0044, { x: -0.05085, y: 0.0485, z: 0.0035, ry: LEFT }, { color: pale }).text('KEEP HANDS CLEAR', 0.0068, { x: -0.05085, y: 0.0155, z: -0.153, ry: LEFT }, { box: true, color: '#e8b23a' }).text('VC-606113', 0.0044, { x: -0.05085, y: 0.0195, z: 0.0035, ry: LEFT }, { color: pale })
      .text('CICADA', 0.0175, { x: 0.05085, y: 0.0425, z: -0.153, ry: -LEFT }, { weight: 700, color: pale });
    right = [{ wrist: [0.0125, -0.0725, 0.108], fore: [0.2, 0.05, -0.97], back: [0.96, 0.12, 0.22], tips: { 0: [-0.03, -0.022, -0.022], 1: [0.0015, -0.0365, -0.044] }, thumb: [0.35, -0.75, 0.7] }, [{ at: [0, -0.07, 0.0185], half: [0.0165, 0.062, 0.026], lean: -0.142, r: 0.013 }, { at: [0, 0.018, -0.02], half: [0.023, 0.0345, 0.07] }, { at: [0, -0.035, -0.039], half: [0.0055, 0.02, 0.0245], r: 0.003 }]];
    left = { hold: [{ wrist: [-0.094, BAR + 0.01, -0.15], fore: [0.93, 0.06, -0.3], back: [-0.03, 0.99, 0.1], tips: { 0: [-0.014, BAR - 0.013, -0.118] }, from: RELOADS.mg.rest, elbow: [-0.28, -0.48, 0.1] }, [{ at: [0, BAR, MID], half: [0.0145, 0.0145, 0.09], r: 0.012 }]] };
    for (const k of ['open', 'mag', 'rack'] as const) left[k] = left.hold;
  }
  // What glows when it is hot: the air round every barrel, near its mouth. It turns with them
  const hot: THREE.BufferGeometry[] = []; round(6, SPREAD, (x, y) => hot.push(new THREE.CylinderGeometry(0.0112, 0.0098, 0.12, 14, 1, true).rotateX(-Math.PI / 2).translate(x, y, -0.7)));
  return { muzzle: new THREE.Vector3(0, AXIS, -0.785), sight: S, axis: AXIS, heat: mergeGeometries(hot), right, left };
}

/** The way of the belt, 0 to 1: up out of the drum, over it, and down into the receiver. */
const WAY = new THREE.CatmullRomCurve3(([[-0.176, -0.036], [-0.1925, -0.008], [-0.187, 0.026], [-0.163, 0.05], [-0.133, 0.0615], [-0.102, 0.064], [-0.072, 0.059], [-0.034, 0.053]] as P2[]).map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal');
const path = (t: number): P2 => { const p = WAY.getPointAt(Math.min(1, Math.max(0, t))); return [p.x, p.y]; };

/** The belt: one cell in its link, drawn as often as it takes to fill the way. `move` runs it on to the given shot. */
export function belt(mat: THREE.Material): { mesh: THREE.InstancedMesh; move(shots: number): void } {
  const s = new Sculpt(), n = DETAIL.lite ? 7 : 10, turned = (pts: P2[], n: number) => { const g = new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(Math.max(r, 1e-5), z)), n).rotateX(Math.PI / 2); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g; }; s.exact = true;
  s.add(turned([[-0.026, 0], [-0.026, 0.0052], [-0.0248, 0.0066], [-0.016, 0.0066], [-0.0152, 0.0058]], n), steel, BRASS); s.add(turned([[0.0132, 0.0058], [0.014, 0.0066], [0.0228, 0.0066], [0.0236, 0.0054], [0.0246, 0.0066], [0.026, 0.0062], [0.026, 0]], n), steel, BRASS);
  s.add(turned([[-0.0154, 0.0059], [0.0134, 0.0059]], n), glow, hdr('#3f74ff', 0.95));
  for (const z of [-0.0095, 0.0075]) { s.add(turned([[z - 0.0024, 0.006], [z - 0.0018, 0.0076], [z + 0.0018, 0.0076], [z + 0.0024, 0.006]], n), steel, STEEL); s.box(steel, STEEL, STEP / 2, -0.0046, z, STEP - 0.004, 0.0016, 0.0058, { r: 0.0005 }); } // Links
  const mark = new THREE.Color(), len = WAY.getLength(), count = Math.floor(len / STEP), mesh = new THREE.InstancedMesh(s.merge(), mat, count), m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), Z = new THREE.Vector3(0, 0, 1);
  // Every third cell is darker, or a belt that moves by whole cells would seem to stand still
  let at = 0, shown = -1;
  const move = (shots: number) => {
    at = shots - at > 4 || shots < at ? shots : at + (shots - at) * 0.45; if (Math.abs(at - shown) < 0.002) return; shown = at;
    const whole = Math.floor(at), part = at - whole;
    for (let i = 0; i < count; i++) { const t = ((i + part) * STEP) / len, way = WAY.getTangentAt(t); WAY.getPointAt(t, p).setZ(FEED); m.compose(p, q.setFromAxisAngle(Z, Math.atan2(way.y, way.x)), one); mesh.setMatrixAt(i, m); mesh.setColorAt(i, mark.setScalar((i - whole + 3e6) % 3 ? 1 : 0.42)); }
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
  move(0); mesh.name = 'belt'; return { mesh, move };
}
