import type { CollisionWorld, P3 } from '../world/Collision';
import { lerp } from '../world/random';

export type TidePhase = 'calm' | 'soon' | 'wave';
/** `steady` on the road and in the yard, `quick` on the low walkway, `off` behind a gate that is shut. */
export type TidePlan = 'steady' | 'quick' | 'off';

/** Seconds and metres. Everything a player could learn by heart is in this table. */
export const TIDE = {
  /** From the siren to the moment the wave comes over the edge. */
  warn: 4,
  /** From one siren to the next. */
  every: { steady: [28, 32], quick: [16, 18] },
  /** It comes in from the west and is gone in the east. */
  from: -26, to: 34, speed: 14,
  /** Whoever stands higher than this keeps dry. */
  high: 0.85,
  /** How far behind a wall the water comes down again. */
  lee: 2.4,
  /** Where the wall has to stop it: at the chest of who stands, lower for who ducks. */
  stand: 1.25, duck: 0.7,
  /** What it does to the player. It never kills. */
  hurt: 20, least: 15, shove: 9,
} as const;
/** Seconds the wave needs to cross. */
export const CROSSES = (TIDE.to - TIDE.from) / TIDE.speed;
/** It is heard coming this long before it is over the edge, and breaks against the wall after `ROAR` seconds. */
export const HEARD = 1.9, ROAR = 2.8;
/** Further behind the crest than this the water runs too low to throw anybody over. */
const BODY = 5;

/** The timetable of the sea: calm, a siren, a wave, and round again. */
export class Tide {
  phase: TidePhase = 'calm';
  /** Seconds until the next phase. */
  left = Infinity;
  plan: TidePlan = 'off';
  /** Where the crest is between west and east, or null while there is none. */
  front: number | null = null;
  /** Development only: freezes the crest, for looking at it with a still camera. */
  hold: number | null = null;
  private no = 0;
  private met = new WeakMap<object, number>();

  constructor(private random: () => number = Math.random) {}

  /** Changes how often it comes. It always starts with calm water; a wave that is on its way goes over first. */
  set(plan: TidePlan) { this.plan = plan; if (this.phase !== 'wave') this.calm(); }
  /** Sends one now, with the usual warning. */
  call() { if (this.phase === 'calm') { this.phase = 'soon'; this.left = TIDE.warn; } }

  private calm() {
    this.phase = 'calm'; this.front = null; if (this.plan === 'off') { this.left = Infinity; return; }
    const [lo, hi] = TIDE.every[this.plan]; this.left = lerp(lo, hi, this.random()) - TIDE.warn - CROSSES;
  }

  /** Returns the new phase on the frame it begins. */
  update(dt: number): TidePhase | null {
    if (this.hold !== null) { this.front = this.hold; return null; }
    this.left -= dt; if (this.phase === 'wave') this.front = TIDE.to - Math.max(0, this.left) * TIDE.speed;
    if (this.left > 0) return null;
    if (this.phase === 'calm') this.call();
    else if (this.phase === 'soon') { this.phase = 'wave'; this.left += CROSSES; this.front = TIDE.to - this.left * TIDE.speed; this.no++; }
    else this.calm();
    return this.phase;
  }

  /** True once for every wave: when it has reached somebody. Ask in every frame, whatever they do. */
  passes(who: object, x: number): boolean {
    const f = this.front; if (f === null || x > f || x < f - BODY || this.met.get(who) === this.no) return false;
    this.met.set(who, this.no); return true;
  }
}

/** Whether the wave goes over somebody without touching them. `low` is how far they duck, 0 to 1. */
export function dry(world: CollisionWorld, p: P3, low: number): boolean {
  if (p.y >= TIDE.high) return true;
  const y = p.y + lerp(TIDE.stand, TIDE.duck, low > 0.6 ? 1 : 0); return !world.clear({ x: p.x, y, z: p.z }, { x: p.x - TIDE.lee, y, z: p.z });
}
