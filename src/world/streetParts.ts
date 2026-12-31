import * as THREE from 'three';
import type { Batcher } from './Batcher';
import type { Breakables } from './breakables';
import { cooler } from './buildings';
import type { Lamp, LightPool } from './LightPool';
import { DETAIL } from './detail';
import { hdr, type Materials } from './materials';
import { pick, seeded } from './random';
import { SURF, Sculpt, grid, place, tube, type Ring, type Surf, type V3 } from './sculpt';
import type { PrintAtlas, Sign, SignAtlas } from './signs';
import { JP, LATIN, canvas, texture } from './textures';
import { MAHOGANY, OILED_RED, OILED_WALNUT, OLD_WOOD, PLANED } from './timber';

/**
 * What people leave in streets, on walls and on roofs. Everything on a wall is drawn with the wall at z 0
 * and +z coming out of it; `against` turns it to the wall it hangs on.
 */
type RGB = THREE.ColorRepresentation;

/** Smooth cast concrete: rough, but without the pits of SURF.concrete, which look like foam up close. */
export const CAST: Surf = [0.86, 0, 0, 0.5];

/** Draws with its own origin, then puts the old one back. */
export function against(s: Sculpt, x: number, y: number, z: number, ry: number, f: () => void) {
  const old = s.base, own = place({ x, y, z, ry }); s.base = old ? old.clone().multiply(own) : own; f(); s.base = old;
}

/** Paints the part that was added last, point by point: `f` gets the place and says how dark it is, or a colour to blend in. */
export function stain(s: Sculpt, f: (x: number, y: number, z: number) => { k?: number; mix?: RGB; by?: number }) {
  const g = (s as unknown as { parts: THREE.BufferGeometry[] }).parts.at(-1)!, p = g.attributes.position, c = g.attributes.color, a = new THREE.Color(), b = new THREE.Color(), inv = s.base?.clone().invert(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); if (inv) v.applyMatrix4(inv); const o = f(v.x, v.y, v.z);
    a.setRGB(c.getX(i), c.getY(i), c.getZ(i)); if (o.mix !== undefined) a.lerp(b.set(o.mix), Math.min(1, Math.max(0, o.by ?? 0.5))); a.multiplyScalar(o.k ?? 1); c.setXYZ(i, a.r, a.g, a.b);
  }
}

// ---- Steam --------------------------------------------------------------------

export interface Vent { x: number; y: number; z: number; wide: number; tall: number; color: RGB; thick?: number; n?: number; speed?: number; lean?: [number, number] }

/** Puffs that rise, spread and thin out: pots, manholes, vents. One draw call for a whole map. Its colour is the light it stands in. */
export class Steam {
  readonly mesh: THREE.Mesh;
  private time = { value: 0 };

  constructor(list: Vent[]) {
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1), at: number[] = [], size: number[] = [], color: number[] = [], lean: number[] = [], c = new THREE.Color(), box = new THREE.Box3();
    g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    for (const v of list) {
      const n = v.n ?? 6; c.set(v.color); box.expandByPoint(new THREE.Vector3(v.x, v.y, v.z));
      for (let i = 0; i < n; i++) { at.push(v.x, v.y, v.z, i / n + (v.x * 0.37 + v.z * 0.61) % 1); size.push(v.wide, v.tall, v.speed ?? 0.16, v.thick ?? 0.3); color.push(c.r, c.g, c.b); lean.push(...(v.lean ?? [0.25, 0])); }
    }
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(size), 4)); g.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(color), 3)); g.setAttribute('aLean', new THREE.InstancedBufferAttribute(new Float32Array(lean), 2));
    g.instanceCount = at.length / 4; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 6;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      // Half light, half veil: steam brightens what is dark behind it and hardly hides what is bright
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTime: this.time },
      vertexShader: /* glsl */`
        attribute vec4 aAt, aSize; attribute vec3 aColor; attribute vec2 aLean; uniform float uTime; varying vec2 vUv; varying vec3 vC; varying vec3 vK; varying float vUp;
        void main() {
          float life = fract(uTime * aSize.z + aAt.w), seed = fract(aAt.w * 7.31) * 6.28, up = 1.0 - pow(1.0 - life, 1.6), size = aSize.x * (0.55 + 1.5 * life), a = seed + life * (fract(seed) - 0.5) * 1.6, c = cos(a), s = sin(a);
          vec3 p = aAt.xyz + vec3(aLean.x * life * life + 0.12 * aSize.x * sin(seed + uTime * 0.7), aSize.y * up, aLean.y * life * life + 0.12 * aSize.x * cos(seed * 1.7 + uTime * 0.6));
          vec4 mv = modelViewMatrix * vec4(p, 1.0); mv.xy += mat2(c, s, -s, c) * position.xy * size; vUv = position.xy; vC = aColor;
          vUp = (inverse(viewMatrix) * mv).y - (modelMatrix * vec4(aAt.xyz, 1.0)).y;
          vK = vec3(seed * 3.0, life, aSize.w * smoothstep(0.0, 0.12, life) * pow(1.0 - life, 1.3) * smoothstep(0.7, 2.6, -mv.z) * (1.0 - smoothstep(40.0, 80.0, -mv.z)));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vUv; varying vec3 vC, vK; varying float vUp;
        float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 q = vUv * 3.4 + vK.x; q += (n(q * 1.3 + vK.y * 2.0) - 0.5) * 1.3; float f = n(q) * 0.6 + n(q * 2.3 + 3.1) * 0.28 + n(q * 5.1) * 0.12, d = length(vUv) * 2.0;
          float a = smoothstep(0.18, 0.92, f + 0.20 - d * 0.34) * pow(1.0 - smoothstep(0.1, 1.0, d), 1.3) * min(1.0, vK.z * 2.4) * smoothstep(0.0, 0.22, vUp); if (a < 0.003) discard;
          gl_FragColor = vec4(vC * (0.6 + 0.8 * f) * a, a * 0.42);
        }`,
    }));
    this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 3;
  }

  update(time: number) { this.time.value = time; }
}

// ---- Lamps that warn aircraft ----------------------------------------------------

/** Red lamps on masts and cranes that swell and fade, each in its own time. One draw call, and never smaller than a dot. */
export class Beacons {
  readonly object: THREE.Points;
  private time = { value: 0 };
  constructor(at: [x: number, y: number, z: number, size?: number][], color: RGB = '#ff2a22') {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap(([x, y, z]) => [x, y, z]), 3)); g.setAttribute('aSize', new THREE.Float32BufferAttribute(at.map((a) => a[3] ?? 1), 1));
    this.object = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: this.time, uC: { value: new THREE.Color(color) } },
      vertexShader: 'attribute float aSize; uniform float uTime; varying float vK; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); float p = fract(uTime * 0.42 + fract(position.x * 0.137 + position.z * 0.073)); vK = 0.10 + smoothstep(0.0, 0.12, p) * (1.0 - smoothstep(0.30, 0.75, p)); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(1900.0 * aSize / -mv.z, 6.0, 90.0); }',
      fragmentShader: 'uniform vec3 uC; varying float vK; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float core = 1.0 - smoothstep(0.08, 0.20, d); gl_FragColor = vec4((uC * pow(1.0 - d, 2.6) * 0.8 + vec3(1.6, 0.7, 0.5) * core) * vK, 1.0); }',
    }));
  }
  update(time: number) { this.time.value = time; }
}

// ---- Print ---------------------------------------------------------------------

