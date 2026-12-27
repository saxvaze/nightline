import { rayBox, type Box, type CollisionWorld, type P3 } from './Collision';

/** What a thing is made of, for the noise it makes. */
export type Knock = 'tin' | 'plastic' | 'glass' | 'card' | 'steel';
type V = readonly [number, number, number];

/**
 * How a small thing behaves, whatever it looks like. Its middle is at 0, 0, 0 and it stands along y.
 * It touches the world with `rings` (round things, so they roll smoothly) and `points` (corners). `core` are balls inside it,
 * [x, y, z, radius]: what shots and legs meet, what two things push each other with, and what lies on the edge of a crate.
 */
export interface Build {
  knock: Knock; mass: number; size: V;
  rings?: readonly (readonly [y: number, r: number])[]; points?: readonly V[]; core: readonly (readonly [number, number, number, number])[];
  /** 0 is dead, 1 a rubber ball. */
  bounce: number; grip: number;
  /** Metres: how far ahead of its middle the ground pushes back while it rolls. A tin 0.002, a box more. */
  roll?: number;
}
/** What can move with things on it: a `Stage`. It moves, and is there or not, as one. */
export interface Carrier { readonly group: { readonly position: P3; readonly visible: boolean }; readonly solid: boolean }
/** Somebody walking: where the feet are and how fast they go. */
export interface Walker { x: number; y: number; z: number; vx: number; vz: number }

/** Things move in steps of their own, so they fall and roll the same at any frame rate. */
export const STEP = 1 / 120;
const G = 9.8, SLOP = 0.001, NEAR = 0.004, ROUNDS = 8, LEG = 0.27, FASTEST = 13, DIZZY = 32;

/** One thing. Its place and turn are counted from what it stands on, so a sliding roof takes it along for nothing. */
export class Body {
  x = 0; y = 0; z = 0; qx = 0; qy = 0; qz = 0; qw = 1;
  vx = 0; vy = 0; vz = 0; wx = 0; wy = 0; wz = 0;
  /** One step back: what is drawn lies between the two. */
  px = 0; py = 0; pz = 0; ox = 0; oy = 0; oz = 0; ow = 1;
  awake = false; gone = false;
  /** Seconds since it woke up, seconds it has been still, and until it may be heard again. */
  up = 0; still = 0; hush = 0; tips = 0;
  near: Box[] = [];
  /** What it came to rest on: when that is shot away, it falls. */
  bed: Box | null = null;
  readonly reach: number; readonly im: number; readonly ix: number; readonly iy: number; readonly iz: number;
  constructor(readonly build: Build, readonly on: Carrier | null) {
    const [w, h, d] = build.size, m = build.mass; let far = 0;
    for (const [x, y, z] of build.points ?? []) far = Math.max(far, Math.hypot(x, y, z)); for (const [y, r] of build.rings ?? []) far = Math.max(far, Math.hypot(y, r)); for (const [x, y, z, r] of build.core) far = Math.max(far, Math.hypot(x, y, z) + r);
    this.reach = far; this.im = 1 / m; this.ix = 12 / (m * (h * h + d * d)); this.iy = 12 / (m * (w * w + d * d)); this.iz = 12 / (m * (w * w + h * h));
  }
  get here() { return !this.gone && (!this.on || (this.on.solid && this.on.group.visible)); }
}

