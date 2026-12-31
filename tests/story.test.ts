import { describe, expect, it } from 'vitest';
import { FIRST_MISSION } from '../src/core/Save';
import { LANDINGS, line, sizeOf } from '../src/missions/rush';

const files = import.meta.glob('../src/missions/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const next = Object.fromEntries(Object.values(files).flatMap((s) => { const m = s.match(/id: '([a-z-]+)', title: '/); return m ? [[m[1], s.match(/\bnext: '([a-z-]+)'/)?.[1]]] : []; }));

describe('the story', () => {
  it('goes from the first mission to the last, through every one, in the order of the menu', () => {
    const way: string[] = []; for (let id: string | undefined = FIRST_MISSION; id && way.length < 20; id = next[id]) { expect(Object.keys(next)).toContain(id); way.push(id); }
    expect(way).toEqual(['dead-drop', 'skyline', 'northbound', 'whiteout', 'treeline', 'longshot', 'breakwater']); expect(way).toHaveLength(Object.keys(next).length);
  });
});
describe('who leaves a boat in which order', () => {
  it('is exactly who the table says, guards first', () => {
    for (const q of LANDINGS) { const l = line(q); expect(l).toHaveLength(sizeOf(q)); for (const k of ['guard', 'runner', 'heavy', 'drone'] as const) expect(l.filter((x) => x === k)).toHaveLength(q.foes[k] ?? 0); expect(l[0]).toBe('guard'); }
  });
});
