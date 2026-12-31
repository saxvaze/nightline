import * as THREE from 'three';
import { rayBox, type P3 } from '../world/Collision';
import type { Materials } from '../world/materials';
import { DUE, FRAME, glide, nextBeat, rise } from '../world/motion';
import type { Spot } from '../world/Nav';
import { clamp, damp, lerp } from '../world/random';
import type { Lamp } from '../world/LightPool';
import type { GameMap } from '../maps/GameMap';
import { CHASE, Chase, type Order } from './chase';
import { droneModel, goDark, limpAlong, spinRotors } from './drone';
import { matterOf, type Matter } from './wounds';
import { WILL, WILL_HEAVY, arriving, lengthOf, swing } from './stride';
import { Body, Carriage, Fall, GUARDS, HEAVY, PATROL, type Pose } from './figures';
import { Ears } from './hearing';
import { MARKSMAN, Marksman } from './marksman';
import { Trail } from './hunt';
import { RUNNER, STAND } from './runnerLook';
import { Torch } from './torch';

export type EnemyKind = 'guard' | 'heavy' | 'drone' | 'runner' | 'marksman';

interface Spec {
  health: number; speed: number; damage: number; accuracy: number;
  burst: [number, number]; /** Seconds between two shots, in whole sixtieths like those of the player's guns. */ gap: number; rest: [number, number]; range: [number, number]; scale: number; tracer: string;
}
const SPECS: Record<EnemyKind, Spec> = {
  guard: { health: 82, speed: 3.7, damage: 7, accuracy: 0.42, burst: [3, 5], gap: 8 / 60, rest: [0.9, 1.9], range: [7, 17], scale: 1, tracer: '#ff5a2a' },
  heavy: { health: 290, speed: 1.9, damage: 8, accuracy: 0.4, burst: [9, 14], gap: 6 / 60, rest: [1.5, 2.4], range: [5, 13], scale: 1.17, tracer: '#ff9a1a' },
  drone: { health: 46, speed: 4.8, damage: 5, accuracy: 0.38, burst: [2, 4], gap: 11 / 60, rest: [1.1, 2], range: [6, 12], scale: 1, tracer: '#ff2440' },
  // Stands on a tower and fires one shot at a time: see `marksman.ts`
  marksman: { health: 82, speed: 0, damage: MARKSMAN.harm, accuracy: 1, burst: [1, 1], gap: 1, rest: [1, 1], range: [0, 200], scale: 1, tracer: '#ff3b2a' },
  // Never fires: only health, speed and damage count
  runner: { health: 60, speed: CHASE.speed, damage: 16, accuracy: 0, burst: [0, 0], gap: 1, rest: [1, 1], range: [1, 3], scale: 1, tracer: '#ff5a14' },
};

/** What an enemy needs to know about the fight it is in. */
export interface Arena {
  map: GameMap;
  target: { eye: THREE.Vector3; pos: THREE.Vector3; speed: number; boosted: boolean; alive: boolean; /** Where the player looks. */ yaw?: number; crouch?: number };
  enemies: Enemy[];
  /** 0 in full dark, 1 in good light. */
  sight: number;
  /** How far anybody can see, in metres. `blind` while a gust hides the player: enemies then search instead of shooting. */
  view: number;
  blind: boolean;
  easy: boolean;
  /** Keeps fights fair: only a few enemies may fire at once. */
  mayFire(): boolean;
  shoot(e: Enemy, from: THREE.Vector3, hit: boolean): void;
  /** Metres the player is heard over right now. Left out where nobody goes by ear: there only sight and shots wake anybody. */
  noise?: number;
  /** Whether a marksman may take aim: never two at once. */
  maySnipe?(): boolean;
  /** A marksman has taken aim, or has lost the player. */
  sighted?(e: Enemy, on: boolean): void;
  /** Whether one more runner may raise its knife. */
  mayStrike?(): boolean;
  /** The blade has landed on the player. */
  cut?(e: Enemy): void;
  /** Something to be heard: a knife goes up, a blade meets nothing, a foot comes down, a drone hits the ground. */
  tell?(e: Enemy, what: 'raise' | 'miss' | 'step' | 'crash'): void;
}
/** Metres a second on the round, and on the way to see what that noise was. */
const STROLL = 1.25, CURIOUS = 1.9;
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** How high the middle of a crashed drone lies. */
const WRECK = 0.17;
const drones = new WeakMap<Materials, THREE.Group>();
function drone(m: Materials) { let d = drones.get(m); if (!d) drones.set(m, (d = droneModel(m))); return d.clone(); }

let next = 0;
const UP = new THREE.Vector3(0, 1, 0);

