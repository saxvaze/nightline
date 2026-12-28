import * as THREE from 'three';
import { DETAIL } from '../world/detail';
import type { Box } from '../world/Collision';
import { seeded, smooth } from '../world/random';
import { canvas, noiseTexture, texture } from '../world/textures';
import { NORTH, climb, edgesAt, farHeight, groundAt, iceEdge, noise } from './mountainShape';

export const MOON = new THREE.Vector3(-0.56, 0.46, -0.58).normalize();
export const NIGHT = 0x0f1a2e, GUST = 0x5d7599;

/** Shared by the sky, the peaks, the ground and the snow, so the whole mountain changes weather at once. */
export interface Air {
  uTime: { value: number }; uMoon: { value: THREE.Vector3 }; uFog: { value: THREE.Color }; uThick: { value: number };
  /** 0 in clear air, 1 in a gust. */
  uGust: { value: number };
  /** Strength of the northern lights. */
  uAurora: { value: number }; uNoise: { value: THREE.Texture };
  /** Relief of snow, rock and ice: slope in red and green, height in blue, and one more mask each. */
  uSnow: { value: THREE.Texture }; uRock: { value: THREE.Texture }; uCracks: { value: THREE.Texture };
}

/** Noise that repeats after `nu` by `nv` cells, for pictures that must tile. About -1 to 1. */
function tiled(nu: number, nv: number, r: () => number) {
  const g = new Float32Array(nu * nv * 2); for (let i = 0; i < nu * nv; i++) { const a = r() * 6.2832; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); }
  return (u: number, v: number) => {
    const x = u * nu, y = v * nv, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, s = fx * fx * (3 - 2 * fx), t = fy * fy * (3 - 2 * fy);
    const i0 = ((ix % nu) + nu) % nu, i1 = (i0 + 1) % nu, j0 = (((iy % nv) + nv) % nv) * nu, j1 = ((((iy + 1) % nv) + nv) % nv) * nu;
    const a = g[(j0 + i0) * 2] * fx + g[(j0 + i0) * 2 + 1] * fy, b = g[(j0 + i1) * 2] * (fx - 1) + g[(j0 + i1) * 2 + 1] * fy, c = g[(j1 + i0) * 2] * fx + g[(j1 + i0) * 2 + 1] * (fy - 1), d = g[(j1 + i1) * 2] * (fx - 1) + g[(j1 + i1) * 2 + 1] * (fy - 1);
    return (a + (b - a) * s + (c + (d - c) * s - a - (b - a) * s) * t) * 1.45;
  };
}
/** Broken into angular cells: distance to the nearest edge, and which cell. Repeats after `n` cells. */
function shattered(n: number, r: () => number) {
  const p = new Float32Array(n * n * 2).map(() => 0.12 + r() * 0.76);
  return (u: number, v: number): [edge: number, id: number, dx: number, dy: number] => {
    const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y); let f1 = 9, f2 = 9, id = 0, ax = 0, ay = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = (((iy + j) % n + n) % n) * n + ((ix + i) % n + n) % n, dx = ix + i + p[k * 2] - x, dy = iy + j + p[k * 2 + 1] - y, d = Math.hypot(dx, dy); if (d < f1) { f2 = f1; f1 = d; id = k; ax = dx; ay = dy; } else if (d < f2) f2 = d; }
    return [f2 - f1, id, ax, ay];
  };
}
/** Flat faces that meet in sharp creases, as when stone breaks. Height of the face in cells, and which one. */
function chiselled(nu: number, nv: number, steep: number, r: () => number, R = 2) {
  const p = new Float32Array(nu * nv * 5).map((_, i) => (i % 5 < 2 ? 0.1 + r() * 0.8 : i % 5 === 2 ? r() * 0.5 : (r() - 0.5) * steep));
  return (u: number, v: number): [high: number, id: number] => {
    const x = u * nu, y = v * nv, ix = Math.floor(x), iy = Math.floor(y); let best = -9, id = 0;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const k = (((iy + j) % nv + nv) % nv) * nu + ((ix + i) % nu + nu) % nu, o = k * 5, dx = x - ix - i - p[o], dy = y - iy - j - p[o + 1], h = p[o + 2] + dx * p[o + 3] + dy * p[o + 4] - (dx * dx + dy * dy) * 0.42; if (h > best) { best = h; id = k; } }
    return [best, id];
  };
}
/** Slopes are stored up to this steep. */
const STEEP = 1.4;
/** Turns heights in metres into a tiling relief picture, so distance blurs it cleanly instead of making it crawl. */
function relief(size: number, metres: number, high: number, f: (u: number, v: number) => [height: number, mask: number], edges = 0): THREE.DataTexture {
  const h = new Float32Array(size * size), data = new Uint8Array(size * size * 4), k = size / metres / 2, m = size - 1, pack = (v: number) => Math.min(255, Math.max(0, Math.round((v / STEEP / 2 + 0.5) * 255)));
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) { const [a, b] = f(x / size, y / size); h[i] = a; data[i * 4 + 3] = Math.min(255, Math.max(0, b * 255)); }
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    data[i * 4] = pack((h[y * size + ((x + 1) & m)] - h[y * size + ((x - 1) & m)]) * k); data[i * 4 + 1] = pack((h[((y + 1) & m) * size + x] - h[((y - 1) & m) * size + x]) * k); data[i * 4 + 2] = Math.min(255, Math.max(0, (h[i] / high + 0.5) * 255));
  }
  // Edges stand out pale and hollows go dark, by the difference to the height round about: it reads even where no lamp shines
  if (edges) { let soft = h.slice(); for (const step of [1, size]) { const from = soft, to = new Float32Array(size * size), R = 7; for (let i = 0; i < size * size; i++) { const base = step === 1 ? i - (i & m) : i & m, at = step === 1 ? i & m : i >> Math.log2(size); let sum = 0; for (let q = -R; q <= R; q++) sum += from[base + ((at + q) & m) * step]; to[i] = sum / (R * 2 + 1); } soft = to; } for (let i = 0; i < size * size; i++) data[i * 4 + 3] = Math.min(255, Math.max(0, data[i * 4 + 3] + (h[i] - soft[i]) * edges * 255)); }
  const t = new THREE.DataTexture(data, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
/** Metres covered by one repeat of each. */
const SNOW_TILE = 6, ROCK_TILE = 5, ICE_TILE = 7;
/** Made once and kept: starting a mission again should not wait for them. */
let land: { snow: THREE.Texture; rock: THREE.Texture; cracks: THREE.Texture } | null = null;
function landTextures() {
  if (land) return land;
  // Snow: ripples across the wind, hard plates cut along it, and grain. The wind blows along u.
  const r = seeded(301), bend = tiled(3, 4, r), bend2 = tiled(9, 8, r), where = tiled(4, 5, r), plate = tiled(3, 13, r), plate2 = tiled(7, 27, r), lump = tiled(17, 15, r), grain = tiled(71, 71, r), dust = tiled(150, 150, r);
  const snow = relief(512, SNOW_TILE, 0.12, (u, v) => {
    const w = bend(u, v), t = u * 31 + w * 3.4 + bend2(u, v) * 0.7, f = t - Math.floor(t), wave = f < 0.72 ? smooth(0, 0.72, f) : 1 - smooth(0.72, 1, f), calm = smooth(-0.25, 0.4, where(u, v));
    const p = plate(u + w * 0.03, v + bend2(u, v) * 0.012) + plate2(u, v) * 0.35, cut = smooth(0.02, 0.2, p) * 0.7 + smooth(0.34, 0.44, p) * 0.5;
    return [wave * 0.011 * calm * (1 - cut * 0.7) + cut * 0.026 + lump(u, v) * 0.006 + grain(u, v) * 0.0022 + dust(u, v) * 0.0011, cut];
  });
  // Rock: broken faces in three sizes, a few long straight cracks, and level bedding.
  const q = seeded(302), big = chiselled(4, 5, 1.7, q), mid = chiselled(9, 12, 1.7, q), small = chiselled(24, 30, 1.5, q, 1), warp = tiled(5, 5, q), warp2 = tiled(23, 23, q), joint = shattered(3, q), bed = tiled(2, 13, q), pit = tiled(60, 60, q), rough = tiled(128, 128, q), shadeOf = new Float32Array(977).map(() => q() - 0.5);
  const rock = relief(512, ROCK_TILE, 1.1, (u, v) => {
    const a = u + warp(u, v) * 0.012 + warp2(u, v) * 0.002, b = v + warp(v, u) * 0.012 + warp2(v, u) * 0.002, [h, id] = big(a, b), [h2, id2] = mid(a + 0.13, b + 0.4), [h3] = small(a, b + 0.2), [e] = joint(a * 1, b), crack = smooth(0.03, 0.004, e) * smooth(-0.12, 0.2, warp(u + 0.3, v)), step = smooth(0.0, 0.05, bed(a + b * 0.0, b)) * smooth(-0.1, 0.3, warp(v + 0.2, u));
    return [h * 0.62 + h2 * 0.24 + h3 * 0.055 - crack * 0.05 + step * 0.022 + pit(u, v) * 0.004 + rough(u, v) * 0.002 - 0.42, 0.5 + shadeOf[id * 7 % 977] * 0.3 + shadeOf[(id2 * 3 + 50) % 977] * 0.26 - crack * 0.4 + warp2(u, v) * 0.1];
  }, 3.2);
  // Ice: white fracture lines (red), the milky sheets that hang from them (green), bubbles (blue), clouded patches (alpha).
  const c = seeded(303), S = 1024, data = new Uint8Array(S * S * 4), plates = shattered(4, c), shards = shattered(11, c), w1 = tiled(5, 5, c), w2 = tiled(17, 17, c), w3 = tiled(60, 60, c), cloud = tiled(7, 7, c), few = tiled(6, 6, c), beads = shattered(46, c), beads2 = shattered(110, c), size = new Float32Array(211).map(() => c());
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) {
    const u = x / S, v = y / S, a = u + w1(u, v) * 0.03 + w2(u, v) * 0.006 + w3(u, v) * 0.0012, b = v + w1(v, u) * 0.03 + w2(v, u) * 0.006, [e] = plates(a, b), [e2, id2] = shards(a + 0.3, b), on = size[id2 % 211] > 0.45 ? 1 : 0.15, some = smooth(0.0, 0.35, few(u, v));
    const [, k, bx, by] = beads(u, v), [, k2, cx, cy] = beads2(u, v), group = smooth(-0.05, 0.4, cloud(u, v)), rad = 0.08 + size[k % 211] ** 3 * 0.34, rad2 = 0.1 + size[k2 % 211] ** 2 * 0.25;
    data[i] = 255 * Math.min(1, smooth(0.022, 0.004, e) + smooth(0.034, 0.006, e2) * on * some * 0.75); data[i + 1] = 255 * Math.min(1, smooth(0.16, 0, e) ** 2 * 0.8 + smooth(0.14, 0, e2) ** 2 * on * some * 0.4);
    data[i + 2] = 255 * Math.max(group * (size[(k + 9) % 211] > 0.35 ? 1 : 0) * smooth(rad, rad * 0.72, Math.hypot(bx, by)), group * smooth(rad2, rad2 * 0.6, Math.hypot(cx, cy)) * 0.6 * (size[(k2 + 31) % 211] > 0.5 ? 1 : 0)); data[i + 3] = 255 * smooth(-0.1, 0.6, w1(u, v) + w2(u, v) * 0.5);
  }
  const cracks = new THREE.DataTexture(data, S, S); cracks.wrapS = cracks.wrapT = THREE.RepeatWrapping; cracks.minFilter = THREE.LinearMipmapLinearFilter; cracks.magFilter = THREE.LinearFilter; cracks.generateMipmaps = true; cracks.anisotropy = 8; cracks.needsUpdate = true;
  return (land = { snow, rock, cracks });
}
export const makeAir = (): Air => { const t = landTextures(); return { uTime: { value: 0 }, uMoon: { value: MOON }, uFog: { value: new THREE.Color(NIGHT) }, uThick: { value: 0.005 }, uGust: { value: 0 }, uAurora: { value: 1 }, uNoise: { value: noiseTexture(19) }, uSnow: { value: t.snow }, uRock: { value: t.rock }, uCracks: { value: t.cracks } }; };

