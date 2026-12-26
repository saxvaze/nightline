import { clamp, lerp, smooth } from '../world/random';

interface P3 { x: number; y: number; z: number }
/** Somebody who can be aimed at: where the feet are, and how high and wide the part is that counts. */
export interface AimTarget extends P3 { low: number; high: number; wide: number }
export interface AimHelp {
  eye: P3; yaw: number; pitch: number;
  /** 0 from the hip, 1 through the sight. */
  aim: number; firing: boolean; /** Seconds since the gun was raised. */ sinceAim: number;
  /** What the thumb did this frame. */
  lookX: number; lookY: number;
  /** As far as the player can see. */
  range: number;
  targets: readonly AimTarget[];
  clear(a: P3, b: P3): boolean;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Angles in radians: how wide the help reaches round a target from the hip and through the sight, and how fast it turns. */
const REACH = 0.05, REACH_AIM = 0.075, RATE = 0.3, SNAP = 2.4, SNAP_FOR = 0.25;

/**
 * Makes up for a thumb being coarser than a mouse. The swipe gets slower on a target, and while aiming or firing the
 * view leans a little towards it. It never turns by itself, never helps through a wall, and lets go of anybody the
 * player is turning away from.
 */
export function helpAim(h: AimHelp, dt: number): { slow: number; yaw: number; pitch: number } {
  const none = { slow: 1, yaw: 0, pitch: 0 }, reach = lerp(REACH, REACH_AIM, h.aim);
  let best = reach, found: { yaw: number; pitch: number; half: number; at: P3 } | null = null;
  for (const t of h.targets) {
    const dx = t.x - h.eye.x, dz = t.z - h.eye.z, flat = Math.hypot(dx, dz); if (flat > h.range || flat < 0.5) continue;
    const yaw = wrap(Math.atan2(-dx, -dz) - h.yaw), low = Math.atan2(t.y + t.low - h.eye.y, flat), high = Math.atan2(t.y + t.high - h.eye.y, flat);
    // Anywhere from the belt to the head is right, so a player who aims at a head stays there
    const pitch = clamp(h.pitch, low, high) - h.pitch, half = Math.atan2(t.wide, flat), off = Math.max(0, Math.hypot(Math.max(0, Math.abs(yaw) - half), pitch)); if (off >= best) continue;
    const at = { x: t.x, y: h.eye.y + Math.tan(h.pitch + pitch) * flat, z: t.z }; if (!h.clear(h.eye, at)) continue;
    best = off; found = { yaw, pitch, half, at };
  }
  if (!found) return none;
  const slow = lerp(lerp(0.62, 0.55, h.aim), 1, smooth(0, reach, best)), snap = h.aim > 0 && h.sinceAim < SNAP_FOR;
  if (!snap && !h.firing && h.aim < 0.5) return { ...none, slow };
  const rate = (snap ? SNAP : RATE) * dt, pull = (off: number, look: number, slack: number) => (look * off > 0.5 * Math.abs(off) ? 0 : Math.sign(off) * Math.min(Math.max(0, Math.abs(off) - slack), rate));
  // `lookX` to the right makes yaw smaller, `lookY` down makes pitch smaller
  return { slow, yaw: pull(found.yaw, h.lookX, found.half * 0.35), pitch: pull(found.pitch, h.lookY, 0) };
}