export class Enemy {
  readonly pos = new THREE.Vector3();
  readonly spec: Spec;
  health: number;
  yaw = 0;
  alert = false;
  group = '';
  dead = false;
  gone = false;
  /** Set when a loot drop has been handled. */
  looted = false;
  private body: Body | null = null;
  private carriage: Carriage | null = null;
  private fall: Fall | null = null;
  /** Ground covered on foot in this frame. */
  private step = { x: 0, z: 0 };
  /** Where on the body the last shot landed, and which way it pushed. Seen from the body. */
  private wound = { x: 0, y: 1.2 };
  private push = { x: 0, z: 1 };
  private blow = 1;
  /** A hit makes them take a step. Given to the legs in the next frame, unless there is nothing to step on. */
  private jolt: Spot | null = null;
  /** Thrown off its feet, and how fast. */
  private thrown: THREE.Vector3 | null = null;
  private machine: THREE.Group | null = null;
  private vel = new THREE.Vector3();
  private pitch = 0;
  /** How fast it turns, and the way it means to go: the body follows both a little later. */
  private spinning = 0; private will = { x: 0, z: 0 };
  /** Running from one place to the next with the gun down, instead of facing the player all the way. */
  private dashing = false;
  /** Thrown off balance by a hit, 1 to 0. */
  private reel = 0;
  /** Everybody walks at their own tempo. */
  private tempo = 0.95 + Math.random() * 0.1;
  private duck = 0;
  private wantDuck = false;
  private path: Spot[] = [];
  private think = Math.random() * 0.5;
  private rest = 0.5 + Math.random();
  private aiming = 0;
  private shots = 0;
  private gap = 0;
  private stagger = 0;
  private recoil = 0;
  private dying = 0;
  private sees = false;
  private lost = 0;
  private hover = 3;
  private orbit = Math.random() * 6.28;
  private clock = Math.random() * 10;
  private home = 0;
  private spin = Math.random() * 6;
  private tumble = 0;
  private roll = 0;
  /** The angle a crashed drone settles at, once it is down. */
  private settle: number | null = null;
  private trail = new Trail();
  /** Where it believes the player is. */
  private goal: Spot = { x: 0, z: 0 };
  private searching = false;
  /** Where it stands to look at the player it helped to kill, and how long it waits before it goes there. */
  private vigil: { at: Spot; wait: number } | null = null;
  private chase: Chase | null = null;
  private order: Order | null = null;
  private sniper: Marksman | null = null;
  /** How long somebody has stood in the open before a marksman's eyes. */
  private noticed = 0;
  /** Seconds since anything happened, the place it hides, and how long it stays up or down there. */
  private calm = 0; private nook: Spot | null = null; private beat = 0; private peeks = false;
  private steps = 0;
  private ears = new Ears();
  /** The round it walks, or null for somebody who stands where they were put. `post` is that place. */
  private round: Spot[] | null = null; private leg = 0; private pause = 0;
  private post: Spot & { yaw: number };
  /** Where a noise came from, and how long it goes on looking there. `start` is the moment of surprise before the first step. */
  private odd: (Spot & { left: number; start: number }) | null = null;
  /** Where it looks while nothing has happened yet, to the left of straight on. */
  private gaze: number | undefined;
  private light: Torch | null = null;

  constructor(readonly kind: EnemyKind, mats: Materials, x: number, y: number, z: number, yaw: number) {
    this.spec = SPECS[kind];
    this.health = this.spec.health;
    // Guards come in a few looks, so a group does not read as copies of one person.
    if (kind === 'drone') this.machine = drone(mats);
    else { const l = kind === 'heavy' ? HEAVY : kind === 'runner' ? RUNNER : GUARDS[next++ % GUARDS.length]; this.body = new Body(mats, l); this.body.root.scale.setScalar(this.spec.scale * l.tall * (0.988 + Math.random() * 0.02)); this.carriage = new Carriage(this.body, kind === 'runner' ? STAND : undefined); }
    if (kind === 'runner') this.chase = new Chase(); if (kind === 'marksman') this.sniper = new Marksman();
    this.pos.set(x, y, z); this.yaw = yaw; this.home = z; this.post = { x, z, yaw };
    if (kind === 'drone') this.hover = 2.6 + Math.random() * 1.2;
    this.draw(0);
  }

  /** The camera is there: a coarser body will do for somebody far away. */
  seenFrom(eye: THREE.Vector3) { this.body?.seenFrom(eye); }
  get object() { return (this.body?.root ?? this.machine)!; }
  /** For what lies in the way: where it treads and how fast it goes. */
  get feet() { return { x: this.pos.x, y: this.pos.y, z: this.pos.z, vx: this.vel.x, vz: this.vel.z }; }
  /** 0 suspects nothing, 1 has found the player. */
  get suspicion() { return this.alert ? 1 : this.ears.level; }
  /** The knife is up or on its way. */
  get striking() { return !this.dead && !!this.chase?.striking; }
  /** The blade is moving: the moment to draw its trail between two places of `barrel()`. */
  get slashing() { return !this.dead && this.chase?.phase === 'lunge'; }
  /** What to add to the map's lamps for somebody with a torch. */
  get lamp(): Lamp | null { return this.light?.lamp ?? null; }

  /** Walks these places in turn, over and over, with a look round at each, until something happens. */
  patrol(route: Spot[]) { this.round = route.length ? route : null; this.leg = 0; this.pause = Math.random(); this.path = []; }
  /** Gives it a light under the gun. Add `lamp` to the map's lamps to let it shine on things. */
  carryTorch() { if (this.body && !this.chase && !this.light) this.light = new Torch(this.body.bones.gun); return this.lamp; }

  /** Share of full height left while ducking, times size. */
  get tall() { if (this.chase) return this.face().y / 1.67; return (1 - this.duck * 0.33) * this.spec.scale; }
  /** A runner bends so far forward that only its bones know where the head is. Middle of the head, above the feet, and how far it is from them. */
  private face() { const { head } = this.body!.bones, k = this.body!.root.scale.x, v = new THREE.Vector3(0, 0.1, 0).applyQuaternion(head.quaternion).add(head.position).multiplyScalar(k), c = Math.cos(this.yaw), s = Math.sin(this.yaw); return { x: v.x * c + v.z * s, y: v.y, z: v.z * c - v.x * s }; }
  eye() { if (this.chase) { const f = this.face(); return new THREE.Vector3(this.pos.x + f.x, this.pos.y + f.y, this.pos.z + f.z); } return this.kind === 'drone' ? this.pos.clone() : new THREE.Vector3(this.pos.x, this.pos.y + 1.6 * this.tall, this.pos.z); }
  /** Where shots are judged from: chest height, so cover protects the player as it looks. The drawn gun is higher, see `barrel`. */
  muzzle() {
    const s = this.kind === 'drone' ? new THREE.Vector3(0, -0.17, -0.35) : new THREE.Vector3(0.03, 1.2 * this.tall / this.spec.scale, -0.9);
    return s.multiplyScalar(this.spec.scale).applyAxisAngle(UP, this.yaw).add(this.pos);
  }
  /** Where the flash and the beam start: the end of the gun in its hands. */
  barrel() { return this.body ? this.body.tip().multiplyScalar(this.body.root.scale.x).applyAxisAngle(UP, this.yaw).add(this.pos) : this.muzzle(); }

