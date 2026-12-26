import * as THREE from 'three';
import { hdr } from './materials';
import { seeded } from './random';
import { SURF, place, type Sculpt } from './sculpt';

/** Things that stand on roofs and building sites. As in `props.ts`, each fills the solid box named beside it. */
const at = (s: Sculpt, o: Parameters<typeof place>[0], make: () => void) => { const old = s.base; s.base = place(o); make(); s.base = old; s.bake({ ground: true }); };
const STEEL = 0x6d7480, DARK = 0x3a3f4a, BLACK = 0x101216;

/** Steel water tank on a poured foot. Foot 3 by 3 by 0.9; drum 2.6 across, up to 4.2. */
export function waterTank(s: Sculpt, x: number, z: number, color: THREE.ColorRepresentation, seed = 1) {
  at(s, { x, z, ry: Math.round(seed % 4) * (Math.PI / 2) }, () => {
    s.box(SURF.concrete, 0x767b87, 0, 0.45, 0, 2.94, 0.9, 2.94, { r: 0.05 }); s.box(SURF.concrete, 0x8d929e, 0, 0.87, 0, 3, 0.1, 3, { r: 0.03 });
    s.rod(SURF.satin, color, 0, 2.4, 0, 1.28, 2.9, { seg: 32 }); for (const y of [1.0, 1.75, 2.5, 3.25, 3.86]) s.rod(SURF.metal, DARK, 0, y, 0, 1.31, 0.07, { seg: 32 });
    s.rod(SURF.metal, STEEL, 0, 4.0, 0, 1.3, 0.34, { top: 0.35, seg: 32 }); s.rod(SURF.metal, DARK, 0, 4.2, 0, 0.3, 0.12, { seg: 16 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; for (const y of [1.0, 3.86]) s.ball(SURF.metal, 0x9aa0ab, Math.cos(a) * 1.315, y, Math.sin(a) * 1.315, 0.022, 0.022, 0.022, 6); }
    for (const e of [-0.22, 0.22]) s.rod(SURF.metal, STEEL, e, 2.5, 1.4, 0.022, 3.1, { seg: 8 }); for (let i = 0; i < 9; i++) s.rod(SURF.metal, STEEL, 0, 1.1 + i * 0.33, 1.4, 0.016, 0.44, { axis: 'x', seg: 6 });
    s.limb(SURF.metal, DARK, [1.2, 1.4, 0.4], [1.42, 0.92, 0.4], [[0, 0.07, 0.07], [1, 0.07, 0.07]], { seg: 10 }); s.add(new THREE.TorusGeometry(0.14, 0.022, 6, 16), SURF.paint, 0xb3282c, { x: 1.36, y: 1.32, z: 0.4, ry: Math.PI / 2 });
    s.box(SURF.satin, 0xe6e8ec, -0.0, 2.35, -1.29, 0.7, 0.42, 0.03, { r: 0.01 }); s.box(SURF.satin, 0x17191d, 0, 2.42, -1.31, 0.5, 0.06, 0.02); s.box(SURF.satin, 0x17191d, -0.08, 2.28, -1.31, 0.34, 0.05, 0.02);
    s.box(SURF.glow, hdr('#ff2a2a', 3), 0, 4.32, 0, 0.12, 0.12, 0.12);
  });
}

/** Air plant: 3 by 1.5, 1.15 high. */
export function airVent(s: Sculpt, x: number, z: number, turned = false, seed = 1) {
  const r = seeded(seed + 71);
  at(s, { x, z, ry: turned ? Math.PI / 2 : 0 }, () => {
    s.box(SURF.metal, DARK, 0, 0.09, 0, 2.86, 0.18, 1.36, { r: 0.02 }); s.box(SURF.satin, 0x8c929c, 0, 0.6, 0, 2.94, 0.9, 1.44, { r: 0.04 }); s.box(SURF.satin, 0x7b818c, 0, 1.06, 0, 3, 0.08, 1.5, { r: 0.02 });
    for (const e of [-0.74, 0.74]) { s.rod(SURF.metal, DARK, e, 1.115, 0, 0.56, 0.05, { seg: 28 }); s.rod(SURF.rubber, BLACK, e, 1.135, 0, 0.5, 0.02, { seg: 28 }); for (let i = 0; i < 5; i++) s.box(SURF.metal, 0x59606c, e, 1.142, 0, 0.96, 0.012, 0.09, { ry: (i * Math.PI) / 5 + r() }); s.rod(SURF.metal, STEEL, e, 1.145, 0, 0.1, 0.03, { seg: 14 }); }
    for (const f of [-1, 1]) {
      for (let i = 0; i < 8; i++) s.box(SURF.satin, 0x5e646f, -0.62, 0.28 + i * 0.085, f * 0.725, 1.4, 0.05, 0.05, { rx: f * 0.6, r: 0.006 });
      s.box(SURF.satin, 0x9da3ad, 0.82, 0.58, f * 0.725, 1.05, 0.72, 0.03, { r: 0.015 }); s.box(SURF.metal, DARK, 1.2, 0.6, f * 0.75, 0.04, 0.2, 0.03, { r: 0.006 }); s.box(SURF.satin, 0xd99a1c, 0.6, 0.78, f * 0.745, 0.22, 0.14, 0.01);
      s.box(SURF.glow, hdr(r() < 0.5 ? '#4dff9d' : '#ffb020', 2.4), 1.22, 0.82, f * 0.745, 0.05, 0.05, 0.012);
    }
    for (const e of [-1, 1]) for (let i = 0; i < 6; i++) s.box(SURF.satin, 0x5e646f, e * 1.475, 0.3 + i * 0.1, 0, 0.04, 0.05, 1.1, { rz: e * -0.6, r: 0.006 });
  });
}

/** Stair house with a door on its +z side: 3.4 by 3, 2.9 high. */
export function stairHouse(s: Sculpt, x: number, z: number, ry: number, glow = '#ffb46a') {
  at(s, { x, z, ry }, () => {
    s.box(SURF.concrete, 0x6a6f7b, 0, 1.35, 0, 3.3, 2.7, 2.9, { r: 0.03 }); s.box(SURF.concrete, 0x878c98, 0, 2.78, 0, 3.4, 0.2, 3, { r: 0.03 });
    s.box(SURF.satin, 0x2f3a46, 0, 1.05, 1.46, 1.05, 2.1, 0.06, { r: 0.02 }); for (const e of [-0.57, 0.57]) s.box(SURF.metal, STEEL, e, 1.08, 1.47, 0.09, 2.18, 0.1, { r: 0.015 }); s.box(SURF.metal, STEEL, 0, 2.16, 1.47, 1.23, 0.09, 0.1, { r: 0.015 });
    s.box(SURF.metal, 0x9aa0ab, 0.36, 1.02, 1.52, 0.05, 0.26, 0.05, { r: 0.01 }); s.box(SURF.satin, 0xd99a1c, 0, 0.18, 1.495, 0.9, 0.2, 0.01);
    s.box(SURF.metal, DARK, 0, 2.42, 1.56, 0.5, 0.08, 0.22, { r: 0.02 }); s.box(SURF.glow, hdr(glow, 4.5), 0, 2.37, 1.57, 0.4, 0.03, 0.12);
    for (const e of [-1, 1]) { for (let i = 0; i < 6; i++) s.box(SURF.satin, 0x4b515c, e * 1.655, 1.5 + i * 0.12, -0.4, 0.04, 0.07, 1.0, { rz: e * -0.6, r: 0.006 }); s.rod(SURF.metal, DARK, e * 1.2, 1.4, -1.48, 0.05, 2.6, { seg: 8 }); }
    s.limb(SURF.metal, 0x565b66, [-1.2, 2.88, -0.8], [-1.2, 5.6, -0.8], [[0, 0.03, 0.03], [1, 0.012, 0.012]], { seg: 6 }); for (const y of [4.2, 4.7, 5.1]) s.box(SURF.metal, 0x565b66, -1.2, y, -0.8, 0.9 - (y - 4.2) * 0.5, 0.025, 0.025, { ry: 0.6 });
  });
}

/** Building panels strapped on battens: 3 by 1.5, 1.15 high. */
export function panelStack(s: Sculpt, x: number, z: number, turned = false, seed = 1) {
  const r = seeded(seed + 11);
  at(s, { x, z, ry: turned ? Math.PI / 2 : 0 }, () => {
    for (const e of [-1.1, 0, 1.1]) s.box(SURF.wood, 0x5a4330, e, 0.06, 0, 0.14, 0.12, 1.4, { r: 0.01 });
    const n = 9; for (let i = 0; i < n; i++) s.box(i % 3 === 2 ? SURF.satin : SURF.concrete, i % 3 === 2 ? 0x7f8792 : 0x8a8680, (r() - 0.5) * 0.05, 0.12 + (i + 0.5) * (1.02 / n), (r() - 0.5) * 0.04, 2.94, 1.02 / n - 0.012, 1.44, { r: 0.012 });
    for (const e of [-0.85, 0.85]) { for (const f of [-1, 1]) s.box(SURF.rubber, 0xd98a1c, e, 0.63, f * 0.745, 0.05, 1.04, 0.012); s.box(SURF.rubber, 0xd98a1c, e, 1.146, 0, 0.05, 0.01, 1.5); s.box(SURF.metal, 0x9aa0ab, e, 1.0, 0.755, 0.1, 0.07, 0.02, { r: 0.006 }); }
  });
}

/** Work lamp on three legs. Thin enough to walk past. */
export function workLamp(s: Sculpt, x: number, z: number, ry: number) {
  at(s, { x, z, ry }, () => {
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.5; s.limb(SURF.metal, 0xc9921c, [0, 0.9, 0], [Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], [[0, 0.018, 0.018], [1, 0.014, 0.014]], { seg: 6 }); }
    s.rod(SURF.metal, 0xc9921c, 0, 1.4, 0, 0.022, 1.1, { seg: 8 }); s.box(SURF.metal, DARK, 0, 1.95, 0, 0.62, 0.04, 0.05);
    for (const e of [-0.19, 0.19]) { s.box(SURF.satin, 0xc9921c, e, 2.06, 0, 0.32, 0.24, 0.12, { rx: -0.2, r: 0.02 }); s.box(SURF.glow, hdr('#ffc070', 6), e, 2.055, 0.066, 0.25, 0.17, 0.012, { rx: -0.2 }); }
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
