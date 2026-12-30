import * as THREE from 'three';
import type { Materials } from '../world/materials';
import { clamp, damp, smooth } from '../world/random';
import { SURF, Sculpt, type V3 } from '../world/sculpt';
import { REST, actPose, follow, mix, mouthAt, type Act, type Pose } from './acting';
import { Arm, bareHand, curl, grasp, idlePose } from './hands';
import { NAPE, Room, WAIST, bends, limb, reach, type Limb } from './makoArms';
import { ANKLE, APART, BONES, HIP, KNEE, binding, outfit, type Bone } from './makoCoat';
import { Head, SKIN } from './makoHead';

/** What Mako can notice in one frame. */
export interface Cue {
  /** The player's eyes. */
  eye: THREE.Vector3;
  /** What Mako is saying right now, and how long ago it began. */
  line: { text: string; act?: Act; t: number; secs: number; /** When each word is heard, if the line has a recording. */ said?: readonly (readonly [number, number])[] } | null;
  /** Where the nearest enemy is. */
  threat: THREE.Vector3 | null;
}

/** The cup: its middle is the origin. The right hand closes round it by itself, so no finger passes through or hangs in the air. */
const CUP = { r: 0.035, high: 0.108 };
const held = () => grasp(1, { wrist: [0.058, -0.012, 0.074], fore: [-0.16, 0.13, -1], back: [1, 0.05, -0.12], tips: { 0: [-0.016, 0.022, 0.036] } }, [{ at: [0, 0, 0], half: [CUP.r, 0.09, CUP.r], r: CUP.r - 0.0005 }]);
function cup(s: Sculpt) {
  const h = CUP.high / 2;
  s.rod(SURF.polymer, 0xe9e2d2, 0, 0, 0, CUP.r - 0.0055, h * 2, { top: CUP.r, seg: 28 }); s.add(new THREE.TorusGeometry(CUP.r, 0.0017, 6, 28).rotateX(Math.PI / 2), SURF.polymer, 0xf2ecdd, { y: h }); s.rod(SURF.polymer, 0x24130b, 0, h - 0.0025, 0, CUP.r - 0.0014, 0.006, { seg: 24 });
  s.rod(SURF.cloth, 0x9c6a3e, 0, 0.004, 0, CUP.r - 0.0024, 0.046, { top: CUP.r + 0.0004, seg: 28 }); s.rod(SURF.polymer, 0xc8372a, 0, -0.036, 0, CUP.r - 0.0042, 0.012, { top: CUP.r - 0.0034, seg: 28 }); // Card sleeve against the heat, a red band
}

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), basis = new THREE.Matrix4(), turn = new THREE.Euler(0, 0, 0, 'YXZ'), spin = new THREE.Quaternion(), hip = new THREE.Vector3(), foot = new THREE.Vector3(), knee = new THREE.Vector3(), back = new THREE.Vector3();
/** Points the -y axis of a bone from one joint to the next, with its +z axis on the side of `side`. */
function aim(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, side: THREE.Vector3) {
  const y = v1.subVectors(from, to).normalize(), z = v2.copy(side).addScaledVector(y, -side.dot(y)).normalize(), x = v3.crossVectors(y, z);
  o.position.copy(from); o.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
}
/** Seconds to go from one thing to the next. */
const OVER = 0.5;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const some = (a: number, b: number) => a + Math.random() * (b - a);
/** A blink: shut in a twentieth of a second, open again in three. */
const SHUTS = 0.2, lidAt = (left: number) => { const t = SHUTS - left; return left <= 0 ? 0 : t < 0.055 ? smooth(0, 0.055, t) : 1 - smooth(0.075, SHUTS, t); };

