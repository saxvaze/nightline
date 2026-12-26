import * as THREE from 'three';
import { rayBox, type P3 } from '../world/Collision';
import type { Materials } from '../world/materials';
import type { Spot } from '../world/Nav';
import { clamp, damp, lerp } from '../world/random';
import type { GameMap } from '../maps/GameMap';
import { droneModel, goDark, spinRotors } from './drone';
import { Body, Carriage, Fall, GUARDS, HEAVY } from './figures';
import { Trail } from './hunt';

export type EnemyKind = 'guard' | 'heavy' | 'drone';

interface Spec {
  health: number; speed: number; damage: number; accuracy: number;
  burst: [number, number]; gap: number; rest: [number, number]; range: [number, number]; scale: number; tracer: string;
}
const SPECS: Record<EnemyKind, Spec> = {
  guard: { health: 82, speed: 3.7, damage: 7, accuracy: 0.42, burst: [3, 5], gap: 0.12, rest: [0.9, 1.9], range: [7, 17], scale: 1, tracer: '#ff5a2a' },
  heavy: { health: 290, speed: 1.9, damage: 8, accuracy: 0.4, burst: [9, 14], gap: 0.095, rest: [1.5, 2.4], range: [5, 13], scale: 1.17, tracer: '#ff9a1a' },
  drone: { health: 46, speed: 4.8, damage: 5, accuracy: 0.38, burst: [2, 4], gap: 0.17, rest: [1.1, 2], range: [6, 12], scale: 1, tracer: '#ff2440' },
};

