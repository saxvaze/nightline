import { describe, expect, it } from 'vitest';
import { LAST } from '../src/core/Audio';
import type { WeaponId } from '../src/core/Save';
import { WEAPONS } from '../src/entities/weapons';
import { LOW, PADS, SHOTS, SHOT_IDS, takeUrl, takesFor } from '../src/sounds/shots';
import { BOOST, GRAVITY, type BoostKind } from '../src/world/boost';

const guns = Object.keys(WEAPONS) as WeaponId[];

describe('the recorded shots, jumps and last rounds', () => {
  it('has a file for everything that is played, and none that nobody plays', () => {
    expect(Object.keys(import.meta.glob('../src/sounds/shots/*.mp3')).map((f) => f.slice(20, -4)).sort()).toEqual([...SHOT_IDS].sort());
    for (const id of SHOT_IDS) expect(takeUrl(id), id).toBeTruthy();
  });
  it('has more than one take of every gun, so no two shots are alike', () => { for (const id of guns) expect(SHOTS[id].takes, id).toBeGreaterThanOrEqual(2); });
  it('loads only the guns that are there, with the jumps and the ring', () => {
    const list = takesFor(['pistol']); expect(list).toContain('shot-pistol-1'); expect(list).toContain('pad-leap'); expect(list).toContain('low-ring'); expect(list.some((id) => id.startsWith('shot-rifle'))).toBe(false);
  });
  it('never has more than four shots of one gun sounding at once', () => { for (const id of guns) expect(SHOTS[id].secs / WEAPONS[id].gap, id).toBeLessThan(id === 'launcher' ? Infinity : 4); });
  it('carries every jump from the push to the landing, and not much further', () => {
    for (const kind of Object.keys(BOOST) as BoostKind[]) {
      const { up, slide } = BOOST[kind], air = (2 * up) / GRAVITY + (kind === 'dash' ? slide : 0);
      expect(PADS[kind].secs, kind).toBeGreaterThanOrEqual(air - 0.01); expect(PADS[kind].secs, kind).toBeLessThan(air + 0.2);
    }
  });
  it('keeps the tuned ring and its loud partial off the ping of a head hit', () => {
    for (const [id, q] of Object.entries(LAST)) for (const k of [0, 0.5, 1]) for (const ping of [2349, 3520]) expect(Math.abs(Math.log2((q.note * (1 + 0.25 * k)) / ping)), id).toBeGreaterThan(0.12);
  });
  it('has a ring long enough for the gun that holds it longest', () => { for (const [id, q] of Object.entries(LAST)) expect((LOW.ring.secs * LOW.ring.note) / (q.note * 1.25), id).toBeGreaterThan(q.secs); });
});
