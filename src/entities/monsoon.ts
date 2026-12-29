import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DETAIL } from '../world/detail';
import { hdr } from '../world/materials';
import { SURF, Sculpt, tube, type Ring } from '../world/sculpt';
import type { Hold, Solid } from './hands';
import type { Bench } from './meridian';
import { RELOADS, type Fingers } from './reload';

/**
 * The Monsoon: the machine gun of a patrol boat, taken off its post. One heavy barrel in a jacket of water, a box with
 * 150 cells hung under it, and a lid over the feed that has to be opened for the next belt. The lid is the `handle`.
 */
type P2 = [number, number];
const { steel, alu, armour, polymer, rubber, glow, tyre } = SURF;
const HULL = 0xb4bcc2, HULL2 = 0x8d979f, STEEL = 0x98a1b0, GUN = 0x59616e, DARK = 0x3d444f, POLY = 0x3a414c, SOFT = 0x24282f, BLACK = 0x0b0d10, BRASS = 0xc49a52, BOX = 0x4f5d4a, YELLOW = 0xd9a92e;
const LEFT = -Math.PI / 2, BORE = 0.032, JACKET = 0.0385, TAU = Math.PI * 2, S = 0.121;
/** Hinge of the lid, and where along the gun the belt runs. */
const HINGE = { y: 0.071, z: -0.187 }, FEED = -0.134, STEP = 0.0162;

/** Opens the lid by an angle: its back end goes up. */
export function lift(o: THREE.Object3D, by: number) { const c = Math.cos(-by), s = Math.sin(-by); o.rotation.x = -by; o.position.set(0, HINGE.y - HINGE.y * c + HINGE.z * s, HINGE.z - HINGE.y * s - HINGE.z * c); }