type G = CanvasRenderingContext2D;
const words = (g: G, t: string, x: number, y: number, size: number, color: string, weight = 800, align: CanvasTextAlign = 'center', font = JP, max?: number) => { g.font = `${weight} ${size}px ${font}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(t, x, y, max); };
/** Creases, damp and torn corners, so paper looks as if it has been outside. */
const weather = (g: G, w: number, h: number, seed: number, k = 1) => {
  const r = seeded(seed);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '20,18,22' : '230,225,215'},${r() * 0.11 * k})`; g.fillRect(r() * w, r() * h, 2 + r() * w * 0.4, 1 + r() * h * 0.12); }
  for (let i = 0; i < 5; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.14 * k})`; g.lineWidth = 1; g.beginPath(); g.moveTo(r() * w, 0); g.lineTo(r() * w, h); g.stroke(); }
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 6 * k; i++) { const x = r() < 0.5 ? 0 : w, y = r() * h, q = 3 + r() * 14; g.beginPath(); g.moveTo(x, y - q); g.lineTo(x + (x ? -q : q) * 0.8, y + r() * 5); g.lineTo(x, y + q); g.fill(); } g.globalCompositeOperation = 'source-over';
};

/** Every printed thing in the city. */
export function prints(p: PrintAtlas) {
  const slip = (t: string, i: number) => p.draw(44, 210, '#fff', (g) => { g.fillStyle = ['#e9dfc6', '#efe6d2', '#e3d5b4'][i % 3]; g.fillRect(0, 0, 44, 210); g.fillStyle = '#a4262a'; g.fillRect(4, 4, 36, 2); g.fillRect(4, 204, 36, 2); const c = [...t], q = Math.min(32, 176 / c.length); c.forEach((e, k) => words(g, e === 'ー' ? '｜' : e, 22, 20 + q * (k + 0.5), q * 0.92, k > c.length - 2 && /円/.test(t) ? '#a4262a' : '#241a18')); });
  const poster = (seed: number, f: (g: G) => void) => p.draw(220, 310, '#fff', (g) => { f(g); weather(g, 220, 310, seed); });
  const notice = (big: string, small: string, bg: string, ink: string, w = 260, h = 110) => p.draw(w, h, '#fff', (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = ink; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10); words(g, big, w / 2, h * 0.42, 40, ink, 800, 'center', JP, w - 26); words(g, small, w / 2, h * 0.76, 17, ink, 700, 'center', LATIN, w - 26); weather(g, w, h, big.length * 7, 0.6); });
  const fox = (g: G, x: number, y: number, k: number, c: string) => { g.fillStyle = c; g.beginPath(); for (const [i, [a, b]] of [[-1, -1.1], [-0.42, -0.5], [0.42, -0.5], [1, -1.1], [0.86, 0.1], [0, 1.1], [-0.86, 0.1]].entries()) if (i) g.lineTo(x + a * k, y + b * k); else g.moveTo(x + a * k, y + b * k); g.fill(); };
  return {
    slips: ['醤油ラーメン', '味噌ラーメン', '塩ラーメン', '餃子', '替玉', '煮卵', 'チャーシュー', '瓶ビール', '冷奴', 'ライス', '辛味噌', '焼き飯'].map(slip),
    posters: [
      poster(1, (g) => { const f = g.createLinearGradient(0, 0, 0, 310); f.addColorStop(0, '#1b1540'); f.addColorStop(0.6, '#7a3a78'); f.addColorStop(1, '#e8935a'); g.fillStyle = f; g.fillRect(0, 0, 220, 310); g.fillStyle = '#dfe4f4'; for (const [x, y, w] of [[20, 200, 90], [70, 170, 120], [140, 205, 90]]) { g.beginPath(); g.moveTo(x - w / 2, 250); g.lineTo(x, y); g.lineTo(x + w / 2, 250); g.fill(); } g.fillStyle = '#120f22'; g.fillRect(0, 246, 220, 64); g.fillStyle = '#f3c25a'; for (let i = 0; i < 9; i++) g.fillRect(12 + i * 23, 252, 15, 9); words(g, '夜行', 110, 62, 74, '#f7ead0', 900); words(g, 'NIGHTLINE', 110, 116, 30, '#f7ead0', 700, 'center', LATIN); words(g, '北へ、毎晩 23:40', 110, 286, 19, '#f3c25a', 700); }),
      poster(2, (g) => { g.fillStyle = '#e6e2d6'; g.fillRect(0, 0, 220, 310); words(g, '探しています', 110, 34, 32, '#b01f24', 900); const f = g.createLinearGradient(0, 60, 0, 220); f.addColorStop(0, '#6f7580'); f.addColorStop(1, '#a2a6ab'); g.fillStyle = f; g.fillRect(40, 60, 140, 160); g.fillStyle = '#2a2c33'; g.beginPath(); g.ellipse(110, 125, 28, 36, 0, 0, 7); g.fill(); g.fillRect(100, 150, 20, 26); g.beginPath(); g.ellipse(110, 220, 58, 46, 0, Math.PI, 0); g.fill(); g.fillStyle = '#c9b8aa'; g.beginPath(); g.ellipse(110, 130, 20, 27, 0, 0, 7); g.fill(); g.fillStyle = '#2a2c33'; g.fillRect(88, 100, 44, 14); g.fillStyle = '#3a3535'; for (let i = 0; i < 4; i++) g.fillRect(28, 236 + i * 15, 164 - (i % 2) * 40, 5); for (let i = 0; i < 9; i++) g.fillRect(10 + i * 23, 296, 1.5, 14); }),
      poster(3, (g) => { g.fillStyle = '#121318'; g.fillRect(0, 0, 220, 310); g.fillStyle = '#e8303f'; g.beginPath(); g.arc(110, 128, 78, 0, 7); g.fill(); g.fillStyle = '#121318'; for (let i = 0; i < 8; i++) g.fillRect(20, 92 + i * 13, 180, 2 + i * 0.9); words(g, '霧', 110, 122, 92, '#f2ede2', 900); words(g, 'KIRI', 110, 238, 58, '#f2ede2', 700, 'center', LATIN); words(g, '地下 LIVE 26:00', 110, 282, 20, '#e8303f', 800); }),
      poster(4, (g) => { g.fillStyle = '#f4f6fa'; g.fillRect(0, 0, 220, 310); g.fillStyle = '#1f55c8'; g.fillRect(0, 0, 220, 112); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { g.globalAlpha = 0.9 - i * 0.2; g.beginPath(); g.arc(168, 56, 8 + i * 11, 0, 7); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); } g.globalAlpha = 1; words(g, 'ORISON', 16, 56, 34, '#fff', 700, 'left', LATIN); words(g, '停電のお知らせ', 110, 146, 27, '#16264a', 800); words(g, '23:59', 110, 200, 60, '#1f55c8', 700, 'center', LATIN); g.fillStyle = '#7a8398'; for (let i = 0; i < 4; i++) g.fillRect(24, 244 + i * 13, 172 - i * 22, 4); g.save(); g.translate(110, 160); g.rotate(-0.25); words(g, '嘘', 0, 40, 170, 'rgba(200,24,34,.82)', 900); g.restore(); }),
      poster(5, (g) => { g.fillStyle = '#e7b52a'; g.fillRect(0, 0, 220, 310); words(g, '特売', 110, 72, 92, '#c01f22', 900); g.fillStyle = '#c01f22'; g.fillRect(0, 136, 220, 78); words(g, '電池 三割引', 110, 175, 36, '#fff3d0', 900, 'center', JP, 200); words(g, '電子部品', 110, 250, 40, '#231a12', 800); words(g, '9区 南口', 110, 288, 20, '#231a12', 700); }),
    ],
    staff: notice('関係者以外立入禁止', 'STAFF ONLY', '#e8e6de', '#b3201f', 300), bikes: notice('駐輪禁止', 'NO BICYCLES', '#e9b22a', '#1b1917'), dump: notice('ゴミ捨て禁止', 'NO DUMPING', '#e8e6de', '#1c3f86'), power: notice('高電圧 危険', 'HIGH VOLTAGE', '#e9b22a', '#1b1917'),
    noren: p.draw(700, 170, '#fff', (g) => { const f = g.createLinearGradient(0, 0, 0, 170); f.addColorStop(0, '#6d1218'); f.addColorStop(0.3, '#97191f'); f.addColorStop(1, '#7c141a'); g.fillStyle = f; g.fillRect(0, 0, 700, 170); fox(g, 70, 88, 40, '#eadfc8'); ['き', 'つ', 'ね'].forEach((t, i) => words(g, t, 210 + i * 140, 90, 96, '#eadfc8', 900)); fox(g, 630, 88, 40, '#eadfc8'); g.fillStyle = 'rgba(40,4,8,.35)'; for (let i = 0; i < 700; i += 4) g.fillRect(i, 0, 1, 170); g.clearRect(139, 40, 3, 130); g.clearRect(279, 40, 3, 130); g.clearRect(419, 40, 3, 130); g.clearRect(559, 40, 3, 130); g.fillStyle = 'rgba(20,4,6,.45)'; g.fillRect(0, 158, 700, 12); }),
    indigo: p.draw(330, 150, '#fff', (g) => { g.fillStyle = '#1b2747'; g.fillRect(0, 0, 330, 150); ['居', '酒', '屋'].forEach((t, i) => words(g, t, 56 + i * 110, 78, 76, '#d9d3c4', 900)); g.fillStyle = 'rgba(0,0,10,.3)'; for (let i = 0; i < 330; i += 4) g.fillRect(i, 0, 1, 150); g.clearRect(109, 36, 3, 114); g.clearRect(219, 36, 3, 114); }),
    board: p.draw(150, 230, '#fff', (g) => { g.fillStyle = '#16221c'; g.fillRect(0, 0, 150, 230); g.strokeStyle = '#6a4526'; g.lineWidth = 12; g.strokeRect(6, 6, 138, 218); words(g, '本日', 75, 42, 32, '#f2efe4', 700); words(g, '味噌', 75, 88, 38, '#f1c84f', 800); words(g, 'ラーメン', 75, 126, 28, '#f2efe4', 700); words(g, '＋餃子', 75, 162, 24, '#e78f8a', 700); g.fillStyle = 'rgba(240,240,230,.35)'; g.fillRect(28, 188, 94, 3); g.fillRect(28, 200, 70, 3); }),
    flyer: p.draw(90, 120, '#fff', (g) => { g.fillStyle = '#cfcabd'; g.fillRect(0, 0, 90, 120); g.fillStyle = '#8b2a35'; g.fillRect(6, 6, 78, 40); words(g, '夜市', 45, 27, 28, '#efe9da', 900); g.fillStyle = '#55504a'; for (let i = 0; i < 6; i++) g.fillRect(10, 56 + i * 9, 68 - (i % 3) * 14, 3); weather(g, 90, 120, 8, 2); }),
  };
}
export type Prints = ReturnType<typeof prints>;

/** Hanging cloth or loose paper: a printed panel with waves in it. `amp` is their depth in metres, `pin` where it is held (1 top, 0 everywhere loose). */
export function sheet(b: Batcher, mat: THREE.Material, s: Sign, x: number, y: number, z: number, w: number, h: number, o: { ry?: number; rx?: number; rz?: number; amp?: number; seed?: number; nx?: number; ny?: number; color?: RGB } = {}) {
  const g = new THREE.PlaneGeometry(w, h, o.nx ?? 14, o.ny ?? 5), p = g.attributes.position, uv = g.attributes.uv as THREE.BufferAttribute, [u0, v0, u1, v1] = s.region, q = o.seed ?? 0;
  for (let i = 0; i < p.count; i++) { const down = 1 - uv.getY(i); p.setZ(i, (o.amp ?? 0.04) * down * (Math.sin(p.getX(i) * 9 + q) + 0.5 * Math.sin(p.getX(i) * 21 + q * 2 + down * 2))); uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i)); }
  g.computeVertexNormals(); b.geo(mat, g, x, y, z, { ry: o.ry, rx: o.rx, rz: o.rz, color: o.color });
}

// ---- Things on walls -------------------------------------------------------------

/** Lamp in a wire cage over a door. Its mouth is 0.2 in front of the wall. */
export function cageLamp(s: Sculpt, color: string, k = 3) {
  s.rod(SURF.metal, 0x3c4048, 0, 0, 0.03, 0.085, 0.06, { axis: 'z', seg: 14 }); s.limb(SURF.metal, 0x3c4048, [0, 0, 0.05], [0, 0.02, 0.2], [[0, 0.02, 0.02], [1, 0.02, 0.02]], { seg: 6, smooth: 1 });
  s.rod(SURF.metal, 0x4d525c, 0, 0.0, 0.2, 0.15, 0.09, { top: 0.05, seg: 18 }); s.ball(SURF.glow, hdr(color, k), 0, -0.07, 0.2, 0.055, 0.075, 0.055, 10);
  for (let i = 0; i < 4; i++) { const a = i * 1.571; s.box(SURF.metal, 0x2a2d33, Math.cos(a) * 0.075, -0.1, 0.2 + Math.sin(a) * 0.075, 0.008, 0.16, 0.008); } s.add(new THREE.TorusGeometry(0.075, 0.006, 4, 14).rotateX(Math.PI / 2), SURF.metal, 0x2a2d33, { y: -0.12, z: 0.2 }); s.box(SURF.metal, 0x2a2d33, 0, -0.18, 0.2, 0.15, 0.008, 0.008);
}

/** Steel service door in its frame, 1 by 2.1 m, worn where people push and kick it. */
export function serviceDoor(s: Sculpt, color: RGB, seed = 1) {
  const r = seeded(seed), c = new THREE.Color(color), cut = (n: number) => c.clone().multiplyScalar(n);
  for (const e of [-1, 1]) s.box(SURF.satin, 0x2b2e35, e * 0.55, 1.08, 0.05, 0.1, 2.2, 0.14, { r: 0.012 }); s.box(SURF.satin, 0x2b2e35, 0, 2.2, 0.05, 1.2, 0.1, 0.14, { r: 0.012 });
  s.add(new THREE.BoxGeometry(1.0, 2.13, 0.05, 6, 14, 1), SURF.armour, c, { y: 1.08, z: 0.045 }); stain(s, (x, y) => ({ k: 1 - 0.35 * Math.max(0, 1 - y / 0.7) - 0.18 * Math.abs(Math.sin(x * 31 + y * 7)), mix: 0x5a2d16, by: 0.7 * Math.max(0, 1 - y / 0.35) * Math.abs(Math.sin(x * 19 + 1)) }));
  for (const y of [0.62, 1.55]) s.box(SURF.armour, cut(0.86), 0, y, 0.074, 0.78, y > 1 ? 0.84 : 0.66, 0.012, { r: 0.005 });
  s.box(SURF.metal, 0x8a8f98, 0, 0.16, 0.08, 0.9, 0.24, 0.008, { r: 0.002 }); for (const x of [-0.42, 0.42]) for (const y of [0.07, 0.25]) s.rod(SURF.metal, 0xb0b5bd, x, y, 0.086, 0.008, 0.006, { axis: 'z', seg: 6 });
  s.box(SURF.chrome, 0xb9bec6, 0.4, 1.06, 0.08, 0.06, 0.24, 0.016, { r: 0.006 }); s.rod(SURF.chrome, 0xb9bec6, 0.4, 1.12, 0.11, 0.014, 0.06, { axis: 'z', seg: 8 }); s.box(SURF.chrome, 0xb9bec6, 0.33, 1.12, 0.14, 0.17, 0.024, 0.024, { r: 0.01 }); s.rod(SURF.rubber, 0x0b0b0c, 0.4, 1.0, 0.09, 0.012, 0.004, { axis: 'z', seg: 8 });
  for (const y of [0.35, 1.08, 1.8]) s.rod(SURF.metal, 0x6b7079, -0.49, y, 0.085, 0.014, 0.13, { seg: 8 });
  s.box(SURF.metal, 0x74797f, 0.12, 2.06, 0.1, 0.34, 0.06, 0.05, { r: 0.01 }); s.box(SURF.metal, 0x74797f, -0.02, 2.1, 0.13, 0.3, 0.02, 0.03, { rz: 0.06 });
  s.box(CAST, 0x5d5c5e, 0, 0.03, 0.22, 1.3, 0.09, 0.36, { r: 0.02 }); for (let i = 0; i < 3; i++) s.box(SURF.satin, pick(r, [0xc9a23a, 0x3f7f8a, 0xb0352f, 0xd8d5ca]), -0.3 + r() * 0.5, 1.3 + r() * 0.4, 0.082, 0.05 + r() * 0.06, 0.05 + r() * 0.05, 0.002, { rz: r() - 0.5 });
}

/** Electricity meters on a board, with the pipes that feed them. */
export function meterBoard(s: Sculpt, seed = 1) {
  const r = seeded(seed); s.box(OLD_WOOD, 0x4a4038, 0, 1.55, 0.03, 1.3, 1.02, 0.05, { r: 0.008 });
  for (let i = 0; i < 6; i++) {
    const x = -0.42 + (i % 3) * 0.42, y = 1.32 + Math.floor(i / 3) * 0.47; s.box(SURF.satin, 0x80838a, x, y, 0.1, 0.24, 0.32, 0.1, { r: 0.02 }); s.rod(SURF.metal, 0x9da2aa, x, y + 0.045, 0.16, 0.088, 0.05, { axis: 'z', seg: 18 }); s.rod(SURF.satin, 0xdcd8c8, x, y + 0.045, 0.186, 0.076, 0.006, { axis: 'z', seg: 18 }); s.rod(SURF.glass, 0x222831, x, y + 0.045, 0.19, 0.078, 0.004, { axis: 'z', seg: 18 });
    s.box(SURF.satin, 0x1c1d20, x, y + 0.055, 0.193, 0.09, 0.02, 0.003); s.box(SURF.glow, hdr(r() < 0.3 ? '#ff4030' : '#59ff9a', 1.6), x + 0.07, y - 0.1, 0.152, 0.012, 0.012, 0.006); s.box(SURF.satin, 0xd8d5ca, x - 0.02, y - 0.1, 0.152, 0.09, 0.035, 0.003);
    s.rod(SURF.metal, 0x6b7079, x, y - 0.26, 0.08, 0.016, 0.22, { seg: 7 });
  }
  for (const x of [-0.42, 0, 0.42]) s.rod(SURF.metal, 0x6b7079, x, 0.6, 0.06, 0.02, 1.0, { seg: 7 }); s.rod(SURF.metal, 0x6b7079, 0, 0.12, 0.06, 0.045, 1.0, { axis: 'x', seg: 9 }); s.rod(SURF.metal, 0x6b7079, 0.55, 2.7, 0.07, 0.04, 1.3, { seg: 9 }); s.box(SURF.satin, 0x565b64, 0.55, 2.12, 0.09, 0.2, 0.18, 0.14, { r: 0.02 });
}

/** A pipe through a list of points, with collars at the bends and brackets to a wall at z 0. Anywhere else ask for `brackets: 0`, or they reach through the air to it. */
export function pipe(s: Sculpt, pts: V3[], rad: number, color: RGB, surf: Surf = SURF.satin, o: { brackets?: number } = {}) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); s.limb(surf, color, a, b, [[0, rad, rad], [1, rad, rad]], { seg: 9, smooth: 1 });
    if (i) s.ball(surf, color, ...a, rad * 1.28, rad * 1.28, rad * 1.28, 8);
    const n = o.brackets ?? Math.floor(len / 1.2); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, m = [0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * t) as V3, up = Math.abs(b[1] - a[1]) > len * 0.7; if (m[2] > 0 && m[2] < 0.5) s.box(SURF.metal, 0x3a3d45, m[0], m[1], Math.max(0.02, m[2] - rad * 0.3), up ? rad * 3 : 0.035, up ? 0.035 : rad * 3, m[2] * 0.6 + rad * 1.5, { r: 0.004 }); }
  }
}

/** Gas meter with its valve and yellow pipe. */
export function gasMeter(s: Sculpt) {
  s.box(SURF.armour, 0xa9a79c, 0, 0.72, 0.16, 0.3, 0.36, 0.2, { r: 0.05 }); s.box(SURF.satin, 0xe6e3d6, 0, 0.78, 0.264, 0.16, 0.08, 0.006); s.box(SURF.satin, 0x15161a, 0, 0.785, 0.268, 0.11, 0.03, 0.004); for (const e of [-1, 1]) s.rod(SURF.metal, 0x8e8c84, e * 0.09, 0.94, 0.16, 0.024, 0.1, { seg: 9 });
  pipe(s, [[-0.09, 0, 0.16], [-0.09, 0.55, 0.1], [-0.09, 0.98, 0.16]], 0.02, 0xb58a1f, SURF.paint, { brackets: 0 }); pipe(s, [[0.09, 0.98, 0.16], [0.24, 1.06, 0.1], [0.24, 2.9, 0.08]], 0.02, 0xb58a1f, SURF.paint); s.box(SURF.paint, 0xb3201f, -0.09, 0.3, 0.2, 0.12, 0.02, 0.02, { rz: 0.5 });
}

/** Grease-black kitchen fan in the wall, with a hood that throws the steam upwards. */
export function kitchenVent(s: Sculpt) {
  s.box(SURF.metal, 0x6d6f73, 0, 0, 0.12, 0.56, 0.5, 0.26, { r: 0.02 }); s.box(SURF.metal, 0x55575c, 0, 0.27, 0.24, 0.6, 0.03, 0.52, { rx: 0.3 }); for (const e of [-1, 1]) s.box(SURF.metal, 0x55575c, e * 0.29, 0.12, 0.3, 0.02, 0.34, 0.34, { rx: 0.2 });
  for (let i = 0; i < 6; i++) s.box(SURF.metal, 0x3c3b3a, 0, -0.18 + i * 0.07, 0.26, 0.48, 0.05, 0.02, { rx: 0.7 });
  for (let i = 0; i < 5; i++) s.box(SURF.leather, 0x120d09, -0.2 + i * 0.1, -0.42 - (i % 3) * 0.1, 0.004, 0.05, 0.4 + (i % 2) * 0.3, 0.004);
}

/** Iron bars in front of a window. */
export function grille(s: Sculpt, w: number, h: number) { for (const e of [-1, 0, 1]) s.box(SURF.metal, 0x2d3037, 0, e * (h / 2 - 0.06), 0.12, w, 0.028, 0.028); const n = Math.round(w / 0.13); for (let i = 0; i <= n; i++) s.box(SURF.metal, 0x2d3037, (i / n - 0.5) * (w - 0.03), 0, 0.12, 0.016, h, 0.016); for (const x of [-1, 1]) for (const y of [-1, 1]) s.box(SURF.metal, 0x2d3037, x * (w / 2 - 0.06), y * (h / 2 - 0.06), 0.06, 0.03, 0.03, 0.12); }

/** Boxes with plants in them, the kind people keep by a back door. */
export function pots(s: Sculpt, n: number, seed: number) {
  const r = seeded(seed);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.36 + (r() - 0.5) * 0.05, kind = Math.floor(r() * 3), h = 0.17 + r() * 0.14;
    if (kind === 0) s.box(SURF.satin, 0xc9cbc6, x, h / 2, 0.17, 0.32, h, 0.26, { r: 0.015 }); else { s.rod(kind === 1 ? CAST : SURF.satin, pick(r, [0x86452c, 0x3a4a5a, 0x7a4030]), x, h / 2, 0.17, 0.1, h, { top: 0.135, seg: 14 }); s.add(new THREE.TorusGeometry(0.135, 0.014, 5, 14).rotateX(Math.PI / 2), kind === 1 ? CAST : SURF.satin, 0x6f3a26, { x, y: h, z: 0.17 }); }
    s.box(SURF.cloth, 0x17100c, x, h - 0.005, 0.17, 0.2, 0.02, 0.18); leaves(s, x, h, 0.17, 12 + Math.floor(r() * 10), 0.22 + r() * 0.34, r);
  }
}

/** Blades and round leaves out of one point. */
export function leaves(s: Sculpt, x: number, y: number, z: number, n: number, tall: number, r: () => number, tints = [0x2f6b3c, 0x21502c, 0x4d7d38, 0x6a8f3f]) {
  const wide = r() < 0.5;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r(), lean = 0.2 + r() * 0.75, len = tall * (0.5 + 0.6 * r()), w = wide ? len * 0.17 : len * 0.07, rows: V3[][] = [], m = DETAIL.lite ? 3 : 6;
    for (let k = 0; k <= m; k++) { const t = k / m, out = Math.sin(lean) * len * t * (1 + t * 0.4), up = Math.cos(lean) * len * t - len * 0.35 * t * t * lean, q = w * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.8 * (1 - 0.25 * t) + 0.0015; rows.push([[Math.cos(a) * out - Math.sin(a) * q, up, Math.sin(a) * out + Math.cos(a) * q], [Math.cos(a) * out, up - q * 0.6, Math.sin(a) * out], [Math.cos(a) * out + Math.sin(a) * q, up, Math.sin(a) * out - Math.cos(a) * q]]); }
    const g = grid(rows); g.computeVertexNormals(); { const m = g.attributes.normal; for (let k = 0; k < m.count; k++) if (m.getY(k) < 0) m.setXYZ(k, -m.getX(k), -m.getY(k), -m.getZ(k)); }
    // Both sides, so a leaf never disappears
    const back = g.clone(), ix = [...back.index!.array]; for (let k = 0; k < ix.length; k += 3) [ix[k + 1], ix[k + 2]] = [ix[k + 2], ix[k + 1]]; back.setIndex(ix);
    const c = new THREE.Color(pick(r, tints)).multiplyScalar(0.6 + r() * 0.7); s.add(g, SURF.leather, c, { x, y, z }); s.tint((_x, py, _z, q) => q.multiplyScalar(0.55 + 0.55 * Math.min(1, Math.max(0, (py - y) / tall)))); s.add(back, SURF.leather, c.clone().multiplyScalar(0.7), { x, y, z });
  }
}

/** Shopping bicycle, 1.7 long along x, on its stand. Wheels at z 0. */
export function bicycle(s: Sculpt, color: RGB) {
  const R = 0.325, A = -0.52, B = 0.55, M = SURF.chrome, c = 0xb4b9c1, tubeTo = (a: V3, b: V3, r: number, col: RGB = color, surf: Surf = SURF.paint) => s.limb(surf, col, a, b, [[0, r, r], [1, r, r]], { seg: 7, smooth: 1 });
  for (const x of [A, B]) {
    s.add(new THREE.TorusGeometry(R, 0.02, 7, 30), SURF.tyre, 0x101114, { x, y: R }); s.add(new THREE.TorusGeometry(R - 0.026, 0.009, 5, 30), M, c, { x, y: R }); s.rod(M, c, x, R, 0, 0.024, 0.09, { axis: 'z', seg: 9 });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI + 0.1; s.add(new THREE.BoxGeometry((R - 0.03) * 2, 0.0035, 0.0035), SURF.metal, 0x9aa0a8, { x, y: R, z: (i % 2 ? 1 : -1) * 0.014, rz: a }); }
    s.add(new THREE.TorusGeometry(R + 0.03, 0.02, 4, 16, 2.5).rotateZ(x < 0 ? 0.65 : 0.2), SURF.paint, color, { x, y: R });
  }
  const seat: V3 = [-0.2, 0.74, 0], crank: V3 = [-0.06, 0.29, 0], head: V3 = [0.38, 0.82, 0], neck: V3 = [0.42, 0.66, 0];
  tubeTo(crank, seat, 0.017); tubeTo(crank, neck, 0.021); tubeTo([-0.12, 0.44, 0], [0.4, 0.74, 0], 0.017); tubeTo(neck, head, 0.021);
  for (const e of [-1, 1]) { tubeTo([A, R, e * 0.045], [seat[0] + 0.01, 0.68, e * 0.012], 0.009); tubeTo([A, R, e * 0.045], [crank[0], crank[1], e * 0.02], 0.009); tubeTo([neck[0], 0.64, e * 0.03], [B, R, e * 0.05], 0.012); tubeTo([A, R, e * 0.05], [A - 0.05, 0.72, e * 0.06], 0.006, c, M); }
  tubeTo(seat, [-0.225, 0.84, 0], 0.013, c, M); s.add(tube([[-0.13, 0.07, 0.03], [-0.02, 0.085, 0.034, 0, 0.004], [0.08, 0.035, 0.022], [0.14, 0.018, 0.014]] as Ring[], { seg: 10 }), SURF.leather, 0x1a1614, { x: -0.21, y: 0.875, rz: -Math.PI / 2 });
  // Bars, basket, bell, lamp
  tubeTo(head, [0.35, 1.0, 0], 0.013, c, M); for (const e of [-1, 1]) { tubeTo([0.35, 1.0, 0], [0.3, 1.02, e * 0.22], 0.011, c, M); tubeTo([0.3, 1.02, e * 0.22], [0.13, 0.98, e * 0.26], 0.011, c, M); tubeTo([0.22, 1.0, e * 0.242], [0.11, 0.975, e * 0.263], 0.016, 0x17181b, SURF.rubber); }
  s.ball(M, c, 0.3, 1.05, 0.14, 0.024, 0.02, 0.024, 8); s.rod(SURF.chrome, c, 0.6, 0.76, 0, 0.035, 0.07, { axis: 'x', seg: 12 }); s.rod(SURF.lens, 0xd8dcd8, 0.638, 0.76, 0, 0.03, 0.006, { axis: 'x', seg: 12 });
  for (let k = 0; k < 4; k++) { const y = 0.82 + k * 0.07, w = 0.26 + k * 0.022, d = 0.3 + k * 0.022; for (const e of [-1, 1]) { s.add(new THREE.BoxGeometry(w, 0.006, 0.006), SURF.metal, 0x8a9099, { x: 0.62, y, z: (e * d) / 2 }); s.add(new THREE.BoxGeometry(0.006, 0.006, d), SURF.metal, 0x8a9099, { x: 0.62 + (e * w) / 2, y }); } }
  for (let i = 0; i <= 8; i++) for (const e of [-1, 1]) { s.add(new THREE.BoxGeometry(0.004, 0.23, 0.004), SURF.metal, 0x8a9099, { x: 0.62 + (i / 8 - 0.5) * 0.28, y: 0.92, z: e * 0.166 }); if (i < 8) s.add(new THREE.BoxGeometry(0.004, 0.23, 0.004), SURF.metal, 0x8a9099, { x: 0.62 + e * 0.145, y: 0.92, z: (i / 8 - 0.45) * 0.33 }); } for (let i = 0; i < 6; i++) s.add(new THREE.BoxGeometry(0.004, 0.004, 0.3), SURF.metal, 0x8a9099, { x: 0.5 + i * 0.048, y: 0.815 });
  // Carrier, chain case, pedals, stand, lock
  for (let i = 0; i < 4; i++) s.add(new THREE.BoxGeometry(0.38, 0.008, 0.008), M, c, { x: A - 0.02, y: 0.73, z: -0.06 + i * 0.04 }); for (const x of [-0.7, -0.54, -0.38]) s.add(new THREE.BoxGeometry(0.008, 0.008, 0.13), M, c, { x, y: 0.73 }); s.rod(SURF.glow, hdr('#a01410', 0.8), -0.74, 0.6, 0, 0.025, 0.02, { axis: 'x', seg: 8 });
  s.box(SURF.paint, color, -0.29, 0.31, 0.05, 0.52, 0.09, 0.022, { r: 0.01 }); s.rod(SURF.paint, color, -0.06, 0.3, 0.05, 0.085, 0.024, { axis: 'z', seg: 14 }); tubeTo([-0.06, 0.29, 0.07], [0.06, 0.18, 0.08], 0.009, c, M); tubeTo([-0.06, 0.29, -0.05], [-0.18, 0.4, -0.06], 0.009, c, M); s.box(SURF.rubber, 0x141518, 0.06, 0.18, 0.12, 0.09, 0.022, 0.07); s.box(SURF.rubber, 0x141518, -0.18, 0.4, -0.1, 0.09, 0.022, 0.07);
  for (const e of [-1, 1]) tubeTo([A + 0.02, R, e * 0.05], [A - 0.08, 0.01, e * 0.13], 0.008, c, M);
}

/** Plastic crate of bottles, 0.44 by 0.32, 0.31 high. */
export function bottleCrate(s: Sculpt, color: RGB, seed: number, full = true) {
  const r = seeded(seed), c = new THREE.Color(color);
  s.box(SURF.polymer, c.clone().multiplyScalar(0.6), 0, 0.02, 0, 0.42, 0.03, 0.3); for (const y of [0.075, 0.18, 0.285]) { for (const e of [-1, 1]) { s.box(SURF.polymer, c, 0, y, e * 0.15, 0.44, y > 0.25 ? 0.05 : 0.035, 0.018, { r: 0.006 }); s.box(SURF.polymer, c, e * 0.21, y, 0, 0.018, y > 0.25 ? 0.05 : 0.035, 0.3, { r: 0.006 }); } }
  for (const x of [-0.21, -0.07, 0.07, 0.21]) for (const e of [-1, 1]) s.box(SURF.polymer, c.clone().multiplyScalar(0.85), x, 0.15, e * 0.15, 0.024, 0.29, 0.024, { r: 0.005 }); for (const e of [-1, 1]) s.box(SURF.polymer, c.clone().multiplyScalar(0.85), e * 0.21, 0.15, 0, 0.02, 0.29, 0.024);
  if (full) for (let i = 0; i < 12; i++) if (r() > 0.12) { const x = -0.156 + (i % 4) * 0.104, z = -0.1 + Math.floor(i / 4) * 0.1, g = pick(r, [0x2a1206, 0x2a1206, 0x0c2410]); s.rod(SURF.glass, g, x, 0.15, z, 0.034, 0.22, { seg: 9 }); s.rod(SURF.glass, g, x, 0.3, z, 0.034, 0.08, { top: 0.014, seg: 9 }); s.rod(SURF.glass, g, x, 0.36, z, 0.013, 0.05, { seg: 7 }); s.rod(SURF.metal, 0xb89b4a, x, 0.386, z, 0.015, 0.012, { seg: 7 }); }
}

/** Shirts, trousers and towels on a line from `a` to `b`. */
export function laundry(s: Sculpt, a: V3, b: V3, seed: number) {
  const r = seeded(seed), len = Math.hypot(b[0] - a[0], b[2] - a[2]), yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]), sag = 0.05 * len, at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((t) => new THREE.Vector3(...at(t)))), 14, 0.007, 4), SURF.rubber, 0x2a2c31);
  const cloth = (outline: [number, number][], c: RGB, t: number) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))), flip = g.clone(), ix = [...flip.index!.array]; for (let k = 0; k < ix.length; k += 3) [ix[k + 1], ix[k + 2]] = [ix[k + 2], ix[k + 1]]; flip.setIndex(ix); { const m = flip.attributes.normal; for (let k = 0; k < m.count; k++) m.setZ(k, -1); }
    const [x, y, z] = at(t), o = { x, y, z, ry: yaw + (r() - 0.5) * 0.3, rx: (r() - 0.5) * 0.12, rz: (r() - 0.5) * 0.05 };
    for (const h of [g, flip]) { const p = h.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.05 * Math.sin(p.getX(i) * 11 + seed) * Math.min(1, -p.getY(i) * 2)); s.add(h, SURF.cloth, c, o); }
    for (const e of [outline[0][0] + 0.03, -outline[0][0] - 0.03]) s.add(new THREE.BoxGeometry(0.012, 0.05, 0.02), SURF.polymer, pick(r, [0xd96a8c, 0x4fa3c7, 0xe2c04a]), { ...o, y: y + 0.01, x: x + Math.cos(yaw) * e, z: z - Math.sin(yaw) * e });
  };
  const n = Math.floor(len / 0.62);
  for (let i = 0; i < n; i++) {
    if (r() < 0.12) continue; const t = (i + 0.6) / (n + 0.2), kind = Math.floor(r() * 4), c = pick(r, [0xd9d4c8, 0x7d2b36, 0x35607a, 0xb9c2ca, 0x3b3f36, 0xc99a4a, 0x51456b]);
    if (kind === 0) cloth([[-0.17, 0], [-0.42, -0.2], [-0.35, -0.32], [-0.2, -0.22], [-0.21, -0.74], [0.21, -0.74], [0.2, -0.22], [0.35, -0.32], [0.42, -0.2], [0.17, 0], [0.07, -0.05], [-0.07, -0.05]], c, t);
    else if (kind === 1) cloth([[-0.2, 0], [-0.24, -0.92], [-0.05, -0.93], [0, -0.32], [0.05, -0.93], [0.24, -0.92], [0.2, 0]], c, t);
    else cloth([[-0.24, 0], [-0.24, -0.35], [-0.25, -0.62 - 0.2 * r()], [0.23, -0.64 - 0.2 * r()], [0.24, -0.35], [0.24, 0]], c, t);
  }
}

/** Cables that hang between two points, close together but never parallel. */
export function cables(s: Sculpt, a: V3, b: V3, n: number, sag: number, seed: number, rad = 0.014) {
  const r = seeded(seed);
  for (let i = 0; i < n; i++) { const q = () => (r() - 0.5) * 0.12, d = sag * (0.8 + r() * 0.5), p = [0, 0.2, 0.5, 0.8, 1].map((t) => new THREE.Vector3(a[0] + (b[0] - a[0]) * t + q() * 0.3, a[1] + (b[1] - a[1]) * t - d * 4 * t * (1 - t) + q() * 0.5, a[2] + (b[2] - a[2]) * t + q())); s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 12, rad * (0.7 + r() * 0.7), 4), SURF.rubber, pick(r, [0x0b0c0f, 0x15161a, 0x1c1a18])); }
}

/** Cast iron cover with a raised pattern, 0.84 across, flush with the road. */
export function manhole(s: Sculpt, x: number, z: number, seed: number) {
  const a0 = seed * 0.7, c = 0x3b3b3e; s.rod(SURF.metal, 0x232427, x, 0.006, z, 0.45, 0.012, { seg: 28 }); s.add(new THREE.TorusGeometry(0.425, 0.012, 4, 30).rotateX(Math.PI / 2), SURF.metal, 0x4c4a48, { x, y: 0.012, z });
  s.plain = true; for (const [rad, n, w] of [[0.33, 20, 0.07], [0.225, 14, 0.065], [0.12, 8, 0.055]]) for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283; s.box(SURF.metal, i % 5 ? c : 0x57504a, x + Math.cos(a) * rad, 0.016, z + Math.sin(a) * rad, w, 0.01, ((rad * 6.283) / n) * 0.66, { ry: -a }); } s.plain = false; s.rod(SURF.metal, c, x, 0.017, z, 0.06, 0.012, { seg: 10 });
}

/** Grating over a drain, `w` along x and `d` along z, with a black pit under it. */
export function drain(s: Sculpt, x: number, z: number, w: number, d: number) {
  s.plain = true; s.box(SURF.rubber, 0x030304, x, 0.006, z, w, 0.01, d); const n = Math.round(d / 0.045); for (let i = 0; i <= n; i++) s.box(SURF.metal, 0x55534f, x, 0.016, z + (i / n - 0.5) * d, w, 0.018, 0.018); for (const e of [-1, 0, 1]) s.box(SURF.metal, 0x55534f, x + (e * w) / 2, 0.018, z, 0.025, 0.022, d + 0.03); s.plain = false;
}

// ---- Paper lanterns ----------------------------------------------------------------

let paper: { mat: THREE.MeshStandardMaterial; geo: THREE.BufferGeometry; long: THREE.BufferGeometry } | null = null;
/** Paper over bamboo hoops, lit from inside: brightest in the middle, darker at every hoop. Shared by all maps. */
export function lanternPaper() {
  if (paper) return paper;
  const [c, g] = canvas(512, 256), f = g.createLinearGradient(0, 0, 0, 256); f.addColorStop(0, '#7a1208'); f.addColorStop(0.3, '#e8441c'); f.addColorStop(0.62, '#ff6a2a'); f.addColorStop(1, '#8a180a'); g.fillStyle = f; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${i % 2 ? '255,190,120' : '90,10,0'},${0.04 + (i % 7) * 0.012})`; g.fillRect((i * 73) % 512, (i * 131) % 256, 6 + (i % 23), 1); }
  for (let y = 0; y < 256; y += 12.8) { g.fillStyle = 'rgba(70,8,0,.55)'; g.fillRect(0, y, 512, 2.2); }
  for (let k = 0; k < 2; k++) ['拉', '麺'].forEach((t, i) => words(g, t, 128 + k * 256, 76 + i * 98, 88, '#1c0503', 900));
  const lathe = (R: number, H: number, hoops: number) => { const pts: THREE.Vector2[] = []; for (let i = 0; i <= hoops * 2; i++) { const t = i / (hoops * 2), w = Math.pow(Math.sin(Math.PI * (0.13 + t * 0.74)), 0.55); pts.push(new THREE.Vector2(R * w + (i % 2 ? 0.006 : 0), (t - 0.5) * H)); } return new THREE.LatheGeometry(pts, 20); };
  const map = texture(c); return (paper = { mat: new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 1.25, roughness: 0.8, vertexColors: false, side: THREE.DoubleSide }), geo: lathe(0.21, 0.5, 11), long: lathe(0.17, 0.42, 5) });
}
/** One that can be shot out. `s` gets the hoops and the wire, which stay. */
export function lantern(scene: THREE.Object3D, s: Sculpt, brk: Breakables, x: number, y: number, z: number, lamp?: Lamp, k = 1) {
  const { mat, geo } = lanternPaper(), m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = -Math.PI / 2 + Math.sin(z * 3) * 0.25; m.scale.setScalar(k); m.userData.noShadow = true; m.updateMatrix(); m.matrixAutoUpdate = false; scene.add(m);
  for (const e of [-1, 1]) s.rod(SURF.satin, 0x100c0b, x, y + e * 0.255 * k, z, 0.1 * k, 0.035 * k, { seg: 16 }); s.rod(SURF.rubber, 0x0a0a0b, x, y + 0.4 * k, z, 0.006, 0.28 * k, { seg: 5 });
  brk.add({ kind: 'lamp', at: { x, y, z }, size: { x: 0.4 * k, y: 0.5 * k, z: 0.4 * k }, hits: 1, mesh: m, lamp, color: '#ff5a2a' }); return m;
}

