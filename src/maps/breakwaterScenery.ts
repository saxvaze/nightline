import * as THREE from 'three';
import { bar, bolts, hang, inside, iron, lettering, old, rope, shade, spun, stand, turnTo, warning } from '../world/forge';
import { DETAIL } from '../world/detail';
import { hdr } from '../world/materials';
import { seeded } from '../world/random';
import { SURF, Sculpt, grid, outward, profile, type V3 } from '../world/sculpt';
import type { SeaState, WetMap } from '../world/Sea';
import { canvas, texture } from '../world/textures';
import { BOAT, DECKS, GANTRY, GATE, HALL, PATROL, POST, RAIL, WATER, WHEEL, wetAt, type Slab } from './breakwaterShape';
import { OILED_OAK, OLD_WOOD, PAINTED, PLANED } from '../world/timber';

/** The air over the sea: nearly black, with green in it. */
export const FOG = 0x0b1417, THICK = 0.0088;
const Q = Math.PI / 2, CONC = 0x7b817d, GREY = 0x5b6a6c, SEA = 0x3d5552, WHITE = 0xc4ccd0, BLUE = 0x24509a, DARK = 0x1b1f22, YELLOW = 0xc4900c, BROWN = 0x5c4636;
const P = old(0.3), WORN = old(0.52);
export const SODIUM = '#ffa040', MERCURY = '#cfeadb';

// ---- Sky and far away ---------------------------------------------------------------------------------
/** Low storm cloud that races over, torn in places. The windows of the town warm it in the east. */
export function stormSky(state: SeaState): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const m = new THREE.Mesh(new THREE.SphereGeometry(620, 28, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...state },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP; uniform float uTime, uFlash; uniform vec3 uFog; uniform vec4 uLamp; uniform sampler2D uNoise;
      float cloud(vec2 p) { return texture2D(uNoise, p).r * 0.55 + texture2D(uNoise, p * 2.7 + 0.31).r * 0.29 + texture2D(uNoise, p * 6.9 + 0.13).g * 0.16; }
      void main() {
        vec3 d = normalize(vP); float up = max(d.y, 0.0); vec2 p = d.xz / (up + 0.2) * 0.10 - uTime * vec2(0.0042, 0.0011); float bend = cloud(p * 0.6 + 0.4), n = cloud(p + bend * 0.12), under = cloud(p * 1.9 - uTime * vec2(0.004, 0.0) + n * 0.1);
        float body = smoothstep(0.34, 0.68, n), torn = smoothstep(0.52, 0.70, under);
        vec3 col = mix(vec3(0.040, 0.056, 0.066), vec3(0.009, 0.013, 0.017), body) * (0.65 + 0.7 * up); col *= 1.0 - 0.45 * torn;
        vec2 h = normalize(d.xz + 1e-5); float east = pow(max(h.x, 0.0), 3.0); col += vec3(0.150, 0.074, 0.026) * east * smoothstep(0.42, 0.0, up) * (0.35 + 0.9 * body);
        col += vec3(0.020, 0.030, 0.034) * smoothstep(0.10, 0.02, up) * (1.0 - east); // A pale line where cloud and sea meet
        col += vec3(0.20, 0.26, 0.34) * uFlash * (0.25 + body) * smoothstep(-0.7, 0.4, -h.x + 0.4 * h.y) * smoothstep(0.75, 0.05, up);
        gl_FragColor = vec4(mix(col, uFog, smoothstep(0.045, -0.01, d.y) * (1.0 - east * 0.6)), 1.0);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = -3; m.userData.noShadow = true; return m;
}

/** District 9 across the bay: low roofs, a few towers, and a warm window for everybody who is still awake. `x` is how far off. */
export function town(x: number): THREE.Mesh {
  const W = DETAIL.lite ? 2048 : 4096, H = 256, [c, g] = canvas(W, H), r = seeded(909), base = H * 0.78; g.clearRect(0, 0, W, H);
  const glow = g.createLinearGradient(0, H * 0.2, 0, base); glow.addColorStop(0, 'rgba(120,66,26,0)'); glow.addColorStop(1, 'rgba(150,82,34,.55)'); g.fillStyle = glow; g.fillRect(0, 0, W, base);
  for (let layer = 0; layer < 3; layer++) for (let px = -20; px < W; ) {
    const w = 14 + r() * 38, far = 2 - layer, mid = Math.exp(-(((px / W - 0.5) * 3.1) ** 2)), tall = r() < 0.09 ? 1.75 : 1, h = (16 + r() * 44 + mid * 34) * tall * (1 - far * 0.1) + far * 16, top = base - h, k = 7 + layer * 4;
    g.fillStyle = `rgb(${k + far * 14},${k + 2 + far * 8},${k + 4 + far * 3})`; g.fillRect(px, top, w, h + 2); if (r() < 0.4) g.fillRect(px + w * 0.3, top - 5, w * 0.3, 6); if (tall > 1 || r() < 0.12) g.fillRect(px + w * 0.5, top - 13, 1.4, 14);
    for (let y = top + 5; y < base - 3; y += 5.2) for (let q = px + 3; q < px + w - 3; q += 4.4) if (r() < 0.36) { const a = 0.45 + r() * 0.55; g.fillStyle = r() < 0.86 ? `rgba(255,${168 + r() * 40},${84 + r() * 40},${a})` : `rgba(200,226,236,${a * 0.8})`; g.fillRect(q, y, 2.1, 2.6); }
    px += w * (0.7 + r() * 0.4);
  }
  // The quay with its lamps, and all of it again in the water, drawn out
  g.fillStyle = '#080a0b'; g.fillRect(0, base, W, 3); for (let px = 6; px < W; px += 21 + r() * 9) { g.fillStyle = '#ffd79a'; g.fillRect(px, base - 5, 2, 2); }
  g.save(); g.globalCompositeOperation = 'source-over'; for (let px = 0; px < W; px += 3) { const a = r(); if (a < 0.5) continue; const l = 8 + r() * (H - base - 10), f = g.createLinearGradient(0, base + 3, 0, base + 3 + l); f.addColorStop(0, `rgba(255,170,90,${0.3 * a})`); f.addColorStop(1, 'rgba(255,150,70,0)'); g.fillStyle = f; g.fillRect(px, base + 3, 2.4, l); } g.restore();
  g.globalCompositeOperation = 'destination-out'; for (const e of [0, 1]) { const f = g.createLinearGradient(e * W, 0, e ? W * 0.84 : W * 0.16, 0); f.addColorStop(0, '#000'); f.addColorStop(0.25, 'rgba(0,0,0,.92)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(e ? W * 0.84 : 0, 0, W * 0.16, H); }
  const map = texture(c, true, false); map.anisotropy = 4; const long = 900, high = long * H / W * 2.1;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(long, high), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false, color: new THREE.Color(1.25, 1.2, 1.15) })); m.rotation.y = -Q; m.position.set(x, WATER + high * (0.78 - 0.5) + 1.5, -150); m.renderOrder = -2; m.userData.noShadow = true; m.frustumCulled = false; return m;
}