/** The night sky as a function, so the ice can reflect it without drawing the world twice. */
export const SKY = (steps: number) => `
  uniform float uTime, uGust, uAurora; uniform vec3 uMoon, uFog; uniform sampler2D uNoise;
  float sh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 skyLight(vec3 d) {
    float y = d.y, m = dot(d, uMoon);
    vec3 col = mix(vec3(0.050, 0.105, 0.200), vec3(0.006, 0.012, 0.038), smoothstep(-0.02, 0.62, y));
    col += vec3(0.16, 0.26, 0.46) * pow(max(m, 0.0), 26.0) * 0.55 + vec3(0.5, 0.62, 0.85) * pow(max(m, 0.0), 420.0) * 0.5;
    if (y > 0.0) {
      vec2 g = d.xz / (y + 0.35) * 95.0, id = floor(g); float st = sh(id);
      col += step(0.993, st) * smoothstep(0.5, 0.06, length(fract(g) - 0.5)) * smoothstep(0.03, 0.3, y) * (0.55 + 0.45 * sin(uTime * 2.0 + st * 900.0)) * (0.6 + 1.6 * fract(st * 531.0)) * vec3(0.85, 0.93, 1.0);
      // Northern lights: a wavy curtain cut through at several heights and added up.
      vec2 p = d.xz / (y + 0.16); vec3 sum = vec3(0.0); float t = uTime * 0.006, grit = sh(gl_FragCoord.xy); // Grain instead of steps
      for (int i = 0; i < ${steps}; i++) {
        float h = (float(i) + grit) / ${steps.toFixed(1)}; vec2 q = p * (0.62 + h * 0.36);
        vec2 warp = texture2D(uNoise, q * 0.045 + vec2(t, -t * 0.6)).rb - 0.5;
        float line = q.y * 0.55 + q.x * 0.36 + warp.x * 4.6 + warp.y * 0.9, fold = abs(fract(line * 0.62 + 0.80) - 0.5) * 2.0;
        float ray = 0.12 + 1.1 * pow(texture2D(uNoise, vec2(q.x * 0.55 - q.y * 0.4 + warp.y, 0.3) + t * 3.0).g, 1.6);
        float patchy = 0.35 + 0.65 * smoothstep(0.36, 0.6, texture2D(uNoise, q * 0.028 + vec2(-t * 1.7, 0.4)).r);
        sum += mix(vec3(0.06, 1.0, 0.50), vec3(0.42, 0.20, 0.95), h * h) * pow(1.0 - fold, 8.0) * ray * patchy * exp(-h * 2.3);
      }
      col += sum * (${(5.2 / steps).toFixed(4)}) * uAurora * smoothstep(0.02, 0.26, y);
    }
    return col;
  }`;

export function mountainSky(air: Air): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(840, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...air },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP; ${SKY(16)}
      void main() {
        vec3 d = normalize(vP); vec3 col = skyLight(d);
        float disc = smoothstep(0.99925, 0.9995, dot(d, uMoon)); col = mix(col, vec3(1.9, 2.0, 2.15) * (0.78 + 0.22 * texture2D(uNoise, d.xy * 9.0).r), disc);
        col = mix(col, uFog, smoothstep(0.02, -0.05, d.y) * 0.8);
        gl_FragColor = vec4(mix(col, uFog, smoothstep(0.0, 0.35, uGust)), 1.0);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = -2;
  return m;
}

/** The valley, the range across it, and the lights of the people who live there. Sinks as the player climbs. */
export class Valley {
  readonly group = new THREE.Group();
  /** 0 asleep, 1 every window lit. */
  readonly awake = { value: 0 };