export function monsoon(b: Bench): { muzzle: THREE.Vector3; sight: number; heat: THREE.BufferGeometry; handle: Sculpt; right: [Hold, Solid[]] | null; left: Partial<Record<Fingers, [Hold, Solid[]]>> } {
  const { body, mag, slide, near, print, bar, lathe, pierced, slot, both, mirror, screw } = b, prof = b.profile, lite = DETAIL.lite, seg = (n: number) => (near && !lite ? n : Math.max(8, n >> 1)), lid = new Sculpt(); lid.plain = !near;
  const round = (n: number, r: number, f: (x: number, y: number, a: number) => void, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * TAU; f(Math.cos(a) * r, BORE + Math.sin(a) * r, a); } };

  // ---- Receiver: a long flat box, the feed open on both sides
  bar(body, steel, DARK, mirror([[-0.0265, -0.002], [-0.0265, 0.0615], [-0.024, 0.066]]), -0.21, 0.066, 0.0018, 0.002);
  both((e) => {
    body.add(pierced([[0.064, 0.0], [0.064, 0.056], [0.058, 0.0635], [FEED + 0.0335, 0.0635], [FEED + 0.0315, 0.0465], [FEED - 0.0315, 0.0465], [FEED - 0.0335, 0.0635], [-0.199, 0.0635], [-0.206, 0.057], [-0.206, 0.0]], 0.0056, near ? [slot(-0.017, 0.024, 0.104, 0.0092)] : [], { bevel: 0.0016, round: 0.003 }), armour, HULL, { x: e * 0.0282 });
    if (!near) return;
    body.box(rubber, BLACK, e * 0.0262, 0.024, -0.017, 0.0012, 0.0096, 0.104, { r: 0.0002 });
    for (const [y, z] of [[0.0095, 0.0525], [0.0535, 0.0505], [0.0095, -0.194], [0.0545, -0.19], [0.0095, -0.09], [0.0545, -0.0855]]) screw(e * 0.0311, y, z, 0.0036, z * 40 + e);
    for (let i = 0; i < 3; i++) body.box(armour, HULL2, e * 0.0315, 0.0155 + i * 0.0105, -0.142, 0.0022, 0.0052, 0.074 - i * 0.008, { r: 0.001 });
    body.box(glow, hdr('#bcd4ff', 0.7), e * 0.0314, 0.0405, -0.017, 0.0006, 0.0014, 0.088, { r: 0.0002 });
  });
  // Charging handle on the left. It dances with every shot
  slide.box(steel, STEEL, -0.03, 0.024, -0.045, 0.0062, 0.0074, 0.022, { r: 0.0014 }); slide.add(tube([[-0.026, 0.0062, 0.0062], [-0.024, 0.0076, 0.0076], [-0.004, 0.0082, 0.0082], [0, 0.0066, 0.0066]] as Ring[], { seg: seg(18), smooth: near ? 2 : 1 }), rubber, SOFT, { x: -0.0325, y: 0.024, z: -0.045, rz: LEFT }, 50); slide.rod(steel, STEEL, -0.034, 0.024, -0.045, 0.0044, 0.012, { axis: 'x', seg: seg(14) });
  if (near) { body.box(rubber, BLACK, 0.0272, 0.0535, FEED, 0.0014, 0.0155, 0.058, { r: 0.0003 }); body.add(pierced([[0.0305, 0.0465], [0.052, 0.036], [0.052, 0.0335], [0.0305, 0.0435]], 0.06, [], { front: true, bevel: 0.0007, round: 0.001 }), steel, GUN, { z: FEED }); } // Links leave on the right
  // Feed tray: what the belt lies on, seen when the lid is up
  body.box(steel, GUN, 0, 0.0665, -0.077, 0.049, 0.0035, 0.21, { r: 0.0008 }); if (near) { body.box(rubber, BLACK, 0.004, 0.0688, FEED, 0.012, 0.0012, 0.05, { r: 0.0002 }); body.box(glow, hdr('#bcd4ff', 0.9), 0.004, 0.0692, FEED - 0.019, 0.007, 0.0008, 0.006, { r: 0.0002 }); both((e) => body.box(steel, STEEL, e * 0.021, 0.0696, -0.045, 0.0036, 0.0034, 0.1, { r: 0.0008 })); }
  body.add(pierced([[-0.029, 0.0465], [-0.05, 0.042], [-0.0565, 0.0465], [-0.0565, 0.0495], [-0.0495, 0.046], [-0.029, 0.0505]], 0.062, [], { front: true, bevel: 0.0007, round: 0.001 }), steel, GUN, { z: FEED }); // Lip that leads it in

  // ---- Lid, hinged in front, with the notch and the ring of the sight on it
  lid.add(prof(mirror([[-0.0268, 0.0685], [-0.0285, 0.0735], [-0.0275, 0.0835], [-0.0205, 0.0905]]), 0.226, { front: true, bevel: 0.0024, round: 0.004 }), armour, HULL, { z: -0.0765 });
  if (near) {
    both((e) => { lid.box(armour, HULL2, e * 0.0155, 0.0911, -0.088, 0.0062, 0.0024, 0.14, { r: 0.001 }); lid.rod(steel, STEEL, e * 0.0215, 0.0885, 0.025, 0.0036, 0.0032, { seg: 14 }); lid.rod(steel, GUN, e * 0.025, HINGE.y, HINGE.z, 0.0068, 0.0085, { axis: 'x', seg: 18 }); });
    lid.box(steel, DARK, 0, 0.0785, 0.0375, 0.024, 0.009, 0.0046, { r: 0.0016 }); lid.box(polymer, YELLOW, 0, 0.0785, 0.0418, 0.0175, 0.0048, 0.0052, { r: 0.0014 }); // Latch
    lid.box(rubber, BLACK, 0, 0.0675, -0.08, 0.04, 0.0016, 0.19, { r: 0.0004 }); for (const x of [-0.012, 0.012]) lid.box(steel, STEEL, x, 0.066, FEED, 0.0055, 0.004, 0.036, { r: 0.001 }); // Pawls on its underside
  }
  lid.add(prof([[-0.108, 0.0895], [-0.1045, S - 0.0205], [-0.0985, S - 0.0205], [-0.0935, 0.0895]], 0.0085, { bevel: 0.0014, round: 0.002 }), steel, DARK);
  lid.add(new THREE.TorusGeometry(0.0225, 0.0021, seg(12), seg(44)), steel, DARK, { y: S, z: -0.1015 });
  if (near) { lid.add(new THREE.TorusGeometry(0.0225, 0.0008, 6, 40), glow, hdr('#bcd4ff', 0.55), { y: S, z: -0.0993 }); for (const [x, y, w, h] of [[0.0135, 0, 0.0125, 0.0009], [-0.0135, 0, 0.0125, 0.0009], [0, -0.0135, 0.0009, 0.0125]]) lid.box(steel, GUN, x, S + y, -0.1015, w, h, 0.0011, { r: 0.0002 }); lid.ball(glow, hdr('#dfe9ff', 1.6), 0, S, -0.1015, 0.0012, 0.0012, 0.0012, 10); }

  // ---- Jacket full of water round the barrel: ribs, bands, a filler cap and a hose
  const skin: P2[] = [[-0.592, 0.0125], [-0.592, JACKET - 0.007], [-0.5865, JACKET - 0.001], [-0.578, JACKET], [-0.562, JACKET]]; const ribs = near ? (lite ? 9 : 15) : 0; for (let i = 0; i < ribs; i++) { const z = -0.552 + i * (0.316 / ribs), w = 0.316 / ribs; skin.push([z, JACKET], [z + 0.0012, JACKET - 0.0028], [z + w * 0.42, JACKET - 0.0028], [z + w * 0.42 + 0.0012, JACKET]); } skin.push([-0.232, JACKET], [-0.226, JACKET - 0.001], [-0.2205, JACKET - 0.007], [-0.2205, 0.0125]);
  body.add(lathe(skin, seg(44)), armour, HULL, { y: BORE }, 30);
  for (const z of [-0.569, -0.229]) body.add(lathe([[z - 0.0065, JACKET], [z - 0.0065, JACKET + 0.0022], [z - 0.005, JACKET + 0.0034], [z + 0.005, JACKET + 0.0034], [z + 0.0065, JACKET + 0.0022], [z + 0.0065, JACKET]], seg(44)), steel, DARK, { y: BORE });
  if (near) {
    round(3, JACKET + 0.0036, (x, y, a) => { for (const z of [-0.569, -0.229]) body.box(steel, STEEL, x, y, z, 0.0056, 0.0115, 0.008, { rz: a, r: 0.0012 }); }, 0.5);
    body.add(lathe([[-0.006, 0.0088], [0.0055, 0.0088], [0.0072, 0.0072], [0.0072, 0.004], [0.0092, 0.0036], [0.0092, 0]], 20), steel, BRASS, { y: BORE + JACKET + 0.002, z: -0.531, rx: -Math.PI / 2 }); body.box(steel, BRASS, 0, BORE + JACKET + 0.012, -0.531, 0.0185, 0.0035, 0.0045, { ry: 0.6, r: 0.0012 }); // Filler cap
    const hose = new THREE.CatmullRomCurve3([[-0.0375, 0.03, -0.249], [-0.0525, 0.022, -0.236], [-0.0525, 0.004, -0.222], [-0.038, -0.006, -0.212], [-0.022, -0.004, -0.2]].map((p) => new THREE.Vector3(...(p as [number, number, number])))); body.add(new THREE.TubeGeometry(hose, 18, 0.0052, 10), tyre, SOFT, {}, 60);
    body.box(polymer, YELLOW, -JACKET - 0.0004, BORE + 0.0045, -0.395, 0.0012, 0.0115, 0.052, { r: 0.0004 });
  }
  // Barrel in the open, and a cone that hides the flash
  body.add(lathe([[-0.664, 0.0064], [-0.664, 0.0105], [-0.6, 0.0112], [-0.5985, 0.0145], [-0.591, 0.0145]], seg(24)), steel, 0x707a89, { y: BORE }); body.add(lathe([[-0.742, 0.0192], [-0.7435, 0.0212], [-0.738, 0.0216], [-0.673, 0.0132], [-0.6625, 0.0132], [-0.661, 0.0112]], seg(30)), steel, GUN, { y: BORE }); body.add(lathe([[-0.68, 0], [-0.68, 0.0072], [-0.7425, 0.0194]], seg(24)), rubber, BLACK, { y: BORE });
  if (near) round(8, 0.0172, (x, y, a) => body.box(rubber, BLACK, x, y, -0.7065, 0.004, 0.0042, 0.036, { rz: a, rx: 0, r: 0.0012 }));
  // Rest for the left hand under the jacket, and two legs folded along it
  body.add(prof([[-0.2255, -0.0025], [-0.2255, -0.0225], [-0.239, -0.0275], [-0.41, -0.0275], [-0.4225, -0.0185], [-0.4225, -0.0025]], 0.0475, { bevel: 0.0062, round: 0.007 }), polymer, POLY);
  if (near) both((e) => { for (let i = 0; i < 8; i++) body.box(rubber, SOFT, e * 0.0236, -0.0145, -0.2565 - i * 0.0192, 0.0024, 0.0145, 0.0092, { rx: 0.25, r: 0.0009 }); });
  both((e) => { body.rod(steel, GUN, e * 0.0335, -0.0045, -0.507, 0.0058, 0.148, { axis: 'z', seg: seg(14) }); body.rod(steel, STEEL, e * 0.0335, -0.0045, -0.4295, 0.0042, 0.03, { axis: 'z', seg: seg(12) }); body.add(prof([[-0.408, -0.01], [-0.4145, 0.002], [-0.4035, 0.002], [-0.3955, -0.01]], 0.0165, { bevel: 0.002, round: 0.002 }), rubber, SOFT, { x: e * 0.0335, y: -0.0005 }); });
  body.box(steel, DARK, 0, -0.0035, -0.576, 0.078, 0.0125, 0.0155, { r: 0.0032 });

  // ---- Lower half, grip, and a short stock with a pad
  body.add(prof([[0.066, 0.002], [-0.085, 0.002], [-0.09, -0.008], [-0.078, -0.0185], [0.036, -0.0185], [0.066, -0.008]], 0.046, { bevel: 0.0042, round: 0.005 }), polymer, POLY);
  b.trigger(-0.0145, -0.0155, 0.052, 0.0385, POLY); b.grip([[-0.128, 0.0162, 0.027, 0, 0.0268], [-0.116, 0.0166, 0.0265, 0, 0.0246], [-0.088, 0.0172, 0.0265, 0, 0.0196], [-0.055, 0.0159, 0.0245, 0, 0.0146], [-0.03, 0.0155, 0.0264, 0, 0.0136], [-0.012, 0.0152, 0.031, 0, 0.0146]], POLY, SOFT);
  body.add(prof([[0.064, 0.058], [0.0775, 0.053], [0.0775, -0.007], [0.064, -0.0095]], 0.044, { bevel: 0.003 }), steel, DARK);
  both((e) => body.rod(steel, STEEL, e * 0.0135, 0.0385, 0.147, 0.0068, 0.15, { axis: 'z', seg: seg(16) })); body.rod(steel, GUN, 0, 0.0045, 0.142, 0.0085, 0.14, { axis: 'z', seg: seg(18) });
  if (near) for (let i = 0; i < 9; i++) body.add(new THREE.TorusGeometry(0.0098, 0.0017, 6, 20), steel, DARK, { y: 0.0045, z: 0.088 + i * 0.0105 }); // The spring that takes the kick
  body.add(prof([[0.206, 0.051], [0.206, -0.062], [0.222, -0.066], [0.2285, -0.02], [0.2265, 0.04], [0.219, 0.053]], 0.04, { bevel: 0.0052, round: 0.006 }), rubber, SOFT); body.add(prof([[0.1985, 0.0495], [0.1985, -0.0585], [0.2075, -0.0605], [0.2075, 0.0515]], 0.037, { bevel: 0.0026, round: 0.003 }), alu, GUN);
  if (near) { for (let i = 0; i < 7; i++) body.box(rubber, BLACK, 0, 0.034 - i * 0.0135, 0.2266 - Math.abs(i - 3) * 0.0006, 0.03, 0.0034, 0.0026, { r: 0.0009 }); both((e) => { screw(e * 0.0221, 0.0445, 0.0708, 0.003); screw(e * 0.0221, 0.0055, 0.0708, 0.003, 2); }); }

  // ---- Box with the belt, hung under the feed: steel, dented, with a yellow stripe and a strap
  const X = -0.036; mag.box(armour, BOX, X, -0.0745, -0.1455, 0.0835, 0.0985, 0.115, { r: 0.0052 }); mag.box(armour, BOX, X, -0.0215, -0.1455, 0.0875, 0.0125, 0.119, { r: 0.0038 });
  if (near) {
    for (const y of [-0.052, -0.1]) mag.box(armour, 0x43503f, X, y, -0.1455, 0.0865, 0.0062, 0.118, { r: 0.002 }); mag.box(polymer, YELLOW, X - 0.0424, -0.0775, -0.1455, 0.0016, 0.0115, 0.1, { r: 0.0005 }); mag.box(steel, STEEL, X, -0.0305, -0.0862, 0.022, 0.026, 0.0034, { r: 0.0012 }); mag.rod(steel, GUN, X, -0.0215, -0.0842, 0.0032, 0.028, { axis: 'x', seg: 12 }); // Clasp on the side the player sees
    mag.box(rubber, BLACK, X - 0.0195, -0.0148, FEED, 0.036, 0.0016, 0.056, { r: 0.0004 }); for (const z of [FEED - 0.031, FEED + 0.031]) mag.box(steel, GUN, X - 0.0195, -0.011, z, 0.04, 0.0075, 0.0026, { r: 0.0008 });
  }
  b.screen([-0.0475, 0.0665, 0.0525, -0.32, -0.16, 0.034], [-0.0265, 0.0525, 0.043]);

  let right: [Hold, Solid[]] | null = null, left: Partial<Record<Fingers, [Hold, Solid[]]>> = {};
  if (near) {
    const ink = '#1d242b';
    print!.text('MONSOON', 0.0128, { x: -0.03125, y: 0.0515, z: -0.0225, ry: LEFT }, { weight: 700, color: ink }).text('BOAT 7', 0.0056, { x: -0.03125, y: 0.0108, z: -0.0505, ry: LEFT }, { color: ink }).text('VM-150033', 0.0046, { x: -0.03125, y: 0.0108, z: 0.0225, ry: LEFT }, { color: ink })
      .text('KEEP FILLED', 0.0066, { x: -JACKET - 0.0014, y: BORE + 0.0045, z: -0.395, ry: LEFT }, { weight: 700, color: ink }).text('MONSOON', 0.0128, { x: 0.03125, y: 0.0515, z: -0.0225, ry: -LEFT }, { weight: 700, color: ink });
    right = [{ wrist: [0.0125, -0.0715, 0.108], fore: [0.2, 0.05, -0.97], back: [0.96, 0.12, 0.22], tips: { 0: [-0.03, -0.0215, -0.022], 1: [0.0015, -0.0365, -0.046] }, thumb: [0.35, -0.75, 0.7] }, [{ at: [0, -0.07, 0.0185], half: [0.0163, 0.062, 0.026], lean: -0.142, r: 0.013 }, { at: [0, 0.018, -0.02], half: [0.0235, 0.0365, 0.075] }, { at: [0, -0.035, -0.041], half: [0.0055, 0.02, 0.026], r: 0.003 }]];
    const rest: Solid[] = [{ at: [0, -0.015, -0.324], half: [0.0242, 0.0128, 0.098], r: 0.008 }, { at: [0, BORE, -0.4], half: [JACKET, JACKET, 0.17], r: JACKET - 0.002 }], box: Solid[] = [{ at: [X, -0.072, -0.1455], half: [0.0438, 0.053, 0.0595], r: 0.006 }], knob: Solid[] = [{ at: [-0.0455, 0.024, -0.045], half: [0.0135, 0.008, 0.008], r: 0.007 }];
    left = {
      hold: [{ wrist: [-0.066, -0.0475, -0.224], fore: [0.3, -0.03, -0.95], back: [-0.78, -0.61, -0.1], tips: { 0: [-0.0405, 0.008, -0.303] }, thumb: [0.4, -0.5, 0.6], from: RELOADS.monsoon.rest }, rest],
      open: [{ wrist: [-0.055, -0.03, 0.09], fore: [0.2, 0.2, -0.95], back: [-0.8, 0.4, 0], most: [0.35, 0.5, 0.3] }, []],
      mag: [{ wrist: [-0.1, -0.126, -0.05], fore: [0.1, 0.06, -0.99], back: [-0.82, -0.57, 0], tips: { 0: [-0.0815, -0.045, -0.114] }, from: RELOADS.monsoon.grab }, box],
      rack: [{ wrist: [-0.105, -0.0085, 0.028], fore: [0.34, 0.24, -0.9], back: [-0.8, 0.55, -0.1], most: [0.95, 1.25, 0.7], from: RELOADS.monsoon.rack }, knob],
    };
  }
  const hot = ([[0.0155, -0.665, -0.594], [0.0225, -0.742, -0.69]] as const).map(([r, z0, z1]) => new THREE.CylinderGeometry(r, r * 0.86, z1 - z0, 20, 1, true).rotateX(-Math.PI / 2).translate(0, BORE, (z0 + z1) / 2));
  return { muzzle: new THREE.Vector3(0, BORE, -0.75), sight: S, heat: mergeGeometries(hot), handle: lid, right, left };
}