/** The lighthouse behind the last gate, on its rock. */
export const LIGHT = { x: -17, z: -352, y: 27.5 };
export function lighthouse(s: Sculpt) {
  const { x, z, y } = LIGHT, B = WATER - 1, r = seeded(31);
  for (let i = 0; i < 17; i++) { const a = r() * 6.28, q = 2 + r() * 8, k = 2.2 + r() * 3; s.add(new THREE.DodecahedronGeometry(k, 0), SURF.rock, shade(0x2c3331, 0.7 + r() * 0.5), { x: x + Math.sin(a) * q, y: B + 0.6 + r() * 2.2, z: z + Math.cos(a) * q, rx: r() * 3, ry: r() * 3 }); }
  s.add(spun([[4.7, 0], [4.6, 2], [3.9, 3.4], [3.5, 5], [2.8, 14], [2.35, 24], [2.3, 29.5]], 36), SURF.poured, 0xb6bab4, { x, y: B, z }); for (const [a, b] of [[7, 12], [18.5, 23.5]]) s.add(spun([[3.36 - (a - 5) * 0.077, a], [3.36 - (b - 5) * 0.077, b]].map(([p, q]): [number, number] => [p + 0.03, q]), 36), SURF.paint, 0x7c2a22, { x, y: B, z });
  s.add(spun([[2.3, 29], [3.3, 29.7], [3.4, 30], [2.2, 30.1]], 36), SURF.poured, 0x9da19b, { x, y: B, z }); for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; bar(s, SURF.metal, DARK, [x + Math.cos(a) * 3.25, B + 30, z + Math.sin(a) * 3.25], [x + Math.cos(a) * 3.25, B + 31.1, z + Math.sin(a) * 3.25], 0.035, 0.035, 5); } s.add(new THREE.TorusGeometry(3.25, 0.045, 5, 40).rotateX(Q), SURF.metal, DARK, { x, y: B + 31.1, z });
  s.rod(SURF.poured, 0x9da19b, x, B + 30.5, z, 1.7, 1, { seg: 26 }); s.rod(SURF.glow, hdr('#dff2ff', 2.6), x, y, z, 0.75, 2, { seg: 20 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; bar(s, SURF.metal, DARK, [x + Math.cos(a) * 1.6, B + 31, z + Math.sin(a) * 1.6], [x + Math.cos(a) * 1.6, B + 34.6, z + Math.sin(a) * 1.6], 0.06, 0.06, 5); }
  s.add(spun([[1.95, 34.5], [1.8, 34.9], [1.1, 35.9], [0.25, 36.4], [0.2, 37.1], [0.001, 37.2]], 28), SURF.wreck, 0x2f4a48, { x, y: B, z });
  for (const [h, a] of [[10, 0.7], [16, 0.5], [22, 0.9]]) s.box(SURF.glow, hdr('#ffc27a', 1.1), x + Math.sin(a) * (3.4 - (h - 5) * 0.075), B + h, z + Math.cos(a) * (3.4 - (h - 5) * 0.075), 0.5, 0.9, 0.12, { ry: a });
}
/** Its two beams, one bright and one behind it. They turn once in eleven seconds. */
export class Sweep {
  readonly group = new THREE.Group();
  constructor(private state: SeaState) {
    const g = new THREE.CylinderGeometry(9.5, 0.7, 170, 28, 1, true).translate(0, 85, 0).rotateX(Q), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { uNoise: state.uNoise, uTime: state.uTime },
      vertexShader: 'varying float vH, vF; varying vec3 vP; void main() { vH = uv.y; vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D uNoise; uniform float uTime; varying float vH, vF; varying vec3 vP; void main() { float wet = 0.6 + 0.8 * texture2D(uNoise, vec2(vP.z * 0.012 - uTime * 0.03, vP.y * 0.03)).r; gl_FragColor = vec4(vec3(0.62, 0.80, 0.90) * 0.26 * wet * pow(vF, 1.7) * pow(1.0 - vH, 1.5), 1.0); }' });
    for (const e of [0, Math.PI]) { const q = new THREE.Mesh(g, m); q.rotation.y = e; q.rotation.x = 0.035; q.rotation.order = 'YXZ'; q.userData.noShadow = true; q.frustumCulled = false; this.group.add(q); } this.group.position.set(LIGHT.x, LIGHT.y, LIGHT.z);
  }
  /** Returns how squarely the beam points at a place, 0 to 1. */
  update(time: number, eye: { x: number; z: number }): number {
    const a = (time % 11) / 11 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a); this.group.rotation.y = a; this.state.uLamp.value.set(LIGHT.x, LIGHT.z, dx, dz);
    const x = eye.x - LIGHT.x, z = eye.z - LIGHT.z, l = Math.hypot(x, z) || 1; return Math.max(0, Math.abs((x * dx + z * dz) / l)) ** 160;
  }
}

/** Where the wave runs, for `Wash`: red is wet deck, green a dry place behind something. */
export function wetMap(solid: readonly Slab[], shut: [boolean, boolean], into?: WetMap): WetMap {
  const x0 = -21, z0 = -308, w = 42, d = 326, nx = 168, nz = 652, data = (into?.texture.image.data as Uint8Array | undefined) ?? new Uint8Array(nx * nz * 4), high = solid.filter((q) => q[1] < 1 && q[1] + q[4] > 0.95 && q[5] > 0.5);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + ((i + 0.5) / nx) * w, z = z0 + ((j + 0.5) / nz) * d, k = (j * nx + i) * 4; const kept = (shut[0] && z < DECKS.walk.z1 && z > DECKS.walk.z0) || (shut[1] && z < DECKS.last.z1); data[k] = wetAt(x, z) && !kept ? 255 : 0; data[k + 1] = 0; data[k + 3] = 255; }
  // The sheet closes again behind a wall, the narrower the wall the sooner
  for (const [x, , z, sw, , sd] of high) { if (Math.abs(x) > 21 || sd > 40) continue; const lee = Math.min(3.4, sd * 0.9); for (let j = Math.floor(((z - sd / 2 - z0) / d) * nz); j <= ((z + sd / 2 - z0) / d) * nz; j++) for (let i = Math.floor(((x - sw / 2 - x0) / w) * nx); i <= ((x + sw / 2 + lee - x0) / w) * nx; i++) { if (i < 0 || j < 0 || i >= nx || j >= nz) continue; const px = x0 + ((i + 0.5) / nx) * w - x - sw / 2, pz = Math.abs(z0 + ((j + 0.5) / nz) * d - z) / (sd / 2); if (px < lee * (1 - pz * pz * 0.85)) data[(j * nx + i) * 4 + 1] = 255; } }
  if (into) { into.texture.needsUpdate = true; return into; }
  const t = new THREE.DataTexture(data, nx, nz); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return { texture: t, x0, z0, w, d };
}
/** The edge towards the sea by z, in GLSL, for the spray. `uShut` says which gates are down. */
export const EDGE = `return z > -92.0 ? -9.0 : z > -128.0 ? -13.0 : z > -186.0 ? -9.6 : z > -262.0 ? -20.0 : -10.4;`;

// ---- The barrier itself --------------------------------------------------------------------------------
/** One stretch of parapet along z. Against the sea a heavy wall with a lip that throws the water back, against the bay a slim one with a rail. */
export function parapet(s: Sculpt, [x, , z, w, , d]: Slab, seed: number) {
  const west = w > 0.5, across = w > d, len = across ? w : d, thick = across ? d : w, r = seeded(seed), n = Math.max(1, Math.round(len / 4.2)), l = len / n, H = RAIL.h;
  // In a side view: [towards the sea is negative z], turned so that this is west
  const cut: [number, number][] = west ? [[thick / 2, 0], [thick / 2, H - 0.06], [thick / 2 - 0.06, H], [-thick / 2 - 0.16, H], [-thick / 2 - 0.2, H - 0.08], [-thick / 2 - 0.06, H - 0.4], [-thick / 2, H - 0.62], [-thick / 2, -0.5], [thick / 2, -0.02]] : [[thick / 2, 0], [thick / 2, 0.8], [thick / 2 - 0.05, 0.86], [-thick / 2 + 0.05, 0.86], [-thick / 2, 0.8], [-thick / 2, 0]];
  for (let i = 0; i < n; i++) { const q = -len / 2 + (i + 0.5) * l, at = across ? { x: x + q, z } : { x, z: z + q, ry: Q }; s.add(profile(cut, l - 0.025, { bevel: 0.018, round: 0.03 }), SURF.poured, shade(CONC, 0.82 + r() * 0.24), at, 34); }
  if (!west) inside(s, { x, z, ry: across ? 0 : Q }, () => { s.rod(P, SEA, 0, H - 0.05, 0, 0.05, len, { axis: 'x', seg: 12 }); for (let i = 0; i <= n; i++) s.rod(P, SEA, Math.max(-len / 2 + 0.08, Math.min(len / 2 - 0.08, -len / 2 + i * l)), 0.93, 0, 0.032, 0.22, { seg: 8 }); });
}
/** The sides of the decks down to the water: piers with fenders, streaks of rust, ladders, a line of weed. */
export function flanks(s: Sculpt) {
  s.plain = DETAIL.lite;
  for (const [name, d] of Object.entries(DECKS)) for (const e of [-1, 1]) {
    const x = e < 0 ? d.x0 : d.x1, r = seeded(Math.round(d.z0 + e * 9));
    for (let z = d.z0 + 2.4, i = 0; z < d.z1 - 1.5; z += 5.2, i++) {
      if (name === 'halt' && e > 0) continue; s.box(SURF.poured, shade(CONC, 0.6 + r() * 0.2), x + e * 0.16, -2.7, z, 0.5, 5.4, 1.1, { r: 0.06 });
      if (i % 3 === 1) { s.rod(SURF.rubber, 0x101213, x + e * 0.5, -3.2, z, 0.24, 2.8, { seg: 14 }); for (const y of [-2.1, -4.2]) s.rod(SURF.metal, 0x4a3f36, x + e * 0.5, y, z, 0.255, 0.07, { seg: 14 }); }
    }
    s.box(SURF.poured, shade(CONC, 0.7), x + e * 0.1, -0.28, (d.z0 + d.z1) / 2, 0.36, 0.4, d.z1 - d.z0, { r: 0.05 });
  }
  s.plain = false;
}

