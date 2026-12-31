import * as THREE from 'three';
import type { WeaponId } from '../core/Save';
import type { CollisionWorld, P3 } from '../world/Collision';
import { shadowed, type Lamp, type LightPool } from '../world/LightPool';
import type { Materials } from '../world/materials';
import { clamp, damp, lerp, smooth } from '../world/random';
import type { EnemyKind } from './Enemy';
import { Body, COURIER, Fall, KNEEL, READY, RUN, between } from './figures';
import { weaponModel } from './weapons';

/**
 * How the player dies: time nearly stops, the view leaves the body, sees who fired, and rises until it looks down
 * on it. The menu then comes up over the picture, which goes on living behind it.
 */
export const MENU_AT = 2.7;
/** From here on a key brings the menu at once. Not earlier, or somebody still firing would never see any of it. */
export const SKIP_FROM = 0.8;
/** Below this much shake nothing may move: the scene is a cut to a still picture. */
export const STILL_BELOW = 0.05;
/** The light of the case on the courier's back beats three times, slower and weaker, and then only glows. */
export const BEATS = [0.42, 1.3, 2.4];
/** Roofs are cut away above this height, so guards keep their heads. */
export const CUT = 2.15;
const RISE = 2.4, HIGH = 4.3, BACK = 1.15, SWING = 1.2, LOST = 26;

/** Speed of the world, `t` seconds after the shot. */
export const pace = (t: number) => (t < 0.1 ? 0.06 : lerp(0.3, 1, smooth(0.9, 2, t)));

/** Where the camera is: metres behind the body and above its feet, how far it has turned towards the killer (0 to 1), how far it has gone on turning, and how far the picture has moved aside for the menu. */
export interface Shot { back: number; high: number; look: number; swing: number; drift: number; aside: number }
export function shotAt(t: number, eye: number, shake: number): Shot {
  const still = shake < STILL_BELOW, u = still ? 1 : 1 - (1 - clamp(t / RISE, 0, 1)) ** 3, on = still ? 0 : Math.max(0, t - RISE * 0.6) * shake;
  return {
    back: 2 * u * (1 - u) * 3.3 + u * u * BACK, high: eye + 2 * u * (1 - u) * 0.45 + u * u * (HIGH - eye) + Math.min(1.1, on * 0.05),
    look: still ? 1 : smooth(0, 0.6, t), swing: still ? 1 : smooth(0.05, 1.9, t), drift: on * 0.035, aside: still ? 1 : smooth(1.5, 2.9, t),
  };
}
/** Black over the picture: only for the cut that takes the place of the camera's flight. */
export const darkAt = (t: number, shake: number) => (shake < STILL_BELOW ? (t < 0.12 ? t / 0.12 : 1 - smooth(0.4, 0.9, t)) : 0);
/** Strength of the light on the case. */
export const glowAt = (t: number) => BEATS.reduce((a, b, i) => (t < b ? a : Math.max(a, (1 - i * 0.2) * Math.exp(-(t - b) * 4.5))), 0) * 0.75 + 0.3;

export type Killer = EnemyKind | 'gunship';
/** One line for the menu. `left` counts everybody who was still standing. */
export function howItEnded(by: Killer, metres: number, left: number): string {
  const who = { guard: 'A guard', heavy: 'The heavy', drone: 'A drone', gunship: 'The gunship', runner: 'A runner', marksman: 'A marksman' }[by], shot = by === 'runner' ? 'A runner got to you with the knife.' : `${who} shot you from ${Math.max(1, Math.round(metres))} m.`;
  return by === 'gunship' || left < 1 ? shot : left === 1 ? `${shot} It was the last one.` : `${shot} ${left} were left.`;
}

export interface Death {
  pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; eye: number; crouch: number; weapon: WeaponId;
  /** Who fired, and where from. */
  from: P3; by: Killer;
}

const UP = new THREE.Vector3(0, 1, 0), basis = new THREE.Matrix4();