/** The way of the belt: out of the box, over the lip and in under the lid. */
const WAY = new THREE.CatmullRomCurve3([[-0.054, -0.028], [-0.0665, -0.006], [-0.0715, 0.018], [-0.068, 0.041], [-0.053, 0.0555], [-0.032, 0.0585], [-0.012, 0.0775], [0.006, 0.0775]].map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal');
/** Cells in their links from the box to the feed. `show` runs them on as rounds are fired, and lets the end of the belt be seen when few are left. */
export function cells(mat: THREE.Material): { mesh: THREE.InstancedMesh; show(rounds: number): void } {
  const s = new Sculpt(), n = DETAIL.lite ? 7 : 12, turned = (pts: P2[]) => { const g = new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(Math.max(r, 1e-5), z)), n).rotateX(Math.PI / 2); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g; }; s.exact = true;
  s.add(turned([[-0.029, 0], [-0.028, 0.0022], [-0.0185, 0.0046], [-0.0125, 0.0052]]), glow, hdr('#cfe0ff', 0.75)); s.add(turned([[-0.0128, 0.005], [-0.011, 0.0067], [0.02, 0.007], [0.0208, 0.0058], [0.0222, 0.0058], [0.023, 0.007], [0.0255, 0.007], [0.026, 0.0062], [0.026, 0]]), steel, BRASS);
  for (const z of [-0.0045, 0.0115]) { s.add(turned([[z - 0.0026, 0.0068], [z - 0.002, 0.0079], [z + 0.002, 0.0079], [z + 0.0026, 0.0068]]), steel, GUN); s.box(steel, GUN, STEP / 2, -0.0052, z, STEP - 0.004, 0.0016, 0.006, { r: 0.0005 }); }
  const len = WAY.getLength(), count = Math.floor(len / STEP), mesh = new THREE.InstancedMesh(s.merge(), mat, count), m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), none = new THREE.Vector3(1e-4, 1e-4, 1e-4), Z = new THREE.Vector3(0, 0, 1), tint = new THREE.Color();
  let at = 0, shown = -1;
  const show = (rounds: number) => {
    const fired = 150 - rounds; at = Math.abs(fired - at) > 4 || fired < at ? fired : at + (fired - at) * 0.5; if (Math.abs(at - shown) < 0.002) return; shown = at;
    const whole = Math.floor(at), part = at - whole;
    for (let i = 0; i < count; i++) { const t = Math.min(1, ((i + part) * STEP) / len), way = WAY.getTangentAt(t); WAY.getPointAt(t, p).setZ(FEED); mesh.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(Z, Math.atan2(way.y, way.x)), i >= count - rounds ? one : none)); mesh.setColorAt(i, tint.setScalar((i - whole + 3e6) % 5 ? 1 : 0.5)); }
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
  show(150); mesh.name = 'belt'; return { mesh, show };
}
