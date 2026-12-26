import type { Kit } from '../core/Save';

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
  marker?: (ctx: C) => { x: number; y: number; z: number } | null;
  enter?: (ctx: C) => void;
  update?: (ctx: C, dt: number) => void;
  done: (ctx: C) => boolean;
  leave?: (ctx: C) => void;
}

export interface MissionDef<C> {
  id: string;
  title: string;
  map: 'city' | 'skyline' | 'train' | 'mountain';
  brief: string;
  next?: string;
  /** What you carry when you start here from the mission list. */
  kit?: Partial<Kit>;
  objectives: Objective<C>[];
}

export interface MissionEvents {
  onCheckpoint?: (index: number) => void;
  onObjective?: (text: string) => void;
  onComplete?: () => void;
}

export class MissionRunner<C> {
  index = 0;
  finished = false;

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
    if (this.finished || !o) return;
    o.update?.(this.ctx, dt);
    if (!o.done(this.ctx)) return;
    o.leave?.(this.ctx);
    if (this.index === this.def.objectives.length - 1) {
      this.finished = true;
      this.events.onComplete?.();
      return;
    }
    this.index++;
    this.begin();
  }

  private begin() {
    const o = this.current!;
    this.events.onObjective?.(o.text);
    this.events.onCheckpoint?.(this.index);
    o.enter?.(this.ctx);
  }
}
