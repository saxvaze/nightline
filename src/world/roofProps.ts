import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hdr } from './materials';
import { seeded } from './random';
import { SURF, Sculpt, place } from './sculpt';
import { CAST, against, cageLamp, pipe, serviceDoor, stain } from './streetParts';

/** Things that stand on roofs and building sites. As in `props.ts`, each fills the solid box named beside it. */
const at = (s: Sculpt, o: Parameters<typeof place>[0], make: () => void) => { const old = s.base; s.base = place(o); make(); s.base = old; s.bake({ ground: true }); };
const STEEL = 0x6d7480, DARK = 0x3a3f4a, BLACK = 0x101216;

/** Weather on a surface: dark where water runs and collects, rust below anything bolted on. `n` makes each thing its own. */
const worn = (s: Sculpt, n: number, foot = 0.5, rust = 0.35) => stain(s, (x, y, z) => { const run = Math.sin(x * 7.3 + z * 9.1 + n) * Math.sin(x * 2.9 - z * 4.7 + n * 1.7), low = Math.max(0, 1 - y / foot); return { k: 1 - 0.34 * low - 0.16 * Math.max(0, run), mix: 0x5a3520, by: rust * Math.max(0, run - 0.25) * 1.5 + 0.18 * low * rust }; });

/** Blades of a roof fan, 1 m across. They turn, so they are their own mesh. */
export function fanBlades(): THREE.BufferGeometry {
  const s = new Sculpt(); s.rod(SURF.metal, 0x767c88, 0, 0, 0, 0.11, 0.07, { seg: 14 });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; s.box(SURF.metal, 0x59606c, Math.cos(a) * 0.28, 0, -Math.sin(a) * 0.28, 0.37, 0.014, 0.17, { ry: a, rx: 0.42, r: 0.005 }); }
  return s.merge();
}

