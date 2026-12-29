import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAD_HALF, type BoostKind, type Pad } from './boost';
import type { CollisionWorld } from './Collision';
import type { LightPool } from './LightPool';
import { hdr } from './materials';
import { SURF, type Sculpt } from './sculpt';

/** Pink belongs to boost pads alone: not to a gun, an enemy or a pickup. */
export const PAD_COLOR = '#ff45e6';
const TOP = 0.07;

interface Placed extends Pad { index: number; kick: number }

/** What the game needs from a map's pads. */
export interface Pads { readonly list: readonly Pad[]; fire(p: Pad): void; update(dt: number, time: number): void }

/** Every boost pad of a map. The bases join the map's batch; all the light above them is one draw call. */
export class PadField {
  readonly list: Placed[] = [];
  private state!: THREE.InstancedBufferAttribute;
  private time = { value: 0 };
  /** How fast the light above a pad fades with distance. Thicker air, higher number. */
  readonly haze = { value: 0.012 };

  constructor(private props: Sculpt, private world: Pick<CollisionWorld, 'add'>, private lights: Pick<LightPool, 'add'>) {}

  add(kind: BoostKind, x: number, z: number, y = 0, o: Pick<Pad, 'to' | 'sure'> = {}) {
    const half = PAD_HALF[kind], s = this.props, w = half * 2;
    s.box(SURF.satin, 0x14161b, x, y + 0.02, z, w, 0.04, w, { r: 0.015 });
    s.rod(SURF.metal, 0x59606d, x, y + 0.045, z, half * 0.96, 0.05, { top: half * 0.86, seg: 40 });
    s.rod(SURF.rubber, 0x0a0b0e, x, y + 0.066, z, half * 0.76, 0.012, { seg: 40 });
    for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const px = x + cx * half * 0.84, pz = z + cz * half * 0.84;
      s.box(SURF.armour, 0xc4cad4, px, y + 0.035, pz, half * 0.26, 0.07, half * 0.26, { r: 0.015, ry: Math.PI / 4 });
      s.rod(SURF.glow, hdr(PAD_COLOR, 2.4), px, y + 0.072, pz, half * 0.06, 0.008, { seg: 14 });
    }
    this.world.add(x, y, z, w, TOP, w, { kind: 'metal' });
    this.lights.add({ x, y: y + 0.7, z, color: PAD_COLOR, power: { leap: 9, dash: 4, vault: 13 }[kind], range: { leap: 7, dash: 4, vault: 12 }[kind] });
    this.list.push({ x, y, z, kind, ...o, index: this.list.length, kick: 0 });
  }

  /** Call once, after the last `add`. */
  build(): THREE.InstancedMesh {
    const mesh = this.columns(), aims = this.list.filter((p) => p.to);
    if (aims.length) mesh.add(this.rings(aims));
    return mesh;
  }

  /** Where each big pad will put you down: a ring on the far roof, with a beam that can be seen across the gap. */
  private rings(aims: Placed[]): THREE.InstancedMesh {
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), beam = new THREE.CylinderGeometry(0.94, 0.94, 1, 40, 1, true).translate(0, 0.5, 0);
    for (const [g, part] of [[flat, 0], [beam, 1]] as const) g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: this.time, uTint: { value: new THREE.Color(PAD_COLOR) } },
      vertexShader: `
        attribute float aPart; varying vec2 vUv; varying float vPart, vFar;
        void main() { vUv = uv; vPart = aPart; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); float d = length(cameraPosition.xz - w.xz); vFar = smoothstep(2.0, 9.0, d) * exp(-d * 0.01); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform float uTime; uniform vec3 uTint; varying vec2 vUv; varying float vPart, vFar;
        void main() {
          float a;
          if (vPart < 0.5) { vec2 p = vUv - 0.5; float r = length(p) * 2.0, turn = atan(p.y, p.x) / 6.2832 + uTime * 0.05; a = smoothstep(0.07, 0.0, abs(r - 0.9)) * step(0.25, fract(turn * 12.0)) * 1.5 + smoothstep(0.05, 0.0, abs(r - fract(-uTime * 0.6) * 0.9)) * (1.0 - r) * 0.9 + smoothstep(0.12, 0.05, r) * 0.8; }
          else a = pow(1.0 - vUv.y, 2.5) * 0.4 * (0.75 + 0.25 * sin(uTime * 3.0)) * vFar;
          gl_FragColor = vec4(uTint * a, 1.0);
        }`,
    });
    const mesh = new THREE.InstancedMesh(mergeGeometries([flat, beam]), mat, aims.length), m = new THREE.Matrix4();
    aims.forEach((p, i) => mesh.setMatrixAt(i, m.makeScale(2.2, 4.5, 2.2).setPosition(p.to!.x, p.to!.y + 0.03, p.to!.z)));
    mesh.frustumCulled = false; mesh.renderOrder = 3;
    return mesh;
  }

  private columns(): THREE.InstancedMesh {
    const flat = new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), tube = new THREE.CylinderGeometry(0.8, 0.68, 1, 28, 1, true).translate(0, 0.5, 0);
    for (const [g, part] of [[flat, 0], [tube, 1]] as const) g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1));
    const geo = mergeGeometries([flat, tube]);
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(this.list.length * 3), 3);
    geo.setAttribute('aState', this.state);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.time, uHaze: this.haze, uTint: { value: new THREE.Color(PAD_COLOR) } },
      vertexShader: `
        attribute float aPart; attribute vec3 aState; uniform float uHaze; varying vec2 vUv; varying vec3 vState; varying float vPart, vNear; varying vec3 vN, vE;
        void main() {
          vUv = uv; vPart = aPart; vState = aState;
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vec3 to = cameraPosition - w.xyz; float d = length(to);
          vE = to / max(d, 0.01); vN = normalize(vec3(position.x, 0.0, position.z) + 1e-4);
          // Fades out around the player, so the light never covers the view, and into the haze far away.
          vNear = smoothstep(0.7, 2.6, length(to.xz)) * exp(-d * uHaze);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        uniform float uTime; uniform vec3 uTint; varying vec2 vUv; varying vec3 vState; varying float vPart, vNear; varying vec3 vN, vE;
        void main() {
          float t = uTime + vState.x * 0.37, kick = vState.y, a;
          if (vPart < 0.5) {
            // Rings close in on the middle, then a bright core.
            float r = length(vUv - 0.5) * 2.0; if (r > 1.0) discard;
            float ring = smoothstep(0.55, 0.95, abs(fract(r * 2.5 + t * 1.1) - 0.5) * 2.0);
            a = ring * (0.35 + 0.65 * r) * 1.5 + smoothstep(0.32, 0.0, r) * 2.2 + smoothstep(0.08, 0.0, abs(r - 0.93)) * 2.6 + kick * 4.0 * (1.0 - r);
            // A big pad shows which way it throws: three arrowheads running forward.
            if (vState.z > 0.5) {
              vec2 p = (vUv - 0.5) * 2.0; float along = p.y - abs(p.x) * -0.75, go = fract(along * 1.5 - t * 1.3), arrow = smoothstep(0.5, 0.56, go) * smoothstep(0.98, 0.92, go) * smoothstep(0.56, 0.5, abs(p.x));
              a = arrow * 1.35 * smoothstep(0.95, 0.7, r) + smoothstep(0.06, 0.0, abs(r - 0.93)) * 1.5 + kick * 4.0 * (1.0 - r);
            }
          } else {
            // Rings climb out of the pad and thin away.
            float y = clamp(vUv.y, 0.0, 1.0), rise = fract(y * 2.6 - t * 1.25), band = smoothstep(0.72, 1.0, rise) * smoothstep(1.0, 0.985, rise);
            float edge = 0.45 + 0.55 * pow(1.0 - min(1.0, abs(dot(normalize(vN.xz + 1e-4), normalize(vE.xz + 1e-4)))), 1.5);
            a = (band * 0.75 + 0.1 + kick * 1.6) * pow(1.0 - y, 1.6) * edge * vNear;
          }
          gl_FragColor = vec4(mix(uTint, vec3(1.0), clamp(a * 0.22, 0.0, 0.6)) * a, 1.0);
        }`,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, this.list.length), m = new THREE.Matrix4();
    for (const p of this.list) {
      const k = PAD_HALF[p.kind], turn = p.to ? Math.atan2(p.x - p.to.x, p.z - p.to.z) : 0;
      mesh.setMatrixAt(p.index, m.makeRotationY(turn).scale(new THREE.Vector3(k, { leap: 2.6, dash: 0.8, vault: 3.4 }[p.kind], k)).setPosition(p.x, p.y + TOP + 0.012, p.z));
      this.state.setXYZ(p.index, p.index, 0, p.to ? 1 : 0);
    }
    mesh.frustumCulled = false; mesh.renderOrder = 3;
    return mesh;
  }

  /** The pad flares as it throws somebody. */
  fire(p: Pad) { const own = this.list.find((q) => q === p); if (own) own.kick = 1; }

  update(dt: number, time: number) {
    this.time.value = time % 1000;
    let busy = false;
    for (const p of this.list) if (p.kick > 0) { p.kick = Math.max(0, p.kick - dt * 2.2); this.state.setY(p.index, p.kick * p.kick); busy = true; }
    if (busy) this.state.needsUpdate = true;
  }
}
