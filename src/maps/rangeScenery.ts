import * as THREE from 'three';
import { bar, bolts, hang, inside, lettering, old, shade, stand } from '../world/forge';
import { hdr } from '../world/materials';
import { seeded } from '../world/random';
import { SURF, Sculpt, profile } from '../world/sculpt';
import { LATIN, canvas, slabs, texture } from '../world/textures';
import { COVER, DECK, DOOR, DOORS, FOOT, PLATE, STAIR, type DoorSpot, plateHigh, within } from './rangeShape';

type V3 = [number, number, number];
const TAU = Math.PI * 2, WHITE = 0xc4ccd6, STEEL = 0x7c858f, DARK = 0x20242b, PALE = 0x9ea2a8, YELLOW = 0xd8a21c;
export const CALM = '#3b86ff', HOSTILE = '#ff2f22';
export const FOG = 0x141a24;

// ---- Ground -----------------------------------------------------------------------------------------
/** The floor of the bowl: poured slabs, years of tests, and Orison's lines, which light up. `lines` is the colour of those. */
export function ground(): { mesh: THREE.Mesh; lines: THREE.Color } {
  const S = 2048, M = 100, k = S / M, r = seeded(606), at = (v: number) => (v + M / 2) * k, [c, g] = canvas(S, S), [e, h] = canvas(S, S);
  g.fillStyle = '#83868b'; g.fillRect(0, 0, S, S); h.fillStyle = '#000'; h.fillRect(0, 0, S, S);
  for (let x = 0; x < 25; x++) for (let z = 0; z < 25; z++) { const v = 82 + r() * 30; g.fillStyle = `rgb(${v},${v + 1},${v + 5})`; g.fillRect(x * 4 * k, z * 4 * k, 4 * k, 4 * k); }
  for (let i = 0; i < 26000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(20,22,28,.10)' : 'rgba(235,232,222,.07)'; const q = 1 + r() * 4; g.fillRect(r() * S, r() * S, q, q); }
  const blot = (x: number, z: number, q: number, color: string, soft = 0) => { const f = g.createRadialGradient(at(x), at(z), q * k * soft, at(x), at(z), q * k); f.addColorStop(0, color); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.beginPath(); g.arc(at(x), at(z), q * k, 0, TAU); g.fill(); };
  for (let i = 0; i < 70; i++) { const a = r() * TAU, q = 8 + r() * 34; blot(Math.sin(a) * q, Math.cos(a) * q, 1 + r() * 3.4, `rgba(40,38,36,${0.12 + r() * 0.2})`); }
  for (let i = 0; i < 22; i++) { // Where something went off: black in the middle, thrown outwards in rays
    const a = r() * TAU, q = 12 + r() * 27, x = Math.sin(a) * q, z = Math.cos(a) * q, w = 1.4 + r() * 2; blot(x, z, w, 'rgba(10,10,12,.72)'); g.strokeStyle = 'rgba(12,12,14,.22)';
    for (let j = 0; j < 26; j++) { const b = r() * TAU, l = w * (0.8 + r() * 1.1); g.lineWidth = 1 + r() * 4; g.beginPath(); g.moveTo(at(x + Math.sin(b) * w * 0.4), at(z + Math.cos(b) * w * 0.4)); g.lineTo(at(x + Math.sin(b) * l), at(z + Math.cos(b) * l)); g.stroke(); }
  }
  g.lineWidth = 7; for (let i = 0; i < 26; i++) { const a = r() * TAU, q = 14 + r() * 22; g.strokeStyle = `rgba(22,22,26,${0.12 + r() * 0.16})`; for (const o of [-0.85, 0.85]) { g.beginPath(); g.arc(at(Math.sin(a) * 9), at(Math.cos(a) * 9), (q + o) * k, a * 3, a * 3 + 0.5 + r() * 1.4); g.stroke(); } }
  g.strokeStyle = 'rgba(18,20,26,.62)'; g.lineWidth = 1.6; for (let i = 0; i <= 25; i++) { g.beginPath(); g.moveTo(i * 4 * k, 0); g.lineTo(i * 4 * k, S); g.moveTo(0, i * 4 * k); g.lineTo(S, i * 4 * k); g.stroke(); }
  g.strokeStyle = 'rgba(14,16,20,.5)'; for (let i = 0; i < 90; i++) { let x = r() * S, z = r() * S, a = r() * TAU; g.lineWidth = 0.7 + r(); g.beginPath(); g.moveTo(x, z); for (let j = 0; j < 9; j++) { a += (r() - 0.5) * 1.3; x += Math.cos(a) * 14; z += Math.sin(a) * 14; g.lineTo(x, z); } g.stroke(); }
  // Paint: how far it is, and where each door is. The same lines are cut into the floor and lit
  const both = (f: (q: CanvasRenderingContext2D, lit: boolean) => void) => { f(g, false); f(h, true); };
  for (const [q, w] of [[13, 0.1], [20, 0.14], [30, 0.14], [40, 0.1]] as const) both((p, lit) => {
    p.lineWidth = (lit ? w * 1.1 : w * 2.4) * k; p.strokeStyle = lit ? '#fff' : 'rgba(16,18,24,.85)'; const n = Math.round(q * 1.6); for (let i = 0; i < n; i++) { p.beginPath(); p.arc(S / 2, S / 2, q * k, (i / n) * TAU, ((i + 0.62) / n) * TAU); p.stroke(); }
  });
  for (const q of [20, 30, 40]) for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; g.save(); g.translate(at(Math.sin(a) * (q - 1.3)), at(-Math.cos(a) * (q - 1.3))); g.rotate(a); g.fillStyle = 'rgba(206,212,220,.6)'; g.font = `700 ${1.5 * k}px ${LATIN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${q} M`, 0, 0); g.restore(); }
  for (const d of DOORS) {
    const a = Math.atan2(d.dx, -d.dz), local = (p: CanvasRenderingContext2D, f: () => void) => { p.save(); p.translate(at(d.x), at(d.z)); p.rotate(a); f(); p.restore(); }; // y grows away from the wall
    local(g, () => { g.fillStyle = 'rgba(28,30,36,.55)'; g.fillRect(-DOOR.w / 2 * k, -DOOR.deep * k, DOOR.w * k, (DOOR.deep + 0.3) * k); for (let i = -6; i < 6; i++) { g.fillStyle = i % 2 ? 'rgba(18,18,20,.8)' : 'rgba(214,160,28,.75)'; g.beginPath(); const x = i * 0.45 * k; g.moveTo(x, 0.35 * k); g.lineTo(x + 0.45 * k, 0.35 * k); g.lineTo(x + 0.75 * k, 0.95 * k); g.lineTo(x + 0.3 * k, 0.95 * k); g.fill(); }
      g.fillStyle = 'rgba(210,216,224,.62)'; g.font = `700 ${3 * k}px ${LATIN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(d.no).padStart(2, '0'), 0, 3.3 * k); });
    both((p, lit) => local(p, () => { p.strokeStyle = lit ? '#fff' : 'rgba(16,18,24,.85)'; p.lineWidth = (lit ? 0.13 : 0.3) * k; for (const x of [-2.2, 2.2]) { p.beginPath(); p.moveTo(x * k, 1.4 * k); p.lineTo(x * k, 9 * k); p.stroke(); } for (let i = 0; i < 3; i++) { p.beginPath(); p.moveTo(-0.7 * k, (5.6 + i * 1.1) * k); p.lineTo(0, (6.2 + i * 1.1) * k); p.lineTo(0.7 * k, (5.6 + i * 1.1) * k); p.stroke(); } }));
  }
  // Snow the wind has left: thick along the walls and behind what stands about, thin veils across the open. Where it melted and froze again the floor shines
  const [w, q] = canvas(S / 2, S / 2); q.fillStyle = '#a8a8a8'; q.fillRect(0, 0, S / 2, S / 2);
  const drift = (x: number, z: number, a: number, long: number, wide: number, thick: number) => { g.save(); g.translate(at(x), at(z)); g.rotate(a); g.scale(long * k, wide * k); const f = g.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, `rgba(214,224,240,${thick})`); f.addColorStop(0.55, `rgba(206,218,236,${thick * 0.55})`); f.addColorStop(1, 'rgba(206,218,236,0)'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); };
  for (let i = 0; i < 620; i++) { const x = (r() - 0.5) * 92, z = (r() - 0.5) * 92, edge = within(x, z, 4) ? 0 : 1; if (!within(x, z, -3)) continue; if (!edge && r() < 0.6) continue; drift(x, z, 0.35 + (r() - 0.5) * 0.5, 1 + r() * (edge ? 3 : 5), 0.3 + r() * (edge ? 1.4 : 0.6), (edge ? 0.7 : 0.3) * (0.5 + r() * 0.5)); }
  for (const c of COVER) drift(c[1] + 0.7, c[2] + 0.5, 0.35, 3.2, 1.5, 0.75);
  // Smoother than this and the floodlights burn white holes into the ice
  for (let i = 0; i < 46; i++) { const a = r() * TAU, l = 8 + r() * 34, x = (Math.sin(a) * l + M / 2) * k / 2, z = (Math.cos(a) * l + M / 2) * k / 2, t = (1 + r() * 3) * k / 2; for (let j = 0; j < 5; j++) { const f = q.createRadialGradient(x + (r() - 0.5) * t * 2, z + (r() - 0.5) * t, 0, x, z, t * 1.6); f.addColorStop(0, 'rgba(136,136,136,.8)'); f.addColorStop(0.7, 'rgba(138,138,138,.45)'); f.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = f; q.beginPath(); q.arc(x, z, t * 1.6, 0, TAU); q.fill(); } }
  const cast = slabs('concrete', 71), bump = cast.bump; bump.repeat.set(17, 17); cast.map.dispose();
  const map = texture(c, true, false), glow = texture(e, true, false); map.anisotropy = 8; glow.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: new THREE.Color(CALM), emissiveIntensity: 2.6, bumpMap: bump, bumpScale: 1.4, roughnessMap: texture(w, false, false), roughness: 1, metalness: 0.02 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(M, M).rotateX(-Math.PI / 2), mat); mesh.receiveShadow = true;
  return { mesh, lines: mat.emissive };
}

// ---- Sky --------------------------------------------------------------------------------------------
/** Low cloud over the plain, lit from below by the bowl itself, with the power station's glow far off. */
export function lowSky(time: { value: number }): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: time, uFog: { value: new THREE.Color(FOG) } },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP; uniform float uTime; uniform vec3 uFog;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vP); float up = max(d.y, 0.0); vec2 p = d.xz / (up + 0.16) * 1.25 + uTime * vec2(0.006, 0.003);
        float n = fbm(p + fbm(p * 1.7) * 0.9), lit = smoothstep(0.28, 0.78, n);
        vec3 col = mix(vec3(0.010, 0.013, 0.021), vec3(0.105, 0.125, 0.172), lit) * (0.55 + 0.75 * smoothstep(0.0, 0.7, up));
        col += vec3(0.16, 0.075, 0.022) * pow(max(0.0, dot(normalize(d.xz), vec2(0.0, 1.0))), 5.0) * smoothstep(0.5, 0.0, up) * (0.5 + lit); // Behind the player at the start: where they came from
        gl_FragColor = vec4(mix(col, uFog * 0.75, smoothstep(0.09, 0.0, d.y)), 1.0);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = -2; m.userData.noShadow = true; return m;
}
/** Searchlights that sweep the cloud. */
export class Beams {
  readonly group = new THREE.Group();
  constructor(places: readonly V3[]) {
    const g = new THREE.CylinderGeometry(5.5, 0.35, 110, 20, 1, true).translate(0, 55, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: 'varying float vH, vF; void main() { vH = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vH, vF; void main() { gl_FragColor = vec4(vec3(0.55, 0.68, 0.95) * 0.17 * pow(vF, 1.6) * pow(1.0 - vH, 1.7), 1.0); }' });
    for (const [x, y, z] of places) { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.rotation.order = 'YXZ'; q.userData.noShadow = true; this.group.add(q); }
  }
  update(time: number) { this.group.children.forEach((q, i) => { q.rotation.y = i * 1.9 + Math.sin(time * 0.11 + i * 2.1) * 1.3; q.rotation.x = 0.42 + Math.sin(time * 0.17 + i) * 0.2; }); }
}

// ---- Platform and mast ------------------------------------------------------------------------------
const yellow = (s: Sculpt, x: number, y: number, z: number, w: number, d: number) => s.box(SURF.wreck, YELLOW, x, y, z, w, 0.025, d, { r: 0.008 });
export function platform(s: Sculpt) {
  const { half, y } = DECK, H = Math.PI / 2;
  for (let k = 0; k < 4; k++) inside(s, { x: 0, y: 0, z: 0, ry: k * H }, () => { // One side, seen from outside, at +z
    s.box(SURF.steel, 0x4b535d, 0, y - 0.09, half + 0.03, half * 2 + 0.12, 0.18, 0.1, { r: 0.02 }); s.box(SURF.glow, hdr(CALM, 1.5), 0, y - 0.23, half + 0.02, half * 2 - 0.3, 0.05, 0.05);
    s.box(SURF.poured, 0x7d8188, 0, 0.16, half + 0.07, half * 2 + 0.3, 0.32, 0.22, { r: 0.05 });
    for (const x of [-half + 0.25, half - 0.25]) s.box(SURF.poured, 0x8a8e95, x, 1.35, half + 0.06, 0.6, 2.4, 0.2, { r: 0.04 });
    if (k % 2 === 0) for (let i = -1; i <= 1; i++) { // Doors to the machines underneath
      const x = i * 3.1; s.box(SURF.paint, shade(WHITE, 0.62), x, 1.35, half + 0.03, 2.3, 1.75, 0.07, { r: 0.02 }); for (let j = 0; j < 9; j++) s.box(SURF.satin, DARK, x - 0.45, 0.75 + j * 0.075, half + 0.075, 1.0, 0.03, 0.02, { r: 0.004 }); s.box(SURF.steel, STEEL, x + 0.9, 1.35, half + 0.09, 0.05, 0.3, 0.05, { r: 0.012 });
      s.box(SURF.wreck, YELLOW, x + 0.55, 1.86, half + 0.07, 0.4, 0.34, 0.012, { r: 0.004 }); for (const [a, b] of [[-1.05, 0.55], [1.05, 0.55], [-1.05, 2.15], [1.05, 2.15]]) s.rod(SURF.metal, STEEL, x + a, b, half + 0.075, 0.025, 0.025, { axis: 'z', seg: 6 });
    }
    for (let i = 0; i < 5; i++) { // Parapet: plates that lean in at the top, each on two posts
      const x = (i - 2) * PLATE, gate = k % 2 === 1 && i === 2; if (gate) continue; const w = 2.12, rail = plateHigh(i), low = rail < DECK.rail, bend = low ? 0.3 : 0.62;
      s.add(profile([[half - 0.02, y + 0.06], [half - 0.02, y + bend], [half - 0.14, y + rail], [half - 0.24, y + rail], [half - 0.17, y + bend - 0.02], [half - 0.17, y + 0.06]], w, { bevel: 0.015, round: 0.02 }), SURF.paint, shade(WHITE, 0.92), { x });
      if (low) { // The upper half is folded down on the outside
        s.add(profile([[half + 0.02, y + 0.4], [half + 0.2, y - 0.02], [half + 0.24, y], [half + 0.06, y + 0.44]], w - 0.1, { bevel: 0.008, round: 0.01 }), SURF.paint, shade(WHITE, 0.8), { x });
        for (const e of [-0.72, 0, 0.72]) s.rod(SURF.metal, STEEL, x + e, y + 0.43, half + 0.02, 0.022, 0.16, { axis: 'x', seg: 8 });
      } else s.box(SURF.paint, 0x2c5fb8, x, y + 0.34, half - 0.012, w - 0.04, 0.07, 0.012, { r: 0.004 }); s.box(SURF.rubber, 0x15171b, x, y + rail + 0.01, half - 0.19, w, 0.05, 0.13, { r: 0.02 });
      for (const e of [-0.8, 0.8]) { s.box(SURF.steel, 0x555d68, x + e, y + rail * 0.4, half - 0.24, 0.09, rail * 0.8, 0.14, { r: 0.015 }); s.box(SURF.steel, 0x555d68, x + e, y + 0.03, half - 0.33, 0.2, 0.05, 0.36, { r: 0.01 }); bolts(s, [[x + e - 0.06, y + 0.06, half - 0.42], [x + e + 0.06, y + 0.06, half - 0.42]], 'y', 0.014, STEEL); }
      if (i % 2 === 0) for (let j = 0; j < 3; j++) s.box(SURF.wreck, [0x4d5a3f, 0x59604a, 0x46523a][(i + j + k) % 3], x - 0.42 + j * 0.42, y + 0.16, half - 0.46, 0.36, 0.26, 0.2, { r: 0.012 });
    }
  });
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const w = 1.17; s.box(SURF.satin, [0x6b727c, 0x767d87, 0x646b75][(i * 5 + j * 3 + 90) % 3], i * 1.18, y + 0.0, j * 1.18, w, 0.03, w, { r: 0.008 }); if ((i + j) % 2 === 0) for (const e of [-0.5, 0.5]) s.rod(SURF.metal, 0x59616b, i * 1.18 + e, y + 0.017, j * 1.18 + e, 0.016, 0.008, { seg: 6 }); }
  for (const e of [-1, 1]) { // Stairs, with yellow edges and a wall on either side
    for (let i = 0; i < STAIR.steps - 1; i++) { const x = e * (half + (i + 0.5) * STAIR.run), h = y - (i + 1) * STAIR.rise; s.box(SURF.satin, 0x5c636d, x, h - 0.03, 0, STAIR.run + 0.03, 0.06, STAIR.half * 2, { r: 0.012 }); yellow(s, x + e * (STAIR.run / 2 - 0.02), h + 0.004, 0, 0.05, STAIR.half * 2 - 0.1); s.box(SURF.satin, DARK, x + e * STAIR.run * 0.45, h - STAIR.rise / 2 - 0.02, 0, 0.03, STAIR.rise, STAIR.half * 2 - 0.05); }
    yellow(s, e * (half - 0.06), y + 0.02, 0, 0.1, STAIR.half * 2 - 0.1);
    for (const q of [-1, 1]) { const z = q * (STAIR.half + 0.09), run = STAIR.steps * STAIR.run; s.add(profile([[half, 0], [half + run, 0], [half + run, 0.62], [half + run - 0.1, 0.78], [half + 0.1, y + 0.72], [half, y + 0.72]], 0.14, { bevel: 0.015, round: 0.03 }), SURF.poured, 0x80848b, { z: 0, x: 0, ...(e > 0 ? { ry: H } : { ry: -H }) }, 40);
      const p = (t: number, u: number): V3 => [e * (half + run * t), y * (1 - t) + 0.72 + u, z]; for (const t of [0.03, 0.35, 0.67, 0.98]) bar(s, SURF.steel, 0x555d68, p(t, 0), p(t, 0.25), 0.022, 0.022, 7); bar(s, SURF.steel, STEEL, p(0.0, 0.25), p(1, 0.25), 0.03, 0.03, 9); }
  }
}
/** The mast that carries Orison's messages. Four legs, braces, dishes, cables. The ring of light round it is a mesh of its own. */
export const MAST = { r: 0.44, top: 26, ring: 7.4 };
export function mast(s: Sculpt) {
  const y = DECK.y, w = (h: number) => MAST.r * (1 - 0.72 * (h - y) / (MAST.top - y)), C = 0x8f98a3; let h = y;
  s.box(SURF.poured, 0x787c83, 0, y + 0.12, 0, 1.3, 0.24, 1.3, { r: 0.04 }); for (const a of [-1, 1]) for (const b of [-1, 1]) { s.box(SURF.steel, STEEL, a * MAST.r, y + 0.27, b * MAST.r, 0.26, 0.05, 0.26, { r: 0.01 }); bolts(s, [[a * MAST.r - 0.08, y + 0.3, b * MAST.r - 0.08], [a * MAST.r + 0.08, y + 0.3, b * MAST.r + 0.08]], 'y', 0.02, STEEL); }
  for (let i = 0; h < MAST.top - 0.6; i++) {
    const n = Math.min(MAST.top, h + 1.05 + i * 0.05), a = w(h), b = w(n), P = (q: number, r: number, t: number): V3 => [[1, 1, -1, -1][q & 3] * r, t, [1, -1, -1, 1][q & 3] * r];
    for (let q = 0; q < 4; q++) { bar(s, SURF.wreck, C, P(q, a, h), P(q, b, n), 0.036, 0.036, h < 9 ? 7 : 5); bar(s, SURF.wreck, C, P(q, b, n), P(q + 1, b, n), 0.018, 0.018, 5); bar(s, SURF.wreck, C, i % 2 ? P(q, a, h) : P(q + 1, a, h), i % 2 ? P(q + 1, b, n) : P(q, b, n), 0.016, 0.016, 5); } h = n;
  }
  for (const [x, z] of [[-0.1, 0.06], [0.02, -0.08], [0.1, 0.1]]) bar(s, SURF.rubber, 0x15171b, [x, y + 0.2, z], [x * 0.4, MAST.top - 1, z * 0.4], 0.034, 0.02, 7);
  for (const [t, a, r] of [[11, 0.6, 0.75], [13.2, 2.5, 0.6], [15.4, 4.4, 0.85], [18, 1.6, 0.5], [20.4, 3.6, 0.6]]) { const x = Math.sin(a), z = Math.cos(a), k = w(t) + 0.35; bar(s, SURF.steel, STEEL, [x * w(t) * 0.7, t, z * w(t) * 0.7], [x * k, t, z * k], 0.03, 0.03, 6);
    s.add(new THREE.LatheGeometry([[0, 0], [r * 0.5, 0.04], [r * 0.9, 0.16], [r, 0.24], [r * 0.97, 0.26], [r * 0.5, 0.09], [0, 0.05]].map(([u, v]) => new THREE.Vector2(u, v)), 22), SURF.satin, 0xbfc6ce, new THREE.Matrix4().compose(new THREE.Vector3(x * k, t, z * k), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, 0.1, z).normalize()), new THREE.Vector3(1, 1, 1))); }
  s.ball(SURF.glow, hdr('#ff3b2a', 3), 0, MAST.top + 0.12, 0, 0.1); for (const q of [-1, 1]) s.ball(SURF.glow, hdr('#ff3b2a', 2), q * w(15) * 1.1, 15, 0, 0.055);
  // The cabinet where the courier plugs in, and what has been left beside it
  s.box(SURF.paint, shade(WHITE, 0.85), 0, y + 0.86, 0, 0.62, 1.2, 0.62, { r: 0.03 }); for (const e of [-1, 1]) { s.box(SURF.satin, 0x10141a, 0, y + 1.08, e * 0.315, 0.46, 0.34, 0.02, { r: 0.008 }); s.box(SURF.glow, hdr('#7fc0ff', 0.9), 0, y + 1.08, e * 0.327, 0.4, 0.27, 0.006); for (let i = 0; i < 5; i++) s.box(SURF.satin, 0x0b2447, -0.05 + (i % 2) * 0.03, y + 1.18 - i * 0.05, e * 0.332, 0.26 - (i % 3) * 0.05, 0.018, 0.004); s.box(SURF.glow, hdr('#5dffb0', 1.8), 0.2, y + 0.78, e * 0.318, 0.05, 0.05, 0.012); }
}
/** One tenth of the ring round the mast. */
export function ringPart(): THREE.BufferGeometry { return new THREE.TorusGeometry(1.5, 0.075, 8, 8, (TAU / 10) * 0.86).rotateX(-Math.PI / 2); }

// ---- Gates ------------------------------------------------------------------------------------------
export const yawOf = (d: DoorSpot) => Math.atan2(-d.dx, -d.dz);
/** Frame, lintel and tunnel of one door, seen from the middle of the bowl. */
export function gate(s: Sculpt, d: DoorSpot) {
  const w = DOOR.w / 2, h = DOOR.h;
  inside(s, { x: d.x, y: 0, z: d.z, ry: yawOf(d) }, () => {
    for (const e of [-1, 1]) {
      s.add(profile([[-0.5, 0], [0.34, 0], [0.34, 0.5], [0.2, 0.7], [0.2, h + 0.7], [-0.5, h + 0.7]], 0.4, { bevel: 0.03, round: 0.04 }), SURF.steel, 0x565e69, { x: e * (w + 0.12) });
      for (let i = 0; i < 6; i++) s.box(SURF.wreck, i % 2 ? 0x17181b : YELLOW, e * (w + 0.12), 0.95 + i * 0.52, 0.212, 0.3, 0.5, 0.012, { r: 0.004 });
      s.box(SURF.satin, DARK, e * (w - 0.05), h / 2, -0.2, 0.12, h, 0.2, { r: 0.01 }); bolts(s, [0.8, 1.6, 2.4, 3.2, 4].map((y): V3 => [e * (w + 0.12), y, 0.23]), 'z', 0.035, STEEL);
      s.box(SURF.steel, 0x3b424b, e * (w + 0.12), h + 0.98, 0.14, 0.34, 0.3, 0.34, { r: 0.03 }); // Foot of the warning lamp
    }
    s.box(SURF.steel, 0x565e69, 0, h + 0.36, 0, DOOR.w + 0.64, 0.72, 0.5, { r: 0.04 }); s.box(SURF.steel, 0x454c56, 0, h + 0.78, 0.16, DOOR.w + 0.9, 0.12, 0.9, { r: 0.03, rx: 0.12 });
    for (const x of [-2, 2]) { s.box(SURF.paint, shade(WHITE, 0.8), x, h + 0.36, 0.27, 0.9, 0.44, 0.04, { r: 0.01 }); for (let i = 0; i < 4; i++) s.box(SURF.satin, DARK, x, h + 0.24 + i * 0.08, 0.294, 0.7, 0.025, 0.01); }
    for (let i = 0; i < 4; i++) { const z = -1.2 - i * 2; // Ribs, and a line of light on either side of the ceiling
      for (const e of [-1, 1]) s.box(SURF.steel, 0x4b525c, e * (w - 0.07), h / 2, z, 0.14, h, 0.24, { r: 0.02 }); s.box(SURF.steel, 0x4b525c, 0, h - 0.07, z, DOOR.w, 0.14, 0.24, { r: 0.02 }); }
    for (const e of [-1, 1]) { s.box(SURF.satin, DARK, e * 1.5, h - 0.06, -4, 0.24, 0.12, 7, { r: 0.02 }); s.box(SURF.glow, hdr('#d4e6ff', 2.6), e * 1.5, h - 0.13, -4, 0.13, 0.03, 6.7); s.rod(SURF.wreck, 0x8a4b36, e * (w - 0.18), 3.1, -4, 0.07, 7.6, { axis: 'z', seg: 10 }); }
    const z = -DOOR.deep + 0.05; s.box(SURF.paint, shade(WHITE, 0.7), 0, 1.25, z, 1.7, 2.5, 0.08, { r: 0.02 }); s.box(SURF.steel, STEEL, 0.6, 1.2, z + 0.07, 0.05, 0.4, 0.06, { r: 0.012 }); lettering(s, `P-${String(d.no).padStart(2, '0')}`, 0.42, 0x24427c, { x: 0, y: 3.1, z: z + 0.02 });
  });
}
/** The door itself: eight slats that slide up behind the lintel. Its middle is on the ground, in the opening. */
export function shutter(): THREE.BufferGeometry {
  const s = new Sculpt(), n = 8, h = DOOR.h / n; s.plain = true;
  for (let i = 0; i < n; i++) { const y = (i + 0.5) * h; s.add(profile([[-0.05, y - h / 2 + 0.005], [0.03, y - h / 2 + 0.005], [0.07, y - h * 0.25], [0.07, y + h * 0.25], [0.03, y + h / 2 - 0.005], [-0.05, y + h / 2 - 0.005]], DOOR.w - 0.12, { bevel: 0.012, round: 0.012 }), old(0.16), i === 0 ? 0x24262b : i === 3 || i === 4 ? 0x2a5fc4 : shade(WHITE, 0.95)); for (const e of [-1, 1]) s.box(SURF.metal, STEEL, e * 2.3, y, 0.075, 0.1, 0.1, 0.02); }
  for (let i = 0; i < 11; i++) s.box(SURF.wreck, i % 2 ? 0x17181b : YELLOW, -2.2 + i * 0.44, 0.09, 0.076, 0.42, 0.14, 0.012, { r: 0.003 }); s.box(SURF.rubber, 0x101114, 0, 0.02, 0, DOOR.w - 0.12, 0.05, 0.14, { r: 0.01 });
  s.bake(); return s.merge();
}

// ---- On the field -----------------------------------------------------------------------------------
/** A wall that has been shot at for years: broken along the top, pocked, with steel showing. 3.6 wide, 2.3 high, 0.5 deep. */
export function testWall(s: Sculpt, x: number, z: number, turned: boolean, seed: number) {
  const r = seeded(seed), w = 1.8, pts: [number, number][] = [[-w, 0], [w, 0]]; for (let i = 0; i <= 9; i++) pts.push([w - (i / 9) * w * 2, 2.3 - r() ** 2 * 0.55 - (i > 0 && i < 9 && r() < 0.25 ? 0.2 : 0)]);
  stand(s, x, z, turned ? Math.PI / 2 : 0, () => {
    s.add(profile(pts, 0.42, { front: true, bevel: 0.03, round: 0.03 }), SURF.poured, [PALE, 0x8e9399, 0xa8a69f][seed % 3]); s.box(SURF.poured, 0x74787f, 0, 0.12, 0, 3.7, 0.24, 0.62, { r: 0.04 });
    for (const e of [-1, 1]) { s.add(new THREE.RingGeometry(0.62, 0.72, 40), SURF.satin, 0x9c2b22, { y: 1.28, z: e * 0.213, ry: e < 0 ? Math.PI : 0 }); s.add(new THREE.RingGeometry(0.26, 0.34, 28), SURF.satin, 0x9c2b22, { y: 1.28, z: e * 0.213, ry: e < 0 ? Math.PI : 0 });
      for (let i = 0; i < 20; i++) { const a = r() * TAU, q = r() ** 0.6 * 1.05, d = 0.03 + r() * 0.06, px = Math.sin(a) * q * 1.4, py = Math.min(1.75, Math.max(0.4, 1.25 + Math.cos(a) * q)); s.add(new THREE.CircleGeometry(d * 1.7, 9), SURF.rock, 0xb9b6ad, { x: px, y: py, z: e * 0.2125, ry: e < 0 ? Math.PI : 0 }); s.add(new THREE.CircleGeometry(d, 8), SURF.rock, 0x35363a, { x: px + 0.004, y: py, z: e * 0.2145, ry: e < 0 ? Math.PI : 0 }); } }
    for (let i = 0; i < 6; i++) { const px = -1.5 + r() * 3, h = 2.0 + r() * 0.2; bar(s, SURF.wreck, 0x7a4a33, [px, h - 0.4, (r() - 0.5) * 0.2], [px + (r() - 0.5) * 0.3, h + 0.35 + r() * 0.35, (r() - 0.5) * 0.4], 0.011, 0.011, 5); }
    for (let i = 0; i < 9; i++) { const k = 0.05 + r() * 0.13; s.box(SURF.rock, PALE, (r() - 0.5) * 3.6, k * 0.3, (r() < 0.5 ? -1 : 1) * (0.42 + r() * 0.5), k * 1.6, k, k * 1.2, { r: k * 0.2, ry: r() * 3, rz: r() } as never); }
  });
}
/** A steel figure on a stand, the kind guards learn on. */
export function target(s: Sculpt, x: number, z: number, ry: number, seed: number) {
  const r = seeded(seed); stand(s, x, z, ry, () => {
    s.box(SURF.wreck, 0x4c535c, 0, 0.05, 0, 0.7, 0.1, 0.5, { r: 0.02 }); bar(s, SURF.wreck, 0x4c535c, [0, 0.08, -0.04], [0, 0.95, -0.04], 0.03, 0.03, 8);
    s.add(profile([[-0.19, 0.62], [0.19, 0.62], [0.24, 1.2], [0.23, 1.42], [0.1, 1.5], [0.11, 1.62], [0.08, 1.76], [-0.08, 1.76], [-0.11, 1.62], [-0.1, 1.5], [-0.23, 1.42], [-0.24, 1.2]], 0.022, { front: true, bevel: 0.004, round: 0.03 }), SURF.wreck, seed % 2 ? 0xc9bda6 : 0xb4532f);
    s.add(new THREE.CircleGeometry(0.1, 20), SURF.satin, 0x1c1d20, { y: 1.22, z: 0.0135 }); s.add(new THREE.RingGeometry(0.14, 0.17, 24), SURF.satin, 0x1c1d20, { y: 1.22, z: 0.0135 });
    for (let i = 0; i < 9; i++) s.add(new THREE.CircleGeometry(0.013 + r() * 0.008, 7), SURF.metal, 0xb8bcc2, { x: (r() - 0.5) * 0.34, y: 0.72 + r() * 0.62, z: 0.0145 });
  });
}
/** Lamps on the edge of the wall, turned to the middle. Returns where their light starts. */
export function flood(s: Sculpt, x: number, y: number, z: number): V3 {
  const a = Math.atan2(-x, -z); inside(s, { x, y, z, ry: a }, () => {
    for (const e of [-0.9, 0.9]) bar(s, SURF.steel, 0x545c67, [e, 0, 0], [e, 2.6, 0.1], 0.07, 0.06, 8); for (const h of [1.5, 2.45]) bar(s, SURF.steel, 0x545c67, [-1.3, h, 0.1], [1.3, h, 0.1], 0.045, 0.045, 7);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) inside(s, { x: -0.92 + i * 0.92, y: 1.5 + j * 0.95, z: 0.3, rx: 0.42 }, () => { s.box(SURF.satin, 0x2b3038, 0, 0, 0, 0.78, 0.66, 0.24, { r: 0.05 }); s.box(SURF.glow, hdr('#e6f0ff', 5), 0, 0, 0.125, 0.64, 0.52, 0.012); for (let q = 0; q < 4; q++) s.box(SURF.satin, 0x1b1f25, 0, -0.21 + q * 0.14, -0.15, 0.6, 0.03, 0.09); });
  });
  return [x + Math.sin(a) * 1.2, y + 2, z + Math.cos(a) * 1.2];
}
/** Cables from the foot of the mast over the platform and away across the field. */
export function cables(s: Sculpt) { for (const [a, b] of [[-3.2, 5.9], [3.4, 5.9]]) hang(s, SURF.rubber, 0x14161a, [a, 0.05, b - 0.3], [a * 3.4, 0.05, 27], 0, 0.05, 14, 6); }
/** Free places on the field for small things. */
export const spare = (x: number, z: number) => within(x, z, 1.5) && Math.max(Math.abs(x), Math.abs(z)) > DECK.half + 1 && !(Math.abs(z) < 2.4 && Math.abs(x) < FOOT + 2);