// ---- Noodle bar --------------------------------------------------------------------

/** Varnished wood and good leather under a roof: carries the colour of the lamps and gets no raindrops (0.58 is the one smooth surface the rain leaves alone). */
export const LACQUER: Surf = [0.58, 0, 0, 2.2];

const lathe = (pts: [number, number][], seg = 16) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const bowlShape = lathe([[0, 0.012], [0.045, 0.012], [0.05, 0], [0.058, 0], [0.062, 0.02], [0.095, 0.045], [0.118, 0.085], [0.122, 0.088], [0.115, 0.084], [0.09, 0.05], [0, 0.03]]);
export function bowl(s: Sculpt, x: number, y: number, z: number, color: RGB) { s.add(bowlShape, SURF.armour, color, { x, y, z }); s.add(new THREE.TorusGeometry(0.119, 0.004, 4, 18).rotateX(Math.PI / 2), SURF.satin, 0xa3242a, { x, y: y + 0.086, z }); }
/** A bowl somebody just ordered: broth, noodles, pork, egg, a fish cake and spring onions. */
export function ramen(s: Sculpt, x: number, y: number, z: number, seed: number) {
  const r = seeded(seed); bowl(s, x, y, z, 0x1b1c20); s.rod(LACQUER, 0x7a3f12, x, y + 0.066, z, 0.106, 0.008, { seg: 18 });
  for (let i = 0; i < 9; i++) s.add(new THREE.TorusGeometry(0.03 + r() * 0.045, 0.0045, 4, 14, 3 + r() * 3).rotateX(Math.PI / 2 + (r() - 0.5) * 0.25), LACQUER, 0xe5bf6a, { x: x + (r() - 0.5) * 0.05, y: y + 0.073 + r() * 0.006, z: z + (r() - 0.5) * 0.05, ry: r() * 6 });
  for (let i = 0; i < 3; i++) { const a = 0.4 + i * 0.5; s.rod(SURF.leather, 0x8a4a35, x + Math.cos(a) * 0.055, y + 0.084 + i * 0.004, z + Math.sin(a) * 0.055, 0.036, 0.008, { seg: 14 }); s.add(new THREE.TorusGeometry(0.034, 0.005, 4, 14).rotateX(Math.PI / 2), SURF.leather, 0xd9a58a, { x: x + Math.cos(a) * 0.055, y: y + 0.086 + i * 0.004, z: z + Math.sin(a) * 0.055 }); }
  s.ball(SURF.armour, 0xf1ead8, x - 0.05, y + 0.078, z - 0.035, 0.028, 0.02, 0.036, 12); s.ball(LACQUER, 0xe88a1c, x - 0.05, y + 0.09, z - 0.035, 0.014, 0.01, 0.016, 10); s.rod(SURF.armour, 0xf4eee6, x - 0.02, y + 0.086, z + 0.06, 0.022, 0.006, { seg: 10 }); s.rod(SURF.satin, 0xe0607e, x - 0.02, y + 0.0895, z + 0.06, 0.01, 0.002, { seg: 8 });
  s.box(SURF.leather, 0x10180f, x + 0.03, y + 0.105, z - 0.075, 0.075, 0.085, 0.003, { rx: -0.35 }); for (let i = 0; i < 12; i++) s.rod(SURF.satin, i % 3 ? 0x4f9a3a : 0xcfe0b4, x + (r() - 0.5) * 0.09, y + 0.08, z + (r() - 0.3) * 0.09, 0.006, 0.004, { seg: 6 });
  for (const e of [-0.006, 0.006]) s.box(SURF.wood, 0xa8743c, x + 0.02, y + 0.096, z + 0.02 + e, 0.24, 0.005, 0.005, { ry: 0.5 });
}

