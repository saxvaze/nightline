import * as THREE from 'three';
import { hdr } from '../world/materials';
import { lerp } from '../world/random';
import { SURF, bevelBox, grid, outward, tube, type Ring, type V3 } from '../world/sculpt';
import { CERAMIC, HARD, NECK_Y, SIDES, between, boots, both, hands, inHead, legAt, mix, outer, sleeveAt, spineAt, type Look, type Pose, type Pull, type Suit } from './figures';
import { buckle, cloth, cord, cut, move, on, shell, skinOf, strap, within, type RGB, type Shape } from './foeParts';

/**
 * The runner: somebody thin who comes with a knife. Everything a guard is not, so that nobody mixes them up at 20 m:
 * dark where guards are white, narrow, bent forward, with a helmet swept back to a point. Pale wraps on the forearms
 * and shins show how fast the limbs move, a red sash trails behind, and the edge of the knife is hot.
 */
export const RUNNER: Look = { id: 'runner', tall: 1.0, shoulder: 0.163, hip: 0.086, eye: '#ff0d18', white: 0x3a404b, blue: 0x7d1420, cloth: 0x1b1f27, dark: 0x101318, hold: [0, 0.008, -0.3], rod: 0.0165, tip: [0, 0.415, -0.12], fist: 0.95 };
const WRAP = 0xc9bfac, SASH = 0x8a1622, HOT = '#ff5a14';

const TRUNK: Ring[] = [[0.82, 0.104, 0.09, 0, 0.004], [0.88, 0.14, 0.11, 0, 0.009], [0.95, 0.142, 0.111, 0, 0.007], [1.02, 0.124, 0.097, 0, 0.003], [1.09, 0.116, 0.09], [1.17, 0.127, 0.096], [1.27, 0.149, 0.108], [1.36, 0.16, 0.112], [1.42, 0.148, 0.1, 0, 0.003], [1.462, 0.106, 0.082, 0, 0.008], [1.495, 0.07, 0.068, 0, 0.012], [1.54, 0.058, 0.06, 0, 0.012]];
const LEAN_LEG: Ring[] = [[0.17, 0.0465, 0.0512, 0, 0.006], [0.215, 0.0531, 0.0588, 0, 0.007], [0.27, 0.0506, 0.058, 0, 0.012], [0.35, 0.0548, 0.0638, 0, 0.014], [0.43, 0.0515, 0.0571, 0, 0.004], [0.5, 0.0506, 0.0588, 0, -0.005], [0.57, 0.0548, 0.0622, 0, -0.003], [0.68, 0.0656, 0.0739], [0.8, 0.0739, 0.0815, 0, 0.002], [0.9, 0.0747, 0.0857, 0, 0.006], [0.97, 0.0664, 0.079, 0, 0.004]];
const LEAN_ARM: Ring[] = [[-0.53, 0.0269, 0.0294], [-0.48, 0.0319, 0.0344], [-0.39, 0.0395, 0.0412], [-0.325, 0.0437, 0.0445, 0, 0.003], [-0.285, 0.0428, 0.0462, 0, 0.005], [-0.23, 0.0437, 0.047], [-0.12, 0.0496, 0.0538], [-0.04, 0.0529, 0.058], [0.012, 0.045, 0.052], [0.042, 0.022, 0.032]];
const torso = skinOf(TRUNK, 2.35), leg = skinOf(LEAN_LEG, 2.2), arm = skinOf(LEAN_ARM, 2.1);

/** Bandage wound round a limb from `y0` to `y1`, each turn lying over the one before. */
function bandage(skin: ReturnType<typeof skinOf>, y0: number, y1: number, turns: number, from = 0) {
  const n = turns * 12, w = ((y1 - y0) / turns) * 1.5;
  const rows = Array.from({ length: n + 1 }, (_, i) => { const a = from + (i / 12) * 360, y = y0 + ((y1 - y0) * i) / n, k = 0.0014 * Math.sin(i * 1.7); return ([[-0.5, 0.0015], [-0.42, 0.0062 + k], [0.36, 0.0036 + k], [0.5, 0.0005]] as const).map(([u, h]) => skin(a, y + u * w, h) as V3); });
  return outward(grid(rows), [0, (y0 + y1) / 2, 0]);
}

