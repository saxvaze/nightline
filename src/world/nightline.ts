import type { Batcher } from './Batcher';
import * as THREE from 'three';
import { snowRoof } from './alpine';
import { hdr, type Materials } from './materials';
import { seeded } from './random';
import { SURF, type Sculpt } from './sculpt';
import { canvas, texture } from './textures';

const SNOW = SURF.snow;
/** The Nightline as it is seen from a platform: carriages with people-sized windows, warm inside. They look towards -z, their side at `Z`. */
export function carriages(b: Batcher, s: Sculpt, mats: Materials, Z: number, at: readonly number[], lamp: (x: number, y: number, z: number) => void) {
  const [c, g] = canvas(2048, 256), q = seeded(6);
  for (let i = 0; i < 8; i++) { // One carriage side: eight windows
    const x = i * 256, f = g.createLinearGradient(0, 0, 0, 256); f.addColorStop(0, '#ffcf8c'); f.addColorStop(0.45, '#c97f3e'); f.addColorStop(1, '#3a2015'); g.fillStyle = f; g.fillRect(x, 0, 256, 256);
    g.fillStyle = '#5a3420'; g.fillRect(x, 0, 256, 20); g.fillStyle = '#fff0cc'; g.fillRect(x + 40, 26, 176, 9); // Ceiling lamp
    g.fillStyle = '#7d5232'; g.fillRect(x, 74, 256, 7); g.fillStyle = '#4c3a33'; for (let k = 0; k < 3; k++) if (q() < 0.6) g.fillRect(x + 20 + k * 78, 50 + q() * 6, 50 + q() * 20, 24); // Rack with bags
    for (const k of [18, 146]) { g.fillStyle = i % 2 ? '#5f1f28' : '#2c4560'; g.beginPath(); g.roundRect(x + k, 138, 92, 130, 16); g.fill(); g.fillStyle = '#d8cfbb'; g.fillRect(x + k + 14, 138, 64, 30); }
    for (const [k, d] of [[0, 1], [256, -1]]) for (let m = 0; m < 5; m++) { g.fillStyle = m % 2 ? '#1e3a3a' : '#2b5150'; g.fillRect(x + k + d * m * 7 - (d < 0 ? 7 : 0), 0, 8, 256); } // Curtains
    if (i !== 3) { g.fillStyle = 'rgba(210,228,255,.55)'; for (let k = 0; k < 70; k++) { g.globalAlpha = 0.5 * q(); g.beginPath(); g.arc(x + q() * 256, 256 - q() ** 3 * 90, 2 + q() * 9, 0, 7); g.fill(); } g.globalAlpha = 1; } // Frost
  }
  const inside = new THREE.MeshBasicMaterial({ map: texture(c, true, false), vertexColors: true });
  for (const cx of at) {
    b.box(mats.paint, cx, -0.35, Z + 1.5, 22, 1.3, 3, { color: 0x2c4a44 }); b.box(mats.paint, cx, 2.0, Z + 1.5, 22, 0.75, 3, { color: 0x2c4a44 }); b.box(mats.matte, cx, 0.95, Z + 1.6, 21.9, 1.05, 2.8, { color: 0x15201e });
    b.box(mats.metal, cx, 2.75, Z + 1.5, 21.6, 0.3, 2.6, { color: 0x525a68 }); snowRoof(s, cx, 3.0, Z + 1.5, 21.7, 2.7, 0.26, cx, 0, 0.09); b.box(mats.metal, cx, -1.05, Z + 1.6, 20, 0.6, 2, { color: 0x14161b });
    for (const [y, h, col] of [[0.78, 0.07, 0xd8c79a], [2.12, 0.04, 0xd8c79a], [-0.3, 0.05, 0x8a7a54]] as const) b.box(mats.matte, cx, y, Z - 0.012, 22, h, 0.03, { color: col });
    for (let i = 0; i < 8; i++) {
      const x = cx + 9.63 - i * 2.75; b.panel(inside, x, 1.48, Z - 0.02, 2.05, 0.96, { ry: Math.PI, region: [i / 8 + 0.002, 0.02, (i + 1) / 8 - 0.002, 0.98], color: hdr('#ffffff', 1.25) });
      for (const e of [-1, 1]) s.box(SURF.chrome, 0xb8a27c, x + e * 1.05, 1.48, Z - 0.03, 0.06, 1.08, 0.06, { r: 0.015 }); for (const y of [0.97, 1.99]) s.box(SURF.chrome, 0xb8a27c, x, y, Z - 0.03, 2.16, 0.06, 0.06, { r: 0.015 }); s.box(SURF.satin, 0x1b2422, x, 1.8, Z - 0.035, 2.05, 0.025, 0.03);
      s.box(SNOW, 0xc9d9f0, x, 1.01, Z - 0.06, 1.9, 0.05, 0.08, { r: 0.02 }); for (let k = 0; k < 4; k++) s.rod(SURF.metal, 0x59675f, x - 1.2 + k * 0.8, 0.1, Z - 0.004, 0.018, 0.02, { axis: 'z', seg: 7 });
    }
    for (const e of [-1, 1]) { s.box(SURF.paint, 0x3a5d55, cx + e * 10.55, 1.12, Z - 0.03, 0.8, 2.1, 0.06, { r: 0.03 }); s.box(SURF.glass, 0x0f1d24, cx + e * 10.55, 1.6, Z - 0.065, 0.46, 0.7, 0.02, { r: 0.01 }); s.box(SURF.chrome, 0xb8a27c, cx + e * 10.2, 1.05, Z - 0.07, 0.03, 0.3, 0.04, { r: 0.01 }); for (let k = 0; k < 9; k++) s.box(SURF.rubber, 0x15171b, cx + e * 11.3, 0.3 + k * 0.3, Z + 1.3, 0.12, 0.12, 2.3, { r: 0.03 }); }
    for (const e of [-7.6, 7.6]) for (const k of [-1, 1]) { s.rod(SURF.metal, 0x3a3f48, cx + e + k * 0.95, -0.85, Z + 0.35, 0.43, 0.12, { axis: 'z', seg: 22 }); s.box(SURF.satin, 0x1b1e24, cx + e, -0.72, Z + 0.24, 2.9, 0.22, 0.12); }
    for (const e of [-7, 0, 7]) lamp(cx + e, 1.6, Z - 1.1);
  }
}

