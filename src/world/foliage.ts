import * as THREE from 'three';
import { DETAIL } from './detail';
import { seeded } from './random';
import { texture } from './textures';

/**
 * Blossom, ferns, ivy and herbs: small pictures on bent cards. One material and one picture for all of them, so a whole
 * garden is one draw call. What needs a body (trunk, branches, thick leaves) stays with `Sculpt`.
 */
type Kind = 'blossom' | 'fern' | 'ivy' | 'herb';
/** Where each picture lies on the sheet: x, y, width, height in shares, from the top left. */
const CELL: Record<Kind, [number, number, number, number]> = { blossom: [0, 0, 0.5, 1], fern: [0.5, 0, 0.25, 1], ivy: [0.75, 0, 0.125, 1], herb: [0.875, 0, 0.125, 1] };
const W = 2048, H = 1024;

let sheet: THREE.Texture | null = null;
function draw(): THREE.Texture {
  if (sheet) return sheet;
  const k = DETAIL.lite ? 0.5 : 1, c = document.createElement('canvas'); c.width = W * k; c.height = H * k; const g = c.getContext('2d')!, r = seeded(2024); g.scale(k, k); g.lineCap = 'round';
  // The colour runs on under the cut-out edge, or a light seam shows where the picture is made smaller
  const into = (kind: Kind, base: string, f: (w: number, h: number) => void) => { const [x, y, w, h] = CELL[kind]; g.save(); g.beginPath(); g.rect(x * W, y * H, w * W, h * H); g.clip(); g.translate(x * W, y * H); g.fillStyle = base; g.fillRect(0, 0, w * W, h * H); f(w * W, h * H); g.restore(); };
  const leaf = (x: number, y: number, a: number, l: number, w: number, tone: string, rib = 'rgba(255,255,255,.22)') => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = tone; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w, -l * 0.25, w * 0.9, -l * 0.7, 0, -l); g.bezierCurveTo(-w * 0.9, -l * 0.7, -w, -l * 0.25, 0, 0); g.fill(); g.strokeStyle = rib; g.lineWidth = Math.max(1, w * 0.10); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -l * 0.92); g.stroke(); g.restore(); };
  const flower = (x: number, y: number, s: number, light: number) => {
    const turn = r() * 6.28, flat = 0.62 + r() * 0.38, lean = r() * 6.28; g.save(); g.translate(x, y); g.rotate(lean); g.scale(1, flat); g.rotate(turn);
    for (let i = 0; i < 5; i++) { g.save(); g.rotate((i / 5) * 6.283 + (r() - 0.5) * 0.16); const q = g.createRadialGradient(0, -s * 0.12, 0, 0, -s * 0.5, s * 0.72), v = light * (0.88 + r() * 0.2); q.addColorStop(0, `rgb(${200 * v},${112 * v},${156 * v})`); q.addColorStop(0.45, `rgb(${234 * v},${190 * v},${214 * v})`); q.addColorStop(1, `rgb(${255 * v},${232 * v},${242 * v})`); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 0.62, -s * 0.30, s * 0.52, -s * 1.02, s * 0.08, -s * 0.94); g.lineTo(0, -s * 0.84); g.lineTo(-s * 0.08, -s * 0.94); g.bezierCurveTo(-s * 0.52, -s * 1.02, -s * 0.62, -s * 0.30, 0, 0); g.fill(); g.restore(); }
    g.fillStyle = '#f4d38a'; for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = s * (0.12 + r() * 0.2); g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, Math.max(1, s * 0.045), 0, 7); g.fill(); } g.restore();
  };
  into('blossom', 'rgba(150,70,104,0.004)', (w, h) => {
    g.strokeStyle = '#3a2620'; const tips: [number, number][] = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28 + r() * 0.5, l = 250 + r() * 170; let x = w / 2, y = h / 2; g.lineWidth = 11; for (let j = 0; j < 4; j++) { const nx = x + (Math.cos(a) * l) / 4 + (r() - 0.5) * 60, ny = y + (Math.sin(a) * l) / 4 + (r() - 0.5) * 60; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); g.lineWidth *= 0.7; x = nx; y = ny; tips.push([x, y]); } }
    for (const [x, y] of tips) for (let i = 0; i < 2; i++) leaf(x + (r() - 0.5) * 60, y + (r() - 0.5) * 60, r() * 6.28, 70 + r() * 40, 17, ['#5d3a4a', '#6a4350', '#4c5a3c'][i % 3]);
    for (let pass = 0; pass < 3; pass++) for (const [x, y] of tips) for (let i = 0; i < 3; i++) { const px = x + (r() - 0.5) * 150, py = y + (r() - 0.5) * 150, s = 34 + r() * 22; if (Math.hypot(px - w / 2, py - h / 2) < 455) flower(px, py, s, 0.58 + pass * 0.21); }
  });
  into('fern', 'rgba(60,96,52,0.004)', (w, h) => { // One frond, foot at the bottom
    const n = 30; for (let i = 0; i < n; i++) { const t = i / (n - 1), y = h * (0.95 - 0.86 * t), len = w * 0.47 * Math.sin(Math.PI * Math.min(1, 0.13 + t * 0.87)) + 8; for (const e of [-1, 1]) { const m = Math.max(3, Math.round(len / 17)); for (let j = 0; j < m; j++) { const u = (j + 0.6) / m, x = w / 2 + e * len * u, py = y - len * u * 0.42; for (const f of [-1, 1]) leaf(x, py, e * 1.15 + f * 0.95, 20 * (1.15 - u * 0.7), 6.5, `rgb(${76 + r() * 34},${128 + r() * 44},${66 + r() * 26})`, 'rgba(0,0,0,0)'); } g.strokeStyle = '#5c7a3c'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w / 2 + e * len, y - len * 0.42); g.stroke(); } }
    g.strokeStyle = '#6d7a40'; g.lineWidth = 8; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, h * 0.08); g.stroke();
  });
  into('ivy', 'rgba(52,88,50,0.004)', (w, h) => { // Hangs: its foot is at the top
    const way = (t: number) => w / 2 + (Math.sin(t * 9) * 0.05 + Math.sin(t * 23 + 1) * 0.03) * w; g.strokeStyle = '#4a3c2a'; g.lineWidth = 5; g.beginPath(); g.moveTo(way(0), 0); for (let i = 1; i <= 24; i++) g.lineTo(way(i / 24), (i / 24) * h * 0.95); g.stroke();
    for (let i = 0; i < 96; i++) { const t = i / 96, x = way(t), y = t * h * 0.95, a = (i % 2 ? 1 : -1) * (0.9 + r() * 1.7), l = (54 + r() * 30) * (1.05 - t * 0.55), c = `rgb(${54 + r() * 50},${104 + r() * 60},${54 + r() * 26})`; for (const d of [-0.75, 0.75]) leaf(x, y, a + d, l * 0.62, l * 0.19, c, 'rgba(0,0,0,0)'); leaf(x, y, a, l, l * 0.24, c); }
  });
  into('herb', 'rgba(64,92,60,0.004)', (w, h) => { // Blades with small flowers, foot at the bottom
    for (let i = 0; i < 46; i++) { const x = w / 2 + (r() - 0.5) * w * 0.4, l = h * (0.3 + r() * 0.52), a = ((x - w / 2) / w) * 0.75 + (r() - 0.5) * 0.12 * (1.6 - l / h); leaf(x, h, a, l, 7 + r() * 6, `rgb(${66 + r() * 60},${110 + r() * 60},${64 + r() * 40})`); if (i % 3 === 0) { const fx = x + Math.sin(a) * l, fy = h - Math.cos(a) * l; for (let j = 0; j < 9; j++) { g.fillStyle = ['#c9a2f4', '#a678e6', '#e6d2ff'][j % 3]; g.beginPath(); g.arc(Math.min(w - 9, Math.max(9, fx + (r() - 0.5) * 16)), fy + j * 7, 6, 0, 7); g.fill(); } } }
  });
  sheet = texture(c, true, false); sheet.generateMipmaps = true; sheet.minFilter = THREE.LinearMipmapLinearFilter; return sheet;
}

