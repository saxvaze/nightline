import { describe, expect, it } from 'vitest';
import { MissionRunner, mapOf, type MissionDef } from '../src/missions/MissionRunner';

const make = () => {
  const log: string[] = [];
  const flags = new Set<string>();
  const step = (id: string) => ({
    id, text: id, spawn: { x: 0, y: 0, z: 0, yaw: 0 },
    enter: () => log.push('enter ' + id),
    done: () => flags.has(id),
    leave: () => log.push('leave ' + id),
  });
  const def: MissionDef<null> = { id: 'm', title: 'M', map: 'city', brief: '', objectives: [step('a'), step('b'), step('c')] };
  return { log, flags, def };
};

describe('MissionRunner', () => {
  it('walks through objectives, saving at each one, then completes once', () => {
    const { log, flags, def } = make();
    const saved: number[] = []; let completed = 0;
    const r = new MissionRunner(def, null, { onCheckpoint: (i) => saved.push(i), onComplete: () => completed++ });
    r.start(0);
    r.update(0.1); flags.add('a'); r.update(0.1); flags.add('b'); r.update(0.1); flags.add('c');
    r.update(0.1); r.update(0.1);
    expect(log).toEqual(['enter a', 'leave a', 'enter b', 'leave b', 'enter c', 'leave c']);
    expect(saved).toEqual([0, 1, 2]);
    expect(completed).toBe(1);
  });

  it('continuing at a checkpoint applies earlier results without replaying them', () => {
    const { log, def } = make();
    const r = new MissionRunner(def, null, {});
    r.start(2);
    expect(log).toEqual(['leave a', 'leave b', 'enter c']);
    expect(r.current?.id).toBe('c');
  });

  it('a checkpoint that no longer exists falls back to the last one', () => {
    const { def } = make();
    const r = new MissionRunner(def, null, {});
    r.start(42);
    expect(r.current?.id).toBe('c');
  });

  it('stops before a step on another map, with its checkpoint saved, and begins it only there', () => {
    const { log, flags, def } = make(); def.objectives[1].map = def.objectives[2].map = 'valley';
    const saved: number[] = [], went: number[] = [], r = new MissionRunner(def, null, { onCheckpoint: (i) => saved.push(i), onTravel: (i) => went.push(i) });
    r.start(0); flags.add('a'); flags.add('b'); r.update(0.1); r.update(0.1);
    expect(log).toEqual(['enter a', 'leave a']); expect(saved).toEqual([0, 1]); expect(went).toEqual([1]); expect(r.away).toBe(true);
    expect([0, 1, 2, 9].map((i) => mapOf(def, i))).toEqual(['city', 'valley', 'valley', 'valley']);
    const there = new MissionRunner(def, null, {}); there.start(1);
    expect(log.slice(2)).toEqual(['leave a', 'enter b']); expect(there.away).toBe(false);
  });
});