  hitTest(o: P3, d: P3, max: number): { dist: number; head: boolean } | null {
    if (this.dead) return null;
    const p = this.pos, box = (r: number, y0: number, y1: number) => rayBox(o, d, { minX: p.x - r, maxX: p.x + r, minY: p.y + y0, maxY: p.y + y1, minZ: p.z - r, maxZ: p.z + r }, max);
    if (this.kind === 'drone') { const h = box(0.36, -0.25, 0.22); return h && { dist: h.dist, head: false }; }
    if (this.chase) {
      const f = this.face(), at = (k: number, r: number, y0: number, y1: number) => rayBox(o, d, { minX: p.x + f.x * k - r, maxX: p.x + f.x * k + r, minY: p.y + y0, maxY: p.y + y1, minZ: p.z + f.z * k - r, maxZ: p.z + f.z * k + r }, max), neck = f.y - 0.17;
      return this.nearest(o, d, at(1, 0.155, neck, f.y + 0.17), at(0.6, 0.26, Math.min(0.72, neck - 0.3), neck), at(0.1, 0.24, 0, Math.min(0.72, neck - 0.3)));
    }
    const t = this.tall, head = box(0.155 * this.spec.scale, 1.5 * t, 1.84 * t), body = box(0.29 * this.spec.scale, 0.72 * t, 1.5 * t), legs = box(0.24 * this.spec.scale, 0, 0.72 * t);
    return this.nearest(o, d, head, body, legs);
  }
  private nearest(o: P3, d: P3, head: { dist: number } | null, body: { dist: number } | null, legs: { dist: number } | null): { dist: number; head: boolean } | null {
    const p = this.pos;
    const lower = !body ? legs : !legs ? body : body.dist < legs.dist ? body : legs;
    const first = head && (!lower || head.dist <= lower.dist + 0.05) ? head : lower;
    if (first) { const x = o.x + d.x * first.dist - p.x, z = o.z + d.z * first.dist - p.z; this.wound = { x: (x * Math.cos(this.yaw) - z * Math.sin(this.yaw)) / this.spec.scale, y: (o.y + d.y * first.dist - p.y) / this.spec.scale }; }
    if (head && first === head) return { dist: head.dist, head: true };
    return lower && { dist: lower.dist, head: false };
  }

  /** 0 to 1 while a marksman takes aim, for the line and the glint. */
  get sighting() { return !this.dead && this.sniper?.phase === 'aim' ? this.sniper.share : 0; }
  /** Everybody heard that shot. */
  alarm() { if (this.dead) return; this.alert = true; this.calm = 0; }

  /** Metres a second. */
  get pace() { return this.vel.length(); }
  /** A drone that has taken a hit and still flies. */
  get hurt() { return this.kind === 'drone' && !this.dead && this.health < this.spec.health * 0.66; }

  /** A shot along this line has hit: it leaves its mark. `power` is counted in pistol shots. Gives what it landed on. */
  struck(o: THREE.Vector3, d: THREE.Vector3, power: number, tint: string): Matter {
    if (!this.body) return 'metal';
    const hit = this.body.struck(o, d, clamp(0.042 + 0.014 * power, 0.046, 0.085), tint); return hit ? matterOf(hit.rough) : 'plate';
  }

  damage(amount: number, from: P3): boolean {
    if (this.dead) return false;
    this.health -= amount; this.alert = true; this.lost = this.calm = 0; this.sniper?.duck(); this.trail.hear(from, 2);
    if (this.chase) this.chase.hit(amount); else if (amount > 24 && this.kind !== 'heavy') { this.stagger = Math.max(this.stagger, 0.28); this.reel = 1; }
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, d = Math.hypot(dx, dz) || 1, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.push = { x: (dx * c - dz * s) / d, z: (dx * s + dz * c) / d }; this.blow = clamp(0.45 + amount / 45, 0.5, 1.6); this.carriage?.struck(this.push.x, this.push.z, this.wound, this.blow);
    if (!this.chase && this.kind !== 'drone') { const k = this.kind === 'heavy' ? 0.35 : 1.7 * Math.min(1.2, this.blow); this.jolt = { x: (dx / d) * k, z: (dz / d) * k }; }
    if (this.health > 0) return false;
    this.dead = true;
    return true;
  }

  /** The last shot was one to remember: it lifts the body and throws it back. `hard` is 1 for a bullet, up to 2 for a great blast. */
  fling(d: P3, hard = 1) {
    const l = Math.hypot(d.x, d.z) || 1, k = (this.kind === 'heavy' ? 0.7 : 1) * hard; this.thrown = new THREE.Vector3((d.x / l) * 3.8 * k, 2.7 * k, (d.z / l) * 3.8 * k);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.push = { x: (d.x * c - d.z * s) / l, z: (d.x * s + d.z * c) / l }; this.wound = { x: Math.random() < 0.5 ? -0.05 : 0.05, y: 1.66 }; this.blow = 1.5;
  }
  /** The middle of the body, wherever it has fallen. */
  middle() { return this.body ? this.body.bones.hips.position.clone().multiplyScalar(this.body.root.scale.x).applyAxisAngle(UP, this.yaw).add(this.pos) : this.pos.clone(); }

