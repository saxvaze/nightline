import { describe, expect, it } from 'vitest';
import { CHASE, Chase, cuts, side, type Hunt } from '../src/entities/chase';

/** An empty field: nothing in the way, every path a straight line. */
const field = { nav: { isFree: () => true, find: (_x: number, _z: number, x: number, z: number) => [{ x, z }] }, collision: { clear: () => true, onGround: () => true } } as unknown as Hunt['map'];
function fight(o: { easy?: boolean; mayStrike?: boolean; step?: (raised: number, t: { x: number; z: number }, from: { x: number; z: number }) => void; each?: (c: Chase) => void }, secs = 12) {
  const c = new Chase(), pos = { x: 0, y: 0, z: -12 }, at = { x: 0, y: 0, z: 0 }; let yaw = Math.PI, up = -1; const said: [string, number][] = [], dt = 1 / 60;
  for (let t = 0; t < secs; t += dt) {
    const r = c.update(dt, { map: field, easy: !!o.easy, pos, yaw, sees: true, target: { pos: at, eye: { x: at.x, y: 1.6, z: at.z }, yaw: 0 }, mayStrike: () => o.mayStrike ?? true });
    if (r.face !== null) yaw = r.face; pos.x += r.x * dt; pos.z += r.z * dt; if (r.said) said.push([r.said, t]); if (r.said === 'raise') up = 0; else if (up >= 0) up += dt; o.step?.(up, at, pos); o.each?.(c);
  }
  return said;
}

describe('the runner', () => {
  it('cuts only within reach, in front and on the same level', () => {
    expect(cuts(0, 0, -1.2, 0, -1)).toBe(true); expect(cuts(0, 0, -CHASE.reach - 0.1, 0, -1)).toBe(false);
    expect(cuts(1.2, 0, 0, 0, -1)).toBe(false); expect(cuts(0, 0, 1.2, 0, -1)).toBe(false); expect(cuts(0, 1.5, -1, 0, -1)).toBe(false);
  });
  it('knows which side of the line of aim it is on', () => {
    expect(side(-5, -5, 0)).toMatchObject({ side: 1 }); expect(side(5, -5, 0)).toMatchObject({ side: -1 }); expect(side(0, 5, 0).off).toBeCloseTo(Math.PI);
  });
  it('raises the knife for its full time before the blade lands', () => {
    for (const easy of [false, true]) {
      const said = fight({ easy }), i = said.findIndex(([w]) => w === 'raise'); expect(i).toBeGreaterThanOrEqual(0);
      expect(said[i + 1][0]).toBe('cut'); expect(said[i + 1][1] - said[i][1]).toBeGreaterThan(easy ? CHASE.raiseEasy : CHASE.raise);
    }
  });
  it('breaks away for a second at least between two strikes', () => {
    const up = fight({}, 30).filter(([w]) => w === 'raise').map(([, t]) => t); expect(up.length).toBeGreaterThan(2); for (let i = 1; i < up.length; i++) expect(up[i] - up[i - 1]).toBeGreaterThan(CHASE.away[0] + CHASE.raise);
  });
  it('misses somebody who steps aside while the knife is up', () => {
    const said = fight({ step: (up, t, from) => { if (up > 0.2 && up < 0.8) { const x = t.x - from.x, z = t.z - from.z, d = Math.hypot(x, z); t.x -= (z / d) * 4.7 / 60; t.z += (x / d) * 4.7 / 60; } } }, 30); const cut = said.filter(([w]) => w === 'cut').length, miss = said.filter(([w]) => w === 'miss').length;
    expect(miss).toBeGreaterThan(2); expect(cut / (cut + miss)).toBeLessThan(0.3);
  });
  it('waits for its turn', () => { expect(fight({ mayStrike: false }, 20)).toEqual([]); });
  it('drops the strike when it is shot with the knife up', () => {
    const said = fight({ each: (c) => { if (c.phase === 'raise') c.hit(5); } }, 20); expect(said.some(([w]) => w === 'raise')).toBe(true); expect(said.some(([w]) => w !== 'raise')).toBe(false);
  });
});
