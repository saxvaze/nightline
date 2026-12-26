import * as THREE from 'three';
import { Effects } from '../entities/Effects';
import { Gunship } from '../entities/gunship';
import { Enemy, type Arena, type EnemyKind } from '../entities/Enemy';
import type { Act } from '../entities/acting';
import { helpAim } from '../entities/aimHelp';
import { Mako } from '../entities/mako';
import { Player, STILL } from '../entities/Player';
import { WEAPONS, weaponModel, type WeaponSpec } from '../entities/weapons';
import { RIDE_SECS, TURNS, turnSoon } from '../maps/bargeRide';
import { buildCity, type CityMap } from '../maps/city';
import { disposeMap, free, type GameMap } from '../maps/GameMap';
import { buildSkyline, type SkylineMap } from '../maps/skyline';
import { buildMountain, type MountainMap } from '../maps/mountain';
import { STORM, StormShake, guardView } from '../maps/storm';
import { TrainShake } from '../maps/TrainShake';
import { buildTrain, type TrainMap } from '../maps/train';
import { TRAIN_SPEED } from '../maps/trainRoute';
import { padUnder, type Pad } from '../world/boost';
import type { Box, P3 } from '../world/Collision';
import { Damage } from '../world/damage';
import { surroundings } from '../world/materials';
import { lerp } from '../world/random';
import { shadowed } from '../world/LightPool';
import { FALL_DEPTH, SafeSpot, afterFall } from '../world/falling';
import { flyerModel } from '../world/flyers';
import { PAD_COLOR } from '../world/pads';
import { MissionRunner, type MissionDef } from '../missions/MissionRunner';
import { Hud } from '../ui/Hud';
import type { Sound } from './Audio';
import type { Input } from './Input';
import type { Kit, Progress, SaveStore, Settings, WeaponId } from './Save';
import type { View } from './View';

/** `act` is what the speaker does with their hands, when the player can see them. */
export interface Line { who: string; text: string; secs?: number; act?: Act }
const secsOf = (l: Line) => l.secs ?? 1.4 + l.text.length * 0.052;
export interface Interaction { at: THREE.Vector3; radius: number; text: string; hold: number; done: () => void }
interface Pickup { kind: 'ammo' | 'stim' | WeaponId; object: THREE.Object3D; pos: THREE.Vector3; age: number }

/** Damage is counted in pistol shots when it hits a thing and not a person. */
const PISTOL = WEAPONS.pistol.damage;
const STEAM = new THREE.Color('#ffd9b0').multiplyScalar(0.07);
const MAPS = { city: buildCity, skyline: buildSkyline, train: buildTrain, mountain: buildMountain };
/** A fall: black after a moment, back on the roof, then the picture returns. */
const DARK_BY = 0.22, BACK_AT = 0.5, LIGHT_BY = 0.95;
const FRESH: Kit = { health: 100, stims: 1, weapon: 'pistol', ammo: { pistol: { mag: 12, reserve: 0 } } };

/** One mission being played. Missions talk to the world only through this class. */
export class Game {
  readonly map: GameMap;
  readonly player: Player;
  readonly fx: Effects;
  /** What shots do to the place itself. */
  readonly damage: Damage;
  readonly enemies: Enemy[] = [];
  /** The contact standing in the world, if this mission has one. */
  mako: Mako | null = null;
  /** The machine over the helipad, once it has come. */
  ship: Gunship | null = null;
  readonly runner: MissionRunner<Game>;
  /** Shown after the objective text, for example a percentage. */
  detail = '';
  over: 'dead' | 'complete' | null = null;
  time = 0;
  stats = { kills: 0, shots: 0, hits: 0 };
  falls = 0;
  private pickups: Pickup[] = [];
  private lines: Line[] = [];
  private lineLeft = 0;
  private use: Interaction | null = null;
  private held = 0;
  private spawned = new Set<string>();
  private shake = new TrainShake();
  private wind = new StormShake();
  private frame = STILL;
  private jolt = 0;
  private hurtGlow = 0;
  private warned = '';
  private endIn = 0;
  private padRest = 0;
  private padHint = new Set<string>();
  private steam = 0;
  private makoBox: Box | null = null;
  private safe = new SafeSpot();
  private falling = -1;
  private carrier: { mesh: THREE.Mesh; t: number } | null = null;
  private turned = 0;

