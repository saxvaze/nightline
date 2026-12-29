import * as THREE from 'three';
import * as army from '../world/army';
import { Batcher } from '../world/Batcher';
import { CollisionWorld, type Box } from '../world/Collision';
import { DETAIL } from '../world/detail';
import { lettering } from '../world/forge';
import { LightPool, type Lamp } from '../world/LightPool';
import { LooseThings, type ThingName } from '../world/looseThings';
import { hdr, makeMaterials, neonEnvironment } from '../world/materials';
import { NavGrid } from '../world/Nav';
import { PadField } from '../world/pads';
import { crate, roadBarrier } from '../world/props';
import { damp, seeded } from '../world/random';
import { SURF, Sculpt } from '../world/sculpt';
import { SignAtlas } from '../world/signs';
import { Weather } from '../world/Weather';
import type { GameMap } from './GameMap';
import { Beams, CALM, FOG, HOSTILE, MAST, cables, flood, gate, ground, lowSky, mast, platform, ringPart, shutter, spare, target, testWall, yawOf } from './rangeScenery';
import { COVER, DECK, DOOR, DOORS, type DoorSpot, WALL, coverSolids, floorAt, floors, rails, walls, within } from './rangeShape';

/** What a door is doing: shut, about to open, open, or open for the last time this round. */
export type DoorState = 'shut' | 'warns' | 'open' | 'last';
export interface RangeDoor extends DoorSpot { state: DoorState; /** 0 shut, 1 out of the way. */ up: number }
export interface RangeMap extends GameMap {
  readonly doors: readonly RangeDoor[];
  /** Number 1 to 12. Shut and open take their time, unless `atOnce`. */
  door(no: number, state: DoorState, atOnce?: boolean): void;
  /** A place in the tunnel, `i` counting from the door inwards. */
  behind(no: number, i: number): { x: number; z: number; yaw: number };
  /** How much of the file has gone out, 0 to 1. */
  sent: number;
  /** A round is running: the lines on the ground turn red. */
  hostile: boolean;
  /** Where the courier plugs in. */
  readonly plug: THREE.Vector3;
  /** Out in the bowl, not in the tunnel behind a door. */
  within(x: number, z: number): boolean;
  /** A door warns, opens or shuts. */
  onDoor?(at: { x: number; y: number; z: number }, what: DoorState): void;
}

const WARN = new THREE.Color('#ff9a1f').multiplyScalar(4), OPEN = new THREE.Color('#8fc0ff').multiplyScalar(4), LAST = new THREE.Color('#ff2f22').multiplyScalar(4), DEAD = new THREE.Color(0x11141a);

