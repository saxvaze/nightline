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
export const sizeOf = (q: Pick<Landing, 'foes'>) => Object.values(q.foes).reduce((a, n) => a + n, 0);
export const RUSH_TOTAL = LANDINGS.reduce((a, q) => a + sizeOf(q), 0);

/** Who comes in which order: guards all the way through, the others spread over what follows the first few. */
export function line(q: Pick<Landing, 'foes'>): EnemyKind[] {
  const n = sizeOf(q), out: (EnemyKind | null)[] = Array(n).fill(null), first = Math.min(5, Math.floor(n / 4));
  for (const kind of ['heavy', 'drone', 'runner'] as const) {
    const k = q.foes[kind] ?? 0; for (let i = 0; i < k; i++) { let at = first + Math.floor(((i + 0.5) / k) * (n - first)); while (out[at]) at = at + 1 < n ? at + 1 : first; out[at] = kind; }
  }
  return out.map((k) => k ?? 'guard');
}
