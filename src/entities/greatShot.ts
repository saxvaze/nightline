import * as THREE from 'three';
import type { WeaponId } from '../core/Save';
import type { CollisionWorld, P3 } from '../world/Collision';
import type { Lamp, LightPool } from '../world/LightPool';
import type { Materials } from '../world/materials';
import { clamp, lerp, smooth } from '../world/random';
import { SURF, Sculpt, tube } from '../world/sculpt';
import type { Effects } from './Effects';
import type { Enemy } from './Enemy';
import { AIM, Body, COURIER, KNEEL, between } from './figures';
import { weaponModel } from './weapons';

/**
 * A long headshot that kills is shown from outside: the courier fires, the view flies beside the bullet, the target is
 * thrown off its feet, and the player is back behind the gun before the fight has gone cold.
 */
export const FAR = 16;
/** Inside a train even this is far. */
export const FAR_INSIDE = 12.5;
/** Seconds until the next one. Sooner for a clearly longer shot, and for one that ends the fight. */
export const REST = 40, SOON = 12;
/** The bullet arrives, and the view goes back. All in real seconds. It interrupts a fight, so never let this grow past 3. */
export const LAND = 1.15, DONE = 2.45;
/** Without shaking nothing flies: the scene starts here, as a still view of the target. */
export const STILL_FROM = 0.78;
const STILL_BELOW = 0.05, START = 1, END = 1.1, SETOFF = 0.34, BRAKE = LAND - 0.22;

export const FAR_SCOPED = 60;
export const worthy = (s: { dist: number; since: number; best: number; lastFoe: boolean; inside?: boolean; /** Through the scope, where every shot is a long one: then only the last of a group counts, and a really long way. */ scoped?: boolean }) =>
  s.scoped ? s.dist >= FAR_SCOPED && s.lastFoe && s.since >= SOON : s.dist >= (s.inside ? FAR_INSIDE : FAR) && (s.since >= REST || (s.since >= SOON && (s.lastFoe || s.dist > s.best + 4)));

/** Speed of the world, `t` seconds after the shot. */
export const pace = (t: number) => (t < 0.06 ? 0.3 : t < LAND ? 0.035 : t < LAND + 0.12 ? 0.07 : lerp(0.36, 0.9, smooth(0.12, 1.1, t - LAND)));

/** How far the bullet has come: slowly out of the barrel, fast over the distance, slowly up to the target. */
export function travel(t: number, dist: number): number {
  if (t >= LAND) return dist;
  if (t < SETOFF) return START * (t / SETOFF) ** 1.4;
  if (t > BRAKE) return dist - END * (1 - (t - BRAKE) / (LAND - BRAKE));
  const u = (t - SETOFF) / (BRAKE - SETOFF), way = dist - START - END, even = Math.min(1, (4.5 * (BRAKE - SETOFF)) / way); // Never standing still where the parts meet
  return START + way * lerp(smooth(0, 1, u), u, even);
}
/** 0 beside the bullet, 1 at the place from where the hit is seen. */
export const rideAt = (t: number, shake: number) => (shake < STILL_BELOW ? 1 : smooth(BRAKE - 0.16, LAND + 0.04, t));
/** Black over the picture, for the cuts. */
export const dimAt = (t: number, shake: number) => Math.max(smooth(DONE - 0.09, DONE, t), shake < STILL_BELOW ? 1 - smooth(STILL_FROM, STILL_FROM + 0.12, t) : 0);

/** How much room there is on one side of the way, as a smooth function of the metres travelled. */
export function roomAlong(world: CollisionWorld, from: P3, d: P3, dist: number, side: P3, want: number): (s: number) => number {
  const n = Math.max(4, Math.ceil(dist / 0.4)), step = dist / n, raw: number[] = [];
  for (let i = 0; i <= n; i++) { const s = i * step, h = world.raycast({ x: from.x + d.x * s, y: from.y + d.y * s, z: from.z + d.z * s }, side, want + 0.3); raw.push(h ? Math.max(0.05, Math.min(want, h.dist - 0.3)) : want); }
  // Narrow places are felt early and left late; the camera hangs a little behind the bullet
  const w = Math.ceil(1.3 / step), low = raw.map((_, i) => Math.min(...raw.slice(Math.max(0, i - w * 2), i + w * 2 + 1))), even = low.map((_, i) => { const p = low.slice(Math.max(0, i - w), i + w + 1); return p.reduce((a, b) => a + b, 0) / p.length; });
  return (s) => { const k = clamp(s / step, 0, n), i = Math.min(n - 1, Math.floor(k)); return lerp(even[i], even[i + 1], k - i); };
}

