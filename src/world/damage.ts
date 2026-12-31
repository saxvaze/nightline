import * as THREE from 'three';
import { SHARD, MARK, type Effects } from '../entities/Effects';
import type { Sound } from '../core/Audio';
import type { GameMap } from '../maps/GameMap';
import { iceEdge } from '../maps/mountainShape';
import { strike, type Breakable, type Thing } from './breakables';
import { rayBox, type Box, type P3, type RayHit } from './Collision';
import { HitSurface, paneIn, type Mask, type Touch } from './hitSurface';
import type { Lamp } from './LightPool';
import { SURF } from './sculpt';
import { screenMaterial } from './screens';

/** What a surface does when it is shot. Every one has its own mark, splinters, dust and sound. */
export type Skin = 'stone' | 'metal' | 'paint' | 'wood' | 'cloth' | 'rubber' | 'plastic' | 'snow' | 'ice' | 'wet' | 'floor' | 'glass' | 'lamp' | 'screen';

const SKINS: Record<keyof typeof SURF, Skin> = {
  paint: 'paint', armour: 'paint', satin: 'metal', metal: 'metal', chrome: 'metal', steel: 'metal', alu: 'metal', glass: 'glass', rubber: 'rubber', tyre: 'rubber', polymer: 'plastic', carbon: 'plastic',
  cloth: 'cloth', leather: 'cloth', skin: 'cloth', ripstop: 'cloth', webbing: 'cloth', velvet: 'cloth', concrete: 'stone', rock: 'stone', wood: 'wood', woven: 'cloth', bark: 'wood', glow: 'lamp', lens: 'lamp', snow: 'snow', ice: 'ice', wreck: 'metal', poured: 'stone', porcelain: 'stone', eye: 'glass', face: 'cloth',
};
const BY_ROUGHNESS = (Object.keys(SURF) as (keyof typeof SURF)[]).map((k) => [SURF[k][0], SKINS[k]] as const);
/** The roughness stored in a model names its surface. */
export function skinOfSurf(rough: number): Skin {
  let best: Skin = 'metal', near = Infinity;
  for (const [r, skin] of BY_ROUGHNESS) if (Math.abs(r - rough) < near) { near = Math.abs(r - rough); best = skin; }
  return best;
}

/** Remembers how much every window has taken. Bigger panes last a little longer. */
export class GlassBook {
  private taken = new Map<string, number>();
  key(wall: string, x: number, y: number, z: number) { return `${wall}:${Math.round(x * 20)},${Math.round(y * 20)},${Math.round(z * 20)}`; }
  /** `power` is counted in pistol shots, `area` in square metres. */
  hit(id: string, power: number, area: number): 'crack' | 'burst' | 'open' {
    const was = this.taken.get(id) ?? 0; if (was < 0) return 'open';
    const now = was + power, over = now >= Math.min(4.8, 2.3 + 0.9 * Math.pow(area, 0.6)) - 0.02;
    this.taken.set(id, over ? -1 : now); return over ? 'burst' : 'crack';
  }
}

const meets = (a: Box, b: Box, e = 0.12) => a.minX < b.maxX + e && a.maxX > b.minX - e && a.minY < b.maxY + e && a.maxY > b.minY - e && a.minZ < b.maxZ + e && a.maxZ > b.minZ - e;
const wide = (b: Box) => Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
/** All metal boxes that touch each other: the body and the cabin of a car. */
export function bodyOf(box: Box, all: Box[]): Box[] {
  const list = [box]; for (let i = 0; i < list.length; i++) for (const b of all) if (b.kind === 'metal' && wide(b) < 8 && !list.includes(b) && meets(list[i], b, 0.02)) list.push(b);
  return list;
}
/** The bonnet of a car: the end of its long body that is further from the cabin. */
export function bonnet(boxes: Box[]): THREE.Vector3 {
  const body = boxes.reduce((a, b) => (wide(b) > wide(a) ? b : a)), cabin = boxes.find((b) => b !== body && b.maxY > body.maxY - 0.01), alongX = body.maxX - body.minX > body.maxZ - body.minZ;
  const mx = (body.minX + body.maxX) / 2, mz = (body.minZ + body.maxZ) / 2, cx = cabin ? (cabin.minX + cabin.maxX) / 2 : mx, cz = cabin ? (cabin.minZ + cabin.maxZ) / 2 : mz, len = wide(body) * 0.36;
  return new THREE.Vector3(alongX ? mx + (cx > mx ? -len : len) : mx, body.maxY, alongX ? mz : mz + (cz > mz ? -len : len));
}

/** A window in a wall: its lower left corner, its two edges, and which way it faces. */
interface Pane { id: string; corner: THREE.Vector3; across: THREE.Vector3; up: THREE.Vector3; w: number; h: number; n: THREE.Vector3; wall: THREE.Material | null; uv: [number, number, number, number] | null; marks: number[] }

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };

/**
 * Broken windows of facades and shops: a sheet laid over the pane that shows the same room without glass, brighter
 * and without reflections. Along the frame it leaves teeth out, and there the old glass is still seen.
 * The room itself comes from the wall's own material, so it is exactly the one that was behind the glass.
 */
class Openings {
  readonly mesh: THREE.Mesh;
  private at = 0;
  private used = 0;
  static readonly MOST = 48;

