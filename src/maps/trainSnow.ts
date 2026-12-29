import * as THREE from 'three';
import { DETAIL } from '../world/detail';
import { bar, bolts, cap, lettering, snowLine } from '../world/forge';
import { hdr } from '../world/materials';
import { seeded, smooth } from '../world/random';
import { tiled } from '../world/relief';
import { SURF, Sculpt, grid, outward, profile, type V3 } from '../world/sculpt';
import { canvas, texture } from '../world/textures';

/** What the train carries outside: powder on the open deck, the lamps at its two ends, and the nose of the engine. */

const PLANKS = 100;
/** Powder lying on the planks: thick by the rails, combed out along the train by its own wind, caught in every gap. Seen through where it is thin. */
export function deckPowder(len: number): THREE.Mesh {
  const W = Math.round(512 * DETAIL.paper), H = W * 2, r = seeded(61), slow = tiled(3, 5, r), comb = tiled(22, 4, r), curl = tiled(7, 9, r), grain = tiled(90, 180, r), [c, g] = canvas(W, H), [d, q] = canvas(W, H);
  const paint = g.createImageData(W, H), high = q.createImageData(W, H);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    const u = x / W, v = y / H, side = Math.abs(u - 0.5) * 2, gap = Math.abs((((v * PLANKS) / 2 + 0.5) % 1) - 0.5) * 2; // 1 between two planks
    const lie = slow(u, v) * 0.5 + comb(u + curl(u, v) * 0.035, v) * 0.34 + curl(u, v) * 0.2 + grain(u, v) * 0.07, t = lie + smooth(0.45, 1, side) * 0.62 - 0.3 + smooth(0.86, 1, gap) * 0.3;
    const a = smooth(-0.02, 0.34, t), tone = 0.86 + 0.14 * smooth(0, 0.6, t) + grain(u, v) * 0.05;
    paint.data[i] = 205 * tone; paint.data[i + 1] = 218 * tone; paint.data[i + 2] = 238 * tone; paint.data[i + 3] = a * 246;
    high.data[i] = high.data[i + 1] = high.data[i + 2] = Math.max(0, Math.min(255, 60 + t * 260)); high.data[i + 3] = 255;
  }
  g.putImageData(paint, 0, 0); q.putImageData(high, 0, 0);
  const map = texture(c), bump = texture(d, false), geo = new THREE.PlaneGeometry(5.14, len).rotateX(-Math.PI / 2), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 2);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.6, transparent: true, depthWrite: false, roughness: 0.88, metalness: 0, envMapIntensity: 0.6 }));
  m.position.y = 0.0125; m.receiveShadow = true; m.userData.noShadow = true; m.renderOrder = 1; m.raycast = () => {}; // A shot lands on the planks below
  return m;
}