const UP = new THREE.Vector3(0, 1, 0);
export interface Shot {
  from: THREE.Vector3; to: THREE.Vector3; target: Enemy; weapon: WeaponId; tint: string;
  /** The player, who is seen firing. */
  at: THREE.Vector3; yaw: number; crouch: number;
  others: THREE.Vector3[];
  /** Everything the hit does, held back until the bullet is there. */
  land: () => void;
}

/** What the scene needs, made once with the mission so that nothing has to be built in the middle of a fight. */
export class ShotProps {
  readonly root = new THREE.Group();
  readonly slug: THREE.Group;
  readonly body: Body;
  private guns = new Map<WeaponId, ReturnType<typeof weaponModel>>();

  constructor(private mats: Materials) {
    this.body = new Body(mats, COURIER);
    const s = new Sculpt(), steel = 0xc9ccd2, brass = 0xc98a3a;
    // Lies along z, point first. Larger than life, or it would be a dot
    s.add(tube([[0, 0.017, 0.017], [0.004, 0.0195, 0.0195], [0.05, 0.0195, 0.0195], [0.066, 0.0172, 0.0172], [0.083, 0.0118, 0.0118], [0.095, 0.0048, 0.0048], [0.098, 0.001, 0.001]], { seg: 28 }), SURF.steel, steel, { rx: Math.PI / 2 }, 60);
    for (const z of [0.012, 0.021, 0.03]) s.rod(SURF.alu, brass, 0, 0, z, 0.0203, 0.0045, { axis: 'z', seg: 28 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; s.box(SURF.rubber, 0x15171b, Math.cos(a) * 0.0195, Math.sin(a) * 0.0195, 0.043, 0.0016, 0.0042, 0.014, { rz: a, r: 0.0004 }); } // Cut by the rifling, so that it is seen to spin
    s.rod(SURF.glow, 0xffffff, 0, 0, -0.0015, 0.013, 0.003, { axis: 'z', seg: 20 });
    this.slug = s.build(mats.model); this.slug.traverse((o) => { o.userData.noShadow = true; });
    this.root.add(this.body.root, this.slug); this.root.visible = false;
  }
  /** Puts the gun in the hands of the courier and gives back the end of its barrel, in the world. */
  hold(id: WeaponId): THREE.Vector3 {
    let g = this.guns.get(id); if (!g) { this.guns.set(id, (g = weaponModel(id, this.mats, false))); this.body.bones.gun.add(g.root); }
    for (const [k, m] of this.guns) m.root.visible = k === id;
    this.body.root.updateMatrixWorld(true); return g.root.localToWorld(g.muzzle.clone());
  }
}

export class GreatShot {
  t: number;
  landed = false;
  readonly dist: number;
  readonly target: Enemy;
  /** Which way the bullet flies. */
  readonly dir: THREE.Vector3;
  private side = new THREE.Vector3();
  private flat: THREE.Vector3;
  private room: (s: number) => number;
  private stand: THREE.Vector3;
  private look = new THREE.Vector3();
  private at = new THREE.Vector3();
  private was = new THREE.Vector3();
  private tip: THREE.Vector3;
  private lamp: Lamp;
  private fov: number;
  private ring = 0;
  /** There is no room beside the player to see them fire: then the view starts behind the bullet. */
  private tight: boolean;