  constructor(readonly key: string, rooms: Shader, clock: THREE.IUniform, fog: THREE.Fog | THREE.FogExp2 | null) {
    const n = Openings.MOST, g = new THREE.BufferGeometry(), idx: number[] = [];
    for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2], ['aPane', 4], ['aLight', 4]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 4 * size), size));
    for (let i = 0; i < n * 4; i += 4) idx.push(i, i + 1, i + 2, i, i + 2, i + 3); g.setIndex(idx);
    const sees = rooms.fragmentShader.includes('vec3 inside');
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      fog: !!fog, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...rooms.uniforms, uClock: clock },
      vertexShader: rooms.vertexShader, fragmentShader: sees ? rooms.fragmentShader : rooms.fragmentShader.replace('#include <map_fragment>', 'vec3 inside = vec3(0.02);'),
    }));
    this.mesh.frustumCulled = false; this.mesh.userData.noShadow = true;
  }

  /** The wall's material, asked for its room code instead of a whole shader. */
  static rooms(mat: THREE.Material): Shader {
    const s: Shader = {
      uniforms: {},
      vertexShader: `#include <common>\n#include <fog_pars_vertex>
        attribute vec4 aPane, aLight; varying vec4 vPane, vLight; varying vec2 vMapUv; varying vec3 vViewPosition;
        void main() {
          vMapUv = uv; vPane = aPane; vLight = aLight;
          #include <begin_vertex>
          vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0); vViewPosition = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `#include <common>\n#include <fog_pars_fragment>
        uniform float uClock; varying vec4 vPane, vLight; varying vec2 vMapUv; varying vec3 vViewPosition;
        float tooth1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
        void main() {
          // Teeth: long ones at the bottom and in the corners. A few drop out in the first seconds.
          vec2 p = vPane.xy * vPane.zw, e = min(p, vPane.zw - p); float seed = fract(vLight.w * 0.137) * 50.0, age = uClock - vLight.w, d = min(e.x, e.y), low = step(p.y, e.x + 0.001);
          float along = e.x < e.y ? p.y + step(vPane.x, 0.5) * 7.0 : p.x + step(vPane.y, 0.5) * 13.0, reach = 0.0;
          along += 0.05 * sin(along * 11.0 + seed) + 0.03 * sin(along * 27.0 + seed * 2.0); // Teeth of all widths
          for (int k = 0; k < 2; k++) { float w = k == 0 ? 0.21 : 0.10, c = floor(along / w), f = fract(along / w), h = tooth1(c + seed + float(k) * 31.0), m = 0.12 + 0.76 * tooth1(c * 3.0 + seed), tall = h * h * h * (k == 0 ? 0.24 + 0.16 * low : 0.09) * step(age, 0.25 + 60.0 * tooth1(c * 7.0 + seed) * h); reach = max(reach, tall * (f < m ? f / m : (1.0 - f) / (1.0 - m))); }
          reach += 0.010 + 0.05 * smoothstep(0.16, 0.0, max(e.x, e.y));
          vec4 diffuseColor = vec4(1.0); vec3 totalEmissiveRadiance = vec3(0.0);
          #include <map_fragment>
          float px = fwidth(d) + 1e-4, rim = smoothstep(0.004 + px, 0.0, d - reach), glint = 0.18 + 1.2 * pow(tooth1(floor(along / 0.021) + seed), 3.0);
          // The wall is as thick as a hand: shade under the lintel and beside the frame
          float deep = mix(0.45, 1.0, smoothstep(0.0, 0.20, vPane.w - p.y)) * mix(0.7, 1.0, smoothstep(0.0, 0.10, e.x));
          vec3 col = inside * 1.3 * deep + vLight.rgb * rim * glint * vec3(0.75, 0.95, 1.0);
          if (d < reach) { float leaf = tooth1(floor(along / 0.09) + seed), vein = smoothstep(0.004 + px, 0.0, abs(fract(along / 0.047 + d * (leaf - 0.5) * 9.0 + seed) - 0.5) * 0.047); col = inside * 0.62 + vLight.rgb * vec3(0.7, 0.95, 1.0) * (0.07 + 0.20 * leaf * leaf + vein * 0.35 + rim * glint); }
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
        }`,
    };
    (mat.onBeforeCompile as unknown as (s: Shader) => void)(s);
    // It is glass from edge to edge here, whatever hangs in the window: that has gone with it.
    s.fragmentShader = s.fragmentShader.replace('texture2D(uDetail, vMapUv).rgb', 'vec3(1.0, 0.25, 0.0)');
    return s;
  }

  add(p: Pane, light: THREE.Color, now: number) {
    const i = (this.at++ % Openings.MOST) * 4, g = this.mesh.geometry, a = g.attributes as Record<string, THREE.BufferAttribute>, [u0, v0, u1, v1] = p.uv!, q = new THREE.Vector3(); this.used = Math.min(Openings.MOST, this.used + 1);
    ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).forEach(([x, y], k) => {
      q.copy(p.corner).addScaledVector(p.across, x * p.w).addScaledVector(p.up, y * p.h).addScaledVector(p.n, 0.003); a.position.setXYZ(i + k, q.x, q.y, q.z); a.normal.setXYZ(i + k, p.n.x, p.n.y, p.n.z);
      a.uv.setXY(i + k, x ? u1 : u0, y ? v1 : v0); a.aPane.setXYZW(i + k, x, y, p.w, p.h); a.aLight.setXYZW(i + k, light.r, light.g, light.b, now);
    });
    for (const at of Object.values(a)) { at.addUpdateRange(i * at.itemSize, 4 * at.itemSize); at.needsUpdate = true; }
    g.setDrawRange(0, this.used * 6);
  }
  get busy() { return this.used > 0; }
}

/** Something that gets worse with every hit. */
interface State { thing: Thing; taken: number; smoke: number; dead: boolean; alarm: number; chirp: number }
interface Dying { lamp: Lamp; left: number; flicker: number }

/** Who fired: the colour of the shot, how many pistol shots it is worth, and how much of the show to leave out. */
export interface Shot { tint: string; power: number; mine: boolean; /** Pellets after the first make less dust and no sound. */ quiet?: boolean }

const T = new THREE.Vector3(), V = new THREE.Vector3(), LIT = new THREE.Color(), INK = new THREE.Color(), TINT = new THREE.Color(), PALE = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1), HOT = new THREE.Color(4.4, 3.5, 2.5), BLACK = new THREE.Color(0, 0, 0);
const rnd = (k: number) => (Math.random() - 0.5) * 2 * k, some = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * What shots do to a map. The solid boxes have already decided what stops a bullet; this decides what the player
 * sees and hears of it: marks, splinters, breaking glass, dying lamps, smoking cars. It never changes a fight.
 */
const FOAM = new THREE.Color(0.5, 0.6, 0.6);
export class Damage {
  readonly surface: HitSurface;
  private list: Breakable[];
  private things: Thing[];
  private owner = new Map<THREE.Object3D, Breakable>();
  private book = new GlassBook();
  private panes = new Map<string, Pane>();
  private masks = new Map<THREE.Material, Mask | null>();
  private rooms = new Map<THREE.Material, Openings>();
  private openings: Openings[] = [];
  private states = new Map<Box, State>();
  private dying: Dying[] = [];
  private sides = new Map<THREE.Object3D, { x: number; y: number; z: number; marks: Set<number> }>();
  private draughts: { at: THREE.Vector3; to: P3; w: number; h: number; owed: number }[] = [];
  private signs = new Map<string, number>();
  /** Panes that are gone, for shots that fly out through them. */
  private holes: Pane[] = [];
  private clock = { value: 0 };
  /** How much wind comes in through broken windows here, 0 to 1. */
  draught = 0;

  constructor(private map: GameMap, private fx: Effects, private sound: Sound) {
    this.surface = new HitSurface(map.scene);
    const { breakables } = map; this.list = breakables?.list ?? []; this.things = breakables?.things ?? [];
    for (const b of this.list) if (b.index === undefined) b.mesh?.traverse((o) => this.owner.set(o, b));
    fx.lit = (p, out) => this.light(p, out);
    for (const mat of [...map.mats.facades, map.mats.shops]) {
      const s = Openings.rooms(mat), key = s.fragmentShader + JSON.stringify([s.uniforms.uCells?.value, s.uniforms.uSize?.value, s.uniforms.uLit?.value]);
      let o = this.openings.find((q) => q.key === key); if (!o) { o = new Openings(key, s, this.clock, map.scene.fog); this.openings.push(o); }
      this.rooms.set(mat, o);
    }
    // Read while loading: it takes a tenth of a second or more. Maps without such walls never need it
    const used = new Set<THREE.Material>(); map.scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (Array.isArray(m)) m.forEach((q) => used.add(q)); else if (m) used.add(m); });
    for (const mat of this.rooms.keys()) if (used.has(mat)) this.mask(mat);
    fx.group.add(...this.openings.map((o) => o.mesh)); fx.unmirrored.push(...this.openings.map((o) => o.mesh));
  }

  /** Light of the lamps around a point, for dust and splinters. */
  private light(p: P3, out: THREE.Color): THREE.Color {
    out.setRGB(0.10, 0.12, 0.17);
    for (const l of this.map.lights.lamps) {
      if (l.on === false) continue;
      const d2 = (l.x - p.x) ** 2 + (l.y - p.y) ** 2 + (l.z - p.z) ** 2; if (d2 > l.range * l.range) continue;
      out.add(PALE.set(l.color).multiplyScalar((l.power * this.map.lights.master * (1 - d2 / (l.range * l.range)) * 0.22) / (1 + d2)));
    }
    const k = Math.max(out.r, out.g, out.b); return k > 1.1 ? out.multiplyScalar(1.1 / k) : out;
  }

  /** The height of the floor under a point. What stands on it does not count: its box is not its shape, and splinters would hang in the air. */
  private ground(x: number, y: number, z: number): number {
    const w = this.map.collision; let at = y;
    for (let i = 0; i < 4; i++) {
      const hit = w.raycast({ x, y: at, z }, { x: 0, y: -1, z: 0 }, 60); if (!hit) { at = w.floorY; break; }
      const b = hit.box; at -= hit.dist; if ((b.maxX - b.minX) * (b.maxZ - b.minZ) > 14 || b.maxY - b.minY < 0.2) break;
      at = b.minY - 0.002; if (at <= w.floorY + 0.05) { at = w.floorY; break; }
    }
    return w.ground && !w.onGround(x, z) ? at - 40 : at;
  }

  // ---- A shot ----------------------------------------------------------------
  /**
   * A line of fire from `o` along `d` that ends after `dist` metres, at `wall` or in somebody.
   * Returns where it is seen to end: on the drawn surface instead of the invisible box.
   */
  shot(o: P3, d: P3, dist: number, wall: RayHit | null, by: Shot): THREE.Vector3 {
    const near = this.map.loose?.shot(o, d, dist, by.power); if (near) this.thrown(near, d, by);
    const at = (t: number) => new THREE.Vector3(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t);
    if (this.map.water !== undefined && wall && o.y + d.y * dist < this.map.water + 0.1) { const p = at(dist); this.fx.splash(p, FOAM, 1, this.map.water); if (!by.quiet) this.sound.impact('wet', p); return p; }
    let reach = dist;
    if (wall) { // As far as the far side of the box, but no more than a stride into a building
      const b = wall.box; let out = Infinity;
      if (b.maxX < 1e5) for (const [p, v, lo, hi] of [[o.x, d.x, b.minX, b.maxX], [o.y, d.y, b.minY, b.maxY], [o.z, d.z, b.minZ, b.maxZ]]) if (Math.abs(v) > 1e-6) out = Math.min(out, ((v > 0 ? hi : lo) - p) / v);
      reach = Math.min(dist + 1.2, Math.max(dist, out)) + 0.3;
    }
    // Listed things on the way that have no triangles of their own to look for
    const met: [number, Breakable][] = [];
    for (const b of this.list) {
      if (b.broken || (b.mesh && b.index === undefined)) continue;
      const h = rayBox(o, d, { minX: b.at.x - b.size.x / 2, maxX: b.at.x + b.size.x / 2, minY: b.at.y - b.size.y / 2, maxY: b.at.y + b.size.y / 2, minZ: b.at.z - b.size.z / 2, maxZ: b.at.z + b.size.z / 2 }, reach); if (h) met.push([h.dist, b]);
    }
    met.sort((a, b) => a[0] - b[0]);
    let from = 0.45, last: Touch | null = null;
    for (let i = 0; i < 6; i++) {
      const t = this.surface.cast(o, d, from, reach), first = met[0]; if (first && (!t || first[0] < t.dist)) { met.shift(); const n = { x: -d.x, y: -d.y, z: -d.z }; this.strike(first[1], at(first[0]), n, d, by); if (first[1].kind === 'screen' || first[1].kind === 'wood') return at(first[0]); continue; }
      if (!t) break;
      last = t; const b = this.owner.get(t.mesh);
      if (b) { this.strike(b, t.point, t.normal, d, by, t); if (b.kind === 'pane' || b.kind === 'bottle' || b.kind === 'pot') { from = t.dist + 0.03; last = null; continue; } return t.point; }
      if (!wall) return at(dist); // Somebody stands in front of whatever this is
      if (this.clear(t)) { this.pane(t, d, by); from = t.dist + 0.03; last = null; continue; }
      break;
    }
    if (last && wall) { this.land(last, d, by, wall.box); return last.point; }
    if (!wall) return at(dist);
    if (this.holes.some((q) => this.pierces(q, o, d, reach))) return at(dist + 30); // Out through a broken window
    // Nothing is drawn here: a light barrier, or the air over the edge of a roof. A flash, and no lasting mark.
    const p = at(dist), n = wall.normal; this.fx.glint(p, n, by.tint, 0.3);
    if (wall.box.kind === 'glass') { this.fx.ripple(p, n, by.tint); if (!by.quiet) this.sound.impact('field', p); }
    else if (this.list.length === 0 || dist < 40) this.fx.sparks(p, n, 'metal', by.quiet ? 2 : 4, by.tint);
    return p;
  }

  private pierces(q: Pane, o: P3, d: P3, reach: number): boolean {
    const f = d.x * q.n.x + d.y * q.n.y + d.z * q.n.z; if (Math.abs(f) < 1e-4) return false;
    const t = V.set(q.corner.x - o.x, q.corner.y - o.y, q.corner.z - o.z).dot(q.n) / f; if (t < 0 || t > reach) return false;
    V.set(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t).sub(q.corner); const x = V.dot(q.across), y = V.dot(q.up); return x > 0 && x < q.w && y > 0 && y < q.h;
  }

  /** Glass one can see through, in a mesh of its own material. */
  private clear(t: Touch) { return t.surf < 0 && t.mat instanceof THREE.MeshStandardMaterial && t.mat.transparent; }

  private skin(t: Touch): Skin {
    const m = this.map.mats, { mat } = t, foot = this.map.footstep;
    if (t.surf >= 0) return skinOfSurf(t.surf);
    if (this.rooms.has(mat)) return mat === m.shops ? 'metal' : mat === m.facades[1] || mat === m.facades[2] ? 'metal' : 'stone';
    if (mat === m.concrete) return 'stone'; if (mat === m.rubber) return 'rubber'; if (mat === m.darkGlass) return 'glass'; if (mat === m.paint) return 'paint';
    if (mat === m.sheet || mat === m.metal || mat === m.gun || mat === m.chrome) return 'metal';
    if (mat === m.matte) return t.normal.y > 0.8 && foot === 'metal' ? 'floor' : foot === 'wet' ? 'stone' : 'wood';
    if (mat === screenMaterial()) return 'screen'; if (mat instanceof THREE.MeshBasicMaterial) return 'lamp';
    if (mat.customProgramCacheKey?.() === 'wet') return 'wet';
    if (foot === 'snow') return t.normal.y > 0.3 ? (iceEdge(t.point.x, t.point.z) < 1 ? 'ice' : 'snow') : 'snow';
    if (foot === 'moss') return t.normal.y > 0.3 ? 'cloth' : 'stone'; // Moss and earth take a shot like a cushion
    return foot === 'metal' && t.normal.y > 0.8 ? 'floor' : 'stone';
  }

  /** A mark that stays with the thing it is on, should that thing move. */
  private mark(t: Touch, kind: number, size: number, tint: string, o: { up?: THREE.Vector3; clip?: [number, number, number, number]; h?: number } = {}): number {
    if (kind === MARK.glass || kind === MARK.ice || kind === MARK.tempered || kind === MARK.screen) this.light(T.copy(t.point).addScaledVector(t.normal, 0.3), INK).addScalar(0.10); // Cracks show the light they stand in
    else { INK.copy(t.color).multiplyScalar(t.surf < 0 ? 0.72 : 1); const k = Math.max(INK.r, INK.g, INK.b); if (k > 0.9) INK.multiplyScalar(0.9 / k); }
    const id = this.fx.mark({ kind, at: t.point, n: t.normal, w: size, base: INK, tint: TINT.set(tint), ...o });
    let side: THREE.Object3D = t.mesh; while (side.parent && side.parent !== this.map.scene) side = side.parent;
    const e = t.mesh.matrixWorld.elements; for (const s of this.sides.values()) s.marks.delete(id);
    let s = this.sides.get(t.mesh); if (!s) this.sides.set(t.mesh, (s = { x: e[12], y: e[13], z: e[14], marks: new Set() })); s.marks.add(id);
    return id;
  }

  /** Lets marks travel with a door or a roof that slides away. */
  private follow() {
    for (const [mesh, s] of this.sides) {
      const e = mesh.matrixWorld.elements, x = e[12] - s.x, y = e[13] - s.y, z = e[14] - s.z; if (!x && !y && !z) continue;
      for (const id of s.marks) this.fx.shift(id, x, y, z); s.x = e[12]; s.y = e[13]; s.z = e[14];
    }
  }

  /** How far a flat mark may reach before it would stick out into the air. */
  private room(t: Touch, size: number): number {
    const side = V.set(0, 1, 0); if (Math.abs(t.normal.y) > 0.9) side.set(1, 0, 0); side.cross(t.normal).normalize(); const up = new THREE.Vector3().crossVectors(t.normal, side), back = t.normal.clone().negate();
    let ok = 1; for (let i = 0; i < 4; i++) { const s = i < 2 ? side : up, k = i % 2 ? -1 : 1; if (!this.surface.cast({ x: t.point.x + s.x * k * size + t.normal.x * 0.03, y: t.point.y + s.y * k * size + t.normal.y * 0.03, z: t.point.z + s.z * k * size + t.normal.z * 0.03 }, back, 0, 0.055)) ok = 0.55; }
    return size * ok;
  }

  /** A bullet arriving on something that does not let it through. */
  private land(t: Touch, d: P3, by: Shot, box: Box) {
    const { fx } = this, p = t.point, n = t.normal, skin = this.skin(t), full = !by.quiet, few = full ? 1 : 0.4, k = 0.75 + 0.35 * Math.min(1.4, by.power);
    if (this.rooms.has(t.mat)) { const q = this.windowAt(t); if (q) { this.crack(q, t, d, by); return; } }
    if (skin === 'glass') { this.pane(t, d, by); this.hurt(t, box, by); return; }
    if (skin === 'lamp' || skin === 'screen') { this.lampHit(t, by); this.hurt(t, box, by); return; }
    const lit = this.light(T.copy(p).addScaledVector(n, 0.4), new THREE.Color()), g = this.ground(p.x + n.x * 0.35, p.y + 0.05, p.z + n.z * 0.35), base = t.color;
    // Everything flies off along the wall's own slope, a little towards where a mirror would send the shot
    const dn = d.x * n.x + d.y * n.y + d.z * n.z, rx = n.x * 0.75 + (d.x - 2 * dn * n.x) * 0.35, ry = n.y * 0.75 + (d.y - 2 * dn * n.y) * 0.35, rz = n.z * 0.75 + (d.z - 2 * dn * n.z) * 0.35;
    const throwAt = (f: (x: number, y: number, z: number) => void, count: number, slow: number, fast: number, spread: number, lift = 0.15) => { for (let i = Math.ceil(count * few); i > 0; i--) { const s = some(slow, fast); f((rx + rnd(spread)) * s, (ry + rnd(spread) + lift) * s, (rz + rnd(spread)) * s); } };
    const sparks = (count: number, fast: number, life = 0.8) => { throwAt((x, y, z) => fx.streak(p, x, y, z, HOT, some(0.005, 0.010), some(0.25, life), g, true), count, 1.5, fast, 0.75, 0.25); };
    const own = (count: number) => { TINT.set(by.tint).multiplyScalar(3.4); throwAt((x, y, z) => fx.streak(p, x, y, z, TINT, some(0.004, 0.009), some(0.12, 0.3), g), count, 2, 7, 0.8); };
    const chips = (kind: number, c: THREE.Color, count: number, lo: number, hi: number, thick: number, long = 1, fast = 3.4) => throwAt((x, y, z) => { const a = some(lo, hi); INK.copy(c).multiplyScalar(some(0.7, 1.25)); fx.chip(kind, p, x, y, z, INK, a, a * some(0.5, 1) * thick, a * long * some(0.6, 1.2), some(5, 9), g, n); }, count, 0.7, fast, 0.7, 0.35);
    const dust = (c: THREE.Color, cover: number, s1: number, life: number, count = 2, fast = 0.9) => { INK.copy(c).multiply(lit); throwAt((x, y, z) => fx.puff(p, x, y, z, INK, cover * some(0.7, 1.1), 0.05, s1 * some(0.7, 1.2), life * some(0.7, 1.2), 0.10, n), count, 0.3, fast, 0.35); };
    const flat = Math.abs(n.y) < 0.99 ? undefined : new THREE.Vector3(1, 0, 0);
    if (full || Math.random() < 0.5) fx.glint(p, n, by.tint, 0.2 + 0.14 * k); if (full && by.mine) fx.flash({ x: p.x + n.x * 0.35, y: p.y + n.y * 0.35, z: p.z + n.z * 0.35 }, by.tint, 3.2);
    switch (skin) {
      case 'stone': PALE.copy(base).multiplyScalar(1.1).addScalar(0.12); this.mark(t, MARK.stone, this.room(t, some(0.055, 0.085) * k), by.tint); chips(SHARD.grit, PALE, 7, 0.005, 0.020, 1.3); dust(PALE.addScalar(0.18), 0.55, 0.75, 1.5, 3); own(4); break;
      case 'metal': case 'paint': this.mark(t, MARK.metal, this.room(t, some(0.040, 0.058) * k), by.tint); sparks(skin === 'metal' ? 13 : 10, 8); chips(SHARD.metal, base, 2, 0.004, 0.010, 0.4); dust(PALE.setRGB(0.5, 0.5, 0.52), 0.20, 0.4, 0.7, 1); own(3); break;
      case 'wood': this.mark(t, MARK.wood, this.room(t, some(0.05, 0.07) * k), by.tint, { up: this.grain(t), h: some(0.08, 0.13) * k }); PALE.setRGB(0.62, 0.45, 0.27); chips(SHARD.wood, PALE, 9, 0.003, 0.008, 0.8, 7, 3.6); dust(PALE.setRGB(0.52, 0.38, 0.25), 0.45, 0.6, 1.2, 2); sparks(2, 4); own(3); break;
      case 'cloth': this.mark(t, MARK.cloth, this.room(t, some(0.038, 0.055) * k), by.tint); PALE.setRGB(0.75, 0.72, 0.65); chips(SHARD.snow, PALE, 5, 0.004, 0.012, 1.2, 1.6, 1.5); dust(PALE, 0.42, 0.45, 1.9, 2, 0.5); own(3); break;
      case 'rubber': this.mark(t, MARK.rubber, this.room(t, some(0.03, 0.04) * k), by.tint); chips(SHARD.plastic, PALE.setRGB(0.03, 0.03, 0.032), 4, 0.004, 0.010, 1); PALE.setRGB(0.6, 0.6, 0.62); INK.copy(PALE).multiply(lit); for (let i = 0; i < 5; i++) fx.puff(p, n.x * (1.2 + i * 0.7) + rnd(0.15), n.y * (1 + i * 0.5) + rnd(0.15), n.z * (1.2 + i * 0.7) + rnd(0.15), INK, 0.28, 0.02, 0.22 + i * 0.07, 0.5 + i * 0.12, 0.05, n); own(2); break;
      case 'plastic': this.mark(t, MARK.plastic, this.room(t, some(0.032, 0.046) * k), by.tint); chips(SHARD.plastic, base, 6, 0.004, 0.014, 0.5); dust(PALE.setRGB(0.25, 0.25, 0.28), 0.4, 0.4, 1.0, 2); own(4); break;
      case 'snow': PALE.setRGB(0.85, 0.92, 1.0); this.mark(t, MARK.snow, some(0.11, 0.16) * k, by.tint); chips(SHARD.snow, PALE, 10, 0.006, 0.026, 1.2, 1, 3.4); dust(PALE, 0.65, 1.0, 1.3, 4, 1.7); own(3); break;
      case 'ice': PALE.setRGB(0.75, 0.88, 1.0); this.mark(t, MARK.ice, some(0.24, 0.38) * k, by.tint, { up: flat }); chips(SHARD.glass, PALE, 9, 0.008, 0.028, 0.9); dust(PALE, 0.4, 0.55, 0.9, 2, 1.2); own(4); break;
      case 'wet': this.mark(t, MARK.stone, some(0.04, 0.055) * k, by.tint); fx.splash(p, INK.copy(lit).multiplyScalar(1.3).addScalar(0.12), full ? 1 : 0.4, g); chips(SHARD.grit, PALE.setRGB(0.16, 0.17, 0.19), 3, 0.004, 0.012, 1.2); dust(PALE.setRGB(0.6, 0.66, 0.75), 0.30, 0.6, 0.7, 1); own(4); break;
      case 'floor': this.mark(t, MARK.scorch, this.room(t, some(0.05, 0.075) * k), by.tint); chips(SHARD.plastic, base, 3, 0.004, 0.010, 0.7); dust(PALE.setRGB(0.32, 0.30, 0.30), 0.42, 0.5, 1.4, 2, 0.6); sparks(4, 4); own(3); break;
    }
    if (full) this.sound.impact(skin, p);
    this.hurt(t, box, by);
  }

  /** Which way the boards run: along the longer straight edge of the triangle. */
  private grain(t: Touch): THREE.Vector3 {
    const [a, b, c] = this.surface.triangle(t.mesh, t.tri), e = [b.clone().sub(a), c.clone().sub(b), a.sub(c)].sort((p, q) => q.lengthSq() - p.lengthSq()); // The longest is the diagonal
    return e[1].addScaledVector(t.normal, -e[1].dot(t.normal)).normalize();
  }

  // ---- Windows -----------------------------------------------------------------
  /** Which pixels of a wall are glass, read once from the texture that the wall is drawn with. */
  private mask(mat: THREE.Material): Mask | null {
    let m = this.masks.get(mat); if (m !== undefined) return m;
    m = null; const img = (Openings.rooms(mat).uniforms.uDetail?.value as THREE.Texture | undefined)?.image as HTMLCanvasElement | undefined, g = img?.getContext?.('2d');
    if (img && g) { const { width: w, height: h } = img, px = g.getImageData(0, 0, w, h).data, bits = new Uint8Array(w * h); for (let i = 0; i < bits.length; i++) bits[i] = px[i * 4] > 127 ? 1 : 0; m = { w, h, bits }; }
    this.masks.set(mat, m); return m;
  }

  private windowAt(t: Touch): Pane | null {
    if (Math.abs(t.normal.y) > 0.5) return null;
    const m = this.mask(t.mat), f = m && this.surface.onTexture(t); if (!m || !f) return null;
    const q = paneIn(m, f.u * m.w, (1 - f.v) * m.h); if (!q) return null;
    const u0 = Math.max(f.lo[0], q[0] / m.w), u1 = Math.min(f.hi[0], q[2] / m.w), v0 = Math.max(f.lo[1], 1 - q[3] / m.h), v1 = Math.min(f.hi[1], 1 - q[1] / m.h), lu = f.du.length(), lv = f.dv.length(), w = (u1 - u0) * lu, h = (v1 - v0) * lv; if (w < 0.08 || h < 0.08) return null;
    const corner = t.point.clone().addScaledVector(f.du, u0 - f.u).addScaledVector(f.dv, v0 - f.v), id = this.book.key('w', corner.x, corner.y, corner.z);
    let p = this.panes.get(id); if (!p) this.panes.set(id, (p = { id, corner, across: f.du.divideScalar(lu), up: f.dv.divideScalar(lv), w, h, n: t.normal.clone(), wall: t.mat, uv: [u0, v0, u1, v1], marks: [] }));
    return p;
  }

  /** One more star on a pane, or the end of it. */
  private crack(q: Pane, t: Touch, d: P3, by: Shot, over?: () => void, kind: number = MARK.glass, both = 0): boolean {
    const p = t.point, r = this.book.hit(q.id, by.power, q.w * q.h); if (r === 'open') { if (!by.quiet) this.sound.impact('cloth', p); return false; }
    const at = V.copy(p).sub(q.corner), x = at.dot(q.across), y = at.dot(q.up), size = some(0.30, 0.46) * (0.75 + 0.3 * by.power) * (kind === MARK.tempered ? 0.7 : 1);
    if (r === 'burst') { for (const id of q.marks) this.fx.unmark(id); q.marks.length = 0; over?.(); if (q.wall && q.uv) this.rooms.get(q.wall)!.add(q, this.light(p, LIT).multiplyScalar(0.8).addScalar(0.08), this.clock.value); this.burst(q, p, d, by, both); return true; }
    q.marks.push(this.mark(t, kind, size, by.tint, { up: q.up, clip: [-x, -y, q.w - x, q.h - y] }));
    this.chink(p, q.n, by); return false;
  }

  /** Splinters and glass dust from a hole that does not break the pane. */
  private chink(p: THREE.Vector3, n: THREE.Vector3, by: Shot) {
    const { fx } = this, lit = this.light(p, new THREE.Color()), g = this.ground(p.x + n.x * 0.35, p.y, p.z + n.z * 0.35), few = by.quiet ? 0.4 : 1; fx.glint(p, n, by.tint, 0.3);
    PALE.setRGB(0.5, 0.62, 0.66); for (let i = 0; i < 8 * few; i++) fx.chip(SHARD.glass, p, n.x * some(0.5, 3) + rnd(0.8), some(-0.3, 1.6), n.z * some(0.5, 3) + rnd(0.8), PALE, some(0.004, 0.014), 0.003, some(0.004, 0.018), some(4, 8), g, n);
    INK.copy(lit).multiplyScalar(0.95); fx.puff(p, n.x * 0.7, n.y * 0.7, n.z * 0.7, INK, 0.38, 0.03, 0.42, 0.75, 0.04, n);
    PALE.copy(lit).multiplyScalar(2.2).addScalar(0.25); for (let i = 0; i < 9 * few; i++) fx.streak(p, n.x * some(0.6, 4) + rnd(1.3), some(-0.6, 2), n.z * some(0.6, 4) + rnd(1.3), PALE, 0.004, some(0.25, 0.7), g);
    if (!by.quiet) this.sound.crack(p);
  }

  /** The whole pane comes down. `both` lets splinters fall on both sides. */
  private burst(q: Pane, p: THREE.Vector3, d: P3, by: Shot, both = 0, color: THREE.ColorRepresentation = 0x84a0a8) {
    if (!q.uv) this.holes.push(q);
    const { fx } = this, area = q.w * q.h, count = Math.round(Math.min(84, Math.max(18, 30 + area * 24) * Math.min(1, 0.35 + area * 2))), mid = q.corner.clone().addScaledVector(q.across, q.w / 2).addScaledVector(q.up, q.h / 2), lit = this.light(T.copy(mid).addScaledVector(q.n, 0.5), new THREE.Color());
    const front = this.ground(mid.x + q.n.x * 0.7, mid.y, mid.z + q.n.z * 0.7), behind = both ? this.ground(mid.x - q.n.x * 0.7, mid.y, mid.z - q.n.z * 0.7) : front, big = Math.min(0.17, 0.03 + Math.sqrt(area / count) * 0.75), tone = new THREE.Color(color).multiply(PALE.copy(lit).multiplyScalar(0.8).addScalar(0.35)), at = new THREE.Vector3(), out = d.x * q.n.x + d.y * q.n.y + d.z * q.n.z;
    for (let i = 0; i < count; i++) {
      at.copy(q.corner).addScaledVector(q.across, Math.random() * q.w).addScaledVector(q.up, Math.random() * q.h); const dx = at.x - p.x, dy = at.y - p.y, dz = at.z - p.z, r = Math.hypot(dx, dy, dz) + 0.12, push = Math.min(3.2, 0.55 / r), s = Math.random() < both ? -1 : 1, along = s * some(0.35, 2.3) + (both ? out * -0.4 : 0), a = big * (i % 3 ? some(0.12, 0.45) : some(0.55, 1)) * (r < 0.3 ? 0.5 : 1);
      INK.copy(tone).multiplyScalar(some(0.7, 1.3)); fx.chip(SHARD.glass, at, q.n.x * along + dx * push * 1.6 + rnd(0.35), dy * push * 1.2 + rnd(0.4) + 0.25, q.n.z * along + dz * push * 1.6 + rnd(0.35), INK, a, some(0.003, 0.006), a * some(0.5, 1.5), some(9, 17), s < 0 ? behind : front, q.n);
    }
    // Crumbs that end up on the ground below and keep glinting
    for (let i = 0, k = Math.min(26, count * 0.4); i < k; i++) { at.copy(q.corner).addScaledVector(q.across, Math.random() * q.w).addScaledVector(q.up, Math.random() * q.h * 0.7); INK.copy(tone).multiplyScalar(some(0.8, 1.6)); fx.chip(SHARD.glass, at, q.n.x * some(0.2, 2.6) + rnd(0.8), some(-0.6, 0.8), q.n.z * some(0.2, 2.6) + rnd(0.8), INK, some(0.006, 0.02), 0.005, some(0.006, 0.02), some(12, 20), front, q.n); }
    for (let i = 0; i < 7; i++) { at.copy(q.corner).addScaledVector(q.across, Math.random() * q.w).addScaledVector(q.up, Math.random() * q.h); INK.copy(lit).multiplyScalar(0.95).addScalar(0.10); fx.puff(at, q.n.x * some(0.4, 1.6), some(-0.5, 0.2), q.n.z * some(0.4, 1.6), INK, 0.34, 0.15, some(0.7, 1.3), some(0.6, 1.3), -0.12, q.n); }
    PALE.copy(lit).multiplyScalar(2.6).addScalar(0.3); for (let i = 0; i < 26; i++) { at.copy(q.corner).addScaledVector(q.across, Math.random() * q.w).addScaledVector(q.up, Math.random() * q.h); fx.streak(at, q.n.x * some(0.4, 3.4) + rnd(0.9), some(-0.5, 1.6), q.n.z * some(0.4, 3.4) + rnd(0.9), PALE, some(0.003, 0.006), some(0.5, 1.3), front); }
    fx.glint(p, q.n, by.tint, 0.55); this.sound.shatter(mid, Math.min(1.25, 0.6 + area * 0.3), mid.y - front);
  }

  /** Glass made of triangles: car windows, shop fittings, and any see-through sheet on a map. */
  private pane(t: Touch, d: P3, by: Shot) {
    const open = this.clear(t), part = this.surface.together(t, 2.6, 0.72), n = t.normal, up = Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); up.addScaledVector(n, -up.dot(n)).normalize();
    const across = new THREE.Vector3().crossVectors(up, n); let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
    for (const i of part) for (const c of this.surface.triangle(t.mesh, i)) { c.sub(t.point); const x = c.dot(across), y = c.dot(up); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const w = x1 - x0, h = y1 - y0, corner = t.point.clone().addScaledVector(across, x0).addScaledVector(up, y0), mid = corner.clone().addScaledVector(across, w / 2).addScaledVector(up, h / 2), id = this.book.key(t.mesh.uuid, mid.x, mid.y, mid.z);
    let q = this.panes.get(id); if (!q) this.panes.set(id, (q = { id, corner, across, up, w, h, n: n.clone(), wall: null, uv: null, marks: [] }));
    const car = !open && t.surf >= 0 && w * h > 0.12;
    // Small bits of glass, such as a dial, only crack. A windscreen is glued: it goes white and stays in.
    if (w * h < 0.015 || (car && w > 1 && Math.abs(n.y) > 0.5)) { this.mark(t, car ? MARK.tempered : MARK.glass, some(0.16, 0.3) * (0.8 + 0.3 * by.power), by.tint, { up, clip: [x0, y0, x1, y1] }); this.chink(t.point, n, by); return; }
    this.crack(q, t, d, by, () => { if (open) { this.surface.repaint(t.mesh, part, { gone: true }); this.rim(q, t); if (this.map.footstep === 'metal') this.leak(mid, { x: -Math.sign(mid.x), y: 0, z: 0 }, w, h); } else this.surface.repaint(t.mesh, part.filter(() => Math.random() < 0.94), { surf: [0.93, 0, 0, 0], color: BLACK }); }, car ? MARK.tempered : MARK.glass, open ? 0.5 : 0);
  }

  /** Glass that stays in the frame. */
  private rim(q: Pane, t?: Touch) { const at = q.corner.clone().addScaledVector(q.across, q.w / 2).addScaledVector(q.up, q.h / 2); if (t) at.addScaledVector(q.n, 0); this.fx.mark({ kind: MARK.rim, at, n: q.n, up: q.up, w: q.w / 2, h: q.h / 2, base: WHITE, tint: BLACK }); }

  /** Snow and wind find the hole. */
  private leak(at: THREE.Vector3, to: P3, w: number, h: number) { this.draughts.push({ at, to, w, h, owed: 0 }); }

  // ---- Listed things --------------------------------------------------------------
  private strike(b: Breakable, p: THREE.Vector3, n: P3, d: P3, by: Shot, t?: Touch) {
    const r = strike(b, b.kind === 'bottle' || b.kind === 'pot' ? Math.max(by.power, 1) : by.power, this.map.nav); if (r === 'none') return;
    const { fx } = this, flat = b.size.x < b.size.z, normal = new THREE.Vector3(n.x, n.y, n.z), glassy = b.kind === 'pane' || b.kind === 'ice';
    if (glassy || b.kind === 'screen') { // Flat things: work in the plane of the pane, on the side that was shot
      const face = new THREE.Vector3(flat ? 1 : 0, 0, flat ? 0 : 1); if (b.size.y < Math.min(b.size.x, b.size.z)) face.set(0, 1, 0); if (t) face.copy(t.normal); else if (face.x * d.x + face.y * d.y + face.z * d.z > 0) face.negate();
      const up = Math.abs(face.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), across = new THREE.Vector3().crossVectors(up, face).normalize(), w = Math.abs(across.x) * b.size.x + Math.abs(across.z) * b.size.z, h = Math.abs(up.y) * b.size.y + Math.abs(up.x) * b.size.x, mid = new THREE.Vector3(b.at.x, b.at.y, b.at.z), id = 'b' + this.list.indexOf(b);
      let q = this.panes.get(id); if (!q) this.panes.set(id, (q = { id, corner: mid.clone().addScaledVector(across, -w / 2).addScaledVector(up, -h / 2), across, up, w, h, n: face, wall: null, uv: null, marks: [] })); q.n.copy(face);
      const at = p.clone().sub(q.corner), x = at.dot(q.across), y = at.dot(q.up);
      if (r === 'crack') { if (t) q.marks.push(this.mark(t, b.kind === 'ice' ? MARK.ice : b.kind === 'screen' ? MARK.screen : MARK.glass, some(0.24, 0.36) * (0.8 + 0.3 * by.power), by.tint, { up: q.up, clip: [-x, -y, w - x, h - y] })); this.chink(p, face, by); if (b.kind === 'screen') this.short(p, face, 3); return; }
      for (const id2 of q.marks) fx.unmark(id2); q.marks.length = 0;
      this.burst(q, p, d, by, b.kind === 'screen' ? 0 : 0.5, b.kind === 'ice' ? 0xbfe0ff : b.color ?? 0x84a0a8); if (b.kind === 'pane') this.rim(q); if (b.kind === 'screen') this.short(p, face, 9);
      if (b.kind === 'pane' && (b.draught || (this.map.footstep === 'metal' && Math.abs(b.at.x) > 1.9))) this.leak(mid, b.draught ?? { x: -Math.sign(b.at.x), y: 0, z: 0 }, w, h);
      if (b.lamp) this.kill(b.lamp); return;
    }
    if (r === 'crack') { fx.sparks(p, n, 'metal', 5, by.tint); this.sound.impact(b.kind === 'wood' ? 'wood' : b.kind === 'plastic' ? 'plastic' : 'metal', p); return; }
    const lit = this.light(b.at, new THREE.Color()), g = this.ground(b.at.x, b.at.y - b.size.y * 0.3, b.at.z), size = Math.max(b.size.x, b.size.y, b.size.z), tone = new THREE.Color(b.color ?? { bottle: 0x2f6b45, lamp: 0xd8e0e6, sign: 0xc8d4dc, plastic: 0x3a3f48, wood: 0x9a7145, pot: 0x8a4a30 }[b.kind as 'bottle']);
    const kind = b.kind === 'wood' ? SHARD.wood : b.kind === 'pot' ? SHARD.grit : b.kind === 'plastic' ? SHARD.plastic : SHARD.glass, count = Math.round(Math.min(46, 12 + size * 26)), at = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      at.set(b.at.x + rnd(b.size.x * 0.45), b.at.y + rnd(b.size.y * 0.45), b.at.z + rnd(b.size.z * 0.45)); const a = Math.min(0.16, size * 0.16) * (0.15 + 0.85 * Math.random() ** 1.6); INK.copy(tone).multiplyScalar(some(0.7, 1.3));
      fx.chip(kind, at, d.x * some(0.2, 2.2) + rnd(1.2), some(0, 2.4), d.z * some(0.2, 2.2) + rnd(1.2), INK, kind === SHARD.wood ? a * 0.4 : a, kind === SHARD.grit ? a * 0.6 : kind === SHARD.wood ? a * 0.35 : some(0.003, 0.008), kind === SHARD.wood ? a * 2.2 : a * some(0.6, 1.3), some(8, 15), g, normal);
    }
    INK.copy(b.kind === 'pot' ? PALE.setRGB(0.4, 0.3, 0.22) : b.kind === 'wood' ? PALE.setRGB(0.5, 0.38, 0.25) : PALE.setRGB(0.8, 0.85, 0.9)).multiply(lit); for (let i = 0; i < 3; i++) fx.puff(b.at, rnd(0.6), some(0, 0.5), rnd(0.6), INK, 0.4, size * 0.3, size * 1.4 + 0.3, some(0.8, 1.5));
    fx.glint(p, n, by.tint, 0.4);
    if (b.kind === 'lamp' || b.kind === 'sign') { this.short(p, n, 10); this.sound.pop(p); if (b.lamp) this.kill(b.lamp); } else if (b.kind === 'bottle') { this.sound.shatter(p, 0.45, p.y - g); PALE.set(tone).multiply(lit).addScalar(0.1); for (let i = 0; i < 10; i++) fx.streak(b.at, rnd(1.6), some(0.3, 2.4), rnd(1.6), PALE, 0.007, some(0.4, 0.8), g); } else this.sound.impact(b.kind === 'wood' ? 'wood' : b.kind === 'pot' ? 'stone' : 'plastic', p);
  }

  // ---- Lamps, signs and screens ------------------------------------------------------
  /** A short circuit: arcs, a rain of sparks, a wisp of smoke. */
  private short(p: P3, n: P3, count: number) {
    const { fx } = this, g = this.ground(p.x + n.x * 0.3, p.y, p.z + n.z * 0.3); for (let i = 0; i < count * 2; i++) fx.streak(p, n.x * some(0.3, 2.6) + rnd(1.4), some(-0.5, 2.2), n.z * some(0.3, 2.6) + rnd(1.4), HOT, some(0.005, 0.010), some(0.5, 1.4), g, true);
    TINT.set('#8fd8ff'); for (let i = 0; i < 2; i++) fx.arc(p, { x: p.x + n.x * 0.15 + rnd(0.25), y: p.y + rnd(0.25), z: p.z + n.z * 0.15 + rnd(0.25) }, TINT, some(0.08, 0.2), 0.05); INK.setRGB(0.25, 0.26, 0.28).multiply(this.light(p, LIT)); fx.puff(p, n.x * 0.3, 0.3, n.z * 0.3, INK, 0.45, 0.05, 0.5, 1.5, 0.35);
  }

  private lampHit(t: Touch, by: Shot) {
    const p = t.point, n = t.normal, screen = t.mat === screenMaterial(), part = screen ? [] : this.surface.together(t, 3.4, -1); let x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9, z0 = 9e9, z1 = -9e9;
    for (const i of part) for (const c of this.surface.triangle(t.mesh, i)) { x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); y0 = Math.min(y0, c.y); y1 = Math.max(y1, c.y); z0 = Math.min(z0, c.z); z1 = Math.max(z1, c.z); }
    const long = Math.max(x1 - x0, y1 - y0, z1 - z0), key = this.book.key(t.mesh.uuid, x0 + x1, y0 + y1, z0 + z1), sign = t.mat instanceof THREE.MeshBasicMaterial && !!t.mat.map;
    this.chink(p, n, { ...by, quiet: true });
    if (screen || long > 3.3) { this.mark(t, screen ? MARK.screen : MARK.glass, some(0.2, 0.3), by.tint, { up: Math.abs(n.y) > 0.9 ? undefined : new THREE.Vector3(0, 1, 0), clip: [-1, -1, 1, 1] }); this.short(p, n, screen ? 4 : 2); if (!by.quiet) this.sound.crack(p); return; }
    // A sign is many tubes: it takes a few shots before all of it is dead
    const had = (this.signs.get(key) ?? 0) + by.power; this.signs.set(key, had); this.short(p, n, by.quiet ? 2 : 6);
    if (sign && had < 2.6) { this.mark(t, MARK.screen, some(0.10, 0.16), by.tint, { up: Math.abs(n.y) > 0.9 ? undefined : new THREE.Vector3(0, 1, 0), clip: [-1, -1, 1, 1] }); if (!by.quiet) this.sound.crack(p); return; }
    this.surface.repaint(t.mesh, part, t.surf >= 0 ? { surf: SURF.glass, color: PALE.setRGB(0.02, 0.022, 0.026) } : { scale: sign ? 0.05 : 0.012 });
    if (!by.quiet || long > 0.2) this.sound.pop(p);
    const mid = V.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); let lamp: Lamp | null = null, near = 1.25; for (const l of this.map.lights.lamps) { const e = Math.hypot(l.x - mid.x, (l.y - mid.y) * 0.8, l.z - mid.z); if (e < near && !l.matters && l.on !== false) { near = e; lamp = l; } }
    if (lamp) this.kill(lamp);
  }

  /** A lamp stutters for half a second and is gone. */
  private kill(lamp: Lamp) { if (lamp.matters || this.dying.some((q) => q.lamp === lamp)) return; lamp.on = true; this.dying.push({ lamp, left: some(0.35, 0.7), flicker: lamp.flicker ?? 0 }); lamp.flicker = 1; }

  // ---- Cars, machines and crates ---------------------------------------------------------
  private stateOf(t: Touch, box: Box): State | null {
    const known = this.states.get(box); if (known) return known;
    let thing = this.things.find((q) => q.boxes.includes(box)) ?? null;
    if (!thing && box.kind === 'metal' && t.surf >= 0) {
      const w = box.maxX - box.minX, d = box.maxZ - box.minZ, h = box.maxY - box.minY, boxes = bodyOf(box, this.map.collision.boxes), long = Math.max(...boxes.map(wide)), skin = this.skin(t);
      if (boxes.length > 1 && boxes.length < 6 && long > 3.2 && long < 7 && skin !== 'wood' && skin !== 'snow') thing = { kind: 'car', boxes };
      else if (h > 1.7 && h < 2.4 && Math.max(w, d) < 1.5 && Math.min(w, d) > 0.5 && this.shines(box) > 60) thing = { kind: 'vending', boxes: [box] };
      else if (skin === 'wood') thing = { kind: 'crate', boxes: [box] };
    }
    if (!thing) return null;
    const s: State = { thing, taken: 0, smoke: 0, dead: false, alarm: 0, chirp: 0 }; for (const b of thing.boxes) this.states.set(b, s); return s;
  }
  private around(b: Box, e = 0.14) { return { minX: b.minX - e, maxX: b.maxX + e, minY: b.minY - e, maxY: b.maxY + e, minZ: b.minZ - e, maxZ: b.maxZ + e }; }
  private lit = (surf: number, mat: THREE.Material) => (surf >= 0 ? skinOfSurf(surf) === 'lamp' : mat === this.map.mats.glow);
  private shines(b: Box) { let n = 0; for (const l of this.surface.within(this.around(b), this.lit).values()) n += l.length; return n; }

  private hurt(t: Touch, box: Box, by: Shot) {
    const s = this.stateOf(t, box); if (!s) return;
    const was = s.taken; s.taken += by.power; const { fx } = this, p = t.point, n = t.normal, past = (k: number) => was < k && s.taken >= k;
    if (s.thing.kind === 'car') {
      if (!was) s.alarm = 1.9;
      if (past(9)) { const at = s.thing.mouth ?? bonnet(s.thing.boxes); this.short(at, UP3, 6); this.sound.impact('rubber', new THREE.Vector3(at.x, at.y, at.z)); }
      if (s.taken >= 9) s.smoke = Math.min(1, 0.35 + (s.taken - 9) / 14);
    } else if (s.thing.kind === 'vending') {
      if (s.dead) return;
      if (s.taken < 4.5) { if (was < 2 ? past(2) : Math.random() < 0.5) this.short(p, n, 5); return; }
      s.dead = true; this.short(p, n, 14); this.sound.pop(p); this.sound.cans(p);
      for (const [mesh, tris] of this.surface.within(this.around(box), this.lit)) this.surface.repaint(mesh, tris, mesh.material === this.map.mats.glow ? { scale: 0.012 } : { surf: SURF.glass, color: PALE.setRGB(0.02, 0.022, 0.026) });
      let lamp: Lamp | null = null, near = 2.2; for (const l of this.map.lights.lamps) { const e = Math.hypot(l.x - (box.minX + box.maxX) / 2, l.z - (box.minZ + box.maxZ) / 2); if (e < near && Math.abs(l.y - 1.4) < 1 && !l.matters) { near = e; lamp = l; } } if (lamp) this.kill(lamp);
      const front = lamp ? T.set(lamp.x - (box.minX + box.maxX) / 2, 0, lamp.z - (box.minZ + box.maxZ) / 2).normalize().clone() : new THREE.Vector3(n.x, 0, n.z), at = new THREE.Vector3((box.minX + box.maxX) / 2, box.minY + 0.5, (box.minZ + box.maxZ) / 2).addScaledVector(front, 0.48), g = this.ground(at.x + front.x * 0.3, at.y, at.z + front.z * 0.3);
      for (let i = 0; i < 7; i++) { INK.set([0xc8201f, 0x178a52, 0x1f4fc0, 0xe6a50f, 0xdadde2][i % 5]); fx.chip(SHARD.can, { x: at.x + rnd(0.2), y: at.y + rnd(0.06), z: at.z + rnd(0.2) }, front.x * some(0.5, 2) + rnd(0.7), some(0, 0.7), front.z * some(0.5, 2) + rnd(0.7), INK, 0.033, 0.12, 0.033, 40, g, UP3); }
    } else if (s.thing.kind === 'crate') {
      if (Math.floor(was / 3) === Math.floor(s.taken / 3)) return; // Every third hit a board gives way
      const g = this.ground(p.x + n.x * 0.35, p.y, p.z + n.z * 0.35); for (let i = 0; i < 9; i++) { INK.setRGB(0.55, 0.39, 0.23).multiplyScalar(some(0.6, 1.2)); fx.chip(SHARD.wood, p, n.x * some(0.8, 3) + rnd(1), some(0.4, 2.6), n.z * some(0.8, 3) + rnd(1), INK, some(0.008, 0.02), 0.006, some(0.06, 0.16), some(9, 15), g, n); }
    } else if (was === 0 || Math.random() < 0.5) { INK.setRGB(0.4, 0.38, 0.35).multiply(this.light(p, LIT)); for (let i = 0; i < 3; i++) fx.puff(p, n.x + rnd(0.5), 0.5, n.z + rnd(0.5), INK, 0.4, 0.1, 0.8, 1.4, 0.1); }
  }

  /** Something loose was in the way. The shot goes on; the thing flies, or bursts. */
  private thrown(h: NonNullable<ReturnType<NonNullable<GameMap['loose']>['shot']>>, d: P3, by: Shot) {
    const p = new THREE.Vector3(h.at.x, h.at.y, h.at.z), n = { x: -d.x, y: -d.y, z: -d.z };
    if (h.glass) { this.map.loose!.gone(h.body); this.strike({ kind: 'bottle', at: h.at, size: { x: 0.07, y: 0.24, z: 0.07 }, hits: 1, color: h.glass }, p, n, d, by); return; }
    this.fx.glint(p, n, by.tint, 0.22); if (h.knock === 'tin' || h.knock === 'steel') this.fx.sparks(p, n, 'metal', by.quiet ? 2 : 4, by.tint); if (!by.quiet) this.sound.impact(h.knock, p, 0.75);
  }

  /** An explosion: glass near it gives way, and what is loose flies. */
  blast(p: THREE.Vector3, r: number) {
    let left = 5; const by: Shot = { tint: '#ffb45a', power: 9, mine: false, quiet: true };
    for (const q of this.map.loose?.blast(p, r) ?? []) { const d = new THREE.Vector3(q.at.x - p.x, q.at.y - p.y, q.at.z - p.z).normalize(); this.map.loose!.gone(q.body); this.strike({ kind: 'bottle', at: q.at, size: { x: 0.07, y: 0.24, z: 0.07 }, hits: 1, color: q.glass }, new THREE.Vector3(q.at.x, q.at.y, q.at.z), d.clone().negate(), d, by); }
    for (const b of this.list) if (!b.broken && b.kind !== 'wood' && Math.hypot(b.at.x - p.x, b.at.y - p.y, b.at.z - p.z) < r) { const d = V.set(b.at.x - p.x, b.at.y - p.y, b.at.z - p.z).normalize().clone(); this.strike(b, new THREE.Vector3(b.at.x, b.at.y, b.at.z), d.clone().negate(), d, by); if (--left < 0) return; }
    for (let i = 0; i < 16 && left > 0; i++) { const a = i * 2.4, y = 1 - (i + 0.5) / 8, k = Math.sqrt(1 - y * y), d = { x: Math.cos(a) * k, y, z: Math.sin(a) * k }, t = this.surface.cast(p, d, 0, r); if (!t || !this.rooms.has(t.mat)) continue; const q = this.windowAt(t); if (q) { this.crack(q, t, d, by); left--; } }
  }

  // ---- Every frame -----------------------------------------------------------------------
  update(dt: number, eye: P3) {
    this.clock.value += dt; const { fx } = this; for (const o of this.openings) o.mesh.visible = o.busy || this.clock.value < 0.2; // Drawn once at the start, so the first window does not stutter
    this.surface.warm(eye);
    this.follow();
    for (let i = this.dying.length - 1; i >= 0; i--) { const q = this.dying[i]; if ((q.left -= dt) <= 0) { q.lamp.on = false; q.lamp.flicker = q.flicker; this.dying.splice(i, 1); } }
    for (const s of new Set(this.states.values())) {
      if (s.alarm > 0) { // Four blinks at the corners and a chirp
        const b = s.thing.boxes.reduce((a, c) => (wide(c) > wide(a) ? c : a)), was = Math.floor(s.alarm / 0.45); s.alarm -= dt; if (Math.floor(s.alarm / 0.45) !== was && s.alarm > 0) { for (const x of [b.minX, b.maxX]) for (const z of [b.minZ, b.maxZ]) fx.blink({ x, y: b.minY + 0.62, z }, '#ffa02e'); this.sound.chirp({ x: b.minX, z: b.minZ }); }
      }
      if (s.smoke > 0 && Math.random() < dt * (5 + 9 * s.smoke)) { const at = s.thing.mouth ?? bonnet(s.thing.boxes); if (Math.hypot(at.x - eye.x, at.z - eye.z) > 45) continue; const dark = 0.35 - 0.24 * s.smoke; INK.setRGB(dark, dark, dark * 1.05).multiply(this.light({ x: at.x, y: at.y + 0.6, z: at.z }, LIT)).addScalar(0.006); fx.puff({ x: at.x + rnd(0.35), y: at.y + 0.02, z: at.z + rnd(0.35) }, rnd(0.2), some(0.2, 0.6), rnd(0.2), INK, 0.4 + 0.25 * s.smoke, 0.15, 0.9 + s.smoke * 0.7, some(2, 3.2), 0.55 + 0.3 * s.smoke); if (Math.random() < 0.10 * s.smoke) this.short(at, UP3, 1); }
    }
    let wind = 0;
    for (const q of this.draughts) {
      const d = Math.hypot(q.at.x - eye.x, q.at.y - eye.y, q.at.z - eye.z); wind += 1 / (1 + d * d * 0.12); if (d > 16) continue;
      q.owed += dt * 55 * q.w * q.h; for (; q.owed > 1; q.owed--) { T.set(q.at.x, q.at.y + rnd(q.h * 0.42), q.at.z + rnd(q.w * 0.42)); fx.flake(T, q.to.x * some(1.2, 3.6), some(-0.5, 0.35), some(0.6, 3.2), this.light(T, LIT).multiplyScalar(0.8).addScalar(0.1)); }
      if (Math.random() < dt * 5) { INK.setRGB(0.8, 0.9, 1).multiply(this.light(q.at, LIT)); fx.puff({ x: q.at.x + q.to.x * 0.1, y: q.at.y + rnd(q.h * 0.3), z: q.at.z + rnd(q.w * 0.3) }, q.to.x * some(1.5, 3.5), rnd(0.3), some(0.5, 2), INK, 0.16, 0.15, 0.9, 1.1, -0.05); }
    }
    this.draught = Math.min(1, wind);
  }
}
const UP3 = new THREE.Vector3(0, 1, 0);
