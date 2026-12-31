import * as THREE from 'three';
import { CollisionWorld, type P3 } from './Collision';
import { DETAIL } from './detail';
import { bar, bolts, lettering, old, sheet, shade, spun } from './forge';
import { Loose, type Body, type Build, type Carrier, type Knock, type Walker } from './loose';
import { Sculpt, SURF, type Surf, type V3 } from './sculpt';
import { CAST, stain } from './streetParts';
import { suitcase } from '../maps/trainParts';
import { PLANED } from './timber';

/** A kind of thing: how it behaves, and how it is made. It is made standing on the floor; `mid` is how high its middle is. */
interface Kind extends Build { mid: number; make(s: Sculpt): void; /** Too small to be missed in a puddle or to throw a shadow worth drawing. */ small?: true; /** Bursts when it is shot. The colour of its splinters. */ glass?: number }
const corners = (w: number, y0: number, y1: number, d: number): V3[] => [-1, 1].flatMap((x) => [y0, y1].flatMap((y) => [-1, 1].map((z): V3 => [(x * w) / 2, y, (z * d) / 2])));
/** Heights are given from the floor and counted from the middle afterwards, so model and behaviour cannot drift apart. */
const kind = (k: Kind): Kind => ({ ...k, rings: k.rings?.map(([y, r]) => [y - k.mid, r] as const), points: k.points?.map(([x, y, z]) => [x, y - k.mid, z] as const), core: k.core.map(([x, y, z, r]) => [x, y - k.mid, z, r] as const) });
const OLIVE = 0x59603c, WORN: Surf = old(0.42), FIELD: Surf = old(0.3);
/** The bail of a bucket: a wire hanging down on one side. */
const bail = (s: Sculpt, r: number, y: number, drop: number, wire: number, c: THREE.ColorRepresentation) => { const pts: V3[] = Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI; return [Math.cos(a) * (r + 0.006), y - Math.sin(a) * drop, Math.sin(a) * (r + 0.008)]; }); for (let i = 0; i < 10; i++) bar(s, SURF.metal, c, pts[i], pts[i + 1], wire, wire, 5); for (const e of [-1, 1]) s.box(SURF.metal, c, e * (r + 0.002), y, 0, 0.012, 0.034, 0.03, { r: 0.004 }); };
/** This way up. */
const ARROW = new THREE.Shape([[-0.012, 0], [0.012, 0], [0.012, 0.022], [0.024, 0.022], [0, 0.046], [-0.024, 0.022], [-0.012, 0.022]].map(([x, y]) => new THREE.Vector2(x, y)));