  constructor(private view: View, private input: Input, private sound: Sound, private save: SaveStore, readonly hud: Hud, def: MissionDef<Game>, start: Progress | null) {
    this.map = MAPS[def.map](view.renderer);
    this.player = new Player(this.map.mats, {
      fire: (spec, spread, muzzle) => this.fire(spec, spread, muzzle),
      step: (run) => sound.step(this.map.footstep, run),
      sound: (n) => { if (n === 'empty') sound.empty(); else if (n === 'stim') sound.stim(); else if (n === 'land') { if (this.player.boost && this.player.boost !== 'dash') sound.land(this.map.footstep); else sound.step(this.map.footstep, true); } else sound.reload(Number(n.at(-1)) as 0); },
    });
    this.fx = new Effects(this.map.mats.dot);
    this.damage = new Damage(this.map, this.fx, sound); // Before anybody walks in: it only knows what belongs to the map
    const { scene } = this.map;
    scene.add(this.fx.group, view.camera);
    shadowed(this.player.rig, false); // The gun takes shadows but casts none: there is no body to go with it
    view.camera.add(this.player.rig);
    view.setScene(scene, this.map.mirror, [...this.map.unmirrored, this.player.rig, ...this.fx.unmirrored]);
    view.grade.uniforms.uTint.value.set(...this.map.tint);

    this.player.load(start ?? { ...FRESH, ...def.kit });
    // A checkpoint should never be a trap: come back with enough to fight.
    this.player.health = Math.max(this.player.health, 85);
    this.player.stims = Math.max(this.player.stims, 1);
    if (this.isTrain()) { this.map.distance = 240; this.map.onDoor = () => sound.door(); }

    this.runner = new MissionRunner<Game>(def, this, {
      onCheckpoint: (i) => save.saveProgress({ missionId: def.id, checkpoint: i, ...this.player.save() }),
      onObjective: (text) => { this.detail = ''; hud.objective(text); sound.objective(); },
      onComplete: () => { this.endIn = 2.4; },
    });
    this.runner.start(start?.checkpoint ?? 0);
    const at = this.runner.current!.spawn;
    this.player.pos.set(at.x, at.y, at.z); this.player.yaw = at.yaw;
    this.frameCamera(0);
    const { probe } = this.map;
    if (probe) {
      for (let i = 0; i < 12; i++) this.map.lights.update(0.1, probe.at); // Lamps on first, or the picture is black
      const old = scene.environment; view.renderer.shadowMap.needsUpdate = true;
      scene.environment = surroundings(view.renderer, scene, probe.at, [...this.map.unmirrored, this.fx.group]); scene.environmentIntensity = probe.power; old?.dispose();
    }
  }

  isTrain(): this is { map: TrainMap } { return 'doors' in this.map; }
  isMountain(): this is { map: MountainMap } { return 'storm' in this.map; }
  get mountain() { return this.map as MountainMap; }
  get city() { return this.map as CityMap; }
  get train() { return this.map as TrainMap; }
  isSky(): this is { map: SkylineMap } { return 'ride' in this.map; }
  get sky() { return this.map as SkylineMap; }

