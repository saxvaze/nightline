import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hdr } from '../world/materials';
import { SURF, tube, type Ring } from '../world/sculpt';
import type { Hold, Solid } from './hands';
import type { Bench } from './meridian';
import { RELOADS, type Fingers } from './reload';
import { longGrip } from './undertow';

/**
 * The Raijin: one shot at a time, from one hill to the next. Forest green over graphite, a barrel as long as an arm with
 * copper coils round it that drive the round, a brake like a fist, two legs folded under it, and a telescope on top.
 * Grip, fore-end, magazine and bolt are where the Undertow has them, so the hands know their way.
 */
const { steel, alu, armour, rubber, glow } = SURF;
const GREEN = 0x3d4a3c, MOSS = 0x2b352c, STEEL = 0x9aa0a6, GRAPHITE = 0x3a3d43, DARK = 0x26282d, BLACK = 0x0b0c0e, COPPER = 0xb06a3c, BONE = 0xb9b29c, SOFT = 0x202225;
const LEFT = -Math.PI / 2, BORE = 0.03, TAU = Math.PI * 2;
/** The middle of the telescope. */
const S = 0.108;

export function raijin(b: Bench): { muzzle: THREE.Vector3; sight: number; heat: THREE.BufferGeometry; right: [Hold, Solid[]] | null; left: Partial<Record<Fingers, [Hold, Solid[]]>> } {
  const { body, mag, slide, near, beam, print, bar, lathe, pierced, slot, both, mirror, screw } = b, prof = b.profile, seg = (n: number) => (near ? n : Math.max(8, n >> 1));
  const round = (n: number, r: number, y0: number, f: (x: number, y: number, a: number) => void, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * TAU; f(Math.cos(a) * r, y0 + Math.sin(a) * r, a); } };

  // ---- Receiver: a graphite block, square at the bottom and faceted on top, open on the left for the bolt
  bar(body, steel, GRAPHITE, mirror([[-0.0205, 0.003], [-0.0215, 0.032], [-0.0145, 0.0535], [-0.0075, 0.0575]]), -0.236, 0.062, 0.0016, 0.0014);
  both((e) => {
    body.add(pierced([[0.058, 0.004], [0.058, 0.03], [0.046, 0.043], [-0.176, 0.043], [-0.222, 0.026], [-0.232, 0.004]], 0.0054, near ? [slot(-0.1, 0.0335, 0.136, 0.0104)] : [], { bevel: 0.0018, round: 0.003 }), armour, GREEN, { x: e * 0.0232 });
    if (!near) return;
    body.box(rubber, BLACK, e * 0.021, 0.0335, -0.1, 0.0012, 0.0108, 0.136, { r: 0.0002 }); slide.box(steel, 0xc4c9d0, e * 0.0216, 0.0335, -0.115, 0.0014, 0.0074, 0.07, { r: 0.0005 });
    for (let i = 0; i < 6; i++) slide.box(rubber, BLACK, e * 0.0224, 0.0335, -0.09 - i * 0.005, 0.0004, 0.0056, 0.0015, { r: 0.0001 });
    for (const [y, z] of [[0.0115, 0.047], [0.0345, 0.0385], [0.0115, -0.214], [0.0375, -0.166], [0.0115, -0.142]]) screw(e * 0.026, y, z, 0.0034, z * 40 + e);
    body.box(glow, hdr(beam, 0.75), e * 0.0262, 0.0195, -0.09, 0.0006, 0.0014, 0.16, { r: 0.0002 });
  });
  // The bolt: a steel stem and a bone-coloured knob, on the player's side
  slide.box(steel, STEEL, -0.0235, 0.0335, -0.1505, 0.006, 0.0078, 0.02, { r: 0.0016 }); slide.rod(steel, STEEL, -0.0335, 0.034, -0.1505, 0.0036, 0.019, { axis: 'x', seg: seg(14) }); slide.ball(armour, BONE, -0.0445, 0.0342, -0.1505, 0.0092, 0.0092, 0.0092, seg(20));
  if (near) slide.add(lathe([[0, 0.0062], [0.0018, 0.0062], [0.0026, 0.0048], [0.0026, 0.0036]], 16), steel, COPPER, { x: -0.037, y: 0.034, z: -0.1505, ry: LEFT });
  body.add(lathe([[0.058, 0.0195], [0.066, 0.0195], [0.0682, 0.017], [0.0682, 0.0085], [0.0725, 0.0075], [0.0725, 0]], seg(26)), steel, GRAPHITE, { y: 0.032 });

  // ---- Lower half, trigger, grip
  body.add(prof([[0.058, 0.0055], [-0.196, 0.0055], [-0.206, -0.004], [-0.192, -0.018], [-0.1605, -0.021], [-0.158, -0.04], [-0.07, -0.04], [-0.0655, -0.018], [0.036, -0.0175], [0.058, -0.0065]], 0.041, { bevel: 0.0046, round: 0.005 }), steel, DARK);
  if (near) both((e) => { screw(e * 0.0206, -0.0055, -0.046, 0.0034, e); screw(e * 0.0206, -0.003, 0.044, 0.0034, 2); });
  b.trigger(-0.0145, -0.0155, 0.049, 0.0385, DARK);
  body.add(tube([[-0.128, 0.0156, 0.0262, 0, 0.0274], [-0.1235, 0.0172, 0.028, 0, 0.0264], [-0.088, 0.0172, 0.0266, 0, 0.0198], [-0.055, 0.0158, 0.0244, 0, 0.0148], [-0.03, 0.0156, 0.0264, 0, 0.0138], [-0.012, 0.0156, 0.0312, 0, 0.0146]] as Ring[], { seg: seg(30), square: 2.6, smooth: near ? 3 : 1 }), rubber, SOFT, {}, 60);
  if (near) for (let k = 0; k < 7; k++) both((e) => body.box(rubber, BLACK, e * 0.0166, -0.052 - k * 0.0088, 0.0165 + k * 0.0014, 0.0014, 0.0032, 0.026, { r: 0.0005 }));

  // ---- Stock: a skeleton with a cheek rest that can be raised, low enough to see over
  body.add(prof([[0.056, 0.036], [0.07, 0.0335], [0.07, -0.0065], [0.056, -0.0085]], 0.0375, { bevel: 0.0026 }), steel, GRAPHITE);
  body.add(pierced([[0.067, 0.0305], [0.11, 0.024], [0.252, 0.0225], [0.258, 0.016], [0.258, -0.086], [0.247, -0.0915], [0.216, -0.083], [0.17, -0.05], [0.108, -0.021], [0.067, -0.0045]], 0.0285, near ? [[[0.12, 0.004], [0.228, 0.004], [0.232, -0.002], [0.232, -0.05], [0.222, -0.053], [0.176, -0.03], [0.124, -0.0095]]] : [], { bevel: 0.0056, round: 0.007 }), armour, GREEN);
  body.add(prof([[0.12, 0.024], [0.126, 0.0325], [0.222, 0.0325], [0.232, 0.0235]], 0.026, { bevel: 0.005, round: 0.005 }), rubber, SOFT); if (near) for (const z of [0.142, 0.206]) body.rod(steel, STEEL, 0, 0.019, z, 0.0042, 0.02, { seg: 14 });
  body.add(prof([[0.2575, 0.0245], [0.2575, -0.0925], [0.2715, -0.0895], [0.2755, -0.034], [0.272, 0.0215]], 0.0325, { bevel: 0.0044, round: 0.005 }), rubber, SOFT);

  // ---- Barrel: long and fluted, with three copper coils in cages, then the brake
  body.add(lathe([[-0.94, 0.0076], [-0.94, 0.0118], [-0.62, 0.0132], [-0.46, 0.0142], [-0.4595, 0.0172], [-0.23, 0.0182]], seg(30)), steel, 0x5a6068, { y: BORE });
  if (near) round(8, 0.0128, BORE, (x, y, a) => body.box(rubber, BLACK, x, y, -0.565, 0.0012, 0.0032, 0.15, { rz: a, r: 0.0005 }));
  for (const z of [-0.5, -0.69, -0.83]) {
    const r = z === -0.5 ? 0.0225 : 0.0205;
    for (const e of [-1, 1]) body.add(lathe([[-0.004, 0.0125], [-0.004, r + 0.0032], [-0.0025, r + 0.0046], [0.0025, r + 0.0046], [0.004, r + 0.0032], [0.004, 0.0125]], seg(28)), steel, GRAPHITE, { y: BORE, z: z + e * 0.026 });
    body.add(lathe([[-0.022, 0.0125], [-0.022, r - 0.002], [0.022, r - 0.002], [0.022, 0.0125]], seg(28)), steel, COPPER, { y: BORE, z });
    if (near) { for (let i = 0; i < 10; i++) body.add(new THREE.TorusGeometry(r - 0.0015, 0.0019, 6, 30), steel, COPPER, { y: BORE, z: z - 0.0198 + i * 0.0044 }); body.add(new THREE.TorusGeometry(r + 0.0036, 0.0009, 6, 34), glow, hdr(beam, 1), { y: BORE, z: z - 0.0302 }); }
    round(3, r + 0.0018, BORE, (x, y, a) => body.box(steel, GRAPHITE, x, y, z, 0.0042, 0.0062, 0.052, { rz: a, r: 0.0012 }), TAU / 12);
  }
  body.add(pierced([[-0.932, -0.0125], [-0.932, 0.0125], [-0.944, 0.0195], [-1.03, 0.0195], [-1.044, 0.0135], [-1.044, -0.0135], [-1.03, -0.0195], [-0.944, -0.0195]], 0.031, near ? [slot(-0.962, 0, 0.012, 0.025), slot(-0.988, 0, 0.012, 0.025), slot(-1.014, 0, 0.012, 0.025)] : [], { bevel: 0.0042, round: 0.004 }), steel, GRAPHITE, { y: BORE });
  body.add(lathe([[-1.036, 0], [-1.036, 0.0094], [-1.0465, 0.0104]], seg(20)), rubber, BLACK, { y: BORE });

  // ---- Fore-end: a green shell with slots along both sides, and the two legs folded under it
  const rings: Ring[] = [[0.226, 0.0265, 0.0175], [0.2295, 0.0296, 0.0198], [0.3, 0.0304, 0.0206], [0.42, 0.0296, 0.0198], [0.446, 0.0276, 0.018], [0.4495, 0.024, 0.015]];
  body.add(tube(rings, { seg: seg(28), square: 3.4, smooth: 1 }), armour, GREEN, { y: 0.0005, rx: -Math.PI / 2 }, 38);
  both((e) => {
    if (near) for (let i = 0; i < 4; i++) body.box(rubber, BLACK, e * 0.0293, 0.0045, -0.262 - i * 0.045, 0.0032, 0.0072, 0.03, { r: 0.0014 });
    body.rod(alu, DARK, e * 0.0125, -0.0275, -0.545, 0.0052, 0.21, { axis: 'z', seg: seg(14) }); body.rod(steel, STEEL, e * 0.0125, -0.0275, -0.672, 0.0034, 0.06, { axis: 'z', seg: seg(12) }); body.ball(rubber, SOFT, e * 0.0125, -0.0275, -0.704, 0.0078, 0.0078, 0.0095, seg(14));
  });
  body.add(prof([[-0.425, -0.0165], [-0.425, -0.0325], [-0.4405, -0.0365], [-0.4625, -0.0365], [-0.466, -0.0165]], 0.04, { bevel: 0.003, round: 0.003 }), steel, GRAPHITE);

  // ---- Magazine: short and square, five long rounds
  mag.add(prof([[-0.0815, 0.004], [-0.0775, -0.112], [-0.1455, -0.112], [-0.1495, 0.004]], 0.0325, { bevel: 0.0034, round: 0.004 }), armour, MOSS); mag.add(prof([[-0.0735, -0.109], [-0.073, -0.1205], [-0.0785, -0.1255], [-0.1455, -0.1255], [-0.151, -0.1205], [-0.15, -0.109]], 0.0365, { bevel: 0.003, round: 0.004 }), rubber, SOFT);
  if (near) { both((e) => { for (let i = 0; i < 3; i++) mag.box(armour, GREEN, e * 0.0162, -0.05 - i * 0.02, -0.1135 + i * 0.0008, 0.0026, 0.0105, 0.05, { rx: -0.035, r: 0.0011 }); }); mag.rod(steel, COPPER, 0, 0.0095, -0.112, 0.0076, 0.05, { axis: 'z', seg: 18 }); mag.rod(glow, hdr(beam, 0.8), 0, 0.0095, -0.1405, 0.0052, 0.012, { axis: 'z', seg: 14 }); }

  // ---- The telescope: two rings on a rail, a tube with three turrets, a wide front glass under a hood
  b.rail(0.0605, -0.225, 0.04);
  for (const z of [-0.02, -0.165]) { body.add(pierced(mirror([[-0.0125, 0.063], [-0.0145, 0.08], [-0.0215, S - 0.009], [-0.0215, S + 0.009], [-0.0125, S + 0.0205]]), 0.016, [], { front: true, bevel: 0.002, round: 0.004, curve: 3 }), alu, DARK, { z }); if (near) both((e) => screw(e * 0.0218, S, z, 0.003, z * 30)); }
  body.add(lathe([[0.075, 0.0165], [0.075, 0.0212], [0.0725, 0.0228], [0.038, 0.0228], [0.032, 0.0212], [0.012, 0.0165], [-0.215, 0.0165], [-0.255, 0.0262], [-0.262, 0.0278], [-0.345, 0.0278], [-0.349, 0.0262], [-0.349, 0.0236], [-0.318, 0.0232]], seg(40)), alu, GRAPHITE, { y: S });
  body.add(lathe([[-0.322, 0], [-0.3225, 0.0234]], seg(36)), steel, 0x241a3c, { y: S }); body.add(lathe([[0.0688, 0.0168], [0.0692, 0]], seg(30)), steel, 0x14101f, { y: S });
  body.rod(alu, DARK, 0, S + 0.022, -0.092, 0.0105, 0.018, { seg: seg(24) }); body.rod(alu, DARK, 0.022, S, -0.092, 0.0105, 0.018, { axis: 'x', seg: seg(24) }); body.rod(alu, DARK, -0.0205, S, -0.092, 0.0088, 0.013, { axis: 'x', seg: seg(24) });
  if (near) {
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; body.box(rubber, BLACK, Math.cos(a) * 0.0106, S + 0.025, -0.092 + Math.sin(a) * 0.0106, 0.0011, 0.009, 0.0011, { ry: -a, r: 0.0003 }); }
    for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; body.box(rubber, BLACK, Math.cos(a) * 0.0232, S + Math.sin(a) * 0.0232, 0.052, 0.0016, 0.0022, 0.026, { rz: a, r: 0.0004 }); }
    body.add(new THREE.TorusGeometry(0.0281, 0.0008, 6, 44), glow, hdr(beam, 0.6), { y: S, z: -0.27 }); body.box(armour, BONE, 0, S + 0.0315, -0.092, 0.002, 0.0012, 0.008, { r: 0.0003 });
  }
  b.screen([-0.0395, 0.0535, 0.047, -0.3, -0.16, 0.031], [-0.0205, 0.041, 0.036]);

  let right: [Hold, Solid[]] | null = null, left: Partial<Record<Fingers, [Hold, Solid[]]>> = {};
  if (near) {
    const pale = '#d8d2bd';
    print!.text('RAIJIN', 0.0125, { x: -0.0262, y: 0.0268, z: 0.0135, ry: LEFT }, { weight: 700, color: pale }).text('雷神', 0.0125, { x: -0.0262, y: 0.0125, z: -0.184, ry: LEFT }, { weight: 700, color: pale })
      .text('ONE SHOT.  THEN MOVE.', 0.0042, { x: -0.0262, y: 0.0105, z: 0.0035, ry: LEFT }, { color: pale }).text('5', 0.02, { x: -0.0166, y: -0.022, z: -0.113, ry: LEFT }, { weight: 700, color: pale, to: 'mag' })
      .text('RAIJIN', 0.0125, { x: 0.0262, y: 0.0268, z: 0.0135, ry: -LEFT }, { weight: 700, color: pale });
    ({ right, left } = longGrip(RELOADS.raijin));
  }
  const hot = ([[0.0142, -0.93, -0.72], [0.0192, -1.046, -0.94]] as const).map(([r, z0, z1]) => new THREE.CylinderGeometry(r, r, z1 - z0, 20, 1, true).rotateX(Math.PI / 2).translate(0, BORE, (z0 + z1) / 2));
  return { muzzle: new THREE.Vector3(0, BORE, -1.05), sight: S, heat: mergeGeometries(hot), right, left };
}
