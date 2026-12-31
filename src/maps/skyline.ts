import * as THREE from 'three';
import { Batcher } from '../world/Batcher';
import { Breakables } from '../world/breakables';
import { crane, dressFront, dressRoof, farTower, type Face, type Masts } from '../world/buildings';
import { CollisionWorld } from '../world/Collision';
import { HAZE_FLOOR } from '../world/facadeMaterial';
import { DETAIL } from '../world/detail';
import { FALL_DEPTH } from '../world/falling';
import { Flyers, ROOFTOPS, flyerModel } from '../world/flyers';
import { Foliage, breathe, foliageMaterial } from '../world/foliage';
import { LightPool } from '../world/LightPool';
import { LooseThings, type Put, type ThingName } from '../world/looseThings';
import { hdr, makeMaterials, neonEnvironment } from '../world/materials';
import { NavGrid } from '../world/Nav';
import type { PadField } from '../world/pads';
import { crate as crateShape, planter, shieldBarrier } from '../world/props';
import { pick, seeded, smooth } from '../world/random';
import { airVent, bales, blockPallet, fanBlades, panelStack, stairHouse, ventKind, waterTank, workLamp, workLampFaces } from '../world/roofProps';
import { SURF, Sculpt, bevelBox, grid, outward, place } from '../world/sculpt';
import { ScreenWall, screenMaterial } from '../world/screens';
import { Beacons, CAST, cables, drain, leaves, stain } from '../world/streetParts';
import { SignAtlas } from '../world/signs';
import { FLOOR, canvas, grit } from '../world/textures';
import { Weather } from '../world/Weather';
import { WetMirror, type GroundKind } from '../world/WetGround';
import { BargeSway, RIDE_LENGTH, RIDE_SECS, driftAt, rideAt } from './bargeRide';
import type { GameMap } from './GameMap';
import { CloudSea, HAZE, THIN, highSky } from './highSky';
import { Stage } from './stage';
import { BLOCKS, LIFT_PLATE, ROOF_HOUSE } from './skylineStarts';
import { WALNUT } from '../world/timber';

/** Seconds in the lift, and how far it climbs. */
export const LIFT_SECS = 35, CLIMB = 48;
const CLOUD = -22, WAY = 13, HALF = 11, BLOCK = 300, TRAIN_SPEED = 17, CAR = 23.6;

/** Where things are, along the way north (towards -z). Everything people stand on has its top at y 0. */
export const PLACE = {
  tower: [46, 4], cage: [4, -4], tanks: [-4, -44], billboard: [-57, -99], garden: [-112, -152], barge: [-165, -193], pad: [-206, -246], last: [-259, -309],
} as const;
export const TRAIN_Z = PLACE.last[1] - 17, TRAIN_TOP = -5.2;
if (-TRAIN_TOP >= FALL_DEPTH) throw new Error('The train must be above the depth that counts as a fall');

export interface SkylineMap extends GameMap {
  /** 0 to LIFT_SECS: the ride up. The city sinks; the lift stays where it is. */
  ride(t: number): void;
  /** 0 to RIDE_SECS: the flight of the barge. The city slides past. */
  fly(t: number): void;
  readonly climbed: number;
  readonly flight: number;
  readonly sway: BargeSway;
  /** How far the roofs have slid behind the barge since the last frame, for whoever is still standing on them. */
  readonly slip: THREE.Vector3;
  /** A flying car pulls up on one side (-1 or 1) at `z` and leaves again. */
  dropOff(side: number, z: number): void;
  /** Lights the pad that leads off the helipad. */
  openLast(): void;
  /** From now on you travel with the train. */
  board(): void;
}