  // ---- For missions --------------------------------------------------------
  spawn(kind: EnemyKind, x: number, z: number, o: { yaw?: number; alert?: boolean; group?: string } = {}): Enemy {
    const e = new Enemy(kind, this.map.mats, x, kind === 'drone' ? 3.2 : 0, z, o.yaw ?? 0);
    e.alert = o.alert ?? false; e.group = o.group ?? '';
    this.enemies.push(e); shadowed(e.object); this.map.scene.add(e.object);
    return e;
  }
  /** Runs a spawner once per mission run, however many objectives ask for it. */
  once(name: string, f: () => void) { if (!this.spawned.has(name)) { this.spawned.add(name); f(); } }
  alive(group: string) { return this.enemies.filter((e) => !e.dead && e.group === group).length; }
  /** Takes a group out of the world, for people left behind for good. */
  clear(group: string) { for (const e of this.enemies) if (e.group === group) e.gone = true; }
  /** Brings the gunship to circle a point. */
  summon(x: number, z: number) {
    this.ship = new Gunship(this.map.mats, new THREE.Vector3(x, 0, z));
    shadowed(this.ship.root); this.map.scene.add(this.ship.root, this.ship.lights); this.view.unmirrored.push(this.ship.lights);
  }
  say(...lines: Line[]) { this.lines.push(...lines); }
  get talking() { return this.lines.length > 0; }
  near(x: number, z: number, r: number) { return Math.hypot(this.player.pos.x - x, this.player.pos.z - z) < r; }
  interact(i: Interaction | null) { this.use = i; this.held = 0; }
  /** Puts Mako in the world, looking towards `yaw`. */
  meet(x: number, z: number, yaw: number) { this.mako = new Mako(this.map.mats, x, z, yaw); shadowed(this.mako.root); this.map.scene.add(this.mako.root); }
  drop(kind: Pickup['kind'], x: number, z: number, y = 0) {
    const g = new THREE.Group(), glow = new THREE.Color(kind === 'stim' ? '#4dffa0' : kind === 'ammo' ? '#ffd23f' : '#35e0ff');
    if (kind === 'ammo' || kind === 'stim') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.2), new THREE.MeshStandardMaterial({ color: kind === 'ammo' ? 0x4a4632 : 0xe6ecf2, roughness: 0.5 }));
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.05, 0.21), new THREE.MeshBasicMaterial({ color: glow.clone().multiplyScalar(2.4) }));
      g.add(box, band);
    } else { const m = weaponModel(kind, this.map.mats, false); m.root.scale.setScalar(1.25); m.root.rotation.z = Math.PI / 2; g.add(m.root); }
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: this.map.mats.dot, color: glow.clone().multiplyScalar(0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = -0.24; g.add(ring);
    g.position.set(x, y + 0.28, z);
    shadowed(g); this.map.scene.add(g); this.pickups.push({ kind, object: g, pos: g.position.clone(), age: 0 });
  }
  toast(text: string) { this.hud.toast(text); }
  play(name: 'horn' | 'ui' | 'engine') { if (name === 'horn') this.sound.horn(); else if (name === 'engine') this.sound.engine(this.mountain.generator); else this.sound.ui(); }

  // ---- Shooting ------------------------------------------------------------
  private fire(spec: WeaponSpec, spread: number, muzzle: THREE.Vector3) {
    const cam = this.view.camera, o = this.player.eye(), base = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    o.copy(cam.position);
    this.sound.shot(spec.id); 
    // Smaller when aiming, so the flash never hides what you are shooting at.
    this.fx.muzzle(muzzle, base, spec.tracer, (spec.id === 'shotgun' ? 0.8 : spec.id === 'pistol' ? 0.6 : 0.5) * (1 - this.player.aim * 0.65), spec.id === 'shotgun' ? 34 : spec.id === 'pistol' ? 22 : 13);
    this.stats.shots++;
    const dealt = new Map<Enemy, { amount: number; head: boolean }>();
    for (let i = 0; i < spec.pellets; i++) {
      const a = Math.random() * 6.283, k = Math.sqrt(Math.random()) * spread;
      const d = base.clone().addScaledVector(right, Math.cos(a) * k).addScaledVector(up, Math.sin(a) * k).normalize();
      const wall = this.map.collision.raycast(o, d, 160);
      let dist = wall?.dist ?? 160, target: Enemy | null = null, head = false;
      for (const e of this.enemies) { const h = e.hitTest(o, d, dist); if (h) { dist = h.dist; target = e; head = h.head; } }
      const hull = this.ship?.hitTest(o, d, dist); if (hull) { dist = hull.dist; target = null; }
      const end = hull ? o.clone().addScaledVector(d, dist) : this.damage.shot(o, d, dist, target ? null : wall, { tint: spec.tracer, power: spec.damage / PISTOL, mine: true, quiet: i > 0 });
      if (spec.pellets === 1 || i % 3 === 0) this.fx.tracer(muzzle, end, spec.tracer);
      if (hull) this.hitShip(hull.part, spec, end, d);
      else if (target) {
        const fall = spec.id === 'shotgun' ? Math.max(0.25, 1 - Math.max(0, dist - 6) / 16) : Math.max(0.6, 1 - Math.max(0, dist - 30) / 60);
        const was = dealt.get(target) ?? { amount: 0, head: false };
        dealt.set(target, { amount: was.amount + spec.damage * fall * (head ? spec.head : 1), head: was.head || head });
        this.fx.bodyHit(end, d.clone().negate(), this.middle(target), spec.tracer, head, spec.pellets === 1 || i % 3 === 0);
      }
    }
    let killed = false, head = false;
    for (const [e, h] of dealt) { head ||= h.head; if (e.damage(h.amount, this.player.pos)) { killed = true; this.onKill(e, spec.tracer); } }
    if (dealt.size) { this.stats.hits++; this.hud.hit(head, killed); this.sound.hit(head); if (killed) this.sound.kill(); }
    for (const e of this.enemies) if (!e.alert && e.pos.distanceTo(this.player.pos) < 26 && Math.abs(e.pos.z - this.player.pos.z) < (this.isTrain() ? 14 : 26)) e.alert = true;
    if (this.isMountain() && this.map.storm.blind) for (const e of this.enemies) if (e.alert && e.pos.distanceTo(this.player.pos) < 34) e.hear(this.player.pos);
  }

  private hitShip(part: 'hull' | 0 | 1, spec: WeaponSpec, end: THREE.Vector3, d: THREE.Vector3) {
    const s = this.ship!, open = s.mind.open, r = s.mind.hit(part, spec.damage), back = d.clone().negate();
    this.fx.sparks(end, back, 'metal', open && r !== 'none' ? 8 : 4, spec.tracer);
    if (r === 'none') { this.sound.impact('metal', end); return; }
    if (open) { this.fx.bodyHit(end, back, s.engineAt(part as 0 | 1), '#ffb02e', false); this.stats.hits++; }
    this.hud.hit(open, r !== 'hurt'); this.sound.hit(open);
    if (r === 'hurt') return;
    const at = s.engineAt(part as 0 | 1); for (let i = 0; i < 3; i++) this.fx.burst(at); this.damage.blast(at, 11); this.sound.explode(at); this.sound.kill();
    this.toast(r === 'down' ? 'Gunship down' : 'Engine out'); if (r === 'down') this.stats.kills++;
  }

  private shipFire(from: THREE.Vector3, end: THREE.Vector3, hit: boolean) {
    const p = this.player, d = end.clone().sub(from).normalize();
    this.sound.shot('heavy', from); this.fx.muzzle(from, d, '#ff5a2a', 1.5, 30); this.fx.tracer(from, hit ? p.eye().addScaledVector(d, -0.4) : end, '#ff5a2a', 0.15);
    if (!hit) { const wall = this.map.collision.raycast(from, d, from.distanceTo(end) + 1); if (wall) this.damage.shot(from, d, wall.dist, wall, { tint: '#ff5a2a', power: 0.7, mine: false }); if (end.distanceTo(p.pos) < 5) this.sound.whiz(end); return; }
    if (!p.alive || this.over || this.falling >= 0) return;
    this.wound(4.5, from);
  }

  private wound(damage: number, from: P3) {
    this.player.hurt(damage * (this.save.data.settings.easy ? 0.6 : 1)); this.sound.hurt();
    this.hurtGlow = Math.min(1, this.hurtGlow + 0.4);
    this.hud.hurtFrom(Math.atan2(-(from.x - this.player.pos.x), -(from.z - this.player.pos.z)) - this.player.yaw);
    if (!this.player.alive) { this.over = 'dead'; this.sound.jolt(0.6); }
  }

  private middle(e: Enemy) { return new THREE.Vector3(e.pos.x, e.pos.y + (e.kind === 'drone' ? 0 : 1.05 * e.spec.scale), e.pos.z); }

  private onKill(e: Enemy, tint: string) {
    this.stats.kills++;
    if (e.kind === 'drone') { this.fx.burst(e.pos); this.damage.blast(e.pos, 6); this.sound.explode(e.pos); } else this.fx.shutdown(this.middle(e), tint);
    // Loot must land where the player can walk, not beside the train or inside a wall.
    const p = e.pos.clone(), me = this.player.pos;
    for (let i = 0; i < 20 && !this.map.nav.isFree(p.x, p.z); i++) { p.x += (me.x - p.x) * 0.15; p.z += (me.z - p.z) * 0.15; }
    const roll = Math.random(), low = this.player.health < 45 || this.player.stims === 0;
    if (e.kind === 'heavy') { this.drop('stim', p.x, p.z); this.drop('ammo', p.x + 0.5, p.z + 0.4); }
    else if (roll < (low ? 0.34 : 0.14)) this.drop('stim', p.x, p.z);
    else if (roll < 0.8) this.drop('ammo', p.x, p.z);
  }

  private enemyFire(e: Enemy, from: THREE.Vector3, hit: boolean) {
    const aim = this.player.eye().add(new THREE.Vector3(0, -0.22, 0));
    if (!hit) { const a = Math.random() * 6.283, r = 0.55 + Math.random() * 0.9; aim.add(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.7, Math.sin(a * 1.7) * r)); }
    const d = aim.clone().sub(from), len = d.length(); d.divideScalar(len);
    const wall = this.map.collision.raycast(from, d, hit ? len : 60);
    const end = this.damage.shot(from, d, wall ? wall.dist : hit ? len - 0.3 : 60, wall, { tint: e.spec.tracer, power: 0.5, mine: false });
    this.mako?.flinch();
    this.sound.shot(e.kind, e.pos); const tip = e.barrel(); this.fx.muzzle(tip, d, e.spec.tracer, e.kind === 'heavy' ? 1.1 : 0.85, 26); this.fx.tracer(tip, end, e.spec.tracer, 0.11);
    if (wall) return;
    if (!hit) { this.sound.whiz(aim); return; }
    if (!this.player.alive || this.over || this.runner.finished || this.falling >= 0) return;
    this.wound(e.spec.damage, e.pos);
  }

  // ---- Frame ---------------------------------------------------------------
  update(dt: number) {
    this.time += dt;
    const { player, map, input, sound } = this, set = this.save.data.settings;
    if (this.isTrain()) {
      this.frame = this.shake.update(dt, this.train.distance - player.pos.z, player.crouch, set.shake);
      if (this.frame.jolt) { sound.jolt(this.frame.jolt); this.jolt = this.frame.jolt * set.shake; for (const e of this.enemies) e.shove(this.frame.jolt); }
    }
    if (this.isSky()) {
      const t = this.sky.flight, flying = t > 0 && t < RIDE_SECS, turns = TURNS.filter((q) => t >= q.at).length;
      this.frame = flying ? this.sky.sway.update(dt, t, player.crouch, set.shake) : STILL;
      if (flying && turns > this.turned) for (const e of this.enemies) e.shove(1);
      this.turned = turns;
    }
    if (this.isMountain()) {
      const { storm } = this.map;
      if (storm.update(dt) === 'soon') sound.gale(STORM.warn);
      this.frame = this.wind.update(dt, { strength: this.map.indoors(player.pos.x, player.pos.z) ? 0 : storm.strength, moving: Math.min(1, player.speed / 4), brace: player.crouch, sheltered: this.map.sheltered(player.pos), exposure: this.map.exposure(player.pos.x, player.pos.z), amount: set.shake });
    }
    this.jolt = Math.max(0, this.jolt - dt * 3);
    if (player.alive && input.touch) this.thumb(dt, set);
    if (player.alive) { player.update(dt, input, map.collision, set, this.frame); this.boosts(dt); this.fallen(dt); }
    else player.crouch = Math.min(1.3, player.crouch + dt * 2);

    const eye = player.eye(), fighting = this.enemies.filter((e) => e.alert && !e.dead).length;
    const limit = set.easy ? 1 : 2 + Number(fighting > 5);
    const arena: Arena = {
      map, enemies: this.enemies, easy: set.easy, sight: this.isTrain() ? 1 - this.train.dark * 0.7 : 0.92,
      view: this.isMountain() ? guardView(this.map.storm.strength, player.crouch) : STORM.view, blind: this.isMountain() && this.map.storm.blind,
      target: { eye, pos: player.pos, speed: player.speed, boosted: !!player.boost, alive: player.alive && !this.runner.finished },
      mayFire: () => this.enemies.filter((e) => !e.dead && e.busy).length < limit,
      shoot: (e, from, hit) => this.enemyFire(e, from, hit),
    };
    for (const e of this.enemies) e.update(dt, arena);
    this.ship?.update(dt, { eye, pos: player.pos, alive: player.alive && this.falling < 0, easy: set.easy, world: map.collision, fx: this.fx, shoot: (from, end, hit) => this.shipFire(from, end, hit), sound: (n, at) => { if (n === 'charge') sound.charge(at); else { sound.explode(at); this.damage.blast(at, 9); } } });
    for (let i = this.enemies.length - 1; i >= 0; i--) if (this.enemies[i].gone) { map.scene.remove(this.enemies[i].object); this.enemies.splice(i, 1); }
    if (this.isMountain()) this.map.watchers(this.enemies.filter((e) => !e.dead));
    if (this.isTrain()) this.train.people = this.enemies.filter((e) => !e.dead).map((e) => e.pos);

    this.collect(dt); this.interactions(dt); this.talk(dt); this.people(dt);
    if (player.alive) this.runner.update(dt);
    if (this.endIn > 0 && (this.endIn -= dt) <= 0) this.over = 'complete';
    map.update(dt, this.time, eye);
    this.damage.update(dt, eye); this.fx.update(dt);
    this.frameCamera(dt);
    this.ambience(fighting);
    this.drawHud(dt);
    sound.update(dt);
  }

  private aimed = 0;
  /** Touch screens only: makes up for what a thumb cannot do, and fires by itself if that is what the player chose. */
  private thumb(dt: number, set: Settings) {
    const p = this.player, { input } = this, world = this.map.collision, eye = p.eye(), dir = new THREE.Vector3(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch));
    const range = this.isMountain() ? lerp(46, 11, this.map.storm.strength) : 46, foes = this.enemies.filter((e) => !e.dead); // Nobody is found in a gust who cannot be seen
    this.aimed = input.is('aim') ? this.aimed + dt : 0;
    input.auto = set.autoFire && !input.is('sprint') && foes.some((e) => { const h = e.hitTest(eye, dir, range); return !!h && world.clear(eye, eye.clone().addScaledVector(dir, h.dist * 0.98)); });
    if (set.autoFire && !input.auto && this.ship && !this.ship.gone) { const h = this.ship.hitTest(eye, dir, 90); input.auto = !!h && world.clear(eye, eye.clone().addScaledVector(dir, h.dist * 0.98)); }
    if (!set.aimHelp) return;
    const help = helpAim({ eye, yaw: p.yaw, pitch: p.pitch, aim: p.aim, firing: input.is('fire') || input.auto, sinceAim: this.aimed || 9, lookX: input.lookX, lookY: input.lookY * (set.invertY ? -1 : 1), range, clear: (a, b) => world.clear(a, b),
      targets: foes.map((e) => (e.kind === 'drone' ? { x: e.pos.x, y: e.pos.y, z: e.pos.z, low: -0.12, high: 0.12, wide: 0.3 } : { x: e.pos.x, y: e.pos.y, z: e.pos.z, low: 0.95 * e.tall, high: 1.68 * e.tall, wide: 0.26 })) }, dt);
    input.lookX *= help.slow; input.lookY *= help.slow; p.yaw += help.yaw; p.pitch += help.pitch;
  }

  /** Roof edges: remember where the player last stood safely, and bring them back there after a fall. */
  private fallen(dt: number) {
    const p = this.player, w = this.map.collision, u = this.view.grade.uniforms;
    if (!w.ground) return;
    if (this.carrier) {
      const c = this.carrier; c.t += dt; c.mesh.position.y += dt * (0.4 + c.t * 3.2); c.mesh.position.x += dt * c.t * 1.6; c.mesh.rotation.z = -c.t * 0.12;
      if (c.t > 3) { this.map.scene.remove(c.mesh); c.mesh.geometry.dispose(); this.carrier = null; }
    }
    if (this.falling < 0) {
      this.safe.note(p.pos, p.grounded, w);
      if (p.pos.y > w.level - FALL_DEPTH || this.runner.finished) return;
      this.falling = 0; this.falls++;
    }
    const was = this.falling; this.falling += dt;
    if (was < BACK_AT && this.falling >= BACK_AT) {
      const s = this.safe.at, home = this.runner.current!.spawn, at = s && w.onGround(s.x, s.z) && this.map.nav.isFree(s.x, s.z) ? s : home;
      p.place(at); p.health = afterFall(p.health); this.sound.step(this.map.footstep, true); this.hurtGlow = 0.5;
      this.once('firstFall', () => this.say({ who: 'PARACETAMOL', text: 'Caught you. That drone was on its break.' }));
      if (this.carrier) this.map.scene.remove(this.carrier.mesh);
      const mesh = new THREE.Mesh(flyerModel('courier').clone(), this.map.mats.model); mesh.scale.setScalar(1.3); mesh.position.set(at.x - Math.sin(p.yaw) * 1.6, at.y + 2.1, at.z - Math.cos(p.yaw) * 1.6); this.map.scene.add(mesh); this.carrier = { mesh, t: 0 };
    }
    u.uFade.value = this.falling < DARK_BY ? this.falling / DARK_BY : this.falling < BACK_AT + 0.05 ? 1 : Math.max(0, 1 - (this.falling - BACK_AT) / (LIGHT_BY - BACK_AT));
    if (this.falling >= LIGHT_BY) { this.falling = -1; u.uFade.value = 0; }
  }

  private boosts(dt: number) {
    const p = this.player, { pads } = this.map;
    this.padRest -= dt;
    if (p.boost && !p.grounded) this.fx.trail(p.pos, PAD_COLOR);
    const sort = (q: Pad) => (q.to ? 'big' : 'small'), seen = this.padHint.size > 1 ? undefined : pads.list.find((q) => !this.padHint.has(sort(q)) && Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < 7);
    if (seen) { this.padHint.add(sort(seen)); this.toast(seen.to ? 'Big pad: run at the ring to cross the gap' : `Boost pad: run over it to ${seen.kind === 'leap' ? 'jump' : 'dash'} clear`); }
    const pad = this.padRest <= 0 && p.crouch < 0.5 ? padUnder(pads.list, p.pos, p.speed, p.vel) : null;
    if (!pad) return;
    this.padRest = 0.45;
    p.launch(pad); pads.fire(pad); this.fx.launch(pad, PAD_COLOR); this.sound.boost(pad.kind !== 'dash');
  }

  private frameCamera(dt: number) {
    const cam = this.view.camera, u = this.view.grade.uniforms;
    this.player.pose(dt, cam, this.save.data.settings, this.frame);
    if (!this.player.alive) cam.rotation.z += Math.min(0.5, (this.player.crouch - 1) * 1.6);
    cam.updateMatrixWorld(true);
    this.hurtGlow = Math.max(0, this.hurtGlow - dt * 1.3);
    const low = this.player.health < 35 ? 1 - this.player.health / 35 : 0;
    u.uHurt.value = Math.max(this.hurtGlow, low * (0.35 + 0.12 * Math.sin(this.time * 6))); u.uLow.value = low * 0.8; u.uJolt.value = this.jolt;
    this.sound.ear = { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw };
  }

  private ambience(fighting: number) {
    const s = this.sound; s.playing = true; s.tension = fighting ? Math.min(1, 0.65 + fighting * 0.1) : 0;
    if (this.isTrain()) {
      const m = this.train, inside = m.indoors(this.player.pos.z), sec = m.section.surface;
      s.bed('rail', (sec === 'tunnel' ? 0.95 : sec === 'bridge' ? 0.7 : 0.48) * (inside ? 0.85 : 1.15), sec === 'tunnel' ? 420 : inside ? 150 : 260);
      s.bed('wind', inside ? 0.015 + this.damage.draught * 0.17 : sec === 'tunnel' ? 0.2 : 0.16, sec === 'bridge' ? 750 : 480);
    } else if (this.isSky()) {
      const flying = this.sky.flight > 0 && this.sky.flight < RIDE_SECS, climbing = this.sky.climbed > 0 && this.sky.climbed < 48, ship = this.ship && !this.ship.gone ? 1 / (1 + this.ship.pos.distanceTo(this.player.pos) * 0.03) : 0;
      s.bed('rain', 0.045); s.bed('wind', flying ? 0.2 : climbing ? 0.15 : 0.1, flying ? 720 : 460); s.bed('hum', Math.max(0.2, flying ? 0.6 : 0, ship)); s.bed('rail', climbing ? 0.4 : flying ? 0.25 : ship * 0.7, climbing ? 190 : ship ? 340 : 130);
    } else if (this.isMountain()) {
      const k = this.map.storm.strength, inside = this.map.indoors(this.player.pos.x, this.player.pos.z);
      s.bed('wind', (0.1 + k * 0.62) * (inside ? 0.4 : 1), (380 + k * 520) * (inside ? 0.6 : 1)); s.bed('hum', this.map.engine(this.player.pos) * 0.9); s.bed('rail', this.map.engine(this.player.pos) * 0.4, 110);
    } else { s.bed('rain', 0.07); s.bed('hum', 0.35); }
  }

  private collect(dt: number) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i], pl = this.player;
      p.age += dt; p.object.rotation.y += dt * 1.4; p.object.position.y = p.pos.y + Math.sin(p.age * 2.4) * 0.04;
      if (Math.hypot(p.pos.x - pl.pos.x, p.pos.z - pl.pos.z) > 1.35 || !pl.alive) continue;
      let text = '';
      if (p.kind === 'stim') { if (pl.giveStim()) text = this.input.touch ? 'Med stim' : 'Med stim  [Q]'; }
      else if (p.kind === 'ammo') {
        const id = (['smg', 'shotgun'] as const).filter((w) => pl.ammo[w] && pl.ammo[w]!.reserve < WEAPONS[w].maxReserve).sort((a, b) => pl.ammo[a]!.reserve / WEAPONS[a].maxReserve - pl.ammo[b]!.reserve / WEAPONS[b].maxReserve)[0];
        if (id && pl.give(id, id === 'smg' ? 34 : 7)) text = `${WEAPONS[id].name} ammo`;
        else if (!pl.ammo.smg && !pl.ammo.shotgun) text = '';
      } else { const isNew = !pl.ammo[p.kind]; if (pl.give(p.kind, p.kind === 'smg' ? 96 : 18)) text = isNew ? `New weapon: ${WEAPONS[p.kind].name}` : `${WEAPONS[p.kind].name} ammo`; }
      if (!text) continue;
      this.toast(text); this.sound.pickup(); this.map.scene.remove(p.object); this.pickups.splice(i, 1);
    }
  }

  private interactions(dt: number) {
    const u = this.use;
    if (!u || Math.hypot(u.at.x - this.player.pos.x, u.at.z - this.player.pos.z) > u.radius || !this.player.alive) { this.held = 0; this.hud.prompt('', 0); return; }
    this.held = this.input.is('use') ? this.held + dt : Math.max(0, this.held - dt * 3);
    this.hud.prompt(u.text, u.hold ? Math.min(1, this.held / u.hold) : 0, u.hold > 0.3);
    if (this.held >= u.hold && this.input.is('use')) { this.use = null; this.held = 0; this.sound.ui(); this.hud.prompt('', 0); u.done(); }
  }

  private talk(dt: number) {
    if (this.lineLeft > 0) { this.lineLeft -= dt; if (this.lineLeft <= 0) { this.lines.shift(); this.hud.subtitle(null); } return; }
    const l = this.lines[0];
    if (l) { this.lineLeft = secsOf(l); this.hud.subtitle(l); }
  }

  private people(dt: number) {
    const m = this.mako, l = this.lines[0], eye = this.player.eye();
    if (!m) return;
    // Solid while standing still, but never closed around the player.
    const b = (this.makoBox ??= Object.assign(this.map.collision.add(0, 0, 0, 0.5, 1.8, 0.5, { bulletproof: false, kind: 'soft' }), { enabled: false }));
    if (b.enabled === m.moving && (m.moving || Math.hypot(this.player.pos.x - m.pos.x, this.player.pos.z - m.pos.z) > 0.95)) {
      b.enabled = !m.moving; Object.assign(b, { minX: m.pos.x - 0.25, maxX: m.pos.x + 0.25, minZ: m.pos.z - 0.25, maxZ: m.pos.z + 0.25 }); this.map.nav.rebuild();
    }
    const foes = this.enemies.filter((e) => !e.dead).sort((a, b) => a.pos.distanceToSquared(m.pos) - b.pos.distanceToSquared(m.pos));
    m.update(dt, { eye, line: l?.who === 'PARACETAMOL' && this.lineLeft > 0 ? { text: l.text, act: l.act, t: secsOf(l) - this.lineLeft, secs: secsOf(l) } : null, threat: foes[0]?.eye() ?? null });
    if ((this.steam -= dt) <= 0 && m.pos.distanceTo(eye) < 14) { this.steam = 0.16; this.fx.particle(m.cup(new THREE.Vector3()), (Math.random() - 0.3) * 0.05, 0.16, (Math.random() - 0.5) * 0.05, STEAM, 0.045, 1.1, -0.05); }
  }

  private drawHud(dt: number) {
    const p = this.player, o = this.runner.current, m = !this.runner.finished && o?.marker?.(this);
    let mark: { x: number; y: number; dist: number; behind: boolean } | null = null;
    if (m) {
      const v = new THREE.Vector3(m.x, m.y, m.z), dist = v.distanceTo(p.pos), c = v.applyMatrix4(this.view.camera.matrixWorldInverse), behind = c.z > 0;
      c.applyMatrix4(this.view.camera.projectionMatrix);
      mark = { x: behind ? -c.x : c.x, y: behind ? -1 : c.y, dist, behind };
    }
    if (this.isTrain()) {
      const s = this.train.section, secs = s.remaining / TRAIN_SPEED, key = `${s.next}`;
      const soon = secs < 4 && s.next !== 'snow';
      if (soon && this.warned !== key) { this.warned = key; this.sound.horn(); }
      if (!soon) this.warned = '';
      this.hud.line(s.surface, soon ? { next: s.next, secs } : null);
    }
    if (this.isSky()) {
      const t = this.sky.flight, turn = t > 0 ? turnSoon(t) : null, key = turn ? `turn${Math.round(t + turn.secs)}` : '';
      if (turn && this.warned !== key) this.sound.horn();
      this.warned = key;
      if (turn) this.hud.notice(turn.dir > 0 ? '左旋回' : '右旋回', `Turning ${turn.dir > 0 ? 'left' : 'right'}`, turn.secs);
      else if (t > 0 && t < RIDE_SECS) this.hud.notice('飛行中', 'In flight', null);
      else this.hud.quietLine();
    }
    if (this.isMountain()) this.hud.storm(this.map.storm.phase, this.map.storm.left);
    const a = p.ammo[p.weapon]!;
    this.hud.update(dt, {
      health: p.health, stims: p.stims, mag: a.mag, magSize: p.spec.mag, reserve: p.spec.endless ? null : a.reserve, weapon: p.spec.name, owned: (['pistol', 'smg', 'shotgun'] as WeaponId[]).map((w) => ({ on: !!p.ammo[w], now: w === p.weapon, name: WEAPONS[w].name, mag: p.ammo[w]?.mag ?? 0, reserve: WEAPONS[w].endless ? null : p.ammo[w]?.reserve ?? 0 })),
      spread: p.spread, aim: p.aim, fov: this.view.camera.fov, reloading: p.reloadLeft > 0, detail: this.detail, mark, braced: p.crouch > 0.6,
    });
  }

  dispose() {
    this.view.grade.uniforms.uFade.value = 0;
    free(this.player.rig, this.view.renderer); // It hangs on the camera, not in the map
    this.view.camera.clear();
    this.sound.quiet();
    this.hud.clear();
    disposeMap(this.map, this.view.renderer);
  }
}
