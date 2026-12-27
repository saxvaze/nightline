import * as THREE from 'three';
import { SURF, Sculpt, tube, type Place, type Ring, type V3 } from '../world/sculpt';
import { DETAIL } from '../world/detail';
import { LATIN } from '../world/textures';
import type { Hold, Solid } from './hands';
import type { Bench } from './meridian';
import { RELOADS, type Fingers } from './reload';
import { round } from './rocket';

/**
 * The Bonsho: a steel tube for the right shoulder with a ring of cast bronze round its mouth, made like the rim of a
 * temple bell. The front of the tube opens like a chest: its upper half is the `slide`, and `lid` turns it on its hinge.
 * The round goes in from the front, so its head stands out of the mouth for as long as it is loaded.
 */
type P2 = [number, number];
const { steel, alu, polymer, rubber, armour, metal } = SURF;
const COAT = 0x59654a, STEEL = 0x98a1b0, GUN = 0x59616e, DARK = 0x3d444f, POLY = 0x3a414c, SOFT = 0x24282f, BLACK = 0x0b0d10, BRONZE = 0xa8783a;
const LEFT = -Math.PI / 2, TAU = Math.PI * 2;
/** Middle of the tube above the grip, its radius outside and inside, and where the lid begins and ends. */
const AX = 0.084, OUT = 0.06, IN = 0.0535, LID = { from: -0.47, to: -0.265 }, HINGE = { x: 0.0615, y: AX };
/** Where the head of the round lies when it is home. */
const HOME = -0.545;
/** Middle of the sight, seen from the grip. */
export const SIGHT = { x: -0.118, y: 0.203, z: -0.115, w: 0.066, h: 0.052 };

/** Folds the sight up from where it lies on the tube, 0 to 1. */
export function raise(sight: THREE.Object3D, up: number) { const a = -1.42 * (1 - up * up * (3 - 2 * up)), c = Math.cos(a), s = Math.sin(a), x = SIGHT.x, y = AX + 0.0475; sight.rotation.z = a; sight.position.set(x - x * c + y * s, y - x * s - y * c, 0); }
/** Turns the upper half of the front open, by an angle. */
export function lid(slide: THREE.Object3D, by: number) { const c = Math.cos(-by), s = Math.sin(-by); slide.rotation.z = -by; slide.position.set(HINGE.x - HINGE.x * c + HINGE.y * s, HINGE.y - HINGE.x * s - HINGE.y * c, 0); }

