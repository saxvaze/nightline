import * as THREE from 'three';
import type { Batcher } from './Batcher';
import { SURF, type Sculpt, profile } from './sculpt';
import { SignAtlas } from './signs';
import { JP, LATIN } from './textures';
import { hdr } from './materials';

type G = CanvasRenderingContext2D;
const words = (g: G, t: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', font = LATIN, weight = 700) => { g.font = `${weight} ${size}px ${font}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(t, x, y); };
const TAU = Math.PI * 2;
const GRANITE = [0x5b606c, 0x525763, 0x646976, 0x575b66], DARK = 0x23272f, CASE = 0xb9c0c9, STEEL = 0x7d8590;

/** What the terminal shows: who the city says lives here, and what somebody wrote over it. */
const record = (g: G) => {
  g.fillStyle = '#041017'; g.fillRect(0, 0, 640, 360); g.fillStyle = '#0c3a4c'; g.fillRect(0, 0, 640, 62);
  words(g, '9区 住民記録', 22, 33, 32, '#c9f5ff', 'left', JP, 800); words(g, 'DISTRICT 9 RECORDS', 618, 33, 24, '#7fd9ee', 'right');
  const row = (y: number, a: string, b: string, c: string) => { words(g, a, 22, y, 27, '#5fb4c9'); words(g, b, 618, y, 34, c, 'right'); g.fillStyle = '#0e3341'; g.fillRect(22, y + 25, 596, 2); };
  row(100, 'RESIDENTS', '11,204', '#e6fbff'); row(158, 'STATUS', 'RELOCATED', '#ffc04a'); row(216, 'EDITED', '23:59', '#ffc04a');
  g.fillStyle = '#0f5a72'; g.beginPath(); g.roundRect(22, 262, 596, 74, 8); g.fill(); words(g, 'PLUG IN TO COPY', 320, 300, 34, '#e6fbff', 'center');
};
/** A narrow readout on the column: the same city, in numbers nobody reads. */
const readout = (n: number) => (g: G) => {
  g.fillStyle = '#040d13'; g.fillRect(0, 0, 96, 420); words(g, ['電力', '水道', '住民', '交通'][n], 48, 30, 30, '#a8ecff', 'center', JP, 800); g.fillStyle = '#1b6e88'; g.fillRect(12, 54, 72, 3);
  for (let i = 0; i < 17; i++) { const k = 0.25 + 0.75 * Math.abs(Math.sin(i * 1.7 + n * 2.3)); g.fillStyle = i === 5 + n * 3 ? '#ffc04a' : '#2fb4d6'; g.globalAlpha = 0.45 + k * 0.5; g.fillRect(12, 72 + i * 20, 72 * k, 11); } g.globalAlpha = 1;
};

/**
 * The data column in the middle of the plaza and the terminal in front of it, which is where the player plugs in.
 * Solid boxes are in `city.ts`: a step 6 m wide and 0.66 high, the column up to 3 m, the terminal at `desk`.
 */
export function plazaKiosk(s: Sculpt, b: Batcher, z: number, desk: number) {
  const signs = new SignAtlas(1088, 440); // The city's own sheet is full
  const ring = (pts: [number, number][], surf: (typeof SURF)[keyof typeof SURF], color: THREE.ColorRepresentation, y: number, parts = 1, gap = 0, seg = 48) => {
    for (let i = 0; i < parts; i++) s.add(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), Math.ceil(seg / parts), (i / parts) * TAU + gap / 2, TAU / parts - gap), surf, Array.isArray(color) ? color[0] : parts > 1 ? GRANITE[(i * 3) % 4] : color, { y, z });
  };
  // Two courses of granite, cut in blocks, with a line of light between them and steel let into the top edge
  ring([[4.1, 0.02], [4.1, 0.34], [0.5, 0.34]], SURF.satin, DARK, 0);
  ring([[4.2, 0], [4.24, 0.03], [4.24, 0.3], [4.18, 0.36], [3.6, 0.36]], SURF.concrete, 0, 0, 20, 0.006, 60);
  ring([[3.86, 0.36], [3.86, 0.44]], SURF.glow, hdr('#25d8ff', 0.75), 0, 1, 0, 64);
  ring([[3.7, 0.43], [3.96, 0.43], [4.0, 0.46], [4.0, 0.6], [3.94, 0.66], [3.3, 0.66]], SURF.concrete, 0, 0, 16, 0.006, 64);
  ring([[3.32, 0.655], [3.3, 0.672], [3.2, 0.672], [3.18, 0.655]], SURF.steel, STEEL, 0, 1, 0, 64);
  ring([[3.2, 0.64], [1.5, 0.64]], SURF.concrete, 0, 0, 12, 0.005, 48);
  ring([[1.52, 0.64], [1.5, 0.7], [1.42, 0.72], [0.6, 0.72]], SURF.satin, DARK, 0, 1, 0, 40);
  for (let i = 0; i < 16; i++) { // Lamps let into the stone, shining up the column
    const a = (i + 0.5) / 16 * TAU, x = Math.sin(a) * 2.35, k = z + Math.cos(a) * 2.35;
    s.rod(SURF.steel, STEEL, x, 0.645, k, 0.085, 0.02, { seg: 14 }); s.rod(SURF.lens, i % 4 ? 0x1f8fae : 0x8fe9ff, x, 0.652, k, 0.06, 0.02, { seg: 12 });
  }
  // The column: a dark core with a slot of light down every side, and eight fins that carry the head
  s.rod(SURF.satin, DARK, 0, 1.75, z, 0.52, 2.1, { top: 0.4, seg: 16 });
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * TAU, at = (r: number, y: number) => ({ x: Math.sin(a) * r, y, z: z + Math.cos(a) * r, ry: a });
    s.add(profile([[0, 0], [0.42, 0], [0.42, 0.12], [0.3, 0.3], [0.2, 1.7], [0.26, 2.12], [0.26, 2.24], [0, 2.24]], 0.07, { bevel: 0.012, round: 0.03 }), SURF.alu, 0x59616d, at(0.36, 0.7));
    s.box(SURF.steel, STEEL, 0, 0, 0, 0.13, 0.05, 0.16, { ...at(0.72, 0.745), r: 0.01 }); for (const e of [-1, 1]) s.rod(SURF.steel, STEEL, Math.sin(a) * 0.72 + Math.cos(a) * e * 0.045, 0.775, z + Math.cos(a) * 0.72 - Math.sin(a) * e * 0.045, 0.013, 0.02, { seg: 6 });
    const f = i / 8 * TAU; if (i % 2) s.box(SURF.glow, hdr('#35dcff', 1.25), Math.sin(f) * 0.47, 1.75, z + Math.cos(f) * 0.47, 0.035, 1.75, 0.03, { ry: f, rx: 0.056 });
    else { s.box(SURF.satin, 0x14171d, Math.sin(f) * 0.5, 1.74, z + Math.cos(f) * 0.5, 0.36, 1.5, 0.06, { ry: f, rx: 0.056, r: 0.02 }); b.panel(signs.material, Math.sin(f) * 0.54, 1.74, z + Math.cos(f) * 0.54, 0.31, 1.36, { ry: f, rx: 0.056, region: signs.draw(96, 420, '#7fe9ff', readout(i / 2)).region, color: new THREE.Color(0.8, 0.8, 0.8) }); }
  }
  const collar = (y: number, r: number, h: number, c: number) => ring([[r - 0.03, y - h / 2], [r, y - h / 2 + 0.02], [r, y + h / 2 - 0.02], [r - 0.03, y + h / 2], [0.1, y + h / 2]], SURF.steel, c, 0, 1, 0, 32);
  collar(1.0, 0.58, 0.05, STEEL); collar(2.62, 0.5, 0.06, STEEL); collar(2.98, 0.68, 0.12, 0x4c545f); ring([[0.6, 2.9], [0.56, 2.92]], SURF.glow, hdr('#7fe9ff', 2.2), 0, 1, 0, 32);
  // The mast: aerials, and high up the ring of light that shows the way from the avenue
  s.rod(SURF.alu, STEEL, 0, 3.5, z, 0.16, 1.0, { top: 0.1, seg: 12 }); s.rod(SURF.alu, STEEL, 0, 5.8, z, 0.075, 3.8, { top: 0.05, seg: 10 });
  for (const [y, a] of [[4.15, 0.5], [4.75, 2.7], [5.3, 4.5]] as const) {
    const x = Math.sin(a), k = Math.cos(a); s.rod(SURF.alu, 0x59616d, 0, y, z, 0.1, 0.12, { seg: 10 }); s.limb(SURF.metal, STEEL, [0, y, z], [x * 0.3, y + 0.04, z + k * 0.3], [[0, 0.02, 0.02], [1, 0.02, 0.02]], { seg: 6 });
    s.add(new THREE.LatheGeometry([[0, 0.035], [0.12, 0.045], [0.21, 0.085], [0.225, 0.1], [0.215, 0.105], [0.12, 0.06], [0, 0.05]].map(([r, h]) => new THREE.Vector2(r, h)), 18), SURF.satin, 0xc3c9d0, new THREE.Matrix4().compose(new THREE.Vector3(x * 0.3, y + 0.04, z + k * 0.3), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, 0.12, k).normalize()), new THREE.Vector3(1, 1, 1)));
  }
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.4; s.limb(SURF.metal, STEEL, [Math.sin(a) * 0.05, 7.35, z + Math.cos(a) * 0.05], [Math.sin(a) * 0.62, 7.72, z + Math.cos(a) * 0.62], [[0, 0.018, 0.018], [1, 0.018, 0.018]], { seg: 6 }); }
  s.add(new THREE.TorusGeometry(0.66, 0.045, 8, 40), SURF.alu, 0x59616d, { y: 7.76, z, rx: Math.PI / 2 }); s.add(new THREE.TorusGeometry(0.66, 0.026, 8, 40), SURF.glow, hdr('#7fe9ff', 3), { y: 7.71, z, rx: Math.PI / 2 });
  s.ball(SURF.glow, hdr('#ff4a4a', 1.6), 0, 7.76, z, 0.045, 0.06, 0.045, 10);

  // The terminal: knees under it, keys on a shelf, a screen under a small roof
  const d = desk, side = (o: Parameters<typeof profile>[0], w: number, c: number, x = 0) => s.add(profile(o, w, { bevel: 0.008, round: 0.02 }), SURF.paint, c, { x, z: d });
  s.box(SURF.steel, 0x4c545f, 0, 0.035, d, 0.92, 0.07, 0.48, { r: 0.012 }); for (const e of [-1, 1]) for (const k of [-1, 1]) s.rod(SURF.steel, STEEL, e * 0.41, 0.075, d + k * 0.19, 0.016, 0.022, { seg: 6 });
  side([[-0.2, 0.07], [0.13, 0.07], [0.15, 0.12], [0.07, 0.8], [0.2, 0.9], [0.215, 0.95], [0.2, 0.975], [0.05, 1.01], [-0.12, 1.36], [-0.2, 1.36]], 0.74, 0x2c323c);
  for (const e of [-1, 1]) side([[-0.215, 0.07], [0.16, 0.07], [0.18, 0.12], [0.1, 0.79], [0.225, 0.89], [0.235, 0.97], [0.21, 1.0], [0.11, 1.03], [0.02, 1.43], [-0.05, 1.47], [-0.215, 1.45]], 0.055, CASE, e * 0.4);
  s.box(SURF.paint, CASE, 0, 1.455, d - 0.07, 0.86, 0.03, 0.3, { rx: 0.1, r: 0.012 }); s.box(SURF.glow, hdr('#bdf3ff', 1.1), 0, 1.432, d + 0.02, 0.62, 0.012, 0.03, { rx: 0.1 });
  s.box(SURF.satin, 0x11141a, 0, 1.19, d - 0.022, 0.7, 0.4, 0.03, { rx: -0.452, r: 0.012 });
  b.panel(signs.material, 0, 1.197, d - 0.004, 0.64, 0.36, { rx: -0.452, region: signs.draw(640, 360, '#7fe9ff', record).region, color: new THREE.Color(0.72, 0.72, 0.72) });
  const keys = { rx: -0.23 }; // The shelf slopes towards whoever stands there
  s.box(SURF.satin, 0x171a20, -0.07, 0.992, d + 0.125, 0.5, 0.012, 0.135, { ...{ rx: 0.23 }, r: 0.004 });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 13; c++) { const lit = r === 3 && c > 3 && c < 9; if (lit && c > 4) continue; s.box(SURF.polymer, r === 0 && c === 12 ? 0x2f9fc0 : 0x59616d, -0.07 + (lit ? 0 : (c - 6) * 0.036), 1.004 - (r - 1.5) * 0.0073, d + 0.125 + (r - 1.5) * 0.031, lit ? 0.17 : 0.029, 0.01, 0.024, { rx: -keys.rx }); }
  // Where the cable goes in: a round socket with a lit rim, and a smaller spare one
  s.rod(SURF.steel, STEEL, 0.28, 0.995, d + 0.12, 0.042, 0.03, { seg: 18 }); s.add(new THREE.TorusGeometry(0.03, 0.006, 6, 20), SURF.glow, hdr('#5dffb0', 2), { x: 0.28, y: 1.012, z: d + 0.12, rx: Math.PI / 2 }); s.rod(SURF.rubber, 0x050608, 0.28, 1.008, d + 0.12, 0.02, 0.012, { seg: 12 });
  for (let i = 0; i < 6; i++) s.box(SURF.satin, 0x0d0f13, 0, 0.3 + i * 0.045, d + 0.135 - i * 0.0055, 0.46, 0.016, 0.02, { rx: -0.117 }); // Vents
  s.box(SURF.paint, CASE, 0, 0.67, d + 0.093, 0.3, 0.09, 0.016, { rx: -0.117, r: 0.004 }); s.box(SURF.glow, hdr('#35dcff', 1), 0, 0.67, d + 0.103, 0.2, 0.014, 0.01, { rx: -0.117 });
  for (const x of [-0.16, 0.16]) s.limb(SURF.rubber, 0x15171c, [x, 0.16, d - 0.2], [x * 1.4, 0.12, z + 4.2], [[0, 0.035, 0.035], [0.5, 0.034, 0.034, 0, -0.03], [1, 0.035, 0.035]], { seg: 8 }); // Two fat cables back to the stone
}
