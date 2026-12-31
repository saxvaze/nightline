import * as THREE from 'three';
import { Batcher } from '../world/Batcher';
import { CollisionWorld, type Box } from '../world/Collision';
import { LightPool, type Lamp } from '../world/LightPool';
import { LooseThings, type Put, type ThingName } from '../world/looseThings';
import { Breakables } from '../world/breakables';
import { PRINTS, boat, cable, cableTray, cans, chair, coats, crag, desk, dish, drift, drums, foldedBunk, fuseBox, GENERATOR, generator, groomer, iceSlabs, icicles, lampPole, lockers, logWall, mast, paintFrost, paintPrints, planks, racks, radioSet, rug, shelves, skiRack, relayFront, transmitterDesk, snowCap, snowFence, snowRoof, stake, stove, toolBoard, wallGear, wallParts, woodPile, yagi, SNOW, type Gap } from '../world/alpine';
import { plantForest } from '../world/forest';
import { DETAIL } from '../world/detail';
import { hdr, makeMaterials, neonEnvironment } from '../world/materials';
import { NavGrid } from '../world/Nav';
import { PadField } from '../world/pads';
import { carriages } from '../world/nightline';
import { crate as crateShape, shieldBarrier } from '../world/props';
import { clamp, damp, seeded, smooth } from '../world/random';
import { SURF, Sculpt } from '../world/sculpt';
import { TouchPanel, panelCase } from '../world/touchPanel';
import { SignAtlas } from '../world/signs';
import { JP, LATIN, canvas, texture } from '../world/textures';
import type { GameMap } from './GameMap';
import { GUST, Eyes, GlowField, Blizzard, MOON, NIGHT, Valley, SnowBed, Spindrift, groundMesh, iceMaterial, makeAir, mountainSky, rockMaterial, swaying, treeSpots, type Glow } from './mountainScenery';
import { NORTH, SOUTH, edgeWalls, edgesAt, groundAt, iceEdge } from './mountainShape';
import { undergrowth } from './valleyScenery';
import { STORM, Storm, haze } from './storm';
import { OAK, OILED_OAK, OLD_WOOD, PAINTED, PLANED } from '../world/timber';

/** What the monitors in the control room show. */
export type OnAir = 'jammed' | 'sending' | 'live';

export interface MountainMap extends GameMap {
  storm: Storm;
  /** The glass to press on the generator and on the transmitter desk. */
  panels: { starter: TouchPanel; sender: TouchPanel };
  /** The steel shutter of the snow gallery. */
  gate: { open: boolean; set(open: boolean): void };
  generator: THREE.Vector3;
  console: THREE.Vector3;
  terrace: THREE.Vector3;
  /** Generator running: lamps come on one after another, all the way up. `at once` when continuing from a checkpoint. */
  setPower(on: boolean, atOnce?: boolean): void;
  setOnAir(state: OnAir, share?: number): void;
  /** How loud the generator is from here, 0 to 1. */
  engine(eye: THREE.Vector3): number;
  /** Whose visors shine through the snow. */
  watchers(list: { kind: string; yaw: number; eye(): THREE.Vector3 }[]): void;
  indoors(x: number, z: number): boolean;
  /** True with something solid between that place and the wind, or a roof over it. */
  sheltered(p: { x: number; y: number; z: number }): boolean;
  /** How hard the wind hits: more out on the ice. */
  exposure(x: number, z: number): number;
}

type Group = 'halt' | 'fire' | 'hut' | 'route' | 'station';
interface Bulb { glow: Glow; lamp: Lamp | null; group: Group; power: number; full: number; level: number; wait: number; color: THREE.Color; dead?: boolean }

const E = Math.PI / 2, WARM = '#ffb566';
/** x0, x1, z0, z1 of everything with a roof. */
const HUT = { x0: -1, x1: 9.4, z0: -122.4, z1: -113.6, h: 2.95 }, STATION = { x0: -13, x1: 9, z0: -248, z1: -234, h: 3.5 }, GALLERY = { x0: -3.6, x1: 3.6, z0: -149, z1: -138, h: 3.4 }, SHELTER = { x0: -5.5, x1: 2.5, z0: -4.6, z1: -1, h: 2.7 };
const ROOFS = [HUT, STATION, GALLERY, SHELTER];