const time = { value: 0 };
/** Moves all foliage of a map. Call once a frame. */
export const breathe = (t: number) => { time.value = t; };

let mat: THREE.MeshStandardMaterial | null = null;
/** Lit like everything else. Light falls through thin leaves, so their far side is never black, and the wind moves them. Shared by all maps: never dispose it. */
export function foliageMaterial(): THREE.MeshStandardMaterial {
  if (mat) return mat;
  mat = new THREE.MeshStandardMaterial({ map: draw(), vertexColors: true, roughness: 0.72, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.4, envMapIntensity: 0.6 }); mat.userData.noCast = true;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float w = uTime * 1.3 + position.x * 0.9 + position.z * 1.1; transformed += vec3(sin(w) + 0.5 * sin(w * 2.7 + position.y * 3.0), 0.35 * sin(w * 1.9), cos(w * 0.8)) * 0.016 * smoothstep(0.4, 1.6, position.y); }');
    // The side facing away uses the same normal, and a leaf keeps its size when it gets small on screen
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 px = vMapUv * vec2(2048.0, 1024.0); float lod = max(0.0, 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px))))); diffuseColor.a *= 1.0 + 0.28 * lod; }')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  mat.customProgramCacheKey = () => 'foliage'; return mat;
}

type V3 = [number, number, number];
/** Collects cards. `done` gives one shape for `Batcher.put(foliageMaterial(), ...)`. */
export class Foliage {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private col: number[] = [];
  private tint = new THREE.Color();

