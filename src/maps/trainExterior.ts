import * as THREE from 'three';
import { DETAIL } from '../world/detail';
import { BOUGH, FAR_PIXEL, FAR_VERTEX, TREES, boughSheet, farShape, farUniforms, setFar, treeHeight, treeKind, treeShape, type FarTree } from '../world/forest';
import { clamp, lerp, seeded, smooth } from '../world/random';
import { SURF, Sculpt } from '../world/sculpt';
import { bridgePiece, fencePiece, hutPiece, loopPiece, mastPiece, polePiece, portalPiece, sleeperPiece, signalPiece, trackPiece, tunnelPiece, wirePiece, haltPiece } from './trainParts';
import { CAR_LENGTH, CAR_STEP, CHUNK, RAIL_Y, bridgeFactor, carZ, sectionAt } from './trainRoute';

const BEHIND = 3, COUNT = 13;
export const SNOW_FOG = 0x22324f;
/** Towards the moon: ahead and to the left, low enough to shine across the carriages through the left windows. */
export const MOON = new THREE.Vector3(-0.68, 0.56, -0.46).normalize();
const RIVER_Y = -84;

// ---- Terrain shape ---------------------------------------------------------
const hash = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), u), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v);
}
const ridge = (x: number, y: number) => {
  let a = 0, k = 0.55, f = 1;
  for (let i = 0; i < 4; i++) { const n = 1 - Math.abs(noise(x * f, y * f) * 2 - 1); a += n * n * k; k *= 0.48; f *= 2.1; }
  return a;
};
/** Middle of the frozen river in the gorge, which winds from one side of the bridge to the other. */
export const riverX = (s: number) => Math.sin(s * 0.0131 + 0.6) * 74 + Math.sin(s * 0.029) * 22;

/** Ground height beside the track. `s` is distance along the route. */
export function groundHeight(x: number, s: number): number {
  const d = Math.abs(x), n = ridge(x * 0.0085 + 7, s * 0.0085);
  // Flat bed, a ditch, the bank thrown up by the plough, then hummocks and buried rocks
  const bank = Math.exp(-(((d - 7.7) / (d < 7.7 ? 0.95 : 1.5)) ** 2)) * (0.5 + noise(x > 0 ? 3 : 9, s * 0.06) * 1.1) * (0.8 + noise(x * 0.9, s * 0.24 + 60) * 0.42), rocks = smooth(0.66, 0.8, noise(x * 0.055 + 40, s * 0.055)) * (2 + noise(x * 0.3, s * 0.3) * 2.6);
  const small = (noise(x * 0.11, s * 0.11) * 1.5 + (noise(x * 0.31 + 5, s * 0.23) - 0.5) * 0.5 + rocks) * smooth(9, 16, d) + bank - smooth(2.4, 3.6, d) * smooth(7.5, 5.5, d) * 0.22;
  // One side climbs at once; the other drops to a valley before the far peaks.
  const h = x > 0
    ? RAIL_Y - 0.3 + small + smooth(8, 210, d) * (24 + n * 165)
    : RAIL_Y - 0.3 + small - smooth(9, 70, d) * 20 + smooth(80, 330, d) * (20 + n * 210);
  const b = bridgeFactor(s), sec = sectionAt(s), t = sec.surface === 'tunnel' ? Math.min(1, sec.into / 18, sec.remaining / 18) : 0;
  if (b > 0) { const floor = -88 + n * 34 + smooth(120, 330, d) * 150 * n; return lerp(h, lerp(RIVER_Y, Math.max(floor, RIVER_Y + 1.5), smooth(17, 46, Math.abs(x - riverX(s)))), smooth(0, 1, b)); }
  if (t > 0) return lerp(h, Math.max(h, 24 + n * 40), t);
  return h;
}

