import * as THREE from 'three';
import { DETAIL } from './detail';
import { noiseTexture } from './textures';

/** Everything that draws water looks at these numbers, so the wave on the sea, the sheet on the deck and the spray are one wave. */
export interface SeaState {
  uTime: { value: number };
  /** Where the crest of the big wave is, from west to east, and how high it stands above the sea. Far in the west while there is none. */
  uFront: { value: number }; uHigh: { value: number };
  uNoise: { value: THREE.Texture };
  /** The air: its colour and how thick it is. */
  uFog: { value: THREE.Color }; uThick: { value: number };
  /** The lamp of the lighthouse: x and z, and the direction of its beam. */
  uLamp: { value: THREE.Vector4 };
  /** Lightning, 0 to 1. */
  uFlash: { value: number };
}
export const seaState = (fog: THREE.ColorRepresentation, thick: number): SeaState => ({ uTime: { value: 0 }, uFront: { value: -999 }, uHigh: { value: 0 }, uNoise: { value: noiseTexture(23) }, uFog: { value: new THREE.Color(fog) }, uThick: { value: thick }, uLamp: { value: new THREE.Vector4(0, 0, 1, 0) }, uFlash: { value: 0 } });

/** Length of a wave in metres, half its height, its direction in degrees from east, and how sharp its crest is. The sharpness must not add up to more than 1, or the surface goes through itself. */
const WAVES = [[46, 1.05, 8, 0.24], [29, 0.7, -21, 0.22], [18, 0.42, 34, 0.18], [11, 0.2, -47, 0.13], [6.4, 0.1, 15, 0.1]] as const;
const f = (v: number) => v.toFixed(4);
const GERSTNER = (() => {
  const list = WAVES.map(([len, a, deg, s]) => { const k = (Math.PI * 2) / len, t = (deg * Math.PI) / 180; return `w = ${f(k)} * dot(vec2(${f(Math.cos(t))}, ${f(Math.sin(t))}), p) - ${f(Math.sqrt(9.81 * k))} * uTime + ${f(len)}; S = sin(w); C = cos(w); d = vec2(${f(Math.cos(t))}, ${f(Math.sin(t))}); off += vec3(d.x * ${f(s / k)} * C, ${f(a)} * S, d.y * ${f(s / k)} * C) * calm; slope += d * ${f(a * k)} * C * calm; fold += ${f(s)} * S * calm;`; });
  return `void swell(vec2 p, float calm, out vec3 off, out vec2 slope, out float fold) { off = vec3(0.0); slope = vec2(0.0); fold = 0.0; float w, S, C; vec2 d; ${list.join('\n')} }`;
})();
/** Height of the big wave: steep in front, long behind. It breaks as it meets the barrier. */
const RIDGE = `uniform float uFront, uHigh;
  float ridge(vec2 p) { float at = uFront + sin(p.y * 0.052 + 1.0) * 0.9 + sin(p.y * 0.17) * 0.35, q = p.x - at, h = uHigh * (0.88 + 0.12 * sin(p.y * 0.083 + uTime * 0.4)); return h * exp(-q * q / (q > 0.0 ? 9.5 : 90.0)); }`;

export interface SeaOpts { level: number; /** The barrier: east of here the water is calm. */ lee: number }