export function buildMountain(renderer: THREE.WebGLRenderer): MountainMap {
  const r = seeded(1912), scene = new THREE.Scene(), air = makeAir();
  scene.fog = new THREE.FogExp2(NIGHT, 0.005);
  scene.userData.coarse = 26; // Crates and machines further away than this are drawn from a coarse copy
  scene.environment = neonEnvironment(renderer, 'snow'); scene.environmentIntensity = 0.3;
  const mats = makeMaterials({ wet: 0, rim: 0x1a2c44 }), world = new CollisionWorld(), lights = new LightPool(9);
  const b = new Batcher(), s = new Sculpt(), drifts: THREE.BufferGeometry[] = (s.drifts = []), signs = new SignAtlas(), glows = new GlowField(), storm = new Storm();
  const stone = rockMaterial(air), lakeIce = iceMaterial(air);
  const hemi = new THREE.HemisphereLight(0x4f74bd, 0x6a7fae, 0.76), moon = new THREE.DirectionalLight(0xdfe6ff, 1.5);
  moon.position.copy(MOON).multiplyScalar(100); lights.castMoon(moon, 34);
  const valley = new Valley(air), sky = mountainSky(air);
  scene.add(sky, valley.group, lights.group, hemi, moon);

  const solid = (x: number, y: number, z: number, w: number, h: number, d: number, kind: Box['kind'] = 'concrete') => world.add(x, y, z, w, h, d, { kind });
  const unseen = (x: number, y: number, z: number, w: number, h: number, d: number) => world.add(x, y, z, w, h, d, { bulletproof: false });

  // ---- Lamps ---------------------------------------------------------------
  const bulbs: Bulb[] = [];
  /** A light that belongs to a group which can be switched. `reach` 0 only glows. */
  const bulb = (x: number, y: number, z: number, group: Group, o: { color?: string; power?: number; reach?: number; size?: number; glow?: number; flicker?: number; matters?: number; drop?: number } = {}) => {
    const color = o.color ?? WARM, lamp = o.reach === 0 ? null : lights.add({ x, y: y - (o.drop ?? 0.25), z, color, power: o.power ?? 26, range: o.reach ?? 13, flicker: o.flicker, matters: o.matters, on: false });
    const glow = glows.add({ x, y, z, color, size: o.size ?? 0.75, power: 0 });
    bulbs.push({ glow, lamp, group, power: 0, full: o.glow ?? 1.1, level: 0, wait: 0, color: hdr(color, 4.5) });
  };
  const pole = (x: number, z: number, arm: number, group: Group = 'route') => { const p = lampPole(s, x, z, arm); solid(x, 0, z, 0.24, 4.4, 0.24); bulb(p.x, p.y, p.z, group, { power: 34, reach: 14 }); return new THREE.Vector3(x, 4.05, z); };

  // ---- Things that break, and things printed on paper ------------------------
  const breakables = new Breakables(), [frost, fg] = canvas(256, 256), [sheet, pg] = canvas(1024, 1024); paintFrost(fg, 256); paintPrints(pg, LATIN, JP);
  const glass = new THREE.MeshStandardMaterial({ map: texture(frost, true, false), color: 0xcfe0f4, transparent: true, roughness: 0.12, metalness: 0, depthWrite: false, side: THREE.DoubleSide, emissive: 0xffb060, emissiveIntensity: 0.03 }), prints = new THREE.MeshStandardMaterial({ map: texture(sheet, true, false), roughness: 0.86, vertexColors: true, color: 0x8f8a80 });
  /** A pane of its own, so it can be shot out. `ry` 0 lies along x. */
  const frosted = (x: number, y: number, z: number, w: number, h: number, ry: number, into: [number, number, number]) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass); p.position.set(x, y, z); p.rotation.y = ry; p.userData.noShadow = true; p.renderOrder = 2; scene.add(p); breakables.add({ kind: 'pane', at: { x, y, z }, size: ry ? { x: 0.06, y: h, z: w } : { x: w, y: h, z: 0.06 }, hits: 3, mesh: p, draught: { x: into[0], y: into[1], z: into[2] }, color: 0xcfe4ff }); };
  /** Something on paper, pinned or framed, on a wall that faces `ry`. */
  const print = (k: keyof typeof PRINTS, x: number, y: number, z: number, h: number, ry: number, frame?: number) => { const [u0, v0, u1, v1] = PRINTS[k], w = (h * (u1 - u0)) / (v1 - v0), nx = Math.sin(ry), nz = Math.cos(ry), o = frame === undefined ? 0.01 : 0.034; if (frame !== undefined) s.box(PAINTED, frame, x + nx * 0.016, y, z + nz * 0.016, w + 0.07, h + 0.07, 0.03, { ry, r: 0.008 }); b.panel(prints, x + nx * o, y, z + nz * o, w, h, { ry, region: [u0, v0, u1, v1] }); };
  const bottles: [number, number, number][] = [], fringe: [x: number, y: number, z: number, k: number][] = [];

  // ---- Cover ---------------------------------------------------------------
  const rock = (x: number, z: number, w: number, h: number, d: number) => { crag(s, (g) => b.put(stone, g), x, z, w * 1.07, h * 1.03, d * 1.07, Math.round(x * 13 + z * 7), true); solid(x, 0, z, w * 0.94, h * 0.72, d * 0.94); solid(x, h * 0.72, z, w * 0.76, h * 0.28, d * 0.76); };
  const fence = (x: number, z: number, turned = false) => { snowFence(s, x, z, turned, Math.round(x * 5 + z)); solid(x, 0, z, turned ? 0.4 : 3, 0.95, turned ? 3 : 0.4, 'soft'); world.add(x, 0.95, z, turned ? 0.2 : 3, 0.22, turned ? 3 : 0.2, { kind: 'soft', bulletproof: false }); };
  const ice = (x: number, z: number, w: number, h: number, d: number) => { iceSlabs((g) => b.put(lakeIce, g), x, z, w, h, d, Math.round(x * 11 + z * 3)); solid(x, 0, z, w - 0.1, h * 0.82, d - 0.1, 'glass'); };
  const crate = (x: number, z: number, w: number, h: number, d: number, color = 0x55606f, cap = true) => { crateShape(s, color === 0x7a5230 ? 'wood' : 'case', x, 0, z, w, h, d, color); if (cap) snowCap(s, x, h - 0.02, z, w, d, 0.12, Math.round(x + z)); solid(x, 0, z, w, h, d, 'metal'); };
  const shield = (x: number, z: number, turned = false) => { shieldBarrier(s, x, z, turned); solid(x, 0, z, turned ? 0.34 : 2.6, 1.05, turned ? 2.6 : 0.34, 'metal'); drift(s, x + 0.3, z, turned ? 0.5 : 1.3, turned ? 1.3 : 0.5, 0.2); };
  const wood = (x: number, z: number, w: number, h: number, d: number) => { woodPile(s, x, z, w, h, d, Math.round(x * 3 + z)); solid(x, 0, z, w, h, d, 'soft'); };
  const cat = (x: number, z: number, ry: number) => {
    groomer(s, x, z, ry); const turned = Math.abs(Math.sin(ry)) > 0.7, f = Math.abs(ry) > 2 || ry === E ? -1 : 1;
    solid(x, 0, z, turned ? 4.4 : 2.7, 1.1, turned ? 2.7 : 4.4, 'metal'); // Tracks and body
    solid(x + (turned ? -f * 0.5 : 0), 1.1, z + (turned ? 0 : -f * 0.5), turned ? 1.9 : 1.75, 1.2, turned ? 1.75 : 1.9, 'metal'); // Cab
    bulb(x - Math.sin(ry) * 1.3, 2.3, z - Math.cos(ry) * 1.3, 'fire', { color: '#8fc4ff', power: 14, reach: 9, size: 0.6, glow: 0.7 });
  };

  // ---- 1: the halt -----------------------------------------------------------
  {
    // The Nightline, stopped at the platform. Three carriages with people-sized windows, warm inside.
    const Z = 5.75; carriages(b, s, mats, Z, [-23.6, 0, 23.6], (x, y, z) => bulb(x, y, z, 'halt', { color: '#ffb873', power: 15, reach: 8, size: 0.01, glow: 0, drop: 0 }));
    signs.place(b, mats.metal, signs.add('夜行 NIGHTLINE', '#ffd9a0', { size: 56, plate: '#152522', frame: false }), -5.5, 0.45, Z - 0.05, 0.32, Math.PI, 0.04, 0.2);
    solid(0, -0.5, Z + 1.5, 70, 3.8, 3, 'metal'); unseen(0, 3.3, SOUTH + 1.2, 70, 12, 2.4); unseen(0, 0, SOUTH + 0.35, 70, 3.3, 0.4);
    // Platform edge
    b.box(mats.concrete, 0, -1.2, 5.3, 60, 1.21, 0.5, { color: 0x6b7280 }); b.box(mats.matte, 0, 0.012, 4.55, 48, 0.02, 0.42, { color: 0xb5861f }); for (let x = -23; x < 24; x += 0.42) s.box(SURF.concrete, 0xcf9d2a, x, 0.03, 4.55, 0.3, 0.025, 0.3, { r: 0.01 });

    // Waiting room: open to the train, boards on the other sides
    const { x0, x1, z0, z1, h } = SHELTER, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, k = seeded(12);
    const boards = (x: number, z: number, along: boolean, len: number, gaps: Gap[], out: number) => { for (const [a, e, y0, y1] of wallParts(len, h, gaps)) { for (let t = a; t < e - 0.02; t += 0.18) { const bw = Math.min(0.18, e - t), c = new THREE.Color(0x4f5d58).multiplyScalar(0.7 + k() * 0.5); s.box(PAINTED, c, along ? x : x + t + bw / 2, (y0 + y1) / 2, along ? z + t + bw / 2 : z, along ? 0.05 : bw - 0.012, y1 - y0, along ? bw - 0.012 : 0.05, { r: 0.006 }); } solid(along ? x : x + (a + e) / 2, y0, along ? z + (a + e) / 2 : z, along ? 0.2 : e - a, y1 - y0, along ? e - a : 0.2, 'soft'); for (const y of [0.12, 1.1, h - 0.15]) if (y > y0 && y < y1) s.box(PAINTED, 0x33413d, along ? x + out * 0.05 : x + (a + e) / 2, y, along ? z + (a + e) / 2 : z + out * 0.05, along ? 0.06 : e - a, 0.12, along ? e - a : 0.06, { r: 0.01 }); } s.bake(); };
    boards(x0, z0, false, w, [[4.6, 6.4, 1.15, 2.05]], -1); boards(x0, z0, true, d, [], -1); boards(x1, z0, true, d, [[1.2, 2.4, 1.15, 2.05]], 1);
    for (const e of [x0 + 0.08, cx, x1 - 0.08]) { s.box(PAINTED, 0x35443f, e, h / 2, z1, 0.14, h, 0.14, { r: 0.02 }); solid(e, 0, z1, 0.16, h, 0.16); }
    s.box(PAINTED, 0x35443f, cx, h - 0.1, z1, w, 0.16, 0.16, { r: 0.02 }); b.box(mats.matte, cx, h, cz + 0.2, w + 0.9, 0.12, d + 1.2, { color: 0x3a4744 }); snowRoof(s, cx, h + 0.11, cz + 0.2, w + 0.9, d + 1.2, 0.4, 9); for (const [t, k] of [[-4.2, 1], [-0.6, 0.8], [1.4, 1.2]]) fringe.push([t, h - 0.01, z1 + 0.8, k]); icicles(s, x0 - 0.3, x1 + 0.3, h, z1 + 0.78, 4); solid(cx, h, cz + 0.2, w + 0.9, 0.5, d + 1.2); unseen(cx, h + 0.5, cz + 0.2, w + 0.9, 10, d + 1.2);
    b.box(mats.matte, cx, 0, cz, w, 0.03, d, { color: 0x1d1713 }); planks(s, 'flat', x0, x1, 0.02, 0.045, z0, z1, 0.19, 0x6b5746, 3); planks(s, 'flat', x0, x1, h - 0.03, h - 0.01, z0, z1, 0.2, 0x57493c, 4); for (let t = x0 + 1; t < x1; t += 1.5) s.box(OILED_OAK, 0x3c332b, t, h - 0.1, cz, 0.09, 0.14, d, { r: 0.012 });
    print('times', -3.9, 1.62, z0 + 0.06, 0.78, 0, 0x24332f); print('poster', -2.3, 1.62, z0 + 0.06, 0.78, 0, 0x24332f); print('clock', x0 + 0.045, 2.05, cz, 0.36, E, 0x15171c); wallGear(s, x0 + 0.04, cz + 0.7, E); frosted(x0 + 5.5, 1.6, z0, 1.8, 0.9, 0, [0, 0, 1]); frosted(x1, 1.6, z0 + 1.8, 1.2, 0.9, E, [-1, 0, 0]);
    for (const e of [4.6, 5.5, 6.4]) s.box(PAINTED, 0x3d4f49, x0 + e, 1.6, z0, 0.07, 0.96, 0.1, { r: 0.012 }); for (const y of [1.15, 2.05]) { s.box(PAINTED, 0x3d4f49, x0 + 5.5, y, z0, 1.94, 0.07, 0.13, { r: 0.012 }); s.box(PAINTED, 0x3d4f49, x1, y, z0 + 1.8, 0.13, 0.07, 1.34, { r: 0.012 }); } for (const t of [1.2, 2.4]) s.box(PAINTED, 0x3d4f49, x1, 1.6, z0 + t, 0.1, 0.96, 0.08, { r: 0.012 });
    s.box(OAK, 0x6b4a32, cx - 0.4, 0.45, z0 + 0.42, 5.2, 0.06, 0.42, { r: 0.015 }); for (const e of [-2.6, 0, 2]) s.box(SURF.metal, 0x3a404a, cx - 0.4 + e, 0.22, z0 + 0.42, 0.06, 0.44, 0.36, { r: 0.01 }); solid(cx - 0.4, 0, z0 + 0.42, 5.2, 0.48, 0.42, 'soft');
    s.rod(SURF.paint, 0x2f5548, cx, h - 0.35, cz + 0.3, 0.26, 0.15, { top: 0.06, seg: 18 }); s.rod(SURF.metal, 0x3a404a, cx, h - 0.14, cz + 0.3, 0.015, 0.3, { seg: 6 }); bulb(cx, h - 0.45, cz + 0.3, 'halt', { power: 34, reach: 12 });
    signs.place(b, mats.metal, signs.add('風峰口 KAZAMINE-GUCHI', '#eef4ff', { size: 74, plate: '#18324a' }), cx, h + 0.02, z1 + 0.92, 0.56, 0, 0.08, 0.14); s.bake();
    // Name board and height, for whoever comes from the snowfield side
    pole(-13, 1.6, -E, 'halt'); pole(12.5, 1.2, -E, 'halt'); crate(8.6, -3.8, 1.9, 1.3, 1.3, 0x7a5230); crate(7.2, -4.9, 1.2, 0.95, 1.2, 0x55606f); crate(9, -5.4, 1.2, 1.9, 1.3, 0x7a5230);
  }
  /** A post with the height above the sea. It is how the player knows the climb is a climb. */
  const height = (x: number, z: number, ry: number, name: string, metres: number) => { s.rod(SURF.metal, 0x59616e, x, 1.05, z, 0.045, 2.1, { seg: 9 }); const fx = x + Math.sin(ry) * 0.085, fz = z + Math.cos(ry) * 0.085; signs.place(b, mats.metal, signs.add(name, '#eef4ff', { size: 58, plate: '#18324a' }), fx, 1.95, fz, 0.34, ry, 0.05, 0.13); signs.place(b, mats.metal, signs.add(`標高 ${metres} m`, '#ffd9a0', { size: 50, plate: '#10161d', frame: false }), fx, 1.58, fz, 0.26, ry, 0.05, 0.13); solid(x, 0, z, 0.2, 2, 0.2, 'metal'); };
  height(4.6, -37.2, 0.25, '風峰中継所 →', 1240); height(-5.6, -103.5, -0.25, '発電小屋 HUT', 1470); height(-4.7, -152.5, -0.3, '氷湖 ICE', 1610); height(4.6, -205.5, 0.3, '風峰中継所 RELAY', 1742);

  for (const [x, z, w, h, d] of [[-13, -9.5, 3.4, 1.35, 2], [2.5, -13.5, 2.6, 1.25, 1.7], [13.5, -18, 3.4, 2.1, 2.6], [-15.5, -21, 3.6, 2.3, 3], [-3.5, -27, 3, 1.3, 1.9], [-2.2, -40.5, 7.4, 3.6, 4.4]] as const) rock(x, z, w, h, d);
  fence(-7, -16.5); fence(8, -23.5); wood(2.6, -21.5, 3.2, 1.2, 1.1);

  // ---- 2: the snowfield --------------------------------------------------------
  cat(3.5, -66, 0.0);
  for (const [x, z, w, h, d] of [[-13.5, -54, 3.4, 2.3, 3], [9.5, -53.5, 3, 1.3, 2], [-8, -75, 4, 2.4, 2.8], [15.5, -61, 3.6, 2.6, 4], [16.5, -80, 3, 2.1, 3.2], [-17.5, -83, 3.2, 1.35, 2.4], [6, -90.5, 3.4, 1.3, 1.9], [0.8, -100.8, 7.6, 3.8, 4]] as const) rock(x, z, w, h, d);
  fence(-3.5, -57); fence(-12.5, -65.5); fence(11, -71.5); fence(1.5, -80); fence(-5, -88.5); crate(-12, -91, 2, 1.25, 1.4, 0xb9c1cc); crate(-10.3, -91.6, 1.1, 0.9, 1.1, 0x55606f); crate(12.6, -87, 1.5, 1.2, 1.5, 0xb9c1cc);

  const starter = new TouchPanel({ w: 0.62, h: 0.4, look: 'bars', name: 'KAZAMINE  発電機 2', before: ['OFF', 'Hut and mast lamps'], after: ['ON', 'Warming up'] }), sender = new TouchPanel({ w: 0.92, h: 0.46, look: 'wave', name: 'KAZAMINE RELAY  送信', before: ['JAMMED', 'All channels held by Orison'], after: ['SENDING', 'All channels'] });
  const dials: TouchPanel[] = [];
  // ---- 3: the generator hut ------------------------------------------------------
  const { x0: hx0, x1: hx1, z0: hz0, z1: hz1, h: hh } = HUT, hw = hx1 - hx0, hd = hz1 - hz0, hcx = (hx0 + hx1) / 2, hcz = (hz0 + hz1) / 2;
  {
    const south: Gap[] = [[1.3, 3.3, 0, 2.2], [6, 7.8, 1, 1.95]], north: Gap[] = [[2.2, 4, 1, 1.95], [6.9, 8.9, 0, 2.2]], west: Gap[] = [[3.4, 5.4, 1, 1.95]], east: Gap[] = [[3.4, 5.4, 1, 1.95]];
    const wall = (x: number, z: number, along: boolean, len: number, gaps: Gap[], seed: number, out: 1 | -1) => { logWall(s, x, z, along, len, hh, gaps, seed, out); for (const [a, e, y0, y1] of wallParts(len, hh, gaps)) solid(along ? x : x + (a + e) / 2, y0, along ? z + (a + e) / 2 : z, along ? 0.34 : e - a, y1 - y0, along ? e - a : 0.34, 'soft'); };
    wall(hx0, hz1, false, hw, south, 1, 1); wall(hx0, hz0, false, hw, north, 2, -1); wall(hx0, hz0, true, hd, west, 3, 1); wall(hx1, hz0, true, hd, east, 4, -1);
    b.box(mats.matte, hcx, 0, hcz, hw, 0.03, hd, { color: 0x1a130f }); planks(s, 'flat', hx0, hx1, 0.02, 0.045, hz0, hz1, 0.21, 0x6a5442, 5); planks(s, 'flat', hx0, hx1, hh - 0.045, hh - 0.02, hz0, hz1, 0.24, 0x5a4838, 6);
    // Roof: two slopes under half a metre of snow, gable ends of planks
    const rise = 1.55, half = hd / 2 + 0.75, lean = Math.atan2(rise, half), len = Math.hypot(rise, half);
    for (const e of [-1, 1]) {
      const y = hh + rise / 2 + 0.02, z = hcz + (e * half) / 2; s.box(OLD_WOOD, 0x3b2a20, hcx, y, z, hw + 1.4, 0.12, len, { rx: e * lean, r: 0.02 }); snowRoof(s, hcx, y + 0.055, z, hw + 1.4, len, 0.36, 21 + e, e * lean, 0.17); for (const [t, k] of e > 0 ? [[-0.6, 1.1], [3.3, 0.9], [8.6, 1.2]] : [[0.4, 1], [4.6, 1.2]]) fringe.push([t, hh - 0.03, hcz + e * (half + 0.03), k]); icicles(s, hx0 - 0.6, hx1 + 0.6, hh - 0.02, hcz + e * (half + 0.02), 20 + e);
      const gable = new THREE.Shape(); gable.moveTo(-hd / 2, 0); gable.lineTo(hd / 2, 0); gable.lineTo(0, rise); const g = new THREE.ExtrudeGeometry(gable, { depth: 0.12, bevelEnabled: false }); g.rotateY(E); s.add(g, OLD_WOOD, 0x4a3426, { x: e < 0 ? hx0 - 0.05 : hx1 - 0.06, y: hh - 0.02, z: hcz }); for (let i = -4; i <= 4; i++) s.box(OLD_WOOD, 0x2f2119, e < 0 ? hx0 - 0.09 : hx1 + 0.09, hh + (rise * (1 - Math.abs(i) / 5)) / 2 - 0.05, hcz + i * 0.86, 0.04, rise * (1 - Math.abs(i) / 5), 0.06, { r: 0.008 });
    }
    snowRoof(s, hcx, hh + rise + 0.12, hcz, hw + 1.42, 1.0, 0.34, 23, 0, 0.17); for (let x = hx0 + 1.4; x < hx1; x += 2.5) s.box(OILED_OAK, 0x3b2a20, x, hh - 0.08, hcz, 0.2, 0.22, hd, { r: 0.03 });
    b.box(mats.matte, hcx, hh, hcz, hw, 0.05, hd, { color: 0x3b2a20 }); solid(hcx, hh, hcz, hw + 1.2, 0.6, hd + 1.4, 'soft'); unseen(hcx, hh + 0.6, hcz, hw + 1.2, 11, hd + 1.4);
    s.box(SURF.concrete, 0x5b6068, hx0 + 0.9, hh + 1.6, hz0 + 1.2, 0.6, 2.2, 0.6, { r: 0.03 }); snowCap(s, hx0 + 0.9, hh + 2.66, hz0 + 1.2, 0.6, 0.6, 0.14, 8); s.bake();
    generator(s, 6.6, -117.9, 0); starter.place(6.6 + GENERATOR.x, GENERATOR.y, -117.9, -Math.PI / 2, GENERATOR.lean); panelCase(s, starter); s.bake(); scene.add(starter.mesh); solid(6.6, 0, -117.9, 2.7, 1.35, 1.1, 'metal'); s.rod(SURF.metal, 0x5a5148, 7.62, 2.1, -117.42, 0.055, 1.7, { seg: 10 });
    stove(s, hx0 + 0.75, hz0 + 0.8, 0.9, hh); solid(hx0 + 0.75, 0, hz0 + 0.8, 0.66, 1.1, 0.66, 'metal'); bulb(hx0 + 1.15, 0.62, hz0 + 1.25, 'fire', { color: '#ff7a30', power: 9, reach: 6, size: 0.5, glow: 0.8, drop: 0, flicker: 0.12 });
    desk(s, 0.05, -117.2, true, 1.9, 3); solid(-0.2, 0, -117.2, 0.9, 0.78, 1.9, 'soft'); s.box(OILED_OAK, 0x5d4030, 3.65, 1.62, hz1 - 0.32, 2, 0.05, 0.3, { r: 0.01 }); for (let i = 0; i < 6; i++) s.rod(SURF.paint, [0xb8322c, 0xd9dde0, 0x2f5548, 0xc79a2e][i % 4], 2.9 + i * 0.3, 1.74, hz1 - 0.32, 0.07, 0.19, { seg: 12 }); s.bake();
    { // What the keeper needs through a winter: tools, food, fuel, a bed, a map, the way out
      const S = hz1 - 0.16, N = hz0 + 0.16, W = hx0 + 0.16, EE = hx1 - 0.16; toolBoard(s, 3.65, 1.22, S, Math.PI, 2); s.box(PLANED, 0x6b5138, 3.65, 0.76, S - 0.17, 1.95, 0.06, 0.34, { r: 0.012 }); cans(s, 3.65, S - 0.02, Math.PI, [0x7a2f24, 0x3e4f3a, 0x3e4f3a, 0x7a2f24]);
      for (const [y, c] of [[0.72, 0x8c3a30], [1.72, 0x2f4d66]]) foldedBunk(s, 8.15, y, S, Math.PI, c); skiRack(s, W, -114.75, E, 3, 4); coats(s, W, -120.1, E, [0x5a3b2a, 0x31473f, 0x3d4350], 6); wallGear(s, 4.55, N, 0); shelves(s, 0.95, N, 0, 1.5, [[2.2, 'tins']], 7);
      fuseBox(s, EE, -120.6, -E, hh, 3); print('route', EE, 1.62, -115.4, 0.8, -E, 0x3b2a1e); print('month', EE, 1.7, -114.2, 0.42, -E);
      cable(s, [[7.95, 0.5, -117.9], [8.3, 0.08, -118.3], [8.9, 0.065, -119.1], [9.1, 0.07, -120.3], [9.2, 0.3, -120.6], [9.2, 1.08, -120.62]], 0.02); rug(s, 2.6, -118.2, 2.5, 1.5, [0x4e2724, 0x7d6c50, 0x26343c]);
      for (let i = 0; i < 13; i++) s.rod(SURF.wood, new THREE.Color(0x7a5a3c).multiplyScalar(0.75 + (i * 7 % 5) * 0.1), W + 0.17, 0.115 + Math.floor(i / 5) * 0.12, hz0 + 1.55 + (i % 5) * 0.135 + (Math.floor(i / 5) % 2) * 0.06, 0.062, 0.32, { axis: 'x', seg: 9 });
      radioSet(s, 0.0, 0.78, -117.55, E); chair(s, 0.42, -117.2, E); bottles.push([-0.2, 0.78, -118.05], [2.75, 1.645, hz1 - 0.32], [0.55, 2.215, N + 0.14], [1.45, 2.215, N + 0.12]); s.bake();
      for (const [a, z, d] of [[6.9, hz1, -1], [3.1, hz0, 1]] as const) { frosted(hx0 + a, 1.475, z, 1.74, 0.9, 0, [0, 0, d]); s.box(PAINTED, 0x36554d, hx0 + a, 1.475, z, 0.045, 0.92, 0.06, { r: 0.01 }); } for (const [x, d] of [[hx0, 1], [hx1, -1]] as const) { frosted(x, 1.475, hz0 + 4.4, 1.94, 0.9, E, [d, 0, 0]); s.box(PAINTED, 0x36554d, x, 1.475, hz0 + 4.4, 0.06, 0.92, 0.045, { r: 0.01 }); }
    }
    for (const [x, z] of [[2.4, -118], [6.6, -115.6]]) { s.rod(SURF.paint, 0x2f5548, x, hh - 0.42, z, 0.25, 0.15, { top: 0.06, seg: 18 }); s.rod(SURF.metal, 0x3a404a, x, hh - 0.2, z, 0.014, 0.34, { seg: 6 }); bulb(x, hh - 0.52, z, 'hut', { power: 22, reach: 9 }); }
    // A paraffin lamp by the door burns even without power, so the hut is found in a gust
    for (const [x, z, d] of [[hx0 + 3.75, hz1 + 0.4, 1], [hx0 + 6.4, hz0 - 0.4, -1]]) { s.box(SURF.metal, 0x4a4036, x, 2.12, z - d * 0.12, 0.05, 0.05, 0.3); s.rod(SURF.metal, 0x8a7446, x, 1.8, z, 0.075, 0.05, { seg: 12 }); s.rod(SURF.metal, 0x8a7446, x, 2.03, z, 0.07, 0.07, { top: 0.03, seg: 12 }); bulb(x, 1.91, z, 'fire', { color: '#ffa04a', power: 20, reach: 11, glow: 1.3, matters: 3, drop: 0 }); }
    s.rod(SURF.metal, 0x8a7446, 0.05, 0.84, -116.6, 0.075, 0.07, { seg: 12 }); s.rod(SURF.metal, 0x8a7446, 0.05, 1.08, -116.6, 0.07, 0.06, { top: 0.03, seg: 12 }); bulb(0.05, 0.97, -116.6, 'fire', { color: '#ffa04a', power: 16, reach: 11, glow: 0.9, size: 0.5, drop: -0.25 });
    signs.place(b, mats.metal, signs.add('発電小屋', '#ffd9a0', { size: 70, plate: '#22160f', frame: false }), hx0 + 2.3, 2.62, hz1 + 0.26, 0.42, 0, 0.06, 0.2);
  }
  wood(-3.6, -124.6, 3, 1.25, 1.1); wood(-2.3, -115.4, 1, 1.35, 2.4); drums(s, -7, -111.5, [[-0.35, 0, 0x2f5a70], [0.3, 0.1, 0xb8322c], [-0.05, 0.62, 0x2f5a70]]); solid(-7, 0, -111.3, 1.4, 0.95, 1.2, 'metal');
  for (const [x, z, w, h, d] of [[-13.5, -117, 3.2, 2.2, 3.4], [15.4, -112, 3, 1.35, 2.2], [-12.6, -129.5, 3.4, 1.35, 2.2], [13.5, -130.5, 3.6, 2.2, 2.4], [5, -108.3, 3, 1.25, 1.7]] as const) rock(x, z, w, h, d);
  shield(-1.5, -130.2); shield(6.6, -128.4); crate(14.6, -121.5, 1.5, 1.25, 2, 0xb9c1cc);

  // ---- Snow gallery ----------------------------------------------------------------
  const shutter = new THREE.Group(); let gateOpen = false, gateUp = 0;
  {
    const { z0, z1, h } = GALLERY, len = z1 - z0, cz = (z0 + z1) / 2;
    b.box(mats.concrete, 0, 0, cz, 7.2, 0.03, len, { color: 0x596070 });
    for (const e of [-1, 1]) {
      b.box(mats.concrete, e * 3.95, -0.3, cz, 0.7, h + 0.5, len, { color: 0x7a8292 }); solid(e * 3.95, 0, cz, 0.7, 4, len);
      for (let z = z1 - 0.4; z > z0; z -= 2.05) { b.box(mats.concrete, e * 3.5, 0, z, 0.26, h, 0.5, { color: 0x8c94a4 }); s.box(SURF.metal, 0x59616e, e * 3.36, 2.55, z - 1, 0.06, 0.05, 1.6, { r: 0.012 }); }
      s.rod(SURF.metal, 0x8f6a34, e * 3.44, 2.8, cz, 0.05, len, { axis: 'z', seg: 10 }); s.rod(SURF.rubber, 0x15171b, e * 3.46, 2.66, cz, 0.03, len, { axis: 'z', seg: 8 }); s.box(SURF.concrete, 0x6b7280, e * 3.3, 0.12, cz, 0.3, 0.24, len, { r: 0.03 });
      for (const z of [z0 - 0.1, z1 + 0.1]) { b.box(mats.concrete, e * 4.9, -0.4, z, 2.6, 5.2, 0.7, { color: 0x8a92a2 }); solid(e * 4.9, 0, z, 2.6, 5, 0.7); snowCap(s, e * 4.9, 4.78, z, 2.7, 0.8, 0.3, z + e); }
    }
    for (const z of [z0 - 0.1, z1 + 0.1]) { b.box(mats.concrete, 0, h, z, 7.4, 1.4, 0.7, { color: 0x8a92a2 }); snowCap(s, 0, 4.78, z, 7.4, 0.9, 0.34, z); icicles(s, -3.5, 3.5, h, z + (z < cz ? -0.38 : 0.38), z); }
    b.box(mats.concrete, 0, h, cz, 7.6, 0.4, len, { color: 0x6d7585 }); solid(0, h, cz, 8.6, 0.6, len + 1.4); unseen(0, h + 0.6, cz, 14, 10, len + 1.6); snowRoof(s, 0, h + 0.36, cz, 9, len, 0.75, 2); fuseBox(s, 3.6, -144.4, -E, h, 9); cableTray(s, -3.0, h - 0.42, cz, len - 1, true, 5); for (const z of [z0 - 0.5, z1 + 0.5]) for (const [t, k] of [[-2.4, 1.2], [2.6, 1.4]]) fringe.push([t, h, z, k]);
    for (let z = z1 - 1.4; z > z0; z -= 2.05) b.box(mats.concrete, 0, h - 0.26, z + 1, 7.2, 0.28, 0.5, { color: 0x8c94a4 });
    crate(-0.5, -146.6, 2.2, 2.05, 1, 0xb9c1cc, false); // Something to start behind
    for (const z of [-141.5, -146]) { s.box(SURF.satin, 0x2a2e36, 0, h - 0.34, z, 1.3, 0.1, 0.22, { r: 0.02 }); bulb(0, h - 0.42, z, 'route', { power: 24, reach: 10 }); } s.bake();
    signs.place(b, mats.metal, signs.add('雪崩注意 AVALANCHE', '#ffd23f', { size: 60, plate: '#14120a' }), 0, 4.1, z1 + 0.5, 0.5, 0, 0.06, 0.18);
    // The shutter itself: ribbed steel with a hazard stripe, one moving mesh
    const p = new Sculpt(); for (let i = 0; i < 14; i++) p.box(SURF.satin, i % 2 ? 0x6d7686 : 0x59616f, 0, 0.12 + i * 0.242, 0, 7, 0.23, 0.09, { r: 0.03 }); for (let i = 0; i < 22; i++) p.box(SURF.satin, i % 2 ? 0x17181b : 0xd99a1c, -3.35 + i * 0.32, 0.2, 0.052, 0.3, 0.32, 0.02, { r: 0.004 }); for (const e of [-1, 1]) p.box(SURF.metal, 0x3a404a, e * 3.45, 1.7, 0, 0.12, 3.4, 0.2, { r: 0.02 });
    shutter.add(p.build(mats.model)); shutter.position.set(0, 0, -139.2); scene.add(shutter);
  }
  const gateBox = solid(0, 0, -139.2, 7.2, 3.4, 0.2, 'metal');

  // ---- 4: the ice --------------------------------------------------------------------
  for (const [x, z, w, h, d] of [[-9, -161, 3.4, 1.35, 1.3], [5.5, -165, 1.4, 1.5, 3], [-13.5, -171, 1.5, 1.35, 3.2], [-3, -174, 3.6, 1.7, 1.5], [10, -173.5, 3.2, 1.4, 1.4], [-9.5, -186, 3.4, 1.5, 1.4], [3.8, -185, 1.5, 1.4, 3.2], [13.6, -184.5, 2.8, 1.6, 1.4], [-2.6, -195.5, 3.4, 1.35, 1.3]] as const) ice(x, z, w, h, d);
  boat(s, -17.4, -179, 0.12); solid(-17.4, 0, -179, 1.4, 0.95, 3.9, 'soft'); boat(s, 17.2, -167.5, 0.5); solid(17.2, 0, -167.5, 2.2, 0.95, 3.2, 'soft');
  for (const [x, z, w, h, d] of [[-20.5, -160.5, 3.4, 2.2, 3], [15.8, -157, 3.6, 2.4, 3], [-21.5, -196, 3, 1.5, 3.2], [18.4, -194.5, 3.4, 2.4, 3], [0.8, -208, 6.4, 3.2, 3.4]] as const) rock(x, z, w, h, d);

  // ---- 5: the relay station --------------------------------------------------------------
  const { x0: sx0, x1: sx1, z0: sz0, z1: sz1, h: sh } = STATION, sw = sx1 - sx0, sd = sz1 - sz0, scx = (sx0 + sx1) / 2, scz = (sz0 + sz1) / 2;
  const consoleAt = new THREE.Vector3(-1.5, 0, -245.9), terrace = new THREE.Vector3(-20.4, 0, -257);
  {
    /** Concrete outside with ribs and ledges, boards inside. `out` is the direction of the open air. */
    const wall = (x: number, z: number, along: boolean, len: number, gaps: Gap[], out: number) => {
      const put = (t: number, off: number): [number, number] => (along ? [x + off, z + t] : [x + t, z + off]);
      const bar = (mat: THREE.Material, t: number, y: number, off: number, l: number, h: number, d: number, color: number) => { const [px, pz] = put(t, off); b.box(mat, px, y, pz, along ? d : l, h, along ? l : d, { color }); };
      const part = (surf: Parameters<Sculpt['box']>[0], c: THREE.ColorRepresentation, t: number, y: number, off: number, l: number, h: number, d: number, rr = 0.02) => { const [px, pz] = put(t, off); s.box(surf, c, px, y, pz, along ? d : l, h, along ? l : d, { r: rr }); };
      for (const [a, e, y0, y1] of wallParts(len, sh, gaps)) {
        const m = (a + e) / 2, l = e - a, q = put(m, 0); bar(mats.concrete, m, y0, out * 0.08, l, y1 - y0, 0.26, 0x8b93a3); bar(mats.matte, m, y0, -out * 0.12, l, y1 - y0, 0.1, 0x241b15); { const [ax, az] = put(a, -out * 0.182), [ex, ez] = put(e, -out * 0.182); planks(s, along ? 'z' : 'x', along ? ax - 0.012 : ax, along ? ax + 0.012 : ex, y0, y1, along ? az : az - 0.012, along ? ez : az + 0.012, 0.19, 0x7d6750, Math.round(a * 7 + x + z)); } solid(q[0], y0, q[1], along ? 0.42 : l, y1 - y0, along ? l : 0.42);
        if (y0 === 0) { part(PAINTED, 0x3d4a42, m, 0.5, -out * 0.2, l, 0.9, 0.03); part(PAINTED, 0x2d3832, m, 0.97, -out * 0.21, l, 0.06, 0.06); part(SURF.concrete, 0x5b6270, m, 0.22, out * 0.24, l, 0.44, 0.1, 0.03); for (let t = a + 0.35; t < e; t += 0.7) part(PAINTED, 0x46554c, t, 0.5, -out * 0.216, 0.05, 0.84, 0.02, 0.006); }
      }
      for (let t = 0; t <= len + 0.1; t += len / Math.round(len / 3.6)) if (!gaps.some(([a, e]) => t > a - 0.3 && t < e + 0.3)) { part(SURF.concrete, 0x7d8596, t, sh / 2, out * 0.27, 0.42, sh, 0.24, 0.04); part(SNOW, 0xc9d9f0, t, 0.5, out * 0.42, 0.5, 0.14, 0.16, 0.05); }
      for (const [a, e, y0, y1] of gaps) {
        const m = (a + e) / 2, l = e - a, c = 0x2b3f52; for (const k of [a, e]) part(SURF.satin, c, k, (y0 + y1) / 2, 0, 0.12, y1 - y0 + 0.1, 0.54); part(SURF.satin, c, m, y1, 0, l + 0.24, 0.12, 0.54); part(SNOW, 0xc9d9f0, m, y1 + 0.1, out * 0.27, l + 0.3, 0.1, 0.24, 0.04);
        if (y0 > 0) { part(SURF.satin, c, m, y0, 0, l + 0.24, 0.1, 0.58); part(SNOW, 0xc9d9f0, m, y0 + 0.08, out * 0.2, l, 0.08, 0.2, 0.035); for (let k = 1; k < Math.round(l / 1.1); k++) part(SURF.satin, c, a + (k * l) / Math.round(l / 1.1), (y0 + y1) / 2, 0.0, 0.05, y1 - y0, 0.07, 0.01); const [px, pz] = put(m, 0), n = Math.round(l / 1.1); for (let k = 0; k < n; k++) { const [wx, wz] = put(a + ((k + 0.5) * l) / n, 0); frosted(wx, (y0 + y1) / 2, wz, l / n - 0.04, y1 - y0, along ? E : 0, [along ? -out : 0, 0, along ? 0 : -out]); } world.add(px, y0, pz, along ? 0.1 : l, y1 - y0, along ? l : 0.1, { bulletproof: false, kind: 'glass' }); }
      }
      s.bake();
    };
    wall(sx0, sz1, false, sw, [[2, 5.4, 0.95, 2.25], [9.9, 12.3, 0, 2.45], [15.2, 19, 0.95, 2.25]], 1); wall(sx0, sz0, false, sw, [[4, 6.2, 0, 2.45], [15.6, 19, 0.95, 2.25]], -1);
    wall(sx0, sz0, true, sd, [[2.4, 5, 0.95, 2.25], [8.4, 11.4, 0.95, 2.25]], -1); wall(sx1, sz0, true, sd, [[3.6, 5.8, 0, 2.45], [8.6, 11.6, 0.95, 2.25]], 1);
    b.box(mats.matte, scx, 0, scz, sw, 0.03, sd, { color: 0x1b1410 }); planks(s, 'flat', sx0, sx1, 0.02, 0.045, sz0, sz1, 0.23, 0x6e5a48, 11);
    relayFront(s, -1.9, sz1 + 0.21, sh); for (const q of [-12.2, 1.45]) solid(q, 1.36, sz1 + 0.44, 0.95, 0.72, 0.42, 'metal'); for (const e of [-1, 1]) solid(-1.9 + e * 1.44, 0, sz1 + 0.33, 0.12, 2.7, 0.2, 'metal');
    b.box(mats.concrete, scx, sh, scz, sw + 0.9, 0.34, sd + 0.9, { color: 0x7a8292 }); for (const e of [-1, 1]) { b.box(mats.concrete, scx, sh + 0.34, scz + e * (sd / 2 + 0.3), sw + 0.9, 0.35, 0.3, { color: 0x8b93a3 }); b.box(mats.concrete, scx + e * (sw / 2 + 0.3), sh + 0.34, scz, 0.3, 0.35, sd + 0.9, { color: 0x8b93a3 }); icicles(s, sx0 - 0.4, sx1 + 0.4, sh, scz + e * (sd / 2 + 0.44), 50 + e); }
    snowRoof(s, scx, sh + 0.36, scz, sw + 0.35, sd + 0.35, 0.46, 12, 0, 0.02); for (const e of [-1, 1]) snowRoof(s, scx, sh + 0.69, scz + e * (sd / 2 + 0.3), sw + 0.95, 0.34, 0.15, 30 + e, 0, 0.05); for (const [t, k] of [[-12, 1.1], [-6, 1.3], [-4.4, 0.9], [1.4, 1.2], [7.6, 1]]) fringe.push([t, sh, sz1 + 0.46, k]); solid(scx, sh, scz, sw + 0.9, 0.7, sd + 0.9); unseen(scx, sh + 0.7, scz, sw + 0.9, 10, sd + 0.9);
    for (let x = sx0 + 2.2; x < sx1; x += 2.9) s.box(OILED_OAK, 0x4a3a2d, x, sh - 0.13, scz, 0.24, 0.26, sd, { r: 0.02 });
    // Two rows of radio racks split the room, so there are three ways through it
    for (const x of [-7.6, 3.6]) { racks(s, x, -240.2, true, 4, Math.round(x)); solid(x, 0, -240.2, 0.72, 2.15, 4, 'metal'); }
    desk(s, -2, -238.8, false, 2.6, 7); solid(-2, 0, -238.8, 2.6, 0.8, 0.85, 'soft'); desk(s, 6.9, -236.2, false, 2.2, 9); solid(6.9, 0, -236.2, 2.2, 0.8, 0.85, 'soft'); stove(s, -12.1, -235.1, 2.3, sh); solid(-12.1, 0, -235.1, 0.7, 1.1, 0.7, 'metal'); bulb(-11.6, 0.65, -235.6, 'fire', { color: '#ff7a30', power: 8, reach: 6, size: 0.5, glow: 0.8, drop: 0, flicker: 0.12 }); crate(-11.7, -243.5, 1.2, 1.1, 1.8, 0x7a5230, false); crate(7.6, -246.6, 1.5, 1.2, 1, 0x55606f, false);
    for (const [x, z] of [[-10.2, -240], [-2, -237.4], [-2, -243.2], [6.4, -240.5]]) { s.rod(SURF.paint, 0x2f5548, x, sh - 0.62, z, 0.27, 0.16, { top: 0.06, seg: 18 }); s.rod(SURF.metal, 0x3a404a, x, sh - 0.33, z, 0.014, 0.5, { seg: 6 }); bulb(x, sh - 0.73, z, 'station', { power: 34, reach: 12 }); }
    // Transmitter desk under the monitors
    transmitterDesk(s, consoleAt.x, -247.02); solid(consoleAt.x, 0, -247.08, 5.4, 1.2, 1);
    sender.place(consoleAt.x, 1.06, -246.83, 0, 0.72); panelCase(s, sender, { deep: 0.07 }); scene.add(sender.mesh);
    for (const [e, look, name, big, small] of [[-1, 'grid', 'POWER  電力', '4.2 MW', 'Mast 1 to 6'], [1, 'bars', 'MAST  鉄塔', '-31 C', 'Ice on the lines']] as const) { const p = new TouchPanel({ w: 0.8, h: 0.4, look, name, before: [big, small], after: [big, small], plain: true }); p.held = 0.7; p.place(consoleAt.x + e * 1.72, 1.07, -246.815, 0, 0.72); panelCase(s, p, { deep: 0.06 }); scene.add(p.mesh); dials.push(p); }
    s.bake();
    { // The room of somebody who spends the winter here
      const S = sz1 - 0.205, N = sz0 + 0.205, W = sx0 + 0.205, EE = sx1 - 0.205, C = consoleAt.x; s.bake();
      print('net', -5.3, 1.75, S, 1.35, Math.PI, 0x2a2019); coats(s, 0.75, S, Math.PI, [0x8c3a22, 0x31473f, 0x3d4350, 0x6a5a3a], 12); shelves(s, 7.75, S, Math.PI, 1.9, [[0.35, 'gear'], [0.8, 'books'], [1.25, 'books'], [1.7, 'tins']], 14, true);
      skiRack(s, W, -241.4, E, 4, 9); shelves(s, W, -247.0, E, 1.5, [[1.35, 'books'], [1.85, 'gear']], 15); print('route', EE, 1.7, -240.8, 0.85, -E, 0x2a2019); fuseBox(s, EE, -245.4, -E, sh, 6); shelves(s, EE, -235.3, -E, 1.5, [[1.35, 'tins'], [1.8, 'gear']], 17);
      lockers(s, -11.3, N, 0, 4); wallGear(s, -5.55, N, 0); print('clock', 1.95, 2.6, N, 0.42, 0, 0x15171c); print('month', 1.95, 1.85, N, 0.42, 0); shelves(s, 7.7, N, 0, 1.9, [[1.55, 'gear'], [2.05, 'books']], 18);
      // Cables: from the racks up to trays, along the ceiling, and across the floor to the desk
      cableTray(s, C - 0.55, sh - 0.52, -243.6, 13, false, 21); for (const x of [-7.6, 3.6]) { cableTray(s, x, sh - 0.62, -241.2, 5.6, true, 22 + x); for (let i = 0; i < 6; i++) cable(s, [[x + (i % 3 - 1) * 0.12, sh - 0.58, -241.7 + i * 0.6], [x + (i % 2) * 0.15, sh - 0.95, -241.75 + i * 0.6], [x, 2.14, -241.7 + i * 0.6]], 0.013, [0x121418, 0x5a2a20, 0x2b3440][i % 3]); }
      for (let i = 0; i < 4; i++) cable(s, [[-7.2, 0.055, -241.6 - i * 0.12], [-6.2 + i * 0.1, 0.055, -242.4 - i * 0.2], [-5.4 + i * 0.1, 0.055, -244 - i * 0.12], [-4.6, 0.055, -246.2 + i * 0.09], [-4.25, 0.06, -246.9]], 0.011 + (i % 2) * 0.004, [0x121418, 0x121418, 0x5a2a20, 0x2b3440][i]);
      radioSet(s, -2.55, 0.78, -238.75, 0); radioSet(s, 6.3, 0.78, -236.25, Math.PI); chair(s, -2, -238.35, 0.2, 0x4a2f20); chair(s, 6.9, -236.62, Math.PI + 0.3, 0x2f3d36); chair(s, C + 2.3, -246.52, 0.25, 0x33281f); rug(s, -2.1, -241.4, 3.4, 2, [0x472525, 0x7d6c50, 0x212f37]);
      bottles.push([7.15, 1.715, S - 0.15], [8.3, 1.715, S - 0.13], [EE - 0.14, 1.365, -235.7], [EE - 0.12, 1.365, -234.9], [-11.6, 1.1, -243.1], [-11.9, 1.1, -243.7], [-1.3, 0.78, -238.95], [7.5, 0.78, -236.1]); s.bake();
      // Outside walls: pipes, a ladder; aerials on the roof
      const O = sz1 + 0.44, T = sh + 0.7; for (const [y, k] of [[2.98, 0.032], [2.88, 0.024], [2.8, 0.024]]) s.rod(SURF.metal, 0x7b8492, -8.3, y, O, k, 8.6, { axis: 'x', seg: 9 }); for (let x = -12.3; x < -4; x += 1.3) s.box(SURF.metal, 0x4b525e, x, 2.89, O - 0.02, 0.05, 0.3, 0.09, { r: 0.008 }); for (const e of [-0.21, 0.21]) s.rod(SURF.metal, 0x8a6a34, 7.9 + e, 2.45, O, 0.022, 3.7, { seg: 8 }); for (let y = 0.75; y < 4.2; y += 0.3) s.rod(SURF.metal, 0x8a6a34, 7.9, y, O, 0.015, 0.42, { axis: 'x', seg: 7 });
      yagi(s, -4.2, T, -236.4, 2.6, 0.7); yagi(s, 2.2, T, -237.2, 3.4, -0.9); yagi(s, 7.6, T, -238.4, 2.2, 2.2); s.bake();
    }
    // Outside: lamps over the doors, name, dishes on the roof, the mast
    for (const [x, z] of [[-1.9, sz1 + 0.62], [sx1 + 0.62, -243.3], [-7.9, sz0 - 0.62]]) { s.rod(SURF.paint, 0x2f5548, x, 2.95, z, 0.26, 0.15, { top: 0.06, seg: 18 }); bulb(x, 2.84, z, 'station', { power: 20, reach: 13, size: 0.8, drop: 0.45 }); }
    signs.place(b, mats.metal, signs.add('風峰中継所', '#ffd9a0', { size: 96, plate: '#1b140e', frame: false }), -1.9, 3.95, sz1 + 0.75, 0.85, 0, 0.1, 0.18); signs.place(b, mats.metal, signs.add('KAZAMINE RELAY', '#ffd9a0', { size: 60, plate: '#1b140e', frame: false }), -1.9, 3.3, sz1 + 0.75, 0.34, 0, 0.1, 0.18);
    dish(s, -9, sh + 0.8, -240, 2.5, 0.6, 0.35); dish(s, 5.6, sh + 0.8, -244, 1.9, -0.7, 0.5); for (let i = 0; i < 4; i++) s.rod(SURF.metal, 0x8a929f, -3 + i * 1.4, sh + 2.2, -236.2, 0.025, 3.4, { seg: 6 }); s.bake();
    signs.place(b, mats.metal, signs.add('ORISON 管理区域', '#cfe6ff', { size: 60, plate: '#0f3a78' }), 4.4, 2.75, sz1 + 0.46, 0.42, 0, 0.05, 0.22);
  }
  const MAST = { x: 16, z: -246, h: 46 };
  mast(s, MAST.x, MAST.z, MAST.h); for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const fx = MAST.x + p * 1.7, fz = MAST.z + q * 1.7; s.box(SURF.concrete, 0x9aa1ad, fx, 0.27, fz, 1, 0.64, 1, { r: 0.05 }); s.box(SURF.metal, 0x59616e, fx, 0.61, fz, 0.5, 0.05, 0.5, { r: 0.012 }); for (const i of [-1, 1]) for (const j of [-1, 1]) { s.rod(SURF.metal, 0x8b93a0, fx + i * 0.18, 0.655, fz + j * 0.18, 0.032, 0.05, { seg: 6 }); s.box(SURF.metal, 0x59616e, fx + (i > 0 ? j * 0.13 : 0), 0.73, fz + (i > 0 ? 0 : j * 0.13), i > 0 ? 0.16 : 0.02, 0.2, i > 0 ? 0.02 : 0.16, { r: 0.004 }); } snowCap(s, fx - p * 0.02, 0.58, fz + 0.3, 0.86, 0.34, 0.1, p + q * 2); drift(s, fx + 0.35, fz + 0.3, 0.7, 0.6, 0.3); solid(MAST.x + p * 1.7, 0, MAST.z + q * 1.7, 1, 2.4, 1); } unseen(MAST.x, 2.4, MAST.z, 4.4, 12, 4.4);
  for (const k of [0.55, 0.78, 1.02]) bulb(MAST.x, MAST.h * k, MAST.z, 'fire', { color: '#ffd9a8', reach: 0, size: 3.4, glow: 1.6 });
  for (const [x, z, t] of [[-7, -215.5, 0], [6.5, -217, 0], [-13.5, -223, 1], [-1.5, -224, 0], [12, -225.5, 1], [-17.6, -238.5, 0], [-3, -254.5, 0], [14.5, -236.5, 0]] as const) shield(x, z, !!t);
  cat(15.4, -217.5, E); crate(-9, -229, 1.7, 1.25, 1.4, 0xb9c1cc); crate(5.4, -229.6, 1.4, 1.2, 1.4, 0x55606f); drums(s, 7.4, -230, [[-0.3, 0, 0xb8322c], [0.35, 0.05, 0x2f5a70]]); solid(7.4, 0, -230, 1.3, 0.95, 0.7, 'metal'); wood(-15, -231.5, 1.1, 1.3, 2.8); crate(3.8, -254, 1.4, 1.2, 1.6, 0x7a5230);
  for (const [x, z, w, h, d] of [[-18, -218, 3, 2, 3], [18.6, -231, 3, 1.5, 2.6]] as const) rock(x, z, w, h, d);
  // Rail along the terrace, and stakes along the drop everywhere else
  for (let x = -21.6; x < 21; x += 1.8) { s.rod(SURF.metal, 0x59616e, x, 0.55, NORTH + 0.35, 0.035, 1.1, { seg: 8 }); s.box(SNOW, 0xc9d9f0, x + 0.9, 1.15, NORTH + 0.35, 1.74, 0.07, 0.11, { r: 0.03 }); } for (const y of [0.6, 1.08]) s.rod(SURF.metal, 0x767e8d, 0, y, NORTH + 0.35, 0.028, 43, { axis: 'x', seg: 8 });
  for (let z = -8; z > -258; z -= 5.4) if (z > -136 || z < -152) stake(s, edgesAt(z).west + 0.25, z, (r() - 0.5) * 0.24);
  s.bake();

  // ---- The way up: poles and the cable between them -----------------------------------------
  const line = [pole(9.6, -46.5, E), pole(-18.6, -70, 0), pole(18, -93.5, Math.PI), pole(-5.2, -108, 0), pole(10.8, -134.5, Math.PI), pole(-15.5, -154.5, 0), pole(19.4, -161.5, Math.PI), pole(20, -178, Math.PI), pole(12.4, -201, Math.PI), pole(-10.8, -210.5, 0), pole(9.4, -222, Math.PI), pole(-10.8, -232.4, 0)];
  for (let i = 0; i < line.length - 1; i++) for (const e of [-0.48, 0.48]) { const a = line[i].clone(), c = line[i + 1].clone(); a.x += e; c.x += e; a.y = c.y = 4.24; const m = a.clone().lerp(c, 0.5); m.y -= a.distanceTo(c) * 0.035; if (a.distanceTo(c) < 40 || i === 4) m.y += 0.4; b.add(mats.rubber, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, c), 16, 0.017, 4), undefined, 0x0b0d12); }
  pole(-18.5, -251.5, 0, 'station');

  // ---- Boost pads: beside the way through, near every fight -------------------------------------
  const pads = new PadField(s, world, lights);
  for (const [x, z] of [[-3.6, -12], [5.4, -28.5], [-8.6, -60.5], [8.4, -77], [-12, -73.5], [-9, -121], [12.2, -117], [-6.4, -167], [7.4, -179.5], [-13.6, -190.5], [1.8, -219.5], [-17, -227], [13, -230.4], [-10.5, -255]]) pads.add('leap', x, z);

  // ---- Edges -----------------------------------------------------------------------------------
  for (const e of edgeWalls()) { unseen(e.x, 0, e.z, e.w, 15, e.d); if (e.side === 'east' || e.x > -20) solid(e.x + (e.side === 'east' ? 2.6 : -2.6), 0, e.z, e.w, 2.6, e.d); }
  unseen(0, 0, NORTH - 0.7, 60, 15, 1.4);

  // ---- Assemble ----------------------------------------------------------------------------------
  s.into(b, mats.model); const padGlow = pads.build();
  const PATH: [number, number][] = [[8, 2], [4.6, -6], [-1, -10], [5.6, -17], [-0.5, -24], [5, -32], [6.6, -40], [2, -49], [-1.5, -54], [0.2, -61], [-1, -70], [-3, -79], [-1.8, -85], [-6.5, -95], [-7.6, -101], [0, -109], [1.3, -113], [1.4, -118], [6.9, -122.8], [3, -127], [2.6, -132], [0, -138], [0, -150], [-2, -158], [1, -168], [1, -178], [-1, -190], [-6, -202], [-7.2, -209], [-4, -219], [-4.4, -226], [-1.9, -233], [-4.6, -238], [-1.6, -244]];
  const ROAD: [number, number][] = [[12, 3.4], [11.2, -4], [10.7, -14], [10.5, -21], [9.4, -30], [6.8, -40], [4.4, -50], [3.5, -58], [3.5, -66]], SKIS: [number, number][] = [[-7.5, 1], [-8.2, -8], [-9.8, -18], [-8.6, -30], [-8.4, -42], [-9.6, -54], [-15.6, -66], [-13.4, -76], [-8.6, -84], [-8.4, -96], [-9.6, -106], [-3.6, -111.6]];
  const bed = new SnowBed(world.boxes, { path: PATH, road: ROAD, skis: SKIS, clear: [...pads.list.map((p): [number, number, number] => [p.x, p.z, 1.25]), ...PATH.map(([x, z]): [number, number, number] => [x, z, 0.5])], roofs: ROOFS.map((q) => [q.x0, q.x1, q.z0, q.z1]) });
  const land = groundMesh(air, bed, drifts); scene.add(b.build(34), padGlow, land, glows.build(air));
  // Dry grass and twigs that stand out of the snow where the ground turns to slope, round rocks and at the wood: never on the way, on ice or indoors
  const besideRock = (x: number, z: number) => world.boxes.some((q) => q.kind === 'concrete' && q.bulletproof && q.maxY > 0.8 && x > q.minX - 0.9 && x < q.maxX + 0.9 && z > q.minZ - 0.9 && z < q.maxZ + 0.9), inBox = (x: number, z: number) => world.boxes.some((q) => q.bulletproof && x > q.minX - 0.1 && x < q.maxX + 0.1 && z > q.minZ - 0.1 && z < q.maxZ + 0.1);
  const tufts = undergrowth(air, (x, z) => { const { west, east } = edgesAt(z); return iceEdge(x, z) > 1.05 && groundAt(x, z) > -0.4 && groundAt(x, z) < 5 && !ROOFS.some((q) => x > q.x0 - 1.5 && x < q.x1 + 1.5 && z > q.z0 - 1.5 && z < q.z1 + 1.5) && (x > east - 2 || x < west + 1.2 || besideRock(x, z)) && !inBox(x, z) && !pads.list.some((p) => Math.hypot(x - p.x, z - p.z) < 1.8) && !PATH.some((p) => Math.hypot(x - p[0], z - p[1]) < 1.4); }, DETAIL.lite ? 90 : 260, { south: 0, north: NORTH + 2, edgesAt, groundAt: (x, z) => groundAt(x, z) + bed.drawn(x, z) });
  for (const m of tufts.children) m.userData.until = 40; scene.add(tufts);
  // Drifts and grass end at a distance
  const thin = [...land.children, ...tufts.children].filter((o) => o.userData.until).map((o) => { const g = (o as THREE.Mesh).geometry; g.computeBoundingSphere(); return { o, ball: g.boundingSphere!, until: o.userData.until as number }; });
  // Fuel, tools and what the keepers put down on the way in. Next to walls and machines, never on the line somebody runs from cover to cover
  const planked = (x: number, z: number) => { const q = ROOFS.find((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1); return q ? (q === GALLERY ? 0.03 : 0.045) : Math.max(0, bed.drawn(x, z) - 0.02); };
  const loose = new LooseThings(world, planked), PETROL = 0xa8332a, FIELD = 0x6a7048, GAS = 0xd0641c, lie = true;
  for (const [name, x, z, ry = 0, o] of [
    ['suitcase', 1.6, -2.1, 0.2, { stand: true }], ['suitcase', 1.75, -2.55, 1.3], ['bucket', -5, -1.6, 0.4], ['jerrycan', 7.1, -3.3, 0.3, { tint: PETROL }], ['jerrycan', 6.9, -2.75, 0.5, { tint: FIELD }], ['shovel', -6.6, -2.8, 0.15], ['tin', -1.2, -1.5, 0, { tint: 0xd9b45a, lie }], ['bucket', -11.6, 1.9, 2, { lie }],
    ['jerrycan', 5.4, -64.7, 0.3, { tint: FIELD }], ['jerrycan', 5.6, -65.6, 1.2, { tint: PETROL, lie }], ['shovel', 1.4, -64.2, 0.5], ['bucket', 5.3, -67.6, 0.3], ['gas', -10.5, -90.6, 1, { tint: GAS }], ['gas', -13.4, -90.7, 0.4, { tint: 0x5a7f9c, lie }], ['tin', -9.3, -91.4, 1, { tint: 0xb9543a, lie }], ['bucket', 13.7, -86, 1],
    ['gas', 4.75, -118.3, 0.7, { tint: GAS }], ['gas', 4.7, -117.75, 2, { tint: 0x5a7f9c }], ['bucket', 0.75, -120.4, 1.2], ['tin', 5.6, -114.6, 0.5, { tint: 0xd9b45a }], ['tin', 5.75, -114.72, 2, { tint: 0xb9543a }], ['shovel', 4.4, -112.9, 1.5], ['jerrycan', -1.7, -113.4, 1.6, { tint: FIELD }],
    ['shovel', -2.6, -143.6, 0.1], ['bucket', 2.7, -141.3, 0.5], ['gas', 2.65, -147.6, 0.3, { tint: GAS }],
    ['bucket', -16.2, -180.6, 0.6, { lie }], ['tin', -16.1, -177.6, 1.1, { tint: 0xd9b45a, lie }], ['bucket', 15.6, -168.6, 1], ['jerrycan', 15.6, -166.4, 0.4, { tint: PETROL, lie }],
    ['gas', -11.35, -234.75, 0, { tint: GAS }], ['tin', -1.05, -238.7, 0.4, { y: 0.8, tint: 0xb9543a }], ['tin', -8.4, -238.3, 0, { tint: 0xd9b45a, lie }], ['jerrycan', 8.2, -238.1, 0.2, { tint: FIELD }], ['bucket', 3.6, -234.9, 0.8], ['shovel', -1.6, -231.6, 1.4], ['jerrycan', -15.2, -250.4, 0.9, { tint: PETROL }],
  ] as [ThingName, number, number, number?, Put?][]) loose.put(name, x, z, { ...o, ry });
  scene.add(loose.build(mats.model));
  // Trees next to the path are whole; the rest of the wood is one flat picture each. In three stretches, so those behind the player are not drawn.
  const trees = treeSpots(430), whole = (x: number, z: number) => z < 9 && x < edgesAt(z).east + 10;
  [[60, -34, 0, 3, 6], [-34, -78, 1, 0, 3], [-78, -170, 1, 2, 7]].forEach(([from, to, ...kinds], i) => { const wood = plantForest(renderer, trees.filter((t) => t.z <= from && t.z > to), { near: whole, seed: 5 + i, kind: (_, t) => kinds[Math.min(2, Math.floor((t * 1.12) ** 1.3 * 3))] }); for (const m of new Set(wood.children.filter((m) => m instanceof THREE.InstancedMesh).map((m) => (m as THREE.Mesh).material))) swaying(m as THREE.MeshStandardMaterial, air); scene.add(wood); });
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial(), bulbs.length); bulbs.forEach((l, i) => { beads.setMatrixAt(i, new THREE.Matrix4().makeScale(l.glow.size < 0.1 ? 0 : 1, 1, 1).setPosition(l.glow.x, l.glow.y, l.glow.z)); beads.setColorAt(i, l.color); }); beads.frustumCulled = false; scene.add(beads);
  bulbs.forEach((l, i) => { if (l.lamp && !l.lamp.matters && l.glow.size > 0.7) breakables.add({ kind: 'lamp', at: { x: l.glow.x, y: l.glow.y + 0.05, z: l.glow.z }, size: { x: 0.34, y: 0.3, z: 0.34 }, hits: 1, mesh: beads, index: i, lamp: l.lamp, color: l.color, onBreak: () => { l.dead = true; } }); });
  { // Many of a kind in one draw call each: bottles, and fringes of icicles
    const one = (f: (p: Sculpt) => void) => { const p = new Sculpt(); f(p); return p.merge(); }, turn = new THREE.Matrix4(), size = new THREE.Vector3(), many = (g: THREE.BufferGeometry, n: number, at: (i: number) => void) => { const m = new THREE.InstancedMesh(g, mats.model, n); for (let i = 0; i < n; i++) { at(i); m.setMatrixAt(i, turn); } m.computeBoundingSphere(); scene.add(m); return m; };
    const flask = many(one((p) => { p.add(new THREE.LatheGeometry([[0, 0], [0.036, 0.002], [0.038, 0.02], [0.038, 0.16], [0.03, 0.19], [0.014, 0.225], [0.013, 0.27], [0.016, 0.285], [0, 0.285]].map(([a, c]) => new THREE.Vector2(a, c)), 14), SURF.glass, 0x1f3d2c); p.rod(SURF.cloth, 0xddd2b2, 0, 0.095, 0, 0.0388, 0.075, { seg: 14 }); }), bottles.length, (i) => turn.makeRotationY(i * 2.1).setPosition(...bottles[i]));
    bottles.forEach(([x, y, z], i) => breakables.add({ kind: 'bottle', at: { x: x, y: y + 0.14, z: z }, size: { x: 0.09, y: 0.29, z: 0.09 }, hits: 1, mesh: flask, index: i, color: 0x2f6a48 }));
    const ice = many(one((p) => icicles(p, -0.5, 0.5, 0, 0, 3)), fringe.length, (i) => { const [x, y, z, k] = fringe[i]; turn.makeRotationY((i % 2) * Math.PI).scale(size.set(1, 0.9 * k, 1)).setPosition(x, y, z); });
    fringe.forEach(([x, y, z, k], i) => breakables.add({ kind: 'ice', at: { x: x, y: y - 0.25 * k, z: z }, size: { x: 1, y: 0.5 * k, z: 0.12 }, hits: 1, mesh: ice, index: i, color: 0xbfe0f0 }));
  }
  const snow = new Blizzard(air, 9000, ROOFS.map((q) => [q.x0, q.x1, q.z0, q.z1])); const eyes = new Eyes(air), spin = new Spindrift(air, world.boxes, ROOFS.map((q) => [q.x0, q.x1, q.z0, q.z1])); scene.add(snow.mesh, eyes.points, spin.mesh);
  const RED = new THREE.Color('#ff2a1c').multiplyScalar(1.6), AMBER = new THREE.Color('#ff9a1a').multiplyScalar(1.6);

  // Rings of light that climb the mast while it sends
  const beamOn = { value: 0 }, beamGo = { value: 0 };
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 2.5, MAST.h, 20, 1, true).translate(0, MAST.h / 2, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...air, uOn: beamOn, uGo: beamGo },
    vertexShader: 'varying vec2 vUv; varying float vD; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uOn, uGo, uThick; varying vec2 vUv; varying float vD; void main() { float y = vUv.y * 7.0 - uGo * 1.6, f = fract(y), ring = smoothstep(0.80, 0.97, f) * smoothstep(1.0, 0.98, f); float haze = exp(-pow(uThick * vD, 2.0) * 0.12); gl_FragColor = vec4(vec3(1.0, 0.66, 0.30) * (ring * 1.7 + 0.05) * uOn * haze * (0.35 + 0.65 * vUv.y), 1.0); }',
  }));
  beam.position.set(MAST.x, 0, MAST.z); beam.renderOrder = 3; scene.add(beam);

  // Six monitors over the transmitter desk, one picture spread across them
  const [screen, sg] = canvas(1536, 768), screenTex = texture(screen, true, false), monitors = new THREE.MeshBasicMaterial({ map: screenTex }); monitors.color.setScalar(1.7);
  {
    const parts = new Batcher(); for (let i = 0; i < 6; i++) { const c = i % 3, row = i < 3 ? 0 : 1; const x = consoleAt.x + (c - 1) * 1.62, y = 2.62 - row * 0.93; const one = new Batcher(); one.panel(monitors, 0, 0, 0, 1.5, 0.8, { region: [c / 3 + 0.004, row ? 0.005 : 0.505, (c + 1) / 3 - 0.004, row ? 0.495 : 0.995] }); const g = one.build(); g.position.set(x, y, sz0 + 0.36); for (const m of g.children as THREE.Mesh[]) m.geometry.deleteAttribute('color'); scene.add(g); breakables.add({ kind: 'screen', at: { x, y, z: sz0 + 0.36 }, size: { x: 1.5, y: 0.8, z: 0.1 }, hits: 2, mesh: g, color: 0x9fd0ff }); parts.box(mats.metal, x, y - 0.44, sz0 + 0.26, 1.58, 0.88, 0.16, { color: 0x1b1e25 }); }
    scene.add(parts.build());
  }
  let onAir: OnAir = 'jammed', share = 0, redraw = 0;
  const text = (t: string, x: number, y: number, size: number, fill: string, font = LATIN, align: CanvasTextAlign = 'left', max?: number) => { sg.font = `700 ${size}px ${font}`; sg.fillStyle = fill; sg.textAlign = align; sg.fillText(t, x, y, max); };
  const drawScreens = (time: number) => {
    sg.textBaseline = 'alphabetic';
    if (onAir === 'jammed') {
      sg.fillStyle = '#0b2f66'; sg.fillRect(0, 0, 1536, 768); for (let i = 0; i < 7; i++) { sg.strokeStyle = `rgba(207,238,255,${0.5 - i * 0.06})`; sg.lineWidth = 8; sg.beginPath(); sg.arc(1240, 384, 40 + ((i * 60 + time * 30) % 420), 0, 7); sg.stroke(); }
      text('ORISON', 70, 300, 190, '#fff'); text('This service is resting.', 78, 470, 78, '#cfeeff'); text('ただいま休止中', 78, 620, 84, '#8fd0ff', JP);
    } else if (onAir === 'sending') {
      sg.fillStyle = '#0a0704'; sg.fillRect(0, 0, 1536, 768); text('送信中', 70, 200, 150, '#ffb84a', JP); text('SENDING', 620, 195, 140, '#ffb84a'); sg.strokeStyle = '#ffb84a'; sg.lineWidth = 5; sg.beginPath(); for (let x = 0; x < 1400; x += 8) sg.lineTo(70 + x, 370 + Math.sin(x * 0.05 + time * 9) * Math.sin(x * 0.011 + time * 2) * 80); sg.stroke();
      for (let i = 0; i < 40; i++) { sg.fillStyle = i / 40 < share ? '#ffb84a' : '#2c2013'; sg.fillRect(70 + i * 35, 540, 27, 90); } text(`${Math.floor(share * 100)}%`, 1466, 735, 80, '#ffb84a', LATIN, 'right'); text('KAZAMINE RELAY  >  ALL CHANNELS', 70, 730, 58, '#a87a34');
    } else {
      sg.fillStyle = '#0b0d13'; sg.fillRect(0, 0, 1536, 768); const w = seeded(9); // A street of lit windows: the proof
      for (let i = 0; i < 24; i++) { const x = i * 64, h = 190 + w() * 280; sg.fillStyle = '#141a26'; sg.fillRect(x, 768 - h, 60, h); for (let y = 768 - h + 12; y < 760; y += 26) for (let k = 0; k < 3; k++) { sg.fillStyle = w() < 0.62 ? '#ffc27a' : '#1c2434'; sg.fillRect(x + 8 + k * 17, y, 11, 15); } }
      sg.fillStyle = 'rgba(8,10,16,.72)'; sg.fillRect(0, 120, 1536, 330); sg.fillStyle = '#d41f2c'; sg.fillRect(0, 0, 1536, 116); text('放送中  LIVE', 48, 90, 84, '#fff', JP); text('ALL CHANNELS', 1490, 88, 70, '#fff', LATIN, 'right');
      text('DISTRICT 9 IS NOT EMPTY', 48, 270, 118, '#fff', LATIN, 'left', 1440); text('11,000 people. Orison knew.', 52, 390, 88, '#ffce3d', LATIN, 'left', 1440);
    }
    screenTex.needsUpdate = true;
  };
  drawScreens(0);
  const wallLamp = lights.add({ x: consoleAt.x, y: 2.1, z: -245.6, color: '#9fd0ff', power: 10, range: 8 });

  const nav = new NavGrid(world, { minX: -26, maxX: 23, minZ: NORTH, maxZ: SOUTH }, 0.6);
  let powered = false, wake = 0;
  const switchOn = (g: Group, atOnce: boolean) => { for (const l of bulbs) if (l.group === g && !l.power) { l.power = 1; l.wait = atOnce ? 0 : Math.hypot(l.glow.x - 6, l.glow.z + 118) / 42; if (atOnce) l.level = 1; } };
  const inRoof = (x: number, z: number) => ROOFS.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1);
  switchOn('halt', true); switchOn('fire', true); switchOn('station', true);
  const night = new THREE.Color(NIGHT), white = new THREE.Color(GUST), lampLit = new THREE.Color('#8a6a45'), tone = new THREE.Color(), beadTone = new THREE.Color();

  const map: MountainMap = {
    scene, collision: world, nav, lights, mats, pads, mirror: null, breakables, loose, unmirrored: [], tint: [0.94, 1.0, 1.08], footstep: 'snow',
    storm, panels: { starter, sender }, generator: new THREE.Vector3(4.6, 0, -117.9), console: consoleAt, terrace,
    gate: { get open() { return gateOpen; }, set(open) { if (gateOpen === open) return; gateOpen = open; gateBox.enabled = !open; nav.rebuild(); } },
    setPower(on, atOnce = false) { if (!on || powered) return; powered = true; starter.finish(atOnce); switchOn('hut', atOnce); switchOn('route', atOnce); },
    setOnAir(state, k = 0) { if (state !== onAir) redraw = 0; if (state !== 'jammed' && !sender.done) sender.finish(); onAir = state; share = k; wallLamp.color = state === 'jammed' ? '#9fd0ff' : WARM; },
    engine: (eye) => (powered ? smooth(26, 2, Math.hypot(eye.x - 6.6, eye.z + 117.9)) : 0),
    watchers: (list) => eyes.set(list.map((e) => { const p = e.eye(); return { x: p.x, y: p.y + (e.kind === 'drone' ? 0 : 0.07), z: p.z, yaw: e.yaw, color: e.kind === 'heavy' ? AMBER : RED }; })),
    indoors: inRoof,
    sheltered: (p) => inRoof(p.x, p.z) || !!world.raycast({ x: p.x, y: p.y + 0.8, z: p.z }, { x: -0.976, y: 0, z: -0.218 }, 3.2),
    exposure: (x, z) => (iceEdge(x, z) < 1 ? STORM.ice : 1),
    update(dt, time, eye) {
      const k = storm.strength, thick = haze(k), under = inRoof(eye.x, eye.z);
      air.uTime.value = time % 5000; air.uGust.value = k; air.uThick.value = thick * (under ? 0.7 : 1); air.uAurora.value = damp(air.uAurora.value, storm.plan === 'over' ? 1.7 : 1, 0.5, dt);
      // Lamps nearby tint the flying snow, so the hut and the station are warm even in the white
      let warm = 0; for (const l of bulbs) if (l.level > 0.1 && l.full > 0.9) warm += l.level * Math.max(0, 1 - Math.hypot(l.glow.x - eye.x, l.glow.y - eye.y, l.glow.z - eye.z) / 14) * 0.4;
      tone.copy(night).lerp(white, k).lerp(lampLit, Math.min(0.55, warm) * k); air.uFog.value.copy(tone);
      const fog = scene.fog as THREE.FogExp2; fog.color.copy(tone); fog.density = air.uThick.value; pads.haze.value = 0.012 + k * 0.09;
      hemi.intensity = 0.76 + k * 0.66; moon.intensity = 1.5 * (1 - k * 0.95);
      for (const t of breakables.list) if (!t.broken && (t.kind === 'pane' || t.kind === 'screen')) t.mesh!.visible = Math.hypot(t.at.x - eye.x, t.at.z - eye.z) < 38; // Each is a draw call of its own
      sky.position.copy(eye); bed.follow(eye.x, eye.z, eye.y < 1.95 && !under); for (const t of thin) t.o.visible = t.ball.distanceToPoint(eye) < t.until * DETAIL.reach; valley.update(eye); snow.update(dt, eye); spin.update(dt); pads.update(dt, time); for (const p of [starter, sender, ...dials]) p.update(dt, time);
      map.footstep = inRoof(eye.x, eye.z) ? 'metal' : 'snow';
      bulbs.forEach((l, i) => {
        if (l.power && l.level < 0.999 && (l.wait -= dt) <= 0) { l.level = Math.min(1, l.level + dt * 5); }
        const f = l.dead ? 0 : l.level * (l.level > 0.05 && l.level < 0.95 ? Number(Math.sin(time * 60 + i) > -0.2) : 1);
        l.glow.power = l.full * f; if (l.lamp) l.lamp.on = l.level > 0.5 && !l.dead; beads.setColorAt(i, beadTone.copy(l.color).multiplyScalar(0.03 + 0.97 * f));
      });
      glows.update(); beads.instanceColor!.needsUpdate = true;
      gateUp = damp(gateUp, gateOpen ? 1 : 0, 1.6, dt); shutter.position.y = gateUp * 3.3; shutter.visible = gateUp < 0.995;
      beamOn.value = damp(beamOn.value, onAir === 'jammed' ? 0 : onAir === 'live' ? 1.5 : 0.7, 1.5, dt); beamGo.value = (beamGo.value + dt * (onAir === 'live' ? 1.5 : 0.8)) % 1000; beam.visible = beamOn.value > 0.01;
      wake = clamp(wake + (onAir === 'live' ? dt / 9 : 0), 0, 1); valley.awake.value = wake;
      if ((redraw -= dt) <= 0 && Math.hypot(eye.x - consoleAt.x, eye.z - consoleAt.z) < 40) { redraw = 0.12; drawScreens(time); }
      lights.update(dt, eye); loose.see(eye);
    },
  };
  return map;
}
