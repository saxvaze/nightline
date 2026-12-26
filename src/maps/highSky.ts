import * as THREE from 'three';
import { noiseTexture } from '../world/textures';

/** Teal haze: the colour everything far away fades into. */
export const HAZE = 0x0d2430, THIN = 0.0078;

/** Deep indigo with a few stars and a hazy moon. `uVeil` hides it all while the lift is inside a cloud. */
export function highSky(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  return new THREE.Mesh(new THREE.SphereGeometry(760, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uVeil: { value: 0 }, uHaze: { value: new THREE.Color(HAZE) } },
    vertexShader: 'varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uVeil; uniform vec3 uHaze; varying vec3 vP;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 d = normalize(vP); float y = max(d.y, 0.0);
        vec3 col = mix(uHaze, vec3(0.030, 0.026, 0.115), smoothstep(0.0, 0.32, y)); col = mix(col, vec3(0.008, 0.008, 0.040), smoothstep(0.25, 0.9, y));
        // Glow of the city along the horizon: magenta on one side, cyan on the other
        col += mix(vec3(0.13, 0.012, 0.085), vec3(0.0, 0.06, 0.085), smoothstep(-0.7, 0.7, d.x)) * exp(-y * 9.0) * smoothstep(-0.02, 0.05, d.y);
        vec2 p = d.xz / (y + 0.22); float veil = n(p * 2.1) * 0.6 + n(p * 5.3) * 0.4;
        vec2 s = d.xz / (1.0 + d.y) * 190.0; float star = step(0.9955, h(floor(s))) * smoothstep(0.5, 0.0, length(fract(s) - 0.5));
        col += vec3(0.75, 0.85, 1.0) * star * smoothstep(0.12, 0.45, y) * (1.0 - smoothstep(0.35, 0.7, veil));
        vec3 m = normalize(vec3(-0.42, 0.30, -0.86)); float a = dot(d, m);
        float disc = smoothstep(0.99905, 0.99925, a); col = mix(col, vec3(1.25, 1.35, 1.6) * (0.72 + 0.28 * n(d.xy * 60.0)), disc * 0.95);
        col += vec3(0.20, 0.27, 0.42) * (pow(max(a, 0.0), 350.0) * 0.75 + pow(max(a, 0.0), 22.0) * 0.22);
        col += vec3(0.055, 0.045, 0.13) * smoothstep(0.45, 0.8, veil) * smoothstep(0.03, 0.2, y) * (0.4 + pow(max(a, 0.0), 6.0));
        gl_FragColor = vec4(mix(col, uHaze, uVeil), 1.0);
      }`,
  }));
}

/** A sea of cloud, lit from below by the streets, and the glow of the streets under it. */
export class CloudSea {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private noise = noiseTexture(19);
  /** How far the world has slid past, so the clouds go with it. */
  readonly shift = new THREE.Vector2();

  constructor() {
    const layers = [[2.6, 1], [1.0, 0.88], [-0.7, 0.76], [-2.6, 0.62], [-5.2, 0.48], [-52, 0.3]];
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      uniforms: { uNoise: { value: this.noise }, uTime: { value: 0 }, uShift: { value: this.shift }, uHaze: { value: new THREE.Color(HAZE) }, uDensity: { value: THIN } },
      vertexShader: 'attribute float aLayer; varying float vLayer; varying vec3 vW; void main() { vLayer = aLayer; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `
        uniform sampler2D uNoise; uniform float uTime, uDensity; uniform vec2 uShift; uniform vec3 uHaze; varying float vLayer; varying vec3 vW;
        // Bent twice before it is read, so banks curl round each other instead of lying in blotches
        float bank(vec2 g) {
          vec2 q = g + vec2(uTime * 0.6, uTime * 0.25); q += (texture2D(uNoise, q * 0.0013).rg - 0.5) * 120.0; q += (texture2D(uNoise, q * 0.0062 - uTime * 0.0008).gr - 0.5) * 26.0;
          return texture2D(uNoise, q * 0.0026).r * 0.50 + texture2D(uNoise, q * 0.0088 + 0.3).r * 0.31 + texture2D(uNoise, q * 0.029 + uTime * 0.002).r * 0.19;
        }
        void main() {
          vec2 g = vW.xz - uShift; float puff = bank(g), deep = step(vLayer, 0.4);
          // Bright on the side of the moon, and lit from the streets in the hollows
          float side = vLayer > 0.55 ? clamp(0.5 + (puff - bank(g + vec2(-0.44, -0.90) * 7.0)) * 5.5, 0.0, 1.0) : 0.35, crest = smoothstep(0.40, 0.68, puff);
          float street = texture2D(uNoise, g * 0.0021 + 0.7).b, hue = texture2D(uNoise, g * 0.0010 + 0.2).r;
          vec3 neon = mix(vec3(0.92, 0.16, 0.66), vec3(0.06, 0.62, 1.0), smoothstep(0.36, 0.64, hue)); neon = mix(neon, vec3(1.0, 0.42, 0.12), smoothstep(0.60, 0.86, street) * 0.4);
          float lit = smoothstep(0.32, 0.80, street), hollow = 1.0 - smoothstep(0.34, 0.60, puff);
          vec3 col = mix(vec3(0.020, 0.036, 0.062), vec3(0.150, 0.170, 0.275), crest * (0.25 + 0.75 * side)) * (0.55 + 0.45 * vLayer) + neon * neon * lit * (0.030 + 0.17 * hollow) * (1.35 - 0.75 * vLayer) + neon * 0.022 * lit * (1.0 - side);
          float need = 0.20 + vLayer * 0.30, a = mix(smoothstep(need - 0.12, need + 0.14, puff) * 0.86, 0.9, deep); col = mix(col, neon * (0.06 + 0.24 * lit) + 0.02, deep);
          float d = length(cameraPosition - vW), far = 1.0 - exp(-uDensity * uDensity * d * d * 1.0);
          // Thin where it passes right through the eye, solid at the horizon
          a = mix(a, 1.0, far) * smoothstep(0.0, 4.0, abs(cameraPosition.y - vW.y));
          gl_FragColor = vec4(mix(col, uHaze, far), a);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1500, 1500).rotateX(-Math.PI / 2) as THREE.PlaneGeometry, mat, layers.length);
    this.mesh.geometry.setAttribute('aLayer', new THREE.InstancedBufferAttribute(new Float32Array(layers.map(([, k]) => k)), 1));
    layers.reverse().forEach(([y], i) => this.mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, y, 0)));
    (this.mesh.geometry.getAttribute('aLayer') as THREE.BufferAttribute).set(layers.map(([, k]) => k));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    mat.addEventListener('dispose', () => this.noise.dispose());
  }

  update(time: number, eye: THREE.Vector3, y: number, density: number) {
    this.mesh.position.set(eye.x, y, eye.z);
    const u = this.mesh.material.uniforms; u.uTime.value = time; u.uDensity.value = density;
  }
}
