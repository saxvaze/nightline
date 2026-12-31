import * as THREE from 'three';
import * as army from '../world/army';
import { Batcher } from '../world/Batcher';
import { Breakables } from '../world/breakables';
import { CollisionWorld, type Box } from '../world/Collision';
import { TRUNKS } from '../world/cedarTree';
import { DETAIL } from '../world/detail';
import { inside, spot } from '../world/forge';
import type { Land } from '../world/Land';
import { LightPool } from '../world/LightPool';
import { LooseThings, type ThingName } from '../world/looseThings';
import { makeMaterials, neonEnvironment } from '../world/materials';
import { NavGrid } from '../world/Nav';
import { carriages, engineNose } from '../world/nightline';
import { PadField } from '../world/pads';
import { clamp, seeded, smooth } from '../world/random';
import { Sculpt } from '../world/sculpt';
import { Beacons } from '../world/streetParts';
import type { GameMap } from './GameMap';
import { BOUNDS, FALL, GANTRY, GEAR, GLASSES, HUT, LANDING, MAST, PILES, PLATFORM, RELAY, TOWERS, TRAIN, heightAt, insideAt, makeLand, solids, streamAt, trailAt, trees } from './cedarShape';
import { Bolt, DEEP, HAZE, LANTERNS, SODIUM, fireflies, forest, gantry, glassMaterial, glassShape, groundMaterial, groundMeshes, halt, logs, pebbles, pile, relay, rockMesh, shrine, streamMesh, thunderSky, tower, track, undergrowth, valleyMist, type Storm } from './cedarScenery';
import { makeAir } from './mountainScenery';
import { Thunder } from './thunder';

export interface CedarMap extends GameMap {
  readonly thunder: Thunder;
  readonly land: Land;
  readonly afar: true;
  /** How many of the glasses on the cliff are gone. */
  readonly deaf: number;
  /** All of them at once, without a sound. */
  silence(): void;
  onGlass?(at: THREE.Vector3): void;
  /** How near the water is, and the engine: 0 to 1. */
  river(p: THREE.Vector3): number;
  engine(p: THREE.Vector3): number;
}

/** Where the lightning strikes: behind the hills the player looks at. */
const SHADE = 3.6, MOON = 3.1, WAYS = [0.05, -0.42, 0.5, -0.2, 0.78, 0.28];