/** A long bent blade. The hand is at the origin, the handle runs along y, the edge looks forward. */
function knife(s: ReturnType<Suit['part']>) {
  const steel = 0x3b4048, black = 0x0e1013;
  s.add(cut([[0.0135, 0.056], [-0.0135, 0.056], [-0.0145, 0.02], [-0.012, -0.02], [-0.016, -0.066], [0.013, -0.072], [0.0145, -0.03]], 0.024, { bevel: 0.006, round: 0.006 }), SURF.rubber, black);
  for (let i = 0; i < 4; i++) s.box(SURF.webbing, 0x2a2119, 0, -0.045 + i * 0.026, 0, 0.0275, 0.008, 0.033, { r: 0.002, rx: 0.3 });
  s.add(cut([[0.022, 0.056], [0.02, 0.072], [-0.03, 0.074], [-0.044, 0.058], [-0.03, 0.054]], 0.021, { bevel: 0.004, round: 0.004 }), SURF.steel, steel);
  s.box(SURF.steel, steel, 0, -0.075, -0.001, 0.02, 0.012, 0.026, { r: 0.003 });
  // Blade: thick back, a groove, then the hot edge
  s.add(cut([[0.012, 0.07], [0.007, 0.17], [-0.018, 0.275], [-0.064, 0.36], [-0.122, 0.418], [-0.101, 0.335], [-0.063, 0.24], [-0.037, 0.16], [-0.021, 0.07]], 0.0085, { bevel: 0.003, round: 0.004 }), SURF.steel, steel);
  s.add(cut([[0.003, 0.09], [-0.002, 0.165], [-0.027, 0.262], [-0.034, 0.256], [-0.01, 0.16], [-0.005, 0.09]], 0.0098, { bevel: 0.001, round: 0.002 }), SURF.rubber, 0x07080a);
  s.add(cut([[-0.019, 0.082], [-0.0345, 0.16], [-0.06, 0.242], [-0.097, 0.335], [-0.12, 0.415], [-0.106, 0.333], [-0.0695, 0.237], [-0.0435, 0.157], [-0.0265, 0.08]], 0.0064, { bevel: 0.0014, round: 0.001 }), SURF.glow, hdr(HOT, 3));
  s.rod(SURF.lens, hdr(HOT, 1.3), 0, 0.064, -0.012, 0.0045, 0.0235, { axis: 'x', seg: 8 });
}