/** The engine: a round nose with a plough, one big lamp and two small ones. It starts at `x`, the end of the last carriage, `Z` is its middle and `dir` the way it looks along x. */
export function engineNose(s: Sculpt, x: number, Z: number, dir: 1 | -1) {
  const at = (d: number) => x + dir * d, tilt = -dir * 0.52;
  s.limb(SURF.paint, 0x2c4a44, [at(0), 1.05, Z], [at(4), 0.55, Z], [[0, 1.5, 1.82], [0.3, 1.5, 1.8], [0.55, 1.46, 1.55], [0.75, 1.36, 1.18], [0.92, 1.2, 0.98], [1, 1.02, 0.82]], { seg: 40, square: 4.2 });
  s.limb(SURF.paint, 0xd8c79a, [at(0.05), 0.75, Z], [at(4.02), 0.62, Z], [[0, 1.52, 0.07], [0.55, 1.48, 0.07], [0.75, 1.385, 0.07], [0.92, 1.22, 0.07], [1, 1.05, 0.07]], { seg: 40, square: 5 });
  for (const e of [-1, 1]) {
    s.box(SURF.glass, 0x101e26, at(1.9), 2.2, Z + e * 0.62, 1.0, 0.1, 1.06, { r: 0.04, rz: tilt }); s.box(SURF.chrome, 0xb8a27c, at(1.9), 2.17, Z + e * 0.62, 1.1, 0.08, 1.16, { r: 0.03, rz: tilt });
    s.rod(SURF.chrome, 0xb8a27c, at(4.02), 0.3, Z + e * 0.72, 0.17, 0.16, { axis: 'x', seg: 18 }); s.rod(SURF.glow, hdr('#ffe9c0', 3), at(4.1), 0.3, Z + e * 0.72, 0.12, 0.04, { axis: 'x', seg: 18 });
    s.limb(SURF.metal, 0x23272d, [at(4.7), -0.6, Z], [at(3.2), -0.52, Z + e * 1.55], [[0, 0.09, 0.4], [1, 0.06, 0.34]], { seg: 10 });
  }
  s.rod(SURF.chrome, 0xb8a27c, at(4), 1.05, Z, 0.3, 0.3, { axis: 'x', seg: 24 }); s.rod(SURF.glow, hdr('#fff3d8', 5), at(4.16), 1.05, Z, 0.23, 0.04, { axis: 'x', seg: 24 });
}