/** Mako, the fixer: long coat, orange scarf, a cup that never spills. Breathes, shifts from foot to foot, looks, talks, waves and ducks. */
export class Mako {
  readonly root = new THREE.Group();
  /** Used by the test camera to hold a pose still. */
  hold: { act: Act; k: number } | null = null;
  /** Everything above the feet, measured as it stands: the ground is at y 0 while nothing moves. */
  private trunk = new THREE.Group(); private bones = {} as Record<Bone, THREE.Bone>; private grip = new THREE.Group();
  private head: Head; private left: Arm; private right: Arm;
  private leftPose = idlePose(); private rightPose = held(); private rightShown = held(); private wristAt = this.rightPose.at.clone(); private wristTurn = this.rightPose.turn.clone();
  /** Where both arms are, for the tests too. */
  readonly arms: [Limb, Limb] = [limb(), limb()]; readonly room = new Room();
  private bind = binding();
  private clock = Math.random() * 10;
  private pose: Pose = structuredClone(REST);
  private act: { name: Act; t: number; secs: number } | null = null;
  /** Where the body was when it last changed its mind, and how long ago: whoever breaks off a gesture brings the hand over, it does not jump. */
  private from: Pose = structuredClone(REST); private since = 9; private doing: object | string | null = null;
  private said = ''; private greeted = false; private nextIdle = some(2.5, 5); private lastIdle = '';
  private look = new THREE.Vector3(); private lookFor = 0; private aside = 0; private nextAside = 4;
  private headYaw = 0; private headPitch = 0; private chestYaw = 0; private eyeYaw = 0; private eyePitch = 0;
  private blink = 0; private nextBlink = 1; private dart = [0, 0]; private nextDart = 0;
  /** Which foot carries the weight: -1 the left, 1 the right. `lean` follows `foot` softly. */
  private onto = Math.random() < 0.5 ? -1 : 1; private carry = 0; private weight = 0; private nextShift = some(4, 8);
  private stride = 0; private pace = 0; private swing: [number, number] = [0, 0]; private swingV = [0, 0]; private was = new THREE.Vector3();
  private low = 0; private peek = 0; private nextPeek = 2; private scare = 0; private voice = 0; private stress = 0; private gasp = 0;
  private hiding = false; private goal: { x: number; z: number } | null = null;
  private smile = 0;