export function runner(suit: Suit) {
  const l = suit.look, D = l.dark, PLATE = l.white, GREY = 0x565f6c, RIP = l.cloth;
  // Close-fitting suit
  for (const [n, e] of SIDES) {
    suit.part('leg' + n, legAt(n), move(e * l.hip, 0, 0)).add(cloth(LEAN_LEG, { seg: 14, rows: 20, tight: [[0.172, 0.43], [0.552, 0.584]], seed: e * 3 + 2, loose: 0.003, gathers: [{ y: 0.46, w: 0.05, amp: 0.013, step: 0.045, at: 90 }, { y: 0.62, w: 0.07, amp: 0.009, step: 0.06 }, { y: 0.87, w: 0.07, amp: 0.013, step: 0.06, at: -90 }] }), SURF.ripstop, RIP, {}, 70);
    suit.part('arm' + n, sleeveAt(suit, n), suit.bind[`arm${n}`]).add(cloth(LEAN_ARM, { seg: 12, rows: 16, tight: [[-0.52, -0.325]], square: 2.1, seed: e * 5 + 1, loose: 0.0025, gathers: [{ y: -0.29, w: 0.06, amp: 0.013, step: 0.045, at: -90 }, { y: -0.12, w: 0.07, amp: 0.009, step: 0.06 }], caps: true }), SURF.ripstop, RIP, {}, 70);
  }
  const w = suit.part('torso', spineAt), c = suit.part('torso', 'chest'), hp = suit.part('torso', 'hips');
  w.add(cloth(TRUNK, { seg: 22, rows: 15, square: 2.35, seed: 9, loose: 0.003, gathers: [{ y: 1.06, w: 0.06, amp: 0.012, step: 0.045 }], caps: true }), SURF.ripstop, RIP, {}, 70);
  hands(suit, 0x14161b, 0x272c35); boots(suit, 0x15161a, { cap: 0x0c0d10, wide: 0.88 });
  knife(suit.part('gun', 'gun'));

  // Wraps: forearms and shins, with a loose end on each
  both((n, e) => {
    const f = suit.arm(n, 'fore'); f.add(bandage(arm, -0.515, -0.335, 5, e * 40), SURF.cloth, WRAP, {}, 60);
    f.add(cloth([[-0.13, 0.013, 0.0022, e * 0.006, 0.02], [-0.07, 0.015, 0.0026, 0, 0.007], [0, 0.0135, 0.0022]], { seg: 6, rows: 5, square: 4, seed: e, loose: 0.003, caps: true }), SURF.cloth, WRAP, { x: e * 0.012, y: -0.345, z: 0.045, rx: -0.12 }, 60);
    f.add(shell(arm, { at: outer(e, 20), half: [22, 30, 26], y: [-0.5, -0.352], out: 0.007, thick: 0.007, bevel: 0.004, corner: 0.014, nx: 3, ny: 2, lift: (u) => 0.004 * (1 - Math.abs(u)) }), CERAMIC, PLATE, {}, HARD);
    suit.leg(n, 'shin').add(bandage(leg, 0.165, 0.378, 6, e * 70), SURF.cloth, WRAP, {}, 60);
    suit.leg(n, 'shin').add(shell(leg, { at: -90, half: [18, 26, 30], y: [0.19, 0.4], out: 0.007, thick: 0.008, bevel: 0.005, corner: 0.02, nx: 4, ny: 2, lift: (u) => 0.007 * (1 - Math.abs(u)), top: (u) => -0.02 * u * u }), CERAMIC, PLATE, {}, HARD);
    // Knee: one pointed cap
    const k = suit.leg(n, 'knee'); k.add(shell(leg, { at: -90, half: [22, 44, 28], y: [0.425, 0.585], out: 0.005, thick: 0.011, bevel: 0.006, corner: 0.024, nx: 4, ny: 3, lift: (u, v) => 0.014 * (1 - Math.abs(u)) * (1 - v * v) }), CERAMIC, PLATE, {}, HARD);
    for (const [m, y] of [[`thigh${n}`, 0.572], [`shin${n}`, 0.432]] as const) suit.part('leg' + n, m, move(e * l.hip, 0, 0)).add(strap(leg, [[-40, y], [30, y - 0.006], [90, y - 0.01], [150, y - 0.006], [220, y]], 0.016, { n: 3, out: 0.003 }), SURF.webbing, 0x090a0d);
    // Outside of the thigh: a thin plate
    suit.leg(n, 'thigh').add(shell(leg, { at: outer(e, -30), half: [22, 34, 30], y: [0.64, 0.86], out: 0.005, thick: 0.008, bevel: 0.005, corner: 0.02, nx: 4, ny: 3, top: (u) => 0.02 * e * u, lift: (u) => 0.004 * (1 - u * u) }), CERAMIC, PLATE, {}, HARD);
  });
  // Spare blades on the left thigh
  const t = suit.leg('L', 'thigh'); for (const y of [0.69, 0.785]) t.add(strap(leg, [[-175, y], [-90, y], [0, y], [90, y], [178, y]], 0.018, { n: 3, out: 0.0025 }), SURF.webbing, 0x090a0d);
  for (let i = 0; i < 3; i++) within(t, on(leg, 172 - i * 15, 0.735, 0.013, 0.08), () => { t.box(SURF.polymer, 0x0d0f12, 0, -0.012, 0, 0.018, 0.1, 0.01, { r: 0.003 }); t.box(SURF.steel, 0x4a505b, 0, 0.055, 0, 0.012, 0.045, 0.006, { r: 0.002 }); });

  // Chest: two plates that meet in a ridge, like the breast of a bird; ribs below
  const put = (s: typeof c, o: Shape, col: RGB, surf = CERAMIC) => s.add(shell(torso, o), surf, col, {}, HARD);
  put(w, { at: -90, half: [30, 46, 50, 36], y: [1.12, 1.435], out: 0.003, thick: 0.007, nx: 6, ny: 3, corner: 0.02, top: (u) => -0.035 * (1 - u * u) }, D, SURF.polymer);
  put(c, { at: -90, half: [16, 40, 46, 30], y: [1.215, 1.425], out: 0.009, thick: 0.012, bevel: 0.006, nx: 8, ny: 4, fine: true, corner: 0.02, low: (u) => 0.035 * Math.abs(u), top: (u) => -0.035 * (1 - u * u), lift: (u, v) => 0.018 * (1 - Math.abs(u)) ** 1.4 * (1 - v * v * 0.5) }, PLATE);
  for (const e of [-1, 1]) {
    for (let i = 0; i < 3; i++) put(w, { at: -90 + e * (24 + i * 3), half: [15 - i, 19 - i], y: [1.182 - i * 0.034, 1.207 - i * 0.034], out: 0.008, thick: 0.007, bevel: 0.003, corner: 0.007, nx: 4, ny: 1, low: (u) => -0.012 * e * u, top: (u) => -0.012 * e * u }, GREY);
    c.add(strap(torso, [[-90 + e * 26, 1.41], [-90 + e * 38, 1.448], [-90 + e * 66, 1.47], [-90 + e * 116, 1.47], [-90 + e * 146, 1.445], [-90 + e * 158, 1.38]], 0.03, { out: 0.005, thick: 0.006, n: 2 }), SURF.webbing, 0x090a0d);
  }
  put(c, { at: -90, half: 1.3, y: [1.3, 1.338], out: 0.0385, thick: 0.003, bevel: 0.0012, corner: 0.001, nx: 1, ny: 1 }, hdr(l.eye, 1.4) as unknown as RGB, SURF.lens);
  // Back: a row of plates down the spine, each over the next
  for (let i = 0; i < 8; i++) { const y = 1.42 - i * 0.05; put(i < 4 ? c : w, { at: 90, half: [9 + (i < 4 ? 3 : 0), 15 + (i < 4 ? 5 : 0)], y: [y - 0.056, y], out: 0.005 + 0.002 * (i % 2), thick: 0.009, bevel: 0.004, corner: 0.012, nx: 4, ny: 2, low: (u) => 0.018 * u * u, lift: (u, v) => 0.015 * (1 - Math.abs(u)) * (0.5 - v * 0.5) }, i % 2 ? GREY : PLATE); }
  for (const e of [-1, 1]) put(c, { at: 90 + e * 34, half: [10, 20, 16], y: [1.27, 1.41], out: 0.005, thick: 0.009, bevel: 0.005, corner: 0.02, nx: 4, ny: 2, lift: (u, v) => 0.005 * (1 - u * u) * (1 - v * v) }, PLATE);
  within(c, on(torso, 90, 1.36, 0.028), () => c.box(SURF.lens, hdr(l.eye, 1.3), 0, 0, 0.004, 0.006, 0.05, 0.004, { r: 0.001 }));
  // Left shoulder only: a thin double cap with a red edge
  const p = suit.arm('L', 'pad'), sk = skinOf([[-0.16, 0.062, 0.067], [-0.07, 0.07, 0.077], [0.01, 0.064, 0.073], [0.065, 0.032, 0.042]], 2.4), s8 = { at: 180, thick: 0.009, bevel: 0.005, corner: 0.02, nx: 6, ny: 2 };
  p.add(shell(sk, { ...s8, half: [54, 74], y: [-0.145, -0.05], hollow: true }), CERAMIC, GREY, {}, HARD); p.add(shell(sk, { ...s8, half: [74, 96, 112], y: [-0.082, 0.05], out: 0.008, low: (u) => 0.014 * u * u }), CERAMIC, PLATE, {}, HARD);
  p.add(shell(sk, { at: 180, half: 60, y: [-0.076, -0.066], out: 0.0165, thick: 0.002, bevel: 0.001, corner: 0.001, nx: 7, ny: 1, low: (u) => 0.012 * u * u, top: (u) => 0.012 * u * u }), SURF.satin, SASH, {}, HARD);
  suit.arm('R', 'arm').add(strap(arm, [[-175, -0.17], [-90, -0.165], [0, -0.17], [90, -0.175], [178, -0.17]], 0.02, { n: 3, out: 0.003 }), SURF.webbing, SASH);

  // Sash: three turns round the waist, a knot, and two long ends that trail behind
  for (const [y, k, tilt] of [[0.985, 0, 0.012], [1.012, 1, -0.012], [1.038, 2, 0.006]] as const) (k < 1 ? hp : w).add(strap(torso, Array.from({ length: 9 }, (_, i) => [-180 + i * 45, y + tilt * Math.sin(i * 0.785 + k)] as [number, number]), 0.036, { n: 2, out: 0.0055 + k * 0.0012, thick: 0.007 }), SURF.cloth, SASH);
  hp.ball(SURF.cloth, SASH, 0.012, 0.995, 0.118, 0.03, 0.024, 0.02, 9);
  both((n, e) => {
    const pull: Pull = (_x, y) => { const k = Math.min(1, Math.max(0, (0.98 - y) / 0.12)); return [['hips', 1 - k], [`tail${n}`, k]]; }, long = e > 0 ? 0.6 : 0.47, s = suit.part('coat' + n, pull);
    const rows = Array.from({ length: 11 }, (_, i) => { const v = i / 10, y = 0.99 - v * long, half = lerp(0.02, 0.05, v ** 0.7), x = e * lerp(0.012, 0.062, v), z = 0.125 + v * 0.03; const edge = (u: number, back: number): V3 => [x + u * half, y + (i === 10 ? 0.035 * Math.abs(u + e * 0.3) : 0), z + 0.012 * Math.sin(u * 2.6 + v * 7 + e) * v + back]; return [edge(-1, 0), edge(-0.4, 0.003), edge(0.3, 0.003), edge(1, 0), edge(0.3, -0.003), edge(-0.4, -0.003)]; });
    s.add(outward(grid(rows, { ring: true, caps: true }), [e * 0.04, 0.7, 0.14]), SURF.cloth, SASH, {}, 60);
  });
  // Long sheath across the small of the back
  within(hp, on(torso, 90, 1.045, 0.024, 1.12), () => { hp.box(SURF.polymer, 0x0d0f12, 0, 0, 0.008, 0.042, 0.33, 0.018, { r: 0.006 }); hp.box(SURF.steel, 0x4a505b, 0, 0.158, 0.008, 0.046, 0.022, 0.022, { r: 0.004 }); hp.box(SURF.steel, 0x4a505b, 0, -0.155, 0.008, 0.044, 0.03, 0.021, { r: 0.005 }); buckle(hp, 0.05, 0.03); });

  // Neck: a soft collar up to the jaw
  const collar = suit.part('head', (_x, y) => mix('chest', 'head', Math.min(1, Math.max(0, (y - 1.47) / 0.09))), move(0, NECK_Y, 0));
  collar.add(cloth([[-0.085, 0.108, 0.092, 0, 0.012], [-0.045, 0.082, 0.08, 0, 0.012], [0.0, 0.066, 0.074, 0, 0.006], [0.05, 0.062, 0.08, 0, -0.002]], { seg: 16, rows: 7, loose: 0.004, seed: 6, gathers: [{ y: -0.02, w: 0.05, amp: 0.013, step: 0.03 }] }), SURF.cloth, 0x15171c, {}, 60);

  // Short mantle over both shoulders: it covers where the arms begin, and moves with them
  const mantle: Pull = (x, y) => { const k = Math.min(0.75, Math.max(0, (Math.abs(x) - 0.09) / 0.1)) * Math.min(1, Math.max(0, (1.5 - y) / 0.05)); return [['chest', 1 - k], [x < 0 ? 'padL' : 'padR', k]]; };
  suit.part('torso', mantle).add(cloth([[1.335, 0.213, 0.128, 0, 0.006], [1.375, 0.222, 0.128, 0, 0.005], [1.425, 0.204, 0.117, 0, 0.005], [1.462, 0.146, 0.1, 0, 0.008], [1.492, 0.094, 0.083, 0, 0.012], [1.53, 0.068, 0.07, 0, 0.012]], { seg: 26, rows: 9, square: 2.2, seed: 12, loose: 0.006, gathers: [{ y: 1.45, w: 0.04, amp: 0.013, step: 0.04 }, { y: 1.37, w: 0.05, amp: 0.012, step: 0.07 }] }), SURF.cloth, 0x23262d, {}, 60);

  // Helmet: a teardrop lying on its side, drawn back to a point
  const h = inHead(suit), H: Ring[] = [[-0.122, 0.012, 0.02, 0, 0.012], [-0.113, 0.044, 0.056, 0, 0.008], [-0.092, 0.066, 0.083, 0, 0.004], [-0.05, 0.082, 0.107, 0, -0.002], [0.0, 0.089, 0.12, 0, -0.006], [0.05, 0.084, 0.115, 0, -0.012], [0.1, 0.068, 0.094, 0, -0.024], [0.15, 0.047, 0.066, 0, -0.04], [0.2, 0.029, 0.041, 0, -0.054], [0.245, 0.014, 0.021, 0, -0.063], [0.268, 0.004, 0.006, 0, -0.066]], hs = skinOf(H, 2.2);
  within(h, new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.05).setPosition(0, 0.166, 0), () => {
    h.add(tube(H, { seg: 22, square: 2.2 }), SURF.satin, 0x22262e, {}, 60);
    // Lying down, -90 is the top of the head and 90 the jaw. Two shells swept back, a fin between them
    const cap = (o: Shape, col: RGB, surf = CERAMIC) => h.add(shell(hs, o), surf, col, {}, HARD);
    for (const e of [-1, 1]) {
      cap({ at: -90 + e * 45, half: [30, 38, 36, 24, 10], y: [-0.088, 0.225], out: 0.002, thick: 0.009, bevel: 0.005, corner: 0.018, nx: 5, ny: 7, low: (u) => 0.028 * (1 + u * e) * 0.5 }, PLATE);
      cap({ at: -90 + e * 98, half: [10, 15, 7], y: [-0.055, 0.15], out: 0.003, thick: 0.008, bevel: 0.004, corner: 0.012, nx: 3, ny: 5 }, GREY);
    }
    h.add(cord([skinTop(-0.07, 0.006), skinTop(0, 0.014), skinTop(0.08, 0.017), skinTop(0.16, 0.014), skinTop(0.25, 0.006)], [0.004, 0.0075, 0.0075, 0.006, 0.003], { seg: 6, smooth: 2 }), SURF.satin, SASH, {}, HARD);
  });
  function skinTop(y: number, out: number): V3 { return hs(-90, y, out); }
  // Face: smooth black, one thin straight slit, and a jaw with slots
  const F: Ring[] = [[0.03, 0.05, 0.062, 0, -0.022], [0.07, 0.067, 0.09, 0, -0.016], [0.12, 0.078, 0.108, 0, -0.012], [0.17, 0.083, 0.113, 0, -0.008], [0.215, 0.08, 0.108, 0, -0.004], [0.25, 0.066, 0.086, 0, 0.0]], fs = skinOf(F, 2.15), face = (o: Shape, col: RGB, surf = CERAMIC) => h.add(shell(fs, o), surf, col, {}, HARD);
  face({ at: -90, half: [46, 62, 56], y: [0.112, 0.224], out: 0.002, thick: 0.008, bevel: 0.004, corner: 0.022, nx: 10, ny: 3 }, 0x05060a, SURF.glass);
  face({ at: -90, half: 43, y: [0.161, 0.1685], out: 0.0095, thick: 0.002, bevel: 0.0009, corner: 0.001, nx: 14, ny: 1, sink: 0.001, low: (u) => 0.003 - 0.004 * u * u, top: (u) => -0.002 * u * u }, hdr(l.eye, 2.3) as unknown as RGB, SURF.glow);
  face({ at: -90, half: [26, 48, 54], y: [0.034, 0.122], out: 0.003, thick: 0.011, bevel: 0.006, corner: 0.018, nx: 8, ny: 3, fine: true, top: (u) => 0.022 * u * u, lift: (u) => 0.016 * (1 - Math.abs(u)) ** 1.3 }, PLATE);
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) face({ at: -90 + e * (15 + i * 9), half: 2.4, y: [0.055 + i * 0.006, 0.094 + i * 0.005], out: 0.0165 - i * 0.002, thick: 0.004, bevel: 0.0012, corner: 0.003, nx: 1, ny: 1 }, 0x06070a, SURF.rubber);
  h.add(bevelBox(0.03, 0.012, 0.02, 0.003), SURF.polymer, 0x0c0d10, { y: 0.04, z: -0.09 });
}

