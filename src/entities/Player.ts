import * as THREE from 'three';
import type { Input } from '../core/Input';
import type { Ammo, Kit, Settings, WeaponId } from '../core/Save';
import type { ShakeFrame } from '../maps/TrainShake';
import { BOOST, GRAVITY, boostGrip, launchVelocity, vaultVelocity, type BoostKind, type Pad } from '../world/boost';
import type { CollisionWorld } from '../world/Collision';
import type { Materials } from '../world/materials';
import { clamp, damp, lerp } from '../world/random';
import { gait } from './gait';
import { RELOADS, reloadPose, type ReloadSound } from './reload';
import { WEAPONS, WEAPON_ORDER, weaponModel, type WeaponModel, type WeaponSpec } from './weapons';

export const STILL: ShakeFrame = { roll: 0, pitch: 0, yaw: 0, x: 0, y: 0, push: 0, spread: 0, jolt: 0 };
const M = new THREE.Matrix4(), E = new THREE.Vector3();
const RADIUS = 0.36, STAND = 1.68, DUCK = 1.02, MAX_STIMS = 3, REGEN = 50;

export interface PlayerEvents {
  fire(spec: WeaponSpec, spread: number, muzzle: THREE.Vector3): void;
  step(run: boolean): void;
  sound(name: ReloadSound | 'empty' | 'stim' | 'land'): void;
}

export class Player {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  health = 100;
  stims = 1;
  weapon: WeaponId = 'pistol';
  ammo: Partial<Record<WeaponId, Ammo>> = {};
  crouch = 0;
  aim = 0;
  spread = 0;
  sinceHurt = 99;
  reloadLeft = 0;
  grounded = true;
  /** Set from a boost pad's launch until the rush of the landing is over. */
  boost: BoostKind | null = null;
  /** In flight from a pad that lands on one exact spot: the keys do nothing until then. */
  private guided = false;
  readonly rig = new THREE.Group();
  private models = new Map<WeaponId, WeaponModel>();
  private cooldown = 0;
  private swap = 0;
  private swapTo: WeaponId | null = null;
  private recoil = 0;
  private kickBack = 0;
  private bloom = 0;
  private stride = 0;
  private dip = 0;
  private swayX = 0;
  private swayY = 0;
  /** How far into a sprint the body is, 0 to 1. Firing brings the gun back up. */
  private sprint = 0;
  private thud = 0;
  private thudSide = 1;
  private sinceShot = 9;
  private idle = 0;
  private stimAnim = 0;
  private slide = 0;
  private rush = 0;
  /** Leans the gun into a sidestep, rolls it a little differently with every shot, and keeps the muzzle warm after a burst. */
  private lean = 0;
  private twist = 0;
  private heat = 0;
  private sinceDraw = 9;

  constructor(mats: Materials, private events: PlayerEvents) {
    for (const id of WEAPON_ORDER) { const m = weaponModel(id, mats, true); m.root.visible = false; this.models.set(id, m); this.rig.add(m.root); }
  }

