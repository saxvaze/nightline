import * as THREE from 'three';
import { CollisionWorld, type Box } from '../world/Collision';
import type { Breakables } from '../world/breakables';
import type { Flyers } from '../world/flyers';
import type { LightPool } from '../world/LightPool';
import type { Materials } from '../world/materials';
import type { LooseThings } from '../world/looseThings';
import type { NavGrid } from '../world/Nav';
import type { Pads } from '../world/pads';
import { screenMaterial } from '../world/screens';
import type { WetMirror } from '../world/WetGround';

/** What every map offers to the rest of the game. */
export interface GameMap {
  scene: THREE.Scene;
  collision: CollisionWorld;
  nav: NavGrid;
  lights: LightPool;
  mats: Materials;
  /** Boost pads. */
  pads: Pads;
  /** Enemies hold their fire beyond this many metres. For open maps, where nobody could close in. */
  readonly reach?: number;
  /** How well enemies shoot here, 1 being indoors. High wind spoils it. */
  readonly theirAim?: number;
  /** How much of a noise is lost here, 0 to 1: a stream, a transformer. Only maps where enemies go by ear have it. */
  muffle?(x: number, z: number): number;
  /** The player shoots from far beyond `reach` here. Whoever cannot shoot back hides and looks out now and then, instead of running at them. */
  readonly afar?: boolean;
  /** The height of open water. A shot that goes in splashes and leaves no mark. */
  readonly water?: number;
  mirror: WetMirror | null;
  /** Things that can be shot to pieces. */
  breakables?: Breakables;
  /** Small things lying about that can be shot, blown and kicked away. */
  loose?: LooseThings;
  /** Traffic in the air. It can be shot at and is heard. */
  flyers?: Flyers;
  /** Pictures for `scene.environment` that take turns, so all of them are freed with the map. */
  surroundings?: THREE.Texture[];
  /** Where the picture for reflections is taken: metal and glass then mirror the real place. Without it they mirror a painted studio. `power` scales it. */
  probe?: { at: THREE.Vector3; power: number };
  unmirrored: THREE.Object3D[];
  tint: [number, number, number];
  footstep: 'wet' | 'metal' | 'snow' | 'moss';
  update(dt: number, time: number, eye: THREE.Vector3): void;
}

const hologram = (color: string, warn: string) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { uTime: { value: 0 }, uOn: { value: 1 }, uSize: { value: new THREE.Vector2(1, 1) }, uA: { value: new THREE.Color(color) }, uB: { value: new THREE.Color(warn) } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform float uTime, uOn; uniform vec2 uSize; uniform vec3 uA, uB; varying vec2 vUv;
    void main() {
      vec2 p = vUv * uSize;
      float grid = smoothstep(0.93, 1.0, max(abs(sin(p.x * 3.14)), abs(sin(p.y * 3.14))));
      float scan = smoothstep(0.12, 0.0, abs(fract(p.y * 0.25 - uTime * 0.35) - 0.5));
      float stripe = step(0.5, fract((p.x + p.y) * 0.8 - uTime * 0.4));
      float edge = step(p.y, 0.35) + step(uSize.y - 0.35, p.y);
      vec3 c = uA * (0.05 + grid * 0.35 + scan * 0.35) + uB * stripe * min(edge, 1.0) * 1.6;
      float cut = step(1.0 - uOn, fract(sin(floor(p.y * 9.0) * 78.2) * 43758.5));
      gl_FragColor = vec4(c * uOn * cut, 1.0);
    }`,
});

/** A light barrier that blocks people until a mission lowers it. */
export class Barrier {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private box: Box;
  private level = 1;
  open = false;

  constructor(map: { collision: CollisionWorld }, x: number, z: number, w: number, h: number, alongZ = false, color = '#ff3355', y = 0) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), hologram(color, '#ffb020'));
    this.mesh.position.set(x, y + h / 2, z);
    if (alongZ) this.mesh.rotation.y = Math.PI / 2;
    this.mesh.material.uniforms.uSize.value.set(w, h);
    this.mesh.renderOrder = 4;
    this.box = map.collision.add(x, y, z, alongZ ? 0.3 : w, h, alongZ ? w : 0.3, { kind: 'glass' });
  }

  set(open: boolean, nav: NavGrid) {
    if (this.open === open) return;
    this.open = open;
    this.box.enabled = !open;
    nav.rebuild();
  }

  update(dt: number, time: number) {
    this.level += ((this.open ? 0 : 1) - this.level) * Math.min(1, dt * 5);
    this.mesh.visible = this.level > 0.01;
    this.mesh.material.uniforms.uTime.value = time;
    this.mesh.material.uniforms.uOn.value = this.level;
  }
}

/** Frees the graphics memory of a map. The billboard material is shared between maps, so it stays. */
export function disposeMap(map: GameMap, renderer: THREE.WebGLRenderer) {
  free(map.scene, renderer);
  for (const t of new Set([map.scene.environment, ...(map.surroundings ?? [])])) t?.dispose();
  map.mirror?.dispose();
}
/** Frees everything under `root`: shapes, materials, shadow maps, bones, and pictures that only a shader knows about. A picture that is shared gets uploaded again when needed. */
export function free(root: THREE.Object3D, renderer: THREE.WebGLRenderer) {
  const keep = screenMaterial();
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    m.geometry?.dispose();
    for (const mat of m.material ? [m.material].flat() : []) {
      if (mat === keep) continue;
      const inShader = (renderer.properties.get(mat) as { uniforms?: Record<string, { value: unknown }> }).uniforms ?? {};
      for (const v of [...Object.values(mat), ...Object.values(inShader).map((u) => u?.value)]) if (v instanceof THREE.Texture && !(v instanceof THREE.DepthTexture)) v.dispose(); // The depth of the picture belongs to the view and outlives the map
      mat.dispose();
    }
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.Light) o.dispose();
    m.skeleton?.dispose();
  });
}
