import * as THREE from 'three';
import { SURF, modelMaterial, type Climate } from '../world/sculpt';

/** How many marks one body shows. The oldest gives its place to the newest. */
export const MOST = 8;
/** The marks travel with the bones, as this many more of them: each has room for two marks. */
export const SPARE = MOST / 2;
/** A mark never grows beyond this, however many shots land in it. */
const WIDEST = 0.095;

/** What a shot lands on, for the ear. */
export type Matter = 'plate' | 'cloth' | 'glass' | 'metal';
const MATTER: Partial<Record<keyof typeof SURF, Matter>> = { paint: 'plate', armour: 'plate', satin: 'plate', carbon: 'plate', polymer: 'plate', metal: 'metal', chrome: 'metal', steel: 'metal', alu: 'metal', glass: 'glass', lens: 'glass', glow: 'glass' };
/** The roughness stored in a model names its surface. */
export function matterOf(rough: number): Matter {
  let best: Matter = 'cloth', near = Infinity;
  for (const k of Object.keys(SURF) as (keyof typeof SURF)[]) { const d = Math.abs(SURF[k][0] - rough); if (d < near) { near = d; best = MATTER[k] ?? 'cloth'; } }
  return best;
}

const TINT = new THREE.Color();
/** The marks on one body, as the shader reads them: place on the body at rest and size, then the colour it still glows in and a number of its own. */
export class Wounds {
  readonly data = new Float32Array(MOST * 8);
  count = 0;
  private next = 0;
  private hot = 0;

  add(p: THREE.Vector3, size: number, tint: THREE.ColorRepresentation) {
    const d = this.data; let i = 0;
    while (i < this.count && Math.hypot(d[i * 8] - p.x, d[i * 8 + 1] - p.y, d[i * 8 + 2] - p.z) > d[i * 8 + 3] * 0.55) i++;
    if (i < this.count) d[i * 8 + 3] = Math.max(d[i * 8 + 3], Math.min(WIDEST, d[i * 8 + 3] * 1.12));
    else { i = this.next; this.next = (i + 1) % MOST; this.count = Math.max(this.count, i + 1); d.set([p.x, p.y, p.z, Math.min(WIDEST, size)], i * 8); d[i * 8 + 7] = Math.random() * 40; }
    TINT.set(tint); d[i * 8 + 4] = TINT.r; d[i * 8 + 5] = TINT.g; d[i * 8 + 6] = TINT.b; this.hot = 1;
  }

  /** The glow goes out within a second or two. The mark stays. */
  cool(dt: number) {
    if (this.hot < 0.004) return; const k = Math.exp(-dt / 0.55); this.hot *= k;
    for (let i = 0; i < this.count; i++) for (let c = 4; c < 7; c++) this.data[i * 8 + c] *= k;
  }
}

/** Bones that also carry the marks to the graphics card, so that everybody can go on sharing one material. */
export class MarkedSkeleton extends THREE.Skeleton {
  constructor(bones: THREE.Bone[], inverses: THREE.Matrix4[], private wounds: Wounds) {
    const spare = Array.from({ length: SPARE }, () => new THREE.Bone()); super([...bones, ...spare], [...inverses, ...spare.map(() => new THREE.Matrix4())]);
  }
  override update() { super.update(); if (this.wounds) (this.boneMatrices as Float32Array).set(this.wounds.data, (this.bones.length - SPARE) * 16); }
}

/** Points spread evenly over a skinned shape, each with the bone that moves it most. */
export interface SkinPoints { pos: Float32Array; nor: Float32Array; bone: Uint8Array; surf: Float32Array; count: number }
const CELL = 0.028;
export function skinPoints(g: THREE.BufferGeometry): SkinPoints {
  const { position: p, normal: n, surf, skinIndex: si, skinWeight: sw } = g.attributes, seen = new Set<string>(), pos: number[] = [], nor: number[] = [], bone: number[] = [], rough: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = n.getX(i), b = n.getY(i), c = n.getZ(i), key = [x, y, z].map((q) => Math.floor(q / CELL)).join() + [a, b, c].map((q) => Math.round(q)).join() + surf.getX(i).toFixed(2);
    if (seen.has(key)) continue; seen.add(key);
    let best = 0; for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, best)) best = k;
    pos.push(x, y, z); nor.push(a, b, c); bone.push(si.getComponent(i, best)); rough.push(surf.getX(i));
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), bone: new Uint8Array(bone), surf: new Float32Array(rough), count: bone.length };
}

const P = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Vector3();
/**
 * Where a line of fire meets a body in the pose it is in. The boxes that decide about a hit are wider than the body, so
 * the nearest place on it counts when the line goes past. `moves` takes each bone from the pose at rest to the world.
 * Gives the place in the world, the same place at rest, and the roughness that names the surface.
 */