/** The open sea round the player. A grid that follows in whole steps, fine near by and coarse far away. */
export class Sea {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private step: number;
  constructor(state: SeaState, private o: SeaOpts) {
    const lite = DETAIL.lite, cell = (this.step = lite ? 2.4 : 1.3), even = lite ? 11 : 26, grow = lite ? 1.19 : 1.115, line = [0]; let w = cell;
    while (line[line.length - 1] < 430) { line.push(line[line.length - 1] + w); if (line.length > even) w *= grow; }
    const axis = [...line.slice(1).reverse().map((v) => -v), ...line], n = axis.length, pos = new Float32Array(n * n * 3), idx: number[] = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { pos.set([axis[j], 0, axis[i]], (i * n + j) * 3); if (i < n - 1 && j < n - 1) { const a = i * n + j; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...state, uLee: { value: o.lee } },
      vertexShader: `uniform float uTime, uLee; varying vec3 vW; varying vec2 vP; varying float vD; ${GERSTNER} ${RIDGE}
        void main() {
          vec2 p = (modelMatrix * vec4(position, 1.0)).xz; float calm = mix(1.0, 0.3, smoothstep(uLee - 12.0, uLee + 6.0, p.x)); vec3 off; vec2 slope; float fold; swell(p, calm, off, slope, fold);
          float r = ridge(p) * (1.0 - smoothstep(uLee - 6.0, uLee - 0.5, p.x)); vP = p; vW = vec3(p.x + off.x + r * r * 0.055, modelMatrix[3].y + off.y + r, p.y + off.z); vec4 mv = viewMatrix * vec4(vW, 1.0); vD = length(mv.xyz); gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uTime, uLee, uThick, uFlash; uniform sampler2D uNoise; uniform vec3 uFog; uniform vec4 uLamp; varying vec3 vW; varying vec2 vP; varying float vD; ${GERSTNER} ${RIDGE}
        // The sky as the water sees it: dark cloud, and in the east the windows of the town, drawn out into streaks
        vec3 sky(vec3 d) {
          vec3 c = mix(vec3(0.034, 0.047, 0.055), vec3(0.010, 0.014, 0.019), smoothstep(0.0, 0.5, d.y)); vec2 h = normalize(d.xz + 1e-5); float east = max(h.x, 0.0), col = texture2D(uNoise, vec2(h.y * 2.6, 0.37)).g;
          c += vec3(0.46, 0.23, 0.085) * pow(east, 5.0) * exp(-d.y * 9.0) * (0.25 + 1.5 * smoothstep(0.42, 0.75, col)); return c + vec3(0.10, 0.13, 0.17) * uFlash * smoothstep(-0.1, 0.5, d.y);
        }
        void main() {
          float calm = mix(1.0, 0.3, smoothstep(uLee - 12.0, uLee + 6.0, vP.x)), near = 1.0 - smoothstep(20.0, 110.0, vD); vec3 off; vec2 slope; float fold; swell(vP, calm, off, slope, fold);
          float mask = 1.0 - smoothstep(uLee - 6.0, uLee - 0.5, vP.x), r = ridge(vP) * mask, e = 0.35; slope += vec2(ridge(vP + vec2(e, 0.0)) - ridge(vP - vec2(e, 0.0)), ridge(vP + vec2(0.0, e)) - ridge(vP - vec2(0.0, e))) / (2.0 * e) * mask;
          vec2 q = vP + off.xz * 0.6; vec2 fine = (texture2D(uNoise, q * 0.047 - uTime * vec2(0.021, 0.006)).rg - 0.5) * 0.9 + (texture2D(uNoise, q * 0.13 - uTime * vec2(0.05, -0.02)).gr - 0.5) * 0.6 * near + (texture2D(uNoise, q * 0.41 - uTime * vec2(0.09, 0.05)).rg - 0.5) * 0.35 * near;
          slope += fine * (0.25 + 0.3 * calm); vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y)), eye = normalize(cameraPosition - vW), rd = reflect(-eye, n); rd.y = abs(rd.y);
          float fres = 0.02 + 0.98 * pow(1.0 - max(dot(eye, n), 0.0), 5.0); fres *= mix(1.0, 0.55, smoothstep(40.0, 200.0, vD)); // Far off a rough sea shows its near sides
          // Light from inside: strongest where a crest is thin
          float lift = clamp((vW.y - (${f(o.level)}) + 0.6) * 0.32, 0.0, 0.85), thin = clamp(r * 0.2, 0.0, 1.0) * smoothstep(-6.0, 1.0, vP.x - uFront);
          vec3 col = vec3(0.0028, 0.0095, 0.0098) + vec3(0.007, 0.030, 0.027) * lift * (0.35 + 1.1 * texture2D(uNoise, vP * vec2(0.03, 0.05) + uTime * 0.01).r) + vec3(0.006, 0.040, 0.034) * min(thin * thin, 1.0) * smoothstep(0.25, 0.95, r / max(uHigh, 0.01)) + sky(rd) * fres;
          // The lamp of the lighthouse goes round
          vec2 to = vW.xz - uLamp.xy; float dl = length(to), ray = pow(max(dot(to / dl, uLamp.zw), 0.0), 900.0) * exp(-dl * 0.006); vec3 sweep = vec3(0.80, 0.92, 1.0) * ray;
          // Foam: where the surface folds, on the back of the big wave, and torn to strips by the wind
          float a = texture2D(uNoise, q * 0.085 + uTime * 0.006).r * 0.6 + texture2D(uNoise, q * 0.27 - uTime * 0.011).g * 0.5, strip = texture2D(uNoise, vec2(q.x * 0.018 - uTime * 0.012, q.y * 0.11)).r;
          float edge = exp(-max(0.0, uLee - 7.0 - vP.x) * 0.16) * step(vP.x, uLee), big = smoothstep(0.35, 1.0, r / max(uHigh, 0.01)) * step(0.05, uHigh), tall = r / max(uHigh, 0.01) * step(0.05, uHigh);
          float v1 = texture2D(uNoise, vec2(q.x * 0.050 + uTime * 0.05, q.y * 0.031)).r, v2 = texture2D(uNoise, vec2(q.x * 0.17 + uTime * 0.11 + v1 * 0.4, q.y * 0.075 + 0.3)).r, vein = (1.0 - smoothstep(0.0, 0.055, abs(v2 - 0.5))) * smoothstep(0.42, 0.62, v1);
          float brk = smoothstep(0.84, 0.99, tall + (v2 - 0.5) * 0.22) * smoothstep(0.30, 0.60, v1 * 0.6 + v2 * 0.5), wake = big * step(vP.x, uFront - 1.5) * (1.0 - smoothstep(4.0, 30.0, uFront - vP.x));
          float over = clamp((uFront - uLee) * 0.12, 0.0, 1.0) * step(uFront, 70.0) * exp(-max(0.0, vP.x - uLee) * 0.11) * step(uLee - 8.0, vP.x); // What ran off the deck
          float foam = smoothstep(0.62, 0.95, a + fold * 0.75 - 0.10) * 0.85 + smoothstep(0.55, 0.85, strip) * smoothstep(0.55, 0.75, a) * 0.22 * calm + smoothstep(0.62, 0.86, a + edge * 0.34) * edge + brk * (0.45 + 0.8 * a) + vein * smoothstep(0.12, 0.5, tall) * 0.5 + smoothstep(0.62, 0.90, a + wake * 0.28) * wake * 0.7 + smoothstep(0.45, 0.8, a + over * 0.4) * over;
          foam = clamp(foam, 0.0, 1.0); vec3 lit = vec3(0.070, 0.094, 0.104) * (0.75 + 0.45 * n.y) + vec3(0.13, 0.15, 0.16) * edge * 0.8 + vec3(0.12, 0.15, 0.19) * uFlash; col = mix(col, lit * (0.7 + 0.6 * a) + sweep * 0.55, foam); col += sweep * (0.05 + fres * 0.35);
          float t = uThick * vD, k = exp(-t * t); gl_FragColor = vec4(mix(uFog, col, k), 1.0);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.userData.noShadow = true; this.mesh.position.y = o.level; this.mesh.renderOrder = -1;
  }
  update(eye: THREE.Vector3) { const s = this.step * 2; this.mesh.position.set(Math.round(eye.x / s) * s, this.o.level, Math.round(eye.z / s) * s); }
}

/** Where the wave runs over the deck. Red: water comes here. Green: it stands behind something high enough. */
export interface WetMap { texture: THREE.DataTexture; x0: number; z0: number; w: number; d: number }

/** The sheet of water on the deck: it comes up behind the crest, thin behind walls, and drains away. */
export class Wash {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private grid: number;
  constructor(state: SeaState, wet: WetMap) {
    const lite = DETAIL.lite, nx = lite ? 58 : 132, nz = lite ? 40 : 88, half = lite ? 40 : 56, g = new THREE.PlaneGeometry(42, half * 2, nx, nz).rotateX(-Math.PI / 2); this.grid = (half * 2) / nz;
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 0.8 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, state, { uWetMap: { value: wet.texture }, uArea: { value: new THREE.Vector4(wet.x0, wet.z0, wet.w, wet.d) } });
      const common = `uniform float uTime, uFront; uniform sampler2D uNoise, uWetMap; uniform vec4 uArea; varying vec3 vFlow;
        float deep(vec2 p, out float back) {
          vec2 m = texture2D(uWetMap, (p - uArea.xy) / uArea.zw).rg; float rag = texture2D(uNoise, vec2(p.y * 0.09, 0.2)).r * 2.2 - 1.1 + (texture2D(uNoise, vec2(p.y * 0.4, 0.7)).r - 0.5) * 0.9; back = uFront - p.x + rag;
          float h = smoothstep(0.0, 1.1, back) * (1.05 * exp(-max(back, 0.0) / 4.6) + 0.15 * exp(-max(back, 0.0) / 24.0)); float lump = texture2D(uNoise, vec2(p.x * 0.055 - uTime * 0.21, p.y * 0.07 + uTime * 0.03)).r, chop = texture2D(uNoise, vec2(p.x * 0.16 - uTime * 0.6, p.y * 0.19)).r; h *= 0.35 + 0.9 * lump + 0.55 * (chop - 0.5); return h * smoothstep(0.35, 0.65, m.r) * mix(1.0, 0.1, m.g);
        }`;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${common}`).replace('#include <beginnormal_vertex>', `vec2 gp = (modelMatrix * vec4(position, 1.0)).xz; float gb, hh = deep(gp, gb), gx = deep(gp + vec2(0.3, 0.0), gb), gz = deep(gp + vec2(0.0, 0.3), gb); vec3 objectNormal = normalize(vec3(-(gx - hh) / 0.3 * 0.7, 1.0, -(gz - hh) / 0.3 * 0.7));`)
        .replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y += hh + 0.012; vFlow = vec3(gp, hh);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${common}`)
        .replace('#include <map_fragment>', `float back; float h = deep(vFlow.xy, back); if (h < 0.012) discard; vec2 fp = vFlow.xy; float run = uTime * 3.2;
          float w1 = texture2D(uNoise, vec2(fp.x * 0.075 - run * 0.055, fp.y * 0.13)).r, w2 = texture2D(uNoise, vec2(fp.x * 0.19 - run * 0.15 + w1 * 0.3, fp.y * 0.34 + 0.4)).r, w3 = texture2D(uNoise, vec2(fp.x * 0.9 - run * 0.7, fp.y * 1.1)).r;
          // Lace: thin where two patches of noise meet, closed to a white crest only at the very front
          float lace = 1.0 - smoothstep(0.0, 0.085, abs(w2 - 0.5 + (w3 - 0.5) * 0.12)), crest = exp(-max(back - 0.25, 0.0) * 1.15), body = smoothstep(0.52, 0.70, w1 * 0.6 + w3 * 0.45);
          float white = clamp(crest * (0.45 + 0.9 * w3) + (lace * 0.75 + body * 0.45) * exp(-back * 0.10), 0.0, 1.0) * (0.55 + 0.6 * w3);
          diffuseColor.rgb = mix(vec3(0.012, 0.040, 0.042) + vec3(0.010, 0.075, 0.066) * smoothstep(0.2, 1.0, h), vec3(0.50, 0.58, 0.60), white); diffuseColor.a = clamp(smoothstep(0.012, 0.10, h) * (0.42 + 0.50 * smoothstep(0.0, 0.6, h)) + white * 0.5 * smoothstep(0.012, 0.05, h), 0.0, 0.94);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.22, 0.85, white);')
        .replace('#include <normal_fragment_maps>', `{ vec2 rip = (vec2(texture2D(uNoise, vec2(fp.x * 0.3 - run * 0.2, fp.y * 0.5)).g, texture2D(uNoise, vec2(fp.x * 0.3 - run * 0.2 + 0.4, fp.y * 0.5 + 0.3)).g) - 0.5) * 0.8; normal = normalize(normal + mat3(viewMatrix) * vec3(rip.x, 0.0, rip.y) * 1.3); }`);
    };
    m.customProgramCacheKey = () => 'wash'; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.userData.noShadow = true; this.mesh.renderOrder = 2; this.mesh.receiveShadow = false;
  }
  update(eye: THREE.Vector3, front: number) { this.mesh.visible = front > -24 && front < 78; this.mesh.position.z = Math.round(eye.z / this.grid) * this.grid; }
}

