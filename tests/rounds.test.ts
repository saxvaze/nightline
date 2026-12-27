import { describe, expect, it } from 'vitest';
import { ROUNDS, line, openAt, total } from '../src/missions/rounds';

describe('the ten rounds', () => {
  it('get harder: more enemies every time, never fewer doors, never fewer at once', () => {
    expect(ROUNDS).toHaveLength(10);
    for (let i = 1; i < 10; i++) { expect(total(ROUNDS[i])).toBeGreaterThan(total(ROUNDS[i - 1])); expect(ROUNDS[i].doors.length).toBeGreaterThanOrEqual(ROUNDS[i - 1].doors.length); expect(ROUNDS[i].most).toBeGreaterThan(ROUNDS[i - 1].most); expect(ROUNDS[i].every).toBeLessThan(ROUNDS[i - 1].every); }
    expect(ROUNDS[9].doors).toHaveLength(12); expect(Math.max(...ROUNDS.map((q) => q.most))).toBeLessThanOrEqual(24);
  });
  it('only use doors that exist, each once', () => { for (const q of ROUNDS) { expect(new Set(q.doors).size).toBe(q.doors.length); for (const d of q.doors) expect(d >= 1 && d <= 12).toBe(true); } });
  it('send exactly who the table says, guards first', () => {
    for (const q of ROUNDS) { const l = line(q); expect(l).toHaveLength(total(q)); for (const k of ['guard', 'runner', 'heavy', 'drone'] as const) expect(l.filter((x) => x === k)).toHaveLength(q.foes[k] ?? 0); expect(l[0]).toBe('guard'); }
  });
  it('open some doors at once and the rest later', () => { for (const q of ROUNDS) { expect(openAt(q, 0).length).toBeGreaterThanOrEqual(2); if (q.doors.length > 2) expect(openAt(q, 0).length).toBeLessThan(q.doors.length); expect(openAt(q, Math.ceil(total(q) / 3))).toEqual(q.doors); } });
});