interface Touch { rx: number; ry: number; rz: number; nx: number; ny: number; nz: number; want: number; push: number; sx: number; sy: number; sz: number; ms: number; mt: number; tx: number; ty: number; tz: number; js: number; jt: number; mn: number }
const touches: Touch[] = []; let count = 0;
/** The turn of the body at work, as a matrix by rows. */
const R = new Float64Array(9);
const turn = (b: Body) => {
  const { qx: x, qy: y, qz: z, qw: w } = b;
  R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w); R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w); R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y);
};
/** What a twist does to the spin of the body whose turn is in `R`. */
const S = { x: 0, y: 0, z: 0 };
const spin = (b: Body, x: number, y: number, z: number) => {
  const a = (R[0] * x + R[3] * y + R[6] * z) * b.ix, c = (R[1] * x + R[4] * y + R[7] * z) * b.iy, e = (R[2] * x + R[5] * y + R[8] * z) * b.iz;
  S.x = R[0] * a + R[1] * c + R[2] * e; S.y = R[3] * a + R[4] * c + R[5] * e; S.z = R[6] * a + R[7] * c + R[8] * e;
};
/** How easily the body gives way at `r` in the direction `n`. */
const yields = (b: Body, rx: number, ry: number, rz: number, nx: number, ny: number, nz: number) => {
  const x = ry * nz - rz * ny, y = rz * nx - rx * nz, z = rx * ny - ry * nx; spin(b, x, y, z); return b.im + S.x * x + S.y * y + S.z * z;
};
const kick = (b: Body, rx: number, ry: number, rz: number, x: number, y: number, z: number) => {
  b.vx += x * b.im; b.vy += y * b.im; b.vz += z * b.im; spin(b, ry * z - rz * y, rz * x - rx * z, rx * y - ry * x); b.wx += S.x; b.wy += S.y; b.wz += S.z;
};

/**
 * Small things lying about that react to shots, explosions and feet. They never stop anybody, nor a shot, a look or a path:
 * nothing in here is known to `CollisionWorld`. What lies still costs nothing.
 */
export class Loose {
  readonly bodies: Body[] = [];
  /** Something knocked against something: how hard, 0 to 1. */
  onKnock: (kind: Knock, at: P3, strength: number) => void = () => {};
  /** Told after every frame in which something moved. */
  onMove: () => void = () => {};
  /** How far the drawn floor lies above the solid one: snow, planks. Without it flat things sink out of sight. */
  rise: ((x: number, z: number) => number) | null = null;
  awake = 0;
  private left = 0;
  private rung = 0;

  constructor(private world: CollisionWorld) {}

  /** Places a thing with its middle at x, y, z, asleep. */
  add(build: Build, x: number, y: number, z: number, turned: readonly [number, number, number, number] = [0, 0, 0, 1], on: Carrier | null = null): Body {
    const b = new Body(build, on); b.x = b.px = x; b.y = b.py = y; b.z = b.pz = z; [b.qx, b.qy, b.qz, b.qw] = turned; [b.ox, b.oy, b.oz, b.ow] = turned; this.bodies.push(b); return b;
  }

  wake(b: Body) {
    b.still = 0; if (b.awake || !b.here) return;
    b.awake = true; b.up = b.tips = 0; b.bed = null; this.awake++; this.look(b);
  }
  private sleep(b: Body) { if (!b.awake) return; b.awake = false; this.awake--; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; b.px = b.x; b.py = b.y; b.pz = b.z; b.ox = b.qx; b.oy = b.qy; b.oz = b.qz; b.ow = b.qw; b.near.length = 0; }
  /** Takes it out of the world: it fell off the edge, or broke. */
  remove(b: Body) { this.sleep(b); b.gone = true; }

  /** The solid boxes it could meet before it looks again. */
  private look(b: Body) {
    const o = b.on?.group.position, x = b.x + (o?.x ?? 0), y = b.y + (o?.y ?? 0), z = b.z + (o?.z ?? 0), r = b.reach + 0.12 + Math.hypot(b.vx, b.vy, b.vz) * 0.12; b.near.length = 0;
    for (const q of this.world.boxes) if (q.maxX > x - r && q.minX < x + r && q.maxZ > z - r && q.minZ < z + r && q.maxY > y - r && q.minY < y + r) b.near.push(q);
  }

  update(dt: number, walkers: readonly Walker[] = []) {
    for (const b of this.bodies) if (b.bed && !b.bed.enabled && b.here) this.wake(b);
    for (const w of walkers) this.walk(w);
    if (!this.awake) { this.left = 0; return; }
    this.rung = Math.max(0, this.rung - dt * 12);
    this.left = Math.min(this.left + dt, 0.1);
    for (const b of this.bodies) if (b.awake) { if (!b.here) this.sleep(b); else this.look(b); }
    for (; this.left >= STEP; this.left -= STEP) this.step();
    this.onMove();
  }
  /** How far between the last two steps the picture is. */
  get share() { return this.left / STEP; }

  private step() {
    this.meet();
    for (const b of this.bodies) if (b.awake) this.move(b);
  }