/** Water tank on a poured foot, 3 by 3 by 0.9: a steel drum 2.6 across, or bolted panels 2.3 across, both up to 4.2. */
export function waterTank(s: Sculpt, x: number, z: number, color: THREE.ColorRepresentation, seed = 1) {
  at(s, { x, z, ry: Math.round(seed % 4) * (Math.PI / 2) }, () => {
    s.box(CAST, 0x7d828d, 0, 0.42, 0, 2.94, 0.84, 2.94, { r: 0.03 }); worn(s, seed, 0.7, 0.2); s.box(CAST, 0x959aa5, 0, 0.87, 0, 3, 0.07, 3, { r: 0.02 }); worn(s, seed + 2, 0.1, 0.4);
    for (const e of [-1, 1]) for (const f of [-1, 1]) for (const y of [0.24, 0.62]) { s.rod(SURF.rubber, 0x24262b, e * 0.8, y, f * 1.472, 0.022, 0.006, { axis: 'z', seg: 8 }); s.rod(SURF.rubber, 0x24262b, f * 1.472, y, e * 0.8, 0.022, 0.006, { axis: 'x', seg: 8 }); }
    if (seed % 2) { // Panels pressed with a cross and bolted along their flanges
      for (const q of [-0.9, 0, 0.9]) s.box(SURF.metal, DARK, q, 0.97, 0, 0.12, 0.14, 2.3, { r: 0.01 });
      for (let j = 0; j < 3; j++) for (let side = 0; side < 4; side++) for (const u of [-0.56, 0.56]) { const a = (side * Math.PI) / 2, y = 1.55 + j * 1.02, n = seed + j * 3 + side; against(s, Math.sin(a) * 1.1, y, Math.cos(a) * 1.1, a, () => { s.box(SURF.satin, color, u, 0, 0, 1.1, 1.0, 0.07, { r: 0.02 }); worn(s, n + u, 0.6, 0.5); s.add(new THREE.ConeGeometry(0.62, 0.075, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2), SURF.satin, color, { x: u, z: 0.055 }); for (let i = 0; i < 5; i++) s.rod(SURF.metal, 0xa3a8b2, u - 0.44 + i * 0.22, 0.475, 0.04, 0.013, 0.012, { axis: 'z', seg: 6 }); }); }
      s.box(SURF.satin, color, 0, 4.1, 0, 2.28, 0.08, 2.28, { r: 0.02 }); s.rod(SURF.satin, 0x9aa0ab, 0.5, 4.17, 0.5, 0.32, 0.1, { seg: 20 });
    } else {
      s.add(new THREE.CylinderGeometry(1.27, 1.27, 2.9, 40, 9, true), SURF.satin, color, { y: 2.42 }); worn(s, seed, 1.6, 0.9);
      for (const y of [1.0, 1.95, 2.9, 3.84]) { s.add(new THREE.TorusGeometry(1.28, 0.03, 6, 40).rotateX(Math.PI / 2), SURF.metal, DARK, { y }); s.box(SURF.metal, 0x767c88, 1.3, y, 0.1, 0.07, 0.1, 0.16, { r: 0.01 }); }
      s.add(new THREE.ConeGeometry(1.31, 0.36, 40, 2, true), SURF.satin, color, { y: 4.03 }); worn(s, seed + 5, 5, 0.8); s.rod(SURF.metal, DARK, 0, 4.18, 0, 0.26, 0.1, { seg: 16 });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.4; s.box(SURF.metal, DARK, Math.cos(a) * 1.22, 0.95, Math.sin(a) * 1.22, 0.24, 0.1, 0.24, { r: 0.01 }); }
    }
    // Ladder with a hoop cage, valve, gauge and the pipe that goes down through the roof
    for (const e of [-0.22, 0.22]) s.rod(SURF.metal, STEEL, e, 2.6, 1.42, 0.022, 3.3, { seg: 8 }); for (let i = 0; i < 10; i++) s.rod(SURF.metal, STEEL, 0, 1.1 + i * 0.33, 1.42, 0.016, 0.44, { axis: 'x', seg: 6 }); for (const y of [2.5, 3.2, 3.9]) s.add(new THREE.TorusGeometry(0.33, 0.012, 4, 16, Math.PI).rotateX(Math.PI / 2), SURF.metal, STEEL, { x: 0, y, z: 1.4 });
    s.limb(SURF.satin, 0x5f6672, [1.2, 1.4, 0.4], [1.4, 0.98, 0.4], [[0, 0.07, 0.07], [1, 0.07, 0.07]], { seg: 10 }); s.rod(SURF.satin, 0x5f6672, 1.4, 0.94, 0.4, 0.075, 0.14, { seg: 10 }); s.add(new THREE.TorusGeometry(0.13, 0.02, 6, 16), SURF.paint, 0xb3282c, { x: 1.37, y: 1.4, z: 0.4, ry: Math.PI / 2 }); s.rod(SURF.armour, 0xdfe2e6, 1.3, 1.75, 0.0, 0.09, 0.05, { axis: 'x', seg: 14 });
    s.box(SURF.satin, 0xe6e8ec, 0, 2.35, -1.3, 0.7, 0.42, 0.03, { r: 0.01 }); s.box(SURF.satin, 0x17191d, 0, 2.42, -1.318, 0.5, 0.06, 0.02); s.box(SURF.satin, 0x17191d, -0.08, 2.28, -1.318, 0.34, 0.05, 0.02);
    s.rod(SURF.metal, DARK, 0, 4.27, 0, 0.03, 0.1, { seg: 6 }); s.ball(SURF.glow, hdr('#ff2a2a', 3), 0, 4.35, 0, 0.06, 0.07, 0.06, 8);
  });
}