export function bonsho(b: Bench): { muzzle: THREE.Vector3; sight: number; heat: THREE.BufferGeometry; handle: Sculpt; right: [Hold, Solid[]] | null; left: Partial<Record<Fingers, [Hold, Solid[]]>> } {
  const { body, mag, slide, near, beam, print, lathe, both, screw } = b, prof = b.profile, lite = DETAIL.lite, seg = (n: number) => (near && !lite ? n : Math.max(8, Math.round(n * 0.54))), on: Place = { y: AX }, eye = new Sculpt(); eye.plain = !near;
  /** Part of a pipe wall: `from` and `to` go round from the bottom over the right side to the top (half a turn). */
  const shell = (pts: P2[], from: number, to: number, n: number) => { const g = new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(r, z)), n, from * TAU, (to - from) * TAU).rotateX(Math.PI / 2); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g; };
  const pipe = (z0: number, z1: number, r0: number, r1: number): P2[] => [[z0, r1], [z0, r0 - 0.001], [z0 + 0.001, r0], [z1 - 0.001, r0], [z1, r0 - 0.001], [z1, r1], [z0, r1]];
  /** A place on the tube: `a` in radians from the top towards the left. */
  const spot = (a: number, r: number, z: number, turn = 0): Place => ({ x: -Math.sin(a) * r, y: AX + Math.cos(a) * r, z, rz: a + turn });
  /** The same place for something that was turned about z and now looks outwards. */
  const out = (a: number, r: number, z: number) => new THREE.Matrix4().makeTranslation(-Math.sin(a) * r, AX + Math.cos(a) * r, z).multiply(new THREE.Matrix4().makeRotationZ(a)).multiply(new THREE.Matrix4().makeRotationX(LEFT));
  const bolt = (s: Sculpt, a: number, r: number, z: number, size = 0.0036) => { if (!near) return; const p = spot(a, r, z); s.add(new THREE.CylinderGeometry(size, size * 1.1, 0.003, 6), steel, STEEL, p); };

  // ---- The tube: painted steel, open at the front, flared at the back
  body.add(lathe(pipe(LID.to, 0.19, OUT, IN), seg(48)), armour, COAT, on);
  body.add(shell(pipe(LID.from, LID.to + 0.0005, OUT, IN), 0.75, 1.25, seg(24)), armour, COAT, on);
  for (const e of [-1, 1]) body.box(steel, GUN, e * 0.0568, AX - 0.0022, (LID.from + LID.to) / 2, 0.0085, 0.0044, LID.to - LID.from, { r: 0.001 }); // Rims the lid closes on
  if (near) for (let i = 0; i < 3; i++) body.add(shell([[LID.to - 0.03 - i * 0.055, IN + 0.0005], [LID.to - 0.03 - i * 0.055, IN - 0.0018], [LID.to - 0.036 - i * 0.055, IN - 0.0018], [LID.to - 0.036 - i * 0.055, IN + 0.0005]], 0.76, 1.24, 20), steel, STEEL, on); // Rings the round slides on
  body.add(lathe([[0.02, IN + 0.001], [0.02, 0.0005], [0.0205, 0.0005]] as P2[], seg(30)), rubber, BLACK, on);
  const horn: P2[] = [[0.186, IN], [0.186, 0.0655], [0.188, 0.0672], [0.2035, 0.0672], [0.2055, 0.0655], [0.206, 0.0565], [0.222, 0.0525], [0.24, 0.0545], [0.27, 0.0635], [0.305, 0.0765], [0.335, 0.0865], [0.338, 0.0895], [0.3435, 0.0895], [0.345, 0.087], [0.3435, 0.0835], [0.305, 0.072], [0.27, 0.0585], [0.24, 0.0495], [0.222, 0.047], [0.2, 0.05]];
  body.add(lathe(horn, seg(48)), steel, GUN, on); if (near) body.tint((x, y, z, c) => { if (Math.hypot(x, y - AX) < 0.052 + Math.max(0, z - 0.222) * 0.3 && z > 0.2) c.multiplyScalar(0.25); else if (z > 0.22) c.lerp(new THREE.Color(z > 0.29 ? 0x3f4c7a : 0x76506e), 0.4); });

  // ---- The mouth: bronze, cast in one piece, with bands and rows of knobs like a temple bell
  const mouth: P2[] = [[LID.from + 0.001, IN], [LID.from + 0.001, 0.0635], [LID.from - 0.0015, 0.0662], [LID.from - 0.0085, 0.0662], [LID.from - 0.0105, 0.0645], [LID.from - 0.0365, 0.0655], [LID.from - 0.0385, 0.0678], [LID.from - 0.0435, 0.0685], [LID.from - 0.0455, 0.0668], [LID.from - 0.052, 0.0705], [LID.from - 0.061, 0.0772], [LID.from - 0.0645, 0.0788], [LID.from - 0.069, 0.0782], [LID.from - 0.071, 0.0752], [LID.from - 0.0695, 0.071], [LID.from - 0.058, 0.0625], [LID.from - 0.044, 0.0562], [LID.from - 0.03, 0.0538], [LID.from + 0.001, IN]];
  const patina = (x: number, y: number, z: number, c: THREE.Color) => { const r = Math.hypot(x, y - AX), n = Math.sin(x * 190 + z * 340) * Math.sin(y * 230 - z * 90), low = THREE.MathUtils.clamp((0.0672 - r) / 0.003, 0, 1) * (z < LID.from - 0.01 ? 1 : 0.3); c.lerp(new THREE.Color(0x3f6a58), low * (0.34 + 0.26 * n)); };
  body.add(lathe(mouth, seg(64)), metal, BRONZE, on, near ? 32 : 40); if (near) body.tint(patina);
  if (near && !lite) for (const [z, n, r] of [[LID.from - 0.0175, 26, 0.0644], [LID.from - 0.0285, 26, 0.0651]]) for (let i = 0; i < n; i++) { const a = ((i + (z < LID.from - 0.02 ? 0.5 : 0)) / n) * TAU; body.add(lathe([[0, 0.0041], [0.0018, 0.0038], [0.0036, 0.0027], [0.0044, 0]], 8), metal, BRONZE, out(a, r - 0.0006, z)); }

  // ---- The lid, with its hinge on the far side and its latch on the near one
  // A window in it shows the light on the round: dark means empty
  const W0 = LID.from + 0.028, W1 = LID.from + 0.064, turn = (a: number) => 0.5 + a / TAU;
  slide.add(shell(pipe(LID.from + 0.0008, W0, OUT, IN), 0.25, 0.75, seg(24)), armour, COAT, on); slide.add(shell(pipe(W1, LID.to - 0.0008, OUT, IN), 0.25, 0.75, seg(24)), armour, COAT, on);
  slide.add(shell(pipe(W0, W1, OUT, IN), 0.25, turn(0.3), seg(14)), armour, COAT, on); slide.add(shell(pipe(W0, W1, OUT, IN), turn(1.02), 0.75, seg(10)), armour, COAT, on);
  if (near) { for (const z of [W0, W1]) slide.add(shell([[z + 0.0024, OUT - 0.002], [z + 0.0024, OUT + 0.0016], [z - 0.0024, OUT + 0.0016], [z - 0.0024, OUT - 0.002]].reverse() as P2[], turn(0.27), turn(1.05), 14), steel, GUN, on); for (const a of [0.3, 1.02]) slide.box(steel, GUN, -Math.sin(a) * (OUT - 0.0018), AX + Math.cos(a) * (OUT - 0.0018), (W0 + W1) / 2, 0.0045, 0.0072, W1 - W0 + 0.004, { rz: a, r: 0.001 }); }
  for (const e of [-1, 1]) slide.box(steel, STEEL, e * 0.0568, AX + 0.0022, (LID.from + LID.to) / 2, 0.0082, 0.0042, LID.to - LID.from - 0.002, { r: 0.001 });
  for (const z of [LID.from + 0.0125, LID.to - 0.0125]) { slide.add(shell([[z + 0.006, OUT - 0.001], [z + 0.006, OUT + 0.0022], [z + 0.005, OUT + 0.0034], [z - 0.005, OUT + 0.0034], [z - 0.006, OUT + 0.0022], [z - 0.006, OUT - 0.001]].reverse() as P2[], 0.258, 0.742, seg(26)), steel, GUN, on); for (const a of [-1, 0, 1]) bolt(slide, a, OUT + 0.0042, z, 0.0028); }
  for (let i = 0; i < 5; i++) { const z = LID.to - 0.021 - i * 0.0408; (i % 2 ? slide : body).rod(steel, i % 2 ? STEEL : GUN, HINGE.x + 0.0035, HINGE.y, z, 0.0062, 0.0392, { axis: 'z', seg: seg(14) }); }
  if (near) for (const z of [LID.from - 0.0005, LID.to + 0.0025]) body.rod(steel, STEEL, HINGE.x + 0.0035, HINGE.y, z, 0.0042, 0.006, { axis: 'z', seg: 8 });
  // A lever to shut it with, folded against the side, and the hook it drops over
  slide.add(prof([[-0.335, -0.014], [-0.335, 0.021], [-0.341, 0.026], [-0.395, 0.026], [-0.401, 0.021], [-0.401, -0.002], [-0.391, -0.002], [-0.391, 0.0165], [-0.345, 0.0165], [-0.345, -0.014]], 0.0068, { bevel: 0.0014, round: 0.003 }), steel, STEEL, { x: -0.0655, y: AX }); body.box(steel, GUN, -0.0628, AX - 0.0165, -0.34, 0.0095, 0.0135, 0.022, { r: 0.002 }); if (near) { slide.box(rubber, SOFT, -0.0655, AX + 0.0213, -0.368, 0.0105, 0.0125, 0.038, { r: 0.0032 }); for (let i = 0; i < 5; i++) slide.box(rubber, BLACK, -0.071, AX + 0.0213, -0.3545 - i * 0.0068, 0.0008, 0.0095, 0.0022, { r: 0.0003 }); screw(-0.0682, AX - 0.0165, -0.34, 0.0034, 0.4); }

  // ---- Bands that hold the frame, and the frame with its two grips
  const band = (z: number, w: number, color = GUN) => { body.add(lathe([[z - w / 2, OUT - 0.001], [z - w / 2, OUT + 0.0032], [z - w / 2 + 0.0014, OUT + 0.0046], [z + w / 2 - 0.0014, OUT + 0.0046], [z + w / 2, OUT + 0.0032], [z + w / 2, OUT - 0.001]], seg(48)), steel, color, on); if (near) for (const a of [0, 0.8, 1.6]) bolt(body, a, OUT + 0.0056, z, 0.0032); };
  band(-0.2525, 0.02); band(-0.09, 0.016); band(0.062, 0.016);
  body.add(prof([[0.074, 0.032], [0.074, 0.012], [0.052, 0.0045], [0.05, -0.0125], [-0.074, -0.0125], [-0.086, 0.004], [-0.168, 0.008], [-0.176, -0.006], [-0.232, -0.006], [-0.244, 0.004], [-0.26, 0.018], [-0.26, 0.032]], 0.036, { bevel: 0.0045, round: 0.006 }), polymer, POLY);
  b.trigger(-0.0145, -0.011, 0.054, 0.0405, POLY);
  b.grip([[-0.13, 0.0165, 0.0275, 0, 0.0268], [-0.118, 0.0168, 0.027, 0, 0.0246], [-0.09, 0.0172, 0.027, 0, 0.0196], [-0.056, 0.016, 0.025, 0, 0.0146], [-0.03, 0.0156, 0.0268, 0, 0.0136], [-0.009, 0.0154, 0.031, 0, 0.0146]], POLY, SOFT);
  const G = -0.204; body.add(tube([[-0.128, 0.0165, 0.0165], [-0.124, 0.0195, 0.0195], [-0.114, 0.0192, 0.0192], [-0.108, 0.0162, 0.0165], [-0.066, 0.0172, 0.0178], [-0.02, 0.0162, 0.0168], [-0.014, 0.0192, 0.0205], [-0.002, 0.0192, 0.0215]].map(([y, rx, rz]): Ring => [y, rx, rz, 0, G]), { seg: seg(26), square: 2.4, smooth: near ? 2 : 1 }), polymer, POLY, {}, 60);
  if (near) { for (let i = 0; i < 11; i++) body.add(new THREE.TorusGeometry(0.0172, 0.0013, 5, 22), rubber, SOFT, { x: 0, y: -0.1 + i * 0.0072, z: G, rx: Math.PI / 2 }); both((e) => { for (const [y, z] of [[-0.003, 0.0405], [-0.004, -0.0665], [0.0185, -0.128], [0.0045, -0.2275]]) screw(e * 0.0182, y, z, 0.0034, z * 30); body.box(steel, STEEL, e * 0.0192, 0.0015, -0.004, 0.0026, 0.005, 0.021, { rx: 0.35, r: 0.001 }); for (let i = 0; i < 5; i++) body.box(rubber, SOFT, e * 0.0182, 0.0165, -0.1 - i * 0.011, 0.0014, 0.0105, 0.0046, { rx: 0.4, r: 0.0005 }); }); }

  // ---- Shoulder rest: a thick pad in a steel cradle, and one for the cheek
  body.add(prof([[0.092, 0.03], [0.18, 0.03], [0.188, 0.017], [0.181, 0.009], [0.158, 0.0145], [0.135, 0.016], [0.11, 0.0125], [0.093, 0.003], [0.086, 0.012]], 0.056, { bevel: 0.006, round: 0.008 }), rubber, SOFT); for (const z of [0.1, 0.172]) body.add(shell([[z + 0.007, OUT - 0.001], [z + 0.007, OUT + 0.003], [z - 0.007, OUT + 0.003], [z - 0.007, OUT - 0.001]].reverse() as P2[], 0.7, 1.3, seg(26)), steel, GUN, on);
  if (near) { // Padded cloth round the left side, tied down with two straps
    body.add(shell([[0.168, OUT - 0.001], [0.168, OUT + 0.003], [0.163, OUT + 0.0088], [0.1505, OUT + 0.0106], [0.1475, OUT + 0.0074], [0.1445, OUT + 0.0106], [0.1295, OUT + 0.0106], [0.1265, OUT + 0.0074], [0.1235, OUT + 0.0106], [0.111, OUT + 0.0088], [0.106, OUT + 0.003], [0.106, OUT - 0.001]].reverse() as P2[], 0.49, 0.84, 26), SURF.ripstop, 0x3c4238, on);
    for (const z of [0.1475, 0.1265]) body.add(shell([[z + 0.0035, OUT + 0.006], [z + 0.0035, OUT + 0.0088], [z - 0.0035, OUT + 0.0088], [z - 0.0035, OUT + 0.006]].reverse() as P2[], 0.485, 0.845, 24), SURF.webbing, 0x5d5a48, on);
  }

  // ---- Sight: folds down on a hinge at the left. What it shows is drawn by `ring`
  const { x: sx, y: sy, z: sz, w: W, h: H } = SIGHT, foot = sy - H / 2;
  body.add(prof([[-0.0585, -0.012], [-0.0585, 0.02], [-0.068, 0.0315], [-0.1035, 0.047], [-0.1335, 0.047], [-0.1335, 0.037], [-0.104, 0.036], [-0.0745, 0.0185], [-0.071, -0.012]], 0.03, { front: true, bevel: 0.002, round: 0.004 }), alu, DARK, { y: AX, z: sz });
  body.rod(steel, STEEL, sx, AX + 0.0475, sz, 0.0052, 0.044, { axis: 'z', seg: seg(16) }); if (near) { for (const e of [-1, 1]) body.rod(alu, GUN, sx, AX + 0.0475, sz + e * 0.0255, 0.0085, 0.008, { axis: 'z', seg: 18 }); screw(-0.0735, AX + 0.004, sz + 0.009, 0.003); screw(-0.0735, AX + 0.004, sz - 0.009, 0.003, 2); }
  both((e) => eye.box(alu, DARK, sx + e * (W / 2 + 0.0019), sy, sz, 0.0038, H + 0.0076, 0.02, { r: 0.0012 })); eye.box(alu, DARK, sx, sy + H / 2 + 0.0019, sz, W + 0.0076, 0.0038, 0.02, { r: 0.0012 }); eye.box(alu, DARK, sx, foot - 0.0024, sz, W + 0.0076, 0.0052, 0.02, { r: 0.0014 }); eye.box(alu, DARK, sx, (foot + AX + 0.0475) / 2 - 0.0015, sz, 0.02, foot - AX - 0.0475 + 0.004, 0.0115, { r: 0.0016 });
  if (near) {
    both((e) => { eye.box(rubber, SOFT, sx + e * (W / 2 + 0.0046), sy + 0.004, sz, 0.0022, H * 0.62, 0.0145, { r: 0.0009 }); }); eye.box(rubber, SOFT, sx, sy + H / 2 + 0.0045, sz, W * 0.62, 0.002, 0.0145, { r: 0.0008 });
    print!.pane(W, H, { x: sx, y: sy, z: sz + 0.0078 }, '#8fb4ff', 'mag').pane(W, H, { x: sx, y: sy, z: sz - 0.0078, rx: -0.08 }, '#ffd9a0', 'mag');
  }
  // A small gauge for the pressure of the starting charge, where the player sees it
  if (near) { body.add(lathe([[-0.006, 0.0132], [0.0055, 0.0132], [0.0075, 0.0118], [0.0075, 0.0104], [0.0056, 0.0098], [0.0056, 0]], 26), alu, STEEL, out(0.1, OUT, 0.03)); for (let i = 0; i < 7; i++) { const a = -1.9 + i * 0.55; body.add(new THREE.BoxGeometry(0.0006, 0.0022, 0.0006), rubber, SOFT, out(0.1, OUT, 0.03).multiply(new THREE.Matrix4().makeRotationZ(-a)).multiply(new THREE.Matrix4().makeTranslation(0, 0.0078, 0.0058))); } body.add(new THREE.BoxGeometry(0.0009, 0.0092, 0.0006), armour, 0xd8602a, out(0.1, OUT, 0.03).multiply(new THREE.Matrix4().makeRotationZ(-0.7)).multiply(new THREE.Matrix4().makeTranslation(0, 0.003, 0.0061))); }
  if (near) {
    // Painted by hand: stencils, stripes, scratches down to the steel. `a` runs from the top to the left side
    const cover = (z0: number, z1: number, a0: number, a1: number, r = OUT + 0.0004) => (u: number, v: number): V3 => { const a = a0 + (a1 - a0) * v; return [-Math.sin(a) * r, AX + Math.cos(a) * r, z0 + (z1 - z0) * u]; };
    let q = 7; const some = () => (q = (q * 16807) % 2147483647) / 2147483647, wear = (g: CanvasRenderingContext2D, w: number, h: number, n: number) => {
      for (let i = 0; i < n; i++) { const x = some() * w, y = some() * h, l = 4 + some() ** 3 * 60, t = (some() - 0.5) * 0.5; g.strokeStyle = some() < 0.6 ? '#9aa2a8' : '#2b3026'; g.globalAlpha = 0.25 + some() * 0.5; g.lineWidth = 0.6 + some() * 1.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(t) * l, y + Math.sin(t) * l); g.stroke(); }
      for (let i = 0; i < n * 0.7; i++) { const x = some() * w, y = some() ** 2 * h, r = 0.8 + some() ** 4 * 7; g.globalAlpha = 0.9; g.fillStyle = '#23271f'; g.beginPath(); for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU, d = r * (0.7 + some() * 0.6); g.lineTo(x + Math.cos(a) * d * 1.5, y + Math.sin(a) * d); } g.fill(); g.fillStyle = '#8d959c'; g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU, d = r * 0.66 * (0.6 + some() * 0.6); g.lineTo(x + Math.cos(a) * d * 1.5, y + Math.sin(a) * d); } g.fill(); }
      g.globalAlpha = 1;
    };
    print!.wrap(510, 230, (g) => { // Between the bands: the name, and what happens behind the one who fires
      g.fillStyle = '#d8d6c4'; g.globalAlpha = 0.86; g.font = `700 74px ${LATIN}`; g.textBaseline = 'middle'; g.fillText('BONSHO', 26, 172, 300); g.font = `600 19px ${LATIN}`; g.fillText('VANTRY WORKS   84 MM   ONE ROUND', 28, 216, 330);
      g.fillStyle = '#d9a02c'; g.fillRect(352, 132, 136, 92); g.fillStyle = '#15171a'; g.font = `700 25px ${LATIN}`; g.fillText('KEEP CLEAR', 361, 156, 118); g.fillText('BEHIND', 361, 184, 118); g.beginPath(); g.moveTo(362, 204); g.lineTo(440, 204); g.lineTo(440, 198); g.lineTo(456, 208); g.lineTo(440, 218); g.lineTo(440, 212); g.lineTo(362, 212); g.fill();
      g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 0.8; for (let i = 0; i < 90; i++) g.fillRect(some() * 510, 100 + some() * 130, 1 + some() * 7, 0.8 + some() * 2); g.globalCompositeOperation = 'source-over'; wear(g, 510, 230, 46);
    }, cover(-0.079, 0.051, -0.7, 1.9), 6, 22)
      .wrap(510, 60, (g) => { g.fillStyle = '#d9a02c'; g.fillRect(0, 0, 510, 60); g.fillStyle = '#17191c'; for (let x = -60; x < 560; x += 44) { g.beginPath(); g.moveTo(x, 60); g.lineTo(x + 22, 60); g.lineTo(x + 56, 0); g.lineTo(x + 34, 0); g.fill(); } g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 60; i++) { g.globalAlpha = 0.9; g.fillRect(some() * 510, some() * 60, 1 + some() * 9, 1 + some() * 2.4); } g.globalCompositeOperation = 'source-over'; }, (u, v) => cover(0.074, 0.094, -1.5, 2.6)(1 - v, u), 40, 1)
      .wrap(510, 150, (g) => { g.fillStyle = '#d8d6c4'; g.globalAlpha = 0.8; g.font = `600 20px ${LATIN}`; g.textBaseline = 'middle'; g.fillText('LIFT  LOAD  SHUT', 330, 122, 170); wear(g, 510, 150, 40); }, cover(-0.238, -0.1, -0.7, 1.5), 4, 18);
  }
  b.screen([-0.071, AX + 0.056, -0.024, -0.62, -0.32, 0.034], [-0.045, AX + 0.04, -0.036]);

  // ---- The round
  round(mag, AX, HOME, { open: false, near, white: beam });

  let right: [Hold, Solid[]] | null = null, left: Partial<Record<Fingers, [Hold, Solid[]]>> = {};
  if (near) {
    right = [{ wrist: [0.0125, -0.0705, 0.108], fore: [0.2, 0.05, -0.97], back: [0.96, 0.12, 0.22], tips: { 0: [-0.03, -0.018, -0.022], 1: [0.0015, -0.0335, -0.044] }, thumb: [0.35, -0.75, 0.7] }, [{ at: [0, -0.07, 0.0185], half: [0.0165, 0.062, 0.026], lean: -0.142, r: 0.013 }, { at: [0, 0.018, -0.02], half: [0.0195, 0.0305, 0.07] }, { at: [0, -0.033, -0.039], half: [0.0055, 0.02, 0.0245], r: 0.003 }]];
    const post: Solid[] = [{ at: [0, -0.06, G], half: [0.0182, 0.062, 0.0182], r: 0.017 }, { at: [0, AX, -0.2], half: [0.0625, 0.0625, 0.2], r: 0.05 }], head: Solid[] = [{ at: [0, AX, HOME - 0.03], half: [0.045, 0.045, 0.07], r: 0.043 }], top: Solid[] = [{ at: [0, AX, -0.37], half: [0.064, 0.064, 0.1], r: 0.06 }];
    left = {
      hold: [{ wrist: [-0.0405, -0.062, -0.121], fore: [0.18, 0.02, -0.98], back: [-0.95, 0.12, -0.2], tips: { 0: [-0.012, -0.012, -0.176] }, thumb: [0.35, -0.75, 0.7], from: RELOADS.launcher.rest }, post],
      open: [{ wrist: [-0.09, 0.04, -0.33], fore: [0.6, 0.35, -0.7], back: [-0.5, 0.75, 0.1], most: [0.35, 0.5, 0.3], from: RELOADS.launcher.rack }, []],
      mag: [{ wrist: [-0.094, 0.012, HOME - 0.02], fore: [0.9, 0.12, -0.24], back: [-0.2, -0.97, 0], from: RELOADS.launcher.grab }, head],
      rack: [{ wrist: [-0.118, 0.158, -0.352], fore: [0.93, 0.02, -0.3], back: [0.02, 0.99, 0], from: RELOADS.launcher.rack }, top],
    };
  }
  const hot = new THREE.CylinderGeometry(IN - 0.001, IN + 0.012, 0.075, 30, 1, true).rotateX(-Math.PI / 2).translate(0, AX, LID.from - 0.038);
  return { muzzle: new THREE.Vector3(0, AX, -0.56), sight: SIGHT.y, heat: hot, handle: eye, right, left };
}