/** The leaf of a gate: `len` long, a skin that bulges towards the sea and a lattice of girders behind it. Its foot is at y 0. */
export function gateLeaf(len: number, name: string): Sculpt {
  const s = new Sculpt(), H = GATE.h, n = Math.round(len / 4.4), l = len / n, r = seeded(len), arc = (y: number) => -0.55 - 0.34 * Math.sin((y / H) * Math.PI); s.bare = true;
  for (let i = 0; i < n; i++) { // Plates, each a little different in colour
    const z0 = -len / 2 + i * l + 0.012, z1 = z0 + l - 0.024, c = shade(i % 5 === 2 ? 0x46605c : SEA, 0.84 + r() * 0.3); for (let k = 0; k < 4; k++) { const y0 = (k * H) / 4 + 0.01, y1 = ((k + 1) * H) / 4 - 0.01, rows = [0, 0.33, 0.67, 1].map((t): V3[] => { const y = y0 + (y1 - y0) * t; return [[arc(y), y, z0], [arc(y), y, z1]]; }); const g = grid([...rows, ...rows.map((q) => q.map(([a, b, c2]): V3 => [a + 0.06, b, c2])).reverse()], { ring: false }); s.add(outward(g, [0, (y0 + y1) / 2, (z0 + z1) / 2]), k === 0 ? WORN : P, shade(c, k === 0 ? 0.8 : 1), {}, 24); }
  }
  for (const y of [0.18, 2.3, 4.6, 6.9, H - 0.18]) s.box(P, shade(SEA, 0.72), 0.02, y, 0, 1.3, y < 1 || y > 9 ? 0.32 : 0.2, len, { r: 0.03 });
  for (let i = 0; i <= n; i++) { const z = Math.max(-len / 2 + 0.12, Math.min(len / 2 - 0.12, -len / 2 + i * l)); s.box(P, shade(SEA, 0.8), 0.1, H / 2, z, 1.16, H - 0.1, 0.13, { r: 0.02 }); s.box(P, shade(SEA, 0.95), 0.7, H / 2, z, 0.08, H, 0.36, { r: 0.015 }); }
  for (let i = 0; i < n; i++) { const z = -len / 2 + (i + 0.5) * l; for (const [a, b] of [[0.3, 2.2], [2.4, 4.5], [4.7, 6.8], [7, 9]]) iron(s, P, shade(SEA, 0.88), [0.62, i % 2 ? a : b, z - l / 2 + 0.2], [0.62, i % 2 ? b : a, z + l / 2 - 0.2], 0.12, 'L', [1, 0, 0]); }
  for (let z = -len / 2 + 1; z < len / 2; z += 1.1) s.box(SURF.wreck, Math.round(z / 1.1) % 2 ? 0x191a1b : YELLOW, 0.755, H - 0.2, z, 0.02, 0.26, 1.08, { r: 0.003 });
  inside(s, { x: 0.79, y: 5.75, z: 0, ry: Q }, () => { lettering(s, name, 1.55, 0xb9beb8, {}, { weight: 800 }); }); s.bake(); return s;
}
/** The two towers a leaf hangs between, the bridge across their heads, and the house of the winch. */
export function gateFrame(s: Sculpt, z0: number, z1: number) {
  const X = GATE.x, H = 18.6;
  for (const z of [z0, z1]) { const out = z === z0 ? -1 : 1, cz = z + out * 1.5; // The slot the leaf runs in is on the inside
    s.box(SURF.poured, shade(CONC, 0.9), X, (H + WATER - 1) / 2, cz + out * 0.35, 3, H - WATER + 1, 2.2, { r: 0.12 }); for (const e of [-1, 1]) s.box(SURF.poured, shade(CONC, 0.78), X + e * 1.18, (H + WATER - 1) / 2, cz - out * 0.95, 0.64, H - WATER + 1, 1.0, { r: 0.08 }); s.box(SURF.metal, 0x5a5048, X, (H + WATER) / 2, cz - out * 0.7, 0.9, H - WATER, 0.1);
    s.box(P, SEA, X, H + 1.5, cz + out * 0.2, 3.7, 3, 3.6, { r: 0.12 }); s.box(P, shade(SEA, 0.6), X, H + 3.1, cz + out * 0.2, 4.1, 0.22, 4, { r: 0.05 }); for (const e of [-1, 1]) { s.box(SURF.glow, hdr(SODIUM, 0.9), X + e * 1.87, H + 1.8, cz + out * 0.2, 0.05, 0.6, 1.5); for (let i = 0; i < 6; i++) s.box(SURF.satin, DARK, X + e * 1.87, H + 0.4 + i * 0.13, cz + out * 0.2, 0.06, 0.05, 2.2); }
    for (let y = 1.4; y < H - 1; y += 0.34) bar(s, SURF.metal, 0x59605f, [X + 1.62, y, cz + out * 0.1], [X + 1.62, y, cz + out * 0.6], 0.015, 0.015, 4); for (const e of [0.1, 0.6]) bar(s, SURF.metal, 0x59605f, [X + 1.62, 1.2, cz + out * e], [X + 1.62, H, cz + out * e], 0.02, 0.02, 5); }
  const y0 = H + 0.35, y1 = H + 2.35, n = Math.round((z1 - z0) / 3.4), at = (i: number) => z0 + ((z1 - z0) * i) / n;
  for (const e of [-0.9, 0.9]) { for (const y of [y0, y1]) s.box(P, SEA, X + e, y, (z0 + z1) / 2, 0.22, 0.26, z1 - z0, { r: 0.02 }); for (let i = 0; i < n; i++) { iron(s, P, shade(SEA, 0.9), [X + e, i % 2 ? y0 : y1, at(i)], [X + e, i % 2 ? y1 : y0, at(i + 1)], 0.13, 'L', [e, 0, 0]); iron(s, P, shade(SEA, 0.8), [X + e, y0, at(i)], [X + e, y1, at(i)], 0.1, 'L', [e, 0, 0]); } }
  for (let i = 0; i <= n; i++) s.box(P, shade(SEA, 0.7), X, y0, at(i), 1.8, 0.12, 0.12); s.box(P, shade(SEA, 0.55), X, y0 + 0.12, (z0 + z1) / 2, 1.1, 0.04, z1 - z0);
}

