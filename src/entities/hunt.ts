import type { Spot } from '../world/Nav';

/** What an enemy remembers about a player it can no longer see: where to look first, and where to look after that. */
export class Trail {
  at: Spot | null = null;
  private tries = 0;

  constructor(private random: () => number = Math.random) {}

  see(p: Spot) { this.at = { x: p.x, z: p.z }; this.tries = 0; }

  /** A shot heard from `away` metres off. The further, the vaguer. */
  hear(p: Spot, away: number) {
    const a = this.random() * 6.283, r = this.random() * (2 + away * 0.45);
    this.see({ x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r });
  }

  /** The next place to look: the spot itself, then a widening circle around it. */
  next(): Spot {
    const p = this.at ?? { x: 0, z: 0 }, n = this.tries++;
    if (!n) return { ...p };
    const a = this.random() * 6.283, r = Math.min(10, 2.5 + n * 1.2) * (0.6 + this.random() * 0.4);
    return { x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r };
  }
}