  private move(b: Body) {
    const h = STEP, build = b.build, o = b.on?.group.position, ox = o?.x ?? 0, oy = o?.y ?? 0, oz = o?.z ?? 0;
    b.px = b.x; b.py = b.y; b.pz = b.z; b.ox = b.qx; b.oy = b.qy; b.oz = b.qz; b.ow = b.qw; b.up += h; b.hush -= h;
    b.vy -= G * h; const air = 1 - 0.12 * h, calm = 1 - 0.5 * h; b.vx *= air; b.vz *= air; b.wx *= calm; b.wy *= calm; b.wz *= calm;
    turn(b); count = 0;
    const floor = this.world.floorY + (this.rise?.(b.x + ox, b.z + oz) ?? 0) - oy;
    for (const p of build.points ?? []) this.point(b, R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2], floor, ox, oy, oz);
    for (const [y, r] of build.rings ?? []) this.ring(b, y, r, floor, ox, oy, oz);
    for (const c of build.core) this.ball(b, R[0] * c[0] + R[1] * c[1] + R[2] * c[2], R[3] * c[0] + R[4] * c[1] + R[5] * c[2], R[6] * c[0] + R[7] * c[1] + R[8] * c[2], c[3], ox, oy, oz);
    this.solve(b);
    const v = Math.hypot(b.vx, b.vy, b.vz), w = Math.hypot(b.wx, b.wy, b.wz);
    if (v > FASTEST) { const k = FASTEST / v; b.vx *= k; b.vy *= k; b.vz *= k; } if (w > DIZZY) { const k = DIZZY / w; b.wx *= k; b.wy *= k; b.wz *= k; }
    // Fast things look where they are going, or they would be through a thin plate before anybody noticed
    let go = h; if (v * h > 0.03) for (const q of b.near) if (q.enabled) { const hit = rayBox({ x: b.x + ox, y: b.y + oy, z: b.z + oz }, { x: b.vx / v, y: b.vy / v, z: b.vz / v }, q, v * go); if (hit) go = Math.max(0, hit.dist - 0.004) / v; }
    b.x += b.vx * go; b.y += b.vy * go; b.z += b.vz * go;
    const { qx, qy, qz, qw } = b, k = h / 2, x = qx + k * (b.wx * qw + b.wy * qz - b.wz * qy), y = qy + k * (b.wy * qw + b.wz * qx - b.wx * qz), z = qz + k * (b.wz * qw + b.wx * qy - b.wy * qx), s = qw - k * (b.wx * qx + b.wy * qy + b.wz * qz), n = 1 / Math.hypot(x, y, z, s);
    b.qx = x * n; b.qy = y * n; b.qz = z * n; b.qw = s * n;
    if (b.y + oy < Math.max(this.world.floorY + 1, this.world.level - 7) && this.world.level > this.world.floorY + 7) { this.remove(b); return; }
    // At rest: hardly moving for a third of a second. Balanced on one corner is not rest, so it gets a nudge; and whatever cannot settle is asked less and less
    if (v * v + w * w * b.reach * b.reach * 0.4 < 0.0016 * (1 + b.up * 0.4)) { if ((b.still += h) > 0.35 && count) { if (count < (build.points ? 3 : 2) && b.tips++ < 6) { b.wx += 0.5 * R[8] + 0.2; b.wz -= 0.5 * R[6] + 0.1; b.still = 0; } else this.settle(b); } } else b.still = 0;
  }
  private settle(b: Body) {
    let low: Box | null = null; const o = b.on?.group.position, y = b.y + (o?.y ?? 0), x = b.x + (o?.x ?? 0), z = b.z + (o?.z ?? 0);
    for (const q of b.near) if (q.enabled && q.maxY < y + 0.02 && q.maxY > y - b.reach - 0.02 && x > q.minX - b.reach && x < q.maxX + b.reach && z > q.minZ - b.reach && z < q.maxZ + b.reach && (!low || q.maxY > low.maxY)) low = q;
    this.sleep(b); b.bed = low;
  }

  private touch(b: Body, rx: number, ry: number, rz: number, nx: number, ny: number, nz: number, deep: number) {
    const t = (touches[count] ??= {} as Touch); count++;
    t.rx = rx; t.ry = ry; t.rz = rz; t.nx = nx; t.ny = ny; t.nz = nz; t.push = t.js = t.jt = 0;
    const vx = b.vx + b.wy * rz - b.wz * ry, vy = b.vy + b.wz * rx - b.wx * rz, vz = b.vz + b.wx * ry - b.wy * rx, vn = vx * nx + vy * ny + vz * nz;
    t.want = deep > SLOP ? Math.min(0.7, (deep - SLOP) * 0.18 / STEP) : deep < 0 ? deep / STEP : 0;
    if (vn < -0.45) { t.want = Math.max(t.want, -b.build.bounce * (vn + G * STEP)); this.heard(b, rx, ry, rz, -vn); }
    // Two directions along the surface
    if (Math.abs(ny) > 0.7) { const l = 1 / Math.hypot(ny, nx); t.sx = ny * l; t.sy = -nx * l; t.sz = 0; } else { const l = 1 / Math.hypot(nz, nx); t.sx = nz * l; t.sy = 0; t.sz = -nx * l; }
    t.tx = ny * t.sz - nz * t.sy; t.ty = nz * t.sx - nx * t.sz; t.tz = nx * t.sy - ny * t.sx;
    t.mn = 1 / yields(b, rx, ry, rz, nx, ny, nz); t.ms = 1 / yields(b, rx, ry, rz, t.sx, t.sy, t.sz); t.mt = 1 / yields(b, rx, ry, rz, t.tx, t.ty, t.tz);
  }
  /** A knock is heard once, and a heap of them never as a roar. */
  private heard(b: Body, rx: number, ry: number, rz: number, v: number) {
    if (b.hush > 0 || v < 0.6 || this.rung > 4 || b.up < 0.02) return; b.hush = 0.09; this.rung++;
    const o = b.on?.group.position; this.onKnock(b.build.knock, { x: b.x + rx + (o?.x ?? 0), y: b.y + ry + (o?.y ?? 0), z: b.z + rz + (o?.z ?? 0) }, Math.min(1, (v - 0.4) / 4.5));
  }

  /** One point of the body against the floor and the inside of every box. */
  private point(b: Body, rx: number, ry: number, rz: number, floor: number, ox: number, oy: number, oz: number) {
    const y = b.y + ry; if (y < floor + NEAR) this.touch(b, rx, ry, rz, 0, 1, 0, floor - y);
    const wx = b.x + rx + ox, wy = y + oy, wz = b.z + rz + oz;
    for (const q of b.near) {
      if (!q.enabled || wx < q.minX || wx > q.maxX || wz < q.minZ || wz > q.maxZ || wy > q.maxY + NEAR || wy < q.minY) continue;
      const top = q.maxY - wy, down = -(b.vy + b.wz * rx - b.wx * rz);
      // Close under the top it is the top, whatever else is near: or things would stumble over the joints between boxes
      if (top < 0.006 + Math.max(0, down) * STEP) { this.touch(b, rx, ry, rz, 0, 1, 0, top); continue; }
      const l = wx - q.minX, r = q.maxX - wx, f = wz - q.minZ, k = q.maxZ - wz, under = wy - q.minY, m = Math.min(l, r, f, k, top, under);
      if (m === top) this.touch(b, rx, ry, rz, 0, 1, 0, top); else if (m === l) this.touch(b, rx, ry, rz, -1, 0, 0, l); else if (m === r) this.touch(b, rx, ry, rz, 1, 0, 0, r); else if (m === f) this.touch(b, rx, ry, rz, 0, 0, -1, f); else if (m === k) this.touch(b, rx, ry, rz, 0, 0, 1, k); else this.touch(b, rx, ry, rz, 0, -1, 0, under);
    }
  }
  /** A rim: its lowest point, and two more a third of the way round, which only matter when it stands. */
  private ring(b: Body, y: number, r: number, floor: number, ox: number, oy: number, oz: number) {
    const ax = R[1], ay = R[4], az = R[7]; let dx = ay * ax, dy = ay * ay - 1, dz = ay * az, l = Math.hypot(dx, dy, dz); // Down, along the face of the ring
    if (l < 0.02) { dx = R[0]; dy = R[3]; dz = R[6]; l = 1; } dx /= l; dy /= l; dz /= l;
    const sx = ay * dz - az * dy, sy = az * dx - ax * dz, sz = ax * dy - ay * dx;
    for (let i = 0; i < 3; i++) { const c = i ? -0.5 * r : r, s = i ? (i - 1.5) * 1.7320508 * r : 0; this.point(b, ax * y + dx * c + sx * s, ay * y + dy * c + sy * s, az * y + dz * c + sz * s, floor, ox, oy, oz); }
  }
  /** A ball inside the body against the outside of every box: walls, and edges between its corners. */
  private ball(b: Body, rx: number, ry: number, rz: number, r: number, ox: number, oy: number, oz: number) {
    const x = b.x + rx + ox, y = b.y + ry + oy, z = b.z + rz + oz;
    for (const q of b.near) {
      if (!q.enabled) continue;
      const cx = Math.max(q.minX, Math.min(q.maxX, x)), cy = Math.max(q.minY, Math.min(q.maxY, y)), cz = Math.max(q.minZ, Math.min(q.maxZ, z)), dx = x - cx, dy = y - cy, dz = z - cz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > (r + NEAR) * (r + NEAR)) continue;
      if (d2 > 1e-10) { const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d; this.touch(b, rx - nx * r, ry - ny * r, rz - nz * r, nx, ny, nz, r - d); continue; }
      const l = x - q.minX, e = q.maxX - x, f = z - q.minZ, k = q.maxZ - z, top = q.maxY - y, m = Math.min(l, e, f, k, top);
      if (m === top) this.touch(b, rx, ry - r, rz, 0, 1, 0, top + r); else if (m === l) this.touch(b, rx + r, ry, rz, -1, 0, 0, l + r); else if (m === e) this.touch(b, rx - r, ry, rz, 1, 0, 0, e + r); else if (m === f) this.touch(b, rx, ry, rz + r, 0, 0, -1, f + r); else this.touch(b, rx, ry, rz - r, 0, 0, 1, k + r);
    }
  }

  private solve(b: Body) {
    if (!count) return;
    const grip = b.build.grip; let all = 0;
    for (let n = 0; n < ROUNDS; n++) for (let i = 0; i < count; i++) {
      const t = touches[i], { rx, ry, rz } = t;
      let vx = b.vx + b.wy * rz - b.wz * ry, vy = b.vy + b.wz * rx - b.wx * rz, vz = b.vz + b.wx * ry - b.wy * rx, was = t.push;
      t.push = Math.max(0, was + (t.want - (vx * t.nx + vy * t.ny + vz * t.nz)) * t.mn); let j = t.push - was; if (j) kick(b, rx, ry, rz, t.nx * j, t.ny * j, t.nz * j);
      const most = grip * t.push; if (!most && !t.js && !t.jt) continue;
      vx = b.vx + b.wy * rz - b.wz * ry; vy = b.vy + b.wz * rx - b.wx * rz; vz = b.vz + b.wx * ry - b.wy * rx;
      let s = t.js - (vx * t.sx + vy * t.sy + vz * t.sz) * t.ms, q = t.jt - (vx * t.tx + vy * t.ty + vz * t.tz) * t.mt; const l = Math.hypot(s, q); if (l > most) { s *= most / l; q *= most / l; }
      const ds = s - t.js, dq = q - t.jt; t.js = s; t.jt = q; kick(b, rx, ry, rz, t.sx * ds + t.tx * dq, t.sy * ds + t.ty * dq, t.sz * ds + t.tz * dq);
    }
    for (let i = 0; i < count; i++) all += touches[i].push;
    if (!all) return;
    // Nothing rolls for ever, nor spins on the spot. Only round its own axis: tumbling over a corner is not rolling
    const slow = 1 - 1.5 * STEP; b.wx *= slow; b.wy *= slow; b.wz *= slow; if (!b.build.rings) return;
    const w = b.wx * R[1] + b.wy * R[4] + b.wz * R[7], k = Math.sign(w) * Math.min(Math.abs(w), Math.min(all, 2 * G * STEP * b.build.mass) * (b.build.roll ?? 0.003) * b.iy); b.wx -= R[1] * k; b.wy -= R[4] * k; b.wz -= R[7] * k;
  }

  /** Things against each other. A light touch does not wake what sleeps. */
  private meet() {
    const all = this.bodies;
    for (let i = 0; i < all.length; i++) {
      const a = all[i]; if (!a.awake) continue;
      for (let j = 0; j < all.length; j++) {
        const b = all[j]; if (j === i || b.gone || b.on !== a.on || (b.awake && j < i)) continue;
        const gx = a.x - b.x, gy = a.y - b.y, gz = a.z - b.z, far = a.reach + b.reach; if (gx * gx + gy * gy + gz * gz > far * far) continue;
        this.pair(a, b);
      }
    }
  }
  private pair(a: Body, b: Body) {
    for (const p of a.build.core) for (const q of b.build.core) {
      turn(a); const ax = R[0] * p[0] + R[1] * p[1] + R[2] * p[2], ay = R[3] * p[0] + R[4] * p[1] + R[5] * p[2], az = R[6] * p[0] + R[7] * p[1] + R[8] * p[2];
      turn(b); const bx = R[0] * q[0] + R[1] * q[1] + R[2] * q[2], by = R[3] * q[0] + R[4] * q[1] + R[5] * q[2], bz = R[6] * q[0] + R[7] * q[1] + R[8] * q[2];
      let nx = a.x + ax - b.x - bx, ny = a.y + ay - b.y - by, nz = a.z + az - b.z - bz; const d = Math.hypot(nx, ny, nz), deep = p[3] + q[3] - d; if (deep < 0 || d < 1e-6) continue; nx /= d; ny /= d; nz /= d;
      const px = ax - nx * p[3], py = ay - ny * p[3], pz = az - nz * p[3], sx = bx + nx * q[3], sy = by + ny * q[3], sz = bz + nz * q[3];
      const vn = (a.vx + a.wy * pz - a.wz * py - b.vx - b.wy * sz + b.wz * sy) * nx + (a.vy + a.wz * px - a.wx * pz - b.vy - b.wz * sx + b.wx * sz) * ny + (a.vz + a.wx * py - a.wy * px - b.vz - b.wx * sy + b.wy * sx) * nz;
      const want = Math.min(0.5, Math.max(0, deep - 0.002) * 0.15 / STEP); if (vn > want) continue;
      if (vn < -0.12) this.wake(b);
      const kb = b.awake ? yields(b, sx, sy, sz, nx, ny, nz) : 0; turn(a); const jn = (Math.max(want, vn < -0.4 ? -0.3 * vn : 0) - vn) / (kb + yields(a, px, py, pz, nx, ny, nz));
      kick(a, px, py, pz, nx * jn, ny * jn, nz * jn); if (b.awake) { turn(b); kick(b, sx, sy, sz, -nx * jn, -ny * jn, -nz * jn); }
      if (vn < -0.6) this.heard(a, px, py, pz, -vn);
    }
  }

  // ---- What sets them going ---------------------------------------------------------
  /** A push of `j` (mass times speed) at a point `r` from its middle. It never sends anything faster than `most`. */
  shove(b: Body, rx: number, ry: number, rz: number, x: number, y: number, z: number, most = 5) {
    this.wake(b); if (!b.awake) return; const j = Math.hypot(x, y, z), k = Math.min(1, (most * b.build.mass) / Math.max(j, 1e-9)); turn(b); kick(b, rx, ry, rz, x * k, y * k, z * k);
  }

  /** Legs. What they meet is kicked ahead, a little faster than they walk. Nobody feels it. */
  private walk(w: Walker) {
    const v = Math.hypot(w.vx, w.vz); if (v < 0.3) return;
    for (const b of this.bodies) {
      if (b.gone) continue; const o = b.on?.group.position, x = b.x + (o?.x ?? 0) - w.x, z = b.z + (o?.z ?? 0) - w.z, r = b.reach + LEG; if (x * x + z * z > r * r) continue;
      const y = b.y + (o?.y ?? 0) - w.y; if (y < -0.15 || y > 0.95 || !b.here) continue;
      turn(b);
      for (const c of b.build.core) {
        const cx = R[0] * c[0] + R[1] * c[1] + R[2] * c[2], cy = R[3] * c[0] + R[4] * c[1] + R[5] * c[2], cz = R[6] * c[0] + R[7] * c[1] + R[8] * c[2], dx = x + cx, dz = z + cz, d = Math.hypot(dx, dz); if (d > LEG + c[3]) continue;
        // Straight ahead, and aside when it was only brushed
        let nx = dx / Math.max(d, 1e-4), nz = dz / Math.max(d, 1e-4); if (d < 1e-3) { nx = w.vx / v; nz = w.vz / v; }
        const toward = (w.vx * nx + w.vz * nz) * 1.12, rx = cx - nx * c[3], ry = Math.max(cy - c[3] * 0.4, cy - 0.06), rz = cz - nz * c[3], has = (b.vx + b.wy * rz - b.wz * ry) * nx + (b.vz + b.wx * ry - b.wy * rx) * nz; if (toward < 0.2 || has > toward) continue;
        const j = Math.min((toward - has) / yields(b, rx, ry, rz, nx, 0, nz), 6), was = b.awake; this.shove(b, rx, ry, rz, nx * j, j * 0.16, nz * j, 6); if (!was) this.clack(b, toward); turn(b);
      }
    }
  }
  private clack(b: Body, v: number) { b.up = 1; this.heard(b, 0, 0, 0, v); b.up = 0.02; }

  /** A shot along `d` for `dist` metres. It goes on through; the first thing in its way is thrown. Returns that thing and where it was hit. */
  shot(o: P3, d: P3, dist: number, power: number): { body: Body; at: P3 } | null {
    let best: Body | null = null, near = dist;
    for (const b of this.bodies) {
      if (b.gone) continue; const e = b.on?.group.position, x = b.x + (e?.x ?? 0) - o.x, y = b.y + (e?.y ?? 0) - o.y, z = b.z + (e?.z ?? 0) - o.z, t = x * d.x + y * d.y + z * d.z; if (t < 0.3 || t > near + b.reach || x * x + y * y + z * z - t * t > b.reach * b.reach || !b.here) continue;
      turn(b);
      for (const c of b.build.core) { const cx = x + R[0] * c[0] + R[1] * c[1] + R[2] * c[2], cy = y + R[3] * c[0] + R[4] * c[1] + R[5] * c[2], cz = z + R[6] * c[0] + R[7] * c[1] + R[8] * c[2], k = cx * d.x + cy * d.y + cz * d.z, q = c[3] * c[3] - (cx * cx + cy * cy + cz * cz - k * k); if (q < 0) continue; const at = k - Math.sqrt(q); if (at > 0 && at < near) { near = at; best = b; } }
    }
    if (!best) return null;
    const e = best.on?.group.position, at = { x: o.x + d.x * near, y: o.y + d.y * near, z: o.z + d.z * near }, j = 3 * Math.sqrt(power);
    this.shove(best, at.x - best.x - (e?.x ?? 0), at.y - best.y - (e?.y ?? 0), at.z - best.z - (e?.z ?? 0), d.x * j, d.y * j + j * 0.3, d.z * j);
    return { body: best, at };
  }

  /** An explosion throws what is within `r`. Returns what stood so close that glass would not survive. */
  blast(p: P3, r: number): Body[] {
    const close: Body[] = [];
    for (const b of this.bodies) {
      if (!b.here) continue; const e = b.on?.group.position, x = b.x + (e?.x ?? 0) - p.x, y = b.y + (e?.y ?? 0) - p.y, z = b.z + (e?.z ?? 0) - p.z, d = Math.hypot(x, y, z); if (d > r) continue;
      const k = 1 - d / r, v = (9 * k * b.build.mass) / (1 + b.build.mass / 5), n = 1 / Math.max(d, 0.2); if (k > 0.35) close.push(b);
      this.shove(b, 0.3 * b.reach * z * n, -0.35 * b.reach, -0.3 * b.reach * x * n, x * n * v, (y * n * 0.5 + 0.65) * v, z * n * v, 9);
    }
    return close;
  }

  /** The floor jerks: what is near hops and may fall over. */
  jerk(at: P3, r: number, x: number, z: number, k: number) {
    for (const b of this.bodies) { if (!b.here) continue; const e = b.on?.group.position; if (Math.hypot(b.x + (e?.x ?? 0) - at.x, b.z + (e?.z ?? 0) - at.z) > r) continue; const m = b.build.mass * k; this.shove(b, 0, b.reach * 0.3, 0, x * m, 0.5 * m, z * m, 1.6); }
  }
}
