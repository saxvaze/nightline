import type { CollisionWorld, P3 } from './Collision';

/** Falling off a roof costs health and time, never the mission. */
export const FALL_DEPTH = 9, FALL_COST = 20, FALL_LEAST = 15;

export const afterFall = (health: number) => Math.min(health, Math.max(FALL_LEAST, health - FALL_COST));

/** Remembers the last place where somebody stood well away from an edge. */
export class SafeSpot {
  at: P3 | null = null;

  note(p: P3, grounded: boolean, world: CollisionWorld) {
    if (grounded && Math.abs(p.y - world.level) < 0.3 && world.onGround(p.x, p.z, 1.5)) this.at = { x: p.x, y: world.level, z: p.z };
  }
}