export function meet(s: SkinPoints, moves: THREE.Matrix4[], o: THREE.Vector3, d: THREE.Vector3): { at: THREE.Vector3; rest: THREE.Vector3; rough: number } | null {
  let best = -1, least = Infinity;
  for (let i = 0; i < s.count; i++) {
    const e = moves[s.bone[i]].elements, j = i * 3, a = s.nor[j], b = s.nor[j + 1], c = s.nor[j + 2];
    if ((e[0] * a + e[4] * b + e[8] * c) * d.x + (e[1] * a + e[5] * b + e[9] * c) * d.y + (e[2] * a + e[6] * b + e[10] * c) * d.z > -0.05) continue;
    const x = s.pos[j], y = s.pos[j + 1], z = s.pos[j + 2], px = e[0] * x + e[4] * y + e[8] * z + e[12] - o.x, py = e[1] * x + e[5] * y + e[9] * z + e[13] - o.y, pz = e[2] * x + e[6] * y + e[10] * z + e[14] - o.z;
    const t = px * d.x + py * d.y + pz * d.z, off = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - t * t)), worth = t + off * 9;
    if (worth < least) { least = worth; best = i; }
  }
  if (best < 0) return null;
  const m = moves[s.bone[best]]; P.fromArray(s.pos, best * 3).applyMatrix4(m); N.fromArray(s.nor, best * 3).transformDirection(m);
  // From the nearest point along the surface to the line itself
  const down = N.dot(d); Q.copy(o).addScaledVector(d, Q.copy(P).sub(o).dot(N) / Math.min(-0.05, down)); if (Q.distanceTo(P) > CELL * 1.8) Q.copy(P);
  return { at: Q.clone(), rest: Q.clone().applyMatrix4(m.clone().invert()), rough: s.surf[best] };
}

/**
 * The material of everybody who can be shot. Marks lie in the space of the body at rest, so they stay on the plate or the
 * sleeve they are on however it moves. Lamps, eyes and faces take none: a visor must always be found in the dark.
 */
export function woundedMaterial(climate?: Climate): THREE.MeshStandardMaterial {
  const mat = modelMaterial(climate), dress = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    dress.call(mat, s, r);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2D boneTexture; uniform int uFirst;
        vec4 woundAt(int k) { int size = textureSize(boneTexture, 0).x, j = uFirst + k; return texelFetch(boneTexture, ivec2(j % size, j / size), 0); }`)
      .replace('#include <lights_physical_fragment>', `
        float soot = 0.0, hole = 0.0, torn = 0.0, crack = 0.0; vec3 ember = vec3(0.0);
        if (vSurf.z < 0.01 && is(0.58) + is(0.61) + is(0.18) < 0.5) for (int i = 0; i < ${MOST}; i++) {
          vec4 w = woundAt(i * 2); if (w.w <= 0.0) break;
          vec3 off = vObj - w.xyz; float d = dot(off, off); if (d > w.w * w.w * 1.56) continue; d = sqrt(d) / w.w;
          vec4 h = woundAt(i * 2 + 1); float q = d + (mNoise(vObj * 85.0 + h.w) - 0.5) * 0.42;
          soot = max(soot, smoothstep(1.0, 0.3, q)); hole = max(hole, smoothstep(0.30, 0.20, q)); torn = max(torn, smoothstep(0.13, 0.03, abs(q - 0.38)));
          vec2 star = vObjN.x * vObjN.x > 0.5 ? off.zy : off.xy; crack = max(crack, smoothstep(0.90, 0.99, abs(cos(atan(star.y, star.x + 1e-5) * 3.5 + h.w + d * 1.5))) * smoothstep(1.2, 0.5, d));
          ember += h.rgb * exp(-d * d * 14.0);
        }
        float pit = (torn * 0.0012 - hole * 0.0035) * close, pitX = dFdx(pit), pitY = dFdy(pit); vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); // Before the branch: slopes are not defined inside one
        if (soot + crack + ember.r + ember.g + ember.b > 0.001) {
          float pane = is(0.05), soft = clamp(cloth + rip + web + velvet + is(0.82) + is(0.55), 0.0, 1.0), hard = 1.0 - max(soft, pane);
          diffuseColor.rgb *= 1.0 - 0.82 * soot * (1.0 - pane);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.44, 0.45, 0.47), torn * hard * 0.9);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.03, 0.02), torn * soft * 0.7);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.62, 0.66), crack * pane * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.006), hole);
          roughnessFactor = mix(mix(roughnessFactor, 0.85, soot * 0.8), 0.3, torn * hard); metalnessFactor = mix(metalnessFactor * (1.0 - 0.8 * soot * hard), 0.8, torn * hard);
          paint *= 1.0 - soot; carbon *= 1.0 - soot; totalEmissiveRadiance *= 1.0 - 0.8 * soot; totalEmissiveRadiance += ember * 2.2;
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          vec3 grad = sign(det) * (pitX * r1 + pitY * r2) * (1.0 - pane); float g2 = length(grad) / max(abs(det), 1e-12); grad *= min(1.0, 1.2 / max(g2, 1e-6)); normal = normalize(abs(det) * normal - grad);
        }
        #include <lights_physical_fragment>`);
    s.uniforms.uFirst = FIRST;
  };
  mat.customProgramCacheKey = () => 'model wounds';
  return mat;
}
/** Which point of the bones' picture the marks begin at. The same for everybody: they all have the same bones. */
export const FIRST = { value: 0 };