  /** A strip of the picture `kind` through `pts`, `wide` across. `side` is the direction across, `up` what the light is worked out from. */
  strip(kind: Kind, pts: THREE.Vector3[], side: THREE.Vector3, wide: number, up: (t: number) => THREE.Vector3, color: THREE.ColorRepresentation, shade: (t: number) => number = () => 1, flip = false) {
    const [cx, cy, cw, ch] = CELL[kind], c = this.tint.set(color), n = pts.length - 1, e = 0.004;
    const at = (i: number, s: number) => { const p = pts[i], t = i / n, v = flip ? t : 1 - t, u = up(t), k = shade(t); this.pos.push(p.x + side.x * wide * (s - 0.5), p.y + side.y * wide * (s - 0.5), p.z + side.z * wide * (s - 0.5)); this.nor.push(u.x, u.y, u.z); this.uv.push(cx + e + (cw - 2 * e) * s, 1 - (cy + e + (ch - 2 * e) * v)); this.col.push(c.r * k, c.g * k, c.b * k); };
    for (let i = 0; i < n; i++) { at(i, 0); at(i, 1); at(i + 1, 1); at(i, 0); at(i + 1, 1); at(i + 1, 0); }
  }

  /** A cloud of blossom round a point. Lit from outside in, so it has a bright and a dark side. */
  cloud(x: number, y: number, z: number, rad: number, r: () => number, tints: THREE.ColorRepresentation[]) {
    const n = DETAIL.lite ? 18 : 34, o = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), mid = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const v = 1 - (2 * (i + 0.5)) / n, h = Math.sqrt(1 - v * v), t = i * 2.4 + r(); o.set(Math.cos(t) * h, v, Math.sin(t) * h); mid.set(x + o.x * rad * 0.72, y + o.y * rad * 0.46, z + o.z * rad * 0.72);
      // Half of them lie on the cloud, half stand out of it
      const out = o.clone().addScaledVector(Y, 0.35).normalize(); a.crossVectors(i % 2 ? Y : new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5), out).normalize(); if (a.lengthSq() < 0.5) a.set(1, 0, 0); b.crossVectors(out, a); if (i % 3 === 0) b.lerp(out, 0.55).normalize();
      const s = rad * (0.74 + r() * 0.34) * (DETAIL.lite ? 1.3 : 1), k = 0.62 + 0.38 * (0.5 + 0.5 * o.y); this.strip('blossom', [mid.clone().addScaledVector(b, -s / 2), mid.clone().addScaledVector(b, s / 2)], a, s, () => out, tints[Math.floor(r() * tints.length)], () => k);
    }
  }

  /** Fronds out of one point that rise and bend over. */
  fern(x: number, y: number, z: number, n: number, long: number, r: () => number, color: THREE.ColorRepresentation) {
    const seg = DETAIL.lite ? 3 : 5;
    for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * 0.6, l = long * (0.7 + r() * 0.45), rise = 0.55 + r() * 0.6, d: V3 = [Math.cos(a), 0, Math.sin(a)], pts: THREE.Vector3[] = []; for (let k = 0; k <= seg; k++) { let q = 0, h = 0; for (let j = 0; j < k; j++) { const f = rise - ((j + 0.5) / seg) * (rise + 0.75); q += (Math.cos(f) * l) / seg; h += (Math.sin(f) * l) / seg; } pts.push(new THREE.Vector3(x + d[0] * q, y + h, z + d[2] * q)); }
      const k0 = 0.7 + r() * 0.4; this.strip('fern', pts, new THREE.Vector3(-d[2], 0, d[0]), l * 0.42, (t) => new THREE.Vector3(d[0] * (0.2 + t * 0.6), 0.9, d[2] * (0.2 + t * 0.6)).normalize(), color, (t) => k0 * (0.45 + 0.55 * t)); }
  }

  /** Crossed cards of blades and small flowers. */
  herb(x: number, y: number, z: number, tall: number, r: () => number, color: THREE.ColorRepresentation) {
    const a0 = r() * 3; for (let i = 0; i < 3; i++) { const a = a0 + i * 1.05, w = tall * 0.62; this.strip('herb', [new THREE.Vector3(x, y, z), new THREE.Vector3(x + (r() - 0.5) * 0.1, y + tall, z + (r() - 0.5) * 0.1)], new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), w, () => new THREE.Vector3(-Math.sin(a) * 0.35, 0.94, Math.cos(a) * 0.35), color, (t) => 0.5 + 0.5 * t); }
  }

  /** Ivy that hangs from a point. `out` pushes it off the wall at the top. */
  ivy(x: number, y: number, z: number, long: number, a: number, r: () => number, color: THREE.ColorRepresentation, out = 0.05) {
    const seg = DETAIL.lite ? 2 : 4, pts: THREE.Vector3[] = [], c = Math.cos(a), s = Math.sin(a); for (let k = 0; k <= seg; k++) { const t = k / seg; pts.push(new THREE.Vector3(x + c * out * Math.min(1, t * 3), y - long * t + (t < 0.01 ? 0.02 : 0), z + s * out * Math.min(1, t * 3))); }
    this.strip('ivy', pts, new THREE.Vector3(-s, 0, c), 0.16 + r() * 0.08, () => new THREE.Vector3(c * 0.85, 0.5, s * 0.85).normalize(), color, (t) => 1 - 0.3 * t, true);
  }

  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    this.pos = []; this.nor = []; this.uv = []; this.col = []; return g;
  }
}
