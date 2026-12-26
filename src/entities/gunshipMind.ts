/** What the gunship is doing, as numbers only. `gunship.ts` draws it and flies it. */
export type Phase = 'arrive' | 'search' | 'aim' | 'fire' | 'turn' | 'down';
export const PHASES = { arrive: 3.4, search: 7, aim: 0.7, fire: 2.5, turn: 3.2 };
export const ENGINE_HEALTH = 420, FIND_SECS = 0.8;
/** Between attacks the engines sit behind their covers. */
const COVERED = 0.3;

export class GunshipMind {
  phase: Phase = 'arrive';
  /** Seconds spent in this phase. */
  t = 0;
  readonly engines: [number, number] = [ENGINE_HEALTH, ENGINE_HEALTH];
  /** How sure it is of where the player is, 0 to 1. */
  found = 0;

  get angry() { return this.engines.some((e) => e <= 0); }
  /** Engines uncovered and glowing: the time to shoot. */
  get open() { return this.phase === 'turn'; }
  private get length() { const p = this.phase; return p === 'down' ? Infinity : p === 'search' && this.angry ? PHASES.search * 0.6 : p === 'fire' && this.angry ? PHASES.fire * 1.25 : PHASES[p]; }

  private go(p: Phase) { this.phase = p; this.t = 0; this.found = 0; }

  /** `seen` is true while the player stands in the light with nothing in between. */
  update(dt: number, seen: boolean) {
    this.t += dt;
    if (this.phase === 'search') {
      this.found = Math.max(0, Math.min(1, this.found + (seen ? dt / FIND_SECS : -dt * 0.8)));
      if (this.found >= 1) { this.go('aim'); return; }
    }
    if (this.t < this.length) return;
    this.go(({ arrive: 'search', search: 'aim', aim: 'fire', fire: 'turn', turn: 'search', down: 'down' } as const)[this.phase]);
  }

  /** A shot on the hull or on engine 0 or 1. */
  hit(part: 'hull' | 0 | 1, damage: number): 'none' | 'hurt' | 'broke' | 'down' {
    if (part === 'hull' || this.phase === 'down' || this.phase === 'arrive' || this.engines[part] <= 0) return 'none';
    this.engines[part] = Math.max(0, this.engines[part] - damage * (this.open ? 1 : COVERED));
    if (this.engines[part] > 0) return 'hurt';
    if (this.engines.every((e) => e <= 0)) { this.go('down'); return 'down'; }
    return 'broke';
  }
}
