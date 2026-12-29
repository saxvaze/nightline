import type { EnemyKind } from '../entities/Enemy';

/** One round on the proving ground: which doors open, who comes through them, and how fast. */
export interface Round {
  /** In the order they open. The first half opens at once, the rest when a third of the enemies are out. */
  readonly doors: readonly number[];
  readonly foes: Readonly<Partial<Record<EnemyKind, number>>>;
  /** The most that may be on the field together. */
  readonly most: number;
  /** Seconds between two groups. */
  readonly every: number;
}

export const ROUNDS: readonly Round[] = [
  { doors: [12, 1], foes: { guard: 10 }, most: 8, every: 3.2 },
  { doors: [12, 1, 4], foes: { guard: 16 }, most: 10, every: 3 },
  { doors: [11, 2, 3, 10], foes: { guard: 16, runner: 6 }, most: 12, every: 2.8 },
  { doors: [6, 7, 12, 1], foes: { guard: 21, runner: 7 }, most: 14, every: 2.6 },
  { doors: [2, 11, 4, 9, 6, 7], foes: { guard: 24, runner: 7, heavy: 3 }, most: 16, every: 2.5 },
  { doors: [3, 10, 5, 8, 12, 1], foes: { guard: 25, runner: 8, heavy: 3, drone: 4 }, most: 18, every: 2.4 },
  { doors: [12, 6, 1, 7, 3, 9, 4, 10], foes: { guard: 31, runner: 10, heavy: 3, drone: 4 }, most: 20, every: 2.3 },
  { doors: [2, 5, 8, 11, 12, 6, 3, 9], foes: { guard: 34, runner: 12, heavy: 6, drone: 4 }, most: 22, every: 2.2 },
  { doors: [1, 7, 4, 10, 2, 8, 5, 11, 3, 9], foes: { guard: 38, runner: 15, heavy: 6, drone: 5 }, most: 23, every: 2.1 },
  { doors: [12, 6, 3, 9, 1, 7, 4, 10, 2, 8, 5, 11], foes: { guard: 47, runner: 19, heavy: 8, drone: 6 }, most: 24, every: 2 },
];
export const total = (q: Pick<Round, 'foes'>) => Object.values(q.foes).reduce((a, n) => a + n, 0);
/** The doors that are open once `out` enemies have come. */
export const openAt = (q: Round, out: number) => (out * 3 >= total(q) ? q.doors : q.doors.slice(0, Math.max(2, Math.ceil(q.doors.length / 2))));

/** Who comes in which order: guards all the way through, the others spread over what follows the first few. */
export function line(q: Pick<Round, 'foes'>): EnemyKind[] {
  const n = total(q), out: (EnemyKind | null)[] = Array(n).fill(null), first = Math.min(5, Math.floor(n / 4));
  for (const kind of ['heavy', 'drone', 'runner'] as const) {
    const k = q.foes[kind] ?? 0; for (let i = 0; i < k; i++) { let at = first + Math.floor(((i + 0.5) / k) * (n - first)); while (out[at]) at = at + 1 < n ? at + 1 : first; out[at] = kind; }
  }
  return out.map((k) => k ?? 'guard');
}