// ---- How it holds itself -----------------------------------------------------
type Turn = [yaw: number, pitch: number, roll: number];
const pose = (hips: V3, hip: Turn, chest: Turn, head: Turn, hand: V3, knife: Turn, off: V3, offTurn: V3, left: V3 = [-0.13, -0.12, 0.12], right: V3 = [0.13, 0.16, -0.4]): Pose => ({ hips, hipYaw: hip[0], hipPitch: hip[1], hipRoll: hip[2], chestYaw: chest[0], chestPitch: chest[1], chestRoll: chest[2], headYaw: head[0], headPitch: head[1], headRoll: head[2], gun: hand, gunYaw: knife[0], gunPitch: knife[1], gunRoll: knife[2], left, right, off, offTurn });

/** Waiting: upright and loose, knife hanging at the side. */
export const STAND = pose([0.014, 0.905, 0.0], [0.12, 0, 0.03], [-0.08, -0.09, 0], [0, -0.08, 0], [0.235, -0.235, -0.05], [-0.15, -1.25, 0.1], [-0.235, -0.24, -0.02], [0.1, -1.35, 0], [-0.13, -0.06, 0.22], [0.12, 0.06, -0.34]);
/** Low, circling: knife in front, the other hand feeling the way. */
export const PROWL = pose([0, 0.76, 0.1], [-0.3, -0.3, 0], [-0.25, -0.62, 0], [0, -0.1, 0.06], [0.235, -0.04, -0.27], [0.35, 0.05, 0.35], [-0.15, 0.02, -0.36], [-0.35, 0.35, 0.3], [-0.17, -0.24, 0.12], [0.18, 0.26, -0.55]);
/** Flat out: far forward, knife trailing behind and pointing outwards. */
export const SPRINT = pose([0, 0.82, 0.16], [0, -0.4, 0], [-0.14, -0.92, 0], [0, -0.14, 0], [0.29, -0.2, 0.2], [-2.7, -0.35, 1.1], [-0.2, -0.17, -0.2], [0.15, 0.25, -0.2]);
/** The knife goes up over the right shoulder, where it can be seen from anywhere. */
export const RAISE_A = pose([0.02, 0.84, 0.05], [-0.35, -0.06, 0], [-0.62, -0.12, -0.08], [0, -0.08, 0.05], [0.31, 0.6, 0.0], [-0.25, 1.0, -0.3], [-0.12, 0.17, -0.42], [0, 0.25, 0.2], [-0.14, -0.3, 0.1], [0.16, 0.3, -0.7]);
/** The other way: drawn back over the left shoulder. */
export const RAISE_B = pose([-0.02, 0.83, 0.05], [0.3, -0.06, 0], [0.62, -0.14, 0.08], [0, -0.08, -0.05], [-0.13, 0.53, -0.17], [1.0, 0.95, 0.35], [-0.3, -0.06, 0.12], [0.6, -0.5, 0], [-0.16, 0.24, 0.5], [0.15, -0.3, -0.15]);
const CUT_A = pose([0, 0.76, 0.02], [0.15, -0.2, 0], [0.1, -0.42, 0], [0, -0.06, 0], [0.08, 0.28, -0.49], [0.15, -0.35, 0.55], [-0.27, -0.02, 0.0], [0.3, -0.4, 0], [-0.13, 0.3, 0.2], [0.13, -0.42, -0.15]);
const END_A = pose([-0.02, 0.72, 0.03], [0.4, -0.25, 0.04], [0.8, -0.55, 0.05], [0.1, -0.02, 0], [-0.17, 0.03, -0.31], [1.35, -0.7, 1.0], [-0.32, -0.02, 0.18], [0.7, -0.7, 0], [-0.13, 0.34, 0.25], [0.13, -0.42, -0.15]);
const CUT_B = pose([0, 0.77, 0.02], [-0.1, -0.18, 0], [-0.05, -0.36, 0], [0, -0.06, 0], [0.1, 0.24, -0.5], [0.05, -0.1, -1.05], [-0.26, -0.1, 0.1], [0.4, -0.5, 0], [-0.13, -0.42, 0.15], [0.13, 0.3, -0.25]);
const END_B = pose([0.02, 0.74, 0.03], [-0.4, -0.2, -0.04], [-0.78, -0.4, -0.05], [-0.1, -0.02, 0], [0.42, 0.1, -0.2], [-1.35, -0.1, -1.25], [-0.17, 0.05, -0.32], [-0.2, 0.1, 0], [-0.13, -0.42, 0.15], [0.13, 0.34, -0.3]);
/** Hit while it was coming: knocked upright, arms wide. */
export const REEL = pose([0.03, 0.83, 0.1], [-0.15, 0.1, 0.08], [-0.45, 0.3, 0.2], [0.1, 0.18, 0.15], [0.42, 0.12, 0.05], [-1.2, -0.35, 0.3], [-0.38, 0.24, -0.1], [0.7, 0.4, 0], [-0.17, -0.1, 0.2], [0.17, 0.3, -0.5]);

/** The knife's way through the air. `k` runs from 0, raised, to 1; the blade is through the middle at 0.5. */
export function slash(which: 0 | 1, k: number): Pose {
  const [a, b, c] = which ? [RAISE_B, CUT_B, END_B] : [RAISE_A, CUT_A, END_A], u = Math.min(1, Math.max(0, k));
  if (u < 0.5) { const t = u * 2; return between(a, b, t * t * (1.6 - 0.6 * t)); }
  const t = (u - 0.5) * 2; return between(b, c, 1 - (1 - t) ** 2);
}
