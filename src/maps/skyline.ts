import * as THREE from 'three';
import { dressFront, dressRoof, type Face } from '../world/buildings';
import { CollisionWorld } from '../world/Collision';
import { FALL_DEPTH } from '../world/falling';
import { Flyers, ROOFTOPS, flyerModel } from '../world/flyers';
import { LightPool } from '../world/LightPool';
import { hdr, makeMaterials, neonEnvironment } from '../world/materials';
import { NavGrid } from '../world/Nav';
import type { PadField } from '../world/pads';
import { crate as crateShape, planter, shieldBarrier } from '../world/props';
import { pick, seeded, smooth } from '../world/random';
import { airVent, bales, panelStack, stairHouse, waterTank, workLamp } from '../world/roofProps';
import { SURF, Sculpt } from '../world/sculpt';
import { screenMaterial } from '../world/screens';
import { SignAtlas } from '../world/signs';
import { FLOOR, grit } from '../world/textures';
import { Weather } from '../world/Weather';
import { WetMirror } from '../world/WetGround';
import { BargeSway, RIDE_LENGTH, RIDE_SECS, driftAt, rideAt } from './bargeRide';
import type { GameMap } from './GameMap';
import { CloudSea, HAZE, THIN, highSky } from './highSky';
import { Stage } from './stage';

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
  const moon = new THREE.DirectionalLight(0xa8c0f0, 0.75); moon.position.set(-42, 30, -86); scene.add(moon);

  const wetRoof = (color: number, wet: number) => { const m = mirror.patch(new THREE.MeshStandardMaterial({ map: roofTex, vertexColors: true, color, roughness: 0.85, metalness: 0 }), wet); m.userData.tile = [5, 5]; return m; };
  const roofTex = grit(29, 150, 80), felt = wetRoof(0x3a4150, 1), plate = wetRoof(0x4a505c, 0.7), poured = wetRoof(0x565b66, 0.55);
  const pane = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.17, roughness: 0.04, metalness: 0.7, envMapIntensity: 2.4, side: THREE.DoubleSide, depthWrite: false });
  const milky = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.3, roughness: 0.35, metalness: 0, side: THREE.DoubleSide, depthWrite: false });
  const tints = [0x8d94a8, 0x6d7488, 0xa39a96, 0x5d6274, 0x7f7a8c, 0x72808a];

  const make = () => new Stage(world, lights), tower = make(), cage = make(), roofs = make(), barge = make(), heli = make(), last = make(), train = make();
  const stages = [tower, cage, roofs, barge, heli, last, train];

  // ---- Shapes every roof shares --------------------------------------------
  const beacon = (s: Stage, x: number, y: number, z: number, h = 5) => { s.b.cyl(mats.metal, x, y, z, 0.06, h, { color: 0x30333c }); s.b.box(mats.glow, x, y + h, z, 0.3, 0.3, 0.3, { color: hdr('#ff2222', 5) }); };
  /** A low wall along one edge, with gaps. `along` is the axis it runs on. */
  const edge = (s: Stage, along: 'x' | 'z', at: number, from: number, to: number, gaps: [number, number][] = [], h = 0.6) => {
    let a = Math.min(from, to); const end = Math.max(from, to), runs: [number, number][] = [];
    for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { runs.push([a, g0]); a = g1; }
    runs.push([a, end]);
    for (const [p, q] of runs) {
      const len = q - p, m = (p + q) / 2; if (len < 0.05) continue;
      const [x, z, w, d] = along === 'x' ? [m, at, len, 0.4] : [at, m, 0.4, len];
      s.b.box(mats.concrete, x, 0, z, w, h - 0.07, d, { color: 0x6d7380 }); s.b.box(mats.sheet, x, h - 0.07, z, w + (along === 'x' ? 0.02 : 0.1), 0.07, d + (along === 'x' ? 0.1 : 0.02), { color: 0x4a505d });
      s.add(x, 0, z, w, h, d);
    }
  };
  /** A building with a roof to walk on. `body` floors are drawn below it; `front` lists faces with real window frames. */
  const roof = (s: Stage, x0: number, x1: number, z1: number, z0: number, style: number, fronts: Partial<Record<Face, number>>, tint: number, bare: [number, number, number, number, number, number][] = []) => {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, deep = FLOOR * 28;
    s.b.box(mats.facades[style], x, -deep - 0.02, z, w, deep - 0.3, d, { color: tint });
    s.b.box(mats.concrete, x, -0.75, z, w + 0.36, 0.6, d + 0.36, { color: 0x596070 }); s.b.box(felt, x, -0.2, z, w, 0.2, d);
    s.add(x, -88, z, w, 88, d); s.floor(x0, x1, z0, z1);
    for (const [face, floors] of Object.entries(fronts) as [Face, number][]) dressFront(s.b, s.trim, mats, { x0, x1, z0, z1, base: -FLOOR * floors - 0.32, h: -0.32, style, face, shops: false, tint }, Math.round(z * 3 + face.charCodeAt(0)), { screens: bare, signs: bare });
    // Seams in the roofing, drains and a run of pipe
    for (let q = z0 + 4; q < z1 - 1; q += 4) s.b.box(mats.matte, x, 0, q, w - 1, 0.012, 0.09, { color: 0x14171d });
    for (const e of [-1, 1]) { s.b.cyl(mats.metal, x + e * (w / 2 - 0.55), 0.12 - d / 2 + 1.5, z, 0.07, d - 3, { rx: Math.PI / 2, color: 0x565c68 }); for (let q = z0 + 3; q < z1 - 2; q += 5) s.b.box(mats.metal, x + e * (w / 2 - 0.55), 0, q, 0.24, 0.2, 0.12, { color: 0x3a3f4a }); }
  };
  const vent = (s: Stage, x: number, z: number, turned = false) => { airVent(s.props, x, z, turned, Math.round(x * 7 + z)); s.add(x, 0, z, turned ? 1.5 : 3, 1.15, turned ? 3 : 1.5, { kind: 'metal' }); };
  const drum = (s: Stage, x: number, z: number, color: number) => { waterTank(s.props, x, z, color, Math.abs(Math.round(x + z))); s.add(x, 0, z, 3, 0.9, 3); s.add(x, 0.9, z, 2.3, 3.4, 2.3, { kind: 'metal' }); };
  const house = (s: Stage, x: number, z: number, ry: number, glow?: string) => { const t = Math.abs(Math.sin(ry)) > 0.7; stairHouse(s.props, x, z, ry, glow); s.add(x, 0, z, t ? 3 : 3.4, 2.9, t ? 3.4 : 3); s.lamp({ x: x + Math.sin(ry) * 2.6, y: 2.4, z: z + Math.cos(ry) * 2.6, color: glow ?? '#ffb46a', power: 14, range: 10 }); };
  const crate = (s: Stage, x: number, z: number, w: number, h: number, d: number, c: number, type: 'case' | 'wood' | 'container' = 'case') => { crateShape(s.props, type, x, 0, z, w, h, d, c); s.add(x, 0, z, w, h, d, { kind: type === 'wood' ? 'soft' : 'metal' }); };
  const shield = (s: Stage, x: number, z: number, turned = false) => { shieldBarrier(s.props, x, z, turned); s.add(x, 0, z, turned ? 0.34 : 2.6, 1.05, turned ? 2.6 : 0.34, { kind: 'metal' }); };
  const panels = (s: Stage, x: number, z: number, turned = false) => { panelStack(s.props, x, z, turned, Math.round(x * 5 + z)); s.add(x, 0, z, turned ? 1.5 : 3, 1.15, turned ? 3 : 1.5); };
  /** A short mast with a lamp, so nobody has to walk an unlit roof. */
  const mast = (s: Stage, x: number, z: number, color: string, power = 42) => { s.b.cyl(mats.metal, x, 0, z, 0.07, 4.4, { top: 0.05, color: 0x3a3e49 }); s.b.box(mats.metal, x, 4.3, z, 0.9, 0.08, 0.2, { color: 0x3a3e49 }); s.b.box(mats.glow, x, 4.26, z, 0.8, 0.05, 0.14, { color: hdr(color, 4.5) }); s.add(x, 0, z, 0.2, 4.4, 0.2, { kind: 'metal' }); s.lamp({ x, y: 4, z, color, power, range: 14 }); };
  /** Lower houses beside the way, so the roofs do not stand in an empty sea. */
  const neighbours = (s: Stage, z1: number, z0: number) => {
    for (const side of [-1, 1]) for (let z = z1; z > z0;) {
      const d = 15 + r() * 12, w = 15 + r() * 9, x = side * (33 + r() * 5 + w / 2 - 6), top = -8.5 - r() * 9, style = Math.floor(r() * 4); if (z - d < z0 - 8) break;
      s.b.box(mats.facades[style], x, top - FLOOR * 16, z - d / 2, w, FLOOR * 16, d, { color: pick(r, tints), uvShift: [Math.floor(r() * 8) / 8, Math.floor(r() * 16) / 16] }); s.b.box(mats.concrete, x, top, z - d / 2, w + 0.4, 0.6, d + 0.4, { color: 0x4a4e59 });
      if (r() < 0.7) dressRoof(s.b, s.trim, mats, x, top + 0.6, z - d / 2, w, d, Math.round(z * 7 + side));
      if (r() < 0.6) s.b.box(mats.glow, x, top + 0.1, z - d / 2, w + 0.5, 0.14, d + 0.5, { color: hdr(pick(r, ['#ff2f7d', '#22d3ff', '#7a4dff', '#ffb02e']), 1.3) });
      if (r() < 0.45) s.screen(x - side * (w / 2 + 0.1), top + 4.6, z - d / 2, 8, 4, side > 0 ? -Math.PI / 2 : Math.PI / 2, 30 + r() * 50);
      z -= d + 4 + r() * 5;
    }
  };

  // ---- 1. The unfinished tower ----------------------------------------------
  {
    const s = tower, [z1, z0] = PLACE.tower, H = 4.2, mid = (z0 + z1) / 2, len = z1 - z0;
    for (let k = -6; k <= 7; k++) {
      const y = k * H; s.b.box(k ? mats.concrete : poured, 0, y - 0.35, mid, 24, 0.35, len, { color: k ? 0x777b84 : 0xffffff });
      s.b.box(mats.concrete, 0, y - 0.75, z0 + 0.3, 24, 0.4, 0.5, { color: 0x6a6e78 }); for (const e of [-1, 1]) s.b.box(mats.concrete, e * 11.7, y - 0.75, mid, 0.5, 0.4, len, { color: 0x6a6e78 });
      for (const x of [-11.4, -4, 4, 11.4]) for (let z = z0 + 1; z <= z1; z += 8) { if (k < 7) s.b.box(mats.concrete, x, y, z, 0.62, H - 0.35, 0.62, { color: 0x858993 }); else for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.b.cyl(mats.metal, x + a * 0.2, y, z + c * 0.2, 0.02, 1.4, { seg: 5, color: 0x6b4a34 }); }
      if (k && k < 7) for (let q = 0; q < 3; q++) if (r() < 0.6) s.b.box(mats.glow, (r() - 0.5) * 18, y + 3.6, z0 + 3 + r() * 34, 1.1, 0.06, 0.12, { color: hdr('#ffb060', 4) });
    }
    s.add(0, -30, mid, 24, 30, len); s.floor(-12, 12, z0, z1); s.add(0, H - 0.35, mid, 24, 0.5, len);
    for (const x of [-11.4, -4, 4, 11.4]) for (let z = z0 + 1; z <= z1; z += 8) s.add(x, 0, z, 0.62, H - 0.35, 0.62);
    for (const e of [-1, 1]) edge(s, 'z', e * 11.8, z0, z1); edge(s, 'x', z1 - 0.2, -12, 12); edge(s, 'x', z0 + 0.2, -12, 12, [[-1.7, 1.7]]);
    // The core: a raw shaft in the middle, so there is a way on each side
    s.b.box(mats.concrete, 0, 0, 22.6, 6.4, H - 0.35, 4.4, { color: 0x7d818b }); s.add(0, 0, 22.6, 6.4, H - 0.35, 4.4); s.b.box(mats.matte, 0, 0, 20.38, 2, 2.4, 0.06, { color: 0x050608 }); s.b.box(mats.matte, 0, 0, 24.82, 2, 2.4, 0.06, { color: 0x050608 });
    for (const f of [20.33, 24.87]) for (let i = 0; i < 8; i++) s.b.box(mats.matte, -0.9 + i * 0.26, 1.05, f, 0.26, 0.16, 0.05, { color: i % 2 ? 0x15161a : 0xe0a020 });
    for (const [x, z, t] of [[-1.6, 36, 0], [-7.6, 31, 1], [7.6, 33.6, 0], [-7.4, 17.6, 0], [7.2, 24, 1], [1.8, 14, 0], [-3.4, 9.6, 1], [8.2, 11.4, 0]] as const) panels(s, x, z, !!t);
    crate(s, 9.2, 40, 1.5, 1.2, 1.5, 0x7a5230, 'wood'); crate(s, -9.4, 24, 1.6, 1.25, 1.6, 0x7a5230, 'wood'); crate(s, -9.6, 12, 1.4, 1.1, 1.8, 0x35604f); crate(s, 9.4, 18, 1.6, 1.15, 1.4, 0xb0641c);
    for (const [x, z, ry] of [[3, 39.5, 2.4], [-9.8, 34.4, 1.9], [9.9, 28.4, -1.8], [-5.8, 13.4, 0.6], [5.4, 7.4, -2.6]] as const) { workLamp(s.props, x, z, ry); s.lamp({ x: x + Math.sin(ry) * 0.7, y: 2.15, z: z + Math.cos(ry) * 0.7, color: '#ffab55', power: 62, range: 18, flicker: z === 28.4 ? 0.5 : 0 }); }
    // Plastic sheets hung between the columns: they hide nothing for long and stop nothing
    for (const [x, z, w, turned] of [[-7.7, 21.2, 6, 0], [7.7, 29, 6, 0], [-4, 33.2, 5, 1], [4, 9, 5, 1], [-11.3, 16.9, 6.6, 1], [11.3, 37, 6.6, 1]] as const) {
      const g = new THREE.PlaneGeometry(w, 3.5, 18, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 3.1 + z) * 0.09 + Math.sin(p.getX(i) * 7.3) * 0.035 * (1.6 - p.getY(i) / 2)); g.computeVertexNormals();
      s.b.geo(milky, g, x, 2.02, z, { ry: turned ? Math.PI / 2 : 0, color: 0xaebccc });
    }
    // Cables, buckets of light on the ceiling, and the crane on top
    for (let z = z0 + 5; z < z1; z += 8) s.b.box(mats.metal, 0, H - 0.6, z, 23, 0.12, 0.16, { color: 0x4a3a30 }); for (const x of [-8, -2, 6]) s.b.cyl(mats.rubber, x, H - 0.72 - len / 2 + 0.2, mid, 0.04, len - 1, { rx: Math.PI / 2, seg: 6, color: 0x0c0d10 });
    const top = 7 * H; s.b.box(mats.metal, 8, top, 38, 1.6, 26, 1.6, { color: 0xc98a1c }); s.b.box(mats.metal, 8, top + 26, 20, 1.2, 1.4, 62, { color: 0xc98a1c }); s.b.box(mats.concrete, 8, top + 24, 47, 2.4, 2.6, 4, { color: 0x6a6e78 }); beacon(s, 8, top + 27.4, -10, 1); beacon(s, 8, top + 27.4, 38, 3);
    const site = signs.add('建設中', '#ffb52e', { size: 96 }); signs.place(s.b, mats.metal, site, 0, 3.15, 20.2, 0.9, Math.PI, 0.1);
    for (const e of [-1, 1]) signs.place(s.b, mats.metal, signs.add('12F', '#ffcf5e', { size: 90 }), e * 5.2, 2.9, 4.1, 0.7, 0, 0.1);
    neighbours(s, 80, 10);
  }

  // ---- 2. The lift: the one thing that never moves ---------------------------
  const gates: { mesh: THREE.Object3D; box: ReturnType<Stage['add']>; open: boolean; up: number }[] = [];
  {
    const s = cage, C = 4;
    s.b.box(plate, 0, -0.18, 0, 8, 0.18, 8); s.b.box(mats.metal, 0, -0.55, 0, 7.8, 0.37, 7.8, { color: 0x3a3e48 }); s.add(0, -0.6, 0, 8, 0.6, 8, { kind: 'metal' }); s.floor(-C, C, -C, C); s.floor(-2.3, 2.3, 1.5, 7); s.floor(-2.3, 2.3, -7, -1.5);
    for (let i = 0; i < 16; i++) for (const e of [-1, 1]) s.b.box(mats.matte, -3.75 + i * 0.5, 0, e * 3.86, 0.5, 0.014, 0.22, { color: i % 2 ? 0x15161a : 0xe0a020 });
    for (const x of [-C, C]) for (const z of [-C, C]) { s.b.box(mats.metal, x * 0.985, 0, z * 0.985, 0.2, 3.4, 0.2, { color: 0xc98a1c }); s.b.box(mats.glow, x * 0.985, 3.4, z * 0.985, 0.22, 0.12, 0.22, { color: hdr('#ffb020', 4) }); s.add(x * 0.985, 0, z * 0.985, 0.2, 3.4, 0.2, { kind: 'metal' }); }
    for (const e of [-1, 1]) {
      s.b.box(mats.metal, e * 3.94, 3.3, 0, 0.14, 0.14, 8, { color: 0xc98a1c }); s.b.box(mats.metal, 0, 3.3, e * 3.94, 8, 0.14, 0.14, { color: 0xc98a1c }); for (const y of [1.25, 2.3]) s.b.box(mats.metal, e * 3.94, y, 0, 0.05, 0.05, 7.8, { color: 0x6d727c });
      for (let z = -3.6; z <= 3.6; z += 0.4) s.b.cyl(mats.metal, e * 3.94, 0, z, 0.016, 3.3, { seg: 5, color: 0x6d727c });
      s.add(e * 3.96, 0, 0, 0.16, 6, 8, { bulletproof: false, kind: 'metal' });
      // Cover: steel panels along the sides, waist high
      for (const z of [-1.9, 1.9]) { s.b.box(mats.sheet, e * 3.86, 0, z, 0.14, 1.15, 2.7, { color: 0x8a5a24 }); s.b.box(mats.metal, e * 3.84, 1.15, z, 0.2, 0.06, 2.74, { color: 0x3a3e48 }); s.add(e * 3.86, 0, z, 0.2, 1.2, 2.7, { kind: 'metal' }); }
      // Fixed lattice beside each gate
      for (const f of [-1, 1]) { s.add(f * 2.85, 0, e * 3.94, 2.3, 6, 0.14, { bulletproof: false, kind: 'metal' }); for (let x = 1.75; x < 3.9; x += 0.36) s.b.cyl(mats.metal, f * x, 0, e * 3.94, 0.016, 3.3, { seg: 5, color: 0x6d727c }); s.b.box(mats.sheet, f * 2.85, 0, e * 3.94, 2.2, 1.0, 0.08, { color: 0x8a5a24 }); s.add(f * 2.85, 0, e * 3.94, 2.2, 1.0, 0.12, { kind: 'metal' }); }
      const g = new Sculpt(); for (let i = 0; i <= 8; i++) { const x = -1.6 + i * 0.4; g.box(SURF.metal, 0x8b909a, x, 1.35, 0, 0.035, 2.7, 0.04); if (i < 8) for (let k = 0; k < 3; k++) { g.box(SURF.metal, 0x747a86, x + 0.2, 0.5 + k * 0.85, 0.02, 0.9, 0.022, 0.012, { rz: 1.12 }); g.box(SURF.metal, 0x747a86, x + 0.2, 0.5 + k * 0.85, -0.02, 0.9, 0.022, 0.012, { rz: -1.12 }); } }
      g.box(SURF.satin, 0xc98a1c, 0, 0.08, 0, 3.3, 0.14, 0.08); g.box(SURF.satin, 0xc98a1c, 0, 2.68, 0, 3.3, 0.08, 0.08); const mesh = g.build(mats.model); mesh.position.z = e * 3.94; s.group.add(mesh);
      gates.push({ mesh, box: s.add(0, 0, e * 3.94, 3.4, 6, 0.14, { bulletproof: false, kind: 'metal' }), open: false, up: 0 });
    }
    crate(s, 0, -0.3, 1.7, 1.1, 1.1, 0x35604f); crate(s, -2.2, -2.5, 1.1, 1.1, 1.0, 0x7a5230, 'wood');
    // Control post with the floor lamps
    s.b.box(mats.metal, 3.3, 0, 3.1, 0.3, 1.25, 0.4, { color: 0x3a3e48 }); s.b.box(mats.glow, 3.13, 0.95, 3.1, 0.02, 0.18, 0.26, { color: hdr('#4dff9d', 2.4) }); s.add(3.3, 0, 3.1, 0.3, 1.25, 0.4, { kind: 'metal' });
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
    roof(s, -HALF, HALF, z1, z0, 0, { S: 5, N: 5 }, 0x8a8f9c);
    for (const e of [-1, 1]) edge(s, 'z', e * (HALF - 0.2), z0, z1); edge(s, 'x', z1 - 0.2, -HALF, HALF, [], 0.4); edge(s, 'x', z0 + 0.2, -HALF, HALF, [[-2.4, 2.4]]);
    s.screen(0.42, 7.1, zc, W, 11.4, Math.PI / 2, 1.0); s.b.box(mats.metal, 0, 1.1, zc, 0.7, 12, W + 0.7, { color: 0x1b1d25 }); s.b.box(mats.concrete, 0, 0, zc, 1.1, 1.1, W + 0.4, { color: 0x6d7380 }); s.add(0, 0, zc, 1.1, 13.1, W + 0.7);
    for (const y of [1.18, 13.0]) s.b.box(mats.sheet, 0.3, y, zc, 0.5, 0.16, W + 0.8, { color: 0x555b68 });
    // Behind it: braces, cables and two red lamps
    for (let i = 0; i <= 7; i++) { const z = zc - W / 2 + (i * W) / 7; s.b.box(mats.metal, -0.75, 0, z, 0.16, 12.6, 0.16, { color: 0x4a505d }); s.b.box(mats.metal, -1.6, 0, z, 0.12, 6.4, 0.12, { rz: -0.24, color: 0x4a505d }); if (i < 7) s.b.box(mats.metal, -0.75, 6, z - W / 14 + W / 7, 0.08, 7, 0.08, { rx: 0.42, color: 0x4a505d }); } for (const y of [2.6, 5.6, 8.6, 11.6]) s.b.box(mats.metal, -0.8, y, zc, 0.8, 0.06, W, { color: 0x3c414c });
    for (const z of [-73, -86]) { s.b.box(mats.glow, -0.98, 2.9, z, 0.08, 0.16, 0.4, { color: hdr('#ff3a2a', 4) }); s.lamp({ x: -2.2, y: 2.8, z, color: '#ff5a3a', power: 9, range: 9 }); }
    for (const z of [-72.5, -79.5, -86.5]) s.lamp({ x: 4.4, y: 5, z, color: '#bfe2ff', power: 46, range: 17 });
    for (const [x, z, t] of [[6.4, -72.6, 0], [3.4, -78.4, 1], [8.0, -81.4, 0], [4.6, -87.4, 0], [-4.6, -71.4, 0], [-7.6, -78, 1], [-3.6, -83.6, 0], [-7.8, -89, 0], [-3.4, -64.4, 0], [6.8, -64.6, 0]] as const) vent(s, x, z, !!t);
    drum(s, 7.8, -92.6, 0x59707a); crate(s, -7.6, -67.6, 1.6, 1.2, 1.4, 0x35604f); house(s, -8.4, -94.4, Math.PI / 2, '#ff8a6a'); mast(s, -9.6, -60.4, '#ffb46a'); mast(s, 9.6, -60.4, '#9fd4ff');
    const kitsune = signs.add('屋上 立入禁止', '#ff5a3d', { size: 84 }); signs.place(s.b, mats.metal, kitsune, 0, 2.9, zc + W / 2 + 0.55, 0.9, 0, 0.14);
    way.add('vault', 0, z0 + 1.9, 0, { to: { x: 0, y: 0, z: z0 - WAY - 6 } });
  }
  // ---- The glass garden
  {
    const s = roofs, [z1, z0] = PLACE.garden;
    roof(s, -HALF, HALF, z1, z0, 2, { S: 5, N: 5 }, 0x7a7390);
    for (const e of [-1, 1]) edge(s, 'z', e * (HALF - 0.2), z0, z1); edge(s, 'x', z1 - 0.2, -HALF, HALF, [], 0.4); edge(s, 'x', z0 + 0.2, -HALF, HALF, [[-2.4, 2.4]]);
    for (const [x, z] of [[-6.4, -123.4], [6.4, -127.4], [-6.4, -138], [6.4, -141.4]]) { planter(s.props, x, z, Math.round(x * 3 - z)); s.add(x, 0, z, 3.6, 0.9, 3.6); s.lamp({ x, y: 2.6, z, color: '#a45cff', power: 30, range: 12 }); }
    // Glass houses: frames stand in the way, panes stop neither shots nor sight
    const glass = (x: number, z: number, w: number, turned: boolean) => {
      const [dx, dz] = turned ? [0, 1] : [1, 0], n = Math.round(w / 1.5);
      s.b.box(pane, x, 0.12, z, turned ? 0.03 : w, 2.9, turned ? w : 0.03, { color: 0xd8c8ff }); for (const y of [0, 1.5, 3.0]) s.b.box(mats.metal, x, y, z, turned ? 0.08 : w, y ? 0.06 : 0.12, turned ? w : 0.08, { color: 0x2c2f3a }); s.b.box(mats.glow, x, 3.06, z, turned ? 0.05 : w, 0.035, turned ? w : 0.05, { color: hdr('#a45cff', 2.6) });
      for (let i = 0; i <= n; i++) { const q = (i / n - 0.5) * w; s.b.box(mats.metal, x + dx * q, 0, z + dz * q, 0.08, 3.06, 0.08, { color: 0x2c2f3a }); }
      s.add(x, 0, z, turned ? 0.12 : w, 3.1, turned ? w : 0.12, { bulletproof: false, kind: 'glass' });
    };
    glass(0, -126, 6, false); glass(-3, -131.5, 5, true); glass(3, -133, 6, true); glass(-7.6, -131, 5, false); glass(7.6, -134.4, 5, false); glass(0, -143.6, 6, false); vent(s, -4.2, -120); vent(s, 4.2, -120);
    shield(s, 0.6, -122.6); shield(s, -1.0, -129); shield(s, 6.6, -131.8); shield(s, -6.8, -133.4); shield(s, 0, -137.6); shield(s, -5.4, -145.4); shield(s, 5.2, -146.6); shield(s, 7.4, -120.6);
    const plant = (x: number, z: number, seed: number) => { const q = seeded(seed), g = s.props; for (let i = 0; i < 26; i++) { const a = q() * 6.28, d = q() * 0.55, h = 0.5 + q() * 0.9, t = new THREE.ConeGeometry(0.05 + q() * 0.05, h, 4); t.deleteAttribute('uv'); g.add(t, SURF.cloth, pick(q, [0x2c6a52, 0x3b2f78, 0x1f5a4a, 0x7a3aa0]), { x: x + Math.cos(a) * d, y: 0.3 + h / 2, z: z + Math.sin(a) * d, rz: -Math.cos(a) * 0.35, rx: Math.sin(a) * 0.35 }); } g.box(SURF.concrete, 0x5a5f6b, x, 0.2, z, 1.3, 0.4, 1.3, { r: 0.05 }); for (let i = 0; i < 5; i++) g.ball(SURF.glow, hdr('#c08aff', 2.4), x + (q() - 0.5), 0.7 + q() * 0.7, z + (q() - 0.5), 0.035, 0.035, 0.035, 6); g.bake({ ground: true }); s.add(x, 0, z, 1.3, 0.44, 1.3); };
    [[-1.4, -132.6], [1.6, -130.8], [0, -135.4], [9.2, -137.2], [-9.4, -128], [-9.4, -142.8], [9.4, -122.6], [-8.6, -118.4]].forEach(([x, z], i) => plant(x, z, i + 3));
    for (const [x, z] of [[-9.8, -115.4], [9.8, -115.4], [-9.8, -148.6], [9.8, -148.6]]) mast(s, x, z, '#a45cff', 44); s.lamp({ x: 0, y: 2.8, z: -131, color: '#c08aff', power: 26, range: 12 });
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
      edge(s, 'z', e * (W - 0.12), z0, z1, [[zc - 2.6, zc + 2.6]]);
      for (let i = 0; i < 11; i++) s.b.box(mats.matte, e * (W - 0.14), 0, zc - 2.5 + i * 0.5, 0.26, 0.016, 0.5, { color: i % 2 ? 0x15161a : 0xe0a020 }); s.b.box(mats.glow, e * (W + 0.29), -0.24, zc, 0.03, 0.08, len, { color: hdr('#ff8a2a', 2.4) });
      for (const z of [zc - 9.5, zc, zc + 9.5]) { // Lift engines
        s.props.box(SURF.metal, 0x4a4f5a, e * 5.3, -1.1, z, 1.6, 0.4, 0.9, { r: 0.08 }); s.props.rod(SURF.satin, 0x6a4a2c, e * 6.6, -1.1, z, 1.15, 1.3, { seg: 26, top: 1.0 }); s.props.rod(SURF.metal, 0x2a2e37, e * 6.6, -0.42, z, 0.98, 0.12, { seg: 26 }); s.props.rod(SURF.rubber, 0x08090b, e * 6.6, -0.35, z, 0.82, 0.03, { seg: 24 }); for (let i = 0; i < 4; i++) s.props.box(SURF.metal, 0x59606c, e * 6.6, -0.33, z, 1.6, 0.02, 0.12, { ry: i * 0.785 }); s.props.rod(SURF.glow, hdr('#ffb46a', 2.8), e * 6.6, -1.78, z, 0.8, 0.04, { seg: 24 }); s.props.bake(); s.lamp({ x: e * 6.4, y: -2.6, z, color: '#ff9a4a', power: 9, range: 9 });
      }
    }
    edge(s, 'x', z1 - 0.12, -W, W, [], 0.4); edge(s, 'x', z0 + 0.12, -W, W, [[-2.1, 2.1]]);
    const bale = (x: number, z: number, w: number, h: number, d: number, seed: number) => { bales(s.props, x, z, w, h, d, seed); s.add(x, 0, z, w, h, d, { kind: 'soft' }); };
    bale(-2.7, zc + 6.2, 2.1, 1.2, 1.05, 3); bale(2.5, zc + 4.3, 2.1, 1.2, 1.05, 8); bale(0.1, zc - 0.2, 1.05, 1.2, 2.1, 5); bale(-2.6, zc - 4.6, 2.1, 1.2, 1.05, 11); bale(2.6, zc - 6.8, 2.1, 1.2, 1.05, 14); crate(s, 3.3, zc - 1.2, 1.3, 2.0, 2.2, 0x2f4d6a, 'container'); crate(s, -3.4, zc + 1.6, 1.3, 2.0, 2.0, 0x8a3a2a, 'container');
    for (const x of [-4.1, 4.1]) for (const z of [z0 + 0.6, z1 - 0.6]) { s.b.cyl(mats.metal, x, 0, z, 0.06, 3.2, { color: 0x3a3e49 }); s.b.box(mats.glow, x, 3.2, z, 0.22, 0.14, 0.22, { color: hdr('#ffb020', 4.5) }); s.add(x, 0, z, 0.2, 3.3, 0.2, { kind: 'metal' }); s.lamp({ x: x * 0.7, y: 2.9, z, color: '#ffa04a', power: 48, range: 15 }); }
    signs.place(s.b, mats.metal, signs.add('燃えるゴミ', '#ffcf5e', { size: 80, frame: false }), 0, -1.0, z1 + 0.28, 0.9, 0, 0.08);
    offBarge.add('vault', 0, z0 + 1.9, 0, { to: { x: 0, y: 0, z: z0 - WAY - 6 } });
  }

  // ---- 5. The helipad ----------------------------------------------------------
  const leaps = heli.field(), offPad = heli.field(false);
  {
    const s = heli, [z1, z0] = PLACE.pad, zc = (z0 + z1) / 2, W = 20;
    roof(s, -W, W, z1, z0, 1, { S: 5, N: 5 }, 0x808aa6);
    for (const e of [-1, 1]) edge(s, 'z', e * (W - 0.2), z0, z1); edge(s, 'x', z1 - 0.2, -W, W, [], 0.4); edge(s, 'x', z0 + 0.2, -W, W, [[-2.4, 2.4]]);
    const ring = (r0: number, r1: number, c: THREE.ColorRepresentation, mat: THREE.Material, y: number) => s.b.geo(mat, new THREE.RingGeometry(r0, r1, 56).rotateX(-Math.PI / 2), 0, y, zc, { color: c });
    ring(6.6, 7.0, 0xd8dbe2, mats.matte, 0.014); ring(5.3, 5.5, 0xe0a512, mats.matte, 0.014); for (const x of [-1.5, 1.5]) s.b.box(mats.matte, x, 0, zc, 0.6, 0.014, 4.6, { color: 0xd8dbe2 }); s.b.box(mats.matte, 0, 0, zc, 3, 0.014, 0.6, { color: 0xd8dbe2 });
    for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; s.b.cyl(mats.glow, Math.cos(a) * 7.4, 0, zc + Math.sin(a) * 7.4, 0.11, 0.05, { seg: 10, color: hdr(i % 5 ? '#4dff9d' : '#ffffff', 2.6) }); }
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
  const onTrain = last.field();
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
    for (const [x, w, h, st] of [[-46, 26, 34, 2], [-16, 22, 52, 0], [12, 24, 40, 1], [42, 26, 60, 3], [72, 22, 38, 2], [-76, 24, 58, 1]] as const) { s.b.box(mats.facades[st], x, -90, TRAIN_Z - 52, w, 90 + h, 24, { color: pick(r, tints) }); s.b.box(mats.glow, x, h, TRAIN_Z - 52, w + 0.4, 0.5, 24.4, { color: hdr(pick(r, ['#ff2f7d', '#22d3ff', '#ffb02e']), 1.6) }); beacon(s, x, h, TRAIN_Z - 52); }
    s.screen(-16, 20, TRAIN_Z - 39.8, 12, 24, 0, 3.7); s.screen(12, 14, TRAIN_Z - 39.8, 20, 10, 0, 1.0); s.screen(42, 22, TRAIN_Z - 39.8, 20, 10, 0, 2.4);
  }
  const under = TRAIN_TOP - 3.6;
  train.b.box(mats.concrete, 0, under - 1.5, TRAIN_Z, 560, 1.3, 7, { color: 0x7a808d }); for (const e of [-1, 1]) { train.b.box(mats.concrete, 0, under - 0.2, TRAIN_Z + e * 3.4, 560, 0.8, 0.3, { color: 0x9aa0ac }); train.b.box(mats.glow, 0, under - 0.9, TRAIN_Z + e * 3.53, 560, 0.08, 0.05, { color: hdr('#ffcf5e', 2) }); train.b.box(mats.metal, 0, under - 0.2, TRAIN_Z + e * 0.8, 560, 0.16, 0.1, { color: 0x8b919d }); }
  train.add(0, TRAIN_TOP - 3.4, TRAIN_Z, 400, 3.4, 4.8, { kind: 'metal' });
  /** Once aboard, nobody walks off the roof while the mission ends. */
  const rails = [-1, 1].map((e) => world.add(0, TRAIN_TOP, TRAIN_Z + e * 2.5, 400, 4, 0.2, { bulletproof: false })); for (const b of rails) b.enabled = false;
  const carriage = new Sculpt(); carriage.plain = true;
  {
    const c = carriage, y = TRAIN_TOP; // The Nightline from above: dark green, warm windows, a walkway along the roof
    c.box(SURF.paint, 0x24443f, 0, y - 1.75, 0, 22.2, 2.9, 4.6, { r: 0.1 }); c.box(SURF.satin, 0x1d2a2c, 0, y - 0.2, 0, 22, 0.4, 4.2, { r: 0.05 }); c.box(SURF.metal, 0x59606c, 0, y - 0.03, 0, 21, 0.06, 1.1); for (let i = 0; i < 26; i++) c.box(SURF.metal, 0x353a44, -10.2 + i * 0.82, y + 0.004, 0, 0.05, 0.012, 1.0);
    for (const e of [-1, 1]) { c.box(SURF.paint, 0x7a2028, 0, y - 2.5, e * 2.32, 22, 0.24, 0.04); for (let i = 0; i < 8; i++) c.box(SURF.glow, hdr('#ffc27a', 1.5), -9.6 + i * 2.75, y - 1.35, e * 2.32, 2.0, 1.0, 0.03); c.box(SURF.glow, hdr('#ffcf5e', 2), 0, y - 0.42, e * 2.2, 21.4, 0.05, 0.05); for (let i = 0; i < 3; i++) c.box(SURF.satin, 0x6d737f, -7 + i * 7, y + 0.18, e * 1.4, 2.6, 0.4, 0.9, { r: 0.08 }); }
    c.box(SURF.rubber, 0x15171b, 11.6, y - 1.8, 0, 1.4, 2.6, 2.6); for (const x of [-7.6, 7.6]) c.box(SURF.metal, 0x23262d, x, y - 3.35, 0, 4.2, 0.4, 2.4); c.bake();
  }
  const cars = new THREE.InstancedMesh(carriage.merge(), mats.model, 18); cars.frustumCulled = false; train.group.add(cars);
  const piers = new Sculpt(); piers.plain = true; for (let i = 0; i < 12; i++) piers.box(SURF.concrete, 0x6d737f, (i - 5.5) * 40, under - 42, TRAIN_Z, 3, 82, 4.4); const pierMesh = piers.build(mats.model); train.group.add(pierMesh);

  // ---- The city all round, never reachable: one block, repeated -------------------
  const blocks: THREE.Group[] = [];
  {
    const s = new Stage(world, lights), hang = (x: number, y: number, z: number, w: number, h: number, ry: number) => { s.b.box(mats.metal, x - Math.sin(ry) * 0.25, y - h / 2 - 0.3, z - Math.cos(ry) * 0.25, Math.abs(Math.sin(ry)) > 0.5 ? 0.4 : w + 0.6, h + 0.6, Math.abs(Math.sin(ry)) > 0.5 ? w + 0.6 : 0.4, { color: 0x1b1d25 }); s.screen(x, y, z, w, h, ry, 100 + r() * 90); };
    for (const side of [-1, 1]) for (const [near, step, high] of [[62, 27, 34], [104, 33, 62], [160, 42, 95], [225, 50, 120]] as const) for (let z = -BLOCK / 2; z < BLOCK / 2 - step * 0.5; z += step) {
      const w = step * (0.5 + r() * 0.25), d = step * (0.5 + r() * 0.25), x = side * (near + w / 2 + r() * 8), zc = z + step / 2 + (r() - 0.5) * 5, h = -6 + Math.pow(r(), 1.6) * high, style = Math.floor(r() * 4), low = -FLOOR * 44;
      if (Math.abs(zc + 66) < 17 + d / 2) continue; // The railway needs a way through
      s.b.box(mats.facades[style], x, low, zc, w, h - low, d, { color: pick(r, tints), uvShift: [Math.floor(r() * 8) / 8, Math.floor(r() * 16) / 16] }); s.b.box(mats.concrete, x, h, zc, w + 0.6, 0.9, d + 0.6, { color: 0x4a4e59 });
      if (r() < 0.45) s.b.box(mats.glow, x, h + 0.2, zc, w + 0.8, 0.4, d + 0.8, { color: hdr(pick(r, ['#ff2f7d', '#22d3ff', '#ffb02e', '#7a4dff']), 1.6) });
      if (h > 12) { const h2 = h * (0.2 + r() * 0.4); s.b.box(mats.facades[(style + 1) % 4], x, h + 0.9, zc, w * 0.62, h2, d * 0.66, { color: pick(r, tints) }); if (r() < 0.6) beacon(s, x, h + h2 + 0.9, zc, 7); for (const e of [-1, 1]) if (r() < 0.5) s.b.box(mats.glow, x - side * (w / 2 + 0.05), -26, zc + e * (d / 2 - 0.3), 0.16, h + 24, 0.16, { color: hdr(pick(r, ['#ff2f7d', '#22d3ff', '#7a4dff']), 1.2) }); }
      if (near < 110 && r() < 0.62 && h > -2) { const tall = r() < 0.45, sw = Math.min(d - 1, tall ? 7 : 14), sh = tall ? sw * 2 : sw / 2; hang(x - side * (w / 2 + 0.3), Math.min(h - sh / 2 - 1.5, -2 + r() * 12), zc, sw, sh, side > 0 ? -Math.PI / 2 : Math.PI / 2); }
    }
    s.build(mats); blocks.push(s.group); for (let i = 0; i < 2; i++) { const g = new THREE.Group(); s.group.traverse((o) => { if (o instanceof THREE.Mesh) { const m = new THREE.Mesh(o.geometry, o.material); m.matrixAutoUpdate = false; g.add(m); } }); blocks.push(g); }
    scene.add(...blocks);
  }

  for (const s of stages) { s.build(mats); scene.add(s.group); }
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
    for (const o of roofs.small) o.visible = climbed > 16; // Far overhead until then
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
    reach: 23, theirAim: 0.68, scene, collision: world, nav, lights, mats, pads, mirror, unmirrored: [rain.mesh, clouds.mesh, ...stages.flatMap((s) => s.small), ...flyers.beams], tint: [0.9, 1.0, 1.1], sway, slip,
    get footstep() { return footstep; }, get climbed() { return climbed; }, get flight() { return flight; },
    ride, fly,
    dropOff(side, z) { const v = vans.find((q) => q.t > 7) ?? vans[0]; Object.assign(v, { t: 0, side, z }); },
    openLast() { heli.switch(offPad, true); },
    board() { boarded = true; for (const b of rails) b.enabled = true; },
    update(dt, time, eye) {
      screens.uniforms.uTime.value = time;
      footstep = eye.z > PLACE.cage[1] || (eye.z < PLACE.barge[0] + 4 && eye.z > PLACE.barge[1] - 4) || eye.y < -2 ? 'metal' : 'wet';
      // In the cloud, half way up, there is nothing but grey
      const cloudY = CLOUD + CLIMB - climbed, veil = rideT > 0 && rideT < LIFT_SECS ? smooth(9, 1.5, Math.abs(cloudY - 3)) : 0;
      fog.density = THIN + veil * 0.075; sky.material.uniforms.uVeil.value = veil; screens.uniforms.uDensity.value = fog.density; sky.position.copy(eye);
      if (boarded) { drift += TRAIN_SPEED * dt; for (const s of [last, heli]) s.group.position.x = drift; } else rolled += TRAIN_SPEED * dt;
      clouds.update(time, eye, cloudY, fog.density); if (boarded) clouds.shift.x = drift;
      const slide = rideAt(flight), base = slide + Math.round((eye.z - slide) / BLOCK) * BLOCK; blocks.forEach((g, i) => g.position.set((flight < RIDE_SECS ? driftAt(flight) : 0) + drift, CLIMB - climbed, base + (i - 1) * BLOCK));
      if (train.group.visible) { for (let i = 0; i < cars.count; i++) cars.setMatrixAt(i, m4.makeTranslation((i - 8.5) * CAR - (rolled % CAR), 0, TRAIN_Z)); cars.instanceMatrix.needsUpdate = true; pierMesh.position.x = drift % 40; }
      for (const g of gates) { g.up += ((g.open ? 1 : 0) - g.up) * Math.min(1, dt * 4); g.mesh.position.y = g.up * 2.75; }
      for (const v of vans) {
        v.t += dt; v.g.visible = v.t < 7; if (!v.g.visible) continue;
        // In from ahead, a pause beside the deck, and away
        const come = smooth(0, 2.4, v.t), go = smooth(3.6, 7, v.t); v.g.position.set(v.side * (6.9 + (1 - come) * 26 + go * go * 30), 0.1 + (1 - come) * 9 + go * go * 16 + Math.sin(time * 2) * 0.06, v.z - (1 - come) * 46 + go * go * 70);
        v.g.rotation.set(go * 0.12, Math.PI * (1 - come) + 0.001, v.side * ((1 - come) * 0.4 - go * 0.45));
      }
      flyers.group.position.set(drift * 0.4, 0, eye.z); flyers.update(dt, time, eye);
      const roofed = rainRoof(climbed); rain.mesh.material.uniforms.uRoof.value.set(roofed ? 12 : 0, 3.9, -1e6, PLACE.tower[1]);
      rain.update(dt, eye); pads.update(dt, time); lights.update(dt, eye);
    },
  };
}

/** Rain stays out of the tower until the lift has left it. */
const rainRoof = (climbed: number) => climbed < 6;