/** The machine hall from outside and inside. Its doors are drawn elsewhere, because they move. */
export function hallShell(s: Sculpt) {
  const g = HALL, len = g.z1 - g.z0, mid = (g.z0 + g.z1) / 2, H = g.h;
  for (const e of [-1, 1]) {
    for (let z = g.z0 + 2.6; z < g.z1 - 1; z += 5.13) { // Buttresses outside, columns inside, a tall window between two of each
      s.add(profile([[0, -5.5], [1.0, -5.5], [0.8, 3], [0.42, H + 0.2], [0, H + 0.2]], 0.9, { bevel: 0.03, round: 0.05 }), SURF.poured, shade(CONC, 0.86), { x: e * g.x1, z, ry: e * Q }); s.box(SURF.poured, shade(CONC, 0.92), e * (g.x1 - g.wall - 0.18), H / 2, z, 0.4, H, 0.62, { r: 0.04 });
      const w = z + 2.56; if (w > g.z1 - 1) continue; for (const [px, k, d] of [[e * (g.x1 + 0.02), 1.0, 0.05], [e * (g.x1 - g.wall - 0.02), 0.22, 0.05]] as const) { s.box(P, DARK, px, 6.9, w, 0.12, 2.5, 1.7, { r: 0.02 }); for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) s.box(SURF.glow, hdr((i * 3 + j + Math.round(w)) % 7 === 0 ? '#7a4a1c' : SODIUM, k * (0.75 + ((i + j * 2) % 3) * 0.12)), px + e * (k > 0.5 ? d : -d), 6.12 + j * 0.78, w - 0.41 + i * 0.82, 0.04, 0.7, 0.74); }
    }
    s.box(SURF.poured, shade(CONC, 0.75), e * (g.x1 + 0.15), H + 0.62, mid, 0.7, 0.85, len + 0.6, { r: 0.08 }); s.box(SURF.poured, 0x515654, e * (g.x1 - g.wall - 0.02), 0.8, mid, 0.06, 1.6, len - 1.8); s.box(SURF.paint, 0x8a5a1e, e * (g.x1 - g.wall - 0.06), 1.62, mid, 0.03, 0.07, len - 1.8);
    for (const z of [g.z0, g.z1]) { const o = z === g.z0 ? -1 : 1, ry = o > 0 ? 0 : Math.PI; s.box(SURF.poured, shade(CONC, 0.75), 0, H + 0.62, z + o * 0.15, g.x1 * 2 + 1, 0.85, 0.7, { r: 0.08 }); if (e < 0) continue;
      s.box(SURF.poured, shade(CONC, 0.7), 0, g.door.h + 0.42, z + o * 0.2, g.door.w + 1.5, 0.75, 0.7, { r: 0.06 }); s.add(profile([[0, 0], [1.9, 0.05], [1.9, 0.18], [0, 0.36]], g.door.w + 2.2, { bevel: 0.02 }), SURF.poured, shade(CONC, 0.8), { x: 0, y: g.door.h + 0.9, z, ry }); for (const p of [-1, 1]) { s.box(P, SEA, p * (g.door.w / 2 + 0.2), g.door.h / 2, z + o * 0.12, 0.4, g.door.h, 0.4, { r: 0.03 }); for (let i = 0; i < 5; i++) s.box(SURF.wreck, i % 2 ? 0x17181b : YELLOW, p * (g.door.w / 2 + 0.2), 0.5 + i * 0.5, z + o * 0.325, 0.3, 0.48, 0.012, { r: 0.003 }); }
      lettering(s, '第一潮門', 1.25, 0xc7ccc6, { x: 0, y: 7.35, z: z + o * 0.03, ry }, { jp: true, weight: 800 }); lettering(s, 'DISTRICT 9  STORM BARRIER', 0.52, 0xaab0aa, { x: 0, y: 6.15, z: z + o * 0.03, ry }, { weight: 700 }); s.box(SURF.paint, shade(WHITE, 0.9), 8.2, 6.7, z + o * 0.05, 3.4, 1.5, 0.08, { r: 0.02 }); lettering(s, 'ORISON', 0.62, BLUE, { x: 8.2, y: 6.85, z: z + o * 0.095, ry }, { weight: 800 }); lettering(s, '管理中', 0.32, 0x39424c, { x: 8.2, y: 6.28, z: z + o * 0.095, ry }, { jp: true });
    }
  }
  for (let z = g.z0 + 2.6; z < g.z1 - 1; z += 5.13) iron(s, P, 0x47524e, [-g.x1 + 0.9, H - 0.42, z], [g.x1 - 0.9, H - 0.42, z], 0.6, 'I', [0, 1, 0]); for (const x of [-6.9, 0, 6.9]) iron(s, P, 0x3f4a46, [x, H - 0.12, g.z0 + 0.9], [x, H - 0.12, g.z1 - 0.9], 0.24, 'I', [0, 1, 0]);
  for (const z of g.columns) for (const x of [-3.9, 3.9]) { s.box(SURF.poured, shade(CONC, 0.95), x, H / 2, z, 0.78, H, 0.78, { r: 0.07 }); s.box(P, YELLOW, x, 0.7, z, 0.82, 1.3, 0.82, { r: 0.05 }); for (let i = 0; i < 3; i++) s.box(P, 0x17181b, x, 0.3 + i * 0.44, z, 0.83, 0.18, 0.83, { r: 0.05 }); }
  // Shafts that carry the power out to the winches, along the wall at head height and out through it
  for (const e of [-1, 1]) { s.rod(SURF.steel, 0x8b8f90, e * 10.7, 3.3, mid, 0.13, len - 2, { axis: 'z', seg: 18 }); for (let z = g.z0 + 3; z < g.z1 - 2; z += 5.13) { s.box(P, 0x55605b, e * 10.95, 3.3, z, 0.9, 0.5, 0.36, { r: 0.04 }); s.rod(P, 0x7d9686, e * 10.7, 3.3, z, 0.24, 0.5, { axis: 'z', seg: 18 }); } s.box(P, 0x7d9686, e * 9.4, 3.3, -110, 3, 0.5, 0.6, { r: 0.06 }); s.rod(P, 0x5d6b64, e * 10.7, 3.3, -110, 0.62, 0.34, { axis: 'z', seg: 28 }); }
}
/** Lamps that hang in the hall: a bell of enamel on a pipe. */
export function bell(s: Sculpt, x: number, y: number, z: number, color: string, k = 3) {
  s.rod(SURF.metal, DARK, x, y + 1.0, z, 0.02, 1.7, { seg: 6 }); s.add(spun([[0.06, 0.32], [0.1, 0.28], [0.14, 0.16], [0.42, 0], [0.43, -0.03], [0.4, -0.02], [0.12, 0.13]], 26), SURF.paint, 0x3f5549, { x, y, z }, 40); s.ball(SURF.glow, hdr(color, k), x, y + 0.02, z, 0.13, 0.12, 0.13, 14);
}
/** Lamp post on the sea wall: a steel pole, a bent arm, a flat head in a wire cage, and a siren under it on every other one. */
export function mastLamp(s: Sculpt, x: number, z: number, dir: number, color: string, horn: boolean) {
  const h = 5.6; s.rod(SURF.poured, shade(CONC, 0.8), x, 0.16, z, 0.3, 0.32, { seg: 16 }); s.rod(P, SEA, x, h / 2, z, 0.1, h, { top: 0.07, seg: 14 }); rope(s, P, SEA, [[x, h - 0.1, z], [x + dir * 0.12, h + 0.45, z], [x + dir * 0.6, h + 0.78, z], [x + dir * 1.35, h + 0.8, z]], 0.05, 0.12, 10);
  s.box(P, shade(SEA, 0.7), x + dir * 1.55, h + 0.78, z, 0.72, 0.16, 0.34, { r: 0.05 }); s.box(SURF.glow, hdr(color, 4), x + dir * 1.55, h + 0.69, z, 0.56, 0.05, 0.22, { r: 0.02 }); for (let i = 0; i < 5; i++) s.box(SURF.metal, DARK, x + dir * (1.3 + i * 0.125), h + 0.63, z, 0.012, 0.012, 0.32); s.box(P, 0x59645f, x, 1.5, z + 0.12, 0.22, 0.42, 0.16, { r: 0.02 });
  if (horn) for (const e of [-1, 1]) { s.add(spun([[0.035, 0], [0.05, 0.1], [0.1, 0.26], [0.24, 0.42], [0.25, 0.44], [0.22, 0.42], [0.05, 0.12]], 20), P, YELLOW, turnTo(x, h - 0.9, z + e * 0.1, e > 0 ? 'z' : '-z'), 40); s.box(SURF.satin, DARK, x, h - 0.9, z, 0.16, 0.2, 0.22, { r: 0.02 }); }
}