  constructor(private air: Air) {
    // Rings round the middle of the path, so the skyline is equally fine in every direction.
    const A = DETAIL.lite ? 360 : 720, rings = [46]; while (rings[rings.length - 1] < 830) rings.push(rings[rings.length - 1] + 7 + rings.length * 0.33); const pos = new Float32Array(A * rings.length * 3), idx: number[] = [], tops: [number, number, number][] = [];
    rings.forEach((r, j) => { for (let i = 0; i < A; i++) { const a = (i / A) * 6.28318, x = 5 + Math.cos(a) * r, z = -128 + Math.sin(a) * r; pos.set([x, farHeight(x, z), z], (j * A + i) * 3); if (j < rings.length - 1) { const k = j * A + i, n = j * A + ((i + 1) % A); idx.push(k, n, k + A, n, n + A, k + A); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const land = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...air },
      vertexShader: 'varying vec3 vN, vW, vO; varying float vD; void main() { vO = position; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `
        varying vec3 vN, vW, vO; varying float vD; uniform vec3 uMoon, uFog; uniform float uGust, uAurora, uTime; uniform sampler2D uNoise, uRock;
        vec2 slopeOf(vec4 t) { return (t.rg - 0.5) * 2.8; }
        void main() {
          vec3 n = normalize(vN), w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; float a = texture2D(uNoise, vO.xz * 0.004).r, b = texture2D(uNoise, vO.xz * 0.021 + vO.y * 0.006).g;
          // The same rock as underfoot, twice, at the size of buttresses and of gullies
          vec3 g = vec3(0.0); float high = 0.0, tone = 0.0;
          for (int i = 0; i < 2; i++) { float k = i == 0 ? 0.0052 : 0.019; vec4 x = texture2D(uRock, vO.zy * vec2(k, k * 0.62)), y = texture2D(uRock, vO.xz * k), z = texture2D(uRock, vO.xy * vec2(k, k * 0.62)); vec2 sx = slopeOf(x), sy = slopeOf(y), sz = slopeOf(z); g += (w.x * vec3(0.0, sx.y, sx.x) + w.y * vec3(sy.x, 0.0, sy.y) + w.z * vec3(sz.x, sz.y, 0.0)) * (i == 0 ? 0.9 : 0.55); high += dot(w, vec3(x.b, y.b, z.b)) * 0.5; tone += dot(w, vec3(x.a, y.a, z.a)) * 0.5; }
          vec3 s = normalize(n - (g - n * dot(g, n)) * 0.85);
          float snow = smoothstep(0.42, 0.62, s.y * 0.75 + n.y * 0.25 + (a - 0.5) * 0.4 + (0.5 - high) * 0.35 + smoothstep(40.0, 260.0, vO.y) * 0.10);
          // The moon stands behind most of what is seen, so half of the shape is told by light from the side: soft, as from a bright sky.
          vec3 out_ = normalize(vec3(vW.x - cameraPosition.x, 0.0, vW.z - cameraPosition.z)), side = normalize(vec3(out_.z, 0.0, -out_.x) * 0.9 + vec3(0.0, 0.55, 0.0) - out_ * 0.35);
          float lit = max(dot(s, uMoon), 0.0), form = max(dot(s, side), 0.0);
          float wood = smoothstep(-22.0, -60.0, vO.y + (a - 0.5) * 70.0) * smoothstep(0.35, 0.55, b * 0.6 + texture2D(uNoise, vO.xz * 0.055).g * 0.5) * smoothstep(0.55, 0.75, n.y);
          vec3 base = mix(mix(vec3(0.05, 0.055, 0.068) + tone * vec3(0.12, 0.12, 0.125), vec3(0.72, 0.80, 0.95), snow), vec3(0.020, 0.032, 0.042), wood);
          vec3 col = base * (vec3(0.80, 0.90, 1.12) * lit * 0.42 + vec3(0.34, 0.48, 0.80) * form * form * 0.30 + vec3(0.026, 0.050, 0.110) * (0.45 + 0.55 * s.y) + vec3(0.004, 0.050, 0.030) * uAurora * max(s.y, 0.0));
          // Air between the ranges, and mist lying in the valley
          float haze = 1.0 - exp(-pow(vD * 0.00125, 1.7)), mist = smoothstep(-34.0, -74.0, vO.y + (texture2D(uNoise, vO.xz * 0.0045 + vec2(uTime * 0.0006, 0.0)).r - 0.5) * 50.0) * smoothstep(120.0, 330.0, vD);
          col = mix(col, vec3(0.034, 0.072, 0.145), haze * 0.82); col = mix(col, vec3(0.055, 0.095, 0.165), mist * 0.72);
          gl_FragColor = vec4(mix(col, uFog, smoothstep(0.0, 0.3, uGust)), 1.0);
        }`,
    }));
    land.frustumCulled = false;
    // Snow blown off the summits, always the same way
    const P = A; for (let j = 8; j < rings.length - 1; j++) for (let i = 0; i < A; i += 1) { const k = j * A + i, y = pos[k * 3 + 1]; if (y < 150) continue; let top = true; for (let q = -5; q <= 5 && top; q++) for (let p = -9; p <= 9; p++) { const jj = j + q; if (jj < 0 || jj >= rings.length) continue; if (pos[(jj * P + ((i + p + P) % P)) * 3 + 1] > y) { top = false; break; } } if (top) tops.push([pos[k * 3], y, pos[k * 3 + 2]]); }
    tops.sort((p, q) => q[1] - p[1]); const flags = tops.slice(0, 26), pg = new THREE.InstancedBufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.35, 0, 1, -0.35, 0, 1, 0.65, 0, 0, 0.65, 0], 3)); pg.setIndex([0, 1, 2, 0, 2, 3]); pg.setAttribute('aTop', new THREE.InstancedBufferAttribute(new Float32Array(flags.flatMap(([x, y, z], i) => [x, y, z, i])), 4)); pg.instanceCount = flags.length;
    const plumes = new THREE.Mesh(pg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...air },
      vertexShader: 'attribute vec4 aTop; varying vec2 vP; varying float vK, vD; void main() { vP = position.xy + vec2(0.0, 0.35); vK = aTop.w; float L = 110.0 + 60.0 * fract(aTop.w * 0.37); vec3 p = aTop.xyz + vec3(0.976, 0.05, 0.218) * (position.x * L - 6.0) + vec3(0.0, position.y * 34.0 * (0.35 + position.x), 0.0); vec4 mv = modelViewMatrix * vec4(p, 1.0); vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D uNoise; uniform float uTime, uGust; varying vec2 vP; varying float vK, vD; void main() { float t = uTime * 0.05, a = texture2D(uNoise, vec2(vP.x * 0.55 - t, vP.y * 0.5 + vK * 0.17)).r, b = texture2D(uNoise, vec2(vP.x * 1.3 - t * 1.9, vP.y * 1.1 + vK * 0.4)).r; float y = (vP.y - 0.34) / (0.12 + vP.x * 0.5), body = exp(-y * y * 3.0) * smoothstep(0.0, 0.04, vP.x) * pow(max(0.0, 1.0 - vP.x), 1.6); float d = body * smoothstep(0.30, 0.72, a * 0.6 + b * 0.5); gl_FragColor = vec4(vec3(0.30, 0.42, 0.62), d * 0.75 * (1.0 - smoothstep(0.0, 0.3, uGust))); }',
    }));
    plumes.frustumCulled = false; plumes.renderOrder = 1; this.group.add(plumes);

    // Farmhouse and village windows along the valley floor, each with its own moment to wake
    const r = seeded(88), spots: number[] = [], state: number[] = [];
    const villages: [number, number, number, number][] = [[-380, -10, 44, 80], [-350, -130, 34, 60], [-420, -250, 60, 150], [-360, -350, 44, 90], [-455, -400, 40, 60], [-400, 130, 50, 60]];
    for (const [cx, cz, size, n] of villages) for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * size, x = cx + Math.cos(a) * d * 0.7, z = cz + Math.sin(a) * d * 1.6;
      spots.push(x, farHeight(x, z) + 2.5, z); state.push(r(), r() < 0.1 ? 1 : 0, 0.6 + r() * 0.8);
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3)); lg.setAttribute('aState', new THREE.Float32BufferAttribute(state, 3));
    const lights = new THREE.Points(lg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...air, uAwake: this.awake },
      vertexShader: `attribute vec3 aState; uniform float uAwake, uTime; varying float vOn; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vOn = max(aState.y * 0.7, smoothstep(aState.x, aState.x + 0.04, uAwake * 1.05)) * aState.z * (0.9 + 0.1 * sin(uTime * 3.0 + aState.x * 90.0)); gl_PointSize = clamp(3600.0 / -mv.z, 5.0, 18.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'uniform float uGust; varying float vOn; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.62, 0.28) * vOn * (smoothstep(0.42, 0.1, r) * 3.6 + exp(-r * r * 6.0) * 0.45) * (1.0 - smoothstep(0.0, 0.3, uGust)) * step(r, 1.0), 1.0); }',
    }));
    lights.frustumCulled = false;
    this.group.add(land, lights);
  }

  update(eye: THREE.Vector3) { this.group.position.y = -climb(eye.z); void this.air; }
}

const MAP = { x0: -34, z0: 8, w: 64, d: 272 };
/** Where the wind comes from: the valley. Drifts trail off along it. */
const WIND = { x: 0.976, z: 0.218 };
export interface Tracks {
  /** Where everybody walks. */
  path: [number, number][];
  /** Where the snow groomer drove, and where two people passed on skis. */
  road: [number, number][]; skis: [number, number][];
  /** Places the snow must stay flat: middle and radius. Pads, doors, floors. */
  clear: [x: number, z: number, r: number][];
  /** x0, x1, z0, z1 of floors under a roof. */
  roofs: [number, number, number, number][];
}
const curve = (list: [number, number][]) => { const c = new THREE.CatmullRomCurve3(list.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'); c.arcLengthDivisions = 600; return c; };

/**
 * What the weather and the people have done to the snow, worked out once from the solid boxes.
 * `marks`: long moon shadows (red), the trodden path (green), ice (blue). Only seen beyond the reach of the real shadows.
 * `lay`: snow banked against everything that stands in it: slope (red, green), shade at the foot (blue), height (alpha).
 * `lanes`: distance to the groomer's road and to the ski track. `prints`: one boot print for each half metre.
 */
export class SnowBed {
  readonly marks: THREE.Texture; readonly lay: THREE.DataTexture; readonly lanes: THREE.DataTexture; readonly prints: THREE.DataTexture;
  private static K = 8;
  private w = MAP.w * SnowBed.K; private h = MAP.d * SnowBed.K; private high = new Float32Array(this.w * this.h);

  constructor(boxes: Box[], private t: Tracks) {
    const path = curve(t.path), K = SnowBed.K, { w, h } = this, shade = new Float32Array(w * h);
    this.marks = this.paint(boxes, path);
    for (const b of boxes) {
      const bw = b.maxX - b.minX, bd = b.maxZ - b.minZ, H = Math.min(4, b.maxY);
      if (!b.bulletproof || H < 0.3 || b.minY > 0.2 || bw > 26 || bd > 26) continue;
      const thin = Math.min(1, Math.max(bw, bd) / 0.9), base = Math.min(0.4, 0.1 + 0.15 * H) * (0.45 + 0.55 * thin), wide = (0.24 + 0.2 * H) * (0.5 + 0.5 * thin), tail = (0.5 + 1.05 * H) * thin, reach = Math.max(1.2, tail) + 0.4;
      const x0 = Math.max(0, Math.floor((b.minX - reach - MAP.x0) * K)), x1 = Math.min(w - 1, Math.ceil((b.maxX + reach - MAP.x0) * K)), z0 = Math.max(0, Math.floor((MAP.z0 - b.maxZ - reach) * K)), z1 = Math.min(h - 1, Math.ceil((MAP.z0 - b.minZ + reach) * K));
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
        const x = MAP.x0 + (i + 0.5) / K, z = MAP.z0 - (j + 0.5) / K, sx = x > b.maxX ? x - b.maxX : x < b.minX ? x - b.minX : 0, sz = z > b.maxZ ? z - b.maxZ : z < b.minZ ? z - b.minZ : 0, d = Math.hypot(sx, sz), lee = d ? (sx * WIND.x + sz * WIND.z) / d : 0, k = j * w + i;
        const bumpy = 0.7 + 0.6 * noise(x * 1.3 + b.minX, z * 1.3), v = Math.max(base * Math.exp(-((d / wide) ** 1.5)) * (0.8 + 0.2 * lee), base * 0.85 * smooth(0.1, 1, lee) * Math.max(0, 1 - d / tail) ** 1.6) * bumpy;
        if (v > this.high[k]) this.high[k] = v;
        const s = Math.exp(-d / 0.32); if (s > shade[k]) shade[k] = s;
      }
    }
    // Nothing piles up on the path, on pads, in doors or under a roof
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i; if (this.high[k] < 0.002) continue;
      const x = MAP.x0 + (i + 0.5) / K, z = MAP.z0 - (j + 0.5) / K; let f = 1;
      for (const [cx, cz, r] of t.clear) if (Math.abs(x - cx) < r + 0.8 && Math.abs(z - cz) < r + 0.8) f = Math.min(f, smooth(r, r + 0.7, Math.hypot(x - cx, z - cz)));
      for (const q of t.roofs) if (x > q[0] && x < q[1] && z > q[2] && z < q[3]) f = 0;
      this.high[k] *= f;
    }
    for (let p = 0; p < 2; p++) for (const step of [1, w]) { const from = this.high.slice(); for (let k = step; k < w * h - step; k++) this.high[k] = (from[k - step] + from[k] * 2 + from[k + step]) / 4; }
    const lay = new Uint8Array(w * h * 4), pack = (v: number) => Math.min(255, Math.max(0, Math.round((v / STEEP / 2 + 0.5) * 255)));
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
      const l = this.high[i ? k - 1 : k], r = this.high[i < w - 1 ? k + 1 : k], a = this.high[j ? k - w : k], c = this.high[j < h - 1 ? k + w : k];
      lay[k * 4] = pack(((r - l) * K) / 2); lay[k * 4 + 1] = pack(((a - c) * K) / 2); lay[k * 4 + 2] = shade[k] * 255; lay[k * 4 + 3] = Math.min(255, this.high[k] * 510);
    }
    this.lay = this.data(lay, w, h, THREE.LinearFilter);
    this.lanes = this.lines(curve(t.road), curve(t.skis));
    this.prints = this.walk(path);
  }

