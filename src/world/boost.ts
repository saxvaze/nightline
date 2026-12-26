import type { P3 } from './Collision';

/**
 * `leap` throws you over cover in the open. `dash` shoots you along a carriage, under its roof and through its doors.
 * `vault` carries you from one roof to the next: it needs `to`, the place where you should land.
 */
export type BoostKind = 'leap' | 'dash' | 'vault';
export interface Pad {
  x: number; y: number; z: number; kind: BoostKind;
  to?: P3;
  /** Lands exactly on `to`, whatever keys are held. For a jump that must not miss. */
  sure?: boolean;
}

export const GRAVITY = 15.5;
/**
 * `up` and `along` are launch speeds. `slide` is how long the rush lasts after touching down.
 * A leap must stay under 3.2 m: any higher and the player can step onto ledges and carriage roofs.
 */
export const BOOST = {
  leap: { up: 9.8, along: 13, slide: 0.12 },
  dash: { up: 3.1, along: 15.5, slide: 0.3 },
  vault: { up: 12.5, along: 18, slide: 0.15 },
} satisfies Record<BoostKind, { up: number; along: number; slide: number }>;

/** Half the width of a pad's base, and how close the player's feet must come. */
export const PAD_HALF: Record<BoostKind, number> = { leap: 0.8, dash: 0.56, vault: 1.6 };
/** Above aiming and crouching speed, below walking: whoever creeps across is not thrown. */
export const PAD_MIN_SPEED = 3.4;
/** How far beyond its edge a pad still catches you. Tight on the train, so there is a free lane past it. */
const REACH: Record<BoostKind, number> = { leap: 0.3, dash: 0.15, vault: 0.2 }, COLUMN = 1.3;
/** A vault only throws somebody who runs towards the landing place, at most 60 degrees off, and turns them this far towards it. */
const VAULT_CONE = Math.cos(Math.PI / 3) - 1e-6, VAULT_STEER = 0.8;

const towards = (p: Pad, dir: { x: number; z: number }) => {
  const dx = p.to!.x - p.x, dz = p.to!.z - p.z;
  return (dir.x * dx + dir.z * dz) / ((Math.hypot(dir.x, dir.z) || 1) * Math.hypot(dx, dz)) >= VAULT_CONE;
};

/** The pad that should launch a player moving at `speed` in the direction `dir`, if any. */
export function padUnder<T extends Pad>(pads: readonly T[], feet: P3, speed: number, dir?: { x: number; z: number }): T | null {
  if (speed < PAD_MIN_SPEED) return null;
  return pads.find((p) => Math.hypot(feet.x - p.x, feet.z - p.z) < PAD_HALF[p.kind] + REACH[p.kind] && feet.y - p.y > -0.3 && feet.y - p.y < COLUMN && (!p.to || !dir || towards(p, dir))) ?? null;
}

/** Up and onward, the way the player was already going. The peak is the same however high `above` the pad they were. */
export function launchVelocity(kind: BoostKind, vx: number, vz: number, above = 0): P3 {
  const { up, along } = BOOST[kind], len = Math.hypot(vx, vz) || 1;
  return { x: (vx / len) * along, y: Math.sqrt(Math.max(0, up * up - 2 * GRAVITY * Math.max(0, above))), z: (vz / len) * along };
}

/** The launch from a vault pad: most of the way towards the landing place, or exactly onto it when the pad is `sure`. */
export function vaultVelocity(p: Pad, feet: P3, vx: number, vz: number): P3 {
  const { up, along } = BOOST.vault, to = p.to!, y = Math.sqrt(Math.max(0, up * up - 2 * GRAVITY * Math.max(0, feet.y - p.y)));
  if (p.sure) {
    const t = (y + Math.sqrt(y * y + 2 * GRAVITY * Math.max(0, feet.y - to.y))) / GRAVITY;
    return { x: (to.x - feet.x) / t, y, z: (to.z - feet.z) / t };
  }
  const run = Math.atan2(vx, -vz), aim = Math.atan2(to.x - feet.x, feet.z - to.z), off = Math.atan2(Math.sin(aim - run), Math.cos(aim - run)), a = run + off * VAULT_STEER;
  // Whoever touches the back of the pad first has further to go: count from its middle, so every jump is the same length.
  const behind = ((p.x - feet.x) * (to.x - p.x) + (p.z - feet.z) * (to.z - p.z)) / Math.hypot(to.x - p.x, to.z - p.z), speed = along + (behind * GRAVITY) / (2 * up);
  return { x: Math.sin(a) * speed, y, z: -Math.cos(a) * speed };
}

/** How fast the keys take over again. Low in the air, so a launch carries you even if you let go. */
export const boostGrip = (grounded: boolean) => (grounded ? 4 : 0.6);
