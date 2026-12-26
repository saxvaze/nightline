import type { GameMap } from '../maps/GameMap';
import type { P3 } from '../world/Collision';
import type { Spot } from '../world/Nav';
import { clamp, damp, lerp } from '../world/random';
import type { Pose } from './figures';
import { PROWL, REEL, SPRINT, slash } from './runnerLook';

/**
 * How the runner hunts: round the side and between cover, then a raised knife, a lunge, one cut, and away again.
 * The raised knife is the player's chance: a step aside or a shot, and nothing lands.
 */
export const CHASE = {
  speed: 6.2,
  /** The knife is up for so long before the lunge. For the last part of it the runner no longer follows the player. */
  raise: 0.4, raiseEasy: 0.62, blind: 0.12,
  /** Seconds and metres of a lunge, the share of it after which the blade lands, and how near it comes to the player. */
  lunge: 0.3, far: 2.5, lands: 0.7, near: 0.85,
  /** From how far a strike begins, how far the blade reaches, and how much to the side of straight ahead (cosine). */
  from: 3, reach: 1.5, front: 0.7,
  /** Standing in the follow-through, breaking away, and reeling from a shot. */
  recover: 0.34, away: [1, 2] as [number, number], reel: 0.55,
  /** Nobody comes nearer than this. */
  body: 0.62,
};
export type Phase = 'close' | 'circle' | 'raise' | 'lunge' | 'recover' | 'away' | 'reel';

/** Whether the blade meets somebody at (dx, dy, dz) from the runner, who strikes along (x, z). */
export function cuts(dx: number, dy: number, dz: number, x: number, z: number): boolean {
  const d = Math.hypot(dx, dz); return d <= CHASE.reach && Math.abs(dy) < 1.15 && (d < 0.3 || (dx * x + dz * z) / d >= CHASE.front);
}
/** Which way round to come: the side of the player's line of aim the runner is on already. 1 is to the left of it. `off` is how far off that line, 0 to PI. */
export function side(dx: number, dz: number, yaw: number): { side: 1 | -1; off: number } {
  const a = Math.atan2(-dx, -dz) - yaw, off = Math.atan2(Math.sin(a), Math.cos(a)); return { side: off >= 0 ? 1 : -1, off: Math.abs(off) };
}

/** What the chase needs to know each frame. `yaw` is where the player looks. */
export interface Hunt {
  map: GameMap; easy: boolean;
  pos: P3; yaw: number; sees: boolean;
  target: { pos: P3; eye: P3; yaw?: number };
  mayStrike(): boolean;
}
/** What the runner does in this frame: speed wanted, how quickly it is reached, which way to face, how to look. `cut` is true in the one frame the blade lands. */
export interface Order { x: number; z: number; grip: number; face: number | null; turn: number; pose: Pose; quick: number; said: 'raise' | 'cut' | 'miss' | null }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Chase {
  phase: Phase = 'circle';
  /** Seconds left in this phase. */
  private left = 0.2 + Math.random() * 0.4;
  private path: Spot[] = []; private plan = 0; private direct = false;
  private dir = { x: 0, z: -1 }; private go = 0; private struck = false; private hand: 0 | 1 = 0;
  /** How the player has been moving, a little behind the truth: a steady walk is met halfway, a sudden step is not. */
  private lead = { x: 0, z: 0 }; private was: Spot | null = null;
  private turn: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  private clock = Math.random() * 9;

  get striking() { return this.phase === 'raise' || this.phase === 'lunge'; }

  /** Shot. While it is about to strike any hit breaks the strike; otherwise only a heavy one makes it stumble. */
  hit(amount: number) {
    if (this.phase === 'raise' || (this.phase === 'lunge' && !this.struck)) this.set('reel', CHASE.reel); else if (amount > 24 && this.phase !== 'reel') this.set('reel', 0.26);
  }
  /** Forgets what it was doing: it has lost the player, or the player is down. */
  reset() { if (this.phase !== 'circle') this.set('circle', 0.3); this.path = []; this.was = null; this.lead = { x: 0, z: 0 }; }

  private set(p: Phase, secs: number) { this.phase = p; this.left = secs; this.path = []; this.plan = 0; this.direct = false; }

