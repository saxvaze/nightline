import * as THREE from 'three';
import type { CollisionWorld } from '../world/Collision';
import type { Lamp } from '../world/LightPool';
import { clamp, damp } from '../world/random';

/** The light under a guard's gun. It points where they look, so the player sees from far away where that is. White on the round, red once they know. */
const LONG = 8.5, WIDE = 1.75, CALM = '#dcebff', HOT = '#ff5038';

const beam = (color: string, k: number) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color(color).multiplyScalar(k) } },
  // `aHalo` 1 is the lens: a spot that always faces the camera and is brightest when the light does too
  vertexShader: `
    attribute float aHalo; varying float vAlong, vHalo, vFar; varying vec3 vN, vV; varying vec2 vSpot;
    void main() {
      vHalo = aHalo; vAlong = clamp(-position.z / ${LONG.toFixed(1)}, 0.0, 1.0);
      vec4 p = modelViewMatrix * vec4(aHalo > 0.5 ? vec3(0.0) : position, 1.0);
      vec3 to = normalize(-p.xyz), ahead = normalize(mat3(modelViewMatrix) * vec3(0.0, 0.0, -1.0)); vFar = exp(p.z * 0.016);
      if (aHalo > 0.5) { vSpot = position.xy; float f = max(0.0, dot(to, ahead)); vAlong = 0.12 + 1.5 * f * f * f; p.xy += position.xy * (0.07 - p.z * 0.0085) * (0.55 + 0.75 * f); }
      vN = normalMatrix * normal; vV = to; gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `
    uniform vec3 uColor; varying float vAlong, vHalo, vFar; varying vec3 vN, vV; varying vec2 vSpot;
    void main() {
      float a;
      if (vHalo > 0.5) { float r = length(vSpot); a = vAlong * (0.6 * pow(max(0.0, 1.0 - r), 3.0) + 2.6 * smoothstep(0.2, 0.08, r)); }
      else { float f = abs(dot(normalize(vN), normalize(vV))); a = 0.5 * f * f * pow(max(0.0, 1.0 - vAlong), 1.6) * smoothstep(0.0, 0.03, vAlong); }
      gl_FragColor = vec4(uColor * a * vFar, 1.0);
    }`,
});

let shape: THREE.BufferGeometry | null = null, looks: { calm: THREE.ShaderMaterial; hot: THREE.ShaderMaterial } | null = null;
function cone() {
  if (shape) return shape;
  const g = new THREE.CylinderGeometry(WIDE, 0.018, LONG, 20, 5, true).rotateX(-Math.PI / 2).translate(0, 0, -LONG / 2), n = g.attributes.position.count, out = new THREE.BufferGeometry(), spot = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
  const list = (a: ArrayLike<number>, b: number[]) => new THREE.Float32BufferAttribute([...Array.from(a), ...b], 3);
  out.setAttribute('position', list(g.attributes.position.array, spot)); out.setAttribute('normal', list(g.attributes.normal.array, [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]));
  out.setAttribute('aHalo', new THREE.Float32BufferAttribute([...Array.from({ length: n }, () => 0), 1, 1, 1, 1], 1)); out.setIndex([...Array.from(g.index!.array), n, n + 1, n + 2, n, n + 2, n + 3]); g.dispose();
  return (shape = out);
}
/** The beam as a mesh, pointing along -z. Also for drawing it once while a map loads. */
export function torchBeam() { looks ??= { calm: beam(CALM, 1), hot: beam(HOT, 0.8) }; const m = new THREE.Mesh(cone(), looks.calm); m.userData.noShadow = true; m.renderOrder = 5; return m; }

const P = new THREE.Vector3(), D = new THREE.Vector3(), Q = new THREE.Quaternion();
export class Torch {
  readonly mesh = torchBeam();
  /** For the map's `LightPool`: a pool of light a few steps ahead of the guard. It follows by itself. */
  readonly lamp: Lamp = { x: 0, y: 1, z: 0, color: CALM, power: 9, range: 9, on: true };
  private look = 0; private room = LONG; private out = 0;

  /** Hangs it under the barrel. */
  constructor(gun: THREE.Object3D) { this.mesh.position.set(0, 0.04, -0.46); gun.add(this.mesh); }

  /** `hot`: they have found the player. `dead`: it flickers and goes out. */
  update(dt: number, world: CollisionWorld, hot: boolean, dead: boolean) {
    const m = this.mesh; if (dead) { this.out += dt; const on = this.out < 1.1 && Math.sin(this.out * 47) * Math.sin(this.out * 19) > -0.25; m.visible = on; this.lamp.on = this.out < 1.1; this.lamp.power = on ? 5 : 0.01; if (this.out > 1.1) return; }
    m.material = hot ? looks!.hot : looks!.calm; this.lamp.color = hot ? HOT : CALM;
    m.updateWorldMatrix(true, false); m.getWorldPosition(P); D.set(0, 0, -1).applyQuaternion(m.getWorldQuaternion(Q));
    if ((this.look -= dt) <= 0) { this.look = 0.1; this.room = world.raycast(P, D, LONG)?.dist ?? LONG; }
    // Shorter in front of a wall, or it would shine out of the other side
    m.scale.z = damp(m.scale.z, clamp(this.room / LONG + 0.03, 0.08, 1), 14, dt); const at = clamp(this.room * 0.7, 0.3, 3); this.lamp.x = P.x + D.x * at; this.lamp.y = Math.max(0.5, P.y + D.y * at + 0.1); this.lamp.z = P.z + D.z * at;
  }
}
