import type { Kit } from '../core/Save';

/** The places a mission can happen in. */
export type MapName = 'city' | 'skyline' | 'train' | 'mountain' | 'valley' | 'range' | 'breakwater' | 'cedar';
export interface SpawnPoint { x: number; y: number; z: number; yaw: number }

/**
 * One step of a mission, and also one checkpoint.
 * `leave` must put the world in its finished state on its own (doors open, lights out),
 * because Continue calls it for every earlier step without calling `enter`.
 */
export interface Objective<C> {
  id: string;
  text: string;
  spawn: SpawnPoint;
  /** Set when this step happens somewhere else than the mission's own map. The game then loads that place before the step begins. */
  map?: MapName;
  marker?: (ctx: C) => { x: number; y: number; z: number } | null;
  enter?: (ctx: C) => void;
  update?: (ctx: C, dt: number) => void;
  done: (ctx: C) => boolean;
  leave?: (ctx: C) => void;
}

export interface MissionDef<C> {
  id: string;
  title: string;
  map: MapName;
  brief: string;
  next?: string;
  /** What you carry when you start here from the mission list. */
  kit?: Partial<Kit>;
  objectives: Objective<C>[];
}

/** Where a step happens. A checkpoint that no longer exists counts as the last one, as in `start`. */
export const mapOf = <C>(def: MissionDef<C>, i: number): MapName => def.objectives[Math.min(def.objectives.length - 1, Math.max(0, i))].map ?? def.map;

export interface MissionEvents {
  /** The next step happens on another map. It begins there, in a new game started from this checkpoint. */
  onTravel?: (index: number) => void;
  onCheckpoint?: (index: number) => void;
  onObjective?: (text: string) => void;
  onComplete?: () => void;
}

export class MissionRunner<C> {
  index = 0;
  finished = false;
  /** This place is done with; the next step waits on another map. */
  away = false;

  constructor(readonly def: MissionDef<C>, private ctx: C, private events: MissionEvents) {}

  get current(): Objective<C> | undefined { return this.def.objectives[this.index]; }

  start(checkpoint: number) {
    const last = this.def.objectives.length - 1;
    this.index = Math.min(last, Math.max(0, checkpoint));
    this.finished = false;
    for (let i = 0; i < this.index; i++) this.def.objectives[i].leave?.(this.ctx);
    this.begin();
  }

  update(dt: number) {
    const o = this.current;
    if (this.finished || this.away || !o) return;
    o.update?.(this.ctx, dt);
    if (!o.done(this.ctx)) return;
    o.leave?.(this.ctx);
    if (this.index === this.def.objectives.length - 1) {
      this.finished = true;
      this.events.onComplete?.();
      return;
    }
    const here = mapOf(this.def, this.index++);
    if (mapOf(this.def, this.index) !== here) { this.away = true; this.events.onCheckpoint?.(this.index); this.events.onTravel?.(this.index); return; }
    this.begin();
  }

  private begin() {
    const o = this.current!;
    this.events.onObjective?.(o.text);
    this.events.onCheckpoint?.(this.index);
    o.enter?.(this.ctx);
  }
}
