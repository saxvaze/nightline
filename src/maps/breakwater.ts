import * as THREE from 'three';
import * as army from '../world/army';
import { Batcher } from '../world/Batcher';
import { CollisionWorld, type Box } from '../world/Collision';
import { DETAIL } from '../world/detail';
import { LightPool } from '../world/LightPool';
import { LooseThings, type ThingName } from '../world/looseThings';
import { makeMaterials, neonEnvironment } from '../world/materials';
import { NavGrid } from '../world/Nav';
import { carriages, engineNose } from '../world/nightline';
import { PadField } from '../world/pads';
import * as power from '../world/powerStation';
import { crate, roadBarrier } from '../world/props';
import { damp, lerp, seeded, smooth } from '../world/random';
import { Sculpt } from '../world/sculpt';
import { Sea, Spray, Wash, seaState } from '../world/Sea';
import { Beacons } from '../world/streetParts';
import { grit } from '../world/textures';
import { TouchPanel, panelCase } from '../world/touchPanel';
import { Weather } from '../world/Weather';
import { WetMirror, type GroundKind } from '../world/WetGround';
import { Barrier, type GameMap } from './GameMap';
import { BOAT, BOATS, COVER, DECKS, GATE, HALL, PATROL, POST, RAIL, SPANS, TRAIN, WATER, air, coverSolids, floorAt, floors, indoors, machines, refuges, walls, wetAt } from './breakwaterShape';
import { EDGE, FOG, MERCURY, SODIUM, Sweep, THICK, WHEEL_AT, bell, breaker, buoy, capsized, flanks, gantry, gateFrame, gateLeaf, guardPost, gunRack, hallShell, handWheel, landingBoat, lighthouse, mastLamp, parapet, patrolBoat, pedestal, ramp, stormSky, town, trestle, wetMap } from './breakwaterScenery';
import { shutter } from './rangeScenery';
import { DOOR as SHUTTER } from './rangeShape';
import { TIDE, Tide } from './tide';

export type BoatState = 'away' | 'comes' | 'docked';
export interface BreakwaterMap extends GameMap {
  readonly tide: Tide;
  /** How high the next waves stand: 1 is an ordinary one. */
  surge: number;
  /** Whether the wave comes over this place now: under the sky, on a deck, and not behind a gate that is shut. */
  wet(x: number, z: number): boolean;
  indoors(x: number, z: number): boolean;
  /** How high people stand here. */
  floorAt(x: number, z: number): number;
  /** Where the sirens hang. */
  readonly horns: readonly { x: number; y: number; z: number }[];
  /** Dry places to run to. */
  readonly refuges: readonly { x: number; z: number; low: boolean }[];
  /** The doors of the machine hall. */
  door(which: 'south' | 'north', open: boolean, atOnce?: boolean): void;
  /** How far each gate is shut, 0 to 1. It follows `sink` at the speed of its winch. */
  readonly gates: readonly { sink: number; now: number }[];
  /** Puts a gate where it belongs at once. */
  shut(i: 0 | 1, share: number): void;
  /** A landing boat comes in, or is there already. */
  boat(i: number, state: BoatState, atOnce?: boolean): void;
  readonly boats: readonly { state: BoatState; near: number }[];
  /** Where somebody stands who is about to leave boat `i`. */
  aboard(i: number, n: number): { x: number; z: number; yaw: number };
  /** Holds the player in the yard. */
  readonly bar: Barrier;
  readonly panels: { motors: TouchPanel };
  /** The hand wheel: how far it has been turned, in whole turns, and the point the hand reaches for. */
  turned: number;
  readonly rim: THREE.Vector3;
  /** The current in the hall is on: more lamps, and the shafts turn. */
  running: boolean;
  on?(what: 'door' | 'gate' | 'boat', at: { x: number; y: number; z: number }): void;
}

const LAUNCH = 7; // Seconds a landing boat needs from the dark to the edge of the yard

