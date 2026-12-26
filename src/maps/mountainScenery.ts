import * as THREE from 'three';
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
}
export const makeAir = (): Air => ({ uTime: { value: 0 }, uMoon: { value: MOON }, uFog: { value: new THREE.Color(NIGHT) }, uThick: { value: 0.005 }, uGust: { value: 0 }, uAurora: { value: 1 }, uNoise: { value: noiseTexture(19) } });

/** The night sky as a function, so the ice can reflect it without drawing the world twice. */
const SKY = (steps: number) => `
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
    const N = 150, R = 830, pos = new Float32Array(N * N * 3), nor = new Float32Array(N * N * 3), idx: number[] = [], v = new THREE.Vector3();
    // Closer together in the middle, where they are seen from nearby.
    const at = (i: number) => { const t = (i / (N - 1)) * 2 - 1; return Math.sign(t) * (Math.abs(t) * 0.45 + Math.abs(t) ** 2.4 * 0.55) * R; };
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
      const x = at(i), z = at(j) - 128, h = farHeight(x, z), e = 3 + Math.hypot(x, z + 128) * 0.012;
      pos.set([x, h, z], k * 3); v.set((farHeight(x - e, z) - farHeight(x + e, z)) / (2 * e), 1, (farHeight(x, z - e) - farHeight(x, z + e)) / (2 * e)).normalize(); nor.set([v.x, v.y, v.z], k * 3);
      if (i < N - 1 && j < N - 1) idx.push(k, k + N, k + 1, k + 1, k + N, k + N + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
    const land = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...air },
      vertexShader: 'varying vec3 vN, vW, vO; varying float vD; void main() { vO = position; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `
        varying vec3 vN, vW, vO; varying float vD; uniform vec3 uMoon, uFog; uniform float uGust, uAurora; uniform sampler2D uNoise;
        void main() {
          vec3 n = normalize(vN); float a = texture2D(uNoise, vO.xz * 0.004).r, b = texture2D(uNoise, vO.xz * 0.021 + vO.y * 0.006).g, c = texture2D(uNoise, vec2(vO.x + vO.z, vO.y * 2.0) * 0.012).r;
          n = normalize(n + vec3(b - 0.5, 0.0, c - 0.5) * 0.7);
          float snow = smoothstep(0.50, 0.70, n.y + (a - 0.5) * 0.5 + (b - 0.5) * 0.35), lit = max(dot(n, uMoon), 0.0);
          // Forest in the valley, bare snow above it
          float wood = smoothstep(-20.0, -70.0, vO.y + (a - 0.5) * 60.0) * smoothstep(0.42, 0.55, b * 0.5 + c * 0.5);
          vec3 base = mix(mix(vec3(0.050, 0.058, 0.080), vec3(0.62, 0.74, 0.95), snow), vec3(0.018, 0.034, 0.045), wood);
          vec3 col = base * (vec3(0.62, 0.78, 1.10) * lit * 0.42 + vec3(0.050, 0.085, 0.165) * (0.55 + 0.45 * n.y) + vec3(0.004, 0.050, 0.030) * uAurora * max(n.y, 0.0));
          float haze = 1.0 - exp(-pow(vD * 0.0017, 1.5)); col = mix(col, vec3(0.040, 0.080, 0.150), haze);
          gl_FragColor = vec4(mix(col, uFog, smoothstep(0.0, 0.3, uGust)), 1.0);
        }`,
    }));
    land.frustumCulled = false;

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

const MAP = { x0: -34, z0: 8, w: 64, d: 272, px: 1024, py: 4096 };

/**
 * What lies on the snow, drawn once: moon shadows of everything solid (red), the trodden path (green) and the ice (blue).
 * Shadows are real shapes pushed along the light, so every rock and wall sits in the snow instead of floating on it.
 */
export function paintGround(boxes: Box[], path: [number, number][]): THREE.CanvasTexture {
  const [c, g] = canvas(MAP.px, MAP.py), sx = MAP.px / MAP.w, sy = MAP.py / MAP.d, X = (x: number) => (x - MAP.x0) * sx, Y = (z: number) => (MAP.z0 - z) * sy;
  g.fillStyle = '#000'; g.fillRect(0, 0, MAP.px, MAP.py); g.globalCompositeOperation = 'lighter';
  const r = seeded(5), dx = -MOON.x / MOON.y, dz = -MOON.z / MOON.y;
  // Soft edges come from drawing small and stretching. Canvas shadows would do it too, but hundreds of them this size overwhelm the graphics card.
  const layer = (small: number) => { const [lc, l] = canvas(MAP.px / small, MAP.py / small); l.scale(1 / small, 1 / small); return { l, done: () => g.drawImage(lc, 0, 0, MAP.px, MAP.py) }; };
  const cast = layer(2), foot = layer(8), wash = layer(8), lake = layer(4);
  const poly = (l: CanvasRenderingContext2D, color: string, pts: [number, number][]) => { l.fillStyle = color; l.beginPath(); pts.forEach(([x, z], i) => (i ? l.lineTo(X(x), Y(z)) : l.moveTo(X(x), Y(z)))); l.closePath(); l.fill(); };
  for (const b of boxes) {
    const w = b.maxX - b.minX, d = b.maxZ - b.minZ, h = Math.min(9, b.maxY);
    if (!b.bulletproof || b.maxY < 0.3 || b.minY > 3.2 || w > 26 || d > 26) continue;
    const k = b.minY > 0.1 ? 0.35 : 1, ox = dx * h, oz = dz * h, pts: [number, number][] = [[b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ]];
    // Outline of the base joined to the same outline pushed along the light (which runs towards +x and +z)
    const hull: [number, number][] = [pts[0], pts[1], [b.maxX + ox, b.minZ + oz], [b.maxX + ox, b.maxZ + oz], [b.minX + ox, b.maxZ + oz], pts[3]];
    poly(cast.l, `rgba(${Math.round(200 * k)},0,0,1)`, hull);
    if (k === 1) poly(foot.l, 'rgb(130,0,0)', pts.map(([x, z]) => [x + Math.sign(x - (b.minX + b.maxX) / 2) * 0.25, z + Math.sign(z - (b.minZ + b.maxZ) / 2) * 0.25])); // The gloom at its foot
  }
  // The path: a shallow trench with boot prints in it
  const along = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0, z))), L = along.getLength();
  for (let s = 0; s < L; s += 0.5) { const p = along.getPointAt(s / L); wash.l.fillStyle = 'rgba(0,120,0,.16)'; wash.l.beginPath(); wash.l.ellipse(X(p.x), Y(p.z), 13 + noise(s * 0.3, 1) * 10, 13, 0, 0, 7); wash.l.fill(); }
  for (const lane of [-0.5, 0.05, 0.55]) for (let s = r(), k = 0; s < L; s += 0.62 + r() * 0.2, k++) {
    const p = along.getPointAt(s / L), t = along.getTangentAt(s / L), side = lane + (k % 2 ? 0.13 : -0.13) + (r() - 0.5) * 0.1, a = Math.atan2(t.x, -t.z) + (r() - 0.5) * 0.3;
    g.save(); g.translate(X(p.x - t.z * side), Y(p.z + t.x * side)); g.rotate(a); g.fillStyle = 'rgba(0,120,0,.75)'; g.beginPath(); g.ellipse(0, -1.2, 1.5, 2.1, 0, 0, 7); g.ellipse(0, 2, 1.1, 1.3, 0, 0, 7); g.fill(); g.restore();
  }
  // Ice
  const shore: [number, number][] = []; for (let i = 0; i < 90; i++) { const a = (i / 90) * 6.2832; let k = 1; for (let n = 0; n < 6; n++) k /= iceEdge(-2 + Math.cos(a) * 21.5 * k, -178 + Math.sin(a) * 20.5 * k); shore.push([-2 + Math.cos(a) * 21.5 * k, -178 + Math.sin(a) * 20.5 * k]); }
  poly(lake.l, 'rgb(0,0,255)', shore); for (const l of [cast, foot, wash, lake]) l.done();
  g.globalCompositeOperation = 'source-over';
  const t = texture(c, false, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false;
  return t;
}

/** Snow, rock and ice in one surface. Lit by the lamps like everything else; the ice also carries the sky. */
function groundMaterial(air: Air, marks: THREE.Texture): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, envMapIntensity: 0.5 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, { uMarks: { value: marks } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG, vGN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position; vGN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vG, vGN; uniform sampler2D uMarks; float gIce, gFrost, gTread;
        ${SKY(7)}
        vec3 marksAt(vec2 p) { return texture2D(uMarks, vec2((p.x - ${MAP.x0.toFixed(1)}) / ${MAP.w.toFixed(1)}, (${MAP.z0.toFixed(1)} - p.y) / ${MAP.d.toFixed(1)})).rgb; }
        float drift(vec2 p) { return texture2D(uNoise, vec2(p.x * 0.055, p.y * 0.13)).r * 0.55 + texture2D(uNoise, vec2(p.x * 0.21, p.y * 0.55) + 0.3).r * 0.16; }
        float crack(vec2 p) { float a = abs(texture2D(uNoise, p * 0.031).r - 0.5), b = abs(texture2D(uNoise, p * 0.083 + 0.4).b - 0.5); return max(smoothstep(0.011, 0.0, a), smoothstep(0.012, 0.0, b) * 0.7); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 gp = vG.xz; float far = length(vViewPosition), near = 1.0 - smoothstep(7.0, 22.0, far);
        vec3 marks = marksAt(gp); bool onMap = gp.x > -33.5 && gp.x < 29.5 && gp.y < 7.5 && gp.y > -263.5; if (!onMap) marks = vec3(0.0);
        float grain = texture2D(uNoise, gp * 1.7).g, big = texture2D(uNoise, gp * 0.017).r;
        float steep = 1.0 - smoothstep(0.55, 0.80, vGN.y + (big - 0.5) * 0.35 + (texture2D(uNoise, vec2(gp.x + gp.y, vG.y) * 0.09).r - 0.5) * 0.4);
        gFrost = smoothstep(0.42, 0.62, texture2D(uNoise, gp * 0.043 + 0.2).r * 0.7 + texture2D(uNoise, vec2(gp.x * 0.09, gp.y * 0.31)).r * 0.4);
        gIce = smoothstep(0.45, 0.6, marks.b + (grain - 0.5) * 0.25); gTread = marks.g * (1.0 - gIce);
        vec3 snow = mix(vec3(0.66, 0.76, 0.93), vec3(0.80, 0.88, 1.0), big) * (0.90 + grain * 0.16);
        snow = mix(snow, vec3(0.46, 0.57, 0.76), gTread * 0.75);
        float strata = texture2D(uNoise, vec2((gp.x + gp.y) * 0.03, vG.y * 0.16)).r, chip = texture2D(uNoise, vec2(gp.x - gp.y, vG.y * 1.4) * 0.16).g;
        vec3 rock = mix(vec3(0.060, 0.070, 0.092), vec3(0.150, 0.165, 0.200), strata) * (0.6 + chip * 0.8);
        vec3 ice = mix(vec3(0.010, 0.040, 0.058), vec3(0.030, 0.095, 0.120), big) + vec3(0.16, 0.24, 0.28) * crack(gp) + vec3(0.030, 0.050, 0.060) * smoothstep(0.55, 0.75, grain);
        ice = mix(ice, snow * 0.8, gFrost * 0.75);
        diffuseColor.rgb = mix(mix(snow, rock, steep), ice, gIce);
        // Moon shadow: what is left is the blue of the open sky
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.20, 0.27, 0.42), min(1.0, marks.r) * (1.0 - gIce * 0.35));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.92, mix(0.13, 0.7, gFrost), gIce);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 e = vec2(0.09, 0.0); float h0 = drift(gp); vec2 slope = vec2(drift(gp + e) - h0, drift(gp + e.yx) - h0) / e.x * 0.75 * (1.0 - gTread);
          float f = 0.035, g0 = texture2D(uNoise, gp * 1.7).g; slope += vec2(texture2D(uNoise, (gp + vec2(f, 0.0)) * 1.7).g - g0, texture2D(uNoise, (gp + vec2(0.0, f)) * 1.7).g - g0) * 0.5 * near;
          if (near > 0.0 && onMap) { vec2 q = vec2(0.05, 0.0); slope -= vec2(marksAt(gp + q).g - marksAt(gp - q).g, marksAt(gp + q.yx).g - marksAt(gp - q.yx).g) * 1.5 * near; }
          slope *= mix(1.0, 0.05 + 0.4 * gFrost, gIce);
          normal = normalize(normal + (viewMatrix * vec4(-slope.x, 0.0, -slope.y, 0.0)).xyz);
        }`)
      .replace('#include <opaque_fragment>', `
        {
          vec3 eye = normalize(cameraPosition - vG);
          // Snow glitters where a crystal happens to face you
          vec2 cell = floor(gp * 46.0); float dotty = smoothstep(0.42, 0.12, length(fract(gp * 46.0) - 0.5)), pick = sh(cell), tw = sh(cell + floor(eye.xz * 26.0));
          outgoingLight += vec3(0.75, 0.88, 1.0) * step(0.985, pick) * step(0.88, tw) * dotty * smoothstep(1.0, 2.6, far) * (1.0 - smoothstep(4.0, 16.0, far)) * (1.0 - gIce) * (1.0 - steep) * (0.25 + 2.5 * dot(outgoingLight, vec3(0.33)));
          if (gIce > 0.01) {
            vec2 wob = (texture2D(uNoise, gp * 0.21).rb - 0.5) * 0.05 + (texture2D(uNoise, gp * 1.1).rg - 0.5) * 0.02;
            vec3 rd = reflect(-eye, normalize(vec3(wob.x, 1.0, wob.y))); rd.y = abs(rd.y);
            float fres = 0.10 + 0.90 * pow(1.0 - max(eye.y, 0.0), 4.0);
            float m = smoothstep(0.9965, 0.9995, dot(normalize(vec3(rd.x, rd.y * 0.75 + uMoon.y * 0.25, rd.z)), uMoon));
            outgoingLight += (skyLight(rd) * 1.25 + vec3(1.0, 1.1, 1.3) * m * 0.9) * fres * gIce * (1.0 - gFrost * 0.7) * (1.0 - uGust);
          }
          // Loose snow streaming over the ground, thin in calm air and thick in a gust
          float run = texture2D(uNoise, vec2(gp.x * 0.034 - uTime * (0.16 + uGust * 0.42), gp.y * 0.42 + sin(gp.x * 0.13 + uTime) * 0.03)).r * texture2D(uNoise, vec2(gp.x * 0.09 - uTime * (0.30 + uGust * 0.8), gp.y * 1.3)).b;
          outgoingLight += vec3(0.30, 0.40, 0.56) * smoothstep(0.24, 0.50, run) * (0.10 + uGust * 0.42) * (onMap ? 1.0 : 0.4);
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'mountain-ground';
  return mat;
}

/** The ground near the path, out to where the slope or the drop takes over. */
export function groundMesh(air: Air, marks: THREE.Texture): THREE.Mesh {
  const xs: number[] = [], zs: number[] = [];
  for (let x = -92; x < -34; x += 4) xs.push(x); for (let x = -34; x <= 34; x += 1) xs.push(x); for (let x = 36; x <= 96; x += 3) xs.push(x);
  for (let z = 70; z > 14; z -= 5) zs.push(z); for (let z = 14; z > NORTH - 12; z -= 1.25) zs.push(z); for (let z = NORTH - 13; z > NORTH - 60; z -= 4) zs.push(z);
  const n = xs.length, pos: number[] = [], nor: number[] = [], idx: number[] = [], v = new THREE.Vector3();
  zs.forEach((z, j) => xs.forEach((x, i) => {
    const h = groundAt(x, z), e = 0.6;
    pos.push(x, h, z); v.set((groundAt(x - e, z) - groundAt(x + e, z)) / (2 * e), 1, (groundAt(x, z - e) - groundAt(x, z + e)) / (2 * e)).normalize(); nor.push(v.x, v.y, v.z);
    if (i < n - 1 && j < zs.length - 1) { const a = j * n + i; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, groundMaterial(air, marks)); m.frustumCulled = false;
  return m;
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

  /** `roofs` are x0, x1, z0, z1 of places that stay dry below 3.6 m. */
  constructor(private air: Air, count: number, roofs: [number, number, number, number][]) {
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
          for (int i = 0; i < ${roofs.length}; i++) if (p.x > uRoofs[i].x && p.x < uRoofs[i].y && p.z > uRoofs[i].z && p.z < uRoofs[i].w && p.y < 3.6) vA = 0.0;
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
export function treeSpots(count: number): THREE.Matrix4[] {
  const r = seeded(31), out: THREE.Matrix4[] = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count * 30 && out.length < count; i++) {
    const z = 40 - r() ** 1.6 * 190, { east } = edgesAt(Math.min(4, z)), x = z > 12 ? -60 + r() * 130 : east + 2.5 + r() ** 1.5 * 42;
    if (r() > smooth(-150, -10, z) + 0.05) continue;
    const h = groundAt(x, z), lean = Math.abs(groundAt(x + 1.5, z) - h);
    if (lean > 2.6 || h < -40) continue;
    out.push(new THREE.Matrix4().compose(new THREE.Vector3(x, h - 0.35, z), q.setFromAxisAngle(up, r() * 6.283), new THREE.Vector3(1, 1, 1).multiplyScalar(0.75 + r() * 0.75)));
  }
  return out;
}
