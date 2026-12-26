import { describe, expect, it } from 'vitest';
import { gait } from '../src/entities/gait';
import { RELOADS, reloadPose } from '../src/entities/reload';
import { WEAPONS, WEAPON_ORDER } from '../src/entities/weapons';

const size = (g: ReturnType<typeof gait>) => Math.max(...Object.values(g).map(Math.abs));
const worst = (walk: number, run: number, shake: number, key?: 'x' | 'y' | 'roll' | 'pitch' | 'yaw') =>
  Math.max(...Array.from({ length: 80 }, (_, i) => { const g = gait(i / 20, walk, run, shake); return key ? Math.abs(g[key]) : size(g); }));

describe('running shake', () => {
  it('is much stronger running than walking', () => {
    expect(worst(1, 1, 1, 'y')).toBeGreaterThan(worst(0.66, 0, 1, 'y') * 1.8);
    expect(worst(1, 1, 1, 'roll')).toBeGreaterThan(worst(0.66, 0, 1, 'roll') * 2.5);
  });
  it('is still when standing', () => { expect(worst(0, 0, 1)).toBeCloseTo(0); });
  it('follows the shake setting: at 0% running adds nothing', () => {
    expect(worst(1, 1, 0, 'y')).toBeCloseTo(worst(1, 0, 0, 'y'));
    expect(worst(1, 1, 0, 'pitch')).toBe(0); expect(worst(1, 1, 0, 'yaw')).toBe(0);
    expect(worst(1, 1, 0.5, 'pitch')).toBeLessThan(worst(1, 1, 1, 'pitch'));
  });
  it('stays small enough to play with', () => {
    expect(worst(1, 1, 1, 'y')).toBeLessThan(0.14); expect(worst(1, 1, 1, 'pitch')).toBeLessThan(0.02); expect(worst(1, 1, 1, 'roll')).toBeLessThan(0.04);
  });
});

describe('reloading', () => {
  it('takes 20% less time than it used to', () => {
    expect(WEAPONS.pistol.reload).toBeCloseTo(1.15 * 0.8); expect(WEAPONS.smg.reload).toBeCloseTo(1.6 * 0.8); expect(WEAPONS.shotgun.reload).toBeCloseTo(2.1 * 0.8);
  });
  it.each(WEAPON_ORDER)('%s starts and ends exactly at rest', (id) => {
    for (const k of [0, 1]) {
      const p = reloadPose(id, k), rest = RELOADS[id].rest;
      expect([...p.gun, p.slide, ...p.mag.slice(0, 6)].every((v) => Math.abs(v) < 1e-9)).toBe(true);
      p.hand.slice(0, 3).forEach((v, i) => expect(v).toBeCloseTo(rest[i], 9)); expect(p.magShown).toBe(id !== 'shotgun');
    }
  });
  it.each(WEAPON_ORDER)('%s moves without jumps', (id) => {
    let before = reloadPose(id, 0);
    for (let k = 0.005; k <= 1; k += 0.005) {
      const p = reloadPose(id, k);
      for (let i = 0; i < 3; i++) expect(Math.abs(p.hand[i] - before.hand[i])).toBeLessThan(0.05);
      for (let i = 0; i < 6; i++) expect(Math.abs(p.gun[i] - before.gun[i])).toBeLessThan(0.08);
      before = p;
    }
  });
  it.each(WEAPON_ORDER)('%s plays its sounds in order, the last before the end', (id) => {
    const t = RELOADS[id].sounds.map((s) => s[0]);
    expect(t).toEqual([...t].sort((a, b) => a - b)); expect(t.at(-1)).toBeLessThan(1);
  });
});
