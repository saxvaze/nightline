import * as THREE from 'three';
import type { TouchPanel } from '../world/touchPanel';
import { Effects } from '../entities/Effects';
import { Gunship } from '../entities/gunship';
import { Enemy, type Arena, type EnemyKind } from '../entities/Enemy';
import type { Matter } from '../entities/wounds';
import type { Act } from '../entities/acting';
import { helpAim } from '../entities/aimHelp';
import { NOISE, carries, footNoise } from '../entities/hearing';
import { torchBeam } from '../entities/torch';
import { GreatShot, LAND, ShotProps, dimAt, worthy, type Shot } from '../entities/greatShot';
import { BEATS, LastLook, MENU_AT, SKIP_FROM, darkAt, howItEnded, pace, type Killer } from '../entities/lastLook';
import { HIT, Plunge, SKIP_AFTER, Wake, type OwnEyes } from '../entities/plunge';
import { Mako } from '../entities/mako';
import { Player, STILL } from '../entities/Player';
import { readyOf } from '../sounds/ready';
import { clipsOf, isClip } from '../sounds/reload';
import { SCENE_IDS } from '../sounds/scenes';
import { takesFor } from '../sounds/shots';
import { worldFor } from '../sounds/world';
import { CLEAN_FROM, HEAVY_ORDER, SEA_ORDER, WEAPONS, WEAPON_ORDER, WOOD_ORDER, met, weaponModel, type WeaponSpec } from '../entities/weapons';
import { Flight, ROCKET, harmAt, rocketModel } from '../entities/rocket';
import { RIDE_SECS, TURNS, turnSoon } from '../maps/bargeRide';
import { buildCity, type CityMap } from '../maps/city';
import { disposeMap, free, type GameMap } from '../maps/GameMap';
import { PLACE, buildSkyline, type SkylineMap } from '../maps/skyline';
import { buildMountain, type MountainMap } from '../maps/mountain';
import { buildBreakwater, type BreakwaterMap } from '../maps/breakwater';
import { buildCedar, type CedarMap } from '../maps/cedar';
import { MARKSMAN } from '../entities/marksman';
import { CROSSES, HEARD, ROAR, TIDE, dry, type TidePhase } from '../maps/tide';
import { buildRange, type RangeMap } from '../maps/range';
import { buildValley, type ValleyMap } from '../maps/valley';
import { streamZ } from '../maps/valleyShape';
import { STORM, StormShake, guardView } from '../maps/storm';
import { TrainShake, type ShakeFrame } from '../maps/TrainShake';
import { buildTrain, type TrainMap } from '../maps/train';
import { TRAIN_SPEED } from '../maps/trainRoute';
import { padUnder, type Pad } from '../world/boost';
import type { Box, P3 } from '../world/Collision';
import { DETAIL } from '../world/detail';
import { Damage } from '../world/damage';
import { surroundings } from '../world/materials';
import { lerp, smooth } from '../world/random';
import { shadowed } from '../world/LightPool';
import type { Walker } from '../world/loose';
import { FALL_DEPTH, SafeSpot, afterFall } from '../world/falling';
import { flyerModel } from '../world/flyers';
import { PAD_COLOR } from '../world/pads';
import { MissionRunner, mapOf, type MissionDef } from '../missions/MissionRunner';
import { Hud } from '../ui/Hud';
import { runningOut, type Sound } from './Audio';
import { SPACES_OF, spaceAt, wallBetween } from './Space';
import type { Input } from './Input';
import type { Kit, Progress, SaveStore, Settings, WeaponId } from './Save';
import type { View } from './View';
import { BREATH, voiceOf, voicesOf, type Voice } from '../voice/lines';

/** `act` is what the speaker does with their hands, when the player can see them. */
export interface Line { who: string; text: string; secs?: number; act?: Act }
const secsOf = (l: Line) => { const v = voiceOf(l.text); return v ? v.secs + BREATH : l.secs ?? 1.4 + l.text.length * 0.052; };
/** Up to here the voice comes from the mouth, further away from the radio. */
const EARSHOT = 14;
export interface Interaction { at: THREE.Vector3; radius: number; text: string; hold: number; done: () => void; /** The glass to press, if it has one: it shows how far along it is. */ panel?: TouchPanel; /** What the hand goes to, where that is not `at`. */ spot?: THREE.Vector3 }
interface Pickup { kind: 'ammo' | 'stim' | WeaponId; object: THREE.Object3D; pos: THREE.Vector3; age: number; /** Whoever dropped it: it jumps from there to its place. */ from?: THREE.Vector3 }

