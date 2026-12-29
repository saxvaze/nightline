import type { EnemyKind } from '../entities/Enemy';
import { DETAIL } from '../world/detail';

/** One boat at the edge of the yard: when it lands, and who is on it. */
export interface Landing { readonly boat: 0 | 1 | 2; readonly at: number; readonly foes: Readonly<Partial<Record<EnemyKind, number>>> }
/** The rush. Sixty of them, more than the rifle can answer: this is what the machine gun is for. */
export const LANDINGS: readonly Landing[] = [
  { boat: 0, at: 5, foes: { guard: 14, runner: 3 } },
  { boat: 1, at: 26, foes: { guard: 14, runner: 4, heavy: 2 } },
  { boat: 2, at: 48, foes: { guard: 11, runner: 5, heavy: 2, drone: 5 } },
];
/** The most that may be in the yard together, how many leave a boat at once, and the seconds between two groups. */
export const RUSH = { most: DETAIL.lite ? 12 : 24, group: 3, every: 2.4 };
export const sizeOf = (q: Landing) => Object.values(q.foes).reduce((a, n) => a + n, 0);
export const RUSH_TOTAL = LANDINGS.reduce((a, q) => a + sizeOf(q), 0);
