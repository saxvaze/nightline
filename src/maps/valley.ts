import * as THREE from 'three';
import * as army from '../world/army';
import { Batcher } from '../world/Batcher';
import { CollisionWorld, type Box } from '../world/Collision';
import { LightPool, type Lamp } from '../world/LightPool';
import { LooseThings, type Put, type ThingName } from '../world/looseThings';
import { Breakables } from '../world/breakables';
import { boulder, drift, snowCap } from '../world/alpine';
import { plantForest } from '../world/forest';
import { lettering, spot, type Solid } from '../world/forge';
import { DETAIL } from '../world/detail';
import { hdr, makeMaterials, neonEnvironment } from '../world/materials';
import { carriages } from '../world/nightline';
import { NavGrid } from '../world/Nav';
import { PadField } from '../world/pads';
import * as power from '../world/powerStation';
import { crate as crateShape } from '../world/props';
import { damp, seeded } from '../world/random';
import { SURF, Sculpt } from '../world/sculpt';
import { TouchPanel, panelCase, type PanelSpec } from '../world/touchPanel';
import { weaponModel } from '../entities/weapons';
import type { GameMap } from './GameMap';
import { Blizzard, GlowField, MOON, Valley, makeAir, mountainSky, rockMaterial, swaying, type Glow } from './mountainScenery';
import { DUSK, Mist, cliffShape, floorMesh, mistSpots, pines, streamMesh, undergrowth, wadesAt } from './valleyScenery';
import { DOWN, NORTH, ROAD, SOUTH, TRAIL, away, edgeWalls, edgesAt, paved, slopeTrees, streamZ, trunks } from './valleyShape';

export interface ValleyMap extends GameMap {
  /** Where the rifle lies, where the explosives are, where they go, and where the line is held. */
  readonly case: THREE.Vector3; readonly charge: THREE.Vector3; readonly gateAt: THREE.Vector3; readonly desk: THREE.Vector3; readonly boarding: THREE.Vector3;
  readonly breakers: readonly THREE.Vector3[];
  /** The glass to press on the alarm posts, the breakers and the desk. */
  readonly panels: { alarms: readonly TouchPanel[]; breakers: readonly TouchPanel[]; starter: TouchPanel };
  /** The detonator in the tent, and the two alarm posts of the yard. */
  readonly kit: THREE.Vector3; fetch(): void; readonly alarms: readonly THREE.Vector3[]; hush(i: number): void;
  /** The rifle is taken; the charge hangs on the gate; the gate lies in the yard. */
  take(): void; arm(): void; blow(): void;
  /** A breaker is closed: a third of the hall gets its light back. */
  close(i: number, atOnce?: boolean): void;
  /** The line is live again, all the way down to the railway. The north door opens. */
  setLine(on: boolean, atOnce?: boolean): void;
  /** The train is on its way, and here after so many seconds. */
  call(secs: number): void;
  readonly train: 'away' | 'coming' | 'here';
  /** 0 far off, 1 at the platform. */
  readonly nearing: number;
  /** Something full of oil or current went up. The game adds the harm. */
  onBurst: ((at: THREE.Vector3) => void) | null;
  indoors(x: number, z: number): boolean;
  /** How loud the transformers hum here, 0 to 1. */
  hum(eye: THREE.Vector3): number;
  /** How much of a step is drowned out here, 0 to 1. */
  muffle(x: number, z: number): number;
}

interface Bulb { glow: Glow; lamp: Lamp | null; group: string; level: number; power: number; full: number; wait: number; shine: number; color: THREE.Color; dead?: boolean }
/** Places where no tree may stand: middle and radius. */
const E = Math.PI / 2, HALL = { x: 19, z0: -216, z1: -262, h: 11 };
const KEEP: [number, number, number][] = [[0, 0, 5], [-7, -17, 5], [5, -112, 7], [-12, -97, 6.5], [12, -92, 6], [-10, -132, 6.5], [19, -129, 11], [3, -54, 3.5], [0, -148, 12], [-18, -148, 8], [18, -148, 8], [1.5, -42.5, 3], [-16, -120, 3]];

