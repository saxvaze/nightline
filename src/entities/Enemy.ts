import * as THREE from 'three';
import { rayBox, type P3 } from '../world/Collision';
import type { Materials } from '../world/materials';
import type { Spot } from '../world/Nav';
import { clamp, damp, lerp } from '../world/random';
import type { GameMap } from '../maps/GameMap';
import { droneModel, goDark, spinRotors } from './drone';
import { GUARDS, HEAVY, HIP, humanoid } from './figures';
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

interface Rig { root: THREE.Group; torso: THREE.Group; head: THREE.Group; legs: { thigh: THREE.Group; shin: THREE.Group }[] }
/** How high the middle of a crashed drone lies. */
const WRECK = 0.17;
const cache = new WeakMap<Materials, Map<string, THREE.Group>>();

let next = 0;
function model(m: Materials, kind: EnemyKind): Rig {
  let kinds = cache.get(m);
  if (!kinds) cache.set(m, (kinds = new Map()));
  // Guards come in a few looks, so a group does not read as copies of one person.
  const look = kind === 'guard' ? next++ % GUARDS.length : 0, key = kind + look;
  if (!kinds.has(key)) kinds.set(key, kind === 'drone' ? droneModel(m) : humanoid(m, kind === 'heavy' ? HEAVY : GUARDS[look]));
  const root = kinds.get(key)!.clone();
  if (kind === 'drone') return { root, torso: root.children[0] as THREE.Group, head: root.children[0] as THREE.Group, legs: [] };
  const [torso, l, r] = root.children as THREE.Group[];
  const last = (g: THREE.Group) => g.children[g.children.length - 1] as THREE.Group;
  return { root, torso, head: last(torso), legs: [l, r].map((t) => ({ thigh: t, shin: last(t) })) };
}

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
  private rig: Rig;
  private vel = new THREE.Vector3();
  private pitch = 0;
  private walk = Math.random() * 6;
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
  private fallDir = 1;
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

  constructor(readonly kind: EnemyKind, mats: Materials, x: number, y: number, z: number, yaw: number) {
    this.spec = SPECS[kind];
    this.health = this.spec.health;
    this.rig = model(mats, kind);
    this.rig.root.scale.setScalar(this.spec.scale);
    this.pos.set(x, y, z); this.yaw = yaw; this.home = z;
    if (kind === 'drone') this.hover = 2.6 + Math.random() * 1.2;
    this.draw(0);
  }

  get object() { return this.rig.root; }
  private get tall() { return (1 - this.duck * 0.33) * this.spec.scale; }
  eye() { return this.kind === 'drone' ? this.pos.clone() : new THREE.Vector3(this.pos.x, this.pos.y + 1.6 * this.tall, this.pos.z); }
  muzzle() {
    const s = this.kind === 'drone' ? new THREE.Vector3(0, -0.17, -0.35) : new THREE.Vector3(0.03, 1.2 * this.tall / this.spec.scale, -0.9);
    return s.multiplyScalar(this.spec.scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).add(this.pos);
  }

  hitTest(o: P3, d: P3, max: number): { dist: number; head: boolean } | null {
    if (this.dead) return null;
    const p = this.pos, box = (r: number, y0: number, y1: number) => rayBox(o, d, { minX: p.x - r, maxX: p.x + r, minY: p.y + y0, maxY: p.y + y1, minZ: p.z - r, maxZ: p.z + r }, max);
    if (this.kind === 'drone') { const h = box(0.36, -0.25, 0.22); return h && { dist: h.dist, head: false }; }
    const t = this.tall, head = box(0.155 * this.spec.scale, 1.5 * t, 1.84 * t), body = box(0.29 * this.spec.scale, 0.72 * t, 1.5 * t), legs = box(0.24 * this.spec.scale, 0, 0.72 * t);
    const lower = !body ? legs : !legs ? body : body.dist < legs.dist ? body : legs;
    if (head && (!lower || head.dist <= lower.dist + 0.05)) return { dist: head.dist, head: true };
    return lower && { dist: lower.dist, head: false };
  }

  damage(amount: number, from: P3): boolean {
    if (this.dead) return false;
    this.health -= amount; this.alert = true; this.lost = 0; this.trail.hear(from, 2);
    if (amount > 24 && this.kind !== 'heavy') this.stagger = Math.max(this.stagger, 0.28);
    if (this.health > 0) return false;
    this.dead = true;
    const away = Math.sin(this.yaw) * (from.x - this.pos.x) + Math.cos(this.yaw) * (from.z - this.pos.z);
    this.fallDir = away > 0 ? 1 : -1;
    return true;
  }

  /** Somebody fired out of sight. Only matters while searching. */
  hear(from: P3) { this.trail.hear(from, Math.hypot(from.x - this.pos.x, from.z - this.pos.z)); }

  /** A jolt of the train knocks them about as well. */
  shove(power: number) { if (this.kind !== 'drone') this.stagger = Math.max(this.stagger, 0.35 + power * 0.35); }

  update(dt: number, a: Arena) {
    this.clock += dt;
    if (this.dead) {
      this.dying += dt;
      if (this.kind === 'drone') {
        this.vel.y -= 14 * dt;
        const b = a.map.nav.bounds, over = this.pos.x > b.minX && this.pos.x < b.maxX && a.map.collision.onGround(this.pos.x, this.pos.z);
        this.pos.y = Math.max(over ? WRECK : -90, this.pos.y + this.vel.y * dt);
        // It lands on its skids or on its back, whichever is nearer.
        if (over && this.settle === null && this.pos.y <= WRECK) this.settle = Math.round(this.tumble / Math.PI) * Math.PI + 0.16;
      }
      this.gone = this.dying > 9;
      this.draw(dt);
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
    }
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
      else { const s = this.spec.speed * (this.busy ? 0.35 : this.searching ? 0.6 : 1); wx = (dx / d) * s; wz = (dz / d) * s; }
    }
    for (const e of a.enemies) {
      if (e === this || e.dead || e.kind === 'drone') continue;
      const dx = this.pos.x - e.pos.x, dz = this.pos.z - e.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.95 && d > 0.01) { wx += (dx / d) * 1.6; wz += (dz / d) * 1.6; }
    }
    this.vel.x = damp(this.vel.x, wx, 9, dt); this.vel.z = damp(this.vel.z, wz, 9, dt); this.vel.y -= 14 * dt;
    const r = a.map.collision.move(this.pos, this.vel.x * dt, this.vel.y * dt, this.vel.z * dt, 0.34, 1.75);
    if (r.grounded) this.vel.y = -0.5;
    // Off the edge of a roof: gone, so that no fight waits for somebody lying in the street.
    if (this.pos.y < a.map.collision.level - 12) { this.dead = this.gone = true; }
    if (r.hitWall && Math.hypot(this.vel.x, this.vel.z) < 0.25 && this.path.length && Math.random() < dt * 2) this.path = [];
    this.duck = damp(this.duck, this.wantDuck || this.stagger > 0.1 ? 1 : 0, this.stagger > 0.1 ? 5 : 9, dt);
    if (this.duck < 0.01) this.duck = 0;
  }

  private fly(dt: number, a: Arena, dist: number) {
    const t = a.target;
    let wx = 0, wz = 0, y = this.hover;
    if (this.alert && t.alive) {
      this.orbit += dt * 0.45;
      const [near, far] = this.spec.range, r = (near + far) / 2;
      const b = a.map.nav.bounds, train = b.maxX - b.minX < 10;
      // Beside a train they stay with their own carriage, so none can hide along a windowless wall.
      const tz = this.goal.z + Math.sin(this.orbit) * r, gz = (train ? clamp(tz, this.home - 7, this.home + 7) : tz) - this.pos.z;
      const gx = this.goal.x + Math.cos(this.orbit) * (train ? r * 0.6 : r) - this.pos.x, d = Math.hypot(gx, gz) || 1;
      const s = Math.min(this.spec.speed, d) * (this.busy ? 0.3 : 1);
      wx = (gx / d) * s; wz = (gz / d) * s; y += dist > 20 ? 1 : 0;
    }
    this.vel.x = damp(this.vel.x, wx, 2.4, dt); this.vel.z = damp(this.vel.z, wz, 2.4, dt);
    const next = this.pos.clone().addScaledVector(this.vel, dt);
    const blocked = !a.map.collision.clear(this.pos, { x: next.x + Math.sign(this.vel.x) * 0.5, y: this.pos.y, z: next.z + Math.sign(this.vel.z) * 0.5 });
    if (blocked) { this.orbit += Math.PI * 0.6; this.vel.x *= -0.4; this.vel.z *= -0.4; } else { this.pos.x = next.x; this.pos.z = next.z; }
    this.pos.y = damp(this.pos.y, y + Math.sin(this.clock * 1.8) * 0.16, 2.5, dt);
  }

  private draw(dt: number) {
    const { root, torso, head, legs } = this.rig;
    root.position.copy(this.pos);
    root.rotation.set(0, this.yaw, 0, 'YXZ');
    if (this.kind === 'drone') {
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      const [solid, rotors] = torso.children as [THREE.Mesh, THREE.InstancedMesh];
      if (!this.dead) { this.tumble = this.pitch * 0.7 + (this.vel.x * s + this.vel.z * c) * 0.06; this.roll = -(this.vel.x * c - this.vel.z * s) * 0.07; }
      else if (this.settle === null) { this.tumble += dt * 5; this.roll = damp(this.roll, 1, 6, dt); }
      else { this.tumble = damp(this.tumble, this.settle, 14, dt); this.roll = damp(this.roll, 0.12, 14, dt); }
      if (this.dead) goDark(solid);
      torso.rotation.set(this.tumble, 0, this.roll);
      this.spin += dt * 44 * (this.dead ? Math.max(0, 1 - this.dying / 1.6) : 1);
      spinRotors(rotors, this.spin);
      root.visible = !this.gone;
      return;
    }
    const speed = Math.hypot(this.vel.x, this.vel.z);
    this.walk += speed * dt * 2.5;
    const fwd = -(this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw)), sign = fwd < -0.2 ? -1 : 1;
    const swing = Math.sin(this.walk) * clamp(speed / 3, 0, 1) * 0.62 * sign, d = this.duck;
    torso.position.y = HIP - d * 0.34 + Math.abs(Math.cos(this.walk)) * 0.03 * clamp(speed / 3, 0, 1);
    torso.rotation.set(this.pitch - d * 0.18 - this.stagger * 0.7 + this.recoil * 0.03, 0, Math.sin(this.walk) * 0.03);
    head.rotation.set(-this.stagger * 0.5, this.alert ? 0 : Math.sin(this.clock * 0.6) * 0.6, 0);
    legs.forEach(({ thigh, shin }, i) => {
      const k = i ? 1 : -1;
      thigh.position.y = HIP - d * 0.34;
      thigh.rotation.x = swing * k + d * (i ? 1.15 : 0.35); shin.rotation.x = -Math.max(0, -swing * k) * 1.1 - d * (i ? 1.45 : 1.5);
    });
    if (this.dead) {
      const f = Math.min(1, this.dying / 0.55), e = f * f, dir = this.fallDir;
      root.rotation.x = e * 1.48 * dir;
      root.position.y = this.pos.y + e * 0.16 - Math.max(0, this.dying - 7) * 0.35;
      torso.rotation.x = -0.25 * e * dir; head.rotation.set(0.3 * e * dir, 0.5 * e, 0);
      legs.forEach(({ thigh, shin }, i) => { thigh.rotation.x = (i ? 0.45 : 0.1) * e; shin.rotation.x = -(i ? 0.8 : 0.25) * e; });
      root.visible = !this.gone;
    }
  }
}