export function buildBreakwater(renderer: THREE.WebGLRenderer): BreakwaterMap {
  const r = seeded(909), lite = DETAIL.lite, scene = new THREE.Scene(), state = seaState(FOG, THICK), tide = new Tide();
  scene.fog = new THREE.FogExp2(FOG, THICK); scene.environment = neonEnvironment(renderer, 'snow'); scene.environmentIntensity = 0.3;
  const mats = makeMaterials({ wet: 1, rim: 0x1c3a40, frost: 0 }), world = new CollisionWorld(), lights = new LightPool(10), mirror = new WetMirror(0, 0.4), b = new Batcher(), s = new Sculpt();
  world.floorY = WATER; s.bare = true;
  const hemi = new THREE.HemisphereLight(0x6f909c, 0x2a3536, lite ? 1.4 : 1.05) /* Phones have no soft light from the lamps */, moon = new THREE.DirectionalLight(0xb4d2d8, 0.95); moon.position.set(-46, 62, -40); lights.castMoon(moon, 34);
  const sky = stormSky(state), sweep = new Sweep(state), far = town(330); scene.add(sky, far, sweep.group, lights.group, hemi, moon);
  const solid = (q: readonly [number, number, number, number, number, number], kind: Box['kind'] = 'concrete') => world.add(...q, { kind });

  // ---- Decks and walls --------------------------------------------------------------------------------
  const pave = (color: number, wet: number, kind: GroundKind) => { const m = mirror.patch(new THREE.MeshStandardMaterial({ map: slab, vertexColors: true, color, roughness: 0.82, metalness: 0 }), wet, kind); m.userData.tile = [5, 5]; return m; }, slab = grit(41, 150, 80);
  const deckMat = pave(0x7a8280, 0.74, 'barrier'); mirror.dry.set(HALL.x0, HALL.x1, HALL.z0, HALL.z1);
  for (const q of floors()) solid(q).walkable = true;
  for (const [n, d] of Object.entries(DECKS)) { const east = n === 'halt' ? TRAIN.x0 - 0.05 : d.x1; b.box(deckMat, (d.x0 + east) / 2, WATER - 1, (d.z0 + d.z1) / 2, east - d.x0, 1 - WATER, d.z1 - d.z0); }
  b.box(mats.concrete, (TRAIN.x0 + DECKS.halt.x1) / 2, WATER - 1, (DECKS.halt.z0 + DECKS.halt.z1) / 2, DECKS.halt.x1 - TRAIN.x0, 1 - WATER - 1.45, DECKS.halt.z1 - DECKS.halt.z0, { color: 0x4d5250 });
  for (const q of walls()) {
    const [x, y, z, w, h, d] = q, boat = y === PATROL.y; solid(q, boat || (x > TRAIN.x0 && h === TRAIN.h) ? 'metal' : 'concrete');
    if (y === 0 && h === RAIL.h) parapet(s, q, Math.round(x * 3 + z * 5));
    else if ((h === 9.4 && d > 30) || (z > HALL.z0 - 1 && z < HALL.z1 + 1 && h > 5 && w > 3)) b.box(mats.concrete, x, y, z, w, h, d, { color: 0x666d6a, uvShift: [Math.round(r() * 5), 0] });
    else if (h === 0.4 && y === HALL.h) { b.box(mats.concrete, x, y, z, w - 0.5, h, d - 0.5, { color: 0x4a514f }); for (let k = -5; k <= 5; k++) b.box(mats.matte, x, y - 0.07, z + k * 3.2, w - 1.8, 0.08, 0.14, { color: 0x262c2b }); }
    else if (h === 7.5 || h === 5.4) { b.box(mats.concrete, x, y, z, w, h, d, { color: 0x636967 }); b.box(mats.concrete, x, h - 0.02, z, w + 0.3, 0.32, d + 0.3, { color: 0x545a58 }); b.box(mats.matte, x, 0, z, w + 0.06, 0.4, d + 0.06, { color: 0x2f3433 }); }
    else if (h === 3.6 && d === 2.4) { b.box(mats.concrete, x, y, z, w - 0.04, h, d - 0.04, { color: 0x6a706d }); b.box(mats.concrete, x, h - 0.02, z, w + 0.16, 0.24, d + 0.16, { color: 0x5a605e }); b.box(mats.matte, x, 0.9, z, w + 0.01, 0.3, d + 0.01, { color: 0x9a7210 }); }
  }
  for (const q of air()) world.add(...q, { bulletproof: false }); flanks(s); hallShell(s); guardPost(s); gunRack(s, ...POST.rack); pedestal(s); trestle(s); lighthouse(s); patrolBoat(s); const heads = gantry(s);
  for (const q of machines()) solid(q, 'metal'); HALL.engines.forEach(([x, z], i) => power.turbineSet(s, x, z, 0, { no: i + 1 })); power.controlDesk(s, HALL.desk[0], HALL.desk[1], Math.PI);

  // ---- The Nightline ------------------------------------------------------------------------------------
  const tb = new Batcher(), ts = new Sculpt(), train = new THREE.Group(); ts.bare = true;
   carriages(tb, ts, mats, 0, TRAIN.cars.map((z) => -z), (x) => { lights.add({ x: TRAIN.x0 - 1.1, y: 1.6, z: -x, color: '#ffb873', power: 17, range: 9 }); }); engineNose(ts, -TRAIN.cars[1] + 11.1, 1.5, 1); ts.into(tb, mats.model); train.add(tb.build()); train.rotation.y = Math.PI / 2; train.position.set(TRAIN.x0, 0, 0); scene.add(train);
  lights.add({ x: 12, y: 1.05, z: TRAIN.front - 1.4, color: '#fff0d0', power: 40, range: 22 });

  // ---- What stands about --------------------------------------------------------------------------------
  for (const c of COVER) {
    const [kind, x, z, t] = c, ry = t * Math.PI / 2, seed = Math.abs(Math.round(x * 13 + z * 7)), turned = t % 2 === 1; for (const q of coverSolids(c)) solid(q, kind === 'sandbags' ? 'soft' : kind === 'block' || kind === 'barrier' ? 'concrete' : 'metal');
    if (kind === 'block') breaker(s, x, z, ry, seed); else if (kind === 'barrier') roadBarrier(s, x, z, turned, seed); else if (kind === 'hull') capsized(s, x, z, ry); else if (kind === 'cabinets') power.cabinetRow(s, x, z, ry, 4, seed);
    else if (kind === 'container') crate(s, 'container', x, 0, z, turned ? 2.44 : 6.1, 2.6, turned ? 6.1 : 2.44, [[0.12, 0.27, 0.27], [0.42, 0.44, 0.44], [0.36, 0.16, 0.1]][seed % 3] as never, seed); else if (kind === 'case') crate(s, 'case', x, 0, z, turned ? 1.2 : 1.7, 1.15, turned ? 1.7 : 1.2, 0x59676b, seed);
    else if (kind === 'truck') army.truck(s, x, z, ry, 'stands'); else (army as unknown as Record<string, (s: Sculpt, x: number, z: number, ry: number) => void>)[kind](s, x, z, ry);
  }

  // ---- Lamps --------------------------------------------------------------------------------------------
  const post = (x: number, z: number, dir: number, color: string, watts: number, horn = false) => { mastLamp(s, x, z, dir, color, horn); lights.add({ x: x + dir * 1.55, y: 5.9, z, color, power: watts * 1.9, range: 24 }); if (horn) horns.push({ x, y: 4.7, z }); }, horns: { x: number; y: number; z: number }[] = [];
  for (const [x, z, dir, color, watts, horn] of [
    [-8.65, 9, 1, SODIUM, 84, true], [-8.65, -24, 1, SODIUM, 84, false], [8.8, -44, -1, MERCURY, 78, false], [-8.65, -58, 1, MERCURY, 78, true], [8.8, -72, -1, MERCURY, 78, false], [-8.65, -84, 1, SODIUM, 84, false],
    [6.3, -138, -1, SODIUM, 70, false], [-6.15, -152, 1, SODIUM, 70, true], [6.3, -168, -1, SODIUM, 70, false], [-6.15, -181, 1, SODIUM, 70, false], [-19.65, -192, 1, MERCURY, 84, true], [19.8, -212, -1, MERCURY, 84, false], [-19.65, -226, 1, MERCURY, 84, false], [19.8, -238, -1, MERCURY, 84, false], [-19.65, -248, 1, MERCURY, 84, false],
    [-8.65, -270, 1, SODIUM, 78, true], [8.8, -283, -1, SODIUM, 78, false], [8.8, -300, -1, SODIUM, 84, false],
  ] as const) post(x, z, dir, color, watts, horn);
  heads.forEach(([x, y, z], i) => { if (i % 2 === 0 || !lite) lights.add({ x, y, z, color: MERCURY, power: 210, range: 30 }); });
  for (const [x, z] of [[0, -97.5], [-4.6, -104], [4.6, -116], [0, -123.4]] as const) { bell(s, x, 5.6, z, SODIUM, 3); lights.add({ x, y: 5.3, z, color: SODIUM, power: 96, range: 19 }); }
  const strong = ([[-9, -99], [9, -121], [0, -110]] as const).map(([x, z]) => { bell(s, x, 6.6, z, SODIUM, 2.2); return lights.add({ x, y: 6.3, z, color: '#ffb566', power: 110, range: 20, on: false }); });
  bell(s, -5.4, 2.3, -12.7, '#ffb566', 2.6); lights.add({ x: -5.4, y: 2.0, z: -12.7, color: '#ffb566', power: 13, range: 8 });
  lights.add({ x: PATROL.x, y: PATROL.y + 4.4, z: -226.6, color: '#bfeaff', power: 34, range: 13, matters: 1.6 }); lights.add({ x: -3, y: 4.2, z: -300.5, color: SODIUM, power: 40, range: 14 });
  const beacons = new Beacons([...SPANS.flatMap((q) => [[GATE.x, 22.4, q.z0 - 1.6, 1.5], [GATE.x, 22.4, q.z1 + 1.6, 1.5]] as [number, number, number, number][]), [0, 11.2, -110, 1.2], [-18.4, 9.8, -218.6, 1], [18.4, 9.8, -218.6, 1]]); scene.add(beacons.object);

  // ---- Gates, doors, boats, wheel --------------------------------------------------------------------------
  const moving = (q: Sculpt) => { const g = q.build(mats.model); g.userData.moves = true; g.traverse((o) => { o.userData.moves = true; }); return g; };
  const gates = SPANS.map((q, i) => {
    gateFrame(s, q.z0, q.z1); const len = q.z1 - q.z0 - 0.3, leaf = moving(gateLeaf(len, `D9-${i + 1}`)), mid = (q.z0 + q.z1) / 2, box = world.add(GATE.x, GATE.up, mid, GATE.thick, GATE.h, len, { kind: 'metal' }); leaf.position.set(GATE.x, GATE.up, mid); scene.add(leaf);
    const ropes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 7).translate(0, -0.5, 0), new THREE.MeshStandardMaterial({ color: 0x3a3c3b, roughness: 0.5, metalness: 0.7 }), 4); ropes.position.set(GATE.x, 18.9, mid); for (let k = 0; k < 4; k++) ropes.setMatrixAt(k, new THREE.Matrix4().makeTranslation(0, 0, (k < 2 ? -1 : 1) * (len / 2 - 0.6 - (k % 2) * 0.4))); ropes.frustumCulled = false; ropes.userData.noShadow = true; scene.add(ropes);
    return { sink: 0, now: 0, leaf, box, ropes };
  });
  const hang = (g: (typeof gates)[number]) => { const y = lerp(GATE.up, GATE.down, g.now); g.leaf.position.y = y; g.box.minY = y; g.box.maxY = y + GATE.h; g.ropes.scale.y = Math.max(0.1, 18.9 - y - GATE.h); }; gates.forEach(hang);
  const slats = shutter(), doors = ([['south', HALL.z1 - HALL.wall / 2], ['north', HALL.z0 + HALL.wall / 2]] as const).map(([name, z], i) => { const mesh = new THREE.Mesh(slats, mats.model); mesh.scale.set((HALL.door.w + 0.1) / (SHUTTER.w - 0.12), HALL.door.h / SHUTTER.h, 1); mesh.rotation.y = i ? Math.PI : 0; mesh.position.set(0, 0, z); mesh.userData.moves = true; scene.add(mesh); const box = world.add(0, 0, z, HALL.door.w, HALL.door.h, 0.3, { kind: 'metal' }); return { name, mesh, box, z, open: false, up: 0 }; });
  const hull = landingBoat(), lip = ramp(), hullGeo = moving(hull), lipGeo = moving(lip), wash = BOATS.map(() => lights.add({ x: 0, y: 2.4, z: 0, color: '#ff8a68', power: 0, range: 15, on: false }));
  const boats = BOATS.map((q, i) => {
    const root = new THREE.Group(), body = i ? hullGeo.clone() : hullGeo, front = i ? lipGeo.clone() : lipGeo; root.add(body, front); root.rotation.y = q.out > 0 ? Math.PI / 2 : -Math.PI / 2; root.userData.moves = true; for (const o of [body, front]) o.traverse((c) => { c.userData.moves = true; }); scene.add(root);
    const door = world.add(q.x - q.out * 0.2, 0, q.z, 0.4, 2.6, BOAT.w, { bulletproof: false }), cx = q.x + q.out * BOAT.long / 2, deck = world.add(cx, WATER, q.z, BOAT.long, -WATER, BOAT.w, { kind: 'metal' }); deck.walkable = true;
    const sides = [-1, 1].map((e) => world.add(cx + q.out * 0.4, 0, q.z + e * (BOAT.w / 2 - 0.08), BOAT.long, 0.95, 0.44, { kind: 'metal' })), hood = [world.add(q.x + q.out * 6.8, 2.2, q.z, 4.4, 0.45, BOAT.w, { kind: 'metal' }), world.add(q.x + q.out * (BOAT.long + 0.25), 0, q.z, 0.3, 2.6, BOAT.w, { kind: 'metal' }), ...[-1, 1].map((e) => world.add(q.x + q.out * 6.6, 0.95, q.z + e * (BOAT.w / 2 - 0.1), 4, 1.3, 0.2, { kind: 'metal' }))];
    for (const o of [...sides, ...hood]) o.enabled = false; return { state: 'away' as BoatState, near: 0, root, front, door, solid: [...sides, ...hood], at: q, lamp: wash[i] };
  });
  for (const q of boats) { // Rails that close the openings until a boat is there: a chain on two posts
    for (const e of [-1, 1]) { const z = q.at.z + e * (BOAT.w / 2 - 0.12); s.rod([0.64, 0.4, 0, 0.8], 0x9a7210, q.at.x - q.at.out * 0.2, 0.55, z, 0.07, 1.1, { seg: 14 }); }
  }
  const chains = BOATS.map((q) => { const c = new Sculpt(); for (const y of [0.55, 0.98]) c.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return new THREE.Vector3(q.x - q.out * 0.2, y - 0.16 * 4 * t * (1 - t), q.z + (t - 0.5) * (BOAT.w - 0.24)); })), 24, 0.024, 6), [0.38, 0.85, 0, 1.6], 0x7a6a54); const m = c.build(mats.model); scene.add(m); return m; });
  const wheel = moving(handWheel()); wheel.position.set(...WHEEL_AT); scene.add(wheel);
  const motors = new TouchPanel({ w: 0.86, h: 0.42, look: 'wave', name: '第一潮門  GATE 1', before: ['STOPPED', 'Hold to start the motors'], after: ['RUNNING', 'Gate 1 is going down'] }), dials: TouchPanel[] = [];
  { const [x, z] = HALL.desk, q = power.GLASS.desk; motors.place(x - q[0], q[1], z - q[2], 0, 0.75); panelCase(s, motors, { deep: 0.06 }); scene.add(motors.mesh);
    power.DESK.screens.forEach(({ p, rx }, i) => { const d = new TouchPanel({ w: 0.62, h: 0.4, look: i ? 'bars' : 'grid', name: i ? 'TIDE  潮位' : 'GATE 2  第二潮門', before: i ? ['+4.8 m', 'Rising'] : ['NO POWER', 'Close by hand'], after: ['', ''], plain: true }); d.held = i ? 0.8 : 0.1; d.place(x - p[0], p[1], z - p[2], 0, rx); panelCase(s, d, { deep: 0.05 }); scene.add(d.mesh); dials.push(d); }); }
  const bar = new Barrier({ collision: world }, 0, DECKS.yard.z0 + 0.18, DECKS.last.x1 * 2 - 1, 3, false, '#ff3355'); scene.add(bar.mesh);

  // ---- Pads, assemble --------------------------------------------------------------------------------------
  const pads = new PadField(s, world, lights); for (const [x, z] of [[-6.6, -52], [6, -71.5], [-16.4, -218], [16.4, -217.5], [0.2, -240], [-0.6, -276]] as const) pads.add('leap', x, z);
  s.into(b, mats.model); const glow = pads.build(), sea = new Sea(state, { level: WATER, lee: -9 }), solidAll = [...walls(), ...COVER.flatMap(coverSolids)], wet = wetMap(solidAll, [false, false]), sheet = new Wash(state, wet), spray = new Spray(state, EDGE, TIDE.speed, mats.dot);
  scene.add(b.build(34), glow, sea.mesh, sheet.mesh, spray.mesh);
  const roof = 9.8, rain = new Weather({ count: 5200, box: [44, 24, 44], velocity: [9.5, -19, 1.4], width: 0.0068, length: 0.82, color: '#b8d6da', alpha: 0.26, soft: 0, dry: [[HALL.x0, HALL.x1, roof, HALL.z0, HALL.z1], [POST.x0 - 0.2, POST.x1 + 0.7, POST.h, POST.z0 - 0.2, POST.z1 + 0.2], [TRAIN.x0, TRAIN.x1, TRAIN.h, TRAIN.front, 16]] }); scene.add(rain.mesh);
  const floats = [[46, -70], [70, -170], [40, -250]].map(([x, z]) => { const m = moving(buoy()); m.position.set(x, WATER, z); scene.add(m); return m; });
  const litter = new LooseThings(world), names: ThingName[] = ['cone', 'jerrycan', 'tin', 'bucket', 'can', 'helmet', 'ammo', 'gas'];
  for (let i = 0, n = 0; i < 900 && n < (lite ? 44 : 92); i++) { const z = 14 - r() * 316, d = Object.values(DECKS).find((q) => z >= q.z0 && z <= q.z1)!, x = lerp(d.x0 + 1.2, Math.min(d.x1, 9.4) - 1, r()); if (Math.abs(x - 7.4) < 2 && z > 5) continue; if (world.boxes.some((k) => !k.walkable && x > k.minX - 0.4 && x < k.maxX + 0.4 && z > k.minZ - 0.4 && z < k.maxZ + 0.4 && k.minY < 1) || pads.list.some((p) => Math.hypot(p.x - x, p.z - z) < 1.8)) continue; litter.put(names[n % names.length], x, z, { ry: r() * 6, lie: r() < 0.55 }); n++; }
  scene.add(litter.build(mats.model)); scene.userData.coarse = 27;

  const nav = new NavGrid(world, { minX: -32, maxX: 32, minZ: -310, maxZ: 20 }, 0.6, floorAt), places = refuges(); let surge = 1, flash = 0, until = 9, strike = 0, turned = 0, spun = 0, running = false, kept = '';
  const kindOf = () => gates.map((g) => (g.now > 0.86 ? 1 : 0)).join('');
  const map: BreakwaterMap = {
    scene, collision: world, nav, lights, mats, pads, mirror, loose: litter, unmirrored: [sea.mesh, sheet.mesh, spray.mesh, rain.mesh, sweep.group], tint: [0.95, 1.02, 1.03], footstep: 'wet', reach: 34, theirAim: 0.76, probe: { at: new THREE.Vector3(3, 3.2, -205), power: 0.7 },
    water: WATER, horns, tide, get surge() { return surge; }, set surge(v) { surge = v; }, refuges: places, gates, boats, bar, panels: { motors }, rim: new THREE.Vector3(WHEEL_AT[0] + 0.4, WHEEL_AT[1] + 0.2, WHEEL_AT[2] + 0.06), indoors, floorAt,
    wet: (x, z) => wetAt(x, z) && !(gates[0].now > 0.86 && z < DECKS.walk.z1 && z > DECKS.walk.z0) && !(gates[1].now > 0.86 && z < DECKS.last.z1),
    get turned() { return turned; }, set turned(v) { turned = v; }, get running() { return running; }, set running(v) { running = v; for (const l of strong) l.on = v; },
    door(which, open, atOnce = false) { const d = doors.find((q) => q.name === which)!; if (d.open !== open) { d.open = open; d.box.enabled = !open; nav.rebuild(); if (!atOnce) map.on?.('door', { x: 0, y: 2, z: d.z }); } if (atOnce) { d.up = open ? 1 : 0; d.mesh.position.y = d.up * (HALL.door.h - 0.12); } },
    shut(i, share) { gates[i].sink = gates[i].now = share; hang(gates[i]); },
    boat(i, to, atOnce = false) {
      const q = boats[i]; if (q.state === to || q.state === 'docked') return; q.state = to; if (to === 'comes') { if (atOnce) q.state = 'docked'; else { map.on?.('boat', { x: q.at.x + q.at.out * 20, y: 2, z: q.at.z }); return; } }
      q.near = 1; q.door.enabled = false; for (const o of q.solid) o.enabled = true; chains[i].visible = false; nav.rebuild(); if (!atOnce) map.on?.('boat', { x: q.at.x, y: 1, z: q.at.z });
    },
    aboard(i, n) { const q = BOATS[i]; return { x: q.x + q.out * (5.3 + Math.floor(n / 3) * 1.15), z: q.z + ((n % 3) - 1) * 1.15, yaw: q.out > 0 ? Math.PI / 2 : -Math.PI / 2 }; },
    update(dt, t, eye) {
      state.uTime.value = t % 3600; const soon = tide.phase === 'soon' ? TIDE.from - tide.left * TIDE.speed : null, front = tide.front ?? soon; state.uFront.value = front ?? -999; state.uHigh.value = front === null ? 0 : 8.6 * surge * smooth(-84, -44, front) * (front > 24 ? smooth(60, 24, front) : 1);
      // Lightning far out over the sea, seldom and soft
      if ((until -= dt) <= 0) { until = 11 + r() * 17; strike = 0.75; } strike = Math.max(0, strike - dt); flash = strike > 0 ? Math.max(0, Math.sin(strike * 9)) * strike * 1.1 : 0; state.uFlash.value = flash;
      const beam = sweep.update(t, eye); moon.intensity = 0.95 + beam * 1.1 + flash * 0.8; sky.position.copy(eye); far.position.z = -150 + (eye.z + 150) * 0.55;
      sea.update(eye); sheet.update(eye, state.uFront.value); spray.update(eye); rain.update(dt, eye); pads.update(dt, t); beacons.update(t); bar.update(dt, t);
      for (const g of gates) if (g.now !== g.sink) { g.now = Math.abs(g.sink - g.now) < 0.0005 ? g.sink : g.now < g.sink ? Math.min(g.sink, g.now + dt / (g === gates[0] ? 78 : 5)) : damp(g.now, g.sink, 1, dt); hang(g); if (g.now === 1) map.on?.('gate', { x: GATE.x, y: 0, z: g.leaf.position.z }); }
      const now = kindOf(); if (now !== kept) { kept = now; wetMap(solidAll, [gates[0].now > 0.86, gates[1].now > 0.86], wet); }
      for (const d of doors) { const to = d.open ? 1 : 0; if (d.up !== to) { d.up = Math.abs(to - d.up) < 0.003 ? to : damp(d.up, to, 2.2, dt); d.mesh.position.y = d.up * (HALL.door.h - 0.12); } }
      boats.forEach((q, i) => {
        if (q.state === 'comes' && (q.near = Math.min(1, q.near + dt / LAUNCH)) >= 1) map.boat(i, 'docked');
        const k = 1 - q.near, away = 74 * k * k + 6 * k; q.root.visible = q.state !== 'away'; if (!q.root.visible) return; q.root.position.set(q.at.x + q.at.out * (away + 0.04), 0.0 + Math.sin(t * 1.7 + i) * (0.02 + k * 0.5) + k * 1.2, q.at.z + k * k * 16);
        q.root.rotation.z = Math.sin(t * 1.3 + i) * 0.05 * k; const fall = q.state === 'docked' ? 1 : 0; q.front.rotation.x = damp(q.front.rotation.x, fall * -1.72, 3.2, dt); q.lamp.on = true; q.lamp.x = q.root.position.x + q.at.out * 1.5; q.lamp.z = q.root.position.z; q.lamp.power = 26;
      });
      if (turned > spun) spun = Math.min(turned, spun + dt * 1.2); wheel.rotation.z = -spun * Math.PI * 2; floats.forEach((m, i) => { m.position.y = WATER + Math.sin(t * 0.8 + i * 2) * 0.35; m.rotation.set(Math.sin(t * 0.9 + i) * 0.14, 0, Math.cos(t * 0.7 + i) * 0.14); });
      motors.update(dt, t); for (const d of dials) d.update(dt, t); lights.update(dt, eye); litter.see(eye);
    },
  };
  map.door('south', true, true); return map;
}