/** The post of the guards. Outside grey-green steel on a concrete foot, inside a bench, a stove-warm lamp and the rack. */
export function guardPost(s: Sculpt) {
  const p = POST, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2, W = p.x1 - p.x0, D = p.z1 - p.z0, t = p.wall, H = p.h, face = (at: { x: number; z: number; ry: number }, len: number, holes: [number, number, number, number][]) => inside(s, at, () => {
    // +z is outside. Sheets with raised seams, cut round the openings, and a lining on the inside
    const n = Math.round(len / 0.9), l = len / n; for (let i = 0; i < n; i++) { const a = -len / 2 + i * l, b = a + l; const hole = holes.find((q) => q[0] < b - 0.05 && q[1] > a + 0.05); for (const [y0, y1] of hole ? [[0, hole[2]], [hole[3], H]] : [[0, H]]) if (y1 - y0 > 0.04) { s.box(P, shade(GREY, 0.86 + ((i * 7) % 5) * 0.05), (a + b) / 2, (y0 + y1) / 2, t / 2 - 0.04, l - 0.02, y1 - y0, 0.07, { r: 0.012 }); s.box(SURF.paint, 0x6f7f78, (a + b) / 2, (y0 + y1) / 2, -t / 2 + 0.03, l, y1 - y0, 0.05); } if (!hole || a < hole[0]) s.box(P, shade(GREY, 0.7), a, H / 2, t / 2, 0.06, H, 0.05, { r: 0.01 }); }
    s.box(SURF.poured, shade(CONC, 0.7), 0, 0.14, t / 2, len + 0.12, 0.28, 0.14, { r: 0.03 });
  });
  const wz = p.door.z - cz, half = p.door.w / 2; face({ x: cx, z: p.z1 - t / 2, ry: 0 }, W, [[-1.8, 1.8, 1.15, 2.05]]); face({ x: cx, z: p.z0 + t / 2, ry: Math.PI }, W, []); face({ x: p.x0 + t / 2, z: cz, ry: -Q }, D, []); face({ x: p.x1 - t / 2, z: cz, ry: Q }, D, [[-wz - half, -wz + half, 0, p.door.h]]);
  s.box(SURF.glass, 0x1a2a2c, cx, 1.6, p.z1 - t / 2, 3.6, 0.9, 0.03); for (const x of [-1.8, -0.6, 0.6, 1.8]) s.box(P, shade(GREY, 0.6), cx + x, 1.6, p.z1 - 0.06, 0.07, 0.98, 0.12, { r: 0.01 }); for (const y of [1.13, 2.07]) s.box(P, shade(GREY, 0.6), cx, y, p.z1 - 0.05, 3.74, 0.08, 0.16, { r: 0.01 });
  for (const e of [-1, 1]) s.box(P, SEA, p.x1 - t / 2, p.door.h / 2, p.door.z + e * (half + 0.04), t + 0.1, p.door.h, 0.1, { r: 0.02 }); s.box(P, SEA, p.x1 - t / 2, p.door.h + 0.05, p.door.z, t + 0.1, 0.12, p.door.w + 0.24, { r: 0.02 });
  s.box(P, shade(GREY, 0.8), cx + 0.25, H + 0.12, cz, W + 0.9, 0.22, D + 0.4, { r: 0.05 }); for (let i = 0; i < 9; i++) s.box(P, shade(GREY, 0.62), cx + 0.25 - W / 2 + i * 0.72, H + 0.25, cz, 0.06, 0.07, D + 0.3, { r: 0.01 }); s.rod(SURF.metal, 0x4b5358, p.x0 + 0.7, H + 0.9, p.z0 + 0.7, 0.09, 1.5, { seg: 12 }); s.add(spun([[0.15, 0], [0.16, 0.05], [0.02, 0.14]], 14), SURF.metal, 0x4b5358, { x: p.x0 + 0.7, y: H + 1.65, z: p.z0 + 0.7 });
  lettering(s, '守衛', 0.5, WHITE, { x: p.x1 + 0.03, y: 1.75, z: p.door.z + 1.75, ry: Q }, { jp: true, weight: 800 }); warning(s, { x: p.x1 + 0.03, y: 1.2, z: p.door.z + 1.75, ry: Q }, 0.8, '高波注意', 'STAY BEHIND WALLS');
  s.box(OLD_WOOD, 0x5a4a38, cx + 0.4, 0.03, cz, W - 0.6, 0.05, D - 0.6); // Duckboard
  // A bench with a locker over it, a desk at the window
  s.box(PLANED, BROWN, p.x0 + 0.6, 0.46, p.z1 - 1.3, 0.5, 0.06, 1.9, { r: 0.02 }); for (const e of [-0.8, 0.8]) s.box(P, DARK, p.x0 + 0.6, 0.22, p.z1 - 1.3 + e, 0.4, 0.44, 0.06); s.box(PLANED, shade(BROWN, 1.2), cx + 0.7, 0.8, p.z1 - 0.55, 2.4, 0.05, 0.6, { r: 0.015 }); for (const e of [-1.1, 1.1]) s.box(P, shade(GREY, 0.7), cx + 0.7 + e, 0.4, p.z1 - 0.55, 0.06, 0.8, 0.5);
  s.box(SURF.satin, 0x23282b, cx + 0.2, 0.98, p.z1 - 0.5, 0.5, 0.32, 0.3, { r: 0.03 }); s.box(SURF.glow, hdr('#7fe0b0', 0.8), cx + 0.2, 1.0, p.z1 - 0.655, 0.36, 0.2, 0.01); s.rod(SURF.porcelain, 0xd8d6cc, cx + 1.1, 0.87, p.z1 - 0.6, 0.04, 0.1, { seg: 14 }); lettering(s, '潮位', 0.09, 0x0d2018, { x: cx + 0.2, y: 1.0, z: p.z1 - 0.662, ry: Math.PI }, { jp: true });
  s.box(SURF.cloth, 0x24402f, p.x0 + 0.32, 1.45, p.z1 - 1.0, 0.12, 0.95, 0.46, { r: 0.05 }); s.box(SURF.cloth, 0xb0701c, p.x0 + 0.32, 1.42, p.z1 - 1.7, 0.13, 1.0, 0.5, { r: 0.05 });
}
/** The rack on its back wall: two rows of hooks, one of them empty. The rifle itself is a pickup. */
export function gunRack(s: Sculpt, x: number, z: number) {
  inside(s, { x: x - 0.34, z, ry: Q }, () => { s.box(PAINTED, 0x4a382a, 0, 1.15, 0.02, 1.7, 1.3, 0.05, { r: 0.015 }); for (const y of [0.72, 1.5]) { s.box(P, SEA, 0, y, 0.09, 1.6, 0.07, 0.1, { r: 0.015 }); for (let i = 0; i < 5; i++) for (const e of [-0.05, 0.05]) s.box(SURF.rubber, 0x15171b, -0.64 + i * 0.32 + e, y + 0.02, 0.18, 0.03, 0.07, 0.1, { r: 0.012 }); } s.box(P, SEA, 0, 0.18, 0.24, 1.7, 0.36, 0.44, { r: 0.03 }); lettering(s, '9区 沿岸警備', 0.11, 0xb9beb8, { y: 1.88, z: 0.05 }, { jp: true }); });
}

/** The crane over the yard: two frames on rails and a bridge with floodlights under it. */
export function gantry(s: Sculpt) {
  const g = GANTRY, C = 0xb07d14, D = shade(C, 0.6), H = g.h, z = g.z;
  for (const e of [-1, 1]) { s.box(SURF.metal, 0x5c5650, e * g.x, 0.04, z, 0.09, 0.08, 26, { r: 0.01 });
    for (const f of [-1, 1]) { const fz = z + f * (g.d / 2 - 0.3); s.box(P, C, e * g.x, H / 2 + 0.3, fz - f * 0.0, 0.5, H - 0.6, 0.5, { r: 0.04 }); s.box(P, D, e * g.x, 0.42, fz, 0.6, 0.6, 1.1, { r: 0.06 }); for (const k of [-0.3, 0.3]) s.rod(SURF.metal, 0x4c5054, e * g.x, 0.24, fz + k, 0.22, 0.16, { axis: 'x', seg: 20 }); }
    s.box(P, C, e * g.x, H - 0.2, z, 0.56, 0.5, g.d + 0.5, { r: 0.04 }); s.box(P, C, e * g.x, 3.1, z, 0.3, 0.3, g.d - 0.6, { r: 0.03 }); iron(s, P, D, [e * g.x, 3.2, z - 1.7], [e * g.x, H - 0.5, z + 1.7], 0.14, 'L', [e, 0, 0]); iron(s, P, D, [e * g.x, 3.2, z + 1.7], [e * g.x, H - 0.5, z - 1.7], 0.14, 'L', [e, 0, 0]);
    s.box(P, C, 0, H + 0.45, z + e * 1.1, g.x * 2 + 5, 0.95, 0.4, { r: 0.03 }); for (const y of [H - 0.02, H + 0.94]) s.box(P, D, 0, y, z + e * 1.1, g.x * 2 + 5, 0.06, 0.6, { r: 0.012 }); inside(s, { y: H + 0.46, z: z + e * 1.31, ry: e > 0 ? 0 : Math.PI }, () => { lettering(s, '安全第一', 0.62, 0x15161a, { x: -5 }, { jp: true, weight: 800 }); lettering(s, '20 t', 0.6, 0x15161a, { x: 6 }, { weight: 800 }); });
  }
  s.box(P, 0x59645f, 4, H + 1.25, z, 2, 0.6, 2.7, { r: 0.05 }); for (const [a, b] of [[-0.14, -0.2], [0.14, 0.2]]) bar(s, SURF.metal, DARK, [4 + a, H + 0.9, z + b], [4 + a, 6.3, z + b], 0.016, 0.016, 5); s.box(P, C, 4, 6.1, z, 0.42, 0.55, 0.36, { r: 0.05 }); s.add(new THREE.TorusGeometry(0.17, 0.05, 8, 18, 4.4), SURF.metal, 0x4a4540, { x: 4, y: 5.55, z, rz: 0.9 });
  s.box(P, C, -15, H - 0.75, z, 1.7, 1.5, 1.8, { r: 0.08 }); s.box(SURF.glass, 0x1c2a30, -15, H - 0.6, z, 1.74, 0.8, 1.84, { r: 0.03 });
  return [-12, -4, 4, 12].map((x): V3 => { inside(s, { x, y: H - 0.18, z: z - 1.2, rx: -0.5 }, () => { s.box(SURF.satin, 0x2c3134, 0, 0, 0, 0.9, 0.34, 0.26, { r: 0.04 }); s.box(SURF.glow, hdr(MERCURY, 3.4), 0, 0, -0.14, 0.78, 0.24, 0.02); }); return [x, H - 0.7, z - 1.7]; });
}