/** Air plant: 3 by 1.5, 1.15 high. Without `blades` the two fans are left out, for whoever turns them: they belong at 0.74 either side of the middle, 1.11 up. Wires, fins and screws go to `fine`. */
export function airVent(s: Sculpt, x: number, z: number, turned = false, seed = 1, blades = true, fine: Sculpt = s) {
  const r = seeded(seed + 71), paint = [0xa9aca6, 0x9aa4a8, 0xb0a898, 0x87919c][Math.floor(r() * 4)];
  const old = fine.base; fine.base = place({ x, z, ry: turned ? Math.PI / 2 : 0 });
  at(s, { x, z, ry: turned ? Math.PI / 2 : 0 }, () => {
    for (const e of [-1.2, 0, 1.2]) { s.box(CAST, 0x6f747e, e, 0.05, 0, 0.3, 0.1, 1.46, { r: 0.015 }); s.box(SURF.rubber, 0x15161a, e, 0.115, 0, 0.2, 0.03, 1.3); } s.box(SURF.metal, DARK, 0, 0.17, 0, 2.86, 0.1, 1.34, { r: 0.012 });
    s.box(SURF.satin, paint, 0, 0.63, 0, 2.9, 0.84, 1.38, { r: 0.035 }); worn(s, seed, 0.75, 0.9); s.box(SURF.satin, paint, 0, 1.055, 0, 3, 0.05, 1.5, { r: 0.018 }); worn(s, seed + 3, 0.1, 0.8);
    for (const e of [-0.74, 0.74]) { // Fan wells with a wire guard
      s.rod(SURF.rubber, 0x0a0b0d, e, 1.083, 0, 0.55, 0.012, { seg: 28 }); s.add(new THREE.TorusGeometry(0.57, 0.034, 6, 24).rotateX(Math.PI / 2), SURF.satin, paint, { x: e, y: 1.09 }); for (const q of [0.2, 0.34, 0.47]) fine.add(new THREE.TorusGeometry(q, 0.007, 3, 18).rotateX(Math.PI / 2), SURF.metal, 0x9298a3, { x: e, y: 1.14 }); for (let i = 0; i < 4; i++) fine.box(SURF.metal, 0x9298a3, e, 1.143, 0, 1.12, 0.01, 0.01, { ry: (i * Math.PI) / 4, r: 0.002 });
      if (blades) for (let i = 0; i < 5; i++) s.box(SURF.metal, 0x59606c, e, 1.11, 0, 0.96, 0.012, 0.13, { ry: (i * Math.PI) / 5 + r() });
    }
    for (const f of [-1, 1]) {
      s.box(SURF.rubber, 0x101216, -0.64, 0.6, f * 0.682, 1.46, 0.68, 0.03); fine.plain = true; for (let i = 0; i < 24; i++) fine.box(SURF.metal, i % 9 === 4 ? 0x6d6a62 : 0x8a8f98, -1.34 + i * 0.0608, 0.6, f * 0.704, 0.014, 0.66, 0.03); fine.plain = false; for (const y of [0.42, 0.62, 0.82]) s.box(SURF.metal, 0x6b717c, -0.64, y, f * 0.724, 1.48, 0.012, 0.01); // Fins behind a bar
      for (const [px, w] of [[0.5, 0.72], [1.14, 0.5]]) { s.box(SURF.satin, paint, px, 0.6, f * 0.7, w, 0.7, 0.03, { r: 0.012 }); worn(s, seed + px * 9 + f, 0.6, 1); for (const e of [-1, 1]) for (const y of [0.32, 0.88]) fine.rod(SURF.metal, 0x767c88, px + e * (w / 2 - 0.05), y, f * 0.718, 0.012, 0.01, { axis: 'z', seg: 6 }); }
      s.box(SURF.metal, DARK, 0.76, 0.6, f * 0.726, 0.03, 0.16, 0.03, { r: 0.006 }); s.box(SURF.satin, 0xd99a1c, 0.44, 0.78, f * 0.718, 0.18, 0.12, 0.006); s.box(SURF.satin, 0xd8dade, 1.14, 0.7, f * 0.718, 0.26, 0.16, 0.006); s.box(SURF.satin, 0x24262b, 1.14, 0.72, f * 0.722, 0.2, 0.02, 0.004);
      s.box(SURF.glow, hdr(r() < 0.5 ? '#4dff9d' : '#ffb020', 2.2), 1.3, 0.86, f * 0.722, 0.03, 0.03, 0.01);
    }
    // Lagged pipes out of one end and into the roof
    for (const q of [-0.3, -0.08]) { s.limb(SURF.cloth, 0x24262b, [1.44, 0.5, q], [1.475, 0.3, q], [[0, 0.045, 0.045], [1, 0.045, 0.045]], { seg: 8 }); s.rod(SURF.cloth, 0x24262b, 1.475, 0.16, q, 0.045, 0.3, { seg: 8 }); } s.box(SURF.satin, 0x6b717c, 1.46, 0.62, 0.34, 0.06, 0.42, 0.34, { r: 0.012 });
  });
  if (fine !== s) fine.base = old;
}