/**
 * What is drawn over people's heads near a place: awnings, beams, lintels. Four numbers each: min x, max x, min z, max z.
 * Many of these are not solid, so rays through the solid world miss them. Walls are left out. Done once, in the frozen moment.
 */
function overhead(scene: THREE.Scene, at: P3, floor: number): number[] {
  const out: number[] = [], near = new THREE.Box3(new THREE.Vector3(at.x - 4, floor + CUT, at.z - 4), new THREE.Vector3(at.x + 4, floor + HIGH + 0.6, at.z + 4)), box = new THREE.Box3(), m = new THREE.Matrix4();
  scene.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.SkinnedMesh || Array.isArray(o.material) || o.material.transparent) return;
    const g = o.geometry as THREE.BufferGeometry; if (!g.boundingBox) g.computeBoundingBox();
    const n = o instanceof THREE.InstancedMesh ? o.count : 1;
    for (let i = 0; i < n; i++) {
      if (o instanceof THREE.InstancedMesh) { o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); } else m.copy(o.matrixWorld);
      if (box.copy(g.boundingBox!).applyMatrix4(m).intersectsBox(near)) lids(g, m.elements, near, out);
    }
  });
  return out;
}
/** The triangles of one shape that face up or down and lie inside `b`. */
function lids(g: THREE.BufferGeometry, e: number[], b: THREE.Box3, out: number[]) {
  const p = g.attributes.position, index = g.index, n = index ? index.count : p.count, X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0];
  for (let i = 0; i + 2 < n; i += 3) {
    for (let k = 0; k < 3; k++) { const v = index ? index.getX(i + k) : i + k, x = p.getX(v), y = p.getY(v), z = p.getZ(v); X[k] = e[0] * x + e[4] * y + e[8] * z + e[12]; Y[k] = e[1] * x + e[5] * y + e[9] * z + e[13]; Z[k] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
    const y0 = Math.min(Y[0], Y[1], Y[2]), y1 = Math.max(Y[0], Y[1], Y[2]); if (y1 < b.min.y || y0 > b.max.y) continue;
    const x0 = Math.min(X[0], X[1], X[2]), x1 = Math.max(X[0], X[1], X[2]), z0 = Math.min(Z[0], Z[1], Z[2]), z1 = Math.max(Z[0], Z[1], Z[2]); if (x1 < b.min.x || x0 > b.max.x || z1 < b.min.z || z0 > b.max.z) continue;
    const ax = X[1] - X[0], ay = Y[1] - Y[0], az = Z[1] - Z[0], bx = X[2] - X[0], by = Y[2] - Y[0], bz = Z[2] - Z[0], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    if (Math.abs(ny) > 0.35 * Math.hypot(nx, ny, nz)) out.push(x0, x1, z0, z1);
  }
}

export class LastLook {
  t = 0;
  readonly root: THREE.Group;
  /** The middle of the body, for whoever comes to look at it. */
  readonly middle = new THREE.Vector3();
  /** Which way it lies, from the hips to the chest. */
  readonly axis = new THREE.Vector3();
  /** Set in the frame in which the body lands. */
  landed = false;
  private body: Body;
  private fall: Fall;
  private lamp: Lamp;
  private down = false;
  private gone = false;
  private focus = new THREE.Vector3();
  private target = new THREE.Vector3();
  private from = new THREE.Quaternion();
  private fov: number;
  private near: number;
  private turn: number;
  private room = 9;
  private floor: number;
  /** Something hangs over the body that is drawn but not solid, like an awning. */
  private covered = false;
  private lids: number[];
  /** 1 under a roof, where the camera hangs straight above, so that the cut through the roof is level. */
  private indoors = 0;