const HULL_N = 34;
/** Half width of the patrol boat by its length, 0 at the stern to 1 at the bow, `v` 0 at the keel to 1 at the deck. */
const beam = (t: number, v: number) => PATROL.half * (0.62 + 0.38 * v) * (1 - Math.max(0, (t - 0.62) / 0.38) ** 2.1 * (0.985 - 0.12 * v));
/** The patrol boat, thrown up onto the yard and lying upright between its broken blocks. */
export function patrolBoat(s: Sculpt) {
  const p = PATROL, L = p.stern - p.bow, zed = (t: number) => p.stern - t * L, N = DETAIL.lite ? 16 : HULL_N, top = p.y;
  for (const e of [-1, 1]) { // Hull: from the keel up over the chine to the deck, sheer at the bow
    const rows = Array.from({ length: N + 1 }, (_, i): V3[] => { const t = i / N; return [[0, 0.05], [0.35, 0.1], [0.72, 0.34], [0.94, 0.78], [1, 1.25], [1.015, top], [1.02, top + p.rail]].map(([w, y], k): V3 => [e * beam(t, k < 2 ? 0 : k / 6) * (k ? w : 0.001), y + (k > 3 ? 0 : t ** 3 * 0.5 * (1 - k / 4)), zed(t) - (k / 6) * t ** 4 * 0.0]); });
    s.add(outward(grid(rows), [0, 1, (p.bow + p.stern) / 2]), WORN, 0x6c7b80, { x: p.x }, 40);
    const wall = rows.map((q): V3[] => { const [a, y, z] = q[5], [b, y2] = q[6]; return [[b, y2, z], [b - e * Math.min(p.thick, Math.abs(b) * 0.7), y2, z], [a - e * Math.min(p.thick, Math.abs(a) * 0.7), y, z]]; }); s.add(outward(grid(wall), [e * 9, 1, (p.bow + p.stern) / 2]), WORN, 0x59676b, { x: p.x }, 40);
    for (let i = 0; i < N; i += 1) { const a = rows[i][6], b = rows[i + 1][6]; bar(s, SURF.rubber, 0x15181a, [p.x + a[0], a[1], a[2]], [p.x + b[0], b[1], b[2]], 0.05, 0.05, 7); }
    inside(s, { x: p.x + e * (p.half * 1.012 + 0.0), y: 1.18, z: -221.6, ry: e * Q }, () => { lettering(s, 'PB-09', 0.62, WHITE, { z: 0.02 }, { weight: 800 }); lettering(s, '沿岸警備隊', 0.3, WHITE, { x: 2.4, z: 0.02 }, { jp: true, weight: 700 }); });
  }
  // The box of the stern and what the deck is made of
  s.box(WORN, 0x59676b, p.x, top / 2, p.stern - 0.06, p.half * 1.9, top - 0.1, 0.12, { r: 0.03 }); for (const e of [-1, 1]) s.box(WORN, 0x6c7b80, p.x + e * (p.steps.half + (p.half - p.steps.half) / 2), top + p.rail / 2, p.stern - p.thick / 2, p.half - p.steps.half, p.rail, p.thick, { r: 0.03 });
  const deck = Array.from({ length: N + 1 }, (_, i): V3[] => { const t = i / N, w = beam(t, 0.85) - 0.02; return [[-w, top + 0.004, zed(t)], [w, top + 0.004, zed(t)]]; }); s.add(outward(grid(deck), [0, 0, (p.bow + p.stern) / 2]), [0.5, 0, 0, 1.1], 0x39474a, { x: p.x }); for (let z = p.stern - 0.7; z > p.cabin.z1 + 0.2; z -= 0.62) s.box(OLD_WOOD, z % 1.24 < -0.6 ? 0x6b5a45 : 0x5e4e3b, p.x, top + 0.02, z, p.half * 1.72, 0.035, 0.56, { r: 0.006 });
  // Cabin with raked windows, a mast with a lamp and a radar
  const c = p.cabin, cz = (c.z0 + c.z1) / 2, D = c.z1 - c.z0; s.box(P, shade(WHITE, 0.72), p.x, top + 0.62, cz, c.half * 2, 1.24, D, { r: 0.08 }); s.box(SURF.glass, 0x15242a, p.x, top + 1.58, cz, c.half * 2 - 0.08, 0.74, D - 0.08, { r: 0.04 }); for (const e of [-1, 1]) for (const z of [c.z0 + 0.08, cz, c.z1 - 0.08]) s.box(P, shade(WHITE, 0.72), p.x + e * (c.half - 0.05), top + 1.58, z, 0.12, 0.78, 0.14, { r: 0.02 }); s.box(P, shade(WHITE, 0.62), p.x, top + 2.08, cz, c.half * 2 + 0.3, 0.22, D + 0.36, { r: 0.07 });
  s.box(P, 0x33454a, p.x + 0.3, top + 1.02, c.z1 + 0.02, 0.8, 1.86, 0.05, { r: 0.03 }); s.box(P, BLUE, p.x, top + 0.42, cz, c.half * 2 + 0.012, 0.16, D + 0.012, { r: 0.02 }); bar(s, P, 0x59676b, [p.x, top + 2.1, cz + 0.4], [p.x, top + 4.6, cz + 0.55], 0.06, 0.04, 9); s.box(P, WHITE, p.x, top + 3.6, cz + 0.45, 1.5, 0.14, 0.2, { r: 0.05, ry: 0.5 }); s.ball(SURF.glow, hdr('#bfeaff', 2.4), p.x, top + 4.66, cz + 0.55, 0.08); hang(s, SURF.rubber, DARK, [p.x, top + 4.5, cz + 0.55], [p.x, top + p.rail, p.bow + 0.6], 0.2, 0.01, 10); hang(s, SURF.rubber, DARK, [p.x, top + 4.5, cz + 0.55], [p.x + 0.9, top + p.rail, p.stern - 0.2], 0.4, 0.01, 10);
  // The mount the Monsoon has been taken off, and its boxes
  const [gx, gz] = p.gun; s.rod(P, 0x4b585b, gx, top + 0.06, gz, 0.42, 0.12, { seg: 24 }); s.rod(P, 0x59676b, gx, top + 0.38, gz, 0.13, 0.6, { top: 0.1, seg: 16 }); s.box(SURF.steel, 0x5b6062, gx, top + 0.7, gz, 0.36, 0.1, 0.2, { r: 0.02 }); for (const [a, b, r] of [[1.35, -218.4, 0.2], [1.3, -219.2, -0.1], [-1.4, -218.7, 0.3]]) { s.box(P, 0x3f4f3a, p.x + a, top + 0.2, b, 0.36, 0.34, 0.62, { r: 0.02, ry: r }); s.box(SURF.steel, 0x6a6e70, p.x + a, top + 0.385, b, 0.1, 0.03, 0.3, { r: 0.01, ry: r }); }
  // Steps somebody has pushed against the stern
  for (let i = 0; i < p.steps.n - 1; i++) { const y = p.y - (i + 1) * p.steps.rise, z = p.stern + (i + 0.5) * p.steps.run; s.box(OLD_WOOD, i % 2 ? 0x6d5a45 : 0x776450, p.x, y - 0.03, z, p.steps.half * 2, 0.06, p.steps.run + 0.04, { r: 0.012 }); s.box(OLD_WOOD, 0x4a3b2c, p.x, y - 0.13, z - p.steps.run / 2 + 0.03, p.steps.half * 2 - 0.06, 0.18, 0.03); } for (const e of [-1, 1]) s.add(profile([[p.stern, 0], [p.stern + p.steps.n * p.steps.run - 0.3, 0], [p.stern + 0.1, p.y - 0.16], [p.stern, p.y - 0.16]], 0.06, { bevel: 0.008 }), OLD_WOOD, 0x57462f, { x: p.x + e * (p.steps.half - 0.03) });
  // What it broke when it came: blocks under the bow, torn deck plates
  const r = seeded(77); for (let i = 0; i < 12; i++) { const a = r() * 6.28, k = 0.14 + r() * 0.3; s.add(new THREE.DodecahedronGeometry(k, 0), SURF.poured, shade(CONC, 0.7 + r() * 0.4), { x: p.x + Math.sin(a) * (2.35 + r() * 0.4), y: k * 0.45, z: p.bow + 1.4 + Math.cos(a) * 1.8, rx: r() * 3, ry: r() * 3 }); }
}

