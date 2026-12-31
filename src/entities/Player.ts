import * as THREE from 'three';
import type { Input } from '../core/Input';
import type { Ammo, Kit, Settings, WeaponId } from '../core/Save';
import type { ShakeFrame } from '../maps/TrainShake';
import { rack } from '../sounds/ready';
import { BOOST, GRAVITY, boostGrip, launchVelocity, vaultVelocity, type BoostKind, type Pad } from '../world/boost';
import type { CollisionWorld } from '../world/Collision';
import type { Materials } from '../world/materials';
import { DUE, glide, nextBeat, rise, settled } from '../world/motion';
import { clamp, damp, lerp } from '../world/random';
import { gait } from './gait';
import { pointPose, type Arm, type Pose } from './hands';
import { Breath, fovAt, lookIn } from './scope';
import { AT, INJECT, NOSE, fist, injectPose, injector, loose, type InjectPose, type Injector, type Place } from './inject';
import { RELOADS, reloadPose, type ReloadSound } from './reload';
import { WEAPONS, WEAPON_ORDER, weaponModel, type WeaponModel, type WeaponSpec } from './weapons';

export const STILL: ShakeFrame = { roll: 0, pitch: 0, yaw: 0, x: 0, y: 0, push: 0, spread: 0, jolt: 0 };
const M = new THREE.Matrix4(), E = new THREE.Vector3();
const TURN = new THREE.Quaternion(), EULER = new THREE.Euler();
/** For the hand that presses something: where the fingertip is from its wrist, and where the arm comes from. */
const FINGER = new THREE.Vector3(0.034, 0.004, -0.176), SHOULDER = new THREE.Vector3(-0.17, -0.3, -0.06), AHEAD = new THREE.Vector3(0, 0, -1), ONE = new THREE.Vector3(1, 1, 1), TIP = new THREE.Vector3(), WAY = new THREE.Vector3(), BACK = new THREE.Matrix4();
let pointing: Pose | null = null, gripping: Pose | null = null, empty: Pose | null = null;
/** An injection, seen from the eyes: where the left wrist comes up and how the hand lies there, the pocket, and how far the skin is from the bone. */
const ARM_AT = new THREE.Vector3(-0.01, -0.11, -0.43), ARM_TURN = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, -0.8, 0.1, 'YXZ')), POCKET = new THREE.Vector3(0.19, -0.4, -0.17), POCKET_TURN = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.1, 0.25, -0.5, 'YXZ')), SKIN = 0.037, BENT = new THREE.Quaternion();
/** Seconds after a shot of the Raijin at which its bolt opens. The recording in `Audio.ts` starts with it. */
export const CYCLE = 0.52;
const RADIUS = 0.36, STAND = 1.68, DUCK = 1.02, MAX_STIMS = 3, REGEN = 50, STIM = 55;

export interface PlayerEvents {
  fire(spec: WeaponSpec, spread: number, muzzle: THREE.Vector3): void;
  step(run: boolean): void;
  sound(name: ReloadSound | 'empty' | 'pocket' | 'ready' | 'stim' | 'land' | 'dial'): void;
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
  /** What is left of an injection, in seconds; a key pressed while a gun is being drawn waits in `stimWant`. */
  private stimAnim = 0;
  private stimWant = 0;
  private reloadAfter = false;
  private readonly stimTool: Injector | null = null;
  private slide = 0;
  private rush = 0;
  /** Leans the gun into a sidestep, rolls it a little differently with every shot, and keeps the muzzle warm after a burst. */
  private lean = 0;
  /** What the free hand is reaching for, in the world, and how far along the press is. The gun drops out of the way meanwhile. */
  readonly touching = { at: null as THREE.Vector3 | null, k: 0 };
  private reachOut = 0;
  private readonly touched = new THREE.Vector3();
  /** The telescope: which magnification is set, and the breath that moves it. */
  private step = 0;
  readonly breath = new Breath();
  private twist = 0;
  private heat = 0;
  private sinceDraw = 9;
  /** Seconds since the gun came out: it is made ready on the way up. */
  private sinceOut = 9;