/** Stair house with a door on its +z side: 3.4 by 3, 2.9 high. */
export function stairHouse(s: Sculpt, x: number, z: number, ry: number, glow = '#ffb46a') {
  at(s, { x, z, ry }, () => {
    const n = x * 1.3 + z; s.box(CAST, 0x747984, 0, 1.32, 0, 3.24, 2.64, 2.84, { r: 0.02 }); worn(s, n, 1.0, 0.25);
    for (const y of [0.9, 1.8]) for (const e of [-1, 1]) { s.box(CAST, 0x565b66, 0, y, e * 1.421, 3.24, 0.014, 0.006); s.box(CAST, 0x565b66, e * 1.621, y, 0, 0.006, 0.014, 2.84); } // Joints of the formwork, with the holes of its ties
    for (const e of [-1.3, 1.3]) for (const y of [0.45, 1.35, 2.25]) for (const f of [-1, 1]) { s.rod(SURF.rubber, 0x33363d, e, y, f * 1.422, 0.02, 0.006, { axis: 'z', seg: 8 }); s.rod(SURF.rubber, 0x33363d, f * 1.622, y, e * 0.8, 0.02, 0.006, { axis: 'x', seg: 8 }); }
    s.box(CAST, 0x8a8f9a, 0, 2.74, 0, 3.4, 0.16, 3, { r: 0.02 }); worn(s, n + 4, 0.1, 0.5); s.box(SURF.metal, 0x59606c, 0, 2.845, 0, 3.4, 0.05, 3, { r: 0.012 });
    against(s, 0, 0, 1.42, 0, () => serviceDoor(s, 0x35506a, Math.abs(Math.round(n)))); against(s, 0, 2.42, 1.43, 0, () => cageLamp(s, glow, 3.6));
    for (const e of [-1, 1]) { s.box(SURF.metal, DARK, e * 1.63, 1.8, -0.4, 0.03, 0.8, 1.08, { r: 0.006 }); for (let i = 0; i < 7; i++) s.box(SURF.satin, 0x6b717c, e * 1.65, 1.47 + i * 0.11, -0.4, 0.05, 0.075, 1.0, { rz: e * -0.6, r: 0.006 }); }
    pipe(s, [[-1.2, 0, -1.49], [-1.2, 2.6, -1.49]], 0.05, 0x5f6672); pipe(s, [[1.2, 0, 1.47], [1.2, 1.5, 1.47], [1.2, 2.5, 1.47]], 0.022, 0x9298a3); s.box(SURF.satin, 0x8a8f86, 1.2, 1.5, 1.47, 0.24, 0.34, 0.1, { r: 0.012 }); worn(s, n, 1, 0.6);
    // On top: an aerial with its stays, a dish, and the box that feeds them
    s.limb(SURF.metal, 0x767c88, [-1.2, 2.86, -0.8], [-1.2, 5.9, -0.8], [[0, 0.03, 0.03], [1, 0.012, 0.012]], { seg: 6 }); for (let i = 0; i < 6; i++) s.box(SURF.metal, 0x8a8f98, -1.2, 4.5 + i * 0.22, -0.8, 0.95 - i * 0.12, 0.018, 0.018, { ry: 0.6 }); for (const [a, c] of [[0.6, -1.3], [-1.6, 1.0], [1.0, 1.0]]) s.limb(SURF.metal, 0x24262b, [-1.2, 4.6, -0.8], [a, 2.88, c], [[0, 0.006, 0.006], [1, 0.006, 0.006]], { seg: 4 });
    s.rod(SURF.metal, 0x59606c, 0.9, 3.15, -0.7, 0.03, 0.6, { seg: 8 }); const dish = new THREE.SphereGeometry(0.55, 22, 6, 0, 6.283, 0, 0.75); s.add(dish, SURF.satin, 0xc9ccd0, { x: 0.9, y: 3.35, z: -1.0, rx: 2.0 }); worn(s, n, 9, 0.5); s.limb(SURF.metal, 0x59606c, [0.9, 3.5, -0.62], [0.9, 3.75, -0.2], [[0, 0.012, 0.012], [1, 0.012, 0.012]], { seg: 5 }); s.box(SURF.satin, 0x8a8f98, 0.1, 3.0, -0.9, 0.5, 0.26, 0.34, { r: 0.02 }); worn(s, n + 1, 9, 0.7);
  });
}