/** A landing boat of Orison: a flat hull on four fans, a ramp in front and a hood its people come out of. It looks towards -z: the ramp is at z 0, the floor at y 0, the stern at z `BOAT.long`. */
export function landingBoat(): Sculpt {
  const s = new Sculpt(), w = BOAT.w / 2, L = BOAT.long, W = shade(WHITE, 0.95), D = 0x2a3036; s.bare = true;
  for (const e of [-1, 1]) {
    s.add(profile([[0.15, -0.75], [1.0, -1.35], [L - 0.6, -1.35], [L + 0.5, -0.5], [L + 0.45, 0.95], [L - 0.2, 1.25], [0.7, 0.95], [0.15, 0.55]], 0.42, { bevel: 0.05, round: 0.12 }), SURF.armour, W, { x: e * (w - 0.02) }); s.box(SURF.paint, BLUE, e * (w + 0.2), 0.42, L / 2 + 0.3, 0.02, 0.2, L - 1.4, { r: 0.008 }); s.box(SURF.glow, hdr('#ff3a2a', 2.2), e * (w + 0.2), 0.05, L / 2 + 0.3, 0.02, 0.05, L - 1.8);
    for (const z of [1.9, L - 1.5]) { s.add(spun([[0.92, -0.3], [1.0, -0.26], [1.02, 0.18], [0.94, 0.26], [0.84, 0.2], [0.8, -0.26]], 30), SURF.armour, shade(W, 0.86), { x: e * (w + 1.05), y: -0.25, z }); s.rod(SURF.satin, D, e * (w + 1.05), -0.24, z, 0.8, 0.1, { seg: 26 }); s.rod(SURF.glow, hdr('#ff7a52', 1.4), e * (w + 1.05), -0.5, z, 0.62, 0.05, { seg: 24 }); s.box(SURF.steel, 0x565e64, e * (w + 0.3), -0.28, z, 0.5, 0.26, 0.5, { r: 0.05 }); }
    inside(s, { x: e * (w + 0.2), y: 0.72, z: L * 0.62, ry: e * Q }, () => { lettering(s, 'ORISON', 0.24, BLUE, {}, { weight: 800 }); });
  }
  s.box(SURF.satin, 0x3a4147, 0, -0.06, L / 2, BOAT.w - 0.4, 0.12, L, { r: 0.02 }); for (let i = 0; i < 9; i++) s.box(SURF.metal, 0x59616a, 0, 0.012, 0.6 + i * 0.6, BOAT.w - 0.7, 0.02, 0.07, { r: 0.006 }); s.box(SURF.armour, shade(W, 0.7), 0, -0.75, L / 2 + 0.2, BOAT.w - 0.3, 1.1, L - 1.2, { r: 0.1 });
  // Hood over the stern half, dark inside, a line of light along each side, the bridge on top
  s.add(profile([[4.4, 2.35], [5.0, 2.62], [L + 0.1, 2.62], [L + 0.45, 2.1], [L + 0.45, 1.98], [4.4, 2.18]], BOAT.w + 0.25, { bevel: 0.05, round: 0.08 }), SURF.armour, W); s.box(SURF.armour, shade(W, 0.8), 0, 1.0, L + 0.25, BOAT.w - 0.2, 2.2, 0.16, { r: 0.05 }); for (const e of [-1, 1]) { for (const z of [4.6, L - 0.1]) s.box(SURF.armour, shade(W, 0.85), e * (w - 0.1), 1.55, z, 0.2, 1.5, 0.3, { r: 0.05 }); s.box(SURF.satin, D, e * (w - 0.1), 1.62, 6.5, 0.08, 1.1, 3.7); s.box(SURF.glow, hdr('#ff5a44', 1.6), e * (w - 0.17), 2.12, 6.5, 0.03, 0.05, 3.5); }
  s.box(SURF.armour, W, 0, 3.0, 6.6, 1.9, 0.8, 1.9, { r: 0.18 }); s.box(SURF.glass, 0x101a24, 0, 3.08, 5.68, 1.6, 0.36, 0.14, { r: 0.05 }); s.box(SURF.glow, hdr('#ff2a20', 2.6), 0, 2.84, 5.62, 1.3, 0.04, 0.05); for (const e of [-1, 1]) { s.box(SURF.satin, D, e * 1.5, 2.8, 4.62, 0.36, 0.26, 0.3, { r: 0.04 }); s.box(SURF.glow, hdr('#e6f0ff', 4), e * 1.5, 2.8, 4.46, 0.28, 0.18, 0.02); } bar(s, SURF.metal, D, [0.6, 3.4, 7], [0.6, 4.6, 7.1], 0.025, 0.015, 6);
  s.bake(); return s;
}
/** Its ramp. The hinge is at y 0, z 0; upright it is the bow of the boat. */
export function ramp(): Sculpt { const s = new Sculpt(), w = BOAT.w - 0.5; s.bare = true; s.box(SURF.armour, shade(WHITE, 0.92), 0, 0.8, 0, w, 1.6, 0.12, { r: 0.04 }); for (let i = 0; i < 6; i++) s.box(SURF.metal, 0x59616a, 0, 0.2 + i * 0.24, 0.07, w - 0.3, 0.05, 0.03, { r: 0.008 }); for (let i = 0; i < 9; i++) s.box(SURF.wreck, i % 2 ? 0x17181b : YELLOW, -w / 2 + 0.24 + i * 0.46, 1.52, -0.066, 0.44, 0.13, 0.012, { r: 0.003 }); s.bake(); return s; }