const bottleShape = lathe([[0, 0], [0.034, 0], [0.037, 0.006], [0.037, 0.17], [0.030, 0.205], [0.0145, 0.235], [0.013, 0.285], [0.0155, 0.287], [0.0155, 0.302], [0, 0.302]], 12), labelShape = lathe([[0.0378, 0.05], [0.0378, 0.135]], 12);

export interface Bar { b: Batcher; s: Sculpt; fine: Sculpt; mats: Materials; lights: LightPool; brk: Breakables; scene: THREE.Object3D; print: PrintAtlas; p: Prints; signs: SignAtlas; vents: Vent[]; z: number }

/** KITSUNE. The counter fills the solid box the map gives it: x 9.8 to 12.5, z 15.9 to 24.1, 1.15 high. */
export function noodleBar({ b, s, fine, mats, lights, brk, scene, print, p, signs, vents, z: BZ }: Bar) {
  const r = seeded(303), X0 = 12.45, Y0 = 0.16, Q = -Math.PI / 2, W = 8.2, wood = 0x5a3018, dark = 0x2c1810;
  /** World place of a point given along the bar, up from the pavement and out from the wall. */
  const at = (x: number, y: number, z: number): V3 => [X0 - z, Y0 + y, BZ + x], gl = (x: number, y: number, z: number, w: number, h: number, d: number, c: THREE.Color) => b.box(mats.glow, X0 - z, Y0 + y - h / 2, BZ + x, d, h, w, { color: c });
  against(s, X0, Y0, BZ, Q, () => {
    // Counter: boards, a lacquered top with a round lip, a foot rail
    s.box(OILED_WALNUT, dark, 0, 0.47, 1.4, W, 0.86, 2.36); s.box(SURF.satin, 0x17130f, 0, 0.05, 2.5, W - 0.1, 0.1, 0.14);
    for (let i = 0; i < 44; i++) s.box(OILED_RED, new THREE.Color(wood).multiplyScalar(0.7 + r() * 0.5), (i + 0.5) / 44 * W - W / 2, 0.5, 2.6, W / 44 - 0.012, 0.8, 0.05, { r: 0.008 });
    s.box(OILED_WALNUT, dark, 0, 0.86, 2.63, W, 0.07, 0.07, { r: 0.01 }); s.box(MAHOGANY, 0x6a3518, 0, 0.945, 2.45, 8.36, 0.075, 1.02, { r: 0.034 }); s.rod(SURF.chrome, 0xb98a45, 0, 0.2, 2.86, 0.026, W - 0.1, { axis: 'x', seg: 10 }); for (let i = 0; i < 6; i++) s.limb(SURF.chrome, 0xb98a45, [-3.9 + i * 1.56, 0.2, 2.86], [-3.9 + i * 1.56, 0.34, 2.62], [[0, 0.014, 0.014], [1, 0.014, 0.014]], { seg: 6, smooth: 1 });
    // Raised pass between the cook and the guests
    s.box(LACQUER, 0x4a2412, 0, 1.17, 2.02, W, 0.045, 0.32, { r: 0.018 }); s.box(OILED_WALNUT, dark, 0, 1.06, 1.93, W, 0.2, 0.05);
    // Steel kitchen
    s.box(SURF.metal, 0x8d9299, 0, 0.955, 0.98, W, 0.05, 1.86, { r: 0.012 });
    s.box(SURF.metal, 0x9aa0a8, -1.1, 1.1, 0.95, 1.02, 0.27, 0.78, { r: 0.02 });
    for (let i = 0; i < 6; i++) { const x = -1.42 + (i % 3) * 0.32, z = 0.78 + Math.floor(i / 3) * 0.34; s.add(new THREE.TorusGeometry(0.128, 0.014, 5, 20).rotateX(Math.PI / 2), SURF.chrome, 0xc4c9d0, { x, y: 1.24, z }); s.rod(LACQUER, 0x9a8a5c, x, 1.225, z, 0.12, 0.012, { seg: 16 }); if (i % 4 !== 1) { s.add(lathe([[0.02, -0.02], [0.08, 0], [0.105, 0.05], [0.108, 0.05]], 12), SURF.metal, 0xaeb4bc, { x, y: 1.235, z }); s.limb(PLANED, 0x7a4a26, [x, 1.3, z + 0.1], [x + 0.03, 1.52, z + 0.36], [[0, 0.012, 0.012], [1, 0.016, 0.016]], { seg: 6, smooth: 1 }); } }
    for (const [x, rad, h, lid] of [[-2.25, 0.29, 0.5, 0], [-2.98, 0.33, 0.62, 1], [-3.66, 0.24, 0.4, 0]] as const) {
      s.add(lathe([[0, 0], [rad, 0], [rad + 0.004, 0.02], [rad, h], [rad + 0.012, h + 0.008], [rad - 0.01, h + 0.006], [rad - 0.015, h - 0.05]], 24), SURF.metal, 0xa4a9b0, { x, y: 0.98, z: 0.85 }); stain(s, (_x, y) => ({ k: 1 - 0.45 * Math.max(0, 1 - (y - 0.98) / 0.2) }));
      if (lid) { s.rod(SURF.metal, 0xb4b9c0, x, 0.98 + h + 0.018, 0.85, rad + 0.01, 0.03, { top: rad * 0.9, seg: 24 }); s.ball(SURF.rubber, 0x0d0d0f, x, 1.0 + h + 0.045, 0.85, 0.03, 0.02, 0.03, 8); } else { s.rod(LACQUER, 0xb98a50, x, 0.98 + h - 0.06, 0.85, rad - 0.015, 0.01, { seg: 20 }); s.limb(SURF.chrome, 0xb9bec6, [x + 0.05, 1.3, 0.9], [x + 0.26, 1.02 + h + 0.24, 1.02], [[0, 0.008, 0.008], [1, 0.01, 0.01]], { seg: 6, smooth: 1 }); }
      for (const e of [-1, 1]) s.add(new THREE.TorusGeometry(0.05, 0.009, 5, 10, Math.PI).rotateZ(e > 0 ? -1.57 : 1.57), SURF.chrome, 0xb9bec6, { x: x + e * rad, y: 0.98 + h * 0.8, z: 0.85 });
    }
    // Wok on a gas ring
    s.rod(SURF.metal, 0x26272b, 0.12, 1.02, 0.85, 0.24, 0.1, { seg: 18 }); for (let i = 0; i < 5; i++) { const a = i * 1.257; s.box(SURF.metal, 0x1a1b1e, 0.12 + Math.cos(a) * 0.2, 1.09, 0.85 + Math.sin(a) * 0.2, 0.09, 0.05, 0.02, { ry: -a }); }
    s.add(lathe([[0, 0], [0.12, 0.02], [0.22, 0.085], [0.265, 0.15], [0.26, 0.15], [0.21, 0.09], [0, 0.014]], 22), SURF.steel, 0x2b2a2a, { x: 0.12, y: 1.09, z: 0.85 }); s.limb(OILED_WALNUT, 0x5a3820, [0.12, 1.2, 1.1], [0.16, 1.32, 1.42], [[0, 0.014, 0.014], [1, 0.02, 0.02]], { seg: 7, smooth: 1 }); for (let i = 0; i < 26; i++) s.box(SURF.leather, pick(r, [0xc8a25a, 0x5f8a3a, 0xb04a2c, 0xe0cfa0]), 0.12 + (r() - 0.5) * 0.26, 1.14 + r() * 0.03, 0.85 + (r() - 0.5) * 0.26, 0.035, 0.012, 0.018, { ry: r() * 6, rz: r() });
    // Board, knife, half a leek, pork, eggs
    s.box(PLANED, 0xb98d58, 1.05, 1.0, 1.05, 0.62, 0.045, 0.4, { r: 0.012 }); s.box(SURF.chrome, 0xc9ced5, 1.2, 1.03, 1.12, 0.24, 0.006, 0.06, { ry: 0.3 }); s.box(PLANED, 0x1c120c, 1.02, 1.035, 1.06, 0.13, 0.024, 0.03, { ry: 0.3, r: 0.01 });
    for (let i = 0; i < 4; i++) { s.limb(SURF.leather, 0xdfe8cc, [0.82 + i * 0.03, 1.035, 0.92 + i * 0.012], [1.0 + i * 0.03, 1.035, 0.93 + i * 0.012], [[0, 0.011, 0.011], [1, 0.012, 0.012]], { seg: 7, smooth: 1 }); s.limb(SURF.leather, 0x4b8a35, [1.0 + i * 0.03, 1.035, 0.93 + i * 0.012], [1.22 + i * 0.03, 1.045, 0.90 + i * 0.02], [[0, 0.012, 0.012], [1, 0.006, 0.014]], { seg: 6, smooth: 1 }); } s.rod(SURF.leather, 0x7a3a28, 0.86, 1.07, 1.17, 0.05, 0.15, { axis: 'x', seg: 14 });
    s.add(bowlShape, SURF.chrome, 0xb9bec6, new THREE.Matrix4().makeScale(1.5, 1.2, 1.5).setPosition(1.62, 0.98, 1.0)); for (let i = 0; i < 9; i++) s.ball(SURF.armour, 0xe8d3b4, 1.62 + Math.cos(i * 2.4) * 0.03 * Math.sqrt(i), 1.05 + (i < 4 ? 0.03 : 0), 1.0 + Math.sin(i * 2.4) * 0.03 * Math.sqrt(i), 0.022, 0.022, 0.029, 8);
    for (const [x, n, c] of [[2.05, 8, 0xe9e2d2], [2.34, 6, 0x1b1c20], [2.63, 9, 0xe9e2d2]] as const) for (let i = 0; i < n; i++) s.add(bowlShape, SURF.armour, c, { x: x + (r() - 0.5) * 0.008, y: 0.98 + i * 0.034, z: 0.85 });
    s.box(SURF.metal, 0x7f858d, 3.45, 1.14, 0.8, 0.95, 0.34, 0.5, { r: 0.02 }); for (let i = 0; i < 6; i++) { const x = 3.07 + (i % 3) * 0.3, z = 0.7 + Math.floor(i / 3) * 0.22; s.box(SURF.metal, 0x3a3c40, x, 1.31, z, 0.26, 0.02, 0.19); for (let k = 0; k < 9; k++) s.box(SURF.leather, [0xcfe0b4, 0xe0607e, 0xc99a4a, 0x3a2a22, 0xe8e2d0, 0x7a3a28][i], x + (r() - 0.5) * 0.18, 1.325 + r() * 0.015, z + (r() - 0.5) * 0.12, 0.05, 0.02, 0.028, { ry: r() * 6 }); }
    // Back wall: white tiles over the stove, boards and shelves over the rest
    s.box(OILED_WALNUT, 0x24140c, 0, 1.95, 0.03, W, 1.96, 0.05); for (let j = 0; j < 7; j++) for (let i = 0; i < 25; i++) s.box(SURF.armour, new THREE.Color(0xb9b7a8).multiplyScalar(0.7 + r() * 0.4), -3.98 + (i + 0.5) * 0.2, 1.08 + j * 0.13, 0.065, 0.192, 0.122, 0.014);
    for (let i = 0; i < 15; i++) s.box(OILED_RED, new THREE.Color(0x6a3a1e).multiplyScalar(0.7 + r() * 0.5), 1.12 + i * 0.2, 1.95, 0.065, 0.188, 1.9, 0.022, { r: 0.005 });
    for (const y of [1.36, 1.86]) { s.box(LACQUER, 0x4a2814, 2.52, y, 0.23, 2.86, 0.035, 0.3, { r: 0.008 }); for (const x of [1.3, 2.52, 3.74]) s.box(SURF.metal, 0x1d1c1c, x, y - 0.07, 0.17, 0.02, 0.12, 0.18); }
    s.rod(SURF.chrome, 0xb9bec6, -1.5, 1.9, 0.2, 0.01, 4.4, { axis: 'x', seg: 8 });
    for (let i = 0; i < 9; i++) { const x = -3.5 + i * 0.46, l = 0.22 + r() * 0.12, k = i % 3; s.box(SURF.chrome, 0xa9aeb6, x, 1.89 - l / 2, 0.2, 0.014, l, 0.006); if (k === 0) s.add(lathe([[0, 0], [0.045, 0.012], [0.058, 0.04], [0.054, 0.04], [0, 0.008]], 12), SURF.chrome, 0xa9aeb6, { x, y: 1.86 - l, z: 0.24, rx: 0.5 }); else if (k === 1) s.box(SURF.chrome, 0xa9aeb6, x, 1.85 - l, 0.2, 0.09, 0.12, 0.005, { r: 0.002 }); else { s.add(new THREE.TorusGeometry(0.06, 0.006, 4, 14), SURF.chrome, 0xa9aeb6, { x, y: 1.83 - l, z: 0.2 }); s.rod(SURF.metal, 0x5a5e66, x, 1.83 - l, 0.2, 0.056, 0.004, { axis: 'z', seg: 12 }); } }
    // Hood over the fire, black with years of steam, and its duct
    const hood: V3[][] = [[-3.85, 0.1, 0.1], [0.75, 0.1, 0.1]].map(([x]) => [[x, 2.02, 1.42], [x, 2.12, 1.42], [x, 2.68, 0.72], [x, 2.68, 0.06], [x, 2.02, 0.06]] as V3[]); s.add(grid(hood, { ring: true, caps: true }), SURF.satin, 0x77736c); stain(s, (x, y) => ({ k: 0.72 + 0.28 * Math.sin(x * 7), mix: 0x1a120c, by: Math.max(0, 0.55 - (y - 2.0) * 1.6) }));
    { const g = grid(hood.map((row) => [...row].reverse()), { ring: true, caps: true }); s.add(g, SURF.satin, 0x77736c); } s.box(SURF.chrome, 0xb0b5bd, -1.55, 2.02, 1.43, 4.62, 0.03, 0.03, { r: 0.01 }); for (let i = 0; i < 22; i++) s.box(SURF.metal, 0x3a3732, -3.75 + i * 0.2, 2.05, 0.75, 0.17, 0.02, 1.2, { rz: 0.25 }); s.rod(SURF.metal, 0x747a83, -1.5, 3.1, 0.4, 0.2, 1.0, { seg: 18 });
    // Stools
    for (let i = 0; i < 5; i++) {
      const x = -3.2 + i * 1.6, z = 3.45; s.rod(SURF.chrome, 0x9ba0a8, x, 0.012, z, 0.19, 0.024, { top: 0.16, seg: 20 }); s.rod(SURF.chrome, 0x9ba0a8, x, 0.32, z, 0.03, 0.62, { seg: 12 }); s.add(new THREE.TorusGeometry(0.155, 0.011, 6, 20).rotateX(Math.PI / 2), SURF.chrome, 0x9ba0a8, { x, y: 0.22, z }); for (let k = 0; k < 3; k++) s.box(SURF.chrome, 0x9ba0a8, x + Math.cos(k * 2.094) * 0.08, 0.22, z + Math.sin(k * 2.094) * 0.08, 0.15, 0.014, 0.014, { ry: -k * 2.094 });
      s.rod(SURF.metal, 0x55585f, x, 0.635, z, 0.17, 0.03, { seg: 20 }); s.add(lathe([[0, 0], [0.185, 0], [0.205, 0.02], [0.208, 0.05], [0.19, 0.085], [0.12, 0.1], [0, 0.094]], 22), LACQUER, 0x8a1a20, { x, y: 0.645, z }); s.add(new THREE.TorusGeometry(0.205, 0.006, 4, 22).rotateX(Math.PI / 2), SURF.leather, 0x4a0c10, { x, y: 0.665, z }); s.ball(SURF.leather, 0x4a0c10, x, 0.742, z, 0.014, 0.006, 0.014, 7);
    }
    // On the counter
    ramen(s, -1.6, 0.983, 2.5, 4); ramen(s, 1.55, 0.983, 2.55, 9); s.rod(SURF.glass, 0xb9782a, 0.1, 1.05, 2.5, 0.036, 0.13, { seg: 14 }); s.rod(SURF.armour, 0xf1ead8, 0.1, 1.125, 2.5, 0.038, 0.03, { seg: 14 }); s.add(new THREE.TorusGeometry(0.036, 0.008, 5, 12, 3.6).rotateZ(-1.8), SURF.glass, 0x5a6068, { x: 0.145, y: 1.05, z: 2.5 });
    for (const x of [-2.45, -0.75, 0.85, 2.45]) { s.box(LACQUER, 0x2b150b, x, 0.995, 2.24, 0.3, 0.025, 0.14, { r: 0.008 }); s.rod(PLANED, 0x3a2012, x + 0.1, 1.05, 2.24, 0.035, 0.11, { seg: 12 }); for (let k = 0; k < 9; k++) s.box(PLANED, 0xb07a40, x + 0.1 + (r() - 0.5) * 0.04, 1.13, 2.24 + (r() - 0.5) * 0.04, 0.006, 0.17, 0.006, { rz: (r() - 0.5) * 0.25, rx: (r() - 0.5) * 0.25 }); s.rod(SURF.armour, 0xb3201f, x + 0.03, 1.035, 2.24, 0.022, 0.07, { seg: 10 }); }
    for (const x of [-3.2, 3.2]) { bowl(s, x, 1.193, 2.02, 0xe9e2d2); } for (let i = 0; i < 5; i++) bowl(s, 0.45, 1.193 + i * 0.03, 2.02, 0x1b1c20);
    // Roof: ridged iron on rafters, open to the street
    const ridge: V3[][] = []; for (let i = 0; i <= 176; i++) { const x = (i / 176 - 0.5) * 9.1, k = 0.014 * [0, 1, 0, -1][i % 4]; ridge.push([[x, 3.1 + k, -0.1], [x, 2.86 + k, 4.35]]); } const up = grid(ridge), under = grid(ridge.map((q) => [...q].reverse())); s.add(up, SURF.metal, 0x6e2a24, {}, 60); s.add(under, SURF.metal, 0x5a221d, {}, 60);
    for (let i = 0; i < 8; i++) s.box(OILED_WALNUT, 0x3a2114, -4.2 + i * 1.2, 2.93, 2.1, 0.07, 0.1, 4.3, { rx: 0.054, r: 0.01 }); for (const [y, z] of [[2.77, 3.75], [2.83, 1.7]]) s.box(OILED_WALNUT, 0x3a2114, 0, y, z, 8.9, 0.11, 0.08, { r: 0.01 });
    for (const x of [-4.2, 4.2]) { s.box(OILED_WALNUT, 0x3f2516, x, 1.42, 3.45, 0.11, 2.84, 0.11, { r: 0.012 }); s.box(CAST, 0x6a6a6c, x, 0.05, 3.45, 0.24, 0.1, 0.24, { r: 0.02 }); s.box(OILED_WALNUT, 0x3f2516, x, 2.55, 3.05, 0.08, 0.08, 1.0, { rx: -0.75, r: 0.01 }); }
  });
  s.bake({ strength: 0.75 });
  // Small things nobody bumps into: gas bottles, bulbs, menu
  against(fine, X0, Y0, BZ, Q, () => {
    for (const x of [4.42, 4.78]) { fine.rod(SURF.armour, 0x8f959d, x, 0.6, 0.17, 0.155, 1.06, { seg: 16 }); fine.ball(SURF.armour, 0x8f959d, x, 1.13, 0.17, 0.155, 0.1, 0.155, 14); fine.rod(SURF.metal, 0xb58a1f, x, 1.27, 0.17, 0.03, 0.12, { seg: 8 }); fine.rod(SURF.metal, 0x55585f, x, 0.04, 0.17, 0.14, 0.08, { seg: 14 }); fine.add(new THREE.TorusGeometry(0.1, 0.012, 5, 14).rotateX(Math.PI / 2), SURF.metal, 0x55585f, { x, y: 1.34, z: 0.17 }); } fine.box(SURF.metal, 0x55585f, 4.6, 0.8, 0.33, 0.75, 0.025, 0.015); pipe(fine, [[4.6, 1.33, 0.17], [4.6, 1.9, 0.08], [3.95, 2.2, 0.06]], 0.012, 0xc9701c, SURF.rubber, { brackets: 0 });
    for (let i = 0; i < 17; i++) { const x = -4.2 + i * 0.525, y = 2.63 - 0.05 * Math.sin((i % 4) * 0.785); fine.ball(SURF.glow, hdr(i === 11 ? '#3a1d0c' : '#ffc27a', i === 11 ? 1 : 2.3), x, y - 0.05, 3.86, 0.028, 0.038, 0.028, 8); fine.rod(SURF.rubber, 0x0b0b0c, x, y, 3.86, 0.017, 0.05, { seg: 7 }); } cables(fine, [-4.4, 2.72, 3.86], [4.4, 2.72, 3.86], 2, 0.03, 5, 0.008);
    for (let i = 0; i < 5; i++) { const x = -3.4 + i * 0.95; fine.box(SURF.metal, 0x6a6f78, x, 2.0, 1.0, 0.5, 0.04, 0.12, { r: 0.01 }); fine.box(SURF.glow, hdr('#ffd9a0', 1.6), x, 1.975, 1.0, 0.44, 0.012, 0.07); }
    for (let i = 0; i < 10; i++) { const a = i * 0.628; fine.box(SURF.glow, hdr('#3a86ff', 2.6), 0.12 + Math.cos(a) * 0.13, 1.095, 0.85 + Math.sin(a) * 0.13, 0.03, 0.03, 0.012, { ry: -a, rz: 0.5 }); }
  });
  fine.bake();
  const pm = print.material, slipAt = (i: number, x: number, y: number, z: number, h: number) => { const q = p.slips[i % p.slips.length], [wx, wy, wz] = at(x, y, z); b.panel(pm, wx, wy, wz, h * q.aspect, h, { ry: Q, rz: (r() - 0.5) * 0.05, region: q.region }); };
  for (let i = 0; i < 12; i++) slipAt(i, 1.32 + i * 0.22, 2.42, 0.1, 0.62);
  // Menu on the slope of the hood
  for (let i = 0; i < 11; i++) { const q = p.slips[(i * 5 + 3) % 12], [wx, wy, wz] = at(-3.3 + i * 0.38, 2.4, 1.1); b.panel(pm, wx, wy, wz, 0.5 * q.aspect, 0.5, { ry: Q, rx: -0.9, region: q.region }); }
  { const [x, y, z] = at(0, 2.5, 3.88); sheet(b, pm, p.noren, x, y, z, 6.6, 0.72, { ry: Q, amp: 0.05, nx: 60, ny: 5, seed: 2 }); }
  { const [x, y, z] = at(4.2, 1.45, 3.53); b.box(mats.matte, x - 0.0, y - 0.36, z, 0.03, 0.72, 0.48, { color: 0x3a2114 }); b.panel(pm, x - 0.02, y, z, 0.45, 0.69, { ry: Q, region: p.board.region }); }
  // Amber light behind the bottles
  gl(2.52, 1.62, 0.085, 2.7, 0.4, 0.01, hdr('#ff9a3c', 0.62)); gl(2.52, 2.08, 0.085, 2.7, 0.36, 0.01, hdr('#ff9a3c', 0.55)); for (const y of [1.385, 1.885]) gl(2.52, y, 0.1, 2.7, 0.012, 0.02, hdr('#ffd9a0', 2.2));
  // Bottles: every one can be shot
  const spots: [number, number, number][] = []; for (let i = 0; i < 21; i++) { if (i % 7 !== 5) spots.push([1.24 + i * 0.128, 1.378, 0.25 + (r() - 0.5) * 0.05]); if (i % 6 !== 2) spots.push([1.24 + i * 0.128, 1.878, 0.25 + (r() - 0.5) * 0.05]); } for (const x of [-2.45, -0.75, 0.85, 2.45]) spots.push([x - 0.09, 1.007, 2.24]); for (const [x, z] of [[0.3, 2.62], [-1.15, 2.6]]) spots.push([x, 0.983, z]);
  const glassMat = new THREE.MeshStandardMaterial({ roughness: 0.07, metalness: 0.15, envMapIntensity: 1.8 }), labelMat = new THREE.MeshStandardMaterial({ roughness: 0.8 }), n = spots.length, bottles = new THREE.InstancedMesh(bottleShape, glassMat, n), labels = new THREE.InstancedMesh(labelShape, labelMat, n), m = new THREE.Matrix4(), c = new THREE.Color();
  // Thick glass passes the lamp behind it: brighter where it is looked through, dark at the rim
  glassMat.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float f = abs(dot(normalize(vNormal), normalize(vViewPosition))); totalEmissiveRadiance += diffuseColor.rgb * pow(f, 1.6) * 0.85; }'); };
  spots.forEach(([x, y, z], i) => { const k = i > n - 7 && i < n - 2 ? 0.62 : 0.86 + r() * 0.3, [wx, wy, wz] = at(x, y, z); m.makeScale(k > 0.7 ? 1 + r() * 0.25 : 0.9, k, k > 0.7 ? 1 + r() * 0.25 : 0.9).setPosition(wx, wy, wz); bottles.setMatrixAt(i, m); labels.setMatrixAt(i, m); bottles.setColorAt(i, c.set(pick(r, [0x3a1604, 0x0f3a12, 0x4a2408, 0x7a5a24, 0x123048, 0x6a1410])));
    labels.setColorAt(i, c.set(pick(r, [0xe6dcc2, 0xc22a2a, 0xe0b23a, 0x20407a, 0xf0ece0]))); brk.add({ kind: 'bottle', at: { x: wx, y: wy + 0.14, z: wz }, size: { x: 0.09, y: 0.3, z: 0.09 }, hits: 1, mesh: bottles, index: i, color: '#7a4a1a', onBreak: () => { labels.setMatrixAt(i, m.makeScale(0, 0, 0)); labels.instanceMatrix.needsUpdate = true; } }); });
  for (const o of [bottles, labels]) { o.userData.noShadow = true; o.computeBoundingSphere(); scene.add(o); }
  // Lanterns and lamps
  for (const x of [-3, 0, 3]) { const lamp = lights.add({ x: 8.6, y: 2.1, z: BZ + x, color: '#ff7a3a', power: 9, range: 8 }); lantern(scene, fine, brk, 8.32, 2.5, BZ + x, lamp, 1.25); }
  lights.add({ x: 10.9, y: 2.12, z: BZ - 1.4, color: '#ffc98a', power: 13, range: 9 }); lights.add({ x: 11.6, y: 2.4, z: BZ + 2.4, color: '#ffb468', power: 9, range: 6 });
  for (const [x, w, t, k] of [[-1.1, 0.55, 1.3, 0.34], [-2.25, 0.4, 1.2, 0.3], [-3.66, 0.34, 1.0, 0.24], [0.12, 0.36, 1.0, 0.3]] as const) { const [vx, vy, vz] = at(x, 1.35, 0.9); vents.push({ x: vx, y: vy, z: vz, wide: w, tall: t, color: '#c99a68', thick: k, n: 7, speed: 0.3, lean: [-0.35, 0] }); }
  for (const [x, z] of [[-1.6, 2.5], [1.55, 2.55]]) { const [vx, vy, vz] = at(x, 1.07, z); vents.push({ x: vx, y: vy, z: vz, wide: 0.13, tall: 0.42, color: '#d8a070', thick: 0.26, n: 4, speed: 0.4, lean: [0.03, 0.02] }); }
  vents.push({ x: X0 - 0.4, y: 3.75, z: BZ - 1.5, wide: 0.6, tall: 2.6, color: '#8a5a48', thick: 0.3, n: 8, speed: 0.2, lean: [-0.9, 0.4] });
  // Clear plastic at the open end keeps the rain out and mists up
  const fog = new THREE.MeshStandardMaterial({ color: 0xc8b8a4, roughness: 0.16, metalness: 0, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 });
  fog.onBeforeCompile = (q) => {
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = uv;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ; float hq(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float nq(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hq(i), hq(i + vec2(1, 0)), f.x), mix(hq(i + vec2(0, 1)), hq(i + vec2(1, 1)), f.x), f.y); }')
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec2 p = vQ * vec2(3.2, 2.5); float mist = smoothstep(0.35, 0.8, nq(p * 2.1) * 0.6 + nq(p * 5.0) * 0.4 + 0.25 - abs(vQ.y - 0.45)), run = smoothstep(0.80, 0.92, nq(vec2(p.x * 26.0, p.y * 0.8 + nq(vec2(floor(p.x * 26.0), 1.0)) * 5.0))); diffuseColor.a = 0.05 + 0.42 * mist * (1.0 - run * 0.8); diffuseColor.a += 0.25 * step(0.985, fract(vQ.x * 4.0)); }');
  };
  { const g = new THREE.PlaneGeometry(3.3, 2.5, 26, 4), q = g.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, 0.035 * Math.sin(q.getX(i) * 7) * (1.3 - q.getY(i) * 0.4)); g.computeVertexNormals(); const o = new THREE.Mesh(g, fog); o.position.set(X0 - 1.75, Y0 + 1.5, BZ + 4.27); o.userData.noShadow = true; o.renderOrder = 2; scene.add(o); }
  // Name in tubes, with the fox that the player is told to look for
  const name = signs.draw(660, 170, '#ffb52e', (g) => {
    g.fillStyle = '#0a0808'; g.fillRect(0, 0, 660, 170); g.lineJoin = g.lineCap = 'round';
    const head = () => { g.beginPath(); g.moveTo(28, 26); g.lineTo(66, 58); g.lineTo(104, 58); g.lineTo(142, 26); g.lineTo(138, 88); g.lineTo(85, 146); g.lineTo(32, 88); g.closePath(); }, face = () => { g.beginPath(); g.moveTo(50, 88); g.lineTo(70, 98); g.moveTo(120, 88); g.lineTo(100, 98); g.moveTo(76, 134); g.lineTo(94, 134); };
    for (const [w, a, blur] of [[9, 0.8, 26], [4, 0.45, 0]]) { g.shadowColor = '#ff6a1a'; g.shadowBlur = blur; g.globalAlpha = a; g.lineWidth = w; g.strokeStyle = w > 5 ? '#ff7a22' : '#ffd9a8'; head(); g.stroke(); g.strokeStyle = w > 5 ? '#ffe9c8' : '#fff'; g.lineWidth = w * 0.8; face(); g.stroke(); } g.shadowBlur = 0; g.globalAlpha = 1;
    for (const [t, x, z, w] of [['麺', 172, 92, 800], ['KITSUNE', 276, 78, 800]] as const) { g.font = `${w} ${z}px ${JP}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.shadowColor = '#ffb52e'; g.shadowBlur = 20; g.globalAlpha = 0.8; g.fillStyle = '#ffb52e'; g.fillText(t, x, 90, 360); g.shadowBlur = 0; g.globalAlpha = 1; }
    g.strokeStyle = '#ff5a2a'; g.globalAlpha = 0.8; g.lineWidth = 4; g.shadowColor = '#ff5a2a'; g.shadowBlur = 12; g.beginPath(); g.moveTo(180, 148); g.lineTo(640, 148); g.stroke(); g.shadowBlur = 0; g.globalAlpha = 1;
  });
  signs.place(b, mats.metal, name, 9.3, 3.95, BZ, 1.35, Math.PI / 2, 0.24); for (const e of [-1.9, 0, 1.9]) { b.box(mats.metal, 9.7, 3.0, BZ + e, 0.06, 1.3, 0.06, { rz: 0.35, color: 0x3a3e49 }); b.box(mats.metal, 9.3, 3.0, BZ + e, 0.05, 0.4, 0.05, { color: 0x3a3e49 }); }
}

// ---- The first alley -------------------------------------------------------------------

export interface Alley { b: Batcher; trim: Batcher; s: Sculpt; fine: Sculpt; mats: Materials; brick: THREE.Material; lights: LightPool; brk: Breakables; scene: THREE.Object3D; print: PrintAtlas; p: Prints; signs: SignAtlas; vents: Vent[]; solid: (x: number, y: number, z: number, w: number, h: number, d: number, kind?: 'metal') => void }

/** Ribbed glass with a kitchen behind it: only shapes and light come through. */
function frosted(warm: string, seed: number, bars: number) {
  const r = seeded(seed), [c, g] = canvas(256, 256), f = g.createRadialGradient(110, 60, 10, 128, 128, 210); f.addColorStop(0, '#fff0cf'); f.addColorStop(0.45, warm); f.addColorStop(1, '#3a1a0c'); g.fillStyle = f; g.fillRect(0, 0, 256, 256);
  g.filter = 'blur(5px)'; for (let i = 0; i < 17; i++) { g.fillStyle = pick(r, ['rgba(60,22,8,.6)', 'rgba(20,40,20,.5)', 'rgba(120,40,16,.55)', 'rgba(30,20,20,.6)']); const h = 20 + r() * 60; g.fillRect(6 + i * 15, 206 - h, 6 + r() * 9, h); } g.fillStyle = 'rgba(24,10,6,.7)'; g.fillRect(0, 204, 256, 60); g.beginPath(); g.ellipse(176, 116, 22, 27, 0, 0, 7); g.fill(); g.fillRect(146, 138, 62, 80); g.filter = 'none';
  for (let x = 0; x < 256; x += 4) { g.fillStyle = `rgba(${x % 8 ? '255,235,200' : '20,8,0'},.10)`; g.fillRect(x, 0, 2, 256); } g.fillStyle = '#1b0f08'; for (let k = 1; k < bars; k++) g.fillRect((256 * k) / bars - 3, 0, 6, 256);
  const map = texture(c, true, false); return new THREE.MeshStandardMaterial({ map, color: 0x555555, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.22, metalness: 0.1 });
}

/** Two brick back walls, a kitchen, a small bar and everything people leave between them. x runs from -46 to -34, the walls stand at z 36 and 41. */
export function alley({ b, trim, s, fine, mats, brick, lights, brk, scene, print, p, signs, vents, solid }: Alley) {
  const r = seeded(77), N = 36, S = 41, T = 0.1, H = 3.35, X0 = -46, X1 = -34, pm = print.material, brickC = 0xb9b4b0;
  /** Skin of bricks with holes in it: [middle, bottom, width, height]. */
  const skin = (z: number, dir: number, holes: [number, number, number, number][]) => {
    const zc = z + (dir * T) / 2, put = (x0: number, x1: number, y0: number, y1: number) => { if (x1 - x0 > 0.01 && y1 - y0 > 0.01) b.box(brick, (x0 + x1) / 2, y0, zc, x1 - x0, y1 - y0, T, { color: brickC, uvShift: [x0 / 3, y0 / 3] }); };
    let x = X0; for (const [hx, hy, w, h] of [...holes].sort((q, k) => q[0] - k[0])) { put(x, hx - w / 2, 0, H); put(hx - w / 2, hx + w / 2, 0, hy); put(hx - w / 2, hx + w / 2, hy + h, H); x = hx + w / 2; } put(x, X1, 0, H);
    solid((X0 + X1) / 2, 0, zc, X1 - X0, H, T); b.box(mats.concrete, (X0 + X1) / 2, H, z + dir * 0.13, X1 - X0, 0.16, 0.26, { color: 0x5a5b62 }); b.box(mats.concrete, (X0 + X1) / 2, 0, z + dir * 0.09, X1 - X0, 0.34, 0.18, { color: 0x4c4d53 });
  };
  const DOOR = -39.55, WIN = -37.05, BARD = -35.3, HOME = -37.9;
  skin(N, 1, [[DOOR, 0, 1.15, 2.22], [WIN, 1.0, 1.7, 1.2]]); skin(S, -1, [[BARD, 0, 1.9, 2.3], [HOME, 0.95, 1.7, 1.45], [-42.75, 0.95, 1.7, 1.45]]);
  const north = (x: number, y: number, f: () => void, q = s) => against(q, x, y, N + T, 0, f), south = (x: number, y: number, f: () => void, q = s) => against(q, x, y, S - T, Math.PI, f);

  // North: service door under a cage lamp, a kitchen with its fan, gas, pipes
  north(DOOR, 0, () => serviceDoor(s, 0x2f5148, 5)); s.bake(); north(DOOR, 2.72, () => cageLamp(fine, '#e8f4e4', 2.6), fine); lights.add({ x: DOOR, y: 2.5, z: N + 0.55, color: '#d4ecdc', power: 11, range: 8 });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.2), frosted('#ffab4d', 4, 2)); m.position.set(WIN, 1.6, N + 0.03); m.userData.noShadow = true; scene.add(m); const lamp = lights.add({ x: WIN, y: 1.9, z: N + 0.85, color: '#ffa550', power: 8, range: 6.5 }); brk.add({ kind: 'pane', at: { x: WIN, y: 1.6, z: N + 0.03 }, size: { x: 1.7, y: 1.2, z: 0.05 }, hits: 3, mesh: m, color: '#ffd9a0' }); void lamp; }
  north(WIN, 1.6, () => { for (const e of [-1, 1]) { s.box(OLD_WOOD, 0x33241a, e * 0.85, 0, -0.02, 0.08, 1.3, 0.12); s.box(OLD_WOOD, 0x33241a, 0, e * 0.62, -0.02, 1.78, 0.08, 0.12); } s.box(CAST, 0x6b6a6c, 0, -0.7, 0.05, 1.95, 0.08, 0.2, { r: 0.015 }); grille(s, 1.7, 1.16); }); north(WIN - 0.35, 0.99, () => { for (let i = 0; i < 4; i++) s.rod(SURF.glass, pick(r, [0x2a1206, 0x0f3a12, 0x8fa8b0]), i * 0.13, 0.13, 0.09, 0.03, 0.2, { top: 0.02, seg: 9 }); }); s.bake();
  north(WIN + 1.32, 2.35, () => kitchenVent(s)); s.bake(); vents.push({ x: WIN + 1.32, y: 2.62, z: N + 0.6, wide: 0.5, tall: 1.9, color: '#8f7458', thick: 0.42, n: 8, speed: 0.22, lean: [0.7, 0.5] });
  north(WIN + 1.35, 0, () => gasMeter(s)); north(-41.2, 0, () => meterBoard(s, 3)); s.bake();
  north(0, 0, () => {
    pipe(s, [[-45.6, 2.75, 0.1], [-40.4, 2.75, 0.1], [-40.4, 3.1, 0.1], [-38.6, 3.1, 0.1], [-38.6, 2.9, 0.1], [-34.2, 2.9, 0.1]], 0.055, 0x6d4a3a, SURF.satin); pipe(s, [[-45.6, 2.55, 0.09], [-42.1, 2.55, 0.09], [-42.1, 0.1, 0.09]], 0.035, 0x77807f, SURF.satin); pipe(s, [[-38.3, 0.2, 0.1], [-38.3, 3.9, 0.1]], 0.05, 0x59616a, SURF.metal); pipe(s, [[-38.12, 0.2, 0.09], [-38.12, 2.62, 0.09], [-34.6, 2.62, 0.09]], 0.026, 0x8a5a34, SURF.metal);
    pipe(s, [[-43.9, 0, 0.12], [-43.9, 5.4, 0.12]], 0.075, 0x6a6660, SURF.satin); s.box(SURF.satin, 0x5c6068, -44.9, 1.5, 0.12, 0.7, 0.9, 0.22, { r: 0.02 }); s.box(SURF.satin, 0x4b4f57, -44.9, 1.5, 0.235, 0.62, 0.82, 0.012);
  }); s.bake();
  // South: a bar behind a lattice door, a barred window, meters, a bicycle where it is not allowed
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 2.1), frosted('#ff8f3e', 9, 4)); m.position.set(BARD, 1.14, S - 0.03); m.rotation.y = Math.PI; m.userData.noShadow = true; scene.add(m); brk.add({ kind: 'pane', at: { x: BARD, y: 1.14, z: S - 0.03 }, size: { x: 1.74, y: 2.1, z: 0.05 }, hits: 3, mesh: m, color: '#ffc890' }); }
  south(BARD, 0, () => {
    const c = 0x4a2c1a; for (const e of [-1, 0, 1]) s.box(OILED_WALNUT, c, e * 0.89, 1.15, -0.03, e ? 0.12 : 0.1, 2.3, 0.14, { r: 0.012 }); for (const y of [0.05, 0.72, 2.24]) s.box(OILED_WALNUT, c, 0, y, -0.03, 1.86, y > 1 ? 0.12 : 0.09, 0.1, { r: 0.01 }); s.plain = true; for (let i = 0; i < 26; i++) s.box(OILED_WALNUT, new THREE.Color(c).multiplyScalar(0.8 + r() * 0.5), -0.83 + i * 0.0664, 1.5, -0.045, 0.018, 1.46, 0.02); for (let i = 0; i < 4; i++) s.box(OILED_WALNUT, c, 0, 1.02 + i * 0.36, -0.03, 1.7, 0.02, 0.02); s.plain = false; for (const e of [-1, 1]) s.box(OILED_WALNUT, 0x3a2214, e * 0.43, 0.39, -0.03, 0.76, 0.56, 0.03, { r: 0.006 }); s.rod(SURF.metal, 0x2a2624, 0.1, 1.05, 0.02, 0.03, 0.02, { axis: 'z', seg: 12 });
    // A little tiled roof over the door
    for (let i = 0; i < 13; i++) { const x = -1.14 + i * 0.19; for (let k = 0; k < 4; k++) s.add(new THREE.CylinderGeometry(0.07, 0.078, 0.24, 9, 1, false, -1.57, 3.14).rotateX(-Math.PI / 2), SURF.satin, new THREE.Color(0x2c3340).multiplyScalar(0.8 + r() * 0.5), { x, y: 2.93 - k * 0.075, z: 0.1 + k * 0.18, rx: 0.39 }); } s.box(OILED_WALNUT, 0x2f1c11, 0, 2.7, 0.36, 2.5, 0.05, 0.76, { rx: 0.39 }); s.box(OILED_WALNUT, 0x3f2618, 0, 2.55, 0.7, 2.54, 0.08, 0.06, { r: 0.012 }); for (const e of [-1.1, 1.1]) s.box(OILED_WALNUT, 0x3f2618, e, 2.5, 0.3, 0.08, 0.08, 0.8, { rx: -0.6 });
    s.box(CAST, 0x67666a, 0, 0.04, 0.2, 2.1, 0.1, 0.45, { r: 0.02 }); s.box(SURF.cloth, 0x3d2a20, 0.42, 0.1, 0.2, 0.7, 0.02, 0.36, { r: 0.006 });
  }); s.bake();
  sheet(b, pm, p.indigo, BARD, 2.12, S - 0.42, 1.65, 0.72, { ry: Math.PI, amp: 0.035, nx: 20, seed: 4 }); { const lamp = lights.add({ x: BARD, y: 2.05, z: S - 1.1, color: '#ff8a40', power: 11, range: 7.5 }); lantern(scene, fine, brk, BARD - 1.28, 2.0, S - 0.62, lamp, 0.92); lantern(scene, fine, brk, BARD + 1.05, 2.05, S - 0.62, undefined, 0.92); }
  south(BARD, 0, () => pots(fine, 2, 12), fine); for (const e of [-1.35, 1.12]) against(fine, BARD + e, 0, S - T, Math.PI, () => pots(fine, 1, 20 + Math.round(e * 9)));
  south(HOME, 1.68, () => { for (const e of [-1, 1]) { s.box(SURF.satin, 0x2b2e35, e * 0.86, 0, -0.02, 0.07, 1.52, 0.12); s.box(SURF.satin, 0x2b2e35, 0, e * 0.74, -0.02, 1.8, 0.07, 0.12); } s.box(CAST, 0x6b6a6c, 0, -0.8, 0.05, 1.95, 0.08, 0.2, { r: 0.015 }); grille(s, 1.7, 1.4); }); south(-42.75, 1.68, () => { for (let i = 0; i < 9; i++) s.box(OLD_WOOD, new THREE.Color(0x6a5038).multiplyScalar(0.7 + r() * 0.5), (r() - 0.5) * 0.05, -0.66 + i * 0.165, 0.02, 1.86, 0.15, 0.03, { rz: (r() - 0.5) * 0.03 }); }); s.bake();
  south(-44.6, 0.1, () => meterBoard(s, 8)); s.bake();
  against(s, -40.3, 0, S - 0.47, 0.06, () => bicycle(s, 0x2a5a78)); s.bake({ ground: true }); solid(-40.27, 0, S - 0.45, 1.6, 1.0, 0.42, 'metal');
  for (let i = 0; i < 5; i++) against(s, -38.35 + (i > 2 ? 0.47 : 0) + (r() - 0.5) * 0.03, (i > 2 ? i - 3 : i) * 0.315, S - 0.32, (r() - 0.5) * 0.12, () => bottleCrate(s, i % 2 ? 0xb5871c : 0x9c2a22, i, i !== 2)); s.bake({ ground: true }); solid(-38.12, 0, S - 0.32, 0.92, 0.7, 0.36);
  south(0, 0, () => { pipe(s, [[36.4, 0.1, 0.1], [36.4, 3.0, 0.1], [45.8, 3.0, 0.1]], 0.05, 0x59616a, SURF.metal); pipe(s, [[39.1, 0.1, 0.1], [39.1, 5.6, 0.1]], 0.07, 0x6a6660, SURF.satin); pipe(s, [[39.3, 2.8, 0.09], [45.8, 2.8, 0.09]], 0.028, 0x8a5a34, SURF.metal); }); s.bake();
  { const g = cooler(0).clone(), g2 = cooler(1).clone(); for (const [q, x, y, z, ry] of [[g, -41.3, 2.42, S - T, Math.PI], [g2, -35.3, 4.3, N + 0.1, 0]] as const) b.put(mats.model, q.applyMatrix4(place({ x, y, z, ry }))); }

  // Paper on the walls, several layers deep in places
  const paste = (side: number, x: number, y: number, h: number, q: Sign, tilt = 0, k = 0) => { b.panel(pm, x, y, side > 0 ? N + T + 0.006 + k * 0.003 : S - T - 0.006 - k * 0.003, h * q.aspect, h, { ry: side > 0 ? 0 : Math.PI, rz: tilt, region: q.region }); };
  paste(-1, -40.95, 1.62, 0.82, p.posters[0], 0.02); paste(-1, -40.3, 1.66, 0.82, p.posters[2], -0.015); paste(-1, -39.68, 1.6, 0.82, p.posters[0], 0.01, 1); paste(-1, -40.05, 1.28, 0.6, p.posters[1], -0.09, 2); paste(-1, -40.32, 2.3, 0.3, p.bikes, 0.01, 3);
  paste(1, DOOR + 1.05, 1.62, 0.26, p.staff); paste(1, -40.5, 1.05, 0.62, p.posters[3], 0.04); paste(1, -42.75, 1.7, 0.82, p.posters[3], -0.02); paste(1, -43.3, 1.6, 0.8, p.posters[2], 0.03); paste(1, -42.4, 1.15, 0.6, p.posters[1], 0.06, 1); paste(1, -34.35, 2.35, 0.28, p.dump); for (let i = 0; i < 7; i++) paste(i % 2 ? 1 : -1, i % 2 ? -38.75 + r() * 0.3 : -36.6 + r() * 0.3, 1.0 + r() * 0.9, 0.24, p.flyer, (r() - 0.5) * 0.3, i);

  // Overhead: washing, cables, a sign that swings over the bar
  laundry(s, [-37.6, 6.0, N + 0.7], [-37.0, 6.2, S - 0.7], 3); laundry(s, [-33.2, 5.2, N + 0.6], [-32.6, 5.4, S - 0.6], 11); laundry(s, [-40.6, 7.8, N + 0.6], [-40.9, 7.6, S - 0.6], 17); s.bake();
  for (const [x, y, x2, y2, n, k] of [[-44, 4.6, -35, 5.0, 4, 1], [-36, 4.4, -28, 4.9, 3, 2], [-39.5, 7.0, -31, 6.4, 3, 3], [-30, 5.6, -22, 6.6, 3, 4], [-24, 5.0, -15, 6.0, 3, 5]] as const) cables(fine, [x, y, k % 2 ? N + 0.2 : S - 0.2], [x2, y2, k % 2 ? S - 0.2 : N + 0.2], n, 0.5, k); cables(fine, [-46, 3.62, N + 0.22], [-34, 3.62, N + 0.22], 5, 0.09, 9); cables(fine, [-46, 3.7, S - 0.24], [-34, 3.66, S - 0.24], 4, 0.12, 10);
  const izakaya = signs.add('居酒屋', '#ff5a3a', { vertical: true, size: 90 }); signs.place(b, mats.metal, izakaya, -33.75, 4.35, S - 0.95, 1.75, Math.PI / 2, 0.2); for (const e of [-0.6, 0.6]) b.box(mats.metal, -33.75, 4.35 + e, S - 0.35, 0.05, 0.05, 0.7, { color: 0x3a3e49 }); lights.add({ x: -34.4, y: 4.0, z: S - 1.5, color: '#ff5a3a', power: 7, range: 7 });

  // Ground: a drain that breathes, buckets, umbrellas, rubbish
  against(fine, 0, 0, 0, 0, () => { drain(fine, -35.9, 38.5, 1.0, 0.34); drain(fine, -27.4, 38.9, 1.0, 0.34); }); vents.push({ x: -35.9, y: 0.05, z: 38.5, wide: 0.75, tall: 2.3, color: '#75625c', thick: 0.32, n: 9, speed: 0.13, lean: [0.5, -0.4] }, { x: -24.5, y: 0.05, z: 38.8, wide: 0.9, tall: 2.6, color: '#5a6a86', thick: 0.3, n: 8, speed: 0.12, lean: [0.6, 0.2] });
  north(DOOR - 0.92, 0, () => { s.add(lathe([[0, 0], [0.13, 0], [0.165, 0.3], [0.172, 0.3], [0.17, 0.29], [0.13, 0.02]], 16), SURF.polymer, 0x3f6f9a, { z: 0.22 }); s.add(new THREE.TorusGeometry(0.16, 0.004, 4, 14, Math.PI), SURF.metal, 0x9aa0a8, { y: 0.29, z: 0.22, rx: 0.5 }); s.limb(PLANED, 0x9a7a50, [0.08, 0.05, 0.24], [0.3, 1.35, 0.04], [[0, 0.012, 0.012], [1, 0.012, 0.012]], { seg: 6, smooth: 1 }); }); s.bake({ ground: true });
  south(BARD + 1.62, 0, () => { s.rod(SURF.metal, 0x5c5148, 0, 0.24, 0.2, 0.13, 0.48, { seg: 14 }); for (const [x, c, l] of [[-0.04, 0x17181c, 0.1], [0.05, 0x7a2430, -0.06], [0.0, 0xc9d2d8, 0.02]] as const) { s.limb(SURF.leather, c, [x, 0.1, 0.2], [x + l, 0.78, 0.18], [[0, 0.012, 0.012], [0.5, 0.032, 0.03], [1, 0.012, 0.012]], { seg: 8 }); s.add(new THREE.TorusGeometry(0.04, 0.009, 5, 10, Math.PI), PLANED, 0x5a3820, { x: x + l + 0.04, y: 0.86, z: 0.18 }); } }); s.bake({ ground: true });
  void trim;
}

// ---- Loose things in the street -----------------------------------------------------------

/** Wet leaves, paper, cans and cigarette ends, gathered along a line where the wind and the water leave them. */
export function litter(s: Sculpt, b: Batcher, print: PrintAtlas, p: Prints, x0: number, z0: number, x1: number, z1: number, n: number, spread: number, y: number, seed: number) {
  const r = seeded(seed), old = s.plain; s.plain = true;
  for (let i = 0; i < n; i++) {
    const t = r(), x = x0 + (x1 - x0) * t + (r() - 0.5) * spread, z = z0 + (z1 - z0) * t + (r() - 0.5) * spread, k = r();
    if (k < 0.62) { const q = 0.03 + r() * 0.035, g = new THREE.ShapeGeometry(new THREE.Shape([[0, -1], [0.55, -0.35], [0.6, 0.2], [0, 1], [-0.6, 0.2], [-0.55, -0.35]].map(([u, v]) => new THREE.Vector2(u * q, v * q)))).rotateX(-Math.PI / 2); s.add(g, SURF.leather, pick(r, [0xa8641c, 0x7a3a12, 0xb98a2a, 0x5a4a1c, 0xd98aa4]), { x, y: y + 0.007 + r() * 0.004, z, ry: r() * 6, rx: (r() - 0.5) * 0.12 }); }
    else if (k < 0.78) b.panel(print.material, x, y + 0.01, z, 0.16, 0.21, { rx: -Math.PI / 2, ry: r() * 6, region: (r() < 0.6 ? p.flyer : pick(r, p.posters)).region, color: 0xb0aca4 });
    else if (k < 0.9) s.rod(SURF.chrome, pick(r, [0xb0302a, 0xa9aeb6, 0x2a6a4a]), x, y + 0.033, z, 0.032, 0.115, { axis: r() < 0.5 ? 'x' : 'z', seg: 9 });
    else for (let q = 0; q < 3; q++) s.rod(SURF.cloth, q ? 0xd9d2c2 : 0xc9803a, x + (r() - 0.5) * 0.12, y + 0.006, z + (r() - 0.5) * 0.12, 0.004, 0.035, { axis: r() < 0.5 ? 'x' : 'z', seg: 5 });
  }
  s.plain = old;
}