  update(dt: number, h: Hunt): Order {
    const t = h.target, dx = t.pos.x - h.pos.x, dz = t.pos.z - h.pos.z, dist = Math.hypot(dx, dz) || 1e-3, to = Math.atan2(-dx, -dz), o: Order = { x: 0, z: 0, grip: 10, face: null, turn: 9, pose: SPRINT, quick: 9, said: null };
    this.clock += dt; this.left -= dt; this.plan -= dt;
    if (this.was && dt > 0) { const vx = (t.pos.x - this.was.x) / dt, vz = (t.pos.z - this.was.z) / dt; if (Math.hypot(vx, vz) < 14) { this.lead.x = damp(this.lead.x, vx, 5, dt); this.lead.z = damp(this.lead.z, vz, 5, dt); } }
    this.was = { x: t.pos.x, z: t.pos.z };

    if (this.phase === 'reel') { o.pose = REEL; o.quick = 16; o.face = null; o.grip = 7; if (this.left <= 0) this.flee(h, 0.7); return o; }
    if (this.phase === 'raise') {
      const whole = h.easy ? CHASE.raiseEasy : CHASE.raise;
      if (this.left > CHASE.blind) this.aim(h, this.left + CHASE.lunge * CHASE.lands);
      o.pose = slash(this.hand, 0); o.quick = 17; o.face = Math.atan2(-this.dir.x, -this.dir.z); o.turn = 12;
      // Keeps up with somebody who walks away from it, or it would only ever hit people who stand still
      const leaves = Math.max(0, this.lead.x * this.dir.x + this.lead.z * this.dir.z), creep = dist > 1.6 ? Math.min(CHASE.speed, 2.4 * clamp(this.left / whole, 0.2, 1) + leaves) : leaves * 0.6; o.x = this.dir.x * creep; o.z = this.dir.z * creep;
      if (this.left <= 0) { const s = CHASE.lunge * CHASE.lands; this.go = clamp((dx + this.lead.x * s) * this.dir.x + (dz + this.lead.z * s) * this.dir.z - CHASE.near, 0.15, CHASE.far); this.set('lunge', CHASE.lunge); this.struck = false; }
      return o;
    }
    if (this.phase === 'lunge') {
      const k = 1 - this.left / CHASE.lunge, v = this.go / (CHASE.lunge * CHASE.lands), solid = h.map.collision.onGround(h.pos.x + this.dir.x * 0.6, h.pos.z + this.dir.z * 0.6);
      // All the way there when the blade lands; then the arm carries on and the legs brake
      const run = solid ? v * (k < CHASE.lands ? 1.06 : 0.12) : 0; o.x = this.dir.x * run; o.z = this.dir.z * run; o.grip = 60; o.face = Math.atan2(-this.dir.x, -this.dir.z); o.turn = 12; o.pose = slash(this.hand, k < CHASE.lands ? (0.5 * k) / CHASE.lands : 0.5 + (0.5 * (k - CHASE.lands)) / (1 - CHASE.lands)); o.quick = 60;
      if (!this.struck && k >= CHASE.lands) {
        this.struck = true; const y = h.pos.y + 1, hit = cuts(dx, t.pos.y - h.pos.y, dz, this.dir.x, this.dir.z) && h.map.collision.clear({ x: h.pos.x, y, z: h.pos.z }, { x: t.pos.x, y: Math.min(t.eye.y, y), z: t.pos.z }); o.said = hit ? 'cut' : 'miss';
      }
      if (this.left <= 0) { this.set('recover', CHASE.recover * (h.easy ? 1.5 : 1)); this.hand = this.hand ? 0 : 1; }
      return o;
    }
    if (this.phase === 'recover') { o.pose = slash(this.hand ? 0 : 1, 1); o.quick = 30; o.face = null; o.grip = 9; if (this.left <= 0) this.flee(h, lerp(...CHASE.away, Math.random()) + (h.easy ? 0.7 : 0)); return o; }
    if (this.phase === 'away') {
      this.follow(h, o, 1); if (this.left <= 0 || !this.path.length) this.set('circle', Math.random() * (h.easy ? 1.6 : 0.8)); return o;
    }

    // Near enough and nothing in between: strike, if it is this one's turn
    const level = Math.abs(t.pos.y - h.pos.y) < 1.15, off = Math.abs(wrap(to - h.yaw));
    if (dist < CHASE.from && level && this.left <= 0 && off < 0.9 && this.open(h) && h.mayStrike()) {
      this.set('raise', h.easy ? CHASE.raiseEasy : CHASE.raise); this.aim(h, 0.4); o.said = 'raise'; o.pose = slash(this.hand, 0); o.quick = 17; o.face = to; return o;
    }
    const wait = dist < 7 && (this.left > 0 || !level || !h.mayStrike());
    if (wait) { this.circle(h, o, dx / dist, dz / dist, dist); o.face = to; o.pose = PROWL; o.quick = 8; this.phase = 'circle'; return o; }
    this.phase = 'close';
    if (this.plan <= 0 || (!this.path.length && !this.direct)) this.approach(h, dist);
    this.follow(h, o, h.sees && dist > 5 ? 1 : 0);
    if (dist < 4.5) { o.face = to; if (dist < 2.2) { o.x *= 0.5; o.z *= 0.5; } }
    return o;
  }

  /** Points the strike at where the player will be in `secs`, and settles how far to jump. */
  private aim(h: Hunt, secs: number) {
    const x = h.target.pos.x + this.lead.x * secs - h.pos.x, z = h.target.pos.z + this.lead.z * secs - h.pos.z, d = Math.hypot(x, z) || 1e-3;
    this.dir = { x: x / d, z: z / d }; this.go = clamp(d - CHASE.near, 0.15, CHASE.far);
  }
  private open(h: Hunt) { const { collision } = h.map, a = h.pos, b = h.target.pos; return [0.6, 1.15].every((y) => collision.clear({ x: a.x, y: a.y + y, z: a.z }, { x: b.x, y: a.y + y, z: b.z })); }