/** Spray that goes up where water meets the wall: high along the whole edge for the big wave, low and here and there the rest of the time. `edge` gives the x of the wall at a z, in GLSL. */
export class Spray {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor(state: SeaState, edge: string, speed: number, dot: THREE.Texture) {
    const n = DETAIL.lite ? 320 : 900, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    const seeds = new Float32Array(n * 4).map(() => Math.random()); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...state, uDot: { value: dot }, uEye: { value: new THREE.Vector3() } },
      vertexShader: `attribute vec4 aSeed; uniform float uTime, uFront, uHigh, uFlash; uniform vec3 uEye; varying vec2 vP; varying float vA, vS, vD; float hash(float v) { return fract(sin(v * 91.35) * 47453.5); }
        float edgeAt(float z) { ${edge} }
        void main() {
          float z = mod(aSeed.x * 84.0 - uEye.z, 84.0) - 42.0 + uEye.z, x0 = edgeAt(z), t, up, on, wide, s = aSeed.w; bool big = aSeed.y > 0.34;
          if (big) { t = (uFront - x0) / ${f(speed)} + 0.12 - fract(aSeed.y * 37.0) * 0.55; up = 3.5 + 9.5 * fract(s * 7.0) * fract(s * 7.0) + 2.0 * s; on = 1.0; wide = 1.0; }
          else { float part = floor(z / 7.0), len = 6.0 + 6.0 * hash(part), c = uTime / len + hash(part + 3.0); float turn = floor(c); t = fract(c) * len - 0.35 * fract(aSeed.y * 37.0); up = (3.6 + 4.6 * fract(s * 7.0)) * (0.55 + 0.6 * hash(part + turn * 7.0)); on = step(0.35, hash(part * 3.0 + turn)); wide = 0.6; }
          vec3 p = vec3(x0 - 0.3 + (0.8 + 4.6 * fract(s * 13.0)) * t * wide + 0.8 * t * t, (big ? -0.6 : -2.6) + up * t - 4.6 * t * t, z + (fract(s * 29.0) - 0.5) * 2.6 * t);
          float life = big ? 2.3 : 1.7, k = clamp(t / life, 0.0, 1.0), size = (big ? 0.45 + 2.5 * k : 0.22 + 1.1 * k) * (0.6 + 0.8 * s); vec4 mv = viewMatrix * vec4(p, 1.0); vD = length(mv.xyz); vA = on * step(0.0, t) * step(t, life) * smoothstep(0.0, 0.06, k) * (1.0 - k) * (1.0 - k) * smoothstep(0.8, 3.5, vD) * (big ? 0.85 : 0.5); vS = s; vP = position.xy;
          if (vA < 0.003) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } float r = s * 40.0 + t; mv.xy += mat2(cos(r), sin(r), -sin(r), cos(r)) * position.xy * size; gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform sampler2D uDot, uNoise; uniform float uThick, uFlash; uniform vec3 uFog; varying vec2 vP; varying float vA, vS, vD;
        void main() { float a = smoothstep(1.0, 0.15, length(vP)) * smoothstep(0.32, 0.72, texture2D(uNoise, vP * 0.075 + vS * 7.0).r * 0.62 + texture2D(uNoise, vP * 0.2 + vS * 3.0).r * 0.42) * vA; float t = uThick * vD, k = exp(-t * t); gl_FragColor = vec4(mix(uFog, vec3(0.20, 0.245, 0.27) + vec3(0.2) * uFlash, k) * a, a); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.userData.noShadow = true; this.mesh.renderOrder = 6;
  }
  update(eye: THREE.Vector3) { this.mesh.material.uniforms.uEye.value.copy(eye); }
}