/** Block that breaks waves: 3.4 long, 2 high and 1.05 deep, with a foot and two holes for the crane. */
export function breaker(s: Sculpt, x: number, z: number, ry: number, seed: number) {
  const r = seeded(seed), c = shade(CONC, 0.82 + r() * 0.3); stand(s, x, z, ry, () => {
    s.add(profile([[-0.52, 0], [0.52, 0], [0.52, 0.34], [0.42, 0.5], [0.34, 1.9], [0.24, 2], [-0.24, 2], [-0.34, 1.9], [-0.42, 0.5], [-0.52, 0.34]], 3.38, { bevel: 0.05, round: 0.06 }), SURF.poured, c, {}, 34); for (const e of [-0.95, 0.95]) { s.add(new THREE.TorusGeometry(0.1, 0.024, 6, 14, Math.PI).rotateY(Q * 0), SURF.metal, 0x6a4a36, { x: e, y: 1.98 }); for (const f of [-1, 1]) s.box(SURF.poured, shade(c, 0.45), e, 1.02, f * 0.39, 0.5, 0.26, 0.05, { r: 0.02, rx: f * -0.06 }); }
    for (const f of [-1, 1]) { lettering(s, `T-${10 + (seed % 80)}`, 0.24, 0x33383a, { x: 0, y: 1.02, z: f * 0.385, ry: f > 0 ? 0 : Math.PI, rx: f * -0.0 }); s.box(SURF.bark, 0x23302a, 0, 0.2, f * 0.525, 3.2, 0.2 + r() * 0.12, 0.012); }
  });
}
/** A lifeboat that came down on its side of the yard, keel up: 2.5 wide, 2.1 high, 6.4 long. */
export function capsized(s: Sculpt, x: number, z: number, ry: number) {
  stand(s, x, z, ry, () => {
    const N = DETAIL.lite ? 14 : 28, L = 6.4, half = (t: number) => 1.24 * Math.min(1, Math.sin(Math.PI * Math.min(0.5, 0.06 + t * 0.62)) ** 0.7) * (1 - 0.1 * Math.max(0, t - 0.7)); const row = (t: number): V3[] => Array.from({ length: 17 }, (_, j) => { const a = (j / 16) * Math.PI, c = Math.cos(a), q = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** 0.7 * half(t), 0.03 + q ** 0.8 * (1.86 + 0.12 * (1 - t)), (t - 0.5) * L]; });
    const rows = Array.from({ length: N + 1 }, (_, i) => row(i / N)); s.add(outward(grid(rows), [0, 0.4, 0]), WORN, 0xb4561f, {}, 40); for (const t of [0, 1]) { const q = row(t), g = grid([q, q.map((): V3 => [0, 0.5, (t - 0.5) * L])]); s.add(outward(g, [0, 0.4, 0]), WORN, 0x9c4a1c, {}, 40); }
    for (const v of [3, 6, 10, 13]) for (let i = 0; i < N; i++) bar(s, WORN, 0x8f4419, rows[i][v], rows[i + 1][v], 0.03, 0.03, 5); s.box(OILED_OAK, 0x4a3b2c, 0, 2.02, 0.2, 0.08, 0.16, L * 0.8, { r: 0.02 }); for (const e of [-1, 1]) rope(s, SURF.webbing, 0xb9b3a0, Array.from({ length: 13 }, (_, i): V3 => { const t = i / 12, q = row(t)[e > 0 ? 1 : 15]; return [q[0] + e * 0.05, q[1] + (i % 2 ? 0.1 : 0.32), q[2]]; }), 0.018, 0.1, 5);
    s.add(spun([[0.001, 0], [0.2, 0.01], [0.24, 0.05]], 14), SURF.metal, 0x8a7a50, turnTo(0, 1.35, L / 2 + 0.02, 'z')); for (let i = 0; i < 3; i++) s.box(SURF.metal, 0x8a7a50, Math.sin(i * 2.09) * 0.16, 1.35 + Math.cos(i * 2.09) * 0.16, L / 2 + 0.06, 0.12, 0.3, 0.03, { rz: -i * 2.09, r: 0.02 });
  });
}
/** Pedestal of the hand wheel, with a dial that shows how far the gate has gone. The wheel turns, so it is drawn elsewhere: its middle is at `WHEEL_AT`. */
export const WHEEL_AT: V3 = [WHEEL.x, 1.22, WHEEL.z + 0.5];
export function pedestal(s: Sculpt) {
  const { x, z } = WHEEL; s.box(SURF.poured, shade(CONC, 0.9), x, 0.12, z, 1.5, 0.24, 1.2, { r: 0.05 }); s.add(profile([[-0.4, 0.2], [0.4, 0.2], [0.34, 1.2], [0.2, 1.42], [-0.3, 1.42], [-0.4, 1.3]], 1.0, { bevel: 0.03, round: 0.05 }), P, SEA, { x, z }); bolts(s, [[x - 0.6, 0.27, z + 0.45], [x + 0.6, 0.27, z + 0.45], [x - 0.6, 0.27, z - 0.45], [x + 0.6, 0.27, z - 0.45]], 'y', 0.035, 0x6a6e70); s.rod(SURF.steel, 0x7a7e80, x, 1.22, z + 0.38, 0.06, 0.26, { axis: 'z', seg: 14 });
  s.box(P, shade(SEA, 0.7), x - 1.1, 0.5, z - 0.1, 0.9, 0.5, 0.5, { r: 0.05 }); s.rod(SURF.steel, 0x7a7e80, x - 3.6, 0.5, z - 0.1, 0.07, 4.2, { axis: 'x', seg: 12 }); for (const q of [-2.2, -3.8, -5.4]) s.box(P, SEA, x + q, 0.32, z - 0.1, 0.24, 0.6, 0.34, { r: 0.03 }); s.box(P, SEA, x - 6.2, 0.75, z - 0.1, 1.1, 1.5, 1.0, { r: 0.08 });
  warning(s, { x, y: 0.72, z: z + 0.42 }, 0.62, '手動閉鎖', 'CLOSE BY HAND'); lettering(s, '第二潮門', 0.5, 0xb9beb8, { x, y: 3.8, z: DECKS.last.z0 + 0.03 }, { jp: true, weight: 800 });
}
/** The wheel: a rim, five spokes and a knob, looking along z. */
export function handWheel(): Sculpt { const s = new Sculpt(); s.add(new THREE.TorusGeometry(0.46, 0.036, 12, 44), P, 0xa52c1e); s.rod(SURF.steel, 0x6c7072, 0, 0, 0, 0.1, 0.14, { axis: 'z', seg: 18 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; s.limb(P, 0x8d2418, [Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0], [Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0], [[0, 0.035, 0.02], [1, 0.024, 0.016]], { seg: 8, smooth: 1 }); } s.rod(OILED_OAK, BROWN, 0.46, 0, 0.12, 0.035, 0.18, { axis: 'z', seg: 14 }); s.bake(); return s; }

/** The old way in over the bay: a trestle that has gone down in the storm just behind the train. */
export function trestle(s: Sculpt) {
  const r = seeded(12), X = 12, z0 = DECKS.halt.z0; for (let i = 0; i < 5; i++) { const z = z0 - 5 - i * 9, y = -1.4 - i * i * 0.5, lean = (r() - 0.5) * 0.3 + i * 0.05; for (const e of [-1, 1]) bar(s, WORN, 0x4a5452, [X + e * 1.3 + lean * 3, y - 0.3, z], [X + e * 2.2, -9, z + lean * 2], 0.17, 0.2, 8); iron(s, WORN, 0x4a5452, [X - 1.6, y - 1.8, z], [X + 1.9, y - 0.6, z], 0.16, 'L'); }
  for (const e of [-0.72, 0.72]) rope(s, SURF.metal, 0x7a5a44, [[X + e, -1.2, z0], [X + e, -1.3, z0 - 6], [X + e + 0.2, -2.2, z0 - 15], [X + e + 0.9, -4, z0 - 24], [X + e + 2.4, -7, z0 - 32]], 0.06, 0.4, 6); for (let i = 0; i < 26; i++) { const t = i / 26, z = z0 - t * 27; if (r() < 0.2) continue; s.box(OLD_WOOD, 0x3d3228, X + t * t * 1.4, -1.42 - t * t * 3.6, z, 2.7, 0.18, 0.26, { r: 0.02, rz: t * 0.16 + (r() - 0.5) * 0.06, rx: t * 0.2 }); }
}
/** What moves on the water in the bay: a buoy with its lamp. */
export function buoy(): Sculpt { const s = new Sculpt(); s.add(spun([[0.001, -0.5], [0.8, -0.4], [1.0, 0], [0.9, 0.35], [0.2, 0.45], [0.001, 0.46]], 26), WORN, 0xa5371f); for (let i = 0; i < 4; i++) { const a = i * Q + 0.78; bar(s, P, 0xa5371f, [Math.cos(a) * 0.6, 0.4, Math.sin(a) * 0.6], [Math.cos(a) * 0.14, 2.5, Math.sin(a) * 0.14], 0.035, 0.03, 6); } s.rod(SURF.glow, hdr('#6dffb0', 3), 0, 2.62, 0, 0.1, 0.18, { seg: 12 }); s.bake(); return s; }

// ---- The rolling doors of the hall ---------------------------------------------------------------------
/** As wide and high as it is drawn. The hall stretches it to its own doorway. */
export const SHUTTER = { w: 5, h: 4 };
/** The door itself: eight slats that slide up behind the lintel. Its middle is on the ground, in the opening. */
export function shutter(): THREE.BufferGeometry {
  const s = new Sculpt(), n = 8, h = SHUTTER.h / n; s.plain = true;
  for (let i = 0; i < n; i++) { const y = (i + 0.5) * h; s.add(profile([[-0.05, y - h / 2 + 0.005], [0.03, y - h / 2 + 0.005], [0.07, y - h * 0.25], [0.07, y + h * 0.25], [0.03, y + h / 2 - 0.005], [-0.05, y + h / 2 - 0.005]], SHUTTER.w - 0.12, { bevel: 0.012, round: 0.012 }), old(0.16), i === 0 ? 0x24262b : i === 3 || i === 4 ? 0x2a5fc4 : shade(0xc4ccd6, 0.95)); for (const e of [-1, 1]) s.box(SURF.metal, 0x7c858f, e * 2.3, y, 0.075, 0.1, 0.1, 0.02); }
  for (let i = 0; i < 11; i++) s.box(SURF.wreck, i % 2 ? 0x17181b : 0xd8a21c, -2.2 + i * 0.44, 0.09, 0.076, 0.42, 0.14, 0.012, { r: 0.003 }); s.box(SURF.rubber, 0x101114, 0, 0.02, 0, SHUTTER.w - 0.12, 0.05, 0.14, { r: 0.01 });
  s.bake(); return s.merge();
}
