import * as THREE from 'three';
import { DETAIL } from '../world/detail';
import { noiseTexture } from '../world/textures';

/** Teal haze: the colour everything far away fades into. */
export const HAZE = 0x0d2430, THIN = 0.0078;
/** Where the moon hangs. The lamp in `skyline.ts` stands in the same direction. */
const MOON = 'vec3(-0.4188, 0.2991, -0.8575)';

let puffs: THREE.DataTexture | null = null;
/**
 * Heaped cloud as a height map that repeats without a seam: red is the big heaps, green the small ones on top of them,
 * blue thin torn cloud for the sky. Round domes with sharp valleys between them, which plain noise never gives.
 */
function puffTexture(): THREE.DataTexture {
  if (puffs) return puffs;
  const N = DETAIL.lite ? 256 : 512, out = new Uint8Array(N * N * 4), R = (x: number, y: number, s: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  /** 1 on the middle of a heap, 0 in the valley between two. `n` heaps fit into the tile. */
  const layer = (n: number, seed: number) => {
    const px = new Float32Array(n * n), py = new Float32Array(n * n), big = new Float32Array(n * n), a = new Float32Array(N * N); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { px[j * n + i] = R(i, j, seed); py[j * n + i] = R(i, j, seed + 1); big[j * n + i] = 0.72 + 0.5 * R(i, j, seed + 2); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x / N) * n, v = (y / N) * n, ci = Math.floor(u), cj = Math.floor(v); let best = 0;
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) { const k = ((j + n) % n) * n + ((i + n) % n), dx = i + px[k] - u, dy = j + py[k] - v, q = 1 - (dx * dx + dy * dy) / (big[k] * big[k]); if (q > best) best = q; }
      a[y * N + x] = best;
    }
    return a;
  };
  /** Soft noise that repeats, for where cloud is thick and where it is torn open. */
  const soft = (n: number, seed: number) => { const a = new Float32Array(N * N), s = (t: number) => t * t * (3 - 2 * t); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x / N) * n, v = (y / N) * n, i = Math.floor(u), j = Math.floor(v), f = s(u - i), g = s(v - j), q = (a1: number, b1: number) => R((i + a1) % n, (j + b1) % n, seed); a[y * N + x] = (q(0, 0) * (1 - f) + q(1, 0) * f) * (1 - g) + (q(0, 1) * (1 - f) + q(1, 1) * f) * g; } return a; };
  const a = layer(7, 3), b = layer(15, 9), c = layer(31, 17), d = layer(12, 23), e = layer(29, 31), f = layer(58, 41), g = soft(4, 5), h = soft(9, 6), i = soft(21, 7), j = soft(47, 8);
  for (let k = 0; k < N * N; k++) { out[k * 4] = 255 * Math.min(1, (a[k] * 0.56 + b[k] * 0.28 + c[k] * 0.16) * (0.62 + 0.55 * g[k])); out[k * 4 + 1] = 255 * (d[k] * 0.55 + e[k] * 0.29 + f[k] * 0.16); out[k * 4 + 2] = 255 * (g[k] * 0.42 + h[k] * 0.30 + i[k] * 0.18 + j[k] * 0.10); out[k * 4 + 3] = 255; }
  const t = (puffs = new THREE.DataTexture(out, N, N)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/** Deep indigo with a few stars and the moon behind torn cloud. `uVeil` hides it all while the lift is inside a cloud. */
export function highSky(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  return new THREE.Mesh(new THREE.SphereGeometry(760, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uVeil: { value: 0 }, uTime: { value: 0 }, uHaze: { value: new THREE.Color(HAZE) }, uPuff: { value: puffTexture() } },
    vertexShader: 'varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uVeil, uTime; uniform vec3 uHaze; uniform sampler2D uPuff; varying vec3 vP;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      void main() {
        vec3 d = normalize(vP), m = ${MOON}; float y = max(d.y, 0.0), a = dot(d, m);
        vec3 col = mix(uHaze, vec3(0.030, 0.026, 0.115), smoothstep(0.0, 0.32, y)); col = mix(col, vec3(0.008, 0.008, 0.040), smoothstep(0.25, 0.9, y));
        // Glow of the city along the horizon: magenta on one side, cyan on the other
        vec3 city = mix(vec3(0.13, 0.012, 0.085), vec3(0.0, 0.06, 0.085), smoothstep(-0.7, 0.7, d.x)); col += city * exp(-y * 9.0) * smoothstep(-0.02, 0.05, d.y);
        // Two sheets of torn cloud at different heights, drifting past each other
        vec2 p = d.xz / (y + 0.20), w = vec2(uTime * 0.0011, uTime * 0.0005); float low = texture2D(uPuff, p * 0.085 + w).b, bend = texture2D(uPuff, p * 0.21 - w).r, veil = low * 0.72 + texture2D(uPuff, p * vec2(0.33, 0.19) + w * 2.0 + low * 0.10).b * 0.34 + (bend - 0.4) * 0.16;
        float thick = smoothstep(0.47, 0.76, veil) * smoothstep(0.02, 0.16, y), thin = smoothstep(0.40, 0.60, veil) * smoothstep(0.02, 0.16, y);
        vec2 s = d.xz / (1.0 + d.y) * 190.0; vec2 cell = floor(s); float star = step(0.9955, h(cell)) * smoothstep(0.5, 0.0, length(fract(s) - 0.5));
        col += mix(vec3(1.0, 0.86, 0.72), vec3(0.70, 0.84, 1.0), h(cell + 7.0)) * star * smoothstep(0.12, 0.45, y) * (1.0 - thin) * (0.8 + 0.2 * sin(uTime * 2.0 + h(cell) * 900.0));
        // The moon: dark seas, a bright rim of craters, and edges that fall away because it is a ball
        vec3 e1 = normalize(cross(vec3(0.0, 1.0, 0.0), m)), e2 = cross(m, e1); vec2 q = vec2(dot(d, e1), dot(d, e2)) / 0.0405; float r2 = dot(q, q);
        if (a > 0.99 && r2 < 1.1) { float ball = sqrt(max(0.0, 1.0 - r2)), seas = texture2D(uPuff, q * 0.055 / (0.6 + 0.4 * ball) + vec2(0.13, 0.61)).b, spots = texture2D(uPuff, q * 0.21 + 0.4).g; float k = mix(0.60, 1.0, smoothstep(0.40, 0.58, seas)) * (0.90 + 0.16 * spots); vec3 face = vec3(1.20, 1.28, 1.44) * k * (0.62 + 0.38 * pow(ball, 0.45)); col = mix(col, face, smoothstep(1.03, 0.97, r2)); }
        float near = max(a, 0.0); col += vec3(0.20, 0.27, 0.42) * (pow(near, 420.0) * 0.55 + pow(near, 24.0) * 0.20);
        // Cloud takes away what is behind it. Its thin edges near the moon light up, its thick middle stays dark
        float glowing = pow(near, 90.0) * 0.55 + pow(near, 9.0) * 0.16; col = mix(col, vec3(0.022, 0.024, 0.062) + city * 0.20, thick * 0.80); col += vec3(0.42, 0.52, 0.80) * glowing * thin * (1.0 - 0.75 * thick) + vec3(0.030, 0.027, 0.072) * thin * (1.0 - 0.5 * thick);
        gl_FragColor = vec4(mix(col, uHaze, uVeil), 1.0);
      }`,
  }));
}

/** How far the cloud reaches above and below its middle. */
const HEAP = 5;
/**
 * A sea of cloud with real depth: each pixel walks through the heaps and gathers what it meets, so they hide each other,
 * catch the moon on one side and are lit from the streets in the valleys. Under it lies the city floor with its traffic.
 */
export class CloudSea {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private noise = noiseTexture(19);
  /** How far the world has slid past, so the clouds go with it. */
  readonly shift = new THREE.Vector2();

  constructor() {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, defines: { STEPS: DETAIL.lite ? 8 : 14 },
      uniforms: { uNoise: { value: this.noise }, uPuff: { value: puffTexture() }, uTime: { value: 0 }, uUp: { value: 1 }, uMid: { value: 0 }, uTexels: { value: DETAIL.lite ? 256 : 512 }, uShift: { value: this.shift }, uHaze: { value: new THREE.Color(HAZE) }, uDensity: { value: THIN } },
      vertexShader: 'attribute float aLayer; varying float vLayer; varying vec3 vW; void main() { vLayer = aLayer; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `
        uniform sampler2D uNoise, uPuff; uniform float uTime, uDensity, uUp, uMid, uTexels; uniform vec2 uShift; uniform vec3 uHaze; varying float vLayer; varying vec3 vW;
        float heap(vec2 g, float lod) { vec2 q = g + uTime * vec2(0.55, 0.22); return textureLod(uPuff, q / 330.0, lod).r * 0.74 + textureLod(uPuff, q / 118.0 - uTime * 0.0006, lod + 1.5).g * 0.26; }
        vec3 neonAt(vec2 g, out float lit) {
          float street = texture2D(uNoise, g * 0.0021 + 0.7).b, hue = texture2D(uNoise, g * 0.0010 + 0.2).r; lit = smoothstep(0.32, 0.80, street);
          vec3 c = mix(vec3(0.92, 0.16, 0.66), vec3(0.06, 0.62, 1.0), smoothstep(0.36, 0.64, hue)); return mix(c, vec3(1.0, 0.42, 0.12), smoothstep(0.60, 0.86, street) * 0.4);
        }
        // Cars seen from far above: two lanes each way, white coming, red going
        vec3 cars(float across, float along, float seed, float px) {
          vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { float lane = float(i) * 2.6 - 3.9, way = i < 2 ? 1.0 : -1.0, v = along * way + uTime * (9.0 + 2.0 * float(i)) + seed * 31.0, id = floor(v / 13.0), f = fract(v / 13.0) * 13.0 - 6.5, on = step(0.42, fract(sin(id * 12.9 + seed * 7.0 + float(i) * 3.1) * 43758.5)); vec2 e = vec2((across - lane) / (0.55 + px), f / (1.7 + px)); c += (way > 0.0 ? vec3(1.0, 0.92, 0.78) : vec3(1.0, 0.10, 0.06)) * on * exp(-dot(e, e) * 2.0) * (1.0 / (1.0 + px)); }
          return c;
        }
        void main() {
          vec2 g = vW.xz - uShift; vec3 toEye = cameraPosition - vW; float d = length(toEye), far = 1.0 - exp(-uDensity * uDensity * d * d); vec3 rd = -toEye / d; float lit; vec3 neon = neonAt(g, lit);
          if (vLayer < 0.5) { // The floor of the city: wet streets between the towers, a wash of light from the shops, and traffic
            float px = d * 0.0016; vec2 road = vec2(abs(abs(g.x) - 58.0), abs(fract(g.y / 75.0 + 0.5) - 0.5) * 75.0); float r1 = smoothstep(8.0, 7.0 - px, road.x), r2 = smoothstep(7.0, 6.0 - px, road.y), on = max(r1, r2), grain = texture2D(uNoise, g * 0.031).g;
            vec3 col = mix(neon * (0.030 + 0.12 * lit) + 0.010, vec3(0.016, 0.019, 0.030) + neon * 0.055 * (0.5 + grain), on); col += (neon * 0.5 + vec3(0.5, 0.35, 0.15)) * 0.16 * (smoothstep(1.6 + px, 0.0, abs(road.x - 8.4)) * (1.0 - r2) + smoothstep(1.6 + px, 0.0, abs(road.y - 7.4)) * (1.0 - r1)) * (0.4 + 0.9 * grain);
            float side = g.x > 0.0 ? 1.0 : -1.0; if (r1 > 0.01) col += cars((abs(g.x) - 58.0) * side, g.y, side, px) * 1.1; if (r2 > 0.01) { float n = floor(g.y / 75.0 + 0.5); col += cars(g.y - n * 75.0, g.x, n + 4.0, px) * 1.1; }
            gl_FragColor = vec4(mix(col, uHaze, far), 0.94); return;
          }
          // Walk from the near side of the cloud to the far one. Seen from below the heaps hang down instead
          float len = min(${(HEAP * 2).toFixed(1)} / max(abs(rd.y), 0.03), 150.0), dt = len / float(STEPS), t = dt * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))), T = 1.0; vec3 C = vec3(0.0);
          float lod = max(0.0, log2(d * 0.0011 / 330.0 * uTexels / max(0.25, sqrt(abs(rd.y))))), flat2 = smoothstep(120.0, 330.0, d);
          for (int i = 0; i < STEPS; i++) {
            vec3 p = vW + rd * t; vec2 q = p.xz - uShift; float y = (p.y - uMid) * uUp, k = heap(q, lod), top = mix(-${(HEAP * 1.35).toFixed(2)}, ${(HEAP * 1.12).toFixed(2)}, k), in2 = clamp((top - y) * 0.62, 0.0, 1.0);
            if (in2 > 0.0) {
              float a = 1.0 - exp(-in2 * dt * 0.62), moonward = heap(q + vec2(-0.44, -0.90) * 9.0, lod + 0.5), side = clamp(0.44 + (k - moonward) * 3.4, 0.0, 1.0), high = clamp((y + 3.6) / 7.6, 0.0, 1.0);
              vec3 body = mix(vec3(0.016, 0.027, 0.050), vec3(0.190, 0.222, 0.350), high * (0.16 + 0.84 * side)) + neon * neon * lit * (0.016 + 0.20 * (1.0 - high) * (1.0 - high)) + neon * lit * 0.018 * (1.0 - side);
              if (uUp < 0.0) body = mix(vec3(0.020, 0.030, 0.052), vec3(0.052, 0.062, 0.096), k) + neon * neon * lit * (0.028 + 0.10 * high) + neon * 0.012 * high; // From below only the streets light it
              C += T * a * body; T *= 1.0 - a; if (T < 0.03) break;
            }
            t += dt;
          }
          float a = 1.0 - T; vec3 col = C / max(a, 0.001); a = mix(a, 1.0, max(far, flat2)); if (T > 0.97) col = mix(vec3(0.02, 0.03, 0.05), neon * 0.05, lit);
          // Thin where it passes right through the eye, solid at the horizon
          gl_FragColor = vec4(mix(col, uHaze, far), a * smoothstep(0.0, 4.0, abs(toEye.y)));
        }`,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1500, 1500).rotateX(-Math.PI / 2) as THREE.PlaneGeometry, mat, 2);
    this.mesh.geometry.setAttribute('aLayer', new THREE.InstancedBufferAttribute(new Float32Array([0, 1]), 1));
    this.mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, -52, 0));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    mat.addEventListener('dispose', () => this.noise.dispose());
  }

  private side = 0;
  private at = new THREE.Matrix4();
  update(time: number, eye: THREE.Vector3, y: number, density: number) {
    this.mesh.position.set(eye.x, y, eye.z);
    const u = this.mesh.material.uniforms, up = eye.y > y ? 1 : -1; u.uTime.value = time; u.uDensity.value = density; u.uMid.value = y; u.uUp.value = up;
    if (up !== this.side) { this.side = up; this.mesh.setMatrixAt(1, this.at.makeTranslation(0, up * HEAP, 0)); this.mesh.instanceMatrix.needsUpdate = true; } // The walk starts on the side of the eye
  }
}