  /** Goes round the player at some metres, until it is its turn. */
  private circle(h: Hunt, o: Order, nx: number, nz: number, dist: number) {
    const free = (s: number) => { const x = h.pos.x - nz * s * 1.1, z = h.pos.z + nx * s * 1.1; return h.map.nav.isFree(x, z); };
    if (!free(this.turn)) this.turn = this.turn > 0 ? -1 : 1;
    const v = 2.9, r = clamp((dist - 4.6) * 1.4, -v, v), s = free(this.turn) ? this.turn * v : 0; let x = -nz * s + nx * r, z = nx * s + nz * r;
    if (!h.map.nav.isFree(h.pos.x + Math.sign(x) * 0.6, h.pos.z + Math.sign(z) * 0.6) && r < 0) { x = -nz * s; z = nx * s; }
    const l = Math.hypot(x, z); if (l > v) { x *= v / l; z *= v / l; } o.x = x; o.z = z;
  }

  /** The way in: first to a place at the player's side, behind something if there is anything, then straight at them. */
  private approach(h: Hunt, dist: number) {
    const { nav, collision } = h.map, t = h.target, s = side(h.pos.x - t.pos.x, h.pos.z - t.pos.z, t.yaw ?? Math.atan2(t.pos.x - h.pos.x, t.pos.z - h.pos.z)); this.plan = 0.4 + Math.random() * 0.25;
    if (s.off < 0.12) s.side = this.turn; else this.turn = s.side;
    this.direct = dist < 5 || s.off > 1.05 || dist > 45;
    if (!this.direct) {
      let best: Spot | null = null, top = -Infinity; const yaw = t.yaw ?? 0;
      for (let i = 0; i < 8; i++) {
        const a = yaw + s.side * (0.9 + Math.random() * 0.75), r = clamp(dist * (0.4 + Math.random() * 0.35), 4.2, 13), x = t.pos.x - Math.sin(a) * r, z = t.pos.z - Math.cos(a) * r; if (!nav.isFree(x, z)) continue;
        const v = (collision.clear({ x, y: h.pos.y + 1, z }, t.eye) ? 0 : 2.5) - Math.hypot(x - h.pos.x, z - h.pos.z) * 0.22 - r * 0.12; if (v > top) { top = v; best = { x, z }; }
      }
      const way = best && nav.find(h.pos.x, h.pos.z, best.x, best.z); if (way?.length) { this.path = way; this.plan = 0.9; return; }
    }
    this.direct = true; this.path = nav.find(h.pos.x, h.pos.z, t.pos.x, t.pos.z);
  }

  /** Out of the light again: away from the player, to the side, behind something. */
  private flee(h: Hunt, secs: number) {
    this.set('away', secs); const { nav, collision } = h.map, t = h.target, from = Math.atan2(h.pos.x - t.pos.x, h.pos.z - t.pos.z); let best: Spot | null = null, top = -Infinity;
    for (let i = 0; i < 9; i++) {
      const a = from + (Math.random() - 0.5) * 2.6, r = 6 + Math.random() * 3.5, x = t.pos.x + Math.sin(a) * r, z = t.pos.z + Math.cos(a) * r; if (!nav.isFree(x, z)) continue;
      const v = (collision.clear({ x, y: h.pos.y + 1, z }, t.eye) ? 0 : 3) + (t.yaw === undefined ? 0 : side(x - t.pos.x, z - t.pos.z, t.yaw).off * 0.7) - Math.hypot(x - h.pos.x, z - h.pos.z) * 0.1; if (v > top) { top = v; best = { x, z }; }
    }
    this.path = best ? nav.find(h.pos.x, h.pos.z, best.x, best.z) : [];
  }

  /** Runs along the path. `weave` swings it from side to side, which is hard to aim at. */
  private follow(h: Hunt, o: Order, weave: number) {
    let p = this.path[0]; while (p && Math.hypot(p.x - h.pos.x, p.z - h.pos.z) < 0.5) { this.path.shift(); p = this.path[0]; }
    if (!p) return;
    let x = p.x - h.pos.x, z = p.z - h.pos.z; const d = Math.hypot(x, z); x /= d; z /= d;
    if (weave && d > 1.6) { const s = Math.sin(this.clock * 4.4) * 0.42 * weave, e = Math.sign(s); if (h.map.nav.isFree(h.pos.x - z * e * 0.9, h.pos.z + x * e * 0.9)) { const vx = x - z * s, vz = z + x * s, l = Math.hypot(vx, vz); x = vx / l; z = vz / l; } }
    o.x = x * CHASE.speed; o.z = z * CHASE.speed; o.face = Math.atan2(-x, -z);
  }
}