  /** Somebody fired out of sight. Only matters while searching. */
  hear(from: P3) { this.trail.hear(from, Math.hypot(from.x - this.pos.x, from.z - this.pos.z)); }

  /** The player is down: walk over and look. */
  visit(at: Spot, wait: number) { this.vigil = { at, wait }; this.path = []; }

  /** A jolt of the train knocks them about as well. */
  shove(power: number) { if (this.chase) this.chase.hit(99); else if (this.kind !== 'drone') this.stagger = Math.max(this.stagger, 0.35 + power * 0.35); }

  /** Water is coming: run there with the gun down, and stay behind it for so many seconds. */
  private haven: { at: Spot; left: number; low: boolean; asked: boolean } | null = null;
  takeCover(at: Spot, secs: number, low = false) { if (this.dead || this.kind === 'drone') return; this.haven = { at, left: secs, low, asked: false }; this.shots = this.aiming = 0; }
  get sheltering() { return !this.dead && this.haven !== null; }
  /** How far it is down behind something, 0 to 1. */
  get low() { return this.duck; }
  /** Out of the fight until the water is gone. */
  private shelter(dt: number, a: Arena) {
    const h = this.haven!; if (!h.asked) { h.asked = true; this.path = a.map.nav.find(this.pos.x, this.pos.z, h.at.x, h.at.z); this.wantDuck = false; }
    const p = this.path[0], there = !p && Math.hypot(h.at.x - this.pos.x, h.at.z - this.pos.z) < 1.2, want = p ? Math.atan2(this.pos.x - p.x, this.pos.z - p.z) : Math.PI / 2;
    this.dashing = !!p; this.wantDuck = there && h.low; this.turn(turnTo(this.yaw, want), 6, dt); this.pitch = damp(this.pitch, 0, 6, dt);
    if ((h.left -= dt) <= 0) { this.haven = null; this.wantDuck = this.dashing = false; this.path = []; }
  }