  private data(d: Uint8Array, w: number, h: number, filter: THREE.MagnificationTextureFilter) { const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, w, h); t.magFilter = filter; t.minFilter = filter; t.needsUpdate = true; return t; }

  /** Height of the snow to draw. Under a roof it dips below the floor, so a bank outside never shows through the foot of a wall. */
  drawn(x: number, z: number) {
    if (!this.t.roofs.some((q) => x > q[0] && x < q[1] && z > q[2] && z < q[3])) return this.at(x, z);
    let m = 0; for (const i of [-0.5, 0, 0.5]) for (const j of [-0.6, 0, 0.6]) m = Math.max(m, this.at(x + i, z + j)); return -m * 1.3;
  }

  /** How deep the snow lies against things at a place. */
  at(x: number, z: number) {
    const K = SnowBed.K, i = Math.floor((x - MAP.x0) * K), j = Math.floor((MAP.z0 - z) * K);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : this.high[j * this.w + i];
  }

  private paint(boxes: Box[], path: THREE.CatmullRomCurve3): THREE.Texture {
    const W = MAP.w * 8, H = MAP.d * 8, [c, g] = canvas(W, H), X = (x: number) => (x - MAP.x0) * 8, Y = (z: number) => (MAP.z0 - z) * 8, dx = -MOON.x / MOON.y, dz = -MOON.z / MOON.y;
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    // Soft edges come from drawing small and stretching. Canvas shadows would do it too, but hundreds of them this size overwhelm the graphics card.
    const layer = (small: number) => { const [lc, l] = canvas(W / small, H / small); l.scale(1 / small, 1 / small); return { l, done: () => g.drawImage(lc, 0, 0, W, H) }; };
    const cast = layer(2), wash = layer(4), lake = layer(2);
    const poly = (l: CanvasRenderingContext2D, color: string, pts: [number, number][]) => { l.fillStyle = color; l.beginPath(); pts.forEach(([x, z], i) => (i ? l.lineTo(X(x), Y(z)) : l.moveTo(X(x), Y(z)))); l.closePath(); l.fill(); };
    for (const b of boxes) {
      const w = b.maxX - b.minX, d = b.maxZ - b.minZ, h = Math.min(9, b.maxY);
      if (!b.bulletproof || b.maxY < 0.3 || b.minY > 3.2 || w > 26 || d > 26) continue;
      const ox = dx * h, oz = dz * h;
      // Outline of the base joined to the same outline pushed along the light (which runs towards +x and +z)
      poly(cast.l, `rgba(${b.minY > 0.1 ? 70 : 210},0,0,1)`, [[b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX + ox, b.minZ + oz], [b.maxX + ox, b.maxZ + oz], [b.minX + ox, b.maxZ + oz], [b.minX, b.maxZ]]);
    }
    const L = path.getLength(); for (let s = 0; s < L; s += 0.5) { const p = path.getPointAt(s / L); wash.l.fillStyle = 'rgba(0,120,0,.2)'; wash.l.beginPath(); wash.l.ellipse(X(p.x), Y(p.z), 6 + noise(s * 0.3, 1) * 5, 7, 0, 0, 7); wash.l.fill(); }
    const shore: [number, number][] = []; for (let i = 0; i < 180; i++) { const a = (i / 180) * 6.2832; let k = 1; for (let n = 0; n < 6; n++) k /= iceEdge(-2 + Math.cos(a) * 21.5 * k, -178 + Math.sin(a) * 20.5 * k); shore.push([-2 + Math.cos(a) * 21.5 * k, -178 + Math.sin(a) * 20.5 * k]); }
    poly(lake.l, 'rgb(0,0,255)', shore); for (const l of [cast, wash, lake]) l.done();
    const t = texture(c, false, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false;
    return t;
  }

  /** Signed distance to each line, 4 to the metre, and how sure it is (nothing away from the line). */
  private lines(road: THREE.CatmullRomCurve3, skis: THREE.CatmullRomCurve3) {
    const K = 4, w = MAP.w * K, h = MAP.d * K, out = new Uint8Array(w * h * 4), best = new Float32Array(w * h);
    [road, skis].forEach((c, n) => {
      const R = n ? 1 : 3, L = c.getLength(); best.fill(9);
      for (let s = 0; s < L; s += 0.12) {
        const p = c.getPointAt(s / L), t = c.getTangentAt(s / L), end = smooth(0, 3, Math.min(s, L - s));
        for (let j = Math.floor((MAP.z0 - p.z - R) * K); j <= (MAP.z0 - p.z + R) * K; j++) for (let i = Math.floor((p.x - R - MAP.x0) * K); i <= (p.x + R - MAP.x0) * K; i++) {
          if (i < 0 || j < 0 || i >= w || j >= h) continue;
          const x = MAP.x0 + (i + 0.5) / K - p.x, z = MAP.z0 - (j + 0.5) / K - p.z, d = Math.hypot(x, z), k = j * w + i; if (d >= best[k] || d > R) continue;
          best[k] = d; out[k * 4 + n] = Math.round(((x * -t.z + z * t.x) / R / 2 + 0.5) * 255); out[k * 4 + 2 + n] = 255 * smooth(R, R * 0.78, d) * end;
        }
      }
    });
    return this.data(out, w, h, THREE.LinearFilter);
  }

  /** Boots: place inside the cell, which way they point, left or right. */
  private walk(path: THREE.CatmullRomCurve3) {
    const w = MAP.w * 2, h = MAP.d * 2, out = new Uint8Array(w * h * 4), r = seeded(5), L = path.getLength();
    const put = (x: number, z: number, a: number, right: boolean) => { const i = (x - MAP.x0) * 2, j = (MAP.z0 - z) * 2; if (i < 0 || j < 0 || i >= w || j >= h) return; out.set([(i % 1) * 255, (j % 1) * 255, (((a / 6.2832) % 1) + 1) % 1 * 255, right ? 255 : 130], (Math.floor(j) * w + Math.floor(i)) * 4); };
    for (const lane of [-0.62, 0.02, 0.7]) for (let s = r(), k = 0; s < L; s += 0.6 + r() * 0.16, k++) {
      const p = path.getPointAt(s / L), t = path.getTangentAt(s / L), side = lane + Math.sin(s * 0.23 + lane * 5) * 0.22 + (k % 2 ? 0.12 : -0.12) + (r() - 0.5) * 0.05;
      if (r() < 0.06) continue; put(p.x - t.z * side, p.z + t.x * side, Math.atan2(t.x, -t.z) + (r() - 0.5) * 0.22 + (k % 2 ? 0.12 : -0.12), k % 2 > 0);
    }
    // The patrol: out from the path and back in wide loops
    for (let n = 0; n < 26; n++) {
      const u = r(), p = path.getPointAt(u), side = r() < 0.5 ? -1 : 1, R = 3 + r() * 4, turn = 1.2 + r() * 3.6, a0 = side < 0 ? 0 : Math.PI;
      for (let a = 0, k = 0; a < turn; a += 0.68 / R, k++) { const e = R + (k % 2 ? 0.12 : -0.12); put(p.x + side * R + Math.cos(a0 + a) * e, p.z + Math.sin(a0 + a) * e, a0 + a + Math.PI + (r() - 0.5) * 0.2, k % 2 > 0); }
    }
    return this.data(out, w, h, THREE.NearestFilter);
  }
}

/** Snow, rock and their glitter as functions: the ground, the cliffs and every boulder are the same stuff. */
export const LAND = /* glsl */`
  uniform sampler2D uSnow, uRock, uCracks;
  vec2 slopeOf(vec4 t) { return (t.rg - 0.5) * ${(STEEP * 2).toFixed(1)}; }
  // Worked by the wind: slope, height from 0 to 1, and hard crust.
  void snowAt(vec2 p, float near, out vec2 slope, out float high, out float crust) {
    const mat2 M = mat2(0.83, 0.558, -0.558, 0.83);
    vec4 a = texture2D(uSnow, p / ${SNOW_TILE.toFixed(1)}), b = texture2D(uSnow, M * p / 34.0 + 0.37, 4.0), c = texture2D(uSnow, p.yx / 1.3);
    float k = mix(0.25, 1.0, smoothstep(0.34, 0.62, texture2D(uNoise, p * 0.019 + 0.1).r));
    slope = slopeOf(a) * k + slopeOf(b) * M * 0.8 + slopeOf(c).yx * 0.22 * near; high = mix(0.5, a.b, k); crust = a.a * k;
  }
  // Rock from three sides, at two sizes. grad is the slope in the world, high from 0 to 1, tone the shade of the stone.
  void rockAt(vec3 p, vec3 n, out vec3 grad, out float high, out float tone) {
    vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; const float K = 1.0 / ${ROCK_TILE.toFixed(1)};
    vec4 x = texture2D(uRock, p.zy * K), y = texture2D(uRock, p.xz * K), z = texture2D(uRock, p.xy * K), x2 = texture2D(uRock, p.zy * 0.047 + 0.3), y2 = texture2D(uRock, p.xz * 0.047 + 0.3), z2 = texture2D(uRock, p.xy * 0.047 + 0.3);
    vec2 sx = slopeOf(x) + slopeOf(x2), sy = slopeOf(y) + slopeOf(y2), sz = slopeOf(z) + slopeOf(z2);
    grad = w.x * vec3(0.0, sx.y, sx.x) + w.y * vec3(sy.x, 0.0, sy.y) + w.z * vec3(sz.x, sz.y, 0.0);
    high = dot(w, vec3(x.b, y.b, z.b)) * 0.6 + dot(w, vec3(x2.b, y2.b, z2.b)) * 0.4; tone = dot(w, vec3(x.a, y.a, z.a)) * 0.55 + dot(w, vec3(x2.a, y2.a, z2.a)) * 0.45;
  }
  vec3 stone(float high, float tone, vec3 p) {
    vec3 c = mix(vec3(0.060, 0.064, 0.074), vec3(0.50, 0.50, 0.50), smoothstep(0.12, 1.0, tone)); // Rusty where water runs out of it
    c = mix(c, vec3(0.20, 0.145, 0.105), smoothstep(0.52, 0.75, texture2D(uNoise, vec2(p.x + p.z, p.y * 0.5) * 0.11).g) * 0.55);
    return c * (0.7 + 0.5 * smoothstep(0.2, 0.8, high));
  }
  // A crystal here and there happens to face you. The cells grow with distance, so it never turns into noise.
  float glitter(vec2 p, vec3 eye, float far) {
    float s = exp2(floor(log2(max(far, 1.0) * 0.55))), k = 60.0 / max(s, 1.0); vec2 q = p * k, cell = floor(q); float pick = sh(cell), when = sh(cell + floor(eye.xz * 38.0));
    return step(0.972, pick) * step(0.86, when) * smoothstep(0.36, 0.1, length(fract(q) - 0.5 - (vec2(pick, fract(pick * 37.0)) - 0.5) * 0.3)) * (1.0 - smoothstep(12.0, 30.0, far));
  }
  // Loose snow running over the ground in snakes, all from one side: the first sign of a gust.
  float running(vec2 p) {
    float t = uTime * (0.5 + 1.2 * step(0.02, uGust)), w = texture2D(uNoise, vec2(p.x * 0.022 - t * 0.25, p.y * 0.05)).r - 0.5, wide = texture2D(uNoise, vec2(p.x * 0.012 - t * 0.36, p.y * 0.021)).r;
    float a = texture2D(uNoise, vec2(p.x * 0.028 - t * 0.55, p.y * 0.34 + w * 0.9)).r, b = texture2D(uNoise, vec2(p.x * 0.06 - t * 0.9, p.y * 0.8 + w * 1.6)).g;
    return smoothstep(0.50 - uGust * 0.16, 0.78, a * 0.72 + b * 0.36) * smoothstep(0.36 - uGust * 0.2, 0.6, wide);
  }`;