export function buildCedar(renderer: THREE.WebGLRenderer): CedarMap {
  const lite = DETAIL.lite, r = seeded(1231), scene = new THREE.Scene(), fog = new THREE.Color(DEEP), air: Storm = { ...makeAir(), uFlash: { value: 0 }, uBolt: { value: new THREE.Vector3(0, 0.1, -1) } }; air.uFog.value.copy(fog); air.uThick.value = HAZE; air.uGust.value = 0.07;
  scene.fog = new THREE.FogExp2(DEEP, HAZE); scene.environment = neonEnvironment(renderer, 'snow'); scene.environmentIntensity = 0.42;
  const mats = makeMaterials({ wet: 0, rim: 0x33404a, frost: 0 }), land = makeLand(), world = new CollisionWorld(), lights = new LightPool(10), b = new Batcher(), s = new Sculpt(); s.bare = true; lights.wide = true;
  world.land = land; world.floorY = -40; world.fence = insideAt;
  const hemi = new THREE.HemisphereLight(0x86a6b4, 0x3a4634, SHADE), moon = new THREE.DirectionalLight(0xb9d0de, MOON), sun = air.uMoon.value; moon.position.copy(sun).multiplyScalar(90); lights.castMoon(moon, 34);
  const sky = thunderSky(air), bolt = new Bolt(air); scene.add(sky, bolt.mesh, hemi, moon, lights.group);

  // ---- Ground, water, trees ---------------------------------------------------------------------------------
  const ground = groundMaterial(air), at = land.at.bind(land), list = trees((x, z) => (x > BOUNDS.minX && x < BOUNDS.maxX && z > BOUNDS.minZ && z < BOUNDS.maxZ ? at(x, z) : heightAt(x, z))); const floor = groundMeshes(land, ground); scene.add(floor.group, rockMesh(land, ground), pebbles(land, ground), streamMesh(air, land), valleyMist(air, land), fireflies(air, land), forest(renderer, air, list), logs(land), track(land, mats));
  for (const t of list) if (t.tall && trailAt(t.x, t.z) < 8) { const w = TRUNKS[t.kind].r * 1.45 * t.scale; world.add(t.x, t.y - 0.5, t.z, w, 9, w, { kind: 'concrete' }); }
  const KINDS: Record<string, Box['kind']> = { wood: 'soft', rock: 'concrete', metal: 'metal', concrete: 'concrete' }; for (const { q, kind } of solids(at)) world.add(...q, { kind: KINDS[kind] });
  const low = world.boxes.filter((k) => k.minY < at((k.minX + k.maxX) / 2, (k.minZ + k.maxZ) / 2) + 0.7), plants = undergrowth(land, air, (x, z) => !low.some((k) => x > k.minX - 0.1 && x < k.maxX + 0.1 && z > k.minZ - 0.1 && z < k.maxZ + 0.1)); scene.add(plants.group);

  // ---- What people have built ---------------------------------------------------------------------------------
  halt(s); shrine(s, land); gantry(s); relay(s, GLASSES); TOWERS.forEach((t, i) => tower(s, t.x, t.y, t.z, t.h, `LOOKOUT ${i + 1}`)); PILES.forEach(([x, z, len, ax, wide], i) => pile(s, x, at(x, z), z, len, ax, wide, i + 1));
  for (const [name, x, z, turns] of GEAR) {
    const y = at(x, z), ry = turns * Math.PI / 2; inside(s, { y }, () => (army as unknown as Record<string, (...a: unknown[]) => void>)[name === 'truckStands' ? 'truck' : name](s, x, z, ry, name === 'truckStands' ? 'stands' : name === 'sandbags' ? 3 : undefined));
    for (const [bx, by, bz, w, h, d] of army.solidsOf(name, x, z, ry)) world.add(bx, by + y, bz, w, h, d, { kind: name === 'sandbags' ? 'soft' : 'metal' });
    for (const l of army.LAMPS[name] ?? []) { const p = spot(l.at, x, z, ry); lights.add({ x: p.x, y: p.y + y, z: p.z, color: name === 'lampMast' ? SODIUM : l.color, power: name === 'lampMast' ? 150 : l.power, range: name === 'lampMast' ? 34 : l.range }); }
  }
  const tb = new Batcher(), ts = new Sculpt(), train = new THREE.Group(); ts.bare = true; carriages(tb, ts, mats, 0, TRAIN.cars, (x, y, z) => { if (x > -16) lights.add({ x, y: PLATFORM.y + y, z: TRAIN.z + z, color: '#ffb873', power: 15, range: 9 }); }); engineNose(ts, TRAIN.nose, 1.5, 1); ts.into(tb, mats.model); train.add(tb.build()); train.position.set(0, PLATFORM.y, TRAIN.z); scene.add(train);

  // ---- Lamps ----------------------------------------------------------------------------------------------------
  const lamp = (x: number, y: number, z: number, color: string, power: number, range: number, matters = 1) => lights.add({ x, y, z, color, power, range, matters });
  lamp(8.5, PLATFORM.y + 3.2, 14.9, '#ffbe78', 26, 13); lamp(TRAIN.end + 1.2, 4.6, 20.1, '#fff0d0', 60, 26); for (const [x, z] of LANTERNS) lamp(x, at(x, z) + 1.34, z, '#ffb45e', 6, 8);
  // What the player shoots at stands in light, however far away it is
  for (const t of TOWERS) { lamp(t.x, t.y + t.h - 0.6, t.z + 1.5, SODIUM, 95, 24, 3); lamp(t.x - 0.5, t.y + t.h + 2.3, t.z + 0.4, SODIUM, 9, 7, 40); }
  lamp(HUT.x + 0.6, RELAY.y + 3.6, HUT.z + 4.6, SODIUM, 110, 26, 3); lamp(18, RELAY.y + 5, -189, '#7fbcff', 40, 16, 3); lamp(GANTRY.x - 1.6, GANTRY.y + 2.4, GANTRY.z, '#ff8f70', 16, 10, 40);
  const beacons = new Beacons([[MAST.x, RELAY.y + MAST.h + 2.5, MAST.z, 2.4], [MAST.x, RELAY.y + MAST.h * 0.55, MAST.z + 0.5, 1.3], ...TOWERS.map((t): [number, number, number, number] => [t.x, t.y + t.h + 3.1, t.z, 1.1])]); scene.add(beacons.object);

  // ---- The glasses on the cliff -----------------------------------------------------------------------------------
  const breakables = new Breakables(), shape = glassShape(), glow = glassMaterial(air), glasses = GLASSES.map(([x, y, z]) => { const m = new THREE.Mesh(shape, glow); m.position.set(x, y, z); m.updateMatrixWorld(); m.userData.noShadow = true; scene.add(m); return m; }); let deaf = 0;
  glasses.forEach((mesh, i) => { const [x, y, z] = GLASSES[i]; breakables.add({ kind: 'bottle', at: { x, y, z }, size: { x: 0.8, y: 1.3, z: 0.8 }, hits: 1, mesh, color: 0x4fa8ff, onBreak: () => { deaf++; map.onGlass?.(mesh.position); } }); });

  // ---- Small things, assemble ---------------------------------------------------------------------------------------
  const pads = new PadField(s, world, lights); s.into(b, mats.model); scene.add(b.build(34), pads.build());
  const litter = new LooseThings(world, (x: number, z: number) => at(x, z) - world.floorY), names: ThingName[] = ['jerrycan', 'tin', 'bucket', 'can', 'helmet', 'ammo'];
  const drop = (x: number, z: number) => { if (insideAt(x, z) > 0.5 && !world.boxes.some((k) => x > k.minX - 0.4 && x < k.maxX + 0.4 && z > k.minZ - 0.4 && z < k.maxZ + 0.4)) litter.put(names[Math.floor(r() * names.length)], x, z); };
  for (let i = 0; i < (lite ? 14 : 34); i++) { drop(LANDING.x + (r() - 0.5) * 22, LANDING.z + (r() - 0.5) * 22); if (i % 3 === 0) { const t = TOWERS[i % 2]; drop(t.x + (r() - 0.5) * 8, t.z + (r() - 0.5) * 8); drop(RELAY.x + (r() - 0.5) * 16, RELAY.z + (r() - 0.5) * 14); drop((r() - 0.5) * 24, 15 + r() * 2); } }
  scene.add(litter.build(mats.model)); scene.userData.coarse = 27;

  const thunder = new Thunder(), nav = new NavGrid(world, BOUNDS, 0.75, at); let phase = thunder.phase, strikes = 0;
  const map: CedarMap = {
    scene, collision: world, nav, lights, mats, pads, mirror: null, loose: litter, breakables, unmirrored: [], tint: [0.97, 1.02, 0.98], footstep: 'moss', reach: 38, theirAim: 0.62, afar: true, probe: { at: new THREE.Vector3(-46, 15.4, -56), power: 0.7 },
    thunder, land, get deaf() { return deaf; }, silence() { glasses.forEach((m) => { m.visible = false; }); for (const q of breakables.list) q.broken = true; deaf = GLASSES.length; },
    river: (p) => { const fall = Math.hypot(p.x - FALL.x, p.y - 4, p.z - FALL.z), run = Math.hypot(streamAt(p.x, p.z).d, p.y); return clamp(1 / (1 + (fall / 13) ** 2) + 0.35 / (1 + (run / 12) ** 2), 0, 1); },
    engine: (p) => smooth(46, 6, Math.hypot(Math.max(0, Math.abs(p.x) - 14), p.z - TRAIN.z)),
    update(dt, t, eye) {
      const now = t % 3600; air.uTime.value = now; const flash = thunder.flash; air.uFlash.value = flash; if (thunder.phase !== phase) { phase = thunder.phase; if (phase === 'coming') { const a = WAYS[strikes++ % WAYS.length] + (r() - 0.5) * 0.12, dir = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)); air.uBolt.value.set(dir.x, 0.12, dir.z).normalize(); bolt.strike(dir); } }
      // The whole valley goes pale for a moment
      moon.intensity = MOON + flash * 1.8; hemi.intensity = SHADE + flash * 2.4; (scene.fog as THREE.FogExp2).color.copy(fog).multiplyScalar(1 + flash * 1.4); bolt.mesh.visible = flash > 0.3; sky.position.copy(eye); bolt.mesh.position.set(eye.x, 0, eye.z);
      beacons.update(t); pads.update(dt, t); lights.update(dt, eye); litter.see(eye); plants.see(eye, eye.y - 1.6); floor.see(eye);
    },
  };
  return map;
}