  /** Finds a place to see the hit from. None: then this shot is not shown. */
  static place(world: CollisionWorld, d: Shot): { side: THREE.Vector3; stand: THREE.Vector3; room: (s: number) => number } | null {
    const dir = d.to.clone().sub(d.from), dist = dir.length(); dir.divideScalar(dist);
    const flat = new THREE.Vector3(dir.x, 0, dir.z).normalize(), right = new THREE.Vector3(-flat.z, 0, flat.x), foot = d.target.pos, tall = d.target.spec.scale;
    let best: { side: THREE.Vector3; stand: THREE.Vector3; room: (s: number) => number } | null = null, most = 0;
    for (const e of [1, -1]) {
      const side = right.clone().multiplyScalar(e), room = roomAlong(world, d.from, dir, dist, side, 1.75);
      let open = 0; for (let s = 0; s <= dist; s += 0.5) open += Math.min(1, room(s)); open /= dist * 2;
      for (const [turn, r] of [[0.1, 3.3], [-0.25, 3.3], [0.5, 3.3], [0.1, 2.7], [0.5, 2.7], [0.1, 2.3], [0.5, 2.3], [0.85, 2.6], [1.1, 2.2], [0.3, 1.8], [0.9, 1.8], [1.25, 2.2]]) {
        const out = side.clone().multiplyScalar(Math.cos(turn)).addScaledVector(flat, -Math.sin(turn)), stand = new THREE.Vector3(foot.x, foot.y + 1.02 * tall, foot.z).addScaledVector(out, r);
        const back = foot.clone().addScaledVector(flat, 1.5), sees = (p: THREE.Vector3, y: number) => world.clear(stand, { x: p.x, y: foot.y + y * tall, z: p.z });
        if (!sees(foot, 1.65) || !sees(foot, 0.95) || !world.clear({ x: foot.x, y: stand.y, z: foot.z }, stand.clone().addScaledVector(out, 0.3)) || d.others.some((p) => Math.hypot(p.x - stand.x, p.z - stand.z) < 0.8)) continue;
        const score = open * 2 + 1 + (sees(foot, 0.3) ? 0.6 : 0) + (sees(back, 0.6) ? 0.9 : 0) + r * 0.35 - Math.abs(turn - 0.15) * 0.7 - (d.others.some((p) => clearOf(stand, foot, p) < 0.45) ? 0.8 : 0);
        if (score > most) { most = score; best = { side, stand, room }; }
      }
    }
    return best;
  }

  constructor(private d: Shot, spot: NonNullable<ReturnType<typeof GreatShot.place>>, private props: ShotProps, private world: CollisionWorld, private lights: LightPool, private fx: Effects, cam: THREE.PerspectiveCamera, private shake: number) {
    this.target = d.target; this.dir = d.to.clone().sub(d.from); this.dist = this.dir.length(); this.dir.divideScalar(this.dist);
    this.flat = new THREE.Vector3(this.dir.x, 0, this.dir.z).normalize(); this.side.copy(spot.side); this.stand = spot.stand; this.room = spot.room; this.fov = cam.fov;
    this.t = this.still ? STILL_FROM : 0;
    const { body } = props, pitch = Math.asin(this.dir.y), pose = between(AIM, KNEEL, d.crouch * 0.85);
    // Leans into the shot: up or down with the whole upper body
    body.pose({ ...pose, chestPitch: pose.chestPitch + pitch * 0.7, headPitch: pose.headPitch + pitch * 0.7, gunPitch: AIM.gunPitch + pitch, gun: between(AIM, KNEEL, d.crouch * 0.4).gun, gunYaw: AIM.gunYaw });
    body.root.position.copy(d.at); body.root.rotation.y = Math.atan2(-this.dir.x, -this.dir.z); props.root.visible = true; this.tight = this.room(0) < 1.05; body.root.visible = !this.still && !this.tight;
    this.tip = props.hold(d.weapon); this.at.copy(this.point(travel(this.t, this.dist))); this.was.copy(this.at);
    this.lamp = lights.add({ x: this.at.x, y: this.at.y, z: this.at.z, color: d.tint, power: 9, range: 6, matters: 30 });
    if (!this.still) fx.muzzle(this.tip, this.dir, d.tint, 0.55, 26);
  }

  private get still() { return this.shake < STILL_BELOW; }
  /** Leaves from the barrel that is seen, and joins the true line after a few metres. */
  private point(s: number, out = new THREE.Vector3()) { return out.copy(this.d.from).addScaledVector(this.dir, s).lerp(this.tip.clone().addScaledVector(this.dir, s), 1 - smooth(0.5, 5, s)); }
  get speed() { return pace(this.t); }
  get over() { return this.t >= DONE; }
  end() { this.t = DONE; }

