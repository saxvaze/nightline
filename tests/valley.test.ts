import { describe, expect, it } from 'vitest';
import { DOWN, NORTH, ROAD, SOUTH, TRAIL, away, edgeWalls, edgesAt, groundAt, inStream, paved, trunks } from '../src/maps/valleyShape';
import { mapOf } from '../src/missions/MissionRunner';
import { treeline } from '../src/missions/treeline';
import { whiteout } from '../src/missions/whiteout';

describe('the valley', () => {
  const list = trunks([[0, 0, 5]]);
  it('is flat wherever people walk', () => {
    for (let z = SOUTH; z > NORTH + 1; z -= 1.3) { const { west, east } = edgesAt(z); expect(east - west).toBeGreaterThan(20); for (let x = west; x <= east; x += 1.1) expect(Math.abs(groundAt(x, z))).toBeLessThan(0.4); }
  });
  it('closes both sides from end to end, and never takes more than half a metre from the ground inside', () => {
    const walls = edgeWalls(), shut = (x: number, z: number) => walls.some((w) => Math.abs(x - w.x) <= w.w / 2 && Math.abs(z - w.z) <= w.d / 2);
    for (let z = SOUTH; z > NORTH; z -= 0.7) { const { west, east } = edgesAt(z); expect(shut(west - 0.8, z) && shut(east + 0.8, z)).toBe(true); expect(shut(west + 1.6, z) || shut(east - 1.6, z)).toBe(false); }
  });
  it('has a wood that people can walk through', () => {
    expect(list.length).toBeGreaterThan(190);
    for (const t of list) { expect(away(t.x, t.z, TRAIL)).toBeGreaterThan(1.5); expect(away(t.x, t.z, ROAD)).toBeGreaterThan(4); expect(away(t.x, t.z, DOWN)).toBeGreaterThan(1.5); expect(paved(t.z)).toBe(false); if (t.z < -48 && t.z > -60) expect(inStream(t.x, t.z)).toBeGreaterThan(1.3); }
    for (const [i, a] of list.entries()) for (const c of list.slice(i + 1)) expect(Math.hypot(a.x - c.x, a.z - c.z)).toBeGreaterThan(2.4);
  });
});

describe('Treeline', () => {
  const def = treeline();
  it('begins where Whiteout ends, and goes on below', () => {
    const last = whiteout().objectives.at(-1)!, first = def.objectives[0]; expect(whiteout().next).toBe('treeline'); expect(mapOf(def, 0)).toBe(whiteout().map); expect(last.id).toBe('outside');
    expect(Math.hypot(first.spawn.x + 20.4, first.spawn.z + 257)).toBeLessThan(4.5); // The marker on the terrace that ended the broadcast
    for (let i = 1; i < def.objectives.length; i++) expect(mapOf(def, i)).toBe('valley');
  });
  it('is the longest mission', () => expect(def.objectives.length).toBeGreaterThan(whiteout().objectives.length + 3));
  it('restarts every step inside the valley and further on than the one before', () => {
    let z = 99; for (const o of def.objectives.slice(1)) { const { west, east } = edgesAt(o.spawn.z); expect(o.spawn.x).toBeGreaterThan(west + 1); expect(o.spawn.x).toBeLessThan(east - 1); expect(o.spawn.z).toBeLessThan(z + 1); z = o.spawn.z; }
  });
});