/** Snow, rock and ice in one surface. Lit by the lamps like everything else; the ice also carries the sky. */
function groundMaterial(air: Air, bed: SnowBed): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, envMapIntensity: 0.6 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, { uMarks: { value: bed.marks }, uLay: { value: bed.lay }, uLanes: { value: bed.lanes }, uPrints: { value: bed.prints } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG, vGN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position; vGN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vG, vGN; uniform sampler2D uMarks, uLay, uLanes, uPrints; float gIce, gClear, gRock, gWhite; vec3 gN;
        ${SKY(7)} ${LAND}
        vec2 onMapUv(vec2 p) { return vec2((p.x - ${MAP.x0.toFixed(1)}) / ${MAP.w.toFixed(1)}, (${MAP.z0.toFixed(1)} - p.y) / ${MAP.d.toFixed(1)}); }
        // Sole of a boot, y forwards: how deep, in metres, with the rim it pushed up.
        float boot(vec2 q, float side) {
          q.x -= side * 0.10 * q.y * q.y * 4.0;
          float d = min((length(vec2(q.x / 0.056, (q.y - 0.068) / 0.090)) - 1.0) * 0.060, (length(vec2(q.x / 0.043, (q.y + 0.092) / 0.056)) - 1.0) * 0.046); d = min(d, max(abs(q.x + side * 0.004) - 0.041, abs(q.y) - 0.10)) + 0.004;
          float in_ = smoothstep(0.014, -0.012, d), rim = d - 0.024;
          return in_ * (-0.050 + 0.0035 * smoothstep(-0.2, 0.6, sin(q.y * 210.0 + abs(q.x) * 60.0))) + 0.006 * exp(-rim * rim * 2600.0);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 gp = vG.xz; float far = length(vViewPosition), near = 1.0 - smoothstep(8.0, 20.0, far); vec3 eye = normalize(cameraPosition - vG);
        bool onMap = gp.x > -33.5 && gp.x < 29.5 && gp.y < 7.5 && gp.y > -263.5; vec2 mapUv = onMapUv(gp);
        vec3 marks = onMap ? texture2D(uMarks, mapUv).rgb : vec3(0.0); vec4 lay = onMap ? texture2D(uLay, mapUv) : vec4(0.5, 0.5, 0.0, 0.0), lanes = onMap ? texture2D(uLanes, mapUv) : vec4(0.0);
        vec2 slope; float high, crust, big = texture2D(uNoise, gp * 0.017).r; snowAt(gp, near, slope, high, crust);
        float tread = marks.g * (1.0 - smoothstep(0.45, 0.6, marks.b)), bank = smoothstep(0.04, 0.3, lay.a), dent = 0.0, sunk = 0.0;
        slope *= mix(1.0, 0.45, max(bank, tread));
        // Groomer: two belts of cross bars and a combed strip between them, half blown over
        float left = smoothstep(0.30, 0.55, texture2D(uNoise, gp * vec2(0.05, 0.11) + 0.6).r * 0.8 + high * 0.25), rx = (lanes.r - 0.5) * 6.0, belt = smoothstep(0.42, 0.36, abs(abs(rx) - 0.96)), comb = smoothstep(0.62, 0.5, abs(rx)) + smoothstep(1.36, 1.42, abs(rx)) * smoothstep(1.95, 1.8, abs(rx));
        float bar = fract(gp.y * 5.0), road = lanes.b * left, fade = 1.0 - smoothstep(10.0, 34.0, far);
        slope = mix(slope, slope * 0.4 + vec2(cos(rx * 78.0) * 0.55 * fade, 0.0), comb * road); slope = mix(slope, slope * 0.3 + vec2(0.0, (smoothstep(0.0, 0.12, bar) * smoothstep(0.42, 0.3, bar) - smoothstep(0.5, 0.62, bar) * smoothstep(0.95, 0.8, bar)) * 1.1 * fade), belt * road);
        sunk += belt * road * (0.35 + 0.35 * smoothstep(0.3, 0.5, bar) * fade); slope.x += (smoothstep(0.09, 0.0, abs(abs(rx) - 0.58)) - smoothstep(0.09, 0.0, abs(abs(rx) - 1.36))) * sign(rx) * -0.8 * road;
        // Skis: two narrow grooves, and pole holes beside them
        float sx = (lanes.g - 0.5) * 2.0, groove = abs(abs(sx) - 0.14), ski = lanes.a * smoothstep(0.26, 0.42, texture2D(uNoise, gp * 0.07).r) * (1.0 - bank); slope.x += sign(abs(sx) - 0.14) * sign(sx) * smoothstep(0.075, 0.045, groove) * smoothstep(0.012, 0.036, groove) * 1.0 * ski; sunk += smoothstep(0.05, 0.03, groove) * 0.55 * ski;
        if (near > 0.0 && onMap) { // Boot prints: the four cells around this point
          vec2 cell = (gp - vec2(${MAP.x0.toFixed(1)}, ${MAP.z0.toFixed(1)})) * vec2(2.0, -2.0), base = floor(cell - 0.5);
          for (int i = 0; i < 4; i++) {
            vec2 c = base + vec2(float(i & 1), float(i >> 1)); vec4 t = texelFetch(uPrints, ivec2(c), 0); if (t.a < 0.1) continue;
            vec2 v = (cell - c - t.rg) * vec2(0.5, -0.5); float a = t.b * 6.2832, side = t.a > 0.7 ? 1.0 : -1.0; vec2 f = vec2(sin(a), -cos(a)), sd = vec2(cos(a), sin(a)); // Forwards and right
            vec2 q = vec2(dot(v, sd), dot(v, f)); if (dot(q, q) > 0.05) continue; float h0 = boot(q, side), hx = boot(q + vec2(0.006, 0.0), side), hy = boot(q + vec2(0.0, 0.006), side);
            slope = mix(slope, slope * 0.3, smoothstep(0.0, -0.02, h0)) + (sd * (hx - h0) + f * (hy - h0)) / 0.006 * near * 0.55; sunk += smoothstep(0.0, -0.03, h0) * 1.15 * near;
          }
        }
        slope += slopeOf(lay) * 1.0;
        vec3 gn = normalize(vGN), rg; float rh = 0.5, rt = 0.5; gRock = 0.0; gWhite = 1.0;
        gN = normalize(gn - vec3(slope.x, 0.0, slope.y) * gn.y);
        vec3 snow = mix(vec3(0.70, 0.79, 0.93), vec3(0.90, 0.93, 0.98), clamp(high * 0.8 + big * 0.35, 0.0, 1.0)) * (0.96 + 0.06 * crust);
        // Hollows see less of the sky, and the side away from the moon keeps only blue
        float toMoon = texture2D(uSnow, (gp + uMoon.xz * 0.09) / ${SNOW_TILE.toFixed(1)}).b - high; snow *= mix(vec3(1.0), vec3(0.62, 0.72, 0.90), clamp(toMoon * 2.2, 0.0, 1.0) * (1.0 - tread) * 0.8);
        snow = mix(snow, vec3(0.40, 0.51, 0.70), clamp(sunk, 0.0, 1.0) * 0.8); snow = mix(snow, vec3(0.62, 0.71, 0.86), tread * 0.5);
        if (gn.y < 0.93) { // Slopes and cliffs
          rockAt(vG, gn, rg, rh, rt); float lies = smoothstep(0.52, 0.70, gn.y + (0.5 - rh) * 0.55 + (big - 0.5) * 0.35 - dot(rg, vec3(0.0, 0.10, 0.0))); gRock = 1.0 - lies;
          gN = normalize(mix(gN, normalize(gn - (rg - gn * dot(rg, gn)) * 1.0), gRock));
        }
        // Ice, swept clear in long patches
        gIce = smoothstep(0.42, 0.58, marks.b + (texture2D(uNoise, gp * 0.31).r - 0.5) * 0.5); vec3 ice = vec3(0.0); gClear = 0.0;
        if (gIce > 0.0) {
          vec3 down = refract(-eye, vec3(0.0, 1.0, 0.0), 0.76); vec2 go = down.xz / max(-down.y, 0.3); const float K = 1.0 / ${ICE_TILE.toFixed(1)};
          vec4 top = texture2D(uCracks, gp * K); float sheet = 0.0, bead = 0.0, white = top.r;
          for (int i = 1; i < 6; i++) { float d = float(i) * float(i) * 0.022; vec4 t = texture2D(uCracks, (gp + go * d) * K); sheet = max(sheet, t.r * exp(-d * 3.0) * 0.75); sheet += t.g * 0.09 * exp(-d * 2.0); bead = max(bead, t.b * exp(-d * 2.6)); }
          float sweep = texture2D(uNoise, vec2(gp.x * 0.021, gp.y * 0.075) + 0.2).r * 0.7 + texture2D(uNoise, vec2(gp.x * 0.07, gp.y * 0.24)).r * 0.4, cover = max(smoothstep(0.545, 0.60, sweep + (high - 0.5) * 0.22 + (1.0 - gIce) * 0.5), max(bank, clamp(marks.g * 0.0, 0.0, 1.0)));
          gClear = gIce * (1.0 - cover);
          ice = mix(vec3(0.003, 0.018, 0.027), vec3(0.012, 0.062, 0.078), top.a) + vec3(0.20, 0.33, 0.38) * sheet * 0.55 + vec3(0.46, 0.60, 0.66) * bead * 0.6 + vec3(0.62, 0.74, 0.80) * white * 0.38;
          ice += vec3(0.05, 0.08, 0.09) * smoothstep(0.5, 0.9, texture2D(uSnow, gp / 2.3).a); // Dust of snow frozen on
          gN = normalize(mix(gN, vec3(-(top.r - texture2D(uCracks, gp * K + vec2(0.002, 0.0)).r) * 0.25 + slope.x * 0.03, 1.0, slope.y * 0.03), gClear)); if (gClear > 0.5) sunk = 0.0;
        }
        diffuseColor.rgb = mix(mix(snow, stone(rh, rt, vG), gRock), ice, gClear);
        // Beyond the reach of the real shadows the painted ones take over
        float painted = marks.r;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          vec2 edge = abs(vDirectionalShadowCoord[0].xy / vDirectionalShadowCoord[0].w - 0.5) * 2.0; painted *= smoothstep(0.86, 1.0, max(edge.x, edge.y)); lay.b *= 0.45;
        #endif
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.26, 0.34, 0.50), min(1.0, painted)) * mix(vec3(1.0), vec3(0.42, 0.50, 0.66), lay.b);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.82 - crust * 0.22, 0.93, gRock), 0.24 + 0.3 * texture2D(uSnow, gp / 2.3).a, gClear);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', `
        {
          float light = dot(outgoingLight, vec3(0.33)); outgoingLight += vec3(0.85, 0.93, 1.0) * glitter(gp, eye, far) * (1.0 - gClear) * (1.0 - gRock) * (0.15 + 5.0 * light) * step(0.7, far);
          if (gClear > 0.01) {
            vec2 wob = (texture2D(uNoise, gp * 0.21).rb - 0.5) * 0.05 + slope * 0.018;
            vec3 rd = reflect(-eye, normalize(vec3(wob.x, 1.0, wob.y))); rd.y = abs(rd.y); float fres = 0.05 + 0.95 * pow(1.0 - max(eye.y, 0.0), 4.0);
            outgoingLight += skyLight(rd) * 1.35 * fres * gClear * (1.0 - uGust);
          }
          float run = running(gp); outgoingLight = mix(outgoingLight, mix(vec3(0.16, 0.22, 0.34), uFog * 1.7 + 0.05, uGust) + outgoingLight * 0.55, run * (0.10 + uGust * 0.62) * (onMap ? 1.0 : 0.5) * (1.0 - gRock * 0.6));
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'mountain-ground';
  return Object.assign(mat, { held: [bed.marks, bed.lay, bed.lanes, bed.prints] });
}