/** Building panels strapped on battens: 3 by 1.5, 1.15 high. */
export function panelStack(s: Sculpt, x: number, z: number, turned = false, seed = 1) {
  const r = seeded(seed + 11), kind = seed % 3;
  at(s, { x, z, ry: turned ? Math.PI / 2 : 0 }, () => {
    for (const e of [-1.1, 0, 1.1]) { s.box(SURF.wood, 0x6a5038, e, 0.05, 0, 0.12, 0.1, 1.42, { r: 0.008 }); s.box(SURF.wood, 0x5f4731, e, 0.61, 0, 0.1, 0.07, 1.44, { r: 0.006 }); }
    // Two lifts of boards with battens between: plasterboard with paper edges, plywood, or insulation in foil
    for (const [y0, high] of [[0.1, 0.475], [0.645, 0.48]]) {
      const n = kind === 2 ? 4 : 13, t = high / n; s.plain = kind !== 2;
      for (let i = 0; i < n; i++) { const out = r() < 0.15 ? 0.05 : 0.012, edge = kind === 0 ? [0xc9c3b4, 0xb8b2a2, 0xa8b4a4][i % 3] : kind === 1 ? [0x9a7448, 0x86643c, 0xa88254][i % 3] : 0xc2b26a; s.box(kind === 2 ? SURF.cloth : kind === 1 ? SURF.wood : CAST, edge, (r() - 0.5) * out, y0 + (i + 0.5) * t, (r() - 0.5) * out, 2.93, t - (kind === 2 ? 0.012 : 0.004), 1.43, { r: 0.012 }); stain(s, () => ({ k: 0.82 + 0.3 * ((i * 7.3) % 1) })); }
      s.plain = false;
    }
    if (kind === 0) { s.box(CAST, 0x9fa6a0, 0.3, 1.128, -0.05, 1.7, 0.012, 1.1, { ry: 0.06 }); s.box(SURF.satin, 0x3f6a8a, 0.9, 0.86, 0.722, 0.5, 0.2, 0.006); s.box(SURF.satin, 0xdfe2e6, 0.9, 0.86, 0.726, 0.4, 0.04, 0.004); }
    for (const e of [-0.85, 0.85]) { for (const f of [-1, 1]) s.box(SURF.rubber, 0xc97a1c, e, 0.6, f * 0.733, 0.045, 1.05, 0.006); s.box(SURF.rubber, 0xc97a1c, e, 1.134, 0, 0.045, 0.006, 1.47); s.box(SURF.metal, 0x9aa0ab, e, 0.98, 0.742, 0.08, 0.06, 0.016, { r: 0.004 }); s.limb(SURF.rubber, 0xc97a1c, [e, 0.95, 0.745], [e + 0.05, 0.6, 0.748], [[0, 0.02, 0.003], [1, 0.02, 0.003]], { seg: 5 }); }
  });
}