export const THINGS = {
  cone: kind({
    knock: 'plastic', mass: 1.6, size: [0.3, 0.42, 0.3], mid: 0.13, points: corners(0.33, 0, 0.028, 0.33), rings: [[0.5, 0.024]], core: [[0, 0.09, 0, 0.09], [0, 0.23, 0, 0.066], [0, 0.4, 0, 0.036]], bounce: 0.25, grip: 0.7,
    make(s) {
      s.box(SURF.polymer, 0x24262b, 0, 0.016, 0, 0.33, 0.032, 0.33, { r: 0.012 }); for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(SURF.polymer, 0x1a1c20, x * 0.125, 0.036, z * 0.125, 0.05, 0.014, 0.05, { r: 0.005 });
      const at = (y: number) => 0.118 - (y - 0.03) * 0.198, part = (c: number, y0: number, y1: number, out: number, surf: Surf) => s.add(spun([[at(y0) + out - 0.003, y0], [at(y0) + out, y0 + 0.002], [at(y1) + out, y1 - 0.002], [at(y1) + out - 0.003, y1]], 22), surf, c, {}, 30);
      s.add(spun([[0.142, 0.03], [0.136, 0.042], [0.116, 0.052], [at(0.07), 0.07], [at(0.49), 0.49], [0.02, 0.499], [0.014, 0.496], [0.013, 0.46]], 22), SURF.polymer, 0xd8480f, {}, 40); part(0xd9dde2, 0.2, 0.29, 0.0025, SURF.satin); part(0xd9dde2, 0.35, 0.41, 0.0025, SURF.satin);
      stain(s, (x, y, z) => ({ k: (y < 0.12 ? 0.7 : 1) - 0.18 * Math.max(0, Math.sin(x * 31 + y * 17) * Math.sin(z * 27 + y * 9)), mix: 0x2a2420, by: y < 0.09 ? 0.3 : 0.05 }));
    },
  }),
  can: kind({
    knock: 'tin', mass: 0.05, size: [0.066, 0.12, 0.066], mid: 0.06, small: true, rings: [[0, 0.025], [0.008, 0.033], [0.108, 0.033], [0.121, 0.027]], core: [[0, 0.034, 0, 0.032], [0, 0.086, 0, 0.032]], bounce: 0.34, grip: 0.4, roll: 0.0016,
    make(s) {
      s.add(spun([[0.001, 0.006], [0.02, 0.006], [0.025, 0], [0.027, 0.001], [0.033, 0.01]], 18), SURF.alu, 0xd3d8de, {}, 30); s.add(spun([[0.033, 0.01], [0.033, 0.106], [0.0275, 0.117]], 18), SURF.paint, 0xffffff, {}, 30); s.add(spun([[0.0332, 0.028], [0.0334, 0.03], [0.0334, 0.037], [0.0332, 0.039]], 18), SURF.paint, 0x30343c, {}, 30); s.add(spun([[0.0332, 0.066], [0.0334, 0.068], [0.0334, 0.09], [0.0332, 0.092]], 18), SURF.paint, 0x8f98a6, {}, 30);
      s.add(spun([[0.0275, 0.117], [0.028, 0.121], [0.025, 0.121], [0.0235, 0.116], [0.001, 0.116]], 18), SURF.alu, 0xe1e6ea, {}, 30); s.box(SURF.alu, 0xaab0b8, 0, 0.118, -0.005, 0.014, 0.002, 0.023, { r: 0.0008 }); s.box(SURF.rubber, 0x060708, 0, 0.1167, 0.013, 0.014, 0.001, 0.011);
    },
  }),
  tin: kind({
    knock: 'tin', mass: 0.12, size: [0.084, 0.11, 0.084], mid: 0.05, small: true, rings: [[0, 0.042], [0.11, 0.042]], core: [[0, 0.041, 0, 0.041], [0, 0.069, 0, 0.041]], bounce: 0.28, grip: 0.45, roll: 0.002,
    make(s) {
      s.add(spun([[0.001, 0.004], [0.039, 0.004], [0.04, 0], [0.042, 0], [0.042, 0.004], [0.0405, 0.006], [0.0405, 0.104], [0.042, 0.106], [0.042, 0.11], [0.039, 0.11], [0.0388, 0.012], [0.001, 0.012]], 20), SURF.metal, 0xb9bec6, {}, 30);
      s.add(spun([[0.0406, 0.016], [0.041, 0.017], [0.041, 0.093], [0.0406, 0.094]], 20), CAST, 0xffffff, {}, 30); s.add(spun([[0.0411, 0.03], [0.0413, 0.031], [0.0413, 0.04], [0.0411, 0.041]], 20), CAST, 0x3b3326, {}, 30); s.box(CAST, 0xd8cfae, 0, 0.066, 0.0408, 0.034, 0.028, 0.0015);
      s.add(spun([[0.001, 0], [0.036, 0], [0.038, 0.001], [0.036, 0.002], [0.001, 0.002]], 18), SURF.metal, 0xc6ccd4, { y: 0.144, z: -0.0535, rx: -1.9 }); // The lid, bent back
    },
  }),
  bottle: kind({
    knock: 'glass', mass: 0.4, size: [0.068, 0.24, 0.068], mid: 0.1, small: true, glass: 0x2f6b45, rings: [[0, 0.03], [0.01, 0.034], [0.14, 0.034], [0.24, 0.0145]], core: [[0, 0.036, 0, 0.033], [0, 0.1, 0, 0.033], [0, 0.145, 0, 0.028], [0, 0.21, 0, 0.014]], bounce: 0.3, grip: 0.35, roll: 0.0012,
    make(s) {
      s.add(spun([[0.001, 0.005], [0.026, 0.002], [0.031, 0], [0.034, 0.008], [0.034, 0.135], [0.031, 0.155], [0.017, 0.182], [0.013, 0.2], [0.013, 0.225], [0.0148, 0.227], [0.0148, 0.238], [0.011, 0.24], [0.009, 0.236], [0.009, 0.21]], 18), SURF.glass, 0x24573a, {}, 50);
      s.add(spun([[0.0342, 0.045], [0.0346, 0.046], [0.0346, 0.112], [0.0342, 0.113]], 18), CAST, 0xb9ac86, {}, 30); s.add(spun([[0.0347, 0.052], [0.0349, 0.053], [0.0349, 0.06], [0.0347, 0.061]], 18), CAST, 0x7a1f1a, {}, 30); s.box(CAST, 0x7a1f1a, 0, 0.084, 0.0345, 0.022, 0.026, 0.0015);
    },
  }),
  carton: kind({
    knock: 'card', mass: 0.7, size: [0.42, 0.3, 0.32], mid: 0.14, points: corners(0.42, 0, 0.3, 0.32), core: [[0.055, 0.15, 0, 0.148], [-0.055, 0.15, 0, 0.148]], bounce: 0.1, grip: 0.6,
    make(s) {
      const c = 0x9b7a50; s.box(CAST, c, 0, 0.15, 0, 0.42, 0.296, 0.32, { r: 0.006 }); s.plain = true; for (const e of [-1, 1]) s.box(CAST, shade(c, 1.05), 0, 0.2985, e * 0.081, 0.418, 0.004, 0.155); s.box(SURF.satin, 0xb08d55, 0, 0.3015, 0, 0.424, 0.0015, 0.048); for (const e of [-1, 1]) s.box(SURF.satin, 0xb08d55, e * 0.2108, 0.262, 0, 0.0015, 0.08, 0.048);
      for (const e of [-1, 1]) { lettering(s, 'こわれもの', 0.036, 0x8a2016, { y: 0.19, z: e * 0.1606, ry: e > 0 ? 0 : Math.PI }, { jp: true }); if (e > 0) lettering(s, 'NIGHT MARKET 24', 0.02, 0x2b2118, { x: -0.03, y: 0.09, z: 0.1606 }); for (const x of [-0.17, 0.17]) s.add(new THREE.ShapeGeometry(ARROW).rotateY(e > 0 ? 0 : Math.PI), CAST, 0x2b2118, { x, y: 0.04, z: e * 0.1606 }); }
      s.plain = false;
      stain(s, (x, y, z) => ({ k: (y < 0.05 ? 0.62 : y < 0.1 ? 0.8 : 1) - 0.12 * Math.max(0, Math.sin(x * 19 + z * 13)) }));
    },
  }),
  bucket: kind({
    knock: 'steel', mass: 1.1, size: [0.26, 0.26, 0.26], mid: 0.12, rings: [[0, 0.1], [0.27, 0.141]], core: [[0, 0.1, 0, 0.1], [0, 0.17, 0, 0.115]], bounce: 0.22, grip: 0.45, roll: 0.004,
    make(s) {
      s.add(spun([[0.001, 0.014], [0.094, 0.014], [0.095, 0], [0.101, 0], [0.103, 0.016], [0.112, 0.08], [0.1145, 0.085], [0.113, 0.09], [0.127, 0.185], [0.1295, 0.19], [0.128, 0.195], [0.136, 0.258], [0.142, 0.262], [0.142, 0.27], [0.136, 0.271], [0.132, 0.262], [0.101, 0.024], [0.001, 0.022]], 26), SURF.metal, 0x9aa3ad, {}, 32); bail(s, 0.141, 0.245, 0.12, 0.0032, 0x7d858f);
      stain(s, (x, y, z) => ({ k: 0.82 + 0.2 * Math.sin(x * 40 + z * 23) * Math.sin(y * 31), mix: 0x5a4634, by: y < 0.03 ? 0.5 : 0.08 }));
    },
  }),
  /** Paint, with what ran down the side. */
  pail: kind({
    knock: 'tin', mass: 1.8, size: [0.17, 0.19, 0.17], mid: 0.085, rings: [[0, 0.085], [0.19, 0.087]], core: [[0, 0.086, 0, 0.084], [0, 0.105, 0, 0.084]], bounce: 0.16, grip: 0.5, roll: 0.003,
    make(s) {
      s.add(spun([[0.001, 0.005], [0.08, 0.005], [0.081, 0], [0.086, 0], [0.086, 0.006], [0.084, 0.009], [0.084, 0.178], [0.087, 0.182], [0.087, 0.19], [0.08, 0.19], [0.078, 0.184], [0.066, 0.184], [0.064, 0.187], [0.001, 0.187]], 26), SURF.metal, 0xaab0b8, {}, 30); s.add(spun([[0.0842, 0.035], [0.0847, 0.036], [0.0847, 0.15], [0.0842, 0.151]], 26), SURF.satin, 0xffffff, {}, 30); s.add(spun([[0.0848, 0.05], [0.085, 0.051], [0.085, 0.072], [0.0848, 0.073]], 26), SURF.satin, 0x5a6068, {}, 30); bail(s, 0.086, 0.158, 0.075, 0.0024, 0x7d858f);
      for (const [a, l] of [[0.3, 0.07], [0.5, 0.13], [0.72, 0.05], [2.6, 0.09], [2.75, 0.04]]) { const x = Math.cos(a) * 0.086, z = Math.sin(a) * 0.086; s.limb(SURF.paint, 0xf2f2ee, [x, 0.188, z], [x, 0.188 - l, z], [[0, 0.007, 0.003], [0.8, 0.005, 0.003], [1, 0.0065, 0.0035]], { seg: 6 }); } s.add(new THREE.CircleGeometry(0.052, 18).rotateX(-Math.PI / 2), SURF.paint, 0xf2f2ee, { y: 0.1878 });
    },
  }),
  hardhat: kind({
    knock: 'plastic', mass: 0.4, size: [0.26, 0.15, 0.3], mid: 0.055, rings: [[0, 0.138], [0.05, 0.122], [0.1, 0.096], [0.135, 0.05], [0.146, 0.012]], core: [[0, 0.07, 0, 0.068]], bounce: 0.36, grip: 0.45, roll: 0.004,
    make(s) {
      const dome = spun([[0.118, 0.006], [0.121, 0], [0.139, 0], [0.141, 0.005], [0.126, 0.011], [0.123, 0.03], [0.117, 0.065], [0.1, 0.1], [0.07, 0.129], [0.036, 0.142], [0.001, 0.146]], 26); s.add(dome, SURF.polymer, 0xffffff, {}, 34); s.add(spun([[0.113, 0.006], [0.112, 0.06], [0.09, 0.1], [0.05, 0.124], [0.001, 0.13]].reverse() as [number, number][], 20), SURF.polymer, 0x3a3c40, {}, 50);
      for (const x of [-0.032, 0, 0.032]) s.limb(SURF.polymer, 0xffffff, [x, 0.07, 0.118], [x, 0.07, -0.118], [[0, 0.006, 0.004, 0, -0.012], [0.2, 0.008, 0.006, 0, 0.045], [0.5, 0.009, 0.007, 0, 0.076], [0.8, 0.008, 0.006, 0, 0.045], [1, 0.006, 0.004, 0, -0.012]], { seg: 7 });
      s.box(SURF.polymer, 0xffffff, 0, 0.004, 0.142, 0.15, 0.006, 0.05, { r: 0.003 }); s.box(SURF.satin, 0x1f5fae, 0, 0.066, 0.118, 0.05, 0.03, 0.006, { r: 0.002, rx: -0.32 }); for (const a of [0.8, 2.34, 3.94, 5.5]) s.box(SURF.webbing, 0x2b2d31, Math.cos(a) * 0.105, 0.03, Math.sin(a) * 0.105, 0.02, 0.05, 0.006, { ry: Math.PI / 2 - a, r: 0.002 });
      stain(s, (x, y, z) => ({ k: 1 - 0.16 * Math.max(0, Math.sin(x * 33 + 1) * Math.sin(z * 29 + y * 21)) }));
    },
  }),
  /** Lying flat; `stand` puts it on its edge. */
  suitcase: kind({ knock: 'card', mass: 4.5, size: [0.54, 0.17, 0.34], mid: 0.085, points: corners(0.54, 0, 0.17, 0.34), core: [[-0.18, 0.085, 0, 0.083], [0, 0.085, 0.08, 0.083], [0, 0.085, -0.08, 0.083], [0.18, 0.085, 0, 0.083]], bounce: 0.08, grip: 0.55, make: (s) => suitcase(s, {}, 0.54, 0.17, 0.34, 0x8a5a38) }),
  jerrycan: kind({
    knock: 'steel', mass: 4.5, size: [0.17, 0.46, 0.33], mid: 0.2, points: [...corners(0.17, 0, 0.42, 0.33), [-0.05, 0.46, 0], [0.05, 0.46, 0]], core: [[0, 0.09, 0.075, 0.083], [0, 0.09, -0.075, 0.083], [0, 0.3, 0.075, 0.083], [0, 0.3, -0.075, 0.083]], bounce: 0.14, grip: 0.5,
    make(s) {
      s.box(WORN, 0xffffff, 0, 0.21, 0, 0.17, 0.42, 0.33, { r: 0.034 }); s.box(WORN, 0xc4c4c4, 0, 0.21, 0, 0.012, 0.428, 0.338, { r: 0.004 });
      for (const e of [-1, 1]) { for (const f of [-1, 1]) bar(s, WORN, 0xc9c9c9, [e * 0.086, 0.09, -f * 0.1], [e * 0.086, 0.33, f * 0.1], 0.0085, 0.0085, 6); s.add(new THREE.TorusGeometry(0.128, 0.0055, 5, 24).rotateY(Math.PI / 2).scale(1, 1.02, 0.92), WORN, 0xc9c9c9, { x: e * 0.0855, y: 0.21 }); }
      for (const k of [-0.052, 0, 0.052]) { bar(s, WORN, 0xe0e0e0, [k, 0.452, -0.095], [k, 0.452, 0.045], 0.0105, 0.0105, 8); for (const z of [-0.095, 0.045]) bar(s, WORN, 0xe0e0e0, [k, 0.415, z], [k, 0.452, z], 0.0105, 0.0105, 7); }
      s.rod(SURF.metal, 0x8f959c, 0, 0.436, 0.118, 0.031, 0.042, { seg: 16 }); s.rod(SURF.metal, 0x6f757c, 0, 0.46, 0.118, 0.034, 0.012, { seg: 16 }); s.box(SURF.metal, 0x8f959c, 0, 0.462, 0.092, 0.024, 0.014, 0.07, { r: 0.004 });
    },
  }),
  /** Gas for a stove. */
  gas: kind({
    knock: 'steel', mass: 5, size: [0.2, 0.32, 0.2], mid: 0.15, rings: [[0, 0.082], [0.045, 0.1], [0.235, 0.1], [0.35, 0.058]], core: [[0, 0.1, 0, 0.098], [0, 0.185, 0, 0.098], [0, 0.29, 0, 0.055]], bounce: 0.16, grip: 0.45, roll: 0.003,
    make(s) {
      s.add(spun([[0.074, 0.03], [0.074, 0], [0.083, 0], [0.083, 0.024]], 26), SURF.metal, 0x59606a, {}, 30); s.add(spun([[0.05, 0.026], [0.08, 0.028], [0.096, 0.046], [0.1, 0.066], [0.1, 0.132], [0.1025, 0.137], [0.1025, 0.147], [0.1, 0.152], [0.1, 0.216], [0.095, 0.24], [0.076, 0.262], [0.03, 0.274], [0.001, 0.276]], 26), SURF.satin, 0xffffff, {}, 32);
      s.plain = true; for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; if (i % 11 < 3) continue; s.box(SURF.satin, 0xf0f0f0, Math.cos(a) * 0.058, 0.308, Math.sin(a) * 0.058, 0.0175, 0.076, 0.004, { ry: Math.PI / 2 - a }); } s.plain = false; s.add(new THREE.TorusGeometry(0.058, 0.0045, 5, 22).rotateX(Math.PI / 2), SURF.satin, 0xf0f0f0, { y: 0.347 });
      s.rod(SURF.metal, 0xb59a55, 0, 0.29, 0, 0.015, 0.034, { seg: 10 }); s.rod(SURF.metal, 0x23262b, 0, 0.318, 0, 0.022, 0.018, { seg: 12 }); s.rod(SURF.metal, 0xb59a55, 0.022, 0.294, 0, 0.008, 0.03, { axis: 'x', seg: 8 }); lettering(s, 'LPG', 0.04, 0x1b1d20, { y: 0.18, z: 0.1008 }); lettering(s, '火気厳禁', 0.024, 0x1b1d20, { y: 0.1, z: 0.1008 }, { jp: true });
      stain(s, (x, y, z) => ({ k: 1 - 0.22 * Math.max(0, Math.sin(x * 37 + y * 9) * Math.sin(z * 31 + y * 23)), mix: 0x5a3018, by: y < 0.05 ? 0.45 : 0.06 }));
    },
  }),
  /** Lies along z. */
  shovel: kind({
    knock: 'steel', mass: 1.7, size: [0.22, 0.06, 1.1], mid: 0.022, points: [[-0.11, 0, 0.34], [0.11, 0, 0.34], [-0.1, 0.012, 0.6], [0.1, 0.012, 0.6], [-0.055, 0.006, -0.52], [0.055, 0.006, -0.52], [0, 0.05, 0.36], [0, 0.036, -0.5]], core: [[0, 0.03, 0.47, 0.03], [0, 0.03, 0.2, 0.018], [0, 0.028, -0.1, 0.018], [0, 0.026, -0.4, 0.018]], bounce: 0.18, grip: 0.5,
    make(s) {
      s.add(sheet((u, v) => { const x = (u - 0.5) * 0.23 * (1 - 0.12 * v * v); return [x, 0.004 + Math.abs(u - 0.5) ** 2 * 0.09 + v * v * 0.012 + 0.012 * Math.exp(-(((u - 0.5) * 11) ** 2)) * (1 - v), 0.33 + v * 0.27]; }, 8, 5, 0.004), SURF.alu, 0x9ba6b2, {}, 50);
      s.limb(SURF.metal, 0x7d8691, [0, 0.018, 0.4], [0, 0.03, 0.2], [[0, 0.022, 0.012], [0.4, 0.02, 0.018], [1, 0.0185, 0.0185]], { seg: 9 }); s.limb(PLANED, 0x8f6a3e, [0, 0.03, 0.26], [0, 0.026, -0.44], [[0, 0.0155, 0.0155], [0.5, 0.0165, 0.0165], [1, 0.016, 0.016]], { seg: 9 });
      for (const e of [-1, 1]) bar(s, SURF.polymer, 0x24272c, [0, 0.026, -0.42], [e * 0.05, 0.022, -0.51], 0.011, 0.011, 7); s.rod(SURF.polymer, 0x24272c, 0, 0.022, -0.515, 0.0145, 0.125, { axis: 'x', seg: 9 }); bolts(s, [[0, 0.049, 0.23], [0, 0.049, 0.3]], 'y', 0.006, 0xb0b6be);
    },
  }),
  helmet: kind({
    knock: 'steel', mass: 1.2, size: [0.26, 0.17, 0.28], mid: 0.07, rings: [[0, 0.136], [0.06, 0.128], [0.115, 0.104], [0.152, 0.06], [0.168, 0.014]], core: [[0, 0.082, 0, 0.08]], bounce: 0.24, grip: 0.42, roll: 0.004,
    make(s) {
      s.add(spun([[0.12, 0.004], [0.124, 0], [0.137, 0.001], [0.1375, 0.005], [0.131, 0.012], [0.13, 0.04], [0.126, 0.075], [0.112, 0.112], [0.083, 0.143], [0.045, 0.162], [0.001, 0.169]], 28), FIELD, OLIVE, {}, 34); s.add(spun(([[0.119, 0.004], [0.118, 0.06], [0.1, 0.11], [0.06, 0.142], [0.001, 0.154]] as [number, number][]).reverse(), 22), SURF.leather, 0x2a241c, {}, 50);
      s.box(FIELD, shade(OLIVE, 0.9), 0, 0.006, 0.138, 0.13, 0.006, 0.03, { r: 0.003, rx: 0.3 }); for (const [a, y] of [[0, 0.05], [Math.PI, 0.05], [1.2, 0.055], [1.95, 0.055], [4.7, 0.05]] as const) s.ball(SURF.metal, 0x5d5a50, Math.cos(a) * 0.129, y, Math.sin(a) * 0.129, 0.006, 0.006, 0.006, 7);
      s.box(SURF.metal, 0xa9a383, 0, 0.088, 0.123, 0.024, 0.026, 0.004, { r: 0.002, rx: -0.3 }); for (const e of [-1, 1]) s.limb(SURF.leather, 0x3b2a1c, [e * 0.118, 0.01, 0.02], [e * 0.07, -0.0, 0.07], [[0, 0.009, 0.0025], [1, 0.009, 0.0025]], { seg: 6 });
    },
  }),
  /** Steel box for belts of cartridges. */
  ammo: kind({
    knock: 'steel', mass: 2.4, size: [0.29, 0.19, 0.15], mid: 0.085, points: corners(0.29, 0, 0.185, 0.15), core: [[-0.07, 0.092, 0, 0.073], [0.07, 0.092, 0, 0.073]], bounce: 0.14, grip: 0.5,
    make(s) {
      s.box(WORN, OLIVE, 0, 0.078, 0, 0.278, 0.156, 0.142, { r: 0.008 }); s.box(WORN, shade(OLIVE, 1.1), 0, 0.166, 0, 0.29, 0.038, 0.152, { r: 0.008 }); s.box(WORN, shade(OLIVE, 0.85), 0, 0.147, 0, 0.294, 0.006, 0.156, { r: 0.002 }); for (const e of [-1, 1]) { s.box(WORN, shade(OLIVE, 0.92), 0, 0.075, e * 0.0715, 0.2, 0.1, 0.006, { r: 0.003 }); s.box(WORN, shade(OLIVE, 0.8), 0, 0.012, e * 0.069, 0.28, 0.02, 0.012, { r: 0.004 }); lettering(s, '7.62', 0.034, 0xb3ab74, { x: -0.03, y: 0.088, z: e * 0.0752, ry: e > 0 ? 0 : Math.PI }); lettering(s, '200', 0.02, 0xb3ab74, { x: e * 0.055, y: 0.05, z: e * 0.0752, ry: e > 0 ? 0 : Math.PI }); }
      for (const [y, w] of [[0.165, 0.05], [0.12, 0.04]]) s.box(SURF.metal, 0x6d6a5a, 0.146, y, 0, 0.008, 0.045, w, { r: 0.003 }); bar(s, SURF.metal, 0x6d6a5a, [0.152, 0.1, -0.022], [0.152, 0.1, 0.022], 0.004, 0.004, 6); s.box(SURF.metal, 0x6d6a5a, -0.146, 0.158, 0, 0.008, 0.05, 0.08, { r: 0.003 });
      for (const e of [-1, 1]) bar(s, SURF.metal, 0x77745f, [e * 0.055, 0.186, 0], [e * 0.05, 0.194, 0.03], 0.0035, 0.0035, 5); bar(s, SURF.metal, 0x77745f, [-0.05, 0.194, 0.03], [0.05, 0.194, 0.03], 0.0045, 0.0045, 6);
    },
  }),
  /** Mess tin with its handle folded out. */
  mess: kind({
    knock: 'tin', mass: 0.3, size: [0.17, 0.07, 0.11], mid: 0.032, small: true, points: [...corners(0.155, 0, 0.068, 0.09), [0.17, 0.056, 0]], core: [[-0.04, 0.035, 0, 0.033], [0.04, 0.035, 0, 0.033]], bounce: 0.24, grip: 0.4,
    make(s) {
      const rim = (k: number, y: number): V3[] => Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** 0.55 * 0.084 * k, y, Math.sign(q) * Math.abs(q) ** 0.62 * 0.053 * k]; });
      const wall = (rows: [number, number][]) => { const pos: number[] = []; for (let i = 0; i < rows.length - 1; i++) { const a = rim(...rows[i]), b = rim(...rows[i + 1]); for (let j = 0; j < 24; j++) { const n = (j + 1) % 24; pos.push(...a[j], ...b[j], ...a[n], ...a[n], ...b[j], ...b[n]); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g; };
      s.add(wall([[0.02, 0.002], [0.9, 0.001], [0.96, 0.006], [0.98, 0.03], [1, 0.064], [1.03, 0.067], [1.02, 0.07], [0.97, 0.069], [0.94, 0.03], [0.92, 0.008], [0.02, 0.006]]), SURF.alu, 0x8f949a, {}, 40);
      for (const e of [-1, 1]) bar(s, SURF.metal, 0x6b7077, [0.084, 0.052, e * 0.014], [0.172, 0.058, e * 0.009], 0.0032, 0.0032, 5); bar(s, SURF.metal, 0x6b7077, [0.172, 0.058, -0.009], [0.172, 0.058, 0.009], 0.0032, 0.0032, 5); s.box(SURF.metal, 0x6b7077, 0.083, 0.05, 0, 0.006, 0.022, 0.04, { r: 0.002 }); stain(s, (x, y, z) => ({ k: y < 0.02 ? 0.45 : 0.8 + 0.25 * Math.sin(x * 60 + z * 41) }));
    },
  }),
} satisfies Record<string, Kind>;
export type ThingName = keyof typeof THINGS;

