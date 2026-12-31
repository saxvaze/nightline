import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hdr } from '../world/materials';
import { SURF, tube, type Ring, type Surf } from '../world/sculpt';
import type { Hold, Solid } from './hands';
import type { Bench } from './meridian';
import { RELOADS, type Fingers } from './reload';
import { timber } from '../world/timber';

/**
 * The Undertow: made to throw a line from ship to ship, and rebuilt for something heavier. Navy steel, bronze and teak,
 * a barrel as thick as a wrist with two springs beside it, and a porthole to aim through. The bolt with its handle is the `slide`.
 */
const { steel, alu, armour, rubber, glow } = SURF;
/** Oiled wood, the same as on the shotgun: `grain` in `weapons.ts` draws its lines. */
const TEAK_WOOD: Surf = timber('mahogany', 'oil', 1.1);
const NAVY = 0x2a3f5c, DEEP = 0x1c2b40, STEEL = 0x98a1b0, GUN = 0x59616e, DARK = 0x3d444f, SOFT = 0x24282f, BLACK = 0x0b0d10, BRONZE = 0xb08546, TEAK = 0x70482a;
const LEFT = -Math.PI / 2, BORE = 0.03, TAU = Math.PI * 2, S = 0.106;

export function undertow(b: Bench): { muzzle: THREE.Vector3; sight: number; heat: THREE.BufferGeometry; right: [Hold, Solid[]] | null; left: Partial<Record<Fingers, [Hold, Solid[]]>> } {
  const { body, mag, slide, near, beam, print, bar, lathe, pierced, slot, both, mirror, screw } = b, prof = b.profile, seg = (n: number) => (near ? n : Math.max(8, n >> 1));
  const round = (n: number, r: number, y0: number, f: (x: number, y: number, a: number) => void, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * TAU; f(Math.cos(a) * r, y0 + Math.sin(a) * r, a); } };

  // ---- Receiver: a round-topped block between two painted plates, open on the left where the bolt runs
  bar(body, steel, GUN, mirror([[-0.0195, 0.003], [-0.0205, 0.034], [-0.0165, 0.05], [-0.0085, 0.0585]]), -0.212, 0.06, 0.0018, 0.003);
  both((e) => {
    body.add(pierced([[0.056, 0.004], [0.056, 0.036], [0.047, 0.0455], [-0.19, 0.0455], [-0.209, 0.034], [-0.209, 0.004]], 0.0052, near ? [slot(-0.1, 0.0335, 0.136, 0.0104)] : [], { bevel: 0.0016, round: 0.004 }), armour, NAVY, { x: e * 0.0225 });
    if (!near) return;
    body.box(rubber, BLACK, e * 0.0203, 0.0335, -0.1, 0.0012, 0.0108, 0.136, { r: 0.0002 }); slide.box(steel, 0xc4cad4, e * 0.0212, 0.0335, -0.115, 0.0014, 0.0074, 0.07, { r: 0.0005 });
    for (let i = 0; i < 5; i++) slide.box(rubber, BLACK, e * 0.022, 0.0335, -0.092 - i * 0.0056, 0.0004, 0.0056, 0.0018, { r: 0.0001 });
    for (const [y, z] of [[0.0115, 0.0445], [0.0395, 0.0375], [0.0115, -0.198], [0.0385, -0.186], [0.0115, -0.142]]) screw(e * 0.0252, y, z, 0.0036, z * 30 + e);
    body.add(prof([[0.03, 0.0085], [0.03, 0.0235], [0.0235, 0.0265], [-0.052, 0.0265], [-0.059, 0.0205], [-0.059, 0.0085]], 0.0026, { bevel: 0.001, round: 0.003 }), steel, BRONZE, { x: e * 0.0258 }); // Name plate
    body.box(glow, hdr(beam, 1.1), e * 0.0253, 0.0415, -0.075, 0.0006, 0.0015, 0.2, { r: 0.0002 });
  });
  // Bolt handle: a bronze ball on a stem, on the player's side
  slide.box(steel, STEEL, -0.0235, 0.0335, -0.1505, 0.006, 0.0078, 0.02, { r: 0.0016 }); slide.rod(steel, STEEL, -0.0335, 0.034, -0.1505, 0.0036, 0.019, { axis: 'x', seg: seg(14) }); slide.ball(steel, BRONZE, -0.0445, 0.0342, -0.1505, 0.0092, 0.0092, 0.0092, seg(20));
  if (near) slide.add(lathe([[0, 0.0062], [0.0018, 0.0062], [0.0026, 0.0048], [0.0026, 0.0036]], 16), steel, STEEL, { x: -0.037, y: 0.034, z: -0.1505, ry: LEFT });
  // The back, seen when aiming: a bronze cap with a ring to lash it down by
  body.add(lathe([[0.058, 0.0205], [0.064, 0.0205], [0.0662, 0.018], [0.0662, 0.0095], [0.0705, 0.0082], [0.0705, 0]], seg(28)), steel, BRONZE, { y: 0.034 });
  if (near) { round(5, 0.0142, 0.034, (x, y) => body.add(lathe([[0, 0.0024], [0.0013, 0.0022], [0.0013, 0]], 8), steel, GUN, { x, y, z: 0.066 }), 0.3); body.box(armour, DEEP, 0, 0.0592, -0.07, 0.013, 0.0022, 0.25, { r: 0.0009 }); for (let i = 0; i < 9; i++) body.box(armour, NAVY, 0, 0.0605, -0.092 - i * 0.0115, 0.0135, 0.0024, 0.0052, { r: 0.0008 }); }

  // ---- Lower half
  body.add(prof([[0.058, 0.0055], [-0.196, 0.0055], [-0.206, -0.004], [-0.192, -0.018], [-0.1605, -0.021], [-0.158, -0.04], [-0.07, -0.04], [-0.0655, -0.018], [0.036, -0.0175], [0.058, -0.0065]], 0.041, { bevel: 0.0046, round: 0.006 }), steel, DARK);
  if (near) both((e) => { screw(e * 0.0206, -0.0055, -0.046, 0.0034, e); screw(e * 0.0206, -0.003, 0.044, 0.0034, 2); body.add(lathe([[-0.001, 0.0068], [0.0014, 0.0064], [0.0018, 0.005], [0.0018, 0]], 20), steel, BRONZE, { x: e * 0.0205, y: -0.0062, z: 0.0085, ry: e * -LEFT }); body.box(steel, STEEL, e * 0.0232, -0.0042, 0.001, 0.0026, 0.0046, 0.02, { rx: 0.35, r: 0.001 }); });
  b.trigger(-0.0145, -0.0155, 0.049, 0.0385, DARK);
  // Grip and stock are one piece of teak each
  body.add(tube([[-0.128, 0.0156, 0.0262, 0, 0.0274], [-0.1235, 0.0172, 0.028, 0, 0.0264], [-0.088, 0.0172, 0.0266, 0, 0.0198], [-0.055, 0.0158, 0.0244, 0, 0.0148], [-0.03, 0.0156, 0.0264, 0, 0.0138], [-0.012, 0.0156, 0.0312, 0, 0.0146]] as Ring[], { seg: seg(30), square: 2.5, smooth: near ? 3 : 1 }), TEAK_WOOD, TEAK, {}, 60);
  if (near) { body.add(tube([[-0.1335, 0.0142, 0.024, 0, 0.0284], [-0.1325, 0.0164, 0.027, 0, 0.0282], [-0.1275, 0.0168, 0.0274, 0, 0.0274]] as Ring[], { seg: 26, square: 2.5, smooth: 1 }), steel, BRONZE, {}, 40); for (const k of [-0.078, -0.07, -0.062]) both((e) => body.box(rubber, 0x3a2614, e * 0.0166, k, 0.0185, 0.0014, 0.0022, 0.026, { rx: 0.14, r: 0.0005 })); }
  body.add(prof([[0.056, 0.036], [0.07, 0.0335], [0.07, -0.0065], [0.056, -0.0085]], 0.0375, { bevel: 0.0026 }), steel, BRONZE);
  body.add(pierced([[0.067, 0.0305], [0.105, 0.0262], [0.252, 0.0225], [0.258, 0.016], [0.258, -0.086], [0.247, -0.0915], [0.214, -0.082], [0.158, -0.044], [0.108, -0.021], [0.067, -0.0045]], 0.0305, near ? [[[0.115, 0.0005], [0.168, -0.0025], [0.176, -0.0105], [0.166, -0.0245], [0.12, -0.0115]]] : [], { bevel: 0.0062, round: 0.012, curve: near ? 4 : 1 }), TEAK_WOOD, TEAK, {}, 55);
  body.add(prof([[0.2505, 0.0252], [0.2505, -0.0935], [0.2585, -0.0925], [0.2585, 0.0242]], 0.0335, { bevel: 0.003, round: 0.004 }), steel, BRONZE); body.add(prof([[0.2575, 0.0245], [0.2575, -0.0925], [0.2695, -0.0895], [0.2735, -0.034], [0.27, 0.0215]], 0.0325, { bevel: 0.0044, round: 0.005 }), rubber, SOFT);
  if (near) { for (let i = 0; i < 8; i++) body.box(rubber, BLACK, 0, 0.0085 - i * 0.0125, 0.273 - Math.abs(i - 3.4) * 0.0005, 0.025, 0.003, 0.0022, { r: 0.0008 }); both((e) => { screw(e * 0.0168, 0.0125, 0.2545, 0.0028); screw(e * 0.0168, -0.079, 0.2545, 0.0028, 2); screw(e * 0.0189, 0.0245, 0.063, 0.0028); screw(e * 0.0189, 0.0025, 0.063, 0.0028, 1.4); }); body.add(new THREE.TorusGeometry(0.0085, 0.0017, 8, 20), steel, BRONZE, { y: -0.0705, z: 0.1985, ry: Math.PI / 2 }); }

  // ---- Barrel: thick, stepped, with bronze bands and a bell at the end
  body.add(lathe([[-0.688, 0.0082], [-0.688, 0.0142], [-0.66, 0.0136], [-0.52, 0.0142], [-0.5195, 0.0165], [-0.5, 0.0165], [-0.4995, 0.0152], [-0.455, 0.0156], [-0.4545, 0.0185], [-0.205, 0.0192]], seg(30)), steel, 0x76808f, { y: BORE });
  body.add(lathe([[-0.735, 0.0098], [-0.7365, 0.0215], [-0.734, 0.0238], [-0.729, 0.0238], [-0.7255, 0.0212], [-0.703, 0.0172], [-0.689, 0.0164], [-0.6875, 0.0184], [-0.6785, 0.0184], [-0.677, 0.014]], seg(32)), steel, BRONZE, { y: BORE }); body.add(lathe([[-0.72, 0], [-0.72, 0.0092], [-0.735, 0.0102]], seg(20)), rubber, BLACK, { y: BORE });
  if (near) {
    round(8, 0.0174, BORE, (x, y, a) => body.box(rubber, BLACK, x, y, -0.7095, 0.0026, 0.005, 0.015, { rz: a, r: 0.0009 })); // Vents in the bell
    for (const z of [-0.5975, -0.584]) body.add(new THREE.TorusGeometry(0.0141, 0.0011, 6, 30), steel, DARK, { y: BORE, z });
    body.add(new THREE.TorusGeometry(0.0168, 0.0009, 6, 34), glow, hdr(beam, 1.2), { y: BORE, z: -0.5097 });
  }
  // Two springs beside it that take the blow, in tubes with bronze caps
  both((e) => {
    body.rod(steel, DARK, e * 0.0245, 0.0185, -0.345, 0.0076, 0.27, { axis: 'z', seg: seg(18) }); body.rod(steel, STEEL, e * 0.0245, 0.0185, -0.5, 0.0042, 0.05, { axis: 'z', seg: seg(14) });
    body.add(lathe([[-0.4895, 0.0042], [-0.4895, 0.0082], [-0.488, 0.0092], [-0.478, 0.0092], [-0.4765, 0.0078]], seg(18)), steel, BRONZE, { x: e * 0.0245, y: 0.0185 });
    if (near) for (let i = 0; i < 7; i++) body.add(new THREE.TorusGeometry(0.0052, 0.0013, 5, 14), steel, STEEL, { x: e * 0.0245, y: 0.0185, z: -0.4935 - i * 0.0036 });
  });
  for (const [z, w] of [[-0.2165, 0.016], [-0.4555, 0.014], [-0.5215, 0.011]]) body.add(pierced(mirror([[-0.0335, 0.0085], [-0.0335, 0.0285], [-0.0225, 0.0455], [-0.009, 0.0535]]), w, [], { front: true, bevel: 0.0018, round: 0.006, curve: 3 }), steel, z === -0.5215 ? DARK : BRONZE, { z });
  if (near) for (const z of [-0.2165, -0.4555]) both((e) => screw(e * 0.0336, 0.0185, z, 0.003, z * 9 + e));
  // Front post inside a guard, for whoever has lost the porthole
  body.add(prof([[-0.515, 0.0515], [-0.518, 0.0635], [-0.5245, 0.0635], [-0.528, 0.0515]], 0.0042, { bevel: 0.0007, round: 0.001 }), steel, GUN);

  // ---- Fore-end of teak, with grooves for the fingers
  const rings: Ring[] = [[0.226, 0.026, 0.0165], [0.2285, 0.0292, 0.0192], [0.235, 0.0304, 0.0202]]; for (let i = 0; i < 6; i++) { const z = 0.2615 + i * 0.0232, k = Math.sin(((i + 0.5) / 6) * Math.PI) * 0.0014; rings.push([z, 0.0304 + k, 0.0204 + k], [z + 0.0148, 0.0304 + k, 0.0204 + k], [z + 0.0172, 0.0284 + k, 0.0184 + k], [z + 0.021, 0.0284 + k, 0.0184 + k]); } rings.push([0.408, 0.0302, 0.0202], [0.438, 0.029, 0.0186], [0.4465, 0.0262, 0.0158]);
  body.add(tube(near ? rings : [rings[0], rings[2], rings.at(-3)!, rings.at(-1)!], { seg: seg(28), square: 2.6, smooth: 1 }), TEAK_WOOD, TEAK, { y: 0.0005, rx: -Math.PI / 2 }, 38);
  if (near) body.add(new THREE.TorusGeometry(0.0082, 0.0016, 8, 20), steel, BRONZE, { y: -0.0275, z: -0.4255, ry: Math.PI / 2 });

  // ---- Magazine: a deep steel box with ribs, a bronze foot
  mag.add(prof([[-0.0815, 0.004], [-0.0755, -0.142], [-0.1435, -0.142], [-0.1495, 0.004]], 0.0305, { bevel: 0.0034, round: 0.004 }), armour, NAVY); mag.add(prof([[-0.0715, -0.139], [-0.071, -0.1505], [-0.0765, -0.1555], [-0.1435, -0.1555], [-0.149, -0.1505], [-0.148, -0.139]], 0.0345, { bevel: 0.003, round: 0.004 }), steel, BRONZE);
  if (near) { both((e) => { for (let i = 0; i < 4; i++) mag.box(armour, DEEP, e * 0.0152, -0.055 - i * 0.021, -0.1125 + i * 0.0009, 0.0026, 0.0105, 0.05, { rx: -0.04, r: 0.0011 }); }); mag.rod(steel, BRONZE, 0, 0.0095, -0.112, 0.0072, 0.05, { axis: 'z', seg: 18 }); mag.rod(glow, hdr(beam, 0.8), 0, 0.0095, -0.1405, 0.0052, 0.012, { axis: 'z', seg: 14 }); }

  // ---- Porthole: a bronze ring with six bolts, hinged to a foot on the receiver. What it shows is drawn by `reticle`
  body.add(prof([[0.018, 0.0585], [0.0165, 0.0665], [0.004, 0.0745], [-0.036, 0.0745], [-0.0485, 0.0665], [-0.05, 0.0585]], 0.027, { bevel: 0.0026, round: 0.003 }), alu, DARK);
  body.add(lathe([[-0.031, 0.0262], [-0.031, 0.0308], [-0.0295, 0.0328], [-0.0255, 0.0328], [-0.024, 0.0312], [-0.009, 0.0312], [-0.0075, 0.0344], [-0.0055, 0.0358], [-0.001, 0.0358], [0.001, 0.0344], [0.001, 0.0278], [-0.0005, 0.0264], [-0.031, 0.0262]], seg(48)), steel, BRONZE, { y: S });
  if (near) {
    round(6, 0.0318, S, (x, y) => body.add(lathe([[0, 0.0027], [0.0016, 0.0025], [0.0016, 0]], 6), steel, STEEL, { x, y, z: 0.0008 }), TAU / 12);
    body.add(prof([[-0.0225, S - 0.006], [-0.0225, S + 0.006], [-0.0105, S + 0.006], [-0.0105, S - 0.006]], 0.008, { bevel: 0.0016, round: 0.002 }), steel, BRONZE, { x: 0.0345 }); body.rod(steel, STEEL, 0.0382, S, -0.0165, 0.0025, 0.017, { seg: 12 }); // Hinge
    body.rod(steel, BRONZE, -0.0365, S, -0.0165, 0.0034, 0.014, { axis: 'x', seg: 14 }); body.ball(steel, STEEL, -0.0445, S, -0.0165, 0.0042, 0.0042, 0.0042, 14); // Wing nut that shuts it
    print!.pane(0.0375, 0.0375, { y: S, z: -0.0065 }, '#4f8bff').pane(0.0375, 0.0375, { y: S, z: -0.0285, rx: -0.08 }, '#ffcf7a');
  }
  b.screen([-0.0395, 0.0535, 0.047, -0.3, -0.16, 0.031], [-0.0205, 0.041, 0.036]);

  let right: [Hold, Solid[]] | null = null, left: Partial<Record<Fingers, [Hold, Solid[]]>> = {};
  if (near) {
    const ink = '#2a1c0c', pale = '#cdd8e6';
    print!.text('UNDERTOW', 0.0115, { x: -0.02715, y: 0.0186, z: -0.0145, ry: LEFT }, { weight: 700, color: ink }).text('COAST GUARD  PATTERN 40', 0.0042, { x: -0.02715, y: 0.0113, z: -0.0145, ry: LEFT }, { color: ink })
      .text('EIGHT ROUNDS', 0.0046, { x: -0.0254, y: 0.0178, z: -0.168, ry: LEFT }, { color: pale }).text('VU-400117', 0.0046, { x: -0.0254, y: 0.0112, z: -0.0985, ry: LEFT }, { color: pale }).text('40', 0.016, { x: -0.0155, y: -0.02, z: -0.111, ry: LEFT }, { weight: 700, color: pale, to: 'mag' })
      .text('UNDERTOW', 0.0115, { x: 0.02715, y: 0.0186, z: -0.0145, ry: -LEFT }, { weight: 700, color: ink });
    ({ right, left } = longGrip(RELOADS.undertow));
  }
  const hot = ([[0.0205, -0.52, -0.2], [0.0262, -0.737, -0.68]] as const).map(([r, z0, z1]) => new THREE.CylinderGeometry(r, r, z1 - z0, 20, 1, true).rotateX(Math.PI / 2).translate(0, BORE, (z0 + z1) / 2));
  return { muzzle: new THREE.Vector3(0, BORE, -0.745), sight: S, heat: mergeGeometries(hot), right, left };
}

