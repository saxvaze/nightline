import * as THREE from 'three';
import { DETAIL } from './detail';

export interface FallOpts {
  count: number;
  /** Size of the box of weather that follows the player. */
  box: [number, number, number];
  velocity: [number, number, number];
  width: number; length: number;
  color: THREE.ColorRepresentation; alpha: number;
  /** 0 is a hard streak, 1 a soft flake. */
  soft: number;
  /** Places under a roof that stay dry: x from and to, height of the roof, z from and to. */
  dry?: [x0: number, x1: number, top: number, z0: number, z1: number][];
}

/** Rain or snow. All motion happens on the graphics card. */
export class Weather {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly velocity: THREE.Vector3;
  private drift = new THREE.Vector3();

  constructor(o: FallOpts) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const count = DETAIL.lite ? Math.round(o.count * 0.55) : o.count;
    const seeds = new Float32Array(count * 4).map(() => Math.random());
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = count;
    this.velocity = new THREE.Vector3(...o.velocity);
    const f = (v: number) => v.toFixed(2), dry = (o.dry ?? []).map(([x0, x1, top, z0, z1]) => `if (p.y < ${f(top)} && p.x > ${f(x0)} && p.x < ${f(x1)} && p.z > ${f(z0)} && p.z < ${f(z1)}) vA = 0.0;`).join('\n          ');
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: {
        uBox: { value: new THREE.Vector3(...o.box) }, uDrift: { value: this.drift }, uVel: { value: this.velocity }, uEye: { value: new THREE.Vector3() },
        uSize: { value: new THREE.Vector2(o.width, o.length) }, uColor: { value: new THREE.Color(o.color) }, uAlpha: { value: o.alpha }, uSoft: { value: o.soft },
        /** Roofed corridor to keep dry: half width, height, then the z range that is open to the sky. */
        uRoof: { value: new THREE.Vector4(0, 0, 0, 0) }, uTime: { value: 0 },
      },
      vertexShader: `
        attribute vec4 aSeed; uniform vec3 uBox, uDrift, uVel, uEye; uniform vec2 uSize; uniform vec4 uRoof; uniform float uSoft, uTime;
        varying vec2 vP; varying float vA;
        void main() {
          vec3 p = aSeed.xyz * uBox + uDrift * (0.8 + aSeed.w * 0.4);
          p += uSoft * 0.5 * vec3(sin(uTime * 1.7 + aSeed.w * 40.0), cos(uTime * 1.3 + aSeed.x * 40.0), 0.0);
          p = mod(p - uEye, uBox) - uBox * 0.5 + uEye;
          vec3 dir = normalize(uVel), view = normalize(p - uEye), side = normalize(cross(dir, view));
          vec3 w = p + side * position.x * uSize.x * (0.6 + aSeed.w * 0.8) + dir * position.y * uSize.y;
          vP = vec2(position.x, position.y);
          float d = length(p - uEye);
          vA = smoothstep(0.4, 2.0, d) * (1.0 - smoothstep(uBox.x * 0.32, uBox.x * 0.5, d));
          if (uRoof.x > 0.0 && abs(p.x) < uRoof.x && p.y < uRoof.y && (p.z < uRoof.z || p.z > uRoof.w)) vA = 0.0;
          ${dry}
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uAlpha, uSoft; varying vec2 vP; varying float vA;
        void main() {
          float a = mix(clamp((1.0 - abs(vP.x)) * vP.y, 0.0, 1.0), smoothstep(1.0, 0.0, length(vec2(vP.x, vP.y * 2.0 - 1.0))), uSoft);
          gl_FragColor = vec4(uColor * a * uAlpha * vA, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  update(dt: number, eye: THREE.Vector3) {
    this.drift.addScaledVector(this.velocity, dt);
    const { x, y, z } = this.mesh.material.uniforms.uBox.value as THREE.Vector3;
    // Keeps numbers small on long sessions. The per-drop speed factor makes this wrap invisible in practice.
    if (this.drift.length() > 5000) this.drift.set(this.drift.x % (x * 5), this.drift.y % (y * 5), this.drift.z % (z * 5));
    this.mesh.material.uniforms.uEye.value.copy(eye);
    this.mesh.material.uniforms.uTime.value += dt;
  }
}