export interface Put {
  ry?: number; /** On its side. */ lie?: boolean; /** On its long edge: suitcases. */ stand?: boolean; tint?: THREE.ColorRepresentation;
  /** Height of what it stands on. Found by looking down from half a metre above the floor when left out. */
  y?: number; on?: Carrier & { group: THREE.Group };
}
type Turned = [number, number, number, number];
const Q = new THREE.Quaternion(), YAW = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), TIPPED = new Map<ThingName, { y: number; q: Turned }>();
/** How a thing lies on its side: let one fall over on an empty floor, once, and look. */
function lying(name: ThingName) {
  let r = TIPPED.get(name); if (r) return r;
  const k: Kind = THINGS[name], l = new Loose(new CollisionWorld()), b = l.add(k, 0, 0.5, 0, [0, 0, Math.SQRT1_2, Math.SQRT1_2]); for (let low = 0.5; low > 0.02; low -= 0.02) b.y = b.py = Math.min(b.y, low + k.size[0] / 2); l.wake(b); for (let i = 0; i < 600 && l.awake; i++) l.update(1 / 60);
  TIPPED.set(name, (r = { y: b.y, q: [b.qx, b.qy, b.qz, b.qw] })); return r;
}

interface Item { body: Body; name: ThingName; tint: THREE.Color; heap: Heap | null; place: THREE.Matrix4; moved: boolean }
/** All of one kind in one place. `at` is where the place was when they were last sorted by distance, `until` how far they are drawn: until about six points of the screen are left of them. */
interface Heap { mesh: THREE.InstancedMesh; list: Item[]; on: THREE.Object3D | null; at: THREE.Vector3; until: number }
/** They are sorted again when the eye has moved this many metres. */
const STRIDE = 1.5;