/** Where the hands go on a long gun built round this grip, fore-end, magazine and bolt. The Raijin has them in the same places. */
export function longGrip(of: { rest: [number, number, number]; grab: [number, number, number]; rack: [number, number, number] }): { right: [Hold, Solid[]]; left: Partial<Record<Fingers, [Hold, Solid[]]>> } {
  const right: [Hold, Solid[]] = [{ wrist: [0.0125, -0.0705, 0.108], fore: [0.2, 0.05, -0.97], back: [0.96, 0.12, 0.22], tips: { 0: [-0.03, -0.012, -0.022], 1: [0.0015, -0.0365, -0.044] }, thumb: [0.35, -0.75, 0.7] }, [{ at: [0, -0.07, 0.0185], half: [0.0165, 0.062, 0.026], lean: -0.142, r: 0.013 }, { at: [0, 0.018, -0.06], half: [0.0245, 0.0375, 0.12] }, { at: [0, -0.035, -0.039], half: [0.0055, 0.02, 0.0245], r: 0.003 }]];
  const wood: Solid[] = [{ at: [0, 0.0005, -0.336], half: [0.0315, 0.0215, 0.108], r: 0.013 }, { at: [0, 0.022, -0.35], half: [0.0322, 0.018, 0.14], r: 0.008 }], box: Solid[] = [{ at: [0, -0.075, -0.1125], half: [0.0155, 0.075, 0.034], lean: 0.04, r: 0.005 }];
  const left: Partial<Record<Fingers, [Hold, Solid[]]>> = {
      hold: [{ wrist: [-0.071, -0.0345, -0.224], fore: [0.3, -0.03, -0.95], back: [-0.84, -0.52, -0.1], tips: { 0: [-0.0395, 0.0205, -0.303] }, thumb: [0.4, -0.5, 0.6], from: of.rest }, wood],
      open: [{ wrist: [-0.045, -0.02, 0.09], fore: [0.2, 0.2, -0.95], back: [-0.8, 0.4, 0], most: [0.35, 0.5, 0.3] }, []],
      mag: [{ wrist: [-0.0425, -0.124, -0.012], fore: [0.12, 0.1, -0.98], back: [-0.95, -0.25, 0], tips: { 0: [0.0155, -0.088, -0.0725] }, from: of.grab }, box],
      rack: [{ wrist: [-0.103, 0.0, -0.0775], fore: [0.34, 0.24, -0.9], back: [-0.8, 0.55, -0.1], most: [0.95, 1.25, 0.7], from: of.rack }, [{ at: [-0.0445, 0.0342, -0.1505], half: [0.0092, 0.0092, 0.0092], r: 0.009 }]],
    };
  return { right, left };
}