// ---- Surfaces worked out per pixel ------------------------------------------
/** Relief that repeats without a seam: slope in red and green, height in blue, hollows in alpha. Each octave is [cells across, cells along, height, ridged]. */
function relief(size: number, seed: number, octaves: [number, number, number, boolean][], steep: number): THREE.DataTexture {
  const r = seeded(seed), h = new Float32Array(size * size), w = new Float32Array(size * size).fill(1);
  for (const [fx, fy, amp, sharp] of octaves) {
    const g = new Float32Array(fx * fy).map(() => r()), cx: number[] = [], tx: number[] = [];
    for (let i = 0; i < size; i++) { const v = (i / size) * fx, c = Math.floor(v), f = v - c; cx.push(c); tx.push(f * f * (3 - 2 * f)); }
    for (let j = 0; j < size; j++) { const v = (j / size) * fy, c = Math.floor(v), f = v - c, t = f * f * (3 - 2 * f), a = c * fx, b = ((c + 1) % fy) * fx; for (let i = 0; i < size; i++) {
      const x0 = cx[i], x1 = (x0 + 1) % fx, q = lerp(lerp(g[a + x0], g[a + x1], tx[i]), lerp(g[b + x0], g[b + x1], tx[i]), t), k = j * size + i;
      if (sharp) { const n = (1 - Math.abs(q * 2 - 1)) ** 2; h[k] += n * amp * w[k]; w[k] = clamp(n * 1.6, 0.15, 1); } else h[k] += q * amp;
    } }
  }
  let lo = Infinity, hi = -Infinity; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const out = new Uint8Array(size * size * 4), at = (i: number, j: number) => (h[((j + size) % size) * size + ((i + size) % size)] - lo) / (hi - lo), byte = (v: number) => clamp(Math.round(v * 255), 0, 255);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const k = (j * size + i) * 4, c = at(i, j); out[k] = byte(0.5 + (at(i + 1, j) - at(i - 1, j)) * steep); out[k + 1] = byte(0.5 + (at(i, j + 1) - at(i, j - 1)) * steep); out[k + 2] = byte(c); out[k + 3] = byte(0.5 + (c * 4 - at(i + 6, j) - at(i - 6, j) - at(i, j + 6) - at(i, j - 6)) * 1.6); }
  const t = new THREE.DataTexture(out, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
let made: { crag: THREE.DataTexture; drift: THREE.DataTexture } | null = null;
const reliefs = () => (made ??= {
  crag: relief(512, 11, [[3, 3, 1, true], [7, 7, 0.55, true], [15, 15, 0.3, true], [32, 32, 0.16, true], [67, 67, 0.08, true], [130, 130, 0.035, false]], 6),
  drift: relief(512, 23, [[3, 4, 1, false], [6, 11, 0.55, false], [9, 31, 0.3, true], [16, 74, 0.13, true], [60, 90, 0.05, false], [128, 160, 0.03, false]], 9),
});

const f1 = (v: number) => v.toFixed(3);
const FLAT = [carZ(4) - CAR_LENGTH / 2, carZ(4) + CAR_LENGTH / 2], CARGO = [carZ(3) - CAR_LENGTH / 2 - 0.4, carZ(3) + CAR_LENGTH / 2 + 0.8], NOSE = carZ(5) - CAR_LENGTH / 2 - 2.6;
/**
 * The light outside, shared by ground, trees and structures: moon with the shadow of the train, sky and snow-light,
 * warm patches from the carriage windows, the lamps on the flatcar, the headlamp, and air that thickens in the valleys.
 */
const LIGHT = `
  uniform vec3 uFog, uDir; uniform float uMoon; const vec3 MOONLIGHT = vec3(0.54, 0.71, 1.0);
  float trainShade(vec3 w) {
    float a = max(0.0, (w.x - 2.46) / -uDir.x), b = (w.x + 2.46) / -uDir.x; if (b < 0.0) return 0.0;
    float z = w.z + uDir.z * a, y = w.y + uDir.y * a, top = 3.35; if (z > ${f1(FLAT[0])} && z < ${f1(FLAT[1])}) top = 0.0; if (z < ${f1(NOSE)}) top = -9.0;
    float soft = 0.06 + a * 0.03; return smoothstep(top + soft, top - soft, y);
  }
  vec3 trainLight(vec3 w, vec3 n) {
    float side = abs(w.x) - 2.46; if (side > 60.0 || side < 0.0) return vec3(0.0);
    float along = -w.z, car = mod(along, ${f1(CAR_STEP)}), warm = smoothstep(-0.6, 0.8, car) * smoothstep(${f1(CAR_LENGTH + 0.8)}, ${f1(CAR_LENGTH - 0.8)}, car) * step(${f1(CARGO[1])}, w.z);
    float bay = fract(car / 2.75) - 0.5, comb = smoothstep(0.5, 0.5 - 0.09 - side * 0.02, abs(bay)) * 1.12; comb = mix(comb, 0.86, smoothstep(6.0, 26.0, side));
    vec3 to = normalize(vec3(-sign(w.x) * (side + 0.7), 1.6 - w.y, 0.0)); float fall = (0.22 * exp(-side * 0.5) + smoothstep(0.6, 3.6, side) * smoothstep(9.0, 0.0, w.y - side * 0.12)) / (1.0 + side * side * 0.022);
    vec3 l = vec3(1.0, 0.62, 0.30) * warm * comb * fall * (0.25 + 0.75 * max(0.0, dot(n, to))) * 0.62;
    for (int i = -1; i <= 1; i++) { vec3 v = vec3(sign(w.x) * 2.6, 1.05, ${f1(carZ(4))} + float(i) * 8.0) - w; float d2 = dot(v, v); l += vec3(1.0, 0.66, 0.34) * 1.5 * max(0.0, dot(n, v) / sqrt(d2)) / (1.0 + d2 * 0.55); }
    return l;
  }
  vec3 headLamp(vec3 w, vec3 n) {
    vec3 v = w - vec3(0.0, 1.1, ${f1(NOSE)}); float far = -v.z; if (far < 0.0) return vec3(0.0);
    float off = length(vec2(v.x, v.y + far * 0.022)) / (far + 5.0); return vec3(1.0, 0.86, 0.62) * 2.6 * exp(-off * off * 16.0) / (1.0 + far * far * 0.0016) * (0.3 + 0.7 * max(0.0, dot(n, -normalize(v))));
  }
  /** Moon, sky and lamps on a surface. \`own\` lets a little moonlight through: needles and snow. */
  vec3 lit(vec3 n, vec3 w, float own, float shade) {
    float m = max(0.0, (dot(n, uDir) + own) / (1.0 + own)) * (1.0 - trainShade(w)) * shade;
    vec3 sky = mix(vec3(0.040, 0.062, 0.115), vec3(0.058, 0.098, 0.170), 0.5 + 0.5 * n.y) + vec3(0.0, 0.016, 0.009) * max(0.0, n.y);
    return MOONLIGHT * m * 0.40 * uMoon + sky * (0.2 + 0.8 * uMoon) + trainLight(w, n) + headLamp(w, n);
  }
  vec3 air(vec3 c, vec3 w) {
    vec3 v = w - cameraPosition; float d = length(v), far = 1.0 - exp(-pow(d * 0.0030, 1.7)); vec3 dir = v / max(d, 0.01);
    vec3 haze = uFog + vec3(0.05, 0.075, 0.13) * pow(max(0.0, dot(dir, uDir)), 6.0);
    // Mist lies in the hollows: denser the lower it is
    float a = (cameraPosition.y + 30.0) / 13.0, b = (w.y + 30.0) / 13.0, thin = abs(b - a) < 0.01 ? exp(-a) : (exp(-a) - exp(-b)) / (b - a), low = 1.0 - exp(-d * 0.0075 * min(thin, 12.0));
    return mix(mix(c, vec3(0.052, 0.082, 0.150), low * 0.85), haze, far);
  }`;
const shared = (moon: number) => ({ uFog: { value: new THREE.Color(SNOW_FOG) }, uDir: { value: MOON }, uMoon: { value: moon } });

/** Snow and rock. The mesh only gives the large shape; drifts, ripples, gullies and bare rock are added here. */
function groundMaterial(): THREE.ShaderMaterial {
  const { crag, drift } = reliefs();
  return new THREE.ShaderMaterial({
    uniforms: { ...shared(1), uCrag: { value: crag }, uDrift: { value: drift } },
    vertexShader: 'attribute vec2 aRoute; attribute float aIce; varying vec2 vR; varying float vIce; varying vec3 vN, vW; void main() { vR = aRoute; vIce = aIce; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      varying vec2 vR; varying float vIce; varying vec3 vN, vW; uniform sampler2D uCrag, uDrift; ${LIGHT}
      float h21(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      void main() {
        if (vIce > 50.0 && abs(vW.x) < 4.8 && vW.y < 1.1 + sqrt(23.5 - vW.x * vW.x)) discard; // The bore of the tunnel
        vec3 N = normalize(vN); float dist = distance(vW, cameraPosition), wild = smoothstep(14.0, 60.0, abs(vR.x)), steep = smoothstep(0.96, 0.72, N.y);
        vec4 big = texture2D(uCrag, vR / 160.0), mid = texture2D(uCrag, vR.yx / 53.3333 + 0.31), soft = texture2D(uDrift, vR / 40.0), fine = texture2D(uDrift, vR.xy / 10.0 + 0.4);
        vec2 slope = -N.xz / max(N.y, 0.2); slope.y = -slope.y; // Along the route, not along z
        slope += (big.xy - 0.5) * (1.5 * wild + 2.4 * steep) + (mid.xy - 0.5) * (0.35 + 1.5 * steep) * (0.25 + 0.75 * wild) + (soft.xy - 0.5) * 1.0 * (1.0 - 0.75 * steep) + (fine.xy - 0.5) * 0.42 * (1.0 - 0.7 * steep) * (1.0 - smoothstep(20.0, 90.0, dist));
        // What the plough has thrown up: broken crusts, lying as they fell
        float thrown = smoothstep(5.2, 6.6, abs(vR.x)) * smoothstep(11.0, 8.6, abs(vR.x)) * (1.0 - smoothstep(60.0, 140.0, dist)); vec4 torn = texture2D(uCrag, vR.yx / 8.0 + 0.17); slope += (torn.xy - 0.5) * 2.1 * thrown;
        vec3 n = normalize(vec3(-slope.x, 1.0, slope.y));
        float bare = smoothstep(0.70, 0.52, n.y + (mid.b - 0.5) * 0.24 + (big.b - 0.45) * 0.2 + (1.0 - wild) * 0.1); // Snow slides off what is steep
        vec3 rock = mix(vec3(0.055, 0.060, 0.075), vec3(0.17, 0.175, 0.19), mid.a) * (0.65 + 0.7 * fine.b), snow = vec3(0.70, 0.77, 0.90) * (0.82 + 0.30 * soft.a);
        vec3 c = mix(snow, rock, bare); float hollow = mix(1.0, 0.55 + 0.9 * big.a, wild * 0.7) * (0.8 + 0.4 * mid.a) * mix(1.0, 0.55 + 0.9 * torn.a, thrown);
        vec3 light = lit(n, vW, mix(0.12, 0.0, bare), 1.0); vec3 o = c * light * hollow; vec3 eye = normalize(cameraPosition - vW);
        // Crystals that catch the moon one by one
        if (dist < 45.0) { vec2 g = vR * 26.0; float q = h21(floor(g)), tw = step(0.985, q) * smoothstep(0.42, 0.1, length(fract(g) - 0.5)); o += MOONLIGHT * tw * (1.0 - bare) * pow(max(0.0, sin(q * 900.0 + dot(eye, vec3(37.0, 51.0, 43.0)))), 6.0) * 0.9 * (1.0 - smoothstep(12.0, 45.0, dist)) * (light.b * 2.0); }
        // The frozen river: dark blown-clean ice with snow lying across it in tongues
        float ice = smoothstep(0.62, 0.5, vIce + (soft.b - 0.5) * 0.5) * smoothstep(0.35, 0.55, 1.0 - mid.b * 0.7 + (soft.b - 0.5));
        if (ice > 0.0) { vec3 up = normalize(vec3((fine.x - 0.5) * 0.12, 1.0, (fine.y - 0.5) * 0.12)), r = reflect(-eye, up); float f = 0.05 + 0.95 * pow(1.0 - max(0.0, dot(up, eye)), 5.0); vec3 deep = mix(vec3(0.010, 0.030, 0.050), vec3(0.05, 0.10, 0.15), smoothstep(0.7, 1.0, mid.b)); o = mix(o, deep + mix(vec3(0.05, 0.085, 0.16), vec3(0.03, 0.20, 0.13), smoothstep(0.1, 0.6, r.y)) * (0.25 + f) + MOONLIGHT * pow(max(0.0, dot(r, uDir)), 260.0) * 3.0, ice); }
        gl_FragColor = vec4(air(o, vW), 1.0);
      }`,
  });
}

/** Everything built by people: steel, stone, timber, with snow on top. Shapes come from Sculpt, so the surface is in \`surf\`. */
function builtMaterial(inside: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, defines: inside ? { INSIDE: 1 } : {}, uniforms: { ...shared(inside ? 0.04 : 1), uCrag: { value: reliefs().crag } },
    vertexShader: `
      attribute vec3 color; attribute vec4 surf; varying vec3 vC, vN, vW, vO; varying vec4 vS;
      void main() {
        vec4 p = vec4(position, 1.0); vec3 n = normal; vO = position; vS = surf; vC = color;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vec4 w = modelMatrix * p; vW = w.xyz; vN = n; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      varying vec3 vC, vN, vW, vO; varying vec4 vS; uniform sampler2D uCrag; ${LIGHT}
      float is(float k) { return 1.0 - step(0.004, abs(vS.x - k)); }
      void main() {
        if (vS.z > 0.5) { gl_FragColor = vec4(mix(air(vC, vW), vC, 0.6), 1.0); return; }
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float dist = distance(vW, cameraPosition);
        vec3 a = abs(n); vec2 q = a.y > max(a.x, a.z) ? vO.xz : a.x > a.z ? vO.zy : vO.xy; vec4 t = texture2D(uCrag, q / 2.6), s = texture2D(uCrag, q / 0.7 + 0.2);
        vec3 c = vC * (0.66 + 0.68 * t.b); float cut = 0.0;
        if (is(0.94) > 0.5) { // Dressed stone in courses, each block its own shade, with frost in the joints
          #ifdef INSIDE
            q = vec2(vO.z, atan(vO.y - 1.1, vO.x) * 4.9);
          #endif
          float row = floor(q.y / 0.42); vec2 b = vec2(q.x / 0.86 + mod(row, 2.0) * 0.5, q.y / 0.42), f = fract(b); float id = fract(sin(dot(floor(b), vec2(12.9, 78.2))) * 4375.5); vec2 e = min(f, 1.0 - f) * vec2(0.86, 0.42);
          float w = fwidth(q.x) + fwidth(q.y); cut = smoothstep(0.028 + w, 0.006, min(e.x, e.y)) * (1.0 - smoothstep(0.1, 0.5, w)); c *= (0.72 + 0.56 * id) * (1.0 - cut * 0.55); n = normalize(n + vec3(t.x - 0.5, (0.5 - f.y) * 0.25, t.y - 0.5) * 0.7 * (1.0 - smoothstep(0.1, 0.4, w)));
        } else if (is(0.92) > 0.5) { // Ballast with snow between the stones
          c = mix(vec3(0.035, 0.036, 0.04), vec3(0.13, 0.13, 0.14), s.b);
          #ifndef INSIDE
            c = mix(c, vec3(0.74, 0.80, 0.90), smoothstep(0.50, 0.58, t.b + s.b * 0.25));
          #endif
        }
        else if (is(0.38) + is(0.5) > 0.5) c = mix(c, vec3(0.13, 0.062, 0.035), smoothstep(0.42, 0.66, t.b + s.b * 0.2) * 0.75); // Rust
        n = normalize(n + (vec3(s.x, s.y, s.z) - 0.5) * 0.35 * (1.0 - smoothstep(4.0, 30.0, dist)));
        #ifdef INSIDE
          // Lamps along both walls, every 20 m, facing each other's gaps
          vec3 l = vec3(0.007, 0.009, 0.014) + headLamp(vW, n);
          for (int i = 0; i < 2; i++) { float side = i == 0 ? -1.0 : 1.0, z = -vO.z - (i == 0 ? 5.0 : 15.0); vec3 v = vec3(side * 4.35 - vO.x, 1.75 - vO.y, mod(z + 10.0, 20.0) - 10.0); float d2 = dot(v, v); l += vec3(1.0, 0.58, 0.24) * 2.1 * (0.18 + max(0.0, dot(n, v) / sqrt(d2))) / (1.0 + d2 * 0.42); }
          c *= mix(1.0, 0.35, smoothstep(2.8, 6.0, vO.y)); // Eighty years of soot
          vec3 o = c * (l + trainLight(vW, n)); float wet = smoothstep(0.55, 0.75, t.b); o += l * wet * 0.10 * pow(1.0 - max(0.0, dot(n, normalize(cameraPosition - vW))), 3.0);
          gl_FragColor = vec4(mix(o, vec3(0.012, 0.012, 0.014), 1.0 - exp(-dist * 0.006)), 1.0);
        #else
          float snowy = is(0.76); vec3 o = c * (lit(n, vW, snowy * 0.15, 1.0) + vec3(1.0, 0.60, 0.29) * vS.z * 2.6);
          if (vS.y > 0.6 && vS.y < 1.5) { // Above that it is a kind of wood
            vec3 eye = normalize(cameraPosition - vW); o += MOONLIGHT * pow(max(0.0, dot(reflect(-eye, n), uDir)), 24.0) * 0.35 * (1.0 - trainShade(vW)); }
          gl_FragColor = vec4(air(o, vW), 1.0);
        #endif
      }`,
  });
}

/** Trees somebody can nearly touch. */
function treeSkin(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { ...shared(1), uSheet: { value: boughSheet() } },
    vertexShader: 'attribute vec3 color; varying vec2 vUv; varying vec3 vN, vW; varying float vS; void main() { vUv = uv; vS = color.r; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      varying vec2 vUv; varying vec3 vN, vW; varying float vS; uniform sampler2D uSheet; ${BOUGH} ${LIGHT}
      void main() {
        vec4 c = boughTexel(uSheet, vUv, gl_FrontFacing); float a = smoothstep(0.4, 0.4 + max(fwidth(c.a), 1e-3), c.a); if (a <= 0.0) discard;
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = normalize(n * vec3(0.8, -0.35, 0.8)); gl_FragColor = vec4(air(c.rgb * vS * lit(n, vW, 0.3, mix(0.35, 1.0, vS)), vW), a);
      }`,
  });
}
function farSkin(renderer: THREE.WebGLRenderer): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    alphaToCoverage: true, uniforms: { ...shared(1), ...farUniforms(renderer) },
    vertexShader: `${FAR_VERTEX} varying vec3 vW; void main() { vW = farTree(position, modelMatrix); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: `${FAR_PIXEL} varying vec3 vW; ${LIGHT} void main() { vec3 n; vec4 c = farPixel(n); float a = smoothstep(0.4, 0.4 + max(fwidth(c.a), 1e-3), c.a); if (a <= 0.0) discard; gl_FragColor = vec4(air(c.rgb * lit(n, vW, 0.3, 1.0), vW), a); }`,
  });
}
/** Shadows of trees, draped over the snow: the picture of the tree itself, softer towards its top. */
function shadeSkin(renderer: THREE.WebGLRenderer): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { uTreeColor: farUniforms(renderer).uTreeColor },
    vertexShader: 'attribute vec3 aCell; varying vec3 vCell; varying float vD; void main() { vCell = aCell; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; mv.xyz *= 1.0 - 0.35 / max(vD, 1.0); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vCell; varying float vD; uniform sampler2D uTreeColor; void main() { float a = texture2D(uTreeColor, vCell.xy, 0.6 + vCell.z * 2.6).a * (1.0 - vCell.z * 0.35) * exp(-vD * 0.006); gl_FragColor = vec4(mix(vec3(1.0), vec3(0.30, 0.36, 0.47), a), 1.0); }',
  });
}

const COLUMNS = [340, 285, 235, 192, 156, 126, 102, 83, 68, 56, 46, 38, 31, 25.5, 21, 17.5, 14.6, 12.2, 10.4, 9.3, 8.6, 8.0, 7.5, 7.0, 6.4, 5.7, 5.0, 4.2, 3.0, 1.7];
const XS = [...COLUMNS.map((x) => -x), 0, ...[...COLUMNS].reverse()], ROWS = 33, STEP = CHUNK / (ROWS - 1);
interface Tree extends FarTree { close: boolean }

/** 80 m of ground. */
class Chunk {
  readonly mesh: THREE.Mesh;
  index = NaN;
  trees: Tree[] = [];
  private geo = new THREE.BufferGeometry();
  private h = new Float32Array(XS.length * (ROWS + 2));

  constructor(land: THREE.Material) {
    const n = XS.length * ROWS, idx: number[] = [];
    for (const [k, size] of [['position', 3], ['normal', 3], ['aRoute', 2], ['aIce', 1]] as const) this.geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * size), size));
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < XS.length - 1; c++) { const a = r * XS.length + c, b = a + XS.length; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, land); this.mesh.userData.noShadow = true;
  }

  /** Height of the drawn ground, so that trees and shadows sit on it exactly. `z` counts forward. */
  height(x: number, z: number): number {
    let c = 0, e = XS.length - 2; while (c < e) { const m = (c + e + 1) >> 1; if (XS[m] <= x) c = m; else e = m - 1; }
    const v = clamp(z / STEP, -1, ROWS - 0.001), r = Math.floor(v), t = v - r, u = clamp((x - XS[c]) / (XS[c + 1] - XS[c]), 0, 1), k = (r + 1) * XS.length + c, k2 = Math.min(k + XS.length, (ROWS + 1) * XS.length + c);
    return lerp(lerp(this.h[k], this.h[k + 1], u), lerp(this.h[k2], this.h[k2 + 1], u), t);
  }

  fill(index: number): boolean {
    if (index === this.index) return false;
    this.index = index;
    const s0 = index * CHUNK, here = sectionAt(s0 + 1).surface, W = XS.length, { position: pos, normal: nor, aRoute, aIce } = this.geo.attributes, base = (((index % 2) + 2) % 2) * CHUNK, v = new THREE.Vector3();
    // Nudged off the seam so both neighbours agree on which section they belong to.
    for (let r = -1; r <= ROWS; r++) for (let c = 0; c < W; c++) { const z = r * STEP; this.h[(r + 1) * W + c] = groundHeight(XS[c], s0 + (r < 0 || r === ROWS ? z : clamp(z, 0.01, CHUNK - 0.01))); }
    for (let r = 0, i = 0; r < ROWS; r++) for (let c = 0; c < W; c++, i++) {
      const k = (r + 1) * W + c, l = Math.max(0, c - 1), m = Math.min(W - 1, c + 1), y = this.h[k];
      v.set(-(this.h[k - c + m] - this.h[k - c + l]) / (XS[m] - XS[l]), 1, (this.h[k + W] - this.h[k - W]) / (STEP * 2)).normalize();
      pos.setXYZ(i, XS[c], y, -r * STEP); nor.setXYZ(i, v.x, v.y, v.z); aRoute.setXY(i, XS[c], base + r * STEP); aIce.setX(i, here === 'bridge' ? Math.abs(XS[c] - riverX(s0 + r * STEP)) / 30 : here === 'tunnel' ? 99 : 9);
    }
    for (const a of [pos, nor, aRoute, aIce]) a.needsUpdate = true;
    this.geo.computeBoundingSphere();
    this.plant(s0, here);
    return true;
  }

  /** Woods and clearings: trees gather where a slow noise is high, thin out uphill, and keep off cliffs and ice. */
  private plant(s0: number, here: string) {
    const r = seeded(this.index * 7919 + 13); this.trees = [];
    for (let i = 0; i < 420; i++) {
      const side = r() < 0.5 ? -1 : 1, near = i < 60, x = side * (near ? 9.6 + r() * 16 : 24 + r() ** 1.5 * 225), z = r() * CHUNK, d = Math.abs(x), t = r(), vary = r(), size = r();
      if ((here === 'bridge' && (near || Math.abs(x - riverX(s0 + z)) < 30))) continue;
      const wood = noise(x * 0.017 + 11, (s0 + z) * 0.017) * 0.65 + noise(x * 0.06, (s0 + z) * 0.06 + 7) * 0.35; if (wood < (near ? 0.42 : 0.36) + (near ? r() * 0.2 : r() * 0.16)) continue;
      const y = this.height(x, z); if (here === 'tunnel' && y < 9) continue; const gx = Math.abs(this.height(x + 2.5, z) - this.height(x - 2.5, z)) / 5; if (gx > 0.95 || y > 95 + size * 40) continue;
      const edge = wood < 0.5 ? 0.72 : 1; // Smaller at the rim of a wood
      this.trees.push({ x, y: y - 0.15, z, scale: (0.72 + size * 0.62) * edge, kind: treeKind(t), vary, close: near && d < 26 });
    }
  }
}

function nightSky(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const m = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uTime: { value: 0 }, uRoute: { value: 0 }, uMoon: { value: MOON }, uFog: { value: new THREE.Color(SNOW_FOG) }, uCrag: { value: reliefs().crag } },
    vertexShader: 'varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 vP; uniform float uTime, uRoute; uniform vec3 uMoon, uFog; uniform sampler2D uCrag;
      float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      // Thin folded curtains: a ridge of slow noise, squeezed until only its crest is left
      float veil(vec2 p) { float a = n(p * vec2(0.55, 1.3) + vec2(uTime * 0.018, 0.0)), b = n(p * vec2(1.5, 2.6) - vec2(uTime * 0.03, 4.0)) * 0.42, c = abs(fract((a + b) * 1.5) - 0.5) * 2.0; return pow(c, 9.0); }
      /** A mountain range standing beside the line at a distance: moves past slower the further away it is. */
      vec4 range(vec3 d, float away, float wide, float low, float tall, float row, float bright) {
        float flat2 = max(length(d.xz), 1e-3), hx = max(abs(d.x) / flat2, 0.03), far = away / hx, along = uRoute - d.z / flat2 * far, side = d.x > 0.0 ? 0.0 : 0.43;
        vec2 u = vec2(along / wide + side, row + side); float y = d.y / flat2 * far, top = low + tall * (texture2D(uCrag, u, 0.0).b * 0.88 + texture2D(uCrag, vec2(u.x * 6.0, row + 0.3), 0.0).b * 0.13) * (0.55 + 0.45 * smoothstep(0.0, 0.35, hx));
        float px = fwidth(y) + 0.001, a = smoothstep(px, -px, y - top); if (a <= 0.0) return vec4(0.0);
        vec4 t = texture2D(uCrag, vec2(along, y * 1.4) / (wide * 0.22) + side), f = texture2D(uCrag, vec2(along, y * 1.3) / (wide * 0.07)); vec2 g = (t.xy - 0.5) * 2.6 + (f.xy - 0.5) * 1.1;
        vec3 nn = normalize(vec3(-sign(d.x) * 0.75, 0.55 - g.y * 0.8, g.x)); float sun = max(0.0, dot(nn, uMoon)), up = y / max(top, 1.0), rock = smoothstep(0.42, 0.62, abs(g.x) + f.b * 0.35 - 0.1 + up * 0.12);
        vec3 c = mix(vec3(0.70, 0.79, 0.95), vec3(0.11, 0.125, 0.16), rock * 0.85) * (vec3(0.062, 0.090, 0.155) + vec3(0.62, 0.76, 1.0) * sun * 0.40) * bright;
        float haze = 1.0 - exp(-far * 0.00017) * smoothstep(-0.12, 0.8, up + 0.1); return vec4(mix(c, uFog + vec3(0.004, 0.008, 0.014), clamp(haze, 0.0, 1.0)), a);
      }
      void main() {
        vec3 d = normalize(vP); float y = d.y, m = dot(d, uMoon);
        vec3 col = mix(vec3(0.052, 0.088, 0.168), vec3(0.006, 0.010, 0.030), smoothstep(0.0, 0.55, y));
        // Stars: a few bright, many faint, a band where they crowd
        float milky = smoothstep(0.34, 0.0, abs(dot(d, normalize(vec3(0.5, 0.35, 0.8))))) * n(d.xz * 5.0 + 3.0); col += vec3(0.020, 0.026, 0.045) * milky * smoothstep(0.1, 0.5, y);
        for (int i = 0; i < 2; i++) { float k = i == 0 ? 95.0 : 210.0; vec2 g = d.xz / (abs(y) + 0.4) * k; float st = h(floor(g) + 40.0), on = step(i == 0 ? 0.9965 : 0.985 - milky * 0.02, st); vec2 c = fract(g) - 0.5; col += on * smoothstep(i == 0 ? 0.32 : 0.45, 0.0, length(c)) * smoothstep(0.08, 0.35, y) * mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.86, 0.7), fract(st * 571.0)) * (i == 0 ? 0.9 : 0.24) * (0.75 + 0.25 * sin(uTime * 3.0 + st * 900.0)); }
        // Moon with its seas, and the ring of light in the frozen air
        vec3 mr = normalize(cross(uMoon, vec3(0.0, 1.0, 0.0))), mu = cross(mr, uMoon); vec2 mp = vec2(dot(d, mr), dot(d, mu)) / 0.021; float disc = smoothstep(1.0, 0.94, length(mp)) * step(0.0, m);
        col += vec3(0.20, 0.29, 0.48) * pow(max(m, 0.0), 160.0) * 0.55 + vec3(0.05, 0.08, 0.15) * pow(max(m, 0.0), 14.0) + vec3(0.012, 0.016, 0.024) * smoothstep(0.022, 0.0, abs(m - 0.945)); col = mix(col, vec3(1.0, 0.98, 0.93) * (0.95 - 0.42 * smoothstep(0.42, 0.62, n(mp * 1.7 + 5.0)) + 0.1 * n(mp * 6.0)) * 1.25, disc);
        if (y > 0.05) { // Aurora, gathered along the ray from the bottom of the curtain to its top
          float az = atan(d.x, d.z), rays = 0.30 + 0.9 * n(vec2(az * 46.0 + uTime * 0.35, uTime * 0.2)) * (0.55 + 0.6 * n(vec2(az * 118.0 - uTime * 0.5, 2.0))), cover = smoothstep(0.42, 0.72, n(d.xz * 1.35 / (y + 0.55) + vec2(uTime * 0.008, 1.7))), jit = h(gl_FragCoord.xy) * 0.9; vec3 sum = vec3(0.0);
          if (cover > 0.0) for (int i = 0; i < 12; i++) { float k = (float(i) + jit) / 12.0, up = 1.0 + k * k * 0.85; vec2 p = d.xz / (y + 0.13) * up; float v = veil(p * 0.85); sum += mix(mix(vec3(0.10, 0.92, 0.50), vec3(0.12, 0.70, 0.62), k * 2.0), vec3(0.46, 0.22, 0.85), smoothstep(0.35, 1.0, k)) * v * exp(-k * 2.4) * mix(1.0, rays, 0.25 + 0.75 * k); }
          col += sum * cover * 0.15 * smoothstep(0.05, 0.22, y);
        }
        for (int i = 0; i < 3; i++) { vec4 r = i == 0 ? range(d, 5200.0, 12000.0, 260.0, 1500.0, 0.21, 0.9) : i == 1 ? range(d, 2300.0, 6000.0, 90.0, 830.0, 0.57, 0.95) : range(d, 1050.0, 4000.0, 10.0, 380.0, 0.83, 1.0); col = mix(col, r.rgb, r.a); }
        // The range at the end of the line, always the same distance ahead
        { float a = atan(d.x, -d.z), t = 0.03 + 0.10 * texture2D(uCrag, vec2(a * 0.24 + 0.1, 0.4), 0.0).b + 0.012 * texture2D(uCrag, vec2(a * 1.6, 0.7), 0.0).b, e = y - t * smoothstep(0.75, 0.2, abs(a)); vec4 q = texture2D(uCrag, vec2(a * 1.3, y * 2.0)); if (d.z < 0.0 && abs(a) < 0.75) col = mix(col, mix(uFog * 1.1, vec3(0.16, 0.21, 0.32) * (0.5 + 1.3 * smoothstep(0.5, 0.56, q.x)), smoothstep(0.0, 0.13, y) * 0.7), smoothstep(0.0015, -0.0015, e) * (1.0 - step(abs(d.x), 0.0)) * smoothstep(0.75, 0.45, abs(a))); }
        col = mix(col, uFog + vec3(0.05, 0.075, 0.13) * pow(max(m, 0.0), 6.0), smoothstep(0.05, -0.01, y));
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  m.frustumCulled = false;
  return m;
}

/** A plain fir for the shadow map only: moonlight in the carriages is broken up by the trees going past. */
function casterShape(): THREE.BufferGeometry {
  const pos: number[] = [], r = seeded(3);
  for (let k = 0; k < 15; k++) { const t = k / 15, y = 0.12 + t * 0.86, R = 0.24 * (1 - t) ** 0.85 + 0.012; for (let i = 0; i < 7; i++) { const a = i * 0.9 + k * 1.3 + r() * 0.4, w = 0.3, q = R * (0.7 + r() * 0.5); pos.push(0, y + 0.02, 0, Math.cos(a - w) * q, y - q * 0.45, Math.sin(a - w) * q, Math.cos(a + w) * q, y - q * 0.45, Math.sin(a + w) * q); } }
  for (const a of [0, 1.57]) { const c = Math.cos(a) * 0.014, s = Math.sin(a) * 0.014; pos.push(-c, 0, -s, c, 0, s, 0, 0.9, 0); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
}

/** A lump of crust, flat on the side where it broke off. */
const CLODS = 90;
function clodShape(): THREE.BufferGeometry {
  const s = new Sculpt(), g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(0.86 + 0.2 * Math.sin(v.x * 4.1 + 1) * Math.sin(v.y * 3.3 + 2) + 0.12 * Math.sin(v.z * 5.7)); v.y = Math.min(v.y, 0.55 + v.x * 0.2); p.setXYZ(i, v.x, v.y, v.z); }
  s.add(g, SURF.snow, 0xd3e0f2, {}, 30); return s.merge()!;
}
const NEAR_MAX = 60, SHADES = 520, SHADE_ROWS = 9;
/** The moving world outside the train. */
export class TrainExterior {
  readonly group = new THREE.Group();
  readonly sky = nightSky();
  /** Unseen firs that only throw shadows. */
  readonly casters: THREE.InstancedMesh;
  private route = new THREE.Group();
  private chunks: Chunk[] = [];
  private sleepers: THREE.InstancedMesh;
  private clods: THREE.InstancedMesh;
  private near: THREE.InstancedMesh[];
  private far: THREE.InstancedBufferGeometry;
  private shades = new THREE.BufferGeometry();
  private pieces: { mesh: THREE.InstancedMesh; at: (index: number) => number[] }[] = [];
  private from = NaN;
  private eyeChunk = NaN;

  constructor(renderer: THREE.WebGLRenderer) {
    const land = groundMaterial(), built = builtMaterial(false), dark = builtMaterial(true);
    for (let i = 0; i < COUNT; i++) { const c = new Chunk(land); this.chunks.push(c); this.route.add(c.mesh); }
    this.group.add(this.route);
    // Structures. `at` says where in an 80 m piece one stands; a turn of half a circle is written as a negative number less one.
    const kind = (i: number) => sectionAt(i * CHUNK + 1).surface, piece = (g: THREE.BufferGeometry, m: THREE.Material, most: number, at: (i: number) => number[]) => {
      const mesh = new THREE.InstancedMesh(g, m, most); mesh.frustumCulled = false; mesh.userData.noShadow = true; this.pieces.push({ mesh, at }); this.route.add(mesh);
    };
    const snowy = (i: number) => kind(i) === 'snow', loop = (i: number) => snowy(i) && snowy(i - 1) && snowy(i + 1), pickOf = (i: number, n: number) => Math.floor(hash(i, 3.7) * n);
    piece(trackPiece(true), built, COUNT, (i) => (snowy(i) ? [0] : [])); piece(trackPiece(false), dark, COUNT, (i) => (kind(i) === 'tunnel' ? [0] : []));
    piece(bridgePiece(), built, COUNT, (i) => (kind(i) === 'bridge' ? [0] : [])); piece(tunnelPiece(), dark, COUNT, (i) => (kind(i) === 'tunnel' ? [0] : []));
    piece(portalPiece(), built, 6, (i) => (kind(i) !== 'tunnel' ? [] : [...(kind(i - 1) !== 'tunnel' ? [0] : []), ...(kind(i + 1) !== 'tunnel' ? [-1 - CHUNK] : [])]));
    piece(mastPiece(), built, COUNT * 2, (i) => (snowy(i) ? [20, 60] : [])); piece(wirePiece(), built, COUNT, (i) => (snowy(i) ? [0] : [])); piece(polePiece(), built, COUNT * 2, (i) => (snowy(i) ? [10, 50] : []));
    // A passing loop on the left between two points, in every stretch long enough for it
    piece(loopPiece('straight'), built, COUNT, (i) => (loop(i) && loop(i - 1) && loop(i + 1) ? [0] : [])); piece(loopPiece('out'), built, 6, (i) => (loop(i) && !loop(i - 1) && loop(i + 1) ? [0] : [])); piece(loopPiece('in'), built, 6, (i) => (loop(i) && loop(i - 1) && !loop(i + 1) ? [0] : []));
    piece(hutPiece(), built, 6, (i) => (snowy(i) && pickOf(i, 4) === 1 ? [30] : [])); piece(signalPiece(), built, 6, (i) => (snowy(i) && (!snowy(i + 1) || !snowy(i - 1)) ? [40] : [])); piece(fencePiece(), built, COUNT, (i) => (snowy(i) && pickOf(i, 3) === 0 ? [0] : [])); piece(haltPiece(), built, 2, (i) => ([5, 36].includes(((i % 54) + 54) % 54) ? [0] : []));
    for (const x of [-0.75, 0.75]) { const g = trackRail(x), rail = new THREE.Mesh(g, built); rail.frustumCulled = false; rail.userData.noShadow = true; this.group.add(rail); }
    this.sleepers = new THREE.InstancedMesh(sleeperPiece(), built, 200); this.sleepers.frustumCulled = false; this.sleepers.userData.noShadow = true;
    for (let i = 0; i < 200; i++) this.sleepers.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, 55 - i * 1.25));
    this.group.add(this.sleepers);
    // Lumps of crust along the bank
    this.clods = new THREE.InstancedMesh(clodShape(), built, CLODS * 3); this.clods.frustumCulled = false; this.clods.count = 0; this.clods.userData.noShadow = true; this.route.add(this.clods);

    const skin = treeSkin(); this.near = TREES.map((k) => { const m = new THREE.InstancedMesh(treeShape(k), skin, NEAR_MAX); m.frustumCulled = false; m.count = 0; m.userData.noShadow = true; this.route.add(m); return m; });
    this.far = farShape(COUNT * 420); const far = new THREE.Mesh(this.far, farSkin(renderer)); far.frustumCulled = false; far.userData.noShadow = true; this.route.add(far);
    const verts = SHADES * SHADE_ROWS * 2, idx: number[] = []; for (let i = 0; i < SHADES; i++) for (let k = 0; k < SHADE_ROWS - 1; k++) { const a = (i * SHADE_ROWS + k) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    for (const k of ['position', 'aCell']) this.shades.setAttribute(k, new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage)); this.shades.setIndex(idx);
    const shade = new THREE.Mesh(this.shades, shadeSkin(renderer)); shade.frustumCulled = false; shade.renderOrder = 1; shade.material.side = THREE.DoubleSide; this.route.add(shade);
    this.casters = new THREE.InstancedMesh(casterShape(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), NEAR_MAX); this.casters.castShadow = true; this.casters.frustumCulled = false; this.casters.count = 0;
  }

  /** Lists everything that stands on the ground again. Only needed when a new piece of ground appears. */
  private gather(here: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3(), far: FarTree[] = [], count = TREES.map(() => 0), pos = this.shades.attributes.position, cell = this.shades.attributes.aCell; let shades = 0, casters = 0;
    const down = Math.hypot(MOON.x, MOON.z), dx = -MOON.x / down, dz = MOON.z / down, tan = MOON.y / down; // Along the ground, `dz` counts forward
    for (const c of this.chunks) {
      const z0 = (c.index - this.from) * CHUNK, away = c.index - here;
      for (const t of c.trees) {
        const z = -(z0 + t.z), H = treeHeight(t.kind) * t.scale;
        if (t.close && away >= -1 && away <= 1 && (!DETAIL.lite || Math.abs(t.x) < 15) && count[t.kind] < NEAR_MAX) {
          m.compose(at.set(t.x, t.y, z), q.setFromEuler(e.set((t.vary - 0.5) * 0.08, t.vary * 40, ((t.vary * 13) % 1 - 0.5) * 0.08)), size.setScalar(t.scale)); this.near[t.kind].setMatrixAt(count[t.kind]++, m);
          if (t.x < 0 && t.kind < 6 && casters < NEAR_MAX) this.casters.setMatrixAt(casters++, m.compose(at, q, size.set(H, H, H)));
        } else far.push({ x: t.x, y: t.y, z, scale: t.scale, kind: t.kind, vary: t.vary });
        if (shades >= SHADES || Math.abs(t.x) > 75 || away < -1 || away > 3) continue;
        // Follow the shadow over the ground until it reaches the top of the tree
        const g0 = c.height(t.x, t.z), wide = H * 0.29, sx = dz, sz = -dx; let reach = H / tan; for (let k = 0; k < 3; k++) reach = clamp(H / (tan + (c.height(t.x + dx * reach, t.z + dz * reach) - g0) / reach), H * 0.3, H * 3);
        for (let k = 0; k < SHADE_ROWS; k++) { const d = (k / (SHADE_ROWS - 1)) * reach; for (const [u, j] of [[-1, 0], [1, 1]]) {
          const x = t.x + dx * d + sx * u * wide, s = t.z + dz * d + sz * u * wide, y = c.height(x, s), v = clamp((c.height(t.x + dx * d, t.z + dz * d) - g0 + d * tan) / H, 0, 1), i = (shades * SHADE_ROWS + k) * 2 + j;
          pos.setXYZ(i, x, y + 0.03, -(z0 + s)); cell.setXYZ(i, ((t.kind % 4) + 0.02 + (u * 0.5 + 0.5) * 0.96) / 4, (Math.floor(t.kind / 4) + 0.006 + v * 0.985) / 2, v);
        } }
        shades++;
      }
    }
    this.near.forEach((n, i) => { n.count = count[i]; n.visible = count[i] > 0; n.instanceMatrix.needsUpdate = true; });
    setFar(this.far, far); this.shades.setDrawRange(0, shades * (SHADE_ROWS - 1) * 6); pos.needsUpdate = cell.needsUpdate = true; this.casters.count = casters; this.casters.instanceMatrix.needsUpdate = true;
    let clods = 0; for (const c of this.chunks) {
      const away = c.index - here; if (away < -1 || away > 1 || sectionAt(c.index * CHUNK + 1).surface !== 'snow') continue; const r = seeded(c.index * 331 + 5), n = DETAIL.lite ? CLODS / 2 : CLODS;
      for (let i = 0; i < n; i++) { const side = r() < 0.5 ? -1 : 1, x = side * (6.0 + r() * 1.6 + r() * r() * 3.2), z = r() * CHUNK, k = 0.09 + r() ** 3 * 0.42; if (side < 0 && Math.abs(x) < 6.6) continue; m.compose(at.set(x, c.height(x, z) + k * 0.12, -((c.index - this.from) * CHUNK + z)), q.setFromEuler(e.set((r() - 0.5) * 0.9, r() * 6.3, (r() - 0.5) * 0.9)), size.set(k * (0.8 + r() * 0.8), k * (0.5 + r() * 0.5), k)); this.clods.setMatrixAt(clods++, m); }
    } this.clods.count = clods; this.clods.instanceMatrix.needsUpdate = true;
    for (const p of this.pieces) {
      let n = 0; for (const c of this.chunks) for (const z of p.at(c.index)) { const turned = z < 0, d = turned ? -z - 1 : z; if (n < p.mesh.instanceMatrix.count) p.mesh.setMatrixAt(n++, m.makeRotationY(turned ? Math.PI : 0).setPosition(0, 0, -((c.index - this.from) * CHUNK + d))); }
      p.mesh.count = n; p.mesh.visible = n > 0; p.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  update(s: number, time: number, eye: THREE.Vector3) {
    const first = Math.floor(s / CHUNK) - BEHIND, here = Math.floor((s - eye.z) / CHUNK); let changed = first !== this.from || here !== this.eyeChunk;
    this.chunks.forEach((c, slot) => {
      // Each chunk owns the indices equal to its slot modulo COUNT, so only one rebuilds at a time.
      const index = first + ((((slot - first) % COUNT) + COUNT) % COUNT);
      if (c.fill(index)) changed = true;
      c.mesh.position.z = -(index - first) * CHUNK;
    });
    if (changed) { this.from = first; this.eyeChunk = here; this.gather(here); }
    this.route.position.z = this.casters.position.z = s - first * CHUNK;
    this.sleepers.position.z = s % 1.25;
    this.sky.position.copy(eye);
    const u = this.sky.material.uniforms; u.uTime.value = time; u.uRoute.value = (s - eye.z) % 12000;
  }
}

/** One rail, 1000 m of it: foot, web and a head polished by wheels. It never moves, because every metre looks the same. */
function trackRail(x: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], srf: number[] = [], out: [number, number][] = [[-0.065, 0.0], [-0.065, 0.02], [-0.012, 0.035], [-0.012, 0.11], [-0.036, 0.125], [-0.036, 0.158], [0.036, 0.158], [0.036, 0.125], [0.012, 0.11], [0.012, 0.035], [0.065, 0.02], [0.065, 0.0]];
  for (let i = 0; i < out.length - 1; i++) { const [a, b] = out[i], [c, d] = out[i + 1], l = Math.hypot(c - a, d - b), n = [-(d - b) / l, (c - a) / l, 0], top = i === 5; for (const [px, py, z] of [[a, b, 200], [c, d, 200], [a, b, -800], [a, b, -800], [c, d, 200], [c, d, -800]]) { pos.push(x + px, RAIL_Y + py, z); nor.push(...n); col.push(...(top ? [0.55, 0.6, 0.68] : [0.11, 0.075, 0.06])); srf.push(top ? 0.3 : 0.38, 0.9, 0, 1); } }
  const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['surf', srf, 4]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); return g;
}