  constructor(private d: Death, mats: Materials, scene: THREE.Scene, private world: CollisionWorld, private lights: LightPool, cam: THREE.PerspectiveCamera, private shake: number) {
    this.body = new Body(mats, COURIER); this.root = this.body.root;
    const run = Math.hypot(d.vel.x, d.vel.z) > 5.5;
    this.body.pose(between(run ? RUN : READY, KNEEL, run ? 0 : d.crouch * 0.85));
    this.body.bones.gun.add(weaponModel(d.weapon, mats, false).root);
    this.root.position.copy(d.pos); this.root.rotation.y = d.yaw; shadowed(this.root); this.root.userData.moves = true; scene.add(this.root);
    const c = Math.cos(d.yaw), s = Math.sin(d.yaw), dx = d.pos.x - d.from.x, dz = d.pos.z - d.from.z, l = Math.hypot(dx, dz) || 1, inBody = (x: number, z: number) => ({ x: x * c - z * s, z: x * s + z * c });
    this.fall = new Fall(this.body, { ...inBody(d.vel.x, d.vel.z), y: d.vel.y }, inBody(dx / l, dz / l), { x: Math.random() < 0.5 ? -0.1 : 0.1, y: 1.28 }, 1.15);
    this.floor = this.under(d.pos.x, d.pos.y, d.pos.z); if (d.pos.y - this.floor > 6) this.floor = world.level;
    this.lids = overhead(scene, d.pos, this.floor);
    // The view turns towards the killer, but never so far that it makes anybody dizzy
    const to = Math.atan2(dx, dz) - d.yaw; this.turn = clamp(Math.atan2(Math.sin(to), Math.cos(to)), -SWING, SWING) * (shake < STILL_BELOW ? 1 : Math.min(1, 0.3 + shake));
    this.lamp = lights.add({ x: d.pos.x, y: d.pos.y + 1, z: d.pos.z, color: '#ffc27a', power: 0, range: 8, matters: 9 });
    this.from.copy(cam.quaternion); this.fov = cam.fov; this.near = cam.near;
    this.focus.copy(cam.position); this.middle.set(d.pos.x, this.floor + 0.3, d.pos.z);
    this.target.copy(cam.position).addScaledVector(new THREE.Vector3(-s, -0.6, -c), 1.2);
    if (this.still) { this.focus.copy(this.middle); this.target.copy(this.middle); }
  }

  private get still() { return this.shake < STILL_BELOW; }
  private under(x: number, y: number, z: number) { const h = this.world.raycast({ x, y: y + 0.3, z }, { x: 0, y: -1, z: 0 }, 60); return h ? y + 0.3 - h.dist : y - 60; }