  update(real: number) {
    this.t += real;
    const { d, fx } = this, s = travel(this.t, this.dist), at = this.point(s, this.at), { slug } = this.props;
    if (this.t >= LAND) { if (!this.landed) { this.landed = true; slug.visible = false; d.land(); } this.follow(real); return; }
    slug.visible = true; slug.position.copy(at); slug.lookAt(this.look.copy(at).add(this.dir)); slug.rotateZ(this.t * 26);
    const tail = this.look.copy(at).addScaledVector(this.dir, -0.01);
    fx.wake(this.was, tail, d.tint); this.was.copy(tail);
    if ((this.ring -= real) <= 0) { this.ring = 0.075; fx.shock(at, this.dir, d.tint); }
    Object.assign(this.lamp, { x: at.x, y: at.y + 0.25, z: at.z });
  }

  /** After the hit: light on the falling body, and its gear shorting out. */
  private follow(real: number) {
    const m = this.target.middle(), r = (k: number) => (Math.random() - 0.5) * 2 * k;
    Object.assign(this.lamp, { x: m.x + this.side.x * 1.6 - this.flat.x * 0.7, y: m.y + 1.3, z: m.z + this.side.z * 1.6 - this.flat.z * 0.7, color: '#dce8ff', power: 15, range: 7 });
    if ((this.ring -= real) > 0 || this.t > LAND + 0.8) return;
    this.ring = 0.05; this.fx.arc({ x: m.x + r(0.3), y: m.y + r(0.4), z: m.z + r(0.3) }, { x: m.x + r(0.35), y: m.y + r(0.5), z: m.z + r(0.35) }, new THREE.Color(this.d.tint), 0.05, 0.09);
  }

  /** Puts the camera where it belongs at this moment. */
  frame(cam: THREE.PerspectiveCamera) {
    const { t, side, flat } = this, k = rideAt(t, this.shake), s = travel(t, this.dist), go = this.tight ? 1 : smooth(0.12, 0.55, t), want = lerp(1.7, 0.72, go), wide = Math.min(want, this.room(s)), after = Math.max(0, t - LAND), e = this.target;
    // Beside the bullet. Where it is narrow, behind it instead
    cam.position.copy(this.at).addScaledVector(side, wide).addScaledVector(flat, lerp(0.45, -0.5, go) - (want - wide) * 1.1); cam.position.y += lerp(0.02, 0.1, go);
    this.look.copy(this.at).addScaledVector(this.dir, lerp(-0.42, 0.55, go));
    if (k > 0) {
      const head = e.eye(), mid = e.middle(), low = smooth(0.1, 0.85, after), aim = head.lerp(mid, 0.35 + 0.45 * low); if (!this.landed) aim.lerp(this.at, 0.3 * (1 - k));
      if (this.still) aim.set(e.pos.x, e.pos.y + 0.95 * e.spec.scale, e.pos.z).addScaledVector(flat, 0.6); // Not even a turn of the head
      const near = this.stand.clone().lerp(aim, this.still ? 0 : 0.2 * Math.min(1, this.shake) * smooth(0, 1.4, after)); cam.position.lerp(near, k); this.look.lerp(aim, k);
    }
    cam.up.copy(UP); cam.lookAt(this.look); cam.fov = lerp(lerp(44, 58, go), 50, k); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    return Math.atan2(-(this.look.x - cam.position.x), -(this.look.z - cam.position.z));
  }

  dispose(cam: THREE.PerspectiveCamera) { this.props.root.visible = false; cam.fov = this.fov; cam.updateProjectionMatrix(); this.lights.lamps.splice(this.lights.lamps.indexOf(this.lamp), 1); void this.world; }
}

/** How far somebody stands from the line between two points, seen from above. */
function clearOf(a: P3, b: P3, p: P3) { const x = b.x - a.x, z = b.z - a.z, k = clamp(((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1), 0, 1); return Math.hypot(a.x + x * k - p.x, a.z + z * k - p.z); }