/** Boulders and crags. Vertex colour: red is shade, green is 1 where a cap of snow lies whatever the slope, blue shifts the tone of the stone. */
export function rockMaterial(air: Air): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0, envMapIntensity: 0.6, vertexColors: true });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG, vGN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position; vGN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vG, vGN; float gSnow; vec3 gN; ${SKY(1)} ${LAND}`)
      .replace('#include <color_fragment>', `
        float far = length(vViewPosition), near = 1.0 - smoothstep(8.0, 20.0, far), high, crust, rh, rt; vec2 slope; vec3 rg, gn = normalize(vGN), eye = normalize(cameraPosition - vG);
        snowAt(vG.xz, near, slope, high, crust); rockAt(vG + vec3(vColor.b * 7.0), gn, rg, rh, rt);
        // Within a few steps: the grain of the stone, thin beds that stand out and lie back, lichen
        float beside = 1.0 - smoothstep(2.5, 9.0, far), grit = 0.5, lichen = 0.0, bed = 0.5; vec3 px = dFdx(vG) * 2.3, py = dFdy(vG) * 2.3;
        if (beside > 0.0) {
          vec3 w = pow(abs(gn), vec3(5.0)), q = vG * 2.3 + vColor.b * 5.0; w /= w.x + w.y + w.z; const float K = 1.0 / ${ROCK_TILE.toFixed(1)};
          vec4 x = textureGrad(uRock, q.zy * K, px.zy * K, py.zy * K), y = textureGrad(uRock, q.xz * K, px.xz * K, py.xz * K), z = textureGrad(uRock, q.xy * K, px.xy * K, py.xy * K);
          vec2 ax = slopeOf(x), ay = slopeOf(y), az = slopeOf(z); rg += (w.x * vec3(0.0, ax.y, ax.x) + w.y * vec3(ay.x, 0.0, ay.y) + w.z * vec3(az.x, az.y, 0.0)) * 1.3 * beside; grit = dot(w, vec3(x.b, y.b, z.b));
          float wave = textureLod(uNoise, vec2(vG.x + vG.z, vG.y * 0.4) * 0.17 + vColor.b, 0.0).r, line = vG.y * 7.0 + wave * 5.0 + vG.x * 0.5; bed = fract(line); rg.y += (smoothstep(0.0, 0.12, bed) * (1.0 - smoothstep(0.12, 0.3, bed)) - 0.2) * 0.35 * beside * (1.0 - abs(gn.y));
          lichen = smoothstep(0.52, 0.74, textureLod(uNoise, (vG.xy + vG.zx * 0.7) * 0.55 + vColor.b * 3.0, 0.0).g * 0.75 + grit * 0.3) * smoothstep(-0.3, 0.3, gn.y) * beside;
        }
        vec3 rn = normalize(gn - (rg - gn * dot(rg, gn)) * 1.15), sn = normalize(gn - vec3(slope.x, 0.0, slope.y) * 0.6 * max(gn.y, 0.0));
        float lies = smoothstep(0.62, 0.80, rn.y * 0.7 + gn.y * 0.3 + (0.5 - rh) * 0.5), frost = smoothstep(0.55, 0.85, rh + rn.y * 0.35) * smoothstep(-0.3, 0.5, gn.y) * 0.22;
        // Blown snow sticks in the pits and lies against the foot
        lies = max(lies, smoothstep(0.22, 0.0, vG.y - 0.24 - (rh - 0.5) * 1.1) * 0.95); lies = max(lies, beside * smoothstep(0.62, 0.42, grit + rh * 0.35) * smoothstep(-0.05, 0.45, rn.y) * 0.8);
        gSnow = max(lies, vColor.g); gN = normalize(mix(rn, sn, gSnow));
        vec3 snow = mix(vec3(0.70, 0.79, 0.93), vec3(0.90, 0.93, 0.98), high) * mix(0.82, 1.0, smoothstep(-0.2, 0.6, gn.y));
        diffuseColor.rgb = mix(mix(stone(rh, rt + (vColor.b - 0.5) * 0.5, vG), vec3(0.62, 0.70, 0.82), frost), snow, gSnow) * vColor.r;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.20, 0.215, 0.15), vec3(0.42, 0.44, 0.36), grit), lichen * 0.5 * (1.0 - gSnow)); diffuseColor.rgb *= 1.0 + beside * (1.0 - gSnow) * ((grit - 0.5) * 2.4 + 0.12 - 0.5 * (1.0 - smoothstep(0.0, 0.1, bed)) * (1.0 - abs(gn.y)));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.93 - 0.2 * smoothstep(0.6, 0.9, rh), 0.8, gSnow);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', `outgoingLight += vec3(0.85, 0.93, 1.0) * glitter(vG.xz, eye, far) * gSnow * (0.15 + 5.0 * dot(outgoingLight, vec3(0.33))) * step(0.7, far);\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'mountain-rock';
  return mat;
}