export function buildSkyline(renderer: THREE.WebGLRenderer): SkylineMap {
  const r = seeded(1207), scene = new THREE.Scene(), fog = new THREE.FogExp2(HAZE, THIN);
  scene.fog = fog; scene.environment = neonEnvironment(renderer, 'city'); scene.environmentIntensity = 0.45;
  const mats = makeMaterials({ wet: 1, rim: 0x24406a }), world = new CollisionWorld(), lights = new LightPool(10), mirror = new WetMirror(0);
  world.floorY = -90; world.ground = [];
  const sky = highSky(), clouds = new CloudSea(), signs = new SignAtlas();
  scene.add(sky, clouds.mesh, lights.group, new THREE.HemisphereLight(0x5570b8, 0x4a1a48, 0.95));
  const moon = new THREE.DirectionalLight(0xa8c0f0, 0.75); moon.position.set(-42, 30, -86); scene.add(moon); lights.castMoon(moon, 32, false);

  const breakables = new Breakables(), wetRoof = (color: number, wet: number, kind: GroundKind) => { const m = mirror.patch(new THREE.MeshStandardMaterial({ map: roofTex, vertexColors: true, color, roughness: 0.85, metalness: 0 }), wet, kind); m.userData.tile = [5, 5]; return m; };
  const roofTex = grit(29, 150, 80), felt = wetRoof(0x3f4654, 1, 'felt'), plate = wetRoof(0x4a505c, 0.7, 'plate'), poured = wetRoof(0x5a5e68, 0.55, 'poured'), slate = wetRoof(0x4b5262, 0.8, 'garden');
  scene.userData.coarse = 28; // Heavy blocks further off are drawn from a copy with fewer triangles
  const pane = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.17, roughness: 0.04, metalness: 0.7, envMapIntensity: 2.4, side: THREE.DoubleSide, depthWrite: false });
  const milky = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.3, roughness: 0.35, metalness: 0, side: THREE.DoubleSide, depthWrite: false }), windy = { value: 0 };
  // Builder's plastic breathes: it hangs still at the top and swings at the foot, with folds that catch the lamps
  milky.onBeforeCompile = (q) => {
    q.uniforms.uTime = windy; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vSheet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet = position; { float t = uTime * 1.1 + (position.x + position.z) * 0.8, low = clamp((3.8 - position.y) / 3.6, 0.0, 1.0); transformed += normal * low * low * (sin(t) * 0.16 + sin(t * 2.3 + position.y * 2.0) * 0.05); }');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSheet;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float u = vSheet.x + vSheet.z, fold = sin(u * 9.0 + sin(vSheet.y * 1.7 + u) * 1.4) * 0.5 + 0.5; diffuseColor.a *= 0.55 + 0.75 * fold * fold + 0.5 * smoothstep(0.7, 0.0, vSheet.y); diffuseColor.rgb *= 0.75 + 0.35 * fold; }');
  };
  const tints = [0x8d94a8, 0x6d7488, 0xa39a96, 0x5d6274, 0x7f7a8c, 0x72808a];

  const make = () => new Stage(world, lights, breakables), tower = make(), cage = make(), roofs = make(), barge = make(), heli = make(), last = make(), train = make();
  const stages = [tower, cage, roofs, barge, heli, last, train];

  // ---- Shapes every roof shares --------------------------------------------
  const beacon = (s: Stage, x: number, y: number, z: number, h = 5) => { s.far.cyl(mats.concrete, x, y, z, 0.06, h, { color: 0x30333c }); s.far.box(mats.glow, x, y + h, z, 0.22, 0.26, 0.22, { color: hdr('#ff2222', 5) }); };
  /** A lamp head of its own, so it can be shot out. `m` is where its mesh goes. */
  const head = (s: Stage, name: string, geo: () => THREE.BufferGeometry, m: THREE.Matrix4, color: string, k: number, at: { x: number; y: number; z: number }, size: { x: number; y: number; z: number }, lamp: ReturnType<Stage['lamp']>) => s.many(name, geo, mats.glow, m, hdr(color, k), (mesh, index) => { breakables.add({ kind: 'lamp', at, size, hits: 1, mesh, index, lamp, color }); });
  const bar = (w: number, h: number, d: number) => () => { const g = new THREE.BoxGeometry(w, h, d); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };
  /**
   * A low wall along one edge, with gaps. `along` is the axis it runs on. A finished roof has a folded metal cap and a
   * strip of lead where the wall meets the roof; a `raw` one is bare concrete with its steel still standing out and a rail for the builders.
   */
  const edge = (s: Stage, along: 'x' | 'z', at: number, from: number, to: number, gaps: [number, number][] = [], h = 0.6, raw = false, steel = false) => {
    let a = Math.min(from, to); const end = Math.max(from, to), runs: [number, number][] = [], g = s.props, x = along === 'x';
    for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { runs.push([a, g0]); a = g1; }
    runs.push([a, end]);
    const box = (surf: typeof CAST, c: THREE.ColorRepresentation, u: number, y: number, v: number, l: number, hh: number, d: number, round = 0) => { g.plain = !round; g.box(surf, c, x ? u : at + v, y, x ? at + v : u, x ? l : d, hh, x ? d : l, round ? { r: round } : {}); g.plain = false; };
    const rod = (surf: typeof CAST, c: THREE.ColorRepresentation, u: number, y: number, v: number, rad: number, l: number, axis: 'y' | 'along') => g.rod(surf, c, x ? u : at + v, y, x ? at + v : u, rad, l, { axis: axis === 'y' ? 'y' : along, seg: axis === 'y' ? 5 : 7 });
    for (const [p, q] of runs) {
      const len = q - p, m = (p + q) / 2; if (len < 0.05) continue;
      if (x) s.add(m, 0, at, len, h, 0.4); else s.add(at, 0, m, 0.4, h, len);
      const n = Math.max(1, Math.round(len / 3)), l = len / n;
      for (let i = 0; i < n; i++) {
        const u = p + (i + 0.5) * l, k = Math.abs(Math.sin(u * 12.9 + at * 3.1)); if (!steel) box(CAST, new THREE.Color(raw ? 0x8d8f95 : 0x757b87).multiplyScalar(0.86 + 0.22 * k), u, (h - 0.03) / 2, 0, l - 0.008, h - 0.03, raw ? 0.4 : 0.34); if (!steel) stain(g, (_x, y) => ({ k: y < 0.1 ? 0.62 : 1 }));
        if (steel) { // A ship's side: painted plate with ribs, a round rail on top and chafed paint
          box(SURF.satin, new THREE.Color(0x8f5a2a).multiplyScalar(0.85 + 0.25 * k), u, h / 2, 0, l - 0.006, h - 0.04, 0.3, 0.012); stain(g, (_x, y) => ({ k: y < 0.2 ? 0.6 : 1, mix: 0x43291a, by: y < 0.2 ? 0.45 : 0.1 })); rod(SURF.metal, 0x9aa0ab, u, h - 0.045, 0, 0.045, l, 'along');
          for (let j = 0; j < 4; j++) { const v = u + (j - 1.5) * (l / 4); for (const e of [-0.17, 0.17]) box(SURF.satin, 0x744820, v, h / 2 - 0.02, e, 0.05, h - 0.1, 0.05, 0.01); box(SURF.metal, 0x4d525c, v, 0.02, 0, 0.12, 0.04, 0.39, 0.006); }
          for (const e of [-1, 1]) { box(SURF.metal, 0x4d525c, u + e * l * 0.25, 0.3, 0.17, 0.12, 0.1, 0.02, 0.004); box(SURF.metal, 0x4d525c, u + e * l * 0.25, 0.3, -0.17, 0.12, 0.1, 0.02, 0.004); } continue;
        }
        if (raw) { for (let j = 0; j < 4; j++) for (const e of [-0.11, 0.11]) rod(SURF.metal, 0x7a4a30, u + (j - 1.5) * (l / 4), h + 0.1 + 0.05 * k, e + 0.01 * j, 0.009, 0.36, 'y'); if (h > 0.5) { rod(SURF.satin, 0xb8bcc4, u - l / 2 + 0.06, h + 0.3, 0, 0.024, 0.72, 'y'); for (const y of [h + 0.3, h + 0.6]) rod(SURF.satin, i % 2 ? 0xd8dade : 0xb03a2a, u, y, 0, 0.02, l, 'along'); } continue; }
        box(SURF.satin, 0x3a3f49, u, 0.12, 0, l - 0.006, 0.24, 0.385); box(SURF.metal, 0x70767f, u, 0.245, 0, l - 0.006, 0.02, 0.395); // Lead, held by a bar
        box(SURF.satin, new THREE.Color(0x646b77).multiplyScalar(0.9 + 0.2 * k), u, h - 0.045, 0, l - 0.01, 0.05, 0.46, 0.012); for (const e of [-0.225, 0.225]) box(SURF.satin, 0x59606b, u, h - 0.075, e, l - 0.01, 0.07, 0.012); box(SURF.metal, 0x8a909b, u - l / 2, h - 0.016, 0, 0.09, 0.01, 0.47); // Cap with a cover over each joint
        const w = s.fine; w.rod(SURF.metal, 0xa07a52, x ? u : at + 0.13, h - 0.008, x ? at + 0.13 : u, 0.007, l, { axis: along, seg: 4 }); // Lightning conductor
      }
    }
    g.bake({ ground: true });
  };
  /** A building with a roof to walk on. `body` floors are drawn below it; `front` lists faces with real window frames. */
  const roof = (s: Stage, x0: number, x1: number, z1: number, z0: number, style: number, fronts: Partial<Record<Face, number>>, tint: number, bare: [number, number, number, number, number, number][] = [], floor = felt) => {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, deep = FLOOR * 28;
    s.far.box(mats.facades[style], x, -deep - 0.02, z, w, deep - 0.3, d, { color: tint });
    s.far.box(mats.concrete, x, -0.75, z, w + 0.36, 0.6, d + 0.36, { color: 0x596070 }); s.b.box(floor, x, -0.2, z, w, 0.2, d);
    s.add(x, -88, z, w, 88, d); s.floor(x0, x1, z0, z1);
    for (const [face, floors] of Object.entries(fronts) as [Face, number][]) dressFront(s.b, s.trim, mats, { x0, x1, z0, z1, base: -FLOOR * floors - 0.32, h: -0.32, style, face, shops: false, tint }, Math.round(z * 3 + face.charCodeAt(0)), { screens: bare, signs: bare });
    // Along each wall: pipes on rubber feet, drains, bent vents, boxes with a cable. Nothing here is solid, so it hugs the wall
    const g = s.fine, q = seeded(Math.round(z * 5 + 900));
    for (const e of [-1, 1]) {
      const px = x + e * (w / 2 - 0.58); g.rod(SURF.satin, 0x8a8f98, px, 0.16, z, 0.05, d - 2.6, { axis: 'z', seg: 8 }); g.rod(SURF.cloth, 0x2b2e34, px - e * 0.13, 0.145, z, 0.035, d - 2.6, { axis: 'z', seg: 7 });
      for (let k = z0 + 1.7; k < z1 - 1.4; k += 2.9) { g.box(SURF.rubber, 0x17191d, px - e * 0.06, 0.05, k, 0.36, 0.1, 0.15, { r: 0.012 }); g.box(SURF.metal, 0x767c88, px - e * 0.06, 0.205, k, 0.3, 0.01, 0.03, { r: 0.002 }); }
      for (let k = z0 + 4 + q() * 3; k < z1 - 3; k += 6 + q() * 5) {
        const wall = x + e * (w / 2 - 0.41), kind = q(); if (kind < 0.4) { g.rod(SURF.satin, 0x8a8f98, wall - e * 0.12, 0.3, k, 0.06, 0.6, { seg: 10 }); g.rod(SURF.satin, 0x6b717c, wall - e * 0.12, 0.62, k, 0.13, 0.09, { top: 0.04, seg: 14 }); g.rod(SURF.satin, 0x3a3f49, wall - e * 0.12, 0.03, k, 0.13, 0.06, { top: 0.08, seg: 12 }); }
        else if (kind < 0.7) { g.box(SURF.satin, 0x9aa09a, wall - e * 0.05, 0.36, k, 0.1, 0.26, 0.34, { r: 0.012 }); g.box(SURF.satin, 0xd0a020, wall - e * 0.102, 0.4, k, 0.004, 0.07, 0.08); g.rod(SURF.rubber, 0x15161a, wall - e * 0.05, 0.12, k + 0.1, 0.015, 0.24, { seg: 6 }); }
        else drain(g, x + e * (w / 2 - 1.05), k, 0.34, 0.34);
      }
    }
    g.bake({ ground: true });
  };
  const vent = (s: Stage, x: number, z: number, turned = false) => { const n = Math.round(x * 7 + z); airVent(s.props, x, z, turned, n, false, s.fine); if (ventKind(n) === 'fans') for (const e of [-0.74, 0.74]) s.many('fan', fanBlades, mats.model, place({ x: x + (turned ? 0 : e), y: 1.11, z: z + (turned ? e : 0) }), 0xffffff, undefined, true); s.add(x, 0, z, turned ? 1.5 : 3, 1.15, turned ? 3 : 1.5, { kind: 'metal' }); };
  const drum = (s: Stage, x: number, z: number, color: number) => { waterTank(s.props, x, z, color, Math.abs(Math.round(x + z))); s.add(x, 0, z, 3, 0.9, 3); s.add(x, 0.9, z, 2.3, 3.4, 2.3, { kind: 'metal' }); };
  const house = (s: Stage, x: number, z: number, ry: number, glow?: string) => { const t = Math.abs(Math.sin(ry)) > 0.7; stairHouse(s.props, x, z, ry, glow); s.add(x, 0, z, t ? 3 : 3.4, 2.9, t ? 3.4 : 3); s.lamp({ x: x + Math.sin(ry) * 2.6, y: 2.4, z: z + Math.cos(ry) * 2.6, color: glow ?? '#ffb46a', power: 14, range: 10 }); };
  const crate = (s: Stage, x: number, z: number, w: number, h: number, d: number, c: number, type: 'case' | 'wood' | 'container' = 'case') => { crateShape(s.props, type, x, 0, z, w, h, d, c); s.add(x, 0, z, w, h, d, { kind: type === 'wood' ? 'soft' : 'metal' }); };
  const shield = (s: Stage, x: number, z: number, turned = false) => { shieldBarrier(s.props, x, z, turned); s.add(x, 0, z, turned ? 0.34 : 2.6, 1.05, turned ? 2.6 : 0.34, { kind: 'metal' }); };
  const panels = (s: Stage, x: number, z: number, turned = false) => { panelStack(s.props, x, z, turned, Math.round(x * 5 + z)); s.add(x, 0, z, turned ? 1.5 : 3, 1.15, turned ? 3 : 1.5); };
  /** A short mast with a lamp, so nobody has to walk an unlit roof. */
  const mast = (s: Stage, x: number, z: number, color: string, power = 42) => {
    const g = s.props; g.box(CAST, 0x7d828d, x, 0.07, z, 0.44, 0.14, 0.44, { r: 0.02 }); g.box(SURF.metal, 0x4d525c, x, 0.15, z, 0.26, 0.02, 0.26, { r: 0.004 }); g.rod(SURF.satin, 0x5a606b, x, 2.25, z, 0.062, 4.2, { top: 0.045, seg: 12 }); g.box(SURF.satin, 0x8a8f86, x, 1.25, z + 0.08, 0.16, 0.26, 0.09, { r: 0.01 });
    g.box(SURF.satin, 0x3a3e49, x, 4.33, z, 0.92, 0.09, 0.24, { r: 0.025 }); for (const e of [-0.44, 0.44]) g.box(SURF.metal, 0x6b717c, x + e, 4.27, z, 0.03, 0.07, 0.22, { r: 0.006 }); g.limb(SURF.metal, 0x5a606b, [x, 3.9, z], [x + 0.32, 4.29, z], [[0, 0.014, 0.014], [1, 0.014, 0.014]], { seg: 6 }); g.bake({ ground: true });
    s.add(x, 0, z, 0.2, 4.4, 0.2, { kind: 'metal' }); head(s, 'mast', bar(0.82, 0.05, 0.17), new THREE.Matrix4().makeTranslation(x, 4.265, z), color, 4.5, { x, y: 4.29, z }, { x: 0.94, y: 0.2, z: 0.3 }, s.lamp({ x, y: 4, z, color, power, range: 14 }));
  };
  /** A roof seen from above and never walked on: a wall round it with a pale cap, strips of felt, puddles that hold the sky, skylights lit from below, ducts, a hatch and a path of slabs. Plain boxes: it is 20 m away at least. */
  const lowRoof = (b: Stage['far'], x: number, y: number, z: number, w: number, d: number, seed: number) => {
    const q = seeded(seed), tone = pick(q, [0x565d6c, 0x63666f, 0x5e5854, 0x4e5f63]), m = mats.concrete, n = Math.round(w / 2.2), shade = (k: number) => new THREE.Color(tone).multiplyScalar(k);
    for (let i = 0; i < n; i++) b.box(m, x + ((i + 0.5) / n - 0.5) * w, y - 0.3, z, w / n - 0.05, 0.4 + (i % 2) * 0.012, d, { color: shade(0.85 + q() * 0.5) });
    for (const e of [-1, 1]) { b.box(m, x + (e * w) / 2, y - 0.4, z, 0.36, 1.25, d + 0.36, { color: 0x6a707e }); b.box(m, x, y - 0.4, z + (e * d) / 2, w + 0.36, 1.25, 0.36, { color: 0x6a707e }); b.box(m, x + (e * w) / 2, y + 0.85, z, 0.5, 0.07, d + 0.5, { color: 0xa2a9b6 }); b.box(m, x, y + 0.85, z + (e * d) / 2, w + 0.5, 0.07, 0.5, { color: 0xa2a9b6 }); }
    for (let i = 0; i < 3; i++) if (q() < 0.8) { const g = new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), p = g.attributes.position; for (let k = 1; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), f = 1 + 0.22 * Math.sin(a * 3 + i + seed) + 0.12 * Math.sin(a * 5 - seed); p.setXYZ(k, p.getX(k) * f * (1.4 + q() * 0.05) * 1.4, 0, p.getZ(k) * f); } b.geo(mats.darkGlass, g, x + (q() - 0.5) * w * 0.7, y + 0.122, z + (q() - 0.5) * d * 0.7, { ry: q() * 3 }); }
    { const c = pick(q, ['#ffc98a', '#bfe4ff', '#ffb26a']), lit = q() < 0.75, sx = x + w * 0.2, sz = z + d * 0.24; for (let i = 0; i < 3; i++) { const px = sx + (i - 1) * 1.9; b.box(m, px, y + 0.1, sz, 1.6, 0.35, 2.6, { color: 0x5b616d }); for (const e of [-1, 1]) b.box(lit ? mats.glow : mats.darkGlass, px + e * 0.38, y + 0.56, sz, 0.84, 0.03, 2.4, { rz: e * -0.42, color: lit ? hdr(c, 0.42) : 0xffffff }); for (const k of [-0.8, 0, 0.8]) for (const e of [-1, 1]) b.box(m, px + e * 0.38, y + 0.58, sz + k, 0.86, 0.05, 0.07, { rz: e * -0.42, color: 0x3a3f49 }); } }
    { const px = x - w * 0.28, l = d * 0.5; b.box(m, px, y + 0.45, z - d * 0.14, 0.7, 0.55, l, { color: 0x7d838e }); for (let k = 0; k < 7; k++) b.box(m, px, y + 0.41, z - d * 0.14 + (k / 6 - 0.5) * l, 0.78, 0.63, 0.06, { color: 0x646a75 }); for (let k = 0; k < 4; k++) b.box(m, px, y + 0.1, z - d * 0.14 + (k / 3 - 0.5) * l * 0.9, 0.9, 0.35, 0.1, { color: 0x3a3f49 }); b.box(m, px + 1.2, y + 0.45, z - d * 0.14 + l * 0.3, 2.0, 0.5, 0.6, { color: 0x757b86 }); }
    { const hx = x - w * 0.06, hz = z + d * 0.3; b.box(m, hx, y + 0.1, hz, 2.6, 2.5, 2.3, { color: 0x545965 }); b.box(m, hx, y + 2.6, hz, 2.9, 0.14, 2.6, { color: 0x747a86 }); const f = x > 0 ? -1 : 1; b.box(m, hx + f * 1.31, y + 0.14, hz, 0.04, 1.9, 0.9, { color: 0x24303c }); b.box(mats.glow, hx + f * 1.36, y + 2.2, hz, 0.1, 0.1, 0.5, { color: hdr('#ffbe7a', 3) }); const pool = new THREE.CircleGeometry(1.5, 20).rotateX(-Math.PI / 2); b.geo(mats.concrete, pool, hx + f * 2.2, y + 0.126, hz, { color: 0x8a7458 }); for (let k = 0; k < 5; k++) b.box(m, hx + f * (2 + k * 0.05), y + 0.1, hz - 1.2 - k * 0.95, 0.7, 0.07, 0.7, { color: 0x6b707b, ry: (q() - 0.5) * 0.1 }); }
    for (let i = 0; i < 4; i++) { const px = x + (q() - 0.5) * w * 0.8, pz = z + (q() - 0.5) * d * 0.8; b.cyl(m, px, y + 0.1, pz, 0.12, 0.8, { seg: 8, color: 0x8a8f98 }); b.cyl(m, px, y + 0.9, pz, 0.24, 0.16, { top: 0.08, seg: 10, color: 0x6b717c }); }
  };
  /** Lower houses beside the way, so the roofs do not stand in an empty sea. */
  const neighbours = (s: Stage, z1: number, z0: number) => {
    for (const side of [-1, 1]) for (let z = z1; z > z0;) {
      const d = 15 + r() * 12, w = 15 + r() * 9, x = side * (33 + r() * 5 + w / 2 - 6), top = -8.5 - r() * 6.5, style = Math.floor(r() * 4); if (z - d < z0 - 8) break;
      s.far.box(mats.facades[style], x, top - FLOOR * 16, z - d / 2, w, FLOOR * 16, d, { color: pick(r, tints), uvShift: [Math.floor(r() * 8) / 8, Math.floor(r() * 16) / 16] }); lowRoof(s.far, x, top, z - d / 2, w, d, Math.round(z * 11 + side * 3)); r();
      dressRoof(s.far, s.far, mats, x, top + 0.12, z - d / 2, w, d, Math.round(z * 7 + side));
      if (r() < 0.6) s.far.box(mats.glow, x, top - 0.62, z - d / 2, w + 0.5, 0.14, d + 0.5, { color: hdr(pick(r, ['#ff2f7d', '#22d3ff', '#7a4dff', '#ffb02e']), 1.3) });
      if (r() < 0.45) s.screen(x - side * (w / 2 + 0.1), top + 4.6, z - d / 2, 8, 4, side > 0 ? -Math.PI / 2 : Math.PI / 2, 30 + r() * 50);
      z -= d + 4 + r() * 5;
    }
  };

  // ---- 1. The unfinished tower ----------------------------------------------
  {
    const s = tower, [z1, z0] = PLACE.tower, H = 4.2, mid = (z0 + z1) / 2, len = z1 - z0;
    const g = s.props, q = seeded(77), far = s.far, own = [-11.4, -4, 4, 11.4];
    for (let k = -6; k <= 7; k++) {
      const y = k * H; if (k) far.box(mats.concrete, 0, y - 0.35, mid, 24, 0.35, len, { color: 0x777b84 }); else s.b.box(poured, 0, y - 0.35, mid, 24, 0.35, len);
      far.box(mats.concrete, 0, y - 0.75, z0 + 0.3, 24, 0.4, 0.5, { color: 0x6a6e78 }); for (const e of [-1, 1]) far.box(mats.concrete, e * 11.7, y - 0.75, mid, 0.5, 0.4, len, { color: 0x6a6e78 });
      if (k) for (const x of own) for (let z = z0 + 1; z <= z1; z += 8) { if (k < 7) far.box(mats.concrete, x, y, z, 0.62, H - 0.35, 0.62, { color: 0x858993 }); else for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) far.cyl(mats.concrete, x + a * 0.2, y, z + c * 0.2, 0.02, 1.4, { seg: 5, color: 0x6b4a34 }); }
      if (k && k < 7) for (let n = 0; n < 3; n++) if (r() < 0.6) far.box(mats.glow, (r() - 0.5) * 18, y + 3.6, z0 + 3 + r() * 34, 1.1, 0.06, 0.12, { color: hdr('#ffb060', 4) });
    }
    // Columns as they come out of the mould: joints, tie holes, a grid number, and guards on the corners
    const free = H - 0.35;
    for (const x of own) for (let z = z0 + 1; z <= z1; z += 8) {
      const k = 0.9 + 0.2 * q(); g.box(CAST, new THREE.Color(0x92949a).multiplyScalar(k), x, free / 2, z, 0.62, free, 0.62, { r: 0.025 }); stain(g, (_x, y) => ({ k: y < 0.5 ? 0.66 : 0.95 })); g.plain = true; for (const y of [1.22, 2.46]) g.box(CAST, 0x63656b, x, y, z, 0.626, 0.012, 0.626);
      for (const a of [-1, 1]) for (const c of [-1, 1]) for (let n = 0; n < 6; n++) g.box(SURF.satin, n % 2 ? 0x1b1c20 : 0xcf9a1e, x + a * 0.298, 0.14 + n * 0.2, z + c * 0.298, 0.05, 0.2, 0.05); g.plain = false;
      for (const y of [0.62, 1.84, 3.08]) for (const e of [-0.17, 0.17]) for (const f of [-1, 1]) { g.rod(SURF.rubber, 0x2c2e33, x + e, y, z + f * 0.311, 0.017, 0.006, { axis: 'z', seg: 6 }); g.rod(SURF.rubber, 0x2c2e33, x + f * 0.311, y, z + e, 0.017, 0.006, { axis: 'x', seg: 6 }); }
    }
    // Overhead: beams, one round duct with branches, a tray of cables, the red sprinkler pipe, and bulbs on a wire
    g.plain = true; for (let z = z0 + 1; z <= z1; z += 8) { g.box(CAST, 0x7e8087, 0, free - 0.17, z, 23.4, 0.34, 0.44); stain(g, (_x, y) => ({ k: y < free - 0.2 ? 0.75 : 1 })); } for (const x of [-4, 4]) g.box(CAST, 0x787a81, x, free - 0.11, mid, 0.4, 0.22, len - 0.6);
    for (let z = z0 + 5; z < z1; z += 2) { if ((z - z0 - 1) % 8 < 0.5) continue; g.box(CAST, 0x6c6e75, 0, free - 0.004, z, 23.2, 0.01, 0.02); } g.plain = false; // Marks of the boards the ceiling was cast on
    { const x = -6.2, y = 3.2, a = 7, b = 43; g.rod(SURF.metal, 0xa9aeb8, x, y, (a + b) / 2, 0.25, b - a, { axis: 'z', seg: 18 }); for (let z = a; z <= b; z += 1.2) g.rod(SURF.metal, 0x8a909b, x, y, z, 0.264, 0.05, { axis: 'z', seg: 18 }); for (let z = a + 1.8; z < b; z += 4) for (const e of [-0.255, 0.255]) g.box(SURF.metal, 0x6b717c, x + e, (y + free) / 2, z, 0.004, free - y, 0.03);
      for (const [z, e] of [[11, -1], [18, 1], [27, -1], [34.5, 1], [41, -1]]) { g.limb(SURF.metal, 0x9da3ad, [x, y, z], [x + e * 1.5, y, z], [[0, 0.16, 0.16], [1, 0.16, 0.16]], { seg: 14 }); g.rod(SURF.metal, 0x9da3ad, x + e * 1.5, y - 0.12, z, 0.17, 0.3, { seg: 14 }); g.box(SURF.satin, 0xc9ccd0, x + e * 1.5, y - 0.29, z, 0.46, 0.05, 0.46, { r: 0.01 }); for (let n = 0; n < 5; n++) g.box(SURF.rubber, 0x15161a, x + e * 1.5, y - 0.317, z - 0.16 + n * 0.08, 0.36, 0.006, 0.03); } }
    for (const e of [-0.2, 0.2]) g.box(SURF.metal, 0x8a909b, 6.3 + e, 3.36, mid, 0.02, 0.09, len - 4, { r: 0.004 }); g.plain = true; for (let z = z0 + 2.4; z < z1 - 2; z += 0.6) g.box(SURF.metal, 0x7b818c, 6.3, 3.33, z, 0.4, 0.015, 0.04); g.plain = false; for (const [n, c] of [[-0.13, 0x15161a], [-0.06, 0x15161a], [0.01, 0x7a3a16], [0.08, 0x1c2a3a], [0.14, 0x15161a]]) g.rod(SURF.rubber, c, 6.3 + n, 3.36, mid, 0.025, len - 4.2, { axis: 'z', seg: 6 }); for (let z = z0 + 4; z < z1 - 2; z += 4) for (const e of [-0.21, 0.21]) g.rod(SURF.metal, 0x767c88, 6.3 + e, 3.6, z, 0.006, 0.5, { seg: 4 });
    g.rod(SURF.paint, 0xa02820, 1.9, 3.42, mid, 0.036, len - 5, { axis: 'z', seg: 9 }); for (let z = z0 + 4.4; z < z1 - 3; z += 3) { g.rod(SURF.paint, 0xa02820, 1.9, 3.42, z, 0.05, 0.09, { axis: 'z', seg: 9 }); g.rod(SURF.chrome, 0xc0a060, 1.9, 3.34, z, 0.013, 0.1, { seg: 6 }); g.rod(SURF.chrome, 0xc0a060, 1.9, 3.285, z, 0.03, 0.006, { seg: 10 }); }
    for (const x of [-1.8, 9.2]) for (let z = z0 + 1; z < z1 - 7; z += 8) { cables(g, [x, 3.5, z], [x, 3.5, z + 8], 1, 0.13, Math.round(x + z), 0.009); for (const t of [0.17, 0.5, 0.83]) { const y = 3.5 - 0.56 * t * (1 - t) - 0.06; g.rod(SURF.rubber, 0xc9921c, x, y, z + 8 * t, 0.026, 0.09, { seg: 8 }); g.ball(SURF.glow, hdr('#ffc983', 3.2), x, y - 0.09, z + 8 * t, 0.034, 0.05, 0.034, 8); } }
    // Along the walls: what builders leave. Lower than a step and out of the way
    for (const e of [-1, 1]) for (let n = 0; n < 5; n++) {
      const z = z0 + 5 + n * 8, x = e * 11.33, kind = (n + (e > 0 ? 2 : 0)) % 4;
      if (kind === 0) for (let k = 0; k < 11; k++) g.rod(SURF.metal, k % 3 ? 0x7a4a30 : 0x6b5a50, x + (q() - 0.5) * 0.3, 0.016 + Math.floor(k / 5) * 0.026, z + (q() - 0.5) * 0.4, 0.012, 5.2, { axis: 'z', seg: 5 });
      else if (kind === 1) for (let k = 0; k < 7; k++) g.box(SURF.wood, [0x8a6a42, 0x7a5a36, 0x967650][k % 3], x + ((k % 3) - 1) * 0.13, 0.05 + Math.floor(k / 3) * 0.095, z + (q() - 0.5) * 0.3, 0.12, 0.09, 3.4 + q() * 0.8, { r: 0.006, ry: (q() - 0.5) * 0.02 });
      else if (kind === 2) { for (let k = 0; k < 5; k++) g.box(SURF.cloth, k % 2 ? 0xa49a88 : 0x9a9284, x, 0.08 + Math.floor(k / 2) * 0.13, z - 0.35 + (k % 2) * 0.62, 0.4, 0.14, 0.58, { r: 0.055, ry: (q() - 0.5) * 0.12 }); }
      else { g.add(new THREE.TorusGeometry(0.2, 0.035, 6, 20).rotateX(Math.PI / 2), SURF.rubber, 0x9a3a12, { x, y: 0.035, z: z - 1 }); g.add(new THREE.TorusGeometry(0.17, 0.035, 6, 20).rotateX(Math.PI / 2), SURF.rubber, 0x9a3a12, { x, y: 0.1, z: z - 1 }); }
      for (let k = 0; k < 2; k++) { const bz = z + 2.6 + k * 0.42, c = k ? 0xd8dade : 0x2a2d33; g.rod(SURF.satin, c, x, 0.15, bz, 0.115, 0.3, { top: 0.145, seg: 16 }); g.rod(CAST, k ? 0xb9b6ae : 0x55575c, x, 0.27, bz, 0.13, 0.01, { seg: 16 }); g.add(new THREE.TorusGeometry(0.145, 0.006, 4, 18).rotateX(Math.PI / 2), SURF.satin, c, { x, y: 0.3, z: bz }); }
    }
    // Scaffolding outside, with green net over some of it
    for (const e of [-1, 1]) { for (let z = z0; z <= z1; z += 3.5) for (const o of [12.35, 13.35]) far.cyl(mats.concrete, e * o, -13, z, 0.03, 22, { seg: 5, color: 0x8a909b }); for (const y of [-4.2, -0.1, 1.9, 4.1, 6.2]) { for (const o of [12.35, 13.35]) far.cyl(mats.concrete, e * o, y - len / 2, mid, 0.025, len, { rx: Math.PI / 2, seg: 5, color: 0x8a909b }); } for (const y of [-4.3, -0.2, 4.0]) far.box(mats.concrete, e * 12.85, y, mid, 0.86, 0.05, len, { color: 0x5f4a34 });
      for (const [z, w] of e > 0 ? [[15, 7], [36, 10.5]] : [[25.5, 7], [39.5, 10.5]]) { const net = new THREE.PlaneGeometry(w, 9.4, 14, 4); s.b.geo(milky, net, e * 13.42, 2.2, z, { ry: Math.PI / 2, color: 0x2f8a66 }); } }
    g.bake({ ground: true });
    s.add(0, -30, mid, 24, 30, len); s.floor(-12, 12, z0, z1); s.add(0, H - 0.35, mid, 24, 0.5, len);
    for (const x of [-11.4, -4, 4, 11.4]) for (let z = z0 + 1; z <= z1; z += 8) s.add(x, 0, z, 0.62, H - 0.35, 0.62);
    for (const e of [-1, 1]) edge(s, 'z', e * 11.8, z0, z1, [], 0.6, true); edge(s, 'x', z1 - 0.2, -12, 12, [], 0.6, true); edge(s, 'x', z0 + 0.2, -12, 12, [[-1.7, 1.7]], 0.6, true);
    // The core: a raw shaft in the middle, so there is a way on each side
    g.box(CAST, 0x8b8d94, 0, free / 2, 22.6, 6.36, free, 4.36, { r: 0.02 }); stain(g, (_x, y) => ({ k: y < 0.5 ? 0.68 : 0.95 })); g.plain = true; for (const y of [1.22, 2.46]) g.box(CAST, 0x606268, 0, y, 22.6, 6.366, 0.012, 4.366); for (const x of [-1.9, 1.9]) g.box(CAST, 0x606268, x, free / 2, 22.6, 0.012, free, 4.366); g.box(CAST, 0x606268, 0, free / 2, 22.6, 6.366, free, 0.012); g.plain = false;
    for (const y of [0.62, 1.84, 3.08]) { for (const x of [-2.9, -2.2, -1.5, 1.5, 2.2, 2.9]) for (const f of [-1, 1]) g.rod(SURF.rubber, 0x2c2e33, x, y, 22.6 + f * 2.181, 0.018, 0.006, { axis: 'z', seg: 7 }); for (const z of [-1.6, -0.6, 0.6, 1.6]) for (const f of [-1, 1]) g.rod(SURF.rubber, 0x2c2e33, f * 3.181, y, 22.6 + z, 0.018, 0.006, { axis: 'x', seg: 7 }); }
    for (const f of [-1, 1]) { for (const e of [-1.06, 1.06]) g.box(SURF.wood, 0x8a6a42, e, 1.22, 22.6 + f * 2.24, 0.12, 2.44, 0.09, { r: 0.008 }); g.box(SURF.wood, 0x8a6a42, 0, 2.48, 22.6 + f * 2.24, 2.3, 0.14, 0.09, { r: 0.008 }); g.box(SURF.wood, 0x967650, 0, 0.6, 22.6 + f * 2.27, 2.2, 0.14, 0.05, { r: 0.008 }); } g.bake({ ground: true }); s.add(0, 0, 22.6, 6.4, H - 0.35, 4.4); s.b.box(mats.matte, 0, 0, 20.38, 2, 2.4, 0.06, { color: 0x050608 }); s.b.box(mats.matte, 0, 0, 24.82, 2, 2.4, 0.06, { color: 0x050608 });
    for (const f of [20.33, 24.87]) for (let i = 0; i < 8; i++) s.b.box(mats.matte, -0.9 + i * 0.26, 1.05, f, 0.26, 0.16, 0.05, { color: i % 2 ? 0x15161a : 0xe0a020 });
    for (const [x, z, t] of [[-1.6, 36, 0], [-7.6, 31, 1], [7.6, 33.6, 0], [-7.4, 17.6, 0], [7.2, 24, 1], [1.8, 14, 0], [-3.4, 9.6, 1], [8.2, 11.4, 0]] as const) panels(s, x, z, !!t);
    // Blocks on pallets hide the start from everybody on the floor (`skylineStarts.ts`)
    BLOCKS.forEach(([x, z, w, h, d], i) => { blockPallet(s.props, x, z, w, h, d, i); s.add(x, 0, z, w, h, d); });
    s.lamp({ x: -1.8, y: 2.95, z: 41, color: '#ffb872', power: 20, range: 8 }); // The bulb on the wire above them
    signs.place(s.b, mats.metal, signs.add('安全第一', '#7dffb4', { size: 90 }), -0.05, 1.5, 39.99, 0.3, 0, 0.04);
    crate(s, 9.2, 40, 1.5, 1.2, 1.5, 0x7a5230, 'wood'); crate(s, -9.4, 24, 1.6, 1.25, 1.6, 0x7a5230, 'wood'); crate(s, -9.6, 12, 1.4, 1.1, 1.8, 0x35604f); crate(s, 9.4, 18, 1.6, 1.15, 1.4, 0xb0641c);
    for (const [x, z, ry] of [[3, 39.5, 2.4], [-9.8, 34.4, 1.9], [9.9, 28.4, -1.8], [-5.8, 13.4, 0.6], [5.4, 7.4, -2.6]] as const) { workLamp(s.props, x, z, ry, false); head(s, 'work', workLampFaces, place({ x, z, ry }), '#ffc070', 6, { x: x + Math.sin(ry) * 0.05, y: 2.06, z: z + Math.cos(ry) * 0.05 }, { x: 0.66, y: 0.28, z: 0.66 }, s.lamp({ x: x + Math.sin(ry) * 0.7, y: 2.15, z: z + Math.cos(ry) * 0.7, color: '#ffab55', power: 62, range: 18, flicker: z === 28.4 ? 0.5 : 0 })); }
    // Plastic sheets hung between the columns: they hide nothing for long and stop nothing
    for (const [x, z, w, turned] of [[-7.7, 21.2, 6, 0], [7.7, 29, 6, 0], [-4, 33.2, 5, 1], [4, 9, 5, 1], [-11.3, 16.9, 6.6, 1], [11.3, 37, 6.6, 1]] as const) {
      const g = new THREE.PlaneGeometry(w, 3.5, 18, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 3.1 + z) * 0.09 + Math.sin(p.getX(i) * 7.3) * 0.035 * (1.6 - p.getY(i) / 2)); g.computeVertexNormals(); s.props.box(SURF.wood, 0x7a5a36, x, 3.79, z, turned ? 0.06 : w + 0.2, 0.05, turned ? w + 0.2 : 0.06, { r: 0.006 });
      s.b.geo(milky, g, x, 2.02, z, { ry: turned ? Math.PI / 2 : 0, color: 0xaebccc });
    }
    crane(far, mats, 8, 7 * H, 38, 24, Math.PI / 2, []); beacon(s, 8, 7 * H + 35, 38, 1);
    const site = signs.add('建設中', '#ffb52e', { size: 96 }); signs.place(s.b, mats.metal, site, 0, 3.15, 20.2, 0.9, Math.PI, 0.1);
    for (const e of [-1, 1]) signs.place(s.b, mats.metal, signs.add('12F', '#ffcf5e', { size: 90 }), e * 5.2, 2.9, 4.1, 0.7, 0, 0.1);
    neighbours(s, 80, 10);
  }

  // ---- 2. The lift: the one thing that never moves ---------------------------
  const gates: { mesh: THREE.Object3D; box: ReturnType<Stage['add']>; open: boolean; up: number }[] = [];
  {
    const s = cage, C = 4;
    s.b.box(plate, 0, -0.18, 0, 8, 0.18, 8); s.b.box(mats.metal, 0, -0.55, 0, 7.8, 0.37, 7.8, { color: 0x3a3e48 }); s.add(0, -0.6, 0, 8, 0.6, 8, { kind: 'metal' }); s.floor(-C, C, -C, C); s.floor(-2.3, 2.3, 1.5, 7); s.floor(-2.3, 2.3, -7, -1.5);
    const h = s.props, YEL = 0xb8821e, chips = (n: number) => stain(h, (x, y, z) => { const c = Math.sin(x * 9 + n) * Math.sin(y * 7 + z * 5 + n * 2); return { k: y < 0.3 ? 0.78 : 1, mix: 0x4a2f1e, by: Math.max(0, c - 0.45) * 1.3 }; });
    for (let i = 0; i < 16; i++) for (const e of [-1, 1]) s.b.box(mats.matte, -3.75 + i * 0.5, 0, e * 3.86, 0.5, 0.014, 0.22, { color: i % 2 ? 0x15161a : 0xe0a020 });
    for (const x of [-C, C]) for (const z of [-C, C]) { h.box(SURF.satin, YEL, x * 0.985, 1.7, z * 0.985, 0.2, 3.4, 0.2, { r: 0.02 }); chips(x + z); h.box(SURF.metal, 0x4d525c, x * 0.985, 0.03, z * 0.985, 0.34, 0.06, 0.34, { r: 0.01 }); for (const a of [-0.11, 0.11]) for (const c of [-0.11, 0.11]) h.rod(SURF.metal, 0x9aa0ab, x * 0.985 + a, 0.075, z * 0.985 + c, 0.016, 0.03, { seg: 6 }); for (const y of [0.5, 2.9]) { h.box(SURF.metal, 0x4d525c, Math.sign(x) * 4.12, y, z * 0.94, 0.12, 0.26, 0.16, { r: 0.02 }); h.rod(SURF.rubber, 0x1b1d21, Math.sign(x) * 4.22, y, z * 0.94, 0.09, 0.07, { axis: 'z', seg: 14 }); } for (const [a, c] of [[1, 0], [0, 1]]) h.limb(SURF.satin, YEL, [x * 0.97, 2.75, z * 0.97], [x * 0.97 - a * Math.sign(x) * 0.55, 3.3, z * 0.97 - c * Math.sign(z) * 0.55], [[0, 0.03, 0.03], [1, 0.03, 0.03]], { seg: 6 }); s.b.box(mats.glow, x * 0.985, 3.4, z * 0.985, 0.22, 0.12, 0.22, { color: hdr('#ffb020', 4) }); s.add(x * 0.985, 0, z * 0.985, 0.2, 3.4, 0.2, { kind: 'metal' }); }
    for (const e of [-1, 1]) {
      s.b.box(mats.metal, e * 3.94, 3.3, 0, 0.14, 0.14, 8, { color: 0xc98a1c }); s.b.box(mats.metal, 0, 3.3, e * 3.94, 8, 0.14, 0.14, { color: 0xc98a1c }); for (const y of [1.25, 2.3]) s.b.box(mats.metal, e * 3.94, y, 0, 0.05, 0.05, 7.8, { color: 0x6d727c });
      for (let z = -3.6; z <= 3.6; z += 0.4) s.b.cyl(mats.metal, e * 3.94, 0, z, 0.016, 3.3, { seg: 5, color: 0x6d727c });
      s.add(e * 3.96, 0, 0, 0.16, 6, 8, { bulletproof: false, kind: 'metal' });
      // Cover: steel panels along the sides, waist high
      for (const z of [-1.9, 1.9]) { h.box(SURF.satin, 0x9a6a26, e * 3.89, 0.6, z, 0.06, 1.1, 2.68, { r: 0.012 }); chips(z * 3 + e); for (let k = 0; k < 6; k++) { h.box(SURF.satin, 0x8a5c20, e * 3.835, 0.6, z - 1.22 + k * 0.488, 0.05, 1.08, 0.07, { r: 0.012 }); for (const y of [0.14, 1.04]) h.rod(SURF.metal, 0xa3a8b2, e * 3.806, y, z - 1.22 + k * 0.488, 0.014, 0.012, { axis: 'x', seg: 6 }); } h.box(SURF.metal, 0x6b717c, e * 3.85, 1.175, z, 0.18, 0.05, 2.72, { r: 0.015 }); h.box(SURF.metal, 0x4d525c, e * 3.84, 0.06, z, 0.14, 0.12, 2.72, { r: 0.01 }); s.add(e * 3.86, 0, z, 0.2, 1.2, 2.7, { kind: 'metal' }); }
      // Fixed lattice beside each gate
      for (const f of [-1, 1]) { s.add(f * 2.85, 0, e * 3.94, 2.3, 6, 0.14, { bulletproof: false, kind: 'metal' }); for (let x = 1.75; x < 3.9; x += 0.36) s.b.cyl(mats.metal, f * x, 0, e * 3.94, 0.016, 3.3, { seg: 5, color: 0x6d727c }); h.box(SURF.satin, 0x9a6a26, f * 2.85, 0.5, e * 3.94, 2.18, 0.98, 0.05, { r: 0.012 }); chips(f + e * 4); for (let k = 0; k < 5; k++) h.box(SURF.satin, 0x8a5c20, f * 2.85 - 0.88 + k * 0.44, 0.5, e * 3.9, 0.06, 0.96, 0.05, { r: 0.012 }); h.box(SURF.metal, 0x6b717c, f * 2.85, 1.0, e * 3.93, 2.2, 0.05, 0.12, { r: 0.012 }); s.add(f * 2.85, 0, e * 3.94, 2.2, 1.0, 0.12, { kind: 'metal' }); }
      const g = new Sculpt(); for (let i = 0; i <= 8; i++) { const x = -1.6 + i * 0.4; g.box(SURF.metal, 0x8b909a, x, 1.35, 0, 0.035, 2.7, 0.04); if (i < 8) for (let k = 0; k < 3; k++) { g.box(SURF.metal, 0x747a86, x + 0.2, 0.5 + k * 0.85, 0.02, 0.9, 0.022, 0.012, { rz: 1.12 }); g.box(SURF.metal, 0x747a86, x + 0.2, 0.5 + k * 0.85, -0.02, 0.9, 0.022, 0.012, { rz: -1.12 }); } }
      g.box(SURF.satin, 0xc98a1c, 0, 0.08, 0, 3.3, 0.14, 0.08); g.box(SURF.satin, 0xc98a1c, 0, 2.68, 0, 3.3, 0.08, 0.08); const mesh = g.build(mats.model); mesh.position.z = e * 3.94; s.group.add(mesh);
      gates.push({ mesh, box: s.add(0, 0, e * 3.94, 3.4, 6, 0.14, { bulletproof: false, kind: 'metal' }), open: false, up: 0 });
    }
    // One side of the north gate is plated to above head height: it hides the restart in the lift (`skylineStarts.ts`)
    { const [x, z, w, top, d] = LIFT_PLATE, y = (1.03 + top) / 2, high = top - 1.03; s.add(x, 0, z, w, top, d, { kind: 'metal' });
      h.box(SURF.satin, 0x9a6a26, x + 0.05, y, z, w - 0.1, high, 0.05, { r: 0.012 }); chips(11); h.box(SURF.metal, 0x6b717c, x + 0.05, top - 0.02, z, w - 0.08, 0.05, 0.12, { r: 0.012 });
      for (let k = 0; k < 5; k++) for (const f of [-1, 1]) { const px = x + 0.05 - 0.88 + k * 0.44; h.box(SURF.satin, 0x8a5c20, px, y, z + f * 0.04, 0.06, high - 0.03, 0.05, { r: 0.012 }); for (const py of [1.12, top - 0.12]) h.rod(SURF.metal, 0xa3a8b2, px, py, z + f * 0.068, 0.014, 0.012, { axis: 'z', seg: 6 }); }
    }
    crate(s, 0, -0.3, 1.7, 1.1, 1.1, 0x35604f); crate(s, -2.2, -2.5, 1.1, 1.1, 1.0, 0x7a5230, 'wood');
    // Control post with the floor lamps
    h.box(SURF.satin, 0x6d6f66, 3.3, 0.62, 3.1, 0.28, 1.24, 0.38, { r: 0.02 }); chips(7); h.box(SURF.satin, 0x24262b, 3.15, 0.98, 3.1, 0.02, 0.34, 0.3, { r: 0.006 }); h.box(SURF.glow, hdr('#4dff9d', 1.8), 3.137, 1.08, 3.1, 0.006, 0.07, 0.2); for (const [y, z, c] of [[0.95, -0.08, 0x2a8a4a], [0.95, 0.0, 0xc9a21e], [0.95, 0.08, 0xb02820]] as const) h.rod(SURF.satin, c, 3.135, y, 3.1 + z, 0.024, 0.03, { axis: 'x', seg: 12 }); h.box(SURF.satin, 0xd0a020, 3.152, 0.62, 3.1, 0.01, 0.14, 0.24); h.limb(SURF.rubber, 0x15161a, [3.36, 1.2, 3.2], [3.9, 3.2, 3.6], [[0, 0.02, 0.02], [1, 0.02, 0.02]], { seg: 6 });
    // Overhead: ribs, a winch with its drum of cable, and the lamp under it
    for (const z of [-2.6, 2.6]) h.box(SURF.satin, YEL, 0, 3.36, z, 7.8, 0.12, 0.1, { r: 0.015 }); h.box(SURF.metal, 0x4d525c, 1.7, 3.5, 0, 0.9, 0.16, 0.7, { r: 0.02 }); h.rod(SURF.rubber, 0x2a2622, 1.7, 3.72, 0, 0.2, 0.6, { axis: 'x', seg: 18 }); for (const e of [-0.32, 0.32]) h.rod(SURF.satin, YEL, 1.7 + e, 3.72, 0, 0.3, 0.05, { axis: 'x', seg: 20 }); h.box(SURF.satin, 0x6d6f66, 2.35, 3.68, 0, 0.5, 0.34, 0.36, { r: 0.04 }); cables(h, [-3.8, 3.3, -2.6], [3.8, 3.3, -2.6], 2, 0.05, 3, 0.012); h.bake({ ground: true }); s.add(3.3, 0, 3.1, 0.3, 1.25, 0.4, { kind: 'metal' });
    s.lamp({ x: 0, y: 3.1, z: 0, color: '#ffb866', power: 40, range: 14 }); s.b.box(mats.metal, 0, 3.3, 0, 7.8, 0.12, 0.12, { color: 0xc98a1c }); s.b.box(mats.glow, 0, 3.2, 0, 1.4, 0.08, 0.16, { color: hdr('#ffc27a', 4.5) });
  }
  const [south, north] = gates[0].mesh.position.z > 0 ? gates : [gates[1], gates[0]];
  /** The wall of the building you ride up along. */
  const shaft = world.add(0, -60, -5, 26, 160, 1.4);

  // ---- 3. Water tanks and vents ----------------------------------------------
  const way = roofs.field(), toBarge = roofs.field();
  {
    const s = roofs, [z1, z0] = PLACE.tanks;
    roof(s, -HALF, HALF, z1, z0, 1, { S: 15, N: 5 }, 0x7f88a2, [[-4.4, 4.4, -90, 2, -5, 0]]);
    for (const e of [-1, 1]) { edge(s, 'z', e * (HALF - 0.2), z0, z1); s.b.box(mats.metal, e * 3.2, -80, z1 + 0.12, 0.26, 82.5, 0.2, { color: 0x8a5a24 }); } edge(s, 'x', z1 - 0.2, -HALF, HALF, [[-1.9, 1.9]]); edge(s, 'x', z0 + 0.2, -HALF, HALF, [[-2.4, 2.4]]);
    for (let y = -78; y < -1; y += 1.6) s.b.box(mats.metal, 0, y, z1 + 0.1, 6.4, 0.12, 0.12, { color: 0x6a4a26 }); for (let y = -76.8; y < -2; y += FLOOR * 2) s.b.box(mats.glow, 0, y, z1 + 0.18, 1.6, 0.1, 0.08, { color: hdr('#ffb060', 3.4) });
    drum(s, -6.2, -13.6, 0x7b5a44); drum(s, 6.4, -19.4, 0x59707a); drum(s, -5.6, -30.5, 0x6a7280); drum(s, 7.2, -35.4, 0x7b5a44);
    vent(s, 0.6, -13.4); vent(s, 0.2, -23.6, true); vent(s, 5.0, -27.6); vent(s, -0.8, -34.6); vent(s, -8.3, -22, true); house(s, 8.2, -9.6, -Math.PI / 2);
    mast(s, -9.6, -17.6, '#ffb46a'); mast(s, 9.6, -30.8, '#9fd4ff'); mast(s, -9.6, -39, '#ffb46a');
    way.add('vault', 0, z0 + 1.9, 0, { to: { x: 0, y: 0, z: z0 - WAY - 6 } });
  }
  // ---- The billboard: one huge screen from end to end, a bright side and a dark one
  {
    const s = roofs, [z1, z0] = PLACE.billboard, W = 21, zc = -79.5;
    house(s, ROOF_HOUSE[0], ROOF_HOUSE[1], 0); // Hides the restart on this roof (`skylineStarts.ts`)
    roof(s, -HALF, HALF, z1, z0, 0, { S: 5, N: 5 }, 0x8a8f9c);
    for (const e of [-1, 1]) edge(s, 'z', e * (HALF - 0.2), z0, z1); edge(s, 'x', z1 - 0.2, -HALF, HALF, [], 0.4); edge(s, 'x', z0 + 0.2, -HALF, HALF, [[-2.4, 2.4]]);
    s.screen(0.42, 7.1, zc, W, 11.4, Math.PI / 2, 1.0); s.b.box(mats.metal, 0, 1.1, zc, 0.7, 12, W + 0.7, { color: 0x1b1d25 }); s.add(0, 0, zc, 1.1, 13.1, W + 0.7);
    const g = s.props, zS = zc + W / 2, zN = zc - W / 2, bays = 7, bay = W / bays;
    g.box(CAST, 0x7d828d, 0, 0.55, zc, 1.1, 1.1, W + 0.4, { r: 0.02 }); stain(g, (_x, y) => ({ k: y < 0.4 ? 0.66 : 0.95 })); g.plain = true; for (let k = 1; k < 7; k++) g.box(CAST, 0x5a5e68, 0, 0.55, zN + k * 3, 1.106, 1.1, 0.014); g.plain = false;
    for (const y of [1.2, 13.06]) g.box(SURF.satin, 0x59606b, 0.3, y, zc, 0.5, 0.14, W + 0.8, { r: 0.02 });
    // The front has its own row of lamps on arms, and a gutter that drips
    for (let k = 0; k < 6; k++) { const z = zN + (k + 0.5) * (W / 6); g.limb(SURF.satin, 0x3a3e49, [0.4, 13.05, z], [1.7, 13.35, z], [[0, 0.03, 0.03], [1, 0.022, 0.022]], { seg: 6 }); g.box(SURF.satin, 0x3a3e49, 1.8, 13.28, z, 0.3, 0.14, 0.6, { r: 0.03, rz: -0.35 }); g.box(SURF.glow, hdr('#dfeaff', 1.6), 1.76, 13.2, z, 0.2, 0.02, 0.5, { rz: -0.35 }); }
    const m = s.fine; g.bake({ ground: true });
    // Behind it stands the machine that makes the picture: doors, vents and status lamps between the ribs of the frame
    for (let k = 0; k < bays; k++) for (let y = 0; y < 5; y++) {
      const z = zN + (k + 0.5) * bay, h = 2.32, cy = 1.35 + h / 2 + y * h, n = (k * 7 + y * 3) % 5; m.box(SURF.satin, n === 2 ? 0x7a8492 : 0x5d6775, -0.38, cy, z, 0.07, h - 0.05, bay - 0.24, { r: 0.012 }); stain(m, (_x, yy) => ({ k: yy < cy ? 0.8 : 1.05, mix: 0x4a2f22, by: n === 4 && yy < cy ? 0.35 : 0 }));
      if (n === 0) { m.rod(SURF.rubber, 0x0b0c0f, -0.42, cy + 0.3, z, 0.42, 0.02, { axis: 'x', seg: 22 }); m.add(new THREE.TorusGeometry(0.43, 0.025, 6, 22).rotateY(Math.PI / 2), SURF.metal, 0x767c88, { x: -0.43, y: cy + 0.3, z }); for (const q of [0.14, 0.29]) m.add(new THREE.TorusGeometry(q, 0.007, 4, 18).rotateY(Math.PI / 2), SURF.metal, 0x8a909b, { x: -0.45, y: cy + 0.3, z }); s.many('fan', fanBlades, mats.model, place({ x: -0.44, y: cy + 0.3, z, rz: Math.PI / 2 }).scale(new THREE.Vector3(0.8, 0.5, 0.8)), 0xffffff, undefined, true); }
      else if (n === 1 || n === 3) { m.plain = true; for (let q = 0; q < 8; q++) m.box(SURF.metal, 0x59606c, -0.43, cy - 0.5 + q * 0.13, z, 0.03, 0.07, bay * 0.55, { rz: 0.5 }); m.plain = false; }
      else { m.box(SURF.metal, 0x8a909b, -0.43, cy, z + bay * 0.3, 0.03, 0.22, 0.04, { r: 0.006 }); m.box(SURF.satin, 0xd0a020, -0.418, cy + 0.5, z - 0.3, 0.006, 0.22, 0.26); m.box(SURF.satin, 0xd8dade, -0.418, cy + 0.46, z + 0.2, 0.006, 0.14, 0.3); }
      for (let q = 0; q < 3; q++) m.box(SURF.glow, hdr(q === n % 3 ? '#ffb020' : '#4dff9d', 1.5), -0.42, cy + h * 0.4, z - 0.12 + q * 0.09, 0.01, 0.025, 0.025);
    }
    m.bake();
    const lat = s.fine;
    // Lattice: posts in pairs, struts and diagonals between them, braces down to the roof
    const I = (x: number, y: number, z: number, h: number, w = 0.16) => { for (const e of [-1, 1]) lat.box(SURF.satin, 0x5a6472, x + e * w * 0.5, y, z, 0.018, h, w); lat.box(SURF.satin, 0x4e5764, x, y, z, w, h, 0.02); };
    for (let k = 0; k <= bays; k++) {
      const z = zN + k * bay; lat.plain = true; I(-0.62, 6.5, z, 12.9); I(-1.36, 6.2, z, 12.3, 0.12); lat.plain = false; lat.box(SURF.metal, 0x4d525c, -1.0, 0.03, z, 1.1, 0.06, 0.4, { r: 0.01 }); for (const x of [-1.42, -1.3]) for (const q of [-0.13, 0.13]) lat.rod(SURF.metal, 0x9aa0ab, x, 0.08, z + q, 0.02, 0.05, { seg: 6 });
      for (let y = 0; y < 6; y++) { const a = 0.4 + y * 2, b = a + 2; lat.limb(SURF.satin, 0x5a6472, [-0.7, y % 2 ? b : a, z], [-1.32, y % 2 ? a : b, z], [[0, 0.026, 0.026], [1, 0.026, 0.026]], { seg: 5 }); lat.box(SURF.metal, 0x4d525c, -1.36, a, z, 0.15, 0.2, 0.17, { r: 0.006 }); }
      if (k < bays) for (const y of [4.7, 8.5]) { lat.limb(SURF.metal, 0x767c88, [-1.38, y - 1.7, z], [-1.38, y + 1.7, z + bay], [[0, 0.013, 0.013], [1, 0.013, 0.013]], { seg: 5 }); lat.limb(SURF.metal, 0x767c88, [-1.38, y + 1.7, z], [-1.38, y - 1.7, z + bay], [[0, 0.013, 0.013], [1, 0.013, 0.013]], { seg: 5 }); }
    }
    // Two walkways for whoever changes the tiles, with a rail, a ladder between them and lamps below
    for (const y of [3.0, 7.0]) { lat.plain = true; for (let z = zN; z < zS; z += 0.16) lat.box(SURF.metal, 0x6b717c, -0.98, y, z, 0.62, 0.03, 0.022); lat.plain = false; for (const x of [-0.7, -1.27]) lat.box(SURF.satin, 0x59606b, x, y, zc, 0.04, 0.1, W, { r: 0.006 }); for (const h of [0.55, 1.05]) lat.rod(SURF.satin, 0xb8821e, -1.46, y + h, zc, 0.02, W, { axis: 'z', seg: 6 }); for (let k = 0; k <= bays * 2; k++) lat.rod(SURF.satin, 0xb8821e, -1.46, y + 0.53, zN + (k * bay) / 2, 0.017, 1.06, { seg: 5 }); }
    for (const e of [-0.2, 0.2]) lat.rod(SURF.satin, 0xb8821e, -1.56, 4.5, zS - 2 + e, 0.02, 7.4, { seg: 6 }); for (let k = 0; k < 24; k++) lat.rod(SURF.satin, 0xb8821e, -1.56, 0.95 + k * 0.31, zS - 2, 0.013, 0.4, { axis: 'z', seg: 5 });
    // Cables from the machine down into boxes at the foot
    for (let k = 0; k < bays; k++) { const z = zN + (k + 0.5) * bay; lat.box(SURF.satin, k % 2 ? 0x7d837a : 0x6d7480, -0.72, 0.62, z + 0.3, 0.3, 0.72, 0.6, { r: 0.015 }); stain(lat, (_x, y) => ({ k: y < 0.5 ? 0.72 : 1 })); lat.box(SURF.metal, 0x3a3e49, -0.875, 0.66, z + 0.48, 0.015, 0.14, 0.03); for (let q = 0; q < 3; q++) lat.limb(SURF.rubber, [0x101216, 0x1a1c22, 0x5a2a14][q], [-0.5, 2.6 + q * 0.5, z - 0.3 + q * 0.16], [-0.68, 0.95, z + 0.16 + q * 0.12], [[0, 0.018, 0.018], [0.5, 0.02, 0.02], [1, 0.018, 0.018]], { seg: 5 }); cables(lat, [-0.6, 5.2 + (k % 3), z - 0.9], [-0.6, 4.6 + ((k + 1) % 3), z + 1.4], 2, 0.4, k + 40, 0.016); }
    lat.bake();
    for (const z of [-73, -86]) { s.props.box(SURF.satin, 0x3a3e49, -1.36, 2.84, z, 0.16, 0.08, 0.5, { r: 0.015 }); head(s, 'red', bar(0.1, 0.12, 0.42), new THREE.Matrix4().makeTranslation(-1.38, 2.75, z), '#ff3a2a', 4, { x: -1.38, y: 2.77, z }, { x: 0.24, y: 0.24, z: 0.52 }, s.lamp({ x: -2.2, y: 2.8, z, color: '#ff5a3a', power: 9, range: 9 })); }
    for (const z of [-72.5, -79.5, -86.5]) s.lamp({ x: 4.4, y: 5, z, color: '#bfe2ff', power: 46, range: 17 });
    for (const [x, z, t] of [[6.4, -72.6, 0], [3.4, -78.4, 1], [8.0, -81.4, 0], [4.6, -87.4, 0], [-4.6, -71.4, 0], [-7.6, -78, 1], [-3.6, -83.6, 0], [-7.8, -89, 0], [-3.4, -64.4, 0], [6.8, -64.6, 0]] as const) vent(s, x, z, !!t);
    drum(s, 7.8, -92.6, 0x59707a); crate(s, -7.6, -67.6, 1.6, 1.2, 1.4, 0x35604f); house(s, -8.4, -94.4, Math.PI / 2, '#ff8a6a'); mast(s, -9.6, -60.4, '#ffb46a'); mast(s, 9.6, -60.4, '#9fd4ff');
    const kitsune = signs.add('屋上 立入禁止', '#ff5a3d', { size: 84 }); signs.place(s.b, mats.metal, kitsune, 0, 2.9, zc + W / 2 + 0.55, 0.9, 0, 0.14);
    way.add('vault', 0, z0 + 1.9, 0, { to: { x: 0, y: 0, z: z0 - WAY - 6 } });
  }
  // ---- The glass garden
  {
    const s = roofs, [z1, z0] = PLACE.garden;
    roof(s, -HALF, HALF, z1, z0, 2, { S: 5, N: 5 }, 0x7a7390, [], slate);
    for (const e of [-1, 1]) edge(s, 'z', e * (HALF - 0.2), z0, z1); edge(s, 'x', z1 - 0.2, -HALF, HALF, [], 0.4); edge(s, 'x', z0 + 0.2, -HALF, HALF, [[-2.4, 2.4]]);
    for (const [x, z] of [[-6.4, -123.4], [6.4, -127.4], [-6.4, -138], [6.4, -141.4]]) { planter(s.props, x, z, Math.round(x * 3 - z), (g) => s.b.put(foliageMaterial(), g)); s.add(x, 0, z, 3.6, 0.9, 3.6); s.lamp({ x, y: 2.6, z, color: '#a45cff', power: 30, range: 12 }); }
    // Glass houses: frames stand in the way, panes stop neither shots nor sight
    const glass = (x: number, z: number, w: number, turned: boolean) => {
      const [dx, dz] = turned ? [0, 1] : [1, 0], n = Math.round(w / 1.5);
      const g = s.props, bay = w / n, IRON = 0x3a4048;
      const bx = (surf: typeof CAST, c: THREE.ColorRepresentation, u: number, y: number, l: number, h: number, d: number, r = 0.008) => g.box(surf, c, x + dx * u, y, z + dz * u, turned ? d : l, h, turned ? l : d, { r });
      bx(CAST, 0x7d828d, 0, 0.06, w, 0.12, 0.12, 0.015); for (const y of [1.5, 3.03]) bx(SURF.satin, IRON, 0, y, w, y > 2 ? 0.08 : 0.045, y > 2 ? 0.1 : 0.06); s.b.box(mats.glow, x, 2.975, z, turned ? 0.03 : w - 0.1, 0.02, turned ? w - 0.1 : 0.03, { color: hdr('#a45cff', 2.4) });
      for (let i = 0; i <= n; i++) { const u = (i / n - 0.5) * w; bx(SURF.satin, IRON, u, 1.55, 0.055, 2.9, 0.08); bx(SURF.metal, 0x59606b, u, 0.16, 0.14, 0.05, 0.14); for (const y of [0.3, 1.38, 1.62, 2.85]) bx(SURF.metal, 0x767c88, u, y, 0.085, 0.03, 0.095, 0.004); }
      // Each pane is its own mesh and its own solid box, so a shot opens that bay and no other
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) / n - 0.5) * w, px = x + dx * u, pz = z + dz * u, wall = s.add(px, 0, pz, turned ? 0.12 : bay, 3.1, turned ? bay : 0.12, { bulletproof: false, kind: 'glass' });
        s.many('pane', bar(1, 1, 1), pane, new THREE.Matrix4().makeTranslation(px, 1.55, pz).scale(new THREE.Vector3(turned ? 0.024 : bay - 0.05, 2.8, turned ? bay - 0.05 : 0.024)), 0xd8c8ff, (mesh, index) => { breakables.add({ kind: 'pane', at: { x: px, y: 1.55, z: pz }, size: { x: turned ? 0.03 : bay, y: 2.8, z: turned ? bay : 0.03 }, hits: 3, mesh, index, box: wall, color: '#d8c8ff' }); });
      }
      g.bake({ ground: true });
    };
    glass(0, -126, 6, false); glass(-3, -131.5, 5, true); glass(3, -133, 6, true); glass(-7.6, -131, 5, false); glass(7.6, -134.4, 5, false); glass(0, -143.6, 6, false); vent(s, -4.2, -120); vent(s, 4.2, -120);
    shield(s, 0.6, -122.6); shield(s, -1.0, -129); shield(s, 6.6, -131.8); shield(s, -6.8, -133.4); shield(s, 0, -137.6); shield(s, -5.4, -145.4); shield(s, 5.2, -146.6); shield(s, 7.4, -120.6);
    const plant = (x: number, z: number, seed: number) => { 
      const q = seeded(seed), g = s.props, tall = 0.7 + q() * 0.7, warm = [[0x2c6a52, 0x1f5a4a, 0x3f8a5a], [0x5a2f88, 0x3b2f78, 0x2c6a52], [0x7a3aa0, 0x36704c, 0x2a5a48]][seed % 3];
      g.box(CAST, 0x6d727d, x, 0.2, z, 1.26, 0.4, 1.26, { r: 0.03 }); stain(g, (_x, y) => ({ k: y < 0.2 ? 0.66 : 1, mix: 0x2f4a34, by: y < 0.2 ? 0.35 : 0 })); g.box(CAST, 0x858a95, x, 0.41, z, 1.3, 0.05, 1.3, { r: 0.015 }); { const m = DETAIL.lite ? 5 : 12, soil = grid(Array.from({ length: m + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j): [number, number, number] => { const u = i / m, v = j / m, rim = Math.min(1, Math.min(u, 1 - u, v, 1 - v) * 5); return [(u - 0.5) * 1.14, rim * (0.035 + 0.035 * q()) , (v - 0.5) * 1.14]; }))); g.add(outward(soil, [0, -5, 0]), SURF.rock, 0x33241a, { x, y: 0.437, z }, 70); stain(g, (px, _y, pz) => ({ k: 0.7 + 0.5 * Math.abs(Math.sin(px * 31) * Math.sin(pz * 27)) })); }
      // One tall thing in the middle, ferns round it, herbs between them, and ivy over the rim
      const f = new Foliage(); if (seed % 3) leaves(g, x, 0.43, z, 13, tall, q, warm); else f.fern(x, 0.43, z, 13, tall * 1.05, q, 0xe4ffe0);
      for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.6 + q() * 0.4; f.fern(x + Math.cos(a) * 0.36, 0.42, z + Math.sin(a) * 0.36, 8, 0.36 + q() * 0.22, q, [0xffffff, 0xe0d8ff, 0xd0ffe4][(seed + k) % 3]); }
      for (let k = 0; k < 7; k++) { const a = q() * 6.283, d = 0.3 + q() * 0.22; f.herb(x + Math.cos(a) * d, 0.42, z + Math.sin(a) * d, 0.34 + q() * 0.3, q, 0xffffff); }
      for (let k = 0; k < 13; k++) { const side = k % 4, a = (side * Math.PI) / 2, u = (q() - 0.5) * 1.1, c = Math.cos(a), t = Math.sin(a); f.ivy(x + c * 0.64 - t * u, 0.45, z + t * 0.64 + c * u, 0.18 + q() * 0.26, a, q, k % 3 ? 0xffffff : 0xd8c8ff); }
      s.b.put(foliageMaterial(), f.done());
      for (let k = 0; k < 5; k++) { const a = q() * 6.283, d = q() * 0.4, h = tall * (0.8 + q() * 0.6), fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d; g.limb(SURF.cloth, 0x3a6a4a, [fx * 0.4 + x * 0.6, 0.43, fz * 0.4 + z * 0.6], [fx, 0.43 + h, fz], [[0, 0.008, 0.008], [1, 0.004, 0.004]], { seg: 4 }); for (let m = 0; m < 5; m++) { const b = (m / 5) * 6.283 + a; g.ball(SURF.cloth, 0xc79aff, fx + Math.cos(b) * 0.035, 0.44 + h, fz + Math.sin(b) * 0.035, 0.034, 0.014, 0.034, 6); } g.ball(SURF.glow, hdr('#e0b8ff', 1.8), fx, 0.455 + h, fz, 0.014, 0.014, 0.014, 6); }
      for (const e of [-1, 1]) g.rod(SURF.rubber, 0x15161a, x + e * 0.48, 0.45, z, 0.012, 1.1, { axis: 'z', seg: 5 }); g.bake({ ground: true }); s.add(x, 0, z, 1.3, 0.44, 1.3); };
    [[-1.4, -132.6], [1.6, -130.8], [0, -135.4], [9.2, -137.2], [-9.4, -128], [-9.4, -142.8], [9.4, -122.6], [-8.6, -118.4]].forEach(([x, z], i) => plant(x, z, i + 3));
    for (const [x, z] of [[-9.8, -115.4], [9.8, -115.4], [-9.8, -148.6], [9.8, -148.6]]) mast(s, x, z, '#a45cff', 44); s.lamp({ x: 0, y: 2.8, z: -131, color: '#c08aff', power: 26, range: 12 });
    // Wires from mast to mast with vines and small lamps on them: a roof of light over the middle, well above anybody's head
    { const g = s.fine, q = seeded(31), vines = new Foliage(), at = [[-9.8, -115.4], [9.8, -122], [-9.8, -129], [9.8, -136], [-9.8, -142], [9.8, -148.6]]; for (const [x, z] of at.slice(1, 5)) { g.rod(SURF.satin, 0x3a4048, x, 2.4, z, 0.045, 4.8, { seg: 8 }); g.box(CAST, 0x7d828d, x, 0.06, z, 0.3, 0.12, 0.3, { r: 0.015 }); }
      for (let i = 0; i < 5; i++) { const [a, b] = [at[i], at[i + 1]], y = 4.7; cables(g, [a[0], y - (i ? 0 : 0.5), a[1]], [b[0], y - (i === 4 ? 0.5 : 0), b[1]], 1, 0.55, i + 60, 0.009); for (let k = 1; k < 14; k++) { const t = k / 14, px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t, py = y - 0.55 * 4 * t * (1 - t) - 0.1; if (k % 2) g.ball(SURF.glow, hdr(k % 4 === 1 ? '#c08aff' : '#8ad0ff', 2.6), px, py - 0.05, pz, 0.028, 0.038, 0.028, 6); else for (let m = 0; m < 3; m++) vines.ivy(px + (q() - 0.5) * 0.3, py + 0.1, pz + (q() - 0.5) * 0.3, 0.45 + q() * 0.75, q() * 6.283, q, m ? 0xffffff : 0xd8c8ff, 0.01); } } s.b.put(foliageMaterial(), vines.done()); g.bake(); }
    toBarge.add('vault', 0, z0 + 1.9, 0, { to: { x: 0, y: 0, z: PLACE.barge[0] - 6 }, sure: true });
    neighbours(s, -6, -205);
  }

  // ---- 4. The rubbish barge ---------------------------------------------------
  const offBarge = barge.field(false);
  {
    const s = barge, [z1, z0] = PLACE.barge, zc = (z0 + z1) / 2, len = z1 - z0, W = 4.5;
    s.b.box(plate, 0, -0.16, zc, W * 2, 0.16, len); s.add(0, -1.4, zc, W * 2, 1.4, len, { kind: 'metal' }); s.floor(-W, W, z0, z1);
    s.b.box(mats.sheet, 0, -1.7, zc, W * 2 + 0.3, 1.5, len + 0.3, { color: 0x8a5426 }); s.b.box(mats.sheet, 0, -2.6, zc, W * 2 - 1.4, 0.95, len - 2, { color: 0x4a3a30 }); s.b.box(mats.metal, 0, -0.3, zc, W * 2 + 0.55, 0.22, len + 0.5, { color: 0x3a3e48 });
    for (const e of [-1, 1]) {
      edge(s, 'z', e * (W - 0.12), z0, z1, [[zc - 2.6, zc + 2.6]], 0.6, false, true);
      for (let i = 0; i < 11; i++) s.b.box(mats.matte, e * (W - 0.14), 0, zc - 2.5 + i * 0.5, 0.26, 0.016, 0.5, { color: i % 2 ? 0x15161a : 0xe0a020 }); s.b.box(mats.glow, e * (W + 0.29), -0.24, zc, 0.03, 0.08, len, { color: hdr('#ff8a2a', 2.4) });
      for (const z of [zc - 9.5, zc, zc + 9.5]) { // Lift engines
        s.props.box(SURF.metal, 0x4a4f5a, e * 5.3, -1.1, z, 1.6, 0.4, 0.9, { r: 0.08 }); s.props.rod(SURF.satin, 0x6a4a2c, e * 6.6, -1.1, z, 1.15, 1.3, { seg: 26, top: 1.0 }); s.props.rod(SURF.metal, 0x2a2e37, e * 6.6, -0.42, z, 0.98, 0.12, { seg: 26 }); s.props.rod(SURF.rubber, 0x08090b, e * 6.6, -0.35, z, 0.82, 0.03, { seg: 24 }); for (let i = 0; i < 4; i++) s.props.box(SURF.metal, 0x59606c, e * 6.6, -0.33, z, 1.6, 0.02, 0.12, { ry: i * 0.785 }); s.props.rod(SURF.glow, hdr('#ffb46a', 2.8), e * 6.6, -1.78, z, 0.8, 0.04, { seg: 24 }); s.props.bake(); s.lamp({ x: e * 6.4, y: -2.6, z, color: '#ff9a4a', power: 9, range: 9 });
      }
    }
    edge(s, 'x', z1 - 0.12, -W, W, [], 0.4, false, true); edge(s, 'x', z0 + 0.12, -W, W, [[-2.1, 2.1]], 0.6, false, true);
    { // Hull ribs, old tyres as fenders, rings and hatches in the deck, rope left in the corners
      const g = s.props; for (const e of [-1, 1]) for (let z = z0 + 1; z < z1; z += 2) { g.box(SURF.satin, 0x6f4420, e * (W + 0.2), -0.98, z, 0.12, 1.36, 0.16, { r: 0.015 }); stain(g, (_x, y) => ({ k: y < -1 ? 0.6 : 1 })); } for (const e of [-1, 1]) for (const z of [zc - 12, zc - 6, zc - 3.4, zc + 3.4, zc + 6, zc + 12]) { g.add(new THREE.TorusGeometry(0.34, 0.12, 8, 20).rotateY(Math.PI / 2), SURF.rubber, 0x17181b, { x: e * (W + 0.36), y: -0.95, z }); g.limb(SURF.cloth, 0x6b5a3a, [e * (W + 0.36), -0.6, z], [e * (W + 0.2), -0.1, z], [[0, 0.018, 0.018], [1, 0.018, 0.018]], { seg: 5 }); }
      for (const x of [-3.4, -1.2, 1.2, 3.4]) for (let z = z0 + 3; z < z1 - 2; z += 4.4) { g.rod(SURF.rubber, 0x101216, x, 0.004, z, 0.1, 0.008, { seg: 14 }); g.add(new THREE.TorusGeometry(0.065, 0.013, 5, 14).rotateX(Math.PI / 2), SURF.metal, 0x9aa0ab, { x: x + 0.02, y: 0.014, z, ry: z }); }
      for (const [x, z] of [[1.4, zc + 9.4], [-1.4, zc - 9.2]]) { g.box(SURF.metal, 0x565c68, x, 0.008, z, 1.5, 0.016, 1.1, { r: 0.004 }); for (const e of [-1, 1]) for (const f of [-1, 0, 1]) g.rod(SURF.metal, 0x9aa0ab, x + e * 0.68, 0.02, z + f * 0.46, 0.018, 0.01, { seg: 6 }); g.box(SURF.metal, 0x2a2d33, x, 0.018, z + 0.3, 0.26, 0.006, 0.09); for (const e of [-0.5, 0.5]) g.rod(SURF.metal, 0x8a909b, x + e, 0.02, z - 0.55, 0.018, 0.2, { axis: 'x', seg: 6 }); }
      for (const [x, z] of [[-4.05, zc + 9], [4.05, zc - 9.6]]) for (let k = 0; k < 4; k++) g.add(new THREE.TorusGeometry(0.2 - (k % 2) * 0.05, 0.03, 6, 20).rotateX(Math.PI / 2), SURF.cloth, k % 2 ? 0x8a7a56 : 0x786a4a, { x, y: 0.03 + k * 0.045, z, ry: k });
      g.bake({ ground: true }); }
    const bale = (x: number, z: number, w: number, h: number, d: number, seed: number) => { bales(s.props, x, z, w, h, d, seed); s.add(x, 0, z, w, h, d, { kind: 'soft' }); };
    bale(-2.7, zc + 6.2, 2.1, 1.2, 1.05, 3); bale(2.5, zc + 4.3, 2.1, 1.2, 1.05, 8); bale(0.1, zc - 0.2, 1.05, 1.2, 2.1, 5); bale(-2.6, zc - 4.6, 2.1, 1.2, 1.05, 11); bale(2.6, zc - 6.8, 2.1, 1.2, 1.05, 14); crate(s, 3.3, zc - 1.2, 1.3, 2.0, 2.2, 0x2f4d6a, 'container'); crate(s, -3.4, zc + 1.6, 1.3, 2.0, 2.0, 0x8a3a2a, 'container');
    for (const x of [-4.1, 4.1]) for (const z of [z0 + 0.6, z1 - 0.6]) { const g = s.props; g.rod(SURF.satin, 0x5a606b, x, 1.6, z, 0.055, 3.2, { top: 0.045, seg: 10 }); g.box(SURF.metal, 0x4d525c, x, 0.02, z, 0.26, 0.04, 0.26, { r: 0.006 }); g.box(SURF.satin, 0x3a3e49, x, 3.37, z, 0.3, 0.05, 0.3, { r: 0.015 }); for (const a of [-0.12, 0.12]) for (const c of [-0.12, 0.12]) g.rod(SURF.metal, 0x6b717c, x + a, 3.27, z + c, 0.008, 0.18, { seg: 4 }); g.bake({ ground: true }); s.add(x, 0, z, 0.2, 3.3, 0.2, { kind: 'metal' }); head(s, 'deck', bar(0.18, 0.15, 0.18), new THREE.Matrix4().makeTranslation(x, 3.27, z), '#ffb020', 4.5, { x, y: 3.27, z }, { x: 0.32, y: 0.3, z: 0.32 }, s.lamp({ x: x * 0.7, y: 2.9, z, color: '#ffa04a', power: 48, range: 15 })); }
    signs.place(s.b, mats.metal, signs.add('燃えるゴミ', '#ffcf5e', { size: 80, frame: false }), 0, -1.0, z1 + 0.28, 0.9, 0, 0.08);
    offBarge.add('vault', 0, z0 + 1.9, 0, { to: { x: 0, y: 0, z: z0 - WAY - 6 } });
  }

  // ---- 5. The helipad ----------------------------------------------------------
  const leaps = heli.field(), offPad = heli.field(false);
  {
    const s = heli, [z1, z0] = PLACE.pad, zc = (z0 + z1) / 2, W = 20;
    roof(s, -W, W, z1, z0, 1, { S: 5, N: 5 }, 0x808aa6);
    for (const e of [-1, 1]) edge(s, 'z', e * (W - 0.2), z0, z1); edge(s, 'x', z1 - 0.2, -W, W, [], 0.4); edge(s, 'x', z0 + 0.2, -W, W, [[-2.4, 2.4]]);
    // A steel deck laid on the roof, and on it paint that skids and rain have worn
    const g = s.props, R = 8.1, disc = new THREE.CircleGeometry(R, 72).rotateX(-Math.PI / 2); s.b.geo(plate, disc, 0, 0.012, zc, { color: 0xffffff }); g.add(new THREE.TorusGeometry(R, 0.035, 5, 96).rotateX(Math.PI / 2), SURF.metal, 0x8a909b, { y: 0.012, z: zc });
    const [sheet, c] = canvas(1024, 1024), q = seeded(90), U = 1024 / 16, arc = (rad: number, wide: number, color: string, a = 0, b = 7) => { c.strokeStyle = color; c.lineWidth = wide * U; c.beginPath(); c.arc(512, 512, rad * U, a, b); c.stroke(); };
    arc(6.9, 0.42, '#e4e6ea'); for (let k = 0; k < 12; k++) arc(5.5, 0.24, '#f0b41c', (k / 12) * 6.283 + 0.05, ((k + 1) / 12) * 6.283 - 0.05); c.fillStyle = '#e4e6ea'; for (const x of [-1.6, 1.6]) c.fillRect(512 + (x - 0.38) * U, 512 - 2.5 * U, 0.76 * U, 5 * U); c.fillRect(512 - 1.6 * U, 512 - 0.38 * U, 3.2 * U, 0.76 * U);
    c.font = "700 58px 'Chakra Petch', sans-serif"; c.textAlign = 'center'; c.fillText('5.0 t', 512, 512 + 4.35 * U); c.fillText('27', 512, 512 - 3.65 * U); for (let k = 0; k < 4; k++) { c.save(); c.translate(512, 512); c.rotate((k * Math.PI) / 2 + 0.785); c.beginPath(); c.moveTo(-0.45 * U, -7.5 * U); c.lineTo(0.45 * U, -7.5 * U); c.lineTo(0, -6.95 * U); c.fillStyle = '#f0b41c'; c.fill(); c.restore(); }
    c.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 2600; k++) { const big = q() < 0.06; c.fillStyle = `rgba(0,0,0,${0.15 + q() * 0.5})`; c.beginPath(); c.ellipse(q() * 1024, q() * 1024, big ? 8 + q() * 26 : 1 + q() * 4, big ? 3 + q() * 8 : 1 + q() * 3, q() * 3, 0, 7); c.fill(); }
    c.globalCompositeOperation = 'source-over'; c.lineCap = 'round'; for (let k = 0; k < 16; k++) { c.strokeStyle = `rgba(8,9,11,${0.18 + q() * 0.3})`; c.lineWidth = 5 + q() * 6; const x = 512 + (q() - 0.5) * 420, y = 512 + (q() - 0.5) * 420, a = 1.57 + (q() - 0.5) * 0.7, l = 60 + q() * 170; for (const o of [-14, 14]) { c.beginPath(); c.moveTo(x + o, y); c.lineTo(x + o + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } }
    const map = new THREE.CanvasTexture(sheet); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const marks = new THREE.Mesh(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, transparent: true, opacity: 0.86, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); marks.position.set(0, 0.018, zc); marks.renderOrder = 1; s.group.add(marks);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283, x = Math.cos(a) * 7.6, z = zc + Math.sin(a) * 7.6; g.rod(SURF.metal, 0x59606b, x, 0.025, z, 0.17, 0.03, { top: 0.14, seg: 16 }); g.ball(SURF.glow, hdr(i % 5 ? '#4dff9d' : '#ffffff', 2.4), x, 0.035, z, 0.085, 0.035, 0.085, 10); for (let k = 0; k < 4; k++) g.rod(SURF.metal, 0xa3a8b2, x + Math.cos(k * 1.571 + 0.785) * 0.135, 0.042, z + Math.sin(k * 1.571 + 0.785) * 0.135, 0.013, 0.008, { seg: 6 }); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39, x = Math.cos(a) * 4.3, z = zc + Math.sin(a) * 4.3; g.rod(SURF.rubber, 0x0b0c0f, x, 0.018, z, 0.13, 0.008, { seg: 16 }); g.add(new THREE.TorusGeometry(0.13, 0.012, 4, 18).rotateX(Math.PI / 2), SURF.metal, 0x767c88, { x, y: 0.02, z }); g.box(SURF.metal, 0xa3a8b2, x, 0.026, z, 0.24, 0.014, 0.03, { ry: a, r: 0.004 }); g.add(new THREE.TorusGeometry(0.05, 0.01, 4, 12).rotateX(Math.PI / 2), SURF.metal, 0xb9bec6, { x: x + 0.03, y: 0.034, z }); }
    // Net outside the wall for anything that rolls, fire boxes on the inside of it, and a windsock on the stair house
    for (const e of [-1, 1]) { for (let z = z0 + 0.4; z < z1; z += 2.45) s.far.geo(mats.concrete, new THREE.BoxGeometry(1.7, 0.05, 0.05), e * (W + 0.95), -0.02, z, { rz: e * 0.2, color: 0x8a909b }); for (let k = 0; k < 7; k++) s.far.box(mats.concrete, e * (W + 0.3 + k * 0.24), -0.16 + k * 0.05, zc, 0.012, 0.012, z1 - z0, { color: 0x6b717c }); for (let z = z0 + 0.4; z < z1; z += 0.35) s.far.geo(mats.concrete, new THREE.BoxGeometry(1.6, 0.01, 0.01), e * (W + 0.95), -0.02, z, { rz: e * 0.2, color: 0x6b717c }); }
    for (const [e, z] of [[-1, zc + 5.4], [1, zc - 4.6]]) { g.box(SURF.paint, 0xa8221e, e * (W - 0.53), 0.42, z, 0.22, 0.78, 0.7, { r: 0.02 }); stain(g, (_x, y) => ({ k: y < 0.3 ? 0.72 : 1 })); g.box(SURF.satin, 0xe4e6ea, e * (W - 0.643), 0.58, z, 0.006, 0.16, 0.42); g.box(SURF.metal, 0x9aa0ab, e * (W - 0.65), 0.42, z + 0.28, 0.02, 0.12, 0.03, { r: 0.004 }); }
    { const x = 12.8, z = zc + 12.4; g.rod(SURF.satin, 0xd8dade, x, 4.5, z, 0.035, 3.3, { seg: 8 }); g.add(new THREE.TorusGeometry(0.3, 0.018, 6, 20).rotateY(Math.PI / 2), SURF.metal, 0x9aa0ab, { x: x + 0.12, y: 6.0, z }); let a = [x + 0.12, 6.0, z] as [number, number, number], rad = 0.3; for (let k = 0; k < 5; k++) { const b = [a[0] + 0.42, a[1] - 0.05 - k * 0.035, a[2] + 0.12] as [number, number, number], n = rad * 0.86; g.limb(SURF.cloth, k % 2 ? 0xe4e6ea : 0xe0601c, a, b, [[0, rad, rad], [0.5, (rad + n) / 2 + 0.012, (rad + n) / 2 - 0.01], [1, n, n]], { seg: 14 }); a = b; rad = n; } g.box(SURF.glow, hdr('#ffd9a0', 3), x, 6.35, z, 0.1, 0.05, 0.1); }
    g.bake({ ground: true });
    // Cover at every side of the ring: the gunship comes from all of them
    vent(s, -10.6, zc + 1.6, true); vent(s, 10.6, zc - 1.6, true); vent(s, 0.4, zc + 9.6); vent(s, -0.6, zc - 9.8); drum(s, -14.4, zc + 9.4, 0x59707a); drum(s, 14.6, zc - 9.2, 0x7b5a44); house(s, 13.8, zc + 11.6, Math.PI); house(s, -13.8, zc - 12.4, 0);
    for (const [x, z, t] of [[-5.6, 5.8, 1], [5.8, -5.4, 1], [6.2, 6.4, 0], [-6.4, -6.2, 0], [-16.6, -2, 0], [16.4, 2.4, 0], [-6.6, 14.6, 0], [7, -14.8, 0]] as const) shield(s, x, zc + z, !!t);
    crate(s, 0.8, zc - 0.4, 1.8, 1.15, 1.6, 0xaab2c2); crate(s, -1.6, zc + 0.8, 1.4, 1.1, 1.4, 0x3a5a86);
    for (const [x, z] of [[-18.4, 18], [18.4, 18], [-18.4, -18], [18.4, -18]]) mast(s, x, zc + z, '#cfe4ff', 60); s.lamp({ x: 0, y: 1.6, z: zc + 4, color: '#7dffb8', power: 12, range: 11 });
    leaps.add('leap', -10.4, zc + 7.2); leaps.add('leap', 10.4, zc - 7.2); leaps.add('leap', -4, zc - 13.6); leaps.add('leap', 4.6, zc + 13.4);
    offPad.add('vault', 0, z0 + 1.9, 0, { to: { x: 0, y: 0, z: z0 - WAY - 6 } });
    s.screen(-44, 8, zc - 4, 28, 14, Math.PI / 2, 6.2); s.b.box(mats.metal, -44.4, -60, zc - 4, 0.7, 75.4, 28.6, { color: 0x1b1d25 });
  }

  // ---- 6. The last roof, and the line below it -----------------------------------
  const onTrain = last.field(); let stationLamps!: Beacons;
  {
    const s = last, [z1, z0] = PLACE.last, W = 9;
    roof(s, -W, W, z1, z0, 0, { S: 5, N: 5 }, 0x8f8a86);
    for (const e of [-1, 1]) edge(s, 'z', e * (W - 0.2), z0, z1); edge(s, 'x', z1 - 0.2, -W, W, [], 0.4); edge(s, 'x', z0 + 0.2, -W, W, [[-2.4, 2.4]]);
    house(s, -6.6, -272.4, Math.PI / 2, '#ff8a6a'); drum(s, 6.2, -276.4, 0x6a7280); vent(s, 0.8, -272.6); vent(s, -4.6, -280.6); vent(s, 4.4, -285.4); vent(s, -1.4, -290.4, true); vent(s, 5.8, -293.8, true); drum(s, -6.0, -296.4, 0x7b5a44); vent(s, 0.6, -300.4);
    mast(s, 7.8, -266, '#ffb46a'); mast(s, -7.8, -286.6, '#9fd4ff'); mast(s, 7.8, -302.4, '#ffb46a');
    const board = signs.add('夜行 NIGHTLINE', '#ffd257', { size: 110 }); signs.place(s.b, mats.metal, board, 0, 5.2, z0 + 0.6, 1.7, 0, 0.24); for (const x of [-4.6, 4.6]) { s.b.box(mats.metal, x, 0, z0 + 0.6, 0.16, 6, 0.16, { color: 0x353842 }); s.add(x, 0, z0 + 0.6, 0.2, 6, 0.2, { kind: 'metal' }); } s.lamp({ x: 0, y: 4.2, z: z0 + 3, color: '#ffd257', power: 18, range: 11 });
    onTrain.add('vault', 0, z0 + 1.9, 0, { to: { x: 0, y: TRAIN_TOP, z: TRAIN_Z }, sure: true });
    neighbours(s, -210, -306);
    // Beyond the line: the station quarter, tall and bright
    const lit: Masts = [], q2 = seeded(610);
    for (const [x, w, h, st] of [[-46, 26, 34, 2], [-16, 22, 52, 0], [12, 24, 40, 1], [42, 26, 60, 3], [72, 22, 38, 2], [-76, 24, 58, 1]] as const) { const tint = pick(r, tints); r(); s.far.box(mats.facades[st], x, -FLOOR * 28, TRAIN_Z - 52, w, FLOOR * 26, 24, { color: tint }); farTower(s.b, mats, x, -FLOOR * 2, TRAIN_Z - 52, w, 24, h + FLOOR * 2, Math.abs(x) * 7 + st, tint, lit); }
    for (const [x, w, h, z] of [[-31, 14, 74, -86], [28, 16, 88, -92], [57, 14, 72, -84], [-62, 18, 84, -90], [-2, 13, 70, -88]] as const) farTower(s.far, mats, x, -FLOOR * 20, TRAIN_Z + z, w, 16, h + FLOOR * 20, Math.abs(x) * 5 + 9, pick(q2, tints), lit);
    stationLamps = new Beacons(lit); s.group.add(stationLamps.object);
    s.screen(-16, 20, TRAIN_Z - 39.8, 12, 24, 0, 3.7); s.screen(12, 14, TRAIN_Z - 39.8, 20, 10, 0, 1.0); s.screen(42, 22, TRAIN_Z - 39.8, 20, 10, 0, 2.4);
  }
  const under = TRAIN_TOP - 3.6;
  train.b.box(mats.concrete, 0, under - 1.5, TRAIN_Z, 560, 1.3, 7, { color: 0x7a808d }); for (const e of [-1, 1]) { train.b.box(mats.concrete, 0, under - 0.2, TRAIN_Z + e * 3.4, 560, 0.8, 0.3, { color: 0x9aa0ac }); train.b.box(mats.glow, 0, under - 0.9, TRAIN_Z + e * 3.53, 560, 0.08, 0.05, { color: hdr('#ffcf5e', 2) }); train.b.box(mats.metal, 0, under - 0.2, TRAIN_Z + e * 0.8, 560, 0.16, 0.1, { color: 0x8b919d }); }
  train.add(0, TRAIN_TOP - 3.4, TRAIN_Z, 400, 3.4, 4.8, { kind: 'metal' });
  /** Once aboard, nobody walks off the roof while the mission ends. */
  const rails = [-1, 1].map((e) => world.add(0, TRAIN_TOP, TRAIN_Z + e * 2.5, 400, 4, 0.2, { bulletproof: false })); for (const b of rails) b.enabled = false;
  /** `near` has what is seen from the roof opposite and from the train itself; the others keep only shape and light. */
  const carriage = (near: boolean) => {
    // The Nightline from above: dark green, warm windows with people behind them, a walkway along the roof. Flat where anybody lands, rounded off outside that
    const c = new Sculpt(); c.plain = true; const y = TRAIN_TOP, G = 0x24443f, n = DETAIL.lite || !near ? 4 : 9, half: [number, number][] = [[0, y - 0.03], [1.62, y - 0.035]]; for (let i = 0; i <= n; i++) { const a = (i / n) * 1.5; half.push([1.66 + Math.sin(a) * 0.64, y - 0.56 + Math.cos(a) * 0.52]); } half.push([2.32, y - 0.9], [2.32, y - 3.1], [2.2, y - 3.24]);
    const ring = [...half.map(([z, h]) => [-z, h]).reverse().slice(0, -1), ...half] as [number, number][], shell = grid([-11.1, 11.1].map((x) => ring.map(([z, h]): [number, number, number] => [x, h, z])), { ring: true, caps: true });
    c.add(outward(shell, [0, y - 1.8, 0]), SURF.paint, G, {}, 30); stain(c, (_x, h) => ({ k: h < y - 2.7 ? 0.6 : h > y - 0.5 ? 0.82 : 1, mix: 0x3a3f49, by: h > y - 0.5 ? 0.45 : 0 }));
    if (near) for (let i = 0; i < 12; i++) for (const e of [-1, 1]) c.box(SURF.satin, 0x1d2c2c, -10.1 + i * 1.836, y - 0.024, e * 1.08, 0.05, 0.03, 1.1); // Ribs across the roof
    c.box(SURF.metal, 0x59606c, 0, y - 0.03, 0, 21, 0.06, 1.1); if (near) for (let i = 0; i < 26; i++) c.box(SURF.metal, 0x353a44, -10.2 + i * 0.82, y + 0.004, 0, 0.05, 0.012, 1.0); for (const e of [-1, 1]) c.box(SURF.satin, 0xb8921e, 0, y + 0.006, e * 0.53, 21, 0.014, 0.05);
    for (const e of [-1, 1]) {
      c.box(SURF.paint, 0x7a2028, 0, y - 2.5, e * 2.33, 22, 0.24, 0.04); for (const h of [-0.72, -1.98]) c.box(SURF.chrome, 0xb8a27c, 0, y + h, e * 2.33, 21.9, 0.035, 0.03); c.box(SURF.glow, hdr('#ffcf5e', 2), 0, y - 0.5, e * 2.31, 21.4, 0.04, 0.04);
      for (let i = 0; i < 8; i++) { // A window: lamp-lit wall, luggage rack, seat backs, now and then a head, a blind half down
        const x = -9.6 + i * 2.75, z = e * 2.325, k = (i * 7 + (e > 0 ? 3 : 0)) % 5; c.box(SURF.glow, hdr('#ffc27a', 1.35), x, y - 1.35, z, 2.0, 1.0, 0.02);
        if (!near) { for (const q of [-0.52, 0.5]) c.box(SURF.cloth, i % 2 ? 0x5f1f28 : 0x2c4560, x + q, y - 1.68, z + e * 0.008, 0.62, 0.36, 0.02); if (k < 3) c.box(SURF.cloth, 0x191210, x + (k - 1) * 0.5, y - 1.6, z + e * 0.012, 0.34, 0.5, 0.02); if (k === 4) c.box(SURF.cloth, 0xa9987a, x, y - 1.05, z + e * 0.012, 1.98, 0.4, 0.02); continue; } // The same dark shapes, or the change shows
        c.box(SURF.glow, hdr('#fff0cc', 2.2), x, y - 0.94, z + e * 0.006, 1.7, 0.05, 0.02); c.box(WALNUT, 0x5a3420, x, y - 1.12, z + e * 0.008, 2.0, 0.035, 0.02); if (k !== 1) c.box(SURF.cloth, 0x33241d, x - 0.4 + k * 0.2, y - 1.05, z + e * 0.008, 0.5, 0.13, 0.02);
        for (const q of [-0.52, 0.5]) c.box(SURF.cloth, i % 2 ? 0x5f1f28 : 0x2c4560, x + q, y - 1.68, z + e * 0.008, 0.62, 0.36, 0.02); if (k < 3) { c.ball(SURF.cloth, 0x140e0c, x + (k - 1) * 0.5, y - 1.42, z, 0.1, 0.13, 0.03, 10); c.ball(SURF.cloth, 0x191210, x + (k - 1) * 0.5, y - 1.72, z, 0.24, 0.2, 0.03, 10); } if (k === 4) c.box(SURF.cloth, 0xa9987a, x, y - 1.05, z + e * 0.012, 1.98, 0.4, 0.02);
        for (const q of [-1.03, 1.03]) c.box(SURF.chrome, 0xb8a27c, x + q, y - 1.35, z + e * 0.012, 0.06, 1.12, 0.05); for (const h of [-0.82, -1.88]) c.box(SURF.chrome, 0xb8a27c, x, y + h, z + e * 0.012, 2.1, 0.06, 0.05);
      }
      for (let i = 0; i < 3; i++) { // Air plant along the edge of the roof: rounded housings with louvres and a fan
        const x = -7 + i * 7, z = e * 1.36; if (!near) { c.box(SURF.satin, 0x6d737f, x, y + 0.16, z, 2.6, 0.36, 0.86); continue; } c.add(bevelBox(2.6, 0.36, 0.86, 0.12), SURF.satin, 0x6d737f, { x, y: y + 0.16, z }); for (let q = 0; q < 5; q++) c.box(SURF.rubber, 0x15171b, x - 1.0 + q * 0.16, y + 0.17, z + e * 0.432, 0.09, 0.18, 0.01); c.rod(SURF.rubber, 0x0c0d10, x + 0.55, y + 0.343, z, 0.31, 0.012, { seg: 20 }); c.rod(SURF.metal, 0x8a909b, x + 0.55, y + 0.35, z, 0.07, 0.012, { seg: 10 }); for (let q = 0; q < 3; q++) c.box(SURF.metal, 0x8a909b, x + 0.55, y + 0.352, z, 0.6, 0.008, 0.012, { ry: (q * Math.PI) / 3 });
        if (i < 2) { c.rod(SURF.satin, 0x59606c, x + 3.5, y + 0.03, e * 1.36, 0.17, 0.12, { seg: 16 }); c.rod(SURF.satin, 0x6d737f, x + 3.5, y + 0.12, e * 1.36, 0.24, 0.07, { top: 0.1, seg: 16 }); }
      }
    }
    c.box(SURF.rubber, 0x15171b, 11.6, y - 1.8, 0, 1.4, 2.5, 2.6); if (near) for (let q = 0; q < 6; q++) c.box(SURF.rubber, 0x24272d, 11.2 + q * 0.17, y - 1.8, 0, 0.06, 2.62, 2.74); // Bellows between two carriages
    for (const x of [-7.6, 7.6]) { c.box(SURF.metal, 0x23262d, x, y - 3.35, 0, 4.2, 0.4, 2.4); if (near) for (const e of [-1, 1]) for (const q of [-1.1, 1.1]) { c.rod(SURF.metal, 0x3a3f48, x + q, y - 3.3, e * 1.5, 0.42, 0.12, { axis: 'z', seg: 18 }); c.rod(SURF.metal, 0x7d838c, x + q, y - 3.3, e * 1.57, 0.12, 0.05, { axis: 'z', seg: 10 }); } } for (const x of [-2.6, 1.9]) c.box(SURF.satin, 0x1b1e24, x, y - 3.35, 0, 3.2, 0.55, 3.6); c.bake(); return c.merge();
  };
  const CARS = 18, [cars, carsFar] = [true, false].map((near) => { const m = new THREE.InstancedMesh(carriage(near), mats.model, CARS); m.frustumCulled = false; if (!near) m.userData.noShadow = true; train.group.add(m); return m; });
  const piers = new Sculpt(); piers.plain = true; for (let i = 0; i < 12; i++) piers.box(SURF.concrete, 0x6d737f, (i - 5.5) * 40, under - 42, TRAIN_Z, 3, 82, 4.4); const pierMesh = piers.build(mats.model); train.group.add(pierMesh);

  // ---- The city all round, never reachable: one block, repeated -------------------
  const blocks: THREE.Group[] = [], masts: Masts = [];
  {
    const b = new Batcher(), wall = new ScreenWall(), hang = (x: number, y: number, z: number, w: number, h: number, ry: number) => { b.box(mats.concrete, x - Math.sin(ry) * 0.25, y - h / 2 - 0.3, z - Math.cos(ry) * 0.25, Math.abs(Math.sin(ry)) > 0.5 ? 0.4 : w + 0.6, h + 0.6, Math.abs(Math.sin(ry)) > 0.5 ? w + 0.6 : 0.4, { color: 0x1b1d25 }); wall.add(x, y, z, w, h, ry, 100 + r() * 90); };
    for (const side of [-1, 1]) for (const [near, step, high] of [[62, 27, 34], [104, 33, 62], [160, 42, 95], [225, 50, 120]] as const) for (let z = -BLOCK / 2; z < BLOCK / 2 - step * 0.5; z += step) {
      const w = step * (0.5 + r() * 0.25), d = step * (0.5 + r() * 0.25), x = side * (near + w / 2 + r() * 8), zc = z + step / 2 + (r() - 0.5) * 5, h = -6 + Math.pow(r(), 1.6) * high, style = Math.floor(r() * 4), low = -FLOOR * 44, foot = -FLOOR * 10, tint = pick(r, tints);
      if (Math.abs(zc + 66) < 17 + d / 2) continue; // The railway needs a way through
      // Plain below the clouds, where only the lift passes; steps, crowns and masts above them
      b.box(mats.facades[style], x, low, zc, w, foot - low, d, { color: tint, uvShift: [Math.floor(r() * 8) / 8, Math.floor(r() * 16) / 16] }); farTower(b, mats, x, foot, zc, w, d, h - foot, Math.round(zc * 3 + x * 7 + 4000), tint, masts);
      if (near < 110 && r() < 0.62 && h > -2) { const tall = r() < 0.45, sw = Math.min(d - 1, tall ? 7 : 14), sh = tall ? sw * 2 : sw / 2; hang(x - side * (w / 2 + 0.9), Math.min(h - sh / 2 - 1.5, -2 + r() * 12), zc, sw, sh, side > 0 ? -Math.PI / 2 : Math.PI / 2); }
    }
    const one = b.build(); one.add(wall.build()); blocks.push(one); for (let i = 0; i < 2; i++) { const g = new THREE.Group(); one.traverse((o) => { if (o instanceof THREE.Mesh) { const m = new THREE.Mesh(o.geometry, o.material); m.matrixAutoUpdate = false; g.add(m); } }); blocks.push(g); }
    for (const g of blocks) g.traverse((o) => { o.userData.noShadow = true; }); scene.add(...blocks);
  }
  const beacons = new Beacons(masts); blocks.forEach((g, i) => g.add(i ? beacons.object.clone() : beacons.object));

  for (const s of stages) { s.build(mats); scene.add(s.group); }
  // What builders, gardeners and the wind left. Each thing belongs to its roof, slides with it, and is gone once it is over the edge
  const loose = new LooseThings(world), B = 0x3f7fb0, R = 0xb0402c, W = 0xe9e6dc; type Left = readonly [name: ThingName, x: number, z: number, ry?: number, o?: Omit<Put, 'on' | 'ry'>];
  const left = (on: Stage, list: readonly Left[]) => { for (const [name, x, z, ry = 0, o] of list) loose.put(name, x, z, { ...o, ry, on }); }, lie = true;
  left(tower, [['pail', 4.6, 36.6, 0.4, { tint: W }], ['pail', 4.86, 36.35, 2, { tint: B }], ['pail', -9.3, 23.8, 1, { tint: R, y: 1.25 }], ['pail', 6, 15.9, 2.2, { tint: W, lie }], ['hardhat', 9.3, 39.8, 0.6, { tint: 0xf0b020, y: 1.2 }], ['hardhat', 7.2, 24.4, 2, { tint: W, y: 1.15 }], ['hardhat', -5.6, 28.2, 1.2, { tint: 0xf0b020 }], ['cone', -2.3, 5.8, 0.2], ['cone', 2.3, 5.9, 0.6], ['cone', 5.1, 20.4, 0.9], ['cone', -5.2, 25.6, 1.2, { lie }],
    ['bucket', -5.3, 19.6, 0.5], ['bucket', 8.9, 30.4, 2.5, { lie }], ['tin', -1.9, 36, 0.4, { y: 1.15, tint: 0xd9b45a }], ['tin', 9.6, 17.8, 2, { y: 1.15, tint: 0xb9543a }], ['can', 9.2, 18.3, 1, { y: 1.15, tint: 0x2f8fd0 }], ['can', -7.9, 30.6, 0.5, { y: 1.15, tint: 0xd2303a }], ['bottle', -9.5, 12.2, 0, { y: 1.1 }]]);
  left(roofs, [['cone', 2.5, -6.4, 0.3], ['cone', -2.5, -6.2, 0.8], ['pail', -4.2, -14.7, 0.3, { tint: B }], ['pail', 4.5, -20.9, 1.4, { tint: W }], ['pail', -3.6, -31.7, 2, { tint: R, lie }], ['can', 2.2, -14.7, 0.7, { tint: 0x3fae6a, lie }], ['can', -7, -22.6, 1, { tint: 0xd2303a }], ['bucket', 5.3, -36.8, 2], ['bottle', 7.6, -12.4, 0.9, { lie }],
    ['bottle', -7.4, -67.4, 0, { y: 1.2 }], ['tin', -7.95, -67.85, 1, { y: 1.2, tint: 0xd9b45a }], ['cone', 3, -95.7, 0.2], ['cone', -3, -95.6, 0.9, { lie }], ['pail', 8.5, -70.3, 0.6, { tint: W }], ['hardhat', 6.2, -90.4, 1, { tint: 0xf0b020 }], ['bucket', -1.7, -92.4, 1.1], ['can', -6.2, -80.2, 0.4, { tint: 0xe0a030, lie }],
    ['bucket', -8.7, -125.2, 0.4], ['bucket', 4.8, -129.4, 2, { lie }], ['bucket', 4.4, -142.6, 0.8], ['can', -8.6, -139.2, 1.8, { tint: 0x2f8fd0, lie }], ['bottle', 8.5, -141, 0.3, { lie }]]);
  left(barge, [['can', -1.3, -170.4, 0.4, { tint: 0xd2303a, lie }], ['can', 1.9, -176.7, 2, { tint: 0x3fae6a, lie }], ['can', -3.9, -182.2, 1.2, { tint: W, lie }], ['tin', 1.2, -174.4, 0.5, { tint: 0xb9543a, lie }], ['tin', -1.6, -185.4, 1.9, { tint: 0xd9b45a, lie }], ['bottle', 3.9, -171.4, 0.7, { lie }], ['bottle', -1.1, -181, 2.4, { lie }], ['carton', 3.7, -187.9, 0.3], ['carton', -2.6, -172.8, 0.2, { y: 1.2 }]]);
  left(heli, [['cone', -12.4, -222, 0.2], ['cone', 12.4, -229.6, 0.7], ['cone', 3, -241.8, 0.4], ['cone', -3, -241.9, 1], ['jerrycan', -12.2, -216.2, 0.4, { tint: 0xa8332a }], ['jerrycan', -12, -216.8, 0.7, { tint: 0x6a7048 }], ['jerrycan', 12.3, -235.2, 1.2, { tint: 0xa8332a, lie }], ['bucket', 6.4, -210.6, 0.5], ['hardhat', 0.9, -226.2, 1, { tint: W, y: 1.15 }]]);
  left(last, [['can', -4.4, -274.4, 0.6, { tint: 0xe0a030, lie }], ['bottle', 4.1, -276.4, 0], ['bottle', 4.25, -276.2, 1], ['pail', -2.3, -282, 0.4, { tint: B }], ['cone', 3, -305.4, 0.3], ['cone', -3, -305.2, 0.8], ['tin', 4.6, -297.6, 1, { tint: 0xb9543a, lie }]]);
  scene.add(loose.build(mats.model));
  const rain = new Weather({ count: 4600, box: [44, 26, 44], velocity: [4.6, -20, 2.2], width: 0.0065, length: 0.75, color: '#a9d4ff', alpha: 0.3, soft: 0 }), flyers = new Flyers(mats, 733, ROOFTOPS);
  scene.add(rain.mesh, flyers.group);

  // ---- Flying cars that bring guards to the barge ------------------------------------
  const vans = [0, 1].map(() => { const g = new THREE.Group(), m = new THREE.Mesh(flyerModel('police').clone(), mats.model); g.add(m); g.scale.setScalar(1.35); g.visible = false; scene.add(g); return { g, t: 99, side: 1, z: 0 }; });

  const nav = new NavGrid(world, { minX: -21, maxX: 21, minZ: -312, maxZ: 48 }, 0.75), screens = screenMaterial();
  screens.uniforms.uFog.value.set(HAZE); screens.uniforms.uPower.value = 1;
  const refresh = () => { world.ground = stages.filter((s) => s.solid).flatMap((s) => s.ground); nav.rebuild(); };
  const slip = new THREE.Vector3(), sway = new BargeSway();
  let climbed = 0, rideT = 0, flight = 0, boarded = false, rolled = 0, drift = 0, footstep: 'wet' | 'metal' = 'metal';
  const gate = (g: (typeof gates)[number], open: boolean) => { if (g.open === open) return false; g.open = open; g.box.enabled = !open; return true; };

  const ride = (t: number) => {
    rideT = Math.min(LIFT_SECS, t); climbed = CLIMB * (t >= LIFT_SECS ? 1 : smooth(0, LIFT_SECS, t) * 0.35 + (Math.max(0, t) / LIFT_SECS) * 0.65);
    const up = CLIMB - climbed, there = up === 0;
    tower.move(0, -climbed, 0); roofs.move(0, up, 0); barge.move(0, up, 0);
    let changed = tower.set(climbed < 40, climbed < 12); changed = roofs.set(true, there) || changed; changed = barge.set(up < 30, there) || changed;
    changed = gate(south, t <= 0) || changed; changed = gate(north, there) || changed;
    for (const q of [roofs, barge]) for (const o of [...q.small, q.high]) o.visible = climbed > 16; // Far overhead until then
    if (shaft.enabled === there) { shaft.enabled = !there; changed = true; }
    if (changed) refresh();
  };
  const fly = (t: number) => {
    flight = Math.min(RIDE_SECS, Math.max(0, t));
    const s = rideAt(flight), done = flight >= RIDE_SECS, x = done ? 0 : driftAt(flight), was = roofs.group.position;
    if (flight > 0) { slip.set(x - was.x, 0, s - was.z); roofs.move(x, 0, s); }
    for (const q of [heli, last, train]) q.move(done ? 0 : x, 0, s - RIDE_LENGTH);
    let changed = roofs.set(s < 330, flight === 0 && climbed === CLIMB); for (const q of [heli, last, train]) changed = q.set(s > RIDE_LENGTH - 330, done) || changed;
    cage.group.visible = flight === 0;
    roofs.switch(toBarge, flight === 0); barge.switch(offBarge, done); clouds.shift.set(x, s);
    if (changed) refresh();
  };
  ride(0); fly(0); refresh();

  const pads = {
    get list() { return stages.flatMap((s) => s.livePads()).flatMap((f: PadField) => f.list); },
    fire(p: Parameters<PadField['fire']>[0]) { for (const f of [way, toBarge, offBarge, leaps, offPad, onTrain]) f.fire(p); },
    update(dt: number, time: number) { for (const f of [way, toBarge, offBarge, leaps, offPad, onTrain]) f.update(dt, time); },
  };
  const m4 = new THREE.Matrix4();

  return {
    reach: 23, theirAim: 0.68, scene, collision: world, nav, lights, mats, pads, mirror, unmirrored: [rain.mesh, clouds.mesh, ...stages.flatMap((s) => s.small), ...loose.small, ...flyers.beams], tint: [0.9, 1.0, 1.1], sway, slip, breakables, loose, flyers,
    get footstep() { return footstep; }, get climbed() { return climbed; }, get flight() { return flight; },
    ride, fly,
    dropOff(side, z) { const v = vans.find((q) => q.t > 7) ?? vans[0]; Object.assign(v, { t: 0, side, z }); },
    openLast() { heli.switch(offPad, true); },
    board() { boarded = true; for (const b of rails) b.enabled = true; },
    update(dt, time, eye) {
      screens.uniforms.uTime.value = windy.value = time; breathe(time); beacons.update(time); stationLamps.update(time); for (const s of stages) s.update(time);
      footstep = eye.z > PLACE.cage[1] || (eye.z < PLACE.barge[0] + 4 && eye.z > PLACE.barge[1] - 4) || eye.y < -2 ? 'metal' : 'wet';
      // In the cloud, half way up, there is nothing but grey
      const cloudY = CLOUD + CLIMB - climbed, veil = rideT > 0 && rideT < LIFT_SECS ? smooth(9, 1.5, Math.abs(cloudY - 3)) : 0;
      fog.density = THIN + veil * 0.075; sky.material.uniforms.uVeil.value = veil; sky.material.uniforms.uTime.value = time; screens.uniforms.uDensity.value = fog.density; sky.position.copy(eye);
      // Above the clouds the towers sink into them; below, the streets glow between the towers
      if (eye.y > cloudY + 2) { HAZE_FLOOR.uHazeY.value = cloudY + 3.2; HAZE_FLOOR.uHazeDepth.value = 7; HAZE_FLOOR.uHazeA.value.set('#6a3a68'); HAZE_FLOOR.uHazeB.value.set('#34506e'); HAZE_FLOOR.uHazeFrom.value.set(14, 60); }
      else { HAZE_FLOOR.uHazeY.value = -46; HAZE_FLOOR.uHazeDepth.value = 26; HAZE_FLOOR.uHazeA.value.set('#5a2148'); HAZE_FLOOR.uHazeB.value.set('#17405f'); HAZE_FLOOR.uHazeFrom.value.set(50, 200); }
      if (boarded) { drift += TRAIN_SPEED * dt; for (const s of [last, heli]) s.group.position.x = drift; } else rolled += TRAIN_SPEED * dt;
      clouds.update(time, eye, cloudY, fog.density); if (boarded) clouds.shift.x = drift;
      const slide = rideAt(flight), base = slide + Math.round((eye.z - slide) / BLOCK) * BLOCK; blocks.forEach((g, i) => g.position.set((flight < RIDE_SECS ? driftAt(flight) : 0) + drift, CLIMB - climbed, base + (i - 1) * BLOCK));
      if (train.group.visible) { let n = 0, f = 0; const by = train.group.position, close = Math.abs(eye.z - TRAIN_Z - by.z) < 60 * DETAIL.reach; for (let i = 0; i < CARS; i++) { const x = (i - 8.5) * CAR - (rolled % CAR); m4.makeTranslation(x, 0, TRAIN_Z); if (close && Math.abs(x + by.x - eye.x) < 40 * DETAIL.reach) cars.setMatrixAt(n++, m4); else carsFar.setMatrixAt(f++, m4); } cars.count = n; carsFar.count = f; cars.instanceMatrix.needsUpdate = carsFar.instanceMatrix.needsUpdate = true; pierMesh.position.x = drift % 40; }
      for (const g of gates) { g.up += ((g.open ? 1 : 0) - g.up) * Math.min(1, dt * 4); g.mesh.position.y = g.up * 2.75; }
      for (const v of vans) {
        v.t += dt; v.g.visible = v.t < 7; if (!v.g.visible) continue;
        // In from ahead, a pause beside the deck, and away
        const come = smooth(0, 2.4, v.t), go = smooth(3.6, 7, v.t); v.g.position.set(v.side * (6.9 + (1 - come) * 26 + go * go * 30), 0.1 + (1 - come) * 9 + go * go * 16 + Math.sin(time * 2) * 0.06, v.z - (1 - come) * 46 + go * go * 70);
        v.g.rotation.set(go * 0.12, Math.PI * (1 - come) + 0.001, v.side * ((1 - come) * 0.4 - go * 0.45));
      }
      flyers.group.position.set(drift * 0.4, 0, eye.z); flyers.update(dt, time, eye);
      const roofed = rainRoof(climbed); rain.mesh.material.uniforms.uRoof.value.set(roofed ? 12 : 0, 3.9, -1e6, PLACE.tower[1]);
      rain.update(dt, eye); pads.update(dt, time); lights.update(dt, eye); loose.see(eye);
    },
  };
}

/** Rain stays out of the tower until the lift has left it. */
const rainRoof = (climbed: number) => climbed < 6;