  get spec() { return WEAPONS[this.weapon]; }
  get alive() { return this.health > 0; }
  /** The glow of a hot barrel, which is not seen until somebody fires twice. */
  get glow() { return this.models.get('pistol')!.heat!; }
  /** What the sight of the rifle shows: also something the picture has not drawn before. */
  get reticle() { return this.models.get('rifle')!.reticle!; }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }
  get eyeHeight() { return lerp(STAND, DUCK, this.crouch); }
  eye(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z); }

  load(p: Kit) {
    this.health = p.health; this.stims = p.stims; this.ammo = structuredClone(p.ammo); this.weapon = p.weapon;
  }
  save(): Kit {
    return { health: Math.round(this.health), stims: this.stims, weapon: this.weapon, ammo: structuredClone(this.ammo) };
  }

  give(id: WeaponId, rounds: number): boolean {
    const spec = WEAPONS[id], had = this.ammo[id];
    if (!had) { this.ammo[id] = { mag: spec.mag, reserve: Math.min(spec.maxReserve, rounds) }; this.select(id); return true; }
    if (had.reserve >= spec.maxReserve) return false;
    had.reserve = Math.min(spec.maxReserve, had.reserve + rounds);
    return true;
  }
  giveStim() { if (this.stims >= MAX_STIMS) return false; this.stims++; return true; }

  select(id: WeaponId) {
    if (!this.ammo[id] || id === (this.swapTo ?? this.weapon)) return;
    this.swapTo = id; this.reloadLeft = 0; this.swap = Math.max(this.swap, 0.01);
  }

  hurt(amount: number) {
    if (!this.alive) return;
    this.health = Math.max(0, this.health - amount);
    this.sinceHurt = 0;
  }

  /** Thrown by a boost pad, the way the player was already running. */
  launch(pad: Pad) {
    const { kind } = pad, v = pad.to ? vaultVelocity(pad, this.pos, this.vel.x, this.vel.z) : launchVelocity(kind, this.vel.x, this.vel.z, this.pos.y - pad.y);
    this.guided = !!pad.sure;
    this.vel.set(v.x, v.y, v.z); this.grounded = false; this.boost = kind; this.slide = BOOST[kind].slide; this.rush = 1;
  }

  /** Put down somewhere else, for example after a fall. */
  place(at: { x: number; y: number; z: number }) { this.pos.set(at.x, at.y, at.z); this.vel.set(0, 0, 0); this.grounded = true; this.boost = null; this.guided = false; }

  update(dt: number, input: Input, world: CollisionWorld, set: Settings, shake: ShakeFrame) {
    // Look
    const sens = 0.0021 * (input.touch ? set.touchSpeed : set.sensitivity) * lerp(1, this.weapon === 'rifle' ? 0.48 : 0.62, this.aim);
    this.yaw -= input.lookX * sens;
    this.pitch = clamp(this.pitch - input.lookY * sens * (set.invertY ? -1 : 1), -1.5, 1.5);
    this.swayX = damp(this.swayX, clamp(-input.lookX * 0.0011, -0.05, 0.05), 12, dt);
    this.swayY = damp(this.swayY, clamp(input.lookY * 0.0011, -0.05, 0.05), 12, dt);

    // Move
    const fx = Number(input.is('right')) - Number(input.is('left')) + input.moveX, fz = Number(input.is('back')) - Number(input.is('forward')) - input.moveY;
    const len = Math.max(1, Math.hypot(fx, fz)); // A stick pushed halfway walks slowly
    const wantDuck = input.is('crouch');
    if (wantDuck || this.crouch > 0.02) {
      const roof = !wantDuck && world.raycast({ x: this.pos.x, y: this.pos.y + 1, z: this.pos.z }, { x: 0, y: 1, z: 0 }, 0.85);
      this.crouch = damp(this.crouch, wantDuck || roof ? 1 : 0, 13, dt);
    } else this.crouch = 0;
    const run = input.is('sprint') && fz < 0 && !input.is('aim') && this.crouch < 0.3 && this.reloadLeft <= 0;
    this.sprint = damp(this.sprint, run && this.grounded && this.speed > 5 && this.sinceShot > 0.35 ? 1 : 0, this.sinceShot < 0.35 ? 18 : 8, dt);
    const top = lerp(run ? 7.1 : 4.7, 2.4, this.crouch) * lerp(1, 0.62, this.aim);
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = ((fx * cos + fz * sin) / len) * top, wz = ((-fx * sin + fz * cos) / len) * top;
    const grip = this.guided ? 0 : this.boost ? boostGrip(this.grounded) : this.grounded ? 12 : 2.5;
    this.vel.x = damp(this.vel.x, wx, grip, dt); this.vel.z = damp(this.vel.z, wz, grip, dt);
    if (input.hit('jump') && this.grounded && this.crouch < 0.5) { this.vel.y = 5.3; this.grounded = false; }
    this.vel.y -= GRAVITY * dt;
    const fallSpeed = this.vel.y;
    const wasGrounded = this.grounded;
    const push = this.grounded ? shake.push : shake.push * 0.3, fromX = this.pos.x, fromZ = this.pos.z;
    const r = world.move(this.pos, (this.vel.x + push) * dt, this.vel.y * dt, this.vel.z * dt, RADIUS, lerp(1.78, 1.15, this.crouch));
    // A wall ends the flight there and then, or the player would hang against it until the speed wore off.
    if (this.boost && r.hitWall) { this.vel.x = (this.pos.x - fromX) / dt - push; this.vel.z = (this.pos.z - fromZ) / dt; }
    this.grounded = r.grounded; if (r.grounded || r.hitWall) this.guided = false;
    if (this.boost && r.grounded && (this.slide -= dt) <= 0) this.boost = null;
    this.rush = damp(this.rush, 0, this.boost ? 1.6 : 7, dt);
    if (r.grounded) { if (!wasGrounded && fallSpeed < -3) { this.dip = clamp(-fallSpeed * 0.018, 0, 0.16) * (this.boost ? Math.min(1, set.shake) : 1); this.events.sound('land'); } this.vel.y = Math.max(-1, this.vel.y); if (this.vel.y < 0) this.vel.y = -1; }
    if (this.grounded && this.speed > 1) {
      const before = Math.floor(this.stride);
      this.stride += (this.speed * dt) / lerp(lerp(1.85, 2.3, this.sprint), 1.2, this.crouch);
      if (Math.floor(this.stride) !== before) { this.events.step(run); this.thud = this.sprint; this.thudSide = -this.thudSide; }
    }
    this.dip = damp(this.dip, 0, 9, dt); this.thud = damp(this.thud, 0, 13, dt);

    // Health
    this.sinceHurt += dt;
    if (this.alive && this.sinceHurt > 4 && this.health < REGEN) this.health = Math.min(REGEN, this.health + dt * 11);
    this.stimAnim = Math.max(0, this.stimAnim - dt);
    if (input.hit('stim') && this.stims > 0 && this.health < 95 && this.stimAnim <= 0) { this.stims--; this.health = Math.min(100, this.health + 55); this.stimAnim = 0.7; this.events.sound('stim'); }

    this.updateGun(dt, input, run, shake);
  }

  private updateGun(dt: number, input: Input, run: boolean, shake: ShakeFrame) {
    const order = WEAPON_ORDER.filter((w) => this.ammo[w]);
    WEAPON_ORDER.forEach((w, i) => { if (input.hit(`weapon${i + 1}` as 'weapon1')) this.select(w); });
    if (input.wheel) this.select(order[(order.indexOf(this.swapTo ?? this.weapon) + (input.wheel > 0 ? 1 : -1) + order.length) % order.length]);
    if (this.swapTo) { this.swap += dt * 7; if (this.swap >= 1) { this.weapon = this.swapTo; this.swapTo = null; this.swap = 1; } }
    else { this.swap = Math.max(0, this.swap - dt * (this.weapon === 'rifle' ? 3.9 : 5)); this.sinceDraw = this.swap > 0 ? 0 : this.sinceDraw + dt; }

    const spec = this.spec, ammo = this.ammo[this.weapon]!;
    this.cooldown -= dt; this.sinceShot += dt;
    this.aim = damp(this.aim, input.is('aim') && !this.swapTo && this.reloadLeft <= 0 && !run ? 1 : 0, this.weapon === 'rifle' ? 11 : 15, dt); // A long gun comes up more slowly
    if (this.aim < 0.004) this.aim = 0;

    if (this.reloadLeft > 0) {
      const from = 1 - this.reloadLeft / spec.reload, to = from + dt / spec.reload;
      this.reloadLeft -= dt;
      for (const [at, sound] of RELOADS[spec.id].sounds) if (at >= from && at < to) this.events.sound(sound);
      if (this.reloadLeft <= 0) {
        const need = spec.mag - ammo.mag, got = spec.endless ? need : Math.min(need, ammo.reserve);
        ammo.mag += got; if (!spec.endless) ammo.reserve -= got;
      }
    } else if ((input.hit('reload') || (ammo.mag === 0 && this.cooldown < -0.12)) && ammo.mag < spec.mag && (spec.endless || ammo.reserve > 0) && !this.swapTo) {
      this.reloadLeft = spec.reload;
    }

    // A finger that stays on the button goes on firing: it is also the one that aims
    const wants = input.auto || (spec.auto || input.touch ? input.is('fire') : input.hit('fire'));
    const moving = clamp(this.speed / 7, 0, 1);
    this.bloom = damp(this.bloom, 0, 9, dt);
    this.spread = lerp(spec.spread, spec.aimSpread, this.aim) * (1 + moving * 0.7 - this.crouch * 0.3) * (this.grounded || this.boost ? 1 : 2) + this.bloom + shake.spread * lerp(1, 0.7, this.aim);
    if (wants && this.cooldown <= 0 && this.swap < 0.4 && !this.swapTo && this.alive) {
      if (ammo.mag > 0 && this.reloadLeft <= 0) {
        ammo.mag--; this.cooldown = spec.gap; this.sinceShot = 0;
        this.events.fire(spec, this.spread, this.muzzle());
        const kick = spec.kick * lerp(1, 0.72, this.aim) * (1 - this.crouch * 0.2);
        // Nearly all of the kick springs back, so holding the trigger does not walk the aim off the target.
        this.recoil += kick; this.pitch = Math.min(1.5, this.pitch + kick * 0.06); this.yaw += (Math.random() - 0.5) * kick * 0.12;
        this.kickBack = Math.min(1, this.kickBack + (spec.id === 'shotgun' ? 1 : spec.id === 'rifle' ? 0.72 : 0.55));
        this.bloom = Math.min(0.012, this.bloom + spec.kick * 0.1);
        this.twist = (Math.random() - 0.5) * 2; this.heat = Math.min(1, this.heat + { pistol: 0.13, smg: 0.065, shotgun: 0.42, rifle: 0.07 }[spec.id]);
      } else if (ammo.mag === 0 && input.hit('fire')) { this.events.sound('empty'); this.cooldown = 0.2; }
    }
    this.recoil = damp(this.recoil, 0, 15, dt);
    this.kickBack = damp(this.kickBack, 0, spec.id === 'rifle' ? 17 : 14, dt); this.heat = damp(this.heat, 0, 0.55, dt);
    this.lean = damp(this.lean, clamp((this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw)) / 5, -1, 1), 7, dt);
  }

  muzzle(): THREE.Vector3 {
    const m = this.models.get(this.weapon)!;
    m.root.updateWorldMatrix(true, false);
    return m.muzzle.clone().applyMatrix4(m.root.matrixWorld);
  }

  /** Puts the camera at the player's eyes and the gun in front of it. */
  pose(dt: number, cam: THREE.PerspectiveCamera, set: Settings, shake: ShakeFrame) {
    this.idle += dt;
    const { aim } = this, move = this.grounded ? clamp(this.speed / 7, 0, 1) : 0, free = 1 - aim * 0.85;
    // Running shakes the view: a hard landing on each foot, a roll from side to side. All of it fades while aiming.
    const g = gait(this.stride, move * free, this.sprint * free, set.shake), bobY = g.y, bobX = g.x, thud = this.thud * free * set.shake;
    const cos = Math.cos(this.yaw), sin = Math.sin(this.yaw);
    // The train rolls about its own length (z), so split the roll by where you are looking.
    cam.position.set(this.pos.x + cos * bobX + shake.x, this.pos.y + this.eyeHeight + bobY - this.dip - thud * 0.022 + shake.y, this.pos.z - sin * bobX);
    cam.rotation.set(this.pitch + this.recoil + g.pitch - thud * 0.007 + shake.pitch + shake.roll * -sin, this.yaw + g.yaw + shake.yaw, shake.roll * cos + g.roll + thud * 0.006 * this.thudSide, 'YXZ');
    const fov = lerp(set.fov + (this.rush * 13 + this.sprint * 4) * Math.min(1, set.shake), set.fov * this.spec.zoom, aim);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }

    for (const [id, m] of this.models) m.root.visible = id === this.weapon && this.alive;
    const m = this.models.get(this.weapon)!, spec = this.spec;
    // The gun drifts with the breath. `loose` is nothing at all when aiming, so none of this moves the sights.
    const loose = (1 - aim) ** 2, breathe = Math.sin(this.idle * 1.6) * 0.0022 * free, drift = Math.sin(this.idle * 0.83 + 1) * loose, sag = Math.sin(this.idle * 1.6 - 0.7) * loose, settle = Math.sin(this.sinceDraw * 21) * Math.exp(-this.sinceDraw * 9) * loose, { lean } = this;
    const k = this.reloadLeft > 0 ? 1 - this.reloadLeft / spec.reload : 0, load = reloadPose(spec.id, k), [gx, gy, gz, grx, gry, grz] = load.gun;
    // In a sprint the gun drops across the body and swings with the arms.
    const s = this.sprint * free * (1 - this.swap), beat = this.stride * Math.PI, swing = Math.cos(beat) * s, hop = Math.abs(Math.sin(beat)) * s, long = spec.id === 'pistol' ? 0.6 : 1;
    const stow = this.swap * this.swap, heal = Math.sin((this.stimAnim / 0.7) * Math.PI);
    const short = spec.id === 'pistol', x = lerp(short ? 0.15 : 0.165, 0, aim), y = lerp(short ? -0.142 : -0.165, -m.sight, aim), z = lerp(spec.id === 'shotgun' ? -0.3 : short ? -0.41 : -0.36, short ? -0.42 : spec.id === 'rifle' ? -0.335 : -0.37, aim);
    const work = spec.id === 'shotgun' && this.cooldown > 0 ? clamp(1 - Math.abs(spec.gap - this.cooldown - 0.5) * 5, 0, 1) : 0; // The pump, between two shots
    m.root.position.set(
      x + drift * 0.0018 - lean * 0.007 * loose + bobX * 0.7 + this.swayX * free + shake.x * 0.4 * free + gx - s * 0.05 * long + swing * 0.03,
      y - g.y * 0.5 + breathe + this.swayY * free + gy - stow * 0.32 - settle * 0.012 - heal * 0.25 - shake.y * 0.8 * free - s * 0.045 + hop * 0.03 - thud * 0.016,
      z + stow * 0.05 + this.kickBack * (spec.id === 'shotgun' ? 0.1 : spec.id === 'rifle' ? 0.052 : 0.045) + gz + s * 0.05);
    m.root.rotation.set(
      this.kickBack * (spec.id === 'shotgun' ? 0.2 : spec.id === 'rifle' ? 0.062 : 0.09) * (1 - aim * 0.6) - stow * 0.75 - settle * 0.05 + sag * 0.0045 - work * 0.05 * loose + grx - heal * 0.5 - s * 0.16 * long + hop * 0.07 - thud * 0.05,
      this.swayX * 1.4 * free + gry + stow * 0.45 + drift * 0.006 + this.kickBack * this.twist * 0.018 * loose + lerp(0.035, 0, aim) + s * 0.62 * long + swing * 0.07,
      -this.swayX * 1.6 * free + grz + stow * 0.4 - lean * 0.045 * loose + drift * 0.007 + this.kickBack * this.twist * 0.06 * loose + work * 0.1 * loose + shake.roll * 0.6 * free + s * 0.2 + swing * 0.09);
    // The left hand does the work of a reload; otherwise it rides on the gun, or on the pump of the shotgun.
    const pump = work * 0.1;
    m.hand.position.set(load.hand[0], load.hand[1], load.hand[2] + pump); m.hand.rotation.set(load.hand[3], load.hand[4], load.hand[5]);
    if (m.arms) {
      const { right, left, poses } = m.arms, [a, b, t] = load.fingers;
      left.set(poses[a], poses[b], t); right.squeeze = clamp(1 - this.sinceShot * 9, 0, 1); right.set(m.arms.trigger);
      // Elbows stay at the player's sides, whatever the gun does
      m.root.updateMatrix(); M.copy(m.root.matrix).invert(); right.reach(E.copy(right.elbow).applyMatrix4(M));
      m.hand.updateMatrix(); left.reach(E.copy(left.elbow).applyMatrix4(M).applyMatrix4(M.copy(m.hand.matrix).invert()));
    }
    m.mag.visible = load.magShown; m.mag.rotation.set(load.mag[3], load.mag[4], load.mag[5]);
    if (load.held) m.mag.position.set(...RELOADS[spec.id].grab).applyEuler(m.mag.rotation).multiplyScalar(-1).add(m.hand.position); else m.mag.position.set(load.mag[0], load.mag[1], load.mag[2]);
    const ammo = this.ammo[this.weapon]!;
    // An empty pistol stays open until it is charged again.
    const open = spec.id === 'pistol' && ammo.mag === 0 && k < 0.8 ? 0.034 : 0;
    m.counter?.show(ammo.mag, spec.mag, this.reloadLeft > 0 ? k : null);
    // The slide flies back with every shot and springs home; on the SMG it is the bolt handle that dances
    const [far, fast] = spec.id === 'pistol' ? [0.034, 0.03] : spec.id === 'smg' ? [0.024, 0.016] : spec.id === 'rifle' ? [0.05, 0.024] : [0, 1], t = this.sinceShot, cycle = far * (t < fast ? t / fast : Math.max(0, 1 - (t - fast) / (fast * 2.2)));
    m.slide.position.z = Math.max(open, spec.id === 'shotgun' ? pump : cycle, load.slide); if (m.handle) m.handle.position.z = load.slide;
    // A fresh magazine is full, or holds whatever was left in the pockets
    m.load?.(this.reloadLeft > 0 && k > RELOADS[spec.id].gone[0] ? Math.min(spec.mag, ammo.mag + ammo.reserve) : ammo.mag);
    if (m.heat) { const hot = Math.max(0, this.heat - 0.12); m.heat.visible = hot > 0.02; (m.heat.material as THREE.MeshBasicMaterial).color.set(spec.tracer).multiplyScalar(hot * 1.3); }
  }
}