/** The loose things of one map: puts them down, draws them and tells the rest of the game what became of them. */
export class LooseThings {
  readonly loose: Loose;
  readonly root = new THREE.Group();
  /** What puddles need not show. */
  readonly small: THREE.Object3D[] = [];
  private items: Item[] = [];
  private sets: Heap[] = [];
  /** Null until play begins: while loading everything is drawn, or its shader would be made in the middle of a fight. */
  private eye: THREE.Vector3 | null = null;
  private of = new Map<Body, ThingName>();
  private turn = 0;

  /** `rise`: how far the drawn floor lies above the solid one, where it does. */
  constructor(private world: CollisionWorld, rise: Loose['rise'] = null) { this.loose = new Loose(world); this.loose.rise = rise; this.loose.onMove = () => this.draw(); }

  /** Something wants to be heard: what it is made of, where, and how hard, 0 to 1. */
  set onKnock(f: (kind: Knock, at: P3, strength: number) => void) { this.loose.onKnock = f; }

  /** Call it after everything solid is there. On phones only every second one is put down. */
  put(name: ThingName, x: number, z: number, o: Put = {}) {
    if (DETAIL.lite && this.turn++ % 2) return;
    const k: Kind = THINGS[name], base = o.on?.group.position, from = { x: x + (base?.x ?? 0), y: (o.y ?? this.world.level) + 0.5, z: z + (base?.z ?? 0) };
    let y = o.y ?? from.y - (this.world.raycast(from, { x: 0, y: -1, z: 0 }, 2)?.dist ?? 0.5); if (y < this.world.floorY + 0.01) y += this.loose.rise?.(from.x, from.z) ?? 0;
    let high = k.mid; Q.identity(); if (o.lie) { const r = lying(name); high = r.y; Q.set(...r.q); } else if (o.stand) { high = k.size[2] / 2; Q.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); }
    Q.premultiply(YAW.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, o.ry ?? 0)); const body = this.loose.add(k, x, y - (base?.y ?? 0) + high, z, [Q.x, Q.y, Q.z, Q.w], o.on ?? null); this.of.set(body, name);
    for (const b of this.world.boxes) if (Math.abs(b.maxY - y) < 0.01 && from.x > b.minX && from.x < b.maxX && from.z > b.minZ && from.z < b.maxZ) body.bed = b;
    this.items.push({ body, name, tint: new THREE.Color(o.tint ?? 0xffffff), heap: null, place: new THREE.Matrix4(), moved: true });
  }

  /** One draw call for each kind in each place. */
  build(mat: THREE.Material): THREE.Group {
    const sets = new Map<string, Item[]>(), shapes = new Map<ThingName, THREE.BufferGeometry>();
    for (const i of this.items) { const on = i.body.on as Put['on'], key = i.name + (on ? on.group.uuid : ''); let l = sets.get(key); if (!l) sets.set(key, (l = [])); l.push(i); }
    for (const list of sets.values()) {
      const { name, body } = list[0], k: Kind = THINGS[name]; let g = shapes.get(name);
      if (!g) { const s = new Sculpt(); k.make(s); s.bake(); shapes.set(name, (g = s.merge().translate(0, -k.mid, 0))); }
      const mesh = new THREE.InstancedMesh(g, mat, list.length); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (k.small) { mesh.userData.noShadow = true; this.small.push(mesh); }
      const on = (body.on as Put['on'])?.group ?? null, heap: Heap = { mesh, list, on, at: new THREE.Vector3(), until: Math.min(46, Math.max(14, Math.max(...k.size) * 90)) * (DETAIL.lite ? 0.6 : 1) }; list.forEach((i, n) => { i.heap = heap; mesh.setColorAt(n, i.tint); }); this.sets.push(heap); (on ?? this.root).add(mesh);
    }
    this.draw(); return this.root;
  }

  update(dt: number, walkers: readonly Walker[]) { this.loose.update(dt, walkers); }
  shot(o: P3, d: P3, dist: number, power: number) { const r = this.loose.shot(o, d, dist, power); return r && { ...r, knock: r.body.build.knock, glass: this.glass(r.body) }; }
  /** Returns the bottles that stood too close. */
  blast(p: P3, r: number): { body: Body; at: P3; glass: THREE.Color }[] { return this.loose.blast(p, r).flatMap((body) => { const glass = this.glass(body), o = body.on?.group.position; return glass ? [{ body, glass, at: { x: body.x + (o?.x ?? 0), y: body.y + (o?.y ?? 0), z: body.z + (o?.z ?? 0) } }] : []; }); }
  /** It burst. */
  gone(b: Body) { this.loose.remove(b); const i = this.items.find((q) => q.body === b); if (i) i.moved = true; this.draw(); }
  private glass(b: Body): THREE.Color | null { const c = (THINGS[this.of.get(b)!] as Kind).glass; return c === undefined ? null : new THREE.Color(c); }

  /** Tells where the picture is taken from: only what is near enough to be made out is drawn. Costs nothing while nobody moves. */
  see(eye: P3) {
    const e = this.eye, far = !e || Math.hypot(eye.x - e.x, eye.y - e.y, eye.z - e.z) > STRIDE; if (far) this.eye = (e ?? new THREE.Vector3()).set(eye.x, eye.y, eye.z);
    for (const s of this.sets) if (far || (s.on && s.on.position.distanceToSquared(s.at) > STRIDE * STRIDE)) this.pack(s);
  }

  private draw() {
    const t = this.loose.share, changed = new Set<Heap>();
    for (const i of this.items) {
      const b = i.body; if (!b.awake && !i.moved) continue; i.moved = b.awake; if (!i.heap) continue; changed.add(i.heap); if (b.gone) continue;
      P.set(b.px + (b.x - b.px) * t, b.py + (b.y - b.py) * t, b.pz + (b.z - b.pz) * t); const s = b.ox * b.qx + b.oy * b.qy + b.oz * b.qz + b.ow * b.qw < 0 ? -t : t, u = 1 - t; Q.set(b.ox * u + b.qx * s, b.oy * u + b.qy * s, b.oz * u + b.qz * s, b.ow * u + b.qw * s).normalize(); i.place.compose(P, Q, ONE);
    }
    for (const s of changed) this.pack(s);
  }
  /** Puts what is near at the front of the list and leaves the rest out, so that a kind with nothing near is not drawn at all. */
  private pack(s: Heap) {
    const { mesh, on } = s, e = this.eye; if (on) s.at.copy(on.position); let n = 0;
    for (const i of s.list) { const { x, y, z } = i.body; if (i.body.gone || e && Math.hypot(x + s.at.x - e.x, y + s.at.y - e.y, z + s.at.z - e.z) > s.until) continue; mesh.setMatrixAt(n, i.place); mesh.setColorAt(n++, i.tint); }
    mesh.visible = n > 0; mesh.count = n; if (!n) return; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; mesh.computeBoundingSphere();
  }
}