/** Light building blocks on two pallets, one on the other: fills w by h by d. Every 0.24 m of height is a layer. */
export function blockPallet(s: Sculpt, x: number, z: number, w: number, h: number, d: number, seed: number) {
  const r = seeded(seed * 7 + 3), LAYER = 0.24, FOOT = 0.13, layers = Math.round((h - FOOT * 2) / LAYER), half = 4;
  at(s, { x, z }, () => {
    for (let tier = 0; tier < 2; tier++) {
      const y0 = tier * (FOOT + half * LAYER), n = tier ? layers - half : half, top = y0 + FOOT + n * LAYER;
      for (const e of [-1, 0, 1]) { s.box(SURF.wood, 0x6a5038, 0, y0 + 0.045, e * (d / 2 - 0.06), w - 0.02, 0.075, 0.09, { r: 0.006 }); s.box(SURF.wood, 0x7a5e40, e * (w / 2 - 0.08), y0 + 0.106, 0, 0.12, 0.03, d - 0.01, { r: 0.005 }); }
      for (const e of [-0.33, 0.33]) s.box(SURF.wood, 0x86684a, e * w, y0 + 0.106, 0, 0.1, 0.03, d - 0.01, { r: 0.005 });
      s.plain = true; s.box(CAST, 0x3b3a38, 0, (y0 + FOOT + top) / 2, 0, w - 0.05, top - y0 - FOOT - 0.02, d - 0.07); s.plain = false; // Or lamps far behind shine through the joints
      for (let k = 0; k < n; k++) {
        const ends = k % 2 ? [0, 1 / 6, 1 / 2, 5 / 6, 1] : [0, 1 / 3, 2 / 3, 1], y = y0 + FOOT + (k + 0.5) * LAYER;
        for (let i = 1; i < ends.length; i++) for (const f of [-1, 1]) {
          const bw = (ends[i] - ends[i - 1]) * w, cx = ((ends[i] + ends[i - 1]) / 2 - 0.5) * w, tone = 0.84 + r() * 0.22, dust = r() * 9;
          s.box(CAST, new THREE.Color(0xb4b6b2).multiplyScalar(tone), cx, y, (f * d) / 4 - f * r() * 0.014, bw - 0.008, LAYER - 0.006, d / 2 - 0.012, { r: 0.011, ry: (r() - 0.5) * 0.012 });
          stain(s, (px, py, pz) => ({ k: 0.9 + 0.1 * Math.sin(px * 31 + dust) * Math.sin(py * 27 + pz * 19) }));
        }
      }
      // Straps over boards on the edges, tightened with a buckle
      for (const e of [-0.27, 0.27]) {
        for (const f of [-1, 1]) { s.box(SURF.rubber, 0x2456a8, e * w, (y0 + top) / 2 + 0.03, f * (d / 2 + 0.001), 0.032, top - y0 - 0.05, 0.005); s.box(SURF.wood, 0x9a7a52, e * w, top - 0.035, f * (d / 2 + 0.002), 0.16, 0.075, 0.012, { r: 0.003 }); }
        s.box(SURF.rubber, 0x2456a8, e * w, top + 0.003, 0, 0.032, 0.005, d); s.box(SURF.metal, 0x9aa0ab, e * w, top - 0.2, d / 2 + 0.008, 0.05, 0.05, 0.012, { r: 0.003 });
      }
      if ((seed + tier) % 2) { s.box(CAST, 0xd9dcd6, w * 0.02, y0 + 0.62, d / 2 + 0.001, 0.2, 0.28, 0.003, { rz: 0.03 }); for (const q of [0.08, 0.03, -0.02]) s.box(CAST, 0x2a2d33, w * 0.02 - 0.01, y0 + 0.62 + q, d / 2 + 0.004, 0.13, 0.014, 0.002, { rz: 0.03 }); }
    }
    if (layers < half * 2) { // The opened one: what was left on top at the end of the shift
      s.box(CAST, 0xa9aba7, w * 0.24, h + 0.06, -0.14, 0.24, 0.12, 0.2, { r: 0.01, ry: 0.5 }); s.box(CAST, 0x9ea09c, w * 0.3, h + 0.05, 0.2, 0.2, 0.1, 0.16, { r: 0.012, ry: -0.3 });
      s.rod(SURF.satin, 0x2a2d33, -w * 0.22, h + 0.14, 0.06, 0.11, 0.28, { top: 0.14, seg: 18 }); s.rod(CAST, 0x8d8b84, -w * 0.22, h + 0.27, 0.06, 0.126, 0.012, { seg: 18 }); s.box(SURF.wood, 0x9a6a3a, -w * 0.18, h + 0.36, 0.06, 0.03, 0.26, 0.03, { r: 0.008, rz: -0.22 });
    }
  });
}

/** The two bright faces of a work lamp, as a mesh of their own so they can be shot out. */
export function workLampFaces(): THREE.BufferGeometry {
  const s = new THREE.BoxGeometry(0.25, 0.17, 0.012), out = mergeGeometries([-0.19, 0.19].map((e) => s.clone().rotateX(-0.2).translate(e, 2.055, 0.068)), false)!; out.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(out.attributes.position.count * 3).fill(1), 3)); return out;
}