/** The ground near the path, out to where the slope or the drop takes over. In strips, so what is behind the player is not drawn. */
export function groundMesh(air: Air, bed: SnowBed): THREE.Group {
  const xs: number[] = [], out = new THREE.Group(), mat = groundMaterial(air, bed), v = new THREE.Vector3();
  for (let x = -92; x < -34; x += 3) xs.push(x); const wide = DETAIL.lite ? 1 : 0.5, rows = DETAIL.lite ? 36 : 60; for (let x = -34; x < 26; x += wide) xs.push(x); for (let x = 26; x <= 98; x += 1.8) xs.push(x);
  const strips: number[][] = [[]]; for (let z = 70; z > 14; z -= 4) strips[0].push(z); strips[0].push(14);
  for (let z = 14; z > NORTH - 12; z -= 36) { const s: number[] = []; for (let k = 0; k <= rows; k++) s.push(z - (k * 36) / rows); strips.push(s); }
  const end = strips[strips.length - 1].at(-1)!, far: number[] = []; for (let z = end; z > NORTH - 62; z -= 3) far.push(z); strips.push(far);
  for (const zs of strips) {
    const n = xs.length, pos: number[] = [], nor: number[] = [], idx: number[] = [];
    zs.forEach((z, j) => xs.forEach((x, i) => {
      const h = groundAt(x, z), e = 0.6; pos.push(x, h + bed.drawn(x, z), z);
      v.set((groundAt(x - e, z) - groundAt(x + e, z)) / (2 * e), 1, (groundAt(x, z - e) - groundAt(x, z + e)) / (2 * e)).normalize(); nor.push(v.x, v.y, v.z);
      if (i < n - 1 && j < zs.length - 1) { const a = j * n + i; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; m.userData.noShadow = true; out.add(m); // Takes shadows; casting its own would only cost
  }
  return out;
}

export interface Glow { x: number; y: number; z: number; color: THREE.ColorRepresentation; size: number; power: number }
/** Soft light in the air around lamps. In a gust the flying snow catches it, so a lamp grows instead of going out. */
export class GlowField {
  readonly list: Glow[] = [];
  private power!: THREE.BufferAttribute;
  add(g: Glow) { this.list.push(g); return g; }

  build(air: Air): THREE.Points {
    const g = new THREE.BufferGeometry(), c = new THREE.Color();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.list.flatMap((l) => [l.x, l.y, l.z]), 3));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(this.list.flatMap((l) => c.set(l.color).toArray()), 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(this.list.map((l) => l.size), 1));
    g.setAttribute('aPower', (this.power = new THREE.Float32BufferAttribute(this.list.map((l) => l.power), 1)));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...air },
      vertexShader: `attribute vec3 aTint; attribute float aSize, aPower; uniform float uThick, uGust; varying vec3 vC;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = length(mv.xyz), t = uThick * d;
          // Lamps reach further through the snow than anything else, or nobody would find the hut.
          vC = aTint * aPower * exp(-t * t * 0.22) * (0.5 + uGust * 0.8) * smoothstep(0.5, 3.0, d);
          gl_PointSize = min(420.0, aSize * (1.0 + uGust * 1.3) * 900.0 / max(0.5, -mv.z)); gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: 'varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; gl_FragColor = vec4(vC * (exp(-r * r * 5.0) * 0.5 + exp(-r * 13.0) * 0.8) * (1.0 - r), 1.0); }',
    }));
    m.frustumCulled = false; m.renderOrder = 4;
    return m;
  }
  update() { this.list.forEach((l, i) => this.power.setX(i, l.power)); this.power.needsUpdate = true; }
}

/** Anybody with a lit visor: where it is, which way it looks, and its colour. */
export interface Eye { x: number; y: number; z: number; yaw: number; color: THREE.Color }
/** Visors shining through a gust. They carry further than the guard behind them can see, which is the player's edge. */
export class Eyes {
  readonly points: THREE.Points;
  private pos = new THREE.BufferAttribute(new Float32Array(48), 3);
  private look = new THREE.BufferAttribute(new Float32Array(32), 2);
  private tint = new THREE.BufferAttribute(new Float32Array(48), 3);

  constructor(air: Air) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', this.pos); g.setAttribute('aLook', this.look); g.setAttribute('aTint', this.tint); g.setDrawRange(0, 0);
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...air },
      vertexShader: `attribute vec2 aLook; attribute vec3 aTint; uniform float uGust, uThick; varying vec3 vC;
        void main() {
          vec3 to = cameraPosition - position; float d = length(to), t = uThick * d;
          vC = aTint * smoothstep(-0.1, 0.45, dot(aLook, normalize(to.xz))) * exp(-t * t * 0.28) * uGust * smoothstep(1.0, 3.0, d);
          vec4 mv = viewMatrix * vec4(position + to / d * 0.3, 1.0); gl_PointSize = 620.0 / max(1.0, -mv.z); gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: 'varying vec3 vC; void main() { vec2 p = (gl_PointCoord - 0.5) * 2.0; float r = length(p); if (r > 1.0) discard; gl_FragColor = vec4(vC * (exp(-r * r * 6.0) * 0.55 + exp(-length(p * vec2(1.0, 2.2)) * 11.0) * 2.2) * (1.0 - r), 1.0); }',
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 6;
  }

  set(list: Eye[]) {
    const n = Math.min(16, list.length);
    for (let i = 0; i < n; i++) { const e = list[i]; this.pos.setXYZ(i, e.x, e.y, e.z); this.look.setXY(i, -Math.sin(e.yaw), -Math.cos(e.yaw)); this.tint.setXYZ(i, e.color.r, e.color.g, e.color.b); }
    this.points.geometry.setDrawRange(0, n); for (const a of [this.pos, this.look, this.tint]) a.needsUpdate = true;
  }
}

/** Falling snow that turns into a wall of white. Kept out from under roofs. All of it moves on the graphics card. */
export class Blizzard {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private drift = new THREE.Vector3();
  private vel = new THREE.Vector3(1.6, -1.5, 0.7);

  /** `roofs` are x0, x1, z0, z1 of places that stay dry below `under` metres. */
  constructor(private air: Air, count: number, roofs: [number, number, number, number][], under = 3.6) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(count * 4).map(() => Math.random()), 4)); g.instanceCount = count;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { ...air, uDrift: { value: this.drift }, uVel: { value: this.vel }, uEye: { value: new THREE.Vector3() }, uRoofs: { value: roofs.map((r) => new THREE.Vector4(...r)) } },
      vertexShader: `
        attribute vec4 aSeed; uniform vec3 uDrift, uVel, uEye; uniform float uTime, uGust; uniform vec4 uRoofs[${roofs.length}]; varying vec2 vP; varying float vA;
        void main() {
          // Close together in a gust, spread out in calm air
          vec3 box = mix(vec3(34.0, 18.0, 34.0), vec3(22.0, 12.0, 22.0), step(0.5, aSeed.w));
          vec3 p = aSeed.xyz * box + uDrift * (0.8 + aSeed.w * 0.4) + (1.0 - uGust) * 0.4 * vec3(sin(uTime * 1.3 + aSeed.w * 40.0), cos(uTime * 1.1 + aSeed.x * 40.0), sin(uTime + aSeed.y * 30.0));
          p = mod(p - uEye, box) - box * 0.5 + uEye;
          vec3 dir = normalize(uVel), view = normalize(p - uEye), side = normalize(cross(dir, view) + 1e-4);
          float len = mix(0.05, 0.55 + aSeed.w * 0.5, uGust), wide = mix(0.020, 0.013, uGust) * (0.6 + aSeed.z * 0.9), d = length(p - uEye);
          vP = position.xy; vA = smoothstep(0.5, 2.2, d) * (1.0 - smoothstep(box.x * 0.3, box.x * 0.5, d)) * (step(fract(aSeed.x * 7.0), 0.45) + uGust) * mix(0.55, 0.36, uGust);
          for (int i = 0; i < ${roofs.length}; i++) if (p.x > uRoofs[i].x && p.x < uRoofs[i].y && p.z > uRoofs[i].z && p.z < uRoofs[i].w && p.y < ${under.toFixed(1)}) vA = 0.0;
          gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.x * wide + dir * (position.y - 0.5) * len, 1.0);
        }`,
      fragmentShader: 'varying vec2 vP; varying float vA; void main() { float a = smoothstep(1.0, 0.0, length(vec2(vP.x, vP.y * 2.0 - 1.0))); gl_FragColor = vec4(vec3(0.80, 0.90, 1.10) * a * vA, 1.0); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }

  update(dt: number, eye: THREE.Vector3) {
    const k = this.air.uGust.value; this.vel.set(1.6 + k * 21, -1.5 - k * 2.4, 0.7 + k * 4.5);
    this.drift.addScaledVector(this.vel, dt); if (this.drift.length() > 6000) this.drift.set(0, 0, 0);
    this.mesh.material.uniforms.uEye.value.copy(eye);
  }
}

/** Places for trees on the lower slopes, thinning out with height until there are none. Outside the edges, so nobody has to walk round them. */
export function treeSpots(count: number): { x: number; y: number; z: number; scale: number }[] {
  const r = seeded(31), out: { x: number; y: number; z: number; scale: number }[] = [];
  for (let i = 0; i < count * 40 && out.length < count; i++) {
    const z = 40 - r() ** 1.5 * 205, { east } = edgesAt(Math.min(4, z)), x = z > 12 ? -60 + r() * 130 : east + 2.5 + r() ** 1.4 * 50;
    if (r() > smooth(-165, -10, z) + 0.05 || noise(x * 0.06 + 3, z * 0.06) < 0.36) continue;
    const h = groundAt(x, z), lean = Math.abs(groundAt(x + 1.5, z) - h), scale = 0.42 + r() ** 1.4 * 0.62;
    if (lean > 2.6 || h < -40 || out.some((t) => Math.hypot(t.x - x, t.z - z) < 1.1 + 2.4 * Math.min(t.scale, scale))) continue;
    out.push({ x, y: h - 0.3, z, scale });
  }
  return out;
}

/** Bends trees with the wind: a slow lean, and boughs that shake in a gust. */
export function swaying(mat: THREE.MeshStandardMaterial, air: Air) {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r); s.uniforms.uTime = air.uTime; s.uniforms.uGust = air.uGust;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uGust;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 wind = vec3(${WIND.x.toFixed(3)}, 0.0, ${WIND.z.toFixed(3)}); vec3 into = vec3(dot(instanceMatrix[0].xyz, wind), 0.0, dot(instanceMatrix[2].xyz, wind)) / dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz); float who = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.3, up = position.y * 0.1;
        transformed += into * up * sqrt(up) * (0.03 * sin(uTime * 0.9 + who) + uGust * (0.42 + 0.20 * sin(uTime * 2.3 + who) + 0.10 * sin(uTime * 5.1 + who * 2.0)));
        transformed += normal * length(position.xz) * (0.012 + 0.05 * uGust) * sin(uTime * (2.0 + 7.0 * uGust) + position.y * 3.0 + atan(position.z, position.x) * 4.0 + who);
      #endif`);
  };
  mat.customProgramCacheKey = () => 'swaying bough';
}