/** Damage is counted in pistol shots when it hits a thing and not a person. */
const PISTOL = WEAPONS.pistol.damage;
const STEAM = new THREE.Color('#ffd9b0').multiplyScalar(0.07);
const MAPS = { city: buildCity, skyline: buildSkyline, train: buildTrain, mountain: buildMountain, valley: buildValley, range: buildRange, breakwater: buildBreakwater, cedar: buildCedar };
/** The guns that belong to a map. */
const GUNS = { city: WEAPON_ORDER, skyline: WEAPON_ORDER, train: WEAPON_ORDER, mountain: WEAPON_ORDER, valley: WEAPON_ORDER, range: HEAVY_ORDER, breakwater: SEA_ORDER, cedar: WOOD_ORDER };
/** What one box of ammunition holds. */
const BOX = { smg: 34, shotgun: 7, rifle: 24, undertow: 8, monsoon: 60, raijin: 5 } as const, FIRST = { smg: 96, shotgun: 18, rifle: 72, undertow: 32, monsoon: 300, raijin: 25 } as const;
const BOXED = Object.keys(BOX) as (keyof typeof BOX)[];
/** A fall: black after a moment, back on the roof, then the picture returns. */
const DARK_BY = 0.22, BACK_AT = 0.5, LIGHT_BY = 0.95;
/** Seconds in which what somebody drops jumps to its place. */
const HOP = 0.42;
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
  over: 'dead' | 'complete' | 'away' | null = null;
  /** The player is dying: the scene that ends with the menu, and goes on behind it. */
  last: LastLook | null = null;
  /** A great shot is being shown from outside. The player and the mission wait for it. */
  feat: GreatShot | null = null;
  /** The fall, or coming round after it. The player and the mission wait for it. */
  scene: OwnEyes | null = null;
  /** The fall is over. It stays black until the next place is there. */
  landed = false;
  /** Seconds played on the maps before this one. */
  before = 0;
  /** One line on how it happened. */
  ending = '';
  time = 0;
  stats = { kills: 0, shots: 0, hits: 0 };
  falls = 0;
  private pickups: Pickup[] = [];
  private spoken: readonly Voice[];
  private lines: Line[] = [];
  private lineLeft = 0;
  /** Whether the line being said was begun within earshot. */
  private inPerson = false;
  private use: Interaction | null = null;
  private held = 0;
  private ticks = 0;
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
  private shotProps: ShotProps;
  /** What enemies drop and the glow of a hot barrel, drawn far below while the mission loads. Otherwise the first one would hold up the picture for a quarter of a second. */
  private ready = new THREE.Group();
  /** One of everybody, from `cast`. Only the loading screen draws them, but their shapes stay on the graphics card until the mission is over. */
  private extras: THREE.Object3D | null = null;
  private gone = false;
  /** When the last great shot was shown, and the longest so far. */
  private featAt = -Infinity;
  private featBest = 0;
  /** Seconds since the view came back, while the world picks up speed again. */
  private back = 9;
  private lastEye = new THREE.Vector3();
  /** The last loud thing the player did, for the moment it rings. */
  private loud = { metres: 0, left: 0 };
  /** Where the tip of each moving blade was a frame ago. */
  private tips = new WeakMap<Enemy, THREE.Vector3>();

  constructor(private view: View, private input: Input, private sound: Sound, private save: SaveStore, readonly hud: Hud, def: MissionDef<Game>, start: Progress | null) {
    this.map = MAPS[mapOf(def, start?.checkpoint ?? 0)](view.renderer);
    this.player = new Player(this.map.mats, {
      fire: (spec, spread, muzzle) => this.fire(spec, spread, muzzle),
      step: (run) => sound.step(this.map.footstep, run),
      sound: (n) => { if (n === 'land') this.loudly(NOISE.land); if (n === 'empty') sound.empty(); else if (n === 'stim') sound.stim(); else if (n === 'pocket') sound.pocket(); else if (n === 'dial') sound.dial(); else if (n === 'ready') sound.ready(this.player.weapon); else if (n === 'land') { if (this.player.boost && this.player.boost !== 'dash') sound.land(this.map.footstep); else sound.step(this.map.footstep, true); } else if (isClip(n)) sound.hands(n, this.player.weapon === 'rifle' || this.player.weapon === 'undertow' || this.player.weapon === 'monsoon', WEAPONS[this.player.weapon].slow); else if (this.player.weapon === 'launcher') sound.loadShell(Number(n.at(-1)) as 0); else sound.reload(Number(n.at(-1)) as 0, this.player.weapon === 'rifle' || this.player.weapon === 'undertow' || this.player.weapon === 'monsoon'); },
    }, GUNS[mapOf(def, start?.checkpoint ?? 0)]);
    this.fx = new Effects(this.map.mats.dot); this.fx.beforeSmoke = view.depth.take;
    this.spoken = voicesOf(def.id); sound.prepare(SPACES_OF[mapOf(def, start?.checkpoint ?? 0)]); sound.blocked = (at) => this.wallTo(at);
    this.damage = new Damage(this.map, this.fx, sound); // Before anybody walks in: it only knows what belongs to the map
    const { scene } = this.map;
    this.shotProps = new ShotProps(this.map.mats); shadowed(this.shotProps.root); scene.add(this.shotProps.root);
    scene.add(this.fx.group, view.camera); for (const o of [this.shotProps.root, this.fx.group, view.camera]) o.userData.moves = true;
    shadowed(this.player.rig, false); // The gun takes shadows but casts none: there is no body to go with it
    view.camera.add(this.player.rig);
    view.setScene(scene, this.map.mirror, [...this.map.unmirrored, this.player.rig, ...this.fx.unmirrored]);
    view.grade.uniforms.uTint.value.set(...this.map.tint);

    const kit = start ?? { ...FRESH, ...def.kit }, { guns } = this.player;
    // Whoever comes here with other guns leaves them at the gate
    this.player.load(guns.some((w) => kit.ammo[w]) && guns.includes(kit.weapon) ? kit : { ...kit, weapon: def.kit!.weapon!, ammo: def.kit!.ammo! });
    // A checkpoint should never be a trap: come back with enough to fight.
    this.player.health = Math.max(this.player.health, 85);
    this.player.stims = Math.max(this.player.stims, 1);
    if (this.map.loose) this.map.loose.onKnock = (kind, at, k) => sound.impact(kind, at, k);
    if (this.isRange()) this.map.onDoor = (at, what) => { if (what === 'warns') sound.siren(at); else sound.slam(at, what === 'open'); };
    if (this.isSea()) this.map.on = (what, at) => { if (what === 'door') sound.slam(at, true); else if (what === 'gate') { sound.slam(at, false); this.jolt = 0.6 * save.data.settings.shake; } else sound.siren(at); };
    if (this.isTrain()) { this.map.distance = 240; this.map.onDoor = () => sound.door(); }
    if (this.isCedar()) this.map.onGlass = (at) => { sound.burst(at); this.hud.called('Glass', at.distanceTo(this.player.pos)); };
    if (this.isValley()) this.map.onBurst = (at) => { this.explode(at, 7.5, 46); sound.strike(); };

    this.runner = new MissionRunner<Game>(def, this, {
      onCheckpoint: (i) => save.saveProgress({ missionId: def.id, checkpoint: i, ...this.player.save() }),
      onObjective: (text) => { this.detail = ''; this.title = text; hud.objective(text); sound.objective(); },
      onTravel: () => { this.over = 'away'; },
      onComplete: () => { this.endIn = 2.4; },
    });
    if (this.map.muffle) this.ready.add(torchBeam());
    this.ready.add(this.pickup('ammo'), this.pickup('stim'), new THREE.Mesh(this.player.glow.geometry, this.player.glow.material), ...this.player.reticles.map((r) => new THREE.Mesh(r.geometry, r.material))); this.ready.position.set(0, -60, 0); this.ready.traverse((o) => { o.frustumCulled = false; }); scene.add(this.ready);
    this.runner.start(start?.checkpoint ?? 0);
    const at = this.runner.current!.spawn;
    this.player.pos.set(at.x, at.y, at.z); this.player.yaw = at.yaw;
    this.frameCamera(0);
    this.map.lights.update(0.001, this.player.eye()); // Says which lights cast shadows, or the first picture prepares the wrong shaders
  }

  /**
   * Everything the graphics card has to get ready, while the loading screen is up. Nobody and nothing may ask it for a new
   * shader in play: that holds up the picture for a second and more. So one of everybody stands far below while it is done.
   */
  async prepare(tell: (share: number) => void = () => {}) {
    const words = Promise.all([this.sound.learn(this.spoken), this.sound.handle([...SCENE_IDS, ...worldFor(mapOf(this.runner.def, this.runner.index)), ...takesFor(this.player.guns), ...this.player.guns.flatMap(clipsOf), ...this.player.guns.map(readyOf)])]); // At the same time as everything else, and it never holds the mission up for long
    const { map, view } = this, { scene, probe } = map, cast = (this.extras = this.cast()); this.ready.add(cast);
    await map.lights.fill(map.collision, async () => { await new Promise((next) => setTimeout(next, 0)); return this.gone; }); if (this.gone) return;
    map.lights.jump(this.player.eye()); tell(0.1); await view.prepare(); if (this.gone) return; tell(0.2);
    await view.warm((k) => tell(0.2 + k * 0.8), () => this.gone); if (this.gone) return;
    if (probe) {
      for (let i = 0; i < 12; i++) map.lights.update(0.1, probe.at); // Lamps on first, or the picture is black
      const old = scene.environment; view.renderer.shadowMap.needsUpdate = true;
      scene.environment = surroundings(view.renderer, scene, probe.at, [...map.unmirrored, this.fx.group, this.ready]); scene.environmentIntensity = probe.power; old?.dispose();
      map.lights.jump(this.player.eye()); // The lamps went to where the picture was taken: back at once, or the mission starts in the dark
    }
    this.ready.remove(cast); await Promise.race([words, new Promise((next) => setTimeout(next, 3000))]);
  }
  /** One of everybody and everything that may turn up later. Their shapes are kept and used again, so this also saves making them in a fight. */
  private cast() {
    const g = new THREE.Group(), { mats } = this.map;
    for (const kind of this.isCedar() ? ['guard', 'heavy', 'marksman'] as const : ['guard', 'heavy', 'drone', 'runner'] as const) g.add(new Enemy(kind, mats, 0, 0, 0, 0).object);
    if (this.isRange()) g.add(rocketModel(mats.model).root); else if (this.isSea()) g.add(this.pickup('undertow'), this.pickup('monsoon')); else if (!this.isCedar()) { g.add(new Mako(mats, 0, 0, 0).root); for (const id of ['smg', 'shotgun', 'rifle'] as const) g.add(this.pickup(id)); }
    if (this.isSky()) { const ship = new Gunship(mats, new THREE.Vector3()); g.add(ship.root, ship.lights); }
    shadowed(g); g.traverse((o) => { o.frustumCulled = false; }); return g;
  }

  isTrain(): this is { map: TrainMap } { return 'section' in this.map; }
  isMountain(): this is { map: MountainMap } { return 'storm' in this.map; }
  get mountain() { return this.map as MountainMap; }
  isRange(): this is { map: RangeMap } { return 'sent' in this.map; }
  isSea(): this is { map: BreakwaterMap } { return 'tide' in this.map; }
  get sea() { return this.map as BreakwaterMap; }
  isCedar(): this is { map: CedarMap } { return 'thunder' in this.map; }
  get cedar() { return this.map as CedarMap; }
  isValley(): this is { map: ValleyMap } { return 'muffle' in this.map; }
  get valley() { return this.map as ValleyMap; }
  get city() { return this.map as CityMap; }
  get train() { return this.map as TrainMap; }
  isSky(): this is { map: SkylineMap } { return 'ride' in this.map; }
  get sky() { return this.map as SkylineMap; }

  // ---- For missions --------------------------------------------------------
  spawn(kind: EnemyKind, x: number, z: number, o: { yaw?: number; alert?: boolean; group?: string; /** Up on something. Left out, they stand on the ground. */ y?: number } = {}): Enemy {
    const e = new Enemy(kind, this.map.mats, x, kind === 'drone' ? 3.2 : o.y ?? this.ground(x, z), z, o.yaw ?? 0);
    e.alert = o.alert ?? false; e.group = o.group ?? '';
    this.enemies.push(e); shadowed(e.object); e.object.userData.moves = true; this.map.scene.add(e.object);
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
  /** Something just happened: what is being said is finished, but lines still waiting are out of date. */
  news(...lines: Line[]) { this.lines.length = this.lineLeft > 0 ? 1 : 0; this.lines.push(...lines); }
  get talking() { return this.lines.length > 0; }
  near(x: number, z: number, r: number) { return Math.hypot(this.player.pos.x - x, this.player.pos.z - z) < r; }
  interact(i: Interaction | null) { if (this.use?.panel) { this.use.panel.wanted = false; this.use.panel.held = 0; } this.use = i; this.held = this.ticks = 0; this.player.touching.at = null; if (i?.panel) i.panel.wanted = true; }
  /** Puts Mako in the world, looking towards `yaw`. */
  meet(x: number, z: number, yaw: number) { this.mako = new Mako(this.map.mats, x, z, yaw); shadowed(this.mako.root); this.mako.root.userData.moves = true; this.map.scene.add(this.mako.root); }
  /** How high the bare ground is, on maps with hills. */
  private ground(x: number, z: number) { return this.map.collision.land?.at(x, z) ?? 0; }
  drop(kind: Pickup['kind'], x: number, z: number, y = this.ground(x, z), from?: THREE.Vector3) {
    const g = this.pickup(kind); g.position.set(x, y + 0.28, z);
    g.userData.moves = true; this.map.scene.add(g); this.pickups.push({ kind, object: g, pos: g.position.clone(), age: 0, from }); if (from) g.position.copy(from);
  }
  private pickup(kind: Pickup['kind']) {
    const g = new THREE.Group(), glow = new THREE.Color(kind === 'stim' ? '#4dffa0' : kind === 'ammo' ? '#ffd23f' : '#35e0ff');
    if (kind === 'ammo' || kind === 'stim') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.2), new THREE.MeshStandardMaterial({ color: kind === 'ammo' ? 0x4a4632 : 0xe6ecf2, roughness: 0.5 }));
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.05, 0.21), new THREE.MeshBasicMaterial({ color: glow.clone().multiplyScalar(2.4) }));
      g.add(box, band);
    } else { const m = weaponModel(kind, this.map.mats, false); m.root.scale.setScalar(1.25); m.root.rotation.z = Math.PI / 2; g.add(m.root); }
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: this.map.mats.dot, color: glow.clone().multiplyScalar(0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = -0.24; g.add(ring);
    shadowed(g); return g;
  }
  /** Metres the player is heard over right now, for the board and for the enemies' ears. */
  get noise() { const p = this.player, steps = p.grounded ? footNoise(p.speed, p.crouch) : 0; return carries(Math.max(steps, this.loud.left > 0 ? this.loud.metres : 0), this.map.muffle?.(p.pos.x, p.pos.z) ?? 0); }
  /** The most suspicious of all who have not found the player yet, 0 to 1. */
  get suspected() { return this.enemies.reduce((a, e) => (e.dead || e.alert ? a : Math.max(a, e.suspicion)), 0); }
  private loudly(metres: number) { if (this.loud.left <= 0 || metres >= this.loud.metres) this.loud = { metres, left: 0.15 }; }
  toast(text: string) { this.hud.toast(text); }
  play(name: 'horn' | 'ui' | 'engine' | 'breaker' | 'fuse' | 'begin' | 'won') { if (name === 'begin' || name === 'won') this.sound.gong(name === 'begin' ? 'start' : 'end'); else if (name === 'horn') this.sound.horn(); else if (name === 'engine') this.sound.engine(this.mountain.generator); else if (name === 'breaker') this.sound.breaker(this.player.pos); else if (name === 'fuse') this.sound.chirp(this.valley.gateAt); else this.sound.ui(); }
  /** Puts a gun in the player's hands if they have none of its kind, and sees that it has at least so many rounds. */
  arm(id: WeaponId, rounds: number) {
    const p = this.player, had = p.ammo[id]; if (!had) { p.give(id, rounds); p.select(id); this.toast(`New weapon: ${WEAPONS[id].name}`); this.sound.pickup(); } else if (had.reserve < rounds) had.reserve = rounds;
  }
  /** A step that needs this gun can never be stuck without rounds: with next to none left, a box lies here. */
  spare(id: WeaponId, x: number, z: number) { const a = this.player.ammo[id]; if (a && a.mag + a.reserve < 4 && !this.pickups.some((p) => p.kind === 'ammo' && Math.hypot(p.pos.x - x, p.pos.z - z) < 6)) this.drop('ammo', x, z); }
  /** A light under the gun of somebody on patrol. */
  torch(e: Enemy) { const lamp = e.carryTorch(); if (lamp) this.map.lights.add(lamp); }

  private shells: { at: THREE.Vector3; left: number }[] = [];
  /** A mortar shell: a whistle first, so there is time to run. */
  shell(x: number, z: number, y = 0) { const at = new THREE.Vector3(x, y + 0.3, z); this.shells.push({ at, left: 0.95 }); this.sound.shell(at); }
  private shelling(dt: number) {
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const q = this.shells[i]; if ((q.left -= dt) > 0) continue;
      this.shells.splice(i, 1); this.explode(q.at, 5.5, 34);
    }
  }
  /** Fire, noise, broken glass, and harm to everybody near it who is not behind something. */
  explode(at: THREE.Vector3, r: number, harm: number, mine = false) {
    this.fx.burst(at, this.map.collision.under(at.x, at.z)); this.fx.burst(at.clone().add(new THREE.Vector3(0.5, 0.5, -0.3)), this.map.collision.under(at.x, at.z)); this.damage.blast(at, r * 1.6); this.sound.explode(at);
    const p = this.player, d = p.eye().distanceTo(at), free = (to: THREE.Vector3) => this.map.collision.clear({ x: at.x, y: at.y + 0.5, z: at.z }, to);
    this.jolt = Math.max(this.jolt, Math.min(0.9, 9 / (d + 4)) * this.save.data.settings.shake);
    if (d < r && this.exposed && free(p.eye())) this.wound(harm * (1 - (d / r) * 0.75) * (mine ? 0.6 : 1), at, 'guard');
    for (const e of this.enemies) { const q = this.middle(e), k = q.distanceTo(at); if (e.dead || k > r || !free(q)) continue; if (e.damage(140 * (1 - k / r) + 30, at)) { if (e.kind !== 'drone') e.fling(q.clone().sub(at)); this.onKill(e, '#ffb45a', true); this.loot(e); } }
  }
  /** Whether anything can hurt the player right now. */
  private get exposed() { return this.player.alive && !this.over && !this.runner.finished && this.falling < 0 && !this.feat && !this.scene; }
  /** The edge breaks off under the player, who falls the way they look. */
  plunge(yaw = this.player.yaw) {
    if (this.scene || !this.player.alive) return;
    if (this.feat) { this.feat.end(); this.endFeat(); }
    this.begin(new Plunge(this.map.scene, this.map.mats, this.player.eye(), yaw, this.save.data.settings.shake));
  }
  /** Coming round, where the player stands. */
  awaken() { this.begin(new Wake(this.player.pos.clone(), this.player.yaw, this.save.data.settings.shake)); }
  private begin(scene: OwnEyes) { this.scene = scene; this.player.rig.visible = false; this.player.vel.set(0, 0, 0); this.hud.show(false); this.sound.muffle(true); }
  private endScene() {
    const s = this.scene!; s.dispose(); this.scene = null; this.sound.muffle(false);
    if (s.kind === 'fall') { this.landed = true; this.sound.quiet(); } else { this.player.rig.visible = true; this.hud.show(true); this.view.grade.uniforms.uFade.value = 0; }
  }

  // ---- Shooting ------------------------------------------------------------
  private fire(spec: WeaponSpec, spread: number, muzzle: THREE.Vector3) {
    const cam = this.view.camera, o = this.player.eye(), base = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    o.copy(cam.position);
    if (spec.rocket) { this.throwRocket(spec, muzzle, base, right, up); return; }
    if (spec.belt) { this.burst = this.time - this.lastFed > 0.12 ? 0 : this.burst + 1; this.lastFed = this.time; this.sound.cicada(this.burst); } else this.sound.shot(spec.id, undefined, runningOut(this.player.ammo[spec.id]?.mag ?? spec.mag, spec.mag));
    this.loudly(NOISE.shot);
    // Smaller when aiming, so the flash never hides what you are shooting at.
    this.fx.muzzle(muzzle, base, spec.tracer, { pistol: 0.6, smg: 0.5, shotgun: 0.8, rifle: 0.62, mg: 0.62, launcher: 1, undertow: 1.15, monsoon: 0.78, raijin: 1.3 }[spec.id] * (1 - this.player.aim * (spec.scope ? 1 : spec.id === 'rifle' || spec.id === 'undertow' ? 0.8 : 0.65)), { pistol: 22, smg: 13, shotgun: 34, rifle: 7 * (1 - this.player.aim * 0.6), mg: 12, launcher: 40, undertow: 34 * (1 - this.player.aim * 0.6), monsoon: 11, raijin: 40 * (1 - this.player.aim * 0.7) }[spec.id]);
    // Seen through the sight of the rifle, a beam that began at the muzzle would cross the target
    const tail = spec.id === 'rifle' || spec.id === 'undertow' ? this.player.aim * 7 : this.player.scoped * 16, far = spec.far ?? 160;
    this.stats.shots++;
    const dealt = new Map<Enemy, { amount: number; head: boolean }>(); let felt: Matter | undefined, clanged = false;
    for (let i = 0; i < spec.pellets; i++) {
      const a = Math.random() * 6.283, k = Math.sqrt(Math.random()) * spread;
      const d = base.clone().addScaledVector(right, Math.cos(a) * k).addScaledVector(up, Math.sin(a) * k).normalize();
      const wall = this.map.collision.raycast(o, d, far);
      let dist = wall?.dist ?? far, target: Enemy | null = null, head = false;
      const all: { dist: number; head: boolean; e: Enemy }[] = []; for (const e of this.enemies) { const h = e.hitTest(o, d, dist); if (!h) continue; if (spec.pierce) all.push({ ...h, e }); else { dist = h.dist; target = e; head = h.head; } }
      // Through the first and into the next: the last one hit is where the shot ends
      const way = met(all, spec), through = way.slice(0, -1), last = way.at(-1); if (last) { dist = last.dist; target = last.e; head = last.head; }
      for (const h of through) { const at = o.clone().addScaledVector(d, h.dist), was = dealt.get(h.e) ?? { amount: 0, head: false }; dealt.set(h.e, { amount: was.amount + this.worth(spec, h.dist, h.head, h.e), head: was.head || h.head }); this.fx.bodyHit(at, d.clone().negate(), this.middle(h.e), spec.tracer, h.head); const on = h.e.struck(o, d, spec.damage / PISTOL, spec.tracer); felt ??= on; }
      const hull = this.ship?.hitTest(o, d, dist); if (hull) { dist = hull.dist; target = null; }
      const car = hull ? null : this.map.flyers?.hit(o, d, dist) ?? null; if (car) { dist = car.dist; target = null; }
      const end = hull ? o.clone().addScaledVector(d, dist) : this.damage.shot(o, d, dist, target || car ? null : wall, { tint: spec.tracer, power: spec.damage / PISTOL, mine: true, quiet: i > 0 });
      if (target && head && spec.pellets === 1 && !spec.belt && !through.length && this.showcase(target, spec, o, end, this.worth(spec, dist, true, target))) continue;
      if (spec.pellets === 1 || i % 3 === 0) this.fx.tracer(tail ? muzzle.clone().lerp(end, Math.min(0.35, tail / Math.max(1, dist))) : muzzle, end, spec.tracer);
      if (hull) this.hitShip(hull.part, spec, end, d);
      else if (car) { this.map.flyers!.strike(car, spec.damage / PISTOL); this.fx.farHit(end, car.normal, spec.tracer, dist, spec.pellets === 1 ? 9 : 3); if (!clanged) { clanged = true; this.sound.clang(end, dist); } }
      else if (target) {
        const was = dealt.get(target) ?? { amount: 0, head: false };
        dealt.set(target, { amount: was.amount + this.worth(spec, dist, head, target), head: was.head || head });
        this.fx.bodyHit(end, d.clone().negate(), this.middle(target), spec.tracer, head, spec.pellets === 1 || i % 3 === 0);
        const on = target.struck(o, d, spec.damage / PISTOL, spec.tracer); felt ??= on;
      }
    }
    let killed = false, head = false;
    for (const [e, h] of dealt) { head ||= h.head; if (e.damage(h.amount, this.player.pos)) { killed = true; this.onKill(e, spec.tracer); this.loot(e); } }
    if (dealt.size) { this.stats.hits++; this.hud.hit(head, killed); this.sound.hit(head, felt); if (killed) this.sound.kill(); }
    if (!this.map.muffle && !this.isCedar()) for (const e of this.enemies) if (!e.alert && e.pos.distanceTo(this.player.pos) < 26 && Math.abs(e.pos.z - this.player.pos.z) < (this.isTrain() ? 14 : 26)) e.alert = true;
    if (this.isCedar()) this.woken(spec);
    if (this.isMountain() && this.map.storm.blind) for (const e of this.enemies) if (e.alert && e.pos.distanceTo(this.player.pos) < 34) e.hear(this.player.pos);
  }

  /** In the cedar wood everybody hears a shot, unless thunder rolls over it. Then only who stands next to the player notices. */
  private woken(spec: WeaponSpec) {
    const covered = this.cedar.thunder.rolling; if (covered) this.unheard = true; else if (spec.scope) this.heard = true; const far = covered ? 14 : spec.scope ? 260 : 45;
    for (const e of this.enemies) if (e.pos.distanceTo(this.player.pos) < far) e.alarm();
  }
  /** Whether a shot has been fired here yet that nobody heard, and one that everybody did. */
  unheard = false; heard = false;
  /** Another text for the step that is running; null is its own. */
  retitle(text: string | null) { const to = text ?? this.runner.current?.text ?? ''; if (to !== this.title) { if (this.title || text) this.hud.objective(to); this.title = to; } }
  private title = '';
  private aims = new Map<Enemy, THREE.Vector3>();
  /** The red line of whoever takes aim, wide at first and closing in on the player. */
  private sightlines() {
    for (const [e, off] of this.aims) {
      const k = e.sighting; if (!k || !this.player.alive) { this.aims.delete(e); this.sound.aimed(e); continue; }
      const to = this.player.eye().addScaledVector(off, (1 - k) ** 1.5 * MARKSMAN.wide); to.y -= 0.12; const from = e.eye(), d = to.clone().sub(from), len = d.length(), wall = this.map.collision.raycast(from, d.divideScalar(len), len);
      this.fx.sightline(from, wall ? from.clone().addScaledVector(d, wall.dist) : to, k);
    }
  }

  /** Shots of the machine gun since the trigger was last pulled. */
  private burst = 0;
  private lastFed = -1;
  private rockets: { flight: Flight; root: THREE.Group; fire: THREE.Mesh; smoke: number }[] = [];
  /** The heavy one: the round leaves the mouth for the point the launcher looks at, fire and dust go out behind the player. */
  private throwRocket(spec: WeaponSpec, mouth: THREE.Vector3, base: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3) {
    const { wander } = this.player, { collision } = this.map, set = this.save.data.settings, eye = this.view.camera.position, dir = base.clone().addScaledVector(right, Math.tan(wander.x)).addScaledVector(up, Math.tan(wander.y)).normalize();
    let far = collision.raycast(eye, dir, 160)?.dist ?? 160; for (const e of this.enemies) far = Math.min(far, e.hitTest(eye, dir, far)?.dist ?? far);
    const from = collision.clear(eye, mouth) ? mouth.clone() : eye.clone().addScaledVector(dir, 0.2), way = eye.clone().addScaledVector(dir, Math.max(far, 4)).sub(from), { root, fire } = rocketModel(this.map.mats.model);
    const flight = new Flight(from, way); root.position.copy(from); root.lookAt(from.clone().sub(way)); shadowed(root, false); this.map.scene.add(root); this.rockets.push({ flight, root, fire, smoke: 0 });
    this.stats.shots++; this.jolt = Math.max(this.jolt, 0.5 * set.shake); this.sound.launch(); this.sound.rocket(() => (this.rockets.some((q) => q.flight === flight) ? flight.pos : null)); this.loudly(NOISE.shot);
    this.fx.muzzle(from, dir, spec.tracer, 1.1, 60); this.fx.backblast(eye.clone().addScaledVector(dir, -1.1), dir.clone().negate());
  }
  private flights(dt: number) {
    const { collision } = this.map; if (!this.rockets.length) return;
    const sky = { raycast: (o: THREE.Vector3, d: THREE.Vector3, max: number) => collision.raycast(o, d, max), foes: (o: THREE.Vector3, d: THREE.Vector3, max: number) => { let dist = -1; for (const e of this.enemies) { const h = e.dead ? null : e.hitTest(o, d, dist < 0 ? max : dist); if (h) dist = h.dist; } return dist < 0 ? null : { dist }; } };
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const q = this.rockets[i], at = q.flight.update(dt, sky as never);
      if (!at) {
        q.root.position.copy(q.flight.pos); q.root.rotateZ(dt * 9); q.fire.visible = q.flight.t > ROCKET.coast; q.fire.scale.set(1, 1, 0.7 + Math.random() * 0.8);
        q.smoke += dt * 60; for (; q.smoke >= 1; q.smoke--) if (q.fire.visible) this.fx.wash(q.flight.pos, q.flight.dir);
        continue;
      }
      this.rockets.splice(i, 1); this.map.scene.remove(q.root); this.bigBlast(at);
    }
  }
  private bigBlast(at: THREE.Vector3) {
    const p = this.player, d = p.eye().distanceTo(at), shake = this.save.data.settings.shake, from = { x: at.x, y: at.y + 0.5, z: at.z }; let killed = 0, hit = 0;
    this.fx.fireball(at, this.map.collision.under(at.x, at.z)); this.damage.blast(at, ROCKET.reach * 1.3); this.sound.bigBlast(at); this.jolt = Math.max(this.jolt, Math.min(1, 16 / (d + 8)) * shake);
    if (d < ROCKET.reach * 0.7 && this.exposed && this.map.collision.clear(from, p.eye())) this.wound(ROCKET.own * (1 - d / (ROCKET.reach * 0.7)), at, 'guard');
    for (const e of this.enemies) {
      const m = this.middle(e), far = m.distanceTo(at), harm = harmAt(far); if (e.dead || harm <= 0 || (far > ROCKET.core && !this.map.collision.clear(from, m))) continue;
      hit++; if (e.damage(harm, p.pos)) { killed++; if (e.kind !== 'drone') e.fling(m.sub(at), 2.1 - far / ROCKET.reach); this.onKill(e, '#ffb45a', true); this.loot(e); }
    }
    if (hit) { this.stats.hits++; this.hud.hit(false, killed > 0); this.sound.hit(false); if (killed) this.sound.kill(); }
    if (killed > 2) this.hud.called(`${killed} at once`, d);
  }

  /** Damage of one hit. */
  private worth(spec: WeaponSpec, dist: number, head: boolean, e: Enemy) {
    const fall = spec.id === 'shotgun' ? Math.max(0.25, 1 - Math.max(0, dist - 6) / 16) : spec.id === 'rifle' ? Math.max(0.8, 1 - Math.max(0, dist - 60) / 250) : spec.id === 'raijin' ? 1 : spec.id === 'undertow' ? Math.max(0.9, 1 - Math.max(0, dist - 60) / 250) : Math.max(0.6, 1 - Math.max(0, dist - 30) / 60), n = spec.damage * fall * (head ? spec.head : 1);
    return head && spec.id === 'pistol' && e.kind === 'guard' && dist >= CLEAN_FROM && this.player.aim > 0.5 ? Math.max(n, e.health) : n;
  }

  /** Shows the shot from outside, if it is worth it and there is a place to see it from. The hit then waits for the bullet. */
  private showcase(e: Enemy, spec: WeaponSpec, from: THREE.Vector3, to: THREE.Vector3, amount: number): boolean {
    const p = this.player, set = this.save.data.settings, dist = from.distanceTo(to);
    if (spec.belt) return false; // Twenty shots a second: one of them landing far away on a head is luck
    if (!set.showShots || this.feat || this.scene || this.last || amount < e.health || this.falling >= 0 || this.runner.finished) return false;
    const lastFoe = !this.enemies.some((q) => q !== e && !q.dead && (spec.scope ? q.group === e.group : q.alert)) && !(this.ship && !this.ship.gone);
    if (!worthy({ dist, since: this.time - this.featAt, best: this.featBest, lastFoe, inside: this.isTrain(), scoped: !!spec.scope })) return false;
    const d = to.clone().sub(from).normalize(), shot: Shot = {
      from: from.clone(), to: to.clone(), target: e, weapon: spec.id, tint: spec.tracer, at: p.pos, yaw: p.yaw, crouch: p.crouch, others: this.enemies.filter((q) => q !== e && !q.dead).map((q) => q.pos),
      land: () => {
        this.fx.bodyHit(to, d.clone().negate(), this.middle(e), spec.tracer, true); const felt = e.struck(from, d, spec.damage / PISTOL, spec.tracer); e.damage(amount, p.pos); e.fling(d); this.onKill(e, spec.tracer, true);
        this.stats.hits++; this.hud.hit(true, true); this.hud.called('Headshot', dist); this.sound.headshot(); this.sound.hit(true, felt); this.jolt = 0.7 * set.shake;
      },
    }, { collision, lights } = this.map, spot = GreatShot.place(collision, shot); if (!spot) return false;
    this.featAt = this.time; this.featBest = Math.max(this.featBest, dist);
    this.feat = new GreatShot(shot, spot, this.shotProps, collision, lights, this.fx, this.view.camera, set.shake);
    p.rig.visible = false; this.hud.film(true); this.sound.muffle(true); this.sound.flight(LAND - this.feat.t);
    return true;
  }

  /** Back behind the gun, exactly as it was left. */
  private endFeat() {
    const f = this.feat!; f.dispose(this.view.camera); this.feat = null; this.back = 0; this.loot(f.target);
    this.player.rig.visible = true; this.hud.film(false); this.sound.muffle(false); this.map.lights.haste = 1; this.map.lights.jump(this.player.eye());
  }

  private hitShip(part: 'hull' | 0 | 1, spec: WeaponSpec, end: THREE.Vector3, d: THREE.Vector3) {
    const s = this.ship!, open = s.mind.open, r = s.mind.hit(part, spec.damage), back = d.clone().negate();
    this.fx.sparks(end, back, 'metal', open && r !== 'none' ? 8 : 4, spec.tracer);
    if (r === 'none') { this.sound.impact('metal', end); return; }
    if (open) { this.fx.bodyHit(end, back, s.engineAt(part as 0 | 1), '#ffb02e', false); this.stats.hits++; }
    this.hud.hit(open, r !== 'hurt'); this.sound.hit(open);
    if (r === 'hurt') return;
    const at = s.engineAt(part as 0 | 1); for (let i = 0; i < 3; i++) this.fx.burst(at, this.map.collision.under(at.x, at.z)); this.damage.blast(at, 11); this.sound.explode(at); this.sound.kill();
    this.toast(r === 'down' ? 'Gunship down' : 'Engine out'); if (r === 'down') this.stats.kills++;
  }

  private shipFire(from: THREE.Vector3, end: THREE.Vector3, hit: boolean) {
    const p = this.player, d = end.clone().sub(from).normalize();
    this.sound.shot('heavy', from); this.fx.muzzle(from, d, '#ff5a2a', 1.5, 30); this.fx.tracer(from, hit ? p.eye().addScaledVector(d, -0.4) : end, '#ff5a2a', 0.15);
    if (!hit) { const wall = this.map.collision.raycast(from, d, from.distanceTo(end) + 1); if (wall) this.damage.shot(from, d, wall.dist, wall, { tint: '#ff5a2a', power: 0.7, mine: false }); if (end.distanceTo(p.pos) < 5) this.sound.whiz(end); return; }
    if (!this.exposed) return;
    this.wound(4.5, from, 'gunship');
  }

  private wound(damage: number, from: P3, by: Killer) {
    this.player.hurt(damage * (this.save.data.settings.easy ? 0.6 : 1)); this.sound.hurt();
    this.hurtGlow = Math.min(1, this.hurtGlow + 0.4);
    this.hud.hurtFrom(Math.atan2(-(from.x - this.player.pos.x), -(from.z - this.player.pos.z)) - this.player.yaw);
    if (!this.player.alive) this.die(from, by);
  }

  private die(from: P3, by: Killer) {
    const p = this.player, cam = this.view.camera, at = p.pos, foes = this.enemies.filter((e) => !e.dead).length, set = this.save.data.settings;
    this.ending = howItEnded(by, Math.hypot(from.x - at.x, from.y - at.y, from.z - at.z), foes);
    this.last = new LastLook({ pos: at, vel: p.vel, yaw: p.yaw, eye: p.eyeHeight, crouch: p.crouch, weapon: p.weapon, from: { ...from }, by }, this.map.mats, this.map.scene, this.map.collision, this.map.lights, cam, set.shake);
    p.rig.visible = false; this.hud.show(false); this.hud.clear(); this.lines = []; this.lineLeft = 0;
    this.sound.muffle(true); this.sound.dying(); this.jolt = 0.9 * set.shake;
  }

  /** The nearest come over to look, each to their own side of the body. */
  private gather(last: LastLook) {
    const at = last.middle, taken: number[] = [];
    { const low = this.map.collision.under(at.x, at.z); if (at.y > low + 1.5 || at.y < low - 0.5) return; }
    for (const e of this.enemies.filter((q) => !q.dead && q.alert && q.kind !== 'drone' && q.pos.distanceTo(at) < 34).sort((a, b) => a.pos.distanceTo(at) - b.pos.distanceTo(at)).slice(0, 3)) {
      const side = Math.atan2(e.pos.z - at.z, e.pos.x - at.x);
      for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.2, -2.2, 3]) {
        const a = side + off, x = at.x + Math.cos(a) * 1.75, z = at.z + Math.sin(a) * 1.75;
        if (Math.abs(Math.cos(a) * last.axis.x + Math.sin(a) * last.axis.z) > 0.72 || taken.some((b) => Math.cos(a - b) > 0.7) || !this.map.nav.isFree(x, z)) continue;
        taken.push(a); e.visit({ x, z }, taken.length * 0.3); break;
      }
    }
  }

  /** Somebody wants the menu now, or the fight back. A tap may still belong to the shooting, so it only counts once the hit has been seen. */
  hurry(tap = false) {
    if (this.feat && this.feat.t > (tap ? LAND + 0.4 : 0.25)) this.feat.end();
    if (this.scene && this.scene.t > SKIP_AFTER && !tap) this.scene.end();
    if (this.last && !this.over && this.last.t > SKIP_FROM) this.over = 'dead';
  }

  private middle(e: Enemy) { return new THREE.Vector3(e.pos.x, e.pos.y + (e.kind === 'drone' ? 0 : 1.05 * e.spec.scale), e.pos.z); }

  private onKill(e: Enemy, tint: string, shown = false) {
    this.stats.kills++;
    if (e.kind === 'drone') { this.fx.burst(e.pos, this.map.collision.under(e.pos.x, e.pos.z)); this.damage.blast(e.pos, 6); this.sound.downed(e.pos); } else if (!shown) this.fx.shutdown(this.middle(e), tint); // Its ring would cover the fall
  }

  private loot(e: Enemy) {
    // Loot must land where the player can walk, not beside the train or inside a wall.
    const p = e.pos.clone(), me = this.player.pos;
    for (let i = 0; i < 20 && !this.map.nav.isFree(p.x, p.z); i++) { p.x += (me.x - p.x) * 0.15; p.z += (me.z - p.z) * 0.15; }
    const roll = Math.random(), low = this.player.health < 45 || this.player.stims === 0;
    const from = this.middle(e);
    if (this.isRange()) { if (e.kind === 'heavy' || roll < (low ? 0.2 : 0.06)) this.drop('stim', p.x, p.z, 0, from); return; } // Nothing here needs ammunition
    if (this.isSea() && this.map.boats.some((q) => q.state !== 'away')) { if (e.kind === 'heavy' || roll < (low ? 0.2 : 0.07)) this.drop('stim', p.x, p.z, this.floorOf(p), from); else if (roll < 0.36) this.drop('ammo', p.x, p.z, this.floorOf(p), from); return; }
    if (this.isCedar() && from.distanceTo(me) > 40) return; // Nobody walks down there to fetch it
    const y = this.ground(p.x, p.z);
    if (e.kind === 'heavy') { this.drop('stim', p.x, p.z, y, from); this.drop('ammo', p.x + 0.5, p.z + 0.4, y, from); }
    else if (roll < (low ? 0.34 : 0.14)) this.drop('stim', p.x, p.z, y, from);
    else if (roll < 0.8) this.drop('ammo', p.x, p.z, y, from);
  }

  private floorOf(p: { x: number; z: number }) { return this.isSea() ? this.map.floorAt(p.x, p.z) : 0; }

  private enemyFire(e: Enemy, from: THREE.Vector3, hit: boolean) {
    const aim = this.player.eye().add(new THREE.Vector3(0, -0.22, 0));
    if (!hit) { const a = Math.random() * 6.283, r = 0.55 + Math.random() * 0.9; aim.add(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.7, Math.sin(a * 1.7) * r)); }
    const d = aim.clone().sub(from), len = d.length(); d.divideScalar(len);
    const wall = this.map.collision.raycast(from, d, hit ? len : 60);
    const end = this.damage.shot(from, d, wall ? wall.dist : hit ? len - 0.3 : 60, wall, { tint: e.spec.tracer, power: 0.5, mine: false });
    this.mako?.flinch();
    this.sound.shot(e.kind as 'guard', e.pos); const tip = e.barrel(); this.fx.muzzle(tip, d, e.spec.tracer, e.kind === 'heavy' ? 1.1 : 0.85, 26); this.fx.tracer(tip, end, e.spec.tracer, 0.11);
    if (wall) return;
    if (!hit) { this.sound.whiz(aim); return; }
    if (!this.exposed) return;
    this.wound(e.spec.damage, e.pos, e.kind);
  }

  /** A runner's blade has landed. */
  private cut(e: Enemy) {
    this.sound.knife('cut', e.pos); if (!this.exposed) return; this.hud.slash();
    const tip = e.barrel(), c = new THREE.Color(e.spec.tracer).multiplyScalar(2.2); // Embers and no flash: this happens right in front of the eyes
    for (let i = 0; i < 10; i++) this.fx.particle(tip, (Math.random() - 0.5) * 2.4, Math.random() * 1.6, (Math.random() - 0.5) * 2.4, c, 0.0015 + Math.random() * 0.002, 0.25 + Math.random() * 0.3, 6, true);
    this.jolt = Math.max(this.jolt, 0.5 * this.save.data.settings.shake);
    this.wound(e.spec.damage, e.pos, 'runner');
  }
  private feet: Walker[] = [];
  /** Whoever walks sends small things flying. They stop nobody. */
  private kicks(dt: number) {
    const { loose } = this.map, { player: p, feet } = this; if (!loose) return; feet.length = 0;
    if (p.alive && !this.feat && !this.scene) feet.push({ x: p.pos.x, y: p.pos.y, z: p.pos.z, vx: p.vel.x, vz: p.vel.z }); for (const e of this.enemies) if (e.kind !== 'drone' && !e.dead) feet.push(e.feet);
    loose.update(dt, feet);
  }
  /** A short trail of heat behind every moving blade. */
  private blades() {
    for (const e of this.enemies) if (e.kind === 'runner') { const was = this.tips.get(e); if (!e.slashing) { if (was) this.tips.delete(e); continue; } const tip = e.barrel(); if (was) this.fx.wake(was, tip, e.spec.tracer); this.tips.set(e, tip); }
  }

  // ---- Frame ---------------------------------------------------------------
  update(real: number) {
    if (this.feat?.over) { if (!this.feat.landed) this.feat.update(0); this.endFeat(); }
    if (this.scene?.over) this.endScene();
    this.back += real; if (this.ready.visible && this.time > 0.3) this.ready.visible = false;
    const { last } = this, dt = real * (last ? pace(last.t) : this.feat ? this.feat.speed : lerp(0.4, 1, Math.min(1, this.back / 0.35)));
    this.time += dt;
    const { player, map, input, sound } = this, set = this.save.data.settings;
    if (this.isTrain()) {
      this.frame = this.shake.update(dt, this.train.distance - player.pos.z, player.crouch, set.shake);
      if (this.frame.jolt) { sound.jolt(this.frame.jolt); this.jolt = this.frame.jolt * set.shake; for (const e of this.enemies) e.shove(this.frame.jolt); this.map.loose?.loose.jerk(player.pos, 9, Math.sign(this.frame.push || 1) * 0.8, 0, this.frame.jolt); }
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
    if (this.isSea()) this.frame = this.swept(dt);
    if (this.isCedar() && this.map.thunder.update(dt) === 'roll') sound.thunder();
    this.jolt = Math.max(0, this.jolt - dt * 3);
    const waits = !!this.feat || !!this.scene || this.landed, was = this.scene?.t ?? 0; this.feat?.update(real); this.scene?.update(real);
    if (this.scene instanceof Plunge && was < HIT && this.scene.t >= HIT) { this.sound.drop('snow'); this.sound.strike(); } this.shelling(dt);
    if (player.alive && input.touch && !waits) this.thumb(dt, set);
    if (player.alive && !waits) { player.update(dt, input, map.collision, set, this.frame); this.boosts(dt); this.fallen(dt); }
    if (last) {
      const was = last.t; last.update(real, dt); BEATS.forEach((b, i) => { if (was < b && last.t >= b) sound.heart(1 - i * 0.22); }); if (last.landed) { sound.drop(map.footstep); this.gather(last); }
      if (last.t >= MENU_AT && !this.over) this.over = 'dead';
    }

    const eye = last ? this.lastEye.copy(last.middle).setY(Math.max(last.middle.y, map.collision.under(last.middle.x, last.middle.z)) + 1.4) : this.feat ? this.lastEye.copy(this.view.camera.position) : player.eye(), fighting = this.enemies.filter((e) => e.alert && !e.dead).length;
    const limit = set.easy ? 1 : 2 + Number(fighting > 5);
    const arena: Arena = {
      map, enemies: this.enemies, easy: set.easy, sight: this.isTrain() ? 1 - this.train.dark * 0.7 : 0.92,
      // Fog and trunks: in the valley the ear is better than the eye
      view: this.isMountain() ? guardView(this.map.storm.strength, player.crouch) : this.isCedar() ? 240 : this.isValley() ? (player.pos.z > -80 ? lerp(18, 9, player.crouch) : 40) : STORM.view, blind: this.isMountain() && this.map.storm.blind,
      target: { eye: this.feat ? player.eye() : eye, pos: last?.middle ?? player.pos, speed: player.speed, crouch: player.crouch, boosted: !!player.boost, alive: player.alive && !this.runner.finished, yaw: player.yaw },
      noise: map.muffle ? this.noise : undefined,
      mayStrike: () => !this.feat && !this.scene && this.enemies.filter((e) => e.striking).length < (set.easy ? 1 : 2), cut: (e) => this.cut(e), tell: (e, what) => { if (what === 'crash') sound.crashed(e.pos); else if (what === 'step') sound.scurry(map.footstep, e.pos); else sound.knife(what, e.pos); },
      mayFire: () => !this.feat && !this.scene && this.enemies.filter((e) => !e.dead && e.busy).length < limit,
      shoot: (e, from, hit) => this.enemyFire(e, from, hit),
      maySnipe: () => !this.feat && !this.scene && this.exposed && !this.enemies.some((e) => e.sighting > 0),
      sighted: (e, on) => { if (on) { const a = Math.random() * 6.283; this.aims.set(e, new THREE.Vector3(Math.cos(a), 0.3, Math.sin(a))); sound.aimed(e, e.eye()); } else { this.aims.delete(e); sound.aimed(e); } },
    };
    const held = this.feat && !this.feat.landed ? this.feat.target : null; // It stands still until the bullet is there, or the bullet would miss
    for (const e of this.enemies) { e.seenFrom(this.view.camera.position); if (e.hurt && e.pos.distanceTo(this.view.camera.position) < 45) this.fx.smoulder(e.pos, this.feat ? dt * 0.3 : dt, map.collision.under(e.pos.x, e.pos.z)); }
    for (const e of this.enemies) e.update(e === held ? 0 : this.feat && e !== this.feat.target ? dt * 0.3 : dt, arena);
    sound.drones(last ? [] : this.enemies.filter((e) => e.kind === 'drone' && !e.dead && !e.gone), fighting ? 0.8 : 1);
    this.flights(dt); if (this.carried !== player.weapon) { this.carried = player.weapon; if (player.weapon === 'launcher') sound.heave(); } sound.spin(player.alive ? player.turning : 0);
    this.loud.left -= dt; this.blades(); this.sightlines(); this.kicks(dt);
    this.ship?.update(dt, { eye: arena.target.eye, pos: player.pos, alive: player.alive && this.falling < 0, easy: set.easy, world: map.collision, fx: this.fx, shoot: (from, end, hit) => this.shipFire(from, end, hit), sound: (n, at) => { if (n === 'charge') sound.charge(at); else { sound.explode(at); this.damage.blast(at, 9); } } });
    for (let i = this.enemies.length - 1; i >= 0; i--) if (this.enemies[i].gone) { map.scene.remove(this.enemies[i].object); this.enemies.splice(i, 1); }
    if (this.isMountain()) this.map.watchers(this.enemies.filter((e) => !e.dead));
    if (this.isTrain()) this.train.people = this.enemies.filter((e) => !e.dead).map((e) => e.pos);

    this.collect(dt); this.interactions(dt); this.talk(dt); this.people(dt);
    if (player.alive && !this.feat && !this.scene) this.runner.update(dt);
    // The end waits for whoever is still speaking aloud
    if (!last && !this.feat && this.endIn > 0 && (this.endIn = Math.max(this.endIn - dt, this.lines.some((l) => voiceOf(l.text)) ? 0.4 : 0)) <= 0) this.over = 'complete';
    map.lights.haste = this.feat ? 1 / this.feat.speed : 1;
    map.update(dt, this.time, eye);
    this.damage.update(dt, arena.target.eye); this.fx.update(this.feat ? Math.max(dt, real * (this.feat.landed ? 0.45 : 0.14)) : dt);
    this.glass(player.alive && !last && !this.feat && !this.scene && !this.landed); if (last) this.frameLast(real, last); else if (this.feat) this.frameFeat(real, this.feat); else if (this.scene || this.landed) this.frameOwn(real); else this.frameCamera(dt);
    this.ambience(last ? 0 : fighting);
    if (!last && !this.feat && !this.scene && !this.landed) this.drawHud(dt);
    if (map.flyers) { const from = this.view.camera.position; sound.traffic(this.landed ? [] : map.flyers.passing(from), fighting ? 0.55 : 1); map.flyers.smoking(from, (at, far) => this.fx.plume(at, dt, far)); }
    sound.update(dt);
  }

  /** 1 when a wave has just thrown the player over, 0 once they stand again. */
  private down = 0;
  /** The sea: its siren, who runs for a dry place, and what the wave does to everybody it meets. */
  private swept(dt: number): ShakeFrame {
    const m = this.sea, { tide } = m, p = this.player, { sound } = this, shake = this.save.data.settings.shake; if (this.feat || this.scene) return STILL;
    // Nobody should get into the sea, but whoever does must not stay there
    this.safe.note(p.pos, p.grounded, m.collision);
    if (p.pos.y < -2.2 && p.alive) { const at = this.safe.at, home = this.runner.current?.spawn; this.falls++; sound.soaked(); this.hurtGlow = 0.5; p.health = afterFall(p.health); if (at && m.nav.isFree(at.x, at.z)) p.place(at); else if (home) p.place(home); }
    tide.update(dt); const said = tide.phase === this.water ? null : (this.water = tide.phase); // Compared, not returned: a mission may have called this wave
    if (said === 'soon') {
      for (const h of [...m.horns].sort((a, b) => Math.abs(a.z - p.pos.z) - Math.abs(b.z - p.pos.z)).slice(0, 2)) sound.wail(h, TIDE.warn - 0.4);
      const taken: { x: number; z: number }[] = [];
      for (const e of this.enemies) { // About half of them think of it in time
        if (e.dead || e.kind === 'drone' || e.kind === 'heavy' || !m.wet(e.pos.x, e.pos.z) || Math.random() > 0.62) continue;
        const spot = m.refuges.filter((q) => Math.hypot(q.x - e.pos.x, q.z - e.pos.z) < 13 && !taken.some((t) => Math.hypot(t.x - q.x, t.z - q.z) < 0.9) && Math.hypot(q.x - p.pos.x, q.z - p.pos.z) > 1.6).sort((a, b) => Math.hypot(a.x - e.pos.x, a.z - e.pos.z) - Math.hypot(b.x - e.pos.x, b.z - e.pos.z))[0];
        if (spot) { taken.push(spot); e.takeCover(spot, TIDE.warn + CROSSES * 0.72, spot.low); }
      }
    }
    if (tide.phase === 'soon' && tide.left <= HEARD && !this.roars) { this.roars = true; sound.wave(ROAR, m.surge); } if (said === 'wave') this.roars = false;
    if (tide.front !== null) {
      if (this.exposed && tide.passes(p, p.pos.x) && m.wet(p.pos.x, p.pos.z) && !dry(m.collision, p.pos, p.crouch)) {
        this.down = 1; p.vel.set(TIDE.shove, 2.4, p.vel.z * 0.3); p.grounded = false; p.boost = null; this.jolt = Math.max(this.jolt, 0.9 * shake); sound.soaked();
        const harm = Math.min(TIDE.hurt, (p.health - TIDE.least) / (this.save.data.settings.easy ? 0.6 : 1)); if (harm > 0) this.wound(harm, { x: p.pos.x - 6, y: p.pos.y, z: p.pos.z }, 'guard');
      }
      for (const e of this.enemies) {
        if (e.dead || e.kind === 'drone' || !tide.passes(e, e.pos.x) || !m.wet(e.pos.x, e.pos.z) || dry(m.collision, e.pos, e.low)) continue;
        if (e.kind === 'heavy') { e.shove(1.6); continue; }
        e.damage(999, { x: e.pos.x - 5, y: 0, z: e.pos.z }); e.fling({ x: 1, y: 0, z: (Math.random() - 0.5) * 0.3 }, 1.9); this.stats.kills++; this.loot(e);
      }
      if (tide.passes(m, p.pos.x)) m.loose?.loose.jerk(p.pos, 18, 2.2, 0, 0.8);
    }
    this.down = Math.max(0, this.down - dt * 0.95); if (this.down <= 0) return STILL;
    const k = Math.sin(Math.min(1, (1 - this.down) * 4) * 1.5708) * smooth(0, 0.55, this.down) * shake;
    return { ...STILL, roll: -0.42 * k, pitch: -0.1 * k, y: -0.95 * k, spread: 0.02 * this.down };
  }
  private roars = false;
  private water: TidePhase = 'calm';
  private aimed = 0;
  private carried: WeaponId | null = null;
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
    p.launch(pad); pads.fire(pad); this.fx.launch(pad, PAD_COLOR); this.sound.boost(pad.kind);
  }

  private frameCamera(dt: number) {
    const cam = this.view.camera, u = this.view.grade.uniforms;
    this.player.pose(dt, cam, this.save.data.settings, this.frame); this.pinPrompt(cam);
    cam.updateMatrixWorld(true);
    this.hurtGlow = Math.max(0, this.hurtGlow - dt * 1.3);
    const low = this.player.health < 35 ? 1 - this.player.health / 35 : 0;
    u.uHurt.value = Math.max(this.hurtGlow, low * (0.35 + 0.12 * Math.sin(this.time * 6))); u.uLow.value = low * 0.8; u.uJolt.value = this.jolt;
    if (this.back < 0.3 && this.falling < 0) u.uFade.value = Math.max(0, 1 - this.back / 0.14);
    this.sound.ear = { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw };
  }

  /** The camera of the death scene. The red of the hit drains away, and most of the colour with it. */
  private frameLast(real: number, last: LastLook) {
    const u = this.view.grade.uniforms, { t } = last, yaw = last.frame(real, this.view.camera);
    this.view.camera.updateMatrixWorld(true);
    u.uHurt.value = Math.max(0, 0.95 - t * 1.15); u.uLow.value = lerp(1, 0.36, Math.min(1, t / 2)); u.uJolt.value = this.jolt; u.uFade.value = darkAt(t, this.save.data.settings.shake);
    this.sound.ear = { x: last.middle.x, z: last.middle.z, yaw };
  }

  /** The camera of a great shot. */
  private frameFeat(real: number, f: GreatShot) {
    const u = this.view.grade.uniforms, cam = this.view.camera, yaw = f.frame(cam); this.jolt = Math.max(0, this.jolt - real * 3);
    u.uHurt.value = 0; u.uLow.value = 0; u.uJolt.value = this.jolt; u.uFade.value = dimAt(f.t, this.save.data.settings.shake);
    this.sound.ear = { x: cam.position.x, z: cam.position.z, yaw };
  }

  /** Falling, or coming round. */
  private frameOwn(real: number) {
    const u = this.view.grade.uniforms, cam = this.view.camera; this.scene?.frame(cam); cam.updateMatrixWorld(true); this.jolt = Math.max(0, this.jolt - real * 3);
    u.uHurt.value = 0; u.uLow.value = this.scene?.kind === 'wake' ? 0.5 * (1 - Math.min(1, this.scene.t / 4)) : 0; u.uJolt.value = this.jolt; u.uFade.value = this.landed ? 1 : this.scene?.dark ?? 0;
    this.sound.ear = { x: cam.position.x, z: cam.position.z, yaw: this.player.yaw };
  }

  /** What stands between the ears and a sound. Feet and things on the floor are heard from a little above it, or every kerb would be a wall. */
  private wallTo(at: { x: number; y?: number; z: number }) {
    const w = this.map.collision, low = w.under(at.x, at.z), y = at.y ?? low;
    return wallBetween((a, b) => w.clear(a, b), this.view.camera.position, { x: at.x, y: y - low < 0.6 ? y + 1.3 : y, z: at.z });
  }

  private ambience(fighting: number) {
    if (this.scene instanceof Plunge) { this.sound.bed('wind', 0.2 + this.scene.rush * 0.9 * (1 - this.scene.dark), 420 + this.scene.rush * 900); return; }
    const s = this.sound; s.playing = !this.last; s.tension = fighting ? Math.min(1, 0.65 + fighting * 0.1) : 0;
    if (this.isTrain()) {
      const m = this.train, inside = m.indoors(this.player.pos.z), sec = m.section.surface; s.place(spaceAt('train', inside, sec === 'tunnel'));
      s.bed('rail', (sec === 'tunnel' ? 0.95 : sec === 'bridge' ? 0.7 : 0.48) * (inside ? 0.85 : 1.15), sec === 'tunnel' ? 420 : inside ? 150 : 260);
      s.bed('wind', inside ? 0.015 + this.damage.draught * 0.17 : sec === 'tunnel' ? 0.2 : 0.16, sec === 'bridge' ? 750 : 480);
    } else if (this.isSky()) {
      const flying = this.sky.flight > 0 && this.sky.flight < RIDE_SECS, climbing = this.sky.climbed > 0 && this.sky.climbed < 48, ship = this.ship && !this.ship.gone ? 1 / (1 + this.ship.pos.distanceTo(this.player.pos) * 0.03) : 0;
      s.place(spaceAt('skyline', this.player.pos.z > PLACE.tower[1] && this.sky.climbed < 6));
      s.bed('rain', 0.045); s.bed('wind', flying ? 0.2 : climbing ? 0.15 : 0.1, flying ? 720 : 460); s.bed('hum', Math.max(0.2, flying ? 0.6 : 0, ship)); s.bed('rail', climbing ? 0.4 : flying ? 0.25 : ship * 0.7, climbing ? 190 : ship ? 340 : 130);
    } else if (this.isMountain()) {
      const k = this.map.storm.strength, inside = this.map.indoors(this.player.pos.x, this.player.pos.z); s.place(spaceAt('mountain', inside));
      const own = s.sky('storm-wind', k * (inside ? 0.4 : 1), inside ? 800 : 18000);
      s.bed('wind', (0.1 + k * (own ? 0.12 : 0.62)) * (inside ? 0.4 : 1), (380 + k * 520) * (inside ? 0.6 : 1)); s.bed('hum', this.map.engine(this.player.pos) * 0.9); s.bed('rail', this.map.engine(this.player.pos) * 0.4, 110);
    } else if (this.isValley()) {
      const { pos } = this.player, inside = this.map.indoors(pos.x, pos.z), near = Math.max(0, 1 - Math.abs(pos.z - streamZ(pos.x)) / 22); s.place(spaceAt('valley', inside));
      s.bed('wind', inside ? 0.03 : 0.075, inside ? 260 : 430); if (!s.sky('wood-river', near * near * 0.6)) s.bed('rain', near * near * 0.3, 2400); s.bed('hum', this.map.hum(pos) * 0.9 + (inside ? 0.18 : 0)); s.bed('rail', this.map.train === 'coming' ? 0.45 * this.map.nearing : 0, 170);
    } else if (this.isRange()) {
      s.place(spaceAt('range', !this.map.within(this.player.pos.x, this.player.pos.z))); s.bed('wind', 0.12, 400); s.bed('hum', 0.3 + this.map.sent * 0.5);
    } else if (this.isSea()) {
      const { pos } = this.player, m = this.map, inside = m.indoors(pos.x, pos.z), post = inside && pos.z > -40, near = m.tide.front === null ? 0 : Math.max(0, 1 - Math.abs(m.tide.front - pos.x) / 24);
      s.place(post ? 'hut' : spaceAt('breakwater', inside)); s.bed('wind', inside ? 0.05 : 0.17, inside ? 240 : 520); s.bed('rain', inside ? 0.03 : 0.085, inside ? 700 : 2600); const own = s.sky('sea-storm', inside ? 0.35 : 1, inside ? 600 : 18000); s.bed('rail', (inside ? 0.16 : 0.3) * (own ? 0.5 : 1) + near * 0.35, 150 + near * 240); s.bed('hum', inside && !post ? (m.running ? 0.85 : 0.25) : 0.08);
    } else if (this.isCedar()) {
      const { pos } = this.player, m = this.map, near = m.river(pos), own = s.sky('wood-night', 1); s.place(spaceAt('cedar', false)); s.sky('wood-river', near);
      s.bed('wind', own ? 0.03 : 0.08, 380); s.bed('rain', own ? 0 : near * 0.25, 2200); s.bed('hum', m.engine(pos) * 0.5);
    } else { s.place('street'); s.bed('rain', 0.07); s.bed('hum', 0.35); }
  }

  private collect(dt: number) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i], pl = this.player;
      p.age += dt; p.object.rotation.y += dt * 1.4; p.object.position.y = p.pos.y + Math.sin(p.age * 2.4) * 0.04; p.object.visible = this.map.collision.onGround(p.pos.x, p.pos.z); // Not left hanging where a roof has gone
      if (p.from) { const k = Math.min(1, p.age / HOP); p.object.position.lerpVectors(p.from, p.object.position.setX(p.pos.x).setZ(p.pos.z), k); p.object.position.y += Math.sin(k * Math.PI) * 0.45; if (k === 1) p.from = undefined; }
      if (Math.hypot(p.pos.x - pl.pos.x, p.pos.z - pl.pos.z) > 1.35 || !pl.alive) continue;
      let text = '';
      if (p.kind === 'stim') { if (pl.giveStim()) text = this.input.touch ? 'Med stim' : 'Med stim  [Q]'; }
      else if (p.kind === 'ammo') {
        const id = BOXED.filter((w) => pl.ammo[w] && pl.ammo[w]!.reserve < WEAPONS[w].maxReserve).sort((a, b) => pl.ammo[a]!.reserve / WEAPONS[a].maxReserve - pl.ammo[b]!.reserve / WEAPONS[b].maxReserve)[0];
        if (id && pl.give(id, BOX[id])) text = `${WEAPONS[id].name} ammo`;
      } else { const isNew = !pl.ammo[p.kind]; if (pl.give(p.kind, FIRST[p.kind as keyof typeof FIRST] ?? 18)) text = isNew ? `New weapon: ${WEAPONS[p.kind].name}` : `${WEAPONS[p.kind].name} ammo`; }
      if (!text) continue;
      this.toast(text); this.sound.pickup(p.kind === 'stim' ? 'stim' : text.endsWith('ammo') ? 'ammo' : undefined); this.map.scene.remove(p.object); this.pickups.splice(i, 1);
    }
  }

  /** What the hand reaches for: the button, or the thing itself at the height of the hands. */
  private spotOf(u: Interaction) { return (u.panel ? u.panel.spot : u.spot)?.clone() ?? new THREE.Vector3(u.at.x, u.at.y > 0.3 ? u.at.y : this.player.pos.y + 1.1, u.at.z); }
  /** Hangs the line of text under the thing it is about. */
  private pinPrompt(cam: THREE.PerspectiveCamera) {
    if (!this.use || this.input.touch) return; cam.updateMatrixWorld(); const p = this.spotOf(this.use); p.y -= this.use.panel ? 0.17 : 0.1; p.project(cam); this.hud.pin(p.z < 1 && Math.abs(p.x) < 0.8 && Math.abs(p.y) < 0.8 ? p.x : null, p.y);
  }

  private interactions(dt: number) {
    const u = this.use;
    if (!u || Math.hypot(u.at.x - this.player.pos.x, u.at.z - this.player.pos.z) > u.radius || !this.player.alive) { this.held = this.ticks = 0; if (u?.panel) u.panel.held = 0; this.player.touching.at = null; this.hud.prompt('', 0); return; }
    const pressed = this.input.is('use'), hand = this.player.touching; this.held = pressed ? this.held + dt : Math.max(0, this.held - dt * 3); const k = u.hold ? Math.min(1, this.held / u.hold) : 0;
    this.hud.prompt(u.text, k, u.hold > 0.3); if (u.panel) u.panel.held = k;
    hand.at = pressed && u.hold > 0.3 ? this.spotOf(u) : null; hand.k = k;
    // It answers as it fills: eight steps, each a little higher
    if (pressed && u.hold > 0.3) { const n = Math.floor(k * 8); if (n > this.ticks) this.sound.work(n / 8); this.ticks = n; } else this.ticks = Math.floor(k * 8);
    if (this.held >= u.hold && pressed) { this.use = null; this.held = this.ticks = 0; hand.at = null; u.panel?.finish(); if (u.hold > 0.3) this.sound.accept(); else this.sound.ui(); this.hud.prompt('', 0); u.done(); }
  }

  private talk(dt: number) {
    if (this.lineLeft > 0) { this.lineLeft -= dt; if (this.lineLeft <= 0) { this.lines.shift(); this.hud.subtitle(null); } else this.voice(); return; }
    const l = this.lines[0], m = this.mako;
    if (l) { this.lineLeft = secsOf(l); this.hud.subtitle(l); this.inPerson = !!m && m.pos.distanceTo(this.player.pos) < EARSHOT; this.voice(); }
  }
  private voice() { const l = this.lines[0], v = voiceOf(l.text); if (v) this.sound.speak(v.id, secsOf(l) - this.lineLeft, this.inPerson && this.mako ? this.mako.pos : null); }

  private people(dt: number) {
    const m = this.mako, l = this.lines[0], eye = this.player.eye();
    if (!m) return;
    // Solid while standing still, but never closed around the player.
    const b = (this.makoBox ??= Object.assign(this.map.collision.add(0, 0, 0, 0.5, 1.8, 0.5, { bulletproof: false, kind: 'soft' }), { enabled: false }));
    if (b.enabled === m.moving && (m.moving || Math.hypot(this.player.pos.x - m.pos.x, this.player.pos.z - m.pos.z) > 0.95)) {
      b.enabled = !m.moving; Object.assign(b, { minX: m.pos.x - 0.25, maxX: m.pos.x + 0.25, minZ: m.pos.z - 0.25, maxZ: m.pos.z + 0.25 }); this.map.nav.rebuild();
    }
    const foes = this.enemies.filter((e) => !e.dead).sort((a, b) => a.pos.distanceToSquared(m.pos) - b.pos.distanceToSquared(m.pos));
    m.update(dt, { eye, line: l?.who === 'PARACETAMOL' && this.lineLeft > 0 ? { text: l.text, act: l.act, t: secsOf(l) - this.lineLeft, secs: secsOf(l), said: voiceOf(l.text)?.said } : null, threat: foes[0]?.eye() ?? null });
    if ((this.steam -= dt) <= 0 && m.pos.distanceTo(eye) < 14) { this.steam = 0.16; this.fx.particle(m.cup(new THREE.Vector3()), (Math.random() - 0.3) * 0.05, 0.16, (Math.random() - 0.5) * 0.05, STEAM, 0.045, 1.1, -0.05); }
  }

  /** How far it is to whatever the player points at. Null: nothing there but sky. */
  private metres(): number | null {
    const eye = this.player.eye(), dir = this.view.camera.getWorldDirection(new THREE.Vector3()), far = this.player.spec.far ?? 160; let best = this.map.collision.raycast(eye, dir, far)?.dist ?? Infinity;
    for (const e of this.enemies) { const h = e.dead ? null : e.hitTest(eye, dir, Math.min(best, far)); if (h) best = Math.min(best, h.dist); }
    return best < far ? best : null;
  }
  /** What a telescope does to the picture. Everything with a coarser version for far away then keeps its fine one longer. */
  private glass(on: boolean) { const u = this.view.grade.uniforms, k = on ? this.player.scoped : 0; u.uScope.value = k; u.uWide.value = this.view.camera.aspect; DETAIL.zoom = k > 0.5 ? this.player.times : 1; }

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
    if (this.isCedar()) this.hud.thunder(this.map.thunder.phase, this.map.thunder.left);
    if (this.isValley()) this.hud.ear(this.noise, this.suspected, this.enemies.some((e) => e.alert && !e.dead));
    if (this.isSea()) { const { tide } = this.map, q = p.pos; if (tide.plan === 'off' && tide.phase === 'calm') this.hud.quietLine(); else this.hud.tide(tide.phase, tide.left, !this.map.wet(q.x, q.z) || dry(this.map.collision, q, p.crouch)); }
    if (this.isMountain()) this.hud.storm(this.map.storm.phase, this.map.storm.left);
    const a = p.ammo[p.weapon]!;
    this.hud.update(dt, {
      health: p.health, stims: p.stims, mag: a.mag, magSize: p.spec.mag, reserve: p.spec.endless ? null : a.reserve, weapon: p.spec.name, drift: p.wander, belt: !!p.spec.belt, owned: p.guns.map((w) => ({ on: !!p.ammo[w], now: w === p.weapon, name: WEAPONS[w].name, mag: WEAPONS[w].belt ? null : p.ammo[w]?.mag ?? 0, reserve: WEAPONS[w].endless ? null : p.ammo[w]?.reserve ?? 0 })),
      glass: p.scoped > 0.5 ? { times: p.times, metres: this.metres(), air: p.breath.air, spent: p.breath.spent } : null, spread: p.spread, aim: p.aim, fov: this.view.camera.fov, reloading: p.reloadLeft > 0, detail: this.detail, mark, braced: p.crouch > 0.6,
    });
  }

  dispose() {
    this.gone = true; this.view.grade.uniforms.uFade.value = 0; this.glass(false); this.last?.dispose(this.view.camera); this.feat?.dispose(this.view.camera); this.scene?.dispose(); this.hud.film(false);
    free(this.player.rig, this.view.renderer); // It hangs on the camera, not in the map
    if (this.extras) free(this.extras, this.view.renderer); // Taken out of the map after loading
    this.view.camera.clear();
    this.sound.quiet(); this.sound.blocked = () => 0;
    this.hud.clear();
    disposeMap(this.map, this.view.renderer);
  }
}
