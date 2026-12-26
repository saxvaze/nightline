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
    const layers = [[0, 1], [-1.6, 0.86], [-3.4, 0.7], [-5.6, 0.5], [-52, 0.3]];
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      uniforms: { uNoise: { value: this.noise }, uTime: { value: 0 }, uShift: { value: this.shift }, uHaze: { value: new THREE.Color(HAZE) }, uDensity: { value: THIN } },
      vertexShader: 'attribute float aLayer; varying float vLayer; varying vec3 vW; void main() { vLayer = aLayer; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `
        uniform sampler2D uNoise; uniform float uTime, uDensity; uniform vec2 uShift; uniform vec3 uHaze; varying float vLayer; varying vec3 vW;
        void main() {
          vec2 g = vW.xz - uShift; vec2 drift = vec2(uTime * 0.6, uTime * 0.25);
          float big = texture2D(uNoise, (g + drift) * 0.0024).r, mid = texture2D(uNoise, (g - drift * 0.7) * 0.009 + 0.3).r, fine = texture2D(uNoise, (g + drift * 1.8) * 0.034).r;
          float puff = big * 0.5 + mid * 0.32 + fine * 0.18;
          // The street grid below shows through as patches of colour
          vec2 cell = g / 46.0; float street = texture2D(uNoise, cell * 0.11 + 0.7).b, hue = texture2D(uNoise, cell * 0.045 + 0.2).r;
          vec3 neon = mix(vec3(1.0, 0.10, 0.50), vec3(0.06, 0.70, 1.0), smoothstep(0.42, 0.58, hue)); neon = mix(neon, vec3(1.0, 0.45, 0.12), smoothstep(0.68, 0.8, street) * 0.3);
          float lit = smoothstep(0.40, 0.72, street), hollow = 1.0 - smoothstep(0.40, 0.62, puff);
          vec3 col = mix(vec3(0.030, 0.060, 0.090), vec3(0.075, 0.120, 0.165), smoothstep(0.40, 0.66, puff)) + neon * neon * lit * (0.05 + 0.24 * hollow) * (1.25 - 0.5 * vLayer);
          float a = vLayer < 0.4 ? 0.9 : smoothstep(0.30 + vLayer * 0.20, 0.42 + vLayer * 0.20, puff) * 0.85; if (vLayer < 0.4) col = neon * (0.1 + 0.5 * lit) + 0.02;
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