/** The engine in front of the cab, floor at y 0, cab wall at z 0, running out to -z. Everything stays below the driver's view. */
export function engineNose(): THREE.BufferGeometry {
  const s = new Sculpt(), GREEN = 0x2c5a4c, DARK = 0x1b332c, L = 3.0, top = (t: number) => 0.76 - 0.3 * t ** 1.8, half = (t: number) => 2.22 - 0.5 * t ** 2.4;
  // Hood: one skin from the cab to the brow, sides falling in towards the front
  const rows: V3[][] = []; for (let i = 0; i <= 14; i++) { const t = i / 14, w = half(t), h = top(t), row: V3[] = []; for (let j = 0; j <= 24; j++) { const a = Math.PI * (j / 24), e = 0.3, x = -Math.cos(a), y = Math.sin(a); row.push([Math.sign(x) * Math.abs(x) ** e * w, -0.62 + (h + 0.62) * y ** 0.34, -t * L]); } rows.push(row); }
  s.add(outward(grid(rows), [0, -0.3, -L / 2]), SURF.paint, GREEN, {}, 45);
  const front = rows[14], brow: V3[][] = [front, front.map(([x, y, z]): V3 => [x * 0.97, -0.62 + (y + 0.62) * 0.95, z - 0.1]), front.map(([x, y, z]): V3 => [x * 0.9, -0.62 + (y + 0.62) * 0.86, z - 0.15]), front.map(([, , z]): V3 => [0, -0.62, z - 0.15])];
  s.add(outward(grid(brow), [0, -0.2, -L + 1]), SURF.paint, GREEN, {}, 45);
  // A pale line round the brow, a seam down the middle, two rows of louvres and hatches with handles
  const F = -L - 0.15; for (let i = 0; i < 24; i++) { const a = front[i], b = front[i + 1]; if (a[1] > -0.35 || b[1] > -0.35) bar(s, SURF.satin, 0xc9b27a, [a[0] * 0.985, a[1] - 0.012, a[2] - 0.05], [b[0] * 0.985, b[1] - 0.012, b[2] - 0.05], 0.014); }
  for (let i = 0; i < 10; i++) { const a = i / 10, b = (i + 1) / 10; bar(s, SURF.steel, 0x2a3834, [0, top(a) + 0.002, -a * L], [0, top(b) + 0.002, -b * L], 0.011); }
  for (const e of [-1, 1]) {
    s.plain = true; for (let i = 0; i < 9; i++) { const t = 0.12 + i * 0.045; s.box(SURF.satin, DARK, e * 0.95, top(t) + 0.004, -t * L, 0.86, 0.018, 0.075, { rx: 0.35 }); } s.plain = false;
    const t = 0.72; s.box(SURF.paint, 0x33665a, e * 0.9, top(t) - 0.004, -t * L, 0.9, 0.03, 0.7, { r: 0.012, rx: -0.21 }); for (const q of [-0.3, 0.3]) s.rod(SURF.steel, 0x8d959f, e * 0.9 + q, top(t) + 0.03, -t * L - 0.2, 0.012, 0.12, { axis: 'x', seg: 8 });
    // Hand rail along the edge
    const rail = (u: number): V3 => [e * (half(u) - 0.16), top(u) + 0.13, -u * L]; for (let i = 0; i < 6; i++) { const a = 0.06 + i * 0.145; bar(s, SURF.steel, 0xa07c1c, rail(a), rail(a + 0.145), 0.016, 0.016, 10); } for (const u of [0.06, 0.35, 0.64, 0.93]) { const p = rail(u); bar(s, SURF.steel, 0x59616c, [p[0], p[1] - 0.17, p[2]], p, 0.012, 0.012, 8); }
    // Lamps: a big one and a small one in a deep ring
    for (const [x, y, r, k] of [[1.36, 0.06, 0.17, 6], [0.98, 0.0, 0.085, 2.2]] as const) { s.rod(SURF.steel, 0x5a626c, e * x, y, F - 0.02, r + 0.045, 0.14, { axis: 'z', seg: 28 }); s.add(new THREE.TorusGeometry(r + 0.03, 0.02, 10, 32), SURF.chrome, 0xaab2bc, { x: e * x, y, z: F - 0.09 }); s.rod(SURF.glow, hdr('#fff1d6', k), e * x, y, F - 0.086, r, 0.02, { axis: 'z', seg: 26 }); }
    // Buffers, and steps on the corner
    s.rod(SURF.steel, 0x343c46, e * 1.05, -0.62, F - 0.16, 0.1, 0.34, { axis: 'z', seg: 18 }); s.rod(SURF.steel, 0x59616c, e * 1.05, -0.62, F - 0.36, 0.23, 0.05, { axis: 'z', seg: 28 });
    for (const y of [-0.5, -0.86]) s.box(SURF.steel, 0x3a414b, e * 1.98, y, -0.5, 0.36, 0.035, 0.42, { r: 0.008 });
  }
  // Plough: two curved blades that meet in front, snow still on them
  for (const e of [-1, 1]) { const blade: V3[][] = []; for (let i = 0; i <= 10; i++) { const u = i / 10, x = e * u * 2.05, z = F - 0.75 + u * 0.72; blade.push(Array.from({ length: 7 }, (_, j): V3 => { const v = j / 6; return [x, -1.32 + v * 0.62, z - 0.2 * Math.sin((1 - v) * 1.5) + 0.12 * v]; })); } s.add(outward(grid(blade), [0, -1, -1]), SURF.armour, 0x6a3226, {}, 40); snowLine(s, [e * 0.1, -0.7, F - 0.6], [e * 2.0, -0.7, F + 0.09], 0.07, 0.06, 5 + e); }
  s.box(SURF.steel, 0x2a3038, 0, -0.6, F + 0.05, 3.9, 0.22, 0.2, { r: 0.03 }); bolts(s, [-1.7, -0.6, 0.6, 1.7].map((x): V3 => [x, -0.6, F - 0.06]), 'z', 0.022, 0x8d959f);
  s.add(profile([[-0.34, -0.09], [0.34, -0.09], [0.34, 0.09], [-0.34, 0.09]], 0.02, { front: true, bevel: 0.004, round: 0.02 }), SURF.satin, 0xb8bec6, { y: 0.02, z: F - 0.02 }); lettering(s, 'N-07', 0.11, 0x101318, { y: 0.02, z: F - 0.034, ry: Math.PI });
  // Snow at the foot of the windscreen and along the brow, where the wind lets it lie
  s.base = new THREE.Matrix4().makeRotationX(-0.04); for (const [x, w, k] of [[-1.15, 1.7, 3], [1.0, 1.9, 8]]) cap(s, x, top(0) - 0.012, -0.27, w, 0.5, 0.09, k, 10, 0.3); s.base = null;
  snowLine(s, [-1.3, top(1) - 0.05, -L - 0.02], [-0.2, top(1) - 0.02, -L - 0.03], 0.09, 0.05, 21); snowLine(s, [0.35, top(1) - 0.02, -L - 0.03], [1.25, top(1) - 0.05, -L - 0.02], 0.07, 0.04, 22);
  s.bake(); return s.merge()!;
}