export function buildValley(renderer: THREE.WebGLRenderer): ValleyMap {
  const r = seeded(505), scene = new THREE.Scene(), air = makeAir(); air.uFog = { value: new THREE.Color(DUSK) }; air.uThick = { value: 0.019 }; air.uAurora = { value: 0.75 };
  scene.fog = new THREE.FogExp2(DUSK, 0.019);
  scene.environment = neonEnvironment(renderer, 'snow'); scene.environmentIntensity = 0.26;
  const mats = makeMaterials({ wet: 0.12, rim: 0x1c3440 }), world = new CollisionWorld(), lights = new LightPool(9), breakables = new Breakables();
  const b = new Batcher(), s = new Sculpt(), glows = new GlowField(), stone = rockMaterial(air);
  const hemi = new THREE.HemisphereLight(0x56809e, 0x647a88, 0.95), moon = new THREE.DirectionalLight(0xd4e4ff, 1.75); moon.position.copy(MOON).multiplyScalar(100); lights.castMoon(moon, 34);
  const far = new Valley(air), sky = mountainSky(air); far.group.position.y = 24; far.group.position.z = -90;
  scene.add(sky, far.group, lights.group, hemi, moon);

  const solid = (x: number, y: number, z: number, w: number, h: number, d: number, kind: Box['kind'] = 'concrete') => world.add(x, y, z, w, h, d, { kind });
  const unseen = (x: number, y: number, z: number, w: number, h: number, d: number) => world.add(x, y, z, w, h, d, { bulletproof: false });
  const bulbs: Bulb[] = [];
  const bulb = (x: number, y: number, z: number, group: string, o: { color?: string; power?: number; reach?: number; size?: number; glow?: number; flicker?: number; drop?: number } = {}) => {
    const color = o.color ?? '#ffb566', lamp = o.reach === 0 ? null : lights.add({ x, y: y - (o.drop ?? 0.25), z, color, power: o.power ?? 26, range: o.reach ?? 13, flicker: o.flicker, on: true });
    const q: Bulb = { glow: glows.add({ x, y, z, color, size: o.size ?? 0.75, power: 0 }), lamp, group, level: 1, power: 1, wait: 0, shine: 1, full: o.glow ?? 1.1, color: hdr(color, 4.5) }; bulbs.push(q); return q;
  };
  const rock = (x: number, z: number, w: number, h: number, d: number, seed = Math.round(x * 31 + z * 7)) => { boulder(s, (g) => b.put(stone, g), x, z, w, h, d, seed); solid(x, 0, z, w * 0.86, h * 0.92, d * 0.86); };

  // ---- 1: the foot of the cliff --------------------------------------------------------------------
  { // From the far end of the valley the cliff still shows rock and snow, or it would be a black wall across the sky
    const face = stone.clone(), was = stone.onBeforeCompile.bind(stone); face.onBeforeCompile = (q, r) => { was(q, r); q.fragmentShader = q.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(0.62, 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth)));'); }; face.customProgramCacheKey = () => 'cliff';
    const cliff = new THREE.Mesh(cliffShape(), face); cliff.userData.noShadow = true; scene.add(cliff);
    drift(s, 1.5, 3.4, 6.5, 3.4, 0.85, 0.2); drift(s, -5.5, 4.6, 5, 3, 1.1, -0.3); drift(s, 7.5, 4.8, 4.5, 2.6, 0.9, 0.4); // What came down with them
    for (let i = 0; i < 24; i++) { const x = (r() - 0.5) * 17, z = 5.4 - r() ** 1.5 * 6, k = 0.25 + r() * 0.8; if (Math.hypot(x, z) < 1.6) continue; s.box(SURF.snow, 0xb9cbe6, x, k * 0.18, z, k * 1.3, k * 0.45, k, { r: k * 0.12, ry: r() * 3, rx: (r() - 0.5) * 0.7, rz: (r() - 0.5) * 0.7 } as never); }
    for (const y of [0.05, 0.5]) s.limb(SURF.metal, 0x767e8d, [2.4, 0.3 + y, 2.2], [5.4, 0.9 + y * 0.8, 3.5], [[0, 0.028, 0.028], [1, 0.028, 0.028]], { seg: 8 }); for (const t of [0.1, 0.5, 0.9]) s.limb(SURF.metal, 0x59616e, [2.4 + t * 3, 0.1 + t * 0.6, 2.2 + t * 1.3], [2.5 + t * 3, 1.1 + t * 0.55, 2.1 + t * 1.3], [[0, 0.035, 0.035], [1, 0.035, 0.035]], { seg: 8 });
    // The relay, a hundred metres up, still sending
    for (const [x, y, z, k] of [[14, 118, 52, 5], [14, 130, 52, 4], [14, 141, 52, 4], [-6, 112, 46, 2.4]]) glows.add({ x, y, z, color: '#ffd9a8', size: k * 1.7, power: 1.6 }); }

  // ---- 2: the forest -------------------------------------------------------------------------------
  const trees = trunks(KEEP); for (const t of trees) solid(t.x, -0.2, t.z, 0.6 * t.scale + 0.06, 9, 0.6 * t.scale + 0.06, 'soft');
  const woods = pines(air, trees); scene.add(woods);
  { const slope = slopeTrees(DETAIL_TREES), near = (x: number, z: number) => { const e = edgesAt(z); return x > e.west - 9 && x < e.east + 9; };
    for (const [from, to] of [[40, -45], [-45, -110], [-110, -200], [-200, -280], [-280, -420]]) for (const side of [-1, 1]) { const wood = plantForest(renderer, slope.filter((t) => t.z <= from && t.z > to && t.x * side >= 0), { near, thin: 12, seed: Math.abs(from) + side, kind: (_, t) => [0, 1, 2, 3, 7, 4][Math.min(5, Math.floor(t * 6))] }); for (const m of new Set(wood.children.filter((c) => c instanceof THREE.InstancedMesh).map((c) => (c as THREE.Mesh).material))) swaying(m as THREE.MeshStandardMaterial, air); scene.add(wood); } }
  for (const [x, z, w, h, d] of [[-10, -9, 2.6, 1.5, 2.2], [9.5, -12, 3, 2.1, 2.6], [-13.5, -30, 2.4, 1.3, 2], [11, -27, 2.2, 1.1, 1.8], [-3.5, -37.5, 2.6, 1.25, 1.8], [14, -46, 3.4, 1.9, 2.8], [-9, -49, 2.2, 1, 1.6], [9.2, -61, 2.8, 1.4, 2], [-13, -70, 3, 1.7, 2.4], [3.5, -73, 2.4, 1.15, 1.7], [-18.5, -112, 3.2, 1.9, 2.6], [-12, -285, 2.8, 1.5, 2.2], [11, -281, 2.4, 1.2, 2], [-9.5, -301, 3, 1.7, 2.2], [9, -311, 2.8, 1.4, 2.4]] as const) rock(x, z, w, h, d);
  // Fallen trunks: cover to lie behind, with the root plate still standing
  for (const [x, z, len, ry, k] of [[4.5, -21, 6, 0, 0.36], [-9.5, -41, 7, 1, 0.34], [9.5, -36, 5, 1, 0.3], [-9, -60.5, 6.5, 0, 0.36], [11, -70, 5.5, 0, 0.32], [6, -292, 6, 0, 0.34], [-7, -276, 5.5, 0, 0.32], [-9, -315, 6, 0, 0.34]] as const) {
    const a: [number, number, number] = ry ? [x, k * 0.92, z + len / 2] : [x + len / 2, k * 0.92, z], c: [number, number, number] = ry ? [x, k * 0.8, z - len / 2] : [x - len / 2, k * 0.8, z];
    s.limb(SURF.bark, 0x4a3a30, a, c, [[0, k * 1.12, k * 1.12], [0.2, k, k], [0.7, k * 0.86, k * 0.86], [1, k * 0.74, k * 0.74]], { seg: 14 }); snowCap(s, x, k * 1.72, z, ry ? k * 1.1 : len * 0.86, ry ? len * 0.86 : k * 1.1, 0.1, Math.round(x * 7));
    for (let i = 0; i < 9; i++) { const w = i * 0.698 + r() * 0.4, l = 0.6 + r() * 0.75, y = a[1] + Math.sin(w) * l; s.limb(SURF.bark, 0x2e231c, [a[0], a[1], a[2]], ry ? [x + Math.cos(w) * l, Math.max(0.02, y), a[2] + 0.25 + r() * 0.3] : [a[0] + 0.25 + r() * 0.3, Math.max(0.02, y), z + Math.cos(w) * l], [[0, k * 0.5, k * 0.5], [0.5, 0.075, 0.075], [1, 0.02, 0.02]], { seg: 6 }); }
    for (let i = 0; i < 4; i++) { const t = 0.3 + i * 0.17, px = a[0] + (c[0] - a[0]) * t, pz = a[2] + (c[2] - a[2]) * t; s.limb(SURF.bark, 0x3a2d25, [px, k * 1.4, pz], [px + (r() - 0.5) * 0.7, k * 1.4 + 0.4 + r() * 0.6, pz + (r() - 0.5) * 0.7], [[0, 0.05, 0.05], [1, 0.012, 0.012]], { seg: 6 }); }
    solid(x, 0, z, ry ? k * 1.9 : len, k * 1.9, ry ? len : k * 1.9, 'soft'); s.bake();
  }
  // The log bridge
  { const z = streamZ(3); for (const e of [-0.62, -0.2, 0.22, 0.64]) s.limb(SURF.bark, 0x51402f, [3 + e, 0.05, z + 2.9], [3 + e, 0.05, z - 2.9], [[0, 0.17, 0.17], [1, 0.15, 0.15]], { seg: 10 }); for (let i = 0; i < 17; i++) s.box(SURF.wood, [0x5d4a38, 0x4c3c2e, 0x6b5642][i % 3], 3 + (r() - 0.5) * 0.12, 0.215, z - 2.6 + i * 0.325, 1.6 + r() * 0.2, 0.06, 0.27, { r: 0.012, ry: (r() - 0.5) * 0.07 }); for (const q of [-1, 1]) { for (const e of [-2.4, 0, 2.4]) s.limb(SURF.bark, 0x4a3a2c, [3 + q * 0.86, 0, z + e], [3 + q * 0.9, 1.05, z + e], [[0, 0.055, 0.055], [1, 0.045, 0.045]], { seg: 8 }); s.limb(SURF.cloth, 0xb09a6a, [3 + q * 0.9, 0.95, z + 2.4], [3 + q * 0.92, 0.78, z], [[0, 0.018, 0.018], [1, 0.018, 0.018]], { seg: 6 }); s.limb(SURF.cloth, 0xb09a6a, [3 + q * 0.92, 0.78, z], [3 + q * 0.9, 0.95, z - 2.4], [[0, 0.018, 0.018], [1, 0.018, 0.018]], { seg: 6 }); } s.bake(); solid(3, 0, z, 1.7, 0.24, 5.4, 'soft'); }

  // ---- 3: the old road ---------------------------------------------------------------------------------
  /** A big thing with its boxes. */
  const boxes = (list: readonly Solid[], kind: Box['kind']) => list.map(([x, y, z, w, h, d]) => solid(x, y, z, w, h, d, kind));
  const obj = (name: string, x: number, z: number, ry = 0, ...more: unknown[]) => {
    const own = name in army ? army : name in power ? power : null, draw = own && (own as unknown as Record<string, (...a: unknown[]) => void>)[name];
    if (!draw) throw new Error(`No model ${name}`);
    draw(s, x, z, ry, ...more); const kind = name === 'sandbags' || name === 'tent' ? 'soft' : 'metal';
    boxes(own === army ? army.solidsOf(name === 'truck' ? (more[0] === 'stands' ? 'truckStands' : 'truckTipped') : name, x, z, ry, more[0] as number) : power.solidsOf(name, x, z, ry), kind);
  };
  /** Something that moves or goes: a mesh of its own. */
  const loose = (f: (q: Sculpt) => void) => { const q = new Sculpt(); f(q); const m = q.build(mats.model); scene.add(m); return m; };
  obj('scoutCar', -7, -17, 0); const caseAt = spot(army.CASE.at, -7, -17, 0);
  const rifle = new THREE.Group(), gun = weaponModel('rifle', mats, false).root; { const mid = new THREE.Box3().setFromObject(gun).getCenter(new THREE.Vector3()); gun.position.sub(mid); rifle.add(gun); rifle.position.copy(caseAt); rifle.position.y += 0.05; rifle.rotation.copy(army.CASE.rotation); scene.add(rifle); }
  obj('tank', 5, -112, E); obj('carrier', -12, -97, 0); obj('truck', 12, -92, E, 'tipped'); obj('truck', -10, -132, E, 'stands'); const chargeAt = spot(army.CHARGE, -10, -132, E);
  obj('fieldGun', -17, -120, 0); obj('tent', 21, -133, E); obj('ammoStack', 16.4, -139, 0); obj('fieldDesk', 14.8, -131, E); obj('watchtower', 23, -118, 0); obj('boom', 0.4, -143, 0); obj('brazier', 16.6, -125.4); obj('lampMast', 12.4, -129.4, -E);
  for (const [x, z, ry] of [[-3.5, -139, 0], [9.5, -134, 0], [15, -118.5, 0], [11, -125.5, E], [-1.5, -121, 0]] as const) obj('sandbags', x, z, ry, 3);
  for (const [x, z] of [[-5, -104], [1.6, -126.5], [-15.5, -109], [8.5, -99.5]]) obj('hedgehog', x, z);
  bulb(16.6, 1.05, -125.4, 'camp', { color: '#ff8a3c', power: 30, reach: 12, flicker: 0.35, size: 1 }); bulb(20.6, 2.42, -133, 'camp', { color: '#bfe0ff', power: 26, reach: 11, size: 0.5 });
  bulb(13.1, 4.1, -129.4, 'camp', { color: '#d9ecff', power: 46, reach: 17, size: 1.1 }); bulb(23, 5.9, -119.42, 'camp', { color: '#d9ecff', power: 34, reach: 16, size: 1 }); bulb(1.5, 0.5, -42.5, 'camp', { color: '#ff8a3c', power: 22, reach: 10, flicker: 0.4, size: 0.8 });
  bulb(-7.2, 2.05, -14.9, 'case', { color: '#ffe0b4', power: 9, reach: 5, size: 0.01, drop: 0 }); bulb(-6.1, 2.35, -131.6, 'cargo', { color: '#cfe4ff', power: 15, reach: 8, size: 0.3 });
  bulb(-12.3, 0.66, -94.4, 'wreck', { color: '#ff7a33', power: 13, reach: 7, size: 0.5, flicker: 0.5, glow: 0.8, drop: -0.6 }); bulb(9.6, 0.14, -89.6, 'wreck', { color: '#ffb03a', power: 11, reach: 8, size: 0.35, flicker: 0.45 }); // What still smoulders in the carrier, and a flare in the snow
  bulb(-6.38, 0.78, -19.1, 'car', { color: '#ffe2b0', power: 11, reach: 14, size: 0.7, flicker: 0.12, drop: -0.75 }); // Its light comes from well above the bead: this close to the snow it would burn a white hole into it

  // ---- 4: the wall, the gate and the yard ----------------------------------------------------------------
  for (const e of [-1, 1]) { power.wallRun(s, e * 15.35, -152, 0, 22.9, { seed: 40 + e }); boxes(power.wallSolids(22.9).map(([x, y, z, w, h, d]): Solid => [x + e * 15.35, y, z - 152, w, h, d]), 'concrete'); unseen(e * 15.35, 3.6, -152, 22.9, 8, 0.4); power.gatePost(s, e * HINGE.post, -152, 0, e as 1 | -1); boxes(power.solidsOf('gatePost', e * HINGE.post, -152, 0), 'concrete'); }
  unseen(0, 3.4, -152, 7.8, 8, 0.4);
  const gate = loose((q) => { for (const e of [-1, 1] as const) power.gateLeaf(q, e * HINGE.leaf, -152, 0, -e as 1 | -1); }), wreck = loose((q) => { power.gateBent(q, -4.3, -156.4, 0.25, 1); power.gateBent(q, 4.5, -157.2, -0.4, -1); }); wreck.visible = false;
  const gateBox = solid(0, 0, -152, 6, 3.4, 0.24, 'metal'), wreckBoxes = [...boxes(power.solidsOf('gateBent', -4.3, -156.4, 0), 'metal'), ...boxes(power.solidsOf('gateBent', 4.5, -157.2, 0), 'metal')], gateAt = new THREE.Vector3(0, 0, -151.2); for (const q of wreckBoxes) q.enabled = false;
  const armed = loose((q) => army.charge(q, 0, 1.35, -151.86, 0)); armed.visible = false;
  for (const e of [-1, 1]) bulb(e * HINGE.post, 4.0, -151.0, 'gate', { color: '#ffb35c', power: 30, reach: 16, size: 0.45, glow: 0.6, drop: 0.7 });
  const kit = new THREE.Vector3(22.6, 1, -134.1), box = loose((q) => { // The detonator: a handle with a guard over the button, and its coil of wire
    q.box(SURF.polymer, 0x4b5238, 23.05, 1.17, -134.62, 0.13, 0.12, 0.2, { r: 0.02, ry: 0.5 }); q.box(SURF.metal, 0xb9bec4, 23.05, 1.245, -134.62, 0.07, 0.03, 0.1, { r: 0.008, ry: 0.5 }); q.rod(SURF.glow, hdr('#ffb23a', 2.4), 23.0, 1.238, -134.52, 0.012, 0.012, { seg: 10 }); q.rod(SURF.metal, 0x9aa0a6, 23.1, 1.31, -134.7, 0.004, 0.16, { seg: 5 });
    for (let k = 0; k < 5; k++) q.add(new THREE.TorusGeometry(0.085 - k * 0.004, 0.008, 6, 22), SURF.rubber, k % 2 ? 0xc9502a : 0xb8451f, { x: 23.3, y: 1.12 + k * 0.014, z: -134.62, rx: Math.PI / 2 }); q.bake();
  });
  const FULL: [number, number][] = [[-12, -166], [11, -169], [-10, -189], [12, -193]], bursts: { at: THREE.Vector3; live: boolean; tips: THREE.Vector3[] }[] = [];
  let onBurst: ValleyMap['onBurst'] = null; const arcs = new power.Arcs(), flash = lights.add({ x: 0, y: 3, z: -170, color: '#8fc4ff', power: 0, range: 14, on: true }), near = new THREE.Vector3(); let spark = 1; scene.add(arcs.mesh);
  const arc = (from: THREE.Vector3, to: THREE.Vector3, secs: number) => { arcs.strike(from, to, secs); near.lerpVectors(from, to, 0.5); };
  FULL.forEach(([x, z], i) => { const ry = i % 2 ? E : 0, whole = loose((q) => power.transformer(q, x, z, ry, { no: i + 1 })), burnt = loose((q) => power.transformer(q, x, z, ry, { no: i + 1, burnt: true })); burnt.visible = false; boxes(power.solidsOf('transformer', x, z, ry), 'metal'); const at = new THREE.Vector3(x, 2, z), q = { at, live: true, tips: power.TIPS.transformer.map((p) => spot(p, x, z, ry)) }; bursts.push(q); const glow = bulb(x, 3.9, z, 'yard', { color: '#9fd0ff', power: 16, reach: 9, size: 0.7, flicker: 0.3 });
    breakables.add({ kind: 'plastic', at: { x, y: 1.7, z }, size: { x: ry ? 3.7 : 2.9, y: 3.4, z: ry ? 2.9 : 3.7 }, hits: 9, color: 0x9fd0ff, onBreak: () => { q.live = false; whole.visible = false; burnt.visible = true; glow.dead = true; for (let i = 0; i < 6; i++) arc(q.tips[i % 3], i < 3 ? at.clone().add(new THREE.Vector3(Math.cos(i * 2.1) * 4, -2, Math.sin(i * 2.1) * 4)) : new THREE.Vector3((i - 4) * 4.8, 7.2, z > -180 ? -172 : -198), 0.7 + i * 0.12); map.onBurst?.(at); } }); });
  for (const [x, z, ry] of BREAKERS) obj('breaker', x, z, ry);
  obj('kiosk', -20.5, -202, Math.PI); obj('kiosk', 21, -161, E); for (const [x, z, ry] of [[-20.5, -202, Math.PI], [21, -161, E]]) { const { p, w, h } = power.KIOSK.window, at = spot(p, x, z, ry), t = ry === E; s.box(SURF.glow, hdr('#ffcf8a', 0.7), at.x, at.y, at.z, t ? 0.02 : w, h, t ? w : 0.02); const l = spot(power.KIOSK.lamp, x, z, ry); bulb(l.x, l.y, l.z, 'yard', { color: '#ffc27a', power: 14, reach: 8, size: 0.4 }); }
  for (const [x, z] of [[2, -200], [-4, -206], [7.5, -207.5]]) obj('cabinetRow', x, z); for (const [x, z] of [[-6, -158], [18, -205], [-22, -165]]) obj('drumRow', x, z); obj('coolingFan', 16.5, -198, 0); obj('coolingFan', -17, -183, E);
  power.pipes(s, 12.6, -211.6, 0, 9, { snow: true }); boxes(power.pipeSolids(9).map(([x, y, z, w, h, d]): Solid => [x + 12.6, y, z - 211.6, w, h, d]), 'metal');
  // An alarm post beside each hut: a red lamp that turns, and a box with a handle
  const alarmGlass: TouchPanel[] = [];
  const ALARMS: [number, number, number][] = [[18.6, -162.6, E], [-18.2, -200.4, Math.PI]], alarms = ALARMS.map(([x, z, ry]) => spot([0, 0, -0.8], x, z, ry)), beacons = ALARMS.map(([x, z, ry], i) => {
    const at = (a: number, y: number, c: number) => spot([a, y, c], x, z, ry), turned = Math.abs(Math.sin(ry)) > 0.7; s.rod(SURF.metal, 0x565f64, x, 1.4, z, 0.055, 2.8, { seg: 12 }); s.box(SURF.poured, 0x7b7f7c, x, 0.09, z, 0.5, 0.18, 0.5, { r: 0.03 });
    const face = at(0, 1.32, -0.155), panel = new TouchPanel({ w: 0.34, h: 0.42, look: 'alarm', name: `警報 ${i + 1}`, before: ['ALARM', 'Yard'], after: ['OFF', 'Yard quiet'] }).place(face.x, face.y, face.z, ry + Math.PI, 0.16); panelCase(s, panel, { hood: true, shell: 0xb23a28, deep: 0.09 }); scene.add(panel.mesh); alarmGlass.push(panel);
    for (const y of [1.1, 1.52]) { const q = at(0, y, -0.03); s.box(SURF.metal, 0x565f64, q.x, y, q.z, turned ? 0.12 : 0.2, 0.05, turned ? 0.2 : 0.12, { r: 0.01 }); } for (const k of [-0.035, 0.035]) { const q = at(k, 0.66, -0.065); s.rod(SURF.rubber, 0x14161a, q.x, 0.66, q.z, 0.014, 0.9, { seg: 7 }); }
    s.rod(SURF.metal, 0x23282b, x, 2.83, z, 0.12, 0.08, { seg: 18 }); s.rod(SURF.metal, 0x23282b, x, 3.13, z, 0.1, 0.05, { seg: 18 }); for (let k = 0; k < 5; k++) { const w = k * 1.2566; s.rod(SURF.metal, 0x23282b, x + Math.cos(w) * 0.1, 2.98, z + Math.sin(w) * 0.1, 0.008, 0.28, { seg: 5 }); } s.bake(); solid(x, 0, z, 0.3, 3, 0.3, 'metal');
    return bulb(x, 2.98, z, `siren${i}`, { color: '#ff3524', power: 34, reach: 15, size: 0.9, drop: 0 });
  });
  const BUS: [[number, number, number], [number, number, number]] = [[-23, 3.6, -195], [-9.5, 3.6, -195]]; power.busbars(s, ...BUS); boxes(power.busSolids(...BUS), 'metal');
  // Steel frames over the yard, and the lines they carry: in from the woods, over the frames, into the hall and out down the slope
  const FRAMES = [-172, -198], tips = FRAMES.map((z) => power.frameTips(16, 9).map(([x, y]): [number, number, number] => [x, y, z])); for (const z of FRAMES) { power.frame(s, 0, z, 0, 16, 9); boxes(power.frameSolids(16, 9).map(([x, y, , w, h, d]): Solid => [x, y, z, w, h, d]), 'metal'); }
  power.HALL.bushings.forEach(([x, y, z], i) => { power.cable(s, tips[0][i], tips[1][i], 0.9); power.cable(s, tips[1][i], [x, y, z - 239], 0.5); });
  for (const [x, z] of [[-24.6, -158], [24.6, -176], [-24.6, -190], [24.6, -208]]) { s.rod(SURF.metal, 0x59646a, x, 2.5, z, 0.06, 5, { seg: 10 }); bulb(x * 0.975, 4.9, z, 'yard', { color: '#ffa64d', power: 40, reach: 17 }); }

  // ---- 5: the turbine hall ---------------------------------------------------------------------------------
  power.hall(s, 0, -239, 0); power.hallFloor(s, 0, -239, 0); boxes(power.hallSolids().map(([x, y, z, w, h, d]): Solid => [x, y, z - 239, w, h, d]), 'concrete');
  for (const { p, w, h, along } of power.HALL.windows) unseen(p[0], p[1] - h / 2, p[2] - 239, along === 'x' ? w : 0.3, h, along === 'x' ? 0.3 : w); // Shots go through the windows, people do not
  { const o = new THREE.Object3D(), panes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x9fb8c8, transparent: true, opacity: 0.2, roughness: 0.22, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }), power.HALL.panes.length); panes.userData.noShadow = true;
    power.HALL.panes.forEach(({ p, w, h, along }, i) => { o.position.set(p[0], p[1], p[2] - 239); o.rotation.y = along === 'z' ? E : 0; o.scale.set(w, h, 1); o.updateMatrix(); panes.setMatrixAt(i, o.matrix); }); panes.computeBoundingSphere(); scene.add(panes); }
  { const { p } = power.HALL.plate; s.box(SURF.paint, 0xe9eef4, 0, p[1], p[2] - 239 + 0.03, 7.2, 1.26, 0.05, { r: 0.02 }); lettering(s, 'ORISON', 0.46, 0x1d56b4, { x: -2.2, y: p[1] + 0.02, z: p[2] - 239 + 0.062 }, { weight: 800 }); lettering(s, '節電にご協力ください', 0.32, 0x1d56b4, { x: 1.25, y: p[1] + 0.2, z: p[2] - 239 + 0.062 }, { jp: true, weight: 700 }); lettering(s, 'THANK YOU FOR SAVING POWER', 0.17, 0x55657a, { x: 1.25, y: p[1] - 0.24, z: p[2] - 239 + 0.062 }); s.bake(); }
  for (const e of [-1, 1]) for (const z of [HALL.z0 - 0.3, HALL.z1 + 0.3]) { power.wallRun(s, e * 23.1, z, 0, 8, { sign: false }); boxes(power.wallSolids(8).map(([x, y, , w, h, d]): Solid => [x + e * 23.1, y, z, w, h, d]), 'concrete'); unseen(e * 23.1, 3.6, z, 8, 8, 0.4); }
  for (const [x, y, z] of power.HALL.outside) bulb(x, y, z - 239 + Math.sign(z) * 0.3, 'yard', { color: '#ffb866', power: 26, reach: 13, size: 0.5 });
  const door = new THREE.Group(), leaf = new Batcher(); leaf.box(mats.metal, 0, 0, 0, 3, 3, 0.14, { color: 0x36505a }); door.add(leaf.build()); door.position.set(0, 0, HALL.z1); scene.add(door); const doorBox = solid(0, 0, HALL.z1, 3, 3, 0.5, 'metal'); let doorUp = 0;
  obj('turbineSet', -8, -232, E); obj('turbineSet', 8, -246, E); for (const [x, z] of [[1, -226], [-2, -243], [-9, -250]]) obj('cabinetRow', x, z); obj('drumRow', 2.5, -236); obj('drumRow', 10, -229.5);
  const PANELS: [number, number, number][] = [[-17.9, -224.5, -E], [17.9, -230.4, E], [-10.5, -260.9, Math.PI]], breakers = PANELS.map(([x, z, ry]) => new THREE.Vector3(x + (Math.abs(ry) > 1 ? Math.sign(-x) * 1.2 : 0), 0, z + (ry === Math.PI ? 1.2 : 0)));
  PANELS.forEach(([x, z, ry], i) => obj('switchboard', x, z, ry, { no: i + 1 })); const levers = PANELS.map(([x, z, ry]) => { const hub = new THREE.Group(), arm = loose((q) => power.lever(q)); hub.add(arm); hub.position.copy(spot(power.LEVER.pivot, x, z, ry)); hub.rotation.y = ry; scene.add(hub); return { arm, to: 0 }; }); obj('controlDesk', 7, -257.5, Math.PI);
  // Orison has put new glass on the old boards: one sheet on each breaker, three on the desk
  const glass = (spec: PanelSpec, at: [number, number, number], lean: number, x: number, z: number, ry: number, deep: number) => { const p = new TouchPanel(spec), q = spot(at, x, z, ry); p.place(q.x, q.y, q.z, ry + Math.PI, lean); panelCase(s, p, { deep }); scene.add(p.mesh); return p; };
  const boards = PANELS.map(([x, z, ry], i) => glass({ w: 0.66, h: 0.5, look: 'grid', name: `第${i + 1}遮断器  BREAKER ${i + 1}`, before: ['OPEN', 'No current'], after: ['CLOSED', '66 kV'] }, [power.GLASS.board[0], power.GLASS.board[1], power.GLASS.board[2]], 0, x, z, ry, 0.03));
  const starter = glass({ w: 0.86, h: 0.42, look: 'wave', name: 'LINE 送電  NORTH', before: ['DEAD', 'Hold to start the line'], after: ['LIVE', 'Charging'] }, power.GLASS.desk, 0.75, 7, -257.5, Math.PI, 0.06), sides = power.DESK.screens.map(({ p, rx }, i) => glass({ w: 0.62, h: 0.4, look: i ? 'bars' : 'grid', name: i ? 'TURBINES  発電' : 'YARD  変電', before: i ? ['2 of 2', 'Running'] : ['4 banks', 'On load'], after: ['', ''], plain: true }, p, rx, 7, -257.5, Math.PI, 0.05)); for (const p of sides) p.held = 0.75; s.bake();
  const desk = new THREE.Vector3(7, 0, -256.2);
  for (const [i, x, z] of [[0, -12, -221], [0, 6, -221], [1, 14, -236], [1, 1, -239], [2, -12, -255], [2, 8, -256]] as const) { s.rod(SURF.metal, 0x2c3134, x, 7.9, z, 0.022, 2.2, { seg: 8 }); s.limb(SURF.paint, 0x3d5148, [x, 6.42, z], [x, 6.84, z], [[0, 0.42, 0.42], [0.25, 0.36, 0.36], [0.7, 0.13, 0.13], [1, 0.07, 0.07]], { seg: 22 }); bulb(x, 6.38, z, `hall${i}`, { color: '#ffd28a', power: 170, reach: 24, size: 1.1 }); }
  for (const [x, y, z] of power.HALL.lamps) bulb(x - Math.sign(x) * 0.2, y, z - 239, `hall${z > 10 ? 0 : z > -10 ? 1 : 2}`, { color: '#ffd28a', reach: 0, size: 0.5 });
  for (const [x, z] of [[-18.4, -231], [18.4, -224], [18.4, -250], [-5, -261.4], [-10, -216.6]]) bulb(x, 3.4, z, 'alarm', { color: '#ff3b2a', power: 60, reach: 17, size: 0.9, flicker: 0.2 });

  // ---- 6: down to the railway --------------------------------------------------------------------------------
  for (const [i, [x, z]] of ([[3.5, -268], [-6, -280], [8, -293], [-7.5, -306], [5.5, -319]] as [number, number][]).entries()) { s.rod(SURF.metal, 0x4b545c, x, 2.1, z, 0.07, 4.2, { seg: 10 }); solid(x, 0, z, 0.24, 4.2, 0.24, 'metal'); bulb(x, 4.1, z, 'line', { color: '#ffb566', power: 40, reach: 15 }).wait = i * 0.35; }
  { const HT = 20, spots = [-276, -309].map((z): [number, number] => [edgesAt(z).east - 2.6, z]); let from = power.HALL.bushings.map(([x, , z]): [number, number, number] => [x, 10, -239 - z + 1.2]);
    for (const [x, z] of [...spots, [70, -352] as [number, number]]) { const ry = 0.35, ends = power.pylonTips(HT).slice(1, 4).map((p) => spot(p, x, z, ry).toArray() as [number, number, number]); if (x < 60) { power.pylon(s, x, z, ry, HT); boxes(power.pylonSolids(HT).map(([a, y, c, w, h, d]): Solid => [x + a, y, z + c, w, h, d]), 'metal'); } from.forEach((q, i) => power.cable(s, q, ends[i], 1.3)); from = ends; } }
  b.box(mats.concrete, 0, -1, -339.3, 56, 1.01, 0.6, { color: 0x6b7280 }); b.box(mats.matte, 0, 0.012, -338.2, 50, 0.02, 0.42, { color: 0xb5861f });
  for (const x of [-15, 0, 15]) { s.rod(SURF.metal, 0x4b545c, x, 2.1, -333, 0.08, 4.2, { seg: 10 }); solid(x, 0, -333, 0.24, 4.2, 0.24, 'metal'); bulb(x, 4.1, -333.2, 'line', { color: '#ffd09a', power: 44, reach: 16 }).wait = 2.2; }
  for (const [x, z, w, h, d] of [[-9, -334.4, 2.2, 1.2, 1.1], [-5.6, -336, 1.2, 1.2, 1.2], [6, -334.8, 2.4, 1.1, 1], [10.5, -336.4, 1.3, 1.5, 1.3], [-18, -335, 2.2, 1.3, 1.2], [19, -334.6, 1.6, 1.4, 1.2]]) { crateShape(s, w > 2 ? 'wood' : 'case', x, 0, z, w, h, d, w > 2 ? 0x7a5230 : 0x55606f); snowCap(s, x, h - 0.02, z, w, d, 0.12, Math.round(x + z)); solid(x, 0, z, w, h, d, 'metal'); }
  b.box(mats.metal, 0, -0.62, -341.3, 200, 0.14, 0.09, { color: 0x8f9aa8 }); b.box(mats.metal, 0, -0.62, -342.75, 200, 0.14, 0.09, { color: 0x8f9aa8 });
  const train = new THREE.Group(), tb = new Batcher(), ts = new Sculpt(), warm: { lamp: Lamp; x: number }[] = []; carriages(tb, ts, mats, 0, [-23.6, 0, 23.6], (x) => warm.push({ x: -x, lamp: lights.add({ x: 400, y: 1.6, z: -339.2, color: '#ffb873', power: 16, range: 9, on: false }) }));
  // The engine: a round nose with a plough, one big lamp and two small ones
  ts.limb(SURF.paint, 0x2c4a44, [-34.4, 1.05, 1.5], [-38.4, 0.55, 1.5], [[0, 1.5, 1.82], [0.3, 1.5, 1.8], [0.55, 1.46, 1.55], [0.75, 1.36, 1.18], [0.92, 1.2, 0.98], [1, 1.02, 0.82]], { seg: 40, square: 4.2 });
  ts.limb(SURF.paint, 0xd8c79a, [-34.45, 0.75, 1.5], [-38.42, 0.62, 1.5], [[0, 1.52, 0.07], [0.55, 1.48, 0.07], [0.75, 1.385, 0.07], [0.92, 1.22, 0.07], [1, 1.05, 0.07]], { seg: 40, square: 5 });
  for (const e of [-1, 1]) { ts.box(SURF.glass, 0x101e26, -36.3, 2.2, 1.5 + e * 0.62, 1.0, 0.1, 1.06, { r: 0.04, rz: 0.52 }); ts.box(SURF.chrome, 0xb8a27c, -36.3, 2.17, 1.5 + e * 0.62, 1.1, 0.08, 1.16, { r: 0.03, rz: 0.52 }); ts.rod(SURF.chrome, 0xb8a27c, -38.42, 0.3, 1.5 + e * 0.72, 0.17, 0.16, { axis: 'x', seg: 18 }); ts.rod(SURF.glow, hdr('#ffe9c0', 3), -38.5, 0.3, 1.5 + e * 0.72, 0.12, 0.04, { axis: 'x', seg: 18 }); ts.limb(SURF.metal, 0x23272d, [-39.1, -0.6, 1.5], [-37.6, -0.52, 1.5 + e * 1.55], [[0, 0.09, 0.4], [1, 0.06, 0.34]], { seg: 10 }); }
  ts.rod(SURF.chrome, 0xb8a27c, -38.4, 1.05, 1.5, 0.3, 0.3, { axis: 'x', seg: 24 }); ts.rod(SURF.glow, hdr('#fff3d8', 5), -38.56, 1.05, 1.5, 0.23, 0.04, { axis: 'x', seg: 24 });
  ts.into(tb, mats.model); train.add(tb.build()); train.rotation.y = Math.PI; train.position.set(-260, 0, -340.35); train.visible = false; scene.add(train); const head = bulb(0, 1.02, -341.85, 'train', { color: '#fff0d0', power: 70, reach: 26, size: 1.9, glow: 1.3 }); head.power = 0; head.level = 0;
  let coming = -1, far0 = 1, here = false; const boarding = new THREE.Vector3(2, 0, -338.4);

  // ---- Edges -----------------------------------------------------------------------------------------
  for (const q of bulbs) if (q.group.startsWith('hall') || q.group === 'line') { q.power = q.level = 0; if (q.lamp) q.lamp.on = false; }
  for (const e of edgeWalls()) unseen(e.x, 0, e.z, e.w, 15, e.d); unseen(0, 0, SOUTH + 0.8, 60, 15, 1.6); unseen(0, 0, NORTH - 1, 60, 15, 1.6);
  const pads = new PadField(s, world, lights);
  for (const [x, z] of [[7, -33], [-8, -68], [-3, -103], [9, -121], [-14, -140]]) pads.add('leap', x, z);

  // ---- Assemble --------------------------------------------------------------------------------------
  s.into(b, mats.model); const padGlow = pads.build();
  const brush = undergrowth(air, (x, z) => !paved(z) && away(x, z, TRAIL) > 1.1 && away(x, z, ROAD) > 3.4 && away(x, z, DOWN) > 1.2 && !(z < -50 && z > -59) && !pads.list.some((p) => Math.hypot(p.x - x, p.z - z) < 1.6) && !(x > 17.4 && x < 24.6 && Math.abs(z + 133) < 2.8) && !KEEP.slice(0, 7).some((k) => Math.hypot(k[0] - x, k[1] - z) < k[2] * 0.55), 1500);
  const snow = new Blizzard(air, 3200, [[-19, 19, -262, -216], [18, 24, -135.2, -130.8]], HALL.h);
  // Beyond this the fog has swallowed everything anyway
  const FAR = DETAIL.lite ? 70 : 100, blocks = b.build(34), thin: { o: THREE.Object3D; ball: THREE.Sphere }[] = []; for (const g of [blocks, woods, brush]) for (const o of g.children) { const m = o as THREE.Mesh, i = o as THREE.InstancedMesh; o.userData.until = FAR; if (i.isInstancedMesh) i.computeBoundingSphere(); else if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); thin.push({ o, ball: (i.isInstancedMesh ? i.boundingSphere : m.geometry.boundingSphere)! }); }
  scene.userData.coarse = 42; // Machines and wrecks further away than this are drawn from a coarse copy
  scene.add(blocks, padGlow, floorMesh(air, world.boxes, trees), streamMesh(air), brush, glows.build(air), new Mist(air, mistSpots(90, 34)).mesh, snow.mesh);
  // What an army left where it stopped. Beside wrecks and sandbags, where somebody last put it down
  const litter = new LooseThings(world), PETROL = 0xa8332a, FIELD = 0x7a8058, lie = true;
  for (const [name, x, z, ry = 0, o] of [
    ['helmet', -9.3, -19.8, 0.4], ['ammo', -5.1, -19.6, 0.3], ['jerrycan', -8.9, -14.3, 0.2, { tint: FIELD }], ['mess', -5.2, -20.4, 1], ['tin', 1, -54.3, 1, { tint: 0xb9543a, lie }], ['helmet', 3.6, -55.5, 2, { lie }],
    ['helmet', 2, -108.6, 1], ['ammo', 8.7, -114.7, 0.2], ['ammo', 9.1, -114.4, 1.2, { lie }], ['jerrycan', 1.1, -114.8, 0.6, { tint: FIELD, lie }], ['jerrycan', -9.7, -99.6, 0.2, { tint: FIELD }], ['ammo', -9.8, -94.2, 1.4], ['helmet', -15.3, -92.2, 0], ['jerrycan', 9.2, -89.2, 1, { tint: PETROL, lie }], ['ammo', 14.6, -88.9, 0.5],
    ['jerrycan', -6.3, -130.4, 0.3, { tint: FIELD }], ['jerrycan', -6.4, -129.8, 0.5, { tint: PETROL }], ['helmet', -3.9, -138.1, 0.5], ['ammo', -2.7, -138.2, 0.2], ['ammo', 9.2, -133.2, 0.1], ['helmet', 10.2, -133.1, 1.8, { lie }], ['mess', 15.4, -124.6, 0.6], ['mess', 17.7, -124.8, 2.4], ['tin', 17.4, -126.5, 0, { tint: 0xd9b45a }], ['tin', 15.5, -126.3, 1, { tint: 0xb9543a, lie }], ['ammo', 14.5, -138.6, 1.5], ['shovel', 11.2, -132.6, 0.4],
    ['jerrycan', -4.2, -159.4, 0.2, { tint: PETROL }], ['ammo', 19.2, -162.6, 1.5], ['mess', 19.4, -160.2, 0.5], ['helmet', -18.6, -203, 1], ['jerrycan', 15.9, -204.6, 1, { tint: FIELD }], ['jerrycan', 4.6, -236.2, 0.1, { tint: PETROL }], ['tin', 4.9, -256.4, 0.4, { tint: 0xd9b45a, lie }], ['shovel', -9.8, -227.2, 1.5],
    ['helmet', -7.2, -306.9, 0.7], ['ammo', -5.7, -334.6, 0.2], ['jerrycan', 4.2, -335.2, 0.4, { tint: FIELD }], ['mess', 7.6, -334.2, 0.3], ['shovel', -11.2, -334.6, 0.2],
  ] as [ThingName, number, number, number?, Put?][]) litter.put(name, x, z, { ...o, ry });
  scene.add(litter.build(mats.model));
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial(), Math.max(1, bulbs.length)); bulbs.forEach((l, i) => { beads.setMatrixAt(i, new THREE.Matrix4().makeScale(l.glow.size < 0.1 ? 0 : 1, 1, 1).setPosition(l.glow.x, l.glow.y, l.glow.z)); beads.setColorAt(i, l.color); }); beads.count = bulbs.length; beads.frustumCulled = false; scene.add(beads); const tone = new THREE.Color();

  const nav = new NavGrid(world, { minX: -27, maxX: 27, minZ: NORTH, maxZ: SOUTH }, 0.6);
  const lit = (group: string, atOnce: boolean) => { for (const l of bulbs) if (l.group === group) { l.power = 1; if (atOnce) { l.wait = 0; l.level = 1; } } };
  let casters: { m: THREE.Mesh; ball: THREE.Sphere }[] | null = null;
  const map: ValleyMap = {
    scene, collision: world, nav, lights, mats, pads, mirror: null, breakables, loose: litter, unmirrored: [], tint: [0.95, 1.02, 1.04], footstep: 'snow', reach: 34,
    case: caseAt, charge: chargeAt, gateAt, desk, boarding, breakers, get onBurst() { return onBurst; }, set onBurst(f) { onBurst = f; },
    panels: { alarms: alarmGlass, breakers: boards, starter },
    kit, fetch() { box.visible = false; }, alarms, hush(i) { alarmGlass[i].finish(); beacons[i].dead = true; beacons[i].power = 0; },
    get train() { return here ? 'here' : coming >= 0 ? 'coming' : 'away'; },
    take() { rifle.visible = false; }, arm() { armed.visible = true; },
    blow() { armed.visible = false; gate.visible = false; wreck.visible = true; gateBox.enabled = false; for (const q of wreckBoxes) q.enabled = true; nav.rebuild(); },
    close(i, atOnce = false) { boards[i].finish(atOnce); const l = levers[i]; l.to = power.LEVER.down; if (atOnce) l.arm.rotation.x = l.to; else { const [x, z, ry] = PANELS[i]; for (const e of [-0.17, 0.17]) arc(spot([e, 0.95, -0.42], x, z, ry), spot([e, 1.75, -0.42], x, z, ry), 0.35); } lit(`hall${i}`, atOnce); },
    setLine(on, atOnce = false) { if (!on) return; starter.finish(atOnce); lit('line', atOnce); doorBox.enabled = false; if (atOnce) doorUp = 1; nav.rebuild(); },
    call(secs) { if (coming < 0) { coming = far0 = secs; train.visible = true; head.power = 1; } },
    indoors: (x, z) => Math.abs(x) < HALL.x && z < HALL.z0 && z > HALL.z1,
    hum: (eye) => bursts.reduce((k, q) => Math.max(k, q.live ? Math.max(0, 1 - eye.distanceTo(q.at) / 13) : 0), 0),
    muffle: (x, z) => Math.max(Math.abs(z - streamZ(x)) < 7 ? 1 : 0, bursts.some((q) => q.live && Math.hypot(q.at.x - x, q.at.z - z) < 8) ? 1 : 0),
    get nearing() { return coming < 0 ? 0 : 1 - (coming / far0) ** 2; },
    update(dt, time, eye) {
      for (const [i, q] of beacons.entries()) if (!q.dead) q.full = 0.25 + 1.3 * Math.max(0, Math.sin(time * 5.2 + i * 2)) ** 2; // Turns, slowly
      air.uTime.value = time % 5000; pads.haze.value = 0.02;
      sky.position.copy(eye); snow.update(dt, eye); pads.update(dt, time);
      map.footstep = eye.z < -152 && eye.z > -263 ? 'metal' : wadesAt(eye.x, eye.z) ? 'wet' : 'snow';
      if (coming > 0 || here) { // Brakes evenly, so it is still moving slowly when its doors reach the lamp
        coming = Math.max(0, coming - dt); if (coming <= 0) here = true; const k = coming / far0; train.position.x = -230 * k * k; head.glow.x = train.position.x + 38.9; if (head.lamp) { head.lamp.x = head.glow.x + 2; head.lamp.z = -340.5; }
        for (const w of warm) { w.lamp.x = train.position.x + w.x; w.lamp.on = Math.abs(w.lamp.x) < 60; }
      }
      spark -= dt; if (spark <= 0) { spark = 0.5 + Math.random() * 2.2; const q = bursts[Math.floor(Math.random() * bursts.length)]; if (q.live && eye.z < -120 && eye.z > -225) { const i = Math.floor(Math.random() * 3); arc(q.tips[i], q.tips[(i + 1) % 3], 0.25 + Math.random() * 0.4); } }
      arcs.update(dt, eye); flash.x = near.x; flash.y = near.y; flash.z = near.z; flash.power = arcs.glow * 60;
      for (const p of [...alarmGlass, ...boards, starter, ...sides]) p.update(dt, time);
      for (const l of levers) l.arm.rotation.x = damp(l.arm.rotation.x, l.to, 9, dt);
      doorUp = damp(doorUp, doorBox.enabled ? 0 : 1, 1.6, dt); door.position.y = doorUp * 2.9; door.visible = doorUp < 0.97;
      for (const [i, l] of bulbs.entries()) { if (l.power && l.wait > 0) { l.wait -= dt; continue; } l.level = damp(l.level, l.power && !l.dead ? 1 : 0, 6, dt); const shine = l.dead ? 0.02 : 0.03 + 0.97 * l.level; if (Math.abs(shine - l.shine) > 0.015) { l.shine = shine; beads.setColorAt(i, tone.copy(l.color).multiplyScalar(shine)); beads.instanceColor!.needsUpdate = true; } l.glow.power = l.full * l.level; if (l.lamp) l.lamp.on = l.level > 0.5; }
      for (const { o, ball } of thin) o.visible = ball.distanceToPoint(eye) < FAR;
      // The moon's shadows are painted on the ground, so real ones are only needed nearby
      if (!casters) { casters = []; scene.updateMatrixWorld(); scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !m.castShadow || (m as unknown as THREE.InstancedMesh).isInstancedMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh) return; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); if (m.geometry.boundingSphere!.radius > 1) casters!.push({ m, ball: m.geometry.boundingSphere!.clone().applyMatrix4(m.matrixWorld) }); }); }
      for (const { m, ball } of casters) m.castShadow = ball.distanceToPoint(eye) < 26;
      glows.update(); lights.update(dt, eye); litter.see(eye);
    },
  };
  return map;
}
const DETAIL_TREES = 1500;
/** Where the gate posts and the hinges stand. */
const BREAKERS: [number, number, number][] = [[-2.5, -177, 0], [4, -183, 0], [-19, -177, Math.PI / 2], [19.5, -181, Math.PI / 2], [1, -160.5, 0]];
const HINGE = { post: 3.45, leaf: 2.98 };