/** What an enemy needs to know about the fight it is in. */
export interface Arena {
  map: GameMap;
  target: { eye: THREE.Vector3; pos: THREE.Vector3; speed: number; boosted: boolean; alive: boolean };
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
}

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
  /** Thrown off its feet, and how fast. */
  private thrown: THREE.Vector3 | null = null;
  private machine: THREE.Group | null = null;
  private vel = new THREE.Vector3();
  private pitch = 0;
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

  constructor(readonly kind: EnemyKind, mats: Materials, x: number, y: number, z: number, yaw: number) {
    this.spec = SPECS[kind];
    this.health = this.spec.health;
    // Guards come in a few looks, so a group does not read as copies of one person.
    if (kind === 'drone') this.machine = drone(mats);
    else { const l = kind === 'heavy' ? HEAVY : GUARDS[next++ % GUARDS.length]; this.body = new Body(mats, l); this.body.root.scale.setScalar(this.spec.scale * l.tall * (0.988 + Math.random() * 0.02)); this.carriage = new Carriage(this.body); }
    this.pos.set(x, y, z); this.yaw = yaw; this.home = z;
    if (kind === 'drone') this.hover = 2.6 + Math.random() * 1.2;
    this.draw(0);
  }

  get object() { return (this.body?.root ?? this.machine)!; }
  /** Share of full height left while ducking, times size. */
  get tall() { return (1 - this.duck * 0.33) * this.spec.scale; }
  eye() { return this.kind === 'drone' ? this.pos.clone() : new THREE.Vector3(this.pos.x, this.pos.y + 1.6 * this.tall, this.pos.z); }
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
    const t = this.tall, head = box(0.155 * this.spec.scale, 1.5 * t, 1.84 * t), body = box(0.29 * this.spec.scale, 0.72 * t, 1.5 * t), legs = box(0.24 * this.spec.scale, 0, 0.72 * t);
    const lower = !body ? legs : !legs ? body : body.dist < legs.dist ? body : legs;
    const first = head && (!lower || head.dist <= lower.dist + 0.05) ? head : lower;
    if (first) { const x = o.x + d.x * first.dist - p.x, z = o.z + d.z * first.dist - p.z; this.wound = { x: (x * Math.cos(this.yaw) - z * Math.sin(this.yaw)) / this.spec.scale, y: (o.y + d.y * first.dist - p.y) / this.spec.scale }; }
    if (head && first === head) return { dist: head.dist, head: true };
    return lower && { dist: lower.dist, head: false };
  }

  damage(amount: number, from: P3): boolean {
    if (this.dead) return false;
    this.health -= amount; this.alert = true; this.lost = 0; this.trail.hear(from, 2);
    if (amount > 24 && this.kind !== 'heavy') this.stagger = Math.max(this.stagger, 0.28);
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, d = Math.hypot(dx, dz) || 1, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.push = { x: (dx * c - dz * s) / d, z: (dx * s + dz * c) / d }; this.blow = clamp(0.45 + amount / 45, 0.5, 1.6); this.carriage?.struck(this.push.x, this.push.z, this.wound, this.blow);
    if (this.health > 0) return false;
    this.dead = true;
    return true;
  }

  /** The last shot was one to remember: it lifts the body and throws it back. */
  fling(d: P3) {
    const l = Math.hypot(d.x, d.z) || 1, k = this.kind === 'heavy' ? 0.7 : 1; this.thrown = new THREE.Vector3((d.x / l) * 3.8 * k, 2.7 * k, (d.z / l) * 3.8 * k);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.push = { x: (d.x * c - d.z * s) / l, z: (d.x * s + d.z * c) / l }; this.wound = { x: Math.random() < 0.5 ? -0.05 : 0.05, y: 1.66 }; this.blow = 1.5;
  }
  /** The middle of the body, wherever it has fallen. */
  middle() { return this.body ? this.body.bones.hips.position.clone().multiplyScalar(this.body.root.scale.x).applyAxisAngle(UP, this.yaw).add(this.pos) : this.pos.clone(); }

  /** Somebody fired out of sight. Only matters while searching. */
  hear(from: P3) { this.trail.hear(from, Math.hypot(from.x - this.pos.x, from.z - this.pos.z)); }

  /** The player is down: walk over and look. */
  visit(at: Spot, wait: number) { this.vigil = { at, wait }; this.path = []; }

  /** A jolt of the train knocks them about as well. */
  shove(power: number) { if (this.kind !== 'drone') this.stagger = Math.max(this.stagger, 0.35 + power * 0.35); }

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
        if (over && this.settle === null && this.pos.y <= WRECK) this.settle = Math.round(this.tumble / Math.PI) * Math.PI + 0.16;
      }
      this.gone = this.dying > 9; if (this.gone) this.body?.dispose();
      this.draw(dt, a);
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
    this.stagger = Math.max(0, this.stagger - dt);
    this.recoil = damp(this.recoil, 0, 12, dt);
    this.searching = this.alert && t.alive && a.blind && !this.sees;
    this.goal = this.searching ? this.trail.at ?? this.pos : t.pos;
    if (this.searching) this.search(dt, a);
    else if (this.alert && t.alive) {
      const want = Math.atan2(-dx, -dz);
      let diff = ((want - this.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      if (!this.sees && this.path.length) { const p = this.path[0]; diff = Math.atan2(Math.sin(Math.atan2(this.pos.x - p.x, this.pos.z - p.z) - this.yaw), Math.cos(Math.atan2(this.pos.x - p.x, this.pos.z - p.z) - this.yaw)); }
      this.yaw += clamp(diff, -5 * dt, 5 * dt);
      this.pitch = damp(this.pitch, Math.atan2(t.eye.y - 0.25 - eye.y, dist), 8, dt);
      this.fight(dt, a, dist);
    } else if (this.alert && !t.alive) this.standDown(dt, a, dist);
    if (this.kind === 'drone') this.fly(dt, a, dist); else this.walkOn(dt, a);
    this.draw(dt);
  }

  /** Lost in a gust: hold fire, go to where the player was, then look around there. */
  private search(dt: number, a: Arena) {
    this.shots = this.aiming = 0; this.wantDuck = false; this.pitch = damp(this.pitch, 0, 6, dt);
    const p = this.path[0], want = p ? Math.atan2(this.pos.x - p.x, this.pos.z - p.z) : this.yaw + Math.sin(this.clock * 1.3) * 0.9;
    this.yaw += clamp(Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)), -3 * dt, 3 * dt);
    if (this.path.length || (this.rest -= dt) > 0 || this.kind === 'drone') return;
    this.rest = 0.5 + Math.random() * 0.9;
    const s = this.trail.next(); this.path = a.map.nav.find(this.pos.x, this.pos.z, s.x, s.z);
  }

  /** Nobody left to shoot at: guns down, eyes on the body. */
  private standDown(dt: number, a: Arena, dist: number) {
    this.shots = this.aiming = 0; this.wantDuck = false; if (!this.vigil) this.path = [];
    this.pitch = damp(this.pitch, -Math.atan2(0.9, Math.max(1.5, dist)), 3, dt);
    const v = this.vigil; if (v && (v.wait -= dt) <= 0 && v.wait > -90) { v.wait = -99; this.path = a.map.nav.find(this.pos.x, this.pos.z, v.at.x, v.at.z); }
    const p = this.path[0] ?? a.target.pos, want = Math.atan2(this.pos.x - p.x, this.pos.z - p.z); this.yaw += clamp(Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)), -2.6 * dt, 2.6 * dt);
  }

  private fight(dt: number, a: Arena, dist: number) {
    if (this.stagger > 0) { this.aiming = 0; this.shots = 0; return; }
    if (this.shots > 0) {
      this.gap -= dt;
      if (this.gap <= 0) {
        this.gap = this.spec.gap; this.shots--; this.recoil = 1;
        const moving = clamp(a.target.speed / 7, 0, 1);
        const odds = (a.map.theirAim ?? 1) * this.spec.accuracy * clamp(1.12 - dist / 42, 0.15, 1) * lerp(1, 0.55, moving) * (a.target.boosted ? 0.25 : 1) * lerp(0.42, 1, a.sight) * (a.easy ? 0.55 : 1);
        a.shoot(this, this.muzzle(), Math.random() < odds);
        if (!this.shots) { this.rest = lerp(...this.spec.rest, Math.random()) * (a.easy ? 1.4 : 1); this.wantDuck = this.kind === 'guard' && Math.random() < 0.55; if (Math.random() < 0.55) this.path = []; }
      }
      return;
    }
    if (this.aiming > 0) {
      this.aiming -= dt;
      if (this.aiming <= 0) { const [lo, hi] = this.spec.burst; this.shots = lo + Math.floor(Math.random() * (hi - lo + 1)); this.gap = 0; }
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
      if (d < 0.35) this.path.shift();
      else { const s = this.spec.speed * (this.busy ? 0.35 : this.vigil ? 0.42 : this.searching ? 0.6 : 1); wx = (dx / d) * s; wz = (dz / d) * s; }
    }
    for (const e of a.enemies) {
      if (e === this || e.dead || e.kind === 'drone') continue;
      const dx = this.pos.x - e.pos.x, dz = this.pos.z - e.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.95 && d > 0.01) { wx += (dx / d) * 1.6; wz += (dz / d) * 1.6; }
    }
    this.vel.x = damp(this.vel.x, wx, 9, dt); this.vel.z = damp(this.vel.z, wz, 9, dt); this.vel.y -= 14 * dt;
    const { x, z } = this.pos, r = a.map.collision.move(this.pos, this.vel.x * dt, this.vel.y * dt, this.vel.z * dt, 0.34, 1.75);
    if (r.grounded) this.vel.y = -0.5;
    this.step.x = this.pos.x - x; this.step.z = this.pos.z - z;
    // Off the edge of a roof: gone, so that no fight waits for somebody lying in the street.
    if (this.pos.y < a.map.collision.level - 12) { this.dead = this.gone = true; }
    if (r.hitWall && Math.hypot(this.vel.x, this.vel.z) < 0.25 && this.path.length && Math.random() < dt * 2) this.path = [];
    this.duck = damp(this.duck, this.wantDuck || this.stagger > 0.1 ? 1 : 0, this.stagger > 0.1 ? 5 : 9, dt);
    if (this.duck < 0.01) this.duck = 0;
  }

  private fly(dt: number, a: Arena, dist: number) {
    const t = a.target;
    let wx = 0, wz = 0, y = this.hover;
    if (this.alert) {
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
    const root = this.object;
    root.position.copy(this.pos); root.rotation.set(0, this.yaw, 0, 'YXZ');
    if (this.machine) this.drawDrone(dt, this.machine);
    else if (!this.dead) this.carriage!.update(dt, { pos: this.pos, yaw: this.yaw, step: this.step, mood: this.busy || (this.alert && this.sees) ? 'aim' : this.searching ? 'search' : this.alert ? 'ready' : 'ease', pitch: this.pitch, duck: this.duck, recoil: this.recoil });
    else if (a) this.collapse(dt, a, root);
    if (this.dead) root.visible = !this.gone;
  }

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
    if (this.dead) goDark(solid);
    frame.rotation.set(this.tumble, 0, this.roll);
    this.spin += dt * 44 * (this.dead ? Math.max(0, 1 - this.dying / 1.6) : 1);
    spinRotors(rotors, this.spin);
  }
}