  /** `real` is what passed for the player, `dt` what passed in the slowed world. */
  update(real: number, dt: number) {
    this.t += real;
    const { root } = this, c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y), o = root.position, out = (p: P3) => ({ x: o.x + p.x * c + p.z * s, y: o.y + p.y, z: o.z + p.z * c - p.x * s });
    if (!this.gone) this.fall.update(dt, (a, b) => this.world.clear(out(a), out(b)), (p) => { const w = out(p); return this.under(w.x, w.y, w.z) - o.y; });
    const hips = this.body.bones.hips.position, chest = this.body.bones.chest.position, m = out({ x: (hips.x + chest.x) / 2, y: (hips.y + chest.y) / 2, z: (hips.z + chest.z) / 2 });
    this.middle.set(m.x, m.y, m.z); this.axis.set((chest.x - hips.x) * c + (chest.z - hips.z) * s, 0, (chest.z - hips.z) * c - (chest.x - hips.x) * s).normalize();
    this.gone ||= m.y < this.floor - LOST; // Into the lights between the towers
    const low = m.y < this.floor + 0.42; this.landed = low && !this.down; this.down ||= low;
    Object.assign(this.lamp, { x: m.x, y: m.y + 1.5, z: m.z, power: this.gone ? 0 : 26 * glowAt(this.t) });
  }

  /** Puts the camera where it belongs at this moment. */
  frame(real: number, cam: THREE.PerspectiveCamera) {
    const { floor, middle } = this, q = shotAt(this.t, this.d.eye, this.shake), yaw = this.d.yaw + this.turn * q.swing + q.drift, ahead = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    // A body that goes over an edge is followed with the eyes only
    const k = this.still ? 99 : 5, far = Math.hypot(middle.x - this.d.pos.x, middle.z - this.d.pos.z), hold = far > 2.5 ? 2.5 / far : 1;
    this.focus.x = damp(this.focus.x, lerp(this.d.pos.x, middle.x, hold), k, real); this.focus.z = damp(this.focus.z, lerp(this.d.pos.z, middle.z, hold), k, real);
    this.target.x = damp(this.target.x, middle.x, k * 1.6, real); this.target.y = damp(this.target.y, middle.y, k * 1.6, real); this.target.z = damp(this.target.z, middle.z, k * 1.6, real);
    // Never backwards through a wall. A roof is no obstacle: whatever is above head height is cut away.
    const chest = { x: this.focus.x, y: floor + 1.35, z: this.focus.z }, wall = this.world.raycast(chest, { x: -ahead.x, y: 0, z: -ahead.z }, 3.2), roof = this.world.raycast({ ...chest, y: floor + 0.6 }, UP, HIGH), cut = roof ? Math.min(CUT, 0.6 + roof.dist - 0.12) : CUT;
    if (!this.covered) {
      const r = 0.55, a = cam.position, x0 = Math.min(a.x, middle.x) - r, x1 = Math.max(a.x, middle.x) + r, z0 = Math.min(a.z, middle.z) - r, z1 = Math.max(a.z, middle.z) + r, l = this.lids;
      if (this.t > 0.6 || this.still) for (let i = 0; i < l.length && !this.covered; i += 4) this.covered = l[i] < x1 && l[i + 1] > x0 && l[i + 2] < z1 && l[i + 3] > z0;
    }
    this.indoors = damp(this.indoors, roof || this.covered ? 1 : 0, 4, this.still ? 9 : real);
    this.room = damp(this.room, wall ? Math.max(0.1, wall.dist - 0.35) : 9, this.room > (wall?.dist ?? 9) ? 30 : 4, real);
    cam.position.set(this.focus.x, floor + q.high, this.focus.z).addScaledVector(ahead, -Math.min(q.back * (1 - 0.75 * this.indoors * smooth(0.6, 1.8, this.still ? 9 : this.t)), this.room));
    // "Up" in the picture is the way the camera faces, so nothing flips when it looks straight down
    const z = cam.position.clone().sub(this.target).normalize(), x = ahead.clone().add(UP).cross(z).normalize();
    cam.quaternion.setFromRotationMatrix(basis.makeBasis(x, z.clone().cross(x), z)); if (q.look < 1) cam.quaternion.copy(this.from.clone().slerp(cam.quaternion, q.look));
    const over = (cam.position.y - floor - cut) * Math.max(0.2, z.y) - Math.hypot(cam.position.x - this.focus.x, cam.position.z - this.focus.z) * -Math.hypot(z.x, z.z); cam.near = Math.max(0.04, roof || this.covered ? over : Math.min(0.5, over));
    cam.fov = this.still ? 47 : lerp(this.fov, 47, smooth(0, 1.6, this.t));
    // The menu stands on the left, so the body moves to the right
    const a = cam.aspect; cam.setViewOffset(a, 1, a > 1.2 ? -0.19 * a * q.aside : 0, 0, a, 1); cam.updateProjectionMatrix();
    this.root.visible = !this.gone && (this.t > 0.4 || q.back > 0.5); // Nobody wants to see a head from inside
    return yaw;
  }

  dispose(cam: THREE.PerspectiveCamera) { cam.near = this.near; cam.clearViewOffset(); cam.updateProjectionMatrix(); this.lights.lamps.splice(this.lights.lamps.indexOf(this.lamp), 1); }
}