  update(dt: number, a: Arena) {
    this.clock += dt;
    if (this.gone) { this.body?.dispose(); return; }
    if (this.dead) {
      this.dying += dt;
      if (this.kind === 'drone') {
        this.vel.y -= 14 * dt;
        const b = a.map.nav.bounds, over = this.pos.x > b.minX && this.pos.x < b.maxX && a.map.collision.onGround(this.pos.x, this.pos.z);
        this.pos.y = Math.max(over ? WRECK : -90, this.pos.y + this.vel.y * dt);
        // It lands on its skids or on its back, whichever is nearer.
        if (over && this.settle === null && this.pos.y <= WRECK) { this.settle = Math.round(this.tumble / Math.PI) * Math.PI + 0.16; a.tell?.(this, 'crash'); }
      }
      this.gone = this.dying > 9; if (this.gone) this.body?.dispose();
      this.draw(dt, a); this.light?.update(dt, a.map.collision, false, true);
      return;
    }
    const t = a.target, eye = this.eye();
    const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
    this.think -= dt;
    if (this.think <= 0) {
      this.think = 0.22 + Math.random() * 0.12;
      const saw = this.sees;
      this.sees = t.alive && dist < a.view && a.map.collision.clear(eye, t.eye);
      if (this.sees) { this.trail.see(t.pos); if (a.blind && !saw) this.rest = Math.max(this.rest, 0.45); } else if (this.alert && !this.trail.at) this.trail.hear(t.pos, 14);
      if (!this.alert && this.sees) {
        const facing = -Math.sin(this.yaw) * dx - Math.cos(this.yaw) * dz;
        if (dist < 6 || (dist < Math.min(30, a.map.reach ?? 30) * lerp(0.5, 1, a.sight) && facing / dist > 0.35)) this.alert = true;
      }
      if (this.alert) for (const e of a.enemies) if (!e.alert && e.group === this.group && e.pos.distanceTo(this.pos) < 24) e.alert = true;
      this.lost = this.sees ? 0 : this.lost + 0.28;
    }
    if (this.haven) this.gaze = undefined; else if (!this.alert) this.wait(dt, a, dist); else if (this.gaze !== undefined) { this.gaze = undefined; this.odd = null; this.path = []; }
    this.stagger = Math.max(0, this.stagger - dt); this.reel = damp(this.reel, 0, 3.2, dt); if (this.reel < 0.01) this.reel = 0;
    this.recoil = damp(this.recoil, 0, 12, dt);
    this.searching = this.alert && t.alive && a.blind && !this.sees;
    this.goal = this.searching ? this.trail.at ?? this.pos : t.pos;
    this.order = null; if (this.chase && (this.searching || !this.alert || !t.alive)) this.chase.reset();
    if (this.haven) this.shelter(dt, a);
    else if (this.searching) this.search(dt, a);
    else if (this.chase && this.alert && t.alive) this.hunt(dt, a);
    else if (this.alert && t.alive) {
      const want = Math.atan2(-dx, -dz);
      let diff = ((want - this.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      if (!this.sees && this.path.length) { const p = this.path[0]; diff = Math.atan2(Math.sin(Math.atan2(this.pos.x - p.x, this.pos.z - p.z) - this.yaw), Math.cos(Math.atan2(this.pos.x - p.x, this.pos.z - p.z) - this.yaw)); }
      // Nothing to shoot at for a while and some way to go: turn into the run, eyes on the player. In time for the next burst they face them again
      const left = this.path.length ? lengthOf(this.pos.x, this.pos.z, this.path, 4) : 0;
      this.dashing = this.kind === 'guard' && !this.busy && this.stagger <= 0 && dist > 7 && left > (this.dashing ? 1.3 : 2.6) && (!!this.nook || this.rest > (this.dashing ? 0.42 : 0.75));
      if (this.dashing) { const p = this.path[0]; diff = turnTo(this.yaw, Math.atan2(this.pos.x - p.x, this.pos.z - p.z)); }
      this.turn(diff, 5.4, dt);
      this.pitch = damp(this.pitch, Math.atan2(t.eye.y - 0.25 - eye.y, dist), 8, dt);
      if (this.sniper) this.snipe(dt, a); else if (a.map.afar && this.kind !== 'drone' && dist > (a.map.reach ?? 40) + (this.nook ? 0 : 5)) this.cower(dt, a); else { this.nook = null; this.fight(dt, a, dist); }
    } else if (this.alert && !t.alive) this.standDown(dt, a, dist);
    if (this.kind === 'drone') this.fly(dt, a, dist); else this.walkOn(dt, a);
    this.draw(dt); this.light?.update(dt, a.map.collision, this.alert, false);
    if (this.chase && this.carriage!.steps !== this.steps) { this.steps = this.carriage!.steps; if (Math.hypot(this.vel.x, this.vel.z) > 2) a.tell?.(this, 'step'); }
  }

  /** Turns by `by`, no faster than `most`, starting and ending gently. */
  private turn(by: number, most: number, dt: number) { this.spinning = swing(this.spinning, by, this.kind === 'heavy' ? most * 0.7 : most, dt); this.yaw += this.spinning * dt; }

  /** Nothing has happened yet: on the round or at the post, with open ears. */
  private wait(dt: number, a: Arena, dist: number) {
    if (this.sniper) this.watch(dt, a);
    if (a.noise === undefined && !this.round && !a.map.afar) return;
    if (a.noise !== undefined && a.target.alive) {
      const said = this.ears.update(dt, dist, a.noise, !!this.odd);
      if (said === 'alert') { this.trail.see(a.target.pos); this.alert = true; this.gaze = undefined; this.odd = null; this.path = []; return; }
      if (said === 'look') { this.trail.hear(a.target.pos, dist * 0.4); this.odd = { ...this.trail.at!, left: 2.8, start: 0.5 + Math.random() * 0.2 }; this.path = []; }
    }
    const { nav } = a.map, o = this.odd, goal = o ?? this.round?.[this.leg % this.round.length] ?? this.post; let want = this.yaw, sweep = 0;
    if (this.path.length) { const p = this.path[0]; want = Math.atan2(this.pos.x - p.x, this.pos.z - p.z); sweep = o ? 0.12 * Math.sin(this.clock * 2) : 0.38 * Math.sin(this.clock * 0.8); }
    else if (o) {
      const there = Math.hypot(o.x - this.pos.x, o.z - this.pos.z) < 1.5;
      if (o.start > 0) { o.start -= dt; want = Math.atan2(this.pos.x - o.x, this.pos.z - o.z); if (o.start <= 0 && !there) { this.path = nav.find(this.pos.x, this.pos.z, o.x, o.z); if (!this.path.length) o.left = 1.5; } }
      else { sweep = 1.05 * Math.sin(this.clock * 1.6); if ((o.left -= dt) <= 0) { this.odd = null; this.pause = 0; } }
    } else if (Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) > 0.9) {
      if ((this.pause -= dt) <= 0) { this.path = nav.find(this.pos.x, this.pos.z, goal.x, goal.z); this.pause = this.path.length ? 1.4 + Math.random() * 2 : 2; if (!this.path.length) this.leg++; }
      else sweep = 0.9 * Math.sin(this.clock * 1.15);
    } else if (this.round && this.round.length > 1) this.leg++;
    else { want = this.post.yaw; sweep = 0.7 * Math.sin(this.clock * 0.6) * Math.max(0, Math.sin(this.clock * 0.23)); }
    this.turn(turnTo(this.yaw, want), 3, dt); this.gaze = sweep;
  }

  /** The runner goes for the player. */
  private hunt(dt: number, a: Arena) {
    this.path = []; const o = (this.order = this.chase!.update(dt, { map: a.map, easy: a.easy, pos: this.pos, yaw: this.yaw, sees: this.sees, target: a.target, mayStrike: () => a.mayStrike?.() ?? true }));
    if (o.face !== null) this.yaw += clamp(turnTo(this.yaw, o.face), -o.turn * dt, o.turn * dt);
    if (o.said === 'cut') a.cut?.(this); else if (o.said) a.tell?.(this, o.said);
  }

  /** Lost in a gust: hold fire, go to where the player was, then look around there. */
  private search(dt: number, a: Arena) {
    this.shots = this.aiming = 0; this.wantDuck = false; this.pitch = damp(this.pitch, 0, 6, dt);
    const p = this.path[0], want = p ? Math.atan2(this.pos.x - p.x, this.pos.z - p.z) : this.yaw + Math.sin(this.clock * 1.3) * 0.9;
    this.turn(turnTo(this.yaw, want), 3, dt);
    if (this.path.length || (this.rest -= dt) > 0 || this.kind === 'drone') return;
    this.rest = 0.5 + Math.random() * 0.9;
    const s = this.trail.next(); this.path = a.map.nav.find(this.pos.x, this.pos.z, s.x, s.z);
  }

  /** Nobody left to shoot at: guns down, eyes on the body. */
  private standDown(dt: number, a: Arena, dist: number) {
    this.shots = this.aiming = 0; this.wantDuck = false; if (!this.vigil) this.path = [];
    this.pitch = damp(this.pitch, -Math.atan2(0.9, Math.max(1.5, dist)), 3, dt);
    const v = this.vigil; if (v && (v.wait -= dt) <= 0 && v.wait > -90) { v.wait = -99; this.path = a.map.nav.find(this.pos.x, this.pos.z, v.at.x, v.at.z); }
    const p = this.path[0] ?? a.target.pos, want = Math.atan2(this.pos.x - p.x, this.pos.z - p.z); this.turn(turnTo(this.yaw, want), 2.4, dt);
  }

  /** On its tower, nothing has happened yet. Somebody who strolls about in the open does not go unseen for ever. */
  private watch(dt: number, a: Arena) {
    const t = a.target; this.noticed = this.sees && (t.crouch ?? 0) < 0.5 ? this.noticed + dt * (t.speed > 5 ? 2.4 : 1) : Math.max(0, this.noticed - dt * 0.6);
    if (this.noticed > MARKSMAN.notice * (a.easy ? 1.6 : 1)) { this.alert = true; this.calm = 0; }
  }
  /** Looks for the player, takes aim for all to see, fires, ducks. */
  private snipe(dt: number, a: Arena) {
    const s = this.sniper!, t = a.target; this.path = [];
    if (s.phase === 'aim' && this.think > 0.05) this.think = 0.05; // It looks more often now, so ducking helps at once
    const said = s.update(dt, { sees: this.sees && this.duck < 0.3, alive: t.alive, moving: clamp(t.speed / 6, 0, 1), easy: a.easy, free: a.maySnipe?.() ?? true });
    if (said === 'aim') a.sighted?.(this, true); else if (said) a.sighted?.(this, false);
    if (said === 'fire') { this.recoil = 1; a.shoot(this, this.eye(), Math.random() < s.odds({ sees: true, alive: true, moving: clamp(t.speed / 6, 0, 1), easy: a.easy, free: true })); }
    this.wantDuck = s.low; if (this.sees) this.calm = 0; else if ((this.calm += dt) > 40) { this.alert = false; this.noticed = 0; this.wantDuck = false; }
  }

  /** Shot at from further than it can shoot: behind something, and a look over the top now and then. After a while it believes it is over. */
  private cower(dt: number, a: Arena) {
    this.shots = this.aiming = 0; if ((this.calm += dt) > 24) { this.alert = this.wantDuck = false; this.nook = null; this.path = []; this.pause = 0; return; }
    if (this.stagger > 0) return;
    if (!this.nook) {
      const { nav, collision } = a.map, eye = a.target.eye; let best: Spot = { x: this.pos.x, z: this.pos.z }, most = -Infinity;
      for (let i = 0; i < 16; i++) {
        const ang = Math.random() * 6.28, r = i ? 1 + Math.random() * 12 : 0, x = this.pos.x + Math.cos(ang) * r, z = this.pos.z + Math.sin(ang) * r; if (!nav.isFree(x, z)) continue;
        const y = collision.under(x, z); let s = -r * 0.22; if (!collision.clear(eye, { x, y: y + 0.6, z })) s += 5; if (collision.clear(eye, { x, y: y + 1.6, z })) s += 1.6;
        for (const e of a.enemies) if (e !== this && !e.dead && Math.hypot((e.nook?.x ?? e.pos.x) - x, (e.nook?.z ?? e.pos.z) - z) < 1.8) s -= 5;
        if (s > most) { most = s; best = { x, z }; }
      }
      this.nook = best; this.path = nav.find(this.pos.x, this.pos.z, best.x, best.z); this.wantDuck = this.peeks = false; this.beat = 1.6 + Math.random() * 1.6; return;
    }
    if (this.path.length) return;
    this.wantDuck = !this.peeks; if ((this.beat -= dt) > 0) return;
    this.peeks = !this.peeks; this.beat = this.peeks ? 1.5 + Math.random() * 1.2 : 2 + Math.random() * 2; if (!this.peeks && Math.random() < 0.3) this.nook = null;
  }

  private fight(dt: number, a: Arena, dist: number) {
    if (this.stagger > 0) { this.aiming = 0; this.shots = 0; return; }
    if (this.shots > 0) {
      this.gap -= dt;
      if (this.gap <= DUE) {
        this.gap = nextBeat(this.gap, this.spec.gap, dt); this.shots--; this.recoil = 1;
        const moving = clamp(a.target.speed / 7, 0, 1);
        const odds = (a.map.theirAim ?? 1) * this.spec.accuracy * clamp(1.12 - dist / 42, 0.15, 1) * lerp(1, 0.55, moving) * (a.target.boosted ? 0.25 : 1) * lerp(0.42, 1, a.sight) * (a.easy ? 0.55 : 1);
        a.shoot(this, this.muzzle(), Math.random() < odds);
        if (!this.shots) { this.rest = lerp(...this.spec.rest, Math.random()) * (a.easy ? 1.4 : 1); this.wantDuck = this.kind === 'guard' && Math.random() < 0.55; if (Math.random() < 0.55) this.path = []; }
      }
      return;
    }
    if (this.aiming > 0) {
      this.aiming -= dt;
      if (this.aiming <= 0) { const [lo, hi] = this.spec.burst; this.shots = lo + Math.floor(Math.random() * (hi - lo + 1)); this.gap = FRAME + this.aiming; }
      return;
    }
    this.rest -= dt;
    if (this.rest <= 0) { this.wantDuck = false; if (this.sees && this.duck < 0.2 && dist < (a.map.reach ?? 99) && a.mayFire()) this.aiming = 0.38; }
    if (this.kind !== 'drone' && !this.path.length) this.choose(a, dist);
  }

  /** True while firing or about to. */
  get busy() { return this.shots > 0 || this.aiming > 0; }

  /** Picks somewhere useful to stand: in view, at a good distance, near low cover, away from friends. */
  private choose(a: Arena, dist: number) {
    const { nav, collision } = a.map, [near, far] = this.spec.range, t = a.target;
    if (this.sees && dist > near && dist < far && Math.random() < 0.6) { this.path = []; this.think = Math.max(this.think, 0.3); return; }
    if (!this.sees && this.lost > 2.5) { this.path = nav.find(this.pos.x, this.pos.z, t.pos.x, t.pos.z); return; }
    let best: Spot | null = null, bestScore = -Infinity;
    for (let i = 0; i < 12; i++) {
      const ang = Math.random() * 6.28, r = i < 6 ? 2 + Math.random() * 7 : near + Math.random() * (far - near);
      const c = i < 6 ? this.pos : t.pos, x = c.x + Math.cos(ang) * r, z = c.z + Math.sin(ang) * r;
      if (!nav.isFree(x, z)) continue;
      const d = Math.hypot(x - t.pos.x, z - t.pos.z);
      let s = -Math.abs(d - (near + far) / 2) * 0.35 - Math.hypot(x - this.pos.x, z - this.pos.z) * 0.18;
      if (collision.clear({ x, y: this.pos.y + 1.6, z }, t.eye)) s += 5;
      if (!collision.clear({ x, y: this.pos.y + 0.6, z }, { x: t.eye.x, y: this.pos.y + 0.6, z: t.eye.z })) s += 2.5;
      for (const e of a.enemies) if (e !== this && !e.dead && Math.hypot(e.pos.x - x, e.pos.z - z) < 2.4) s -= 4;
      if (s > bestScore) { bestScore = s; best = { x, z }; }
    }
    if (best) this.path = nav.find(this.pos.x, this.pos.z, best.x, best.z);
  }

  private walkOn(dt: number, a: Arena) {
    let wx = 0, wz = 0;
    if (this.path.length && this.stagger <= 0 && this.duck < 0.4) {
      const p = this.path[0], dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < (this.path.length > 1 ? 0.5 : 0.3)) this.path.shift();
      else { const s = this.haven ? this.spec.speed * 1.15 * this.tempo : !this.alert ? (this.odd ? CURIOUS : STROLL) : this.spec.speed * (this.busy ? 0.35 : this.vigil ? 0.42 : this.searching ? 0.6 : 1) * this.tempo * arriving(lengthOf(this.pos.x, this.pos.z, this.path, 2)); wx = (dx / d) * s; wz = (dz / d) * s; }
    }
    if (this.order) { wx = this.order.x; wz = this.order.z; }
    for (const e of a.enemies) {
      if (e === this || e.dead || e.kind === 'drone') continue;
      const dx = this.pos.x - e.pos.x, dz = this.pos.z - e.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.95 && d > 0.01) { wx += (dx / d) * 1.6; wz += (dz / d) * 1.6; }
    }
    // The will turns first and the body follows, so nobody is at full speed at once. A runner has its own numbers
    if (this.order) this.will = { x: wx, z: wz }; else { const k = this.kind === 'heavy' ? WILL_HEAVY : WILL; this.will.x = damp(this.will.x, wx, k, dt); this.will.z = damp(this.will.z, wz, k, dt); wx = this.will.x; wz = this.will.z; }
    if (this.jolt) { const { x, z } = this.jolt; this.jolt = null; if (a.map.collision.onGround(this.pos.x + x * 0.4, this.pos.z + z * 0.4, 0.3)) { this.vel.x += x; this.vel.z += z; } }
    const grip = this.order?.grip ?? (this.stagger > 0 ? 6 : 9), wayX = glide(this.vel.x, wx, grip, dt), wayZ = glide(this.vel.z, wz, grip, dt), wayY = rise(this.vel.y, 14, dt); this.vel.x = damp(this.vel.x, wx, grip, dt); this.vel.z = damp(this.vel.z, wz, grip, dt); this.vel.y -= 14 * dt;
    const { x, z } = this.pos, r = a.map.collision.move(this.pos, wayX, wayY, wayZ, 0.34, 1.75);
    if (r.grounded) this.vel.y = -0.5;
    if (this.chase && a.target.alive) this.keepOff(a);
    this.step.x = this.pos.x - x; this.step.z = this.pos.z - z;
    // Off the edge of a roof: gone, so that no fight waits for somebody lying in the street.
    if (this.pos.y < a.map.collision.level - 12) { this.dead = this.gone = true; }
    // Pushed off the way and now running into a wall: plan again. What counts is how far they got, not how fast they want to go
    if (r.hitWall && this.path.length && this.duck < 0.4 && Math.hypot(this.step.x, this.step.z) < 0.25 * dt && Math.random() < dt * 3) this.path = [];
    this.duck = damp(this.duck, this.wantDuck ? 1 : 0, 9, dt);
    if (this.duck < 0.01) this.duck = 0;
  }

  /** A runner comes close, but never stands inside the player. */
  private keepOff(a: Arena) {
    const t = a.target.pos, dx = this.pos.x - t.x, dz = this.pos.z - t.z, d = Math.hypot(dx, dz), gap = CHASE.body - d; if (gap <= 0 || Math.abs(t.y - this.pos.y) > 1.7) return;
    const nx = d > 0.01 ? dx / d : Math.sin(this.yaw), nz = d > 0.01 ? dz / d : Math.cos(this.yaw); a.map.collision.move(this.pos, nx * gap, 0, nz * gap, 0.34, 1.75);
    const v = this.vel.x * nx + this.vel.z * nz; if (v < 0) { this.vel.x -= nx * v; this.vel.z -= nz * v; }
  }

  /** A drone that comes through a door flies here first, low enough to pass under it. */
  lead: { x: number; z: number } | null = null;
  private fly(dt: number, a: Arena, dist: number) {
    const t = a.target;
    let wx = 0, wz = 0, y = this.hover;
    if (this.lead) {
      const gx = this.lead.x - this.pos.x, gz = this.lead.z - this.pos.z, d = Math.hypot(gx, gz) || 1; if (d < 1) this.lead = null;
      wx = (gx / d) * this.spec.speed; wz = (gz / d) * this.spec.speed; y = 2.4;
    } else if (this.alert) {
      this.orbit += dt * (t.alive ? 0.45 : 0.2);
      const [near, far] = this.spec.range, r = t.alive ? (near + far) / 2 : 4.2;
      const b = a.map.nav.bounds, train = b.maxX - b.minX < 10;
      // Beside a train they stay with their own carriage, so none can hide along a windowless wall.
      const tz = this.goal.z + Math.sin(this.orbit) * r, gz = (train ? clamp(tz, this.home - 7, this.home + 7) : tz) - this.pos.z;
      const gx = this.goal.x + Math.cos(this.orbit) * (train ? r * 0.6 : r) - this.pos.x, d = Math.hypot(gx, gz) || 1;
      const s = Math.min(this.spec.speed, d) * (this.busy || !t.alive ? 0.3 : 1);
      wx = (gx / d) * s; wz = (gz / d) * s; y += dist > 20 ? 1 : 0;
    }
    this.vel.x = damp(this.vel.x, wx, 2.4, dt); this.vel.z = damp(this.vel.z, wz, 2.4, dt);
    const next = this.pos.clone().addScaledVector(this.vel, dt);
    const blocked = !a.map.collision.clear(this.pos, { x: next.x + Math.sign(this.vel.x) * 0.5, y: this.pos.y, z: next.z + Math.sign(this.vel.z) * 0.5 });
    if (blocked) { this.orbit += Math.PI * 0.6; this.vel.x *= -0.4; this.vel.z *= -0.4; } else { this.pos.x = next.x; this.pos.z = next.z; }
    this.pos.y = damp(this.pos.y, y + Math.sin(this.clock * 1.8) * 0.16, 2.5, dt);
  }

  private draw(dt: number, a?: Arena) {
    const root = this.object; this.body?.wounds.cool(dt);
    root.position.copy(this.pos); root.rotation.set(0, this.yaw, 0, 'YXZ');
    if (this.machine) this.drawDrone(dt, this.machine);
    else if (!this.dead) this.carriage!.update(dt, { pos: this.pos, yaw: this.yaw, step: this.step, mood: this.busy || (this.alert && this.sees && !this.dashing) ? 'aim' : this.searching ? 'search' : this.alert ? 'ready' : 'ease', pitch: this.pitch, duck: this.duck, recoil: this.recoil, act: this.own(), quick: this.order?.quick, look: this.chase && this.order ? 0 : this.gaze, reel: this.reel, dash: this.dashing, eyes: this.dashing ? clamp(turnTo(this.yaw, Math.atan2(this.pos.x - this.goal.x, this.pos.z - this.goal.z)), -1.15, 1.15) : 0 });
    else if (a) this.collapse(dt, a, root);
    if (this.dead) root.visible = !this.gone;
  }

  /** Poses that are not the usual ones: the runner's, and that of somebody on their round. */
  private own(): Pose | undefined { return this.chase ? this.order?.pose ?? STAND : this.gaze !== undefined && this.kind === 'guard' ? PATROL : undefined; }

  /** Dead: the body falls by itself, then sinks away before it is removed. */
  private collapse(dt: number, a: Arena, root: THREE.Object3D) {
    const k = root.scale.x, c = Math.cos(this.yaw), s = Math.sin(this.yaw), world = (p: P3) => ({ x: this.pos.x + (p.x * c + p.z * s) * k, y: this.pos.y + p.y * k, z: this.pos.z + (p.z * c - p.x * s) * k });
    const v = this.thrown ?? this.vel, { collision } = a.map;
    this.fall ??= new Fall(this.body!, { x: v.x * c - v.z * s, y: this.thrown?.y, z: v.x * s + v.z * c }, this.push, this.wound, this.blow, !!this.thrown);
    // Whoever is thrown may land on something else than the ground they stood on, or on nothing at all
    this.fall.update(dt, (p, q) => collision.clear(world(p), world(q)), this.thrown ? (p) => { const w = world(p), h = collision.raycast({ x: w.x, y: w.y + 0.3, z: w.z }, { x: 0, y: -1, z: 0 }, 40); return ((h ? w.y + 0.3 - h.dist : -60) - this.pos.y) / k; } : undefined);
    root.position.y -= Math.max(0, this.dying - 7) * 0.3;
  }

  private drawDrone(dt: number, root: THREE.Group) {
    const frame = root.children[0] as THREE.Group, c = Math.cos(this.yaw), s = Math.sin(this.yaw), [solid, rotors] = frame.children as [THREE.Mesh, THREE.InstancedMesh];
    if (!this.dead) { this.tumble = this.pitch * 0.7 + (this.vel.x * s + this.vel.z * c) * 0.06; this.roll = -(this.vel.x * c - this.vel.z * s) * 0.07; }
    else if (this.settle === null) { this.tumble += dt * 5; this.roll = damp(this.roll, 1, 6, dt); }
    else { this.tumble = damp(this.tumble, this.settle, 14, dt); this.roll = damp(this.roll, 0.12, 14, dt); }
    if (this.dead) goDark(solid); else if (this.hurt) limpAlong(solid);
    frame.rotation.set(this.tumble, 0, this.roll + (this.hurt ? 0.1 * Math.sin(this.clock * 19) * Math.sin(this.clock * 4.3) : 0)); // One rotor drags: it shudders
    this.spin += dt * 44 * (this.dead ? Math.max(0, 1 - this.dying / 1.6) : 1);
    spinRotors(rotors, this.spin, this.hurt);
  }
}