/** Work lamp on three legs. Thin enough to walk past. Without `lit` its faces are left out. */
export function workLamp(s: Sculpt, x: number, z: number, ry: number, lit = true) {
  at(s, { x, z, ry }, () => {
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.5; s.limb(SURF.satin, 0xc9921c, [0, 0.9, 0], [Math.cos(a) * 0.42, 0.02, Math.sin(a) * 0.42], [[0, 0.018, 0.018], [1, 0.014, 0.014]], { seg: 6 }); s.limb(SURF.metal, STEEL, [0, 0.42, 0], [Math.cos(a) * 0.23, 0.42, Math.sin(a) * 0.23], [[0, 0.008, 0.008], [1, 0.008, 0.008]], { seg: 5 }); s.ball(SURF.rubber, BLACK, Math.cos(a) * 0.42, 0.02, Math.sin(a) * 0.42, 0.028, 0.02, 0.028, 6); }
    s.rod(SURF.satin, 0xc9921c, 0, 0.95, 0, 0.026, 0.5, { seg: 8 }); s.rod(SURF.metal, STEEL, 0, 1.5, 0, 0.016, 0.95, { seg: 8 }); for (const y of [0.9, 1.2]) { s.rod(SURF.rubber, BLACK, 0, y, 0, 0.035, 0.05, { seg: 8 }); s.box(SURF.rubber, BLACK, 0.05, y, 0, 0.06, 0.02, 0.03); } s.box(SURF.metal, DARK, 0, 1.94, 0, 0.62, 0.04, 0.05, { r: 0.008 });
    for (const e of [-0.19, 0.19]) { s.box(SURF.satin, 0xc9921c, e, 2.06, 0, 0.32, 0.24, 0.1, { rx: -0.2, r: 0.02 }); worn(s, x + e, 0.1, 0.5); for (let i = 0; i < 6; i++) s.box(SURF.metal, DARK, e - 0.12 + i * 0.048, 2.075, -0.07, 0.012, 0.2, 0.05, { rx: -0.2 }); for (const y of [-0.05, 0.05]) s.rod(SURF.metal, STEEL, e, 2.055 + y, 0.095, 0.005, 0.3, { axis: 'x', seg: 4 }); s.box(SURF.metal, DARK, e, 1.95, 0.02, 0.04, 0.06, 0.06); if (lit) s.box(SURF.glow, hdr('#ffc070', 6), e, 2.055, 0.066, 0.25, 0.17, 0.012, { rx: -0.2 }); }
    const q = seeded(Math.round(x * 9 + z)); let p: [number, number, number] = [0.02, 1.9, -0.05]; for (const to of [[0.06, 0.9, -0.04], [0.16, 0.02, -0.2], [0.5 + q() * 0.4, 0.015, -0.5], [0.3, 0.015, -1.0 - q()]] as [number, number, number][]) { s.limb(SURF.rubber, 0x9a3a12, p, to, [[0, 0.009, 0.009], [1, 0.009, 0.009]], { seg: 5 }); p = to; }
  });
}

/** Pressed bales of rubbish: fills w by h by d. */
export function bales(s: Sculpt, x: number, z: number, w: number, h: number, d: number, seed: number) {
  const r = seeded(seed), paper = [0x6b6456, 0x4f5a52, 0x5b4a44, 0x747066, 0x3f4a57, 0x7a5a3a];
  at(s, { x, z }, () => {
    const nx = Math.max(1, Math.round(w / 1.05)), ny = Math.max(1, Math.round(h / 0.6)), nz = Math.max(1, Math.round(d / 1.05)), bw = w / nx, bh = h / ny, bd = d / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
      const cx = (i + 0.5) * bw - w / 2, cy = (j + 0.5) * bh, cz = (k + 0.5) * bd - d / 2, base = paper[Math.floor(r() * paper.length)];
      s.box(SURF.cloth, base, cx, cy, cz, bw - 0.05, bh - 0.03, bd - 0.05, { r: 0.05 });
      for (let q = 0; q < 14; q++) { const side = Math.floor(r() * 4), u = (r() - 0.5) * 0.8, v = (r() - 0.5) * 0.7, c = paper[Math.floor(r() * paper.length)], f = side < 2 ? (side ? 1 : -1) : side === 2 ? 1 : -1; if (side < 2) s.box(SURF.satin, c, cx + u * bw, cy + v * bh, cz + f * (bd / 2 - 0.028), 0.1 + r() * 0.2, 0.05 + r() * 0.1, 0.03, { rz: r() * 3 }); else s.box(SURF.satin, c, cx + f * (bw / 2 - 0.028), cy + v * bh, cz + u * bd, 0.03, 0.05 + r() * 0.1, 0.1 + r() * 0.2, { rx: r() * 3 }); }
      for (const e of [-0.25, 0.25]) { for (const f of [-1, 1]) s.box(SURF.metal, 0x9aa0ab, cx + e * bw, cy, cz + f * (bd / 2 - 0.018), 0.014, bh - 0.05, 0.01); s.box(SURF.metal, 0x9aa0ab, cx + e * bw, cy + bh / 2 - 0.012, cz, 0.014, 0.01, bd - 0.06); }
    }
  });
}