  constructor(mats: Materials, x: number, z: number, private yaw: number, private floor = 0.16) {
    const { bones, bind, trunk } = this;
    for (const n of BONES) { const b = new THREE.Bone(); bones[n] = b; b.position.setFromMatrixPosition(bind[n]); b.quaternion.setFromRotationMatrix(bind[n]); }
    trunk.add(...BONES.filter((n) => n !== 'tail' && n !== 'tip').map((n) => bones[n])); bones.chest.add(bones.tail); bones.tail.add(bones.tip); bones.tip.position.sub(bones.tail.position);
    const body = new THREE.SkinnedMesh(outfit(), mats.model); body.bind(new THREE.Skeleton(BONES.map((n) => bones[n]), BONES.map((n) => bind[n].clone().invert())), new THREE.Matrix4()); body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.25); body.name = 'body';
    this.head = new Head(mats); this.head.group.rotation.order = 'YXZ';
    const skin = bareHand(SKIN); this.left = new Arm(mats.model, -1, this.leftPose, skin); this.right = new Arm(mats.model, 1, this.rightPose, skin);
    const s = new Sculpt(); cup(s); this.grip.add(s.build(mats.model)); this.grip.name = 'cup';
    trunk.add(this.head.group, this.left.root, this.right.root, this.grip); this.root.add(trunk, body);
    this.root.userData.moves = true; this.root.position.set(x, floor, z); this.root.rotation.y = yaw; this.was.copy(this.root.position); this.look.set(x - 6, 1.5, z + 6);
  }

  get pos() { return this.root.position; }
  get moving() { return !!this.goal; }
  /** Where the steam rises, in the world. */
  cup(out: THREE.Vector3) { return this.grip.localToWorld(out.set(0, 0.066, 0)); }

  /** Runs to a safe spot and ducks. `now` puts Mako there at once, for loading a checkpoint. */
  hide(x: number, z: number, now = false) {
    this.hiding = true; this.act = null; this.greeted = true;
    if (now) { this.root.position.set(x, this.floor, z); this.was.copy(this.root.position); this.goal = null; this.low = 1; } else this.goal = { x, z };
  }
  rise() { this.hiding = false; this.nextIdle = some(2, 5); }
  /** Shots nearby. */
  flinch() { this.scare = Math.max(this.scare, 0.4); }
  play(name: Act, secs: number) { this.act = { name, t: 0, secs }; }

  update(dt: number, cue: Cue) {
    const { root } = this, p = root.position, dx = cue.eye.x - p.x, dz = cue.eye.z - p.z, dist = Math.hypot(dx, dz);
    if (dist > 90) return;
    this.clock += dt; const t = this.clock, line = cue.line, talking = !!line;

    // ---- What to do ----
    if (line && line.text !== this.said) { this.said = line.text; this.gasp = 1; if (!this.hiding) this.play(line.act ?? (Math.random() < 0.5 ? 'explain' : 'shrug'), line.secs * 0.95); }
    if (!line) this.said = '';
    if (!this.hiding && !this.goal) {
      if (!this.greeted && dist < 24 && !talking) { this.greeted = true; this.play('wave', 3); }
      if (!this.act && !talking && (this.nextIdle -= dt) <= 0) { this.nextIdle = some(3.5, 8); const [name, secs] = this.idle(); this.play(name, secs); }
    }
    if (this.act && (this.act.t += dt) >= this.act.secs) this.act = null;
    if (this.hold) this.act = { name: this.hold.act, t: this.hold.k, secs: 1 };
    const act = this.act, k = act ? act.t / act.secs : 0;

    // ---- Moving to a spot ----
    let going = 0;
    if (this.goal) {
      const gx = this.goal.x - p.x, gz = this.goal.z - p.z, d = Math.hypot(gx, gz), step = 2.7 * dt;
      if (d <= step) { p.x = this.goal.x; p.z = this.goal.z; this.goal = null; } else { p.x += (gx / d) * step; p.z += (gz / d) * step; going = 1; this.yaw += clamp(wrap(Math.atan2(-gx, -gz) - this.yaw), -9 * dt, 9 * dt); }
    }

    // ---- Where to look ----
    this.scare = Math.max(0, this.scare - dt); this.lookFor -= dt; this.nextAside -= dt; this.aside -= dt;
    const attentive = !this.hiding && (talking || dist < 9 || act?.name === 'wave');
    if (this.hiding) {
      this.nextPeek -= dt; this.peek -= dt; if (this.nextPeek <= 0) { this.nextPeek = some(2.5, 5); this.peek = some(0.8, 1.5); }
      if (this.peek > 0 && this.scare <= 0) this.look.copy(cue.threat ?? cue.eye); else this.look.set(p.x - Math.sin(this.yaw) * 0.8, 0.3, p.z - Math.cos(this.yaw) * 0.8);
    } else if (act?.name === 'point' && k > 0.44 && k < 0.72) this.look.set(0, 2, -60);
    else if (act?.name === 'warn' && k < 0.4) this.look.set(-3, 1.6, 48);
    else if (act?.name === 'watch' && k > 0.18 && k < 0.66) this.look.copy(this.arms[0].wrist).applyMatrix4(this.trunk.matrixWorld);
    else if (act?.name === 'sip' && k > 0.1 && k < 0.7) { if (dist > 9) this.look.set(p.x - Math.sin(this.yaw) * 3, 1.2, p.z - Math.cos(this.yaw) * 3); else this.look.copy(cue.eye); }
    else if (attentive) {
      // Holding somebody's eye without a break looks wrong, so the street gets a glance now and then.
      if (this.nextAside <= 0) { this.nextAside = some(3.5, 7); this.aside = some(0.45, 1); this.look.set(p.x - Math.sin(this.yaw + some(-0.9, 0.9)) * 12, some(0.8, 3), p.z - Math.cos(this.yaw + some(-0.9, 0.9)) * 12); }
      if (this.aside <= 0) this.look.copy(cue.eye);
    } else if (this.lookFor <= 0) { this.lookFor = some(1.4, 3.6); const a = this.yaw + some(-1.2, 1.2), far = Math.random() < 0.2 ? 2.5 : 18; this.look.set(p.x - Math.sin(a) * far, far < 3 ? 0.9 : some(0.8, 5), p.z - Math.cos(a) * far); }

    const eyes = p.y + 1.65 - this.low * 0.5, want = Math.atan2(p.x - this.look.x, p.z - this.look.z), rise = clamp(Math.atan2(this.look.y - eyes, Math.hypot(this.look.x - p.x, this.look.z - p.z)), -0.7, 0.6);
    // Feet follow when the player walks round behind.
    let shuffle = 0;
    if (!going && attentive && this.aside <= 0 && act?.name !== 'point') { const off = wrap(Math.atan2(-dx, -dz) - this.yaw); if (Math.abs(off) > 0.5) { this.yaw += clamp(off, -2.4 * dt, 2.4 * dt); shuffle = 0.3; } }
    root.rotation.y = this.yaw;
    // The eyes jump there first, the head comes after them and the chest last
    const most = act?.name === 'point' ? 1.05 : 1.5, rel = clamp(wrap(want - this.yaw), -most, most), was = this.eyeYaw + this.headYaw;
    this.chestYaw = damp(this.chestYaw, clamp(rel * 0.28, -0.35, 0.35), 3.2, dt); this.headYaw = damp(this.headYaw, clamp((rel - this.chestYaw) * 0.94, -1.05, 1.05), 5.5, dt); this.headPitch = damp(this.headPitch, rise * 0.6, 5.5, dt);
    this.eyeYaw = damp(this.eyeYaw, clamp(rel - this.chestYaw - this.headYaw, -0.6, 0.6), 32, dt); this.eyePitch = damp(this.eyePitch, clamp(rise - this.headPitch, -0.5, 0.4), 32, dt);

    // ---- Pose ----
    const ducking = this.hiding && !going, sure = !!this.hold, q = this.pose;
    const goal: Pose = ducking ? { ...REST, left: [-0.15, 1.6, -0.27], out: 0.5, turn: -0.9, bend: 0.2, right: [0.12, 1.15, -0.28], lean: 0.4 + (this.scare > 0 ? 0.16 : 0), brow: 0.5, wide: 0.6, frown: 0.7, worry: 0.6, nod: 0.12, shrug: 0.8 } : act ? actPose(act.name, k) : REST;
    const now = ducking ? 'hide' : act; if (now !== this.doing) { this.doing = now; this.from = structuredClone(q); this.since = 0; } this.since += dt;
    follow(q, sure || this.since > OVER ? goal : mix(this.from, goal, smooth(0, OVER, this.since)), dt, sure); this.low = damp(this.low, ducking ? (this.peek > 0 && this.scare <= 0 ? 0.62 : 1) : 0, 7, dt);
    const m = line ? mouthAt(line.text, line.t, line.secs, line.said) : { jaw: 0, wide: 0, round: 0, press: 0 }, loud = talking ? 1 : 0;
    // What is said moves the head and the raised hand a little: `stress` is how much louder it is just now than on average
    const quick = damp(this.voice + this.stress, m.jaw, 14, dt); this.voice = damp(this.voice, m.jaw, 1.6, dt); this.stress = quick - this.voice; this.gasp = Math.max(0, this.gasp - dt * 2.4);

    // ---- Body ----
    // Nobody stands on both feet for long: the weight goes from one to the other, the hip over it rises and the shoulders lean back against it
    this.nextShift -= dt; if (this.nextShift <= 0) { this.nextShift = some(5, 11); this.onto = this.onto > 0 ? -some(0.6, 1) : some(0.6, 1); }
    const still = 1 - Math.max(going, this.low); this.carry = damp(this.carry, this.onto * still, 2.6, dt); this.weight = damp(this.weight, this.carry, 2.6, dt);
    const w = this.weight, sway = Math.sin(t * 0.83) * 0.6 + Math.sin(t * 0.53 + 1) * 0.4, beat = t * (this.hiding ? 3.6 : 1.45), breath = Math.sin(beat + 0.45 * Math.sin(beat)) + Math.sin(this.gasp * Math.PI) * 1.2;
    this.pace = damp(this.pace, Math.max(going, shuffle), 10, dt); this.stride += dt * (going ? 13 : 9) * Math.min(1, this.pace * 3);
    const bob = Math.abs(Math.sin(this.stride)) * 0.03 * this.pace, drop = this.low * 0.47, { trunk, bones, room } = this;
    trunk.position.set(w * 0.026 + sway * 0.0025 * still, bob - drop - Math.abs(w) * 0.009, this.low * 0.06 + Math.sin(t * 0.61 + 2) * 0.0025 * still); trunk.rotation.set(0, -w * 0.05, w * 0.04);
    const cq = bones.chest.quaternion.setFromEuler(turn.set(-(q.lean + going * 0.22 + this.low * 0.05) + breath * 0.004, this.chestYaw + w * 0.05, -w * 0.065 + q.tilt * 0.12)); room.turn(cq);
    const size = bones.chest.scale.set(1 + breath * 0.004, 1 + breath * 0.003, 1 + breath * 0.014); bones.chest.position.set(0, -WAIST, 0).multiply(size).applyQuaternion(cq); bones.chest.position.y += WAIST;

    // The hem and the scarf lag behind the body, and the wind plays with them.
    const vx = (p.x - this.was.x) / Math.max(dt, 1e-3), vz = (p.z - this.was.z) / Math.max(dt, 1e-3), cs = Math.cos(this.yaw), sn = Math.sin(this.yaw); this.was.copy(p);
    const gust = 0.5 + 0.5 * Math.sin(t * 0.7) * Math.sin(t * 0.31 + 2), push = [-(vx * cs - vz * sn) * 0.05 - (this.carry - w) * 0.05 + Math.sin(t * 2.3) * 0.008 * gust + gust * 0.012, -(vx * sn + vz * cs) * 0.05 + Math.sin(t * 2.9 + 1) * 0.009 * gust];
    for (const i of [0, 1]) { this.swingV[i] += ((clamp(push[i], -0.2, 0.2) - this.swing[i]) * 60 - this.swingV[i] * 7) * Math.min(dt, 0.04); this.swing[i] += this.swingV[i] * Math.min(dt, 0.04); }
    const l = this.low, { hem, tail, tip } = bones, air = Math.max(0, gust * 0.07 + Math.sin(t * 3.1) * 0.035 * gust - this.swing[1] * 1.6), across = this.swing[0] * 1.8 + Math.sin(t * 2.6) * 0.035 * gust;
    const run = this.pace * going; // The knees push the coat out in front
    hem.scale.set(1 + l * 0.32 + run * 0.1, 1 - l * 0.2, 1 + l * 0.6 + run * 0.55); hem.position.set(this.swing[0], l * 0.2 * WAIST, this.swing[1] * (1 - 0.6 * run) - l * 0.1 - run * 0.05); room.sway[0] = this.swing[0]; room.sway[1] = this.swing[1];
    tail.rotation.set(0.02 + air * 0.6 + q.lean * 0.5, 0, across * 0.6); tip.rotation.set(0.03 + air + q.lean * 0.4, 0, across);

    // ---- Legs: feet stay on the ground while the hips move ----
    trunk.updateMatrix(); const under = basis.copy(trunk.matrix).invert().clone();
    for (const [n, e, i] of [['L', -1, 0], ['R', 1, 1]] as const) {
      const a = this.stride + i * Math.PI, step = this.pace, lift = Math.max(0, Math.sin(a)) * step, th = bones[`thigh${n}`], sh = bones[`shin${n}`], ft = bones[`foot${n}`], out = l > 0.35 ? 0.001 : 1; for (const b of [th, sh, ft]) b.scale.setScalar(out); // Under the coat, which is on the ground by then
      foot.set(e * (APART + 0.012 + l * 0.03), ANKLE + lift * 0.13, 0.005 + Math.cos(a) * 0.25 * step * (going ? 1 : 0.35)).applyMatrix4(under); hip.set(e * APART, HIP, 0);
      const long = HIP - KNEE, down = KNEE - ANKLE, dir = v1.subVectors(foot, hip), d = Math.min(dir.length(), long + down - 0.0008); dir.normalize(); const c = clamp((long * long + d * d - down * down) / (2 * long * d), -1, 1);
      back.set(-e * 0.16, 0, 1).addScaledVector(dir, -(-e * 0.16 * dir.x + dir.z)).normalize(); knee.copy(hip).addScaledVector(dir, long * c).addScaledVector(back, -long * Math.sqrt(1 - c * c)); foot.copy(hip).addScaledVector(dir, d);
      aim(th, hip, knee, back); aim(sh, knee, foot, back); ft.position.copy(foot); ft.quaternion.setFromEuler(turn.set(-lift * 0.5, -trunk.rotation.y, -trunk.rotation.z));
    }

    // ---- Head ----
    const head = this.head.group; head.position.set(0, NAPE, 0).applyMatrix4(room.chest);
    head.quaternion.copy(cq).multiply(spin.setFromEuler(turn.set(this.headPitch + q.lean * 0.6 - q.nod - this.stress * 0.13 * loud + breath * 0.004, this.headYaw - w * 0.03, q.tilt + w * 0.03 + Math.sin(t * 0.47) * 0.012 + loud * Math.sin(t * 1.3) * 0.018)));

    // ---- Arms ----
    const swingArm = Math.sin(this.stride) * 0.12 * going, raised = smooth(1.02, 1.2, q.left[1]), nudge = this.stress * loud * raised, hang = 1 - raised, [L, R] = this.arms, lp = this.leftPose, rp = this.rightShown, shrug = q.shrug + breath * 0.05 + this.stress * loud * 0.1;
    reach(-1, { at: [q.left[0] - nudge * 0.008, q.left[1] - nudge * 0.028 + Math.sin(t * 0.9) * 0.003 * raised, q.left[2] + swingArm + hang * (this.swing[1] * 0.1 + Math.sin(t * 0.71) * 0.004)], out: q.out, turn: q.turn, bend: q.bend + nudge * 0.35, side: q.side, shrug, long: 0.17 }, room, L);
    lp.at.copy(L.wrist); lp.at.x *= -1; lp.turn.copy(L.hand); curl(lp, q.fingers); this.left.set(lp); this.left.reach(L.elbow);
    // Held in front, the cup goes with the chest. At the mouth it goes with the head, wherever that looks
    const g = this.grip, sip = smooth(1.3, 1.48, q.right[1]), face = this.head.group; g.position.set(q.right[0], q.right[1] + breath * 0.0015 * (1 - sip), q.right[2] - swingArm * 0.4); v1.copy(g.position).setY(g.position.y - NAPE).applyQuaternion(face.quaternion).add(face.position); g.position.applyMatrix4(room.chest).lerp(v1, sip);
    g.quaternion.setFromEuler(turn.set(0, this.chestYaw + this.headYaw * sip, 0)).multiply(spin.setFromAxisAngle(v1.set(1, 0, 0), q.tip)).multiply(spin.setFromAxisAngle(v1.set(0, 1, 0), q.yaw));
    v3.copy(this.wristAt).applyQuaternion(g.quaternion).add(g.position); spin.copy(g.quaternion).multiply(this.wristTurn); reach(1, { at: v3.toArray() as V3, out: q.outR, turn: 0, bend: 0, side: 0, hand: spin, shrug, long: 0 }, room, R);
    // A wrist goes only so far to the side. Beyond that the cup tips a little with it
    const side = bends(1, R, room).side * Math.PI / 180, past = side - clamp(side, -0.7, 0.7); if (past) { R.hand.multiply(spin.setFromAxisAngle(v1.set(0, 1, 0), past)); g.quaternion.copy(R.hand).multiply(spin.copy(this.wristTurn).invert()); v3.copy(this.wristAt).applyQuaternion(g.quaternion).add(g.position); }
    g.position.add(v1.subVectors(R.wrist, v3)); rp.at.copy(R.wrist); rp.turn.copy(R.hand); const free = rp.digits[1], full = this.rightPose.digits[1]; free.frame.copy(full.frame); free.bend = full.bend.map((b, i) => b + ([0.12, 0.12, 0.08][i] - b) * q.finger) as V3; this.right.set(rp); this.right.reach(R.elbow);
    for (const [n, arm, e] of [['L', L, -1], ['R', R, 1]] as const) {
      const a = bones[`arm${n}`], f = bones[`fore${n}`], c = bones[`cuff${n}`], cap = bones[`cap${n}`]; aim(a, arm.shoulder, arm.elbow, arm.pole); aim(f, arm.elbow, arm.wrist, arm.pole);
      c.position.copy(arm.wrist); c.quaternion.copy(f.quaternion).multiply(spin.setFromAxisAngle(v1.set(0, 1, 0), -e * arm.roll * 0.8));
      // The shoulder of the coat goes half way with the arm, and never twists
      cap.position.copy(arm.shoulder); spin.setFromUnitVectors(v1.set(0, -1, 0).applyQuaternion(this.capRest(n)), v2.subVectors(arm.elbow, arm.shoulder).applyQuaternion(basisTurn.copy(cq).invert()).normalize()); cap.quaternion.copy(cq).multiply(basisTurn.identity().slerp(spin, 0.55)).multiply(this.capRest(n));
    }

    // ---- Face ----
    this.nextBlink -= dt; if (Math.abs(this.eyeYaw + this.headYaw - was) > 3 * dt && this.nextBlink > 0.5 && this.nextBlink < 2.8) this.nextBlink = 0;
    if (this.nextBlink <= 0) { this.blink = SHUTS; this.nextBlink = Math.random() < 0.16 ? 0.32 : some(1.8, 5.2); }
    this.blink = Math.max(0, this.blink - dt);
    // Eyes never rest: they jump between the two eyes and the mouth of whoever they look at
    this.nextDart -= dt; if (this.nextDart <= 0) { this.nextDart = some(0.35, 1.4); const spot = attentive && this.aside <= 0 ? [[-0.028, 0.012], [0.028, 0.012], [0, -0.03]][Math.floor(Math.random() * 3)] : [some(-0.09, 0.09), some(-0.06, 0.05)]; this.dart = [spot[0] + some(-0.006, 0.006), spot[1] + some(-0.006, 0.006)]; }
    this.smile = damp(this.smile, this.hiding ? 0 : dist < 9 && !talking ? 0.26 : 0.07, 3, dt);
    const right = clamp(-this.eyeYaw + this.dart[0], -0.62, 0.62), up = clamp(this.eyePitch + this.dart[1], -0.5, 0.42), lids = this.hiding && this.scare > 0.15 ? 1 : lidAt(this.blink), lively = loud * clamp(this.stress * 1.6, 0, 0.5), drift = 0.5 + 0.5 * Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1);
    this.head.gaze(right, up, clamp(0.0315 / Math.max(0.4, dist), 0, 0.07));
    const u = (v: number) => clamp(v, 0, 1), happy = u(q.smile + this.smile);
    this.head.set({
      jaw: u(m.jaw * 0.92 + (this.hiding ? 0.1 : 0) + Math.sin(this.gasp * Math.PI) * 0.12), wide: m.wide, round: m.round, press: m.press, smile: happy * (1 - 0.7 * m.round), squint: u(q.squint + happy * 0.25), blink: u(Math.max(lids, u(-up * 0.75) * 0.6)), open: u(q.wide + Math.max(0, up) * 0.5),
      brow: u(q.brow + lively + drift * 0.08), quirk: u(q.quirk), worry: u(q.worry + loud * drift * 0.12), frown: u(q.frown + (1 - drift) * loud * 0.1),
    });
  }
  private capRest(n: 'L' | 'R') { return (this.rest[n] ??= new THREE.Quaternion().setFromRotationMatrix(this.bind[`cap${n}`])); }
  private rest: Partial<Record<'L' | 'R', THREE.Quaternion>> = {};
  /** Something to do while nobody talks, never the same twice in a row. */
  private idle(): [Act, number] { const all: [Act, number][] = [['sip', 4.2], ['warm', some(8, 12)], ['watch', 3.6]], list = all.filter(([n]) => n !== this.lastIdle), one = list[Math.floor(Math.random() * list.length)]; this.lastIdle = one[0]; return one; }
}
const basisTurn = new THREE.Quaternion();