  /** Turning of the machine gun's barrels: how fast, 0 to 1, and how far. */
  turning = 0;
  private turned = 0;
  private fed = 0;
  /** Where a heavy weapon points besides where the player looks: to the right and up, in radians. */
  readonly wander = { x: 0, y: 0 };
  /** How far the breath has moved the view through a telescope. */
  private readonly off = { x: 0, y: 0 };
  private shaking = 1;

  constructor(mats: Materials, private events: PlayerEvents, /** What can be carried here, in the order of the keys. */ readonly guns: readonly WeaponId[] = WEAPON_ORDER) {
    for (const id of guns) { const m = weaponModel(id, mats, true); m.root.visible = false; this.models.set(id, m); this.rig.add(m.root); }
    if ([...this.models.values()].some((m) => m.arms)) { this.stimTool = injector(mats.model); this.stimTool.root.visible = false; this.rig.add(this.stimTool.root); }
  }

  get spec() { return WEAPONS[this.weapon]; }
  get alive() { return this.health > 0; }
  /** The glow of a hot barrel, which is not seen until somebody fires twice. */
  get glow() { return this.models.get(this.guns[0])!.heat!; }
  /** What the sights show: also something the picture has not drawn before. */
  get reticles() { return [...this.models.values()].flatMap((m) => m.reticle ?? []); }
  /** How far the eye is behind a telescope, 0 to 1, and how many times larger that shows things. */
  get scoped() { return this.spec.scope ? lookIn(this.aim) : 0; }
  get times() { const s = this.spec.scope; return s ? s[Math.min(this.step, s.length - 1)] : 1; }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }
  get eyeHeight() { return lerp(STAND, DUCK, this.crouch); }
  /** The injector is on its way: the health is paid for but not there yet. */
  get injecting() { return this.alive && this.stimAnim > INJECT.secs * (1 - INJECT.at); }
  eye(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z); }

  load(p: Kit) {
    this.health = p.health; this.stims = p.stims; this.ammo = structuredClone(p.ammo); this.weapon = p.weapon;
  }
  save(): Kit {
    return { health: Math.round(this.injecting ? Math.min(100, this.health + STIM) : this.health), stims: this.stims, weapon: this.weapon, ammo: structuredClone(this.ammo) };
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
    const sens = 0.0021 * (input.touch ? set.touchSpeed : set.sensitivity) * lerp(1, this.weapon === 'rifle' ? 0.48 : this.weapon === 'undertow' ? 0.52 : 0.62, this.aim) * lerp(1, 1.75 / this.times, this.scoped);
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
    const load = this.spec.weight ?? 1, run = load >= 0.6 && input.is('sprint') && fz < 0 && !input.is('aim') && this.crouch < 0.3 && this.reloadLeft <= 0;
    this.sprint = damp(this.sprint, run && this.grounded && this.speed > 5 && this.sinceShot > 0.35 ? 1 : 0, this.sinceShot < 0.35 ? 18 : 8, dt);
    const top = lerp(run ? 7.1 : 4.7, 2.4, this.crouch) * lerp(1, 0.62, this.aim) * load;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = ((fx * cos + fz * sin) / len) * top, wz = ((-fx * sin + fz * cos) / len) * top;
    const grip = this.guided ? 0 : this.boost ? boostGrip(this.grounded) : this.grounded ? 12 : 2.5;
    const push = this.grounded ? shake.push : shake.push * 0.3, wayX = glide(this.vel.x, wx, grip, dt) + push * dt, wayZ = glide(this.vel.z, wz, grip, dt);
    this.vel.x = damp(this.vel.x, wx, grip, dt); this.vel.z = damp(this.vel.z, wz, grip, dt);
    if (input.hit('jump') && this.grounded && this.crouch < 0.5) { this.vel.y = 5.3; this.grounded = false; }
    const wayY = rise(this.vel.y, GRAVITY, dt); this.vel.y -= GRAVITY * dt;
    const fallSpeed = this.vel.y;
    const wasGrounded = this.grounded;
    const fromX = this.pos.x, fromY = this.pos.y, fromZ = this.pos.z;
    const r = world.move(this.pos, wayX, wayY, wayZ, RADIUS, lerp(1.78, 1.15, this.crouch));
    // A ceiling ends the way up. A throw keeps its course, or a big pad would miss
    if (!this.boost && wayY > 0 && this.pos.y < fromY + wayY - 1e-4) this.vel.y = 0;
    // A wall ends the flight there and then, or the player would hang against it until the speed wore off.
    if (this.boost && r.hitWall) { this.vel.x += (this.pos.x - fromX - wayX) / dt; this.vel.z += (this.pos.z - fromZ - wayZ) / dt; }
    this.grounded = r.grounded; if (r.grounded || r.hitWall) this.guided = false;
    if (this.boost && r.grounded && (this.slide -= dt) <= 0) this.boost = null;
    this.rush = damp(this.rush, 0, this.boost ? 1.6 : 7, dt);
    if (r.grounded) { if (!wasGrounded && fallSpeed < -3) { this.dip = clamp(-fallSpeed * 0.018, 0, 0.16) * (this.boost ? Math.min(1, set.shake) : 1) * settled(9, dt); this.events.sound('land'); } this.vel.y = Math.max(-1, this.vel.y); if (this.vel.y < 0) this.vel.y = -1; }
    if (this.grounded && this.speed > 1) {
      const before = Math.floor(this.stride);
      this.stride += (this.speed * dt) / lerp(lerp(1.85, 2.3, this.sprint), 1.2, this.crouch);
      if (Math.floor(this.stride) !== before) { this.events.step(run); this.thud = this.sprint * settled(13, dt); this.thudSide = -this.thudSide; }
    }
    this.dip = damp(this.dip, 0, 9, dt); this.thud = damp(this.thud, 0, 13, dt);

    // Health
    this.sinceHurt += dt;
    if (this.alive && this.sinceHurt > 4 && this.health < REGEN) this.health = Math.min(REGEN, this.health + dt * 11);
    if (this.stimAnim > 0) {
      const due = this.injecting; this.stimAnim = Math.max(0, this.stimAnim - dt);
      if (due && !this.injecting) { this.health = Math.min(100, this.health + STIM); this.events.sound('stim'); }
    }
    this.stimWant = this.stimAnim > 0 ? 0 : input.hit('stim') ? 0.6 : Math.max(0, this.stimWant - dt);
    if (this.stimWant > 0 && this.alive && this.stims > 0 && this.health < 95 && this.stimAnim <= 0 && !this.swapTo && this.swap < 0.15) {
      this.stimWant = 0; this.stims--; this.stimAnim = INJECT.secs; this.reloadAfter = this.reloadLeft > 0; this.reloadLeft = 0; this.events.sound('pocket');
    }

    this.shaking = Math.min(1, set.shake); this.updateGun(dt, input, run, shake);
  }

  /** The gun is in the picture: slide, bolt or pump once back and home. With an empty magazine the reload follows at once and does that itself. */
  private comeOut() {
    const { mag, reserve } = this.ammo[this.weapon]!; if (!mag && (this.spec.endless || reserve > 0)) return;
    this.sinceOut = 0; this.events.sound('ready');
  }

  private updateGun(dt: number, input: Input, run: boolean, shake: ShakeFrame) {
    const order = this.guns.filter((w) => this.ammo[w]);
    this.guns.forEach((w, i) => { if (input.hit(`weapon${i + 1}` as 'weapon1')) this.select(w); });
    if (input.wheel && this.scoped > 0.5) { const last = this.spec.scope!.length - 1, was = this.step; this.step = clamp(this.step + (input.wheel < 0 ? 1 : -1), 0, last); if (was !== this.step) this.events.sound('dial'); }
    else if (input.wheel) this.select(order[(order.indexOf(this.swapTo ?? this.weapon) + (input.wheel > 0 ? 1 : -1) + order.length) % order.length]);
    const free = this.stimAnim <= 0; // Both hands are busy with a stim
    if (this.swapTo && !free) this.swap = 0.01;
    else if (this.swapTo) { this.swap += dt * 7; if (this.swap >= 1) { this.weapon = this.swapTo; this.swapTo = null; this.swap = 1; this.comeOut(); } }
    else { this.swap = Math.max(0, this.swap - dt * ({ rifle: 3.9, launcher: 2.4, mg: 3.4, undertow: 3.6, monsoon: 2.8, raijin: 3 }[this.weapon as 'rifle'] ?? 5)); this.sinceDraw = this.swap > 0 ? 0 : this.sinceDraw + dt; }

    const spec = this.spec, ammo = this.ammo[this.weapon]!;
    this.cooldown -= dt; this.sinceShot += dt; this.sinceOut += dt;
    this.aim = damp(this.aim, input.is('aim') && free && !this.swapTo && this.reloadLeft <= 0 && !run ? 1 : 0, { launcher: 7, rifle: 11, undertow: 9.5, monsoon: 8.5, raijin: 6.5 }[this.weapon as 'rifle'] ?? 15, dt); // A long gun comes up more slowly
    if (this.aim < 0.004) this.aim = 0;

    if (this.reloadLeft > 0) {
      const from = 1 - this.reloadLeft / spec.reload, to = from + dt / spec.reload;
      this.reloadLeft -= dt;
      for (const [at, sound] of RELOADS[spec.id].sounds) if (at >= from && at < to) this.events.sound(sound);
      if (this.reloadLeft <= 0) {
        const need = spec.mag - ammo.mag, got = spec.endless ? need : Math.min(need, ammo.reserve);
        ammo.mag += got; if (!spec.endless) ammo.reserve -= got;
      }
    } else if (free && (input.hit('reload') || this.reloadAfter || (ammo.mag === 0 && this.cooldown < -0.12)) && ammo.mag < spec.mag && (spec.endless || ammo.reserve > 0) && !this.swapTo) {
      this.reloadLeft = spec.reload;
    }
    if (free) this.reloadAfter = false;

    // A finger that stays on the button goes on firing: it is also the one that aims
    const wants = input.auto || (spec.auto || input.touch ? input.is('fire') : input.hit('fire'));
    const moving = clamp(this.speed / 7, 0, 1);
    this.bloom = damp(this.bloom, 0, 9, dt);
    this.spread = lerp(spec.spread, spec.aimSpread, this.aim) * (1 + moving * 0.7 - this.crouch * 0.3) * (1 - this.crouch * (spec.brace ?? 0)) * (this.grounded || this.boost ? 1 : 2) + this.bloom + shake.spread * lerp(1, 0.7, this.aim) + (spec.scope ? moving * 0.006 * this.aim : 0);
    if (spec.spin) { // Up while the trigger is held, then a long while running down. A med stim leaves it as it is, or it would cost twice
      if (free) this.turning = clamp(this.turning + (wants && this.swap < 0.4 && !this.swapTo && this.alive ? dt / spec.spin : -dt / 1.1), 0, 1); this.turned += this.turning * dt * 21;
    } else this.turning = 0;
    if (spec.sway) {
      const w = spec.sway * (1 + moving) * lerp(1, 0.6, this.aim) * (1 - this.crouch * 0.45), t = this.idle;
      this.wander.x = (Math.sin(t * 0.93) * 0.62 + Math.sin(t * 2.31 + 1) * 0.38) * w; this.wander.y = (Math.sin(t * 1.17 + 2) * 0.6 + Math.sin(t * 2.87) * 0.3) * w;
    } else this.wander.x = this.wander.y = 0;
    [this.off.x, this.off.y] = spec.scope && this.aim > 0.5 ? this.breath.step(dt, input.is('sprint'), this.crouch, moving, this.shaking) : [0, 0];
    if (wants && free && this.cooldown <= DUE && this.swap < 0.4 && !this.swapTo && this.alive && (!spec.spin || this.turning >= 1)) {
      if (ammo.mag > 0 && this.reloadLeft <= 0) {
        if (!spec.belt) ammo.mag--; this.fed++; this.cooldown = nextBeat(this.cooldown, spec.gap, dt); this.sinceShot = 0;
        this.events.fire(spec, this.spread, this.muzzle());
        const kick = spec.kick * lerp(1, 0.72, this.aim) * (1 - this.crouch * (0.2 + (spec.brace ?? 0)));
        // Nearly all of the kick springs back, so holding the trigger does not walk the aim off the target.
        this.recoil += kick * settled(15, dt); this.pitch = Math.min(1.5, this.pitch + kick * 0.06); this.yaw += (Math.random() - 0.5) * kick * 0.12;
        const k = settled(spec.id === 'rifle' ? 17 : 14, dt); this.kickBack = Math.min(k, this.kickBack + k * ({ pistol: 0.55, smg: 0.55, shotgun: 1, rifle: 0.72, mg: 0.34, launcher: 1, undertow: 1, monsoon: 0.42, raijin: 1 }[spec.id]));
        if (spec.shove) { const k = spec.shove * (1 - this.crouch * 0.5); this.vel.x += Math.sin(this.yaw) * k; this.vel.z += Math.cos(this.yaw) * k; }
        this.bloom = Math.min(0.012, this.bloom + spec.kick * 0.1);
        this.twist = (Math.random() - 0.5) * 2; this.heat = Math.min(1, this.heat + { pistol: 0.13, smg: 0.065, shotgun: 0.42, rifle: 0.07, mg: 0.03, launcher: 0.6, undertow: 0.24, monsoon: 0.026, raijin: 0.4 }[spec.id]);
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

  /** Takes the left hand off the gun and puts its first finger on what is being used. */
  private pointAt(m: WeaponModel, left: Arm, from: Pose, k: number) {
    const far = this.touched.length(), tip = TIP.copy(this.touched).multiplyScalar(Math.min(far - 0.015, 0.5 + Math.min(1, this.touching.k * 12) * 0.035) / far);
    TURN.setFromUnitVectors(AHEAD, WAY.copy(tip).sub(SHOULDER).normalize()); WAY.copy(FINGER).applyQuaternion(TURN).negate().add(tip);
    m.root.updateMatrix(); M.compose(WAY, TURN, ONE).premultiply(BACK.copy(m.root.matrix).invert()).decompose(WAY, TURN, E);
    m.hand.position.lerp(WAY, k); m.hand.quaternion.slerp(TURN, k); left.set(from, (pointing ??= pointPose()), k);
  }

  /** Brings the empty left hand up from the gun, its forearm across the picture. */
  private bareArm(m: WeaponModel, left: Arm, from: Pose, k: number) {
    m.root.updateMatrix(); M.compose(ARM_AT, ARM_TURN, ONE).premultiply(BACK.copy(m.root.matrix).invert()).decompose(WAY, TURN, E);
    m.hand.position.lerp(WAY, k); m.hand.quaternion.slerp(TURN, k); left.set(from, (empty ??= loose()), k);
  }
  /** The right hand between grip, pocket and forearm. Worked out where the eyes are, then put into the space of the gun. */
  private inject(m: WeaponModel, right: Arm, left: Arm, q: InjectPose) {
    const { trigger } = m.arms!, d = new THREE.Vector3(), at = left.along(0.1, new THREE.Vector3(), d); m.root.updateMatrix(); m.hand.updateMatrix(); right.squeeze = 0;
    at.applyMatrix4(m.hand.matrix).applyMatrix4(m.root.matrix); d.applyQuaternion(m.hand.quaternion).applyQuaternion(m.root.quaternion);
    // Straight into the arm from above, the back of the hand to the right
    const out = new THREE.Vector3(0.25, 1, 0.3).addScaledVector(d, -d.dot(E.set(0.25, 1, 0.3))).normalize(), X = out.clone().negate(), Z = new THREE.Vector3(0.75, 0, 0.66); Z.addScaledVector(X, -Z.dot(X)).normalize(); const turn = new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(X, E.crossVectors(Z, X), Z));
    const spot = (p: Place): [THREE.Vector3, THREE.Quaternion] => p === 'grip' ? [trigger.at.clone().applyMatrix4(m.root.matrix), trigger.turn.clone().premultiply(m.root.quaternion)] : p === 'pocket' ? [POCKET, POCKET_TURN] : [at.clone().addScaledVector(out, SKIN + (p === 'over' ? 0.075 : 0)).sub(E.copy(AT).setX(AT.x + NOSE).applyQuaternion(turn)), turn];
    const [p0, r0] = spot(q.from), [p1, r1] = spot(q.to), pos = p0.clone().lerp(p1, q.t), rot = r0.clone().slerp(r1, q.t); rot.premultiply(BENT.copy(m.root.quaternion).invert()); pos.applyMatrix4(M.copy(m.root.matrix).invert());
    const g = (gripping ??= fist()); right.set({ ...trigger, at: pos, turn: rot }, { ...g, at: pos, turn: rot }, q.held); right.reach(E.copy(right.elbow).applyMatrix4(M));
    const tool = this.stimTool!; if (q.shown && tool.root.parent !== right.palm) { right.palm.add(tool.root); tool.root.position.copy(AT); tool.root.quaternion.identity(); } tool.fill(q.left);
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
    const eye = this.scoped; cam.rotation.set(this.pitch + this.recoil + g.pitch - thud * 0.007 + shake.pitch + shake.roll * -sin + this.off.y * eye, this.yaw + g.yaw + shake.yaw - this.off.x * eye, shake.roll * cos + g.roll + thud * 0.006 * this.thudSide, 'YXZ');
    const fov = lerp(set.fov + (this.rush * 13 + this.sprint * 4) * Math.min(1, set.shake), set.fov * (this.spec.scope ? 0.72 : this.spec.zoom), aim) * (1 - eye) + (eye && fovAt(set.fov, this.times) * eye);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }

    for (const [id, m] of this.models) m.root.visible = id === this.weapon && this.alive && eye < 0.5;
    const m = this.models.get(this.weapon)!, spec = this.spec;
    // A hand that goes out to a panel, unless it is busy or the panel is not in front of the player
    if (this.touching.at) { cam.updateMatrixWorld(); this.touched.copy(this.touching.at); cam.worldToLocal(this.touched); }
    const seen = -this.touched.z > 0.25 && Math.abs(this.touched.x) < -this.touched.z * 1.1, busy = this.reloadLeft > 0 || this.swap > 0.05 || this.stimAnim > 0 || this.sinceShot < 0.3;
    this.reachOut = busy ? damp(this.reachOut, 0, 20, dt) : damp(this.reachOut, this.touching.at && seen ? 1 : 0, this.touching.at ? 11 : 8, dt); const out = m.arms && this.reachOut > 0.002 ? this.reachOut * this.reachOut * (3 - 2 * this.reachOut) : 0;
    // The gun drifts with the breath. `loose` is nothing at all when aiming, so none of this moves the sights.
    const loose = (1 - aim) ** 2, breathe = Math.sin(this.idle * 1.6) * 0.0022 * free, drift = Math.sin(this.idle * 0.83 + 1) * loose, sag = Math.sin(this.idle * 1.6 - 0.7) * loose, settle = Math.sin(this.sinceDraw * 21) * Math.exp(-this.sinceDraw * 9) * loose, { lean } = this;
    const k = this.reloadLeft > 0 ? 1 - this.reloadLeft / spec.reload : 0, load = reloadPose(spec.id, k), [gx, gy, gz, grx, gry, grz] = load.gun;
    // In a sprint the gun drops across the body and swings with the arms.
    const s = this.sprint * free * (1 - this.swap) * (this.stimAnim > 0 ? 1 - injectPose(1 - this.stimAnim / INJECT.secs).down : 1), beat = this.stride * Math.PI, swing = Math.cos(beat) * s, hop = Math.abs(Math.sin(beat)) * s, long = spec.id === 'pistol' ? 0.6 : 1;
    const stow = this.swap * this.swap, heal = this.stimAnim > 0 ? injectPose(1 - this.stimAnim / INJECT.secs) : null;
    const short = spec.id === 'pistol', big = { mg: [0.255, -0.262, -0.33, -0.34, -0.15], launcher: [0.245, -0.215, -0.25, -0.3, 0], monsoon: [0.215, -0.225, -0.33, -0.33, -0.08], raijin: [0.19, -0.19, -0.34, -0.27, -0.05] }[spec.id as 'mg'] as number[] | undefined; // Heavy ones: x, y, z at the hip, z when aiming, and how far over they lean
    const x = lerp(big?.[0] ?? (short ? 0.15 : 0.165), m.aside ?? 0, aim), y = lerp(big?.[1] ?? (short ? -0.142 : -0.165), -m.sight, aim), z = lerp(big?.[2] ?? (spec.id === 'shotgun' ? -0.3 : short ? -0.41 : -0.36), big?.[3] ?? (short ? -0.42 : spec.id === 'rifle' || spec.id === 'undertow' ? -0.335 : -0.37), aim);
    const work = spec.id === 'shotgun' && this.cooldown > 0 ? clamp(1 - Math.abs(spec.gap - this.cooldown - 0.5) * 5, 0, 1) : 0; // The pump, between two shots
    m.root.position.set(
      x + out * 0.05 + drift * 0.0018 - lean * 0.007 * loose + bobX * 0.7 + this.swayX * free + shake.x * 0.4 * free + gx - s * 0.05 * long + swing * 0.03,
      y - out * 0.085 - g.y * 0.5 + breathe + this.swayY * free + gy - stow * 0.32 - settle * 0.012 - shake.y * 0.8 * free - s * 0.045 + hop * 0.03 - thud * 0.016,
      z + out * 0.05 + stow * 0.05 + this.kickBack * (spec.id === 'launcher' || spec.id === 'raijin' ? 0.15 : spec.id === 'shotgun' ? 0.1 : spec.id === 'undertow' ? 0.092 : spec.id === 'rifle' ? 0.052 : 0.045) + gz + s * 0.05);
    m.root.rotation.set(
      this.kickBack * (spec.id === 'launcher' ? 0.34 : spec.id === 'shotgun' ? 0.2 : spec.id === 'undertow' || spec.id === 'raijin' ? 0.13 : spec.id === 'rifle' ? 0.062 : 0.09) * (1 - aim * 0.6) - stow * 0.75 - settle * 0.05 + sag * 0.0045 - work * 0.05 * loose + grx + out * 0.16 - s * 0.16 * long + hop * 0.07 - thud * 0.05,
      this.swayX * 1.4 * free + gry + stow * 0.45 + drift * 0.006 + this.kickBack * this.twist * 0.018 * loose + lerp(0.035, 0, aim) + s * 0.62 * long + swing * 0.07,
      -this.swayX * 1.6 * free + grz + (big?.[4] ?? 0) * loose + stow * 0.4 - lean * 0.045 * loose + drift * 0.007 + this.kickBack * this.twist * 0.06 * loose + work * 0.1 * loose + shake.roll * 0.6 * free + s * 0.2 + swing * 0.09);
    // A heavy weapon wanders about the eye, sight and all: it shoots where it points, not where the player looks
    if (spec.sway) { TURN.setFromEuler(EULER.set(this.wander.y, -this.wander.x, 0, 'YXZ')); m.root.position.applyQuaternion(TURN); m.root.quaternion.premultiply(TURN); }
    // For a med stim the whole gun goes down below the picture, muzzle first
    if (heal) { m.root.position.y -= heal.down * 0.4; m.root.position.z += heal.down * 0.08; m.root.rotation.x -= heal.down * 0.95; }
    // The left hand does the work of a reload; otherwise it rides on the gun, or on the pump of the shotgun.
    const ready = this.sinceShot > this.sinceOut && this.reloadLeft <= 0 ? rack(spec.id, this.sinceOut) : 0, pump = Math.max(work * 0.1, spec.id === 'shotgun' ? ready : 0);
    m.hand.position.set(load.hand[0], load.hand[1], load.hand[2] + pump); m.hand.rotation.set(load.hand[3], load.hand[4], load.hand[5]);
    if (m.arms) {
      const { right, left, poses } = m.arms, [a, b, t] = load.fingers;
      left.set(poses[a], poses[b], t); if (heal) this.bareArm(m, left, poses[a], heal.up); if (out) this.pointAt(m, left, poses[a], out); right.squeeze = clamp(1 - this.sinceShot * 9, 0, 1); right.set(m.arms.trigger);
      // Elbows stay at the player's sides, whatever the gun does
      m.root.updateMatrix(); M.copy(m.root.matrix).invert(); right.reach(E.copy(right.elbow).applyMatrix4(M));
      m.hand.updateMatrix(); left.reach(E.copy(left.elbow).applyMatrix4(M).applyMatrix4(M.copy(m.hand.matrix).invert()));
      if (heal) this.inject(m, right, left, heal);
    }
    if (this.stimTool) this.stimTool.root.visible = !!heal?.shown && this.alive;
    m.mag.visible = load.magShown && !(spec.rocket && !this.ammo[spec.id]!.mag && k < 0.2); m.mag.rotation.set(load.mag[3], load.mag[4], load.mag[5]);
    if (load.held) m.mag.position.set(...RELOADS[spec.id].grab).applyEuler(m.mag.rotation).multiplyScalar(-1).add(m.hand.position); else m.mag.position.set(load.mag[0], load.mag[1], load.mag[2]);
    const ammo = this.ammo[this.weapon]!;
    // An empty pistol stays open until it is charged again.
    const open = spec.id === 'pistol' && ammo.mag === 0 && k < 0.8 ? 0.034 : 0;
    m.counter?.show(ammo.mag, spec.mag, this.reloadLeft > 0 ? k : null);
    // The slide flies back with every shot and springs home; on the SMG it is the bolt handle that dances
    const [far, fast] = spec.id === 'pistol' ? [0.034, 0.03] : spec.id === 'smg' ? [0.024, 0.016] : spec.id === 'rifle' ? [0.05, 0.024] : spec.id === 'undertow' ? [0.062, 0.05] : spec.id === 'monsoon' ? [0.034, 0.022] : spec.id === 'raijin' ? [0.062, 0.1] : [0, 1], t = this.sinceShot - (spec.id === 'raijin' ? CYCLE : 0), cycle = far * (t < 0 ? 0 : t < fast ? t / fast : Math.max(0, 1 - (t - fast) / (fast * 2.2)));
    if (spec.spin) { const a = this.turned, h = m.axis ?? 0; m.slide.rotation.z = a; m.slide.position.set(h * Math.sin(a), h - h * Math.cos(a), load.slide); } else if (m.open) { m.open(load.slide); m.fold!(aim); (m.reticle!.material as THREE.ShaderMaterial).uniforms.uWay.value.set(Math.tan(this.wander.x), Math.tan(this.wander.y)); } else m.slide.position.z = Math.max(open, spec.id === 'shotgun' ? pump : Math.max(cycle, ready), load.slide); if (m.cover) m.cover(load.cover, load.bare); else if (m.handle) m.handle.position.z = Math.max(load.slide, ready);
    // A fresh magazine is full, or holds whatever was left in the pockets
    m.load?.(spec.belt ? this.fed : this.reloadLeft > 0 && k > RELOADS[spec.id].gone[0] ? Math.min(spec.mag, ammo.mag + ammo.reserve) : ammo.mag);
    if (m.heat) { const hot = Math.max(0, this.heat - 0.12); m.heat.visible = hot > 0.02; (m.heat.material as THREE.MeshBasicMaterial).color.set(spec.tracer).multiplyScalar(hot * 1.3); }
  }
}