export function buildRange(renderer: THREE.WebGLRenderer): RangeMap {
  const r = seeded(707), scene = new THREE.Scene(), time = { value: 0 };
  scene.fog = new THREE.FogExp2(FOG, 0.0125); scene.environment = neonEnvironment(renderer, 'snow'); scene.environmentIntensity = 0.3;
  const mats = makeMaterials({ wet: 0, rim: 0x1b2a44 }), world = new CollisionWorld(), lights = new LightPool(10), b = new Batcher(), s = new Sculpt(), signs = new SignAtlas(1024, 512);
  const hemi = new THREE.HemisphereLight(0x647cae, 0x45434a, 0.78), moon = new THREE.DirectionalLight(0xc3d5f6, 1.05); moon.position.set(-38, 74, 30); lights.castMoon(moon, 34);
  const sky = lowSky(time), floor = ground(), lines = new THREE.Color(CALM); scene.add(sky, lights.group, hemi, moon, floor.mesh);

  // ---- Walls ---------------------------------------------------------------------------------------
  for (const [x, y, z, w, h, d] of walls()) {
    world.add(x, y, z, w, h, d); b.box(mats.concrete, x, y, z, w, h, d, { color: 0x7c828d, uvShift: [Math.round(r() * 5), 0] });
    if (y > 0 || h < WALL) continue; // A coping along the top, a band of steel at the height of a truck, a dark foot
    b.box(mats.concrete, x, h - 0.02, z, w + 0.24, 0.3, d + 0.24, { color: 0x6d727b }); b.box(mats.metal, x, 1.15, z, w + 0.07, 0.24, d + 0.07, { color: 0x3b424d }); b.box(mats.matte, x, 0, z, w + 0.05, 0.4, d + 0.05, { color: 0x3c3f45 });
  }
  for (const [w, x, z] of [[108, 0, 0]] as const) for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) world.add(x + dx * w / 2, 9, z + dz * w / 2, dz ? w : 1, 24, dx ? w : 1, { bulletproof: false }); // Nothing flies away
  for (const [x, z, ry] of [[0, -43.96, 0], [43.96, 0, -Math.PI / 2], [0, 43.96, Math.PI], [-43.96, 0, Math.PI / 2]] as const) { // What the place is called, where a door does not say its number
    lettering(s, 'ORISON', 1.5, 0x2d5fbe, { x, y: 6.9, z, ry }); lettering(s, '試験場', 1.1, 0x59616d, { x, y: 5.1, z, ry }, { jp: true });
    for (const e of [-3.4, 3.4]) { const px = x + Math.cos(ry) * e, pz = z - Math.sin(ry) * e; s.box(SURF.wreck, 0x59616d, px, 4.6, pz, 0.24, 7.6, 0.24, { r: 0.03, ry }); for (let i = 0; i < 6; i++) s.box(SURF.steel, 0x3d444e, px, 1.4 + i * 1.25, pz, 0.36, 0.14, 0.32, { r: 0.02, ry }); }
  }

  // ---- Doors ---------------------------------------------------------------------------------------
  const doors: RangeDoor[] = DOORS.map((d) => ({ ...d, state: 'shut', up: 0 })), boxes: Box[] = [], warnings: Lamp[] = [], insides: Lamp[] = [], spills: Lamp[] = [];
  const slats = new THREE.InstancedMesh(shutter(), mats.model, 12), heads = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.15, 0.24, 14), new THREE.MeshBasicMaterial(), 24), m4 = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  slats.frustumCulled = heads.frustumCulled = false; heads.userData.noShadow = true;
  doors.forEach((d, i) => {
    gate(s, d); boxes.push(world.add(d.x + d.dx * 0.15, 0, d.z + d.dz * 0.15, d.dx ? 0.3 : DOOR.w, DOOR.h, d.dx ? DOOR.w : 0.3, { kind: 'metal' }));
    const out = (n: number, y: number, side = 0): Pick<Lamp, 'x' | 'y' | 'z'> => ({ x: d.x - d.dx * n - d.dz * side, y, z: d.z - d.dz * n + d.dx * side });
    warnings.push(lights.add({ ...out(1.3, DOOR.h + 0.9), color: '#ff9a1f', power: 34, range: 15, on: false })); insides.push(lights.add({ ...out(-3.4, 3.3), color: '#cfe2ff', power: 46, range: 13, on: false })); spills.push(lights.add({ ...out(1.6, 2.7), color: '#bcd6ff', power: 40, range: 17, on: false }));
    const n = signs.add(String(d.no).padStart(2, '0'), '#e8f1ff', { size: 74, frame: false, plate: '#12335f' }); signs.place(b, mats.metal, n, d.x - d.dx * 0.42, DOOR.h + 0.36, d.z - d.dz * 0.42, 0.72, yawOf(d), 0.1, 0.8);
    for (const e of [-1, 1]) { const p = out(-0.14 + 0.28, DOOR.h + 1.24, e * (DOOR.w / 2 + 0.12)); heads.setMatrixAt(i * 2 + (e > 0 ? 1 : 0), new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)); heads.setColorAt(i * 2 + (e > 0 ? 1 : 0), DEAD); }
  });
  const slide = (i: number) => { const d = doors[i]; slats.setMatrixAt(i, m4.compose(v.set(d.x + d.dx * 0.14, d.up * (DOOR.h - 0.1), d.z + d.dz * 0.14), turn.setFromAxisAngle(up, yawOf(d)), one)); slats.instanceMatrix.needsUpdate = true; }; doors.forEach((_, i) => slide(i));

  // ---- Platform ------------------------------------------------------------------------------------
  for (const q of floors()) { world.add(...q).walkable = true; b.box(mats.concrete, q[0], q[1], q[2], q[3], q[4] - 0.04, q[5], { color: 0x8b8f96 }); }
  for (const q of rails()) world.add(...q, { kind: 'metal' });
  platform(s); mast(s); world.add(0, DECK.y, 0, 0.98, 12, 0.98, { kind: 'metal' }); army.ammoBox(s, { x: 1.3, y: DECK.y + 0.02, z: -0.7, ry: 0.3 } as never, 0.8, 0.34, 0.4, { open: true, seed: 3 }); army.ammoBox(s, { x: -1.35, y: DECK.y + 0.02, z: 0.75, ry: -0.5 } as never, 0.8, 0.34, 0.4, { seed: 5 });
  cables(s);
  const deckLamps = ([[-4.6, -4.6], [4.6, 4.6]] as const).map(([x, z]) => { s.rod(SURF.steel, 0x555d68, x, DECK.y + 1.1, z, 0.03, 2.2, { seg: 8 }); s.box(SURF.satin, 0x2b3038, x, DECK.y + 2.2, z, 0.3, 0.14, 0.3, { r: 0.03 }); s.box(SURF.glow, hdr('#ffe0b0', 3.4), x, DECK.y + 2.12, z, 0.2, 0.03, 0.2); return lights.add({ x, y: DECK.y + 1.95, z, color: '#ffc27a', power: 30, range: 13 }); });
  const ring = new THREE.InstancedMesh(ringPart(), new THREE.MeshBasicMaterial(), 10); for (let i = 0; i < 10; i++) { ring.setMatrixAt(i, new THREE.Matrix4().makeRotationY((-i / 10) * Math.PI * 2 + Math.PI / 2).setPosition(0, MAST.ring, 0)); ring.setColorAt(i, DEAD); } ring.frustumCulled = false; ring.userData.noShadow = true;
  const halo = lights.add({ x: 0, y: MAST.ring, z: 0, color: CALM, power: 0, range: 24 });

  // ---- The field -----------------------------------------------------------------------------------
  for (const c of COVER) {
    const [kind, x, z, t] = c, ry = t * Math.PI / 2, seed = Math.abs(Math.round(x * 13 + z * 7)); for (const q of coverSolids(c)) world.add(...q, { kind: kind === 'wall' || kind === 'barrier' ? 'concrete' : kind === 'sandbags' ? 'soft' : 'metal' });
    if (kind === 'wall') testWall(s, x, z, t % 2 === 1, seed); else if (kind === 'barrier') roadBarrier(s, x, z, t % 2 === 1, seed); else if (kind === 'container') crate(s, 'container', x, 0, z, t % 2 ? 2.44 : 6.1, 2.6, t % 2 ? 6.1 : 2.44, [[0.16, 0.3, 0.56], [0.5, 0.5, 0.5], [0.42, 0.2, 0.14]][seed % 3] as never, seed);
    else if (kind === 'truck') army.truck(s, x, z, ry, 'stands'); else if (kind === 'sandbags') army.sandbags(s, x, z, ry); else (army as unknown as Record<string, (s: Sculpt, x: number, z: number, ry: number) => void>)[kind](s, x, z, ry);
  }
  for (const [x, z, ry] of [[-5, -23, 0], [6.5, -30, 0.2], [-24, -11, 1.4], [25, -9, -1.6], [32, 11, -1.4], [8, 24, 3], [-6, 32.5, 3.2], [-32, 7, 1.5], [17, 27, 2.6], [-18, 24, 2.7], [-12, -26, 0.4], [29, -21, -1]] as const) { target(s, x, z, ry, Math.round(x * 3 + z * 5 + 200)); world.add(x, 0, z, 0.7, 1.7, 0.5, { bulletproof: false }); }
  for (const [x, z] of [[-26, -27], [26.8, 27], [-37, -14.5], [37, 15]] as const) { for (const [a, c] of [[0, 0], [0.66, 0.1], [0.3, 0.64]]) army.drum(s, { x: x + a, y: 0, z: z + c } as never, r() < 0.5 ? 0x54603f : 0x6b3f2e, 0.4 + r() * 0.4); world.add(x + 0.32, 0, z + 0.28, 1.25, 0.9, 1.25, { kind: 'metal' }); }
  for (const [x, z] of [[-22, -41.5], [22, -41.5], [41.5, -22], [41.5, 22], [22, 41.5], [-22, 41.5], [-41.5, 22], [-41.5, -22]] as const) { const [lx, ly, lz] = flood(s, x * 1.035, WALL + 0.2, z * 1.035); lights.add({ x: lx, y: ly, z: lz, color: '#e6eeff', power: 760, range: 52 }); }
  const pads = new PadField(s, world, lights); for (const [x, z] of [[-9, 22.5], [9.5, -24], [-25, -2], [25, 0.5]] as const) pads.add('leap', x, z);

  // ---- Assemble ------------------------------------------------------------------------------------
  s.into(b, mats.model); const padGlow = pads.build(), beams = new Beams([[-47, 9, -40], [48, 9, -36], [44, 9, 46]]), dust = new Weather({ count: DETAIL.lite ? 500 : 1300, box: [46, 9, 46], velocity: [0.9, -0.12, 0.35], width: 0.012, length: 0.02, color: '#c9d4e6', alpha: 0.32, soft: 1 });
  scene.add(b.build(34), slats, heads, ring, padGlow, beams.group, dust.mesh);
  const litter = new LooseThings(world), names: ThingName[] = ['cone', 'cone', 'jerrycan', 'tin', 'helmet', 'ammo', 'bucket', 'mess', 'can', 'gas'];
  for (let i = 0, n = 0; i < 400 && n < (DETAIL.lite ? 34 : 64); i++) { const a = r() * Math.PI * 2, q = 9 + r() * 32, x = Math.sin(a) * q, z = Math.cos(a) * q; if (!spare(x, z) || world.boxes.some((k) => x > k.minX - 0.35 && x < k.maxX + 0.35 && z > k.minZ - 0.35 && z < k.maxZ + 0.35 && k.minY < 1)) continue; litter.put(names[n % names.length], x, z, { ry: r() * 6, lie: r() < 0.4 }); n++; }
  scene.add(litter.build(mats.model)); scene.userData.coarse = 27;

  const nav = new NavGrid(world, { minX: -54, maxX: 54, minZ: -54, maxZ: 54 }, 0.6, floorAt), tint = new THREE.Color();
  let sent = 0, hostile = false, shown = -1;
  const map: RangeMap = {
    scene, collision: world, nav, lights, mats, pads, mirror: null, loose: litter, unmirrored: [], tint: [0.98, 1, 1.05], footstep: 'metal', reach: 30, theirAim: 0.59, probe: { at: new THREE.Vector3(0, 4.4, 3), power: 0.8 },
    within: (x, z) => within(x, z), doors, plug: new THREE.Vector3(0, DECK.y + 1, 0),
    get sent() { return sent; }, set sent(q) { sent = q; }, get hostile() { return hostile; }, set hostile(q) { hostile = q; },
    door(no, state, atOnce = false) {
      const i = no - 1, d = doors[i], open = state === 'open' || state === 'last', was = d.state; d.state = state; if (!atOnce && was !== state && state !== 'last') map.onDoor?.({ x: d.x, y: DOOR.h * 0.6, z: d.z }, state); if (atOnce) { d.up = open ? 1 : 0; slide(i); }
      if (boxes[i].enabled === open) { boxes[i].enabled = !open; nav.rebuild(); }
      warnings[i].on = state === 'warns' || state === 'last'; warnings[i].color = state === 'last' ? '#ff2f22' : '#ff9a1f'; insides[i].on = spills[i].on = open;
    },
    behind(no, i) { const d = doors[no - 1], n = 1.6 + Math.floor(i / 3) * 1.5, e = ((i % 3) - 1) * 1.35; return { x: d.x + d.dx * n - d.dz * e, z: d.z + d.dz * n + d.dx * e, yaw: yawOf(d) + Math.PI }; },
    update(dt, t, eye) {
      time.value = t; sky.position.set(eye.x, 0, eye.z); beams.update(t); dust.update(dt, eye); pads.update(dt, t); lines.set(hostile ? HOSTILE : CALM); floor.lines.lerp(lines, Math.min(1, dt * 3));
      doors.forEach((d, i) => {
        const to = d.state === 'open' || d.state === 'last' ? 1 : 0, was = d.up; d.up = Math.abs(to - d.up) < 0.004 ? to : damp(d.up, to, 2.6, dt); if (was !== d.up) slide(i);
        const beat = 0.35 + 0.65 * Math.max(0, Math.sin(t * 7 + i)) ** 2; warnings[i].power = 34 * beat; for (const e of [0, 1]) heads.setColorAt(i * 2 + e, d.state === 'shut' ? DEAD : tint.copy(d.state === 'warns' ? WARN : d.state === 'last' ? LAST : OPEN).multiplyScalar(d.state === 'open' ? 1 : beat));
      });
      heads.instanceColor!.needsUpdate = true;
      if (Math.abs(sent - shown) > 0.002) { shown = sent; for (let i = 0; i < 10; i++) { const k = Math.min(1, Math.max(0, sent * 10 - i)); ring.setColorAt(i, tint.set(CALM).multiplyScalar(4 * k).add(DEAD)); } ring.instanceColor!.needsUpdate = true; halo.power = 60 * sent; }
      for (const l of deckLamps) l.on = true; lights.update(dt, eye); litter.see(eye);
    },
  };
  return map;
}