/**
 * What the sight shows: a plain ring with a point, for a weapon that is aimed at a place and not at a head. As on the
 * rifle it is worked out from the way each point of the glass is looked through. `uWay` is where the shot will go, to the
 * right and up from the middle of the picture: the player sets it every frame.
 */
export function ring(color: string): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uColor: { value: new THREE.Color(color) }, uWay: { value: new THREE.Vector2() } },
    vertexShader: `varying vec3 vEye, vUp;
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vEye = p.xyz; vUp = mat3(modelViewMatrix) * vec3(0.0, 1.0, 0.0); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec3 vEye, vUp; uniform vec3 uColor; uniform vec2 uWay;
      float line(float d, float half_, float px) { return 1.0 - smoothstep(-0.5 * px, 0.5 * px, abs(d) - max(half_, 0.6 * px)); }
      void main() {
        vec3 way = normalize(vec3(uWay, -1.0)), r = normalize(cross(way, vUp)), u = cross(r, way), d = normalize(vEye); vec2 q = vec2(dot(d, r), dot(d, u)) / max(dot(d, way), 0.1); float px = max(fwidth(q.y), 1e-5), l = length(q);
        float gap = smoothstep(0.0, px, abs(q.x) - 0.0075);
        float dot_ = 1.0 - smoothstep(-0.5 * px, 0.5 * px, l - max(0.0014, 1.2 * px)), ring = line(l - 0.036, 0.0008, px) * gap;
        float bars = line(q.y, 0.0007, px) * step(0.027, abs(q.x)) * step(abs(q.x), 0.036), post = line(q.x, 0.0007, px) * step(0.012, -q.y) * step(-q.y, 0.046), steps = 0.0;
        for (int i = 1; i < 4; i++) steps = max(steps, line(q.y + 0.012 * float(i), 0.0006, px) * step(abs(q.x), 0.0085 - 0.0016 * float(i)));
        float a = max(max(dot_, ring), max(bars, max(post, steps) * 0.85)), rim = max(1.0 - smoothstep(0.0, 1.5 * px, l - max(0.0014, 1.2 * px)), line(l - 0.036, 0.0008 + 1.3 * px, px) * gap) * 0.4, whole = max(a, rim);
        if (whole < 0.01) discard;
        gl_FragColor = vec4(uColor * (a / whole), whole);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(SIGHT.w, SIGHT.h), mat); m.position.set(SIGHT.x, SIGHT.y, SIGHT.z - 0.004); m.name = 'reticle'; m.userData.noShadow = true; return m;
}