/** Lake ice broken into slabs: dark and clear inside, white along every fracture. Vertex colour: red is 1 at an edge, green is snow, blue shifts the pattern. */
export function iceMaterial(air: Air): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0, envMapIntensity: 1, vertexColors: true });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG, vGN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position; vGN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vG, vGN; float gSnow, gEdge; vec3 gN; ${SKY(7)} ${LAND}`)
      .replace('#include <color_fragment>', `
        float far = length(vViewPosition), high, crust; vec2 slope; vec3 gn = normalize(vGN), eye = normalize(cameraPosition - vG); snowAt(vG.xz, 1.0, slope, high, crust);
        vec3 w = pow(abs(gn), vec3(6.0)); w /= w.x + w.y + w.z; float white = 0.0, bead = 0.0, tone = 0.0; vec3 q = vG + vColor.b * 9.0, into = refract(-eye, gn, 0.76);
        for (int i = 0; i < 3; i++) { vec3 p = (q + into * float(i * i) * 0.05) * 0.21; vec4 t = texture2D(uCracks, p.zy) * w.x + texture2D(uCracks, p.xz) * w.y + texture2D(uCracks, p.xy) * w.z; float k = i == 0 ? 1.0 : 0.55 / float(i); white = max(white, t.r * k); bead = max(bead, t.b * k); tone += t.a * 0.33; }
        float ragged = texture2D(uNoise, q.xy * 0.9 + q.z).r; gEdge = smoothstep(0.42, 1.0, vColor.r + (ragged - 0.5) * 1.1) * (0.35 + 0.65 * smoothstep(0.35, 0.6, texture2D(uNoise, q.zy * 0.33 + q.x).r));
        gSnow = max(smoothstep(0.72, 0.86, gn.y + (high - 0.5) * 0.4), vColor.g); float rime = smoothstep(0.52, 0.8, ragged * 0.7 + gn.y * 0.35 + 0.1) * 0.5;
        vec3 ice = mix(vec3(0.010, 0.040, 0.064), vec3(0.070, 0.170, 0.225), tone) + vec3(0.30, 0.42, 0.50) * white * 0.45 + vec3(0.40, 0.52, 0.60) * bead * 0.4; ice = mix(ice, vec3(0.52, 0.67, 0.77), gEdge * 0.7); ice = mix(ice, vec3(0.62, 0.72, 0.82), rime);
        vec3 snow = mix(vec3(0.70, 0.79, 0.93), vec3(0.90, 0.93, 0.98), high); diffuseColor.rgb = mix(ice, snow, gSnow);
        gN = normalize(mix(gn + (vec3(ragged, tone, texture2D(uNoise, q.zy * 0.9).g) - 0.5) * 0.22, gn - vec3(slope.x, 0.0, slope.y) * 0.6, gSnow));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.14, 0.62, max(gEdge, rime)), 0.82, gSnow);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', `{
          // Moonlight comes through from behind, most of all near an edge; the sky lies on the smooth sides
          float back = pow(clamp(dot(eye, -uMoon) * 0.5 + 0.5, 0.0, 1.0), 2.0) * (0.35 + 0.65 * max(0.0, dot(gn, -uMoon))); outgoingLight += vec3(0.07, 0.21, 0.31) * (0.09 + back * 0.55) * (0.35 + 0.45 * gEdge + 0.3 * white + 0.5 * tone) * (1.0 - gSnow) * (1.0 - uGust * 0.8);
          vec3 rd = reflect(-eye, gN); rd.y = abs(rd.y); outgoingLight += skyLight(rd) * (0.05 + 0.95 * pow(1.0 - max(dot(eye, gN), 0.0), 4.0)) * 0.9 * (1.0 - gSnow) * (1.0 - 0.8 * gEdge) * (1.0 - uGust);
          outgoingLight += vec3(0.85, 0.93, 1.0) * glitter(vG.xz, eye, far) * gSnow * (0.15 + 5.0 * dot(outgoingLight, vec3(0.33))) * step(0.7, far);
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'mountain-ice';
  return mat;
}

/** Loose snow on the move near the ground: streamers that run with the wind, and curls that turn in the lee of everything solid. */
export class Spindrift {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private blown = 0;

  constructor(private air: Air, boxes: Box[], roofs: [number, number, number, number][]) {
    const r = seeded(77), at: number[] = [], look: number[] = [];
    for (let i = 0; i < 120; i++) { at.push(r(), r(), r(), 0.7 + r() * 0.8); look.push(0, r()); }
    for (const b of boxes) {
      const w = b.maxX - b.minX, d = b.maxZ - b.minZ, x = (b.minX + b.maxX) / 2, z = (b.minZ + b.maxZ) / 2; if (!b.bulletproof || b.minY > 0.1 || b.maxY < 0.8 || Math.max(w, d) > 9 || Math.max(w, d) < 0.9 || roofs.some((q) => x > q[0] - 0.5 && x < q[1] + 0.5 && z > q[2] - 0.5 && z < q[3] + 0.5)) continue;
      const h = Math.min(3.4, b.maxY), n = Math.max(w, d) > 2.4 ? 3 : 2; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n - 0.5; at.push(x + (w / 2 + 0.35) * Math.sign(WIND.x) + r() * 0.5, h * (0.3 + 0.55 * r()), z + k * d * 0.9 + WIND.z * d * 0.3, 0.75 + h * 0.32 + r() * 0.3); look.push(1, r()); }
      at.push(x + (w / 2 + 0.2) * Math.sign(WIND.x) * r(), h + 0.12, z + (r() - 0.5) * d * 0.7, 0.9 + r() * 0.5); look.push(2, r()); // Torn off the top
    }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(look), 2)); g.instanceCount = at.length / 4;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...air, uBlown: { value: 0 }, uRoofs: { value: roofs.map((q) => new THREE.Vector4(...q)) } },
      vertexShader: `attribute vec4 aAt; attribute vec2 aLook; uniform float uTime, uGust, uBlown; uniform vec4 uRoofs[${roofs.length}]; varying vec2 vP; varying vec3 vK; varying float vA;
        void main() {
          vec3 wind = vec3(${WIND.x.toFixed(3)}, 0.0, ${WIND.z.toFixed(3)}), p = aAt.xyz, right, up = vec3(0.0, 1.0, 0.0); vec2 size; vP = position.xy; vK = vec3(aLook, uTime);
          if (aLook.x < 0.5) { // Wraps round the player
            vec3 box = vec3(46.0, 0.0, 46.0); p = vec3(aAt.x, 0.0, aAt.z) * box + wind * uBlown * (0.75 + aLook.y * 0.5); p.xz = mod(p.xz - cameraPosition.xz, box.xz) - box.xz * 0.5 + cameraPosition.xz; size = vec2(2.6 + aLook.y * 3.0, 0.26 + aAt.y * 0.42) * aAt.w; p.y = size.y * 0.8 + 0.05 * sin(uTime * 3.0 + aLook.y * 30.0);
            vec3 view = normalize(vec3(p.x - cameraPosition.x, 0.0, p.z - cameraPosition.z)), side = vec3(-view.z, 0.0, view.x); right = normalize(wind * 1.2 + side * sign(dot(side, wind) + 1e-3) * 0.6); vA = 1.0;
          } else { vec3 view = normalize(p - cameraPosition), side = normalize(vec3(-view.z, 0.0, view.x)); right = side * sign(dot(side, wind) + 1e-3); size = aLook.x > 1.5 ? vec2(1.9, 0.42) * aAt.w : vec2(1.25, 0.95) * aAt.w; if (aLook.x > 1.5) p += wind * size.x * 0.7; p += wind * 0.2 * sin(uTime * 1.7 + aLook.y * 20.0); vA = 0.9; }
          float d = distance(p, cameraPosition); vA *= smoothstep(0.02, 0.5, uGust) * smoothstep(1.2, 4.0, d) * exp(-d * 0.07);
          for (int i = 0; i < ${roofs.length}; i++) if (p.x > uRoofs[i].x - 1.0 && p.x < uRoofs[i].y + 1.0 && p.z > uRoofs[i].z - 1.0 && p.z < uRoofs[i].w + 1.0) vA = 0.0;
          gl_Position = vA < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p + right * position.x * size.x + up * position.y * size.y, 1.0);
        }`,
      fragmentShader: `uniform sampler2D uNoise; uniform vec3 uFog; varying vec2 vP; varying vec3 vK; varying float vA;
        void main() {
          float r = length(vP), a; vec2 q = vP;
          if (vK.x > 0.5 && vK.x < 1.5) { float t = 2.6 * (1.0 - r) + vK.z * (2.2 + vK.y) + vK.y * 6.28; q = mat2(cos(t), -sin(t), sin(t), cos(t)) * vP; float n = texture2D(uNoise, q * vec2(0.16, 0.34) + vK.y).r * 0.65 + texture2D(uNoise, q * 0.55 + vK.y * 3.0).g * 0.45; a = smoothstep(0.46, 0.82, n) * smoothstep(1.0, 0.0, r) * 0.6; }
          else { float n = texture2D(uNoise, vec2(vP.x * 0.20 - vK.z * 0.9, vP.y * 0.22 + vK.y * 7.0 + vP.x * 0.05)).r * 0.6 + texture2D(uNoise, vec2(vP.x * 0.55 - vK.z * 1.7, vP.y * 0.6 + vK.y * 3.0)).g * 0.5; a = smoothstep(0.42, 0.80, n) * (1.0 - vP.x * vP.x) * smoothstep(1.0, 0.0, vP.y * 0.5 + 0.5) * smoothstep(-1.0, -0.7, vP.y) * 1.5; if (vK.x > 1.5) a *= smoothstep(-1.0, -0.6, vP.x); }
          gl_FragColor = vec4(uFog * 1.35 + vec3(0.05, 0.06, 0.07), clamp(a * vA, 0.0, 0.85));
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.userData.noShadow = true;
  }

  update(dt: number) { const k = this.air.uGust.value; this.blown = (this.blown + dt * (4 + k * 17)) % 4600; this.mesh.material.uniforms.uBlown.value = this.blown; this.mesh.visible = k > 0.03; }
}
